#!/usr/bin/env node
/**
 * scripts/chi-muc-nhung-nhom-luat.mjs — Chi muc nhung nhom 4 so SACH chi tu bieu thue va chu giai (#3112).
 *
 * Quy tac giu sach phep do (#3112 muc 4):
 *   - TUYET DOI KHONG doc `data/precedents.json`, `data/luat-goc/thong-bao.jsonl`, `data/oz-gold*`, hay `data/thuc-the/`.
 *   - CHI doc hai nguon luat goc: `data/luat-goc/bieu.jsonl` (ten nhom 4 so va ten phan nhom 6 so khong phai "Loai khac")
 *     va `data/chu-giai-heading.json` (`bao_gom` va `nhom`).
 *   - Dung chung singleton `khoiTaoModel()` cua `lib/embed-pool.js` (`Xenova/multilingual-e5-small` q8) ma KHONG bat `HS_EMBED_POOL`.
 *   - Ho tro tien ich kiem tra nguon goc `data/gd0/index-e5-small.json` de xac nhan co lan mo ta hang thuc te / tien le hay khong.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { dataReadPath } = require(path.join(ROOT, 'lib/data-paths.js'));

const MODEL_MAC_DINH = process.env.GD0_MODEL || 'Xenova/multilingual-e5-small';
const DTYPE_MAC_DINH = process.env.GD0_DTYPE || 'q8';
const PHIEN_BAN_CHI_MUC = 'chi-muc-nhung-nhom-sach@1';
const RE_LOAI_KHAC = /^(?:-\s*)*lo[aạ]i\s+kh[aá]c\b/iu;

function donKhoangTrang(s) {
  return String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

function boGachDau(s) {
  return donKhoangTrang(String(s || '').replace(/^[-–—\s]+/, ''));
}

function rutGon(s, tran) {
  const sach = donKhoangTrang(s);
  return sach.length > tran ? sach.slice(0, tran).trim() : sach;
}

function chuanHoaVector(vec) {
  let binhPhuong = 0;
  for (let i = 0; i < vec.length; i += 1) binhPhuong += vec[i] * vec[i];
  const chuan = Math.sqrt(binhPhuong) || 1;
  return Array.from(vec, (x) => Math.round((x / chuan) * 100000) / 100000);
}

/**
 * Kiem tra nguon goc `data/gd0/index-e5-small.json` hien co trong kho (#3112 muc 4).
 */
export function kiemTraChiMucGd0HienCo({
  gd0Path = dataReadPath('gd0/index-e5-small.json'),
  precedentsPath = dataReadPath('precedents.json'),
  scriptGd0Path = path.join(ROOT, 'scripts/gd0/j2-build-index.mjs'),
} = {}) {
  const index = JSON.parse(fs.readFileSync(gd0Path, 'utf8'));
  const precedents = fs.existsSync(precedentsPath) ? JSON.parse(fs.readFileSync(precedentsPath, 'utf8')) : {};
  const nhan4 = index.nhan4 || {};
  const maList = Object.keys(nhan4);
  let soNhomCoDauPhanCach = 0;
  let soNhomChiTenBieu = 0;
  for (const ma of maList) {
    const val = String(nhan4[ma] || '');
    if (val.includes('¶')) soNhomCoDauPhanCach += 1;
    else soNhomChiTenBieu += 1;
  }
  let soTrungTienLe = 0;
  const mauTrungTienLe = [];
  for (const ds of Object.values(precedents)) {
    for (const r of (Array.isArray(ds) ? ds : [])) {
      const h4 = String(r?.outcome || '').replace(/\D/g, '').slice(0, 4);
      const ten = String(r?.productName || '').trim().slice(0, 60);
      if (h4 && ten.length >= 15 && String(nhan4[h4] || '').includes(ten)) {
        soTrungTienLe += 1;
        if (mauTrungTienLe.length < 5) mauTrungTienLe.push({ ma4: h4, doan: ten });
      }
    }
  }
  const nguonScript = fs.existsSync(scriptGd0Path) ? fs.readFileSync(scriptGd0Path, 'utf8') : '';
  return {
    meta: index.meta || null,
    soNhom4: maList.length,
    soPn6: Object.keys(index.vec6 || {}).length,
    soNhomCoMoTaThucTe: soNhomCoDauPhanCach,
    soNhomChiTenBieu,
    soTrungChuoiTienLe: soTrungTienLe,
    mauTrungTienLe,
    coDocOzGoldTrongScript: nguonScript.includes('oz-gold-final.jsonl'),
    coDocPrecedentsTrongScript: nguonScript.includes('precedents.json'),
    sachChoDoThuocDo: soNhomCoDauPhanCach === 0 && soTrungTienLe === 0,
  };
}

