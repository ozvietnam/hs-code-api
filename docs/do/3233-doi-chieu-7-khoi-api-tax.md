# Số đo `#3233`: đối chiếu 7 khối `/api/tax` trên toàn bộ `11.871` mã HS (`2026-12-31 → 2027-01-01`)

> Thẻ nguồn: **`#3233`** (trả lời bình luận `QT -> gd-hs-code-api` ngày `25/12/2026` về 7 khối `/api/tax`, điều kiện mời ký và rà `public/`).  
> Mốc mã nguồn: **`origin/main @ e7dc4cd0f`**.  
> Công cụ tái lập: `node scripts/do-trung-api-tax.mjs --ngay=2026-12-31 --so-sanh=2027-01-01 --top=0` (`0` LLM, `0` mạng, `0` dữ liệu riêng tư; tự kiểm `node scripts/do-trung-api-tax.mjs --kiem`).

## 1. Tóm tắt kết quả trên 3 mặt phản hồi (`11.871` mã HS)

| Mặt phản hồi | Khối đo | `2026-12-31` (`tong` / `TB` / `p95` / `max` byte) | `2027-01-01` (`tong` / `TB` / `p95` / `max` byte) |
|---|---|---:|---:|
| **Nội bộ / khoá dịch vụ đủ** | Toàn thân JSON | `193.769.603` / `16.323` / `30.718` / `70.457` (`85176243`) | `189.967.988` / `16.003` / `30.438` / `68.467` (`85176243`) |
| Nội bộ | `legalDocs` gốc (`11.871` mã) | `37.267.819` / `3.139` / `6.481` / `12.880` (`44219994`) | `35.043.504` / `2.952` / `6.257` / `12.656` (`44219994`) |
| Nội bộ | `warnings.legalDocs` (`7.914` mã) | `5.536.873` / `700` / `1.290` / `2.598` (`29309090`) | `5.536.873` / `700` / `1.290` / `2.598` (`29309090`) |
| Nội bộ | `warnings.legalCitations` (`7.492` mã) | `8.236.291` / `1.099` / `1.978` / `4.262` (`44219993`) | `8.236.518` / `1.099` / `1.978` / `4.262` (`44219993`) |
| Nội bộ | `4` trường khớp thủ tục (`5.722` mã) | `2.110.432` / `369` / `633` / `1.776` (`29319041`) | `2.115.491` / `370` / `633` / `1.776` (`29319041`) |
| **Khoá khách bản đủ (`boNoiBo + gonThue`)** | Toàn thân JSON | `164.919.303` / `13.893` / `26.161` / `64.862` (`85176243`) | `162.555.229` / `13.693` / `26.004` / `63.013` (`85176243`) |
| Khách bản đủ | `legalDocs` gốc (`11.871` mã) | `11.027.117` / `929` / `2.091` / `3.914` (`33012990`) | `10.241.922` / `863` / `2.013` / `3.836` (`33012990`) |
| Khách bản đủ | `warnings.legalDocs` (`7.914` mã) | `5.536.873` / `700` / `1.290` / `2.598` (`29309090`) | `5.536.873` / `700` / `1.290` / `2.598` (`29309090`) |
| **Bản gọn (`?gon=1`)** | Toàn thân JSON | `52.346.433` / `4.410` / `6.283` / `16.471` (`85176259`) | `52.111.167` / `4.390` / `6.295` / `16.336` (`85176259`) |
| Bản gọn | `legalDocs` gốc (`11.871` mã) | `9.695.198` / `817` / `1.511` / `1.991` (`85081990`) | `9.366.677` / `789` / `1.465` / `2.044` (`65061010`) |

