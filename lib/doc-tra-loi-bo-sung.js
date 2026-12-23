// lib/doc-tra-loi-bo-sung.js — Đọc tất định câu trả lời khách nối sau `| Bổ sung: ...` và giữ ổn định phân nhóm.
// VÌ SAO (#3080): Khi Cổng / zalo-bot chỉ nối chuỗi bổ sung (không gửi facts[]), động cơ chạy lại từ đầu dễ:
// (a) hỏi lại câu đã trả lời/bác bỏ; (b) bỏ qua trả lời ngắn "Không. Nam" cho câu nhị phân duy nhất vừa hỏi;
// (c) nhảy sang phân nhóm anh em (6404.11 -> 6404.19) dù khách không mâu thuẫn với 6404.11.
// TẤT ĐỊNH: 0 lượt gọi LLM, không dựng câu hỏi, không phụ thuộc trạng thái bắt buộc (fallback đọc từ chuỗi).
const { loadSoTay, dong8HieuLuc, danhGiaDong, chotDong8, soTayGates } = require('./so-tay-gates');
const { NHAN_CON_LAI, maCuaLuaChon } = require('./so-tay-cau-hoi');
const { nhanCua, veCua, la: maLa, duongDuoi } = require('./dong-nguoc-loi-khach');
const { checkPolarity } = require('./subheading-check');
const DK = require('./dieu-kien-so');
const T = () => require('./hs-tree.js');

const MAX_TEN_HANG = 4000;
const MAX_CACHE = 256;
const TTL_MS = 30 * 60 * 1000;
const _luotCache = new Map();
const nz = (s) => String(s || '').replace(/\D/g, '');
const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LA_LOAI_KHAC = (ten) => /^lo[aạ]i\s+kh[aá]c\b/iu.test(String(ten || '').replace(/^[-\s–]+/, '').trim());
const khongDau = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const LA_KIEU_TEN_OP = (op) => op === 'TEN_LOAI' || op === 'CONG_DUNG' || op === 'TUONG_TU';
const RE_PHU_TRUC_TIEP = /(?<![\p{L}\p{M}])(?:không|ko|k|chưa)(?![\p{L}\p{M}])\s*$/iu;
const RE_TUY_CHON = /(?<![\p{L}\p{M}])(?:có|đã|được)\s+hoặc\s+(?:không|ko|k|chưa)(?![\p{L}\p{M}])/giu;
const RE_CO_NGAN = /^(?:dạ\s+)?(?:có|đúng|phải|vâng)(?:\s+ạ)?$/iu;
const RE_KHONG_NGAN = /^(?:dạ\s+)?(?:không|ko|k|không\s+phải|chưa|chưa\s+phải|không\s+có)(?:\s+ạ)?$/iu;

