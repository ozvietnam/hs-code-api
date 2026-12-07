#!/usr/bin/env node
/**
 * Đo trọng số lát test từ log CI THẬT (không ước lượng tay).
 *
 *   node scripts/do-trong-so-lat.mjs <thư mục chứa npm-test-shard-*.log>
 *
 * Đọc cặp dòng `[i/N] (lát k/N · j/M) <lệnh>` + `↳ hoàn tất [i/N] sau <giây>s` do scripts/chay-danh-sach-test.mjs in ra,
 * in tổng phút từng lát và bảng `BANG_TRONG_SO_MAC_DINH` mới (giây thật × 1,15, chỉ bài ≥ 10s) để dán vào
 * scripts/chay-danh-sach-test.mjs. Tải log 8 lát của một run: artifact `npm-test-shard-*` của job test-shard.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function docThoiGian(thuMuc) {
  const tep = [];
  const duyet = (d) => {
    for (const ten of readdirSync(d)) {
      const p = path.join(d, ten);
      if (statSync(p).isDirectory()) duyet(p);
      else if (/^npm-test-shard-\d+\.log$/.test(ten)) tep.push(p);
    }
  };
  duyet(thuMuc);
  const giay = new Map();
  const tongLat = {};
  for (const p of tep.sort()) {
    let lenh = null; let lat = null;
    for (const dong of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = dong.trim().match(/^\[\d+\/\d+\] \(lát (\d+)\/\d+ · \d+\/\d+\) (.+)$/);
      if (m) { lat = m[1]; lenh = m[2]; continue; }
      const h = dong.match(/↳ hoàn tất \[\d+\/\d+\] sau ([\d.]+)s/);
      if (h && lenh) {
        const s = Number(h[1]);
        giay.set(lenh, Math.max(giay.get(lenh) || 0, s));
        tongLat[lat] = (tongLat[lat] || 0) + s;
        lenh = null;
      }
    }
  }
  return { giay, tongLat };
}

export function bangTrongSo(giay, { heSo = 1.15, nguong = 10 } = {}) {
  return [...giay.entries()].filter(([, s]) => s >= nguong).map(([l, s]) => [l, Math.round(s * heSo)])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const thuMuc = process.argv[2];
  if (!thuMuc) { console.error('Cách dùng: node scripts/do-trong-so-lat.mjs <thư mục log lát>'); process.exit(2); }
  const { giay, tongLat } = docThoiGian(thuMuc);
  for (const [k, s] of Object.entries(tongLat).sort()) console.log(`lát ${k}: ${(s / 60).toFixed(1)} phút`);
  console.log('\n// dán vào BANG_TRONG_SO_MAC_DINH (scripts/chay-danh-sach-test.mjs):');
  for (const [l, w] of bangTrongSo(giay)) console.log(`  '${l}': ${w},`);
}
