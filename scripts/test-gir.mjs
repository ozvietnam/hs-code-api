#!/usr/bin/env node
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import { createHash } from 'crypto';

const require = createRequire(import.meta.url);
const {
  determineGir,
  normalizeRuleKey,
  GIR_RULES,
  BASIS,
  DISCLAIMER_VI,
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
  { pickedHs: '84137090', resolver: { status: 'RESOLVED', gir: 'GIR 6', group: 'heading:8413', decidedHs: '84137090', tableVerified: true } },
  { pickedHs: '52081100' },
  { pickedHs: '84672100', headingNote: { nhom: 'Nhóm này không bao gồm máy khoan để bàn.' } },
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
// CA NGƯỢC: cùng quy tắc đó vẫn được trích khi bảng quyết định đã duyệt nêu. AI tự khai thì không: lời khai không phải căn cứ.
for (const [khoa, ten] of [['2a', 'GIR 2(a)'], ['2b', 'GIR 2(b)'], ['3b', 'GIR 3(b)'], ['4', 'GIR 4'], ['5', 'GIR 5']]) {
  const bang = determineGir({ pickedHs: '84137090', resolver: { status: 'RESOLVED', gir: khoa, group: 'g', decidedHs: '84137090', tableVerified: true } });
  assert(`${ten}: bảng đã duyệt nêu → trích, basis RULE_TABLE`, find(bang, ten)?.basis === BASIS.RULE_TABLE, rulesOf(bang));
  const ai = determineGir({ pickedHs: '84137090', llmGir: ten });
  assert(`${ten}: AI khai → không trích`, ai.determinations.length === 0, rulesOf(ai));
}

// --- Danh sách ứng viên không phải căn cứ của quy tắc nào (#3229) --------------
// Từng trả khách mức "tất định" khi AI lỗi: "phụ tùng ô tô" → 85389019 kèm 3(c); hai dòng 8 số cùng phân nhóm 9004.90 → 6.
for (const [ten, candidates, pickedHs] of [
  ['hoà điểm, khác nhóm', [{ hsCode: '84219999', confidence: 70 }, { hsCode: '85389019', confidence: 70 }], '85389019'],
  ['không có độ tin', [{ hsCode: '84099139' }, { hsCode: '84219999' }], '84219999'],
  ['độ tin null', [{ hsCode: '90049010', confidence: null }, { hsCode: '90049050', confidence: null }], '90049050'],
  ['hai phân nhóm cùng nhóm 4 số', [{ hsCode: '84137090', confidence: 80 }, { hsCode: '84138190', confidence: 60 }], '84137090'],
  ['chuỗi mã', ['84137090', '84138190'], '84137090'],
]) {
  const r = determineGir({ candidates, pickedHs });
  assert(`không suy quy tắc nào từ danh sách ứng viên: ${ten}`, r.determinations.length === 0, rulesOf(r));
}

// --- Bảng quyết định người soạn = căn cứ mạnh nhất ---------------------------
const fromTable = determineGir({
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
assert('bảng chưa duyệt → không trích quy tắc của nó', fromUnverified.determinations.length === 0, rulesOf(fromUnverified));
for (const [ten, them] of [['thiếu cờ tableVerified', { tableVerified: undefined }], ['bảng không nêu quy tắc', { gir: null }], ['bảng chưa chốt được', { status: 'INSUFFICIENT' }]]) {
  const r = determineGir({ pickedHs: '19011010', resolver: { status: 'RESOLVED', gir: 'GIR 1', group: 'x', decidedHs: '19011010', tableVerified: true, ...them } });
  assert(`${ten} → không trích, không tự điền Quy tắc 1`, r.determinations.length === 0, rulesOf(r));
}

// --- normalizeRuleKey chịu được mọi cách viết -------------------------------
const keyCases = [
  ['GIR 3(b)', '3b'], ['GIR-3c', '3c'], ['gir3a', '3a'], ['3b', '3b'],
  ['GIR 1', '1'], ['GIR 1+6', '1'], ['linh tinh', null], [null, null], ['', null], ['GIR 9', null],
];
for (const [input, want] of keyCases) {
  assert(`normalizeRuleKey(${JSON.stringify(input)}) = ${want}`, normalizeRuleKey(input) === want, normalizeRuleKey(input));
}

// --- Câu miễn trừ nằm trong lời nhắc AI của /api/dispute-draft: đổi chữ là đổi lời nhắc -------------
assert('DISCLAIMER_VI giữ nguyên từng byte', createHash('sha256').update(DISCLAIMER_VI).digest('hex') === '8a7aba8184b4cd6541efbb63e9e962fc02ffa385cabd47cdd85b94b0727a9417');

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

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
