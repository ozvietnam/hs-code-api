#!/usr/bin/env node
// scripts/do-cac-truong-hop.mjs — Đo vòng quay lại Bước 0 và bảng "các trường hợp" (lib/tri-thuc/cac-truong-hop.js) theo SỐ CA.
//
// So hai cách trên cùng một ca:
//   (a) một cách đọc: chỉ câu tìm của Bước 0 như hiện nay (rổ 15 nhóm của phễu);
//   (b) nhiều cách đọc: quay lại Bước 0, đọc mô tả theo từng cách, gộp và thống kê (trả tối đa 20 nhóm).
// Đếm: nhóm đúng có mặt trong danh sách trả về, đứng đầu, trong 3 đầu.
// Thước đo "KHÔNG LỌT" (CEO 13/12): nhóm đúng còn trong tập giữ lại hay không, và tập đó to bao nhiêu:
//   tầng 1 = bảng xếp hạng; + nhomDaThay (nhóm phễu đã thấy); + nhomConLai (nhóm "chưa chi tiết ở nơi khác" của các chương có mặt);
//   + nhomTheoHoSo (nhóm theo hồ sơ chữ, lib/tri-thuc/ho-so-chu.js); + nhomTheoVe (hồ sơ chữ chấm riêng từng vế của mô tả); chương đúng có trong chuongGiu (3, 5, 8 chương đầu, mọi chương).
// Hai loại ca phải soi từng ca:
//   BI_BAC_NHAM : nhóm đúng bị gạch vì vật liệu (mục tiêu 0 ca, còn một ca thì kịch bản thoát mã 1);
//   TUT         : cách (a) có nhóm đúng trong 10 đầu mà cách (b) không còn (mục tiêu 0 ca, còn một ca thì thoát mã 1).
//   BAC_NHAM_CHUONG: chương của nhóm đúng nằm trong chuongBiBac (mục tiêu 0 ca, còn một ca thì thoát mã 1).
// Thước đo "LỌC CHƯƠNG TRƯỚC, NHÓM SAU" (CEO 13/12): vị trí nhóm đúng trong thuTuDoc (đứng đầu, 3, 5, 10, 20, 40 nhóm đầu), và hai
// phép canh không đẩy lùi: nhóm đúng đang đứng đầu bảng mà ra ngoài 3 nhóm đọc đầu; đang trong 10 đầu bảng mà ra ngoài thuTuDoc.
//
// Ba bộ ca công khai:
//   tb50     : 50 ca thông báo phân loại (tests/bo-50-ca-tb-tchq.json);
//   4so200   : 200 món ERP. Tên hàng của bộ này trùng nguồn đúc kho thực thể: số của bộ này đẹp hơn thực tế;
//   thu-sach : BỘ THỬ SẠCH (#2986) — nửa THU của kho thông báo phân loại theo lib/tri-thuc/chia-doi-tb-tchq.js, đã bỏ bản ghi
//              hỏng và ca trùng mô tả với nửa DUC. Đây là bộ để tin số: nửa này không bao giờ được đúc vào từ điển.
//   nua-duc  : BỘ KIỂM CHÉO PHÉP BÁC — mọi bản ghi lành của nửa DUC. Chỉ chạy khi gọi rõ --bo=nua-duc. Nửa này ĐÃ được đúc vào kho
//              thực thể và hồ sơ chữ, nên số "có mặt", "đứng đầu", "không lọt" trên bộ này vô nghĩa và KHÔNG được in. Bộ chỉ trả lời
//              một câu: các phép bác (trái vật liệu, trái trục, bác chương) có bác nhầm nhóm đúng hay chương đúng không. Phép bác là
//              luật viết tay, không học từ dữ liệu, nên nửa DUC là mẫu độc lập với bộ thu-sach dùng để chỉnh luật. 13/12 bộ này bắt
//              được ca 2151/TB-TCHQ (chiều rộng khai 1000 mm, giám định 68 mm) mà bộ thu-sach không có.
// Bộ nào lấy từ kho thông báo (tb50, thu-sach, nua-duc) thì TẮT kênh tiền lệ của phễu, kẻo phễu tìm lại đúng thông báo đang thử.
//
// Dùng:  node scripts/do-cac-truong-hop.mjs                  (cả ba bộ; thu-sach lấy cách 4 ca một, khoảng 2 phút)
//        node scripts/do-cac-truong-hop.mjs --buoc=1         (thu-sach đủ mọi ca, khoảng 5 phút)
//        node scripts/do-cac-truong-hop.mjs --bo=thu-sach    (chỉ một bộ; nhiều bộ thì cách nhau dấu phẩy)
//        node scripts/do-cac-truong-hop.mjs --bo=nua-duc --buoc=1   (kiểm chéo phép bác trên đủ nửa DUC, khoảng 4 phút)
// MỌI thay đổi phép bác (lib/tri-thuc/soi-truc.js, tu-chung-minh.js#traiVatLieu, chuongBiBac) phải chạy đủ HAI lệnh --buoc=1:
// bộ mặc định và --bo=nua-duc, cả hai thoát mã 0.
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
const { phanLoaiKho, nuaCuaSo, lyDoBanGhiHong, chuanSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');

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
  } else if (ten === 'thu-sach') {
    const r = phanLoaiKho(JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8')));
    const buoc = thamSo('buoc', 4);
    r.ca.forEach((c, i) => { if (i % buoc === 0) ca.push({ id: c.id, ten: c.ten, nhomDung: c.nhomDung }); });
    const tk = r.thongKe;
    const soHong = Object.values(tk.hong).reduce((a, b) => a + b, 0);
    console.log(`[thu-sach] kho ${tk.banGhi} bản ghi | nửa THU ${tk.nuaThu} | bỏ ${soHong} bản ghi hỏng cả kho ${JSON.stringify(tk.hong)} | bỏ ${tk.thuTrungTenNuaDuc} ca trùng mô tả nửa DUC | ca sạch ${tk.caThuSach} | đo ${ca.length} ca (cách ${buoc} ca lấy một)`);
  } else if (ten === 'nua-duc') {
    const kho = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
    const buoc = thamSo('buoc', 4);
    const daCo = new Set();
    let stt = 0;
    for (const khoa of Object.keys(kho).sort()) {
      if (!/^\d{4,8}$/.test(khoa)) continue;
      for (const o of (Array.isArray(kho[khoa]) ? kho[khoa] : [])) {
        if (nuaCuaSo(o && o.tbTchqNumber) !== 'DUC' || lyDoBanGhiHong(o)) continue;
        const n4 = khoa.slice(0, 4);
        const dau = `${chuanSoThongBao(o.tbTchqNumber)}|${String(o.productName).toLowerCase()}|${n4}`;
        if (daCo.has(dau)) continue;
        daCo.add(dau);
        if (stt % buoc === 0) ca.push({ id: `${khoa}:${chuanSoThongBao(o.tbTchqNumber)}`, ten: String(o.productName), nhomDung: [n4] });
        stt += 1;
      }
    }
    console.log(`[nua-duc] ${stt} bản ghi lành của nửa DUC (đã gộp bản trùng số, trùng mô tả, trùng nhóm) | đo ${ca.length} ca (cách ${buoc} ca lấy một)`);
  }
  return ca;
}

