#!/usr/bin/env node
/**
 * #2794 mục 5: chuẩn hoá thuế suất FTA & ACFTA dấu phẩy thập phân tiếng Việt
 * ("7,5", "8,2", "2,5 (-CN)") thành số chuẩn thay vì rơi vào "Định dạng lạ".
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { ftaChoXuatXu, FTA_DEFS, mucFta } = require('../lib/fta.js');
const { parseAcfta, acftaForOrigin } = require('../lib/acfta.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { dataReadPath } = require('../lib/data-paths.js');

// Bài này kiểm việc đọc dấu phẩy, nên đặt ngày lúc cột năm 2026 còn áp; cờ cần xem lại khi sang năm kiểm ở test-fta.mjs.
const NGAY = '2026-12-24';
let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    const msg = detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 260)}`;
    console.log(`FAIL ${name}${msg}`);
  }
}

// 1. Ca khách báo #2794: 85371099 và 85371091 (RCEP nhóm A - F có "7,5" và "8,2")
const rcepCases = [
  ['CN', 'rcepC', 7.5, 'acfta', 0],
  ['JP', 'rcepD', 8.2, 'cptpp', 0],
  ['AU', 'rcepB', 7.5, 'cptpp', 0],
  ['KR', 'rcepE', 7.5, 'akfta', 0],
  ['TH', 'rcepA', 7.5, 'atiga', 0],
];

for (const hs of ['85371099', '85371091']) {
  for (const [origin, key, expectedRate, expectedBestFta, expectedBestRate] of rcepCases) {
    const r = ftaChoXuatXu(hs, origin, { now: NGAY });
    const entry = r?.ftaList?.find((f) => f.fta === key);
    check(
      `${hs} (${origin}): ${key} eligible=true, rate=${expectedRate} (number), !needsReview`,
      entry?.eligible === true
        && entry?.rate === expectedRate
        && typeof entry?.rate === 'number'
        && !entry?.needsReview,
      entry,
    );
    if (origin === 'CN') {
      check(
        `${hs} (CN): totNhat là ${expectedBestFta} (${expectedBestRate}%)`,
        r?.totNhat?.fta === expectedBestFta && r?.totNhat?.rate === expectedBestRate,
        r?.totNhat,
      );
    }
  }
}

const lookup8537 = buildTaxLookup('85371099', { origin: 'CN', now: NGAY });
const lookupRcepC = lookup8537?.fta?.danhSach?.find((f) => f.fta === 'rcepC');
check(
  'buildTaxLookup(85371099, CN): fta.danhSach có rcepC rate=7.5 (number), eligible=true, !needsReview',
  lookupRcepC?.eligible === true
    && lookupRcepC?.rate === 7.5
    && typeof lookupRcepC?.rate === 'number'
    && !lookupRcepC?.needsReview,
  lookupRcepC,
);

// 2. Ca FTA dấu phẩy thập phân thắng làm totNhat (thấp hơn MFN trên biểu thật)
const evftaWin = ftaChoXuatXu('02031100', 'DE', { now: NGAY });
check(
  '02031100 (DE): EVFTA 7,5% < MFN 25% thắng làm totNhat',
  evftaWin?.mfn === 25
    && evftaWin?.totNhat?.fta === 'evfta'
    && evftaWin?.totNhat?.rate === 7.5
    && typeof evftaWin?.totNhat?.rate === 'number'
    && !evftaWin?.totNhat?.higherThanMfn,
  evftaWin?.totNhat,
);

const lookupEvfta = buildTaxLookup('02031100', { origin: 'DE', now: NGAY });
check(
  'buildTaxLookup(02031100, DE): fta.totNhat là evfta rate=7.5',
  lookupEvfta?.fta?.totNhat?.fta === 'evfta' && lookupEvfta?.fta?.totNhat?.rate === 7.5,
  lookupEvfta?.fta?.totNhat,
);

const jp6309 = ftaChoXuatXu('63090000', 'JP', { now: NGAY });
check(
  '63090000 (JP): CPTPP 43,7 < RCEP-D 54,5 < MFN 100, CPTPP thắng làm totNhat',
  jp6309?.mfn === 100
    && jp6309?.ftaList?.find((f) => f.fta === 'rcepD')?.rate === 54.5
    && jp6309?.totNhat?.fta === 'cptpp'
    && jp6309?.totNhat?.rate === 43.7
    && !jp6309?.totNhat?.higherThanMfn,
  jp6309?.totNhat,
);

// 3. lib/acfta.js: dấu phẩy thập phân + loại trừ + so sánh MFN dấu phẩy
const p75 = parseAcfta('7,5');
check(
  'parseAcfta("7,5") → rate=7.5 (number), !needsReview',
  p75?.available === true && p75?.rate === 7.5 && typeof p75?.rate === 'number' && p75?.needsReview === false,
  p75,
);

const p25Ex = parseAcfta('2,5 (-CN)');
check(
  'parseAcfta("2,5 (-CN)") → rate=2.5, excludedCountries=["CN"], !needsReview',
  p25Ex?.available === true
    && p25Ex?.rate === 2.5
    && p25Ex?.excludedCountries?.join(',') === 'CN'
    && p25Ex?.needsReview === false,
  p25Ex,
);

const acCnEx = acftaForOrigin('2,5 (-CN)', 'CN');
const acThOk = acftaForOrigin('2,5 (-CN)', 'TH');
check(
  'acftaForOrigin("2,5 (-CN)"): CN không eligible, TH hưởng 2.5%',
  acCnEx?.eligible === false && acCnEx?.rate === null && acThOk?.eligible === true && acThOk?.rate === 2.5,
  { acCnEx, acThOk },
);

const acHigher = acftaForOrigin('7,5', 'CN', '5,0');
check(
  'acftaForOrigin("7,5", "CN", "5,0") → higherThanMfn=true và cảnh báo',
  acHigher?.eligible === true
    && acHigher?.rate === 7.5
    && acHigher?.higherThanMfn === true
    && /CAO HƠN MFN/.test(acHigher?.noteVi || ''),
  acHigher,
);

const acLower = acftaForOrigin('2,5', 'CN', '5,0');
check(
  'acftaForOrigin("2,5", "CN", "5,0") → không higherThanMfn',
  acLower?.eligible === true && acLower?.rate === 2.5 && !acLower?.higherThanMfn,
  acLower,
);

// 4. Ca ngược an toàn: định dạng phức tạp / nhiều mức / ký hiệu đặc biệt vẫn needsReview=true, rate=null
for (const sample of ['2,7; M: 5,4', '5/7,5', '*/0', 'Q']) {
  const mf = mucFta('rcepD', FTA_DEFS.rcepD, sample, null, 'JP');
  check(
    `mucFta("${sample}") an toàn: needsReview=true, rate=null`,
    mf?.needsReview === true && mf?.rate === null && mf?.eligible === null,
    mf,
  );
  const pa = parseAcfta(sample);
  check(
    `parseAcfta("${sample}") an toàn: needsReview=true, rate=null`,
    pa?.needsReview === true && pa?.rate === null,
    pa,
  );
}

