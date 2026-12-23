// lib/tri-thuc/ghim-toa-do.js — Móng v2, lõi 1: GHIM TOẠ ĐỘ (ADR-0013). Học từ oz-cortex/grounding, viết lại cho kho luật HS.
// - Chữ câu không chép lại: đọc nguyenVan.slice(tu, den) theo bảng toạ độ M-31 (data/luat-goc/cau/*.jsonl).
// - ghim(id, trich): câu trích phải nằm NGUYÊN VĂN trong nút/câu được dẫn (chỉ nới khoảng trắng); trả toạ độ tuyệt đối.
// - id "en:<mã>": tên tiếng Anh chính thức của biểu song ngữ (lớp LUAT_EN), đọc từ data/bieu-thue/2026.04.05/ten-nut.json
//   (ten[mã].tenEn, ưu tiên) rồi data/versions/tax-2026-11-21-pvtm.json ([mã8].en). Mã 6 số không có tên riêng thì nhận
//   tên tiếng Anh của các dòng 8 số con CHỈ KHI mọi dòng con cùng một tên (tên ở bậc HS6). Cùng thứ tự với ~/tu-dien/di.py en().
//   Cờ HS_TEN_EN_DONG8 (mặc định tắt): dòng 8 số lấy tên tiếng Anh riêng từ data/bieu-thue/2026.04.05/bieu-chinh.jsonl.gz.
// - cheThongTin(): che SĐT, email, MST, IP nội bộ trước khi ghi vết lượt khách.
// Tất định, không LLM, không mạng, không ghi data/.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const GOC = path.join(__dirname, '..', '..', 'data', 'luat-goc');
const TEP_TEN_NUT = path.join(__dirname, '..', '..', 'data', 'bieu-thue', '2026.04.05', 'ten-nut.json');
const TEP_TAX = path.join(__dirname, '..', '..', 'data', 'versions', 'tax-2026-11-21-pvtm.json');
let KHO = null; // { thuMuc, van: Map(nutId -> nguyenVan), cau: Map(cauId -> {nut, tu, den}), cauTheoNut: Map(nutId -> [cauId]), cha: Map(nutId -> chaId) }
const TEP_BIEU_CHINH = path.join(__dirname, '..', '..', 'data', 'bieu-thue', '2026.04.05', 'bieu-chinh.jsonl.gz');
let EN = null; // Map(mã -> { chu, nguon: 'ten-nut' | 'tax' | 'tax-hs6' | 'bieu-chinh' })
let EN_CO = null; // giá trị cờ HS_TEN_EN_DONG8 lúc nạp EN (đổi cờ thì nạp lại)
/** Cờ HS_TEN_EN_DONG8 (mặc định tắt, data/luat/bang-co.json): tên tiếng Anh dòng 8 số lấy từ cột tiếng Anh chính thức của biểu. */
const coTenEnDong8 = () => /^(1|on|true|yes)$/i.test(String(process.env.HS_TEN_EN_DONG8 ?? '').trim());
/**
 * Tên tiếng Anh nguyên văn của từng dòng 8 số trong sheet chính biểu thuế (cột "Mô tả tiếng Anh", TT 31/2022 song ngữ).
 * Bỏ gạch đầu dòng và dấu hai chấm cuối; giữ nguyên chữ. Thiếu tệp → Map rỗng.
 */
function tenEnBieuChinh() {
  const ra = new Map();
  try {
    const zlib = require('node:zlib');
    const dong = zlib.gunzipSync(fs.readFileSync(TEP_BIEU_CHINH)).toString('utf8').split('\n');
    let sheet = null;
    for (const d of dong) {
      if (!d) continue;
      let o; try { o = JSON.parse(d); } catch { continue; }
      if (sheet == null && o.sheet) sheet = o.sheet; // sheet chính là sheet đầu tệp
      if (o.sheet !== sheet || o.soChuSo !== 8 || !/^\d{8}$/.test(String(o.maChuan || ''))) continue;
      const chu = String(o.moTaEn || '').normalize('NFC').replace(/^[\s\-–—]+/u, '').replace(/\s*[:：]\s*$/u, '').replace(/\s+/g, ' ').trim();
      if (chu && !ra.has(o.maChuan)) ra.set(o.maChuan, chu);
    }
  } catch { /* chưa có biểu đã trích → không có tên */ }
  return ra;
}

