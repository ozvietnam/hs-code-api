# Phiếu Tự Nâng Cấp

- **Ngày:** 05/12/2026
- **Thợ:** `mac-agy`
- **Thẻ / PR:** `#2700` / `#2705, #2710`
- **Mô hình đang chạy:** `gemini-3.1-pro`
- **Lỗi (1 câu):** Sửa `data/so-tay/3926.json` (thêm cạnh loại trừ sang `3916`/`5604`) làm đổi `vanTayGoi` của cả `doc-mot-lan/39/3926.json` lẫn nhóm khác chương `doc-mot-lan/56/5604.json`, nhưng chỉ phát hiện sau khi đẩy lên CI chạy lát `test-doc-mot-lan-toan-kho.mjs` (tái phát lần 2 trong cùng ngày trên `#2705` và `#2710`).
- **Luật vi phạm:** ADR-0011 mục 2.5 (đóng dấu `vanTayGoi` khi gói thay đổi) và Luật 5 (`#1922`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Tạo cổng kiểm nhanh `scripts/kiem-van-tay-khi-sua-so-tay.mjs` tự dò `data/so-tay/<nhom>.json` đã sửa và khoanh vùng mọi nhóm đích/nguồn liên quan trong `data/ho-so-ma/doc-mot-lan/` (kể cả khác chương như `5604`), kèm bộ kiểm thuận/ngược `scripts/test-cong-van-tay-so-tay.mjs` đăng ký vào `scripts/danh-sach-test.txt`.
- **Lần thứ mấy:** 2
