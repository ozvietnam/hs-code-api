// HS_MO_HINH_CO_DINH (lib/mo-hinh-co-dinh.js): lượt LLM chọn mã chỉ đi MỘT kênh, MỘT mẫu, nhiệt độ cố định; kênh lỗi → bận
// (MO_HINH_CO_DINH_BAN), KHÔNG đổi kênh, KHÔNG trả mã. Cờ TẮT → chuỗi đổi kênh y như main (test ngược).
// Không gọi mạng thật: globalThis.fetch giả, ghi lại mọi lời gọi (host, model, temperature, seed).
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.CLASSIFY_BUDGET_MS = '285000';
for (const k of ['HS_MO_HINH_CO_DINH', 'HS_MO_HINH_CO_DINH_NHIET', 'HS_MO_HINH_CO_DINH_SEED', 'HS_BENCH_ONLY_9ROUTER', 'LOOP_PROVIDER',
  'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'ZAI_WEB_FACTS', 'HERMES_API_KEY', 'OPENROUTER_API_KEY',
  'GEMINI_FREE_KEYS', 'LLM_STEP_UNDERSTAND', 'LLM_STEP_GIR', 'MINIMAX_MODEL', 'MINIMAX_ENRICH_MODEL', 'MINIMAX_FALLBACK_MODEL']) {
  delete process.env[k];
}
// Khoá giả (không bao giờ ra mạng — fetch giả chặn hết).
process.env.MINIMAX_API_KEY = 'gia-minimax';
process.env.DEEPSEEK_API_KEY = 'gia-deepseek';
process.env.GEMINI_API_KEY = 'gia-gemini';
process.env.MINIMAX_BASE_URL = 'https://minimax.gia/v1';
process.env.DEEPSEEK_BASE_URL = 'https://deepseek.gia/v1';

