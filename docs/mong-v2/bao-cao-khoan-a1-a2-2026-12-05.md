# Báo cáo mũi khoan A1 + A2: 20 ca dừng ở 6 số và 8 ca sai / không ra mã (05/12/2026)

Thực hiện theo danh sách việc PR `#2714` (`docs/viec/danh-sach-viec-agy-2026-12-05.md`) trên nhánh `agy/mac-agy-a1-a2-khoan-20261205` (tách từ `origin/main` ở `e187726d3`).

## 1. Nguồn dữ liệu và số đo theo bậc thang ADR-0004

1. **Bộ 50 ca luật 2** (`refs/pr2712-head:tests/bo-50-ca-luat-2.json`): gọi sống 1 lượt qua `POST https://hs-kb.uythacnhapkhau.com/api/classify` ngày 05/12/2026 (đồng thời 2, thời gian trung vị 5,58 giây, p95 là 27,15 giây, tối đa 34,17 giây).
2. **Bộ 50 ca TB-TCHQ** (`origin/main:tests/bo-50-ca-tb-tchq.json`, mốc `cong1205`): không gọi lại 47 ca đã đúng; chỉ phân tích 3 ca trượt sẵn (`tb-tchq:15`, `tb-tchq:27`, `tb-tchq:32`) kèm kiểm chứng cục bộ bằng `chotDong8`.

| Bộ đề & bậc thang (ADR-0004) | Số lần dùng | Đúng | Sai / không ra mã | Dừng hỏi | Ghi chú |
|---|---:|---:|---:|---:|---|
| Bộ 50 ca luật 2 — **T1 (4 số)** | 50 | 44 | 6 | 0 | 6 ca sai/trượt nhóm: `stt 1, 3, 4, 7, 20, 29` |
| Bộ 50 ca luật 2 — **T2 (6 số)** | 50 | 40 | 10 | 0 | Thêm 4 ca lệch phân nhóm trong đúng nhóm 4 số: `stt 8, 13, 15, 35` |
| Bộ 50 ca luật 2 — **T3 (8 số)** | 50 | 25 | 5 | 20 | 25 đúng 8 số gồm 16 `REVIEW` và 9 `NEED_FACTS`; 5 sai gồm 3 ra mã 8 số sai (`stt 4, 7, 13`) và 2 `NEEDS_EXPERT` (`stt 3, 29`); 20 dừng 6 số gồm 15 đúng 6 số và 5 sai 6 số |
| Bộ 50 ca TB-TCHQ (`cong1205`) | 50 | 47 | 3 | 0 | 2 không ra mã (`stt 15, 32`) và 1 sai bậc T3 (`stt 27`) |

---

## 2. Kết quả khoan A1 — 20 ca dừng ở 6 số (`docs/mong-v2/ca-dung-6-so.jsonl`)

Cả 20 ca dừng ở 6 số đều thoát sớm ngay sau vòng 1 (`rounds = 1`, `earlyExitHoiTuR1`) trước khi vòng 2 đọc biểu thuế 8 số và chú giải đầy đủ. Phân loại cụ thể:

| Loại | Số ca | Danh sách `ca` |
|---|---:|---|
| `THIEU_LUAT` | 5 | `luat2:1`, `luat2:8`, `luat2:14`, `luat2:20`, `luat2:35` |
| `THIEU_DU_KIEN_THAT` | 2 | `luat2:15`, `luat2:16` |
| `DU_DU_KIEN_MA_VAN_DUNG` | 13 | `luat2:2`, `luat2:10`, `luat2:18`, `luat2:23`, `luat2:25`, `luat2:26`, `luat2:30`, `luat2:34`, `luat2:37`, `luat2:41`, `luat2:47`, `luat2:48`, `luat2:49` |

### 2.1. Danh sách nhóm `THIEU_LUAT` để việc B2 mở thẻ `[BỔ SUNG SỔ]`

