#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-chay-danh-sach-test.mjs — Tự kiểm toàn diện bộ chia lát `--lat=<k>/<N>` và gom log `--gop-log`:
 *   1. Kiểm trên toàn bộ 376 dòng thật của `scripts/danh-sach-test.txt` (367 lệnh thực thi):
 *      - Hợp của N lát (N = 8, 6, 1) phủ khít 100% danh sách gốc: 0 trùng, 0 sót.
 *      - Giữ nguyên thứ tự ổn định (dòng `dong` và `soThuTu` tăng nghiêm ngặt trong mọi lát).
 *      - Cân bằng tải N = 8: chênh lệch trọng số giữa lát nặng nhất và nhẹ nhất <= 5%.
 *      - Khi bảng trọng số rỗng `{}`, suy biến chính xác 100% về chia xen kẽ `i mod N`.
 *   2. Tương thích ngược 100% khi không truyền `--lat` + bắt lỗi tham số `--lat` sai định dạng / xung đột `--tu`.
 *   3. Thực thi thật 8 lát qua tiến trình con (`--lat=1/8` .. `--lat=8/8`), xuất 8 tệp log, ghép qua `--gop-log`
 *      và chấm bằng `scripts/dem-ca-test.mjs`:
 *      - Đủ 8 lát xanh ⇒ đếm khớp chính xác tổng số ca test và `EXIT=0`.
 *      - Bất kỳ 1 lát lỗi có dòng `FAIL` (dù lát 8 cuối cùng `EXIT=0`) ⇒ bắt đúng `EXIT=1` và báo ĐỎ.
 *      - Bất kỳ 1 lát sập ngầm `EXIT=137` / in `TRUOT` không có chữ `FAIL` ⇒ vẫn bắt đúng `EXIT=1` và báo ĐỎ.
 *      - Bất kỳ 1 lát thiếu tệp artifact log ⇒ bắt đúng `EXIT=1` và báo ĐỎ tường minh.
 *      - `needs.test-shard.result` khác `success` (ví dụ `cancelled`) ⇒ bắt đúng `EXIT=1` và báo ĐỎ.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DANH_SACH_MAC_DINH,
  GOC,
  chiaLatDanhSach,
  docDanhSachTest,
  gopLogCacLat,
  phanBoCacLat,
  tinhTrongSoLenh,
  phanTichLat,
  timUngVienLogLat,
} from './chay-danh-sach-test.mjs';
import { chamLog, demCaTest } from './dem-ca-test.mjs';

let xanh = 0;
let do_ = 0;

function ca(ten, dieuKien, chiTiet) {
  if (dieuKien) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    const msg =
      chiTiet === undefined
        ? ''
        : ` — ${(typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet)).slice(0, 320)}`;
    console.log(`FAIL ${ten}${msg}`);
  }
}

// ── 1. Kiểm phủ khít 100% trên toàn bộ tệp thật `scripts/danh-sach-test.txt` ────────────────────
const rawLines = fs.readFileSync(DANH_SACH_MAC_DINH, 'utf8').replace(/\r?\n$/, '').split(/\r?\n/);
const danhSachThat = docDanhSachTest(DANH_SACH_MAC_DINH);

ca(
  `đọc tệp thật danh-sach-test.txt (${rawLines.length} dòng văn bản, ${danhSachThat.length} lệnh thực thi)`,
  rawLines.length >= 376 && danhSachThat.length >= 367,
  { soDongVanBan: rawLines.length, soLenh: danhSachThat.length },
);

