#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-39-94.mjs — Kiểm chứng nạp soat-chot Ch.39 & Ch.94 (cả mục nội chương và 9 mục liên chương 40/87/90),
// chuẩn hóa 5 cổng #2745 và gói #2776-A đèn bàn/đèn để bàn Ch.94. Tất định, chỉ đọc, không ghi dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayKiem } from './tri-thuc/kiem-cau-hoi-thi-truong.mjs';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { napThucThe } = require('../lib/tri-thuc/thuc-the.js');
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { timTriThuc } = require('../lib/tri-thuc/cua-vao-cong.js');

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) {
    dat += 1;
    console.log(`  ✓ ${ten}`);
  } else {
    sai += 1;
    console.log(`  ✗ ${ten}`);
  }
};

// 1. Kiểm 5 cổng #2745 trên 5 chương (39, 40, 87, 90, 94)
const kq2745 = chayKiem({ chuong: ['39', '40', '87', '90', '94'] });
can(kq2745.tongLoi === 0, `kiem-cau-hoi-thi-truong 5 chương (39,40,87,90,94) đạt 0 lỗi (tongCauHoi=${kq2745.tong.tongCauHoi})`);

const tt39 = napThucThe('39');
const tt40 = napThucThe('40');
const tt87 = napThucThe('87');
const tt90 = napThucThe('90');
const tt94 = napThucThe('94');
const byNguon39 = new Map(tt39.map((x) => [x.nguon, x]));
const byNguon40 = new Map(tt40.map((x) => [x.nguon, x]));
const byNguon87 = new Map(tt87.map((x) => [x.nguon, x]));
const byNguon90 = new Map(tt90.map((x) => [x.nguon, x]));
const byNguon94 = new Map(tt94.map((x) => [x.nguon, x]));

// 2. Mục GIU (13 ở Ch.39, 12 ở Ch.94) giữ nguyên mã chốt và không có GIA_DINH_MO_TA
const GIU_39 = [
  't39:0560', 't39:0615', 't39:0075', 't39:0611', 't39:0605', 't39:0516', 't39:0608',
  't39:0017', 't39:0621', 't39:0622', 't39:0631', 't39:0632', 't39:0251',
];
const GIU_94 = [
  't94:0194', 't94:0039', 't94:0110', 't94:0021', 't94:0043', 't94:0052', 't94:0064',
  't94:0092', 't94:0093', 't94:0168', 't94:0171', 't94:0175',
];
const kiemGiu = (ids, map) => ids.every((id) => {
  const e = map.get(`thi-truong:${id}`);
  return Boolean(
    e && e.chot?.ma
    && (e.quyTacTen === 'TEN_THI_TRUONG_DONG_THUAN' || e.quyTacTen === 'TEN_THI_TRUONG_TRONG_TAI')
    && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA')
  );
});
can(kiemGiu(GIU_39, byNguon39), `13/13 mục GIU Ch.39 giữ nguyên mã chốt`);
can(kiemGiu(GIU_94, byNguon94), `12/12 mục GIU Ch.94 giữ nguyên mã chốt`);

