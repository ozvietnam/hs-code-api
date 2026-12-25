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
kiem('tên nhóm không nói gì về trục thì không ràng: ống thép 73.06, phụ kiện 73.07', Object.keys(rb('7306').trangThai).length === 0 && Object.keys(rb('7307').trangThai).length === 0);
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
  && !bac(['5512', '5513', '5514'], `Vải dệt thoi 100${PCT} sợi filament polyester`).includes('TY_TRONG_XO_STAPLE_TONG_HOP')
  && bac(['5512', '5513', '5514'], `Vải dệt thoi 100${PCT} sợi filament polyester`) === '5512:FILAMENT_HAY_STAPLE,5513:FILAMENT_HAY_STAPLE,5514:FILAMENT_HAY_STAPLE'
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
  && bac(['5503', '5504', '5506', '5507'], 'Xơ staple tổng hợp chưa qua chải thô') === '5504:NGUON_XO_NHAN_TAO,5506:CHAI_XO,5507:CHAI_XO'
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

const rLacDe1 = await lapCacTruongHop('qwzxk', { timRo: async () => ['3926', '7326', '8483', '5208', '6005'], timThucThe: async () => ({ thucThe: [] }) });
kiem('lapCacTruongHop chặn câu hỏi trục lạc đề khi cặp nhóm chỉ đứng hạng 4–5 ngoài top-2',
  rLacDe1.thuTuDoc.indexOf('5208') === 3 && rLacDe1.thuTuDoc.indexOf('6005') === 4 && !rLacDe1.cauHoiTruc.some((c) => c.truc === 'KIEU_DET'),
  `top5=${JSON.stringify(rLacDe1.thuTuDoc.slice(0, 5))} | cauHoi=${JSON.stringify(rLacDe1.cauHoiTruc)}`);
const rHatKinh = await lapCacTruongHop('Hạt thủy tinh, kích thước từ 0.045mm đến 0.3 mm.', { boKenh: ['K_TIEN_LE'] });
kiem('#3228 kích thước "mm" không kéo thép tấm 72.08, 72.09 vào năm nhóm đầu của hạt thủy tinh; nhóm đúng 70.18 có mặt',
  rHatKinh.thuTuDoc.slice(0, 5).includes('7018') && !rHatKinh.thuTuDoc.slice(0, 5).some((m) => m.startsWith('72')),
  `top5=${JSON.stringify(rHatKinh.thuTuDoc.slice(0, 5))}`);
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

// ── 5g. Mở rộng DUONG_KINH_NGOAI (73.05) và DIEN_AP (85.35) (#2989) ───────────────────────────────────────────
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
  bac(['7304', '7305', '7306'], 'Ống thép có đường kính ngoài 406,4 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7304', '7305', '7306'], 'Ống thép có đường kính ngoài 406,5 mm') === ''
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 406,4 mm') === '7304:MOI_NOI_ONG,7305:DUONG_KINH_NGOAI'
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 406,5 mm') === '7304:MOI_NOI_ONG'
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 40,64 cm') === '7304:MOI_NOI_ONG,7305:DUONG_KINH_NGOAI'
  && bac(['7304', '7305', '7306'], 'Ống thép hàn có đường kính ngoài 40,65 cm') === '7304:MOI_NOI_ONG'
  && bac(['7305', '7306'], 'Ống thép đk ngoài 219 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Steel pipe outer diameter 300 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Steel pipe outer diameter: 50 cm') === ''
  && bac(['7305', '7306'], 'Ống thép không gỉ đường kính ngoài OD: 219mm, độ dày 3,63mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Ống thép hàn đường kính ngoài không quá 406,4 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Ống thép hàn đường kính ngoài trên 406,4 mm') === ''
  && bac(['7305', '7306'], 'Ống thép hàn đường kính ngoài 200 mm, chiều dài 6.000 mm') === '7305:DUONG_KINH_NGOAI'
  && bac(['7305', '7306'], 'Ống thép hàn đường kính trong 200 mm, đường kính ngoài 219 mm') === '7305:DUONG_KINH_NGOAI'
  && S.soiTruc(uv('7305', '7306'), 'Ống thép đường kính ngoài 219 mm').biBac[0].lyDo.includes('đường kính ngoài'));
kiem('DUONG_KINH_NGOAI chặn đường kính trong/danh nghĩa/DN/phi/Ø trần, bộ kích thước nhân, dải, danh sách nhiều cỡ, dung sai và dấu chấm/phẩy hàng nghìn',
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
    'Ống thép đường kính ngoài 219 mm và 508 mm',
    'Ống thép đường kính ngoài 219 mm, 508 mm',
    'Ống thép đường kính ngoài 219 mm; 508 mm',
    'Ống thép đường kính ngoài 219 mm hoặc 508 mm',
    'Ống thép đường kính ngoài dưới 200 mm hoặc trên 500 mm',
    'Steel pipe outer diameter 219 mm and 508 mm',
    'Steel pipe outer diameter 219 mm or 508 mm',
    'Ống thép đường kính ngoài 400 mm ± 10 mm',
    'Ống thép đường kính ngoài 400 +/- 10 mm',
    'Ống thép đường kính ngoài 1.000 mm',
    'Ống thép đường kính ngoài 1,000 mm',
    'Ống thép đường kính ngoài 1.000 mm và đường kính ngoài 200 mm',
    'Ống thép đường kính ngoài 1,000 mm và đường kính ngoài 200 mm',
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
kiem('DIEN_AP đọc đúng biên 1000 V vs 1001 V, 1 kV vs 1,01 kV, đổi kV ra V, nhận V/VDC/VAC/kV cùng rated/operating/working voltage và bác sạch 85.35',
  bac(['8535', '8536'], 'Công tắc điện áp 220V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Rơ le điện áp 24V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Cầu dao điện áp 380V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị đóng ngắt điện áp 0,4 kV') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Rơ le điện áp định mức 24VDC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Ổ cắm điện thế 250 VAC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Switch rated voltage 220V, 50Hz, 10A') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Relay operating voltage 24VDC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Switch working voltage 380VAC') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị điện áp 1000 V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị điện áp 1001 V') === ''
  && bac(['8535', '8536'], 'Thiết bị điện áp 1 kV') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị điện áp 1,01 kV') === ''
  && bac(['8535', '8536'], 'Máy cắt khí SF6 cấp điện áp 24 kV') === ''
  && bac(['8535', '8536'], 'Đầu nối dùng cho điện áp không quá 1000V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Đầu nối dùng cho điện áp dưới 1000V') === '8535:DIEN_AP'
  && bac(['8535', '8536'], 'Thiết bị dùng cho điện áp trên 1000V') === ''
  && S.soiTruc(uv('8535', '8536'), 'Công tắc điện áp 220V').biBac[0].lyDo.includes('điện áp'));
kiem('DIEN_AP chặn hai cấp điện áp ở mọi vị trí, voltage trần/mạch phụ/cuộn hút/cách điện/thử nghiệm, nhầm A/Hz/kVA/kW/mV/kV/mm, model và dấu chấm/phẩy hàng nghìn',
  [
    'SF6 circuit breaker 24kV, control voltage 24VDC',
    'Vacuum circuit breaker 12kV, coil voltage 220VAC',
    'High voltage disconnector 35kV, auxiliary voltage 110VDC',
    'Breaker 24kV, test voltage 500V',
    'Relay test voltage 2500V',
    'Switch insulation voltage 1500V',
    'Breaker impulse withstand voltage 4kV',
    'Relay control voltage 24VDC',
    'Relay coil voltage 220VAC',
    'Disconnector auxiliary voltage 110VDC',
    'Adapter input voltage 220V',
    'Adapter output voltage 24V',
    'Relay voltage: 24VDC',
    'SF6 circuit breaker 24kV, rated voltage 24VDC',
    'Máy cắt khí SF6 24kV, mạch điều khiển điện áp 24V',
    'Máy cắt chân không 12kV, cuộn đóng điện áp 220V',
    'Mạch điều khiển điện áp 24V',
    'Cuộn đóng điện áp 220V',
    'Cuộn cắt điện áp 110VDC',
    'Cuộn hút điện áp 220VAC',
    'Phụ trợ điện áp 110V',
    'Thiết bị điện áp 500V (tối đa 2kV)',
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
    'Relay rated voltage DC24V-10A',
    'Ổ cắm điện áp 250VAC-10A',
    'Bộ điều khiển PLC S7-1200',
    'Relay voltage-24V',
    'Device overvoltage 250V',
    'Máy cắt 24kV, điện áp điều khiển 24V',
    'Rơ le điện áp cuộn dây 5VDC',
    'Bộ nguồn điện áp đầu vào 220V',
    'Công tắc điện áp 1.000 V',
    'Công tắc điện áp 1,000 V',
    'Công tắc điện áp 1,500 V',
    'Công tắc điện áp không quá 1.000V',
    'Công tắc điện áp 1.000 V và điện áp 220V',
    'Công tắc điện áp 1,000 V và điện áp 220V',
    'Công tắc điện áp không hơn 1000V',
    'Công tắc điện áp 220V và điện áp 380V',
  ].every((m) => !('DIEN_AP' in dk(m).thongSo) && bac(['8535', '8536'], m) === ''));

// ── 5h. Mở rộng MOI_NOI_ONG (73.04) và FILAMENT_HAY_STAPLE (Ch.54/55) (#2989) ──────────────────────────────────
const nhomPhuMoiNoiBieu = dsMa4.filter((m) => 'MOI_NOI_ONG' in rb(m).trangThai);
const nhomPhuMoiNoiHsTree = dsMa4Khong98.filter((m) => 'MOI_NOI_ONG' in rbHsTree(m).trangThai);
kiem('MOI_NOI_ONG phủ chính xác duy nhất 73.04 (KHONG_NOI) trên toàn 1.269 nhóm bieu và 1.228 nhóm hsTree, không dính 73.03/73.05/73.06/73.07',
  nhomPhuMoiNoiBieu.join(',') === '7304'
  && nhomPhuMoiNoiHsTree.join(',') === '7304'
  && tt('7304', 'MOI_NOI_ONG') === 'KHONG_NOI'
  && ['7303', '7305', '7306', '7307'].every((m) => tt(m, 'MOI_NOI_ONG') === ''),
  `bieu=${nhomPhuMoiNoiBieu.join(',')} | hsTree=${nhomPhuMoiNoiHsTree.join(',')}`);
kiem('MOI_NOI_ONG đọc rõ KHONG_NOI (giữ 73.04) và CO_MOI_NOI (bác 73.04, giữ 73.05/73.06) trên đủ mẫu tiếng Việt/Anh và ca hàn dọc TB-TCHQ',
  [
    'Ống không nối bằng thép hợp kim',
    'Ống thép không nối dùng dẫn dầu',
    'Ống không mối nối chịu áp lực',
    'Ống không có mối nối',
    'Ống liền mạch thép không gỉ',
    'Ống thép không hàn - nối',
    'Seamless steel pipe ASTM A106',
    'Seamless steel tube SAE 4130',
    'Seamless pipe 219mm',
    'Seamless tube',
  ].every((m) => dk(m).trangThai.MOI_NOI_ONG === 'KHONG_NOI' && bac(['7304', '7305', '7306'], m) === '')
  && [
    'Ống thép hàn mạ kẽm nhúng nóng',
    'Ống thép hàn của Hàn Quốc',
    'Ống sắt hàn đen',
    'Ống hàn thẳng đường kính 168mm',
    'Ống hàn dọc bằng thép',
    'Ống hàn xoắn dẫn nước',
    'Ống hàn điện trở tiêu chuẩn ASTM A53',
    'Ống hàn hồ quang chìm',
    'Ống có mối hàn',
    'Ống nối hàn đường kính 219mm',
    'Ống thép không gỉ được hàn chìm theo chiều dọc bằng hồ quang',
    'Ống thép không hợp kim đã hàn dọc theo chiều dài',
    'Ống thép không hợp kim được hàn kháng điện theo chiều dọc',
    'Welded steel pipe ASTM A53',
    'Welded steel tube',
    'Welded pipe 200mm',
    'Welded tube',
    'ERW steel pipe 89mm',
    'ERW pipe',
    'Ống thép LSAW đường kính 508mm',
    'Ống thép SSAW dẫn dầu',
  ].every((m) => dk(m).trangThai.MOI_NOI_ONG === 'CO_MOI_NOI' && bac(['7304', '7305', '7306'], m) === '7304:MOI_NOI_ONG')
  && S.soiTruc(uv('7304', '7306'), 'Ống thép hàn').biBac[0].lyDo.includes('không nối'));
kiem('MOI_NOI_ONG chặn sạch ống đúc/gang đúc 73.03, Hàn Quốc, hàn kín đầu, phụ kiện hàn 73.07, máy/que/dây hàn, phủ định không/chưa hàn (kể cả có mối/đường/vết) và câu mơ hồ hai chiều',
  [
    'Ống đúc chịu nhiệt',
    'Ống gang đúc dẫn nước',
    'Ống thép đúc',
    'Ống thép Hàn Quốc',
    'Ống thép không gỉ Hàn Quốc',
    'Ống thép hợp kim Hàn Quốc (ống đúc ASTM A106)',
    'Ống thép hàn kín đầu',
    'Ống thép hàn kín hai đầu',
    'Ống thép hàn bịt đầu',
    'Phụ kiện hàn đối đầu bằng thép',
    'Phụ kiện ống thép hàn',
    'Mặt bích cổ hàn thép không gỉ',
    'Co hàn 90 độ bằng thép',
    'Tê hàn thép không gỉ',
    'Máy hàn hồ quang điện',
    'Máy hàn ống thép hàn tự động',
    'Que hàn điện cực thép',
    'Dây hàn lõi thuốc',
    'Ống thép không hàn',
    'Ống thép chưa hàn',
    'Ống không có mối hàn',
    'Ống thép không có mối hàn dọc theo chiều dài',
    'Ống thép không có đường hàn theo chiều dọc',
    'Ống thép không mối hàn dọc theo chiều dài',
    'Ống thép không có vết hàn dọc theo chiều dài',
    'Ống thép không được hàn dọc theo chiều dài',
    'Ống thép chưa được hàn dọc theo chiều dài',
    'Unwelded steel pipe',
    'Un-welded pipe',
    'Non-welded steel tube',
    'Not welded pipe',
    'Welded pipe fitting ASTM A234',
    'Ống thép hàn hoặc không nối',
    'Ống thép không nối hoặc hàn',
    'Ống thép hàn/không nối',
    'Ống thép hàn điện trở hoặc liền mạch',
    'Ống thép hàn hoặc không hàn',
    'Ống thép hàn/không hàn',
    'Ống thép đã hàn hoặc chưa hàn',
    'Ống thép hàn hoặc chưa hàn',
    'Ống thép hàn hoặc đúc',
    'Ống thép hàn/đúc',
    'Ống thép đúc hoặc hàn',
    'Ống thép đúc/hàn',
    'Welded pipe or unwelded pipe',
    'Unwelded pipe or welded pipe',
    'Welded steel pipe or seamless steel pipe',
    'Steel pipe seamless or welded',
    'Steel pipe welded or seamless',
    'Steel pipe seamless/welded',
    'Ống thép trừ ống hàn',
    'Ống thép không phải ống hàn',
    'Không phải ống thép đã hàn',
    'Không phải ống thép được hàn',
    'Trừ ống thép đã hàn',
    'Trừ ống thép được hàn',
    'Ống thép không phải ống không nối',
    'Ống thép trừ loại ống không nối',
    'Not seamless steel pipe',
    'Non-seamless pipe',
    'Other than welded steel pipe',
    'Except seamless pipe',
    'Excluding welded pipe',
  ].every((m) => !('MOI_NOI_ONG' in dk(m).trangThai) && bac(['7303', '7304', '7305', '7306', '7307'], m) === ''));

const KY_VONG_FILAMENT = ['5401', '5402', '5403', '5406', '5407', '5408'];
const KY_VONG_STAPLE = ['5503', '5504', '5506', '5507', '5508', '5509', '5510', '5511', '5512', '5513', '5514', '5515', '5516'];
const KY_VONG_FIL_STP = [...KY_VONG_FILAMENT, ...KY_VONG_STAPLE].sort();
const nhomPhuFilStpBieu = dsMa4.filter((m) => 'FILAMENT_HAY_STAPLE' in rb(m).trangThai);
kiem('FILAMENT_HAY_STAPLE phủ chính xác 6 nhóm Ch.54 (SOI_FILAMENT) và 13 nhóm Ch.55 (XO_STAPLE) trên 1.269 nhóm bieu; bỏ sạch 39.16, 54.04–54.05, 55.01–55.02, 55.05',
  nhomPhuFilStpBieu.join(',') === KY_VONG_FIL_STP.join(',')
  && KY_VONG_FILAMENT.every((m) => tt(m, 'FILAMENT_HAY_STAPLE') === 'SOI_FILAMENT')
  && KY_VONG_STAPLE.every((m) => tt(m, 'FILAMENT_HAY_STAPLE') === 'XO_STAPLE')
  && ['3916', '5404', '5405', '5501', '5502', '5505'].every((m) => tt(m, 'FILAMENT_HAY_STAPLE') === ''),
  nhomPhuFilStpBieu.join(','));
kiem('FILAMENT_HAY_STAPLE tôn trọng luatBo cho vế "pha ... với sợi filament" và khongRang cho "có hoặc không pha sợi filament"',
  [...S.rangBuocCuaNhom('Vải dệt thoi từ xơ staple tổng hợp, pha chủ yếu hoặc duy nhất với sợi filament nhân tạo').trangThai.FILAMENT_HAY_STAPLE.chapNhan].join(',') === 'XO_STAPLE'
  && !('FILAMENT_HAY_STAPLE' in S.rangBuocCuaNhom('Vải dệt thoi từ bông, có hoặc không pha sợi filament nhân tạo').trangThai));
