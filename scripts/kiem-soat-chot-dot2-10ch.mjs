#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-10ch.mjs — Kiểm chứng nạp trọn lô Đ2 soat-chot đợt 4 cho 10 chương sạch liên kết ngoài
// (03, 15, 19, 20, 24, 25, 34, 48, 65, 69 — 154 mục: 110 GIU, 32 CAN_DIEU_KIEN, 12 CAN_HOI) và 5 cổng #2745.
// Tất định, chỉ đọc, không ghi dữ liệu.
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

const CHUONG_MUC_TIEU = ['03', '15', '19', '20', '24', '25', '34', '48', '65', '69'];

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) { dat += 1; console.log('  ✓ ' + ten); }
  else { sai += 1; console.log('  ✗ ' + ten); }
};

// 1. Kiểm 5 cổng #2745 trên đủ 10 chương
const kq2745 = chayKiem({ chuong: CHUONG_MUC_TIEU });
can(
  kq2745.tongLoi === 0,
  'kiem-cau-hoi-thi-truong 10 chương đạt 0 lỗi (thucThe=' + kq2745.tong.thucTheCanHoi + ', cau=' + kq2745.tong.tongCauHoi + ')',
);

const docNguon = (ten) => {
  const p = path.join(NGUON_DIR, ten);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : [];
};
const byCh = {};
const mapCh = {};
for (const ch of CHUONG_MUC_TIEU) {
  byCh[ch] = napThucThe(ch);
  mapCh[ch] = new Map(byCh[ch].map((e) => [e.nguon, e]));
}

