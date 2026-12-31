#!/usr/bin/env node
/**
 * scripts/test-hang-cu.mjs — #3229: mã mà tên trong Biểu nói cả mã là hàng đã qua sử dụng (quần áo cũ, lốp cũ, bao đay cũ) ở cửa cho người đọc không được để xanh.
 */
import './test-isolate-data.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { kiem, xong } = boKiem('test-hang-cu');
const { taxData } = require('../lib/data.js');
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup.js');
const { thongTinCayBieu, classifyPolicy } = require('../lib/policy-levels.js');
const { tenHangCu, matchHangCu } = require('../lib/hang-cu.js');

const cay = (hs) => thongTinCayBieu(hs).treeVi.split(' | ');
const caMa = Object.keys(taxData).filter((hs) => /^\d{8}$/.test(hs) && tenHangCu(cay(hs)));
const cam = (r) => (r.policyLines || []).filter((l) => /CAM_NHAP_KHAU$/.test(l.rule));

kiem('Quét cả Biểu: chỉ lốp hơi cũ, bao đay cũ, quần áo cũ là mã gồm toàn hàng đã qua sử dụng',
  [...new Set(caMa.map((hs) => hs.slice(0, 6)))].sort().join() === '401220,630510,630900' && caMa.length === 15, caMa);
kiem('Tên còn loại hàng khác (vải vụn cũ hoặc mới, lốp đặc, lốp đắp lại, lốp chưa qua sử dụng, bao đay mới) thì không tính',
  ['63101010', '63109090', '40129014', '40121100', '40111000', '63051011', '85491111'].every((hs) => taxData[hs] && !tenHangCu(cay(hs)))
  && ['Lốp mới hoặc đã qua sử dụng', 'Lốp đã hoặc chưa qua sử dụng', 'Lốp đã qua sử dụng, hoặc mới', 'Lốp đã qua sử dụng hoặc đắp lại', 'Lốp đã qua sử dụng và chưa qua sử dụng', 'Lốp mới và đã qua sử dụng', 'Lốp, trừ loại đã qua sử dụng', 'Lốp đã qua sử dụng; lốp đặc'].every((ten) => !tenHangCu([ten])));

kiem('Tên lặp 40.000 lần: đọc trong 2 giây', [['đã qua sử dụng '], ['hoặc '], ['xe đạp; '], ['đã qua sử dụng; ']].every(([chu]) => {
  const t0 = Date.now(); matchHangCu({ hs: '40122010', cay: [chu.repeat(40000), 'Lốp đã qua sử dụng'], listings: [] }); return Date.now() - t0 < 2000;
}));

const vai = traThueChoNguoiDoc('63090000');
kiem('Quần áo cũ: lệnh cấm hàng cũ của 48/2026/TT-BCT lên mức chặn, giữ rule mà ERP đọc thành "cấm nhập"',
  vai.policyLevel === 'BLOCKING' && cam(vai).length === 1 && cam(vai)[0].level === 'BLOCKING' && cam(vai)[0].rule === 'LISTING_CAM_NHAP_KHAU' && /48\/2026\/TT-BCT/.test(cam(vai)[0].text) && /áp cho cả mã.*giấy phép riêng.*tài sản di chuyển/su.test(cam(vai)[0].reasonVi), cam(vai));
kiem('Khách khai hàng mới thì mã này vẫn là mã cấm', cam(traThueChoNguoiDoc('63090000', { condition: 'new' }))[0]?.level === 'BLOCKING');
const coMoi = ['61091010', '63080000', '96170020'].map((hs) => [hs, cam(traThueChoNguoiDoc(hs))]);
kiem('Mã có cả hàng mới (áo phông, bộ vải, bộ phận phích nước): lệnh cấm chỉ hàng cũ vẫn là Lưu ý', coMoi.every(([, ds]) => ds.length === 1 && ds[0].level === 'NOTICE' && !ds[0].reviewByName), coMoi);

const chuaRo = caMa.filter((hs) => hs !== '63090000').map((hs) => [hs, traThueChoNguoiDoc(hs), matchHangCu({ hs, cay: cay(hs), listings: [] })[0]]);
kiem('Lốp cũ, bao đay cũ: không danh mục cấm nào ghi mã nên nói "Có thể", chuyên viên kiểm; không nói chắc là cấm, không để xanh',
  chuaRo.length === 14 && chuaRo.every(([, r]) => r.reviewByName && r.hasActionablePolicy && r.policyLevel === 'NOTICE' && cam(r).length === 1 && /^Có thể: cấm nhập khẩu/.test(cam(r)[0].text) && cam(r)[0].text.length < 200),
  chuaRo.map(([hs, r]) => [hs, r.policyLevel, cam(r)]));
