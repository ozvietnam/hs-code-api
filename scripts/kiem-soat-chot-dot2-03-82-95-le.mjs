#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-03-82-95-le.mjs — Kiểm chứng áp trọn 4 lô soat-chot (03, 82, 95, lẻ — 52 mục)
// và chuẩn hóa 5 cổng #2745 trên các chương 02, 03, 20, 42, 82, 87, 90, 95, 96.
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

const CHUONG_MUC_TIEU = ['02', '03', '20', '42', '82', '87', '90', '95', '96'];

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

// 1. Nạp và kiểm 5 cổng #2745 trên đủ 9 chương
const kq2745 = chayKiem({ chuong: CHUONG_MUC_TIEU });
can(
  kq2745.tongLoi === 0,
  `kiem-cau-hoi-thi-truong 9 chương đạt 0 lỗi (thucThe=${kq2745.tong.thucTheCanHoi}, cau=${kq2745.tong.tongCauHoi})`,
);

// Nạp thực thể theo chương và lập chỉ mục theo nguon
const ttTheoChuong = new Map();
const byNguon = new Map();
for (const ch of CHUONG_MUC_TIEU) {
  const ds = napThucThe(ch);
  ttTheoChuong.set(ch, ds);
  for (const e of ds) byNguon.set(`${ch}|${e.nguon}`, e);
}

// 2. Kiểm toàn bộ 42 mục GIU (từ 4 lô: Ch.03=7, Ch.82=5, Ch.95=26 gồm t95:0064 ở phần 1 và phần 2, lẻ=4)
const MUC_GIU = [
  // soat-chot-03 (7 GIU)
  { ch: '03', id: 't03:0000', ma: '03046200' },
  { ch: '03', id: 't03:0001', ma: '03046200' },
  { ch: '03', id: 't03:0004', ma: '03035990' },
  { ch: '03', id: 't03:0007', ma: '03038911' },
  { ch: '03', id: 't03:0008', ma: '03048990' },
  { ch: '03', id: 't03:0016', ma: '03063639' },
  { ch: '03', id: 't03:0017', ma: '03063392' },
  // soat-chot-82 (5 GIU)
  { ch: '82', id: 't82:0001', ma: '82142000' },
  { ch: '82', id: 't82:0016', ma: '82074000' },
  { ch: '82', id: 't82:0021', ma: '82079000' },
  { ch: '82', id: 't82:0039', ma: '82142000' },
  { ch: '82', id: 't82:0043', ma: '82089000' },
  // soat-chot-95 phan-1 + phan-2 (26 GIU; t95:0064 có mặt ở cả phan-1 và phan-2)
  { ch: '95', id: 't95:0057', ma: '95065900' },
  { ch: '95', id: 't95:0004', ma: '95069100' },
  { ch: '95', id: 't95:0006', ma: '95069100' },
  { ch: '95', id: 't95:0009', ma: '95069100' },
  { ch: '95', id: 't95:0015', ma: '95069100' },
  { ch: '95', id: 't95:0016', ma: '95069100' },
  { ch: '95', id: 't95:0021', ma: '95069100' },
  { ch: '95', id: 't95:0032', ma: '95069100' },
  { ch: '95', id: 't95:0033', ma: '95069100' },
  { ch: '95', id: 't95:0034', ma: '95069100' },
  { ch: '95', id: 't95:0035', ma: '95069100' },
  { ch: '95', id: 't95:0036', ma: '95069100' },
  { ch: '95', id: 't95:0038', ma: '95069100' },
  { ch: '95', id: 't95:0040', ma: '95069100' },
  { ch: '95', id: 't95:0041', ma: '95069100' },
  { ch: '95', id: 't95:0045', ma: '95069100' },
  { ch: '95', id: 't95:0049', ma: '95069100' },
  { ch: '95', id: 't95:0076', ma: '95069100' },
  { ch: '95', id: 't95:0086', ma: '95069100' },
  { ch: '95', id: 't95:0091', ma: '95069100' },
  { ch: '95', id: 't95:0092', ma: '95069100' },
  { ch: '95', id: 't95:0012', ma: '95071000' },
  { ch: '95', id: 't95:0064', ma: '95072000' },
  { ch: '95', id: 't95:0090', ma: '95079000' },
  { ch: '95', id: 't95:0056', ma: '95069990' },
  { ch: '95', id: 't95:0064', ma: '95072000' },
  // soat-chot-le (4 GIU; t02:0013 giữ nguyên ở ten-thi-truong-02.json với mã 01063900)
  { ch: null, nguonFile: 'ten-thi-truong-02.json', id: 't02:0013', ma: '01063900' },
  { ch: '20', id: 't20:0018', ma: '20081991' },
  { ch: '20', id: 't20:0021', ma: '20081991' },
  { ch: '87', id: 't87:0041', ma: '87149690' },
];

const NGUON_DIR = path.join(GOC, 'data', 'thuc-the', 'nguon');
const giuHong = [];
for (const m of MUC_GIU) {
  if (m.ch) {
    const e = byNguon.get(`${m.ch}|thi-truong:${m.id}`);
    if (!e || e.chot?.ma !== m.ma || e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI') {
      giuHong.push(m.id);
    }
  } else {
    const arr = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, m.nguonFile), 'utf8'));
    const x = arr.find((r) => r.id === m.id);
    if (!x || x.ma !== m.ma) giuHong.push(m.id);
  }
}
can(giuHong.length === 0 && MUC_GIU.length === 42, `42/42 mục GIU giữ nguyên mã chốt (hỏng=${giuHong.length})`);

