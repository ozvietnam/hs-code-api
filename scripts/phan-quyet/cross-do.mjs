#!/usr/bin/env node
// Dò số phán quyết phân loại CROSS của Hải quan Mỹ (rulings.cbp.gov) qua đường tra từng phán quyết công khai
// GET /api/ruling/<số> (không cần khoá; tìm kiếm và tải hàng loạt của trang có captcha nên KHÔNG dùng, không vượt).
// Dữ liệu là tài liệu chính phủ liên bang Mỹ (data.gov ghi giấy phép usa.gov/government-works): miền công cộng.
// Chạy chậm, ngắt rồi chạy lại được (bỏ qua khối đã xong). Thứ tự mặc định: dãy N mới nhất trước (HS 2017/2022).
// Ra: <ra>/tho/<khối>.jsonl (mỗi phán quyết một dòng, bỏ đường dẫn tệp tạm `url`), <ra>/trang-thai.json.
// Dùng: node scripts/phan-quyet/cross-do.mjs --ra=<thư mục> [--day=N370000-N000001,H350000-H000001] [--luong=3] [--nghi-ms=900] [--so-khoi=n]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DAY_MAC_DINH = 'N370000-N000001,H350000-H000001';
const KHOI = 1000;
const GOC_API = 'https://rulings.cbp.gov/api/ruling/';
const GIU = ['rulingNumber', 'rulingDate', 'collection', 'subject', 'categories', 'tariffs', 'text', 'revokedBy', 'revokes',
  'modifiedBy', 'modifies', 'relatedRulings', 'operationallyRevoked', 'isUsmca', 'isNafta', 'documentVersion'];

/** "N370000-N000001" → { tienTo: 'N', so: 6, tu: 370000, den: 1, buoc: -1 }. */
export function phanTichDay(s) {
  const m = /^([A-Z]*)(\d+)-([A-Z]*)(\d+)$/.exec(String(s || '').trim());
  if (!m || m[1] !== m[3] || m[2].length !== m[4].length) throw new Error(`dãy sai: ${s}`);
  const tu = Number(m[2]); const den = Number(m[4]);
  return { tienTo: m[1], so: m[2].length, tu, den, buoc: tu >= den ? -1 : 1 };
}
export const soPhanQuyet = (d, n) => `${d.tienTo}${String(n).padStart(d.so, '0')}`;

/** Chia dãy thành khối 1000 số theo thứ tự đi; tên khối = tiền tố + phần số chia 1000 (vd N360). */
export function chiaKhoi(d) {
  const lo = Math.min(d.tu, d.den); const hi = Math.max(d.tu, d.den);
  const ks = []; for (let k = Math.floor(lo / KHOI); k <= Math.floor(hi / KHOI); k += 1) ks.push(k);
  if (d.buoc < 0) ks.reverse();
  return ks.map((k) => {
    const a = Math.max(lo, k * KHOI); const b = Math.min(hi, k * KHOI + KHOI - 1);
    const so = []; for (let n = a; n <= b; n += 1) so.push(n);
    if (d.buoc < 0) so.reverse();
    return { ten: `${d.tienTo}${String(k).padStart(Math.max(1, d.so - 3), '0')}`, so };
  });
}

/** Bản ghi gọn từ JSON của API (bỏ url tạm và trường rỗng). */
export function gonPhanQuyet(j) {
  const o = {};
  for (const k of GIU) {
    const v = j?.[k];
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
    o[k] = v;
  }
  return o.rulingNumber ? o : null;
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

async function goi(so, { nghiMs }) {
  for (let lan = 0; lan < 6; lan += 1) {
    let res;
    try {
      res = await fetch(GOC_API + encodeURIComponent(so), {
        headers: { Accept: 'application/json', 'User-Agent': 'hs-research-crawler/1.0' },
        signal: AbortSignal.timeout(30000),
      });
    } catch { await ngu(nghiMs * (2 ** lan) + 2000); continue; }
    if (res.status === 404) return { trang: 404 };
    if (res.ok) { try { return { trang: 200, j: await res.json() }; } catch { return { trang: 'json-loi' }; } }
    if (res.status === 429 || res.status >= 500) {
      const sau = Number(res.headers.get('retry-after'));
      await ngu(Number.isFinite(sau) && sau > 0 ? sau * 1000 : nghiMs * (2 ** lan) + 5000);
      continue;
    }
    return { trang: res.status };
  }
  return { trang: 'het-lan' };
}

/** Chạy dò; trả trạng thái. goiFn thay được để kiểm thử không mạng. */
export async function chay({ ra, day = DAY_MAC_DINH, luong = 3, nghiMs = 900, gioiHanKhoi = Infinity, goiFn = goi, ghiLog = console.log }) {
  fs.mkdirSync(path.join(ra, 'tho'), { recursive: true });
  const tepTT = path.join(ra, 'trang-thai.json');
  const tt = fs.existsSync(tepTT) ? JSON.parse(fs.readFileSync(tepTT, 'utf8')) : { xong: {}, tong: { thay: 0, khong: 0, loi: 0 } };
  let soKhoi = 0;
  for (const chuoi of String(day).split(',')) {
    const d = phanTichDay(chuoi);
    for (const k of chiaKhoi(d)) {
      if (tt.xong[k.ten]) continue;
      if (soKhoi >= gioiHanKhoi) return tt;
      soKhoi += 1;
      const tep = path.join(ra, 'tho', `${k.ten}.jsonl`);
      fs.writeFileSync(tep, ''); // khối dở dang chạy lại từ đầu
      const dem = { thay: 0, khong: 0, loi: 0 };
      let i = 0;
      const tho = async () => {
        while (i < k.so.length) {
          const so = soPhanQuyet(d, k.so[i]); i += 1;
          const r = await goiFn(so, { nghiMs });
          if (r.trang === 200) {
            const g = gonPhanQuyet(r.j);
            if (g) { fs.appendFileSync(tep, JSON.stringify(g) + '\n'); dem.thay += 1; } else dem.loi += 1;
          } else if (r.trang === 404) dem.khong += 1;
          else { dem.loi += 1; ghiLog(`loi ${so} ${r.trang}`); }
          await ngu(nghiMs);
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, luong) }, tho));
      if (dem.loi > k.so.length / 4) {
        ghiLog(`khoi ${k.ten} qua nhieu loi (${dem.loi}), dung de xem lai`);
        fs.writeFileSync(tepTT, JSON.stringify(tt));
        return tt;
      }
      tt.xong[k.ten] = dem;
      for (const x of ['thay', 'khong', 'loi']) tt.tong[x] += dem[x];
      fs.writeFileSync(tepTT, JSON.stringify(tt));
      ghiLog(`${new Date().toISOString()} khoi ${k.ten}: thay ${dem.thay}, khong ${dem.khong}, loi ${dem.loi} | tong thay ${tt.tong.thay}`);
    }
  }
  return tt;
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  if (!t.ra) { console.error('Dùng: node scripts/phan-quyet/cross-do.mjs --ra=<thư mục> [--day=...] [--luong=3] [--nghi-ms=900] [--so-khoi=n]'); process.exit(2); }
  chay({ ra: t.ra, day: t.day || DAY_MAC_DINH, luong: Number(t.luong || 3), nghiMs: Number(t['nghi-ms'] || 900), gioiHanKhoi: t['so-khoi'] ? Number(t['so-khoi']) : Infinity })
    .then((tt) => { console.log(`xong: ${JSON.stringify(tt.tong)}`); })
    .catch((e) => { console.error(e); process.exit(1); });
}
