# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 18
- **Ngày:** 29/11/2026
- **Thợ:** `QT`
- **Thẻ / PR:** `M-83` V1.3 → V1.4 (`#2506`, `#2539`)
- **Mô hình đang chạy:** `gemini-4-argon-high`
- **Lỗi (1 câu):** Luật bằng chứng V1.3 áp cả cho câu trả lời `KHONG` ở cửa nhóm 4 số làm đổi 334 câu `KHONG` đúng thành `KHONG_RO`, kéo 523 câu `UNG_VIEN_SAI`, 78 câu vế HOẶC thừa và 101 câu `TACH_PHAN_TU` khiến 69/73 ca kẹt ở cửa 4 số thay vì xuống tầng 6–8 số hỏi câu cần thật.
- **Luật vi phạm:** `ADR-0012` & Quy tắc 1 (qua cửa bằng nhận diện dương, không loại hết nhóm khác)
- **Gốc quy trình:** `skill mơ hồ`
- **Đã nâng cấp gì:** Nâng cấp `scripts/di-bang/di-bang.mjs` lên V1.4 theo 4 sửa của QT: (1) qua cửa 4 số bằng nhận diện dương (đúng 1 nhóm `CO` thì bỏ hết nhóm còn lại và vẫn soát loại trừ vế 0 + `THAM_CHIEU`; từ 2 nhóm `CO` trở lên chỉ hỏi `CANH_TRANH.phepThu` / loại trừ trỏ nhau; 0 nhóm `CO` hỏi tối đa 3 nhóm đầu; `KHONG` ở cửa 4 số không đòi bằng chứng nữa, giữ nguyên luật bằng chứng V1.2 bên trong nhóm); (2) ngắt mạch vế HOẶC; (3) `phanTu` có 1 phần tử `KHONG` thì bỏ phần còn lại, nhiều phần tử chưa rõ gộp thành 1 câu; (4) gộp câu theo trục `cau-khach.jsonl`, xếp theo sức quyết định và cắt lượt đầu tối đa 3 câu (`cauHoiLuotSau` cho lượt sau), kèm 12 ca kiểm máy mới (gồm ca làm tay `9405-A6`, tổng 55/55 ca xanh) trong `scripts/test-di-bang.mjs`.
- **Lần thứ mấy:** 1
