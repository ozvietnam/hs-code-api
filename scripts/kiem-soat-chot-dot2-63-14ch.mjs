#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-63-14ch.mjs — Kiểm chứng nạp trọn lô Đ2 soat-chot đợt 5 cho 14 chương sạch
// (63, 02, 10, 29, 36, 38, 44, 59, 60, 66, 67, 71, 72, 91 — 137 mục: 57 GIU, 74 CAN_DIEU_KIEN, 6 CAN_HOI)
// kèm đồng bộ liên chương 02 -> 01 và 5 cổng #2745. Tất định, chỉ đọc, không ghi dữ liệu.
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

const CHUONG_MUC_TIEU = ['63', '02', '10', '29', '36', '38', '44', '59', '60', '66', '67', '71', '72', '91'];

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) { dat += 1; console.log('  ✓ ' + ten); }
  else { sai += 1; console.log('  ✗ ' + ten); }
};

// 1. Kiểm 5 cổng #2745 trên đủ 14 chương
const kq2745 = chayKiem({ chuong: CHUONG_MUC_TIEU });
can(
  kq2745.tongLoi === 0,
  'kiem-cau-hoi-thi-truong 14 chương đạt 0 lỗi (thucThe=' + kq2745.tong.thucTheCanHoi + ', cau=' + kq2745.tong.tongCauHoi + ')',
);

const docNguon = (ten) => {
  const p = path.join(NGUON_DIR, ten);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : [];
};
const byCh = {};
const mapCh = {};
for (const ch of [...CHUONG_MUC_TIEU, '01', '11']) {
  byCh[ch] = napThucThe(ch);
  mapCh[ch] = new Map(byCh[ch].map((e) => [e.nguon, e]));
}

// 2. Bảo toàn tổng thực thể nguồn thị trường và thực thể biên dịch cho 14 chương (+ đồng bộ 01, 11)
const BAO_TOAN = [
  ['63', 63, 197],
  ['02', 20, 93],
  ['10', 12, 60],
  ['29', 9, 1348],
  ['36', 10, 44],
  ['38', 5, 311],
  ['44', 13, 295],
  ['59', 12, 83],
  ['60', 14, 79],
  ['66', 7, 16],
  ['67', 13, 26],
  ['71', 16, 134],
  ['72', 26, 426],
  ['91', 19, 96],
];
for (const [ch, tongNguon, tongThucThe] of BAO_TOAN) {
  const dem = docNguon(`ten-thi-truong-${ch}.json`).length
    + docNguon(`ten-thi-truong-trong-tai-${ch}.json`).length
    + docNguon(`ten-thi-truong-can-hoi-${ch}.json`).length;
  can(
    dem === tongNguon && byCh[ch].length === tongThucThe,
    `Ch.${ch} giữ nguyên tổng nguồn thị trường (${tongNguon}) và thực thể biên dịch (${tongThucThe})`,
  );
}
can(byCh['01'].length === 73, 'Ch.01 đồng bộ xuyên chương sau khi rút t02:0009 (73 thực thể)');
can(byCh['11'].length === 41, 'Ch.11 giữ nguyên đồng bộ xuyên chương t10:0001 (41 thực thể)');

