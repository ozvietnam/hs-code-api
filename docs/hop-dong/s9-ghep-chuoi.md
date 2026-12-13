# Khế ước S9 — Bộ ghép chuỗi: một lượt hội thoại đi qua đủ các mảnh đã có

> **Quyết định kiến trúc:** [ADR-0021](../decisions/0021-ghep-chuoi-hoi-thoai.md). **Mô-đun:** `lib/tri-thuc/ghep-chuoi.js` (0 lượt LLM, không ghi). **Ca mẫu:** [`mau/s9-ghep-chuoi.json`](mau/s9-ghep-chuoi.json). **Cổng kiểm:** `scripts/kiem-hop-dong-s9-ghep-chuoi.mjs`. **Thước đo:** `scripts/do-hoi-thoai.mjs --dieu-phoi=ghep-chuoi`.
>
> **Trạng thái:** mô-đun đã có và đã đo, chưa nối đường khách nào. Cờ dự kiến khi nối: `hs_ghep_chuoi` (viết thường cho tới khi PR nối khai cờ trong `data/luat/bang-co.json`).

## 1. Vì sao cần

Từng mảnh đã có và đo riêng thì tốt: thứ tự đọc (`lib/tri-thuc/cac-truong-hop.js`), cửa câu hỏi S8 (`lib/tri-thuc/cua-cau-hoi.js`), bộ đi bậc, luật dừng S7 (`lib/tri-thuc/hoi-thoai.js`). Nhưng cầu nối S7 (`lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js`) chỉ gọi bộ đi bậc. Ở bậc nhóm 4 số bộ đi bậc chỉ có câu "chọn nhóm nào", là câu tham chiếu nên bị lọc; kết quả là máy gần như không hỏi, và bảng rẽ nhánh lấy từ phễu thiếu mã đúng ở khoảng một nửa số ca. Số đo trước và sau ghi ở ADR-0021.

S9 không thêm kho, không thêm câu hỏi, không thêm luật dừng. Nó chỉ định **thứ tự gọi** các mảnh và **ai được làm gì**.

## 2. Giao diện

`chayMotLuotGhepChuoi(soCa, opts)` trả `{ soCa, loiRa, ketQuaBoDiBac }`, cùng chữ ký và cùng dạng trả về với `chayMotLuotHoiThoai` của cầu nối S7, nên thay được cho nhau.

| `opts` | Nghĩa |
|---|---|
| `boKenh` | kênh của phễu không chạy trong lượt này (khi đo trên kho thông báo phân loại: `['K_TIEN_LE']`) |
| `diBacOpts` | tuỳ chọn chuyển cho bộ đi bậc |
| `soNhom` | số nhóm đọc đầu đem ra hỏi; mặc định hằng số `SO_NHOM_HOI` (hiện là `5`) |
| `lapCacTruongHop` | chỉ dùng trong test: tiêm thứ tự đọc cố định |

Các hàm khác: `chuCuaKhach(soCa)`, `bacNhom(soCa, opts)`.

## 3. Một lượt đi thế nào

Mỗi lượt là **hàm thuần của sổ ca**: tính lại từ đầu từ chữ của khách và các dữ kiện, không giữ trạng thái riêng.

1. **Chữ tìm ứng viên** = lời mô tả của khách và chữ tài liệu qua mọi lượt, **không gồm** các lượt trả lời câu hỏi đóng (lượt có `traLoiCho`).
2. **Ứng viên bậc 4** = `SO_NHOM_HOI` nhóm đầu của `thuTuDoc` do `lapCacTruongHop` trả.
3. **Câu hỏi** = `hopNhatCauHoi` của cửa S8 trên các ứng viên đó.
4. **Áp dữ kiện:** mỗi dữ kiện đứng được trong sổ ca (đã qua `kiemBangChung`, không phải "không rõ", không mâu thuẫn) có câu cùng khoá thì đi qua `apDungTraLoi`. Nhóm bị loại mang căn cứ của câu và khoá dữ kiện.
5. **Rẽ theo số nhóm còn sống:**

| Chặng (`ghepChuoi.chang`) | Khi nào | Làm gì |
|---|---|---|
| `BAC_4` | còn từ hai nhóm | dựng lại câu hỏi trên các nhóm còn sống, đặt `ungVien` và `cauCoTheHoi` vào sổ ca, gọi `quyetLoiRa` của S7: hỏi tiếp hoặc trả lời có điều kiện |
| `BAC_6_8` | còn đúng một nhóm | gọi cầu nối S7 với `nhom4DauVao` là nhóm đó (đường T2 của bộ đi bậc, phễu của bộ đi bậc không chạy lại); giữ các nhóm đã loại ở bậc 4 trong `ungVien.biLoai`; gọi `quyetLoiRa` |
| `BO_DI_BAC_TU_DAU` | thứ tự đọc rỗng hoặc phễu lỗi | giữ nguyên hành vi của cầu nối S7 |

