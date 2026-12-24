#!/usr/bin/env node
// Test #326: /api/search?q=phải trả 0 + gợi ý đổi từ khoá khi điểm khớp thấp
// (tách từ méo, sai miền). Trước đây "trạm sạc" → 34013000 (chất tẩy rửa).
// Ngưỡng chọn là top score < 80 (đo trên các truy vấn đại diện — ghi trong báo cáo).
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
// Ngưỡng 80 đo trên phần so chữ nên kiểm ở đó. Bộ tìm đầy đủ còn hỏi hồ sơ chữ của nhóm: "trạm sạc xe" ra 8504 (ca cuối tệp).
const { timTheoChu, searchCandidates } = require('../lib/search-utils');
const { filterLowConfidence } = require('../lib/search-low-confidence');

const RE_HARDCODED_CHARGER_SUGGESTION = /cục sạc|bộ sạc|sạc dự phòng|sạc điện thoại/i;

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d))); };

// --- Ca repro bug #326: "trạm sạc" sai miền. ---
const tramSac = timTheoChu('trạm sạc', { topCandidates: 5 });
const r1 = filterLowConfidence(tramSac);
check(
  'trạm sạc: filter trả về mảng rỗng + lowConfidence=true + suggestion trung lập',
  r1.results.length === 0
    && r1.lowConfidence === true
    && typeof r1.suggestionVi === 'string'
    && r1.suggestionVi.length > 0
    && !RE_HARDCODED_CHARGER_SUGGESTION.test(r1.suggestionVi),
  r1,
);

// --- Ca âm: "trạm sạc xe" — top 73. ---
const tramSacXe = timTheoChu('trạm sạc xe', { topCandidates: 5 });
const r2 = filterLowConfidence(tramSacXe);
check(
  'trạm sạc xe: filter trả 0 + gợi ý trung lập',
  r2.results.length === 0
    && r2.lowConfidence === true
    && typeof r2.suggestionVi === 'string'
    && !RE_HARDCODED_CHARGER_SUGGESTION.test(r2.suggestionVi),
  r2,
);

// --- Ca âm: "trạm sạc ô tô" — top 53. ---
const tramSacOto = timTheoChu('trạm sạc ô tô', { topCandidates: 5 });
const r3 = filterLowConfidence(tramSacOto);
check(
  'trạm sạc ô tô: filter trả 0 + gợi ý trung lập',
  r3.results.length === 0
    && r3.lowConfidence === true
    && typeof r3.suggestionVi === 'string'
    && !RE_HARDCODED_CHARGER_SUGGESTION.test(r3.suggestionVi),
  r3,
);

// --- Ca dương: "sạc dự phòng" (top 173). ---
const sacDuPhong = timTheoChu('sạc dự phòng', { topCandidates: 5 });
const r4 = filterLowConfidence(sacDuPhong);
check(
  'sạc dự phòng: filter GIỮ nguyên kết quả (top >= 80)',
  r4.results.length === sacDuPhong.length && !r4.lowConfidence,
  { in: sacDuPhong.length, out: r4.results.length, low: r4.lowConfidence },
);

// --- Ca dương: "sạc laptop" (top 356). ---
const sacLap = timTheoChu('sạc laptop', { topCandidates: 5 });
const r5 = filterLowConfidence(sacLap);
check('sạc laptop: giữ nguyên kết quả', r5.results.length === sacLap.length && !r5.lowConfidence, r5);

// --- Ca dương: "bộ sạc ô tô" (top 300). ---
const boSac = timTheoChu('bộ sạc ô tô', { topCandidates: 5 });
const r6 = filterLowConfidence(boSac);
check('bộ sạc ô tô: giữ nguyên kết quả', r6.results.length === boSac.length && !r6.lowConfidence, r6);

// --- Ca dương ranh giới: "máy sạc" (top 122). ---
const maySac = timTheoChu('máy sạc', { topCandidates: 5 });
const r7 = filterLowConfidence(maySac);
check('máy sạc: giữ kết quả (top 122 >= 80)', r7.results.length === maySac.length && !r7.lowConfidence, r7);

// --- Edge: input rỗng → không crash, lowConfidence=true. ---
const r8 = filterLowConfidence([]);
check('input rỗng → lowConfidence=true, results=[]', r8.results.length === 0 && r8.lowConfidence === true, r8);

const daDu = searchCandidates('trạm sạc xe', { topCandidates: 5 });
check('trạm sạc xe, bộ tìm đầy đủ: nhóm 8504 đứng đầu', daDu[0]?.hsCode.startsWith('8504'), daDu.map((c) => c.hsCode));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);