// lib/doc-trang.js — Mở một trang công khai, HTML hay PDF, và trả CHỮ của nó, giữ xuống dòng, danh sách và bảng, để trích được nguyên dòng (Bước 0, #3228).
// Khuôn chữ trả ra (lib/tri-thuc/dieu-tra-buoc-0.js dựa vào): một dòng trống giữa hai khối; các mục của một danh sách, các dòng của một bảng nằm liền nhau;
// ô bảng cách nhau bằng " | "; tiêu đề đứng riêng một dòng. Mở trang qua cổng chống SSRF của kho (lib/url-cong-khai.js). Không chạy mã của trang.
'use strict';
const { execFile } = require('node:child_process');
const { fetchCongKhai } = require('./url-cong-khai.js');
const MAX_BYTE = 1024 * 1024; // đọc chừng này đầu trang
const MAX_BYTE_PDF = 8 * MAX_BYTE; // PDF thiếu phần cuối thì không đọc được, nên phải tải đủ tệp; catalogue 60 trang của một hãng: 6,1 MB
const HAN_PDF = 3000; // ms cho một PDF; tờ chậm nhất trong 15 tờ đã đo mất 431 ms
// Tám trang đầu: mục 9 (tính chất lý hoá) của tờ an toàn hoá chất nằm ở trang 4 tới 8. Trần 256 MB bộ nhớ: không có nó, một PDF bom nén 285 KB đã ăn 4,3 GB. Lệnh là hằng số, không ghép chữ nào vào.
const LENH_PDF = 'ulimit -v 262144; exec pdftotext -l 8 -layout -enc UTF-8 -nopgbrk - -';
const UA = 'hs-code-api/doc-trang (+https://hs-kb.uythacnhapkhau.com)';
const BO_CA_KHOI = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head', 'iframe', 'nav', 'footer', 'aside', 'select', 'button', 'textarea']);
const KHOI = new Set(['p', 'section', 'article', 'main', 'header', 'ul', 'ol', 'dl', 'table', 'blockquote', 'pre', 'figure', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr']);
const DONG = new Set(['br', 'caption', 'figcaption', 'legend', 'address', 'option']);
const KY_HIEU = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°', times: '×', plusmn: '±', micro: 'µ', ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•', reg: '®', trade: '™', copy: '©', sup2: '²', sup3: '³', frac12: '½', le: '≤', ge: '≥', oslash: 'ø', Oslash: 'Ø', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
const maKyTu = (n) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ');
const giaiMa = (s) => s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,7}));/g, (ca, so, hex, ten) => (so ? maKyTu(Number(so)) : hex ? maKyTu(parseInt(hex, 16)) : KY_HIEU[ten] ?? ca));

const DU_DAI = 500; // số chữ để <main> hay <article> được coi là phần chính của trang
const DAI_LIEN_KET = 3; // từ chừng này dòng liền nhau gần như chỉ có chữ liên kết: menu, danh mục, danh sách ngôn ngữ
const RE_HET_THE = /=\s*"[^"]*"|=\s*'[^']*'|>/g;
/** Chỗ dấu ">" đóng thẻ mở ở `tu`: dấu ">" nằm trong giá trị thuộc tính có nháy không tính. -1 khi thẻ không đóng. */
function hetThe(s, tu) { RE_HET_THE.lastIndex = tu; for (let m = RE_HET_THE.exec(s); m; m = RE_HET_THE.exec(s)) if (m[0] === '>') return m.index; return -1; }

