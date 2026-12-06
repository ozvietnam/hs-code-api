# Khế ước Đơn vị S4: Ma trận trọng số rủi ro hải quan (`0` LLM)

> **Tài liệu hợp đồng kỹ thuật** cho đội phát triển nhận mũi khoan **S4** (lớp tính trọng số rủi ro thuế, chính sách và tiền lệ sau khi động cơ phân loại đã chọn ứng viên mã HS — Mã hệ thống hài hòa). Tài liệu này quy định ranh giới dữ liệu, cấu trúc đầu vào / đầu ra và `4` lớp trọng số tất định, **không gọi LLM (mô hình ngôn ngữ lớn)**.

- **Mô-đun đích (sẽ dựng ở PR — đề xuất gộp mã — triển khai mã):** `lib/tri-thuc/trong-so-rui-ro.js`
- **Hàm xuất chính:** `tinhTrongSoRuiRo(dauVao)` (thuần tất định, `0` lượt gọi mô hình AI — trí tuệ nhân tạo)
- **Công tắc dự kiến (chữ thường, chưa khai vào `data/luat/bang-co.json`):** `hs_trong_so_rui_ro_thue` — ở PR (đề xuất gộp mã) viết mã thật mới đổi sang cờ môi trường chính thức mặc định TẮT theo Luật `L1` và `L8` trong [`docs/luat-duong-khach.md`](../luat-duong-khach.md).
- **Tệp mẫu kiểm chứng:** [`mau/s4-trong-so-rui-ro.json`](mau/s4-trong-so-rui-ro.json) (`7` ca mẫu thật đối chiếu từ `data/tax.json` và `lib/fta.js`).
- **Cổng kiểm máy:** [`scripts/test-hop-dong-s4-trong-so-rui-ro.mjs`](../../scripts/test-hop-dong-s4-trong-so-rui-ro.mjs).

---

## 1. Tài sản bắt buộc tái sử dụng (qua lớp `adapter` — đầu nối rút-cắm)

Đội phát triển **không viết lại** các bộ phân tích thuế, chính sách hay tiền lệ đã có trong kho. Mô-đun `lib/tri-thuc/trong-so-rui-ro.js` chỉ đóng vai một lớp `adapter` (đầu nối rút-cắm) gom kết quả từ các tài sản sẵn có dưới đây:

| Tài sản trong kho | Hàm / hằng bắt buộc dùng | Vai trò trong S4 |
|---|---|---|
| `lib/fta.js` | `ftaChoXuatXu(hsCode, origin)`, `FTA_DEFS` | Đọc đủ `16` FTA (hiệp định thương mại tự do) cộng `RCEP` (Hiệp định Đối tác Kinh tế Toàn diện Khu vực) `6` nhóm nước `A–F` từ `data/bieu-thue/2026.04.05/bieu-chinh.jsonl.gz` (`11.414` dòng 8 số), kèm căn cứ nghị định từng mức. |
| `lib/acfta.js` | `acftaForOrigin(raw, origin, mfn)`, `parseAcfta`, `docAcfta` | Phát hiện chuỗi loại trừ nước như `0 (-CN)` trên `510` dòng ACFTA (Khu vực Mậu dịch Tự do ASEAN–Trung Quốc) và cảnh báo `336` dòng ACFTA cao hơn MFN (thuế suất ưu đãi tối huệ quốc). |
| `lib/tax-lookup.js` | `buildTaxLookup(hs, opts)` | Gom tra thuế hoàn chỉnh, gắn `vatReduction` (từ `lib/vat-reduction.js` theo `174/2025/NĐ-CP`), `mfnTemporary` (từ `lib/thue-tam-thoi.js` theo `72/2026/NĐ-CP`, `43/2026/NQ-CP`), `policyProcedures`, `vanBanQuanLy`, `warnings`. |
| `lib/rui-ro-phan-loai.js` | `tinHieuDanhMuc(maHs, opts)`, `trangThaiDanhMuc(opts)`, `NHAN` | Tra Danh mục rủi ro phân loại kèm Quyết định `2079/QĐ-TCHQ` nhãn `QD_2079_BAC_C` và kiểm trạng thái có dữ liệu hay chưa nạp dữ liệu. |
| `lib/kiem-truoc-chot.js` | `tienLeNguoc(topHs, codes, hang, opt)` | Đối chiếu tiền lệ `TB-TCHQ` (thông báo kết quả phân loại của Tổng cục Hải quan) ngược chiều bằng độ giống tên hàng và so nhánh cây `chaTang`. |
| `lib/plhq-registry.js` | `registryReview(csText)`, `lookup(soHieu)` | Kiểm tra hiệu lực văn bản quản lý trích trong cột `cs` (chính sách) đối chiếu sổ đăng ký `oz-wiki-plhq`. |

