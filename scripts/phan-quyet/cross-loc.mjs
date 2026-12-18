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
import { lamSachCross } from './lap-vao-doc.mjs';

// Danh xưng + tối đa 2 chữ viết hoa liền sau (tên người). Không có lượng từ lồng nhau: tuyến tính.
const RE_TEN = /\b(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+[A-Z][A-Za-z'’-]{0,30}(?:\s+[A-Z][A-Za-z'’-]{0,30})?/g;
// Số điện thoại Mỹ: (212) 637-7020, 212-637-7020, 212.637.7020 — kể cả khi chữ dính liền sau ("4486Website").
const RE_DT = /\(?(?<!\d)\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;
// Tên cán bộ sau chức danh viết tắt: "NIS Judy Lee" (không đụng "NIS 231").
const RE_CAN_BO = /\b(NIS|Import Specialist)\s+[A-Z][a-z'’-]{1,30}(?:\s+[A-Z][a-z'’-]{1,30})?/g;
// Bên xin phán quyết: "on behalf of [your client,] Công ty X (Thành phố, ST)".
const RE_BEN_XIN = /on behalf of (?:your client,? )?[^.()]{1,80}(?:\([^)]{0,60}\))?/g;

export function cheNguoi(s) {
  let ten = 0; let dt = 0; let ben = 0;
  const ra = xoaThuDienTu(String(s || ''))
    .replace(RE_TEN, () => { ten += 1; return '[tên]'; })
    .replace(RE_CAN_BO, (m, chuc) => { ten += 1; return `${chuc} [tên]`; })
    .replace(RE_BEN_XIN, () => { ben += 1; return 'on behalf of [bên xin]'; })
    .replace(RE_DT, () => { dt += 1; return '[điện thoại]'; });
  return { ra, ten, dt, ben };
}

/** Các mã HTS phân loại hàng (bỏ Chương 99), giữ thứ tự, bỏ trùng. */
export function cacMaPhanLoai(tariffs) {
  const ds = String(tariffs || '').split(',').map((x) => x.trim()).filter((x) => /^\d{4}\.\d{2}(?:\.\d{2,4}){0,2}$/.test(x) && !x.startsWith('99'));
  return [...new Set(ds)];
}

/** Một phán quyết thô → bản ghi công khai, hoặc { bo: lý do }. */
export function locMot(j) {
  if (!j || typeof j !== 'object' || !/^[A-Z]{1,2}\d{5,6}$/.test(String(j.rulingNumber || ''))) return { bo: 'so-sai' };
  const cacMa = cacMaPhanLoai(j.tariffs);
  if (!cacMa.length) return { bo: 'khong-ma-phan-loai' };
  const hs6 = cacMa[0].replace(/\D/g, '').slice(0, 6);
  const ch = Number(hs6.slice(0, 2));
  if (hs6.length !== 6 || ch < 1 || ch > 97) return { bo: 'ma-ngoai-97-chuong' };
  const sach = cheNguoi(lamSachCross(j.text));
  if (sach.ra.length < 200) return { bo: 'van-ngan' };
  const tieuDe = cheNguoi(j.subject);
  const thuHoi = [j.revokedBy, j.modifiedBy].flat().filter(Boolean).map(String);
  return {
    banGhi: {
      so: j.rulingNumber, ngay: String(j.rulingDate || '').slice(0, 10), loai: j.collection || null,
      tieuDe: tieuDe.ra, cacMa, hs6,
      biThuHoi: Boolean(j.operationallyRevoked) || thuHoi.length > 0, thuHoiBoi: thuHoi,
      van: sach.ra,
    },
    ten: sach.ten + tieuDe.ten, dt: sach.dt + tieuDe.dt, ben: sach.ben + tieuDe.ben,
  };
}

export function locThuMuc(tho) {
  const theoChuong = new Map(); const daCo = new Set();
  const tk = { doc: 0, giu: 0, trung: 0, bo: {}, cheTen: 0, cheDienThoai: 0, cheBenXin: 0, biThuHoi: 0, theoChuong: {} };
  for (const f of fs.readdirSync(tho).filter((x) => x.endsWith('.jsonl')).sort()) {
    for (const dong of fs.readFileSync(path.join(tho, f), 'utf8').split('\n')) {
      if (!dong.trim()) continue;
      tk.doc += 1;
      let j; try { j = JSON.parse(dong); } catch { tk.bo['json-hong'] = (tk.bo['json-hong'] || 0) + 1; continue; }
      if (daCo.has(j.rulingNumber)) { tk.trung += 1; continue; }
      const r = locMot(j);
      if (!r.banGhi) { tk.bo[r.bo] = (tk.bo[r.bo] || 0) + 1; continue; }
      daCo.add(j.rulingNumber);
      tk.giu += 1; tk.cheTen += r.ten; tk.cheDienThoai += r.dt; tk.cheBenXin += r.ben; if (r.banGhi.biThuHoi) tk.biThuHoi += 1;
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
