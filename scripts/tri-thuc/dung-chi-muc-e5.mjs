// scripts/tri-thuc/dung-chi-muc-e5.mjs — M-88: dựng chỉ mục vector e5 cho lớp thực thể.
// Véc-tơ của `ten` và các `tenKhac`: tiền tố "passage: ", mean pooling, normalize — ĐÚNG cấu hình
// Xenova/multilingual-e5-small dtype q8 của lib/embed-pool.js (dùng CHUNG khoiTaoModel(), không nạp bản thứ hai).
// Tất định: id sắp xếp, thứ tự chuỗi cố định (ten trước, rồi tenKhac theo thứ tự trong tệp), số làm tròn 6 chữ số
// ⇒ dựng hai lần ra cùng tệp. Mô hình không nạp được → KHÔNG ghi chỉ mục, tệp .jsonl vẫn giữ nguyên.
//
// Dùng:
//   node scripts/tri-thuc/dung-chi-muc-e5.mjs --chuong 39
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const thamSo = (ten, mac) => { const i = process.argv.indexOf(ten); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : mac; };

/**
 * Dựng chỉ mục e5 từ danh sách bản ghi thực thể.
 * @returns {Promise<{ghi:boolean, tep?:string, soChuoi:number, chieu?:number, lyDo?:string}>}
 */
export async function dungChiMucE5(banGhi, chuong, { tepRa, soLamTron = 1e6 } = {}) {
  const tep = tepRa || path.join(REPO, 'data', 'thuc-the', `${chuong}.e5.json`);
  try {
    const pool = require(path.join(REPO, 'lib', 'embed-pool.js'));
    const ext = await pool.khoiTaoModel();
    // Thực thể có tên không đổi thì giữ vector đã có: cùng mô hình, và máy khác nhau lệch vài chữ số cuối làm cả tệp đổi theo.
    let cu = {};
    try { const x = JSON.parse(fs.readFileSync(tep, 'utf8')); if (x.khoa === 'thuc-the-e5@1' && x.dtype === 'q8') cu = x.the || {}; } catch { cu = {}; }
    const chuoi = [];
    for (const r of banGhi) for (const s of [r.ten, ...(r.tenKhac || []).map((x) => x.ten)]) {
      if (typeof s === 'string' && s.trim()) chuoi.push({ id: r.id, ten: s.trim() });
    }
    const theo = new Map();
    let chieu = 0;
    const tenTheoId = new Map();
    for (const c of chuoi) { if (!tenTheoId.has(c.id)) tenTheoId.set(c.id, []); tenTheoId.get(c.id).push(c.ten); }
    for (const c of chuoi) {
      const co = cu[c.id];
      if (co && JSON.stringify(co.ten) === JSON.stringify(tenTheoId.get(c.id)) && co.vec?.length === co.ten.length) {
        theo.set(c.id, co); chieu ||= co.vec[0].length; continue;
      }
      if (!theo.has(c.id)) theo.set(c.id, { ten: [], vec: [] });
      const o = theo.get(c.id);
      o.ten.push(c.ten);
      const out = await ext([`passage: ${c.ten}`], { pooling: 'mean', normalize: true });
      chieu = out.dims[1];
      const arr = Array.from(out.odata || out.data).slice(0, chieu);
      o.vec.push(arr.map((x) => Math.round(x * soLamTron) / soLamTron));
    }
    const the = {};
    for (const id of [...theo.keys()].sort()) the[id] = theo.get(id);
    const idx = {
      khoa: 'thuc-the-e5@1',
      moHinh: 'Xenova/multilingual-e5-small',
      dtype: 'q8',
      pooling: 'mean',
      normalize: true,
      chieu,
      chuong: String(chuong).padStart(2, '0'),
      the,
    };
    fs.mkdirSync(path.dirname(tep), { recursive: true });
    fs.writeFileSync(tep, JSON.stringify(idx, null, 1) + '\n');
    return { ghi: true, tep, soChuoi: chuoi.length, chieu };
  } catch (e) {
    return { ghi: false, soChuoi: 0, lyDo: String(e && e.message || e).slice(0, 200) };
  }
}

// CLI: dựng chỉ mục từ tệp .jsonl sẵn có (KHÔNG ghi lại .jsonl — tránh đổi dấu thời gian trong bản ghi).
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const chuong = String(thamSo('--chuong', '39')).padStart(2, '0');
  const tepJsonl = path.join(REPO, 'data', 'thuc-the', `${chuong}.jsonl`);
  if (!fs.existsSync(tepJsonl)) { console.error(`khong co ${tepJsonl}`); process.exit(1); }
  const banGhi = fs.readFileSync(tepJsonl, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const r = await dungChiMucE5(banGhi, chuong);
  console.log(JSON.stringify({ chuong, ...r, tep: r.tep ? path.relative(REPO, r.tep) : null }, null, 1));
  process.exit(r.ghi ? 0 : 1);
}
