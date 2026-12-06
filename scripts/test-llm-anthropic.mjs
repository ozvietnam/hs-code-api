// scripts/test-llm-anthropic.mjs — kiểm lib/llm-anthropic.js bằng client giả (không gọi mạng, không cần khoá).
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const require = createRequire(import.meta.url);
const duong = require.resolve('../lib/llm-anthropic.js');
let pass = 0, fail = 0;
const ok = (dk, ten) => { if (dk) { pass += 1; console.log('PASS', ten); } else { fail += 1; console.log('FAIL', ten); } };

function napMoi(env = {}) {
  for (const k of ['HS_HAIKU_EFFORT', 'HS_HAIKU_THINKING', 'HS_HAIKU_SO_CHI', 'HS_HAIKU_TRAN_USD']) delete process.env[k];
  Object.assign(process.env, env);
  delete require.cache[duong];
  return require(duong);
}
function clientGia(traVe) {
  const goi = [];
  return { goi, messages: { create: async (body, opts) => { goi.push({ body, opts }); return typeof traVe === 'function' ? traVe(body) : traVe; } } };
}
const traLoi = (stop, text, u = {}) => ({
  model: 'claude-haiku-5-5', stop_reason: stop, stop_details: stop === 'refusal' ? { type: 'refusal', category: 'cyber' } : null,
  content: [{ type: 'thinking', thinking: '', signature: 'x' }, ...(text != null ? [{ type: 'text', text }] : [])],
  usage: { input_tokens: 1000, output_tokens: 300, output_tokens_details: { thinking_tokens: 200 }, ...u },
});
async function loiCua(p) { try { await p; return null; } catch (e) { return e; } }

// 1. thân lời gọi: đúng mô hình, effort mặc định low, không thinking, không tham số lấy mẫu, kết thúc bằng lượt user
{
  const m = napMoi();
  const c = clientGia(traLoi('end_turn', '{"ket":"giu"}'));
  m._thu(c);
  const r = await m.callAnthropicJson('HE', 'NGUOI', { timeoutMs: 5000 });
  const b = c.goi[0].body;
  ok(b.model === 'claude-haiku-5-5', 'model claude-haiku-5-5');
  ok(b.output_config?.effort === 'low' && !('format' in b.output_config), 'effort mặc định low');
  ok(!('thinking' in b), 'mặc định không gửi thinking (adaptive)');
  ok(!('temperature' in b) && !('top_p' in b) && !('top_k' in b), 'không gửi temperature/top_p/top_k');
  ok(b.messages.at(-1).role === 'user' && b.system === 'HE', 'không prefill: lượt cuối là user');
  ok(c.goi[0].opts.timeout === 5000, 'truyền timeout cho SDK');
  ok(r.json.ket === 'giu' && r.usage.nghi === 200 && r.usage.vao === 1000 && r.usage.ra === 300, 'đọc JSON + usage vào/ra/nghĩ');
}
// 2. thinking disabled
{
  const m = napMoi({ HS_HAIKU_THINKING: 'disabled', HS_HAIKU_EFFORT: 'medium' });
  const c = clientGia(traLoi('end_turn', '{}'));
  m._thu(c);
  await m.callAnthropicJson('HE', 'NGUOI');
  ok(c.goi[0].body.thinking?.type === 'disabled' && c.goi[0].body.output_config.effort === 'medium', 'disabled + medium gửi {type:disabled}');
}
// 3. disabled với xhigh: lỗi cấu hình, không gọi API
{
  const m = napMoi({ HS_HAIKU_THINKING: 'disabled', HS_HAIKU_EFFORT: 'xhigh' });
  const c = clientGia(traLoi('end_turn', '{}'));
  m._thu(c);
  const e = await loiCua(m.callAnthropicJson('HE', 'NGUOI'));
  ok(e?.code === 'HAIKU_CAU_HINH' && c.goi.length === 0, 'disabled + xhigh bị chặn trước khi gọi');
}
// 4. stop_reason khác end_turn là lỗi của lượt
for (const stop of ['refusal', 'max_tokens', 'model_context_window_exceeded']) {
  const m = napMoi();
  m._thu(clientGia(traLoi(stop, '{"ket":"giu"}')));
  const e = await loiCua(m.callAnthropicJson('HE', 'NGUOI'));
  ok(e?.code === `HAIKU_STOP_${stop.toUpperCase()}`, `stop_reason ${stop} → lỗi, không đọc nội dung`);
}
// 5. không có text / JSON hỏng
{
  const m = napMoi();
  m._thu(clientGia(traLoi('end_turn', null)));
  const e1 = await loiCua(m.callAnthropicJson('HE', 'NGUOI'));
  ok(e1?.code === 'HAIKU_RONG' && /empty response/.test(e1.message), 'không có khối text → empty response (động cơ thử lại một lần)');
  m._thu(clientGia(traLoi('end_turn', 'không phải json')));
  const e2 = await loiCua(m.callAnthropicJson('HE', 'NGUOI'));
  ok(e2?.code === 'HAIKU_JSON' && /JSON/.test(e2.message), 'JSON hỏng → lỗi JSON (động cơ thử lại một lần)');
}
// 6. tiền theo bảng giá
{
  const m = napMoi();
  ok(Math.abs(m.tinhTien({ input_tokens: 100000, output_tokens: 1e6 }) - 0.51) < 1e-9, 'giá ≤100K: $0.10 vào + $0.50 ra mỗi triệu');
  ok(Math.abs(m.tinhTien({ input_tokens: 200000, output_tokens: 0 }) - 0.1) < 1e-9, 'giá >100K: $0.50 mỗi triệu vào');
}
// 7. sổ chi + trần cứng cộng dồn qua lần chạy
{
  const so = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'haiku-')), 'so.jsonl');
  fs.writeFileSync(so, JSON.stringify({ usd: 2.5 }) + '\n' + JSON.stringify({ usd: 2.5 }) + '\n');
  const m = napMoi({ HS_HAIKU_SO_CHI: so, HS_HAIKU_TRAN_USD: '5' });
  const c = clientGia(traLoi('end_turn', '{}'));
  m._thu(c);
  const e = await loiCua(m.callAnthropicJson('HE', 'NGUOI'));
  ok(e?.code === 'HAIKU_HET_TRAN' && c.goi.length === 0, 'chạm trần $5 trên sổ → không gọi API');
  fs.writeFileSync(so, JSON.stringify({ usd: 1 }) + '\n');
  const m2 = napMoi({ HS_HAIKU_SO_CHI: so, HS_HAIKU_TRAN_USD: '5' });
  m2._thu(clientGia(traLoi('end_turn', '{}')));
  await m2.callAnthropicJson('HE', 'NGUOI');
  const dong = fs.readFileSync(so, 'utf8').trim().split('\n');
  const cuoi = JSON.parse(dong.at(-1));
  ok(dong.length === 2 && cuoi.vao === 1000 && cuoi.nghi === 200 && cuoi.stop === 'end_turn' && cuoi.usd > 0, 'ghi một dòng sổ mỗi lượt (usage + USD)');
  ok(!/HE|NGUOI/.test(dong.at(-1)), 'sổ không chứa nội dung lời nhắc');
}
napMoi();
console.log(`test-llm-anthropic: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
