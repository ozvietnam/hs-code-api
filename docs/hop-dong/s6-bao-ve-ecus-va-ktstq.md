# Khế ước S6 — Gói Bảo Vệ Tờ Khai `KTSTQ` & Khóa Đồng Nhất Mã HS ↔ Mô Tả `ECUS`

Tài liệu này là **khế ước một nguồn** cho mô-đun tất định `0` `LLM` (mô hình ngôn ngữ lớn): **`lib/tri-thuc/goi-bao-ve-to-khai.js`** (hàm xuất chính `dungGoiBaoVeToKhai`), dùng chung cho Cổng OZ (`gateway` — cổng giao tiếp dịch vụ), hệ thống `ERP` (phần mềm quản trị doanh nghiệp `erp-xnk`) và người khai hải quan khi chuyển từ bước **chọn mã HS 8 số** sang bước **lên tờ khai `ECUS` (phần mềm khai báo hải quan doanh nghiệp) / `VNACCS` (hệ thống thông quan tự động của Hải quan)** và **lưu hồ sơ chống truy thu `KTSTQ` (kiểm tra sau thông quan) 5 năm**.

- Tệp mẫu kiểm chứng: [`mau/s6-bao-ve-ecus-ktstq.json`](mau/s6-bao-ve-ecus-ktstq.json) (tổng cộng 7 ca mẫu, phủ đủ `s6-01` tới `s6-06` và hai mốc thời gian trước/sau `2026-12-31`).
- Cổng máy kiểm soát khế ước: [`scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs`](../../scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs).
- Phiếu giao việc cho lập trình viên (`dev`): [`docs/giao-viec/mui-s6-bao-ve-ecus-ktstq.md`](../giao-viec/mui-s6-bao-ve-ecus-ktstq.md).
- Cờ triển khai dự kiến trên đường khách về sau (viết chữ thường vì chưa đăng ký trong `data/luat/bang-co.json`, mặc định tắt): `hs_goi_bao_ve_ecus`.

---

## 1. Tài sản lõi bắt buộc tái sử dụng (không viết lại từ đầu)

Mô-đun `lib/tri-thuc/goi-bao-ve-to-khai.js` chạy hoàn toàn tất định (`0` `LLM`, `0` gọi mạng), tái sử dụng trực tiếp các khối mã sẵn có sau:

| Tài sản trong kho | Hàm / thành phần dùng lại | Vai trò trong gói bảo vệ S6 |
|---|---|---|
| `lib/describe-ecus.js` | `buildEcus`, `attrsToDeclaration` | Sinh chuỗi mô tả `ECUS` tối đa `200` ký tự, trả kèm mức `compliance` (mức độ tuân thủ quy định khai báo) và danh sách trường thiếu |
| `lib/declaration-validator.js` | `validateDeclaration` | Kiểm tra chỉ tiêu tờ khai theo Thông tư `39/2018/TT-BTC` và `121/2025/TT-BTC` |
| `lib/evidence-pack.js` | `buildEvidencePack` | Gom gói căn cứ không `LLM` (vị trí biểu, chú giải, tiền lệ, cặp dễ nhầm, thuế) |
| `lib/legal-basis.js` | `STATUS_MAP`, `canCuPhapLy`, `canCuHoSo`, `cite`, `citeChiTieu` | Chuẩn hóa trạng thái pháp lý theo Thông tư `85/2026/TT-BTC` và chỉ tiêu tờ khai Thông tư `121/2025/TT-BTC` |
| `lib/tri-thuc/kiem-vet.js` | `kiemVet` | Kiểm tra chuỗi `idCau` (mã định danh câu luật) nguyên văn và đường đi liền mạch bậc `4 -> 6 -> 8` |
| `lib/vat-reduction.js` | `vatReductionOf` | Tính mức thuế `VAT` (thuế giá trị gia tăng) theo ngày đăng ký tờ khai trước/sau hạn `2026-12-31` của `174/2025/NĐ-CP` |
| `lib/thue-tam-thoi.js` | `mfnTemporaryOf` | Tính mức thuế `MFN` (thuế nhập khẩu ưu đãi tối huệ quốc) tạm thời theo `43/2026/NQ-CP` (hạn `2026-12-31`) |
| `lib/tri-thuc/ghim-toa-do.js` | `chu` | Đọc câu luật nguyên văn từ `data/luat-goc/` theo `idCau` |

