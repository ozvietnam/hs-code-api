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
  // Bảng từ vựng của chỉ mục (số câu chứa từng từ): bỏ nhanh cụm con có từ không hề xuất hiện trong luật.
  db.exec("CREATE VIRTUAL TABLE tu_vung USING fts5vocab(fts, 'row')");
  const tuVung = new Map();
  for (const r of db.prepare('SELECT term, doc FROM tu_vung').all()) tuVung.set(r.term, r.doc);
  Object.defineProperties(db, {
    soCau: { value: db.prepare('SELECT count(*) AS n FROM fts').get().n },
    _stmtChay: { value: db.prepare('SELECT id, nut, kho, chu FROM fts WHERE fts MATCH ? ORDER BY rank LIMIT ?') },
    _stmtDem: { value: db.prepare('SELECT count(*) AS n FROM fts WHERE fts MATCH ?') },
    _stmtLay: { value: db.prepare('SELECT id, nut, kho, chu, rank FROM fts WHERE fts MATCH ? ORDER BY rank LIMIT 50') },
    _tuVung: { value: tuVung },
    _demCumDem: { value: new Map() },
    _demCumLay: { value: new Map() },
    _demTimCau: { value: new Map() },
  });
  DB = db; return DB;
}

const TRAN_DEM_CUM_DEM = 4096;
const TRAN_DEM_CUM_LAY = 2048;
const TRAN_DEM_TIM_CAU = 512;
const KHOA_TUY_CHON = new Set(['moiCum', 'tiLePhoBien', 'tranCum']);

function ghiDem(map, khoa, giaTri, tran) {
  if (map.size >= tran && !map.has(khoa)) map.delete(map.keys().next().value);
  map.set(khoa, giaTri);
}

const saoKetQua = (ds) => ds.map((r) => ({ ...r }));

const cumFts = (s) => '"' + String(s).replace(/"/g, ' ').trim() + '"';
const tuFts = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 2).map((t) => '"' + t + '"');
const THU_LOP = { LUAT: 0, HUONG_DAN: 1, HUONG_DAN_OCR: 2 };
const thuLop = (r) => THU_LOP[r.lop] ?? 3;

