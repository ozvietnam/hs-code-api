#!/usr/bin/env node
/**
 * scripts/test-policy-procedures.mjs — Hồi quy thủ tục chuyên ngành (#3233, G4).
 *
 * Khoá:
 *   1. Một nguồn duy nhất `data/policy-procedures.json` (17 thủ tục chuẩn qua loadDb()/listProcedures()).
 *   2. Không gắn nhầm `cam-nhap-khau` cho:
 *      - `09/2024/TT-BYT-DM5` (29031300, 29414000, 30042071, 30042079, 30042091) -> phải ra `duoc`.
 *      - `01/2024/TT-BNNPTNT M15` (23091010..23099090, 29372900) -> không ra `cam-nhap-khau`, 2309* không dính `hoa-chat`.
 *      - `01/2024/TT-BNNPTNT M23` (26202100, 28049000, 29081100...) -> không ra `cam-nhap-khau` hay `duoc` từ M23.
 *   3. Toàn biểu 11.871 mã HS8:
 *      - Mọi mã trả `cam-nhap-khau` đều có dòng `BLOCKING` mang rule `CHEMICAL_BANNED`,
 *        `LISTING_CAM_NHAP_KHAU`, hoặc chữ cấm nhập khẩu rõ ràng (`cấm nhập khẩu` / `cấm NK` / `cấm XK, NK` / `cấm ĐTKD`).
 *      - Số mã `BLOCKING` bị rỗng thủ tục giữ nguyên `0 / 3.764`.
 *   4. 8 mã thuốc lá `24011010..24013090` chỉ giữ 1 thủ tục giấy phép (`giay-phep-nhap-khau`),
 *      không trùng `gp-nk`, trong khi mã hạn ngạch thuần (17019990, 2501*) vẫn giữ `gp-nk`.
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { taxData } = require('../lib/data.js');
const { mapTaxRecord } = require('../lib/tax-mapper.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const {
  listProcedures,
  getProcedureByCode,
  getProceduresForHs,
} = require('../lib/policy-procedures.js');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400));
  }
}

const jsonDb = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'policy-procedures.json'), 'utf8'));
const listedCodes = listProcedures().map((p) => p.code);

check(
  '1 nguồn duy nhất data/policy-procedures.json: 17 thủ tục chuẩn khớp listProcedures() & getProcedureByCode()',
  Object.keys(jsonDb).length === 17
    && listedCodes.length === 17
    && ['giay-phep-nhap-khau', 'giay-phep-luu-hanh', 'cam-nhap-khau'].every(
      (c) => listedCodes.includes(c) && getProcedureByCode(c)?.code === c,
    )
    && !listedCodes.includes('may-moc-da-qua-su-dung')
    && getProcedureByCode('may-moc-da-qua-su-dung')?.code === 'may-moc-da-qua-su-dung',
  { jsonCount: Object.keys(jsonDb).length, listedCount: listedCodes.length },
);

const codesOf = (hs) => getProceduresForHs(hs).map((p) => p.code);
const lookupCodesOf = (hs) => (buildTaxLookup(hs, { origin: 'CN' }).policyProcedures || []).map((p) => p.code);

// ── 1. DM5 (09/2024/TT-BYT-DM5) -> duoc, KHÔNG cam-nhap-khau ───────────────────────────────────
for (const hs of ['29031300', '29414000', '30042071', '30042079', '30042091']) {
  const c1 = codesOf(hs);
  const c2 = lookupCodesOf(hs);
  check(
    `DM5 ${hs}: có duoc và KHÔNG gắn cam-nhap-khau`,
    c1.includes('duoc') && !c1.includes('cam-nhap-khau') && JSON.stringify(c1) === JSON.stringify(c2),
    { c1, c2 },
  );
}

// ── 2. M15 (01/2024/TT-BNNPTNT M15) -> KHÔNG cam-nhap-khau, 2309* không dính hoa-chat ──────────
const M15_FEED = ['23091010', '23091090', '23099011', '23099012', '23099013', '23099014', '23099019', '23099020', '23099090'];
for (const hs of M15_FEED) {
  const c1 = codesOf(hs);
  check(
    `M15 TACN ${hs}: KHÔNG gắn cam-nhap-khau hay hoa-chat`,
    !c1.includes('cam-nhap-khau') && !c1.includes('hoa-chat') && c1.length > 0,
    { c1 },
  );
}
const c2937 = codesOf('29372900');
check(
  'M15 29372900: KHÔNG gắn cam-nhap-khau và giữ >= 1 thủ tục hợp lệ',
  !c2937.includes('cam-nhap-khau') && c2937.length > 0 && JSON.stringify(c2937) === JSON.stringify(lookupCodesOf('29372900')),
  { c2937 },
);

// ── 3. M23 (01/2024/TT-BNNPTNT M23) -> KHÔNG cam-nhap-khau, KHÔNG nhầm sang duoc ────────────────
for (const hs of ['26202100', '28049000', '29081100']) {
  const c = codesOf(hs);
  check(
    `M23 ${hs}: KHÔNG gắn cam-nhap-khau hay duoc và giữ >= 1 thủ tục hợp lệ`,
    !c.includes('cam-nhap-khau') && !c.includes('duoc') && c.length > 0,
    { c },
  );
}

// ── 4. Ca thuận cấm nhập thật ──────────────────────────────────────────────────────────────────
for (const hs of ['93011000', '36010000', '29211900']) {
  const c = codesOf(hs);
  check(`ca thuận cấm nhập thật ${hs}: giữ cam-nhap-khau`, c.includes('cam-nhap-khau'), { c });
}

// ── 5. Khử trùng 8 mã thuốc lá (24011010..24013090) & giữ nguyên mã hạn ngạch thuần ─────────────
const TOBACCO_8 = ['24011010', '24011020', '24011040', '24011050', '24011090', '24012090', '24013010', '24013090'];
for (const hs of TOBACCO_8) {
  const c = codesOf(hs);
  check(
    `thuốc lá ${hs}: chỉ giữ 1 thủ tục giấy phép (giay-phep-nhap-khau), không trùng gp-nk`,
    c.includes('giay-phep-nhap-khau') && !c.includes('gp-nk'),
    { c },
  );
}
for (const hs of ['17019990', '25010010', '25010050', '25010099']) {
  const c = codesOf(hs);
  check(`mã hạn ngạch thuần ${hs}: vẫn giữ gp-nk`, c.includes('gp-nk'), { c });
}

// ── 6. Quét toàn biểu 11.871 mã HS8 ─────────────────────────────────────────────────────────────
const EXPLICIT_BAN_RE = /cấm\s*(?:nhập\s*khẩu|nk|xk,\s*nk|đtkd|đầu\s*tư\s*kinh\s*doanh)|173\/2018\/tt-bqp/i;
const allHs8 = Object.keys(taxData).sort();
let blockingTotal = 0;
let blockingEmptyHelper = 0;
let blockingEmptyLookup = 0;
let camTotal = 0;
const badCam = [];
const bothGpAndGiayPhep = [];

for (const hs8 of allHs8) {
  const mapped = mapTaxRecord(taxData[hs8]);
  const procs = getProceduresForHs(hs8, { mapped });
  const codes = procs.map((p) => p.code);
  const lk = buildTaxLookup(hs8, { origin: 'CN' });
  const lkCodes = (lk.policyProcedures || []).map((p) => p.code);

  if (codes.includes('gp-nk') && codes.includes('giay-phep-nhap-khau')) {
    bothGpAndGiayPhep.push(hs8);
  }

  if (codes.includes('cam-nhap-khau') || lkCodes.includes('cam-nhap-khau')) {
    camTotal += 1;
    const blockingLines = (mapped.policyLines || []).filter((l) => l.level === 'BLOCKING');
    const hasExplicitBan = blockingLines.some((l) => (
      l.rule === 'CHEMICAL_BANNED'
      || l.rule === 'LISTING_CAM_NHAP_KHAU'
      || EXPLICIT_BAN_RE.test(`${l.text || ''} ${l.soHieu || ''}`)
    ));
    if (!hasExplicitBan) {
      badCam.push({ hs8, blocking: blockingLines.map((b) => `${b.rule}:${b.text}`) });
    }
  }

  if (lk.policyLevel === 'BLOCKING') {
    blockingTotal += 1;
    if (procs.length === 0) blockingEmptyHelper += 1;
    if (lkCodes.length === 0) blockingEmptyLookup += 1;
  }
}

check(
  `quét toàn biểu ${allHs8.length} mã: mọi mã cam-nhap-khau (${camTotal}) đều có căn cứ cấm nhập/cấm ĐTKD tường minh, 0 mã nhầm`,
  allHs8.length === 11871 && camTotal > 0 && badCam.length === 0,
  { camTotal, badCam },
);
check(
  `quét toàn biểu ${allHs8.length} mã: 0 / ${blockingTotal} mã BLOCKING rỗng thủ tục`,
  blockingTotal > 0 && blockingEmptyHelper === 0 && blockingEmptyLookup === 0,
  { blockingTotal, blockingEmptyHelper, blockingEmptyLookup },
);
check(
  'quét toàn biểu 11.871 mã: 0 mã trùng đồng thời gp-nk và giay-phep-nhap-khau',
  bothGpAndGiayPhep.length === 0,
  bothGpAndGiayPhep,
);

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
