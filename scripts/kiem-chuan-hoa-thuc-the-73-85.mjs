#!/usr/bin/env node
// scripts/kiem-chuan-hoa-thuc-the-73-85.mjs — Kiểm chứng gỡ chốt ẩu t85:1574 (DUNG_HOI bậc 8) và chuẩn hóa 5 cổng #2745 trên Ch.73 & Ch.85.
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
import { createRequire } from 'node:module';
import { chayKiem } from './tri-thuc/kiem-cau-hoi-thi-truong.mjs';

const require = createRequire(import.meta.url);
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

// 1. Kiểm 5 cổng #2745 trên Ch.73 & Ch.85
const kq2745 = chayKiem({ chuong: ['73', '85'] });
can(kq2745.tongLoi === 0, `kiem-cau-hoi-thi-truong Ch.73 & Ch.85 đạt 0 lỗi (tongCauHoi=${kq2745.tong.tongCauHoi})`);

// 2. Kiểm tra t85:1574 đã chuyển sang DUNG_HOI bậc 8 (chot === null) và t85:1075 đã gỡ ngữ cảnh bịa "xe điện"
const tt73 = napThucThe('73');
const tt85 = napThucThe('85');
const byNguon85 = new Map(tt85.map((x) => [x.nguon, x]));

const e1574 = byNguon85.get('thi-truong:t85:1574');
can(
  Boolean(
    e1574
    && e1574.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI'
    && e1574.chot === null
    && e1574.hoiKhach?.bac === 8
    && Array.isArray(e1574.hoiKhach?.canCuCau)
    && e1574.hoiKhach.canCuCau.length > 0,
  ),
  't85:1574 ("Mô-đun nguồn") đã gỡ chốt 85044030 sang DUNG_HOI bậc 8 kèm đủ canCuCau',
);

const e1075 = byNguon85.get('thi-truong:t85:1075');
can(
  Boolean(e1075 && (e1075.hoiKhach?.cauHoi || []).every((q) => !/xe điện/iu.test(q))),
  't85:1075 ("Công tắc điện") đã gỡ ngữ cảnh bịa "xe điện" không có trong ten',
);

const e0064 = byNguon85.get('thi-truong:t85:0064');
can(
  Boolean(e0064 && (e0064.hoiKhach?.cauHoi || []).every((q) => !/xe máy/iu.test(q))),
  't85:0064 ("Bộ điều khiển động cơ") đã gỡ ngữ cảnh bịa "xe máy" không có trong ten',
);

// 3. Mọi canCuCau trong Ch.73 & Ch.85 đều đọc được chu(id) và ghim nguyên văn
let hongGhim = 0;
for (const e of [...tt73, ...tt85]) {
  if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
  for (const cc of e.hoiKhach?.canCuCau || []) {
    for (const c of cc) {
      if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
    }
  }
}
can(hongGhim === 0, `Mọi trích dẫn canCuCau trong 73.jsonl & 85.jsonl đều ghim nguyên văn được (lỗi=${hongGhim})`);

console.log(`kiem-chuan-hoa-thuc-the-73-85: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
