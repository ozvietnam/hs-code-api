#!/usr/bin/env node
// Lập tệp đầu vào cho việc "đọc phán quyết" (scripts/phan-quyet/doc-phan-quyet.mjs): mỗi dòng một phán quyết đã làm sạch.
//   CROSS (Hải quan Mỹ, miền công cộng): JSON của GET rulings.cbp.gov/api/ruling/<số>. Bỏ phần đầu thư (tên, địa chỉ người
//   xin), lời chào, phần khuôn mẫu cuối thư (thuế Chương 99, điều khoản 19 CFR, tên và thư điện tử cán bộ). Giữ tiêu đề, mô tả
//   hàng, lý do và câu phân nhóm áp dụng.
//   EBTI (Liên minh châu Âu, CC BY 4.0): dòng của data/phan-quyet/ebti-en/<chương>.jsonl.gz (đã bỏ tên, địa chỉ cơ quan cấp).
// Dùng: node scripts/phan-quyet/lap-vao-doc.mjs --cross=<thư mục *.json> [--ebti=<thư mục ebti-en> --so-ebti=50 --hs6=<tệp mã>] --ra=<vao.jsonl>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { laTepChinh, xoaThuDienTu, laTiengAnh } from './chung-doc.mjs';

const MOC_CUOI = ['The duties cited above', 'This ruling does not address', 'The holding set forth above', 'This ruling is being issued under',
  'For further information to assist', 'If you have any questions regarding the ruling', 'Duty rates are provided for your convenience'];

// Có thư đặt "RE: <tiêu đề>" TRƯỚC khối người nhận ("Mr. X  Công ty  Số nhà  Thành phố, ST 12345  Dear …:" / "In your letter").
// Nếu trong 600 ký tự đầu có mã bưu điện Mỹ trước lời chào / câu mở thân thư thì bỏ từ danh xưng đầu tiên tới đó.
// Địa chỉ Mỹ: "Elgin, IL 60123" (mã bang thật) hoặc ", Illinois 60123" (tên bang sau dấu phẩy). Không nhận "model AB 12345".
const MA_BANG = 'AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|PR|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY';
const RE_ZIP = new RegExp(`(?:\\b(?:${MA_BANG})|,\\s*[A-Z][a-z]+(?: [A-Z][a-z]+)?),? \\d{5}(?:-\\d{4})?\\b`);
const RE_MO_THAN = /Dear\.?\s|In your (?:electronic |undated |e-mail |email )?(?:letter|submission|request|ruling request)|This (?:replaces|(?:letter |ruling |memorandum )?is (?:in (?:response|reply|regard|reference)|to inform you))|Your (?:letter|request)/; // thư HQ cũ: "This letter is in reply to", "This is in regard to" (H242098, H265027)
const RE_DANH_XUNG = /\b(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z]/;

// Cắt khối người nhận (tên, chức danh, công ty, địa chỉ — Mỹ hay nước ngoài) dính sau tiêu đề "The tariff classification of … from <Nước>".
// Không dò từng mẫu tên/địa chỉ: tìm DẤU KHỐI (hậu tố công ty, chữ địa chỉ, ZIP / mã bưu chính, "ATTN") rồi cắt ngay sau "from <Nước>"
// đứng TRƯỚC dấu khối đầu tiên; cộng các điểm cắt chắc chắn (danh xưng dính liền "ChinaMr.", "Article 509<Tên>", "ATTN", "Dear", "In your letter").
const NUOC_NHIEU_CHU = ['Hong Kong', 'South Korea', 'North Korea', 'United States', 'United Kingdom', 'Great Britain', 'Sri Lanka', 'New Zealand',
  'Czech Republic', 'Dominican Republic', 'El Salvador', 'Costa Rica', 'Saudi Arabia', 'South Africa', 'Viet Nam', 'the Netherlands', 'the Philippines',
  'the Republic of Korea', 'Republic of Korea', 'the United States', 'the United Kingdom', 'the Dominican Republic', 'United Arab Emirates', 'the United Arab Emirates',
  'Bosnia and Herzegovina', 'Trinidad and Tobago', 'Papua New Guinea', 'Puerto Rico', 'Burkina Faso', 'Ivory Coast', 'Sierra Leone', 'San Marino',
  'various countries', 'an unspecified country', 'unspecified countries', 'the European Union', 'Macau'];
