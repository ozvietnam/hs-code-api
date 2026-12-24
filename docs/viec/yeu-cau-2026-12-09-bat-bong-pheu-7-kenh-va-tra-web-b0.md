# Yêu cầu: Bật chạy bóng `HS_BONG_PHEU_7_KENH=shadow` và `HS_BUOC_0_TRA_WEB=shadow` trên `.120` — gửi: quản trị server — từ: DA-HS (hs-code-api)

> **Cập nhật 24/12/2026 (#3228):** phần `HS_BUOC_0_TRA_WEB` của phiếu này không còn đúng. Đường tra web cũ đã bị xoá; ở bản mới, `shadow` có gọi AI. Trước khi triển khai phải đặt `HS_BUOC_0_TRA_WEB=off`: xem [yeu-cau-2026-12-24-do-dieu-tra-buoc-0.md](yeu-cau-2026-12-24-do-dieu-tra-buoc-0.md).

- **Mục đích:** Thu thập số đo thật trên lưu lượng khách hàng và `ERP` để khép vòng tự đúc kết (`ngu-dem.js` + từ điển chuẩn cuối chuỗi), thay vì đúc tay tĩnh. Khi đặt `shadow`, hệ thống chạy ngầm và ghi log số đo ẩn danh, **giữ nguyên phản hồi cho khách như hiện tại**.
- **Điều kiện trước:**
  - `PR #2843` (`77e0aaef6`, `HS_BONG_PHEU_7_KENH` trong `lib/tri-thuc/bong-pheu-h4.js`), `PR #2853` (`84e2f083d`, `HS_BUOC_0_TRA_WEB` trong `lib/tri-thuc/tra-web-buoc-0.js`), `PR #2893` (`4a76fcbe9`, cửa quản trị `GET /api/admin/bong-buoc-0-tra-web` + thống kê `failOpen`) và `PR #2895` (`71f4ca042`, bộ xét mốc 3 luồng `scripts/xet-moc-bong-p1a.mjs`) đã gộp lên `main` (`>= 4a76fcbe9`).
  - Các công tắc mặc định `off` khi không đặt hoặc đặt giá trị khác; nếu mạng tra web lỗi hoặc quá trần `HS_BUOC_0_TRA_WEB_MS` (`2500` ms) tự fail-open.
- **Cần làm:**
  1. Kéo bản chạy mới nhất trên máy chủ `.120` từ `origin/main` (`>= 4a76fcbe9`).
  2. Khai báo thêm vào môi trường dịch vụ `hs-code-api` (cùng chỗ đang đặt `HS_BONG_TRI_THUC_E_A=shadow`):
     - `HS_BONG_PHEU_7_KENH=shadow`
     - `HS_BUOC_0_TRA_WEB=shadow`
  3. Kiểm tra dịch vụ nội bộ SearXNG (và khóa `MiniMax` nếu đã cấu hình sẵn) thông mạng từ container `hs-code-api`, không chạm đường khách `api/` hay sửa `NODE_ENV`.
  4. Theo dõi cùng mốc xét ngày `2026-12-14` với `H3`.
- **Khi nào:** Ngay sau khi PR chứa phiếu này gộp vào `main` (`P1a`, ưu tiên cao nhất ngày `09/12/2026`).
- **Kiểm tra xong (checklist):**
  - [x] Gọi `GET /api/admin/bong-pheu-7-kenh` trả về bộ đếm `hs_bong_pheu_7_kenh` đang tăng khi có lượt `POST /api/classify`, và `chiPhiLlm` bằng `0` theo Luật `L5/L6`.
  - [x] Gọi `GET /api/admin/bong-buoc-0-tra-web` (hoặc `node scripts/bao-cao-bong-buoc-0-tra-web.mjs`) và chạy `node scripts/xet-moc-bong-p1a.mjs` ghi nhận được số ca tra `SearXNG` / `MiniMax`, tỷ lệ `failOpen` an toàn và trạng thái `checklist120` của đủ 3 luồng.
  - [x] Tốc độ và nội dung trả về cho khách trên `/api/classify` và `/api/suggest` không đổi so với trước khi bật `shadow`.
- **Kết quả nghiệm thu trên `.120` (`09/12/2026`, `QT` xác nhận trên `#1830` tại bản chạy `cfdd73e59`):**
  - `hs.env` trên `.120` đã có đủ cả 3 cờ `HS_BONG_TRI_THUC_E_A=shadow`, `HS_BONG_PHEU_7_KENH=shadow`, `HS_BUOC_0_TRA_WEB=shadow`.
  - `GET /api/admin/xet-moc-bong-p1a` (`PR #2904`) trả `checklist120` đủ `3/3` mục `true`, `ketLuanChung: DANG_THU_THAP`:
    - `H3` (`HS_BONG_TRI_THUC_E_A`): `43` lượt chạy, `0` lỗi (còn thiếu `24` lượt tới mốc xét `2026-12-14`).
    - `H4` (`HS_BONG_PHEU_7_KENH`): `19` lượt chạy, `0` lỗi (còn thiếu `48` lượt), `chiPhiLlm.soLuot = 0`, `17/19` khớp nhóm phễu với mã cũ.
    - `Bước 0 tra web` (`HS_BUOC_0_TRA_WEB`): `9` dòng, `0` ca `failOpen` (còn thiếu `11` dòng).
  - **Ghi nhận tối ưu kế tiếp (`P1a`):** bóng phễu `H4` có `ms.trungVi = 2739` ms nhưng `p95 = lonNhat = 33432` ms (và `1` lượt `qua-gio` trong `boQuaTheoLyDo` do nạp lạnh `155` tệp / `116` MB). Do chạy nền nên không ảnh hưởng tốc độ trả khách, nhưng đã đưa vào hạng mục tối ưu làm ấm `P1a` tiếp theo.
- **Đường lùi (rollback):** Xóa hoặc đổi `HS_BONG_PHEU_7_KENH=off`, `HS_BUOC_0_TRA_WEB=off` trong biến môi trường container `hs-code-api` trên `.120` rồi khởi động lại service; toàn bộ đường khách quay về `100` phần trăm mặc định ban đầu.