> **Quy tắc trình bày văn bản & dữ liệu (bắt buộc):** không sử dụng ký tự phần trăm ở mọi nơi trong tài liệu, tệp `JSON` (định dạng dữ liệu có cấu trúc) mẫu và thông báo đầu ra của khế ước (ví dụ: dùng `"Mới chưa qua sử dụng"`, `"giảm từ 10 xuống 8 phần trăm"`, `"hàm lượng thơm trên 99 phần trăm khối lượng"`).

---

## 2. Ba khóa bảo vệ chống đứt gãy mã HS ↔ `ECUS` ↔ `KTSTQ`

Khế ước giải quyết đứt gãy thực tế giữa *"chọn đúng mã 8 số"* với *"khai đúng chữ trên tờ khai `ECUS` và giữ đủ chứng từ chống truy thu `KTSTQ` trong 5 năm"*:

### Khóa 1 — Chỉ cấp `SAN_SANG_KHAI` khi mã đã chốt + kiểm vết xanh

Một hồ sơ chỉ được cấp trạng thái `trangThaiBaoVe = "SAN_SANG_KHAI"` khi đồng thời thỏa mọi điều kiện:
1. `statusPhanLoai === "RESOLVED_BY_TABLE"` (tức trạng thái đã chốt theo quy tắc bảng ở [`ket-qua-phan-loai.md`](ket-qua-phan-loai.md), không phải `REVIEW`, `NEED_FACTS`, `NEEDS_EXPERT`, hay `NO_CANDIDATES`);
2. `kiemVetDat === true` (mọi bước `4 -> 6 -> 8` không bỏ bậc, câu trích khớp nguyên văn trong `data/luat-goc/`, đã soát câu loại trừ);
3. không có cờ cảnh báo chưa chắc chắn (`duKien !== true`, `reviewNeeded !== true`, `degraded !== true`).

Nếu bất kỳ điều kiện nào ở trên chưa đạt → hàm bắt buộc trả **`trangThaiBaoVe = "CHUA_DU_CHUNG_CU_CHOT"`** (tuyệt đối không xuất giấy chứng nhận sẵn sàng khai báo; vẫn trả kèm `lyDoChan[]` và phần thông tin thuế/chứng từ tham khảo nếu có mã dự kiến).

### Khóa 2 — Đồng nhất Điều kiện Dòng Biểu → Chuỗi `ECUS` `<= 200` ký tự

`VNACCS` / `ECUS` giới hạn ô mô tả hàng hóa tối đa `200` ký tự (`ECUS_MAX_LENGTH = 200`). Khi `buildEcus` (trình dựng câu khai từ `lib/describe-ecus.js`) ghép thêm tên thương mại, nhãn hiệu, quy cách, công dụng, phần đuôi thông số kỹ thuật quyết định mã HS ở bậc 6/8 số có thể bị đẩy ra ngoài và cắt mất.

Vì vậy, mọi điều kiện quyết định ở bậc 6 và 8 số trong `dieuKienQuyetDinh[]` (ví dụ: `"hoạt động bằng điện"`, `"đường kính cửa hút <= 200 mm"`, `"công suất 15 kW"`, `"3 pha"`, `"điều khiển đóng ngắt đường ống"`, `"vận hành bởi động cơ điện từ"`) phải được kiểm tra tất định có mặt hoặc rút gọn không mất nghĩa trong `moTa200KyTu`:

