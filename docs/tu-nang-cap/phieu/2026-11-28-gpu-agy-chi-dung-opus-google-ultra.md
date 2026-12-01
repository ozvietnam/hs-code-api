# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 3
- **Ngày:** 28/11/2026
- **Thợ:** `gpu-agy`
- **Thẻ / PR:** `M-82` / `#1922`
- **Mô hình đang chạy:** `Claude Code (gói Pro rời)`
- **Lỗi (1 câu):** Định dùng thuê bao `Claude Code` gói Pro rời bên ngoài thay vì chỉ dùng bản Claude Opus tích hợp sẵn trong gói Google Ultra (Antigravity).
- **Luật vi phạm:** `ADR-0011` mục 1 & Chỉ thị mô hình CEO (`#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Bổ sung quy tắc cứng chỉ dùng mô hình trong gói Google Ultra Antigravity (với Claude chỉ được dùng Claude Opus có sẵn trong Google Ultra, cấm mọi gói Claude Pro/Max rời) vào `.agents/skills/doc-mot-lan/SKILL.md`, `.agents/skills/quan-ly-skill-va-ong/SKILL.md` và `.agents/prompts/ong-dieu-phoi.md`.
- **Lần thứ mấy:** 1