// Cùng chuỗi đó ở đúng cột CPTPP thì đọc được: "M:" là mức riêng của Mê-hi-cô (ca đầy đủ ở test-fta.mjs).
const cptppUc = ftaChoXuatXu('02031100', 'AU', { now: NGAY })?.ftaList?.find((f) => f.fta === 'cptpp');
check(
  '02031100 (AU) cptpp ("2,7; M: 5,4") → 2.7, không cần tra',
  cptppUc?.rate === 2.7 && cptppUc?.eligible === true && !cptppUc?.needsReview,
  cptppUc,
);

// 5. Quét toàn bộ bieu-chinh.jsonl.gz trên mọi khoá thuộc FTA_DEFS
const KEY_MAP = {};
for (const k of Object.keys(FTA_DEFS)) KEY_MAP[k.toLowerCase()] = k;
for (const x of 'ABCDEF') KEY_MAP[`rcep@${x}`] = `rcep${x}`;

const rawLines = zlib
  .gunzipSync(fs.readFileSync(dataReadPath('bieu-thue/2026.04.05/bieu-chinh.jsonl.gz')))
  .toString()
  .trim()
  .split('\n');

const RE_PURE_COMMA = /^\d+,\d+(?:\s*\(\s*-\s*[A-Z,\s]+\))?$/;
const isAllPureSegmentsWithComma = (s) => {
  const parts = s.split('/');
  return parts.length > 1
    && parts.some((p) => /\d,\d/.test(p))
    && parts.every((p) => /^\d+(?:[.,]\d+)?(?:\s*\(\s*-\s*[A-Z,\s]+\))?$/.test(p.trim()));
};

let resolvedSingleCells = 0;
let resolvedMultiCells = 0;
const resolvedSingleHs = new Set();
const rescuedAllHs = new Set();
const leakedPureComma = [];
const leakedMultiStrange = [];

for (const line of rawLines) {
  let row;
  try { row = JSON.parse(line); } catch { continue; }
  if (!row.ma || String(row.ma).length !== 8) continue;
  const hs = String(row.ma);

  for (const [jsonKey, defKey] of Object.entries(KEY_MAP)) {
    const val = row.thue?.[jsonKey];
    if (val == null || val === '') continue;
    const text = String(val).trim();
    const def = FTA_DEFS[defKey];
    const res = mucFta(defKey, def, text, null, def.thanhVien[0]);

    if (RE_PURE_COMMA.test(text)) {
      if (!res || res.needsReview || typeof res.rate !== 'number' || !Number.isFinite(res.rate)) {
        leakedPureComma.push(`${hs}.${jsonKey}=${text}`);
      } else {
        resolvedSingleCells += 1;
        resolvedSingleHs.add(hs);
        rescuedAllHs.add(hs);
      }
    } else if (isAllPureSegmentsWithComma(text)) {
      if (!res || /Định dạng lạ/.test(res.noteVi || '')) {
        leakedMultiStrange.push(`${hs}.${jsonKey}=${text}`);
      } else {
        resolvedMultiCells += 1;
        rescuedAllHs.add(hs);
      }
    }
  }
}

check(
  `quét toàn biểu: 0 ô FTA dấu phẩy thập phân thuần rơi vào needsReview (${resolvedSingleCells} ô / ${resolvedSingleHs.size} mã 8 số chuẩn hoá thành số)`,
  leakedPureComma.length === 0 && resolvedSingleCells > 12000 && resolvedSingleHs.size > 3900,
  { leaked: leakedPureComma.slice(0, 10), resolvedSingleCells, resolvedSingleHs: resolvedSingleHs.size },
);

check(
  `quét toàn biểu: 0 ô nhiều mức chứa dấu phẩy thập phân rơi vào "Định dạng lạ" (${resolvedMultiCells} ô chuyển sang "Nhiều mức"; tổng cứu ${resolvedSingleCells + resolvedMultiCells} ô / ${rescuedAllHs.size} mã 8 số)`,
  leakedMultiStrange.length === 0 && resolvedMultiCells > 100,
  { leaked: leakedMultiStrange.slice(0, 10), resolvedMultiCells, rescuedAllHs: rescuedAllHs.size },
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