async function doBo(ten) {
  const chiPhepBac = ten === 'nua-duc';
  const ds = napBo(ten);
  const boKenh = ten === '4so200' ? [] : ['K_TIEN_LE'];
  const kq = { bo: ten, chiPhepBac, luotBac: 0, caCoBac: 0, soCa: ds.length, a: { co: 0, t1: 0, t3: 0 }, b: { co: 0, t1: 0, t3: 0 }, soCachDoc: 0, ms: 0, biBacNham: [], tut: [], giu: { t12: 0, t123: 0, t1234: 0, t12345: 0, ch3: 0, ch5: 0, ch8: 0, chMoi: 0, soNhom: 0, soChuong: 0, lonNhat: 0 }, doc: { t1: 0, t3: 0, t5: 0, t10: 0, t20: 0, t40: 0, dauBangRaNgoai3: 0, trong10RaNgoai40: 0 }, chuongBac: { luot: 0, ca: 0, nham: [] } };
  for (const c of ds) {
    const t0 = Date.now();
    const r = await lapCacTruongHop(c.ten, { boKenh });
    kq.ms += Date.now() - t0;
    kq.soCachDoc += r.vong.length;
    const cauDau = r.vong[0]?.cauTim || c.ten;
    const mot = chiPhepBac ? [] : ((await hopNhatUngVien4So({ truyVan: cauDau, gioiHanNhom: 15, boKenh })).ungVien4So || []).map((u) => String(typeof u === 'string' ? u : u.ma4));
    const nhieu = r.truongHop.map((x) => x.ma4);
    const cham = (ds4, k) => { const v = ds4.findIndex((m) => c.nhomDung.includes(m)); if (v >= 0) k.co += 1; if (v === 0) k.t1 += 1; if (v >= 0 && v < 3) k.t3 += 1; return v; };
    const va = cham(mot, kq.a);
    const vb = cham(nhieu, kq.b);
    const t12 = [...nhieu, ...(r.nhomDaThay || [])];
    const t123 = [...t12, ...(r.nhomConLai || [])];
    if (t12.some((m) => c.nhomDung.includes(m))) kq.giu.t12 += 1;
    if (t123.some((m) => c.nhomDung.includes(m))) kq.giu.t123 += 1;
    const t1234 = [...t123, ...(r.nhomTheoHoSo || [])];
    if (t1234.some((m) => c.nhomDung.includes(m))) kq.giu.t1234 += 1;
    const t12345 = [...t1234, ...(r.nhomTheoVe || [])];
    if (t12345.some((m) => c.nhomDung.includes(m))) kq.giu.t12345 += 1;
    const hc = (r.chuongGiu || []).findIndex((x) => c.nhomDung.some((m) => m.slice(0, 2) === x.ma2));
    if (hc >= 0) { kq.giu.chMoi += 1; if (hc < 3) kq.giu.ch3 += 1; if (hc < 5) kq.giu.ch5 += 1; if (hc < 8) kq.giu.ch8 += 1; }
    kq.giu.soNhom += t12345.length; kq.giu.soChuong += (r.chuongGiu || []).length; kq.giu.lonNhat = Math.max(kq.giu.lonNhat, r.kichThuoc || 0);
    // Thứ tự đọc (lọc chương trước, nhóm sau): nhóm đúng ở vị trí nào của thuTuDoc; và hai phép canh "không đẩy lùi".
    const vd = (r.thuTuDoc || []).findIndex((m) => c.nhomDung.includes(m));
    if (vd >= 0) for (const n of [1, 3, 5, 10, 20, 40]) if (vd < n) kq.doc[`t${n}`] += 1;
    if (vb === 0 && !(vd >= 0 && vd < 3)) kq.doc.dauBangRaNgoai3 += 1;
    if (vb >= 0 && vb < 10 && vd < 0) kq.doc.trong10RaNgoai40 += 1;
    const cb = r.chuongBiBac || [];
    if (cb.length) { kq.chuongBac.luot += cb.length; kq.chuongBac.ca += 1; }
    if (cb.some((x) => c.nhomDung.some((m) => m.slice(0, 2) === x.ma2))) kq.chuongBac.nham.push({ id: c.id, ten: c.ten.slice(0, 90), nhomDung: c.nhomDung, chuongBiBac: cb });
    const bac = r.biBac.filter((x) => c.nhomDung.includes(x.ma4)).map((x) => x.ma4);
    kq.luotBac += r.biBac.length; if (r.biBac.length) kq.caCoBac += 1;
    if (bac.length) kq.biBacNham.push({ id: c.id, ten: c.ten.slice(0, 90), nhomDung: c.nhomDung, biBac: bac, vatLieu: r.banChat.vatLieuNoiRo });
    else if (va >= 0 && va < 10 && vb < 0) kq.tut.push({ id: c.id, ten: c.ten.slice(0, 70), nhomDung: c.nhomDung, hangCu: va + 1 });
  }
  return kq;
}

