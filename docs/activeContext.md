# Bàn giao ca `hs-code-api`

> Cập nhật 02/01/2027, `main` `aa9a81409`. Giữ tối đa 50 dòng, dưới 4 KB. Lộ trình: [`roadmap.md`](roadmap.md). Bản trước: [`lich-su/activeContext-den-2026-12-28.md`](lich-su/activeContext-den-2026-12-28.md).

## 1. Đang ở đâu

- Từ 28/12 đã gộp thêm: #3458 (đệm phân loại thôi trả GTGT 8% sau 31/12), #3460 (xăng dầu 0 tới 31/03/2027 theo 54/2026/NQ-CP), #3463, #3451, #3453, #3455, #3456, #3457, #3459.
- Máy thật chạy `aa9a81409` (`/api/health`, dựng 01/01 01:36 UTC), trùng `main`, báo khoẻ.
- **16/18 PR mở đang chờ chữ ký `qt-duyet`** (#3467, #3468 không chạm đường khách, đã qua cổng này). Cả 18 gộp được với `main`, không bước CI nào đỏ (02/01).
- **Sổ văn bản PLHQ tắc từ 26/12** (#3449). Ca đỏ hiện nay: sổ mới ghi `12/2018/TT-BCT` hết hiệu lực hẳn từ 01/01/2027, thư viện riêng `data/legal-docs.json` còn ghi `AMENDED`. Sửa thư viện trong cùng PR mang sổ mới, gộp sau đầu mới của #3447 (ghi chú gd 01/01), không thì 5 mã phế liệu tụt từ "giấy phép" xuống "kiểm tra".

## 2. Quá hạn 01/01/2027, gộp trước

1. **#3442, bỏ câu dẫn phụ lục đã bị bãi bỏ.** Bàn giao 28/12 ghi: chưa gộp thì từ 01/01 còn 1.657 mã dẫn sai.
2. **#3454, kiểm dịch động vật sang 52/2026/TT-BNNMT.** Đã soát độc lập ĐẠT. Bàn giao 28/12 ghi: chưa gộp thì từ 01/01 có 682 mã dẫn thông tư hết hiệu lực.
3. **#3440, nhận gói sổ văn bản mới.** Mở đường cho gói sổ mới (sửa 13 mã gạo báo oan "phải xin giấy phép"); riêng nó chưa đủ gỡ #3449.

## 3. PR đang mở (18, soát 02/01)

| PR | Nội dung | Tình trạng |
|---|---|---|
| #3442, #3454, #3440 | Xem mục 2 | Gộp được, gấp |
| #3444 | Cờ giấy phép | Xung đột #3442 ở 2 dòng `require`, đã tập trộn (855 ca xanh); gộp sau #3442 |
| #3462 | "Bao gồm" trong `/api/notes?gon=1` (#3355) | Sửa theo soát gd, 0 mục mất/1.269 nhóm, CI xanh |
| #3445, #3446, #3450, #3452 | Bộ lọc 84213990, thủ tục giống gia súc, mẫu khai 8311, cỡ ren | Gộp được |
| #3461 | Hàng đã qua sử dụng thôi báo xanh | Gộp được |
| #3464–#3468 | Đầu ra `/api/tax`, thuế BVMT, Cloudflare, TB-CHQ đợt 3 | 5060-agy báo soát ĐẠT, chờ gd và QT |
| #3447 | Phế liệu | gd xin **chưa ký**, sắp có đầu mới |
| #3448 | Câu tóm tắt chính sách | Nháp |
| #3439 | Bộ đi luật nhớ câu trả lời | Chờ QT chạy thử, trần 2,49 USD |

"Gộp được" là kết quả soát, không thay chữ ký `qt-duyet`.

## 4. Chờ người

- **QT:** ký hàng PR ở mục 3, theo thứ tự mục 2 trước.
- **CEO:** hạn mức AI cho bài đo tìm nhóm theo tên chữ Trung (#3355, 480 lượt). Phần đưa danh sách "bao gồm" vào khối gửi AI sẽ chữa ở sổ tay (#3361 đã đóng); chưa có PR.
- **QT:** gỡ `HS_BONG_TRI_THUC_E_A=shadow` trên `.120` (#3230), chưa thấy ghi là đã gỡ.
- **Người hải quan:** 35 ô nét và 22 thông báo nghi lệch, theo [tờ đọc](giao-viec/so-tay/xac-nhan-net/to-doc-nguoi-hai-quan.md).
- **Giữ nguyên:** `HS_BONG_PHEU_7_KENH=shadow` trên máy thật, xét lại 15/01/2027 (#3316).

## 5. Chưa rõ, đừng coi là xong

- #3342 (5 thông báo đã bị thay): soát 02/01 thấy cả 5 không còn trong `items` của `/api/dataset?resource=precedents`, chờ gd đóng thẻ.
- Rổ việc GPU nhắc hằng ngày: chưa có việc tạo tài sản cho kho này.
- Bản cũ giao lô hậu kiểm tờ khai ERP (công cụ #2919) và phép đo `HS_BAT_BUOC_VET_CG2_PXVI`; chưa thấy kết quả ghi trong kho.
- Ca `BP-06` từng trả `NEEDS_EXPERT` không mã, không câu hỏi ([mục 5](van-hanh/bo-ca-do-co-giu-loai-tru.md)); #3380 đã sửa lối này, chưa thấy đo lại ca ấy.
