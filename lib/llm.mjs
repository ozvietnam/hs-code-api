// lib/llm.mjs — Multi-provider LLM router (ESM, dùng cho scripts batch).
// Mục đích: KHÔNG bao giờ đập thẳng Gemini trả tiền cho job batch.
//
// Thứ tự (CEO chốt 04/10/2026, thêm DeepSeek 17/10/2026): MiniMax gọi thẳng (gói trả phí, model highspeed) → DeepSeek gọi thẳng → Hermes →
// OpenRouter free. Gemini miễn phí chỉ là dự phòng cuối, nằm ở lib/llm-tier.js.
// Gemini KHÔNG nằm trong default order. Chỉ fallback khi ALLOW_GEMINI_FALLBACK=1.
//
import { createRequire } from 'module';
const { recordUsage } = createRequire(import.meta.url)('./usage-context.js');
// Dữ liệu khách (#237 J1): bỏ qua nhà cung cấp ngoài LLM_NO_TRAIN_PROVIDERS và mẫu ":free". Xem lib/llm-privacy.js.
const { isPrivate, privateAllowed, isFreeModel, noPrivateLlmError } = createRequire(import.meta.url)('./llm-privacy.js');
// #425 + #2713: ngắt mạch theo (provider, step) / HET_HAN_MUC & cửa sổ trượt ở lib/llm-tier.js (CJS, để /api/health đọc đồng bộ).
const {
  ngatMachDangMo, ngatMachLyDo, ngatMachGhiTimeout, ngatMachGhiThanhCong,
  laLoiHetHanMuc, windowGhiNhan, ngatMachGhiHetHanMuc, ngatMachHetHanMucBat,
} = createRequire(import.meta.url)('./llm-tier.js');

// Usage:
//   import { chat, listConfigured } from '../lib/llm.mjs';
//   const { content, provider } = await chat([{role:'user',content:'...'}], { json:true });

