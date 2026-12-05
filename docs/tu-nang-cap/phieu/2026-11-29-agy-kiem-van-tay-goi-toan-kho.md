# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 8
- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `M-82` (`#2512` → `#2483`)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Sửa bộ dựng gói bổ sung định nghĩa cùng Phần (`#2512`) gộp sau `#2508`/`#2511` nhưng chưa chạy `--kiem` cho toàn bộ các chương đã gộp nên làm lệch `vanTayGoi` ở Chương 73 (26 mục) và Chương 76 (2 mục).
- **Luật vi phạm:** `ADR-0011` mục 2.5 (đóng dấu `vanTayGoi` & rà điều kiện khi đổi gói đọc)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Rà soát và nâng 22 điều kiện vật liệu thép lên `DINH_NGHIA_LUAT`, đóng dấu lại `vanTayGoi` cho Chương 73 & 76, và thêm kiểm máy `scripts/test-doc-mot-lan-toan-kho.mjs` vào `scripts/danh-sach-test.txt` bắt buộc chạy `--kiem` cho mọi chương có trong `data/ho-so-ma/doc-mot-lan/`.
- **Lần thứ mấy:** 1
