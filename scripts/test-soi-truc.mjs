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
const { danhSachNutBieu } = require('../lib/tri-thuc/bac-bieu');
const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
const hsTree = require('../lib/hs-tree');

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

// ── 5c. Khôi phục TY_TRONG_BONG và mở rộng CHIEU_DAY, TY_TRONG_XO_STAPLE_TONG_HOP (#2989) ───────────────────────
const PCT = '\u0025';
kiem('TY_TRONG_BONG đọc đúng cả 6 nhóm biểu thuế thật (52.05/52.06, 52.08–52.11)',
  ['5205', '5208', '5209'].every((m) => rb(m).thongSo.TY_TRONG_BONG && rb(m).thongSo.TY_TRONG_BONG.khoang[0].min === 85 && rb(m).thongSo.TY_TRONG_BONG.khoang[0].minDong === true)
  && ['5206', '5210', '5211'].every((m) => rb(m).thongSo.TY_TRONG_BONG && rb(m).thongSo.TY_TRONG_BONG.khoang[0].max === 85 && rb(m).thongSo.TY_TRONG_BONG.khoang[0].maxDong === false));
kiem('TY_TRONG_BONG đọc mô tả ghi rõ, không nhầm chữ "từ N phần trăm bông" thành khoảng lớn hơn hay bằng',
  dk(`Sợi đơn 100${PCT} Cotton`).thongSo.TY_TRONG_BONG.min === 100
  && dk(`hàm lượng xơ bông chiếm 72,5${PCT}`).thongSo.TY_TRONG_BONG.max === 72.5
  && dk(`hàm lượng sợi bông lớn hơn 85${PCT}`).thongSo.TY_TRONG_BONG.min === 85 && dk(`hàm lượng sợi bông lớn hơn 85${PCT}`).thongSo.TY_TRONG_BONG.minDong === false
  && dk(`thành phần từ 49,6${PCT} bông`).thongSo.TY_TRONG_BONG.min === 49.6 && dk(`thành phần từ 49,6${PCT} bông`).thongSo.TY_TRONG_BONG.max === 49.6
  && !('TY_TRONG_BONG' in dk(`tỷ trọng bông 50${PCT} — hàm lượng xơ bông chiếm 72,5${PCT}`).thongSo));
kiem('TY_TRONG_BONG bác đúng ranh 85 phần trăm trên 52.05/52.06 và 52.08–52.11, thiếu dữ kiện thì sinh câu hỏi',
  bac(['5205', '5206'], `Sợi đơn 85${PCT} bông chưa đóng gói bán lẻ`) === '5206:TY_TRONG_BONG'
  && bac(['5205', '5206'], `Sợi xe hàm lượng xơ bông chiếm 72,5${PCT}`) === '5205:TY_TRONG_BONG'
  && bac(['5208', '5210'], `Vải dệt thoi từ bông, 100${PCT} cotton`) === '5210:TY_TRONG_BONG'
  && bac(['5208', '5209', '5210', '5211'], `Vải dệt thoi, thành phần xơ bông 54${PCT}`) === '5208:TY_TRONG_BONG,5209:TY_TRONG_BONG'
  && S.soiTruc(uv('5205', '5206'), 'Sợi bông chưa đóng gói để bán lẻ').cauHoi.some((c) => c.truc === 'TY_TRONG_BONG'));

kiem('TY_TRONG_XO_STAPLE_TONG_HOP đọc đúng 55.12 (>= 85) và 55.13/55.14 (< 85), không gán cho 55.15/55.16',
  rb('5512').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.khoang[0].min === 85 && rb('5512').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.khoang[0].minDong === true
  && rb('5513').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.khoang[0].max === 85 && rb('5513').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.khoang[0].maxDong === false
  && rb('5514').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.khoang[0].max === 85
  && !rb('5515').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP && !rb('5516').thongSo.TY_TRONG_XO_STAPLE_TONG_HOP);
kiem('TY_TRONG_XO_STAPLE_TONG_HOP phân biệt staple tổng hợp với sợi filament Ch.54 và xơ staple tái tạo',
  dk(`Vải dệt thoi 85${PCT} xơ staple tổng hợp`).thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.min === 85
  && dk(`Vải dệt thoi xơ staple tổng hợp 80${PCT}`).thongSo.TY_TRONG_XO_STAPLE_TONG_HOP.max === 80
  && !('TY_TRONG_XO_STAPLE_TONG_HOP' in dk(`Vải dệt thoi 100${PCT} sợi filament polyester`).thongSo)
  && !('TY_TRONG_XO_STAPLE_TONG_HOP' in dk(`Vải dệt thoi 90${PCT} xơ staple tái tạo visco`).thongSo)
  && bac(['5512', '5513', '5514'], `Vải dệt thoi 100${PCT} xơ staple modacrylic`) === '5513:TY_TRONG_XO_STAPLE_TONG_HOP,5514:TY_TRONG_XO_STAPLE_TONG_HOP'
  && bac(['5512', '5513', '5514'], `Vải dệt thoi 84,6${PCT} staple polyester, 6,6${PCT} bông`) === '5512:TY_TRONG_XO_STAPLE_TONG_HOP'
  && bac(['5512', '5513', '5514'], `Vải dệt thoi 100${PCT} sợi filament polyester`) === ''
  && S.soiTruc(uv('5512', '5513', '5514'), 'Vải dệt thoi từ xơ staple tổng hợp').cauHoi.some((c) => c.truc === 'TY_TRONG_XO_STAPLE_TONG_HOP'));

kiem('CHIEU_DAY đọc đúng 44.07/44.08 (6 mm), 74.09/74.10 (0,15 mm), 76.06/76.07 (0,2 mm)',
  rb('4407').thongSo.CHIEU_DAY.khoang[0].min === 6 && rb('4407').thongSo.CHIEU_DAY.khoang[0].minDong === false
  && rb('4408').thongSo.CHIEU_DAY.khoang[0].max === 6 && rb('4408').thongSo.CHIEU_DAY.khoang[0].maxDong === true
  && rb('7409').thongSo.CHIEU_DAY.khoang[0].min === 0.15 && rb('7410').thongSo.CHIEU_DAY.khoang[0].max === 0.15
  && rb('7606').thongSo.CHIEU_DAY.khoang[0].min === 0.2 && rb('7607').thongSo.CHIEU_DAY.khoang[0].max === 0.2);
