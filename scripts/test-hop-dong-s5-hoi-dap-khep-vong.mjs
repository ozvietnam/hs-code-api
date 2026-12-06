#!/usr/bin/env node
// Cổng máy Đơn vị S5 (docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md):
//   Chặng 1 (luôn chạy):
//     (1) 0 ký tự phần trăm ở 4 tệp S5, 0 cờ HS_* lạ ngoài data/luat/bang-co.json;
//     (2) đủ mục khế ước + Phiếu việc 6 dòng ADR-0036 + Khuôn lệnh 6 mục OZV-810 + đồng bộ erp-xnk qua ai-memory + nhắc danh-sach-test.txt;
//     (3) >= 6 ca mẫu (s5-01..s5-06) có mã HS thật trong data/tax.json và idCau thật trong data/luat-goc/;
//     (4) gọi trực tiếp STATUS_MAP (lib/legal-basis.js), kiemVet (lib/tri-thuc/kiem-vet.js), kiemBatBienNguDem (lib/tri-thuc/ngu-dem.js).
//   Chặng 2 (tự bật khi có lib/tri-thuc/phan-vai-cau-hoi.js và lib/tri-thuc/thu-nhan-ca-chot.js):
//     Chạy kiểm toàn bộ 6 ca mẫu thật trên 2 mô-đun mới.
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { STATUS_MAP } = require('../lib/legal-basis.js');
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { kiemBatBienNguDem } = require('../lib/tri-thuc/ngu-dem.js');

const { kiem, xong } = boKiem('test-hop-dong-s5-hoi-dap-khep-vong');

const TEP_S5 = [
  'docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md',
  'docs/hop-dong/mau/s5-hoi-dap-khep-vong.json',
  'docs/giao-viec/mui-s5-hoi-dap-khep-vong.md',
  'scripts/test-hop-dong-s5-hoi-dap-khep-vong.mjs',
];

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const bangCo = docJson('data/luat/bang-co.json');
const coDaKhai = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

// ── Chặng 1: Kiểm tĩnh + kiểm mẫu + gọi thật STATUS_MAP / kiemVet / kiemBatBienNguDem ─────────────────────────────
for (const tep of TEP_S5) {
  kiem(`tồn tại ${tep}`, co(tep));
}

const coPhanTram = TEP_S5.filter((t) => co(t) && doc(t).includes(KY_TU_PHAN_TRAM));
kiem('0 ký tự phần trăm ở cả 4 tệp S5', coPhanTram.length === 0, coPhanTram.join(', '));

const coLa = [];
for (const tep of TEP_S5) {
  if (!co(tep)) continue;
  for (const m of doc(tep).matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)) {
    if (!coDaKhai.has(m[0])) coLa.push(`${tep}: ${m[0]}`);
  }
}
kiem('0 cờ HS_* viết hoa lạ ngoài data/luat/bang-co.json', coLa.length === 0, [...new Set(coLa)].join('; '));

const hd = doc('docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md');
kiem('khế ước nêu đủ 2 mô-đun mới S5 (phan-vai-cau-hoi.js, thu-nhan-ca-chot.js)',
  hd.includes('lib/tri-thuc/phan-vai-cau-hoi.js')
  && hd.includes('lib/tri-thuc/thu-nhan-ca-chot.js')
  && hd.includes('ganVaiTroCauHoi')
  && hd.includes('tinhBacDaChungMinh')
  && hd.includes('thuNhanCaDaSoat'));
kiem('khế ước nêu đủ tài sản tái sử dụng bắt buộc',
  hd.includes('lib/legal-basis.js')
  && hd.includes('lib/facts-khach.js')
  && hd.includes('lib/feedback-store.js')
  && hd.includes('lib/tri-thuc/ngu-dem.js')
  && hd.includes('lib/tri-thuc/kiem-vet.js'));