/**
 * Thu thap van ban nhom 4 so SACH chi tu `data/luat-goc/bieu.jsonl` va `data/chu-giai-heading.json`.
 */
export function thuThapVanBanNhomSach({
  bieuPath = dataReadPath('luat-goc/bieu.jsonl'),
  chuGiaiPath = dataReadPath('chu-giai-heading.json'),
} = {}) {
  const bieuDong = fs.readFileSync(bieuPath, 'utf8').split('\n').filter((d) => d.trim()).map(JSON.parse);
  const chuGiai = JSON.parse(fs.readFileSync(chuGiaiPath, 'utf8'));

  const tenNhom4 = new Map();
  const tenPn6 = new Map();
  for (const row of bieuDong) {
    const id = String(row?.id || '');
    const m4 = /^bieu:(\d{4})$/.exec(id);
    if (m4) {
      if (!m4[1].startsWith('77')) tenNhom4.set(m4[1], boGachDau(row.nguyenVan));
      continue;
    }
    const m6 = /^bieu:(\d{6})$/.exec(id);
    if (m6) {
      const h4 = m6[1].slice(0, 4);
      if (h4.startsWith('77')) continue;
      const ten = boGachDau(row.nguyenVan);
      if (!ten || RE_LOAI_KHAC.test(ten)) continue;
      if (!tenPn6.has(h4)) tenPn6.set(h4, []);
      const ds = tenPn6.get(h4);
      if (!ds.includes(ten)) ds.push(ten);
    }
  }

  const maList = [...tenNhom4.keys()].sort();
  const muc = {};
  for (const ma4 of maList) {
    const tenBieu = tenNhom4.get(ma4) || '';
    const dsCon = (tenPn6.get(ma4) || []).slice(0, 6).join(' | ');
    const vanBanBieu = rutGon([tenBieu, dsCon].filter(Boolean).join(' ; '), 550);

    const cg = chuGiai[ma4] || {};
    const baoGom = donKhoangTrang(cg.bao_gom || '');
    const moTaNhom = donKhoangTrang(cg.nhom || '');
    const vanBanChuGiai = rutGon([tenBieu, baoGom, moTaNhom].filter(Boolean).join(' — '), 550);

    muc[ma4] = {
      ma4,
      vanBanBieu: vanBanBieu || tenBieu,
      vanBanChuGiai: vanBanChuGiai || vanBanBieu || tenBieu,
    };
  }

  const shaNguon = crypto
    .createHash('sha256')
    .update(JSON.stringify({ phienBan: PHIEN_BAN_CHI_MUC, model: MODEL_MAC_DINH, dtype: DTYPE_MAC_DINH, muc }))
    .digest('hex');

  return { muc, maList, shaNguon };
}

async function nhungDanhSach(vanBanList, { prefix = 'passage: ', embedder = null, batchSize = 32 } = {}) {
  const chuan = vanBanList.map((s) => donKhoangTrang(s).slice(0, 600));
  if (typeof embedder === 'function') {
    const out = [];
    for (const s of chuan) {
      const v = await embedder(s, { query: prefix === 'query: ', prefix });
      out.push(chuanHoaVector(v));
    }
    return out;
  }
  const embedPool = require(path.join(ROOT, 'lib/embed-pool.js'));
  const ext = await embedPool.khoiTaoModel();
  if (!ext) throw new Error('Khong khoi tao duoc model e5-small');
  const out = [];
  for (let i = 0; i < chuan.length; i += batchSize) {
    const lat = chuan.slice(i, i + batchSize).map((s) => `${prefix}${s}`);
    const res = await ext(lat, { pooling: 'mean', normalize: true });
    const dim = res.dims?.[1] || 384;
    const data = res.odata || res.data;
    for (let j = 0; j < lat.length; j += 1) {
      const vec = new Array(dim);
      const offset = j * dim;
      for (let d = 0; d < dim; d += 1) vec[d] = Math.round(Number(data[offset + d]) * 100000) / 100000;
      out.push(vec);
    }
  }
  return out;
}

const chiMucTrongBoNho = new Map();
const boDemQueryTrongBoNho = new Map();
const tepDemQueryDaNap = new Set();

function duongDanDemQuery(cacheDir, shaNguon) {
  return path.join(cacheDir, `hs-3112-query-e5-${shaNguon.slice(0, 12)}.json`);
}

function napDemQueryTuDia(cacheDir, shaNguon) {
  const tep = duongDanDemQuery(cacheDir, shaNguon);
  if (tepDemQueryDaNap.has(tep)) return;
  tepDemQueryDaNap.add(tep);
  if (!fs.existsSync(tep)) return;
  try {
    const obj = JSON.parse(fs.readFileSync(tep, 'utf8'));
    for (const [k, v] of Object.entries(obj || {})) {
      if (Array.isArray(v) && v.length) boDemQueryTrongBoNho.set(k, v);
    }
  } catch {
    // Bo qua tep dem query hong
  }
}

