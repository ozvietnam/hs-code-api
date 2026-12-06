// lib/llm-gpu-nha.js — Gọi mô hình trên máy GPU nhà bằng API gốc của Ollama (/api/chat), KHÔNG qua 9Router (combo gpu-nha của
// 9Router trỏ gemma, và không bật/tắt được "think" từng lượt).
//
// Chỉ động cơ đa hướng dùng, khi HS_DA_HUONG_MO_HINH=gpu-nha (mặc định minimax, xem data/luat/bang-co.json). Không chạm chuỗi
// llm-tier của đường khách. Không có trong mã: địa chỉ máy và tên mô hình — lấy từ HS_GPU_NHA_URL, HS_GPU_NHA_MO_HINH (thiếu thì
// báo lỗi cấu hình, không đoán).
//
// Luật tệp này giữ:
//   - temperature 0 (phân loại phải lặp lại được); KHÔNG gửi num_ctx / keep_alive (gửi num_ctx khác lúc nạp làm Ollama nạp lại
//     mô hình; keep_alive đổi hạn giữ mô hình của máy — không phải việc của động cơ).
//   - think theo HS_GPU_NHA_THINK (mặc định off); trần token ra = opts.maxTokens, HS_GPU_NHA_MAX_TOKENS ghi đè (khi nghĩ cần trần lớn).
//   - Đọc done_reason TRƯỚC nội dung: khác "stop" (vd "length" = bị cắt ở trần token) là LỖI của lượt đó, không bao giờ là "không";
//     nội dung rỗng (nghĩ ăn hết trần) cũng là lỗi. Lời nhắc chạm trần ngữ cảnh (HS_GPU_NHA_CTX, mặc định 32768) = Ollama đã cắt
//     lời nhắc → lỗi.
//   - Hết giờ: cắt theo min(timeoutMs, hạn chót của ca), như các mô hình khác. Miễn phí: không sổ chi; HS_GPU_NHA_SO=<jsonl>
//     (tuỳ chọn, cho đo) ghi một dòng mỗi lượt: ms, done_reason, token vào/ra, độ dài phần nghĩ, tốc độ sinh.

const fs = require('fs');
const { parseJsonLoose } = require('./parse-json');

function loi(code, msg, cause) {
  const e = new Error(msg);
  e.code = code;
  if (cause) e.cause = cause;
  return e;
}

function cauHinh() {
  const url = String(process.env.HS_GPU_NHA_URL || '').trim().replace(/\/+$/, '');
  const moHinh = String(process.env.HS_GPU_NHA_MO_HINH || '').trim();
  if (!url || !moHinh) throw loi('GPU_NHA_CAU_HINH', 'Thiếu HS_GPU_NHA_URL hoặc HS_GPU_NHA_MO_HINH');
  const t = String(process.env.HS_GPU_NHA_THINK || 'off').trim().toLowerCase();
  if (!['on', 'off'].includes(t)) throw loi('GPU_NHA_CAU_HINH', `HS_GPU_NHA_THINK không hợp lệ: ${t}`);
  const maxEnv = Number(process.env.HS_GPU_NHA_MAX_TOKENS);
  const ctx = Number(process.env.HS_GPU_NHA_CTX) > 0 ? Number(process.env.HS_GPU_NHA_CTX) : 32768;
  return { url, moHinh, think: t === 'on', maxEnv: Number.isFinite(maxEnv) && maxEnv > 0 ? maxEnv : null, ctx };
}

function ghiSo(dong) {
  const p = process.env.HS_GPU_NHA_SO || '';
  if (p) fs.appendFileSync(p, JSON.stringify(dong) + '\n');
}

let _fetch = (...a) => fetch(...a);

/**
 * Gọi mô hình GPU nhà, trả { json, text, provider, model, usage:{vao,ra,nghiKyTu}, usd:0, stopReason, ms }.
 * Ném lỗi (có .code): cấu hình thiếu, hết giờ, HTTP lỗi, done_reason khác stop, nội dung rỗng, lời nhắc chạm trần ngữ cảnh, JSON hỏng.
 */
async function callGpuNhaJson(systemPrompt, userPrompt, opts = {}) {
  const c = cauHinh();
  const numPredict = c.maxEnv || opts.maxTokens || 12000;
  const body = {
    model: c.moHinh,
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
    stream: false,
    think: c.think,
    options: { temperature: 0, num_predict: numPredict },
  };
  const t0 = Date.now();
  const han = Math.max(1000, Math.min(opts.timeoutMs || 90000, opts.hanChotMs ? opts.hanChotMs - Date.now() : Infinity));
  let res; let d;
  try {
    res = await _fetch(`${c.url}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(han) });
    d = await res.json();
  } catch (e) {
    const ms = Date.now() - t0;
    ghiSo({ t: new Date().toISOString(), nhan: opts.nhan || null, think: c.think, ms, loi: e?.name || 'Error' });
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw loi('GPU_NHA_TIMEOUT', `GPU nhà timeout sau ${ms} ms`, e);
    throw loi('GPU_NHA_KET_NOI', `GPU nhà mất kết nối: ${String(e?.message || e).slice(0, 200)}`, e);
  }
  const ms = Date.now() - t0;
  if (!res.ok) {
    ghiSo({ t: new Date().toISOString(), nhan: opts.nhan || null, think: c.think, ms, http: res.status });
    throw loi('GPU_NHA_HTTP', `GPU nhà HTTP ${res.status}: ${String(d?.error || '').slice(0, 200)}`);
  }
  const m = d.message || {};
  const text = String(m.content || '');
  const nghi = String(m.thinking || '');
  const usage = { vao: d.prompt_eval_count || 0, ra: d.eval_count || 0, nghiKyTu: nghi.length };
  const tocDo = d.eval_duration ? +(d.eval_count / (d.eval_duration / 1e9)).toFixed(1) : null;
  ghiSo({ t: new Date().toISOString(), nhan: opts.nhan || null, think: c.think, ms, stop: d.done_reason || null, ...usage, numPredict, tocDo, choNapMs: d.load_duration ? Math.round(d.load_duration / 1e6) : null, vaoMs: d.prompt_eval_duration ? Math.round(d.prompt_eval_duration / 1e6) : null });

  if (d.done_reason !== 'stop') throw loi(`GPU_NHA_STOP_${String(d.done_reason || 'KHONG_RO').toUpperCase()}`, `GPU nhà dừng vì ${d.done_reason || 'không rõ'} (ra ${usage.ra}/${numPredict} token) — không coi là câu trả lời`);
  if (usage.vao + usage.ra >= c.ctx) throw loi('GPU_NHA_CTX', `GPU nhà: lời nhắc + trả lời chạm trần ngữ cảnh ${c.ctx} (vào ${usage.vao}) — lời nhắc có thể đã bị cắt`);
  if (!text.trim()) throw loi('GPU_NHA_RONG', 'GPU nhà empty response (nội dung rỗng)');
  let json;
  try { json = parseJsonLoose(text); } catch (e) { throw loi('GPU_NHA_JSON', `GPU nhà trả JSON không đọc được: ${String(e.message).slice(0, 120)}`, e); }
  return { json, text, provider: 'ollama-gpu-nha', model: d.model || c.moHinh, usage, usd: 0, stopReason: d.done_reason, ms };
}

// Chỉ cho kiểm thử: thay fetch.
function _thu(f) { _fetch = f; }

module.exports = { callGpuNhaJson, _thu };
