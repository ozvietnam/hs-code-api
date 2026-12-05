#!/usr/bin/env node
/**
 * scripts/chay-danh-sach-test.mjs — Bộ chạy danh sách lệnh test từ `scripts/danh-sach-test.txt` (S-8, #1567),
 * mở rộng chia lát song song `--lat=<k>/<N>` và gom log `--gop-log=<tệp>` cho CI (< 15 phút).
 *
 * Dùng:
 *   node scripts/chay-danh-sach-test.mjs                        # chạy tuần tự từ lệnh 1, dừng ngay khi có lệnh lỗi (giống `&&`)
 *   node scripts/chay-danh-sach-test.mjs --tu=<n>               # chạy tiếp từ lệnh thứ n (1-based)
 *   node scripts/chay-danh-sach-test.mjs --khong-dung           # chạy hết mọi lệnh còn lại rồi tổng kết các lệnh lỗi
 *   node scripts/chay-danh-sach-test.mjs --danh-sach=<f>        # dùng tệp danh sách riêng (chủ yếu cho tự kiểm)
 *   node scripts/chay-danh-sach-test.mjs --lat=<k>/<N>          # chạy lát k trong N lát cân bằng trọng số + xen kẽ i mod N
 *   node scripts/chay-danh-sach-test.mjs --trong-so=<f.json>    # bảng trọng số JSON tuỳ chọn khi chia lát
 *   node scripts/chay-danh-sach-test.mjs --gop-log=<đích> --thu-muc-log=<dir> --so-lat=<N> [--ket-qua-job=success]
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DANH_SACH_MAC_DINH = path.join(GOC, 'scripts', 'danh-sach-test.txt');
export const TRONG_SO_MAC_DINH = 10;

/**
 * Bảng trọng số = THỜI GIAN THẬT (giây) đo trên runner CI ubuntu-latest, nhân 1,15 cho biên — lấy từ dòng
 * `↳ hoàn tất … sau Ns` trong log 8 lát của run 47481894178 (PR #2707, 05/12/2026). Bài < 10s nhận `TRONG_SO_MAC_DINH`.
 * Bảng ước lượng cũ lệch tới 127 lần (ho-so-ma/nguong-test.mjs thật 1272s ghi 10; test-doc-mot-lan-toan-kho.mjs thật 806s ghi
 * 60) ⇒ lát 1/8 và 6/8 chạy 25–29 phút sát trần 30 phút, PR thêm vài bài là bị huỷ (#2708, #2709). Đo lại: chạy
 * `node scripts/do-trong-so-lat.mjs <thư mục log lát>` rồi dán bảng mới.
 */