const RE_FROM_NUOC = new RegExp(`\\bfrom\\s+(?:${NUOC_NHIEU_CHU.map((x) => x.replace(/ /g, '\\s+')).join('|')}|[A-Z][a-z]+)(?:\\s*(?:,|and|or)\\s*(?:${NUOC_NHIEU_CHU.map((x) => x.replace(/ /g, '\\s+')).join('|')}|[A-Z][a-z]+))*`, 'g');
const RE_DAU_KHOI = /\b(?:Co\.,?\s*Ltd|Ltd\.|LLC|L\.L\.C|LLP|L\.P\.|Inc\.|Inc\b|Corporation|Corp\.|GmbH|B\.V\.|S\.A\.|Pty|ATTN|Room\s+\d|Building\s+[A-Z0-9]|Suite\s+\d|Floor|Street|Road|Avenue|Ave\.|Blvd|Drive|Province|District|P\.\s?O\.\s?Box|B\.\s?V\.|Calle|Esq)\b|\b\d{4}\s?[A-Z]{2}\b|(?<![A-Za-z.\d-])(?!(?:19|20)\d\d(?![.\d-]))\d{4,}(?![.\d-])|,\s*[A-Z]{2}\.?\s+\d{5}|D\.\s?C\.,?\s+\d{5}/;
const RE_HAU_TO_KHOI = /\b(?:Co\.,?\s*Ltd|Ltd\.|LLC|L\.L\.C|LLP|L\.P\.|Inc\.|Inc\b|Corporation|Corp\.|GmbH|B\.V\.|S\.A\.|Pty)(?![A-Za-z])/;
const RE_CAT_CHAC = /(?<=[A-Za-z0-9.)])(?:Mr|Ms|Mrs|Miss|Dr)\.\s+[A-Z]|\s(?:Mr|Ms|Mrs|Miss)\.?\s+[A-Z][a-z]+(?=[^;]{0,150}?(?:\bInc\b|\bLLC\b|\bLLP\b|\bLtd\b|\bCorp|\bCo\.|Street|Road|Avenue|Suite|Blvd|Drive|Floor|B\.\s?V\.|Esq|\d{5}|\b\d{4}\s?[A-Z]{2}\b))|(?:\b|(?<=[a-z]))(?:ATTN|Attn)(?![a-z])|(?:\s|(?<=[a-z]))(?=Port\s?Director(?![a-z]))|\s(?=[A-Z][a-z]+\s+[A-Z]\.\s+[A-Z][a-z'’-]+\s[^;]{0,150}?(?:,\s*[A-Z]{2}\.?\s+\d{5}|\bSuite\b|\bStreet\b|\bRoad\b|\bAvenue\b|\bBlvd\b|\bHwy\b|\bDrive\b))|(?<!\b(?:from|and|or|of|in))\s(?=[A-Z][a-z]+\s+[A-Z][a-z'’-]+\s+(?:[A-Z][\w&'’.-]*\s+){0,3}\d{1,6}\s+(?:[A-Z][\w.'’-]*\s+){1,4}(?:Drive|Street|St\.|Road|Rd\.|Avenue|Ave\.|Blvd|Boulevard|Hwy|Highway|Lane|Way|Court|Parkway|Place)\b)|(?<=Article 509)\s?(?=[A-Z])|(?:^|\s)(?:In your (?:letter|request|e-mail|email|electronic|submission)|Dear\s)/;
export function catKhoiNguoiNhan(chu) {
  let s = String(chu || '').replace(/\s+/g, ' ').trim();
  const reDinh = /(?<=[a-z])R[Ee]:?\s+(?=The tariff|Tariff|Classification|The classification)/.exec(s); // "…El SalvadorRE The tariff…"
  if (reDinh) s = s.slice(reDinh.index + reDinh[0].length);
  const chac = RE_CAT_CHAC.exec(s); if (chac) s = s.slice(0, chac.index);
  // Danh xưng có khoảng trắng đứng SAU "from <Nước>" là người nhận ("…from China Mr. Bob Lee"), kể cả không có công ty theo sau.
  let sauNuoc = -1; for (const m of s.matchAll(RE_FROM_NUOC)) sauNuoc = m.index + m[0].length;
  if (sauNuoc > 0) { const dx = /\s(?:Mr|Ms|Mrs|Miss)\.?\s+[A-Z]/.exec(s.slice(sauNuoc)); if (dx) s = s.slice(0, sauNuoc + dx.index); }
  const khoi = RE_DAU_KHOI.exec(s);
  if (khoi) {
    let cat = -1;
    for (const m of s.matchAll(RE_FROM_NUOC)) { const het = m.index + m[0].length; if (het <= khoi.index) cat = het; }
    // Không có "from <Nước>" trước dấu khối: chỉ cắt ở ";" khi sau đó là TÊN CÔNG TY ("…LED display panels; NEOTI, LLC."), không cắt vì số hiệu
    // ("; Modification of NY 853255", "; 19 U.S.C. 1304", "Alkonat 1214 …").
    if (cat < 0) { const cham = s.lastIndexOf(';', khoi.index); if (cham > 0 && RE_HAU_TO_KHOI.test(s.slice(cham))) cat = cham; }
    if (cat > 0) s = s.slice(0, cat);
  }
  return s.replace(/[\s;,:]+$/, '').trim();
}