---

## 2. Hợp đồng Đầu vào (`dauVao`) và Đầu ra (`ketQua`)

### 2.1. Đầu vào `tinhTrongSoRuiRo(dauVao)`

```json
{
  "maChinh": "85369094",
  "danhSachUngVien": ["85369012", "85369094"],
  "xuatXu": "CN",
  "ngayKhai": "2026-12-06",
  "coCO": false,
  "thongTinHang": {
    "tenHang": "Chân pin bấm cos bằng đồng mạ thiếc",
    "moTa": "Chân pin bấm cos bằng đồng mạ thiếc, bấm vào đầu dây dẫn, dưới 1000V, dưới 16A",
    "thuocTinh": {
      "inDaMau": false,
      "tocDoA4MoiPhut": null,
      "laHangNhayCamNd37": false
    }
  },
  "tuyChon": {
    "tienLeNguocFn": null,
    "tinHieuDanhMucFn": null,
    "trangThaiDanhMucFn": null
  }
}
```

- `maChinh` (bắt buộc nếu đã có mã dẫn từ động cơ): mã `8` số do động cơ phân loại cung cấp. Theo Luật `L3`, mô-đun **tuyệt đối không tự đoán hoặc tự thay đổi `maChinh`**.
- `danhSachUngVien`: mảng mã `8` số đang phân vân (tối thiểu `1` mã khi chỉ kiểm đơn mã, tối đa `5` mã).
- `xuatXu`: mã nước xuất xứ `ISO-2` (chuẩn 2 chữ cái quốc tế, mặc định `'CN'`).
- `ngayKhai`: ngày dự kiến mở tờ khai theo định dạng `YYYY-MM-DD` (múi giờ Việt Nam `UTC+7`), để tính hiệu lực thuế tạm thời và giảm thuế GTGT (giá trị gia tăng).
- `coCO`: `true` (có `C/O` — giấy chứng nhận xuất xứ hàng hóa — hợp lệ), `false` (không có hoặc không đủ điều kiện `C/O`), hoặc `null` (chưa xác nhận được `C/O`).
- `tuyChon`: các hàm tiêm vào khi kiểm thử ngoại tuyến (không mạng, không cơ sở dữ liệu).

### 2.2. Đầu ra chuẩn `ketQua`