export const BANG_TRONG_SO_MAC_DINH = Object.freeze({
  'node scripts/ho-so-ma/nguong-test.mjs': 1463,
  'node scripts/test-doc-mot-lan-toan-kho.mjs': 927,
  'node scripts/ho-so-ma/tach-68-test.mjs': 601,
  'node scripts/ho-so-ma/liet-ke-test.mjs': 507,
  'node scripts/test-cong-ranh-gioi.mjs': 337,
  'node scripts/test-nhan-ket-qua-m82.mjs': 198,
  'node scripts/test-tri-thuc-cua-vao.mjs': 165,
  'node scripts/test-dieu-kien.mjs': 117,
  'node scripts/test-doc-mot-lan.mjs': 96,
  'node scripts/test-di-bang.mjs': 76,
  'node scripts/test-cong-cu-vong-7.mjs': 59,
  'node scripts/test-phai-doc.mjs': 53,
  'node scripts/test-tieu-chi-6.mjs': 52,
  'node scripts/test-chong-lan-truc.mjs': 51,
  'node scripts/bench-soat.mjs --nhanh --kiem': 39,
  'node scripts/test-go-dung-392690-840991.mjs': 36,
  'node scripts/test-hoi-truoc-4so.mjs': 32,
  'node scripts/test-cong-cu-vong-8.mjs': 30,
  'node scripts/test-do-do-thi-gd3.mjs': 29,
  'node scripts/test-so-tay-gates.mjs': 29,
  'node scripts/test-ho-so-ma.mjs': 28,
  'node scripts/test-dieu-kien-hang-doi.mjs': 27,
  'node scripts/test-hoi-theo-so-tay.mjs': 26,
  'node scripts/test-cong-cu-tho-re.mjs': 25,
  'node scripts/test-pham-vi-phan-nhom.mjs': 25,
  'node scripts/test-ho-so-ma-goi-duyet.mjs': 24,
  'node scripts/test-tu-vung-2.mjs': 23,
  'node scripts/test-so-tay.mjs': 22,
  'node scripts/test-so-tay-questions.mjs': 21,
  'node scripts/test-tim-cgct.mjs': 20,
  'node scripts/test-cong-cu-vong-4.mjs': 17,
  'node scripts/test-lop-kho.mjs': 17,
  'node scripts/test-ozv-590-khong-ra-ma.mjs': 17,
  'node scripts/test-bang-canh.mjs': 15,
  'node scripts/test-bao-cao-mau-thuan-dong-nghia.mjs': 15,
  'node scripts/test-mic-hs-map.mjs': 15,
  'node scripts/test-so-tay-chuong-98.mjs': 15,
  'node scripts/check-so-tay.mjs': 14,
  'node scripts/test-ozv-630-khong-ra-ma.mjs': 14,
  'node scripts/test-dieu-kien-soi-chong.mjs': 13,
  'node scripts/test-doc-mot-lan-khuon.mjs': 13,
  'node scripts/test-gemini-paid-failfast.mjs': 13,
  'node scripts/test-mo-ta-bench-lib.mjs': 13,
  'node scripts/test-phan-biet-vat-lieu-t3.mjs': 13,
  'node scripts/test-phan-biet-vat-lieu.mjs': 13,
  'node scripts/test-tim-luat.mjs': 13,
  'node scripts/test-cong-cu-vong-2.mjs': 12,
  'node scripts/test-tien-xu-ly.mjs': 12,
  'node tests/test-dem-nhom-sach.mjs': 12,
  'node hs-agent/test/harness.test.mjs': 10,
  'node scripts/bench-kiem-truoc-chot.mjs --kiem': 10,
  'node scripts/bench-may-nghi.mjs': 10,
  'node scripts/test-725-44-duong-ai.mjs': 10,
  'node scripts/test-725-46-chot-sai.mjs': 10,
  'node scripts/test-725-cay.mjs': 10,
  'node scripts/test-725-lot-2.mjs': 10,
  'node scripts/test-725-nhom-goc.mjs': 10,
  'node scripts/test-benchmark-50-ca-tb-tchq.mjs': 10,
  'node scripts/test-bieu-thue.mjs': 10,
  'node scripts/test-check-mo-ta-bo-de.mjs': 10,
  'node scripts/test-chi-muc-luat.mjs': 10,
  'node scripts/test-chot-trung-ten.mjs': 10,
  'node scripts/test-classify-grounding.mjs': 10,
  'node scripts/test-classify-minimax-cham.mjs': 10,
  'node scripts/test-cong-5-ve.mjs': 10,
  'node scripts/test-danh-sach-test.mjs': 10,
  'node scripts/test-declaration-options.mjs': 10,
  'node scripts/test-do-ho-so-bench.mjs': 10,
  'node scripts/test-engine-loop-gon.mjs': 10,
  'node scripts/test-engine-loop.mjs': 10,
  'node scripts/test-gd2-toc-do-parity.mjs': 10,
  'node scripts/test-k2-doc-lap.mjs': 10,
  'node scripts/test-kho-dap-an.mjs': 10,
  'node scripts/test-lat-1.mjs': 10,
  'node scripts/test-legacy-hs-mapping.mjs': 10,
  'node scripts/test-legal-basis.mjs': 10,
  'node scripts/test-llm-timeout-theo-buoc.mjs': 10,
  'node scripts/test-merge-community.mjs': 10,
  'node scripts/test-nguon-loai.mjs': 10,
  'node scripts/test-plhq-registry.mjs': 10,
  'node scripts/test-precedent-cross-source.mjs': 10,
  'node scripts/test-quan-ly-skill.mjs': 10,
  'node scripts/test-rui-ro-phan-loai.mjs': 10,
  'node scripts/test-tri-thuc-tim-theo-nghia.mjs': 10,
  'node scripts/test-validate-community.mjs': 10,
});

/**
 * Đọc tệp danh sách test, bỏ qua dòng trống và dòng chú thích `#`.
 * @param {string} [duongDan]
 * @returns {{ dong: number, lenh: string }[]}
 */
export function docDanhSachTest(duongDan = DANH_SACH_MAC_DINH) {
  const tep = duongDan ? path.resolve(duongDan) : DANH_SACH_MAC_DINH;
  const noiDung = readFileSync(tep, 'utf8');
  const dongTep = noiDung.split(/\r?\n/);
  const ketQua = [];

  for (let i = 0; i < dongTep.length; i += 1) {
    const lenh = dongTep[i].trim();
    if (!lenh || lenh.startsWith('#')) continue;
    ketQua.push({ dong: i + 1, lenh });
  }
  return ketQua;
}

/**
 * Phân tích biểu thức `--lat=<k>/<N>` (1-based: 1 <= k <= N, N >= 1).
 * @param {string} latRaw
 * @returns {{ k: number, n: number, loi: string | null }}
 */
