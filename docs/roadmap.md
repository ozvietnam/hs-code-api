# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Kiến trúc Tự Đúc Kết ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; mọi nối ghép đường khách phải bọc sau công tắc mặc định `TẮT` (`off`) và chạy `shadow` trên `Cổng thật`.
- **Từ điển chuẩn là đầu ra cuối chuỗi (CEO `09/12`):** Mặt hàng chỉ được đúc bản ghi chuẩn sau khi đi trọn **`Tìm kiếm (Bước 0 + Phễu 7 kênh) -> Đi bậc & Phản biện luật (4 -> 6 -> 8) -> So sánh & Kiểm vết (kiemVet)`** để lần sau đi cửa tắt có kiểm chứng. Đóng băng đúc tay `146` lô Hàng B còn lại.

## 2. Đã xong trên `origin/main` (`2b22184cc`, `09/12/2026`)

| Mảng | Độ phủ đã kiểm máy trên `main` |
|---|---|
| `M-82`, `M-88` & `soat-chot` (`Đ2/H6`) | **`96/96` chương** khép trọn (`#2856`, `#2862`), `457` Ch.`98`, `11.414/11.414` dòng 8 số (`0` lệch trích dẫn), `23.412` thực thể |
| Bước `0` hạt giống & Tra web | `442` mục (`9` miền nền + `khach-that-lo-01` + `lh-lo-074/013`), `1.228/1.228` `tenEn`, `HS_BUOC_0_TRA_WEB` (`SearXNG + MiniMax`), `1` thước `0/2/4/8` (`#2860`) |
| Phễu `7` kênh, `H4`, `S1..S6` & `Đ4` | Xuyên `334` `:tdN`, `S1..S6` hoàn tất, `HS_BONG_PHEU_7_KENH` (`#2843`), `HS_BONG_TRI_THUC_E_A=shadow` trên `.120`, `hs-pack@v2` (`#2823`) |

## 3. Thứ tự ưu tiên mới `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Mục tiêu & việc trọng tâm | Trạm phụ trách |
|---|---|---|
| **`P1` (Cao nhất)** | **`P1a`:** Bật `HS_BONG_PHEU_7_KENH=shadow` + `HS_BUOC_0_TRA_WEB=shadow` trên `.120`; nối bóng Phễu `7` kênh cho `/api/suggest`; theo dõi bóng `H3`.<br>**`P1b`:** Nối `S5` (`phan-vai-cau-hoi` + `bacDaChungMinh` sau cờ `hs_hoi_dap_phan_vai`) gỡ `144` dòng `ERP` treo & chặn báo sai 6 số. | `QT` (`.120`) + `5060-agy` (`P1a`)<br>`gpu-nha-agy` (`P1b`) |
| **`P2`** | **Khép vòng đúc từ điển chuẩn cuối chuỗi & cửa tắt có kiểm vết** (`tu-dien-chuan-dau-ra.js` + `ngu-dem.js` + cổng `kiemVet` sống). | `mac-agy` |
| **`P3`** | **Pháp lý Hải quan & Vách đá `31/12/2026`:** hoàn tất `#2693` (`KTSTQ`), `#2778` (`oz-wiki-plhq`), kiểm pha nửa đêm `174/2025/NĐ-CP` & `43/2026/NQ-CP`. | `gpu-nha-agy` |
| **`P4`** | **Thu quân `#2863/#2852`:** nghiệm thu nốt đúng các lô đã `NHẬN` (`#2867/#2868/#2869`, 9 tệp 3-ngữ, Đợt 9–10, Studio) rồi đóng sổ; giữ nguyên `#2834` (`QT` Cloudflare). | `La Hán × NLM`, `Studio`, `QT` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
