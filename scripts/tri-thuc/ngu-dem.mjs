#!/usr/bin/env node
// scripts/tri-thuc/ngu-dem.mjs — CLI chạy lô ban đêm ("Ngủ đêm", GĐ 4 Móng v2, ADR-0013 §3–4).
// Ngoại tuyến 100%, không LLM, không mạng, không ghi đè data/thuc-the/*.jsonl.
// Dùng:
//   node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao <tep.jsonl> [--ra <thu-muc>] [--ngay YYYY-MM-DD] [--gioi-han N]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chayNguDem } = require('../../lib/tri-thuc/ngu-dem.js');

const arg = (ten, mac = null) => {
  const i = process.argv.indexOf(ten);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : mac;
};

const tepVao = arg('--vao');
if (!tepVao) {
  console.error('Thiếu --vao <tep.jsonl> (mỗi dòng: {id, tenHang, goiYChuyenGia?})');
  process.exit(2);
}

const thuMucRa = arg('--ra');
const ngay = arg('--ngay', new Date().toISOString().slice(0, 10));
const gioiHanRaw = arg('--gioi-han');
const gioiHan = gioiHanRaw ? Math.max(1, Number(gioiHanRaw) || Infinity) : Infinity;
const thuMucThucThe = arg('--thu-muc-thuc-the') || undefined;
const thuMucNguon = arg('--thu-muc-nguon') || undefined;

const kq = await chayNguDem({ tepVao, ngay, gioiHan, thuMucThucThe, thuMucNguon });

let tepRa = null;
if (thuMucRa) {
  fs.mkdirSync(thuMucRa, { recursive: true });
  const tepBoSung = path.join(thuMucRa, 'bo-sung-ngu-dem.jsonl');
  const tepHangCho = path.join(thuMucRa, 'hang-cho-ngu-dem.jsonl');
  const tepTomTat = path.join(thuMucRa, 'tom-tat-ngu-dem.json');
  fs.writeFileSync(tepBoSung, kq.boSung.map((x) => JSON.stringify(x)).join('\n') + (kq.boSung.length ? '\n' : ''));
  fs.writeFileSync(tepHangCho, kq.hangCho.map((x) => JSON.stringify(x)).join('\n') + (kq.hangCho.length ? '\n' : ''));
  fs.writeFileSync(tepTomTat, JSON.stringify(kq.tomTat, null, 2) + '\n');
  tepRa = { tepBoSung, tepHangCho, tepTomTat };
}

const { tongTen, soChotBoSung, soVaoHangCho, soGhiDeKetLuan } = kq.tomTat;
console.log(JSON.stringify({ tomTat: kq.tomTat, batBien: kq.batBien, tepRa }, null, 2));
console.log(`Ngủ đêm: ${tongTen} tên · ${soChotBoSung} chốt bổ sung · ${soVaoHangCho} vào hàng chờ · ${soGhiDeKetLuan} tên ghi đè kết luận của người đọc`);
