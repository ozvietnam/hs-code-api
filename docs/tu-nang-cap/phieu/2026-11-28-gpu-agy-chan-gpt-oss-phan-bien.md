# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 1
- **Ngày:** 28/11/2026
- **Thợ:** `gpu-agy`
- **Thẻ / PR:** `M-82` / `#2483`
- **Mô hình đang chạy:** `gpt-oss:120b`
- **Lỗi (1 câu):** Dùng mô hình cục bộ `gpt-oss:120b` làm người phản biện thay vì mô hình mạnh khác dòng với người đọc.
- **Luật vi phạm:** `ADR-0011` mục 1 (phân vai `nguoiPhanBien`)
- **Gốc quy trình:** `skill mơ hồ`
- **Đã nâng cấp gì:** Thêm danh sách mô hình được phép/bị chặn (`kiemMoHinhDocMotLan`, chặn `gpt-oss`, `gemma`, `flash`, `lite`, `qwen`, `deepseek`) trong `scripts/ho-so-ma/doc-mot-lan.mjs` áp cho `DIEM_MO_HO`, `nhom.nguoiDoc`, `chuong.nguoiDoc` và tệp soát 5 luật + ca thử ngược `gpt-oss:120b` trong `scripts/test-doc-mot-lan.mjs`, đồng thời cập nhật `SKILL.md` (`#2521`).
- **Lần thứ mấy:** 1
