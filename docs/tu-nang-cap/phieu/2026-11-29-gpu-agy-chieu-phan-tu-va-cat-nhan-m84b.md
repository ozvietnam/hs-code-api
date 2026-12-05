# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 21
- **Ngày:** 29/11/2026
- **Thợ:** `gpu-agy`
- **Thẻ / PR:** `M-84` / `#2535` (soát chéo `5060-agy` & nhắc của QT)
- **Mô hình đang chạy:** `gemini-4-neon-high`
- **Lỗi (1 câu):** Soạn `phanTu[].cau` ở bản nháp M-84b (`0f4c5193f`) bị đảo chiều câu hỏi trên 10 điều kiện có `phu=true` hoặc chữ phủ định/loại trừ trong câu luật, và ở `#2520` bộ cắt nhãn `catMenhDeDau` cắt giữa mệnh đề không theo dấu câu (vd *"Xe trừ phương tiện (Chương 87)"*).
- **Luật vi phạm:** `ADR-0012` (chiều đúng của `phanTu` theo `phu`/chữ luật và luật cắt nhãn ở dấu `,`, `;`, `:`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Bổ sung hai kiểm máy bắt buộc trong `scripts/ho-so-ma/lop-di-bang.mjs` (`kiemChieuCauHoiNguyenTu` kiểm chiều `phanTu` cho điều kiện `phu=true` hoặc có chữ phủ định/loại trừ, cấm lối hỏi mơ hồ `"có loại trừ ... không?"`; `kiemCatNhanHopLe` + sửa `catMenhDeDau` chỉ cắt ở dấu `,`, `;`, `:` của chữ luật, không có dấu giữ nguyên tới 160 ký tự) cùng ca thử chiều thuận và chiều nghịch cho cả hai cổng trong `scripts/test-lop-di-bang.mjs`.
- **Lần thứ mấy:** 1
