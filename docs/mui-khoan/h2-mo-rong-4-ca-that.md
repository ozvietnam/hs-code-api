# Mũi khoan H2 mở rộng: 4 ca ngoài mẫu sạch qua ba cửa Móng v2

- **Người thực hiện:** `gpu-nha-agy`
- **Ngày quan sát:** 06/12/2026 *(vừa chạy kiểm chứng đối chiếu lại toàn bộ `4` ca ngày 07/12/2026 trên `origin/main` `0de0d7aa4` sau khi `#2765` và `#2766` đã gộp)*
- **Nguyên tắc dữ liệu sạch:** Toàn bộ `4` ca dưới đây là mô tả sản phẩm kỹ thuật sạch do kỹ sư tự dựng đại diện cho `4` lớp bài toán phổ biến của `ERP` (hệ thống hoạch định nguồn lực doanh nghiệp), tuyệt đối không trích từ tờ khai hay tên khách hàng thật.
- **Phương pháp:** Chạy trực tiếp bằng `Node` (không gọi `LLM` (mô hình ngôn ngữ lớn), không sửa mã nguồn sản phẩm) qua đúng ba cửa lõi tri thức trên `0de0d7aa4`:
  1. Cửa A (`tim_ma_hs` chế độ `tri_thuc`): `lib/tri-thuc/cua-vao-cong.js` → `timTriThuc`
  2. Cửa B (`goi_bac` / `tra_cay_hs`): `lib/tri-thuc/goi-bac.js` → `goiBac` so sánh **cả `HS_GOI_BAC_DU` (TẮT vs BẬT ở cả bậc 4 và bậc 6–8 theo `#2765`)** và **`HS_GOI_BAC_LIEN_TUONG` (TẮT vs BẬT)**, kèm kiểm chứng trực tiếp `lienTuongTuCum` (`lib/tri-thuc/lien-tuong.js`)
  3. Cửa C (`kiem_vet` / `kiem_trich_luat`): `lib/tri-thuc/kiem-vet.js` → `kiemVet` (đã có cổng `BO_QUA_BAC` cho `:tdN` và cổng `THIEU_LOAI_TRU_ANH_EM` cho dòng `"Loại khác"` sau `#2765`)
- **Quy ước số đo:** Dùng số đếm trực tiếp và kích thước `byte` (đơn vị dung lượng dữ liệu) theo bậc thang `ADR-0004`, không dùng ký tự phần trăm. Mọi thuật ngữ tiếng Anh được mở ngoặc giải thích bằng tiếng Việt.

---

## Tổng hợp nhanh 4 ca khoan mở rộng (`origin/main` `0de0d7aa4`)

