# Soát độ mới dữ liệu tháng 12 & diễn tập vách đá 01/01/2027 — 14/12/2026 (`#3058`)

Ngày soát: **14/12/2026** (trạm `mac-agy`, nhánh `agy/mac-agy-3058-soat-du-lieu-thang-12`, nền `origin/main` `25ea6d2dc4`).
Nguồn đối chiếu chính: `data/plhq-registry.json` (`3.551` văn bản bản chụp `2026-12-13`, `NGUON_A`), kho cộng đồng `oz-wiki-plhq` (`e841e1ae`, `2026-12-14`) và Công báo Chính phủ (`congbao.chinhphu.vn`).

## 1. Kết quả soát 3 nguồn quá hạn (`DUE`) trong tháng 12/2026

| Nguồn | `lastCheckedAt` trước | Kết quả đối chiếu tháng 12 (`11/11 -> 13/12/2026`) | `lastCheckedAt` sau | Trạng thái mới |
|---|---|---|---|---|
| `tariff` (`data/tax.json`) | `2026-11-12` | Rà `47` văn bản mới trong `plhq-registry.json` (`NGUON_A`): `0` Nghị định sửa thuế MFN/FTA theo dòng 8 số; `3316/QĐ-BCT` (không rà soát CBPG nhôm TQ) và `3334/QĐ-BCT` (khởi xướng điều tra CBPG hạt PET TQ, chưa áp thuế tạm thời) chưa đổi thuế suất/cột `cs`; `417/2026/NĐ-CP` và `437/2026/NĐ-CP` (hiệu lực `01/03/2027`) không sửa biểu thuế. Khoản nợ cũ đối chiếu phụ lục cột `cs` của `31/2026/QĐ-TTg` và `49/2026/TT-BXD` giữ theo dõi riêng. | `2026-12-14` | `OK` |
| `precedents` (`data/precedents.json`) | `2026-11-13` | Rà `data/precedents.json` (`4.914` bản ghi, mới nhất `20/08/2026`), `data/community/tb-tchq/` và sổ `oz-wiki-plhq` bản chụp `14/12/2026` (`2.497` tệp YAML `TB-TCHQ`/`TB-CHQ`, mới nhất `24035/TB-CHQ` ban hành `09/11/2026`, `0` văn bản ban hành sau `13/11/2026`); cổng `customs.gov.vn` yêu cầu đăng nhập và mã xác thực nên giữ theo dõi xuất tay theo thẻ riêng. | `2026-12-14` | `OK` |
| `ktcnLists` (`data/ktcn-regime-2026.json`) | `2026-11-11` | Rà `47` văn bản mới trong `plhq-registry.json` (`NGUON_A`): `0` thông tư danh mục rủi ro trung bình/cao (`37/2026/NĐ-CP`) hay danh mục kiểm tra ATTP/kiểm dịch mới có hiệu lực trong tháng `12/2026`. Các QCVN kỹ thuật (`72, 73, 74, 78/2026/TT-BCT`, `114, 115, 123, 124/2026/VBHN-TT-BNNMT`) không đổi danh mục mã HS rủi ro; `3` thông tư có danh mục mới (`60/2026/TT-BYT` hiệu lực `15/01/2027`, `87/2026/TT-BXD` và `88/2026/TT-BXD` hiệu lực `01/02/2027`) đều `CHUA_CO_HIEU_LUC`. | `2026-12-14` | `OK` |
| `vatReduction` (`174/2025/NĐ-CP`) | `2026-12-13` | Giữ nguyên theo mốc soát `2026-12-13` (chờ văn bản gia hạn trước `31/12/2026`). | `2026-12-13` | `EXPIRING` |
| `mfnTemporaryFuel` (`43/2026/NQ-CP`) | `2026-12-13` | Giữ nguyên theo mốc soát `2026-12-13` (chờ văn bản gia hạn trước `31/12/2026`). | `2026-12-13` | `EXPIRING` |

Kết quả `GET /api/health` sau cập nhật: `dataStatus = "fresh"`, `0` nguồn `DUE`, `0` nguồn `EXPIRED`, `2` nguồn `EXPIRING` (`vatReduction`, `mfnTemporaryFuel`).

## 2. Diễn tập chuyển giao ngày `01/01/2027` (`+07:00`) với đồng hồ giả lập (`0` sửa dữ liệu thật)