kiem('khế ước gắn đủ 3 vai trò và 4 hình thức thu thập',
  ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'].every((v) => hd.includes(v))
  && ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'].every((h) => hd.includes(h)));
kiem('khế ước dùng cờ chữ thường hs_hoi_dap_phan_vai', hd.includes('hs_hoi_dap_phan_vai'));

const mui = doc('docs/giao-viec/mui-s5-hoi-dap-khep-vong.md');
kiem('mũi S5 đủ Phiếu việc 6 dòng ADR-0036',
  ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'].every((m) => mui.includes(m)) && mui.includes('ADR-0036'));
kiem('mũi S5 đủ Khuôn lệnh 6 mục OZV-810',
  ['1. **MỤC TIÊU', '2. **Ô ĐẤT ĐƯỢC CHẠM', '3. **ĐÃ BIẾT', '4. **ĐẦU NỐI RÚT-CẮM', '5. **HỢP ĐỒNG', '6. **TRẦN & BÀN GIAO'].every((m) => mui.includes(m))
  && mui.includes('OZV-810'));
kiem('mũi S5 nêu phối hợp erp-xnk qua ai-memory và nhắc danh-sach-test.txt',
  mui.includes('erp-xnk') && mui.includes('ai-memory') && mui.includes('scripts/danh-sach-test.txt'));

const tax = docJson('data/tax.json');
const mauTep = docJson('docs/hop-dong/mau/s5-hoi-dap-khep-vong.json');
const mau = mauTep.mau || [];
kiem('tệp mẫu có >= 6 ca và không trùng id', mau.length >= 6 && new Set(mau.map((x) => x.id)).size === mau.length);

for (const ca of mau) {
  const dsHs = [
    ...(ca.dauVao?.results || []).map((r) => r.hs),
    ...(ca.dauVao?.maHsChot ? [ca.dauVao.maHsChot] : []),
  ].filter(Boolean);
  kiem(`ca ${ca.id}: mọi mã HS 8 số có thật trong data/tax.json`,
    dsHs.length > 0 && dsHs.every((hs) => /^\d{8}$/.test(hs) && Boolean(tax[hs])),
    dsHs.join(', '));

  const dsCanCu = ca.kyVong?.canCuCau || ca.dauVao?.canCuCau || [];
  if (ca.id !== 's5-06') {
    const loiCanCu = dsCanCu.filter((c) => !c?.idCau || chu(c.idCau) == null || !ghim(c.idCau, c.trich).ok);
    kiem(`ca ${ca.id}: mọi idCau tồn tại và ghim nguyên văn trong data/luat-goc/`,
      dsCanCu.length > 0 && loiCanCu.length === 0,
      loiCanCu.map((x) => x?.idCau).join(', '));
  }

  if (ca.dauVao?.status) {
    kiem(`ca ${ca.id}: trangThaiPhapLy khớp STATUS_MAP (${ca.dauVao.status})`,
      ca.kyVong?.trangThaiPhapLy === STATUS_MAP[ca.dauVao.status],
      `${ca.kyVong?.trangThaiPhapLy} != ${STATUS_MAP[ca.dauVao.status]}`);
  }
}

const ca05 = mau.find((x) => x.id === 's5-05');
const kqVet05 = kiemVet(ca05.dauVao.vetKiemTra);
kiem('ca s5-05: kiemVet chạy thật trên vết Van điện từ 6V đạt dat=true', kqVet05.dat === true && kqVet05.sai === 0, JSON.stringify(kqVet05.goiY || {}));

const ca06 = mau.find((x) => x.id === 's5-06');
kiem('ca s5-06: thiếu idCau và không có vetKiemTra đạt',
  Array.isArray(ca06.dauVao.canCuCau) && ca06.dauVao.canCuCau.length === 0 && ca06.dauVao.vetKiemTra === null);

// Gọi thật kiemBatBienNguDem của lib/tri-thuc/ngu-dem.js (tích cực + phủ định)
const thucTheGia = new Map([
  ['bieu:84818099', {
    id: 'bieu:84818099',
    chot: { ma: '84818099' },
    docMotLan: { ma: '84818099' },
    dinhNghia: ['bieu:84818099#1'],
    thuoc: [{ nut: 'bieu:84818099' }],
    tenKhac: [{ ten: 'Loại khác', lop: 'LUAT' }],
  }],
]);
const snapTruoc = new Map([
  ['bieu:84818099', JSON.stringify({
    chot: { ma: '84818099' },
    docMotLan: { ma: '84818099' },
    dinhNghia: ['bieu:84818099#1'],
    thuoc: [{ nut: 'bieu:84818099' }],
    tenLuatHuongDan: [{ ten: 'Loại khác', lop: 'LUAT' }],
  })],
]);
const banBoSungHopLe = [{
  idCauHoi: ca05.dauVao.id,
  thucTheId: 'bieu:84818099',
  tenKhacBoSung: { ten: ca05.dauVao.tenHang, ngon: 'vi', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-06', canCu: 'bieu:84818099#1' },
  toaDoGhim: [{ id: 'bieu:84818099#1', cau: chu('bieu:84818099#1') }],
}];
const batBienDat = kiemBatBienNguDem({ boSung: banBoSungHopLe, snapTruoc, banDoThucTheSau: thucTheGia });
kiem('kiemBatBienNguDem chấp nhận bản ghi BO_TRO hợp lệ từ s5-05 (0 ghi đè M-82)',
  batBienDat.hopLe === true && batBienDat.soGhiDeKetLuan === 0,
  (batBienDat.viPham || []).join('; '));

const banBoSungGhiDe = [{
  idCauHoi: ca05.dauVao.id,
  chot: { ma: '84818099' },
  tenKhacBoSung: { ten: ca05.dauVao.tenHang, ngon: 'vi', lop: 'BO_TRO', nguon: 'ngu-dem:2026-12-06' },
  toaDoGhim: [{ id: 'bieu:84818099#1', cau: chu('bieu:84818099#1') }],
}];
const batBienChan = kiemBatBienNguDem({ boSung: banBoSungGhiDe, snapTruoc, banDoThucTheSau: thucTheGia });
kiem('kiemBatBienNguDem chặn bản ghi cố ghi đè chot',
  batBienChan.hopLe === false && batBienChan.soGhiDeKetLuan >= 1);

// ── Chặng 2: Tự bật khi dev hoàn tất 2 mô-đun S5 ────────────────────────────────────────────────────────────────
const daCoPhanVai = co('lib/tri-thuc/phan-vai-cau-hoi.js');
const daCoThuNhan = co('lib/tri-thuc/thu-nhan-ca-chot.js');

if (daCoPhanVai && daCoThuNhan) {
  const { ganVaiTroCauHoi, tinhBacDaChungMinh } = require('../lib/tri-thuc/phan-vai-cau-hoi.js');
  const { thuNhanCaDaSoat } = require('../lib/tri-thuc/thu-nhan-ca-chot.js');

  for (const idCa of ['s5-01', 's5-02', 's5-03']) {
    const ca = mau.find((x) => x.id === idCa);
    const kqVai = ganVaiTroCauHoi(ca.dauVao.question, ca.dauVao);
    kiem(`Chặng 2 ${idCa}: vaiTroNguoiTraLoi = ${ca.kyVong.vaiTroNguoiTraLoi}`,
      kqVai?.vaiTroNguoiTraLoi === ca.kyVong.vaiTroNguoiTraLoi);
    kiem(`Chặng 2 ${idCa}: hinhThucThuThap = ${ca.kyVong.hinhThucThuThap}`,
      kqVai?.hinhThucThuThap === ca.kyVong.hinhThucThuThap);
    kiem(`Chặng 2 ${idCa}: có canCuCau hợp lệ`,
      Array.isArray(kqVai?.canCuCau) && kqVai.canCuCau.length >= 1);
  }

  const ca04 = mau.find((x) => x.id === 's5-04');
  const kqBac04 = tinhBacDaChungMinh(ca04.dauVao);
  kiem('Chặng 2 s5-04: bacDaChungMinh = 4 (không lấy nhầm hsLevel = 8)',
    kqBac04?.bacDaChungMinh === ca04.kyVong.bacDaChungMinh && kqBac04?.maChot === false);
  kiem('Chặng 2 s5-04: hienThiBatBuoc = Dự kiến — chưa chốt',
    kqBac04?.hienThiBatBuoc === ca04.kyVong.hienThiBatBuoc);

  const kq05 = thuNhanCaDaSoat(ca05.dauVao);
  kiem('Chặng 2 s5-05: thuNhanCaDaSoat trả CHO_VAO_NGU_DEM',
    kq05?.trangThai === ca05.kyVong.trangThaiThuNhan && kq05?.vaoHangChoNguDem === true);

  const kq06 = thuNhanCaDaSoat(ca06.dauVao);
  kiem('Chặng 2 s5-06: thuNhanCaDaSoat trả TU_CHOI_THIEU_CAN_CU',
    kq06?.trangThai === ca06.kyVong.trangThaiThuNhan && kq06?.vaoHangChoNguDem === false);
} else {
  console.log('INFO Chặng 2 tạm chờ PR viết mã (lib/tri-thuc/phan-vai-cau-hoi.js và lib/tri-thuc/thu-nhan-ca-chot.js chưa tạo).');
}

xong();
