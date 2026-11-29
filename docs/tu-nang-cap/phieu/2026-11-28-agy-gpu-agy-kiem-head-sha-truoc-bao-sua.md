# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 5
- **Ngày:** 28/11/2026
- **Thợ:** `agy`, `gpu-agy`
- **Thẻ / PR:** `#1922` / các PR sửa nhận xét
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Bình luận báo `"đã sửa"` trước khi đẩy commit mới lên nhánh từ xa khiến mã `head_sha` trên GitHub chưa thay đổi khi xin chấm lại.
- **Luật vi phạm:** Quy tắc bàn giao & soát lại PR (`#1922`, `CLAUDE.md`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Bổ sung Luật bắt buộc kiểm `git rev-parse HEAD` khớp `origin/<nhánh>` và xác nhận `head_sha` mới trên PR trước khi đăng bình luận báo sửa vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md` và `.agents/prompts/ong-dieu-phoi.md`.
- **Lần thứ mấy:** 1
