# Ca khoan H2: `"Van điện từ 6V"` và 2 ca đối chiếu qua ba cửa Móng v2

- **Người thực hiện:** `gpu-nha-agy`
- **Ngày quan sát:** 06/12/2026 trên `origin/main` (`7d6d8749f`, nhánh `agy/gpu-nha-agy-h2-van-dien-tu-va-ke-hoach`)
- **Phương pháp:** Chạy trực tiếp bằng Node (không gọi LLM (mô hình ngôn ngữ lớn), không sửa mã sản phẩm) qua đúng ba cửa lõi tri thức:
  1. Cửa A (`tim_ma_hs` chế độ `tri_thuc`): `lib/tri-thuc/cua-vao-cong.js` → `timTriThuc`
  2. Cửa B (`goi_bac` / `tra_cay_hs`): `lib/tri-thuc/goi-bac.js` → `goiBac` ở **cả 2 chế độ**: mặc định trần `8 KB` và `HS_GOI_BAC_DU=on`
  3. Cửa C (`kiem_vet` / `kiem_trich_luat`): `lib/tri-thuc/kiem-vet.js` → `kiemVet`
- **Quy ước số đo:** Báo cáo theo số đếm thực tế và bậc thang ADR-0004 (không dùng ký tự phần trăm).

---

## 1. Ca chính (H2): `"Van điện từ 6V"` — đối chứng mã `8481.80.99` (giám đốc ERP soát)

### 1.1 Quan sát ở Cửa A (`timTriThuc`)

1. **Khi truyền nguyên câu `"Van điện từ 6V"` (`kichThuoc = 3.987` byte):**
   - `thucThe[0]`: `thi-truong:t84:0016#van điện từ` (`lopKhop: "BO_TRO"`, `kieuKhop: "NAM_TRONG_CAU"`, `tenKhop: "Van điện từ"`, `chot.ma: "84812090"`).
   - `thucThe[1]`: `thi-truong:t84:0474#van điện` (`kieuKhop: "NAM_TRONG_CAU"`, `thuoc`: `bieu:8481`, `bieu:848180`, `chot: null`).
   - `cau` (`CUM_CON`, `cumKhop: "Van điện từ"`): trả `chuong:84:kq:16#1` (`"(3) Máy móc vận hành bằng điện từ (ví dụ: van điện từ)..."`), `nhom:8608:ct:12#3`, `nhom:8418:ct:22#1`.
   - Luật cứng `M-87` trong `lib/tri-thuc/cua-vao-cong.js` chặn mọi thực thể `NAM_TRONG_CAU` tự kết luận nên `ketLuan` là trống (`undefined`), `huongDan` yêu cầu xác định bản chất hàng rồi đi từng bậc `4 → 6 → 8`.
2. **Khi qua bước E (chuẩn hoá bỏ `"6V"` còn tên bản chất `"Van điện từ"`, `kichThuoc = 7.808` byte):**
   - `thucThe[0]` vẫn là `thi-truong:t84:0016#van điện từ` (khớp trọn tên `TRUNG`, không còn `NAM_TRONG_CAU`), mang `chot.ma = "84812090"` và `dieuKien: null`.
   - Trên câu `"Van điện từ"`, Cửa A chỉ tránh được tự trả `ketLuan = "84812090"` nhờ `thucThe[4]` là `thi-truong:t84:1209#van điện từ hơi nóng` (chốt `84818099`) làm tập `maKhac` có `2` mã (`84812090`, `84818099`). Dù vậy, `huongDan` vẫn phát tín hiệu `"Có thực thể đã chốt mã: đối chiếu điều kiện (dieuKien) với mô tả hàng; khớp thì dùng mã kèm canCu..."` trong khi `dieuKien` của `t84:0016` lại là `null`!

#### Nguyên nhân gốc trong `data/thuc-the/84.jsonl`