function tachChuoiBoSung(tenHang) {
  const parts = String(tenHang || '').slice(0, MAX_TEN_HANG).split(/\s*\|\s*(?=Bổ\s*sung\s*:|Hỏi\s*:)/iu);
  const boSungList = parts.slice(1).map((s) => {
    if (!/^Hỏi\s*:/iu.test(s)) return s.replace(/^Bổ\s*sung\s*:\s*/iu, '').trim();
    const idx = s.search(/\bTrả\s*lời\s*:/iu);
    return idx >= 0 ? s.slice(idx).replace(/^Trả\s*lời\s*:\s*/iu, '').trim() : '';
  }).filter(Boolean);
  return { goc: (parts[0] || '').trim(), boSungList };
}
function taoKhoaLuot({ kenhGoi = null, tier = 'standard', tenHang = '' } = {}) {
  const norm = khongDau(String(tenHang || '').slice(0, MAX_TEN_HANG));
  return norm ? `${kenhGoi || 'public'}|${tier || 'standard'}|${norm}` : '';
}
function tomTatPhanHoiLuot(phanHoi) {
  if (!phanHoi || typeof phanHoi !== 'object') return null;
  const rawQs = Array.isArray(phanHoi.nextAction?.questions) ? phanHoi.nextAction.questions : [];
  return {
    hs: nz(phanHoi.results?.[0]?.hs),
    status: phanHoi.status || null,
    questions: rawQs.slice(0, 8).map((q) => ({ khoa: q?.khoa || q?.fact || q?.attribute || null, factKey: q?.factKey || null, loai: q?.loai || null, options: Array.isArray(q?.options) ? q.options.slice(0, 12) : null })),
  };
}
function ghiNhoLuotHoi(khoa, phanHoi) {
  const tom = khoa && phanHoi?.status === 'NEED_FACTS' ? tomTatPhanHoiLuot(phanHoi) : null;
  if (!tom) return;
  if (_luotCache.has(khoa)) _luotCache.delete(khoa);
  _luotCache.set(khoa, { luc: Date.now(), ...tom });
  while (_luotCache.size > MAX_CACHE) { const k = _luotCache.keys().next().value; if (k === undefined) break; _luotCache.delete(k); }
}
function layNhoLuotHoi(khoa) {
  const v = khoa ? _luotCache.get(khoa) : null;
  if (!v) return null;
  if (Date.now() - v.luc > TTL_MS) { _luotCache.delete(khoa); return null; }
  return v;
}
function _xoaBoNhoChoTest() { _luotCache.clear(); }

