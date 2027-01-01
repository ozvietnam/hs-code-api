> **Bản lưu, không cập nhật nữa.** Chép nguyên văn `docs/roadmap.md` tới 26/12/2026, chỉ sửa đường dẫn. Bản đang dùng: [`../roadmap.md`](../roadmap.md).

# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](../activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`]().

## 1. Nguyên tắc & Kiến trúc ([ADR-0004](../decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](../decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; nối đường khách bọc cờ `TẮT` (`off`), chạy `shadow` trên `Cổng thật`.
- **Từ điển chuẩn cuối chuỗi (CEO `09/12`):** Chỉ đúc sau **`Bước 0 + Phễu 7 kênh -> Đi bậc (4 -> 6 -> 8) -> kiemVet`**; đóng băng `146` lô Hàng B.

## 2. Đã xong trên `origin/main` (`69e9b0bf9`, `13/12/2026` — Hoàn tất Móng v2)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| **Móng v2 & Đồ thị** | **Xong trọn (`0` PR `tra-tho`, `0` thẻ `mong-dang-lam`):** `luat-goc` **`97/97` chương** (`3.613` nút, thêm `42` nút Ch.`98` NĐ `26/2023/NĐ-CP`, `#2748`/`#2984`); `doc-mot-lan` **`97/97`** (`#1968`), `nguong` **`96/96`** (`#1966`), `liet-ke` **`96/96`** (`#1967`), `11.414/11.414` dòng `8` số (`#2856,#2862`).<br>`chot` **`96/96` chương chuẩn** (`3.149` thực thể, `#2739`/`#2979`); `vai-tro-cau.jsonl` `18` dòng S3 (`8/8` ca `#2741`, `#2976`+`#2992`, `39/39`); `soat-canh-hai-ve` **`171/171` cạnh** (`18/18` lô `#1822`, `72/72`).<br>`vet-chu-giai-2-phan-xvi.js` sau cờ `TẮT` `HS_BAT_BUOC_VET_CG2_PXVI` (`#2586`/`#2985`, `20/20`); tách `bo-di-bac/*.js <= 600` dòng (`#2971`); giữ cổng `31/12/2026` (`#2972`); sửa API (`#2973,#2974,#2980,#2981,#2983`). `#2404` giữ `mong-cho`. |
| Bước `0` & Dữ liệu | `data/buoc-0/tu-dien/*.jsonl` (`9` miền + `6` lô `#2863` cũ + `10` lô `#2921..#2925,#2935..#2939`, `#2920`), `1.228/1.228` `tenEn`, `#2697,#2915,#2917,#2926`, `#2931` (`HS_TIEN_LE_GIU_DAU`), `#2944` |
| **`5` Đạo CF (`CF-1 -> CF-5`)** | `CF-1..CF-4` (`#2910,#2913,#2916,#2918` `fdd49ad17`), `CF-5` `#2932` (`3b1595c9b`, `oz-b0-tra`, [`yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md`](../viec/yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md)); `.131` `bundleSha 43f811d7...`, `198/200`, `32/32` |
| `P1a` & `P1b` | `.120` `3/3` `shadow` (`#2874..#2907`), `bo-di-bac.js` (`#2879`); `5060-agy` gộp `15` PR `#1830` (`0` đổi `SHA-256`: #2929..#2930, #2933..#2934, #2940..#2943, #2945..#2951); `P1b` `S5` (`#2908,#2911`) |
| **Bản chất hàng hoá** ([ADR-0023](../decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md), `#3307`) | Bảng trục `5` nét + thẻ bản chất hai mặt `1.269/1.269` sổ tay (`#3308`, khế ước `S10`); tách thông báo theo nét, luật dừng theo độ mới, nét thứ năm ở Bước `0` sau `1` cờ chế độ mặc định tắt `HS_THE_BAN_CHAT` (khế ước `S11`). Đơn vị hoàn tất: bộ đi bậc bỏ thông báo đã bị thay thế (ca lệch mã `83 → 76`); hai phiếu đọc `90` thông báo nửa đúc của `5` nhóm thử bằng mô hình tại chỗ (`396` điều kiện sổ tay: `242` thoả, `1` trái, `55` không nêu, `98` lệch phiếu); `50` thông báo dò cổng `10`: `8` thành ca thử, `39` bảng dừng hỏi, `3` bị bảng nhóm `8517` đẩy ra ngoài; chạy lại ngoại tuyến `5.727` tờ khai: `0` ca bắt soát; phiếu xác nhận nét cho `5` nhóm thử, CEO đã xác nhận đủ `8` nét ngày `24/12/2026` (`7` không dùng, `1` có dùng mà máy sót), thẻ của cả `5` nhóm thử đã đầy đủ. Bảng anh em `8517`, `8479`, `8543`, `9031` đã có vế cho bộ phận (ca bị đẩy ra ngoài nhóm `3 → 0`); lượt bóng `HS_BONG_PHEU_7_KENH` ghi thêm `8` ô số đo bản chất. Đã đo `HS_SO_TAY_GIU_LOAI_TRU` trên mô hình thật (`78` lượt, `25/12/2026`): tắt đúng nhóm `35/39`, bật `34/39`, đã gỡ (`#3376`). CEO ký sáu cụm `1.607` ô nét "không dùng" (sau rút `79`) và chốt tên chất, tên loài là chất liệu (`164` nhóm) ngày `26/12/2026` ([phiếu](../giao-viec/so-tay/xac-nhan-net/cum-khong-dung.md), `#3384`); phiếu lượt 2 và lượt 5 (`477` ô, sau rút `62`), lượt 3 và lượt 4 (`521` ô, sau rút `2`) CEO ký cùng ngày; CEO chốt tên hàng nói luôn công dụng là nét công dụng (`80` nhóm); toàn kho còn `35/6.345` ô nét `CHUA_THAY`, `1.234/1.269` thẻ đủ năm nét. **Còn lại là việc của người:** người hải quan đọc `35` ô và các cách đọc chú giải ([tờ đọc](../giao-viec/so-tay/xac-nhan-net/to-doc-nguoi-hai-quan.md)), đọc `22` thông báo nghi lệch, đọc số chạy bóng từ máy thật (cờ đang bật sẵn, `#3316`) trước khi bật `HS_THE_BAN_CHAT` |
| `P2` & `P3` | `tu-dien-chuan-dau-ra.js` + `ngu-dem.js` (`#2897,#2901,#2905`), hậu kiểm `ERP` 2 trục (`#2882,#2884,#2919`), `KTSTQ` (`#2693`), `PLHQ` (`#2778`) |

## 3. Thứ tự ưu tiên `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Việc trọng tâm kế tiếp | Trạm |
|---|---|---|
| **`P1`** | **`P1a`:** `.120` thu `3` luồng `shadow` tới `2026-12-14` (`/api/admin/xet-moc-bong-p1a`); `5060-agy` tiếp `#1830` & chốt `oz-b0-tra` `.120`.<br>**`P1b`:** Theo dõi bóng `S5`; đo cờ `HS_BAT_BUOC_VET_CG2_PXVI` trên `.120`. | `QT` (`.120`), `5060-agy`<br>`gpu-nha-agy` |
| **`P2`** | Hậu kiểm tờ khai `ERP` 2 trục bằng công cụ `#2919` (`#2885`). | `hitachi-agy`, `mac-agy`, `5060-agy` |
| **`P3`** | Giữ cổng vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`). | `gpu-nha-agy` / `PLHQ` |
| **`P4` & CF** | `.131` nạp rải `4` ngày `D1` ([`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](../viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), `tk2 = oz-hs-luat-thu`) rồi mở Worker; đóng băng `146` lô Hàng B. | `QT` (`.131`), `mac-agy`, `La Hán × NLM` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](roadmap-chi-tiet-2026-12-07.md).
