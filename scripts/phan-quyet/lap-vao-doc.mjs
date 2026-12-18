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
const RE_MO_THAN = /Dear\s|In your (?:electronic |undated |e-mail |email )?(?:letter|submission|request|ruling request)|This (?:replaces|is in response)|Your (?:letter|request)/;
const RE_DANH_XUNG = /\b(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z]/;
export function boKhoiNguoiNhan(t) {
  const dau = t.slice(0, 600);
  const mo = RE_MO_THAN.exec(dau); if (!mo) return t;
  const truocMo = dau.slice(0, mo.index);
  if (!RE_ZIP.test(truocMo)) return t;
  const dx = RE_DANH_XUNG.exec(truocMo); if (!dx || dx.index < 4) return t;
  return `${t.slice(0, dx.index).trimEnd()} ${t.slice(mo.index)}`;
}

/** Làm sạch toàn văn phán quyết CROSS. Trả chuỗi (có thể rỗng nếu không nhận ra cấu trúc thư). */
export function lamSachCross(text) {
  // Chuẩn hoá khoảng trắng TRƯỚC khi tìm mốc (văn bản có xuống dòng giữa câu khuôn mẫu).
  let t = String(text || '').replace(/\s+/g, ' '); // \s gồm cả \v, \f, \u00a0 (văn bản cũ có \u000b giữa các dòng địa chỉ)
  // Bỏ đầu thư (cơ quan, số hồ sơ, TÊN + ĐỊA CHỈ người xin): cắt từ "RE:"/"Re:" (không dính sau chữ cái, vd "FURNITURE:";
  // văn bản cũ dính số "...02895RE:" vẫn nhận). Thư không có "RE:" thì cắt sau lời chào "Dear …:"; không có cả hai thì bỏ hẳn.
  const re = t.search(/(?<![A-Za-z])R[Ee]:\s/);
  if (re >= 0) t = t.slice(re);
  else {
    const chao = /Dear\s+[^:,\n]{1,80}[:,]\s*/.exec(t);
    if (!chao) return '';
    t = t.slice(chao.index + chao[0].length);
  }
  t = boKhoiNguoiNhan(t);
  t = t.replace(/Dear\s+[^:,\n]{1,80}[:,]\s*/, ''); // bỏ lời chào có tên người ("Dear Mr. X:" hoặc "Dear Mr. X,")
  let cuoi = t.length;
  for (const m of MOC_CUOI) { const i = t.indexOf(m); if (i > 0 && i < cuoi) cuoi = i; }
  t = t.slice(0, cuoi);
  return xoaThuDienTu(t).trim();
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