// 3. Kiểm 57 mục GIU giữ nguyên mã chốt và không gắn GIA_DINH_MO_TA (tính cả xuyên chương 02->01, 10->11)
const MUC_GIU = [
  ['t63:0038', '63', '63071090'], ['t63:g001', '63', '63051011'], ['t63:g002', '63', '63052000'],
  ['t63:g003', '63', '63053210'], ['t63:g004', '63', '63053320'],
  ['t02:0003', '01', '01042090'], ['t02:0004', '01', '01012900'], ['t02:0005', '01', '01023900'],
  ['t02:0006', '01', '01041090'], ['t02:0007', '01', '01039200'], ['t02:0008', '01', '01051190'],
  ['t02:0010', '01', '01051390'], ['t02:0013', '01', '01063900'], ['t02:0014', '01', '01059410'],
  ['t02:0015', '01', '01051310'], ['t02:g0201a', '02', '02011000'], ['t02:g0202a', '02', '02021000'],
  ['t02:g0204a', '02', '02041000'], ['t02:0002', '01', '01039200'],
  ['t10:0000', '10', '10059099'], ['t10:0001', '11', '11042300'], ['t10:0002', '10', '10059099'],
  ['t10:0004', '10', '10059099'], ['t10:0005', '10', '10059099'], ['t10:0010', '10', '10059099'],
  ['t29:0000', '29', '29051100'], ['t29:0002', '29', '29051300'], ['t29:0003', '29', '29141100'],
  ['t29:0004', '29', '29051200'], ['t29:0005', '29', '29011000'], ['t29:0006', '29', '29141200'],
  ['t29:0007', '29', '29153100'], ['t29:0008', '29', '29141300'], ['t29:0009', '29', '29021100'],
  ['t36:0000', '36', '36049040'], ['t36:0001', '36', '36049040'], ['t36:0002', '36', '36049050'],
  ['t36:0003', '36', '36049090'], ['t36:0004', '36', '36049090'], ['t36:0006', '36', '36049090'],
  ['t36:0009', '36', '36049090'], ['t36:0005', '36', '36049040'], ['t36:0008', '36', '36049040'],
  ['t38:0001', '38', '38249910'], ['t38:0002', '38', '38101000'], ['t38:0003', '38', '38249910'],
  ['t60:0010', '60', '60011000'],
  ['t66:0002', '66', '66032000'], ['t66:0004', '66', '66019100'],
  ['t71:0000', '71', '71162000'],
  ['t72:0007', '72', '72104111'], ['t72:0017', '72', '72142031'], ['t72:0019', '72', '72292000'],
  ['t72:0015', '72', '72131010'], ['t72:0018', '72', '72149991'], ['t72:0020', '72', '72139190'],
  ['t91:0010', '91', '91052100'],
];
const giuHong = MUC_GIU.filter(([id, ch, ma]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma === ma && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA'));
});
can(MUC_GIU.length === 57 && giuHong.length === 0, '57/57 mục GIU giữ nguyên mã chốt và không có GIA_DINH_MO_TA (hỏng=' + giuHong.length + ')');

