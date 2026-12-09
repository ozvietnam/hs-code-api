#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-64-95.mjs — Kiểm chứng nạp trọn lô Đ2 soat-chot đợt 3 cho Ch.64 (79 mục)
// và Ch.95 (90 mục chưa có dieuKienTuMoTa trong tổng 94 mục — tổng 169 mục soát):
// 70 GIU (5 Ch.64 + 65 Ch.95), 74 CAN_DIEU_KIEN mới (51 Ch.64 + 23 Ch.95) + 4 CAN_DIEU_KIEN sẵn có Ch.95,
// 25 CAN_HOI (23 Ch.64 + 2 Ch.95) sang TEN_THI_TRUONG_CAN_HOI, và 5 cổng #2745 trên 64, 95. Tất định, chỉ đọc.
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

// 1. Kiểm 5 cổng #2745 trên 2 chương (64, 95)
const kq2745 = chayKiem({ chuong: ['64', '95'] });
can(
  kq2745.tongLoi === 0,
  'kiem-cau-hoi-thi-truong (64,95) đạt 0 lỗi (thucThe=' + kq2745.tong.thucTheCanHoi + ', cau=' + kq2745.tong.tongCauHoi + ')',
);

const docNguon = (ten) => JSON.parse(fs.readFileSync(path.join(NGUON_DIR, ten), 'utf8'));
const byCh = { '64': napThucThe('64'), '95': napThucThe('95') };
const mapCh = {
  '64': new Map(byCh['64'].map((e) => [e.nguon, e])),
  '95': new Map(byCh['95'].map((e) => [e.nguon, e])),
};

// 2. Kiểm bảo toàn tổng số mục thị trường nguồn và tổng thực thể của Ch.64 & Ch.95
const dem64 = docNguon('ten-thi-truong-64.json').length + docNguon('ten-thi-truong-trong-tai-64.json').length + docNguon('ten-thi-truong-can-hoi-64.json').length;
const dem95 = docNguon('ten-thi-truong-95.json').length + docNguon('ten-thi-truong-trong-tai-95.json').length + docNguon('ten-thi-truong-can-hoi-95.json').length;
can(dem64 === 109 && byCh['64'].length === 194, 'Ch.64 giữ nguyên tổng nguồn thị trường (109) và thực thể biên dịch (194)');
can(dem95 === 104 && byCh['95'].length === 256, 'Ch.95 giữ nguyên tổng nguồn thị trường (104) và thực thể biên dịch (256)');

// 3. Kiểm 70 mục GIU (5 Ch.64 + 65 Ch.95) không gắn GIA_DINH_MO_TA và giữ nguyên mã chốt
const MUC_GIU = [
  ['t64:0000', '64', '64029990'], ['t64:0002', '64', '64029990'], ['t64:0004', '64', '64029990'],
  ['t64:0037', '64', '64029990'], ['t64:0068', '64', '64029990'],
  ['t95:0004', '95', '95069100'], ['t95:0006', '95', '95069100'], ['t95:0009', '95', '95069100'],
  ['t95:0012', '95', '95071000'], ['t95:0015', '95', '95069100'], ['t95:0016', '95', '95069100'],
  ['t95:0021', '95', '95069100'], ['t95:0032', '95', '95069100'], ['t95:0033', '95', '95069100'],
  ['t95:0034', '95', '95069100'], ['t95:0035', '95', '95069100'], ['t95:0036', '95', '95069100'],
  ['t95:0038', '95', '95069100'], ['t95:0040', '95', '95069100'], ['t95:0041', '95', '95069100'],
  ['t95:0045', '95', '95069100'], ['t95:0049', '95', '95069100'], ['t95:0056', '95', '95069990'],
  ['t95:0057', '95', '95065900'], ['t95:0064', '95', '95072000'], ['t95:0076', '95', '95069100'],
  ['t95:0086', '95', '95069100'], ['t95:0090', '95', '95079000'], ['t95:0091', '95', '95069100'],
  ['t95:0092', '95', '95069100'],
  ['t95:0001', '95', '95030060'], ['t95:0010', '95', '95030060'], ['t95:0013', '95', '95069100'],
  ['t95:0014', '95', '95063900'], ['t95:0019', '95', '95030010'], ['t95:0026', '95', '95030060'],
  ['t95:0028', '95', '95079000'], ['t95:0030', '95', '95069100'], ['t95:0037', '95', '95069100'],
  ['t95:0039', '95', '95069100'], ['t95:0044', '95', '95069100'], ['t95:0047', '95', '95069100'],
  ['t95:0048', '95', '95069100'], ['t95:0050', '95', '95069100'], ['t95:0052', '95', '95063900'],
  ['t95:0055', '95', '95030040'], ['t95:0059', '95', '95064090'], ['t95:0060', '95', '95051000'],
  ['t95:0062', '95', '95066900'], ['t95:0063', '95', '95069990'], ['t95:0065', '95', '95042020'],
  ['t95:0073', '95', '95030070'], ['t95:0074', '95', '95069100'], ['t95:0075', '95', '95030060'],
  ['t95:0077', '95', '95069990'], ['t95:0079', '95', '95069100'], ['t95:0082', '95', '95069100'],
  ['t95:0088', '95', '95069100'], ['t95:0093', '95', '95063900'], ['t95:0094', '95', '95030099'],
  ['t95:0095', '95', '95030021'], ['t95:0096', '95', '95030099'], ['t95:0097', '95', '95030060'],
  ['t95:0098', '95', '95030099'], ['t95:0099', '95', '95030099'], ['t95:0100', '95', '95030010'],
  ['t95:0101', '95', '95030050'], ['t95:0102', '95', '95030060'], ['t95:0103', '95', '95030040'],
  ['t95:0105', '95', '95044000'],
];
const giuHong = MUC_GIU.filter(([id, ch, ma]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma === ma && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA'));
});
can(MUC_GIU.length === 70 && giuHong.length === 0, '70/70 mục GIU giữ nguyên mã chốt và không có GIA_DINH_MO_TA (hỏng=' + giuHong.length + ')');