function env(k) {
  const v = process.env[k];
  return v == null ? undefined : String(v).trim().replace(/^["']|["']$/g, '');
}

/** OZV-796: máy đo bật cờ HS_BENCH_ONLY_9ROUTER=1/on/true → CHỈ gọi nhánh hermes (9Router), chặn cứng khoá bản thật. */
export function benchOnly9Router() {
  const v = String(env('HS_BENCH_ONLY_9ROUTER') || '').toLowerCase();
  return ['1', 'true', 'on', 'yes'].includes(v);
}

function bench9RouterNotConfiguredError() {
  const baseUrl = env('HERMES_BASE_URL') || env('OPENAI_BASE_URL');
  const key = env('HERMES_API_KEY') || env('OPENAI_API_KEY');
  const thieu = [
    !baseUrl ? 'HERMES_BASE_URL/OPENAI_BASE_URL' : null,
    !key ? 'HERMES_API_KEY/OPENAI_API_KEY' : null,
  ].filter(Boolean).join(', ');
  const err = new Error(`BENCH_9ROUTER_NOT_CONFIGURED: HS_BENCH_ONLY_9ROUTER đang bật nhưng thiếu cấu hình 9Router (${thieu || 'baseUrl/key'})`);
  err.code = 'BENCH_9ROUTER_NOT_CONFIGURED';
  return err;
}

// Đọc env LAZY (lúc gọi, không phải lúc import) — để script load .env trước khi gọi chat()
function buildProviders() {
  if (benchOnly9Router()) {
    return {
      hermes: {
        baseUrl: env('HERMES_BASE_URL') || env('OPENAI_BASE_URL'),
        key: env('HERMES_API_KEY') || env('OPENAI_API_KEY'),
        model: env('HERMES_MODEL') || env('OPENAI_MODEL') || 'gemini-2.5-flash',
        style: 'openai',
      },
    };
  }
  return {
    // Hermes Pool (LiteLLM proxy dùng chung) — chuẩn OpenAI. Ưu tiên #1: ổn định, không đốt Gemini.
    // baseUrl + key CHỈ đến từ env (.env gitignored) — không hardcode IP nội bộ vào repo public.
    hermes: {
      baseUrl: env('HERMES_BASE_URL'),
      key: env('HERMES_API_KEY'),
      // HERMES_MODEL là tên hs-agent dùng trên vps-hsagent; đọc cả hai để một tệp env chạy được mọi nơi.
      // Mặc định 'deepseek-chat' (NHANH ~0.6s, DeepSeek Direct trả phí đã nạp — CEO chốt 12/10, #240.4);
      // model 'reasoning' cũ chậm "im 7 phút". Đặt tên model KHÔNG có trên cổng Hermes → 404 cho MỌI lời gọi.
      model: env('HERMES_ENRICH_MODEL') || env('HERMES_MODEL') || 'deepseek-chat',
      style: 'openai',
    },
    minimax: {
      baseUrl: env('MINIMAX_BASE_URL') || 'https://api.minimax.io/v1',
      key: env('MINIMAX_API_KEY'),
      // Bản highspeed ~100 token/giây so với ~60 của bản thường (tài liệu MiniMax). Gói không
      // cho dùng bản highspeed thì tự lùi về fallbackModel trong cùng nhà cung cấp.
      model: env('MINIMAX_MODEL') || env('MINIMAX_ENRICH_MODEL') || 'MiniMax-M2.7-highspeed',
      fallbackModel: env('MINIMAX_FALLBACK_MODEL') || 'MiniMax-M2.7',
      style: 'openai',
    },
    // DeepSeek gọi thẳng (CEO chốt 17/10/2026): dự phòng ngay sau MiniMax, không qua LAN/cổng Hermes.
    // Chỉ bật khi có DEEPSEEK_API_KEY. KHÔNG nằm trong LLM_NO_TRAIN_PROVIDERS (chưa xác minh chính sách
    // huấn luyện) → không nhận dữ liệu khách, chỉ phục vụ lượt công khai.
    deepseek: {
      baseUrl: env('DEEPSEEK_BASE_URL') || 'https://api.deepseek.com/v1',
      key: env('DEEPSEEK_API_KEY'),
      model: env('DEEPSEEK_MODEL') || 'deepseek-chat',
      style: 'openai',
    },
    openrouter: {
      baseUrl: env('OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1',
      key: env('OPENROUTER_API_KEY'),
      model: env('OPENROUTER_ENRICH_MODEL') || 'google/gemma-3-27b-it:free',
      style: 'openai',
    },
    ollama: {
      baseUrl: env('OLLAMA_BASE_URL') || 'https://ollama.com/api',
      key: env('OLLAMA_API_KEY'),
      model: env('OLLAMA_ENRICH_MODEL') || 'gemma2',
      style: 'ollama',
    },
  };
}

// MiniMax gọi thẳng trước: một bước mạng, không xếp hàng sau các việc khác của cổng Hermes
// (đo 29/09: 33–38 % lượt qua Hermes lỗi vì giới hạn tốc độ). Gemini KHÔNG có ở đây — guard.
// Provider nào thiếu key sẽ tự bị skip (vd VPS chưa có MINIMAX_API_KEY → đi Hermes).
const DEFAULT_ORDER = ['minimax', 'deepseek', 'hermes', 'openrouter'];

async function openaiChat(p, messages, { json, temperature = 0.1, maxTokens = 4000, signal, extraBody } = {}) {
  const baseUrl = String(p.baseUrl || '').replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: p.model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      ...(extraBody || {}),
    }),
    signal,
  });
  if (!res.ok) {
    const t = await res.text();
    const err = new Error(`HTTP ${res.status}: ${t.slice(0, 250)}`);
    err.status = res.status;
    Object.defineProperty(err, 'body', { value: t, writable: true, configurable: true });
    throw err;
  }
  // Một số router (9Router sau cổng Hermes) gắn "data: [DONE]" sau JSON kể cả khi không stream.
  const raw = (await res.text()).replace(/\s*(data:\s*\[DONE\]\s*)+$/, '').trim();
  const data = JSON.parse(raw);
  return {
    content: data.choices?.[0]?.message?.content ?? '',
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
    // #725-46: "length" = chạm max_tokens (MiniMax tính cả phần <think>) — bên gọi phân biệt JSON cụt với JSON hỏng.
    finishReason: data.choices?.[0]?.finish_reason ?? null,
  };
}

