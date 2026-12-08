#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-61-62-94.mjs — Kiểm chứng nạp trọn lô Đ2 soat-chot cho Ch.61, 62 và phần còn lại Ch.94
// (6 mục CAN_HOI sang TEN_THI_TRUONG_CAN_HOI, 137 mục CAN_DIEU_KIEN gắn GIA_DINH_MO_TA, 56 mục GIU)
// và chuẩn hóa 5 cổng #2745 trên 3 chương (kèm đồng bộ liên chương 85.jsonl cho t94:0005). Tất định, chỉ đọc.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayKiem } from './tri-thuc/kiem-cau-hoi-thi-truong.mjs';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NGUON_DIR = path.join(GOC, 'data', 'thuc-the', 'nguon');
const { napThucThe } = require('../lib/tri-thuc/thuc-the.js');
const { chu, ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { timTriThuc, TRAN } = require('../lib/tri-thuc/cua-vao-cong.js');

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) { dat += 1; console.log('  ✓ ' + ten); }
  else { sai += 1; console.log('  ✗ ' + ten); }
};

// 1. Kiểm 5 cổng #2745 trên 3 chương (61, 62, 94)
const kq2745 = chayKiem({ chuong: ['61', '62', '94'] });
can(kq2745.tongLoi === 0, 'kiem-cau-hoi-thi-truong (61,62,94) đạt 0 lỗi (thucThe=' + kq2745.tong.thucTheCanHoi + ', cau=' + kq2745.tong.tongCauHoi + ')');

const byCh = { '61': napThucThe('61'), '62': napThucThe('62'), '85': napThucThe('85'), '94': napThucThe('94') };
const mapCh = {
  '61': new Map(byCh['61'].map((e) => [e.nguon, e])),
  '62': new Map(byCh['62'].map((e) => [e.nguon, e])),
  '85': new Map(byCh['85'].map((e) => [e.nguon, e])),
  '94': new Map(byCh['94'].map((e) => [e.nguon, e])),
};

// 2. Kiểm 56 mục GIU không gắn GIA_DINH_MO_TA và giữ nguyên mã chốt (tra theo chương đích)
const MUC_GIU = [["t62:0048","62"],["t62:0052","62"],["t62:0060","62"],["t62:0047","62"],["t62:0049","61"],["t62:0050","62"],["t62:0061","61"],["t62:0062","61"],["t62:0063","62"],["t62:0074","62"],["t62:0077","61"],["t62:0080","61"],["t94:0032","94"],["t94:0053","94"],["t94:0072","94"],["t94:0077","94"],["t94:0117","94"],["t94:0120","94"],["t94:0165","94"],["t94:0167","94"],["t94:0196","94"],["t94:0209","94"],["t94:0210","94"],["t94:0211","94"],["t94:0214","94"],["t94:0215","94"],["t94:0015","94"],["t94:0016","94"],["t94:0042","94"],["t94:0045","94"],["t94:0046","94"],["t94:0047","94"],["t94:0048","94"],["t94:0057","94"],["t94:0059","94"],["t94:0061","94"],["t94:0081","94"],["t94:0082","94"],["t94:0088","94"],["t94:0097","94"],["t94:0111","94"],["t94:0115","94"],["t94:0118","94"],["t94:0123","94"],["t94:0128","94"],["t94:0129","94"],["t94:0138","94"],["t94:0139","94"],["t94:0154","94"],["t94:0157","94"],["t94:0161","94"],["t94:0187","94"],["t94:0188","94"],["t94:0189","94"],["t94:0190","94"],["t94:0217","94"]];
const giuHong = MUC_GIU.filter(([id, ch]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA'));
});
can(MUC_GIU.length === 56 && giuHong.length === 0, '56/56 mục GIU giữ nguyên mã chốt và không có GIA_DINH_MO_TA (hỏng=' + giuHong.length + ')');

