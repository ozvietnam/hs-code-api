# Đầu vào chạy thử "đọc phán quyết" (200 văn bản)

- **Mục đích:** chạy thử việc GPU `scripts/phan-quyet/doc-phan-quyet.mjs` (AI đọc từng phán quyết, tách bản ghi nhiều chiều), CEO duyệt 18/12/2026. Chấm bằng `scripts/phan-quyet/cham-doc-phan-quyet.mjs`.
- **Chọn mẫu:** nhóm 6 số ưu tiên "Loại khác" và hay nhập. 150 phán quyết CROSS (Hải quan Mỹ, 2021–2026, mỗi nhóm 4 số một văn bản; 75 có lập luận GRI, 75 loại ngắn) + 50 phán quyết EBTI (EU, HS 2017/2022, có lý do, nhóm 4 số không trùng CROSS).
- **Nguồn và giấy phép:** CROSS — rulings.cbp.gov, tài liệu chính phủ liên bang Mỹ (miền công cộng). EBTI — Uỷ ban châu Âu, © European Union, CC BY 4.0 (xem `data/phan-quyet/ebti-en/NGUON.md` trên nhánh #3177).
- **Đã thay đổi:** CROSS bỏ đầu thư (tên, địa chỉ người xin), lời chào có tên, phần khuôn mẫu cuối thư, thư điện tử cán bộ (chuẩn hoá khoảng trắng trước khi cắt). EBTI đã bỏ tên, địa chỉ cơ quan cấp; chỉ lấy bản mà cả mô tả lẫn lý do đọc ra là tiếng Anh (nhãn ngôn ngữ của nguồn đôi khi sai).
- **Dựng lại:** `node scripts/phan-quyet/lap-vao-doc.mjs --cross=<thư mục JSON CROSS> --ebti=<data/phan-quyet/ebti-en> --so-ebti=50 --hs6=<tệp mã> --ra=<vao.jsonl>`.
- **Trường mỗi dòng:** `id` (`CROSS:<số>` / `EBTI:<số>`), `nguon`, `so`, `ngay`, `maGoc` (mã Mỹ / CN), `hs6`, `hsBan` (EBTI), `van` (văn bản đã làm sạch).
