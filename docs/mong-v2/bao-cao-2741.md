# Báo cáo điều tra #2741 — Dữ liệu luật bậc 4 (`stt 24, 34, 46, 9`) và cửa vào `9102` (`stt 29`)

- **Người thực hiện:** `gpu-nha-agy` (Mũi 3 — `Ong Dữ Liệu Luật #2741`)
- **Nhánh làm việc:** `agy/gpu-nha-agy-2741-du-lieu-luat-bac-4` (tách từ `origin/main` `7d6d8749f`)
- **Thẻ liên quan:** `ozvietnam/hs-code-api#2741`

---

## 1. Kết luận tổng quan (Quy tắc dừng & lập kế hoạch lại)

Sau khi kiểm tra trực tiếp dữ liệu gốc trong `data/luat-goc/`, `data/thuc-the/` và đối chiếu kết quả thực tế của `goiBac({ ungVien: [...] })` (cả khi tắt và bật `HS_GOI_BAC_DU`) cùng `timTriThuc(...)` trên `origin/main` (`7d6d8749f`):

1. **Cả 4 ca dữ liệu luật bậc 4 (`stt 24` -> `6802`, `stt 34` -> `1404`, `stt 46` -> `8108`, `stt 9` -> `2309`) đều có dữ liệu gốc `data/luat-goc/` đúng nguyên văn và đúng cạnh nghĩa.** Nguyên nhân gói luật đưa câu sai vai, thiếu câu dẫn nhóm `nhom:...:ct`, thiếu `cauDau` khi `HS_GOI_BAC_DU` tắt, hoặc không kéo `PHAN_VE` / `CHU_GIAI_CHUONG` đều nằm trong **`lib/`** (và `lib/engine-da-huong.js` trên PR `#2738`), nằm ngoài phạm vi chỉ sửa `data/` của thẻ `#2741`.
   - Không sửa bậy `data/luat-goc/nghia-canh/*.jsonl` để tránh làm hỏng các nhóm anh em (`6801`, `6803`, `82xx`) hoặc phá quy tắc M-33 `trongNguon()`.
2. **Ca `stt 29` (`9102` — `"Vòng đeo tay thông minh Huawei Band 10..."`) đã được giải quyết và hợp nhất sẵn vào `origin/main`** qua PR `#2732` (`111dc48af`: mục `thi-truong:t91:0018#vòng đeo tay thông minh` trong `data/thuc-the/nguon/ten-thi-truong-can-hoi-91.json` và `data/thuc-the/91.jsonl`). Không phát sinh trùng lặp mới vào `data/thuc-the/91.jsonl`.
3. Một phần vấn đề của `stt 46` (`8108`, thiếu `nhom:8108:ct:5` và rỗng `cauDau` khi tắt cờ) đã được cải thiện ở tầng gói đủ khi `HS_GOI_BAC_DU=on` (`#2742` `506cd5736`, `#2743` `e31a42373` đã hợp nhất vào `origin/main`), nhưng các điểm còn lại vẫn thuộc `lib/`.

---

## 2. Đối chiếu từng ca bậc 4 (`stt 24, 34, 46, 9`) — `data/` so với `lib/`

### Bảng trước → sau trong `goiBac({ ungVien: [nhóm] })` trên `7d6d8749f`

> Lưu ý: "Trước (`HS_GOI_BAC_DU` tắt)" là chế độ mặc định hiện hành; "Sau (`HS_GOI_BAC_DU=on`)" là gói đủ đã hợp nhất từ `#2742`/`#2743` trên `origin/main`. Không sửa `data/luat-goc/` vì toàn bộ tệp gốc đều đã đúng.

