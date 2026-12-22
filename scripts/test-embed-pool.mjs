// lib/embed-pool.js — tìm ngữ nghĩa dùng chung (e5-small). Không cần model thật.
import './test-isolate-data.mjs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ep = require('../lib/embed-pool.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };

// ── topK thuần (cosine trên vector đã chuẩn hoá) ──
const vec = [1, 0];
const entries = [['8414', [1, 0]], ['8509', [0, 1]], ['8415', [0.9, 0.1]]];
const kq = ep.topK(vec, entries, 2);
check('topK: xếp đúng theo cosine', kq[0].ma === '8414' && Math.abs(kq[0].diem - 1) < 1e-9 && kq[1].ma === '8415', JSON.stringify(kq));

// ── taiChiMucNghia & timTheoNghia an toàn khi thiếu tệp / index null / lỗi embedder ──
ep.reset();
const thieu = ep.taiChiMucNghia(path.join(os.tmpdir(), 'hs-embed-khong-ton-tai.json'));
check('taiChiMucNghia: tệp không tồn tại → null (không ném)', thieu === null, JSON.stringify(thieu));

const explicitNullSem = await ep.timTheoNghia('kính mắt', { index: null, embedder: async () => [1, 0, 0] });
check('timTheoNghia({ index: null }) trả null ngay không rơi xuống đĩa', explicitNullSem === null, JSON.stringify(explicitNullSem));

const centroidIdx = { vec4: { '8414': [1, 0], '8509': [0, 1] }, vec6: { '841451': [1, 0], '850980': [0, 1] } };
const kqNghia = await ep.timTheoNghia('quạt thông gió', { k: 2, index: centroidIdx, embedder: async () => [1, 0] });
check('timTheoNghia với centroid mock xếp đúng 8414 / 841451', kqNghia?.kieu === 'centroid' && kqNghia?.nhom4?.[0]?.ma === '8414' && kqNghia?.nhom6?.[0]?.ma === '841451', JSON.stringify(kqNghia));

const errNghia = await ep.timTheoNghia('quạt thông gió', { index: centroidIdx, embedder: async () => { throw new Error('model lỗi'); } });
check('timTheoNghia khi embedder lỗi → trả null êm', errNghia === null, JSON.stringify(errNghia));
ep.reset();

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