async function ollamaChat(p, messages, { json, temperature = 0.1, signal } = {}) {
  const res = await fetch(`${p.baseUrl}/chat`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: p.model,
      messages,
      stream: false,
      options: { temperature },
      ...(json ? { format: 'json' } : {}),
    }),
    signal,
  });
  if (!res.ok) {
    const t = await res.text();
    const err = new Error(`HTTP ${res.status}: ${t.slice(0, 250)}`);
    err.status = res.status;
    Object.defineProperty(err, 'body', { value: t, writable: true, configurable: true });
    throw err;
  }
  const data = await res.json();
  return { content: data.message?.content ?? '', inputTokens: data.prompt_eval_count, outputTokens: data.eval_count };
}

/**
 * chat(messages, opts) → { content, provider, model }
 * opts: { json, temperature, maxTokens, order, allowGemini, timeoutMs, private, step }
 *   step: tên bước của caller (#425) — khoá ngắt mạch (provider, step): provider đã timeout liên tiếp ở bước này
 *   bị bỏ qua ngay (không chờ timeout lần nữa) tới hết giờ nghỉ; lỗi 4xx/5xx không đếm.
 *   private: lượt có dữ liệu khách (mặc định theo ngữ cảnh withPrivateData / HS_LLM_PRIVATE_ALL) → chỉ gọi nhà
 *   cung cấp trong danh sách trắng, không gọi mẫu ":free"; không gọi được ai → ném lỗi code NO_PRIVATE_LLM.
 */
