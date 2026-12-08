#!/usr/bin/env node
// scripts/test-tri-thuc-cham-nguoc-da-kenh.mjs — Bo kiem chung TDD cho cham-nguoc-da-kenh.js (Lo luyen dem da kenh, ADR-0016 Tru cot 3).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const {
  chamNguocCaDaChot,
  chayLoChamNguocDaKenh,
} = require('../lib/tri-thuc/cham-nguoc-da-kenh.js');
const { kiemBatBienNguDem } = require('../lib/tri-thuc/ngu-dem.js');
const KHOA_CAM_BO_SUNG = ['chot', 'ketLuan', 'docMotLan', 'dinhNghia', 'thuoc', 'chotBiLoai', 'lechCungMuc'];
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { thongTinNutBieu } = require('../lib/tri-thuc/bac-bieu.js');

const trichAnhEm = (id) => (thongTinNutBieu(id)?.phamViTru || []).map((sId) => ({ id: sId, cau: chu(sId) }));

let dat = 0;
let sai = 0;
const ca = (ten, ok, chiTiet = '') => {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

// Mau vet chuan 39269099 (mong tay nhan tao)
const vetMongTayHopLe = {
  vet: [
    {
      bac: '4 số',
      chon: 'bieu:3926',
      trich: [
        { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' },
        { id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' },
        { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
      ],
    },
    { bac: '6 số', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }, ...trichAnhEm('bieu:392690')] },
    { bac: '7 số', chon: 'bieu:3926909', trich: [...trichAnhEm('bieu:3926909')] },
    {
      bac: '8 số',
      chon: 'bieu:39269099',
      trich: [
        { id: 'bieu:39269099', cau: 'Loại khác' },
        { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' },
        ...trichAnhEm('bieu:39269099'),
      ],
    },
  ],
};

// Mau vet chuan 84818099 (Van dien tu 6V — tu s5-05)
const mauS5 = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../docs/hop-dong/mau/s5-hoi-dap-khep-vong.json', import.meta.url)), 'utf8'));
const caS505 = mauS5.mau.find((x) => x.id === 's5-05');
const vetVanDienTuHopLe = caS505.dauVao.vetKiemTra;

// Kenh gia lap mac dinh dung de co lap test don vi (tranh phu thuoc mang/ngoai)
const kenhMacDinh = () => ({
  timCau: () => [{ id: 'nhom:3926:ct:16#1', nut: 'nhom:3926:ct:16', chu: 'Móng tay nhân tạo' }],
  searchCandidates: () => [{ hsCode: '39269099' }],
  timTriThuc: async () => ({ ketLuan: { ma: '39269099' }, thucThe: [], cau: [] }),
  tradeClassifyHints: () => ({ matches: [], preferHeadings: ['3926'], preferCodes: [{ hs: '39269099' }] }),
  searchPrecedents: () => [{ finalHsCode: '39269099' }],
  matchByText: () => [{ entry: { _correct: ['39269099'] } }],
});

// T1.1: Tu choi to khai tho khong co vet luat (null / undefined / rong)
{
  const rNull = await chamNguocCaDaChot({ id: 't1-1a', tenHang: 'Móng tay giả', maHsChot: '39269099', vetKiemTra: null });
  const rUndef = await chamNguocCaDaChot({ id: 't1-1b', tenHang: 'Móng tay giả', maHsChot: '39269099' });
  const rEmpty = await chamNguocCaDaChot({ id: 't1-1c', tenHang: 'Móng tay giả', maHsChot: '39269099', vetKiemTra: {} });
  ca(
    'T1.1 tu choi to khai tho khong co vet luat (null/undefined/rong)',
    rNull.nhanVaoLo === false && rNull.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT'
    && rUndef.nhanVaoLo === false && rUndef.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT'
    && rEmpty.nhanVaoLo === false && rEmpty.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT',
  );
}

// T1.2: Tu choi vetKiemTra co vet rong hoac chi co trich roi ma khong co vet buoc
{
  const rVetRong = await chamNguocCaDaChot({
    id: 't1-2a',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: { vet: [] },
  });
  const rChiTrich = await chamNguocCaDaChot({
    id: 't1-2b',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: { trich: [{ id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' }] },
  });
  ca(
    'T1.2 tu choi vetKiemTra vet rong hoac thieu mang vet buoc',
    rVetRong.nhanVaoLo === false && rVetRong.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT'
    && rChiTrich.nhanVaoLo === false && rChiTrich.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT',
  );
}

// T1.3: Tu choi maHsChot sai dinh dang (khong phai chuoi 8 chu so)
{
  const r4 = await chamNguocCaDaChot({ id: 't1-3a', tenHang: 'Móng tay giả', maHsChot: '3926', vetKiemTra: vetMongTayHopLe });
  const rCham = await chamNguocCaDaChot({ id: 't1-3b', tenHang: 'Móng tay giả', maHsChot: '3926.90.99', vetKiemTra: vetMongTayHopLe });
  const rRong = await chamNguocCaDaChot({ id: 't1-3c', tenHang: 'Móng tay giả', maHsChot: '', vetKiemTra: vetMongTayHopLe });
  ca(
    'T1.3 tu choi maHsChot sai dinh dang 8 chu so',
    r4.nhanVaoLo === false && r4.lyDoTuChoi === 'MA_HS_KHONG_TON_TAI'
    && rCham.nhanVaoLo === false && rCham.lyDoTuChoi === 'MA_HS_KHONG_TON_TAI'
    && rRong.nhanVaoLo === false && rRong.lyDoTuChoi === 'MA_HS_KHONG_TON_TAI',
  );
}

// T1.4: Tu choi ma HS 8 chu so khong ton tai trong data/tax.json
{
  const r = await chamNguocCaDaChot({
    id: 't1-4',
    tenHang: 'Hàng không có mã biểu',
    maHsChot: '99999999',
    vetKiemTra: vetMongTayHopLe,
  });
  ca(
    'T1.4 tu choi ma HS 8 so khong co trong tax.json',
    r.nhanVaoLo === false && r.lyDoTuChoi === 'MA_HS_KHONG_TON_TAI',
  );
}

// T1.5: Tu choi cau trich khong nguyen van (kiemVet.dat === false)
{
  const vetSaiChu = {
    vet: [
      {
        bac: '4 số',
        chon: 'bieu:3926',
        trich: [
          { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic bịa chữ' },
          { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
        ],
      },
    ],
  };
  const r = await chamNguocCaDaChot({
    id: 't1-5',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: vetSaiChu,
  });
  ca(
    'T1.5 tu choi cau trich khong nguyen van (kiemVet dat=false)',
    r.nhanVaoLo === false && r.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT' && r.chiTietKiemVet?.dat === false,
  );
}

// T1.6: Tu choi vet bo qua bac (BO_QUA_BAC va THIEU_BAC_4)
{
  const vetBoBac = {
    vet: [
      {
        bac: '4 số',
        chon: 'bieu:3926',
        trich: [{ id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' }],
      },
      { bac: '6 số', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }, ...trichAnhEm('bieu:392690')] },
      { bac: '8 số', chon: 'bieu:39269059', trich: [{ id: 'bieu:39269059', cau: '- - - Loại khác' }] },
    ],
  };
  const vetThieuBac4 = {
    vet: [
      { bac: '8 số', chon: 'bieu:39269099', trich: [{ id: 'bieu:39269099', cau: 'Loại khác' }] },
    ],
  };
  const rBoBac = await chamNguocCaDaChot({ id: 't1-6a', tenHang: 'Tấm nhựa', maHsChot: '39269059', vetKiemTra: vetBoBac });
  const rThieu4 = await chamNguocCaDaChot({ id: 't1-6b', tenHang: 'Móng tay giả', maHsChot: '39269099', vetKiemTra: vetThieuBac4 });
  ca(
    'T1.6 tu choi vet bo qua bac (BO_QUA_BAC) va thieu bac 4 (THIEU_BAC_4)',
    rBoBac.nhanVaoLo === false && rBoBac.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT'
    && rBoBac.chiTietKiemVet?.vet?.[2]?.duongDi?.lyDo === 'BO_QUA_BAC'
    && rThieu4.nhanVaoLo === false && rThieu4.lyDoTuChoi === 'THIEU_HOAC_SAI_VET_LUAT'
    && rThieu4.chiTietKiemVet?.vet?.[0]?.duongDi?.lyDo === 'THIEU_BAC_4',
  );
}

// T1.7: Nhan ca dat chuan -> sinh Huong A lop BO_TRO + kiemBatBienNguDem hopLe=true, soGhiDeKetLuan=0
{
  const ngayThu = '2026-12-07';
  const r = await chamNguocCaDaChot({
    id: 't1-7',
    tenHang: 'Móng tay nhân tạo bằng plastic',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
    dongThuan: 'A=B',
  }, { ngay: ngayThu, kenh: kenhMacDinh() });
  const a = r.huongA;
  const coKhoaCam = a && KHOA_CAM_BO_SUNG.some((k) => k in a || k in (a.tenKhacBoSung || {}));
  const bb = a ? kiemBatBienNguDem({ boSung: [a] }) : { hopLe: false, soGhiDeKetLuan: -1 };
  ca(
    'T1.7 nhan ca dat chuan -> sinh Huong A lop BO_TRO dat kiemBatBienNguDem (soGhiDeKetLuan=0)',
    r.nhanVaoLo === true && r.ma4Dung === '3926'
    && a?.tenKhacBoSung?.lop === 'BO_TRO'
    && a?.tenKhacBoSung?.nguon === `ngu-dem:${ngayThu}`
    && a?.tenKhacBoSung?.canCu === a?.toaDoGhim?.[0]?.id
    && !coKhoaCam
    && Array.isArray(a?.toaDoGhim) && a.toaDoGhim.length > 0
    && a.toaDoGhim.every((td) => ghim(td.id, td.cau).ok)
    && bb.hopLe === true && bb.soGhiDeKetLuan === 0,
  );
}

// T1.8: Che PII trong tenHang, model va bo truong nhay cam (khachHang, soToKhai)
{
  const ipNoiBoGia = ['192', '168', '1', '9'].join('.');
  const r = await chamNguocCaDaChot({
    id: 't1-8',
    tenHang: `Móng tay giả LH 0900000001 test@example.com MST: 0100000001 IP ${ipNoiBoGia}`,
    model: 'MK-01 0912345678 ceo@cty.vn',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
    khachHang: 'CONG TY BI MAT TNHH',
    soToKhai: '105999888777',
  }, { ngay: '2026-12-07', kenh: kenhMacDinh() });
  const chuoi = JSON.stringify(r);
  const reIpGia = new RegExp(ipNoiBoGia.replace(/\./g, '\\.'));
  const sachPii = !/0900000001|test@example\.com|0100000001|0912345678|ceo@cty\.vn|BI MAT|105999888777/.test(chuoi)
    && !reIpGia.test(chuoi);
  ca(
    'T1.8 che PII trong tenHang, model va loai bo thong tin khach/to khai',
    r.nhanVaoLo === true
    && r.tenHang.includes('[DA_CHE_SDT]')
    && r.tenHang.includes('[DA_CHE_EMAIL]')
    && r.tenHang.includes('[DA_CHE_MST]')
    && r.tenHang.includes('[IP_NOI_BO]')
    && sachPii,
  );
}

// T1.9: Chay that 6 kenh tren ca Van dien tu 6V (s5-05, 84818099)
{
  const r = await chamNguocCaDaChot({
    id: 't1-9',
    tenHang: caS505.dauVao.tenHang,
    maHsChot: caS505.dauVao.maHsChot,
    vetKiemTra: vetVanDienTuHopLe,
  }, { ngay: '2026-12-07' });
  const tenCacKenh = ['timCau', 'searchCandidates', 'timTriThuc', 'tradeClassifyHints', 'searchPrecedents', 'matchByText'];
  const du6Kenh = tenCacKenh.every((k) => r.diemKenh && typeof r.diemKenh[k]?.foundAt === 'number'
    && ('top1Ma4' in r.diemKenh[k]) && typeof r.diemKenh[k]?.sapBay === 'boolean');
  ca(
    'T1.9 chay that 6 kenh doc lap tren ca s5-05 (Van dien tu 6V -> 84818099)',
    r.nhanVaoLo === true && r.ma4Dung === '8481' && du6Kenh
    && r.diemKenh.searchCandidates.top1Ma4 === '8481'
    && r.diemKenh.timTriThuc.top1Ma4 === '8481'
    && r.diemKenh.matchByText.top1Ma4 === '8481'
    && r.diemKenh.tradeClassifyHints.foundAt === -1
    && r.diemKenh.tradeClassifyHints.top1Ma4 === null
    && r.diemKenh.tradeClassifyHints.sapBay === false,
  );
}

// T1.10: Kiem tra logic foundAt / top1Ma4 / sapBay (dung top1, bi chim, bi mu, sap bay)
{
  const kenhThu = {
    timCau: () => [{ id: 'bieu:3926', nut: 'bieu:3926' }], // top1=3926, foundAt=0, sapBay=false
    searchCandidates: () => [{ hsCode: '84818099' }, { hsCode: '39269099' }], // bi chim: foundAt=1, sapBay=true
    timTriThuc: async () => ({ thucThe: [], cau: [] }), // bi mu: foundAt=-1, top1=null, sapBay=false
    tradeClassifyHints: () => ({ preferHeadings: ['3304'], preferCodes: [] }), // sap bay: foundAt=-1, top1=3304, sapBay=true
    searchPrecedents: () => [],
    matchByText: () => [],
  };
  const r = await chamNguocCaDaChot({
    id: 't1-10',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
  }, { ngay: '2026-12-07', kenh: kenhThu });
  const d = r.diemKenh;
  ca(
    'T1.10 cham chinh xac foundAt, top1Ma4, sapBay cho top1 / bi chim / bi mu / sap bay',
    d.timCau.foundAt === 0 && d.timCau.top1Ma4 === '3926' && d.timCau.sapBay === false
    && d.searchCandidates.foundAt === 1 && d.searchCandidates.top1Ma4 === '8481' && d.searchCandidates.sapBay === true
    && d.timTriThuc.foundAt === -1 && d.timTriThuc.top1Ma4 === null && d.timTriThuc.sapBay === false
    && d.tradeClassifyHints.foundAt === -1 && d.tradeClassifyHints.top1Ma4 === '3304' && d.tradeClassifyHints.sapBay === true,
  );
}

// T1.11: Huong D (boSungKiemThuHoiQuy) chan doan dung kenhDungTop1, kenhBiChim, kenhBiMu, kenhSapBay
{
  const kenhThu = {
    timCau: () => [{ id: 'bieu:3926', nut: 'bieu:3926' }],
    searchCandidates: () => [{ hsCode: '33049990' }, { hsCode: '39269099' }],
    timTriThuc: async () => ({ thucThe: [], cau: [] }),
    tradeClassifyHints: () => ({ preferHeadings: [], preferCodes: [] }),
    searchPrecedents: () => [{ finalHsCode: '39269099' }],
    matchByText: () => [],
  };
  const r = await chamNguocCaDaChot({
    id: 't1-11',
    tenHang: 'Móng tay nhân tạo',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
  }, { ngay: '2026-12-07', kenh: kenhThu });
  const hd = r.boSungKiemThuHoiQuy;
  ca(
    'T1.11 Huong D boSungKiemThuHoiQuy phan loai dung cac kenh va tao mau hoi quy',
    hd && hd.coCanBoSungHoiQuy === true
    && hd.kenhDungTop1.includes('timCau') && hd.kenhDungTop1.includes('searchPrecedents')
    && hd.kenhBiChim.includes('searchCandidates')
    && hd.kenhSapBay.includes('searchCandidates')
    && hd.kenhBiMu.includes('timTriThuc') && hd.kenhBiMu.includes('tradeClassifyHints') && hd.kenhBiMu.includes('matchByText')
    && hd.mauHoiQuy?.maHsKyVong === '39269099',
  );
}

// T1.12: Huong B xep vao hangChoDoiChung khi co kenh bi mu
{
  const kenhThu = {
    ...kenhMacDinh(),
    tradeClassifyHints: () => ({ preferHeadings: [], preferCodes: [] }),
    matchByText: () => [],
  };
  const r = await chamNguocCaDaChot({
    id: 't1-12',
    tenHang: 'Móng tay nhân tạo',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
  }, { ngay: '2026-12-07', kenh: kenhThu });
  const huongB = r.hangChoDoiChung.find((x) => x.huong === 'B');
  ca(
    'T1.12 xep Huong B (mo rong tu khoa cho kenh bi mu) vao hangChoDoiChung',
    Boolean(huongB)
    && (huongB.trangThai === 'CHO_DOI_CHUNG_MO_HINH' || huongB.trangThai === 'CHO_DUYET_NGUOI')
    && huongB.kenhBiMu.includes('tradeClassifyHints')
    && huongB.kenhBiMu.includes('matchByText')
    && Array.isArray(huongB.cumTuDeXuat) && huongB.cumTuDeXuat.length > 0,
  );
}

// T1.13: Huong C xep de xuat canh LOAI_SANG vao hangChoDoiChung khi kenh sai co trich dan chu giai nhom khac
{
  const kenhThu = {
    ...kenhMacDinh(),
    timCau: () => [{ id: 'nhom:3304:ct:12#1', nut: 'nhom:3304:ct:12', chu: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' }],
  };
  const r = await chamNguocCaDaChot({
    id: 't1-13',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
  }, { ngay: '2026-12-07', kenh: kenhThu });
  const huongC = r.hangChoDoiChung.find((x) => x.huong === 'C');
  ca(
    'T1.13 xep Huong C (de xuat canh LOAI_SANG) vao hangChoDoiChung khi kenh sai dinh chu giai nhom khac',
    Boolean(huongC)
    && huongC.canhDeXuat?.loai === 'LOAI_SANG'
    && huongC.canhDeXuat?.tu === 'nhom:3304:ct:12'
    && huongC.canhDeXuat?.den === 'bieu:3926'
    && (huongC.trangThai === 'CHO_DOI_CHUNG_MO_HINH' || huongC.trangThai === 'CHO_DUYET_NGUOI'),
  );
}

// T1.14: Huong E xep de xuat anh xa model B0 khi ca co model sach va nguon chung co (khong sinh neu chi la SDT bi che)
{
  const rCoModel = await chamNguocCaDaChot({
    id: 't1-14a',
    tenHang: 'Van điện từ 6V',
    model: 'SMC-VX2120-02',
    maHsChot: '84818099',
    vetKiemTra: vetVanDienTuHopLe,
    nguonChungCo: 'catalog-ncc',
  }, { ngay: '2026-12-07', kenh: kenhMacDinh() });
  const rModelRong = await chamNguocCaDaChot({
    id: 't1-14b',
    tenHang: 'Van điện từ 6V',
    model: '0909123456',
    maHsChot: '84818099',
    vetKiemTra: vetVanDienTuHopLe,
  }, { ngay: '2026-12-07', kenh: kenhMacDinh() });
  const huongE = rCoModel.hangChoDoiChung.find((x) => x.huong === 'E');
  const huongERong = rModelRong.hangChoDoiChung.find((x) => x.huong === 'E');
  ca(
    'T1.14 xep Huong E vao hangChoDoiChung khi model sach + nguon chung co, chan khi model chi la PII',
    Boolean(huongE)
    && huongE.anhXaModelDeXuat?.model === 'SMC-VX2120-02'
    && huongE.anhXaModelDeXuat?.maHsChot === '84818099'
    && (huongE.trangThai === 'CHO_DOI_CHUNG_MO_HINH' || huongE.trangThai === 'CHO_DUYET_NGUOI')
    && !huongERong,
  );
}

// T1.15: Huong F/G sinh phieu capDeNhamDeXuat khi >= 2 kenh cung sap bay vao cung ma4Bay !== ma4Dung
{
  const kenhDongThuanSai = {
    timCau: () => [{ id: 'bieu:3304', nut: 'bieu:3304' }],
    searchCandidates: () => [{ hsCode: '33049990' }, { hsCode: '39269099' }],
    timTriThuc: async () => ({ ketLuan: { ma: '33049990' }, thucThe: [], cau: [] }),
    tradeClassifyHints: () => ({ preferHeadings: ['3926'], preferCodes: [{ hs: '39269099' }] }),
    searchPrecedents: () => [{ finalHsCode: '39269099' }],
    matchByText: () => [],
  };
  const rBay = await chamNguocCaDaChot({
    id: 't1-15a',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
  }, { ngay: '2026-12-07', kenh: kenhDongThuanSai });
  const fg = rBay.hangChoDoiChung.find((x) => x.huong === 'F/G');

  // Chi 1 kenh sap bay 3304, 1 kenh khac sap bay 4016 -> KHONG sinh phieu F/G
  const kenhKhacNhom = {
    ...kenhMacDinh(),
    timCau: () => [{ id: 'bieu:3304', nut: 'bieu:3304' }],
    searchPrecedents: () => [{ finalHsCode: '40169999' }],
  };
  const rLe = await chamNguocCaDaChot({
    id: 't1-15b',
    tenHang: 'Móng tay giả',
    maHsChot: '39269099',
    vetKiemTra: vetMongTayHopLe,
  }, { ngay: '2026-12-07', kenh: kenhKhacNhom });
  const fgLe = rLe.hangChoDoiChung.find((x) => x.huong === 'F/G');

  ca(
    'T1.15 sinh phieu F/G khi >= 2 kenh cung sap bay cung nhom, khong sinh khi le nhom',
    Boolean(fg)
    && fg.capDeNhamDeXuat?.ma4Dung === '3926'
    && fg.capDeNhamDeXuat?.ma4Bay === '3304'
    && fg.capDeNhamDeXuat?.kenhSapBay?.length === 3
    && fg.capDeNhamDeXuat.kenhSapBay.includes('timCau')
    && fg.capDeNhamDeXuat.kenhSapBay.includes('searchCandidates')
    && fg.capDeNhamDeXuat.kenhSapBay.includes('timTriThuc')
    && !fgLe,
  );
}

// T1.16: chayLoChamNguocDaKenh tong hop lo hon hop va chay kiemBatBienNguDem (M-82: 0 ghi de)
{
  const lo = await chayLoChamNguocDaKenh([
    { id: 'lo-1', tenHang: 'Móng tay nhân tạo', maHsChot: '39269099', vetKiemTra: vetMongTayHopLe },
    { id: 'lo-2', tenHang: 'Van điện từ 6V', model: 'VX2120', maHsChot: '84818099', vetKiemTra: vetVanDienTuHopLe },
    { id: 'lo-3', tenHang: 'Tờ khai thô', maHsChot: '84818099', vetKiemTra: null },
    { id: 'lo-4', tenHang: 'Mã giả', maHsChot: '99999999', vetKiemTra: vetMongTayHopLe },
  ], { ngay: '2026-12-07', kenh: kenhMacDinh() });

  ca(
    'T1.16 chayLoChamNguocDaKenh: tongCa=soNhan+soTuChoi, batBien.hopLe=true, soGhiDeKetLuan=0',
    lo.tomTat.tongCa === 4
    && lo.tomTat.soNhan === 2
    && lo.tomTat.soTuChoi === 2
    && lo.tomTat.soBoSungHuongA === 2
    && lo.tomTat.soHangChoDoiChung === lo.hangChoDoiChung.length
    && lo.tomTat.soGhiDeKetLuan === 0
    && lo.batBien.hopLe === true
    && lo.boSungHuongA.every((b) => b.tenKhacBoSung.lop === 'BO_TRO' && b.toaDoGhim.every((t) => ghim(t.id, t.cau).ok)),
  );
}

// T1.17: Kiem ve sinh ma nguon: 0 ky tu phan tram, 0 dung thuoc tinh URL bi cam, khong cham duong L1
{
  const kyTuPhanTram = String.fromCharCode(37);
  const thuocTinhUrlCam = '.' + 'pathname';
  const srcJs = fs.readFileSync(fileURLToPath(new URL('../lib/tri-thuc/cham-nguoc-da-kenh.js', import.meta.url)), 'utf8');
  const srcMjs = fs.readFileSync(fileURLToPath(new URL('./test-tri-thuc-cham-nguoc-da-kenh.mjs', import.meta.url)), 'utf8');
  const coPhanTram = srcJs.includes(kyTuPhanTram) || srcMjs.includes(kyTuPhanTram);
  const coUrlCam = srcMjs.includes(thuocTinhUrlCam);
  const tepL1 = [
    ...fs.readdirSync(path.join(REPO, 'api')).map((f) => path.join(REPO, 'api', f)),
    path.join(REPO, 'lib', 'engine-loop.js'),
  ].filter((p) => p.endsWith('.js') && fs.existsSync(p));
  const l1Nap = tepL1.filter((p) => /cham-nguoc-da-kenh/.test(fs.readFileSync(p, 'utf8')));
  ca(
    'T1.17 ve sinh ma nguon: 0 ky tu phan tram, 0 thuoc tinh URL bi cam, 0 noi L1',
    !coPhanTram && !coUrlCam && l1Nap.length === 0,
  );
}

// ── T2: Tich san xuyen suot S5 -> Ngu dem + Cham nguoc da kenh (tichSanCaDaSoatDaKenh) ──────────────────────────
const {
  thuNhanCaDaSoat,
  chayNguDemChoCaDaSoat,
  tichSanCaDaSoatDaKenh,
} = require('../lib/tri-thuc/thu-nhan-ca-chot.js');

const caS506 = mauS5.mau.find((x) => x.id === 's5-06');
const canCuMongTay = [
  { idCau: 'nhom:3926:ct:16#1', trich: 'Móng tay nhân tạo' },
  { idCau: 'nhom:3304:ct:12#1', trich: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
];
const caMongTayHopLe = {
  id: 's5-ts-mong-tay',
  tenHang: 'móng tay giả',
  maHsChot: '39269099',
  canCuCau: canCuMongTay,
  vetKiemTra: vetMongTayHopLe,
};
const caVanCoModelHopLe = {
  ...caS505.dauVao,
  id: 's5-ts-van-model',
  model: 'SMC-VX2120-02',
};

// T2.1: Ca hop le (vetMongTayHopLe + ca bo sung co model/toa do chuan) di xuyen suot S5 -> Ngu dem + Cham nguoc da kenh
{
  const kq = await tichSanCaDaSoatDaKenh([caMongTayHopLe, caVanCoModelHopLe], { ngay: '2026-12-08' });
  const huongE = kq.ketQuaChamNguoc.hangChoDoiChung.find((x) => x.huong === 'E' && x.idCa === 's5-ts-van-model');
  ca(
    'T2.1 tichSanCaDaSoatDaKenh xuyen suot 2 ca hop le -> boSungHuongA + hangChoDoiChung + boSung Ngu dem, 0 ghi de',
    kq.daNhan.length === 2
    && kq.biTuChoi.length === 0
    && kq.tomTatTichSan.tongCa === 2
    && kq.tomTatTichSan.soNhan === 2
    && kq.tomTatTichSan.soTuChoi === 0
    && kq.tomTatTichSan.soBoSungHuongA === 2
    && kq.tomTatTichSan.soHangChoDoiChung > 0
    && kq.tomTatTichSan.soChotBoSungNguDem >= 1
    && kq.tomTatTichSan.soGhiDeKetLuan === 0
    && kq.ketQuaNguDem.batBien.hopLe === true
    && kq.ketQuaNguDem.batBien.soGhiDeKetLuan === 0
    && kq.ketQuaChamNguoc.batBien.hopLe === true
    && kq.ketQuaChamNguoc.batBien.soGhiDeKetLuan === 0
    && Boolean(huongE)
    && huongE.anhXaModelDeXuat?.model === 'SMC-VX2120-02'
    && kq.ketQuaChamNguoc.boSungHuongA.every((b) => b.tenKhacBoSung.lop === 'BO_TRO' && b.toaDoGhim.every((t) => ghim(t.id, t.cau).ok)),
  );
}

// T2.2: Lo hon hop giua ca dat va ca khong dat (s5-06) -> ca sai bi chan o biTuChoi, khong lot xuong ketQuaChamNguoc / ketQuaNguDem
{
  const kq = await tichSanCaDaSoatDaKenh([
    caMongTayHopLe,
    caS506.dauVao,
    caVanCoModelHopLe,
    { id: 's5-ts-ma-gia', tenHang: 'Hàng mã giả', maHsChot: '99999999', canCuCau: canCuMongTay, vetKiemTra: vetMongTayHopLe },
  ], { ngay: '2026-12-08', kenh: kenhMacDinh() });
  ca(
    'T2.2 lo hon hop: ca khong dat bi chan o biTuChoi, ketQuaChamNguoc.tomTat.tongCa === soNhan',
    kq.tomTatTichSan.tongCa === 4
    && kq.tomTatTichSan.soNhan === 2
    && kq.tomTatTichSan.soTuChoi === 2
    && kq.biTuChoi.map((x) => x.id).includes(caS506.dauVao.id)
    && kq.biTuChoi.map((x) => x.id).includes('s5-ts-ma-gia')
    && kq.ketQuaChamNguoc.tomTat.tongCa === kq.tomTatTichSan.soNhan
    && kq.ketQuaChamNguoc.tomTat.soNhan === kq.tomTatTichSan.soNhan
    && kq.ketQuaChamNguoc.tomTat.soTuChoi === 0
    && kq.ketQuaNguDem.tomTat.tongTen === kq.tomTatTichSan.soNhan
    && kq.tomTatTichSan.soGhiDeKetLuan === 0,
  );
}

// T2.3: Chan tuyet doi ca thieu/sai kiemVet, lech buoc chot, hoac sai toa do idCau (0 lot xuong cham nguoc)
{
  const vetThieuBac4 = { vet: [{ bac: '8 số', chon: 'bieu:39269099', trich: [{ id: 'bieu:39269099', cau: 'Loại khác' }] }] };
  const vetLechMa = { ...vetMongTayHopLe };
  const kq = await tichSanCaDaSoatDaKenh([
    { id: 'bad-vet-null', tenHang: 'Móng tay giả', maHsChot: '39269099', canCuCau: canCuMongTay, vetKiemTra: null },
    { id: 'bad-bac4', tenHang: 'Móng tay giả', maHsChot: '39269099', canCuCau: canCuMongTay, vetKiemTra: vetThieuBac4 },
    { id: 'bad-lech-ma', tenHang: 'Van điện từ', maHsChot: '84818099', canCuCau: caS505.dauVao.canCuCau, vetKiemTra: vetLechMa },
    { id: 'bad-toa-do', tenHang: 'Móng tay giả', maHsChot: '39269099', canCuCau: [{ idCau: 'nhom:3926:ct:16#1', trich: 'câu bịa sai chữ' }], vetKiemTra: vetMongTayHopLe },
  ], { ngay: '2026-12-08', kenh: kenhMacDinh() });
  ca(
    'T2.3 chan toan bo ca sai kiemVet / lech ma chot / sai toa do tai biTuChoi (soNhan=0, tongCa=0)',
    kq.tomTatTichSan.tongCa === 4
    && kq.tomTatTichSan.soNhan === 0
    && kq.tomTatTichSan.soTuChoi === 4
    && kq.ketQuaChamNguoc.tomTat.tongCa === 0
    && kq.ketQuaNguDem.tomTat.tongTen === 0
    && kq.tomTatTichSan.soGhiDeKetLuan === 0,
  );
}

// T2.4: Che PII xuyen suot tu S5 qua Ngu dem va Cham nguoc da kenh
{
  const ipNoiBoGia = ['192', '168', '10', '22'].join('.');
  const kq = await tichSanCaDaSoatDaKenh([{
    ...caMongTayHopLe,
    id: 's5-ts-pii',
    tenHang: `Móng tay giả LH 0901112233 khach@example.com MST: 0301112233 IP ${ipNoiBoGia}`,
    model: '0908887776',
    khachHang: 'CONG TY MAT',
    soToKhai: '105888777666',
  }], { ngay: '2026-12-08', kenh: kenhMacDinh() });
  const chuoiRa = JSON.stringify({ daNhan: kq.daNhan, ketQuaNguDem: kq.ketQuaNguDem, ketQuaChamNguoc: kq.ketQuaChamNguoc });
  const reIp = new RegExp(ipNoiBoGia.replace(/\./g, '\\.'));
  const sach = !/0901112233|khach@example\.com|0301112233|0908887776|CONG TY MAT|105888777666/.test(chuoiRa) && !reIp.test(chuoiRa);
  const huongE = kq.ketQuaChamNguoc.hangChoDoiChung.find((x) => x.huong === 'E');
  ca(
    'T2.4 che PII xuyen suot ca S5 -> Ngu dem -> Cham nguoc da kenh va chan model chi chua PII tao Huong E',
    kq.tomTatTichSan.soNhan === 1 && sach && !huongE && kq.tomTatTichSan.soGhiDeKetLuan === 0,
  );
}

// T2.5: Kiem tra kep bat bien: nem loi neu soGhiDeKetLuan !== 0 tren batBien
{
  let daNemLoi = false;
  try {
    await tichSanCaDaSoatDaKenh([caMongTayHopLe], {
      ngay: '2026-12-08',
      kenh: kenhMacDinh(),
      kiemBatBienNguDemFn: () => ({ hopLe: false, soGhiDeKetLuan: 1, viPham: ['gia_lap_ghi_de'] }),
    });
  } catch (err) {
    daNemLoi = /BAT_BIEN/i.test(String(err?.message || ''));
  }
  ca(
    'T2.5 nem loi ngay khi batBien vi pham soGhiDeKetLuan !== 0',
    daNemLoi === true,
  );
}

// T2.6: Giu nguyen 100 phan tram hanh vi thuNhanCaDaSoat, chayNguDemChoCaDaSoat va xu ly danh sach rong
{
  const kqNhan = thuNhanCaDaSoat(caS505.dauVao);
  const kqTuChoi = thuNhanCaDaSoat(caS506.dauVao);
  const kqCu = await chayNguDemChoCaDaSoat([caS505.dauVao, caS506.dauVao], { ngay: '2026-12-08' });
  const kqRong = await tichSanCaDaSoatDaKenh([], { ngay: '2026-12-08' });
  ca(
    'T2.6 giu nguyen thuNhanCaDaSoat / chayNguDemChoCaDaSoat va tichSanCaDaSoatDaKenh([]) an toan',
    kqNhan.trangThai === 'CHO_VAO_NGU_DEM' && kqNhan.vaoHangChoNguDem === true
    && kqTuChoi.trangThai === 'TU_CHOI_THIEU_CAN_CU' && kqTuChoi.vaoHangChoNguDem === false
    && kqCu.daNhan.length === 1 && kqCu.biTuChoi.length === 1 && kqCu.ketQuaNguDem.tomTat.tongTen === 1
    && kqRong.tomTatTichSan.tongCa === 0 && kqRong.tomTatTichSan.soGhiDeKetLuan === 0,
  );
}

// T2.7: Ve sinh ma nguon thu-nhan-ca-chot.js: 0 ky tu phan tram, 0 nhap duong L1
{
  const kyTuPhanTram = String.fromCharCode(37);
  const srcThuNhan = fs.readFileSync(fileURLToPath(new URL('../lib/tri-thuc/thu-nhan-ca-chot.js', import.meta.url)), 'utf8');
  const srcMjs = fs.readFileSync(fileURLToPath(new URL('./test-tri-thuc-cham-nguoc-da-kenh.mjs', import.meta.url)), 'utf8');
  const khongPhanTram = !srcThuNhan.includes(kyTuPhanTram) && !srcMjs.includes(kyTuPhanTram);
  const khongChamL1 = !/(?:\.\.\/api\/|engine-loop|classify\.js)/.test(srcThuNhan);
  ca(
    'T2.7 ve sinh ma nguon thu-nhan-ca-chot.js: 0 ky tu phan tram, 0 cham duong L1',
    khongPhanTram && khongChamL1,
  );
}

console.log(`${dat}/${dat + sai} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
