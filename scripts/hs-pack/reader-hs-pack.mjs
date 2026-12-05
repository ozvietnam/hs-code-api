#!/usr/bin/env node
/**
 * scripts/hs-pack/reader-hs-pack.mjs
 * Đầu nối Rút-Cắm (Adapter) duy nhất đọc ảnh chụp `hs-pack@v2` (`node:sqlite` chỉ-đọc `mmap`)
 * và gói nút cha tĩnh `nut-bac/<nut>.json` (`<= 8.192` byte).
 *
 * [oz-tech-radar] Thành phần bọc: `node:sqlite` (`DatabaseSync` readOnly + `mmap_size`) & khuôn `hs-pack@v2`.
 * Ngày đóng dấu: 2026-12-04 · Hạn rà soát định kỳ: 60 ngày (2027-02-02).
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const LOP_KHO = {
  bieu: 'LUAT',
  chuong: 'LUAT',
  phan: 'LUAT',
  gir: 'LUAT',
  pn: 'HUONG_DAN',
  nhom: 'HUONG_DAN',
  sen: 'HUONG_DAN',
  wco: 'HUONG_DAN_OCR',
  tb: 'TIEN_LE',
};

const THU_LOP_CAU = { LUAT: 0, HUONG_DAN: 1, HUONG_DAN_OCR: 2, TIEN_LE: 3 };
const THU_LOP_TT = { LUAT: 0, HUONG_DAN: 1, BO_TRO: 2 };
const CHU_SO_UNICODE = /^[\p{L}\p{N}\p{M}]$/u;

/** Chuẩn hoá bỏ dấu tiếng Việt (kể cả đ/Đ -> d/D) về NFC để lập và tra chỉ mục không dấu. */
export function boDauTiengViet(chuoi) {
  return String(chuoi ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

/** Kiểm tra chuỗi có chứa dấu thanh/mũ tiếng Việt hoặc chữ đ/Đ hay không. */
export function coDauTiengViet(chuoi) {
  const s = String(chuoi ?? '');
  if (/[đĐ]/u.test(s)) return true;
  return /[\u0300-\u036f]/u.test(s.normalize('NFD'));
}

/** Đổi mã nút sang tên tệp gốc an toàn trên mọi hệ điều hành và R2 (song ánh `:` <-> `_`). */
export function tenTepGocNut(nutId) {
  const s = String(nutId ?? '').trim();
  const idChuan = /^\d{4,8}$/.test(s) ? `bieu:${s}` : s;
  return idChuan.replaceAll(':', '_');
}

export function chuanKhopThucThe(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[“”„‟"«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const thoatRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cumFts = (s) => `"${String(s ?? '').replace(/"/g, ' ').trim()}"`;
const tachTuFts = (s) =>
  String(s ?? '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2)
    .map((t) => `"${t}"`);

const kyTuTruoc = (s, i) => {
  if (i <= 0) return '';
  const c = s.charCodeAt(i - 1);
  return c >= 0xdc00 && c <= 0xdfff && i >= 2 ? s.slice(i - 2, i) : s[i - 1];
};
const kyTuSau = (s, j) => (j >= s.length ? '' : String.fromCodePoint(s.codePointAt(j)));

function namTronRanhGioi(kim, cau) {
  for (let i = cau.indexOf(kim); i >= 0; i = cau.indexOf(kim, i + 1)) {
    if (!CHU_SO_UNICODE.test(kyTuTruoc(cau, i)) && !CHU_SO_UNICODE.test(kyTuSau(cau, i + kim.length))) {
      return true;
    }
  }
  return false;
}

const duDaiNguoc = (k) => k.split(' ').length >= 2 || [...k].length >= 6;

const MANH = /[,;:()[\]{}!?|。，；：、（）“”"«»…]+|\.(?!\d)|\s[-–—/+]\s/u;
const AM_TIET = /[\p{L}\p{N}\p{M}]+/gu;
const laSo = (t) => /^\d[\d.,]*(?:[x×*]\d[\d.,]*)*\p{L}{0,4}$/u.test(t);
const laDonVi = (t) => /^(?:[x×*]|mm|cm|dm|m|km|µm|um|mg|g|kg|ml|l|w|kw|v|kv|a|ma|mah|hz|khz|mhz|ghz|inch|in|ft|pcs)$/u.test(t);
const laKichThuoc = (tu) => tu.some(laSo) && tu.every((t) => laSo(t) || laDonVi(t));

function cacCumCon(q, { minAm = 2, maxAm = 6 } = {}) {
  const ra = [];
  let goc = 0;
  for (const manh of String(q).split(MANH)) {
    if (!manh) continue;
    const am = [...manh.matchAll(AM_TIET)].map((m) => ({
      t: m[0].toLowerCase(),
      tu: m.index,
      den: m.index + m[0].length,
    }));
    for (let n = Math.min(maxAm, am.length); n >= minAm; n -= 1) {
      for (let i = 0; i + n <= am.length; i += 1) {
        const doan = am.slice(i, i + n);
        if (laKichThuoc(doan.map((x) => x.t))) continue;
        ra.push({
          tu: doan.map((x) => x.t),
          cumKhop: manh.slice(doan[0].tu, doan[n - 1].den),
          dau: goc + i,
          n,
        });
      }
    }
    goc += am.length + 1;
  }
  return ra.sort((a, b) => b.n - a.n || a.dau - b.dau);
}

/**
 * Mở ảnh chụp `hs-pack@v2` ở chế độ chỉ-đọc với `mmap`.
 * @param {string} sqlitePath Đường dẫn tới tệp `.sqlite`
 * @param {{ mmapSize?: number }} [tuyChon]
 */
export function moHsPack(sqlitePath, { mmapSize = 268435456 } = {}) {
  const filePath = path.resolve(sqlitePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Không tìm thấy tệp hs-pack SQLite: ${filePath}`);
  }
  const db = new DatabaseSync(filePath, { open: true, readOnly: true });
  const kichThuocMmap = Number.isFinite(mmapSize) && mmapSize > 0 ? Math.trunc(mmapSize) : 268435456;
  db.exec(`PRAGMA query_only = ON; PRAGMA mmap_size = ${kichThuocMmap};`);

  let daDong = false;
  const stmts = new Map();
  const stmt = (key, sql) => {
    if (daDong) throw new Error('Đầu đọc hs-pack đã đóng.');
    let s = stmts.get(key);
    if (!s) {
      s = db.prepare(sql);
      stmts.set(key, s);
    }
    return s;
  };

  function layMeta() {
    const rows = stmt('meta', 'SELECT k, v FROM meta_pack ORDER BY k ASC').all();
    const out = {};
    for (const r of rows) out[r.k] = r.v;
    return out;
  }

  function layCauGoc(cauId) {
    const id = String(cauId ?? '').trim();
    if (!id) return null;
    if (id.includes('#')) {
      const r = stmt(
        'cau_goc',
        `SELECT c.cau_id, c.nut_id, c.kho, c.tu, c.den, c.chu_nfc, c.chu_khong_dau,
                v.nguyen_van_goc, v.sha256_goc
         FROM cau_toa_do c
         JOIN van_ban_goc v ON v.nut_id = c.nut_id
         WHERE c.cau_id = ?`,
      ).get(id);
      if (!r) return null;
      if (r.tu < 0 || r.den < r.tu || r.den > r.nguyen_van_goc.length) {
        throw new Error(`Toạ độ câu ngoài phạm vi văn bản gốc: ${id} (${r.tu}..${r.den})`);
      }
      const nguyenVan = r.nguyen_van_goc.slice(r.tu, r.den);
      const khopSlice = nguyenVan.normalize('NFC') === r.chu_nfc;
      if (!khopSlice) {
        throw new Error(`Lệch đối chiếu slice(tu, den) trước NFC tại câu ${id}`);
      }
      return {
        cauId: r.cau_id,
        nutId: r.nut_id,
        kho: r.kho,
        tu: r.tu,
        den: r.den,
        nguyenVan,
        chuNfc: r.chu_nfc,
        chuKhongDau: r.chu_khong_dau,
        sha256NutGoc: r.sha256_goc,
        khopSlice: true,
      };
    }

    const v = stmt(
      'nut_goc',
      'SELECT nut_id, kho, nguyen_van_goc, sha256_goc FROM van_ban_goc WHERE nut_id = ?',
    ).get(id);
    if (!v) return null;
    const chuNfc = v.nguyen_van_goc.normalize('NFC');
    return {
      cauId: v.nut_id,
      nutId: v.nut_id,
      kho: v.kho,
      tu: 0,
      den: v.nguyen_van_goc.length,
      nguyenVan: v.nguyen_van_goc,
      chuNfc,
      chuKhongDau: boDauTiengViet(chuNfc),
      sha256NutGoc: v.sha256_goc,
      khopSlice: true,
    };
  }

  function timCumConCoDau(q, { gioiHan = 20, moiCum = 3, tiLePhoBien = 0.01, tranCum = 200 } = {}) {
    const tongCauRow = stmt('tong_fts', 'SELECT count(*) AS n FROM fts_co_dau').get();
    const tongCau = Number(tongCauRow?.n || 0);
    if (!tongCau) return [];
    const docTu = stmt('tu_vung', 'SELECT so_cau FROM tu_vung_co_dau WHERE tu = ?');
    const dem = stmt('dem_fts_co', 'SELECT count(*) AS n FROM fts_co_dau WHERE fts_co_dau MATCH ?');
    const lay = stmt(
      'lay_fts_co_50',
      'SELECT cau_id, nut_id, kho, chu_nfc, rank FROM fts_co_dau WHERE fts_co_dau MATCH ? ORDER BY rank LIMIT 50',
    );
    const soTu = new Map();
    const coTu = (t) => {
      if (!soTu.has(t)) soTu.set(t, Number(docTu.get(t)?.so_cau || 0));
      return soTu.get(t) > 0;
    };
    const tran = Math.max(1, Math.floor(tongCau * tiLePhoBien));
    const phu = [];
    const nhom = [];
    let daHoi = 0;

    for (const c of cacCumCon(q)) {
      if (phu.some((p) => c.dau >= p.dau && c.dau + c.n <= p.dau + p.n)) continue;
      if (!c.tu.every(coTu)) continue;
      if (daHoi >= tranCum) break;
      daHoi += 1;
      const bieuThuc = cumFts(c.tu.join(' '));
      let n = 0;
      try {
        n = Number(dem.get(bieuThuc)?.n || 0);
      } catch {
        n = 0;
      }
      if (!n) continue;
      phu.push(c);
      if (n > tran) continue;
      let dong = [];
      try {
        dong = lay.all(bieuThuc);
      } catch {
        dong = [];
      }
      dong = dong
        .map((r) => {
          const lop = LOP_KHO[r.kho] || 'HUONG_DAN';
          const hang = 10 * (THU_LOP_CAU[lop] ?? 3) + (/^bieu:\d{4}$/.test(r.nut_id) ? 0 : 1);
          return {
            cauId: r.cau_id,
            nutId: r.nut_id,
            kho: r.kho,
            lop,
            chu: r.chu_nfc,
            tangFts: 'fts_co_dau',
            kieuKhop: 'CUM_CON',
            cumKhop: c.cumKhop,
            _hang: hang,
            _rank: r.rank,
          };
        })
        .sort((a, b) => a._hang - b._hang || a._rank - b._rank)
        .slice(0, moiCum);
      for (const r of dong) {
        delete r._hang;
        delete r._rank;
      }
      nhom.push({ n: c.n, soCau: n, dau: c.dau, dong });
    }

    nhom.sort((a, b) => b.n - a.n || a.soCau - b.soCau || a.dau - b.dau);
    const daCo = new Set();
    const ra = [];
    for (let luot = 0; luot < moiCum; luot += 1) {
      for (const g of nhom) {
        const r = g.dong[luot];
        if (!r || daCo.has(r.cauId)) continue;
        daCo.add(r.cauId);
        ra.push(r);
      }
    }
    return ra.slice(0, gioiHan);
  }

  function timCauFts(truyVan, { gioiHan = 20, cumCon = false, tang = 'auto' } = {}) {
    const q = String(truyVan ?? '').normalize('NFC').trim();
    if (q.length < 2) return [];
    const lim = Math.max(1, Math.trunc(gioiHan));

    const chayCoDau = (bieuThuc, kieuKhop) => {
      try {
        return stmt(
          'fts_co_dau',
          'SELECT cau_id, nut_id, kho, chu_nfc FROM fts_co_dau WHERE fts_co_dau MATCH ? ORDER BY rank LIMIT ?',
        )
          .all(bieuThuc, lim)
          .map((r) => ({
            cauId: r.cau_id,
            nutId: r.nut_id,
            kho: r.kho,
            lop: LOP_KHO[r.kho] || 'HUONG_DAN',
            chu: r.chu_nfc,
            tangFts: 'fts_co_dau',
            kieuKhop,
          }));
      } catch {
        return [];
      }
    };

    const chayKhongDau = (bieuThuc, kieuKhop) => {
      try {
        return stmt(
          'fts_khong_dau',
          `SELECT f.cau_id, f.nut_id, f.kho, c.chu_nfc, f.chu_khong_dau
           FROM fts_khong_dau f
           JOIN cau_toa_do c ON c.cau_id = f.cau_id
           WHERE fts_khong_dau MATCH ?
           ORDER BY f.rank
           LIMIT ?`,
        )
          .all(bieuThuc, lim)
          .map((r) => ({
            cauId: r.cau_id,
            nutId: r.nut_id,
            kho: r.kho,
            lop: LOP_KHO[r.kho] || 'HUONG_DAN',
            chu: r.chu_nfc,
            chuKhongDau: r.chu_khong_dau,
            tangFts: 'fts_khong_dau',
            kieuKhop,
          }));
      } catch {
        return [];
      }
    };

    const xepTheoLop = (ds) => ds.sort((a, b) => (THU_LOP_CAU[a.lop] ?? 3) - (THU_LOP_CAU[b.lop] ?? 3));

    if (tang === 'khong_dau') {
      const qKo = boDauTiengViet(q);
      let ra = chayKhongDau(cumFts(qKo), 'CUM_KHONG_DAU');
      if (!ra.length) {
        const tu = tachTuFts(qKo);
        if (tu.length) ra = chayKhongDau(tu.join(' AND '), 'RAI_TU_KHONG_DAU');
      }
      return xepTheoLop(ra);
    }

    // Bước 1: Luôn ưu tiên `fts_co_dau` (chính xác dấu tiếng Việt, chống nhầm "cơ" với "cỏ")
    let ra = chayCoDau(cumFts(q), 'CUM');
    if (!ra.length && cumCon) {
      const con = timCumConCoDau(q, { gioiHan: lim });
      if (con.length) return con;
    }
    if (!ra.length) {
      const tu = tachTuFts(q);
      if (tu.length) ra = chayCoDau(tu.join(' AND '), 'RAI_TU');
    }
    if (ra.length || tang === 'co_dau') {
      return xepTheoLop(ra);
    }

    // Bước 2: Chỉ dự phòng sang `fts_khong_dau` khi truy vấn KHÔNG có dấu tiếng Việt (vd "dong co" -> "động cơ")
    if (!coDauTiengViet(q)) {
      const qKo = boDauTiengViet(q);
      ra = chayKhongDau(cumFts(qKo), 'CUM_KHONG_DAU');
      if (!ra.length) {
        const tu = tachTuFts(qKo);
        if (tu.length) ra = chayKhongDau(tu.join(' AND '), 'RAI_TU_KHONG_DAU');
      }
      return xepTheoLop(ra);
    }

    return [];
  }

  function timThucThe(truyVan, { chuong = null, gioiHan = 50 } = {}) {
    const q = chuanKhopThucThe(truyVan);
    if (q.length < 2) return [];
    const qKo = boDauTiengViet(q);
    const coDau = coDauTiengViet(q);
    const chFilter = chuong != null ? String(chuong).padStart(2, '0') : null;

    // Trích hạt giống FTS trên bảng fts_thuc_the để lấy tập ứng viên nhanh (< 2 ms), không quét toàn bảng
    const tuKo = qKo.split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 2);
    const bieuThucUngVien = [];
    if (tuKo.length >= 2) {
      for (let i = 0; i + 1 < tuKo.length; i += 1) {
        bieuThucUngVien.push(`"${tuKo[i]} ${tuKo[i + 1]}"`);
      }
    }
    for (const t of tuKo) {
      if (tuKo.length === 1 || t.length >= 4) bieuThucUngVien.push(`"${t}"`);
    }
    if (!bieuThucUngVien.length) return [];

    const matchExpr = [...new Set(bieuThucUngVien)].slice(0, 24).join(' OR ');
    let candidateIds = [];
    try {
      const rows = chFilter
        ? stmt(
            'fts_tt_ch',
            'SELECT DISTINCT thuc_the_id FROM fts_thuc_the WHERE fts_thuc_the MATCH ? AND chuong = ? LIMIT 800',
          ).all(matchExpr, chFilter)
        : stmt(
            'fts_tt_all',
            'SELECT DISTINCT thuc_the_id FROM fts_thuc_the WHERE fts_thuc_the MATCH ? LIMIT 800',
          ).all(matchExpr);
      candidateIds = rows.map((r) => r.thuc_the_id);
    } catch {
      candidateIds = [];
    }
    if (!candidateIds.length) return [];

    const layTt = stmt(
      'tt_by_id',
      `SELECT id, chuong, ten, ngon, nguon, lop_ten, ten_khac_json, thuoc_json, dinh_nghia_json, chot_json, hoi_khach_json
       FROM thuc_the WHERE id = ?`,
    );

    const reChinh = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${thoatRegex(q)}(?![\\p{L}\\p{N}\\p{M}])`, 'u');
    const reKhongDau = !coDau
      ? new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${thoatRegex(qKo)}(?![\\p{L}\\p{N}\\p{M}])`, 'u')
      : null;

    const nhomKhop = (x) => (x.lop === 'BO_TRO' ? (x.vaCham ? 3 : 2) : THU_LOP_TT[x.lop] ?? 1);
    const hangKhop = (x) =>
      100 * nhomKhop(x) +
      (x.laTenChinh ? 0 : 10) +
      (x.kieuKhop === 'TRUNG' ? 0 : x.kieuKhop === 'CHUA_CUM' ? 1 : 2);
    const laTrongCau = (x) => (x.kieuKhop === 'NAM_TRONG_CAU' || x.kieuKhop === 'KHONG_DAU' ? 1 : 0);

    const ra = [];
    const daiCua = new Map();

    for (const id of candidateIds) {
      const row = layTt.get(id);
      if (!row) continue;
      const tenKhac = JSON.parse(row.ten_khac_json);
      const danhSachTen = [
        { ten: row.ten, ngon: row.ngon, lop: row.lop_ten, nguon: row.nguon, laTenChinh: true },
        ...tenKhac.map((x) => ({ ...x, laTenChinh: false })),
      ];

      const khop = [];
      for (const x of danhSachTen) {
        const k = chuanKhopThucThe(x.ten);
        if (!k) continue;
        let kieuKhop = null;
        if (reChinh.test(k)) {
          kieuKhop = k === q ? 'TRUNG' : 'CHUA_CUM';
        } else if (k.length < q.length && duDaiNguoc(k) && namTronRanhGioi(k, q)) {
          kieuKhop = 'NAM_TRONG_CAU';
        } else if (reKhongDau) {
          const kKo = boDauTiengViet(k);
          if (reKhongDau.test(kKo)) {
            kieuKhop = kKo === qKo ? 'KHONG_DAU' : 'KHONG_DAU';
          } else if (kKo.length < qKo.length && duDaiNguoc(kKo) && namTronRanhGioi(kKo, qKo)) {
            kieuKhop = 'KHONG_DAU';
          }
        }
        if (!kieuKhop) continue;
        khop.push({
          dai: [...k].length,
          ra: {
            ten: x.ten,
            lop: x.lop,
            nguon: x.nguon,
            ngon: x.ngon,
            laTenChinh: x.laTenChinh,
            kieuKhop,
            ...(x.vaCham ? { vaCham: true, vaChamVoi: x.vaChamVoi } : {}),
          },
        });
      }
      if (!khop.length) continue;

      khop.sort(
        (a, b) =>
          laTrongCau(a.ra) - laTrongCau(b.ra) ||
          (laTrongCau(a.ra) ? (nhomKhop(a.ra) === 3) - (nhomKhop(b.ra) === 3) || b.dai - a.dai : 0) ||
          hangKhop(a.ra) - hangKhop(b.ra),
      );
      const k0 = khop[0].ra;
      const vaCham = nhomKhop(k0) === 3;
      const item = {
        id: row.id,
        chuong: row.chuong,
        ten: row.ten,
        ngon: row.ngon,
        nguon: row.nguon,
        khop: khop.map((x) => x.ra),
        kieuKhop: k0.kieuKhop,
        lopKhop: k0.lop,
        vaCham,
        thuoc: JSON.parse(row.thuoc_json),
        dinhNghia: JSON.parse(row.dinh_nghia_json),
        chot: row.chot_json ? JSON.parse(row.chot_json) : null,
        ...(row.hoi_khach_json ? { hoiKhach: JSON.parse(row.hoi_khach_json) } : {}),
      };
      daiCua.set(item, khop[0].dai);
      ra.push(item);
    }

    const coTrung = (r) => (r.khop.some((k) => k.kieuKhop === 'TRUNG') ? 0 : 1);
    const chiPhu = (r) => (r.kieuKhop === 'NAM_TRONG_CAU' || r.kieuKhop === 'KHONG_DAU' ? 1 : 0);

    return ra
      .sort(
        (a, b) =>
          chiPhu(a) - chiPhu(b) ||
          (chiPhu(a) ? a.vaCham - b.vaCham || daiCua.get(b) - daiCua.get(a) : 0) ||
          nhomKhop(a.khop[0]) - nhomKhop(b.khop[0]) ||
          coTrung(a) - coTrung(b) ||
          (a.id < b.id ? -1 : 1),
      )
      .slice(0, Math.max(1, Math.trunc(gioiHan)));
  }

  function layCanhLuat(tuId, { loai = null } = {}) {
    if (loai) {
      return stmt(
        'canh_loai',
        `SELECT tu_id, loai, den_id, cau_bang_chung, hieu_luc_tu, hieu_luc_den
         FROM canh_luat WHERE tu_id = ? AND loai = ? ORDER BY den_id ASC`,
      ).all(String(tuId), String(loai));
    }
    return stmt(
      'canh_all',
      `SELECT tu_id, loai, den_id, cau_bang_chung, hieu_luc_tu, hieu_luc_den
       FROM canh_luat WHERE tu_id = ? ORDER BY loai ASC, den_id ASC`,
    ).all(String(tuId));
  }

  /** Thực thi câu lệnh SQL thô trên kết nối hiện tại (dùng để kiểm chứng chế độ chỉ-đọc `query_only = ON`). */
  function thucThiSql(sql) {
    if (daDong) throw new Error('Đầu đọc hs-pack đã đóng.');
    return db.exec(sql);
  }

  function layPragma(tenPragma) {
    if (!/^[a-z_]+$/i.test(tenPragma)) throw new Error(`Tên PRAGMA không hợp lệ: ${tenPragma}`);
    return db.prepare(`PRAGMA ${tenPragma}`).get();
  }

  function dong() {
    if (!daDong) {
      stmts.clear();
      db.close();
      daDong = true;
    }
  }

  return {
    layMeta,
    layCauGoc,
    timCauFts,
    timThucThe,
    layCanhLuat,
    thucThiSql,
    layPragma,
    dong,
  };
}

/** Đọc đúng 1 trang gói nút tĩnh từ thư mục `nut-bac/`. */
export function docTrangNutBac(nutBacDir, nutHoacTep) {
  const tenTep = String(nutHoacTep).endsWith('.json')
    ? String(nutHoacTep)
    : `${tenTepGocNut(nutHoacTep)}.json`;
  const duongDan = path.join(nutBacDir, tenTep);
  if (!fs.existsSync(duongDan)) return null;
  return JSON.parse(fs.readFileSync(duongDan, 'utf8'));
}

const MANG_TRANG_NUT_BAC = [
  'con',
  'dieuKienTaiNut',
  'dieuKienCon',
  'giaiChong',
  'diemMoHo',
  'canCu',
  'phamVi',
  'loaiTru',
  'dinhNghiaCungPhan',
  'uuTien',
  'trucChinh',
  'canhTranh',
  'tenKhac',
];

/**
 * Đọc và ghép trọn vẹn mọi trang (`<nut>.json` -> `<nut>__p1.json` -> `<nut>__p2.json` ...) của một nút cha,
 * khôi phục 100 phần 100 mọi điều kiện, loại trừ, điểm mơ hồ (kể cả các mục lớn đã tách mảnh liên trang).
 */
export function ghepGoiNutBac(nutBacDir, nutId) {
  const trangDau = docTrangNutBac(nutBacDir, nutId);
  if (!trangDau) return null;

  const cacTrang = [trangDau];
  const daTham = new Set([trangDau.tep]);
  let tiep = trangDau.trangTiep;
  while (tiep) {
    if (daTham.has(tiep)) throw new Error(`Phát hiện vòng lặp trangTiep tại ${tiep}`);
    daTham.add(tiep);
    const t = docTrangNutBac(nutBacDir, tiep);
    if (!t) throw new Error(`Đứt chuỗi trangTiep: thiếu tệp ${tiep}`);
    cacTrang.push(t);
    tiep = t.trangTiep;
  }

  const ketQua = {
    khuon: trangDau.khuon,
    nut: trangDau.nut,
    cha: trangDau.cha,
    chuong: trangDau.chuong,
    phan: trangDau.phan ?? null,
    loaiNut: trangDau.loaiNut,
    ten: trangDau.ten,
    vanTayGoi: trangDau.vanTayGoi ?? null,
    soTrangDaGhep: cacTrang.length,
  };

  const boDemManh = new Map(); // `${kenh}|${chiSo}` -> Map(phan -> chuoi)
  const danhSachTam = new Map();
  for (const kenh of MANG_TRANG_NUT_BAC) danhSachTam.set(kenh, []);

  for (const tr of cacTrang) {
    for (const kenh of MANG_TRANG_NUT_BAC) {
      const mang = tr[kenh];
      if (!Array.isArray(mang)) continue;
      for (const muc of mang) {
        if (muc && muc.__manhLon === true) {
          const khoa = `${muc.kenh}|${muc.chiSo}`;
          if (!boDemManh.has(khoa)) {
            boDemManh.set(khoa, { kenh: muc.kenh, chiSo: muc.chiSo, tongPhan: muc.tongPhan, cacPhan: new Map() });
          }
          boDemManh.get(khoa).cacPhan.set(muc.phan, muc.chuoi);
          if (boDemManh.get(khoa).cacPhan.size === muc.tongPhan) {
            const g = boDemManh.get(khoa);
            let jsonStr = '';
            for (let p = 0; p < g.tongPhan; p += 1) {
              if (!g.cacPhan.has(p)) throw new Error(`Thiếu mảnh ${p}/${g.tongPhan} của ${khoa}`);
              jsonStr += g.cacPhan.get(p);
            }
            danhSachTam.get(g.kenh).push(JSON.parse(jsonStr));
            boDemManh.delete(khoa);
          }
        } else {
          danhSachTam.get(kenh).push(muc);
        }
      }
    }
  }

  if (boDemManh.size > 0) {
    throw new Error(`Còn ${boDemManh.size} mục lớn chưa ghép đủ mảnh tại nút ${trangDau.nut}`);
  }

  for (const kenh of MANG_TRANG_NUT_BAC) {
    const ds = danhSachTam.get(kenh);
    if (ds.length > 0) ketQua[kenh] = ds;
  }

  return ketQua;
}

/**
 * Duyệt đệ quy từ một nút gốc (vd `'bieu:8703'` hoặc `'8703'`) xuống toàn bộ cây nút cha con trong `nut-bac/`
 * và gom lại mọi bản ghi điều kiện / giải chồng / điểm mơ hồ để đối chiếu bảo toàn dữ liệu.
 */
export function ghepCayNutBac(nutBacDir, nutGocId) {
  const gocChuan = /^\d{4,8}$/.test(String(nutGocId)) ? `bieu:${nutGocId}` : String(nutGocId);
  const hangDoi = [gocChuan];
  const daDuyet = new Set();
  const cacNutCha = [];
  const tatCaDieuKien = [];
  const tatCaDiemMoHo = [];
  const tatCaConLa = [];

  while (hangDoi.length > 0) {
    const hienTai = hangDoi.shift();
    if (daDuyet.has(hienTai)) continue;
    daDuyet.add(hienTai);
    const goi = ghepGoiNutBac(nutBacDir, hienTai);
    if (!goi) continue;
    cacNutCha.push(goi);

    for (const d of goi.dieuKienTaiNut || []) tatCaDieuKien.push(d);
    for (const d of goi.dieuKienCon || []) tatCaDieuKien.push(d);
    for (const g of goi.giaiChong || []) tatCaDieuKien.push(g);
    for (const m of goi.diemMoHo || []) tatCaDiemMoHo.push(m);

    for (const c of goi.con || []) {
      if (c.laLa) tatCaConLa.push(c);
      else hangDoi.push(c.nut);
    }
  }

  return {
    nutGoc: gocChuan,
    soNutCha: cacNutCha.length,
    cacNutCha,
    dieuKien: tatCaDieuKien,
    diemMoHo: tatCaDiemMoHo,
    conLa: tatCaConLa,
  };
}
