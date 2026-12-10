#!/usr/bin/env node
/**
 * Kiểm thử hồi quy Issue #2792 mục 3:
 *   1. lib/search-query-expand.js khớp theo ranh giới từ — chặn khớp chuỗi con
 *      ("ac" trong "polyacetal"/"vacuum"/"giác"/"220VAC", "HP" trong "1.5HP"),
 *      giữ khớp số nhiều tiếng Anh ("pumps" -> "pump") và từ đứng độc lập ("sửa ac văn phòng").
 *   2. data/trade-synonyms.json bổ sung 3 mục nhựa POM / polyacetal (tấm 39209931/39219041,
 *      thanh 39169029, dạng nguyên sinh 39071000) — chặn hồi quy thành phẩm POM
 *      (bánh răng, vòng đệm, khóa hãm, chốt cài), chặn tấm xốp và chặn "pom pom".
 *   3. Handler GET /api/search?q=tấm+nhựa+polyacetal+POM&limit=8 trả 200, top 1 = 39209931,
 *      có 39219041 (không có 39219090), không còn mã nhiễu 8418* / 9021* / 3808*.
 */
import './test-isolate-data.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { expandSearchQuery } = require(join(ROOT, 'lib', 'search-query-expand.js'));
const {
  translateToVi,
  getBrandHint,
  getCategoryHint,
  glossaryExpansionTerms,
} = require(join(ROOT, 'lib', 'glossary.js'));
const {
  detectMaterials,
  materialExpansionTerms,
} = require(join(ROOT, 'lib', 'material-taxonomy.js'));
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

// ── 2. searchCandidates: tấm / thanh / hạt nhựa POM dạng nguyên sinh ──────────────────────────
{
  const sheet = searchCandidates('tấm nhựa polyacetal POM', { topCandidates: 8 }).map((c) => c.hsCode);
  check(
    'searchCandidates("tấm nhựa polyacetal POM") có #1 là 39209931',
    sheet[0] === '39209931',
    sheet,
  );
  check(
    'searchCandidates("tấm nhựa polyacetal POM") có 39219041 và không có 39219090',
    sheet.includes('39219041') && !sheet.includes('39219090'),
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
    'searchCandidates("thanh nhựa POM 11x11x130mm") có #1 là 39169029',
    rod[0] === '39169029',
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
    'searchCandidates("hạt nhựa polyacetal nguyên sinh") có #1 là 39071000',
    resin[0] === '39071000',
    resin,
  );
}

// ── 3. Ca ngược: thành phẩm nhựa POM, tấm xốp, quả bông pom pom không bị đè ───────────────────
const POM_CODES = new Set(['39071000', '39209931', '39169029']);

{
  const gear = searchCandidates('bánh răng nhựa POM', { topCandidates: 8 }).map((c) => c.hsCode);
  const gearTrade = lookupTradeTerms('bánh răng nhựa POM');
  check(
    'ca ngược "bánh răng nhựa POM": #1 vẫn thuộc 8483* (không bị 39071000 chiếm top 1)',
    String(gear[0] || '').startsWith('8483') && gear[0] !== '39071000' && (gearTrade.matches || []).length === 0,
    { top: gear, trade: gearTrade.matches },
  );

  const washer = searchCandidates('vòng đệm nhựa POM', { topCandidates: 8 }).map((c) => c.hsCode);
  const washerTrade = lookupTradeTerms('vòng đệm nhựa POM');
  check(
    'ca ngược "vòng đệm nhựa POM": #1 vẫn thuộc 3926* (không bị 39071000 đẩy xuống)',
    String(washer[0] || '').startsWith('3926') && washer[0] !== '39071000' && (washerTrade.matches || []).length === 0,
    { top: washer, trade: washerTrade.matches },
  );
}

for (const q of ['khóa hãm nhựa POM', 'chốt cài nhựa POM']) {
  const trade = lookupTradeTerms(q);
  const res = searchCandidates(q, { topCandidates: 8 }).map((c) => c.hsCode);
  check(
    `ca ngược "${q}": lookupTradeTerms matches rỗng và không đẩy 39071000/39209931/39169029`,
    (trade.matches || []).length === 0 && res.every((h) => !POM_CODES.has(h)),
    { matches: trade.matches, top: res },
  );
}

for (const q of ['tấm nhựa POM xốp', 'tấm nhựa POM foam', 'tấm nhựa POM cellular']) {
  const trade = lookupTradeTerms(q);
  const res = searchCandidates(q, { topCandidates: 8 }).map((c) => c.hsCode);
  check(
    `ca ngược "${q}": bị excludeIfAny chặn (matches rỗng, không bơm 39071000/39209931)`,
    (trade.matches || []).length === 0
      && (trade.excluded || []).some((x) => x.entryId === 'tam-nhua-pom-polyacetal')
      && !res.includes('39071000')
      && !res.includes('39209931'),
    { matches: trade.matches, excluded: trade.excluded, top: res },
  );
}

