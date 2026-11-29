# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 6
- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `M-82` (Chương 83) / `#2519`
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Bản ghi `ma8` của Chương 83 thiếu trường `lyDo` tóm tắt căn cứ chốt `ĐÚNG` hoặc `CHƯA ĐỦ DỮ KIỆN` cho người đọc (ghi chú không chặn của QT).
- **Luật vi phạm:** `ADR-0011` mục 3 (khuôn `ma8` đầy đủ lý do)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Bổ sung quy tắc giữ trường `lyDo` trên mọi phần tử `ma6`/`ma8` vào `.agents/skills/doc-mot-lan/SKILL.md` và cập nhật bộ lắp ráp chương tự sinh `lyDo` từ điều kiện đường đi/điểm mơ hồ kể từ Chương 48 trở đi.
- **Lần thứ mấy:** 1
