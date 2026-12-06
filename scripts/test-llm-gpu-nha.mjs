// scripts/test-llm-gpu-nha.mjs — bộ chuyển đổi GPU nhà (Ollama /api/chat): không gọi mạng, fetch giả.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const g = require('../lib/llm-gpu-nha.js');
let pass = 0; let fail = 0;
const ok = (c, ten, ct = '') => { if (c) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten} ${ct}`); } };
const traVe = (d, status = 200) => async (url, init) => { traVe.cuoi = { url, body: JSON.parse(init.body) }; return { ok: status < 400, status, json: async () => d }; };
const dung = (over = {}) => ({ model: 'm', done: true, done_reason: 'stop', prompt_eval_count: 100, eval_count: 20, eval_duration: 1e8, message: { role: 'assistant', content: '{"ket":"giu"}', thinking: '' }, ...over });
const loiCua = async (f) => { try { await f(); return null; } catch (e) { return e; } };

delete process.env.HS_GPU_NHA_URL; delete process.env.HS_GPU_NHA_MO_HINH;
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_CAU_HINH', 'thiếu URL / tên mô hình → lỗi cấu hình, không đoán');
process.env.HS_GPU_NHA_URL = 'http://may-gpu:11434/'; process.env.HS_GPU_NHA_MO_HINH = 'qwen-thu';
delete process.env.HS_GPU_NHA_THINK; delete process.env.HS_GPU_NHA_MAX_TOKENS;

g._thu(traVe(dung()));
const r = await g.callGpuNhaJson('he', 'nguoi', { maxTokens: 3000 });
const b = traVe.cuoi.body;
ok(r.json.ket === 'giu' && r.usd === 0 && r.stopReason === 'stop', 'trả lời stop → đọc JSON, không tiền');
ok(traVe.cuoi.url === 'http://may-gpu:11434/api/chat' && b.model === 'qwen-thu' && b.stream === false, 'gọi /api/chat của Ollama, đúng tên mô hình, không stream');
ok(b.think === false && b.options.temperature === 0 && b.options.num_predict === 3000, 'mặc định think off, temperature 0, trần token theo động cơ', JSON.stringify(b));
ok(!('num_ctx' in b.options) && !('keep_alive' in b), 'không gửi num_ctx / keep_alive (không làm máy nạp lại mô hình)');
ok(b.messages[0].role === 'system' && b.messages.at(-1).role === 'user', 'lời dặn hệ thống + lượt user cuối');

process.env.HS_GPU_NHA_THINK = 'on'; process.env.HS_GPU_NHA_MAX_TOKENS = '30000';
g._thu(traVe(dung({ message: { content: '{"ket":"loai"}', thinking: 'x'.repeat(500) } })));
const r2 = await g.callGpuNhaJson('he', 'nguoi', { maxTokens: 3000 });
ok(traVe.cuoi.body.think === true && traVe.cuoi.body.options.num_predict === 30000 && r2.usage.nghiKyTu === 500, 'HS_GPU_NHA_THINK=on + HS_GPU_NHA_MAX_TOKENS ghi đè trần; ghi độ dài phần nghĩ');
process.env.HS_GPU_NHA_THINK = 'co';
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_CAU_HINH', 'HS_GPU_NHA_THINK sai giá trị → lỗi cấu hình');
delete process.env.HS_GPU_NHA_THINK; delete process.env.HS_GPU_NHA_MAX_TOKENS;

g._thu(traVe(dung({ done_reason: 'length', message: { content: '', thinking: 'y'.repeat(900) } })));
const eL = await loiCua(() => g.callGpuNhaJson('s', 'u'));
ok(eL?.code === 'GPU_NHA_STOP_LENGTH' && !/empty response|JSON|timeout/i.test(eL.message), 'bị cắt ở trần token (length) → lỗi của lượt, không phải "không", không thử lại vô ích', eL?.message);
g._thu(traVe(dung({ done_reason: 'length', message: { content: '{"ket":"loai"}' } })));
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_STOP_LENGTH', 'length mà có JSON đọc được vẫn là lỗi (đọc done_reason trước nội dung)');
g._thu(traVe(dung({ message: { content: '  ', thinking: 'z' } })));
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_RONG', 'nội dung rỗng → lỗi');
g._thu(traVe(dung({ prompt_eval_count: 32760, eval_count: 20 })));
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_CTX', 'chạm trần ngữ cảnh → lỗi (lời nhắc có thể đã bị cắt)');
g._thu(traVe({ error: 'model not found' }, 404));
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_HTTP', 'HTTP lỗi → lỗi');
g._thu(traVe(dung({ message: { content: 'không phải json' } })));
ok((await loiCua(() => g.callGpuNhaJson('s', 'u')))?.code === 'GPU_NHA_JSON', 'JSON hỏng → lỗi');
g._thu((url, init) => new Promise((res, rej) => init.signal.addEventListener('abort', () => rej(init.signal.reason))));
const t0 = Date.now();
const giu = setInterval(() => {}, 100); // AbortSignal.timeout không giữ tiến trình sống
const eT = await loiCua(() => g.callGpuNhaJson('s', 'u', { timeoutMs: 60000, hanChotMs: Date.now() + 1200 }));
clearInterval(giu);
ok(eT?.code === 'GPU_NHA_TIMEOUT' && /timeout/.test(eT.message) && Date.now() - t0 < 5000, 'hết giờ theo hạn chót của ca (không chờ timeoutMs) → lỗi timeout', `${eT?.code} ${Date.now() - t0}ms`);

console.log(`\ntest-llm-gpu-nha: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
