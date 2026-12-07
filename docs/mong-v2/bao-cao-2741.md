# Báo cáo điều tra & sửa #2741 — Dữ liệu luật bậc 4 (`stt 24, 34, 46, 9`), cửa vào `9102` (`stt 29`)

- **Người thực hiện:** `gpu-nha-agy` (Mũi 3)
- **Nhánh làm việc:** `agy/gpu-nha-agy-2741-du-lieu-luat-bac-4` (đã hợp nhất `origin/main` `640d4a52e`)
- **Thẻ liên quan:** `ozvietnam/hs-code-api#2741`

---

## 1. Tóm tắt kết quả thực hiện & trạng thái hiện tại trên `origin/main`

1. **Dữ liệu gốc `data/luat-goc/` của cả 4 ca (`24, 34, 46, 9`) đều đúng nguyên văn và đúng cạnh nghĩa**, nên không sửa vào `data/luat-goc/`.
2. **Các phần đã được gộp sẵn lên `origin/main` (`640d4a52e`):**
   - **PR `#2765` (`031fef6a1`):** đã mở hỗ trợ nút tiêu đề quốc gia `:tdN` trong `lib/tri-thuc/kiem-vet.js` (cùng gói đủ bậc 6-8 và cổng chứng minh loại trừ anh em). Vì vậy PR `#2752` giữ nguyên `lib/tri-thuc/kiem-vet.js` của `origin/main` và bỏ phần sửa `:tdN` cũ.
   - **PR `#2766` (`00caafe2b`):** đã nối `chaCua` từ `luat-goc` vào `cauDanTren` để giữ câu dẫn cha cho ca **`stt 9` (`2309`)**.
   - **PR `#2732` (`111dc48af`):** đã có sẵn `thi-truong:t91:0018#vòng đeo tay thông minh` cho ca **`stt 29` (`9102`)**.
3. **Phần duy nhất còn lại trong PR `#2752`:**
   - `lib/tri-thuc/loai-tru.js:114` (`chuGiaiDich`): sửa `veMinh` từ khớp theo đầu chương `bieu:${p.chuong}` thành `den === 'bieu:' + p.chuong || String(den).startsWith('bieu:' + p.nhom)` -> xử lý dứt điểm ca **`stt 24` (`6802`)**, loại bỏ `chuong:25:cg:2:f#1` (`6801`) và `chuong:25:cg:2:f#3` (`6803`), chỉ giữ `chuong:25:cg:2:f#2` (`6802`).
   - `scripts/test-tri-thuc-kiem-vet.mjs`: giữ nguyên toàn bộ kiểm thử `:tdN` và loại trừ anh em từ `origin/main`, bổ sung ca kiểm chứng `chuGiaiDich` nhóm `6802` (`stt 24`).
4. **Hai ca còn lại (`1404`, `8108`)** thuộc phạm vi `goi-bac.js`, `phai-doc.js` và `engine-da-huong.js` (ngoài phạm vi sở hữu tệp của Mũi 3) — giữ nguyên đối chiếu ở mục 3.

---

## 2. Bảng trước → sau cho `6802` (`stt 24`) — `lib/tri-thuc/loai-tru.js:114` (`chuGiaiDich`)

| Phép gọi | Trước (`origin/main`) | Sau (nhánh hiện tại) |
|---|---|---|
| `LT.chuGiaiDich('chuong:25', '6802').nguoc` | `["chuong:25:cg:2:f#1", "chuong:25:cg:2:f#2", "chuong:25:cg:2:f#3"]` | `["chuong:25:cg:2:f#2"]` |
| `goiBac({ ungVien: ['6802'] })` (`HS_GOI_BAC_DU` tắt) — `chuGiaiDich[den="chuong:25"].cau` | `chuong:25:cg:2`, `chuong:25:cg:2:f#1`, `chuong:25:cg:2:f#2`, `chuong:25:cg:2:f#3` | `chuong:25:cg:2`, `chuong:25:cg:2:f#2` |
| `goiBac({ ungVien: ['6802'] })` (`HS_GOI_BAC_DU=on`) — `chuGiaiDich[den="chuong:25"].cau` | `chuong:25:cg:2`, `chuong:25:cg:2:f#1`, `chuong:25:cg:2:f#2`, `chuong:25:cg:2:f#3` | `chuong:25:cg:2`, `chuong:25:cg:2:f#2` |

