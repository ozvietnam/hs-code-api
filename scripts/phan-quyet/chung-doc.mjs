// Hàm dùng chung cho các script đọc phán quyết (lap-vao-doc, doc-phan-quyet, cham-doc-phan-quyet).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

/** Đọc JSONL, nhận cả .gz. Dòng hỏng bị bỏ. */
export function docJsonl(tep) {
  const buf = fs.readFileSync(tep);
  const chu = /\.gz$/i.test(tep) || (buf[0] === 0x1f && buf[1] === 0x8b) ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
  const ra = [];
  for (const l of chu.split('\n')) { if (!l.trim()) continue; try { ra.push(JSON.parse(l)); } catch { /* dòng ghi dở */ } }
  return ra;
}

/** Tệp đang chạy là tệp chính (đi qua cả symlink). */
export function laTepChinh(metaUrl) {
  if (!process.argv[1]) return false;
  try { return fs.realpathSync(fileURLToPath(metaUrl)) === fs.realpathSync(path.resolve(process.argv[1])); } catch { return false; }
}

/** Số nguyên dương từ chuỗi; không hợp lệ → ném lỗi (không chạy im với NaN). */
export function soDuong(gt, ten, macDinh) {
  if (gt === undefined || gt === null || gt === '') return macDinh;
  const n = Number(gt);
  if (!Number.isFinite(n) || n < 1 || Math.floor(n) !== n) throw new Error(`${ten} phải là số nguyên dương (nhận "${gt}")`);
  return n;
}

// Thư điện tử: xét TỪNG TỪ (tách theo khoảng trắng) — tuyến tính, không regex quay lui trên chuỗi dài.
const LA_THU = /^[^@\s]{1,64}@[^@\s.]{1,63}(\.[^@\s.]{1,63})+$/;
const catDau = (w) => w.replace(/^[<(["'“‘]+/, '').replace(/[>)\]"'”’.,;:!?]+$/, '');
export const coThuDienTu = (s) => String(s || '').split(/\s+/).some((w) => w.includes('@') && LA_THU.test(catDau(w)));
export const xoaThuDienTu = (s) => String(s || '').split(/(\s+)/).map((w) => (w.includes('@') && LA_THU.test(catDau(w)) ? '[thư điện tử đã bỏ]' : w)).join('');

const TU_ANH = new Set(['the', 'of', 'and', 'is', 'a', 'to', 'in', 'with', 'for', 'which', 'are', 'by', 'as', 'or', 'it', 'be', 'on', 'from', 'this', 'that']);
/** Văn bản tiếng Anh: đủ 20 từ và tỉ lệ từ chức năng tiếng Anh từ 0,15. */
export function laTiengAnh(s) {
  const tu = String(s || '').toLowerCase().match(/[a-z]+/g) || [];
  if (tu.length < 20) return false;
  let d = 0; for (const t of tu) if (TU_ANH.has(t)) d += 1;
  return d / tu.length >= 0.15;
}
