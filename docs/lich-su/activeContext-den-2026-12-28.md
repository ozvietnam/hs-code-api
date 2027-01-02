# Bàn giao ca `hs-code-api`

> Cập nhật 28/12/2026. Giữ tối đa 50 dòng, dưới 4 KB. Lộ trình: [`roadmap.md`](roadmap.md). Bản trước: [`lich-su/activeContext-den-2026-12-26.md`](lich-su/activeContext-den-2026-12-26.md).

## 1. Đang ở đâu

- Máy thật chạy `e7dc4cd0f` (27/12), trùng `main`, báo khoẻ.
- **VAT 8 về 10 từ 01/01/2027:** đã chạy thử ngày giả trên 11.871 mã, không mã nào còn 8. 07:00 ngày 01/01 máy tự kiểm lại trên bản thật và báo CEO.
- **Sổ văn bản PLHQ đang tắc** (#3449). Theo ghi chú trên thẻ, gộp #3440 thì thông.

## 2. Hai việc hạn 01/01/2027

1. **#3442, bỏ câu dẫn phụ lục đã bị bãi bỏ.** Chưa gộp thì từ 01/01 còn 1.657 mã dẫn sai. Bài kiểm từng đỏ khi nạp gói sổ mới đã sửa ngày 28/12 (`50765da34`); chữ ký phải theo đầu mới này.
2. **#3454, kiểm dịch động vật sang 52/2026/TT-BNNMT.** Tách từ #3447 cho kịp hạn. Chưa gộp thì từ 01/01 có 682 mã dẫn thông tư đã hết hiệu lực. Gộp xong thì #3447 trộn lại `main`.

## 3. PR đang mở (13, soát 28/12, chưa kể PR của tệp này)

| PR | Nội dung | Tình trạng |
|---|---|---|
| #3440 | Nhận gói sổ văn bản mới | Gộp được, làm trước |
| #3442 | Phụ lục đã bãi bỏ | Gấp, xem mục 2 |
| #3454 | Kiểm dịch động vật 2027 | Gấp, xem mục 2; chờ soát độc lập |
| #3445 | Bộ lọc mặt nạ phòng độc | Gộp được |
| #3446 | Thủ tục giống gia súc | Gộp được |
| #3450 | Mẫu khai nhóm 8311 | Gộp được |
| #3451 | Lọc chuỗi ngày tháng | Gộp được |
| #3452 | Cỡ ren không là model | Gộp được |
| #3434 | Hoá chất bị đòi giấy phép oan | `tra-tho`, có bản mới, chờ soát lại |
| #3439 | Bộ đi luật nhớ câu trả lời | Chờ QT chạy thử, trần 2,49 USD |
| #3444 | Cờ giấy phép | Xung đột #3442; còn câu hỏi CITES gỗ dái ngựa |
| #3447 | Phế liệu | Nháp, sau #3442 và #3454 |
| #3448 | Câu tóm tắt chính sách | Nháp, sau #3442 |

"Gộp được" là kết quả soát, không thay chữ ký `qt-duyet`.

## 4. Chờ người

- **CEO:** hạn mức AI cho bài đo tìm nhóm theo tên chữ Trung (#3355).
- **QT:** gỡ `HS_BONG_TRI_THUC_E_A=shadow` trên `.120` (#3230), chưa thấy ghi là đã gỡ.
- **Người hải quan:** 35 ô nét và 22 thông báo nghi lệch, theo [tờ đọc](giao-viec/so-tay/xac-nhan-net/to-doc-nguoi-hai-quan.md).
- **Giữ nguyên:** `HS_BONG_PHEU_7_KENH=shadow` trên máy thật, xét lại 15/01/2027 (#3316).

## 5. Chưa rõ, đừng coi là xong

- Bản cũ giao lô hậu kiểm tờ khai ERP (công cụ #2919) và phép đo `HS_BAT_BUOC_VET_CG2_PXVI`; chưa thấy kết quả ghi trong kho.
- Ca `BP-06` từng trả `NEEDS_EXPERT` không mã, không câu hỏi ([mục 5](van-hanh/bo-ca-do-co-giu-loai-tru.md)); #3380 đã sửa lối này, chưa thấy đo lại ca ấy.