// 4. Kiểm 74 mục CAN_DIEU_KIEN mới (51 Ch.64 + 23 Ch.95) gắn đúng GIA_DINH_MO_TA nguyên văn + 4 mục sẵn có Ch.95
const MUC_DK = [
  ['t64:0005', '64', 'chất liệu: Nhựa PU'],
  ['t64:0006', '64', 'chất liệu: Nhựa PU giả da'],
  ['t64:0007', '64', 'chất liệu: vải canvas + cao su'],
  ['t64:0010', '64', 'chất liệu: Nhựa EVA'],
  ['t64:0014', '64', 'chất liệu: vải polyester, đế nhựa tổng hợp'],
  ['t64:0015', '64', 'chất liệu: nhựa giả da PU, nhựa+cao su lưu hóa'],
  ['t64:0018', '64', 'chất liệu: Nhựa PU'],
  ['t64:0020', '64', 'chất liệu: nhựa PU giả da, nhựa'],
  ['t64:0027', '64', 'chất liệu: nhựa PU'],
  ['t64:0032', '64', 'chất liệu: đế nhựa dẻo tổng hợp; mũ giày vải polyester'],
  ['t64:0034', '64', 'chất liệu: PU'],
  ['t64:0035', '64', 'chất liệu: nhựa xốp dẻo ; công dụng: đi trong nhà'],
  ['t64:0040', '64', 'chất liệu: đế nhựa, mũ giày da bò thuộc'],
  ['t64:0042', '64', 'chất liệu: nhựa PU giả da'],
  ['t64:0043', '64', 'chất liệu: PU'],
  ['t64:0044', '64', 'chất liệu: PU'],
  ['t64:0045', '64', 'chất liệu: PU'],
  ['t64:0047', '64', 'chất liệu: nhựa PU'],
  ['t64:0048', '64', 'chất liệu: Nhựa PU'],
  ['t64:0049', '64', 'chất liệu: da PU ; công dụng: giày thời trang'],
  ['t64:0051', '64', 'chất liệu: đế cao su, mũi da tổng hợp PU ; công dụng: đi lại hàng ngày'],
  ['t64:0055', '64', 'chất liệu: Da PU tổng hợp, nhựa'],
  ['t64:0056', '64', 'chất liệu: đế cao su, mũ giày vải dệt polyester'],
  ['t64:0057', '64', 'chất liệu: nhựa xốp dẻo ; công dụng: mang cho trẻ em'],
  ['t64:0059', '64', 'chất liệu: Phần trên vải bạt; đế cao su ; công dụng: Giày thường'],
  ['t64:0062', '64', 'chất liệu: PVC ; công dụng: đi trong nhà và ngoài trời'],
  ['t64:0065', '64', 'chất liệu: quai và mũ dép dệt từ sợi tổng hợp polyester, đế ngoài bằng nhựa'],
  ['t64:0069', '64', 'chất liệu: da bò thuộc, nhựa'],
  ['t64:0070', '64', 'chất liệu: da bò thuộc, nhựa'],
  ['t64:0071', '64', 'chất liệu: da bò thuộc, nhựa'],
  ['t64:0078', '64', 'chất liệu: PU, đế nhựa+cao su lưu hoá'],
  ['t64:0082', '64', 'chất liệu: PU'],
  ['t64:0084', '64', 'chất liệu: Nhựa PU'],
  ['t64:0085', '64', 'chất liệu: Nhựa PU'],
  ['t64:0086', '64', 'chất liệu: Nhựa PU'],
  ['t64:0087', '64', 'chất liệu: nhựa PU'],
  ['t64:0088', '64', 'chất liệu: nhựa EVA'],
  ['t64:0089', '64', 'chất liệu: da PU, đế plastic ; công dụng: cổ cao quá mắt cá chân'],
  ['t64:0090', '64', 'chất liệu: nhựa + cao su xốp'],
  ['t64:0092', '64', 'chất liệu: da PU'],
  ['t64:0093', '64', 'chất liệu: PVC'],
  ['t64:0098', '64', 'chất liệu: đế cao su, mũ giày vải dệt'],
  ['t64:0102', '64', 'chất liệu: da PU (mũ giày), cao su (đế ngoài)'],
  ['t64:0104', '64', 'chất liệu: Nhựa xốp'],
  ['t64:0105', '64', 'chất liệu: Nhựa PU giả da'],
  ['t64:0106', '64', 'chất liệu: nhựa giả da PU, đế nhựa+cao su lưu hóa'],
  ['t64:0107', '64', 'chất liệu: nhựa xốp dẻo'],
  ['t64:0108', '64', 'chất liệu: Nhựa EVA'],
  ['t64:0022', '64', 'chất liệu: đế nhựa PVC, mũi lông không dệt ; công dụng: đi trong nhà và ngoài trời'],
  ['t64:0052', '64', 'chất liệu: Vải thun, đế cao su'],
  ['t64:0077', '64', 'chất liệu: Vải mặt ngoài tráng phủ nhựa, đế nhựa tổng hợp'],
  ['t95:0000', '95', 'chất liệu: nhựa ; công dụng: đồ chơi cho trẻ em'],
  ['t95:0003', '95', 'chất liệu: nhựa, vải ; công dụng: cho bé nằm chơi'],
  ['t95:0005', '95', 'chất liệu: nhựa ABS'],
  ['t95:0008', '95', 'chất liệu: Nhựa ; công dụng: Đồ chơi trẻ em'],
  ['t95:0011', '95', 'chất liệu: vải'],
  ['t95:0017', '95', 'chất liệu: nhựa ; công dụng: đồ chơi trẻ em'],
  ['t95:0018', '95', 'chất liệu: nhựa PP ; công dụng: đồ chơi trẻ em'],
  ['t95:0020', '95', 'chất liệu: nhựa ; công dụng: trang trí lễ hội, Tết'],
  ['t95:0022', '95', 'chất liệu: Nhựa PVC ; công dụng: Lướt sóng có mái chèo tay'],
  ['t95:0023', '95', 'chất liệu: nhựa'],
  ['t95:0024', '95', 'chất liệu: nhựa ; công dụng: xúc xắc và gặm nướu cho bé'],
  ['t95:0025', '95', 'chất liệu: Nhựa ; công dụng: Đồ chơi trẻ em có thể cắn, không kèm pin'],
  ['t95:0043', '95', 'chất liệu: Da bò ; công dụng: Tập gym'],
  ['t95:0051', '95', 'chất liệu: Silicone ; công dụng: Bảo vệ lòng bàn tay dùng trong thể thao'],
  ['t95:0053', '95', 'chất liệu: Nhựa ; công dụng: Phụ kiện hóa trang'],
  ['t95:0066', '95', 'chất liệu: Nhựa'],
  ['t95:0067', '95', 'chất liệu: nhựa ; công dụng: không bao gồm kẹo, không trả thưởng, không dùng xèng'],
  ['t95:0068', '95', 'chất liệu: Nhựa ; công dụng: Đồ chơi trẻ em'],
  ['t95:0069', '95', 'chất liệu: Nhựa ; công dụng: Đồ chơi trẻ em'],
  ['t95:0070', '95', 'chất liệu: Nhựa ; công dụng: Đồ chơi trẻ em'],
  ['t95:0071', '95', 'chất liệu: Plastic, mũi bằng sắt'],
  ['t95:0072', '95', 'chất liệu: nhựa'],
  ['t95:0080', '95', 'chất liệu: Nhựa ; công dụng: Đồ chơi trẻ em'],
];
const dkHong = MUC_DK.filter(([id, ch, dk]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk));
});
can(MUC_DK.length === 74 && dkHong.length === 0, '74/74 mục CAN_DIEU_KIEN mới gắn đúng GIA_DINH_MO_TA nguyên văn (hỏng=' + dkHong.length + ')');

