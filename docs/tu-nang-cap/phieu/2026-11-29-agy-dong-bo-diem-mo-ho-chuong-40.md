# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 20
- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `M-82` (Chương 40 `#2484` → phát hiện tại `#1922`)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Khi sửa nhóm vàng `40.16` theo Luật đọc 4 trong `#2484`, thêm 3 điểm mơ hồ mới (`mh:4016:07`, `mh:4016:08`, `mh:4016:09`) vào `40/4016.json` (tổng 61 điểm toàn chương) nhưng quên ghi đồng bộ 3 dòng đó vào `40/diem-mo-ho.jsonl` (chỉ có 58 dòng); bộ kiểm toàn kho để lọt vì `kiemKhoDocMotLan` chỉ kiểm khuôn từng tệp độc lập còn `kiemDocMotLanChuong` chỉ kiểm `diem-mo-ho.jsonl` tồn tại và trích dẫn khớp `luat-goc`, chưa từng đối chiếu chéo số lượng và tập `id` giữa `chuong.json` + `<nhóm>.json` với `diem-mo-ho.jsonl`.
- **Luật vi phạm:** `ADR-0011` mục 1 & 3 (đồng bộ hai nơi lưu `diemMoHo`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Chạy đủ 1 vòng phản biện `gemini-4-argon-high` + chốt `chotNguoiDoc` cho `mh:4016:07..09` để bổ sung đủ 61 dòng vào `data/ho-so-ma/doc-mot-lan/40/diem-mo-ho.jsonl` (không chạm 58 dòng cũ), và thêm phép kiểm `kiemDongBoDiemMoHoChuong` (số điểm trong `chuong.json` + tệp nhóm = số dòng `diem-mo-ho.jsonl` và tập `id` trùng khít) kèm ca thử ngược xoá 1 dòng `jsonl` vào `scripts/test-doc-mot-lan-toan-kho.mjs`.
- **Lần thứ mấy:** 1