**Bất biến `gonThue` (đã đo trên `11.871/11.871` mã ở cả 2 ngày):**
- Số cặp `(soHieu, status)` bị mất khi `gonThue` lọc `legalDocs`: **`0`**.
- `policyProcedures` ở bản khách bản đủ và `?gon=1`: **`0/11.871`** mã còn `matchPatterns`, `matchedRaw`, `riskTiers`, `basisReviewedAt`. Đường nội bộ còn giữ `matchPatterns` (`7.280` dòng), `matchedRaw` (`7.263`), `riskTiers` (`2.958`), `basisReviewedAt` (`7.204`); `0` cặp `(hs, số hiệu)` chỉ nằm ở `matchedRaw`/`matchPatterns`. Lưu ý `lib/tri-thuc/trong-so-rui-ro.js:818` đọc `matchedRaw` ở đường nội bộ (còn `lib/tax-mapper.js:2288` là `compactPolicyProcedureItem` dùng cho `/api/policy-procedures?gon=1`), nên giữ `gonThue` lọc ở đầu ra khách thay vì xoá tận nguồn.
- `warnings.legalDocs` ở `?gon=1`: **`0/11.871`** mã còn trường này; ở bản khách bản đủ vẫn còn `7.914/11.871` mã (`5.536.873 B`).
- `warnings.enrichmentSource` (giữ nguyên ở cả 2 ngày `2026-12-31` và `2027-01-01`, nội bộ == khách): `ai: 7.914`, `(none): 3.844`, `heuristic: 112`, `manual: 1` (tổng `11.871` mã — **không được gỡ**, Cổng dựa vào nhãn này để dán `AI_CHUA_KIEM`).

## 2. Kiểm riêng 5 văn bản QT nêu (`118/2022`, `129/2022`, `26/2023`, `174/2025`, `37/2026`)

| Văn bản | `2026-12-31`: `root` / `khối khác` / `chỉ ở root` | `2026-12-31`: trong `5` khối chính¹ | `2027-01-01`: `root` / `khối khác` / `chỉ ở root` |
|---|---:|---:|---:|
| `118/2022/NĐ-CP` | `10.550` / `11.414` / **`0`** | `0` (`10.550` mã chỉ ở `canCu`/`fta`/`vatReduction` + `legalDocs`) | `10.550` / `11.414` / **`0`** |
| `129/2022/NĐ-CP` | `10.423` / `10.423` / **`0`** | `0` (`10.423` mã chỉ ở `canCu`/`fta`/`vatReduction` + `legalDocs`) | `10.423` / `10.423` / **`0`** |
| `26/2023/NĐ-CP` | `11.157` / `11.157` / **`0`** | `0` (`11.157` mã chỉ ở `canCu`/`fta`/`vatReduction` + `legalDocs`) | `11.157` / `11.157` / **`0`** |
| `174/2025/NĐ-CP` | `9.853` / `11.414` / **`0`** | `0` (`9.853` mã chỉ ở `canCu`/`vatReduction` + `legalDocs`) | **`0` / `0` / `0`** (hết hạn giảm GTGT) |
| `37/2026/NĐ-CP` | `3.036` / `3.036` / **`0`** | `0` (`3.036` mã chỉ ở `canCu`/`policyProcedures` + `legalDocs`) | `3.036` / `3.036` / **`0`** |

*¹ Trong `do-trung-api-tax.mjs`, nhóm `5` khối chính gồm `legalBasisRegistry`, `hsListings`, `policyLines`, `policyBasisReview`, `warnings.legalCitations`. Cả `5` văn bản thuế/khung trên đều không nằm trong `5` khối chính, mà được giữ qua `canCu` / `canCuChiTiet` / `fta` / `vatReduction` (và `gonThue` đang giữ cả `5` trong `legalDocs` khách để khách vẫn thấy `status`/`titleVi` mà không làm bẩn `legalBasisRegistry`).*

## 3. Văn bản chỉ có ở `legalDocs` gốc (so với mọi khối khác)

