#!/usr/bin/env node
// #2713: Phân biệt 429 hết hạn mức gói vs 429 rate-limit RPM/TPM, đếm cửa sổ trượt LLM_WINDOW_MS,
// /api/health báo degraded (giữ HTTP 200 khi còn tầng dự phòng sống), và công tắc mặc định TẮT HS_NGAT_MACH_HET_HAN_MUC.
// Không gọi mạng: fetch giả lập + đồng hồ giả (_internal.clock.now).
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
for (const k of [
  'GEMINI_API_KEY', 'GEMINI_FREE_KEYS', 'HERMES_API_KEY', 'HERMES_BASE_URL',
  'MINIMAX_API_KEY', 'MINIMAX_MODEL', 'MINIMAX_ENRICH_MODEL', 'MINIMAX_FALLBACK_MODEL',
  'OPENROUTER_API_KEY', 'DEEPSEEK_API_KEY', 'GEMINI_TRA_PHI_CHOT_CUOI', 'PREMIUM_PROVIDER',
  'LLM_NO_TRAIN_PROVIDERS', 'HS_LLM_PRIVATE_ALL', 'HS_GEMINI_FREE_CHO_KHACH',
  'HS_NGAT_MACH_HET_HAN_MUC', 'LLM_WINDOW_MS', 'LLM_NGAT_MACH_HET_HAN_MUC_MS',
  'LLM_NGAT_MACH_THANH_TOAN_MS', 'HS_BENCH_ONLY_9ROUTER',
]) delete process.env[k];

