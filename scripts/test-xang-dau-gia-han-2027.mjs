#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * 54/2026/NQ-CP kéo dài thuế nhập khẩu ưu đãi và thuế bảo vệ môi trường xăng dầu tới hết 31/03/2027. Ba mốc: 31/12/2026, 01/01/2027 và 01/04/2027.
 * Mốc và số hiệu ghi cứng ở đây theo bản gốc, không đọc lại từ tệp dữ liệu đang kiểm.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let pass = 0; let fail = 0;
const check = (ten, dat, chiTiet) => { if (dat) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten}`, chiTiet === undefined ? '' : JSON.stringify(chiTiet).slice(0, 600)); } };

const { mfnTemporaryOf, loadData } = require('../lib/thue-tam-thoi.js');
const { bvmtDetailOf, loadBvmtData } = require('../lib/thue-bvmt.js');
const { mapTaxRecord } = require('../lib/tax-mapper.js');
const { taxData } = require('../lib/data.js');

const ngaySau = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
const vn = (d) => d.split('-').reverse().join('/');
const trua = (d) => new Date(`${d}T05:00:00Z`); // 12 giờ trưa Việt Nam
const nhom = loadData().nhom.xangDau2026; const moi = nhom.khoang.find((k) => k.id === 'GIA_HAN_2027');
const from = '2027-01-01'; const to = '2027-03-31'; const so = '54/2026/NQ-CP'; const het = '2027-04-01'; const giaoThua = new Date('2026-12-31T17:00:00Z');
check('khoảng mới nối liền khoảng của 43/2026/NQ-CP, không hở ngày nào', moi?.from === from && moi.to === to && moi.canCu[0].soHieu === so && from === ngaySau(nhom.khoang.find((k) => k.id === 'NQ43').to) && nhom.khoang.at(-1) === moi, moi);

// Thuế nhập khẩu ưu đãi tạm thời: mọi mã của khoảng mới.
const maNk = moi.dongHang.flatMap((k) => nhom.dongHang[k].ma); const nk = (hs, now) => mfnTemporaryOf(hs, { baseRate: '10', now }) || {};
const saiNk = maNk.filter((hs) => {
  const cu = nk(hs, trua('2026-12-31')).mfnTemporary; const dau = nk(hs, trua(from)).mfnTemporary; const cuoi = nk(hs, trua(to)).mfnTemporary; const sau = nk(hs, trua(het));
  return !(cu?.rate === '0' && cu.periodId === 'NQ43' && cu.validUntil === to && dau?.rate === '0' && dau.periodId === 'GIA_HAN_2027' && dau.legalBasis.includes(so) && dau.verified === true
    && nk(hs, giaoThua).mfnTemporary?.rate === '0' && cuoi?.daysLeft === 0 && !sau.mfnTemporary && sau.mfnTemporaryNote?.status === 'HET_HAN' && sau.mfnTemporaryNote.lastPeriodTo === to);
});
check(`thuế nhập khẩu ${maNk.length} mã: 31/12/2026 còn 0, ${vn(from)} vẫn 0 theo ${so}, ${vn(het)} về mức nền`, maNk.length === 18 && !saiNk.length, saiNk);

// Thuế bảo vệ môi trường: năm nhóm xăng dầu kéo dài; dầu nhờn, mỡ nhờn không thuộc diện kéo dài.
const bv = (hs, now) => bvmtDetailOf(taxData[hs], { now }); const saiBv = []; let soMa = 0; let keoDai = 0;
for (const g of Object.values(loadBvmtData().groups)) {
  if (!g.periods) continue;
  const k = g.periods.find((p) => p.id === 'GIA_HAN_2027');
  for (const hs of g.ma) {
    soMa += 1; keoDai += k ? 1 : 0; const cu = bv(hs, trua('2026-12-31')); const dau = bv(hs, trua(from)); const cuoi = bv(hs, trua(to)); const sau = bv(hs, trua(het));
    const nen = (d) => d.status === 'AP_DUNG_MUC_NEN' && d.rateValue === g.baseRateValue && d.legalBasis.includes('579/2018/UBTVQH14');
    const dat = cu.validUntil === '2026-12-31' && nen(sau) && (k
      ? k.from === from && k.to === to && dau.rateValue === k.rateValue && dau.rateValue === 0 && dau.validUntil === to && dau.legalBasis[0] === so && dau.noteVi.includes(so) && dau.noteVi.includes(vn(to)) && cu.noteVi === dau.noteVi && !dau.noteVi.includes('nếu chưa có văn bản')
        && dau.legalBasisTextVi.endsWith(`(${k.rateDisplay} đến hết ${vn(to)})`) && cuoi.rateValue === k.rateValue && bv(hs, giaoThua).rateValue === k.rateValue && sau.expiredTemporaryTo === to
        && sau.noteVi.includes(`từ ${vn(het)} trở đi`) && !sau.noteVi.includes('từ 01/01/2027 trở đi')
      : nen(dau) && dau.noteVi.includes('từ 01/01/2027 trở đi'));
    if (!dat) saiBv.push([hs, dau, sau.noteVi]);
  }
}
check(`thuế bảo vệ môi trường ${soMa} mã: ${vn(from)} theo ${so}, ${vn(het)} về mức nền; dầu nhờn, mỡ nhờn về mức nền từ 01/01/2027`, soMa === 25 && keoDai === 20 && !saiBv.length, saiBv.slice(0, 2));

const cua = (now) => mapTaxRecord(taxData['27101221'], { now });
check('tra thuế 27101221: 01/01/2027 thuế nhập khẩu 0, thuế bảo vệ môi trường theo khoảng mới, thuế GTGT về 10', cua(trua(from)).mfnTemporary?.rate === '0' && cua(trua(from)).bvmtDetail?.validUntil === to && cua(trua(from)).taxVat === '10' && !cua(trua(het)).mfnTemporary, cua(trua(from)));
const han = JSON.parse(fs.readFileSync(new URL('../data/data-freshness.json', import.meta.url), 'utf8')).sources.mfnTemporaryFuel;
check('data-freshness.json: hạn và căn cứ khớp', han.validUntil === to && han.legalBasis === so, han);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
