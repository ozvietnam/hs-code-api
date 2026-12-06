#!/usr/bin/env node
// scripts/kiem-mui-khoan-lo2.mjs — Kiểm chứng 2 tài liệu K3: mọi id luật trong backtick tồn tại trong ghim-toa-do, 0 phần trăm, 0 dữ liệu mật, 0 cờ HS_* lạ.
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu, cheThongTin } = require('../lib/tri-thuc/ghim-toa-do.js');

const TAI_LIEU = [
  'docs/mui-khoan/cum-erp-8481-8538-4016.md',
  'docs/van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md',
];

const bangCoRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/luat/bang-co.json'), 'utf8'));
const dsCo = new Set((Array.isArray(bangCoRaw.co) ? bangCoRaw.co : Object.keys(bangCoRaw.co || {})).map((c) => c.ten || c));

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

const PHAN_TRAM = String.fromCharCode(37);
can(!fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').includes(PHAN_TRAM), 'scripts/kiem-mui-khoan-lo2.mjs: 0 ký tự phần trăm');

for (const rel of TAI_LIEU) {
  const abs = path.join(GOC, rel);
  const txt = fs.readFileSync(abs, 'utf8');

  can(!txt.includes(PHAN_TRAM), `${rel}: 0 ký tự phần trăm`);
  can(cheThongTin(txt) === txt, `${rel}: 0 thông tin riêng tư (cheThongTin bất biến)`);

  // Kiểm tra mọi cờ HS_* nhắc tới phải có trong bang-co.json
  const coNhac = [...new Set([...txt.matchAll(/\bHS_[A-Z0-9_]+\b/g)].map((m) => m[0]))];
  const coLa = coNhac.filter((c) => !dsCo.has(c));
  can(coLa.length === 0, `${rel}: mọi cờ HS_* (${coNhac.join(', ')}) đều có trong bang-co.json (lạ=${coLa.length})`);

  // Kiểm tra mọi id câu/nút luật đầy đủ trong backtick đều tồn tại trong chu(id)
  const idMatches = [...new Set([...txt.matchAll(/`((?:phan|chuong|nhom|bieu|sen|wco):[A-Za-z0-9_.:#-]+)`/g)].map((m) => m[1]))]
    .filter((id) => !id.endsWith(':')); // bỏ tiền tố minh họa như bieu: hay nhom:
  const idHong = idMatches.filter((id) => chu(id) == null);
  can(idMatches.length > 0 && idHong.length === 0, `${rel}: toàn bộ ${idMatches.length} id luật trích đều tồn tại trong chu(id) (hỏng=${idHong.join(',')})`);
}

// Kiểm tra chéo câu trích nguyên văn bắt buộc có mặt trong docs/mui-khoan/cum-erp-8481-8538-4016.md
const cumDoc = fs.readFileSync(path.join(GOC, 'docs/mui-khoan/cum-erp-8481-8538-4016.md'), 'utf8');
for (const reqId of ['chuong:39:cg:2:s', 'phan:XVI:cg:1:a', 'phan:XVI:cg:2:a', 'phan:XVI:cg:2:b', 'bieu:8537', 'bieu:8538', 'nhom:2309:ct:41']) {
  const nguyenVan = chu(reqId);
  can(Boolean(nguyenVan && cumDoc.includes(nguyenVan)), `docs/mui-khoan chứa nguyên văn của ${reqId}`);
}

console.log(`kiem-mui-khoan-lo2: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
