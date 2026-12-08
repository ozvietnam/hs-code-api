// lib/tri-thuc/hs-pack-v2.js — Ha tang D4 hs-pack@v2 (M2d): dong goi & doc anh chup SQLite chi-doc.
// - Dung node:sqlite { DatabaseSync } & node:crypto sha256, 0 thu vien ngoai, 0 doc bien moi truong, 0 ghi data/.
// - Cau luat khop tuyet doi ghim-toa-do.chu(id); ten thuc the dung thuc-the.chuanKhop va kep ngay hieu luc VN.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { chuanKhop } = require('./thuc-the');

const KHUON_PACK = 'hs-pack@v2';
const GOC_MAC_DINH = path.join(__dirname, '..', '..');
const RE_CHUONG_LUAT = /^(?:bieu|chuong|nhom|pn|wco):(\d{2})/;
const RE_CHUONG_TB = /^tb:[^:]+:(\d{2})/;
const RE_TEP_THUC_THE = /^(\d{2})\.jsonl$/;

function chuanDsChuong(dsChuong) {
  if (!Array.isArray(dsChuong) || dsChuong.length === 0) return null;
  const tap = new Set();
  for (const c of dsChuong) {
    const ch = String(c ?? '').trim().padStart(2, '0');
    if (/^\d{2}$/.test(ch)) tap.add(ch);
  }
  return tap;
}

function rutChuongTuNut(o) {
  const id = String(o?.id ?? '');
  const m = id.match(RE_CHUONG_LUAT);
  if (m) return m[1];
  if (id.startsWith('tb:')) {
    const ma = String(o?.maLucBanHanh ?? '');
    if (/^\d{2}/.test(ma)) return ma.slice(0, 2);
    const mTb = id.match(RE_CHUONG_TB);
    if (mTb) return mTb[1];
  }
  return null;
}

function thuocDsChuong(o, chuongSet) {
  if (!chuongSet) return true;
  const ch = rutChuongTuNut(o);
  if (ch === null) return true; // phan, gir, sen dung chung
  return chuongSet.has(ch);
}

function docJsonl(tep, xuLy) {
  if (!fs.existsSync(tep)) return;
  const noiDung = fs.readFileSync(tep, 'utf8');
  for (const dong of noiDung.split('\n')) {
    if (!dong) continue;
    try {
      xuLy(JSON.parse(dong));
    } catch {
      // bo dong hong
    }
  }
}

/**
 * Bam tat dinh sha256 noi dung cac tep nguon da sap xep.
 * @param {string[]} danhSachTep
 * @returns {string}
 */
function tinhBundleSha(danhSachTep) {
  if (!Array.isArray(danhSachTep)) {
    throw new TypeError('danhSachTep phai la mang duong dan tep');
  }
  const ds = [...new Set(danhSachTep.map((p) => String(p)))].sort();
  const h = createHash('sha256');
  for (const tep of ds) {
    const buf = fs.readFileSync(tep);
    h.update(`${buf.length}\0`, 'utf8');
    h.update(buf);
  }
  return h.digest('hex');
}

function thuThapTepNguon(thuMucGoc, chuongSet) {
  const luatGocDir = path.join(thuMucGoc, 'data', 'luat-goc');
  const cauDir = path.join(luatGocDir, 'cau');
  const thucTheDir = path.join(thuMucGoc, 'data', 'thuc-the');

  const tepLuat = fs.existsSync(luatGocDir)
    ? fs.readdirSync(luatGocDir)
      .filter((f) => f.endsWith('.jsonl'))
      .sort()
      .map((f) => path.join(luatGocDir, f))
    : [];

  const tepCau = fs.existsSync(cauDir)
    ? fs.readdirSync(cauDir)
      .filter((f) => f.endsWith('.jsonl'))
      .sort()
      .map((f) => path.join(cauDir, f))
    : [];

  const tepThucThe = [];
  if (fs.existsSync(thucTheDir)) {
    for (const f of fs.readdirSync(thucTheDir).sort()) {
      const m = f.match(RE_TEP_THUC_THE);
      if (!m) continue;
      const ch = m[1];
      if (chuongSet && !chuongSet.has(ch)) continue;
      tepThucThe.push({ chuong: ch, tep: path.join(thucTheDir, f) });
    }
  }

  return { tepLuat, tepCau, tepThucThe };
}