| Ca | Lớp bài toán | Đầu vào | Cửa A (`timTriThuc`) | Cửa B (`goiBac`: `8 KB` vs `HS_GOI_BAC_DU=on`, `HS_GOI_BAC_LIEN_TUONG` TẮT vs BẬT) | Cửa C (`kiemVet`) & Kết luận theo `ADR-0004` |
|---|---|---|---|---|---|
| **Ca 1** | Tiếng Việt đủ dữ kiện | `"Máy hút bụi gia dụng có động cơ điện gắn liền công suất 1200W, dung tích chứa bụi 3 lít"` | `4.177 B`, `3` thực thể, `10` câu; `thucThe[0]` là `bieu:85081910` (bẫy `"gia dụng"`), bị `M-87` chặn tự chốt | Bậc 4 (`8508,8509`): `8.121 B` vs **`20.307 B`**; Bậc 6 (`8508`): `8.147 B` vs **`12.804 B`**; Bậc 7 (`85081`): `8.015 B` vs **`17.693 B`**. `HS_GOI_BAC_LIEN_TUONG`: `0 B` khác biệt (`lienTuongTuCum` trả `[]`) | Sập bẫy nếu trích `chuong:85:cg:1:a` (`sai: 1`, `THIEU_TRICH_LOAI_TRU`, `892 B`); dùng `phan:XVI:cg:1:a` → **`dat: true, sai: 0`** (`953 B`, `tong: 5`), chốt **`8508.11.00`** |
| **Ca 2** | Tiếng Trung → hiểu hàng `E→A` | Thô: `"电动手持角磨机 850W 125mm"` → `E→A`: `"Máy mài góc cầm tay có động cơ điện gắn liền, công suất 850 W, đường kính đá mài 125 mm"` | Thô: `725 B`, `0` thực thể, kích hoạt đúng **Hướng E** (`dinhDanh: ['电动手持角磨机']`). Sau `E→A`: `5.337 B`, `3` thực thể, `10` câu (`8205`, `8460`, `6804`) | Bậc 4 (`8467,8460`): `8.048 B` vs **`18.884 B`**; Bậc 6 (`8467`): `8.178 B` vs **`9.933 B`**; Bậc 7 (`84672`): `8.084 B` vs **`11.619 B`**. `HS_GOI_BAC_LIEN_TUONG`: `0 B` khác biệt (`lienTuongTuCum` trả `[]`) | Sau `#2765`, nếu không trích `846721` và `846722` vào bước `"Loại khác"` (`846729` và `84672900`) bị chặn **`sai: 2` (`THIEU_LOAI_TRU_ANH_EM`)**; trích đủ anh em → **`dat: true, sai: 0`** (`1.223 B`, `tong: 9`), chốt **`8467.29.00`** |
| **Ca 3** | Bộ phận Phần XVI chạm Chú giải 2 Phần XVI | `"Trục khuỷu bằng thép dùng riêng cho động cơ đốt trong piston của tổ máy phát điện cố định"` | `7.906 B`, `5` thực thể (`9031`, `8501`, `84099126/37/46`), `10` câu (`bieu:8483#1` ở vị trí thứ `9`) | Bậc 4 (`8483,8409`): `8.106 B` vs **`16.996 B`** (**vẫn thiếu `phan:XVI:cg:2:a`** ở cả `2` chế độ); Bậc 6 (`8483`): `8.120 B` vs **`16.165 B`**; Bậc 7–8 (`848310`): `8.117 B` vs **`10.338 B`**; nhánh `:td1` **đã mở** (`8.051 B` vs `12.773 B`) | Nếu thiếu `3` anh em (`84831010/102/103`) dưới `84831090` bị chặn **`sai: 1` (`THIEU_LOAI_TRU_ANH_EM`)**; trích đủ anh em → **`dat: true, sai: 0`** (`1.076 B`, `tong: 8`), chốt **`8483.10.90`**; nhánh `:td1` đối chứng đạt `dat: true, sai: 0` (`1.178 B`, `tong: 7`) |
| **Ca 4** | Ca thiếu dữ kiện thật phải dừng hỏi | `"Máy biến áp"` | `7.982 B`, `5` thực thể (`2710`, `3827`, `85041000`, `85042111`), `6` câu; **`hoiKhach` dừng đúng bậc `6`** (`ungVien: ['bieu:8504']`) | Bậc 4 (`8504`): `7.624 B` vs **`14.995 B`**; Bậc 6 (`8504`): `8.155 B` *(cả `2` `diemMoHo` bị đẩy vào `diemMoHoConLai`)* vs **`20.271 B`** *(giữ trọn `dmh:8504:1` và `dmh:8504:2`)*; Dưới `85043`: `8.185 B` vs **`12.663 B`**. `HS_GOI_BAC_LIEN_TUONG` vẫn `0 B` khác biệt | **`dat: true, sai: 0`** (`595 B`, `tong: 2`) ở vết bậc 4 `bieu:8504`, **DỪNG HỎI** ở bậc 6 (loại điện môi và công suất `kVA`) |

---

## 1. Ca 1: Tên tiếng Việt đủ dữ kiện — `"Máy hút bụi gia dụng có động cơ điện gắn liền công suất 1200W, dung tích chứa bụi 3 lít"` (`8508.11.00`)

### 1.1 Quan sát ở Cửa A (`timTriThuc`, `4.177` `byte`)

- `ketLuan`: `null`, `hoiKhach`: `null`, `dinhDanh`: `null`.
- `thucThe` (`3` mục, mọi mục đều `kieuKhop: "NAM_TRONG_CAU"`):
  1. `bieu:85081910#loại phù hợp dùng cho mục đích gia dụng` (`lopKhop: "BO_TRO"`, `tenKhop: "Máy hút bụi gia dụng"`, `chot: null`).
  2. `thi-truong:t85:1702#động cơ điện` (`thuoc: ['bieu:8501']`, `chot: null`).
  3. `thi-truong:t85:0650#động cơ` (`thuoc: ['bieu:8501']`, `chot: null`).
- `cau` (`10` mục, đều `kieuKhop: "CUM_CON"`): `bieu:8509#1` (`"gia dụng có động cơ điện"`), `bieu:8510#1` (`"có động cơ điện gắn liền"`), `bieu:8508#1` (`"Máy hút bụi"`), cùng một số câu nhiễu khớp từ kỹ thuật (`chuong:71:cg:3:k#1` `"chứa bụi"`, `bieu:73110091#1` `"3 lít"`, `bieu:8408905#1` `"công suất"`).
- **Ý nghĩa bảo vệ của luật `M-87`:** Cụm `"Máy hút bụi gia dụng"` kéo thực thể `bieu:85081910` lên đầu bảng `thucThe[0]`. Nếu chốt vội theo chữ `"gia dụng"`, hàng `1.200 W` + `3 lít` sẽ bị áp sai sang `8508.19.10` (dòng `"Loại khác"` chỉ dành cho máy có công suất `> 1.500 W` hoặc sức chứa `> 20 lít`). Nhờ `M-87` chặn `NAM_TRONG_CAU`, Cửa A trả về `ketLuan: null` để đi đúng bậc `4 → 6 → 8`.

### 1.2 Quan sát ở Cửa B (`goiBac`) — so sánh `8 KB` / `HS_GOI_BAC_DU` và `HS_GOI_BAC_LIEN_TUONG`

