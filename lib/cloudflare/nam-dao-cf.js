// lib/cloudflare/nam-dao-cf.js — Khung bien dich, doi chung va dieu phoi 5 dao Cloudflare (Chặng CF-1).
// Ban quyen noi bo OZ Viet Nam. Thuan tat dinh: 0 LLM, 0 mang, 0 ghi data/, 0 dung HS_* hay du lieu rieng tu.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { hieuHangBuoc0, napTuDienBuoc0, napTenEnNhom4BieuThue } = require('../tri-thuc/buoc-0-hieu-hang');
const { traCuaTatTuDienChuan } = require('../tri-thuc/tu-dien-chuan-dau-ra');
const { chu } = require('../tri-thuc/ghim-toa-do');
const { searchCandidates } = require('../search-utils');
const { tradeClassifyHints } = require('../trade-classify-hints');
const { matchByText } = require('../confusion-pairs');
const { searchPrecedents } = require('../precedent-search');
const { buildTaxLookup } = require('../tax-lookup');
const { taxData } = require('../data');
const { vatReductionOf } = require('../vat-reduction');
const { chuanNgayVn } = require('../tri-thuc/hs-pack-v2');

const KHUON_CF_5_DAO = 'cf-5-dao@v1';
const GOC_MAC_DINH = path.join(__dirname, '..', '..');
const TRAN_GOI_BYTE = 6500;

/**
 * 5 dao doc lap (A giao B = rong) phia sau Cua Tong oz-hs-cua (10 tai khoan chia 5 cap du phong).
 */
const SO_DO_5_DAO_CF = Object.freeze({
  dao_1_buoc0: Object.freeze({
    id: 'dao_1_buoc0',
    ten: 'Dao 1: Buoc 0, Cua tat tu dien chuan & Tra web',
    taiKhoan: Object.freeze(['tk1', 'tk2']),
    duong: Object.freeze(['/buoc0', '/cua-tat']),
    duLieuChinh: Object.freeze(['tu-dien-chuan', 'buoc-0/tu-dien', 'K_THUONG_MAI', 'K_DE_NHAM', 'oz-b0-tra']),
  }),
  dao_2_chi_muc: Object.freeze({
    id: 'dao_2_chi_muc',
    ten: 'Dao 2: Chi muc Bieu thue, Thuc the & Tien le',
    taiKhoan: Object.freeze(['tk3', 'tk4']),
    duong: Object.freeze(['/chi-muc']),
    duLieuChinh: Object.freeze(['K_BIEU_THUE', 'K_THUC_THE', 'K_TIEN_LE']),
  }),
  dao_3_do_thi: Object.freeze({
    id: 'dao_3_do_thi',
    ten: 'Dao 3: Cau luat khu lap & Do thi loai tru',
    taiKhoan: Object.freeze(['tk5', 'tk6']),
    duong: Object.freeze(['/do-thi']),
    duLieuChinh: Object.freeze(['K_CAU_LUAT', 'K_LOAI_TRU_DO_THI', 'K_LIEN_TUONG']),
  }),
  dao_4_goi_bac: Object.freeze({
    id: 'dao_4_goi_bac',
    ten: 'Dao 4: Goi luat nguyen van <= 6.5 KB',
    taiKhoan: Object.freeze(['tk7', 'tk8']),
    duong: Object.freeze(['/goi', '/goi-nhom']),
    duLieuChinh: Object.freeze(['luat-goc', 'cau_luat_6.5kb']),
  }),
  dao_5_thue_chinh_sach: Object.freeze({
    id: 'dao_5_thue_chinh_sach',
    ten: 'Dao 5: Thue, Chinh sach & Moc hieu luc',
    taiKhoan: Object.freeze(['tk9', 'tk10']),
    duong: Object.freeze(['/thue']),
    duLieuChinh: Object.freeze(['tax.json', 'vat-reduction', 'policyByHs']),
  }),
});

/**
 * Bang phan tuyen chuan cho toan bo 16 tep trong api/.
 */
