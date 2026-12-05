# Phiếu Tự Nâng Cấp

- **Ngày:** 2026-12-02
- **Thợ:** hitachi-agy
- **Thẻ / PR:** #2602
- **Mô hình đang chạy:** gemini-4-carbon-high
- **Lỗi (1 câu):** Gộp 4 nhóm 4 số kèm các trường băm sha256 vào 1 lượt gọi CreateConversation vượt trần 200 KB khiến cuối hồ sơ nhóm thứ 4 (1704, 1604, 2104) bị cắt cụt khi soát Bảng 5 Luật và ghi nhầm mã sô cô la trắng ở sổ tay 18.md.
- **Luật vi phạm:** Bước 4 SKILL.md doc-mot-lan (chuyển trọn vẹn hồ sơ cho người phản biện) và đối chiếu mã 8 số định danh 1704.90.20
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Tách lượt soát 5 Luật thành từng nhóm 4 số riêng biệt dưới 65 KB (lược băm sha256 trong prompt), thêm kiểm chặn chuỗi báo cắt cụt trong soat-5-luat-*.json và bổ sung quy tắc chống cắt gói 200 KB vào .agents/skills/doc-mot-lan/SKILL.md.
- **Lần thứ mấy:** 1
