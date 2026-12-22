#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * B4: tầng tri thức dùng chung (confusionWarning) phải có ở cả /api/suggest và /api/classify.
 * Không gọi LLM, chỉ kiểm dữ liệu và mã nguồn.
 * #3228: trường explanatoryNote đã bỏ; explanatory-notes.json thu còn một đoạn mỗi nhóm cho lib/tim-cgct.js xếp hạng.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const conflicts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'conflicts.json'), 'utf8'));

let pass = 0;
let fail = 0;
const check = (ten, dk) => { if (dk) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten}`); } };

for (const f of ['lib/suggest-core.js', 'lib/classify.js']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  check(`${f} trả confusionWarning`, /confusionWarning/.test(src));
  check(`${f} không trả explanatoryNote`, !/explanatoryNote/.test(src));
}
check('conflicts.json không có mục rỗng confusedWith', Object.values(conflicts).every((v) => v.confusedWith?.length > 0));
check('legal-notes-enriched.json đã xoá', !fs.existsSync(path.join(ROOT, 'data', 'legal-notes-enriched.json')));
const chuNhom = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'explanatory-notes.json'), 'utf8'));
check('explanatory-notes.json chỉ còn một đoạn chữ cho mỗi nhóm 4 số, không nhân bản theo mã 8 số', Object.entries(chuNhom).every(([k, v]) => /^\d{4}$/.test(k) && typeof v === 'string'));

console.log(`\ntest-suggest-classify-parity: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
