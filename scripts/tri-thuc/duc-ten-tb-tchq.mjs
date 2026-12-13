#!/usr/bin/env node
// scripts/tri-thuc/duc-ten-tb-tchq.mjs — #2987: đúc TÊN BỔ TRỢ từ thông báo phân loại (TB-TCHQ) vào nguồn của kho thực thể.
// Tất định, 0 lượt LLM, không mạng.
//
// Chỉ đọc NỬA DUC của kho thông báo (lib/tri-thuc/chia-doi-tb-tchq.js); nửa THU không bao giờ được đúc, cổng
// scripts/test-bo-thu-sach.mjs soát lại. Tên rút bằng lib/tri-thuc/ten-tu-thong-bao.js (đầu cụm tên khai + đầu cụm bản chất
// Hải quan ghi), đã lọc độ thuần: tên có mặt trong mô tả của từ hai nhóm 4 số trở lên thì bỏ.
//
// Ra: data/thuc-the/nguon/ten-tb-tchq-<chương>.jsonl, mỗi dòng một tên gắn vào một dòng biểu 8 số:
//   { ma: "bieu:<8 số>", ten, lopTen: "TEN_KHAI" | "BAN_CHAT", so: [số thông báo…], canCu: [nút tb:… nếu có], hoTro }
// scripts/tri-thuc/dung-thuc-the.mjs đọc tệp này và gắn tên vào thực thể nút của dòng đó với lớp BO_TRO (ADR-0005: tên là
// lời giải thích gắn vào nút luật, không phải công tắc chọn mã; không đụng chot, ketLuan, dinhNghia, thuoc).
//
// Dùng:  node scripts/tri-thuc/duc-ten-tb-tchq.mjs           (ghi tệp nguồn; sau đó dựng lại kho bằng dung-thuc-the.mjs)
//        node scripts/tri-thuc/duc-ten-tb-tchq.mjs --kiem    (không ghi; thoát mã 1 nếu tệp trong repo lệch với bản dựng lại)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { nuaCuaSo, lyDoBanGhiHong, chuanSoThongBao } = require('../../lib/tri-thuc/chia-doi-tb-tchq');
const { ducTen, chuan } = require('../../lib/tri-thuc/ten-tu-thong-bao');

const THU_MUC = path.join(GOC, 'data', 'thuc-the', 'nguon');
// Chương HOÃN, chưa ghi tệp nguồn (đo 13/12/2026 trên commit 594edbc13):
//   23, 71, 85, 87, 96: dựng lại kho bằng dung-thuc-the.mjs khi CHƯA thêm gì đã ra khác bản trong repo (kho lệch nguồn từ trước);
//   39: có chỉ mục vector data/thuc-the/39.e5.json, dựng lại với --khong-e5 sẽ xoá chỉ mục đó.
// Gỡ một chương khỏi danh sách này sau khi kho của chương đó dựng lại ra đúng bản trong repo.
export const CHUONG_HOAN = Object.freeze(['23', '39', '71', '85', '87', '96']);
const tenTep = (ch) => `ten-tb-tchq-${ch}.jsonl`;

