# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Kiến trúc Tự Đúc Kết ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; mọi nối ghép đường khách bọc sau công tắc mặc định `TẮT` (`off`) và chạy `shadow` trên `Cổng thật`.
- **Từ điển chuẩn là đầu ra cuối chuỗi (CEO `09/12`):** Chỉ đúc bản ghi chuẩn sau trọn chuỗi **`Bước 0 + Phễu 7 kênh -> Đi bậc & Phản biện (4 -> 6 -> 8) -> Kiểm vết (kiemVet)`** để lần sau đi cửa tắt có kiểm chứng. Giữ nghiêm đóng băng `146` lô Hàng B còn lại.

## 2. Đã xong trên `origin/main` (`eec5059c0`, `09/12/2026` ca sáng)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| `M-82`, `M-88` & `soat-chot` | **`96/96` chương** (`#2856`, `#2862`), `457` Ch.`98`, `11.414/11.414` dòng 8 số (`0` lệch trích dẫn), `23.412` thực thể, `334` `:tdN`, `hs-pack@v2` (`#2823`) |
| Bước `0`, Dữ liệu & Cổng OZ | Tải động `data/buoc-0/tu-dien/*.jsonl` (`9` miền nền + các lô `#2863`), tối ưu Bước `0` (`#2903`), `1.228/1.228` `tenEn`, `HS_BUOC_0_TRA_WEB`, `#2880`, `#2881`, `#2886`, `#2697` (`8501` `37.5W`), `#2834` (Cloudflare Pha 1 `4xx`, `ETag/304`, `/api/gir`) |
| `P1a` & `P1b` (Bóng, Đi bậc, `S5`) | `.120` đã bật đủ `3/3` cờ `shadow` (`checklist120 = true`, `DANG_THU_THAP`) qua `#2874`, `#2883`, `#2893`, `#2895`, `#2900`, `#2902`, `#2904` (`GET /api/admin/xet-moc-bong-p1a`), `bo-di-bac.js` (`#2879`); `P1b` `S5` nối cả `/api/classify` & `/api/suggest` + cửa admin & bộ đo `ERP` treo (`#2887`, `#2898`, `#2908`) |
| `P2` & `P3` (Tự đúc & `PLHQ`) | `tu-dien-chuan-dau-ra.js` + tối ưu `TDC.03` (`#2877`, `#2897`), khép vòng `ngu-dem.js` + CLI `--duc-tu-dien-chuan` & rào `--ra` (`#2901`, `#2905`), hậu kiểm `ERP` 2 trục (`#2882`, `#2884`), `KTSTQ` (`#2693`), `oz-wiki-plhq 2026-12-08` (`#2778`) |

## 3. Thứ tự ưu tiên `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Việc trọng tâm kế tiếp | Trạm phụ trách |
|---|---|---|
| **`P1` (Cao nhất)** | **`P1a`:** Theo dõi thu thập `3` luồng `shadow` trên `.120` tới mốc `2026-12-14` (`ketLuanChung: DANG_THU_THAP`); tối ưu làm ấm nạp lạnh `H4` (`p95 = 33.432` ms / `155` tệp `116` MB).<br>**`P1b`:** Theo dõi số đo bóng `S5` trên `/api/classify` & `/api/suggest` (`/api/admin/bong-s5-hoi-dap`) trước khi xét mở cờ. | `QT` (`.120`) + `5060-agy` (`P1a`)<br>`gpu-nha-agy` (`P1b`) |
| **`P2`** | Hoàn tất công cụ chia lô nhỏ hậu kiểm `ERP` (`#2885`) và chạy lô hậu kiểm tờ khai `ERP` 2 trục. | `hitachi-agy`, `mac-agy`, `5060-agy` |
| **`P3`** | Giữ cổng kiểm pha nửa đêm vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`) và trực chuyển giao cuối năm. | `gpu-nha-agy` / `PLHQ` |
| **`P4`** | Thu quân nốt `#2867` + `6` lô `#2863` đang mở rồi đóng sổ; giữ đóng băng `146` lô Hàng B; Cloudflare giữ `/goi`, `/goi-nhom`, `Cache Rule Pha 1`, `oz-b0-tra` (`mac-agy` tiếp quản, tắt `/pheu` & `/tra` `410`). | `La Hán × NLM`, `mac-agy`, `QT` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
