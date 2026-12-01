# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 14
- **Ngày:** 29/11/2026
- **Thợ:** `QT`
- **Thẻ / PR:** `M-83` / `#2529` (`#2506`)
- **Mô hình đang chạy:** `gemini-4-argon-high`
- **Lỗi (1 câu):** Luật bằng chứng V1.1 cho phép dùng cụm nêu bản chất hàng làm bằng chứng trả `KHONG` nên để hở khe cho mô hình lấy tên hàng chung trả `KHONG` ở câu nhánh có trục, khiến 6 ca `RE_NHANH` rơi vào nhánh khác hoặc "Loại khác".
- **Luật vi phạm:** `ADR-0012` (cổng máy kiểm bằng chứng câu nhánh theo trục)
- **Gốc quy trình:** `đầu bài QT để hở luật bằng chứng ở câu nhánh`
- **Đã nâng cấp gì:** Nâng cấp `kiemHopLeBangChung` trong `scripts/di-bang/di-bang.mjs`: trên câu nhánh có `truc` trong bảng con (giữ nguyên luật V1.1 cho câu loại trừ vế 0 `DU_KIEN`), câu trả lời `KHONG` chỉ hợp lệ khi `bangChung` nêu giá trị khác trên cùng trục (khớp `tap`/`trich` anh em cùng `truc`) hoặc phủ định trực tiếp giá trị đó, không khớp tự đổi sang `KHONG_RO`; bổ sung 4 ca kiểm thử máy V1.2 (nâng tổng lên 35 ca) trong `scripts/test-di-bang.mjs`.
- **Lần thứ mấy:** 1