/** Dựng nội dung các tệp nguồn từ kho trong repo. Trả { tep: Map(chương -> chuỗi jsonl), thongKe }. */
export function dungNguon() {
  const kho = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'precedents.json'), 'utf8'));
  const bieu = new Set();
  const tuLuatTheoNhom = new Map(); // nhóm 4 số -> Set từ trong chữ biểu thuế của nhóm và mọi dòng con
  for (const d of fs.readFileSync(path.join(GOC, 'data', 'luat-goc', 'bieu.jsonl'), 'utf8').split('\n')) {
    if (!d) continue;
    const o = JSON.parse(d);
    if (!o.id) continue;
    bieu.add(o.id);
    const so = String(o.id).slice(5);
    if (/^\d{4,}/.test(so)) {
      const nhom = so.slice(0, 4);
      if (!tuLuatTheoNhom.has(nhom)) tuLuatTheoNhom.set(nhom, new Set());
      for (const w of chuan(o.nguyenVan).match(/[\p{L}\p{N}\p{M}]+/gu) || []) tuLuatTheoNhom.get(nhom).add(w);
    }
  }
  const nutTb = new Map(); // "<số>|<mã 8 số>" -> id nút tb:
  for (const d of fs.readFileSync(path.join(GOC, 'data', 'luat-goc', 'thong-bao.jsonl'), 'utf8').split('\n')) {
    if (!d) continue;
    const o = JSON.parse(d);
    const ma = String(o.id || '').split(':').pop();
    if (o.id && o.so && /^\d{8}$/.test(ma)) { const k = `${chuanSoThongBao(o.so)}|${ma}`; if (!nutTb.has(k)) nutTb.set(k, o.id); }
  }
  const dem = { banGhiNuaDuc: 0, boHong: 0, boKhoaKhongPhai8So: 0, boMaKhongCoTrongBieu: 0 };
  const banGhi = [];
  for (const khoa of Object.keys(kho).sort()) {
    for (const o of kho[khoa]) {
      if (nuaCuaSo(o.tbTchqNumber) !== 'DUC') continue;
      dem.banGhiNuaDuc += 1;
      if (lyDoBanGhiHong(o)) { dem.boHong += 1; continue; }
      if (!/^\d{8}$/.test(khoa)) { dem.boKhoaKhongPhai8So += 1; continue; }
      if (!bieu.has(`bieu:${khoa}`)) { dem.boMaKhongCoTrongBieu += 1; continue; }
      banGhi.push({ ma: khoa, so: chuanSoThongBao(o.tbTchqNumber), moTa: o.productName });
    }
  }
  const r = ducTen(banGhi, { tuLuatTheoNhom });
  const theoChuong = new Map();
  for (const x of r.ten) {
    // Tên một từ dễ trùng tình cờ: chỉ giữ khi có từ hai mô tả trở lên cùng chứa nó.
    if (!x.ten.includes(' ') && x.hoTro < 2) { dem.boTenMotTuItHoTro = (dem.boTenMotTuItHoTro || 0) + 1; continue; }
    const ch = x.ma.slice(0, 2);
    if (CHUONG_HOAN.includes(ch)) { dem.boVeChuongHoan = (dem.boVeChuongHoan || 0) + 1; continue; }
    if (!theoChuong.has(ch)) theoChuong.set(ch, []);
    const canCu = x.so.map((s) => nutTb.get(`${s}|${x.ma}`)).filter(Boolean);
    theoChuong.get(ch).push(JSON.stringify({ ma: `bieu:${x.ma}`, ten: x.ten, lopTen: x.lop, so: x.so, canCu, hoTro: x.hoTro }));
  }
  const tep = new Map();
  let soDong = 0;
  for (const ch of [...theoChuong.keys()].sort()) { tep.set(ch, `${theoChuong.get(ch).join('\n')}\n`); soDong += theoChuong.get(ch).length; }
  return { tep, thongKe: { ...dem, ...r.thongKe, dongGhi: soDong, soChuong: tep.size } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { tep, thongKe } = dungNguon();
  const coSan = fs.existsSync(THU_MUC) ? fs.readdirSync(THU_MUC).filter((f) => /^ten-tb-tchq-\d{2}\.jsonl$/.test(f)).sort() : [];
  if (process.argv.includes('--kiem')) {
    const lech = [];
    for (const [ch, nd] of tep) { const p = path.join(THU_MUC, tenTep(ch)); if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== nd) lech.push(tenTep(ch)); }
    for (const f of coSan) if (!tep.has(f.slice(12, 14))) lech.push(`${f} (thừa)`);
    console.log(JSON.stringify(thongKe));
    console.log(lech.length ? `LỆCH ${lech.length} tệp: ${lech.slice(0, 10).join(', ')}` : `khớp ${tep.size} tệp`);
    process.exit(lech.length ? 1 : 0);
  }
  for (const f of coSan) if (!tep.has(f.slice(12, 14))) fs.rmSync(path.join(THU_MUC, f));
  for (const [ch, nd] of tep) fs.writeFileSync(path.join(THU_MUC, tenTep(ch)), nd);
  console.log(JSON.stringify(thongKe));
  console.log(`đã ghi ${tep.size} tệp vào data/thuc-the/nguon/; dựng lại kho: node scripts/tri-thuc/dung-thuc-the.mjs --chuong <NN> --khong-e5`);
}
