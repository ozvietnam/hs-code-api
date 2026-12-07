# ADR-0015 — Bàn giao quyền Quản trị dự án & Khóa duyệt gộp `mac-agy-duyet`

- **Trạng thái:** Chấp thuận — **CEO Anh Thắng** quyết định ngày `07/12/2026` (`08:02+07`)
- **Liên quan:** [ADR-0001](0001-luat-duong-khach-va-bang-dau-noi.md), [ADR-0014](0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md), [`activeContext.md`](../activeContext.md)

## Bối cảnh

Từ ngày `06/12/2026`, `QT` bàn giao điều hành kỹ thuật dự án `ozvietnam/hs-code-api` về cho đội phát triển chính nhưng khóa ký duyệt `qt-duyet` (`ed25519` trên các nhánh chạm `api/`, `lib/`, `server.js`, `data/luat/`, `data/prompts/`, `.github/`, `Dockerfile`, `package*.json`) vẫn chỉ nằm trên máy của `QT`. Sáng `07/12/2026`, `CEO` Anh Thắng chỉ định **Tư lệnh `mac-agy`** làm **Quản trị dự án và Người được quyền Duyệt gộp**.

## Quyết định

1. **Bổ sung khóa công khai `ed25519` thứ hai cho Quản trị `mac-agy`:**
   - Thêm tệp công khai [`.github/qt-duyet/mac-agy-duyet.pub.pem`](../../.github/qt-duyet/mac-agy-duyet.pub.pem) vào kho; khóa bí mật tương ứng giữ riêng ngoài kho tại `~/.config/oz/mac-agy-duyet.key.pem` (quyền `0600`).
   - Cập nhật [`.github/qt-duyet/qt-duyet.mjs`](../../.github/qt-duyet/qt-duyet.mjs) chấp nhận cả hai chữ ký hợp lệ theo đúng `head_sha`: `QT-DUYET <sha40> <base64>` (khóa cũ của `QT`) và `MAC-AGY-DUYET <sha40> <base64>` (khóa mới của Quản trị `mac-agy`). Không thay đổi cơ chế bảo vệ nhánh `main` và không giảm bất kỳ cổng kiểm nào trong `VUNG_KHOA`.
2. **Quy chế duyệt gộp bắt buộc (chống gộp vội / gộp mù):**
   - Mọi `PR` chạm vùng khóa vẫn phải qua đủ: kiểm toán chéo độc lập (`Người viết khác Người chấm`), XANH cả `4` cổng bảo vệ (`test`, `bench`, `qt-duyet`, `pham-vi`), và gộp thử tổ hợp bằng **ref có tên** (`refs/pr<N>-head`, cấm `FETCH_HEAD`) khi mở/gộp nhiều `PR` cùng lúc.
   - Phải đăng bình luận **Biên bản Duyệt và Gộp** (ghi rõ `head_sha`, `diff --stat`, kết quả `dem-ca-test.mjs` bằng số ca thật, `0` ký tự phần trăm) trước khi gọi `gh pr merge`; có phản biện sai hoặc xung đột thì gắn nhãn `tra-tho` qua `REST API`.
3. **Phân loại rà soát `PR` tồn sau đợt gộp `14` `PR` sáng `07/12/2026`:**
   - **Cụm đang hoàn thiện đồng bộ với `main` mới (`0de0d7aa4`):** `#2764` (`S3`, đã qua kiểm soát `0` xung đột, chờ chữ ký mở khóa), `#2759` (`S5`), `#2760` (`S6`), `#2752` (`tra-tho` bỏ phần trùng `#2765`).
   - **Cụm `19` `PR` cũ từ trước `06/12` (`#2740, #2734, #2731, #2730, #2727, #2719, #2710, #2707, #2706, #2705, #2704, #2697, #2693, #2479, #2427, #1980, #1953, #1887, #1867`):** Quản trị rà từng `PR` theo mốc `H3–H6` và `ADR-0013` / `ADR-0014` để quyết định tái đồng bộ hay đóng có căn cứ (cấm đóng hàng loạt không kiểm tra).

## Hệ quả

- Để kích hoạt khóa `.github/qt-duyet/mac-agy-duyet.pub.pem` lên `main`, `PR` chứa quyết định này cần đúng **1 chữ ký `QT-DUYET` bàn giao cuối cùng** vì `.github/` nằm trong `VUNG_KHOA`.
- Sau khi `PR` này lên `main`, `Tư lệnh - Mac-agy` tự chủ ký duyệt và gộp các `PR` đạt chuẩn như `#2764` (`S3`), `#2759` (`S5`), `#2760` (`S6`) và các mũi `S1, S2, S4, S5, S6`, `H3–H6` mà không tắc dây chuyền.
