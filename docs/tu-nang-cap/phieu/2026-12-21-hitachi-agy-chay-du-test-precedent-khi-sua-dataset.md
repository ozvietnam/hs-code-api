# Phiếu Tự Nâng Cấp

- **Ngày:** 21/12/2026
- **Thợ:** `hitachi-agy`
- **Thẻ / PR:** `#3085` / `#3209`
- **Mô hình đang chạy:** `Claude Opus 5.5 (High)`
- **Lỗi (1 câu):** Khi thêm khử trùng số hiệu tiền lệ trong `api/dataset.js` (`resource=precedents`), chưa kèm năm ban hành vào khoá khử trùng và chỉ chạy `test-2792-2794-2791-cap-de-nham.mjs` mà không chạy `scripts/test-precedent-tien-to.mjs` nên làm đỏ `test-shard (3/8)` trên CI.
- **Luật vi phạm:** Kỷ luật chạy đủ bộ kiểm thử hồi quy liên quan trước khi mở PR & Chỉ thị tự nâng cấp (`#1922`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Bổ sung mục 8 (`Precedents Endpoint Regression Gate`) vào cuối `.agents/skills/oz-hs-code-ops/SKILL.md` bắt buộc chạy trọn cụm `scripts/test-precedent-*.mjs` và kiểm tra trùng số hiệu khác năm ban hành khi sửa `resource=precedents`, đồng thời nâng cấp `khuTrungTienLeTheoSoHieu` giữ tách biệt văn bản khác năm (`38249999` `1981/TB-TCHQ` năm `2019` vs `2020`) và hỗ trợ `?raw=1`.
- **Lần thứ mấy:** 1
