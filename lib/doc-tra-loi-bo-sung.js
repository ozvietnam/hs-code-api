// lib/doc-tra-loi-bo-sung.js — Đọc tất định câu trả lời khách nối sau `| Bổ sung: ...` và giữ ổn định phân nhóm.
// VÌ SAO (#3080): Khi Cổng / zalo-bot chỉ nối chuỗi bổ sung (không gửi facts[]), động cơ chạy lại từ đầu dễ:
// (a) hỏi lại câu đã trả lời/bác bỏ; (b) bỏ qua trả lời ngắn "Không. Nam" cho câu nhị phân duy nhất vừa hỏi;
// (c) nhảy sang phân nhóm anh em (6404.11 -> 6404.19) dù khách không mâu thuẫn với 6404.11.
// TẤT ĐỊNH: 0 lượt gọi LLM, không dựng câu hỏi, không phụ thuộc trạng thái bắt buộc (fallback đọc từ chuỗi).
const { loadSoTay, dong8HieuLuc, danhGiaDong, chotDong8, soTayGates } = require('./so-tay-gates');
const { NHAN_CON_LAI, maCuaLuaChon, goiTenDongKhac } = require('./so-tay-cau-hoi');
const { dongNguocLoiKhach, veCua } = require('./dong-nguoc-loi-khach');
const { checkPolarity } = require('./subheading-check');
const DK = require('./dieu-kien-so');
const T = () => require('./hs-tree.js');