Sổ ca được ghi thêm `ghepChuoi { phienBan, chang, docDau[], conSongBac4[], soCauBac4, nhom4?, coLapBang? }`. `coLapBang` là `CHI_MOT_NHOM_DOC_DAU` hoặc `LOAI_TRU_TRONG_NHOM_DOC_DAU`.

## 4. Luật

- **G1. Tập nhóm đọc đầu đứng yên trước câu trả lời câu đóng.** Câu trả lời "Có", "Dưới 600 mm" tác động qua `apDungTraLoi`, không qua tìm kiếm; nó không được làm nhóm nào vào hay ra khỏi tập nhóm đọc đầu.
- **G2. Chỉ loại bằng dữ kiện đứng được.** Bằng chứng không đứng được và câu trả lời "không rõ" không loại nhóm nào.
- **G3. Mọi câu tới khách đi qua cửa S8 hoặc bộ đi bậc,** rồi qua luật câu hỏi của S7. Bộ ghép chuỗi không dựng chữ câu hỏi (Luật `L2`).
- **G4. Bộ ghép chuỗi không tự chốt.** Lối ra `CHOT` chỉ đến từ `quyetLoiRa` khi vết của bộ đi bậc đạt tới bậc 8 (Luật `L3`).
- **G5. Không nhóm nào biến mất.** Ở chặng `BAC_4`, mỗi nhóm đọc đầu hoặc còn sống hoặc nằm trong phần bị loại kèm căn cứ.
- **G6. Thuần và chạy lại được.** Cùng sổ ca cho cùng kết quả; đầu vào không bị sửa; thứ tự nhận các câu trả lời không đổi kết quả bậc 4.
- **G7. Cô lập bằng loại trừ chưa phải bằng chứng khẳng định.** Một nhóm còn lại sau khi loại các nhóm đọc đầu khác **chưa** được coi là đã chứng minh: nhóm đúng có thể nằm ngoài tập nhóm đọc đầu. Vì vậy `coLapBang` luôn được ghi, và phép đo đối kháng ở mục 6 là điều kiện bắt buộc trước khi nối đường khách.

## 5. Bất biến và mã vi phạm

Cổng kiểm cho mọi lượt của mọi kịch bản mẫu qua bộ kiểm bất biến `kiemLuot` và chứng minh mỗi mã dưới đây bắt được bằng ít nhất một ca phản chứng.

| Mã vi phạm | Nghĩa |
|---|---|
| `THIEU_VET_GHEP` | sổ ca không có `ghepChuoi`, hoặc chặng lạ |
| `UNG_VIEN_NGOAI_DOC_DAU` | ở chặng `BAC_4` có nhóm còn sống không thuộc tập nhóm đọc đầu |
| `MAT_UNG_VIEN` | một nhóm đọc đầu không còn sống mà cũng không nằm trong phần bị loại |
| `LOAI_THIEU_CAN_CU` | nhóm bậc 4 bị loại không mang căn cứ |
| `LOAI_BANG_DU_KIEN_KHONG_DUNG` | nhóm bậc 4 bị loại bởi dữ kiện không đứng được, hoặc không ghi khoá dữ kiện |
| `CAU_KHONG_HOP_LE` | câu gửi khách không phải câu dữ kiện, thiếu căn cứ, dưới hai lựa chọn, hoặc lựa chọn giữ mã ngoài các ứng viên còn sống |
| `TU_CHOT` | lối ra `CHOT` khi chưa ở chặng `BAC_6_8` với vết tới bậc 8 |
| `DOC_DAU_DOI_VI_CAU_DONG` | tập nhóm đọc đầu đổi giữa hai lượt chỉ khác nhau một câu trả lời câu đóng |

## 6. Thước đo và người trả lời đối kháng

`scripts/do-hoi-thoai.mjs` nhận thêm:

