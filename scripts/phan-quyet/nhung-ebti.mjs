#!/usr/bin/env node
// Nhúng mô tả phán quyết EBTI (data/phan-quyet/ebti-en) bằng Xenova/multilingual-e5-small (q8) để tìm ca tương tự theo NGHĨA
// (câu hỏi tiếng Việt / tiếng Anh / tiếng Trung đều được). Ra tệp nhị phân: Int8 [n × 384] + đầu tệp JSON (số phán quyết theo
// đúng thứ tự napKho của lib/tri-thuc/ca-tuong-tu.js). Chạy được tiếp nếu ngắt (ghi từng lô).
// Dùng: node scripts/phan-quyet/nhung-ebti.mjs --ra=<tệp .bin> [--lo=32]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { napKho } = require('../../lib/tri-thuc/ca-tuong-tu.js');
export const CHIEU = 384;

/** Chữ đưa vào mô hình cho một phán quyết. */
export const chuNhung = (x) => `passage: ${String(x.moTa || '').slice(0, 480)} ${(x.tuKhoa || []).slice(0, 12).join(', ')}`.trim();

/** Float32 đã chuẩn hoá → Int8 (nhân 127, làm tròn, kẹp). */
export function luongTu(v) {
  const o = new Int8Array(v.length);
  for (let i = 0; i < v.length; i += 1) o[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
  return o;
}

/** Chạy tiếp sau khi ngắt: số vector đã ghi đủ; cắt phần byte lẻ của lô ghi dở để nối sau đúng biên CHIEU byte. */
export function catPhanLe(tepVec) {
  if (!fs.existsSync(tepVec)) return 0;
  const daCo = Math.floor(fs.statSync(tepVec).size / CHIEU);
  if (fs.statSync(tepVec).size !== daCo * CHIEU) fs.truncateSync(tepVec, daCo * CHIEU);
  return daCo;
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  if (!t.ra) { console.error('Dùng: node scripts/phan-quyet/nhung-ebti.mjs --ra=<tệp .bin> [--lo=32]'); process.exit(2); }
  const lo = Number(t.lo || 32);
  const kho = napKho();
  const n = kho.ds.length;
  const tepVec = `${t.ra}.vec`;
  fs.mkdirSync(path.dirname(path.resolve(tepVec)), { recursive: true });
  const daCo = catPhanLe(tepVec);
  const { khoiTaoModel } = require('../../lib/embed-pool.js'); // dùng chung một thực thể e5-small với đường tìm
  const e = await khoiTaoModel();
  const fd = fs.openSync(tepVec, 'a');
  const bd = Date.now();
  for (let i = daCo; i < n; i += lo) {
    const ds = kho.ds.slice(i, Math.min(n, i + lo));
    const out = await e(ds.map(chuNhung), { pooling: 'mean', normalize: true });
    const buf = Buffer.alloc(ds.length * CHIEU);
    for (let j = 0; j < ds.length; j += 1) Buffer.from(luongTu(out.data.subarray(j * CHIEU, (j + 1) * CHIEU)).buffer).copy(buf, j * CHIEU);
    fs.writeSync(fd, buf);
    const soLo = i / lo;
    if (soLo - Math.floor(soLo / 50) * 50 === 0) console.log(`${new Date().toISOString()} ${i + ds.length}/${n} (${Math.round((Date.now() - bd) / 1000)} giây)`);
  }
  fs.closeSync(fd);
  fs.writeFileSync(`${t.ra}.json`, JSON.stringify({ moHinh: 'Xenova/multilingual-e5-small q8', chieu: CHIEU, kieu: 'int8x127', n, so: kho.ds.map((x) => x.so) }));
  console.log(`xong ${n}`);
}
