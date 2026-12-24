#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Kiểm chứng #2776 V10: tra thuế theo mã phân nhóm 6 số (vd 940521 / 9405.21)
 * trả kèm thuế suất và mức chính sách của TOÀN BỘ các dòng 8 số con thuộc phân nhóm đó,
 * đồng thời giữ gọn dung lượng < 65 KB cho cả phân nhóm lớn nhất (870340 — 68 dòng)
 * và bảo toàn 100% tương thích ngược cho mã 8 số, mã 6 số lá đơn (392610 -> 39261000) và mã lỗi 404.
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { buildTaxLookup } = require('../lib/tax-lookup');
const { taxData } = require('../lib/data');
const taxHandler = require('../api/tax');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 300));
  }
}

function mkRes() {
  const headers = {};
  return {
    _s: 200,
    _j: null,
    headers,
    setHeader(k, v) { headers[k] = v; },
    getHeader(k) { return headers[k]; },
    removeHeader(k) { delete headers[k]; },
    status(c) { this._s = c; return this; },
    json(p) { this._j = p; return this; },
    end() { return this; },
  };
}

// ── 1. Ca thực tế #2776 §4: phân nhóm 6 số 940521 (có 2 dòng 8 số: 94052110 và 94052190) ──
// Mức GTGT 8 hết hạn sau 31/12/2026: ca này đặt ngày cố định, ca sang năm nằm ngay sau.
const r940521 = buildTaxLookup('940521', { now: '2026-12-24' });
check('940521: found=false, isSubheading=true, subheading="940521", totalSubcodes=2',
  r940521.found === false && r940521.isSubheading === true && r940521.subheading === '940521' && r940521.totalSubcodes === 2,
  { found: r940521.found, isSubheading: r940521.isSubheading, totalSubcodes: r940521.totalSubcodes });
check('940521: thông điệp nêu rõ phân nhóm 6 số và số dòng 8 số con',
  /940521/.test(r940521.message || '') && /2 dòng 8 số/.test(r940521.message || ''),
  r940521.message);
check('940521: có subheadingPath.vi, tariff.effectiveDate và ftaNoteVi ở cấp phân nhóm',
  Array.isArray(r940521.subheadingPath?.vi) && r940521.subheadingPath.vi.length >= 2
    && Boolean(r940521.tariff?.effectiveDate) && typeof r940521.ftaNoteVi === 'string',
  { path: r940521.subheadingPath?.vi, tariff: r940521.tariff });

const d10 = (r940521.relatedHsCodes || []).find((x) => x.hsCode === '94052110');
const d90 = (r940521.relatedHsCodes || []).find((x) => x.hsCode === '94052190');
check('940521 -> 94052110: có đủ thuế MFN=0, TT=5, ACFTA CN=0 (C/O E), VAT=8/10, vatReduction, canCu, policyLevel',
  Boolean(d10) && d10.taxNkPreferential === '0' && d10.taxNkTt === '5'
    && d10.acfta?.forOrigin?.origin === 'CN' && d10.acfta?.forOrigin?.rate === 0 && d10.acfta?.mauCO === 'E'
    && d10.taxVat === '8/10' && d10.vatReduction?.legalBasis === '174/2025/NĐ-CP'
    && Boolean(d10.canCu?.mfn) && !String(d10.canCu?.mfn).includes('26/2025')
    && typeof d10.policyLevel === 'string',
  d10);
check('940521 -> 94052190: có đủ thuế MFN=25, TT=37.5, ACFTA CN=0, FTA totNhat, VAT=8/10, canCu một nguồn, policyLevel',
  Boolean(d90) && d90.taxNkPreferential === '25' && d90.taxNkTt === '37.5'
    && d90.acfta?.forOrigin?.rate === 0 && d90.fta?.xuatXu === 'CN' && d90.fta?.totNhat?.rate === 0
    && d90.taxVat === '8/10' && Boolean(d90.vatReduction)
    && Boolean(d90.canCu?.mfn) && !String(d90.canCu?.mfn).includes('26/2025')
    && typeof d90.policyLevel === 'string',
  d90);