function dong8CuaPn6(pn6) {
  const t = T(); const n = t.nodeOf(pn6);
  if (!n) return { n8: 1, phang: true, dong: [] };
  const dong = [];
  const di = (id, sau) => {
    const x = t.nodeOf(id); if (!x || sau > 6) return;
    if (/^\d{8}$/.test(String(x.id)) && !(x.children || []).length) { dong.push({ hs: x.id, tenVi: String(x.tenVi || '').trim(), loaiKhacTran: DK.laLoaiKhacTranTen({ tenVi: x.tenVi }), sau }); return; }
    for (const c of x.children || []) di(c, sau + 1);
  };
  for (const c of n.children || []) di(c, 0);
  return dong.length ? { n8: dong.length, phang: dong.every((d) => d.sau === 0), dong } : { n8: 1, phang: true, dong: [] };
}
function khopMenhDe(menhDe, cum) {
  const m = String(menhDe || '').slice(0, 600).normalize('NFC').replace(/\s+/g, ' ').trim();
  const p = String(cum || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!m || !p) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escRe(p).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
  let coKhang = null;
  for (const hit of m.matchAll(re)) {
    const cleanBefore = (m.slice(Math.max(0, hit.index - 160), hit.index).split(/[.;:!\n()—–]|,(?!\d)\s*/u).pop() || '').replace(RE_TUY_CHON, ' ');
    if (DK.RE_PHU_DINH_VE.test(cleanBefore) || RE_PHU_TRUC_TIEP.test(cleanBefore)) return 'PHU_DINH';
    if (!coKhang) coKhang = 'KHANG_DINH';
  }
  return coKhang;
}
function rutCumDong(h4, pn6) {
  const soTay = loadSoTay(h4);
  const { dongCungPn6 } = soTay ? dong8HieuLuc(soTay, pn6) : { dongCungPn6: [] };
  const nutConPn6 = (soTay?.dieuKienNut || []).filter((n) => {
    const id = String(n?.id || '').trim();
    return /^\d{7}$/.test(id) && id.startsWith(pn6);
  });
  const treeInfo = dong8CuaPn6(pn6);
  let tenCha = '';
  try { tenCha = String(T().nodeOf(pn6)?.tenVi || '').replace(/^[-\s–]+/, '').toLowerCase().trim(); } catch { tenCha = ''; }
  const bang = new Map();
  const bagCua = (hs) => (bang.has(hs) ? bang.get(hs) : bang.set(hs, { pos: new Set(), neg: new Set() }).get(hs));
  const them = (set, raw) => { const s = String(raw || '').replace(/^[-\s–]+/, '').replace(/\s+/g, ' ').trim(); if (s.length >= 4 && !LA_LOAI_KHAC(s) && s.toLowerCase() !== tenCha) set.add(s); };
  for (const d of treeInfo.dong) {
    if (LA_LOAI_KHAC(d.tenVi)) continue;
    const bag = bagCua(d.hs);
    const cleaned = d.tenVi.replace(/^[-\s–]+/, '').replace(/^(?:lo[aạ]i\s+có|lo[aạ]i|giày,?\s*dép\s+(?:có|dùng\s+trong))\s+/iu, '');
    for (const ve of cleaned.split(/[,;]|\bhoặc\b|\bcác\s+loại\s+tương\s+tự\b/iu)) them(bag.pos, ve);
    them(bag.pos, d.tenVi);
  }
  for (const d of dongCungPn6) {
    if (!d.hs || d.loaiKhac) continue;
    const bag = bagCua(d.hs);
    for (const c of d.dieuKienSo || []) for (const cc of Array.isArray(c.phuongAn) ? c.phuongAn.flat() : [c]) {
      for (const v of Array.isArray(cc?.value) ? cc.value : cc?.value != null ? [cc.value] : []) if (typeof v === 'string') them(cc?.chieu === 'PHAI_KHONG' ? bag.neg : bag.pos, v);
    }
    for (const m of DK.layMucTenKhac(d.hs)) if (nz(m.hs) === d.hs) {
      for (const cum of [...(m.cum || []), ...(m.dongNghia || [])]) them(m.loai === 'TRAI_NGHIA' ? bag.neg : bag.pos, cum);
      for (const cum of m.traiNghia || []) them(bag.neg, cum);
    }
  }
  for (const n of nutConPn6) {
    const id = String(n.id).trim();
    const bag = bagCua(id);
    const tenNut = String(T().nodeOf(id)?.tenVi || n.trich || '').replace(/^\d+\s+/, '').replace(/^[-\s–]+/, '').trim();
    if (tenNut && !LA_LOAI_KHAC(tenNut)) them(bag.pos, tenNut);
    for (const c of n.dieuKienSo || []) for (const cc of Array.isArray(c.phuongAn) ? c.phuongAn.flat() : [c]) {
      for (const v of Array.isArray(cc?.value) ? cc.value : cc?.value != null ? [cc.value] : []) if (typeof v === 'string') them(cc?.chieu === 'PHAI_KHONG' ? bag.neg : bag.pos, v);
    }
    for (const m of DK.layMucTenKhac(id)) if (nz(m.hs) === id) {
      for (const cum of [...(m.cum || []), ...(m.dongNghia || [])]) them(m.loai === 'TRAI_NGHIA' ? bag.neg : bag.pos, cum);
      for (const cum of m.traiNghia || []) them(bag.neg, cum);
    }
  }
  return { bang, dongCungPn6, nutConPn6, treeInfo };
}
function danhGiaMenhDeDong(seg, { bang, pn6 }) {
  const hits = new Map();
  const menhDeList = String(seg || '').split(/[.;\n]+/).map((s) => s.trim()).filter(Boolean);
  for (const maMatch of String(seg || '').matchAll(/\b(\d{4})\.?(\d{2})\.?(\d{2})\b/g)) {
    const ma = `${maMatch[1]}${maMatch[2]}${maMatch[3]}`;
    if (ma.startsWith(pn6)) hits.set(ma, khopMenhDe(seg, maMatch[0]) === 'PHU_DINH' ? 'KHONG' : 'CO');
  }
  for (const [hs8, bag] of bang.entries()) {
    let coKhang = false; let coPhu = false;
    for (const md of menhDeList) {
      for (const p of bag.pos) { const k = khopMenhDe(md, p); if (k === 'KHANG_DINH') coKhang = true; else if (k === 'PHU_DINH') coPhu = true; }
      for (const n of bag.neg) if (khopMenhDe(md, n) === 'KHANG_DINH') coPhu = true;
    }
    if (coKhang && !coPhu) hits.set(hs8, 'CO');
    else if (coPhu && !coKhang) hits.set(hs8, 'KHONG');
  }
  return hits;
}
function docCauNhiPhanDangMo({ luot, pn6, dongCungPn6, nutConPn6 = [], productTextTruoc, traLoiDong, treeInfo }) {
  if (luot?.questions?.length) {
    const nhiPhan = [];
    for (const q of luot.questions) {
      const mLa = /^(?:la|cong_dung)_(\d{7,8})$/.exec(String(q.khoa || '')) || /^laDong:(\d{7,8})$/.exec(String(q.factKey || ''));
      if (mLa && mLa[1].startsWith(pn6) && !traLoiDong.has(mLa[1])) nhiPhan.push(mLa[1]);
      else if (Array.isArray(q.options) && q.options.includes('Có') && q.options.includes('Không')) nhiPhan.push(null);
    }
    return nhiPhan.length === 1 && nhiPhan[0] ? [nhiPhan[0]] : [];
  }
  const mo = [];
  for (const d of [...dongCungPn6, ...nutConPn6]) {
    const ma = d.hs || String(d.id || '');
    if (!ma || d.loaiKhac || traLoiDong.has(ma) || !(d.dieuKienSo || []).some((c) => LA_KIEU_TEN_OP(c.op))) continue;
    try { if (danhGiaDong({ ...d, hs: ma }, productTextTruoc).trangThai === 'CHUA_BIET') mo.push(ma); } catch { mo.push(ma); }
  }
  if (mo.length === 1) return mo;
  if (!mo.length && treeInfo.phang) {
    const con = dongConLaiCuaPn6({ pn6, productText: productTextTruoc, traLoiDong, treeInfo }).conSong;
    if (con.length === 1) return [con[0].hs];
  }
  return [];
}
function docTraLoiBoSung({ tenHang = '', top6 = '', lichSuLuot = [] } = {}) {
  const { goc, boSungList } = tachChuoiBoSung(tenHang);
  const pn6 = nz(top6).slice(0, 6);
  const traLoiDong = new Map();
  const khoaDaTraLoi = new Set();
  if (!boSungList.length || pn6.length !== 6) return { goc, boSungList, traLoiDong, khoaDaTraLoi };
  const ctx = rutCumDong(pn6.slice(0, 4), pn6);
  const ghiDong = (ma, ketQua, trich) => {
    traLoiDong.set(ma, { ketQua, trich });
    khoaDaTraLoi.add(`la_${ma}`); khoaDaTraLoi.add(`cong_dung_${ma}`); khoaDaTraLoi.add(`laDong:${ma}`);
    if (ma.length === 7 && ketQua === 'KHONG') {
      for (const d of ctx.treeInfo.dong) {
        if (d.hs.startsWith(ma) && !traLoiDong.has(d.hs)) {
          traLoiDong.set(d.hs, { ketQua: 'KHONG', trich, tuNutCha: ma });
          khoaDaTraLoi.add(`la_${d.hs}`); khoaDaTraLoi.add(`cong_dung_${d.hs}`); khoaDaTraLoi.add(`laDong:${d.hs}`);
        }
      }
    } else if (ma.length === 7 && ketQua === 'CO') {
      for (const [k, v] of [...traLoiDong.entries()]) {
        if (v?.tuNutCha === ma) {
          traLoiDong.delete(k);
          khoaDaTraLoi.delete(`la_${k}`); khoaDaTraLoi.delete(`cong_dung_${k}`); khoaDaTraLoi.delete(`laDong:${k}`);
        }
      }
    }
  };
  let tichLuyTruoc = goc;
  for (let i = 0; i < boSungList.length; i += 1) {
    const seg = boSungList[i];
    const hits = danhGiaMenhDeDong(seg, { bang: ctx.bang, pn6 });
    const chonConLai = ctx.treeInfo.phang && khongDau(seg).includes(khongDau(NHAN_CON_LAI)) && lichSuLuot[i]?.questions?.some((q) => q?.khoa === `chon_dong_${pn6}` && q.options?.includes(NHAN_CON_LAI));
    if (chonConLai) { // khách chọn "Loại khác" ở câu chọn dòng: không phải dòng có tên nào
      for (const d of ctx.treeInfo.dong) if (!LA_LOAI_KHAC(d.tenVi)) ghiDong(d.hs, 'KHONG', seg);
      khoaDaTraLoi.add(`chon_dong_${pn6}`);
    } else if (hits.size > 0) {
      const sortedHits = [...hits.entries()].sort((a, b) => b[0].length - a[0].length);
      for (const [ma, kq] of sortedHits) ghiDong(ma, kq, seg);
      khoaDaTraLoi.add(`chon_dong_${pn6}`);
    } else {
      const mds = seg.split(/[.;,\n]+/).map((s) => s.trim()).filter(Boolean);
      const co = mds.some((s) => RE_CO_NGAN.test(s));
      const khong = mds.some((s) => RE_KHONG_NGAN.test(s));
      if (co !== khong) {
        const mo = docCauNhiPhanDangMo({ luot: lichSuLuot[i] || null, pn6, dongCungPn6: ctx.dongCungPn6, nutConPn6: ctx.nutConPn6, productTextTruoc: tichLuyTruoc, traLoiDong, treeInfo: ctx.treeInfo });
        if (mo.length === 1) ghiDong(mo[0], co ? 'CO' : 'KHONG', seg);
      }
    }
    tichLuyTruoc = `${tichLuyTruoc} | Bổ sung: ${seg}`;
  }
  return { goc, boSungList, traLoiDong, khoaDaTraLoi };
}
function dongConLaiCuaPn6({ pn6, productText = '', traLoiDong = new Map(), treeInfo = null } = {}) {
  const s6 = nz(pn6).slice(0, 6);
  const info = treeInfo || dong8CuaPn6(s6);
  if (!info.phang || info.n8 < 2) return { phang: info.phang, conSong: [], loaiKhac: [], coTen: [], daLoai: 0 };
  const soTay = loadSoTay(s6.slice(0, 4));
  const { dongCungPn6 } = soTay ? dong8HieuLuc(soTay, s6) : { dongCungPn6: [] };
  const byHs = new Map(dongCungPn6.map((d) => [d.hs, d]));
  const loaiKhac = []; const coTen = []; const conSong = [];
  for (const d of info.dong) {
    if (d.loaiKhacTran || LA_LOAI_KHAC(d.tenVi)) { loaiKhac.push(d); continue; }
    coTen.push(d);
    const kqDong = traLoiDong?.get(d.hs)?.ketQua;
    if (kqDong === 'KHONG') continue;
    if (kqDong !== 'CO' && traLoiDong?.get(d.hs.slice(0, 7))?.ketQua === 'KHONG') continue;
    try { if (byHs.has(d.hs) && danhGiaDong(byHs.get(d.hs), productText).trangThai === 'TRAI') continue; } catch { /* giữ */ }
    conSong.push(d);
  }
  return { phang: true, conSong, loaiKhac, coTen, daLoai: coTen.length - conSong.length };
}
function chotDong8TuTraLoi({ pn6, productText = '', traLoiDong } = {}) {
  const s6 = nz(pn6).slice(0, 6);
  if (s6.length !== 6 || !traLoiDong?.size) return null;
  const info = dong8CuaPn6(s6);
  const { conSong, loaiKhac, coTen } = dongConLaiCuaPn6({ pn6: s6, productText, traLoiDong, treeInfo: info });
  const dsCo = conSong.filter((d) => traLoiDong.get(d.hs)?.ketQua === 'CO');
  if (dsCo.length === 1 && !loaiKhac.some((lk) => lk.hs === dsCo[0].hs)) {
    const d = dsCo[0];
    return { checked: true, ketQua: 'CHOT', hs: d.hs, tuHs: s6, dieuKien: [], traNguon: [{ nguon: `tax.${d.hs}`, trich: d.tenVi }], tomTatLyDo: `khách xác nhận ${d.hs}` };
  }
  if (info.phang && loaiKhac.length === 1 && coTen.length >= 1 && conSong.length === 0) {
    const lk = loaiKhac[0];
    return { checked: true, ketQua: 'LOAI_KHAC', hs: lk.hs, tuHs: s6, dieuKien: [], traNguon: [{ nguon: `tax.${lk.hs}`, trich: lk.tenVi }], tomTatLyDo: `loại trừ ${coTen.map((d) => `${d.hs.slice(0, 4)}.${d.hs.slice(4, 6)}.${d.hs.slice(6, 8)}`).join(', ')} từ trả lời khách` };
  }
  return null;
}
function giuPhanNhomLuotTruoc({ lichSuLuot = [], curHs = '', productText = '', boSungList = [], xuong6 = null } = {}) {
  const ma = nz(curHs);
  const cu = boSungList.length && ma.length >= 6 ? [...lichSuLuot].reverse().find((x) => x && x.status === 'NEED_FACTS' && x.hs.length >= 6) : null;
  const prev6 = cu ? cu.hs.slice(0, 6) : '';
  const cur6 = ma.slice(0, 6);
  if (!prev6 || prev6 === cur6 || prev6.slice(0, 4) !== cur6.slice(0, 4)) return null;
  try {
    if (!checkPolarity(prev6, productText).ok || (soTayGates({ hs: prev6, productText })?.challenges?.length || 0) > 0) return null;
    if (typeof xuong6 === 'function') {
      const x6 = xuong6(prev6.slice(0, 4), productText, loadSoTay);
      if ((x6?.loai || []).some((o) => o.hs6 === prev6) || (x6?.trangThai === 'CHOT' && x6.chot && x6.chot !== prev6)) return null;
    }
    const boSungText = boSungList.join('. ');
    const tenPrev = String(T().nodeOf(prev6)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/[:：]+$/, '');
    const cumPrev = [];
    const themCum = (c) => { const t = String(c || '').trim(); if (t.length >= 4 && t.split(/\s+/).length >= 2 && !LA_LOAI_KHAC(t) && !cumPrev.includes(t)) cumPrev.push(t); };
    for (const ve of tenPrev.split(';')) {
      const mCap = /^giày,\s*dép\s+(.+)$/iu.exec(ve.trim());
      if (mCap) { themCum(`giày ${mCap[1]}`); themCum(`dép ${mCap[1]}`); continue; }
      for (const p of ve.split(/,|\bhoặc\b|\bvà các loại\b/iu)) themCum(p);
    }
    for (const tc of loadSoTay(prev6.slice(0, 4))?.tieuChi6 || []) if (tc.hs6 === prev6 && Array.isArray(tc.value)) for (const v of tc.value) if (typeof v === 'string') themCum(v);
    for (const md of boSungText.split(/[.;,\n]+/)) if (cumPrev.some((c) => khopMenhDe(md, c) === 'PHU_DINH')) return null;
    const cdBoSung = chotDong8({ hs: cur6, productText: boSungText });
    return cdBoSung?.checked && cdBoSung.ketQua === 'CHOT' ? null : { prevHs6: prev6, tuHs: ma };
  } catch { return null; }
}
const RE_NOI_LAI = /(?<!\p{L})(?:nhầm|lộn|đính chính|nói lại|sửa lại|trả lời lại|thực ra|xin lỗi|(?:toi|em|minh|bi|a) nham|dinh chinh|noi lai|sua lai|tra loi lai|thuc ra|xin loi)(?!\p{L})/iu;
const chuGon = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/^ ?(?:dạ|vâng),? /, '').replace(/ (?:ạ|nhé)(?=[ .,!]*$)/, '').replace(/[ .,!]+$/, '').trim();
/** Lựa chọn khách đã bấm: TRỌN câu trả lời đúng bằng nó. Không dò trong câu dài: câu có thể chép lại câu hỏi, kể thứ bị loại, hoặc nói lại giữa chừng. */
const chonNguyenVan = (doan, options) => (Array.isArray(options) ? options.filter((o) => chuGon(o) === chuGon(String(doan || '').slice(0, 600))) : []);
/**
 * Những dòng khách đã chọn khi trả lời câu hỏi của máy: [{ nut, dap, la, noi }], `la` là các mã 8 số còn được phép dưới `nut`, `noi` là lời kể lại.
 * Đọc từ `facts[]` (khoá "phanNhom6:<nút>", "chonDong8:<nút>", "laDong:<mã>") và từ chuỗi "| Bổ sung: …" đối chiếu câu đã hỏi ở lượt đó.
 * Câu kể tự do không phải là chọn: "muối natri của axit citric" có chữ của dòng "Axit citric" nhưng nói món khác.
 * Hai lần trả lời khác nhau, hoặc lượt sau khách nói lại, thì bỏ, vì chưa biết lần nào đúng.
 */