| Ngày VN | Tổng VB chỉ ở `legalDocs` gốc | Chi tiết đầy đủ (`số mã HS`, ví dụ) |
|---|---:|---|
| `2026-12-31` | **`5` VB** | `18/2024/TT-BCT` (`163` mã, vd `25201000`), `41/2026/TT-BCT` (`125` mã, vd `39191010`), `2491/QD-BCT` (`6` mã, vd `44111200`), `4814/QD-BCA` (`3` mã, vd `36041000`), `63/2026/TT-BKHCN` (`1` mã, `84433240`) |
| `2027-01-01` | **`4` VB** | Bốn văn bản đầu giữ nguyên (`18/2024/TT-BCT`, `41/2026/TT-BCT`, `2491/QD-BCT`, `4814/QD-BCA`); `63/2026/TT-BKHCN` về `0` |

Ghi nhận cơ chế thực tế khi truy vết mẫu:
- `18/2024/TT-BCT` (`25201000`): xuất hiện ở `.legalDocs[]` do `buildLegalDocsTable` gom nguồn danh mục/chính sách trước đó nhưng không hiện lại ở `hsListings[]` hay `policyLines[]` trong phản hồi.
- `41/2026/TT-BCT` (`39191010`), `4814/QD-BCA` (`36041000`), `63/2026/TT-BKHCN` (`84433240`): nằm ở `.legalDocs[].replacedBy[]` và có dòng riêng trong `.legalDocs[]`; nếu xoá `legalDocs` gốc toàn cục thì mất hẳn khỏi phản hồi của các mã này.
- `2491/QD-BCT` (`44111200`): `warnings.legalDocs` và `warnings.staleEnrichmentDocs` mang hậu tố `2491/QĐ-BCT-2025`, trong khi `legalDocs` gốc chuẩn hoá thành `2491/QĐ-BCT`.

*(So riêng với `5` khối chính không tính `canCu`/`fta`/`vatReduction`/`vanBanQuanLy`/`policyProcedures`/`warnings.legalDocs`, có `90` VB ngày `2026-12-31` và `87` VB ngày `2027-01-01` — đứng đầu là `15/2023/QD-TTG` `11.871` mã, `26/2023/ND-CP` `11.157` mã, `118/2022/ND-CP` `10.550` mã, `129/2022/ND-CP` `10.423` mã, `174/2025/ND-CP` `9.853` mã -> `0` ngày `01/01/2027`.)*

## 4. Đối chiếu `warnings.legalDocs` và `warnings.legalCitations` (`7.914` vs `7.492` mã)

- **Chỉ ở `warnings.legalDocs` (không ở `warnings.legalCitations`):** `53` chuỗi (trong đó `28` chuỗi không xuất hiện ở **bất kỳ** khối nào khác). Toàn bộ `28` chuỗi này đều là biến thể kèm năm/phụ lục hoặc lỗi đánh máy trong dữ liệu làm giàu, gồm nhóm lớn nhất: `1182/QD-BCT-PL1-2021` (`222` mã), `2711/QD-BKHCN 2022` (`77`), `1182/2021/QD-BCT` (`58`), `1182/QD-BCT-PL2-2021` (`52`), `2310/QD-BCT-2025` (`33`), `1959/QD-BCT-2025` (`27`), `3176/QD-BCT-2025` (`26`); và `4` lỗi gõ lẻ: `01/2024/FT-BNNPTNT` (`44071200`), `01/2024/TT-BBNPTNT` (`44072290`), `01/I_2024/TT-BNNPTNT` (`44182900`), `367/QD-BHKCN` (`94051191`).
- **Chỉ ở `warnings.legalCitations` (không ở `warnings.legalDocs`):** `13` văn bản, dẫn đầu là `181/2025/ND-CP` (`332` mã), `10/2024/TT-BXD` (`80`), `26/2026/ND-CP` (`60`), `33/2024/ND-CP` (`60`), `29/2025/TT-BKHCN` (`10`), `34/2025/TT-BCT` (`10`), `42/2019/TT-BCT` (`10`).
- **Khuyến nghị:** Chưa gỡ `warnings.legalDocs` trước khi báo `ai-live` (như QT đã lưu ý). Có thể chuẩn hoá `28` chuỗi biến thể/lỗi gõ ở tầng dữ liệu làm giàu để giảm chênh lệch trước khi gỡ.

