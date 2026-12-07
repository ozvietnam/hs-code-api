#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-84-mu.mjs — Kiểm chứng áp trọn lô soat-chot-84-mu Chương 84 (62 mục duy nhất:
// 58 GIU + 4 CAN_DIEU_KIEN) và chuẩn hóa 5 cổng #2745 trên Chương 84.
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

const NGUON_DIR = path.join(GOC, 'data', 'thuc-the', 'nguon');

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

// 1. Nạp và kiểm 5 cổng #2745 trên Chương 84
const kq2745 = chayKiem({ chuong: ['84'] });
can(
  kq2745.tongLoi === 0,
  `kiem-cau-hoi-thi-truong Ch.84 đạt 0 lỗi (thucThe=${kq2745.tong.thucTheCanHoi}, cau=${kq2745.tong.tongCauHoi})`,
);

// Nạp thực thể Chương 84 và lập chỉ mục theo nguon
const tt84 = napThucThe('84');
const byNguon = new Map(tt84.map((e) => [e.nguon, e]));

// 2. Kiểm đủ 58 mục GIU của soat-chot-84-mu (phan-1 + phan-2) trong 84.jsonl với đúng chot.ma
const MUC_GIU = [
  // phan-1 (30 GIU)
  { id: 't84:0050', ma: '84123100' },
  { id: 't84:0062', ma: '84123100' },
  { id: 't84:0074', ma: '84123100' },
  { id: 't84:0138', ma: '84123100' },
  { id: 't84:1579', ma: '84123100' },
  { id: 't84:1605', ma: '84123100' },
  { id: 't84:0944', ma: '84132020' },
  { id: 't84:0941', ma: '84141000' },
  { id: 't84:0703', ma: '84148049' },
  { id: 't84:0758', ma: '84149029' },
  { id: 't84:0207', ma: '84213920' },
  { id: 't84:0275', ma: '84219940' },
  { id: 't84:0254', ma: '84221900' },
  { id: 't84:1716', ma: '84221900' },
  { id: 't84:0370', ma: '84223000' },
  { id: 't84:0371', ma: '84223000' },
  { id: 't84:0723', ma: '84223000' },
  { id: 't84:0904', ma: '84223000' },
  { id: 't84:0270', ma: '84224000' },
  { id: 't84:0733', ma: '84224000' },
  { id: 't84:0366', ma: '84243000' },
  { id: 't84:0701', ma: '84243000' },
  { id: 't84:0022', ma: '84381000' },
  { id: 't84:0324', ma: '84385000' },
  { id: 't84:0466', ma: '84385000' },
  { id: 't84:0935', ma: '84385000' },
  { id: 't84:0624', ma: '84386000' },
  { id: 't84:0632', ma: '84386000' },
  { id: 't84:0379', ma: '84479010' },
  { id: 't84:0936', ma: '84479010' },
  // phan-2 (28 GIU)
  { id: 't84:0623', ma: '84521000' },
  { id: 't84:0274', ma: '84529099' },
  { id: 't84:0443', ma: '84529099' },
  { id: 't84:0445', ma: '84716030' },
  { id: 't84:1631', ma: '84716030' },
  { id: 't84:0209', ma: '84716040' },
  { id: 't84:0272', ma: '84716040' },
  { id: 't84:0980', ma: '84716040' },
  { id: 't84:1637', ma: '84718070' },
  { id: 't84:0771', ma: '84719010' },
  { id: 't84:0781', ma: '84719010' },
  { id: 't84:0796', ma: '84719010' },
  { id: 't84:0744', ma: '84772020' },
  { id: 't84:0389', ma: '84773000' },
  { id: 't84:1236', ma: '84818030' },
  { id: 't84:0327', ma: '84821000' },
  { id: 't84:0939', ma: '84821000' },
  { id: 't84:0249', ma: '84835000' },
  { id: 't84:0394', ma: '84835000' },
  { id: 't84:0454', ma: '84835000' },
  { id: 't84:0982', ma: '84835000' },
  { id: 't84:1031', ma: '84835000' },
  { id: 't84:1168', ma: '84835000' },
  { id: 't84:1460', ma: '84835000' },
  { id: 't84:1488', ma: '84835000' },
  { id: 't84:1532', ma: '84835000' },
  { id: 't84:1546', ma: '84835000' },
  { id: 't84:0969', ma: '84842000' },
];

const giuHong = [];
for (const m of MUC_GIU) {
  const e = byNguon.get(`thi-truong:${m.id}`);
  if (!e || e.chot?.ma !== m.ma || e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI') {
    giuHong.push(m.id);
  }
}
can(giuHong.length === 0 && MUC_GIU.length === 58, `58/58 mục GIU giữ nguyên mã chốt trong 84.jsonl (hỏng=${giuHong.length})`);

// 3. Kiểm đủ 4 mục CAN_DIEU_KIEN (t84:0016, t84:0061, t84:0291, t84:1209)
const MUC_CAN_HOI = [
  { id: 't84:0016', bac: 6 },
  { id: 't84:0061', bac: 8 },
  { id: 't84:0291', bac: 8 },
  { id: 't84:1209', bac: 6 },
];

const dsChot = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, 'ten-thi-truong-84.json'), 'utf8'));
const dsCanHoi = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, 'ten-thi-truong-can-hoi-84.json'), 'utf8'));

for (const m of MUC_CAN_HOI) {
  const khongConTrongChot = !dsChot.some((x) => x.id === m.id);
  const srcCanHoi = dsCanHoi.find((x) => x.id === m.id);
  const e = byNguon.get(`thi-truong:${m.id}`);
  const cc = e?.hoiKhach?.canCuCau;
  const okCanCu = Array.isArray(cc)
    && cc.length === (e?.hoiKhach?.cauHoi?.length || 0)
    && cc.length > 0
    && cc.every((nhom) => Array.isArray(nhom) && nhom.length > 0 && nhom.every((c) => Boolean(chu(c.id)) && ghim(c.id, c.trich).ok));
  const okEnt = Boolean(
    e
    && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI'
    && e.chot === null
    && e.hoiKhach?.bac === m.bac
    && e.hoiKhach?.cach === 'SOAT_TRUC_TIEP_NGUON'
    && Array.isArray(e.hoiKhach?.cauHoi)
    && e.hoiKhach.cauHoi.length > 0
    && okCanCu,
  );
  can(
    khongConTrongChot && Boolean(srcCanHoi) && okEnt,
    `${m.id} đã nằm ở ten-thi-truong-can-hoi-84.json, dựng TEN_THI_TRUONG_CAN_HOI bậc ${m.bac} và ghim canCuCau nguyên văn`,
  );
}

// 4. Mọi canCuCau trong Chương 84 đều đọc được chu(id) và ghim nguyên văn
let hongGhim = 0;
for (const e of tt84) {
  if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
  for (const cc of e.hoiKhach?.canCuCau || []) {
    for (const c of cc) {
      if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
    }
  }
}
can(hongGhim === 0, `Mọi trích dẫn canCuCau trong 84.jsonl đều ghim nguyên văn được (lỗi=${hongGhim})`);

// 5. Không sinh tệp chỉ mục vector 84.e5.json
const coE5 = fs.existsSync(path.join(GOC, 'data', 'thuc-the', '84.e5.json'));
can(!coE5, `Không sinh tệp data/thuc-the/84.e5.json (tonTai=${coE5})`);

console.log(`kiem-soat-chot-dot2-84-mu: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
