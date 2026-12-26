/**
 * lib/khoang-so.js — con số trong chữ và khoảng số: một bộ đọc, một bộ so, dùng chung.
 *
 * Tách nguyên văn từ lib/tu-vung.js (đọc số, từ so sánh quanh số) và lib/dieu-kien-so.js (so hai khoảng) để nơi chỉ cần so số
 * (lib/query-parse.js, lib/decision-tables.js) không kéo theo các module đọc sổ tay. Ở đây chỉ mở tệp từ vựng, không mở sổ nào.
 */
const fs = require('fs');
const { dataReadPath } = require('./data-paths');

const TEP_TU_VUNG = 'tu-vung/tu-vung@2.json';
const tepCua = (ten) => (ten ? `tu-vung/${ten}.json` : TEP_TU_VUNG);
const _tvTheoTen = new Map();
/**
 * Nạp từ vựng. Không tham số ⇒ bản runtime (tu-vung@2). `ten` ('tu-vung@1', 'tu-vung@2') ⇒ đúng tệp đó — chỉ dùng để kiểm
 * (lược đồ, siêu tập, độ phủ bench lát 1); máy đọc docGiaTri/vietCum luôn dùng bản runtime.
 */
function taiTuVung(ten) {
  const tep = tepCua(ten);
  if (!/^tu-vung\/tu-vung@\d+\.json$/.test(tep)) throw new Error(`tu-vung: phiên bản không hợp lệ "${ten}"`);
  if (!_tvTheoTen.has(tep)) _tvTheoTen.set(tep, JSON.parse(fs.readFileSync(dataReadPath(tep), 'utf8')));
  return _tvTheoTen.get(tep);
}

const CJK = /[㐀-鿿]/u;
const CHU = '[\\p{L}\\p{M}]';
/** Mẫu Vi/En bọc ranh giới chữ Unicode (`\b` của JS chỉ biết ASCII — xem #434 ở so-tay-gates); mẫu Zh không bọc. */
const boc = (src) => (CJK.test(src) ? `(?:${src})` : `(?<!${CHU})(?:${src})(?!${CHU})`);
const daiTruoc = (ds) => [...ds].sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * "1.000" (nghìn kiểu Việt) = 1000; "0,3" = 0.3; "12.9" = 12.9; "1,000,000" = 1e6.
 * "1,500" (một nhóm ba số sau dấu phẩy, đầu khác 0) MƠ HỒ: 1,5 kiểu Việt hay 1500 kiểu Anh ⇒ NaN (người gọi trả CHUA_BIET).
 */