export function luuDemQueryRaDia({ cacheDir = os.tmpdir(), shaNguon }) {
  if (!cacheDir || !shaNguon || !boDemQueryTrongBoNho.size) return null;
  const tep = duongDanDemQuery(cacheDir, shaNguon);
  const obj = {};
  for (const [k, v] of boDemQueryTrongBoNho.entries()) obj[k] = v;
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(tep, JSON.stringify(obj));
  return tep;
}

/**
 * Dung hoac nap chi muc nhung nhom SACH (bieu thue + chu giai) tu cache tat dinh theo shaNguon.
 */
export async function dungHoacTaiChiMucNhungNhomSach({
  embedder = null,
  cacheDir = os.tmpdir(),
  ghiCache = true,
  bieuPath,
  chuGiaiPath,
} = {}) {
  const { muc, maList, shaNguon } = thuThapVanBanNhomSach({ bieuPath, chuGiaiPath });
  if (!embedder && chiMucTrongBoNho.has(shaNguon)) {
    return chiMucTrongBoNho.get(shaNguon);
  }
  const cachePath = cacheDir ? path.join(cacheDir, `hs-3112-chi-muc-nhung-sach-${shaNguon.slice(0, 16)}.json`) : null;
  if (!embedder && cachePath && fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (cached?.meta?.shaNguon === shaNguon && cached.vecBieu && cached.vecChuGiai) {
        chiMucTrongBoNho.set(shaNguon, cached);
        return cached;
      }
    } catch {
      // Dung lai neu cache hong
    }
  }

  const dsBieuTxt = maList.map((m) => muc[m].vanBanBieu);
  const dsCgTxt = maList.map((m) => muc[m].vanBanChuGiai);
  const vBieuArr = await nhungDanhSach(dsBieuTxt, { prefix: 'passage: ', embedder });
  const vCgArr = await nhungDanhSach(dsCgTxt, { prefix: 'passage: ', embedder });

  const vecBieu = {};
  const vecChuGiai = {};
  for (let i = 0; i < maList.length; i += 1) {
    vecBieu[maList[i]] = vBieuArr[i];
    vecChuGiai[maList[i]] = vCgArr[i];
  }

  const chiMuc = {
    meta: {
      phienBan: PHIEN_BAN_CHI_MUC,
      model: MODEL_MAC_DINH,
      dtype: DTYPE_MAC_DINH,
      nguon: ['data/luat-goc/bieu.jsonl', 'data/chu-giai-heading.json'],
      loaiBo: ['data/precedents.json', 'data/luat-goc/thong-bao.jsonl', 'data/oz-gold-final.jsonl', 'data/thuc-the/'],
      soNhom4: maList.length,
      shaNguon,
    },
    vecBieu,
    vecChuGiai,
  };

  if (!embedder) {
    chiMucTrongBoNho.set(shaNguon, chiMuc);
    if (ghiCache && cachePath) {
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(cachePath, JSON.stringify(chiMuc));
    }
  }
  return chiMuc;
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length && i < b.length; i += 1) s += a[i] * b[i];
  return s;
}

/**
 * Goi y top-k nhom 4 so bang chi muc nhung nhom SACH.
 * Tinh diem moi nhom bang max(dot(q, vecBieu[ma]), dot(q, vecChuGiai[ma])).
 */
export async function goiYNhomNhungSach(moTa, {
  k = 5,
  choPhepChuong98 = false,
  embedder = null,
  chiMuc = null,
  cacheDir = os.tmpdir(),
} = {}) {
  const q = donKhoangTrang(moTa).slice(0, 600);
  if (q.length < 2) return [];
  const idx = chiMuc || await dungHoacTaiChiMucNhungNhomSach({ embedder, cacheDir });
  const shaNguon = idx.meta?.shaNguon || 'test';
  let vecQ = null;
  const khoaQ = `${shaNguon}|${q}`;
  if (!embedder) {
    if (cacheDir) napDemQueryTuDia(cacheDir, shaNguon);
    vecQ = boDemQueryTrongBoNho.get(khoaQ) || null;
  }
  if (!vecQ) {
    const [v] = await nhungDanhSach([q], { prefix: 'query: ', embedder, batchSize: 1 });
    vecQ = v;
    if (!embedder && vecQ) boDemQueryTrongBoNho.set(khoaQ, vecQ);
  }
  const ds = [];
  for (const ma4 of Object.keys(idx.vecBieu || {})) {
    if (!choPhepChuong98 && ma4.startsWith('98')) continue;
    const d1 = dot(vecQ, idx.vecBieu[ma4]);
    const d2 = idx.vecChuGiai?.[ma4] ? dot(vecQ, idx.vecChuGiai[ma4]) : d1;
    const diem = Math.round(Math.max(d1, d2) * 10000) / 10000;
    ds.push({ ma: ma4, diem });
  }
  ds.sort((a, b) => (b.diem - a.diem) || (a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : 0));
  const gioiHan = Math.max(1, Math.floor(Number(k) || 5));
  return ds.slice(0, gioiHan);
}