{
  const negQuery = 'quả bông pom pom trang trí';
  const trade = lookupTradeTerms(negQuery);
  const negRes = searchCandidates(negQuery, { topCandidates: 8 });
  check(
    'ca ngược "quả bông pom pom trang trí": matches rỗng và không đẩy 39071000/39209931/39169029',
    (trade.matches || []).length === 0 && negRes.every((c) => !POM_CODES.has(c.hsCode)),
    { matches: trade.matches, top: negRes.map((c) => `${c.hsCode}:${c.source}`) },
  );

  const mixedPrimary = lookupTradeTerms('hạt nhựa POM đúc bánh răng');
  check(
    'ca ngược "hạt nhựa POM đúc bánh răng": excludeIfAny chặn mục nguyên sinh khi có "bánh răng"',
    (mixedPrimary.matches || []).length === 0
      && (mixedPrimary.excluded || []).some((x) => x.entryId === 'nhua-pom-polyacetal-nguyen-sinh'),
    mixedPrimary,
  );
}

// ── 4. Handler GET /api/search?q=tấm+nhựa+polyacetal+POM&limit=8 ──────────────────────────────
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
    'GET /api/search có 39219041 và không có 39219090',
    codes.includes('39219041') && !codes.includes('39219090'),
    codes,
  );
  check(
    'GET /api/search không trả mã nhiễu 8418*/9021*/3808*',
    results.length > 0 && codes.every((h) => !/^(8418|9021|3808)/.test(String(h || ''))),
    codes,
  );
}

// ── 5. Hồi quy tối ưu #1830 P1a: khóa Object.keys, chỉ mục ngược, cô lập đột biến, ngưỡng CI ──
{
  const EXPECTED_KEYS = [
    'original',
    'translatedQuery',
    'query',
    'keywordTokens',
    'headingHints',
    'expansionSources',
    'materialsDetected',
    'preferChapterPrefixes',
  ];
  const EXPECTED_EMPTY_KEYS = ['original', 'query', 'keywordTokens', 'expansionSources'];

  const rawUntrimmed = '  ống nhựa PVC Samsung Inverter  ';
  const rawTrimmed = 'ống nhựa PVC Samsung Inverter';
  const resUntrimmed = expandSearchQuery(rawUntrimmed);
  const resTrimmed = expandSearchQuery(rawTrimmed);
  const keysUntrimmed = Object.keys(resUntrimmed);
  const keysTrimmed = Object.keys(resTrimmed);
  check(
    'expandSearchQuery giữ đúng thứ tự Object.keys và giá trị original chưa trim khi trúng đệm',
    JSON.stringify(keysUntrimmed) === JSON.stringify(EXPECTED_KEYS)
      && JSON.stringify(keysTrimmed) === JSON.stringify(EXPECTED_KEYS)
      && resUntrimmed.original === rawUntrimmed
      && resTrimmed.original === rawTrimmed
      && resUntrimmed.translatedQuery === resTrimmed.translatedQuery
      && resUntrimmed.query === resTrimmed.query
      && JSON.stringify(resUntrimmed.expansionSources) === JSON.stringify(resTrimmed.expansionSources),
    { keysUntrimmed, orig1: resUntrimmed.original, orig2: resTrimmed.original },
  );

  const resNoTrans = expandSearchQuery('  tấm nhựa polyacetal POM  ');
  check(
    'expandSearchQuery giữ khóa translatedQuery = undefined khi không có bản dịch và bảo toàn original',
    JSON.stringify(Object.keys(resNoTrans)) === JSON.stringify(EXPECTED_KEYS)
      && Object.prototype.hasOwnProperty.call(resNoTrans, 'translatedQuery')
      && resNoTrans.translatedQuery === undefined
      && resNoTrans.original === '  tấm nhựa polyacetal POM  ',
    { keys: Object.keys(resNoTrans), translatedQuery: resNoTrans.translatedQuery, original: resNoTrans.original },
  );

  const resUndef = expandSearchQuery(undefined);
  const resNull = expandSearchQuery(null);
  const resBlank = expandSearchQuery('   ');
  check(
    'expandSearchQuery xử lý undefined / null / khoảng trắng đúng 4 khóa và giữ nguyên original',
    JSON.stringify(Object.keys(resUndef)) === JSON.stringify(EXPECTED_EMPTY_KEYS)
      && resUndef.original === undefined
      && resUndef.query === ''
      && JSON.stringify(Object.keys(resNull)) === JSON.stringify(EXPECTED_EMPTY_KEYS)
      && resNull.original === null
      && JSON.stringify(Object.keys(resBlank)) === JSON.stringify(EXPECTED_EMPTY_KEYS)
      && resBlank.original === '   ',
    { resUndef, resNull, resBlank },
  );
}