function parseSo(s) {
  const t = String(s).trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  if (/^\d{1,3}(,\d{3}){2,}$/.test(t)) return Number(t.replace(/,/g, ''));
  if (/^[1-9]\d{0,2},\d{3}$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}
const SO = '(\\d+(?:[.,]\\d+)*)';

/**
 * Số này có phải một đại lượng đứng riêng không (nhìn chữ ngay trước nó):
 *  - dính sau chữ Latin ("M8", "AB12", "GA22") ⇒ không — trừ tiền tố "AC"/"DC" ("DC12V") và ký hiệu đường kính "Ø20";
 *  - nối gạch / gạch dưới vào một mã ("MDY-11-20W", "KB-2200W") ⇒ không;
 *  - đứng sau "<số>/" (phân số "1/2 inch", cặp "50/60Hz") ⇒ không (đọc mỗi vế sau là sai).
 * Chữ Hán liền trước thì được ("电压220V").
 */
function soDungRieng(text, s) {
  const truoc = text.slice(Math.max(0, s - 12), s);
  if (/(?<![\p{L}\p{N}])(?:AC|DC)[\s-]?$/iu.test(truoc)) return true;
  if (/[ØøΦφ⌀]\s?$/u.test(truoc)) return true;
  if (/[A-Za-zÀ-ỹĐđ]$/u.test(truoc)) return false;
  if (/[\p{L}\p{N}][-_]$/u.test(truoc)) return false;
  if (/\d\s*\/\s*$/u.test(truoc)) return false;
  return true;
}

const boDau = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const _reSoSanhCache = new WeakMap();
/** Mẫu từ so sánh của từ điển `tv`, dựng một lần cho mỗi kiểu đọc (gốc / mở rộng / bản bỏ dấu). */
function reSoSanh(tv, moRong, khongDau) {
  if (!_reSoSanhCache.has(tv)) _reSoSanhCache.set(tv, {});
  const kho = _reSoSanhCache.get(tv);
  const kieu = `${moRong ? 1 : 0}${khongDau ? 1 : 0}`;
  if (kho[kieu]) return kho[kieu];
  const ss = moRong ? { truoc: tv.soSanh?.truoc, sau: { ...(tv.soSanh?.sau || {}), ...Object.fromEntries(Object.entries(tv.soSanhSauMoRong || {}).map(([op, ds]) => [op, [...ds, ...(tv.soSanh?.sau?.[op] || [])]])) } } : (tv.soSanh || {});
  const chu = (ds) => (khongDau ? daiTruoc(ds).map(boDau) : daiTruoc(ds));
  kho[kieu] = {
    truoc: Object.entries(ss.truoc || {}).map(([op, ds]) => [op, new RegExp(`(?:${chu(ds).map(boc).join('|')})\\s*[:：]?\\s*$`, 'iu')]),
    sau: Object.entries(ss.sau || {}).map(([op, ds]) => [op, new RegExp(`^\\s*(?:${chu(ds).map(esc).join('|')})`, 'u')]),
  };
  return kho[kieu];
}
/** Từ so sánh ngay trước số ("không quá", "trên", "max", "≤", "不超过") hoặc ngay sau đơn vị ("以下", "以上") ⇒ { op, s, e }. */
function soSanhQuanh(text, s, e, moRong = false, khongDau = false) {
  const mau = reSoSanh(taiTuVung(), moRong, khongDau);
  const truoc = text.slice(Math.max(0, s - 30), s);
  let best = null;
  for (const [op, re] of mau.truoc) {
    const m = truoc.match(re);
    if (m && (!best || m[0].length > best.len)) best = { op, len: m[0].length };
  }
  const sau = text.slice(e, e + (moRong ? 12 : 4)); // mở rộng: "trở lên", "và cao hơn", "or more"; @1 giữ 4 (chữ Hán 2–3 ký tự)
  for (const [op, re] of mau.sau) {
    const m = sau.match(re);
    if (m) return { op, s: best ? s - best.len : s, e: e + m[0].length };
  }
  return best ? { op: best.op, s: s - best.len, e } : null;
}

const RE_DAU_DUOI_KHOANG = new RegExp(`${SO}\\s*(\\p{L}{0,4})\\s*,?\\s*(?:-|–|~|đến|tới|den|toi|to|nhưng|nhung)\\s*$`, 'iu');
/**
 * Con số `value` ở [s, e) (kèm đơn vị) là số đo đứng một mình hay là GIỚI HẠN: "dưới 16A", "16A trở lên", "10-16A", "từ 10A đến dưới 16A".
 * Trả [{ op, value }] — một hoặc hai đầu, cùng dạng điều kiện số của sổ tay (chấm bằng khoangOp, conCua, roiNhau bên dưới) — hoặc null.
 * `khongDau`: cả câu gõ không dấu thì so với từ điển bỏ dấu. Hai chỗ cố ý KHÔNG nhận: "từ 16A" không có đầu trên
 * ("khởi động từ 16A", "rơ le điện từ 16A" là tên hàng), và "den 16A" không dấu ("cong tac den 16A" là công tắc đèn).
 */
function gioiHanQuanh(text, s, e, value, khongDau = false) {
  let ss = soSanhQuanh(text, s, e, true, khongDau);
  if (ss && ss.s < s && /[<>]$/.test(ss.op)) { // chữ đứng ngay trước "trên", "dưới" đổi nghĩa của nó
    const truoc = text.slice(Math.max(0, ss.s - 12), ss.s);
    if (ss.op === '<' && /(?<!\p{L})tr[êe]n\s+$/iu.test(truoc)) return null; // "trên dưới 16A" là khoảng 16 A
    if (/(?<!ch[âa]n\s)(?<!\p{L})kh[ôo]ng\s+$/iu.test(truoc)) ss = { ...ss, op: ss.op === '<' ? '>=' : '<=' }; // "không trên 10A" là tới 10 A
  }
  const dau = ss ? Math.min(ss.s, s) : s;
  const lui = Math.max(0, dau - 28);
  const m = RE_DAU_DUOI_KHOANG.exec(text.slice(lui, dau));
  const donVi = text.slice(s, e).replace(/[\d.,\s]/g, '').toLowerCase();
  if (m && (!ss || ss.op === '<' || ss.op === '<=') && (!m[2] || m[2].toLowerCase() === donVi) && soDungRieng(text, lui + m.index)) {
    const duoi = parseSo(m[1]);
    if (duoi < value) {
      const s0 = lui + m.index;
      const opDuoi = soSanhQuanh(text, s0, s0 + m[1].length, false, khongDau)?.op === '>' ? '>' : '>=';
      return [{ op: opDuoi, value: duoi }, { op: ss?.op === '<' ? '<' : '<=', value }];
    }
  }
  if (ss) return [{ op: ss.op, value }];
  return /(?<!\p{L})(?:đến|tới)\s*[:：]?\s*$/iu.test(text.slice(lui, dau)) ? [{ op: '<=', value }] : null;
}

// ── So hai khoảng ──────────────────────────────────────────────────────────────────────────────────────────────
// Khoảng số: { lo, loIn, hi, hiIn } (±Infinity cho đầu mở).
function khoangOp(op, v) {
  if (op === '<=') return { lo: -Infinity, loIn: false, hi: v, hiIn: true };
  if (op === '<') return { lo: -Infinity, loIn: false, hi: v, hiIn: false };
  if (op === '>=') return { lo: v, loIn: true, hi: Infinity, hiIn: false };
  if (op === '>') return { lo: v, loIn: false, hi: Infinity, hiIn: false };
  return { lo: v, loIn: true, hi: v, hiIn: true };
}
function conCua(f, c) { // f ⊆ c
  const loOk = f.lo > c.lo || (f.lo === c.lo && (!f.loIn || c.loIn));
  const hiOk = f.hi < c.hi || (f.hi === c.hi && (!f.hiIn || c.hiIn));
  return loOk && hiOk;
}
function roiNhau(f, c) {
  const truoc = (x, y) => x.hi < y.lo || (x.hi === y.lo && !(x.hiIn && y.loIn));
  return truoc(f, c) || truoc(c, f);
}
function giaoKhoang(a, b) {
  if (!a || !b || roiNhau(a, b)) return null;
  const lo = a.lo > b.lo ? a.lo : b.lo;
  const loIn = a.lo > b.lo ? a.loIn : b.lo > a.lo ? b.loIn : (a.loIn && b.loIn);
  const hi = a.hi < b.hi ? a.hi : b.hi;
  const hiIn = a.hi < b.hi ? a.hiIn : b.hi < a.hi ? b.hiIn : (a.hiIn && b.hiIn);
  return { lo, loIn, hi, hiIn };
}

module.exports = {
  TEP_TU_VUNG, tepCua, taiTuVung, CJK, CHU, boc, esc, daiTruoc, SO, parseSo, soDungRieng, soSanhQuanh, gioiHanQuanh,
  khoangOp, conCua, roiNhau, giaoKhoang,
};
