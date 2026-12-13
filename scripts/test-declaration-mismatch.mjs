#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * /api/describe validator:
 *   · mã "Loại khác" không được báo MISMATCH_HS cho mô tả đúng (trước đây mọi
 *     mô tả của mã residual đều bị báo lệch vì tên dòng chỉ là "Loại khác")
 *   · mô tả sai hẳn nhóm vẫn bị bắt, kể cả ở mã residual
 *   · chương chưa có checklist không được chấm EXCELLENT
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { validateDeclaration } = require('../lib/declaration-validator');
const { taxData } = require('../lib/data');

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d))); };
const mismatch = (d, hs) => validateDeclaration(d, hs, { tariffNameVi: taxData[hs].vn }).warnings.some((w) => w.code === 'MISMATCH_HS');

const pump = { tenHang: 'Máy bơm nước ly tâm trục ngang', xuatXu: 'China' };
const para = { tenHang: 'Viên nén Paracetamol 500mg', xuatXu: 'China' };
check('bơm ly tâm → 84137019 (Loại khác): không báo lệch', !mismatch(pump, '84137019'));
check('paracetamol → 02013000: báo lệch', mismatch(para, '02013000'));
const res0206 = Object.values(taxData).find((r) => r.hs.startsWith('0206') && /Loại khác/.test(r.vn));
check('paracetamol → mã Loại khác nhóm thịt: vẫn báo lệch', mismatch(para, res0206.hs));

// 66 chương chưa có checklist trường đặc thù (VD 18 — ca cao).
const cocoa = '18010010';
const full = {
  tenHang: `Hạt ca cao ${taxData[cocoa].vn.replace(/^[-\s]+/, '')}`, xuatXu: 'China', donViTinh: 'kg', tinhTrang: 'Mới 100%',
  nhanHieu: 'ABC', model: 'X1', congDung: 'nguyên liệu chế biến', thanhPhanCauTao: 'hạt ca cao', thongSoKyThuat: ['độ ẩm 7%'],
};
const r = validateDeclaration(full, cocoa, { tariffNameVi: taxData[cocoa].vn });
check('chương chưa có checklist → có cảnh báo NO_CHAPTER_CHECKLIST', r.warnings.some((w) => w.code === 'NO_CHAPTER_CHECKLIST'), r.warnings.map((w) => w.code));
check('chương chưa có checklist → không EXCELLENT (≤85)', r.score <= 85 && r.level !== 'EXCELLENT', { score: r.score, level: r.level });

// #2957 Mục 6: đồng nghĩa phụ kiện ghép nối ống (chạc chia / tê / cút / kép / rắc co / lơ thu → khớp nối) với nhóm 7307
const { moRongDongNghia } = require('../lib/truong-dac-thu');
const chacChia = {
  tenHang: 'Chạc chia 3 khí nén ren 1/4',
  thanhPhanCauTao: 'sắt',
  congDung: 'chia nhánh khí nén',
  xuatXu: 'China',
};
check('#2957 chạc chia 3 khí nén ren 1/4 → 73079910: không báo giả MISMATCH_HS', !mismatch(chacChia, '73079910'));
check('#2957 chạc chia 3 gang dẻo → 73079910: không báo giả MISMATCH_HS',
  !mismatch({ tenHang: 'Chạc chia 3 khí nén bằng gang dẻo ren 1/4', xuatXu: 'China' }, '73079910'));
for (const ten of ['Tê ren đều 1/4', 'Cút góc 90 độ ren 1/4', 'Kép ren 1/4', 'Kép nối ống 1/4', 'Rắc co ren 1/2 inch', 'Lơ thu ren 1/2 xuống 1/4']) {
  check(`#2957 "${ten}" → 73079910: không báo giả MISMATCH_HS`, !mismatch({ tenHang: ten, xuatXu: 'China' }, '73079910'));
}
for (const hsOng of ['73079910', '73071900', '39174000', '40091100', '74121000', '75072000', '76090000']) {
  check(`#2957 chạc chia 3 → ${hsOng} (nhóm phụ kiện ống): không báo giả MISMATCH_HS`, !mismatch(chacChia, hsOng));
}
check('#2957 "Kép nối dây điện 2 chiều" KHÔNG bị gắn nhầm đồng nghĩa khớp nối ống',
  !moRongDongNghia('kép nối dây điện 2 chiều').includes('khớp nối'));
const chacChiaSat = { tenHang: 'Chạc chia 3 khí nén sắt ren 1/4', xuatXu: 'China' };
for (const [hsSai, nhan] of [
  ['02013000', 'thịt bò'],
  ['03055400', 'cá khô'],
  ['02061000', 'phụ phẩm thịt'],
  ['02071100', 'thịt gia cầm'],
  ['42031000', 'quần áo da'],
  ['61021000', 'áo khoác dệt kim'],
  ['62022010', 'áo khoác phụ nữ'],
  ['64021200', 'giày ống'],
  ['95030010', 'đồ chơi'],
  ['96081010', 'bút bi'],
]) {
  check(`#2957 ca ngược: chạc chia 3 → ${hsSai} (${nhan}): vẫn báo MISMATCH_HS`, mismatch(chacChiaSat, hsSai));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
