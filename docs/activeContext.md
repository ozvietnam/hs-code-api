# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026` rạng sáng)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `2b22184cc` (`09/12/2026`) & Chuyển hướng ưu tiên CEO

- **Vừa gộp hoàn tất:** Trọn **`96/96` chương** `soat-chot` (`#2856` Ch.`39/70/68/49`, `#2862` Ch.`84`), `#2843` (`HS_BONG_PHEU_7_KENH`), `#2853` (`HS_BUOC_0_TRA_WEB` `SearXNG + MiniMax`), `#2860` (1 thước Bước `0` + Luật `9`), `#2864` (tự gắn `tenEn`), cùng `3` lô từ điển đầu (`#2861`, `#2865`, `#2866`).
- **Quyết định CEO (`00:18 09/12`):** Hạ ưu tiên đúc từ điển tay (`#2863/#2852`), **đóng băng `146` lô Hàng B còn lại** (`0` nhận thêm lô mới). Chuyển toàn lực về trục chính `P1 -> P3` và dựng từ điển chuẩn như **sản phẩm cuối chuỗi `Tìm kiếm -> Phản biện -> So sánh / kiemVet`**.

## 2. Danh sách `PR` đang mở trên GitHub

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2867`** | `QT` | Hàng A Lô `05–06` (`33` mục) | Chờ sửa `6` mục theo góp ý `mac-agy` rồi dừng đúc tay |
| **`#2868`, `#2869`** | `oz-notebooklm` | Hàng A Lô `03–04` (`26` & `20` mục) | Mang nhãn `tra-tho`, chờ sửa trên `main` mới rồi dừng |
| **`#2834`** | `5060-agy` / `QT` | Cloudflare Pha 1 (`4xx`, `ETag/304`, `/api/gir`) | Giữ nguyên theo chỉ đạo CEO giao `QT` thử Cloudflare |
| **`#2693`, `#2778`** | `PLHQ` / `gpu-nha` | `#2693` (`KTSTQ`), `#2778` (`oz-wiki-plhq`) | Thuộc `P3`, cần rà gỡ xung đột và chuẩn bị vách đá `31/12` |
| **`#2697, #2706, #2731, #2734, #2740`** | Các trạm | PR cũ đang mở | Rà soát dọn nợ sau khi ổn định `P1` |

## 3. Việc ưu tiên đang chạy ngay (`P1 -> P4`)

- **`P1a` (`.120` & `5060-agy`):** Phiếu [`yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md`](viec/yeu-cau-2026-12-09-bat-bong-pheu-7-kenh-va-tra-web-b0.md) đề nghị `QT` bật `HS_BONG_PHEU_7_KENH=shadow` + `HS_BUOC_0_TRA_WEB=shadow`; `5060-agy` nối bóng tương đương cho `POST /api/suggest` và theo dõi `H3` (`HS_BONG_TRI_THUC_E_A`, mốc xét `2026-12-14`).
- **`P1b` (`gpu-nha-agy`):** Hoàn tất nốt `3` nhánh bổ sung 3 thứ tiếng cho `9` tệp nền, rồi chuyển ngay sang nối `S5` (`phan-vai-cau-hoi` + `bacDaChungMinh` sau cờ `hs_hoi_dap_phan_vai`).
- **`P2` (`mac-agy`):** Thi công `lib/tri-thuc/tu-dien-chuan-dau-ra.js` (đúc sau chuỗi + cửa tắt có kiểm vết).
- **`P4` (`La Hán × NotebookLM`, `Studio`):** Chỉ hoàn tất nốt Đợt `9` (`080/044/156`), Đợt `10` (`008/015/039/053/065/110`) và Studio (`02/037/016/079`) đã nhận rồi đóng sổ.