process.env.HS_API_TOKEN = 'test-token-2713';

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`); }
};

console.warn = () => {};
console.error = () => {};

// minimaxMode: 'ok' | '2056' | '2056-long' | 'rpm' | 'tpm' | '500'
let minimaxMode = 'ok';
let deepseekMode = 'ok';
let geminiMode = 'ok';
const calls = [];

const LONG_2056_BODY = JSON.stringify({
  error: {
    message: 'Request could not be completed at this moment for your account tier. ' + 'x'.repeat(260),
    type: 'usage_limit_reached',
    code: 2056,
    detail: 'Token Plan usage limit reached, please purchase credits or upgrade your plan',
  },
});

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const model = JSON.parse(init.body || '{}').model;
  if (u.includes('api.minimax.io')) {
    calls.push(`minimax:${model}`);
    if (minimaxMode === '2056') {
      return new Response(
        '{"base_resp":{"status_code":2056,"status_msg":"Token Plan usage limit reached, please purchase credits"}}',
        { status: 429 },
      );
    }
    if (minimaxMode === '2056-long') {
      return new Response(LONG_2056_BODY, { status: 429 });
    }
    if (minimaxMode === 'rpm') {
      return new Response(
        '{"error":{"message":"Rate limit exceeded: too many requests per minute (RPM)"}}',
        { status: 429 },
      );
    }
    if (minimaxMode === 'tpm') {
      return new Response(
        '{"error":{"message":"TPM rate limit reached for model"}}',
        { status: 429 },
      );
    }
    if (minimaxMode === '500') return new Response('upstream error', { status: 500 });
    return new Response(JSON.stringify({ choices: [{ message: { content: `{"who":"minimax","model":"${model}"}` } }] }), { status: 200 });
  }
  if (u.includes('api.deepseek.com')) {
    calls.push(`deepseek:${model}`);
    if (deepseekMode === '500') return new Response('ds down', { status: 500 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"who":"deepseek"}' } }] }), { status: 200 });
  }
  if (u.includes('generativelanguage.googleapis.com')) {
    const key = new URL(u).searchParams.get('key');
    calls.push(`gemini:${key}`);
    if (geminiMode === '402') return new Response('{"error":{"code":402,"message":"credits are depleted"}}', { status: 402 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: `{"who":"gemini","key":"${key}"}` }] } }] }), { status: 200 });
  }
  throw new Error(`unexpected fetch ${u}`);
};

const llmTier = require('../lib/llm-tier.js');
const { chat } = await import('../lib/llm.mjs');
const healthHandler = require('../api/health.js');
const { callLLMJson, laLoiHetHanMuc, windowGhiNhan, windowThongKe, _internal } = llmTier;

let fakeNow = Date.parse('2026-12-05T10:00:00Z');
const reset = () => {
  calls.length = 0;
  minimaxMode = 'ok';
  deepseekMode = 'ok';
  geminiMode = 'ok';
  _internal.cooldown.clear();
  _internal.ngatMach.clear();
  _internal.windowReset();
  fakeNow = Date.parse('2026-12-05T10:00:00Z');
  _internal.clock.now = () => fakeNow;
  delete process.env.HS_NGAT_MACH_HET_HAN_MUC;
  delete process.env.LLM_WINDOW_MS;
  delete process.env.LLM_NGAT_MACH_HET_HAN_MUC_MS;
};

function goiHealth() {
  let body = null;
  let status = null;
  const req = { method: 'GET', headers: {}, query: {} };
  const res = {
    setHeader() {},
    status(s) { status = s; return this; },
    json(b) { body = b; return this; },
    end() {},
  };
  healthHandler(req, res);
  return { status, body };
}

// ── 1. laLoiHetHanMuc(err) phân biệt 429 hết hạn mức gói vs 429 RPM/TPM ─────────────────────────
check('laLoiHetHanMuc: 429 usage limit reached + 2056 → true', laLoiHetHanMuc({ status: 429, message: 'HTTP 429: Token Plan usage limit reached (2056)' }) === true);
check('laLoiHetHanMuc: 429 purchase credits trong err.body (message bị cắt) → true', laLoiHetHanMuc({ status: 429, message: 'HTTP 429: truncated...', body: '{"msg":"please purchase credits"}' }) === true);
check('laLoiHetHanMuc: 429 insufficient_quota / exceeded your current quota / plan limit / insufficient balance → true',
  laLoiHetHanMuc({ status: 429, message: 'insufficient_quota' }) === true
  && laLoiHetHanMuc({ status: 429, message: 'You exceeded your current quota' }) === true
  && laLoiHetHanMuc({ status: 429, message: 'plan limit reached' }) === true
  && laLoiHetHanMuc({ status: 429, message: 'insufficient balance' }) === true);
check('laLoiHetHanMuc: 429 rate limit / too many requests per minute / RPM / TPM → false',
  laLoiHetHanMuc({ status: 429, message: 'HTTP 429: rate limit exceeded' }) === false
  && laLoiHetHanMuc({ status: 429, message: 'HTTP 429: too many requests per minute' }) === false
  && laLoiHetHanMuc({ status: 429, message: 'HTTP 429: RPM exceeded' }) === false
  && laLoiHetHanMuc({ status: 429, message: 'HTTP 429: TPM limit' }) === false
  && laLoiHetHanMuc({ status: 429, message: 'HTTP 429: Token Plan rate limit' }) === false);
check('laLoiHetHanMuc: 402 hoặc 500 không phải 429 → false',
  laLoiHetHanMuc({ status: 402, message: 'insufficient balance' }) === false
  && laLoiHetHanMuc({ status: 500, message: 'usage limit reached' }) === false);

// ── 2. MiniMax 429 (2056) → rơi sang Gemini → /api/health HTTP 200 + status:degraded + windowCounts ──
reset();
process.env.MINIMAX_API_KEY = 'secret-mm-key-2713';
process.env.GEMINI_API_KEY = 'secret-gemini-paid-2713';
minimaxMode = '2056';
let r = await callLLMJson('sys', 'user', { step: 'understand' });
check('MiniMax 429 (2056) rơi sang gemini thành công', r.provider === 'gemini' && calls.join(',') === 'minimax:MiniMax-M2.7-highspeed,gemini:secret-gemini-paid-2713', { r, calls });

let h = goiHealth();
check('health giữ HTTP 200 khi vẫn còn tầng dự phòng (gemini)', h.status === 200, { status: h.status });
check('health trả status="degraded", degraded=true, degradedReasons có "llm.minimax:HET_HAN_MUC"',
  h.body.status === 'degraded'
  && h.body.degraded === true
  && Array.isArray(h.body.degradedReasons)
  && h.body.degradedReasons.includes('llm.minimax:HET_HAN_MUC'),
  { status: h.body.status, degraded: h.body.degraded, reasons: h.body.degradedReasons });
check('health checks.llm.degraded=true, hetHanMuc có minimax, windowCounts ghi nhận minimax hetHanMuc429 & gemini ok',
  h.body.checks.llm.degraded === true
  && Array.isArray(h.body.checks.llm.hetHanMuc)
  && h.body.checks.llm.hetHanMuc.some((x) => x.provider === 'minimax' && x.lyDo === 'HET_HAN_MUC')
  && h.body.checks.llm.windowCounts.minimax.hetHanMuc429 === 1
  && h.body.checks.llm.windowCounts.minimax.fail === 1
  && h.body.checks.llm.windowCounts.gemini.ok === 1,
  h.body.checks.llm);
check('health không lộ khoá bí mật trong JSON',
  !JSON.stringify(h.body).includes('secret-mm-key-2713') && !JSON.stringify(h.body).includes('secret-gemini-paid-2713'));

// Kiểm tra err.body dài > 250 ký tự từ lib/llm.mjs (chữ 2056 nằm sau 250 ký tự đầu) vẫn được nhận diện là HET_HAN_MUC
reset();
minimaxMode = '2056-long';
await callLLMJson('sys', 'user', { step: 'understand' });
h = goiHealth();
check('lib/llm.mjs giữ err.status=429 & err.body đầy đủ → thân 429 dài vẫn nhận HET_HAN_MUC',
  h.body.status === 'degraded' && h.body.degraded === true && h.body.checks.llm.windowCounts.minimax.hetHanMuc429 === 1,
  h.body.checks.llm);

// ── 3. 429 RPM/TPM rate limit thường KHÔNG kích HET_HAN_MUC ─────────────────────────────────────
reset();
minimaxMode = 'rpm';
r = await callLLMJson('sys', 'user', { step: 'understand' });
check('MiniMax 429 RPM → vẫn rơi sang gemini', r.provider === 'gemini', { r, calls });
h = goiHealth();
check('429 RPM KHÔNG kích HET_HAN_MUC → health giữ status="healthy", degraded=false',
  h.status === 200
  && h.body.status === 'healthy'
  && h.body.degraded === false
  && h.body.degradedReasons.length === 0
  && h.body.checks.llm.degraded === false
  && h.body.checks.llm.hetHanMuc.length === 0
  && h.body.checks.llm.windowCounts.minimax.rateLimit429 === 1
  && h.body.checks.llm.windowCounts.minimax.hetHanMuc429 === 0,
  h.body);

// ── 4. Tự phục hồi: (a) MiniMax gọi lại thành công; (b) quá LLM_WINDOW_MS ────────────────────────
reset();
minimaxMode = '2056';
await callLLMJson('sys', 'user', { step: 'understand' });
check('trước phục hồi: health degraded=true', goiHealth().body.degraded === true);

minimaxMode = 'ok';
r = await callLLMJson('sys', 'user', { step: 'understand' });
h = goiHealth();
check('(a) MiniMax gọi lại thành công → health trở về status="healthy", degraded=false, hetHanMuc rỗng',
  r.provider === 'minimax'
  && h.status === 200
  && h.body.status === 'healthy'
  && h.body.degraded === false
  && h.body.degradedReasons.length === 0
  && h.body.checks.llm.hetHanMuc.length === 0
  && h.body.checks.llm.windowCounts.minimax.ok === 1
  && h.body.checks.llm.windowCounts.minimax.hetHanMuc429 === 1,
  h.body);

// (b) Giả lập quá LLM_WINDOW_MS → tự xoá hetHanMuc & lượt cũ khỏi cửa sổ
reset();
process.env.LLM_WINDOW_MS = '60000';
minimaxMode = '2056';
await callLLMJson('sys', 'user', { step: 'understand' });
check('trước hết cửa sổ 60s: health degraded=true', goiHealth().body.degraded === true);
fakeNow += 60001;
h = goiHealth();
check('(b) quá LLM_WINDOW_MS → health trở về status="healthy", degraded=false, windowCounts về 0',
  h.status === 200
  && h.body.status === 'healthy'
  && h.body.degraded === false
  && h.body.degradedReasons.length === 0
  && h.body.checks.llm.hetHanMuc.length === 0
  && h.body.checks.llm.windowCounts.minimax.total === 0,
  h.body);

// ── 5. Công tắc HS_NGAT_MACH_HET_HAN_MUC: TẮT = vẫn gọi MiniMax; BẬT = bỏ qua rồi tự hồi ─────────
// 5a. TẮT (mặc định)
reset();
process.env.DEEPSEEK_API_KEY = 'secret-ds-key-2713';
minimaxMode = '2056';
await callLLMJson('sys', 'user', { step: 'understand' });
calls.length = 0;
await callLLMJson('sys', 'user', { step: 'understand' });
check('HS_NGAT_MACH_HET_HAN_MUC TẮT: lượt kế VẪN gọi MiniMax (y như origin/main), ngatMach không mở',
  calls[0] === 'minimax:MiniMax-M2.7-highspeed'
  && calls[1] === 'deepseek:deepseek-chat'
  && llmTier.llmStatus().ngatMach.length === 0,
  { calls, ngatMach: llmTier.llmStatus().ngatMach });

// 5b. BẬT
reset();
process.env.HS_NGAT_MACH_HET_HAN_MUC = 'on';
process.env.LLM_NGAT_MACH_HET_HAN_MUC_MS = '300000';
minimaxMode = '2056';
r = await callLLMJson('sys', 'user', { step: 'understand' });
check('HS_NGAT_MACH_HET_HAN_MUC BẬT: lượt 1 MiniMax 2056 → rơi DeepSeek + mở mạch HET_HAN_MUC',
  r.provider === 'deepseek'
  && llmTier.llmStatus().ngatMach.some((m) => m.provider === 'minimax' && m.step === '*' && m.lyDo === 'HET_HAN_MUC'),
  { r, ngatMach: llmTier.llmStatus().ngatMach });

calls.length = 0;
r = await callLLMJson('sys', 'user', { step: 'gir' });
check('HS_NGAT_MACH_HET_HAN_MUC BẬT: lượt 2 (bước khác) bỏ qua MiniMax ngay, gọi thẳng DeepSeek',
  r.provider === 'deepseek' && !calls.some((c) => c.startsWith('minimax')) && calls[0] === 'deepseek:deepseek-chat',
  calls);

// Quá LLM_NGAT_MACH_HET_HAN_MUC_MS → thử lại MiniMax; thành công → đóng mạch + health healthy
fakeNow += 300001;
minimaxMode = 'ok';
calls.length = 0;
r = await callLLMJson('sys', 'user', { step: 'understand' });
h = goiHealth();
check('HS_NGAT_MACH_HET_HAN_MUC BẬT: hết thời gian nghỉ → thử lại MiniMax, thành công → đóng mạch & health healthy',
  r.provider === 'minimax'
  && calls[0] === 'minimax:MiniMax-M2.7-highspeed'
  && h.body.checks.llm.ngatMach.length === 0
  && h.body.status === 'healthy'
  && h.body.degraded === false,
  { r, calls, health: h.body });

// ── 6. Kiểm windowGhiNhan + windowThongKe trực tiếp cho đủ 6 nhà cung cấp & chat() ESM ────────────
reset();
for (const p of ['minimax', 'deepseek', 'hermes', 'openrouter', 'gemini-free', 'gemini']) {
  windowGhiNhan({ provider: p, ok: true });
}
const tk6 = windowThongKe();
check('windowThongKe ghi đủ 6 nhà cung cấp chuẩn',
  ['minimax', 'deepseek', 'hermes', 'openrouter', 'gemini-free', 'gemini'].every((p) => tk6.counts[p]?.ok === 1 && tk6.counts[p]?.total === 1),
  tk6.counts);

// Gọi thẳng chat() ESM để kiểm tra đường batch cũng cập nhật cửa sổ trượt
reset();
minimaxMode = 'tpm';
const chatOut = await chat([{ role: 'user', content: 'hi' }], { json: true, order: ['minimax', 'deepseek'] });
const tkChat = windowThongKe();
check('chat() ESM cập nhật 429 TPM (rateLimit429) cho minimax & ok cho deepseek, không mở hetHanMuc',
  chatOut.provider === 'deepseek'
  && tkChat.counts.minimax.rateLimit429 === 1
  && tkChat.counts.minimax.hetHanMuc429 === 0
  && tkChat.counts.deepseek.ok === 1
  && tkChat.hetHanMuc.length === 0,
  tkChat);

// Không còn tầng dự phòng nào sống khi minimax HET_HAN_MUC → HTTP 503 + degraded=true
reset();
delete process.env.GEMINI_API_KEY;
delete process.env.DEEPSEEK_API_KEY;
minimaxMode = '2056';
try { await callLLMJson('sys', 'user'); } catch {}
h = goiHealth();
check('không còn tầng dự phòng sống khi minimax HET_HAN_MUC → HTTP 503, status="degraded", degraded=true',
  h.status === 503 && h.body.status === 'degraded' && h.body.degraded === true && h.body.degradedReasons.includes('llm.minimax:HET_HAN_MUC'),
  { status: h.status, body: h.body });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
