#!/usr/bin/env node
import './test-isolate-data.mjs';
import './ghim-xang-dau-2026.mjs';
/**
 * Kiểm chứng Pha 0 (an toàn múi giờ Việt Nam 31/12/2026 + ranh giới Cache-Control / CORS / Cache-Tag):
 * 1) Ranh giới 7 giờ giữa UTC và giờ Việt Nam (UTC+7):
 *    - Lúc 2026-12-31T16:59:59Z (tức 23:59:59+07:00 ngày 31/12/2026): giảm GTGT 8% (NĐ 174/2025)
 *      CÒN HIỆU LỰC (rate="8", expired=false, daysLeft=0) và evaluateSource báo EXPIRING (không EXPIRED).
 *    - Lúc 2026-12-31T17:00:00Z (tức 00:00:00+07:00 ngày 01/01/2027 — sớm hơn 7 giờ so với 23:59:59Z cũ!):
 *      giảm GTGT 8% LẬP TỨC HẾT HẠN (rate="10", eligible=false, expired=true, daysLeft=-1) và evaluateSource báo EXPIRED.
 * 2) Kẹp trần Cache-Control không bao giờ tràn qua 00:00:00+07:00:
 *    - Lúc 23:30:00+07:00 (còn 1800s tới nửa đêm VN): publicCacheHeaderDenNuaDemVN(86400, 3600) trả
 *      "public, max-age=1800" (kẹp cả stale-while-revalidate về 0 để tổng maxAge+SWR không vượt 00:00+07:00).
 *    - Lúc 23:59:58.400+07:00 (còn 1s): trả "public, max-age=1".
 *    - Lúc 23:59:59.500+07:00 (< 1s cuối): trả "no-store".
 * 3) Ranh giới xác thực / CORS / Cache-Tag trên đường đọc:
 *    - Lượt khuyết danh GET /api/tax?hs=39261000 kèm Origin bên thứ ba:
 *      Access-Control-Allow-Origin === '*', Cache-Tag chứa 'hs-public-data, hs-tax, hs-tax-3926', Cache-Control kẹp trần nửa đêm VN.
 *    - Lượt CÓ Authorization trên GET /api/tax hoặc GET /api/dataset?resource=precedents hoặc resource=chapters/products:
 *      BẮT BUỘC Cache-Control === 'private, no-store', KHÔNG có Cache-Tag, CORS tuân theo danh sách nguồn được phép (không trả '*' khi có Origin).
 *    - Mọi nhánh requireAuth / requireAdmin (vd dataset?resource=admin_overview, phai_doc) gắn cứng 'private, no-store'.
 *    - Lượt legal_status có mã văn bản miss (found:false) trả 'no-store' và bỏ Cache-Tag để bảo toàn ghiMissSoHieu.
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  ngayVN,
  cuoiNgayVN,
  soGiayDenNuaDemVN,
  maxAgeDenNuaDemVN,
  publicCacheHeaderDenNuaDemVN,
} = require('../lib/cache-ttl-vn');
const { expiryInfo, vatReductionOf } = require('../lib/vat-reduction');
const { evaluateSource } = require('../lib/data-freshness');
const { mfnTemporaryOf } = require('../lib/thue-tam-thoi');
const taxHandler = require('../api/tax');
const datasetHandler = require('../api/dataset');
const searchHandler = require('../api/search');
const notesHandler = require('../api/notes');
const tariffHandler = require('../api/tariff');
const hoSoMaHandler = require('../api/ho-so-ma');
const feedbackHandler = require('../api/feedback');
const soTayQuestionsHandler = require('../api/so-tay-questions');
const { requireAuthOrPublicLlm } = require('../lib/public-llm');
const { requireAuthUnlessPublic } = require('../lib/public-access');
const { createServer } = require('../server');
const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail));
  }
}

function mkRes() {
  const headers = {};
  return {
    _s: 200,
    _j: null,
    headers,
    setHeader(k, v) {
      headers[k] = v;
    },
    getHeader(k) {
      return headers[k];
    },
    removeHeader(k) {
      delete headers[k];
    },
    status(code) {
      this._s = code;
      return this;
    },
    json(payload) {
      this._j = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

async function withFakeNow(isoInstant, fn) {
  const targetMs = new Date(isoInstant).getTime();
  const OrigDate = Date;
  const realNow = Date.now;
  globalThis.Date = class extends OrigDate {
    constructor(...args) {
      super(...(args.length ? args : [targetMs]));
    }
    static now() {
      return targetMs;
    }
  };
  try {
    return await fn();
  } finally {
    globalThis.Date = OrigDate;
    Date.now = realNow;
  }
}

// ── 1. Ranh giới 7 giờ UTC vs giờ Việt Nam (31/12/2026 23:59:59+07:00 → 01/01/2027 00:00:00+07:00) ──
const row810 = { vat: '8/10', giam_vat: '' };
const tBeforeMidnightVN = new Date('2026-12-31T16:59:59.000Z'); // 23:59:59.000+07:00 ngày 31/12/2026
const tExactMidnightVN = new Date('2026-12-31T17:00:00.000Z'); // 00:00:00.000+07:00 ngày 01/01/2027 (vẫn là 31/12 theo UTC!)
const tSevenHoursBugZone = new Date('2026-12-31T20:00:00.000Z'); // 03:00:00+07:00 sáng 01/01/2027 (trước đây bị trả sai 8%)

check(
  'ngayVN nhận diện đúng 23:59:59+07:00 là 2026-12-31 và 00:00:00+07:00 là 2027-01-01',
  ngayVN(tBeforeMidnightVN) === '2026-12-31' && ngayVN(tExactMidnightVN) === '2027-01-01',
  { before: ngayVN(tBeforeMidnightVN), exact: ngayVN(tExactMidnightVN) },
);

check(
  'cuoiNgayVN("2026-12-31") đúng bằng 2026-12-31T16:59:59.999Z',
  cuoiNgayVN('2026-12-31').toISOString() === '2026-12-31T16:59:59.999Z',
  cuoiNgayVN('2026-12-31').toISOString(),
);

const vatBefore = vatReductionOf(row810, tBeforeMidnightVN);
check(
  'Lúc 23:59:59+07:00 (2026-12-31T16:59:59Z): GTGT 8/10 vẫn được giảm (rate="8", eligible=true)',
  vatBefore?.rate === '8' && vatBefore?.eligible === true && expiryInfo(tBeforeMidnightVN)?.expired === false && expiryInfo(tBeforeMidnightVN)?.daysLeft === 0,
  { vatBefore, exp: expiryInfo(tBeforeMidnightVN) },
);

const vatAtMidnight = vatReductionOf(row810, tExactMidnightVN);
check(
  'Đúng 00:00:00+07:00 ngày 01/01/2027 (2026-12-31T17:00:00Z): GTGT 8/10 LẬP TỨC về rate="10", eligible=false',
  vatAtMidnight?.rate === '10' &&
    vatAtMidnight?.eligible === false &&
    vatAtMidnight?.reduced === false &&
    expiryInfo(tExactMidnightVN)?.expired === true &&
    expiryInfo(tExactMidnightVN)?.daysLeft === -1,
  { vatAtMidnight, exp: expiryInfo(tExactMidnightVN) },
);

const vatIn7hBugWindow = vatReductionOf(row810, tSevenHoursBugZone);
check(
  'Lúc 03:00 sáng 01/01/2027 giờ VN (2026-12-31T20:00:00Z — vùng 7h lỗi cũ): trả rate="10" (không còn lọt rate="8")',
  vatIn7hBugWindow?.rate === '10' && vatIn7hBugWindow?.eligible === false,
  vatIn7hBugWindow,
);

// Đồng bộ với thue-tam-thoi.js (xăng dầu NQ 43/2026) và data-freshness.js cùng lật trạng thái tại 17:00:00Z
const evBefore = evaluateSource('vat', { validUntil: '2026-12-31', warnBeforeDays: 60 }, tBeforeMidnightVN);
const evAfter = evaluateSource('vat', { validUntil: '2026-12-31', warnBeforeDays: 60 }, tExactMidnightVN);
check(
  'data-freshness evaluateSource đồng bộ múi giờ VN: 16:59:59Z → EXPIRING, 17:00:00Z → EXPIRED',
  evBefore.status === 'EXPIRING' && evAfter.status === 'EXPIRED',
  { evBefore, evAfter },
);

const mfnBefore = mfnTemporaryOf('27101224', { baseRate: '20', now: tBeforeMidnightVN });
const mfnAfter = mfnTemporaryOf('27101224', { baseRate: '20', now: tExactMidnightVN });
if (mfnBefore !== null) {
  check(
    'thue-tam-thoi và vat-reduction lật trạng thái đồng thời đúng 00:00:00+07:00',
    Boolean(mfnBefore.mfnTemporary) && !mfnAfter?.mfnTemporary && Boolean(mfnAfter?.mfnTemporaryNote),
    { mfnBefore: Boolean(mfnBefore?.mfnTemporary), mfnAfter },
  );
}

// ── 2. Kẹp trần Cache-Control và stale-while-revalidate không bao giờ vượt 00:00:00+07:00 ──
const t2330VN = new Date('2026-12-31T16:30:00.000Z'); // 23:30:00+07:00 -> còn đúng 1800s
check(
  'soGiayDenNuaDemVN lúc 23:30:00+07:00 trả đúng 1800s',
  soGiayDenNuaDemVN(t2330VN) === 1800 && maxAgeDenNuaDemVN(86400, t2330VN) === 1800,
  { rem: soGiayDenNuaDemVN(t2330VN) },
);

check(
  'publicCacheHeaderDenNuaDemVN(86400, 3600) lúc 23:30+07:00 kẹp max-age=1800 và cắt bỏ SWR để không tràn sang ngày mới',
  publicCacheHeaderDenNuaDemVN(86400, 3600, t2330VN) === 'public, max-age=1800',
  publicCacheHeaderDenNuaDemVN(86400, 3600, t2330VN),
);

check(
  'publicCacheHeaderDenNuaDemVN(1200, 900) lúc 23:30+07:00 kẹp SWR còn đúng 600s (1200 + 600 = 1800)',
  publicCacheHeaderDenNuaDemVN(1200, 900, t2330VN) === 'public, max-age=1200, stale-while-revalidate=600',
  publicCacheHeaderDenNuaDemVN(1200, 900, t2330VN),
);

const tLast1s = new Date('2026-12-31T16:59:58.400Z'); // còn 1.6s -> floor = 1s
const tSubSecond = new Date('2026-12-31T16:59:59.500Z'); // còn 0.5s -> floor = 0s -> no-store
check(
  'Giây sát nửa đêm VN: 23:59:58.400+07:00 trả max-age=1; 23:59:59.500+07:00 trả no-store',
  publicCacheHeaderDenNuaDemVN(86400, 3600, tLast1s) === 'public, max-age=1' &&
    publicCacheHeaderDenNuaDemVN(86400, 3600, tSubSecond) === 'no-store',
  {
    last1s: publicCacheHeaderDenNuaDemVN(86400, 3600, tLast1s),
    subSec: publicCacheHeaderDenNuaDemVN(86400, 3600, tSubSecond),
  },
);

// ── 3. Tích hợp handler HTTP: /api/tax, /api/dataset, /api/notes, /api/search ──
const savedApiToken = process.env.HS_API_TOKEN;
const savedServiceTokens = process.env.HS_SERVICE_TOKENS;
process.env.HS_API_TOKEN = 'test-api-token-pha0';
process.env.HS_SERVICE_TOKENS = 'erp:test-erp-key,cong-oz:test-cong-key';

try {
  // 3a. Lượt khuyết danh /api/tax kèm Origin bên thứ ba lúc 23:40:00+07:00 (còn 1200s)
  await withFakeNow('2026-12-31T16:40:00.000Z', () => {
    const res = mkRes();
    taxHandler(
      { method: 'GET', headers: { origin: 'https://third-party-agent.example' }, query: { hs: '39261000' } },
      res,
    );
    check(
      'GET /api/tax khuyết danh lúc 23:40+07:00: 200, CORS="*", không Vary Origin, Cache-Control="public, max-age=1200", Cache-Tag có hs-tax-3926',
      res._s === 200 &&
        res.headers['Access-Control-Allow-Origin'] === '*' &&
        res.headers.Vary === undefined &&
        res.headers['Cache-Control'] === 'public, max-age=1200' &&
        res.headers['Cache-Tag'] === 'hs-public-data, hs-tax, hs-tax-3926' &&
        res._j?.vatReduction?.rate === '8',
      { status: res._s, headers: res.headers, vat: res._j?.vatReduction },
    );
  });

  // 3b. Lượt /api/tax ngay lúc 00:00:01+07:00 ngày 01/01/2027 (2026-12-31T17:00:01Z)
  await withFakeNow('2026-12-31T17:00:01.000Z', () => {
    const res = mkRes();
    taxHandler({ method: 'GET', headers: {}, query: { hs: '39261000' } }, res);
    check(
      'GET /api/tax lúc 00:00:01+07:00 ngày 01/01/2027: vatReduction.rate đã lật sang "10" và max-age=86399',
      res._s === 200 &&
        res._j?.vatReduction?.rate === '10' &&
        res._j?.vatReduction?.eligible === false &&
        res.headers['Cache-Control'] === 'public, max-age=86399',
      { headers: res.headers, vat: res._j?.vatReduction },
    );
  });

  // 3c. Lượt /api/tax CÓ Authorization: bắt buộc private, no-store, bỏ Cache-Tag, CORS không trả '*' cho Origin lạ
  {
    const res = mkRes();
    taxHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer test-erp-key', origin: 'https://untrusted.example' },
        query: { hs: '39261000' },
      },
      res,
    );
    check(
      'GET /api/tax có Authorization: buộc Cache-Control="private, no-store", không Cache-Tag, không mở CORS "*" cho Origin lạ',
      res._s === 200 &&
        res.headers['Cache-Control'] === 'private, no-store' &&
        res.headers['Cache-Tag'] === undefined &&
        res.headers['Access-Control-Allow-Origin'] !== '*',
      res.headers,
    );
  }

  // 3d. Lượt /api/dataset trên resource công khai (chapters, products, precedents) khi CÓ Authorization vs KHUYẾT DANH
  for (const [resource, extraQuery] of [
    ['chapters', {}],
    ['products', { hs: '84021219' }],
    ['precedents', { hs: '84137090' }],
    ['policy_procedures', {}],
  ]) {
    const resAnon = mkRes();
    await datasetHandler(
      { method: 'GET', headers: { origin: 'https://viewer.example' }, query: { resource, ...extraQuery } },
      resAnon,
    );
    check(
      `GET /api/dataset?resource=${resource} khuyết danh: CORS="*", có Cache-Tag="hs-public-data", Cache-Control public`,
      resAnon._s === 200 &&
        resAnon.headers['Access-Control-Allow-Origin'] === '*' &&
        resAnon.headers['Cache-Tag'] === 'hs-public-data' &&
        String(resAnon.headers['Cache-Control'] || '').startsWith('public, max-age='),
      resAnon.headers,
    );

    const resAuth = mkRes();
    await datasetHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer test-erp-key', origin: 'https://app.uythacnhapkhau.com' },
        query: { resource, ...extraQuery },
      },
      resAuth,
    );
    check(
      `GET /api/dataset?resource=${resource} có Authorization: KHÔNG bị ghi đè public, giữ cứng "private, no-store" và không có Cache-Tag`,
      resAuth._s === 200 &&
        resAuth.headers['Cache-Control'] === 'private, no-store' &&
        resAuth.headers['Cache-Tag'] === undefined &&
        resAuth.headers['Access-Control-Allow-Origin'] === 'https://app.uythacnhapkhau.com',
      resAuth.headers,
    );
  }

  // 3e. Resource KÍN qua requireAuth (admin_overview, phai_doc) → private, no-store
  for (const [resource, extraQuery] of [
    ['admin_overview', {}],
    ['phai_doc', { hs: '761610' }],
  ]) {
    const resPriv = mkRes();
    await datasetHandler(
      {
        method: 'GET',
        headers: { authorization: 'Bearer test-erp-key', origin: 'https://untrusted.example' },
        query: { resource, ...extraQuery },
      },
      resPriv,
    );
    check(
      `Resource KÍN dataset?resource=${resource} có Bearer hợp lệ: Cache-Control="private, no-store", không Cache-Tag, CORS không "*"`,
      resPriv._s === 200 &&
        resPriv.headers['Cache-Control'] === 'private, no-store' &&
        resPriv.headers['Cache-Tag'] === undefined &&
        resPriv.headers['Access-Control-Allow-Origin'] !== '*',
      { status: resPriv._s, headers: resPriv.headers },
    );
  }

  // 3f. Đường không đệm biên: /api/search, dataset?resource=demand, và dataset?resource=legal_status khi có mã văn bản miss
  {
    const resSearch = mkRes();
    searchHandler(
      { method: 'GET', headers: { origin: 'https://third-party.example' }, query: { q: 'máy bơm nước' } },
      resSearch,
    );
    check(
      'GET /api/search khuyết danh: mở CORS="*" cho trình duyệt nhưng giữ Cache-Control="no-store" và không gắn Cache-Tag',
      resSearch._s === 200 &&
        resSearch.headers['Access-Control-Allow-Origin'] === '*' &&
        resSearch.headers['Cache-Control'] === 'no-store' &&
        resSearch.headers['Cache-Tag'] === undefined,
      resSearch.headers,
    );

    const resDemand = mkRes();
    await datasetHandler({ method: 'GET', headers: {}, query: { resource: 'demand' } }, resDemand);
    check(
      'GET /api/dataset?resource=demand: giữ Cache-Control="no-store" và không gắn Cache-Tag',
      resDemand._s === 200 &&
        resDemand.headers['Cache-Control'] === 'no-store' &&
        resDemand.headers['Cache-Tag'] === undefined,
      resDemand.headers,
    );

    const resMiss = mkRes();
    await datasetHandler(
      { method: 'GET', headers: {}, query: { resource: 'legal_status', so: '99999/9999/VB-KHONG-TON-TAI-PHA0' } },
      resMiss,
    );
    check(
      'GET /api/dataset?resource=legal_status khi found:false: ép Cache-Control="no-store" và xoá Cache-Tag để bảo toàn ghiMissSoHieu',
      resMiss._s === 200 &&
        resMiss._j?.items?.[0]?.found === false &&
        resMiss.headers['Cache-Control'] === 'no-store' &&
        resMiss.headers['Cache-Tag'] === undefined,
      { headers: resMiss.headers, body: resMiss._j },
    );
  }

  // 3g. /api/notes khuyết danh kèm Origin bên thứ ba: CORS="*" + Cache-Tag="hs-public-data"
  {
    const resNotes = mkRes();
    notesHandler(
      { method: 'GET', headers: { origin: 'https://docs-reader.example' }, query: { chapter: '84' } },
      resNotes,
    );
    check(
      'GET /api/notes?chapter=84 khuyết danh: 200, CORS="*", Cache-Tag="hs-public-data"',
      resNotes._s === 200 &&
        resNotes.headers['Access-Control-Allow-Origin'] === '*' &&
        resNotes.headers['Cache-Tag'] === 'hs-public-data',
      resNotes.headers,
    );
  }

  // 3h. Kiểm toán vòng 2: tariff, ho-so-ma, feedback có Origin lạ + Authorization KHÔNG trả CORS="*", kể cả OPTIONS preflight
  for (const [label, fn, reqObj] of [
    ['GET /api/tariff?op=versions', tariffHandler, { method: 'GET', headers: { authorization: 'Bearer test-erp-key', origin: 'https://evil.example' }, query: { op: 'versions' } }],
    ['GET /api/ho-so-ma?ma=76051910', hoSoMaHandler, { method: 'GET', url: '/api/ho-so-ma?ma=76051910', headers: { authorization: 'Bearer test-erp-key', origin: 'https://evil.example' }, query: { ma: '76051910' } }],
    ['GET /api/feedback', feedbackHandler, { method: 'GET', headers: { authorization: 'Bearer test-erp-key', origin: 'https://evil.example' }, query: {} }],
    ['OPTIONS /api/tariff preflight có authorization', tariffHandler, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-headers': 'content-type, authorization' }, query: {} }],
  ]) {
    const r = mkRes();
    await fn(reqObj, r);
    check(
      `${label}: không trả Access-Control-Allow-Origin="*" cho Origin lạ`,
      r.headers['Access-Control-Allow-Origin'] !== '*',
      r.headers,
    );
  }

  // 3i. /api/so-tay-questions: có Authorization giữ private, no-store; khuyết danh lúc 23:50+07:00 kẹp max-age=600
  {
    const rAuth = mkRes();
    await soTayQuestionsHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer test-erp-key', origin: 'https://evil.example' },
        body: { hs: '8481' },
      },
      rAuth,
    );
    check(
      'POST /api/so-tay-questions có Authorization: giữ cứng Cache-Control="private, no-store" và CORS không "*"',
      rAuth._s === 200 &&
        rAuth.headers['Cache-Control'] === 'private, no-store' &&
        rAuth.headers['Access-Control-Allow-Origin'] !== '*',
      rAuth.headers,
    );

    await withFakeNow('2026-12-31T16:50:00.000Z', async () => {
      const rAnon = mkRes();
      await soTayQuestionsHandler({ method: 'POST', headers: {}, body: { hs: '8481' } }, rAnon);
      check(
        'POST /api/so-tay-questions khuyết danh lúc 23:50+07:00: kẹp Cache-Control="public, max-age=600" (bỏ SWR)',
        rAnon._s === 200 && rAnon.headers['Cache-Control'] === 'public, max-age=600',
        rAnon.headers,
      );
    });
  }

  // 3j. requireAuthOrPublicLlm có Authorization: đặt private, no-store, Vary, gỡ Cache-Tag, khóa CORS
  {
    const rLlm = mkRes();
    rLlm.setHeader('Cache-Tag', 'hs-public-data');
    const blocked = requireAuthOrPublicLlm(
      { method: 'POST', headers: { authorization: 'Bearer test-erp-key', origin: 'https://evil.example' } },
      rLlm,
    );
    check(
      'requireAuthOrPublicLlm có Authorization: cho qua (blocked=false) nhưng đặt private, no-store, gỡ Cache-Tag, khóa CORS',
      blocked === false &&
        rLlm.headers['Cache-Control'] === 'private, no-store' &&
        rLlm.headers['Cache-Tag'] === undefined &&
        rLlm.headers.Vary === 'Authorization, Origin' &&
        rLlm.headers['Access-Control-Allow-Origin'] !== '*',
      rLlm.headers,
    );
  }

  // 3k. dataset kg_stats / products?stats=1 xoá Cache-Tag; products / data_quality kẹp nửa đêm VN; /api/tax 400/404 trả no-store
  await withFakeNow('2026-12-31T16:50:00.000Z', async () => {
    const rKg = mkRes();
    await datasetHandler({ method: 'GET', headers: {}, query: { resource: 'kg_stats' } }, rKg);
    check(
      'dataset?resource=kg_stats khuyết danh: Cache-Control="private, max-age=3600" và không sót Cache-Tag',
      rKg._s === 200 && rKg.headers['Cache-Control'] === 'private, max-age=3600' && rKg.headers['Cache-Tag'] === undefined,
      rKg.headers,
    );

    const rProdStats = mkRes();
    await datasetHandler({ method: 'GET', headers: {}, query: { resource: 'products', stats: '1' } }, rProdStats);
    check(
      'dataset?resource=products&stats=1 khuyết danh: Cache-Control="private, max-age=3600" và không sót Cache-Tag',
      rProdStats._s === 200 &&
        rProdStats.headers['Cache-Control'] === 'private, max-age=3600' &&
        rProdStats.headers['Cache-Tag'] === undefined,
      rProdStats.headers,
    );

    const rProd = mkRes();
    await datasetHandler({ method: 'GET', headers: {}, query: { resource: 'products', hs: '84021219' } }, rProd);
    check(
      'dataset?resource=products lúc 23:50+07:00: kẹp Cache-Control="public, max-age=600" không tràn qua nửa đêm VN',
      rProd._s === 200 && rProd.headers['Cache-Control'] === 'public, max-age=600',
      rProd.headers,
    );

    const rTax400 = mkRes();
    taxHandler({ method: 'GET', headers: {}, query: { name: 'thép tấm' } }, rTax400);
    const rTax404 = mkRes();
    taxHandler({ method: 'GET', headers: {}, query: { hs: '99999999', name: 'thép tấm' } }, rTax404);
    check(
      'GET /api/tax lỗi 400/404 kèm name/purpose: ép Cache-Control="no-store" và gỡ Cache-Tag',
      rTax400._s === 400 &&
        rTax400.headers['Cache-Control'] === 'no-store' &&
        rTax400.headers['Cache-Tag'] === undefined &&
        rTax404._s === 404 &&
        rTax404.headers['Cache-Control'] === 'no-store' &&
        rTax404.headers['Cache-Tag'] === undefined,
      { r400: rTax400.headers, r404: rTax404.headers },
    );
  });

  // 3l. Chặn tuyệt đối Cache-Control: public, Cache-Tag và ETag trên mọi lỗi 4xx/5xx (#1830 Pha 1)
  for (const [label, fn, reqBase, expectedStatus] of [
    ['GET /api/dataset?resource=precedents (400 thiếu hs/q)', datasetHandler, { method: 'GET', query: { resource: 'precedents' } }, 400],
    ['GET /api/dataset?resource=precedents&q=ab (400 q quá ngắn)', datasetHandler, { method: 'GET', query: { resource: 'precedents', q: 'ab' } }, 400],
    ['GET /api/dataset?resource=products&hs=sai (400 hs sai sau datCacheCongKhai)', datasetHandler, { method: 'GET', query: { resource: 'products', hs: 'sai' } }, 400],
    ['GET /api/dataset?resource=hs_tree (400 thiếu hs)', datasetHandler, { method: 'GET', query: { resource: 'hs_tree' } }, 400],
    ['GET /api/dataset?resource=hs_tree&hs=123 (400 hs sai)', datasetHandler, { method: 'GET', query: { resource: 'hs_tree', hs: '123' } }, 400],
    ['GET /api/notes (400 thiếu tham số)', notesHandler, { method: 'GET', query: {} }, 400],
  ]) {
    const rAnon = mkRes();
    await fn({ ...reqBase, headers: {} }, rAnon);
    check(
      `${label} khuyết danh: ${expectedStatus}, Cache-Control="no-store", không Cache-Tag, không ETag`,
      rAnon._s === expectedStatus &&
        rAnon.headers['Cache-Control'] === 'no-store' &&
        rAnon.headers['Cache-Tag'] === undefined &&
        rAnon.headers.ETag === undefined,
      { status: rAnon._s, headers: rAnon.headers },
    );

    const rAuth = mkRes();
    await fn({ ...reqBase, headers: { authorization: 'Bearer test-erp-key' } }, rAuth);
    check(
      `${label} có Authorization: ${expectedStatus}, Cache-Control="private, no-store", không Cache-Tag, không ETag`,
      rAuth._s === expectedStatus &&
        rAuth.headers['Cache-Control'] === 'private, no-store' &&
        rAuth.headers['Cache-Tag'] === undefined &&
        rAuth.headers.ETag === undefined,
      { status: rAuth._s, headers: rAuth.headers },
    );
  }

  // Lớp bảo vệ idempotent trong requireAuthUnlessPublic: chặn setHeader public/Cache-Tag/ETag sau khi đã set status lỗi
  {
    const rGuard = mkRes();
    requireAuthUnlessPublic({ method: 'GET', headers: {} }, rGuard, { endpoint: 'dataset', resource: 'precedents' });
    requireAuthUnlessPublic({ method: 'GET', headers: {} }, rGuard, { endpoint: 'dataset', resource: 'precedents' });
    rGuard.setHeader('ETag', '"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"');
    rGuard.status(500);
    rGuard.setHeader('Cache-Control', 'public, max-age=3600');
    rGuard.setHeader('Cache-Tag', 'hs-public-data');
    rGuard.setHeader('ETag', '"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"');
    rGuard.json({ error: 'boom' });
    check(
      'requireAuthUnlessPublic guard trên 500: gỡ và chặn gắn lại Cache-Control public, Cache-Tag, ETag',
      rGuard._s === 500 &&
        rGuard._publicCacheErrorGuard === true &&
        rGuard.headers['Cache-Control'] === 'no-store' &&
        rGuard.headers['Cache-Tag'] === undefined &&
        rGuard.headers.ETag === undefined,
      rGuard.headers,
    );
  }

  // POST /api/so-tay-questions lỗi 400 thiếu hs qua server.js (khuyết danh -> no-store; có Authorization -> private, no-store)
  {
    const savedLog = process.env.HS_ACCESS_LOG;
    process.env.HS_ACCESS_LOG = '0';
    const srv = createServer();
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${srv.address().port}`;
    try {
      const rPostAnon = await fetch(`${base}/api/so-tay-questions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      check(
        'POST /api/so-tay-questions (400 thiếu hs) khuyết danh: Cache-Control="no-store", không Cache-Tag, không ETag',
        rPostAnon.status === 400 &&
          rPostAnon.headers.get('cache-control') === 'no-store' &&
          rPostAnon.headers.get('cache-tag') === null &&
          rPostAnon.headers.get('etag') === null,
        {
          status: rPostAnon.status,
          cc: rPostAnon.headers.get('cache-control'),
          tag: rPostAnon.headers.get('cache-tag'),
          etag: rPostAnon.headers.get('etag'),
        },
      );

      const rPostAuth = await fetch(`${base}/api/so-tay-questions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer test-erp-key' },
        body: JSON.stringify({}),
      });
      check(
        'POST /api/so-tay-questions (400 thiếu hs) có Authorization: Cache-Control="private, no-store", không Cache-Tag, không ETag',
        rPostAuth.status === 400 &&
          rPostAuth.headers.get('cache-control') === 'private, no-store' &&
          rPostAuth.headers.get('cache-tag') === null &&
          rPostAuth.headers.get('etag') === null,
        {
          status: rPostAuth.status,
          cc: rPostAuth.headers.get('cache-control'),
          tag: rPostAuth.headers.get('cache-tag'),
          etag: rPostAuth.headers.get('etag'),
        },
      );
    } finally {
      srv.close();
      if (savedLog === undefined) delete process.env.HS_ACCESS_LOG;
      else process.env.HS_ACCESS_LOG = savedLog;
    }
  }

  // Tài liệu Pha 1 Cloudflare đã đồng bộ đường dẫn "/api/gir" trong biểu thức Cache Rule
  {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const docVanHanh = fs.readFileSync(path.join(repoRoot, 'docs', 'van-hanh', 'pha-1-cloudflare-cache-rule.md'), 'utf8');
    const docYeuCau = fs.readFileSync(
      path.join(repoRoot, 'docs', 'viec', 'yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md'),
      'utf8',
    );
    check(
      'Biểu thức Cloudflare Pha 1 ở cả 2 tài liệu vận hành/yêu cầu đều chứa "/api/gir"',
      docVanHanh.includes('"/api/gir"') && docYeuCau.includes('"/api/gir"'),
    );
  }
} finally {
  if (savedApiToken === undefined) delete process.env.HS_API_TOKEN;
  else process.env.HS_API_TOKEN = savedApiToken;
  if (savedServiceTokens === undefined) delete process.env.HS_SERVICE_TOKENS;
  else process.env.HS_SERVICE_TOKENS = savedServiceTokens;
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
