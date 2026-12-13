#!/usr/bin/env node
// scripts/tri-thuc/gom-so-vong.mjs — Vòng học tự động, nhịp 2 "GOM" (#2988). Ngoại tuyến, 0 LLM, không mạng.
//
// Đọc sổ vòng (so-vong.jsonl do lib/tri-thuc/so-vong.js ghi khi bật HS_SO_VONG), phản hồi sửa mã (feedback.jsonl),
// ca đã soát tay (ca-da-soat.jsonl) và sổ bóng 5 đạo Cloudflare (hang-cho-bong-5-dao.jsonl), ghi ra:
//   <ra>/vao-ngu-dem.jsonl         : đầu vào cho lò Ngủ đêm, mỗi dòng { id, tenHang, goiYChuyenGia? }, đã ẩn danh;
//   <ra>/bang-lo-hong.json         : kho đang thiếu gì nhiều nhất (tín hiệu, chương, mô tả thiếu cầu nối, câu hỏi thường hỏi);
//   <ra>/da-xac-nhan-bo-tro.jsonl  : các bản ghi BO_TRO (0 ghi đè M-82) đã qua thuNhanCaDaSoat (chỉ tạo khi có bản ghi).
// KHÔNG ghi vào data/thuc-the/, không đúc gì: việc đúc do lò Ngủ đêm và cổng của nó quyết.
//
// Dùng:
//   node scripts/tri-thuc/gom-so-vong.mjs [--vao <so-vong.jsonl>] [--phan-hoi <feedback.jsonl>]
//     [--ca-da-soat <ca-da-soat.jsonl>] [--bong-cf <hang-cho-bong-5-dao.jsonl>] [--ra <thu-muc>] [--tu YYYY-MM-DD]
// Bước sau:  node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao <ra>/vao-ngu-dem.jsonl --ra <thu-muc-ngoai-repo>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { dataPath } = require('../../lib/data-paths');
const { docSoVong, TEN_TEP } = require('../../lib/tri-thuc/so-vong');
const { gomSoVong } = require('../../lib/tri-thuc/gom-so-vong');

const thamSo = (ten, mac) => { const i = process.argv.indexOf(ten); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : mac; };
const docJsonl = (tep) => {
  const ra = [];
  if (!tep || !fs.existsSync(tep)) return ra;
  for (const d of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!d.trim()) continue;
    try { ra.push(JSON.parse(d)); } catch { /* bỏ dòng hỏng */ }
  }
  return ra;
};

const tepVao = thamSo('--vao', dataPath(TEN_TEP));
const tepPhanHoi = thamSo('--phan-hoi', dataPath('feedback.jsonl'));
const tepCaDaSoat = thamSo('--ca-da-soat', dataPath('tri-thuc', 'ca-da-soat.jsonl'));
const tepBongCf = thamSo('--bong-cf', dataPath('tri-thuc', 'hang-cho-bong-5-dao.jsonl'));
const tu = thamSo('--tu', null);
const ngay = new Date().toISOString().slice(0, 10);
const thuMucRa = thamSo('--ra', dataPath('vong-hoc', ngay));
if (tu && !/^\d{4}-\d{2}-\d{2}$/.test(tu)) { console.error('--tu phải có dạng YYYY-MM-DD'); process.exit(2); }

let dong = docSoVong(tepVao);
if (tu) dong = dong.filter((d) => String(d.ts || '') >= tu);
const phanHoi = docJsonl(tepPhanHoi);
const caDaSoat = docJsonl(tepCaDaSoat);
const bong5Dao = docJsonl(tepBongCf);

const r = gomSoVong(dong, { phanHoi, caDaSoat, bong5Dao, ngay });
fs.mkdirSync(thuMucRa, { recursive: true });
const tepNguDem = path.join(thuMucRa, 'vao-ngu-dem.jsonl');
fs.writeFileSync(tepNguDem, r.hangChoNguDem.map((x) => JSON.stringify(x)).join('\n') + (r.hangChoNguDem.length ? '\n' : ''));
fs.writeFileSync(path.join(thuMucRa, 'bang-lo-hong.json'), `${JSON.stringify({ ngay, tu, thongKe: r.thongKe, ...r.bangLoHong }, null, 1)}\n`);
let tepDaXacNhan = null;
if (r.hangDaXacNhan.length > 0) {
  tepDaXacNhan = path.join(thuMucRa, 'da-xac-nhan-bo-tro.jsonl');
  fs.writeFileSync(tepDaXacNhan, `${r.hangDaXacNhan.map((x) => JSON.stringify(x)).join('\n')}\n`);
}

console.log(JSON.stringify({
  soVong: r.thongKe.soVong,
  coChu: r.thongKe.coChu,
  khongChu: r.thongKe.khongChu,
  moTaKhacNhau: r.thongKe.moTaKhacNhau,
  tuPhanHoi: r.thongKe.tuPhanHoi,
  noiTheoMaLuot: r.thongKe.noiTheoMaLuot,
  caDaSoatDat: r.thongKe.caDaSoatDat,
  caDaSoatTuChoi: r.thongKe.caDaSoatTuChoi,
  tuBong5Dao: r.thongKe.tuBong5Dao,
  daXacNhanBoTro: r.hangDaXacNhan.length,
  vaoNguDem: r.hangChoNguDem.length,
  theoTinHieu: r.bangLoHong.theoTinHieu,
}));
console.log(`đã ghi ${tepNguDem}, bang-lo-hong.json${tepDaXacNhan ? ' và da-xac-nhan-bo-tro.jsonl' : ''}`);
console.log(`bước sau: node --no-warnings scripts/tri-thuc/ngu-dem.mjs --vao ${tepNguDem} --ra <thư mục ngoài repo>`);
