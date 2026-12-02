# Phiếu Tự Nâng Cấp

- **Ngày:** 02/12/2026
- **Thợ:** `mac-agy`
- **Thẻ / PR:** `#2600` / `#2637, #2642`
- **Mô hình đang chạy:** `gemini-4-carbon-high`
- **Lỗi (1 câu):** Khi các PR cuối của Lô A1–A2 (`agy/mac-agy-2600-m88-*`) tự động gộp vào `main` và thẻ phụ thuộc chéo `#2604` đứng im hơn 4 giờ, `canh-viec.mjs` bỏ sót nhánh tiền tố `agy/mac-agy-*` và không nhắc báo hai kênh hộp thư MCP `[qt]` (`ai-memory`) lẫn cảnh báo nghẽn chéo.
- **Luật vi phạm:** Luật Hộp thư QT ↔ Antigravity (`#1544`) và Luật 5 (`#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Sửa `canh-viec.mjs` nhận diện đúng nhánh `agy/<tram>-...`, phát sự kiện `ALL_STATION_PRS_MERGED` (nhắc gửi thư MCP `memory_message_send` với `from_agent: "antigravity-cli"`, tiêu đề `[qt] ...`) và cờ `--phu-thuoc` / `--nghen-phut` phát `DEPENDENCY_ISSUE_STALE`; thêm 5 ca kiểm thuận/ngược trong `scripts/test-canh-viec.mjs` và bổ sung Luật 9 vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md` cùng `.agents/prompts/ong-dieu-phoi.md`.
- **Lần thứ mấy:** 1
