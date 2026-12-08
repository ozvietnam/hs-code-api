#!/usr/bin/env node
/**
 * scripts/test-hau-kiem-to-khai-tham-chieu.mjs — Kiểm nghiệm mẫu 20 dòng tờ khai tham chiếu 2 trục
 * (Mã HS chạy mù: KHOP / LECH / THIEU_DU_KIEN + Mô tả khai báo ECUS: thiếu / thừa / cắt 200 ký tự).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const {
  O_KET_QUA,
  NHAN_MO_TA,
  hauKiemMotDongToKhai,
  hauKiemLoToKhaiThamChieu,
} = require(path.join(GOC, 'lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js'));
const { ghim, chu } = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));
const { thongTinNutBieu } = require(path.join(GOC, 'lib/tri-thuc/bac-bieu.js'));

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const trichAnhEm = (id) => (thongTinNutBieu(id)?.phamViTru || []).map((sId) => ({ id: sId, cau: chu(sId) }));

let dat = 0;
let sai = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.error(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

// Bộ chọn xác định cho đúng 2 ca đủ dữ kiện hoàn chỉnh (mô phỏng chặng Phản biện đã chốt 8 số + kiemVet),
// các ca khác vẫn đi nguyên luồng tất định thuần.
function chonDaiDienVongLoai(goi, uuTienId) {
  const ds = Array.isArray(goi?.luaChon) ? goi.luaChon : [];
  const muc = ds.find((l) => l.id === uuTienId) || ds[0];
  if (!muc) return { quyetDinh: 'DUNG_HOI', lyDo: 'Rỗng lựa chọn.' };
  return { quyetDinh: 'CHON', chon: muc.id, trich: [{ id: muc.id, cau: chu(muc.id) }] };
}

function chonBuocChoMau(goi, ctx) {
  const txt = `${ctx?.dauVao?.tenHang || ''} ${ctx?.dauVao?.moTa || ''}`.toLowerCase();
  if (txt.includes('móng tay nhân tạo') && txt.includes('làm đẹp')) {
    if (goi.nut === null) {
      if (ctx?.vongDauBang === 'VONG_LOAI' && !(goi.luaChon || []).some((l) => l.id === 'bieu:3926')) {
        return chonDaiDienVongLoai(goi, 'bieu:3926');
      }
      return {
        quyetDinh: 'CHON',
        chon: 'bieu:3926',
        trich: [
          { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' },
          { id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' },
          { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
        ],
      };
    }
    if (goi.nut === 'bieu:3926') return { quyetDinh: 'CHON', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }, ...trichAnhEm('bieu:392690')] };
    if (goi.nut === 'bieu:392690') return { quyetDinh: 'CHON', chon: 'bieu:3926909', trich: [...trichAnhEm('bieu:3926909')] };
    if (goi.nut === 'bieu:3926909') {
      return {
        quyetDinh: 'CHON',
        chon: 'bieu:39269099',
        trich: [
          { id: 'bieu:39269099', cau: 'Loại khác' },
          { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' },
          ...trichAnhEm('bieu:39269099'),
        ],
      };
    }
  }
  if (txt.includes('động cơ bước') && txt.includes('24w') && txt.includes('không dùng cho xe')) {
    if (goi.nut === null) {
      if (ctx?.vongDauBang === 'VONG_LOAI' && !(goi.luaChon || []).some((l) => l.id === 'bieu:8501')) {
        return chonDaiDienVongLoai(goi, 'bieu:8501');
      }
      return {
        quyetDinh: 'CHON',
        chon: 'bieu:8501',
        trich: [
          { id: 'bieu:8501', cau: 'Động cơ điện và máy phát điện (trừ tổ máy phát điện)' },
          { id: 'phan:XVI:cg:1:a', cau: 'bằng plastic thuộc Chương 39' },
        ],
      };
    }
    if (goi.nut === 'bieu:8501') return { quyetDinh: 'CHON', chon: 'bieu:850110', trich: [{ id: 'bieu:850110', cau: '- Động cơ có công suất không quá 37,5 W:' }] };
    if (goi.nut === 'bieu:850110') return { quyetDinh: 'CHON', chon: 'bieu:850110:td1', trich: [{ id: 'bieu:850110:td1', cau: '- - Động cơ một chiều:' }] };
    if (goi.nut === 'bieu:850110:td1') return { quyetDinh: 'CHON', chon: 'bieu:8501102', trich: [{ id: 'bieu:8501102', cau: '- - - Động cơ bước:' }] };
    if (goi.nut === 'bieu:8501102') {
      return {
        quyetDinh: 'CHON',
        chon: 'bieu:85011029',
        trich: [
          { id: 'bieu:85011029', cau: '- - - - Loại khác' },
          { id: 'en:85011029', cau: 'Electric motors; of an output not exceeding 37.5W' },
          ...trichAnhEm('bieu:85011029'),
        ],
      };
    }
  }
  return { quyetDinh: 'DUNG_HOI', lyDo: 'Cần thêm dữ kiện hoặc đối chiếu luật.' };
}

const MO_TA_CAT_200 = 'Van điện từ điều khiển khí nén thân hợp kim nhôm model SY5120-5LZD-01 dùng cho hệ thống đóng mở khí nén trong dây chuyền lắp ráp tự động điện áp 24VDC công suất cuộn hút 1.8W kích thước ren 1/8 inch,';

const BO_MAU_20 = [
  // 1-2: KHOP đầy đủ 8 số
  { stt: 1, ten: 'Móng tay nhân tạo bằng nhựa plastic dạng miếng đúc khuôn dùng dán trang trí làm đẹp, mới 100 phần trăm', maDaKhai: '39269099', soDong: 12 },
  { stt: 2, ten: 'Động cơ bước một chiều công suất 24W điện áp 24V model 57CM22C dùng truyền động máy tự động, không dùng cho xe cơ giới hay nhóm 84.15/84.18/84.50/85.09/85.16', maDaKhai: '85011029', soDong: 18 },
  // 3-6: LECH rõ ràng (chạy mù mã khác hoàn toàn hoặc mã không tồn tại)
  { stt: 3, ten: 'Móng tay nhân tạo bằng nhựa plastic dạng miếng đúc khuôn dùng dán trang trí làm đẹp, mới 100 phần trăm', maDaKhai: '33049990', soDong: 9 },
  { stt: 4, ten: 'Túi đựng máy tính xách tay chống sốc bằng vải polyester có khóa kéo', maDaKhai: '99999999', soDong: 4 },
  { stt: 5, ten: 'Bơm nước ly tâm trục ngang bằng inox 220V dùng bơm nước sạch công nghiệp', maDaKhai: '39269099', soDong: 15 },
  { stt: 6, ten: 'Bu lông lục giác ngoài bằng thép không gỉ M8x30 dùng lắp ghép cơ khí', maDaKhai: '94054290', soDong: 7 },
  // 7-14: THIEU_DU_KIEN (phần nhiều đúng nhóm 4 số nhưng thiếu thông số quyết định bậc 6-8 hoặc thiếu trường chương)
  { stt: 7, ten: 'Tấm mica chịu lực trong suốt, vật liệu nhựa acrylic PMMA, dạng tấm phẳng', maDaKhai: '68141000', soDong: 6 },
  { stt: 8, ten: 'Động cơ bước model 57CM22C mới 100 phần trăm', maDaKhai: '85011029', soDong: 21 },
  { stt: 9, ten: 'Bơm nước ly tâm bằng inox 220V công suất 1.5kW', maDaKhai: '84137099', soDong: 14 },
  { stt: 10, ten: 'Đèn bàn LED học sinh dùng chiếu sáng trong nhà', maDaKhai: '94052190', soDong: 8 },
  { stt: 11, ten: 'Ống thép không gỉ hàn thẳng phi 25mm dùng dẫn nước', maDaKhai: '73064090', soDong: 5 },
  { stt: 12, ten: 'Biến tần điều khiển tốc độ động cơ 3 pha 380V', maDaKhai: '85044090', soDong: 11 },
  { stt: 13, ten: 'Bình nhựa rỗng có nắp vặn dùng đựng mỹ phẩm 100ml', maDaKhai: '39233090', soDong: 6 },
  { stt: 14, ten: 'Củ sạc nhanh điện thoại cổng Type-C 20W 220V', maDaKhai: '85044090', soDong: 10 },
  // 15-20: Lỗi mô tả ECUS (cụt 200 ký tự, từ chung chung, lời rao, nhồi mã HS, PII tự che)
  { stt: 15, ten: MO_TA_CAT_200, maDaKhai: '84812090', soDong: 16 },
  { stt: 16, ten: 'Phụ kiện các loại hàng khác dùng cho máy móc công nghiệp', maDaKhai: '84799040', soDong: 13 },
  { stt: 17, ten: 'Đèn trang trí các loại giá rẻ liên hệ zalo 0900000001 hàng đẹp', maDaKhai: '94054990', soDong: 3 },
  { stt: 18, ten: 'Gioăng cao su làm kín mặt bích 40169390 bằng cao su lưu hóa', maDaKhai: '40169390', soDong: 4 },
  { stt: 19, ten: 'Vít tự khoan bằng thép cacbon M4x16 dùng bắn tôn', maDaKhai: '73181490', soDong: 19 },
  { stt: 20, ten: 'Bánh xe đẩy hàng chịu tải bằng cao su có càng thép', maDaKhai: '87169099', soDong: 7 },
];

const kqLo = await hauKiemLoToKhaiThamChieu(BO_MAU_20, { chonBuoc: chonBuocChoMau });

console.log('=== TONG HOP MAU 20 DONG ===', JSON.stringify(kqLo.thongKe));

check(
  'HK.01 Đủ 20 dòng và tổng lượt tờ khai đúng',
  kqLo.thongKe.tongDong === 20 && kqLo.thongKe.tongLuotToKhai === 208,
  `${kqLo.thongKe.tongDong} dòng / ${kqLo.thongKe.tongLuotToKhai} lượt`,
);

const d1 = kqLo.ketQuaTungDong.find((x) => x.stt === 1);
const d2 = kqLo.ketQuaTungDong.find((x) => x.stt === 2);
check(
  'HK.02 Ca đúng đủ thông số -> KHOP và sinh ứng viên Từ điển chuẩn cuối chuỗi',
  d1?.o === O_KET_QUA.KHOP
    && d2?.o === O_KET_QUA.KHOP
    && kqLo.thongKe.soKhop === 2
    && kqLo.thongKe.soUngVienTuDienChuan === 2,
  `soKhop=${kqLo.thongKe.soKhop}, ungVien=${kqLo.thongKe.soUngVienTuDienChuan}`,
);

const d3 = kqLo.ketQuaTungDong.find((x) => x.stt === 3);
const d4 = kqLo.ketQuaTungDong.find((x) => x.stt === 4);
const d5 = kqLo.ketQuaTungDong.find((x) => x.stt === 5);
const d6 = kqLo.ketQuaTungDong.find((x) => x.stt === 6);
check(
  'HK.03 Ca lệch bản chất hoặc mã không tồn tại -> LECH kèm canCuCau ghim thật',
  d3?.o === O_KET_QUA.LECH
    && d4?.o === O_KET_QUA.LECH
    && d5?.o === O_KET_QUA.LECH
    && d6?.o === O_KET_QUA.LECH
    && kqLo.thongKe.soLech >= 4,
  `soLech=${kqLo.thongKe.soLech}`,
);

check(
  'HK.04 Danh sách lệch ưu tiên xếp giảm dần theo soDong',
  kqLo.danhSachLechUuTien.length === kqLo.thongKe.soLech
    && kqLo.danhSachLechUuTien[0].soDong >= kqLo.danhSachLechUuTien[kqLo.danhSachLechUuTien.length - 1].soDong,
);

const khopVaLech = kqLo.ketQuaTungDong.filter((x) => x.o === O_KET_QUA.KHOP || x.o === O_KET_QUA.LECH);
check(
  'HK.05 Mọi dòng KHOP và LECH đều có canCuCau ghim hợp lệ 100 phần trăm trong data/luat-goc',
  khopVaLech.length > 0 && khopVaLech.every((x) => Array.isArray(x.canCuCau) && x.canCuCau.length > 0 && x.canCuCau.every((c) => ghim(c.idCau, c.trich).ok)),
);

const d8 = kqLo.ketQuaTungDong.find((x) => x.stt === 8);
check(
  'HK.06 Mô tả đúng nhóm nhưng thiếu công suất (8501) -> THIEU_DU_KIEN + khopNhom4=true + thiếu thông số Trục 2',
  d8?.o === O_KET_QUA.THIEU_DU_KIEN
    && d8?.khopNhom4 === true
    && d8?.moTaEcus?.nhanMoTa !== NHAN_MO_TA.DU_CHUAN,
);

const d15 = kqLo.ketQuaTungDong.find((x) => x.stt === 15);
const d16 = kqLo.ketQuaTungDong.find((x) => x.stt === 16);
const d17 = kqLo.ketQuaTungDong.find((x) => x.stt === 17);
const d18 = kqLo.ketQuaTungDong.find((x) => x.stt === 18);
check(
  'HK.07 Trục 2 bắt trúng cụt 200 ký tự, từ chung chung, lời rao và nhồi mã HS',
  d15?.moTaEcus?.biCat200KyTu === true
    && d16?.moTaEcus?.canhBaoThuaMoHo?.some((c) => c.ma === 'TU_CHUNG_CHUNG_CAM_KHAI')
    && d17?.moTaEcus?.canhBaoThuaMoHo?.some((c) => c.ma === 'LOI_RAO_THUA')
    && d18?.moTaEcus?.canhBaoThuaMoHo?.some((c) => c.ma === 'NHUNG_MA_HS_TRONG_MO_TA'),
);

check(
  'HK.08 Che sạch SĐT/PII khi nạp dòng tờ khai',
  !/0900000001/.test(JSON.stringify(d17)),
);

// Ca 9: Bảo đảm chạy MÙ thật sự — cùng 1 mô tả nhưng đổi maDaKhai khác nhau không làm đổi maTheoLuat/ungVienNhom4Pheu
const mA = await hauKiemMotDongToKhai({ stt: 'a', ten: 'Bơm nước ly tâm bằng inox 220V công suất 1.5kW', maDaKhai: '84137099' });
const mB = await hauKiemMotDongToKhai({ stt: 'b', ten: 'Bơm nước ly tâm bằng inox 220V công suất 1.5kW', maDaKhai: '39269099' });
check(
  'HK.09 Chạy mù thật: maTheoLuat và ungVienNhom4Pheu bất biến khi đổi maDaKhai',
  JSON.stringify(mA.ungVienNhom4Pheu) === JSON.stringify(mB.ungVienNhom4Pheu)
    && mA.maTheoLuat === mB.maTheoLuat
    && mB.o === O_KET_QUA.LECH,
);

// Ca 10: Vệ sinh 0 ký tự phần trăm ASCII trong mã nguồn, test và kết quả JSON
const srcMod = fs.readFileSync(path.join(GOC, 'lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js'), 'utf8');
const srcTest = fs.readFileSync(__filename, 'utf8');
const outJson = JSON.stringify(kqLo);
check(
  'HK.10 Không chứa ký tự phần trăm ASCII trong mã nguồn, test và kết quả đầu ra',
  !srcMod.includes(KY_TU_PHAN_TRAM) && !srcTest.includes(KY_TU_PHAN_TRAM) && !outJson.includes(KY_TU_PHAN_TRAM),
);

console.log(`test-hau-kiem-to-khai-tham-chieu: ${dat} passed, ${sai} failed`);
process.exit(sai === 0 ? 0 : 1);
