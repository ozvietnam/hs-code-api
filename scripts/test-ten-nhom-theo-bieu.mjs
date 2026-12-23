#!/usr/bin/env node
import './test-isolate-data.mjs';
// Tên nhóm 4 số trong cây mã phải là nguyên văn biểu thuế: từng có nhóm cụt giữa câu, nhóm lạc tên, 20 nhóm Chương 98 trống (#3228).
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const T = require('../lib/hs-tree.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const tep = fileURLToPath(new URL('../data/luat-goc/bieu.jsonl', import.meta.url));
const chu = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\(\s*sen\s*\)|\([\d*]\)/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

const bieu = fs.readFileSync(tep, 'utf8').split('\n').map((d) => (/^\{"id": ?"bieu:\d{4}"/.test(d) ? JSON.parse(d) : null)).filter(Boolean);
assert.ok(bieu.length > 1200, `biểu thuế phải có đủ nhóm, đọc được ${bieu.length}`);
const lech = bieu.map((x) => [x.id.slice(5), x.nguyenVan]).filter(([h, ten]) => chu(T.nodeOf(h)?.tenVi) !== chu(ten)).map(([h]) => h);
assert.deepEqual(lech, [], `tên nhóm lệch biểu thuế: ${lech.slice(0, 10).join(', ')}`);

const chuong = [...new Set(bieu.map((x) => x.id.slice(5, 7)))].filter((c) => c !== '98');
assert.deepEqual(chuong.filter((c) => !T.nodeOf(c)?.tenVi || /\(khác \d/.test(T.nodeOf(c).tenVi)), [], 'mọi chương 1 đến 97 phải có tên, không lẫn chữ rác');

// Lỗi đánh máy của tệp nguồn, khách đọc thấy: "Nhóm và các sản phẩm bằng nhôm", "thiệt bị tín hiệu".
assert.match(T.nodeOf('76').tenVi, /^Nhôm và/); assert.match(T.nodeOf('86').tenVi, /; thiết bị tín hiệu/);

// Tên cụt từng làm máy tưởng 33/2026/TT-BCT chỉ nhắm một phần nhóm 61.08, nên 61081990 mất câu bắt buộc.
const dong = (hs) => (buildTaxLookup(hs, { origin: 'CN' }).policyLines || []).map((x) => x.text).join(' ');
for (const hs of ['61081990', '61081920']) assert.match(dong(hs), /Phải công bố hợp quy/, `${hs} phải báo bắt buộc công bố hợp quy`);
console.log(`test-ten-nhom-theo-bieu: ${bieu.length} nhóm trùng chữ với biểu thuế`);
