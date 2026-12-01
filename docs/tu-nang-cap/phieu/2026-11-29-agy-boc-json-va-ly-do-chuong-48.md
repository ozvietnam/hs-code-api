# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 11
- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `M-82` (Chương 48, kiểm nội bộ trước PR `#2526`)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Kiểm toán nội bộ `oz-pr-auditor` báo `CHẶN` vòng 1 do parser JSON rơi về đối tượng con khi gặp ngoặc kép chưa thoát ở nhóm `48.14`, sinh câu hỏi `CO_KHONG` tuần hoàn ở `4810.9` và mẫu `lyDo` tĩnh chưa đối chiếu `cauHoi`.
- **Luật vi phạm:** `ADR-0011`, Luật đọc 3 v2, Luật đọc 4 & Luật đọc 5
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Sửa hàm bóc JSON buộc khớp `required_key` + chặn cứng nếu nhóm thiếu `soatBang5Luat`, kế thừa trục `GIA_TRI` vật liệu nền thay cho câu hỏi tuần hoàn, và viết lại hàm dựng `lyDo` bám sát đường đi thực tế/đối chiếu `cauHoi` trước khi mở `#2526`.
- **Lần thứ mấy:** 1
