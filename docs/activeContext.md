# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026` ca rạng sáng)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `e7283a4ca` (`09/12/2026` ca rạng sáng) — Đã gộp `origin/main`

- **`P1a` (`5060-agy`):** `#2874` (phiếu bật bóng `.120`), `#2879` (`bo-di-bac.js` giữ nhóm thắng bảng bậc 4), `#2883` (`e7283a4ca`, nối bóng Phễu 7 kênh cho `POST /api/suggest` đơn & batch), `#2893` (`4a76fcbe9`, cửa quản trị + `failOpen` bóng Bước 0 tra web), `#2895` (`xet-moc-bong-p1a.js` bộ xét mốc chạy bóng 3 luồng cho hạn `2026-12-14`).
- **`P1b` (`gpu-nha-agy`):** `#2887` (`92342e52a`, nối `S5` `phan-vai-cau-hoi` + `bacDaChungMinh` sau cờ `HS_HOI_DAP_PHAN_VAI`).
- **`P2` (`mac-agy`):** `#2877` (`tu-dien-chuan-dau-ra.js` đúc cuối chuỗi + cửa tắt có kiểm vết), `#2882` (bộ mẫu hậu kiểm tờ khai `ERP` 2 trục), `#2884` (skill `hau-kiem-to-khai-erp`).
- **`P3` (`PLHQ`):** `#2693` (`KTSTQ` hiệu lực khi bản thay thế tạm ngưng), `#2778` (đồng bộ sổ văn bản `oz-wiki-plhq 2026-12-08`).
- **Dữ liệu & Cổng OZ:** `#2880` (`#2776` đèn bàn LED `9405.21`/`8513.10`), `#2881` (`#2725` sổ tay đối xứng `3926-3916-5604` & `3304-3926`), `#2886` (`#2700` `so-tay-questions` + OpenAPI), `#2869` (`#2863` lô 04), `#2890` (`5064e8425`, `#2863` lô 015 nhóm `4202` `15` mục — nâng Bước `0` lên `477` mục / `14` tệp).

## 2. Danh sách `PR` đang mở thực tế trên GitHub

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2897`, `#2900`** | `5060-agy` | `P2` tối ưu `TDC.03` (`#2897`, đã ký `MAC-AGY-DUYET` chờ auto-merge) & `P1a` đồng bộ `bang-co`/`viec` (`#2900`) | Đang chạy CI |
| **`#2898`** | `gpu-nha-agy` | `P1b`: cửa quản trị & ghi tệp số đo chạy bóng `S5` | Đang chạy CI |
| **`#2834`** | `5060-agy` / `QT` | Cloudflare Pha 1 (`4xx`, `ETag/304`, `/api/gir`) | Giữ nguyên chờ `QT` thử Cloudflare |
| **`#2867` & các lô `#2863` đã nhận** | `QT`, `La Hán × NLM` | `P4`: `#2867` lô `05–06` và các lô nhận trước lệnh đóng băng | Thu quân nốt rồi đóng sổ; giữ nghiêm đóng băng `146` lô Hàng B còn lại |
| **`#2697, #2706, #2731, #2734, #2740`** | Các trạm | Nhóm PR cũ tồn đang mở | Rà soát dọn nợ sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4`)

- **`P1a` (`.120` & `5060-agy`):** Theo phiếu [`yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md`](viec/yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md), `.120` bật `HS_BONG_PHEU_7_KENH=shadow` + `HS_BUOC_0_TRA_WEB=shadow` cùng `HS_BONG_TRI_THUC_E_A=shadow`; theo dõi mốc `2026-12-14` bằng `scripts/xet-moc-bong-p1a.mjs` và hoàn thiện lọc `endpoint` báo cáo bóng.
- **`P1b` (`gpu-nha-agy`):** Hoàn tất `#2898`, thử nghiệm thực tế `HS_HOI_DAP_PHAN_VAI` trên các dòng `ERP` treo và chốt số đo bậc thang.
- **`P2` (`mac-agy` / `5060-agy`):** Hoàn tất tối ưu tốc độ cửa tắt `tu-dien-chuan-dau-ra.js` (`#2897`) và chạy lô hậu kiểm tờ khai `ERP` 2 trục.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Kiểm pha nửa đêm vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
- **`P4` (`La Hán × NLM`, `QT`):** Thu quân nốt đúng các lô đã nhận rồi đóng sổ; giữ nguyên `#2834` cho `QT`.
