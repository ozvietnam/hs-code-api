const { recordUsage } = require('./usage-context');

// Gemini đôi khi trả JSON kèm chữ thừa / khối thứ hai (đo 07/10/2026: "non-whitespace after JSON at
// position 1981") → thử parse chặt, hỏng thì dùng parser chịu lỗi dùng chung với MiniMax.
/** Trả một object. Gemini có khi bọc câu trả lời trong ngoặc vuông ("[{…}]"): đọc bằng parser chung với các nhà cung cấp khác, vì không bước nào nhận mảng. */
function parseGeminiJson(text) {
  try { const j = JSON.parse(text); if (!Array.isArray(j)) return j; } catch { /* xuống parser chung */ }
  return require('./parse-json').parseJsonLoose(text);
}

// OZV-749: trích tên hạn mức (quotaId/quotaMetric) từ thân lỗi 429 của Google (google.rpc.QuotaFailure).
// Tín hiệu hết lượt theo NGÀY nằm ở đây — tận vị trí ~431 trong thân 557 ký tự, tức SAU mốc cắt 300 ký tự
// của err.message bên dưới; đọc từ trường này thay vì đọc message đã cắt.
function quotaIdsFromBody(detail) {
  try {
    const parsed = JSON.parse(detail);
    const out = [];
    for (const d of parsed?.error?.details || []) {
      for (const v of d?.violations || []) {
        if (v?.quotaId) out.push(String(v.quotaId));
        if (v?.quotaMetric) out.push(String(v.quotaMetric));
      }
    }
    return out.length ? out.join(' ') : null;
  } catch { return null; }
}

// Một lượt generateContent dùng chung cho chữ và ảnh: cùng khóa, cùng cách báo lỗi, cùng parser.
async function geminiRequest({ systemPrompt, parts, modelEnv, defaultModel, apiKey: keyOverride, timeoutMs, usageProvider = 'gemini' }) {
  const apiKey = keyOverride || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured');
    err.code = 'LLM_NOT_CONFIGURED';
    throw err;
  }

  const model = (process.env[modelEnv] || defaultModel).replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const started = Date.now();
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });

  if (!response.ok) {
    const detail = await response.text();
    const err = new Error(`Gemini API error ${response.status}: ${detail.slice(0, 300)}`);
    err.code = 'GEMINI_API_ERROR';
    err.status = response.status;
    // OZV-749: gắn thông tin cho MÁY đọc — quotaResetAt (llm-tier.js) dò chữ PerDay trên hai trường này
    // thay vì trên message đã cắt 300 ký tự (mất chữ PerDay ở vị trí 431 ⇒ cạn hạn mức NGÀY chỉ nghỉ 65 giây).
    // body gắn KHÔNG đếm được (non-enumerable): JSON.stringify/log mặc định không lộ thân lỗi (repo công khai,
    // thân lỗi Google có thể chứa tên project); quotaId chỉ là tên hạn mức, an toàn.
    err.quotaId = quotaIdsFromBody(detail);
    Object.defineProperty(err, 'body', { value: detail, writable: true, configurable: true });
    throw err;
  }

  const data = await response.json();
  // Lượt đã tính tiền kể cả khi trả rỗng/JSON hỏng → ghi usage ngay sau khi có phản hồi. Thiếu = -1.
  // Google tính tiền token ra = chữ trả lời + token suy nghĩ (aistudio.google.com/docs/thinking), ghi ở hai ô riêng.
  const tokenRa = [data.usageMetadata?.candidatesTokenCount, data.usageMetadata?.thoughtsTokenCount].filter(Number.isInteger);
  recordUsage({
    provider: usageProvider,
    model: `models/${model}`,
    inputTokens: data.usageMetadata?.promptTokenCount,
    outputTokens: tokenRa.length ? tokenRa.reduce((a, b) => a + b, 0) : undefined,
  });
  // Một câu trả lời có thể chia nhiều mẩu: ghép đủ các mẩu chữ, bỏ mẩu suy nghĩ, như thư viện chính thức @google/genai. Chỉ lấy mẩu đầu thì JSON cụt
  // và parser vớt một mảnh con làm đáp án.
  const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => typeof p?.text === 'string' && !p.thought).map((p) => p.text).join('');
  if (!text) {
    const err = new Error('Gemini returned empty response');
    err.code = 'GEMINI_EMPTY';
    throw err;
  }

  return {
    json: parseGeminiJson(text),
    model: `models/${model}`,
    ms: Date.now() - started,
  };
}

async function geminiGenerateJson({ systemPrompt, userPrompt, modelEnv, defaultModel, apiKey, usageProvider }) {
  return geminiRequest({ systemPrompt, parts: [{ text: userPrompt }], modelEnv, defaultModel, apiKey, usageProvider });
}

/**
 * Gọi Gemini kèm ảnh (vision) — images: [{ mimeType, data: base64 }]. Ảnh đứng trước chữ hỏi.
 * Dùng cho lib/image-facts.js (phiếu hồ sơ đọc ảnh SKU/ảnh chính, 09/10/2026).
 */
async function geminiGenerateWithImages({ systemPrompt, userPrompt, images = [], modelEnv = 'GEMINI_VISION_MODEL', defaultModel = 'gemini-3.8-flash', apiKey, timeoutMs }) {
  const parts = [
    ...images.filter((i) => i && i.data).map((i) => ({ inline_data: { mime_type: i.mimeType || 'image/jpeg', data: i.data } })),
    { text: userPrompt },
  ];
  return geminiRequest({ systemPrompt, parts, modelEnv, defaultModel, apiKey, timeoutMs });
}

module.exports = { geminiGenerateJson, geminiGenerateWithImages, parseGeminiJson };