kiem('CHIEU_DAY bác đúng biên trên gỗ 44.07/44.08, đồng 74.09/74.10, nhôm 76.06/76.07 và đổi cm ra mm',
  bac(['4407', '4408'], 'Gỗ xẻ dọc có độ dày 6 mm') === '4407:CHIEU_DAY'
  && bac(['4407', '4408'], 'Gỗ xẻ dọc có độ dày 7 mm') === '4408:CHIEU_DAY'
  && bac(['4407', '4408'], 'Gỗ xẻ dọc có độ dày 1 cm') === '4408:CHIEU_DAY'
  && bac(['7409', '7410'], 'Đồng lá dạng cuộn chiều dày 0,15 mm') === '7409:CHIEU_DAY'
  && bac(['7409', '7410'], 'Đồng lá dạng cuộn chiều dày 0,2 mm') === '7410:CHIEU_DAY'
  && bac(['7606', '7607'], 'Nhôm lá dạng cuộn chiều dày 0,2 mm') === '7606:CHIEU_DAY'
  && bac(['7606', '7607'], 'Lá nhôm hợp kim chiều dày 0,24 mm') === '7607:CHIEU_DAY'
  && S.soiTruc(uv('7606', '7607'), 'Nhôm lá dạng cuộn').cauHoi.some((c) => c.truc === 'CHIEU_DAY'));
kiem('CHIEU_DAY mơ hồ khi mô tả có bộ kích thước "0,15x100 mm": không bác 74.10',
  !('CHIEU_DAY' in dk('Đồng lá mỏng chiều dày 0,2 mm, kích thước 0,15x100 mm').thongSo)
  && bac(['7409', '7410'], 'Đồng lá mỏng chiều dày 0,2 mm, kích thước 0,15x100 mm') === '');
kiem('cờ chiHoi trên TRUC_THONG_SO chỉ sinh câu hỏi, không đưa vào biBac', (() => {
  const truc = S.TRUC_THONG_SO.find((t) => t.ten === 'CHIEU_DAY');
  truc.chiHoi = true;
  try {
    const r = S.soiTruc(uv('4407', '4408'), 'Gỗ xẻ dọc có độ dày 10 mm');
    const rHoi = S.soiTruc(uv('4407', '4408'), 'Gỗ xẻ dọc');
    return r.biBac.length === 0 && rHoi.cauHoi.some((c) => c.truc === 'CHIEU_DAY');
  } finally {
    delete truc.chiHoi;
  }
})());

// ── 5d. Lọc câu hỏi trục lạc đề trong lapCacTruongHop (#2989) và sạch ký tự phần trăm ASCII ────────────────────
const fs = require('node:fs');
const path = require('node:path');
kiem('lib/tri-thuc/soi-truc.js sạch 0 ký tự phần trăm ASCII',
  !fs.readFileSync(path.resolve(process.cwd(), 'lib/tri-thuc/soi-truc.js'), 'utf8').includes(PCT));

// ── 5e. Mở rộng DONG_GOI_BAN_LE, CHIEU_RONG (Chương 60 & toán tử hơn), DUNG_TICH_CHUA (#2989) ──────────────────
const dsMa4 = danhSachNutBieu().map((n) => /^bieu:(\d{4})$/.exec(String(n))).filter(Boolean).map((m) => m[1]).sort();
const nhomPhuDongGoi = dsMa4.filter((m) => 'DONG_GOI_BAN_LE' in rb(m).trangThai);
const nhomPhuChieuRong = dsMa4.filter((m) => 'CHIEU_RONG' in rb(m).thongSo);
const nhomPhuDungTich = dsMa4.filter((m) => 'DUNG_TICH_CHUA' in rb(m).thongSo);

const KY_VONG_CHUA_BAN_LE = ['5004', '5005', '5106', '5107', '5108', '5205', '5206', '5402', '5403', '5509', '5510'];
const KY_VONG_DA_BAN_LE = ['5109', '5207', '5406', '5511'];
const KY_VONG_DONG_GOI = [...KY_VONG_CHUA_BAN_LE, ...KY_VONG_DA_BAN_LE].sort();
kiem('DONG_GOI_BAN_LE phủ đúng 15 nhóm sợi thật (11 chưa đóng gói, 4 đã đóng gói)',
  nhomPhuDongGoi.join(',') === KY_VONG_DONG_GOI.join(',')
  && KY_VONG_CHUA_BAN_LE.every((m) => tt(m, 'DONG_GOI_BAN_LE') === 'CHUA_DONG_GOI_BAN_LE')
  && KY_VONG_DA_BAN_LE.every((m) => tt(m, 'DONG_GOI_BAN_LE') === 'DA_DONG_GOI_BAN_LE'),
  nhomPhuDongGoi.join(','));
kiem('DONG_GOI_BAN_LE loại trừ sạch 50.06, 51.10, 52.04, 54.01, 55.08 và Chương 30–38 (30.04, 35.06, 38.08)',
  ['5006', '5110', '5204', '5401', '5508', '3004', '3506', '3808'].every((m) => tt(m, 'DONG_GOI_BAN_LE') === ''));
kiem('DONG_GOI_BAN_LE đọc đúng mô tả rõ và bác đúng cặp sợi chưa/đã đóng gói bán lẻ, không bác nhóm ngoại lệ',
  dk('Sợi bông đơn chưa đóng gói để bán lẻ').trangThai.DONG_GOI_BAN_LE === 'CHUA_DONG_GOI_BAN_LE'
  && dk('Sợi filament không đóng gói bán lẻ').trangThai.DONG_GOI_BAN_LE === 'CHUA_DONG_GOI_BAN_LE'
  && dk('Sợi không được đóng gói để bán lẻ').trangThai.DONG_GOI_BAN_LE === 'CHUA_DONG_GOI_BAN_LE'
  && dk('Sợi đã hoặc chưa nhuộm, chưa đóng gói để bán lẻ').trangThai.DONG_GOI_BAN_LE === 'CHUA_DONG_GOI_BAN_LE'
  && dk('Sợi len đã được đóng gói để bán lẻ').trangThai.DONG_GOI_BAN_LE === 'DA_DONG_GOI_BAN_LE'
  && bac(['5204', '5205', '5206', '5207'], 'Sợi bông chưa đóng gói để bán lẻ') === '5207:DONG_GOI_BAN_LE'
  && bac(['5205', '5207'], 'Sợi đã hoặc chưa nhuộm, chưa đóng gói để bán lẻ') === '5207:DONG_GOI_BAN_LE'
  && bac(['5401', '5402', '5403', '5406'], 'Sợi filament đã đóng gói để bán lẻ') === '5402:DONG_GOI_BAN_LE,5403:DONG_GOI_BAN_LE'
  && bac(['5508', '5509', '5510', '5511'], 'Sợi staple acrylic đã đóng gói bán lẻ') === '5509:DONG_GOI_BAN_LE,5510:DONG_GOI_BAN_LE'
  && S.soiTruc(uv('5205', '5207'), 'Sợi bông').cauHoi.some((c) => c.truc === 'DONG_GOI_BAN_LE'));
