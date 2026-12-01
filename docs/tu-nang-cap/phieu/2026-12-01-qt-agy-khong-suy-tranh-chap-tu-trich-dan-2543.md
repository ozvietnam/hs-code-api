# Phiếu Tự Nâng Cấp

- **Ngày:** 01/12/2026
- **Thợ:** `QT`, `agy`
- **Thẻ / PR:** `M-82` / `#2543` (`7285016332`)
- **Mô hình đang chạy:** `gemini-4-neon-high`
- **Lỗi (1 câu):** Thử suy quan hệ tranh chấp điểm mơ hồ ↔ dòng 8 số từ `canCuNguoiDoc[].idCau` làm lệch `32/138` dòng nhóm vàng (`26` dòng bị gắn nhầm `CHƯA ĐỦ DỮ KIỆN` do người đọc trích tiêu đề cha để làm mốc so sánh chứ không phải tranh chấp dòng đó).
- **Luật vi phạm:** Phân tách trích dẫn bối cảnh so sánh với nhánh đang tranh chấp (`ADR-0011`, `#2543`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Chốt trong `.agents/skills/doc-mot-lan/SKILL.md` không dùng `canCuNguoiDoc[].idCau` làm định nghĩa `ketQua`, giữ nguyên nhãn vàng hiện có (không mở việc sửa dữ liệu; nếu sau này cần quan hệ điểm mơ hồ ↔ dòng tranh chấp thì người đọc khai trực tiếp trường các nhánh đang tranh), và giữ `--thu-ham-ung-vien` ở chế độ chỉ đọc trong `scripts/ho-so-ma/nhan-ket-qua-m82.mjs`.
- **Lần thứ mấy:** 1
