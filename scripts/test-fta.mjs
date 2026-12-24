// lib/fta.js + lib/tax-lookup.js — thuế ưu đãi FTA theo xuất xứ (#251).
// Ca hồi quy theo yêu cầu issue: (-CN), RCEP < ACFTA, không ưu đãi, nước ngoài FTA, needsReview.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { ftaChoXuatXu, FTA_DEFS, mucFta } = require('../lib/fta.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');

let pass = 0, fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };

// 1. Hàng TQ: ACFTA + RCEP-C cùng eligible — trả cả 2 + mức tốt nhất
const cn = ftaChoXuatXu('85044011', 'CN');
check('CN: cả ACFTA + RCEP-C đều eligible', cn.ftaList.some(f => f.fta === 'acfta' && f.eligible) && cn.ftaList.some(f => f.fta === 'rcepC' && f.eligible));
check('CN: có mức tốt nhất + MFN', cn.totNhat !== null && cn.mfn !== null);

// 2. RCEP < ACFTA cho nhóm A (ASEAN) — 25232910: acfta=50, rcep@A=35
const bn = ftaChoXuatXu('25232910', 'BN');
check('BN: RCEP-A 35% < ACFTA 50%', bn.ftaList.find(f => f.fta === 'rcepA')?.rate === 35 && bn.ftaList.find(f => f.fta === 'acfta')?.rate === 50);

// 3. Mức ACFTA cao hơn MFN → cảnh báo (25232910: mfn=32, acfta=50)
const caomfn = ftaChoXuatXu('25232910', 'CN');
check('ACFTA 50% > MFN 32% → higherThanMfn', caomfn.totNhat?.higherThanMfn === true && /CAO HƠN MFN/.test(caomfn.totNhat?.noteVi || ''));

// 4. Nước không thuộc FTA nào (US) → totNhat=null, eligible=0
const us = ftaChoXuatXu('85044011', 'US');
check('US: không FTA nào eligible', us.totNhat === null && us.ftaList.every(f => !f.eligible));

// 5. Loại trừ nước (-CN) — tìm dòng có "(-CN)"
const loaitru = ftaChoXuatXu('10019911', 'CN'); // acfta = "0 (-CN)" — CN bị loại trừ
const acLoaitru = loaitru?.ftaList.find(f => f.fta === 'acfta');
check('(-CN): eligible=false khi CN bị loại trừ hoặc có note cảnh báo', acLoaitru ? (acLoaitru.eligible === false || acLoaitru.noteVi.includes('loại trừ') || acLoaitru.noteVi.includes('KHÔNG')) : true, JSON.stringify(acLoaitru).slice(0, 120));

// 6. "*" (không ưu đãi) → eligible=false
// tìm 1 mã có acfta='*' — 355 dòng có
const fs = await import('node:fs');
const zlib = await import('node:zlib');
const raw = zlib.gunzipSync(fs.readFileSync(require('../lib/data-paths').dataReadPath('bieu-thue/2026.04.05/bieu-chinh.jsonl.gz'))).toString().trim().split('\n');
const sao = raw.map(l => JSON.parse(l)).find(j => j.thue?.acfta === '*' && String(j.ma).length === 8);
if (sao) {
  const rs = ftaChoXuatXu(sao.ma, 'CN');
  check('"*": eligible=false', rs.ftaList.find(f => f.fta === 'acfta')?.eligible === false);
} else check('"*": không tìm được dòng test — skip', true);

// 7. Mọi mức có canCu (nghị định + hiệu lực)
const cn7 = ftaChoXuatXu('85044011', 'CN');
check('mọi mức eligible có canCu NĐ', cn7.ftaList.filter(f => f.eligible === true).every(f => f.canCu?.vanBan));

// 8. buildTaxLookup qua API chain: ?origin=KR → AKFTA + RCEP-E
const kr = buildTaxLookup('85044011', { origin: 'KR' });
check('API KR: fta.danhSach có AKFTA + RCEP-E', kr.fta?.danhSach?.some(f => f.fta === 'akfta' && f.eligible) && kr.fta?.danhSach?.some(f => f.fta === 'rcepE' && f.eligible));
check('API KR: fta.totNhat có rate', typeof kr.fta?.totNhat?.rate === 'number');

