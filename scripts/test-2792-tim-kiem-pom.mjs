#!/usr/bin/env node
/**
 * Kiểm thử hồi quy Issue #2792 mục 3:
 *   1. lib/search-query-expand.js khớp theo ranh giới từ — chặn khớp chuỗi con
 *      ("ac" trong "polyacetal"/"vacuum"/"giác"/"220VAC", "HP" trong "1.5HP"),
 *      giữ khớp số nhiều tiếng Anh ("pumps" -> "pump") và từ đứng độc lập ("sửa ac văn phòng").
 *   2. data/trade-synonyms.json bổ sung 3 mục nhựa POM / polyacetal (tấm, thanh, hạt nguyên sinh)
 *      kèm excludeIfAny chặn "pom pom" / "quả bông".
 *   3. Handler GET /api/search?q=tấm+nhựa+polyacetal+POM&limit=8 trả 200, top 1 = 39209931,
 *      không còn mã nhiễu 8418* / 9021* / 3808*.
 */
import './test-isolate-data.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { expandSearchQuery } = require(join(ROOT, 'lib', 'search-query-expand.js'));
const { searchCandidates } = require(join(ROOT, 'lib', 'search-utils.js'));
const { lookupTradeTerms } = require(join(ROOT, 'lib', 'trade-synonyms.js'));
const searchHandler = require(join(ROOT, 'api', 'search.js'));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    const msg = detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`;
    console.log(`FAIL ${name}${msg}`);
  }
}

// ── 1. expandSearchQuery: chặn khớp chuỗi con, giữ ranh giới từ & số nhiều tiếng Anh ─────────
for (const q of [
  'tấm nhựa polyacetal POM',
  'polyacetal sheet',
  'vacuum pad',
  'giác hút chân không',
  '220VAC',
]) {
  const res = expandSearchQuery(q);
  const hitAc = (res.expansionSources || []).some((s) => s.type === 'english' && s.term === 'ac');
  const hasDieuHoa = String(res.query || '').toLowerCase().includes('máy điều hòa');
  check(
    `expandSearchQuery("${q}") không khớp term "ac" và không kéo "máy điều hòa"`,
    !hitAc && !hasDieuHoa,
    { sources: res.expansionSources, query: res.query },
  );
}

{
  const resAc = expandSearchQuery('sửa ac văn phòng');
  check(
    'expandSearchQuery("sửa ac văn phòng") vẫn khớp term "ac"',
    (resAc.expansionSources || []).some((s) => s.type === 'english' && s.term === 'ac'),
    resAc.expansionSources,
  );

  const resPumps = expandSearchQuery('centrifugal pumps');
  check(
    'expandSearchQuery("centrifugal pumps") vẫn khớp số nhiều term "pump"',
    (resPumps.expansionSources || []).some((s) => s.type === 'english' && s.term === 'pump'),
    resPumps.expansionSources,
  );

  const resHp = expandSearchQuery('máy bơm 1.5HP');
  check(
    'expandSearchQuery("máy bơm 1.5HP") không khớp hãng "HP"',
    !(resHp.expansionSources || []).some((s) => s.type === 'brand' && s.term === 'HP'),
    resHp.expansionSources,
  );
}

// ── 2. searchCandidates: tấm / thanh / hạt nhựa POM & ca ngược pom pom ────────────────────────
{
  const sheet = searchCandidates('tấm nhựa polyacetal POM', { topCandidates: 8 }).map((c) => c.hsCode);
  check(
    'searchCandidates("tấm nhựa polyacetal POM") có 39209931 trong top 1–2',
    sheet.slice(0, 2).includes('39209931'),
    sheet,
  );
  check(
    'searchCandidates("tấm nhựa polyacetal POM") có 39071000 trong top 5',
    sheet.slice(0, 5).includes('39071000'),
    sheet,
  );
  check(
    'searchCandidates("tấm nhựa polyacetal POM") có 0 mã 8418*/9021*/3808* trong top 8',
    sheet.every((h) => !/^(8418|9021|3808)/.test(String(h || ''))),
    sheet,
  );
}

{
  const rod = searchCandidates('thanh nhựa POM 11x11x130mm', { topCandidates: 8 }).map((c) => c.hsCode);
  check(
    'searchCandidates("thanh nhựa POM 11x11x130mm") có 39169029 trong top 1–2',
    rod.slice(0, 2).includes('39169029'),
    rod,
  );
  check(
    'searchCandidates("thanh nhựa POM 11x11x130mm") có 39209931 trong top 5',
    rod.slice(0, 5).includes('39209931'),
    rod,
  );
}

{
  const resin = searchCandidates('hạt nhựa polyacetal nguyên sinh', { topCandidates: 8 }).map((c) => c.hsCode);
  check(
    'searchCandidates("hạt nhựa polyacetal nguyên sinh") có 39071000 ở top 1',
    resin[0] === '39071000',
    resin,
  );
}

{
  const negQuery = 'quả bông pom pom trang trí';
  const pomIds = new Set([
    'tam-nhua-pom-polyacetal',
    'thanh-nhua-pom-polyacetal',
    'nhua-pom-polyacetal-chung',
  ]);
  const trade = lookupTradeTerms(negQuery);
  check(
    'ca ngược "quả bông pom pom trang trí" bị excludeIfAny chặn, không khớp mục nhựa POM',
    !(trade.matches || []).some((m) => pomIds.has(m.entryId))
      && (trade.excluded || []).some((x) => x.entryId === 'nhua-pom-polyacetal-chung'),
    trade,
  );
  const negRes = searchCandidates(negQuery, { topCandidates: 8 });
  const pomCodes = new Set(['39071000', '39209931', '39169029']);
  const leakedFromTrade = negRes.filter((c) => pomCodes.has(c.hsCode) && (c.source === 'trade-synonyms' || c.tradeMatch));
  check(
    'ca ngược "quả bông pom pom trang trí" không đẩy 39071000/39209931/39169029 từ trade-synonyms',
    leakedFromTrade.length === 0 && negRes.every((c) => !pomCodes.has(c.hsCode)),
    negRes.map((c) => `${c.hsCode}:${c.source}`),
  );
}

// ── 3. Handler GET /api/search?q=tấm+nhựa+polyacetal+POM&limit=8 ──────────────────────────────
{
  const req = {
    method: 'GET',
    query: { q: 'tấm nhựa polyacetal POM', limit: '8' },
    headers: {},
  };
  let statusCode = 0;
  let payload = null;
  const res = {
    setHeader() {},
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      payload = data;
      return this;
    },
    end() {
      return this;
    },
  };

  await searchHandler(req, res);
  const results = Array.isArray(payload?.results) ? payload.results : [];
  const codes = results.map((r) => r.hsCode);
  check('GET /api/search?q=tấm+nhựa+polyacetal+POM&limit=8 trả status 200', statusCode === 200, statusCode);
  check(
    'GET /api/search trả results[0].hsCode === "39209931"',
    results[0]?.hsCode === '39209931',
    codes,
  );
  check(
    'GET /api/search không trả mã nhiễu 8418*/9021*/3808*',
    results.length > 0 && codes.every((h) => !/^(8418|9021|3808)/.test(String(h || ''))),
    codes,
  );
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
