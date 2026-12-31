#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * #3229: phế liệu ngoài Danh mục 13/2023/QĐ-TTg không được nhập khẩu (Luật Bảo vệ môi trường, Điều 71 khoản 1), chất thải bị cấm nhập (Điều 6 khoản 6), phế liệu trong Danh mục nói đúng điều kiện.
 * Danh mục đọc từ bản trích Công báo ở tests/fixtures/legal/phe-lieu-trich.txt. Tất định, 0 lượt AI.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup');
const { taxData } = require('../lib/data');
const plhq = require('../lib/plhq-registry');
const { matchPheLieu, nghiaVuPheLieu, laDongPheLieu } = require('../lib/phe-lieu');

let dat = 0; let hong = 0;
const kiem = (ten, dung, them) => { if (dung) { dat += 1; console.log(`PASS ${ten}`); } else { hong += 1; console.log(`FAIL ${ten}`, them === undefined ? '' : JSON.stringify(them).slice(0, 700)); } };
const doc = (hs, them = {}) => traThueChoNguoiDoc(hs, { origin: 'CN', ...them });
const dong = (d) => d.policyLines.find(laDongPheLieu);
const MOI_MA = Object.keys(taxData);
const trich = fs.readFileSync(new URL('../tests/fixtures/legal/phe-lieu-trich.txt', import.meta.url), 'utf8');
const goc = new Map([...trich.slice(trich.indexOf('PHẾ LIỆU ĐƯỢC PHÉP NHẬP KHẨU TỪ NƯỚC NGOÀI')).split('### 43/2024')[0].matchAll(/(\d{4}) {3}(\d{2}) {3}(\d{2})/g)].map((m) => [m.slice(1).join(''), m.index]));