const PRE_DK_95 = [
  ['t95:0007', 'Tập cơ tay'],
  ['t95:0046', 'Tập luyện thể dục'],
  ['t95:0085', 'Dụng cụ đạp xe tập thể dục tại chỗ'],
  ['t95:0087', 'tập thể dục tại chỗ, không di chuyển'],
];
const preHong = PRE_DK_95.filter(([id, dk]) => {
  const e = mapCh['95'].get('thi-truong:' + id);
  return !(e && e.chot?.ma === '95069100' && (e.thuoc || []).some((t) => t.dieuKien === dk));
});
can(preHong.length === 0, '4/4 mục CAN_DIEU_KIEN sẵn có của Ch.95 giữ nguyên vẹn (hỏng=' + preHong.length + ')');

// 5. Kiểm 25 mục CAN_HOI rút khỏi tệp chốt, dựng TEN_THI_TRUONG_CAN_HOI và vượt timTriThuc <= 8192 B
const MUC_HOI = [
  { id: 't64:0061', ch: '64', ten: 'Dép', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['TPR', 'trong nhà', 'ngoài trời'] },
  { id: 't64:0030', ch: '64', ten: 'Tấm lót giày', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 8, cam: ['EVA', 'mềm'] },
  { id: 't64:0063', ch: '64', ten: 'Miếng lót giày', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 8, cam: ['chỉ làm từ cao su', 'EVA'] },
  { id: 't64:0016', ch: '64', ten: 'Giày nữ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['đế ngoài bằng nhựa, mũ giày bằng vải dệt'] },
  { id: 't64:0012', ch: '64', ten: 'Giày người lớn', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['sợi tổng hợp', 'đi bình thường'] },
  { id: 't64:0036', ch: '64', ten: 'Giày nam giới', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['thể thao', 'đâm thủng', 'hóa chất'] },
  { id: 't64:0008', ch: '64', ten: 'Giày trẻ em', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['EVA', 'mềm', 'đi bình thường'] },
  { id: 't64:0060', ch: '64', ten: 'Giày trẻ em nam', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['EVA', 'mềm', 'đi bình thường'] },
  { id: 't64:0097', ch: '64', ten: 'Giày trẻ bé trai', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't64:0033', ch: '64', ten: 'Dép nữ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't64:0081', ch: '64', ten: 'Giày cao gót', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't64:0083', ch: '64', ten: 'Dép lê nữ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't64:0066', ch: '64', ten: 'Bốt nữ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['da bò', 'thời trang'] },
  { id: 't64:0091', ch: '64', ten: 'Giày Boot nữ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't64:0041', ch: '64', ten: 'Giày thời trang', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['da bò'] },
  { id: 't64:0017', ch: '64', ten: 'Giày thời trang nữ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['da bò'] },
  { id: 't64:0094', ch: '64', ten: 'Giày nữ thời trang', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't64:0054', ch: '64', ten: 'Dép sandal', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['lycra', 'xốp'] },
  { id: 't64:0003', ch: '64', ten: 'Dép xăng đan', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU', 'lưu hoá', 'nữ'] },
  { id: 't64:0039', ch: '64', ten: 'Giày oxford', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['trong nhà', 'ngoài trời'] },
  { id: 't64:0038', ch: '64', ten: 'Giày lười', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['trong nhà', 'ngoài trời'] },
  { id: 't64:0074', ch: '64', ten: 'Giày lười nam', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['chỉ làm từ nhựa'] },
  { id: 't64:0096', ch: '64', ten: 'Giày cao cổ', tepCu: 'ten-thi-truong-64.json', tepHoi: 'ten-thi-truong-can-hoi-64.json', bac: 4, cam: ['PU'] },
  { id: 't95:0031', ch: '95', ten: 'Dây nhảy', tepCu: 'ten-thi-truong-95.json', tepHoi: 'ten-thi-truong-can-hoi-95.json', bac: 4, cam: ['cao su', 'EVA'] },
  { id: 't95:0084', ch: '95', ten: 'Đai lưng', tepCu: 'ten-thi-truong-95.json', tepHoi: 'ten-thi-truong-can-hoi-95.json', bac: 4, cam: ['PU', 'kim loại', 'tập gym'] },
];

for (const m of MUC_HOI) {
  const rutSach = !docNguon(m.tepCu).some((x) => x.id === m.id);
  const trongHoi = docNguon(m.tepHoi).some((x) => x.id === m.id);
  const e = mapCh[m.ch].get('thi-truong:' + m.id);
  const cc = e?.hoiKhach?.canCuCau || [];
  const okGhim = cc.length > 0 && cc.every((g) => g.length > 0 && g.every((c) => Boolean(chu(c.id)) && ghim(c.id, c.trich).ok));
  const txt = [...(e?.hoiKhach?.cauHoi || []), ...(e?.hoiKhach?.thieu || [])].join(' ').toLowerCase();
  const koRo = m.cam.every((w) => !txt.includes(w.toLowerCase()));
  can(
    Boolean(rutSach && trongHoi && e && e.quyTacTen === 'TEN_THI_TRUONG_CAN_HOI' && e.chot === null && e.hoiKhach?.bac === m.bac && e.hoiKhach?.cach === 'SOAT_TRUC_TIEP_NGUON' && okGhim && koRo),
    m.id + ' ("' + m.ten + '") rút khỏi nguồn chốt + SOAT_TRUC_TIEP_NGUON + ghim đủ + 0 rò mô tả',
  );
  const kq = await timTriThuc(m.ten, { batNghia: false });
  can(
    Boolean(kq && kq.ketLuan == null && kq.hoiKhach?.cauHoi?.length > 0 && kq.kichThuoc <= TRAN),
    'timTriThuc("' + m.ten + '") dừng hỏi (ketLuan=null, hoiKhach>0, gói=' + kq.kichThuoc + ' B <= ' + TRAN + ')',
  );
}

// 6. Toàn bộ canCuCau trong 64.jsonl và 95.jsonl ghim nguyên văn được
let hongGhim = 0;
for (const e of [...byCh['64'], ...byCh['95']]) {
  if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
  for (const cc of e.hoiKhach?.canCuCau || []) {
    for (const c of cc) {
      if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
    }
  }
}
can(hongGhim === 0, 'Mọi trích dẫn canCuCau trong 64/95.jsonl ghim nguyên văn được (lỗi=' + hongGhim + ')');

// 7. Không tồn tại ký tự Hán tự / lỗi thay thế Unicode / ký tự phần trăm ASCII trong GIA_DINH_MO_TA và giaDinh của mục chốt 64/95; không sinh *.e5.json
let badChar = 0;
let badPct = 0;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
for (const e of [...byCh['64'], ...byCh['95']]) {
  for (const t of e.thuoc || []) {
    if (t.theo === 'GIA_DINH_MO_TA' || t.theo === 'GIA_DINH_DONG_THUAN' || t.theo === 'GIA_DINH_TRONG_TAI') {
      const dk = String(t.dieuKien || '');
      if (/[\u4e00-\u9fff\u0590-\u05ff\uFFFD]/.test(dk)) badChar++;
      if (dk.includes(KY_TU_PHAN_TRAM)) badPct++;
    }
  }
}
can(badChar === 0, '0 ký tự Hán tự/lạ trong GIA_DINH_* của Ch.64, 95');
can(badPct === 0, '0 ký tự phần trăm ASCII trong GIA_DINH_* của Ch.64, 95');
const coE5 = ['64', '95'].some((ch) => fs.existsSync(path.join(GOC, 'data', 'thuc-the', ch + '.e5.json')));
can(!coE5, 'Không sinh tệp .e5.json cho 64, 95');

console.log('kiem-soat-chot-dot2-64-95: ' + dat + '/' + (dat + sai) + ' ca dat');
if (sai > 0) process.exit(1);