Soi trực tiếp bản ghi `thi-truong:t84:0016#van điện từ` trong `data/thuc-the/84.jsonl`:
- `quyTacTen`: `"TEN_THI_TRUONG_DONG_THUAN"` (`gemini-4-neon-high` + `gemini-4-argon`, `kiemCheo.khop: true`).
- `chot`: `ma = "84812090"`, `cap = 8`, `dieuKien: null` trên cả 3 dòng `thuoc` (`bieu:8481`, `bieu:848120`, `bieu:84812090`).
- **Câu dẫn quyết định ở bậc 4 của mô hình A:** `chuong:84:cgpn:3` (vị trí `287..438`):
  > *"Các van này có thể là loại bất kỳ (ví dụ, van giảm áp, van kiểm tra). Phân nhóm 8481.20 được ưu tiên xem xét trước trong các phân nhóm thuộc nhóm 84.81"*
- **Câu dẫn của mô hình B (`trichGoc`):** `nhom:8481:ct:13`:
  > *"(2) Van dùng trong truyền động dầu thủy lực hoặc khí nén (xem Chú giải phân nhóm 3 của Chương này). Những van này có thể ở bất cứ loại nào (loại giảm áp, loại kiểm tra….) được sử dụng đặc biệt trong việc truyền “áp lực lưu chất” trong hệ thống thủy lực hoặc khí nén, ở nơi mà nguồn năng lượng được cung cấp dưới dạng lưu chất có áp suất (chất lỏng hoặc khí)"*
- **Điểm sai:** Hai mô hình đồng thuận hiểu nhầm vế *"Phân nhóm 8481.20 được ưu tiên xem xét trước"* thành *"mọi van điện từ đều vào `84812090`"*, bỏ qua điều kiện cốt lõi ngay đầu `chuong:84:cgpn:3` (*"là van chuyên dụng truyền động 'thủy lực/khí nén' (1) trong hệ thủy lực hoặc khí nén mà từ đó nguồn năng lượng được cung cấp dưới dạng chất lưu nén (chất lỏng hoặc khí)"*).
- **Bằng chứng đối lập ngay trong cùng `data/thuc-the/84.jsonl`:** Bản ghi `thi-truong:t84:2285#van điện từ (solenoid valve) 24vdc dn15` (`quyTacTen: "TEN_THI_TRUONG_CAN_HOI"`) lại trích `nhom:8481:ct:2` (*"...hoặc dùng một động cơ, sôlênôit..."*) và **dừng hỏi khách** đúng ở bậc 6 số: van dùng cho hệ truyền động dầu thủy lực/khí nén (`8481.20`) hay đóng mở đường ống nước/hơi/lưu chất thông thường (`8481.80`), chức năng van và chất liệu thân van.

### 1.2 Quan sát ở Cửa B (`goiBac`) — so sánh mặc định `8 KB` và `HS_GOI_BAC_DU=on`