const nhom = (dau, tru = []) => chuaRo.filter(([hs]) => hs.startsWith(dau) && !tru.includes(hs)); const chu = ([, r]) => `${cam(r)[0].text} ${cam(r)[0].reasonVi}`;
const xeMay = nhom('4012').filter(([hs]) => ['40122040', '40122050'].includes(hs)); const oTo = nhom('4012', ['40122040', '40122050']); const bao = nhom('6305');
kiem('Lốp mô tô, xe đạp: nguyên tắc 5 của 48/2026/TT-BCT, câu có "trừ xe đạp đua" và trích đúng chỗ trừ', xeMay.length === 2 && xeMay.every((x) => /nếu coi lốp là phụ tùng.*\(trừ xe đạp đua\) — 48\/2026\/TT-BCT, Phụ lục I, nguyên tắc 5/.test(cam(x[1])[0].text) && /8712\.00\.10/.test(chu(x)) && x[2].coQuan === 'BCT'), xeMay.map(chu));
kiem('Lốp khác: số 16 của 292/2026/NĐ-CP thuộc Bộ Xây dựng, không nhắc hàng tiêu dùng', oTo.length === 10 && oTo.every((x) => /Bộ Xây dựng.*số 16 —/.test(cam(x[1])[0].text) && x[2].coQuan === 'BXD' && !/hàng tiêu dùng|Bộ Công Thương/i.test(chu(x))), oTo.map(chu));
kiem('Bao đay cũ: số 6 của 292/2026/NĐ-CP thuộc Bộ Công Thương, không nhắc phụ tùng, ô tô', bao.length === 2 && bao.every((x) => /Bộ Công Thương.*số 6 —/.test(cam(x[1])[0].text) && x[2].coQuan === 'BCT' && !/phụ tùng|ô tô|lốp/i.test(chu(x))), bao.map(chu));
kiem('Các bước trong máy và lời nhắc AI giữ nguyên: không thêm dòng, không đổi mức',
  caMa.every((hs) => cam(buildTaxLookup(hs)).every((l) => l.level === 'NOTICE' && l.rule === 'LISTING_CAM_NHAP_KHAU')) && !cam(buildTaxLookup('40122040')).length);

// Bộ ra danh mục ghi lốp cũ thì máy tự theo: ghi đúng mã thì chặn, ghi theo nhóm 4 số thì chuyên viên xem; câu đọc từ tên nhường chỗ.
const bang = (level, code) => [{ soHieu: '999/2099/TT-BXD', loaiTacDong: 'CAM_NHAP_KHAU', active: true, moTa: 'Lốp hơi', dieuKien: 'Chỉ áp dụng đối với hàng đã qua sử dụng', hs: code, match: { level, code } }];
const theoBang = (level, code) => classifyPolicy('', null, bang(level, code), [], { hs: '40122010', choNguoiDoc: true });
const [dungMa, theoNhom] = [theoBang('HS8', '40122010'), theoBang('HS4', '4012')];
kiem('Bảng mới ghi đúng mã lốp cũ: chặn', dungMa.policyLevel === 'BLOCKING', dungMa);
kiem('Bảng mới ghi theo nhóm 40.12: "Có thể", chuyên viên kiểm, không về xanh', theoNhom.policyLevel === 'NOTICE' && theoNhom.reviewByName && /^Có thể: /.test(theoNhom.policyLines[0].text), theoNhom);
kiem('Bảng đã cấm thì không in thêm câu đọc từ tên', matchHangCu({ hs: '40122010', cay: cay('40122010'), listings: bang('HS8', '40122010') }).length === 0 && matchHangCu({ hs: '40122010', cay: cay('40122010'), listings: [] }).length === 1);

const soat = ['hang-cu-trich.txt', 'tt85-2026-cong-bao-409.txt'].map((t) => spawnSync(process.execPath, ['scripts/check-legal-basis.mjs', '--van-ban=48/2026/TT-BCT', `--text=${path.join('tests', 'fixtures', 'legal', t)}`], { cwd: ROOT }).status);
kiem('Căn cứ hàng cũ khớp nguyên văn bản gốc, không khớp văn bản khác', soat.join() === '0,1', soat);

xong();
