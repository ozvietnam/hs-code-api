#!/usr/bin/env node
// Tự chấm kết quả "đọc phán quyết" (doc-phan-quyet.mjs) đối chiếu tệp đầu vào. Trượt ngưỡng → thoát mã 1.
//  - Đủ mục: mỗi id đầu vào có đúng một dòng kết quả.
//  - Bóc được JSON, đủ khoá, kiểu đúng.
//  - Câu canCuNguyenVan / lyDoNguyenVan phải có NGUYÊN VĂN trong văn bản (chỉ nới khoảng trắng, dấu nháy cong/thẳng).
//  - Không lộ thư điện tử, tên người kiểu "Mr./Ms.", mã HS 4+ chữ số trong các khoá mô tả.
// Dùng: node scripts/phan-quyet/cham-doc-phan-quyet.mjs --vao=<vao.jsonl> --ket-qua=<ket-qua.jsonl> [--ban=1|2] [--tax=data/tax.json] [--json]
//  --ban: ép bản chấm (mặc định đoán theo loiNhac); --tax: (bản 2) mã VN phải có trong biểu thuế.
import fs from 'node:fs';
import path from 'node:path';
import { docJsonl, laTepChinh, coThuDienTu } from './chung-doc.mjs';

export const KHOA = ['tenChungEn', 'tenChungVi', 'banChat', 'chatLieu', 'cauTao', 'kichThuoc', 'congDung', 'cachDung', 'noiDung', 'trangThai',
  'canCuNguyenVan', 'lyDoNguyenVan', 'dacDiemQuyetDinh', 'nhomDeNham', 'cauHoiNenHoi'];
const MANG = new Set(['chatLieu', 'canCuNguyenVan', 'lyDoNguyenVan', 'dacDiemQuyetDinh', 'nhomDeNham', 'cauHoiNenHoi']);
const MO_TA = ['tenChungEn', 'tenChungVi', 'banChat', 'chatLieu', 'cauTao', 'kichThuoc', 'congDung', 'cachDung', 'noiDung'];
export const NGUONG = { duMuc: 1, bocDuoc: 0.9, duKhoa: 0.9, nguyenVan: 0.8, lo: 0 };

// So nguyên văn: bỏ khoảng trắng (văn bản CROSS cũ hay dính chữ "tractionon"), NHƯNG chỗ khớp phải bắt đầu và kết thúc ở ranh giới chữ
// của văn bản gốc — "not plastic" không được khớp vào "knot plastic". Ranh giới = đầu/cuối chuỗi, chỗ có khoảng trắng gốc,
// hoặc chỗ có ít nhất một bên không phải chữ/số.
const chuanKyTu = (s) => String(s || '').normalize('NFC').replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").toLowerCase();
const laChu = (ch) => /[\p{L}\p{N}]/u.test(ch);
function boKhoangTrang(s) {
  const t = chuanKyTu(s); let ra = ''; const ranhTrang = new Set([0]);
  for (const ch of t) { if (/\s/.test(ch)) { ranhTrang.add(ra.length); continue; } ra += ch; }
  ranhTrang.add(ra.length);
  return { ra, ranhTrang };
}
let nho = { van: null, g: null };
// Chỉ cấm cắt GIỮA một chữ: hai bên đều là chữ/số và văn bản gốc không có khoảng trắng ở đó.
const laRanh = (g, p) => g.ranhTrang.has(p) || p <= 0 || p >= g.ra.length || !(laChu(g.ra[p - 1]) && laChu(g.ra[p]));