const sangNam = (buildTaxLookup('940521', { now: '2027-01-01' }).relatedHsCodes || []);
check('940521 ngày 01/01/2027: hai dòng con về VAT=10 (eligible=false), thuế nhập khẩu và ACFTA không đổi',
  sangNam.length === 2 && sangNam.every((x, i) => x.taxVat === '10' && x.vatReduction?.rate === '10' && x.vatReduction?.eligible === false
    && x.taxNkPreferential === [d10, d90][i].taxNkPreferential && x.acfta?.forOrigin?.rate === 0 && x.fta?.totNhat?.rate === 0 && !x.fta.totNhat.needsReview),
  sangNam);

// ── 2. Định dạng có dấu chấm + xuất xứ khác CN (9405.21, origin=KR / xuatXu=KR) ──
const rKr = buildTaxLookup('9405.21', { origin: 'kr' });
const d90Kr = (rKr.relatedHsCodes || []).find((x) => x.hsCode === '94052190');
check('9405.21 + origin=kr: chuẩn hoá subheading="940521", origin="KR" và tính FTA theo KR',
  rKr.found === false && rKr.isSubheading === true && rKr.subheading === '940521'
    && rKr.origin === 'KR' && d90Kr?.fta?.xuatXu === 'KR' && d90Kr?.acfta?.forOrigin?.origin === 'KR',
  { origin: rKr.origin, fta: d90Kr?.fta, acfta: d90Kr?.acfta?.forOrigin });

const rXuatXu = buildTaxLookup('940521', { xuatXu: 'jp' });
check('940521 + xuatXu=jp (không truyền origin): vẫn nhận đúng xuất xứ JP',
  rXuatXu.origin === 'JP' && rXuatXu.relatedHsCodes?.[0]?.fta?.xuatXu === 'JP',
  { origin: rXuatXu.origin, fta: rXuatXu.relatedHsCodes?.[0]?.fta });

// ── 3. Phân nhóm > 5 dòng con & có MFN tạm thời xăng dầu (271012) ──
const expected271012 = Object.keys(taxData).filter((k) => k.startsWith('271012')).length;
const r271012 = buildTaxLookup('271012');
const d27101224 = (r271012.relatedHsCodes || []).find((x) => x.hsCode === '27101224');
check(`271012: trả ĐỦ toàn bộ ${expected271012} dòng 8 số (không bị cắt ở 5 dòng như trước)`,
  expected271012 > 5 && r271012.totalSubcodes === expected271012 && r271012.relatedHsCodes.length === expected271012,
  { expected: expected271012, got: r271012.relatedHsCodes?.length });
check('271012 -> 27101224: mang theo mfnTemporary hoặc mfnTemporaryNote từ NQ 43/2026',
  Boolean(d27101224) && (Boolean(d27101224.mfnTemporary) || Boolean(d27101224.mfnTemporaryNote)),
  d27101224);

// ── 4. Phân nhóm lớn nhất biểu thuế (870340 — 68 dòng): đủ dòng, nhanh < 2 giây, gọn < 65 KB ──
const expected870340 = Object.keys(taxData).filter((k) => k.startsWith('870340')).length;
const t0 = Date.now();
const r870340 = buildTaxLookup('870340');
const elapsedMs = Date.now() - t0;
const bytes870340 = Buffer.byteLength(JSON.stringify(r870340), 'utf8');
check(`870340: trả ĐỦ ${expected870340}/${expected870340} dòng 8 số, sắp xếp tăng dần`,
  expected870340 >= 60 && r870340.relatedHsCodes.length === expected870340
    && r870340.relatedHsCodes.every((x, i, a) => i === 0 || a[i - 1].hsCode < x.hsCode),
  { expected: expected870340, got: r870340.relatedHsCodes?.length });
check(`870340: dung lượng JSON gọn (${bytes870340} B < 65536 B) và thời gian xử lý nhanh (${elapsedMs} ms < 2000 ms)`,
  bytes870340 < 65536 && elapsedMs < 2000,
  { bytes: bytes870340, elapsedMs });