console.error = () => {}; console.warn = () => {};

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${String(x).slice(0, 600)}`); } };

// ── fetch giả ──────────────────────────────────────────────────────────────────────────────────────────────────────
let goi = [];
let traLoi = () => ({ status: 500, body: 'chưa đặt' });
const R1_KNIFE = { product: { nameVi: 'dao hái cau cán dài', nameEn: 'telescopic pole fruit picker knife', nameZh: '摘割槟榔刀伸缩杆', purpose: 'hái quả cau, cắt cành trên cao', mechanism: 'cơ-tay', material: 'hợp kim nhôm', evidence: { purpose: '用于摘取槟榔', mechanism: '', material: '铝合金' } }, hypotheses: [{ chapter: '82', heading4: '8201', subheading6: '820190', why: 'dụng cụ cầm tay nông nghiệp', confidence: 80 }], verify: { searchVi: ['dao hái cau'], notesChapters: ['82'], codes8: ['82019000'], micQuery: null, unknowns: [] } };
const R2_KNIFE = { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay nông nghiệp, cơ-tay', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }], conditions: [], alternatives: [], questions: [] };
const KNIFE = { tenHang: '加粗防电摘割槟榔刀伸缩杆加长12米铝合金', nameZh: '加粗防电摘割槟榔刀伸缩杆加长12米铝合金', specs: '用途: 用于摘取槟榔; 材质: 铝合金' };
const ok = (obj) => ({ status: 200, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(obj) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } }) });
const theoVong = (yc) => ok(String(yc.body?.messages?.[0]?.content || '').startsWith('VÒNG 1') ? R1_KNIFE : R2_KNIFE);

globalThis.fetch = async (url, init = {}) => {
  let body = null;
  try { body = init.body ? JSON.parse(init.body) : null; } catch { body = null; }
  const host = (() => { try { return new URL(String(url)).host; } catch { return String(url); } })();
  const yc = { host, url: String(url), body, model: body?.model ?? null, temperature: body?.temperature, seed: body?.seed };
  goi.push(yc);
  const r = traLoi(yc);
  return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json' } });
};

const M = require('../lib/mo-hinh-co-dinh.js');
const llmTier = require('../lib/llm-tier.js');
const datLai = () => { goi = []; llmTier._internal.ngatMach.clear(); };

// ── 1. Đọc công tắc ────────────────────────────────────────────────────────────────────────────────────────────────
check('mặc định TẮT: cauHinh() = null', M.cauHinh() === null);
for (const v of ['off', '0', 'false', '']) { process.env.HS_MO_HINH_CO_DINH = v; check(`"${v}" = TẮT`, M.cauHinh() === null); }
process.env.HS_MO_HINH_CO_DINH = 'minimax';
let ch = M.cauHinh();
check('"minimax": kênh minimax, chưa ép mẫu, nhiệt độ = sàn MiniMax 0.01, không seed', ch.kenh === 'minimax' && ch.mau === null && ch.nhietDo === 0.01 && ch.seed === null && ch.hopLe, JSON.stringify(ch));
process.env.HS_MO_HINH_CO_DINH = 'deepseek:deepseek-chat';
process.env.HS_MO_HINH_CO_DINH_SEED = '42';
ch = M.cauHinh();
check('"deepseek:deepseek-chat" + SEED=42: ép mẫu, nhiệt độ 0, seed 42', ch.kenh === 'deepseek' && ch.mau === 'deepseek-chat' && ch.nhietDo === 0 && ch.seed === 42, JSON.stringify(ch));
delete process.env.HS_MO_HINH_CO_DINH_SEED;
check('apDung chỉ khi chonMa === true', M.apDung({ chonMa: true }) && !M.apDung({}) && !M.apDung({ chonMa: 'yes' }));
process.env.HS_MO_HINH_CO_DINH = 'gemini';
check('"gemini": không cố định được (router không có Gemini) → hopLe=false', M.cauHinh().hopLe === false);
check('phân loại lỗi: 429 → het-han-muc; ngắt mạch → ngat-mach; timeout → het-gio; 402 → loi-thanh-toan',
  M.phanLoaiLoi(new Error('All providers failed: minimax/MiniMax-M3: HTTP 429: rate limit')) === 'het-han-muc'
  && M.phanLoaiLoi(new Error('minimax: bỏ qua — ngắt mạch đang mở cho bước gir')) === 'ngat-mach'
  && M.phanLoaiLoi(new Error('minimax/M: timeout sau 100ms')) === 'het-gio'
  && M.phanLoaiLoi(new Error('HTTP 402: insufficient balance')) === 'loi-thanh-toan');
const tb = M.trangThaiBan(M.loiBan({ kenh: 'minimax', mau: 'MiniMax-M3', lyDo: 'het-han-muc' }), ['8201']);
check('trangThaiBan: NEEDS_EXPERT + RETRY + MO_HINH_CO_DINH_BAN, lời nói rõ kênh và không đổi kênh',
  tb.status === 'NEEDS_EXPERT' && tb.nextAction.type === 'RETRY' && tb.nextAction.reasonCode === 'MO_HINH_CO_DINH_BAN'
  && /minimax\/MiniMax-M3/.test(tb.nextAction.reasonVi) && /không tự đổi/.test(tb.nextAction.reasonVi) && tb.nextAction.optionsHeadings[0] === '8201', JSON.stringify(tb));

// ── 2. llm-tier: lượt chonMa đi một kênh, một mẫu ─────────────────────────────────────────────────────────────────
process.env.HS_MO_HINH_CO_DINH = 'minimax';
datLai();
traLoi = () => ok({ a: 1 });
let r = await llmTier.callLLMJson('S', 'U', { step: 'gir', chonMa: true, tier: 'premium', minimax: { model: 'MiniMax-M3' }, temperature: 0.1 });
check('cờ BẬT + chonMa: MỘT lời gọi, tới minimax, mẫu hồ sơ bước MiniMax-M3, nhiệt độ 0.01 (không 0.1 của bên gọi)',
  goi.length === 1 && goi[0].host === 'minimax.gia' && goi[0].model === 'MiniMax-M3' && goi[0].temperature === 0.01, JSON.stringify(goi));
check('cờ BẬT: tier premium KHÔNG kéo Gemini trả phí lên trước', !goi.some((g) => /googleapis|gemini/.test(g.host)));
check('kết quả ghi moHinhCoDinh {kenh, mau thực dùng, nhietDo}', r.moHinhCoDinh?.kenh === 'minimax' && r.moHinhCoDinh?.mau === 'MiniMax-M3' && r.model === 'MiniMax-M3' && r.moHinhCoDinh?.nhietDo === 0.01, JSON.stringify(r));
check('không gửi seed khi chưa đặt', !('seed' in (goi[0].body || {})));

process.env.HS_MO_HINH_CO_DINH = 'minimax:MiniMax-M2.7';
process.env.HS_MO_HINH_CO_DINH_SEED = '7';
datLai();
await llmTier.callLLMJson('S', 'U', { step: 'gir', chonMa: true, minimax: { model: 'MiniMax-M3' } });
check('ép mẫu "minimax:MiniMax-M2.7" thắng hồ sơ bước; seed 7 được gửi', goi.length === 1 && goi[0].model === 'MiniMax-M2.7' && goi[0].seed === 7, JSON.stringify(goi));
delete process.env.HS_MO_HINH_CO_DINH_SEED;

// Mẫu bị 404 → KHÔNG lùi sang mẫu mặc định/dự phòng, KHÔNG sang DeepSeek/Gemini.
process.env.HS_MO_HINH_CO_DINH = 'minimax';
datLai();
traLoi = () => ({ status: 404, body: 'model not found' });
let loi = null;
try { await llmTier.callLLMJson('S', 'U', { step: 'gir', chonMa: true, minimax: { model: 'MiniMax-M3' } }); } catch (e) { loi = e; }
check('mẫu lỗi 404: ném MO_HINH_CO_DINH_BAN, đúng MỘT lời gọi (không lùi mẫu, không đổi kênh)',
  loi?.code === 'MO_HINH_CO_DINH_BAN' && goi.length === 1 && goi.every((g) => g.host === 'minimax.gia'), `${loi?.message} ${JSON.stringify(goi.map((g) => [g.host, g.model]))}`);

// Hết hạn mức 429 → bận, lý do het-han-muc, không đụng DeepSeek / Gemini.
datLai();
traLoi = () => ({ status: 429, body: 'Token Plan rate limit' });
loi = null;
try { await llmTier.callLLMJson('S', 'U', { step: 'gir', chonMa: true }); } catch (e) { loi = e; }
check('429: MO_HINH_CO_DINH_BAN lyDo het-han-muc, chỉ gọi minimax', loi?.code === 'MO_HINH_CO_DINH_BAN' && loi.lyDo === 'het-han-muc' && goi.length === 1 && goi[0].host === 'minimax.gia', `${loi?.message} ${JSON.stringify(goi.map((g) => g.host))}`);

// Kênh chưa có khoá → bận (chua-cau-hinh), không gọi ai.
process.env.HS_MO_HINH_CO_DINH = 'openrouter';
datLai();
loi = null;
try { await llmTier.callLLMJson('S', 'U', { step: 'gir', chonMa: true }); } catch (e) { loi = e; }
check('kênh chưa có khoá: bận chua-cau-hinh, 0 lời gọi', loi?.lyDo === 'chua-cau-hinh' && goi.length === 0, `${loi?.message} ${goi.length}`);

// Lượt KHÔNG chonMa (vd mô tả, soạn thảo) → chuỗi cũ dù cờ bật.
process.env.HS_MO_HINH_CO_DINH = 'minimax';
datLai();
traLoi = (yc) => (yc.host === 'minimax.gia' ? { status: 429, body: 'rate limit' } : ok({ b: 2 }));
r = await llmTier.callLLMJson('S', 'U', { step: 'describe' });
check('cờ BẬT nhưng lượt không chonMa: vẫn đi chuỗi cũ (minimax 429 → deepseek)', r.provider === 'deepseek' && !r.moHinhCoDinh, JSON.stringify([r.provider, goi.map((g) => g.host)]));

// Test ngược: cờ TẮT, lượt chonMa → chuỗi đổi kênh y main (minimax 429 → deepseek trả mã).
delete process.env.HS_MO_HINH_CO_DINH;
datLai();
r = await llmTier.callLLMJson('S', 'U', { step: 'gir', chonMa: true });
check('cờ TẮT: chonMa bị bỏ qua, chuỗi đổi kênh như main (minimax 429 → deepseek)', r.provider === 'deepseek' && !r.moHinhCoDinh, JSON.stringify([r.provider, goi.map((g) => g.host)]));

// ── 3. Động cơ engine-loop end-to-end (fetch giả) ─────────────────────────────────────────────────────────────────
const { classify } = require('../lib/classify');
process.env.HS_MO_HINH_CO_DINH = 'minimax';
datLai();
traLoi = (yc) => (yc.host === 'minimax.gia' ? theoVong(yc) : { status: 500, body: 'không được gọi' });
let out = await classify(KNIFE, {});
const llmGoi = goi.filter((g) => /minimax|deepseek|google/.test(g.host));
check('động cơ cờ BẬT: ra 82019000, mọi lượt LLM tới minimax, cùng mẫu MiniMax-M3, nhiệt độ 0.01',
  out.results?.[0]?.hs === '82019000' && llmGoi.length === 2 && llmGoi.every((g) => g.host === 'minimax.gia' && g.model === 'MiniMax-M3' && g.temperature === 0.01),
  JSON.stringify([out.status, out.results?.[0]?.hs, llmGoi.map((g) => [g.host, g.model, g.temperature])]));
check('động cơ ghi engine.moHinhCoDinh {kenh: minimax, mau: [MiniMax-M3]} + engine.provider', out.engine?.moHinhCoDinh?.kenh === 'minimax' && JSON.stringify(out.engine.moHinhCoDinh.mau) === '["MiniMax-M3"]' && out.engine.provider === 'minimax', JSON.stringify(out.engine?.moHinhCoDinh));

// Vòng 2 hết hạn mức → bận, KHÔNG mã, KHÔNG gọi DeepSeek/Gemini, không "gọi lại tắt suy nghĩ".
datLai();
traLoi = (yc) => {
  if (yc.host !== 'minimax.gia') return { status: 500, body: 'không được gọi' };
  return String(yc.body?.messages?.[0]?.content || '').startsWith('VÒNG 1') ? ok(R1_KNIFE) : { status: 429, body: 'Token Plan rate limit' };
};
out = await classify(KNIFE, {});
const llm2 = goi.filter((g) => /minimax|deepseek|google/.test(g.host));
check('vòng 2 MiniMax 429 (cờ BẬT): NEEDS_EXPERT/RETRY MO_HINH_CO_DINH_BAN, results rỗng',
  out.status === 'NEEDS_EXPERT' && out.nextAction?.reasonCode === 'MO_HINH_CO_DINH_BAN' && out.nextAction?.type === 'RETRY' && Array.isArray(out.results) && out.results.length === 0,
  JSON.stringify([out.status, out.nextAction, (out.results || []).map((x) => x.hs)]));
check('vòng 2 MiniMax 429 (cờ BẬT): đúng 2 lời gọi, cả hai minimax (không đổi kênh, không gọi lại)', llm2.length === 2 && llm2.every((g) => g.host === 'minimax.gia'), JSON.stringify(llm2.map((g) => [g.host, g.model])));
check('lời gửi khách nói rõ kênh cố định đang hết hạn mức', /minimax/.test(String(out.missing?.[0])) && /hạn mức/.test(String(out.missing?.[0])), JSON.stringify(out.missing));

// Vòng 1 JSON cụt → bận, KHÔNG "gọi lại tắt suy nghĩ".
datLai();
traLoi = (yc) => (yc.host === 'minimax.gia' ? { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{"product": {"nameVi": "dao' }, finish_reason: 'length' }] }) } : { status: 500, body: 'x' });
out = await classify(KNIFE, {});
const llm3 = goi.filter((g) => /minimax|deepseek|google/.test(g.host));
check('vòng 1 JSON cụt (cờ BẬT): bận json-hong, MỘT lời gọi (không gọi lại tắt suy nghĩ)', out.nextAction?.reasonCode === 'MO_HINH_CO_DINH_BAN' && out.nextAction?.lyDo === 'json-hong' && llm3.length === 1, JSON.stringify([out.nextAction, llm3.length]));

// Test ngược động cơ: cờ TẮT, vòng 2 MiniMax 429 → chuỗi đổi sang DeepSeek và VẪN trả mã (hành vi main mà cờ chặn).
delete process.env.HS_MO_HINH_CO_DINH;
datLai();
traLoi = (yc) => {
  if (yc.host === 'deepseek.gia') return theoVong(yc);
  if (yc.host !== 'minimax.gia') return { status: 500, body: 'x' };
  return String(yc.body?.messages?.[0]?.content || '').startsWith('VÒNG 1') ? ok(R1_KNIFE) : { status: 429, body: 'Token Plan rate limit' };
};
out = await classify(KNIFE, {});
check('cờ TẮT (y main): vòng 2 MiniMax 429 → âm thầm sang DeepSeek, vẫn ra 82019000, không có engine.moHinhCoDinh',
  out.results?.[0]?.hs === '82019000' && goi.some((g) => g.host === 'deepseek.gia') && out.engine?.moHinhCoDinh === undefined,
  JSON.stringify([out.status, out.results?.[0]?.hs, goi.map((g) => g.host)]));

// Bộ cờ máy thật (HS_SO_TAY=full, HS_CHOT_SOM_CO_KIEM, HS_HOI_THEO_SO_TAY, HS_TIM_TRUOC) + cờ cố định: không lượt nào lọt kênh khác.
Object.assign(process.env, { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on', HS_HOI_THEO_SO_TAY: 'on', HS_TIM_TRUOC: 'on', HS_MO_HINH_CO_DINH: 'minimax' });
datLai();
traLoi = (yc) => (yc.host === 'minimax.gia' ? theoVong(yc) : { status: 500, body: 'không được gọi' });
out = await classify(KNIFE, {});
const llm4 = goi.filter((g) => /minimax|deepseek|google/.test(g.host));
check('cờ máy thật + cờ cố định: mọi lượt LLM chỉ minimax / MiniMax-M3 / 0.01, có mã, engine.moHinhCoDinh ghi mẫu',
  llm4.length >= 1 && llm4.every((g) => g.host === 'minimax.gia' && g.model === 'MiniMax-M3' && g.temperature === 0.01) && (out.results || []).length > 0 && out.engine?.moHinhCoDinh?.kenh === 'minimax',
  JSON.stringify([out.status, (out.results || []).map((x) => x.hs), llm4.map((g) => [g.host, g.model])]));
datLai();
traLoi = (yc) => {
  if (yc.host !== 'minimax.gia') return { status: 500, body: 'x' };
  return String(yc.body?.messages?.[0]?.content || '').startsWith('VÒNG 1') ? ok(R1_KNIFE) : { status: 429, body: 'rate limit' };
};
out = await classify(KNIFE, {});
check('cờ máy thật + cờ cố định, vòng 2 429: bận, không mã, không kênh khác',
  out.nextAction?.reasonCode === 'MO_HINH_CO_DINH_BAN' && (out.results || []).length === 0 && goi.filter((g) => /deepseek|google/.test(g.host)).length === 0,
  JSON.stringify([out.status, out.nextAction?.reasonCode, (out.results || []).map((x) => x.hs), goi.map((g) => g.host)]));
for (const k of ['HS_SO_TAY', 'HS_CHOT_SOM_CO_KIEM', 'HS_HOI_THEO_SO_TAY', 'HS_TIM_TRUOC', 'HS_MO_HINH_CO_DINH']) delete process.env[k];

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
