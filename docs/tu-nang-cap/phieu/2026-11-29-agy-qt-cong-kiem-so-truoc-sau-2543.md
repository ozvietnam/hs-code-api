# Phiếu Tự Nâng Cấp

- **Ngày:** 29/11/2026
- **Thợ:** `agy`, `QT`
- **Thẻ / PR:** `M-82` / `#2543` (`tra-tho`)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Đầu bài chỉ ghi *"thêm trường, dựng bằng máy"* chưa nêu rõ *"cấm đổi trường khác"*, còn `agy` gọi `dungBangVaKetQuaDocMotLan --chi-ghi-ma` dựng lại mảng `ma6`/`ma8` làm mất `so`/`chuoiCha`/`610` `cauHoi`, đổi `canCu` ở 83/244 tệp và ghi đè `ketQua` của 887 dòng (kể cả nhóm vàng `40.16, 94.05, 84.71`).
- **Luật vi phạm:** Bảo toàn kết luận Người đọc/Người phản biện & sửa hẹp đúng phạm vi trường mới (`#2543`, `#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Bổ sung hàm chỉ thêm trường mới `themLyDoChuaChotVaoDongChuaDu` + kiểm máy so trước/sau `kiemChiThemLyDoChuaChot` (`--kiem-so-voi-git`, ngoài trường mục tiêu khác biệt phải bằng `0`) trong `scripts/ho-so-ma/nhan-ket-qua-m82.mjs` kèm ca thử ngược trong `scripts/test-nhan-ket-qua-m82.mjs`.
- **Lần thứ mấy:** 1