kiem('DONG_GOI_BAN_LE: chặn sạch ca mơ hồ hai chiều, dấu gạch chéo và phủ định/loại trừ trước "đã đóng gói"',
  [
    'Sợi bông đã hoặc chưa đóng gói để bán lẻ',
    'Sợi bông chưa hoặc đã đóng gói để bán lẻ',
    'Sợi bông đã đóng gói để bán lẻ hoặc chưa đóng gói để bán lẻ',
    'Sợi bông đã đóng gói để bán lẻ hoặc chưa',
    'Sợi bông đã đóng gói bán lẻ hoặc chưa bán lẻ',
    'Sợi bông chưa đóng gói để bán lẻ hoặc đã đóng gói',
    'Sợi bông đã/chưa đóng gói để bán lẻ',
    'Sợi không phải dạng đã đóng gói để bán lẻ',
    'Sợi không phải đã đóng gói để bán lẻ',
    'Sợi loại không phải đã đóng gói bán lẻ',
    'Sợi trừ loại đã đóng gói để bán lẻ',
  ].every((m) => !('DONG_GOI_BAN_LE' in dk(m).trangThai) && bac(['5205', '5207'], m) === ''));

kiem('CHIEU_RONG phủ đúng 12 nhóm (9 nhóm thép + 60.02, 60.03, 60.04) và không chạm 54.04/54.05 ("chiều rộng bề mặt")',
  nhomPhuChieuRong.join(',') === '6002,6003,6004,7208,7209,7210,7211,7212,7219,7220,7225,7226'
  && rb('6002').thongSo.CHIEU_RONG.khoang[0].max === 300 && rb('6002').thongSo.CHIEU_RONG.khoang[0].maxDong === true
  && rb('6003').thongSo.CHIEU_RONG.khoang[0].max === 300 && rb('6003').thongSo.CHIEU_RONG.khoang[0].maxDong === true
  && rb('6004').thongSo.CHIEU_RONG.khoang[0].min === 300 && rb('6004').thongSo.CHIEU_RONG.khoang[0].minDong === false
  && !rb('5404').thongSo.CHIEU_RONG && !rb('5405').thongSo.CHIEU_RONG,
  nhomPhuChieuRong.join(','));
kiem('CHIEU_RONG Chương 60 bác đúng biên 30 cm vs 30,5 cm, hỗ trợ toán tử "hơn" và không đảo chiều "không hơn"',
  bac(['6002', '6003', '6004'], 'Vải dệt kim có khổ rộng 30 cm') === '6004:CHIEU_RONG'
  && bac(['6002', '6003', '6004'], 'Vải dệt kim có khổ rộng 30,5 cm') === '6002:CHIEU_RONG,6003:CHIEU_RONG'
  && bac(['6002', '6004'], 'Vải dệt kim có khổ rộng hơn 30 cm') === '6002:CHIEU_RONG'
  && !('CHIEU_RONG' in dk('Vải dệt kim có khổ rộng không hơn 30 cm').thongSo)
  && bac(['6002', '6003', '6004'], 'Vải dệt kim có khổ rộng không hơn 30 cm') === ''
  && bac(['4407', '4408'], 'Gỗ xẻ dọc có độ dày hơn 6 mm') === '4408:CHIEU_DAY'
  && bac(['5208', '5209'], 'Vải dệt thoi có trọng lượng hơn 200 g/m2') === '5208:DINH_LUONG'
  && S.soiTruc(uv('6002', '6004'), 'Vải dệt kim có sợi đàn hồi').cauHoi.some((c) => c.truc === 'CHIEU_RONG'));

kiem('DUNG_TICH_CHUA phủ đúng 4 nhóm 73.09, 73.10, 76.11, 76.12 và không gán cho 73.11/76.13',
  nhomPhuDungTich.join(',') === '7309,7310,7611,7612'
  && rb('7309').thongSo.DUNG_TICH_CHUA.khoang[0].min === 300 && rb('7309').thongSo.DUNG_TICH_CHUA.khoang[0].minDong === false
  && rb('7611').thongSo.DUNG_TICH_CHUA.khoang[0].min === 300 && rb('7611').thongSo.DUNG_TICH_CHUA.khoang[0].minDong === false
  && rb('7310').thongSo.DUNG_TICH_CHUA.khoang[0].max === 300 && rb('7310').thongSo.DUNG_TICH_CHUA.khoang[0].maxDong === true
  && rb('7612').thongSo.DUNG_TICH_CHUA.khoang[0].max === 300 && rb('7612').thongSo.DUNG_TICH_CHUA.khoang[0].maxDong === true
  && !rb('7311').thongSo.DUNG_TICH_CHUA && !rb('7613').thongSo.DUNG_TICH_CHUA,
  nhomPhuDungTich.join(','));
kiem('DUNG_TICH_CHUA bác đúng biên 300/301 lít, 0,3 m3 vs 0,31 m3, 0,5 m3, kích thước phụ và giữ 73.11/76.13',
  bac(['7309', '7310', '7611', '7612'], 'Bồn thép dung tích 300 lít') === '7309:DUNG_TICH_CHUA,7611:DUNG_TICH_CHUA'
  && bac(['7309', '7310', '7611', '7612'], 'Bồn thép dung tích 301 lít') === '7310:DUNG_TICH_CHUA,7612:DUNG_TICH_CHUA'
  && bac(['7309', '7310', '7611', '7612'], 'Bồn thép dung tích 0,3 m3') === '7309:DUNG_TICH_CHUA,7611:DUNG_TICH_CHUA'
  && bac(['7309', '7310', '7611', '7612'], 'Bồn thép dung tích 0,31 m3') === '7310:DUNG_TICH_CHUA,7612:DUNG_TICH_CHUA'
  && bac(['7309', '7310', '7611', '7612'], 'Bồn chứa sức chứa 0,5 m3') === '7310:DUNG_TICH_CHUA,7612:DUNG_TICH_CHUA'
  && bac(['7309', '7310', '7611', '7612'], 'Bồn chứa thể tích chứa 0,5 m³') === '7310:DUNG_TICH_CHUA,7612:DUNG_TICH_CHUA'
  && bac(['7309', '7310'], 'Bồn thép dung tích 300 lít (1000x500 mm)') === '7309:DUNG_TICH_CHUA'
  && bac(['7309', '7310', '7311', '7613'], 'Bồn chứa khí nén bằng thép, dung tích 14000 lít') === '7310:DUNG_TICH_CHUA'
  && dk('Bình tích áp bằng thép, dung tích 150l').thongSo.DUNG_TICH_CHUA.min === 150
  && S.soiTruc(uv('7309', '7310'), 'Bồn chứa bằng thép').cauHoi.some((c) => c.truc === 'DUNG_TICH_CHUA'));
