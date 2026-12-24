// lib/doc-trang.js — Mở một trang công khai và trả CHỮ của nó, giữ xuống dòng, danh sách và bảng, để trích được nguyên dòng (Bước 0, #3228).
// Khuôn chữ trả ra (lib/tri-thuc/dieu-tra-buoc-0.js dựa vào): một dòng trống giữa hai khối; các mục của một danh sách, các dòng của một bảng nằm liền nhau;
// ô bảng cách nhau bằng " | "; tiêu đề đứng riêng một dòng. Mở trang qua cổng chống SSRF của kho (lib/url-cong-khai.js). Không chạy mã của trang.
'use strict';
const { fetchCongKhai } = require('./url-cong-khai.js');
const { tenMien } = require('./attribute-frames.js');
const MAX_BYTE = 1024 * 1024; // đọc chừng này đầu trang
const UA = 'hs-code-api/doc-trang (+https://hs-kb.uythacnhapkhau.com)';
const BO_CA_KHOI = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head', 'iframe', 'nav', 'footer', 'aside', 'select', 'button', 'textarea']);
const KHOI = new Set(['p', 'section', 'article', 'main', 'header', 'ul', 'ol', 'dl', 'table', 'blockquote', 'pre', 'figure', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr']);
const DONG = new Set(['br', 'caption', 'figcaption', 'legend', 'address', 'option']);
const KY_HIEU = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°', times: '×', plusmn: '±', micro: 'µ', ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•', reg: '®', trade: '™', copy: '©', sup2: '²', sup3: '³', frac12: '½', le: '≤', ge: '≥', oslash: 'ø', Oslash: 'Ø', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
const maKyTu = (n) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ');
const giaiMa = (s) => s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,7}));/g, (ca, so, hex, ten) => (so ? maKyTu(Number(so)) : hex ? maKyTu(parseInt(hex, 16)) : KY_HIEU[ten] ?? ca));

