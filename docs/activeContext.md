# Bàn Giao Ca Sống — `hs-code-api` (`13/12/2026` — Chốt xong Móng v2)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`69e9b0bf9`, `13/12/2026`)

- **Chốt trọn Móng v2 (`0` thẻ `mong-dang-lam`, `0` PR `tra-tho`, đã đóng `#2748, #2741, #2739, #2586, #1822, #1966, #1967, #1968`):**
  - Đã gộp trọn chuỗi PR Móng v2 & sửa lỗi trên `main`: `#2973, #2974, #2980, #2981, #2983` (`5060-agy` — `/api/notes`, `/api/describe`, `/api/tree`, `/api/tax`, `compliance`), `#2976 + #2992` (`c9d0a3798, fb1afa93b` — `#2741` `18` dòng S3 `vai-tro-cau.jsonl`, `test-2741` `39/39`), `#2979` (`de5cd8320` — `#2739` `96/96` chương chuẩn có `chot`, `3.149` thực thể `chot`, `test-2739` `115/115`), `#2985` (`776e80980` — `#2586` `vet-chu-giai-2-phan-xvi.js` sau cờ mặc định `TẮT` `HS_BAT_BUOC_VET_CG2_PXVI`, `SHA-256 OFF == main` `250/250`, `test-2586` `20/20`), `#2984` (`69e9b0bf9` — `#2748` số hoá Chương `98` `+42` nút/`+224` câu/`+130` cạnh, `/api/notes` `SIZE_CAP = 29500`, `vanTayGoi` `doc-mot-lan/{72,87,98}`, `test-chuong-98-luat-goc` `12/12`).
  - Độ phủ dữ liệu nền đã kiểm chứng: `luat-goc` `97/97` chương (`3.613` nút), `doc-mot-lan` `97/97`, `nguong` `96/96`, `liet-ke` `96/96`, `soat-canh-hai-ve` `171/171` cạnh (`18/18` lô, `test-bang-canh` `72/72`). `#2404` giữ mở tại `mong-cho` (đã cập nhật S3).
- **`5` Đạo Cloudflare (`CF-1 -> CF-5`) & Tốc độ `P1a` (`#1830`):** `CF-1..CF-5` (`#2910,#2913,#2916,#2918,#2932` `3b1595c9b`) xong trong kho; `.131` `bundleSha 43f811d7...`, `198/200` `D1`, `32/32` vận hành, `tk2 = oz-hs-luat-thu`, nạp rải `4` ngày `D1` ([`luong-5-dao-cloudflare.md`](van-hanh/luong-5-dao-cloudflare.md)). `5060-agy` đã gộp `15` PR tốc độ `#1830` (`0` đổi `SHA-256`, `#2929..#2951`); `.120` thu `3/3` luồng `shadow` tới `2026-12-14`.
- **Bước `0` (`#2863`):** Gộp `#2931` (`6e4bfd39d`, `HS_TIEN_LE_GIU_DAU`), trọn `10` lô mới (`#2921..#2925,#2935..#2939`, `0` PR `#2863` mở) và `#2926`; giữ đóng băng `146` lô Hàng B.

## 2. Danh sách `PR` đang mở thực tế trên GitHub (`2` PR ngoài Móng v2, `0` PR `tra-tho`)

| PR | Trạm / Nhánh | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2975`** | `claude/repo-objectives-check-wqh2ne` | Vòng quay lại Bước `0` + bảng trường hợp (`#2962`) | Đang mở |
| **`#2982`** | `auto/plhq-sync` | Đồng bộ sổ văn bản `oz-wiki-plhq 2026-12-13` | Đang mở |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4` & `.131`)

- **`P1a` (`.120` & `5060-agy`):** `.120` thu thập `3` luồng `shadow` tới `2026-12-14` (`GET /api/admin/xet-moc-bong-p1a`); `5060-agy` tiếp `#1830` và chốt `oz-b0-tra` `.120` khi `QT` bật.
- **`P1b` (`gpu-nha-agy` & `.120`):** Theo dõi bóng `S5` (`/api/admin/bong-s5-hoi-dap`); đo thực nghiệm cờ `HS_BAT_BUOC_VET_CG2_PXVI` trên `.120`.
- **`.131` (`QT` / `mac-agy`):** Nạp rải `4` ngày `D1` (`tk2 = oz-hs-luat-thu`) theo [`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), triển khai Worker sống & mở `CHE_DO_CHUYEN_TAI`.
- **`P2` (`hitachi-agy` / `mac-agy` / `5060-agy`):** Chạy lô hậu kiểm tờ khai `ERP` 2 trục bằng công cụ `#2919`.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Giữ cổng vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
- **Bản chất hàng hoá ([ADR-0023](decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md), `24/12/2026`):** phần máy làm được đã xong. Bộ đi bậc bỏ thông báo đã bị thay thế (mặc định bật, tắt khẩn cấp `HS_LOC_TB_THAY_THE=false`; ca lệch mã `83 → 76`). Hai phiếu đọc `90` thông báo nửa đúc còn hiệu lực của `3004, 2106, 3926, 8517, 3824` bằng hai mô hình khác hãng tại máy chủ nhà, kết quả và việc cho người ở [`hai-phieu-luot-1/`](giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/README.md). Chạy lại ngoại tuyến `5.727` tờ khai thật: `0` ca bắt soát, `0` ca đổi đầu ra do bộ lọc. **Việc cần người:** (a) đã làm: bảng anh em nhóm `8517` có vế cho bộ phận, `3` thông báo `85177921` không còn bị đẩy ra ngoài nhóm ([`hai-phieu-luot-2-8517/`](giao-viec/so-tay/tien-le-lech/hai-phieu-luot-2-8517/README.md)); cùng khuôn lỗi ở `8479`, `8543`, `9031` cũng đã sửa; các bảng này chỉ dùng để đo, không nối vào đường khách (ADR-0013 mục 5 đã thay hướng đi bảng); đường khách đọc quy tắc bộ phận từ sổ tay, dòng này đang rơi ở `38/212` sổ tay (có `8479`, `8543`, `9031`), chỉ hết khi bật `HS_SO_TAY_GIU_LOAI_TRU` (`0/212`), chưa đo bằng mô hình máy thật; (b) người soát sổ tay đọc `20104/TB-CHQ` (nhóm `3824`) và `21` thông báo có một phiếu thấy ngược sổ tay, viết lại câu chữ điều kiện `2106#4.2`, `2106#4.3`; (c) người soát ký [phiếu xác nhận nét](giao-viec/so-tay/xac-nhan-net/) của `5` nhóm thử rồi ghi vào `data/ban-chat/ghi-de-tay.json` (`3.976/6.345` ô nét đang là `CHUA_THAY`; lời xác nhận mang tên máy bị từ chối); (d) người xem cặp `3347`/`3348/TB-TCHQ` trong [`luat-dung-tb-moi-luot-1.md`](giao-viec/so-tay/tien-le-lech/luat-dung-tb-moi-luot-1.md); (e) đọc `5` ô số đo bản chất từ lượt bóng `HS_BONG_PHEU_7_KENH` trên máy thật trước khi đề nghị bật `HS_THE_BAN_CHAT` (máy thật đang đặt sẵn `shadow` dù sổ công tắc ghi chưa chạy, `#3316`; đừng tắt trước khi có số), và quyết chỗ số cờ `113 → 114` của `#3310`: chấp nhận hoặc chỉ định cờ gỡ bù.
