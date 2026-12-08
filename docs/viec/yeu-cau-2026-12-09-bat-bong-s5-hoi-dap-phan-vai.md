# Yêu cầu: Bật chạy bóng `HS_HOI_DAP_PHAN_VAI=shadow` trên `.120` (`P1b` — `S5`) — gửi: quản trị server — từ: DA-HS (hs-code-api)

- **Mục đích:** Thu thập số đo ẩn danh trên lưu lượng thật (`/api/classify`) cho Đơn vị `S5` (phân vai câu hỏi `KHACH_MUA` / `NHA_CUNG_CAP` / `CHUYEN_VIEN_XNK` và tính `bacDaChungMinh` tách khỏi `results[0].hsLevel`) trước khi bật `on` để gỡ `144` dòng `ERP` treo và chặn báo sai `6` số (`OZV-1830`). Khi đặt `shadow`, phản hồi trả cho khách **giữ nguyên 100 phần trăm** so với `off`.
- **Điều kiện trước:**
  - `PR #2887` (`92342e52a` — `lib/tri-thuc/noi-s5-hoi-dap.js` nối vào `api/classify.js`) đã gộp lên `main`.
  - PR chứa phiếu này (`lib/tri-thuc/bao-cao-bong-s5-hoi-dap.js`, `/api/admin/bong-s5-hoi-dap`, ghi tệp `bong-s5-hoi-dap.jsonl`) đã gộp lên `main`.
  - Cờ `HS_HOI_DAP_PHAN_VAI` mặc định `off`; chế độ `shadow` ghi thuần số đếm/mã trạng thái vào `bong-s5-hoi-dap.jsonl` (`0` lượt `LLM`, `0` tên hàng khách, fail-open nếu không ghi được tệp).
- **Cần làm:**
  1. Kéo bản chạy mới nhất trên máy chủ `.120` từ `origin/main` (sau khi PR này gộp).
  2. Khai báo thêm vào biến môi trường dịch vụ `hs-code-api`:
     - `HS_HOI_DAP_PHAN_VAI=shadow`
  3. Theo dõi số đo đến mốc xét **`2026-12-22`** (`OZV-1830`, tối thiểu `30` lượt bóng, `0` lượt lỗi), rồi trình CEO + QT trước khi bật `HS_HOI_DAP_PHAN_VAI=on`.
- **Khi nào:** Ngay sau khi PR chứa phiếu này gộp vào `main` (`P1b`, ưu tiên cao nhất).
- **Kiểm tra xong (checklist):**
  - [ ] Gọi `GET /api/admin/bong-s5-hoi-dap` (mang Bearer token quản trị) trả về `200`, `Cache-Control: no-store`, `trangThaiCo: "shadow"`, `tongLuot` tăng khi có lượt `POST /api/classify`, và `chiPhiLlm.soLuot === 0`.
  - [ ] Chạy `node scripts/bao-cao-bong-s5-hoi-dap.mjs` trong container đọc được `bong-s5-hoi-dap.jsonl` và ghi nhận `soCaChanBaoSai6So`, `theoVaiTro`, `theoBacDaChungMinh`.
  - [ ] Phản hồi `POST /api/classify` trả về cho khách và `ERP` không đổi hành vi so với lúc `off`.
- **Đường lùi (rollback):** Đổi `HS_HOI_DAP_PHAN_VAI=off` (hoặc xóa biến môi trường này) rồi khởi động lại service; đường khách quay về `100` phần trăm như `origin/main`.