kiem('DUNG_TICH_CHUA: chặn model trần, lưu lượng l/phút & m3/h, dải 200–500 lít, hai số dung tích và dấu chấm hàng nghìn 1.000 lít',
  [
    'Thùng thép 100L',
    'Bồn thép dung tích 1.000 lít',
    'Máy bơm sức chứa 500 l/phút',
    'Thiết bị dung tích 500 l/h',
    'Hệ thống sức chứa 5 m3/h',
    'Bồn thép dung tích 200 lít - 500 lít',
    'Bồn thép dung tích 200 lít đến 500 lít',
    'Bồn thép dung tích 200l - 500l',
    'Bồn thép dung tích 200l/500l',
    'Bồn thép dung tích 200 lít và dung tích 500 lít',
  ].every((m) => !('DUNG_TICH_CHUA' in dk(m).thongSo) && bac(['7309', '7310'], m) === ''));

// ── 5f. Trục CHAI_XO, mở khóa 76.07 trên CHIEU_DAY, trục KICH_THUOC_MAT_CAT (#2989) ───────────────────────────
const dsMa4Khong98 = dsMa4.filter((m) => !m.startsWith('98'));
const tenHsTree = (m) => String((hsTree.nodeOf(m) || {}).tenVi || '');
const rbHsTree = (m) => S.rangBuocCuaNhom(tenHsTree(m));
const ttHsTree = (m, truc) => [...((rbHsTree(m).trangThai[truc] || {}).chapNhan || [])].join(',');

const KY_VONG_CHUA_CHAI = ['5101', '5102', '5201', '5503', '5504'];
const KY_VONG_DA_CHAI = ['5105', '5203', '5506', '5507'];
const KY_VONG_CHAI_XO = [...KY_VONG_CHUA_CHAI, ...KY_VONG_DA_CHAI].sort();
const nhomPhuChaiBieu = dsMa4.filter((m) => 'CHAI_XO' in rb(m).trangThai);
const nhomPhuChaiHsTree = dsMa4Khong98.filter((m) => 'CHAI_XO' in rbHsTree(m).trangThai);
kiem('CHAI_XO phủ chính xác 9 nhóm xơ Chương 51, 52, 55 trên cả bieu lẫn hsTree (1.228 nhóm 4 số), không dính sợi/vải',
  nhomPhuChaiBieu.join(',') === KY_VONG_CHAI_XO.join(',')
  && nhomPhuChaiHsTree.join(',') === KY_VONG_CHAI_XO.join(',')
  && KY_VONG_CHUA_CHAI.every((m) => tt(m, 'CHAI_XO') === 'CHUA_CHAI' && ttHsTree(m, 'CHAI_XO') === 'CHUA_CHAI')
  && KY_VONG_DA_CHAI.every((m) => tt(m, 'CHAI_XO') === 'DA_CHAI' && ttHsTree(m, 'CHAI_XO') === 'DA_CHAI')
  && ['5106', '5107', '5108', '5111', '5112', '0502', '4417', '6703', '8448', '9603'].every((m) => tt(m, 'CHAI_XO') === '' && ttHsTree(m, 'CHAI_XO') === ''),
  `bieu=${nhomPhuChaiBieu.join(',')} | hsTree=${nhomPhuChaiHsTree.join(',')}`);
kiem('CHAI_XO tôn trọng KHONG_RANG: "đã hoặc chưa chải thô", "chải thô hoặc chưa chải thô" và 11.07 không bị ràng',
  !('CHAI_XO' in S.rangBuocCuaNhom('Xơ bông, đã hoặc chưa chải thô hoặc chải kỹ').trangThai)
  && !('CHAI_XO' in S.rangBuocCuaNhom('Xơ bông, chải thô hoặc chưa chải thô').trangThai)
  && Object.keys(rb('1107').trangThai).length === 0);
kiem('CHAI_XO đọc đúng dữ kiện dương tính tiếng Việt/Anh (CHUA_CHAI chỉ suy từ phủ định chải thô / carded) và bác đúng 9 nhóm xơ',
  [
    'Xơ bông chưa chải thô',
    'Xơ bông không chải thô',
    'Xơ bông chưa qua chải thô',
    'Xơ bông chưa hề chải thô',
    'Xơ bông chưa từng chải thô',
    'Xơ bông chưa bị chải thô',
    'Xơ bông chưa qua công đoạn chải thô',
    'Lông cừu, chưa chải thô hoặc chải kỹ',
    'Xơ bông, chưa chải thô hoặc chưa chải kỹ',
    'Xơ bông, chưa chải thô, chải kỹ',
    'Cotton, not carded',
    'Cotton, not carded or combed',
    'Cotton, neither carded nor combed',
    'Cotton, not been carded or combed',
    'Cotton, not yet carded',
    'Cotton, not (carded or combed)',
    'Uncarded wool',
    'Un-carded cotton',
    'Non-carded cotton',
    'Non-carded or non-combed cotton',
  ].every((m) => dk(m).trangThai.CHAI_XO === 'CHUA_CHAI')
  && [
    'Xơ bông đã chải thô',
    'Xơ bông đã chải kỹ',
    'Xơ bông chải thô',
    'Xơ bông chải kỹ',
    'Xơ bông, chải thô hoặc chải kỹ',
    'Xơ bông đã qua chải kỹ',
    'Xơ bông đã qua công đoạn chải thô',
    'Xơ bông đã chải thô, chưa chải kỹ',
    'Cotton, carded',
    'Combed wool',
    'Carded or combed cotton',
  ].every((m) => dk(m).trangThai.CHAI_XO === 'DA_CHAI')
  && bac(['5101', '5102', '5105'], 'Lông cừu chưa chải thô') === '5105:CHAI_XO'
  && bac(['5101', '5102', '5105'], 'Lông cừu đã chải kỹ') === '5101:CHAI_XO,5102:CHAI_XO'
  && bac(['5201', '5203'], 'Cotton, not carded or combed') === '5203:CHAI_XO'
  && bac(['5201', '5203'], 'Cotton, carded') === '5201:CHAI_XO'
  && bac(['5503', '5504', '5506', '5507'], 'Xơ staple tổng hợp chưa qua chải thô') === '5506:CHAI_XO,5507:CHAI_XO'
  && bac(['5503', '5506'], 'Xơ staple tổng hợp đã chải thô') === '5503:CHAI_XO'
  && S.soiTruc(uv('5201', '5203'), 'Xơ bông').cauHoi.some((c) => c.truc === 'CHAI_XO'));
