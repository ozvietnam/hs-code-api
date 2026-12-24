// #2776 (phản hồi CUS 07/12/2026, đèn bàn LED 94052190): căn cứ chính sách đã được thay + căn cứ biểu thuế một nguồn.
// Tất định, không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
delete process.env.HS_CAN_CU_DA_THAY;
const { mapTaxLookup } = require('../lib/tax-mapper.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const P = require('../lib/plhq-registry.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 600)}`); } };
const dong = (t, re) => (t.policyLines || []).filter((l) => re.test(l.text || ''));

// ── coBangMa: biết bảng mã của văn bản đã nạp / đã đối chiếu chưa ──────────────────────────────────────────────────
check('coBangMa 36/2026/TT-BKHCN (bảng đã nạp)', P.coBangMa('36/2026/TT-BKHCN') === true);
check('coBangMa văn bản không có ⇒ false', P.coBangMa('99/9999/TT-XYZ') === false);
check('coBangMa daDoiChieu: bảng 01/2024/TT-BNNPTNT chưa đối chiếu bản gốc ⇒ false; 33/2026/TT-BCT đã đối chiếu 12/2026 ⇒ true', P.coBangMa('01/2024/TT-BNNPTNT') === true && P.coBangMa('01/2024/TT-BNNPTNT', { daDoiChieu: true }) === false && P.coBangMa('33/2026/TT-BCT', { daDoiChieu: true }) === true);

// ── Cờ TẮT quay lui (tắt cả HS_CAN_CU_DA_THAY và HS_CHINH_SACH_MO_TA_HEP) ───────────────────────────────────────
process.env.HS_CAN_CU_DA_THAY = 'off';
process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
const t0 = mapTaxLookup('94052190');
check('cờ TẮT quay lui: 367/QĐ-BKHCN vẫn BLOCKING', dong(t0, /367\/QĐ/).some((l) => l.level === 'BLOCKING'), dong(t0, /367/));
check('cờ TẮT quay lui: 1182/QĐ-BCT PL1 vẫn BLOCKING', dong(t0, /1182\/QĐ-BCT-PL1/).some((l) => l.level === 'BLOCKING'));
check('cờ TẮT quay lui: không có dòng CS_CAN_CU_DA_THAY', !(t0.policyLines || []).some((l) => l.rule === 'CS_CAN_CU_DA_THAY'));

// ── Cờ BẬT (mặc định ON theo #3084) ──────────────────────────────────────────────────────────────────────────────
delete process.env.HS_CAN_CU_DA_THAY;
delete process.env.HS_CHINH_SACH_MO_TA_HEP;
const t1 = mapTaxLookup('94052190');
const d367 = dong(t1, /367\/QĐ/);
check('cờ BẬT: 367/QĐ-BKHCN hạ NOTICE, ghi "đã được thay từ 01/07/2026 bởi 36/2026/TT-BKHCN"',
  d367.length === 1 && d367[0].level === 'NOTICE' && d367[0].rule === 'CS_CAN_CU_DA_THAY' && /đã được thay từ 01\/07\/2026 bởi 36\/2026\/TT-BKHCN/.test(d367[0].text), d367);
check('cờ BẬT: dòng của văn bản MỚI 36/2026/TT-BKHCN vẫn BLOCKING (nghĩa vụ hiện hành không mất)',
  (t1.policyLines || []).some((l) => l.soHieu === '36/2026/TT-BKHCN' && l.level === 'BLOCKING'));
check('cờ BẬT (#3084): 1182/QĐ-BCT PL1 hết hiệu lực hạ CS_CAN_CU_DA_THAY NOTICE và dẫn 33/2026/TT-BCT',
  dong(t1, /1182\/QĐ-BCT-PL1/).every((l) => l.level === 'NOTICE' && l.rule === 'CS_CAN_CU_DA_THAY'), dong(t1, /1182/));
check('cờ BẬT: mức tổng 94052190 vẫn BLOCKING (36/2026/TT-BKHCN còn hiệu lực)', t1.policyLevel === 'BLOCKING', t1.policyLevel);
for (const hs of ['30049099', '85162900', '84159019', '95030099', '39269099', '73239310']) {
  process.env.HS_CAN_CU_DA_THAY = 'off'; const a = mapTaxLookup(hs).policyLevel;
  delete process.env.HS_CAN_CU_DA_THAY; const b = mapTaxLookup(hs).policyLevel;
  check(`cờ BẬT: mức tổng ${hs} không đổi (${a})`, a === b, { a, b });
}

// ── Căn cứ biểu thuế một nguồn: canCu = canCuChiTiet của chính dòng ─────────────────────────────────────────────────
const x = await buildTaxLookup('94052190');
check('canCu.mfn 94052190 = 26/2023/NĐ-CP (khớp canCuChiTiet)', /^26\/2023\/NĐ-CP/.test(x?.canCu?.mfn?.vanBan || '') && x?.canCuChiTiet?.mfn?.vanBan === '26/2023/NĐ-CP', x?.canCu);
check('canCu.tt 94052190 = 15/2023/QĐ-TTg (khớp canCuChiTiet)', /^15\/2023\/QĐ-TTg/.test(x?.canCu?.tt?.vanBan || ''), x?.canCu);
const y = await buildTaxLookup('10051000');
check('canCu.mfn dòng sửa đổi 10051000 = 73/2025/NĐ-CP (không ghi cứng một nghị định cho mọi dòng)', /^73\/2025\/NĐ-CP/.test(y?.canCu?.mfn?.vanBan || ''), y?.canCu);
check('không còn số hiệu "26/2025/NĐ-CP" (không có trong sổ văn bản) trong phản hồi', !JSON.stringify(x).includes('26/2025/NĐ-CP') && !JSON.stringify(y).includes('26/2025/NĐ-CP'));

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
