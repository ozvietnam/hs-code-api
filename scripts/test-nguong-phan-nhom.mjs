// Cổng ngưỡng số trong TÊN phân nhóm 6 số (lib/nguong-phan-nhom.js) + nối vào chotDong8 (lib/so-tay-gates.js).
// Ca thật: #2694 (động cơ DC 24V 3,5 W chốt nhầm 85013170), #2695 (động cơ DC 24V 2,2 W). Tất định, không AI.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { kiemNguongPhanNhom, docSo } = require('../lib/nguong-phan-nhom.js');
const { chotDong8 } = require('../lib/so-tay-gates.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); } };
const trai = (p6, t) => Boolean(kiemNguongPhanNhom(p6, t)?.trai);

// Đọc số kiểu Việt Nam
check('docSo "1.000" = 1000', docSo('1.000') === 1000);
check('docSo "37,5" = 37.5', docSo('37,5') === 37.5);
check('docSo "3.5" = 3.5', docSo('3.5') === 3.5);

// Ngưỡng NGẦM "… khác" sau 8501.10 (≤ 37,5 W)
const r2694 = kiemNguongPhanNhom('850131', 'Động cơ kéo linh kiện của bộ cấp liệu, kích thước 5x5x2cm, động cơ 1 chiều DC 24V, công suất 3.5W, vỏ thép, hàng mới');
check('#2694: động cơ DC 3,5 W trái 850131, đề xuất 850110', r2694?.trai && r2694.deXuat === '850110' && r2694.rangBuoc.ngam === true, r2694);
check('#2695: "động cơ điện 1 chiều 24 v, 2.2w" trái 850131', trai('850131', 'phân loại hs code động cơ điện 1 chiều 24 v, 2.2w'));
check('động cơ xoay chiều 1 pha 20 W trái 850140 (Động cơ xoay chiều khác, một pha)', trai('850140', 'Động cơ điện xoay chiều 1 pha 220V công suất 20W'));
// Ngưỡng TƯỜNG MINH
check('động cơ DC 1200 W trái 850131 (không quá 750 W)', trai('850131', 'Động cơ DC 24V công suất 1200W'));
check('quạt trần 200 W trái 841451 (không quá 125 W)', trai('841451', 'Quạt trần công suất 200W'));
check('băng keo cuộn rộng 50 cm trái 391910 (rộng không quá 20 cm)', trai('391910', 'Băng keo dán plastic tự dính dạng cuộn, chiều rộng 50 cm'));
check('cân tối đa 50 kg trái 842381 (không quá 30 kg)', trai('842381', 'Cân điện tử tối đa 50 kg'));
check('ô tô 1.600 cc trái 870322 (trên 1.000 nhưng không quá 1.500 cc)', trai('870322', 'Ô tô 5 chỗ dung tích xi lanh 1.600 cc'));

// Ca NGƯỢC — không được chặn oan
check('ngược: động cơ DC 200 W trong 850131 (37,5 < 200 ≤ 750)', !trai('850131', 'Động cơ DC 24V công suất 200W'));
check('ngược: máy phát điện một chiều 15 W giữ 850131 (8501.10 chỉ là động cơ)', !trai('850131', 'Máy phát điện một chiều 15W'));
check('ngược: quạt bàn 45 W trong 841451', !trai('841451', 'Quạt bàn công suất 45W'));
check('ngược: băng keo cuộn rộng 2 cm trong 391910', !trai('391910', 'Băng keo dạng cuộn rộng 2 cm'));
check('ngược: cân tối đa đúng 30 kg trong 842381', !trai('842381', 'Cân điện tử khả năng cân tối đa 30 kg'));
check('ngược: ô tô đúng 1.500 cc trong 870322', !trai('870322', 'Ô tô 5 chỗ dung tích xi lanh 1.500 cc'));
check('ngược: câu GIỚI HẠN chép từ tên biểu ("trên 1.000 cc nhưng không quá 1.500 cc") không phải số đo', !trai('870322', 'dung tích xi lanh trên 1.000 cc nhưng không quá 1.500 cc: ô tô'));
check('ngược: "kích thước 5x5x2cm" không phải chiều rộng', !trai('391910', 'Băng keo dạng cuộn kích thước 5x5x30cm'));
check('ngược: mô tả không có số ⇒ không kết luận', !trai('850131', 'Động cơ điện một chiều'));
check('ngược: "vòng xoắn" không đọc thành volt', !trai('540331', 'Sợi viscose rayon xoắn 192 vòng xoắn trên mét'));
check('ngược: mã lạ / mô tả rỗng ⇒ null', kiemNguongPhanNhom('999999', 'x') === null && kiemNguongPhanNhom('850131', '') === null);

// Nối vào chotDong8 sau cờ HS_NGUONG_PHAN_NHOM (mặc định TẮT — Quản trị mac-agy rà ADR-0015, 07/12/2026).
delete process.env.HS_NGUONG_PHAN_NHOM;
const c0 = chotDong8({ hs: '85013170', productText: 'Động cơ điện một chiều 24V, công suất 2,2W' });
check('cờ TẮT: chotDong8 không chạy cổng ngưỡng (như main — không có lyDo trai-nguong-phan-nhom)', c0.lyDo !== 'trai-nguong-phan-nhom', c0);
process.env.HS_NGUONG_PHAN_NHOM = 'off';
const c0b = chotDong8({ hs: '85013170', productText: 'Động cơ điện một chiều 24V, công suất 2,2W' });
check('cờ "off" ≡ không đặt (JSON trùng từng byte)', JSON.stringify(c0b) === JSON.stringify(c0));
// Cờ BẬT: không chốt dòng trái ngưỡng (chiều an toàn), giữ chốt khi thông số trong ngưỡng
process.env.HS_NGUONG_PHAN_NHOM = 'on';
const c1 = chotDong8({ hs: '85013170', productText: 'Động cơ điện một chiều 24V, công suất 2,2W' });
check('chotDong8 85013170 + 2,2 W ⇒ KHONG_THE_CHOT trai-nguong-phan-nhom, đề xuất 850110', c1.ketQua === 'KHONG_THE_CHOT' && c1.lyDo === 'trai-nguong-phan-nhom' && c1.deXuat === '850110', c1);
check('chotDong8 trả nguồn nguyên văn tên phân nhóm', (c1.traNguon || [])[0]?.nguon === 'tieuDe.850110' && /37,5 W/.test((c1.traNguon || [])[0]?.trich || ''), c1.traNguon);
const c2 = chotDong8({ hs: '84238110', productText: 'Cân điện tử tối đa 50 kg' });
check('chotDong8 84238110 + 50 kg ⇒ không chốt', c2.ketQua !== 'CHOT', c2);
const c3 = chotDong8({ hs: '85013170', productText: 'Động cơ điện một chiều 24V, công suất 200W' });
check('ngược: chotDong8 85013170 + 200 W không bị cổng ngưỡng chặn', c3.lyDo !== 'trai-nguong-phan-nhom', c3);

delete process.env.HS_NGUONG_PHAN_NHOM;
console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
