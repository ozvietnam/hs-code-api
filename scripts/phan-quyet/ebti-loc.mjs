#!/usr/bin/env node
// Lọc phán quyết phân loại EBTI (Liên minh châu Âu) thành bản tiếng Anh gọn cho kho công khai.
// Nguồn: gói "DDS2-EBTI_Full.zip" tải tại trang EBTI của Uỷ ban châu Âu (taxation-customs.ec.europa.eu), giải nén ra
// các tệp EBTI_<năm>.csv. Giấy phép: chính sách tái sử dụng của Uỷ ban (Quyết định 2011/833/EU), CC BY 4.0 — ghi nguồn.
// Giữ: số phán quyết, nước cấp, hiệu lực, mã CN/TARIC, HS6, phiên bản HS theo ngày hiệu lực, mô tả hàng, lý do phân loại,
// từ khoá. BỎ: NAME_AND_ADDRESS, PLACE_OF_ISSUE (cơ quan cấp; không cần cho phân loại).
// Chỉ lấy dòng LANGUAGE=en và văn bản trông như tiếng Anh (nhãn ngôn ngữ của nguồn đôi khi sai).
// Ra: <ra>/<chương 2 số>.jsonl.gz (sắp theo mã phán quyết) + <ra>/thong-ke.json.
// Dùng: node scripts/phan-quyet/ebti-loc.mjs --vao=<thư mục csv> --ra=data/phan-quyet/ebti-en
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

/** Đọc CSV chuẩn RFC 4180 (trường có ngoặc kép, xuống dòng trong trường, "" là dấu nháy). Trả mảng dòng (mảng chuỗi). */
export function* docCsv(chu) {
  let i = 0; const n = chu.length;
  if (chu.charCodeAt(0) === 0xfeff) i = 1;
  let dong = []; let truong = ''; let trongNhay = false;
  while (i < n) {
    const c = chu[i];
    if (trongNhay) {
      if (c === '"') {
        if (chu[i + 1] === '"') { truong += '"'; i += 2; continue; }
        trongNhay = false; i += 1; continue;
      }
      truong += c; i += 1; continue;
    }
    if (c === '"') { trongNhay = true; i += 1; continue; }
    if (c === ',') { dong.push(truong); truong = ''; i += 1; continue; }
    if (c === '\r') { i += 1; continue; }
    if (c === '\n') { dong.push(truong); yield dong; dong = []; truong = ''; i += 1; continue; }
    truong += c; i += 1;
  }
  if (truong !== '' || dong.length) { dong.push(truong); yield dong; }
}

const TU_ANH = new Set(['the', 'of', 'and', 'is', 'a', 'to', 'in', 'with', 'for', 'which', 'are', 'by', 'as', 'or', 'it', 'be', 'on', 'from']);
/** Văn bản trông như tiếng Anh: tỉ lệ từ chức năng tiếng Anh đủ cao (chặn dòng gắn nhãn en nhưng viết tiếng khác). */
export function trongNhuTiengAnh(s) {
  const tu = String(s || '').toLowerCase().match(/[a-z]+/g) || [];
  if (tu.length < 8) return tu.length > 0;
  let dem = 0; for (const t of tu) if (TU_ANH.has(t)) dem += 1;
  return dem / tu.length >= 0.12;
}

/** Phiên bản HS áp cho phán quyết theo ngày bắt đầu hiệu lực (dd/mm/yyyy). */
export function phienBanHs(ngay) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(ngay || '').trim());
  if (!m) return null;
  const k = `${m[3]}-${m[2]}-${m[1]}`;
  if (k < '2007-01-01') return 'HS2002';
  if (k < '2012-01-01') return 'HS2007';
  if (k < '2017-01-01') return 'HS2012';
  if (k < '2022-01-01') return 'HS2017';
  return 'HS2022';
}
const ngayIso = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const gon = (s) => String(s || '').normalize('NFC').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

