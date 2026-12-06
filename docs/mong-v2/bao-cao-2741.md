# Báo cáo điều tra & sửa #2741 — Dữ liệu luật bậc 4 (`stt 24, 34, 46, 9`), cửa vào `9102` (`stt 29`) và nút `:tdN`

- **Người thực hiện:** `gpu-nha-agy` (Mũi 3)
- **Nhánh làm việc:** `agy/gpu-nha-agy-2741-du-lieu-luat-bac-4` (tách từ `origin/main` `7d6d8749f`)
- **Thẻ liên quan:** `ozvietnam/hs-code-api#2741`

---

## 1. Tóm tắt kết quả thực hiện

1. **Dữ liệu gốc `data/luat-goc/` của cả 4 ca (`24, 34, 46, 9`) đều đúng nguyên văn và đúng cạnh nghĩa**, nên không sửa bậy vào `data/luat-goc/`.
2. **Đã sửa 2 điểm thuộc phạm vi sở hữu được duyệt trong `lib/tri-thuc/`:**
   - `lib/tri-thuc/loai-tru.js:114` (`chuGiaiDich`): sửa `veMinh` từ khớp theo đầu chương `bieu:${p.chuong}` thành `den === 'bieu:' + p.chuong || String(den).startsWith('bieu:' + p.nhom)` -> xử lý dứt điểm ca **`stt 24` (`6802`)**, loại bỏ `chuong:25:cg:2:f#1` (`6801`) và `chuong:25:cg:2:f#3` (`6803`), chỉ giữ `chuong:25:cg:2:f#2` (`6802`).
   - `lib/tri-thuc/kiem-vet.js`: hỗ trợ nút tiêu đề quốc gia dạng `bieu:<4..8 số>(:td\d+)+` (`phanTichNut`), chặn `:td` ở bước đầu (`THIEU_BAC_4`), kiểm tra tồn tại (`KHONG_CO_NUT` với `:td999`), kiểm tra liền mạch cả theo đầu mã số lẫn chuỗi `:td` con, giữ nguyên `nutBiBoQua(truoc, m)` khi xuống dòng mã số sâu hơn.
3. **Ca `stt 29` (`9102`)** đã có sẵn trên `origin/main` qua PR `#2732` (`111dc48af`: `thi-truong:t91:0018#vòng đeo tay thông minh`).
4. **Ba ca còn lại (`1404`, `8108`, `2309`)** nằm ở `goi-bac.js`, `phai-doc.js` và `engine-da-huong.js` (ngoài phạm vi sở hữu tệp của Mũi 3) — ghi rõ đối chiếu dưới đây.

---

## 2. Bảng trước → sau cho `6802` (`stt 24`) và nút tiêu đề `:tdN`

### 2a. `stt 24` (`6802`) — `lib/tri-thuc/loai-tru.js:114` (`chuGiaiDich`)

| Phép gọi | Trước (`origin/main` `7d6d8749f`) | Sau (nhánh hiện tại) |
|---|---|---|
| `LT.chuGiaiDich('chuong:25', '6802').nguoc` | `["chuong:25:cg:2:f#1", "chuong:25:cg:2:f#2", "chuong:25:cg:2:f#3"]` | `["chuong:25:cg:2:f#2"]` |
| `goiBac({ ungVien: ['6802'] })` (`HS_GOI_BAC_DU` tắt) — `chuGiaiDich[den="chuong:25"].cau` | `chuong:25:cg:2`, `chuong:25:cg:2:f#1`, `chuong:25:cg:2:f#2`, `chuong:25:cg:2:f#3` | `chuong:25:cg:2`, `chuong:25:cg:2:f#2` |
| `goiBac({ ungVien: ['6802'] })` (`HS_GOI_BAC_DU=on`) — `chuGiaiDich[den="chuong:25"].cau` | `chuong:25:cg:2`, `chuong:25:cg:2:f#1`, `chuong:25:cg:2:f#2`, `chuong:25:cg:2:f#3` | `chuong:25:cg:2`, `chuong:25:cg:2:f#2` |

### 2b. Hỗ trợ nút tiêu đề quốc gia `:tdN` — `lib/tri-thuc/kiem-vet.js`

| Kịch bản kiểm tra `kiemVet` | Trước (`origin/main` `7d6d8749f`) | Sau (nhánh hiện tại) |
|---|---|---|
| `bieu:8481` → `bieu:848180` → `bieu:848180:td6` → `bieu:84818099` | Đỏ ở bước 3 (`bieu:848180:td6`): `CHON_KHONG_PHAI_NUT_BIEU`, bước 4 `KHONG_LIEN_MACH` | **Đạt** (`dat: true`, `sai: 0`, mọi bước `duongDi.ok: true`, `nutBiBoQua('848180', '84818099') = []`) |
| `bieu:8481` → `bieu:848180` → `bieu:848180:td6` → `bieu:848180:td6:td6` → `bieu:84818099` | Đỏ ở bước 3 & 4 (`CHON_KHONG_PHAI_NUT_BIEU`) | **Đạt** (`dat: true`, mọi bước `duongDi.ok: true`) |
| `bieu:8481` → `bieu:848180` → `bieu:848180:td999` (không tồn tại) | `CHON_KHONG_PHAI_NUT_BIEU` | Bị chặn bằng `KHONG_CO_NUT` |
| Bước đầu là `bieu:8481:td1` hoặc `bieu:848180:td6` | `CHON_KHONG_PHAI_NUT_BIEU` | Bị chặn bằng `THIEU_BAC_4` |
| Nhảy ngang `:td` (`bieu:848180:td6` → `bieu:848180:td5`) | `CHON_KHONG_PHAI_NUT_BIEU` | Bị chặn bằng `KHONG_LIEN_MACH` (`nutTruoc: "bieu:848180:td6"`) |