/** HTML thành chữ theo khuôn ở đầu tệp, chỉ phần chính của trang, bỏ các dải liên kết. Quét một lượt từ đầu tới cuối, thời gian tỉ lệ với độ dài. */
function chuTuHtml(html) {
  const s = String(html); const dong = []; // mỗi dòng: { khuc, n: số chữ, lk: số chữ nằm trong liên kết, trong: có dòng trống phía trên, div: xuống dòng vì một thẻ div, vung: 2 trong <main>, 1 trong <article> }
  let cho = 2; // ngắt dòng đang chờ chữ kế tiếp (0 không, 1 xuống dòng, 2 dòng trống)
  let oBang = 0; let trongMuc = 0; let dongLien = 0; let oDauHang = false; let cach = ''; let div = false; let lienKet = -1; const mo = { main: 0, article: 0 };
  const ngat = (n) => { cho = Math.max(cho, oBang ? 0 : trongMuc ? Math.min(n, 1) : n); if (oBang) cach = ' '; };
  const viet = (chu) => {
    const t = giaiMa(chu).replace(/\s+/g, ' '); if (!t.trim()) { if (t) cach ||= ' '; return; }
    if (cho) dong.push({ khuc: [], n: 0, lk: 0, trong: cho === 2, div, vung: mo.main ? 2 : mo.article ? 1 : 0 }); else if (cach || t.startsWith(' ')) dong.at(-1).khuc.push(cach || ' ');
    const d = dong.at(-1); const n = t.trim().length; d.khuc.push(t.trim()); d.n += n; if (lienKet >= 0) d.lk += n; cach = t.endsWith(' ') ? ' ' : ''; cho = 0; dongLien = 0; div = false;
  };
  let i = 0; // đầu khúc chữ chưa viết ra
  for (let dau = s.indexOf('<'); ; dau = s.indexOf('<', i)) {
    while (dau >= 0 && !/[a-zA-Z/!?]/.test(s[dau + 1] ?? '')) dau = s.indexOf('<', dau + 1); // dấu bé hơn trong chữ, không phải thẻ
    if (dau < 0) { viet(s.slice(i)); break; }
    if (dau > i) viet(s.slice(i, dau));
    if (s.startsWith('<!--', dau)) { const het = s.indexOf('-->', dau + 4); i = het < 0 ? s.length : het + 3; continue; }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(s.slice(dau, dau + 32)); if (!m) { const het = s.indexOf('>', dau); i = het < 0 ? s.length : het + 1; continue; } // khai báo, hoặc thẻ hỏng
    const het = hetThe(s, dau); if (het < 0) break;
    const the = m[2].toLowerCase(); const laDong = m[1] === '/'; i = het + 1;
    if (BO_CA_KHOI.has(the)) { if (!laDong && s[het - 1] !== '/') i = timDong(s, the, i); ngat(1); continue; }
    if (the === 'a') { // một liên kết ôm từ hai dòng trở lên là thẻ giới thiệu có nội dung, không phải mục của menu
      if (lienKet >= 0 && dong.length - lienKet > 1) for (let k = lienKet; k < dong.length; k += 1) dong[k].lk = 0;
      lienKet = !laDong && /\shref\b/i.test(s.slice(dau, het)) ? dong.length : -1; continue;
    }
    if (the in mo) mo[the] = Math.max(0, mo[the] + (laDong ? -1 : 1));
    if (the === 'td' || the === 'th') { if (laDong) oBang = Math.max(0, oBang - 1); else { if (!oDauHang && !cho) cach = ' | '; oDauHang = false; oBang += 1; } continue; }
    if (the === 'tr') { oBang = 0; ngat(1); oDauHang = !laDong; continue; }
    if (the === 'dt') { if (!laDong) ngat(1); continue; }
    if (the === 'dd') { if (!laDong && !cho) cach = ' | '; else if (laDong) ngat(1); continue; }
    if (the === 'li') { trongMuc = Math.max(0, trongMuc + (laDong ? -1 : 0)); ngat(1); if (!laDong) trongMuc += 1; continue; }
    if (the === 'div') { dongLien = laDong ? dongLien + 1 : dongLien; ngat(dongLien >= 2 ? 2 : 1); div = true; continue; } // hai thẻ div đóng liền nhau: hết một cụm
    if (KHOI.has(the)) { if (the === 'table') oBang = 0; ngat(2); } else if (DONG.has(the)) ngat(1);
  }
  for (let a = 0; a < dong.length; a += 1) { // dải liên kết; mục dạng "nhãn: giá trị" là thông số của hàng, không phải mục của menu
    let b = a; while (dong[b]?.lk >= dong[b]?.n * 0.9 && !/[:：]\s*\S/.test(dong[b].khuc.join(''))) b += 1; if (b - a >= DAI_LIEN_KET) for (let k = a; k < b; k += 1) dong[k].bo = true; a = b;
  }
  const lay = (v) => dong.filter((d) => !d.bo && d.vung >= v); const vung = [2, 1].find((v) => lay(v).reduce((n, d) => n + d.n, 0) >= DU_DAI) ?? 0; let truoc = -1;
  return dong.map((d, k) => {
    if (d.bo || d.vung < vung) return ''; const hetDoan = d.div && dong[k - 1]?.n >= 60 && /[.!?。！？]["”)\]]?$/.test(dong[k - 1].khuc.at(-1)); // div chứa cả một đoạn văn là một khối
    const dau = truoc < 0 ? '' : d.trong || truoc < k - 1 || hetDoan ? '\n\n' : '\n'; truoc = k; return dau + d.khuc.join('');
  }).join('');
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
/** Chữ của một PDF bằng pdftotext (poppler-utils) ở tiến trình con: tệp xấu chỉ làm chết tiến trình đó, máy chủ không bị khoá, không sập. PDF vào bằng stdin, chữ ra stdout, không có tệp
 *  nào trên đĩa; tiến trình con chỉ được cho PATH. Hai khoảng trắng rộng giữa một dòng là hai cột. Ném lỗi có mã lý do; máy không có pdftotext thì là PDF_CHUA_DOC. */
function chuTuPdf(buf, hanMs) {
  if (!buf.subarray(-2048).includes('%%EOF')) throw new Error('PDF_HONG'); // tệp bị cắt cụt: pdftotext vẫn cố đọc và có thể trả chữ sai
  return new Promise((ve, hong) => {
    const con = execFile('/bin/sh', ['-c', LENH_PDF], { timeout: Math.max(1, Math.min(HAN_PDF, hanMs)), killSignal: 'SIGKILL', maxBuffer: MAX_BYTE, env: { PATH: process.env.PATH } }, (e, ra, loi) => {
      const quaDai = e?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'; const chu = ra.split('\n').slice(0, quaDai ? -1 : undefined).map((d) => d.trim().replace(/\s{3,}/g, ' | ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
      const ma = e && !quaDai ? (e.code === 127 || e.code === 'ENOENT' ? 'PDF_CHUA_DOC' : /password|not allowed/i.test(loi) ? 'PDF_CO_MAT_KHAU' : e.killed ? 'PDF_QUA_LAU' : 'PDF_HONG') : (chu.match(/\p{L}/gu) ?? []).length < 20 ? 'PDF_KHONG_CO_CHU' : '';
      if (ma) hong(new Error(ma)); else ve(chu); // PDF_KHONG_CO_CHU: bản quét ảnh
    });
    con.stdin?.on('error', () => {}); con.stdin?.end(buf);
  });
}
/**
 * Đọc chữ một trang. Trả { chu, url: địa chỉ cuối sau mọi bước chuyển hướng }: tên miền cuối có thể khác, bên gọi phải kiểm lại qua lưới chặn của mình.
 * Trang dài quá mức thì đọc phần đầu, bỏ dòng cuối dở dang. Ném lỗi khi không mở được, hay không phải trang chữ; chữ của lỗi là mã lý do.
 * @param {string} url
 * @param {{timeoutMs?: number}} [o]
 * @param {{fetchImpl?: Function, lookup?: Function}} [tiem] chỉ dùng trong test
 */
async function docTrang(url, { timeoutMs = 6000 } = {}, tiem = {}) {
  const t0 = Date.now(); const tran = /\.pdf(?![a-z])/i.test(url) ? MAX_BYTE_PDF : MAX_BYTE;
  const res = await fetchCongKhai(url, { timeoutMs, maxBytes: tran, headers: { 'user-agent': UA, accept: 'text/html,application/pdf,text/plain;q=0.9' } }, tiem);
  if (!res?.ok) throw new Error(`HTTP_${res?.status ?? 0}`);
  const kieu = String(res.headers?.get?.('content-type') ?? ''); const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, /^text\//i.test(kieu) ? 5 : 1024).includes('%PDF-')) { // nhận bằng chữ ký đầu tệp: nhiều nơi trả PDF với kiểu octet-stream
    if (buf.length > tran) throw new Error('PDF_QUA_LON'); return { chu: await chuTuPdf(buf, timeoutMs - (Date.now() - t0)), url: res.urlCuoi ?? url };
  }
  if (kieu && !/text\/(?:html|plain)|application\/xhtml/i.test(kieu)) throw new Error('KHONG_PHAI_TRANG_CHU');
  const chu = giaiByte(buf.subarray(0, MAX_BYTE), kieu); const ra = /text\/plain/i.test(kieu) ? chu : chuTuHtml(chu);
  return { chu: buf.length > MAX_BYTE ? ra.slice(0, Math.max(0, ra.lastIndexOf('\n'))) : ra, url: res.urlCuoi ?? url };
}
module.exports = { docTrang, chuTuHtml };