kiem('CHAI_XO chặn sạch chưa/không chải kỹ đứng riêng (uncombed sliver thuộc 52.03), phủ định hai chiều có không/chưa, gạch nối/ngoặc, máy móc và từ không liên quan',
  [
    'Cúi bông không chải kỹ (uncombed cotton sliver)',
    'Xơ bông chưa chải kỹ',
    'Xơ bông chưa chải kĩ',
    'Xơ bông không chải kỹ',
    'Xơ bông chưa qua chải kỹ',
    'Wool, not combed',
    'Uncombed cotton',
    'Un-combed cotton',
    'Non-combed cotton',
    'Semi-carded wool',
    'Semi-combed cotton',
    'Cotton, not yet combed',
    'Cotton, not (combed)',
    'Máy chải thô bông',
    'Lược chải kỹ dùng cho ngành dệt',
    'Kim chải thô sợi len',
    'Trục chải thô',
    'Răng chải kỹ',
    'Công đoạn chải thô',
    'Xơ bông không phải loại đã chải thô',
    'Xơ bông không phải đã chải kỹ',
    'Xơ bông trừ loại đã chải thô',
    'Xơ bông trừ loại chải kỹ',
    'Xơ bông đã hoặc chưa chải thô',
    'Xơ bông đã hoặc không chải thô',
    'Xơ bông đã/chưa chải kỹ',
    'Xơ bông chưa hoặc đã chải thô',
    'Xơ bông chải thô hoặc chưa chải',
    'Xơ bông đã chải thô hoặc chưa chải thô',
    'Xơ bông đã chải thô hoặc không chải thô',
    'Xơ bông chải thô hay không chải thô',
    'Xơ bông chải thô/không chải thô',
    'Xơ bông không chải thô hoặc đã chải thô',
    'Xơ bông không chải thô hay chải thô',
    'Xơ bông không chải thô/chải thô',
    'Xơ bông chưa chải thô hoặc đã chải',
    'Cotton carded or uncarded',
    'Wool combed or uncombed',
    'Cotton carded/uncarded',
    'Wool uncarded or carded',
    'Cotton not carded or carded',
    'Cotton whether or not carded',
    'Cotton other than combed',
    'Bàn chải đánh răng',
    'Vải cào chải tạo lông',
    'Honeycombed aluminum panel',
    'Discarded plastic scrap',
  ].every((m) => !('CHAI_XO' in dk(m).trangThai) && bac(['5101', '5105', '5201', '5203', '5506', '5507'], m) === ''));

const nhomPhuChieuDayBieu = dsMa4.filter((m) => 'CHIEU_DAY' in rb(m).thongSo);
const nhomPhuChieuDayHsTree = dsMa4Khong98.filter((m) => 'CHIEU_DAY' in rbHsTree(m).thongSo);
kiem('CHIEU_DAY mở khóa đúng 76.07 trên cả biểu thuế gốc hsTree thiếu dấu đóng ngoặc lẫn bieu (đúng 6 nhóm 44.07–44.08, 74.09–74.10, 76.06–76.07)',
  nhomPhuChieuDayBieu.join(',') === '4407,4408,7409,7410,7606,7607'
  && nhomPhuChieuDayHsTree.join(',') === '4407,4408,7409,7410,7606,7607'
  && rbHsTree('7607').thongSo.CHIEU_DAY.khoang[0].max === 0.2
  && rbHsTree('7607').thongSo.CHIEU_DAY.khoang[0].maxDong === true
  && S.soiTruc([{ ma4: '7606', ten: tenHsTree('7606') }, { ma4: '7607', ten: tenHsTree('7607') }], 'Nhôm lá mỏng có chiều dày 0,2 mm').biBac.map((x) => x.ma4).join(',') === '7606'
  && S.soiTruc([{ ma4: '7606', ten: tenHsTree('7606') }, { ma4: '7607', ten: tenHsTree('7607') }], 'Nhôm lá mỏng có chiều dày 0,21 mm').biBac.map((x) => x.ma4).join(',') === '7607',
  `bieu=${nhomPhuChieuDayBieu.join(',')} | hsTree=${nhomPhuChieuDayHsTree.join(',')}`);

const nhomPhuMatCatBieu = dsMa4.filter((m) => 'KICH_THUOC_MAT_CAT' in rb(m).thongSo);
const nhomPhuMatCatHsTree = dsMa4Khong98.filter((m) => 'KICH_THUOC_MAT_CAT' in rbHsTree(m).thongSo);
kiem('KICH_THUOC_MAT_CAT phủ đúng 39.16 (> 1 mm) trên cả 1.228 nhóm hsTree lẫn bieu; giữ nguyên tắc mọi vế đều ràng với 54.04/54.05',
  nhomPhuMatCatBieu.join(',') === '3916'
  && nhomPhuMatCatHsTree.join(',') === '3916'
  && rb('3916').thongSo.KICH_THUOC_MAT_CAT.khoang[0].min === 1
  && rb('3916').thongSo.KICH_THUOC_MAT_CAT.khoang[0].minDong === false
  && !rb('5404').thongSo.KICH_THUOC_MAT_CAT && !rb('5405').thongSo.KICH_THUOC_MAT_CAT
  && !rb('7305').thongSo.KICH_THUOC_MAT_CAT && !rb('9830').thongSo.KICH_THUOC_MAT_CAT,
  `bieu=${nhomPhuMatCatBieu.join(',')} | hsTree=${nhomPhuMatCatHsTree.join(',')}`);
kiem('KICH_THUOC_MAT_CAT đọc rõ biên 1 mm, đổi cm ra mm, hỗ trợ không quá / < và bác đúng 39.16',
  bac(['3916', '5404'], 'Sợi monofilament có kích thước mặt cắt ngang 0,8 mm') === '3916:KICH_THUOC_MAT_CAT'
  && bac(['3916', '5404'], 'Sợi monofilament có kích thước mặt cắt ngang 1 mm') === '3916:KICH_THUOC_MAT_CAT'
  && bac(['3916', '5404'], 'Sợi monofilament có kích thước mặt cắt ngang không quá 1mm') === '3916:KICH_THUOC_MAT_CAT'
  && bac(['3916', '5407'], 'Vải dệt từ sợi monofilament kích thước mặt cắt ngang < 1mm') === '3916:KICH_THUOC_MAT_CAT'
  && bac(['3916', '5404'], 'Sợi monofilament mặt cắt ngang 0,08 cm') === '3916:KICH_THUOC_MAT_CAT'
  && bac(['3916', '5404'], 'Plastic dạng sợi monofilament kích thước mặt cắt ngang 1,2 mm') === ''
  && bac(['3916', '5404'], 'Plastic dạng sợi monofilament mặt cắt ngang 0,2 cm') === ''
  && bac(['3916', '5404'], 'Plastic dạng sợi monofilament kích thước mặt cắt ngang trên 1 mm') === ''
  && S.soiTruc(uv('3916', '5404'), 'Sợi monofilament có kích thước mặt cắt ngang 0,8 mm').biBac[0].lyDo.includes('kích thước mặt cắt ngang'));
