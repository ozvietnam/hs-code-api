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
  phanTichLat,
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
ca(
  `N=8: cân bằng trọng số chặt giữa 8 lát (min=${minW}s, max=${maxW}s, lệch=${doLechPhanTram.toFixed(2)}% <= 5%)`,
  doLechPhanTram <= 5,
  { tongTrongSo: pb8.tongTrongSo, soLenhMoiLat: pb8.cacLat.map((l) => l.length) },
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
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`\n${xanh}/${xanh + do_} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