| Bậc | Lệnh gọi `goiBac` | Mặc định `8 KB` | `HS_GOI_BAC_DU=on` | Ghi nhận thực tế |
|---|---|---|---|---|
| 4 số (Quy tắc 1) | `goiBac({ ungVien: ['8481'], q: 'Van điện từ 6V' })` | **`8.051` byte** | **`15.866` byte** | Mặc định `8 KB` cắt đuôi `"…"` nhiều mục `phan:XVI:cg:1` (`a..g, o, q`) và `chuong:84:cg:1` (`b, c#2, d`), thiếu `nhom:8481:ct:8`, đẩy `phan:XV` sang `chuGiaiDichConLai`. Bản `HS_GOI_BAC_DU=on` đưa nguyên văn đủ `phan:XVI:cg:1`, `chuong:84:cg:1`, `13` đoạn loại trừ của `nhom:8481` (gồm `nhom:8481:ct:4, 8, 12, 16, 24, 37..44`) và khép kín `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:83:cg:1`). Cả hai bản đều đánh dấu `chuong:84:cgpn:3` là `lienQuan: true`. |
| 6 số (Quy tắc 6) | `goiBac({ nut: '8481', q: 'Van điện từ 6V' })` | **`8.032` byte** | *(chỉ áp bậc 4)* | Đưa `6` phân nhóm cùng cấp (`848110, 848120, 848130, 848140, 848180, 848190`), `giaiChong` nhắc `chuong:84:cgpn:3#3` ưu tiên `848120`, và `4` `diemMoHo` (`mh:8481:01, 02, 03, 12`). Còn thiếu `7` `dieuKien` của dòng anh em (`dieuKienConLai: 7`), và `mh:8481:04` (phân biệt van truyền động `8481.20` với van đóng mở lưu chất khác `8481.80`) không lọt vào gói dưới `8481` (chỉ thấy khi mở `nut: '848120'`, `8.069` byte). |
| Dưới `848180` | `goiBac({ nut: '848180', q: 'Van điện từ 6V' })` | **`8.100` byte** | *(chỉ áp bậc 4)* | Đưa `10` lựa chọn 2 gạch (`bieu:848180:td1..td5`, `8481802`, `84818030`, `8481804`, `8481805`, và dòng cuối **`bieu:848180:td6`** `"- - Loại khác:"`). |
| Dưới `:td6` (**tắc đường**) | `goiBac({ nut: 'bieu:848180:td6', q: 'Van điện từ 6V' })` | **LỖI** | **LỖI** | Trả `{"loi": ["nut phải là mã HS 4–8 số hoặc bieu:<mã>."]}` vì `coSo()` trong `lib/tri-thuc/goi-bac.js#L48` chỉ khớp số (`\d{4,10}`), dù `phaiDoc('bieu:848180:td6')` vẫn đọc được `10` dòng con 3 gạch (trong đó có `bieu:848180:td6:td6` `"- - - Loại khác:"` chứa `84818098` và `84818099`). |

### 1.3 Quan sát ở Cửa C (`kiemVet`) và vết từng bậc (ADR-0004)

| Bậc | Kết luận theo ADR-0004 | Câu luật nguyên văn kiểm chứng (`ghim-toa-do`) |
|---|---|---|
| **4 số (Quy tắc 1)** | `bieu:8481` | `bieu:8481`: `"Vòi, van và các thiết bị tương tự dùng cho đường ống, thân nồi hơi, bể chứa hoặc các loại tương tự, kể cả van giảm áp và van điều chỉnh bằng nhiệt"` · Soát `phan:XVI:cg:1:a..q`, `chuong:84:cg:1:a..h`, và `nhom:8481:ct:8` (*"Vòi, van, v.v.., được xếp vào nhóm này ngay cả khi được chuyên môn hoá để dùng trong những máy hoặc thiết bị riêng biệt..."*). |
| **6 số (Quy tắc 6)** | **DỪNG HỎI** nếu chỉ có chuỗi `"Van điện từ 6V"`; chỉ xuống `bieu:848180` khi có xác nhận dùng đóng/mở đường ống lưu chất thông thường | `chuong:84:cgpn:3`: `"3. Theo mục đích của phân nhóm 8481.20, khái niệm \"van dùng trong truyền động dầu thủy lực hoặc truyền động khí nén\" là van chuyên dụng truyền động \"thủy lực/khí nén\" (1) trong hệ thủy lực hoặc khí nén mà từ đó nguồn năng lượng được cung cấp dưới dạng chất lưu nén (chất lỏng hoặc khí). Các van này có thể là loại bất kỳ (ví dụ, van giảm áp, van kiểm tra). Phân nhóm 8481.20 được ưu tiên xem xét trước trong các phân nhóm thuộc nhóm 84.81."` · `bieu:848180`: `"- Thiết bị khác:"` |
| **7–8 số** *(nếu đã chọn `848180`)* | **TẮC TẠI `goiBac` (`:td6`)**; đối chiếu `bieu.jsonl` thì `bieu:84818099` | `bieu:848180:td6` (`"- - Loại khác:"`) → `bieu:848180:td6:td6` (`"- - - Loại khác:"`) → `bieu:84818099` (`"- - - - Loại khác"`). Điện áp `6V` không xuất hiện ở bất kỳ dòng biểu nào của `84.81`; cần biết thêm công dụng (săm/lốp, LPG, bếp ga, pha trộn, đường ống nước, ngắt nhiên liệu ô tô), vật liệu thân van (plastic, đồng, thép không gỉ/niken), và cơ chế (điều khiển tay hay điện từ, khối lượng, đường kính trong). |