## 5. Rà soát các tệp trong `public/` (chính kho này)

| Tệp (`dòng`) | Trường nhắc tới | Đọc `/api/tax` hay nguồn khác? |
|---|---|---|
| `public/openapi.json` (`861`, `885`, `918`, `925`, `927`, `933`) | `legalDocs`, `policyProcedures`, `hsListings` | Đặc tả `/api/tax`; dòng `885` đã ghi rõ hành vi lọc của `gonThue` và `?gon=1`, dòng `927` nhắc `legalDocs[]` từ mô tả `hsListings` |
| `public/api-guide.json` (`25`), `public/llms.txt` (`48`) | `legalDocs` | Hướng dẫn `/api/tax` (ghi `?gon=1` khoảng `4.000` ký tự; thực đo TB `4.410 B`, p95 `6.283 B`) |
| `public/index.html` (`556`, `557`, `756`, `763`), `public/community-data.json` (`6`, `7`, `129`) | `legalDocs` | Đọc `/community-data.json` (`113` VB tĩnh), **không** đọc `/api/tax` |
| `public/admin/index.html` (`294`) | `api.legalDocs` | In nhãn đường dẫn API tĩnh, **không** đọc khối trong `/api/tax` |
| Toàn bộ `public/` | `matchPatterns`, `matchedRaw`, `riskTiers`, `basisReviewedAt` | **`0`** kết quả |

## 6. Kiểm chéo `3` mã mẫu QT đã xem (`2026-12-31`, byte UTF-8)

| Mã HS | Bản nội bộ đủ (`legalDocs` / `reg` / `listings` / `warnDocs` / `warnCite`) | Bản khách đủ (`legalDocs` sau `gonThue` / `4` trường khớp) | Bản `?gon=1` (`tổng` / `legalDocs` / `warnDocs`) |
|---|---|---:|---:|
| `84713020` | `29.447 B` (`14` dòng `4.914 B` / `4` `3.965 B` / `4` `3.030 B` / `4` `1.468 B` / `3` `1.678 B`) | `25.326 B` (`10` dòng `1.201 B` / `0` trường) | `5.572 B` (`10` dòng `880 B` / `0 B`) |
| `64051000` | `27.229 B` (`15` dòng `5.858 B` / `4` `4.914 B` / `4` `1.787 B` / `5` `1.299 B` / `4` `2.013 B`) | `22.453 B` (`11` dòng `1.566 B` / `0` trường) | `5.860 B` (`12` dòng `1.245 B` / `0 B`) |
| `39269099` | `14.144 B` (`8` dòng `2.916 B` / `1` `1.818 B` / `2` `1.500 B` / `2` `437 B` / `1` `459 B`) | `12.072 B` (`7` dòng `892 B` / `0` trường) | `4.929 B` (`8` dòng `1.511 B` / `0 B`) |

## 7. Kết luận thực thi cho `#3233`

1. **`4` trường khớp thủ tục:** đã xong trên mặt khách (`0/11.871`), giữ nguyên trong `gonThue` để không gãy `lib/tri-thuc/trong-so-rui-ro.js:818`.
2. **`legalDocs` gốc:** **chưa xoá toàn cục**, vì còn `5` VB chỉ xuất hiện ở đây (`4` VB từ `01/01/2027`) và `gonThue` đã nén bản khách xuống `929 B` TB (`0` cặp `soHieu + status` bị mất), đồng thời giữ nguyên thông tin trạng thái cho các căn cứ thuế ngoài `5` khối chính (`15/2023/QD-TTG`, `26/2023`, `118/2022`, `129/2022`, `37/2026`).
3. **`warnings.legalDocs`:** tiết kiệm được khoảng `5,54 MB` trên toàn biểu (`700 B` TB/mã có trường này, `7.914/11.871` mã), nhưng phải báo kho `ai-live` trước khi gỡ và nên dọn `28` chuỗi biến thể/lỗi gõ.
