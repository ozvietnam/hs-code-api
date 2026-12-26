#!/usr/bin/env node
/**
 * Test đơn vị S11 (ADR-0023 mục 6, 7): tách thông báo theo nét, phép so "cùng mặt hàng", luật dừng theo độ mới của thông báo,
 * và chỗ nối vào phép đối chiếu tiền lệ cuối đường đi bậc sau công tắc chế độ HS_THE_BAN_CHAT. Tất định, 0 LLM, không mạng.
 */
import { createRequire } from 'node:module';
import { boKiem, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-ban-chat-thong-bao-va-luat-dung');
const { tachThongBao, tachMuc } = require('../lib/ban-chat/tach-thong-bao.js');
const { timGiaTriTrenTruc, timNetTrongLoiVan } = require('../lib/ban-chat/net-trong-loi-van.js');
const L = require('../lib/ban-chat/luat-dung-thong-bao.js');
const TL = require('../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');

const CO = 'HS_THE_BAN_CHAT';
const datCo = (v) => { if (v == null) delete process.env[CO]; else process.env[CO] = v; };
const giong = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- 1. Tách thông báo theo nét ----------
// Văn bản dựng theo đúng khuôn các mục của một thông báo thật; tên hàng và hãng là giả.
const MO_TA = 'Theo thông tin trên Đơn đề nghị xác định trước mã số, mặt hàng như sau: Tên thương mại: Tấm lót ABC-1 - Ký, mã hiệu, chủng loại: ABC-1 '
  + '- Nhà sản xuất: Công ty Giả Định - Thành phần, cấu tạo, công thức hóa học: tấm bằng plastic, nhiều lớp, xốp '
  + '- Cơ chế hoạt động, cách thức sử dụng: lót dưới sàn, dùng trong xây dựng - Thông số kỹ thuật: dày 2 mm, rộng 1,2 m '
  + '- Quy trình sản xuất: hạt nhựa được ép đùn thành tấm rồi cán nóng - Công dụng theo thiết kế: cách âm cho sàn nhà';
const tb = tachThongBao(MO_TA, { chuong: '39' });
kiem('tách: nhận ra thông báo có chia mục', tb.coNhanMuc === true && tb.soNhanMuc >= 7, `soNhanMuc=${tb.soNhanMuc}`);
kiem('tách: cả 5 nét đều có chữ', ['chatLieu', 'dang', 'congDung', 'lamViec', 'cheBien'].every((n) => tb.net[n].coChu));
kiem('tách: mục quy trình sản xuất về nét thứ năm, đọc ra "ép đùn" và "cán nóng"',
  giong(tb.net.cheBien.tuMuc, ['quyTrinhSanXuat']) && ['ép đùn', 'cán nóng'].every((c) => tb.net.cheBien.truc['cheBien.phuongPhapCheTao'].cum.includes(c)));
kiem('tách: thành phần, cấu tạo cho ra vật liệu và cấu tạo',
  tb.net.chatLieu.truc['chatLieu.vatLieu'].cum.includes('bằng plastic') && tb.net.dang.truc['dang.cauTao'].cum.includes('nhiều lớp'));
kiem('tách: thông số kỹ thuật cho ra kích thước bằng số', tb.net.dang.truc['dang.kichThuoc'].so.some((x) => x.giaTri === 2 && x.donVi === 'mm'));
kiem('tách: không trả chữ của mục mã hiệu và nhà sản xuất', !('kyMaHieu' in tb.muc) && !('nhaSanXuat' in tb.muc) && !JSON.stringify(tb).includes('Giả Định'));
kiem('tách: chữ thường "công dụng" giữa câu không bị coi là nhãn mục', tachMuc('Hàng có công dụng chính là lót sàn. Kích thước lớn.').soNhan === 0);
const khongMuc = tachThongBao('Cá nục đông lạnh nguyên con, đóng thùng 10 kg', { chuong: '03' });
kiem('tách: thông báo không chia mục vẫn cho biết nét có chữ', khongMuc.coNhanMuc === false && khongMuc.net.cheBien.coChu && khongMuc.net.cheBien.truc['cheBien.baoQuan'].cum.includes('đông lạnh'));
kiem('tách: nét không có chữ ghi rõ coChu false', khongMuc.net.lamViec.coChu === false && khongMuc.net.chatLieu.coChu === false);
kiem('tách: đầu vào rỗng, null, số không làm sập', [null, undefined, '', 12].every((x) => tachThongBao(x).coNhanMuc === false));
let t0 = Date.now(); tachThongBao(Array.from({ length: 40000 }, () => '- Thông số kỹ thuật: dày 2 mm').join(' '));
kiem('tách: 40.000 mục lặp dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);

// ---------- 2. Cụm giá trị và cụm báo hiệu ----------
kiem('giá trị: "dùng cho" là cụm báo hiệu, không phải giá trị', timGiaTriTrenTruc('máy dùng cho xe hơi').length === 0 && timNetTrongLoiVan('máy dùng cho xe hơi').length === 1);
kiem('cách điện, lắp ghép với thiết bị: nhận ra ở mọi cách viết nhưng chỉ là cụm báo hiệu, hai cách viết không bị coi là khác hàng',
  ['cáp chưa cách điện', 'cáp chưa được cách điện', 'cáp có cách điện', 'bể chưa lắp ghép với thiết bị nhiệt', 'bể chưa được lắp ráp với thiết bị cơ khí', 'bể chưa lắp ráp với thiết bị nhiệt', 'lon chưa được ghép với thiết bị'].every((c) => timNetTrongLoiVan(c).length === 1 && timGiaTriTrenTruc(c).length === 0)
  && L.soSanhMatHang({ trucDung: ['dang.cauTao'], theDayDu: true, moTaKhach: 'cáp đồng trần chưa cách điện', moTaThongBao: 'cáp đồng loại chưa được cách điện' }).ketLuan === 'CHUA_XAC_DINH');
kiem('giá trị: "đông lạnh" là giá trị trên trục bảo quản', giong(timGiaTriTrenTruc('cá đông lạnh'), [{ truc: 'cheBien.baoQuan', cum: ['đông lạnh'] }]));

// ---------- 3. Độ mới ----------
kiem('độ mới: đúng ngày mốc là MOI', L.doMoi('2022-12-01') === 'MOI');
kiem('độ mới: trước mốc một ngày là CU', L.doMoi('2022-11-30') === 'CU');
kiem('độ mới: không ngày, sai khuôn là KHONG_RO_NGAY (không đoán)', [null, undefined, '', '2024', '01/02/2024', 20240101].every((x) => L.doMoi(x) === 'KHONG_RO_NGAY'));

// ---------- 4. Cùng mặt hàng ----------
const TRUC_0303 = ['cheBien.baoQuan', 'dang.hinhThai'];
// dayDu: thẻ của nhóm đầy đủ (không còn nét máy chưa thấy). Mặc định của mô-đun là false.
const so = (a, b, truc = TRUC_0303, dayDu = true) => L.soSanhMatHang({ trucDung: truc, theDayDu: dayDu, moTaKhach: a, moTaThongBao: b, chuong: '03' });
kiem('cùng mặt hàng: thẻ đầy đủ và trùng giá trị trên mọi trục nhóm dùng là CUNG', so('Cá nục đông lạnh nguyên con', 'Cá nục (Decapterus) nguyên con, đông lạnh').ketLuan === 'CUNG');
const chuaDu = so('Cá nục đông lạnh nguyên con', 'Cá nục (Decapterus) nguyên con, đông lạnh', TRUC_0303, false);
kiem('cùng mặt hàng: thẻ còn nét máy chưa thấy thì trùng mọi trục máy thấy vẫn là CHUA_XAC_DINH', chuaDu.ketLuan === 'CHUA_XAC_DINH' && chuaDu.lyDo === 'THE_CON_NET_CHUA_THAY');
kiem('cùng mặt hàng: không nói gì về thẻ thì coi như chưa đầy đủ (mặc định an toàn)',
  L.soSanhMatHang({ trucDung: TRUC_0303, moTaKhach: 'Cá nục đông lạnh nguyên con', moTaThongBao: 'Cá nục (Decapterus) nguyên con, đông lạnh', chuong: '03' }).ketLuan === 'CHUA_XAC_DINH'
  && L.soSanhMatHang({ trucDung: TRUC_0303, theDayDu: 'co', moTaKhach: 'Cá nục đông lạnh nguyên con', moTaThongBao: 'Cá nục (Decapterus) nguyên con, đông lạnh', chuong: '03' }).ketLuan === 'CHUA_XAC_DINH');
kiem('cùng mặt hàng: thẻ chưa đầy đủ vẫn kết luận được KHAC khi khác giá trị trên một trục máy thấy', so('Cá nục tươi nguyên con', 'Cá nục đông lạnh nguyên con', TRUC_0303, false).ketLuan === 'KHAC');
kiem('cùng mặt hàng: thẻ chưa đầy đủ, hai mô tả trùng nguyên văn vẫn là CUNG', so('Cá nục loại A', 'cá  nục loại a', TRUC_0303, false).ketLuan === 'CUNG');
kiem('thẻ đầy đủ: còn nét máy chưa thấy hoặc còn điều kiện chưa xếp trục thì chưa đầy đủ',
  L.theDayDu({ netChuaThay: [], chuaXep: 0 }) === true && L.theDayDu({ netChuaThay: ['lamViec'], chuaXep: 0 }) === false
  && L.theDayDu({ netChuaThay: [], chuaXep: 2 }) === false && L.theDayDu(null) === false && L.theDayDu({}) === false);
const tt0303 = L.thongTinNhom('0303');
kiem('thẻ đầy đủ: nhóm 03.03 (đọc sổ tay thật) lấy tên loài làm chất liệu, bộ cụm không đọc được tên loài nên chưa coi là đầy đủ', tt0303.theDayDu === false && !tt0303.netChuaThay.includes('lamViec') && giong(tt0303.trucDung, ['chatLieu.vatLieu', ...TRUC_0303]));
const thuNhom = (n, a, b) => L.soSanhMatHang({ ...L.thongTinNhom(n), moTaKhach: a, moTaThongBao: b, chuong: n.slice(0, 2) });
kiem('ca hai axit khác nhau cùng đựng thùng bằng nhựa: không được kết luận cùng mặt hàng', thuNhom('2808', 'Axit nitric 68 phần trăm, đựng trong can bằng nhựa', 'Hỗn hợp axit sulphonitric đựng trong thùng bằng nhựa').ketLuan === 'CHUA_XAC_DINH');
const chiNhac = (truc, a, b) => L.soSanhMatHang({ trucDung: [truc], theDayDu: true, moTaKhach: a, moTaThongBao: b, chuong: '39' });
kiem('cụm chỉ nhắc tới trục mà không nêu giá trị thì không tính là trùng giá trị', [['lamViec.thongSoVanHanh', 'Động cơ công suất 5 kW', 'Động cơ công suất 5 MW'], ['congDung.dungCho', 'Tấm nhựa dùng cho xe máy', 'Tấm nhựa dùng cho tủ lạnh'], ['dang.kichThuoc', 'Ống đường kính 2 mm', 'Ống đường kính 90 mm']]
  .every(([t, a, b]) => { const k = chiNhac(t, a, b); return k.ketLuan === 'CHUA_XAC_DINH' && k.truc[0].kq === 'THIEU'; }));
kiem('trục có giá trị thật thì vẫn so được như cũ', chiNhac('cheBien.phuongPhapCheTao', 'Thép cán nóng', 'Thép cán nóng loại 2').ketLuan === 'CUNG' && chiNhac('cheBien.phuongPhapCheTao', 'Thép cán nóng', 'Thép cán nguội').ketLuan === 'KHAC');
kiem('cùng mặt hàng: khác giá trị trên một trục là KHAC', so('Cá nục tươi nguyên con', 'Cá nục đông lạnh nguyên con').ketLuan === 'KHAC');
kiem('cùng mặt hàng: thiếu giá trị ở một trục là CHUA_XAC_DINH', so('Cá nục đông lạnh', 'Cá nục đông lạnh nguyên con').ketLuan === 'CHUA_XAC_DINH');
kiem('cùng mặt hàng: trùng một phần là CHUA_XAC_DINH', so('Cá nục tươi nguyên con', 'Cá nục tươi, ướp lạnh nguyên con').ketLuan === 'CHUA_XAC_DINH');
kiem('cùng mặt hàng: hai mô tả trùng nguyên văn là CUNG dù không nêu trục nào', so('Cá nục loại A', 'cá  nục loại a').lyDo === 'MO_TA_TRUNG_NGUYEN_VAN');
kiem('cùng mặt hàng: không có thẻ nhóm là CHUA_XAC_DINH', so('Cá nục đông lạnh', 'Cá thu đông lạnh', null).lyDo === 'KHONG_CO_THE_NHOM');
kiem('cùng mặt hàng: nhóm không dùng trục nào thì không tự coi là cùng', so('Cá nục đông lạnh', 'Cá thu đông lạnh', []).ketLuan === 'CHUA_XAC_DINH');
kiem('cùng mặt hàng: hai bên cùng có cụm báo hiệu "dùng cho" không đủ để coi là trùng',
  L.soSanhMatHang({ trucDung: ['congDung.dungCho'], moTaKhach: 'nắp dùng cho xe hơi', moTaThongBao: 'nắp dùng cho tủ lạnh', chuong: '39' }).ketLuan === 'CHUA_XAC_DINH');
const pl = (ngay, a, b, dayDu = true) => L.phanLoaiThongBaoLech({ ngay, trucDung: TRUC_0303, theDayDu: dayDu, moTaKhach: a, moTaThongBao: b, chuong: '03' }).muc;
kiem('luật dừng: thông báo mới và cùng mặt hàng → BAT_SOAT_TB_MOI', pl('2024-05-06', 'Cá nục đông lạnh nguyên con', 'Cá nục nguyên con đông lạnh') === 'BAT_SOAT_TB_MOI');
kiem('luật dừng: thông báo mới, trùng trục nhưng thẻ chưa đầy đủ → CANH_BAO', pl('2024-05-06', 'Cá nục đông lạnh nguyên con', 'Cá nục nguyên con đông lạnh', false) === 'CANH_BAO');
kiem('luật dừng: thông báo mới, trùng nguyên văn → BAT_SOAT_TB_MOI dù thẻ chưa đầy đủ', pl('2024-05-06', 'Cá nục đông lạnh nguyên con', 'cá nục đông lạnh  nguyên con', false) === 'BAT_SOAT_TB_MOI');
kiem('luật dừng: thông báo trước mốc → CANH_BAO', pl('2019-05-06', 'Cá nục đông lạnh nguyên con', 'Cá nục nguyên con đông lạnh') === 'CANH_BAO');
kiem('luật dừng: không rõ ngày → CANH_BAO', pl(null, 'Cá nục đông lạnh nguyên con', 'Cá nục nguyên con đông lạnh') === 'CANH_BAO');
kiem('luật dừng: thông báo mới nhưng chưa xác định cùng mặt hàng → CANH_BAO', pl('2024-05-06', 'Cá nục đông lạnh', 'Cá nục nguyên con đông lạnh') === 'CANH_BAO');
kiem('trục nhóm: nhóm 03.03 dùng trục chất liệu (tên loài), bảo quản và hình thái (đọc sổ tay thật)', giong(L.trucDungCuaNhom('0303'), ['chatLieu.vatLieu', ...TRUC_0303]));
kiem('trục nhóm: mã nhóm không có sổ tay trả null', L.trucDungCuaNhom('0000') === null && L.trucDungCuaNhom('ab') === null);
kiem('trục nhóm: bộ đọc sổ tay lỗi trả null, không ném lỗi', L.trucDungCuaNhom('0303', () => { throw new Error('hỏng'); }) === null);

// ---------- 5. Nối vào phép đối chiếu tiền lệ cuối ----------
const KHACH = { tenHang: 'Cá nục đông lạnh nguyên con' };
const tienLe = (ngay, ten = 'Cá nục đông lạnh nguyên con (Decapterus), đóng thùng 10 kg') => [{ ma: '03038919', soTb: '999/TB-TCHQ', ngay, tenHang: ten }];
datCo(null);
const tat = TL.traDoiChieuTienLeCuoi('03035500', KHACH, { tienLeGia: tienLe('2024-05-06') });
kiem('nối · tắt công tắc: vẫn bật cần người soát khi thông báo lệch mã (như main)', tat.reviewNeeded === true && tat.khop === false);
kiem('nối · tắt công tắc: đầu ra đúng 6 trường cũ, không có theoDoMoi',
  giong(Object.keys(tat), ['daDoiChieu', 'khop', 'reviewNeeded', 'canhBao', 'tienLeKhop', 'tienLeKhac']) && giong(Object.keys(tat.tienLeKhac[0]), ['ma', 'soTb', 'tenHang']));
kiem('nối · tắt công tắc: chữ cảnh báo đúng nguyên văn cũ',
  tat.canhBao === 'Phát hiện 1 tiền lệ TB-TCHQ có mô tả trùng khớp nhưng mang mã khác (03038919); giữ nguyên mã theo luật 03035500 và yêu cầu soát lại.');
for (const v of ['off', '0', 'false', '', 'tat', 'no', 'net-thu-nam']) { datCo(v); kiem(`nối · giá trị "${v}" coi như tắt`, giong(TL.traDoiChieuTienLeCuoi('03035500', KHACH, { tienLeGia: tienLe('2024-05-06') }), tat)); }

datCo('tb-moi-bat-soat');
// Cùng mặt hàng qua đường nối: hiện chỉ đạt được bằng trùng nguyên văn, vì nhóm 03.03 lấy tên loài làm chất liệu mà bộ cụm không đọc được tên loài.
const bat = TL.traDoiChieuTienLeCuoi('03035500', KHACH, { tienLeGia: tienLe('2024-05-06', KHACH.tenHang) });
kiem('nối · bật, thông báo mới trùng nguyên văn mô tả: mức BAT_SOAT_TB_MOI',
  bat.theoDoMoi?.mucCaoNhat === 'BAT_SOAT_TB_MOI' && bat.theoDoMoi.danhSach[0].matHang === 'CUNG' && bat.theoDoMoi.danhSach[0].lyDoMatHang === 'MO_TA_TRUNG_NGUYEN_VAN');
const batTrucTrung = TL.traDoiChieuTienLeCuoi('03035500', KHACH, { tienLeGia: tienLe('2024-05-06') });
kiem('nối · bật, cá nục trùng bảo quản và hình thái nhưng tên loài máy không đọc được: CANH_BAO, không nói "cùng mặt hàng"',
  batTrucTrung.theoDoMoi.mucCaoNhat === 'CANH_BAO' && batTrucTrung.theoDoMoi.danhSach[0].lyDoMatHang === 'THIEU_GIA_TRI_TREN_TRUC'
  && batTrucTrung.reviewNeeded === true && !batTrucTrung.canhBao.includes('cho cùng mặt hàng'));
const batAxit = TL.traDoiChieuTienLeCuoi('28080000', { tenHang: 'Axit nitric công nghiệp, đựng can bằng nhựa' }, { tienLeGia: [{ ma: '28080099', soTb: '777/TB-TCHQ', ngay: '2024-05-06', tenHang: 'Axit nitric công nghiệp loại hai, đựng can bằng nhựa' }] });
kiem('nối · bật, thông báo mới trùng mọi trục máy thấy nhưng thẻ chưa đủ để kết luận: CANH_BAO, không nói "cùng mặt hàng"',
  batAxit.theoDoMoi?.mucCaoNhat === 'CANH_BAO' && batAxit.theoDoMoi.danhSach[0].lyDoMatHang === 'THE_CON_NET_CHUA_THAY' && batAxit.reviewNeeded === true && !batAxit.canhBao.includes('cho cùng mặt hàng') && batAxit.canhBao.includes('thẻ nhóm còn nét máy chưa thấy'), JSON.stringify(batAxit).slice(0, 500));
kiem('nối · bật: vẫn cần người soát, mã của thông báo và mã đi theo luật không bị đổi', bat.reviewNeeded === true && bat.tienLeKhac.length === 1 && bat.tienLeKhac[0].ma === '03038919' && giong(Object.keys(bat.tienLeKhac[0]), Object.keys(tat.tienLeKhac[0]))
  && giong(batTrucTrung.tienLeKhac, tat.tienLeKhac));
// Ca ngược của người soát độc lập (PR 3310): nhóm 02.03 máy chỉ nhận ra trục bảo quản, sót "chân giò còn xương".
const thitLon = TL.traDoiChieuTienLeCuoi('02032900', { tenHang: 'Thịt lợn đông lạnh' }, { tienLeGia: [{ ma: '02032200', soTb: '888/TB-TCHQ', ngay: '2024-05-01', tenHang: 'Thịt lợn đông lạnh, chân giò còn xương' }] });
kiem('nối · bật, ca thịt lợn: có thông báo lệch mã, vẫn cần người soát', thitLon.khop === false && thitLon.reviewNeeded === true && thitLon.theoDoMoi?.danhSach.length === 1);
kiem('nối · bật, ca thịt lợn: không lên mức bắt soát, không ghi "cho cùng mặt hàng"',
  thitLon.theoDoMoi?.mucCaoNhat === 'CANH_BAO' && thitLon.theoDoMoi.danhSach[0].matHang === 'CHUA_XAC_DINH' && !thitLon.canhBao.includes('cho cùng mặt hàng'));
kiem('nối · bật: lý do nêu số hiệu, ngày thông báo và nói rõ máy giữ nguyên mã', ['999/TB-TCHQ', '2024-05-06', 'cần người soát', 'giữ nguyên mã 03035500'].every((c) => bat.canhBao.includes(c)));
const batCu = TL.traDoiChieuTienLeCuoi('03035500', KHACH, { tienLeGia: tienLe('2019-05-06') });
kiem('nối · bật, thông báo trước mốc: mức CANH_BAO nhưng vẫn hạ trạng thái tự chốt (không giảm an toàn so với main)',
  batCu.theoDoMoi.mucCaoNhat === 'CANH_BAO' && batCu.reviewNeeded === true && batCu.canhBao.startsWith(tat.canhBao) && batCu.canhBao.includes('ban hành trước ngày Danh mục'));
const batThieu = TL.traDoiChieuTienLeCuoi('03035500', { tenHang: 'Cá nục đông lạnh loại một hảo hạng' }, { tienLeGia: tienLe('2024-05-06', 'Cá nục đông lạnh loại một hảo hạng nguyên con') });
kiem('nối · bật, thông báo mới nhưng khách chưa nêu đủ trục: CANH_BAO, lý do nói rõ chưa xác định cùng mặt hàng',
  batThieu.theoDoMoi.mucCaoNhat === 'CANH_BAO' && batThieu.theoDoMoi.danhSach[0].matHang === 'CHUA_XAC_DINH' && batThieu.canhBao.includes('chưa xác định là cùng mặt hàng'));
const batKhongNgay = TL.traDoiChieuTienLeCuoi('03035500', KHACH, { tienLeGia: tienLe(null) });
kiem('nối · bật, không rõ ngày: CANH_BAO, ghi "không rõ ngày ban hành" (L6)', batKhongNgay.theoDoMoi.danhSach[0].doMoi === 'KHONG_RO_NGAY' && batKhongNgay.canhBao.includes('không rõ ngày ban hành'));
const khongLech = (co) => { datCo(co); return TL.traDoiChieuTienLeCuoi('03038919', KHACH, { tienLeGia: tienLe('2024-05-06') }); };
kiem('nối · không có thông báo lệch mã: bật hay tắt cho cùng đầu ra', giong(khongLech('tb-moi-bat-soat'), khongLech(null)) && khongLech('tb-moi-bat-soat').reviewNeeded === false);
datCo('tb-moi-bat-soat');
const that = TL.traDoiChieuTienLeCuoi('84812090', { tenHang: 'van điện từ khí nén' });
kiem('nối · bật, chạy trên kho tiền lệ thật không lỗi', that.daDoiChieu === true && (that.khop === true || Array.isArray(that.theoDoMoi?.danhSach)));
datCo(null);

// Một công tắc, hai chế độ bật riêng được.
const { batCheDo, CHE_DO } = require('../lib/ban-chat/che-do.js');
const cheDo = (v) => { datCo(v); const r = CHE_DO.map((c) => batCheDo(c)); datCo(null); return r; };
kiem('chế độ: mặc định và các giá trị tắt đều tắt cả hai', [null, '', 'off', 'tat', '0', 'false', 'no', 'linh-tinh'].every((v) => giong(cheDo(v), [false, false])));
kiem('chế độ: on, day-du, 1, true, yes bật cả hai', ['on', 'ON', 'day-du', '1', 'true', 'yes'].every((v) => giong(cheDo(v), [true, true])));
kiem('chế độ: bật từng phần đúng phần đó', giong(cheDo('net-thu-nam'), [true, false]) && giong(cheDo('tb-moi-bat-soat'), [false, true]) && giong(cheDo('net-thu-nam, tb-moi-bat-soat'), [true, true]));
datCo('tb-moi-bat-soat');
kiem('chế độ: chỉ bật tb-moi-bat-soat thì cổng Bước 0 không thêm netThuNam', !('netThuNam' in require('../lib/tri-thuc/cong-ban-chat-b0.js').danhGiaDuBanChatB0({ tenHang: 'Cá nục đông lạnh', moTaKhach: 'Cá nục đông lạnh' })));
datCo(null);

// ---------- 6. Bảng cờ và giới hạn mã ----------
const co = docJson('data/luat/bang-co.json').co.find((c) => c.ten === CO);
kiem('cờ: đã khai trong bảng cờ là công tắc chế độ, mặc định tắt, không đổi quyết định LLM', co && co.loai === 'che-do' && co.macDinhBat === false && co.doiQuyetDinhLLM === false);
kiem('cờ: đoạn chứng cứ có thật trong tệp', doc(co.chungCu.tep).includes(co.chungCu.doan));
const P = String.fromCharCode(37);
for (const tep of ['lib/ban-chat/tach-thong-bao.js', 'lib/ban-chat/luat-dung-thong-bao.js', 'lib/ban-chat/che-do.js']) {
  const s = doc(tep);
  kiem(`${tep}: không ký tự phần trăm, không gọi mạng`, !s.includes(P) && !/\bfetch\s*\(|require\('(?:node:)?https?'\)/.test(s));
}

// ---------- 7. Nét thứ năm ở cổng Bước 0 (khế ước S1b mục 2.3) ----------
const B0 = require('../lib/tri-thuc/cong-ban-chat-b0.js');
const { netDuocHoiTaiBac } = require('../lib/ban-chat/the-ban-chat.js');
const { dungTheChoNhom } = await import('./ban-chat/kho-the.mjs');
const tenCongDung = docJson('docs/giao-viec/so-tay/xac-nhan-net/cum-khong-dung-2.json').dinhNghiaTenHangNoiCongDung;
kiem('nhóm có công dụng là chính tên hàng: thẻ đủ nét nhưng phép so chưa được coi là đủ', tenCongDung.some((n) => L.theDayDu(dungTheChoNhom(n))) && tenCongDung.every((n) => L.thongTinNhom(n).theDayDu === false));
const CO_THE = 'HS_THE_BAN_CHAT';
const datCoThe = (v) => { if (v == null) delete process.env[CO_THE]; else process.env[CO_THE] = v; };
const DAU_VAO_B0 = { tenHang: 'Cá nục đông lạnh nguyên con', moTaKhach: 'Cá nục đông lạnh nguyên con, đóng thùng 10 kg, dùng làm thực phẩm' };
datCoThe(null);
const b0Tat = B0.danhGiaDuBanChatB0(DAU_VAO_B0);
kiem('Bước 0 · tắt công tắc: không có trường netThuNam', !('netThuNam' in b0Tat));
datCoThe('net-thu-nam');
const b0Bat = B0.danhGiaDuBanChatB0(DAU_VAO_B0);
const { netThuNam, ...b0BatBoNet } = b0Bat;
kiem('Bước 0 · bật: mọi trường cũ giữ nguyên (trạng thái, trần bậc, bốn nét)', giong(b0BatBoNet, b0Tat));
kiem('Bước 0 · bật: ghi nhận "đông lạnh" trên trục bảo quản, không chặn',
  netThuNam?.coChu === true && netThuNam.chanBuoc0 === false && netThuNam.truc.some((t) => t.truc === 'cheBien.baoQuan' && t.cum.includes('đông lạnh')));
const b0Rong = B0.danhGiaDuBanChatB0({ tenHang: 'hàng', moTaKhach: 'hàng' });
datCoThe(null);
const b0RongTat = B0.danhGiaDuBanChatB0({ tenHang: 'hàng', moTaKhach: 'hàng' });
kiem('Bước 0 · bật, mô tả không có nét thứ năm: coChu false và trần bậc y như khi tắt', b0Rong.netThuNam.coChu === false && b0Rong.tranBacChoPhep === b0RongTat.tranBacChoPhep && b0Rong.trangThaiBanChat === b0RongTat.trangThaiBanChat);
kiem('Bước 0: thước có 5 nét, bốn nét cũ giữ nguyên tên và thứ tự',
  giong(B0.NAM_NET_BAN_CHAT, [...B0.BON_NET_HINH_DUNG, B0.NET_THU_NAM]) && giong(B0.BON_NET_HINH_DUNG, ['chatLieu', 'dangTonTaiKichThuoc', 'congDung', 'cachLamViec']));
const bangTruc = docJson('data/ban-chat/bang-truc.json');
kiem('bảng trục: tên nét ở Bước 0 khớp đúng 5 tên của cổng Bước 0', giong(bangTruc.net.map((n) => n.tenBuoc0), B0.NAM_NET_BAN_CHAT));
kiem('bảng trục: chỉ nét thứ năm mang cờ không chặn Bước 0', giong(bangTruc.net.filter((n) => n.khongChanBuoc0 === true).map((n) => n.id), ['cheBien']));
const the0303 = dungTheChoNhom('0303'); const the8517 = dungTheChoNhom('8517');
kiem('hỏi theo bậc: nhóm 03.03 được hỏi nét thứ năm ở bậc 4 số vì chính tên nhóm nêu "đông lạnh"', netDuocHoiTaiBac(the0303, 'cheBien', 4) === true);
const the4407 = dungTheChoNhom('4407');
kiem('hỏi theo bậc: nhóm 44.07 máy chỉ thấy nét thứ năm ở bậc 8 số, nơi sổ tay có điều kiện (tên nhóm có "cưa hoặc xẻ" nhưng máy chưa nhận ra cụm đó)',
  netDuocHoiTaiBac(the4407, 'cheBien', 8) === true && netDuocHoiTaiBac(the4407, 'cheBien', 4) === false && netDuocHoiTaiBac(the4407, 'cheBien', 6) === false);
kiem('hỏi theo bậc: nhóm 85.17 máy chưa thấy dùng nét thứ năm ở bậc nào', [4, 6, 8].every((b) => netDuocHoiTaiBac(the8517, 'cheBien', b) === false));
kiem('hỏi theo bậc: thẻ rỗng, nét lạ trả false', netDuocHoiTaiBac(null, 'cheBien', 4) === false && netDuocHoiTaiBac(the0303, 'khongCo', 4) === false);
kiem('cờ: không còn cờ riêng HS_TB_MOI_BAT_SOAT (đã gộp vào công tắc chế độ)', !docJson('data/luat/bang-co.json').co.some((c) => c.ten === 'HS_TB_MOI_BAT_SOAT'));

// ---------- 8. Thông báo đã bị sửa đổi, thay thế (lib/tien-le-thay-the.js) ----------
const thayThe = require("../lib/tien-le-thay-the.js");
const bangThay = thayThe.danhSach().find((m) => m.cu?.soHieu && m.cu?.ngay >= '2022-12-01' && m.moi?.soHieu && m.moi?.ngay && m.moi?.ma);
kiem('thay thế: bảng có ít nhất một cặp ban hành từ mốc để thử', Boolean(bangThay));
const TEN_THAY = 'Cá nục đông lạnh nguyên con';
datCo('tb-moi-bat-soat');
const lechBiThay = TL.traDoiChieuTienLeCuoi('03035500', { tenHang: TEN_THAY }, { tienLeGia: [{ ma: '03038919', soTb: bangThay.cu.soHieu, ngay: bangThay.cu.ngay, tenHang: TEN_THAY }] });
kiem('thay thế: thông báo lệch mã đã bị thay thế không được xếp mức bắt soát dù mới và trùng nguyên văn',
  lechBiThay.theoDoMoi.mucCaoNhat === 'CANH_BAO' && lechBiThay.theoDoMoi.danhSach[0].thayBoi?.soTb === bangThay.moi.soHieu);
kiem('thay thế: lý do nêu thông báo nào thay nó; vẫn cần người soát', lechBiThay.canhBao.includes(`đã bị thay thế bởi ${bangThay.moi.soHieu}`) && lechBiThay.reviewNeeded === true);
const lechThayCho = TL.traDoiChieuTienLeCuoi('03035500', { tenHang: TEN_THAY }, { tienLeGia: [
  { ma: '03035500', soTb: bangThay.cu.soHieu, ngay: bangThay.cu.ngay, tenHang: TEN_THAY },
  { ma: '03038919', soTb: bangThay.moi.soHieu, ngay: bangThay.moi.ngay, tenHang: TEN_THAY },
] });
kiem('thay thế: thông báo thay thế lệch mã → bắt soát, lý do ghi nó thay thế bản nào',
  lechThayCho.theoDoMoi.mucCaoNhat === 'BAT_SOAT_TB_MOI' && lechThayCho.canhBao.includes(`(thay thế ${bangThay.cu.soHieu})`));
kiem('thay thế: báo rõ thông báo đang khớp mã đi theo luật đã bị thay thế',
  lechThayCho.theoDoMoi.khopDaBiThay.length === 1 && lechThayCho.canhBao.includes(`Lưu ý: thông báo đang khớp mã 03035500 ${bangThay.cu.soHieu} đã bị thay thế bởi ${bangThay.moi.soHieu}`));
kiem('thay thế: thông báo không có trong bảng thì thayBoi null (không thấy, không phải đã kiểm còn hiệu lực)', bat.theoDoMoi.danhSach[0].thayBoi === null && giong(bat.theoDoMoi.khopDaBiThay, []));
datCo(null);

// ---------- 9. Đường đi bậc không dùng thông báo đã bị thay thế làm căn cứ (cùng luật với lib/data.js) ----------
const khoGoc = docJson("data/precedents.json");
const CO_LOC = "HS_LOC_TB_THAY_THE";
const napLai = (tat) => { if (tat) process.env[CO_LOC] = "false"; else delete process.env[CO_LOC]; TL.datBoLocKhoTienLe(null); return TL.napKhoTienLe(); };
let soBiThayTrongKho = 0;
for (const [k, ds] of Object.entries(khoGoc)) for (const it of (Array.isArray(ds) ? ds : [])) if (it && thayThe.thayTheCua(it)) soBiThayTrongKho += 1;
const khoDayDu = napLai(true).length;
const khoDaLoc = napLai(false);
kiem("lọc thay thế: kho gốc có thông báo đã bị thay thế để lọc", soBiThayTrongKho > 0, `${soBiThayTrongKho}`);
kiem("lọc thay thế: mặc định kho đối chiếu bỏ đúng số thông báo đã bị thay thế", khoDayDu - khoDaLoc.length === soBiThayTrongKho, `${khoDayDu} - ${khoDaLoc.length} so với ${soBiThayTrongKho}`);
const capThay = thayThe.danhSach().find((m) => m.cu && m.cu.ma && m.moi && m.moi.ma && m.cu.ma !== m.moi.ma
  && (khoGoc[m.moi.ma] || []).some((it) => it.tbTchqNumber === m.moi.soHieu && it.productName && it.productName.length >= 12));
kiem("lọc thay thế: bảng có ít nhất một cặp thay thế đổi mã, bản mới nằm trong kho", Boolean(capThay));
if (capThay) {
  const banMoi = khoGoc[capThay.moi.ma].find((it) => it.tbTchqNumber === capThay.moi.soHieu && it.productName && it.productName.length >= 12);
  const coBanCu = (kq) => [...(kq.tienLeKhac || []), ...(kq.tienLeKhop || [])].some((t) => t.soTb === capThay.cu.soHieu);
  napLai(false);
  const macDinh = TL.traDoiChieuTienLeCuoi(capThay.moi.ma, { tenHang: banMoi.productName });
  kiem(`lọc thay thế: hàng của ${capThay.moi.soHieu} với mã mới không còn bị ${capThay.cu.soHieu} (đã bị thay thế) kéo vào danh sách`, macDinh.daDoiChieu === true && !coBanCu(macDinh));
  const theoMaCu = TL.traDoiChieuTienLeCuoi(capThay.cu.ma, { tenHang: banMoi.productName });
  kiem("lọc thay thế: ai còn khai mã cũ cho hàng đó vẫn bị báo lệch và cần người soát, vì bản thay thế còn hiệu lực",
    theoMaCu.khop === false && theoMaCu.reviewNeeded === true && theoMaCu.tienLeKhac.some((t) => t.soTb === capThay.moi.soHieu));
  napLai(true);
  const tatLoc = TL.traDoiChieuTienLeCuoi(capThay.moi.ma, { tenHang: banMoi.productName });
  kiem("lọc thay thế: đặt HS_LOC_TB_THAY_THE=false thì trở lại như trước, bản cũ xuất hiện lại", coBanCu(tatLoc));
}
napLai(false);
TL.datBoLocKhoTienLe(({ soTb }) => soTb !== (capThay ? capThay.moi.soHieu : ""));
kiem("lọc thay thế: bộ lọc của thước đo vẫn chạy cùng lúc với bộ lọc thay thế", capThay ? !TL.napKhoTienLe().some((x) => x.soTb === capThay.moi.soHieu || (x.soTb === capThay.cu.soHieu && x.ngay === capThay.cu.ngay)) : false);
TL.datBoLocKhoTienLe(null);
const coLoc = docJson("data/luat/bang-co.json").co.find((c) => c.ten === CO_LOC);
kiem("lọc thay thế: dùng lại công tắc sẵn có HS_LOC_TB_THAY_THE, không thêm công tắc mới", Boolean(coLoc) && docJson("data/luat/bang-co.json").co.length <= 114);

xong();
