#!/usr/bin/env node
// scripts/test-loc-nhieu-liet-ke-thuc-the.mjs — Kiểm chứng lọc nhiễu quy tắc LIET_KE_SAU_TU_DAN trong dung-thuc-the.mjs.
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { napThucThe } = require('../lib/tri-thuc/thuc-the.js');
const { ghim } = require('../lib/tri-thuc/ghim-toa-do.js');
const { timTriThuc } = require('../lib/tri-thuc/cua-vao-cong.js');

let dat = 0;
let truot = 0;
const ca = (ten, ok, chiTiet = '') => {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}`);
  } else {
    truot += 1;
    console.error(`TRUOT ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

const lietKeTheoNguon = (ch, nguon) => napThucThe(ch)
  .filter((e) => e.quyTacTen === 'LIET_KE_SAU_TU_DAN' && e.nguon === nguon)
  .map((e) => e.ten);

// 1. Chiều ngược: các ca nhiễu từ vật liệu, thành phần, so sánh, phương pháp, đối tượng đo/cân chỉnh đã bị lọc
const lk9027 = lietKeTheoNguon('90', 'nhom:9027:ct:42');
ca('nguoc 9027:42: không còn "thép", "hợp kim", "xảy ra theo các thay đổi của nhiệt độ"',
  lk9027.length === 0, JSON.stringify(lk9027));

const lk1901 = lietKeTheoNguon('19', 'nhom:1901:ct:28');
const lk1905a = lietKeTheoNguon('19', 'nhom:1905:ct:16');
const lk1905b = lietKeTheoNguon('19', 'nhom:1905:ct:20');
const tap19 = [...lk1901, ...lk1905a, ...lk1905b];
ca('nguoc 1901/1905: không còn thành phần bánh pizza/bánh ngọt ("thịt", "trứng", "sữa", "cà phê")',
  ['thịt', 'trứng', 'sữa', 'cà phê'].every((tu) => !tap19.includes(tu)), JSON.stringify(tap19));

const lk2930 = lietKeTheoNguon('29', 'nhom:2930:ct:27');
ca('nguoc 2930:27: không còn "rượu" hay "có thể là bậc 1"',
  !lk2930.includes('rượu') && !lk2930.some((t) => /có thể là bậc/.test(t)), JSON.stringify(lk2930));

const lk1515 = lietKeTheoNguon('15', 'nhom:1515:ct:13');
ca('nguoc 1515:13: không còn "ví dụ", "sáp lỏng", "trong các chế phẩm mỹ phẩm"',
  lk1515.length === 0, JSON.stringify(lk1515));

const lk2530 = lietKeTheoNguon('25', 'nhom:2530:ct:37');
ca('nguoc 2530:37: không còn ": rửa", "nghiền"',
  lk2530.length === 0, JSON.stringify(lk2530));

const lk9031 = lietKeTheoNguon('90', 'nhom:9031:ct:15');
ca('nguoc 9031:15: không còn đối tượng cân chỉnh ("rôto", "bánh xe", "trục khuỷu")',
  lk9031.length === 0, JSON.stringify(lk9031));

const rTrong = await timTriThuc('Trống jazz bộ 5 trống bằng gỗ và hợp kim');
ca('nguoc cua-vao "Trống jazz bộ 5 trống bằng gỗ và hợp kim": 0 trả bieu:9027 hay nhom:9027:ct:42#hợp kim',
  !rTrong.thucThe.some((e) => String(e.id).startsWith('nhom:9027:') || (e.thuoc || []).some((t) => String(t.nut).startsWith('bieu:9027'))),
  JSON.stringify(rTrong.thucThe.map((e) => e.id)));

// 2. Chiều thuận: các danh sách tên hàng hợp lệ vẫn giữ nguyên & sạch dấu câu
const lk9705 = lietKeTheoNguon('97', 'nhom:9705:ct:20');
ca('thuan 9705:20: có "xác ướp" sạch dấu ":" và không còn ": xác ướp"',
  lk9705.includes('xác ướp') && !lk9705.some((t) => t.startsWith(':')), JSON.stringify(lk9705));

const lk39a = lietKeTheoNguon('39', 'nhom:3926:ct:3');
const lk39b = lietKeTheoNguon('39', 'nhom:3926:ct:15');
ca('thuan 39.26(1)&(12): giữ nguyên 5 + 10 thực thể LIET_KE_SAU_TU_DAN của Ch.39',
  JSON.stringify(lk39a) === JSON.stringify(['tạp dề', 'dây lưng', 'yếm trẻ con', 'áo mưa', 'vải lót áo'])
  && lk39b.length === 10
  && lk39b.includes('móc treo') && lk39b.includes('con số và chữ cái'),
  JSON.stringify({ lk39a, count39b: lk39b.length }));

const lk9405 = lietKeTheoNguon('94', 'nhom:9405:ct:26');
ca('thuan 9405:26: giữ đủ 5 mảnh bộ phận đèn chùm',
  ['quả tròn', 'các giọt hình trái lê', 'các mảnh hình hoa lá', 'quả treo', 'các lá nhỏ'].every((x) => lk9405.includes(x)),
  JSON.stringify(lk9405));

// 3. Toàn bộ thực thể LIET_KE_SAU_TU_DAN toàn kho đều ghim nguyên văn được, không dính dấu dẫn đầu/cuối, cân bằng ngoặc
const dsChuong = fs.readdirSync(path.join(GOC, 'data', 'thuc-the'))
  .filter((f) => /^\d{2}\.jsonl$/.test(f))
  .map((f) => f.slice(0, 2))
  .sort();
const loiGhim = [];
const loiDauCau = [];
let tongLietKe = 0;
for (const ch of dsChuong) {
  for (const e of napThucThe(ch)) {
    if (e.quyTacTen !== 'LIET_KE_SAU_TU_DAN') continue;
    tongLietKe += 1;
    if (!ghim(e.nguon, e.ten).ok) loiGhim.push(`${ch}/${e.id}: ${e.ten}`);
    if (/^[:;,]/.test(e.ten) || /[:;,]$/.test(e.ten) || /^ví dụ$/iu.test(e.ten)) loiDauCau.push(`${ch}/${e.id}: ${e.ten}`);
  }
}
ca(`toan-kho ghim nguyên văn 100 phần trăm (${tongLietKe} thực thể LIET_KE_SAU_TU_DAN trên ${dsChuong.length} chương)`,
  tongLietKe > 0 && loiGhim.length === 0, JSON.stringify(loiGhim.slice(0, 5)));
ca('toan-kho sạch dấu ":", ";", "," đầu/cuối và không còn "ví dụ" trần',
  loiDauCau.length === 0, JSON.stringify(loiDauCau.slice(0, 5)));

console.log(`test-loc-nhieu-liet-ke-thuc-the: ${dat}/${dat + truot} ca dat`);
if (truot > 0) process.exit(1);
