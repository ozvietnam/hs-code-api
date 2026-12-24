#!/usr/bin/env node
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  determineGir,
  cacQuyTacTrong,
  normalizeRuleKey,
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
  { pickedHs: '84137090', llmGir: 'GIR 1, GIR 6' },
  { pickedHs: '52081100', llmGir: 'GIR 2(b)' },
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
// CA NGƯỢC: cùng quy tắc đó vẫn được trích khi có căn cứ — bảng quyết định đã duyệt nêu, hoặc AI khai và ghi rõ là AI khai.
for (const [khoa, ten] of [['2a', 'GIR 2(a)'], ['2b', 'GIR 2(b)'], ['3b', 'GIR 3(b)'], ['4', 'GIR 4'], ['5', 'GIR 5']]) {
  const bang = determineGir({ pickedHs: '84137090', resolver: { status: 'RESOLVED', gir: khoa, group: 'g', decidedHs: '84137090', tableVerified: true } });
  assert(`${ten}: bảng đã duyệt nêu → trích, basis RULE_TABLE`, find(bang, ten)?.basis === BASIS.RULE_TABLE, rulesOf(bang));
  const ai = determineGir({ pickedHs: '84137090', llmGir: ten });
  assert(`${ten}: AI khai → trích, basis LLM_ASSERTED`, find(ai, ten)?.basis === BASIS.LLM_ASSERTED, rulesOf(ai));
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
assert(
  'bảng chưa verified → basis HEURISTIC, không đội lốt RULE_TABLE',
  find(fromUnverified, 'GIR 1')?.basis === BASIS.HEURISTIC,
  find(fromUnverified, 'GIR 1')?.basis,
);
assert(
  'thiếu cờ tableVerified cũng không được RULE_TABLE',
  find(determineGir({
    pickedHs: '19011010',
    resolver: { status: 'RESOLVED', gir: 'GIR 1', group: 'x', decidedHs: '19011010' },
  }), 'GIR 1')?.basis === BASIS.HEURISTIC,
);

// Bảng nêu hai quy tắc thì trích cả hai. Bảng chưa duyệt quyết ra mã khác mã khách nhận thì không trích ("củ sạc điện thoại": khách
// nhận 85042192, bảng nháp nói 85044019); bảng đã duyệt đổi được mã nên vẫn trích.
const haiQuyTac = determineGir({ pickedHs: '84812090', resolver: { status: 'RESOLVED', gir: 'GIR 1+6', group: 'g', decidedHs: '84812090', tableVerified: true } });
assert('bảng ghi "GIR 1+6" → trích 1 và 6, đều RULE_TABLE', rulesOf(haiQuyTac).join() === 'GIR 1,GIR 6' && haiQuyTac.determinations.every((d) => d.basis === BASIS.RULE_TABLE), rulesOf(haiQuyTac));
for (const [ten, decidedHs, tableVerified, so] of [['nháp, cùng mã', '85042192', false, 1], ['nháp, khác mã', '85044019', false, 0], ['đã duyệt, khác mã', '85044019', true, 1]]) {
  const r = determineGir({ pickedHs: '85042192', resolver: { status: 'RESOLVED', gir: 'GIR 6', group: 'heading:8504', decidedHs, tableVerified } });
  assert(`bảng ${ten} → ${so} trích dẫn`, r.determinations.length === so, r.determinations);
}

// --- LLM tự khai bị đánh dấu CHƯA KIỂM CHỨNG --------------------------------
const llmClaim = determineGir({
  pickedHs: '84137090',
  llmGir: 'GIR 3(a)',
});
const claimed = find(llmClaim, 'GIR 3(a)');
assert('LLM tự khai → basis LLM_ASSERTED', claimed?.basis === BASIS.LLM_ASSERTED, claimed?.basis);
assert('LLM tự khai → confidence low', claimed?.confidence === 'low');

// LLM khai trùng quy tắc đã có căn cứ mạnh hơn → không nhân đôi
const noDup = determineGir({
  pickedHs: '84137090',
  resolver: { status: 'RESOLVED', gir: 'GIR 6', group: 'heading:8413', decidedHs: '84137090', tableVerified: true },
  llmGir: 'GIR 1 và GIR 6',
});
assert('bảng nêu 6, AI khai 1 và 6 → 6 theo bảng, 1 theo lời AI', rulesOf(noDup).join() === 'GIR 6,GIR 1' && find(noDup, 'GIR 1')?.basis === BASIS.LLM_ASSERTED, rulesOf(noDup));
assert(
  'không nhân đôi khi LLM khai trùng quy tắc đã có căn cứ',
  noDup.determinations.filter((d) => d.rule === 'GIR 6').length === 1,
  rulesOf(noDup),
);
assert(
  'giữ căn cứ mạnh hơn khi trùng',
  find(noDup, 'GIR 6')?.basis === BASIS.RULE_TABLE,
  find(noDup, 'GIR 6')?.basis,
);

// --- Đọc đủ quy tắc được nêu, không đọc nhầm số của chú giải ------------------
for (const [raw, muon] of [
  // Ba chuỗi đầu lấy từ phản hồi đã lưu: bép hàn MIG, xe AGV (#3144), kính mắt.
  ['GIR 1; GIR 2(a); GIR 3(b); GIR 6', '1,2a,3b,6'], ['GIR 1; GIR 3(a); GIR 6', '1,3a,6'], ['GIR 1, GIR 6', '1,6'],
  ['GIR 1 và 6', '1,6'], ['GIR 1+6', '1,6'], ['Quy tắc 2(a)', '2a'], ['Quy tắc tổng quát 1 và 6', '1,6'], ['2(a) và 6', '2a,6'],
  ['GIR 3(b)', '3b'], ['GIR-3c', '3c'], ['gir3a', '3a'], ['3b', '3b'], ['GIR 5(b)', '5'],
  ['GIR 1 (Chú giải 2(b) Phần XVI) và GIR 6', '1,6'], ['GIR 1, 2(b) Phần XVI', '1'], ['Chú giải 3(b) Phần XVI', ''],
  ['GIR 1, không áp dụng GIR 3(b)', '1'], ['GIR 2(a) không áp dụng', ''],
  ['GIR 3', ''], ['GIR 9', ''], ['GIR 10', ''], ['linh tinh', ''], [null, ''], ['', ''],
]) {
  const k = cacQuyTacTrong(raw);
  assert(`cacQuyTacTrong(${JSON.stringify(raw)}) = [${muon}]`, k.join() === muon, k);
  assert(`normalizeRuleKey(${JSON.stringify(raw)}) = quy tắc đầu`, normalizeRuleKey(raw) === (k[0] || null), normalizeRuleKey(raw));
}
{
  const t0 = Date.now();
  for (const x of ['gir 1, ', 'quy tac ', '1, ', ' ']) cacQuyTacTrong(x.repeat(40000));
  assert('chuỗi 40.000 cụm lặp đọc dưới 2 giây', Date.now() - t0 < 2000, Date.now() - t0);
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

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
