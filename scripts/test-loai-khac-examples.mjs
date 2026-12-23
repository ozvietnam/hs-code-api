#!/usr/bin/env node
import './test-isolate-data.mjs';
/** Kho tên hàng của mã "Loại khác" chỉ gồm tên THẬT từ tờ khai; câu máy sinh từ khuôn không được quay lại (23/12/2026). */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const lk = require('../lib/loai-khac-products');
const { taxData } = require('../lib/data.js');

let pass = 0; let fail = 0;
const check = (n, c, d) => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d)); } };

const rows = fs.readFileSync('data/loai-khac-products.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
check(`mọi dòng trong kho là tên thật từ tờ khai (${rows.length})`, rows.length > 900 && rows.every((r) => r.source === 'oz-gold' && r.tenHang), rows.filter((r) => r.source !== 'oz-gold').slice(0, 3));
check('mọi mã trong kho là mã "Loại khác" còn trong biểu thuế', rows.every((r) => taxData[r.hs] && lk.isLoaiKhac(r.hs)), rows.filter((r) => !lk.isLoaiKhac(r.hs)).slice(0, 3));
check('getProducts trả đúng tên của mã, giữ giới hạn', lk.getProducts('39269099', 2).length === 2 && lk.getProducts('39269099', 50).every((t) => rows.some((r) => r.hs === '39269099' && r.tenHang === t)));
check('mã chưa có tên thật trả rỗng, không bịa ("Bò thịt giống Brahman sống" từng nằm ở mã thịt lợn)', lk.getProducts('02031900').length === 0 && lk.isLoaiKhac('02031900'));
check('isLoaiKhac theo tên dòng biểu thuế', !lk.isLoaiKhac('09012110') && !lk.isLoaiKhac('') && !lk.isLoaiKhac('99999999'), taxData['09012110']?.vn);
const t = lk.getStatsSummary().totals;
check('quy mô kho khớp dữ liệu', t.products === rows.length && t.codesWithProducts === new Set(rows.map((r) => r.hs)).size && t.codes > 3000, t);
for (const tep of ['../api/suggest.js', '../lib/suggest-core.js', '../api/dataset.js']) check(`${tep} không trả câu máy sinh`, !/[gG]enerated(?:Products)?\b.*getProducts|productExamplesGenerated|generatedProducts/.test(fs.readFileSync(new URL(tep, import.meta.url), 'utf8')));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