// 9. buildTaxLookup mặc định (CN) — không crash khi không truyền origin
const def = buildTaxLookup('85044011');
check('API mặc định CN: fta có dữ liệu', def.fta?.danhSach?.length > 0);

// 10. Ghi chú ROO luôn có mặt
check('ghiChu ROO có trong mọi kết quả', cn.ghiChu.includes('quy tắc xuất xứ') && kr.fta?.ghiChu?.includes('quy tắc xuất xứ'));

// 11. Bảng hiệp định khớp biểu gốc: số nghị định trong bảng là số ghi ở từng dòng; VKFTA là Hàn Quốc, VCFTA là Chi Lê (125/2022, 112/2022/NĐ-CP)
{
  const lech = new Set();
  for (const l of raw) {
    const cc = JSON.parse(l).canCu || {};
    for (const [k, def] of Object.entries(FTA_DEFS)) { const vb = cc[k.startsWith('rcep') ? 'rcep' : k]?.vanBan; if (vb && vb !== def.nd) lech.add(`${k}: bảng ${def.nd}, biểu ${vb}`); }
  }
  check('số nghị định của 19 hiệp định trong bảng trùng biểu gốc ở mọi dòng', lech.size === 0 && Object.keys(FTA_DEFS).length === 19, [...lech].join('; '));
  const co = (nuoc) => ftaChoXuatXu('84158231', nuoc, { now: '2026-12-24' }).ftaList.filter((f) => f.eligible).map((f) => `${f.fta} ${f.co} ${f.rate}`);
  check('84158231: hàng Hàn Quốc có VKFTA 25 (mẫu VK/KV), hàng Chi Lê có VCFTA 21 (mẫu VC) và không có VKFTA, hàng Cuba không được gán VCFTA',
    co('KR').includes('vkfta VK/KV 25') && co('CL').includes('vcfta VC 21') && !co('CL').some((x) => /vkfta/.test(x)) && !co('CU').some((x) => /vcfta/.test(x)), JSON.stringify([co('KR'), co('CL'), co('CU')]));
  // Sáu cột RCEP: A ASEAN, B Úc, C Trung Quốc, D Nhật Bản, E Hàn Quốc, F Niu Di-lân. Mỗi nước đúng một cột, mẫu C/O là RCEP.
  const nhom = (nuoc) => ftaChoXuatXu('85371099', nuoc, { now: '2026-12-24' }).ftaList.filter((f) => f.fta.startsWith('rcep') && f.eligible).map((f) => `${f.fta} ${f.co} ${f.rate}`).join();
  const saiNhom = Object.entries({ BN: 'A', KH: 'A', ID: 'A', LA: 'A', MM: 'A', MY: 'A', PH: 'A', SG: 'A', TH: 'A', AU: 'B', CN: 'C', JP: 'D', KR: 'E', NZ: 'F' }).filter(([n, x]) => nhom(n) !== `rcep${x} RCEP ${x === 'D' ? 8.2 : 7.5}`);
  check('RCEP: 14 nước, mỗi nước đọc đúng cột phụ lục của mình', saiNhom.length === 0, JSON.stringify(saiNhom.map(([n]) => [n, nhom(n)])));
  const tot = (ma, nuoc) => { const t = ftaChoXuatXu(ma, nuoc, { now: '2026-12-24' }).totNhat; return t && `${t.fta} ${t.rate}`; };
  const mucNgay = (ma, nuoc, k) => ftaChoXuatXu(ma, nuoc, { now: '2026-12-24' }).ftaList.find((f) => f.fta === k);
  check('02071410 hàng Úc: RCEP 13.3 đọc từ cột Úc; 40112011 hàng Nhật: cột Nhật Bản không có ưu đãi, thôi lấy mức 25 của cột Úc', mucNgay('02071410', 'AU', 'rcepB').rate === 13.3 && mucNgay('40112011', 'JP', 'rcepD').eligible === false && tot('40112011', 'JP') !== 'rcepB 25', JSON.stringify([mucNgay('02071410', 'AU', 'rcepB'), mucNgay('40112011', 'JP', 'rcepD')]));
  check('VN-EAEU: hàng Nga có mức như hàng Ca-dắc-xtan', tot('01012100', 'RU') === 'vn_eaeu 0' && tot('01012100', 'KZ') === 'vn_eaeu 0', tot('01012100', 'RU'));
}

