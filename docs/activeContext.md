# Bàn Giao Ca Sống — `hs-code-api` (`10/12/2026` ca đêm)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`7992b8759`, `10/12/2026` ca đêm)

- **`5` Đạo Cloudflare (`CF-1 -> CF-5` xong trọn trong kho):** Bên cạnh `CF-1..CF-4` (`#2910, #2913, #2916, #2918` `fdd49ad17`), đã gộp `CF-5` `#2932` (`3b1595c9b`, đấu phích cắm `oz-b0-tra` chạy song song Bước `0`, phiếu [`yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md`](viec/yeu-cau-2026-12-09-cam-phich-oz-b0-tra-song-song.md)). Trên `.131` giữ nguyên kết quả đóng gói/đối chứng (`bundleSha 43f811d7...`, `0` lệch chữ luật, `198/200` qua `D1`, `32/32` kiểm vận hành, lưu ý `tk2 = oz-hs-luat-thu`, nạp rải `4` ngày `D1`). Xem [`luong-5-dao-cloudflare.md`](van-hanh/luong-5-dao-cloudflare.md).
- **Chuỗi tối ưu tốc độ `P1a` (`#1830`, `5060-agy`):** Đã gộp `8` PR tối ưu lớn không đổi kết quả `SHA-256`: `#2930` (`c54915001`, làm ấm & khử trùng `H4`, `13,8x`), `#2929` (`115a1f5e3`, `timThucThe`, `58,5x`), `#2934` (`eb95cefd3`, `searchCandidates`, `4,96x`), `#2933` (`f836a1268`, `goiBac`, `7,2x–7,6x`), `#2940` (`48864628d`, đệm `phaiDoc`, `64,1x–66,4x`), `#2941` (`1620cbac8`, `chi-muc` `FTS5`, `16,2x` cụm con / `3,63x` hỗn hợp), `#2942` (`93e979e9c`, `dan-chieu` `6,6x` ấm / `canhRa` `O(1)`), `#2943` (`7992b8759`, `dung-bang-canh` `1,55x–1,60x`).
- **Bước `0` (`#2863`) & thực chiến:** Đã gộp trọn `10` lô `#2863` đợt mới (`#2921..#2925`, `#2936` Ch.`44`, `#2938` Ch.`33`, `#2937` Ch.`80`, `#2935` Ch.`94`, `#2939` Ch.`55` `675de3645` — `0` PR `#2863` còn mở) cùng `#2926` (`data/trade-synonyms.json`, từ điển vang karaoke) và `#2928` (đồng bộ bản đồ mốc trước); giữ nghiêm đóng băng `146` lô Hàng B còn lại. `.120` đang thu thập `3/3` luồng `shadow` tới `2026-12-14`.

## 2. Danh sách `PR` đang mở thực tế trên GitHub (`5` PR)

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2931`** | `gpu-nha-agy` | Cờ `HS_TIEN_LE_GIU_DAU` chặn khớp nhầm tiền lệ bỏ dấu (`#2927`) | Nhãn `tra-tho` — sửa theo biên bản |
| **`#2706, #2731, #2734, #2740`** | Các trạm | `4` PR tồn cũ (`#2740` nhãn `tra-tho`) | Dọn sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4` & `.131`)

- **`P1a` (`.120` & `5060-agy`):** `.120` tiếp tục thu thập `3` luồng `shadow` tới `2026-12-14` (`GET /api/admin/xet-moc-bong-p1a`); `5060-agy` tiếp tục tối ưu lớp đồ thị/tri thức sau `8` PR tốc độ đã gộp và chốt phiếu `oz-b0-tra` `.120` khi `QT` bật.
- **`P1b` (`gpu-nha-agy`):** Theo dõi bóng `S5` (`/api/admin/bong-s5-hoi-dap`).
- **`.131` (`QT` / `mac-agy`):** Nạp rải `4` ngày `D1` (`tk2 = oz-hs-luat-thu`) theo [`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), rồi triển khai Worker sống & mở dần `CHE_DO_CHUYEN_TAI`.
- **`P2` (`hitachi-agy` / `mac-agy` / `5060-agy`):** Chạy lô hậu kiểm tờ khai `ERP` 2 trục bằng công cụ `#2919`.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Giữ cổng vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
