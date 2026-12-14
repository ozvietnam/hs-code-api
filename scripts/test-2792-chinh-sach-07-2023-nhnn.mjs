// #2792 (phản hồi CUS 07/12/2026, 39209931): công tắc HS_CHINH_SACH_IN_DUC_TIEN hạ mức có điều kiện
// dòng 07/2023/TT-NHNN (Điều 4 TT 38/2018/TT-NHNN sửa đổi bởi TT 07/2023/TT-NHNN) và sửa chính tả "cơ sỏ" → "cơ sở".
// Tất định, không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { classifyPolicy } = require('../lib/policy-levels.js');
const { mapTaxLookup } = require('../lib/tax-mapper.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const tax = require('../data/tax.json');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra).slice(0, 600)}`);
  }
};

const EXPECTED_DOWNGRADE_16 = [
  '32151110', '32151190', '32151990',
  '39209921', '39209929', '39209931', '39209939', '39209990',
  '48026911', '48026919',
  '72069000', '72189900', '72249000',
  '84201090', '84543000', '84624900',
];
const EXPECTED_KEEP_BLOCKING_4 = ['49119990', '84431300', '84431600', '84431900'];
const EXPECTED_ALL_20 = [...EXPECTED_DOWNGRADE_16, ...EXPECTED_KEEP_BLOCKING_4].sort();

const lineNhnn = (r) => (r.policyLines || []).find((l) => /07\/2023\/TT-NHNN/i.test(l.text || ''));
const savedEnv = process.env.HS_CHINH_SACH_IN_DUC_TIEN;

