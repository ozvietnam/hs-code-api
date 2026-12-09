# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026` ca tối)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`a6527fecc`, `09/12/2026` ca tối)

- **`5` Đạo Cloudflare (`CF-1 -> CF-4` xong trọn trong kho):** Đã gộp `#2918` (`fdd49ad17`, `CF-4` phân tuyến biên `16/16` `api/*.js`, tường `.120`, chạy bóng `4` nấc). Trên `.131`, `mac-agy` đã đóng gói & đối chứng tại mốc `6dc12423b`: `bundleSha 43f811d7...`, `0` lệch chữ luật, `198/200` qua `D1`, `32/32` kiểm vận hành; chưa ghi đè Worker sống. Xem [`luong-5-dao-cloudflare.md`](van-hanh/luong-5-dao-cloudflare.md).
- **`P1 -> P3` & thu quân `#2863`:** Đã gộp `#2917` (`d6642d3df`, `#2914` mục `5` `38249999`), `#2919` (`de46be9ae`, chia lô nhỏ hậu kiểm `ERP` `#2885`), `#2920` (`6cad01bbc`, lô khách thật `05–06`, đóng `#2867`) và thu quân gộp sạch trọn `6` lô `#2863` đợt trước (`#2906, #2892, #2875, #2888, #2878, #2876`). `.120` đang thu thập đủ `3/3` cờ `shadow` tới `2026-12-14`.

## 2. Danh sách `PR` đang mở thực tế trên GitHub

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2921..#2925`** | `La Hán × NLM` | `5` lô `#2863` mới mở (`nlm-lo-004, 028, 078, 001, 026`, Ch.`32, 35, 58, 60, 84`) | Chờ CI & kiểm toán chéo; giữ đóng băng `146` lô Hàng B còn lại |
| **`#2706, #2731, #2734, #2740`** | Các trạm | `4` PR tồn cũ (`#2706` đã bật `auto-merge`, `#2740` nhãn `tra-tho`) | Dọn sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4` & `.131`)

- **`.131` (`QT` / `mac-agy`):** Nạp rải `4` ngày `D1` (`dot-1..dot-4` cho `dao_2_chi_muc`, `3` ngày cho `dao_3_do_thi`, lưu ý `tk2 = oz-hs-luat-thu`) theo [`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), rồi mới triển khai Worker sống & mở dần `CHE_DO_CHUYEN_TAI`.
- **`P1a` (`.120` & `5060-agy`):** Thu thập bóng tới `2026-12-14` (`GET /api/admin/xet-moc-bong-p1a`), tối ưu làm ấm & tốc độ `H4`/`timThucThe`.
- **`P1b` (`gpu-nha-agy`):** Theo dõi bóng `S5` (`/api/admin/bong-s5-hoi-dap`).
- **`P2` (`hitachi-agy` / `mac-agy` / `5060-agy`):** Chạy lô hậu kiểm tờ khai `ERP` 2 trục bằng công cụ `#2919`.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Giữ cổng vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
