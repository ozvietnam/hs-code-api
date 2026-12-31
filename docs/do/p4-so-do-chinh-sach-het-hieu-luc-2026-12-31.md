# Số đo P4: mã HS và tệp dữ liệu còn dẫn văn bản hết hiệu lực (`2026-12-31 → 2027-01-01`)

> Thẻ nguồn: **`#3229`** (mục **`P4`** lộ trình `28/12/2026` trong `PR #3453`).  
> Mốc đo: **`origin/main @ e7dc4cd0f`**, sổ `data/plhq-registry.json` bản **`2026-12-26`** (`3.700` văn bản), tổng biểu **`11.871`** mã HS.  
> Công cụ tái lập: `node scripts/ra-soat-cs-hieu-luc.mjs --ngay=2026-12-31 --so-sanh=2027-01-01 --top=0` (`0` LLM, `0` mạng, `0` dữ liệu riêng tư).  
> Tầng đầu ra khách gọi đúng chữ ký `lib/tax-mapper.js` (`giuDongHetHan(hsListings)`, `matchPolicyByName`, `kdtvSoatBang`, `{ hs, choNguoiDoc: true }`) ở mức mã HS trong biểu thuế (chưa truyền `productNameVi`/`purposeVi` của từng lượt khách).

## 1. Bảng tổng hợp trước / sau giao thừa Việt Nam (`00:00:01+07:00`)

| Tầng kiểm | `2026-12-31` | `2027-01-01` | Chênh lệch | Ghi chú |
|---|---:|---:|---:|---|
| **`data/tax.json` (`cs` thô) — dòng toàn bộ VB hết hiệu lực** | `1.730 / 11.871` (`3.252` cặp, `18` dòng riêng) | `1.902 / 11.871` (`3.479` cặp, `21` dòng riêng) | `+172` mã (`+227` cặp) | Thêm `11/2018/TT-BTTTT` (`186` cặp) và `173/2018/TT-BQP` (`41` cặp) |
| **`data/tax.json` (`cs` thô) — dòng dẫn VB hết một phần** | `5.642 / 11.871` | `5.642 / 11.871` | `0` | Gồm `42/2019/TT-BCT`, `08/2023/TT-BCT`, `01/2024/TT-BNNPTNT`, `1182/QĐ-BCT`... |
| **Đầu ra khách (`classifyPolicy`) — hạ xuống `INFO` (`CS_VB_HET_HIEU_LUC`)** | `21 / 11.871` | `21 / 11.871` | `0` | Chỉ còn `69/2018/NĐ-CP` (các VB cũ khác đã có bảng `listings` sống thay thế) |
| **Đầu ra khách — giữ `NOTICE` nhắc căn cứ cũ (`CS_CAN_CU_DA_THAY`)** | `319 / 11.871` | `319 / 11.871` | `0` | Gồm `1182/QĐ-BCT`→`33/2026` (`170` mã), `2711/QĐ-BKHCN`→`36/2026` (`133`), `9981/QĐ-BCA` (`11` mã/`22` cặp), `6266/QĐ-BCA` (`16`) |
| **Đầu ra khách — `BLOCKING`/`NOTICE` (ngoài `CS_CAN_CU_DA_THAY`) dẫn VB hết hiệu lực có VB thay** | `0 / 11.871` | `1 / 11.871` | `+1` mã | Mã **`84433240`** (`NOTICE` `LISTING_CAM_NHAP_KHAU`): ánh xạ cũ `84433249` từ `11/2018/TT-BTTTT`, `63/2026/TT-BKHCN` không liệt kê mã này |
| **Đầu ra khách — `BLOCKING`/`NOTICE` dẫn VB hết hiệu lực chưa có VB thay** | `0 / 11.871` | `41 / 11.871` | `+41` mã | **`173/2018/TT-BQP`** (`41` mã `BLOCKING`, kèm `34` mã có dòng `NOTICE` `LISTING_CAM_NHAP_KHAU`) — cố ý giữ theo `#3325` |
| **Đầu ra khách — `non-INFO` dẫn VB hết một phần** | `5.085 / 11.871` | `5.085 / 11.871` | `0` | Nhiều nhất: `01/2024/TT-BNNPTNT` `BLOCKING` (`1.600` mã / `3.719` cặp), `08/2023/TT-BCT` `NOTICE` (`1.948` mã / `3.566` cặp, chờ **`PR #3442`**), `42/2019/TT-BCT` `NOTICE` (`2.015` mã) |
| **`data/policy-procedures.json` (`17` mục) — trích dẫn hiện hành hết hạn** | `0 / 17` | `1 / 17` | `+1` | `cam-nhap-khau` lấy ví dụ `173/2018/TT-BQP`; `12` mục nhắc lịch sử |
| **`data/ktcn-regime-2026.json` (`16` danh mục, kiểm trường `code`)** | `0 / 16` | `0 / 16` | `0` | Bỏ qua `replaces` / `noteVi` / `superseded` |
| **`data/legal-docs.json` (`113` VB) — lệch trạng thái so với sổ tay** | `0 / 113` | `2 / 113` | `+2` | `11/2018/TT-BTTTT` và `173/2018/TT-BQP` còn ghi `ACTIVE` |

