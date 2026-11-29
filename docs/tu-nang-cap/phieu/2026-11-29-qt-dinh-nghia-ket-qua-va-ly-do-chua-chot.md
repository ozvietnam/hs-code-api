# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 16
- **Ngày:** 29/11/2026
- **Thợ:** `QT`
- **Thẻ / PR:** `M-82` (`#2532` → đính chính tại `#2533`)
- **Mô hình đang chạy:** `QT`
- **Lỗi (1 câu):** Kết luận nhãn `ketQua` giữa các chương `agy` đọc bị lệch khi chưa đọc trường `lyDo` của nhóm `34.02`, đồng thời nhãn `CHƯA ĐỦ DỮ KIỆN` thiếu trường phân biệt nguyên nhân khiến dễ đọc nhầm thành mọi dòng đều phải hỏi khách.
- **Luật vi phạm:** `ADR-0011` mục 3 & giao diện sang `M-83` (`#2533`)
- **Gốc quy trình:** `skill mơ hồ`
- **Đã nâng cấp gì:** Ghi rõ định nghĩa chuẩn của `ĐÚNG` / `CHƯA ĐỦ DỮ KIỆN` vào `.agents/skills/doc-mot-lan/SKILL.md`, bổ sung trường `lyDoChuaChot` (`NGHIA_THUONG` / `DIEM_MO_HO` / `CAN_DU_KIEN_KHACH`) vào máy dựng `doc-mot-lan.mjs`, và thêm kiểm máy đối chiếu các chương `gpu-agy` đọc (`73, 85, 87, 90`) tại `scripts/ho-so-ma/nhan-ket-qua-m82.mjs` + `scripts/test-nhan-ket-qua-m82.mjs`.
- **Lần thứ mấy:** 1