try {
  // ── Ca 1: TẮT quay lui (HS_CHINH_SACH_IN_DUC_TIEN=off) ───────────────────────────────────────────
  process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'off';
  const tOff = buildTaxLookup('39209931');
  const nhnnOff = lineNhnn(tOff);
  check(
    'Ca 1 (cờ TẮT): 39209931 giữ policyLevel === BLOCKING, hasActionablePolicy === true, warnings.requiresLicense === true',
    tOff.policyLevel === 'BLOCKING' && tOff.hasActionablePolicy === true && tOff.warnings?.requiresLicense === true,
    { policyLevel: tOff.policyLevel, hasActionablePolicy: tOff.hasActionablePolicy, requiresLicense: tOff.warnings?.requiresLicense },
  );
  check(
    'Ca 1 (cờ TẮT): dòng 07/2023/TT-NHNN giữ nguyên rule === CONTROL, level === BLOCKING, không có CS_CO_SO_IN_DUC_TIEN',
    nhnnOff?.rule === 'CONTROL' && nhnnOff?.level === 'BLOCKING' && !(tOff.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN'),
    nhnnOff,
  );

  // ── Ca 2: BẬT mặc định trên 39209931 không kèm hangText in tiền ─────────────────────────────────
  delete process.env.HS_CHINH_SACH_IN_DUC_TIEN;
  const tOn = buildTaxLookup('39209931');
  const nhnnOn = lineNhnn(tOn);
  check(
    'Ca 2 (cờ BẬT): 39209931 hạ policyLevel === INFO, hasActionablePolicy === false',
    tOn.policyLevel === 'INFO' && tOn.hasActionablePolicy === false,
    { policyLevel: tOn.policyLevel, hasActionablePolicy: tOn.hasActionablePolicy },
  );
  check(
    'Ca 2 (cờ BẬT): dòng 07/2023/TT-NHNN có level === INFO, rule === CS_CO_SO_IN_DUC_TIEN, sửa "cơ sỏ" → "cơ sở"',
    nhnnOn?.level === 'INFO'
      && nhnnOn?.rule === 'CS_CO_SO_IN_DUC_TIEN'
      && /cơ sở/u.test(nhnnOn.text)
      && !/cơ\s+sỏ/iu.test(nhnnOn.text)
      && /in, đúc tiền/u.test(nhnnOn.text)
      && /NHNN/.test(nhnnOn.reasonVi || ''),
    nhnnOn,
  );
  check(
    'Ca 2 (cờ BẬT): 39209931 gỡ warnings.requiresLicense === false và ghi flagsWithoutBasis chứa requiresLicense',
    tOn.warnings?.requiresLicense === false && (tOn.warnings?.flagsWithoutBasis || []).includes('requiresLicense'),
    { requiresLicense: tOn.warnings?.requiresLicense, flagsWithoutBasis: tOn.warnings?.flagsWithoutBasis },
  );
  const tOnCommercial = buildTaxLookup('39209931', { name: 'Tấm nhựa PVC định hình bao bì thực phẩm' });
  check(
    'Ca 2 (cờ BẬT): hàng thương mại thông thường truyền name vẫn hạ INFO (CS_CO_SO_IN_DUC_TIEN)',
    tOnCommercial.policyLevel === 'INFO' && tOnCommercial.hasActionablePolicy === false && lineNhnn(tOnCommercial)?.rule === 'CS_CO_SO_IN_DUC_TIEN',
    { policyLevel: tOnCommercial.policyLevel, line: lineNhnn(tOnCommercial) },
  );

  // ── Ca 3: Quét TOÀN BIỂU 11.871 mã (classifyPolicy OFF vs ON) + kiểm buildTaxLookup đủ 20 mã ───
  const allRows = Object.values(tax);
  check(`Ca 3: biểu thuế có đúng 11.871 mã (thực tế ${allRows.length})`, allRows.length === 11871, allRows.length);

  const hitCodes = [];
  const unchangedCodes = [];
  const unexpectedChanged = [];

  for (const row of allRows) {
    process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'off';
    const cOff = classifyPolicy(row.cs, null);
    delete process.env.HS_CHINH_SACH_IN_DUC_TIEN;
    const cOn = classifyPolicy(row.cs, null);

    const hasRule = (cOn.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN');
    const same = JSON.stringify(cOff) === JSON.stringify(cOn);
    if (hasRule) {
      hitCodes.push(row.hs);
    } else if (same) {
      unchangedCodes.push(row.hs);
    } else {
      unexpectedChanged.push(row.hs);
    }
  }
  hitCodes.sort();

  check(
    `Ca 3: toàn biểu có đúng 20 mã chạm CS_CO_SO_IN_DUC_TIEN (thực tế ${hitCodes.length})`,
    hitCodes.length === 20 && JSON.stringify(hitCodes) === JSON.stringify(EXPECTED_ALL_20),
    { actual: hitCodes, expected: EXPECTED_ALL_20 },
  );
  check(
    `Ca 3: đúng 11.851 mã còn lại có 0 thay đổi giữa TẮT và BẬT (unchanged=${unchangedCodes.length}, unexpected=${unexpectedChanged.length})`,
    unchangedCodes.length === 11851 && unexpectedChanged.length === 0,
    unexpectedChanged.slice(0, 10),
  );

  const downgrade16 = [];
  const keepBlocking4 = [];
  const licDowngradeCodes = [];
  const broken20 = [];

  for (const hs of EXPECTED_ALL_20) {
    process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'off';
    const bOff = buildTaxLookup(hs);
    delete process.env.HS_CHINH_SACH_IN_DUC_TIEN;
    const bOn = buildTaxLookup(hs);

    const lnOn = lineNhnn(bOn);
    const lineOk = lnOn?.level === 'INFO'
      && lnOn?.rule === 'CS_CO_SO_IN_DUC_TIEN'
      && /cơ sở/u.test(lnOn.text)
      && !/cơ\s+sỏ/iu.test(lnOn.text);

    if (!lineOk || bOff.policyLevel !== 'BLOCKING') {
      broken20.push({ hs, offLevel: bOff.policyLevel, onLevel: bOn.policyLevel, lnOn });
      continue;
    }

    if (bOn.policyLevel === 'INFO') {
      downgrade16.push(hs);
      if (bOff.warnings?.requiresLicense === true && bOn.warnings?.requiresLicense === false) {
        licDowngradeCodes.push(hs);
      }
      const noActionFlag = bOn.hasActionablePolicy === false
        && !bOn.warnings?.requiresLicense
        && !bOn.warnings?.requiresInspection
        && !bOn.warnings?.requiresQuarantine
        && !bOn.warnings?.dualUseControl;
      if (!noActionFlag) {
        broken20.push({ hs, reason: 'still-actionable-or-flagged', warnings: bOn.warnings });
      }
    } else if (bOn.policyLevel === 'BLOCKING') {
      keepBlocking4.push(hs);
      const hasBttttBlocking = (bOn.policyLines || []).some(
        (l) => l.level === 'BLOCKING' && /(?:22\/2018|11\/2024)\/TT-BTTTT/i.test(l.text || ''),
      );
      if (!hasBttttBlocking || bOn.hasActionablePolicy !== true) {
        broken20.push({ hs, reason: 'missing-btttt-blocking', lines: bOn.policyLines });
      }
    } else {
      broken20.push({ hs, reason: 'unexpected-level', level: bOn.policyLevel });
    }
  }

  check(
    `Ca 3 (buildTaxLookup): đúng 16 mã hạ BLOCKING → INFO và gỡ hết cờ cảnh báo (requiresLicense=false; ${licDowngradeCodes.length} mã hạ requiresLicense true → false)`,
    downgrade16.length === 16
      && JSON.stringify(downgrade16.sort()) === JSON.stringify([...EXPECTED_DOWNGRADE_16].sort())
      && broken20.length === 0,
    { downgrade16, broken20 },
  );
  check(
    'Ca 3 (buildTaxLookup): đúng 4 mã lĩnh vực in (49119990, 84431300, 84431600, 84431900) hạ riêng dòng 07/2023/TT-NHNN nhưng giữ BLOCKING do BTTTT',
    keepBlocking4.length === 4
      && JSON.stringify(keepBlocking4.sort()) === JSON.stringify([...EXPECTED_KEEP_BLOCKING_4].sort())
      && broken20.length === 0,
    { keepBlocking4, broken20 },
  );

  // Ca phụ: Vàng 47/2018/TT-NHNN không bị đụng khi cờ BẬT
  process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'on';
  const vang1 = buildTaxLookup('71081210');
  const vang2 = buildTaxLookup('71081290');
  check(
    'Ca 3 (biên an toàn): 71081210 & 71081290 dẫn 47/2018/TT-NHNN (Vàng) giữ nguyên BLOCKING, không chạm CS_CO_SO_IN_DUC_TIEN',
    vang1.policyLevel === 'BLOCKING'
      && vang2.policyLevel === 'BLOCKING'
      && !(vang1.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN')
      && !(vang2.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN'),
    { v1: vang1.policyLevel, v2: vang2.policyLevel },
  );

  // ── Ca 4: Ca ngược an toàn (hangText nêu rõ in, đúc tiền / NHNN) ────────────────────────────────
  process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'on';
  const hangInTien = 'Giấy in tiền polymer nhập khẩu cho cơ sở in, đúc tiền NHNN';

  const mSafe = mapTaxLookup('39209931', { productNameVi: hangInTien });
  const mSafeLine = lineNhnn(mSafe);
  check(
    'Ca 4 (mapTaxLookup, cờ BẬT + productNameVi in tiền): giữ BLOCKING, warnings.requiresLicense === true, rule === CONTROL, sửa "cơ sỏ" → "cơ sở"',
    mSafe.policyLevel === 'BLOCKING'
      && mSafe.hasActionablePolicy === true
      && mSafe.warnings?.requiresLicense === true
      && mSafeLine?.level === 'BLOCKING'
      && mSafeLine?.rule === 'CONTROL'
      && /cơ sở/u.test(mSafeLine.text)
      && !/cơ\s+sỏ/iu.test(mSafeLine.text),
    { policyLevel: mSafe.policyLevel, reqLic: mSafe.warnings?.requiresLicense, line: mSafeLine },
  );

  const bSafe = buildTaxLookup('39209931', { name: hangInTien });
  const bSafeLine = lineNhnn(bSafe);
  check(
    'Ca 4 (buildTaxLookup, cờ BẬT + name in tiền): giữ BLOCKING, warnings.requiresLicense === true, sửa "cơ sỏ" → "cơ sở"',
    bSafe.policyLevel === 'BLOCKING'
      && bSafe.hasActionablePolicy === true
      && bSafe.warnings?.requiresLicense === true
      && bSafeLine?.level === 'BLOCKING'
      && bSafeLine?.rule === 'CONTROL'
      && /cơ sở/u.test(bSafeLine.text)
      && !/cơ\s+sỏ/iu.test(bSafeLine.text),
    { policyLevel: bSafe.policyLevel, reqLic: bSafe.warnings?.requiresLicense, line: bSafeLine },
  );

  const cSafe = classifyPolicy(tax['39209931'].cs, null, [], [], { hangText: hangInTien });
  const cSafeLine = lineNhnn(cSafe);
  check(
    'Ca 4 (classifyPolicy, cờ BẬT + hangText in tiền): giữ BLOCKING, rule === CONTROL, sửa "cơ sỏ" → "cơ sở"',
    cSafe.policyLevel === 'BLOCKING'
      && cSafeLine?.level === 'BLOCKING'
      && cSafeLine?.rule === 'CONTROL'
      && /cơ sở/u.test(cSafeLine.text)
      && !/cơ\s+sỏ/iu.test(cSafeLine.text),
    { policyLevel: cSafe.policyLevel, line: cSafeLine },
  );

  const mPurpose = mapTaxLookup('39209931', { purposeVi: 'phục vụ in tiền theo chỉ định Ngân hàng Nhà nước' });
  check(
    'Ca 4 (mapTaxLookup, cờ BẬT + purposeVi NHNN): giữ BLOCKING và sửa "cơ sỏ" → "cơ sở"',
    mPurpose.policyLevel === 'BLOCKING'
      && mPurpose.warnings?.requiresLicense === true
      && /cơ sở/u.test(lineNhnn(mPurpose)?.text || '')
      && !/cơ\s+sỏ/iu.test(lineNhnn(mPurpose)?.text || ''),
    { policyLevel: mPurpose.policyLevel, line: lineNhnn(mPurpose) },
  );

  const cUpper = classifyPolicy('Cơ sỏ in, đúc tiền theo chỉ định (07/2023/TT-NHNN)', null, [], [], {});
  check(
    'Ca 4 (chính tả chữ hoa): "Cơ sỏ" → "Cơ sở" giữ đúng chữ hoa đầu',
    /^Cơ sở in, đúc tiền/u.test(cUpper.policyLines[0]?.text || '') && !/cơ\s+sỏ/iu.test(cUpper.policyLines[0]?.text || ''),
    cUpper.policyLines[0],
  );
} finally {
  if (savedEnv === undefined) {
    delete process.env.HS_CHINH_SACH_IN_DUC_TIEN;
  } else {
    process.env.HS_CHINH_SACH_IN_DUC_TIEN = savedEnv;
  }
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