- **Khớp chữ chuẩn hóa (`Unicode NFC` — chuẩn ghép dấu tiếng Việt, chữ thường, gom khoảng trắng và chuẩn đơn vị như `15kW` = `15 kW`):** cụm từ điều kiện xuất hiện nguyên cụm hoặc đủ cụm từ khóa cốt lõi trong `moTa200KyTu`.
- **Khớp ngưỡng số có đơn vị (ví dụ `"đường kính cửa hút <= 200 mm"`):** tên chỉ tiêu (`đường kính cửa hút`) và giá trị đo cụ thể có cùng đơn vị trong `moTa200KyTu` thỏa mãn bất đẳng thức của dòng biểu (ví dụ `"đường kính cửa hút 100 mm"` thỏa `100 <= 200 mm`).
- **Xử lý khi rớt điều kiện:** nếu có bất kỳ phần tử nào trong `dieuKienQuyetDinh[]` không còn trong `moTa200KyTu` (hoặc `moTa200KyTu.length > 200`), tất cả phần tử bị rơi phải được liệt kê vào `dieuKienBiRoi[]`. Khi Khóa 1 đã đạt mà `dieuKienBiRoi.length > 0`, hàm bắt buộc trả **`trangThaiBaoVe = "THIEU_CHU_TREN_ECUS"`**, kèm gợi ý rút bỏ phần mô tả râu ria để giữ điều kiện phân loại sống còn trong giới hạn `200` ký tự.
- **Thứ tự ưu tiên trạng thái:** Khóa 1 kiểm trước Khóa 2. Nếu chưa chốt mã hoặc kiểm vết đỏ → luôn trả `"CHUA_DU_CHUNG_CU_CHOT"` (vẫn có thể đính kèm `dieuKienBiRoi[]` để người khai chuẩn bị trước); chỉ khi Khóa 1 đạt mới chuyển sang kết luận `"THIEU_CHU_TREN_ECUS"` hoặc `"SAN_SANG_KHAI"`.

### Khóa 3 — Hồ sơ `KTSTQ` neo ngày đăng ký tờ khai và lưu trữ 5 năm

Theo Điều 5 khoản 2 Thông tư `85/2026/TT-BTC`, thuế suất và chính sách quản lý được xác định tại **ngày đăng ký tờ khai**. Gói đầu ra `hoSoKtstq` phải ghi cố định:

1. **`ngayDangKyToKhai`** (định dạng `YYYY-MM-DD`, tính theo múi giờ Việt Nam `+07:00`).
   - Phải phản ánh đúng mốc hết hạn **`2026-12-31`** của:
     - **Nghị định `174/2025/NĐ-CP`** (giảm thuế `VAT` từ `10` xuống `8` phần trăm cho nhóm hàng đủ điều kiện): tại `2026-12-31` vẫn áp dụng mức giảm (`8`); sang `2027-01-01` khi chưa có văn bản gia hạn trong dữ liệu, `vatReductionOf` tự động quay về mức nền (`10`).
     - **Nghị quyết `43/2026/NQ-CP`** (tiếp nối `72/2026/NĐ-CP`, thuế suất `MFN` tạm thời `0` cho xăng dầu và nguyên liệu): tại `2026-12-31` còn hiệu lực (`0`); sang `2027-01-01` chuyển trạng thái `HET_HAN` và quay về mức nền theo `NĐ 26/2023/NĐ-CP`.
2. **`chuoiIdCau[]`**: mảng trích dẫn nguyên văn các bước `4 -> 6 -> 8` (kể cả các nút tiêu đề trung gian không mã như `bieu:8413704`, `bieu:8501522`, `bieu:843131` và câu loại trừ đã soát ở bậc 4 số), mỗi mục gồm `{ idCau, bac, nguyenVan }` khớp 100 phần trăm với `data/luat-goc/`.
3. **`thueTaiNgayKhai`**: chụp cứng các mức thuế tại `ngayDangKyToKhai` (`mfnNen`, `mfnTamThoi`, `acfta`, `vatApDung`, `vanBanVat`, `chinhSachChuyenNganh`) và dấu mốc thời gian tạo gói.
4. **`hoSoLuu5Nam[]`**: danh mục chứng từ kỹ thuật gốc phải lưu giữ tối thiểu `5` năm phục vụ `KTSTQ`:
   - Tài liệu kỹ thuật / `catalog` (bản thông số kỹ thuật chính hãng của nhà sản xuất) xác nhận từng điều kiện của dòng biểu (điện áp, công suất, số pha, đường kính cửa hút, cơ chế truyền động, hàm lượng chất);
   - Hợp đồng ngoại thương, hóa đơn thương mại, vận đơn, phiếu đóng gói;
   - `C/O` (giấy chứng nhận xuất xứ hàng hóa, nếu hưởng thuế ưu đãi đặc biệt như `ACFTA`);
   - Chứng từ bổ sung theo đặc thù mã: ví dụ với bộ phận phụ thuộc máy chủ (`84313120` — *"Của hàng hóa thuộc phân nhóm 8428.10.31 hoặc 8428.40.00"*), danh mục bắt buộc yêu cầu **tài liệu kỹ thuật/hợp đồng chứng minh máy chủ là thang máy chở người thuộc `8428.10.31` (hoặc thang cuốn thuộc `8428.40.00`)** theo quy định của `ADR-0004` mục B6.