const BANG_DINH_TUYEN_16_API_CF = Object.freeze([
  Object.freeze({ tep: 'api/tax.js', tang: 'CF_TRUC_TIEP', dao: ['dao_5_thue_chinh_sach'], ghiChu: 'Tra thue theo ma 8 so + vatReduction + mfnTemporary' }),
  Object.freeze({ tep: 'api/notes.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: 'Chu giai chuong/nhom nguyen van' }),
  Object.freeze({ tep: 'api/kg_chapter.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: 'Tom tat tri thuc theo chuong' }),
  Object.freeze({ tep: 'api/customs-types.js', tang: 'CF_TRUC_TIEP', dao: ['dao_5_thue_chinh_sach'], ghiChu: 'Ma loai hinh XNK tinh' }),
  Object.freeze({ tep: 'api/destination-facts.js', tang: 'CF_TRUC_TIEP', dao: ['dao_5_thue_chinh_sach'], ghiChu: 'Du kien thi truong dich tinh' }),
  Object.freeze({ tep: 'api/so-tay-questions.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: 'Cau hoi tat dinh theo nhom' }),
  Object.freeze({ tep: 'api/dataset.js', tang: 'CF_TRUC_TIEP', dao: ['dao_4_goi_bac'], ghiChu: '23 tai nguyen tinh; demand va nhanh kin ve .120' }),
  Object.freeze({ tep: 'api/health.js', tang: 'CF_TRUC_TIEP', dao: ['dao_1_buoc0'], ghiChu: 'Kiem song cua Cua Tong va 5 dao' }),
  Object.freeze({ tep: 'api/search.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_2_chi_muc', 'dao_3_do_thi'], ghiChu: 'Tim ung vien qua chi muc nguoc phi-CPU' }),
  Object.freeze({ tep: 'api/classify.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_1_buoc0', 'dao_2_chi_muc', 'dao_3_do_thi', 'dao_4_goi_bac'], ghiChu: 'Cong khai hang hoa; co Authorization ve .120' }),
  Object.freeze({ tep: 'api/describe.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_4_goi_bac', 'dao_5_thue_chinh_sach'], ghiChu: 'Sinh mo ta hang hoa cong khai; co Authorization ve .120' }),
  Object.freeze({ tep: 'api/suggest.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_1_buoc0', 'dao_2_chi_muc', 'dao_3_do_thi', 'dao_4_goi_bac', 'dao_5_thue_chinh_sach'], ghiChu: 'Luong cong khai hang hoa; co Authorization ve .120' }),
  Object.freeze({ tep: 'api/identify.js', tang: 'CF_5_DAO_SONG_SONG', dao: ['dao_1_buoc0'], ghiChu: 'Buoc 0 va tra web oz-b0-tra cong khai; ho so noi bo ve .120' }),
  Object.freeze({ tep: 'api/ho-so-ma.js', tang: 'NOI_BO_120_RIENG_TU', dao: ['dao_4_goi_bac'], ghiChu: 'Duong doc goi bac cong khai len Dao 4; quyen noi bo giu o .120' }),
  Object.freeze({ tep: 'api/feedback.js', tang: 'NOI_BO_120_RIENG_TU', dao: [], ghiChu: 'Ghi phan hoi va so S5 chi giu tai .120' }),
  Object.freeze({ tep: 'api/tariff.js', tang: 'NOI_BO_120_RIENG_TU', dao: [], ghiChu: 'Cap nhat bieu thue quan tri tai .120 va goi xoa dem' }),
]);

const TRONG_SO_5_DAO = Object.freeze({
  K_THUONG_MAI: 30,
  K_THUC_THE: 26,
  K_DE_NHAM: 24,
  K_BIEU_THUE: 22,
  K_TIEN_LE: 18,
  K_CAU_LUAT: 16,
  K_LOAI_TRU_DO_THI: 16,
  K_LIEN_TUONG: 14,
});

const TU_DUNG_CHI_MUC = new Set([
  'bang', 'dung', 'cho', 'trong', 'de', 'cua', 'va', 'hoac', 'cac', 'loai',
  'nhung', 'co', 'khong', 'voi', 'tu', 'den', 'tren', 'duoi', 'lam', 'khi',
  'nhu', 'mot', 'cong', 'suat', 'kich', 'thuoc', 'nhom', 'chuong', 'phan',
  'khac', 'gan', 'for', 'and', 'with', 'the', 'other', 'of', 'in', 'to',
]);

function boDauTiengViet(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'));
}

function tachTuChiMuc(s) {
  const sach = boDauTiengViet(String(s ?? '').normalize('NFC'))
    .toLowerCase()
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, ' ')
    .trim();
  if (!sach) return [];
  const raw = sach.split(/\s+/).filter((t) => t.length >= 2 && !TU_DUNG_CHI_MUC.has(t));
  const out = [];
  const seen = new Set();
  const them = (t) => {
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  for (let i = 0; i < raw.length; i += 1) {
    const tu = raw[i];
    if (/[\u3400-\u9fff]/.test(tu)) {
      them(tu);
      for (let j = 0; j < tu.length - 1; j += 1) them(tu.slice(j, j + 2));
      continue;
    }
    them(tu);
    if (i + 1 < raw.length && !/[\u3400-\u9fff]/.test(raw[i + 1])) {
      them(`${tu} ${raw[i + 1]}`);
    }
  }
  return out;
}

function chuanDsChuong(dsChuong) {
  if (!Array.isArray(dsChuong) || dsChuong.length === 0) return null;
  const tap = new Set();
  for (const c of dsChuong) {
    const ch = String(c ?? '').trim().padStart(2, '0');
    if (/^\d{2}$/.test(ch)) tap.add(ch);
  }
  return tap.size ? tap : null;
}

function rutMa4TuId(id) {
  const m = /^(?:bieu|nhom|pn|sen|wco):(\d{4,8})(?::|$)/.exec(String(id || '').trim());
  return m ? m[1].slice(0, 4) : null;
}

function rutMa4TuHs(hs) {
  const d = String(hs ?? '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(0, 4) : null;
}

function docJsonAnToan(tep, macDinh = null) {
  try {
    if (!fs.existsSync(tep)) return macDinh;
    return JSON.parse(fs.readFileSync(tep, 'utf8'));
  } catch {
    return macDinh;
  }
}

function docJsonl(tep, xuLy) {
  if (!fs.existsSync(tep)) return;
  const raw = fs.readFileSync(tep, 'utf8');
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      xuLy(JSON.parse(line));
    } catch {
      // bo qua dong hong cu phap
    }
  }
}

function tinhSha256(s) {
  return createHash('sha256').update(String(s ?? ''), 'utf8').digest('hex');
}

/**
 * Ham chon ban sao (2 tai khoan trong cung 1 Dao) bang bam tat dinh.
 */
function chonBanSaoTheoBam(capTaiKhoan, khoaBam) {
  const ds = Array.isArray(capTaiKhoan) ? capTaiKhoan.filter(Boolean) : [];
  if (!ds.length) return null;
  const hex = tinhSha256(khoaBam).slice(0, 8);
  const n = Number.parseInt(hex, 16);
  const idx = n - Math.floor(n / ds.length) * ds.length;
  return ds[idx];
}

function ghiMucChiMuc(khoaMap, khoa, ma4, kenh, trongSo) {
  if (!khoa || !/^\d{4}$/.test(ma4 || '') || ma4.startsWith('98')) return;
  if (!khoaMap.has(khoa)) khoaMap.set(khoa, new Map());
  const kenhKey = `${ma4}\u0000${kenh}`;
  const m = khoaMap.get(khoa);
  const cu = m.get(kenhKey) || 0;
  if (trongSo > cu) m.set(kenhKey, trongSo);
}

/**
 * Xay chi muc nguoc cho Dao 2 (K_BIEU_THUE, K_THUC_THE, K_TIEN_LE) tu dung nguon goc.
 */
function xayChiMucNguocDao2({ thuMucGoc = GOC_MAC_DINH, dsChuong = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  const chuongSet = chuanDsChuong(dsChuong);
  const khoaMap = new Map();
  let soBanGhi = 0;

  // 1. K_BIEU_THUE tu data/tax.json + data/synonyms.json
  const tax = docJsonAnToan(path.join(goc, 'data', 'tax.json'), {});
  for (const [hs, row] of Object.entries(tax || {})) {
    const ma4 = rutMa4TuHs(hs);
    if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) continue;
    const text = `${row?.vn || ''} ${row?.en || ''}`;
    for (const tk of tachTuChiMuc(text)) {
      ghiMucChiMuc(khoaMap, tk, ma4, 'K_BIEU_THUE', tk.includes(' ') ? 3 : 2);
    }
    soBanGhi += 1;
  }

  const syn = docJsonAnToan(path.join(goc, 'data', 'synonyms.json'), {});
  for (const [khoaMa, ds] of Object.entries(syn?.muc || {})) {
    if (!Array.isArray(ds)) continue;
    for (const m of ds) {
      const ma4 = rutMa4TuHs(m?.nguon?.ma || khoaMa || m?.hs || m?.ma || m?.code);
      if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) continue;
      const text = `${m?.en || ''} ${m?.vi || ''} ${m?.tuKhoa || ''} ${m?.ten || ''}`;
      for (const tk of tachTuChiMuc(text)) {
        ghiMucChiMuc(khoaMap, tk, ma4, 'K_BIEU_THUE', tk.includes(' ') ? 4 : 2);
      }
      soBanGhi += 1;
    }
  }

  // 2. K_THUC_THE tu data/thuc-the/<cc>.jsonl
  const ttDir = path.join(goc, 'data', 'thuc-the');
  if (fs.existsSync(ttDir)) {
    for (const f of fs.readdirSync(ttDir).sort()) {
      const mCh = /^(\d{2})\.jsonl$/.exec(f);
      if (!mCh) continue;
      if (chuongSet && !chuongSet.has(mCh[1])) continue;
      docJsonl(path.join(ttDir, f), (tt) => {
        if (!tt || !tt.id) return;
        const dsMa4 = new Set();
        if (tt.chot?.ma) {
          const c4 = rutMa4TuHs(tt.chot.ma);
          if (c4) dsMa4.add(c4);
        }
        for (const t of tt.thuoc || []) {
          const n4 = rutMa4TuId(t?.nut);
          if (n4) dsMa4.add(n4);
        }
        if (!dsMa4.size) return;
        const tenDs = [tt.ten, ...(Array.isArray(tt.tenKhac) ? tt.tenKhac.map((x) => x?.ten) : [])].filter(Boolean);
        for (const ten of tenDs) {
          for (const tk of tachTuChiMuc(ten)) {
            for (const ma4 of dsMa4) ghiMucChiMuc(khoaMap, tk, ma4, 'K_THUC_THE', tk.includes(' ') ? 4 : 2);
          }
        }
        soBanGhi += 1;
      });
    }
  }

  // 3. K_TIEN_LE tu data/precedents.json + data/luat-goc/thong-bao.jsonl
  const prec = docJsonAnToan(path.join(goc, 'data', 'precedents.json'), {});
  for (const [k, ds] of Object.entries(prec || {})) {
    const ma4Default = rutMa4TuHs(k);
    if (!Array.isArray(ds)) continue;
    for (const item of ds) {
      const ma4 = rutMa4TuHs(item?.finalHsCode || item?.hsCode || ma4Default);
      if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) continue;
      for (const tk of tachTuChiMuc(item?.productName || '')) {
        ghiMucChiMuc(khoaMap, tk, ma4, 'K_TIEN_LE', tk.includes(' ') ? 3 : 1);
      }
      soBanGhi += 1;
    }
  }
  docJsonl(path.join(goc, 'data', 'luat-goc', 'thong-bao.jsonl'), (tb) => {
    if (!tb || tb.conTrongBieu === false) return;
    const ma4 = rutMa4TuHs(tb.maLucBanHanh);
    if (!ma4 || (chuongSet && !chuongSet.has(ma4.slice(0, 2)))) return;
    for (const tk of tachTuChiMuc(tb.nguyenVan || '')) {
      ghiMucChiMuc(khoaMap, tk, ma4, 'K_TIEN_LE', tk.includes(' ') ? 3 : 1);
    }
    soBanGhi += 1;
  });

  // Nen va sap xep dinh danh (gioi han moi khoa <= 32 ma4 diem cao nhat de giu D1 nhe)
  const mucTheoKhoa = new Map();
  for (const [khoa, m] of khoaMap.entries()) {
    const arr = [...m.entries()]
      .map(([k, w]) => {
        const [ma4, kenh] = k.split('\u0000');
        return { ma4, kenh, w };
      })
      .sort((a, b) => (b.w - a.w) || a.ma4.localeCompare(b.ma4) || a.kenh.localeCompare(b.kenh))
      .slice(0, 32);
    mucTheoKhoa.set(khoa, arr);
  }

  return { mucTheoKhoa, soKhoa: mucTheoKhoa.size, soBanGhi };
}

