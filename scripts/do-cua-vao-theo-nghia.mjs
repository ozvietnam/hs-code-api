#!/usr/bin/env node
// scripts/do-cua-vao-theo-nghia.mjs — M-88: đo cửa vào lớp thực thể khi bật TÌM THEO NGHĨA.
// Chạy 12 câu khách thật của #2577 (không thay đổi mẫu) + hiển thị RIÊNG ca bổ sung.
// In: đúng hạng 1 · đúng trong 3 hạng đầu · số ketLuan sai (ketLuan KHÔNG BAO GIỜ sinh từ thực thể tìm bằng nghĩa).
// Cổng: với cờ BẬT, đúng trong 3 hạng đầu ≥ 9/12 và số ketLuan sai = 0.
//
// Dùng:
//   node scripts/do-cua-vao-theo-nghia.mjs            # đo cả hai trạng thái (tắt rồi bật)
//   node scripts/do-cua-vao-theo-nghia.mjs --chi-bat  # chỉ đo trạng thái cờ TẮT
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { timTriThuc } = require('../lib/tri-thuc/cua-vao-cong.js');

// ĐÚNG THỰC THỂ ĐÚNG cho từng câu — lấy từ data/thuc-the/39.jsonl (không đoán mã HS từ trí nhớ).
const MU_12 = [
  ['móng tay giả', 'nhom:3926:ct:16#móng tay nhân tạo'],
  ['núm vú bình sữa em bé', 'nhom:3926:ct:14#núm vú giả'],
  ['bao cao su', 'nhom:3926:ct:14#bao cao su tránh thai'],
  ['vòng tránh thai', 'nhom:3926:ct:14#vòng tránh thai'],
  ['ống bơm tiêm bằng nhựa', 'nhom:3926:ct:14#ống của ống tiêm'],
  ['áo mưa nilon', 'nhom:3926:ct:3#áo mưa'],
  ['tượng nhựa trang trí', 'nhom:3926:ct:5#tượng nhỏ'],
  ['đinh vít bằng nhựa', 'nhom:3926:ct:8#các loại đinh vít'],
  ['hạt nhựa LLDPE pha silica', 'wco:390140:1#white granules'],
  ['cột lọc trao đổi ion', 'nhom:3926:ct:11#các cột trao đổi ion'],
  ['khay đựng trứng gà bằng nhựa', 'wco:392310:3#box for chicken eggs'],
  ['bìa còng nhựa đựng tài liệu', 'wco:392690:9#a photo album'],
];
// Ca bỔ SUNG — hiển thị riêng, KHÔNG tính vào cổng 12 câu.
const MU_THEM = [['xích nhựa 25x25', 'wco:392190:1#transmission or conveyor belts']];

async function doMot(cau, dungId) {
  const r = await timTriThuc(cau, { gioiHan: 10 });
  const ids = (r.thucThe || []).map((e) => e.id);
  const vi = ids.findIndex((x) => x.startsWith(dungId));
  const dau = (r.thucThe || [])[0];
  const ketLuanTuNghia = !!(r.ketLuan && dau && dau.timBang === 'nghia');
  return { vi, h1: vi === 0, h3: vi >= 0 && vi < 3, ketLuan: !!r.ketLuan, ketLuanTuNghia, dau: dau ? `${dau.id} [${dau.timBang || '-'}]` : '-' };
}

async function doBo(mu, nhan) {
  const hang = [];
  let h1 = 0; let h3 = 0; let klSai = 0;
  for (const [cau, dungId] of mu) {
    const k = await doMot(cau, dungId);
    hang.push({ cau, ...k });
    if (k.h1) h1 += 1;
    if (k.h3) h3 += 1;
    if (k.ketLuanTuNghia) klSai += 1;
  }
  console.log(`\n=== ${nhan} ===`);
  console.log('| câu | đúng hạng 1 | đúng trong 3 hạng đầu | thực thể đứng đầu |');
  console.log('|---|---|---|---|');
  for (const h of hang) console.log(`| ${h.cau} | ${h.h1 ? 'CÓ' : 'không'} | ${h.h3 ? 'CÓ' : 'không'} | ${h.dau} |`);
  console.log(`→ đúng hạng 1: ${h1}/${mu.length} · đúng trong 3 hạng đầu: ${h3}/${mu.length} · ketLuan sai (sinh từ thực thể tìm nghĩa): ${klSai}`);
  return { h1, h3, klSai, hang };
}

const chiBat = process.argv.includes('--chi-bat');
const ketQua = {};

// 1. Cờ TẮT (mặc định) — đường cũ, đo làm mốc.
delete process.env.TRI_THUC_THEO_NGHIA;
delete process.env.HS_TRI_THUC_THEO_NGHIA;
ketQua.tat = await doBo(MU_12, 'CỜ TẮT — khớp chữ như cũ (mặc định)');
if (!chiBat) {
  // 2. Cờ BẬT — có tìm nghĩa.
  process.env.TRI_THUC_THEO_NGHIA = 'on';
  ketQua.bat = await doBo(MU_12, 'CỜ BẬT — khớp chữ + tìm nghĩa');
  const them = await doBo(MU_THEM, 'CA BỔ SUNG (hiển thị riêng, KHÔNG tính vào cổng 12 câu)');
  ketQua.them = them;

  const ok = ketQua.bat.h3 >= 9 && ketQua.bat.klSai === 0;
  console.log(`\nCỔNG M-88: đúng trong 3 hạng đầu ${ketQua.bat.h3}/12 (cần ≥ 9) · ketLuan sai ${ketQua.bat.klSai} (cần 0) → ${ok ? 'ĐẠT' : 'TRƯỢC'}`);
  process.exit(ok ? 0 : 1);
}
process.exit(0);