---

## 3. Giao diện hàm `dungGoiBaoVeToKhai(dauVao)`

### Đầu vào (`dauVao`)

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `maHs` | `string` (chuỗi 8 chữ số) | Có | Mã HS 8 số dự kiến hoặc đã chốt |
| `statusPhanLoai` | `string` | Có | Một trong các trạng thái của `STATUS_MAP` (`RESOLVED_BY_TABLE`, `REVIEW`, `NEED_FACTS`, `NEEDS_EXPERT`, `NO_CANDIDATES`) |
| `kiemVetDat` | `boolean` | Có | Kết quả `dat` từ `lib/tri-thuc/kiem-vet.js` (`true` mới đạt Khóa 1) |
| `ngayDangKyToKhai` | `string` (`YYYY-MM-DD`) | Có | Ngày đăng ký tờ khai dùng neo hiệu lực thuế và chính sách |
| `attrs` | `object` | Có | Thuộc tính hàng hóa đưa vào `buildEcus(maHs, attrs)` (`tenHang`, `brand`, `model`, `specs`, `congDung`, `quyCach`, `origin` hoặc `xuatXu`, `tinhTrang`, `donViTinh`) |
| `moTa200KyTu` | `string` | Tùy chọn | Chuỗi khai `ECUS` nếu bên gọi truyền sẵn; nếu bỏ trống, hàm tự gọi `buildEcus(maHs, attrs).description` |
| `dieuKienQuyetDinh` | `string[]` | Có | Danh sách điều kiện phân biệt ở bậc 6/8 số buộc phải giữ nguyên ý trong `moTa200KyTu` |
| `chuoiIdCau` | `{ idCau, bac, nguyenVan }[]` | Có khi `kiemVetDat = true` | Chuỗi câu luật nguyên văn đã qua `kiemVet` |
| `duKien`, `reviewNeeded`, `degraded` | `boolean` | Tùy chọn | Các cờ loại trừ mã chốt theo `ket-qua-phan-loai.md` |
| `mayChuBatBuoc` | `{ maHs, tenMayChu, lyDo } \| null` | Tùy chọn | Khai báo máy chủ bắt buộc khi mã là bộ phận dạng *"Của hàng hóa thuộc phân nhóm X"* |

### Đầu ra (`dauRa`)

