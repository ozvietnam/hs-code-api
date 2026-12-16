// lib/tri-thuc/dau-doc-cau-hoi/bang-quyet-dinh.js — Đầu đọc BANG_QUYET_DINH cho cửa hợp nhất S8 (ADR-0019).
// Gồm 2 nguồn:
//   1. data/conflict-tables.json (7 bảng gỡ nhầm; tôn trọng requireAny / requireAlsoAny trên moTa).
//   2. data/decision-tables/<h4.json> qua lib/decision-tables.js (chỉ kích hoạt khi uv có >= 2 ứng viên dài >= 6 số thuộc h4).
// Bảng verified: true → NGUOI_DUYET; verified: false → giữ nguyên AI_NHAP để cửa lọc NGUON_CHUA_DUYET (ADR-0017).
// Thuần tất định, 0 lượt LLM, không ghi.
'use strict';

const { dataReadPath } = require('../../data-paths');
const khoTep = require('../../kho-tep');
const DT = require('../../decision-tables');
const { phraseHits, foldProductText, originalProductText } = require('../../conflict-resolver');
const { tacDongThueGiua } = require('../../hop-dong-cau-hoi');
const { ganVaiTroCauHoi } = require('../phan-vai-cau-hoi');
const { xayKhoangSo, roiNhauKhoang, thuCanCu } = require('./ranh-gioi-pn6');

const NGUON = 'BANG_QUYET_DINH';
const DAI_CAU_TOI_DA = 600;
const DAI_MO_TA_TOI_DA = 8000;
let _locLuatBangQuyetDinh = null;

/** Đặt (hoặc gỡ, với null) bộ lọc luật của bảng quyết định / bảng xung đột — chỉ thước đo dùng cho bộ sạch nửa THU. */
function datBoLocLuatBangQuyetDinh(fn) {
  _locLuatBangQuyetDinh = typeof fn === 'function' ? fn : null;
}

const mang = (x) => (Array.isArray(x) ? x : []);
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const cungNhanh = (a, b) => Boolean(a) && Boolean(b) && (a.startsWith(b) || b.startsWith(a));

const _jsonCache = new Map();
function docJsonCache(rel) {
  const p = dataReadPath(rel);
  if (_jsonCache.has(p)) return _jsonCache.get(p);
  let v = null;
  try { v = JSON.parse(khoTep.docTep(rel, p, { toanCuc: true })); } catch { v = null; }
  _jsonCache.set(p, v);
  return v;
}

function docBangXungDot() {
  const raw = docJsonCache('conflict-tables.json');
  return (raw && raw.tables && typeof raw.tables === 'object') ? raw.tables : {};
}

function docThuocTinh() {
  const raw = docJsonCache('attributes.json');
  return (raw && raw.attributes && typeof raw.attributes === 'object') ? raw.attributes : {};
}

function khopDieuKienMoTa(table, folded, original) {
  const req1 = mang(table.requireAny).filter(Boolean);
  if (req1.length && (!folded || !req1.some((p) => phraseHits(folded, p, original)))) return false;
  const req2 = mang(table.requireAlsoAny).filter(Boolean);
  if (req2.length && (!folded || !req2.some((p) => phraseHits(folded, p, original)))) return false;
  return true;
}

function nhanLuaChonConflict(inp, def, value) {
  if (inp && inp.optionsVi && inp.optionsVi[value]) return String(inp.optionsVi[value]);
  if (def && def.optionsVi && def.optionsVi[value]) return String(def.optionsVi[value]);
  if (def && def.labelsVi && def.labelsVi[value]) return String(def.labelsVi[value]);
  if (value === 'yes') return 'Có';
  if (value === 'no') return 'Không';
  const det = inp && inp.detect && Array.isArray(inp.detect[value]) ? inp.detect[value] : [];
  if (det.length) return String(det[0]);
  return String(value);
}

function khoangTuCondSo(cond) {
  if (!cond || typeof cond !== 'object') return null;
  if (cond.eq != null) return null;
  let lo = -Infinity;
  let loIn = false;
  let hi = Infinity;
  let hiIn = false;
  let co = false;
  if (typeof cond.gte === 'number' && Number.isFinite(cond.gte)) { lo = cond.gte; loIn = true; co = true; }
  if (typeof cond.gt === 'number' && Number.isFinite(cond.gt)) { lo = cond.gt; loIn = false; co = true; }
  if (typeof cond.lte === 'number' && Number.isFinite(cond.lte)) { hi = cond.lte; hiIn = true; co = true; }
  if (typeof cond.lt === 'number' && Number.isFinite(cond.lt)) { hi = cond.lt; hiIn = false; co = true; }
  return co ? { lo, loIn, hi, hiIn } : null;
}

