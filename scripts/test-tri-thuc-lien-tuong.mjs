#!/usr/bin/env node
// scripts/test-tri-thuc-lien-tuong.mjs — M-86: kiểm lõi liên tưởng (hướng C của ADR-0013).
// Chạy ngoại tuyến, không cần mô hình, không cần mạng:
//   node --no-warnings scripts/test-tri-thuc-lien-tuong.mjs
// Kiểm: ca móng tay nhân tạo, ca ống tiêm, ca ngược (hạt giống rỗng / id không có thật), và ngưỡng hiệu năng.
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const modLienTuong = require('../lib/tri-thuc/lien-tuong.js');
const { doThi, lienTuong, lienTuongTuCum, xepHang, datLai } = modLienTuong;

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

// --- 5. Kiểm hợp đồng xuất, đồng nhất bộ đệm Top-K, cách ly đột biến, datLai() và ngưỡng tốc độ ấm ---
const khoaDoThi = Object.keys(doThi());
const khoaXuat = Object.keys(modLienTuong);
check('mục 5: giữ nguyên đúng 13 khóa Object.keys(doThi())', khoaDoThi.length === 13, `${khoaDoThi.length}: ${khoaDoThi.join(',')}`);
check('mục 5: giữ nguyên đúng 13 khóa Object.keys(module.exports)', khoaXuat.length === 13, `${khoaXuat.length}: ${khoaXuat.join(',')}`);

const hatMau = ['bieu:3926', 'bieu:3304'];
const xhTop6 = xepHang(hatMau, { top: 6, chiBieu: true });
const xhTop12 = xepHang(hatMau, { top: 12, chiBieu: true });
const xhTop20 = xepHang(hatMau, { top: 20, chiBieu: true });
const xhTop0 = xepHang(hatMau, { top: 0, chiBieu: true });
const xhTop200 = xepHang(hatMau, { top: 200, chiBieu: true });
check(
  'mục 5: top 6 và top 12 khớp tiền tố tuyệt đối với top 20',
  xhTop6.ketQua.length === 6
    && xhTop12.ketQua.length === 12
    && xhTop20.ketQua.length === 20
    && JSON.stringify(xhTop6.ketQua) === JSON.stringify(xhTop20.ketQua.slice(0, 6))
    && JSON.stringify(xhTop12.ketQua) === JSON.stringify(xhTop20.ketQua.slice(0, 12))
    && xhTop6.vong === xhTop20.vong
    && xhTop6.saiL1 === xhTop20.saiL1
    && xhTop12.vong === xhTop20.vong
    && xhTop12.saiL1 === xhTop20.saiL1,
);
check(
  'mục 5: top 0 trả rỗng nhưng vẫn giữ đúng vong và saiL1',
  xhTop0.ketQua.length === 0
    && xhTop0.vong > 0
    && xhTop0.vong === xhTop20.vong
    && xhTop0.saiL1 === xhTop20.saiL1,
  JSON.stringify(xhTop0),
);
check(
  'mục 5: top 200 (ngoài ngưỡng heap 128) khớp tuyệt đối top 20 ở 20 hạng đầu',
  xhTop200.ketQua.length === 200
    && JSON.stringify(xhTop200.ketQua.slice(0, 20)) === JSON.stringify(xhTop20.ketQua)
    && xhTop200.vong === xhTop20.vong
    && xhTop200.saiL1 === xhTop20.saiL1,
);

const xhChiBieuFalse = xepHang(hatMau, { top: 20, chiBieu: false });
const coNutNgoaiBieu = xhChiBieuFalse.ketQua.some((r) => !r.id.startsWith('bieu:'));
check(
  'mục 5: chiBieu false chứa cả nút ngoài bieu (nhom hoặc chuong)',
  xhChiBieuFalse.ketQua.length === 20 && coNutNgoaiBieu,
  xhChiBieuFalse.ketQua.slice(0, 6).map((r) => r.id).join(' '),
);

const xhTrung = xepHang(['bieu:3926', 'bieu:3926', 'bieu:3304'], { top: 20, chiBieu: true });
check(
  'mục 5: hạt giống trùng lặp khớp tuyệt đối với hạt giống đã khử trùng',
  JSON.stringify(xhTrung) === JSON.stringify(xhTop20),
);

