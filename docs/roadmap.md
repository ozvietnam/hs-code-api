# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Kiến trúc Tự Đúc Kết ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; mọi nối ghép đường khách bọc sau công tắc mặc định `TẮT` (`off`) và chạy `shadow` trên `Cổng thật`.
- **Từ điển chuẩn là đầu ra cuối chuỗi (CEO `09/12`):** Chỉ đúc bản ghi chuẩn sau trọn chuỗi **`Bước 0 + Phễu 7 kênh -> Đi bậc & Phản biện (4 -> 6 -> 8) -> Kiểm vết (kiemVet)`** để lần sau đi cửa tắt có kiểm chứng. Giữ nghiêm đóng băng `146` lô Hàng B còn lại.

## 2. Đã xong trên `origin/main` (`e7283a4ca`, `09/12/2026` ca rạng sáng)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| `M-82`, `M-88` & `soat-chot` | **`96/96` chương** (`#2856`, `#2862`), `457` Ch.`98`, `11.414/11.414` dòng 8 số (`0` lệch trích dẫn), `23.412` thực thể, `334` `:tdN`, `hs-pack@v2` (`#2823`) |
| Bước `0`, Dữ liệu & Cổng OZ | `477` mục (`14` tệp: `9` miền + `khach-that-lo-01` + `lh-lo-074/013` + `#2869` lô 04 + `#2890` lô 015), `1.228/1.228` `tenEn`, `HS_BUOC_0_TRA_WEB`, `#2880` (`9405.21`/`8513.10`), `#2881` (`3926-3916-5604` & `3304-3926`), `#2886` (`so-tay-questions` + OpenAPI) |
| `P1a` & `P1b` (Bóng, Đi bậc, `S5`) | `HS_BONG_TRI_THUC_E_A=shadow` trên `.120`, `HS_BONG_PHEU_7_KENH` (`#2843`) nối cả `/api/suggest` đơn & batch (`#2883`), phiếu `.120` (`#2874`), `bo-di-bac.js` giữ thắng bảng bậc 4 (`#2879`), cửa quản trị + `failOpen` bóng Bước 0 (`#2893`), `xet-moc-bong-p1a.js` xét bóng 3 luồng (`#2895`), `S5` `phan-vai-cau-hoi` + `bacDaChungMinh` sau `HS_HOI_DAP_PHAN_VAI` (`#2887`) |
| `P2` & `P3` (Tự đúc & `PLHQ`) | `tu-dien-chuan-dau-ra.js` đúc cuối chuỗi + cửa tắt kiểm vết (`#2877`), bộ mẫu hậu kiểm `ERP` 2 trục (`#2882`), skill `hau-kiem-to-khai-erp` (`#2884`), `KTSTQ` bản thay thế tạm ngưng (`#2693`), sổ văn bản `oz-wiki-plhq 2026-12-08` (`#2778`) |

## 3. Thứ tự ưu tiên `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Việc trọng tâm kế tiếp | Trạm phụ trách |
|---|---|---|
| **`P1` (Cao nhất)** | **`P1a`:** `.120` bật `HS_BONG_PHEU_7_KENH=shadow` + `HS_BUOC_0_TRA_WEB=shadow` cùng `HS_BONG_TRI_THUC_E_A=shadow`; theo dõi mốc `2026-12-14` bằng `scripts/xet-moc-bong-p1a.mjs`; đồng bộ `bang-co` và lọc `endpoint` báo cáo bóng.<br>**`P1b`:** Mở cửa quản trị bóng `S5` (`#2898`), thử nghiệm `HS_HOI_DAP_PHAN_VAI` trên các dòng `ERP` treo và chốt số đo bậc thang. | `QT` (`.120`) + `5060-agy` (`P1a`)<br>`gpu-nha-agy` (`P1b`) |
| **`P2`** | Hoàn tất tối ưu tốc độ cửa tắt `tu-dien-chuan-dau-ra.js` (`#2897`) và chạy lô hậu kiểm tờ khai `ERP` 2 trục. | `mac-agy` / `5060-agy` |
| **`P3`** | Kiểm pha nửa đêm vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`). | `gpu-nha-agy` / `PLHQ` |
| **`P4`** | Thu quân nốt đúng các lô `#2863` đã nhận (`#2867` lô `05–06`, `La Hán × NLM`) rồi đóng sổ; giữ nghiêm đóng băng `146` lô Hàng B; giữ nguyên `#2834` cho `QT`. | `La Hán × NLM`, `QT` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
