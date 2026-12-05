# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 13
- **Ngày:** 29/11/2026
- **Thợ:** `5060-agy`
- **Thẻ / PR:** `M-83` / `#2525` (`#2506`)
- **Mô hình đang chạy:** `gemini-4-argon-high`
- **Lỗi (1 câu):** Người trả lời tự suy đoán `CO`/`KHONG` thay vì `KHONG_RO` trên 15 ca `RE_NHANH` ở V1.0 vì máy chưa buộc trả lời kèm bằng chứng nguyên văn, đồng thời cửa vào dùng `timCgct` bỏ sót nhóm `39.26` trên 2 ca và 12 ca khách thật bị `LOAI_CUA_NHOM`.
- **Luật vi phạm:** `ADR-0012` (cổng máy bằng chứng, cửa vào `timTruoc`, điều kiện `THAM_CHIEU`)
- **Gốc quy trình:** `đầu bài/skill thiếu luật bằng chứng`
- **Đã nâng cấp gì:** Thêm cổng máy `kiemHopLeBangChung` buộc mọi trả lời `CO`/`KHONG` khớp chuỗi con nguyên văn đầu vào (thiếu hoặc sai tự đổi sang `KHONG_RO`), chuyển cửa vào sang gọi trực tiếp `lib/tim-truoc.js` (`timTruoc`) có khóa tuần tự chống rò biến môi trường, xử lý `THAM_CHIEU` từ lớp M-84 `data/ho-so-ma/lop-di-bang/` không hỏi mô hình (chặn tự loại chéo hai chiều và dừng `CAN_CHUONG_NGOAI_KHO` khi gặp đích ngoài kho ưu tiên) trong `scripts/di-bang/di-bang.mjs` + 10 ca thử ngược/tất định V1.1 (gồm kiểm sạch lời nhắc không nhiễm đề vàng, `3926-X5`/`X6`, `Promise.all`) nâng tổng lên 31 ca trong `scripts/test-di-bang.mjs`.
- **Lần thứ mấy:** 1
