#!/usr/bin/env node
/**
 * Hồi quy /api/search cho từ thông tục nhóm cần cẩu:
 *   - "xe cẩu" ↔ "xe cần cẩu", "cần trục" (8705.10.00, 8426)
 *   - "cẩu tự hành" ↔ "xe cần cẩu", "cần trục tự hành" (8705.10.00, 8426.41, 8426.49)
 *   - "cẩu tháp" ↔ "cần trục tháp" (8426.20.00)
 *   - "xe nâng hàng" → 8427
 *
 * Chứng minh trước/sau qua công tắc HS_TRADE_SYNONYMS=off vs mặc định (on),
 * kèm ca đối chứng không nhiễu và kiểm tra bất biến ADR-0005 (không tự chốt mã ở classify).
 */
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const searchHandler = require('../api/search.js');
const { searchCandidates } = require('../lib/search-utils.js');
const { filterLowConfidence } = require('../lib/search-low-confidence.js');
const { tradeClassifyHints, tradePreferredHs } = require('../lib/trade-classify-hints.js');
const { earlyExitChotTuTrade } = require('../lib/engine-loop.js');

let passed = 0;
let failed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    const msg = typeof detail === 'string' ? detail : JSON.stringify(detail);
    console.error(`FAIL ${name}${msg ? ` — ${msg.slice(0, 300)}` : ''}`);
  }
}

async function callGetSearch(q, limit = 10) {
  let statusCode = 200;
  let body = null;
  const req = { method: 'GET', query: { q, limit: String(limit) }, headers: {} };
  const res = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(payload) { body = payload; return this; },
    end() { return this; },
  };
  await searchHandler(req, res);
  return { statusCode, body };
}

// ── 1. Chứng minh TRƯỚC KHI SỬA (tắt HS_TRADE_SYNONYMS=off) ───────────────────
const savedTradeFlag = process.env.HS_TRADE_SYNONYMS;
try {
  process.env.HS_TRADE_SYNONYMS = 'off';

  const rawXeCauOff = searchCandidates('xe cẩu', { topCandidates: 10 });
  const lowXeCauOff = filterLowConfidence(rawXeCauOff);
  const apiXeCauOff = await callGetSearch('xe cẩu', 10);
  check(
    'trước sửa (HS_TRADE_SYNONYMS=off): GET /api/search?q=xe+cẩu trả total=0, lowConfidence=true (không ra 87051000)',
    lowXeCauOff.lowConfidence === true
      && apiXeCauOff.statusCode === 200
      && apiXeCauOff.body?.total === 0
      && apiXeCauOff.body?.lowConfidence === true
      && !(apiXeCauOff.body?.results || []).some((r) => r.hsCode === '87051000'),
    { topScore: rawXeCauOff[0]?.score, api: apiXeCauOff.body },
  );

  const apiCauThapOff = await callGetSearch('cẩu tháp', 10);
  check(
    'trước sửa (HS_TRADE_SYNONYMS=off): GET /api/search?q=cẩu+tháp trả total=0, lowConfidence=true',
    apiCauThapOff.statusCode === 200
      && apiCauThapOff.body?.total === 0
      && apiCauThapOff.body?.lowConfidence === true,
    apiCauThapOff.body,
  );

  const apiCauTuHanhOff = await callGetSearch('cẩu tự hành', 10);
  const codesOff = (apiCauTuHanhOff.body?.results || []).map((r) => r.hsCode);
  check(
    'trước sửa (HS_TRADE_SYNONYMS=off): "cẩu tự hành" nhiễu 01061220 và thiếu 84264100/84264900',
    codesOff[0] === '01061220' && !codesOff.includes('84264100') && !codesOff.includes('84264900'),
    codesOff,
  );
} finally {
  if (savedTradeFlag === undefined) delete process.env.HS_TRADE_SYNONYMS;
  else process.env.HS_TRADE_SYNONYMS = savedTradeFlag;
}

