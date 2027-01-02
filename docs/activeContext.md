# Bàn giao ca `hs-code-api`

> Cập nhật 02/01/2027, `main` `aa9a81409`. Giữ tối đa 50 dòng, dưới 4 KB. Lộ trình: [`roadmap.md`](roadmap.md). Bản trước: [`lich-su/activeContext-den-2026-12-28.md`](lich-su/activeContext-den-2026-12-28.md).

## 1. Đang ở đâu

- Từ 28/12 đã gộp thêm: #3458 (đệm phân loại thôi trả GTGT 8% sau 31/12), #3460 (xăng dầu 0 tới 31/03/2027 theo 54/2026/NQ-CP), #3463, #3451, #3453, #3455, #3456, #3457, #3459.
- **Cả hàng PR đang chờ chữ ký `qt-duyet`.** 18 PR mở, cả 18 gộp được với `main` và không có bước CI nào đỏ (soát 02/01 bằng `gh pr list`).
- **Sổ văn bản PLHQ vẫn tắc** (#3449). Theo ghi chú trên thẻ, gộp #3440 thì thông.
- Chưa đo lại máy thật trong ca này.

## 2. Quá hạn 01/01/2027, gộp trước

1. **#3442, bỏ câu dẫn phụ lục đã bị bãi bỏ.** Bàn giao 28/12 ghi: chưa gộp thì từ 01/01 còn 1.657 mã dẫn sai.
2. **#3454, kiểm dịch động vật sang 52/2026/TT-BNNMT.** Đã soát độc lập ĐẠT. Bàn giao 28/12 ghi: chưa gộp thì từ 01/01 có 682 mã dẫn thông tư hết hiệu lực.
3. **#3440, nhận gói sổ văn bản mới.** Mở đường cho gói sổ mới và gỡ tắc #3449.

## 3. PR đang mở (18, soát 02/01)

| PR | Nội dung | Tình trạng |
|---|---|---|
| #3442, #3454, #3440 | Xem mục 2 | Gộp được, gấp |
| #3444 | Cờ giấy phép | Xung đột #3442 ở 2 dòng `require`; đã tập trộn sẵn, 855 ca xanh. Gộp sau #3442 |
| #3462 | Danh sách "bao gồm" trong `/api/notes?gon=1` (#3355) | Đã sửa theo soát gd, 0 mục mất trên 1.269 nhóm, CI xanh |
| #3445, #3446, #3450, #3452 | Bộ lọc 84213990, thủ tục giống gia súc, mẫu khai 8311, cỡ ren | Gộp được |
| #3461 | Hàng đã qua sử dụng thôi báo xanh | Gộp được |
| #3464–#3468 | Đầu ra `/api/tax`, thuế BVMT, Cloudflare, lô TB-CHQ đợt 3 | Trạm 5060-agy, chờ soát |
| #3447 | Phế liệu | gd xin **chưa ký**, sắp có đầu mới |
| #3448 | Câu tóm tắt chính sách | Nháp |
| #3439 | Bộ đi luật nhớ câu trả lời | Chờ QT chạy thử, trần 2,49 USD |

"Gộp được" là kết quả soát, không thay chữ ký `qt-duyet`.

## 4. Chờ người

- **QT:** ký hàng PR ở mục 3, theo thứ tự mục 2 trước.
- **CEO:** hạn mức AI cho bài đo tìm nhóm theo tên chữ Trung và cho phần sổ tay in danh sách "bao gồm" gửi AI (#3355; #3361 đã đóng, gd chọn chữa ở sổ tay).
- **QT:** gỡ `HS_BONG_TRI_THUC_E_A=shadow` trên `.120` (#3230), chưa thấy ghi là đã gỡ.
- **Người hải quan:** 35 ô nét và 22 thông báo nghi lệch, theo [tờ đọc](giao-viec/so-tay/xac-nhan-net/to-doc-nguoi-hai-quan.md).
- **Giữ nguyên:** `HS_BONG_PHEU_7_KENH=shadow` trên máy thật, xét lại 15/01/2027 (#3316).

## 5. Chưa rõ, đừng coi là xong

- #3342 (5 thông báo đã bị thay): soát 02/01 thấy cả 5 không còn trong `items` của `/api/dataset?resource=precedents`, chờ gd đóng thẻ.
- Rổ việc GPU nhắc hằng ngày là chưa có việc tạo tài sản cho kho này; chưa chọn mốc lộ trình để gắn.
- Bản cũ giao lô hậu kiểm tờ khai ERP (công cụ #2919) và phép đo `HS_BAT_BUOC_VET_CG2_PXVI`; chưa thấy kết quả ghi trong kho.
