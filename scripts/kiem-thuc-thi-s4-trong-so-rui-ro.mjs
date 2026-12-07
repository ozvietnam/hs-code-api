#!/usr/bin/env node
// Cổng kiểm thực thi đơn vị cho Mô-đun S4 (lib/tri-thuc/trong-so-rui-ro.js).
// Kiểm vệ sinh tệp, công tắc chữ thường, 4 lớp rủi ro, bất biến L3 / L6 / 7a / Q3 / NĐ 37/2026,
// chuyển tiếp ngày giờ Việt Nam (+07:00) và độ trễ tất định < 50 ms mỗi ca.
// Thuần ngoại tuyến: 0 LLM, 0 mạng, 0 Postgres.

import { createRequire } from 'node:module';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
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

// ── 3. Kiểm chi tiết toàn bộ 7 ca mẫu hợp đồng ────────────────────────────────────────────────────
const dsMau = docJson('docs/hop-dong/mau/s4-trong-so-rui-ro.json').mau || [];
const theoId = new Map(dsMau.map((m) => [m.id, m]));

// s4-01: RCEP tối ưu hơn ACFTA (39076100)
const kq01 = await tinhTrongSoRuiRo(theoId.get('s4-01').dauVao);
kiem('s4-01 chi tiết: ftaTotNhat=rcepC, thueTotNhat=0, coCanXin=RCEP-CN, trangThaiKhuyenNghi=CAN_SOAT_CO_DIEU_KIEN',
  kq01.maChinhGiuNguyen === '39076100'
    && kq01.mucRuiRo === 'TRUNG_BINH'
    && kq01.trangThaiKhuyenNghi === 'CAN_SOAT_CO_DIEU_KIEN'
    && kq01.lop1Thue.ftaTotNhat?.fta === 'rcepC'
    && kq01.lop1Thue.thueTotNhat === 0
    && kq01.lop1Thue.coCanXin === 'RCEP-CN'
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
kiem('s4-03 chi tiết: trangThaiKTCN=CO_DIEU_KIEN_MIEN, trích nguyên văn dieuKien 22/2018/TT-BTTTT',
  kq03.maChinhGiuNguyen === '84433940'
    && kq03.mucRuiRo === 'TRUNG_BINH'
    && kq03.trangThaiKhuyenNghi === 'CAN_SOAT_CO_DIEU_KIEN'
    && kq03.lop2ChinhSach.trangThaiKTCN === 'CO_DIEU_KIEN_MIEN'
    && kq03.coRuiRo.includes('CO_DIEU_KIEN_KTCN')
    && kq03.lop2ChinhSach.nghiaVuKTCN.some((nv) => nv.soHieu === '22/2018/TT-BTTTT' && Boolean(nv.dieuKien)));

// s4-04: MFN=0 sẵn dù ACFTA (-CN), vẫn có KDTV bắt buộc (10019911)
const kq04 = await tinhTrongSoRuiRo(theoId.get('s4-04').dauVao);
kiem('s4-04 chi tiết: MFN_BANG_0_SAN + trangThaiKTCN=CO_NGHIA_VU (KDTV 01/2024/TT-BNNPTNT)',
  kq04.maChinhGiuNguyen === '10019911'
    && kq04.mucRuiRo === 'TRUNG_BINH'
    && kq04.trangThaiKhuyenNghi === 'CAN_SOAT_CO_DIEU_KIEN'
    && kq04.lop2ChinhSach.trangThaiKTCN === 'CO_NGHIA_VU'
    && kq04.coRuiRo.includes('MFN_BANG_0_SAN')
    && !kq04.coRuiRo.includes('CHENH_LECH_THUE_CAO'));

// s4-07: CBPG 2652/QĐ-BCT + RCEP-CN (54023310)
const kq07 = await tinhTrongSoRuiRo(theoId.get('s4-07').dauVao);
kiem('s4-07 chi tiết: CAO + CAN_SOAT_LAI_KHONG_TU_CHOT + NHANH_CO_CBPG (2652/QĐ-BCT) + RCEP_TOI_UU_HON_ACFTA',
  kq07.maChinhGiuNguyen === '54023310'
    && kq07.mucRuiRo === 'CAO'
    && kq07.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT'
    && kq07.lop1Thue.cbpg.coCbpg === true
    && kq07.lop1Thue.cbpg.quyetDinh.includes('2652/QĐ-BCT')
    && kq07.coRuiRo.includes('RCEP_TOI_UU_HON_ACFTA')
    && kq07.coRuiRo.includes('NHANH_CO_CBPG'));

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

kiem('chuyển tiếp 27073000 ngày 2026-12-15 (còn 16 ngày): chưa bật cờ chuyển tiếp, MFN=0, VAT=8',
  !kqNgay15.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE')
    && kqNgay15.lop1Thue.mfn === 0
    && kqNgay15.lop1Thue.vat.thueSuatSo === 8);

kiem('chuyển tiếp 27073000 ngày 2026-12-16 (vào cửa sổ 15 ngày cuối năm): bật CHUYEN_TIEP_HIEU_LUC_THUE',
  kqNgay16.coRuiRo.includes('CHUYEN_TIEP_HIEU_LUC_THUE')
    && kqNgay16.lop1Thue.mfn === 0
    && kqNgay16.lop1Thue.vat.thueSuatSo === 8);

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
