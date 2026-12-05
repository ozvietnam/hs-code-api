// ERP qua Cổng OZ: H-7 engineVersion/onDinh (#2700) + cờ HS_FACTS_KHACH (#2701 mục 3). Tất định, LLM giả.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import { chayBo } from './do-bam-facts-khach.mjs';
const require = createRequire(import.meta.url);
const { engineVersion, ganPhienBan } = require('../lib/phien-ban-dong-co.js');
const FK = require('../lib/facts-khach.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); } };

// ── H-7: engineVersion ──
const ev = engineVersion('85013170');
check('engineVersion đúng khuôn dc:…;dl:…;st:<12 hex>;rg:<12 hex>', /^dc:[0-9a-z-]+;dl:[^;]+;st:[0-9a-f]{12};rg:[0-9a-f]{12}$/.test(ev), ev);
check('engineVersion tất định (gọi lại ra y hệt)', engineVersion('85013170') === ev);
check('engineVersion đổi theo nhóm sổ tay (8501 ≠ 3926)', engineVersion('39269099').split(';')[2] !== ev.split(';')[2]);
check('engineVersion không mã ⇒ st:- rg:-', /;st:-;rg:-$/.test(engineVersion(null)), engineVersion(null));

// ── H-7: onDinh — chỉ true khi có căn cứ tất định ──
const p0 = { status: 'REVIEW', results: [{ hs: '85013170' }] };
const g0 = ganPhienBan(p0);
check('lượt động cơ thường ⇒ onDinh null, căn cứ chua-do', g0.onDinh === null && g0.onDinhCanCu === 'chua-do' && g0.engineVersion === ev, g0);
check('ganPhienBan chỉ THÊM trường (giữ nguyên trường cũ)', g0.status === 'REVIEW' && g0.results === p0.results && !('onDinh' in p0));
const g1 = ganPhienBan({ ...p0, cached: true });
check('trúng đệm ⇒ onDinh true, căn cứ cache', g1.onDinh === true && g1.onDinhCanCu === 'cache');
const g2 = ganPhienBan({ ...p0, khoDapAn: true });
check('trúng kho đáp án ⇒ onDinh true, căn cứ kho-dap-an', g2.onDinh === true && g2.onDinhCanCu === 'kho-dap-an');
const loi = { error: 'Classify failed' };
check('phản hồi lỗi / không có results[] giữ nguyên', ganPhienBan(loi) === loi && !('engineVersion' in loi));

// ── H-7: nối vào api/classify.js — mọi phản hồi 200 có results[] đều mang trường mới ──
{
  process.env.HS_CLASSIFY_ENGINE = 'loop';
  process.env.MIC_OFF = '1';
  const llmTier = require('../lib/llm-tier');
  const steps = [
    { product: { nameVi: 'đồ chơi súng ngón tay', nameEn: 'finger gun toy', purpose: 'đồ chơi', mechanism: 'cơ-tay', material: 'nhựa PLA' }, hypotheses: [{ chapter: '95', heading4: '9503', subheading6: '950300', why: 'đồ chơi khác', confidence: 85 }], verify: { searchVi: ['đồ chơi nhựa'], codes8: ['95030099'], micQuery: null, unknowns: [] } },
    { decision: 'CHOT', hs: '95030099', confidence: 82, reason: 'đồ chơi khác', basis: [{ stream: 'SAN_PHAM', claim: 'bằng nhựa', evidence: 'nhựa PLA' }], conditions: [], alternatives: [], questions: [] },
  ];
  const goc = llmTier.callLLMJson;
  llmTier.callLLMJson = async () => ({ json: steps.shift(), provider: 'stub', model: 'stub' });
  const handler = require('../api/classify.js');
  const res = {
    _s: 0, _j: null, _h: {},
    getHeader(k) { return this._h[k.toLowerCase()]; }, setHeader(k, v) { this._h[k.toLowerCase()] = v; },
    status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; },
  };
  await handler({ method: 'POST', url: '/api/classify', query: {}, headers: {}, body: { tenHang: 'Đồ chơi súng ngón tay in 3D bằng nhựa', specs: 'Chất liệu: nhựa PLA' } }, res);
  const j = res._j || {};
  llmTier.callLLMJson = goc; // trả bộ giả của do-bam-facts-khach cho phần sau
  check('/api/classify (công khai): 200 + engineVersion + onDinh null', res._s === 200 && typeof j.engineVersion === 'string' && j.engineVersion.startsWith('dc:') && j.onDinh === null && j.onDinhCanCu === 'chua-do', [res._s, j.engineVersion, j.onDinh, j.error]);
}