{
  const so = plhq.bangCua('13/2023/QĐ-TTg').dong.map((r) => r.hs).sort();
  kiem('bảng mã 13/2023/QĐ-TTg trong sổ đủ và đúng mã như Công báo', goc.size > 0 && so.join() === [...goc.keys()].sort().join(), { so, goc: [...goc.keys()] });
  const QC = { 72: '31', 39: '32', 47: '33', 70: '65' };
  const sai = so.filter((hs) => { const d = doc(hs); const l = dong(d); return !(l?.rule === 'LISTING_GIAY_PHEP' && d.warnings.requiresLicense && d.warnings.summary === l.text && d.warnings.licenseTypes.join() === 'Giấy phép môi trường (08/2022/NĐ-CP)' && l.text.includes(`QCVN ${QC[hs.slice(0, 2)] || '66'}:2024`) && /giấy phép môi trường/.test(l.text) && /ký quỹ/.test(l.text) && d.policyProcedures.map((p) => p.code).join() === 'phe-lieu'); });
  kiem('mã trong Danh mục: bắt buộc, nói giấy phép môi trường, ký quỹ, giám định theo đúng quy chuẩn của loại phế liệu, chỉ một thẻ phế liệu', sai.length === 0, sai);
  const ps = dong(doc('39152090')); const khac = dong(doc('39152090', { name: 'phế liệu nhựa SAN' }));
  kiem('39152090: chỉ được nhập PS, ABS, HIPS, EPS; tên hàng khách ghi không hạ mức', /^Chỉ được nhập PS, ABS, HIPS, EPS;/.test(ps.text) && khac?.text === ps.text, [ps, khac]);
  const thieu = ['39152090', '39159090'].filter((hs) => !/loại khác khai vào mã này không có trong Danh mục nên không được nhập từ nước ngoài/.test(dong(doc(hs)).reasonVi)); kiem('39152090, 39159090: lý do nói rõ loại nhựa khác khai vào mã này không được nhập', thieu.length === 0, thieu);
}
{
  const loi = ['39152010', '78020000', '85491111', '85499900'].filter((hs) => { const d = doc(hs); const l = dong(d); return !(l?.rule === 'LISTING_CAM_NHAP_KHAU' && /không có trong Danh mục/.test(l.text) && d.hasPolicyWarning && d.warnings.summary === l.text && d.policyProcedures.some((p) => p.code === 'cam-nhap-khau' && p.ministry === 'BNNMT')); });
  kiem('phế liệu ngoài Danh mục (nhựa xốp PS, chì, pin và ắc quy hỏng, đồ điện tử hỏng): không được nhập, tóm tắt không nói ngược, thẻ cấm ghi đúng bộ', loi.length === 0, loi);
  const giay = dong(doc('47079000')); kiem('47079000: vẫn cấm, nhưng nói ngoại lệ giấy phép cũ của Điều 3 khoản 1', /trừ khi còn giấy phép môi trường thành phần cấp trước 01\/6\/2023/.test(giay?.text), giay);
  const cam = MOI_MA.flatMap((hs) => matchPheLieu({ hs, daCoNghiaVu: true }).filter((m) => m.level === 'BLOCKING').map((m) => [hs, m.cauVi]));
  const thieu = cam.filter(([, c]) => !/^(?:Không được nhập khẩu từ nước ngoài: phế liệu|Không được nhập khẩu: Biểu xếp mã này là chất thải, cấm nhập từ nước ngoài) /.test(c)); kiem('mọi câu cấm nói rõ là nhập từ nước ngoài (phế liệu của doanh nghiệp chế xuất xét riêng, Điều 45 khoản 4 08/2022/NĐ-CP)', cam.length > 0 && thieu.length === 0, thieu);
  const thai = ['30069210', '38251000', '38252000', '38254100', '38256900', '27109100', '27109900'].filter((hs) => !/chất thải, cấm nhập từ nước ngoài dưới mọi hình thức — Điều 6 khoản 6 72\/2020\/QH14/.test(dong(doc(hs))?.text)); kiem('phế thải dược phẩm, rác thải, bùn cặn nước thải, dung môi thải, dầu thải: cấm theo Điều 6 khoản 6', thai.length === 0, thai);
  const chuGiai = JSON.parse(fs.readFileSync(new URL('../data/chu-giai-chuong.json', import.meta.url), 'utf8'))['27'].chuong; const dinhNghia = /Chú giải 3 Chương 27 định nghĩa là "([^"]+)"/.exec(dong(doc('27109900'))?.reasonVi)?.[1];
  kiem('dầu thải: lý do trích đúng nguyên văn Chú giải 3 Chương 27', Boolean(dinhNghia) && chuGiai.includes(`"dầu thải" có nghĩa là ${dinhNghia}`), dinhNghia);
  const nguoc = [['27109100', {}], ['27109100', { name: 'dầu biến thế đã qua sử dụng', cas: '1336-36-3' }], ['78020000', { name: 'phế liệu chì', cas: '67-64-1' }]].filter(([hs, them]) => { const d = doc(hs, them); return !dong(d) || d.warnings.requiresLicense || d.warnings.licenseTypes || d.nghiaVuHoaChat || d.policyLines.some((l) => /giấy phép nhập khẩu/iu.test(l.text)); });
  kiem('hàng không được nhập thì không in kèm giấy phép hoá chất, kể cả khi khách ghi số CAS', nguoc.length === 0, nguoc);
  const cas = doc('26203000', { cas: '75-21-8' }); kiem('mã mới "Có thể" mà khách ghi số CAS phải xin phép: giấy phép hoá chất vẫn còn, cạnh dòng phế liệu', cas.warnings.requiresLicense === true && cas.policyLines.some((l) => /giấy phép/iu.test(l.text) && !/phế liệu/.test(l.text)) && cas.policyLines.some((l) => /^Có thể không được nhập khẩu: nếu hàng là phế liệu/.test(l.text)), cas.policyLines.map((l) => l.text));
  const khu = ['78020000', '39152010', '40040000'].filter((hs) => !/khu phi thuế quan, khu chế xuất, doanh nghiệp chế xuất thì xét riêng/.test(doc(hs).policyLines.find((l) => /phế liệu/.test(l.text))?.reasonVi)); kiem('lý do nói rõ phế liệu của khu phi thuế quan, doanh nghiệp chế xuất xét riêng', khu.length === 0, khu);
}
{
  const coThe = ['40040000', '72045000', '71129100', '52029900', '55051000', '63101010', '25253000', '81061010', '81130000', '41152000', '26203000', '26209910', '26211000', '45019000'].filter((hs) => { const d = doc(hs); return dong(d) || !(d.reviewByName && d.policyLines.some((l) => l.level === 'NOTICE' && /^Có thể không được nhập khẩu: nếu hàng là phế liệu/.test(l.text))); });
  kiem('dòng gộp phế liệu với hàng khác, hàng chế biến lại, loại vật liệu Danh mục không nhắc, xỉ tro cặn, "Loại khác" của nhóm có lie phế liệu: chuyên viên kiểm, không cấm', coThe.length === 0, coThe);
  kiem('tro đốt rác đô thị: lý do nói cả lệnh cấm chất thải', /Điều 6 khoản 6 72\/2020\/QH14/.test(doc('26211000').policyLines[0]?.reasonVi), doc('26211000').policyLines);
  const chan = (hs) => buildTaxLookup(hs, { origin: 'CN' }).policyLines.some((l) => l.level === 'BLOCKING');
  const thua = ['87042122', '84178010', '85098020', '50050000', '47062000', '25172000', '81011000', '81110090', '25251000', '26180000', '28444400', '23040090', '23033000', '24013010', '05021000', '26219010', '27101990', '40170090', '45011000', '81061090', '53050090'].filter((hs) => matchPheLieu({ hs, daCoNghiaVu: chan(hs) }).length);
  kiem('tên chỉ nhắc tới phế liệu, dòng "Loại khác" mà phế liệu của nhóm đã có mã riêng, xỉ hạt lò cao, phế liệu phóng xạ, phụ phẩm nông sản đã có văn bản quản: không thêm dòng', thua.length === 0, thua);
  const dai = MOI_MA.flatMap((hs) => matchPheLieu({ hs }).map((m) => [hs, `${m.cauVi} — ${m.canCu}${m.level === 'BLOCKING' ? '' : ' — chuyên viên kiểm'}`.length])).filter(([, n]) => n > 200); kiem('mọi câu trong 200 ký tự', dai.length === 0, dai);
}
{
  const may = ['39152010', '39152090', '72041000', '78020000', '85491111', '40040000', '27109100', '26211000', '45019000'].filter((hs) => { const s = JSON.stringify(buildTaxLookup(hs, { origin: 'CN' })); return /72\/2020\/QH14|ký quỹ/.test(s); });
  kiem('các bước trong máy và lời nhắc AI giữ chữ cũ', may.length === 0, may);
  // Danh mục bị thay mà sổ chưa cập nhật: không được khẳng định cấm, cũng không được im.
  const that = plhq.evaluateStatusAt; plhq.evaluateStatusAt = () => ({ active: false }); const ten = require.resolve('../lib/phe-lieu'); delete require.cache[ten];
  const m = require('../lib/phe-lieu').matchPheLieu({ hs: '78020000' })[0]; const t = require('../lib/phe-lieu').matchPheLieu({ hs: '38251000' })[0]; plhq.evaluateStatusAt = that; delete require.cache[ten];
  kiem('Danh mục hết hiệu lực: phế liệu chuyển sang chuyên viên kiểm, chất thải vẫn cấm', m?.level === 'REVIEW' && /chưa đối chiếu được Danh mục hiện hành/.test(m.cauVi) && t?.level === 'BLOCKING', [m?.cauVi, t?.cauVi]);
}
{
  const T = require('../lib/hs-tree.js'); const nodeOf = T.nodeOf; const cham = [];
  for (const tu of ['phế liệu và ', '((phế thải ', ';  kể cả các ', 'chỉ áp dụng với (PS), ', 'xỉ, tro và ', ' và lie phế liệu ']) {
    T.nodeOf = (id) => ({ ...nodeOf(id), tenVi: id === '45019000' ? 'Loại khác' : tu.repeat(40000) }); const t0 = Date.now();
    matchPheLieu({ hs: '81019700' }); matchPheLieu({ hs: '45019000' }); nghiaVuPheLieu({ loaiTacDong: 'GIAY_PHEP', soHieu: '13/2023/QĐ-TTg', nhom: '2.3', dieuKien: tu.repeat(40000) });
    if (Date.now() - t0 > 2000) cham.push([tu, Date.now() - t0]);
  }
  T.nodeOf = nodeOf; kiem('tên lặp 40.000 lần: mỗi lượt dưới 2 giây', cham.length === 0, cham);
}
console.log(`\n${dat} đạt, ${hong} hỏng`);
process.exit(hong ? 1 : 0);
