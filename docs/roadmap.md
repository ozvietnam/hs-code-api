# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Kiến trúc ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; nối đường khách bọc cờ `TẮT` (`off`), chạy `shadow` trên `Cổng thật`.
- **Từ điển chuẩn cuối chuỗi (CEO `09/12`):** Chỉ đúc sau **`Bước 0 + Phễu 7 kênh -> Đi bậc (4 -> 6 -> 8) -> kiemVet`**; đóng băng `146` lô Hàng B.

## 2. Đã xong trên `origin/main` (`530c7b03d`, `10/12/2026` ca sáng)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| `M-82`, `M-88`, `soat-chot` | **`96/96` chương** (`#2856,#2862`), `457` Ch.`98`, `11.414/11.414` dòng 8 số (`0` lệch), `23.412` thực thể, `334` `:tdN`, `hs-pack@v2` (`#2823`) |
| Bước `0` & Dữ liệu | `data/buoc-0/tu-dien/*.jsonl` (`9` miền + `6` lô `#2863` cũ + `10` lô mới `#2921..#2925,#2935..#2939`, `#2920` lô `05–06`), `1.228/1.228` `tenEn`, `#2697,#2915,#2917,#2926` (`data/trade-synonyms.json`), `#2931` (`6e4bfd39d`, cờ `HS_TIEN_LE_GIU_DAU` `#2927`), `#2944` (`f5ef31492` bản đồ) |
| **`5` Đạo CF (`CF-1 -> CF-5`)** | `CF-1..CF-4` (`#2910,#2913,#2916,#2918` `fdd49ad17`: `cua-worker` + `10` `D1`), `CF-5` `#2932` (`3b1595c9b`, `oz-b0-tra` Bước `0`, [`yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md`](viec/yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md)); `.131` `bundleSha 43f811d7...`, `198/200`, `32/32` |
| `P1a` & `P1b` | `.120` `3/3` `shadow` (`#2874..#2907`), `bo-di-bac.js` (`#2879`); `5060-agy` gộp `13` PR `#1830` (`0` đổi `SHA-256`): `#2930` (`c54915001` `H4` `13,8x`), `#2929` (`115a1f5e3` `timThucThe` `58,5x`), `#2934` (`eb95cefd3` `searchCandidates` `4,96x`), `#2933` (`f836a1268` `goiBac` `7,2x–7,6x`), `#2940` (`48864628d` `phaiDoc` `64,1x–66,4x`), `#2941` (`1620cbac8` `chi-muc` `FTS5` `16,2x`/`3,63x`), `#2942` (`93e979e9c` `dan-chieu` `6,6x`), `#2943` (`7992b8759` `dung-bang-canh` `1,55x–1,60x`), `#2945` (`430f676ee` `tieu-chi-6` `4,96x`), `#2946` (`e9da2cc9a` `tang-khong-ma` `16,6x–21,2x`), `#2947` (`bffe0b861` `dinh-tuyen-loai-khac` `diBacPhanLoai` `2,56x`), `#2948` (`b0dd1693b` `lien-tuong` `0`-ULP `1,46x` lạnh / `30.178x` ấm), `#2949` (`530c7b03d` `precedent-search` `0`-ULP `6,42x`); `P1b` `S5` (`#2908,#2911`) |
| `P2` & `P3` | `tu-dien-chuan-dau-ra.js` + `ngu-dem.js` (`#2897,#2901,#2905`), hậu kiểm `ERP` 2 trục (`#2882,#2884`) + `#2919` (`#2885`), `KTSTQ` (`#2693`), `PLHQ` (`#2778`) |

## 3. Thứ tự ưu tiên `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Việc trọng tâm kế tiếp | Trạm |
|---|---|---|
| **`P1`** | **`P1a`:** `.120` thu `3` luồng `shadow` tới `2026-12-14` (`/api/admin/xet-moc-bong-p1a`); `5060-agy` tiếp `#1830` sau `13` PR (`#2950,#2951` chờ duyệt) & chốt `oz-b0-tra` `.120` khi `QT` bật.<br>**`P1b`:** Theo dõi bóng `S5` (`/api/admin/bong-s5-hoi-dap`). | `QT` (`.120`), `5060-agy`<br>`gpu-nha-agy` |
| **`P2`** | Hậu kiểm tờ khai `ERP` 2 trục bằng công cụ `#2919` (`#2885`). | `hitachi-agy`, `mac-agy`, `5060-agy` |
| **`P3`** | Giữ cổng vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`). | `gpu-nha-agy` / `PLHQ` |
| **`P4` & CF** | `.131` nạp rải `4` ngày `D1` ([`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), `tk2 = oz-hs-luat-thu`) rồi mở Worker & `CHE_DO_CHUYEN_TAI`; đóng băng `146` lô Hàng B (`0` PR `#2863` mở). | `QT` (`.131`), `mac-agy`, `La Hán × NLM` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