// Thân thư bắt đầu ở câu mở ("In your letter…", "Dear …", "This is in response…"). Mọi thứ giữa "RE:" và câu mở là tiêu đề + khối
// người nhận: dựng lại thành "RE: <tiêu đề đã cắt khối> <thân thư>". Khoảng giữa quá dài (trên 800 ký tự) thì không đụng (không chắc là đầu thư).
// Mốc vô hình đánh dấu hết dòng "RE: <tiêu đề>" để bước lọc sau không xoá tiêu đề; lamSachCross bỏ mốc trừ khi được yêu cầu giữ.
export const MOC_HET_TIEU_DE = '\u2063';
export function boKhoiNguoiNhan(t) {
  const mo = RE_MO_THAN.exec(t.slice(0, 1500));
  if (mo && /^R[Ee]:\s/.test(t) && mo.index <= 800) {
    const tieuDe = catKhoiNguoiNhan(t.slice(3, mo.index));
    return `RE: ${tieuDe}${MOC_HET_TIEU_DE} ${t.slice(mo.index)}`.replace(/^RE:\s+(?=\S)/, 'RE: ');
  }
  const dau = t.slice(0, 600);
  if (!mo || mo.index >= 600) return t;
  const truocMo = dau.slice(0, mo.index);
  if (!RE_ZIP.test(truocMo)) return t;
  const dx = RE_DANH_XUNG.exec(truocMo); if (!dx || dx.index < 4) return t;
  return `${t.slice(0, dx.index).trimEnd()} ${t.slice(mo.index)}`;
}