function luaChonCuaKhach(raw = {}, boSungList = [], lichSuLuot = []) {
  const theoCau = new Map();
  const cauO = (i) => (lichSuLuot?.[i]?.questions || []).filter((q) => Array.isArray(q?.options));
  const laChon = boSungList.map((d, i) => cauO(i).filter((q) => chonNguyenVan(d, q.options).length === 1)); // lượt nào khách bấm lựa chọn của câu nào
  // Lượt sau khách kể khác đi: xin lỗi, phủ định điều đã chọn, nêu lựa chọn khác, hoặc nhắc đúng những chữ đó theo nghĩa khác ("chưa qua nung kết").
  const noiLai = (tu, dap, options) => boSungList.some((d, i) => {
    if (i < tu || laChon[i].length) return false;
    if (RE_NOI_LAI.test(d.slice(0, 2000).normalize('NFC'))) return true;
    if (!options) return false;
    const chu = ` ${khongDau(d.slice(0, 2000)).replace(/[^a-z0-9]+/g, ' ')} `; const cum = khopMenhDe(d, dap);
    const loi = khongDau(dap).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !/^(?:da|chua|khong|co|cua|va|hoac|loai|khac)$/.test(w));
    return cum === 'PHU_DINH' || options.some((o) => !dap.toLowerCase().includes(o.toLowerCase()) && khopMenhDe(d, o) === 'KHANG_DINH')
      || (!cum && loi.length > 0 && loi.every((w) => chu.includes(` ${w} `)));
  });
  const ghi = (khoa, nut, dap, duoc, bo, noi = `Khách đã chọn "${dap}" khi được hỏi`) => { if (duoc.length) theoCau.set(khoa, bo || (theoCau.has(khoa) && theoCau.get(khoa)?.dap !== dap) ? null : { nut, dap, la: duoc, noi }); };
  const daHoi = (khoa) => (lichSuLuot || []).flatMap((l) => l?.questions || []).findLast((q) => q?.factKey === khoa && Array.isArray(q.options))?.options || null;
  for (const f of Array.isArray(raw.facts) ? raw.facts.slice(0, 30) : []) {
    const [khoa, loai, so] = /^(phanNhom6|chonDong8|laDong):(\d{4,8})$/.exec(String(f?.key || f?.factKey || '')) || [];
    const dap = String(f?.valueVi ?? '').trim();
    if (loai && loai !== 'laDong') ghi(so, so, dap, maCuaLuaChon(so, dap, daHoi(khoa)), noiLai(0, dap, daHoi(khoa) || []));
    else if (loai && so.length === 8 && /^không$/iu.test(dap)) { const pn6 = so.slice(0, 6); ghi(`la${so}`, pn6, 'Không', maDuoi(pn6).filter((m) => m !== so), noiLai(0, 'Không', null), `Khách trả lời hàng không phải "${nhanCua(`bieu:${so}`)}"`); }
  }
  // Một câu trả lời khớp lựa chọn của hai câu hỏi cùng lượt ("Loại khác…") thì không biết là trả lời câu nào.
  laChon.forEach((cau, i) => {
    const [, nut] = (cau.length === 1 && /^(?:phanNhom6|chonDong8):(\d{4,7})$/.exec(String(cau[0].factKey || ''))) || [];
    if (!nut) return;
    const [dap] = chonNguyenVan(boSungList[i], cau[0].options);
    ghi(nut, nut, dap, maCuaLuaChon(nut, dap, cau[0].options), noiLai(i + 1, dap, cau[0].options));
  });
  return [...theoCau.values()].filter(Boolean);
}