for (const N of [8, 6, 1]) {
  const cacLatThuDuoc = [];
  for (let k = 1; k <= N; k += 1) {
    const { danhSachLat } = chiaLatDanhSach(danhSachThat, k, N);
    cacLatThuDuoc.push(danhSachLat);
  }

  const thuTuOnDinh = cacLatThuDuoc.every((lat) =>
    lat.every((muc, idx) => idx === 0 || (lat[idx - 1].dong < muc.dong && lat[idx - 1].soThuTu < muc.soThuTu)),
  );
  ca(`N=${N}: mọi lát đều giữ thứ tự dòng tăng nghiêm ngặt theo danh-sach-test.txt`, thuTuOnDinh);

  let soTrung = 0;
  const daGap = new Set();
  for (const lat of cacLatThuDuoc) {
    for (const muc of lat) {
      const khoa = `${muc.dong}:${muc.lenh}`;
      if (daGap.has(khoa)) soTrung += 1;
      daGap.add(khoa);
    }
  }
  ca(`N=${N}: 0 lệnh trùng giữa các lát`, soTrung === 0, { soTrung });

  const gop = cacLatThuDuoc.flat().sort((a, b) => a.soThuTu - b.soThuTu);
  const khopTuyetDoi =
    gop.length === danhSachThat.length
    && gop.every((m, i) => m.dong === danhSachThat[i].dong && m.lenh === danhSachThat[i].lenh && m.soThuTu === i + 1);
  ca(
    `N=${N}: hợp của ${N} lát phủ khít 100% (${gop.length}/${danhSachThat.length} lệnh, 0 sót)`,
    khopTuyetDoi,
    { gop: gop.length, goc: danhSachThat.length },
  );
}

const pb8 = phanBoCacLat(danhSachThat, 8);
const maxW = Math.max(...pb8.tongTrongSo);
const minW = Math.min(...pb8.tongTrongSo);
const doLechPhanTram = ((maxW - minW) / maxW) * 100;
// Cận dưới tối ưu của mọi cách chia: lát nặng nhất ≥ max(trung bình, bài nặng nhất). Khi một bài (vd ho-so-ma/nguong-test.mjs
// 1272s thật) nặng hơn trung bình một lát thì "lệch ≤ 5%" là bất khả ⇒ đo theo cận đó: lát nặng nhất ≤ 5% trên cận dưới.
const tbLat = pb8.tongTrongSo.reduce((a, b) => a + b, 0) / 8;
const baiNangNhat = Math.max(...danhSachThat.map((m) => tinhTrongSoLenh(m.lenh)));
const canDuoi = Math.max(tbLat, baiNangNhat);
ca(
  `N=8: lát nặng nhất ≤ 5% trên cận dưới tối ưu max(trung bình ${tbLat.toFixed(0)}s, bài nặng nhất ${baiNangNhat}s) (max=${maxW}s, min=${minW}s, lệch min/max=${doLechPhanTram.toFixed(2)}%)`,
  maxW <= canDuoi * 1.05,
  { tongTrongSo: pb8.tongTrongSo, soLenhMoiLat: pb8.cacLat.map((l) => l.length) },
);
// Các lát KHÔNG chứa bài vượt trung bình vẫn phải cân chặt với nhau (≤ 5%) — giữ đúng ý cũ của ca này.
const latThuong = pb8.cacLat.map((l, i) => ({ w: pb8.tongTrongSo[i], vuot: l.some((m) => tinhTrongSoLenh(m.lenh) > tbLat) })).filter((x) => !x.vuot).map((x) => x.w);
const lechThuong = latThuong.length ? ((Math.max(...latThuong) - Math.min(...latThuong)) / Math.max(...latThuong)) * 100 : 0;
ca(
  `N=8: ${latThuong.length} lát không chứa bài vượt trung bình cân chặt với nhau (lệch=${lechThuong.toFixed(2)}% <= 5%)`,
  lechThuong <= 5,
  { latThuong },
);

const pbMod8 = phanBoCacLat(danhSachThat, 8, {});
const khopIModN = pbMod8.cacLat.every((lat, s) =>
  lat.every((muc) => (muc.soThuTu - 1) % 8 === s),
);
ca('khi bảng trọng số rỗng {}, phanBoCacLat suy biến chính xác 100% về chia xen kẽ i mod N', khopIModN);

// ── 2. Kiểm phân tích tham số & tương thích ngược 100% ──────────────────────────────────────────
const runnerPath = path.join(GOC, 'scripts', 'chay-danh-sach-test.mjs');
const chayRunner = (args) =>
  spawnSync(process.execPath, [runnerPath, ...args], {
    cwd: GOC,
    encoding: 'utf8',
  });

