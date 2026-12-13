import './test-isolate-data.mjs';
// scripts/test-ten-tu-thong-bao.mjs — Cổng của việc đúc tên bổ trợ từ thông báo phân loại (#2987).
//   1. Luật rút tên (lib/tri-thuc/ten-tu-thong-bao.js): đầu cụm tên khai, đầu cụm bản chất, không tên doanh nghiệp, không tên què.
//   2. Hai lớp lọc: độ thuần giữa các nhóm, và chữ luật dùng chung cho nhiều nhóm.
//   3. Tệp nguồn trong repo khớp bản dựng lại, chỉ lấy từ nửa DUC, không đụng chương hoãn.
//   4. Kho thực thể mang đúng các tên đó: lớp BO_TRO trên thực thể nút của dòng, không tạo chot.
// Chỉ đọc, 0 lượt LLM, không mạng.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dungNguon, CHUONG_HOAN } from './tri-thuc/duc-ten-tb-tchq.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = require('../lib/tri-thuc/ten-tu-thong-bao');
const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq');

let dat = 0;
let hong = 0;
function kiem(ten, dk, chiTiet = '') {
  if (dk) { dat += 1; console.log(`PASS ${ten}`); } else { hong += 1; console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`); }
  return Boolean(dk);
}
const rut = (s) => T.tenTuMoTa(s).map((x) => `${x.lop}:${x.ten}`).join(' | ');

// ── 1. Rút tên ───────────────────────────────────────────────────────────────────────────────────────────────
kiem('rút đầu cụm bản chất Hải quan ghi sau dấu gạch dài; tên khai quá dài thì không cắt cụt',
  rut('Nguyên liệu thực phẩm - ExcelPro VN 100, dạng bột dùng trong công nghiệp thực phẩm (20 kg/bao) — Bột từ thịt lợn, đã sấy khô') === 'BAN_CHAT:bột từ thịt lợn',
  rut('Nguyên liệu thực phẩm - ExcelPro VN 100, dạng bột dùng trong công nghiệp thực phẩm (20 kg/bao) — Bột từ thịt lợn, đã sấy khô'));
kiem('rút đầu cụm tên khai và dừng ở dấu ngoặc, dấu phẩy, từ mở thuộc tính',
  rut('Chất tạo ngọt Glucose Syrup (GLUCOSE SYRUP), dạng lỏng').startsWith('TEN_KHAI:chất tạo ngọt glucose syrup')
  && rut('Dung dịch Natri bisulfit trong nước, dùng xử lý nồi hơi') === 'TEN_KHAI:dung dịch natri bisulfit',
  `${rut('Chất tạo ngọt Glucose Syrup (GLUCOSE SYRUP), dạng lỏng')} || ${rut('Dung dịch Natri bisulfit trong nước, dùng xử lý nồi hơi')}`);
kiem('đoạn khuôn của hồ sơ xác định trước không thành tên',
  rut('MS - Theo hồ sơ xác định trước mã số, thông tin mặt hàng như sau: - Thành phần, cấu tạo, công thức hóa học: Hoạt chất chính') === ''
  && T.dauCum('2. Tóm tắt mô tả hàng hóa được xác định trước mã số: Tên thương mại') === '');
kiem('tên doanh nghiệp không vào kho; tên trong ngoặc vẫn lấy được',
  rut('Máy bơm của Công ty TNHH ABC (bơm ly tâm)') === 'TEN_KHAI:bơm ly tâm', rut('Máy bơm của Công ty TNHH ABC (bơm ly tâm)'));
kiem('lời nói về công dụng hoặc số thứ tự mục không phải tên',
  !T.tenHopLe('nguyên liệu sản xuất tủ lạnh') && !T.tenHopLe('npl sản xuất mỹ phẩm') && !T.tenHopLe('mặt hàng stt') && T.tenHopLe('dầu hạnh nhân'));
kiem('tên một từ phải dài từ 7 ký tự; tên hai từ được nhận', !T.tenHopLe('shuttle'.slice(0, 6)) && T.tenHopLe('lactose') && T.tenHopLe('phô mai') && !T.tenHopLe('') && !T.tenHopLe('12 34'));
kiem('cụm dài quá 6 từ bị bỏ chứ không cắt cụt',
  T.dauCum('Chế phẩm hóa học của ngành công nghiệp hóa chất tổng hợp hữu cơ') === '' && T.dauCum('Vải dệt kim đan dọc') === 'vải dệt kim đan dọc');

// ── 2. Hai lớp lọc ─────────────────────────────────────────────────────────────────────────────────────────────
const bg = [
  { ma: '29334900', so: '1/TB-TCHQ', moTa: 'Moxifloxacin hydrochloride, dạng bột — Hợp chất dị vòng' },
  { ma: '28271000', so: '2/TB-TCHQ', moTa: 'Bột trắng ABC — Hợp chất dị vòng' }, // "hợp chất dị vòng" có ở hai nhóm
  { ma: '72123010', so: '3/TB-TCHQ', moTa: 'Thép cuộn không hợp kim, mạ kẽm' },
  { ma: '04069000', so: '4/TB-TCHQ', moTa: 'Phô mai hữu cơ, loại 200 g' },
];
const r1 = T.ducTen(bg);
const co = (r, ten) => r.ten.some((x) => x.ten === ten);
kiem('độ thuần: tên có trong mô tả của hai nhóm bị bỏ, tên chỉ ở một nhóm được giữ',
  !co(r1, 'hợp chất dị vòng') && co(r1, 'moxifloxacin hydrochloride') && co(r1, 'phô mai hữu cơ') && r1.thongKe.boVi2NhomTroLen === 1, JSON.stringify(r1.thongKe));
const tuLuat = new Map([
  ['7210', new Set(['thép', 'không', 'hợp', 'kim', 'cuộn', 'cán', 'phẳng'])],
  ['7212', new Set(['thép', 'không', 'hợp', 'kim', 'cuộn', 'cán', 'phẳng'])],
  ['0406', new Set(['pho', 'mát', 'và', 'curd'])],
  ['2933', new Set(['hợp', 'chất', 'dị', 'vòng'])],
]);
const r2 = T.ducTen(bg, { tuLuatTheoNhom: tuLuat });
kiem('chữ luật dùng chung: "thép cuộn không hợp kim" (đủ chữ trong luật của nhóm anh em 72.10) bị bỏ; tên ngoài đời vẫn giữ',
  co(r1, 'thép cuộn không hợp kim') && !co(r2, 'thép cuộn không hợp kim') && co(r2, 'phô mai hữu cơ') && co(r2, 'moxifloxacin hydrochloride') && r2.thongKe.boViChuLuatDungChung === 1,
  JSON.stringify(r2.thongKe));
kiem('mỗi tên đúc ra kèm mã 8 số, số thông báo và số mô tả hỗ trợ',
  r2.ten.every((x) => /^\d{8}$/.test(x.ma) && x.so.length >= 1 && x.hoTro >= 1 && ['TEN_KHAI', 'BAN_CHAT'].includes(x.lop)));
kiem('cùng đầu vào cho cùng đầu ra, đúng thứ tự', JSON.stringify(T.ducTen(bg, { tuLuatTheoNhom: tuLuat })) === JSON.stringify(r2));

// ── 3. Tệp nguồn trong repo ───────────────────────────────────────────────────────────────────────────────────
const THU_MUC = path.join(GOC, 'data', 'thuc-the', 'nguon');
const { tep, thongKe } = dungNguon();
console.log(`    đúc: ${JSON.stringify(thongKe)}`);
const coSan = fs.readdirSync(THU_MUC).filter((f) => /^ten-tb-tchq-\d{2}\.jsonl$/.test(f)).sort();
const lech = [...tep.entries()].filter(([ch, nd]) => { const p = path.join(THU_MUC, `ten-tb-tchq-${ch}.jsonl`); return !fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== nd; }).map(([ch]) => ch);
kiem(`tệp nguồn trong repo khớp bản dựng lại (${tep.size} chương), không tệp thừa`,
  tep.size > 0 && lech.length === 0 && coSan.length === tep.size, `lệch: ${lech.join(', ')} | có sẵn ${coSan.length}`);
kiem('chương hoãn không có tệp nguồn', CHUONG_HOAN.every((ch) => !tep.has(ch) && !coSan.includes(`ten-tb-tchq-${ch}.jsonl`)));
const dong = [];
for (const f of coSan) for (const d of fs.readFileSync(path.join(THU_MUC, f), 'utf8').split('\n')) if (d) dong.push({ ...JSON.parse(d), _tep: f });
kiem('mọi tên chỉ dẫn thông báo NỬA DUC; mã đúng chương của tệp; có đủ trường',
  dong.length > 0 && dong.every((o) => /^bieu:\d{8}$/.test(o.ma) && o._tep === `ten-tb-tchq-${o.ma.slice(5, 7)}.jsonl` && T.tenHopLe(o.ten)
    && Array.isArray(o.so) && o.so.length > 0 && o.so.every((s) => nuaCuaSo(s) === 'DUC') && Array.isArray(o.canCu) && ['TEN_KHAI', 'BAN_CHAT'].includes(o.lopTen)),
  JSON.stringify(dong.find((o) => !o.so.every((s) => nuaCuaSo(s) === 'DUC')) || {}).slice(0, 200));
kiem('không tên nào dính chữ doanh nghiệp, thư điện tử, dãy số dài (mã số thuế, số tờ khai)',
  dong.every((o) => !/công ty|cty|tnhh|@|\d{9,}/.test(o.ten)), (dong.find((o) => /công ty|cty|tnhh|@|\d{9,}/.test(o.ten)) || {}).ten);

// ── 4. Kho thực thể mang đúng các tên đó ──────────────────────────────────────────────────────────────────────
const chuanKhop = (s) => String(s ?? '').normalize('NFC').replace(/[“”„‟"«»]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
let thieu = 0; let saiLop = 0; let coChot = 0; let soTenTrongKho = 0; const mauThieu = [];
const theoChuong = new Map();
for (const o of dong) { const ch = o.ma.slice(5, 7); if (!theoChuong.has(ch)) theoChuong.set(ch, []); theoChuong.get(ch).push(o); }
for (const [ch, ds] of theoChuong) {
  const nut = new Map();
  for (const d of fs.readFileSync(path.join(GOC, 'data', 'thuc-the', `${ch}.jsonl`), 'utf8').split('\n')) {
    if (!d) continue;
    const tt = JSON.parse(d);
    for (const x of tt.tenKhac || []) if (String(x.nguon).startsWith('tb-tchq:')) { soTenTrongKho += 1; if (x.lop !== 'BO_TRO') saiLop += 1; if (tt.chot) coChot += 1; }
    if (tt.quyTacTen === 'DONG_BIEU_DUONG_CHA') nut.set(tt.nguon, tt);
  }
  for (const o of ds) {
    const tt = nut.get(o.ma);
    const k = chuanKhop(o.ten);
    // Tên đã là tên chính / tên khác của thực thể nút, hoặc đã có ở thực thể chốt về dòng này, thì kho không lặp lại.
    const coTen = tt && (chuanKhop(tt.ten) === k || tt.tenKhac.some((x) => chuanKhop(x.ten) === k));
    if (!coTen) { thieu += 1; if (mauThieu.length < 5) mauThieu.push(`${o.ma}:${o.ten}`); }
  }
}
kiem(`kho thực thể có ${soTenTrongKho} tên nguồn tb-tchq, tất cả lớp BO_TRO, không nằm trên thực thể có chot`, soTenTrongKho > 0 && saiLop === 0 && coChot === 0, `sai lớp ${saiLop}, có chot ${coChot}`);
kiem('tên trong tệp nguồn đều có mặt ở thực thể nút của đúng dòng (trừ tên đã có ở thực thể chốt về dòng đó: không quá 1 phần 20)',
  thieu * 20 <= dong.length, `thiếu ${thieu}/${dong.length}: ${mauThieu.join(' ; ')}`);

// ── 5. Chịu tải (quy tắc 6b) ───────────────────────────────────────────────────────────────────────────────────
for (const [nhan, tu] of [['chữ thường', 'bơm '], ['toàn tiền tố', '- 1. '], ['gần giống khuôn', 'nguyên liệu thực phẩm '], ['ngoặc mở không đóng', '(abc ']]) {
  const dai = tu.repeat(40000);
  const t0 = Date.now();
  T.tenTuMoTa(dai);
  T.dauCum(dai);
  T.ducTen([{ ma: '84131100', so: '9/TB-TCHQ', moTa: dai }]);
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp (${nhan}) xử lý dưới 2 giây`, ms < 2000, `${ms} ms`);
}

console.log(`test-ten-tu-thong-bao: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
