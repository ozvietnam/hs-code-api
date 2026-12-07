// #2776 (CUS 07/12, đèn để bàn LED): cổng phân nhóm "Loại khác" so thêm tên nút một gạch của anh em đứng trước
// (cờ HS_PN6_KHAC_SO_CHA, mặc định TẮT). Tất định, không LLM, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
delete process.env.HS_PN6_KHAC_SO_CHA;
const { kiemPhanNhomEarlyHoi } = require('../lib/engine-loop.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); } };
const goi = (hs, ten) => kiemPhanNhomEarlyHoi({ ee: { hs }, r1: {}, raw: { tenHang: ten }, gathered: {}, product: { nameVi: ten }, productText: ten });
const CUS = 'Đèn để bàn trang trí, vỏ silicone hình thú, nguồn sáng LED gắn liền, pin sạc tích hợp 5V, công suất 1W';

// Cờ TẮT = như main
const t0 = goi('94054290', CUS);
check('cờ TẮT: ca CUS vẫn cho dừng hỏi sớm ở 940542 (như main)', t0.ok === true && t0.hs6 === '940542', t0);

process.env.HS_PN6_KHAC_SO_CHA = 'on';
const t1 = goi('94054290', CUS);
check('cờ BẬT: ca CUS "đèn để bàn" chọn 940542 ⇒ không dừng sớm (leo vòng 2), KHÔNG tự đổi mã', t1.ok === false && t1.lyDo === 'SO_TAY_PHAN_NHOM_6_NGHI' && !t1.hs6, t1);
const t2 = goi('94054290', 'Đèn bàn LED pin sạc');
check('cờ BẬT: "đèn bàn" chọn 940542 ⇒ leo vòng 2', t2.ok === false, t2);
// Ca ngược
check('ngược: đèn treo trần LED chọn 940542 ⇒ giữ (không khớp nút đèn bàn)', goi('94054290', 'Đèn treo trần LED 20W').ok === true);
check('ngược: đèn pha LED ngoài trời chọn 940542 ⇒ giữ', goi('94054290', 'Đèn pha LED ngoài trời 50W').ok === true);
check('ngược: đã chọn đúng 940521 ⇒ giữ', goi('94052190', 'Đèn bàn LED pin sạc').ok === true);
check('ngược: danh từ đầu chung cả nhóm ("nước ép") không phải cụm phân biệt ⇒ giữ 200989',
  goi('20098999', 'Nước ép từ một loại quả, quả hạch (nut) hoặc rau khác, loại khác').ok === true);
// Một ca ngoài Chương 94: tôm shrimp mà R1 chọn phân nhóm "khác" 160569
check('cờ BẬT: "Tôm shrimp và tôm prawn" chọn 160569 (loại khác) ⇒ leo vòng 2', goi('16056990', 'Tôm shrimp và tôm prawn').ok === false);
delete process.env.HS_PN6_KHAC_SO_CHA;

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