/** Làm sạch toàn văn phán quyết CROSS. Trả chuỗi (có thể rỗng nếu không nhận ra cấu trúc thư). */
export function lamSachCross(text, { giuMoc = false } = {}) {
  // Chuẩn hoá khoảng trắng TRƯỚC khi tìm mốc (văn bản có xuống dòng giữa câu khuôn mẫu).
  let t = String(text || '').replace(/\s+/g, ' '); // \s gồm cả \v, \f, \u00a0 (văn bản cũ có \u000b giữa các dòng địa chỉ)
  // Bỏ đầu thư (cơ quan, số hồ sơ, TÊN + ĐỊA CHỈ người xin): cắt từ "RE:"/"Re:" (không dính sau chữ cái, vd "FURNITURE:";
  // văn bản cũ dính số "...02895RE:" vẫn nhận). Thư không có "RE:" thì cắt sau lời chào "Dear …:"; không có cả hai thì bỏ hẳn.
  const re = t.search(/(?<![A-Za-z])R[Ee]:\s/);
  if (re >= 0) {
    t = t.slice(re);
    // "RE: <tên> <công ty> <địa chỉ>…El SalvadorRE: The tariff classification…" (N266926): khối người nhận đứng trước "RE:" thứ hai dính liền.
    const re2 = /(?<=[A-Za-z]\s?)R[Ee]:?\s+(?=The tariff|Tariff|Classification|The classification)/.exec(t.slice(4, 600));
    if (re2) t = `RE: ${t.slice(4 + re2.index + re2[0].length)}`;
  } else {
    const chao = /Dear\s+[^:,\n]{1,80}[:,]\s*/.exec(t);
    if (!chao) return '';
    t = t.slice(chao.index + chao[0].length);
  }
  t = boKhoiNguoiNhan(t);
  // Lời chào chỉ bỏ ở PHẦN MỞ (600 ký tự đầu, sau khối người nhận); phía sau chỉ bỏ lời chào có danh xưng ("Dear Mr. X:" của bản đính chính
  // lặp lại thư) — không đụng chữ in trên hàng ("Dear Mom,", "Dear Santa …," trên thiệp, vỏ gối).
  const RE_CHAO = /Dear[:.]\s*(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z][\w'’.-]*(?:\s+(?!(?:This|The|In|We|Your|Thank|Our|On|As|Pursuant|Reference|Please|It)\b)[A-Z][\w'’-]*)?\s*[:,]?\s*|Dear:?\s*[^:\n]{1,80}?(?:,\s*Esq\.?)?:\s*|Dear\s+[^:,\n]{1,80}[:,]\s*|Dear\s+(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z][\w'’-]*(?:\s+(?!(?:This|The|In|We|Your|Thank|Our|On|As|Pursuant|Reference|Please|It)\b)[A-Z][\w'’-]*)?\s+(?=[A-Z])/g;
  const RE_CHAO_DANH_XUNG = /Dear[:.]?\s*(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z][\w'’.-]*(?:\s+(?!(?:This|The|In|We|Your|Thank|Our|On|As|Pursuant|Reference|Please|It)\b)[A-Z][\w'’-]*)?\s*[:,]\s*|Dear:?\s*\[tên\]\s*[:,]?\s*/g;
  const RE_CHAO_NGOAI_NGOAC = new RegExp(`(?<![“"‘'])(?:${RE_CHAO.source})`, 'g'); // "“Dear Mom, …”" là chữ trên hàng
  // "Dear" trơ trọi trước câu mở thư (tên đã bị cắt): "… from France. Dear In your letter …"
  t = t.slice(0, 600).replace(/\bDear[.:,]?(?=\s*\u2063?\s*(?:In|This|Your|We|Thank|Reference|Pursuant|On|Please)\b)\s*/g, '').replace(RE_CHAO_NGOAI_NGOAC, '') + t.slice(600).replace(RE_CHAO_DANH_XUNG, '');
  let cuoi = t.length;
  for (const m of MOC_CUOI) { const i = t.indexOf(m); if (i > 0 && i < cuoi) cuoi = i; }
  // Chữ ký + danh sách gửi kèm cuối thư HQ ("Sincerely, <Tên>, Director …  Cc: <Luật sư>, <Hãng>, <địa chỉ>"): "Sincerely," ở nửa sau,
  // "Cc:" ở 20 phần trăm cuối và KHÔNG đứng sau số ("1,500 cc: Other" là dung tích xi-lanh trong lời văn biểu thuế).
  for (const [re, nguong] of [[/\bSincerely,?\s/g, 0.5], [/(?<![\d,.]\s?)\b(?:Cc|CC|cc):\s+(?=[A-Z])/g, 0.8]]) {
    let m; let cuoiCung = -1; while ((m = re.exec(t))) cuoiCung = m.index;
    if (cuoiCung > t.length * nguong && cuoiCung < cuoi) cuoi = cuoiCung;
  }
  t = t.slice(0, cuoi);
  t = xoaThuDienTu(t).trim();
  return giuMoc ? t : t.split(MOC_HET_TIEU_DE).join('');
}

