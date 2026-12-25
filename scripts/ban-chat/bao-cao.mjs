#!/usr/bin/env node
/**
 * Báo cáo toàn kho về thẻ bản chất (ADR-0023). Tất định, 0 LLM. In số đo để ghi vào PR (L7), không ghi tệp.
 *
 *   node scripts/ban-chat/bao-cao.mjs            bảng tổng
 *   node scripts/ban-chat/bao-cao.mjs --thieu    thêm danh sách nhóm mà tên nhóm nêu nét thứ năm nhưng sổ tay chưa có điều kiện
 */
import { createRequire } from 'node:module';
import { cacNhom, dungTheChoNhom } from './kho-the.mjs';

const require = createRequire(import.meta.url);
const { napBangTruc } = require('../../lib/ban-chat/bang-truc.js');

const { bang } = napBangTruc();
const nhom = cacNhom();
const dem = Object.fromEntries(bang.net.map((n) => [n.id, { dung: 0, nguoiThay: 0, chuaThay: 0, khongDung: 0, coDieuKien: 0, trongLoiVan: 0, chiTrongLoiVan: 0, chiTrongTenDong: 0, haiPhieu: 0, bac: { 4: 0, 6: 0, 8: 0 } }]));
const canCu = {}; const thieuNet5 = [];
let soDieuKien = 0; let tenLoai = 0; let viTri = 0; let chuaXep = 0; let khongNetNao = 0; let coTienLe = 0; let tienLeMoi = 0;
for (const n of nhom) {
  const the = dungTheChoNhom(n);
  soDieuKien += the.soDieuKien; tenLoai += the.ngoaiThuoc['ten.loaiHang'] || 0; viTri += the.ngoaiThuoc['ngoai.viTriTrongDanhMuc'] || 0; chuaXep += the.chuaXep;
  if (!the.netDung.length) khongNetNao += 1;
  if (the.tienLe.tong) coTienLe += 1;
  if (the.tienLe.tuMoc) tienLeMoi += 1;
  for (const [lop, so] of Object.entries(the.canCu)) canCu[lop] = (canCu[lop] || 0) + so;
  for (const x of bang.net) {
    const t = the.net[x.id]; const d = dem[x.id];
    if (t.nguoiSoatThay) d.nguoiThay += 1;
    else if (t.trangThai === 'CO') d.dung += 1;
    if (t.trangThai === 'CHUA_THAY') d.chuaThay += 1;
    if (t.trangThai === 'KHONG_DUNG') d.khongDung += 1;
    if (t.soDieuKien) d.coDieuKien += 1;
    if (t.trongLoiVanNhom.length) d.trongLoiVan += 1;
    if (t.trongLoiVanNhom.length && !t.soDieuKien) d.chiTrongLoiVan += 1;
    if (t.trongTenDong.length) d.chiTrongTenDong += 1;
    if (t.trongHaiPhieu) d.haiPhieu += 1;
    if (t.bacSomNhat) d.bac[t.bacSomNhat] += 1;
  }
  const n5 = the.net.cheBien;
  if (n5.trongLoiVanNhom.length && !n5.soDieuKien) thieuNet5.push(`${n} (${n5.trongLoiVanNhom.flatMap((v) => v.cum).join(', ')})`);
}
console.log(`Số nhóm có sổ tay: ${nhom.length}`);
console.log(`Điều kiện mang tên dữ kiện: ${soDieuKien} — hỏi tên loại hàng: ${tenLoai}; vị trí trong Danh mục: ${viTri}; chưa xếp: ${chuaXep}; trên trục của 5 nét: ${soDieuKien - tenLoai - viTri - chuaXep}`);
console.log(`Nhóm máy chưa thấy dùng nét nào (sổ tay chỉ hỏi tên loại hàng): ${khongNetNao}`);
console.log('');
console.log('| Nét | Máy thấy nhóm dùng | Máy chưa thấy, chưa kiểm | Người soát xác nhận không dùng | Người soát chỉ ra, máy sót | Có điều kiện trong sổ tay | Tên nhóm tự nêu | Chỉ có trong tên nhóm | Chỉ có trong tên phân nhóm, dòng thuế | Chỉ hai mô hình thấy, đã đọc lại | Máy thấy sớm nhất ở bậc 4 | bậc 6 | bậc 8 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const x of bang.net) {
  const d = dem[x.id];
  console.log(`| ${x.so}. ${x.ten} | ${d.dung} | ${d.chuaThay} | ${d.khongDung} | ${d.nguoiThay} | ${d.coDieuKien} | ${d.trongLoiVan} | ${d.chiTrongLoiVan} | ${d.chiTrongTenDong} | ${d.haiPhieu} | ${d.bac[4]} | ${d.bac[6]} | ${d.bac[8]} |`);
}
console.log('');
console.log(`Lớp căn cứ của các điều kiện đã xếp: ${Object.entries(canCu).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`Nhóm có thông báo trong kho tiền lệ: ${coTienLe}; trong đó có thông báo từ 2022-12-01: ${tienLeMoi}`);
if (process.argv.includes('--thieu')) { console.log(''); console.log(`Tên nhóm nêu nét thứ năm nhưng sổ tay chưa có điều kiện (${thieuNet5.length} nhóm):`); for (const d of thieuNet5) console.log(`- ${d}`); }
