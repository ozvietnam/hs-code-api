# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 9
- **Ngày:** 29/11/2026
- **Thợ:** `gpu-agy`
- **Thẻ / PR:** `M-84` / `#2520` (`tra-tho`)
- **Mô hình đang chạy:** `gemini-4-neon-high`
- **Lỗi (1 câu):** Đem tên trục dạng mã không dấu vào câu khách (1.144/1.757 câu) và để 147 nhãn lựa chọn dài hơn 160 ký tự (dài nhất 1.295 ký tự).
- **Luật vi phạm:** ADR-0012 & đề bài `#2514` (câu khách tự nhiên theo chữ biểu, cắt mệnh đề đầu cho nhãn lựa chọn)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Bỏ hoàn toàn `truc` khỏi câu khách (`dungCauKhachChuong`), cắt mệnh đề đầu giữ số nhóm trong ngoặc bảo đảm mọi `nhan <= 160` ký tự (`lamGiauNhanTuBieu`), đồng thời thêm kiểm máy `kiemCauKhachSach` (chặn cả `snake_case`, `camelCase`, tên trục viết bằng dấu cách không dấu, câu thiếu `?` và `nhan > 160`) trong `scripts/ho-so-ma/lop-di-bang.mjs` kèm ca thử ngược trong `scripts/test-lop-di-bang.mjs` (`#2520`).
- **Lần thứ mấy:** 1