// ---- M-87: cụm con của câu khách (bước 2 của timCau) ----
// Mảnh: cụm con KHÔNG vượt qua dấu câu (phẩy, chấm phẩy, ngoặc, chấm cuối câu…) — mỗi mảnh là một ý của mô tả.
const MANH = /[,;:()[\]{}!?|。，；：、（）“”"«»…]+|\.(?!\d)|\s[-–—/+]\s/u;
// Âm tiết = chuỗi chữ/số liền nhau, đúng như bộ tách unicode61 của chỉ mục.
const AM_TIET = /[\p{L}\p{N}\p{M}]+/gu;
// Âm tiết là số / kích thước ("400mm", "25x25", "2", "0.22mm" → "0","22mm"); đơn vị đo đứng riêng ("2 m", "400 x 20 mm")
// chỉ tính là kích thước khi đi cùng số. Đây là đơn vị đo, không phải từ khoá hàng hoá.
const laSo = (t) => /^\d[\d.,]*(?:[x×*]\d[\d.,]*)*\p{L}{0,4}$/u.test(t);
const laDonVi = (t) => /^(?:[x×*]|mm|cm|dm|m|km|µm|um|mg|g|kg|ml|l|w|kw|v|kv|a|ma|mah|hz|khz|mhz|ghz|inch|in|ft|pcs)$/u.test(t);
const laKichThuoc = (tu) => tu.some(laSo) && tu.every((t) => laSo(t) || laDonVi(t));

/** Các cụm con liên tiếp minAm..maxAm âm tiết, mỗi cụm nằm trong một mảnh; bỏ cụm toàn số/kích thước. */
function cacCumCon(q, { minAm = 2, maxAm = 6 } = {}) {
  const ra = []; let goc = 0;
  for (const manh of String(q).split(MANH)) {
    if (!manh) continue;
    const am = [...manh.matchAll(AM_TIET)].map((m) => ({ t: m[0].toLowerCase(), tu: m.index, den: m.index + m[0].length }));
    for (let n = Math.min(maxAm, am.length); n >= minAm; n -= 1) {
      for (let i = 0; i + n <= am.length; i += 1) {
        const doan = am.slice(i, i + n);
        if (laKichThuoc(doan.map((x) => x.t))) continue;
        ra.push({ tu: doan.map((x) => x.t), cumKhop: manh.slice(doan[0].tu, doan[n - 1].den), dau: goc + i, n });
      }
    }
    goc += am.length + 1;
  }
  // Dài trước (ưu tiên cụm dài), cùng độ dài theo thứ tự trong câu.
  return ra.sort((a, b) => (b.n - a.n) || (a.dau - b.dau));
}

// Trong một cụm: luật gốc trước; trong luật gốc, lời NHÓM 4 số (bieu:dddd) trước dòng 6/8 số và chú giải —
// ADR-0004 bậc 1 (Quy tắc 1 chọn nhóm 4 số) đọc lời nhóm trước; dòng "- - Loại tự dính:" đứng một mình không chọn được nhóm.
const hangDong = (r) => 10 * thuLop(r) + (/^bieu:\d{4}$/.test(r.nut) ? 0 : 1);

/**
 * Bước 2 của timCau: tìm từng cụm con như một CỤM (phrase) FTS5. Không bao giờ tách lẻ từ đơn (ADR-0005).
 * - Cụm con nằm trọn trong cụm dài hơn đã khớp (hoặc đã bị loại vì quá phổ biến) thì bỏ: chỉ giữ khớp dài nhất.
 * - Cụm có mặt trong hơn `tiLePhoBien` số câu luật (mặc định 1% ≈ 690 câu: "dùng để", "không có", "loại khác")
 *   quá chung để làm mỏ neo tên hàng → bỏ. Ngưỡng theo số đếm trên chính chỉ mục, không có danh sách từ nào.
 * - Mỗi cụm lấy tối đa `moiCum` câu (hangDong, rồi bm25). Thứ tự cụm: dài trước; cùng độ dài thì cụm hiếm hơn (ít câu hơn).
 * - Gom XEN KẼ theo lượt (câu 1 của mọi cụm, rồi câu 2…) để vài câu đầu đã có đủ các cụm, không để một cụm chiếm hết trần.
 */
function timCumCon(db, q, { gioiHan, moiCum = 3, tiLePhoBien = 0.01, tranCum = 200 } = {}) {
  const tuVung = db._tuVung;
  const demCum = db._demCumDem;
  const layCum = db._demCumLay;
  const coTu = (t) => (tuVung.get(t) || 0) > 0;
  const tran = Math.max(1, Math.floor(db.soCau * tiLePhoBien));
  const phu = []; // khoảng [dau, dau+n) đã phủ
  const nhom = [];
  let daHoi = 0;
  for (const c of cacCumCon(q)) {
    if (phu.some((p) => c.dau >= p.dau && c.dau + c.n <= p.dau + p.n)) continue;
    if (!c.tu.every(coTu)) continue;
    if (daHoi >= tranCum) break;
    daHoi += 1;
    const bieuThuc = cumFts(c.tu.join(' '));
    let n = demCum.get(bieuThuc);
    if (n === undefined) {
      try { n = db._stmtDem.get(bieuThuc).n; } catch { n = 0; }
      ghiDem(demCum, bieuThuc, n, TRAN_DEM_CUM_DEM);
    }
    if (!n) continue;
    phu.push(c); // khớp, hoặc quá phổ biến: mọi cụm con bên trong còn phổ biến hơn → đều bỏ
    if (n > tran) continue;
    let raw = layCum.get(bieuThuc);
    if (raw === undefined) {
      try { raw = db._stmtLay.all(bieuThuc); } catch { raw = []; }
      ghiDem(layCum, bieuThuc, raw, TRAN_DEM_CUM_LAY);
    }
    const dong = raw.map((r) => ({ id: r.id, nut: r.nut, kho: r.kho, chu: r.chu, lop: LOP_KHO[r.kho] || 'HUONG_DAN', kieuKhop: 'CUM_CON', cumKhop: c.cumKhop, _rank: r.rank }))
      .sort((a, b) => (hangDong(a) - hangDong(b)) || (a._rank - b._rank)).slice(0, moiCum);
    for (const r of dong) delete r._rank;
    nhom.push({ n: c.n, soCau: n, dau: c.dau, dong });
  }
  nhom.sort((a, b) => (b.n - a.n) || (a.soCau - b.soCau) || (a.dau - b.dau));
  const daCo = new Set(); const ra = [];
  for (let luot = 0; luot < moiCum; luot += 1) {
    for (const g of nhom) {
      const r = g.dong[luot];
      if (!r || daCo.has(r.id)) continue;
      daCo.add(r.id); ra.push(r);
    }
  }
  return ra.slice(0, gioiHan);
}

/**
 * timCau(cum): tìm câu luật nhắc tới cụm tên hàng.
 * Thứ tự: (1) khớp đúng CỤM (kieuKhop='CUM');
 * (2) M-87, chỉ khi (1) rỗng VÀ người gọi bật `cumCon: true` (cửa vào cuaVao bật; lien-tuong M-86 giữ như cũ):
 *     các cụm con liên tiếp 2–6 âm tiết của câu khách, mỗi cụm tìm như một CỤM,
 *     ưu tiên cụm dài (kieuKhop='CUM_CON', kèm cumKhop = cụm đã khớp, nguyên chữ khách);
 * (3) chỉ khi (2) vẫn rỗng: mọi từ cùng nằm trong một câu (AND), kieuKhop='RAI_TU'.
 * Trả [{id (câu), nut, kho, lop, kieuKhop, cumKhop?, chu}], tối đa gioiHan câu.
 * (1)(3): luật gốc trước, OCR sau. (2): xem timCumCon.
 */
function timCau(cum, opts = {}) {
  const db = dung(); const q = String(cum || '').normalize('NFC').trim();
  if (q.length < 2) return [];
  const { gioiHan = 20, cumCon = false, ...tuyChon } = opts;
  const moiCum = tuyChon.moiCum === undefined ? 3 : tuyChon.moiCum;
  const tiLePhoBien = tuyChon.tiLePhoBien === undefined ? 0.01 : tuyChon.tiLePhoBien;
  const tranCum = tuyChon.tranCum === undefined ? 200 : tuyChon.tranCum;
  const coTheDem = Number.isFinite(gioiHan) && Number.isFinite(moiCum) && Number.isFinite(tiLePhoBien) && Number.isFinite(tranCum)
    && Object.keys(tuyChon).every((k) => KHOA_TUY_CHON.has(k));
  let khoaDem = null;
  if (coTheDem) {
    khoaDem = JSON.stringify([q, gioiHan, Boolean(cumCon), moiCum, tiLePhoBien, tranCum]);
    const daDem = db._demTimCau.get(khoaDem);
    if (daDem !== undefined) return saoKetQua(daDem);
  }
  const chay = (bieuThuc, kieu) => {
    try { return db._stmtChay.all(bieuThuc, gioiHan).map((r) => ({ ...r, lop: LOP_KHO[r.kho] || 'HUONG_DAN', kieuKhop: kieu })); }
    catch { return []; }
  };
  let ra = chay(cumFts(q), 'CUM');
  if (!ra.length && cumCon) {
    const con = timCumCon(db, q, { gioiHan, ...tuyChon });
    if (con.length) {
      if (khoaDem !== null) {
        ghiDem(db._demTimCau, khoaDem, con, TRAN_DEM_TIM_CAU);
        return saoKetQua(con);
      }
      return con;
    }
  }
  if (!ra.length) { const t = tuFts(q); if (t.length) ra = chay(t.join(' AND '), 'RAI_TU'); }
  ra.sort((a, b) => thuLop(a) - thuLop(b));
  if (khoaDem !== null) {
    ghiDem(db._demTimCau, khoaDem, ra, TRAN_DEM_TIM_CAU);
    return saoKetQua(ra);
  }
  return ra;
}

function datLai() { DB = null; }
module.exports = { dung, timCau, datLai, cacCumCon };
