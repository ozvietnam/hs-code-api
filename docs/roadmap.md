# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Kiến trúc Tự Đúc Kết ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; mọi nối ghép đường khách bọc sau công tắc mặc định `TẮT` (`off`) và chạy `shadow` trên `Cổng thật`.
- **Từ điển chuẩn là đầu ra cuối chuỗi (CEO `09/12`):** Chỉ đúc bản ghi chuẩn sau trọn chuỗi **`Bước 0 + Phễu 7 kênh -> Đi bậc & Phản biện (4 -> 6 -> 8) -> Kiểm vết (kiemVet)`** để lần sau đi cửa tắt có kiểm chứng. Giữ nghiêm đóng băng `146` lô Hàng B còn lại.

## 2. Đã xong trên `origin/main` (`a6527fecc`, `09/12/2026` ca tối)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| `M-82`, `M-88` & `soat-chot` | **`96/96` chương** (`#2856`, `#2862`), `457` Ch.`98`, `11.414/11.414` dòng 8 số (`0` lệch trích dẫn), `23.412` thực thể, `334` `:tdN`, `hs-pack@v2` (`#2823`) |
| Bước `0` & Dữ liệu thực chiến | Tải động `data/buoc-0/tu-dien/*.jsonl` (`9` miền nền + thu quân gộp sạch `6` lô `#2863` đợt trước `#2906, #2892, #2875, #2888, #2878, #2876` và `#2920` `6cad01bbc` lô khách thật `05–06`), `#2903`, `1.228/1.228` `tenEn`, `#2697`, `#2915` (`8505.19`), `#2917` (`d6642d3df`, `#2914` mục `5` `38249999`) |
| **`5` Đạo Cloudflare (`CF-1 -> CF-4`)** | Đã gộp trọn `4` chặng (`#2910`, `#2913`, `#2916`, `#2918` `fdd49ad17`): Cửa Tổng `cua-worker.mjs` + `10` bản sao `dao-worker.mjs` (`D1`), đồng bộ `1` chiều theo `bundleSha`; `.131` đã đóng gói & đối chứng `198/200`, kiểm vận hành `32/32` (`16/16` `api/*.js`) |
| `P1a` & `P1b` (Bóng, Đi bậc, `S5`) | `.120` đã bật đủ `3/3` cờ `shadow` (`DANG_THU_THAP`) qua `#2874..#2907` (`GET /api/admin/xet-moc-bong-p1a`), `bo-di-bac.js` (`#2879`); `P1b` `S5` nối `/api/classify` & `/api/suggest` (`#2908`, `#2911`) |
| `P2` & `P3` (Tự đúc & `PLHQ`) | `tu-dien-chuan-dau-ra.js` + `ngu-dem.js` (`#2897`, `#2901`, `#2905`), hậu kiểm `ERP` 2 trục (`#2882`, `#2884`) + công cụ chia lô nhỏ `#2919` (`de46be9ae`, `#2885`), `KTSTQ` (`#2693`), `oz-wiki-plhq 2026-12-08` (`#2778`) |

## 3. Thứ tự ưu tiên `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Việc trọng tâm kế tiếp | Trạm phụ trách |
|---|---|---|
| **`P1` (Cao nhất)** | **`P1a`:** Theo dõi thu thập `3` luồng `shadow` trên `.120` tới `2026-12-14`; tối ưu làm ấm & tốc độ `H4`/`timThucThe` (`p95 = 33.432` ms).<br>**`P1b`:** Theo dõi số đo bóng `S5` trên `/api/classify` & `/api/suggest` (`/api/admin/bong-s5-hoi-dap`). | `QT` (`.120`) + `5060-agy` (`P1a`)<br>`gpu-nha-agy` (`P1b`) |
| **`P2`** | Chạy lô hậu kiểm tờ khai `ERP` 2 trục bằng công cụ chia lô nhỏ `#2919` (`#2885`). | `hitachi-agy`, `mac-agy`, `5060-agy` |
| **`P3`** | Giữ cổng kiểm pha nửa đêm vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`). | `gpu-nha-agy` / `PLHQ` |
| **`P4` & Cloudflare** | `.131` nạp rải `4` ngày `D1` cho `5` đạo theo [`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md) (lưu ý `tk2 = oz-hs-luat-thu`) rồi triển khai Worker sống & mở dần `CHE_DO_CHUYEN_TAI`; soát `5` PR `#2863` mới mở (`#2921..#2925`), giữ đóng băng `146` lô Hàng B. | `QT` (`.131`), `mac-agy`, `La Hán × NLM` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