---

## 3. Giải trình minh bạch cho `1404`, `8108`, `2309` và `9102`

| stt | Nhóm | Câu luật liên quan (id) | Trạng thái trong `goiBac` (`HS_GOI_BAC_DU` tắt / bật) | Bằng chứng trong `data/luat-goc/` & hiện trạng ngoài phạm vi Mũi 3 |
|---|---|---|---|---|
| **34** | `1404` | `nhom:1404:ct:1` | Nằm ở `phaiDoc[buoc="CHU_GIAI_NHOM"].muc` (tắt: `cauDau`; bật: `nguyenVan`); **không** nằm trong `soatLoaiTru` hay `LOAI_TRU_RA`. | **Đúng toàn bộ ở `data/`.** `nghia-canh/nhom.jsonl` có `0` cạnh từ `nhom:1404:ct:1`. Lỗi thuộc `lib/engine-da-huong.js` (PR `#2738`) cho phép LLM lấy mọi `id` trong JSON gói làm `ket: "loai"`. |
| **46** | `8108` | `bieu:8108`, `nhom:8108:ct:1..6`, `chuong:81:kq:2`, `phan:XV:cg:2:ket#2` | **Tắt:** `phaiDoc[0]` (`CHU_GIAI_NHOM`) rỗng `cauDau: ""` cho `ct:1..6`; `soatLoaiTru` chỉ có `phan:XV`. **Bật (`#2742`/`#2743`):** `soatLoaiTru` có `phan:XV` + `nhom:8108` (`ct:1,3,5` nguyên văn), `phaiDoc` có `ct:2,4,6` nguyên văn; `chuong:81:kq:2` ở `phaiDocConLai.CHU_GIAI_CHUONG: 9`. | **Đúng theo chuẩn M-33 ở `data/`.** `nhom.jsonl:12647-12652` đủ `ct:1..6`; `chuong.jsonl:2909-2917` đủ `kq:1..9`; `phan.jsonl:393` + `nghia-canh/phan.jsonl:601-602` gán `PHAN_VE -> chuong:82, 83` đúng `trongNguon()`. Các điểm code còn lại (`m.cauDau || m.trich` khi tắt cờ, `PHAN_VE`/`CHU_GIAI_CHUONG` trong `goi-bac.js`, siết `luaChon` ở `engine-da-huong.js`) nằm ngoài tệp được phép sửa của Mũi 3. |
| **9** | `2309` | `nhom:2309:ct:41`, `nhom:2309:ct:47` | Đã được **PR `#2766` (`00caafe2b`)** xử lý bằng nối `chaCua` từ `luat-goc` vào `cauDanTren`. | **Đúng toàn bộ ở `data/`** và đã được vá trên `origin/main` qua `#2766`. |

### `stt 29` (`9102`) — `timTriThuc` trước → sau
- **Trước PR `#2732`** (trên `d9eda36d9`): `timTriThuc("Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, có chức năng xem giờ, kết nối điện thoại")` trả `thucThe: []`.
- **Sau PR `#2732` (`111dc48af`, đã có sẵn trên `origin/main` `7d6d8749f`):**
  - `timTriThuc("Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, có chức năng xem giờ, kết nối điện thoại")` trả `thucThe[0].id = "thi-truong:t91:0018#vòng đeo tay thông minh"` (`kieuKhop: "NAM_TRONG_CAU"`, `thuoc: ["bieu:8517", "bieu:9102", "bieu:9101"]`, `chot: null`).
  - `timTriThuc("Vòng đeo tay thông minh")` trả `hoiKhach.bac = 4`, `hoiKhach.ungVien = ["bieu:8517", "bieu:9102", "bieu:9101"]`.
