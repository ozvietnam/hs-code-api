// scripts/test-tri-thuc-cua-vao.mjs — M-87 khâu 1: ca tay móng tay giả + ca ngược (nhật ký khoan Ch.39).
// M-88: timTriThuc() trở thành BẤT ĐỒNG BỘ (có thể nạp mô hình e5 khi cờ TRI_THUC_THEO_NGHIA bật) → các lời gọi ở đây await.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { timTriThuc, TRAN } = require('../lib/tri-thuc/cua-vao-cong.js');
let dat = 0, truot = 0; const ca = (t, ok) => { ok ? dat++ : (truot++, console.error('TRUOT', t)); };
const a = await timTriThuc('móng tay giả');
const e = a.thucThe[0];
ca('móng tay giả → thực thể Móng tay nhân tạo', e && e.ten === 'Móng tay nhân tạo');
ca('có chot 39269099 kèm căn cứ', e && e.chot && e.chot.ma === '39269099' && e.chot.canCu.length > 0 && e.chot.kiemCheo && e.chot.kiemCheo.khop === true);
ca('thuoc có điều kiện "bằng plastic" từ 33.04(c), có nguyên văn', e && e.thuoc.some((t) => t.dieuKien === 'bằng plastic' && /Móng tay nhân tạo/.test(t.nguyenVan)));
ca('gói ≤ 8 KB', a.kichThuoc <= TRAN);
const b = await timTriThuc('áo mưa');
ca('áo mưa: tên luật đứng trước, bao cao su (nếu có) có cờ va chạm', b.thucThe[0] && b.thucThe[0].ten === 'áo mưa' && b.thucThe.slice(1).every((x) => !/bao cao su/.test(x.ten) || x.vaCham));
const rong = await timTriThuc('xyzqw không có hàng này');
ca('NGUOC: chuỗi vô nghĩa trả rỗng, không bịa', rong.thucThe.length === 0);
ca('NGUOC: không trả vết nội bộ (vet) ra Cổng', !JSON.stringify(a).includes('"vet"'));
// Đường 1 lượt (CEO 30/11): trúng mã chốt thì có ketLuan ngay, kèm giả định từ điều kiện luật.
ca('1 lượt: móng tay giả có ketLuan 39269099, căn cứ, giả định "bằng plastic"', a.ketLuan && a.ketLuan.ma === '39269099' && a.ketLuan.canCu.length > 0 && a.ketLuan.giaDinh.includes('bằng plastic') && a.ketLuan.daKiemVet === true);
ca('1 lượt: hướng dẫn nói rõ không cần gọi thêm công cụ', a.ketLuan && /Không cần gọi thêm công cụ/.test(a.huongDan));
ca('NGUOC 1 lượt: áo mưa (tên va chạm) không có ketLuan', !b.ketLuan || b.thucThe[0].ten === b.ketLuan.thucThe && !b.thucThe[0].vaCham);
ca('NGUOC 1 lượt: chuỗi vô nghĩa không có ketLuan', !rong.ketLuan);
console.log(`test-tri-thuc-cua-vao: ${dat}/${dat + truot} ca dat`); process.exit(truot ? 1 : 0);