// 3. Kiểm 137 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn trong {61,62,85,94}.jsonl
const MUC_DK = [["t61:0000","61","chất liệu: Vải dệt kim sợi nhân tạo"],["t61:0001","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0013","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0016","61","chất liệu: Sợi tổng hợp"],["t61:0020","61","chất liệu: Vải dệt kim sợi nhân tạo"],["t61:0021","61","chất liệu: vải dệt kim polyester ; công dụng: giữ ấm"],["t61:0027","61","chất liệu: Vải dệt kim từ sợi nhân tạo"],["t61:0029","61","chất liệu: Sợi tổng hợp nhân tạo dệt kim"],["t61:0030","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0047","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0048","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0054","61","chất liệu: Vải dệt kim sợi tổng hợp"],["t61:0055","61","chất liệu: Vải nhung dệt kim sợi nhân tạo ; công dụng: Mặc ở nhà"],["t61:0059","61","chất liệu: vải dệt kim sợi bông ; công dụng: áo phông nam trung niên"],["t61:0073","61","chất liệu: vải dệt kim tổng hợp"],["t61:0076","61","chất liệu: sợi tổng hợp ; công dụng: giữ ấm và bảo vệ tay"],["t61:0078","61","chất liệu: vải dệt kim sợi tổng hợp"],["t61:0080","61","chất liệu: vải dệt kim sợi nhân tạo"],["t61:0084","61","chất liệu: vải dệt kim sợi tổng hợp ; công dụng: chống nắng"],["t61:0088","61","chất liệu: dệt kim 92 phần trăm cotton + 2 phần trăm nylon"],["t61:0092","61","chất liệu: cotton"],["t61:0105","61","chất liệu: vải dệt kim từ sợi nhân tạo ; công dụng: nữ"],["t61:0113","61","chất liệu: Vải dệt kim sợi nhân tạo ; công dụng: Trang phục người lớn"],["t61:0115","61","chất liệu: Vải dệt kim sợi nhân tạo ; công dụng: Nam giới trung niên"],["t61:0118","61","chất liệu: vải dệt kim từ sợi nhân tạo ; công dụng: quần xi líp"],["t61:0119","61","chất liệu: vải dệt kim từ sợi tổng hợp"],["t61:0124","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0129","61","chất liệu: dệt kim sợi tổng hợp nhân tạo ; công dụng: áo phông"],["t61:0133","61","chất liệu: vải dệt kim từ sợi tổng hợp ; công dụng: váy liền thân, có phối ren"],["t61:0134","61","chất liệu: vải dệt kim từ sợi tổng hợp ; công dụng: khăn quàng cổ"],["t61:0135","61","chất liệu: vải dệt kim sợi tổng hợp"],["t61:0137","61","chất liệu: vải dệt kim sợi nhân tạo"],["t61:0144","61","chất liệu: sợi tổng hợp dệt kim ; công dụng: giữ ấm"],["t61:0145","61","chất liệu: sợi nhân tạo ; công dụng: thời trang"],["t61:0146","61","chất liệu: Sợi tổng hợp"],["t61:0152","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0161","61","chất liệu: Lớp ngoài dệt kim 100 phần trăm nylon ; công dụng: Dùng cho người lớn"],["t61:0166","61","chất liệu: sợi tổng hợp, dệt kim ; công dụng: mặc trong"],["t61:0167","62","chất liệu: 95 phần trăm Polyester, 5 phần trăm Spandex, dệt thoi ; công dụng: mặc trong"],["t61:0170","61","chất liệu: Dệt kim cotton ; công dụng: Dùng cho người lớn"],["t61:0010","61","chất liệu: vải dệt kim từ sợi nhân tạo ; công dụng: áo khoác lông cho nữ"],["t61:0011","61","chất liệu: vải dệt kim sợi tổng hợp nhân tạo ; công dụng: tập yoga"],["t61:0033","61","chất liệu: vải dệt kim sợi nhân tạo"],["t61:0039","61","chất liệu: cotton"],["t61:0040","61","chất liệu: cotton ; công dụng: Mặc"],["t61:0045","61","chất liệu: Vải dù dệt kim ; công dụng: Làm đồ trang sức"],["t61:0069","61","chất liệu: vải dệt kim sợi tổng hợp nhân tạo"],["t61:0077","61","chất liệu: sợi tổng hợp nhân tạo ; công dụng: mặc"],["t61:0098","61","chất liệu: Vải dệt kim sợi tổng hợp nhân tạo ; công dụng: Trang phục"],["t61:0099","61","chất liệu: Vải dệt kim sợi tổng hợp nhân tạo"],["t61:0109","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0112","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0123","61","chất liệu: vải dệt kim từ sợi nhân tạo"],["t61:0140","61","chất liệu: vải dệt kim sợi tổng hợp nhân tạo"],["t61:0141","61","chất liệu: vải dệt kim sợi tổng hợp nhân tạo"],["t62:0001","62","chất liệu: Vải dệt kim sợi nhân tạo ; công dụng: Áo lót nữ"],["t62:0005","62","chất liệu: vải dệt thoi từ sợi tổng hợp"],["t62:0008","62","chất liệu: vải dệt thoi từ sợi nhân tạo ; công dụng: nam"],["t62:0011","62","chất liệu: 65 phần trăm polyester, 35 phần trăm cotton ; công dụng: Mặc"],["t62:0016","62","chất liệu: Vải lụa satin dệt vân từ sợi nhân tạo"],["t62:0020","61","chất liệu: vải dệt kim sợi tổng hợp nhân tạo"],["t62:0021","62","chất liệu: vải dệt thoi sợi tổng hợp"],["t62:0022","62","chất liệu: vải dệt thoi từ sợi tổng hợp"],["t62:0032","62","chất liệu: Vải dệt thoi sợi nhân tạo ; công dụng: Trang phục ngoài"],["t62:0036","62","chất liệu: vải dệt thoi từ sợi nhân tạo ; công dụng: áo khoác ngoài có mũ cho nam"],["t62:0039","62","chất liệu: vải dệt kim sợi nhân tạo"],["t62:0040","62","chất liệu: vải dệt kim sợi nhân tạo"],["t62:0046","62","chất liệu: 80 phần trăm Polyamide, 20 phần trăm Elastane, dệt kim"],["t62:0007","62","chất liệu: vải dệt trơn từ sợi nhân tạo ; công dụng: mùa đông nam"],["t62:0044","62","chất liệu: vải dệt kim từ sợi nhân tạo"],["t94:0011","94","chất liệu: inox 201 ; công dụng: Chứa đồ trong cửa hàng bánh mỳ"],["t94:0020","94","chất liệu: thủy tinh ; công dụng: nghi lễ tôn giáo"],["t94:0023","94","chất liệu: Sắt ; công dụng: Ngồi ăn"],["t94:0026","94","chất liệu: Mặt bàn gỗ ép công nghiệp đã xử lý nhiệt, chân sắt ; công dụng: Dùng làm việc trong văn phòng"],["t94:0037","94","chất liệu: nhựa"],["t94:0041","94","chất liệu: khung kim loại, mặt nhựa giả gỗ ; công dụng: ngồi"],["t94:0044","94","chất liệu: gỗ công nghiệp, thép không gỉ, vải, đệm mút ; công dụng: phòng ngủ"],["t94:0051","94","chất liệu: khung kim loại, mặt ghế vải tổng hợp ; công dụng: dã ngoại"],["t94:0054","94","chất liệu: khung gỗ dán plywood, đệm mút ; công dụng: ngồi"],["t94:0055","94","chất liệu: khung gỗ dán plywood, đệm mút ; công dụng: ngồi"],["t94:0063","94","chất liệu: khung gỗ thông, bọc vải, không nhồi đệm"],["t94:0066","94","chất liệu: Gỗ công nghiệp đã qua xử lý nhiệt bọc vải, nẹp nhôm ; công dụng: Ngăn giữa bàn làm việc văn phòng"],["t94:0067","94","chất liệu: khung gỗ thông, bọc vải, nhồi đệm, chân thép không gỉ ; công dụng: thư giãn"],["t94:0069","94","chất liệu: sắt ; công dụng: điều chỉnh ghế phụ ô tô"],["t94:0079","94","chất liệu: Kim loại và thủy tinh ; công dụng: Chiếu sáng và trang trí nội thất"],["t94:0091","94","chất liệu: vỏ nhựa, led dây ; công dụng: trang trí ngoài trời"],["t94:0103","94","chất liệu: mặt bàn gỗ dán Plywood, chân gang đúc ; công dụng: đồ nội thất phòng khách"],["t94:0112","94","chất liệu: Khung gỗ tạp, mặt tre"],["t94:0113","94","chất liệu: Khung gỗ tạp, mặt tre"],["t94:0114","94","chất liệu: nhựa + vải ; công dụng: xe tập đi cho trẻ em"],["t94:0127","94","chất liệu: nhựa"],["t94:0131","94","chất liệu: inox 201 ; công dụng: chứa đồ trong cửa hàng bánh mỳ"],["t94:0132","94","chất liệu: Nhôm ; công dụng: Lắp đặt trên cột đèn trang trí"],["t94:0143","94","chất liệu: Gỗ dán Plywood ; công dụng: Đặt sàn trang trí nội thất phòng khách"],["t94:0144","94","chất liệu: Gỗ dán Plywood ; công dụng: Đựng rượu trong phòng khách, đồ nội thất trưng bày gia đình"],["t94:0145","94","chất liệu: Gỗ dán Plywood ; công dụng: Đồ nội thất trong nhà tắm, chứa đựng đồ vật"],["t94:0146","94","chất liệu: Gỗ dán Plywood ; công dụng: Đồ nội thất trong phòng khách"],["t94:0153","94","chất liệu: nhựa tổng hợp ; công dụng: ngồi rửa xe"],["t94:0162","94","chất liệu: nhựa PVC ; công dụng: ngồi rửa xe ô tô"],["t94:0170","94","chất liệu: khung thép, mặt ghế nhựa ; công dụng: trẻ em"],["t94:0172","94","chất liệu: khung thép, mặt ghế vải dệt tổng hợp ; công dụng: ngồi đọc sách thư giãn"],["t94:0174","94","chất liệu: sắt sơn tĩnh điện ; công dụng: để dép đi trong nhà"],["t94:0176","94","chất liệu: khung gỗ công nghiệp xử lý nhiệt, đệm nhồi"],["t94:0186","94","chất liệu: Khung sắt kết hợp nhựa"],["t94:0192","94","chất liệu: gỗ ép công nghiệp ; công dụng: trưng bày trong phòng khách"],["t94:0202","94","chất liệu: khung gỗ thông, chân thép không gỉ, bọc vải, đã nhồi đệm"],["t94:0203","94","chất liệu: Khung gỗ thông, chân thép không gỉ, bọc vải, nhồi đệm ; công dụng: Ghế ngồi"],["t94:0205","94","chất liệu: khung sắt, đệm mút bọc vải dệt"],["t94:0000","94","công dụng: chiếu sáng sân vườn"],["t94:0002","94","chất liệu: nhôm đúc ; công dụng: chiếu sáng sân vườn"],["t94:0003","94","công dụng: đèn rọi chuyên dụng"],["t94:0005","85","chất liệu: nhôm, nhựa, thủy tinh ; công dụng: xe ô tô"],["t94:0006","94","chất liệu: nhựa, vải lưới ; công dụng: nằm tắm cho bé"],["t94:0007","94","chất liệu: nhựa ; công dụng: Trang trí sân khấu"],["t94:0010","94","chất liệu: silicon ; công dụng: trang trí tường nhà"],["t94:0022","94","công dụng: trang trí ban công"],["t94:0030","94","chất liệu: vải sợi tổng hợp ; công dụng: làm ấm (không có chức năng mát xa)"],["t94:0033","94","chất liệu: nhựa + led dây ; công dụng: trang trí ngoài trời"],["t94:0035","94","chất liệu: Nhựa ; công dụng: Ghế gội đầu"],["t94:0040","94","chất liệu: Sắt + nhựa ; công dụng: Che chắn ngoài trời"],["t94:0060","94","công dụng: trang trí ngoài trời"],["t94:0074","94","chất liệu: nhựa ; công dụng: Vỏ đèn chiếu sáng thông thường"],["t94:0095","94","chất liệu: vỏ silicone ; công dụng: trang trí ngoài trời"],["t94:0098","94","chất liệu: da thuộc tổng hợp, nhựa, sắt ; công dụng: nâng cấp ghế xe ô tô 7 chỗ"],["t94:0102","94","chất liệu: nhựa ; công dụng: trang trí, năng lượng mặt trời"],["t94:0122","94","chất liệu: Đui đèn bằng thép, chụp đèn bằng gốm ; công dụng: Chiếu sáng trang trí"],["t94:0124","94","chất liệu: Hợp kim nhôm và thủy tinh ; công dụng: Lắp đèn thả trần trang trí"],["t94:0134","94","công dụng: Trang trí ngoài trời"],["t94:0135","94","công dụng: Trang trí ngoài trời"],["t94:0136","94","chất liệu: sắt, nhựa"],["t94:0164","94","chất liệu: Kim loại ; công dụng: Ngồi thư giãn"],["t94:0178","94","chất liệu: khung thép, chân nhôm, mặt bọc da PU, đệm mút ; công dụng: ngồi"],["t94:0179","94","chất liệu: khung gỗ dán plywood, đệm mút ; công dụng: ngồi quầy bar"],["t94:0183","94","chất liệu: Gỗ dán Plywood ; công dụng: Ghế ngồi trang điểm"],["t94:0184","94","chất liệu: nhựa + đồng ; công dụng: trang trí sân khấu"],["t94:0199","94","chất liệu: hợp kim nhôm"],["t94:0201","94","chất liệu: thép sơn tĩnh điện ; công dụng: dùng để chứa, lắp đặt thiết bị mạng máy chủ"]];
const dkHong = MUC_DK.filter(([id, ch, dk]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk));
});
can(MUC_DK.length === 137 && dkHong.length === 0, '137/137 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn (hỏng=' + dkHong.length + ')');

