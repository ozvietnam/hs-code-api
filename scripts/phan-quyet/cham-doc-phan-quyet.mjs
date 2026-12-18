#!/usr/bin/env node
// Tự chấm kết quả "đọc phán quyết" (doc-phan-quyet.mjs) đối chiếu tệp đầu vào. Trượt ngưỡng → thoát mã 1.
//  - Đủ mục: mỗi id đầu vào có đúng một dòng kết quả.
//  - Bóc được JSON, đủ khoá, kiểu đúng.
//  - Câu canCuNguyenVan / lyDoNguyenVan phải có NGUYÊN VĂN trong văn bản (chỉ nới khoảng trắng, dấu nháy cong/thẳng).
//  - Không lộ thư điện tử, tên người kiểu "Mr./Ms.", mã HS 4+ chữ số trong các khoá mô tả.
// Dùng: node scripts/phan-quyet/cham-doc-phan-quyet.mjs --vao=<vao.jsonl> --ket-qua=<ket-qua.jsonl> [--json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KHOA = ['tenChungEn', 'tenChungVi', 'banChat', 'chatLieu', 'cauTao', 'kichThuoc', 'congDung', 'cachDung', 'noiDung', 'trangThai',
  'canCuNguyenVan', 'lyDoNguyenVan', 'dacDiemQuyetDinh', 'nhomDeNham', 'cauHoiNenHoi'];
const MANG = new Set(['chatLieu', 'canCuNguyenVan', 'lyDoNguyenVan', 'dacDiemQuyetDinh', 'nhomDeNham', 'cauHoiNenHoi']);
const MO_TA = ['tenChungEn', 'tenChungVi', 'banChat', 'chatLieu', 'cauTao', 'kichThuoc', 'congDung', 'cachDung', 'noiDung'];
export const NGUONG = { duMuc: 1, bocDuoc: 0.9, duKhoa: 0.9, nguyenVan: 0.8, lo: 0 };

const chuan = (s) => String(s || '').normalize('NFC').replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** Câu trích có nằm nguyên văn trong văn bản không (bỏ dấu câu cuối). */
export function coNguyenVan(cau, van) {
  const c = chuan(cau).replace(/[\s.…;:,]+$/u, '');
  return c.length >= 8 && chuan(van).includes(c);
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

export function laLo(b) {
  const chu = MO_TA.map((k) => JSON.stringify(b?.[k] ?? '')).join(' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(chu) || /\b(Mr|Ms|Mrs)\.\s/.test(chu) || /\b\d{4}\.\d{2}\b/.test(chu);
}

export function cham(vao, ketQua) {
  const theoId = new Map(); for (const k of ketQua) theoId.set(k.id, k);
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
  const tyLe = (a, b) => (b ? a / b : 1);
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

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  if (!t.vao || !t['ket-qua']) { console.error('Dùng: --vao=<vao.jsonl> --ket-qua=<ket-qua.jsonl>'); process.exit(2); }
  const doc = (p) => fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const tk = cham(doc(t.vao), doc(t['ket-qua']));
  if (t.json) console.log(JSON.stringify(tk));
  else {
    console.log(`đầu vào ${tk.vao} | có kết quả ${tk.coKetQua} | bóc được JSON ${tk.bocDuoc} | đủ khoá ${tk.duKhoa} | câu trích nguyên văn ${tk.cauNguyenVan}/${tk.cauTrich} | lộ ${tk.lo} | ms trung vị ${tk.msTrungVi}`);
    console.log(`đạt: ${JSON.stringify(tk.dat)}${tk.loiMau.length ? ` | lỗi mẫu: ${JSON.stringify(tk.loiMau)}` : ''}`);
  }
  process.exit(tk.datHet ? 0 : 1);
}
