# Phiếu Tự Nâng Cấp

- **Ngày:** 29/11/2026
- **Thợ:** `QT`
- **Thẻ / PR:** `M-82` / `#2538` → `#2543`
- **Mô hình đang chạy:** `QT`
- **Lỗi (1 câu):** (1) Nhận định nghĩa `ketQua` của `#2538` khi chưa thử trước trên 4 nhóm vàng (`40.16, 94.05, 39.26, 84.71` — phép thử cho thấy quy tắc `#2538` lật cả `39/39` dòng `ĐÚNG` đã soát bằng luật); (2) giao sửa bổ sung trường trên `ketQua` khi chưa đếm trên `main` trường đó đang được ghi bằng mấy cách (`3` cách khác nhau trên `16` chương / `5.296` dòng `ma8`).
- **Luật vi phạm:** Quy tắc thực nghiệm trên nhóm vàng & khảo sát hiện trạng kho trước khi ra đề (`#2543`, `#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Rút quy tắc `#2538` khỏi vai trò định nghĩa trong `.agents/skills/doc-mot-lan/SKILL.md`, thu gọn `#2543` không gộp 193 tệp dữ liệu, và bổ sung hàm ứng viên `danhGiaChamToiUngVien` (`--thu-ham-ung-vien`) thử nghiệm hai chiều trên 4 nhóm vàng + 16 chương trước khi chốt luật dẫn xuất `ketQua` + `moHo[]`.
- **Lần thứ mấy:** 1