// 3. Kiểm 8 mục CAN_DIEU_KIEN có dieuKienTuMoTa khác null (Ch.82=1, Ch.95=4, Ch.42=1, Ch.96=2)
const MUC_DIEU_KIEN = [
  { ch: '82', file: 'ten-thi-truong-82.json', id: 't82:0019', ma: '82075000', dk: 'công dụng: Dùng cho máy cầm tay khoan inox, sắt, nhôm' },
  { ch: '95', file: 'ten-thi-truong-95.json', id: 't95:0007', ma: '95069100', dk: 'Tập cơ tay' },
  { ch: '95', file: 'ten-thi-truong-95.json', id: 't95:0046', ma: '95069100', dk: 'Tập luyện thể dục' },
  { ch: '95', file: 'ten-thi-truong-95.json', id: 't95:0085', ma: '95069100', dk: 'Dụng cụ đạp xe tập thể dục tại chỗ' },
  { ch: '95', file: 'ten-thi-truong-95.json', id: 't95:0087', ma: '95069100', dk: 'tập thể dục tại chỗ, không di chuyển' },
  { ch: '42', file: 'ten-thi-truong-trong-tai-42.json', id: 't42:0015', ma: '42022220', dk: 'chất liệu: Vật liệu dệt' },
  { ch: '96', file: 'ten-thi-truong-trong-tai-96.json', id: 't96:0091', ma: '96159013', dk: 'chất liệu: nhựa PVC ; công dụng: ghim cài tóc trang trí' },
  { ch: '96', file: 'ten-thi-truong-trong-tai-96.json', id: 't96:0098', ma: '96159012', dk: 'chất liệu: thép ; công dụng: Trang trí tóc' },
];

for (const m of MUC_DIEU_KIEN) {
  const e = byNguon.get(`${m.ch}|thi-truong:${m.id}`);
  const arr = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, m.file), 'utf8'));
  const src = arr.find((x) => x.id === m.id);
  const okSrc = Boolean(src && src.ma === m.ma && src.dieuKienTuMoTa === m.dk && Array.isArray(src.giaDinh) && src.giaDinh.includes(m.dk));
  const okEnt = Boolean(e && e.chot?.ma === m.ma && (e.thuoc || []).some((t) => t.dieuKien === m.dk));
  can(okSrc && okEnt, `${m.id} (Ch.${m.ch}) giữ mã ${m.ma} và mang giả định mô tả`);
}

// 4. Kiểm 2 mục dieuKienTuMoTa === null đã chuyển sang can-hoi (t03:0009, t90:0172)
const MUC_NULL = [
  { ch: '03', id: 't03:0009', chotCuFile: 'ten-thi-truong-03.json', canHoiFile: 'ten-thi-truong-can-hoi-03.json' },
  { ch: '90', id: 't90:0172', chotCuFile: 'ten-thi-truong-trong-tai-90.json', canHoiFile: 'ten-thi-truong-can-hoi-90.json' },
];

for (const m of MUC_NULL) {
  const cu = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, m.chotCuFile), 'utf8'));
  const ch = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, m.canHoiFile), 'utf8'));
  const khongConTrongChot = !cu.some((x) => x.id === m.id);
  const coTrongCanHoi = ch.some((x) => x.id === m.id);
  const e = byNguon.get(`${m.ch}|thi-truong:${m.id}`);
  const okEnt = Boolean(
    e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null
    && Array.isArray(e.hoiKhach?.cauHoi) && e.hoiKhach.cauHoi.length > 0
    && Array.isArray(e.hoiKhach?.canCuCau) && e.hoiKhach.canCuCau.length === e.hoiKhach.cauHoi.length,
  );
  can(khongConTrongChot && coTrongCanHoi && okEnt, `${m.id} (Ch.${m.ch}) đã chuyển sang ${m.canHoiFile} và dựng thành TEN_THI_TRUONG_CAN_HOI`);
}

// 5. Mọi canCuCau trên 9 chương đều đọc được chu(id) và ghim nguyên văn
let hongGhim = 0;
for (const ch of CHUONG_MUC_TIEU) {
  for (const e of ttTheoChuong.get(ch)) {
    if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
    for (const cc of e.hoiKhach?.canCuCau || []) {
      for (const c of cc) {
        if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
      }
    }
  }
}
can(hongGhim === 0, `Mọi trích dẫn canCuCau trên 9 chương đều ghim nguyên văn được (lỗi=${hongGhim})`);

// 6. Không sinh tệp chỉ mục vector *.e5.json trên các chương thuộc đợt 2
const dsE5 = CHUONG_MUC_TIEU.filter((ch) => fs.existsSync(path.join(GOC, 'data', 'thuc-the', `${ch}.e5.json`)));
can(dsE5.length === 0, `Không có tệp *.e5.json trên 9 chương mục tiêu (thực tế=${dsE5.length})`);

console.log(`kiem-soat-chot-dot2-03-82-95-le: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