| Nhóm 4 số | Chương | Ca phát hiện | Lỗ hổng luật trong sổ tay / hồ sơ đọc một lần |
|---|---:|---|---|
| `0208` | 02 | `luat2:1` (`02109990`) | `data/so-tay/0208.json` thiếu `loaiTru`/`phanBiet` sang `0210` (thịt/phụ phẩm làm khô, bột mịn/bột thô ăn được) và `0207` (gia cầm). |
| `2202` | 22 | `luat2:8` (`22021020`) | `data/so-tay/2202.json` có `tieuChi6 = []` (chưa số hóa `2202.10` nước pha chất tạo ngọt/hương liệu vs `2202.99` và SEN `2202.10.20`); `doc-mot-lan/22/2202.json` còn `dmh:2202:1/2`. |
| `3402` | 34 | `luat2:14` (`34029012`) | `data/so-tay/3402.json` có `tieuChi6 = []`; `ranh-gioi/340290.json` chưa tách trục `dạng anion` (`.12`) với `khác` (`.13`) ngoài `tenLoai`, làm câu hỏi rơi sang `dosageForm`/`form` lạc đề. |
| `5407` ↔ `5911` | 54, 59 | `luat2:20` (`59112000`) | `data/so-tay/5407.json` thiếu mục `phanBiet` sang `59.11` cho vải rây sàng/căng lưới kỹ thuật (`chuong:59:cg:8:a:ii#1`); `doc-mot-lan/59/5911.json` thiếu chú giải 8(a)(ii). |
| `1806` | 18 | `luat2:35` (`18063100`) | `data/so-tay/1806.json` `tieuChi6` chưa số hóa ranh giới viên/khối có nhân `<= 2 kg`; `doc-mot-lan/18/1806.json` còn `dmh:1806:5/6` mở. |

Ngoài ra, phân tích 8 ca A2 cũng ghi nhận thêm 5 nhóm cần mở thẻ `[BỔ SUNG SỔ]` ở việc B2: `2106` (thiếu `loaiTru 2106->1504` và `tieuChi6`), `1212` ↔ `2008` (ranh giới bột quả minh quyết chưa rang vs chế biến nhiệt), `3304` (`tieuChi6 = []` giữa `3304.10` trang điểm môi và `3304.99` dưỡng môi), `8517` ↔ `9102` (ranh giới vòng đeo tay thông minh), `4811` ↔ `4821` (giấy cuộn tự dính khổ rộng chưa cắt nhãn) và `7212` (`tieuChi6 = []`).

### 2.2. Kiểm câu hỏi nhóm `THIEU_DU_KIEN_THAT` (2 ca)

- `luat2:16` (`38089490`, trả `380894`): mô tả chưa nêu quy cách bình xịt và thành phần axit hắc ín than đá + kiềm; hệ thống trả đúng 1 câu gọn `dangBinhXit` (đạt yêu cầu 1–3 câu quyết định, chỉ thiếu câu kiểm `3808.94.10`).
- `luat2:15` (`35061000`, trả `350691`): mô tả thiếu thật dữ kiện đóng gói bán lẻ và khối lượng tịnh `<= 1 kg` (`dongGoiBanLe`, `khoiLuong`), nhưng vì vòng 1 đoán `350691` và thoát sớm nên đường khách hỏi nhầm câu `3506.91.10` (màn hình dẹt) thay vì câu phân ranh `3506.10` vs `3506.91`.

### 2.3. Gom chỗ sinh lỗi nhóm `DU_DU_KIEN_MA_VAN_DUNG` (13 ca)

1. **`earlyExitHoiTuR1` thoát sớm ở vòng 1 khi `r1` đặt `unknowns` phỏng đoán trên phân nhóm cần đọc biểu thuế vòng 2** (`13/13` ca `DU_DU_KIEN_MA_VAN_DUNG`):
   - Đặc biệt **7 ca** (`luat2:10, 26, 34, 37, 47, 48, 49`) dừng ở `chotDong8` với lý do `ranh-gioi-so-chu-khong-tat-dinh`: tất cả các dòng anh em 8 số dùng `TEN_LOAI`/`CONG_DUNG` và một dòng `Loại khác`. Khi vòng 1 thoát sớm thì vòng 2 không bao giờ được đọc tên dòng 8 số để chốt, còn `chotDong8` (tất định) không tự đoán chữ tự do nên hệ thống kẹt vĩnh viễn ở 6 số.
