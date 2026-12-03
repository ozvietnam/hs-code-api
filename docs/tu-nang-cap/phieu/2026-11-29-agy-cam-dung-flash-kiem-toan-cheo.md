# Phiếu Tự Nâng Cấp

- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** Quy trình kiểm toán chéo đội `agy` (`#1922`)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Gọi tác nhân kiểm toán độc lập với `Model: "flash"`, vi phạm luật cứng cấm dùng mô hình nhẹ `flash` làm người phản biện hay người soát.
- **Luật vi phạm:** Luật chọn mô hình người phản biện & người soát độc lập (`ADR-0011`, `#1922`, `#2521`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Cấm tuyệt đối truyền `flash` cho người phản biện hoặc người kiểm toán độc lập trên mọi kho; bắt buộc dùng `gemini-4-argon-high` hoặc `gemini-4-carbon-high` và ghi rõ `actualModel` trích từ nhật ký phiên chạy thật vào báo cáo bàn giao.
- **Lần thứ mấy:** 1
