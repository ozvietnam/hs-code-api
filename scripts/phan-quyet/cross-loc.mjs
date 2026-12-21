#!/usr/bin/env node
// Lọc phán quyết CROSS (Hải quan Mỹ, miền công cộng) thô do cross-do.mjs dò được thành bộ CÔNG KHAI (CEO 17/12: "Công khai").
// Giữ: số, ngày, loại, tiêu đề, các mã HTS (bỏ Chương 99 — thuế bổ sung 9903, không phải phân loại hàng), HS 6 số, cờ bị thu hồi,
// toàn văn đã làm sạch. Bỏ: đầu thư (tên + địa chỉ người xin), lời chào, khuôn mẫu cuối thư (tên, thư điện tử cán bộ) bằng
// lamSachCross đã soát ở #3182; thêm che danh xưng + tên người ("Mr. X" → "[tên]"), số điện thoại, thư điện tử.
// Phán quyết đã bị thu hồi / sửa đổi vẫn giữ (lịch sử) nhưng gắn cờ: KHÔNG dùng làm tiền lệ hiện hành.
// Ra: <ra>/<chương 2 số>.jsonl.gz (sắp theo số) + <ra>/tong-ket.json.
// Dùng: node scripts/phan-quyet/cross-loc.mjs --tho=<thư mục *.jsonl của cross-do> --ra=<thư mục ra>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { laTepChinh, xoaThuDienTu } from './chung-doc.mjs';
import { lamSachCross, catKhoiNguoiNhan, MOC_HET_TIEU_DE } from './lap-vao-doc.mjs';

// Danh xưng + tối đa 2 chữ viết hoa liền sau (tên người). Không có lượng từ lồng nhau: tuyến tính.
const RE_TEN = /\b(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z][A-Za-z'’-]{0,30}(?:\s+[A-Z]\.(?=\s+[A-Z][a-z]))?(?:\s+(?!(?:In|The|This|Dear|Your|We|It|Please)\b)[A-Z][A-Za-z'’-]{0,30})?/g; // không nuốt "In" của "In your letter" (N358418)
// Số điện thoại Mỹ: (212) 637-7020, 212-637-7020, 212.637.7020 — kể cả khi chữ dính liền sau ("4486Website").
const RE_DT = /\(?(?<!\d)\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;
// Tên cán bộ sau chức danh viết tắt: "NIS Judy Lee" (không đụng "NIS 231").
// Không bắt chữ nối câu sau chức danh ("…Import Specialist This is our decision" — H343580).
const RE_CAN_BO = /\b(NIS|Import Specialists?)\s+(?:\d{2,4}\s+)?(?!(?:This|It|That|The|These|In|Please|If|We|You|An?|For|Should|Any|As)\b)[A-Z][a-z'’-]{1,30}(?:\s+[A-Z]\.)?(?:\s+[A-Z][a-z'’-]{1,30})?(?:\s+and\s+(?!(?:This|It|That|The|These|In|Please|If|We|You|An?|For|Should|Any|As)\b)[A-Z][a-z'’-]{1,30}(?:\s+[A-Z]\.)?(?:\s+[A-Z][a-z'’-]{1,30})?)?/g; // "National Import Specialists Linda M. Hackett and Thomas Campanelli" (N049638)
// "ATTN: Timothy R. Huyett, Supervisory Import Specialist" — tên sau ATTN và tên đứng TRƯỚC chức danh cán bộ.
const RE_ATTN = /\bATTN:?\s+[A-Z][A-Za-z'’-]*\.?(?:\s+[A-Z][A-Za-z'’-]*\.?){0,3}/g;
const RE_TEN_TRUOC_CHUC = /\b[A-Z][a-z'’-]+(?:\s+[A-Z]\.)?\s+[A-Z][a-z'’-]+,\s+(?=(?:(?:Supervisory|Senior|National|Acting)\s+)*Import Specialist)/g;
// Bên xin phán quyết sau "on behalf of" / "for your client": che tới HẾT CÂU (gồm đuôi "Inc.", "dba …", "(“CTI”)"), không
// dừng ở dấu chấm của hậu tố công ty. Quét tay tuyến tính, tối đa 160 ký tự mỗi chỗ; \s bắt cả khoảng trắng không ngắt.
// Mở: "on behalf of", kể cả lỗi gõ trong văn bản gốc ("0n behalf of", "on the behalf of", "of behalf of", "on behalf on your
// client", "on behalf your client", "behalf of" thiếu "on") và "for your client" → che tới HẾT CÂU.
const RE_MO_BEN_XIN = /(?:\b(?:[o0]n|of)\s+(?:the\s+)?|\b)behalf\s+(?:of|on)?\s*(?:(?:your|their|its)\s+client\b)?\s*,?\s*|\bfor\s+your\s+client\b\s*,?\s*/gi;
// "your client, IIC, plans …" đứng riêng (sau dấu phẩy là TÊN viết hoa) → chỉ che phần tên tới dấu phẩy / hết câu.
const RE_KHACH_CUA = /\byour\s+client\s*,?\s*(?=[A-Z0-9])/g;
// Hậu tố công ty có dấu chấm: "Inc.", "Co.", "Pty. Ltd.". Sau hậu tố mà là chữ Hoa thì coi là HẾT TÊN, trừ khi chữ đó lại là hậu tố.
const HAU_TO = new Set(['inc', 'corp', 'co', 'ltd', 'llc', 'l.l.c', 'bros', 'mfg', 'intl', 'pty', 'plc', 'p.l.c', 'b.v', 'n.v', 'a.g',
  's.r.l', 's.p.a', 's.a.s', 's.r.o', 'd.o.o', 'a.s', 'k.k', 'gmbh', 'ag', 'sa', 'srl', 'bv', 'ind', 'inds', 'assn', 'assoc', 'mfrs', 'co.ltd', 'l.p', 'lp', 'llp',
  'l.l.p', 's.a', 'n.a', 'u.s', 'u.s.a', 'st', 'mt', 'ft', 'jr', 'sr', 'no', 'dept', 'dr', 'mr', 'ms', 'mrs',
  'incorporated', 'corporation', 'limited', 'company']); // "Flowers. Incorporated, dba …"
