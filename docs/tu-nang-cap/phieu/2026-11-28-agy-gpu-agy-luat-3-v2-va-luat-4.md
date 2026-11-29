# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 4
- **Ngày:** 27–28/11/2026
- **Thợ:** `agy`, `gpu-agy`
- **Thẻ / PR:** `M-82` (`39.26` `#2489`, `84.71` `#2494`, `73.26` `#2440`/`#2508`)
- **Mô hình đang chạy:** `gemini-4-neon-high`, `gemini-4-hydrogen-tiered-xhigh`, `carbon-high`
- **Lỗi (1 câu):** Lượt đọc đầu đóng nghĩa trục đơn trị (`daTri: false`, `tapDu` giả) và ghi `"không giao thoa"` thiếu câu luật; người phản biện cũng vi phạm Luật 4 khi tự thêm chữ ngoài câu trích để thu hẹp dòng `7326.20.50`.
- **Luật vi phạm:** `ADR-0011`, Luật đọc 3 & Luật đọc 4
- **Gốc quy trình:** `skill mơ hồ`
- **Đã nâng cấp gì:** Nâng cấp Luật 3 v2 (câu hỏi bắt buộc *"một món hàng có thể vừa là A vừa là B không?"*) và Luật 4 áp cho cả người phản biện trong `.agents/skills/doc-mot-lan/SKILL.md`, đồng thời thêm máy tự kéo `dinhNghiaCungPhan` + bộ test `scripts/test-doc-mot-lan.mjs` (`#2494`, `#2512`).
- **Lần thứ mấy:** 2
