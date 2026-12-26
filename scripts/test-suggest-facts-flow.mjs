#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Luồng hỏi–đáp cho agent/mô hình yếu:
 *   /api/suggest trả status=NEED_FACTS + nextAction.questions (có optionsVi)
 *   → người dùng trả lời tự nhiên ("có", "1", "chở người")
 *   → gọi lại với facts → hệ thống hiểu, không hỏi lại câu cũ.
 * Trước đây "có" bị bỏ im lặng và cache bỏ qua facts → vòng hỏi vô hạn.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'test-token';

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d).slice(0, 400))); };

// ── Unit: quy đổi câu trả lời ──
const { coerceEnumFact, loadTable } = require('../lib/decision-tables');
const yn = { domain: ['yes', 'no'], _detect: {} };
check('"có" → yes', coerceEnumFact(yn, 'có') === 'yes');
check('"Không phải" → no', coerceEnumFact(yn, 'Không phải') === 'no');
check('"ko" → no', coerceEnumFact(yn, 'ko') === 'no');
const t8428 = loadTable('8428');
const fam = t8428.inputs.find((i) => i.attribute === 'equipmentFamily');
check('số thứ tự "1" → giá trị đầu', coerceEnumFact(fam, '1') === fam.domain[0]);
check('mã đúng, khác hoa thường', coerceEnumFact(fam, 'LIFTSKIP') === 'liftSkip');
check('cụm tiếng Việt "thang cuốn" → escalatorWalkway', coerceEnumFact(fam, 'thang cuốn') === 'escalatorWalkway');
check('rác → null', coerceEnumFact(fam, 'zzz') === null);

// ── Unit: status ──
const { buildSuggestStatus } = require('../lib/suggest-status');
check('không gợi ý → NO_CANDIDATES', buildSuggestStatus({ description: 'x', suggestions: [] }).status === 'NO_CANDIDATES');
check('degraded → NEEDS_EXPERT', buildSuggestStatus({ description: 'x', suggestions: [{ hsCode: '1' }], engine: 'deterministic' }).status === 'NEEDS_EXPERT');
check('bình thường → REVIEW, không tự chốt', buildSuggestStatus({ description: 'x', suggestions: [{ hsCode: '1' }] }).nextAction.type === 'USER_CONFIRM');
const nf = buildSuggestStatus({ description: 'x', suggestions: [{ hsCode: '1' }], missingFacts: [{ attribute: 'a', questionVi: 'q?' }] });
check('thiếu dữ kiện → NEED_FACTS + ASK_USER + CALL lại', nf.status === 'NEED_FACTS' && nf.nextAction.type === 'ASK_USER' && nf.nextAction.then.body.facts.a !== undefined);