// Chữ cái đầu tên viết tắt: "W.C. Bradley", "William M. Berry", "A.W.I. Acquisition Co." — dấu chấm KHÔNG phải hết câu.
const RE_CON_HAU_TO = /^\s+(?:(?:USA|U\.S\.A\.?|America)\b|(?:[A-Z][\w&'’-]*[,\s]+){0,3}(?:Inc|LLC|Ltd|Corp|Limited|GmbH|Co)\b)/;
const LA_CHU_DAU = /^(?:[a-z]\.)*[a-z]$/;
// Viết tắt đứng TRƯỚC phần còn lại của tên ("St. Louis Group"): luôn đi tiếp.
const VIET_TAT_TIEP = new Set(['st', 'mt', 'ft', 'no', 'dept', 'dr', 'mr', 'ms', 'mrs', 'chr', 'wm', 'jos', 'geo', 'chas', 'thos', 'jas', 'benj', 'saml']); // "Dr. Reddy’s Laboratories"
const LA_DBA = /^(?:dba|d\/b\/a|d\.b\.a|t\/a|a\/k\/a|aka)$/i;
// Chữ thường được phép nằm TRONG tên công ty; gặp chữ thường khác ("for", "on", "concerning", "whether"…) là hết tên.
const CHU_TRONG_TEN = new Set(['of', 'and', 'de', 'des', 'du', 'la', 'le', 'el', 'the', 'y', 'e', 'et', 'und', 'dba', 'd/b/a', 'a/k/a', 'aka', 'van', 'von', 'da', 'do', 'di',
  'doing', 'business', 'as', 'trading', 't/a', 'formerly', 'known', 'also']); // "doing business as (“DBA”) X", "also known as"
const CHU_SAU_PHAY = new Set(['you', 'requesting', 'requested', 'regarding', 'concerning', 'which', 'for', 'in', 'on', 'dated']);
function hetBenXin(s, tu, ngan = false) {
  const den = Math.min(s.length, tu + (ngan ? 80 : 160));
  for (let i = tu; i < den; i += 1) {
    const ch = s[i];
    if (ch === ';' || ch === '\n') return i;
    if (ch === '(') { // "Pentair Technical Solutions (a division of Pentair plc)": ngoặc công ty mẹ thuộc tên
      const me = /^\(\s*(?:an?\s+)?(?:wholly[- ]owned\s+)?(?:division|subsidiary|affiliate|unit|member)\s+of\s+[^()]{1,50}\)/i.exec(s.slice(i, i + 80));
      if (me) { i += me[0].length - 1; continue; }
    }
    if (/[\s)]/.test(ch) && i - tu > 2 && /\(\s*(?:hereinafter,?\s*)?[“"][^()]{0,80}$/.test(s.slice(tu, i))) { // trong ngoặc tên tắt có ngoặc kép: "(“Protestant” or “Pernod Ricard”)" (H305744)
      if (ch === ')' && !/\(\s*[“"](?:DBA|dba|d\/b\/a|D\/B\/A)[”"]\s*$/.test(s.slice(tu, i))) return i + 1; // hết ngoặc tên tắt là hết tên: "(“Ikko International” or “Importer”), and supplemented" (H312071); trừ "doing business as (“DBA”) Gravis"
      if (/^\s+(?:or|and|also|hereinafter|collectively|jointly|herein)\b/.test(s.slice(i, i + 16))) continue; // chỉ nối chữ nối trong ngoặc, không nuốt "regarding …" khi ngoặc không đóng (H219598)
    }
    if (/\s/.test(ch) && i - tu > 2) {
      const w = /^\s+([a-z][a-z/]*)\b(\s+[A-Z])?/.exec(s.slice(i, i + 24));
      if (w && (w[1] === 'a' || w[1] === 'an') && w[2] && /,\s*$/.test(s.slice(tu, i + 1))) continue; // "LLC., a Bristol-Myers Squibb Company"
      // chữ thường TRONG tên khi ngay sau (≤ 5 chữ, không qua dấu chấm câu) là hậu tố công ty: "Onem Gida Sanayi ve Ticaret A.S.", "Minerva textiles LTD",
      // "Outset Medical inc.", "ept automotive, L.P." (mac-agy vòng 12)
      if (w && !CHU_TRONG_TEN.has(w[1]) && !/^\s+(?:[\w&'’-]+\.?,?\s+){0,4}?(?:A\.S|S\.A\.S|S\.A|d\.o\.o|s\.r\.o|[Ii]nc|INC|LTD|[Ll]td|LLC|L\.P|Corp|GmbH)\b/.test(s.slice(i, i + 70))) return i; // "Grohe America on whether …"
    }
    if (ch === ',' && ngan) {
      // tên kiểu "Connell Bros. Co. LLC," có dấu phẩy sau tên: phẩy đầu tiên sau ít nhất 2 ký tự là hết tên
      if (i - tu >= 2) return i;
    } else if (ch === ',') {
      const sau = /^,\s*([a-z]+)/.exec(s.slice(i, i + 20));
      if (sau && CHU_SAU_PHAY.has(sau[1])) return i;
    }
    if (ch === '.' && /\(\s*(?:hereinafter,?\s*)?[“"][^()]*$/.test(s.slice(tu, i))) continue; // trong ngoặc tên tắt có ngoặc kép: "(“U.S. Weights” or …)" — không áp cho "(Keyence.) The"
    if (ch === '.') {
      let j = i; while (j > tu && /[A-Za-z.]/.test(s[j - 1])) j -= 1;
      const truoc = s.slice(j, i).toLowerCase();
      const sau = s.slice(i + 1, i + 40);
      const m = /^[\s"”’)]*([A-Za-z][A-Za-z/]*|\()?/.exec(sau);
      const tiep = m && m[1];
      const coKhoang = sau === '' || /^["”’)]*\s/.test(sau); // 'Inc.” The …' cũng là hết câu
      // Văn bản CROSS cũ hay dính chữ sau dấu chấm ("Packaging.The", "BV.Product"): chữ Hoa + thường liền sau dấu chấm là câu mới.
      const dinhCauMoi = !coKhoang && /^[A-Z][a-z]/.test(sau);
      // Viết tắt đứng ĐẦU tên ("U.S. Surgitech, Inc.", "S.A. Vitabri"): đi tiếp; đứng cuối ("Acme S.A. The …") vẫn là hết tên.
      const dauTen = /^(?:the\s+|["“‘'(]\s*)*$/i.test(s.slice(tu, j)); // "the U.S. Surgitech", "“U.S. Surgitech"
      if (dauTen && coKhoang && LA_CHU_DAU.test(truoc) && tiep && /^[A-Z]/.test(tiep)) continue;
      if (coKhoang && LA_CHU_DAU.test(truoc) && /^\s+&/.test(sau)) continue; // "J. & P. Coats, Inc."
      if (HAU_TO.has(truoc)) {
        if (tiep === '(' || (tiep && /^[a-z]/.test(tiep)) || (tiep && LA_DBA.test(tiep))) continue; // "Inc. (“CTI”)", "Inc. dba …", "Inc. DBA …"
        if (!coKhoang && !dinhCauMoi) continue; // "Inc.,", "Inc./The Kroger Co."
        if (tiep && HAU_TO.has(tiep.toLowerCase())) continue; // "Pty. Ltd.", "Bros. Co. LLC"
        if (VIET_TAT_TIEP.has(truoc)) continue; // "St. Louis Group"
        // Tên còn tiếp tới một hậu tố nữa ("Prinko Image Co. USA Inc.", "Co. Expo Ltd.", "The London Dough Co. USA (Dover, DE)").
        if (RE_CON_HAU_TO.test(sau)) continue;
        if ((truoc === 'u.s' || truoc === 'u.s.a') && /^\s+(?:[A-Z][\w&'’-]*\s+){0,4}[A-Z][\w&'’-]*\s*\(\s*[“"]/.test(s.slice(i + 1, i + 80))) continue; // H296508
        if (dauTen && tiep && /^[A-Z]/.test(tiep)) continue; // hậu tố đứng đầu tên: "Co. Expo Ltd."
        return i; // "Spin Master Inc. Color photographs …"
      }
      if ((coKhoang || dinhCauMoi) && tiep && (HAU_TO.has(tiep.toLowerCase()) || LA_DBA.test(tiep))) continue; // "Acme Pty. Ltd.", "X Corp. DBA Y"
      if (coKhoang && LA_CHU_DAU.test(truoc) && tiep && /^[A-Z]/.test(tiep)) continue; // "W.C. Bradley", "Pedro O. Montalvo"
      if (coKhoang && RE_CON_HAU_TO.test(sau)) continue; // "Kathryn Bonanno, PG. FGA, Inc., you …"
      if (coKhoang || dinhCauMoi) return i; // hết câu
    }
  }
  // Quét hết hạn mức mà chưa thấy hết câu: KHÔNG che cả đoạn (sẽ nuốt mô tả hàng) — dừng ở dấu phẩy / chấm đầu tiên nếu có.
  for (let i = tu; i < den; i += 1) if (s[i] === ',' || s[i] === '.') return i;
  return den;
}
function cheTheo(s, re, ngan, ten = []) {
  let ra = ''; let cuoi = 0; let dem = 0; let m;
  re.lastIndex = 0;
  while ((m = re.exec(s))) {
    if (m[0] === '') { re.lastIndex += 1; continue; }
    if (s.startsWith('[bên xin]', m.index + m[0].length)) continue; // đã che ở lượt trước ("your client. <Tên>, you …")
    const het = hetBenXin(s, m.index + m[0].length, ngan);
    if (het <= m.index + m[0].length) continue;
    ra += `${s.slice(cuoi, m.index)}${m[0].trim().replace(/\s+/g, ' ').replace(/,$/, '')} [bên xin]`;
    ten.push(s.slice(m.index + m[0].length, het));
    cuoi = het; dem += 1; re.lastIndex = het;
  }
  return { ra: ra + s.slice(cuoi), dem };
}
// Lượt 2: trong CÙNG CÂU với "[bên xin]" (tối đa 220 ký tự sau), che mọi tên công ty có hậu tố còn sót
// ("[bên xin] client, Grillblazer, LLC", "a division of Berwick Offray LLC", "clients, Titin Athletic LLC and Samsung C&T America, Inc.").
const RE_TEN_CTY = /(?:[A-Z0-9][\w&'’.\-]*[\s,]+){0,6}?(?:L\.?L\.?C\.?|LLC|Inc\.?|Corp(?:oration)?\.?|GmbH|Ltd\.?|Limited|Co\.,? Ltd\.?|Co\.(?:\s*KG)?|KG|S\.A\.|B\.V\.|L\.P\.)(?![A-Za-z])/g;
// "dba Lilly Pulitzer", "DBA Speed Global", "doing business as (“DBA”) Gravis": tên thương mại theo sau.
// Tên sau dba có thể dừng trước ",", ";", ")" ("LLC, dba Stanton, you requested …").
const RE_DBA_TEN = /\b(?:dba|d\/b\/a|DBA|D\/B\/A|t\/a|a\/k\/a|f\/k\/a|doing business as(?: \(["“]?DBA["”]?\))?|(?:also|formerly) known as|trading as)\s+[A-Z0-9][\w&'’.\-]*(?:\s+(?:&|[A-Z0-9][\w&'’.\-]*)){0,4}/g;
function cheCtyCungCau(s) {
  let ra = ''; let cuoi = 0; let dem = 0;
  for (let i = s.indexOf('[bên xin]'); i >= 0; i = s.indexOf('[bên xin]', cuoi)) {
    const tu = i + '[bên xin]'.length;
    let het = Math.min(s.length, tu + 220);
    const m = /\.\s+[A-Z]|\.[A-Z][a-z]/.exec(s.slice(tu, het)); if (m) het = tu + m.index;
    const doan = s.slice(tu, het).replace(RE_TEN_CTY, (x) => (/[A-Z]/.test(x[0]) ? (dem += 1, '[bên xin]') : x))
      .replace(RE_DBA_TEN, () => { dem += 1; return 'dba [bên xin]'; });
    ra += s.slice(cuoi, tu) + doan; cuoi = het;
    if (cuoi >= s.length) break;
  }
  return { ra: ra + s.slice(cuoi), dem };
}
// Lượt 3: tên bên xin đã che ở câu mở đầu mà THÂN văn bản nhắc lại ("Pacific Motion DBA Stanton, item the …") → che nốt.
// Chỉ dùng mảnh ĐẶC TRƯNG để không che nhầm địa danh / chữ thường ("Republic of Korea", "Flowers"):
//  - cả tên khi không có dấu phẩy / ngoặc; - mảnh đầu (trước phẩy, ngoặc, dba) nếu từ 2 chữ;
//  - mảnh đầu kèm hậu tố công ty ("Gamex, Inc."); - tên thương mại sau dba nếu từ 2 chữ.
const RE_DAU_HAU_TO = /^(.+?(?:,\s*|\s+)(?:Inc|LLC|L\.L\.C|Corp|Corporation|Ltd|Limited|Co|GmbH|S\.A|B\.V)\.?)(?![A-Za-z])/;
const RE_TACH_DBA = /\s*(?:,|\(|\)|\b(?:dba|DBA|d\/b\/a|D\/B\/A|t\/a|a\/k\/a)\b)\s*/;
function manhDacTrung(t) {
  const ra = [];
  const goc = t.trim().replace(/[\s,.;:()]+$/, '');
  const duoc = (x, haiChu) => x.length >= 6 && x.length <= 80 && /^[A-Z0-9]/.test(x) && (!haiChu || x.split(/\s+/).length >= 2);
  if (!/[,(]/.test(goc) && duoc(goc, false)) ra.push(goc);
  const dau = goc.split(RE_TACH_DBA)[0].trim().replace(/[\s.]+$/, '');
  if (duoc(dau, true)) ra.push(dau);
  const ht = RE_DAU_HAU_TO.exec(goc); if (ht && duoc(ht[1], false)) ra.push(ht[1]);
  const dba = /\b(?:dba|DBA|d\/b\/a|D\/B\/A|t\/a|a\/k\/a)\s+([^,()]+)/.exec(goc);
  if (dba) { const x = dba[1].trim().replace(/[\s.]+$/, ''); if (duoc(x, true)) ra.push(x); }
  return ra;
}
function cheNhacLai(s, ten) {
  const manh = new Set(ten.flatMap(manhDacTrung));
  let ra = s; let dem = 0;
  for (const x of [...manh].sort((p, q) => q.length - p.length)) {
    const n = ra.split(x).length - 1;
    if (n) { dem += n; ra = ra.split(x).join('[bên xin]'); }
  }
  return { ra, dem };
}
// "on behalf of your client. Redpath Sugar, you requested …" (dấu chấm gõ nhầm sau "client"): chỉ che khi ngay sau tên là ", you request…"
// — không đụng "…your client. Item Description 1 …" (hết câu thật).
const RE_KHACH_CHAM = /(\bbehalf\s+of\s+(?:your|their|its)\s+client)\.\s+([A-Z][^.;,]{1,80}?)(?=,\s*you\s+(?:requested|request|have))/g;
export function cheBenXin(chu) {
  const ten = [];
  let dem0 = 0;
  const chu0 = String(chu || '').replace(RE_KHACH_CHAM, (m, mo, tenBx) => { dem0 += 1; ten.push(tenBx); return `${mo} [bên xin]`; });
  const a = cheTheo(chu0, RE_MO_BEN_XIN, false, ten);
  a.dem += dem0;
  const b = cheTheo(a.ra, RE_KHACH_CUA, true, ten);
  const c = cheCtyCungCau(b.ra);
  const d = cheNhacLai(c.ra, ten);
  return { ra: d.ra, dem: a.dem + b.dem + c.dem + d.dem, ten };
}

// Địa chỉ đường phố của bên xin ngay sau tên đã che (văn bản 2007-2009): "[bên xin] located at 48 S Service Road, Melville, NY 11747, you …",
// "[bên xin]. 9th St., Suite C701, Los Angeles, CA 90079, you …". Chỉ che khi đoạn giữa "[bên xin]" và "<Thành phố>, <MÃ BANG> <ZIP>"
// (tối đa 160 ký tự, không qua ";") chỉ có chữ thường thuộc danh sách địa chỉ — không nuốt câu mô tả hàng.
const MA_BANG = 'AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|PR|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY';
// Ba dạng kết thúc địa chỉ: (1) "<TP>, <MÃ BANG> <ZIP>"; (2) "<TP>, <MÃ BANG|N.Y.>" không ZIP, ngay sau là ", you …" / "." / ";"
// ("Warrendale, PA.", "New York, NY, you requested"); (3) nước ngoài "<…>, <Nước>" ngay sau là ", you request…" / " regarding" và đoạn có số nhà
// ("…704 Prince Edward Road East, …, Kowloon, Hong Kong, you requested", "Toompuiestee 33a, 10149, Tallinn, Estonia regarding").
const TEN_BANG = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New\\s+Hampshire|New\\s+Jersey|New\\s+Mexico|New\\s+York|North\\s+Carolina|North\\s+Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode\\s+Island|South\\s+Carolina|South\\s+Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West\\s+Virginia|Wisconsin|Wyoming|Puerto\\s+Rico';
const BANG = `(?:${MA_BANG}|[A-Z]\\.\\s?[A-Z]\\.)`;
const BANG_ZIP = `(?:${MA_BANG}|[A-Z]\\.\\s?[A-Z]\\.|${TEN_BANG})`; // bang viết đủ CHỈ khi có ZIP ngay sau ("Hackensack, New Jersey 07602", "Jefferson, Georgia 30549")
const RE_DIA_CHI_SAU = new RegExp(`\\[bên xin\\]([^;]{0,200}?,\\s*(?:${BANG_ZIP}\\.?,?\\s+\\d{5}(?:-\\d{4})?(?![\\d-])|${BANG}(?=\\.?(?:,\\s*you\\b|\\s*[.;]|\\s+you\\b))|[A-Z][a-z]+(?:\\s[A-Z][a-z]+)?(?=,\\s*you\\s+(?:requested|request|have)|\\s+regarding\\b)))`, 'g');
const CHU_DIA_CHI = new Set(['located', 'at', 'of', 'in', 'on', 'subsidiary', 'division', 'a', 'an', 'the', 'and', 'floor', 'fl', 'suite', 'ste', 'unit', 'room', 'building', 'c/o', 'p.o', 'box', 'st', 'th', 'nd', 'rd', 'with', 'offices', 'office', 'headquartered', 'based', 'wholly', 'owned', 'new', 'its', 'their']);
function cheDiaChiSauBenXin(s) {
  let dem = 0;
  const ra = s.replace(RE_DIA_CHI_SAU, (m, doan) => {
    const thuong = doan.replace(/\[bên xin\]/g, ' ').match(/(?<!\p{L})\p{Ll}[\p{Ll}/.]*/gu) || [];
    if (thuong.some((w) => !CHU_DIA_CHI.has(w.replace(/\.$/, '')))) return m;
    if (!/\d|located|\b(?:Road|Street|Avenue|Ave|Blvd|Drive|Broadway|Floor|Suite)\b/.test(doan)) return m; // phải giống địa chỉ
    dem += 1;
    return '[bên xin] [địa chỉ]';
  });
  return { ra, dem };
}

// Đuôi tên bên xin còn sót sau "[bên xin]" (hậu tố viết tắt cắt đứt tên: "Chr. Hansen", "GmbH & Co. KG", "A.B.O. International Co.";
// địa chỉ không ZIP / bang viết đủ / nước ngoài: "located on Malaga Park Drive, New Jersey.", "Hansen, Milwaukee, WI, you requested").
// Che đoạn từ "[bên xin]" tới ", you request… / , for / , which / regarding" hoặc tới câu mới, CHỈ KHI đoạn đó không có chữ thường nào ngoài
// danh sách chữ nối của tên / địa chỉ (câu mô tả hàng luôn có chữ thường khác nên không bị nuốt). Tối đa 160 ký tự.
const CHU_DUOI = new Set(['of', 'and', 'the', 'de', 'du', 'la', 'le', 'des', 'van', 'von', 'da', 'located', 'at', 'in', 'on', 'an', 'a', 'affiliate', 'subsidiary',
  'division', 'wholly', 'owned', 'its', 'their', 'customer', 'customers', 'client', 'clients', 'parent', 'company', 'dba', 'd/b/a', 'aka', 'also', 'known', 'as',
  'doing', 'business', 'formerly', 'floor', 'suite', 'unit', 'room', 'st', 'nd', 'rd', 'th', 'new', 'with', 'offices', 'based', 'headquartered', 'trading']);
const RE_DUOI_BEN_XIN = /\[bên xin\](?!\s*\[)((?:[.,]\s*|\s+)(?=[A-Za-z0-9])[^;]{1,160}?)(?=,\s*(?:you\s+(?:requested|request|have|asked)|for\b|which\b)|\s+regarding\b|\.\s+(?:The|This|Your|In|We|A|An|It|Samples?|Photographs?|Images?|Descriptive|Product|Please)\b|\.$)/g;
function cheDuoiBenXin(s) {
  let dem = 0;
  const ra = s.replace(RE_DUOI_BEN_XIN, (m, doan) => {
    if (!/[A-Z]/.test(doan)) return m;
    const thuong = doan.replace(/\[(?:bên xin|địa chỉ|tên)\]/g, ' ').match(/(?<!\p{L})\p{Ll}[\p{Ll}/.]*/gu) || [];
    if (thuong.some((w) => !CHU_DUOI.has(w.replace(/\.$/, '')))) return m;
    dem += 1;
    return '[bên xin]';
  });
  return { ra, dem };
}

export function cheNguoi(s) {
  let ten = 0; let dt = 0;
  const bx = cheBenXin(xoaThuDienTu(String(s || '')));
  const ben = bx.dem;
  const dcx0 = cheDiaChiSauBenXin(bx.ra);
  const duoi = cheDuoiBenXin(dcx0.ra);
  const dcx = { ra: duoi.ra, dem: dcx0.dem + duoi.dem };
  const dc = dcx.dem;
  const ra = dcx.ra
    .replace(RE_TEN, () => { ten += 1; return '[tên]'; })
    .replace(RE_CAN_BO, (m, chuc) => { ten += 1; return `${chuc} [tên]`; })
    .replace(RE_ATTN, () => { ten += 1; return 'ATTN: [tên]'; })
    .replace(RE_TEN_TRUOC_CHUC, () => { ten += 1; return '[tên], '; })
    .replace(RE_DT, () => { dt += 1; return '[điện thoại]'; });
  return { ra, ten, dt, ben, dc, tenBenXin: bx.ten || [] };
}

/** Các mã HTS phân loại hàng (bỏ Chương 99), giữ thứ tự, bỏ trùng. */
export function cacMaPhanLoai(tariffs) {
  const ds = String(tariffs || '').split(',').map((x) => x.trim()).filter((x) => /^\d{4}\.\d{2}(?:\.\d{2,4}){0,2}$/.test(x) && !x.startsWith('99'));
  return [...new Set(ds)];
}

// Tiêu đề (subject) CROSS cũ hay dính khối người nhận: "…from ChinaMr. Fred Z…IGM Resins USA, Inc.3300 Westinghouse Blvd.Charlotte, NC 28273",
// "…from China Wang Bule Guangzhou … Co., Ltd. Room 1601-05, …". catKhoiNguoiNhan (lap-vao-doc) cắt khối theo dấu khối; sau đó che lại các
// tên bên xin đã học từ thân văn bản ("…LED display panels; NEOTI, LLC."), che danh xưng (giữ "Dr. <Thương hiệu>" không dính liền) và cắt ở
// chỗ che đầu tiên. Còn dấu địa chỉ / tiêu đề cụt thì lấy từ dòng "RE:" của văn bản đã lọc; vẫn bẩn thì để rỗng.
const RE_DIA_CHI_TIEU_DE = new RegExp(`(?:,\\s*|(?<=[a-z]))(?:${MA_BANG})\\.?,?\\s+\\d{5}\\b|D\\.\\s?C\\.,?\\s+\\d{5}\\b|\\b(?:Mr|Ms|Mrs|Miss)\\.\\s+[A-Z]|\\bATTN\\b`);
// Tiêu đề là MÔ TẢ HÀNG: tên bên xin trùng tên thương hiệu / sản phẩm ("Water Pik model WP-900", "the Safe Watch from China",
// "Textile Tree Defenders") giữ nguyên. Chỉ che khi tên đứng như tên công ty: ngay trước hậu tố công ty ("NEOTI, LLC") hoặc ở cuối tiêu đề.
function thoatRe(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function cheNhacLaiTieuDe(s, ten) {
  let ra = s;
  for (const x of [...new Set(ten.flatMap(manhDacTrung))].sort((p, q) => q.length - p.length)) {
    if (x.length < 3) continue;
    const re = new RegExp(String.raw`(?<![\w-])${thoatRe(x)}(?![\w-])(?=,?\s*(?:Inc|LLC|L\.L\.C|Ltd|Corp|Co\.|GmbH|L\.P|S\.A|Limited|Company|Corporation)\b|[\s.;,]*$)`, 'g');
    ra = ra.replace(re, '[bên xin]');
  }
  return ra;
}
// "Dr. Martens" là thương hiệu khi không dính liền chữ trước (tiêu đề / dòng RE). Các danh xưng khác giữ quy tắc che tên người —
// bộ kiểm dữ liệu coi mọi "Mr./Ms. <Tên>" trong tiêu đề là lọt (không nới ca), nên tên hàng kiểu "Mr. Potato Head" vẫn thành "[tên]".
function giuDanhXungHang(s) { return String(s).replace(/(^|\s)Dr\.\s(?=[A-Z])/g, '$1Dr\u0001 '); }
function traDanhXungHang(s) { return String(s).replace(/Dr\u0001 /g, 'Dr. '); }
function catTieuDe(chu, tenBenXin = []) {
  let s = catKhoiNguoiNhan(chu);
  if (tenBenXin.length) s = cheNhacLaiTieuDe(s, tenBenXin);
  s = traDanhXungHang(cheNguoi(giuDanhXungHang(s)).ra);
  // Không cắt ở chỗ đã che khi tên hãng / bên xin nằm GIỮA mô tả hàng ("of “[bên xin] Explains the Joke” from China"); CẮT khi chỗ che đứng
  // cuối tiêu đề hoặc ngay sau là khối người nhận ("…from China [tên]", "[tên] ADI FootwearCalle El Mirador, No. 5546 …").
  s = s.replace(/\s*\[(?:tên|bên xin|địa chỉ)\][\s.,;:]*$/, '');
  const che = /\[(?:tên|bên xin)\](?=[^\[]{0,150}?(?:\bNo\.\s*\d|\bCalle\b|\bRoom\b|\bBuilding\b|Street|Road|Avenue|\b\d{4,}\b|[a-z]RE\b))/.exec(s);
  if (che) s = s.slice(0, che.index);
  return s.replace(/[\s;,:]+$/, '').trim();
}
// Tiêu đề HQ "<Tên công ty>( :) Request for Internal Advice; …" (H337896, H342446): tên đứng trước tên thủ tục là bên xin → bỏ.
const RE_TEN_TRUOC_THU_TUC = /^(RE:\s*)?(?:[A-Z][\w&'’.,-]*\s+){1,6}?(?:[A-Z][\w&'’.,-]*)?:?\s*(?=Request for (?:Internal Advice|Reconsideration|Further Review)\b|Internal Advice Request\b)/;
let reTenCuoiTieuDe = null; // "Application for Further Review of Protest No. 1; B&K, LLC" (H295445): tên công ty sau ";" cuối tiêu đề
export function boTenTruocThuTuc(s) {
  reTenCuoiTieuDe ||= new RegExp(String.raw`;\s*${TEN_CTY}${HAU_TO_CTY}\s*$`);
  return String(s || '').replace(RE_TEN_TRUOC_THU_TUC, '$1').replace(reTenCuoiTieuDe, '');
}
export function lamTieuDe(subject, vanDaLoc, tenBenXin = []) { return boTenTruocThuTuc(lamTieuDe0(subject, vanDaLoc, tenBenXin).replace(/\s*(?:Attn|ATTN)\.?:?\s*\[tên\].*$/, '')); } // "…shoesAttn. [tên], Import Specialist"
function lamTieuDe0(subject, vanDaLoc, tenBenXin = []) {
  const dau = catTieuDe(subject, tenBenXin);
  if (dau && /^[A-Z0-9"“‘']/.test(dau) && !RE_DIA_CHI_TIEU_DE.test(giuDanhXungHang(dau))) return dau; // "eived in this office…" (tiêu đề là thân thư cụt) → lấy từ RE:
  const re = /^RE:\s*(.{10,400}?)(?=\s(?:In your|Dear|This (?:replaces|is in response)|Your (?:letter|request))|$)/.exec(String(vanDaLoc || ''));
  const tuVan = re ? catTieuDe(re[1], tenBenXin) : '';
  return tuVan && !RE_DIA_CHI_TIEU_DE.test(giuDanhXungHang(tuVan)) ? tuVan : '';
}

// BỎ NGUYÊN CÂU nhận diện bên xin: câu chứa "behalf of", "filed by", "customs broker", "c/o", "o/a", "for your client". Câu này chỉ nói AI
// xin phán quyết (tên công ty, vai trò, người, địa chỉ — đuôi dài vô tận), không mang thông tin phân loại; tên học được vẫn che chỗ nhắc lại.
// Ranh giới câu: ". " + chữ Hoa, trừ sau viết tắt (Inc. Co. Ltd. Mr. U.S. A.S. de C.V. …) và chữ cái đơn; đầu câu không lùi quá câu mở thư
// ("In your letter", "This is in response", "Your letter"…) để giữ dòng "RE: <tiêu đề>".
const VIET_TAT_CAU = /(?:\b(?:Inc|Co|Ltd|Corp|Mr|Ms|Mrs|Dr|St|No|Nos|Jr|Sr|Bros|Mfg|Intl|Pty|Pte|Div|Dept|Ave|Blvd|Rd|Mt|Ft|Esq|Assn|Assoc|Ind|Inds|Chr|Wm|Jos|Geo|Chas|Thos|vs|etc|approx|Ref)|\b[A-Z]|\b(?:U\.S|U\.S\.A|L\.P|L\.L\.C|S\.A|B\.V|N\.V|A\.S|A\.G|C\.V|S\.A\. de C\.V|d\.o\.o|P\.C|L\.L\.P))$/;
const RE_MOC_CAU_BEN_XIN = /\bbehalf\s+(?:of|on)\b|\bfiled\s+by\b|\bcustoms\s+broker\b|\bc\/o\b|\bo\/a\b|\bfor\s+your\s+client\b/gi;
const RE_MO_THU = /\b(?:In your|In a letter|By letter|This (?:letter )?is in (?:response|reply|reference)|Your (?:letter|request)|This replaces|This ruling|We have|In response|Dear|Samples? (?:were|was))\b/g;
// Sau viết tắt mà chữ kế là từ mở câu quen ("…Acme Corp. The pump is…") vẫn là hết câu.
const RE_MO_CAU = /^["”’)]?\s*["“(]?(?:The|This|These|That|In|We|It|Its|Your|You|A|An|Samples?|Photographs?|Images?|Please|Our|As|According|Additionally|Also|However|There|Two|Three|Several|FACTS|ISSUE|LAW|Based|Pursuant|Accordingly)\b/;
function laHetCau(s, i) {
  return !VIET_TAT_CAU.test(s.slice(Math.max(0, i - 12), i)) || RE_MO_CAU.test(s.slice(i + 1, i + 40));
}
function ketCau(s, tu) {
  const re = /[.!?](?=["”’)]?(?:\s+["“(]?[A-Z0-9]|[A-Z][a-z]))/g; re.lastIndex = tu; let m;
  while ((m = re.exec(s))) { if (laHetCau(s, m.index)) return m.index + 1; }
  return s.length;
}
function dauCau(s, den) {
  let dau = 0;
  const re = /[.!?](?=["”’)]?(?:\s+["“(]?[A-Z0-9]|[A-Z][a-z]))/g; let m;
  while ((m = re.exec(s)) && m.index < den) { if (laHetCau(s, m.index)) dau = m.index + 1; }
  const vung = s.slice(Math.max(0, den - 400), den); let mo = -1; let x;
  RE_MO_THU.lastIndex = 0; while ((x = RE_MO_THU.exec(vung))) mo = Math.max(0, den - 400) + x.index;
  return Math.max(dau, mo);
}
// PHẦN MỞ ĐẦU thư (VUNG_MO ký tự đầu, sau dòng "RE: <tiêu đề>"): bỏ ĐÚNG CỤM TÊN bên xin / người đại diện, KHÔNG bỏ tới hết câu
// (vòng 7: bỏ tới hết câu làm mất mô tả hàng, số CAS, mã kiểu khi câu không có chỗ chuyển ý hoặc "Inc." bị hiểu nhầm là hết câu).
//   ", on behalf of <Tên>"      → bỏ mốc + tên, giữ phần sau ("…, you requested", "The submitted sample…").
//   "filed/submitted/amended/initiated/issued (on <ngày>) by|to <Tên>" → giữ động từ + ngày, bỏ "by|to <Tên>".
//   "law firm of / Law Offices of / counsel / Customs broker <Tên>", "(<Hãng luật>, P.A.)" → "[bên xin]".
//   "<Tên>, Inc./LLC/Ltd/Corp" trong phần mở → "[bên xin]" (bên xin, nhà nhập khẩu, công ty mẹ). "<Tên> LLP/P.C./P.A./PLLC" (hãng luật) → "[bên xin]" cả thư.
// Tên sản phẩm, hoá chất viết hoa giữ nguyên vì chỉ bắt tên ĐỨNG SAU MỐC hoặc CÓ HẬU TỐ công ty. "on behalf of" trong lập luận phía sau giữ nguyên.
const VUNG_MO = 2500;
const TU_DUNG = String.raw`(?:See|Cf|Accord|Also|The|This|That|These|Those|In|On|For|By|From|To|At|As|Of|And|Or|A|An|We|You|Your|Our|It|Its|Per|With|Since|When|Please|Pursuant|Customs|CBP|U\.S|United|National|Harmonized)\b(?![&'’-])`;
const TU_HOA = String.raw`(?!(?:Inc|INC|Ltd|LTD|Corp|CORP|Co|CO|LLC|LLP|GMBH|GmbH)\b|(?:NY|HQ)\s+[A-Z]?\d|[A-Z]{1,2}\d{4,}\b)(?:[A-Z]|[a-z]{1,3}(?=[A-Z]))[\w&'’/®™-]*(?:\.[A-Z][\w&'’/®™-]*)*(?:(?<=\b[A-Z]|\b(?:Mfg|Ag|Intl|Intrl|Bros|Int|Mfrs|Assn|Inds?|Mach|Eng|Elec|Prods?|Labs?))\.(?=\s+(?:[A-Z]|and\b|&)|,))?`; // "J.M.", "R." (tên viết tắt), "U.S., Inc."
const TEN_CTY = String.raw`(?<![\w&'’-])(?!${TU_DUNG})${TU_HOA}(?:\s+(?:(?:of(?:\s+the)?|and|de|du|la|y|&)\s+)?(?!(?:The|This|In|We|You|Your|It|A|An|CBP)\b|Customs\s+and\s+Border)${TU_HOA}|\s*\((?:U\.?S\.?A?\.?|[A-Z][A-Za-z]{1,14})\)){0,8}`; // "IFL (US) Inc.", "Industries (Canada) Inc." // "counsel for Briggs and CBP" không nuốt "and CBP"; "Zisser Customs Law Group" vẫn là tên
const HAU_TO_CTY = String.raw`(?:,?\s+(?:&\s+)?(?:Inc|INC|LLC|L\.L\.C|LLP|L\.L\.P|PLLC|Ltd|LTD|Corp|CORP|Co|CO|GmbH|GMBH|S\.A\.S|S\.A|S\.p\.A|B\.V|N\.V|P\.C|P\.A|L\.P|LP|PA|PC|AG|SA|SAS|Srl|S\.r\.l|KG|Pty|Pte|s\.r\.o|a\.s|Limited|LIMITED|Company|Corporation|Incorporated)(?![\w-])\.?){1,3}`; // "Co., Inc.", "Co. Ltd.", "& Co., Inc."
const HAU_TO_HEP = String.raw`(?:,?\s+(?:&\s+)?(?:Co|CO)\.?)?(?:,?\s+(?:Inc|INC|LLC|L\.L\.C|Ltd|LTD|Corp|CORP|GmbH|GMBH|S\.A\.S|S\.p\.A|B\.V|N\.V|Pte|Pty|L\.P|Limited|LIMITED|Corporation|Incorporated)(?![\w-])\.?){1,2}`; // không có Co/Company (dễ trùng tên hàng)
const HAU_TO_LUAT = String.raw`(?:,?\s+(?:LLP|L\.L\.P|PLLC)|,\s*(?:P\.C|P\.A))\b\.?`; // "X, P.C." mới là hãng luật ("the P.C. Gizmo", "S.P.A." thì không)
const CTY_ME = String.raw`(?:,\s+(?:a|an)\s+(?:wholly[- ]owned\s+)?(?:[Ss]ubsidiary|[Dd]ivision|[Aa]ffiliate)\s+of\s+(?:the\s+)?${TU_HOA}(?:\s+${TU_HOA}){0,5}(?:${HAU_TO_CTY})?)?`;
const NGOAC = String.raw`(?:,?\s*\([^()]{1,40}\))?`;
const MOT_TEN = String.raw`(?:\[bên xin\](?:[^.;\[\]]{1,30}?\[bên xin\])*(?:${HAU_TO_CTY})?(?:,?\s+(?:subsidiary|affiliate|division|parent)(?:\s+company)?,?\s+${TEN_CTY}(?:${HAU_TO_CTY})?)?|${TEN_CTY}\s+of\s+\[(?:bên xin|tên)\]|\[tên\](?:,?\s+of\s+${TEN_CTY}(?:${HAU_TO_CTY})?)?|${TEN_CTY}(?:,\s*${TU_HOA}){1,6}(?:,?\s*(?:&|and)\s+${TEN_CTY})?${HAU_TO_CTY}|${TEN_CTY}(?:${HAU_TO_CTY})?)(?:,?\s+(?:dba|DBA|d\/b\/a)\s+${TEN_CTY}(?:${HAU_TO_CTY})?)?${CTY_ME}${NGOAC}`; // "Sandler, Travis & Rosenberg, P.A."
const CUM_TEN = String.raw`,?\s*(?:(?:your|their|its|the)\s+(?:clients?|customers?|company|principal|subsidiary|affiliate|parent(?:\s+company)?),?\s+)?${MOT_TEN}(?:(?:,\s*|\s+)(?:and|&)\s+(?:\[bên xin\]|${TEN_CTY}${HAU_TO_CTY}))*(?:\s+or\s+\(?[“"][^”"]{1,20}[”"]\)?)?`; // "[bên xin] or “Requestor”)" (ngoặc mở đã bị che)
const RE_CUM_TEN = new RegExp(CUM_TEN, 'y');
const RE_MOC_MENH_DE = /,?\s*\b(?:(?:[Oo]n\s+the\s+|[Oo]n\s+|[Oo]f\s+)?[Bb]ehalf\s+(?:of|on)\b|[Oo]n\s+behalf(?=,)|[Ff]or\s+your\s+clients?\b|[Ff]or(?=\s+[A-Z](?:[^;.]|\.(?=(?<=(?<![\w])[A-Z]\.)|(?!\s+[A-Z]))){1,100}?,?\s+you\s+(?:have\s+)?request))/g; // không vượt qua hết câu // "…dated X, for Givaudan Fragrances, you requested"
// Sau tên còn chuỗi đồng vị chỉ gồm tên riêng + từ nối ("…, importer, David P. Reichwein, dba – DPR, Inc., you requested"): bỏ tiếp tới chỗ
// câu chuyển ý nếu trong ≤160 ký tự chỉ có chữ thường thuộc CHU_DONG_VI (không nuốt câu mô tả hàng — câu đó có chữ thường khác).
const RE_HET_MENH_DE = /,?\s+(?:you\b|requesting\b|requested\b|contesting\b|in\s+which\b|regarding\b|concerning\b|seeking\b|asking\b|to\s+(?:request|determine|obtain)\b)/g;
const CHU_DONG_VI = new Set(['bên', 'xin', 'tên', 'importer', 'importers', 'dba', 'd/b/a', 'c/o', 'a/k/a', 'subsidiary', 'of', 'and', 'the', 'a', 'an', 'its', 'their', 'your', 'client', 'clients', 'customer', 'company', 'division', 'affiliate', 'parent', 'doing', 'business', 'as', 'on', 'behalf', 'for', 'by', 'or', 'agent', 'broker', 'counsel', 'prospective', 'record']);
function noiDongVi(s, den) {
  RE_HET_MENH_DE.lastIndex = den; const h = RE_HET_MENH_DE.exec(s);
  if (!h || h.index - den > 160) return den;
  const doan = s.slice(den, h.index);
  if (/[.;:]\s+[A-Z]/.test(doan.replace(/\b[A-Z]\./g, 'X'))) return den; // có hết câu ở giữa
  const thuong = doan.match(/(?<!\p{L})\p{Ll}[\p{Ll}/.]*/gu) || [];
  return thuong.every((w) => CHU_DONG_VI.has(w.replace(/\.$/, ''))) ? h.index : den;
}
const RE_CAU_MOI_GIOI = /\bsubmitted\s+by\b[^;]{0,120}?\bcustoms\s+broker\b/gi; // "Samples were submitted by <Tên> of <Công ty>, customs broker."
// "<động từ> (on <ngày>,) by|to <Tên>" → giữ động từ + ngày. "classification/binding ruling for <Tên có hậu tố>" → "… ruling".
const KHONG_PHAI_TEN = String.raw`(?!you\b|the\b|U\.S\.|CBP\b|Customs\b|National\b|this\b|our\b|us\b|mail\b|email\b|e-mail\b|fax\b|Headquarters\b|Regulations\b|(?:HQ|NY|Memorandum|Protestant|Importer|Requestor|Petitioner|Applicant|Legal|Part|Sample|Model|Note|Section|Chapter|Heading|Subheading|Explanatory|General(?=\s+(?:Notes?|Rules?|Interpretative|Explanatory|Counsel|Services|Accounting|Headnotes?|Statistical|Agreement|Administration)\b)|Government|President|Presidential|Executive|Public|Pub|Congress|Office|Department|Commission|Court|Federal|State|Act|Port)\b|(?:[A-Z][\w&-]*\s+){0,3}Centers?\s+(?:of|for)\b)`;
const RE_TEN_SAU_MOC = new RegExp(String.raw`\b((?:submitted|filed|amended|initiated|requested|request|provided|prepared|sent|forwarded|represented)(?:\s+(?:on\s+)?[A-Z][a-z]+\s+\d{1,2},\s+\d{4},?)?)\s+by\s+(?:the\s+(?:law\s+)?firm\s+of\s+)?(?:(?<!(?:amended|provided|prepared|sent|forwarded|represented)\b[^.]{0,30})[Tt]he\s+(?=[A-Z]))?${KHONG_PHAI_TEN}${CUM_TEN}`
  + String.raw`|\b(issued)(?:\s+on\s+behalf\s+of\s+\[bên xin\])?\s+(?:to\s+(?:The\s+(?=[A-Z]))?${KHONG_PHAI_TEN}${CUM_TEN}|${KHONG_PHAI_TEN}${TEN_CTY}${HAU_TO_CTY}(?=\s+(?:New\s+York|Headquarters)\s+Ruling\b))`
  + String.raw`|\b((?:classification|binding)\s+ruling)\s+for\s+(?:your\s+(?:company|customer|client),?\s+${MOT_TEN}|${TEN_CTY}${HAU_TO_CTY}${CTY_ME}${NGOAC})`, 'g');
const RE_DAI_DIEN = new RegExp(String.raw`\b((?:the\s+)?law\s+firm(?:\s+of)?|[Ll]aw\s+[Oo]ffices?\s+of|[Cc]ounsel\s+(?:for|to)(?!\s+(?:the\s+)?(?:[Pp]rotestant|[Ii]mporter|[Rr]equestor|[Pp]etitioner|[Pp]laintiff|[Aa]pplicant)\b)|counsel(?:\s+of\s+record)?|[Cc]ustoms\s+broker|freight\s+forwarder|(?:prospective\s+)?importer(?:\s+of\s+(?:record|the\s+subject\s+merchandise))?|[Aa]t\s+the\s+(?:request|behest|bequest)\s+of|[Aa]ttorneys?\s+(?:for|representing)|(?:tele)?conference\s+with(?:\s+you\s+and)?|meeting\s+with(?:\s+you\s+and)?|met\s+with(?:\s+you\s+and)?|representatives?\s+from|(?<=\b(?:a|and|with|the)\s)representatives?\s+of)(,?\s+|\s*\()(?!you\b|the\b|U\.S\.|(?:CBP|Counsel|NCSD|National|Headquarters|HQ|members?|staff|our|us|its|their|this|[Pp]rotestant|[Rr]equestor|[Ii]mporter|[Pp]etitioner|FDA|USDA|EPA|FCC|CPSC|FTC|NHTSA|ITC|USTR|WCO|EU|UN|ISO|ASTM|ANSI|DOT|DOE|DHS|OEM)\b)(?:${TEN_CTY}(?:,\s*${TU_HOA}){0,6}(?:,?\s*(?:&|and)\s+${TEN_CTY})?(?:${HAU_TO_CTY})?)(\)?)`, 'g');
const RE_HANG_LUAT = new RegExp(String.raw`(?<!\bv\.\s)${TEN_CTY}(?:,\s*${TU_HOA}){0,6}(?:,?\s*(?:&|and)\s+${TEN_CTY})?${HAU_TO_LUAT}(?![.,]*\s*v\.\s)`, 'g'); // không đụng tên án lệ "X v. United States"
const RE_CTY_HAU_TO = new RegExp(String.raw`(?<!\bv\.\s)${TEN_CTY}(?:,?\s*&\s*${TEN_CTY})?${HAU_TO_HEP}(?!,?\s*(?:Inc|Ltd|Corp)\b)(?![.,]*\s*v\.\s)${CTY_ME}`, 'g'); // không đụng tên án lệ "Texas Instruments Inc. v. United States"
const RE_NGOAC_LUAT = /\(([^()]{2,80}?),?\s+(?:LLP|L\.L\.P\.|P\.C\.|P\.A\.|PLLC|LLC|Inc\.?|Ltd\.?|Corp\.?)\)/g;
const RE_DINH_NOI_O = /(?<=[\w\]]\.)[A-Z][^.]{0,80}?,\s+located\s+(?:in|at)\s+[^.]{0,80}\.\s*/g; // "ruling.Gumi…, located in -Si, South Korea."
// "C.H. Robinson International Inc. filed Protest …" (cả thư): công ty có hậu tố ngay trước động từ nộp đơn là bên xin / đại diện.
const RE_CTY_CHU_THUONG = new RegExp(String.raw`(?<=\b(?:supplier|manufacturer|exporter|seller|vendor|factory)\s+is\s|\b(?:supplied|manufactured|produced|made|sold|exported|imported)\s+by\s|\bpurchased\s+from\s)[A-Z][\w&'’-]*(?:\s+[A-Za-z][\w&'’-]*){0,3}${HAU_TO_HEP}${CTY_ME}`, 'g'); // N058603; kèm ", a wholly-owned subsidiary of <Cty mẹ>" (N044600)
const RE_BO_PHAN_CHU_THE = new RegExp(String.raw`(?<![\w&'’-])(?!${TU_DUNG}|(?:CBP|NCSD|Customs|Court|Government|Commerce|Treasury)\b)[A-Z][\w&-]+['’]s\s+(?:[A-Z][\w&-]+\s+){1,3}(?:Group|Division|Unit|Department)(?=\s+(?:states|stated|claims|argues|asserts|contends|maintains|submitted|requested|notes|explains|indicates)\b)`, 'g'); // H297145
const RE_CTY_HANH_DONG = new RegExp(String.raw`${TEN_CTY}${HAU_TO_HEP}(?=\s+(?:filed|submitted|requested|protested)\b)`, 'g');
// Nhãn hàng "Distributed by Upfield US Inc," / "Imported by … LLC" (N325186): tên công ty có hậu tố trên nhãn là bên xin / nhà phân phối.
const RE_PHAN_PHOI = new RegExp(String.raw`(?<=\b(?:[Dd]istributed|[Ii]mported|[Mm]arketed|DISTRIBUTED|IMPORTED)\s+(?:by|for|BY|FOR):?\s+)${TEN_CTY}${HAU_TO_HEP}`, 'g');
const RE_HAU_TO_MO_COI = /(?<=[.!?\u2063]\s*)(?<!\b[A-Za-z]\.)(?:(?:Inc|LLC|Ltd|Corp|A\.S|S\.A\.S|s\.r\.o|d\.o\.o)\b\.?\s*(?:\([^()]{1,40}\)\s*)?(?=[A-Za-z])|(?:KG|AG|GmbH|L\.P|S\.A\.S|S\.A|A\.S|B\.V|N\.V|s\.r\.o|d\.o\.o|Inc|LLC|Ltd|Corp)\b\.?\s*\((?:hereinafter,?\s*)?[“"][A-Z][^()]{0,60}\)\.?\s*)/g; // "…2017. Inc. The ruling…", "<RE>⁣ Inc. (“Droplette”) requesting…"
// Giữ dấu chấm hết câu khi phần bị thay kết thúc bằng "." và câu sau viết hoa.
function giuCham(x, sau) { return /\.$/.test(x) && (!sau.trim() || /^\s+[A-Z]/.test(sau)); }
function thayTrongVung(s, tu, den, re, thay) {
  let dem = 0;
  const giua = s.slice(tu, den).replace(re, (...a) => { const r = thay(...a); if (r !== a[0]) dem += 1; return r; });
  return { ra: s.slice(0, tu) + giua + s.slice(den), dem };
}
// Lõi tên để che lại chỗ nhắc sau trong thân thư ("At the request of Health Green, …" … "which Health Green markets as …"): bỏ hậu tố,
// ngoặc; chỉ học tên từ mốc CHẮC là bên xin / người đại diện ("At the request of", "importer", "broker", "counsel", hãng luật) và từ 2 chữ
// viết hoa trở lên. KHÔNG học tên công ty có hậu tố / sau "issued to" (thường trùng thương hiệu: "Rolls Royce A250 Engine", "the Shinola 705").
const RE_HAU_TO_DUOI = new RegExp(String.raw`(?:${HAU_TO_CTY}).*$|,\s+(?:a|an)\s+(?:wholly|subsidiary|division|affiliate).*$|\s*,?\s*\(.*$`);
const RE_VAI_TRO = /^(?:[Cc]ounsel|[Rr]equester|[Pp]rotestants?|[Rr]equestor|[Pp]etitioner|[Ii]mporter|[Aa]pplicant|[Cc]ompany|[Cc]lient|[Ss]urety|AFR|IA|SOM|HTSUS|CBP|NY|HQ|CIT|CAFC|GRI|ENs?|USA|US)$/;
// Ngoặc chỉ nơi chốn trong tên ("Pearl Machine (Thailand) Co., Ltd.", "Oil Search (Alaska)", "Wanhua Chemical (America)") KHÔNG phải tên gọi tắt.
const DIA_DANH = new RegExp(`^(?:USA?|U\\.S\\.A?\\.?|America|North America|Americas|Asia|Europe|EU|Africa|Canada|Mexico|China|PRC|Hong Kong|HK|Taiwan|Japan|Korea|South Korea|Singapore|Malaysia|Thailand|Vietnam|Viet Nam|Indonesia|Philippines|India|Pakistan|Bangladesh|Sri Lanka|Cambodia|Australia|New Zealand|Germany|France|Italy|Spain|Portugal|Netherlands|Holland|Belgium|Switzerland|Austria|Sweden|Norway|Denmark|Finland|Poland|Ireland|UK|U\\.K\\.|England|Britain|Great Britain|Scotland|Turkey|Israel|Brazil|Argentina|Chile|Colombia|Peru|Shanghai|Shenzhen|Guangzhou|Beijing|Ningbo|Xiamen|Dongguan|Suzhou|Tianjin|Qingdao|Hangzhou|International|Global|Holdings?|Group|Europe|Pacific|Hawaii|Alaska|Puerto Rico|Guam|${TEN_BANG})$`);
// Tên tắt ĐẶT RÕ trong thư ("(“MHW”)", "(NOV)", "referred to as “GGH”", họp với "MPS"): viết tắt toàn chữ hoa luôn che; tên thường chỉ che khi là chủ thể.
function themTat(t0, ten, chuThe) { const t = String(t0).replace(/,?\s+(?:Inc|LLC|Ltd|Corp|Co)\.?$/, ''); ten.add(t); if (/\s/.test(t) && /[a-z]s$/.test(t)) ten.add(t.slice(0, -1)); if (!chuThe) return; if (/^[A-Z0-9&-]{3,}$/.test(t)) chuThe.delete(t); else chuThe.add(t); } // "U.S. Weights" → cả "U.S. Weight website"
function laTenTat(t) { return Boolean(t) && t.length >= 3 && !RE_VAI_TRO.test(t) && !DIA_DANH.test(t) && !/\d{3,}/.test(t); } // không nhận mã hàng "(PT00978689-D)"
const RE_TEN_TAT = /\(\s*(?:hereinafter,?\s*)?(?:[“"]([A-Z][^”"]{1,29})[”"]|([A-Z][\w&'’.-]{1,29})\s*\))/g; // "(“Coway”)", "(Coway)"
// "counsel for <Tên>" / "<Tên> (“Requestor”)" chắc chắn là bên xin: nhận cả tên 1 chữ (≥ 4 ký tự: "Overgaard", "Jammy"; hoặc 3 chữ hoa "ENS").
function loiTen(x, motChu = false) {
  const t = String(x || '').replace(/^(?:the\s+(?:law\s+)?firm\s+of\s+|The\s+|(?:your|their|its|the)\s+(?:clients?|customers?|company|principal),?\s+)/, '').replace(RE_HAU_TO_DUOI, '').replace(/[\s,.;:]+$/, '').trim();
  if (/\[/.test(t) || RE_VAI_TRO.test(t) || /^(?:FDA|USDA|EPA|FCC|CPSC|FTC|NHTSA|ITC|USTR|WCO|EU|UN|ISO|ASTM|ANSI|DOT|DOE|DHS|OEM|CBP|NCSD)$/.test(t)) return '';
  const tu = t.split(/\s+/).filter((w) => /^[A-Z&]/.test(w));
  if (tu.length >= 2) return t.length >= 6 ? t : '';
  return motChu && tu.length === 1 && /^[A-Z][\w&'’-]+$/.test(t) && (t.length >= 4 || /^[A-Z]{3}$/.test(t)) ? t : ''; // "ENS", "NOV" (viết tắt 3 chữ hoa)
}
// "<Tên> (“Requestor”)" / "(“Protestant”)" — tên bên xin đứng ngay trước vai trò trong ngoặc (H337896).
const RE_YEU_CAU = new RegExp(String.raw`(?<!\bv\.\s)${TEN_CTY}(?:${HAU_TO_CTY})?(?=\s*\(\s*[“"](?:[Rr]equestor|[Pp]rotestant|[Pp]etitioner)[”"]\s*(?:\)|or\b))`, 'g');
// Tên ≥ 3 chữ ("Vantage Vehicle Group") → chữ đầu là tên gọi tắt hay dùng trong thân thư ("Vantage’s mini trucks", "Vantage contends"):
// chỉ che khi đứng như chủ thể; bỏ chữ đầu chung chung ("General Motors Company" không học "General").
const CHU_DAU_CHUNG = /^(?:General|National|American|United|International|Global|Universal|Pacific|Atlantic|Western|Eastern|Northern|Southern|Royal|Standard|Premier|First|New|Great|North|South|East|West|Central|Advanced|Applied|Allied|Continental|Federal|Southwest|Northwest|Southeast|Northeast)$/;
// Người nhập trong "concerning importations made by Tecumseh Products Company (TPC)" là bên xin: chữ đầu tên ("Tecumseh describes …") che khi là chủ thể (H250636).
function hocChuDauNguoiNhap(x, ten, chuThe) {
  const d = String(x).trim().split(/\s+/)[0];
  if (d.length >= 5 && /^[A-Z][\w&'’-]+$/.test(d) && !CHU_DAU_CHUNG.test(d) && !DIA_DANH.test(d) && !RE_VAI_TRO.test(d)) { ten.add(d); chuThe.add(d); }
}
function themChuDau(l, ten, chuThe) {
  const tu = String(l).split(/\s+/); if (tu.length < 3) return;
  const d = tu[0]; if (d.length >= 5 && /^[A-Z][\w&'’-]+$/.test(d) && !CHU_DAU_CHUNG.test(d) && !RE_VAI_TRO.test(d)) { ten.add(d); chuThe.add(d); }
  if (/^[A-Z]/.test(tu[1])) { const hai = tu.slice(0, 2).join(' '); ten.add(hai); chuThe.add(hai); } // the two Vantage Vehicle mini truck models (H299177)
}
// "<Công ty có hậu tố>(’s) (“<Tên tắt>”)" — bên được đặt tên gọi tắt trong thư là đương sự (H328086 "Hornady Manufacturing Company’s (“Hornady”)",
// H307939 "Thoma-Sea Marine Constructors, LLC (Thoma-Sea)"): che tên, học tên tắt (chỉ che chỗ nhắc lại khi là chủ thể).
const HAU_TO_CHAC = String.raw`(?:,?\s+(?:&\s+)?(?:Inc|INC|LLC|L\.L\.C|LLP|Ltd|LTD|Corp|CORP|Co|CO|GmbH|GMBH|S\.A|S\.p\.A|B\.V|N\.V|L\.P|Pte|Pty|Limited|LIMITED|Company|Corporation|Incorporated)(?![\w-])\.?){1,3}`;
const RE_CTY_TEN_TAT = new RegExp(String.raw`(?<!\bv\.\s)${TEN_CTY}${HAU_TO_CHAC}(['’]s)?(?=\s*\(\s*(?:hereinafter,?\s*)?[“"]?[A-Z][\w&'’.-]{1,29}[”"]?\s*\))`, 'g');
const RE_NGOAC_TAT = /^\s*\(\s*(?:hereinafter,?\s*)?[“"]?([A-Z][\w&'’.-]{1,29})[”"]?\s*\)/;
export function boTenSauMoc(van, giuDau = 0) {
  let s = String(van || ''); let dem = 0; const ten = new Set(); const chuThe = new Set();
  const vung = () => Math.min(s.length, giuDau + VUNG_MO);
  const buoc = (tu, den, re, thay) => { const r = thayTrongVung(s, tu, den, re, thay); s = r.ra; dem += r.dem; };
  const hoc = (x, motChu = false, dauChu = false) => {
    for (const y of [x, String(x || '').split(/\s+of\s+/)[0]]) { const l = loiTen(y, motChu); if (l) { ten.add(l); if (dauChu) themChuDau(l, ten, chuThe); } }
    for (const m of String(x || '').matchAll(RE_TEN_TAT)) { const t = m[1] || m[2]; if (laTenTat(t)) themTat(t, ten, null); } // tên tắt "(“Coway”)", "(“FOH Inc.” …)" → "FOH"
  }; // "LA Lucky of California" → cả "LA Lucky"
  buoc(giuDau, vung(), RE_TEN_SAU_MOC, (x, a, b, c, o, toan) => { if (!(a && /^(?:submitted|filed|initiated|request)/.test(a))) for (const m of x.matchAll(RE_TEN_TAT)) { const t = m[1] || m[2]; if (laTenTat(t)) ten.add(t); }
    if (a && /^(?:submitted|filed|initiated|request)/.test(a)) hoc(x.slice(a.length).replace(/^\s*by\s+(?:the\s+(?:law\s+)?firm\s+of\s+)?(?:[Tt]he\s+)?/, '')); return `${a || b || c}${giuCham(x, toan.slice(o + x.length)) ? '.' : ''}`; });
  buoc(giuDau, s.length, RE_YEU_CAU, (x) => { hoc(x, true); return '[bên xin]'; });
  buoc(giuDau, s.length, RE_DAI_DIEN, (x, moc, noi, dong, o, toan) => {
    // "họp / hội đàm với <Tên>": học tên nhưng chỉ che chỗ nhắc lại khi tên đứng như chủ thể ("to Destaco notifying"), không che tên hàng
    if (/^(?:(?:tele)?conference|meeting|met|representatives?\s+of)\b/.test(moc)) { const l = loiTen(x.slice(moc.length + noi.length, x.length - dong.length), true); if (l) themTat(l, ten, chuThe); } else if (!/^representatives?\b/.test(moc)) hoc(x.slice(moc.length + noi.length, x.length - dong.length), /^(?:[Cc]ounsel\s+(?:for|to)|[Aa]ttorneys?|importer\s+of\s+the)/.test(moc), /^[Aa]ttorneys?/.test(moc)); return `${moc}${noi}[bên xin]${dong}${!dong && giuCham(x, toan.slice(o + x.length)) ? '.' : ''}`; });
  buoc(giuDau, s.length, RE_NGOAC_LUAT, () => '([bên xin])');
  buoc(giuDau, s.length, RE_HANG_LUAT, (x, o, toan) => { hoc(x); return `[bên xin]${giuCham(x, toan.slice(o + x.length)) ? '.' : ''}`; });
  buoc(giuDau, vung(), RE_CTY_TEN_TAT, (x, so, o, toan) => { const m = RE_NGOAC_TAT.exec(toan.slice(o + x.length));
    if (!m || /\d{3,}/.test(m[1]) || /\s(?:Co|CO)$/.test(x.replace(/['’]s$/, ''))) return x; // "Manual Tonneau Co (PT00978689-D)": "Co" cụt của "Cover", ngoặc là mã hàng
    // ngoặc nơi chốn ("Njord Gear Co. (Canada)") vẫn che tên công ty, chỉ không học "Canada" làm tên tắt
    if (m && laTenTat(m[1])) themTat(m[1], ten, chuThe); hoc(x.replace(/['’]s$/, '')); if (/\bimportations?\s+(?:made\s+)?by\s$/.test(toan.slice(Math.max(0, o - 30), o))) hocChuDauNguoiNhap(x, ten, chuThe); return `[bên xin]${so || ''}`; }); // người nhập "importations made by Tecumseh Products Company (TPC)" → học chữ đầu (H250636)
  s = s.replace(/\[bên xin\](['’]s)?\s*\(\s*(?:hereinafter,?\s*)?[“"]?([A-Z][\w&'’.-]{1,29})[”"]?\s*\)/g, (x, so, t) => (ten.has(t) && chuThe.has(t) ? `[bên xin]${so || ''}` : x)); // bỏ ngoặc tên tắt đã học
  buoc(giuDau, vung(), RE_CTY_CHU_THUONG, (x, o, toan) => { if (/\bimportations?\s+(?:made\s+)?by\s$/.test(toan.slice(Math.max(0, o - 30), o))) hocChuDauNguoiNhap(x, ten, chuThe); return `[bên xin]${giuCham(x, toan.slice(o + x.length)) ? '.' : ''}`; }); // giữ dấu chấm hết câu (N279747)
  buoc(giuDau, vung(), RE_CTY_HAU_TO, (x, o, toan) => { return `[bên xin]${giuCham(x, toan.slice(o + x.length)) ? '.' : ''}`; });
  buoc(giuDau, vung(), RE_DINH_NOI_O, () => '');
  buoc(Math.max(0, giuDau - 1), vung(), RE_HAU_TO_MO_COI, (x) => { for (const m of x.matchAll(/[“"]([A-Z][^”"]{1,29})[”"]/g)) if (laTenTat(m[1])) themTat(m[1], ten, chuThe); return ''; }); // từ dấu hết tiêu đề (lookbehind thấy được)
  buoc(giuDau, s.length, RE_CTY_HANH_DONG, (x) => { hoc(x); return '[bên xin]'; });
  buoc(giuDau, s.length, RE_PHAN_PHOI, () => '[bên xin]');
  buoc(giuDau, s.length, RE_BO_PHAN_CHU_THE, () => '[bên xin]');
  const r = cheTenDaHoc(s, giuDau, ten, chuThe); s = r.ra; dem += r.dem;
  return { ra: s, dem, ten: [...ten] };
}
// Che lại chỗ nhắc tên đã học ở cả thân thư (không đụng tên án lệ "<Tên> v. United States").
function cheTenDaHoc(van, giuDau, ten, chuThe = new Set()) {
  let s = van; let dem = 0;
  for (const t of [...ten].sort((p, q) => q.length - p.length)) {
    // Tên MỘT chữ (tên gọi tắt, "Overgaard", "Wacom") thường trùng thương hiệu: chỉ che khi đứng như CHỦ THỂ (sau là động từ thường,
    // sở hữu "’s", dấu câu) — giữ khi là tên hàng ("the Wacom model KP1302", "“Wacom Intuos4 Inking Pen”", "Coway Premium Bidet").
    const motChu = (!/\s/.test(t) && !/^[A-Z0-9&]{3,}$/.test(t)) || chuThe.has(t); // viết tắt toàn chữ hoa (GENEWIZ, CPI, ENS) luôn che, trừ khi chỉ cho che chủ thể
    const truoc = motChu ? String.raw`(?<!\b(?:the|a|an|The|A|An)\s)(?<![“"])` : '';
    const sau = motChu ? String.raw`(?=['’]s\b|\s+(?!(?:model|brand|series|line|product|style)s?\b)[a-z]|\s+[“"][a-z]|\s+(?:Inc|LLC|Ltd|Corp|GmbH|AG|KG)\b|\s*[,.;:)\]”"]|$)` : ''; // "[Pernod Ricard] has been" (H305744), "[Caudill] can" (H261313)
    const thoat = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mau = motChu && !/\s/.test(t) && /[a-z][A-Z]/.test(t) ? thoat.replace(/[A-Za-z]/g, (c) => `[${c.toUpperCase()}${c.toLowerCase()}]`) : thoat; // "InnoLux" ↔ "Innolux" (H303926) — chỉ tên viết hoa lẫn, không đụng "precision", "beads"
    const re = new RegExp(String.raw`${truoc}(?<![\w-])${mau}(?![\w-])(?!\s+(?:model|brand|series|line)s?\b)${sau}(?!(?:,?\s+(?:Inc|LLC|Ltd|Corp|Co)\b\.?)?,?\s*v\.\s)`, 'g');
    const r = thayTrongVung(s, giuDau, s.length, re, () => '[bên xin]'); s = r.ra; dem += r.dem;
    if (motChu) { // "On the Vecoplan website", "Vecoplan product literature indicates" (H300870): việc / tài liệu của đương sự, không phải tên hàng
      const re2 = new RegExp(String.raw`(?<![\w-])(?<![“"]\s?)${mau}(?![\w-])(?=['’]s\b|\s+(?:web\s?site|webpage|submission|request|letter|counsel|argument|position|protest|invoices?|entries|documentation|catalog(?:ue)?|brochure|product\s+literature|literature|marketing\s+materials?)\b)`, 'g'); // sở hữu "’s" luôn là đương sự, kể cả sau "the" ("the Pentair’s XTV")
      const r2 = thayTrongVung(s, giuDau, s.length, re2, () => '[bên xin]'); s = r2.ra; dem += r2.dem;
    }
  }
  return { ra: s, dem };
}
// Tên trong cụm "on behalf of …" đã bỏ: học tên từ 2 chữ viết hoa hoặc viết tắt toàn chữ hoa ("your subsidiary, GENEWIZ" → "in a GENEWIZ lab").
const RE_DOAN_TEN = /(?<![\w\]])[A-Z][\w&'’-]*(?:\s+(?:(?:of|and|&)\s+)?[A-Z][\w&'’-]*)*/g;
function hocTuCum(cum, ten, chuThe) {
  for (const g of String(cum).matchAll(/\(([^()]{1,80})\)/g)) for (const m of g[1].matchAll(/[“"]([A-Z][^”"]{1,29})[”"]/g)) if (laTenTat(m[1])) themTat(m[1], ten, chuThe); // "(“Protestant” or “Boxwell”)"
  for (const m of String(cum).matchAll(RE_TEN_TAT)) { const t = m[1] || m[2]; if (laTenTat(t)) themTat(t, ten, chuThe); } // "(Thoma-Sea)", "(NOV)", "(“Beads” or …)"
  for (const m of String(cum).replace(/\[(?:bên xin|tên)\]/g, ' ').matchAll(RE_DOAN_TEN)) {
    const l = loiTen(m[0], /^[A-Z][A-Z0-9&-]{3,}$/.test(m[0])); if (l && !/^(?:Inc|LLC|Ltd|Corp|Co|Company|Corporation)$/.test(l)) { ten.add(l); const tu = l.split(/\s+/); if (chuThe && tu.length >= 3) { const dau = tu.slice(0, 2).join(' '); ten.add(dau); chuThe.add(dau); } } // "Mauna Kea Technologies" → cả "Mauna Kea’s letter" (chỉ khi đứng như chủ thể)
  }
}
export function boCauBenXin(van, giuDau = 0, tenBenXin = []) {
  let s = String(van || ''); let dem = 0; let tu = 0; const tenCum = new Set(); const chuTheCum = new Set(); const soHuuCum = new Set();
  for (const x of tenBenXin) { const l = loiTen(String(x).replace(/\s*\(.*$/, ''), true); if (l && !/\s/.test(l)) { tenCum.add(l); chuTheCum.add(l); } else if (l) { const d = l.split(/\s+/)[0]; if (d.length >= 4 && /^[A-Z][\w&-]+$/.test(d) && !CHU_DAU_CHUNG.test(d) && !DIA_DANH.test(d) && !RE_VAI_TRO.test(d)) soHuuCum.add(d); } } // "Pentair Technical Solutions" → chỉ che "Pentair’s" (sở hữu) // "containers imported by Boxwell under" (H324644)
  for (const x of tenBenXin) for (const m of String(x).matchAll(RE_TEN_TAT)) { const t = m[1] || m[2]; if (laTenTat(t)) themTat(t, tenCum, chuTheCum); } // tên tắt trong ngoặc của tên cheBenXin đã bỏ (H307939)
  for (const x of tenBenXin) for (const g of String(x).matchAll(/\(([^()]{1,80})\)/g)) for (const m of g[1].matchAll(/[“"]([A-Z][^”"]{1,29})[”"]/g)) if (laTenTat(m[1])) themTat(m[1], tenCum, chuTheCum); // "(“Protestant” or “Pernod Ricard”)"
  for (let vong = 0; vong < 50; vong += 1) {
    RE_CAU_MOI_GIOI.lastIndex = giuDau; const m = RE_CAU_MOI_GIOI.exec(s); if (!m || m.index > giuDau + VUNG_MO) break;
    const a = Math.max(dauCau(s, m.index), Math.min(giuDau, m.index));
    const sau = /^[^.]{0,3}\./.exec(s.slice(m.index + m[0].length)); // "…, customs broker." hết câu ngay (câu sau có thể mở bằng "[tên]")
    const b = sau ? m.index + m[0].length + sau[0].length : ketCau(s, m.index + m[0].length);
    if (a >= m.index) break;
    s = `${s.slice(0, a).trimEnd()} ${s.slice(b).trimStart()}`.trim(); dem += 1;
  }
  const t = boTenSauMoc(s, giuDau); s = t.ra; dem += t.dem;
  const daHoc = new Set(t.ten || []);

  for (let vong = 0; vong < 200; vong += 1) {
    RE_MOC_MENH_DE.lastIndex = Math.max(tu, giuDau); const m = RE_MOC_MENH_DE.exec(s); if (!m || m.index > giuDau + VUNG_MO) break;
    const sauMoc = m.index + m[0].length;
    RE_CUM_TEN.lastIndex = sauMoc; const c = RE_CUM_TEN.exec(s);
    let den = c && c[0].trim().replace(/^,/, '').trim() ? sauMoc + c[0].length : -1;
    { // tên có chữ thường / viết tắt có chấm / hậu tố ngoại kết thúc bằng hậu tố công ty, ngay sau mốc (≤ 10 chữ, ≤ 110 ký tự, không qua câu mới)
      const ht = /^(?:,?\s+(?:your\s+client,?\s+)?)((?:[\w&'’.-]+,?\s+){0,9}?(?:A\.S|S\.A\.S|S\.A|d\.o\.o|s\.r\.o|[Ii]nc|INC|LTD|[Ll]td|LLC|llc|L\.P|Corp|GmbH)\b\.?)(\s*\((?:hereinafter,?\s*)?[^()]{1,60}\))?(?=\s*(?:,|\.?\s+(?:you|We|You|The|In|This|For|Our)\b|\.?\s*$|\s+(?:on|regarding|concerning|and)\b))/.exec(s.slice(sauMoc));
      if (ht && ht[0].length <= 140 && !/\.\s+[A-Z][a-z]+\s+[a-z]/.test(ht[1]) && /^[A-Za-z]/.test(ht[1]) && sauMoc + ht[0].length > den) { den = sauMoc + ht[0].length; hocTuCum(ht[0], tenCum, chuTheCum); }
    }
    if (den > 0) { // đuôi tên còn sót: "Beads by the Dozen (hereinafter, “Beads” or “requester”)" (H328217), "DHT. L.P. (NOV)" (H300198)
      const duoi = /^(?:\s+(?:by|for|in|on|at)\s+the\s+[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*){0,3}(?=\s*\(\s*(?:hereinafter|[“"]))|\.\s+(?:L\.P|L\.L\.C|S\.A|B\.V|N\.V)\.?)(\s*\((?:hereinafter,?\s*)?[^()]{1,50}\))?/.exec(s.slice(den));
      if (duoi) { den += duoi[0].length; hocTuCum(duoi[0], tenCum, chuTheCum); }
      if (c) hocTuCum(c[0], tenCum, chuTheCum); // nhánh "ht" có thể đặt den khi RE_CUM_TEN không khớp (mac-agy vòng 13)
    }
    if (den < 0) {
      // Không có tên viết hoa ngay sau mốc ("on behalf of your client, a manufacturer…"): bỏ tới hết chỗ che cuối cùng trong câu (≤160 ký tự).
      const doan = s.slice(m.index, Math.min(ketCau(s, sauMoc), m.index + 160)); const k = doan.lastIndexOf('[bên xin]');
      if (k >= 0) den = m.index + k + '[bên xin]'.length;
    }
    if (den < 0) { tu = m.index + 1; continue; }
    den = noiDongVi(s, den);
    const cham = giuCham(s.slice(m.index, den), s.slice(den)) ? '.' : '';
    s = `${s.slice(0, m.index)}${cham}${s.slice(den)}`.replace(/ {2,}/g, ' '); dem += 1; tu = m.index;
  }
  // CHỈ mảnh mồ côi đầu câu / ngay sau "submitted" (mệnh đề trước đã bị bỏ): "you submitted referred to as “GGH”).", "(“HTSUS”). referred to as “MHW”),"
  // — không đụng tên hàng "(collectively referred to as “Lip Pops®”)", "you referred to as “Jam Jar”".
  s = s.replace(/(?<=(?:\bsubmitted|\bfiled|\b(?:19|20)\d\d|\d+\.\d+|[.)])\s)(?:(?<=\b(?:submitted|filed)\s)\((?=hereinafter))?(?:hereinafter,?\s+)?(?:also\s+)?referred\s+to\s+(?:herein\s+)?as\s+[“"]([A-Za-z][^”"]{0,29})[”"]\)(?:\s(?![.,;]))?/g, (x, t) => { if (laTenTat(t)) themTat(t, tenCum, chuTheCum); dem += 1; return ''; }); // H287457, H294502
  s = s.replace(/\b(submitted|filed)\s+(?=[.,;])/g, '$1');
  s = s.replace(/(?<=\b(?:filed|submitted)\s+(?:on\s+)?[A-Z][a-z]+\s+\d{1,2},\s+\d{4}),(?=[.;])/g, ''); // "timely filed on April 6, 2015,." sau khi bỏ "by <Tên>" (H274679)
  { const r = cheTenDaHoc(s, giuDau, tenCum, chuTheCum); s = r.ra; dem += r.dem; }
  for (const d of soHuuCum) { const r = thayTrongVung(s, giuDau, s.length, new RegExp(String.raw`(?<![\w-])(?<![“"]\s?)${d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=['’]s\b)`, 'g'), () => '[bên xin]'); s = r.ra; dem += r.dem; }
  // "[bên xin] (d/b/a …)", "[bên xin] dba Robix", "[bên xin], d/b/a Trux Accessories of Laval, Quebec (“Trux”)" — ngoặc tên tắt để bước sau xử lý
  { const tm = new Set(); // tên thương mại sau "doing business as" từ 2 chữ: che cả chỗ nhắc lại ("issued by Caudill Sprouting", H261313)
    s = s.replace(/\[bên xin\],?\s*\(?(?:d\/b\/a|dba|DBA|(doing\s+business\s+as))\s+([A-Z][\w&'’.-]*(?:\s+(?:[A-Z][\w&'’.-]*|&|of|and))*)(?:,\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?(?=\s*\(|[,.;]))?\)?/g, (x, dba, t) => { if (dba && /\s[A-Z]/.test(t)) tm.add(t.replace(/\s+(?:of|and|&)$/, '')); return '[bên xin]'; });
    for (const t of tm) { const r = thayTrongVung(s, giuDau, s.length, new RegExp(String.raw`(?<![\w-])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\w-])`, 'g'), () => '[bên xin]'); s = r.ra; dem += r.dem; } }
  // "representatives of Oriental motors, [bên xin], Angelo Cabanban and John Wong" (N049638): tên công ty viết thường lẫn và người đi kèm
  s = s.replace(/(\brepresentatives?\s+of\s+)(?:(?:\[bên xin\]|[A-Z][\w&'’-]*)(?:\s+[\w&'’-]+){0,3},?\s+)?\[bên xin\](?:,\s+[A-Z][a-z'’-]+(?:\s+[A-Z]\.)?\s+[A-Z][a-z'’-]+(?:(?:,\s*|,?\s+and\s+)[A-Z][a-z'’-]+(?:\s+[A-Z]\.)?\s+[A-Z][a-z'’-]+){0,4}(?=[,.;]))?/g, '$1[bên xin]');
  // Tên gọi tắt của bên xin đặt trong ngoặc ngay sau chỗ che ("[bên xin] (“B&K”)", "(“Coway”)"): bỏ ngoặc, che mọi chỗ nhắc tên tắt (trừ vai trò).
  { const tat = new Set();
    // "Our client, CPI ([bên xin]) manufactures" → che CPI (chủ thể); "1- LEV ([bên xin]) Green noise barrier" → giữ LEV (tên hàng), bỏ ngoặc
    s = s.replace(/\b([A-Z][A-Z0-9&]{1,9})\s*\(\s*\[bên xin\]\s*\)(?=(\s+[A-Z0-9]|\s*[“"]?\s*[A-Z])?)/g, (x, a, hang) => { if (hang) return a; if (!RE_VAI_TRO.test(a)) tat.add(a); return '[bên xin]'; });
    s = s.replace(/\[bên xin\],?\s*\(\s*(?:hereinafter,?\s*)?(?:[“"]([^”"]{2,30})[”"]|([A-Z][\w&'’.-]{1,29}))(?:\s+or\s+[“"]([^”"]{2,30})[”"])?\s*\)/g, (x, a1, a2, b) => { const a = a1 || a2;
      for (const t of [a, b]) if (t && !RE_VAI_TRO.test(t) && !DIA_DANH.test(t) && /^[A-Z]/.test(t)) tat.add(t);
      const vai = [a, b].find((t) => t && /^(?:[Pp]rotestant|[Rr]equestor|[Pp]etitioner)$/.test(t));
      return vai ? `[bên xin] (“${vai}”)` : '[bên xin]';
    });
    const r = cheTenDaHoc(s, giuDau, tat, tat); s = r.ra; dem += r.dem; } // tên gọi tắt: chỉ che khi đứng như chủ thể
  // Dọn dấu sau khi bỏ tên: ",," / "[bên xin].)" / chỗ che dính chữ ("2007.[bên xin] you", "ruling.[bên xin]At").
  s = s.replace(/(?<=\S) +,/g, ',')
    .replace(/\[bên xin\],\s+\d+[\w-]*\s+(?:[A-Z][\w.]*\s+){1,4}(?:Road|Rd|Street|St|Avenue|Ave|Drive|Dr|Blvd|Boulevard|Lane|Ln|Way|Court|Ct|Parkway|Pkwy|Highway|Hwy)\b\.?(?:,\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?){0,2}/g, '[bên xin]') // địa chỉ sau chỗ che (N133158)
    .replace(/\bAttn\.?:?\s*\[tên\],?\s*(?:(?:Supervisory|Senior|National|Acting)\s+)*Import\s+Specialist\b[\s,.;:]*/g, '') // "Attn.: [tên], Import Specialist" (H295154)
    .replace(/,\s*,/g, ',').replace(/\b(filed|submitted|amended|initiated|issued),\s+(?=on\s+[A-Z][a-z]+\s+\d)/g, '$1 ').replace(/\[bên xin\]\.\)/g, '[bên xin])').replace(/\[bên xin\]\.,/g, '[bên xin],').replace(/\[\[bên xin\]\]/g, '[bên xin]').replace(/\[bên xin\]\s*\(\[bên xin\]\)/g, '[bên xin]').replace(/\b(?:United|National|American|General|International|Global|Universal)\s+(?=\[bên xin\])/g, '').replace(/(?<=[\w.])(?<!www\.)\[bên xin\]/g, ' [bên xin]').replace(/\[bên xin\](?=[A-Za-z])/g, '[bên xin] ');
  { const r = cheDiaChiSauBenXin(s); s = r.ra; dem += r.dem; } // địa chỉ lộ ra sau khi che tên (N003361, N325186)
  for (const x of tenCum) daHoc.add(x);
  return { ra: s, dem, ten: [...daHoc] };
}
// "[bên xin], LLP" / "[bên xin] Inc. manufactures" → bỏ hậu tố công ty còn sót sau chỗ che; giữ dấu chấm nếu đó là hết câu.
export function boHauToBenXin(van) {
  return String(van || '').replace(/\[bên xin\],?\s+(?:Inc|LLC|LLP|Ltd|Corp)\b(\.?)/g, (x, cham, o, toan) => { const sau = toan.slice(o + x.length); return `[bên xin]${cham && (!sau.trim() || /^\s+[A-Z]/.test(sau)) ? '.' : ''}`; });
}

// BẢO VỆ TÊN ÁN LỆ: "<Tên> v./V. United States" và "United States v. <Tên>" được cất đi (thay bằng mã giữ chỗ) TRƯỚC mọi bước che,
// trả lại SAU cùng — không phụ thuộc vùng 2.500 ký tự hay hoa/thường của "v." (mac-agy vòng 9: N330500, N108095, N255214, H343580).
const TU_AN = String.raw`(?:[A-Z][\w&'’.-]*[,;]?|&|and|of|de|for)`; // "Continental Arms Corp.; Gehrig, Hoban & Co., Inc. v. United States"
const RE_AN_LE = new RegExp(String.raw`(?<![\w&])(?:${TU_AN}\s+){0,12}[A-Z][\w&'’.-]*,?\s+[Vv]s?\.(?=,?\s*\d)|(?<![\w&])(?:${TU_AN}\s+){0,12}[A-Z][\w&'’.-]*,?\s+(?:[Vv]s?\.|versus)\s+(?:the\s+)?(?:United\s+States|U\.\s?S\.(?:A\.)?)|\bUnited\s+States\s+(?:[Vv]s?\.|versus)\s+[A-Z][\w&'’.-]*,?(?:\s+${TU_AN}){0,12}`, 'g');
export function baoVeAnLe(s) { const kho = []; const ra = String(s || '').replace(RE_AN_LE, (x) => { kho.push(x); return `\uE000${kho.length - 1}\uE001`; }); return { ra, kho }; }
export function traAnLe(s, kho) { return String(s || '').replace(/\uE000(\d+)\uE001/g, (x, i) => kho[Number(i)] ?? x); }

// Thư HQ cũ (AFR 2008-2011): "RE: Tariff classification of Jayson Industries, Inc. Steel Rollers; Application for Further Review…" (H015928,
// H053976, H072723): tên bên xin đứng giữa "classification of" và tên hàng. Bỏ tên khỏi tiêu đề / dòng RE (tiêu đề còn là mô tả hàng),
// che mọi chỗ nhắc lại NGUYÊN tên (kèm hoặc không kèm hậu tố) trong thân thư; trả tên để che dạng sở hữu ("Jayson’s").
let reCtyAfr = null; let reCtyAfrTieuDe = null;
export function tachCtyTieuDeAfr(j) {
  reCtyAfr ||= new RegExp(String.raw`(\b[Cc]lassification\s+of\s+)(?:[Tt]he\s+)?(${TEN_CTY})(${HAU_TO_HEP}),?\s+(?=[A-Z0-9“"])`, 'g');
  // tiêu đề là một dòng mô tả hàng: tên hàng sau hậu tố có thể viết thường ("Pets International LTD pet water bottle" H046775)
  reCtyAfrTieuDe ||= new RegExp(String.raw`(\b[Cc]lassification\s+of\s+)(?:[Tt]he\s+)?(${TEN_CTY})(${HAU_TO_HEP}),?\s+(?=[A-Za-z0-9“"])`);
  reCtyAfr.lastIndex = 0;
  const m = reCtyAfrTieuDe.exec(String(j.subject || '')) || reCtyAfr.exec(String(j.text || '').slice(0, 3000));
  if (!m || m[2].trim().length < 3) return { j, ten: [] };
  const ten = m[2].trim(); const thoat = ten.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reBo = new RegExp(String.raw`(\b[Cc]lassification\s+of\s+)(?:[Tt]he\s+)?${thoat}(?:${HAU_TO_HEP}),?\s+(?=[A-Za-z0-9“"])`, 'g');
  const reNhac = new RegExp(String.raw`(?<![\w-])${thoat}(?:${HAU_TO_HEP})?(?![\w-])`, 'g');
  const bo = (x) => String(x || '').replace(reBo, '$1').replace(reNhac, '[bên xin]');
  return { j: { ...j, subject: bo(j.subject), text: bo(j.text) }, ten: [ten] };
}

/** Một phán quyết thô → bản ghi công khai, hoặc { bo: lý do }. */
export function locMot(j0) {
  const afr = tachCtyTieuDeAfr(j0 || {}); const j = j0 && typeof j0 === 'object' ? afr.j : j0;
  if (!j || typeof j !== 'object' || !/^[A-Z]{1,2}\d{5,6}$/.test(String(j.rulingNumber || ''))) return { bo: 'so-sai' };
  const cacMa = cacMaPhanLoai(j.tariffs);
  if (!cacMa.length) return { bo: 'khong-ma-phan-loai' };
  const hs6 = cacMa[0].replace(/\D/g, '').slice(0, 6);
  const ch = Number(hs6.slice(0, 2));
  if (hs6.length !== 6 || ch < 1 || ch > 97) return { bo: 'ma-ngoai-97-chuong' };
  const anLe = baoVeAnLe(lamSachCross(j.text, { giuMoc: true }));
  const sach = cheNguoi(anLe.ra);
  { // Dòng "RE: <tiêu đề>" là MÔ TẢ HÀNG như tiêu đề: không che lại tên bên xin trùng thương hiệu ở đây ("RE: … Water Pik model WP-900 …"),
    // chỉ che như tiêu đề (cheNhacLaiTieuDe: tên đứng như tên công ty) + che người (danh xưng, điện thoại…).
    const i0 = anLe.ra.indexOf(MOC_HET_TIEU_DE); const i1 = sach.ra.indexOf(MOC_HET_TIEU_DE);
    if (i0 >= 0 && i1 >= 0) {
      let dau = anLe.ra.slice(0, i0);
      if (sach.tenBenXin && sach.tenBenXin.length) dau = cheNhacLaiTieuDe(dau, sach.tenBenXin);
      dau = traDanhXungHang(cheNguoi(giuDanhXungHang(dau)).ra);
      sach.ra = dau + sach.ra.slice(i1);
    }
  }
  reTenCuoiTieuDe ||= new RegExp(String.raw`;\s*${TEN_CTY}${HAU_TO_CTY}\s*$`);
  sach.ra = sach.ra.replace(new RegExp(`${reTenCuoiTieuDe.source.slice(0, -1)}(?=${MOC_HET_TIEU_DE})`), ''); // dòng RE: "…; B&K, LLC⁣"
  const moc = sach.ra.indexOf(MOC_HET_TIEU_DE);
  const giuDau = moc >= 0 ? moc + 1 : 0;
  const bc = boCauBenXin(sach.ra, giuDau, [...(sach.tenBenXin || []), ...afr.ten]);
  const tenNhieuChu = (bc.ten || []).filter((x) => /\s/.test(x)); // tên nhiều chữ học từ thân thư → che ở dòng RE: như tiêu đề (H328086)
  // tên một chữ đã học + từ chỉ công ty ("Allegro Microsystems" H300305) → cũng che ở tiêu đề / dòng RE
  const reCtyMotChu = (bc.ten || []).filter((x) => !/\s/.test(x) && x.length >= 4).map((x) => new RegExp(String.raw`(?<![\w-])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\s+(?:Microsystems|Systems|Technologies|Technology|Industries|Manufacturing|International|Electronics|Products|Group|Holdings|Enterprises|Laboratories|Labs|Solutions|Semiconductors?|Corporation|Company)\b`, 'g'));
  const cheCtyMotChu = (x) => reCtyMotChu.reduce((t, re) => t.replace(re, '[bên xin]'), x);
  { const im = bc.ra.indexOf(MOC_HET_TIEU_DE); if (im >= 0) bc.ra = cheCtyMotChu(tenNhieuChu.length ? cheNhacLaiTieuDe(bc.ra.slice(0, im), tenNhieuChu) : bc.ra.slice(0, im)) + bc.ra.slice(im); }
  sach.ra = traAnLe(boTenTruocThuTuc(boHauToBenXin(bc.ra.split(MOC_HET_TIEU_DE).join(''))), anLe.kho); sach.boCau = bc.dem;
  sach.ra = sach.ra.replace(/\[\[bên xin\]\]/g, '[bên xin]'); // "[Sartomer Company, Inc.] submitted" → "[[bên xin]]" (H286021)
  { // tên thương mại của bên xin: "[bên xin], doing business as Caudill Sprouting, documenting …" → bỏ cụm, che mọi chỗ nhắc lại nguyên tên (H261313)
    const tm = new Set();
    sach.ra = sach.ra.replace(/\[bên xin\],?\s*\(?(?:d\/b\/a|dba|DBA|doing\s+business\s+as)\s+([A-Z][\w&'’.-]*(?:\s+(?:[A-Z][\w&'’.-]*|&|of|and)){1,4})\)?/g, (x, t) => { tm.add(t.replace(/\s+(?:of|and|&)$/, '')); return '[bên xin]'; });
    for (const t of tm) sach.ra = sach.ra.split(t).join('[bên xin]');
  }
  if (sach.ra.length < 200) return { bo: 'van-ngan' };
  const tieuDe = cheNguoi(j.subject); // chỉ để đếm; chữ tiêu đề lấy từ lamTieuDe
  const thuHoi = [j.revokedBy, j.modifiedBy].flat().filter(Boolean).map(String);
  return {
    banGhi: {
      so: j.rulingNumber, ngay: String(j.rulingDate || '').slice(0, 10), loai: j.collection || null,
      tieuDe: cheCtyMotChu(lamTieuDe(j.subject, sach.ra, [...(sach.tenBenXin || []), ...tenNhieuChu])), cacMa, hs6, // + tên nhiều chữ học từ thân thư ("Hornady Manufacturing Company’s …")
      biThuHoi: Boolean(j.operationallyRevoked) || thuHoi.length > 0, thuHoiBoi: thuHoi,
      van: sach.ra,
    },
    ten: sach.ten + tieuDe.ten, dt: sach.dt + tieuDe.dt, ben: sach.ben + tieuDe.ben, dc: (sach.dc || 0) + (tieuDe.dc || 0),
  };
}

export function locThuMuc(tho) {
  const theoChuong = new Map(); const daCo = new Set();
  const tk = { doc: 0, giu: 0, trung: 0, bo: {}, cheTen: 0, cheDienThoai: 0, cheBenXin: 0, cheDiaChi: 0, biThuHoi: 0, theoChuong: {} };
  for (const f of fs.readdirSync(tho).filter((x) => x.endsWith('.jsonl')).sort()) {
    for (const dong of fs.readFileSync(path.join(tho, f), 'utf8').split('\n')) {
      if (!dong.trim()) continue;
      tk.doc += 1;
      let j; try { j = JSON.parse(dong); } catch { tk.bo['json-hong'] = (tk.bo['json-hong'] || 0) + 1; continue; }
      if (daCo.has(j.rulingNumber)) { tk.trung += 1; continue; }
      const r = locMot(j);
      if (!r.banGhi) { tk.bo[r.bo] = (tk.bo[r.bo] || 0) + 1; continue; }
      daCo.add(j.rulingNumber);
      tk.giu += 1; tk.cheTen += r.ten; tk.cheDienThoai += r.dt; tk.cheBenXin += r.ben; tk.cheDiaChi += r.dc || 0; if (r.banGhi.biThuHoi) tk.biThuHoi += 1;
      const c = r.banGhi.hs6.slice(0, 2);
      if (!theoChuong.has(c)) theoChuong.set(c, []);
      theoChuong.get(c).push(r.banGhi);
    }
  }
  for (const [c, ds] of theoChuong) { ds.sort((a, b) => (a.so < b.so ? -1 : a.so > b.so ? 1 : 0)); tk.theoChuong[c] = ds.length; }
  return { theoChuong, tk };
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  if (!t.tho || !t.ra || t.tho === true || t.ra === true) { console.error('Dùng: --tho=<thư mục *.jsonl> --ra=<thư mục ra>'); process.exit(2); }
  const { theoChuong, tk } = locThuMuc(String(t.tho));
  fs.mkdirSync(String(t.ra), { recursive: true });
  for (const [c, ds] of [...theoChuong].sort()) {
    fs.writeFileSync(path.join(String(t.ra), `${c}.jsonl.gz`), zlib.gzipSync(ds.map((x) => JSON.stringify(x)).join('\n') + '\n', { level: 9 }));
  }
  fs.writeFileSync(path.join(String(t.ra), 'tong-ket.json'), JSON.stringify(tk, null, 2) + '\n');
  console.log(JSON.stringify({ ...tk, theoChuong: Object.keys(tk.theoChuong).length }));
}