## 2. Chi tiết dữ liệu thô `data/tax.json` (`cs`) — toàn bộ VB hết hiệu lực tại `2027-01-01`

| Văn bản hết hiệu lực | Cặp mã–dòng | Ngày hết hiệu lực | Văn bản thay thế (theo sổ tay) |
|---|---:|---|---|
| `12/2022/TT-BGTVT` | `2.183` | `2026-07-01` | `49/2026/TT-BXD` |
| `62/2024/TT-BGTVT` | `1.315` | `2026-07-01` | `49/2026/TT-BXD` |
| `23/2019/QĐ-TTg` | `749` | `2026-08-14` | `31/2026/QĐ-TTg` |
| `11/2018/TT-BTTTT` | `186` | `2027-01-01` | `63/2026/TT-BKHCN` |
| `01/2021/TT-BLĐTBXH` | `123` | `2026-07-28` | `16/2026/TT-BNV` |
| `10/2024/TT-BXD` | `80` | `2026-07-01` | `41/2026/TT-BXD` |
| `29/2025/TT-BKHCN` | `62` | `2026-07-01` | `36/2026/TT-BKHCN` |
| `173/2018/TT-BQP` | `41` | `2027-01-01` | Chưa có VB thay thế |
| `04/2021/TT-BXD` | `34` | `2026-06-01` | `11/2026/TT-BXD` |
| `69/2018/NĐ-CP` | `21` | `2026-09-05` | `292/2026/NĐ-CP` |

*(Ghi chú: cột "Cặp mã–dòng" đếm theo từng dòng `cs`; ví dụ `12/2022/TT-BGTVT` có `2.183` cặp trên `1.315` mã vì `868` mã cùng mang **2 dòng trước thông quan** — `"Chứng nhận chất lượng ATKT và BVMT trước TQ (12/2022/TT-BGTVT và 62/2024/TT-BGTVT)"` và `"HHNK phải chứng nhận trước khi thông quan (12/2022/TT-BGTVT PL1)"` — cộng `447` mã ở dòng sau thông quan: `868 × 2 + 447 = 2.183`.)*

## 3. Đầu mối tiếp nối

1. **Hạn `01/01/2027` (`PR #3442`, `PR #3454`):** Sau khi QT gộp `#3442` (phụ lục đã bãi bỏ của `08/2023/TT-BCT`) và `#3454` (`52/2026/TT-BNNMT`), chạy lại `node scripts/ra-soat-cs-hieu-luc.mjs --ngay=2027-01-01 --json` để chốt số đo sau gộp.
2. **Mã `84433240` (`11/2018/TT-BTTTT` → `63/2026/TT-BKHCN`):** từ `2027-01-01`, máy nhắc chuyên viên kiểm lại vì bảng cũ ánh xạ mã AHTN cũ `84433249 → 84433240` mà bảng mới `63/2026/TT-BKHCN` không liệt kê mã này.
3. **Lệch ở `data/legal-docs.json` (`2` VB tại `01/01/2027`):** `11/2018/TT-BTTTT` (thay bởi `63/2026/TT-BKHCN`) và `173/2018/TT-BQP` (chưa có VB thay) cần cập nhật sau khi đồng bộ sổ văn bản (cầu `#3449` đang chờ `#3440`).
4. **Liên kho `oz-wiki-plhq` (`origin/main` ngày `2026-12-31`):** `tools/kiem-tra.mjs` báo `5` lỗi vì `het_hieu_luc_tu: '2026-12-31'` trên `11-2018-tt-btttt`, `173-2018-tt-bqp`, `174-2025-nd-cp`, `204-2025-qh15`, `43-2026-nq-cp` (trên `hs-code-api`, các văn bản này được quy ước còn hiệu lực trọn ngày `31/12/2026` và hết hiệu lực từ `2027-01-01`).