| Trường | Kiểu dữ liệu | Ý nghĩa |
|---|---|---|
| `maHs` | `string` | Mã HS 8 số được kiểm tra |
| `trangThaiBaoVe` | `"SAN_SANG_KHAI" \| "CHUA_DU_CHUNG_CU_CHOT" \| "THIEU_CHU_TREN_ECUS"` | Trạng thái khóa cuối cùng |
| `trangThaiPhapLy` | `string` | Ánh xạ từ `STATUS_MAP[statusPhanLoai]` (TT `85/2026/TT-BTC`) |
| `moTa200KyTu` | `string` | Chuỗi mô tả `ECUS` `<= 200` ký tự thực tế được kiểm |
| `doDaiMoTa` | `number` | Số ký tự thực tế của `moTa200KyTu` (`<= 200`) |
| `compliance` | `{ level, score, missing }` | Kết quả tuân thủ từ `buildEcus` / `validateDeclaration` |
| `dieuKienBiRoi` | `string[]` | Các điều kiện trong `dieuKienQuyetDinh` bị cắt mất hoặc thiếu khỏi `moTa200KyTu` |
| `lyDoChan` | `string[]` | Lý do chặn nếu `trangThaiBaoVe !== "SAN_SANG_KHAI"` |
| `goiYKhacPhuc` | `string[]` | Hướng dẫn cụ thể (chốt lại mã, chạy lại `kiemVet`, hoặc cắt phần râu ria để giữ điều kiện sống còn) |
| `hoSoKtstq` | `object` | Hồ sơ lưu `5` năm gồm `ngayDangKyToKhai`, `chuoiIdCau`, `thueTaiNgayKhai`, `canCuPhapLy`, `hoSoLuu5Nam`, `goiCanCuTomTat`, `maBamNoiDung` (`sha256` — mã băm kiểm toàn vẹn dữ liệu) |
| `coTrienKhai` | `"hs_goi_bao_ve_ecus"` | Tên cờ dự kiến cho giai đoạn nối sau này |
| `khongDungLlm` | `true` | Khẳng định mô-đun chạy tất định `0` `LLM` |

---

## 4. Ma trận 7 ca mẫu chuẩn (`mau/s6-bao-ve-ecus-ktstq.json`)

| Mã ca | Mã HS | Tình huống kiểm chứng | `trangThaiBaoVe` kỳ vọng |
|---|---|---|---|
| `s6-01` | `84137042` | Bơm nước ly tâm trục ngang hoạt động bằng điện, đường kính cửa hút `100 mm`; đã `RESOLVED_BY_TABLE` + `kiemVetDat = true` + đủ điều kiện trong `151` ký tự | `SAN_SANG_KHAI` |
| `s6-02` | `85015229` | Động cơ điện xoay chiều vượt `200` ký tự khi ghép `buildEcus`, làm rơi `"công suất 15 kW"` và `"3 pha"` khỏi đuôi | `THIEU_CHU_TREN_ECUS` |
| `s6-03` | `84818099` | Trạng thái phân loại còn là `REVIEW` (chưa chốt bảng), `kiemVetDat = false` | `CHUA_DU_CHUNG_CU_CHOT` |
| `s6-04` | `84818099` | Van điện từ đủ vết `bieu:8481 -> bieu:848180 -> bieu:84818099`, ghi rõ bản chất *"điều khiển đóng ngắt đường ống nước, vận hành bởi động cơ điện từ, không dùng truyền động dầu thủy lực/khí nén"* khóa ranh giới `8481.20` và `8481.80` | `SAN_SANG_KHAI` |
| `s6-05` | `27073000` | Xylen neo ngày khai `2026-12-31`: còn hưởng giảm `VAT` (`8` phần trăm theo `174/2025/NĐ-CP`) và `MFN` tạm thời `0` theo `43/2026/NQ-CP` | `SAN_SANG_KHAI` |
| `s6-05-sau` | `27073000` | Cùng lô hàng trên nhưng neo ngày khai `2027-01-01` (sau hạn `2026-12-31`): tự lật `VAT` về `10` và `MFN` về `3` (`HET_HAN`) | `SAN_SANG_KHAI` |
| `s6-06` | `84313120` | Bộ phận thang máy phụ thuộc máy chủ `8428.10.31`: buộc phải kèm chứng từ chứng minh máy chủ thuộc `8428.10.31` trong `hoSoLuu5Nam` | `SAN_SANG_KHAI` |

---

## 5. Quy tắc cập nhật khế ước

Khi cần thêm trạng thái mới, điều kiện kiểm mới, hoặc quy định thuế/hạn hiệu lực mới:
1. Cập nhật tài liệu này (`docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md`).
2. Thêm ca mẫu vào `docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json` (tuyệt đối không chứa ký tự phần trăm, không tự đặt tên cờ viết hoa `HS_*` lạ).
3. Chạy `node scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs` xanh `0` lỗi trước khi tạo `PR` (đề xuất gộp mã) hoặc `commit` (lượt lưu mã nguồn).