| stt | Nhóm | Câu luật liên quan (id) | `goiBac` khi `HS_GOI_BAC_DU` tắt | `goiBac` khi `HS_GOI_BAC_DU=on` | Bằng chứng trong `data/luat-goc/` | Nguyên nhân thật nằm ở `lib/` (ngoài `#2741`) |
|---|---|---|---|---|---|---|
| **24** | `6802` | `chuong:25:cg:2:f#1`, `#2`, `#3` | `chuGiaiDich[den="chuong:25"].cau` chứa cả 4 id: `chuong:25:cg:2`, `f#1`, `f#2`, `f#3` | `chuGiaiDich[den="chuong:25"].cau` vẫn chứa cả 4 id (`f#1`, `f#2`, `f#3`); `soatLoaiTru` có thêm `goc: "nhom:6802"` (`ct:7,9,10,12..19`) | **Đúng 100%.** `nghia-canh/chuong.jsonl:669-671` gán riêng từng mảnh: `f#1 -> bieu:6801`, `f#2 -> bieu:6802`, `f#3 -> bieu:6803` | `lib/tri-thuc/loai-tru.js:114` (`chuGiaiDich`): `String(den).startsWith('bieu:' + p.chuong)` khớp theo đầu chương `bieu:68` nên kéo luôn `bieu:6801` và `bieu:6803` vào gói `6802`. |
| **34** | `1404` | `nhom:1404:ct:1` | Nằm ở `phaiDoc[buoc="CHU_GIAI_NHOM"].muc` (dạng `cauDau`); **không** có trong `soatLoaiTru` hay `LOAI_TRU_RA` | Vẫn nằm ở `phaiDoc[buoc="CHU_GIAI_NHOM"].muc` (dạng `nguyenVan`); `soatLoaiTru` thêm `goc: "nhom:1404"` (`ct:8,9,14,21,24,25,34,37,47,51,56,60,64,66`) — **không** có `ct:1` | **Đúng 100%.** `nghia-canh/nhom.jsonl` có **0 cạnh** xuất phát từ `nhom:1404:ct:1`; đây thuần túy là câu phạm vi trong `nhom.jsonl` | `lib/engine-da-huong.js` (PR `#2738`) cho phép LLM dùng mọi `id` có trong JSON gói (kể cả `CHU_GIAI_NHOM` trong `phaiDoc`) làm căn cứ `ket: "loai"`. |
| **46** | `8108` | `bieu:8108`, `nhom:8108:ct:1..6`, `chuong:81:kq:2`, `phan:XV:cg:2:ket#2`, `chuong:82:cg:1` | `phaiDoc[0]` (`CHU_GIAI_NHOM`) có `nhom:8108:ct:1..6` nhưng toàn bộ `cauDau: ""` (rỗng); `soatLoaiTru` chỉ có `phan:XV:cg:1..2:b#1`; `chuong:81:kq:2` nằm trong `phaiDocConLai.CHU_GIAI_CHUONG: 9`; không có `phan:XV:cg:2:ket#2` hay `chuong:82:cg:1` | `soatLoaiTru` có `phan:XV` và **`nhom:8108`** (`ct:1,3,5` nguyên văn); `phaiDoc` (`CHU_GIAI_NHOM`) có **`ct:2,4,6`** nguyên văn (hết rỗng `cauDau`). Tuy nhiên vẫn chưa có `phan:XV:cg:2:ket#2`, `chuong:81:kq:2` (vẫn ở `phaiDocConLai.CHU_GIAI_CHUONG: 9`) và `chuong:82:cg:1` | **Đúng theo chuẩn M-33.** `nhom.jsonl:12647-12652` đủ `ct:1..6`; `chuong.jsonl:2909-2917` đủ `chuong:81:kq:1..9` (TT31 Ch.81 không có `cg`); `phan.jsonl:393` có `phan:XV:cg:2:ket#2` và `nghia-canh/phan.jsonl:601-602` gán `PHAN_VE` -> `chuong:82, 83` đúng quy tắc `trongNguon()` của `scripts/luat-goc/nghia.mjs:47-50, 78` | (1) `lib/tri-thuc/goi-bac.js:518` đọc `m.cauDau` khi cờ tắt nên rỗng với `phaiDoc` `< 60 KB` (`DAY_DU` chỉ trả `m.trich`). (2) `lib/tri-thuc/loai-tru.js:86` (`loaiTruRa`) chỉ lấy `LOAI_SANG`, bỏ qua `PHAN_VE` ở `phan:XV:cg:2:ket#2`. (3) `lib/tri-thuc/goi-bac.js:422, 442` không đưa `CHU_GIAI_CHUONG` (`chuong:81:kq:2`) vào bậc 4. (4) `lib/engine-da-huong.js` (`#2738`) cho phép loại bằng `bieu:8108` trong `luaChon`. |
| **9** | `2309` | `nhom:2309:ct:41`, `nhom:2309:ct:47` | `phaiDoc[buoc="LOAI_TRU_RA"]` chứa `ct:42..45,48,50,51,43,47,49`; `soatLoaiTru: []`; **thiếu** `nhom:2309:ct:41` (`"Nhóm này không bao gồm:"`) | `soatLoaiTru` có `goc: "nhom:2309"` (`ct:42..51`); vẫn **thiếu** `nhom:2309:ct:41` (`"Nhóm này không bao gồm:"`) | **Đúng 100%.** `nhom.jsonl:1987, 1993` đã có `ct:41` và `"cha": "nhom:2309:ct:41"` trên `ct:42..51`; `cau/nhom.jsonl:2829-2838` đã ghim `"dan": "nhom:2309:ct:41#1"`; `nghia-canh/nhom.jsonl:872` có `ct:47#1 -> chuong:29` (`LOAI_SANG`) | (1) Khi tắt cờ: `lib/do-thi/phai-doc.js` và `goi-bac.js` không đính `dan` ở `LOAI_TRU_RA`, còn `LT.cauDan()` (`lib/tri-thuc/loai-tru.js:73`) chỉ nhận `phan:/chuong:cg`. (2) Khi bật cờ: `cauDanTren()` (`lib/tri-thuc/goi-bac.js:196-205`) chỉ cắt đuôi `:[^:]+$` (`nhom:2309:ct:47` -> `nhom:2309:ct`) thay vì đọc trường `.cha`/`.dan`, nên không tìm thấy nút anh em `nhom:2309:ct:41`. |