export async function chat(messages, opts = {}) {
  const only9Router = benchOnly9Router();
  const PROVIDERS = buildProviders();
  if (only9Router) {
    const h = PROVIDERS.hermes;
    if (!h || !h.baseUrl || !h.key) throw bench9RouterNotConfiguredError();
  }
  const order = only9Router ? ['hermes'] : (opts.order || DEFAULT_ORDER).slice();
  if (!only9Router && (opts.allowGemini || env('ALLOW_GEMINI_FALLBACK') === '1')) {
    order.push('__gemini_blocked__'); // vẫn block — Gemini không impl ở router này (an toàn tuyệt đối)
  }
  const priv = only9Router ? false : (opts.private != null ? Boolean(opts.private) : isPrivate());
  const step = opts.step || null;
  let attempted = 0;
  const errors = [];
  const ac = opts.timeoutMs ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), opts.timeoutMs) : null;
  try {
    for (const name of order) {
      if (name === '__gemini_blocked__') { errors.push('gemini: blocked by router (dùng script Gemini riêng nếu thực sự cần)'); continue; }
      const p = PROVIDERS[name];
      if (!p || !p.key) { errors.push(`${name}: no key`); continue; }
      if (!p.baseUrl) { errors.push(`${name}: no baseUrl`); continue; }
      if (priv && !privateAllowed(name, 'x')) { errors.push(`${name}: bỏ qua — dữ liệu khách, ngoài LLM_NO_TRAIN_PROVIDERS`); continue; }
      // #425: một AbortController cho cả chuỗi — đã hết giờ ở provider trước thì provider sau cũng chỉ lỗi
      // AbortError ngay lập tức (không phải lỗi của họ) → dừng, không ghi oan vào ngắt mạch.
      if (ac?.signal.aborted) { errors.push(`${name}: bỏ qua — lượt đã hết giờ (${opts.timeoutMs}ms)`); break; }
      if (ngatMachDangMo(name, step)) {
        const lyDo = ngatMachLyDo(name, step);
        const chiTiet = lyDo === 'HET_HAN_MUC' ? 'hết hạn mức 429' : lyDo === 'THANH_TOAN' ? 'lỗi thanh toán/khoá' : 'timeout liên tiếp';
        errors.push(`${name}: bỏ qua — ngắt mạch đang mở cho bước ${step || '-'} (${chiTiet})`);
        continue;
      }
      // Hồ sơ theo bước (opts.minimax = { model, extraBody }) — chỉ áp cho MiniMax; mẫu hồ sơ lỗi
      // 400/403/404 thì lùi về mẫu mặc định (M2.7) như cũ. Xem lib/llm-tier.js stepProfile().
      const prof = name === 'minimax' && opts.minimax?.model ? opts.minimax : null;
      const models = [...(prof ? [prof.model] : []), p.model, ...(p.fallbackModel && p.fallbackModel !== p.model ? [p.fallbackModel] : [])]
        .filter((m, i, a) => a.indexOf(m) === i);
      for (const model of models) {
        if (priv && isFreeModel(model)) { errors.push(`${name}/${model}: bỏ qua — dữ liệu khách không đi mẫu miễn phí`); continue; }
        attempted += 1;
        try {
          const pm = { ...p, model };
          const callOpts = { ...opts, signal: ac?.signal, extraBody: prof && model === prof.model ? prof.extraBody : undefined };
          const out = p.style === 'openai' ? await openaiChat(pm, messages, callOpts) : await ollamaChat(pm, messages, callOpts);
          const content = out.content;
          // Lượt đã tính tiền kể cả khi nội dung rỗng → ghi usage trước khi kiểm rỗng. Không trả usage = -1.
          recordUsage({ provider: name, model, inputTokens: out.inputTokens, outputTokens: out.outputTokens });
          if (!content || !content.trim()) {
            windowGhiNhan({ provider: name, ok: false, loi: new Error('empty response') });
            errors.push(`${name}/${model}: empty response`);
            break;
          }
          ngatMachGhiThanhCong(name, step);
          windowGhiNhan({ provider: name, ok: true });
          return { content, provider: name, model, finishReason: out.finishReason ?? null };
        } catch (e) {
          // #325: AbortError → nói rõ là timeout sau bao lâu (chẩn đoán phases, không còn "aborted" mơ hồ)
          const timedOut = e?.name === 'AbortError';
          const msg = timedOut ? `timeout sau ${opts.timeoutMs || '?'}ms` : e.message;
          errors.push(`${name}/${model}: ${msg}`);
          if (timedOut) {
            windowGhiNhan({ provider: name, ok: false, loi: e });
            ngatMachGhiTimeout(name, step);
            break;
          } // #425: đếm timeout theo (provider, step); hết giờ thì không lùi model
          const loai429 = laLoiHetHanMuc(e)
            ? 'HET_HAN_MUC'
            : (Number(e?.status) === 429 || /\b(?:HTTP\s+)?429\b/i.test(String(e?.message || '')) ? 'RATE_LIMIT' : null);
          windowGhiNhan({ provider: name, ok: false, loai429, loi: e });
          if (loai429 === 'HET_HAN_MUC') {
            ngatMachGhiHetHanMuc(name, e);
            if (ngatMachHetHanMucBat()) break;
          }
          // Chỉ lùi model khi lỗi do model/gói (400/403/404); lỗi mạng, 429, 5xx → sang nhà cung cấp kế.
          // RIÊNG mẫu hồ sơ theo bước (vd MiniMax-M3): gói Token Plan giới hạn tốc độ riêng (429 "Token
          // Plan rate limit", đo 06/10/2026) → lùi về mẫu mặc định cùng nhà cung cấp, không bỏ lượt.
          const profileModel = prof && model === prof.model;
          if (!profileModel && !/HTTP (400|403|404)\b/.test(String(e.message))) break;
        }
      }
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (priv && attempted === 0) throw noPrivateLlmError(errors.join(' | '));
  throw new Error('All providers failed: ' + errors.join(' | '));
}

export function listConfigured() {
  return Object.entries(buildProviders()).map(([n, p]) => ({ provider: n, hasKey: !!p.key, model: p.model, fallbackModel: p.fallbackModel || null, baseUrl: p.baseUrl }));
}
