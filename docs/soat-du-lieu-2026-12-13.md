# Soát độ mới dữ liệu — 13/12/2026

Ngày soát: **13/12/2026** (trạm `mac-agy`, xử lý cảnh báo `FRESH_EXIT=1` ngày `13/12/2026`).
Nguồn đối chiếu chính: `data/plhq-registry.json` (`3.527` văn bản bản chụp `2026-12-11`, nhãn `NGUON_A`) kết hợp tra cứu cổng thông tin Chính phủ (`chinhphu.vn`, `congbao.chinhphu.vn`).

## Tổng hợp 4 nguồn chạm mốc 30 ngày (`DUE`)

| Nguồn | `lastCheckedAt` trước | Xử lý ngày `13/12/2026` | Trạng thái sau cập nhật |
|---|---|---|---|
| `vatReduction` (`174/2025/NĐ-CP`) | `2026-11-11` | Cập nhật `lastCheckedAt = 2026-12-13` | `EXPIRING` (còn 18 ngày đến `2026-12-31`) |
| `mfnTemporaryFuel` (`43/2026/NQ-CP`) | `2026-11-11` | Cập nhật `lastCheckedAt = 2026-12-13` | `EXPIRING` (còn 18 ngày đến `2026-12-31`) |
| `tariff` (`data/tax.json`) | `2026-11-12` | **Giữ nguyên** (nợ phụ lục) | `DUE` (giữ trung thực) |
| `ktcnLists` (`data/ktcn-regime-2026.json`) | `2026-11-11` | **Giữ nguyên** (chờ soát phụ lục mới) | `DUE` (giữ trung thực) |

## 1. Giảm thuế GTGT (`vatReduction`) — cập nhật ngày `2026-12-13`

- Trong `data/plhq-registry.json` (`NGUON_A`): `174/2025/NĐ-CP`, `204/2025/QH15` và công văn hướng dẫn `23808/CHQ-NVTHQ` (đối chiếu `2026-12-03`) đều ghi `CON_HIEU_LUC` đến hết `2026-12-31`.
- Văn bản liên quan mới hơn: **`421/2026/NĐ-CP`** (ban hành `26/11/2026`, `NGUON_A` `03/12/2026`) thay thế Phụ lục II của `181/2025/NĐ-CP` (danh mục tài nguyên, khoáng sản xuất khẩu phục vụ thi hành Luật Thuế GTGT), không sửa chính sách giảm thuế GTGT từ mức 10 xuống 8 của `174/2025/NĐ-CP`.
- Kết luận: chưa có Nghị quyết hay Nghị định gia hạn giảm GTGT sang năm `2027`; cập nhật `lastCheckedAt = 2026-12-13` để `lib/data-freshness.js` trả đúng cảnh báo `EXPIRING` trước vách đá `31/12/2026`.

## 2. Thuế NK ưu đãi tạm thời mức 0 cho xăng dầu (`mfnTemporaryFuel`) — cập nhật ngày `2026-12-13`

- Trong `data/plhq-registry.json` (`NGUON_A`): `43/2026/NQ-CP`, `25/2026/NQ-CP`, `72/2026/NĐ-CP` và `22446/CHQ-NVTHQ` đều ghi `CON_HIEU_LUC` đến hết `2026-12-31`.
- Kết luận: chưa có văn bản gia hạn mức MFN tạm thời `0` cho xăng dầu và nguyên liệu sản xuất xăng dầu sau `2026-12-31`; cập nhật `lastCheckedAt = 2026-12-13` để giữ đúng cảnh báo `EXPIRING`.

## 3. Biểu thuế XNK (`tariff`) — giữ nguyên `2026-11-12`

- Trong `36` văn bản ban hành từ `2026-11-11` đến `2026-12-11` ở `data/plhq-registry.json` và cổng Chính phủ chưa ghi nhận Nghị định sửa đổi thuế suất MFN nhập khẩu theo `26/2023/NĐ-CP`.
- Tuy nhiên, `data/data-freshness.json` và `scripts/test-pvtm-2026-12-05.mjs` đang giữ khoản nợ đối chiếu phụ lục cột `cs` của **`31/2026/QĐ-TTg`** (`749` dòng) và **`49/2026/TT-BXD`** (`1.315` dòng), nên **không nâng** `lastCheckedAt`.

## 4. Danh mục kiểm tra chuyên ngành (`ktcnLists`) — giữ nguyên `2026-11-11`

- Sổ `data/plhq-registry.json` (`>= 2026-11-11`) ghi nhận các văn bản mới liên quan hàng hoá, quy chuẩn hoặc chất ma túy/tiền chất cần đọc phụ lục mã HS gốc khi có hiệu lực:
  - `60/2026/TT-BYT` (ban hành `30/11/2026`, `CHUA_CO_HIEU_LUC`): danh mục và quản lý chất ma túy, tiền chất trong thiết bị y tế.
  - `72/2026/TT-BCT` (ban hành `19/11/2026`), `73/2026/TT-BCT` (ban hành `19/11/2026`), `78/2026/TT-BCT` (ban hành `30/11/2026`): QCVN vật liệu nổ công nghiệp và thực phẩm thuộc BCT (`CHUA_CO_HIEU_LUC`).
  - `114/2026/VBHN-TT-BNNMT`, `115/2026/VBHN-TT-BNNMT`, `138/2026/VBHN-TT-BCT`, `139/2026/VBHN-TT-BCT`: văn bản hợp nhất QCVN kiểm dịch/an toàn thực phẩm.
- Do chưa đối chiếu từng phụ lục PDF gốc và chưa rà nốt các công văn `THIEU_PDF_A`, **giữ nguyên** `lastCheckedAt = 2026-11-11` (`DUE`).
