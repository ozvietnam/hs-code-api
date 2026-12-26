// #2776 (phản hồi CUS 07/12/2026, đèn bàn LED 94052190): căn cứ chính sách đã được thay + căn cứ biểu thuế một nguồn.
// Tất định, không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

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
const idx01 = JSON.parse(fs.readFileSync(require('../lib/data-paths.js').dataReadPath('plhq-hs-index.json'), 'utf8'));
const bang01ChuaDoiChieu = (idx01.documents || []).some((d) => /01\/2024\/TT-BNNPTNT/i.test(d.soHieu || '') && d.table?.verified === false);
let chuaDoiChieuGiaLapOk = false;
if (!bang01ChuaDoiChieu) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-bang-ma-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'plhq-hs-index.json'), JSON.stringify({
      documents: [{ soHieu: '01/2024/TT-BNNPTNT', table: { verified: false }, rows: [{ hs: '01012100', loaiTacDong: 'KHAC' }] }],
    }));
    const raw = execFileSync(process.execPath, ['-e', "const p=require('./lib/plhq-registry.js');console.log(JSON.stringify([p.coBangMa('01/2024/TT-BNNPTNT'),p.coBangMa('01/2024/TT-BNNPTNT',{daDoiChieu:true})]))"], { env: { ...process.env, HS_DATA_DIR: tmpDir }, encoding: 'utf8' });
    const [co, da] = JSON.parse(raw.trim());
    chuaDoiChieuGiaLapOk = co === true && da === false;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
check(
  'coBangMa daDoiChieu: bảng verified=false ⇒ false khi daDoiChieu=true; bảng đã đối chiếu (33/2026/TT-BCT, 01/2024 từ dist-2026-12-26.2+) ⇒ true',
  P.coBangMa('01/2024/TT-BNNPTNT') === true
    && P.coBangMa('01/2024/TT-BNNPTNT', { daDoiChieu: true }) === !bang01ChuaDoiChieu
    && (bang01ChuaDoiChieu || chuaDoiChieuGiaLapOk)
    && P.coBangMa('33/2026/TT-BCT', { daDoiChieu: true }) === true,
  { bang01ChuaDoiChieu, chuaDoiChieuGiaLapOk, co01: P.coBangMa('01/2024/TT-BNNPTNT', { daDoiChieu: true }) },
);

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