// 2. Bảo toàn tổng thực thể nguồn thị trường và thực thể biên dịch cho 10 chương
const BAO_TOAN = [
  ['03', 18, 424], ['15', 48, 274], ['19', 21, 109], ['20', 20, 137], ['24', 11, 68],
  ['25', 11, 131], ['34', 13, 104], ['48', 50, 371], ['65', 23, 58], ['69', 19, 118],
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

// 3. Kiểm 110 mục GIU giữ nguyên mã chốt và không gắn GIA_DINH_MO_TA
const MUC_GIU = [
  ['t03:0000', '03', '03046200'], ['t03:0001', '03', '03046200'], ['t03:0004', '03', '03035990'],
  ['t03:0007', '03', '03038911'], ['t03:0008', '03', '03048990'], ['t03:0016', '03', '03063639'],
  ['t03:0017', '03', '03063392'],
  ['t15:0000', '15', '15099099'], ['t15:0001', '15', '15099099'], ['t15:0002', '15', '15099099'],
  ['t15:0003', '15', '15099099'], ['t15:0004', '15', '15099099'], ['t15:0005', '15', '15099099'],
  ['t15:0006', '15', '15099099'], ['t15:0008', '15', '15099099'], ['t15:0009', '15', '15099099'],
  ['t15:0010', '15', '15099099'], ['t15:0011', '15', '15099099'], ['t15:0012', '15', '15119037'],
  ['t15:0013', '15', '15119037'], ['t15:0014', '15', '15119039'], ['t15:0029', '15', '15132997'],
  ['t15:0036', '15', '15152999'], ['t15:0039', '15', '15152999'], ['t15:0041', '15', '15152100'],
  ['t15:0044', '15', '15152999'], ['t15:0046', '15', '15152999'], ['t15:0047', '15', '15152999'],
  ['t19:0000', '19', '19021990'], ['t19:0001', '19', '19021990'], ['t19:0002', '19', '19021990'],
  ['t19:0003', '19', '19021990'], ['t19:0004', '19', '19021990'], ['t19:0006', '19', '19021990'],
  ['t19:0007', '19', '19021990'], ['t19:0008', '19', '19021990'], ['t19:0009', '19', '19021990'],
  ['t19:0010', '19', '19021990'], ['t19:0011', '19', '19021990'], ['t19:0015', '19', '19043000'],
  ['t19:0016', '19', '19049090'], ['t19:0017', '19', '19049090'],
  ['t20:0008', '20', '20052091'], ['t20:0009', '20', '20052091'], ['t20:0010', '20', '20052091'],
  ['t20:0012', '20', '20052099'], ['t20:0015', '20', '20052091'], ['t20:0017', '20', '20052091'],
  ['t20:0018', '20', '20081991'], ['t20:0019', '20', '20081991'], ['t20:0021', '20', '20081991'],
  ['t20:0022', '20', '20081991'], ['t20:0023', '20', '20081999'], ['t20:0025', '20', '20081991'],
  ['t20:0026', '20', '20081991'],
  ['t24:0000', '24', '24031919'], ['t24:0001', '24', '24031919'], ['t24:0002', '24', '24031919'],
  ['t24:0003', '24', '24031919'], ['t24:0004', '24', '24031919'], ['t24:0005', '24', '24031919'],
  ['t24:0006', '24', '24031919'], ['t24:0007', '24', '24031919'], ['t24:0008', '24', '24031919'],
  ['t24:0009', '24', '24031919'], ['t24:0010', '24', '24031919'],
  ['t25:0000', '25', '25081000'], ['t25:0001', '25', '25010093'], ['t25:0002', '25', '25010093'],
  ['t25:0003', '25', '25010093'], ['t25:0004', '25', '25010093'], ['t25:0005', '25', '25010093'],
  ['t25:0006', '25', '25010093'], ['t25:0007', '25', '25010093'], ['t25:0008', '25', '25010093'],
  ['t25:0009', '25', '25010093'], ['t25:0010', '25', '25010093'],
  ['t34:0000', '34', '34070010'], ['t34:0001', '34', '34070010'], ['t34:0010', '34', '34070010'],
  ['t48:0009', '48', '48201000'], ['t48:0020', '48', '48201000'], ['t48:0022', '48', '48201000'],
  ['t48:0023', '48', '48201000'], ['t48:0024', '48', '48201000'], ['t48:0027', '48', '48025641'],
  ['t48:0028', '48', '48025641'], ['t48:0030', '48', '48025569'], ['t48:0031', '48', '48101499'],
  ['t48:0032', '48', '48025569'], ['t48:0033', '48', '48025641'], ['t48:0034', '48', '48119099'],
  ['t48:0036', '48', '48025641'], ['t48:0037', '48', '48025569'], ['t48:0038', '48', '48101491'],
  ['t48:0042', '48', '48181000'], ['t48:0043', '48', '48182000'], ['t48:0048', '48', '48232090'],
  ['t48:0049', '48', '48010012'], ['t48:0004', '48', '48236900'],
  ['t65:0012', '65', '65040000'], ['t65:0013', '65', '65050020'],
  ['t69:0000', '69', '69131090'], ['t69:0001', '69', '69131090'], ['t69:0003', '69', '69139090'],
  ['t69:0007', '69', '69111000'], ['t69:0008', '69', '69111000'], ['t69:0013', '69', '69139090'],
  ['t69:0016', '69', '69131090'], ['t69:0018', '69', '69120000'],
];
const giuHong = MUC_GIU.filter(([id, ch, ma]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma === ma && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA'));
});
can(MUC_GIU.length === 110 && giuHong.length === 0, '110/110 mục GIU giữ nguyên mã chốt và không có GIA_DINH_MO_TA (hỏng=' + giuHong.length + ')');

// 4. Kiểm 32 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn
const MUC_DK = [
  ['t34:0002', '34', 'chất liệu: sáp ; công dụng: thắp sáng'],
  ['t34:0003', '34', 'chất liệu: sáp ; công dụng: thắp sáng'],
  ['t34:0004', '34', 'chất liệu: sáp ; công dụng: thắp sáng'],
  ['t34:0006', '34', 'chất liệu: sáp ; công dụng: thắp sáng'],
  ['t34:0007', '34', 'chất liệu: sáp ; công dụng: thắp sáng'],
  ['t34:0008', '34', 'chất liệu: sáp, thủy tinh ; công dụng: thắp sáng'],
  ['t34:0009', '34', 'chất liệu: bột nhão ; công dụng: đất nặn cho học sinh'],
  ['t34:0011', '34', 'chất liệu: sáp + tinh dầu ; công dụng: trang trí phòng ngủ'],
  ['t48:0005', '48', 'chất liệu: Giấy không sóng'],
  ['t48:0014', '48', 'công dụng: Dán lên hộp nhựa đựng sản phẩm củ sạc, dây sạc'],
  ['t48:0017', '48', 'chất liệu: Sợi xenlulo ; công dụng: Chặn sợi tóc con dính vào cổ khi cắt tóc'],
  ['t65:0001', '65', 'chất liệu: sợi tổng hợp ; công dụng: giữ ấm'],
  ['t65:0005', '65', 'chất liệu: sợi len polyester ; công dụng: giữ ấm'],
  ['t65:0006', '65', 'chất liệu: sợi len polyester ; công dụng: giữ ấm'],
  ['t65:0007', '65', 'chất liệu: sợi tổng hợp ; công dụng: giữ ấm'],
  ['t65:0009', '65', 'chất liệu: vải dệt kim cotton ; công dụng: đội đầu trẻ em'],
  ['t65:0010', '65', 'chất liệu: vải ; công dụng: giữ ấm phần đầu'],
  ['t65:0014', '65', 'chất liệu: sợi tổng hợp ; công dụng: giữ ấm'],
  ['t65:0015', '65', 'chất liệu: dệt kim polyester ; công dụng: đội đầu, mục đích tôn giáo'],
  ['t65:0018', '65', 'chất liệu: sợi tổng hợp ; công dụng: Đội đầu cho nữ'],
  ['t65:0019', '65', 'chất liệu: vải dệt kim sợi tổng hợp'],
  ['t65:0020', '65', 'công dụng: Dã ngoại'],
  ['t65:0022', '65', 'chất liệu: vải dệt kim từ bông'],
  ['t65:0025', '65', 'chất liệu: vải dệt từ 100 phần trăm sợi tổng hợp polyester'],
  ['t69:0002', '69', 'chất liệu: sứ'],
  ['t69:0004', '69', 'chất liệu: Silic Cacbua (SiC)'],
  ['t69:0009', '69', 'chất liệu: sứ'],
  ['t69:0010', '69', 'công dụng: cắm hoa, trang trí nhà cửa'],
  ['t69:0011', '69', 'chất liệu: Sứ'],
  ['t69:0012', '69', 'chất liệu: sứ'],
  ['t69:0014', '69', 'công dụng: dùng trong nhà bếp'],
  ['t69:0017', '69', 'chất liệu: sứ'],
];
const dkHong = MUC_DK.filter(([id, ch, dk]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk));
});
can(MUC_DK.length === 32 && dkHong.length === 0, '32/32 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn (hỏng=' + dkHong.length + ')');

