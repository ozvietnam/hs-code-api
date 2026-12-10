// lib/tri-thuc/loai-tru.js — Móng v2 khâu 2 (M-87, ADR-0004 bậc 4): câu LOẠI TRỪ quanh một nhóm 4 số.
// Không gõ cứng danh sách nào: rút từ bảng cạnh nghĩa M-33 (data/luat-goc/nghia-canh/*.jsonl), nạp bằng napNghiaCanh
// của Sổ vết (lib/so-vet/kiem.js, M-51) — cùng bảng Sổ vết dùng để đòi trả lời mọi cạnh LOAI_SANG. Chỉ lấy cạnh KHOP.
//   - loaiTruRa(nhom): câu chú giải PHÁP LÝ (cg) của Phần và Chương chứa nhóm có cạnh LOAI_SANG (Quy tắc 1: soát loại trừ).
//   - chuGiaiDich(goc, nhom): câu chú giải pháp lý của Phần/Chương ĐÍCH mà câu loại trừ trỏ tới:
//       nguoc = LOAI_SANG ngược về nhóm/Chương/Phần của ứng viên (ranh giới hai chiều);
//       keo   = GOM / PHAN_VE / AP_DUNG (luật kéo hàng vào đích, ví dụ Chú giải 2 Phần XVI về bộ phận máy).
//   - tapSoat(nhom): mọi câu loại trừ chạm ranh giới của nhóm (ra: chú giải Phần/Chương/nhóm; vào: câu LOAI_SANG trỏ tới
//     nhóm/Chương/Phần đó) — kiem-vet dùng để đòi vết bậc 4 trích ít nhất một câu đã soát.
// Tất định, không LLM, không mạng, không ghi data/.
'use strict';
const path = require('node:path');
const { napNghiaCanh } = require('../so-vet/kiem');
const { CHUONG_SANG_PHAN } = require('../do-thi/dan-chieu');
const { chu } = require('./ghim-toa-do');

const GOC_LUAT = path.join(__dirname, '..', '..', 'data', 'luat-goc');
const RE_CG = /^(chuong:\d{2}|phan:[IVX]+):cg(?::|$)/;
const RE_GOC = /^(chuong:\d{2}|phan:[IVX]+|nhom:\d{4})(?::|$)/;
const RE_GOC_CUA = /^(phan:[IVX]+|chuong:\d{2})(?::|$)/;
const KEO_VAO = new Set(['GOM', 'PHAN_VE', 'AP_DUNG']);
const LUAT_KEO_MAC_DINH = new Set(['PHAN_VE', 'AP_DUNG']);
let CHI_MUC = null;

const nutCua = (id) => { const s = String(id || ''); const i = s.lastIndexOf('#'); return i < 0 ? s : s.slice(0, i); };
const them = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };

function laConCuaMinh(den, tienTo) {
  if (typeof den !== 'string' || den.length <= tienTo.length || !den.startsWith(tienTo)) return false;
  const ma = den.charCodeAt(tienTo.length);
  return ma >= 48 && ma <= 57;
}

function chiMuc() {
  if (CHI_MUC) return CHI_MUC;
  const cgTheoGoc = new Map(); // 'chuong:39' | 'phan:VII' → cạnh (mọi loại) xuất phát từ chú giải pháp lý cg của Phần/Chương đó
  const loaiTheoGoc = new Map(); // 'chuong:39' | 'phan:VII' | 'nhom:3926' → cạnh LOAI_SANG xuất phát từ mọi câu của gốc đó
  const loaiTheoDen = new Map(); // den → cạnh LOAI_SANG trỏ tới den
  for (const e of napNghiaCanh(GOC_LUAT).canh) {
    if (e.trangThai !== 'KHOP' || !e.loai) continue;
    const nut = nutCua(e.tu);
    const cg = RE_CG.exec(nut);
    if (cg) them(cgTheoGoc, cg[1], e);
    if (e.loai !== 'LOAI_SANG') continue;
    const g = RE_GOC.exec(nut);
    if (g) them(loaiTheoGoc, g[1], e);
    them(loaiTheoDen, e.den, e);
  }
  CHI_MUC = {
    cgTheoGoc,
    loaiTheoGoc,
    loaiTheoDen,
    idGonCache: new Map(),
    cauDanCache: new Map(),
    loaiTruRaCache: new Map(),
    loaiTruNhomCache: new Map(),
    luatKeoMacDinhCache: new Map(),
    chuGiaiDichCache: new Map(),
    tapSoatCache: new Map(),
  };
  return CHI_MUC;
}