// 4. Kiểm 6 mục CAN_HOI rút khỏi tệp chốt, dựng TEN_THI_TRUONG_CAN_HOI và vượt timTriThuc <= 8192 B
const docNguon = (ten) => JSON.parse(fs.readFileSync(path.join(NGUON_DIR, ten), 'utf8'));
const MUC_HOI = [
  { id: 't62:0018', ch: '62', ten: 'Găng tay', tepCu: 'ten-thi-truong-62.json', tepHoi: 'ten-thi-truong-can-hoi-62.json', bac: 4, cam: ['bông', 'giữ ấm'] },
  { id: 't62:0028', ch: '62', ten: 'Cà vạt', tepCu: 'ten-thi-truong-62.json', tepHoi: 'ten-thi-truong-can-hoi-62.json', bac: 4, cam: ['sợi tổng hợp'] },
  { id: 't94:0009', ch: '94', ten: 'Bàn học', tepCu: 'ten-thi-truong-94.json', tepHoi: 'ten-thi-truong-can-hoi-94.json', bac: 6, cam: ['gỗ MDF', 'khung thép'] },
  { id: 't94:0156', ch: '94', ten: 'Ghế', tepCu: 'ten-thi-truong-trong-tai-94.json', tepHoi: 'ten-thi-truong-can-hoi-94.json', bac: 6, cam: ['chỉ làm từ gỗ'] },
  { id: 't94:0031', ch: '94', ten: 'Đèn LED', tepCu: 'ten-thi-truong-trong-tai-94.json', tepHoi: 'ten-thi-truong-can-hoi-94.json', bac: 4, cam: ['máy may'] },
  { id: 't94:0152', ch: '94', ten: 'Đèn bàn LED', tepCu: 'ten-thi-truong-94.json', tepHoi: 'ten-thi-truong-can-hoi-94.json', bac: 4, cam: ['nhôm', 'sắt', 'nhựa ABS'] },
];