// 4. Kiểm 74 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn
const MUC_DK = [
  ['t63:0004', '63', 'chất liệu: Vải không dệt ES ; công dụng: Chống bụi'],
  ['t63:0005', '63', 'chất liệu: Vải dệt sợi tổng hợp Polyester ; công dụng: Không có chức năng bảo hộ, không dùng trong y tế'],
  ['t63:0010', '63', 'chất liệu: Vải dệt kim sợi tổng hợp polyeste'],
  ['t63:0011', '63', 'chất liệu: vải dệt sợi tổng hợp ; công dụng: hỗ trợ bé ngồi vững'],
  ['t63:0014', '63', 'chất liệu: Vải sợi tổng hợp kết hợp nhựa ; công dụng: Chống bụi (không phải khẩu trang y tế, không có bộ lọc bụi)'],
  ['t63:0015', '63', 'chất liệu: vải sợi tổng hợp polyester, nylon ; công dụng: dã ngoại'],
  ['t63:0017', '63', 'chất liệu: vải không dệt ; công dụng: dùng trong công nghiệp'],
  ['t63:0020', '63', 'chất liệu: vải dệt móc và sắt ; công dụng: chống muỗi cho trẻ em'],
  ['t63:0021', '63', 'chất liệu: vải dệt kim sợi polyester ; công dụng: chống nắng'],
  ['t63:0023', '63', 'chất liệu: 85 phần trăm polyester + 15 phần trăm nylon ; công dụng: cản sáng, cách nhiệt'],
  ['t63:0024', '63', 'chất liệu: sợi nhân tạo ; công dụng: tắm'],
  ['t63:0027', '63', 'chất liệu: vải dệt kim từ sợi nhân tạo ; công dụng: trải bàn'],
  ['t63:0028', '63', 'chất liệu: Vải dệt kim sợi nhân tạo ; công dụng: Trải bàn'],
  ['t63:0034', '63', 'chất liệu: Vải dệt kim sợi nhân tạo, lót bông ; công dụng: Bịt mắt khi ngủ'],
  ['t63:0035', '63', 'chất liệu: vải dệt sợi nhân tạo'],
  ['t63:0036', '63', 'chất liệu: vải dệt kim tổng hợp ; công dụng: bịt mắt khi ngủ'],
  ['t63:0042', '63', 'chất liệu: vải dệt kim từ sợi nhân tạo'],
  ['t63:0044', '63', 'chất liệu: Vải dệt tổng hợp (Polyester) ; công dụng: Địu em bé'],
  ['t63:0047', '63', 'chất liệu: vải dệt kim từ sợi tổng hợp'],
  ['t63:0048', '63', 'chất liệu: vải dệt kim từ sợi nhân tạo'],
  ['t63:0050', '63', 'chất liệu: sợi tổng hợp, nhựa, mút xốp ; công dụng: địu trẻ em'],
  ['t63:0053', '63', 'chất liệu: vải sợi tổng hợp polyester + nylon ; công dụng: Cắm trại, dã ngoại'],
  ['t63:0054', '63', 'chất liệu: Polyester ; công dụng: Cắm trại, dã ngoại'],
  ['t63:0055', '63', 'chất liệu: vải dệt thoi từ sợi polyester ; công dụng: trang trí và bảo vệ điều hòa'],
  ['t63:0057', '63', 'chất liệu: vải dệt polyester ; công dụng: Chống nắng (không dùng y tế, không có chức năng bảo hộ)'],
  ['t63:0008', '63', 'chất liệu: polyester ; công dụng: dùng cho sự kiện, lễ hội'],
  ['t63:0013', '63', 'chất liệu: Vật liệu dệt sơn tráng phủ màu ; công dụng: Thiết bị đèn chớp trong chụp ảnh'],
  ['t63:0016', '63', 'chất liệu: Vải cotton không dệt ; công dụng: Chụp ảnh'],
  ['t63:0022', '63', 'chất liệu: Polyester tráng phủ nhựa chống thấm nước ; công dụng: che nắng sân vườn'],
  ['t63:0026', '63', 'chất liệu: vải dệt sợi polyester ngắn ; công dụng: lau bếp/bát đĩa'],
  ['t63:0032', '63', 'chất liệu: Vải Pongee 340T'],
  ['t63:0037', '63', 'chất liệu: vải ; công dụng: thông gió nhà xưởng'],
  ['t63:0049', '63', 'chất liệu: vải dệt ; công dụng: trang trí/huy chương'],
  ['t63:0051', '63', 'chất liệu: polyester ; công dụng: bảo vệ đường hô hấp cho trẻ em'],
  ['t63:0058', '63', 'chất liệu: Vải cotton ; công dụng: Lau xe'],
  ['t63:0059', '63', 'chất liệu: Vải nylon ; công dụng: Làm cờ trên sân golf'],
  ['t63:0060', '63', 'chất liệu: Vải nylon ; công dụng: Làm cờ trên sân golf'],
  ['t38:0004', '38', 'chất liệu: than gáo dừa ; công dụng: lọc nước bể cá cảnh'],
  ['t44:0000', '44', 'chất liệu: gỗ công nghiệp ; công dụng: treo quần áo'],
  ['t44:0009', '44', 'chất liệu: gỗ dán Plywood (không phải gỗ nhiệt đới) ; công dụng: lắp đặt trong phòng tắm'],
  ['t44:0005', '44', 'chất liệu: gỗ dán plywood ; công dụng: vách ngăn tường'],
  ['t44:0007', '44', 'chất liệu: gỗ dán Plywood ; công dụng: vách ngăn tường trang trí'],
  ['t44:0008', '44', 'chất liệu: gỗ dán Plywood ; công dụng: trang trí nội thất, lắp tivi'],
  ['t59:0002', '59', 'chất liệu: 95 phần trăm sợi polyester, 5 phần trăm cotton ; công dụng: sản xuất thảm lót sàn và bọc ghế'],
  ['t59:0003', '59', 'chất liệu: 95 phần trăm polyester, 5 phần trăm cotton ; công dụng: Sản xuất thảm lót sàn, bọc ghế'],
  ['t59:0009', '59', 'chất liệu: Vải sợi ; công dụng: Lọc nước trong nhà máy công nghiệp'],
  ['t59:0010', '59', 'chất liệu: 100 phần trăm polyester'],
  ['t59:0001', '59', 'chất liệu: Vải dệt sợi polyester tráng phủ nhựa polyurethane ; công dụng: Sản xuất nội thất'],
  ['t59:0011', '59', 'chất liệu: vải dệt polyester tráng phủ nhựa polyurethan ; công dụng: sản xuất nội thất'],
  ['t60:0004', '60', 'chất liệu: 97 phần trăm polyester, 3 phần trăm spandex'],
  ['t60:0002', '60', 'chất liệu: 95 phần trăm polyester, 5 phần trăm spandex'],
  ['t60:0011', '60', 'chất liệu: 79.6 phần trăm nylon, 20.4 phần trăm sợi đàn hồi polyurethan'],
  ['t60:0012', '60', 'chất liệu: Polyester 85 phần trăm, Spandex 15 phần trăm'],
  ['t60:0013', '60', 'chất liệu: Polyester 95 phần trăm, Spandex 5 phần trăm'],
  ['t66:0000', '66', 'chất liệu: Vải dù, cán nhôm ; công dụng: Che mưa nắng sân vườn'],
  ['t66:0001', '66', 'chất liệu: Hợp kim thép mạ crom'],
  ['t66:0005', '66', 'chất liệu: sắt ; công dụng: dùng để sản xuất ô cầm tay'],
  ['t67:0000', '67', 'chất liệu: Sợi nhựa tổng hợp'],
  ['t67:0004', '67', 'chất liệu: sợi tổng hợp polyester'],
  ['t67:0007', '67', 'chất liệu: Nhựa PE ; công dụng: Trang trí cây thông'],
  ['t67:0008', '67', 'chất liệu: Nhựa ; công dụng: Trang trí cây'],
  ['t67:0010', '67', 'chất liệu: Sợi tổng hợp polyester'],
  ['t67:0011', '67', 'chất liệu: sợi tổng hợp polyester'],
  ['t71:0001', '71', 'chất liệu: nhựa ; công dụng: đồ trang sức'],
  ['t71:0002', '71', 'chất liệu: hợp kim mạ bóng'],
  ['t71:0004', '71', 'chất liệu: hợp kim titan ; công dụng: trang sức'],
  ['t71:0005', '71', 'chất liệu: hợp kim titan ; công dụng: trang sức'],
  ['t71:0007', '71', 'chất liệu: hợp kim mạ bóng'],
  ['t71:0003', '71', 'chất liệu: Hợp kim mạ bóng'],
  ['t71:0006', '71', 'chất liệu: hợp kim titan ; công dụng: trang sức'],
  ['t72:0001', '72', 'công dụng: Châm vào thắng bột từ'],
  ['t91:0013', '91', 'chất liệu: Nhựa'],
  ['t91:0014', '91', 'chất liệu: Nhựa silicon ; công dụng: Dây đeo đồng hồ thể thao'],
  ['t91:0015', '91', 'chất liệu: Thép ; công dụng: Dây đeo đồng hồ'],
];
const dkHong = MUC_DK.filter(([id, ch, dk]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk));
});
can(MUC_DK.length === 74 && dkHong.length === 0, '74/74 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn (hỏng=' + dkHong.length + ')');

