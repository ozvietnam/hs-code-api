# Phiếu Tự Nâng Cấp

- **Ngày:** 29/11/2026
- **Thợ:** `5060-agy` (Qoder)
- **Thẻ / PR:** `M-83` / `#2506`
- **Mô hình đang chạy:** `gemini-4-argon-high` (dòng trả lời M-83 — lượt đo của phiếu này dùng 0 lượt gọi mô hình, chỉ tái chạy vết đã lưu)
- **Lỗi (1 câu):** Bài kiểm tái chạy vết chưa có cổng chặn việc khoá cứng số đo hoặc so nguyên byte báo cáo với dữ liệu sống, nên khi luật đổi thì phép kiểm vỡ oan và quy mô việc bị đo sai (bài học `#2558` @ `9ef314fc6`).
- **Luật vi phạm:** Chỉ đạo tự nâng cấp `#1922` (bước 2 "nâng cấp trước, sửa sau", luật thép lần 2) và việc kế do QT giao tại `#2506#issuecomment-7255492477`.
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** (1) Cổng bất biến tái chạy vết trong bộ chạy Bước 2 `scripts/di-bang/chay-v1-6-buoc-2.mjs`: chạy thêm lượt NỀN tắt R1 rồi đối chiếu với vết V1.5 đã lưu, báo riêng "lệch do bộ chạy lại" (đích 0) và "lệch do luật đổi sau lúc ghi vết" (đếm riêng, không tính sai), đo được `khớp + thiếuTraLời = 165/165`; (2) chế độ `--replay` đo hiệu lực việc gộp câu hỏi với 0 lượt gọi mô hình; (3) ca kiểm máy mới (ca 68) trong `scripts/test-di-bang.mjs`: `4016-9` và `4016-18` hỏi đúng 1 câu lượt đầu dạng chọn `phamtru:<nút>` có lựa chọn "không thuộc nhóm nào", `3926-8` gộp 2 phạm trù và không lọt `39263000`, `3926-20` gộp 5 phạm trù, và không truyền bảng kiểu dòng thì không được sinh câu chọn; (4) đo trước/sau trên đúng 165 ca cùng câu trả lời đã lưu: số câu hỏi lượt đầu 268 → 190 (giảm 78), còn ra mã sai 6, ca đủ dữ kiện khép được 20/71, ca thiếu dữ kiện lọt mã 8 số 0, ca thiếu dữ kiện rơi nhầm nhánh 0 thì giữ nguyên; báo cáo `docs/di-bang/do-v1-6-buoc-2.md`.
- **Lần thứ mấy:** 1