// 3. Mục CAN_DIEU_KIEN có dieuKienTuMoTa khác null (19 ở Ch.39, 36 ở Ch.94)
const DK_39 = [
  ['t39:0285', 'chất liệu: Polycaprolactone'],
  ['t39:0195', 'tấm rời ghép'],
  ['t39:0418', 'chất liệu: Nhựa ; công dụng: Đồ gia dụng'],
  ['t39:0028', 'chất liệu: nhựa ; công dụng: treo kệ dự phòng'],
  ['t39:0145', 'treo vật dán tường cố định, dùng trong xây lắp'],
  ['t39:0183', 'chất liệu: Nhựa PET'],
  ['t39:0422', 'chất liệu: nhựa ; công dụng: treo tường cố định bằng keo'],
  ['t39:0444', 'đựng đồ vệ sinh cá nhân, cố định bằng keo dán'],
  ['t39:0084', 'công dụng: văn phòng, trường học'],
  ['t39:0135', 'chất liệu: nhựa'],
  ['t39:0160', 'công dụng: Văn phòng và trường học'],
  ['t39:0166', 'công dụng: dùng trong văn phòng, trường học'],
  ['t39:0219', 'chất liệu: nhựa ; công dụng: chặn giấy trong văn phòng'],
  ['t39:0430', 'công dụng: đựng hồ sơ'],
  ['t39:0019', 'trang trí để bàn'],
  ['t39:0463', 'chất liệu: Nhựa ; công dụng: Phụ kiện rèm cửa'],
  ['t39:0470', 'bịt máng nhôm cho rèm gỗ tự động'],
  ['t39:0471', 'định hình rèm cửa'],
  ['t39:0300', 'treo hộp đựng sản phẩm trưng bày trên móc treo siêu thị'],
];
const DK_94 = [
  ['t94:0090', 'ghế ngồi hàng 2 cho xe 7 chỗ'],
  ['t94:0094', 'ghế ngồi ô tô 7 chỗ'],
  ['t94:0056', 'khung nhựa, trục nâng hạ sắt'],
  ['t94:0027', 'Khung gỗ tần bì bọc vải nhồi nệm'],
  ['t94:0177', 'chất liệu: gỗ công nghiệp'],
  ['t94:0142', 'mặt gỗ dán Plywood, chân gỗ cao su'],
  ['t94:0173', 'khung kim loại, đệm'],
  ['t94:0008', 'chất liệu: nhựa ; công dụng: ghế ngồi bệt'],
  ['t94:0050', 'chất liệu: nhựa đúc nguyên khối'],
  ['t94:0166', 'chất liệu: nhựa'],
  ['t94:0160', 'chất liệu: kim loại+vải'],
  ['t94:0169', 'chất liệu: sắt ; công dụng: dùng trong cửa hàng'],
  ['t94:0014', 'trang trí văn phòng'],
  ['t94:0070', 'gỗ dán Plywood ; công dụng: dùng cho phòng bếp'],
  ['t94:0038', 'gỗ MDF ; công dụng: trang trí trong phòng ngủ'],
  ['t94:0065', 'Khung gỗ thông kết hợp ván ép'],
  ['t94:0105', 'gỗ dán Plywood ; công dụng: chứa đựng quần áo, đồ nội thất trưng bày gia đình, phòng ngủ'],
  ['t94:0147', 'Gỗ dán Plywood ; công dụng: Nội thất phòng ngủ'],
  ['t94:0017', 'gỗ dán Plywood ; công dụng: đựng dụng cụ pha trà, đồ nội thất phòng khách'],
  ['t94:0049', 'gỗ ép công nghiệp ; công dụng: trong phòng khách'],
  ['t94:0104', 'gỗ dán Plywood ; công dụng: đồ nội thất phòng khách'],
  ['t94:0107', 'Gỗ dán Plywood ; công dụng: Phòng khách gia đình'],
  ['t94:0108', 'Gỗ dán Plywood ; công dụng: Phòng khách'],
  ['t94:0109', 'Gỗ dán Plywood ; công dụng: Phòng khách'],
  ['t94:0150', 'Gỗ dán Plywood ; công dụng: Đồ nội thất phòng khách gia đình'],
  ['t94:0151', 'gỗ dán Plywood ; công dụng: phòng khách gia đình'],
  ['t94:0180', 'Gỗ dán Plywood ; công dụng: Đồ nội thất phòng khách gia đình'],
  ['t94:0018', 'chất liệu: nhựa PP'],
  ['t94:0195', 'chất liệu: plastic'],
  ['t94:0140', 'chất liệu: đá nhân tạo'],
  ['t94:0080', 'Gỗ dán plywood'],
  ['t94:0013', 'chất liệu: thép'],
  ['t94:0121', 'chất liệu: sắt'],
  ['t94:0099', 'chất liệu: nhôm đúc'],
  ['t94:0100', 'chất liệu: nhôm'],
  ['t94:0141', 'chất liệu: nhôm'],
];
const kiemDk = (pairs, map) => pairs.every(([id, dk]) => {
  const e = map.get(`thi-truong:${id}`);
  return Boolean(e && e.chot?.ma && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk));
});
can(kiemDk(DK_39, byNguon39), `19/19 mục CAN_DIEU_KIEN có điều kiện mô tả Ch.39 đã gắn GIA_DINH_MO_TA`);
can(kiemDk(DK_94, byNguon94), `36/36 mục CAN_DIEU_KIEN có điều kiện mô tả Ch.94 đã gắn GIA_DINH_MO_TA`);