for (const m of MUC_HOI) {
  const rutSach = !docNguon(m.tepCu).some((x) => x.id === m.id);
  const trongHoi = docNguon(m.tepHoi).some((x) => x.id === m.id);
  const e = mapCh[m.ch].get('thi-truong:' + m.id);
  const cc = e?.hoiKhach?.canCuCau || [];
  const okGhim = cc.length > 0 && cc.every((g) => g.length > 0 && g.every((c) => Boolean(chu(c.id)) && ghim(c.id, c.trich).ok));
  const txt = [...(e?.hoiKhach?.cauHoi || []), ...(e?.hoiKhach?.thieu || [])].join(' ').toLowerCase();
  const koRo = m.cam.every((w) => !txt.includes(w.toLowerCase()));
  can(Boolean(rutSach && trongHoi && e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null && e.hoiKhach?.bac === m.bac && e.hoiKhach?.cach === 'SOAT_TRUC_TIEP_NGUON' && okGhim && koRo),
    m.id + ' ("' + m.ten + '") rút khỏi nguồn chốt + SOAT_TRUC_TIEP_NGUON + ghim đủ + 0 rò mô tả');
  const kq = await timTriThuc(m.ten, { batNghia: false });
  can(Boolean(kq && kq.ketLuan == null && kq.hoiKhach?.cauHoi?.length > 0 && kq.kichThuoc <= TRAN),
    'timTriThuc("' + m.ten + '") dừng hỏi (ketLuan=null, hoiKhach>0, gói=' + kq.kichThuoc + ' B <= ' + TRAN + ')');
}

