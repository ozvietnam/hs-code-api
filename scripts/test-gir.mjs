#!/usr/bin/env node
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  determineGir,
  normalizeRuleKey,
  detectNumericalTieBreak,
  detectSubheadingNarrowing,
  GIR_RULES,
  BASIS,
} = require('../lib/gir.js');

let passed = 0;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    console.log('PASS', name);
    passed += 1;
  } else {
    console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail));
    failed += 1;
  }
}

const rulesOf = (r) => r.determinations.map((d) => d.rule);
const find = (r, rule) => r.determinations.find((d) => d.rule === rule);

// --- Bất biến nền: không trích dẫn nào được thiếu căn cứ ----------------------

const ALL_CASES = [
  { candidates: [{ hsCode: '84137090', confidence: 80 }, { hsCode: '84138190', confidence: 60 }], pickedHs: '84137090' },
  { candidates: [{ hsCode: '52081100', confidence: 70 }], pickedHs: '52081100', llmGir: 'GIR 2(b)' },
  { candidates: [{ hsCode: '84672100', confidence: 75 }], pickedHs: '84672100', headingNote: { nhom: 'Nhóm này không bao gồm máy khoan để bàn.' } },
];

for (const [i, c] of ALL_CASES.entries()) {
  const r = determineGir(c);
  const bad = r.determinations.filter((d) => !d.basis || !d.reasonVi || !d.rule);
  assert(`case ${i}: mọi trích dẫn đều có rule + basis + lý do`, bad.length === 0, bad);
  const unknownBasis = r.determinations.filter((d) => !Object.values(BASIS).includes(d.basis));
  assert(`case ${i}: basis nằm trong tập hợp lệ`, unknownBasis.length === 0, unknownBasis);
  assert(`case ${i}: luôn kèm disclaimer`, typeof r.disclaimer === 'string' && r.disclaimer.length > 50);
}

// --- Chữ trong mô tả hàng không phải căn cứ của quy tắc nào (#3229) -----------
// Từng trả khách: bu lông "mới 100 phần trăm" → 2(b), "Túi đựng điện thoại" → 5, "hỗn hợp dùng" → 5, "Tên gọi" → 3(b), thép "bán
// thành phẩm" (72.07 nêu đích danh) → 2(a); có tiền lệ → 4.
for (const description of [
  'Bu lông thép M8x30, hàng mới 100\u0025', 'Áo thun nam 100\u0025 cotton', 'Vải hỗn hợp 60\u0025 cotton 40\u0025 polyester',
  'Túi đựng điện thoại xách tay', 'Gia vị hỗn hợp dùng chế biến thực phẩm', 'Thép không hợp kim, dạng bán thành phẩm',
  'Máy tăm nước, vòi xịt tháo rời', 'Tên gọi theo cấu tạo, công dụng: vải dệt thoi', 'Xe tải bộ linh kiện CKD',
]) {
  const r = determineGir({ description, isSet: true, precedentDrove: true, candidates: [{ hsCode: '84137090', confidence: 80 }], pickedHs: '84137090' });
  assert(`không suy quy tắc nào từ chữ: "${description.slice(0, 40)}"`, r.determinations.length === 0, rulesOf(r));
}
// CA NGƯỢC: cùng quy tắc đó vẫn được trích khi có căn cứ — bảng quyết định đã duyệt nêu, hoặc AI khai và ghi rõ là AI khai.
for (const [khoa, ten] of [['2a', 'GIR 2(a)'], ['2b', 'GIR 2(b)'], ['3b', 'GIR 3(b)'], ['4', 'GIR 4'], ['5', 'GIR 5']]) {
  const bang = determineGir({ pickedHs: '84137090', resolver: { status: 'RESOLVED', gir: khoa, group: 'g', decidedHs: '84137090', tableVerified: true } });
  assert(`${ten}: bảng đã duyệt nêu → trích, basis RULE_TABLE`, find(bang, ten)?.basis === BASIS.RULE_TABLE, rulesOf(bang));
  const ai = determineGir({ pickedHs: '84137090', llmGir: ten });
  assert(`${ten}: AI khai → trích, basis LLM_ASSERTED`, find(ai, ten)?.basis === BASIS.LLM_ASSERTED, rulesOf(ai));
}

// --- GIR 3(c): CHỈ khi hoà điểm VÀ mã chọn là mã sau cùng --------------------
const tieOk = determineGir({
  candidates: [{ hsCode: '84139100', confidence: 70 }, { hsCode: '84137090', confidence: 69 }],
  pickedHs: '84139100',
});
assert('GIR 3(c) áp khi hoà điểm và chọn mã sau cùng', rulesOf(tieOk).includes('GIR 3(c)'), rulesOf(tieOk));
assert('GIR 3(c) có basis DETERMINISTIC', find(tieOk, 'GIR 3(c)')?.basis === BASIS.DETERMINISTIC);

const tieWrongPick = determineGir({
  candidates: [{ hsCode: '84139100', confidence: 70 }, { hsCode: '84137090', confidence: 69 }],
  pickedHs: '84137090',
});
assert('KHÔNG trích 3(c) khi mã chọn không phải mã sau cùng', !rulesOf(tieWrongPick).includes('GIR 3(c)'), rulesOf(tieWrongPick));

const noTie = determineGir({
  candidates: [{ hsCode: '84139100', confidence: 90 }, { hsCode: '84137090', confidence: 40 }],
  pickedHs: '84139100',
});
assert('KHÔNG trích 3(c) khi chênh điểm lớn', !rulesOf(noTie).includes('GIR 3(c)'), rulesOf(noTie));