Đo với `globalThis.Date` giả lập tại 3 mốc:
- **Trước mốc (`T_TRUOC`):** `2026-12-31T16:59:59.000Z` (`23:59:59+07:00` ngày `31/12/2026`)
- **Sau mốc (`T_SAU`):** `2026-12-31T17:00:01.000Z` (`00:00:01+07:00` ngày `01/01/2027`)
- **Sáng ngày mới (`T_SANG`):** `2027-01-01T02:00:00.000Z` (`09:00:00+07:00` ngày `01/01/2027`) — kết quả khớp tuyệt đối `10/10` mã với `T_SAU`.

### Bảng đo `10` mã HS 8 số đại diện (`GET /api/tax?hs=...&origin=CN` và `/api/classify` -> `dossier.declarationOptions[].thue`)

| Mã HS | Nhóm | `/api/tax` trước (`23:59:59` `31/12`) | `/api/tax` sau (`00:00:01` `01/01/2027`) | `/api/classify` (`declarationOptions.thue` nhánh thường / chốt sớm) | Tự quay về hay còn mức cũ |
|---|---|---|---|---|---|
| `39269099` | GTGT `8/10` | `mfn=12`, `vatReduction.rate=8` (`eligible=true`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | `mfn=12`, `vatReduction.rate=10` (`eligible=false`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | Trước & sau đều `mfn="12"`, `vat="8/10"` (không đổi) | `vatReduction.rate` tự về `10`; `taxVat`, `canCu.vat`, `classify.thue.vat` còn `"8/10"` |
| `85044090` | GTGT `8/10` | `mfn=0`, `vatReduction.rate=8` (`eligible=true`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | `mfn=0`, `vatReduction.rate=10` (`eligible=false`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | Trước & sau đều `mfn="0"`, `vat="8/10"` (không đổi) | `vatReduction.rate` tự về `10`; `taxVat`, `canCu.vat`, `classify.thue.vat` còn `"8/10"` |
| `96162000` | GTGT `8/10` | `mfn=25`, `vatReduction.rate=8` (`eligible=true`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | `mfn=25`, `vatReduction.rate=10` (`eligible=false`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | Trước & sau đều `mfn="25"`, `vat="8/10"` (không đổi) | `vatReduction.rate` tự về `10`; `taxVat`, `canCu.vat`, `classify.thue.vat` còn `"8/10"` |
| `94054290` | GTGT `8/10` | `mfn=10`, `vatReduction.rate=8` (`eligible=true`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | `mfn=10`, `vatReduction.rate=10` (`eligible=false`), `taxVat="8/10"`, `canCu.vat="NĐ 174... muc=8/10"` | Trước & sau đều `mfn="10"`, `vat="8/10"` (không đổi) | `vatReduction.rate` tự về `10`; `taxVat`, `canCu.vat`, `classify.thue.vat` còn `"8/10"` |
| `04041011` | GTGT `5/8/10` | `mfn=0`, `vatReduction.rate=5` (`eligible=true`), `taxVat="5/8/10"`, `canCu.vat="NĐ 174... muc=5/8/10"` | `mfn=0`, `vatReduction.rate=10` (`eligible=false`, `alternateRate=5`), `taxVat="5/8/10"`, `canCu.vat="NĐ 174... muc=5/8/10"` | Trước & sau đều `mfn="0"`, `vat="5/8/10"` (không đổi) | `vatReduction.rate` tự về `10`; `taxVat`, `canCu.vat`, `classify.thue.vat` còn `"5/8/10"` |
| `27101221` | Xăng dầu (`NĐ 72`) | `mfnBase=10`, `mfnTemporary.rate=0`, `vatReduction.rate=8` | `mfnBase=10`, `mfnTemporary=khong co`, `mfnTemporaryNote.status="HET_HAN"`, `vatReduction.rate=10` | Trước & sau đều `mfn="10"`, `vat="8/10"` | `mfnTemporary` tự hết sạch về nền `10`; `vatReduction.rate` về `10`; `taxVat`/`classify.thue` còn chuỗi tĩnh |
| `27101971` | Xăng dầu (`NĐ 72`) | `mfnBase=7`, `mfnTemporary.rate=0`, `vatReduction.rate=8` | `mfnBase=7`, `mfnTemporary=khong co`, `mfnTemporaryNote.status="HET_HAN"`, `vatReduction.rate=10` | Trước & sau đều `mfn="7"`, `vat="8/10"` | `mfnTemporary` tự hết sạch về nền `7`; `vatReduction.rate` về `10`; `taxVat`/`classify.thue` còn chuỗi tĩnh |
| `27090020` | Xăng dầu (`NĐ 72`, VAT `10/8`) | `mfnBase=3`, `mfnTemporary.rate=0`, `vatReduction.rate=10` (`eligible=false`), `canCu.vat="Luật Thuế GTGT"` | `mfnBase=3`, `mfnTemporary=khong co`, `mfnTemporaryNote.status="HET_HAN"`, `vatReduction.rate=10` (`eligible=false`) | Trước & sau đều `mfn="3"`, `vat="10/8"` | `mfnTemporary` tự hết sạch về nền `3`; GTGT giữ nguyên `10` (dòng loại trừ) |
| `27101920` | Nguyên liệu (`NQ 25`) | `mfnBase=5`, `mfnTemporary.rate=0`, `vatReduction.rate=8` | `mfnBase=5`, `mfnTemporary=khong co`, `mfnTemporaryNote.status="HET_HAN"`, `vatReduction.rate=10` | Trước & sau đều `mfn="5"`, `vat="8/10"` | `mfnTemporary` tự hết sạch về nền `5`; `vatReduction.rate` về `10`; `taxVat`/`classify.thue` còn chuỗi tĩnh |
| `27111900` | LPG (`NQ 25`) | `mfnBase=5`, `mfnTemporary.rate=0`, `vatReduction.rate=8` | `mfnBase=5`, `mfnTemporary=khong co`, `mfnTemporaryNote.status="HET_HAN"`, `vatReduction.rate=10` | Trước & sau đều `mfn="5"`, `vat="8/10"` | `mfnTemporary` tự hết sạch về nền `5`; `vatReduction.rate` về `10`; `taxVat`/`classify.thue` còn chuỗi tĩnh |

## 3. Bốn vị trí mã nguồn vẫn giữ chuỗi thuế cũ (báo `gd-hs-code-api` ra phiếu sửa riêng, không sửa trong `#3058`)

1. `lib/tax-mapper.js` (dòng `451` trong `mapTaxRecord`, dòng `502` trong `mapSearchResult`) và `lib/tax-lookup.js` (dòng `144` trong `tomTatThueDongCon`): gán `taxVat: record.vat` (`"8/10"` hoặc `"5/8/10"`) từ `data/tax.json` nên sau `01/01/2027` trường `taxVat` vẫn mang chuỗi `"8/10"` trong khi `vatReduction.rate` đã chuyển thành `"10"`.
2. `lib/tax-lookup.js` (dòng `75`, hàm `dungCanCuThue`): kiểm tĩnh `String(thue.vat).includes('8/10')` không theo ngày hiện tại, nên từ `01/01/2027` trường `canCu.vat` vẫn ghi `NĐ 174/2025/NĐ-CP (giảm 8 phần trăm cho đến 31/12/2026)` với `muc: "8/10"`.
3. `lib/declaration-options.js` (dòng `101`, hàm `taxOf` phục vụ `/api/classify` -> `dossier.declarationOptions[].thue`): gán `vat: t.taxVat ?? null` (giữ chuỗi `"8/10"` / `"5/8/10"` sau `01/01/2027` thay vì đọc `t.vatReduction?.rate`) và gán `mfn: t.taxNkPreferential ?? null` (không phản ánh `t.mfnTemporary?.rate` khi còn hạn).
4. `lib/engine-loop.js` (dòng `2748`, nhánh chốt sớm từ điển `daChotSomTrade` của `/api/classify`): gán tĩnh `thue: { mfn: row.mfn ?? null, ..., vat: row.vat ?? null }` trực tiếp từ `data/tax.json`, không đi qua `vatReductionOf` hay `mfnTemporaryOf`.

## 4. Phân công theo dõi văn bản gia hạn từ `14/12/2026` tới `31/12/2026`

- **Người chịu trách nhiệm theo dõi:** Trạm `mac-agy` phối hợp luồng tự động hằng ngày `.github/workflows/plhq-sync.yml` và kiểm tra hằng tuần `.github/workflows/data-freshness.yml`.
- **Lịch soát định kỳ:** Các ngày **`20/12/2026`**, **`25/12/2026`**, **`29/12/2026`** và chốt cuối trước **`18:00` giờ Việt Nam ngày `31/12/2026`** trên `congbao.chinhphu.vn`, `vanban.chinhphu.vn` và `data/plhq-registry.json`; hậu kiểm thực tế trên `hs-kb.uythacnhapkhau.com` vào sáng **`01/01/2027`**.
- **Quy tắc xử lý khi có văn bản gia hạn:** Nếu có Nghị quyết/Nghị định mới cho `vatReduction` hoặc `mfnTemporaryFuel`, mở PR dữ liệu riêng cập nhật `data/thue-tam-thoi.json` và `validUntil` trong `data/data-freshness.json`; nếu đến hết `31/12/2026` chưa có văn bản mới thì giữ nguyên `validUntil: "2026-12-31"` để API tự báo `EXPIRED` / `HET_HAN`.