// ── HS_FACTS_KHACH: thư viện ──
const RAW = { facts: [
  { key: 'loaiNhua', labelVi: 'Loại nhựa', valueVi: 'TPU', evidence: 'x'.repeat(500) },
  { key: 'congSuat', labelVi: 'Công suất', valueVi: '2,2 W' },
  { key: 'rong', labelVi: '', valueVi: '' },
] };
delete process.env.HS_FACTS_KHACH;
check('cờ mặc định TẮT', FK.batFactsKhach() === false);
process.env.HS_FACTS_KHACH = 'on';
check('cờ on ⇒ bật', FK.batFactsKhach() === true);
process.env.HS_FACTS_KHACH = 'shadow';
check('giá trị lạ ⇒ tắt', FK.batFactsKhach() === false);
delete process.env.HS_FACTS_KHACH;
const khoi = FK.khoiVong1(RAW, { nhan: 'NHAN', goc: 'gốc' });
check('khối vòng 1: bỏ mục không giá trị, bằng chứng cắt 300 ký tự', khoi.split('\n').length === 3 && khoi.includes(`[gốc: ${'x'.repeat(300)}…]`), khoi.slice(0, 120));
const out = { missing: ['Loại nhựa của hàng là gì? (PE, PP, PVC…)', 'Kích thước mặt cắt ngang?'], missingFacts: [{ key: 'congSuat', questionVi: 'Công suất?' }, { key: 'dienAp', questionVi: 'Điện áp?' }], nextAction: { type: 'ASK_USER', questions: [{ attribute: null, questionVi: 'Công suất của hàng là gì?' }, { attribute: null, questionVi: 'Số pha?' }] }, status: 'NEED_FACTS', results: [{ hs: '392690' }] };
const loc = FK.locCauHoi(out, RAW);
check('lọc missing theo nhãn dữ kiện khách', JSON.stringify(loc.missing) === JSON.stringify(['Kích thước mặt cắt ngang?']), loc.missing);
check('lọc missingFacts theo khoá', loc.missingFacts.length === 1 && loc.missingFacts[0].key === 'dienAp', loc.missingFacts);
check('lọc nextAction.questions', loc.nextAction.questions.length === 1 && loc.nextAction.questions[0].questionVi === 'Số pha?', loc.nextAction.questions);
check('trả factsKhachDaDung, không đổi mã/trạng thái', JSON.stringify(loc.factsKhachDaDung) === '["loaiNhua","congSuat"]' && loc.status === 'NEED_FACTS' && loc.results === out.results, loc.factsKhachDaDung);
check('không có facts ⇒ trả nguyên đối tượng', FK.locCauHoi(out, {}) === out);
check('nhãn ngắn (< 4 ký tự) không dùng để khớp', !FK.trungCau('Điện áp?', FK.daTraLoi({ facts: [{ labelVi: 'Áp', valueVi: '1' }] })));
// Soát #2708: khoá chuẩn hoá thành rỗng không được khớp nhầm; không làm rỗng danh sách câu hỏi khi NEED_FACTS
check('khoá chỉ gồm ký tự đặc biệt/chữ Hán không vào tập khoá', FK.daTraLoi({ facts: [{ key: '功率', valueVi: '20W' }] }).khoa.size === 0);
check('khoá rỗng sau chuẩn hoá không khớp câu có khoá rỗng khác', !FK.trungCau({ key: '电压', questionVi: 'Điện áp định mức?' }, FK.daTraLoi({ facts: [{ key: '功率', valueVi: '20W' }] })));
const hetCau = FK.locCauHoi({ status: 'NEED_FACTS', missing: ['Loại nhựa?'], nextAction: { questions: [{ key: 'loaiNhua', questionVi: 'Loại nhựa?' }] } }, { facts: [{ key: 'loaiNhua', labelVi: 'Loại nhựa', valueVi: 'TPU' }] });
check('mọi câu đều đã trả lời ⇒ nextAction.questions giữ câu + daTraLoi (không rỗng); missing (chuỗi) vẫn lọc', hetCau.status === 'NEED_FACTS' && hetCau.nextAction.questions.length === 1 && hetCau.nextAction.questions[0].daTraLoi === true && hetCau.missing.length === 0, hetCau);
check('danh sách vốn rỗng vẫn rỗng (không bịa câu)', FK.locCauHoi({ missing: [], nextAction: { questions: [] } }, RAW).nextAction.questions.length === 0);

// ── HS_FACTS_KHACH: đường động cơ thật (LLM giả) ──
delete process.env.HS_FACTS_KHACH;
const tat = await chayBo();
process.env.HS_FACTS_KHACH = 'on';
const bat = await chayBo();
delete process.env.HS_FACTS_KHACH;
const tpuTat = tat[0]; const tpuBat = bat[0];
check('cờ TẮT: prompt vòng 1 giữ nhãn cũ "Dữ kiện đã có bằng chứng (phiếu hồ sơ)"', /Dữ kiện đã có bằng chứng \(phiếu hồ sơ\):/.test(tpuTat.prompts[0]) && !/Dữ kiện khách đã xác nhận/.test(tpuTat.prompts[0]));
check('cờ TẮT: bằng chứng vẫn cắt 80 ký tự như main', !/Material: TPU 100%/.test(tpuTat.prompts[0]) && /gốc: Chất liệu: nhựa TPU[^\]]*…\]/.test(tpuTat.prompts[0]), tpuTat.prompts[0].slice(0, 600));
check('cờ BẬT: prompt vòng 1 có khối "Dữ kiện khách đã xác nhận" + bằng chứng đầy đủ', /Dữ kiện khách đã xác nhận/.test(tpuBat.prompts[0]) && /Material: TPU 100%\]/.test(tpuBat.prompts[0]), tpuBat.prompts[0].slice(0, 400));
check('cờ BẬT: không còn hỏi "Loại nhựa" (khách đã trả lời TPU)', !(tpuBat.out.missing || []).some((m) => /loại nhựa/i.test(m)) && (tpuTat.out.missing || []).some((m) => /loại nhựa/i.test(m)), [tpuTat.out.missing, tpuBat.out.missing]);
check('cờ BẬT: mã/trạng thái không đổi so với cờ tắt (chỉ bớt câu hỏi)', tat.every((t, i) => t.out.status === bat[i].out.status && t.out.results?.[0]?.hs === bat[i].out.results?.[0]?.hs), tat.map((t, i) => [t.out.status, bat[i].out.status]));
check('cờ BẬT: ca không có facts ⇒ prompt y như cờ tắt', tat[3].prompts.join('\n') === bat[3].prompts.join('\n'));

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