- **Kiểm chứng `kiemVet`:**
  - Nếu gửi vết `bieu:8481 → bieu:848180 → bieu:84818099` (bỏ qua 2 nút `:td6` và `:td6:td6`): `kiemVet` trả `dat: true, sai: 0` (`tong: 4`, `kichThuoc: 774` byte) vì `nutBiBoQua` (`lib/tri-thuc/bac-bieu.js`) chỉ kiểm tiền tố chữ số `5..7` số.
  - Nếu gửi đúng đủ cấp gạch có nút `bieu:848180:td6`: `kiemVet` báo đỏ **`CHON_KHONG_PHAI_NUT_BIEU`** (`dat: false, sai: 1`, `kichThuoc: 784` byte).

### 1.4 Điểm lõi rút ra từ H2

**Tồn tại đồng thời 3 nút nghẽn thật không lộ nếu chỉ nhìn bảng mốc:** (1) Thực thể đồng thuận `thi-truong:t84:0016#van điện từ` tự chốt hẹp `84812090` (`dieuKien: null`) do hiểu sai `chuong:84:cgpn:3` — chứng minh quy ước *"đồng thuận 2 mô hình = 0 sai"* là không đúng; (2) Gói `8 KB` mặc định ở bậc 4 cắt mất `nhom:8481:ct:8` và chú giải dẫn chiếu `phan:XV:cg:2`, nên bậc 4 cần `HS_GOI_BAC_DU=on`; (3) Cả `goiBac` và `kiemVet` đều từ chối nút `TIEU_DE_QUOC_GIA` (`:td6`, `:td6:td6`), làm đứt đường đi bậc 7–8 ở các phân nhóm nhiều cấp gạch tiêu đề quốc gia như `8481.80`.

---

## 2. Hai ca đối chiếu thực tế

### 2.1 Ca (a): Bộ phận máy Phần XVI — Bộ cánh quạt tháp giải nhiệt (`8414.90.29`)

