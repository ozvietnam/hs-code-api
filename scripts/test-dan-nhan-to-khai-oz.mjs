#!/usr/bin/env node
/**
 * scripts/test-dan-nhan-to-khai-oz.mjs — Kiểm thử V1 dán nhãn dòng hàng tờ khai Oz trên dữ liệu giả (#3099).
 * 0 dữ liệu thật, 0 LLM ngoài, 0 ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  NGUON_BANG_CHUNG,
  NHAN_TO_KHAI,
  chayCliDanNhan,
  danNhanLoToKhaiOz,
  docThamSoDanNhan,
  kiemMauThuanDieuKienSo,
  rutMau50PhanTang,
  xayBangBieuTheoNam,
  xayChiMucTienLeDuc,
} from './dan-nhan-to-khai-oz.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { nuaCuaSo, chuanSoThongBao } = require(path.join(GOC, 'lib/tri-thuc/chia-doi-tb-tchq.js'));

const KY_TU_CAM = String.fromCharCode(37);
let dat = 0;
let sai = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.error(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

// Tìm 1 số TB thuộc DUC và 1 số TB thuộc THU bằng hàm chuẩn của repo
let soDuc = null;
let soThu = null;
for (let i = 1; i <= 200 && (!soDuc || !soThu); i += 1) {
  const so = `${1000 + i}/TB-TCHQ`;
  const nua = nuaCuaSo(so);
  if (nua === 'DUC' && !soDuc) soDuc = so;
  if (nua === 'THU' && !soThu) soThu = so;
}
check('DN.00 Tìm được mẫu TB-TCHQ nửa DUC và nửa THU', Boolean(soDuc && soThu), `${soDuc} vs ${soThu}`);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-dn-3099-'));
try {
  // 1. Chặn đường dẫn trong repo hoặc data/oz-export
  let biChanRepo = false;
  try {
    await chayCliDanNhan(['--vao', path.join(GOC, 'data/oz-export/README.md'), '--ra', path.join(tmpDir, 'r.jsonl'), '--tom-tat', path.join(tmpDir, 't.json')]);
  } catch (e) {
    biChanRepo = /CAM_DUONG_DAN_RIENG_TU|CAM_TEP_TRONG_/.test(String(e.message));
  }
  check('DN.01 Chặn đường dẫn data/oz-export và tệp trong repo', biChanRepo);

  // 2. Bảng biểu theo năm khai (biểu lịch sử AHTN cũ)
  const bieuLichSuMau = [
    { hsCode: '84149988', hieuLuc: { tu: '2018-01-01', den: '2022-12-31' }, tenVi: 'Mã cũ thử nghiệm AHTN 2017' },
  ];
  const tax2020 = xayBangBieuTheoNam(2020, { bieuLichSu: bieuLichSuMau, bieuRows: [], taxMap: {} });
  const tax2026 = xayBangBieuTheoNam(2026, { bieuLichSu: bieuLichSuMau, bieuRows: [], taxMap: {} });
  check('DN.02 Biểu theo năm giữ mã 2020 và bỏ mã hết hiệu lực ở năm 2026', Boolean(tax2020['84149988']) && !tax2026['84149988']);

  // 3. Chỉ mục tiền lệ chỉ giữ nửa DUC, loại bỏ nửa THU
  const precedentsGia = {
    '39269099': [
      { tbTchqNumber: soDuc, productName: 'Sản phẩm nhựa giả định DUC mã 3926', hsCode: '39269099', sourceType: 'TB-TCHQ', country: 'VN' },
      { tbTchqNumber: soDuc, productName: 'Sản phẩm nhựa giả định DUC thứ hai', hsCode: '39269091', sourceType: 'TB-TCHQ', country: 'VN' },
      { tbTchqNumber: soThu, productName: 'Sản phẩm nhựa giả định THU không được dùng', hsCode: '39269099', sourceType: 'TB-TCHQ', country: 'VN' },
    ],
  };
  const chiMucDuc = xayChiMucTienLeDuc(precedentsGia);
  const tapSoDuc = chiMucDuc.theoSoTb.get(chuanSoThongBao(soDuc));
  check(
    'DN.03 Chỉ mục TB-TCHQ giữ Set đa mã nửa DUC và gạt bỏ nửa THU',
    chiMucDuc.theoSoTb.size === 1
      && tapSoDuc instanceof Set
      && tapSoDuc.size === 2
      && tapSoDuc.has('39269099')
      && tapSoDuc.has('39269091')
      && !chiMucDuc.theoSoTb.has(chuanSoThongBao(soThu)),
  );

  // 4. Kiểm đủ 4 nhãn + nguồn bằng chứng tách riêng + stripping PII
  const taxTest = { '39269099': {}, '85011029': {}, '84149988': {}, '73181490': {}, '84812090': {}, '94054990': {} };
  const hauKiemGia = async (dong, ctx) => {
    const ma = dong.maDaKhai;
    const ten = String(dong.ten || '');
    if (ten.includes('khop chuan')) {
      return { o: 'KHOP', maTheoLuat: ma, canCuCau: [{ idCau: 'bieu:39269099', trich: 'Loại khác' }] };
    }
    if (ten.includes('lech ma')) {
      return { o: 'LECH', maTheoLuat: '73181490', canCuCau: [{ idCau: 'bieu:7318', trich: 'Đinh vít' }] };
    }
    if (ten.includes('lich su 2020') && ctx.taxMap['84149988']) {
      return { o: 'THIEU_DU_KIEN', maTheoLuat: null, canCuCau: [] };
    }
    if (ten.includes('lich su 2020') && !ctx.taxMap['84149988']) {
      return { o: 'LECH', maTheoLuat: null, canCuCau: [] };
    }
    return { o: 'THIEU_DU_KIEN', maTheoLuat: null, canCuCau: [] };
  };
  const kiemDkGia = (ma8, moTa) => ({ mauThuan: String(moTa || '').includes('mau thuan so'), coCanCuTatDinh: true });

  const dsGia = [
    // stt 1: DUNG_CHAC qua chuỗi mù KHOP
    { stt: 1, namKhai: 2026, soToKhai: 'TK-01', tenKhach: 'Cong ty A', mst: '0101234567', donGia: 9.5, triGia: 950, soLuong: 100, ten: 'Hang khop chuan loai 1 50' + KY_TU_CAM + ' sdt 0900000001', maDaKhai: '39269099' },
    // stt 2: DUNG_CHAC qua TB-TCHQ nửa DUC dù chuỗi thiếu dữ kiện
    { stt: 2, namKhai: 2026, soToKhai: 'TK-02', ten: 'Sản phẩm nhựa giả định DUC mã 3926', maDaKhai: '39269099', soTb: soDuc },
    // stt 3: DUNG_CHAC qua chuyên gia
    { stt: 3, namKhai: 2026, soToKhai: 'TK-03', ten: 'Hang duoc chuyen gia xac nhan dung', maDaKhai: '85011029', chuyenGiaXacNhan: 'DUNG' },
    // stt 4: Cùng mô tả ở TK dùng soThu -> KHÔNG được tính TB_TCHQ_DUC -> CHUA_DU_CAN_CU (vì chỉ 1 tờ khai)
    { stt: 4, namKhai: 2026, soToKhai: 'TK-04', ten: 'Sản phẩm nhựa giả định THU không được dùng', maDaKhai: '39269099', soTb: soThu },
    // stt 5-6: CO_THE_DUNG nhờ nhất quán cùng 1 mã năm 2020 across 2 tờ khai (mã lịch sử hợp lệ năm 2020)
    { stt: 5, namKhai: 2020, soToKhai: 'TK-05', ten: 'Hang lich su 2020 nhat quan A', maDaKhai: '84149988' },
    { stt: 6, namKhai: 2020, soToKhai: 'TK-06', ten: 'Hang lich su 2020 nhat quan A', maDaKhai: '84149988' },
    // stt 7: NGHI_SAI do LECH
    { stt: 7, namKhai: 2026, soToKhai: 'TK-07', ten: 'Hang lech ma ro rang', maDaKhai: '84812090' },
    // stt 8-9: NGHI_SAI do cùng mô tả khai 2 mã khác 4 số
    { stt: 8, namKhai: 2026, soToKhai: 'TK-08', ten: 'Hang trung ten khai hai nhom khac nhau', maDaKhai: '84812090' },
    { stt: 9, namKhai: 2026, soToKhai: 'TK-09', ten: 'Hang trung ten khai hai nhom khac nhau', maDaKhai: '94054990' },
    // stt 10: NGHI_SAI do mâu thuẫn điều kiện số
    { stt: 10, namKhai: 2026, soToKhai: 'TK-10', ten: 'Hang mau thuan so voi ma khai', maDaKhai: '85011029' },
    // stt 11: SAI do hải quan ấn định sửa mã (vượt cả KHOP)
    { stt: 11, namKhai: 2026, soToKhai: 'TK-11', ten: 'Hang khop chuan nhung bi an dinh', maDaKhai: '39269099', biAnDinh: true, maSauAnDinh: '85011029' },
  ];

  const { ketQua, tomTat } = await danNhanLoToKhaiOz(dsGia, {
    bieuLichSu: bieuLichSuMau,
    bieuRows: [],
    taxMap: taxTest,
    precedents: precedentsGia,
    hauKiemDong: hauKiemGia,
    kiemDieuKienSoFn: kiemDkGia,
  });

  const theoStt = new Map(ketQua.map((r) => [r.stt, r]));
  check(
    'DN.04 Đủ 4 nhãn + tách nguồn DUNG_CHAC và chặn nửa THU',
    theoStt.get(1)?.nhan === NHAN_TO_KHAI.DUNG_CHAC
      && theoStt.get(2)?.nhan === NHAN_TO_KHAI.DUNG_CHAC
      && theoStt.get(3)?.nhan === NHAN_TO_KHAI.DUNG_CHAC
      && theoStt.get(4)?.nhan === NHAN_TO_KHAI.CHUA_DU_CAN_CU
      && theoStt.get(5)?.nhan === NHAN_TO_KHAI.CO_THE_DUNG
      && theoStt.get(6)?.nhan === NHAN_TO_KHAI.CO_THE_DUNG
      && theoStt.get(7)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && theoStt.get(8)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && theoStt.get(9)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && theoStt.get(10)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && theoStt.get(11)?.nhan === NHAN_TO_KHAI.SAI,
    JSON.stringify(tomTat.theoNhan),
  );

  check(
    'DN.05 Tách riêng số đếm nguồn bằng chứng chống vòng tròn',
    tomTat.dungChacTheoNguonChinh.chuoiKhopBlind === 1
      && tomTat.dungChacTheoNguonChinh.tbTchqDucKhiThieuDuKien === 1
      && tomTat.dungChacTheoNguonChinh.chuyenGiaKhiThieuDuKien === 1
      && theoStt.get(11)?.maSauAnDinh === '85011029'
      && theoStt.get(5)?.nguonBangChung.includes(NGUON_BANG_CHUNG.NHAT_QUAN_OZ),
    JSON.stringify(tomTat.dungChacTheoNguonChinh),
  );

  const chuoiKq = JSON.stringify(ketQua);
  const chuoiTomTat = JSON.stringify(tomTat);
  check(
    'DN.06 Bỏ sạch PII và tóm tắt công khai chỉ có số đếm',
    !/Cong ty A|0101234567|TK-01|0900000001|donGia|triGia|soLuong/.test(chuoiKq)
      && !/Cong ty A|Hang khop chuan|Sản phẩm nhựa/.test(chuoiTomTat)
      && !chuoiKq.includes(KY_TU_CAM)
      && !chuoiTomTat.includes(KY_TU_CAM),
  );

  // 5. Rút mẫu phân tầng 50 dòng (20/15/15) chấm mù
  const dsLon = [];
  for (let i = 1; i <= 25; i += 1) dsLon.push({ stt: i, nhan: NHAN_TO_KHAI.DUNG_CHAC, nguonBangChung: ['CHUOI_KHOP_BLIND'], moTaHang: `D${i}`, maDaKhai: '39269099', namKhai: 2026 });
  for (let i = 26; i <= 45; i += 1) dsLon.push({ stt: i, nhan: NHAN_TO_KHAI.CO_THE_DUNG, nguonBangChung: ['NHAT_QUAN_OZ'], moTaHang: `C${i}`, maDaKhai: '84149988', namKhai: 2020 });
  for (let i = 46; i <= 65; i += 1) dsLon.push({ stt: i, nhan: NHAN_TO_KHAI.NGHI_SAI, nguonBangChung: ['CHUOI_LECH'], moTaHang: `N${i}`, maDaKhai: '84812090', namKhai: 2026 });
  const mauA = rutMau50PhanTang(dsLon, { seed: 3099 });
  const mauB = rutMau50PhanTang(dsLon, { seed: 3099 });
  check(
    'DN.07 Rút đủ 50 mẫu (20/15/15), tất định và chấm mù không lộ nhãn máy',
    mauA.tongMau === 50
      && mauA.thongKeMau.DUNG_CHAC === 20
      && mauA.thongKeMau.CO_THE_DUNG === 15
      && mauA.thongKeMau.NGHI_SAI === 15
      && JSON.stringify(mauA) === JSON.stringify(mauB)
      && mauA.mauChamMu.every((x) => !('nhan' in x) && !('nguonBangChung' in x)),
  );

  // 6. Chạy CLI end-to-end trong os.tmpdir()
  const vaoP = path.join(tmpDir, 'vao.jsonl');
  const raP = path.join(tmpDir, 'ra.jsonl');
  const tomTatP = path.join(tmpDir, 'tom-tat.json');
  const mau50P = path.join(tmpDir, 'mau-50.json');
  fs.writeFileSync(vaoP, dsGia.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
  const ttCli = await chayCliDanNhan(['--vao', vaoP, '--ra', raP, '--tom-tat', tomTatP, '--mau-50', mau50P, '--nam', '2026'], {
    bieuLichSu: bieuLichSuMau,
    bieuRows: [],
    taxMap: taxTest,
    precedents: precedentsGia,
    hauKiemDong: hauKiemGia,
    kiemDieuKienSoFn: kiemDkGia,
  });
  const mauDoc = JSON.parse(fs.readFileSync(mau50P, 'utf8'));
  check(
    'DN.08 CLI xuất đầy đủ ra.jsonl, tom-tat.json và mau-50.json trong os.tmpdir()',
    ttCli.tongDong === 11 && fs.existsSync(raP) && fs.existsSync(tomTatP) && mauDoc.tongMau === ttCli.mau50.tongMau,
  );

  const srcCli = fs.readFileSync(path.join(GOC, 'scripts/dan-nhan-to-khai-oz.mjs'), 'utf8');
  const srcTest = fs.readFileSync(__filename, 'utf8');
  check('DN.09 Không có ký tự phần trăm ASCII trong mã nguồn và kiểm thử', !srcCli.includes(KY_TU_CAM) && !srcTest.includes(KY_TU_CAM));

  const realDk = kiemMauThuanDieuKienSo('85011022', 'Động cơ bước điện một chiều công suất 500W', { dungCho: 'máy tự động' });
  check('DN.10 Kiểm điều kiện số thật với doiChieuDong8 bắt mâu thuẫn 500W vs <= 5W', realDk.mauThuan === true && realDk.chiTiet === 'MAU_THUAN');

  // 7. DN.11: Tín hiệu phủ định thắng tín hiệu dương của máy (chỉ chuyên gia DUNG mới ghi đè)
  const dsXungDot = [
    // khopTbTchqDuc + kqDk.mauThuan -> NGHI_SAI
    { stt: 101, namKhai: 2026, soToKhai: 'TK-X1', ten: 'Sản phẩm nhựa giả định DUC mã 3926 mau thuan so', maDaKhai: '39269099', soTb: soDuc },
    // khopTbTchqDuc + kqHk.o === 'LECH' -> NGHI_SAI
    { stt: 102, namKhai: 2026, soToKhai: 'TK-X2', ten: 'Sản phẩm nhựa giả định DUC mã 3926 lech ma', maDaKhai: '39269099', soTb: soDuc },
    // CHUOI_KHOP_BLIND + nhieuMaKhac4So -> NGHI_SAI
    { stt: 103, namKhai: 2026, soToKhai: 'TK-X3', ten: 'Hang khop chuan hai ma khac 4 so', maDaKhai: '39269099' },
    { stt: 104, namKhai: 2026, soToKhai: 'TK-X4', ten: 'Hang khop chuan hai ma khac 4 so', maDaKhai: '84812090' },
    // chuyenGiaXacNhan === 'DUNG' + kqDk.mauThuan -> vẫn DUNG_CHAC
    { stt: 105, namKhai: 2026, soToKhai: 'TK-X5', ten: 'Hang mau thuan so nhung chuyen gia duyet', maDaKhai: '85011029', chuyenGiaXacNhan: 'DUNG' },
  ];
  const { ketQua: kqXungDot } = await danNhanLoToKhaiOz(dsXungDot, {
    bieuLichSu: bieuLichSuMau,
    bieuRows: [],
    taxMap: taxTest,
    precedents: precedentsGia,
    hauKiemDong: hauKiemGia,
    kiemDieuKienSoFn: kiemDkGia,
  });
  const xdMap = new Map(kqXungDot.map((r) => [r.stt, r]));
  check(
    'DN.11 Tín hiệu phủ định chặn DUNG_CHAC của máy nhưng nhường chuyên gia DUNG',
    xdMap.get(101)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && xdMap.get(101)?.duocDungDeDay === 'HANG_DOI_CHUYEN_GIA'
      && xdMap.get(102)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && xdMap.get(103)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && xdMap.get(104)?.nhan === NHAN_TO_KHAI.NGHI_SAI
      && xdMap.get(105)?.nhan === NHAN_TO_KHAI.DUNG_CHAC
      && xdMap.get(105)?.duocDungDeDay === 'DAP_AN',
    JSON.stringify(kqXungDot.map((r) => [r.stt, r.nhan])),
  );

  // 8. DN.12: Biểu lịch sử ưu tiên mô tả gốc năm khai + docThamSoDanNhan xử lý --seed 0 / invalid
  const taxOverlap = xayBangBieuTheoNam(2020, {
    bieuLichSu: [{ hsCode: '84149988', hieuLuc: { tu: '2018-01-01', den: '2022-12-31' }, tenVi: 'Mô tả lịch sử 2020' }],
    bieuRows: [],
    taxMap: { '84149988': { hs8: '84149988', descriptionVi: 'Mô tả năm 2026' } },
  });
  const tsZero = docThamSoDanNhan(['--seed', '0', '--nam', '2020']);
  const tsInvalid = docThamSoDanNhan(['--seed', 'abc', '--nam', '0']);
  const tsEmptySeed = docThamSoDanNhan(['--seed=']);
  check(
    'DN.12 Ưu tiên mô tả biểu lịch sử và giữ đúng --seed 0 / fallback 3099',
    taxOverlap['84149988']?.descriptionVi === 'Mô tả lịch sử 2020'
      && tsZero.seed === 0
      && tsZero.namMacDinh === 2020
      && tsInvalid.seed === 3099
      && tsInvalid.namMacDinh === 2026
      && tsEmptySeed.seed === 3099,
    JSON.stringify({ desc: taxOverlap['84149988']?.descriptionVi, tsZero, tsInvalid, tsEmptySeed }),
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`test-dan-nhan-to-khai-oz: ${dat} passed, ${sai} failed`);
process.exit(sai === 0 ? 0 : 1);
