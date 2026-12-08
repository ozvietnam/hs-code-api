#!/usr/bin/env node
// scripts/tri-thuc/ngu-dem.mjs — CLI chạy lô ban đêm ("Ngủ đêm", GĐ 4 Móng v2, ADR-0013 §3–4).
// Ngoại tuyến 100 phần trăm, không LLM, không mạng, không ghi đè data/thuc-the/*.jsonl.
// Dùng:
//   node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao <tep.jsonl> [--ra <thu-muc>] [--ngay YYYY-MM-DD] [--gioi-han N] [--duc-tu-dien-chuan]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chayNguDem } = require('../../lib/tri-thuc/ngu-dem.js');

const argv = process.argv.slice(2);
const NGAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const layThamSo = (ten, mac = null) => {
  const eq = argv.find((a) => a.startsWith(`${ten}=`));
  if (eq !== undefined) return eq.slice(ten.length + 1).trim();
  const i = argv.indexOf(ten);
  if (i >= 0) {
    const ke = argv[i + 1];
    if (!ke || ke.startsWith('--')) return '';
    return ke.trim();
  }
  return mac;
};

const tepVao = layThamSo('--vao');
if (!tepVao) {
  console.error('Thiếu --vao <tep.jsonl> (mỗi dòng: {id, tenHang, goiYChuyenGia?})');
  process.exit(2);
}

const thuMucRa = layThamSo('--ra');
if (thuMucRa === '') {
  console.error('Lỗi: --ra phải chỉ rõ đường dẫn thư mục đầu ra');
  process.exit(2);
}

const ngay = layThamSo('--ngay', new Date().toISOString().slice(0, 10));
if (!NGAY_RE.test(ngay)) {
  console.error('Lỗi: --ngay phải có định dạng YYYY-MM-DD');
  process.exit(2);
}

const gioiHanRaw = layThamSo('--gioi-han');
let gioiHan = Infinity;
if (gioiHanRaw !== null) {
  if (!/^[1-9]\d*$/.test(gioiHanRaw)) {
    console.error('Lỗi: --gioi-han phải là số nguyên dương');
    process.exit(2);
  }
  gioiHan = Number(gioiHanRaw);
}

const thuMucThucThe = layThamSo('--thu-muc-thuc-the') || undefined;
const thuMucNguon = layThamSo('--thu-muc-nguon') || undefined;
const thuMucLuat = layThamSo('--thu-muc-luat') || undefined;
const ducTuDienChuan = argv.includes('--duc-tu-dien-chuan');

const kq = await chayNguDem({
  tepVao,
  ngay,
  gioiHan,
  thuMucThucThe,
  thuMucNguon,
  thuMucLuat,
  ducTuDienChuan,
});

let tepRa = null;
if (thuMucRa) {
  fs.mkdirSync(thuMucRa, { recursive: true });
  const tepBoSung = path.join(thuMucRa, 'bo-sung-ngu-dem.jsonl');
  const tepHangCho = path.join(thuMucRa, 'hang-cho-ngu-dem.jsonl');
  const tepTomTat = path.join(thuMucRa, 'tom-tat-ngu-dem.json');
  fs.writeFileSync(tepBoSung, kq.boSung.map((x) => JSON.stringify(x)).join('\n') + (kq.boSung.length ? '\n' : ''), 'utf8');
  fs.writeFileSync(tepHangCho, kq.hangCho.map((x) => JSON.stringify(x)).join('\n') + (kq.hangCho.length ? '\n' : ''), 'utf8');
  fs.writeFileSync(tepTomTat, JSON.stringify(kq.tomTat, null, 2) + '\n', 'utf8');
  tepRa = { tepBoSung, tepHangCho, tepTomTat };

  if (ducTuDienChuan && kq.tuDienChuan) {
    const tepTuDienChuan = path.join(thuMucRa, 'tu-dien-chuan-ngu-dem.jsonl');
    const tepTuChoiTuDienChuan = path.join(thuMucRa, 'tu-choi-tu-dien-chuan.jsonl');
    const dsMucChuan = (kq.tuDienChuan.daDuc || []).map((x) => x.mucChuan).filter(Boolean);
    const dsTuChoi = kq.tuDienChuan.tuChoi || [];
    fs.writeFileSync(tepTuDienChuan, dsMucChuan.map((x) => JSON.stringify(x)).join('\n') + (dsMucChuan.length ? '\n' : ''), 'utf8');
    fs.writeFileSync(tepTuChoiTuDienChuan, dsTuChoi.map((x) => JSON.stringify(x)).join('\n') + (dsTuChoi.length ? '\n' : ''), 'utf8');
    tepRa.tepTuDienChuan = tepTuDienChuan;
    tepRa.tepTuChoiTuDienChuan = tepTuChoiTuDienChuan;
  }
}

const { tongTen, soChotBoSung, soVaoHangCho, soGhiDeKetLuan } = kq.tomTat;
console.log(JSON.stringify({ tomTat: kq.tomTat, batBien: kq.batBien, tepRa }, null, 2));
const phanTuDienChuan = ducTuDienChuan && kq.tuDienChuan
  ? ` · ${kq.tomTat.soDucTuDienChuan} đúc từ điển chuẩn · ${kq.tomTat.soTuChoiTuDienChuan} từ chối đúc`
  : '';
console.log(`Ngủ đêm: ${tongTen} tên · ${soChotBoSung} chốt bổ sung · ${soVaoHangCho} vào hàng chờ · ${soGhiDeKetLuan} tên ghi đè kết luận của người đọc${phanTuDienChuan}`);
