// HS_CHOT_SOM_CO_KIEM — LỖI TRONG PHÉP KIỂM = CHƯA QUA KIỂM (fail closed, kiểm toán đường nối 06/12, P0).
// Trước: lib/chot-som-co-kiem.js nuốt lỗi của cả 4 phép kiểm (tiền lệ Oz / TB-TCHQ / made-in-china / sổ tay loại trừ) bằng
// `catch {}` ⇒ trả [] ⇒ động cơ coi như "không có tín hiệu trái nhóm" và DỪNG SỚM, bỏ vòng 2 — đúng ca phép kiểm sinh ra để chặn.
// Sau: phép kiểm lỗi ⇒ tín hiệu TIN_HIEU_LOI (cùng mã nhánh đồ thị trong engine-loop.js) ⇒ không dừng sớm, đi vòng 2.
// Luật L3: mỗi ca có CA NGƯỢC (bỏ lỗi đi → hành vi cũ giữ nguyên).
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of ['ZAI_WEB_FACTS', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'R1_MAX_TOKENS', 'GIR_MAX_TOKENS', 'HS_CHOT_SOM_CO_KIEM', 'HS_HOI_THEO_SO_TAY', 'HS_EMBED_POOL']) {
  delete process.env[k];
}
process.env.CLASSIFY_BUDGET_MS = '285000';

// Tiêm lỗi: bọc searchPrecedents / soTayGates TRƯỚC khi chot-som-co-kiem.js được nạp (module đó giữ tham chiếu lúc require).
// Chỉ ném khi lời gọi đến TỪ chot-som-co-kiem.js — gather() và cổng G8 của động cơ vẫn chạy thật.
const hong = { tb: false, soTay: false };
const tuPhepKiem = () => /chot-som-co-kiem\.js/.test(new Error().stack || '');
const ps = require('../lib/precedent-search.js');
const goc1 = ps.searchPrecedents;
ps.searchPrecedents = (...a) => { if (hong.tb && tuPhepKiem()) throw new Error('kho tiền lệ hỏng (giả)'); return goc1(...a); };
const st = require('../lib/so-tay-gates.js');
const goc2 = st.soTayGates;
st.soTayGates = (...a) => { if (hong.soTay && tuPhepKiem()) throw new Error('sổ tay hỏng (giả)'); return goc2(...a); };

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
const cs = require('../lib/chot-som-co-kiem.js');

let pass = 0;
let fail = 0;
const check = (n, c, x = '') => {
  if (c) { pass += 1; console.log(`PASS ${n}`); }
  else { fail += 1; console.log(`FAIL ${n} ${String(x).slice(0, 700)}`); }
};
const G = (o = {}) => ({ headings: ['4016'], ozPrecedents: [], mic: null, tradeHints: null, ...o });
const coLoi = (ds, kiem) => ds.some((t) => t.ma === 'TIN_HIEU_LOI' && t.kiem === kiem && t.nhom === null && /lỗi/.test(t.chiTiet));

// ───────── 1. Hàm thuần: từng phép kiểm lỗi ⇒ có tín hiệu TIN_HIEU_LOI (không rỗng) ─────────
check('hằng TIN_HIEU_LOI được xuất (một nguồn tên mã)', cs.TIN_HIEU_LOI === 'TIN_HIEU_LOI');

// (1) tiền lệ Oz: ozPrecedents hỏng (không lặp được)
const l1 = cs.tinHieuTraiNhom({ hs: '401699', gathered: G({ ozPrecedents: { hong: true } }) });
check('(1) tiền lệ Oz lỗi ⇒ TIN_HIEU_LOI kiem=tien-le-oz, mảng KHÔNG rỗng', coLoi(l1, 'tien-le-oz'), JSON.stringify(l1));
check('(1) CA NGƯỢC: ozPrecedents rỗng hợp lệ ⇒ rỗng như cũ', cs.tinHieuTraiNhom({ hs: '401699', gathered: G() }).length === 0);

// (2) TB-TCHQ: kho tiền lệ ném lỗi
const HANG = { hs: '401699', gathered: G(), raw: { tenHang: 'vật phẩm thử nghiệm zzq-17' }, r1: { product: {} } };
hong.tb = true;
const l2 = cs.tinHieuTraiNhom(HANG);
hong.tb = false;
check('(2) TB-TCHQ lỗi ⇒ TIN_HIEU_LOI kiem=tb-tchq', coLoi(l2, 'tb-tchq'), JSON.stringify(l2));
check('(2) CA NGƯỢC: kho tiền lệ chạy được ⇒ rỗng', cs.tinHieuTraiNhom(HANG).length === 0);

// (3) made-in-china: dữ liệu shop hỏng (getter ném lỗi)
const gMic = G();
Object.defineProperty(gMic, 'mic', { get() { throw new Error('mic hỏng (giả)'); } });
const l3 = cs.tinHieuTraiNhom({ hs: '401699', gathered: gMic });
check('(3) made-in-china lỗi ⇒ TIN_HIEU_LOI kiem=made-in-china', coLoi(l3, 'made-in-china'), JSON.stringify(l3));

