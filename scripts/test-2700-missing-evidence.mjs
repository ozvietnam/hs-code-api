#!/usr/bin/env node
/**
 * H-1 & H-3 (#2700): Đọc `attributes.evidence` + lọc/làm sạch câu hỏi `missing[]`
 * sau công tắc `HS_DOC_EVIDENCE_VA_LOC_MISSING` (mặc định TẮT — L1).
 * AI giả tất định: không mạng, không tiêu token LLM thật.
 */
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
delete process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING;

const llmTier = require('../lib/llm-tier.js');
let script = [];
let calls = [];
llmTier.callLLMJson = async (system, user) => {
  calls.push({ round: system.startsWith('VÒNG 1') ? 1 : 2, system, user });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user, system) : next, provider: 'stub', model: 'stub' };
};
console.error = () => {};
console.warn = () => {};

const classifyMod = require('../lib/classify.js');
const hoiTheoSoTay = require('../lib/hoi-theo-so-tay.js');
const apiClassify = require('../api/classify.js');
const locMissing = require('../lib/loc-missing.js');

let passed = 0;
let failed = 0;
const assert = (name, ok, extra) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || extra === undefined ? '' : ` ${JSON.stringify(extra).slice(0, 300)}`}`);
  if (ok) passed += 1;
  else failed += 1;
};

// 1) Kiểm tra helper thuần trong lib/loc-missing.js
assert('H-3(1a) evidenceStrings hỗ trợ string / array / nested object và khử trùng',
  JSON.stringify(locMissing.evidenceStrings({ evidence: 'TPU 12000 sợi/kg' })) === '["TPU 12000 sợi/kg"]' &&
    JSON.stringify(locMissing.evidenceStrings({ evidence: [{ text: 'nhựa TPU' }, 'nhựa TPU', { value: 'cột hàng điện tử' }] })) === '["nhựa TPU","cột hàng điện tử"]');

assert('H-1(1b) daCoTruongKhai nhận đúng polymer TPU/PVC/PE và mục đích "dùng để..." (không nhận nhầm polymer chung/Pa/pet)',
  locMissing.daCoTruongKhai('polymerType', 'Dây thun TPU – T4024 (nhựa TPU)') === true &&
    locMissing.daCoTruongKhai('polymerType', 'màng nhựa pvc trong suốt') === true &&
    locMissing.daCoTruongKhai('application', 'dùng để cột sản phẩm trong sản xuất, điện tử') === true &&
    locMissing.daCoTruongKhai('polymerType', 'Hộp nhựa polymer chưa rõ thành phần') === false &&
    locMissing.daCoTruongKhai('polymerType', 'Áp suất 50 Pa cho thú cưng pet') === false &&
    locMissing.daCoTruongKhai('application', 'Hộp nhựa màu đen kích thước 10x10cm') === false);

assert('H-1(1d) laCauDongKhongLienQuan ẩn laBoPhan đơn lẻ ở 392690 và GIỮ laBoPhan ở các phân nhóm nhiều dòng bộ phận (840991, 853890, 871410)',
  (() => {
    const { loadSoTay } = require('../lib/so-tay-gates.js');
    return locMissing.laCauDongKhongLienQuan({ key: 'laBoPhan' }, '39269099', loadSoTay) === true &&
      locMissing.laCauDongKhongLienQuan({ key: 'laBoPhan' }, '84099190', loadSoTay) === false &&
      locMissing.laCauDongKhongLienQuan({ key: 'laBoPhan' }, '85389099', loadSoTay) === false &&
      locMissing.laCauDongKhongLienQuan({ key: 'laBoPhan' }, '87141090', loadSoTay) === false;
  })());

assert('H-1(1c) lamSachChuCauHoi bỏ ví dụ lạc ngành nguyên văn tu-vung@2 (dòng 4090/4033) ngoài chương máy/xe và giữ cho Ch.84',
  !/khóa cửa|đèn pha|rơ le/.test(locMissing.lamSachChuCauHoi('Hàng cụ thể là loại gì (tên gọi thông dụng, ví dụ "khóa cửa", "đèn pha", "rơ le")?', { fact: 'tenLoai', h4: '3926' })) &&
    !/lắp vào máy/.test(locMissing.lamSachChuCauHoi('Hàng dùng cho / lắp vào máy, xe hay hàng hóa nào (ghi rõ loại máy, loại xe)?', { fact: 'dungCho', h4: '3926' })) &&
    /lắp vào máy/.test(locMissing.lamSachChuCauHoi('Hàng dùng cho / lắp vào máy, xe hay hàng hóa nào (ghi rõ loại máy, loại xe)?', { fact: 'dungCho', h4: '8481' })));

// 2) Kiểm chứng đường H-3 (attributes.evidence) qua API + engine-loop + classify + hoiTheoSoTay
const callApiClassify = async (body) => {
  const res = {
    _s: 0,
    _j: null,
    _h: {},
    getHeader(k) { return this._h[String(k).toLowerCase()]; },
    setHeader(k, v) { this._h[String(k).toLowerCase()] = v; },
    status(c) { this._s = c; return this; },
    json(p) { this._j = p; return this; },
  };
  await apiClassify({ method: 'POST', url: '/api/classify', headers: {}, body }, res);
  return res;
};

const R1_THUN = {
  product: { nameVi: 'dây thun nhựa', nameEn: 'plastic elastic band', nameZh: '', purpose: '', mechanism: '', material: '', form: 'sản phẩm hoàn chỉnh', evidence: {} },
  hypotheses: [{ chapter: '39', heading4: '3926', subheading6: '392690', why: 'sản phẩm bằng plastic chưa chi tiết nơi khác', confidence: 72 }],
  verify: { searchVi: ['dây thun nhựa'], codes8: ['39269099'], micQuery: null, unknowns: [] },
};
const HOI_392690 = {
  decision: 'HOI',
  hs: '392690',
  confidence: 65,
  reason: 'Sản phẩm từ nhựa TPU dùng để cột sản phẩm, xét phân nhóm 3926.90',
  basis: [{ stream: 'SAN_PHAM', claim: 'chất liệu nhựa TPU cột sản phẩm', evidence: 'nhựa TPU, dùng để cột sản phẩm' }],
  conditions: [],
  alternatives: [{ hs: '39169090', reason: 'nhóm 39.16 nếu dạng monofilament > 1mm chưa gia công khác' }],
  questions: [
    { fact: 'polymerType', question: 'Loại nhựa của hàng là gì? (PE, PP, PVC…)', whereToFind: 'COA / spec' },
    { fact: 'dimensions', question: 'Kích thước mặt cắt ngang hoặc độ dày (mm) là bao nhiêu?', whereToFind: 'Spec kỹ thuật' },
  ],
};

// 2a) Cờ TẮT: attributes.evidence KHÔNG được đưa vào round1Input, groundingSourceOf, hoSoChu
delete process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING;
process.env.HS_HOI_THEO_SO_TAY = 'on';
script = [R1_THUN, HOI_392690];
calls = [];
const resOff = await callApiClassify({
  tenHang: 'Dây thun TPU – T4024',
  attributes: { evidence: '12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử' },
});
assert('H-3(2a) Cờ TẮT → prompt vòng 1 KHÔNG chứa attributes.evidence và groundingSourceOf bỏ qua evidence',
  resOff._s === 200 &&
    !/12000 sợi\/kg/.test(calls[0]?.user || '') &&
    !/12000 sợi\/kg/.test(classifyMod.groundingSourceOf({ tenHang: 'Dây thun', evidence: '12000 sợi/kg' })) &&
    !/12000 sợi\/kg/.test(hoiTheoSoTay.hoSoChu({}, { tenHang: 'Dây thun', evidence: '12000 sợi/kg' })));

// 2b) Cờ TẮT trên OZ-2026-0560 với attributes.evidence → tái hiện lỗi cũ (OFF == origin/main)
const OZ_FULL_BODY = {
  tenHang: 'Dây thun TPU – T4024',
  attributes: { evidence: '12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử' },
};
script = [R1_THUN, HOI_392690, HOI_392690, HOI_392690];
calls = [];
const ozBefore = await callApiClassify(OZ_FULL_BODY);
assert('H-3(2b) Trước sửa (cờ TẮT == origin/main): OZ-2026-0560 bỏ qua attributes.evidence, chưa verify basis và vẫn hỏi thừa dungCho / polymerType',
  ozBefore._s === 200 &&
    ozBefore._j?.status === 'NEED_FACTS' &&
    ozBefore._j?.results?.[0]?.basis?.[0]?.verified === false &&
    (ozBefore._j?.missingStructured || []).some((m) => m.key === 'polymerType') &&
    (ozBefore._j?.nextAction?.questions || []).some((q) => q.khoa === 'dungCho' || q.khoa === 'polymerType'),
  { hoiTheoSoTay: ozBefore._j?.hoiTheoSoTay, status: ozBefore._j?.status, basis: ozBefore._j?.results?.[0]?.basis, missingStructured: ozBefore._j?.missingStructured, questions: ozBefore._j?.nextAction?.questions });

// 2c) Cờ BẬT trên OZ-2026-0560 với attributes.evidence → đọc evidence + grounding + quét sạch câu lạc ngành / hỏi thừa!
process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING = 'on';
script = [R1_THUN, HOI_392690];
calls = [];
const ozAfterEvidence = await callApiClassify({
  tenHang: 'Dây thun TPU – T4024',
  attributes: { evidence: '12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử' },
});
const afterMissingText = (ozAfterEvidence._j?.missing || []).join(' | ');
const afterQs = (ozAfterEvidence._j?.nextAction?.questions || []).map((q) => q.questionVi).join(' | ');
const afterMsKeys = (ozAfterEvidence._j?.missingStructured || []).map((m) => m.key);
assert('H-3(2c) Cờ BẬT → round1Input, groundingSourceOf, verifyQuote, hoSoChu và results[].basis[].verified đọc đầy đủ attributes.evidence',
  ozAfterEvidence._s === 200 &&
    /12000 sợi\/kg, nhựa TPU/.test(calls[0]?.user || '') &&
    /nhựa TPU/.test(classifyMod.groundingSourceOf({ tenHang: 'Dây thun', evidence: 'nhựa TPU' })) &&
    classifyMod.verifyQuote('nhựa TPU, dùng để cột sản phẩm', classifyMod.groundingSourceOf({ tenHang: 'Dây thun TPU', evidence: 'nhựa TPU, dùng để cột sản phẩm' })) === 'ok' &&
    ozAfterEvidence._j?.results?.[0]?.basis?.[0]?.verified === true &&
    /nhựa TPU/.test(hoiTheoSoTay.hoSoChu({}, { tenHang: 'Dây thun', evidence: 'nhựa TPU' })),
  { r1PromptSnippet: (calls[0]?.user || '').slice(0, 200), basis: ozAfterEvidence._j?.results?.[0]?.basis });

assert('H-1(2d) Cờ BẬT (hoiTheoSoTay thực chạy) → OZ-2026-0560 có 0 "khóa cửa"/"đèn pha"/"rơ le", 0 "lắp vào máy", 0 laBoPhan, 0 polymerType/application hỏi thừa',
  ozAfterEvidence._s === 200 &&
    Boolean(ozAfterEvidence._j?.nextAction?.canCuCauHoi) &&
    ozAfterEvidence._j?.hoiTheoSoTay?.lyDo !== 'ma-8-so' &&
    !/khóa cửa|đèn pha|rơ le/.test(afterMissingText) &&
    !/khóa cửa|đèn pha|rơ le/.test(afterQs) &&
    !/lắp vào máy/.test(afterMissingText) &&
    !/PE,\s*PP,\s*PVC|Loại nhựa của hàng là gì/.test(afterMissingText) &&
    !/Công dụng và mục đích sử dụng cụ thể của hàng là gì|Hàng dùng để làm gì/.test(afterMissingText) &&
    !ozAfterEvidence._j?.nextAction?.questions?.some((q) => q.khoa === 'laBoPhan') &&
    !afterMsKeys.includes('polymerType') &&
    !afterMsKeys.includes('application'),
  { hoiTheoSoTay: ozAfterEvidence._j?.hoiTheoSoTay, missing: ozAfterEvidence._j?.missing, missingStructured: afterMsKeys });

// 3) Kiểm tra khi tắt HS_HOI_THEO_SO_TAY (nhánh fallback của engine-loop.js) với cờ BẬT
process.env.HS_HOI_THEO_SO_TAY = 'off';
script = [R1_THUN, HOI_392690];
calls = [];
const resLoopFallback = await callApiClassify({
  tenHang: 'Dây thun TPU – T4024',
  attributes: { evidence: '12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử' },
});
assert('H-1(3) Nhánh fallback (HS_HOI_THEO_SO_TAY=off) vẫn lọc câu polymerType và giữ câu kích thước có ích',
  resLoopFallback._s === 200 &&
    !(resLoopFallback._j?.missing || []).some((m) => /Loại nhựa của hàng là gì/.test(m)) &&
    (resLoopFallback._j?.missing || []).some((m) => /Kích thước mặt cắt ngang/.test(m)),
  resLoopFallback._j?.missing);

// 4) Ca đối chứng âm (thiếu thật sự polymer & công dụng) → VẪN giữ polymerType & application, nhưng sạch ví dụ lạc ngành
process.env.HS_HOI_THEO_SO_TAY = 'on';
script = [R1_THUN, { ...HOI_392690, basis: [{ stream: 'SAN_PHAM', claim: 'sản phẩm nhựa', evidence: 'Vỏ hộp bằng nhựa' }] }];
calls = [];
const resNeg = await callApiClassify({
  tenHang: 'Vỏ hộp bằng nhựa màu đen',
  specs: 'kích thước 10x10x5 cm',
});
assert('H-1(4) Ca đối chứng âm (chưa rõ loại nhựa & công dụng) → VẪN hỏi polymerType & làm sạch ví dụ lạc ngành',
  resNeg._s === 200 &&
    (resNeg._j?.missingStructured || []).some((m) => m.key === 'polymerType') &&
    !/khóa cửa|đèn pha|rơ le/.test((resNeg._j?.missing || []).join(' ')),
  { missing: resNeg._j?.missing, ms: (resNeg._j?.missingStructured || []).map((m) => m.key) });

// 5) H-6: facts[] đã có câu trả lời theo key (vd tenLoai) → không hỏi lại tenLoai
script = [R1_THUN, HOI_392690];
calls = [];
const resFacts = await callApiClassify({
  tenHang: 'Dây thun TPU – T4024',
  attributes: { evidence: '12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử' },
  facts: [{ key: 'tenLoai', labelVi: 'Tên loại', valueVi: 'Dây thun cột sản phẩm', evidence: 'Dây thun TPU' }],
});
assert('H-6(5) facts[] đã trả lời tenLoai → không phát lại câu tenLoai trong nextAction.questions (hoiTheoSoTay thực chạy)',
  resFacts._s === 200 &&
    resFacts._j?.hoiTheoSoTay?.lyDo !== 'ma-8-so' &&
    !(resFacts._j?.nextAction?.questions || []).some((q) => q.khoa === 'tenLoai'),
  { hoiTheoSoTay: resFacts._j?.hoiTheoSoTay, questions: resFacts._j?.nextAction?.questions });

// 6) Ca đối chứng Ch.84 (phụ tùng động cơ 8409.91): GIỮ nguyên dungCho ("lắp vào máy/xe") và laBoPhan ngay cả khi mô tả có "dùng để..."
const R1_8409 = {
  product: { nameVi: 'gioăng làm kín', nameEn: 'sealing gasket', purpose: 'làm kín buồng đốt', mechanism: '', material: 'kim loại', form: '', evidence: {} },
  hypotheses: [{ chapter: '84', heading4: '8409', subheading6: '840991', why: 'động cơ đốt trong 8407/8408', confidence: 72 }],
  verify: { searchVi: ['gioăng động cơ'], codes8: ['84099190'], micQuery: null, unknowns: [] },
};
const HOI_840991 = {
  decision: 'HOI',
  hs: '840991',
  confidence: 65,
  reason: 'xét phân nhóm 8409.91',
  basis: [{ stream: 'SAN_PHAM', claim: 'làm kín buồng đốt', evidence: 'dùng để làm kín buồng đốt' }],
  conditions: [],
  alternatives: [],
  questions: [],
};
script = [R1_8409, HOI_840991];
calls = [];
const resCh84 = await callApiClassify({
  tenHang: 'Gioăng làm kín',
  specs: 'dùng để làm kín buồng đốt',
});
const ch84Khoa = (resCh84._j?.nextAction?.questions || []).map((q) => q.khoa);
assert('H-1(6b) Đối chứng Ch.84 (840991): GIỮ cả dungCho (lắp vào máy/xe) và laBoPhan ngay cả khi đã có "dùng để..."',
  resCh84._s === 200 && ch84Khoa.includes('dungCho') && ch84Khoa.includes('laBoPhan'),
  { ch84Khoa, hoiTheoSoTay: resCh84._j?.hoiTheoSoTay });

// 7) Bảo toàn B3.5/B3.6/H0 trong lib/classify.js: single-pass "ổ cắm điện âm tường 16A 250V" (85365059 -> 85366999) giữ đúng missingStructured (poleCount) khi cờ TẮT
delete process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING;
delete process.env.HS_CLASSIFY_ENGINE;
const singleStub = (girOut) => (_usr, sys = '') => {
  if (sys.includes('DỮ KIỆN HÀNG HÓA')) return { tenHangVi: 'ổ cắm điện âm tường', banChat: 'ổ cắm điện 16A 250V' };
  if (sys.includes('mã HS 4 số')) return { headings: ['8536'] };
  return girOut;
};
script = [
  singleStub({ results: [{ hs: '85365059', confidence: 75, reason: 'thiết bị đóng cắt mạch', basis: [{ stream: 'SAN_PHAM', claim: '16A 250V', evidence: '16A 250V' }] }], missing: [] }),
  singleStub({ results: [{ hs: '85365059', confidence: 75, reason: 'thiết bị đóng cắt mạch', basis: [{ stream: 'SAN_PHAM', claim: '16A 250V', evidence: '16A 250V' }] }], missing: [] }),
  singleStub({ results: [{ hs: '85365059', confidence: 75, reason: 'thiết bị đóng cắt mạch', basis: [{ stream: 'SAN_PHAM', claim: '16A 250V', evidence: '16A 250V' }] }], missing: [] }),
];
const resSingleOff = await classifyMod.classify({ tenHang: 'ổ cắm điện âm tường 16A 250V' }, { engine: 'single', crossCheck: false });
assert('L1(7a) Single-pass cờ TẮT giữ topResolved (85365059 -> 85366999) và missingStructured (poleCount)',
  resSingleOff.results?.[0]?.hs === '85366999' &&
    (resSingleOff.missingStructured || []).some((m) => m.key === 'poleCount'),
  { topHs: resSingleOff.results?.[0]?.hs, missingStructured: (resSingleOff.missingStructured || []).map((m) => m.key) });

process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING = 'on';
const girOnPayload = { results: [{ hs: '85365059', confidence: 75, reason: 'ổ cắm điện 3 chấu', basis: [{ stream: 'SAN_PHAM', claim: '3 chấu', evidence: 'loại 3 cực' }] }], missing: [] };
script = [singleStub(girOnPayload), singleStub(girOnPayload), singleStub(girOnPayload)];
calls = [];
const resSingleOn = await classifyMod.classify(
  { tenHang: 'ổ cắm điện âm tường 16A 250V', attributes: { evidence: 'loại 3 cực' } },
  { engine: 'single', crossCheck: false },
);
const girPromptCall = calls.find((c) => /HỒ SƠ SẢN PHẨM/.test(c.user || ''))?.user || '';
assert('H-3(7b) Single-pass cờ BẬT đưa attributes.evidence vào buildContext & basis[].verified',
  /loại 3 cực/.test(girPromptCall) &&
    resSingleOn.results?.[0]?.hs === '85366999' &&
    resSingleOn.results?.[0]?.basis?.[0]?.verified === true,
  { callsCount: calls.length, girPromptSnippet: girPromptCall.slice(0, 220), basis: resSingleOn.results?.[0]?.basis });
delete process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING;
process.env.HS_CLASSIFY_ENGINE = 'loop';

// 8) Chống ReDoS: chuỗi lặp "((" hoặc khoảng trắng dài ≥ 25k ký tự chạy tuyến tính < 150 ms
{
  const t0 = performance.now();
  locMissing.lamSachChuCauHoi('('.repeat(25000) + 'khóa cửa', { fact: 'tenLoai', h4: '3926' });
  locMissing.lamSachChuCauHoi('Hàng dùng cho lắp vào máy '.repeat(2000), { fact: 'dungCho', h4: '3926' });
  locMissing.daCoTruongKhai('application', 'dùng để ' + ' '.repeat(25000) + 'cột hàng');
  locMissing.daCoTruongKhai('polymerType', 'poly' + ' '.repeat(25000));
  const dt = performance.now() - t0;
  assert(`H-1(8) chống ReDoS trên chuỗi 25k ký tự hoàn tất trong ${dt.toFixed(1)} ms (< 150 ms)`, dt < 150, { dt });
}

delete process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING;
delete process.env.HS_HOI_THEO_SO_TAY;
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