| Bậc | Lệnh gọi `goiBac` | `HS_GOI_BAC_LIEN_TUONG=off` | `HS_GOI_BAC_LIEN_TUONG=on` | Ghi nhận thực tế (`8 KB` vs `HS_GOI_BAC_DU=on` trên `0de0d7aa4`) |
|---|---|---:|---:|---|
| 4 số (`8508, 8509`, `8 KB`) | `goiBac({ ungVien: ['8508', '8509'], q })` | `8.121 B` | `8.121 B` | `soatLoaiTru` giữ `18` mục `phan:XVI` và `7` mục `chuong:85` bị cắt ngắn; `chuGiaiDich` chỉ lọt `phan:XV` (`9` mục) và `chuong:39` (`2` mục), còn `8` đích trong `chuGiaiDichConLai`; thiếu `nhom:8508` và `nhom:8509`. |
| 4 số (`8508, 8509`, `DU=on`) | `goiBac({ ungVien: ['8508', '8509'], q })` | `20.307 B` | `20.307 B` | Đưa trọn nguyên văn `phan:XVI` (`17`), `chuong:85` (`7`), **`nhom:8508` (`2`)**, **`nhom:8509` (`15` sau `#2766` nối `chaCua`)**, và khép kín `4` khối `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:85:cg:4`, `chuong:83:cg:1`, `phan:XV:cg:5`). `phanBiet` đưa `4` cạnh (`C5`, `C16`, `C8`) tách rõ `85.08` với `85.09`. |
| 6 số (`nut: '8508'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '8508', q })` | `8.147 B` / `12.804 B` | `8.147 B` / `12.804 B` | Đưa `3` nhánh cùng cấp: `bieu:85081`, `bieu:850860`, `bieu:850870`, kèm `diemMoHo: ['dmh:8508:03']`. Khi bật `DU=on` bậc 6–8 (`#2765`), gói tăng lên `12.804 B` để giữ nguyên văn `diemMoHo`, `dieuKien` và kéo thêm `chuGiaiDanChieu: ['chuong:85:cg:1:d']`. |
| 7–8 số (`nut: '85081'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '85081', q })` | `8.015 B` / `17.693 B` | `8.015 B` / `17.693 B` | Đưa `2` nhánh 2 gạch: `bieu:850811` (`<= 1.500 W`, `<= 20 lít`) và `bieu:850819` (`Loại khác:`). Khi bật `DU=on` (`#2765`), gói `17.693 B` kéo đủ `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:84:cg:1`, `chuong:85:cg:1`, `chuong:83:cg:1`). |

- **Kiểm chứng `HS_GOI_BAC_LIEN_TUONG`:** `lienTuongTuCum(q)` trả `[]` (rỗng) nên `goiBac` ở mọi bậc giống hệt từng `byte` giữa TẮT và BẬT.

### 1.3 Quan sát ở Cửa C (`kiemVet`) và vết từng bậc

| Bậc | Câu luật nguyên văn (`ghim-toa-do`) | Kết luận |
|---|---|---|
| 4 số (Quy tắc 1) | `bieu:8508`: `"Máy hút bụi"` · `phan:XVI:cg:1:a`: `"(a) Băng truyền hoặc băng tải hoặc dây đai, bằng plastic thuộc Chương 39, hoặc bằng cao su lưu hóa (nhóm 40.10)..."` | `bieu:8508` |
| 6 số (Quy tắc 6) | `bieu:85081`: `"- Có động cơ điện gắn liền:"` · `bieu:850811`: `"- - Công suất không quá 1.500 W và có túi hứng bụi hoặc đồ chứa khác với sức chứa không quá 20 lít"` | `bieu:85081` → `bieu:850811` |
| 8 số (Quy tắc 6) | `bieu:85081100`: `"- - Công suất không quá 1.500 W và có túi hứng bụi hoặc đồ chứa khác với sức chứa không quá 20 lít"` (`1200 W <= 1500 W`, `3 lít <= 20 lít`) | **`8508.11.00`** |

- **Lưu ý thực nghiệm ở `kiemVet`:** Khi thử trích `chuong:85:cg:1:a` (mục loại trừ (a) của Chương 85) ở bước bậc 4, `kiemVet` báo **`dat: false, sai: 1` (`THIEU_TRICH_LOAI_TRU`, `892` B)** vì `loaiTruRa('8508')` chỉ gắn cạnh `LOAI_SANG` bắt đầu từ `chuong:85:cg:1:b`, `:c`, `:d#1`, `:e` và `phan:XVI:cg:1:a..q`. Khi đổi sang trích `phan:XVI:cg:1:a`, `kiemVet` đạt **`dat: true, sai: 0`** (`tong: 5`, `kichThuoc: 953` B).

---

## 2. Ca 2: Tên tiếng Trung + bước hiểu hàng `E→A` — `"电动手持角磨机 850W 125mm"` (`8467.29.00`)

### 2.1 Quan sát ở Cửa A: Trước và sau quy đổi `E→A`

1. **Gọi thẳng chuỗi tiếng Trung gốc `"电动手持角磨机 850W 125mm"` (`kichThuoc = 725` `byte`):**
   - `thucThe`: `[]` (`0` thực thể), `cau`: `[]` (`0` câu), `ketLuan`: `null`, `hoiKhach`: `null`.
   - `dauHieuLa` trong `lib/tri-thuc/cua-vao-cong.js` lọc bỏ thông số `850W` và `125mm` (qua biểu thức `RE_KICH_THUOC`), bắt đúng cụm chữ Hán và trả `dinhDanh: { congCu: "dinh_danh_hang", dauHieu: ["电动手持角磨机"] }` kèm `huongDan` yêu cầu gọi `dinh_danh_hang` để hiểu hàng trước khi quay lại Cửa A.
2. **Sau bước `E→A` (quy đổi sang tên bản chất tiếng Việt `"Máy mài góc cầm tay có động cơ điện gắn liền, công suất 850 W, đường kính đá mài 125 mm"`, `kichThuoc = 5.337` `byte`):**
   - `thucThe` (`3` mục, `NAM_TRONG_CAU`, `chot: null`): `thi-truong:t85:1702#động cơ điện` (`bieu:8501`), `thi-truong:t85:0650#động cơ` (`bieu:8501`), `thi-truong:t68:0007#đá mài` (`bieu:6804`, `6805`, `3926`).
   - `cau` (`10` mục `CUM_CON`): `bieu:8510#1` (`"có động cơ điện gắn liền"`), `nhom:8205:ct:29#1` (`"cầm tay có động cơ"`), `bieu:846040#1` (`"Máy mài"`), `bieu:6804#1` (`"đá mài"`), `bieu:8509#1`, `bieu:84604000#1`.
   - Cửa A không ra `84.67` trực tiếp trong `thucThe` nhưng câu `nhom:8205:ct:29#1` (`"cầm tay có động cơ"`) dẫn vào ranh giới `84.67` (dụng cụ cầm tay) vs `84.60` (máy mài cố định).

### 2.2 Quan sát ở Cửa B (`goiBac`)

| Bậc | Lệnh gọi `goiBac` | `HS_GOI_BAC_LIEN_TUONG=off` | `HS_GOI_BAC_LIEN_TUONG=on` | Ghi nhận thực tế (`8 KB` vs `HS_GOI_BAC_DU=on` trên `0de0d7aa4`) |
|---|---|---:|---:|---|
| 4 số (`8467, 8460`, `8 KB`) | `goiBac({ ungVien: ['8467', '8460'], q })` | `8.048 B` | `8.048 B` | Đưa `phanBiet`: `C5:8460>8467` và `C7:8460>8467`; `chuGiaiDich` mới lọt `chuong:68` (`3`) và `chuong:39` (`9`), còn `8` đích trong `chuGiaiDichConLai`; thiếu `nhom:8467` và `nhom:8460`. |
| 4 số (`8467, 8460`, `DU=on`) | `goiBac({ ungVien: ['8467', '8460'], q })` | `18.884 B` | `18.884 B` | Đưa trọn nguyên văn `phan:XVI` (`17`), `chuong:84` (`10`), `nhom:8467` (`12`), `nhom:8460` (`14` sau `#2766`), và `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:83:cg:1`). |
| 6 số (`nut: '8467'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '8467', q })` | `8.178 B` / `9.933 B` | `8.178 B` / `9.933 B` | Đưa `4` nhánh 1 gạch: `84671`, `84672`, `84678`, `84679`, kèm `diemMoHo: ['mh:8467:02']` (`CHƯA ĐỦ DỮ KIỆN`: phân biệt phụ kiện tạm thời `8467` vs gắn bàn/sàn `84.59–84.65`). |
| 7–8 số (`nut: '84672'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '84672', q })` | `8.084 B` / `11.619 B` | `8.084 B` / `11.619 B` | Đưa `3` nhánh 2 gạch: `846721` (`- - Khoan các loại`), `846722` (`- - Cưa`), `846729` (`- - Loại khác`); dưới `846729` chỉ có `1` lá `bieu:84672900`. |

- **Kiểm chứng `HS_GOI_BAC_LIEN_TUONG`:** `lienTuongTuCum(q)` trên chuỗi `E→A` dài trả `[]` nên không tạo khác biệt giữa TẮT và BẬT.

### 2.3 Quan sát ở Cửa C (`kiemVet`) và vết từng bậc (đã cập nhật cổng `THIEU_LOAI_TRU_ANH_EM` của `#2765`)

| Bậc | Câu luật nguyên văn (`ghim-toa-do`) | Kết luận |
|---|---|---|
| 4 số (Quy tắc 1) | `bieu:8467`: `"Dụng cụ cầm tay, hoạt động bằng khí nén, thủy lực hoặc có gắn động cơ dùng điện hoặc không dùng điện"` · `nhom:8467:ct:35`: `"(b) Dụng cụ thuộc Chương 82."` | `bieu:8467` |
| 6 số (Quy tắc 6) | `bieu:84672`: `"- Có động cơ điện gắn liền:"` · `bieu:846729`: `"- - Loại khác"` + **bắt buộc trích anh em bị loại trừ** `bieu:846721` (`"- - Khoan các loại"`) và `bieu:846722` (`"- - Cưa"`) | `bieu:84672` → `bieu:846729` |
| 8 số (Quy tắc 6) | `bieu:84672900`: `"- - Loại khác"` + **bắt buộc trích anh em `phamViTru`** (`bieu:846721`, `bieu:846722`) | **`8467.29.00`** |

- **Kiểm chứng `kiemVet` sau `#2765`:** Cả `bieu:846729` lẫn `bieu:84672900` đều có `loaiKhac: true, phamViTru: ['bieu:846721', 'bieu:846722']`. Nếu đi kiểu cũ (chỉ trích `846729` và `84672900`), `kiemVet` trả **`dat: false, sai: 2`** (`THIEU_LOAI_TRU_ANH_EM`, `1.504` B). Khi trích đủ nguyên văn `bieu:846721` và `bieu:846722` vào cả hai bước này, `kiemVet` đạt **`dat: true, sai: 0`** (`tong: 9` trích nguyên văn, `kichThuoc: 1.223` B).

---

## 3. Ca 3: Bộ phận máy thuộc Phần XVI chạm Chú giải 2 Phần XVI — `"Trục khuỷu bằng thép dùng riêng cho động cơ đốt trong piston của tổ máy phát điện cố định"` (`8483.10.90`)

### 3.1 Quan sát ở Cửa A (`timTriThuc`, `7.906` `byte`)

- `ketLuan`: `null`, `hoiKhach`: `null`.
- `thucThe` (`5` mục, đều `NAM_TRONG_CAU`, `chot: null`):
  1. `nhom:9031:ct:15#trục khuỷu` (`bieu:9031`, `lopKhop: "HUONG_DAN"`).
  2. `thi-truong:t85:0650#động cơ` (`bieu:8501`).
  3–5. `bieu:84099126`, `bieu:84099137`, `bieu:84099146` (piston của nhóm `84.09`).
- `cau` (`10` mục `CUM_CON`): `nhom:8511:ct:1#1` (`"động cơ đốt trong piston"`), `bieu:8511#1`, `bieu:8502#1` (`"tổ máy phát điện"`), ..., và **`bieu:8483#1`** (`"Trục khuỷu"`) đứng ở hạng `9 / 10`.
- **Nhận xét:** Hàng là bộ phận của động cơ đốt trong (`84.07`/`84.08`, bộ phận ở `84.09`), nên Cửa A kéo các dòng `8409.91.*` lên `thucThe`, trong khi đích đúng theo Chú giải 2(a) Phần XVI là **`84.83`** (`bieu:8483#1` nằm ở gần cuối danh sách `cau`).

### 3.2 Quan sát ở Cửa B (`goiBac`) — kiểm chứng lại Chú giải 2 Phần XVI và nhánh `:td1` sau `#2765` + `#2766`

| Bậc | Lệnh gọi `goiBac` | `HS_GOI_BAC_LIEN_TUONG=off` | `HS_GOI_BAC_LIEN_TUONG=on` | Ghi nhận thực tế (`8 KB` vs `HS_GOI_BAC_DU=on` trên `0de0d7aa4`) |
|---|---|---:|---:|---|
| 4 số (`8483, 8409`, `8 KB`) | `goiBac({ ungVien: ['8483', '8409'], q })` | `8.106 B` | `8.106 B` | Đưa `phanBiet`: **`C5:8409>8483:cf1deeeb637d`**, `soatLoaiTru` (`phan:XVI:18`, `chuong:84:12`), `chuGiaiDich` (`phan:XV` `4`). **Không có `phan:XVI:cg:2:a`**. |
| 4 số (`8483, 8409`, `DU=on`) | `goiBac({ ungVien: ['8483', '8409'], q })` | `16.996 B` | `16.996 B` | Bổ sung đủ nguyên văn `nhom:8483` (`18`), `nhom:8409` (`4` sau `#2766`) và `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:83:cg:1`, `phan:XV:cg:5`). **Vẫn không có `phan:XVI:cg:2:a`** trong gói bậc 4 (`hasPhanXviCg2a: false`). |
| 6 số (`nut: '8483'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '8483', q })` | `8.120 B` / `16.165 B` | `8.120 B` / `16.165 B` | Đưa `7` phân nhóm cùng cấp (`848310`..`848390`) và `diemMoHo: ['mh:8483:01']`. Toàn bộ `31` mục `CHU_GIAI_PHAN` (gồm Chú giải 2 Phần XVI) **vẫn nằm trong `phaiDocConLai`** ở cả `8 KB` lẫn `DU=on`. |
| 7–8 số (`nut: '848310'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '848310', q })` | `8.117 B` / `10.338 B` | `8.117 B` / `10.338 B` | Đưa `4` nhánh dưới `848310`: `84831010`, `8483102`, `8483103`, `84831090`, kèm `mh:8483:02` và `mh:8483:03`. |
| Nhánh xe Ch.87 (`nut: '8483102'` & `'bieu:8483102:td1'`) | `goiBac({ nut: '8483102', q })` / `goiBac({ nut: 'bieu:8483102:td1', q })` | `8.128 B` / `8.051 B` | `13.211 B` / `12.773 B` *(DU=on)* | **Đã thông hoàn toàn sau `#2765`:** `8483102` trả `84831024` + `bieu:8483102:td1`; `bieu:8483102:td1` mở được `3` con `84831025/26/27` kèm `chuGiaiDanChieu: ['chuong:84:cg:6:C']`. |

> **Phát hiện kiến trúc từ Ca 3 trên `0de0d7aa4` (đối chiếu thêm `nut: '8503'`):** Ngay cả sau `#2765` và `#2766`, ở bậc 4 (`goiBac({ ungVien: ['8483', '8409'] })`), `phan:XVI:cg:2:a` **vẫn vắng mặt hoàn toàn kể cả khi bật `HS_GOI_BAC_DU=on`**. Nguyên nhân nằm ở `3` cơ chế trong `lib/tri-thuc/goi-bac.js`: (1) `soatLoaiTru` chỉ kéo cạnh `LOAI_SANG` còn Chú giải 2 Phần XVI mang quan hệ `PHAN_VE`/`AP_DUNG`; (2) `chuGiaiDich` chỉ kéo luật kéo từ **Phần/Chương khác** (`gd !== b.goc`), không kéo từ chính `phan:XVI`; (3) bậc 4 chỉ lấp bước `['LOAI_TRU_RA', 'LOAI_TRU_VAO', 'PHAN_BIET', 'CHU_GIAI_NHOM']`, bỏ qua `CHU_GIAI_PHAN`. Ca này chỉ tránh được nhầm sang `84.09` nhờ `phanBiet` chứa `C5:8409>8483`. Khi thử đối chứng nhóm ít dòng con hơn (`nut: '8503'`), `phan:XVI:cg:2:a` có mặt trong cả `8 KB` (`8.121 B`) lẫn `DU=on` (`12.105 B`) — tức việc có đọc được Chú giải 2 Phần XVI hay không vẫn đang phụ thuộc vị trí/dung lượng từng nhóm ở bậc 6 chứ chưa được bảo đảm ở bậc 4.

### 3.3 Quan sát ở Cửa C (`kiemVet`) và vết từng bậc

| Bậc | Câu luật nguyên văn (`ghim-toa-do`) | Kết luận |
|---|---|---|
| 4 số (Quy tắc 1) | `bieu:8483`: `"Trục truyền động (kể cả trục cam và trục khuỷu)..."` · `phan:XVI:cg:1:g`: `"(g) Các bộ phận có công dụng chung..."` (không áp) · `phan:XVI:cg:2:a`: `"(a) Các bộ phận đã được chi tiết tại nhóm nào đó của Chương 84 hoặc 85 (trừ các nhóm 84.09...) được phân loại vào nhóm đó trong mọi trường hợp;"` | `bieu:8483` |
| 6 số (Quy tắc 6) | `bieu:848310`: `"- Trục truyền động (kể cả trục cam và trục khuỷu) và tay biên:"` | `bieu:848310` |
| 8 số (Quy tắc 6) | `bieu:84831090`: `"- - Loại khác"` + **bắt buộc trích `3` anh em bị loại trừ** (`bieu:84831010`, `bieu:8483102`, `bieu:8483103`) | **`8483.10.90`** |

- **Kiểm chứng `kiemVet` sau `#2765`:**
  - Nếu thiếu `3` anh em (`84831010`, `8483102`, `8483103`) ở bước `84831090`, `kiemVet` báo **`dat: false, sai: 1` (`THIEU_LOAI_TRU_ANH_EM`, `1.507 B`)**. Trích đủ `3` anh em đạt **`dat: true, sai: 0`** (`tong: 8`, **`1.076` B**).
  - Kiểm chứng thêm đường đi qua nút tiêu đề quốc gia `bieu:8483102:td1` (`8483 → 848310 → 8483102 → 8483102:td1 → 84831027`, trích `bieu:84831024` tại `:td1`): đạt **`dat: true, sai: 0`** (`tong: 7`, **`1.178` B**), xác nhận `#2765` đã khơi thông trọn vẹn nhánh `:tdN`.

---

## 4. Ca 4: Ca thiếu dữ kiện thật phải dừng hỏi — `"Máy biến áp"` (dừng hỏi ở bậc 6 số)

### 4.1 Quan sát ở Cửa A (`timTriThuc`, `7.982` `byte`)

- `ketLuan`: `null`.
- `thucThe` (`5` mục): `bieu:27101960` (dầu dùng cho máy biến điện), `bieu:38271110`, `bieu:38273910`, `bieu:85041000` (chấn lưu), `bieu:85042111` (biến đổi đo lường).
- `cau` (`6` mục `CUM`): `bieu:8504311#1`, `bieu:85043415#1`, `bieu:85043426#1`, `bieu:85043412#1`, `bieu:85043423#1`, `bieu:85043130#1`.
- **`hoiKhach` (dừng đúng bậc `6` số, `ungVien: ["bieu:8504"]`):**
  - `cauHoi[0]`: *"Máy biến áp dùng cho máy hàn là loại khô (8504.3) hay sử dụng điện môi lỏng (8504.2) và công suất danh định bao nhiêu kVA (<= 1 kVA, trên 1 đến 16 kVA, trên 16 đến 500 kVA hay > 500 kVA)?"*
  - `cauHoi[1]`: *"Máy biến áp dùng cho máy hàn này sử dụng điện môi lỏng hay điện môi khô (không khí/nhựa) và có công suất danh định bao nhiêu kVA?"*
  - `thieu`: `["Loại điện môi (khô hay lỏng) và công suất danh định (kVA).", "Loại môi chất cách điện và công suất danh định (kVA)"]`.
- **Lỗi nhỏ phát hiện trong dữ liệu câu hỏi thị trường:** Câu hỏi mẫu của thực thể `"Máy biến áp"` trong `85.jsonl` gắn nhầm bối cảnh *"dùng cho máy hàn"* vào câu hỏi chung. Nếu dùng `goiBac` đọc trực tiếp bậc 6 dưới `8504`, `LLM` sẽ tự sinh câu hỏi trung tính đúng hơn mà không bị thừa chữ *"máy hàn"*.

### 4.2 Quan sát ở Cửa B (`goiBac`) và thử nghiệm trực tiếp `HS_GOI_BAC_LIEN_TUONG`

- **Kết quả `lienTuongTuCum("Máy biến áp", { top: 8, chiBieu: true })`:** Trả `8` nút biểu (`bieu:8504341:td2`, `bieu:8504342:td2`, `bieu:8504311`, `bieu:8504319`, `bieu:850431`, `bieu:85043411`, `bieu:85043422`, `bieu:85043414`) — đây là **ca duy nhất trong `4` ca** mà `lienTuongTuCum` tìm được hạt giống `timCau`.

| Bậc | Lệnh gọi `goiBac` | `HS_GOI_BAC_LIEN_TUONG=off` | `HS_GOI_BAC_LIEN_TUONG=on` | Ghi nhận thực tế (`8 KB` vs `HS_GOI_BAC_DU=on` trên `0de0d7aa4`) |
|---|---|---:|---:|---|
| 4 số (`8504`, `8 KB`) | `goiBac({ ungVien: ['8504'], q: 'Máy biến áp' })` | `7.624 B` | `7.624 B` | Đưa `phan:XVI:cg:1` (`18`), `chuong:85:cg:1` (`7`); `chuGiaiDichConLai: 11` đích; thiếu `nhom:8504` (`13` đoạn). |
| 4 số (`8504`, `DU=on`) | `goiBac({ ungVien: ['8504'], q: 'Máy biến áp' })` | `14.995 B` | `14.995 B` | Đủ nguyên văn `phan:XVI` (`17`), `chuong:85` (`7`), `nhom:8504` (`13` sau `#2766`), `chuGiaiDich` (`chuong:48:2`), và `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:83:cg:1`). |
| 6 số (`nut: '8504'`, `8 KB` vs `DU=on`) | `goiBac({ nut: '8504', q: 'Máy biến áp' })` | `8.155 B` / `20.271 B` | `8.155 B` / `20.271 B` | Đưa `6` nhánh cùng cấp (`850410`..`850490`). **Ở `8 KB`, cả `2` điểm mơ hồ bị đẩy hết vào `diemMoHoConLai` (`diemMoHo` rỗng)! Khi bật `DU=on` (`#2765`), gói `20.271 B` giữ trọn cả `dmh:8504:1` lẫn `dmh:8504:2` và đủ `dieuKien` nguyên văn.** |
| Dưới `85043` (`8 KB` vs `DU=on`) | `goiBac({ nut: '85043', q: 'Máy biến áp' })` | `8.185 B` / `12.663 B` | `8.185 B` / `12.663 B` | Đưa `4` phân nhóm ngưỡng công suất (`850431` `<= 1 kVA`, `850432` `1..16 kVA`, `850433` `16..500 kVA`, `850434` `> 500 kVA`). |

> **Phát hiện nguyên nhân `HS_GOI_BAC_LIEN_TUONG` không đổi gói ở Ca 4:** Dù `lienTuongTuCum("Máy biến áp")` trả `8` nút `bieu:8504*`, đầu ra `goiBac` vẫn giống nhau `0 B` lệch ở cả `8504`, `nut: '8504'`, và `nut: '85043'`. Lý do: trong `lib/tri-thuc/goi-bac.js#L75-82`, `lienTuongTuCum` trích `bieu:8504341:td2`, `bieu:8504311`... là nút bậc `6–8` rồi quy về `bieu:8504` (`4` số), mà `bieu:8504` lại không nằm trong `phaiDoc` của chính nó nên cờ `lienQuan` không bật thêm mục nào.

### 4.3 Quan sát ở Cửa C (`kiemVet`) và vết phần đã đi

| Bậc | Câu luật nguyên văn (`ghim-toa-do`) | Kết luận |
|---|---|---|
| 4 số (Quy tắc 1) | `bieu:8504`: `"Máy biến điện (máy biến áp và máy biến dòng), máy biến đổi điện tĩnh (ví dụ, bộ chỉnh lưu) và cuộn cảm"` · `phan:XVI:cg:1:a`: `"(a) Băng truyền hoặc băng tải..."` | `bieu:8504` |
| 6 số (Quy tắc 6) | `bieu:85042`: `"- Máy biến điện sử dụng điện môi lỏng:"` vs `bieu:85043`: `"- Máy biến điện khác:"` (`nhom:8504:ct:2` mô tả cấu tạo máy biến điện không chỉ riêng cho máy hàn) | **DỪNG HỎI** (thiếu loại điện môi lỏng/khô và công suất danh định `kVA`) |

- **Kiểm chứng `kiemVet`:** Phần đã đi ở bậc 4 (`bieu:8504`) đạt **`dat: true, sai: 0`** (`tong: 2`, `kichThuoc: 595` B) trước khi dừng hỏi khách ở bậc 6.

---

## 5. Năm điểm rút ra từ mũi khoan H2 mở rộng (đối chiếu trên `0de0d7aa4`)

1. **`lienTuongTuCum` hiện chỉ có tác dụng với cụm ngắn trùng khít câu luật:** Trên cả `3` câu mô tả đủ dữ kiện (`Ca 1`, `Ca 2`, `Ca 3`), `lienTuongTuCum(q)` gọi `timCau(q)` bằng nguyên văn cả câu dài nên trả `[]`, khiến `HS_GOI_BAC_LIEN_TUONG=on` không có tác dụng nào. Kể cả ở `Ca 4` (`"Máy biến áp"`), các nút `6–8` số mà `PageRank` (thuật toán lan truyền trọng số đồ thị) tìm được bị quy thô về `bieu:8504` thay vì giữ lại để đánh dấu `luaChon` / `phaiDoc` ở bậc 6–8. Muốn Hướng C phát huy tác dụng thật trong `H3–H4`, cần gieo hạt từ **cụm con / thực thể Cửa A** thay vì truyền nguyên chuỗi mô tả dài vào `timCau`.
2. **Chú giải 2 Phần XVI vẫn chưa được bảo đảm ở bậc 4 của `goiBac` (kể cả sau `#2765` + `#2766`):** `Ca 3` (`84.83` vs `84.09`) chứng minh `phan:XVI:cg:2:a` vắng mặt ở bậc 4 ngay cả khi bật `HS_GOI_BAC_DU=on` (`16.996 B`), vì nó mang quan hệ `PHAN_VE`/`AP_DUNG` cùng Phần XVI chứ không phải `LOAI_SANG`. Cần bổ sung kéo chú giải `PHAN_VE`/`AP_DUNG` cùng Phần/Chương (như Chú giải 2 Phần XVI, Chú giải 2 Phần XV) vào bước bậc 4 để không phụ thuộc may rủi vào `phanBiet` hay dung lượng ở bậc 6.
3. **`#2765` đã thông `:tdN` + bật cổng chứng minh loại trừ anh em (`THIEU_LOAI_TRU_ANH_EM`) và giá trị rõ rệt của `HS_GOI_BAC_DU` ở bậc 6–8:** Nhánh `bieu:8483102:td1` ở `Ca 3` đi thông `goiBac` và `kiemVet` (`dat: true, sai: 0`); dòng `"Loại khác"` (`846729`, `84672900`, `84831090`) bắt buộc trích nguyên văn mọi anh em trong `phamViTru`; và tại `Ca 4` bậc 6 (`nut: '8504'`), chế độ `8 KB` đẩy sạch `diemMoHo` vào `diemMoHoConLai`, trong khi `HS_GOI_BAC_DU=on` (`20.271 B`) giữ nguyên văn cả `dmh:8504:1` và `dmh:8504:2` cho `LLM` hỏi đúng trọng tâm.
4. **Hướng E (`dauHieuLa`) và luật `M-87` hoạt động chuẩn xác trên cả `4` ca:** `dauHieuLa` tách đúng `"电动手持角磨机"` và bỏ qua `"850W"`, `"125mm"`; `M-87` chặn đúng bẫy `"gia dụng"` (`85081910`) ở `Ca 1` và bẫy `"piston"` (`84099126`) ở `Ca 3`.
5. **Cần hoàn tất dọn câu hỏi `#2745` (ngữ cảnh bịa ngoài `ten` như *"dùng cho máy hàn"* ở `Ca 4`):** Lô `39` chương cuối (`227` thực thể) đang được `gpu-nha-agy` đóng trọn.