// Cách ly đột biến trên cả lượt 1 (miss) lẫn lượt 2 (hit) cho xepHang, lienTuong và lienTuongTuCum
const hatCachLy1 = ['bieu:8413', 'bieu:8481'];
const kqXh1 = xepHang(hatCachLy1, { top: 10, chiBieu: true });
const chuanXh = JSON.stringify(kqXh1.ketQua);
kqXh1.ketQua[0].id = 'GIA';
kqXh1.ketQua[0].diem = -1;
kqXh1.ketQua.push({ id: 'GIA', diem: 9 });
const kqXh2 = xepHang(hatCachLy1, { top: 10, chiBieu: true });
const okXhSau1 = JSON.stringify(kqXh2.ketQua) === chuanXh;
kqXh2.ketQua[0].id = 'GIA';
kqXh2.ketQua[0].diem = -1;
kqXh2.ketQua.push({ id: 'GIA', diem: 9 });
const kqXh3 = xepHang(hatCachLy1, { top: 10, chiBieu: true });
check(
  'mục 5: cách ly đột biến trên xepHang qua cả lượt 1 và lượt 2',
  okXhSau1 && JSON.stringify(kqXh3.ketQua) === chuanXh,
);

const hatCachLy2 = ['bieu:8501', 'bieu:8504'];
const kqLt1 = lienTuong(hatCachLy2, { top: 10, chiBieu: true });
const chuanLt = JSON.stringify(kqLt1);
kqLt1[0].id = 'GIA';
kqLt1[0].diem = -1;
kqLt1.push({ id: 'GIA', diem: 9 });
const kqLt2 = lienTuong(hatCachLy2, { top: 10, chiBieu: true });
const okLtSau1 = JSON.stringify(kqLt2) === chuanLt;
kqLt2[0].id = 'GIA';
kqLt2[0].diem = -1;
kqLt2.push({ id: 'GIA', diem: 9 });
const kqLt3 = lienTuong(hatCachLy2, { top: 10, chiBieu: true });
check(
  'mục 5: cách ly đột biến trên lienTuong qua cả lượt 1 và lượt 2',
  okLtSau1 && JSON.stringify(kqLt3) === chuanLt,
);

const cumCachLy = 'máy bơm nước ly tâm';
const kqCum1 = lienTuongTuCum(cumCachLy, { top: 10, chiBieu: true });
const chuanCum = JSON.stringify(kqCum1);
kqCum1[0].id = 'GIA';
kqCum1[0].diem = -1;
kqCum1.push({ id: 'GIA', diem: 9 });
const kqCum2 = lienTuongTuCum(cumCachLy, { top: 10, chiBieu: true });
const okCumSau1 = JSON.stringify(kqCum2) === chuanCum;
kqCum2[0].id = 'GIA';
kqCum2[0].diem = -1;
kqCum2.push({ id: 'GIA', diem: 9 });
const kqCum3 = lienTuongTuCum(cumCachLy, { top: 10, chiBieu: true });
check(
  'mục 5: cách ly đột biến trên lienTuongTuCum qua cả lượt 1 và lượt 2',
  kqCum1.length > 0 && okCumSau1 && JSON.stringify(kqCum3) === chuanCum,
);

// Vô hiệu hoá bộ đệm qua datLai()
const chuanTruocDatLai = JSON.stringify(xepHang(hatMau, { top: 20, chiBieu: true }));
datLai();
const gMoi = doThi();
const chuanSauDatLai = JSON.stringify(xepHang(hatMau, { top: 20, chiBieu: true }));
check('mục 5: datLai() tạo tham chiếu đồ thị mới khác cũ', gMoi !== g);
check('mục 5: sau datLai() kết quả xepHang khớp từng ký tự JSON', chuanSauDatLai === chuanTruocDatLai);

// Ngưỡng tốc độ ấm an toàn CI
lienTuong(hatMau, { top: 12, chiBieu: true });
lienTuongTuCum('móng tay nhân tạo', { top: 6, chiBieu: true });
const tAm0 = performance.now();
for (let i = 0; i < 200; i += 1) {
  lienTuong(hatMau, { top: 12, chiBieu: true });
}
for (let i = 0; i < 200; i += 1) {
  lienTuongTuCum('móng tay nhân tạo', { top: 6, chiBieu: true });
}
const msAm = performance.now() - tAm0;
const nguongAm = process.env.CI ? 1500 : 300;
console.log(`\n--- Tốc độ ấm (200 lienTuong + 200 lienTuongTuCum): ${msAm.toFixed(2)} ms (ngưỡng < ${nguongAm} ms) ---`);
check(`mục 5: 200 lượt lienTuong + 200 lượt lienTuongTuCum ấm < ${nguongAm} ms`, msAm < nguongAm, `${msAm.toFixed(2)} ms`);

console.log(`\ntest-tri-thuc-lien-tuong: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