2. **`tu-vung@2.json` bỏ sót cách đọc phổ thông** (**4 ca**):
   - `daXay` (`luat2:2`, `09012120`): chưa đọc `"bột cà phê"`.
   - `loaiSoiDet` (`luat2:18`, `57050099`): chưa nhận `"sợi nhựa PVC"` để loại trừ `BONG`/`SOI_THUC_VAT_KHAC` (`5705.00.1`, `5705.00.2`).
   - `kichThuocMatCatNgang` (`luat2:25`, `74081190`): chưa đọc `"đường kính"` khi mô tả ghi `"tiết diện tròn đặc đường kính khoảng 20mm"`; đồng thời `ranh-gioi/740811.json` ghép nhầm tiêu đề ngưỡng số vào `tenLoai`.
   - `dayTetBen` (`luat2:41`, `46019920`): `cachDoc.vi` đòi khớp nguyên cụm 18 từ `"dây tết bện và các sản phẩm tương tự làm bằng vật liệu tết bện"` thay vì `"dây tết bện"`.
3. **`chotDong8` rẽ xuống nhánh/dòng anh em `TEN_LOAI` hoặc `CONG_DUNG` đang `CHUA_BIET` rồi bóc điều kiện phụ ra hỏi khách** (**3 ca A1 + 1 ca A2**):
   - `luat2:23` (`63079090`): nút `6307906` (`đai an toàn`) trả `CHUA_BIET` nên vẫn xuống `63079061` hỏi lạc đề `phamViSuDung` (`công nghiệp` hay `gia đình`).
   - `luat2:30` (`96039010`): `96039020` (`Dụng cụ cơ học vận hành bằng tay để quét sàn`) trả `CHUA_BIET` cho `tenLoai`/`congDung` nhưng vẫn lọt `cachDieuKhien` ra hỏi `"Van/thiết bị được điều khiển thế nào..."` cho bó sợi làm đầu cọ sơn.
   - `luat2:41` (`46019920`): tương tự, `46019930` lọt `cachDieuKhien` cho dây tết bện nylon.
   - `tb-tchq:32` (`84149029`): nút `8414904` (`8414.10`) trả `CHUA_BIET` nhưng vẫn lọt `hoatDongBangDien` cho cánh quạt tháp giải nhiệt.

---

## 3. Kết quả khoan A2 — 8 ca sai / không ra mã (`docs/mong-v2/ca-sai-a2.jsonl`)

### 3.1. Đối chiếu các PR đang mở (`#2697, #2704, #2705, #2706, #2707, #2709, #2710`)

- **Đã có cờ/sửa một phần:**
  - `luat2:4` (`15041090` bị đôn sai thành `21069072` mức `REVIEW` 95 điểm): cơ chế đôn `HOI` dừng sớm vòng 1 lên `CHOT` đã có cờ `HS_CHAN_CHOT_DONG_HOI_R1` trong `data/luat/bang-co.json` (từ `#2694`), nhưng hiện **đang TẮT trên máy thật**; ngoài ra `so-tay/2106.json` thiếu `loaiTru 2106->1504`.
  - `tb-tchq:27` (`72122020`, `cong1205` sai `72122090`): trên `origin/main` hiện hành, `chotDong8('721220', productText)` đã chốt đúng `72122020` (cần đo lại 1 ca này trên Cổng thật để khóa hồi quy).