| Trường | Kiểu | Quy ước bắt buộc |
|---|---|---|
| `maChinhGiuNguyen` | `string` | Phải bằng chính xác `dauVao.maChinh` (bất biến theo Luật `L3`). |
| `mucRuiRo` | `'THAP' \| 'TRUNG_BINH' \| 'CAO'` | Mức rủi ro tổng hợp cho lô hàng. |
| `trangThaiKhuyenNghi` | `'BINH_THUONG' \| 'CAN_SOAT_CO_DIEU_KIEN' \| 'CAN_SOAT_LAI_KHONG_TU_CHOT'` | Khi có tiền lệ ngược chiều hoặc chênh thuế `>= 5` điểm hoặc `CBPG` (chống bán phá giá) → tối đa `CAN_SOAT_LAI_KHONG_TU_CHOT`, cấm tự chốt. |
| `coRuiRo` | `string[]` | Tập mã cờ chuẩn hoá (xem mục 4), không trùng lặp. |
| `lop1Thue` | `object` | Chi tiết `mfn`, `mfnTamThoi`, `acfta`, `rcep`, `ftaTotNhat`, `vat`, `cbpg`, `bienDoChenhLech`, `nhayCamChuyenTiep`. |
| `lop2ChinhSach` | `object` | Danh sách `nghiaVuKTCN` (kiểm tra chuyên ngành), `trangThaiKTCN` (`CO_NGHIA_VU \| CO_DIEU_KIEN_MIEN \| KHONG_CO \| CHUA_KIEM`), `canhBaoBanChat`, `vanBanHetHieuLuc`. |
| `lop3TienLe` | `object` | `trangThai` (`KHONG_CO \| CO_NGUOC_CHIEU \| CHUA_KIEM`), `maDeXuatDoiChieu[]` (chỉ để đối chiếu, không đè `maChinh`), `danhSachTB[]`. |
| `lop4Qd2079` | `object` | `trangThai` (`KHONG_CO \| CO_TIN_HIEU \| CHUA_KIEM`), `tinHieuRuiRo[]` (chỉ nằm ở đây, tách rời hoàn toàn khỏi `canCuPhapLy`). |
| `canCuPhapLy` | `object` | Chỉ chứa căn cứ nghị định thuế, thông tư `KTCN` đã đối chiếu; **tuyệt đối rỗng đối với `QD_2079_BAC_C` và suy đoán máy**. |

---

## 3. Khế ước 4 lớp trọng số rủi ro

### Lớp 1: Biên độ chênh thuế giữa các mã ứng viên (`chenhLechThue`)

1. Với từng mã `8` số trong `danhSachUngVien`, gọi `ftaChoXuatXu(ma, xuatXu)` và `acftaForOrigin`, kết hợp tra `mfnTemporaryOf` (`lib/thue-tam-thoi.js`) và `vatReductionOf` (`lib/vat-reduction.js`) tại đúng mốc `ngayKhai`.
2. **Xử lý loại trừ `ACFTA` và so sánh `RCEP`:**
   - Nếu `acfta.eligible === false` do dính loại trừ `(-CN)` (hoặc nước tương ứng) trong khi `rcep` cho `xuatXu` (vd `rcepC` với `CN`) có `eligible === true` và mức thuế `rate < mfn` → gắn cờ **`RCEP_TOI_UU_HON_ACFTA`**, chỉ rõ mã `C/O` (giấy chứng nhận xuất xứ hàng hóa) cần xin là `RCEP-CN` theo `129/2022/NĐ-CP` thay vì mẫu `E`.
   - Nếu `acfta.rate > mfn` (336 dòng trong biểu thuế) → gắn cờ `FTA_CAO_HON_MFN`, khuyến nghị khai `MFN`, không xin `C/O` gây thiệt thuế.
   - Nếu `mfn === 0` sẵn (như `10019911`) dù `acfta` ghi `0 (-CN)` → gắn ghi chú **`MFN_BANG_0_SAN`** để không báo động giả tăng thuế nhập khẩu; vẫn chuyển tiếp sang Lớp 2 kiểm `KTCN` (kiểm tra chuyên ngành).
3. **Tính biên độ chênh lệch (`bienDoChenhLech`):**
   - Khi so `2` mã ứng viên trở lên: tính hiệu số lớn nhất giữa mức thuế nhập khẩu thực áp (hoặc mức `MFN` khi `coCO` là `false` hoặc `null`) của các mã ứng viên.
   - Nếu hiệu số đạt **từ `5` điểm thuế trở lên** (`bienDoChenhLech >= 5`, ví dụ `85369012` mức thuế `0` so với `85369094` mức thuế `25` → chênh `25` điểm thuế) → gắn cờ **`CHENH_LECH_THUE_CAO`** và nâng `mucRuiRo` lên **`CAO`**.