kiem('KICH_THUOC_MAT_CAT chặn đơn vị diện tích/thể tích (mm2/mm²/mm^2/mm3/cm2), diện tích/tiết diện mặt cắt, bộ a x b mm, dải 4 chữ số thập phân/to/—/m và dung sai ±',
  [
    'Sợi nhựa kích thước 0,8 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 mm2',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 mm²',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 mm^2',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 mm3',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 cm2',
    'Sợi monofilament diện tích mặt cắt ngang 0,8 mm²',
    'Sợi monofilament diện tích mặt cắt ngang 0,8 mm',
    'Sợi monofilament tiết diện mặt cắt ngang 0,75 mm2',
    'Sợi monofilament tiết diện mặt cắt ngang 0,75 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,5 - 2 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,5 mm - 2 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,5 mm - 1,255 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0.5 mm to 1.5 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,5 mm — 1,5 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,5 mm đến 1,5 m',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 mm (±0,3 mm)',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 +/- 0,3 mm',
    'Sợi monofilament kích thước mặt cắt ngang từ 0,5 mm đến 2 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,5 x 2 mm',
    'Sợi monofilament kích thước mặt cắt ngang 0,8 mm, cỡ 2×3 mm',
    'Sợi monofilament kích thước mặt cắt ngang không hơn 1 mm',
    'Sợi monofilament mặt cắt ngang 0,8 mm/s',
    'Sợi monofilament mặt cắt ngang 0,5 mm và mặt cắt ngang 1,5 mm',
  ].every((m) => !('KICH_THUOC_MAT_CAT' in dk(m).thongSo) && bac(['3916', '5404'], m) === ''));

const rLacDe1 = await lapCacTruongHop('Hạt thủy tinh, kích thước từ 0.045mm đến 0.3 mm.', { boKenh: ['K_TIEN_LE'] });
const top5LacDe1 = rLacDe1.thuTuDoc.slice(0, 5);
kiem('lapCacTruongHop chặn câu hỏi trục lạc đề khi cặp nhóm chỉ đứng hạng 4–5 ngoài top-2',
  top5LacDe1.includes('7208') && top5LacDe1.includes('7209') && !top5LacDe1.slice(0, 2).includes('7208') && !top5LacDe1.slice(0, 2).includes('7209')
  && !rLacDe1.cauHoiTruc.some((c) => c.truc === 'CACH_CAN'),
  `top5=${JSON.stringify(top5LacDe1)} | cauHoi=${JSON.stringify(rLacDe1.cauHoiTruc)}`);
const rSoiBong = await lapCacTruongHop('Sợi bông chưa đóng gói để bán lẻ', { boKenh: ['K_TIEN_LE'] });
kiem('lapCacTruongHop giữ câu hỏi TY_TRONG_BONG khi 52.05/52.06 chạm top-2 cùng Chương 52',
  rSoiBong.cauHoiTruc.some((c) => c.truc === 'TY_TRONG_BONG' && c.nhom.some((n) => n.ma4 === '5205') && c.nhom.some((n) => n.ma4 === '5206')),
  `top5=${JSON.stringify(rSoiBong.thuTuDoc.slice(0, 5))} | cauHoi=${JSON.stringify(rSoiBong.cauHoiTruc)}`);
const rHoDet = await lapCacTruongHop('qwzxk', { timRo: async () => ['5208', '6005', '3926', '7326', '8483'], timThucThe: async () => ({ thucThe: [] }) });
const rNgoaiHo = await lapCacTruongHop('qwzxk', { timRo: async () => ['5208', '6115', '3926', '7326', '8483'], timThucThe: async () => ({ thucThe: [] }) });
kiem('lapCacTruongHop giữ câu KIEU_DET khi 52.08 và 60.05 cùng họ vải dệt Chương 50–60 ở top-2; chặn khi khác họ (52.08 và 61.15)',
  rHoDet.cauHoiTruc.some((c) => c.truc === 'KIEU_DET' && c.nhom.some((n) => n.ma4 === '5208') && c.nhom.some((n) => n.ma4 === '6005'))
  && !rNgoaiHo.cauHoiTruc.some((c) => c.truc === 'KIEU_DET'),
  `hoDet=${JSON.stringify(rHoDet.cauHoiTruc)} | ngoaiHo=${JSON.stringify(rNgoaiHo.cauHoiTruc)}`);

// ── 5g. Mở rộng DUONG_KINH_NGOAI (73.05), DIEN_AP (85.35) và CO_DAC_PHA_NGOT (04.01/04.02) (#2989) ────────────
const nhomPhuDuongKinhBieu = dsMa4.filter((m) => 'DUONG_KINH_NGOAI' in rb(m).thongSo);
kiem('DUONG_KINH_NGOAI phủ đúng 73.05 (> 406,4 mm) trên toàn 1.269 nhóm biểu thuế bieu, không dính 73.04/73.06/70.18/98.27–98.29',
  nhomPhuDuongKinhBieu.join(',') === '7305'
  && rb('7305').thongSo.DUONG_KINH_NGOAI.khoang[0].min === 406.4
  && rb('7305').thongSo.DUONG_KINH_NGOAI.khoang[0].minDong === false
  && rb('7305').thongSo.DUONG_KINH_NGOAI.khoang[0].max === Infinity
  && rb('7305').thongSo.DUONG_KINH_NGOAI.khoang[0].maxDong === false
  && ['7304', '7306', '7018', '9827', '9828', '9829'].every((m) => !rb(m).thongSo.DUONG_KINH_NGOAI),
  nhomPhuDuongKinhBieu.join(','));
kiem('DUONG_KINH_NGOAI đọc rõ biên 406,4 mm vs 406,5 mm, đổi cm ra mm, nhận đk ngoài / outer diameter / OD và bác đúng 73.05',
  bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 406,4 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 406,5 mm') === ''
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 40,64 cm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 40,65 cm') === ''
  && bac(['7305', '7306'], 'Ống thép đk ngoài 219 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Steel pipe outer diameter 300 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Steel pipe outer diameter: 50 cm') === ''
  && bac(['7305', '7306'], 'Ống thép không gỉ đường kính ngoài OD: 219mm, độ dày 3,63mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Ống thép hàn đường kính ngoài không quá 406,4 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Ống thép hàn đường kính ngoài trên 406,4 mm') === ''
  && bac(['7305', '7306'], 'Ống thép hàn đường kính ngoài 200 mm, chiều dài 6.000 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Ống thép hàn đường kính trong 200 mm, đường kính ngoài 219 mm') === '7305:DUONG_KINH_NGOAI'
  && S.soiTruc(uv('7305', '7306'), 'Ống thép đường kính ngoài 219 mm').biBac[0].lyDo.includes('đường kính ngoài'));
