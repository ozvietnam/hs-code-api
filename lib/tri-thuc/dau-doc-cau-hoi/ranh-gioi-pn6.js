// lib/tri-thuc/dau-doc-cau-hoi/ranh-gioi-pn6.js — Đầu đọc RANH_GIOI_PN6 cho cửa hợp nhất S8 (ADR-0019).
// Đọc hồ sơ ranh giới đã DUYET qua loadRanhGioiDuyet (lib/so-tay-gates.js) và bộ đối chiếu dòng 8 số
// (lib/dieu-kien-so.js + lib/tu-vung.js). Giữ nguyên nhãn độ tin gốc (duyet.boi). 0 lượt LLM, không ghi.
'use strict';

const { loadRanhGioiDuyet } = require('../../so-tay-gates');
const DK = require('../../dieu-kien-so');
const TV = require('../../tu-vung');
const { tacDongThueGiua } = require('../../hop-dong-cau-hoi');
const { ganVaiTroCauHoi } = require('../phan-vai-cau-hoi');

const NGUON = 'RANH_GIOI_PN6';
const DAI_CAU_TOI_DA = 600;
const OP_SO = ['<', '<=', '>', '>='];
const CHAT_LIEU_KHAC = '__KHAC__';
const CHU = '[\\p{L}\\p{M}]';
const RE_NGOAC_META = /(?<![\p{L}\p{M}])(?:chung|trừ|xem|nhóm|chương|số)(?![\p{L}\p{M}])/iu;
const RE_RONG_NGHIA = /^(?:khác|loại\s+khác|sản\s+phẩm\s+khác|các\s+loại\s+khác|loại\s+quả\s+khô\s+khác)$/iu;
const RE_MOC_VE_CHINH = /;|(?<![\p{L}\p{M}])(?:kể\s+cả|có\s+hoặc\s+không|dành\s+cho|trừ|chiếm\s+đa\s+số|chiếm\s+tỷ\s+lệ|(?:trong\s+số\s+các\s+)?nguyên\s+tố)(?![\p{L}\p{M}])/iu;
const TIEN_TO_NHAN = [
  'mặt cắt ngang hình',
  'mũi gắn bảo vệ',
  'mũi gắn',
  'truyền động bằng',
  'truyền động qua',
  'phủ, mạ hoặc tráng bằng',
  'phủ, mạ hoặc tráng',
  'nguồn gốc chỉ',
  'nguồn gốc',
  'chứa nguyên liệu thay thế',
  'nguyên liệu thay thế',
  'luyện từ',
  'polyme từ',
  'polyme',
  'nhựa',
  'đồ chơi',
  'rơ le',
  'phương pháp',
  'phích cắm',
  'dạng',
  'tráng',
  'mạ',
  'các',
  'từ',
  'loại',
  'của',
  'bằng',
  'chứa',
  'trục',
];
const HAU_TO_NHAN = ['hút', 'gia cầm', 'chống muỗi', 'diệt muỗi', 'để bảo vệ'];
const GIOI_HAN_CACHE_CAU = 64;
const cacheNhacTrongCau = new WeakMap();