const BO_MAC_DINH = ['tb50', '4so200', 'thu-sach'];
const BO_HOP_LE = [...BO_MAC_DINH, 'nua-duc'];
const chonBo = (process.argv.find((a) => a.startsWith('--bo=')) || '').slice(5).split(',').map((x) => x.trim()).filter(Boolean);
const boLa = chonBo.filter((b) => !BO_HOP_LE.includes(b));
if (boLa.length) { console.error(`Bộ không có: ${boLa.join(', ')}. Chọn trong: ${BO_HOP_LE.join(', ')}`); process.exit(2); }
const cacBo = chonBo.length ? chonBo : BO_MAC_DINH;
let tongBacNham = 0;
let tongTut = 0;
let tongBacNhamChuong = 0;
for (const ten of cacBo) {
  const k = await doBo(ten);
  tongBacNham += k.biBacNham.length;
  tongTut += k.tut.length;
  tongBacNhamChuong += k.chuongBac.nham.length;
  console.log(`[${k.bo}] ${k.soCa} ca | trung bình ${(k.soCachDoc / (k.soCa || 1)).toFixed(1)} cách đọc/ca | ${(k.ms / (k.soCa || 1)).toFixed(0)} ms/ca`);
  if (k.chiPhepBac) {
    console.log(`    KIỂM CHÉO PHÉP BÁC (không in số có mặt, đứng đầu, không lọt: nửa này đã được đúc nên các số đó vô nghĩa)`);
    console.log(`    ${k.luotBac} lượt bác nhóm ở ${k.caCoBac} ca | ${k.chuongBac.luot} lượt bác chương ở ${k.chuongBac.ca} ca | gói lớn nhất ${k.giu.lonNhat} byte`);
    console.log(`    BI_BAC_NHAM: ${k.biBacNham.length} ca | BAC_NHAM_CHUONG: ${k.chuongBac.nham.length} ca`);
    for (const s of k.biBacNham) console.log(`      BI_BAC_NHAM ${JSON.stringify(s)}`);
    for (const s of k.chuongBac.nham) console.log(`      BAC_NHAM_CHUONG ${JSON.stringify(s)}`);
    continue;
  }
  console.log(`    (a) một cách đọc:   nhóm đúng có mặt ${k.a.co}/${k.soCa} | đứng đầu ${k.a.t1} | trong 3 đầu ${k.a.t3}`);
  console.log(`    (b) nhiều cách đọc: nhóm đúng có mặt ${k.b.co}/${k.soCa} | đứng đầu ${k.b.t1} | trong 3 đầu ${k.b.t3}`);
  console.log(`    KHÔNG LỌT: tầng 1 ${k.b.co} | + nhóm đã thấy ${k.giu.t12} | + nhóm còn lại ${k.giu.t123} | + nhóm theo hồ sơ chữ ${k.giu.t1234} | + nhóm theo từng vế ${k.giu.t12345} (trung bình giữ ${(k.giu.soNhom / (k.soCa || 1)).toFixed(1)} nhóm/ca) | chương đúng trong 3 chương đầu ${k.giu.ch3}, 5 chương ${k.giu.ch5}, 8 chương ${k.giu.ch8}, mọi chương giữ ${k.giu.chMoi} (trung bình ${(k.giu.soChuong / (k.soCa || 1)).toFixed(1)} chương/ca) | gói lớn nhất ${k.giu.lonNhat} byte`);
  console.log(`    THỨ TỰ ĐỌC (thuTuDoc): nhóm đúng đứng đầu ${k.doc.t1} | trong 3 đầu ${k.doc.t3} | 5 đầu ${k.doc.t5} | 10 đầu ${k.doc.t10} | 20 đầu ${k.doc.t20} | 40 đầu ${k.doc.t40} | đang đứng đầu bảng mà ra ngoài 3 nhóm đọc đầu ${k.doc.dauBangRaNgoai3} ca | đang trong 10 đầu bảng mà ra ngoài thuTuDoc ${k.doc.trong10RaNgoai40} ca`);
  console.log(`    LỌC CHƯƠNG: ${k.chuongBac.luot} lượt bác chương ở ${k.chuongBac.ca} ca | BAC_NHAM_CHUONG: ${k.chuongBac.nham.length} ca`);
  for (const s of k.chuongBac.nham) console.log(`      BAC_NHAM_CHUONG ${JSON.stringify(s)}`);
  console.log(`    BI_BAC_NHAM: ${k.biBacNham.length} ca | TUT (cách cũ có, cách mới mất): ${k.tut.length} ca`);
  for (const s of k.biBacNham) console.log(`      BI_BAC_NHAM ${JSON.stringify(s)}`);
  for (const s of k.tut.slice(0, 20)) console.log(`      TUT ${JSON.stringify(s)}`);
}
console.log(`do-cac-truong-hop: số ca nhóm đúng bị bác nhầm = ${tongBacNham}; số ca tụt = ${tongTut}; số ca bác nhầm chương đúng = ${tongBacNhamChuong}`);
process.exit(tongBacNham || tongTut || tongBacNhamChuong ? 1 : 0);
