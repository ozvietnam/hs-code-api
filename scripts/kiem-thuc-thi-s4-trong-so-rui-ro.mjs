#!/usr/bin/env node
// Cổng kiểm thực thi đơn vị cho Mô-đun S4 (lib/tri-thuc/trong-so-rui-ro.js).
// Kiểm vệ sinh tệp, công tắc chữ thường, 4 lớp rủi ro, bất biến L3 / L6 / 7a / Q3 / NĐ 37/2026,
// chuyển tiếp ngày giờ Việt Nam (+07:00) và độ trễ tất định < 50 ms mỗi ca.
// Thuần ngoại tuyến: 0 LLM, 0 mạng, 0 Postgres.

import { createRequire } from 'node:module';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import './ghim-xang-dau-2026.mjs';
import { GOC, co, doc, docJson, boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-thuc-thi-s4-trong-so-rui-ro');

const TEP_MO_DUN = 'lib/tri-thuc/trong-so-rui-ro.js';
const TEP_KIEM_NAY = 'scripts/kiem-thuc-thi-s4-trong-so-rui-ro.mjs';

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_VIET_HOA = new RegExp(`\\bH${'S_'}[A-Z0-9_]+\\b`, 'g');

const bangCo = docJson('data/luat/bang-co.json');
const coDaKhai = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

// ── 1. Kiểm vệ sinh tệp: 0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 LLM, 0 mạng ────────────────────────
for (const tep of [TEP_MO_DUN, TEP_KIEM_NAY]) {
  const tonTai = co(tep);
  kiem(`tồn tại tệp ${tep}`, tonTai);
  if (!tonTai) continue;
  const noiDung = doc(tep);
  kiem(`không chứa ký tự phần trăm trong ${tep}`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...new Set([...noiDung.matchAll(RE_CO_VIET_HOA)].map((m) => m[0]))].filter(
    (ten) => !coDaKhai.has(ten),
  );
  kiem(`không chứa cờ viết hoa chưa khai trong ${tep}`, coLa.length === 0, coLa.join(', '));
}

const maNguonS4 = doc(TEP_MO_DUN);
const dauVetCam = [
  { ten: 'không nạp llm/llm-tier/llm-privacy', re: /require\(\s*['"][^'"]*llm/i },
  { ten: 'không gọi fetch mạng', re: /\bfetch\s*\(/ },
  { ten: 'không nạp http/https', re: /require\(\s*['"](?:node:)?https?['"]\s*\)/ },
  { ten: 'không gọi truy vấn Postgres trực tiếp', re: /\blayPool\b|\bdb\.query\b/ },
  { ten: 'không dùng toUpperCase khi đọc công tắc', re: /CO_TRIEN_KHAI\s*\.\s*toUpperCase/ },
];
for (const d of dauVetCam) {
  kiem(`vệ sinh kiến trúc S4: ${d.ten}`, !d.re.test(maNguonS4));
}

// ── 2. Kiểm giao diện xuất & công tắc chữ thường (từ chối cờ viết hoa) ────────────────────────────
const mod = require(path.join(GOC, TEP_MO_DUN));
const { CO_TRIEN_KHAI, CO_RUI_RO, dangBatTrongSoRuiRo, tinhTrongSoRuiRo } = mod;

kiem('xuất đủ CO_TRIEN_KHAI, CO_RUI_RO, dangBatTrongSoRuiRo, tinhTrongSoRuiRo',
  CO_TRIEN_KHAI === 'hs_trong_so_rui_ro_thue'
    && typeof CO_RUI_RO === 'object'
    && typeof dangBatTrongSoRuiRo === 'function'
    && typeof tinhTrongSoRuiRo === 'function');

kiem('công tắc mặc định TẮT khi env rỗng hoặc không truyền',
  dangBatTrongSoRuiRo({}) === false
    && dangBatTrongSoRuiRo(null) === false
    && dangBatTrongSoRuiRo({ [CO_TRIEN_KHAI]: '0' }) === false
    && dangBatTrongSoRuiRo({ [CO_TRIEN_KHAI]: 'false' }) === false);

kiem('công tắc BẬT khi đặt đúng khóa chữ thường hs_trong_so_rui_ro_thue',
  dangBatTrongSoRuiRo({ [CO_TRIEN_KHAI]: '1' }) === true
    && dangBatTrongSoRuiRo({ [CO_TRIEN_KHAI]: 'true' }) === true
    && dangBatTrongSoRuiRo({ [CO_TRIEN_KHAI]: 'on' }) === true);

const khoaVietHoa = CO_TRIEN_KHAI.toUpperCase();
kiem('từ chối cờ viết hoa: chỉ bật theo khóa chữ thường, không đọc ngầm khóa viết hoa',
  dangBatTrongSoRuiRo({ [khoaVietHoa]: '1' }) === false
    && dangBatTrongSoRuiRo({ [khoaVietHoa]: 'true' }) === false
    && dangBatTrongSoRuiRo({ [khoaVietHoa]: 'on' }) === false);

// Kiểm trực tiếp trên process.env thật (bảo vệ trên Windows case-insensitive)
const _coCuThuong = Object.keys(process.env).includes(CO_TRIEN_KHAI) ? process.env[CO_TRIEN_KHAI] : undefined;
const _coCuHoa = Object.keys(process.env).includes(khoaVietHoa) ? process.env[khoaVietHoa] : undefined;
let kqEnvHoa = true;
let kqEnvThuong = false;
try {
  delete process.env[CO_TRIEN_KHAI];
  delete process.env[khoaVietHoa];
  process.env[khoaVietHoa] = '1';
  kqEnvHoa = dangBatTrongSoRuiRo(process.env);
  delete process.env[khoaVietHoa];
  process.env[CO_TRIEN_KHAI] = '1';
  kqEnvThuong = dangBatTrongSoRuiRo(process.env);
} finally {
  delete process.env[CO_TRIEN_KHAI];
  delete process.env[khoaVietHoa];
  if (_coCuThuong !== undefined) process.env[CO_TRIEN_KHAI] = _coCuThuong;
  if (_coCuHoa !== undefined) process.env[khoaVietHoa] = _coCuHoa;
}
kiem('từ chối cờ viết hoa ngay trên process.env thật (chống case-insensitive trên Windows)',
  kqEnvHoa === false && kqEnvThuong === true);

// ── 3. Kiểm chi tiết toàn bộ 7 ca mẫu hợp đồng ────────────────────────────────────────────────────
const dsMau = docJson('docs/hop-dong/mau/s4-trong-so-rui-ro.json').mau || [];
const theoId = new Map(dsMau.map((m) => [m.id, m]));

// s4-01: RCEP tối ưu hơn ACFTA (39076100)
const kq01 = await tinhTrongSoRuiRo(theoId.get('s4-01').dauVao);
kiem('s4-01 chi tiết: ftaTotNhat=rcepC, thueTotNhat=0, coCanXin=RCEP, trangThaiKhuyenNghi=CAN_SOAT_CO_DIEU_KIEN',
  kq01.maChinhGiuNguyen === '39076100'
    && kq01.mucRuiRo === 'TRUNG_BINH'
    && kq01.trangThaiKhuyenNghi === 'CAN_SOAT_CO_DIEU_KIEN'
    && kq01.lop1Thue.ftaTotNhat?.fta === 'rcepC'
    && kq01.lop1Thue.thueTotNhat === 0
    && kq01.lop1Thue.coCanXin === 'RCEP'
    && kq01.coRuiRo.includes('RCEP_TOI_UU_HON_ACFTA')
    && !kq01.coRuiRo.includes('CHENH_LECH_THUE_CAO'));

// s4-02: Chênh lệch 25 điểm thuế + tiền lệ TB-TCHQ ngược chiều (85369094 vs 85369012)
const kq02 = await tinhTrongSoRuiRo(theoId.get('s4-02').dauVao);
kiem('s4-02 chi tiết: giữ nguyên 85369094 (L3), biên độ 25, CAN_SOAT_LAI_KHONG_TU_CHOT, đối chiếu 85369012',
  kq02.maChinhGiuNguyen === '85369094'
    && kq02.mucRuiRo === 'CAO'
    && kq02.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT'
    && kq02.lop1Thue.bienDoChenhLech === 25
    && kq02.lop3TienLe.trangThai === 'CO_NGUOC_CHIEU'
    && kq02.lop3TienLe.maDeXuatDoiChieu.includes('85369012')
    && kq02.lop3TienLe.danhSachTB.length >= 1);

// s4-03: Máy in phun đơn sắc 84433940 (Q3 — mã đỏ nhưng miễn theo điều kiện)
const kq03 = await tinhTrongSoRuiRo(theoId.get('s4-03').dauVao);
kiem('s4-03 chi tiết: trangThaiKTCN=CO_DIEU_KIEN_MIEN, trích nguyên văn dieuKien lĩnh vực in (11/2024/TT-BTTTT sửa 22/2018/TT-BTTTT)',
  kq03.maChinhGiuNguyen === '84433940'
    && kq03.mucRuiRo === 'TRUNG_BINH'
    && kq03.trangThaiKhuyenNghi === 'CAN_SOAT_CO_DIEU_KIEN'
    && kq03.lop2ChinhSach.trangThaiKTCN === 'CO_DIEU_KIEN_MIEN'
    && kq03.coRuiRo.includes('CO_DIEU_KIEN_KTCN')
    && kq03.lop2ChinhSach.nghiaVuKTCN.some(
      (nv) => (nv.soHieu === '11/2024/TT-BTTTT' || nv.soHieu === '22/2018/TT-BTTTT') && Boolean(nv.dieuKien),
    ));

// s4-04: MFN=0 sẵn dù ACFTA (-CN), vẫn có KDTV bắt buộc (10019911)
const kq04 = await tinhTrongSoRuiRo(theoId.get('s4-04').dauVao);
kiem('s4-04 chi tiết: MFN_BANG_0_SAN + trangThaiKTCN=CO_NGHIA_VU (KDTV 01/2024/TT-BNNPTNT)',
  kq04.maChinhGiuNguyen === '10019911'
    && kq04.mucRuiRo === 'TRUNG_BINH'
    && kq04.trangThaiKhuyenNghi === 'CAN_SOAT_CO_DIEU_KIEN'
    && kq04.lop2ChinhSach.trangThaiKTCN === 'CO_NGHIA_VU'
    && kq04.coRuiRo.includes('MFN_BANG_0_SAN')
    && !kq04.coRuiRo.includes('CHENH_LECH_THUE_CAO'));

// s4-07: CBPG 2652/QĐ-BCT + RCEP (54023310)
const kq07 = await tinhTrongSoRuiRo(theoId.get('s4-07').dauVao);
kiem('s4-07 chi tiết: CAO + CAN_SOAT_LAI_KHONG_TU_CHOT + NHANH_CO_CBPG (2652/QĐ-BCT) + RCEP_TOI_UU_HON_ACFTA',
  kq07.maChinhGiuNguyen === '54023310'
    && kq07.mucRuiRo === 'CAO'
    && kq07.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT'
    && kq07.lop1Thue.cbpg.coCbpg === true
    && kq07.lop1Thue.cbpg.quyetDinh.includes('2652/QĐ-BCT')
    && kq07.coRuiRo.includes('RCEP_TOI_UU_HON_ACFTA')
    && kq07.coRuiRo.includes('NHANH_CO_CBPG'));

// Kiểm Lỗi 1 (Nghị định 26/2023/NĐ-CP) + Lỗi 6 (0 ký tự phần trăm trên đầu ra JSON mọi ca mẫu)
kiem('căn cứ biểu thuế MFN là 26/2023/NĐ-CP và không chứa 26/2025/NĐ-CP trên các ca mẫu',
  [kq01, kq02, kq03, kq04, kq07].every((kq) => (
    kq.canCuPhapLy.thue.includes('26/2023/NĐ-CP')
    && !kq.canCuPhapLy.thue.includes('26/2025/NĐ-CP')
  )));

kiem('đầu ra JSON của mọi ca mẫu (gồm s4-07 CBPG) có 0 ký tự phần trăm',
  [kq01, kq02, kq03, kq04, kq07].every((kq) => !JSON.stringify(kq).includes(KY_TU_PHAN_TRAM)));

// ── 4. Ca biên bất biến L3 (tuyệt đối không đổi maChinh) ──────────────────────────────────────────
const kqBienL3 = await tinhTrongSoRuiRo({
  maChinh: '8536.90.94',
  danhSachUngVien: ['85369012', '85369094'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: false,
  thongTinHang: { tenHang: 'Đầu cos đồng', moTa: 'Chân bấm dây điện' },
  tuyChon: {
    tienLeNguocFn: () => [{ hs: '85369012', best: 1, tb: [{ so: '9999/TB-TCHQ', nam: 2025, ten: 'Đầu cos đồng', diem: 1, trungKhit: true }] }],
  },
});
kiem('ca biên L3: maChinhGiuNguyen giữ đúng chuỗi gốc 8536.90.94 kể cả khi tiền lệ khớp tuyệt đối mã khác',
  kqBienL3.maChinhGiuNguyen === '8536.90.94'
    && kqBienL3.lop3TienLe.maDeXuatDoiChieu.includes('85369012')
    && kqBienL3.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT');

// ── 5. Ca biên bất biến L6 (CHUA_KIEM vs KHONG_CO trên Lớp 2, Lớp 3, Lớp 4) ──────────────────────
const kqL6ChuaNap = await tinhTrongSoRuiRo({
  maChinh: '85369094',
  danhSachUngVien: ['85369094'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Đầu nối', moTa: 'Đầu nối hạ thế' },
  tuyChon: {
    trangThaiDanhMucFn: async () => ({ trangThai: 'CHUA_CO_DU_LIEU', soCapTepTinh: 0, postgres: false }),
    tinHieuDanhMucFn: async () => [],
  },
});
kiem('ca biên L6 (Lớp 4 chưa nạp): trả CHUA_KIEM, cấm trả KHONG_CO',
  kqL6ChuaNap.lop4Qd2079.trangThai === 'CHUA_KIEM' && kqL6ChuaNap.lop4Qd2079.trangThai !== 'KHONG_CO');

const kqL6DaNapSach = await tinhTrongSoRuiRo({
  maChinh: '85369094',
  danhSachUngVien: ['85369094'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Đầu nối', moTa: 'Đầu nối hạ thế' },
  tuyChon: {
    trangThaiDanhMucFn: async () => ({ trangThai: 'CO_DU_LIEU', soCapTepTinh: 10, postgres: false }),
    tinHieuDanhMucFn: async () => [],
  },
});
kiem('ca biên L6 (Lớp 4 đã nạp, không khớp): trả KHONG_CO',
  kqL6DaNapSach.lop4Qd2079.trangThai === 'KHONG_CO' && !kqL6DaNapSach.coRuiRo.includes('CO_TIN_HIEU_QD_2079'));

const kqL6LoiNguon = await tinhTrongSoRuiRo({
  maChinh: '99999999',
  danhSachUngVien: ['99999999'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: false,
  thongTinHang: null,
  tuyChon: {
    trangThaiDanhMucFn: async () => { throw new Error('loi-doc'); },
    tienLeNguocFn: () => { throw new Error('loi-tien-le'); },
  },
});
kiem('ca biên L6 (mã ngoài biểu + thiếu mô tả + lỗi nguồn): Lớp 2, 3, 4 đều trả CHUA_KIEM',
  kqL6LoiNguon.lop2ChinhSach.trangThaiKTCN === 'CHUA_KIEM'
    && kqL6LoiNguon.lop3TienLe.trangThai === 'CHUA_KIEM'
    && kqL6LoiNguon.lop4Qd2079.trangThai === 'CHUA_KIEM');

const kqL6ThieuThongTinHang = await tinhTrongSoRuiRo({
  maChinh: '39076100',
  danhSachUngVien: ['39076100'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: null,
});
kiem('ca biên L6 (Lớp 2 trên mã RECORDED nhưng thongTinHang=null): giữ CHUA_KIEM, cấm trả KHONG_CO',
  kqL6ThieuThongTinHang.lop2ChinhSach.trangThaiKTCN === 'CHUA_KIEM');

const kqL6Lop4MaKhongHopLe = await tinhTrongSoRuiRo({
  maChinh: 'INVALID',
  danhSachUngVien: [],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: false,
  thongTinHang: { tenHang: 'Hàng kiểm thử', moTa: 'Mã không hợp lệ' },
  tuyChon: {
    trangThaiDanhMucFn: async () => ({ trangThai: 'CO_DU_LIEU', soCapTepTinh: 10, postgres: false }),
    tinHieuDanhMucFn: async () => [],
  },
});
kiem('ca biên L6 (Lớp 4 khi không có mã HS 8 số hợp lệ nào để tra): trả CHUA_KIEM, cấm trả KHONG_CO',
  kqL6Lop4MaKhongHopLe.maChinhGiuNguyen === 'INVALID'
    && kqL6Lop4MaKhongHopLe.lop4Qd2079.trangThai === 'CHUA_KIEM');

// ── 6. Ca biên bất biến 7a (QD_2079_BAC_C tách rời khỏi canCuPhapLy và girRulesApplied) ───────────
const kq7a = await tinhTrongSoRuiRo({
  maChinh: '85369094',
  danhSachUngVien: ['85369094'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Đầu nối điện hạ thế', moTa: 'Dùng dưới 1000V' },
  tuyChon: {
    trangThaiDanhMucFn: async () => ({ trangThai: 'CO_DU_LIEU', soCapTepTinh: 2, postgres: false }),
    tinHieuDanhMucFn: async () => [
      { loai: 'DANH_MUC_RUI_RO', maKhop: '85369094', maLienQuan: '85369012', nhan: 'QD_2079_BAC_C', nguon: 'TEP_TINH' },
      { loai: 'DANH_MUC_RUI_RO', maKhop: '85369094', maLienQuan: '85369099', nhan: 'QD_2079_BAC_C_NOI_BO', nguon: 'TEP_TINH' },
    ],
  },
});
const chuoiCanCu7a = JSON.stringify(kq7a.canCuPhapLy || {});
const chuoiGir7a = JSON.stringify(kq7a.girRulesApplied || []);
kiem('ca biên 7a: QD_2079_BAC_C chỉ ở lop4Qd2079.tinHieuRuiRo, 0 rò rỉ vào canCuPhapLy và girRulesApplied',
  kq7a.lop4Qd2079.trangThai === 'CO_TIN_HIEU'
    && kq7a.lop4Qd2079.tinHieuRuiRo.length === 2
    && kq7a.coRuiRo.includes('CO_TIN_HIEU_QD_2079')
    && !chuoiCanCu7a.includes('QD_2079')
    && !chuoiCanCu7a.includes('2079/QĐ-TCHQ')
    && !chuoiGir7a.includes('QD_2079')
    && Array.isArray(kq7a.girRulesApplied)
    && kq7a.girRulesApplied.length === 0);

// ── 7. Ca biên Lớp 1: FTA cao hơn MFN (24031110) & tác động coCO trên biên độ chênh lệch ─────────
const kqFtaCao = await tinhTrongSoRuiRo({
  maChinh: '24031110',
  danhSachUngVien: ['24031110'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Thuốc lá hút đóng gói bán lẻ', moTa: 'Thuốc lá điếu hút tẩu' },
});
kiem('ca biên Lớp 1 (24031110): bật FTA_CAO_HON_MFN, không khuyên xin C/O, phát hiện 23/2019/QĐ-TTg hết hiệu lực',
  kqFtaCao.coRuiRo.includes('FTA_CAO_HON_MFN')
    && kqFtaCao.lop1Thue.coCanXin === null
    && kqFtaCao.lop2ChinhSach.vanBanHetHieuLuc.some((v) => v.soHieu === '23/2019/QĐ-TTg'));

const kqCoCOTrue = await tinhTrongSoRuiRo({
  ...theoId.get('s4-02').dauVao,
  coCO: true,
});
kiem('ca biên Lớp 1 (85369012 vs 85369094 khi coCO=true): thuế thực áp đều 0 nên bienDoChenhLech=0, bienDoChenhLechMfn=25',
  kqCoCOTrue.lop1Thue.bienDoChenhLech === 0
    && kqCoCOTrue.lop1Thue.bienDoChenhLechMfn === 25
    && !kqCoCOTrue.coRuiRo.includes('CHENH_LECH_THUE_CAO')
    && kqCoCOTrue.coRuiRo.includes('CANH_BAO_TIEN_LE_NGUOC'));

// Lỗi 2: kiểm 12112090/CN (ACFTA=0 < MFN=5 < RCEP=20) và 72139990/CN (RCEP=3 < MFN=10 < ACFTA=15)
const kq1211 = await tinhTrongSoRuiRo({
  maChinh: '12112090',
  danhSachUngVien: ['12112090'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Rễ nhân sâm khô', moTa: 'Rễ nhân sâm nguyên củ sấy khô' },
});
kiem('ca biên Lớp 1 (12112090/CN: ACFTA=0, MFN=5, RCEP=20): KHÔNG bật FTA_CAO_HON_MFN, khuyên C/O mẫu E mức 0',
  !kq1211.coRuiRo.includes('FTA_CAO_HON_MFN')
    && kq1211.lop1Thue.coCanXin === 'E'
    && kq1211.lop1Thue.thueTotNhat === 0);

const kq7213 = await tinhTrongSoRuiRo({
  maChinh: '72139990',
  danhSachUngVien: ['72139990'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Thép cuộn cán nóng', moTa: 'Thép thanh dạng cuộn không hợp kim' },
});
kiem('ca biên Lớp 1 (72139990/CN: ACFTA=15 > MFN=10 > RCEP=3): giữ coCanXin=RCEP, lời khuyên đổi sang RCEP không bỏ mọi C/O',
  kq7213.lop1Thue.coCanXin === 'RCEP'
    && kq7213.lop1Thue.thueTotNhat === 3
    && kq7213.loiKhuyenNghiepVu.includes('C/O RCEP ')
    && !kq7213.loiKhuyenNghiepVu.includes('không dùng C/O gây thiệt thuế'));

// Khai ngày 05/01/2028, sau ngày cuối mọi cột mức của biểu: mức FTA phải mang cờ và câu nói rõ. Ngày 05/01/2027: GTGT đọc theo ngày khai, mức 8 đã hết hạn không còn trong chuỗi
const khaiNgay = (maChinh, xuatXu, ngayKhai) => tinhTrongSoRuiRo({ maChinh, danhSachUngVien: [maChinh], xuatXu, ngayKhai, thongTinHang: { tenHang: 'Hàng mẫu thử tổng hợp', moTa: 'Hàng mẫu thử' } });
const [kqDe, kqCn, kq5810, kqSao] = [await khaiNgay('72193300', 'DE', '2028-01-05'), await khaiNgay('39076100', 'CN', '2028-01-05'), await khaiNgay('12141000', 'CN', '2027-01-05'), await khaiNgay('10011900', 'CN', '2027-01-05')];
kiem('khai 05/01/2028 (72193300/DE EVFTA, 39076100/CN RCEP): mức FTA tốt nhất gắn needsReview, lời khuyên nói mức chỉ áp đến hết ngày nào',
  [kqDe, kqCn].every((k) => k.lop1Thue.ftaTotNhat?.needsReview === true && /chỉ áp đến hết 31\/12\/202[67]/.test(k.loiKhuyenNghiepVu))
    && kq01.lop1Thue.ftaTotNhat?.needsReview === false && !kq01.loiKhuyenNghiepVu.includes('chỉ áp đến hết'));
kiem('khai 05/01/2027 (12141000 "5/8/10", 10011900 "*/5/8/10"): GTGT 10 và "*/5/10", không gắn cờ chuyển tiếp',
  kq5810.lop1Thue.vat.rate === '10' && kqSao.lop1Thue.vat.rate === '*/5/10'
    && [kq5810, kqSao].every((k) => !k.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE')));

// Lỗi 3: nước ngoài khối ACFTA (JP, KR, US) không bật sai RCEP_TOI_UU_HON_ACFTA hoặc MFN_BANG_0_SAN
const kq3907Jp = await tinhTrongSoRuiRo({ ...theoId.get('s4-01').dauVao, xuatXu: 'JP' });
const kq3907Kr = await tinhTrongSoRuiRo({ ...theoId.get('s4-01').dauVao, xuatXu: 'KR' });
const kq1001Us = await tinhTrongSoRuiRo({ ...theoId.get('s4-04').dauVao, xuatXu: 'US' });
kiem('ca biên Lớp 1 (39076100/JP, 39076100/KR, 10019911/US): nước ngoài khối ACFTA không bật sai RCEP_TOI_UU_HON_ACFTA hay MFN_BANG_0_SAN',
  !kq3907Jp.coRuiRo.includes('RCEP_TOI_UU_HON_ACFTA')
    && kq3907Jp.lop1Thue.acfta.laThanhVien === false
    && kq3907Jp.lop1Thue.acfta.loaiTruXuatXu === false
    && !kq3907Kr.coRuiRo.includes('RCEP_TOI_UU_HON_ACFTA')
    && kq3907Kr.lop1Thue.acfta.laThanhVien === false
    && !kq1001Us.coRuiRo.includes('MFN_BANG_0_SAN')
    && !kq1001Us.coRuiRo.includes('RCEP_TOI_UU_HON_ACFTA'));

// Ghi chú nhỏ: MFN=0 sẵn (85369012) không gợi ý thừa C/O mẫu E
const kqMfn0 = await tinhTrongSoRuiRo({
  maChinh: '85369012',
  danhSachUngVien: ['85369012'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Đầu nối dây dẫn dưới 16A', moTa: 'Đầu nối điện hạ thế dưới 16A' },
});
kiem('ca biên Lớp 1 (85369012 MFN=0 sẵn): coCanXin === null, không gợi ý thừa C/O mẫu E',
  kqMfn0.lop1Thue.mfn === 0 && kqMfn0.lop1Thue.coCanXin === null);

// ── 8. Ca biên Lớp 2: Quy tắc Q3 (84433940 các biến thể) & NĐ 37/2026 trên mã sạch ────────────────
const kqMayInDaMau = await tinhTrongSoRuiRo({
  maChinh: '84433940',
  danhSachUngVien: ['84433940'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: {
    tenHang: 'Máy in phun đa màu công nghiệp tốc độ cao',
    moTa: 'Máy in phun kỹ thuật số 4 màu, tốc độ 80 tờ A4 mỗi phút',
    thuocTinh: { inDaMau: true, tocDoA4MoiPhut: 80 },
  },
});
kiem('ca biên Q3 (84433940 đa màu 80 tờ/phút): chạm ngưỡng -> CO_NGHIA_VU + CO_DIEU_KIEN_KTCN',
  kqMayInDaMau.lop2ChinhSach.trangThaiKTCN === 'CO_NGHIA_VU'
    && kqMayInDaMau.coRuiRo.includes('CO_DIEU_KIEN_KTCN'));

const kqMayInThieu = await tinhTrongSoRuiRo({
  maChinh: '84433940',
  danhSachUngVien: ['84433940'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Máy in phun', moTa: 'Máy in phun văn phòng', thuocTinh: {} },
});
kiem('ca biên Q3 + L6 (84433940 thiếu thông số màu/tốc độ): không đoán miễn -> CHUA_KIEM + CO_DIEU_KIEN_KTCN',
  kqMayInThieu.lop2ChinhSach.trangThaiKTCN === 'CHUA_KIEM'
    && kqMayInThieu.coRuiRo.includes('CO_DIEU_KIEN_KTCN'));

const kqMayInDaMauThieuKho = await tinhTrongSoRuiRo({
  maChinh: '84433940',
  danhSachUngVien: ['84433940'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: {
    tenHang: 'Máy in phun đa màu',
    moTa: 'Máy in phun đa màu tốc độ 40 tờ A4 mỗi phút',
    thuocTinh: { inDaMau: true, tocDoA4MoiPhut: 40 },
  },
});
kiem('ca biên Q3 + L6 (84433940 đa màu tốc độ 40 nhưng chưa biết khổ in > A3): bắt buộc CHUA_KIEM, cấm CO_DIEU_KIEN_MIEN',
  kqMayInDaMauThieuKho.lop2ChinhSach.trangThaiKTCN === 'CHUA_KIEM'
    && kqMayInDaMauThieuKho.coRuiRo.includes('CO_DIEU_KIEN_KTCN'));

const kqMayInDaMauKhoNho = await tinhTrongSoRuiRo({
  maChinh: '84433940',
  danhSachUngVien: ['84433940'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: {
    tenHang: 'Máy in phun đa màu khổ A4',
    moTa: 'Máy in phun đa màu tốc độ 40 tờ A4 mỗi phút, khổ in tối đa A4',
    thuocTinh: { inDaMau: true, tocDoA4MoiPhut: 40, khoInLonHonA3: false },
  },
});
kiem('ca biên Q3 (84433940 đa màu tốc độ 40 và khoInLonHonA3=false): đủ dữ kiện -> CO_DIEU_KIEN_MIEN',
  kqMayInDaMauKhoNho.lop2ChinhSach.trangThaiKTCN === 'CO_DIEU_KIEN_MIEN'
    && kqMayInDaMauKhoNho.coRuiRo.includes('CO_DIEU_KIEN_KTCN'));

// Lỗi 6: 11010019 không trùng ATTP & không lọt 42/2019/TT-BCT vào canCuPhapLy.chinhSach + 17011300 & TB-TCHQ sạch phần trăm
const kq1101 = await tinhTrongSoRuiRo({
  maChinh: '11010019',
  danhSachUngVien: ['11010019'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: false,
  thongTinHang: { tenHang: 'Bột mì', moTa: 'Bột mì dùng trong thực phẩm' },
});
const dsAttp1101 = kq1101.lop2ChinhSach.nghiaVuKTCN.filter((nv) => nv.loai === 'KIEM_TRA_ATTP' || nv.loai === 'attp');
kiem('ca biên Lỗi 6 (11010019): khử trùng ATTP và lọc sạch 42/2019/TT-BCT khỏi canCuPhapLy.chinhSach',
  dsAttp1101.length === 1
    && dsAttp1101[0].loai === 'KIEM_TRA_ATTP'
    && !kq1101.canCuPhapLy.chinhSach.includes('42/2019/TT-BCT')
    && !kq1101.canCuPhapLy.chinhSach.includes('33/2025/TT-BCT')
    && !kq1101.canCuPhapLy.chinhSach.includes('34/2025/TT-BCT'));

const kq1701 = await tinhTrongSoRuiRo({
  maChinh: '17011300',
  danhSachUngVien: ['17011300'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: false,
  thongTinHang: { tenHang: 'Đường mía thô', moTa: 'Đường mía nguyên liệu dạng rắn' },
  tuyChon: {
    tienLeNguocFn: () => [{
      hs: '17011400',
      best: 0.9,
      tb: [{ so: '1234/TB-TCHQ', nam: 2025, ten: `Đường mía 99${KY_TU_PHAN_TRAM} tinh khiết`, diem: 0.9 }],
    }],
  },
});
kiem('ca biên Lỗi 6 (17011300 + TB-TCHQ có ký tự phần trăm): làm sạch đệ quy còn 0 ký tự phần trăm ở đầu ra JSON',
  !JSON.stringify(kq1701).includes(KY_TU_PHAN_TRAM)
    && kq1701.lop1Thue.cbpg.coCbpg === true);

const kqKinhThuoc = await tinhTrongSoRuiRo({
  maChinh: '90049010',
  danhSachUngVien: ['90049010'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Kính thuốc cận thị', moTa: 'Kính thuốc y tế điều chỉnh tật khúc xạ', thuocTinh: {} },
});
kiem('ca biên Q3 + NĐ 37/2026 (90049010 cs trống nhưng bản chất thiết bị y tế): bật CANH_BAO_BAN_CHAT_HANG_ND37, bắt 19/2024/TT-BYT, cấm KHONG_CO',
  kqKinhThuoc.coRuiRo.includes('CANH_BAO_BAN_CHAT_HANG_ND37')
    && kqKinhThuoc.lop2ChinhSach.canhBaoBanChat.length >= 1
    && kqKinhThuoc.lop2ChinhSach.nghiaVuKTCN.some((nv) => nv.soHieu === '19/2024/TT-BYT')
    && kqKinhThuoc.lop2ChinhSach.trangThaiKTCN !== 'KHONG_CO');

const kqInsulin = await tinhTrongSoRuiRo({
  maChinh: '30033100',
  danhSachUngVien: ['30033100'],
  xuatXu: 'CN',
  ngayKhai: '2026-12-06',
  coCO: true,
  thongTinHang: { tenHang: 'Chế phẩm chứa insulin', moTa: 'Thuốc chưa đóng liều bán lẻ', thuocTinh: {} },
});
kiem('ca biên Q3 + NĐ 37/2026 (30033100 chương 30 cs trống): bật CANH_BAO_BAN_CHAT_HANG_ND37, không kết luận hết trách nhiệm',
  kqInsulin.coRuiRo.includes('CANH_BAO_BAN_CHAT_HANG_ND37')
    && kqInsulin.lop2ChinhSach.trangThaiKTCN === 'CHUA_KIEM');

const kqThuocTinhNd37 = await tinhTrongSoRuiRo({
  ...theoId.get('s4-01').dauVao,
  thongTinHang: {
    tenHang: 'Hạt nhựa đặc chủng',
    moTa: 'Hạt nhựa dùng trong thiết bị đặc biệt',
    thuocTinh: { laHangNhayCamNd37: true },
  },
});
kiem('ca biên NĐ 37/2026 (mã cs biên giới + thuộc tính laHangNhayCamNd37=true): bật CANH_BAO_BAN_CHAT_HANG_ND37',
  kqThuocTinhNd37.coRuiRo.includes('CANH_BAO_BAN_CHAT_HANG_ND37')
    && kqThuocTinhNd37.lop2ChinhSach.trangThaiKTCN === 'CHUA_KIEM');

// ── 9. Ca biên chuyển tiếp ngày & múi giờ Việt Nam (+07:00) quanh 2026-12-31 -> 2027-01-01 ────────
const mau06 = theoId.get('s4-06').dauVao;
const kqNgay15 = await tinhTrongSoRuiRo({ ...mau06, ngayKhai: '2026-12-15' });
const kqNgay16 = await tinhTrongSoRuiRo({ ...mau06, ngayKhai: '2026-12-16' });
const kqNgay31 = await tinhTrongSoRuiRo({ ...mau06, ngayKhai: '2026-12-31' });
const kqNgay01 = await tinhTrongSoRuiRo({ ...mau06, ngayKhai: '2027-01-01' });
const kqNuaDemVn = await tinhTrongSoRuiRo({
  maChinh: mau06.maChinh,
  danhSachUngVien: mau06.danhSachUngVien,
  xuatXu: mau06.xuatXu,
  coCO: false,
  thongTinHang: mau06.thongTinHang,
  tuyChon: { now: new Date('2026-12-31T17:30:00Z') }, // = 2027-01-01 00:30:00+07:00 giờ VN
});

kiem('chuyển tiếp 27073000 ngày 2026-12-15 (còn 16 ngày): chưa bật cờ chuyển tiếp, MFN=0, VAT=8, coCanXin=null',
  !kqNgay15.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE')
    && kqNgay15.lop1Thue.mfn === 0
    && kqNgay15.lop1Thue.vat.thueSuatSo === 8
    && kqNgay15.lop1Thue.coCanXin === null);

kiem('chuyển tiếp 27073000 ngày 2026-12-16 (vào cửa sổ 15 ngày cuối năm): bật CHUYEN_TIEP_HIEU_LUC_THUE, giữ dự phòng coCanXin=E',
  kqNgay16.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE')
    && kqNgay16.lop1Thue.mfn === 0
    && kqNgay16.lop1Thue.vat.thueSuatSo === 8
    && kqNgay16.lop1Thue.coCanXin === 'E');

kiem('chuyển tiếp 27073000 tại 2026-12-31 vs 2027-01-01: đúng hai kịch bản (MFN 0/VAT 8 -> MFN 3/VAT 10)',
  kqNgay31.lop1Thue.mfn === 0
    && kqNgay31.lop1Thue.vat.thueSuatSo === 8
    && kqNgay31.lop1Thue.nhayCamChuyenTiep.truocChuyenTiep?.mfnApDung === 0
    && kqNgay31.lop1Thue.nhayCamChuyenTiep.truocChuyenTiep?.vatApDung === 8
    && kqNgay31.lop1Thue.nhayCamChuyenTiep.sauChuyenTiep?.mfnApDung === 3
    && kqNgay31.lop1Thue.nhayCamChuyenTiep.sauChuyenTiep?.vatApDung === 10
    && kqNgay01.lop1Thue.mfn === 3
    && kqNgay01.lop1Thue.vat.thueSuatSo === 10
    && kqNgay01.lop1Thue.mfnTamThoi?.trangThai === 'HET_HAN'
    && kqNgay01.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE'));

kiem('múi giờ VN (+07:00): 2026-12-31T17:30:00Z đã sang 2027-01-01 giờ VN -> MFN=3, VAT=10',
  kqNuaDemVn.sieuDuLieu.ngayKhai === '2027-01-01'
    && kqNuaDemVn.lop1Thue.mfn === 3
    && kqNuaDemVn.lop1Thue.vat.thueSuatSo === 10
    && kqNuaDemVn.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE'));

// ── 10. Đo hiệu năng tất định < 50 ms / ca (sau khi bộ đệm dữ liệu đã nạp sẵn) ───────────────────
const thoiGianCacCa = [];
for (const m of dsMau) {
  const t0 = performance.now();
  await tinhTrongSoRuiRo(m.dauVao);
  thoiGianCacCa.push(performance.now() - t0);
}
const maxMs = Math.max(...thoiGianCacCa);
const avgMs = thoiGianCacCa.reduce((a, b) => a + b, 0) / thoiGianCacCa.length;
kiem(
  `hiệu năng tất định < 50 ms mỗi ca sau warm-up (max=${maxMs.toFixed(2)} ms, avg=${avgMs.toFixed(2)} ms)`,
  maxMs < 50 && avgMs < 50,
  `max=${maxMs.toFixed(2)} ms, avg=${avgMs.toFixed(2)} ms`,
);

xong();
