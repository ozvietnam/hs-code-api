// #2517 trên động cơ hai vòng THẬT (lib/engine-loop.js, AI giả): thông số đối tượng của bên gọi (thongSoKhach) phải tới
// cổng chốt dòng 8 số ⇒ không hỏi lại khách "Công suất (định mức)…" khi khách đã gửi 15 kW. Không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_SO_TAY = 'full'; // như máy thật (Dockerfile)
process.env.HS_SO_TAY_DONG = 'on'; // nhánh #195 chốt/hỏi dòng 8 số theo điều kiện số sổ tay
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
delete process.env.HS_THONG_SO_VAO_HO_SO;
const llmTier = require('../lib/llm-tier');
let script = []; let calls = [];
llmTier.callLLMJson = async (system, user) => {
  calls.push({ round: system.startsWith('VÒNG 1') ? 1 : 2, user });
  const next = script.shift();
  return { json: typeof next === 'function' ? next(user) : next, provider: 'stub', model: 'stub' };
};
console.error = () => {}; console.warn = () => {};
const { classify } = require('../lib/classify');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); } };

const TEN = 'Động cơ điện 3 pha không đồng bộ rotor lồng sóc';
const R1 = { product: { nameVi: 'động cơ điện xoay chiều ba pha', purpose: 'truyền động', mechanism: 'điện', material: 'thép', evidence: {} }, hypotheses: [{ chapter: '85', heading4: '8501', subheading6: '850152', why: 'động cơ xoay chiều đa pha', confidence: 75 }], verify: { searchVi: ['động cơ điện ba pha'], notesChapters: ['85'], codes8: ['85015229'], micQuery: null, unknowns: [] } };
const R2 = { decision: 'HOI', hs: '850152', confidence: 60, reason: 'động cơ xoay chiều đa pha', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'động cơ 3 pha', evidence: 'Động cơ điện 3 pha' }], conditions: [], alternatives: [], questions: [] };
const run = async (attrs) => { script = [R1, R2, R2, R2]; calls = []; return classify(attrs, {}); };
const hoiCongSuat = (r) => (r.missing || []).some((q) => /công suất/i.test(q)) || (r.missingFacts || []).some((m) => /congSuat|công suất/i.test(JSON.stringify(m)));

const rMain = await run({ tenHang: TEN, congSuat: '15 kW', dienAp: '380V', tanSo: '50Hz' }); // như main: khoá rời, không có thongSoKhach
const rMoi = await run({ tenHang: TEN, congSuat: '15 kW', dienAp: '380V', tanSo: '50Hz', thongSoKhach: 'Công suất: 15 kW; Điện áp: 380V; Tần số: 50Hz' });
check('đối chứng (như main): khoá rời congSuat ⇒ máy hỏi lại công suất', hoiCongSuat(rMain), { missing: rMain.missing, chot: rMain.soTay?.chotDong });
check('#2517: có thongSoKhach ⇒ KHÔNG hỏi lại công suất', !hoiCongSuat(rMoi), { missing: rMoi.missing, chot: rMoi.soTay?.chotDong });
check('#2517 (L1): cờ TẮT ⇒ prompt vòng 1 không có thongSoKhach', calls.length && !calls[0].user.includes('Công suất: 15 kW'));


if (process.env.DEBUG2517) console.log(JSON.stringify({s:rMain.status,hs:rMain.results?.[0]?.hs,chot:rMain.soTay?.chotDong,nx:rMain.nextAction,mode:rMain.soTay?.mode, calls: calls.length}).slice(0,900));
// evidence (câu trả lời khách ERP gói trong thongSo.evidence) tới productText của cổng tất định và (cờ bật) prompt vòng 1.
{
  const EVI = 'Khách trả lời: công suất 15 kW';
  const rEv = await run({ tenHang: TEN, thongSoKhach: EVI });
  check('evidence: câu trả lời khách tới cổng chốt dòng ⇒ không hỏi lại công suất', !hoiCongSuat(rEv), rEv.missing);
}

// #2695 qua cửa /api/classify (động cơ hai vòng): vòng 1 rút tên còn "Động cơ điện một chiều 24V" — phản hồi giữ "2.2w".
process.env.HS_API_TOKEN = 'test-2517-loop';
process.env.HS_ACCESS_LOG = '0';
const handler = require('../api/classify.js');
const R1_DC = { ...R1, product: { ...R1.product, nameVi: 'Động cơ điện một chiều 24V' }, hypotheses: [{ chapter: '85', heading4: '8501', subheading6: '850110', why: 'x', confidence: 60 }] };
script = [R1_DC, { ...R2, hs: '850110' }, { ...R2, hs: '850110' }];
const goiDC = async () => {
  script = [R1_DC, { ...R2, hs: '850110' }, { ...R2, hs: '850110' }];
  const r = { _j: null, setHeader() {}, getHeader() {}, status() { return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-loop' }, body: { tenHang: 'phân loại hs code động cơ điện 1 chiều 24 v, 2.2w' } }, r);
  return r._j?.queryUnderstanding;
};
const qu0 = await goiDC(); // cờ TẮT
process.env.HS_THONG_SO_VAO_HO_SO = 'on';
const qu = await goiDC(); // cờ BẬT
delete process.env.HS_THONG_SO_VAO_HO_SO;
check('#2695 (L1): cờ TẮT ⇒ searchTextVi không nối thêm cụm (như main)', !/2\.2w/i.test(qu0?.searchTextVi || ''), qu0);
// L1: cờ BẬT ⇒ thông số khách (thongSo đối tượng qua cửa API) vào prompt vòng 1 của động cơ hai vòng
process.env.HS_THONG_SO_VAO_HO_SO = 'on';
script = [R1, R2, R2]; calls = [];
await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-loop' }, body: { tenHang: TEN, attributes: { congSuat: '15 kW', dienAp: '380V' } } }, { setHeader() {}, getHeader() {}, status() { return this; }, json() { return this; }, end() { return this; } });
check('#2517 (L1): cờ BẬT ⇒ prompt vòng 1 có thông số khách', calls.length && calls[0].user.includes('Công suất: 15 kW'), calls[0]?.user?.slice(0, 300));
delete process.env.HS_THONG_SO_VAO_HO_SO;
script = [R1, R2, R2]; calls = [];
await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-loop' }, body: { tenHang: TEN, attributes: { congSuat: '15 kW', dienAp: '380V' } } }, { setHeader() {}, getHeader() {}, status() { return this; }, json() { return this; }, end() { return this; } });
check('#2517 (L1): cờ TẮT ⇒ prompt vòng 1 qua cửa API không có thông số khách (như main)', calls.length && !calls[0].user.includes('15 kW'));
check('#2695: cờ BẬT ⇒ phản hồi /api/classify — searchTextVi giữ cụm "2.2w" khách đã ghi', /2\.2w/i.test(qu?.searchTextVi || ''), qu);
check('#2695: productFactsVi.tenHangVi (chữ của vòng 1) giữ nguyên', qu?.productFactsVi?.tenHangVi === 'Động cơ điện một chiều 24V', qu?.productFactsVi);

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
