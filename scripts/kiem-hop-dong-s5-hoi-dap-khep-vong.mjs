#!/usr/bin/env node
// Cổng máy Đơn vị S5 (docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md):
//   Chặng 1 (luôn chạy):
//     (1) 0 ký tự phần trăm ở 4 tệp S5, 0 cờ HS_* lạ ngoài data/luat/bang-co.json;
//     (2) đủ mục khế ước + Phiếu việc 6 dòng ADR-0036 + Khuôn lệnh 6 mục OZV-810 + đồng bộ erp-xnk qua ai-memory + nhắc danh-sach-test.txt;
//     (3) >= 6 ca mẫu (s5-01..s5-06) có mã HS thật trong data/tax.json và idCau thật trong data/luat-goc/;
//     (4) gọi trực tiếp STATUS_MAP (lib/legal-basis.js), kiemVet (lib/tri-thuc/kiem-vet.js), kiemBatBienNguDem (lib/tri-thuc/ngu-dem.js).
//   Chặng 2 (tự bật khi có lib/tri-thuc/phan-vai-cau-hoi.js và lib/tri-thuc/thu-nhan-ca-chot.js):
//     Chạy kiểm toàn bộ 6 ca mẫu thật trên 2 mô-đun mới.
import './test-isolate-data.mjs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';
import { BO_MAU_ERP_TREO_S5, chayDoS5ErpVaBacThang } from './do-s5-erp-treo-va-bac-thang.mjs';

const require = createRequire(import.meta.url);
const { STATUS_MAP } = require('../lib/legal-basis.js');
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { kiemBatBienNguDem } = require('../lib/tri-thuc/ngu-dem.js');

const { kiem, xong } = boKiem('kiem-hop-dong-s5-hoi-dap-khep-vong');

