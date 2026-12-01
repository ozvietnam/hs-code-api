# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 19
- **Ngày:** 29/11/2026
- **Thợ:** `QT`
- **Thẻ / PR:** `M-83` V1.4 → V1.5 (`#2506`, `#2548`)
- **Mô hình đang chạy:** `gemini-4-argon-high`
- **Lỗi (1 câu):** Bên trong bảng anh em ở V1.4, bộ định tuyến vẫn đòi loại âm toàn bộ anh em theo luật bằng chứng V1.2 khiến 45/66 ca đủ dữ kiện kẹt `RE_NHANH` dù 29 ca đã có nhánh con `CO` kèm bằng chứng nguyên văn, đồng thời nạp mới 5 chương và cắt top 6 `timTruoc` làm mất 4 ca nhóm `85.16`.
- **Luật vi phạm:** `ADR-0012` (nhận diện dương trên trục đơn trị `daTri:false`, bảo toàn luật chặt "Loại khác" và tách `CAN_DONG_CO_CU`)
- **Gốc quy trình:** `skill mơ hồ`
- **Đã nâng cấp gì:** Nâng cấp `scripts/di-bang/di-bang.mjs` lên V1.5 theo 5 mục QT: (1) anh em cùng `truc` đơn trị (`daTri:false`) có đúng 1 nhánh có tên `CO` thì đi thẳng xuống nhánh đó, các anh em cùng trục rời nhau coi như `KHONG`; (2) anh em khác trục / `daTri:true` / có `CANH_TRANH` hoặc `GIAI_CHONG` giữ lại hỏi (tối đa 3) và khôi phục thuần V1.2 ở bảng con; (3) giữ luật chặt cho "Loại khác" và nhánh phần bù `... khác` thua `TRU`, cộng thêm hàng rào kiểm phạm vi chuyên dụng (`công nghiệp`, `y tế`, `phòng thí nghiệm`, `hàng không`) trên câu trả lời `CO` ở bảng con; (4) nạp đủ 16 chương `doc-mot-lan`, gộp các vế đơn lẻ bổ nghĩa cùng câu định nghĩa nhóm (14 nhóm như `8302`/`8418`/`8438`/`8479`) về điều kiện VÀ và trả riêng `CAN_DONG_CO_CU` (0 câu hỏi) khi ứng viên ngoài 16 chương đứng cao hơn; (5) lấy 10 ứng viên `timTruoc` (không sửa `lib/`), kèm 8 ca kiểm máy mới (gồm ca làm tay `8516-T19`, hồi quy `3926-8` và `8516-T26b`, tổng 63/63 ca xanh; đo thật 165 ca: `0` nhầm mã 8 số, `0/72` lọt `RE_NHANH`, `21/71` `VE_DONG` chốt ngay, `13` `CAN_DONG_CO_CU`) trong `scripts/test-di-bang.mjs`.
- **Lần thứ mấy:** 1
