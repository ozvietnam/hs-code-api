#!/usr/bin/env node
// Chọn LÔ phán quyết để GPU đọc (doc-phan-quyet-2.mjs) theo danh sách HS 6 số ưu tiên (CEO 17/12: ưu tiên "Loại khác" + mã hay
// dùng). Tất định, không LLM. Lấy theo VÒNG: vòng 1 mỗi HS6 một văn bản theo thứ tự ưu tiên, vòng 2 văn bản thứ hai… để lô phủ
// được nhiều mã trước. Chỉ lấy phán quyết CÒN HIỆU LỰC, từ ngày --tu-ngay (mặc định 2017: HS 2017/2022 khớp 6 số với biểu VN).
//   CROSS: data/phan-quyet/cross-en/<chương>.jsonl.gz (cross-loc.mjs). EBTI: data/phan-quyet/ebti-en/<chương>.jsonl.gz.
//   Danh sách ưu tiên: JSON { ma: [{ hs6, bac, ... }] } hoặc mảng chuỗi HS6, theo thứ tự ưu tiên (tệp nội bộ, KHÔNG commit).
// Dùng: node scripts/phan-quyet/chon-lo.mjs --uu-tien=<json> [--cross=<thư mục>] [--ebti=<thư mục>] [--so=1000] [--moi-hs6=3]
//       [--tu-ngay=2017-01-01] [--bo-qua=<vao.jsonl(.gz) đã đọc>] --ra=<vao-lo.jsonl.gz>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { docJsonl, laTepChinh, laTiengAnh, soDuong } from './chung-doc.mjs';
import { dongEbti } from './lap-vao-doc.mjs';

const docGz = (dir) => (dir && fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d{2}\.jsonl\.gz$/.test(f)).sort()
  .flatMap((f) => zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))) : []);

export function dongCrossCongKhai(x) {
  return { id: `CROSS:${x.so}`, nguon: 'CROSS', so: x.so, ngay: x.ngay, maGoc: x.cacMa[0], hs6: x.hs6, van: x.van };
}

/** Ứng viên theo HS6: CROSS (còn hiệu lực, đủ mới) trước, mới nhất trước; rồi EBTI (tiếng Anh, có lý do, HS 2017/2022). */
export function gomUngVien({ cross = [], ebti = [], tuNgay = '2017-01-01', boQua = new Set() }) {
  const theo = new Map();
  const them = (hs6, d) => { if (!theo.has(hs6)) theo.set(hs6, []); theo.get(hs6).push(d); };
  const c = cross.filter((x) => !x.biThuHoi && String(x.ngay || '') >= tuNgay && /^\d{6}$/.test(x.hs6) && !boQua.has(`CROSS:${x.so}`))
    .sort((a, b) => (a.ngay < b.ngay ? 1 : a.ngay > b.ngay ? -1 : a.so < b.so ? 1 : -1));
  for (const x of c) them(x.hs6, dongCrossCongKhai(x));
  const e = ebti.filter((x) => /^HS20(17|22)$/.test(x.hsBan || '') && x.lyDo && x.lyDo.length >= 150 && laTiengAnh(x.lyDo)
    && (laTiengAnh(x.moTa) || laTiengAnh(`${x.moTa} ${x.lyDo}`)) && !boQua.has(`EBTI:${x.so}`))
    .sort((a, b) => (a.so < b.so ? -1 : 1));
  for (const x of e) them(x.hs6, dongEbti(x));
  return theo;
}

/** Danh sách ưu tiên → mảng HS6 theo thứ tự (bỏ trùng). */
export function docUuTien(j) {
  const ds = Array.isArray(j) ? j : Array.isArray(j?.ma) ? j.ma : [];
  return [...new Set(ds.map((x) => (typeof x === 'string' ? x : x?.hs6)).map((x) => String(x || '').replace(/\D/g, '')).filter((x) => x.length === 6))];
}

export function chonLo({ uuTien, theo, so = 1000, moiHs6 = 3 }) {
  const ra = [];
  for (let vong = 0; vong < moiHs6 && ra.length < so; vong += 1) {
    for (const h of uuTien) {
      if (ra.length >= so) break;
      const d = (theo.get(h) || [])[vong];
      if (d) ra.push(d);
    }
  }
  return ra;
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  if (typeof t['uu-tien'] !== 'string' || typeof t.ra !== 'string') { console.error('Dùng: --uu-tien=<json> [--cross=..] [--ebti=..] [--so=1000] [--moi-hs6=3] [--tu-ngay=2017-01-01] [--bo-qua=..] --ra=<.jsonl.gz>'); process.exit(2); }
  let so; let moiHs6;
  try { so = soDuong(t.so, '--so', 1000); moiHs6 = soDuong(t['moi-hs6'], '--moi-hs6', 3); } catch (e) { console.error(e.message); process.exit(2); }
  const tuNgay = typeof t['tu-ngay'] === 'string' ? t['tu-ngay'] : '2017-01-01';
  const uuTien = docUuTien(JSON.parse(fs.readFileSync(t['uu-tien'], 'utf8')));
  const boQua = new Set(typeof t['bo-qua'] === 'string' ? docJsonl(t['bo-qua']).map((x) => x.id) : []);
  const theo = gomUngVien({ cross: docGz(t.cross), ebti: docGz(t.ebti), tuNgay, boQua });
  const ra = chonLo({ uuTien, theo, so, moiHs6 });
  fs.writeFileSync(t.ra, zlib.gzipSync(ra.map((d) => JSON.stringify(d)).join('\n') + '\n', { level: 9 }));
  const phu = new Set(ra.map((d) => d.hs6));
  const coUngVien = uuTien.filter((h) => theo.has(h)).length;
  console.log(JSON.stringify({ ghi: ra.length, CROSS: ra.filter((d) => d.nguon === 'CROSS').length, EBTI: ra.filter((d) => d.nguon === 'EBTI').length,
    hs6Phu: phu.size, hs6UuTien: uuTien.length, hs6CoUngVien: coUngVien, boQua: boQua.size }));
}