const TEP_S5 = [
  'docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md',
  'docs/hop-dong/mau/s5-hoi-dap-khep-vong.json',
  'docs/giao-viec/mui-s5-hoi-dap-khep-vong.md',
  'scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs',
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

// ── Chặng 3: Nối S5 sau cờ mặc định TẮT HS_HOI_DAP_PHAN_VAI (OFF == main, SHADOW == OFF, ON đủ trường) ─────────
const coS5TrongBang = (bangCo.co || []).find((c) => c.ten === 'HS_HOI_DAP_PHAN_VAI');
kiem('Chặng 3: HS_HOI_DAP_PHAN_VAI khai báo trong data/luat/bang-co.json mặc định TẮT (doiQuyetDinhLLM=false)',
  Boolean(coS5TrongBang)
  && coS5TrongBang.macDinh === 'off'
  && coS5TrongBang.macDinhBat === false
  && coS5TrongBang.doiQuyetDinhLLM === false
  && String(coS5TrongBang.bong?.laySoODau || '').includes('/api/admin/bong-s5-hoi-dap')
  && String(coS5TrongBang.bong?.laySoODau || '').includes('bao-cao-bong-s5-hoi-dap.mjs'));

if (co('lib/tri-thuc/noi-s5-hoi-dap.js')) {
  const {
    cheDoHoiDapPhanVai,
    ganHoiDapPhanVai,
    boDemBongS5,
    datLaiBoDemBongS5,
  } = require('../lib/tri-thuc/noi-s5-hoi-dap.js');
  const bamJson = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

  kiem('Chặng 3: cheDoHoiDapPhanVai mặc định trả off (kể cả env lạ hoặc trống)',
    cheDoHoiDapPhanVai({}) === 'off'
    && cheDoHoiDapPhanVai({ HS_HOI_DAP_PHAN_VAI: 'bat-nham' }) === 'off'
    && cheDoHoiDapPhanVai({ HS_HOI_DAP_PHAN_VAI: 'shadow' }) === 'shadow'
    && cheDoHoiDapPhanVai({ HS_HOI_DAP_PHAN_VAI: 'ON' }) === 'on');

  const mauClassify01 = (() => {
    const ca01 = mau.find((x) => x.id === 's5-01');
    return {
      status: ca01.dauVao.status,
      results: ca01.dauVao.results,
      review: ca01.dauVao.review,
      vetDaKiem: ca01.dauVao.vetDaKiem,
      nextAction: {
        type: 'ASK_USER',
        questions: [{ ...ca01.dauVao.question, uuTien: 1, batBuoc: true }],
      },
    };
  })();
  const mauClassify02 = (() => {
    const ca02 = mau.find((x) => x.id === 's5-02');
    return {
      status: ca02.dauVao.status,
      results: ca02.dauVao.results,
      review: ca02.dauVao.review,
      vetDaKiem: ca02.dauVao.vetDaKiem,
      nextAction: { type: 'ASK_USER', questions: [{ ...ca02.dauVao.question }] },
    };
  })();
  const mauClassify03 = (() => {
    const ca03 = mau.find((x) => x.id === 's5-03');
    return {
      status: ca03.dauVao.status,
      results: ca03.dauVao.results,
      review: ca03.dauVao.review,
      vetDaKiem: ca03.dauVao.vetDaKiem,
      nextAction: { type: 'ASK_USER', questions: [{ ...ca03.dauVao.question }] },
    };
  })();
  const mauSuggest04 = {
    status: 'REVIEW',
    suggestions: [
      { hsCode: '85167990', nameVi: 'Loại khác', confidence: 82 },
      { hsCode: '85166010', nameVi: 'Nồi nấu cơm', confidence: 18 },
    ],
    vetDaKiem: mau.find((x) => x.id === 's5-04').dauVao.vetDaKiem,
    nextAction: {
      type: 'USER_CONFIRM',
      questions: [{ ...mau.find((x) => x.id === 's5-01').dauVao.question }],
    },
  };
  const mauResolved8 = {
    status: 'RESOLVED_BY_TABLE',
    results: [{ hs: '84818099', hsLevel: 8, duKien: false }],
    review: { needed: false, reasons: [] },
    vetDaKiem: { dat: true, bacCaoNhatDat: 8 },
  };
  const mauExpert = {
    status: 'NEEDS_EXPERT',
    degraded: true,
    results: [{ hs: '84818099', hsLevel: 8 }],
  };
  const mauQuaGio = {
    trangThai: 'QUA_GIO',
    thongDiep: 'Chưa chốt được mã trong thời gian cho phép',
    ms: 85001,
  };

  // 3.1 OFF == nguyên bản (bằng sha256 và tham chiếu, kể cả truyền tuyChon=null)
  const tapThuOff = [mauClassify01, mauClassify02, mauClassify03, mauSuggest04, mauResolved8, mauExpert, mauQuaGio];
  const offKhongDoi = tapThuOff.every((m) => {
    const gocSha = bamJson(m);
    const ra = ganHoiDapPhanVai(m, { kenh: 'classify', env: {} });
    return ra === m && bamJson(ra) === gocSha;
  }) && ganHoiDapPhanVai(mauClassify01, null) === mauClassify01;
  kiem('Chặng 3: khi cờ OFF, toàn bộ đầu ra khớp sha256 và tham chiếu nguyên bản', offKhongDoi);

  // 3.2 SHADOW == OFF theo sha256 phản hồi khách, đồng thời ghi đúng bộ đếm ẩn danh S5
  datLaiBoDemBongS5();
  const shadowShaKhop = tapThuOff.every((m, idx) => {
    const kenh = idx === 3 ? 'suggest' : 'classify';
    const gocSha = bamJson(m);
    const ra = ganHoiDapPhanVai(m, { kenh, khongGhiTep: true, env: { HS_HOI_DAP_PHAN_VAI: 'shadow' } });
    return ra === m && bamJson(ra) === gocSha;
  });
  const dem = boDemBongS5();
  kiem('Chặng 3: khi cờ SHADOW, phản hồi khách khớp sha256 100 phần trăm với OFF', shadowShaKhop);
  kiem('Chặng 3: SHADOW ghi đúng bộ đếm phân vai (3 vai trò) + chặn báo sai 6 số + bỏ qua QUA_GIO',
    dem.tongLuot === 6
    && dem.theoKenh.classify === 5
    && dem.theoKenh.suggest === 1
    && dem.theoVaiTro.KHACH_MUA >= 2
    && dem.theoVaiTro.NHA_CUNG_CAP >= 1
    && dem.theoVaiTro.CHUYEN_VIEN_XNK >= 1
    && dem.soCaChanBaoSai6So >= 1
    && dem.theoBacDaChungMinh['4'] >= 1
    && dem.theoBacDaChungMinh['8'] >= 1
    && dem.theoBacDaChungMinh.null >= 2
    && dem.loiBoQua === 0,
    JSON.stringify(dem));

  // 3.3 ON: gắn đủ trường S5, không đột biến object gốc, giữ trọn trường cũ /api/suggest
  const truocSuggest04 = bamJson(mauSuggest04);
  const on01 = ganHoiDapPhanVai(mauClassify01, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const on02 = ganHoiDapPhanVai(mauClassify02, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const on03 = ganHoiDapPhanVai(mauClassify03, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const on04 = ganHoiDapPhanVai(mauSuggest04, { kenh: 'suggest', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const on08 = ganHoiDapPhanVai(mauResolved8, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const onExp = ganHoiDapPhanVai(mauExpert, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const onQuaGio = ganHoiDapPhanVai(mauQuaGio, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });

  kiem('Chặng 3: khi cờ ON không đột biến object đầu vào (an toàn cache)', bamJson(mauSuggest04) === truocSuggest04);
  kiem('Chặng 3: khi cờ ON gắn đủ 3 vai trò S5 trên nextAction.questions[] và giữ nguyên trường cũ',
    on01.nextAction.questions[0].vaiTroNguoiTraLoi === 'KHACH_MUA'
    && on01.nextAction.questions[0].hinhThucThuThap === 'CHON_1_CHAM'
    && on01.nextAction.questions[0].uuTien === 1
    && on01.nextAction.questions[0].batBuoc === true
    && on01.nextAction.questions[0].canCuCau.length >= 1
    && on02.nextAction.questions[0].vaiTroNguoiTraLoi === 'NHA_CUNG_CAP'
    && on02.nextAction.questions[0].hinhThucThuThap === 'CHUP_TEM_NHAN'
    && on03.nextAction.questions[0].vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK'
    && on03.nextAction.questions[0].hinhThucThuThap === 'TAI_MSDS_CATALOG');
  kiem('Chặng 3: khi cờ ON chặn báo sai 6 số trên shape /api/suggest (s5-04 bacDaChungMinh=4, maChot=false)',
    on04.bacDaChungMinh === 4
    && on04.maChot === false
    && on04.hienThiBatBuoc === 'Dự kiến — chưa chốt'
    && on04.trangThaiPhapLy === 'CHUA_CHOT_CAN_XAC_NHAN'
    && on04.nextAction.questions[0].vaiTroNguoiTraLoi === 'KHACH_MUA');
  kiem('Chặng 3: khi cờ ON RESOLVED_BY_TABLE đủ vết 8 số ra bacDaChungMinh=8 & maChot=true; NEEDS_EXPERT ra null; QUA_GIO giữ nguyên',
    on08.bacDaChungMinh === 8
    && on08.maChot === true
    && onExp.bacDaChungMinh === null
    && onExp.maChot === false
    && onQuaGio === mauQuaGio
    && !('bacDaChungMinh' in onQuaGio));

  // 3.4 Tương thích chuỗi ganHoiDapPhanVai(ganHopDongCauHoi(...)) trên /api/classify (#2700 + S5)
  const { ganHopDongCauHoi } = require('../lib/hop-dong-cau-hoi.js');
  const mau2700 = {
    status: 'NEED_FACTS',
    results: [{ hs: '85011059', hsLevel: 8 }, { hs: '85013170', hsLevel: 8 }],
    vetDaKiem: mau.find((x) => x.id === 's5-02').dauVao.vetDaKiem,
    nextAction: {
      type: 'ASK_USER',
      questions: [{
        khoa: 'congSuat',
        loai: 'PHAN_BIET',
        cauHoi: 'Công suất đầu ra định mức của động cơ 57CM22C trên tem máy là bao nhiêu W?',
        whereToFind: 'Tem nhãn gắn trên thân động cơ hoặc bảng thông số kỹ thuật từ nhà sản xuất.',
        ungVien: ['850110', '850131'],
        nguon: 'bieu:850110#1',
      }],
    },
  };
  const sau2700 = ganHopDongCauHoi(mau2700);
  const sauS5 = ganHoiDapPhanVai(sau2700, { kenh: 'classify', env: { HS_HOI_DAP_PHAN_VAI: 'on' } });
  const qS5 = sauS5.nextAction.questions[0];
  kiem('Chặng 3: chuỗi ganHoiDapPhanVai(ganHopDongCauHoi(...)) giữ trọn factKey/uuTien/batBuoc và gắn đủ 3 trường S5',
    qS5.factKey === 'congSuat'
    && qS5.uuTien === 1
    && qS5.batBuoc === true
    && qS5.vaiTroNguoiTraLoi === 'NHA_CUNG_CAP'
    && qS5.hinhThucThuThap === 'CHUP_TEM_NHAN'
    && Array.isArray(qS5.canCuCau) && qS5.canCuCau.length >= 1
    && sauS5.bacDaChungMinh === 4
    && sauS5.maChot === false);

  // ── Chặng 4: Ghi tệp chạy bóng ẩn danh + Cửa quản trị GET /api/admin/bong-s5-hoi-dap + CLI ──────────────────
  if (co('lib/tri-thuc/bao-cao-bong-s5-hoi-dap.js')) {
    const {
      TEP_SHADOW,
      cheDoCoBongS5,
      ghiDongBongS5,
      baoCaoBongS5HoiDap,
    } = require('../lib/tri-thuc/bao-cao-bong-s5-hoi-dap.js');
    const { isPublicRead } = require('../lib/public-access.js');
    const { dataPath } = require('../lib/data-paths.js');
    const datasetHandler = require('../api/dataset.js');

    kiem('Chặng 4: cheDoCoBongS5 phân biệt viết hoa tên khóa môi trường',
      cheDoCoBongS5({ hs_hoi_dap_phan_vai: 'shadow' }) === 'off'
      && cheDoCoBongS5({ HS_HOI_DAP_PHAN_VAI: 'shadow' }) === 'shadow'
      && cheDoCoBongS5({ HS_HOI_DAP_PHAN_VAI: 'on' }) === 'on');

    const thuMucTam = fs.mkdtempSync(path.join(os.tmpdir(), 's5-bong-'));
    const tepTam = path.join(thuMucTam, 'bong-s5.jsonl');
    try {
      // 4.1 Ghi bóng xuống tệp tạm qua ganHoiDapPhanVai (shadow) + kiểm danh sách trắng không lọt PII
      const daGhiSach = ghiDongBongS5({
        ts: '2026-12-09T01:00:00.000Z',
        kenh: 'classify',
        status: 'NEED_FACTS',
        soCauHoi: 1,
        chanBaoSai6So: true,
        bacDaChungMinh: 4,
        maChot: false,
        theoVaiTro: { KHACH_MUA: 1, NHA_CUNG_CAP: 0, CHUYEN_VIEN_XNK: 0 },
        theoHinhThuc: { CHON_1_CHAM: 1, CHUP_TEM_NHAN: 0, TAI_MSDS_CATALOG: 0, NHAP_THONG_SO_SO: 0 },
        tenHang: 'BI_MAT_KHACH_HANG',
        chuHan: '秘密商品',
        token: 'secret-token-123',
      }, { tepShadow: tepTam });
      const raShadow = ganHoiDapPhanVai(mauClassify02, {
        kenh: 'classify',
        tepShadow: tepTam,
        env: { HS_HOI_DAP_PHAN_VAI: 'shadow' },
      });
      const raSuggest = ganHoiDapPhanVai(mauSuggest04, {
        kenh: 'suggest',
        tepShadow: tepTam,
        env: { HS_HOI_DAP_PHAN_VAI: 'shadow' },
      });
      const noiDungTam = fs.readFileSync(tepTam, 'utf8');
      kiem('Chặng 4: ghiDongBongS5 & shadow ghi JSONL sạch (0 lọt PII/chữ Hán/token), giữ nguyên tham chiếu trả về',
        daGhiSach === true
        && raShadow === mauClassify02
        && raSuggest === mauSuggest04
        && !noiDungTam.includes('BI_MAT_KHACH_HANG')
        && !noiDungTam.includes('秘密商品')
        && !noiDungTam.includes('secret-token-123'));

      // 4.2 Fail-open khi đường dẫn tệp là thư mục không thể ghi
      const failOpenOk = ghiDongBongS5({ kenh: 'classify' }, { tepShadow: thuMucTam });
      kiem('Chặng 4: ghiDongBongS5 fail-open (trả false, không ném lỗi) khi ghi lỗi', failOpenOk === false);

      // 4.3 Tổng hợp lọc theo ngày & kênh + đọc qua CLI --json
      const bcTatCa = baoCaoBongS5HoiDap({ tepShadow: tepTam, env: { HS_HOI_DAP_PHAN_VAI: 'shadow' } });
      const bcSuggest = baoCaoBongS5HoiDap({ tepShadow: tepTam, kenh: 'suggest', env: { HS_HOI_DAP_PHAN_VAI: 'shadow' } });
      kiem('Chặng 4: baoCaoBongS5HoiDap tổng hợp đủ 3 dòng và lọc đúng kenh=suggest',
        bcTatCa.daCoDuLieu === true
        && bcTatCa.trangThaiCo === 'shadow'
        && bcTatCa.soDong === 3
        && bcTatCa.tongLuot === 3
        && bcTatCa.soCaChanBaoSai6So === 3
        && bcTatCa.chiPhiLlm.soLuot === 0
        && bcSuggest.soDong === 1
        && bcSuggest.theoKenh.suggest === 1);

      const cli = spawnSync(process.execPath, ['scripts/bao-cao-bong-s5-hoi-dap.mjs', `--tep=${tepTam}`, '--json'], {
        cwd: process.cwd(),
        env: { ...process.env },
        encoding: 'utf8',
      });
      const cliJson = cli.status === 0 ? JSON.parse(cli.stdout) : null;
      kiem('Chặng 4: CLI scripts/bao-cao-bong-s5-hoi-dap.mjs --tep --json thoát 0 và khớp số đo',
        cli.status === 0 && cliJson?.soDong === 3 && cliJson?.theoVaiTro?.NHA_CUNG_CAP >= 1);

      // 4.4 Kiểm rewrite routes.json, đóng kín trong public-access.js và cổng HTTP api/dataset.js
      const routes = docJson('routes.json');
      const coRewriteS5 = (routes.rewrites || []).some(
        (r) => r.source === '/api/admin/bong-s5-hoi-dap' && r.destination === '/api/dataset?resource=bong_s5_hoi_dap',
      );
      kiem('Chặng 4: routes.json có rewrite /api/admin/bong-s5-hoi-dap và bong_s5_hoi_dap vẫn KÍN (không lọt public-access)',
        coRewriteS5 === true
        && isPublicRead({ endpoint: 'dataset', resource: 'bong_s5_hoi_dap', method: 'GET' }) === false);

      const cuToken = process.env.HS_API_TOKEN;
      process.env.HS_API_TOKEN = 'test-s5-bong-token';
      const tepChinh = dataPath(TEP_SHADOW);
      const coTepCu = fs.existsSync(tepChinh);
      const noiDungCu = coTepCu ? fs.readFileSync(tepChinh, 'utf8') : null;
      const goiDataset = async (query = {}, headers = {}) => {
        let code = 200;
        let body = null;
        const h = {};
        const res = {
          setHeader(k, v) { h[String(k).toLowerCase()] = v; },
          status(c) { code = c; return this; },
          json(d) { body = d; return this; },
          end(d) { if (d) body = d; return this; },
        };
        await datasetHandler({ method: 'GET', url: '/api/dataset', query, headers }, res);
        return { code, h, json: body };
      };
      try {
        const a401 = await goiDataset({ resource: 'bong_s5_hoi_dap' });
        const auth = { authorization: 'Bearer test-s5-bong-token' };
        const a400Ngay = await goiDataset({ resource: 'bong_s5_hoi_dap', tu: '09-12-2026' }, auth);
        const a400Kenh = await goiDataset({ resource: 'bong_s5_hoi_dap', kenh: 'classify;rm' }, auth);
        fs.mkdirSync(path.dirname(tepChinh), { recursive: true });
        fs.writeFileSync(tepChinh, noiDungTam, 'utf8');
        const a200 = await goiDataset({ resource: 'bong_s5_hoi_dap' }, auth);
        kiem('Chặng 4: GET /api/dataset?resource=bong_s5_hoi_dap trả 401 thiếu token, 400 sai tham số, 200 + no-store khi hợp lệ',
          a401.code === 401
          && a400Ngay.code === 400
          && a400Kenh.code === 400
          && a200.code === 200
          && a200.h['cache-control'] === 'no-store'
          && a200.json?.soDong === 3
          && a200.json?.chiPhiLlm?.soLuot === 0);
      } finally {
        if (coTepCu) fs.writeFileSync(tepChinh, noiDungCu, 'utf8');
        else if (fs.existsSync(tepChinh)) fs.unlinkSync(tepChinh);
        if (cuToken === undefined) delete process.env.HS_API_TOKEN;
        else process.env.HS_API_TOKEN = cuToken;
      }
    } finally {
      fs.rmSync(thuMucTam, { recursive: true, force: true });
    }
  }

  // ── Chặng 5: Đo dòng ERP treo + bậc thang H4 + nối S5 trên POST /api/suggest (đơn lẻ & batch) ──────────────
  if (co('scripts/do-s5-erp-treo-va-bac-thang.mjs')) {
    const { setSuggestCache } = require('../lib/suggest-cache.js');
    const suggestHandler = require('../api/suggest.js');
    const { TEP_SHADOW, baoCaoBongS5HoiDap } = require('../lib/tri-thuc/bao-cao-bong-s5-hoi-dap.js');
    const { dataPath } = require('../lib/data-paths.js');

    const kqDo = await chayDoS5ErpVaBacThang();
    kiem('Chặng 5: chayDoS5ErpVaBacThang đạt toàn bộ cổng ERP treo + bậc thang H4 (T1/T2/T3)',
      kqDo.datTatCa === true
      && kqDo.erpTreo.soCaLechOff === 0
      && kqDo.erpTreo.soCaLechShadow === 0
      && kqDo.erpTreo.soCauDaPhanVai === kqDo.erpTreo.tongCauHoiTreo
      && kqDo.erpTreo.soCaChanBaoSai6So >= 6
      && kqDo.bacThangH4.thongKe.T2.sai === 0
      && kqDo.bacThangH4.thongKe.T3.sai === 0
      && kqDo.bacThangH4.soLechBacH4 === 0,
      JSON.stringify({ erp: kqDo.erpTreo.soCaLoiKyVong, h4: kqDo.bacThangH4.thongKe, lechH4: kqDo.bacThangH4.soLechBacH4 }));

    const cliDo = spawnSync(process.execPath, ['scripts/do-s5-erp-treo-va-bac-thang.mjs', '--json'], {
      cwd: process.cwd(),
      env: { ...process.env },
      encoding: 'utf8',
    });
    const parsedDo = cliDo.status === 0 ? JSON.parse(cliDo.stdout) : null;
    kiem('Chặng 5: CLI scripts/do-s5-erp-treo-va-bac-thang.mjs --json thoát 0 và datTatCa=true',
      cliDo.status === 0
      && parsedDo?.datTatCa === true
      && parsedDo?.erpTreo?.tongCa === BO_MAU_ERP_TREO_S5.length);

    // Kiểm thực thi api/suggest.js (cache hit đơn lẻ + batch — 0 LLM, 0 mạng) ở off / shadow / on
    const cuToken = process.env.HS_API_TOKEN;
    const cuCoS5 = process.env.HS_HOI_DAP_PHAN_VAI;
    const cuCoPheu = process.env.HS_BONG_PHEU_7_KENH;
    process.env.HS_API_TOKEN = 'test-s5-suggest-token';
    process.env.HS_BONG_PHEU_7_KENH = 'off';
    const tepBongChinh = dataPath(TEP_SHADOW);
    const goiSuggest = async (body) => {
      let code = 200;
      let outJson = null;
      const headers = {};
      const res = {
        setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
        status(c) { code = c; return this; },
        json(d) { outJson = d; return this; },
        end(d) { if (d) outJson = d; return this; },
      };
      await suggestHandler({
        method: 'POST',
        url: '/api/suggest',
        headers: { authorization: 'Bearer test-s5-suggest-token' },
        body,
      }, res);
      return { code, headers, json: outJson };
    };

    try {
      if (fs.existsSync(tepBongChinh)) fs.unlinkSync(tepBongChinh);
      const descDon = 'máy sấy sinh tố s5 kiểm thử nối suggest';
      const caMau04 = mau.find((x) => x.id === 's5-04');
      const cachedDon = {
        status: 'REVIEW',
        suggestions: [
          { hsCode: '85167990', nameVi: 'Loại khác', confidence: 82 },
          { hsCode: '85166010', nameVi: 'Nồi nấu cơm', confidence: 18 },
        ],
        vetDaKiem: caMau04.dauVao.vetDaKiem,
        nextAction: {
          type: 'USER_CONFIRM',
          questions: [{ ...mau.find((x) => x.id === 's5-01').dauVao.question }],
        },
      };
      setSuggestCache(descDon, 3, cachedDon, { facts: {} });

      const descBatch = 'van điện từ s5 kiểm thử batch suggest';
      setSuggestCache(descBatch, 3, {
        suggestions: [{ hsCode: '84818099', nameVi: 'Loại khác', confidence: 80 }],
        evidence: [],
        girRulesApplied: [],
        llmModel: 'cached-test',
        engine: 'llm',
      }, { mode: 'batch' });

      delete process.env.HS_HOI_DAP_PHAN_VAI;
      const offDon = await goiSuggest({ description: descDon });
      const offBatch = await goiSuggest({ items: [{ id: 'b1', description: descBatch }] });

      process.env.HS_HOI_DAP_PHAN_VAI = 'shadow';
      const shadowDon = await goiSuggest({ description: descDon });
      const shadowBatch = await goiSuggest({ items: [{ id: 'b1', description: descBatch }] });

      const normalizeCachedMs = (o) => ({ ...o, totalMs: 0, results: (o.results || []).map((r) => ({ ...r, ms: 0 })) });
      kiem('Chặng 5: POST /api/suggest SHADOW == OFF tuyệt đối theo sha256 (đơn lẻ + batch) và không ghi trường S5 khi tắt',
        bamJson(offDon.json) === bamJson(shadowDon.json)
        && !('bacDaChungMinh' in offDon.json)
        && bamJson(normalizeCachedMs(offBatch.json)) === bamJson(normalizeCachedMs(shadowBatch.json))
        && !('bacDaChungMinh' in offBatch.json.results[0]));

      const bcSuggest = baoCaoBongS5HoiDap();
      kiem('Chặng 5: POST /api/suggest SHADOW ghi đúng kênh suggest vào bong-s5-hoi-dap.jsonl cô lập',
        bcSuggest.soDong === 2
        && bcSuggest.theoKenh.suggest === 2
        && bcSuggest.soCaChanBaoSai6So >= 1
        && bcSuggest.chiPhiLlm.soLuot === 0);

      process.env.HS_HOI_DAP_PHAN_VAI = 'on';
      const onDon = await goiSuggest({ description: descDon });
      const onBatch = await goiSuggest({ items: [{ id: 'b1', description: descBatch }] });
      kiem('Chặng 5: POST /api/suggest ON gắn bacDaChungMinh=4, maChot=false, vaiTroNguoiTraLoi=KHACH_MUA và không đột biến cache',
        onDon.code === 200
        && onDon.json.bacDaChungMinh === 4
        && onDon.json.maChot === false
        && onDon.json.hienThiBatBuoc === 'Dự kiến — chưa chốt'
        && onDon.json.nextAction.questions[0].vaiTroNguoiTraLoi === 'KHACH_MUA'
        && onBatch.code === 200
        && onBatch.json.results[0].bacDaChungMinh === null
        && onBatch.json.results[0].maChot === false
        && !('bacDaChungMinh' in cachedDon));
    } finally {
      if (fs.existsSync(tepBongChinh)) fs.unlinkSync(tepBongChinh);
      if (cuToken === undefined) delete process.env.HS_API_TOKEN;
      else process.env.HS_API_TOKEN = cuToken;
      if (cuCoS5 === undefined) delete process.env.HS_HOI_DAP_PHAN_VAI;
      else process.env.HS_HOI_DAP_PHAN_VAI = cuCoS5;
      if (cuCoPheu === undefined) delete process.env.HS_BONG_PHEU_7_KENH;
      else process.env.HS_BONG_PHEU_7_KENH = cuCoPheu;
    }

    // 5.1 Kiểm chứng hồi quy RE_CHUYEN_VIEN (không nhận nhầm cụm tiếng Việt có "phần v/i/x")
    const { ganVaiTroCauHoi: ganVaiTroS5 } = require('../lib/tri-thuc/phan-vai-cau-hoi.js');
    const cauCumViet = [
      { cau: { questionVi: 'Vui lòng gửi bảng thành phần vật liệu (MSDS) từ nhà sản xuất.' }, vaiTroDung: 'NHA_CUNG_CAP', hinhThucDung: 'TAI_MSDS_CATALOG' },
      { cau: { questionVi: 'Vải có thành phần vải sợi cotton hay sợi nhân tạo?' }, vaiTroDung: 'KHACH_MUA', hinhThucDung: 'CHON_1_CHAM' },
      { cau: { questionVi: 'Phần vỏ của máy làm từ chất liệu gì trên tem nhãn?' }, vaiTroDung: 'NHA_CUNG_CAP', hinhThucDung: 'CHUP_TEM_NHAN' },
      { cau: { questionVi: 'Phần inox tiếp xúc thực phẩm có gắn tem nhãn chuẩn không?' }, vaiTroDung: 'NHA_CUNG_CAP', hinhThucDung: 'CHUP_TEM_NHAN' },
      { cau: { questionVi: 'Phần xốp đệm bên trong đóng gói kèm theo hay rời?' }, vaiTroDung: 'KHACH_MUA', hinhThucDung: 'CHON_1_CHAM' },
    ];
    for (const item of cauCumViet) {
      const kq = ganVaiTroS5(item.cau, {});
      kiem(`Chặng 5.1: cụm tiếng Việt "${item.cau.questionVi.slice(0, 32)}" không bị đẩy nhầm CHUYEN_VIEN_XNK`,
        kq.vaiTroNguoiTraLoi === item.vaiTroDung && kq.hinhThucThuThap === item.hinhThucDung,
        JSON.stringify({ q: item.cau.questionVi, role: kq.vaiTroNguoiTraLoi, form: kq.hinhThucThuThap }));
    }

    const cauPhanBieuThue = [
      'Đối chiếu chú giải Phần I về động vật sống và sản phẩm từ động vật.',
      'Kiểm tra ranh giới bộ phận máy móc theo Chú giải 2 Phần XVI.',
      'Hàng hóa có thuộc tác phẩm nghệ thuật Phần XXI hay không?',
    ];
    for (const qText of cauPhanBieuThue) {
      const kq = ganVaiTroS5({ questionVi: qText }, {});
      kiem(`Chặng 5.1: Phần Biểu thuế thật "${qText.slice(0, 28)}" giữ nguyên CHUYEN_VIEN_XNK`,
        kq.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK',
        JSON.stringify({ q: qText, role: kq.vaiTroNguoiTraLoi }));
    }

    // 5.2 Kiểm chứng hồi quy optionsVi trên toàn bộ bảng quyết định thật (conflict-tables.json)
    const { listTables, loadTable, optionsViOf } = require('../lib/decision-tables.js');
    let soCauOptionsVi = 0;
    let soCauNhapSoSai = 0;
    const ketQuaTheoAttr = new Map();
    for (const idBang of listTables()) {
      const bang = loadTable(idBang);
      const inputs = bang?.inputs || [];
      const entries = Array.isArray(inputs)
        ? inputs
        : Object.entries(inputs).map(([k, v]) => ({ attribute: k, ...v }));
      for (const inp of entries) {
        if (!inp?.questionVi) continue;
        const opts = inp.domain ? optionsViOf(inp) : undefined;
        if (!Array.isArray(opts) || opts.length === 0) continue;
        soCauOptionsVi += 1;
        const attr = inp.attribute || inp.name;
        const kq = ganVaiTroS5({ attribute: attr, questionVi: inp.questionVi, optionsVi: opts }, {});
        if (kq.hinhThucThuThap === 'NHAP_THONG_SO_SO') soCauNhapSoSai += 1;
        ketQuaTheoAttr.set(`${idBang}:${attr}`, kq);
      }
    }
    kiem('Chặng 5.2: toàn bộ câu hỏi có optionsVi trong bảng quyết định thật không bị gán nhầm NHAP_THONG_SO_SO',
      soCauOptionsVi === 123 && soCauNhapSoSai === 0,
      `soCauOptionsVi=${soCauOptionsVi}, soCauNhapSoSai=${soCauNhapSoSai}`);

    for (const khoaAttr of ['8536:relayContactVoltage', '8537:panelVoltage', '8538:partVoltage']) {
      const kq = ketQuaTheoAttr.get(khoaAttr);
      kiem(`Chặng 5.2: ${khoaAttr} có optionsVi ra NHA_CUNG_CAP + CHUP_TEM_NHAN`,
        kq?.vaiTroNguoiTraLoi === 'NHA_CUNG_CAP' && kq?.hinhThucThuThap === 'CHUP_TEM_NHAN',
        JSON.stringify(kq));
    }

    const kqKhachOptVi = ganVaiTroS5({
      attribute: 'pipeSize',
      questionVi: 'Kích thước đường kính danh định thuộc mức nào?',
      optionsVi: [
        { index: 1, value: 'nho', labelVi: 'Nhỏ hơn 50 mm' },
        { index: 2, value: 'lon', labelVi: 'Từ 50 mm trở lên' },
      ],
    }, {});
    kiem('Chặng 5.2: câu KHACH_MUA nhắc kích thước nhưng có optionsVi ra CHON_1_CHAM',
      kqKhachOptVi.vaiTroNguoiTraLoi === 'KHACH_MUA' && kqKhachOptVi.hinhThucThuThap === 'CHON_1_CHAM',
      JSON.stringify(kqKhachOptVi));
  }
}

xong();
