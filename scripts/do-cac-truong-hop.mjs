#!/usr/bin/env node
// scripts/do-cac-truong-hop.mjs — Đo vòng quay lại Bước 0 và bảng "các trường hợp" (lib/tri-thuc/cac-truong-hop.js) theo SỐ CA.
//
// So hai cách trên cùng một ca:
//   (a) một cách đọc: chỉ câu tìm của Bước 0 như hiện nay (rổ 15 nhóm của phễu);
//   (b) nhiều cách đọc: quay lại Bước 0, đọc mô tả theo từng cách, gộp và thống kê (trả tối đa 20 nhóm).
// Đếm: nhóm đúng có mặt trong danh sách trả về, đứng đầu, trong 3 đầu.
// Hai loại ca phải soi từng ca:
//   BI_BAC_NHAM : nhóm đúng bị gạch vì vật liệu (mục tiêu 0 ca, còn một ca thì kịch bản thoát mã 1);
//   TUT         : cách (a) có nhóm đúng trong 10 đầu mà cách (b) không còn (mục tiêu 0 ca, còn một ca thì thoát mã 1).
//
// Ba bộ ca công khai. Bộ nào lấy từ kho thông báo phân loại (tb50, tien-le) thì TẮT kênh tiền lệ của phễu, kẻo phễu tìm lại
// đúng thông báo đang thử. Bộ 4so200 có tên hàng trùng nguồn đúc kho thực thể: số của bộ này đẹp hơn thực tế.
//
// Dùng:  node scripts/do-cac-truong-hop.mjs                          (tb50 + 4so200, khoảng 1 phút)
//        node scripts/do-cac-truong-hop.mjs --tien-le [--thu=1] [--buoc=2]   (thêm mẫu tiền lệ; --buoc=2 lấy cách một ca)
// Chỉ đọc, 0 lượt LLM, không ghi vào data/ thật.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
const { hopNhatUngVien4So } = require('../lib/tri-thuc/hop-nhat-ung-vien');

const thamSo = (ten, macDinh) => Number((process.argv.find((a) => a.startsWith(`--${ten}=`)) || `--${ten}=${macDinh}`).split('=')[1]) || macDinh;

function napBo(ten) {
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
    const thu = thamSo('thu', 1);
    const buoc = thamSo('buoc', 1);
    let i = 0;
    for (const k of Object.keys(p).sort()) {
      if (!/^\d{4,8}$/.test(k)) continue;
      const x = (p[k] || [])[thu - 1];
      if (!x || !x.productName) continue;
      if (i % buoc === 0) ca.push({ id: `${k}:${x.tbTchqNumber}`, ten: x.productName, nhomDung: [k.slice(0, 4)] });
      i += 1;
    }
  }
  return ca;
}

async function doBo(ten) {
  const ds = napBo(ten);
  const boKenh = ten === '4so200' ? [] : ['K_TIEN_LE'];
  const kq = { bo: ten, soCa: ds.length, a: { co: 0, t1: 0, t3: 0 }, b: { co: 0, t1: 0, t3: 0 }, soCachDoc: 0, ms: 0, biBacNham: [], tut: [] };
  for (const c of ds) {
    const t0 = Date.now();
    const r = await lapCacTruongHop(c.ten, { boKenh });
    kq.ms += Date.now() - t0;
    kq.soCachDoc += r.vong.length;
    const cauDau = r.vong[0]?.cauTim || c.ten;
    const mot = ((await hopNhatUngVien4So({ truyVan: cauDau, gioiHanNhom: 15, boKenh })).ungVien4So || []).map((u) => String(typeof u === 'string' ? u : u.ma4));
    const nhieu = r.truongHop.map((x) => x.ma4);
    const cham = (ds4, k) => { const v = ds4.findIndex((m) => c.nhomDung.includes(m)); if (v >= 0) k.co += 1; if (v === 0) k.t1 += 1; if (v >= 0 && v < 3) k.t3 += 1; return v; };
    const va = cham(mot, kq.a);
    const vb = cham(nhieu, kq.b);
    const bac = r.biBac.filter((x) => c.nhomDung.includes(x.ma4)).map((x) => x.ma4);
    if (bac.length) kq.biBacNham.push({ id: c.id, ten: c.ten.slice(0, 90), nhomDung: c.nhomDung, biBac: bac, vatLieu: r.banChat.vatLieuNoiRo });
    else if (va >= 0 && va < 10 && vb < 0) kq.tut.push({ id: c.id, ten: c.ten.slice(0, 70), nhomDung: c.nhomDung, hangCu: va + 1 });
  }
  return kq;
}

const cacBo = ['tb50', '4so200', ...(process.argv.includes('--tien-le') ? ['tien-le'] : [])];
let tongBacNham = 0;
let tongTut = 0;
for (const ten of cacBo) {
  const k = await doBo(ten);
  tongBacNham += k.biBacNham.length;
  tongTut += k.tut.length;
  console.log(`[${k.bo}] ${k.soCa} ca | trung bình ${(k.soCachDoc / (k.soCa || 1)).toFixed(1)} cách đọc/ca | ${(k.ms / (k.soCa || 1)).toFixed(0)} ms/ca`);
  console.log(`    (a) một cách đọc:   nhóm đúng có mặt ${k.a.co}/${k.soCa} | đứng đầu ${k.a.t1} | trong 3 đầu ${k.a.t3}`);
  console.log(`    (b) nhiều cách đọc: nhóm đúng có mặt ${k.b.co}/${k.soCa} | đứng đầu ${k.b.t1} | trong 3 đầu ${k.b.t3}`);
  console.log(`    BI_BAC_NHAM: ${k.biBacNham.length} ca | TUT (cách cũ có, cách mới mất): ${k.tut.length} ca`);
  for (const s of k.biBacNham) console.log(`      BI_BAC_NHAM ${JSON.stringify(s)}`);
  for (const s of k.tut.slice(0, 20)) console.log(`      TUT ${JSON.stringify(s)}`);
}
console.log(`do-cac-truong-hop: số ca nhóm đúng bị bác nhầm = ${tongBacNham}; số ca tụt = ${tongTut}`);
process.exit(tongBacNham || tongTut ? 1 : 0);