export function phanTichLat(latRaw) {
  const khop = String(latRaw ?? '').match(/^(\d+)\/(\d+)$/);
  if (!khop) {
    return { k: 0, n: 0, loi: `Giá trị --lat=${latRaw} không hợp lệ (định dạng đúng: <k>/<N>, ví dụ 1/8).` };
  }
  const k = Number(khop[1]);
  const n = Number(khop[2]);
  if (!Number.isInteger(n) || n < 1) {
    return { k, n, loi: `Tổng số lát N trong --lat=${latRaw} phải là số nguyên >= 1.` };
  }
  if (!Number.isInteger(k) || k < 1 || k > n) {
    return { k, n, loi: `Chỉ số lát k trong --lat=${latRaw} nằm ngoài phạm vi [1..${n}].` };
  }
  return { k, n, loi: null };
}

/**
 * Tra trọng số ước tính của một dòng lệnh test.
 * @param {string} lenh
 * @param {Record<string, number>} [bangTrongSo]
 * @returns {number}
 */
export function tinhTrongSoLenh(lenh, bangTrongSo = BANG_TRONG_SO_MAC_DINH) {
  const bang = bangTrongSo || BANG_TRONG_SO_MAC_DINH;
  const w = bang[lenh];
  if (typeof w === 'number' && Number.isFinite(w) && w > 0) return w;
  return TRONG_SO_MAC_DINH;
}

/**
 * Phân bổ toàn bộ `danhSach` vào `soLat` lát bằng thuật toán lai:
 *   - Bước 1 (LPT cho bài nặng): các lệnh có trọng số > TRONG_SO_MAC_DINH được sắp giảm dần theo
 *     `(trongSo DESC, chiSoGoc ASC)` rồi gán vào lát đang nhẹ nhất `(tongTrongSo ASC, soLenh ASC, lat ASC)`.
 *   - Bước 2 (Rải đều + xen kẽ `i mod N` cho bài thường): các lệnh còn lại duyệt theo thứ tự gốc `i`,
 *     ưu tiên lát đang có `(tongTrongSo ASC, soLenh ASC, lat === (i % soLat) ? 0 : 1, lat ASC)`.
 *     Khi bảng trọng số rỗng `{}`, quy tắc này suy biến chính xác 100% về chia xen kẽ `i mod N`.
 *   - Bước 3 (Ổn định thứ tự): mỗi lát được sắp lại theo `chiSoGoc ASC` để luôn chạy đúng thứ tự từ trên xuống.
 */
export function phanBoCacLat(danhSach, soLat, bangTrongSo = BANG_TRONG_SO_MAC_DINH) {
  if (!Number.isInteger(soLat) || soLat < 1) {
    throw new Error(`soLat không hợp lệ: ${soLat}`);
  }
  const cacLat = Array.from({ length: soLat }, () => []);
  const tongTrongSo = Array.from({ length: soLat }, () => 0);

  const coChiSo = danhSach.map((muc, chiSoGoc) => ({
    dong: muc.dong,
    lenh: muc.lenh,
    chiSoGoc,
    soThuTu: chiSoGoc + 1,
    trongSo: tinhTrongSoLenh(muc.lenh, bangTrongSo),
  }));

  if (soLat === 1) {
    for (const m of coChiSo) {
      cacLat[0].push({ dong: m.dong, lenh: m.lenh, soThuTu: m.soThuTu, trongSo: m.trongSo });
      tongTrongSo[0] += m.trongSo;
    }
    return { cacLat, tongTrongSo };
  }

  const baiNang = coChiSo
    .filter((m) => m.trongSo > TRONG_SO_MAC_DINH)
    .sort((a, b) => (b.trongSo - a.trongSo) || (a.chiSoGoc - b.chiSoGoc));
  const baiThuong = coChiSo.filter((m) => m.trongSo <= TRONG_SO_MAC_DINH);

  for (const m of baiNang) {
    let latTotNhat = 0;
    for (let s = 1; s < soLat; s += 1) {
      if (
        tongTrongSo[s] < tongTrongSo[latTotNhat]
        || (tongTrongSo[s] === tongTrongSo[latTotNhat] && cacLat[s].length < cacLat[latTotNhat].length)
      ) {
        latTotNhat = s;
      }
    }
    cacLat[latTotNhat].push(m);
    tongTrongSo[latTotNhat] += m.trongSo;
  }

  for (const m of baiThuong) {
    const latUuTienMod = m.chiSoGoc % soLat;
    let latTotNhat = 0;
    for (let s = 1; s < soLat; s += 1) {
      const wDiff = tongTrongSo[s] - tongTrongSo[latTotNhat];
      if (wDiff < 0) {
        latTotNhat = s;
        continue;
      }
      if (wDiff > 0) continue;

      const cDiff = cacLat[s].length - cacLat[latTotNhat].length;
      if (cDiff < 0) {
        latTotNhat = s;
        continue;
      }
      if (cDiff > 0) continue;

      const sKhopMod = s === latUuTienMod ? 0 : 1;
      const totKhopMod = latTotNhat === latUuTienMod ? 0 : 1;
      if (sKhopMod < totKhopMod) {
        latTotNhat = s;
      }
    }
    cacLat[latTotNhat].push(m);
    tongTrongSo[latTotNhat] += m.trongSo;
  }

  const ketQuaLat = cacLat.map((lat) =>
    lat
      .sort((a, b) => a.chiSoGoc - b.chiSoGoc)
      .map(({ dong, lenh, soThuTu, trongSo }) => ({ dong, lenh, soThuTu, trongSo })),
  );

  return { cacLat: ketQuaLat, tongTrongSo };
}