// ── 5. Tương thích ngược: mã 6 số là lá đơn 00 (392610 -> 39261000, 100510 -> 10051000) ──
const r392610 = buildTaxLookup('392610');
check('392610 (lá đơn 39261000 tồn tại): vẫn found=true, hsCode="39261000", đủ vatReduction + acfta + fta + canCu',
  r392610.found === true && r392610.hsCode === '39261000'
    && Boolean(r392610.vatReduction) && Boolean(r392610.acfta?.forOrigin)
    && Boolean(r392610.fta?.xuatXu) && Boolean(r392610.canCu?.mfn),
  { found: r392610.found, hsCode: r392610.hsCode, hasVat: Boolean(r392610.vatReduction), hasCanCu: Boolean(r392610.canCu) });

const rDot8 = buildTaxLookup('9405.21.90', { origin: 'CN' });
check('9405.21.90 (mã 8 số có dấu chấm): found=true, hsCode="94052190", đủ vatReduction + acfta + canCu',
  rDot8.found === true && rDot8.hsCode === '94052190'
    && Boolean(rDot8.vatReduction) && Boolean(rDot8.acfta?.forOrigin) && Boolean(rDot8.canCu?.mfn),
  { found: rDot8.found, hsCode: rDot8.hsCode, hasVat: Boolean(rDot8.vatReduction) });

// ── 6. Ca ngược: mã 6 số không tồn tại (999999), mã 8 số sai (94052199, 99999999), mã 4 số (9405) ──
const rBad6 = buildTaxLookup('999999');
check('999999 (6 số không có dòng con): found=false, không gắn isSubheading, relatedHsCodes=[]',
  rBad6.found === false && !rBad6.isSubheading && Array.isArray(rBad6.relatedHsCodes) && rBad6.relatedHsCodes.length === 0,
  rBad6);

const rBad8 = buildTaxLookup('94052199');
check('94052199 (8 số sai): giữ nguyên found=false, không gắn isSubheading',
  rBad8.found === false && !rBad8.isSubheading && Array.isArray(rBad8.relatedHsCodes) && rBad8.relatedHsCodes.length === 2,
  { found: rBad8.found, isSubheading: rBad8.isSubheading, len: rBad8.relatedHsCodes?.length });

const r4 = buildTaxLookup('9405');
check('9405 (4 số): giữ nguyên hành vi cũ (không gắn isSubheading)',
  r4.found === false && !r4.isSubheading,
  { found: r4.found, isSubheading: r4.isSubheading });

// ── 7. Qua HTTP handler api/tax.js: giữ HTTP 404 + no-store + không Cache-Tag, nhưng thân JSON có đủ thuế 8 số ──
const resSub = mkRes();
taxHandler({ method: 'GET', headers: {}, query: { hs: '940521', origin: 'CN' } }, resSub);
check('GET /api/tax?hs=940521: HTTP 404, Cache-Control="no-store", không Cache-Tag, thân JSON có đủ thuế 94052110 & 94052190',
  resSub._s === 404 && resSub.headers['Cache-Control'] === 'no-store' && resSub.headers['Cache-Tag'] === undefined
    && resSub._j?.isSubheading === true && resSub._j?.relatedHsCodes?.length === 2
    && resSub._j.relatedHsCodes[0].taxNkPreferential === '0'
    && resSub._j.relatedHsCodes[1].taxNkPreferential === '25',
  { status: resSub._s, headers: resSub.headers, len: resSub._j?.relatedHsCodes?.length });

const resAuthSub = mkRes();
taxHandler({ method: 'GET', headers: { authorization: 'Bearer test-v10' }, query: { hs: '940521' } }, resAuthSub);
check('GET /api/tax?hs=940521 có Authorization: HTTP 404, Cache-Control="private, no-store", không Cache-Tag',
  resAuthSub._s === 404 && resAuthSub.headers['Cache-Control'] === 'private, no-store' && resAuthSub.headers['Cache-Tag'] === undefined,
  { status: resAuthSub._s, headers: resAuthSub.headers });

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