- **Chưa có PR nào xử lý:**
  - `#2697` (ngưỡng 8501), `#2704`/`#2705`/`#2706`/`#2710` (hợp đồng câu hỏi, lọc missing, ranh giới `3926/3916/5604`), `#2707` (ngưỡng phân nhóm 6 số trong `chotDong8`), `#2709` (`thongSo` dạng đối tượng + 19/2024/TT-BYT) **đều không đụng** 4 lỗi cơ chế dưới đây.

### 3.2. Các ca A2 còn lại

| Ca | Mã chuẩn | Trả về | Bậc sai | Nguyên nhân gốc |
|---|---|---|---|---|
| `luat2:3` | `11082000` | Rỗng (`NEEDS_EXPERT`) | T1 | `HS_CHOT_SOM_CO_KIEM` (`tien-le-oz`) kéo nhầm 3 tờ khai `3924` (nhựa gia dụng) chặn `earlyExitHoi` của `110820`, vòng 2 trả mã rỗng (`MA_KHONG_TON_TAI`), rồi vòng 3 bị `RETRY_MIN_LEFT_MS = 80000` (với `BUDGET_MS_MAC_DINH = 85000`, chỉ chừa 5s!) cắt cứng ở 6,7 giây dù còn 78 giây ngân sách. |
| `luat2:29` | `91021200` | `85176259` (`NEEDS_EXPERT`) | T1 | Vòng 2 chọn `85176259` (giữ `91021200` ở `alternatives`), bị cổng MIC chặn bằng 2 shop `9113` (dây đeo đồng hồ), rồi vòng 3 bị `RETRY_MIN_LEFT_MS = 80000` cắt chết ở 9,0 giây dù còn 76 giây ngân sách. |
| `luat2:4` | `15041090` | `21069072` (`REVIEW`) | T1 | `HS_CHAN_CHOT_DONG_HOI_R1` đang tắt nên OZV-590 đôn `earlyExitHoi` (còn 2 unknowns) lên `CHOT 21069072`; thiếu `loaiTru 2106->1504`. |
| `luat2:7` | `20089990` | `12129200` (`NEED_FACTS`) | T1 | R1 đoán `121292` (chỉ có 1 dòng 8 số) và thoát sớm trước khi đọc `nhom:2008:ct:1#1`; thiếu `phanBiet 1212 <-> 2008`. |
| `luat2:13` | `33049990` | `33041000` (`NEED_FACTS`) | T2 | R1 (`minimax`) nhầm son dưỡng môi vào `3304.10` (trang điểm môi) và thoát sớm; `so-tay/3304.json` có `tieuChi6 = []`. |
| `tb-tchq:15` | `48114190` | `null` (`cong1205`) | T3 | `chotDong8('481141')` trả `THIEU_SO_LIEU` dù mô tả ghi `"dạng cuộn, chiều rộng 100 cm"`: nhánh 2 của `HOAC` (`dangToChuNhat`) trả `CHUA_BIET` thay vì `TRAI` khi `dangCuon = true`. |
| `tb-tchq:32` | `84149029` | `null` (`cong1205`) | T1 / T3 | Tranh chấp T1 `8414` vs `8419`; ở T3 `chotDong8('841490')` rẽ qua nút `8414904` (`8414.10`, `CHUA_BIET`) rồi hỏi lạc đề `hoatDongBangDien`. |

---

## 4. Đề xuất sửa cơ chế (ngoài phạm vi tệp của thẻ khoan này, sau cờ mặc định TẮT)

Tất cả đề xuất dưới đây không đụng các PR `#2697, #2704, #2705, #2706, #2707, #2709, #2710`; nếu Tư lệnh mở PR nhánh riêng, cần đặt sau cờ `HS_*` mặc định TẮT (khai ở `data/luat/bang-co.json` với `doiQuyetDinhLLM: true` cho mọi thay đổi ở `lib/engine-loop.js`) và kèm kiểm tra `OFF == origin/main`.

