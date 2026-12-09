# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026` ca sáng)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `f9c6b09e7` (`09/12/2026` ca sáng) — Đã gộp `origin/main`

- **`P1a` (`5060-agy`):** `#2874` + `#2900` (phiếu `.120` & đồng bộ `laySoODau` 3 cờ `P1a`), `#2879` (`bo-di-bac.js`), `#2883` + `#2902` (nối bóng Phễu 7 kênh cho `/api/suggest` đơn & batch, lọc `?endpoint=` và fail-open), `#2893` (cửa quản trị + `failOpen` bóng Bước `0`), `#2895` (`xet-moc-bong-p1a.js` 3 luồng), `#2903` (`8b3373019`, tối ưu khớp Bước `0` & nạp lười `timThucThe` trị gốc `Ca 8` lát `5/8`).
- **`P1b` (`gpu-nha-agy`):** `#2887` (`HS_HOI_DAP_PHAN_VAI` + `bacDaChungMinh`), `#2898` (`3d7b65930`, cửa quản trị `GET /api/admin/bong-s5-hoi-dap` và ghi tệp bóng `S5`).
- **`P2` (`mac-agy` + `5060-agy`):** `#2877` + `#2897` (`tu-dien-chuan-dau-ra.js` + tối ưu cửa tắt `TDC.03`), `#2901` (`769e97a2c`, khép vòng `ngu-dem.js` với `tu-dien-chuan-dau-ra` qua `kiemVet` sống), `#2882` (bộ mẫu hậu kiểm `ERP`), `#2884` (skill `hau-kiem-to-khai-erp`).
- **`P3` (`PLHQ`):** `#2693` (`KTSTQ` hiệu lực khi bản thay thế tạm ngưng), `#2778` (sổ văn bản `oz-wiki-plhq 2026-12-08`).
- **Dữ liệu & Cổng OZ:** `#2880` (`#2776` đèn bàn LED), `#2881` (`#2725` sổ tay đối xứng), `#2886` (`#2700` `so-tay-questions` + OpenAPI), các lô `#2863` tải động trong `data/buoc-0/tu-dien/*.jsonl` (`#2869`, `#2890`, `#2891`).

## 2. Danh sách `PR` đang mở thực tế trên GitHub

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2904`** | `5060-agy` | `P1a`: cửa quản trị `GET /api/admin/xet-moc-bong-p1a` & lọc `endpointH4` | Đã ký `MAC-AGY-DUYET`, `auto-merge` |
| **`#2905`** | `5060-agy` | `P2`: nối cờ `--duc-tu-dien-chuan` xuất tệp cửa tắt cho CLI `ngu-dem` | Đang chạy CI |
| **`#2834`** | `5060-agy` / `QT` | Cloudflare Pha 1 (`4xx`, `ETag/304`, `/api/gir`) | Giữ nguyên chờ `QT` thử Cloudflare |
| **`#2867` & các lô `#2863` đã nhận** | `QT`, `La Hán × NLM` | `P4`: `#2867` lô `05–06` và các lô nhận trước lệnh đóng băng | Thu quân nốt rồi đóng sổ; giữ nghiêm đóng băng `146` lô Hàng B |
| **`#2697, #2706, #2731, #2734, #2740`** | Các trạm | Nhóm PR cũ tồn đang mở | Rà soát dọn nợ sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4`)

- **`P1a` (`.120` & `5060-agy`):** Theo phiếu [`yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md`](viec/yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md), `.120` bật `HS_BONG_PHEU_7_KENH=shadow` + `HS_BUOC_0_TRA_WEB=shadow` cùng `HS_BONG_TRI_THUC_E_A=shadow`; hoàn tất `#2904` và theo dõi mốc `2026-12-14` qua `scripts/xet-moc-bong-p1a.mjs`.
- **`P1b` (`gpu-nha-agy`):** Thử nghiệm thực tế `HS_HOI_DAP_PHAN_VAI` trên các dòng `ERP` treo qua `/api/admin/bong-s5-hoi-dap` và chốt số đo bậc thang.
- **`P2` (`mac-agy` / `5060-agy` / `hitachi-agy`):** Hoàn tất `#2905` (CLI `--duc-tu-dien-chuan`) và `#2885` (công cụ chia lô nhỏ), rồi chạy lô hậu kiểm tờ khai `ERP` 2 trục.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Kiểm pha nửa đêm vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
- **`P4` (`La Hán × NLM`, `QT`):** Thu quân nốt đúng các lô đã nhận rồi đóng sổ; giữ nguyên `#2834` cho `QT`.