// --- GIR 6: chỉ khi so ≥2 phân nhóm cùng nhóm 4 số ---------------------------
const narrowed = determineGir({
  candidates: [{ hsCode: '84137090', confidence: 80 }, { hsCode: '84138190', confidence: 60 }],
  pickedHs: '84137090',
});
assert('GIR 6 áp khi so nhiều phân nhóm cùng nhóm', rulesOf(narrowed).includes('GIR 6'), rulesOf(narrowed));

const singleSub = determineGir({
  candidates: [{ hsCode: '84137090', confidence: 80 }, { hsCode: '85011010', confidence: 60 }],
  pickedHs: '84137090',
});
assert('KHÔNG trích GIR 6 khi chỉ có 1 phân nhóm trong nhóm', !rulesOf(singleSub).includes('GIR 6'), rulesOf(singleSub));

// --- Bảng quyết định người soạn = căn cứ mạnh nhất ---------------------------
const fromTable = determineGir({
  candidates: [{ hsCode: '19011010', confidence: 80 }],
  pickedHs: '19011010',
  resolver: {
    status: 'RESOLVED',
    gir: 'GIR 1',
    group: 'CF-dairy-infant-formula',
    decidedHs: '19011010',
    reasonVi: 'Chú giải Chương 19 loại trừ...',
    tableVerified: true,
    trace: [{ ruleId: 'R1', source: 'TT31/2022/TT-BTC' }],
  },
});
const tableDet = find(fromTable, 'GIR 1');
assert('bảng quyết định → basis RULE_TABLE', tableDet?.basis === BASIS.RULE_TABLE, tableDet?.basis);
assert('bảng quyết định → confidence high', tableDet?.confidence === 'high');
assert('bảng quyết định → giữ nguyên source văn bản gốc', tableDet?.source === 'TT31/2022/TT-BTC', tableDet?.source);

const fromUnverified = determineGir({
  candidates: [{ hsCode: '19011010', confidence: 80 }],
  pickedHs: '19011010',
  resolver: {
    status: 'RESOLVED',
    gir: 'GIR 1',
    group: 'CF-community-draft',
    decidedHs: '19011010',
    reasonVi: 'Bảng gửi từ cộng đồng, chưa kiểm chứng.',
    tableVerified: false,
    trace: [{ ruleId: 'R1', source: 'data/community/draft.json' }],
  },
});
assert(
  'bảng chưa verified → basis HEURISTIC, không đội lốt RULE_TABLE',
  find(fromUnverified, 'GIR 1')?.basis === BASIS.HEURISTIC,
  find(fromUnverified, 'GIR 1')?.basis,
);
assert(
  'thiếu cờ tableVerified cũng không được RULE_TABLE',
  find(determineGir({
    candidates: [{ hsCode: '19011010', confidence: 80 }],
    pickedHs: '19011010',
    resolver: { status: 'RESOLVED', gir: 'GIR 1', group: 'x', decidedHs: '19011010' },
  }), 'GIR 1')?.basis === BASIS.HEURISTIC,
);

// --- LLM tự khai bị đánh dấu CHƯA KIỂM CHỨNG --------------------------------
const llmClaim = determineGir({
  candidates: [{ hsCode: '84137090', confidence: 80 }],
  pickedHs: '84137090',
  llmGir: 'GIR 3(a)',
});
const claimed = find(llmClaim, 'GIR 3(a)');
assert('LLM tự khai → basis LLM_ASSERTED', claimed?.basis === BASIS.LLM_ASSERTED, claimed?.basis);
assert('LLM tự khai → confidence low', claimed?.confidence === 'low');

// LLM khai trùng quy tắc đã có căn cứ mạnh hơn → không nhân đôi
const noDup = determineGir({
  candidates: [{ hsCode: '84137090', confidence: 80 }, { hsCode: '84138190', confidence: 60 }],
  pickedHs: '84137090',
  llmGir: 'GIR 6',
});
assert(
  'không nhân đôi khi LLM khai trùng quy tắc đã có căn cứ',
  noDup.determinations.filter((d) => d.rule === 'GIR 6').length === 1,
  rulesOf(noDup),
);
assert(
  'giữ căn cứ mạnh hơn khi trùng',
  find(noDup, 'GIR 6')?.basis === BASIS.DETERMINISTIC,
  find(noDup, 'GIR 6')?.basis,
);

// --- normalizeRuleKey chịu được mọi cách viết -------------------------------
const keyCases = [
  ['GIR 3(b)', '3b'], ['GIR-3c', '3c'], ['gir3a', '3a'], ['3b', '3b'],
  ['GIR 1', '1'], ['GIR 1+6', '1'], ['linh tinh', null], [null, null], ['', null], ['GIR 9', null],
];
for (const [input, want] of keyCases) {
  assert(`normalizeRuleKey(${JSON.stringify(input)}) = ${want}`, normalizeRuleKey(input) === want, normalizeRuleKey(input));
}

// --- Mọi quy tắc trong registry phải có đủ nội dung -------------------------
for (const [k, r] of Object.entries(GIR_RULES)) {
  assert(`GIR_RULES[${k}] đủ id/titleVi/textVi`, Boolean(r.id && r.titleVi && r.textVi));
}

// --- Đầu vào rác không được làm sập ------------------------------------------
for (const bad of [undefined, {}, { description: null, candidates: null }, { candidates: [{}] }]) {
  let ok = true;
  try {
    const r = determineGir(bad);
    ok = Array.isArray(r.determinations);
  } catch {
    ok = false;
  }
  assert(`đầu vào rác không sập: ${JSON.stringify(bad)}`, ok);
}

assert('detectNumericalTieBreak trả null khi thiếu ứng viên', detectNumericalTieBreak([], '84137090') === null);
assert('detectSubheadingNarrowing trả null khi mã quá ngắn', detectSubheadingNarrowing([{ hsCode: '8413' }], '8413') === null);

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