- `--dieu-phoi=ghep-chuoi`: mỗi lượt gọi `chayMotLuotGhepChuoi` thay cho cầu nối S7. Không có tuỳ chọn này thì đầu ra như cũ.
- `--nguoi=DOI_KHANG`: như `TIEN_TRI`, nhưng gặp câu mà không lựa chọn nào giữ mã đúng thì **chọn lựa chọn đầu tiên** thay vì nói "không rõ". Khách thật trả lời loại câu đó theo sự thật của hàng, tức cũng chọn một lựa chọn; người trả lời này đo xem chỉ bằng câu trả lời, máy có bị dắt tới một mã chốt sai không.

Số phải theo dõi, đếm bằng ca trên bộ `thu-sach-hai-phan`:

| Số | Ý nghĩa | Hướng |
|---|---|---|
| `chotSai` dưới mọi người trả lời, **kể cả `DOI_KHANG`** | máy chốt một mã sai | phải bằng `0` |
| `treo`, `cauThamChieu`, `duKienKhongBangChung` | như thước đo S7 | phải bằng `0` |
| `coDieuKienLot` | trả bảng rẽ nhánh mà mã đúng đã rơi khỏi bảng | giảm |
| `coDieuKienChua` cộng `chotDung` | khách nhận được mã đúng, hoặc bảng có mã đúng | tăng |
| ca không được hỏi câu nào | máy im lặng | giảm |
| `chuyenGia` | chuyển chuyên gia | giảm, không đổi lấy `chotSai` |

Số gốc và số sau của bản đầu ghi ở ADR-0021.

## 7. Tài sản bắt buộc tái sử dụng

Không viết lại; chỉ gọi:

- `lib/tri-thuc/cac-truong-hop.js` (`lapCacTruongHop`, trường `thuTuDoc`).
- `lib/tri-thuc/cua-cau-hoi.js` (`hopNhatCauHoi`, `apDungTraLoi`, `cauTachDuoc`).
- `lib/tri-thuc/hoi-thoai.js` (`moSoCa`, `nhanTraLoi`, `kiemBangChung`, `quyetLoiRa`).
- `lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js` (`chayMotLuotHoiThoai`, `rutDuKienHopLe`) và qua nó là bộ đi bậc.
- `scripts/do-hoi-thoai.mjs` và `lib/tri-thuc/khach-gia-lap.js` cho mọi phép đo.

## 8. Nối vào đường khách

- Mũi này không nối đường nào. Khi nối: một đầu nối duy nhất sau cờ mặc định tắt `hs_ghep_chuoi`; tắt cờ thì đầu ra trùng từng byte với bản chính; chạy bóng trước (Luật `L1`, `L5`). Theo ADR-0020, PR bật sẵn cờ này là PR làn 2.
- Điều kiện trước khi nối: `chotSai = 0` dưới `DOI_KHANG` trên trọn bộ, và có số đo với người trả lời `MO_HINH`.
- Nối vào Cổng nằm ở kho `ozplugin`.

## 9. Giới hạn đã biết và việc tiếp theo

- **`TIEN_TRI` chỉ biết mã đúng, không biết sự thật của hàng.** Với câu phân biệt hai nhóm đều không phải nhóm đúng, nó trả lời "không rõ", nên không loại được đối thủ nào và đánh giá thấp số ca cô lập được nhóm đúng. `DOI_KHANG` đo mặt an toàn của cùng loại câu đó. Số sát thực tế cần người trả lời `MO_HINH` đọc mô tả thật.
- **Cô lập nhóm đúng phụ thuộc độ phủ câu hỏi của cửa S8** (thẻ #3010). Bản đầu của S9 làm cho máy hỏi và giữ mã đúng trong bảng; nó không tự làm tăng số ca tách hết đối thủ.
- **Câu hỏi mở cho "nét còn thiếu" của Bước 0** (`cauHoiMoCua4So`) chưa đi qua được luật câu hỏi của S7, vì chúng không có lựa chọn. Cần mở rộng S7 bằng một dạng câu mở: câu trả lời là chữ của khách, được thêm vào chữ tìm ứng viên, không loại nhóm nào. Chưa làm.
- **Dữ kiện máy đọc được ngay từ mô tả** (`duKienTruc` của `lapCacTruongHop`, loại bằng chứng `MAY_SUY`) chưa được tự áp như một câu trả lời; hiện chỉ có tác dụng qua phần bác nhóm của phễu.
- `SO_NHOM_HOI` là `5` vì cửa S8 hiện chỉ dựng câu cho năm ứng viên đầu. Chưa đo với số khác.
- Chặng 6 và 8 số chưa từng được đo ở quy mô lớn khi cho sẵn nhóm đúng (thẻ #3017).
