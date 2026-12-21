# Phán quyết phân loại CROSS của Hải quan Mỹ (bản tiếng Anh đã lọc)

- **Nguồn:** rulings.cbp.gov (Customs Rulings Online Search System, U.S. Customs and Border Protection). Lấy từng phán quyết qua đường tra công khai `GET /api/ruling/<số>` bằng `scripts/phan-quyet/cross-do.mjs` (không dùng tìm kiếm có captcha, không vượt).
- **Giấy phép:** tài liệu của chính phủ liên bang Mỹ — miền công cộng (17 U.S.C. §105; data.gov ghi usa.gov/government-works). CEO cho công khai bản đã lọc (17/12/2026).
- **Phạm vi bản này:** toàn bộ dãy `N` và `H` máy dò đọc được tới 20/12/2026 (85.379 phán quyết: 69.620 `N`, 15.759 `H`; máy dò đã chạy xong, 0 lỗi). `tong-ket.json` ghi số đã đọc, đã giữ, đã bỏ theo lý do (phần lớn phán quyết `H` không có mã phân loại hàng), số chỗ đã che, theo chương.
- **Đã thay đổi so với nguồn** (`scripts/phan-quyet/cross-loc.mjs`, dùng lại `lamSachCross` của `lap-vao-doc.mjs`):
  - bỏ đầu thư (cơ quan, số hồ sơ, **tên và địa chỉ người xin**), lời chào có tên, khuôn mẫu cuối thư (thuế bổ sung, điều khoản, tên và thư điện tử cán bộ);
  - che: danh xưng + tên người (`[tên]`), tên cán bộ sau "NIS" / "Import Specialist", bên xin sau "on behalf of" (`[bên xin]`), số điện thoại (`[điện thoại]`), thư điện tử;
  - bỏ mã Chương 99 (thuế bổ sung 9903, không phải phân loại hàng); bỏ phán quyết không có mã phân loại hoặc mã ngoài 97 chương; bỏ trùng số.
  - Còn giữ: tên sản phẩm, nhãn hiệu, mã kiểu dáng do người xin tự mô tả hàng; địa chỉ và điện thoại cơ quan nhà nước được nêu trong thân văn (đã che số điện thoại).
- **Giá trị pháp lý:** án lệ của Hoa Kỳ theo HTSUS — **chỉ tham khảo**, không ràng buộc Hải quan Việt Nam. Mã 6 số theo phiên bản HS Mỹ áp dụng ở ngày phán quyết. Phán quyết `biThuHoi: true` (bị thu hồi, sửa đổi, hoặc thu hồi theo vận hành) **không** dùng làm tiền lệ hiện hành.
- **Dựng lại:** `node scripts/phan-quyet/cross-loc.mjs --tho=<thư mục *.jsonl của cross-do> --ra=data/phan-quyet/cross-en`.
- **Tệp:** `<chương 2 số>.jsonl.gz`, sắp theo số phán quyết. Trường mỗi dòng: `so`, `ngay` (YYYY-MM-DD), `loai` (`ny` / `hq`…), `tieuDe`, `cacMa` (mã HTSUS phân loại, bỏ Chương 99), `hs6`, `biThuHoi`, `thuHoiBoi` (số phán quyết thu hồi / sửa đổi), `van` (toàn văn đã làm sạch).
