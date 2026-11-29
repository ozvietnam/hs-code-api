// lib/tri-thuc/chi-muc.js — Móng v2, hướng A: TÌM CHỮ TRÊN CÂU LUẬT bằng SQLite FTS5 (node:sqlite, Node 22, không thư viện ngoài).
// Học từ oz-cortex (FTS5 làm hạt giống) nhưng: tìm theo CỤM trước (giữ dấu tiếng Việt), rồi mới nới; mỗi kết quả có lớp và kiểu khớp.
// Nguồn: mọi câu trong data/luat-goc (qua ghim-toa-do). WCO là bản quét → lớp HUONG_DAN_OCR, xếp sau luật gốc.
// Không tờ khai, không tiền lệ, không từ điển tên thương mại, không LLM.
'use strict';
const { nap } = require('./ghim-toa-do');

let DB = null;
const LOP_KHO = { bieu: 'LUAT', chuong: 'LUAT', phan: 'LUAT', gir: 'LUAT', 'pn': 'HUONG_DAN', nhom: 'HUONG_DAN', sen: 'HUONG_DAN', wco: 'HUONG_DAN_OCR', tb: 'TIEN_LE' };
const BO_KHO = new Set(['tb']); // thông báo phân loại: chỉ đối chiếu cuối (hướng F), không làm cửa vào

function khoCua(id) { return id.split(':')[0]; }

function dung() {
  if (DB) return DB;
  const { DatabaseSync } = require('node:sqlite');
  const k = nap(); const db = new DatabaseSync(':memory:');
  db.exec("CREATE VIRTUAL TABLE fts USING fts5(id UNINDEXED, nut UNINDEXED, kho UNINDEXED, chu, tokenize='unicode61 remove_diacritics 0')");
  const ins = db.prepare('INSERT INTO fts (id, nut, kho, chu) VALUES (?, ?, ?, ?)');
  db.exec('BEGIN');
  for (const [cid, c] of k.cau) {
    const kho = khoCua(cid); if (BO_KHO.has(kho)) continue;
    const v = k.van.get(c.nut); if (!v) continue;
    ins.run(cid, c.nut, kho, v.slice(c.tu, c.den));
  }
  db.exec('COMMIT');
  DB = db; return DB;
}

const cumFts = (s) => '"' + String(s).replace(/"/g, ' ').trim() + '"';
const tuFts = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 2).map((t) => '"' + t + '"');

/**
 * timCau(cum): tìm câu luật nhắc tới cụm tên hàng.
 * Thứ tự: (1) khớp đúng CỤM; (2) chỉ khi (1) rỗng: mọi từ cùng nằm trong một câu (AND), đánh dấu kieuKhop='RAI_TU'.
 * Trả [{id (câu), nut, kho, lop, kieuKhop, chu}], luật gốc trước, OCR sau.
 */
function timCau(cum, { gioiHan = 20 } = {}) {
  const db = dung(); const q = String(cum || '').normalize('NFC').trim();
  if (q.length < 2) return [];
  const chay = (bieuThuc, kieu) => {
    try { return db.prepare('SELECT id, nut, kho, chu FROM fts WHERE fts MATCH ? ORDER BY rank LIMIT ?').all(bieuThuc, gioiHan).map((r) => ({ ...r, lop: LOP_KHO[r.kho] || 'HUONG_DAN', kieuKhop: kieu })); }
    catch { return []; }
  };
  let ra = chay(cumFts(q), 'CUM');
  if (!ra.length) { const t = tuFts(q); if (t.length) ra = chay(t.join(' AND '), 'RAI_TU'); }
  const thu = { LUAT: 0, HUONG_DAN: 1, HUONG_DAN_OCR: 2 };
  return ra.sort((a, b) => (thu[a.lop] ?? 3) - (thu[b.lop] ?? 3));
}

function datLai() { DB = null; }
module.exports = { dung, timCau, datLai };
