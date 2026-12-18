#!/usr/bin/env node
// scripts/comtrade/tra.mjs — Tra thư viện UN Comtrade nội bộ (do thu-thap.mjs dựng) theo mã HS 4 hoặc 6 số.
//   node scripts/comtrade/tra.mjs 851713 [--ra=data/oz-export/comtrade]
//   node scripts/comtrade/tra.mjs 8517          # mọi mã 6 số thuộc nhóm 8517
// In theo năm: giá trị Việt Nam báo nhập từ Trung Quốc (CIF), giá trị Trung Quốc báo xuất sang Việt Nam (FOB), số lượng, đơn giá,
// tỷ trọng phương thức vận tải. Số liệu chỉ dùng nội bộ (xem ghi chú giấy phép trong thu-thap.mjs). Không dùng ký tự phần trăm ASCII.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function traMa(chiMuc, ma) {
  const m = String(ma || '').replace(/\D/g, '');
  if (m.length !== 4 && m.length !== 6) throw new Error('mã HS phải có 4 hoặc 6 số');
  return Object.values(chiMuc.hs6 || {}).filter((x) => x.hs6.startsWith(m));
}

const trieu = (v) => (v == null ? '-' : (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
const phan = (a, b) => (a == null || !b ? '-' : `${Math.round((a / b) * 1000) / 10} phần trăm`);

export function inMa(x) {
  const dong = [`${x.hs6}  ${x.moTaEn || ''}`];
  for (const nam of Object.keys(x.nam).sort()) {
    const vn = x.nam[nam]['vn-nhap'];
    const tq = x.nam[nam]['tq-xuat'];
    const vt = vn && vn.phuongThuc ? Object.entries(vn.phuongThuc).filter(([, v]) => v).map(([k, v]) => `${k} ${phan(v, vn.giaTriUSD)}`).join(', ') : '';
    dong.push(`  ${nam}: VN nhập ${trieu(vn && vn.giaTriUSD)} triệu USD${vn && vn.soLuong ? ` | ${Math.round(vn.soLuong).toLocaleString('vi-VN')} ${vn.donVi || ''} | đơn giá ${vn.donGiaUSD ? vn.donGiaUSD.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '-'} USD` : ''} | TQ xuất ${trieu(tq && tq.giaTriUSD)} triệu USD${vt ? ` | vận tải: ${vt}` : ''}`);
  }
  return dong.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ma = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const raArg = process.argv.find((a) => a.startsWith('--ra='));
  const ra = path.resolve(GOC, raArg ? raArg.slice(5) : 'data/oz-export/comtrade');
  const tep = path.join(ra, 'chi-muc-hs6.json');
  if (!fs.existsSync(tep)) { console.error(`Chưa có thư viện: ${tep} (chạy scripts/comtrade/thu-thap.mjs trước)`); process.exit(1); }
  const kq = traMa(JSON.parse(fs.readFileSync(tep, 'utf8')), ma);
  if (!kq.length) { console.log(`Không có mã ${ma} trong thư viện`); process.exit(0); }
  for (const x of kq) console.log(inMa(x));
}