// 5. Kiểm 6 mục CAN_HOI rút sạch khỏi tệp chốt, SOAT_TRUC_TIEP_NGUON, ghim đủ, 0 rò mô tả, vượt timTriThuc <= 8192 B
const MUC_HOI = [
  { id: 't63:0056', ch: '63', ten: 'Tấm vải dệt đã cắt may hoàn thiện', tepCu: 'ten-thi-truong-63.json', tepHoi: 'ten-thi-truong-can-hoi-63.json', bac: 4, cam: ['nylon', 'sân golf', 'làm cờ'] },
  { id: 't02:0009', ch: '02', ten: 'Gà đẻ trứng sống giống Hy-Line Brown 16 tuần', tepCu: 'ten-thi-truong-02.json', tepHoi: 'ten-thi-truong-can-hoi-02.json', bac: 8, cam: [] },
  { id: 't59:0006', ch: '59', ten: 'Băng dính', tepCu: 'ten-thi-truong-59.json', tepHoi: 'ten-thi-truong-can-hoi-59.json', bac: 4, cam: ['quấn dây điện', 'dây điện'] },
  { id: 't59:0007', ch: '59', ten: 'Băng dính vải dệt cao su lưu hóa', tepCu: 'ten-thi-truong-59.json', tepHoi: 'ten-thi-truong-can-hoi-59.json', bac: 4, cam: ['cotton', 'spandex'] },
  { id: 't91:0004', ch: '91', ten: 'Đồng hồ treo tường', tepCu: 'ten-thi-truong-trong-tai-91.json', tepHoi: 'ten-thi-truong-can-hoi-91.json', bac: 6, cam: ['nhựa'] },
  { id: 't91:0016', ch: '91', ten: 'Đồng hồ treo tường trang trí', tepCu: 'ten-thi-truong-trong-tai-91.json', tepHoi: 'ten-thi-truong-can-hoi-91.json', bac: 6, cam: ['kim loại'] },
];

