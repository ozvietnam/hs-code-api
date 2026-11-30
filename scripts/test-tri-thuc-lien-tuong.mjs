#!/usr/bin/env node
// scripts/test-tri-thuc-lien-tuong.mjs — M-86: kiểm lõi liên tưởng (hướng C của ADR-0013).
// Chạy ngoại tuyến, không cần mô hình, không cần mạng:
//   node --no-warnings scripts/test-tri-thuc-lien-tuong.mjs
// Kiểm: ca móng tay nhân tạo, ca ống tiêm, ca ngược (hạt giống rỗng / id không có thật), và ngưỡng hiệu năng.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { doThi, lienTuong, lienTuongTuCum } = require('../lib/tri-thuc/lien-tuong.js');

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) {
    console.log(`PASS ${ten}`);
    passed += 1;
  } else {
    console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`);
    failed += 1;
  }
}

const hang = (ra, id) => ra.findIndex((r) => r.id === id) + 1;
const top = (ra, n) => ra.slice(0, n);

// --- 0. Dựng đồ thị: dựng một lần, giữ trong bộ nhớ ---
const tDung = Date.now();
const g = doThi();
const msDung = Date.now() - tDung;
console.log(`--- Số đo ---`);
console.log(`nút = ${g.n} · cạnh = ${g.soCanh} · dòng nghia-canh = ${g.soDongNghiaCanh} · cạnh dẫn chiếu = ${g.soCanhDanChieu}`);
console.log(`dựng đồ thị = ${msDung} ms (${g.msDung} ms lần trong doThi())`);
check('dựng đồ thị ≤ 5 giây', msDung <= 5000, `${msDung} ms`);

const doLuot = (n) => {
  const t = Date.now();
  for (let i = 0; i < n; i += 1) lienTuongTuCum('móng tay nhân tạo');
  return (Date.now() - t) / n;
};
const tKhoiDong = Date.now();
lienTuongTuCum('móng tay nhân tạo');
const msKhoiDong = Date.now() - tKhoiDong;
const msLuot = doLuot(5);
console.log(`lượt đầu (dựng chỉ mục FTS của chi-muc) = ${msKhoiDong} ms · mỗi lượt hỏi = ${msLuot.toFixed(1)} ms (trung bình 5 lượt)`);
check('mỗi lượt hỏi ≤ 200 ms', msLuot <= 200, `${msLuot.toFixed(1)} ms`);

// --- 1. Ca móng tay nhân tạo ---
const t1 = Date.now();
const ra1 = lienTuongTuCum('móng tay nhân tạo', { top: 20 });
console.log(`\n--- Ca 1: "móng tay nhân tạo" (${Date.now() - t1} ms) ---`);
for (const r of top(ra1, 10)) console.log(`  ${r.id.padEnd(16)} ${r.diem.toExponential(4)}`);
const h3926 = hang(ra1, 'bieu:3926');
const h3304 = hang(ra1, 'bieu:3304');
const h392690 = hang(ra1, 'bieu:392690');
check('ca 1: 10 đầu có bieu:3926', h3926 > 0 && h3926 <= 10, `hạng ${h3926}`);
check('ca 1: 10 đầu có bieu:3304', h3304 > 0 && h3304 <= 10, `hạng ${h3304}`);
check('ca 1: bieu:3926 xếp trên bieu:3304', h3926 > 0 && h3304 > 0 && h3926 < h3304, `3926=${h3926} 3304=${h3304}`);
check('ca 1: 20 đầu có bieu:392690', h392690 > 0 && h392690 <= 20, `hạng ${h392690}`);

// --- 2. Ca ống tiêm ---
const t2 = Date.now();
const ra2 = lienTuongTuCum('ống tiêm', { top: 20 });
console.log(`\n--- Ca 2: "ống tiêm" (${Date.now() - t2} ms) ---`);
for (const r of top(ra2, 10)) console.log(`  ${r.id.padEnd(16)} ${r.diem.toExponential(4)}`);
const h3926b = hang(ra2, 'bieu:3926');
const co9018 = top(ra2, 10).some((r) => r.id.startsWith('bieu:9018'));
const h9018 = ra2.findIndex((r) => r.id.startsWith('bieu:9018')) + 1;
check('ca 2: 10 đầu có bieu:3926', h3926b > 0 && h3926b <= 10, `hạng ${h3926b}`);
check('ca 2: 10 đầu có một nút bieu:9018…', co9018, top(ra2, 10).map((r) => r.id).join(' '));
check('ca 2: bieu:9018 nằm trong 3 hạng đầu', h9018 > 0 && h9018 <= 3, `hạng ${h9018}`);

// --- 3. Ca ngược ---
const rong = lienTuong([], { top: 20 });
check('ca ngược: hạt giống rỗng thì trả rỗng', Array.isArray(rong) && rong.length === 0, JSON.stringify(rong));
let nemLoi = false;
try {
  lienTuong(['bieu:99999999'], { top: 20 });
} catch (e) {
  nemLoi = true;
}
check('ca ngược: id không có thật thì ném lỗi', nemLoi);
let nemLoiCum = false;
try {
  const r = lienTuongTuCum('một cụm không tồn tại trong kho', { top: 20 });
  nemLoiCum = !Array.isArray(r) || r.length === 0;
} catch {
  nemLoiCum = false;
}
check('ca ngược: cụm không khớp câu nào thì trả rỗng', nemLoiCum);

// --- 4. Ca ngược mới: hạt giống không phải mảng ---
const nemLoiUndefined = (() => {
  try { lienTuong(undefined, { top: 20 }); return ''; } catch (e) { return e.message; }
})();
check('ca ngược: hạt giống undefined thì ném NUT_KHONG_CO_THAT', nemLoiUndefined.includes('NUT_KHONG_CO_THAT'), nemLoiUndefined);
const nemLoiChuoi = (() => {
  try { lienTuong('bieu:3926', { top: 20 }); return ''; } catch (e) { return e.message; }
})();
check('ca ngược: hạt giống không phải mảng thì ném NUT_KHONG_CO_THAT', nemLoiChuoi.includes('NUT_KHONG_CO_THAT'), nemLoiChuoi);

console.log(`\ntest-tri-thuc-lien-tuong: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