// ── Handler: vòng hỏi–đáp thật trên bảng 8428 ──
const llmTier = require('../lib/llm-tier');
let aiGia = async (system, user) => {
  if (!/suggestions/.test(system)) return { json: { headings: ['8428'] }, model: 'mock' };
  const cands = JSON.parse(user).candidates.map((c) => c.hsCode);
  const pick = cands.find((c) => c.startsWith('8428')) || cands[0];
  return { json: { suggestions: [{ hsCode: pick, confidence: 70, reasoning: 'thang máy' }] }, model: 'mock' };
};
llmTier.callLLMJson = (...a) => aiGia(...a); // đường gợi ý giữ hàm từ lúc nạp nên đổi lời đáp qua biến
const handler = require('../api/suggest.js');
function mockRes() {
  return { _s: 0, _j: null, setHeader() {}, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
}
async function call(body) {
  const res = mockRes();
  await handler({ method: 'POST', url: '/api/suggest', query: {}, headers: { authorization: 'Bearer test-token' }, body }, res);
  return res._j;
}

const desc = 'thang máy lắp trong tòa nhà, động cơ điện';
const r1 = await call({ description: desc });
const d1 = (r1.decisions || []).find((d) => d.heading === '8428');
check('lượt 1: có bảng 8428', Boolean(d1), { top: r1.suggestions?.map((s) => s.hsCode), decisions: r1.decisions });
check('lượt 1: status NEED_FACTS', r1.status === 'NEED_FACTS', r1.status);
const q = r1.nextAction?.questions?.find((x) => x.attribute === 'liftKind');
check('lượt 1: hỏi liftKind kèm optionsVi', Boolean(q?.optionsVi?.length), r1.nextAction);

const r2 = await call({ description: desc, facts: { liftKind: 'chở người' } });
const d2 = (r2.decisions || []).find((d) => d.heading === '8428');
check('lượt 2: không dùng cache của lượt 1', r2.cached !== true);
check('lượt 2: hiểu "chở người" → passenger', d2?.factsUsed?.liftKind === 'passenger', d2);
check('lượt 2: không hỏi lại liftKind', !(r2.nextAction?.questions || []).some((x) => x.attribute === 'liftKind'), r2.nextAction);

const r3 = await call({ description: desc, facts: { liftKind: 'tàu vũ trụ' } });
check('câu trả lời vô nghĩa → rejectedFacts + hỏi lại có lựa chọn', (r3.rejectedFacts || []).some((x) => x.attribute === 'liftKind') && r3.status === 'NEED_FACTS', { rf: r3.rejectedFacts, st: r3.status });

// ── Trích dẫn quy tắc phân loại tới tay khách (#3229): chỉ theo bảng đã duyệt; lời AI khai không ra phản hồi, đường lô và lúc AI lỗi để trống ──
const aiCu = aiGia;
const gir = (j) => (j?.girRulesApplied || []).map((g) => `${g.rule}:${g.basis}`).join(' ');
aiGia = async (system, user) => {
  if (!/suggestions/.test(system)) return { json: { headings: ['8536'] }, model: 'mock' };
  const cands = JSON.parse(user).candidates.map((c) => c.hsCode);
  return { json: { suggestions: [{ hsCode: cands.find((c) => c.startsWith('8536')) || cands[0], confidence: 70, reasoning: 'đầu nối', gir: 'GIR 1, GIR 6' }] }, model: 'mock' };
};
const aiGir = aiGia;
const COT = 'Đầu cốt thanh cái đồng';
const g1 = await call({ description: COT });
const theoBang = (g1.girRulesApplied || []).find((g) => g.basis === 'RULE_TABLE');
check('GIR đơn: bảng 85.36 đã duyệt chốt mã → Quy tắc 6 RULE_TABLE kèm ruleId của bảng; Quy tắc 1 AI khai thêm không ra khách',
  gir(g1) === 'GIR 6:RULE_TABLE' && Boolean(theoBang?.evidence?.ruleId) && theoBang?.evidence?.decidedHs === g1.suggestions?.[0]?.hsCode, g1.girRulesApplied);
aiGia = async (system) => ({ json: /suggestions/.test(system) ? { suggestions: [{ hsCode: '85366999', confidence: 70, reasoning: 'ổ cắm từ 16 A' }] } : { headings: ['8536'] }, model: 'mock' });
const g1b = await call({ description: 'Ổ cắm điện công nghiệp' });
check('bảng giả định dưới 16 A không đè mã từ 16 A mà AI chọn, căn cứ của bảng cũng không kèm theo mã ấy', g1b.suggestions?.[0]?.hsCode === '85366999' && g1b.status !== 'RESOLVED_BY_TABLE' && gir(g1b) === '', [g1b.status, g1b.suggestions?.slice(0, 2), g1b.girRulesApplied]);
aiGia = aiGir;
const g2 = await call({ items: [{ id: 'a', description: COT }] });
const lo = g2.results?.[0];
check('GIR lô: AI khai hai quy tắc → mảng rỗng, vẫn đủ trường', lo?.engine === 'llm' && Array.isArray(lo.girRulesApplied) && lo.girRulesApplied.length === 0 && typeof lo.girDisclaimer === 'string', lo?.girRulesApplied);
check('GIR đơn và lô: suggestions[] không mang chữ thô AI khai', [...g1.suggestions, ...lo.suggestions].every((s) => s.hsCode && !('gir' in s)), [g1.suggestions[0], lo.suggestions[0]]);
aiGia = async () => { throw new Error('timeout'); };
for (const description of ['phụ tùng ô tô', 'Bu lông thép M8x30']) {
  const g3 = await call({ description });
  const g4 = await call({ items: [{ id: 'a', description }] });
  check(`GIR lúc AI lỗi "${description}": có mã gợi ý theo tìm kiếm nhưng không gắn quy tắc nào (từng gắn 3(c) "tất định")`,
    g3.degraded === true && g3.suggestions.length >= 2 && gir(g3) === '' && g4.results[0].suggestions.length >= 2 && gir(g4.results[0]) === '', [g3.girRulesApplied, g4.results[0].girRulesApplied]);
}
aiGia = aiCu;

// ── Sổ tay (chế độ CỐ VẤN): đính vào /api/suggest, không đổi mã/trạng thái ──
check('suggest: phản hồi có khối soTay đúng nhóm của mã top, chế độ CỐ VẤN', r1.soTay?.cheDo === 'CO_VAN' && r1.soTay.nhom === String(r1.suggestions?.[0]?.hsCode || '').slice(0, 4), r1.soTay);
process.env.HS_SOTAY_RUNTIME = 'false';
const r4 = await call({ description: 'thang cuốn lắp trong trung tâm thương mại, động cơ điện' });
delete process.env.HS_SOTAY_RUNTIME;
check('suggest: tắt khẩn cấp HS_SOTAY_RUNTIME=false → không có soTay, phản hồi vẫn bình thường', r4.soTay === undefined && Array.isArray(r4.suggestions) && Boolean(r4.status), { has: r4.soTay, st: r4.status });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