1. **PR sửa ngân sách vòng 3 + siết `tien-le-oz` (`lib/engine-loop.js`, `lib/chot-som-co-kiem.js`) — chữa `luat2:3`, `luat2:29`:**
   - Vị trí: `lib/engine-loop.js` dòng 68 (`RETRY_MIN_LEFT_MS = 80000`) và dòng 1745 / 1986 / 2014.
   - Hiện trạng: `BUDGET_MS_MAC_DINH = 85000` mà `RETRY_MIN_LEFT_MS = 80000` → chỉ sau 5 giây là vòng 3 chết cứng (`"hết ngân sách thời gian — dừng lặp"`).
   - Diff dự kiến (sau cờ `HS_NGAN_SACH_VONG_3`, mặc định TẮT, `doiQuyetDinhLLM: true`):

```js
const RETRY_MIN_LEFT_MS_MOI = 25000;
const retryMinLeft = nguongVong3Bat() ? RETRY_MIN_LEFT_MS_MOI : RETRY_MIN_LEFT_MS;
```

   - Kết hợp siết `lib/chot-som-co-kiem.js` không nhận tín hiệu `tien-le-oz` khi danh từ đầu sản phẩm không giao với nhóm đích (tránh `3924` nhựa gia dụng chặn `110820` Inulin).

2. **PR chặn `chotDong8` bóc điều kiện phụ từ dòng/nút `TEN_LOAI`/`CONG_DUNG` chưa khớp + phủ định `dangCuon <-> dangToChuNhat` (`lib/so-tay-gates.js`) — chữa 4 ca `630790, 960390, 460199, 841490` và `481141`:**
   - Vị trí: `lib/so-tay-gates.js` trong `chotDong8` (đoạn gom `missingFacts` và `danhGiaDong` xử lý `HOAC`).
   - Diff dự kiến (sau cờ `HS_CHOT_DONG_LOC_PHU`, mặc định TẮT):
     - Khi một dòng hoặc nút cha có điều kiện định danh chính (`tenLoai` / `dungCho` với `khongTatDinh: true`, `soChu !== 'THOA'`), bỏ qua các điều kiện phụ phía sau (`cachDieuKhien`, `phamViSuDung`, `hoatDongBangDien`) khỏi `missingFacts`.
     - Trong `HOAC` của nhóm hình dạng đối lập (`dangCuon` vs `dangToChuNhat`), nếu `dangCuon === true` mà mô tả không nhắc dạng tờ/tấm hình chữ nhật thì đánh dấu `dangToChuNhat = TRAI`.

3. **PR từ điển `data/tu-vung/tu-vung@2.json` — chữa 4 ca `090121, 570500, 740811, 460199`:**
   - `daXay`: thêm cách đọc `"bột cà phê"`, `"cà phê bột"`.
   - `dayTetBen`: bổ sung `"(?:ở\\s+)?dạng\\s+dây\\s+tết\\s+bện|\\bdây\\s+tết\\s+bện\\b"`.
   - `kichThuocMatCatNgang`: bổ sung đọc `"đường kính"` khi ngữ cảnh có `"tiết diện tròn"` / dây kim loại.
   - `loaiSoiDet`: bổ sung `"sợi nhựa PVC"` vào nhánh vật liệu tổng hợp/phi bông-đay (hoặc cờ phủ định `BONG`/`SOI_THUC_VAT_KHAC`).

4. **Bật thử `HS_CHAN_CHOT_DONG_HOI_R1=on` qua Cổng thật (PR `#2694`, đã có sẵn cờ):**
   - Chặn ngay lỗi tự ý đôn `earlyExitHoi` lên `REVIEW` 95 điểm như `luat2:4` (`21069072`).
   - Mở rộng bước tiếp theo (sau cờ riêng): khi `earlyExitHoiTuR1` đứng ở phân nhóm mà `chotDong8` trả `ranh-gioi-so-chu-khong-tat-dinh` và mô tả không nêu thiếu gì khớp biểu thuế (7 ca `284290, 750890, 140490, 260111, 890590, 110429, 150420`), cho đi tiếp vòng 2 đọc tên các dòng 8 số thay vì kẹt ở 6 số.
