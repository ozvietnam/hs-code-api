// lib/tri-thuc/ho-so-doc.js — Móng v2 khâu 2 (M-87): đọc hồ sơ "đọc một lần" (data/ho-so-ma/doc-mot-lan/<CC>/) cho gói chọn
// dòng con: điểm mơ hồ (diem-mo-ho.jsonl), điều kiện và giải chồng (dieu-kien.jsonl) gắn với nút.
// Chỉ đọc và gom theo nút; không suy luận thay LLM. Chữ luật đưa vào gói đọc lại theo toạ độ (ghim-toa-do), không lấy lời người đọc làm luật.
'use strict';
const path = require('node:path');
const { chu } = require('./ghim-toa-do');
const khoTep = require('../kho-tep');

const GOC = path.join(__dirname, '..', '..', 'data', 'ho-so-ma', 'doc-mot-lan');
const CACHE = new Map();
const CACHE_CHUONG = new Map();
const CACHE_NHOM = new Map();

const relDoc = (cc, ten) => `ho-so-ma/doc-mot-lan/${cc}/${ten}`;

// Chế độ theo nhóm (#3122, Cửa Cloudflare): dieu-kien.jsonl và diem-mo-ho.jsonl của chương được tách sẵn thành lát theo nhóm 4 số
// (tệp ảo `<cc>/nhom/<n4>.<ten>` và `<cc>/nhom/chuong.<ten>` cho dòng không thuộc nhóm nào), để nạp trước theo nhóm ứng viên
// thay vì cả chương. Lát chỉ có ở nguồn cắm vào lib/kho-tep.js (gói Cloudflare hay thước đo); trên đĩa không có dấu
// `@theo-nhom` nên ở nhà vẫn đọc cả chương như cũ. Lát giữ nguyên thứ tự dòng, nên gom theo nút ra trùng bản cả chương.
const REL_DAU_THEO_NHOM = 'ho-so-ma/doc-mot-lan/@theo-nhom';
const cheDoTheoNhom = () => khoTep.coTep(REL_DAU_THEO_NHOM, path.join(GOC, '@theo-nhom'));
/** Lát chứa dòng của một nút: mã 4 số đầu của nút bieu:<mã ≥ 4 số>, còn lại là lát 'chuong'. */
function latCuaNut(nut) {
  const m = /^bieu:(\d{4})/.exec(String(nut || ''));
  return m ? m[1] : 'chuong';
}

function docJsonl(cc, ten) {
  const rel = relDoc(cc, ten);
  const tep = path.join(GOC, cc, ten);
  if (!khoTep.coTep(rel, tep)) return [];
  const ra = [];
  for (const dong of khoTep.docTep(rel, tep).split('\n')) {
    if (!dong.trim()) continue;
    try { ra.push(JSON.parse(dong)); } catch { /* bỏ dòng hỏng */ }
  }
  return ra;
}

/** Chuẩn hoá đầu vào chương ('72', 72, 'chuong:72', 'bieu:7204') thành mã 2 chữ số ('72'). */
function chuanMaChuong(chuong) {
  const s = String(chuong ?? '').trim();
  if (!s) return null;
  let m = /^chuong:(\d{1,2})(?::|$)/.exec(s);
  if (m) return m[1].padStart(2, '0');
  m = /^(?:bieu|nhom|pn|sen|wco|en):(\d{2})/.exec(s);
  if (m) return m[1];
  const digits = s.replace(/\D/g, '');
  if (!digits) return null;
  return digits.length === 1 ? `0${digits}` : digits.slice(0, 2);
}

/** Rút mọi toạ độ câu luật ghim được (chu(id) != null) từ các biến thể canCu ({idCau}, {nguon}, {theo}, hoặc chuỗi). */
function trichToaDoCanCu(...nguons) {
  const ra = [];
  const da = new Set();
  const them = (x) => {
    if (!x) return;
    if (Array.isArray(x)) {
      for (const item of x) them(item);
      return;
    }
    if (typeof x === 'string') {
      const id = x.trim();
      if (id && !da.has(id) && chu(id) != null) {
        da.add(id);
        ra.push(id);
      }
      return;
    }
    if (typeof x === 'object') {
      for (const k of ['idCau', 'nguon', 'theo']) {
        if (x[k]) them(x[k]);
      }
    }
  };
  for (const ng of nguons) them(ng);
  return ra;
}