/** Câu trích có nằm nguyên văn trong văn bản không (bỏ dấu câu cuối; khớp phải trọn chữ ở hai đầu). */
export function coNguyenVan(cau, van) {
  let c = boKhoangTrang(cau).ra; let het = c.length;
  while (het > 0 && '.…;:,'.includes(c[het - 1])) het -= 1; // bỏ dấu câu cuối, tuyến tính (không regex neo cuối)
  c = c.slice(0, het);
  if (c.length < 8) return false;
  const vanChu = String(van ?? '');
  if (nho.van !== vanChu) nho = { van: vanChu, g: boKhoangTrang(vanChu) }; // một văn bản được so với nhiều câu trích liên tiếp
  const { g } = nho;
  for (let i = g.ra.indexOf(c); i >= 0; i = g.ra.indexOf(c, i + 1)) if (laRanh(g, i) && laRanh(g, i + c.length)) return true;
  return false;
}

export function kiemBanGhi(b) {
  const loi = [];
  if (!b || typeof b !== 'object') return ['khong-phai-object'];
  for (const k of KHOA) {
    if (!(k in b)) { loi.push(`thieu:${k}`); continue; }
    if (MANG.has(k) ? !Array.isArray(b[k]) : typeof b[k] !== 'string') loi.push(`sai-kieu:${k}`);
  }
  if (typeof b.tenChungEn === 'string' && !b.tenChungEn.trim()) loi.push('rong:tenChungEn');
  if (typeof b.tenChungVi === 'string' && !b.tenChungVi.trim()) loi.push('rong:tenChungVi');
  return loi;
}

// Mã HS trong khoá mô tả: dạng chấm 4.2(.2-4) KHÔNG theo sau là đơn vị đo; dãy 6-10 chữ số liền (không dính dấu "-":
// số CAS "2649467-58-1" không phải mã HS, ca CROSS N364523); "heading/nhóm 3924".
const DON_VI = /^\s*(mm|cm|m|km|g|kg|mg|t|ml|l|w|kw|v|kv|a|mah|hz|in|inch|inches|lb|lbs|oz|ft|°|độ|vòng)\b/i;
export function coMaHs(chu) {
  const s = String(chu || '');
  const re = /\b\d{4}\.\d{2}(?:\.\d{2,4})?\b/g; let m;
  while ((m = re.exec(s))) if (!DON_VI.test(s.slice(m.index + m[0].length, m.index + m[0].length + 8))) return true;
  const reLien = /(?<![\d.,-])(\d{6,10})(?![\d.,-])/g;
  while ((m = reLien.exec(s))) {
    const ch = Number(m[1].slice(0, 2));
    if (ch >= 1 && ch <= 97 && !DON_VI.test(s.slice(m.index + m[0].length, m.index + m[0].length + 8))) return true;
  }
  return /\b(heading|subheading|chapter|nhóm|phân nhóm|chương)\s+\d{2}(?:\.?\d{2}){0,3}\b/i.test(s);
}

/** Che mã HS trong chữ mô tả bằng "[mã HS]" — dùng ĐÚNG các mẫu của coMaHs nên sau khi che, coMaHs trả false. */
export function xoaMaHs(chu) {
  const ngay = (all, het) => DON_VI.test(all.slice(het, het + 8));
  let s = String(chu ?? '');
  s = s.replace(/\b\d{4}\.\d{2}(?:\.\d{2,4})?\b/g, (m, off, all) => (ngay(all, off + m.length) ? m : '[mã HS]'));
  s = s.replace(/(?<![\d.,-])(\d{6,10})(?![\d.,-])/g, (m, g, off, all) => {
    const ch = Number(g.slice(0, 2));
    return ch >= 1 && ch <= 97 && !ngay(all, off + m.length) ? '[mã HS]' : m;
  });
  return s.replace(/\b(heading|subheading|chapter|nhóm|phân nhóm|chương)\s+\d{2}(?:\.?\d{2}){0,3}\b/gi, '[mã HS]');
}

export function laLo(b) {
  const chu = MO_TA.map((k) => (Array.isArray(b?.[k]) ? b[k].join(' ') : String(b?.[k] ?? ''))).join(' ');
  return coThuDienTu(chu) || /\b(Mr|Ms|Mrs)\.\s/.test(chu) || coMaHs(chu);
}