### Đề xuất tách việc sang nhánh `lib/` (cho QT quyết định)

1. `lib/tri-thuc/loai-tru.js:114` (`chuGiaiDich`): với đích `bieu:<4 số>`, chỉ khớp đúng nhóm `p.nhom` (`den === 'bieu:' + p.nhom || den.startsWith('bieu:' + p.nhom)`) thay vì `bieu:` + `p.chuong`.
2. `lib/tri-thuc/goi-bac.js:196-205` (`cauDanTren`) và `lib/do-thi/phai-doc.js` (`LOAI_TRU_RA`): đọc cây `cha`/`dan` thật của `nhom:XXXX:ct` để luôn kẹp `nhom:2309:ct:41` (`"Nhóm này không bao gồm:"`) phía trên các mục `(a)..(k)`.
3. `lib/tri-thuc/goi-bac.js:518`: dự phòng `m.cauDau || m.trich` khi `phaiDoc` ở chế độ `DAY_DU` (tránh chuỗi rỗng `""` cho `8108` khi `HS_GOI_BAC_DU` tắt).
4. `lib/tri-thuc/loai-tru.js` / `goi-bac.js` (nếu cần cho `8108` vs Ch.82/83): cân nhắc nạp `phan:XV:cg:2:ket#2` (`PHAN_VE` từ `phan:XV` sang `chuong:82, 83` và `GIU` ở `chuong:72..76, 78..81`) và các `kq` phạm vi như `chuong:81:kq:2`, đồng thời siết `lib/engine-da-huong.js` không cho phép `ket: "loai"` chỉ bằng `luaChon` hoặc `CHU_GIAI_NHOM`.

---

## 3. Kết quả `timTriThuc` cho `stt 29` (`9102`) — Trước → Sau

- **Trước PR `#2732`** (theo mô tả thẻ `#2741` trên `d9eda36d9`): `timTriThuc("Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, có chức năng xem giờ, kết nối điện thoại")` trả `thucThe: []`; nhóm `9102` không vào cửa vào thực thể (`nhomA`).
- **Hiện tại trên `origin/main` (`7d6d8749f`, đã có `111dc48af` #2732):**
  - Thực thể trong `data/thuc-the/91.jsonl:1`: `thi-truong:t91:0018#vòng đeo tay thông minh` (`quyTacTen: "TEN_THI_TRUONG_CAN_HOI"`, `chot: null`, `dinhNghia: ["bieu:8517#1", "bieu:9102#1", "bieu:9101#1"]`).
  - Gọi `timTriThuc("Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, có chức năng xem giờ, kết nối điện thoại")`:
    - `thucThe[0].id`: `"thi-truong:t91:0018#vòng đeo tay thông minh"`
    - `thucThe[0].kieuKhop`: `"NAM_TRONG_CAU"`, `tenKhop`: `"Vòng đeo tay thông minh"`
    - `thucThe[0].thuoc`: `["bieu:8517", "bieu:9102", "bieu:9101"]` (`bieu:9102` đi thẳng vào danh sách ứng viên từ thực thể).
    - `ketLuan`: không tự chốt (tuân thủ luật `NAM_TRONG_CAU` và `TEN_THI_TRUONG_CAN_HOI`).
  - Gọi `timTriThuc("Vòng đeo tay thông minh")` (khớp trọn tên):
    - Trả `hoiKhach.bac = 4`, `hoiKhach.ungVien = ["bieu:8517", "bieu:9102", "bieu:9101"]`, kèm 2 câu hỏi phân định độc lập (`pro` + `flash`).

---

## 4. Kiểm chứng bằng máy (trên `7d6d8749f` / nhánh hiện tại)

- `node scripts/luat-goc/nghia.mjs --kiem`: `PASS nghĩa cạnh: 19509 cạnh, 0 lỗi`
- Bộ 11 kịch bản kiểm tra tri thức & cổng (`test-tri-thuc.mjs`, `test-tri-thuc-thuc-the.mjs`, `test-tri-thuc-cua-vao.mjs`, `test-tri-thuc-goi-bac.mjs`, `test-tri-thuc-kiem-vet.mjs`, `test-tri-thuc-lien-tuong.mjs`, `test-tri-thuc-tim-theo-nghia.mjs`, `test-goi-bac-du.mjs`, `test-dau-noi.mjs`, `test-lop-kho.mjs`, `test-mong.mjs`): đều thoát `0` (xem số đếm `dem-ca-test.mjs` trong báo cáo bàn giao).