// (4) sổ tay loại trừ: soTayGates ném lỗi (chỉ khi HS_SO_TAY ≠ off)
process.env.HS_SO_TAY = 'full';
const ST = { hs: '401699', gathered: G(), productText: 'x', productName: 'x' };
hong.soTay = true;
const l4 = cs.tinHieuTraiNhom(ST);
hong.soTay = false;
check('(4) sổ tay lỗi ⇒ TIN_HIEU_LOI kiem=so-tay-loai-tru', coLoi(l4, 'so-tay-loai-tru'), JSON.stringify(l4));
check('(4) CA NGƯỢC: sổ tay chạy được, không khớp cụm ⇒ rỗng', cs.tinHieuTraiNhom(ST).length === 0);
delete process.env.HS_SO_TAY;

// Tín hiệu lỗi không trỏ nhóm nào ⇒ không nạp nhóm "null" vào hồ sơ
check('nhomCanNap bỏ qua tín hiệu lỗi (nhom null), vẫn giữ nhóm thật', JSON.stringify(cs.nhomCanNap([...l1, { ma: 'tien-le-oz', nhom: '3926' }], ['4016'])) === '["3926"]');

// ───────── 2. Qua động cơ thật (LLM giả): nhánh chốt sớm theo bảng xung đột (CF-cooling-tower-fan-blade → 84149029) ─────────
const HANG_QUAT = { tenHang: 'Cánh quạt tháp giải nhiệt nhập riêng rẽ' };
const R1_QUAT = {
  product: { nameVi: 'Cánh quạt tháp giải nhiệt', nameEn: 'Cooling tower fan blade', purpose: 'lắp cho tháp giải nhiệt', mechanism: 'cơ khí', material: 'nhôm', form: 'bộ phận rời', evidence: {} },
  hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841490', why: 'bộ phận quạt', confidence: 85 }],
  verify: { searchVi: ['cánh quạt tháp giải nhiệt'], codes8: ['84149029'], unknowns: ['đường kính cánh'] },
};
const R2_QUAT = {
  decision: 'CHOT', hs: '84149029', confidence: 88, reason: 'vòng 2 giả',
  basis: [{ stream: 'SAN_PHAM', claim: 'cánh quạt', evidence: 'Cánh quạt tháp giải nhiệt' }], conditions: [], alternatives: [], questions: [],
};
async function run(env, loi) {
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  Object.assign(hong, loi);
  script = [R1_QUAT, R2_QUAT, R2_QUAT];
  llmCalls = [];
  let out;
  try { out = await classifyLoop(HANG_QUAT, {}); }
  finally { for (const k of Object.keys(env)) delete process.env[k]; hong.tb = false; hong.soTay = false; }
  return { out, gir: llmCalls.filter((c) => !c.r1).length, gates: out.engine?.gates || [] };
}
const tom = (r) => JSON.stringify({ status: r.out.status, hs: r.out.results?.[0]?.hs, gir: r.gir, gates: r.gates });
const BAT = { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' };

const sach = await run(BAT, {});
check('ĐỘNG CƠ, CA NGƯỢC: không lỗi ⇒ chốt sớm như cũ (earlyExitConflict:true, 0 lượt vòng 2)', sach.gir === 0 && sach.gates.some((g) => g.earlyExitConflict === true), tom(sach));

const loiTb = await run(BAT, { tb: true });
const gLoi = loiTb.gates.find((g) => Array.isArray(g.chanChotSom));
check('ĐỘNG CƠ: phép kiểm TB-TCHQ lỗi ⇒ KHÔNG chốt sớm, có lượt vòng 2', loiTb.gir >= 1 && !loiTb.gates.some((g) => g.earlyExitConflict === true), tom(loiTb));
check('ĐỘNG CƠ: engine.gates ghi chanChotSom ["TIN_HIEU_LOI"] + chi tiết lỗi (có dấu vết, không im lặng)', Boolean(gLoi) && gLoi.earlyExitConflict === false && gLoi.chanChotSom.includes('TIN_HIEU_LOI') && (gLoi.chiTiet || []).some((c) => /tb-tchq lỗi/.test(c)) && !(gLoi.napNhom || []).includes(null), JSON.stringify(gLoi));

const loiSt = await run(BAT, { soTay: true });
check('ĐỘNG CƠ: phép kiểm sổ tay lỗi ⇒ KHÔNG chốt sớm, có lượt vòng 2', loiSt.gir >= 1 && !loiSt.gates.some((g) => g.earlyExitConflict === true) && loiSt.gates.some((g) => (g.chanChotSom || []).includes('TIN_HIEU_LOI')), tom(loiSt));

const tat = await run({ HS_SO_TAY: 'full' }, { tb: true, soTay: true });
check('ĐỘNG CƠ, CA NGƯỢC: công tắc TẮT ⇒ phép kiểm không chạy, chốt sớm như cũ dù "kho hỏng"', tat.gir === 0 && tat.gates.some((g) => g.earlyExitConflict === true), tom(tat));

console.log(`\n${fail ? `${fail} failed | ` : ''}${pass} passed`);
if (fail) process.exit(1);
console.log('=== ALL TESTS PASSED ===');