/** Chương và Phần của một nhóm 4 số. */
function phamVi(nhom) {
  const chuong = String(nhom).slice(0, 2);
  return { nhom: String(nhom).slice(0, 4), chuong, phan: CHUONG_SANG_PHAN[chuong] || null };
}

/** Gốc Phần/Chương của một id đích: 'phan:XVI:cg:2' → 'phan:XVI'; 'chuong:90' → 'chuong:90'; nút biểu/nhóm → null. */
function gocCua(den) {
  const m = RE_GOC_CUA.exec(String(den || ''));
  return m ? m[1] : null;
}

/** Một nhóm 4 số có nằm trong gốc Phần/Chương không. */
function thuocGoc(nhom, goc) {
  const p = phamVi(nhom);
  return goc === `chuong:${p.chuong}` || goc === `phan:${p.phan}`;
}

/** Id gọn để trích: dùng id nút khi câu là trọn nút (kiem-vet ghim được cả hai). */
function idGon(cauId) {
  const cache = chiMuc().idGonCache;
  if (cache.has(cauId)) return cache.get(cauId);
  const nut = nutCua(cauId);
  let kq = cauId;
  if (nut !== cauId) {
    const cNut = chu(nut);
    if (cNut != null && cNut === chu(cauId)) kq = nut;
  }
  cache.set(cauId, kq);
  return kq;
}

/** Câu dẫn của một mục chú giải ("2. Chương này không bao gồm:" của mục (s)) — nút cha theo cấu trúc id, nếu có chữ. */
function cauDan(cauId) {
  const cache = chiMuc().cauDanCache;
  if (cache.has(cauId)) return cache.get(cauId);
  const nut = nutCua(cauId);
  const cha = nut.replace(/:[^:]+$/, '');
  const kq = cha !== nut && RE_CG.test(cha) && /:cg:[^:]+/.test(cha) && chu(cha) != null ? cha : null;
  cache.set(cauId, kq);
  return kq;
}

/**
 * Câu loại trừ RA của nhóm: chú giải pháp lý (cg) của Phần rồi Chương chứa nhóm, có cạnh LOAI_SANG.
 * Bỏ đích là phân nhóm của chính nhóm (Quy tắc 6, chưa tới lượt ở bậc 4). Trả [{id, den: [...]}] theo thứ tự luật.
 */
function loaiTruRa(nhom) {
  const p = phamVi(nhom);
  const cm = chiMuc();
  let cached = cm.loaiTruRaCache.get(p.nhom);
  if (cached === undefined) {
    const ra = new Map();
    const tienTo = `bieu:${p.nhom}`;
    for (const goc of [p.phan && `phan:${p.phan}`, `chuong:${p.chuong}`].filter(Boolean)) {
      for (const e of cm.cgTheoGoc.get(goc) || []) {
        if (e.loai !== 'LOAI_SANG' || laConCuaMinh(e.den, tienTo)) continue;
        const id = idGon(e.tu);
        let muc = ra.get(id);
        if (!muc) { muc = { id, den: [] }; ra.set(id, muc); }
        if (!muc.den.includes(e.den)) muc.den.push(e.den);
      }
    }
    cached = [...ra.values()];
    cm.loaiTruRaCache.set(p.nhom, cached);
  }
  return cached.map((x) => ({ id: x.id, den: x.den.slice() }));
}

/**
 * Đoạn chú giải chi tiết RIÊNG của nhóm (nhom:<4 số>:…) có cạnh LOAI_SANG KHOP — đoạn loại hàng ra khỏi nhóm hoặc chỉ sang nơi
 * khác (vd nhom:1504:ct:2 → Chương 30). Trả id nút (trọn đoạn), không trùng, theo thứ tự cạnh trong bảng M-33.
 */
function loaiTruNhom(nhom) {
  const ma = String(nhom).slice(0, 4);
  const cm = chiMuc();
  let cached = cm.loaiTruNhomCache.get(ma);
  if (cached === undefined) {
    const ra = [];
    const daCo = new Set();
    for (const e of cm.loaiTheoGoc.get(`nhom:${ma}`) || []) {
      const nut = nutCua(e.tu);
      if (!daCo.has(nut) && chu(nut) != null) { daCo.add(nut); ra.push(nut); }
    }
    cached = ra;
    cm.loaiTruNhomCache.set(ma, cached);
  }
  return cached.slice();
}

/**
 * Chú giải pháp lý (cg) cùng Phần và Chương chứa nhóm có cạnh PHAN_VE hoặc AP_DUNG (hoặc các loại trong tuyChon.loai).
 * Bỏ đích là phân nhóm con của chính nhóm (^bieu:<nhom>\d). Trả mảng id nút duy nhất có chữ nguyên văn trong kho.
 */