kiem('FILAMENT_HAY_STAPLE đọc đúng dữ kiện ghi rõ, bác chéo sạch Ch.54 vs Ch.55, giữ nguyên 54.04/55.01/55.05 và sinh câu hỏi khi thiếu',
  [
    'Chỉ khâu từ sợi filament polyester',
    'Vải dệt thoi bằng sợi filament tổng hợp',
    'Sợi đơn từ filament polyurethan đàn hồi',
    '100 percent polyester filament yarn',
    'Not dyed polyester filament yarn',
    'Not textured filament yarn',
    'Filament nylon yarn 70D',
  ].every((m) => dk(m).trangThai.FILAMENT_HAY_STAPLE === 'SOI_FILAMENT')
  && [
    'Chỉ khâu làm từ xơ staple polyester',
    'Sợi staple tổng hợp chưa đóng gói bán lẻ',
    'Sợi ngắn staple PE/PET',
    'Polyester staple fiber 1.4D x 38mm',
    'Viscose staple fibre',
    'Spun polyester staple yarn',
  ].every((m) => dk(m).trangThai.FILAMENT_HAY_STAPLE === 'XO_STAPLE')
  && bac(['5401', '5508'], 'Chỉ khâu làm từ sợi filament nhân tạo') === '5508:FILAMENT_HAY_STAPLE'
  && bac(['5401', '5508'], 'Chỉ khâu làm từ xơ staple nhân tạo') === '5401:FILAMENT_HAY_STAPLE'
  && bac(['5402', '5404', '5501', '5505', '5509'], 'Sợi filament tổng hợp chưa đóng gói bán lẻ') === '5509:FILAMENT_HAY_STAPLE'
  && bac(['5407', '5408', '5512', '5515', '5516'], 'Vải dệt thoi từ xơ staple tái tạo') === '5407:FILAMENT_HAY_STAPLE,5408:FILAMENT_HAY_STAPLE,5512:NGUON_XO_NHAN_TAO,5515:NGUON_XO_NHAN_TAO'
  && S.soiTruc(uv('5401', '5508'), 'Chỉ khâu nhân tạo').cauHoi.some((c) => c.truc === 'FILAMENT_HAY_STAPLE')
  && S.soiTruc(uv('5407', '5512'), 'Vải dệt thoi polyester').cauHoi.some((c) => c.truc === 'FILAMENT_HAY_STAPLE'));
kiem('FILAMENT_HAY_STAPLE chặn vải pha cả hai (TB-TCHQ 2471/2618/2915/4115/521), câu hai chiều, phủ định và hàng ngoài dệt (in 3D, bóng đèn, ghim bấm)',
  [
    `Vải dệt thoi từ sợi filament polyester — thành phần 84,6${PCT} staple polyester, 6,6${PCT} bông`,
    `Vải dệt thoi thành phần 92,1${PCT} filament polyeste không dún và 7,9${PCT} staple polyeste`,
    `Vải dệt thoi 100${PCT} filament polyester ép dính lớp không dệt từ xơ staple polyester`,
    `Vải dệt thoi gồm 42,5${PCT} staple polyester và 46,5${PCT} filament polyester`,
    `Vải dệt thoi 35,64${PCT} xơ staple tái tạo và 46,3${PCT} xơ filament polyester`,
    'Vải dệt thoi từ sợi filament pha xơ ngắn bông',
    'Sợi filament hoặc staple',
    'Sợi filament/staple',
    'Vải dệt thoi sợi filament hay xơ ngắn',
    'Sợi không phải filament',
    'Vải không phải sợi filament',
    'Vải không phải sợi đơn filament',
    'Vải không phải sợi từ filament',
    'Không từ sợi đơn filament',
    'Trừ sợi đơn filament',
    'Vải trừ sợi filament',
    'Vải không phải xơ staple',
    'Không phải xơ ngắn staple',
    'Không làm từ xơ ngắn staple',
    'Trừ xơ ngắn staple',
    'Vải trừ xơ staple',
    'Sợi không làm từ sợi filament',
    'Not filament yarn',
    'Not polyester filament yarn',
    'Not nylon filament yarn',
    'Without polyester filament yarn',
    'Excluding nylon filament yarn',
    'Except acrylic staple fiber',
    'Not spun polyester staple yarn',
    'Non-staple fiber',
    'Other than staple yarn',
    'Whether or not filament yarn',
    'Nhựa in 3D PLA filament 1.75mm',
    'Bóng đèn dây tóc tungsten filament 60W',
    'Tô (tow) filament tổng hợp polyester',
    'Ghim bấm giấy staple số 10 và máy bấm stapler',
  ].every((m) => !('FILAMENT_HAY_STAPLE' in dk(m).trangThai) && !bac(['5401', '5402', '5407', '5508', '5509', '5512', '5514', '5515', '5516'], m).includes('FILAMENT_HAY_STAPLE')));

// ── 5i. Sửa khớp nhầm KIEU_DET (7 nhóm phi-dệt) và mở rộng NGUON_XO_NHAN_TAO (19 nhóm Ch.54–55) (#2989) ───────
const KY_VONG_DET_THOI = ['5007', '5111', '5112', '5113', '5208', '5209', '5210', '5211', '5212', '5309', '5310', '5311', '5407', '5408', '5512', '5513', '5514', '5515', '5516', '5809'];
const KY_VONG_DET_KIM = ['6001', '6002', '6003', '6004', '6005', '6006', '6101', '6102', '6103', '6104', '6105', '6106', '6107', '6108', '6109', '6110', '6111', '6112', '6113', '6114', '6115', '6116', '6117'];
const BAY_NHOM_LOI_KIEU_DET = ['6212', '7316', '8447', '8485', '8487', '8548', '9817'];
const nhomDetThoiBieu = dsMa4.filter((m) => tt(m, 'KIEU_DET') === 'DET_THOI');
const nhomDetKimBieu = dsMa4.filter((m) => tt(m, 'KIEU_DET') === 'DET_KIM');
const nhomKhongDetBieu = dsMa4.filter((m) => tt(m, 'KIEU_DET') === 'KHONG_DET');
kiem('KIEU_DET giữ đủ 23/23 nhóm DET_KIM Ch.60–61 và 20/20 nhóm DET_THOI, xóa sạch 7/7 nhóm khớp nhầm (62.12, 73.16, 84.47, 84.85, 84.87, 85.48, 98.17) và 0 nhóm phi-dệt',
  nhomDetKimBieu.join(',') === KY_VONG_DET_KIM.join(',')
  && nhomDetThoiBieu.join(',') === KY_VONG_DET_THOI.join(',')
  && nhomKhongDetBieu.length === 0
  && BAY_NHOM_LOI_KIEU_DET.every((m) => tt(m, 'KIEU_DET') === ''),
  `detKim=${nhomDetKimBieu.join(',')} | detThoi=${nhomDetThoiBieu.join(',')} | khongDet=${nhomKhongDetBieu.join(',')}`);
kiem('KIEU_DET hồi quy 7/7 nhóm phi-dệt: "Áo nịt ngực vải dệt thoi" không còn bác oan 62.12, máy móc/neo móc/máy dệt kim không bị bác, chữ "dệt móc"/"bằng vải móc" vẫn nhận DET_KIM',
  bac(['6212'], 'Áo nịt ngực vải dệt thoi') === ''
  && bac(['6212', '6109'], 'Áo nịt ngực vải dệt thoi') === '6109:KIEU_DET'
  && bac(BAY_NHOM_LOI_KIEU_DET, 'Sản phẩm bằng vải dệt thoi') === ''
  && bac(BAY_NHOM_LOI_KIEU_DET, 'Vải không dệt') === ''
  && [...S.rangBuocCuaNhom('Khăn dệt móc').trangThai.KIEU_DET.chapNhan].join(',') === 'DET_KIM'
  && [...S.rangBuocCuaNhom('Túi làm bằng vải móc').trangThai.KIEU_DET.chapNhan].join(',') === 'DET_KIM'
  && !('KIEU_DET' in S.rangBuocCuaNhom('Máy dệt kim tròn').trangThai)
  && !('KIEU_DET' in S.rangBuocCuaNhom('Máy dệt móc tự động').trangThai)
  && !('KIEU_DET' in S.rangBuocCuaNhom('Áo nịt ngực được làm hoặc không được làm từ dệt kim hoặc móc').trangThai)
  && !('KIEU_DET' in S.rangBuocCuaNhom('Vải tuyn, không bao gồm vải dệt thoi, dệt kim hoặc móc').trangThai)
  && !('KIEU_DET' in S.rangBuocCuaNhom('Máy sản xuất sản phẩm không dệt').trangThai));

const KY_VONG_XO_TONG_HOP = ['5402', '5404', '5407', '5501', '5503', '5506', '5509', '5512', '5513', '5514', '5515'];
const KY_VONG_XO_TAI_TAO = ['5403', '5405', '5408', '5502', '5504', '5507', '5510', '5516'];
const KY_VONG_NGUON_XO = [...KY_VONG_XO_TONG_HOP, ...KY_VONG_XO_TAI_TAO].sort();
const NAM_NHOM_NHAN_TAO = ['5401', '5406', '5505', '5508', '5511'];
const nhomPhuNguonXoBieu = dsMa4.filter((m) => 'NGUON_XO_NHAN_TAO' in rb(m).trangThai);
kiem('NGUON_XO_NHAN_TAO phủ chính xác 19/19 nhóm Ch.54–55 (11 XO_TONG_HOP, 8 XO_TAI_TAO), giữ 5 nhóm "nhân tạo" không ràng và 0 nhóm ngoài Ch.54–55',
  nhomPhuNguonXoBieu.join(',') === KY_VONG_NGUON_XO.join(',')
  && KY_VONG_XO_TONG_HOP.every((m) => tt(m, 'NGUON_XO_NHAN_TAO') === 'XO_TONG_HOP')
  && KY_VONG_XO_TAI_TAO.every((m) => tt(m, 'NGUON_XO_NHAN_TAO') === 'XO_TAI_TAO')
  && NAM_NHOM_NHAN_TAO.every((m) => tt(m, 'NGUON_XO_NHAN_TAO') === '')
  && ['5210', '5211', '2104', '2712', '2936', '3202', '3204', '3208', '4002', '4115', '4202', '4203', '6403', '7104', '7116', '8519', '8521'].every((m) => tt(m, 'NGUON_XO_NHAN_TAO') === ''),
  nhomPhuNguonXoBieu.join(','));
kiem('NGUON_XO_NHAN_TAO tôn trọng luatBo cho vế "pha ... tổng hợp" và khongRang cho "có hoặc không / tổng hợp hoặc tái tạo"',
  !('NGUON_XO_NHAN_TAO' in S.rangBuocCuaNhom('Vải dệt thoi từ bông, pha chủ yếu với sợi filament tổng hợp').trangThai)
  && !('NGUON_XO_NHAN_TAO' in S.rangBuocCuaNhom('Sợi filament, có hoặc không làm từ sợi filament tổng hợp').trangThai)
  && !('NGUON_XO_NHAN_TAO' in S.rangBuocCuaNhom('Vải dệt thoi từ sợi filament tổng hợp hoặc tái tạo').trangThai));