/**
 * Truy van Dao 2 tren chi muc nguoc (khong dung searchCandidates hay quyet ma thay LLM).
 */
function truyVanDao2TuChiMuc(chiMuc, dsTruyVan) {
  const queries = Array.isArray(dsTruyVan) ? dsTruyVan : [dsTruyVan];
  const mucTheoKhoa = chiMuc?.mucTheoKhoa;
  if (!(mucTheoKhoa instanceof Map)) return [];

  const tongDiem = new Map();
  for (const rawQ of queries) {
    const tokens = tachTuChiMuc(rawQ);
    for (const tk of tokens) {
      const ds = mucTheoKhoa.get(tk);
      if (!ds) continue;
      for (const hit of ds) {
        const key = `${hit.ma4}\u0000${hit.kenh}`;
        tongDiem.set(key, (tongDiem.get(key) || 0) + hit.w);
      }
    }
  }

  return [...tongDiem.entries()]
    .map(([k, diem]) => {
      const [ma4, kenh] = k.split('\u0000');
      return { ma4, kenh, diem };
    })
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4));
}

/**
 * Xay du lieu Dao 3: cau luat da khu lap (chi giu id co dau #) + canh loai sang.
 */
function xayDuLieuDao3({ thuMucGoc = GOC_MAC_DINH, dsChuong = null } = {}) {
  const goc = path.resolve(thuMucGoc);
  const chuongSet = chuanDsChuong(dsChuong);
  const luatDir = path.join(goc, 'data', 'luat-goc');
  const van = new Map();

  if (fs.existsSync(luatDir)) {
    for (const f of fs.readdirSync(luatDir).sort()) {
      if (!f.endsWith('.jsonl') || f === 'thong-bao.jsonl') continue;
      docJsonl(path.join(luatDir, f), (o) => {
        if (!o || !o.id || typeof o.nguyenVan !== 'string') return;
        const mCh = /^(?:bieu|chuong|nhom|pn|wco):(\d{2})/.exec(o.id);
        if (chuongSet && mCh && !chuongSet.has(mCh[1])) return;
        van.set(o.id, o.nguyenVan.normalize('NFC'));
      });
    }
  }

  const cauLuat = [];
  const chiMucCau = new Map();
  const cauDir = path.join(luatDir, 'cau');
  if (fs.existsSync(cauDir)) {
    for (const f of fs.readdirSync(cauDir).sort()) {
      if (!f.endsWith('.jsonl') || f === 'thong-bao.jsonl') continue;
      docJsonl(path.join(cauDir, f), (o) => {
        const id = String(o?.id || '');
        const idx = id.lastIndexOf('#');
        if (idx < 0) return; // Bat buoc co # de khu lap dong nut goc
        const nut = id.slice(0, idx);
        const v = van.get(nut);
        if (v == null || typeof o.tu !== 'number' || typeof o.den !== 'number') return;
        const text = v.slice(o.tu, o.den);
        const ma4 = rutMa4TuId(nut);
        cauLuat.push({ id, nut, ma4, chu: text });
        if (ma4) {
          for (const tk of tachTuChiMuc(text)) {
            ghiMucChiMuc(chiMucCau, tk, ma4, 'K_CAU_LUAT', tk.includes(' ') ? 3 : 1);
          }
        }
      });
    }
  }

  const canhLoaiSang = [];
  const nghiaDir = path.join(luatDir, 'nghia-canh');
  if (fs.existsSync(nghiaDir)) {
    for (const f of fs.readdirSync(nghiaDir).sort()) {
      if (!f.endsWith('.jsonl')) continue;
      docJsonl(path.join(nghiaDir, f), (e) => {
        if (!e || e.trangThai !== 'KHOP' || e.loai !== 'LOAI_SANG') return;
        const dichMa4 = rutMa4TuId(e.den);
        const gocMa4 = rutMa4TuId(e.tu);
        if (!dichMa4) return;
        if (chuongSet && !chuongSet.has(dichMa4.slice(0, 2)) && (!gocMa4 || !chuongSet.has(gocMa4.slice(0, 2)))) {
          return;
        }
        canhLoaiSang.push({
          tu: e.tu,
          gocMa4,
          dichMa4,
          dieuKien: String(e.dieuKien || '').normalize('NFC'),
        });
      });
    }
  }

  const mucCauTheoKhoa = new Map();
  for (const [khoa, m] of chiMucCau.entries()) {
    const arr = [...m.entries()]
      .map(([k, w]) => ({ ma4: k.split('\u0000')[0], kenh: 'K_CAU_LUAT', w }))
      .sort((a, b) => (b.w - a.w) || a.ma4.localeCompare(b.ma4))
      .slice(0, 24);
    mucCauTheoKhoa.set(khoa, arr);
  }

  return { van, cauLuat, mucCauTheoKhoa, canhLoaiSang };
}