4. **Phát hiện nhánh `CBPG` (thuế chống bán phá giá):**
   - Quét cột `cs` và `warnings.legalDocs` xem có quyết định áp thuế chống bán phá giá hoặc phòng vệ thương mại (ví dụ `2652/QĐ-BCT` đối với sợi dài polyester ở `54023310`). Nếu có → gắn cờ **`NHANH_CO_CBPG`** và nâng `mucRuiRo` lên **`CAO`** bất kể thuế `FTA` đang bằng `0`.
5. **Nhạy cảm thời điểm chuyển tiếp (`ngayKhai` qua mốc `2026-12-31`):**
   - Kiểm `mfnTemporaryOf` (`72/2026/NĐ-CP`, `43/2026/NQ-CP` hết hạn `2026-12-31`) và `vatReductionOf` (`174/2025/NĐ-CP` hết hạn `2026-12-31`).
   - Nếu `ngayKhai` nằm sát mốc hết hạn (trong vòng `15` ngày cuối năm `2026`) hoặc từ `2027-01-01` trở đi mà dữ liệu chưa có văn bản gia hạn → gắn cờ **`CHUYEN_TIEP_HIEU_LUC_THUE`**, báo rõ hai kịch bản thuế trước và sau giao thừa `2026-12-31` → `2027-01-01` để tránh khai sai thuế suất ở thời điểm chuyển tiếp.

### Lớp 2: Cảnh báo chính sách gắn `dieu_kien` & bản chất hàng (`NĐ 37/2026/NĐ-CP`)

Tuân thủ **Quy tắc Q3** trong [`AGENTS.md`](../../AGENTS.md): **mã đỏ chưa chắc có nghĩa vụ, mã sạch chưa chắc hết trách nhiệm.**

1. **Mã đỏ nhưng không thoả điều kiện áp dụng (`CO_DIEU_KIEN_KTCN` / `CO_DIEU_KIEN_MIEN`):**
   - Đọc `cs`, `policyProcedures`, `registryReview(cs)` (`lib/plhq-registry.js`) và `dieu_kien` của từng văn bản quản lý.
   - Nếu văn bản quy định ngưỡng hoặc đặc tính loại trừ rõ ràng (ví dụ điển hình: mã `84433940` có `22/2018/TT-BTTTT` PL1 nhưng chỉ phải xin giấy phép nhập khẩu khi là máy in đa màu tốc độ trên `60` tờ A4 mỗi phút; máy in phun đánh dấu đơn sắc công nghiệp không thuộc diện phải xin giấy phép) và `thongTinHang.thuocTinh` cho thấy không chạm ngưỡng kích hoạt → gắn cờ **`CO_DIEU_KIEN_KTCN`**, hạ rủi ro cấp phép về **`CO_DIEU_KIEN_MIEN`**, trích nguyên văn `dieu_kien` để nhân viên xuất nhập khẩu kiểm lại chứng từ kỹ thuật trước khi thông quan hoặc `KTSTQ` (kiểm tra sau thông quan).
2. **Mã sạch nhưng bản chất hàng nhạy cảm (`NĐ 37/2026/NĐ-CP`):**
   - Nếu cột `cs` trống hoặc chỉ ghi quy định thương mại biên giới (`42/2019/TT-BCT`, `33/2025/TT-BCT`, `34/2025/TT-BCT`), nhưng `thongTinHang` mang tín hiệu bản chất hàng thuộc diện quản lý chuyên ngành (ví dụ: thuộc danh mục rủi ro theo Nghị định `37/2026/NĐ-CP`, hóa chất tiền chất `NĐ 113/2017/NĐ-CP`, hoặc hàng hai công dụng) → **tuyệt đối không kết luận `"hết trách nhiệm"`**; gắn cờ **`CANH_BAO_BAN_CHAT_HANG_ND37`** và yêu cầu đối chiếu lại thông tư chuyên ngành.
