#!/usr/bin/env node
// scripts/do-tu-chung-minh.mjs — Đo tuỳ chọn opts.tuChungMinh của bộ đi bậc theo SỐ CA SAI, không theo tỉ lệ.
//
// "Sai" ở đây có đúng một nghĩa: nhóm 4 số đúng của ca CÓ trong rổ mà bị mô-đun loại. Mục tiêu là 0 ca.
// Còn một ca sai thì kịch bản thoát mã 1 và in từng ca để sửa luồng, không được chỉnh ngưỡng cho đẹp số.
//
// Ba bộ ca, đều công khai:
//   tb50    : 50 ca thông báo phân loại (tests/bo-50-ca-tb-tchq.json);
//   4so200  : 200 ca nhóm 4 số (data/bo-chuan/4so-v1.jsonl + 4so-v2.jsonl). LƯU Ý: tên hàng của bộ này trùng nguồn đúc
//             kho thực thể (tên thị trường), nên không dùng bộ này để khen bằng chứng theo tên;
//   thu-sach: BỘ THỬ SẠCH (#2986) — nửa THU của kho thông báo phân loại theo lib/tri-thuc/chia-doi-tb-tchq.js, đã bỏ bản
//             ghi hỏng và ca trùng mô tả với nửa DUC. Nửa này không bao giờ được đúc vào từ điển.
// Ở đây bộ đi bậc vẫn bật kênh tiền lệ của phễu: nhóm đúng vì thế luôn có trong rổ, tức phép thử "có loại nhầm nhóm đúng
// không" gắt hơn chứ không dễ hơn. Muốn đo phễu có tìm ra nhóm đúng hay không thì dùng scripts/do-cac-truong-hop.mjs.
//
// Dùng:  node scripts/do-tu-chung-minh.mjs                  (cả ba bộ; thu-sach lấy cách 8 ca một, khoảng 5 phút)
//        node scripts/do-tu-chung-minh.mjs --buoc=1         (thu-sach đủ mọi ca, khoảng 20 phút)
//        node scripts/do-tu-chung-minh.mjs --bo=thu-sach    (chỉ một bộ; nhiều bộ thì cách nhau dấu phẩy)
// Chỉ đọc, 0 lượt LLM, không ghi vào data/ thật.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { diBacPhanLoai } = require('../lib/tri-thuc/bo-di-bac');
const { phanLoaiKho } = require('../lib/tri-thuc/chia-doi-tb-tchq');

function napBo(ten, buoc) {
  const ca = [];
  if (ten === 'tb50') {
    for (const c of JSON.parse(fs.readFileSync(path.join(GOC, 'tests/bo-50-ca-tb-tchq.json'), 'utf8')).cases) ca.push({ id: `tb-${c.stt}`, ten: c.cauKhach, nhomDung: [String(c.ma).slice(0, 4)] });
  } else if (ten === '4so200') {
    for (const tep of ['4so-v1.jsonl', '4so-v2.jsonl']) {
      for (const l of fs.readFileSync(path.join(GOC, 'data/bo-chuan', tep), 'utf8').split('\n')) {
        if (!l.trim()) continue;
        const o = JSON.parse(l);
        ca.push({ id: `${tep.slice(4, 6)}-${o.ca}`, ten: o.moTa, nhomDung: (o.nhom || []).map(String) });
      }
    }
  } else if (ten === 'thu-sach') {
    const r = phanLoaiKho(JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8')));
    r.ca.forEach((c, i) => { if (i % buoc === 0) ca.push({ id: c.id, ten: c.ten, nhomDung: c.nhomDung }); });
    const tk = r.thongKe;
    const soHong = Object.values(tk.hong).reduce((a, b) => a + b, 0);
    console.log(`[thu-sach] kho ${tk.banGhi} bản ghi | nửa THU ${tk.nuaThu} | bỏ ${soHong} bản ghi hỏng cả kho | bỏ ${tk.thuTrungTenNuaDuc} ca trùng mô tả nửa DUC | ca sạch ${tk.caThuSach} | đo ${ca.length} ca (cách ${buoc} ca lấy một)`);
  }
  return ca;
}

async function doBo(ten, buoc) {
  const ds = napBo(ten, buoc);
  const kq = { bo: ten, soCa: ds.length, apDung: 0, luotLoai: 0, caCoLoai: 0, sai: [], coBangChungTen: 0, nhomDungCoBangChungTen: 0 };
  for (const c of ds) {
    let r;
    try {
      r = await diBacPhanLoai({ tenHang: c.ten }, { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false, tuChungMinh: true });
    } catch (e) {
      kq.sai.push({ id: c.id, ten: c.ten.slice(0, 90), loi: String(e?.message || e).slice(0, 120) });
      continue;
    }
    const cm = r.ketQuaTuChungMinh;
    if (!cm) continue;
    if ((cm.coBangChung || []).length) {
      kq.coBangChungTen += 1;
      if (c.nhomDung.some((n) => cm.coBangChung.includes(n))) kq.nhomDungCoBangChungTen += 1;
    }
    if (!cm.apDung) continue;
    kq.apDung += 1;
    if (cm.biLoai.length) { kq.caCoLoai += 1; kq.luotLoai += cm.biLoai.length; }
    const loaiNham = c.nhomDung.filter((n) => (cm.roTruoc || []).includes(n) && cm.biLoai.some((x) => x.ma4 === n));
    if (loaiNham.length) kq.sai.push({ id: c.id, ten: c.ten.slice(0, 90), nhomDung: c.nhomDung, loaiNham, vatLieuHang: cm.vatLieuHang });
  }
  return kq;
}

const BO_HOP_LE = ['tb50', '4so200', 'thu-sach'];
const buoc = Number((process.argv.find((a) => a.startsWith('--buoc=')) || '--buoc=8').slice(7)) || 8;
const chonBo = (process.argv.find((a) => a.startsWith('--bo=')) || '').slice(5).split(',').map((x) => x.trim()).filter(Boolean);
const boLa = chonBo.filter((b) => !BO_HOP_LE.includes(b));
if (boLa.length) { console.error(`Bộ không có: ${boLa.join(', ')}. Chọn trong: ${BO_HOP_LE.join(', ')}`); process.exit(2); }
const cacBo = chonBo.length ? chonBo : BO_HOP_LE;
let tongSai = 0;
for (const ten of cacBo) {
  const k = await doBo(ten, buoc);
  tongSai += k.sai.length;
  console.log(`[${k.bo}] ${k.soCa} ca | áp dụng ${k.apDung} ca | loại ${k.luotLoai} lượt nhóm ở ${k.caCoLoai} ca | LOẠI NHẦM NHÓM ĐÚNG: ${k.sai.length} ca`);
  console.log(`    (ghi nhận, không dùng để loại) ca có nhóm mang bằng chứng tên: ${k.coBangChungTen}; nhóm đúng nằm trong số đó: ${k.nhomDungCoBangChungTen}`);
  for (const s of k.sai) console.log(`    SAI ${JSON.stringify(s)}`);
}
console.log(`do-tu-chung-minh: tổng số ca sai = ${tongSai}`);
process.exit(tongSai ? 1 : 0);