---

## 3. Giải trình minh bạch cho `1404`, `8108`, `2309` và `9102`

| stt | Nhóm | Câu luật liên quan (id) | Trạng thái trong `goiBac` (`HS_GOI_BAC_DU` tắt / bật) | Bằng chứng trong `data/luat-goc/` & nguyên nhân ngoài phạm vi Mũi 3 |
|---|---|---|---|---|
| **34** | `1404` | `nhom:1404:ct:1` | Nằm ở `phaiDoc[buoc="CHU_GIAI_NHOM"].muc` (tắt: `cauDau`; bật: `nguyenVan`); **không** nằm trong `soatLoaiTru` hay `LOAI_TRU_RA`. | **Đúng 100% ở `data/`.** `nghia-canh/nhom.jsonl` có `0` cạnh từ `nhom:1404:ct:1`. Lỗi thuộc `lib/engine-da-huong.js` (PR `#2738`) cho phép LLM lấy mọi `id` trong JSON gói làm `ket: "loai"`. |
| **46** | `8108` | `bieu:8108`, `nhom:8108:ct:1..6`, `chuong:81:kq:2`, `phan:XV:cg:2:ket#2` | **Tắt:** `phaiDoc[0]` (`CHU_GIAI_NHOM`) rỗng `cauDau: ""` cho `ct:1..6`; `soatLoaiTru` chỉ có `phan:XV`. **Bật (`#2742`/`#2743`):** `soatLoaiTru` có `phan:XV` + `nhom:8108` (`ct:1,3,5` nguyên văn), `phaiDoc` có `ct:2,4,6` nguyên văn; `chuong:81:kq:2` ở `phaiDocConLai.CHU_GIAI_CHUONG: 9`. | **Đúng theo chuẩn M-33 ở `data/`.** `nhom.jsonl:12647-12652` đủ `ct:1..6`; `chuong.jsonl:2909-2917` đủ `kq:1..9`; `phan.jsonl:393` + `nghia-canh/phan.jsonl:601-602` gán `PHAN_VE -> chuong:82, 83` đúng `trongNguon()`. Các điểm code còn lại (`m.cauDau || m.trich` khi tắt cờ, `PHAN_VE`/`CHU_GIAI_CHUONG` trong `goi-bac.js`, siết `luaChon` ở `engine-da-huong.js`) nằm ngoài tệp được phép sửa của Mũi 3. |
| **9** | `2309` | `nhom:2309:ct:41`, `nhom:2309:ct:47` | **Tắt:** `phaiDoc.LOAI_TRU_RA` có `ct:42..45,48,50,51,43,47,49`, thiếu `ct:41`. **Bật:** `soatLoaiTru[goc="nhom:2309"]` có `ct:42..51`, vẫn thiếu `ct:41` (`"Nhóm này không bao gồm:"`). | **Đúng 100% ở `data/`.** `nhom.jsonl:1987, 1993` đã có `ct:41` và `"cha": "nhom:2309:ct:41"`; `cau/nhom.jsonl:2834` đã ghim `"dan": "nhom:2309:ct:41#1"`; `nghia-canh/nhom.jsonl:872` có `ct:47#1 -> chuong:29`. Lỗi thuộc `lib/tri-thuc/goi-bac.js:196-205` (`cauDanTren` chỉ cắt `:[^:]+$`), `lib/tri-thuc/loai-tru.js:73` và `lib/do-thi/phai-doc.js`. |

### `stt 29` (`9102`) — `timTriThuc` trước → sau
- **Trước PR `#2732`** (trên `d9eda36d9`): `timTriThuc("Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, có chức năng xem giờ, kết nối điện thoại")` trả `thucThe: []`.
- **Sau PR `#2732` (`111dc48af`, đã có sẵn trên `origin/main` `7d6d8749f`):**
  - `timTriThuc("Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, có chức năng xem giờ, kết nối điện thoại")` trả `thucThe[0].id = "thi-truong:t91:0018#vòng đeo tay thông minh"` (`kieuKhop: "NAM_TRONG_CAU"`, `thuoc: ["bieu:8517", "bieu:9102", "bieu:9101"]`, `chot: null`).
  - `timTriThuc("Vòng đeo tay thông minh")` trả `hoiKhach.bac = 4`, `hoiKhach.ungVien = ["bieu:8517", "bieu:9102", "bieu:9101"]`.