/** HTML thành chữ theo khuôn ở đầu tệp. Quét một lượt từ đầu tới cuối, thời gian tỉ lệ với độ dài. */
function chuTuHtml(html) {
  const s = String(html); const ra = []; let cho = 0; // cho: ngắt dòng đang chờ chữ kế tiếp (0 không, 1 xuống dòng, 2 dòng trống)
  let oBang = 0; let trongMuc = 0; let dongLien = 0; let oDauHang = false; let cach = '';
  const ngat = (n) => { cho = Math.max(cho, oBang ? 0 : trongMuc ? Math.min(n, 1) : n); if (oBang) cach = ' '; };
  const viet = (chu) => {
    const t = giaiMa(chu).replace(/\s+/g, ' '); if (!t.trim()) { if (t) cach ||= ' '; return; }
    if (ra.length && cho) ra.push(cho === 2 ? '\n\n' : '\n'); else if (ra.length && (cach || t.startsWith(' '))) ra.push(cach || ' ');
    ra.push(t.trim()); cach = t.endsWith(' ') ? ' ' : ''; cho = 0; dongLien = 0;
  };
  let i = 0; // đầu khúc chữ chưa viết ra
  for (let mo = s.indexOf('<'); ; mo = s.indexOf('<', i)) {
    while (mo >= 0 && !/[a-zA-Z/!?]/.test(s[mo + 1] ?? '')) mo = s.indexOf('<', mo + 1); // dấu bé hơn trong chữ, không phải thẻ
    if (mo < 0) { viet(s.slice(i)); break; }
    if (mo > i) viet(s.slice(i, mo));
    if (s.startsWith('<!--', mo)) { const het = s.indexOf('-->', mo + 4); i = het < 0 ? s.length : het + 3; continue; }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(s.slice(mo, mo + 32)); if (!m) { const het = s.indexOf('>', mo); i = het < 0 ? s.length : het + 1; continue; } // khai báo, hoặc thẻ hỏng
    const het = s.indexOf('>', mo); if (het < 0) break;
    const the = m[2].toLowerCase(); const dong = m[1] === '/'; i = het + 1;
    if (BO_CA_KHOI.has(the)) { if (!dong && s[het - 1] !== '/') { const cuoi = timDong(s, the, i); i = cuoi; } ngat(1); continue; }
    if (the === 'td' || the === 'th') { if (dong) oBang = Math.max(0, oBang - 1); else { if (!oDauHang && !cho) cach = ' | '; oDauHang = false; oBang += 1; } continue; }
    if (the === 'tr') { oBang = 0; ngat(1); oDauHang = !dong; continue; }
    if (the === 'dt') { if (!dong) ngat(1); continue; }
    if (the === 'dd') { if (!dong && !cho) cach = ' | '; else if (dong) ngat(1); continue; }
    if (the === 'li') { trongMuc = Math.max(0, trongMuc + (dong ? -1 : 0)); ngat(1); if (!dong) trongMuc += 1; continue; }
    if (the === 'div') { dongLien = dong ? dongLien + 1 : dongLien; ngat(dongLien >= 2 ? 2 : 1); continue; } // hai thẻ div đóng liền nhau: hết một cụm
    if (KHOI.has(the)) { if (the === 'table') oBang = 0; ngat(2); } else if (DONG.has(the)) ngat(1);
  }
  return ra.join('');
}
/** Vị trí ngay sau thẻ đóng của một khối phải bỏ; không có thẻ đóng thì bỏ tới hết. */
function timDong(s, the, tu) {
  for (let k = s.indexOf('</', tu); k >= 0; k = s.indexOf('</', k + 2)) if (s.slice(k + 2, k + 2 + the.length).toLowerCase() === the && !/[a-zA-Z0-9]/.test(s[k + 2 + the.length] ?? '')) { const h = s.indexOf('>', k); return h < 0 ? s.length : h + 1; }
  return s.length;
}
/** Bảng mã của trang: theo đầu HTTP, rồi theo thẻ meta; trang Trung Quốc cũ thường là gb2312, gbk. */
function giaiByte(buf, kieu) {
  const ten = (/charset=["']?([\w-]+)/i.exec(kieu) ?? /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString('latin1')))?.[1] ?? 'utf-8';
  try { return new TextDecoder(ten).decode(buf); } catch { return buf.toString('utf8'); }
}
/**
 * Đọc chữ một trang. Trang dài quá mức thì đọc phần đầu, bỏ dòng cuối dở dang. Ném lỗi khi không mở được, không phải trang chữ, hay bị chuyển sang tên miền khác (nguồn đã đổi, chưa qua lưới chặn).
 * @param {string} url
 * @param {{timeoutMs?: number}} [o]
 * @param {{fetchImpl?: Function, lookup?: Function}} [tiem] chỉ dùng trong test
 */
async function docTrang(url, { timeoutMs = 6000 } = {}, tiem = {}) {
  const res = await fetchCongKhai(url, { timeoutMs, maxBytes: MAX_BYTE, headers: { 'user-agent': UA, accept: 'text/html,text/plain;q=0.9' } }, tiem);
  if (!res?.ok) throw new Error(`HTTP_${res?.status ?? 0}`);
  if (tenMien(res.urlCuoi ?? url) !== tenMien(url)) throw new Error('CHUYEN_TEN_MIEN');
  const kieu = String(res.headers?.get?.('content-type') ?? ''); if (kieu && !/text\/(?:html|plain)|application\/xhtml/i.test(kieu)) throw new Error('KHONG_PHAI_TRANG_CHU');
  const buf = Buffer.from(await res.arrayBuffer()); const chu = giaiByte(buf.subarray(0, MAX_BYTE), kieu);
  const ra = /text\/plain/i.test(kieu) ? chu : chuTuHtml(chu); return buf.length > MAX_BYTE ? ra.slice(0, Math.max(0, ra.lastIndexOf('\n'))) : ra;
}
module.exports = { docTrang, chuTuHtml };
