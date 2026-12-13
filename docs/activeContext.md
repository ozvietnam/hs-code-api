# Bàn Giao Ca Sống — `hs-code-api` (`13/12/2026`)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`, `0` ký tự phần trăm). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`53f789632`, `13/12/2026`)

- **Mục tiêu duy nhất (`#2962`, CEO chốt `11/12`):** Hoàn thiện `4` mảng nền tảng (**Móng v2, Bước `0`, `API`, `5` Đạo Cloudflare** `ADR-0016`) phục vụ `MCP` và chatbot; cỗ máy cũ (`lib/engine-loop.js`) chỉ bảo trì pháp lý/sự cố. Đã đóng `81` thẻ/PR cũ ngày `11/12`.
- **`5` Đạo Cloudflare & Gia cố nền (`#2959..#2974` đã gộp):**
  - `#2963` (`ef412e689` + `#2970` `ee0c1b34f`): sửa xếp hạng `searchByTen` trong `lib/plhq-registry.js` và đồng bộ `plhq-sync` (`3.533` văn bản).
  - `#2964` (`d99f6cb59`): Bước `0` trần `2` không dừng trước bậc `4` (hết `79/250` ca bị giữ oan).
  - `#2965` (`7bab608da`): rút gọn `AGENTS.md` dưới `6 KB`, khử trùng với `CLAUDE.md`.
  - `#2966`, `#2967`, `#2959`: sửa ca `#2956`, `#2957`, `#2958` (`41/2026/TT-BXD`, bông mút `96162000`, cặp `7307`, bảng tư vấn không bật `review.needed`).
  - `#2968` (`5064ee816`): Đạo `5` đủ trường `GET /api/tax` (`11.871` mã), lật vách đá `31/12/2026` động, nối sổ bóng `5` Đạo sang `ngu-dem`.
  - `#2971` (`632945fd3`) & `#2969` (`618d7feba`): tách `lib/tri-thuc/bo-di-bac.js` thành `8` mô-đun `<= 600` dòng; gia hạn xét `HS_BONG_TRI_THUC_E_A` sang `2026-12-22`.
  - `#2972` (`cd8c3e8f3`), `#2973` (`53f789632`), `#2974` (`998a6383a`): soát hạn `31/12/2026` (`vatReduction`, `mfnTemporaryFuel`); sửa `notes` (`#2956`) và `describe` (`#2956/#2957`).
- **Tốc độ `P1a` (`#1830`, `5060-agy`):** Đã gộp trọn `18` PR (`#2929..#2955`, `0` đổi `SHA-256`).

## 2. Hàng đợi `PR` đang mở (`5/5` ngày `13/12/2026`)

| Hạng mục | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`#2975`** | `claude` | Phản chứng vật liệu bậc `4`, bằng chứng tên, bảng bộ phận (`#2962`, tắt mặc định) | Đang mở |
| **`#2976`, `#2978`, `#2979`** | `gpu-nha-agy` | Đóng `#2741` (vai trò câu bậc `4`), `#2748` (Chú giải Ch.`98` + trần `/api/notes`), `#2739` (`96/96` chương `chot`) | Đã kiểm toán `ĐẠT` (`#2977` trùng `#2748` trên khác nhánh) |

## 3. Việc ưu tiên kế tiếp (`#2962` & Mốc `31/12/2026`)

- **Cloudflare `5` Đạo (`.131` / `QT` / `mac-agy`):** Nạp đủ `D1` `5` Đạo lên `10` tài khoản `oz-cf`, triển khai `cloudflare/5-dao/{cua,dao}-worker.mjs`, bật chạy bóng & đối chiếu `200` ca với máy nhà (`M2`), đo thời gian từ Việt Nam.
- **Bảo trì pháp lý & khách (`M1`, `#2956..#2958`, `#243`, `#1475`):** Giữ cổng vách đá `31/12/2026`, soát lại `tariff` & `ktcnLists` đang `DUE`, hoàn tất các mục còn lại của `#2956/#2957` và `#2586` (Chú giải `2` Phần XVI trong bộ đi bậc).
