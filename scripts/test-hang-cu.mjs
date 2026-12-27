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
  && ['Lốp mới hoặc đã qua sử dụng', 'Lốp đã hoặc chưa qua sử dụng'].every((ten) => !tenHangCu([ten])));

kiem('Tên lặp 40.000 lần: đọc trong 2 giây', [['đã qua sử dụng '], ['hoặc '], ['xe đạp; '], ['đã qua sử dụng; ']].every(([chu]) => {
  const t0 = Date.now(); matchHangCu({ hs: '40122010', cay: [chu.repeat(40000), 'Lốp đã qua sử dụng'], listings: [] }); return Date.now() - t0 < 2000;
}));

const vai = traThueChoNguoiDoc('63090000');
kiem('Quần áo cũ: lệnh cấm hàng cũ của 48/2026/TT-BCT lên mức chặn, giữ rule mà ERP đọc thành "cấm nhập"',
  vai.policyLevel === 'BLOCKING' && cam(vai).length === 1 && cam(vai)[0].level === 'BLOCKING' && cam(vai)[0].rule === 'LISTING_CAM_NHAP_KHAU' && /48\/2026\/TT-BCT/.test(cam(vai)[0].text) && /áp cho cả mã.*giấy phép riêng.*tài sản di chuyển/su.test(cam(vai)[0].reasonVi), cam(vai));
kiem('Khách khai hàng mới thì mã này vẫn là mã cấm', cam(traThueChoNguoiDoc('63090000', { condition: 'new' }))[0]?.level === 'BLOCKING');
const coMoi = ['61091010', '63080000', '96170020'].map((hs) => [hs, cam(traThueChoNguoiDoc(hs))]);
kiem('Mã có cả hàng mới (áo phông, bộ vải, bộ phận phích nước): lệnh cấm chỉ hàng cũ vẫn là Lưu ý', coMoi.every(([, ds]) => ds.length === 1 && ds[0].level === 'NOTICE' && !ds[0].reviewByName), coMoi);

for (const hs of ['40122040', '40122050']) {
  const ds = cam(traThueChoNguoiDoc(hs));
  kiem(`${hs}: lốp cũ của mô tô, xe đạp là phụ tùng cũ của xe cấm nhập, chặn theo nguyên tắc 5 của 48/2026/TT-BCT`, ds.length === 1 && ds[0].level === 'BLOCKING' && ds[0].rule === 'LISTING_CAM_NHAP_KHAU' && /48\/2026\/TT-BCT, Phụ lục I, nguyên tắc 5/.test(ds[0].text), ds);
}
const chuaRo = caMa.filter((hs) => !['63090000', '40122040', '40122050'].includes(hs)).map((hs) => [hs, traThueChoNguoiDoc(hs)]);
kiem('Lốp cũ khác, bao đay cũ: chưa bộ nào ghi mã nên nói "Có thể", chuyên viên kiểm, không nói chắc là cấm và không để xanh',
  chuaRo.length === 12 && chuaRo.every(([, r]) => r.reviewByName && r.hasActionablePolicy && r.policyLevel === 'NOTICE' && cam(r).length === 1 && /^Có thể: cấm nhập khẩu/.test(cam(r)[0].text) && cam(r)[0].text.length < 200),
  chuaRo.map(([hs, r]) => [hs, r.policyLevel, cam(r)]));
kiem('Các bước trong máy và lời nhắc AI giữ nguyên: không thêm dòng, không đổi mức',
  caMa.every((hs) => cam(buildTaxLookup(hs)).every((l) => l.level === 'NOTICE' && l.rule === 'LISTING_CAM_NHAP_KHAU')) && !cam(buildTaxLookup('40122040')).length);

// Bộ ra danh mục ghi lốp cũ thì máy tự theo: ghi đúng mã thì chặn, ghi theo nhóm 4 số thì chuyên viên xem; câu đọc từ tên nhường chỗ.
const bang = (level, code) => [{ soHieu: '999/2099/TT-BXD', loaiTacDong: 'CAM_NHAP_KHAU', active: true, moTa: 'Lốp hơi', dieuKien: 'Chỉ áp dụng đối với hàng đã qua sử dụng', hs: code, match: { level, code } }];
const theoBang = (level, code) => classifyPolicy('', null, bang(level, code), [], { hs: '40122010', choNguoiDoc: true });
const [dungMa, theoNhom] = [theoBang('HS8', '40122010'), theoBang('HS4', '4012')];
kiem('Bảng mới ghi đúng mã lốp cũ: chặn', dungMa.policyLevel === 'BLOCKING', dungMa);
kiem('Bảng mới ghi theo nhóm 40.12: "Có thể", chuyên viên kiểm, không về xanh', theoNhom.policyLevel === 'NOTICE' && theoNhom.reviewByName && /^Có thể: /.test(theoNhom.policyLines[0].text), theoNhom);
kiem('Bảng đã cấm thì không in thêm câu đọc từ tên', matchHangCu({ hs: '40122010', cay: cay('40122010'), listings: bang('HS8', '40122010') }).length === 0 && matchHangCu({ hs: '40122010', cay: cay('40122010'), listings: [] }).length === 1);

const { HANG_CU } = require('../lib/legal-basis.js'); const soHieu = HANG_CU.phuTungXe.soHieu;
HANG_CU.phuTungXe.soHieu = '13/2015/TT-BGTVT'; // sổ không ghi văn bản này còn hiệu lực
kiem('48/2026/TT-BCT hết hiệu lực thì lốp mô tô cũ thôi nói chắc, về "Có thể"', matchHangCu({ hs: '40122040', cay: cay('40122040'), listings: [] })[0].level === 'REVIEW');
HANG_CU.phuTungXe.soHieu = soHieu;

const soat = ['hang-cu-trich.txt', 'tt85-2026-cong-bao-409.txt'].map((t) => spawnSync(process.execPath, ['scripts/check-legal-basis.mjs', '--van-ban=48/2026/TT-BCT', `--text=${path.join('tests', 'fixtures', 'legal', t)}`], { cwd: ROOT }).status);
kiem('Căn cứ hàng cũ khớp nguyên văn bản gốc, không khớp văn bản khác', soat.join() === '0,1', soat);

xong();
