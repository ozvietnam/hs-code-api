# Yêu cầu: Cắm phích chạy song song Bước `0` `oz-b0-tra` trên `.120` & giao vai `tk3` tra `model` thương mại — gửi: quản trị server — từ: DA-HS (hs-code-api)

Mục đích: Bật đầu nối song song từ `t0` giữa `SearXNG` nhà (`0 token`) và Worker `oz-b0-tra` trên Cloudflare (bản `0.7.1`) ngay trong lượt chạy bóng `HS_BUOC_0_TRA_WEB=shadow` đang chạy trên `.120`, đồng thời mở khóa nhánh `tk3` (`Browser Run` + `AI Search`) để phủ các mã `model` thương mại không có trên Wikipedia (như `KT900`).

Điều kiện trước:
1. PR `CF-5` chứa [phich-cam-oz-b0-tra.js](../../lib/cloudflare/phich-cam-oz-b0-tra.js) và cập nhật [tra-web-buoc-0.js](../../lib/tri-thuc/tra-web-buoc-0.js) đã được gộp lên `origin/main` và triển khai lên `.120`.
2. Trên `.131` đã có sẵn khoá dịch vụ của Worker ở `~/.config/oz/oz-b0-tra.env` (`OZ_B0_TRA_URL`, `OZ_B0_TRA_KEY`) và sổ tài khoản [cloudflare-tai-khoan.md](https://github.com/ozvietnam/oz-infra-codex) có sẵn `tk3` (`ozvietnam2026.cskh`).

Cần làm:
1. Trên `.120`, thêm `2` biến môi trường vào dịch vụ `hs-code-api` qua chuẩn cấu hình Coolify / `oz-coolify-env-ops` (tuyệt đối không sửa thẳng cơ sở dữ liệu Coolify và không đưa giá trị khoá vào kho git):
   - `OZ_B0_TRA_URL=https://oz-b0-tra.ceo-9f1.workers.dev`
   - `OZ_B0_TRA_KEY=<lấy từ .131:~/.config/oz/oz-b0-tra.env>`
2. Giữ `HS_BUOC_0_TRA_WEB=shadow` trên `.120` để thu thập số đo chạy song song `SearXNG` + `oz_b0_tra` qua `GET /api/admin/bong-buoc-0-tra-web`.
3. Chạy kiểm tra đối chứng trực tiếp trên `.131` hoặc `.120`:
   - `node scripts/do-song-song-oz-b0-tra.mjs --kiem-song --that`
4. Giao vai tra cứu thông số `model` thương mại cho tài khoản Cloudflare số `3` (`tk3`, đang có quyền `Browser Run` và `AI Search` trong sổ tài khoản) bổ sung đầu mối `model` lạ (`Vang số KT900`, linh kiện công nghiệp nhỏ) không có trang Wikipedia.

Khi nào: Ngay sau khi PR `CF-5` lên `origin/main`.

Kiểm tra xong (checklist):
- [ ] Container `hs-code-api` trên `.120` có đủ `OZ_B0_TRA_URL` và `OZ_B0_TRA_KEY`, tái triển khai sạch không lỗi khởi động
- [ ] `GET /api/admin/bong-buoc-0-tra-web` ghi nhận kênh `oz_b0_tra` tăng trên nhật ký `bong-buoc-0-tra-web.jsonl` và `ozB0TraTrungVi <= 800 ms`
- [ ] Chạy `node scripts/do-song-song-oz-b0-tra.mjs --kiem-song --that` trả `ok: true` và chặn đủ `100` trên `100` ca bẫy Wiki khớp thấp
- [ ] Mở endpoint `tk3` tra thông số `model` thương mại cho Bước `0` (gửi hợp đồng về `#1830`)

Đường lùi (rollback): Đặt `OZ_B0_TRA_OFF=1` (hoặc xóa `OZ_B0_TRA_KEY`) trong biến môi trường của `.120`; hệ thống lập tức ngắt phích cắm Cloudflare ở mức `0 ms` mà không cần sửa mã hay tắt `SearXNG` nhà.