const MAX_TEN_HANG = 4000;
const MAX_CACHE = 256;
const MAX_CAU_DA_HOI = 24;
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
  const daHoi = cauChonDaHoiCuaTen([layNhoLuotHoi(khoa), tom]).slice(-MAX_CAU_DA_HOI); // khách gửi facts[] thì tên hàng giữ nguyên: câu lượt trước không được mất
  if (_luotCache.has(khoa)) _luotCache.delete(khoa);
  _luotCache.set(khoa, { luc: Date.now(), ...tom, daHoi });
  while (_luotCache.size > MAX_CACHE) { const k = _luotCache.keys().next().value; if (k === undefined) break; _luotCache.delete(k); }
}
function layNhoLuotHoi(khoa) {
  const v = khoa ? _luotCache.get(khoa) : null;
  if (!v) return null;
  if (Date.now() - v.luc > TTL_MS) { _luotCache.delete(khoa); return null; }
  return v;
}
/** Các câu chọn dòng đã hỏi trong những lượt này: [{ factKey, options }]. Hỏi lại cùng câu thì lấy lần sau. */
function cauChonDaHoiCuaTen(cacLuot = []) {
  const theoKhoa = new Map();
  for (const q of cacLuot.flatMap((l) => l?.daHoi || l?.questions || [])) if (/^(?:phanNhom6|chonDong8):/.test(q?.factKey || '')) { theoKhoa.delete(q.factKey); theoKhoa.set(q.factKey, { factKey: q.factKey, options: q.options }); }
  return [...theoKhoa.values()];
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
  const luot = lichSuLuot[boSungList.length - 1]; // lượt mà lời đáp cuối trả lời
  const prev6 = ma.length >= 6 && luot?.status === 'NEED_FACTS' && luot.hs.length >= 6 ? luot.hs.slice(0, 6) : '';
  const cur6 = ma.slice(0, 6);
  if (!prev6 || prev6 === cur6 || prev6.slice(0, 4) !== cur6.slice(0, 4)) return null;
  try {
    // Mã của lượt còn đang hỏi chỉ là phương án đang xét. Chỉ giữ khi lời đáp cuối là trả lời câu về một dòng của chính phân nhóm đó (#3080: "Không. Nam").
    // Khách kể điều khác thì theo AI (#2957: "thép không đúc", AI ra 7307.99, đừng kéo về 7307.19).
    // Lời đáp cũng là một lựa chọn của câu chọn phân nhóm hỏi cùng lượt ("Loại khác …") thì không chắc là trả lời câu về dòng: theo AI.
    const dap = boSungList.at(-1);
    if (cauDaChon(dap, luot).some((q) => q.khoa.startsWith('phanNhom6:')) || !docTraLoiBoSung({ tenHang: ` | Bổ sung: ${dap}`, top6: prev6, lichSuLuot: [luot] }).traLoiDong.size) return null;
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
const chuGon = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/^ ?(?:dạ|vâng),? /, '').replace(/ (?:ạ|nhé)(?=[ .,!]*$)/, '').replace(/[ .,!]+$/, '').trim();
/** Các câu ở một lượt hỏi mà TRỌN lời đáp bằng đúng một lựa chọn. Không dò trong câu dài: câu có thể chép lại câu hỏi, kể thứ bị loại, hay nói lại giữa chừng. */
const cauDaChon = (dap, luot) => (String(dap).length > 600 ? [] : luot?.questions || []).flatMap((q) => {
  const chon = (Array.isArray(q?.options) ? q.options : []).filter((o) => chuGon(o) === chuGon(dap));
  return chon.length === 1 ? [{ khoa: String(q.factKey || ''), dap: chon[0], options: q.options }] : [];
});
/**
 * Những dòng khách đã chọn khi trả lời câu hỏi của máy: [{ nut, dap, la, noi, cu }], `la` là các mã 8 số còn được phép dưới `nut`, `noi` là lời kể lại.
 * Đọc từ `facts[]` (khoá "phanNhom6:<nút>", "chonDong8:<nút>") và từ lời đáp "| Bổ sung: …" bằng đúng một lựa chọn đã hỏi ở lượt đó.
 * Lựa chọn chỉ có hiệu lực cho đúng tên hàng đã được hỏi. Lời đáp nối vào tên hàng nên luôn đi cùng tên; `facts[]` thì có thể là của tên cũ, nên câu đó phải có trong
 * `cauChonDaHoi` (các câu máy nhớ đã hỏi cho tên hiện giờ). Không có thì `cu`: không đổi mã, chỉ báo người.
 * Câu "Hàng có phải là … không?" (khoá "laDong:<mã>", "la_<nút>") chỉ nêu tên dòng, không nêu dòng cha: "Có" không nói được là nhánh nào nên không dùng;
 * "Không" chỉ để báo người khi mã cuối đúng là dòng đó (`la` rỗng), đứng sau các lựa chọn và không bao giờ đổi mã.
 * Lựa chọn chỉ đứng khi mọi lời đáp sau nó cũng là lựa chọn: khách kể tự do thì có thể là nói lại, máy không đoán. Khách chọn lại cùng câu ở lượt sau thì lấy lượt sau.
 * `facts[]` không ghi gửi ở lượt nào, nên có một lời kể tự do là thôi dùng, và trái với lời đáp thì bỏ cả hai.
 */
function luaChonCuaKhach(raw = {}, boSungList = [], lichSuLuot = [], cauChonDaHoi = []) {
  const cacLuot = boSungList.map((d, i) => cauDaChon(d, lichSuLuot?.[i]));
  const tu = cacLuot.findLastIndex((ds) => !ds.length) + 1;
  const theoCau = new Map();
  const ghi = (nut, dap, la, { noi = `Khách đã chọn "${dap}" khi được hỏi`, cu = false } = {}) => { // `la` null: chưa rõ, hoặc không dùng được
    const co = theoCau.get(nut);
    if (!la && cu) return;
    theoCau.set(nut, co === null || (co?.la && co.cu === cu && `${co.la}` !== `${la}`) ? null : { nut, dap, la, noi, cu });
  };
  for (const f of tu || !Array.isArray(raw.facts) ? [] : raw.facts) {
    const khoa = String(f?.key || f?.factKey || '');
    const [, loai, so] = /^(phanNhom6:|chonDong8:|laDong:|la_)(\d{4,8})$/.exec(khoa) || [];
    const dap = String(f?.valueVi ?? '').trim();
    if (loai?.startsWith('la')) ghi(so, dap, /^không$/iu.test(dap) ? [] : null, { noi: `Khách đáp "Không" khi được hỏi hàng có phải "${String(T().nodeOf(so)?.tenVi || so).replace(/^[-\s–]+|[:\s]+$/gu, '')}" không` });
    else if (loai) { const q = cauChonDaHoi.find((x) => x?.factKey === khoa); const la = maCuaLuaChon(so, dap, q?.options); ghi(so, dap, la.length ? la : null, { cu: !q }); }
  }
  const chuKhach = new Map();
  for (const ds of cacLuot.slice(tu)) for (const q of ds) {
    const [, nut] = /^(?:phanNhom6|chonDong8):(\d{4,6})$/.exec(q.khoa) || [];
    if (nut) chuKhach.set(nut, [q.dap, ds.length > 1 ? [] : maCuaLuaChon(nut, q.dap, q.options)]); // khớp hai câu cùng lượt ("Loại khác…"): không biết trả lời câu nào
  }
  for (const [nut, [dap, la]] of chuKhach) ghi(nut, dap, la.length ? la : null);
  const bac = (c) => (c.la.length ? Number(c.cu) : 2);
  return [...theoCau.values()].filter((c) => c?.la).sort((x, y) => bac(x) - bac(y));
}

/**
 * Mã `hs` nằm ngoài dòng khách đã chọn: { loi, sang, doiUng, reasonVi } như `dongNguocLoiKhach`. `sang` là chỗ chắc chắn: mã duy nhất còn lại, hoặc phân nhóm 6 số
 * duy nhất còn lại (câu chọn dòng sẽ hỏi tiếp). `doiUng` là dòng đối ứng ("Đã được bồi" ↔ "Chưa được bồi"), được xét trước khi lùi về 6 số. Lời tả hàng hiện giờ
 * (`loiNay`) nói ngược hoặc gọi tên lựa chọn khác, hay lựa chọn không phải cho tên hàng này (`cu`): cả hai đều null, chỉ báo người.
 */
function traiLuaChon(hs, luaChon = [], loiNay = '') {
  const ma = nz(hs);
  const duoi = (nut) => (nut.length === 7 ? T().ancestorsOf(ma).some((x) => x.id === nut) : ma.startsWith(nut)); // 98491210 không nằm dưới nút 9849121
  const trai = ma.length >= 6 ? luaChon.find((c) => duoi(c.nut) && !c.la.some((m) => m.startsWith(ma))) : null;
  if (!trai) return null;
  const con = trai.la.filter((m) => luaChon.every((c) => c.cu || !c.la.length || !m.startsWith(c.nut) || c.la.includes(m)));
  const pn6 = [...new Set(con.map((m) => m.slice(0, 6)))];
  const nayKhac = trai.cu || con.every((m) => dongNguocLoiKhach(m, loiNay)) || goiTenDongKhac(trai.nut, trai.dap, loiNay);
  const sang = nayKhac ? null : con.length === 1 ? con[0] : pn6.length === 1 && pn6[0] !== trai.nut ? pn6[0] : null;
  const doiUng = nayKhac ? null : dongNguocLoiKhach(ma, trai.dap)?.sang || null;
  return { loi: veCua(trai.dap)[0]?.loi || [], sang, doiUng, reasonVi: trai.cu ? `Hồ sơ còn câu trả lời "${trai.dap}", nhưng máy không nhớ đã hỏi câu đó cho đúng tên hàng này. Mã ${ma} không theo câu trả lời đó, cần người xem.` : `${trai.noi}, nên hàng không thuộc mã ${ma}.` };
}

module.exports = {
  tachChuoiBoSung, taoKhoaLuot, tomTatPhanHoiLuot, ghiNhoLuotHoi, layNhoLuotHoi, cauChonDaHoiCuaTen, _xoaBoNhoChoTest,
  docTraLoiBoSung, dongConLaiCuaPn6, chotDong8TuTraLoi, giuPhanNhomLuotTruoc, khopMenhDe, luaChonCuaKhach, traiLuaChon,
};