const maDuoi = (nut) => maLa(`bieu:${nut}`).filter((m) => m !== nut);
/** Tên các dòng từ dưới `nut` tới từng mã trong `ds`, để so hai nhánh có cùng cách chia hay không. */
const duongCua = (nut, ds) => ds.map((m) => [(duongDuoi(nut, m) || [m]).join(' › '), m]);

/**
 * Mã `hs` nằm ngoài dòng khách đã chọn: { loi, sang, reasonVi } như `dongNguocLoiKhach`. `sang`: mã duy nhất còn lại; hoặc mã cùng tên ở nhánh khách
 * chọn khi hai nhánh chia dòng giống hệt nhau; hoặc phân nhóm 6 số khi khách mới chọn tới đó (câu chọn dòng sẽ hỏi tiếp); không thì null.
 */
function traiLuaChon(hs, luaChon = []) {
  const ma = String(hs || '').replace(/\D/g, '');
  const trai = ma.length >= 6 ? luaChon.find((c) => ma.startsWith(c.nut) && !c.la.some((m) => m.startsWith(ma))) : null;
  if (!trai) return null;
  const con = trai.la.filter((m) => luaChon.every((c) => !m.startsWith(c.nut) || c.la.includes(m)));
  const pn6 = [...new Set(con.map((m) => m.slice(0, 6)))];
  let sang = con.length === 1 ? con[0] : null;
  if (!sang && pn6.length === 1 && pn6[0] !== ma.slice(0, 6) && ma.length === 8) {
    const [cu, moi] = [duongCua(`bieu:${ma.slice(0, 6)}`, maDuoi(ma.slice(0, 6))), duongCua(`bieu:${pn6[0]}`, con)];
    const ten = (ds) => ds.map(([t]) => t).sort().join('|');
    if (cu.length && ten(cu) === ten(moi)) sang = moi.find(([t]) => t === cu.find(([, m]) => m === ma)?.[0])?.[1] || null;
  }
  if (!sang && pn6.length === 1) [sang] = pn6;
  return { loi: veCua(trai.dap)[0]?.loi || [], sang, reasonVi: `${trai.noi}, nên hàng không thuộc mã ${ma}.${sang ? ` Theo câu trả lời đó: ${sang}.` : ''}` };
}

module.exports = {
  tachChuoiBoSung, taoKhoaLuot, tomTatPhanHoiLuot, ghiNhoLuotHoi, layNhoLuotHoi, _xoaBoNhoChoTest,
  docTraLoiBoSung, dongConLaiCuaPn6, chotDong8TuTraLoi, giuPhanNhomLuotTruoc, khopMenhDe, luaChonCuaKhach, traiLuaChon,
};