export function cham(vao, ketQua) {
  // Chạy lại có thể ghi nhiều dòng cùng id (lỗi rồi đọc được): ưu tiên dòng có bản ghi, sau cùng thắng.
  const theoId = new Map(); for (const k of ketQua) { const cu = theoId.get(k.id); if (!cu || k.banGhi || !cu.banGhi) theoId.set(k.id, k); }
  const tk = { vao: vao.length, coKetQua: 0, bocDuoc: 0, duKhoa: 0, cauTrich: 0, cauNguyenVan: 0, lo: 0, msTrungVi: null, loiMau: [] };
  const ms = [];
  for (const d of vao) {
    const k = theoId.get(d.id);
    if (!k) continue;
    tk.coKetQua += 1;
    if (Number.isFinite(k.ms)) ms.push(k.ms);
    if (!k.banGhi) { if (tk.loiMau.length < 5) tk.loiMau.push({ id: d.id, loi: k.loi }); continue; }
    tk.bocDuoc += 1;
    const loi = kiemBanGhi(k.banGhi);
    if (!loi.length) tk.duKhoa += 1; else if (tk.loiMau.length < 5) tk.loiMau.push({ id: d.id, loi });
    for (const c of [...(k.banGhi.canCuNguyenVan || []), ...(k.banGhi.lyDoNguyenVan || [])]) {
      if (typeof c !== 'string') continue;
      tk.cauTrich += 1; if (coNguyenVan(c, d.van)) tk.cauNguyenVan += 1;
    }
    if (laLo(k.banGhi)) tk.lo += 1;
  }
  ms.sort((a, b) => a - b); tk.msTrungVi = ms.length ? ms[Math.floor(ms.length / 2)] : null;
  const tyLe = (a, b) => (b ? a / b : 0); // mẫu số 0 = không có bằng chứng ⇒ KHÔNG đạt
  tk.dat = {
    duMuc: tk.coKetQua === tk.vao,
    bocDuoc: tyLe(tk.bocDuoc, tk.coKetQua) >= NGUONG.bocDuoc,
    duKhoa: tyLe(tk.duKhoa, tk.bocDuoc) >= NGUONG.duKhoa,
    nguyenVan: tyLe(tk.cauNguyenVan, tk.cauTrich) >= NGUONG.nguyenVan,
    khongLo: tk.lo <= NGUONG.lo,
  };
  tk.datHet = Object.values(tk.dat).every(Boolean);
  return tk;
}

/** Chấm bản 2 (doc-phan-quyet@2): đủ khoá/kiểu, dữ kiện nguyên văn, mã VN hợp lệ, trả lời có dẫn dữ kiện, nhóm dễ nhầm có căn cứ VN,
 *  không mâu thuẫn (đã chọn mã VN mà vẫn ghi thiếu dữ kiện), không lộ. `maTax` (tuỳ chọn): tập mã 8 số có trong biểu thuế. */
export const NGUONG_2 = { bocDuoc: 0.9, duKhoa: 0.9, nguyenVan: 0.8, maVNHopLe: 1, traLoiCoDan: 0.9, nhomCoCanCu: 1, mauThuan: 0, lo: 0 };
const KHOA_2 = { tenChungEn: 'chu', tenChungVi: 'chu', chatLieuChinhVi: 'mang', duKien: 'mang', thanhPhan: 'mang', thanhPhanDacTrung: 'chu',
  lyDoNguyenVan: 'mang', gir: 'mang', traLoi: 'mang', maVN: 'chu', thieuDuKien: 'mang', nhomDeNham: 'mang', cau: 'object' };