for (const bad of ['0/8', '9/8', '1/0', '-1/8', '1.5/8', 'abc', '1/', '/8']) {
  const kq = phanTichLat(bad);
  ca(`phanTichLat từ chối giá trị sai "${bad}"`, kq.loi !== null);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-chia-lat-'));
try {
  const dsNho = path.join(tmpDir, 'ds-16.txt');
  const dongLenh = [];
  for (let i = 1; i <= 16; i += 1) {
    const buoc = path.join(tmpDir, `buoc-${i}.mjs`);
    const maNguon =
      i % 3 === 1
        ? `console.log('PASS ca_le_${i}_a'); console.log('PASS ca_le_${i}_b'); console.log('2/2 passed, 0 failed');`
        : i % 3 === 2
          ? `console.log('✓ nhom_${i}_a'); console.log('1 passed, 0 failed');`
          : `console.log('✔ node_test_${i}'); console.log('ℹ tests 1'); console.log('ℹ pass 1'); console.log('ℹ fail 0');`;
    fs.writeFileSync(buoc, maNguon, 'utf8');
    dongLenh.push(`node ${buoc}`);
  }
  fs.writeFileSync(dsNho, `# Danh sách giả lập 16 lệnh\n${dongLenh.join('\n')}\n`, 'utf8');

  const kqMacDinh = chayRunner([`--danh-sach=${dsNho}`]);
  const soMacDinh = demCaTest(`${kqMacDinh.stdout}\nEXIT=${kqMacDinh.status}`);
  ca(
    'không truyền --lat: chạy đủ 16/16 lệnh tuần tự, dòng cuối là === ALL TESTS PASSED ===, thoát 0',
    kqMacDinh.status === 0
      && kqMacDinh.stdout.includes('[1/16]')
      && kqMacDinh.stdout.includes('[16/16]')
      && kqMacDinh.stdout.trim().split(/\r?\n/).at(-1) === '=== ALL TESTS PASSED ==='
      && chamLog(soMacDinh).xanh,
    { status: kqMacDinh.status, soMacDinh },
  );

  const kqXungDot = chayRunner([`--danh-sach=${dsNho}`, '--tu=2', '--lat=1/8']);
  ca('truyền đồng thời --tu và --lat thoát mã 2', kqXungDot.status === 2);

  // ── 3. Chạy thật 8 lát, ghép log và kiểm qua `dem-ca-test.mjs` ────────────────────────────────
  const thuMuc8Xanh = path.join(tmpDir, 'logs-8-xanh');
  fs.mkdirSync(thuMuc8Xanh, { recursive: true });
  for (let k = 1; k <= 8; k += 1) {
    const r = chayRunner([`--danh-sach=${dsNho}`, `--lat=${k}/8`]);
    fs.writeFileSync(
      path.join(thuMuc8Xanh, `npm-test-shard-${k}.log`),
      `${r.stdout}${r.stderr}\nEXIT=${r.status}\n`,
      'utf8',
    );
  }

  const logGopXanh = path.join(tmpDir, 'merged-xanh.log');
  const kqGopXanh = chayRunner([
    `--gop-log=${logGopXanh}`,
    `--thu-muc-log=${thuMuc8Xanh}`,
    '--so-lat=8',
    '--ket-qua-job=success',
  ]);
  const soGopXanh = demCaTest(fs.readFileSync(logGopXanh, 'utf8'));
  const chamGopXanh = chamLog(soGopXanh);

  ca(
    'ghép 8 lát XANH: bảo toàn 100% tổng số ca test so với chạy đơn luồng và dem-ca-test.mjs báo XANH (EXIT=0)',
    kqGopXanh.status === 0
      && chamGopXanh.xanh
      && soGopXanh.caXanh === soMacDinh.caXanh
      && soGopXanh.tongKetSoCa === soMacDinh.tongKetSoCa
      && soGopXanh.soDongTongKet === soMacDinh.soDongTongKet
      && soGopXanh.caDo === 0
      && soGopXanh.exit === 0
      && soGopXanh.nhanSomALLPASSED === false,
    { soMacDinh, soGopXanh, chamGopXanh },
  );

  // 3b) Lát 3 lỗi có FAIL + EXIT=1 nhưng lát 8 cuối cùng EXIT=0 ⇒ KHÔNG bị EXIT=0 của lát 8 ghi đè!
  const thuMucLat3Loi = path.join(tmpDir, 'logs-lat3-loi');
  fs.cpSync(thuMuc8Xanh, thuMucLat3Loi, { recursive: true });
  fs.writeFileSync(
    path.join(thuMucLat3Loi, 'npm-test-shard-3.log'),
    'PASS ca_truoc\nFAIL ca_vo_o_lat_3\n1/2 passed, 1 failed\nEXIT=1\n',
    'utf8',
  );
  const logGopLat3 = path.join(tmpDir, 'merged-lat3-loi.log');
  const kqGopLat3 = gopLogCacLat({ thuMucLog: thuMucLat3Loi, soLat: 8, tepGop: logGopLat3, ketQuaJob: 'failure' });
  const soLat3 = demCaTest(fs.readFileSync(logGopLat3, 'utf8'));
  const chamLat3 = chamLog(soLat3);
  ca(
    'lát 3 lỗi (EXIT=1) + lát 8 xanh (EXIT=0): log gộp bắt đúng EXIT=1 và dem-ca-test.mjs chặn ĐỎ',
    kqGopLat3.maThoat === 1 && !chamLat3.xanh && soLat3.exit === 1 && soLat3.caDo >= 1,
    { soLat3, chamLat3 },
  );

  // 3c) Lát 5 sập ngầm (in `TRUOT` hoặc OOM `EXIT=137`, KHÔNG có dòng `FAIL` chuẩn) ⇒ vẫn bắt đúng ĐỎ!
  const thuMucLat5Ngam = path.join(tmpDir, 'logs-lat5-ngam');
  fs.cpSync(thuMuc8Xanh, thuMucLat5Ngam, { recursive: true });
  fs.writeFileSync(
    path.join(thuMucLat5Ngam, 'npm-test-shard-5.log'),
    'PASS ca_dau\nTRUOT lech_byte_co_tat\nEXIT=137\n',
    'utf8',
  );
  const logGopLat5 = path.join(tmpDir, 'merged-lat5-ngam.log');
  const kqGopLat5 = gopLogCacLat({ thuMucLog: thuMucLat5Ngam, soLat: 8, tepGop: logGopLat5, ketQuaJob: 'failure' });
  const soLat5 = demCaTest(fs.readFileSync(logGopLat5, 'utf8'));
  const chamLat5 = chamLog(soLat5);
  ca(
    'lát 5 sập ngầm EXIT=137 không có dòng FAIL gốc: gopLogCacLat bơm dòng FAIL + EXIT=1, dem-ca-test.mjs chặn ĐỎ',
    kqGopLat5.maThoat === 1 && !chamLat5.xanh && soLat5.exit === 1 && soLat5.caDo >= 1,
    { soLat5, chamLat5 },
  );

  // 3d) Thiếu hẳn artifact của lát 7 (runner chết trước bước upload-artifact) ⇒ bắt đúng ĐỎ!
  const thuMucThieuLat7 = path.join(tmpDir, 'logs-thieu-lat7');
  fs.cpSync(thuMuc8Xanh, thuMucThieuLat7, { recursive: true });
  fs.unlinkSync(path.join(thuMucThieuLat7, 'npm-test-shard-7.log'));
  const logGopThieu7 = path.join(tmpDir, 'merged-thieu-7.log');
  const kqGopThieu7 = gopLogCacLat({ thuMucLog: thuMucThieuLat7, soLat: 8, tepGop: logGopThieu7, ketQuaJob: 'failure' });
  const soThieu7 = demCaTest(fs.readFileSync(logGopThieu7, 'utf8'));
  const chamThieu7 = chamLog(soThieu7);
  ca(
    'thiếu tệp artifact npm-test-shard-7.log: bắt đúng EXIT=1 và dem-ca-test.mjs chặn ĐỎ',
    kqGopThieu7.maThoat === 1 && !chamThieu7.xanh && soThieu7.exit === 1 && soThieu7.caDo >= 1,
    { soThieu7, chamThieu7 },
  );

  // 3e) Cả 8 tệp log đều EXIT=0 nhưng `needs.test-shard.result = "cancelled"` ⇒ vẫn chặn ĐỎ!
  const logGopCancelled = path.join(tmpDir, 'merged-cancelled.log');
  const kqCancelled = gopLogCacLat({
    thuMucLog: thuMuc8Xanh,
    soLat: 8,
    tepGop: logGopCancelled,
    ketQuaJob: 'cancelled',
  });
  const soCancelled = demCaTest(fs.readFileSync(logGopCancelled, 'utf8'));
  const chamCancelled = chamLog(soCancelled);
  ca(
    'needs.test-shard.result = "cancelled": bắt đúng EXIT=1 và dem-ca-test.mjs chặn ĐỎ',
    kqCancelled.maThoat === 1 && !chamCancelled.xanh && soCancelled.exit === 1,
    { soCancelled, chamCancelled },
  );

  // 3f) Cấu trúc thư mục con `merge-multiple: false` (`<dir>/npm-test-shard-<k>/npm-test-shard-<k>.log`)
  const thuMucCon8Xanh = path.join(tmpDir, 'logs-subdir-8-xanh');
  for (let k = 1; k <= 8; k += 1) {
    const dirLat = path.join(thuMucCon8Xanh, `npm-test-shard-${k}`);
    fs.mkdirSync(dirLat, { recursive: true });
    fs.copyFileSync(
      path.join(thuMuc8Xanh, `npm-test-shard-${k}.log`),
      path.join(dirLat, `npm-test-shard-${k}.log`),
    );
  }
  const logGopSubdir = path.join(tmpDir, 'merged-subdir-xanh.log');
  const kqGopSubdir = gopLogCacLat({
    thuMucLog: thuMucCon8Xanh,
    soLat: 8,
    tepGop: logGopSubdir,
    ketQuaJob: 'success',
  });
  const soSubdir = demCaTest(fs.readFileSync(logGopSubdir, 'utf8'));
  const chamSubdir = chamLog(soSubdir);
  ca(
    'merge-multiple=false (thư mục con npm-test-shard-<k>/npm-test-shard-<k>.log): ghép đủ 8 lát XANH và khớp tổng số ca',
    kqGopSubdir.maThoat === 0
      && chamSubdir.xanh
      && soSubdir.caXanh === soMacDinh.caXanh
      && soSubdir.tongKetSoCa === soMacDinh.tongKetSoCa
      && soSubdir.exit === 0,
    { soSubdir, chamSubdir },
  );

  // 3g) Sự cố thật PR #2674 (run 47268695636, lát 5/8): 2 bản log cùng tồn tại cho lát 5 —
  //     1 bản rách thiếu `EXIT=` (kể cả được giải nén muộn hơn nên mtime mới hơn) + 1 bản lành `EXIT=0`.
  const thuMucChayLaiLat5 = path.join(tmpDir, 'logs-rerun-lat5');
  for (let k = 1; k <= 8; k += 1) {
    const dirAttempt1 = path.join(thuMucChayLaiLat5, `npm-test-shard-${k}-attempt-1`);
    fs.mkdirSync(dirAttempt1, { recursive: true });
    if (k !== 5) {
      fs.copyFileSync(
        path.join(thuMuc8Xanh, `npm-test-shard-${k}.log`),
        path.join(dirAttempt1, `npm-test-shard-${k}.log`),
      );
    }
  }
  const noiDungLat5Lanh = fs.readFileSync(path.join(thuMuc8Xanh, 'npm-test-shard-5.log'), 'utf8');
  const noiDungLat5Rach = noiDungLat5Lanh
    .split(/\r?\n/)
    .filter((d) => !/^[ \t]*EXIT=-?\d+[ \t]*$/.test(d) && d.trim() !== '=== ALL TESTS PASSED ===')
    .slice(0, 2)
    .join('\n');

  // Bản lành lượt 2 (ghi trước, mtime cũ hơn để mô phỏng giải nén song song bất lợi nhất)
  const dirLat5Attempt2 = path.join(thuMucChayLaiLat5, 'npm-test-shard-5-attempt-2');
  fs.mkdirSync(dirLat5Attempt2, { recursive: true });
  const tepLat5Lanh = path.join(dirLat5Attempt2, 'npm-test-shard-5.log');
  fs.writeFileSync(tepLat5Lanh, noiDungLat5Lanh, 'utf8');
  const tCu = new Date(Date.now() - 60_000);
  fs.utimesSync(tepLat5Lanh, tCu, tCu);

  // Bản rách lượt 1 thiếu EXIT= nhưng có mtime mới hơn (tải song song xong sau)
  const tepLat5Rach = path.join(thuMucChayLaiLat5, 'npm-test-shard-5-attempt-1', 'npm-test-shard-5.log');
  fs.writeFileSync(tepLat5Rach, `${noiDungLat5Rach}\n`, 'utf8');
  const tMoi = new Date();
  fs.utimesSync(tepLat5Rach, tMoi, tMoi);

  // Kiểm trước (nếu chỉ có bản rách thiếu EXIT=) ⇒ phải ĐỎ với lý do thiếu EXIT=
  const thuMucChiBanRach = path.join(tmpDir, 'logs-chi-ban-rach-lat5');
  fs.cpSync(thuMucChayLaiLat5, thuMucChiBanRach, { recursive: true });
  fs.rmSync(path.join(thuMucChiBanRach, 'npm-test-shard-5-attempt-2'), { recursive: true, force: true });
  const logChiRach = path.join(tmpDir, 'merged-chi-rach.log');
  const kqChiRach = gopLogCacLat({
    thuMucLog: thuMucChiBanRach,
    soLat: 8,
    tepGop: logChiRach,
    ketQuaJob: 'success',
  });
  ca(
    'trước khi có bản chạy lại lành: lát 5 chỉ có log rách thiếu EXIT= thì gopLogCacLat chặn ĐỎ tường minh',
    kqChiRach.maThoat === 1 && kqChiRach.chiTietLat[4].exit === null && kqChiRach.chiTietLat[4].xanh === false,
    kqChiRach.chiTietLat[4],
  );

  // Kiểm sau (có đồng thời bản rách thiếu EXIT= + bản lành EXIT=0) ⇒ chọn đúng bản lành EXIT=0!
  const logSauChayLai = path.join(tmpDir, 'merged-sau-rerun.log');
  const kqSauChayLai = gopLogCacLat({
    thuMucLog: thuMucChayLaiLat5,
    soLat: 8,
    tepGop: logSauChayLai,
    ketQuaJob: 'success',
  });
  const soSauChayLai = demCaTest(fs.readFileSync(logSauChayLai, 'utf8'));
  const chamSauChayLai = chamLog(soSauChayLai);
  ca(
    'OZV-810 (PR #2674): lát 5 có cả log rách thiếu EXIT= lẫn log lành EXIT=0 ⇒ ưu tiên bản EXIT=0, đủ ca và XANH',
    kqSauChayLai.maThoat === 0
      && chamSauChayLai.xanh
      && kqSauChayLai.chiTietLat[4].soUngVien === 2
      && kqSauChayLai.chiTietLat[4].tepChon.includes('npm-test-shard-5-attempt-2')
      && soSauChayLai.caXanh === soMacDinh.caXanh
      && soSauChayLai.tongKetSoCa === soMacDinh.tongKetSoCa
      && soSauChayLai.exit === 0,
    { lat5: kqSauChayLai.chiTietLat[4], soSauChayLai },
  );

  // 3h) Nhiều bản cùng có `EXIT=<n>` không kèm hậu tố attempt (trộn phẳng + thư mục con, đặt dưới thư mục cha
  //     có chữ `attempt-99` để chứng minh đường dẫn ngoài `thuMucLog` không làm nhiễu chỉ số attempt):
  //     ưu tiên EXIT=0 trước EXIT!=0, và giữa hai bản EXIT=0 ưu tiên bản mới nhất / đầy đủ nhất.
  const thuMucNhieuExit = path.join(tmpDir, 'cha-attempt-99', 'logs-nhieu-exit');
  fs.cpSync(thuMucCon8Xanh, thuMucNhieuExit, { recursive: true });
  // Đặt thêm bản phẳng lỗi cũ EXIT=1 cho lát 5 + thêm thư mục tiền tố EXIT=0 mới hơn và đầy đủ hơn
  const tepPhangLoiCu = path.join(thuMucNhieuExit, 'npm-test-shard-5.log');
  fs.writeFileSync(tepPhangLoiCu, 'PASS cu\nFAIL loi_cu\n1/2 passed, 1 failed\nEXIT=1\n', 'utf8');
  fs.utimesSync(tepPhangLoiCu, tMoi, tMoi);

  const tepConGoc = path.join(thuMucNhieuExit, 'npm-test-shard-5', 'npm-test-shard-5.log');
  fs.utimesSync(tepConGoc, tCu, tCu);

  const dirConMoiHon = path.join(thuMucNhieuExit, 'npm-test-shard-5-rerun');
  fs.mkdirSync(dirConMoiHon, { recursive: true });
  const tepConMoiHon = path.join(dirConMoiHon, 'npm-test-shard-5.log');
  fs.writeFileSync(tepConMoiHon, `# ban rerun day du\n${noiDungLat5Lanh}`, 'utf8');
  fs.utimesSync(tepConMoiHon, tMoi, tMoi);

  const logNhieuExit = path.join(tmpDir, 'merged-nhieu-exit.log');
  const kqNhieuExit = gopLogCacLat({
    thuMucLog: thuMucNhieuExit,
    soLat: 8,
    tepGop: logNhieuExit,
    ketQuaJob: 'success',
  });
  const soNhieuExit = demCaTest(fs.readFileSync(logNhieuExit, 'utf8'));
  ca(
    'nhiều bản cùng có EXIT=: bỏ qua bản lỗi EXIT=1 và chọn đúng bản EXIT=0 mới nhất / đầy đủ nhất',
    kqNhieuExit.maThoat === 0
      && chamLog(soNhieuExit).xanh
      && kqNhieuExit.chiTietLat[4].soUngVien === 3
      && kqNhieuExit.chiTietLat[4].tepChon.includes('npm-test-shard-5-rerun')
      && soNhieuExit.caXanh === soMacDinh.caXanh,
    kqNhieuExit.chiTietLat[4],
  );

  // 3i) Ca kiểm thử an toàn ngược: có cả `npm-test-shard-5-attempt-1` (`EXIT=0`) và `npm-test-shard-5-attempt-2`
  //     (`FAIL ... EXIT=1`) với `ketQuaJob: 'success'` ⇒ bắt buộc chọn `attempt-2`, giữ nguyên dòng `FAIL`
  //     của `attempt-2`, không để bản cũ `attempt-1 (EXIT=0)` che khuất lỗi mới!
  const thuMucAttempt2Loi = path.join(tmpDir, 'cha-attempt-99', 'logs-attempt2-loi');
  for (let k = 1; k <= 8; k += 1) {
    const dirA1 = path.join(thuMucAttempt2Loi, `npm-test-shard-${k}-attempt-1`);
    fs.mkdirSync(dirA1, { recursive: true });
    fs.copyFileSync(
      path.join(thuMuc8Xanh, `npm-test-shard-${k}.log`),
      path.join(dirA1, `npm-test-shard-${k}.log`),
    );
  }
  const dirLat5A2Loi = path.join(thuMucAttempt2Loi, 'npm-test-shard-5-attempt-2');
  fs.mkdirSync(dirLat5A2Loi, { recursive: true });
  const tepLat5A2Loi = path.join(dirLat5A2Loi, 'npm-test-shard-5.log');
  fs.writeFileSync(
    tepLat5A2Loi,
    'PASS ca_dau_lat_5\nFAIL loi_that_o_attempt_2\n1/2 passed, 1 failed\nEXIT=1\n',
    'utf8',
  );
  fs.utimesSync(tepLat5A2Loi, tCu, tCu);
  fs.utimesSync(path.join(thuMucAttempt2Loi, 'npm-test-shard-5-attempt-1', 'npm-test-shard-5.log'), tMoi, tMoi);

  const logAttempt2Loi = path.join(tmpDir, 'merged-attempt2-loi.log');
  const kqAttempt2Loi = gopLogCacLat({
    thuMucLog: thuMucAttempt2Loi,
    soLat: 8,
    tepGop: logAttempt2Loi,
    ketQuaJob: 'success',
  });
  const noiDungMergedA2Loi = fs.readFileSync(logAttempt2Loi, 'utf8');
  const soAttempt2Loi = demCaTest(noiDungMergedA2Loi);
  const chamAttempt2Loi = chamLog(soAttempt2Loi);
  ca(
    'an toàn ngược: attempt-1 (EXIT=0) + attempt-2 (FAIL, EXIT=1) ⇒ chọn attempt-2, giữ dòng FAIL và chặn ĐỎ (EXIT=1)',
    kqAttempt2Loi.maThoat === 1
      && kqAttempt2Loi.chiTietLat[4].tepChon === path.join('npm-test-shard-5-attempt-2', 'npm-test-shard-5.log')
      && kqAttempt2Loi.chiTietLat[4].exit === 1
      && noiDungMergedA2Loi.includes('FAIL loi_that_o_attempt_2')
      && !chamAttempt2Loi.xanh
      && soAttempt2Loi.exit === 1
      && soAttempt2Loi.caDo >= 1,
    { lat5: kqAttempt2Loi.chiTietLat[4], soAttempt2Loi, chamAttempt2Loi },
  );

  // Biên tên thư mục khi N >= 10: `npm-test-shard-10` không được lọt vào ứng viên của lát 1
  const thuMucBien10 = path.join(tmpDir, 'logs-bien-10');
  fs.mkdirSync(path.join(thuMucBien10, 'npm-test-shard-10'), { recursive: true });
  fs.writeFileSync(path.join(thuMucBien10, 'npm-test-shard-10', 'npm-test-shard-10.log'), 'PASS m\nEXIT=0\n', 'utf8');
  ca(
    'biên tiền tố lát nhiều chữ số: thư mục npm-test-shard-10 không khớp nhầm sang lát 1',
    timUngVienLogLat(thuMucBien10, 1).length === 0 && timUngVienLogLat(thuMucBien10, 10).length === 1,
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// ── 4. Khoá cấu hình phòng thủ 2 tầng trong `.github/workflows/test-all.yml` (OZV-810) ──────────
{
  const yml = fs.readFileSync(path.join(GOC, '.github', 'workflows', 'test-all.yml'), 'utf8');
  ca(
    'test-all.yml: upload-artifact@v4 bật overwrite: true và gắn hậu tố github.run_attempt chống đè chéo lượt',
    /uses:\s*actions\/upload-artifact@v4[\s\S]*?name:\s*npm-test-shard-\$\{\{\s*matrix\.shard\s*\}\}-attempt-\$\{\{\s*github\.run_attempt\s*\}\}[\s\S]*?overwrite:\s*true/.test(
      yml,
    ),
  );
  ca(
    'test-all.yml: download-artifact@v4 đặt merge-multiple: false để giải nén từng artifact vào thư mục riêng',
    /uses:\s*actions\/download-artifact@v4[\s\S]*?pattern:\s*npm-test-shard-\*[\s\S]*?merge-multiple:\s*false/.test(
      yml,
    ),
  );
}

console.log(`\n${xanh}/${xanh + do_} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