function luatKeoCungGoc(nhom, tuyChon = {}) {
  const p = phamVi(nhom);
  const cm = chiMuc();
  const laMacDinh = tuyChon === undefined || tuyChon.loai === undefined;
  if (laMacDinh) {
    const cached = cm.luatKeoMacDinhCache.get(p.nhom);
    if (cached !== undefined) return cached.slice();
  }
  const loai = tuyChon.loai instanceof Set
    ? tuyChon.loai
    : Array.isArray(tuyChon.loai) ? new Set(tuyChon.loai) : LUAT_KEO_MAC_DINH;
  const tienTo = `bieu:${p.nhom}`;
  const ra = [];
  const daCo = new Set();
  for (const goc of [p.phan && `phan:${p.phan}`, `chuong:${p.chuong}`].filter(Boolean)) {
    for (const e of cm.cgTheoGoc.get(goc) || []) {
      if (!loai.has(e.loai) || laConCuaMinh(e.den, tienTo)) continue;
      const nut = nutCua(e.tu);
      if (!daCo.has(nut) && chu(nut) != null) { daCo.add(nut); ra.push(nut); }
    }
  }
  if (laMacDinh) {
    cm.luatKeoMacDinhCache.set(p.nhom, ra);
    return ra.slice();
  }
  return ra;
}

/**
 * Chú giải pháp lý của gốc đích (Phần/Chương khác) liên quan tới ranh giới với nhóm ứng viên.
 * nguoc: câu LOAI_SANG của đích trỏ ngược về nhóm/Chương/Phần ứng viên; keo: câu GOM/PHAN_VE/AP_DUNG (luật kéo hàng vào đích).
 */
function chuGiaiDich(goc, nhom) {
  const p = phamVi(nhom);
  const cm = chiMuc();
  const khoa = `${goc}\u0000${p.nhom}`;
  let cached = cm.chuGiaiDichCache.get(khoa);
  if (cached === undefined) {
    const dChuong = `chuong:${p.chuong}`;
    const dPhan = `phan:${p.phan}`;
    const dBieuChuong = `bieu:${p.chuong}`;
    const dBieuNhom = `bieu:${p.nhom}`;
    const nguoc = [];
    const nguocSet = new Set();
    const keo = [];
    const keoSet = new Set();
    for (const e of cm.cgTheoGoc.get(goc) || []) {
      const id = idGon(e.tu);
      const den = e.den;
      const veMinh = den === dChuong || den === dPhan || den === dBieuChuong || String(den).startsWith(dBieuNhom);
      if (e.loai === 'LOAI_SANG' && veMinh) {
        if (!nguocSet.has(id)) { nguocSet.add(id); nguoc.push(id); }
      } else if (KEO_VAO.has(e.loai) && !keoSet.has(id)) {
        keoSet.add(id); keo.push(id);
      }
    }
    cached = { nguoc, keo: keo.filter((id) => !nguocSet.has(id)) };
    cm.chuGiaiDichCache.set(khoa, cached);
  }
  return { nguoc: cached.nguoc.slice(), keo: cached.keo.slice() };
}

/**
 * Tập câu loại trừ chạm ranh giới của nhóm (id câu và id nút): câu LOAI_SANG xuất phát từ Phần, Chương, chú giải nhóm;
 * và câu LOAI_SANG ở bất kỳ đâu trỏ tới nhóm, Chương hoặc Phần đó. Rỗng khi luật không có câu loại trừ nào quanh nhóm.
 */
function tapSoat(nhom) {
  const p = phamVi(nhom);
  const cm = chiMuc();
  let cached = cm.tapSoatCache.get(p.nhom);
  if (cached === undefined) {
    const { loaiTheoGoc, loaiTheoDen } = cm;
    const tap = new Set();
    const nap = (ds) => { for (const e of ds || []) { tap.add(e.tu); tap.add(nutCua(e.tu)); } };
    for (const g of [p.phan && `phan:${p.phan}`, `chuong:${p.chuong}`, `nhom:${p.nhom}`].filter(Boolean)) nap(loaiTheoGoc.get(g));
    for (const d of [`bieu:${p.nhom}`, `chuong:${p.chuong}`, p.phan && `phan:${p.phan}`].filter(Boolean)) nap(loaiTheoDen.get(d));
    cached = [...tap];
    cm.tapSoatCache.set(p.nhom, cached);
  }
  return new Set(cached);
}

function datLai() { CHI_MUC = null; }

module.exports = { loaiTruRa, loaiTruNhom, luatKeoCungGoc, chuGiaiDich, tapSoat, phamVi, gocCua, thuocGoc, cauDan, idGon, nutCua, datLai };