function truyVanDao3TuChiMuc(dao3, dsTruyVan) {
  const queries = Array.isArray(dsTruyVan) ? dsTruyVan : [dsTruyVan];
  const muc = dao3?.mucCauTheoKhoa;
  if (!(muc instanceof Map)) return { dsCau: [], dsLoaiTru: [] };

  const diemCau = new Map();
  const tapTu = new Set();
  for (const q of queries) {
    for (const tk of tachTuChiMuc(q)) {
      tapTu.add(tk);
      for (const hit of muc.get(tk) || []) {
        diemCau.set(hit.ma4, (diemCau.get(hit.ma4) || 0) + hit.w);
      }
    }
  }

  const dsCau = [...diemCau.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_CAU_LUAT', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4));

  const hatGiong = new Set(dsCau.slice(0, 8).map((x) => x.ma4));
  const loaiTruDiem = new Map();
  for (const e of dao3.canhLoaiSang || []) {
    if (e.gocMa4 && !hatGiong.has(e.gocMa4)) continue;
    let trung = 0;
    for (const tk of tachTuChiMuc(e.dieuKien)) {
      if (tapTu.has(tk)) trung += tk.includes(' ') ? 3 : 1;
    }
    if (trung > 0) {
      loaiTruDiem.set(e.dichMa4, (loaiTruDiem.get(e.dichMa4) || 0) + trung);
    }
  }
  const dsLoaiTru = [...loaiTruDiem.entries()]
    .map(([ma4, diem]) => ({ ma4, kenh: 'K_LOAI_TRU_DO_THI', diem }))
    .sort((a, b) => (b.diem - a.diem) || a.ma4.localeCompare(b.ma4));

  return { dsCau, dsLoaiTru };
}

/**
 * Xay goi chu luat nguyen van cho Dao 4 (moi manh <= TRAN_GOI_BYTE = 6.500 byte).
 */
function xayGoiLuatDao4({ van, cauLuat }) {
  const nutList = [...(van instanceof Map ? van.entries() : [])].sort((a, b) => a[0].localeCompare(b[0]));
  const goiRows = [];
  const goiTheoKhoa = new Map();

  for (const [nut, text] of nutList) {
    const manh = [];
    let cur = '';
    for (const ch of text) {
      const next = cur + ch;
      if (Buffer.byteLength(next, 'utf8') > TRAN_GOI_BYTE && cur.length > 0) {
        manh.push(cur);
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur.length > 0 || manh.length === 0) manh.push(cur);
    for (let i = 0; i < manh.length; i += 1) {
      const row = { khoa: nut, phan: i, soPhan: manh.length, noiDung: manh[i] };
      goiRows.push(row);
    }
    goiTheoKhoa.set(nut, manh);
  }

  const cauNhom = new Map();
  for (const c of cauLuat || []) {
    if (!c.ma4) continue;
    if (!cauNhom.has(c.ma4)) cauNhom.set(c.ma4, []);
    cauNhom.get(c.ma4).push([c.id, c.nut]);
  }
  const goiNhomRows = [...cauNhom.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([n4, ds]) => ({ n4, soCau: ds.length, lienQuan: ds.slice(0, 64) }));

  return { goiRows, goiNhomRows, goiTheoKhoa };
}

/**
 * Hop nhat ro ung vien tu 3 dao dau tien (cong trong so khong bo phieu, dung ADR-0016).
 */
function hopNhatRo5Dao({ roDao1 = [], roDao2 = [], roDao3 = [], gioiHanNhom = 18 } = {}) {
  const hoSo = new Map();
  const ghi = (arr) => {
    for (let idx = 0; idx < (arr || []).length; idx += 1) {
      const item = arr[idx];
      const ma4 = item?.ma4;
      const kenh = item?.kenh;
      if (!/^\d{4}$/.test(ma4 || '') || ma4.startsWith('98')) continue;
      if (!hoSo.has(ma4)) {
        hoSo.set(ma4, { ma4, kenhTimThay: [], hangTotNhat: idx, tongDiem: 0 });
      }
      const m = hoSo.get(ma4);
      if (kenh && !m.kenhTimThay.includes(kenh)) {
        m.kenhTimThay.push(kenh);
        m.tongDiem += TRONG_SO_5_DAO[kenh] || 10;
      }
      if (idx < m.hangTotNhat) m.hangTotNhat = idx;
      if (Number.isFinite(item?.diem)) m.tongDiem += Math.min(20, item.diem);
    }
  };

  ghi(roDao1);
  ghi(roDao2);
  ghi(roDao3);

  const tran = Number.isFinite(Number(gioiHanNhom)) && Number(gioiHanNhom) > 0 ? Math.floor(Number(gioiHanNhom)) : 18;
  return [...hoSo.values()]
    .sort((a, b) => (b.tongDiem - a.tongDiem) || (a.hangTotNhat - b.hangTotNhat) || a.ma4.localeCompare(b.ma4))
    .slice(0, tran);
}

/**
 * Dong goi du lieu cho ca 5 dao Cloudflare tu kho goc va tinh bundleSha tat dinh.
 */
function dongGoi5DaoCloudflare({
  thuMucGoc = GOC_MAC_DINH,
  thuMucRa,
  dsChuong = null,
  ngayThamChieu = null,
} = {}) {
  const goc = path.resolve(thuMucGoc);
  const chuongSet = chuanDsChuong(dsChuong);

  // Nap tu dien Buoc 0 va tenEn
  napTuDienBuoc0(path.join(goc, 'data', 'buoc-0', 'tu-dien'));
  napTenEnNhom4BieuThue();

  // Dao 2 + Dao 3 + Dao 4
  const dao2 = xayChiMucNguocDao2({ thuMucGoc: goc, dsChuong });
  const dao3 = xayDuLieuDao3({ thuMucGoc: goc, dsChuong });
  const dao4 = xayGoiLuatDao4({ van: dao3.van, cauLuat: dao3.cauLuat });

  // Dao 5: Tax lookup tren tap ma dai dien thuoc dsChuong (hoac toan bieu)
  const taxMap = docJsonAnToan(path.join(goc, 'data', 'tax.json'), {});
  const dsMaTax = Object.keys(taxMap || {})
    .filter((ma) => !chuongSet || chuongSet.has(ma.slice(0, 2)))
    .sort();
  const ngayVn = chuanNgayVn(ngayThamChieu || '2026-12-09');
  const mocThoiGian = new Date(`${ngayVn}T12:00:00+07:00`);
  const dao5Rows = [];
  for (const ma of dsMaTax) {
    const kq = buildTaxLookup(ma, { origin: 'CN' });
    if (kq && kq.found) {
      const vatTheoNgay = vatReductionOf(taxMap[ma], mocThoiGian);
      const soDongChinhSach = Array.isArray(kq.policyLines)
        ? kq.policyLines.length
        : (kq.policyByHs ? 1 : 0);
      dao5Rows.push({
        hsCode: kq.hsCode,
        taxNkPreferential: kq.taxNkPreferential ?? null,
        vatRate: vatTheoNgay?.rate ?? kq.vatReduction?.rate ?? kq.taxVat ?? null,
        vatReduced: Boolean(vatTheoNgay ? vatTheoNgay.reduced : kq.vatReduction?.reduced),
        policyCount: soDongChinhSach,
      });
    }
  }

  // Dao 1 rows: chi muc cac danh muc thong ke & pham vi
  const dao1Rows = [
    { loai: 'chuong', giaTri: chuongSet ? [...chuongSet].sort() : ['ALL'] },
    { loai: 'apiRoutes', soTepApi: BANG_DINH_TUYEN_16_API_CF.length },
  ];

  const dao2Rows = [...dao2.mucTheoKhoa.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([khoa, muc]) => ({ khoa, muc }));

  const dao3Rows = [
    ...dao3.cauLuat.map((c) => ({ loai: 'cau', id: c.id, nut: c.nut, ma4: c.ma4 })),
    ...dao3.canhLoaiSang.map((e) => ({ loai: 'loai_sang', tu: e.tu, gocMa4: e.gocMa4, dichMa4: e.dichMa4, dieuKien: e.dieuKien })),
  ];

  const dinhDangJsonl = (arr) => arr.map((x) => JSON.stringify(x)).join('\n') + (arr.length ? '\n' : '');
  const buf1 = dinhDangJsonl(dao1Rows);
  const buf2 = dinhDangJsonl(dao2Rows);
  const buf3 = dinhDangJsonl(dao3Rows);
  const buf4 = dinhDangJsonl(dao4.goiRows);
  const buf5 = dinhDangJsonl(dao5Rows);

  const bundleSha = tinhSha256([buf1, buf2, buf3, buf4, buf5].join('\n----\n'));
  const manifest = {
    khuon: KHUON_CF_5_DAO,
    bundleSha,
    ngayVn,
    dsChuong: chuongSet ? [...chuongSet].sort() : null,
    soDong: {
      dao_1_buoc0: dao1Rows.length,
      dao_2_chi_muc: dao2Rows.length,
      dao_3_do_thi: dao3Rows.length,
      dao_4_goi_bac: dao4.goiRows.length,
      dao_5_thue_chinh_sach: dao5Rows.length,
    },
  };

  if (thuMucRa) {
    const dir = path.resolve(thuMucRa);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'dao-1-buoc0.jsonl'), buf1, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-2-chi-muc.jsonl'), buf2, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-3-do-thi.jsonl'), buf3, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-4-goi-bac.jsonl'), buf4, 'utf8');
    fs.writeFileSync(path.join(dir, 'dao-5-thue.jsonl'), buf5, 'utf8');
    fs.writeFileSync(path.join(dir, 'manifest-5-dao.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  return {
    manifest,
    boNho: { dao2, dao3, dao4, dao5Map: new Map(dao5Rows.map((r) => [r.hsCode, r])) },
  };
}

async function goiDaoCoDuPhong({ dao, tenKhoaBam, thucThiBanSao, taiLieu }) {
  const cap = dao?.taiKhoan || [];
  const chinh = chonBanSaoTheoBam(cap, tenKhoaBam);
  const duPhong = cap.find((t) => t !== chinh) || null;
  const danhSach = duPhong ? [chinh, duPhong] : [chinh];
  let chuyenBan = 0;

  for (let i = 0; i < danhSach.length; i += 1) {
    const tk = danhSach[i];
    if (!tk) continue;
    try {
      const kq = await thucThiBanSao(dao.id, tk, taiLieu);
      return { ok: true, dao: dao.id, taiKhoan: tk, chuyenBan, kq };
    } catch (err) {
      if (i + 1 < danhSach.length) {
        chuyenBan += 1;
      } else {
        return { ok: false, dao: dao.id, taiKhoan: tk, chuyenBan, loi: err?.message || 'loi-dao' };
      }
    }
  }
  return { ok: false, dao: dao.id, taiKhoan: null, chuyenBan, loi: 'khong-co-tai-khoan' };
}

/**
 * Bo dieu phoi 5 dao (khong phu thuoc fs, chay duoc ca Node lan Cloudflare Worker).
 */
async function dieuPhoiCua5Dao({
  ten,
  maHs = null,
  k = 3,
  bundleSha = KHUON_CF_5_DAO,
  boQuaDem = false,
  boDem = null,
  goiDao,
} = {}) {
  const tenSach = String(ten ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (tenSach.length < 2) {
    return { ok: false, trangThai: 'THIEU_MO_TA', ungVien4So: [] };
  }
  if (typeof goiDao !== 'function') {
    throw new TypeError('goiDao phai la ham async (daoId, taiKhoan, payload)');
  }

  const khoaDem = `${bundleSha}:${boDauTiengViet(tenSach).toLowerCase()}:${maHs || ''}:${k}`;
  if (!boQuaDem && boDem && typeof boDem.get === 'function') {
    const hit = await boDem.get(khoaDem);
    if (hit) {
      return { ...hit, tuDem: true, khoaDem };
    }
  }

  const vet = [];
  const ghiVet = (r) => {
    vet.push({ dao: r.dao, taiKhoan: r.taiKhoan, chuyenBan: r.chuyenBan, ok: r.ok });
  };

  // Buoc 1: Dao 1 (Buoc 0 + Cua tat)
  const r1 = await goiDaoCoDuPhong({
    dao: SO_DO_5_DAO_CF.dao_1_buoc0,
    tenKhoaBam: `${bundleSha}:d1:${tenSach}`,
    thucThiBanSao: goiDao,
    taiLieu: { ten: tenSach },
  });
  ghiVet(r1);
  if (r1.ok && r1.kq?.cuaTatTrung && r1.kq?.maHs) {
    const kqCuaTat = {
      ok: true,
      trangThai: 'TRUNG_CUA_TAT',
      maHs: r1.kq.maHs,
      ungVien4So: [{ ma4: String(r1.kq.maHs).slice(0, 4), kenhTimThay: ['CUA_TAT_TDC'] }],
      goiLuat: [],
      thue: null,
      tuDem: false,
      vet,
    };
    if (boDem && typeof boDem.set === 'function') await boDem.set(khoaDem, kqCuaTat);
    return kqCuaTat;
  }

  const dsTruyVan = [...new Set([tenSach, r1.ok ? r1.kq?.cauTruyVanCuaA : null].filter(Boolean))];
  const roDao1 = r1.ok ? (r1.kq?.ungVien || []) : [];

  // Buoc 2: Tung song song Dao 2 (Chi muc) va Dao 3 (Do thi + Cau luat)
  const [r2, r3] = await Promise.all([
    goiDaoCoDuPhong({
      dao: SO_DO_5_DAO_CF.dao_2_chi_muc,
      tenKhoaBam: `${bundleSha}:d2:${tenSach}`,
      thucThiBanSao: goiDao,
      taiLieu: { dsTruyVan },
    }),
    goiDaoCoDuPhong({
      dao: SO_DO_5_DAO_CF.dao_3_do_thi,
      tenKhoaBam: `${bundleSha}:d3:${tenSach}`,
      thucThiBanSao: goiDao,
      taiLieu: { dsTruyVan },
    }),
  ]);
  ghiVet(r2);
  ghiVet(r3);

  const ungVien4So = hopNhatRo5Dao({
    roDao1,
    roDao2: r2.ok ? (r2.kq?.ungVien || []) : [],
    roDao3: r3.ok ? (r3.kq?.ungVien || []) : [],
    gioiHanNhom: 18,
  });

  // Buoc 3: Tung song song Dao 4 (Goi luat nguyen van cho top k nhom) & Dao 5 (Thue theo ma)
  const topNhom4 = ungVien4So.slice(0, Math.max(1, Math.min(5, Number(k) || 3))).map((x) => x.ma4);
  const dsGoiSau = [
    goiDaoCoDuPhong({
      dao: SO_DO_5_DAO_CF.dao_4_goi_bac,
      tenKhoaBam: `${bundleSha}:d4:${topNhom4.join(',')}`,
      thucThiBanSao: goiDao,
      taiLieu: { dsNhom4: topNhom4 },
    }),
  ];
  if (maHs) {
    dsGoiSau.push(
      goiDaoCoDuPhong({
        dao: SO_DO_5_DAO_CF.dao_5_thue_chinh_sach,
        tenKhoaBam: `${bundleSha}:d5:${maHs}`,
        thucThiBanSao: goiDao,
        taiLieu: { maHs },
      }),
    );
  }
  const [r4, r5] = await Promise.all(dsGoiSau);
  ghiVet(r4);
  if (r5) ghiVet(r5);

  const coLoiDao = vet.some((v) => !v.ok);
  const hongTimKiem = (!r2.ok && !r3.ok) || (!r1.ok && !r2.ok && !r3.ok);
  if (hongTimKiem || !r4?.ok || (r5 && !r5.ok)) {
    return {
      ok: false,
      trangThai: 'LOI_DAO_UPSTREAM',
      buoc0: r1.ok ? r1.kq : null,
      ungVien4So,
      goiLuat: r4?.ok ? (r4.kq?.goiLuat || []) : [],
      thue: r5?.ok ? (r5.kq?.thue || null) : null,
      tuDem: false,
      khoaDem,
      vet,
    };
  }

  const kqCuoi = {
    ok: true,
    trangThai: 'DU_5_DAO',
    buoc0: r1.ok ? r1.kq : null,
    ungVien4So,
    goiLuat: r4?.ok ? (r4.kq?.goiLuat || []) : [],
    thue: r5?.ok ? (r5.kq?.thue || null) : null,
    tuDem: false,
    khoaDem,
    vet,
  };
  if (!coLoiDao && boDem && typeof boDem.set === 'function') await boDem.set(khoaDem, kqCuoi);
  return kqCuoi;
}

/**
 * Tao bo thuc thi cuc bo cho dieuPhoiCua5Dao dung du lieu da dong goi trong boNho.
 */
function taoBoThucThi5DaoCucBo({ boNho, thuMucGoc = GOC_MAC_DINH, dsTuDienChuan = [] } = {}) {
  const goc = path.resolve(thuMucGoc);
  napTuDienBuoc0(path.join(goc, 'data', 'buoc-0', 'tu-dien'));
  napTenEnNhom4BieuThue();

  return async function goiDaoCucBo(daoId, _tk, payload) {
    if (daoId === 'dao_1_buoc0') {
      const q = payload.ten;
      if (dsTuDienChuan.length) {
        const tat = traCuaTatTuDienChuan(q, dsTuDienChuan);
        if (tat?.trangThai === 'TRUNG_TU_DIEN_CHUAN' && tat?.ketQua?.maHs) {
          return { cuaTatTrung: true, maHs: tat.ketQua.maHs, ungVien: [] };
        }
      }
      const b0 = hieuHangBuoc0(q);
      const uv = [];
      const hints = tradeClassifyHints(q) || {};
      for (const c of hints.preferCodes || []) {
        const ma4 = rutMa4TuHs(c?.hs);
        if (ma4) uv.push({ ma4, kenh: 'K_THUONG_MAI', diem: 5 });
      }
      for (const h of hints.preferHeadings || []) {
        const ma4 = rutMa4TuHs(h);
        if (ma4) uv.push({ ma4, kenh: 'K_THUONG_MAI', diem: 5 });
      }
      for (const hit of matchByText(q) || []) {
        const e = hit?.entry || {};
        for (const ma of [...(e._correct || e.correctHs || []), ...(e._declared || e.declaredHs || [])]) {
          const ma4 = rutMa4TuHs(ma);
          if (ma4) uv.push({ ma4, kenh: 'K_DE_NHAM', diem: 4 });
        }
      }
      return { cuaTatTrung: false, cauTruyVanCuaA: b0?.cauTruyVanCuaA || null, buoc0: b0, ungVien: uv };
    }
    if (daoId === 'dao_2_chi_muc') {
      const uv = truyVanDao2TuChiMuc(boNho.dao2, payload.dsTruyVan);
      return { ungVien: uv };
    }
    if (daoId === 'dao_3_do_thi') {
      const r = truyVanDao3TuChiMuc(boNho.dao3, payload.dsTruyVan);
      return { ungVien: [...r.dsCau, ...r.dsLoaiTru] };
    }
    if (daoId === 'dao_4_goi_bac') {
      const goiLuat = [];
      for (const n4 of payload.dsNhom4 || []) {
        const k = `bieu:${n4}`;
        const manh = boNho.dao4.goiTheoKhoa.get(k);
        if (manh) goiLuat.push({ khoa: k, noiDung: manh.join('') });
      }
      return { goiLuat };
    }
    if (daoId === 'dao_5_thue_chinh_sach') {
      const thue = boNho.dao5Map.get(String(payload.maHs || '')) || null;
      return { thue };
    }
    throw new Error(`Dao khong hop le: ${daoId}`);
  };
}

/**
 * Cong doi chung tu dong giua 5 Dao Cloudflare va kho goc o nha.
 */
async function kiemDoiChung5DaoVoiNha({
  thuMucGoc = GOC_MAC_DINH,
  dsChuong = ['39', '73', '84', '85'],
  caKiem = [
    { ten: 'ốp lưng điện thoại bằng nhựa TPU', kyVongNhom4: '3926' },
    { ten: 'động cơ điện một chiều 24V 35W', kyVongNhom4: '8501' },
    { ten: 'máy bơm nước ly tâm', kyVongNhom4: '8413' },
  ],
  danhSachMaThue = ['39269099', '85011049'],
} = {}) {
  const goc = path.resolve(thuMucGoc);
  const { manifest, boNho } = dongGoi5DaoCloudflare({ thuMucGoc: goc, dsChuong, ngayThamChieu: '2026-12-09' });

  // 1. Khong con dong bieu: khong dau # trong dao 3
  const coCauThieuThang = boNho.dao3.cauLuat.some((c) => !String(c.id).includes('#'));

  // 2. Goi luat Dao 4 ghep lai khop 100 tren 100 voi ghim-toa-do.chu()
  let soKiemChu = 0;
  let soLechChu = 0;
  for (const [khoa, manh] of boNho.dao4.goiTheoKhoa.entries()) {
    if (!/^bieu:\d{4}$/.test(khoa)) continue;
    const ghep = manh.join('');
    const gocChu = chu(khoa, path.join(goc, 'data', 'luat-goc'));
    if (gocChu !== null) {
      soKiemChu += 1;
      if (ghep !== gocChu) soLechChu += 1;
    }
  }

  // 3. Doi chung ro ung vien qua bo dieu phoi 5 dao
  const goiDao = taoBoThucThi5DaoCucBo({ boNho, thuMucGoc: goc });
  const ketQuaCa = [];
  for (const c of caKiem) {
    const kq = await dieuPhoiCua5Dao({ ten: c.ten, bundleSha: manifest.bundleSha, goiDao });
    const ro = (kq.ungVien4So || []).map((x) => x.ma4);
    const trung = ro.includes(c.kyVongNhom4);
    ketQuaCa.push({ ten: c.ten, kyVongNhom4: c.kyVongNhom4, dat: trung, top5: ro.slice(0, 5) });
  }

  // 4. Doi chung thue va vach da 31/12/2026 vs 01/01/2027 (+07:00)
  const dTruoc = new Date('2026-12-31T16:59:59Z');
  const dSau = new Date('2026-12-31T17:00:00Z');
  const kqThue = [];
  for (const ma of danhSachMaThue) {
    const row = taxData?.[ma];
    const truocLook = buildTaxLookup(ma, { origin: 'CN' });
    const vatTruoc = vatReductionOf(row, dTruoc);
    const vatSau = vatReductionOf(row, dSau);
    const trongPack = boNho.dao5Map.get(ma);
    const khop = Boolean(trongPack && truocLook?.found && trongPack.vatRate === (vatTruoc?.rate ?? truocLook.taxVat));
    kqThue.push({ ma, khop, vatTruoc2027: vatTruoc?.rate ?? null, vatTu2027: vatSau?.rate ?? null });
  }

  // 5. Kiem searchCandidates va searchPrecedents san sang cho tham chieu nha
  const kiemThamChieu = {
    searchAvailable: typeof searchCandidates === 'function',
    precedentAvailable: typeof searchPrecedents === 'function',
  };

  const dat = !coCauThieuThang
    && soKiemChu > 0
    && soLechChu === 0
    && ketQuaCa.every((x) => x.dat)
    && kqThue.every((x) => x.khop);

  return {
    dat,
    manifest,
    coCauThieuThang,
    soKiemChu,
    soLechChu,
    ketQuaCa,
    kqThue,
    kiemThamChieu,
  };
}

module.exports = {
  KHUON_CF_5_DAO,
  TRAN_GOI_BYTE,
  SO_DO_5_DAO_CF,
  BANG_DINH_TUYEN_16_API_CF,
  boDauTiengViet,
  tachTuChiMuc,
  chonBanSaoTheoBam,
  xayChiMucNguocDao2,
  truyVanDao2TuChiMuc,
  xayDuLieuDao3,
  truyVanDao3TuChiMuc,
  xayGoiLuatDao4,
  hopNhatRo5Dao,
  dongGoi5DaoCloudflare,
  dieuPhoiCua5Dao,
  taoBoThucThi5DaoCucBo,
  kiemDoiChung5DaoVoiNha,
};
