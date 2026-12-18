# Phán quyết phân loại EBTI (Liên minh châu Âu), bản tiếng Anh đã lọc

- **Nguồn:** European Binding Tariff Information (EBTI), Uỷ ban châu Âu — gói đầy đủ `DDS2-EBTI_Full.zip` tải từ trang EBTI (taxation-customs.ec.europa.eu, mục "Download full extraction") ngày 17/12/2026, 23 tệp `EBTI_2004.csv` … `EBTI_2026.csv`, 1.060.744 phán quyết.
- **Bản quyền:** © European Union. Tái sử dụng theo chính sách của Uỷ ban châu Âu (Quyết định 2011/833/EU), giấy phép CC BY 4.0: được sao chép, phân phối, sửa đổi, kể cả thương mại, với điều kiện ghi nguồn và ghi rõ đã thay đổi. Không phải văn bản pháp lý chính thức của EU; bản có giá trị là bản trên hệ thống EBTI.
- **Đã thay đổi so với nguồn:** chỉ giữ phán quyết gắn nhãn tiếng Anh mà văn bản trông như tiếng Anh (111.336 phán quyết); bỏ cột tên và địa chỉ cơ quan cấp, nơi cấp; đổi ngày sang dạng năm-tháng-ngày; tách từ khoá; thêm `hs6` (6 số đầu mã CN/TARIC) và `hsBan` (phiên bản HS suy từ ngày bắt đầu hiệu lực); gom theo chương.
- **Dựng lại:** `node scripts/phan-quyet/ebti-loc.mjs --vao=<thư mục EBTI_*.csv> --ra=data/phan-quyet/ebti-en`.

## Trường mỗi dòng (`<chương>.jsonl.gz`)

| Trường | Ý nghĩa |
|---|---|
| `so` | Số phán quyết BTI |
| `nuoc` | Nước cấp (GB, IE, …) |
| `tu`, `den` | Ngày bắt đầu và kết thúc hiệu lực |
| `conHieuLuc` | Còn hiệu lực tại ngày tải (997 phán quyết) |
| `cn` | Mã CN/TARIC (tới 10 số) |
| `hs6` | 6 số đầu: mã HS quốc tế |
| `hsBan` | Phiên bản HS áp theo ngày hiệu lực (HS2002 … HS2022). Mã của phiên bản cũ phải đối chiếu sang HS 2022 trước khi dùng |
| `moTa` | Mô tả hàng của người xin phán quyết |
| `lyDo` | Lý do phân loại (quy tắc GIR, chú giải, HSEN …) |
| `tuKhoa` | Từ khoá của cơ quan cấp |
| `lyDoHet` | Mã lý do hết hiệu lực (nếu có) |

## Giới hạn

- Phần lớn bản tiếng Anh là phán quyết của Anh trước năm 2021, đã hết hiệu lực; chỉ 1.962 phán quyết theo HS 2022.
- Phán quyết EU áp cho biểu EU, không ràng buộc Hải quan Việt Nam. Chỉ dùng làm ví dụ tham khảo (hàng thật kèm mã 6 số và lý do), không làm căn cứ pháp lý.
