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
//   tien-le : thông báo phân loại trong data/precedents.json, mỗi mã lấy thông báo thứ --thu (mặc định 1). Đây là mẫu
//             độc lập với kho thực thể, khoảng 1.250 ca cho mỗi giá trị --thu.
//
// Dùng:  node scripts/do-tu-chung-minh.mjs                       (tb50 + 4so200, khoảng 2 phút)
//        node scripts/do-tu-chung-minh.mjs --tien-le             (thêm mẫu tiền lệ, khoảng 8 phút)
//        node scripts/do-tu-chung-minh.mjs --tien-le --thu=2     (mẫu tiền lệ khác: thông báo thứ 2 của mỗi mã)
// Chỉ đọc, 0 lượt LLM, không ghi vào data/ thật.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { diBacPhanLoai } = require('../lib/tri-thuc/bo-di-bac');

function napBo(ten, thu) {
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
  } else if (ten === 'tien-le') {
    const p = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
    for (const k of Object.keys(p).sort()) {
      if (!/^\d{4,8}$/.test(k)) continue;
      const x = (p[k] || [])[thu - 1];
      if (x && x.productName) ca.push({ id: `${k}:${x.tbTchqNumber}`, ten: x.productName, nhomDung: [k.slice(0, 4)] });
    }
  }
  return ca;
}

async function doBo(ten, thu) {
  const ds = napBo(ten, thu);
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

const coTienLe = process.argv.includes('--tien-le');
const thu = Number((process.argv.find((a) => a.startsWith('--thu=')) || '--thu=1').slice(6)) || 1;
const cacBo = ['tb50', '4so200', ...(coTienLe ? ['tien-le'] : [])];
let tongSai = 0;
for (const ten of cacBo) {
  const k = await doBo(ten, thu);
  tongSai += k.sai.length;
  console.log(`[${k.bo}${ten === 'tien-le' ? ` thứ ${thu}` : ''}] ${k.soCa} ca | áp dụng ${k.apDung} ca | loại ${k.luotLoai} lượt nhóm ở ${k.caCoLoai} ca | LOẠI NHẦM NHÓM ĐÚNG: ${k.sai.length} ca`);
  console.log(`    (ghi nhận, không dùng để loại) ca có nhóm mang bằng chứng tên: ${k.coBangChungTen}; nhóm đúng nằm trong số đó: ${k.nhomDungCoBangChungTen}`);
  for (const s of k.sai) console.log(`    SAI ${JSON.stringify(s)}`);
}
console.log(`do-tu-chung-minh: tổng số ca sai = ${tongSai}`);
process.exit(tongSai ? 1 : 0);