/** Tách danh sách đích thô và các mã chương 2 số từ các biến thể trường đích của loaiTru / canhTranh. */
function tachChuongDich(...truongs) {
  const dich = [];
  const daDich = new Set();
  const chuongDich = [];
  const daChuong = new Set();
  const xuLy = (v) => {
    if (v == null) return;
    if (Array.isArray(v)) {
      for (const x of v) xuLy(x);
      return;
    }
    const raw = String(v).trim();
    if (!raw) return;
    for (const part of raw.split(/\s*[/,;]\s*/).filter(Boolean)) {
      if (!daDich.has(part)) {
        daDich.add(part);
        dich.push(part);
      }
      let cc = null;
      const mCh = /^chuong:(\d{1,2})(?::|$)/.exec(part);
      const mBi = /^(?:bieu|nhom):(\d{2})/.exec(part);
      if (mCh) cc = mCh[1].padStart(2, '0');
      else if (mBi) cc = mBi[1];
      else if (/^\d{1,2}$/.test(part)) cc = part.padStart(2, '0');
      if (cc && !daChuong.has(cc)) {
        daChuong.add(cc);
        chuongDich.push(cc);
      }
    }
  };
  for (const t of truongs) xuLy(t);
  return { dich, chuongDich };
}

/** Chuẩn hoá một bản ghi điểm mơ hồ cấp chương, chỉ giữ toạ độ câu luật ghim được (ADR-0005 / ADR-0011). */
function chuanDiemMoHoChuong(m, cc) {
  if (!m || typeof m !== 'object') return null;
  const cauHoi = String(m.cauHoi || '').trim();
  if (!cauHoi) return null;
  const pb = (m.phanBien && typeof m.phanBien === 'object') ? m.phanBien : {};
  const ch = (m.chotNguoiDoc && typeof m.chotNguoiDoc === 'object') ? m.chotNguoiDoc : {};
  const ketLuan = ch.ketLuanCuoi || pb.ketLuan || null;
  const hoiKhach = ch.cauHoiKhach || pb.cauHoiKhach || '';
  const cachChot = pb.cachChot || '';
  return {
    id: String(m.id || '').trim() || `dmh:${cc}:${cauHoi.slice(0, 24)}`,
    nut: `chuong:${cc}`,
    cauHoi,
    loaiMoHo: m.loaiMoHo || null,
    ketLuan: ketLuan ? String(ketLuan).trim() : null,
    hoiKhach: hoiKhach ? String(hoiKhach).trim() : '',
    cachChot: cachChot ? String(cachChot).trim() : '',
    canCuIds: trichToaDoCanCu(m.canCuNguoiDoc, m.canCu, m.idCau, m.nguon),
  };
}

/** Hồ sơ đọc một lần cấp Chương từ data/ho-so-ma/doc-mot-lan/<CC>/chuong.json (+ diem-mo-ho.jsonl nút chuong:<CC>). */
function hoSoCapChuong(chuong) {
  const cc = chuanMaChuong(chuong);
  if (!cc) return null;
  if (CACHE_CHUONG.has(cc)) return CACHE_CHUONG.get(cc);
  const tepChuong = path.join(GOC, cc, 'chuong.json');
  if (!khoTep.coTep(relDoc(cc, 'chuong.json'), tepChuong)) {
    CACHE_CHUONG.set(cc, null);
    return null;
  }
  let raw;
  try {
    raw = JSON.parse(khoTep.docTep(relDoc(cc, 'chuong.json'), tepChuong));
  } catch {
    CACHE_CHUONG.set(cc, null);
    return null;
  }
  if (!raw || typeof raw !== 'object') {
    CACHE_CHUONG.set(cc, null);
    return null;
  }

  const loaiTru = [];
  for (const item of Array.isArray(raw.loaiTru) ? raw.loaiTru : []) {
    if (!item || typeof item !== 'object') continue;
    const canCuIds = trichToaDoCanCu(item.canCu, item.idCau, item.nguon);
    if (!canCuIds.length) continue;
    const { dich, chuongDich } = tachChuongDich(
      item.chuongDich, item.dich, item.maDich, item.chuyenSang, item.daySang,
    );
    loaiTru.push({ dich, chuongDich, canCuIds });
  }

  const dinhNghia = [];
  for (const item of Array.isArray(raw.dinhNghia) ? raw.dinhNghia : []) {
    if (!item || typeof item !== 'object') continue;
    const canCuIds = trichToaDoCanCu(item.canCu, item.idCau, item.nguon);
    if (!canCuIds.length) continue;
    const thuatNgu = String(item.thuatNgu ?? item.khaiNiem ?? '').trim();
    dinhNghia.push({ thuatNgu, canCuIds });
  }

  const uuTien = [];
  for (const item of Array.isArray(raw.uuTien) ? raw.uuTien : []) {
    if (!item || typeof item !== 'object') continue;
    const canCuIds = trichToaDoCanCu(item.canCu, item.idCau, item.nguon);
    if (!canCuIds.length) continue;
    const thuTu = Number.isFinite(Number(item.thuTu)) ? Number(item.thuTu) : null;
    uuTien.push({ thuTu, canCuIds });
  }

  const canhTranh = [];
  for (const item of Array.isArray(raw.canhTranh) ? raw.canhTranh : []) {
    if (!item || typeof item !== 'object') continue;
    const canCuIds = trichToaDoCanCu(item.canCu, item.idCau, item.nguon);
    if (!canCuIds.length) continue;
    const { dich, chuongDich } = tachChuongDich(
      item.chuongDich, item.chuong, item.dich, item.doiTuong, item.nut,
    );
    if (!chuongDich.length) continue;
    canhTranh.push({ dich, chuongDich, canCuIds });
  }

  const diemMoHo = [];
  const daMoHo = new Set();
  const themMoHo = (m) => {
    const chuan = chuanDiemMoHoChuong(m, cc);
    if (!chuan) return;
    const key = chuan.id || chuan.cauHoi;
    if (daMoHo.has(key)) return;
    daMoHo.add(key);
    diemMoHo.push(chuan);
  };
  for (const m of Array.isArray(raw.diemMoHo) ? raw.diemMoHo : []) themMoHo(m);
  const nutChuong = `chuong:${cc}`;
  for (const m of docJsonl(cc, cheDoTheoNhom() ? 'nhom/chuong.diem-mo-ho.jsonl' : 'diem-mo-ho.jsonl')) {
    if (m && m.nut === nutChuong) themMoHo(m);
  }

  const ra = {
    chuong: cc,
    nut: nutChuong,
    phan: raw.phan ? String(raw.phan).trim() : null,
    ten: chu(nutChuong) || chu(`bieu:${cc}`) || null,
    canCuIds: trichToaDoCanCu(raw.canCu),
    loaiTru,
    dinhNghia,
    uuTien,
    canhTranh,
    diemMoHo,
  };
  CACHE_CHUONG.set(cc, ra);
  return ra;
}

