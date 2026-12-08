#!/usr/bin/env node
// scripts/kiem-soat-chot-dot2-47ch.mjs — Kiểm chứng nạp trọn lô Đ2 soat-chot đợt 6 cho 47 chương sạch liên kết ngoài
// (05..09, 12..14, 16..18, 21..23, 26..28, 30..33, 35, 37, 41, 43, 45..47, 50..55, 57, 58, 74, 75, 78..81, 86, 89, 92, 93, 97 —
// 137 mục: 121 GIU, 3 CAN_DIEU_KIEN, 13 CAN_HOI) và 5 cổng #2745. Tất định, chỉ đọc, không ghi dữ liệu.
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

const CHUONG_47 = [
  '05', '06', '07', '08', '09', '12', '13', '14', '16', '17', '18',
  '21', '22', '23', '26', '27', '28', '30', '31', '32', '33', '35',
  '37', '41', '43', '45', '46', '47', '50', '51', '52', '53', '54',
  '55', '57', '58', '74', '75', '78', '79', '80', '81', '86', '89',
  '92', '93', '97',
];

let dat = 0;
let sai = 0;
const can = (dk, ten) => {
  if (dk) { dat += 1; console.log('  ✓ ' + ten); }
  else { sai += 1; console.log('  ✗ ' + ten); }
};

// 1. Kiểm 5 cổng #2745 trên đủ 47 chương
const kq2745 = chayKiem({ chuong: CHUONG_47 });
can(
  kq2745.tongLoi === 0,
  'kiem-cau-hoi-thi-truong 47 chương đạt 0 lỗi (thucThe=' + kq2745.tong.thucTheCanHoi + ', cau=' + kq2745.tong.tongCauHoi + ')',
);

const docNguon = (ten) => {
  const p = path.join(NGUON_DIR, ten);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : [];
};
const byCh = {};
const mapCh = {};
for (const ch of CHUONG_47) {
  byCh[ch] = napThucThe(ch);
  mapCh[ch] = new Map(byCh[ch].map((e) => [e.nguon, e]));
}

