// scripts/test-tri-thuc.mjs — Móng v2 (ADR-0013): ca tay ghi trong docs/mong-v2/nhat-ky-khoan-c39.md. Mỗi lõi có ca ngược.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const g = require('../lib/tri-thuc/ghim-toa-do.js');
const c = require('../lib/tri-thuc/chi-muc.js');
let dat = 0, truot = 0;
const ca = (ten, ok) => { if (ok) dat++; else { truot++; console.error('TRUOT', ten); } };

// Lõi 1 — ghim toạ độ (ca móng tay giả + ca ngược)
ca('ghim 33.04(c)', g.ghim('nhom:3304:ct:12', '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26;').ok);
ca('ghim 39.26(13) theo câu', g.ghim('nhom:3926:ct:16#1', '(13) Móng tay nhân tạo.').ok);
ca('ghim WCO 3926.90/13', g.ghim('wco:392690:13', 'Artificial fingernails of plastics, also known as').ok);
ca('ghim nới khoảng trắng', g.ghim('nhom:3926:ct:16', '(13)  Móng tay\nnhân tạo.').ok);
ca('NGUOC: dán chữ EN vào trích', !g.ghim('bieu:392690', '- Loại khác:  (EN: other)').ok);
ca('NGUOC: trích bịa', !g.ghim('nhom:3926:ct:16', '(13) Móng tay giả.').ok);
ca('NGUOC: nút không có', g.ghim('nhom:9999:ct:1', 'bất kỳ').lyDo === 'KHONG_CO_NUT');
const r = g.ghim('nhom:3926:ct:16#1', '(13) Móng tay nhân tạo.');
ca('toạ độ trả về đúng nguyên văn', r.nguyenVan === '(13) Móng tay nhân tạo' && r.cau.includes('nhom:3926:ct:16#1'));
// Tên tiếng Anh chính thức của biểu song ngữ (bước 4b): id "en:<mã>", lớp LUAT_EN
const en = g.ghim("en:39269099", "Plastics; other articles n.e.c. in chapter 39");
ca("ghim en:39269099 vào tên tiếng Anh của biểu (LUAT_EN)", en.ok && en.lop === "LUAT_EN" && g.chu("en:39269099") === "Plastics; other articles n.e.c. in chapter 39");
ca("NGUOC: tên tiếng Anh bịa bị chặn", g.ghim("en:39269099", "Plastics; artificial fingernails").lyDo === "KHONG_NGUYEN_VAN");
const che = g.cheThongTin('0972 433 318, ceo@vd.com, MST: 0101234567, 192.168.1.131');
ca('che thông tin riêng', !/0972|ceo@|0101234567|192\.168/.test(che));

// Hướng A — tìm chữ trên câu luật (FTS5)
const ids = (q) => c.timCau(q).map((x) => x.id);
ca('A: "móng tay nhân tạo" ra đúng 2 câu quyết định', JSON.stringify(ids('móng tay nhân tạo').sort()) === JSON.stringify(['nhom:3304:ct:12#1', 'nhom:3926:ct:16#1']));
ca('A: "false nails" ra WCO 3926.90/13 (lớp OCR)', c.timCau('false nails').some((x) => x.id === 'wco:392690:13#1' && x.lop === 'HUONG_DAN_OCR'));
ca('A NGUOC: "móng tay giả" không có cụm trong luật thì rỗng, không trả nhiễu', ids('móng tay giả').length === 0);
ca('A: "ống tiêm" có mục (11) của 39.26', ids('ống tiêm').includes('nhom:3926:ct:14#7'));
ca('A: không trả thông báo phân loại (tiền lệ) làm cửa vào', !c.timCau('ống tiêm', { gioiHan: 50 }).some((x) => x.kho === 'tb'));

console.log(`test-tri-thuc: ${dat}/${dat + truot} ca dat`);
process.exit(truot ? 1 : 0);