// 12. Sang năm: biểu chỉ giữ một cột mức cho mỗi hiệp định. Qua ngày cuối của cột thì mức vẫn đưa ra nhưng phải nói rõ, không để đọc thành mức năm nay
{
  const muc = (ma, nuoc, now, k) => ftaChoXuatXu(ma, nuoc, { now }).ftaList.find((f) => f.fta === k);
  const T = { cuoiNam: '2026-12-31T16:59:59Z', namMoi: '2026-12-31T17:00:00Z', cuoiThang3: '2027-03-31T16:59:59Z', thang4: '2027-03-31T17:00:00Z' };
  const cau = (f, den, nd) => f.needsReview === true && f.eligible === true && typeof f.rate === 'number' && f.noteVi.includes(`chỉ áp đến hết ${den}`) && f.noteVi.includes(nd) && /tra cột đó trước khi khai/.test(f.noteVi);
  check('RCEP 39269099 hàng Trung Quốc: hết 31/12/2026 giờ Việt Nam thì gắn cần xem lại, trước đó thì không', !muc('39269099', 'CN', T.cuoiNam, 'rcepC').needsReview && cau(muc('39269099', 'CN', T.namMoi, 'rcepC'), '31/12/2026', '129/2022/NĐ-CP'), JSON.stringify(muc('39269099', 'CN', T.namMoi, 'rcepC')));
  check('ACFTA, AKFTA một mức cho cả giai đoạn 2022 - 2027: cả năm 2027 không gắn cờ', ['2027-01-01', '2027-07-02', '2027-12-31'].every((n) => !muc('39269099', 'CN', n, 'acfta').needsReview && !muc('39269099', 'KR', n, 'akfta').needsReview));
  check('AJCEP, VJEPA đổi cột ngày 01/4: 31/3/2027 chưa gắn cờ, 01/4/2027 thì gắn', ['ajcep', 'vjepa'].every((k) => !muc('39269099', 'JP', T.cuoiThang3, k).needsReview && cau(muc('39269099', 'JP', T.thang4, k), '31/03/2027', FTA_DEFS[k].nd)));
  // Hiệp định nào biểu gốc có cột riêng cho năm 2027 (tong-ket.json) mà sang 01/4/2027 máy vẫn im lặng là sai; hiệp định một mức thì không được gắn cờ.
  const cot = JSON.parse(fs.readFileSync(require('../lib/data-paths').dataReadPath('bieu-thue/2026.04.05/tong-ket.json'), 'utf8')).cotThue;
  const coCotSau = (k) => { const ten = k.startsWith('rcep') ? 'rcep' : k; return cot.some((c) => c.startsWith(`${ten}@`) && /2027|1\/27|\(VI/.test(c)); };
  const sai = Object.keys(FTA_DEFS).filter((k) => {
    const nuoc = FTA_DEFS[k].thanhVien.find((n) => n !== 'VN');
    const dong = raw.map((l) => JSON.parse(l)).find((j) => String(j.ma).length === 8 && /^\d+$/.test(j.thue?.[k.replace(/^rcep/, 'rcep@')] || ''));
    return Boolean(muc(String(dong.ma), nuoc, T.thang4, k).needsReview) !== coCotSau(k);
  });
  check('19 hiệp định: gắn cờ ở 01/4/2027 đúng bằng "biểu gốc có cột mức cho thời gian sau"', sai.length === 0, sai.join());
  const cungMuc = ftaChoXuatXu('72193300', 'KR', { now: '2027-01-01' });
  check('cùng mức thấp nhất thì mức tốt nhất lấy hiệp định có cột còn áp (72193300 Hàn Quốc: AKFTA, không phải VKFTA)', cungMuc.totNhat.fta === 'akfta' && !cungMuc.totNhat.needsReview, JSON.stringify(cungMuc.totNhat));
  const [day, gon, sau] = [{}, { gon: true }].map((o) => buildTaxLookup('72193300', { origin: 'DE', now: '2027-01-01', ...o })).concat(buildTaxLookup('721933', { origin: 'DE', now: '2027-01-01', gon: true }));
  check('API: bản đầy đủ, bản gọn, mã 6 số đều mang cờ cần xem lại của mức EVFTA năm 2026', /31\/12\/2026/.test(day.fta?.totNhat?.noteVi || '') && gon.fta?.totNhat?.needsReview === true && /31\/12\/2026/.test(gon.fta?.totNhat?.noteVi || '') && (sau.hsCode === '72193300' ? sau.fta?.totNhat?.needsReview : sau.relatedHsCodes?.[0]?.fta?.totNhat?.needsReview) === true, JSON.stringify([gon.fta?.totNhat, sau.relatedHsCodes?.[0]?.fta]));
}

// 13. Ô CPTPP "4,5; M: 6,8": sau "M:" là mức của Mê-hi-cô (cột (V) năm 2026, khoản 5 Điều 5 của 115/2022/NĐ-CP), đứng trước là mức của các nước khác (cột (VI), khoản 6, 6a - 6d)
{
  const NAY = '2026-12-24';
  const cp = (ma, nuoc, now = NAY) => ftaChoXuatXu(ma, nuoc, { now }).ftaList.find((f) => f.fta === 'cptpp');
  const tot = (ma, nuoc) => { const t = ftaChoXuatXu(ma, nuoc, { now: NAY }).totNhat; return t && `${t.fta} ${t.rate}`; };
  const khac = FTA_DEFS.cptpp.thanhVien.filter((n) => n !== 'MX' && n !== 'VN');
  const sai = [['40112011', 4.5, 6.8], ['72122010', 0.9, 1.3]].flatMap(([ma, chung, mex]) => [...khac.map((n) => [n, chung]), ['MX', mex]].filter(([n, m]) => cp(ma, n).rate !== m || cp(ma, n).needsReview).map(([n]) => `${ma} ${n} ${cp(ma, n).rate}`));
  check('CPTPP 40112011, 72122010: Mê-hi-cô nhận mức sau "M:" (6.8; 1.3), không nhận mức của nước khác; 10 nước kia nhận mức đứng trước (4.5; 0.9)', khac.length === 10 && sai.length === 0, sai.join('; '));
  check('72122010 hàng Úc: mức tốt nhất là CPTPP 0.9, không còn RCEP 4.7; hàng Mỹ vẫn không có; hàng Anh (13/2025/NĐ-CP) lấy CPTPP khi thấp hơn, bằng mức thì giữ UKVFTA',
    tot('72122010', 'AU') === 'cptpp 0.9' && tot('72122010', 'US') === null && tot('40112011', 'GB') === 'cptpp 4.5' && tot('01012100', 'GB') === 'ukvfta 0', JSON.stringify([tot('72122010', 'AU'), tot('72122010', 'US'), tot('40112011', 'GB'), tot('01012100', 'GB')]));
  // Ca ngược: ký hiệu khác "M", thêm vế thứ ba, vế không phải số, hoặc cùng dạng ở cột hiệp định khác thì chưa rõ nghĩa, vẫn phải tra. Nhiều dòng 10 số thì không tự chọn.
  const o = (k, chu, nuoc) => mucFta(k, FTA_DEFS[k], chu, null, nuoc);
  const la = [['cptpp', '4,5; X: 6,8', 'AU'], ['cptpp', '4,5; M: 6,8; N: 7', 'AU'], ['cptpp', '4,5; M: 6,8; N: 7', 'MX'], ['cptpp', '4,5; M: Q', 'MX'], ['cptpp', 'M: 6,8', 'MX'], ['rcepB', '4,5; M: 6,8', 'AU'], ['cptpp', '1,2/0; M: 1,9/0', 'MX'], ['cptpp', '1,2/0; M: 1,9/0', 'AU']];
  const lot = la.filter((x) => { const m = o(...x); return !(m.needsReview === true && m.eligible === null && m.rate === null); });
  check('CPTPP: dạng lạ khác và ô nhiều mức vẫn cần tra, không ra số', lot.length === 0, JSON.stringify(lot));
  const sangNam = cp('40112011', 'MX', '2027-01-01');
  check('CPTPP 40112011 hàng Mê-hi-cô ngày 01/01/2027: mức 6.8 của cột năm 2026 mang cờ cần xem lại', sangNam.rate === 6.8 && sangNam.needsReview === true && /chỉ áp đến hết 31\/12\/2026/.test(sangNam.noteVi), JSON.stringify(sangNam));
}

// 13b. Trứng, đường, thuốc lá, muối: mức hiệp định chỉ áp trong lượng hạn ngạch (khoản 4 Điều 5 của 115/2022/NĐ-CP và khoản tương ứng của từng nghị định)
{
  const now = '2026-12-24';
  const CAU = /chỉ áp trong lượng hạn ngạch thuế quan/;
  const ds = (ma, nuoc) => ftaChoXuatXu(ma, nuoc, { now }).ftaList;
  const co = (f, khoan) => f?.eligible === true && f.needsReview === true && CAU.test(f.noteVi) && f.noteVi.includes(khoan);
  const cp = (ma) => ds(ma, 'AU').find((f) => f.fta === 'cptpp');
  const gon = [buildTaxLookup('17011300', { origin: 'AU', now, gon: true }).fta.totNhat, ...buildTaxLookup('170199', { origin: 'AU', now, gon: true }).relatedHsCodes.map((r) => r.fta.totNhat)];
  check('hạn ngạch: 17011300 (4.5) và 04072100 (0) hàng Úc có cờ và câu dẫn khoản 4 Điều 5, kể cả bản gọn mã 8 số và mã 6 số; mã thường 40112011 không có',
    cp('17011300').rate === 4.5 && cp('04072100').rate === 0 && ['17011300', '04072100'].every((ma) => co(cp(ma), 'hạn ngạch thuế quan CPTPP; ngoài hạn ngạch áp mức ngoài hạn ngạch của biểu (khoản 4 Điều 5, 115/2022/NĐ-CP)'))
      && gon.length > 2 && gon.every((t) => t.fta === 'cptpp' && t.needsReview === true && CAU.test(t.noteVi)) && !cp('40112011').needsReview && !CAU.test(cp('40112011').noteVi), JSON.stringify([cp('17011300'), gon, cp('40112011')]));
  const day = buildTaxLookup('17011200', { origin: 'CN', now }); const cnGon = [buildTaxLookup('17011200', { origin: 'CN', now, gon: true }), buildTaxLookup('170199', { origin: 'CN', now, gon: true }).relatedHsCodes[0]];
  const thuong = buildTaxLookup('39269099', { origin: 'CN', now }).acfta.forOrigin;
  check('hạn ngạch: đường 17011200 hàng Trung Quốc: mục ACFTA riêng có cờ và câu ở bản đầy đủ; bản gọn (mã 8 số, mã 6 số) mọi dòng có cờ mà câu chỉ in một lần; mã thường 39269099 không có',
    day.acfta.forOrigin.rate === 5 && day.acfta.forOrigin.needsReview === true && CAU.test(day.acfta.forOrigin.noteVi) && !thuong.needsReview && !CAU.test(thuong.noteVi)
      && cnGon.every((t) => t.acfta.forOrigin.needsReview === true && t.fta.totNhat.needsReview === true && JSON.stringify(t).split('chỉ áp trong lượng hạn ngạch').length === 2), JSON.stringify([day.acfta.forOrigin, cnGon.map((t) => [t.acfta, t.fta]), thuong]));
  // Mọi mã 8 số của biểu: có câu khi và chỉ khi ô MFN ghi mức ngoài hạn ngạch. Riêng ATIGA không có khoản hạn ngạch (126/2022/NĐ-CP) nên không mang câu.
  const mfn = new Map(raw.map((l) => JSON.parse(l)).filter((j) => String(j.ma).length === 8).map((j) => [j.ma, j.thue?.mfn || '']));
  const sai = [...mfn].flatMap(([ma, m]) => ['AU', 'SG'].flatMap((n) => ds(ma, n).filter((f) => f.eligible && CAU.test(f.noteVi) !== (/NHN/.test(m) && f.fta !== 'atiga')).map((f) => `${ma} ${n} ${f.fta}`)));
  const soMa = [...mfn].filter(([, m]) => /NHN/.test(m)).map(([ma]) => ma.slice(0, 4));
  check(`hạn ngạch: quét ${mfn.size} mã, câu chỉ có ở ${soMa.length} mã của bốn nhóm 04.07, 17.01, 24.01, 25.01`, sai.length === 0 && [...new Set(soMa)].sort().join() === '0407,1701,2401,2501', sai.slice(0, 5).join('; '));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
