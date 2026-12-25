// Ca thực địa "cảm biến quang e3sct11" (A3, 25/11; OZV-2224, OZV-2228): vòng 1 đứng đầu 9031 hoặc 8541, trong khi sổ tay của cả
// hai nhóm loại trừ đích danh "cảm biến quang" sang nhóm khác. Điều phải giữ: loại trừ đó tới được AI (lượt giải trình) và tới
// được khách (câu hỏi phân biệt nhóm), không trả im lặng mã của nhóm đã bị loại trừ.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of ['ZAI_WEB_FACTS', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'R1_MAX_TOKENS', 'GIR_MAX_TOKENS', 'HS_HOI_THEO_SO_TAY', 'HS_EMBED_POOL']) {
  delete process.env[k];
}
process.env.CLASSIFY_BUDGET_MS = '285000';

const llmTier = require('../lib/llm-tier');
let script = [];
let llmCalls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  llmCalls.push({ r1: String(system).startsWith('VÒNG 1'), step: opts.step });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};
const ozSearch = require('../lib/oz-precedent-search.js');
ozSearch.searchOzByKeyword = async () => ({ items: [] });
console.error = () => {};
console.warn = () => {};
const { classifyLoop } = require('../lib/engine-loop.js');

let pass = 0;
let fail = 0;
const check = (n, c, x = '') => {
  if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${String(x).slice(0, 900)}`); }
};

const HANG = { tenHang: 'cảm biến quang e3sct11, điện áp 26v, nhận biết vật' };
const R1 = (hs6, nameVi) => ({
  product: { nameVi, nameEn: 'photoelectric sensor', purpose: 'Nhận biết vật', mechanism: 'điện', material: '', form: 'hoàn chỉnh', evidence: {} },
  hypotheses: [{ chapter: hs6.slice(0, 2), heading4: hs6.slice(0, 4), subheading6: hs6, why: 'giả thuyết vòng 1', confidence: 85 }],
  verify: { searchVi: ['cảm biến quang'], codes8: [], unknowns: ['Ngõ ra và nguồn cấp ngoài có sẵn hay không'] },
});
const R2 = (hs) => ({ decision: 'HOI', hs, confidence: 60, reason: 'vòng 2 giả', basis: [], conditions: [], alternatives: [], questions: [{ fact: 'ngõ ra', question: 'Đầu ra relay hay transistor?', whereToFind: 'catalogue' }] });
async function run(hang, hs6, env = { HS_SO_TAY: 'full' }, nameVi = 'Cảm biến quang E3SCT11') {
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  script = [R1(hs6, nameVi), R2(hs6), R2(hs6), R2(hs6)];
  llmCalls = [];
  try { return { out: await classifyLoop(hang, {}), gir: llmCalls.filter((c) => !c.r1).length }; } finally { for (const k of Object.keys(env)) delete process.env[k]; }
}
const dich = (r) => (r.out.soTay?.challenges || []).filter((c) => c.gate === 'SO_TAY_LOAI_TRU').map((c) => String(c.target).slice(0, 4)).sort().join();
const chu = (r) => JSON.stringify([r.out.missing, r.out.nextAction?.questions]);
const tom = (r) => JSON.stringify({ status: r.out.status, hs: r.out.results?.[0]?.hs, gir: r.gir, dich: dich(r), outcome: r.out.soTay?.outcome, missing: r.out.missing, q: r.out.nextAction?.questions?.map((q) => q.questionVi), review: r.out.review });

for (const env of [{ HS_SO_TAY: 'full' }, { HS_SO_TAY: 'full', HS_HOI_THEO_SO_TAY: 'on' }]) {
  const nhan = env.HS_HOI_THEO_SO_TAY ? 'hỏi theo sổ tay BẬT' : 'mặc định';
  const a = await run(HANG, '903149', env);
  check(`${nhan}, 9031: sổ tay loại trừ sang 90.32 và 85.36, AI được yêu cầu giải trình (2 lượt vòng 2)`, dich(a) === '8536,9032' && a.gir === 2, tom(a));
  // AI không giải trình được ⇒ chưa chốt. Hỏi theo sổ tay thì khách nhận câu phân biệt; mặc định thì người xem nhận lý do.
  const noi = env.HS_HOI_THEO_SO_TAY ? chu(a) : JSON.stringify(a.out.review?.needed && a.out.review.reasons);
  check(`${nhan}, 9031: chưa chốt, ${env.HS_HOI_THEO_SO_TAY ? 'câu hỏi gửi khách' : 'lý do cần người xem'} nêu cả 90.32 và 85.36`, a.out.status === 'NEED_FACTS' && /90\.32/.test(noi) && /85\.36/.test(noi), tom(a));
}
const b = await run(HANG, '854149');
check('8541: sổ tay loại trừ sang 85.36, cần người xem', dich(b).includes('8536') && b.out.review?.needed === true, tom(b));
const c = await run({ tenHang: 'máy đo độ nhám bề mặt để bàn' }, '903149', { HS_SO_TAY: 'full' }, 'máy đo độ nhám bề mặt');
check('CA NGƯỢC: tên hàng không khớp cụm loại trừ → không có câu loại trừ', dich(c) === '' && !/90\.32|85\.36/.test(chu(c)), tom(c));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
