# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026` ca sáng)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `eec5059c0` (`09/12/2026` `08:50` VN) — Đã gộp `origin/main`

- **`P1a` (`5060-agy` & `.120`):** `#2874`, `#2879`, `#2883`, `#2893`, `#2895`, `#2900`, `#2902`, `#2903`, `#2904` (`2931fcab1`, cửa admin `xet-moc-bong-p1a` & lọc `endpointH4`), `#2907` (`94a0014d7`). Trên `.120` (`cfdd73e59`), `QT` đã xác nhận bật đủ `3/3` cờ `shadow` (`checklist120 = true`, `ketLuanChung: DANG_THU_THAP`, `H3` `43` lượt, `H4` `19` lượt `0` LLM, `Bước 0` `9` dòng `0` fail-open).
- **`P1b` (`gpu-nha-agy`):** `#2887`, `#2898`, `#2908` (`cfdd73e59`, nối `S5` cho `POST /api/suggest` và chốt bộ đo `ERP` treo + bậc thang).
- **`P2` (`mac-agy` + `5060-agy`):** `#2877`, `#2897`, `#2901`, `#2905` (`62c3580d2`, CLI `ngu-dem --duc-tu-dien-chuan` + rào `--ra`), `#2882`, `#2884`.
- **`P3` (`PLHQ`):** `#2693` (`KTSTQ`), `#2778` (`oz-wiki-plhq 2026-12-08`).
- **Dữ liệu, Tìm kiếm & Cloudflare:** `#2880`, `#2881`, `#2886`, `#2697` (`34d57dc99`, khóa ngưỡng `37.5W` nhóm `8501`), `#2834` (`eec5059c0`, Cloudflare Pha 1 — `mac-agy` tiếp quản phần Cloudflare sống từ `QT` theo `BAN-GIAO` `09/12`, tắt `/pheu` & `/tra` `410`), cùng các lô `#2863` tải động trong `data/buoc-0/tu-dien/*.jsonl` (`#2868`, `#2869`, `#2889`, `#2890`, `#2891`, `#2894`, `#2899`).

## 2. Danh sách `PR` đang mở thực tế trên GitHub (`11` PR)

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2867` & `6` lô `#2863`** | `QT`, `La Hán × NLM` | `#2867` lô `05–06` và `6` lô `#2875, #2876, #2878, #2888, #2892, #2906` | Đang sửa `tra-tho` thu quân nốt rồi đóng sổ; giữ đóng băng `146` lô Hàng B |
| **`#2706, #2731, #2734, #2740`** | Các trạm | Nhóm `4` PR cũ tồn đang mở (`#2706` đã bật `auto-merge`) | Rà soát dọn nợ sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4`)

- **`P1a` (`.120` & `5060-agy`):** Phiếu [`yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md`](viec/yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md) đã nghiệm thu `3/3`; tiếp tục thu thập tới mốc `2026-12-14` qua `GET /api/admin/xet-moc-bong-p1a` và tối ưu làm ấm nạp lạnh `H4` (`p95 = 33.432` ms / `155` tệp `116` MB).
- **`P1b` (`gpu-nha-agy`):** Theo dõi số đo bóng `S5` trên `/api/classify` & `/api/suggest` (`/api/admin/bong-s5-hoi-dap`).
- **`P2` (`hitachi-agy` / `mac-agy` / `5060-agy`):** Hoàn tất `#2885` (công cụ chia lô nhỏ) và chạy lô hậu kiểm tờ khai `ERP` 2 trục.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Giữ cổng kiểm pha nửa đêm vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
- **`P4` (`La Hán × NLM`, `mac-agy`, `QT`):** Thu quân nốt `7` PR `#2863` đang mở; giữ phần Cloudflare sống (`/goi`, `/goi-nhom`, `Cache Rule Pha 1`, `oz-b0-tra`).
