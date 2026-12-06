// lib/llm-anthropic.js — Gọi Claude Haiku 5.5 bằng SDK chính chủ @anthropic-ai/sdk (không qua 9Router, không qua lớp giả OpenAI).
//
// Chỉ động cơ đa hướng dùng, khi HS_DA_HUONG_MO_HINH=haiku (mặc định minimax, xem data/luat/bang-co.json). Không chạm chuỗi
// llm-tier của đường khách.
//
// Khoá: ANTHROPIC_API_KEY trong môi trường (SDK tự đọc). Không in, không ghi khoá ra đâu.
//
// Luật của Haiku 5.5 mà tệp này giữ:
//   - model 'claude-haiku-5-5'; output_config.effort lấy từ HS_HAIKU_EFFORT (mặc định low).
//   - thinking mặc định adaptive (không gửi trường thinking). HS_HAIKU_THINKING=disabled gửi {type:'disabled'}, chỉ hợp lệ khi
//     effort là low / medium / high (xhigh, max sẽ bị 400 → chặn từ đây).
//   - KHÔNG gửi temperature / top_p / top_k (400), KHÔNG prefill lượt assistant (400): messages kết thúc bằng lượt user.
//   - JSON: lời dặn của động cơ đã bắt "trả DUY NHẤT JSON"; đọc bằng parseJsonLoose như đường MiniMax (không đổi lời dặn).
//   - Đọc stop_reason TRƯỚC khi đọc nội dung: refusal / max_tokens / model_context_window_exceeded là LỖI của lượt đó.
//   - Lỗi API: lớp lỗi có kiểu của SDK, thử lại mặc định của SDK (2 lần cho 408/409/429/5xx/mất kết nối).
//   - Mỗi lượt ghi usage (vào, ra, nghĩ) + tiền theo bảng giá Haiku 5.5.
//
// Sổ chi (tuỳ chọn, cho đo): HS_HAIKU_SO_CHI=<tệp jsonl> ghi một dòng mỗi lượt; HS_HAIKU_TRAN_USD=<số> là trần cứng tính trên
// CẢ sổ (cộng dồn qua nhiều lần chạy): chạm trần thì lượt sau ném HAIKU_HET_TRAN, không gọi API nữa.

const fs = require('fs');
const { parseJsonLoose } = require('./parse-json');

const MO_HINH = 'claude-haiku-5-5';
const MUC_EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'];
// Giá Haiku 5.5 (USD / 1 triệu token): lời nhắc ≤ 100K token $0.10 vào / $0.50 ra; dài hơn $0.50 / $2.50.
// Token nghĩ tính trong output_tokens.
const GIA = { ngan: { vao: 0.10, ra: 0.50 }, dai: { vao: 0.50, ra: 2.50 }, nguong: 100000 };

let client = null;
function layClient() {
  if (client) return client;
  const Anthropic = require('@anthropic-ai/sdk');
  client = new Anthropic(); // ANTHROPIC_API_KEY từ môi trường; maxRetries mặc định của SDK
  return client;
}

function cauHinh() {
  const effort = String(process.env.HS_HAIKU_EFFORT || 'low').trim().toLowerCase();
  if (!MUC_EFFORT.includes(effort)) throw loi('HAIKU_CAU_HINH', `HS_HAIKU_EFFORT không hợp lệ: ${effort}`);
  const thinking = String(process.env.HS_HAIKU_THINKING || 'adaptive').trim().toLowerCase();
  if (!['adaptive', 'disabled'].includes(thinking)) throw loi('HAIKU_CAU_HINH', `HS_HAIKU_THINKING không hợp lệ: ${thinking}`);
  if (thinking === 'disabled' && !['low', 'medium', 'high'].includes(effort)) {
    throw loi('HAIKU_CAU_HINH', `thinking disabled chỉ đi với effort low/medium/high (đang ${effort})`);
  }
  return { effort, thinking };
}

function loi(code, msg, cause) {
  const e = new Error(msg);
  e.code = code;
  if (cause) e.cause = cause;
  return e;
}

function tinhTien(u) {
  const vao = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  const g = vao > GIA.nguong ? GIA.dai : GIA.ngan;
  // Không dùng prompt caching ở đây; nếu có, đọc cache vẫn tính theo giá vào đầy đủ (ước trên, an toàn cho trần).
  return (vao * g.vao + (u.output_tokens || 0) * g.ra) / 1e6;
}

