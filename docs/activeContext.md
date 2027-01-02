# Bàn giao ca `hs-code-api`

> Cập nhật 02/01/2027, `main` `f4ee21259` (#3454). Giữ tối đa 50 dòng, dưới 4 KB. Lộ trình: [`roadmap.md`](roadmap.md). Bản trước: [`lich-su/activeContext-den-2026-12-28.md`](lich-su/activeContext-den-2026-12-28.md).

## 1. Đang ở đâu

- **#3454** (kiểm dịch động vật 52/2026) đã ký `81a7d4e5`, gộp `f4ee21259` (`02/01`, 758 mã đổi cửa khách). Trước đó từ 28/12 đã gộp #3458, #3460, #3463, #3451, #3453, #3455–#3457, #3459.
- Máy thật chạy `f4ee21259b72` (`/api/health`, dựng `02/01 01:12 UTC`), trùng `main`, khoẻ (`dataStatus: stale` do `174/2025` hết hạn 31/12 và sổ PLHQ chờ #3449).
- **Sổ PLHQ tắc từ 26/12 (#3449):** bản `oz-wiki-plhq` mới (3.790 văn bản) ĐÃ có `52/2026/TT-BNNMT` `CON_HIEU_LUC` (hiện bảng văn bản khách còn để trống status do chưa đồng bộ), nhưng `12/2018/TT-BCT` lên `HET_HIEU_LUC` 01/01 làm lệch `data/legal-docs.json` (`AMENDED`). Sửa trong cùng PR mang sổ mới, gộp sau đầu mới #3447 (ghi chú gd 01/01).

## 2. Quá hạn 01/01/2027, gộp trước

1. **#3442, bỏ câu dẫn phụ lục đã bị bãi bỏ.** Bàn giao 28/12 ghi: 1.657 mã dẫn sai từ 01/01; QT chưa soát sau #3454.
2. **#3440, nhận gói sổ văn bản mới.** Mở đường cho sổ mới (13 mã gạo); QT chưa soát sau #3454.

## 3. PR đang mở (19, chưa kể PR này #3469)

| PR | Nội dung | Tình trạng |
|---|---|---|
| #3442, #3440 | Xem mục 2 | Giữ nguyên đầu nhánh, chờ QT soát sau #3454 |
| #3444 | Cờ giấy phép | Đụng #3442 ở 2 dòng `require`, đã tập trộn (855 ca xanh); gộp sau #3442 |
| #3470, #3471 | Sau #3454: miễn thủy sản 52/2026; tốc độ `"phenol ("` (23 ms) | `mac-agy` vừa mở, đã soát `oz-pr-auditor`, chờ CI |
| #3462 | "Bao gồm" trong `/api/notes?gon=1` (#3355) | 0 mục mất/1.269 nhóm, CI xanh (`32.378`) |
| #3445, #3446, #3450, #3452 | Bộ lọc 84213990, giống gia súc, mẫu 8311, cỡ ren | Đã soát `oz-pr-auditor`, chờ QT |
| #3461 | Hàng đã qua sử dụng thôi báo xanh | gd đã soát ĐẠT (01/01), chờ QT |
| #3464–#3468 | Đầu ra `/api/tax`, thuế BVMT, Cloudflare, TB-CHQ đợt 3 | `5060-agy` báo soát ĐẠT, chờ gd/QT |
| #3447 | Phế liệu | `gd` xin chưa ký, trộn lại `main` + hợp sổ mới |
| #3448 | Câu tóm tắt chính sách | Nháp |
| #3439 | Bộ đi luật nhớ câu trả lời | Chờ QT chạy thử, trần 2,49 USD |

"Gộp được" là kết quả soát, không thay chữ ký `qt-duyet`.

## 4. Chờ người

- **QT:** soát #3442, #3440 và hàng PR mục 3; gỡ `HS_BONG_TRI_THUC_E_A=shadow` trên `.120` (#3230).
- **Dev:** đầu mới #3447 rồi gỡ #3449 (kèm `12/2018/TT-BCT` → `EXPIRED` để nạp `52/2026` `CON_HIEU_LUC`); ca test vắt 0 giờ #3458 (QT báo 02/01 phiên `ozplugin` đã nhận).
- **CEO:** hạn mức AI bài đo tìm nhóm chữ Trung (#3355, 480 lượt); phần "bao gồm" vào lời nhắc làm riêng (#3361 đóng).
- **Hải quan / Bóng:** 35 ô nét + 22 TB ([tờ đọc](giao-viec/so-tay/xac-nhan-net/to-doc-nguoi-hai-quan.md)); giữ `HS_BONG_PHEU_7_KENH=shadow` tới 15/01/2027 (#3316).

## 5. Chưa rõ, đừng coi là xong

- #3342 (5 TB bị thay): `items` của `/api/dataset?resource=precedents` đã sạch, chờ gd đóng thẻ.
- Rổ GPU nhắc hằng ngày chưa có việc cho kho này; chưa thấy kết quả lô ERP #2919 và đo `HS_BAT_BUOC_VET_CG2_PXVI`.
- Ca `BP-06` từng trả `NEEDS_EXPERT` không mã, không câu hỏi ([mục 5](van-hanh/bo-ca-do-co-giu-loai-tru.md)); #3380 đã sửa, chưa đo lại.