export function kiemBanGhi2(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return ['khong-phai-object'];
  const loi = [];
  for (const [k, kieu] of Object.entries(KHOA_2)) {
    if (!(k in b)) { loi.push(`thieu:${k}`); continue; }
    const dung = kieu === 'mang' ? Array.isArray(b[k]) : kieu === 'chu' ? typeof b[k] === 'string' : b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]);
    if (!dung) loi.push(`sai-kieu:${k}`);
  }
  if (typeof b.tenChungEn === 'string' && !b.tenChungEn.trim()) loi.push('rong:tenChungEn');
  if (Array.isArray(b.duKien) && b.duKien.some((x) => !x || typeof x !== 'object' || typeof x.nguyenVan !== 'string')) loi.push('sai-kieu:duKien[]');
  if (typeof b.maVN === 'string' && b.maVN && !/^\d{8}$/.test(b.maVN)) loi.push('sai-dang:maVN');
  if (b.cau && typeof b.cau === 'object' && !Array.isArray(b.cau.dongVN)) loi.push('sai-kieu:cau.dongVN');
  if (b.cau && typeof b.cau === 'object' && !Array.isArray(b.cau.cauLuat)) loi.push('sai-kieu:cau.cauLuat');
  return loi;
}

export function cham2(vao, ketQua, { maTax = null } = {}) {
  const theoId = new Map(); for (const k of ketQua) { const cu = theoId.get(k.id); if (!cu || k.banGhi || !cu.banGhi) theoId.set(k.id, k); }
  const tk = { vao: vao.length, coKetQua: 0, bocDuoc: 0, duKhoa: 0, duKien: 0, duKienNguyenVan: 0, coMaVN: 0, maVNHopLe: 0, traLoiCoKhong: 0, traLoiCoDan: 0, nhomDeNham: 0, nhomCoCanCu: 0, mauThuan: 0, lo: 0, loiMau: [] };
  for (const d of vao) {
    const k = theoId.get(d.id); if (!k) continue;
    tk.coKetQua += 1;
    const b = k.banGhi; if (!b) { if (tk.loiMau.length < 5) tk.loiMau.push({ id: d.id, loi: k.loi }); continue; }
    tk.bocDuoc += 1;
    const loi = kiemBanGhi2(b);
    if (!loi.length) tk.duKhoa += 1; else { if (tk.loiMau.length < 5) tk.loiMau.push({ id: d.id, loi }); continue; }
    const nDuKien = b.duKien.length;
    for (const x of [...b.duKien, ...b.thanhPhan]) { tk.duKien += 1; if (coNguyenVan(x?.nguyenVan, d.van)) tk.duKienNguyenVan += 1; }
    for (const c of b.lyDoNguyenVan) { tk.duKien += 1; if (coNguyenVan(c, d.van)) tk.duKienNguyenVan += 1; }
    const dongVN = new Set(b.cau.dongVN);
    if (b.maVN) {
      tk.coMaVN += 1;
      if (dongVN.has(b.maVN) && (!maTax || maTax.has(b.maVN))) tk.maVNHopLe += 1;
      else if (tk.loiMau.length < 5) tk.loiMau.push({ id: d.id, loi: [dongVN.has(b.maVN) ? 'maVN-khong-co-trong-bieu-thue' : 'maVN-ngoai-dong-cho-san'] });
      // L6: đã chọn mã mà vẫn khai thiếu dữ kiện ⇒ mâu thuẫn, phải soát tay.
      if (b.thieuDuKien.length) tk.mauThuan += 1;
    }
    for (const tl of b.traLoi) {
      if (tl?.traLoi !== 'co' && tl?.traLoi !== 'khong') continue;
      tk.traLoiCoKhong += 1;
      const ds = Array.isArray(tl.duKien) ? tl.duKien : [];
      if (ds.length && ds.every((n) => Number.isInteger(n) && n >= 1 && n <= nDuKien)) tk.traLoiCoDan += 1;
    }
    const khac = new Set((b.cau?.cauLuat || []).filter((c) => c.khac).map((c) => c.id));
    for (const n of b.nhomDeNham) { tk.nhomDeNham += 1; if (khac.has(n?.cauLuatId)) tk.nhomCoCanCu += 1; }
    const chuMoTa = [b.tenChungEn, b.tenChungVi, ...b.duKien.map((x) => x?.giaTri), ...b.thanhPhan.map((x) => `${x?.ten} ${x?.vatLieu}`)].join(' ');
    if (coThuDienTu(chuMoTa) || /\b(Mr|Ms|Mrs)\.\s/.test(chuMoTa) || coMaHs(chuMoTa)) tk.lo += 1;
  }
  const tyLe = (a, b) => (b ? a / b : 0);
  tk.dat = {
    duMuc: tk.coKetQua === tk.vao,
    bocDuoc: tyLe(tk.bocDuoc, tk.coKetQua) >= NGUONG_2.bocDuoc,
    duKhoa: tyLe(tk.duKhoa, tk.bocDuoc) >= NGUONG_2.duKhoa,
    nguyenVan: tyLe(tk.duKienNguyenVan, tk.duKien) >= NGUONG_2.nguyenVan,
    maVNHopLe: tk.coMaVN > 0 && tyLe(tk.maVNHopLe, tk.coMaVN) >= NGUONG_2.maVNHopLe,
    traLoiCoDan: tyLe(tk.traLoiCoDan, tk.traLoiCoKhong) >= NGUONG_2.traLoiCoDan,
    nhomCoCanCu: tk.nhomDeNham === 0 || tyLe(tk.nhomCoCanCu, tk.nhomDeNham) >= NGUONG_2.nhomCoCanCu,
    khongMauThuan: tk.mauThuan <= NGUONG_2.mauThuan,
    khongLo: tk.lo <= NGUONG_2.lo,
  };
  tk.datHet = Object.values(tk.dat).every(Boolean);
  return tk;
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  if (!t.vao || !t['ket-qua']) { console.error('Dùng: --vao=<vao.jsonl> --ket-qua=<ket-qua.jsonl>'); process.exit(2); }
  const ketQua = docJsonl(t['ket-qua']);
  if (t.ban !== undefined && t.ban !== '1' && t.ban !== '2') { console.error('--ban chỉ nhận 1 hoặc 2'); process.exit(2); }
  const ban2 = t.ban ? t.ban === '2' : ketQua.some((k) => String(k.loiNhac || '').endsWith('@2'));
  const maTax = ban2 && t.tax ? new Set(Object.keys(JSON.parse(fs.readFileSync(String(t.tax), 'utf8')))) : null;
  const tk = ban2 ? cham2(docJsonl(t.vao), ketQua, { maTax }) : cham(docJsonl(t.vao), ketQua);
  if (ban2 && !t.json) {
    console.log(`[bản 2] đầu vào ${tk.vao} | có kết quả ${tk.coKetQua} | bóc được ${tk.bocDuoc} | đủ khoá ${tk.duKhoa} | dữ kiện nguyên văn ${tk.duKienNguyenVan}/${tk.duKien} | có mã VN ${tk.coMaVN} (hợp lệ ${tk.maVNHopLe}) | trả lời có dẫn ${tk.traLoiCoDan}/${tk.traLoiCoKhong} | nhóm dễ nhầm có căn cứ ${tk.nhomCoCanCu}/${tk.nhomDeNham} | mâu thuẫn ${tk.mauThuan} | lộ ${tk.lo}`);
    console.log(`đạt: ${JSON.stringify(tk.dat)}${tk.loiMau.length ? ` | lỗi mẫu: ${JSON.stringify(tk.loiMau)}` : ''}`);
    process.exit(tk.datHet ? 0 : 1);
  }
  if (t.json) console.log(JSON.stringify(tk));
  else {
    console.log(`đầu vào ${tk.vao} | có kết quả ${tk.coKetQua} | bóc được JSON ${tk.bocDuoc} | đủ khoá ${tk.duKhoa} | câu trích nguyên văn ${tk.cauNguyenVan}/${tk.cauTrich} | lộ ${tk.lo} | ms trung vị ${tk.msTrungVi}`);
    console.log(`đạt: ${JSON.stringify(tk.dat)}${tk.loiMau.length ? ` | lỗi mẫu: ${JSON.stringify(tk.loiMau)}` : ''}`);
  }
  process.exit(tk.datHet ? 0 : 1);
}