/**
 * Dong goi du lieu data/luat-goc va data/thuc-the thanh SQLite chi-doc + .manifest.json.
 */
function dongGoiHsPackV2({
  thuMucGoc = GOC_MAC_DINH,
  tepSqliteRa,
  tepManifestRa,
  dsChuong,
  ngayTao,
} = {}) {
  if (!tepSqliteRa) {
    throw new Error('Thieu tham so bat buoc: tepSqliteRa');
  }
  const t0 = performance.now();
  const goc = path.resolve(thuMucGoc);
  const sqliteOut = path.resolve(tepSqliteRa);
  const manifestOut = tepManifestRa
    ? path.resolve(tepManifestRa)
    : (sqliteOut.endsWith('.sqlite')
      ? `${sqliteOut.slice(0, -7)}.manifest.json`
      : `${sqliteOut}.manifest.json`);

  const chuongSet = chuanDsChuong(dsChuong);
  const { tepLuat, tepCau, tepThucThe } = thuThapTepNguon(goc, chuongSet);

  const tatCaTep = [
    ...tepLuat,
    ...tepCau,
    ...tepThucThe.map((x) => x.tep),
  ];
  const bundleSha = tinhBundleSha(tatCaTep);
  const ngayTaoIso = ngayTao || new Date().toISOString();

  // Nap van ban goc theo dung chuan ghim-toa-do.js (NFC truoc khi slice)
  const van = new Map();
  for (const tep of tepLuat) {
    docJsonl(tep, (o) => {
      if (o && o.id && typeof o.nguyenVan === 'string' && thuocDsChuong(o, chuongSet)) {
        van.set(o.id, o.nguyenVan.normalize('NFC'));
      }
    });
  }

  fs.mkdirSync(path.dirname(sqliteOut), { recursive: true });
  fs.mkdirSync(path.dirname(manifestOut), { recursive: true });

  const tepTam = `${sqliteOut}.tmp-${process.pid}-${Date.now()}`;
  let db = null;
  let soCauLuat = 0;
  let soThucThe = 0;
  let soChiMucTen = 0;

  try {
    db = new DatabaseSync(tepTam);
    db.exec(`
      PRAGMA journal_mode = OFF;
      PRAGMA synchronous = OFF;
      PRAGMA temp_store = MEMORY;

      CREATE TABLE meta (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );

      CREATE TABLE cau_luat (
        id TEXT PRIMARY KEY,
        nut TEXT NOT NULL,
        chu TEXT NOT NULL
      );

      CREATE TABLE thuc_the (
        id TEXT PRIMARY KEY,
        chuong TEXT NOT NULL,
        chot_ma TEXT,
        hieu_luc_tu TEXT,
        hieu_luc_den TEXT,
        json TEXT NOT NULL
      );

      CREATE TABLE chi_muc_ten (
        ten_chuan TEXT NOT NULL,
        thuc_the_id TEXT NOT NULL
      );
    `);

    const insCau = db.prepare('INSERT OR REPLACE INTO cau_luat (id, nut, chu) VALUES (?, ?, ?)');
    const insTt = db.prepare(
      'INSERT OR REPLACE INTO thuc_the (id, chuong, chot_ma, hieu_luc_tu, hieu_luc_den, json) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const insTen = db.prepare('INSERT INTO chi_muc_ten (ten_chuan, thuc_the_id) VALUES (?, ?)');
    const insMeta = db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)');

    db.exec('BEGIN IMMEDIATE');

    // Ghi nut goc (id khong co #) de docCauLuat khop ca nut lan cau nhu ghim-toa-do.chu
    for (const [nutId, chuVan] of van) {
      insCau.run(nutId, nutId, chuVan);
    }

    // Ghi cau toa do (id co #) theo slice(tu, den) tren chuoi NFC
    for (const tep of tepCau) {
      docJsonl(tep, (o) => {
        const id = String(o?.id || '');
        const idx = id.lastIndexOf('#');
        if (idx < 0) return;
        const nut = id.slice(0, idx);
        const v = van.get(nut);
        if (v == null || typeof o.tu !== 'number' || typeof o.den !== 'number') return;
        insCau.run(id, nut, v.slice(o.tu, o.den));
      });
    }

    for (const { chuong, tep } of tepThucThe) {
      docJsonl(tep, (tt) => {
        if (!tt || !tt.id) return;
        const chotMa = (tt.chot && typeof tt.chot.ma === 'string' && tt.chot.ma) ? tt.chot.ma : null;
        const hlTu = (tt.hieuLuc && typeof tt.hieuLuc.tu === 'string' && tt.hieuLuc.tu) ? tt.hieuLuc.tu : null;
        const hlDen = (tt.hieuLuc && typeof tt.hieuLuc.den === 'string' && tt.hieuLuc.den) ? tt.hieuLuc.den : null;

        insTt.run(tt.id, chuong, chotMa, hlTu, hlDen, JSON.stringify(tt));

        const tapTen = new Set();
        const kChinh = chuanKhop(tt.ten);
        if (kChinh) tapTen.add(kChinh);
        if (Array.isArray(tt.tenKhac)) {
          for (const tk of tt.tenKhac) {
            const kPhu = chuanKhop(tk?.ten);
            if (kPhu) tapTen.add(kPhu);
          }
        }
        for (const tenChuan of tapTen) {
          insTen.run(tenChuan, tt.id);
          soChiMucTen += 1;
        }
      });
    }

    soCauLuat = db.prepare('SELECT COUNT(*) AS n FROM cau_luat').get().n;
    soThucThe = db.prepare('SELECT COUNT(*) AS n FROM thuc_the').get().n;

    db.exec(`
      CREATE INDEX idx_cau_luat_nut ON cau_luat(nut);
      CREATE INDEX idx_thuc_the_chuong ON thuc_the(chuong);
      CREATE INDEX idx_thuc_the_chot_ma ON thuc_the(chot_ma);
      CREATE INDEX idx_chi_muc_ten_chuan ON chi_muc_ten(ten_chuan);
      CREATE INDEX idx_chi_muc_ten_tt ON chi_muc_ten(thuc_the_id);
    `);

    const dsChuongStr = chuongSet ? [...chuongSet].sort().join(',') : 'ALL';
    insMeta.run('khuon', KHUON_PACK);
    insMeta.run('bundleSha', bundleSha);
    insMeta.run('ngayTao', ngayTaoIso);
    insMeta.run('soCauLuat', String(soCauLuat));
    insMeta.run('soThucThe', String(soThucThe));
    insMeta.run('dsChuong', dsChuongStr);

    db.exec('COMMIT');
    db.close();
    db = null;

    fs.renameSync(tepTam, sqliteOut);
  } catch (err) {
    if (db) {
      try { db.close(); } catch { /* bo qua */ }
    }
    try { fs.rmSync(tepTam, { force: true }); } catch { /* bo qua */ }
    throw err;
  }

  const manifest = {
    khuon: KHUON_PACK,
    bundleSha,
    ngayTao: ngayTaoIso,
    soCauLuat,
    soThucThe,
  };
  fs.writeFileSync(manifestOut, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    ...manifest,
    soChiMucTen,
    dsChuong: chuongSet ? [...chuongSet].sort() : null,
    tepSqliteRa: sqliteOut,
    tepManifestRa: manifestOut,
    thoiGianMs: Number((performance.now() - t0).toFixed(2)),
  };
}