// 5. Không tồn tại ký tự Hán tự / lỗi thay thế Unicode trong GIA_DINH_MO_TA và không sinh *.e5.json
let badChar = 0;
let badPct = 0;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
for (const e of [...byCh['61'], ...byCh['62'], ...byCh['85'], ...byCh['94']]) {
  for (const t of e.thuoc || []) {
    if (t.theo === 'GIA_DINH_MO_TA') {
      const dk = String(t.dieuKien || '');
      if (/[\u4e00-\u9fff\u0590-\u05ff\uFFFD]/.test(dk)) badChar++;
      if (dk.includes(KY_TU_PHAN_TRAM)) badPct++;
    }
  }
}
can(badChar === 0, '0 ký tự Hán tự/lạ trong toàn bộ GIA_DINH_MO_TA của Ch.61, 62, 85, 94');
can(badPct === 0, '0 ký tự phần trăm ASCII trong toàn bộ GIA_DINH_MO_TA của Ch.61, 62, 85, 94');
const coE5 = ['61', '62', '85', '94'].some((ch) => fs.existsSync(path.join(GOC, 'data', 'thuc-the', ch + '.e5.json')));
can(!coE5, 'Không sinh tệp .e5.json cho 61, 62, 85, 94');

console.log('kiem-soat-chot-dot2-61-62-94: ' + dat + '/' + (dat + sai) + ' ca dat');
if (sai > 0) process.exit(1);
