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

/**
 * Gắn xử lý ngắt cho script chạy lô ghi JSONL (doc-phan-quyet, doc-phan-quyet-2). Nhận SIGTERM/SIGINT ⇒ fsync, đóng tệp, thoát 143
 * NGAY, không ghi mục đang đọc dở. Lý do: bảng GPU gửi SIGTERM rồi ~2 giây sau mở lượt mới trên CÙNG tệp; chờ ghi nốt sẽ sinh dòng
 * trùng id. Mỗi dòng được ghi bằng writeSync + fsync trong một lượt vòng lặp sự kiện nên không có dòng dở; mục dở được đọc lại
 * ở lượt sau (lượt chạy lại chỉ bỏ id đã có bản ghi). demDangDo(): số mục đang đọc, chỉ để ghi nhật ký.
 */
export function ganDungNgay(fd, demDangDo = () => 0) {
  const xinDung = (tin) => {
    try { fs.fsyncSync(fd); fs.closeSync(fd); } catch { /* đã đóng */ }
    console.error(`nhận ${tin}: thoát ngay, bỏ ${demDangDo()} mục đang đọc dở (lượt sau đọc lại)`);
    process.exit(143);
  };
  process.once('SIGTERM', () => xinDung('SIGTERM'));
  process.once('SIGINT', () => xinDung('SIGINT'));
}

/** Phân tích cờ CLI `--khoa[=giaTri]` (mặc định `true` khi chỉ truyền `--khoa`). */
export function docCoCli(argv = process.argv.slice(2)) {
  const ra = {};
  for (const a of argv) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    if (m) ra[m[1]] = m[2] ?? true;
    else ra[a] = true;
  }
  return ra;
}

/** Đọc giá trị boolean từ cờ CLI (`--bin`, `--bin=true`, `--bin=1` -> true; `--bin=false`, `--bin=0` -> false). */
export const laCoBat = (v) => v === true || v === '1' || String(v).toLowerCase() === 'true';
