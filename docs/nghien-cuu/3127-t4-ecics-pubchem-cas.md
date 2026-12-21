# Khảo sát `#3127` Mục T4 — Nguồn hóa chất EU ECICS & PubChem CAS cho Bước 0 và bộ thử Chương 28–29

- **Trạm thực hiện:** `hitachi-agy` (nhánh `hitachi-agy/3127-t4-hoa-chat` trên `origin/main` `270da73cb`).
- **Tập mẫu đi kèm:** `data/buoc-0/tham-chieu-cas/ecics-pubchem-mau-28-29.jsonl` (`40` chất phổ biến: `20` chất vô cơ Chương `28` + `20` chất hữu cơ Chương `29`).
- **Nguyên tắc bắt buộc (`ADR-0005`):** Toàn bộ dữ liệu hóa chất CAS và tên đồng nghĩa chỉ đóng vai trò **giải thích bối cảnh và chuẩn hóa tên cho Bước 0** cùng **bộ thử / tiền lệ 6 số Chương 28, 29**. Tuyệt đối **KHÔNG** dựng bảng ánh xạ tên hàng hoặc số CAS sang mã HS 8 số Việt Nam.

## 1. Đánh giá nguồn dữ liệu công khai

| Tiêu chí | **EU ECICS (DG TAXUD — DDS2)** | **PubChem PUG REST (NCBI / NIH)** |
|---|---|---|
| Cơ quan chủ quản | Tổng cục Thuế và Liên minh Hải quan Ủy ban châu Âu (DG TAXUD) | Trung tâm Thông tin Công nghệ Sinh học Quốc gia Hoa Kỳ (NCBI / NIH) |
| Trạng thái truy cập | Tra cứu công khai trực tuyến qua cổng DDS2 theo tên chất, số `CAS`, số `CUS` hoặc mã `CN`; không cung cấp API REST công cộng mở tự do để tải trọn kho hàng loạt | API REST không cần khóa (`https://pubchem.ncbi.nlm.nih.gov/rest/pug/...`) tra trực tiếp theo `CAS` hoặc tên đồng nghĩa, kèm kho FTP tải hàng loạt cho nhu cầu lớn |
| Giấy phép & tái sử dụng | Chính sách tái sử dụng tài liệu Ủy ban châu Âu (`Decision 2011/833/EU` — cho phép dùng thương mại và phi thương mại khi ghi nhận nguồn, không thay thế văn bản pháp lý chính thức của Công báo EU) | Công trình Chính phủ Hoa Kỳ (`public domain`), sử dụng tự do không phí bản quyền; các chú thích từ bên thứ ba giữ quyền ghi nguồn riêng |
| Giới hạn tải / lưu lượng | Tránh thu thập tự động dồn dập qua giao diện web; ưu tiên tra điểm phục vụ đối chiếu và kiểm chứng | Giới hạn khuyến nghị tối đa **`5` yêu cầu mỗi giây**; vượt ngưỡng sẽ bị điều tiết động (`HTTP 503`) hoặc khóa IP tạm thời. Nên dùng truy vấn gộp hoặc nghỉ tối thiểu `250 ms` mỗi lượt |
| Điểm mạnh cốt lõi | Gắn sẵn số `CUS`, số `CAS`, tên đa ngôn ngữ EU và mã phân loại **`CN 8 số`** (với **`6 chữ số đầu trùng hệ thống HS quốc tế WCO`**) | Đạt tỷ lệ trúng rất cao khi chuẩn hóa tên thương mại / tên công nghiệp về **tên chuẩn tiếng Anh**, **`IUPACName`**, **`CID`**, **`MolecularFormula`** và danh sách đồng nghĩa |

## 2. Kết quả đo kiểm chứng thực tế (`21/12/2026`)

- Đã chạy đối chiếu toàn bộ `40/40` hóa chất Chương `28–29` bằng kịch bản đo trực tiếp API `PubChem PUG REST` (`nhịp <= 4 yêu cầu mỗi giây`) kết hợp hàm kiểm chữ số kiểm `Mod-10` số CAS (`kiemCasMod10` trong `lib/hoa-chat-nd24.js`) và cây biểu thuế nội bộ (`data/tax.json`):
  - **Số CAS hợp lệ `Mod-10`:** `40/40`.
  - **Tra khớp `PubChem CID` thành công (`HTTP 200`):** `40/40` (`20/20` Chương `28` + `20/20` Chương `29`).
  - **Mã `HS 6 số` tham chiếu (`hs6ThamChieu`) tồn tại trong `data/tax.json`:** `40/40`.
  - **Ký tự phần trăm ASCII (`0x25`) và ánh xạ mã 8 số VN:** `0`.

## 3. Thiết kế đường nối cho Bước 0 và bộ thử Chương 28–29 (`ADR-0005`)

1. **Từ điển Bước 0 (Chuẩn hóa tên thương mại -> tên hóa học + số CAS):**
   - Tận dụng `PubChem` khi làm giàu ngoại tuyến các lô hàng Chương `28–29` có tên thương mại hoặc tên viết tắt (`"Xút vảy"`, `"Soda ash"`, `"Dung môi IPA"`, `"MEG"`, `"MEK"`, `"CYC"`, `"DOP"`, `"TCE"`) để chuẩn hóa thành `tenChuanEn`, `tenIupac`, `congThuc` và `soCas`, giúp mô hình Bước 0 nắm đúng bản chất chất trước khi đọc chú giải Chương `28` / `29`.
   - Phần từ điển mở rộng chỉ đứng ở lớp tham chiếu `data/buoc-0/tham-chieu-cas/`, tách rời hoàn toàn bảng từ khóa sang mã đích để không phá kỷ luật `ADR-0005` và cổng `kiem-tu-dien-buoc-0.mjs`.
2. **Tiền lệ & bộ thử 6 số Chương 28, 29:**
   - Từ mã `CN 8 số` của EU `ECICS`, chỉ rút đúng **6 chữ số đầu (`HS 6 số` quốc tế)** làm mốc tham chiếu chặng giữa (`nhóm 4 số -> phân nhóm 6 số`) khi xây dựng bộ thử nghiệm cho Chương `28` và `29`.
   - Tới chặng `6 số -> 8 số Việt Nam`, động cơ vẫn phải đi theo biểu thuế Việt Nam hiện hành, chú giải riêng và thông tư phân loại quốc gia (`0` suy đoán tắt từ `ECICS CN 8` sang `AHTN 8 số`).
3. **Cập nhật an toàn:**
   - Khi thu thập bổ sung từ `PubChem`, giữ tốc độ truy vấn dưới `4 yêu cầu mỗi giây`, lưu bộ đệm cục bộ theo `soCas` và chỉ chạy ở bước chuẩn bị dữ liệu ngoại tuyến (tuyệt đối không gọi API ngoài trên đường khách `api/`).