function docJsonl(tep, moi) {
  if (!fs.existsSync(tep)) return;
  for (const dong of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!dong) continue;
    try { moi(JSON.parse(dong)); } catch { /* bỏ dòng hỏng */ }
  }
}

function nap(thuMuc = GOC) {
  if (KHO && KHO.thuMuc === thuMuc) return KHO;
  const van = new Map(); const cau = new Map(); const cauTheoNut = new Map(); const cha = new Map();
  for (const tep of fs.readdirSync(thuMuc)) {
    if (!tep.endsWith('.jsonl')) continue;
    docJsonl(path.join(thuMuc, tep), (o) => {
      if (o.id && typeof o.nguyenVan === 'string') van.set(o.id, o.nguyenVan.normalize('NFC'));
      if (o.id && typeof o.cha === 'string' && o.cha) cha.set(o.id, o.cha);
    });
  }
  const thuMucCau = path.join(thuMuc, 'cau');
  for (const tep of fs.existsSync(thuMucCau) ? fs.readdirSync(thuMucCau) : []) {
    if (!tep.endsWith('.jsonl')) continue;
    docJsonl(path.join(thuMucCau, tep), (o) => {
      const i = String(o.id || '').lastIndexOf('#'); if (i < 0) return;
      const nut = o.id.slice(0, i);
      cau.set(o.id, { nut, tu: o.tu, den: o.den });
      if (!cauTheoNut.has(nut)) cauTheoNut.set(nut, []);
      cauTheoNut.get(nut).push(o.id);
    });
  }
  KHO = { thuMuc, van, cau, cauTheoNut, cha };
  return KHO;
}

/** Tên tiếng Anh chính thức của biểu song ngữ (nạp lười, chỉ khi có id "en:"). */
function napEn() {
  const bat = coTenEnDong8();
  if (EN && EN_CO === bat) return EN;
  EN = new Map(); EN_CO = bat;
  const docJson = (t) => { try { return JSON.parse(fs.readFileSync(t, 'utf8')); } catch { return null; } };
  const tax = docJson(TEP_TAX); const tn = docJson(TEP_TEN_NUT);
  const hs6 = new Map();
  for (const [ma, o] of Object.entries(tax || {})) {
    if (!o || typeof o.en !== 'string' || !o.en.trim()) continue;
    const chu = o.en.normalize('NFC');
    EN.set(ma, { chu, nguon: 'tax' });
    const k = ma.slice(0, 6);
    if (!hs6.has(k)) hs6.set(k, new Set());
    hs6.get(k).add(chu);
  }
  for (const [k, s] of hs6) if (s.size === 1 && !EN.has(k)) EN.set(k, { chu: [...s][0], nguon: 'tax-hs6' });
  for (const [ma, o] of Object.entries(tn?.ten || {})) if (o && typeof o.tenEn === 'string' && o.tenEn.trim()) EN.set(ma, { chu: o.tenEn.normalize('NFC'), nguon: 'ten-nut' });
  // Cờ bật: dòng 8 số dùng tên tiếng Anh riêng của chính dòng đó (thay tên HS6 lặp lại ở mọi dòng anh em).
  // Tên bậc 6 số (tax-hs6) đã tính ở trên từ tên cũ nên không đổi.
  if (bat) for (const [ma, chu] of tenEnBieuChinh()) EN.set(ma, { chu, nguon: 'bieu-chinh' });
  return EN;
}
const laEn = (id) => typeof id === 'string' && id.startsWith('en:');

/** Chữ của một nút luật (id không có #), một câu (id có #) hoặc tên tiếng Anh của biểu ("en:<mã>"). null nếu không có. */
/**
 * Nguồn chữ ngoài (#3122, ADR-0022): khi cắm, `chu(id)` không truyền `thuMuc` lấy chữ từ nguồn này (vd gói Đạo 4 Cloudflare) thay
 * cho kho luật nạp toàn bộ. Mặc định KHÔNG cắm: như cũ. Đường khách không cắm. Hàm nguồn đồng bộ: (id) => chuỗi hoặc null.
 */