// 4. Toàn bộ 12 mục CAN_DIEU_KIEN null (3 nội chương + 9 liên chương 40/87/90) chuyển sang TEN_THI_TRUONG_CAN_HOI
const NULL_INTRA = [
  ['t39:0113', byNguon39],
  ['t94:0106', byNguon94],
  ['t94:0216', byNguon94],
];
const NULL_CROSS = [
  ['t40:0114', byNguon40],
  ['t40:0116', byNguon40],
  ['t40:0118', byNguon40],
  ['t40:0119', byNguon40],
  ['t40:0120', byNguon40],
  ['t40:0122', byNguon40],
  ['t40:0124', byNguon40],
  ['t87:0072', byNguon87],
  ['t90:0176', byNguon90],
];
const laCanHoiChuan = ([id, map]) => {
  const e = map.get(`thi-truong:${id}`);
  return Boolean(
    e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null
    && Array.isArray(e.hoiKhach?.cauHoi) && e.hoiKhach.cauHoi.length > 0
    && Array.isArray(e.hoiKhach?.canCuCau) && e.hoiKhach.canCuCau.length > 0
  );
};
const okNullIntra = NULL_INTRA.every(laCanHoiChuan);
const okNullCross = NULL_CROSS.every(laCanHoiChuan);
can(okNullIntra, '3/3 mục null nội chương (t39:0113, t94:0106, t94:0216) đã chuyển sang TEN_THI_TRUONG_CAN_HOI');
can(okNullCross, '9/9 mục null liên chương (7 t40:*, t87:0072, t90:0176) đã chuyển sang TEN_THI_TRUONG_CAN_HOI ở 40/87/90.jsonl');
can(okNullIntra && okNullCross, '12/12 mục null soat-chot 39 & 94 đã chuyển trọn sang TEN_THI_TRUONG_CAN_HOI');

// Kiểm chứng tệp nguồn chốt không còn 12 mục null (nội chương lẫn liên chương)
const docNguon = (ten) => JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'thuc-the', 'nguon', ten), 'utf8'));
const IDS_40 = ['t40:0114', 't40:0116', 't40:0118', 't40:0119', 't40:0120', 't40:0122', 't40:0124'];
const koConTrongChot = (
  !docNguon('ten-thi-truong-trong-tai-39.json').some((x) => x.id === 't39:0113')
  && !docNguon('ten-thi-truong-94.json').some((x) => x.id === 't94:0106' || x.id === 't94:0216')
  && !docNguon('ten-thi-truong-40.json').some((x) => IDS_40.includes(x.id))
  && !docNguon('ten-thi-truong-trong-tai-87.json').some((x) => x.id === 't87:0072')
  && !docNguon('ten-thi-truong-90.json').some((x) => x.id === 't90:0176')
);
can(koConTrongChot, '12/12 mục null đã được rút khỏi các tệp nguồn chốt tương ứng');

// 5. Gói #2776-A: 4 thực thể đèn bàn/đèn để bàn tại Ch.94 và kiểm thử thật qua timTriThuc
const IDS_2776 = ['t94:0218', 't94:0219', 't94:0220', 't94:0221'];
const ok2776ThucThe = IDS_2776.every((id) => {
  const e = byNguon94.get(`thi-truong:${id}`);
  return Boolean(
    e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null
    && e.thuoc.some((t) => t.nut === 'bieu:9405')
    && e.thuoc.some((t) => t.nut === 'bieu:8513')
    && e.hoiKhach?.cauHoi.some((q) => /9405\.21/.test(q) && /9405\.29/.test(q) && /85\.13/.test(q))
  );
});
can(ok2776ThucThe, '4/4 thực thể #2776-A (Đèn bàn, Đèn để bàn, Đèn học để bàn, Đèn ngủ để bàn) đủ thuộc 94.05/85.13 và câu hỏi');

const kqPinSac = await timTriThuc('đèn bàn LED pin sạc');
can(
  kqPinSac.thucThe.some((e) => e.id.startsWith('thi-truong:t94:0218#'))
  && kqPinSac.ketLuan == null,
  'timTriThuc("đèn bàn LED pin sạc") trả thực thể đèn bàn ở Cửa A, 0 tự chốt mù 9405.42',
);

for (const cum of ['đèn để bàn', 'đèn bàn', 'đèn học để bàn', 'đèn ngủ để bàn']) {
  const r = await timTriThuc(cum);
  const q = (r.hoiKhach?.cauHoi || []).join(' ');
  can(
    r.thucThe.length > 0 && r.ketLuan == null && Boolean(r.hoiKhach)
    && /9405\.21/.test(q) && /9405\.29/.test(q) && /85\.13/.test(q) && !/9405\.42/.test(q),
    `timTriThuc("${cum}") kích hoạt hoiKhach phân biệt 9405.21 vs 9405.29 + loại trừ 85.13, 0 tự chốt mù`,
  );
}

// 6. Toàn bộ canCuCau trong 39, 40, 87, 90, 94.jsonl ghim nguyên văn được
let hongGhim = 0;
for (const e of [...tt39, ...tt40, ...tt87, ...tt90, ...tt94]) {
  if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
  for (const cc of e.hoiKhach?.canCuCau || []) {
    for (const c of cc) {
      if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
    }
  }
}
can(hongGhim === 0, `Mọi trích dẫn canCuCau trong 39/40/87/90/94.jsonl ghim nguyên văn được (lỗi=${hongGhim})`);

console.log(`kiem-soat-chot-dot2-39-94: ${dat}/${dat + sai} ca dat`);
if (sai > 0) process.exit(1);
