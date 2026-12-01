# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 17
- **Ngày:** 29/11/2026
- **Thợ:** `5060-agy`
- **Thẻ / PR:** `#2541` (`tra-tho`, `#1922`)
- **Mô hình đang chạy:** `gemini-4-argon-high`
- **Lỗi (1 câu):** Bộ canh việc dùng chung `canh-viec.mjs` chưa lọc tác giả bình luận, issue và nhãn theo tài khoản chủ kho trên kho công khai nên tài khoản lạ bình luận cũng có thể đánh thức trạm.
- **Luật vi phạm:** Luật nhận việc an toàn trên kho công khai (`#1922`, `#2541`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Thêm lọc tác giả mặc định chỉ nhận chủ kho (`--tac-gia` để đổi) theo chế độ đóng an toàn cho bình luận, issue, nhãn và sự kiện PR trong `.agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs` (bỏ qua người ngoài và đếm `BO_QUA_NGUOI_NGOAI=<n>`), bổ sung Luật 8 vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md`, thêm kiểm máy ca ngược `scripts/test-canh-viec.mjs` vào `scripts/danh-sach-test.txt` và đồng bộ plugin cục bộ.
- **Lần thứ mấy:** 1