// 5. Kiểm 12 mục CAN_HOI rút sạch khỏi tệp chốt, ghim đủ, 0 rò mô tả, vượt timTriThuc <= 8192 B
const MUC_HOI = [
  { id: 't03:0002', ch: '03', ten: 'Cá ngừ vây vàng đông lạnh (loại thường)', tepCu: 'ten-thi-truong-03.json', tepHoi: 'ten-thi-truong-can-hoi-03.json', bac: 4, cam: [] },
  { id: 't03:0006', ch: '03', ten: 'Cá chép đông lạnh loại 500g-1kg', tepCu: 'ten-thi-truong-03.json', tepHoi: 'ten-thi-truong-can-hoi-03.json', bac: 4, cam: [] },
  { id: 't03:0010', ch: '03', ten: 'Tôm thẻ chân trắng sống (live white shrimp) 30-40 con/kg', tepCu: 'ten-thi-truong-03.json', tepHoi: 'ten-thi-truong-can-hoi-03.json', bac: 8, cam: [] },
  { id: 't03:0011', ch: '03', ten: 'Tôm sú sống (black tiger shrimp) 10-12 con/kg', tepCu: 'ten-thi-truong-03.json', tepHoi: 'ten-thi-truong-can-hoi-03.json', bac: 8, cam: [] },
  { id: 't03:0015', ch: '03', ten: 'Tôm càng xanh (giant freshwater prawn) sống', tepCu: 'ten-thi-truong-03.json', tepHoi: 'ten-thi-truong-can-hoi-03.json', bac: 8, cam: [] },
  { id: 't03:0013', ch: '03', ten: 'Cua (swimming crab) sống 200-300g/con', tepCu: 'ten-thi-truong-trong-tai-03.json', tepHoi: 'ten-thi-truong-can-hoi-03.json', bac: 8, cam: [] },
  { id: 't15:0007', ch: '15', ten: 'Dầu ôliu refined blend công nghiệp thực phẩm IBC 1000kg', tepCu: 'ten-thi-truong-15.json', tepHoi: 'ten-thi-truong-can-hoi-15.json', bac: 4, cam: [] },
  { id: 't15:0037', ch: '15', ten: 'Dầu ngô chai PET 1.8L thùng 6 chai', tepCu: 'ten-thi-truong-15.json', tepHoi: 'ten-thi-truong-can-hoi-15.json', bac: 6, cam: [] },
  { id: 't15:0043', ch: '15', ten: 'Dầu ngô (corn oil) food grade IBC tote 1000L', tepCu: 'ten-thi-truong-15.json', tepHoi: 'ten-thi-truong-can-hoi-15.json', bac: 6, cam: [] },
  { id: 't48:0001', ch: '48', ten: 'Giấy lụa lau chùi', tepCu: 'ten-thi-truong-48.json', tepHoi: 'ten-thi-truong-can-hoi-48.json', bac: 4, cam: ['sợi gỗ nguyên sinh', 'dùng 1 lần'] },
  { id: 't48:0006', ch: '48', ten: 'Băng dính giấy', tepCu: 'ten-thi-truong-trong-tai-48.json', tepHoi: 'ten-thi-truong-can-hoi-48.json', bac: 6, cam: ['cố định viền', 'trang trí'] },
  { id: 't48:0041', ch: '48', ten: 'Giấy kraft trắng 80gsm in bao bì thực phẩm', tepCu: 'ten-thi-truong-trong-tai-48.json', tepHoi: 'ten-thi-truong-can-hoi-48.json', bac: 4, cam: [] },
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

// 6. Toàn bộ canCuCau trong 10 chương ghim nguyên văn được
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
can(hongGhim === 0, 'Mọi trích dẫn canCuCau trên 10 chương đều ghim nguyên văn được (lỗi=' + hongGhim + ')');

// 7. 0 ký tự Hán tự/lạ trong GIA_DINH_* của 10 chương và 0 ký tự phần trăm ASCII trong GIA_DINH_MO_TA + các mục CAN_DIEU_KIEN bị chạm; không sinh *.e5.json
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
can(badChar === 0, '0 ký tự Hán tự/lạ trong GIA_DINH_* của 10 chương');
can(badPct === 0, '0 ký tự phần trăm ASCII trong GIA_DINH_MO_TA và mục CAN_DIEU_KIEN của 10 chương');
const coE5 = CHUONG_MUC_TIEU.some((ch) => fs.existsSync(path.join(GOC, 'data', 'thuc-the', ch + '.e5.json')));
can(!coE5, 'Không sinh tệp .e5.json cho 10 chương');

console.log('kiem-soat-chot-dot2-10ch: ' + dat + '/' + (dat + sai) + ' ca dat');
if (sai > 0) process.exit(1);