3. **Phân biệt rạch ròi `CHUA_KIEM` và `KHONG_CO` (Luật `L6`):**
   - Không bao giờ gán giá trị khởi tạo `'KHONG_CO'` trước khi chạy phép kiểm.
   - Chỉ trả `KHONG_CO` khi nguồn kiểm đã nạp đủ và xác nhận không có bản ghi khớp; nếu nguồn dữ liệu chưa nạp, lỗi đọc hoặc chưa cung cấp `thongTinHang` để xét điều kiện → bắt buộc trả **`CHUA_KIEM`**.

### Lớp 3: Đối chiếu tiền lệ `TB-TCHQ` ngược chiều ở bước cuối (`F`)

Tuân thủ **Luật `L3`** và **ADR-0013 điều 1** (`"F: tiền lệ (chỉ để đối chiếu)"`):

1. Chỉ gọi `tienLeNguoc(maChinh, danhSachUngVien, thongTinHang)` sau khi động cơ đã xác định `maChinh` và danh sách ứng viên.
2. Nếu có ít nhất một `TB-TCHQ` (thông báo kết quả phân loại của Tổng cục Hải quan) còn hiệu lực (không bị thay thế theo `HS_LOC_TB_THAY_THE`) kết luận **mã khác `maChinh`** và khớp đặc tính hàng hoá (như ca thực chiến `85369094` so với `85369012` có `3055/TB-TCHQ`, `6201/TB-TCHQ`, `6200/TB-TCHQ`):
   - **Bắt buộc** gắn cờ **`CANH_BAO_TIEN_LE_NGUOC`**.
   - Hạ `trangThaiKhuyenNghi` xuống **`CAN_SOAT_LAI_KHONG_TU_CHOT`** (nếu không còn trạng thái thấp hơn), nâng `mucRuiRo` lên **`CAO`** khi đi kèm chênh lệch thuế hoặc sai nhánh `Loại khác`.
   - Đưa mã đối trọng cùng số hiệu `TB-TCHQ` vào `lop3TienLe.maDeXuatDoiChieu`.
   - **Ranh giới cứng:** tuyệt đối **KHÔNG** ghi đè hay tự đổi `maChinhGiuNguyen`.

### Lớp 4: Tín hiệu `QĐ 2079` (`QD_2079_BAC_C`) — tách rời căn cứ pháp lý

Tuân thủ **Luật `7a`** (ghi trong `lib/rui-ro-phan-loai.js`):

1. Gọi `trangThaiDanhMuc()` trước để biết danh mục `QD_2079_BAC_C` đang `CO_DU_LIEU` hay `CHUA_CO_DU_LIEU`.
2. Nếu `trangThai === 'CHUA_CO_DU_LIEU'` → đặt `lop4Qd2079.trangThai = 'CHUA_KIEM'` (theo Luật `L6`), `tinHieuRuiRo = []`.
3. Nếu `trangThai === 'CO_DU_LIEU'`:
   - Gọi `tinHieuDanhMuc(maChinh)` (và kiểm thêm các mã trong `danhSachUngVien`).
   - Không có bản ghi khớp → `lop4Qd2079.trangThai = 'KHONG_CO'`, `tinHieuRuiRo = []`.
   - Có bản ghi khớp → `lop4Qd2079.trangThai = 'CO_TIN_HIEU'`, gắn cờ **`CO_TIN_HIEU_QD_2079`**, đưa nguyên bản ghi (kèm cảnh báo mã theo `AHTN 2017`) vào `lop4Qd2079.tinHieuRuiRo`.
4. **Cấm tuyệt đối:** không bao giờ đẩy nhãn `QD_2079_BAC_C` (hay `QD_2079_BAC_C_NOI_BO`) vào `canCuPhapLy` hoặc `girRulesApplied` (các quy tắc tổng quát giải thích danh mục).

---

## 4. Bảng mã cờ chuẩn (`coRuiRo`)

