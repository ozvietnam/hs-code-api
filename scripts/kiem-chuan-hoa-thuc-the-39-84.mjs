#!/usr/bin/env node
// scripts/kiem-chuan-hoa-thuc-the-39-84.mjs — Kiểm chứng nạp 80 mục soat-chot-84 (Ch.39 & Ch.84) và chuẩn hóa 5 cổng #2745.
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayKiem } from './tri-thuc/kiem-cau-hoi-thi-truong.mjs';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { napThucThe } = require('../lib/tri-thuc/thuc-the.js');
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) {
    dat += 1;
    console.log(`  ✓ ${ten}`);
  } else {
    sai += 1;
    console.log(`  ✗ ${ten}`);
  }
};

// 1. Nạp và kiểm 5 cổng #2745 trên Ch.39 & Ch.84
const kq2745 = chayKiem({ chuong: ['39', '84'] });
can(kq2745.tongLoi === 0, `kiem-cau-hoi-thi-truong Ch.39 & Ch.84 đạt 0 lỗi (tongCauHoi=${kq2745.tong.tongCauHoi})`);

// 2. Kiểm tra 9 mục dieuKienTuMoTa === null đã chuyển sang can-hoi (không còn chốt trong 39.jsonl / 84.jsonl)
const NULL_IDS_84 = ['t84:1856', 't84:1860', 't84:1864', 't84:0532', 't84:1974', 't84:1724', 't84:1056', 't84:1051'];
const NULL_IDS_39 = ['t39:0199'];
const tt39 = napThucThe('39');
const tt84 = napThucThe('84');
const byNguon39 = new Map(tt39.map((x) => [x.nguon, x]));
const byNguon84 = new Map(tt84.map((x) => [x.nguon, x]));

const okNull84 = NULL_IDS_84.every((id) => {
  const e = byNguon84.get(`thi-truong:${id}`);
  return e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null && Array.isArray(e.hoiKhach?.canCuCau) && e.hoiKhach.canCuCau.length > 0;
});
const okNull39 = NULL_IDS_39.every((id) => {
  const e = byNguon39.get(`thi-truong:${id}`);
  return e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null && Array.isArray(e.hoiKhach?.canCuCau) && e.hoiKhach.canCuCau.length > 0;
});
can(okNull84 && okNull39, '9/9 mục null từ soat-chot-84 đã chuyển sang TEN_THI_TRUONG_CAN_HOI và có đủ canCuCau');

// 3. Kiểm tra đích danh t84:1191 (Bơm màng), t84:0930, t84:0631, t84:0000 đã có giả định mới; t84:0016 giữ ở can-hoi; t84:0027 gỡ "xe máy"
const checkChotHasGiaDinh = (id, substr) => {
  const e = byNguon84.get(`thi-truong:${id}`);
  return Boolean(e && e.chot?.ma && (e.thuoc || []).some((t) => String(t.dieuKien || '').toLowerCase().includes(substr.toLowerCase())));
};
can(checkChotHasGiaDinh('t84:1191', 'gạch ceramic'), 't84:1191 ("Bơm màng") đã mang giả định mô tả (bơm men lỏng trong sản xuất gạch ceramic)');
can(checkChotHasGiaDinh('t84:0930', 'máy khoan'), 't84:0930 ("Trục bánh răng hộp số") đã mang giả định mô tả');
can(checkChotHasGiaDinh('t84:0631', 'xi măng'), 't84:0631 ("Khuôn đúc hàng rào") đã mang giả định mô tả');
can(checkChotHasGiaDinh('t84:0000', 'xe máy'), 't84:0000 ("Piston động cơ xe máy") đã mang giả định mô tả');

const e0016 = byNguon84.get('thi-truong:t84:0016');
can(Boolean(e0016 && e0016.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e0016.chot === null), 't84:0016 giữ nguyên ở TEN_THI_TRUONG_CAN_HOI');

const e0027 = byNguon84.get('thi-truong:t84:0027');
can(
  Boolean(e0027 && (e0027.hoiKhach?.cauHoi || []).every((q) => !/xe máy/iu.test(q))),
  't84:0027 ("Vòng bi") đã gỡ ngữ cảnh bịa "xe máy" không có trong ten',
);

// 4. Mọi canCuCau trong Ch.39 & Ch.84 đều đọc được chu(id) và ghim nguyên văn
let hongGhim = 0;
for (const e of [...tt39, ...tt84]) {
  if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
  for (const cc of e.hoiKhach?.canCuCau || []) {
    for (const c of cc) {
      if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
    }
  }
}
can(hongGhim === 0, `Mọi trích dẫn canCuCau trong 39.jsonl & 84.jsonl đều ghim nguyên văn được (lỗi=${hongGhim})`);

console.log(`kiem-chuan-hoa-thuc-the-39-84: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