// 2. Bảo toàn tổng thực thể nguồn thị trường và thực thể biên dịch cho 47 chương
const BAO_TOAN = [
  ['05', 3, 46], ['06', 3, 38], ['07', 1, 157], ['08', 3, 116], ['09', 3, 81],
  ['12', 3, 89], ['13', 3, 74], ['14', 4, 49], ['16', 3, 105], ['17', 3, 62],
  ['18', 3, 30], ['21', 3, 138], ['22', 3, 135], ['23', 3, 77], ['26', 3, 64],
  ['27', 3, 133], ['28', 3, 672], ['30', 3, 161], ['31', 3, 56], ['32', 8, 166],
  ['33', 2, 88], ['35', 6, 66], ['37', 4, 71], ['41', 2, 47], ['43', 3, 22],
  ['45', 3, 15], ['46', 4, 46], ['47', 3, 26], ['50', 3, 25], ['51', 3, 49],
  ['52', 6, 152], ['53', 4, 51], ['54', 14, 110], ['55', 6, 128], ['57', 6, 84],
  ['58', 7, 111], ['74', 16, 103], ['75', 3, 30], ['78', 3, 15], ['79', 3, 33],
  ['80', 4, 26], ['81', 6, 86], ['86', 11, 107], ['89', 3, 98], ['92', 6, 62],
  ['93', 2, 93], ['97', 2, 54],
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

// 3. Kiểm 121 mục GIU giữ nguyên mã chốt và không gắn GIA_DINH_MO_TA
const MUC_GIU = [
  ['t05:g0502a', '05', '05021000'], ['t05:g0505a', '05', '05051010'], ['t05:g0506a', '05', '05061000'],
  ['t06:g001', '06', '06011000'], ['t06:g002', '06', '06021020'], ['t06:g003', '06', '06021010'],
  ['t08:g001', '08', '08028000'], ['t08:g002', '08', '08031010'], ['t08:g003', '08', '08031020'],
  ['t09:g001', '09', '09019010'], ['t09:g002', '09', '09021010'], ['t09:g003', '09', '09023010'],
  ['t12:g001', '12', '12011000'], ['t12:g002', '12', '12030000'], ['t12:g003', '12', '12040000'],
  ['t13:g001', '13', '13012000'], ['t13:g002', '13', '13019040'], ['t13:g003', '13', '13022000'],
  ['t14:g001', '14', '14042000'], ['t14:g002', '14', '14049020'], ['t14:g003', '14', '14049030'], ['t14:g004', '14', '14049099'],
  ['t16:g001', '16', '16010010'], ['t16:g002', '16', '16022000'], ['t16:g003', '16', '16025010'],
  ['t17:g001', '17', '17022000'], ['t17:g002', '17', '17023010'], ['t17:g003', '17', '17023020'],
  ['t18:g001', '18', '18010010'], ['t18:g002', '18', '18031000'], ['t18:g003', '18', '18032000'],
  ['t21:g001', '21', '21012020'], ['t21:g002', '21', '21012030'], ['t21:g003', '21', '21021000'],
  ['t22:g001', '22', '22011010'], ['t22:g002', '22', '22011020'], ['t22:g003', '22', '22021020'],
  ['t23:g001', '23', '23012020'], ['t23:g002', '23', '23011000'], ['t23:g003', '23', '23021000'],
  ['t26:g2601a', '26', '26012000'], ['t26:g2603a', '26', '26030000'], ['t26:g2608a', '26', '26080000'],
  ['t27:g2701a', '27', '27012000'], ['t27:g2704a', '27', '27040010'], ['t27:g2707a', '27', '27071000'],
  ['t28:g001', '28', '28011000'], ['t28:g002', '28', '28012000'], ['t28:g003', '28', '28020000'],
  ['t30:g001', '30', '30031010'], ['t30:g002', '30', '30041020'], ['t30:g003', '30', '30012000'],
  ['t31:g001', '31', '31010010'], ['t31:g002', '31', '31021000'], ['t31:g003', '31', '31023000'],
  ['t32:g3201a', '32', '32012000'], ['t32:g3207a', '32', '32074000'], ['t32:g3213a', '32', '32131000'],
  ['t35:g3501a', '35', '35011000'],
  ['t37:g3701a', '37', '37011000'], ['t37:g3705a', '37', '37050020'], ['t37:g3707a', '37', '37071000'],
  ['t41:g4105a', '41', '41051000'], ['t41:g4113a', '41', '41131000'],
  ['t43:g4301a', '43', '43011000'], ['t43:g4303a', '43', '43031000'], ['t43:g4304a', '43', '43040010'],
  ['t45:g4501a', '45', '45011000'], ['t45:g4503a', '45', '45031000'], ['t45:g4504a', '45', '45041000'],
  ['t46:g001', '46', '46012100'], ['t46:g002', '46', '46012200'], ['t46:g003', '46', '46019220'], ['t46:g004', '46', '46019920'],
  ['t47:g4701a', '47', '47010000'], ['t47:g4702a', '47', '47020010'], ['t47:g4707a', '47', '47071000'],
  ['t50:g5001a', '50', '50010000'], ['t50:g5002a', '50', '50020000'], ['t50:g5004a', '50', '50040000'],
  ['t51:g5101a', '51', '51013000'], ['t51:g5102a', '51', '51022000'], ['t51:g5105a', '51', '51051000'],
  ['t52:g5201a', '52', '52010000'], ['t52:g5203a', '52', '52030000'], ['t52:g5204a', '52', '52042000'],
  ['t53:g5301a', '53', '53011000'], ['t53:g5303a', '53', '53031000'], ['t53:g5306a', '53', '53061000'],
  ['t75:g7502a', '75', '75021000'], ['t75:g7504a', '75', '75040000'], ['t75:g7506a', '75', '75061000'],
  ['t78:g7801a', '78', '78011000'], ['t78:g7804a', '78', '78042000'], ['t78:g7806a', '78', '78060020'],
  ['t79:g7901a', '79', '79012000'], ['t79:g7903a', '79', '79031000'], ['t79:g7905a', '79', '79050040'],
  ['t80:g8001a', '80', '80011000'], ['t80:g8003a', '80', '80030010'], ['t80:g8007a', '80', '80070020'],
  ['t81:g001', '81', '81082000'], ['t81:g002', '81', '81082000'], ['t81:g003', '81', '81083000'], ['t81:g004', '81', '81089000'], ['t81:g005', '81', '81089000'],
  ['t86:g8601a', '86', '86011000'], ['t86:g8602a', '86', '86021000'], ['t86:g8604a', '86', '86040000'],
  ['t89:g8904a', '89', '89040010'], ['t89:g8905a', '89', '89051000'], ['t89:g8907a', '89', '89071000'],
  ['t92:0000', '92', '92071000'], ['t92:g001', '92', '92060000'], ['t92:g002', '92', '92060000'], ['t92:g003', '92', '92060000'], ['t92:g004', '92', '92060000'],
  ['t93:g9304a', '93', '93040010'], ['t93:g9305a', '93', '93051000'],
  ['t97:g9704a', '97', '97040000'], ['t97:g9706a', '97', '97061000'],
];
const giuHong = MUC_GIU.filter(([id, ch, ma]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma === ma && !(e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA'));
});
can(MUC_GIU.length === 121 && giuHong.length === 0, '121/121 mục GIU giữ nguyên mã chốt và không có GIA_DINH_MO_TA (hỏng=' + giuHong.length + ')');

// 4. Kiểm 3 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn
const MUC_DK = [
  ['t33:0000', '33', 'chất liệu: bột keo tự nhiên, bột bách hương, que tre ; công dụng: thắp hương'],
  ['t54:0006', '54', 'công dụng: sản xuất lưới đánh cá'],
  ['t54:0007', '54', 'công dụng: thêu đóng gói bán lẻ'],
];
const dkHong = MUC_DK.filter(([id, ch, dk]) => {
  const e = mapCh[ch].get('thi-truong:' + id);
  return !(e && e.chot?.ma && (e.thuoc || []).some((t) => t.theo === 'GIA_DINH_MO_TA' && t.dieuKien === dk));
});
can(MUC_DK.length === 3 && dkHong.length === 0, '3/3 mục CAN_DIEU_KIEN gắn đúng GIA_DINH_MO_TA nguyên văn (hỏng=' + dkHong.length + ')');

// 5. Kiểm 13 mục CAN_HOI rút sạch khỏi tệp chốt, dựng TEN_THI_TRUONG_CAN_HOI và vượt timTriThuc <= 8192 B
const MUC_HOI = [
  { id: 't07:0000', ch: '07', ten: 'Hành tây củ', tepCu: 'ten-thi-truong-07.json', tepHoi: 'ten-thi-truong-can-hoi-07.json', bac: 4, cam: [] },
  { id: 't54:0003', ch: '54', ten: 'Vải dệt thoi đã nhuộm', tepCu: 'ten-thi-truong-trong-tai-54.json', tepHoi: 'ten-thi-truong-can-hoi-54.json', bac: 4, cam: ['polyeste dún', 'polyester dún', '100', 'ô dù'] },
  { id: 't55:0003', ch: '55', ten: 'Sợi len', tepCu: 'ten-thi-truong-trong-tai-55.json', tepHoi: 'ten-thi-truong-can-hoi-55.json', bac: 4, cam: ['polyester', '100', 'đan/móc', 'đan móc'] },
  { id: 't55:0005', ch: '55', ten: 'Sợi xe', tepCu: 'ten-thi-truong-trong-tai-55.json', tepHoi: 'ten-thi-truong-can-hoi-55.json', bac: 4, cam: ['rayon', 'nylon', 'polyester', '18', '27'] },
  { id: 't57:0002', ch: '57', ten: 'Thảm trang trí', tepCu: 'ten-thi-truong-trong-tai-57.json', tepHoi: 'ten-thi-truong-can-hoi-57.json', bac: 4, cam: ['vải nhung', 'sợi nhân tạo'] },
  { id: 't57:0006', ch: '57', ten: 'Thảm trải sàn họa tiết thổ cẩm', tepCu: 'ten-thi-truong-trong-tai-57.json', tepHoi: 'ten-thi-truong-can-hoi-57.json', bac: 4, cam: ['nỉ'] },
  { id: 't58:0004', ch: '58', ten: 'Dây ruy băng dệt thoi', tepCu: 'ten-thi-truong-58.json', tepHoi: 'ten-thi-truong-can-hoi-58.json', bac: 6, cam: ['phụ kiện may thảm', 'may thảm'] },
  { id: 't58:0002', ch: '58', ten: 'Băng dính nhám gai', tepCu: 'ten-thi-truong-trong-tai-58.json', tepHoi: 'ten-thi-truong-can-hoi-58.json', bac: 4, cam: ['thảm lót', 'ô tô'] },
  { id: 't74:0000', ch: '74', ten: 'Đầu nối ống nước', tepCu: 'ten-thi-truong-74.json', tepHoi: 'ten-thi-truong-can-hoi-74.json', bac: 4, cam: ['đồng thau'] },
  { id: 't74:0010', ch: '74', ten: 'Khớp nước quay', tepCu: 'ten-thi-truong-74.json', tepHoi: 'ten-thi-truong-can-hoi-74.json', bac: 4, cam: ['đồng tinh luyện'] },
  { id: 't74:0014', ch: '74', ten: 'Đinh tán đầu tròn', tepCu: 'ten-thi-truong-74.json', tepHoi: 'ten-thi-truong-can-hoi-74.json', bac: 4, cam: ['brass', 'may mặc'] },
  { id: 't81:0000', ch: '81', ten: 'Dây cắt kim loại', tepCu: 'ten-thi-truong-81.json', tepHoi: 'ten-thi-truong-can-hoi-81.json', bac: 4, cam: ['molipđen', 'molypđen', 'máy cắt kim loại'] },
  { id: 't92:0001', ch: '92', ten: 'Đàn ghi ta', tepCu: 'ten-thi-truong-92.json', tepHoi: 'ten-thi-truong-can-hoi-92.json', bac: 4, cam: ['maple', 'gỗ maple'] },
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

// 6. Toàn bộ canCuCau trong 47 chương ghim nguyên văn được
let hongGhim = 0;
for (const ch of CHUONG_47) {
  for (const e of byCh[ch]) {
    if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
    for (const cc of e.hoiKhach?.canCuCau || []) {
      for (const c of cc) {
        if (!chu(c.id) || !ghim(c.id, c.trich).ok) hongGhim += 1;
      }
    }
  }
}
can(hongGhim === 0, 'Mọi trích dẫn canCuCau trên 47 chương đều ghim nguyên văn được (lỗi=' + hongGhim + ')');

// 7. 0 ký tự Hán tự/lạ trong toàn bộ GIA_DINH_* của 47 chương và 0 ký tự phần trăm ASCII trong GIA_DINH_MO_TA + toàn bộ GIA_DINH_* thuộc nguồn 47 chương; không sinh *.e5.json
let badChar = 0;
let badPct = 0;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const CHUONG_SET = new Set(CHUONG_47);
for (const ch of CHUONG_47) {
  for (const e of byCh[ch]) {
    const mSrc = /^thi-truong:t(\d{2}):/.exec(String(e.nguon || ''));
    const thuoc47 = Boolean(mSrc && CHUONG_SET.has(mSrc[1]));
    for (const t of e.thuoc || []) {
      if (t.theo === 'GIA_DINH_MO_TA' || t.theo === 'GIA_DINH_DONG_THUAN' || t.theo === 'GIA_DINH_TRONG_TAI') {
        const dkStr = String(t.dieuKien || '');
        if (/[\u4e00-\u9fff\u0590-\u05ff\uFFFD]/.test(dkStr)) badChar++;
        if ((t.theo === 'GIA_DINH_MO_TA' || thuoc47) && dkStr.includes(KY_TU_PHAN_TRAM)) badPct++;
      }
    }
  }
}
can(badChar === 0, '0 ký tự Hán tự/lạ trong toàn bộ GIA_DINH_* của 47 chương (badChar=' + badChar + ')');
can(badPct === 0, '0 ký tự phần trăm ASCII trong GIA_DINH_MO_TA và nguồn 47 chương (badPct=' + badPct + ')');
const coE5 = CHUONG_47.some((ch) => fs.existsSync(path.join(GOC, 'data', 'thuc-the', ch + '.e5.json')));
can(!coE5, 'Không sinh tệp .e5.json cho 47 chương (coE5=' + coE5 + ')');

console.log('kiem-soat-chot-dot2-47ch: ' + dat + '/' + (dat + sai) + ' ca dat');
console.log(`${dat}/${dat + sai} passed, ${sai} failed`);
if (sai > 0) process.exit(1);