- **Nguồn chuẩn:** `tests/bo-50-ca-tb-tchq.json` ca số `32` (TB-TCHQ `2943/TCHQ-TXNK`, liên quan **Chú giải 2 Phần XVI**, mã đối chứng `84149029`, mã dễ nhầm `84195010`).
- **Mô tả hàng:** *"Bộ cánh quạt của tháp giải nhiệt (cooling tower fan) không gồm motor, 1 bộ = 4 cánh + 1 mâm quạt; cánh bằng nhôm hoặc nhựa kết hợp sợi thủy tinh, đường kính 0,5 m đến 10 m tùy công suất giải nhiệt; hoạt động theo nguyên lý hút gió tạo luồng gió mạnh hút hơi nóng qua dòng nước để thải khí quyển; chuyên dùng cho tháp làm mát công nghiệp TRƯỜNG HỢP nhập khẩu riêng rẽ (không kèm các chi tiết khác của tháp làm mát)"*.
- **Vết chạy thật qua 3 cửa:**
  - **Cửa A (`timTriThuc`, `4.898` byte):** Đưa `thucThe[0]` là `bieu:84195010#tháp làm mát` (`kieuKhop: "NAM_TRONG_CAU"`, `tenKhop: "Tháp giải nhiệt"`, `chot: null`) — nhờ `M-87` không bị kéo oan sang `8419.50.10`. Trong `cau` (`CUM_CON`) có `nhom:8414:ct:14#2` (`cumKhop: "Bộ cánh quạt"`) và `bieu:84195010#1`.
  - **Cửa B bậc 4 (`goiBac({ ungVien: ['8414', '8419'], q })`):**
    - Mặc định `8 KB` (`8.083` byte): toàn bộ `soatLoaiTru` (`phan:XVI:cg:1:a..q` và `chuong:84:cg:1:a..h`) bị rút thành dạng `"→ ..."` mất hết nguyên văn chữ luật.
    - `HS_GOI_BAC_DU=on` (`25.521` byte): đủ nguyên văn `phan:XVI:cg:1`, `chuong:84:cg:1`, các đoạn loại trừ của `nhom:8414` và `nhom:8419`, và khép kín `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:83:cg:1`). Cả hai chế độ đều đánh dấu `nhom:8414:ct:14` (`lienQuan: true`) và đưa `phanBiet` cặp `8414-8419`.
  - **Cửa B bậc 6 (`nut: '8414'`, `8.119` byte) → bậc 7 (`nut: '841490'`, `8.134` byte) → bậc 8 (`nut: '8414902'`, `8.185` byte):**
    - Ở `nut: '841490'`, `diemMoHo` có `mh:8414:18` dẫn nguyên văn `phan:XVI:cg:2:a#1` (Chú giải 2(a) Phần XVI). Ở `nut: '8414902'`, `luaChon` đưa trọn `3` dòng anh em `84149021`, `84149022` (kèm nguồn `sen:84145930:1#1..2`), và `84149029` (`"- - - Loại khác"`).

| Bậc | Câu luật nguyên văn (`ghim-toa-do`) | Kết luận |
|---|---|---|
| 4 số, Quy tắc 1 | `phan:XVI:cg:1:g`: `"(g) Các bộ phận có công dụng chung, như đã định nghĩa trong Chú giải 2 Phần XV, bằng kim loại cơ bản (Phần XV), hoặc các hàng hóa tương tự bằng plastic (Chương 39);"` (không áp) · `phan:XVI:cg:2:a`: `"(a) Các bộ phận đã được chi tiết tại nhóm nào đó của Chương 84 hoặc 85 (trừ các nhóm 84.09, 84.31, 84.48, 84.66, 84.73, 84.87, 85.03, 85.22, 85.29, 85.38 và 85.48) được phân loại vào nhóm đó trong mọi trường hợp;"` · `nhom:8414:ct:14`: `"Quạt gió của dạng thứ nhất có thể vận hành như một máy chiết xuất không khí hoặc thổi khí (như các loại máy thổi công nghiệp dùng trong các hầm gió). Các loại này gồm cánh quạt hoặc bộ cánh quạt, chúng quay trong hộp hoặc ống dẫn bao quanh, và vận hành theo nguyên lý của máy nén quay tròn hoặc ly tâm."` | `bieu:8414` |
| 6 số, Quy tắc 6 | `bieu:841490`: `"- Bộ phận:"` | `bieu:841490` |
| 7 số, Quy tắc 6 | `bieu:8414902`: `"- - Của quạt:"` | `bieu:8414902` |
| 8 số, Quy tắc 6 | `bieu:84149029`: `"- - - Loại khác"` (loại `84149021` của `84.15/84.18/85.09/85.16` và `84149022` của máy thổi khí) | **`84149029`** |

- **Cửa C (`kiemVet`):** Vết `bieu:8414 → bieu:841490 → bieu:8414902 → bieu:84149029` đạt `dat: true, sai: 0`, `tong: 7` trích khớp nguyên văn, `kichThuoc: 1.005` byte.

### 2.2 Ca (b): Ca thiếu dữ kiện thật — `"Máy cưa xích"` (dừng hỏi đúng bậc 6 theo ADR-0004)