kiem('DUONG_KINH_NGOAI chặn đường kính trong/danh nghĩa/DN/phi/Ø trần, bộ kích thước nhân, dải, dung sai và dấu chấm hàng nghìn mơ hồ',
  [
    'Ống thép đường kính trong 200 mm',
    'Ống thép đường kính danh nghĩa 200 mm',
    'Ống thép DN200',
    'Ống thép DN 200 mm',
    'Ống thép phi 219 mm',
    'Ống thép Ø219 mm',
    'Ống thép đường kính 219 mm',
    'Ống thép đường kính ngoài 219x6mm',
    'Ống thép đường kính ngoài 400×10mm',
    'Ống thép đường kính ngoài 100-500 mm',
    'Ống thép đường kính ngoài 200 đến 500 mm',
    'Ống thép đường kính ngoài 400 mm ± 10 mm',
    'Ống thép đường kính ngoài 400 +/- 10 mm',
    'Ống thép đường kính ngoài 1.000 mm',
    'Ống thép đường kính ngoài 1.000 mm và đường kính ngoài 200 mm',
    'Ống thép đường kính ngoài không hơn 406,4 mm',
    'Ống thép đường kính ngoài 200 mm2',
    'Ống thép đường kính ngoài 200 mm và đường kính ngoài 500 mm',
  ].every((m) => !('DUONG_KINH_NGOAI' in dk(m).thongSo) && bac(['7304', '7305', '7306'], m) === ''));

const nhomPhuDienApBieu = dsMa4.filter((m) => 'DIEN_AP' in rb(m).thongSo);
const nhomPhuDienApHsTree = dsMa4Khong98.filter((m) => 'DIEN_AP' in rbHsTree(m).thongSo);
kiem('DIEN_AP phủ chính xác 85.35 (> 1000 V, chuẩn hóa 1.000 thành 1000) trên cả 1.269 nhóm bieu lẫn hsTree; 85.36 giữ không ràng để bảo toàn đầu nối cáp quang',
  nhomPhuDienApBieu.join(',') === '8535'
  && nhomPhuDienApHsTree.join(',') === '8535'
  && rb('8535').thongSo.DIEN_AP.khoang[0].min === 1000
  && rb('8535').thongSo.DIEN_AP.khoang[0].minDong === false
  && rb('8535').thongSo.DIEN_AP.khoang[0].max === Infinity
  && rb('8535').thongSo.DIEN_AP.khoang[0].maxDong === false
  && !rb('8536').thongSo.DIEN_AP && !rbHsTree('8536').thongSo.DIEN_AP,
  `bieu=${nhomPhuDienApBieu.join(',')} | hsTree=${nhomPhuDienApHsTree.join(',')}`);
kiem('DIEN_AP đọc đúng biên 1000 V vs 1001 V, 1 kV vs 1,01 kV, đổi kV ra V, nhận V/VDC/VAC/kV và bác sạch 85.35',
  bac(['8535', '8536'], 'Công tắc điện áp 220V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Rơ le điện áp 24V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Cầu dao điện áp 380V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị đóng ngắt điện áp 0,4 kV') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Rơ le điện áp định mức 24VDC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Ổ cắm điện thế 250 VAC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Switch rated voltage 220V, 50Hz, 10A') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Relay voltage: 24VDC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị điện áp 1000 V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị điện áp 1001 V') === ''
  && bac(['8535', '8536'], 'Thiết bị điện áp 1 kV') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị điện áp 1,01 kV') === ''
  && bac(['8535', '8536'], 'Máy cắt khí SF6 cấp điện áp 24 kV') === ''
  && bac(['8535', '8536'], 'Đầu nối dùng cho điện áp không quá 1000V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Đầu nối dùng cho điện áp dưới 1000V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị dùng cho điện áp trên 1000V') === ''
  && S.soiTruc(uv('8535', '8536'), 'Công tắc điện áp 220V').biBac[0].lyDo.includes('điện áp'));
kiem('DIEN_AP chặn hai cấp điện áp/tỷ số biến áp/dải/dung sai, nhầm A/Hz/kVA/kW/mV/kV/mm, mã model dính liền và dấu chấm hàng nghìn ở đầu vào khách',
  [
    'Thiết bị điện áp 220V/380V',
    'Biến áp điện áp 22kV/0,4kV',
    'Bộ nguồn điện áp 100-240V',
    'Thiết bị điện áp 24V~220V',
    'Thiết bị điện áp 220V ± 10V',
    'Thiết bị điện áp 220V +/- 10V',
    'Thiết bị điện áp 100V đến 240V',
    'Thiết bị điện áp 220V hoặc 380V',
    'Thiết bị điện áp 220V và 380V',
    'Thiết bị điện áp 220V, 380V',
    'Dây dẫn điện áp trên 80V và dưới 1000V',
    'Thiết bị điện áp 10A',
    'Thiết bị điện áp 50Hz',
    'Thiết bị điện áp 50 kVA',
    'Thiết bị điện áp 100 kW',
    'Thiết bị điện áp 50 VA',
    'Cổng kết nối điện áp 80 mV',
    'Vật liệu cách điện điện áp 20 kV/mm',
    'Rơ le DC24V-10A',
    'Rơ le điện áp DC24V-10A',
    'Relay voltage DC24V-10A',
    'Ổ cắm điện áp 250VAC-10A',
    'Bộ điều khiển PLC S7-1200',
    'Relay voltage-24V',
    'Device overvoltage 250V',
    'Máy cắt 24kV, điện áp điều khiển 24V',
    'Rơ le điện áp cuộn dây 5VDC',
    'Bộ nguồn điện áp đầu vào 220V',
    'Công tắc điện áp 1.000 V',
    'Công tắc điện áp không quá 1.000V',
    'Công tắc điện áp 1.000 V và điện áp 220V',
    'Công tắc điện áp không hơn 1000V',
    'Công tắc điện áp 220V và điện áp 380V',
  ].every((m) => !('DIEN_AP' in dk(m).thongSo) && bac(['8535', '8536'], m) === ''));