// ── sổ chi ──
let daChi = null;
function soChi() { return process.env.HS_HAIKU_SO_CHI || ''; }
function tongDaChi() {
  if (daChi != null) return daChi;
  daChi = 0;
  const p = soChi();
  if (p && fs.existsSync(p)) {
    for (const d of fs.readFileSync(p, 'utf8').split('\n')) {
      if (!d.trim()) continue;
      try { daChi += Number(JSON.parse(d).usd) || 0; } catch { /* dòng hỏng bỏ qua */ }
    }
  }
  return daChi;
}
function tranUsd() { const t = Number(process.env.HS_HAIKU_TRAN_USD); return Number.isFinite(t) && t > 0 ? t : null; }
function ghiSo(dong) {
  daChi = tongDaChi() + (dong.usd || 0);
  const p = soChi();
  if (p) fs.appendFileSync(p, JSON.stringify(dong) + '\n');
}

/**
 * Gọi Haiku 5.5, trả { json, text, provider, model, usage:{vao,ra,nghi}, usd, stopReason, ms }.
 * Ném lỗi (có .code) khi: hết trần, cấu hình sai, API lỗi sau khi SDK thử lại, stop_reason không phải end_turn, JSON không đọc được.
 */
async function callAnthropicJson(systemPrompt, userPrompt, opts = {}) {
  const { effort, thinking } = cauHinh();
  const tran = tranUsd();
  if (tran != null && tongDaChi() >= tran) throw loi('HAIKU_HET_TRAN', `Haiku: đã chi ${tongDaChi().toFixed(4)} USD ≥ trần ${tran} USD`);

  const body = {
    model: MO_HINH,
    max_tokens: opts.maxTokens || 12000,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    output_config: { effort },
    ...(thinking === 'disabled' ? { thinking: { type: 'disabled' } } : {}),
  };
  const Anthropic = require('@anthropic-ai/sdk');
  const t0 = Date.now();
  // Hạn chót của ca (hanChotMs) cắt cả lượt lẫn các lần SDK tự thử lại; timeoutMs là trần một lần gửi.
  const reqOpts = {};
  if (opts.timeoutMs) reqOpts.timeout = opts.timeoutMs;
  if (opts.hanChotMs) reqOpts.signal = AbortSignal.timeout(Math.max(1000, opts.hanChotMs - Date.now()));
  let res;
  try {
    res = await layClient().messages.create(body, reqOpts);
  } catch (e) {
    const ms = Date.now() - t0;
    ghiSo({ t: new Date().toISOString(), nhan: opts.nhan || null, effort, thinking, ms, loi: e?.constructor?.name || 'Error', status: e?.status ?? null, usd: 0 });
    if (e instanceof Anthropic.APIConnectionTimeoutError || e instanceof Anthropic.APIUserAbortError) throw loi('HAIKU_TIMEOUT', `Haiku timeout sau ${ms} ms`, e);
    if (e instanceof Anthropic.RateLimitError) throw loi('HAIKU_429', `Haiku 429 (rate limit) sau khi SDK thử lại`, e);
    if (e instanceof Anthropic.BadRequestError) throw loi('HAIKU_400', `Haiku 400: ${String(e.message).slice(0, 300)}`, e);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw loi('HAIKU_KHOA', `Haiku khoá bị từ chối (${e.status})`, e);
    if (e instanceof Anthropic.APIConnectionError) throw loi('HAIKU_KET_NOI', `Haiku mất kết nối: ${String(e.message).slice(0, 200)}`, e);
    if (e instanceof Anthropic.APIError) throw loi('HAIKU_API', `Haiku API ${e.status}: ${String(e.message).slice(0, 300)}`, e);
    throw e;
  }
  const ms = Date.now() - t0;
  const u = res.usage || {};
  const usage = { vao: u.input_tokens || 0, ra: u.output_tokens || 0, nghi: u.output_tokens_details?.thinking_tokens ?? null };
  const usd = tinhTien(u);
  ghiSo({ t: new Date().toISOString(), nhan: opts.nhan || null, effort, thinking, ms, stop: res.stop_reason, ...usage, usd });

  if (res.stop_reason !== 'end_turn') {
    const chiTiet = res.stop_reason === 'refusal' && res.stop_details ? ` (${res.stop_details.category || 'không rõ loại'})` : '';
    throw loi(`HAIKU_STOP_${String(res.stop_reason).toUpperCase()}`, `Haiku dừng vì ${res.stop_reason}${chiTiet} — không coi là câu trả lời`);
  }
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!text.trim()) throw loi('HAIKU_RONG', 'Haiku empty response (không có khối text)');
  let json;
  try { json = parseJsonLoose(text); } catch (e) { throw loi('HAIKU_JSON', `Haiku trả JSON không đọc được: ${String(e.message).slice(0, 120)}`, e); }
  return { json, text, provider: 'anthropic', model: res.model || MO_HINH, usage, usd, stopReason: res.stop_reason, ms };
}

// Chỉ cho kiểm thử: thay client SDK bằng client giả, xoá bộ nhớ sổ chi.
function _thu(c) { client = c; daChi = null; }

module.exports = { callAnthropicJson, tinhTien, tongDaChi, MO_HINH, _thu };