const mang = (x) => (Array.isArray(x) ? x : []);
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const dsGiaTri = (v) => (Array.isArray(v) ? v : (v == null ? [] : [v]));
const tron = (x) => Number(Number(x).toPrecision(12));
const soGon = (x) => String(tron(x)).replace('.', ',');
const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tachTu = (s) => String(s || '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}-]+/u).filter(Boolean);

function moRongCauLienKet(cau) {
  const them = [];
  const re = /((?:[\p{L}\p{M}-]+\s+){1,4})(đã|chưa|không|có)\s+([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)?)\s*\/\s*(đã|chưa|không|có)\s+([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)?)/giu;
  for (const m of cau.matchAll(re)) them.push(`${m[1]}${m[4]} ${m[5]}`);
  return them.length ? `${cau} ; ${them.join(' ; ')}` : cau;
}

function mauCum(cum, { laGiaTriGop = false } = {}) {
  const sach = String(cum || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  if (sach.length < 2 || RE_RONG_NGHIA.test(sach)) return null;
  const tokens = sach.split(/(\s*,\s*|\s*\/\s*|\s+hoặc\s+|\s+và\s+)/iu).filter((t) => t !== '');
  if (!tokens.length) return null;
  let pat = '';
  for (let i = 0; i < tokens.length; i += 1) {
    const tk = tokens[i];
    if ((i & 1) === 0) {
      const p = tk.trim();
      if (!p) continue;
      pat += escRe(p).replace(/\s+/g, '\\s+');
    } else {
      const s = tk.trim().toLowerCase();
      if (s === 'hoặc') {
        // Không bao giờ cho "hoặc" khớp dấu phẩy "," hay "hay" (tránh bắt nhầm giá trị gộp như "dạng uống, dạng mỡ");
        // với giá trị gộp/cha trong giaTriCha, bắt buộc khớp đúng chữ "hoặc".
        pat += laGiaTriGop ? '\\s+hoặc\\s+' : '(?:\\s*\\/\\s*|\\s+hoặc\\s+)';
      } else if (s === 'và') {
        pat += laGiaTriGop ? '\\s+và\\s+' : '(?:\\s*\\/\\s*|\\s+(?:và|hoặc)\\s+|\\s+)';
      } else {
        pat += '(?:\\s*[,/]\\s*|\\s+(?:hoặc|và)\\s+)';
      }
    }
  }
  return pat ? { sach, pat } : null;
}

function khopCumTrongCau(cau, cum, { laGiaTriGop = false, khopTron = false } = {}) {
  const info = mauCum(cum, { laGiaTriGop });
  if (!info) return false;
  const laPhuDinh = /^(?:không|chưa|phi)\b/iu.test(info.sach);
  const chanPhuDinh = (laPhuDinh || khopTron)
    ? ''
    : '(?<!(?:không\\s+phải(?:\\s+là)?|không\\s+chứa|không\\s+có|phi|trừ)\\s+)';
  const reStr = khopTron
    ? `^(?:${info.pat})$`
    : `(?<!${CHU})${chanPhuDinh}(?:${info.pat})(?!${CHU})`;
  try {
    return new RegExp(reStr, 'iu').test(cau);
  } catch {
    return false;
  }
}

function bienTheNhan(nhanVi) {
  const raw = String(nhanVi || '').slice(0, DAI_CAU_TOI_DA).normalize('NFC').toLowerCase().trim();
  if (!raw) return [];
  const ds = new Set();
  const them = (s) => {
    const t = String(s || '').replace(/\s+/g, ' ').replace(/^[,;:\s–—-]+|[,;:\s–—-]+$/g, '').trim();
    if (t.length >= 2 && !RE_RONG_NGHIA.test(t)) ds.add(t);
  };

  for (const m of raw.matchAll(/\(([^()]{1,120})\)/g)) {
    const inner = m[1].trim();
    if (!inner || RE_NGOAC_META.test(inner)) continue;
    them(inner);
    for (const sub of inner.split(/\s*(?:[—–/;,]|\s+-\s+)\s*/)) {
      const s = sub.trim();
      if (s.length >= 2 && !RE_NGOAC_META.test(s) && !/^không\b/iu.test(s)) them(s);
    }
  }

  // Biến thể gộp "(kể cả X)" / "(bao gồm X)" thành "hoặc X" trước khi lược ngoặc
  const gopKeCa = raw.replace(/\(\s*(?:kể\s+cả|bao\s+gồm)\s+([^()]{1,40})\)/giu, ' hoặc $1');
  const khongNgoac = raw.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const khongNgoacKeCa = gopKeCa !== raw ? gopKeCa.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim() : '';

  const goc = new Set();
  for (const base of [khongNgoac, khongNgoacKeCa].filter(Boolean)) {
    goc.add(base);
    const viTriCat = base.search(RE_MOC_VE_CHINH);
    if (viTriCat >= 0) {
      const vc = base.slice(0, viTriCat).trim();
      if (vc) goc.add(vc);
    }
  }

  for (const g of goc) {
    them(g);
    const bo = new Set([g]);
    let cur = g;
    for (let r = 0; r < 2; r += 1) {
      let changed = false;
      for (const pre of TIEN_TO_NHAN) {
        if (cur.startsWith(`${pre} `)) {
          cur = cur.slice(pre.length).trim();
          if (cur) { bo.add(cur); changed = true; }
          break;
        }
      }
      if (!changed) break;
    }
    for (const x of [...bo]) {
      for (const suf of HAU_TO_NHAN) {
        if (x.endsWith(` ${suf}`)) {
          const t = x.slice(0, -suf.length).trim();
          if (t) bo.add(t);
        }
      }
    }
    for (const x of [...bo]) {
      them(x);
      const x1 = x
        .replace(/(?<![\p{L}\p{M}])tấm\s+hoặc\s+màng\s+/giu, '')
        .replace(/(?<![\p{L}\p{M}])hình\s+/giu, '')
        .replace(/(?<![\p{L}\p{M}])các\s+loại(?![\p{L}\p{M}])/giu, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (x1 && x1 !== x) them(x1);
      // Rút gọn cặp đồng nghĩa lặp từ "X hoặc X Y" (vd: "ống hoặc ống dẫn" -> "ống dẫn", "xoắn hoặc xoắn ốc" -> "xoắn")
      const reLap = /([\p{L}\p{M}]+)\s+hoặc\s+\1\s+([\p{L}\p{M}]+)/giu;
      if (reLap.test(x)) {
        them(x.replace(reLap, '$1'));
        them(x.replace(reLap, '$1 $2'));
      }
      // Lược danh từ đầu lặp lại sau "hoặc"/"," (vd: "quả bơ hoặc quả cam hoặc quả quýt" -> "quả bơ hoặc cam hoặc quýt")
      const mHead = x1.match(/^([\p{L}\p{M}]+)\s+/u);
      if (mHead) {
        const hw = escRe(mHead[1]);
        const x2 = x1.replace(new RegExp(`(?<=hoặc\\s+|,\\s*)${hw}\\s+`, 'giu'), '').replace(/\s+/g, ' ').trim();
        if (x2 && x2 !== x1) them(x2);
      }
    }
  }
  return [...ds];
}

function tachOChonCauHoi(cau) {
  const s = String(cau || '').slice(0, DAI_CAU_TOI_DA).normalize('NFC').toLowerCase().trim();
  if (!s) return [];
  const ds = [];
  const tachList = (str) => {
    const rawParts = str.includes(';') ? str.split(/\s*;\s*/) : str.split(/\s*(?:,|\bhay\b)\s*/iu);
    for (const p of rawParts) {
      let t = p.replace(/^hay\s+/iu, '').replace(/\([^()]*\)/g, ' ').replace(/[?.…]+$/g, '').replace(/\.\.\.+$/g, '').trim();
      t = t.replace(/\s+như\s+.*$/iu, '').replace(/\s+/g, ' ').trim();
      if (t.length >= 2 && !RE_RONG_NGHIA.test(t)) ds.push(t);
    }
  };
  for (const m of s.matchAll(/\(([^()]{2,300})\)/g)) {
    if (/[,;]|\bhay\b/iu.test(m[1])) tachList(m[1]);
  }
  const idxColon = s.indexOf(':');
  if (!ds.length && idxColon >= 0) {
    const sau = s.slice(idxColon + 1).replace(/[?]+$/, '').trim();
    if (/[,;]|\bhay\b/iu.test(sau)) tachList(sau);
  }
  if (!ds.length && /\bhay\b/iu.test(s)) {
    const khongNgoac = s.replace(/\([^()]*\)/g, ' ').replace(/[?]+$/, '').replace(/\s+/g, ' ').trim();
    const parts = khongNgoac.split(/\s*(?:,|\bhay\b)\s*/iu).map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const mDau = parts[0].match(/(?:^|\s)(?:là|ở\s+dạng|bằng\s+phương\s+pháp|bằng\s+vật\s+liệu|bằng\s+chất\s+gì|thuộc\s+loại|gồm)\s+(.+)$/iu);
      if (mDau) parts[0] = mDau[1].trim();
      for (const p of parts) {
        const t = p.replace(/^(?:là|dạng|loại|bằng\s+vật\s+liệu|bằng)\s+/iu, '').replace(/[?.…]+$/g, '').trim();
        if (t.length >= 2 && !RE_RONG_NGHIA.test(t)) ds.push(t);
      }
    }
  }
  return ds;
}

function laDayConThuTu(nho, lon) {
  let j = 0;
  for (let i = 0; i < lon.length && j < nho.length; i += 1) {
    if (lon[i] === nho[j]) j += 1;
  }
  return j === nho.length;
}

function khopOChonVoiNhan(slot, bienTheDs) {
  const sTu = tachTu(slot);
  if (!sTu.length) return false;
  for (const nv of bienTheDs) {
    const nTu = tachTu(nv);
    if (nTu.length < sTu.length) continue;
    // (1) Ô chọn 1 từ: chỉ khớp khi là vế đầu trước "hoặc" của nhãn mở rộng (vd: "dầu" -> "dầu hoặc chế phẩm từ dầu")
    if (sTu.length === 1) {
      if (nTu[0] === sTu[0] && nTu[1] === 'hoặc' && nTu.length >= 4) return true;
      continue;
    }
    // (2) Ô chọn >= 2 từ: khớp tiền tố nguyên cụm từ (vd: "mô hình", "xếp khối", "phụ kiện ghép nối", "đồ chơi hình con vật")
    if (sTu.length >= 2 && sTu.every((w, idx) => nTu[idx] === w)) return true;
    // (3) Ô chọn >= 3 từ: cùng từ đầu + cùng từ cuối + dãy con đúng thứ tự (vd: "miếng dán qua da", "bột làm hương vòng", "sản phẩm xây dựng")
    if (sTu.length >= 3 && sTu[0] === nTu[0] && sTu[sTu.length - 1] === nTu[nTu.length - 1] && laDayConThuTu(sTu, nTu)) {
      return true;
    }
  }
  return false;
}

function tapGiaTriGop(k) {
  const gop = new Set(k && k.giaTriCha ? Object.keys(k.giaTriCha) : []);
  const nhanDon = new Set();
  for (const v of mang(k && k.giaTriHopLe)) {
    const n = String((k.moTaGiaTri && k.moTaGiaTri[v] && k.moTaGiaTri[v].nhanVi) || '')
      .normalize('NFC').toLowerCase().replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (n && !/\bhoặc\b/iu.test(n)) nhanDon.add(n);
  }
  for (const v of mang(k && k.giaTriHopLe)) {
    if (gop.has(v)) continue;
    const n = String((k.moTaGiaTri && k.moTaGiaTri[v] && k.moTaGiaTri[v].nhanVi) || '')
      .normalize('NFC').toLowerCase().replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/\bhoặc\b/iu.test(n)) continue;
    const ves = n.split(/\s+hoặc\s+/iu).map((s) => s.trim()).filter(Boolean);
    if (ves.length >= 2 && ves.every((ve) => nhanDon.has(ve))) gop.add(v);
  }
  return gop;
}

/**
 * Tìm mọi giá trị `v` trong `k.giaTriHopLe` được nhắc trong chữ câu hỏi `noiDung` (`k.cauHoi.vi`):
 *   (a) khớp `TV.cachDocGiaTri(k, v)` (`vi` và `en`) có ranh giới chữ Unicode;
 *   (b) khớp các biến thể chuẩn hoá từ `k.moTaGiaTri[v].nhanVi` (không cho "hoặc" khớp dấu phẩy "," / "hay");
 *   (c) khớp ô chọn rút gọn trong câu hỏi với nhãn chưa được giải thích ở vòng đầu (bỏ qua giá trị gộp/cha).
 * Cắt `noiDung` tại `DAI_CAU_TOI_DA` để bảo vệ ReDoS và đệm kết quả qua `WeakMap` theo `(k, cau)`.
 */
function giaTriNhacTrongCau(k, noiDung) {
  if (!k || !Array.isArray(k.giaTriHopLe) || !k.giaTriHopLe.length) return new Set();
  const cau = String(noiDung || '').slice(0, DAI_CAU_TOI_DA).normalize('NFC');
  if (!cau.trim()) return new Set();

  let byCau = cacheNhacTrongCau.get(k);
  if (byCau && byCau.has(cau)) return new Set(byCau.get(cau));

  const ra = new Set();
  const cauTim = moRongCauLienKet(cau);
  const gopSet = tapGiaTriGop(k);
  const bienTheByV = new Map();

  for (const v of k.giaTriHopLe) {
    const laGiaTriGop = gopSet.has(v);
    const cd = TV.cachDocGiaTri(k, v);
    const maus = [...mang(cd && cd.vi), ...mang(cd && cd.en)].filter(Boolean);
    let hit = false;
    for (const m of maus) {
      try {
        if (new RegExp(`(?<!${CHU})(?:${m})(?!${CHU})`, 'iu').test(cauTim)) { hit = true; break; }
      } catch { /* bỏ qua mẫu hỏng */ }
    }
    if (hit) { ra.add(v); continue; }

    const nhan = k.moTaGiaTri && k.moTaGiaTri[v] && k.moTaGiaTri[v].nhanVi;
    if (nhan) {
      const bts = bienTheNhan(nhan);
      bienTheByV.set(v, bts);
      for (const cum of bts) {
        if (khopCumTrongCau(cauTim, cum, { laGiaTriGop })) { ra.add(v); break; }
      }
    }
  }

  const slots = tachOChonCauHoi(cau);
  if (slots.length) {
    const slotsChuaGiai = slots.filter((sl) => {
      for (const v of ra) {
        const nhan = k.moTaGiaTri && k.moTaGiaTri[v] && k.moTaGiaTri[v].nhanVi;
        const bts = bienTheByV.get(v) || (nhan ? bienTheNhan(nhan) : []);
        if (bts.some((b) => khopCumTrongCau(sl, b, { laGiaTriGop: gopSet.has(v), khopTron: true }))) return false;
        const cd = TV.cachDocGiaTri(k, v);
        for (const m of [...mang(cd && cd.vi), ...mang(cd && cd.en)].filter(Boolean)) {
          try { if (new RegExp(`^(?:${m})$`, 'iu').test(sl)) return false; } catch { /* bỏ qua */ }
        }
      }
      return true;
    });
    for (const v of k.giaTriHopLe) {
      if (ra.has(v) || gopSet.has(v)) continue;
      const bts = bienTheByV.get(v);
      if (!bts || !bts.length) continue;
      if (slotsChuaGiai.some((sl) => khopOChonVoiNhan(sl, bts))) ra.add(v);
    }
  }

  if (!byCau) {
    byCau = new Map();
    cacheNhacTrongCau.set(k, byCau);
  }
  if (byCau.size >= GIOI_HAN_CACHE_CAU) byCau.clear();
  byCau.set(cau, [...ra]);
  return ra;
}

/**
 * Dựng danh sách `luaChon` cho câu hỏi khoá `LIET_KE` (dùng chung cho bậc 6 số và bậc 8 số):
 *   - Đưa ra mọi giá trị hợp lệ xuất hiện trong điều kiện (`daNeu`) HOẶC được nhắc trong câu hỏi (`nhac`).
 *   - Khi còn giá trị trong `giaTriHopLe` chưa đưa ra, chọn `KHAC` giữ đủ `pb` (không loại oan phân nhóm/dòng);
 *     chỉ khi đã đưa đủ mọi giá trị trong `giaTriHopLe` mới dùng `DK.NGOAI_LIET_KE`.
 */
function dungLuaChonLietKe({ k, noiDung, conds, pb, tinhGiu }) {
  const hopLe = mang(k && k.giaTriHopLe);
  const daNeu = new Set();
  for (const c of mang(conds)) {
    for (const v of dsGiaTri(c && c.value)) if (hopLe.includes(v)) daNeu.add(v);
  }
  const nhac = giaTriNhacTrongCau(k, noiDung);
  const thuTu = hopLe.filter((v) => daNeu.has(v) || nhac.has(v));
  const luaChon = [];
  for (const v of thuTu) {
    const giu = mang(tinhGiu(v));
    if (giu.length) luaChon.push({ value: v, labelVi: (k.moTaGiaTri && k.moTaGiaTri[v] && k.moTaGiaTri[v].nhanVi) || v, giu });
  }
  const daDuaRa = new Set(luaChon.map((o) => o.value));
  const conGiaTriChuaDuaRa = hopLe.some((v) => !daDuaRa.has(v));
  const giuKhac = conGiaTriChuaDuaRa ? [...pb].sort() : mang(tinhGiu(DK.NGOAI_LIET_KE));
  if (giuKhac.length) luaChon.push({ value: 'KHAC', labelVi: 'Khác (không thuộc các loại trên)', giu: giuKhac });
  return luaChon;
}

function layKhoaAnToan(fact) {
  if (!fact) return null;
  try { return TV.layKhoa(fact); } catch { return null; }
}

function cauHoiTuVung(fact) {
  try { return String(TV.cauHoiCho(fact, 'vi') || '').trim().slice(0, DAI_CAU_TOI_DA); } catch { return ''; }
}

/**
 * Dựng phân hoạch các khoảng số rời nhau từ tập điều kiện `{ op, value, donVi }` của một khoá số.
 * Tại mỗi mốc ngưỡng (sau quy đổi về đơn vị chuẩn), nếu lẫn cả nhóm `<= / >` và nhóm `< / >=`
 * (hoặc thiếu giá trị số / quy đổi đơn vị thất bại) → trả `{ loi: 'NGUONG_KHAC_QUY_UOC' }`.
 */
function xayKhoangSo(conds, quyDoiFn, donViChuan) {
  const byMoc = new Map();
  for (const c of mang(conds)) {
    if (!c || !OP_SO.includes(c.op)) return { loi: 'NGUONG_KHAC_QUY_UOC' };
    if (typeof c.value !== 'number' || !Number.isFinite(c.value)) return { loi: 'NGUONG_KHAC_QUY_UOC' };
    const vRaw = quyDoiFn(c.value, c.donVi);
    if (vRaw == null || !Number.isFinite(vRaw)) return { loi: 'NGUONG_KHAC_QUY_UOC' };
    const v = tron(vRaw);
    const kieuMoc = (c.op === '<=' || c.op === '>') ? 'LE_GT' : 'LT_GE';
    let tap = byMoc.get(v);
    if (!tap) { tap = new Set(); byMoc.set(v, tap); }
    tap.add(kieuMoc);
    if (tap.size > 1) return { loi: 'NGUONG_KHAC_QUY_UOC' };
  }
  if (!byMoc.size) return { loi: 'NGUONG_KHAC_QUY_UOC' };

  const mocs = [...byMoc.keys()].sort((a, b) => a - b);
  const kieuCua = (m) => [...byMoc.get(m)][0];
  const dv = donViChuan ? ` ${donViChuan}` : '';
  const khoang = [];

  const mDau = mocs[0];
  const dauLeGt = kieuCua(mDau) === 'LE_GT';
  khoang.push({
    value: dauLeGt ? `KHONG_QUA_${soGon(mDau)}` : `DUOI_${soGon(mDau)}`,
    labelVi: dauLeGt ? `Không quá ${soGon(mDau)}${dv}` : `Dưới ${soGon(mDau)}${dv}`,
    khoang: { lo: -Infinity, loIn: false, hi: mDau, hiIn: dauLeGt },
    duKienOp: dauLeGt ? '<=' : '<',
    duKienGiaTri: mDau,
  });

  for (let i = 0; i + 1 < mocs.length; i += 1) {
    const lo = mocs[i];
    const hi = mocs[i + 1];
    const loIn = kieuCua(lo) === 'LT_GE';
    const hiIn = kieuCua(hi) === 'LE_GT';
    const mid = (lo + hi) / 2;
    if (!(mid > lo && mid < hi)) return { loi: 'NGUONG_KHAC_QUY_UOC' };
    khoang.push({
      value: `${loIn ? 'TU' : 'TREN'}_${soGon(lo)}_${hiIn ? 'DEN' : 'DEN_DUOI'}_${soGon(hi)}`,
      labelVi: `${loIn ? 'Từ' : 'Trên'} ${soGon(lo)} ${hiIn ? 'đến' : 'đến dưới'} ${soGon(hi)}${dv}`,
      khoang: { lo, loIn, hi, hiIn },
      duKienOp: null,
      duKienGiaTri: mid,
    });
  }

  const mCuoi = mocs[mocs.length - 1];
  const cuoiLeGt = kieuCua(mCuoi) === 'LE_GT';
  khoang.push({
    value: cuoiLeGt ? `TREN_${soGon(mCuoi)}` : `TU_${soGon(mCuoi)}`,
    labelVi: cuoiLeGt ? `Trên ${soGon(mCuoi)}${dv}` : `Từ ${soGon(mCuoi)}${dv} trở lên`,
    khoang: { lo: mCuoi, loIn: !cuoiLeGt, hi: Infinity, hiIn: false },
    duKienOp: cuoiLeGt ? '>' : '>=',
    duKienGiaTri: mCuoi,
  });

  return { khoang };
}

function khoangOpSo(op, v) {
  if (op === '<=') return { lo: -Infinity, loIn: false, hi: v, hiIn: true };
  if (op === '<') return { lo: -Infinity, loIn: false, hi: v, hiIn: false };
  if (op === '>=') return { lo: v, loIn: true, hi: Infinity, hiIn: false };
  if (op === '>') return { lo: v, loIn: false, hi: Infinity, hiIn: false };
  return { lo: v, loIn: true, hi: v, hiIn: true };
}

function roiNhauKhoang(a, b) {
  const truoc = (x, y) => x.hi < y.lo || (x.hi === y.lo && !(x.hiIn && y.loIn));
  return truoc(a, b) || truoc(b, a);
}

function conCuaKhoang(a, b) {
  const loOk = a.lo > b.lo || (a.lo === b.lo && (!a.loIn || b.loIn));
  const hiOk = a.hi < b.hi || (a.hi === b.hi && (!a.hiIn || b.hiIn));
  return loOk && hiOk;
}

function thuCanCu(ds) {
  const seen = new Set();
  const ra = [];
  for (const x of mang(ds)) {
    const trich = String((x && x.trich) || '').trim();
    if (!trich) continue;
    const nguon = String((x && x.nguon) || '').trim();
    const k = `${nguon}|${trich}`;
    if (seen.has(k)) continue;
    seen.add(k);
    ra.push({ nguon, trich });
  }
  return ra;
}

function hoanThienCau({ khoa, nguon, doTin, noiDung, pb, luaChon, canCuCau, factKey }) {
  const vai = ganVaiTroCauHoi({ khoa, ...(factKey ? { factKey } : {}), noiDung, luaChon });
  const thue = tacDongThueGiua(pb);
  return {
    khoa,
    nguon,
    doTin,
    noiDung,
    ungVienPhanBiet: pb,
    luaChon,
    canCuCau,
    vaiTroNguoiTraLoi: vai.vaiTroNguoiTraLoi,
    hinhThucThuThap: vai.hinhThucThuThap,
    ...(thue ? { tacDongThue: thue } : {}),
  };
}

/**
 * Dựng danh sách câu hỏi cho một phân nhóm 6 số có >= 2 dòng 8 số từ một đối tượng `soTayObj`
 * (hồ sơ ranh giới hoặc phần dong8 + dieuKienNut thuần của sổ tay). Dùng chung cho RANH_GIOI_PN6 và SO_TAY_BAC_SAU.
 */
function dungCauDong8TuSoTay({ pn6, lines, soTayObj, nguon, tienToKhoa, doTinMacDinh, layDoTin }) {
  const cau = [];
  const biLoc = [];
  const pb = [...lines].sort();
  const byFact = new Map();

  for (const hs of pb) {
    const dd = DK.duongDiDong8(hs, { soTay: soTayObj });
    for (const g of mang(dd.nhom)) {
      if (!g || !g.dieuKien) continue;
      for (const c of DK.traiPhang(g.dieuKien)) {
        if (!c || !c.fact) continue;
        const factChuan = layKhoaAnToan(c.fact) ? c.fact : (DK.anhXaCu()[c.fact] || c.fact);
        let entry = byFact.get(factChuan);
        if (!entry) {
          entry = { factGoc: c.fact, conds: [], canCu: [], nguonLoai: [] };
          byFact.set(factChuan, entry);
        }
        entry.conds.push(c);
        if (g.nguon && String(g.nguon.trich || '').trim()) {
          entry.canCu.push({ nguon: g.nguon.ma || '', trich: g.nguon.trich });
        }
        if (g.nguon && g.nguon.nguonLoai) entry.nguonLoai.push(g.nguon.nguonLoai);
      }
    }
  }

  const tinhGiu = (duKien) => {
    const giu = [];
    for (const hs of pb) {
      const r = DK.doiChieuDong8(hs, duKien, { soTay: soTayObj });
      if (!(r.ketQua === 'MAU_THUAN' && r.coCanCuTatDinh === true)) giu.push(hs);
    }
    return giu.sort();
  };

  for (const fact of [...byFact.keys()].sort()) {
    const info = byFact.get(fact);
    const khoaBase = `${tienToKhoa}:${pn6}:${fact}`;
    const k = layKhoaAnToan(fact);

    if (!k) {
      biLoc.push({ khoa: khoaBase, nguon, lyDo: 'CHUA_HO_TRO_DANG_CAU', factGoc: info.factGoc, conds: info.conds, canCu: info.canCu, nguonLoai: info.nguonLoai, _khongCoTV: true });
      continue;
    }
    if (['TEN_LOAI', 'CONG_DUNG'].includes(k.kieu) || info.conds.some((c) => c.op === 'TUONG_TU')) {
      biLoc.push({ khoa: khoaBase, nguon, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
      continue;
    }
    const noiDung = cauHoiTuVung(fact);
    if (!noiDung || noiDung.includes('→')) {
      biLoc.push({ khoa: khoaBase, nguon, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
      continue;
    }

    const doTin = typeof layDoTin === 'function' ? layDoTin(info) : doTinMacDinh;
    const canCuCau = thuCanCu(info.canCu);

    if (k.kieu === 'CO_KHONG') {
      const luaChon = [
        { value: 'CO', labelVi: 'Có', giu: tinhGiu([{ fact, giaTri: true, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }]) },
        { value: 'KHONG', labelVi: 'Không', giu: tinhGiu([{ fact, giaTri: false, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }]) },
      ].filter((o) => o.giu.length > 0);
      cau.push(hoanThienCau({ khoa: khoaBase, nguon, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
      continue;
    }

    if (k.kieu === 'LIET_KE') {
      const luaChon = dungLuaChonLietKe({
        k,
        noiDung,
        conds: info.conds,
        pb,
        tinhGiu: (v) => tinhGiu([{ fact, giaTri: v, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }]),
      });
      cau.push(hoanThienCau({ khoa: khoaBase, nguon, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
      continue;
    }

    if (k.kieu === 'CHAT_LIEU_THEO_VI_TRI') {
      const theoViTri = new Map();
      for (const c of info.conds) {
        const vt = c.viTri || 'CHINH';
        let ds = theoViTri.get(vt);
        if (!ds) { ds = []; theoViTri.set(vt, ds); }
        ds.push(c);
      }
      const dsVt = [...theoViTri.keys()].sort((a, b) => (a === 'CHINH' ? -1 : b === 'CHINH' ? 1 : a.localeCompare(b)));
      const hopLe = mang(k.giaTriHopLe);
      for (const vt of dsVt) {
        const vtConds = theoViTri.get(vt);
        const daNeu = new Set();
        for (const c of vtConds) for (const v of dsGiaTri(c.value)) if (hopLe.includes(v)) daNeu.add(v);
        const thuTu = hopLe.filter((v) => daNeu.has(v));
        const vtNhan = vt === 'CHINH' ? '' : ((k.moTaViTri && k.moTaViTri[vt] && k.moTaViTri[vt].nhanVi) || vt);
        const luaChon = [];
        for (const m of thuTu) {
          const giu = tinhGiu([{ fact, giaTri: [{ viTri: vt, chatLieu: m }], nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }]);
          if (!giu.length) continue;
          const nhanM = (k.moTaGiaTri && k.moTaGiaTri[m] && k.moTaGiaTri[m].nhanVi) || m;
          luaChon.push({
            value: vt === 'CHINH' ? m : `${vt}:${m}`,
            labelVi: vt === 'CHINH' ? nhanM : `${vtNhan}: ${nhanM}`,
            giu,
          });
        }
        const giuKhac = tinhGiu([{ fact, giaTri: [{ viTri: vt, chatLieu: CHAT_LIEU_KHAC }], nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }]);
        if (giuKhac.length) {
          luaChon.push({
            value: vt === 'CHINH' ? 'KHAC' : `${vt}:KHAC`,
            labelVi: vt === 'CHINH' ? 'Chất liệu khác' : `${vtNhan}: chất liệu khác`,
            giu: giuKhac,
          });
        }
        const khoaVt = (vt === 'CHINH' || dsVt.length === 1) ? khoaBase : `${khoaBase}:${vt}`;
        cau.push(hoanThienCau({ khoa: khoaVt, nguon, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
      }
      continue;
    }

    if (k.kieu === 'SO') {
      const phan = xayKhoangSo(info.conds, (val, donVi) => TV.quyDoi(fact, val, donVi), k.donViChuan);
      if (phan.loi) {
        biLoc.push({ khoa: khoaBase, nguon, lyDo: phan.loi });
        continue;
      }
      const luaChon = [];
      for (const kh of phan.khoang) {
        const dk = {
          fact,
          giaTri: kh.duKienGiaTri,
          donVi: k.donViChuan,
          ...(kh.duKienOp ? { op: kh.duKienOp } : {}),
          nguon: 'KHACH_KHAI',
          trangThai: 'DA_CO',
        };
        const giu = tinhGiu([dk]);
        if (giu.length) luaChon.push({ value: kh.value, labelVi: kh.labelVi, giu });
      }
      cau.push(hoanThienCau({ khoa: khoaBase, nguon, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
      continue;
    }

    biLoc.push({ khoa: khoaBase, nguon, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
  }

  return { cau, biLoc };
}

/** Đầu đọc RANH_GIOI_PN6: ({ ungVien, moTa }) => { cau[], biLoc[] }. */
function dauDocRanhGioiPn6({ ungVien = [] } = {}) {
  const cau = [];
  const biLoc = [];
  const uv8 = [...new Set(mang(ungVien).map(so).filter((m) => m.length === 8))];
  if (uv8.length < 2) return { cau, biLoc };

  const theoPn6 = new Map();
  for (const u of uv8) {
    const pn6 = u.slice(0, 6);
    let ds = theoPn6.get(pn6);
    if (!ds) { ds = []; theoPn6.set(pn6, ds); }
    ds.push(u);
  }

  for (const pn6 of [...theoPn6.keys()].sort()) {
    const lines = theoPn6.get(pn6);
    if (lines.length < 2) continue;
    const rg = loadRanhGioiDuyet(pn6);
    if (!rg) continue;
    const doTin = (rg.duyet && rg.duyet.boi) || 'AI_NHAP';
    const soTayObj = rg.nhom ? rg : { ...rg, nhom: pn6.slice(0, 4) };
    const r = dungCauDong8TuSoTay({
      pn6,
      lines,
      soTayObj,
      nguon: NGUON,
      tienToKhoa: 'ranhGioiPn6',
      doTinMacDinh: doTin,
    });
    cau.push(...r.cau);
    for (const b of r.biLoc) biLoc.push({ khoa: b.khoa, nguon: b.nguon, lyDo: b.lyDo });
  }

  return { cau, biLoc };
}

module.exports = {
  dauDocRanhGioiPn6,
  dungCauDong8TuSoTay,
  giaTriNhacTrongCau,
  dungLuaChonLietKe,
  xayKhoangSo,
  khoangOpSo,
  roiNhauKhoang,
  conCuaKhoang,
  thuCanCu,
  hoanThienCau,
  layKhoaAnToan,
  cauHoiTuVung,
  CHAT_LIEU_KHAC,
};
