# Lộ trình `hs-code-api`

> Cập nhật 28/12/2026, `main` `e7dc4cd0f`. Giữ tối đa 50 dòng, dưới 4 KB. Việc dở: [`activeContext.md`](activeContext.md). Bản trước: [`lich-su/roadmap-den-2026-12-26.md`](lich-su/roadmap-den-2026-12-26.md).

## 1. Đích và số đo

Chọn đúng mã 8 số theo luật, kèm căn cứ, cho ERP, Cổng OZ và bot Zalo; máy thật luôn khoẻ.

Lượt tra thật của ERP, đo 21:01 ngày 28/12. Mốc chia là lúc tắt dừng sớm, 15:54 ngày 22/12:

| Số đo | 05–22/12 | Từ 22/12 | Ngưỡng |
|---|---|---|---|
| Dừng sớm ở vòng 1 | 586/812 | 0/204 | tối đa 15/100 |
| Ra đủ mã 8 số | 305/812 | 168/204 | từ 80/100 |
| Khớp nhóm 4 số với nhân viên | 222/282 | 56/71 | từ 82/100 |
| Khớp đủ 8 số với nhân viên | 84/282 | 45/71 | chưa đặt |

Mã nhân viên gõ chưa chắc đúng. Chưa có lượt nào khách trả lời câu máy hỏi. Số hằng ngày: #3222. Qua Cổng OZ: 48/50 ca đúng (06/12, chưa thấy bản đo mới hơn).

## 2. Quyết định đang giữ

- **25/12 (CEO, #3369):** bộ chọn mã, Bước 0 và bộ đi luật ở lại kho này. Thử khoảng 10 món khó rồi trình CEO, chưa bật cho khách.
- **16/12 (CEO, [ADR-0022](decisions/0022-cloudflare-5-dao-mo-bang.md)):** phần chọn mã ở máy nhà lâu dài; Cloudflare đón khách và chạy 5 Đạo.
- **[ADR-0023](decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md):** thước bản chất 5 nét, `HS_THE_BAN_CHAT` còn tắt.
- **09/12 (CEO):** từ điển chuẩn đúc ở cuối chuỗi; 146 lô Hàng B vẫn đóng băng.

## 3. Đã xong

- **Tới 13/12:** Móng v2, đủ 97/97 chương.
- **13–27/12 (353 lượt gộp):** tắt dừng sớm (#3224); thuế và văn bản tự đổi khi sang 2027 (#3350, #3357); thêm 132 tiền lệ 2025–2026 (#3309); bộ đi luật, chưa nối khách (#3362); 1.234/1.269 thẻ bản chất đủ 5 nét (#3417); hàng chục bản sửa chính sách (#3229).

## 4. Việc kế tiếp (CEO duyệt thứ tự ngày 28/12/2026)

| | Việc | Xong khi | Thẻ |
|---|---|---|---|
| P1 | Hai việc hạn 01/01/2027 | #3442 và phần kiểm dịch động vật đã gộp | #3229 |
| P2 | Đúng nhóm, hỏi trúng | Đạt đủ ngưỡng ở mục 1 | #3222, #3355 |
| P3 | Bộ đi luật thử 10 món khó | CEO xem kết quả | #3228 |
| P4 | Số đo cho chính sách | Biết còn bao nhiêu mã dẫn văn bản hết hiệu lực | #3229 |
| P5 | 5 Đạo chạy bóng | Có số đối chứng ở `BONG_5_DAO` | #3133 |
| P6 | Người hải quan đọc thẻ bản chất | Đọc xong 35 ô và 22 thông báo | [tờ đọc](giao-viec/so-tay/xac-nhan-net/to-doc-nguoi-hai-quan.md) |