/**
 * Lấy danh sách lệnh của riêng lát `k` trên `n` lát (`1 <= k <= n`).
 */
export function chiaLatDanhSach(danhSach, k, n, bangTrongSo = BANG_TRONG_SO_MAC_DINH) {
  const { cacLat, tongTrongSo } = phanBoCacLat(danhSach, n, bangTrongSo);
  return {
    danhSachLat: cacLat[k - 1],
    trongSoLat: tongTrongSo[k - 1],
    tongTrongSoTatCa: tongTrongSo.reduce((a, b) => a + b, 0),
    tongTrongSoTheoLat: tongTrongSo,
  };
}

/**
 * Tìm mọi tệp log ứng viên của lát `k` trong `thuMucLog`, hỗ trợ đồng thời:
 *   - Cấu trúc phẳng: `<thuMucLog>/npm-test-shard-<k>.log` (hoặc `npm-test-shard-<k>-*.log`).
 *   - Cấu trúc thư mục con (`merge-multiple: false`): `<thuMucLog>/npm-test-shard-<k>/npm-test-shard-<k>.log`
 *     hoặc các thư mục khớp tiền tố `npm-test-shard-<k>-...` (ví dụ `-attempt-1`, `-attempt-2` khi chạy lại lát CI).
 * Biên phi chữ số `(?:$|[^0-9].*)` giữ lát `1` không bao giờ khớp nhầm sang `npm-test-shard-10`.
 * @param {string} thuMucLog
 * @param {number} k
 * @returns {string[]}
 */