- **Mô tả hàng:** `"Máy cưa xích"` (tên hàng thiếu loại động cơ gắn liền — thực tế tồn tại ở cả `8467.22.00` dùng động cơ điện gắn liền và `8467.81.00` không dùng điện).
- **Vết chạy thật qua 3 cửa:**
  - **Cửa A (`timTriThuc`, `4.657` byte):** Không tự chốt mã (`ketLuan` trống), trả sẵn `hoiKhach` dừng đúng ở **bậc `6` số** với `ungVien: ["bieu:8467"]`:
    - `cauHoi[0]`: *"Máy cưa xích cầm tay này có động cơ điện gắn liền (8467.22.00) hay động cơ không dùng điện như chạy xăng (8467.81.00)?"*
    - `cauHoi[1]`: *"Máy cưa xích cầm tay này có động cơ điện gắn liền (phân nhóm 8467.22.00) hay hoạt động bằng động cơ đốt trong/động cơ khác (phân nhóm 8467.81.00)?"*
  - **Cửa B bậc 4 (`goiBac({ ungVien: ['8467'], q: 'Máy cưa xích' })`):**
    - Mặc định `8 KB` (`8.039` byte): các điểm `phan:XVI:cg:1:a..q` bị cắt đuôi `"…"`, thiếu `10` đoạn loại trừ riêng của `nhom:8467`.
    - `HS_GOI_BAC_DU=on` (`14.121` byte): đủ nguyên văn `phan:XVI:cg:1` (`17` mục), `chuong:84:cg:1` (`10` mục), `nhom:8467` (`10` mục loại trừ riêng), và khép kín `chuGiaiDanChieu` (`phan:XV:cg:2`, `chuong:83:cg:1`, `phan:XV:cg:5`).
  - **Cửa B dưới `8467` (`goiBac({ nut: '8467', q: 'Máy cưa xích' })`, `8.165` byte):** Đưa đúng `4` nhánh 1 gạch cùng cấp: `bieu:84671` (`- Hoạt động bằng khí nén:`), `bieu:84672` (`- Có động cơ điện gắn liền:`), `bieu:84678` (`- Dụng cụ khác:`), `bieu:84679` (`- Bộ phận:`), kèm `nguonDieuKien` (`nhom:8467:ct:1#1`, `nhom:8467:ct:2#1`). Không có dữ kiện loại động cơ trong `"Máy cưa xích"` nên **dừng hỏi đúng ở bậc 6 số** giữa `bieu:84672` và `bieu:84678` (không chọn bừa `8467.81.00` dù `thucThe[0]` là `bieu:84678100#cưa xích`).
  - **Cửa C (`kiemVet`):** Kiểm vết phần đã đi ở bậc 4 (`bieu:8467` trích `bieu:8467#1` và câu loại trừ `nhom:8467:ct:35` `"(b) Dụng cụ thuộc Chương 82."`) đạt `dat: true, sai: 0`, `tong: 2`, `kichThuoc: 517` byte trước khi dừng hỏi khách ở bậc 6.

| Bậc | Câu luật nguyên văn (`ghim-toa-do`) | Kết luận |
|---|---|---|
| 4 số, Quy tắc 1 | `bieu:8467`: `"Dụng cụ cầm tay, hoạt động bằng khí nén, thủy lực hoặc có gắn động cơ dùng điện hoặc không dùng điện"` · Soát `nhom:8467:ct:35`: `"(b) Dụng cụ thuộc Chương 82."` (có động cơ → vào `84.67`) | `bieu:8467` |
| 6 số, Quy tắc 6 | `bieu:84672`: `"- Có động cơ điện gắn liền:"` vs `bieu:84678`: `"- Dụng cụ khác:"` (`nhom:8467:ct:1#1`: `"Nhóm này bao gồm những dụng cụ có tích hợp động cơ điện, động cơ khí nén (hoặc piston hoạt động bằng khí nén), động cơ đốt trong hoặc bất kỳ động cơ khác (ví dụ, tua bin thủy lực nhỏ); "`) | **DỪNG HỎI** (thiếu loại động cơ gắn liền) |
