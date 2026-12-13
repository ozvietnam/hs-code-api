import './test-isolate-data.mjs';
// scripts/test-soi-truc.mjs — Cổng của bước soi trục (#2989, lib/tri-thuc/soi-truc.js).
//   1. Ràng buộc chỉ đọc từ chữ tên nhóm; ví dụ trong ngoặc, "đã hoặc chưa", vế không nói gì thì KHÔNG ràng.
//   2. Dữ kiện chỉ lấy khi mô tả ghi rõ; hai trạng thái cùng trục là mơ hồ.
//   3. Bác đúng nhóm trái trục, có ca ngược cho từng điều kiện không bác. Trục loại thép chỉ hỏi, không bác.
//   4. Trục còn thiếu thành câu hỏi. Nối vào bảng các trường hợp. Chịu tải 40.000 từ lặp.
// Chỉ đọc, 0 lượt LLM, không mạng.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../lib/tri-thuc/soi-truc');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');

let dat = 0;
let hong = 0;
function kiem(ten, dk, chiTiet = '') {
  if (dk) { dat += 1; console.log(`PASS ${ten}`); } else { hong += 1; console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`); }
  return Boolean(dk);
}
const ten = (m) => String(chu(`bieu:${m}`));
const rb = (m) => S.rangBuocCuaNhom(ten(m));
const tt = (m, truc) => [...((rb(m).trangThai[truc] || {}).chapNhan || [])].join(',');
const uv = (...ma) => ma.map((m) => ({ ma4: m, ten: ten(m) }));
const bac = (ma, moTa) => S.soiTruc(uv(...ma), moTa).biBac.map((x) => `${x.ma4}:${x.truc}`).join(',');

// ── 1. Ràng buộc đọc từ chữ biểu thuế thật ───────────────────────────────────────────────────────────────────────
kiem('72.08 ràng cán nóng, chưa phủ mạ, cán phẳng, rộng từ 600 mm; 72.09 ràng cán nguội',
  tt('7208', 'CACH_CAN') === 'CAN_NONG' && tt('7208', 'PHU_MA') === 'CHUA_PHU_MA' && tt('7208', 'DANG_THEP') === 'CAN_PHANG'
  && rb('7208').thongSo.CHIEU_RONG.khoang[0].min === 600 && tt('7209', 'CACH_CAN') === 'CAN_NGUOI', JSON.stringify(rb('7208'), (k, v) => (v instanceof Set ? [...v] : v)));
kiem('72.10 ràng đã phủ mạ; 72.11 và 72.12 ràng rộng dưới 600 mm', tt('7210', 'PHU_MA') === 'DA_PHU_MA' && rb('7211').thongSo.CHIEU_RONG.khoang[0].max === 600 && rb('7212').thongSo.CHIEU_RONG.khoang[0].max === 600);
kiem('72.28 có ba vế: nhận cả thanh que lẫn dạng góc khuôn hình; loại thép nhận cả hợp kim và không hợp kim',
  tt('7228', 'DANG_THEP').split(',').sort().join() === 'GOC_KHUON_HINH,THANH_QUE' && tt('7228', 'LOAI_THEP').split(',').sort().join() === 'HOP_KIM,KHONG_HOP_KIM');
kiem('52.08 ràng dệt thoi và trọng lượng không quá 200 g/m2; 52.09 ràng trên 200 g/m2',
  tt('5208', 'KIEU_DET') === 'DET_THOI' && rb('5208').thongSo.DINH_LUONG.khoang[0].max === 200 && rb('5208').thongSo.DINH_LUONG.khoang[0].maxDong === true
  && rb('5209').thongSo.DINH_LUONG.khoang[0].min === 200 && rb('5209').thongSo.DINH_LUONG.khoang[0].minDong === false);
kiem('ví dụ trong ngoặc không phải ràng buộc: 70.19 "(ví dụ, sợi xe (yarn), sợi thô, vải dệt thoi)" không ràng kiểu dệt', tt('7019', 'KIEU_DET') === '', tt('7019', 'KIEU_DET'));
kiem('"đã hoặc chưa tráng" (kính 70.05) và danh sách cách gia công của giấy 48.11 không ràng trục phủ mạ', tt('7005', 'PHU_MA') === '' && tt('4811', 'PHU_MA') === '');
kiem('tên nhóm không nói gì về trục thì không ràng: ống thép 73.04, 73.06', Object.keys(rb('7304').trangThai).length === 0 && Object.keys(rb('7306').trangThai).length === 0);
kiem('"không dệt kim hoặc móc" không bị đọc thành dệt kim',
  !('KIEU_DET' in S.rangBuocCuaNhom('Áo khoác ngoài, không dệt kim hoặc móc').trangThai) && [...S.rangBuocCuaNhom('Vải dệt kim hoặc móc khác').trangThai.KIEU_DET.chapNhan].join() === 'DET_KIM');

// ── 2. Dữ kiện của hàng ────────────────────────────────────────────────────────────────────────────────────────
const dk = (s) => S.duKienCuaHang(s);
kiem('đọc trạng thái ghi rõ: cán nguội, đã mạ, cán phẳng, dệt kim, đông lạnh',
  dk('Thép cuộn cán nguội, mạ kẽm, cán phẳng').trangThai.CACH_CAN === 'CAN_NGUOI' && dk('Thép cuộn cán nguội, mạ kẽm, cán phẳng').trangThai.PHU_MA === 'DA_PHU_MA'
  && dk('Thép cuộn cán nguội, mạ kẽm, cán phẳng').trangThai.DANG_THEP === 'CAN_PHANG' && dk('Vải dệt kim đan dọc').trangThai.KIEU_DET === 'DET_KIM' && dk('Thịt trâu đông lạnh').trangThai.BAO_QUAN === 'DONG_LANH');
kiem('hai trạng thái của cùng một trục là mơ hồ: không lấy', !('CACH_CAN' in dk('thép cán nguội từ phôi cán nóng').trangThai) && !('LOAI_THEP' in dk('thép cacbon không hợp kim, material alloy steel S45C').trangThai));
kiem('"vải không dệt" là không dệt, "non-woven" không bị đọc thành woven', dk('Vải không dệt từ sợi filament').trangThai.KIEU_DET === 'KHONG_DET' && dk('non-woven fabric 10gsm').trangThai.KIEU_DET === 'KHONG_DET');
kiem('"mạ hợp kim nhôm kẽm" là lớp mạ, không phải thép hợp kim', dk('thép không hợp kim mạ hợp kim nhôm kẽm').trangThai.LOAI_THEP === 'KHONG_HOP_KIM');
kiem('đọc số ghi rõ: chiều rộng 1200 mm, khổ rộng 150 cm đổi ra mm, định lượng 128 g/m2, "dưới 600mm" là khoảng',
  dk('chiều rộng 1200 mm').thongSo.CHIEU_RONG.min === 1200 && dk('khổ rộng 150cm').thongSo.CHIEU_RONG.min === 1500 && dk('trọng lượng 128g/m2').thongSo.DINH_LUONG.max === 128
  && dk('có chiều rộng dưới 600mm').thongSo.CHIEU_RONG.max === 600 && dk('có chiều rộng dưới 600mm').thongSo.CHIEU_RONG.min === -Infinity);
kiem('số không rõ nghìn hay thập phân ("1.219 mm") và hai số cho cùng một trục thì không lấy', !('CHIEU_RONG' in dk('chiều rộng 1.219 mm').thongSo) && !('CHIEU_RONG' in dk('chiều rộng 500 mm và chiều rộng 1200 mm').thongSo));
kiem('mô tả không nói gì thì không có dữ kiện', Object.keys(dk('Bẫy chuột bằng nhựa').trangThai).length === 0 && Object.keys(dk('Bẫy chuột bằng nhựa').thongSo).length === 0);

// ── 3. Bác và không bác ────────────────────────────────────────────────────────────────────────────────────────
kiem('thép cán nguội: bác 72.08 (cán nóng), giữ 72.09', bac(['7208', '7209'], 'Thép không hợp kim cán phẳng, cán nguội, chưa phủ mạ, chiều rộng 1200 mm') === '7208:CACH_CAN');
kiem('thép đã mạ rộng 1200 mm: bác 72.08, 72.09 (chưa phủ mạ), bác 72.12 (rộng dưới 600), giữ 72.10',
  bac(['7208', '7209', '7210', '7212'], 'Thép cuộn không hợp kim, cán phẳng, mạ kẽm, chiều rộng 1200 mm') === '7208:PHU_MA,7209:PHU_MA,7212:CHIEU_RONG');
kiem('chiều rộng đúng 600 mm thuộc "từ 600 mm trở lên": giữ 72.10, bác 72.12; 599 mm thì ngược lại',
  bac(['7210', '7212'], 'thép mạ kẽm chiều rộng 600 mm') === '7212:CHIEU_RONG' && bac(['7210', '7212'], 'thép mạ kẽm chiều rộng 599 mm') === '7210:CHIEU_RONG');
kiem('trục dạng thép CHỈ HỎI: khai "cán phẳng" không làm mất nhóm thanh và que 72.28, dây 72.17, bán thành phẩm 72.07 (ca thật 857/TB-TCHQ)',
  bac(['7217', '7213', '7207', '7228', '7306', '7225'], 'Thép hợp kim cán phẳng (hàm lượng C ≈ 0,12%, Cr ≈ 0,23%, Ni ≈ 3,14% tính theo trọng lượng)') === '');
kiem('mọi trục đánh dấu chiHoi không bao giờ xuất hiện trong danh sách bác',
  S.TRUC_TRANG_THAI.filter((t) => t.chiHoi).map((t) => t.ten).sort().join() === 'DANG_THEP,LOAI_THEP'
  && !S.soiTruc(uv('7204', '7207', '7213', '7216', '7217', '7219', '7225', '7228', '7229'), 'Thép không gỉ cán phẳng dạng cuộn, dây thép hợp kim, phế liệu').biBac.some((x) => ['DANG_THEP', 'LOAI_THEP'].includes(x.truc)));
kiem('vải dệt kim: bác 52.08 (dệt thoi), giữ 60.05; vải 250 g/m2 dệt thoi: bác 52.08 (không quá 200), giữ 52.09',
  bac(['5208', '6005'], 'Vải dệt kim đan dọc từ bông') === '5208:KIEU_DET' && bac(['5208', '5209'], 'Vải dệt thoi từ bông, trọng lượng 250 g/m2') === '5208:DINH_LUONG');
kiem('thịt đông lạnh: bác 02.01 (tươi hoặc ướp lạnh), giữ 02.02', bac(['0201', '0202'], 'Thịt trâu không xương đông lạnh') === '0201:BAO_QUAN');
kiem('KHÔNG bác khi mô tả không ghi trục đó', bac(['7208', '7209', '7210', '7212', '5208', '6005'], 'Thép cuộn không hợp kim') === '');
kiem('KHÔNG bác khi mô tả mơ hồ (nêu cả cán nóng lẫn cán nguội)', bac(['7208', '7209'], 'thép cán nguội sản xuất từ thép cán nóng') === '');
kiem('trục loại thép CHỈ HỎI: khai "thép hợp kim" không làm mất nhóm thép không hợp kim 72.16 (ca thật 5642/TB-TCHQ)',
  bac(['7216', '7228'], 'Thép hình chữ H bằng thép hợp kim chưa được gia công quá mức cán nóng SS400') === '');
kiem('mỗi nhóm bị bác kèm lý do và câu trích tên nhóm',
  S.soiTruc(uv('7208', '7209'), 'thép cán nguội').biBac.every((x) => x.lyDo.includes('cán nóng') && x.trich === ten('7208').slice(0, 240)));

// ── 4. Trục còn thiếu thành câu hỏi ───────────────────────────────────────────────────────────────────────────
const ch = S.soiTruc(uv('7208', '7209', '7210', '7212'), 'Thép cuộn không hợp kim cán phẳng').cauHoi;
kiem('các nhóm còn sống ràng khác nhau mà mô tả chưa nói: sinh câu hỏi đúng trục (cách cán, phủ mạ, chiều rộng)',
  ['CACH_CAN', 'PHU_MA', 'CHIEU_RONG'].every((t) => ch.some((c) => c.truc === t && c.cauHoi.endsWith('?') && c.nhom.length >= 2)), JSON.stringify(ch).slice(0, 300));
kiem('mô tả đã nói trục nào thì không hỏi lại trục đó', !S.soiTruc(uv('7208', '7209', '7210'), 'Thép cán nguội chưa phủ mạ').cauHoi.some((c) => c.truc === 'CACH_CAN' || c.truc === 'PHU_MA'));
kiem('các nhóm ràng giống nhau thì không hỏi', S.soiTruc(uv('7208', '7213'), 'thép').cauHoi.every((c) => c.truc !== 'CACH_CAN'));

// ── 5. Nối vào bảng các trường hợp ────────────────────────────────────────────────────────────────────────────
const r1 = await lapCacTruongHop('Thép cuộn không hợp kim, cán phẳng, mạ hợp kim nhôm kẽm, được phủ sơn, chiều rộng 1200 mm');
kiem('bảng các trường hợp: 72.10 đứng đầu, 72.08 / 72.09 / 72.12 nằm ở phần bị bác kèm trục, gói dưới 8 KB',
  r1.truongHop[0].ma4 === '7210' && ['7208', '7209', '7212'].every((m) => r1.biBac.some((x) => x.ma4 === m && x.truc && x.lyDo.startsWith('Trái trục'))) && !r1.truongHop.some((x) => ['7208', '7209', '7212'].includes(x.ma4)) && r1.kichThuoc <= 8192,
  `${r1.truongHop.slice(0, 4).map((x) => x.ma4)} | ${r1.biBac.map((x) => x.ma4)}`);
const r2 = await lapCacTruongHop('Thép không hợp kim cán phẳng dạng cuộn');
kiem('thiếu dữ kiện thì bảng trả câu hỏi trục kèm nhóm liên quan', Array.isArray(r2.cauHoiTruc) && r2.cauHoiTruc.length >= 1 && r2.cauHoiTruc.every((c) => c.cauHoi && c.nhom.length >= 2) && r2.thongKe.soCauHoiTruc === r2.cauHoiTruc.length);
const r3 = await lapCacTruongHop('Bẫy chuột / Nhựa / Bẫy chuột');
kiem('hàng không dính trục nào: không nhóm nào bị bác vì trục, không có câu hỏi trục', !r3.biBac.some((x) => x.truc) && r3.cauHoiTruc.length === 0 && !('duKienTruc' in r3));

// ── 5b. Bộ kích thước làm chiều rộng mơ hồ (thông báo 2151/TB-TCHQ: khai rộng 1000 mm, giám định 0,33x68 mm, nhóm đúng 72.12) ──
const moTa2151 = 'Thép không hợp kim mạ kẽm dạng cuộn. Chiều rộng: 1000 mm, dày: 0.33mm — Thép không hợp kim, cán phẳng, dạng đai và dải, được mạ hoặc tráng hợp kim nhôm - kẽm. Kích cỡ (dày x rộng) ≈(0,33x68)mm';
kiem('mô tả có bộ kích thước "0,33x68 mm": không lấy chiều rộng làm dữ kiện, 72.12 không bị bác', !('CHIEU_RONG' in dk(moTa2151).thongSo) && !bac(['7210', '7212'], moTa2151).includes('CHIEU_RONG'), JSON.stringify(dk(moTa2151)) + ' | ' + bac(['7210', '7212'], moTa2151));
kiem('bộ kích thước viết kiểu khác cũng mơ hồ: "1500 mm x 30 m", "1200×2400 mm", "2 * 3 cm"', ['khổ rộng 150cm, kích thước 1500 mm x 30 m', 'chiều rộng 1200 mm, tấm 1200×2400 mm', 'chiều rộng 20 mm, cỡ 2 * 3 cm'].every((t) => !('CHIEU_RONG' in dk(t).thongSo)));
kiem('không có bộ kích thước thì chiều rộng vẫn là dữ kiện như cũ; chữ x không kẹp giữa hai số không tính', dk('thép mạ kẽm chiều rộng 1200 mm').thongSo.CHIEU_RONG.min === 1200 && dk('chiều rộng 600 mm, model 5x').thongSo.CHIEU_RONG.min === 600 && dk('xốp EVA chiều rộng 700 mm').thongSo.CHIEU_RONG.min === 700);

// ── 6. Chịu tải (quy tắc 6b) ───────────────────────────────────────────────────────────────────────────────────
for (const [nhan, tu] of [['chữ thường', 'thép '], ['gần giống số đo', 'chiều rộng 12 '], ['ngoặc lồng', '(a (b '], ['gần giống trạng thái', 'chưa được '], ['gần giống bộ kích thước', '12 x '], ['số và đơn vị dồn', '1 mm 2 cm ']]) {
  const dai = tu.repeat(40000);
  const t0 = Date.now();
  S.duKienCuaHang(dai);
  S.rangBuocCuaNhom(dai.slice(0, 200000));
  S.soiTruc(uv('7208', '5208'), dai);
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp (${nhan}) xử lý dưới 2 giây`, ms < 2000, `${ms} ms`);
}

console.log(`test-soi-truc: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