let NGUON_CHU = null;
function datNguonChu(fn) {
  NGUON_CHU = typeof fn === 'function' ? fn : null;
}
/** Đang cắm nguồn chữ ngoài hay không (não không đĩa): khi đó kho chữ nạp từ đĩa không phải là nơi chữ được lấy. */
function coNguonChu() { return NGUON_CHU !== null; }

function chu(id, thuMuc) {
  if (NGUON_CHU && !thuMuc) return NGUON_CHU(id) ?? null;
  if (laEn(id)) return napEn().get(id.slice(3))?.chu ?? null;
  const k = nap(thuMuc);
  if (k.cau.has(id)) { const c = k.cau.get(id); const v = k.van.get(c.nut); return v == null ? null : v.slice(c.tu, c.den); }
  return k.van.has(id) ? k.van.get(id) : null;
}

/** Id nút cha trực tiếp của một nút (theo trường cha trong kho luật gốc; bỏ hậu tố #câu nếu truyền id câu). null nếu không có. */
function chaCua(id, thuMuc) {
  return nap(thuMuc).cha.get(String(id || '').split('#')[0]) ?? null;
}

const thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Ghim một câu trích vào nút/câu được dẫn.
 * Trả { ok, id, nut, tu, den, cau: [id câu chạm tới], lyDo }. tu/den là toạ độ tuyệt đối trong nguyenVan của nút.
 * Chỉ nới khoảng trắng và dấu kết câu ở đuôi trích; không nới hoa/thường, không bỏ dấu (luật phải nguyên văn).
 * Với id "en:<mã>": ghim vào tên tiếng Anh của biểu, trả thêm lop 'LUAT_EN' và nguonEn; cau là [].
 */
function ghim(id, trich, { thuMuc } = {}) {
  const q = String(trich ?? '').normalize('NFC').trim().replace(/[\s.…;:,]+$/u, '');
  if (!q) return { ok: false, id, lyDo: 'TRICH_RONG' };
  let nut = id; let goc = 0; let vung = null; let en = null; let k = null;
  if (laEn(id)) { en = napEn().get(id.slice(3)) || null; vung = en ? en.chu : null; }
  else {
    k = nap(thuMuc);
    if (k.cau.has(id)) { const c = k.cau.get(id); nut = c.nut; goc = c.tu; vung = (k.van.get(nut) || '').slice(c.tu, c.den); }
    else vung = k.van.get(id) ?? null;
  }
  if (vung == null) return { ok: false, id, lyDo: 'KHONG_CO_NUT' };
  let tu = vung.indexOf(q); let dai = q.length;
  if (tu < 0) {
    const phan = q.split(/\s+/).filter(Boolean);
    const m = new RegExp(phan.map(thoat).join('\\s+'), 'u').exec(vung);
    if (m) { tu = m.index; dai = m[0].length; }
  }
  if (tu < 0) return { ok: false, id, nut, lyDo: 'KHONG_NGUYEN_VAN' };
  const a = goc + tu; const b = a + dai;
  if (en) return { ok: true, id, nut, tu: a, den: b, cau: [], nguyenVan: vung.slice(tu, tu + dai), lop: 'LUAT_EN', nguonEn: en.nguon };
  const cau = (k.cauTheoNut.get(nut) || []).filter((cid) => { const c = k.cau.get(cid); return c.tu < b && c.den > a; });
  return { ok: true, id, nut, tu: a, den: b, cau, nguyenVan: k.van.get(nut).slice(a, b) };
}

/** Che thông tin riêng trước khi ghi vết (học từ oz-cortex redactSensitive, thêm dải 172.16–31 và 10.x). */
function cheThongTin(s) {
  return String(s ?? '')
    .replace(/\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}(?::\d+)?\b/g, '[IP_NOI_BO]')
    .replace(/(?:\+84|\b0)(?:[35789][\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3}|2\d[\s.-]?\d{3,4}[\s.-]?\d{4})\b/g, '[DA_CHE_SDT]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[DA_CHE_EMAIL]')
    .replace(/(?:(?:\bmst\b|mã\s*số\s*thuế)\s*[:=-]?\s*\d{10}(?:-\d{3})?|\b\d{10}-\d{3}\b)/giu, '[DA_CHE_MST]');
}

function datLai() { KHO = null; EN = null; EN_CO = null; }

module.exports = { datNguonChu, coNguonChu, nap, napEn, chu, chaCua, ghim, cheThongTin, datLai };