const nhomPhuCoDacBieu = dsMa4.filter((m) => 'CO_DAC_PHA_NGOT' in rb(m).trangThai);
const nhomPhuCoDacHsTree = dsMa4Khong98.filter((m) => 'CO_DAC_PHA_NGOT' in rbHsTree(m).trangThai);
kiem('CO_DAC_PHA_NGOT phủ chính xác 04.01 và 04.02 trên cả 1.269 nhóm bieu lẫn hsTree; 04.03/04.04 không bị ràng nhờ laKhongRang',
  nhomPhuCoDacBieu.join(',') === '0401,0402'
  && nhomPhuCoDacHsTree.join(',') === '0401,0402'
  && tt('0401', 'CO_DAC_PHA_NGOT') === 'CHUA_CO_DAC_NGOT' && ttHsTree('0401', 'CO_DAC_PHA_NGOT') === 'CHUA_CO_DAC_NGOT'
  && tt('0402', 'CO_DAC_PHA_NGOT') === 'DA_CO_DAC_NGOT' && ttHsTree('0402', 'CO_DAC_PHA_NGOT') === 'DA_CO_DAC_NGOT'
  && ['0403', '0404', '0408', '1805', '2007', '2008', '2009', '2201', '2202'].every((m) => tt(m, 'CO_DAC_PHA_NGOT') === '' && ttHsTree(m, 'CO_DAC_PHA_NGOT') === ''),
  `bieu=${nhomPhuCoDacBieu.join(',')} | hsTree=${nhomPhuCoDacHsTree.join(',')}`);
kiem('CO_DAC_PHA_NGOT áp đúng De Morgan pháp lý HS: CHUA_CO_DAC_NGOT đòi đủ hai vế phủ định (hoặc sữa tươi không đường); DA_CO_DAC_NGOT nhận rõ một vế',
  [
    'Sữa và kem, chưa cô đặc và chưa pha thêm đường hoặc chất tạo ngọt khác',
    'Sữa chưa cô đặc, chưa pha đường',
    'Sữa không cô đặc, không đường',
    'Sữa không cô đặc và không chứa chất tạo ngọt',
    'Sữa không đường, chưa cô đặc',
    'Sữa tươi không đường',
    'Sữa tươi tiệt trùng không đường',
    'Sữa tươi nguyên kem chưa pha thêm đường',
    'Milk, not concentrated and not containing added sugar',
    'Unconcentrated, unsweetened milk',
    'Unsweetened unconcentrated milk',
  ].every((m) => dk(m).trangThai.CO_DAC_PHA_NGOT === 'CHUA_CO_DAC_NGOT' && bac(['0401', '0402', '0404'], m) === '0402:CO_DAC_PHA_NGOT')
  && [
    'Sữa đặc có đường',
    'Sữa đặc không đường',
    'Sữa cô đặc không đường',
    'Sữa đã cô đặc',
    'Sweetened condensed milk',
    'Unsweetened condensed milk',
    'Evaporated milk',
    'Unsweetened evaporated milk',
    'Bột sữa đã pha thêm đường',
    'Sữa tươi có đường',
    'Sữa chưa cô đặc, đã pha thêm đường',
    'Sữa chưa cô đặc, có đường',
    'Unconcentrated sweetened milk',
    'Sữa có thêm chất tạo ngọt',
    'Sweetened milk',
  ].every((m) => dk(m).trangThai.CO_DAC_PHA_NGOT === 'DA_CO_DAC_NGOT' && bac(['0401', '0402', '0404'], m) === '0401:CO_DAC_PHA_NGOT')
  && S.soiTruc(uv('0401', '0402'), 'Sữa và kem').cauHoi.some((c) => c.truc === 'CO_DAC_PHA_NGOT'));
kiem('CO_DAC_PHA_NGOT chặn vế phủ định đơn lẻ (De Morgan), câu hai chiều, phủ định/loại trừ, hương liệu và cụm có đường kính/lactose',
  [
    'Sữa chưa cô đặc',
    'Sữa không cô đặc',
    'Sữa không đường',
    'Sữa chưa pha thêm đường',
    'Bột sữa không đường',
    'Unsweetened milk',
    'Unconcentrated milk',
    'Sữa tươi',
    'Sữa tươi không đường, có thêm chất tạo ngọt',
    'Sữa có đường hoặc không đường',
    'Sữa đã hoặc chưa cô đặc',
    'Sữa cô đặc hoặc không cô đặc',
    'Sữa không phải sữa đặc',
    'Các loại sữa trừ sữa đặc',
    'Sữa không phải loại có đường',
    'Sữa trừ loại đã cô đặc',
    'Sữa đóng hộp có đường kính đáy 80 mm',
    'Ống thép có đường kính ngoài 219 mm',
    'Sữa tươi nguyên chất có đường lactose tự nhiên',
    'Condensed Milk Flavour QL91680',
    'Milk sweetened or unsweetened',
    'Milk whether or not concentrated',
  ].every((m) => !('CO_DAC_PHA_NGOT' in dk(m).trangThai) && bac(['0401', '0402'], m) === ''));

// ── 6. Chịu tải (quy tắc 6b) ───────────────────────────────────────────────────────────────────────────────────
for (const [nhan, tu] of [['chữ thường', 'thép '], ['gần giống số đo', 'chiều rộng 12 '], ['ngoặc lồng', '(a (b '], ['gần giống trạng thái', 'chưa được '], ['gần giống bộ kích thước', '12 x '], ['số và đơn vị dồn', '1 mm 2 cm '], ['gần giống chiều dày', 'chiều dày 0,15 '], ['gần giống tỷ trọng bông', 'hàm lượng bông '], ['gần giống xơ staple', 'xơ staple tổng hợp '], ['số phần trăm staple dồn', `85${PCT} xơ staple `], ['gần giống đóng gói bán lẻ', 'sợi đã hoặc chưa đóng gói '], ['phủ định đóng gói lặp', 'không phải loại đã đóng gói '], ['gần giống khổ rộng', 'khổ rộng hơn 30 '], ['gần giống dung tích', 'dung tích hơn 300 '], ['dải dung tích lặp', '200 lít - '], ['gần giống chải xơ', 'chưa qua chải thô '], ['phủ định chải xơ lặp', 'không phải loại đã chải '], ['chải xơ tiếng Anh lặp', 'carded or uncarded '], ['gần giống 76.07', 'chiều dày (trừ phần bồi '], ['gần giống mặt cắt ngang', 'kích thước mặt cắt ngang '], ['dải mặt cắt lặp', '0,5 mm - '], ['gần giống đường kính ngoài', 'đường kính ngoài 406 '], ['gần giống điện áp', 'điện áp định mức 220 '], ['dải điện áp lặp', '220V/380V '], ['gần giống cô đặc pha ngọt', 'chưa cô đặc và chưa pha thêm '], ['câu hai chiều sữa lặp', 'có đường hoặc không đường ']]) {
  const dai = tu.repeat(40000);
  const t0 = Date.now();
  S.duKienCuaHang(dai);
  S.rangBuocCuaNhom(dai.slice(0, 200000));
  S.soiTruc(uv('7208', '5208', '5512', '4407', '7410', '7607', '5205', '5207', '6002', '6004', '7309', '7310', '5101', '5105', '5201', '5203', '3916', '7305', '8535', '0401', '0402'), dai);
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp (${nhan}) xử lý dưới 2 giây`, ms < 2000, `${ms} ms`);
}

console.log(`test-soi-truc: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
