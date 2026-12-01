# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 10
- **Ngày:** 29/11/2026
- **Thợ:** `gpu-agy`
- **Thẻ / PR:** `M-82` (Chương 87 `#2523` → bắt bởi `#2521` + `#2524`)
- **Mô hình đang chạy:** `gemini-4-neon-high`
- **Lỗi (1 câu):** Ghi nhầm tên vai ong `antigravity-ong-1-m82` vào `nhom.nguoiDoc` của `87/8708.json` thay vì tên mô hình thật `gemini-4-neon-high` đã ghi ở `diem-mo-ho.jsonl` và `soat-5-luat-c87-argon.json`.
- **Luật vi phạm:** `ADR-0011` mục 1 & Luật 6 (`#1922`, `#2521`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Cổng kết hợp `kiemMoHinhDocMotLan` (`#2521`) + `test-doc-mot-lan-toan-kho.mjs` (`#2524`) tự động bắt đỏ ngay khi gộp `origin/main`; chuẩn hoá `87/8708.json` về `gemini-4-neon-high`.
- **Lần thứ mấy:** 1
