# Khảo sát `#3127` Mục T4 — Nguồn hóa chất EU ECICS & PubChem CAS cho Bước 0

- **Trạm thực hiện:** `hitachi-agy` (nhánh `hitachi-agy/3127-t4-hoa-chat`, PR `#3205`).
- **Nơi lưu dữ liệu thật:** Đã gộp trọn `40` chất phổ biến (`20` chất vô cơ Chương `28` + `20` chất hữu cơ Chương `29`) trực tiếp vào từ điển Bước 0 đang chạy thật tại `data/buoc-0/tu-dien/hoa-chat-28-38.jsonl` (`46 -> 65` mục: cập nhật tên thương mại Việt/Anh/Trung + số CAS cho `21` mục sẵn có và thêm `19` mục mới `b0-2838-047..065`).
- **Bỏ kho riêng:** Không tạo thư mục `data/buoc-0/tham-chieu-cas/`, không thêm dòng `data/lop-kho.json`, không thêm bộ test riêng.

## 1. Tóm tắt 2 nguồn công khai đã đối chiếu

| Tiêu chí | **EU ECICS (DG TAXUD — DDS2)** | **PubChem PUG REST (NCBI / NIH)** |
|---|---|---|
| Truy cập & giấy phép | Tra cứu trực tuyến theo tên/CAS/CN; tái sử dụng ghi nguồn (`Decision 2011/833/EU`), không có API tải hàng loạt tự do | API REST không cần khóa (`public domain`); giữ nhịp tối đa `4` yêu cầu mỗi giây (khuyến nghị `<= 5`) |
| Điểm mạnh chính | Gắn sẵn `CAS`, tên đa ngữ EU và `CN 8 số` (`6` số đầu trùng hệ HS WCO) | Chuẩn hóa tên thương mại/công nghiệp sang tên tiếng Anh chuẩn, `IUPACName`, công thức và danh sách đồng nghĩa |

## 2. Kết quả kiểm chứng & nguyên tắc (`ADR-0005`)

- Đo kiểm chứng ngày `21/12/2026` trên `40/40` chất: số CAS hợp lệ `Mod-10` đạt `40/40`, tra khớp `PubChem CID` (`HTTP 200`) đạt `40/40`, và `HS 6 số` tham chiếu có trong `data/tax.json` đạt `40/40`.
- **Chỉ mô tả bản chất, không trỏ thẳng mã HS:** Mục từ điển Bước 0 chỉ chuẩn hóa tên thương mại (như `"xút vảy"`, `"soda ash"`, `"IPA"`, `"MEK"`, `"TCE"`...) sang `tenBanChatVi` (kèm số `CAS`) và cụm truy vấn tiếng Việt Cửa A (`cauTruyVanCuaA`), không ánh xạ thẳng sang mã `6` hoặc `8` số Việt Nam.
- **Vận hành an toàn:** Nếu làm giàu thêm tên đồng nghĩa ngoại tuyến từ `PubChem`, giữ tốc độ dưới `4` yêu cầu mỗi giây và lưu đệm theo số `CAS`; tuyệt đối không gọi API ngoài trên đường khách `api/`.