function dieuKienNguyenTuTuCondSo(cond) {
  if (!cond || typeof cond !== 'object' || cond.eq != null) return null;
  const out = [];
  if (typeof cond.gte === 'number' && Number.isFinite(cond.gte)) out.push({ op: '>=', value: cond.gte });
  if (typeof cond.gt === 'number' && Number.isFinite(cond.gt)) out.push({ op: '>', value: cond.gt });
  if (typeof cond.lte === 'number' && Number.isFinite(cond.lte)) out.push({ op: '<=', value: cond.lte });
  if (typeof cond.lt === 'number' && Number.isFinite(cond.lt)) out.push({ op: '<', value: cond.lt });
  return out.length ? out : null;
}

function canCuCuaLuat(rules, table, idBang) {
  const ds = [];
  for (const r of rules) {
    const nguon = String(r.source || table.sourceVi || `bangQuyetDinh:${idBang}`).trim();
    const trich = String(r.reasonVi || r.source || table.sourceVi || '').trim();
    if (trich) ds.push({ nguon, trich });
  }
  if (!ds.length && (table.sourceVi || table.essenceTestVi)) {
    ds.push({
      nguon: String(table.sourceVi || `bangQuyetDinh:${idBang}`).trim(),
      trich: String(table.sourceVi || table.essenceTestVi).trim(),
    });
  }
  return thuCanCu(ds);
}

function xuLyMotBang({ idBang, table, uvScope, attrs, laDecisionTable, cau, biLoc }) {
  const rulesGoc = mang(table.rules);
  const rulesAll = _locLuatBangQuyetDinh
    ? rulesGoc.filter((r) => _locLuatBangQuyetDinh(r, table, idBang))
    : rulesGoc;
  if (!rulesAll.length) return;

  // Ánh xạ mỗi luật sang tập ứng viên trong uvScope mà luật đó chạm tới
  const rulesKhop = [];
  const pbTap = new Set();
  for (const r of rulesAll) {
    const rHs = so(r && r.hs);
    if (rHs.length < 4) continue;
    const hitU = uvScope.filter((u) => cungNhanh(rHs, u));
    if (!hitU.length) continue;
    for (const u of hitU) pbTap.add(u);
    rulesKhop.push({ rule: r, hitU });
  }
  const pb = [...pbTap].sort();
  if (pb.length < 2) return;

  const doTin = table.verified === true ? 'NGUOI_DUYET' : 'AI_NHAP';

  for (const rawInp of mang(table.inputs)) {
    if (!rawInp || !rawInp.attribute) continue;
    const attr = String(rawInp.attribute);
    const rulesRang = rulesKhop.filter((x) => x.rule.when && Object.prototype.hasOwnProperty.call(x.rule.when, attr));
    if (!rulesRang.length) continue;

    const khoa = `bangQuyetDinh:${idBang}:${attr}`;
    const def = attrs[attr] || {};
    const type = rawInp.type || (Array.isArray(rawInp.domain || def.domain) ? 'enum' : 'number');
    const domain = rawInp.domain || def.domain || null;
    const rawQ = rawInp.questionVi || def.questionVi || '';
    const noiDung = String(rawQ).trim().slice(0, DAI_CAU_TOI_DA);
    if (!noiDung) continue;
    if (noiDung.includes('→')) {
      biLoc.push({ khoa, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
      continue;
    }

    let luaChon = [];
    if (type === 'enum') {
      if (!Array.isArray(domain) || domain.length < 2) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
        continue;
      }
      const opts = laDecisionTable
        ? (DT.optionsViOf(rawInp) || domain.map((v) => ({ value: v, labelVi: String(v) })))
        : domain.map((v) => ({ value: v, labelVi: nhanLuaChonConflict(rawInp, def, v) }));

      for (const o of opts) {
        const tap = new Set();
        for (const { rule, hitU } of rulesKhop) {
          const hasAttr = rule.when && Object.prototype.hasOwnProperty.call(rule.when, attr);
          let tuongThich = true;
          if (hasAttr) {
            const cond = rule.when[attr];
            if (typeof cond === 'string') tuongThich = cond === o.value;
            else if (cond && Array.isArray(cond.in)) tuongThich = cond.in.map(String).includes(String(o.value));
          }
          if (tuongThich) for (const u of hitU) tap.add(u);
        }
        const giu = [...tap].sort();
        if (giu.length) luaChon.push({ value: String(o.value), labelVi: String(o.labelVi || o.value), giu });
      }
    } else if (type === 'number') {
      const atomicConds = [];
      let khongChuan = false;
      for (const { rule } of rulesRang) {
        const ds = dieuKienNguyenTuTuCondSo(rule.when[attr]);
        if (!ds) { khongChuan = true; break; }
        atomicConds.push(...ds);
      }
      if (khongChuan || !atomicConds.length) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: 'NGUONG_KHAC_QUY_UOC' });
        continue;
      }
      const phan = xayKhoangSo(atomicConds, (v) => v, rawInp.unit || def.unit || '');
      if (phan.loi) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: phan.loi });
        continue;
      }
      for (const kh of phan.khoang) {
        const tap = new Set();
        for (const { rule, hitU } of rulesKhop) {
          const hasAttr = rule.when && Object.prototype.hasOwnProperty.call(rule.when, attr);
          let tuongThich = true;
          if (hasAttr) {
            const ci = khoangTuCondSo(rule.when[attr]);
            if (ci && roiNhauKhoang(kh.khoang, ci)) tuongThich = false;
          }
          if (tuongThich) for (const u of hitU) tap.add(u);
        }
        const giu = [...tap].sort();
        if (giu.length) luaChon.push({ value: kh.value, labelVi: kh.labelVi, giu });
      }
    } else {
      biLoc.push({ khoa, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
      continue;
    }

    const canCuCau = canCuCuaLuat(rulesRang.map((x) => x.rule), table, idBang);
    const vai = ganVaiTroCauHoi({ khoa, attribute: attr, noiDung, luaChon });
    const thue = tacDongThueGiua(pb);

    cau.push({
      khoa,
      nguon: NGUON,
      doTin,
      noiDung,
      ungVienPhanBiet: pb,
      luaChon,
      canCuCau,
      vaiTroNguoiTraLoi: vai.vaiTroNguoiTraLoi,
      hinhThucThuThap: vai.hinhThucThuThap,
      ...(thue ? { tacDongThue: thue } : {}),
    });
  }
}