function chuanNgayVn(ngay) {
  if (ngay == null || ngay === '') return null;
  if (ngay instanceof Date) {
    if (Number.isNaN(ngay.getTime())) throw new Error('ngayHieuLucVn khong hop le');
    return new Date(ngay.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }
  const s = String(ngay).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ms = Date.parse(s);
  if (!Number.isNaN(ms)) {
    return new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }
  throw new Error(`ngayHieuLucVn khong hop le: ${s}`);
}

/**
 * Mo SQLite hs-pack@v2 o che do CHI DOC CUNG (readOnly: true + query_only = ON).
 * Neu expectedBundleSha duoc truyen va lech meta.bundleSha -> dong db va nem Error.code = 'LECH_BUNDLE_SHA'.
 */
function moHsPackV2(tepSqlite, { expectedBundleSha } = {}) {
  const duongDan = path.resolve(String(tepSqlite || ''));
  if (!tepSqlite || !fs.existsSync(duongDan)) {
    throw new Error(`Khong tim thay tep SQLite hs-pack@v2: ${duongDan}`);
  }

  const db = new DatabaseSync(duongDan, { readOnly: true });
  let daDong = false;

  const damBaoMo = () => {
    if (daDong) throw new Error('hs-pack@v2 da dong');
  };

  try {
    db.exec('PRAGMA query_only = ON; PRAGMA mmap_size = 268435456;');

    const metaRows = db.prepare('SELECT k, v FROM meta').all();
    const meta = {};
    for (const r of metaRows) meta[r.k] = r.v;

    if (expectedBundleSha != null) {
      const kyVong = String(expectedBundleSha);
      if (meta.bundleSha !== kyVong) {
        const loi = new Error(
          `Lech bundleSha: ky vong ${kyVong}, thuc te ${meta.bundleSha ?? '(trong)'}`,
        );
        loi.code = 'LECH_BUNDLE_SHA';
        loi.expectedBundleSha = kyVong;
        loi.actualBundleSha = meta.bundleSha ?? null;
        throw loi;
      }
    }

    const stmtCau = db.prepare('SELECT chu FROM cau_luat WHERE id = ?');
    const stmtTimTen = db.prepare(`
      SELECT DISTINCT t.id, t.chuong, t.chot_ma, t.hieu_luc_tu, t.hieu_luc_den, t.json
      FROM chi_muc_ten m
      JOIN thuc_the t ON t.id = m.thuc_the_id
      WHERE m.ten_chuan = ?
      ORDER BY t.id ASC
    `);
    const stmtTimTenNgay = db.prepare(`
      SELECT DISTINCT t.id, t.chuong, t.chot_ma, t.hieu_luc_tu, t.hieu_luc_den, t.json
      FROM chi_muc_ten m
      JOIN thuc_the t ON t.id = m.thuc_the_id
      WHERE m.ten_chuan = ?
        AND (t.hieu_luc_tu IS NULL OR t.hieu_luc_tu <= ?)
        AND (t.hieu_luc_den IS NULL OR ? <= t.hieu_luc_den)
      ORDER BY t.id ASC
    `);

    function docCauLuat(id) {
      damBaoMo();
      if (!id) return null;
      const row = stmtCau.get(String(id));
      return row ? row.chu : null;
    }

    function timThucTheTheoTen(ten, { ngayHieuLucVn } = {}) {
      damBaoMo();
      const k = chuanKhop(ten);
      if (!k) return [];
      const ngay = chuanNgayVn(ngayHieuLucVn);
      const rows = ngay ? stmtTimTenNgay.all(k, ngay, ngay) : stmtTimTen.all(k);
      const ds = rows.map((r) => JSON.parse(r.json));
      ds.sort((a, b) => {
        const aChinh = chuanKhop(a.ten) === k ? 0 : 1;
        const bChinh = chuanKhop(b.ten) === k ? 0 : 1;
        if (aChinh !== bChinh) return aChinh - bChinh;
        return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
      });
      return ds;
    }

    function thongKe() {
      damBaoMo();
      return {
        khuon: meta.khuon || KHUON_PACK,
        bundleSha: meta.bundleSha || null,
        ngayTao: meta.ngayTao || null,
        soCauLuat: Number(meta.soCauLuat || 0),
        soThucThe: Number(meta.soThucThe || 0),
        dsChuong: meta.dsChuong || 'ALL',
      };
    }

    function thucThiSql(sql) {
      damBaoMo();
      return db.exec(sql);
    }

    function dong() {
      if (daDong) return;
      daDong = true;
      db.close();
    }

    return {
      docCauLuat,
      timThucTheTheoTen,
      thongKe,
      thucThiSql,
      dong,
    };
  } catch (err) {
    if (!daDong) {
      daDong = true;
      try { db.close(); } catch { /* bo qua */ }
    }
    throw err;
  }
}

module.exports = {
  KHUON_PACK,
  tinhBundleSha,
  dongGoiHsPackV2,
  moHsPackV2,
  chuanNgayVn,
};