kiem('NGUON_XO_NHAN_TAO đọc đúng mô tả tường minh Việt/Anh, bác chéo sạch 19 nhóm Ch.54–55, giữ 5 nhóm "nhân tạo" và sinh câu hỏi khi thiếu',
  [
    'Sợi filament tổng hợp chưa đóng gói bán lẻ',
    'Sợi monofilament tổng hợp 100 dtex',
    'Tô (tow) filament tổng hợp',
    'Tô (tow) tổng hợp',
    'Xơ staple tổng hợp chưa chải thô',
    'Vải dệt thoi từ sợi tổng hợp',
    'Vải dệt thoi tổng hợp',
    'Vải dệt kim tổng hợp',
    'Vật liệu dệt tổng hợp dạng dải',
    'Vải dệt thoi từ sợi filament tổng hợp, đã hoặc chưa nhuộm',
    'Sợi filament tổng hợp (trừ chỉ khâu), không có sợi đàn hồi',
    'Vải dệt thoi từ sợi filament tổng hợp dùng bọc ghế',
    'Synthetic filament yarn',
    'Synthetic staple fiber',
    'Synthetic monofilament 80 dtex',
    'Synthetic tow for spinning',
    'Synthetic woven fabric',
    'Not dyed synthetic filament yarn',
  ].every((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO === 'XO_TONG_HOP')
  && [
    'Sợi filament tái tạo chưa đóng gói bán lẻ',
    'Sợi monofilament tái tạo 100 dtex',
    'Tô (tow) filament tái tạo',
    'Tô filament tái tạo',
    'Xơ staple tái tạo đã chải thô',
    'Vải dệt thoi từ xơ staple tái tạo',
    'Vải dệt thoi tái tạo',
    'Vải dệt kim tái tạo',
    'Sợi đơn tái tạo',
    'Vật liệu dệt tái tạo dạng dải',
    'Artificial filament yarn',
    'Artificial staple fibre',
    'Artificial monofilament',
    'Artificial tow',
    'Artificial woven fabric',
    'Not bleached artificial staple fiber',
  ].every((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO === 'XO_TAI_TAO')
  && bac(['5401', '5402', '5403', '5406'], 'Sợi filament tổng hợp') === '5403:NGUON_XO_NHAN_TAO'
  && bac(['5404', '5405'], 'Sợi monofilament tái tạo 100 dtex') === '5404:NGUON_XO_NHAN_TAO'
  && bac(['5407', '5408'], 'Vải dệt thoi bằng sợi filament tổng hợp') === '5408:NGUON_XO_NHAN_TAO'
  && bac(['5501', '5502'], 'Tô (tow) filament tái tạo') === '5501:NGUON_XO_NHAN_TAO'
  && bac(['5503', '5504', '5505'], 'Xơ staple tổng hợp') === '5504:NGUON_XO_NHAN_TAO'
  && bac(['5506', '5507'], 'Xơ staple tái tạo') === '5506:NGUON_XO_NHAN_TAO'
  && bac(['5508', '5509', '5510', '5511'], 'Sợi từ xơ staple tổng hợp') === '5510:NGUON_XO_NHAN_TAO'
  && bac(['5512', '5515', '5516'], 'Vải dệt thoi từ xơ staple tái tạo') === '5512:NGUON_XO_NHAN_TAO,5515:NGUON_XO_NHAN_TAO'
  && S.soiTruc(uv('5402', '5403'), 'Sợi filament nhân tạo').cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO')
  && S.soiTruc(uv('5512', '5516'), 'Vải dệt thoi từ xơ staple nhân tạo').cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO'));
kiem('NGUON_XO_NHAN_TAO chặn sạch hơn 50 ca bẫy: tổng hợp/tái tạo phi-dệt, vải pha (5515.11, 52.10/52.11, TB-TCHQ 889/1799), nêu hai phía, phủ định và từ ngắn gây khớp giả',
  [
    'Da tổng hợp PU dùng làm túi xách',
    'Cao su tổng hợp SBR dạng tấm',
    'Nhựa tổng hợp PVC nguyên sinh',
    'Dầu nhờn tổng hợp toàn phần 5W-30',
    'Đá quý tổng hợp chưa gắn',
    'Da tái tạo ép tấm',
    'Nhựa tái tạo từ phế liệu công nghiệp',
    'Thiết bị tái tạo âm thanh kỹ thuật số',
    'Vải phủ cao su tổng hợp',
    'Vải tráng nhựa tổng hợp PVC',
    'Vải giả da tổng hợp',
    'Sợi thủy tinh tổng hợp',
    'Synthetic rubber gasket',
    'Synthetic leather handbag',
    'Artificial leather jacket',
    'Artificial flowers for decoration',
    'Vải dệt thoi từ xơ staple tổng hợp pha viscose',
    `Vải dệt thoi từ xơ staple tổng hợp, thành phần 65${PCT} polyester và 35${PCT} viscose`,
    `Vải dệt thoi từ xơ staple tái tạo, thành phần 80${PCT} xơ ngắn visco — 57,0${PCT} staple polyester và 43,0${PCT} filament polyester`,
    `Vải dệt thoi bằng sợi filament tái tạo, thành phần 53${PCT} Acetate, 47${PCT} Polyester`,
    'Vải dệt thoi từ bông pha xơ sợi tổng hợp',
    'Vải dệt thoi từ bông pha xơ staple tái tạo',
    'Sợi trộn từ xơ tổng hợp và bông',
    'Vải hỗn hợp xơ staple tổng hợp và len',
    'Sợi xơ tổng hợp kết hợp với sợi bông',
    'Synthetic filament yarn blended with cotton',
    'Synthetic/viscose blend woven fabric',
    'Artificial staple fiber mixed with wool',
    'Mix synthetic yarn with silk',
    'Synthetic staple yarn combined with cotton',
    'Vải dệt thoi sợi tổng hợp hoặc tái tạo',
    'Sợi nhân tạo tái tạo hay tổng hợp',
    'Synthetic or artificial filament yarn',
    'Synthetic/artificial staple fiber',
    'Vải không phải sợi tổng hợp',
    'Vải không phải là sợi filament tổng hợp',
    'Chưa phải xơ staple tái tạo',
    'Vải không làm từ sợi tổng hợp',
    'Vải không chứa xơ tái tạo',
    'Vải trừ loại vải dệt thoi từ sợi filament tổng hợp',
    'Vải có hoặc không làm từ sợi tổng hợp',
    'Vải đã hoặc chưa làm từ xơ tái tạo',
    'Sợi tổng hợp hoặc không',
    'Sợi tự nhiên hoặc tổng hợp',
    'Not synthetic filament yarn',
    'Not made of artificial staple fiber',
    'Without synthetic woven fabric',
    'Except synthetic staple fibre',
    'Excluding artificial filament yarn',
    'Other than synthetic yarn',
    'Whether or not synthetic filament yarn',
    'Non-synthetic woven fabric',
    'Non-artificial yarn',
    'Synthetic or natural fiber',
    'Natural or synthetic yarn',
    'Vải dệt thoi không dùng xơ tái tạo',
    'Sợi filament không sử dụng sợi tổng hợp',
    'Vải dệt thoi không được làm từ sợi tổng hợp',
    'Vải dệt thoi không được dệt từ xơ tái tạo',
    'Sợi không làm bằng sợi tổng hợp',
    'Sợi nhân tạo (trừ loại bằng sợi tổng hợp)',
    'Sợi không phải bằng xơ tái tạo',
    'Sợi không có thành phần sợi tổng hợp',
    'Vải không chứa thành phần sợi tổng hợp',
    'Yarn not of synthetic filament',
    'Fiber other than of artificial staple fiber',
    'Yarn whether or not of synthetic fiber',
    'Textile not containing artificial fiber',
    'Yarn free of synthetic fiber',
    'No synthetic fiber',
    'Not using synthetic yarn',
    'Sợi tự nhiên hoặc sợi tổng hợp',
    'Vải bông hoặc vải tổng hợp',
    'Vải từ bông hoặc từ sợi tái tạo',
    'Sợi tổng hợp hoặc từ bông',
    'Natural fiber or synthetic fiber',
    'Cotton yarn or synthetic yarn',
    'Synthetic yarn or yarn of cotton',
    'Dây cáp điện bọc sợi tổng hợp',
    'Dây cáp điện bọc sợi filament tổng hợp',
    'Ống cao su gia cường bọc sợi tổng hợp',
    'Ống cao su gia cường bằng sợi filament tổng hợp',
    'Cáp thép lõi sợi tổng hợp',
    'Vỏ bọc vải tổng hợp cho ghế ô tô',
    'Bàn chải lông sợi tổng hợp',
    'Synthetic filament brush',
    'Synthetic filament yarn brush',
    'Synthetic fiber core',
    'Synthetic yarn sheath',
    'Synthetic fabric jacket',
    'Synthetic fiber braiding',
  ].every((m) => !('NGUON_XO_NHAN_TAO' in dk(m).trangThai) && !bac(['5210', '5211', '5402', '5403', '5407', '5408', '5503', '5504', '5512', '5515', '5516'], m).includes('NGUON_XO_NHAN_TAO')));

// ── 5i2. #3346: Nối NGUON_XO_NHAN_TAO với Chú giải 1 Chương 54 (polyme tổng hợp vs tái tạo) ───────────────────
{
  const trucNguon = S.TRUC_TRANG_THAI.find((t) => t.ten === 'NGUON_XO_NHAN_TAO');
  const nguonSoiTruc = fs.readFileSync(path.resolve(process.cwd(), 'lib/tri-thuc/soi-truc.js'), 'utf8').replace(/\s+/g, ' ');
  const cgc54 = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'data/chu-giai-chuong.json'), 'utf8'))['54'].chuong.replace(/\s+/g, ' ');
  kiem('#3346 NGUON_XO_NHAN_TAO gọn không mang trường thừa canCu và trích nguyên văn đủ Chú giải 1 Chương 54 (gồm câu 54.04/54.05) khớp data/chu-giai-chuong.json',
    Boolean(trucNguon && !('canCu' in trucNguon))
    && nguonSoiTruc.includes('polyamit, polyeste, polyolefin hoặc polyurethan')
    && nguonSoiTruc.includes('cupram rayon (cupro) hoặc viscose rayon')
    && nguonSoiTruc.includes('axetat xenlulo hoặc alginat.')
    && nguonSoiTruc.includes('tái tạo: các loại xơ, sợi như định nghĩa ở (b). Dải và các dạng tương tự thuộc nhóm 54.04 hoặc 54.05 không được coi là xơ nhân tạo.')
    && cgc54.includes('tái tạo: các loại xơ, sợi như định nghĩa ở (b). Dải và các dạng tương tự thuộc nhóm 54.04 hoặc 54.05 không được coi là xơ nhân tạo.'));

  const caTongHop3346 = [
    'Vải địa kỹ thuật dệt thoi từ sợi dải PP, dạng cuộn khổ 4m, chưa may',
    'Vải địa kỹ thuật dệt PP dạng cuộn',
    'Vải địa kỹ thuật không dệt từ sợi PP',
    'Vải PP',
    'Vải dệt thoi bằng sợi nylon khổ 1m5',
    `Vải dệt thoi 100${PCT} polyester`,
    'Sợi nylon 66 chưa đóng gói bán lẻ',
    'Sợi acrylic kéo sợi',
    'Vải dệt thoi sợi polyamit 66',
    'Vải dệt thoi sợi polyamide',
    'Sợi PA6 chưa đóng gói bán lẻ',
    'Sợi PA66 độ bền cao',
    `Vải dệt thoi 100${PCT} PA`,
    'Vải dệt thoi từ sợi aramid chống cháy',
    'Sợi kevlar bện cường lực',
    'Vải dệt thoi sợi PET khổ 1m6',
    'Vải dệt thoi sợi PBT co giãn',
    'Vải dệt thoi sợi polyolefin dạng dải',
    'Vải dệt thoi từ sợi polypropylen',
    'Vải dệt thoi từ sợi polyetylen',
    'Vải không dệt từ sợi PE',
    'Sợi polyurethan đàn hồi chưa đóng gói bán lẻ',
    'Sợi đàn hồi PU kéo sợi',
    'Vải dệt kim sợi spandex',
    'Sợi elastane lycra 70D',
    'Vải dệt thoi xơ staple modacrylic',
    'Vải dệt thoi từ sợi PP, đóng gói túi PE',
    'Vải dệt thoi PP-woven khổ 1m5',
  ];
  const caTaiTao3346 = [
    'Vải viscose dệt thoi',
    'Vải dệt thoi viscose rayon',
    'Vải lyocell tencel',
    'Vải dệt thoi từ sợi cupram rayon',
    'Vải dệt thoi sợi cupro khổ 1m4',
    'Vải dệt thoi sợi rayon màu trắng',
    'Vải dệt thoi sợi axetat xenlulo',
    'Vải dệt thoi cellulose acetate',
    `Vải dệt thoi 100${PCT} acetate`,
    'Sợi alginat dùng trong ngành dệt',
    'Vải dệt từ sợi alginate y tế',
    'Vải dệt thoi sợi modal khổ 1m5',
    'Vải viscose dệt thoi, đóng gói túi PE',
    'Vải viscose dệt thoi, tráng phủ nhựa PU',
    'Vải viscose dệt thoi, tráng phủ 1 mặt nhựa PU',
  ];
  kiem('#3346 NGUON_XO_NHAN_TAO nhận đúng toàn bộ danh sách polyme tổng hợp (Chú giải 1a Ch.54), bác nhóm tái tạo và KHÔNG hỏi lại tổng hợp/tái tạo',
    caTongHop3346.every((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO === 'XO_TONG_HOP'
      && bac(['5404', '5405'], m) === '5405:NGUON_XO_NHAN_TAO'
      && !S.soiTruc(uv('5407', '5408'), m).cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO'))
    && ['Vải địa kỹ thuật dệt thoi từ sợi dải PP, dạng cuộn khổ 4m, chưa may', 'Vải địa kỹ thuật dệt PP dạng cuộn', 'Vải dệt thoi bằng sợi nylon khổ 1m5'].every((m) => bac(['5407', '5408'], m) === '5408:NGUON_XO_NHAN_TAO')
    && bac(['5512', '5516'], 'Vải dệt thoi xơ staple modacrylic') === '5516:NGUON_XO_NHAN_TAO',
    caTongHop3346.filter((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO !== 'XO_TONG_HOP' || bac(['5404', '5405'], m) !== '5405:NGUON_XO_NHAN_TAO').join(' | '));
  kiem('#3346 NGUON_XO_NHAN_TAO nhận đúng toàn bộ danh sách polyme tái tạo (Chú giải 1b Ch.54), bác nhóm tổng hợp và KHÔNG hỏi lại tổng hợp/tái tạo',
    caTaiTao3346.every((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO === 'XO_TAI_TAO'
      && bac(['5407', '5408'], m) === '5407:NGUON_XO_NHAN_TAO'
      && bac(['5512', '5516'], m) === '5512:NGUON_XO_NHAN_TAO'
      && !S.soiTruc(uv('5407', '5408'), m).cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO')),
    caTaiTao3346.filter((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO !== 'XO_TAI_TAO' || bac(['5407', '5408'], m) !== '5407:NGUON_XO_NHAN_TAO').join(' | '));

  const caGiuHoi3346 = [
    'Vải dệt thoi sợi nhân tạo',
    'Vải dệt thoi pha polyester và viscose',
    'Vải dệt thoi poly/rayon',
    'Vải nylon pha viscose',
    'Vải dệt thoi PP/viscose',
    'Vải dệt thoi polyester/rayon',
    `Vải dệt thoi thành phần 87${PCT} Acetate 13${PCT} Polyester`,
    'Vải dệt thoi không phải sợi PP',
    'Vải dệt thoi không làm từ polyester',
    'Vải dệt thoi không được dệt từ sợi PP',
    'Vải dệt thoi không chứa viscose',
    'Vải dệt thoi trừ loại từ nylon',
    'Vải dệt thoi có hoặc không có sợi spandex',
    'Vải dệt thoi sợi PP hoặc sợi bông',
    'Vải dệt thoi từ bông hoặc polyester',
    'Vải dệt thoi từ sợi PP, loại bằng PP hoặc bông',
    'Not polyester woven fabric',
    'Without viscose fiber',
    'Whether or not nylon yarn',
    'Non-nylon fabric',
    'Vải dệt thoi sợi nhân tạo, đóng gói túi PE',
    'Vải dệt thoi sợi nhân tạo, đóng bao PP',
  ];
  kiem('#3346 ca ngược (sợi nhân tạo chung, hàng pha hai loại xơ, phủ định / có hoặc không / hoặc, đóng gói túi PE/PP) vẫn hỏi NGUON_XO_NHAN_TAO và không bác nhóm',
    caGiuHoi3346.every((m) => !('NGUON_XO_NHAN_TAO' in dk(m).trangThai)
      && bac(['5407', '5408'], m) === ''
      && S.soiTruc(uv('5407', '5408'), m).cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO')),
    caGiuHoi3346.filter((m) => 'NGUON_XO_NHAN_TAO' in dk(m).trangThai).join(' | '));

  const caBayTuNgan3346 = [
    'APPLE',
    'TAPE',
    'TYPE',
    'PUMP',
    'PURE',
    'PANTS',
    'PACK',
    'CPU',
    'GPU',
    'PET food',
    'Vải dệt thoi dùng để đóng gói TAPE',
    'Vải dệt thoi làm quần PANTS',
    'Vải lọc cho máy PUMP',
    'Vải lót làm đệm PURE cotton',
    'Vải dệt thoi chịu áp suất 500 Pa',
    'Vải nỉ làm đệm cho pet',
    'Vải lót pet bed không thấm nước',
    'Vải dệt thoi mã PP khổ 1m5',
    'Vải dệt thoi PP-UT/2107 khổ 1m5',
    `Vải dệt thoi 100${PCT} cotton, PA-600 khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PA-110 khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PA-12A khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PA-66B khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PP-PE1 khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PP-PP200 khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PP-PA3 khổ 1m5`,
    `Vải dệt thoi 100${PCT} cotton, PP-PET99 khổ 1m5`,
    'Vải bông tráng phủ nhựa PE',
    'Vải bông tráng phủ 1 mặt nhựa PE',
    'Vải dệt thoi phủ lớp nhựa PU',
    'Máy dệt vải sợi polyester',
    'Bàn chải đánh răng bằng sợi nylon',
    'Bê tông cốt sợi PP',
    'Dây cáp dẫn điện có sợi tách nylon 1000D',
    'Giấy lọc xơ staple polyeste',
    'Ống cao su dẫn dầu có lớp vải polyester',
    'Thuốc tiêm đựng trong túi vải không dệt PP',
    'Dây cáp điện bọc sợi nylon',
    'Ống cao su gia cường bằng sợi polyester',
    'Cáp thép lõi sợi PP',
    'Bàn chải lông sợi nylon',
    'Thuốc kê đơn viên đặt chứa Dexamethasone acetate 0,5 mg',
    'Poly(axetat vinyl) không phải xơ tái tạo',
    'Vải không dệt tẩm poly(axetat)',
    'Bột natri alginat dùng trong thực phẩm',
    'Hạt nhựa PP nguyên sinh',
    'Tấm nhựa PE dày 2mm',
    'Màng nhựa PET trong suốt',
  ];
  kiem('#3346 khóa bẫy từ ngắn (APPLE/TAPE/TYPE/PUMP/PURE/PANTS/PACK/CPU/GPU/PET food/Pa áp suất/tráng nhựa/hóa chất) không khớp giả NGUON_XO_NHAN_TAO',
    caBayTuNgan3346.every((m) => !('NGUON_XO_NHAN_TAO' in dk(m).trangThai)
      && !bac(['5407', '5408', '5512', '5516'], m).includes('NGUON_XO_NHAN_TAO')),
    caBayTuNgan3346.filter((m) => 'NGUON_XO_NHAN_TAO' in dk(m).trangThai).join(' | '));

  // Kiểm đầu-cuối qua lapCacTruongHop cho các ca đề bài #3346
  for (const moTa of [
    'Vải địa kỹ thuật dệt thoi từ sợi dải PP, dạng cuộn khổ 4m, chưa may',
    'Vải địa kỹ thuật dệt PP dạng cuộn',
    'Vải dệt thoi bằng sợi nylon khổ 1m5',
    'Vải viscose dệt thoi',
  ]) {
    const r = await lapCacTruongHop(moTa);
    kiem(`#3346 lapCacTruongHop không hỏi thừa NGUON_XO_NHAN_TAO cho "${moTa}"`,
      !r.cauHoiTruc.some((c) => c.truc === 'NGUON_XO_NHAN_TAO'),
      JSON.stringify(r.cauHoiTruc));
  }
  for (const moTa of ['Vải dệt thoi pha polyester và viscose', 'Vải dệt thoi poly/rayon']) {
    const r = await lapCacTruongHop(moTa);
    kiem(`#3346 lapCacTruongHop vẫn giữ câu hỏi NGUON_XO_NHAN_TAO cho hàng pha "${moTa}"`,
      r.cauHoiTruc.some((c) => c.truc === 'NGUON_XO_NHAN_TAO'),
      JSON.stringify(r.cauHoiTruc));
  }

  // 1 quy tắc duy nhất: chỉ nhận 1 phía khi đúng 1 họ xơ nhân tạo (kèm xơ tự nhiên đã nhận ra) và không còn dấu hiệu thành phần khác
  const caPhaKhongPhanTram = [
    'Vải dệt thoi xơ staple nhân tạo và xơ staple polyester',
    'Vải lụa tơ nhân tạo dệt thoi in hoa, viền polyester',
    'Vải dệt thoi tơ nhân tạo có sợi spandex, khổ 1m5',
    'Vải dệt thoi mặt chính tơ nhân tạo, mặt sau polyester',
    'Vải dệt thoi xơ đậu nành và polyester',
    'Vải dệt thoi tơ nhân tạo + polyester',
    'Vải dệt thoi từ polyester, bông và xơ đậu nành',
    'Vải dệt thoi xơ đậu nành / sợi polyester',
    'Vải dệt thoi sợi polyester / xơ đậu nành',
    'Vải dệt thoi xơ đậu nành có spandex',
    'Vải dệt thoi bamboo có spandex',
    'Vải dệt thoi xơ đậu nành có thêm polyester',
    'Vải dệt thoi từ xơ đậu nành với polyester',
    'Vải dệt thoi từ polyester với xơ đậu nành',
    'Vải dệt thoi polyester có thêm xơ đậu nành',
    'Vải dệt thoi polyester có chứa bamboo',
    `Vải dệt thoi 96${PCT} polyester, 4${PCT} spandex`,
    'Vải dệt thoi viscose và modal',
    `Vải dệt thoi 100${PCT} PAN`,
    `Vải dệt thoi 100${PCT} CV`,
    `Vải dệt thoi 100${PCT} bamboo`,
  ];
  const caPhaQT = [
    'Vải dệt thoi 65 phần trăm PES, 35 phần trăm viscose',
    `Vải dệt thoi 65${PCT} PES, 35${PCT} viscose`,
    'Vải dệt thoi 65/35 PES/viscose',
    'Vải dệt thoi xenlulo tái sinh 70, polyester 30',
    `Vải dệt thoi 70${PCT} xenlulo tái sinh, 30${PCT} polyester`,
    'Vải dệt thoi sợi tơ nhân tạo 80, nylon 20',
    `Vải dệt thoi 80${PCT} sợi tơ nhân tạo, 20${PCT} nylon`,
    'Vải dệt thoi 80 phần trăm sợi tơ nhân tạo, 20 phần trăm nylon',
    'Vải dệt thoi bamboo 60, polyester 40',
    `Vải dệt thoi 60${PCT} bamboo, 40${PCT} polyester`,
  ];
  const caXoLaChuaLietKe = [
    'Vải dệt thoi xơ đậu nành 70, polyester 30',
    'Vải dệt thoi 60 phần trăm xơ protein sữa, 40 phần trăm nylon',
    'Vải dệt thoi 65/35 xơ đậu nành/polyester',
    `Vải dệt thoi 60${PCT} polyester`,
    `Vải dệt thoi 60${PCT} polyester, 20${PCT} bông`,
    'Vải dệt thoi 70 xơ đậu nành, 30 polyester',
    'Vải dệt thoi xơ đậu nành 70 - polyester 30',
    'Vải dệt thoi sợi nhân tạo 80, nylon 20',
    `Vải dệt thoi 100${PCT} polyester — giám định 70${PCT} xơ đậu nành, 30${PCT} polyester`,
    `Vải dệt thoi 65${PCT} PES, 35${PCT} CV`,
    `Vải dệt thoi 65${PCT} PAN, 35${PCT} viscose`,
    'Vải dệt thoi CV 70, polyester 30',
    'Vải dệt thoi sợi tre 60, nylon 40',
    // 3 lỗ hổng P1 từ kiểm toán độc lập: không dấu phẩy (<xơ lạ> 80% <polyme> 20%), trùng span tổng hợp/tái tạo trong a/b, và lụa/len/bông nhân tạo
    `Vải dệt thoi sợi tơ nhân tạo 80${PCT} nylon 20${PCT}`,
    `Vải dệt thoi xơ đậu nành 70${PCT} polyester 30${PCT}`,
    `Vải dệt thoi xơ đậu nành 70${PCT} polyester 30${PCT}, khổ 1m5`,
    `Vải dệt thoi đậu nành 65${PCT} polyester 35${PCT}`,
    `Vải dệt thoi, 70${PCT} polyester 30${PCT}`,
    'Vải dệt thoi từ sợi tổng hợp 65/35',
    'Vải dệt thoi 65/35 sợi tổng hợp/đậu nành',
    'Vải dệt thoi từ sợi tổng hợp polyester 65/35',
    'Vải dệt thoi từ sợi tái tạo 70/30',
    'Vải dệt thoi 70 sợi đậu nành, 30 sợi polyester',
    `Vải dệt thoi 80${PCT} lụa nhân tạo, 20${PCT} polyester`,
    'Vải dệt thoi lụa nhân tạo 80, polyester 20',
    `Vải dệt thoi 80${PCT} len nhân tạo, 20${PCT} polyester`,
    `Vải dệt thoi 80${PCT} bông nhân tạo, 20${PCT} nylon`,
  ];
  kiem('#3346 quy tắc duy nhất chặn đủ 6 ca hàng pha không phần trăm, 4 ca QT, xơ lạ chưa liệt kê và đa họ polyme qua soiTruc: không bác nhóm trên NGUON_XO_NHAN_TAO, luôn hỏi NGUON_XO_NHAN_TAO',
    [...caPhaKhongPhanTram, ...caPhaQT, ...caXoLaChuaLietKe].every((m) => !('NGUON_XO_NHAN_TAO' in dk(m).trangThai)
      && !bac(['5407', '5408', '5512', '5513', '5514', '5515', '5516'], m).includes('NGUON_XO_NHAN_TAO')
      && bac(['5512', '5513', '5514', '5515', '5516'], m) === ''
      && S.soiTruc(uv('5407', '5408', '5512', '5515', '5516'), m).cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO')),
    [...caPhaKhongPhanTram, ...caPhaQT, ...caXoLaChuaLietKe].filter((m) => 'NGUON_XO_NHAN_TAO' in dk(m).trangThai || bac(['5512', '5513', '5514', '5515', '5516'], m) !== '').join(' | '));
  for (const moTa of [
    'Vải dệt thoi xơ staple nhân tạo và xơ staple polyester',
    'Vải lụa tơ nhân tạo dệt thoi in hoa, viền polyester',
    'Vải dệt thoi tơ nhân tạo có sợi spandex, khổ 1m5',
    'Vải dệt thoi mặt chính tơ nhân tạo, mặt sau polyester',
    'Vải dệt thoi xơ đậu nành và polyester',
    'Vải dệt thoi tơ nhân tạo + polyester',
    'Vải dệt thoi 65 phần trăm PES, 35 phần trăm viscose',
    `Vải dệt thoi 65${PCT} PES, 35${PCT} viscose`,
    'Vải dệt thoi xenlulo tái sinh 70, polyester 30',
    'Vải dệt thoi sợi tơ nhân tạo 80, nylon 20',
    'Vải dệt thoi bamboo 60, polyester 40',
    'Vải dệt thoi xơ đậu nành 70, polyester 30',
    'Vải dệt thoi 60 phần trăm xơ protein sữa, 40 phần trăm nylon',
  ]) {
    const r = await lapCacTruongHop(moTa);
    const bacNguon = r.biBac.filter((x) => x.truc === 'NGUON_XO_NHAN_TAO');
    kiem(`#3346 lapCacTruongHop không bác nhầm nhóm trên trục NGUON_XO_NHAN_TAO cho "${moTa}"`,
      bacNguon.length === 0,
      `bac=${bacNguon.map((x) => x.ma4).join(',')} hoi=${r.cauHoiTruc.map((c) => c.truc).join(',')}`);
  }

  const caDoiChungTongHop = [
    `Vải dệt thoi 65${PCT} polyester, 35${PCT} bông`,
    'Vải dệt thoi 65 phần trăm polyester, 35 phần trăm bông',
    `Vải dệt thoi 70${PCT} polyester và 30${PCT} bông`,
    `Vải dệt thoi polyester 70${PCT} bông 30${PCT}`,
    `Vải dệt thoi 70${PCT} polyester 30${PCT} bông`,
    `Vải dệt thoi 80${PCT} lụa tơ tằm, 20${PCT} polyester`,
    'Vải dệt thoi polyester 65, bông 35',
    'Vải dệt thoi màu đen 65 polyester, 35 bông',
    `Vải dệt thoi 65${PCT} polyester - 35${PCT} bông`,
    'Vải dệt thoi 65/35 polyester/bông',
    'Vải dệt thoi 65/35 nylon/bông',
    `Vải dệt thoi 100${PCT} PES`,
    'Vải dệt thoi 100 phần trăm PES',
    `Vải dệt thoi 65${PCT} PES, 35${PCT} cotton`,
    `Vải dệt thoi có tỷ trọng sợi filament polyester từ 85${PCT} trở lên`,
    `Vải dệt thoi sợi filament polyeste không dún >85${PCT}`,
    'Vải dệt thoi sợi polyester 150D/48F',
    'Vải dệt thoi polyester có màu trắng',
    'Vải dệt thoi polyester có độ bền cao',
    'Vải dệt thoi bằng sợi bông có spandex',
    'Vải dệt thoi từ polyester với bông',
  ];
  const caDoiChungTaiTao = [
    'Vải dệt thoi xenlulo tái sinh',
    `Vải dệt thoi 100${PCT} regenerated cellulose`,
    `Vải dệt thoi 70${PCT} viscose, 30${PCT} bông`,
  ];
  kiem('#3346 ca đối chứng (65/35 tổng hợp + xơ tự nhiên, ngưỡng từ 85 trở lên, 100 PES, xenlulo tái sinh) nhận đúng phía',
    caDoiChungTongHop.every((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO === 'XO_TONG_HOP' && bac(['5407', '5408'], m) === '5408:NGUON_XO_NHAN_TAO')
    && caDoiChungTaiTao.every((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO === 'XO_TAI_TAO' && bac(['5407', '5408'], m) === '5407:NGUON_XO_NHAN_TAO'),
    `thFail=${caDoiChungTongHop.filter((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO !== 'XO_TONG_HOP').join(' | ')} ; ttFail=${caDoiChungTaiTao.filter((m) => dk(m).trangThai.NGUON_XO_NHAN_TAO !== 'XO_TAI_TAO').join(' | ')}`);
  {
    const nhomCoDinh = uv('5407', '5408', '5512', '5513', '5514', '5515', '5516');
    const rPb = S.soiTruc(nhomCoDinh, `Vải dệt thoi 65${PCT} polyester, 35${PCT} bông`);
    const rPes = S.soiTruc(nhomCoDinh, `Vải dệt thoi 100${PCT} PES`);
    const rXl = S.soiTruc(nhomCoDinh, 'Vải dệt thoi xenlulo tái sinh');
    const maBac = (r) => r.biBac.filter((x) => x.truc === 'NGUON_XO_NHAN_TAO').map((x) => x.ma4).sort().join(',');
    kiem('#3346 soiTruc với danh sách nhóm cố định 5407/5408/5512-5516: 65 polyester/35 bông & 100 PES bác 5408,5516; xenlulo tái sinh bác 5407,5512-5515, không hỏi thừa',
      !rPb.cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO') && maBac(rPb) === '5408,5516'
      && !rPes.cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO') && maBac(rPes) === '5408,5516'
      && !rXl.cauHoi.some((c) => c.truc === 'NGUON_XO_NHAN_TAO') && maBac(rXl) === '5407,5512,5513,5514,5515',
      `pb=${maBac(rPb)} | pes=${maBac(rPes)} | xl=${maBac(rXl)}`);
  }

  const caBayKyHieuMoi = [
    'Camera PTZ pan/tilt bọc vải',
    'Vải dệt thoi dùng cho pan/tilt',
    'Chảo chống dính frying pan kèm túi vải',
    'Vải lót cho frying pan',
    'Vít đầu tròn pan head kèm vòng đệm vải',
    'Vải dệt thoi may cổ áo peter pan',
    'Chất làm đều màu, sử dụng trong công nghiệp dệt nhuộm. Tên thương mại CP PAN',
    'Ống địa kỹ thuật vải dệt thoi tham khảo CV số 1008/2020',
    'Vải dệt thoi nhập khẩu theo CV 901/TCHQ',
    'Vải bọc khớp CV joint ô tô',
    'Vải dệt thoi mã PES-100 khổ 1m5',
    'Vải dệt thoi mã PAN-200 khổ 1m5',
    'Vải dệt thoi mã CV-300 khổ 1m5',
    'Túi vải đựng than tre (bamboo charcoal)',
    'Vải viền chiếu bamboo mat',
    'Đũa tre bamboo sticks',
    'Màng xenlulo tái sinh (cellophane)',
    'Con lăn bọc cao su tổng hợp',
    'Băng keo hai mặt DS512H lớp keo dính bằng Solvent Acrylic lớp nền vải không dệt',
  ];
  kiem('#3346 khóa bẫy từ ngắn/phi-dệt (pan/tilt, frying pan, công văn CV, bamboo phi-dệt, băng keo, con lăn) không khớp giả NGUON_XO_NHAN_TAO',
    caBayKyHieuMoi.every((m) => !('NGUON_XO_NHAN_TAO' in dk(m).trangThai) && !bac(['5407', '5408', '5512', '5516'], m).includes('NGUON_XO_NHAN_TAO')),
    caBayKyHieuMoi.filter((m) => 'NGUON_XO_NHAN_TAO' in dk(m).trangThai).join(' | '));

  // Rà soát trục liên quan: TY_TRONG_XO_STAPLE_TONG_HOP (Chú giải 1a Ch.54) và KIEU_DET (dệt kim hoặc móc / bằng vải móc / crocheted)
  kiem('#3346 đồng bộ TY_TRONG_XO_STAPLE_TONG_HOP (staple PP/polyamit/polyetylen/PES) và KIEU_DET (dệt kim hoặc móc / bằng vải móc / crocheted, tự giữ DET_THOI cho 58.06 không cần chặn tên hàng)',
    bac(['5512', '5513', '5514'], `Vải dệt thoi 100${PCT} xơ staple PP`) === '5513:TY_TRONG_XO_STAPLE_TONG_HOP,5514:TY_TRONG_XO_STAPLE_TONG_HOP'
    && bac(['5512', '5513', '5514'], `Vải dệt thoi 80${PCT} staple polyamit, 20${PCT} bông`) === '5512:TY_TRONG_XO_STAPLE_TONG_HOP'
    && bac(['5512', '5513', '5514'], `Vải dệt thoi 90${PCT} xơ staple polyetylen`) === '5513:TY_TRONG_XO_STAPLE_TONG_HOP,5514:TY_TRONG_XO_STAPLE_TONG_HOP'
    && bac(['5512', '5513', '5514'], `Vải dệt thoi 100${PCT} xơ staple PES`) === '5513:TY_TRONG_XO_STAPLE_TONG_HOP,5514:TY_TRONG_XO_STAPLE_TONG_HOP'
    && dk('Vải dệt kim hoặc móc từ sợi bông').trangThai.KIEU_DET === 'DET_KIM'
    && dk('Vải bằng vải móc từ sợi bông').trangThai.KIEU_DET === 'DET_KIM'
    && dk('Crocheted cotton fabric').trangThai.KIEU_DET === 'DET_KIM'
    && !('KIEU_DET' in dk('Áo khoác ngoài không dệt kim').trangThai)
    && !('KIEU_DET' in dk('Áo khoác ngoài không dệt kim hoặc móc').trangThai)
    && !('KIEU_DET' in dk('Máy dệt kim tự động').trangThai)
    && dk(`Dải băng dệt móc của nhám dính được sản xuất từ nguyên liệu 100${PCT} Nylon — Vải dệt thoi có tạo vòng lông`).trangThai.KIEU_DET === 'DET_THOI');
}

// ── 5j. Mở rộng DONG_GOI_THUOC (30.03 vs 30.04) và TRANG_GIAY_VO_CO (48.04/48.05/48.07 vs 48.10) (#2989) ───────
const nhomPhuThuocBieu = dsMa4.filter((m) => 'DONG_GOI_THUOC' in rb(m).trangThai);
const nhomPhuThuocHsTree = dsMa4Khong98.filter((m) => 'DONG_GOI_THUOC' in rbHsTree(m).trangThai);
kiem('DONG_GOI_THUOC phủ chính xác 2/2 nhóm thuốc Ch.30 (30.03 CHUA_CHIA_LIEU_BAN_LE, 30.04 DA_CHIA_LIEU_BAN_LE) trên cả 1.269 nhóm bieu và 1.228 nhóm hsTree, không rò sang 30.05/30.06/38.08/21.06/23.09',
  nhomPhuThuocBieu.join(',') === '3003,3004'
  && nhomPhuThuocHsTree.join(',') === '3003,3004'
  && tt('3003', 'DONG_GOI_THUOC') === 'CHUA_CHIA_LIEU_BAN_LE'
  && tt('3004', 'DONG_GOI_THUOC') === 'DA_CHIA_LIEU_BAN_LE'
  && ttHsTree('3003', 'DONG_GOI_THUOC') === 'CHUA_CHIA_LIEU_BAN_LE'
  && ttHsTree('3004', 'DONG_GOI_THUOC') === 'DA_CHIA_LIEU_BAN_LE'
  && ['3001', '3002', '3005', '3006', '3212', '3808', '2106', '2309', '5205', '5207', '9850'].every((m) => tt(m, 'DONG_GOI_THUOC') === ''),
  `bieu=${nhomPhuThuocBieu.join(',')} | hsTree=${nhomPhuThuocHsTree.join(',')}`);
kiem('DONG_GOI_THUOC tôn trọng khongRang cho "đã hoặc chưa đóng gói theo liều lượng" và luatBo cho "chưa đóng gói theo liều lượng"',
  !('DONG_GOI_THUOC' in S.rangBuocCuaNhom('Thuốc dùng cho phòng bệnh, đã hoặc chưa đóng gói theo liều lượng').trangThai)
  && !('DONG_GOI_THUOC' in S.rangBuocCuaNhom('Thuốc dùng cho chữa bệnh, có hoặc không đóng gói để bán lẻ').trangThai));
kiem('DONG_GOI_THUOC đọc rõ dữ kiện VI/EN, bác đúng 30.03 vs 30.04 (kể cả luật De Morgan: viên nén đóng thùng xá chưa bán lẻ vẫn là 30.04) và sinh câu hỏi khi thiếu',
  [
    'Nguyên liệu sản xuất thuốc thú y, chưa được đóng gói theo liều lượng',
    'Thuốc bột gồm hai hoạt chất đã pha trộn, chưa đóng gói theo liều lượng',
    'Thuốc thú y dạng bột chưa chia liều, chưa đóng gói bán lẻ',
    'Thuốc thú y chưa phân liều đóng bao 25 kg',
    'Thuốc (trừ các mặt hàng thuộc nhóm 30.02), chưa được đóng gói theo liều lượng hoặc làm thành hình dạng nhất định hoặc đóng gói để bán lẻ',
    'Medicament not put up in measured doses',
    'Medicament not put up in measured doses or in forms or packings for retail sale',
    'Pharmaceutical preparation in unmeasured doses',
    'Medicine not in dosage form',
  ].every((m) => dk(m).trangThai.DONG_GOI_THUOC === 'CHUA_CHIA_LIEU_BAN_LE' && bac(['3003', '3004', '3005'], m) === '3004:DONG_GOI_THUOC')
  && [
    'Thuốc kháng sinh đã được đóng gói theo liều lượng',
    'Thuốc nhỏ tai, dạng lỏng, đã đóng gói bán lẻ trong lọ thủy tinh 10ml',
    'Thuốc ho đóng gói để bán lẻ',
    'Thuốc Rodogyl, mỗi viên nén bao phim chứa Spiramycin 750000 IU',
    'Thuốc dạng viên nén bao phim điều trị tăng huyết áp',
    'Thuốc viên nén đóng thùng xá, chưa đóng gói để bán lẻ',
    'Tân dược Duodart, viên nang cứng, mỗi viên nang chứa 0,5 mg Dutasteride',
    'Thuốc kê đơn Nokomide 40, viên nang mềm gelatin',
    'Thuốc thú y chứa Amoxycillin, dạng huyễn dịch tiêm, đóng gói 100ml/chai',
    'Thuốc kê đơn dạng hỗn dịch tiêm khớp',
    'Thuốc thú y chứa kháng sinh Tylosin, dạng dung dịch tiêm',
    'Thuốc chống huyết khối trong bơm tiêm đóng sẵn 0,4ml',
    'Mỗi ống tiêm đóng sẵn 40mg/2ml chứa dung dịch vô trùng',
    'Thuốc gây tê đóng trong ống tiêm 2ml',
    'Thuốc giảm đau dạng miếng dán hấp thụ qua da',
    'Fentanyl transdermal patch 25 mcg/h',
    'Medicament put up in measured doses',
    'Medicament put up in measured doses or packed for retail sale',
    'Pharmaceutical product packed for retail sale',
    'Medicine put up for retail sale',
  ].every((m) => dk(m).trangThai.DONG_GOI_THUOC === 'DA_CHIA_LIEU_BAN_LE' && bac(['3003', '3004', '3005'], m) === '3003:DONG_GOI_THUOC')
  && S.soiTruc(uv('3003', '3004'), 'Thuốc thú y chứa kháng sinh dạng bột').cauHoi.some((c) => c.truc === 'DONG_GOI_THUOC'));
kiem('DONG_GOI_THUOC chặn sạch ca De Morgan ("chưa đóng gói bán lẻ" đứng riêng), hai phía, câu hai chiều, phủ định/loại trừ, hàng ngoài thuốc và máy móc',
  [
    'Thuốc thú y chưa đóng gói bán lẻ',
    'Thuốc thú y chưa đóng gói để bán lẻ',
    'Thuốc dạng bột không đóng gói bán lẻ',
    'Thuốc thú y đóng gói bao 25 kg dạng bột',
    'Medicament not put up for retail sale',
    'Medicament not put up in forms or packings for retail sale',
    'Medicament not packed for retail sale',
    'Thuốc chưa đóng gói theo liều lượng — dạng viên nén bao phim',
    'Thuốc chưa chia liều, đã đóng gói bán lẻ',
    'Thuốc đã hoặc chưa đóng gói theo liều lượng',
    'Thuốc có hoặc không đóng gói để bán lẻ',
    'Thuốc đã đóng gói theo liều lượng hoặc chưa',
    'Thuốc chưa chia liều hay đã chia liều',
    'Thuốc không phải đã đóng gói theo liều lượng',
    'Thuốc không phải dạng đóng gói bán lẻ',
    'Thuốc không phải viên nén bao phim',
    'Thuốc trừ dạng viên nang mềm',
    'Thuốc trừ loại đã đóng gói theo liều lượng',
    'Medicament whether or not put up in measured doses',
    'Except medicaments put up in measured doses',
    'Other than medicaments packed for retail sale',
    'Excluding medicines put up for retail sale',
    'Medicament put up in measured doses or not',
    'Sợi bông đã đóng gói để bán lẻ',
    'Bông gạc y tế đã đóng gói để bán lẻ',
    'Thuốc trừ sâu đã đóng gói để bán lẻ',
    'Thuốc diệt cỏ đóng gói để bán lẻ',
    'Thuốc lá điếu đóng gói để bán lẻ',
    'Thuốc nhuộm đã đóng gói để bán lẻ',
    'Viên nén gỗ mùn cưa dùng làm nhiên liệu',
    'Viên nén phân bón hữu cơ NPK',
    'Ống tiêm bằng nhựa vô trùng dùng một lần không kèm thuốc',
    'Máy ép viên nén bao phim tự động',
    'Máy đóng gói thuốc theo liều lượng',
    'Hỗn hợp hoạt chất làm nguyên liệu sản xuất thuốc viên nén',
    'Nguyên liệu sản xuất thuốc dạng viên nén bao phim',
    'Bột hỗn hợp dược chất dùng sản xuất thuốc viên nén',
    'Được sử dụng trong các sản phẩm ở các dạng viên nang cứng, viên nén',
    'Tá dược dập thẳng dùng sản xuất thuốc viên nén',
    'Không phải dạng thuốc đóng gói để bán lẻ',
    'Không phải loại thuốc viên nén',
    'Thuốc trừ loại thuốc đã đóng gói để bán lẻ',
    'Thuốc thú y dạng bột không dùng dạng dung dịch tiêm',
    'Thuốc thú y dạng bột không ở dạng viên nén',
    'Thuốc thử chẩn đoán đã đóng gói bán lẻ',
    'Thuốc xịt muỗi đóng gói để bán lẻ',
    'Thuốc sát trùng bề mặt đã đóng gói bán lẻ',
    'Thuốc khử trùng chuồng trại đóng gói để bán lẻ',
    'Thuốc hàn đóng gói để bán lẻ',
    'Thuốc kích thích sinh trưởng cây trồng đóng gói để bán lẻ',
    'Thuốc pháo đóng gói bán lẻ',
  ].every((m) => !('DONG_GOI_THUOC' in dk(m).trangThai) && bac(['3003', '3004'], m) === ''));

const KY_VONG_KHONG_TRANG_GIAY = ['4804', '4805', '4807'];
const nhomPhuGiayBieu = dsMa4.filter((m) => 'TRANG_GIAY_VO_CO' in rb(m).trangThai);
const nhomPhuGiayHsTree = dsMa4Khong98.filter((m) => 'TRANG_GIAY_VO_CO' in rbHsTree(m).trangThai);
kiem('TRANG_GIAY_VO_CO phủ chính xác 4/4 nhóm Ch.48 (48.04, 48.05, 48.07 KHONG_TRANG_GIAY; 48.10 DA_TRANG_VO_CO) trên 1.269 bieu và 1.228 hsTree; giữ 48.02, 48.09, 48.11, 37.04 không ràng',
  nhomPhuGiayBieu.join(',') === '4804,4805,4807,4810'
  && nhomPhuGiayHsTree.join(',') === '4804,4805,4807,4810'
  && KY_VONG_KHONG_TRANG_GIAY.every((m) => tt(m, 'TRANG_GIAY_VO_CO') === 'KHONG_TRANG_GIAY' && ttHsTree(m, 'TRANG_GIAY_VO_CO') === 'KHONG_TRANG_GIAY')
  && tt('4810', 'TRANG_GIAY_VO_CO') === 'DA_TRANG_VO_CO'
  && ttHsTree('4810', 'TRANG_GIAY_VO_CO') === 'DA_TRANG_VO_CO'
  && ['4801', '4802', '4803', '4806', '4808', '4809', '4811', '4823', '3704', '3401', '3405', '7005'].every((m) => tt(m, 'TRANG_GIAY_VO_CO') === ''),
  `bieu=${nhomPhuGiayBieu.join(',')} | hsTree=${nhomPhuGiayHsTree.join(',')}`);
kiem('TRANG_GIAY_VO_CO tôn trọng khongRang cho "đã hoặc chưa tráng" và không bị đánh rơi bởi "có hoặc không có chất kết dính" của 48.10 hay "đã hoặc chưa được gia cố" của 48.07',
  !('TRANG_GIAY_VO_CO' in S.rangBuocCuaNhom('Giấy và bìa, đã hoặc chưa tráng bằng cao lanh').trangThai)
  && !('TRANG_GIAY_VO_CO' in S.rangBuocCuaNhom('Giấy và bìa, có hoặc không tráng phủ bề mặt').trangThai));
kiem('TRANG_GIAY_VO_CO đọc rõ dữ kiện VI/EN, bác đúng 48.04/48.05/48.07 vs 48.10, giữ nguyên 48.02/48.11 và sinh câu hỏi khi thiếu',
  [
    'Giấy kraft chưa tẩy trắng, chưa tráng phủ, dạng cuộn',
    'Giấy và bìa không tráng khác, định lượng 181 g/m2',
    'Giấy A4 làm từ bột giấy hóa cơ tẩy trắng, chưa được thấm tẩm, chưa tráng phủ bề mặt',
    'Giấy rập nổi làm từ bột hóa, chưa thấm tẩm, tráng phủ, dạng cuộn',
    'Giấy chưa ngâm tẩm hay tráng phủ, định lượng 45 g/m2',
    'Uncoated kraft paper in rolls 120gsm',
    'Non-coated printing paperboard',
    'Kraft paperboard, not coated',
  ].every((m) => dk(m).trangThai.TRANG_GIAY_VO_CO === 'KHONG_TRANG_GIAY' && bac(['4802', '4804', '4805', '4807', '4810', '4811'], m) === '4810:TRANG_GIAY_VO_CO')
  && [
    'Giấy kraft đã tráng phủ hai mặt bằng hợp chất vô cơ',
    'Giấy krafit đã tráng vô cơ một mặt bằng canxi carbonat',
    'Bìa giấy tráng phủ cao lanh hai mặt dùng để in',
    'Các tông hai lớp có một mặt được tráng phủ chất vô cơ',
    'Giấy đã được tráng một hoặc cả hai mặt bằng cao lanh',
    'Giấy đã tráng phủ lớp cao lanh một mặt',
    'Kaolin-coated paperboard 250gsm',
    'Clay-coated duplex board in sheets',
    'Inorganic-coated kraft paper',
    'Paperboard coated on both sides with China clay',
    'Paper coated with calcium carbonate',
  ].every((m) => dk(m).trangThai.TRANG_GIAY_VO_CO === 'DA_TRANG_VO_CO' && bac(['4802', '4804', '4805', '4807', '4810', '4811'], m) === '4804:TRANG_GIAY_VO_CO,4805:TRANG_GIAY_VO_CO,4807:TRANG_GIAY_VO_CO')
  && S.soiTruc(uv('4804', '4805', '4810'), 'Giấy và bìa dạng cuộn 150 g/m2').cauHoi.some((c) => c.truc === 'TRANG_GIAY_VO_CO'));
kiem('TRANG_GIAY_VO_CO chặn sạch tranh chấp khai không tráng - giám định đã tráng (TB-TCHQ 864/3262), câu hai chiều, phủ định/loại trừ, tráng nhựa/keo/hữu cơ 48.11 và hàng ngoài giấy',
  [
    'Giấy kraft không tráng — kết quả giám định hải quan: giấy đã tráng phủ chất vô cơ',
    'Giấy tráng hai mặt (192mm x 1080m) — Giấy từ bột giấy hóa học, chưa tráng phủ, chưa in',
    'Giấy kraft một mặt tráng phủ vô cơ — Giấy kraft đã tẩy trắng, không tráng phủ',
    'Uncoated kraft paper — clay-coated paperboard',
    'Giấy kraft không tráng, mặt ngoài đã tráng phủ',
    'Giấy và bìa đã hoặc chưa tráng phủ',
    'Giấy có hoặc không tráng cao lanh',
    'Giấy đã tráng hoặc chưa tráng',
    'Giấy không tráng hay đã tráng',
    'Giấy tráng phủ hoặc không',
    'Paper coated or uncoated',
    'Paperboard uncoated or coated',
    'Paper whether or not coated',
    'Giấy không phải loại đã tráng phủ',
    'Giấy không phải giấy không tráng',
    'Giấy không phải tráng cao lanh',
    'Giấy trừ loại giấy đã tráng vô cơ',
    'Giấy trừ giấy kraft không tráng',
    'Paper except coated paper',
    'Other than uncoated kraft paper',
    'Excluding clay-coated board',
    'Giấy kraft tráng phủ nhựa PE một mặt',
    'Giấy đã tráng phủ lớp keo polyacrylate tự dính',
    'Giấy phức hợp tráng phủ nhôm mặt trong',
    'Tấm giấy kraft cách điện một mặt tráng phủ lớp hữu cơ',
    'Giấy đã tráng phủ bóng, hàm lượng bột giấy lớn hơn 10',
    'Thép cuộn cán nguội không tráng kẽm kèm giấy chứng nhận CO',
    'Vải dệt thoi không tráng phủ, đóng gói thùng carton',
    'Sản phẩm không dệt từ bột giấy tẩy trắng, bề mặt chưa ngâm tẩm hay tráng phủ',
    'Tấm, phim, giấy, bìa để tạo ảnh, đã phơi sáng nhưng chưa tráng',
    'Giấy tráng ảnh đã phơi sáng chưa tráng',
    'Bánh tráng gạo chưa tráng mè',
    'Máy tráng phủ cao lanh cho giấy cuộn',
    'Kraft paper, not kaolin-coated',
    'Paperboard, not clay-coated',
    'Kraft paper without inorganic-coated surface',
    'Giấy kraft không có lớp tráng phủ chất vô cơ',
    'Giấy kraft không qua tráng phủ cao lanh',
    'Giấy kraft không dùng lớp tráng cao lanh',
    'Giấy bìa không tráng nhựa PE',
    'Giấy bìa phủ lớp cao lanh, không tráng nhựa PE',
    'Giấy in màu không tráng sáp',
    'Paper not coated with plastic',
    'Paper not coated with wax',
    'Giấy bìa một mặt phủ cao lanh, mặt sau không tráng',
    'Giấy nhám tráng chất vô cơ trên nền giấy kraft',
    'Chảo nhôm không tráng men đóng hộp giấy kraft',
    'Thép cuộn không tráng phủ, bọc giấy kraft chống ẩm',
  ].every((m) => !('TRANG_GIAY_VO_CO' in dk(m).trangThai) && bac(['4804', '4805', '4807', '4810', '4811'], m) === ''));

/**
 * Chịu tải 20.000 ký tự: xong trong 20 ms, hoặc chậm hơn thì phải dưới 100 ms VÀ chậm đều theo độ dài. Chuỗi dài gấp 4 mà lâu quá 6 lần
 * là regex rã nhánh (bậc hai lâu gấp 16). Mốc 20 ms đơn độc từng làm CI đỏ oan (22 tới 29 ms) ở các PR không đụng tệp này, vì máy kiểm chậm.
 */
function kiemChiuTai20k(cacNhom, cacTruc, nhan, mau) {
  const nhanhNhat = (dai, tran) => {
    const chuoi = mau.repeat(Math.ceil(dai / mau.length)).slice(0, dai);
    let ms = Infinity;
    for (let lan = 0; lan < 5 && ms > tran; lan += 1) {
      const t0 = performance.now();
      for (const truc of cacTruc) {
        if (typeof truc.moHo === 'function') truc.moHo(chuoi);
        if (truc.khongRang) truc.khongRang.test(chuoi);
        for (const tt of Object.values(truc.trangThai)) {
          tt.hang.test(chuoi);
          tt.luat.test(chuoi);
          if (tt.luatBo) tt.luatBo.test(chuoi);
        }
      }
      S.duKienCuaHang(chuoi);
      S.soiTruc(cacNhom, chuoi);
      ms = Math.min(ms, performance.now() - t0);
    }
    return ms;
  };
  const dai20k = nhanhNhat(20000, 20);
  const dai5k = dai20k <= 20 ? null : nhanhNhat(5000, 0);
  kiem(`stress ReDoS 20.000 ký tự (${nhan}) <= 20 ms hoặc tăng đều`, dai5k === null || (dai20k < 100 && dai20k <= 6 * dai5k), `20.000: ${dai20k.toFixed(2)} ms; 5.000: ${dai5k?.toFixed(2)} ms`);
}

// ── 5k. Kiểm stress ReDoS 20.000 ký tự <= 20 ms riêng cho DONG_GOI_THUOC và TRANG_GIAY_VO_CO (quy tắc 6b) ──────
const uv3048 = uv('3003', '3004', '4804', '4805', '4807', '4810');
const haiTrucMoi = S.TRUC_TRANG_THAI.filter((t) => t.ten === 'DONG_GOI_THUOC' || t.ten === 'TRANG_GIAY_VO_CO');
S.duKienCuaHang('thuốc chưa đóng gói theo liều lượng giấy tráng phủ cao lanh');
S.soiTruc(uv3048, 'thuốc chưa đóng gói theo liều lượng giấy tráng phủ cao lanh');
for (const [nhan, mau] of [
  ['thuốc lặp', 'thuốc '],
  ['thuốc chưa chia liều lặp', 'thuốc chưa được đóng gói theo liều lượng '],
  ['phủ định thuốc lặp', 'không phải dạng thuốc đã đóng gói để bán lẻ '],
  ['medicament lặp', 'medicament pharmaceutical '],
  ['viên nén lặp', 'mỗi viên nén bao phim '],
  ['giấy lặp', 'giấy '],
  ['giấy bìa kraft lặp', 'giấy bìa kraft '],
  ['giấy tráng lặp', 'giấy tráng phủ một mặt '],
  ['phủ định giấy lặp', 'không phải giấy và bìa đã được tráng phủ '],
  ['coated/uncoated lặp', 'uncoated non-coated paperboard coated or '],
  ['nguyên liệu thuốc lặp', 'nguyên liệu sản xuất thuốc viên nén không phải dạng thuốc '],
  ['phủ định tráng vô cơ lặp', 'giấy kraft không có lớp tráng phủ chất vô cơ not kaolin-coated '],
]) kiemChiuTai20k(uv3048, haiTrucMoi, nhan, mau);

// ── 5l. Mở rộng LUU_HOA_CAO_SU (Ch.40) và THUOC_DA (Ch.41) (#2989) ─────────────────────────────────────────────
const KY_VONG_CHUA_LUU_HOA = ['4005', '4006'];
const KY_VONG_DA_LUU_HOA = ['4007', '4008', '4009', '4010', '4014', '4015', '4016'];
const KY_VONG_LUU_HOA = [...KY_VONG_CHUA_LUU_HOA, ...KY_VONG_DA_LUU_HOA].sort();
const nhomPhuLuuHoaBieu = dsMa4.filter((m) => 'LUU_HOA_CAO_SU' in rb(m).trangThai);
const nhomPhuLuuHoaHsTree = dsMa4Khong98.filter((m) => 'LUU_HOA_CAO_SU' in rbHsTree(m).trangThai);
kiem('LUU_HOA_CAO_SU phủ chính xác 9/9 nhóm Ch.40 (40.05–40.06 CHUA_LUU_HOA; 40.07–40.10, 40.14–40.16 DA_LUU_HOA) trên 1.269 bieu và 1.228 hsTree; giữ 40.01–40.04, 40.11–40.13, 40.17 và nhóm ngoài Ch.40 không ràng',
  nhomPhuLuuHoaBieu.join(',') === KY_VONG_LUU_HOA.join(',')
  && nhomPhuLuuHoaHsTree.join(',') === KY_VONG_LUU_HOA.join(',')
  && KY_VONG_CHUA_LUU_HOA.every((m) => tt(m, 'LUU_HOA_CAO_SU') === 'CHUA_LUU_HOA' && ttHsTree(m, 'LUU_HOA_CAO_SU') === 'CHUA_LUU_HOA')
  && KY_VONG_DA_LUU_HOA.every((m) => tt(m, 'LUU_HOA_CAO_SU') === 'DA_LUU_HOA' && ttHsTree(m, 'LUU_HOA_CAO_SU') === 'DA_LUU_HOA')
  && ['4001', '4002', '4003', '4004', '4011', '4012', '4013', '4017', '3812', '4202'].every((m) => tt(m, 'LUU_HOA_CAO_SU') === '' && ttHsTree(m, 'LUU_HOA_CAO_SU') === ''),
  `bieu=${nhomPhuLuuHoaBieu.join(',')} | hsTree=${nhomPhuLuuHoaHsTree.join(',')}`);
kiem('LUU_HOA_CAO_SU tôn trọng khongRang cho "đã hoặc chưa lưu hóa" và không rơi mất 40.09/40.14 có cụm "có hoặc không kèm theo"',
  !('LUU_HOA_CAO_SU' in S.rangBuocCuaNhom('Tấm bằng cao su, đã hoặc chưa lưu hóa').trangThai)
  && !('LUU_HOA_CAO_SU' in S.rangBuocCuaNhom('Sản phẩm bằng cao su lưu hóa hoặc chưa lưu hóa').trangThai)
  && tt('4009', 'LUU_HOA_CAO_SU') === 'DA_LUU_HOA'
  && tt('4014', 'LUU_HOA_CAO_SU') === 'DA_LUU_HOA');
kiem('LUU_HOA_CAO_SU đọc rõ dữ kiện VI/EN, bác đúng 40.05–40.06 vs 40.07–40.16, giữ nguyên 40.01–40.04/40.11–40.13/40.17 và sinh câu hỏi khi thiếu',
  [
    'Cao su hỗn hợp chưa lưu hóa dạng tấm',
    'Cao su hỗn hợp, chưa lưu hóa, ở dạng nguyên sinh',
    'Tấm cao su chưa lưu hóa dùng cán lốp',
    'Dải cao su không xốp chưa được lưu hóa',
    'Vòng đệm bằng cao su chưa lưu hóa',
    'Cao su tổng hợp chưa lưu hóa dạng cuộn',
    'Tấm cao su không lưu hóa màu đen',
    'Cao su chưa qua công đoạn lưu hóa',
    'Tấm cao su hỗn hợp chưa qua quá trình lưu hóa',
    'Unvulcanized rubber sheet',
    'Unvulcanised compounded rubber strip',
    'Non-vulcanized rubber in primary forms',
    'Compounded rubber, unvulcanized',
  ].every((m) => dk(m).trangThai.LUU_HOA_CAO_SU === 'CHUA_LUU_HOA'
    && bac(['4001', '4005', '4006', '4007', '4008', '4009', '4010', '4011', '4014', '4015', '4016', '4017'], m)
      === '4007:LUU_HOA_CAO_SU,4008:LUU_HOA_CAO_SU,4009:LUU_HOA_CAO_SU,4010:LUU_HOA_CAO_SU,4014:LUU_HOA_CAO_SU,4015:LUU_HOA_CAO_SU,4016:LUU_HOA_CAO_SU')
  && [
    'Dải cao su lưu hóa Hyperstop DB-2015 — Dải cao su không xốp đã lưu hóa, rộng 20mm, dày 15mm',
    'Phốt làm kín (vòng đệm bằng cao su lưu hóa, không xốp), thành phần chính 100 phần trăm cao su lưu hóa',
    'Gioăng cao su (rubber gasket, miếng đệm làm kín bằng cao su lưu hóa không xốp)',
    'Bộ thanh cao su lưu hóa hoàn chỉnh (rubber liner bars) dùng làm lớp lót hủ nghiền',
    'Tấm cao su xốp lưu hóa màu đen',
    'Ống dẫn bằng cao su tổng hợp lưu hóa',
    'Sản phẩm bằng cao su lưu hóa trừ cao su cứng',
    'Tấm cao su đã lưu hóa, không phải cao su cứng',
    'Cao su đã qua công đoạn lưu hóa',
    'Ống dẫn dầu bằng cao su lưu hóa',
    'Phớt chịu dầu bằng cao su lưu hóa',
    'Vulcanized rubber gasket',
    'Vulcanised non-cellular rubber strip',
    'Vulcanized rubber other than hard rubber',
    'Vulcanised rubber, excluding hard rubber',
    'Rubber, vulcanized, in plates',
  ].every((m) => dk(m).trangThai.LUU_HOA_CAO_SU === 'DA_LUU_HOA'
    && bac(['4001', '4005', '4006', '4007', '4008', '4009', '4010', '4011', '4014', '4015', '4016', '4017'], m)
      === '4005:LUU_HOA_CAO_SU,4006:LUU_HOA_CAO_SU')
  && S.soiTruc(uv('4005', '4008', '4016'), 'Tấm cao su hỗn hợp dạng cuộn').cauHoi.some((c) => c.truc === 'LUU_HOA_CAO_SU'));
kiem('LUU_HOA_CAO_SU chặn sạch tranh chấp hai phía, cao su cứng/ebonit 40.17, sợi lưu hóa (4033/TB-TCHQ), hóa chất/phụ gia/keo/nhãn/máy lưu hóa (798/1474/1849/821/5341/TB-TCHQ), phủ định và câu hai chiều',
  [
    'Cao su hỗn hợp, dạng hạt. Thành phần gồm copolyme styren, dầu khoáng, canxi cacbonat',
    'Tấm cao su khai chưa lưu hóa — kết quả giám định: tấm cao su đã lưu hóa',
    'Unvulcanized rubber — vulcanized rubber sheet',
    'Tấm cao su cứng đã lưu hóa dạng thanh',
    'Sản phẩm bằng cao su cứng (ebonit)',
    'Ống bằng cao su lưu hóa cứng chịu axit',
    'Hard rubber rod, vulcanized',
    'Hard vulcanized rubber plate',
    'Ebonite plate made of vulcanized rubber',
    'Phim vân gỗ từ sợi lưu hóa của Plastic dùng tạo vân gỗ trên nhôm',
    'Vulcanized fibre sheet for electrical insulation',
    'Vulcanised fiber gasket',
    'Chất gia tốc cao su N-330 (làm tăng độ cứng trong lưu hóa cao su, là muội carbon)',
    'Hỗn hợp kẽm oxit (hỗ trợ chất xúc tiến lưu hóa cao su)',
    'Chế phẩm ức chế lưu hóa cao su Black Inhibitor BK-1',
    'Chất xúc tiến lưu hóa cao su đã điều chế',
    'Chất độn chất xúc tác lưu hóa cao su',
    'Phụ gia dùng cho cao su lưu hóa',
    'Phụ gia làm mềm dùng cho tấm cao su hỗn hợp chưa lưu hóa',
    'Tác nhân hóa dẻo cho cao su chưa lưu hóa',
    'Dầu khoáng sử dụng trong công nghiệp lưu hóa cao su',
    'Dầu dùng trong công đoạn lưu hóa cao su',
    'Dầu làm mềm cao su chưa lưu hóa',
    'Keo dán cao su lưu hóa chịu nhiệt',
    'Tấm nhãn dán băng cao su dùng để dán lên lốp xe đạp trước khi lưu hóa',
    'Miếng dán sửa lốp trước khi lưu hóa',
    'Băng dán lốp xe trước khi lưu hóa',
    'Máy ép lưu hóa cao su thủy lực',
    'Máy đùn cao su chưa lưu hóa',
    'Khuôn ép cao su lưu hóa',
    'Khuôn đúc dùng cho tấm cao su tổng hợp đã lưu hóa',
    'Thiết bị thử nghiệm cao su lưu hóa',
    'Lò lưu hóa cao su công nghiệp',
    'Rubber accelerator for vulcanized rubber',
    'Curing agent for vulcanized rubber',
    'Rubber inhibitor for vulcanization process',
    'Vulcanizing machine for rubber sheets',
    'Vulcanization mould for rubber parts',
    'Sticker applied before vulcanization on vulcanized rubber',
    'Cao su đã hoặc chưa lưu hóa',
    'Cao su có hoặc không lưu hóa',
    'Cao su lưu hóa hoặc chưa lưu hóa',
    'Cao su lưu hóa hay chưa',
    'Cao su chưa hoặc đã lưu hóa',
    'Cao su đã/chưa lưu hóa',
    'Không phải cao su chưa lưu hóa',
    'Không phải cao su hỗn hợp, chưa lưu hóa',
    'Không phải cao su lưu hóa',
    'Không phải cao su mềm đã lưu hóa',
    'Không phải cao su tổng hợp không xốp đã lưu hóa',
    'Không phải dạng tấm cao su lưu hóa',
    'Trừ cao su lưu hóa',
    'Trừ cao su hỗn hợp, chưa lưu hóa',
    'Trừ cao su EPDM lưu hóa',
    'Trừ loại cao su chưa lưu hóa',
    'Không làm bằng cao su lưu hóa',
    'Không làm bằng cao su silicone lưu hóa',
    'Không dùng cao su silicone đã lưu hóa',
    'Whether or not vulcanized rubber',
    'Not vulcanized rubber',
    'Rubber, not vulcanized',
    'Not rubber, vulcanized',
    'Not made of vulcanized rubber',
    'No vulcanized rubber',
    'Free of vulcanized rubber',
    'Without vulcanized rubber',
    'Except vulcanized rubber',
    'Other than vulcanized rubber',
    'Excluding vulcanized non-cellular rubber',
    'Vulcanized or unvulcanized rubber',
    'Unvulcanized or vulcanized rubber',
    'Vulcanised or not vulcanised rubber',
  ].every((m) => !('LUU_HOA_CAO_SU' in dk(m).trangThai) && bac(['4005', '4006', '4007', '4008', '4016', '4017'], m) === ''));

const KY_VONG_DA_SONG = ['4101', '4102', '4103'];
const KY_VONG_DA_THUOC = ['4104', '4105', '4106', '4107', '4112', '4113', '4114'];
const KY_VONG_THUOC_DA = [...KY_VONG_DA_SONG, ...KY_VONG_DA_THUOC].sort();
const nhomPhuThuocDaBieu = dsMa4.filter((m) => 'THUOC_DA' in rb(m).trangThai);
const nhomPhuThuocDaHsTree = dsMa4Khong98.filter((m) => 'THUOC_DA' in rbHsTree(m).trangThai);
kiem('THUOC_DA phủ chính xác 10/10 nhóm Ch.41 (41.01–41.03 DA_SONG_CHUA_THUOC; 41.04–41.07, 41.12–41.14 DA_DA_THUOC) trên 1.269 bieu và 1.228 hsTree; giữ 41.15 và mọi nhóm ngoài Ch.41 không ràng',
  nhomPhuThuocDaBieu.join(',') === KY_VONG_THUOC_DA.join(',')
  && nhomPhuThuocDaHsTree.join(',') === KY_VONG_THUOC_DA.join(',')
  && KY_VONG_DA_SONG.every((m) => tt(m, 'THUOC_DA') === 'DA_SONG_CHUA_THUOC' && ttHsTree(m, 'THUOC_DA') === 'DA_SONG_CHUA_THUOC')
  && KY_VONG_DA_THUOC.every((m) => tt(m, 'THUOC_DA') === 'DA_DA_THUOC' && ttHsTree(m, 'THUOC_DA') === 'DA_DA_THUOC')
  && ['4115', '3201', '3202', '3403', '3504', '4202', '4203', '4205', '4301', '6403', '6404', '8453', '9401'].every((m) => tt(m, 'THUOC_DA') === '' && ttHsTree(m, 'THUOC_DA') === ''),
  `bieu=${nhomPhuThuocDaBieu.join(',')} | hsTree=${nhomPhuThuocDaHsTree.join(',')}`);
kiem('THUOC_DA tôn trọng khongRang cho "đã hoặc chưa thuộc" và không bị rơi bởi "đã hoặc chưa khử lông hoặc lạng xẻ" của 41.01–41.13',
  !('THUOC_DA' in S.rangBuocCuaNhom('Da sống của động vật họ trâu bò, đã hoặc chưa thuộc').trangThai)
  && !('THUOC_DA' in S.rangBuocCuaNhom('Da thuộc hoặc chưa thuộc của cừu').trangThai)
  && tt('4101', 'THUOC_DA') === 'DA_SONG_CHUA_THUOC'
  && tt('4107', 'THUOC_DA') === 'DA_DA_THUOC');
kiem('THUOC_DA đọc rõ dữ kiện VI/EN (kể cả ca thật 6363/TB-TCHQ phủ PU và da thuộc dầu 41.14), bác đúng 41.01–41.03 vs 41.04–41.14, giữ 41.15 và sinh câu hỏi khi thiếu',
  [
    'Da sống của động vật họ trâu bò, đã muối ướt',
    'Da bò sống nguyên tấm bảo quản muối',
    'Da cừu sống muối nguyên lông',
    'Da bò chưa thuộc dạng nguyên con',
    'Da trâu tươi chưa qua thuộc da',
    'Da dê khô chưa được thuộc',
    'Da động vật họ trâu bò, chưa qua quá trình thuộc da',
    'Raw hides of bovine animals',
    'Raw bovine skins, wet-salted',
    'Untanned hides in fresh state',
    'Untanned leather of sheep',
    'Un-tanned sheepskins',
  ].every((m) => dk(m).trangThai.THUOC_DA === 'DA_SONG_CHUA_THUOC'
    && bac(['4101', '4102', '4103', '4104', '4105', '4106', '4107', '4112', '4113', '4114', '4115'], m)
      === '4104:THUOC_DA,4105:THUOC_DA,4106:THUOC_DA,4107:THUOC_DA,4112:THUOC_DA,4113:THUOC_DA,4114:THUOC_DA')
  && [
    'Da bò thuộc phủ PU dạng tấm (quy cách 15 - 18 sq.ft/1 tấm. Da thuộc đã gia công thêm sau khi thuộc và làm mộc, dạng da có mặt cật đã được xẻ, dạng da nguyên con từ động vật họ bò',
    'Da thuộc đã gia công thêm sau khi thuộc và làm mộc, dạng da có mặt cật đã được xẻ, dạng da nguyên con từ động vật họ bò',
    'Da thuộc của động vật họ trâu bò, chưa gia công thêm',
    'Da bò thuộc chất lượng cao, màu đen',
    'Da cừu thuộc không có lông, đã xẻ',
    'Da dê thuộc màu nâu',
    'Da mộc của động vật họ trâu bò',
    'Da bò mộc nguyên tấm',
    'Da thuộc dầu (kể cả da thuộc dầu kết hợp)',
    'Da láng bằng màng mỏng được tạo trước',
    'Da nhũ kim loại dạng tấm',
    'Da đã thuộc bằng crom',
    'Da thuộc đã được gia công thêm sau khi thuộc, trừ da thuộc nhóm 41.14',
    'Tanned leather of bovine animals',
    'Crust leather in full grain',
    'Patent leather in sheets',
    'Chamois leather for polishing',
    'Leather, tanned, split bovine',
  ].every((m) => dk(m).trangThai.THUOC_DA === 'DA_DA_THUOC'
    && bac(['4101', '4102', '4103', '4104', '4105', '4106', '4107', '4112', '4113', '4114', '4115'], m)
      === '4101:THUOC_DA,4102:THUOC_DA,4103:THUOC_DA')
  && S.soiTruc(uv('4101', '4104', '4107'), 'Da động vật họ trâu bò dạng nguyên con').cauHoi.some((c) => c.truc === 'THUOC_DA'));
kiem('THUOC_DA chặn sạch động từ "da thuộc nhóm/chương/diện/loại...", da tổng hợp/PU/PVC/vụn/bột 41.15 (6359/1093/TB-TCHQ), thành phẩm da Ch.42/64/94 (195/4411), hóa chất/máy Ch.32/34/35/38/84 (555/9862/1187/4789/2182), phủ định và hai chiều',
  [
    'Da thuộc nhóm 41.14',
    'Da bò thuộc nhóm 41.01',
    'Da thuộc chương 41',
    'Da thuộc phân nhóm 4104.11',
    'Da thuộc phần VIII',
    'Da thuộc diện kiểm dịch động vật',
    'Da thuộc loại nguyên con',
    'Da thuộc các nhóm 41.04 đến 41.07',
    'Da thuộc danh mục hàng kiểm tra chuyên ngành',
    'Da thuộc phạm vi điều chỉnh của thông tư',
    'Da thuộc đối tượng chịu thuế',
    'Da thuộc quyền sở hữu của doanh nghiệp',
    'Da động vật thuộc họ trâu bò',
    'Da thuộc họ trâu bò, bảo quản muối',
    'Da động vật thuộc loài bò sát',
    'Da cá sấu thuộc phụ lục II CITES',
    'Da trăn thuộc danh sách CITES',
    'Da bò thuộc lô hàng nhập khẩu',
    'Da chưa thuộc nhóm 41.14',
    'Da sống khai báo — kết quả giám định: da bò đã thuộc',
    'Da bò khai chưa thuộc — kết quả giám định: da bò đã thuộc',
    'Raw hides — tanned leather',
    'Da thuộc tổng hợp dạng tấm, độ dày 1,2 mm',
    'Da tổng hợp phủ PU dạng cuộn',
    'Da nhân tạo PU SYNTHETIC LEATHER',
    'Tấm nhựa giả da PVC',
    'Tấm da PU dùng bọc nội thất',
    'Tấm da PVC vân cá sấu',
    'Vải simili giả da',
    'Tấm da microfiber cao cấp',
    'Composition leather in sheets',
    'Reconstituted leather rolls',
    'Artificial leather sheets',
    'Synthetic leather fabric',
    'Faux leather material',
    'Imitation leather panels',
    'Bột da dùng để sản xuất vải không dệt',
    'Bột da sống đã crom hóa',
    'Da vụn từ da thuộc không dùng sản xuất hàng da',
    'Vụn da bò thuộc nén ép',
    'Bụi da và phế liệu da thuộc',
    'Leather dust and leather powder',
    'Leather waste parings',
    'Da lông cừu sống dùng cho ngành thuộc da lông',
    'Raw furskins of mink',
    'Túi xách tay bằng da bò thuộc',
    'Ví cầm tay bằng da thuộc thật',
    'Ba lô học sinh bằng da thuộc',
    'Cặp tài liệu bằng da bò thuộc',
    'Vali kéo bọc da thuộc',
    'Ốp lưng da Alcantara S8 cho điện thoại di động',
    'Vỏ nắp gập điện thoại có đèn LED bằng giả da',
    'Vỏ đựng bút cảm ứng bọc ngoài bằng da bò',
    'Bao da đựng máy tính bảng bằng da thuộc',
    'Thắt lưng bằng da bò thuộc nguyên miếng',
    'Dây lưng da thuộc khóa kim loại',
    'Dây đeo đồng hồ bằng da bò thuộc',
    'Giày da nam có mũ giày bằng da bò thuộc',
    'Dép quai ngang bằng da thuộc',
    'Ủng bảo hộ bằng da thuộc',
    'Áo khoác bằng da cừu thuộc',
    'Quần da bò thuộc',
    'Găng tay bảo hộ bằng da thuộc',
    'Bộ vỏ bọc ghế bằng da thuộc tổng hợp đã phủ PU 01 mặt',
    'Ghế sofa bọc da bò thuộc',
    'Yên xe đạp bọc da thuộc',
    'Dầu bôi trơn xử lý cho da thuộc',
    'Mỡ bôi trơn cho da thuộc',
    'Chất màu hữu cơ tổng hợp dùng để sản xuất sơn cho da thuộc',
    'Keo tạo màu RP Pigment 2002 dùng sản xuất sơn cho da thuộc',
    'Chế phẩm thuốc nhuộm dùng cho da thuộc',
    'Hóa chất thuộc da crom sunfat',
    'Phụ gia tẩy nhờn làm sạch cho da trước khi thuộc',
    'Chế phẩm hoàn tất thuộc da dạng bột',
    'Chất thuộc da hữu cơ dùng trong công nghiệp thuộc da',
    'Collagen Peptide tinh khiết cao từ da bò',
    'Máy thuộc da và chế biến da sống hoặc da thuộc',
    'Thiết bị ép vân bề mặt da thuộc',
    'Tanned leather handbag',
    'Patent leather shoes for men',
    'Leather tanning machine',
    'Tanning agent for raw hides',
    'Da đã hoặc chưa thuộc',
    'Da chưa thuộc hoặc đã thuộc',
    'Da sống hoặc da thuộc',
    'Da thuộc hay chưa thuộc',
    'Không phải da thuộc',
    'Không phải da đã được thuộc',
    'Không phải da bò thuộc',
    'Không phải da bò tấm thuộc',
    'Không phải da bò chưa được thuộc',
    'Không phải da sống',
    'Trừ da thuộc',
    'Trừ da bò đã được thuộc',
    'Trừ da bò tươi chưa thuộc',
    'Trừ da sống',
    'Trừ da bò sống',
    'Không làm từ da bò thuộc',
    'Không làm từ da bò đã qua thuộc',
    'Whether or not tanned leather',
    'Not tanned leather',
    'Leather, not tanned',
    'Not made of patent leather',
    'Not made of chamois leather',
    'Not made of metallized leather',
    'Not made of un-tanned leather',
    'Other than raw wet-salted bovine hides',
    'Excluding raw crocodile skins',
    'Except raw calfskins',
    'Without raw sheepskins',
    'No tanned leather',
    'No raw hides',
    'Except leather',
    'Other than tanned leather',
    'Excluding raw bovine hides',
    'Raw or tanned leather',
    'Tanned or raw hides',
  ].every((m) => !('THUOC_DA' in dk(m).trangThai) && bac(['4101', '4102', '4103', '4104', '4105', '4106', '4107', '4112', '4113', '4114', '4115'], m) === ''));

// ── 5m. Mở rộng DANG_NHUA_CH39 (21 nhóm Ch.39) và CACH_DIEN_DAY_CAP (73.12, 74.13, 76.14 vs 85.44) (#2989) ──
const KY_VONG_NGUYEN_SINH_39 = ['3901', '3902', '3903', '3904', '3905', '3906', '3907', '3908', '3909', '3910', '3911', '3912', '3913', '3914'];
const KY_VONG_PHE_LIEU_39 = ['3915'];
const KY_VONG_BTP_39 = ['3916', '3917', '3918', '3919', '3920', '3921'];
const KY_VONG_DANG_NHUA_39 = [...KY_VONG_NGUYEN_SINH_39, ...KY_VONG_PHE_LIEU_39, ...KY_VONG_BTP_39].sort();
const nhomPhuDangNhuaBieu = dsMa4.filter((m) => 'DANG_NHUA_CH39' in rb(m).trangThai);
const nhomPhuDangNhuaHsTree = dsMa4Khong98.filter((m) => 'DANG_NHUA_CH39' in rbHsTree(m).trangThai);
kiem('DANG_NHUA_CH39 phủ chính xác 21/21 nhóm Ch.39 (39.01–39.14 nguyên sinh, 39.15 phế liệu, 39.16–39.21 thanh/ống/tấm/màng) trên 1.269 bieu và 1.228 hsTree; giữ 39.22–39.26, 40.01–40.05 và 98.37 không ràng',
  nhomPhuDangNhuaBieu.join(',') === KY_VONG_DANG_NHUA_39.join(',')
  && nhomPhuDangNhuaHsTree.join(',') === KY_VONG_DANG_NHUA_39.join(',')
  && KY_VONG_NGUYEN_SINH_39.every((m) => tt(m, 'DANG_NHUA_CH39') === 'NGUYEN_SINH_NHUA' && ttHsTree(m, 'DANG_NHUA_CH39') === 'NGUYEN_SINH_NHUA')
  && KY_VONG_PHE_LIEU_39.every((m) => tt(m, 'DANG_NHUA_CH39') === 'PHE_LIEU_NHUA' && ttHsTree(m, 'DANG_NHUA_CH39') === 'PHE_LIEU_NHUA')
  && KY_VONG_BTP_39.every((m) => tt(m, 'DANG_NHUA_CH39') === 'THANH_ONG_TAM_MANG_NHUA' && ttHsTree(m, 'DANG_NHUA_CH39') === 'THANH_ONG_TAM_MANG_NHUA')
  && ['3922', '3923', '3924', '3925', '3926', '4001', '4002', '4003', '4005', '3208', '4811', '5903', '9837'].every((m) => tt(m, 'DANG_NHUA_CH39') === '' && (m === '9837' || ttHsTree(m, 'DANG_NHUA_CH39') === '')),
  `bieu=${nhomPhuDangNhuaBieu.join(',')} | hsTree=${nhomPhuDangNhuaHsTree.join(',')}`);
kiem('DANG_NHUA_CH39 tôn trọng khongRang cho "ở dạng nguyên sinh hoặc dạng tấm" (Ch.40), giữ 39.16/39.18/39.19 và không gán nhầm cho tên nhóm tổng hợp ngoài plastic',
  !('DANG_NHUA_CH39' in S.rangBuocCuaNhom('Polyme tổng hợp, ở dạng nguyên sinh hoặc dạng tấm, tờ hoặc dải').trangThai)
  && !('DANG_NHUA_CH39' in S.rangBuocCuaNhom('Các polyme từ etylen, đã hoặc chưa ở dạng nguyên sinh').trangThai)
  && !('DANG_NHUA_CH39' in S.rangBuocCuaNhom('Tấm, phiến, màng, lá và dải khác, bằng cao su').trangThai)
  && !('DANG_NHUA_CH39' in S.rangBuocCuaNhom('Tấm, phiến, màng, lá và dải khác, bằng nhôm').trangThai)
  && tt('3916', 'DANG_NHUA_CH39') === 'THANH_ONG_TAM_MANG_NHUA'
  && tt('3918', 'DANG_NHUA_CH39') === 'THANH_ONG_TAM_MANG_NHUA'
  && tt('3919', 'DANG_NHUA_CH39') === 'THANH_ONG_TAM_MANG_NHUA');
kiem('DANG_NHUA_CH39 đọc rõ VI/EN 3 nhánh, bác đúng 39.01–39.14 vs 39.15 vs 39.16–39.21, luôn giữ 39.22–39.26 và sinh câu hỏi khi thiếu',
  [
    'Hạt nhựa nguyên sinh polyethylene HDPE dạng hạt',
    'Polypropylene nguyên sinh dạng hạt (HF029), dùng để sản xuất màng nhựa BOPP',
    'Hạt nhựa nguyên sinh polystyrene GPPS, dùng để sản xuất tấm mica',
    'Polyme acrylat nguyên sinh dạng phân tán trong nước',
    'POLYURETHAN nguyên sinh dùng để sản xuất tấm cách nhiệt',
    'Nhựa PVC dạng nguyên sinh màu trắng',
    'Các polyme từ styren dạng nguyên sinh',
    'Bột nhựa PVC nguyên sinh K67',
    'Polyethylene in primary forms',
    'Polypropylene, in primary forms',
    'Primary-form polymer resin pellets',
  ].every((m) => dk(m).trangThai.DANG_NHUA_CH39 === 'NGUYEN_SINH_NHUA'
    && bac(['3901', '3902', '3907', '3915', '3916', '3917', '3919', '3920', '3921', '3926'], m)
      === '3915:DANG_NHUA_CH39,3916:DANG_NHUA_CH39,3917:DANG_NHUA_CH39,3919:DANG_NHUA_CH39,3920:DANG_NHUA_CH39,3921:DANG_NHUA_CH39')
  && [
    'Phế liệu nhựa PET nghiền vụn',
    'Phế liệu khay nhựa PET thu được sau sản xuất',
    'Phế liệu lưới đánh cá nylon thải bỏ',
    'Phế thải của plastic công nghiệp',
    'Mẩu vụn của nhựa PVC cắt biên',
    'Plastic scrap from molding process',
    'PET waste parings',
  ].every((m) => dk(m).trangThai.DANG_NHUA_CH39 === 'PHE_LIEU_NHUA'
    && bac(['3901', '3907', '3915', '3917', '3920', '3926'], m)
      === '3901:DANG_NHUA_CH39,3907:DANG_NHUA_CH39,3917:DANG_NHUA_CH39,3920:DANG_NHUA_CH39')
  && [
    'Tấm nhựa PVC cứng dày 3 mm khổ 1220x2440 mm',
    'Màng nhựa PE quấn pallet dạng cuộn',
    'Cuộn màng BOPP dùng in bao bì',
    'Tấm trải sàn bằng nhựa PP chưa ép nhiệt',
    'Nhãn nhựa tự dính đã in thông tin từ PET',
    'Băng keo nhựa tự dính OPP dạng cuộn',
    'Ống nhựa PPR dẫn nước nóng lạnh',
    'Ống xoắn ruột gà bằng nhựa đi từ nhựa Polypropylen nguyên sinh',
    'Thanh nhựa định hình bằng plastic làm khung cửa',
    'Phụ kiện nối ống bằng nhựa PVC phi 60 mm',
    'Nhựa PVC dạng tấm phẳng không xốp',
    'Plastic sheets of rigid PVC',
    'Self-adhesive plastic tape in rolls',
    'Plastic pipes for irrigation',
    'Ống nhựa nguyên sinh HDPE phi 63 mm',
    'Ống cấp nước nhựa HDPE nguyên sinh',
    'Ống dẫn nước bằng nhựa nguyên sinh',
    'Phụ kiện đường ống ép phun từ hạt nhựa PVC nguyên sinh',
    'Tấm ốp tường bằng nhựa PVC nguyên sinh',
    'Băng dính điện bằng nhựa PVC nguyên sinh',
    'Tấm nhựa nguyên sinh PP dày 5 mm',
    'Màng nhựa nguyên sinh PE cuộn 50 cm',
    'Màng bọc thực phẩm bằng nhựa PE nguyên sinh',
    'Màng chống thấm nhựa HDPE nguyên sinh',
    'Tấm lợp lấy sáng bằng nhựa polycarbonate nguyên sinh',
  ].every((m) => dk(m).trangThai.DANG_NHUA_CH39 === 'THANH_ONG_TAM_MANG_NHUA'
    && bac(['3901', '3902', '3904', '3907', '3915', '3917', '3918', '3919', '3920', '3921', '3926'], m)
      === '3901:DANG_NHUA_CH39,3902:DANG_NHUA_CH39,3904:DANG_NHUA_CH39,3907:DANG_NHUA_CH39,3915:DANG_NHUA_CH39')
  && [
    'Hạt màu masterbatch dùng cho màng nhựa PE',
    'Hạt nhựa PE tái sinh (dạng hạt) chuyên dùng thổi túi, màng PE',
    'Hạt nhựa EVA dạng hạt dùng trong sản xuất tấm đế giày, màng EVA',
    'Hạt phụ gia chống tĩnh điện cho màng BOPP',
    'Hạt nhựa PVC nguyên liệu cho ống nhựa PVC',
    'Hạt nhựa PET (đóng bao 25kg) dùng cho màng PET, chai PET',
  ].every((m) => dk(m).trangThai.DANG_NHUA_CH39 !== 'THANH_ONG_TAM_MANG_NHUA'
    && !bac(['3901', '3902', '3904', '3907', '3920'], m).includes('3901:')
    && !bac(['3901', '3902', '3904', '3907', '3920'], m).includes('3902:')
    && !bac(['3901', '3902', '3904', '3907', '3920'], m).includes('3904:')
    && !bac(['3901', '3902', '3904', '3907', '3920'], m).includes('3907:'))
  && [
    'Phế liệu nhựa PP đã chuyển hóa thành dạng nguyên sinh (dạng hạt)',
    'Hạt nhựa PET tái sinh, nguyên liệu là phế liệu nhựa',
    'Hạt nhựa tái sinh (phế liệu nhựa PET ép hạt)',
  ].every((m) => dk(m).trangThai.DANG_NHUA_CH39 !== 'PHE_LIEU_NHUA'
    && !bac(['3902', '3907', '3915'], m).includes('3902:')
    && !bac(['3902', '3907', '3915'], m).includes('3907:'))
  && S.soiTruc(uv('3901', '3915', '3920'), 'Polyetylen công nghiệp').cauHoi.some((c) => c.truc === 'DANG_NHUA_CH39'));
kiem('DANG_NHUA_CH39 chặn sạch ca bẫy: cao su Ch.40, nhựa thông/đường, dung môi hữu cơ Ch.32, nền giấy/vải/gỗ/kim loại phủ lớp màng nhựa, bao bì/túi, máy, khai báo tranh chấp, phủ định và hai chiều',
  [
    'Cao su tổng hợp SBR ở dạng nguyên sinh',
    'Cao su tự nhiên dạng nguyên sinh hoặc dạng tấm',
    'Synthetic rubber in primary forms',
    'Tấm cao su silicon màu trắng',
    'Nhựa thông dạng nguyên sinh dùng sản xuất sơn',
    'Nhựa đường dạng nguyên sinh đóng phuy',
    'Acrylate copolymer ITRI-APC-2 (khai báo polyme acrylic dạng nguyên sinh): dung dịch poly trong dung môi hữu cơ',
    'Dung dịch nhựa acrylic trong dung môi hữu cơ toluene, xylene',
    'Nhựa acrylic nguyên sinh hòa tan trong dung môi hữu cơ',
    'Polyme acrylat dạng nguyên sinh pha dung môi hữu cơ',
    'Acrylic resin in primary forms, solution in organic solvent',
    'Giấy tráng nhựa PE dạng cuộn dùng làm cốc giấy',
    'Giấy phủ lớp màng nhựa PP dùng đóng gói',
    'Cuộn vải bạt có lớp màng nhựa PVC chống thấm',
    'Sản phẩm không dệt từ filament polypropylen được ép một mặt với màng polyetylen không xốp',
    'Vải dệt kim đi từ 100 phần trăm polyeste, một mặt ép lớp với màng polyetylen xốp',
    'Vải dệt thoi tráng phủ nhựa PVC chống thấm',
    'Ván lát sàn bằng bột gỗ ép đã tráng phủ nhựa 2 mặt',
    'Tấm nhôm phủ nhựa PE dùng ốp mặt dựng',
    'Ống thép bọc nhựa PE chống ăn mòn',
    'Dây cáp đồng bọc nhựa PVC cách điện',
    'Túi đựng thực phẩm làm từ màng nhựa PE',
    'Bao bì đóng gói bằng màng nhựa BOPP',
    'Vỏ hộp đựng linh kiện bằng tấm nhựa PVC',
    'Khay đựng bằng nhựa PS dùng đóng gói',
    'Hạt nhựa PET tái sinh sản xuất từ phế liệu nhựa',
    'Hạt nhựa tái chế từ plastic scrap',
    'Chất tạo màng cho màng film 7028 dạng lỏng',
    'Phụ gia nhựa dùng làm tấm nhựa PVC',
    'Máy ép hạt nhựa nguyên sinh công suất lớn',
    'Máy đùn ống nhựa PVC tự động',
    'Máy nghiền phế liệu nhựa công nghiệp',
    'Khuôn đúc tấm nhựa polycarbonate',
    'Dây chuyền thổi màng nhựa PE',
    'Khai báo nhựa nguyên sinh — kết quả giám định là tấm nhựa PVC',
    'Nhựa dạng nguyên sinh hoặc dạng tấm phẳng',
    'Nhựa dạng tấm hoặc dạng nguyên sinh',
    'Nhựa dạng nguyên sinh hay phế liệu nhựa',
    'Tấm nhựa PVC hoặc phế liệu',
    'Phế liệu nhựa hoặc dạng tấm',
    'Nhựa đã hoặc chưa ở dạng nguyên sinh',
    'Không phải nhựa dạng nguyên sinh',
    'Không phải hạt nhựa nguyên sinh',
    'Không phải hạt nhựa HDPE nguyên sinh',
    'Trừ hạt nhựa PP nguyên sinh',
    'Không phải nhựa PVC nguyên sinh',
    'Trừ nhựa PE dạng nguyên sinh',
    'Không phải loại màng PE',
    'Trừ các loại tấm PVC',
    'Trừ loại ống PVC',
    'Không phải dạng băng keo PVC',
    'Chưa phải phế liệu nhựa',
    'Trừ tấm nhựa PVC',
    'Trừ màng nhựa PE',
    'Trừ phế liệu nhựa',
    'Whether or not in primary forms',
    'Polyethylene in primary forms or sheets',
    'Plastic pipes or primary forms',
    'Plastic sheets or waste',
    'Not in primary forms',
    'Not for polyethylene in primary forms',
    'Other than primary-form polymer resins',
    'Excluding plastic sheets',
    'Except plastic scrap',
    'Without plastic films',
  ].every((m) => !('DANG_NHUA_CH39' in dk(m).trangThai) && bac(['3901', '3904', '3906', '3915', '3917', '3920', '3921', '3926', '3208', '4002'], m) === ''));

const KY_VONG_CHUA_CACH_DIEN = ['7312', '7413', '7614'];
const nhomPhuCachDienBieu = dsMa4.filter((m) => 'CACH_DIEN_DAY_CAP' in rb(m).trangThai);
const nhomPhuCachDienHsTree = dsMa4Khong98.filter((m) => 'CACH_DIEN_DAY_CAP' in rbHsTree(m).trangThai);
kiem('CACH_DIEN_DAY_CAP phủ chính xác 3/3 nhóm dây cáp kim loại chưa cách điện (73.12, 74.13, 76.14) trên 1.269 bieu và 1.228 hsTree; giữ 85.44/85.46/85.47 không ràng',
  nhomPhuCachDienBieu.join(',') === KY_VONG_CHUA_CACH_DIEN.join(',')
  && nhomPhuCachDienHsTree.join(',') === KY_VONG_CHUA_CACH_DIEN.join(',')
  && KY_VONG_CHUA_CACH_DIEN.every((m) => tt(m, 'CACH_DIEN_DAY_CAP') === 'CHUA_CACH_DIEN' && ttHsTree(m, 'CACH_DIEN_DAY_CAP') === 'CHUA_CACH_DIEN')
  && ['8544', '8546', '8547', '7408', '7605', '7217'].every((m) => tt(m, 'CACH_DIEN_DAY_CAP') === '' && ttHsTree(m, 'CACH_DIEN_DAY_CAP') === ''),
  `bieu=${nhomPhuCachDienBieu.join(',')} | hsTree=${nhomPhuCachDienHsTree.join(',')}`);
kiem('CACH_DIEN_DAY_CAP tôn trọng khongRang cho "đã hoặc chưa cách điện" và đọc đúng dây cáp đã/chưa cách điện VI/EN, bác sạch 73.12/74.13/76.14 cho cáp điện cách điện 85.44',
  !('CACH_DIEN_DAY_CAP' in S.rangBuocCuaNhom('Dây bện tao bằng đồng, đã hoặc chưa cách điện').trangThai)
  && !('CACH_DIEN_DAY_CAP' in S.rangBuocCuaNhom('Cáp nhôm có hoặc không cách điện').trangThai)
  && [
    'Cáp đồng trục có lớp điện môi cách điện và vỏ bọc ngoài',
    'Cáp dẫn điện và tín hiệu điện tròn chống nhiễu có cách điện bằng plastic',
    'Dây điện lõi đồng đã bọc cách điện bằng nhựa PVC',
    'Dây dẫn điện lõi đồng mỗi sợi bọc cách điện',
    'Dây nhôm tròn tráng men chịu nhiệt 220 độ dùng cuốn động cơ',
    'Dây đồng tráng men cách điện đường kính 0,5 mm',
    'Cáp điện lực lõi nhôm đã được cách điện XLPE',
    'Insulated copper electric cable with connector',
    'Insulated electrical wire 300V',
    'Enamelled copper winding wire',
    'Enameled aluminum wire',
  ].every((m) => dk(m).trangThai.CACH_DIEN_DAY_CAP === 'CO_CACH_DIEN'
    && bac(['7312', '7413', '7614', '8544'], m) === '7312:CACH_DIEN_DAY_CAP,7413:CACH_DIEN_DAY_CAP,7614:CACH_DIEN_DAY_CAP')
  && [
    'Dây cáp đồng bện tao trần chưa cách điện',
    'Cáp nhôm lõi thép bện xoắn chưa được cách điện',
    'Dây bện tao bằng thép không có lớp cách điện',
    'Thừng cáp thép xoắn chưa cách điện dùng cẩu hàng',
    'Dây cáp đồng không có bọc cách điện',
    'Dây đồng bện tao không có vỏ bọc cách điện',
    'Dây cáp đồng bện chưa hề có lớp cách điện',
    'Dây cáp nhôm bện không hề được cách điện',
    'Uninsulated stranded copper wire',
    'Non-insulated aluminum cable',
  ].every((m) => dk(m).trangThai.CACH_DIEN_DAY_CAP === 'CHUA_CACH_DIEN'
    && bac(['7312', '7413', '7614', '8544'], m) === ''));
kiem('CACH_DIEN_DAY_CAP chặn sạch ca bẫy: vecni/sơn/dầu/giấy/băng keo/ống luồn/găng tay/vật sứ cách điện, kẹp/đầu nối dây, nối đất tủ điện, phủ định tráng men/cách điện VI/EN và hai chiều',
  [
    'Vecni cách điện FPU 50V dùng sản xuất dây điện từ',
    'Sơn cách điện phủ bản mạch điện tử',
    'Dầu cách điện dùng cho máy biến áp',
    'Giấy cách điện quấn cuộn dây biến áp',
    'Băng keo cách điện PVC cuộn 18 mm',
    'Băng dính cách điện chịu nhiệt',
    'Ống luồn dây điện cách điện bằng nhựa PVC',
    'Ống co nhiệt cách điện bọc đầu dây cáp',
    'Găng tay cách điện cao thế bằng cao su',
    'Ủng cách điện bảo hộ lao động',
    'Thảm cao su cách điện 10kV',
    'Vật cách điện bằng sứ dùng cho đường dây truyền tải',
    'Phụ kiện cách điện bằng nhựa cho thiết bị điện',
    'Sứ cách điện đứng trung thế 24kV',
    'Kẹp giữ dây cáp điện bọc cách điện',
    'Đầu nối cho dây cáp điện đã bọc cách điện',
    'Dây đồng bện tao không phải loại bọc cách điện',
    'Dây cáp đồng trần (trừ dây đồng tráng men)',
    'Dây đồng bện tao trần dùng nối đất cho tủ điện có bọc cách điện',
    'Stranded copper cable, not an insulated electric wire',
    'Stranded copper wire with no insulated conductor',
    'Stranded aluminum cable, free of insulated wire',
    'Không phải dây đồng tráng men',
    'Trừ dây đồng tráng men',
    'Không phải dây nhôm tròn tráng men chịu nhiệt',
    'Dây đồng chưa cách điện hoặc bọc cách điện',
    'Cầu dao cách ly có điện áp cách điện định mức 690V',
    'Thiết bị đo điện trở cách điện của dây cáp',
    'Máy bọc cách điện dây cáp điện tự động',
    'Dây đồng nguyên liệu sản xuất dây cáp điện',
    'Dây giày bằng thép không gỉ SS2 Lace 150cm cáp xoắn tạo hình',
    'Cáp đồng bện đã hoặc chưa cách điện',
    'Dây cáp điện có hoặc không cách điện',
    'Dây dẫn điện cách điện hoặc chưa cách điện',
    'Dây cáp chưa cách điện hoặc đã cách điện',
    'Dây điện đã/chưa cách điện',
    'Không phải dây cáp điện đã cách điện',
    'Không phải cáp đồng chưa cách điện',
    'Trừ dây điện đã bọc cách điện',
    'Trừ cáp nhôm chưa cách điện',
    'Whether or not insulated copper wire',
    'Insulated or uninsulated cable',
    'Uninsulated or insulated stranded wire',
    'Not insulated electric wire',
    'Other than insulated copper cable',
    'Excluding enamelled winding wire',
    'Except uninsulated steel rope',
    'Without insulated power cable',
  ].every((m) => !('CACH_DIEN_DAY_CAP' in dk(m).trangThai) && bac(['7312', '7413', '7614', '8544', '8546', '8547', '3208'], m) === ''));
kiem('khóa chặt 17 ca bẫy mô tả thương mại dài nhựa nguyên sinh cuối câu, dây trần gắn kết cấu bọc cách điện, phủ định phế thải/mẩu vụn và hai chiều VI/EN',
  [
    'Ống cấp nước chịu áp lực cao đường kính 110mm nhựa HDPE nguyên sinh',
    'Ống dẫn nước tưới tiêu nông nghiệp phi 90 nhựa PVC nguyên sinh',
    'Màng phủ nông nghiệp hai mặt đen bạc nhựa PE nguyên sinh',
    'Tấm lợp thông minh đặc ruột khổ 1,22m nhựa polycarbonate nguyên sinh',
    'Hộp đựng cơm giữ nhiệt 3 ngăn cao cấp nhựa PP nguyên sinh',
    'Pallet kho lạnh 1200x1000mm chất liệu: HDPE nguyên sinh',
  ].every((m) => dk(m).trangThai.DANG_NHUA_CH39 !== 'NGUYEN_SINH_NHUA'
    && !bac(['3901', '3902', '3904', '3907', '3915', '3917', '3920', '3921', '3924', '3926'], m).includes('3917:')
    && !bac(['3901', '3902', '3904', '3907', '3915', '3917', '3920', '3921', '3924', '3926'], m).includes('3920:')
    && !bac(['3901', '3902', '3904', '3907', '3915', '3917', '3920', '3921', '3924', '3926'], m).includes('3921:')
    && !bac(['3901', '3902', '3904', '3907', '3915', '3917', '3920', '3921', '3924', '3926'], m).includes('3924:'))
  && [
    'Không phải dạng mẩu vụn nhựa',
    'Trừ các loại phế thải plastic',
    'Plastic hoses or primary forms',
    'Plastic profiles or primary forms',
    'Polyethylene in primary forms or plastic profiles',
  ].every((m) => !('DANG_NHUA_CH39' in dk(m).trangThai) && bac(['3901', '3907', '3915', '3917', '3920', '3926'], m) === '')
  && [
    'Dây đồng bện tao trần gắn trên thanh cái đã bọc cách điện',
    'Dây nhôm trần kéo qua cột đã bọc cách điện',
    'Dây cáp đồng chưa có lớp cách điện hoặc đã bọc cách điện',
    'Insulated copper cable or uninsulated cable',
    'Uninsulated copper cable or insulated cable',
    'Enamelled copper wire or bare copper wire',
  ].every((m) => !('CACH_DIEN_DAY_CAP' in dk(m).trangThai) && bac(['7312', '7413', '7614', '8544'], m) === ''));

// Quét thực nghiệm toàn bộ tiền lệ trong data/precedents.json: bắt buộc 0 bác nhầm nhóm đúng
{
  const rawTl = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'data/precedents.json'), 'utf8'));
  const uvTheoChuong = new Map();
  for (const m of dsMa4) {
    const ch = m.slice(0, 2);
    if (!uvTheoChuong.has(ch)) uvTheoChuong.set(ch, []);
    uvTheoChuong.get(ch).push({ ma4: m, ten: ten(m) });
  }
  const uvCap = ['7312', '7413', '7614', '8544'].map((m) => ({ ma4: m, ten: ten(m) }));
  let tongTl = 0;
  let biBacNham = 0;
  let ch40Bac = 0;
  let ch41Bac = 0;
  let ch39Bac = 0;
  let ch5455NhanNguon = 0;
  let cachDien8544Bac = 0;
  let cachDienBacNham = 0;
  for (const [k, ds] of Object.entries(rawTl)) {
    if (!Array.isArray(ds)) continue;
    for (const p of ds) {
      tongTl += 1;
      const ma4 = String(p.outcome || k || '').replace(/\D/g, '').slice(0, 4);
      const q = String(p.productName || '');
      const uvCh = uvTheoChuong.get(ma4.slice(0, 2)) || [];
      if (ma4.length === 4 && uvCh.length >= 2) {
        const r = S.soiTruc(uvCh, q);
        if (r.biBac.some((x) => x.ma4 === ma4)) biBacNham += 1;
        if (ma4.startsWith('40') && r.biBac.some((x) => x.truc === 'LUU_HOA_CAO_SU')) ch40Bac += 1;
        if (ma4.startsWith('41') && r.biBac.some((x) => x.truc === 'THUOC_DA')) ch41Bac += 1;
        if (ma4.startsWith('39') && r.biBac.some((x) => x.truc === 'DANG_NHUA_CH39')) ch39Bac += 1;
        if ((ma4.startsWith('54') || ma4.startsWith('55')) && r.duKien.trangThai.NGUON_XO_NHAN_TAO) ch5455NhanNguon += 1;
      }
      if (['7312', '7413', '7614', '8544'].includes(ma4)) {
        const rc = S.soiTruc(uvCap, q);
        if (rc.biBac.some((x) => x.ma4 === ma4)) cachDienBacNham += 1;
        if (ma4 === '8544' && rc.biBac.some((x) => x.truc === 'CACH_DIEN_DAY_CAP')) cachDien8544Bac += 1;
      }
    }
  }
  kiem(`quét toàn bộ ${tongTl} tiền lệ thật: BI_BAC_NHAM === 0 và bác được ca Ch.40 (>= 5), Ch.41 (>= 2), Ch.39 (>= 75), Ch.54–55 nhận NGUON_XO_NHAN_TAO (>= 80) cùng dây cáp cách điện 85.44 (>= 15, 0 bác nhầm 73.12/74.13/76.14)`,
    tongTl >= 4914 && biBacNham === 0 && cachDienBacNham === 0 && ch40Bac >= 5 && ch41Bac >= 2 && ch39Bac >= 75 && ch5455NhanNguon >= 80 && cachDien8544Bac >= 15,
    `tong=${tongTl} biBacNham=${biBacNham} cachDienBacNham=${cachDienBacNham} ch40Bac=${ch40Bac} ch41Bac=${ch41Bac} ch39Bac=${ch39Bac} ch5455NhanNguon=${ch5455NhanNguon} cachDien8544Bac=${cachDien8544Bac}`);
}

// Kiểm stress ReDoS 20.000 ký tự <= 20 ms riêng cho LUU_HOA_CAO_SU và THUOC_DA (quy tắc 6b)
const uv4041 = uv('4005', '4006', '4008', '4016', '4017', '4101', '4104', '4107', '4114', '4115');
const haiTruc4041 = S.TRUC_TRANG_THAI.filter((t) => t.ten === 'LUU_HOA_CAO_SU' || t.ten === 'THUOC_DA');
S.duKienCuaHang('cao su chưa lưu hóa da bò thuộc');
S.soiTruc(uv4041, 'cao su chưa lưu hóa da bò thuộc');
for (const [nhan, mau] of [
  ['cao su hỗn hợp lặp', 'cao su hỗn hợp tổng hợp không xốp '],
  ['phủ định lưu hóa lặp', 'không phải dạng tấm cao su tổng hợp đã được lưu hóa '],
  ['hóa chất lưu hóa lặp', 'chất xúc tiến gia tốc dầu hỗ trợ lưu hóa cao su '],
  ['khuôn phụ gia 60 ký tự lặp', 'khuôn đúc phụ gia làm mềm dùng cho tấm cao su hỗn hợp '],
  ['vulcanized lặp', 'unvulcanized non-vulcanized compounded rubber vulcanized or '],
  ['da bò lặp', 'da động vật họ trâu bò tươi muối khô '],
  ['da thuộc nhóm lặp', 'da thuộc nhóm 41.14 da thuộc họ trâu bò da thuộc phụ lục '],
  ['phủ định thuộc da lặp', 'không phải dạng tấm da bò tươi đã được thuộc trừ da cừu sống '],
  ['tanned leather lặp', 'other than raw wet-salted bovine hides not made of patent leather '],
]) kiemChiuTai20k(uv4041, haiTruc4041, nhan, mau);

// Kiểm stress ReDoS 20.000 ký tự <= 20 ms riêng cho DANG_NHUA_CH39 và CACH_DIEN_DAY_CAP (quy tắc 6b)
const uv39Cap = uv('3901', '3907', '3915', '3917', '3919', '3920', '3921', '3926', '7312', '7413', '7614', '8544');
const haiTruc39Cap = S.TRUC_TRANG_THAI.filter((t) => t.ten === 'DANG_NHUA_CH39' || t.ten === 'CACH_DIEN_DAY_CAP');
S.duKienCuaHang('hạt nhựa nguyên sinh dây cáp điện có cách điện');
S.soiTruc(uv39Cap, 'hạt nhựa nguyên sinh dây cáp điện có cách điện');
for (const [nhan, mau] of [
  ['nhựa nguyên sinh lặp', 'hạt nhựa polyethylene dạng nguyên sinh '],
  ['bán thành phẩm nhựa lặp', 'tấm màng ống dẫn phụ kiện nối ống bằng nhựa pvc '],
  ['phủ định nhựa lặp', 'không phải dạng tấm nhựa nguyên sinh trừ phế liệu nhựa '],
  ['khai báo tranh chấp nhựa lặp', 'khai báo nhựa nguyên sinh dung dịch trong dung môi hữu cơ '],
  ['primary forms tiếng Anh lặp', 'other than primary-form polymer resins in primary forms or sheets '],
  ['dây cáp cách điện lặp', 'dây cáp điện lõi đồng đã bọc lớp điện môi cách điện '],
  ['dây cáp chưa cách điện lặp', 'dây bện tao cáp đồng nhôm thép chưa được cách điện '],
  ['vật liệu cách điện bẫy lặp', 'vecni sơn dầu băng keo ống luồn dây điện cách điện '],
  ['insulated cable tiếng Anh lặp', 'other than insulated copper electric cable or uninsulated wire '],
]) kiemChiuTai20k(uv39Cap, haiTruc39Cap, nhan, mau);

// Kiểm stress ReDoS 20.000 ký tự <= 20 ms riêng cho NGUON_XO_NHAN_TAO (#3346, quy tắc 6b)
const uv5455 = uv('5402', '5403', '5407', '5408', '5512', '5515', '5516');
const trucNguonXo = S.TRUC_TRANG_THAI.filter((t) => t.ten === 'NGUON_XO_NHAN_TAO');
S.duKienCuaHang('vải địa kỹ thuật dệt thoi từ sợi dải pp viscose');
S.soiTruc(uv5455, 'vải địa kỹ thuật dệt thoi từ sợi dải pp viscose');
for (const [nhan, mau] of [
  ['polyme PP đóng gói lặp', 'túi nhựa pp đóng gói màng pe '],
  ['phủ định polyme lặp', 'vải dệt thoi không phải sợi pp trừ loại nylon '],
  ['từ ngắn bẫy lặp', 'apple tape type pump pure pants pack cpu gpu pet food '],
  ['polyme tái tạo lặp', 'vải dệt thoi axetat xenlulo viscose rayon lyocell '],
  ['thành phần phần trăm lặp', `vải dệt thoi 65${PCT} polyester, 35${PCT} bông `],
  ['số trần pha xơ lặp', 'vải dệt thoi xơ đậu nành 70, polyester 30 '],
  ['tỉ lệ pan/cv bẫy lặp', 'camera pan/tilt theo cv số 1008/2020 65/35 '],
  ['tỉ lệ cotton 50/50 polyester lặp', 'cotton 50/50 polyester '],
]) kiemChiuTai20k(uv5455, trucNguonXo, nhan, mau);
for (const [nhan, mau] of [
  ['cotton 50/50 polyester', 'cotton 50/50 polyester '],
  ['vải 65 phần trăm polyester 35 bông', `vải dệt thoi 65${PCT} polyester, 35${PCT} bông `],
]) {
  const dai40k = mau.repeat(40000);
  const t0 = Date.now();
  trucNguonXo[0].moHo(dai40k);
  trucNguonXo[0].trangThai.XO_TONG_HOP.hang.test(dai40k);
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp trực tiếp trên NGUON_XO_NHAN_TAO (${nhan}) tuyến tính dưới 1,5 giây`, ms < 1500, `${ms} ms`);
}

// ── 6. Chịu tải (quy tắc 6b) ───────────────────────────────────────────────────────────────────────────────────
for (const [nhan, tu] of [['chữ thường', 'thép '], ['gần giống số đo', 'chiều rộng 12 '], ['ngoặc lồng', '(a (b '], ['gần giống trạng thái', 'chưa được '], ['gần giống bộ kích thước', '12 x '], ['số và đơn vị dồn', '1 mm 2 cm '], ['gần giống chiều dày', 'chiều dày 0,15 '], ['gần giống tỷ trọng bông', 'hàm lượng bông '], ['gần giống xơ staple', 'xơ staple tổng hợp '], ['số phần trăm staple dồn', `85${PCT} xơ staple `], ['gần giống đóng gói bán lẻ', 'sợi đã hoặc chưa đóng gói '], ['phủ định đóng gói lặp', 'không phải loại đã đóng gói '], ['gần giống khổ rộng', 'khổ rộng hơn 30 '], ['gần giống dung tích', 'dung tích hơn 300 '], ['dải dung tích lặp', '200 lít - '], ['gần giống chải xơ', 'chưa qua chải thô '], ['phủ định chải xơ lặp', 'không phải loại đã chải '], ['chải xơ tiếng Anh lặp', 'carded or uncarded '], ['gần giống 76.07', 'chiều dày (trừ phần bồi '], ['gần giống mặt cắt ngang', 'kích thước mặt cắt ngang '], ['dải mặt cắt lặp', '0,5 mm - '], ['gần giống đường kính ngoài', 'đường kính ngoài 406 '], ['danh sách đường kính lặp', '219 mm, '], ['gần giống điện áp', 'điện áp định mức 220 '], ['mạch phụ điện áp lặp', 'mạch điều khiển điện áp '], ['dải điện áp lặp', '220V/380V '], ['gần giống mối nối ống', 'ống thép không nối '], ['phủ định mối nối ống lặp', 'không phải ống thép đã hàn '], ['hai chiều mối nối ống lặp', 'welded pipe or unwelded pipe '], ['gần giống filament/staple', 'sợi filament polyester '], ['pha filament/staple lặp', 'không phải sợi đơn filament '], ['phủ định filament tiếng Anh lặp', 'not polyester filament yarn '], ['gần giống nguồn xơ nhân tạo', 'sợi filament tổng hợp '], ['phủ định nguồn xơ lặp', 'không phải vải dệt thoi từ sợi đơn filament '], ['phủ định nguồn xơ tiếng Anh lặp', 'not woven synthetic filament yarn '], ['gần khớp không được làm từ lặp', 'không được làm từ '], ['gần khớp hoặc sợi lặp', 'hoặc sợi '], ['gần khớp not of lặp', 'not of '], ['gần khớp or synthetic lặp', 'or synthetic '], ['gần khớp bọc sợi lặp', 'bọc sợi '], ['polyme PP lặp #3346', 'vải địa kỹ thuật dệt thoi từ sợi dải pp '], ['phủ định polyme #3346 lặp', 'vải không phải sợi pp hoặc viscose '], ['từ ngắn bẫy #3346 lặp', 'apple tape type pump pure pants pack cpu gpu '], ['tỉ lệ cotton 50/50 polyester lặp #3346', 'cotton 50/50 polyester '], ['gần giống dệt kim/móc', 'không được làm từ dệt kim '], ['gần giống đóng gói thuốc', 'thuốc chưa đóng gói theo liều lượng '], ['gần giống tráng giấy vô cơ', 'giấy bìa kraft tráng phủ một mặt '], ['gần giống lưu hóa cao su', 'cao su hỗn hợp không xốp chưa được lưu hóa '], ['gần giống thuộc da', 'da bò chưa qua quá trình thuộc da nhóm 41 '], ['gần giống dạng nhựa Ch39', 'hạt nhựa polypropylen dạng nguyên sinh tấm nhựa pvc '], ['gần giống dây cáp cách điện', 'dây cáp điện lõi đồng đã bọc lớp cách điện ']]) {
  const dai = tu.repeat(40000);
  const t0 = Date.now();
  S.duKienCuaHang(dai);
  S.rangBuocCuaNhom(dai.slice(0, 200000));
  S.soiTruc(uv('7208', '5208', '5512', '4407', '7410', '7607', '5205', '5207', '6002', '6004', '7309', '7310', '5101', '5105', '5201', '5203', '3901', '3915', '3916', '3920', '7304', '7305', '7312', '7413', '7614', '8535', '8544', '5401', '5402', '5403', '5407', '5408', '5508', '5516', '6212', '8447', '3003', '3004', '4804', '4805', '4807', '4810', '4005', '4008', '4016', '4017', '4101', '4104', '4107', '4114', '4115'), dai);
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp (${nhan}) xử lý dưới 2 giây`, ms < 2000, `${ms} ms`);
}

console.log(`test-soi-truc: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
