# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`, `0` ký tự phần trăm); chi tiết xem [`lich-su/`](lich-su/).

## 1. Mục Tiêu Duy Nhất (`#2962`, [ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Nền tảng `4` mảng (`#2962`):** **Móng v2, Bước `0`, `API`, `5` Đạo Cloudflare** phục vụ `MCP` và chatbot; cỗ máy cũ (`lib/engine-loop.js`) chỉ bảo trì pháp lý và sự cố, không thêm tính năng/cờ mới.
- **Đo & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; nối đường khách bọc cờ `TẮT` (`off`), đo số liệu tươi kèm ngày giờ và commit trên `Cổng thật`.

## 2. Đã xong trên `origin/main` (`cd8c3e8f3`, `13/12/2026`)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| **Móng v1 & `M-82`** | `M-74` (`96` chương `nguong`, `0` mã trong `daiLuong`), `M-75` (`96` chương `liet-ke`), `M-76` (`96/96`), `M-82` (`97` thư mục `doc-mot-lan`, `11.414/11.414` dòng `8` số, `334` `:tdN`), `M-84` (`10` chương `lop-di-bang`) |
| **Móng v2 & Bước `0`** | `23.412` thực thể (`91/96` chương chuẩn có `chot` tại `cd8c3e8f3`), `data/buoc-0/tu-dien/*.jsonl` (`9` miền + `16` lô `#2863`), `data/trade-synonyms.json`, `#2964` (trần `2` Bước `0` không chặn trước bậc `4`), `bo-di-bac/` tách `8` mô-đun (`#2971`), `S1..S6` (`ADR-0014`) |
| **`5` Đạo Cloudflare** | `CF-1..CF-5` (`#2910..#2932`), `#2968` (Đạo `5` đủ trường `GET /api/tax` `11.871` mã, vách đá `31/12/2026` động, sổ bóng `5` Đạo nối `ngu-dem`) |
| **Tốc độ `P1a` & Bóng `S5`** | `18` PR `#1830` (`#2929..#2955`, `0` đổi `SHA-256`); bóng `S5` (`#2908`, `#2911`); gia hạn `HS_BONG_TRI_THUC_E_A` tới `2026-12-22` (`#2969`) |
| **Pháp lý & Chính sách** | `plhq-sync` xanh (`#2963`, `#2970`, `3.527` văn bản), vách đá `31/12/2026` (`#2972`: `174/2025/NĐ-CP`, `43/2026/NQ-CP`), `#2966/#2967/#2959`, hậu kiểm `ERP` `2` trục (`#2919`) |

## 3. Việc Trọng Tâm Kế Tiếp (`#2962` · `A ∩ B = ∅`)

| Nhóm việc | Nội dung cốt lõi | Trạm / Nguồn |
|---|---|---|
| **Hoàn tất Móng v2 còn sót** | `#2748` (Chú giải Ch.`98` `chuong:98:cg:1:1`), `#2739` (`chot` `5` chương cuối `04,07,55,57,74` -> `96/96`), `#2741` (`vai-tro-cau.jsonl` & dữ liệu bậc `4`), `#2586` (Chú giải `2` Phần XVI trong `bo-di-bac`) | `gpu-nha-agy`, `mac-agy` |
| **Cloudflare `5` Đạo (`M2`, `M3`)** | Nạp `D1` đủ `5` Đạo trên `10` tài khoản `oz-cf`, chạy bóng `cloudflare/5-dao/`, đối chứng rổ `200` ca với máy nhà và đo thời gian từ Việt Nam, hoàn thiện đầu ra `MCP`/chatbot | `QT` (`.131`), `mac-agy` |
| **Bảo trì pháp lý & ca khách** | Giữ mốc `31/12/2026`, đối chiếu lại `tariff` & `ktcnLists` đang `DUE`, xử lý nốt ca `#2956`, `#2957`, `#243`, `#1475` | `hitachi-agy`, `5060-agy`, `mac-agy` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