// ── 2. Chứng minh SAU KHI SỬA (mặc định on) ───────────────────────────────────
{
  const { statusCode, body } = await callGetSearch('xe cẩu', 10);
  const codes = (body?.results || []).map((r) => r.hsCode);
  check(
    'sau sửa: GET /api/search?q=xe+cẩu trả 87051000 và nhóm 8426, không lowConfidence',
    statusCode === 200
      && !body?.lowConfidence
      && body?.total > 0
      && codes[0] === '87051000'
      && codes.some((h) => h.startsWith('8426'))
      && codes.every((h) => !h.startsWith('0106')),
    { total: body?.total, top5: codes.slice(0, 5) },
  );

  for (const q of ['xe cần cẩu', 'xe cau']) {
    const r = await callGetSearch(q, 10);
    const cs = (r.body?.results || []).map((x) => x.hsCode);
    check(
      `sau sửa: "${q}" có 87051000 và 8426*`,
      r.statusCode === 200 && cs.includes('87051000') && cs.some((h) => h.startsWith('8426')),
      cs.slice(0, 5),
    );
  }

  const canTruc = await callGetSearch('cần trục', 10);
  const canTrucCodes = (canTruc.body?.results || []).map((x) => x.hsCode);
  check(
    'sau sửa: "cần trục" trả nhóm 8426 ở top đầu',
    canTruc.statusCode === 200 && canTrucCodes[0]?.startsWith('8426'),
    canTrucCodes.slice(0, 5),
  );
}

{
  for (const q of ['cẩu tự hành', 'xe cẩu tự hành', 'cần trục tự hành', 'cau tu hanh']) {
    const { statusCode, body } = await callGetSearch(q, 10);
    const codes = (body?.results || []).map((r) => r.hsCode);
    check(
      `sau sửa: "${q}" trả đủ 87051000, 84264100, 84264900 và loại 0106*`,
      statusCode === 200
        && !body?.lowConfidence
        && codes.includes('87051000')
        && codes.includes('84264100')
        && codes.includes('84264900')
        && codes.every((h) => !h.startsWith('0106')),
      codes.slice(0, 6),
    );
  }
}

{
  for (const q of ['cẩu tháp', 'cần trục tháp', 'cau thap']) {
    const { statusCode, body } = await callGetSearch(q, 10);
    const codes = (body?.results || []).map((r) => r.hsCode);
    check(
      `sau sửa: "${q}" trả top1 = 84262000`,
      statusCode === 200 && !body?.lowConfidence && codes[0] === '84262000',
      codes.slice(0, 5),
    );
  }
}

{
  const { statusCode, body } = await callGetSearch('xe nâng hàng', 10);
  const codes = (body?.results || []).map((r) => r.hsCode);
  check(
    'kiểm tra "xe nâng hàng": top3 thuộc nhóm 8427 (84271000/84272000/84279000)',
    statusCode === 200
      && !body?.lowConfidence
      && codes.slice(0, 3).every((h) => h.startsWith('8427'))
      && codes.includes('84271000')
      && codes.includes('84272000')
      && codes.includes('84279000'),
    codes.slice(0, 5),
  );
}

// ── 3. Ca đối chứng không nhiễu ──────────────────────────────────────────────
{
  const haiCau = await callGetSearch('hải cẩu', 10);
  check(
    'đối chứng "hải cẩu" giữ top1 = 01061220',
    haiCau.body?.results?.[0]?.hsCode === '01061220',
    haiCau.body?.results?.slice(0, 3).map((r) => r.hsCode),
  );

  const doChoi = await callGetSearch('xe cẩu đồ chơi', 10);
  check(
    'đối chứng "xe cẩu đồ chơi" giữ top1 nhóm 9503',
    String(doChoi.body?.results?.[0]?.hsCode || '').startsWith('9503'),
    doChoi.body?.results?.slice(0, 3).map((r) => r.hsCode),
  );

  const puly = await callGetSearch('puly cẩu tháp', 10);
  check(
    'đối chứng "puly cẩu tháp" giữ top1 = 84835000',
    puly.body?.results?.[0]?.hsCode === '84835000',
    puly.body?.results?.slice(0, 3).map((r) => r.hsCode),
  );

  const canCau = await callGetSearch('cần câu', 10);
  check(
    'đối chứng "cần câu" giữ top1 = 95071000',
    canCau.body?.results?.[0]?.hsCode === '95071000',
    canCau.body?.results?.slice(0, 3).map((r) => r.hsCode),
  );

  const tramSac = await callGetSearch('trạm sạc', 10);
  check(
    'đối chứng "trạm sạc" vẫn lowConfidence=true, total=0',
    tramSac.body?.total === 0 && tramSac.body?.lowConfidence === true,
    tramSac.body,
  );
}

// ── 4. Bất biến ADR-0005 / L1: không tự chốt mã ở engine phân loại ───────────
for (const q of ['xe cẩu', 'cẩu tự hành', 'cẩu tháp']) {
  const hints = tradeClassifyHints(q);
  const pref = tradePreferredHs(hints);
  const ee = earlyExitChotTuTrade(hints, q);
  check(
    `ADR-0005 "${q}": không gán preferCodes 8 số và không earlyExitChotTuTrade`,
    hints.preferCodes.length === 0 && pref === null && ee === null,
    { preferCodes: hints.preferCodes, pref, ee },
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
