// lib/tri-thuc/ho-so-doc.js — Móng v2 khâu 2 (M-87): đọc hồ sơ "đọc một lần" (data/ho-so-ma/doc-mot-lan/<CC>/) cho gói chọn
// dòng con: điểm mơ hồ (diem-mo-ho.jsonl), điều kiện và giải chồng (dieu-kien.jsonl) gắn với nút.
// Chỉ đọc và gom theo nút; không suy luận thay LLM. Chữ luật đưa vào gói đọc lại theo toạ độ (ghim-toa-do), không lấy lời người đọc làm luật.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const GOC = path.join(__dirname, '..', '..', 'data', 'ho-so-ma', 'doc-mot-lan');
const CACHE = new Map();

function docJsonl(tep) {
  if (!fs.existsSync(tep)) return [];
  const ra = [];
  for (const dong of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!dong.trim()) continue;
    try { ra.push(JSON.parse(dong)); } catch { /* bỏ dòng hỏng */ }
  }
  return ra;
}

/** Hồ sơ đọc một lần của một Chương, gom theo nút: { moHo, dieuKien, giaiChong } (Map nút → danh sách). Chương chưa đọc → Map rỗng. */
function hoSoChuong(chuong) {
  const cc = String(chuong).slice(0, 2);
  if (CACHE.has(cc)) return CACHE.get(cc);
  const gom = (ds, loc) => { const m = new Map(); for (const o of ds) { if (!o || !o.nut || !loc(o)) continue; if (!m.has(o.nut)) m.set(o.nut, []); m.get(o.nut).push(o); } return m; };
  const dk = docJsonl(path.join(GOC, cc, 'dieu-kien.jsonl'));
  const ra = {
    moHo: gom(docJsonl(path.join(GOC, cc, 'diem-mo-ho.jsonl')), () => true),
    dieuKien: gom(dk, (o) => o.loai === 'DIEU_KIEN' && o.cauHoi),
    giaiChong: gom(dk, (o) => o.loai === 'GIAI_CHONG' && Array.isArray(o.cap)),
  };
  CACHE.set(cc, ra);
  return ra;
}

/** Hồ sơ cho gói chọn con của nút bieu:<mã>: điểm mơ hồ và giải chồng đặt TẠI nút (tranh chấp giữa các dòng con), điều kiện của từng dòng con. */
function hoSoNut(nutId, conIds = []) {
  const ma = (/^bieu:(\d{2,10}(?::td\d+)*)$/.exec(String(nutId)) || [])[1];
  if (!ma) return { moHo: [], giaiChong: [], dieuKien: new Map() };
  const h = hoSoChuong(ma.slice(0, 2));
  const dieuKien = new Map();
  for (const c of conIds) if (h.dieuKien.has(c)) dieuKien.set(c, h.dieuKien.get(c));
  return { moHo: h.moHo.get(nutId) || [], giaiChong: h.giaiChong.get(nutId) || [], dieuKien };
}

function datLai() { CACHE.clear(); }

module.exports = { hoSoChuong, hoSoNut, datLai };
