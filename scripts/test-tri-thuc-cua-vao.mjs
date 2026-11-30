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

// M-87 — cửa vào khớp cụm hai chiều. Đích sai phải = 0: tên NẰM TRONG câu không bao giờ sinh ketLuan.
const m1 = await timTriThuc('Móng tay giả bằng nhựa');
const m1e = m1.thucThe[0];
ca('M87: "Móng tay giả bằng nhựa" → Móng tay nhân tạo, kieuKhop NAM_TRONG_CAU, tenKhop "Móng tay giả", vẫn trả chot + dieuKien',
  m1e && m1e.ten === 'Móng tay nhân tạo' && m1e.kieuKhop === 'NAM_TRONG_CAU' && /móng tay giả/i.test(m1e.tenKhop)
  && m1e.chot && m1e.chot.ma === '39269099' && m1e.thuoc.some((t) => t.dieuKien === 'bằng plastic'));
ca('M87 NGUOC: "Móng tay giả bằng nhựa" KHÔNG có ketLuan, hướng dẫn nói rõ NAM_TRONG_CAU chưa chắc là hàng đó',
  !m1.ketLuan && /NAM_TRONG_CAU/.test(m1.huongDan) && !/Không cần gọi thêm công cụ/.test(m1.huongDan) && m1.kichThuoc <= TRAN);
const m2 = await timTriThuc('Móng tay giả');
ca('M87: "Móng tay giả" (trùng tên) vẫn có ketLuan 39269099 như cũ, không gắn kieuKhop',
  m2.ketLuan && m2.ketLuan.ma === '39269099' && m2.thucThe[0] && m2.thucThe[0].kieuKhop === undefined);
for (const q of ['dũa móng tay giả', 'sơn móng tay nhân tạo', 'khay đựng móng tay giả và tạp dề']) {
  const r = await timTriThuc(q);
  ca(`M87 NGUOC: "${q}" có thực thể móng tay (NAM_TRONG_CAU) nhưng KHÔNG có ketLuan`,
    r.thucThe.some((x) => x.ten === 'Móng tay nhân tạo' && x.kieuKhop === 'NAM_TRONG_CAU') && !r.ketLuan);
}
const bang = await timTriThuc('Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC');
ca('M87: câu mô tả dài về băng tự dính → có câu luật bieu:3919 (CUM_CON, cumKhop "tự dính"), không RAI_TU, ≤ 8 KB',
  bang.cau.some((c) => /^bieu:3919/.test(c.nut) && c.kieuKhop === 'CUM_CON' && c.cumKhop === 'tự dính')
  && !bang.cau.some((c) => c.kieuKhop === 'RAI_TU') && bang.kichThuoc <= TRAN && !bang.ketLuan);
ca('M87: hướng dẫn nói rõ CUM_CON chỉ là cụm con, không phải kết luận', /CUM_CON/.test(bang.huongDan));
const bang2 = await timTriThuc('băng tự dính bằng plastic');
ca('M87: "băng tự dính bằng plastic" → câu bieu:3919 qua cụm con dài nhất "tự dính bằng plastic"',
  bang2.cau[0] && bang2.cau[0].nut === 'bieu:3919' && bang2.cau[0].cumKhop === 'tự dính bằng plastic');
const lan = await timTriThuc('Con lăn PU 32x13x645x685mm, dài 2 m, dùng để cuốn màng');
ca('M87 NGUOC: cụm con luôn ≥ 2 âm tiết, không có cụm toàn số/kích thước, không có cụm quá chung ("dùng để")',
  lan.cau.length > 0 && lan.cau.every((c) => c.kieuKhop === 'CUM_CON' && c.cumKhop.trim().split(/\s+/).length >= 2
    && !/^[\d\sx.,m]+$/i.test(c.cumKhop) && !/^dùng để$/i.test(c.cumKhop)));
console.log(`test-tri-thuc-cua-vao: ${dat}/${dat + truot} ca dat`); process.exit(truot ? 1 : 0);