| Mã cờ | Lớp phát sinh | Điều kiện kích hoạt | Tác động bắt buộc |
|---|---|---|---|
| `RCEP_TOI_UU_HON_ACFTA` | Lớp 1 | Nước xuất xứ bị loại trừ ở `ACFTA` nhưng được `RCEP` ưu đãi thấp hơn `MFN` | Gợi ý đổi chứng từ sang `C/O` `RCEP` (như `RCEP-CN`) |
| `FTA_CAO_HON_MFN` | Lớp 1 | Mức ưu đãi `FTA` cao hơn `MFN` | Khuyến cáo khai `MFN`, không dùng `C/O` |
| `MFN_BANG_0_SAN` | Lớp 1 | `MFN` đã bằng `0` dù `ACFTA` ghi loại trừ nước | Tránh báo động giả tăng thuế nhập khẩu |
| `CHENH_LECH_THUE_CAO` | Lớp 1 | Chênh lệch thuế giữa hai ứng viên đạt từ `5` điểm thuế trở lên | Nâng `mucRuiRo = 'CAO'`, chặn tự chốt |
| `NHANH_CO_CBPG` | Lớp 1 | Ít nhất một mã ứng viên dính quyết định `CBPG` (chống bán phá giá) | Nâng `mucRuiRo = 'CAO'`, cảnh báo rà nước xuất xứ + nhà sản xuất |
| `CHUYEN_TIEP_HIEU_LUC_THUE` | Lớp 1 | `ngayKhai` giáp hoặc vượt mốc hết hạn `2026-12-31` (`43/2026/NQ-CP`, `174/2025/NĐ-CP`) | Hiển thị đủ mức thuế trước và sau mốc chuyển tiếp |
| `CO_DIEU_KIEN_KTCN` | Lớp 2 | Văn bản `KTCN` có `dieu_kien` cụ thể cần đối chiếu đặc tính hàng | Hạ rủi ro cấp phép thành `CO_DIEU_KIEN_MIEN` nếu không thoả ngưỡng |
| `CANH_BAO_BAN_CHAT_HANG_ND37` | Lớp 2 | Mã sạch theo cột `cs` nhưng bản chất hàng thuộc diện kiểm soát `NĐ 37/2026/NĐ-CP` | Cấm kết luận `"hết trách nhiệm"` |
| `CANH_BAO_TIEN_LE_NGUOC` | Lớp 3 | `tienLeNguoc` tìm thấy `TB-TCHQ` còn hiệu lực trỏ mã khác `maChinh` | Hạ `trangThaiKhuyenNghi = 'CAN_SOAT_LAI_KHONG_TU_CHOT'`, giữ nguyên `maChinh` |
| `CO_TIN_HIEU_QD_2079` | Lớp 4 | `tinHieuDanhMuc` trả về ít nhất `1` bản ghi `QD_2079_BAC_C` | Chỉ ghi vào `lop4Qd2079.tinHieuRuiRo`, cấm vào `canCuPhapLy` |

---

## 5. Ranh giới bất biến khi đấu nối

1. **Không LLM (mô hình ngôn ngữ lớn):** thời gian chạy mỗi lượt phải nằm ở mức mili-giây (`< 50 ms` khi dữ liệu đã nạp sẵn), chi phí mô hình AI bằng `0`.
2. **Không tự đổi mã (`L3`):** dù Lớp 1 thấy chênh `25` điểm thuế hay Lớp 3 có `TB-TCHQ` ngược chiều, hàm `tinhTrongSoRuiRo` chỉ trả cảnh báo và hạ trạng thái, **không bao giờ** thay `maChinhGiuNguyen`.
3. **Không lọt tín hiệu bậc C vào căn cứ pháp lý (`7a`):** mọi cổng kiểm thử đơn vị phải có ca khẳng định `QD_2079_BAC_C` không xuất hiện trong `canCuPhapLy` và `girRulesApplied`.
4. **An toàn triển khai (`L1` / `L8`):** khi nối vào đường khách ở PR (đề xuất gộp mã) mã thật, phải đặt sau công tắc mặc định TẮT (dự kiến đổi tên từ `hs_trong_so_rui_ro_thue` sang tên cờ chuẩn đã khai báo đầy đủ trong `data/luat/bang-co.json` và `data/luat/dau-noi.json`).