{
  const resEs = expandSearchQuery('plastic boxes and switches');
  const enEsTerms = new Set(resEs.expansionSources.filter((s) => s.type === 'english').map((s) => s.term));
  check(
    'expandSearchQuery chỉ mục ngược khớp đúng số nhiều tiếng Anh -es (plastic box, switch)',
    enEsTerms.has('plastic box') && enEsTerms.has('plastic') && enEsTerms.has('switch'),
    [...enEsTerms],
  );

  const resMulti = expandSearchQuery('washing machines and hydraulic pumps');
  const enMultiTerms = new Set(resMulti.expansionSources.filter((s) => s.type === 'english').map((s) => s.term));
  check(
    'expandSearchQuery chỉ mục ngược khớp đúng cụm đa từ tiếng Anh số nhiều -s',
    enMultiTerms.has('washing machine') && enMultiTerms.has('hydraulic pump') && enMultiTerms.has('pump'),
    [...enMultiTerms],
  );

  const resBrand = expandSearchQuery('bộ phát wifi TP-Link và bột giặt P&G');
  const brandTerms = new Set(resBrand.expansionSources.filter((s) => s.type === 'brand').map((s) => s.term));
  const vnTerms = new Set(resBrand.expansionSources.filter((s) => s.type === 'vn_synonym').map((s) => s.term));
  const glTerms = new Set(resBrand.expansionSources.filter((s) => s.type === 'glossary').map((s) => s.term));
  check(
    'expandSearchQuery khớp đồng thời từ điển Việt, hãng có dấu câu (TP-Link, P&G) và glossary (Wi-Fi)',
    brandTerms.has('TP-Link') && brandTerms.has('P&G') && vnTerms.has('bột giặt') && glTerms.has('Wi-Fi'),
    resBrand.expansionSources,
  );

  const tr1 = translateToVi('máy giặt LG 8kg Inverter unlocked');
  const tr2 = translateToVi('máy giặt LG 8kg Inverter unlocked');
  check(
    'translateToVi dịch đúng thuật ngữ glossary và nhất quán giữa lần lạnh và lần trúng đệm',
    tr1 === 'máy giặt LG 8kg biến tần chưa khóa mạng' && tr2 === tr1,
    { tr1, tr2 },
  );
}

{
  // Cách ly đột biến: expandSearchQuery
  const qIso = 'ống nhựa PVC Samsung Inverter';
  const e1 = expandSearchQuery(qIso);
  const snapE1 = JSON.stringify(e1);
  e1.keywordTokens.push('MUT_KW');
  e1.headingHints.push('0000');
  e1.preferChapterPrefixes.push('00');
  if (e1.expansionSources.length > 0) e1.expansionSources[0].term = 'MUT_SRC';
  const matSrc = e1.expansionSources.find((s) => s.type === 'material');
  if (matSrc && Array.isArray(matSrc.hsHints)) matSrc.hsHints.push('0000');
  e1.expansionSources.push({ type: 'fake', term: 'fake' });
  if (e1.materialsDetected.length > 0) {
    e1.materialsDetected[0].material = 'MUT_MAT';
    e1.materialsDetected[0].hsHints.push('0000');
  }
  const e2 = expandSearchQuery(qIso);
  check(
    'cách ly đột biến bộ đệm expandSearchQuery (mảng con, expansionSources, materialsDetected, hsHints)',
    JSON.stringify(e2) === snapE1
      && e2.keywordTokens !== e1.keywordTokens
      && !e2.keywordTokens.includes('MUT_KW')
      && !e2.headingHints.includes('0000')
      && e2.materialsDetected.length > 0
      && !e2.materialsDetected[0].hsHints.includes('0000'),
    { e2 },
  );

  // Cách ly đột biến: detectMaterials và materialExpansionTerms
  const qMat = 'ống nhựa PVC thép không gỉ';
  const m1 = detectMaterials(qMat);
  const snapM1 = JSON.stringify(m1);
  m1[0].material = 'MUT_MAT';
  m1[0].hsHints.push('9999');
  m1.pop();
  const m2 = detectMaterials(qMat);
  check(
    'cách ly đột biến bộ đệm detectMaterials (đối tượng và mảng hsHints)',
    m2.length >= 2 && JSON.stringify(m2) === snapM1 && !m2[0].hsHints.includes('9999'),
    { m2 },
  );

  const me1 = materialExpansionTerms(qMat);
  const snapMe1 = JSON.stringify(me1);
  me1.terms.push('MUT_TERM');
  me1.preferChapterPrefixes.push('99');
  me1.materials[0].hsHints.push('9999');
  me1.materials.pop();
  const me2 = materialExpansionTerms(qMat);
  check(
    'cách ly đột biến materialExpansionTerms (materials, terms, preferChapterPrefixes)',
    JSON.stringify(me2) === snapMe1 && !me2.terms.includes('MUT_TERM'),
    { me2 },
  );

  // Cách ly đột biến: glossaryExpansionTerms, getBrandHint, getCategoryHint
  const qGl = 'máy giặt LG 8kg Inverter unlocked';
  const ge1 = glossaryExpansionTerms(qGl);
  const snapGe1 = JSON.stringify(ge1);
  ge1.push('MUT_GL');
  ge1[0] = 'MUT_FIRST';
  const ge2 = glossaryExpansionTerms(qGl);
  check(
    'cách ly đột biến bộ đệm glossaryExpansionTerms',
    ge2.length > 0 && JSON.stringify(ge2) === snapGe1 && ge2 !== ge1,
    { ge2 },
  );

  const bh1 = getBrandHint('iPhone 15 Pro Max');
  const snapBh1 = JSON.stringify(bh1);
  bh1.term = 'MUT_BRAND';
  bh1.hsHint = '000000';
  const bh2 = getBrandHint('iPhone 15 Pro Max');
  const bhNull1 = getBrandHint('sản phẩm không chứa nhãn hiệu nào');
  const bhNull2 = getBrandHint('sản phẩm không chứa nhãn hiệu nào');
  check(
    'cách ly đột biến bộ đệm getBrandHint (có kết quả và trả null)',
    bh2 !== null && JSON.stringify(bh2) === snapBh1 && bh2 !== bh1 && bhNull1 === null && bhNull2 === null,
    { bh2, bhNull1, bhNull2 },
  );

  const ch1 = getCategoryHint(qGl);
  const snapCh1 = JSON.stringify(ch1);
  ch1[0].term = 'MUT_CAT';
  ch1[0].category = 'MUT_CAT';
  ch1.pop();
  const ch2 = getCategoryHint(qGl);
  check(
    'cách ly đột biến bộ đệm getCategoryHint',
    ch2.length >= 2 && JSON.stringify(ch2) === snapCh1 && ch2 !== ch1,
    { ch2 },
  );
}