/** Đầu đọc BANG_QUYET_DINH: ({ ungVien, moTa }) => { cau[], biLoc[] }. */
function dauDocBangQuyetDinh({ ungVien = [], moTa = '' } = {}) {
  const cau = [];
  const biLoc = [];
  const uv = [...new Set(mang(ungVien).map(so).filter((m) => m.length >= 4))];
  if (uv.length < 2) return { cau, biLoc };

  const attrs = docThuocTinh();
  const moTaCat = String(moTa || '').slice(0, DAI_MO_TA_TOI_DA);
  const folded = moTaCat.trim() ? foldProductText(moTaCat) : '';
  const original = moTaCat.trim() ? originalProductText(moTaCat) : '';

  // Nguồn 1: data/conflict-tables.json
  const bangXungDot = docBangXungDot();
  for (const idBang of Object.keys(bangXungDot).sort()) {
    const table = bangXungDot[idBang];
    if (!table || typeof table !== 'object') continue;
    if (!khopDieuKienMoTa(table, folded, original)) continue;
    xuLyMotBang({ idBang, table, uvScope: uv, attrs, laDecisionTable: false, cau, biLoc });
  }

  // Nguồn 2: data/decision-tables/<h4.json> (chỉ kích hoạt khi uv có >= 2 ứng viên dài >= 6 số thuộc h4)
  const uv6TheoH4 = new Map();
  for (const u of uv) {
    if (u.length < 6) continue;
    const h4 = u.slice(0, 4);
    let ds = uv6TheoH4.get(h4);
    if (!ds) { ds = []; uv6TheoH4.set(h4, ds); }
    ds.push(u);
  }
  const dsBang = new Set(DT.listTables());
  for (const h4 of [...uv6TheoH4.keys()].sort()) {
    const uvH4 = uv6TheoH4.get(h4);
    if (uvH4.length < 2 || !dsBang.has(h4)) continue;
    const table = DT.loadTable(h4);
    if (!table) continue;
    xuLyMotBang({ idBang: h4, table, uvScope: uvH4, attrs, laDecisionTable: true, cau, biLoc });
  }

  return { cau, biLoc };
}

module.exports = { dauDocBangQuyetDinh, docBangXungDot, khopDieuKienMoTa, datBoLocLuatBangQuyetDinh };
