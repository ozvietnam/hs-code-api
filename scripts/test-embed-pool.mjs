// lib/embed-pool.js — tìm theo nghĩa dùng chung mô hình nhúng (#377, #1596). Không cần model thật.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ep = require('../lib/embed-pool.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };
const embedder = async () => [1, 0, 0];

const explicitNull = await ep.timTheoNghia('kính mắt', { index: null, embedder });
check('timTheoNghia({ index: null }) trả null ngay không rơi xuống đĩa', explicitNull === null, JSON.stringify(explicitNull));

// Chỉ mục centroid truyền vào (dạng do-tien-xu-ly-de-rieng --option=a dựng): xếp theo cosine.
const centroid = { vec4: { 8414: [1, 0, 0], 8509: [0, 1, 0], 8415: [0.9, 0.1, 0] }, vec6: { 841451: [1, 0, 0] } };
const kq = ep.timTheoNghiaTrucTiep([1, 0, 0], centroid, { k: 2 });
check('chỉ mục centroid: xếp đúng theo cosine', kq?.kieu === 'centroid' && kq.nhom4[0].ma === '8414' && kq.nhom4[1].ma === '8415', JSON.stringify(kq));

check('chỉ mục trỏ tới tệp không tồn tại → null, không ném', ep.taiChiMucNghia('/khong-ton-tai/chi-muc.json') === null);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