const gom = (ds, loc) => { const m = new Map(); for (const o of ds) { if (!o || !o.nut || !loc(o)) continue; if (!m.has(o.nut)) m.set(o.nut, []); m.get(o.nut).push(o); } return m; };
function gomHoSo(dk, mh) {
  return {
    moHo: gom(mh, () => true),
    dieuKien: gom(dk, (o) => o.loai === 'DIEU_KIEN' && o.cauHoi),
    giaiChong: gom(dk, (o) => o.loai === 'GIAI_CHONG' && Array.isArray(o.cap)),
  };
}

/** Hồ sơ đọc một lần của một Chương, gom theo nút: { moHo, dieuKien, giaiChong } (Map nút → danh sách). Chương chưa đọc → Map rỗng. */
function hoSoChuong(chuong) {
  const cc = String(chuong).slice(0, 2);
  if (CACHE.has(cc)) return CACHE.get(cc);
  const ra = gomHoSo(docJsonl(cc, 'dieu-kien.jsonl'), docJsonl(cc, 'diem-mo-ho.jsonl'));
  CACHE.set(cc, ra);
  return ra;
}

/** Như hoSoChuong nhưng chỉ một lát nhóm 4 số (chế độ theo nhóm). */
function hoSoLatNhom(n4) {
  if (CACHE_NHOM.has(n4)) return CACHE_NHOM.get(n4);
  const cc = n4.slice(0, 2);
  const ra = gomHoSo(docJsonl(cc, `nhom/${n4}.dieu-kien.jsonl`), docJsonl(cc, `nhom/${n4}.diem-mo-ho.jsonl`));
  CACHE_NHOM.set(n4, ra);
  return ra;
}

/** Hồ sơ cho gói chọn con của nút bieu:<mã>: điểm mơ hồ và giải chồng đặt TẠI nút (tranh chấp giữa các dòng con), điều kiện của từng dòng con. */
function hoSoNut(nutId, conIds = []) {
  const ma = (/^bieu:(\d{2,10}(?::td\d+)*)$/.exec(String(nutId)) || [])[1];
  if (!ma) return { moHo: [], giaiChong: [], dieuKien: new Map() };
  // Nút từ 4 số trở xuống: nút và mọi dòng con cùng một nhóm, nên một lát nhóm đủ trả lời.
  const lat = latCuaNut(nutId);
  const h = lat !== 'chuong' && cheDoTheoNhom() ? hoSoLatNhom(lat) : hoSoChuong(ma.slice(0, 2));
  const dieuKien = new Map();
  for (const c of conIds) if (h.dieuKien.has(c)) dieuKien.set(c, h.dieuKien.get(c));
  return { moHo: h.moHo.get(nutId) || [], giaiChong: h.giaiChong.get(nutId) || [], dieuKien };
}

function datLai() {
  CACHE.clear();
  CACHE_CHUONG.clear();
  CACHE_NHOM.clear();
}

module.exports = { hoSoChuong, hoSoNut, hoSoCapChuong, chuanMaChuong, trichToaDoCanCu, datLai, latCuaNut, REL_DAU_THEO_NHOM };