export function timUngVienLogLat(thuMucLog, k) {
  const goc = path.resolve(thuMucLog);
  if (!existsSync(goc)) return [];

  const reTenThuMuc = new RegExp(`^npm-test-shard-${k}(?:$|[^0-9].*)$`);
  const reTenTep = new RegExp(`^npm-test-shard-${k}(?:$|[^0-9].*)\\.log$`);
  const daThay = new Set();
  const ketQua = [];

  const ghiNhan = (duongDan) => {
    const tuyetDoi = path.resolve(duongDan);
    if (daThay.has(tuyetDoi)) return;
    try {
      if (statSync(tuyetDoi).isFile()) {
        daThay.add(tuyetDoi);
        ketQua.push(tuyetDoi);
      }
    } catch {
      // Bỏ qua nếu đường dẫn không tồn tại hoặc không phải tệp thường
    }
  };

  ghiNhan(path.join(goc, `npm-test-shard-${k}.log`));

  let mucCon = [];
  try {
    mucCon = readdirSync(goc, { withFileTypes: true });
  } catch {
    return ketQua;
  }

  for (const muc of mucCon) {
    const duongDanMuc = path.join(goc, muc.name);
    if (muc.isFile() && reTenTep.test(muc.name)) {
      ghiNhan(duongDanMuc);
      continue;
    }
    if (muc.isDirectory() && reTenThuMuc.test(muc.name)) {
      ghiNhan(path.join(duongDanMuc, `npm-test-shard-${k}.log`));
      let trongThuMuc = [];
      try {
        trongThuMuc = readdirSync(duongDanMuc, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const con of trongThuMuc) {
        const pCon = path.join(duongDanMuc, con.name);
        if (con.isFile() && reTenTep.test(con.name)) {
          ghiNhan(pCon);
        } else if (con.isDirectory()) {
          ghiNhan(path.join(pCon, `npm-test-shard-${k}.log`));
        }
      }
    }
  }

  return ketQua;
}

function rutLanChayTuDuongDan(duongDan) {
  const cacKhop = [...String(duongDan).matchAll(/(?:^|[^a-zA-Z0-9])attempt-(\d+)(?:$|[^0-9])/gi)];
  if (cacKhop.length === 0) return 0;
  return Number(cacKhop.at(-1)[1]) || 0;
}

function docUngVienLogLat(duongDan, gocThuMucLog) {
  const noiDung = readFileSync(duongDan, 'utf8');
  const thongKe = statSync(duongDan);
  const tepChonTuongDoi = gocThuMucLog ? path.relative(gocThuMucLog, duongDan) : path.basename(duongDan);
  const cacDong = noiDung.split(/\r?\n/);
  let exitLat = null;
  const dongSach = [];

  for (const d of cacDong) {
    const mExit = d.match(/^[ \t]*EXIT=(-?\d+)[ \t]*$/);
    if (mExit) {
      exitLat = Number(mExit[1]);
      continue;
    }
    if (d.trim() === '=== ALL TESTS PASSED ===') {
      continue;
    }
    dongSach.push(d);
  }

  return {
    duongDan,
    tepChonTuongDoi,
    exitLat,
    coExit: exitLat !== null,
    laExit0: exitLat === 0,
    lanChay: rutLanChayTuDuongDan(tepChonTuongDoi),
    mtimeMs: thongKe.mtimeMs,
    kichThuoc: thongKe.size,
    dongSach,
  };
}

/**
 * Xếp hạng các tệp ứng viên của cùng lát `k` (OZV-810):
 *   1. Ưu tiên bản có dòng `EXIT=<n>` hợp lệ (loại bỏ bản log rách của lượt bị ngắt thiếu `EXIT=`).
 *   2. Ưu tiên chỉ số lượt chạy `attempt` cao nhất (lượt mới lỗi `attempt-2 (EXIT=1)` không bao giờ bị
 *      bản cũ `attempt-1 (EXIT=0)` che khuất).
 *   3. Khi cùng chỉ số `attempt` (hoặc không có hậu tố `attempt`), ưu tiên `EXIT=0` -> `mtimeMs` mới nhất -> kích thước đầy đủ nhất.
 */
function soSanhUngVienLogLat(a, b) {
  if (a.coExit !== b.coExit) return a.coExit ? -1 : 1;
  if (a.lanChay !== b.lanChay) return b.lanChay - a.lanChay;
  if (a.laExit0 !== b.laExit0) return a.laExit0 ? -1 : 1;
  if (a.mtimeMs !== b.mtimeMs) return b.mtimeMs - a.mtimeMs;
  if (a.kichThuoc !== b.kichThuoc) return b.kichThuoc - a.kichThuoc;
  return b.duongDan.localeCompare(a.duongDan);
}

/**
 * Ghép `soLat` tệp log (`npm-test-shard-1.log` .. `npm-test-shard-N.log`) thành một tệp log tổng
 * tương thích tuyệt đối với `scripts/dem-ca-test.mjs`.
 */
export function gopLogCacLat({
  thuMucLog,
  soLat,
  tepGop,
  ketQuaJob = 'success',
  tepTomTat = `${tepGop}.summary.md`,
}) {
  if (!thuMucLog || !tepGop || !Number.isInteger(soLat) || soLat < 1) {
    throw new Error('Tham số gopLogCacLat không hợp lệ (cần thuMucLog, tepGop và soLat >= 1).');
  }

  const gocThuMucLog = path.resolve(thuMucLog);
  const cacPhanLog = [];
  const chiTietLat = [];
  let tatCaLatXanh = true;

  for (let k = 1; k <= soLat; k += 1) {
    const tenTepChuan = `npm-test-shard-${k}.log`;
    const cacDuongDanUngVien = timUngVienLogLat(gocThuMucLog, k);
    cacPhanLog.push(`# ── BẮT ĐẦU LOG LÁT ${k}/${soLat} ──`);

    if (cacDuongDanUngVien.length === 0) {
      tatCaLatXanh = false;
      const dongLoi = `FAIL [lát ${k}/${soLat}] thiếu tệp log artifact (${tenTepChuan}) — job lát có thể đã sập hoặc bị huỷ`;
      cacPhanLog.push(dongLoi);
      chiTietLat.push({
        lat: k,
        tonTai: false,
        exit: null,
        xanh: false,
        ghiChu: 'thiếu artifact log',
        tepChon: null,
        soUngVien: 0,
      });
      continue;
    }

    const cacUngVien = cacDuongDanUngVien.map((p) => docUngVienLogLat(p, gocThuMucLog)).sort(soSanhUngVienLogLat);
    const chon = cacUngVien[0];
    const { exitLat, dongSach, tepChonTuongDoi } = chon;
    const hauToUngVien = cacUngVien.length > 1 ? ` (chọn ${tepChonTuongDoi} trong ${cacUngVien.length} bản)` : '';

    cacPhanLog.push(dongSach.join('\n'));

    if (exitLat === null) {
      tatCaLatXanh = false;
      cacPhanLog.push(`FAIL [lát ${k}/${soLat}] tệp log không có dòng EXIT=<n> cuối lát`);
      chiTietLat.push({
        lat: k,
        tonTai: true,
        exit: null,
        xanh: false,
        ghiChu: `thiếu EXIT=${hauToUngVien}`,
        tepChon: tepChonTuongDoi,
        soUngVien: cacUngVien.length,
      });
    } else if (exitLat !== 0) {
      tatCaLatXanh = false;
      cacPhanLog.push(`FAIL [lát ${k}/${soLat}] kết thúc với EXIT=${exitLat} (khác 0)`);
      chiTietLat.push({
        lat: k,
        tonTai: true,
        exit: exitLat,
        xanh: false,
        ghiChu: `EXIT=${exitLat}${hauToUngVien}`,
        tepChon: tepChonTuongDoi,
        soUngVien: cacUngVien.length,
      });
    } else {
      chiTietLat.push({
        lat: k,
        tonTai: true,
        exit: 0,
        xanh: true,
        ghiChu: `OK${hauToUngVien}`,
        tepChon: tepChonTuongDoi,
        soUngVien: cacUngVien.length,
      });
    }
  }

  if (ketQuaJob !== 'success') {
    tatCaLatXanh = false;
    cacPhanLog.push(`FAIL [needs.test-shard] trạng thái tổng của ma trận là "${ketQuaJob}" (yêu cầu "success")`);
  }

  if (tatCaLatXanh) {
    cacPhanLog.push('=== ALL TESTS PASSED ===');
    cacPhanLog.push('EXIT=0');
  } else {
    cacPhanLog.push('EXIT=1');
  }

  mkdirSync(path.dirname(path.resolve(tepGop)), { recursive: true });
  writeFileSync(path.resolve(tepGop), `${cacPhanLog.join('\n')}\n`, 'utf8');

  const bangMd = [
    `### Tổng hợp ${soLat} lát kiểm thử (\`test-shard\` → \`test\`)`,
    '',
    '| Lát | Có tệp log | Mã thoát (`EXIT`) | Trạng thái | Ghi chú |',
    '| :---: | :---: | :---: | :---: | --- |',
    ...chiTietLat.map(
      (c) => `| ${c.lat}/${soLat} | ${c.tonTai ? 'Có' : 'THIẾU'} | ${c.exit ?? 'N/A'} | ${c.xanh ? 'XANH' : 'ĐỎ'} | ${c.ghiChu} |`,
    ),
    '',
    `- Kết quả ma trận \`needs.test-shard.result\`: \`${ketQuaJob}\``,
    `- Kết luận gom lát: **${tatCaLatXanh ? 'XANH (EXIT=0)' : 'ĐỎ (EXIT=1)'}**`,
    '',
  ].join('\n');

  if (tepTomTat) {
    writeFileSync(path.resolve(tepTomTat), bangMd, 'utf8');
  }

  return {
    xanh: tatCaLatXanh,
    maThoat: tatCaLatXanh ? 0 : 1,
    chiTietLat,
    bangMd,
  };
}

function phanTichThamSo(args) {
  let tuRaw = null;
  let latRaw = null;
  let khongDung = false;
  let tepDanhSach = DANH_SACH_MAC_DINH;
  let tepTrongSo = null;
  let tepGopLog = null;
  let thuMucLog = null;
  let soLatGopRaw = null;
  let ketQuaJob = 'success';

  for (const arg of args) {
    if (arg === '--khong-dung') {
      khongDung = true;
      continue;
    }
    if (arg.startsWith('--tu=')) {
      tuRaw = arg.slice('--tu='.length);
      continue;
    }
    if (arg.startsWith('--lat=')) {
      latRaw = arg.slice('--lat='.length);
      continue;
    }
    if (arg.startsWith('--trong-so=')) {
      const giaTri = arg.slice('--trong-so='.length).trim();
      if (!giaTri) return { loi: 'Thiếu đường dẫn sau `--trong-so=`.' };
      tepTrongSo = path.resolve(giaTri);
      continue;
    }
    if (arg.startsWith('--danh-sach=')) {
      const giaTri = arg.slice('--danh-sach='.length).trim();
      if (!giaTri) {
        return { loi: 'Thiếu đường dẫn sau `--danh-sach=`.' };
      }
      tepDanhSach = path.resolve(giaTri);
      continue;
    }
    if (arg.startsWith('--gop-log=')) {
      const giaTri = arg.slice('--gop-log='.length).trim();
      if (!giaTri) return { loi: 'Thiếu đường dẫn sau `--gop-log=`.' };
      tepGopLog = path.resolve(giaTri);
      continue;
    }
    if (arg.startsWith('--thu-muc-log=')) {
      const giaTri = arg.slice('--thu-muc-log='.length).trim();
      if (!giaTri) return { loi: 'Thiếu đường dẫn sau `--thu-muc-log=`.' };
      thuMucLog = path.resolve(giaTri);
      continue;
    }
    if (arg.startsWith('--so-lat=')) {
      soLatGopRaw = arg.slice('--so-lat='.length).trim();
      continue;
    }
    if (arg.startsWith('--ket-qua-job=')) {
      ketQuaJob = arg.slice('--ket-qua-job='.length).trim() || 'success';
      continue;
    }
    return { loi: `Tham số không hợp lệ: ${arg}` };
  }

  if (tuRaw !== null && latRaw !== null) {
    return { loi: 'Không dùng đồng thời `--tu=` và `--lat=`.' };
  }

  return {
    tuRaw,
    latRaw,
    khongDung,
    tepDanhSach,
    tepTrongSo,
    tepGopLog,
    thuMucLog,
    soLatGopRaw,
    ketQuaJob,
    loi: null,
  };
}

export function chinh(argv = process.argv) {
  const thamSo = phanTichThamSo(argv.slice(2));
  if (thamSo.loi) {
    console.error(`Lỗi tham số: ${thamSo.loi}`);
    console.error(
      'Dùng: node scripts/chay-danh-sach-test.mjs [--tu=<n>] [--lat=<k>/<N>] [--trong-so=<tệp.json>] [--khong-dung] [--danh-sach=<tệp>]',
    );
    return 2;
  }

  // Chế độ gom log của N lát trên job `test` cuối cùng
  if (thamSo.tepGopLog !== null) {
    if (!thamSo.thuMucLog || !thamSo.soLatGopRaw || !/^\d+$/.test(thamSo.soLatGopRaw)) {
      console.error('Lỗi tham số: `--gop-log=` cần đi kèm `--thu-muc-log=<thư-mục>` và `--so-lat=<N>`.');
      return 2;
    }
    const soLat = Number(thamSo.soLatGopRaw);
    if (!Number.isInteger(soLat) || soLat < 1) {
      console.error(`Lỗi tham số: --so-lat=${thamSo.soLatGopRaw} phải >= 1.`);
      return 2;
    }
    const kqGop = gopLogCacLat({
      thuMucLog: thamSo.thuMucLog,
      soLat,
      tepGop: thamSo.tepGopLog,
      ketQuaJob: thamSo.ketQuaJob,
    });
    console.log(kqGop.bangMd);
    return kqGop.maThoat;
  }

  let danhSach;
  try {
    danhSach = docDanhSachTest(thamSo.tepDanhSach);
  } catch (e) {
    console.error(`Không đọc được danh sách test (${thamSo.tepDanhSach}): ${e.message}`);
    return 2;
  }

  const tong = danhSach.length;
  if (tong === 0) {
    console.error(`Danh sách test rỗng: ${thamSo.tepDanhSach}`);
    return 2;
  }

  // Chế độ chia lát `--lat=<k>/<N>`
  if (thamSo.latRaw !== null) {
    const lat = phanTichLat(thamSo.latRaw);
    if (lat.loi) {
      console.error(`Lỗi tham số: ${lat.loi}`);
      return 2;
    }
    let bangTrongSo = BANG_TRONG_SO_MAC_DINH;
    if (thamSo.tepTrongSo !== null) {
      try {
        bangTrongSo = JSON.parse(readFileSync(thamSo.tepTrongSo, 'utf8'));
      } catch (e) {
        console.error(`Không đọc được tệp trọng số (${thamSo.tepTrongSo}): ${e.message}`);
        return 2;
      }
    }

    const { danhSachLat, trongSoLat, tongTrongSoTatCa } = chiaLatDanhSach(
      danhSach,
      lat.k,
      lat.n,
      bangTrongSo,
    );
    console.log(
      `=== LÁT ${lat.k}/${lat.n}: ${danhSachLat.length}/${tong} lệnh (trọng số ước tính ${trongSoLat}s / tổng ${tongTrongSoTatCa}s) ===`,
    );

    const loiLat = [];
    for (let idx = 0; idx < danhSachLat.length; idx += 1) {
      const item = danhSachLat[idx];
      const soThuTu = item.soThuTu;
      console.log(`\n[${soThuTu}/${tong}] (lát ${lat.k}/${lat.n} · ${idx + 1}/${danhSachLat.length}) ${item.lenh}`);

      const t0 = Date.now();
      const kq = spawnSync(item.lenh, { shell: true, stdio: 'inherit', cwd: GOC });
      const giay = ((Date.now() - t0) / 1000).toFixed(2);
      const ma = typeof kq.status === 'number' ? kq.status : 1;

      if (kq.error) {
        console.error(`Lỗi khởi chạy [${soThuTu}/${tong}] (dòng ${item.dong}): ${kq.error.message}`);
      } else if (kq.signal) {
        console.error(`Lệnh [${soThuTu}/${tong}] (dòng ${item.dong}) bị ngắt bởi tín hiệu ${kq.signal}.`);
      }

      if (ma !== 0) {
        if (!thamSo.khongDung) {
          console.error(`Dừng tại [${soThuTu}/${tong}] (lát ${lat.k}/${lat.n}, dòng ${item.dong}, mã thoát ${ma}, ${giay}s): ${item.lenh}`);
          return ma;
        }
        console.error(`Ghi nhận lỗi [${soThuTu}/${tong}] (lát ${lat.k}/${lat.n}, dòng ${item.dong}, mã thoát ${ma}, ${giay}s): ${item.lenh}`);
        loiLat.push({ soThuTu, dong: item.dong, lenh: item.lenh, ma, signal: kq.signal || null });
      } else {
        console.log(`  ↳ hoàn tất [${soThuTu}/${tong}] sau ${giay}s`);
      }
    }

    if (loiLat.length > 0) {
      console.error(`\n=== TỔNG KẾT LÁT ${lat.k}/${lat.n} --khong-dung: ${loiLat.length}/${danhSachLat.length} lệnh lỗi ===`);
      for (const m of loiLat) {
        const tinHieu = m.signal ? `, signal ${m.signal}` : '';
        console.error(`  - [${m.soThuTu}/${tong}] (dòng ${m.dong}, mã thoát ${m.ma}${tinHieu}): ${m.lenh}`);
      }
      return 1;
    }

    console.log('\n=== ALL TESTS PASSED ===');
    return 0;
  }

  // Chế độ mặc định (không truyền `--lat`): giữ nguyên hành vi 100% tương thích ngược
  let tu = 1;
  if (thamSo.tuRaw !== null) {
    if (!/^\d+$/.test(thamSo.tuRaw)) {
      console.error(`Giá trị --tu=${thamSo.tuRaw} không hợp lệ (phải là số nguyên trong [1..${tong}]).`);
      return 2;
    }
    tu = Number(thamSo.tuRaw);
    if (!Number.isInteger(tu) || tu < 1 || tu > tong) {
      console.error(`Giá trị --tu=${tu} nằm ngoài phạm vi [1..${tong}].`);
      return 2;
    }
  }

  const loi = [];
  for (let i = tu - 1; i < tong; i += 1) {
    const soThuTu = i + 1;
    const item = danhSach[i];
    console.log(`\n[${soThuTu}/${tong}] ${item.lenh}`);

    const kq = spawnSync(item.lenh, { shell: true, stdio: 'inherit', cwd: GOC });
    const ma = typeof kq.status === 'number' ? kq.status : 1;

    if (kq.error) {
      console.error(`Lỗi khởi chạy [${soThuTu}/${tong}] (dòng ${item.dong}): ${kq.error.message}`);
    } else if (kq.signal) {
      console.error(`Lệnh [${soThuTu}/${tong}] (dòng ${item.dong}) bị ngắt bởi tín hiệu ${kq.signal}.`);
    }

    if (ma !== 0) {
      if (!thamSo.khongDung) {
        console.error(`Dừng tại [${soThuTu}/${tong}] (dòng ${item.dong}, mã thoát ${ma}): ${item.lenh}`);
        return ma;
      }
      console.error(`Ghi nhận lỗi [${soThuTu}/${tong}] (dòng ${item.dong}, mã thoát ${ma}): ${item.lenh}`);
      loi.push({ soThuTu, dong: item.dong, lenh: item.lenh, ma, signal: kq.signal || null });
    }
  }

  if (loi.length > 0) {
    const soDaChay = tong - (tu - 1);
    console.error(`\n=== TỔNG KẾT --khong-dung: ${loi.length}/${soDaChay} lệnh lỗi ===`);
    for (const m of loi) {
      const tinHieu = m.signal ? `, signal ${m.signal}` : '';
      console.error(`  - [${m.soThuTu}/${tong}] (dòng ${m.dong}, mã thoát ${m.ma}${tinHieu}): ${m.lenh}`);
    }
    return 1;
  }

  console.log('\n=== ALL TESTS PASSED ===');
  return 0;
}

const laChinh = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
  }
})();

if (laChinh) {
  process.exit(chinh(process.argv));
}