for (const m of MUC_HOI) {
  const rutSach = !docNguon(m.tepCu).some((x) => x.id === m.id);
  const trongHoi = docNguon(m.tepHoi).some((x) => x.id === m.id);
  const e = mapCh[m.ch].get('thi-truong:' + m.id);
  const cc = e?.hoiKhach?.canCuCau || [];
  const okGhim = cc.length > 0 && cc.every((gr) => gr.length > 0 && gr.every((c) => Boolean(chu(c.id)) && ghim(c.id, c.trich).ok));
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

// 6. Toàn bộ canCuCau trong 14 chương ghim nguyên văn được
let hongGhim = 0;
for (const ch of CHUONG_MUC_TIEU) {
  for (const e of byCh[ch]) {
    if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
    for (const cc of e.hoiKhach?.canCuCau || []) {
      for (const c of cc) {
        if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
      }
    }
  }
}
can(hongGhim === 0, 'Mọi trích dẫn canCuCau trên 14 chương đều ghim nguyên văn được (lỗi=' + hongGhim + ')');

// 7. 0 ký tự Hán tự/lạ trong GIA_DINH_* của 14 chương và 0 ký tự phần trăm ASCII trong GIA_DINH_MO_TA + các mục CAN_DIEU_KIEN bị chạm; không sinh *.e5.json
let badChar = 0;
let badPct = 0;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const MUC_DK_SET = new Set(MUC_DK.map(([id]) => 'thi-truong:' + id));
for (const ch of CHUONG_MUC_TIEU) {
  for (const e of byCh[ch]) {
    for (const t of e.thuoc || []) {
      if (t.theo === 'GIA_DINH_MO_TA' || t.theo === 'GIA_DINH_DONG_THUAN' || t.theo === 'GIA_DINH_TRONG_TAI') {
        const dk = String(t.dieuKien || '');
        if (/[\u4e00-\u9fff\u0590-\u05ff\uFFFD]/.test(dk)) badChar++;
        if ((t.theo === 'GIA_DINH_MO_TA' || MUC_DK_SET.has(e.nguon)) && dk.includes(KY_TU_PHAN_TRAM)) badPct++;
      }
    }
  }
}
can(badChar === 0, '0 ký tự Hán tự/lạ trong GIA_DINH_* của 14 chương');
can(badPct === 0, '0 ký tự phần trăm ASCII trong GIA_DINH_MO_TA và mục CAN_DIEU_KIEN của 14 chương');
const coE5 = [...CHUONG_MUC_TIEU, '01', '11'].some((ch) => fs.existsSync(path.join(GOC, 'data', 'thuc-the', ch + '.e5.json')));
can(!coE5, 'Không sinh tệp .e5.json cho 14 chương và 01/11');

console.log('kiem-soat-chot-dot2-63-14ch: ' + dat + '/' + (dat + sai) + ' ca dat');
if (sai > 0) process.exit(1);