/** Mã HTS đầu tiên không thuộc Chương 99. */
export const maChinhCross = (tariffs) => String(tariffs || '').split(',').map((s) => s.trim()).find((s) => s && !s.startsWith('99')) || null;

export function dongCross(j) {
  const ma = maChinhCross(j.tariffs);
  const van = lamSachCross(j.text);
  if (!ma || van.length < 200) return null;
  return { id: `CROSS:${j.rulingNumber}`, nguon: 'CROSS', so: j.rulingNumber, ngay: String(j.rulingDate || '').slice(0, 10), maGoc: ma, hs6: ma.replace(/\D/g, '').slice(0, 6), van };
}

export function dongEbti(x) {
  const van = [`DESCRIPTION OF GOODS: ${x.moTa}`, x.lyDo ? `CLASSIFICATION JUSTIFICATION: ${x.lyDo}` : '', (x.tuKhoa || []).length ? `KEYWORDS: ${x.tuKhoa.join(', ')}` : '']
    .filter(Boolean).join('\n');
  return { id: `EBTI:${x.so}`, nguon: 'EBTI', so: x.so, ngay: x.tu || null, maGoc: x.cn, hs6: x.hs6, hsBan: x.hsBan || null, van };
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  if (!t.ra) { console.error('Dùng: --cross=<thư mục> [--ebti=<thư mục> --so-ebti=50 --hs6=<tệp mã cách nhau khoảng trắng>] --ra=<vao.jsonl>'); process.exit(2); }
  const ra = [];
  const daCoH4 = new Set();
  if (t.cross) {
    for (const f of fs.readdirSync(t.cross).filter((x) => x.endsWith('.json')).sort()) {
      const d = dongCross(JSON.parse(fs.readFileSync(path.join(t.cross, f), 'utf8')));
      if (d) { ra.push(d); daCoH4.add(d.hs6.slice(0, 4)); }
    }
  }
  if (t.ebti) {
    const can = Number(t['so-ebti'] || 50);
    const hs6 = t.hs6 ? new Set(fs.readFileSync(t.hs6, 'utf8').split(/\s+/).filter(Boolean)) : null;
    const ung = [];
    for (const f of fs.readdirSync(t.ebti).filter((x) => /^\d{2}\.jsonl\.gz$/.test(x)).sort()) {
      for (const l of zlib.gunzipSync(fs.readFileSync(path.join(t.ebti, f))).toString('utf8').split('\n')) {
        if (!l) continue;
        const x = JSON.parse(l);
        if (hs6 && !hs6.has(x.hs6)) continue;
        if (!/^HS20(17|22)$/.test(x.hsBan || '') || !x.lyDo || x.lyDo.length < 150) continue; // ưu tiên phán quyết mới, có lý do
        if (!laTiengAnh(x.moTa) && !laTiengAnh(`${x.moTa} ${x.lyDo}`)) continue; // nhãn ngôn ngữ của nguồn đôi khi sai
        if (!laTiengAnh(x.lyDo)) continue;
        ung.push(x);
      }
    }
    // Mỗi nhóm 4 số một phán quyết, bỏ nhóm đã có ở CROSS; lấy đều theo thứ tự số phán quyết (tất định).
    ung.sort((a, b) => a.so.localeCompare(b.so));
    for (const x of ung) {
      if (ra.filter((d) => d.nguon === 'EBTI').length >= can) break;
      const h4 = x.hs6.slice(0, 4);
      if (daCoH4.has(h4)) continue;
      daCoH4.add(h4); ra.push(dongEbti(x));
    }
  }
  fs.writeFileSync(t.ra, ra.map((d) => JSON.stringify(d)).join('\n') + '\n');
  console.log(`ghi ${ra.length} dòng (CROSS ${ra.filter((d) => d.nguon === 'CROSS').length}, EBTI ${ra.filter((d) => d.nguon === 'EBTI').length}) → ${t.ra}`);
}