/** Một dòng CSV (đối tượng theo tên cột) → bản ghi gọn, hoặc null nếu loại. */
export function chuanHoaPhanQuyet(r) {
  if (String(r.LANGUAGE || '').trim().toLowerCase() !== 'en') return null;
  const cn = String(r.NOMENCLATURE_CODE || '').replace(/[^0-9]/g, '');
  if (cn.length < 6) return null;
  const moTa = gon(r.DESCRIPTION_OF_GOODS);
  if (!moTa || !trongNhuTiengAnh(moTa)) return null;
  return {
    so: String(r.BTI_REFERENCE || '').trim(),
    nuoc: String(r.ISSUING_COUNTRY || '').trim() || null,
    tu: ngayIso(r.START_DATE_OF_VALIDITY),
    den: ngayIso(r.END_DATE_OF_VALIDITY),
    conHieuLuc: String(r.STATUS || '').trim().toUpperCase() === 'VALID',
    cn: cn.slice(0, 10),
    hs6: cn.slice(0, 6),
    hsBan: phienBanHs(r.START_DATE_OF_VALIDITY),
    moTa,
    lyDo: gon(r.CLASSIFICATION_JUSTIFICATION) || null,
    tuKhoa: String(r.KEYWORDS || '').split(/[\n;|,]+/).map((x) => x.trim()).filter(Boolean),
    ...(String(r.INVALIDATION_REASON || '').trim() ? { lyDoHet: String(r.INVALIDATION_REASON).trim() } : {}),
  };
}

export function locThuMuc(vao) {
  const ds = fs.readdirSync(vao).filter((f) => /^EBTI_\d{4}\.csv$/.test(f)).sort();
  const theoSo = new Map(); const tk = { tepVao: ds.length, dongVao: 0, dongEn: 0, giu: 0, boKhongPhaiAnh: 0 };
  for (const f of ds) {
    let cot = null;
    for (const dong of docCsv(fs.readFileSync(path.join(vao, f), 'utf8'))) {
      if (!cot) { cot = dong.map((x) => x.trim()); continue; }
      if (dong.length < cot.length) continue;
      tk.dongVao += 1;
      const r = Object.fromEntries(cot.map((k, i) => [k, dong[i]]));
      if (String(r.LANGUAGE || '').trim().toLowerCase() === 'en') tk.dongEn += 1;
      const x = chuanHoaPhanQuyet(r);
      if (!x) { if (String(r.LANGUAGE || '').trim().toLowerCase() === 'en') tk.boKhongPhaiAnh += 1; continue; }
      if (!x.so) continue;
      theoSo.set(x.so, x); // cùng số ở nhiều tệp năm: giữ bản sau cùng
    }
  }
  tk.giu = theoSo.size;
  return { banGhi: [...theoSo.values()].sort((a, b) => a.so.localeCompare(b.so)), thongKe: tk };
}

export function ghiRa(banGhi, thongKe, ra) {
  fs.mkdirSync(ra, { recursive: true });
  const theoChuong = new Map();
  for (const x of banGhi) { const c = x.hs6.slice(0, 2); if (!theoChuong.has(c)) theoChuong.set(c, []); theoChuong.get(c).push(x); }
  const chuong = {};
  for (const [c, ds] of [...theoChuong].sort()) {
    const noiDung = ds.map((x) => JSON.stringify(x)).join('\n') + '\n';
    fs.writeFileSync(path.join(ra, `${c}.jsonl.gz`), zlib.gzipSync(Buffer.from(noiDung), { level: 9, mtime: 0 }));
    chuong[c] = ds.length;
  }
  const conHieuLuc = banGhi.filter((x) => x.conHieuLuc).length;
  const hsBan = {}; for (const x of banGhi) hsBan[x.hsBan] = (hsBan[x.hsBan] || 0) + 1;
  const out = { nguon: 'EBTI — European Binding Tariff Information, Uỷ ban châu Âu (DDS2-EBTI_Full.zip)', banQuyen: '© European Union, CC BY 4.0 (Quyết định 2011/833/EU). Đã lọc: chỉ bản tiếng Anh, bỏ tên và địa chỉ cơ quan cấp, gom theo chương.', ...thongKe, conHieuLuc, soHs6: new Set(banGhi.map((x) => x.hs6)).size, hsBan, chuong };
  fs.writeFileSync(path.join(ra, 'thong-ke.json'), JSON.stringify(out, null, 2) + '\n');
  return out;
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const thamSo = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  if (!thamSo.vao || !thamSo.ra) { console.error('Dùng: node scripts/phan-quyet/ebti-loc.mjs --vao=<thư mục EBTI_*.csv> --ra=<thư mục ra>'); process.exit(2); }
  const { banGhi, thongKe } = locThuMuc(thamSo.vao);
  console.log(JSON.stringify(ghiRa(banGhi, thongKe, thamSo.ra), null, 1).slice(0, 1500));
}
