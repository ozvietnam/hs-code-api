# Bàn Giao Ca Sống — `hs-code-api` (`10/12/2026` ca sáng)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`530c7b03d`, `10/12/2026` ca sáng)

- **`5` Đạo Cloudflare (`CF-1 -> CF-5` xong trong kho):** `CF-1..CF-4` (`#2910,#2913,#2916,#2918` `fdd49ad17`) và `CF-5` `#2932` (`3b1595c9b`, `oz-b0-tra` Bước `0`, [`yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md`](viec/yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md)). Trên `.131`: `bundleSha 43f811d7...`, `0` lệch chữ luật, `198/200` `D1`, `32/32` vận hành, `tk2 = oz-hs-luat-thu`, nạp rải `4` ngày `D1`. Xem [`luong-5-dao-cloudflare.md`](van-hanh/luong-5-dao-cloudflare.md).
- **Chuỗi tốc độ `P1a` (`#1830`, `5060-agy`, `0` đổi `SHA-256`):** Đã gộp `13` PR trên `main`: `#2930` (`c54915001` `H4` `13,8x`), `#2929` (`115a1f5e3` `timThucThe` `58,5x`), `#2934` (`eb95cefd3` `searchCandidates` `4,96x`), `#2933` (`f836a1268` `goiBac` `7,2x–7,6x`), `#2940` (`48864628d` `phaiDoc` `64,1x–66,4x`), `#2941` (`1620cbac8` `chi-muc` `FTS5` `16,2x`/`3,63x`), `#2942` (`93e979e9c` `dan-chieu` `6,6x`), `#2943` (`7992b8759` `dung-bang-canh` `1,55x–1,60x`), `#2945` (`430f676ee` `tieu-chi-6` `4,96x`), `#2946` (`e9da2cc9a` `tang-khong-ma` `16,6x–21,2x`), `#2947` (`bffe0b861` `dinh-tuyen-loai-khac` `diBacPhanLoai` `2,56x`), `#2948` (`b0dd1693b` `lien-tuong` `0`-ULP `1,46x` lạnh / `30.178x` ấm), `#2949` (`530c7b03d` `precedent-search` `0`-ULP `6,42x`).
- **Bước `0` (`#2863`), sửa lỗi & bản đồ:** Đã gộp `#2931` (`6e4bfd39d`, cờ `HS_TIEN_LE_GIU_DAU` `#2927`), `#2944` (`f5ef31492`, đồng bộ bản đồ mốc trước), trọn `10` lô `#2863` đợt mới (`#2921..#2925,#2935..#2939`, `0` PR `#2863` còn mở) và `#2926` (`data/trade-synonyms.json`); giữ đóng băng `146` lô Hàng B. `.120` thu thập `3/3` luồng `shadow` tới `2026-12-14`.

## 2. Danh sách `PR` đang mở thực tế trên GitHub (`6` PR)

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2950`** | `5060-agy` | Tối ưu `confusion-pairs` (`#1830`, `0` đổi `SHA-256`) | Chờ CI / `QT` duyệt |
| **`#2951`** | `5060-agy` | Tối ưu `hop-nhat-ung-vien` (`#1830`, `0` đổi `SHA-256`) | Chờ CI / `QT` duyệt |
| **`#2706, #2731, #2734, #2740`** | Các trạm | `4` PR tồn cũ (`#2740` nhãn `tra-tho`) | Dọn sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4` & `.131`)

- **`P1a` (`.120` & `5060-agy`):** `.120` thu thập `3` luồng `shadow` tới `2026-12-14` (`GET /api/admin/xet-moc-bong-p1a`); `5060-agy` tiếp `#1830` sau `13` PR tốc độ (`#2950,#2951` chờ duyệt) và chốt `oz-b0-tra` `.120` khi `QT` bật.
- **`P1b` (`gpu-nha-agy`):** Theo dõi bóng `S5` (`/api/admin/bong-s5-hoi-dap`).
- **`.131` (`QT` / `mac-agy`):** Nạp rải `4` ngày `D1` (`tk2 = oz-hs-luat-thu`) theo [`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), triển khai Worker sống & mở `CHE_DO_CHUYEN_TAI`.
- **`P2` (`hitachi-agy` / `mac-agy` / `5060-agy`):** Chạy lô hậu kiểm tờ khai `ERP` 2 trục bằng công cụ `#2919`.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Giữ cổng vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
