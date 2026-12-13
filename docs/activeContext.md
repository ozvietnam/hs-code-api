# Bàn Giao Ca Sống — `hs-code-api` (`13/12/2026`)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`, `0` ký tự phần trăm). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`cd8c3e8f3`, `13/12/2026`)

- **Mục tiêu duy nhất (`#2962`, CEO chốt `11/12`):** Hoàn thiện `4` mảng nền tảng (**Móng v2, Bước `0`, `API`, `5` Đạo Cloudflare** `ADR-0016`) phục vụ `MCP` và chatbot; cỗ máy cũ (`lib/engine-loop.js`) chỉ bảo trì pháp lý/sự cố. Đã đóng `81` thẻ/PR cũ ngày `11/12`.
- **`5` Đạo Cloudflare & Gia cố nền (`#2959..#2972` đã gộp):**
  - `#2963` (`ef412e689` + `#2970` `ee0c1b34f`): sửa xếp hạng `searchByTen` trong `lib/plhq-registry.js` và đồng bộ `plhq-sync` (`3.527` văn bản).
  - `#2964` (`d99f6cb59`): Bước `0` trần `2` không dừng trước bậc `4` (hết `79/250` ca bị giữ oan).
  - `#2965` (`7bab608da`): rút gọn `AGENTS.md` dưới `6 KB`, khử trùng với `CLAUDE.md`.
  - `#2966`, `#2967`, `#2959`: sửa ca `#2956`, `#2957`, `#2958` (`41/2026/TT-BXD`, bông mút `96162000`, cặp `7307`, bảng tư vấn không bật `review.needed`).
  - `#2968` (`5064ee816`): Đạo `5` đủ trường `GET /api/tax` (`11.871` mã), lật vách đá `31/12/2026` động, nối sổ bóng `5` Đạo sang `ngu-dem`.
  - `#2971` (`632945fd3`) & `#2969` (`618d7feba`): tách `lib/tri-thuc/bo-di-bac.js` thành `8` mô-đun `<= 600` dòng; gia hạn xét `HS_BONG_TRI_THUC_E_A` sang `2026-12-22`.
  - `#2972` (`cd8c3e8f3`): soát hạn `31/12/2026` cho `vatReduction` (`174/2025/NĐ-CP`) và `mfnTemporaryFuel` (`43/2026/NQ-CP`) ngày `13/12/2026` (`tariff` và `ktcnLists` còn `DUE`).
- **Tốc độ `P1a` (`#1830`, `5060-agy`):** Đã gộp trọn `18` PR (`#2929..#2955`, `0` đổi `SHA-256`).

## 2. Hàng đợi `PR` & Thẻ đang mở (`13/12/2026`)

| Hạng mục | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2973`** | `5060-agy` | `api/notes`: không bịa phân nhóm không tồn tại, tuỳ chọn ẩn `nutLuat` (`#2956`) | Đang mở (`0` `tra-tho`) |
| **`#2748`, `#2739`, `#2741`** | `gpu-nha-agy` | Số hoá Chú giải Ch.`98` (`chuong:98:cg:1:1`), phủ `chot` `5` chương cuối (`96/96` chương chuẩn), chuẩn vai trò câu bậc `4` | Đợt dọn Móng v2 `13/12` |

## 3. Việc ưu tiên kế tiếp (`#2962` & Mốc `31/12/2026`)

- **Cloudflare `5` Đạo (`.131` / `QT` / `mac-agy`):** Nạp đủ `D1` `5` Đạo lên `10` tài khoản `oz-cf`, triển khai `cloudflare/5-dao/{cua,dao}-worker.mjs`, bật chạy bóng & đối chiếu `200` ca với máy nhà (`M2`), đo thời gian từ Việt Nam.
- **Bảo trì pháp lý & khách (`M1`, `#2956..#2958`, `#243`, `#1475`):** Giữ cổng vách đá `31/12/2026`, soát lại `tariff` & `ktcnLists` đang `DUE`, hoàn tất các mục còn lại của `#2956/#2957` và `#2586` (Chú giải `2` Phần XVI trong bộ đi bậc).