{
  // Ngưỡng tốc độ an toàn CI cho expandSearchQuery lạnh và ấm
  const baseQueries = [
    'máy bơm nước ly tâm 1.5HP',
    'tấm nhựa polyacetal POM nguyên sinh',
    'máy giặt Toshiba 8kg Inverter',
    'Samsung TV 55 inch màn hình LCD',
    'van điện từ khí nén 24VDC',
    'ống nhựa PVC chịu áp lực',
    'thép không gỉ inox 304 dạng cuộn',
    'washing machines industrial stainless steel',
    'hydraulic pumps and solenoid valves',
    'bộ phát wifi TP-Link chuẩn AC1200',
    'tủ lạnh side-by-side inverter Daikin',
    'giày thể thao Nike đế cao su',
    'xi lanh khí nén thân hợp kim nhôm',
    'nồi cơm điện tử Panasonic 1.8L',
    'động cơ điện xoay chiều 3 pha 51W',
    'bột giặt P&G hương hoa đóng túi',
    'plastic boxes and electric switches',
    'smartphone iPhone 15 Pro unlocked',
    'bàn nâng thủy lực công nghiệp',
    'quả bông pom pom trang trí nội thất',
  ];
  const coldInputs = baseQueries.map((q, i) => `${q} p1a-cold-${i}`);
  // Làm ấm JIT trước khi đo
  expandSearchQuery('máy bơm nước');
  const tCold0 = performance.now();
  for (let i = 0; i < coldInputs.length; i += 1) {
    expandSearchQuery(coldInputs[i]);
  }
  const coldMs = performance.now() - tCold0;

  const tWarm0 = performance.now();
  for (let r = 0; r < 5; r += 1) {
    for (let i = 0; i < coldInputs.length; i += 1) {
      expandSearchQuery(coldInputs[i]);
    }
  }
  const warmMs = performance.now() - tWarm0;

  const coldBudgetMs = process.env.CI ? 150 : 80;
  const warmBudgetMs = process.env.CI ? 50 : 25;
  check(
    `hiệu năng expandSearchQuery lạnh 20 câu (${coldMs.toFixed(2)} ms < ${coldBudgetMs} ms)`,
    coldMs < coldBudgetMs,
    { coldMs, coldBudgetMs, ci: Boolean(process.env.CI) },
  );
  check(
    `hiệu năng expandSearchQuery ấm 100 lượt (${warmMs.toFixed(2)} ms < ${warmBudgetMs} ms)`,
    warmMs < warmBudgetMs,
    { warmMs, warmBudgetMs, ci: Boolean(process.env.CI) },
  );
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
