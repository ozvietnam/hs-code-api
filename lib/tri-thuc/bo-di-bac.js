// lib/tri-thuc/bo-di-bac.js — Chặng Đ1 Trục chính H4 (ADR-0004, ADR-0013, ADR-0014):
// Bộ đi bậc từng cấp 4 -> 6 -> :tdN -> 8 theo Quy tắc 1 & Quy tắc 6, cắm Cửa A/B/C và 6 mũi S1..S6.
// - Không sửa đường khách (api/, lib/engine-loop.js); bật cuốn chiếu trên đường khách là việc của mốc H5.
// - Mặc định dùng gói đủ (goiBac({ ..., du: true })) để giữ trọn nguyên văn điều kiện anh em, điểm mơ hồ và dẫn chiếu.
// - Mọi kết luận 8 số đều phải qua cổng Cửa C (kiemVet.dat === true) và kiểm neo bậc + hàng rào Chương 98;
//   nếu không đạt thì hạ cấp bắt buộc (CHUA_DU_CAN_CU), tuyệt đối không chốt giả.
// - Tiền lệ TB-TCHQ (Hướng F) chỉ đối chiếu ở cuối: lệch mã thì gắn reviewNeeded=true, tuyệt đối không đổi mã theo tờ khai.
// - Chương chưa có từ điển tên thị trường (nguon: "thi-truong:...") trả rõ CHUA_PHU_TU_DIEN để động cơ cũ tiếp quản.
'use strict';

const {
  PHIEN_BAN_H4,
  TRANG_THAI_H4,
  danhSachChuongDaPhuTuDien,
  kiemPhuTuDienChuong,
  napCongBanChatS1b,
  napPheuHopNhat,
  chiaBangDauBac4,
} = require('./bo-di-bac/nen-tang');
const { chuoiNutTuBac4, xayVetDayDuTuMa } = require('./bo-di-bac/cay-va-vet');
const { chonBuocTatDinh, taoBoChonMiniMax } = require('./bo-di-bac/bo-chon');
const { traDoiChieuTienLeCuoi, tinhBacDaChungMinhH4 } = require('./bo-di-bac/tien-le-va-hop-dong');
const { diBacPhanLoai } = require('./bo-di-bac/pha-di-bac');
const { chuKyKetQuaH4, doBacThangH4, lamNongBoDiBac } = require('./bo-di-bac/do-bac-thang');

module.exports = {
  PHIEN_BAN_H4,
  TRANG_THAI_H4,
  danhSachChuongDaPhuTuDien,
  kiemPhuTuDienChuong,
  napCongBanChatS1b,
  napPheuHopNhat,
  chiaBangDauBac4,
  chuoiNutTuBac4,
  xayVetDayDuTuMa,
  chonBuocTatDinh,
  taoBoChonMiniMax,
  traDoiChieuTienLeCuoi,
  tinhBacDaChungMinhH4,
  chuKyKetQuaH4,
  diBacPhanLoai,
  doBacThangH4,
  lamNongBoDiBac,
};
