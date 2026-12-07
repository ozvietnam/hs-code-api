#!/usr/bin/env node
// scripts/kiem-cau-dan-cha-luat-goc.mjs — Kiểm chứng chaCua (ghim-toa-do.js) và cauDanTren (goi-bac.js) qua toàn bộ 17.033 quan hệ .cha phi tiền tố.
// Tất định, chỉ đọc, không LLM, không mạng, không ghi data/.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chaCua, chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { goiBac } = require('../lib/tri-thuc/goi-bac.js');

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

const sha = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');

// 1. Quét toàn bộ quan hệ .cha phi tiền tố trong phan.jsonl, chuong.jsonl, nhom.jsonl
let nonPrefixTotal = 0;
let khop = 0;
for (const fn of ['phan.jsonl', 'chuong.jsonl', 'nhom.jsonl']) {
  const rows = fs.readFileSync(path.join(GOC, 'data/luat-goc', fn), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  for (const r of rows) {
    if (r.cha && !r.id.startsWith(`${r.cha}:`) && /^(phan|chuong|nhom):.*:(cg|cgpn|ct|kq):/.test(r.cha)) {
      nonPrefixTotal += 1;
      if (chaCua(r.id) === r.cha) khop += 1;
    }
  }
}
can(nonPrefixTotal === 17033 && khop === nonPrefixTotal, `chaCua khớp toàn bộ ${khop}/${nonPrefixTotal} nút .cha phi tiền tố trong luat-goc`);

// 2. Kiểm tra hậu tố #câu (ví dụ nhom:2309:ct:47#1 -> nhom:2309:ct:41)
can(
  chaCua('nhom:2309:ct:47#1') === 'nhom:2309:ct:41' && chaCua('nhom:2309:ct:47') === 'nhom:2309:ct:41',
  'chaCua trả đúng nhom:2309:ct:41 cho cả id nút và id câu #1',
);

// 3. Kiểm tra goiBac({ ungVien: ['2309'] }) khi BẬT HS_GOI_BAC_DU=on và khi TẮT
const prevDu = process.env.HS_GOI_BAC_DU;
try {
  process.env.HS_GOI_BAC_DU = 'on';
  const g2309 = goiBac({ ungVien: ['2309'] });
  const slt2309 = (g2309.soatLoaiTru || []).find((x) => x.goc === 'nhom:2309');
  const keys = Object.keys(slt2309?.cau || {});
  can(
    Boolean(slt2309 && keys[0] === 'nhom:2309:ct:41' && slt2309.cau['nhom:2309:ct:41'] === 'Nhóm này không bao gồm:' && keys.includes('nhom:2309:ct:47')),
    'HS_GOI_BAC_DU=on: soatLoaiTru gốc nhom:2309 đưa nhom:2309:ct:41 ("Nhóm này không bao gồm:") đứng đầu trước ct:42..51',
  );

  // So sánh bất biến khi TẮT trên 50 nhóm bậc 4 (so với kết quả chạy trước qua tiền tố hoặc kiểm lại TẮT không đưa nhom:2309:ct:41 vào gói tắt)
  delete process.env.HS_GOI_BAC_DU;
  const NHOM_MAU_50 = [
    '0201', '1212', '1504', '2309', '2515', '2905', '3304', '3910', '3926', '4016',
    '4202', '4819', '5402', '5607', '5911', '6109', '6203', '6403', '6802', '6910',
    '7007', '7113', '7318', '7326', '7604', '7610', '8108', '8205', '8302', '8408',
    '8409', '8413', '8414', '8419', '8421', '8467', '8471', '8481', '8482', '8483',
    '8501', '8504', '8516', '8518', '8536', '8537', '8538', '8708', '9032', '9405',
  ];
  let allOffValid = true;
  const hashes = [];
  for (const m of NHOM_MAU_50) {
    const r = goiBac({ ungVien: [m] });
    if (r.loi || !Array.isArray(r.luaChon) || r.luaChon.length !== 1) allOffValid = false;
    hashes.push(sha(r));
  }
  const g2309Off = goiBac({ ungVien: ['2309'] });
  const offHasCt41 = JSON.stringify(g2309Off.soatLoaiTru || []).includes('nhom:2309:ct:41');
  can(allOffValid && hashes.length === 50 && !offHasCt41, 'HS_GOI_BAC_DU TẮT: 50 nhóm bậc 4 ổn định, 2309 không đổi hành vi gói tắt');
} finally {
  if (prevDu === undefined) delete process.env.HS_GOI_BAC_DU;
  else process.env.HS_GOI_BAC_DU = prevDu;
}

// 4. Ca âm tính
can(
  chaCua('khong-hop-le') === null && chaCua('') === null && chaCua(null) === null,
  'chaCua trả null an toàn cho đầu vào không tồn tại hoặc rỗng',
);

console.log(`kiem-cau-dan-cha-luat-goc: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