/**
 * Tron xen ke thu tu doc hien co (pheu/ho so) voi top-k nhom nhung (mot cua pheu, mot cua nhung), khu trung lap.
 */
export function tronXenKeThuTuDoc(thuTuHienCo, dsNhung, gioiHan = 40) {
  const T = Array.isArray(thuTuHienCo) ? thuTuHienCo.map(String) : [];
  const E = Array.isArray(dsNhung) ? dsNhung.map((x) => (typeof x === 'string' ? x : x?.ma)).filter(Boolean) : [];
  const ra = [];
  const daCo = new Set();
  const them = (ma) => {
    if (!/^\d{4}$/.test(ma) || daCo.has(ma) || ra.length >= gioiHan) return;
    daCo.add(ma);
    ra.push(ma);
  };
  const maxLen = Math.max(T.length, E.length);
  for (let i = 0; i < maxLen && ra.length < gioiHan; i += 1) {
    if (i < T.length) them(T[i]);
    if (i < E.length) them(E[i]);
  }
  for (let i = maxLen; i < T.length && ra.length < gioiHan; i += 1) them(T[i]);
  return ra;
}

/**
 * Bo sung nhom nhung ma thu tu doc hien co CHUA CO, dat ngay sau 5 nhom dau (#3112 cach b).
 */
export function boSungSauTop5(thuTuHienCo, dsNhung, gioiHan = 40) {
  const T = Array.isArray(thuTuHienCo) ? thuTuHienCo.map(String) : [];
  const daCoTrongPheu = new Set(T);
  const E = Array.isArray(dsNhung) ? dsNhung.map((x) => (typeof x === 'string' ? x : x?.ma)).filter(Boolean) : [];
  const boSung = [];
  const daBoSung = new Set();
  for (const ma of E) {
    if (!/^\d{4}$/.test(ma) || daCoTrongPheu.has(ma) || daBoSung.has(ma)) continue;
    daBoSung.add(ma);
    boSung.push(ma);
  }
  const ghep = [...T.slice(0, 5), ...boSung, ...T.slice(5)];
  const ra = [];
  const thay = new Set();
  for (const ma of ghep) {
    if (!/^\d{4}$/.test(ma) || thay.has(ma)) continue;
    thay.add(ma);
    ra.push(ma);
    if (ra.length >= gioiHan) break;
  }
  return ra;
}

/** Lam am truoc query embedding cho tap ca do de 14 luot CLI chay nhanh va nhat quan. */
export async function lamAmQueryNhung({ dsMoTa = [], cacheDir = os.tmpdir(), embedder = null } = {}) {
  const idx = await dungHoacTaiChiMucNhungNhomSach({ embedder, cacheDir });
  const shaNguon = idx.meta.shaNguon;
  if (!embedder && cacheDir) napDemQueryTuDia(cacheDir, shaNguon);
  const thieu = [];
  const daCo = new Set();
  for (const raw of dsMoTa) {
    const q = donKhoangTrang(raw).slice(0, 600);
    if (q.length < 2) continue;
    const khoaQ = `${shaNguon}|${q}`;
    if (!boDemQueryTrongBoNho.has(khoaQ) && !daCo.has(q)) {
      daCo.add(q);
      thieu.push(q);
    }
  }
  if (thieu.length) {
    const vecs = await nhungDanhSach(thieu, { prefix: 'query: ', embedder, batchSize: 32 });
    for (let i = 0; i < thieu.length; i += 1) {
      boDemQueryTrongBoNho.set(`${shaNguon}|${thieu[i]}`, vecs[i]);
    }
    if (!embedder && cacheDir) luuDemQueryRaDia({ cacheDir, shaNguon });
  }
  return { chiMuc: idx, soMoTaMoiNhung: thieu.length, tongDemQuery: boDemQueryTrongBoNho.size };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  const argv = process.argv.slice(2);
  if (argv.includes('--kiem-gd0')) {
    console.log(JSON.stringify(kiemTraChiMucGd0HienCo(), null, 2));
  } else if (argv.includes('--dung-sach')) {
    const t0 = Date.now();
    const idx = await dungHoacTaiChiMucNhungNhomSach({});
    console.log(JSON.stringify({ ...idx.meta, ms: Date.now() - t0 }, null, 2));
  } else {
    console.log('Dung: --kiem-gd0 | --dung-sach');
  }
}
