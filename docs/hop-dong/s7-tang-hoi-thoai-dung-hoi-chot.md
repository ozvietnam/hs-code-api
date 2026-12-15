# Hợp đồng Đơn vị S7 — Tầng hội thoại: sổ ca, luật dừng, hỏi, chốt và bằng chứng của dữ kiện

Tài liệu này là **khế ước đơn vị S7**: quy định một ca phân loại đi qua nhiều lượt hỏi đáp như thế nào, ai được trả lời, khi nào máy chốt, khi nào hỏi, khi nào dừng mà không treo. Khế ước áp cho mọi kênh (Cổng MCP, trợ lý, bot Zalo, ERP) và mọi người trả lời (chatbot của khách, mô hình của mình, người thật).

- **Trạng thái:** CEO duyệt năm điểm quyết định ngày 13/12/2026 (ADR-0018 mục "CEO đã quyết"); có hiệu lực khi PR được soát và gộp. Lõi thuần `lib/tri-thuc/hoi-thoai.js` đã có và qua cổng chặng 2; **chưa nối** bộ đi bậc, chưa nối đường khách nào, chưa có thước đo chạy. Năm điểm CEO đã quyết nằm ở [`ADR-0018`](../decisions/0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md) mục "CEO đã quyết".
- **Tệp mẫu:** [`mau/s7-tang-hoi-thoai.json`](mau/s7-tang-hoi-thoai.json) (`8` ca mẫu `s7-01` đến `s7-08`, `14` ca phản chứng `pc-01` đến `pc-14`).
- **Cổng máy:** [`scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs`](../../scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs). Chặng 1 luôn chạy; chặng 2 tự bật khi có mô-đun.
- **Thước đo:** [`docs/van-hanh/thuoc-do-hoi-thoai.md`](../van-hanh/thuoc-do-hoi-thoai.md) (khách giả lập, kịch bản `scripts/do-hoi-thoai.mjs`).
- **Phiếu giao việc:** [`docs/giao-viec/mui-s7-tang-hoi-thoai.md`](../giao-viec/mui-s7-tang-hoi-thoai.md).
- **Cờ bật dự kiến (mặc định TẮT theo Luật `L1`):** `hs_tang_hoi_thoai` (viết chữ thường vì chưa khai trong `data/luat/bang-co.json`; PR thi công khai cờ rồi mới đổi sang tên chính thức, chạy bóng trước theo Luật `L5`).
- **Tuân thủ hợp đồng hiện hành:** [`ket-qua-phan-loai.md`](ket-qua-phan-loai.md), [`s5-hoi-dap-phan-vai-va-tich-san.md`](s5-hoi-dap-phan-vai-va-tich-san.md), [`ADR-0012`](../decisions/0012-di-bang-may-di-llm-tra-loi.md), Luật `L2` và `L3` của [`luat-duong-khach.md`](../luat-duong-khach.md). S7 **không** đổi nghĩa của `status`, của "mã đã chốt" hay của `bacDaChungMinh`.

---

## 1. Vì sao cần S7

Số đo đã có trong kho:

1. `0 / 689` lượt `phan_loai_hs` qua Cổng trong 30 ngày đạt mức mã đã chốt ([`ket-qua-phan-loai.md`](ket-qua-phan-loai.md) mục 1).
2. `187 / 365` dòng `ERP` dừng ở vòng 1 để hỏi, `144` dòng treo (khế ước S5 mục 1).
3. Đường không LLM đã đưa nhóm đúng vào `10` nhóm đọc đầu ở `2.148 / 2.393` ca thử sạch (`scripts/do-cac-truong-hop.mjs --buoc=1`, 13/12/2026), nhưng máy mới tự sinh câu hỏi phân biệt ở `144` ca.

Rà mã và tài liệu ngày 13/12/2026 cho thấy sáu thứ chưa có ở đâu:

| Thiếu | Hiện trạng |
|---|---|
| Luật dừng cho cả cuộc hội thoại | Chỉ có dừng cục bộ (`DUNG_HOI` của bộ đi bậc, `NEED_FACTS`). Không có trần số lượt hỏi qua các lượt của khách. |
| Trả lời có điều kiện khi hết lượt | Không có trong đầu ra API. `dapAnDieuKien` chỉ có ở bộ chuẩn `data/bo-chuan/4so-v2.jsonl` và ở `lib/do-thi/hoi-truoc-4so.js` (chưa nối đường nào). |
| Bằng chứng của dữ kiện | `facts[].evidence` được nhận nhưng **không được kiểm**. Phép kiểm duy nhất là `kiemHopLeBangChung` trong kịch bản `scripts/di-bang/di-bang.mjs`. |
| Một trạng thái ca xuyên các lượt | Không có. Cổng có `maLuot` và `bo_sung_du_kien`, bộ đi bậc thì phi trạng thái. |
| Thước đo hội thoại nhiều lượt | Không có. Các bộ chuẩn đều một lượt. |
| Người trả lời thay được | ADR-0012 tách theo kênh, chưa có giao diện chung. |

S7 chỉ bổ sung sáu thứ đó. Việc đi từ nhóm xuống dòng 8 số vẫn do bộ đi bậc làm; việc dựng chữ câu hỏi vẫn do lõi câu hỏi hiện có làm.

## 2. Mô-đun và tài sản bắt buộc tái sử dụng

Mô-đun mới duy nhất: **`lib/tri-thuc/hoi-thoai.js`**, thuần, `0` lượt LLM, không gọi mạng. Mô-đun **không tìm ứng viên và không dựng chữ câu hỏi**: bên gọi (bộ đi bậc, lõi câu hỏi) điền `ungVien`, `vet`, `cauCoTheHoi`, `trangThaiBoDiBac` vào sổ ca sau mỗi lượt; mô-đun chỉ giữ sổ, kiểm bằng chứng và quyết lối ra.

| Hàm | Chữ ký | Trách nhiệm duy nhất |
|---|---|---|
| `moSoCa` | `({ maLuot, kenh, nguoiTraLoi, loiKhach }) → soCa` | Mở sổ ca từ lời đầu của khách. |
| `kiemBangChung` | `(soCa, { khoa, giaTri, bangChung }) → { khoa, giaTri, hopLe, biDoiKhongRo, lyDoKhongHopLe }` | Đối chiếu bằng chứng với lời khách (mục 5). |
| `nhanTraLoi` | `(soCa, { loiKhach?, taiLieu?, duKien[] }) → soCa mới` | Thêm lời khách và chữ tài liệu, kiểm bằng chứng từng dữ kiện, cập nhật `luotHoi`. Không sửa sổ ca cũ. |
| `quyetLoiRa` | `(soCa) → loiRa` | Áp luật dừng mục 4 lên sổ ca. Không sửa sổ ca. |

**Tài sản hiện có BẮT BUỘC tái sử dụng (cấm viết lại song song):**

- `lib/tri-thuc/bo-di-bac` (`diBacPhanLoai`, trạng thái `CHOT`, `DUNG_HOI`, `TACH_DONG`, `CHUA_PHU_TU_DIEN`, `CHUA_DU_CAN_CU`) — việc loại ứng viên, dựng vết và sinh câu hỏi theo luật.
- `anhXaHopDongKetQua` (`lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js`) — ánh xạ sang `status` của hợp đồng kết quả. S7 không viết bảng ánh xạ thứ hai.
- `lib/hop-dong-cau-hoi.js` (`factKey`, `ungVienPhanBiet`, `tacDongThue`, `uuTien`, `batBuoc`) — thứ tự và khoá câu hỏi.
- `lib/facts-khach.js` (`batFactsKhach`, `locCauHoi`) — nhận dữ kiện khách và không hỏi lặp.
- `lib/tri-thuc/phan-vai-cau-hoi.js` (`ganVaiTroCauHoi`, `tinhBacDaChungMinh`) — vai người trả lời, hình thức thu thập, bậc đã chứng minh.
- `lib/tri-thuc/kiem-vet.js` (`kiemVet`), `lib/tri-thuc/ghim-toa-do.js` (`ghim`, `chu`), `lib/legal-basis.js` (`STATUS_MAP`).
- `kiemHopLeBangChung` của `scripts/di-bang/di-bang.mjs` — luật bằng chứng đã đo ở M-83. `kiemBangChung` của S7 đưa đúng luật đó vào `lib/`, không đổi nghĩa.
- `lib/tri-thuc/cac-truong-hop.js` (`lapCacTruongHop`: `thuTuDoc`, `cauHoiTruc`) — lớp trả ngay không LLM (mục 7).

## 3. Sổ ca

Sổ ca là **một đối tượng JSON duy nhất cho một ca**, bên phục vụ giữ (Cổng giữ theo `maLuot`). Mọi lượt là một hàm thuần: sổ ca cũ cộng câu trả lời ra sổ ca mới cộng lối ra. Nhờ vậy cả cuộc hội thoại chạy lại được và đo được mà không cần mô hình.

| Trường | Kiểu | Nghĩa |
|---|---|---|
| `phienBan` | `"s7-so-ca@1"` | |
| `maLuot` | `string` | Khoá ca; ở Cổng là mã lượt biên nhận sẵn có. |
| `kenh` | `CONG_MCP` \| `TRO_LY` \| `ZALO` \| `ERP` | Kênh của ca. |
| `nguoiTraLoi` | `LLM_CUA_KHACH` \| `LLM_NHA` \| `NGUOI` \| `KHACH_GIA_LAP` | Ai trả lời câu dữ kiện (mục 6). |
| `vanBanKhach[]` | `{ luot, vai: KHACH \| TAI_LIEU, chu, traLoiCho?[] }` | Lời khách và chữ tài liệu khách đưa, **nguyên văn, chỉ thêm, không sửa, không xoá**. `luot` tăng dần từ 1. `traLoiCho` ghi khoá các câu mà lượt đó trả lời. |
| `duKien[]` | `{ khoa, giaTri, bangChung, hopLe, biDoiKhongRo?, lyDoKhongHopLe?, giaTriGui? }` | Dữ kiện đã nhận. `khoa` là `factKey` của hợp đồng kết quả khi lõi câu hỏi có khoá. |
| `ungVien` | `{ bac, conSong[], biLoai[{ ma, canCuCau[], duKien[] }] }` | Ứng viên ở bậc đang xét. Mỗi ứng viên bị loại ghi câu luật và khoá dữ kiện đã dùng để loại. |
| `cauCoTheHoi[]` | dạng câu hỏi mục 4.2 | Các câu mà lõi câu hỏi dựng được cho tập ứng viên hiện tại. `quyetLoiRa` chỉ **lọc và xếp** các câu này, không tự nghĩ câu. |
| `vet[]` | dạng của `kiemVet` | Vết đã đi, mỗi bước có trích nguyên văn. |
| `bacDaChungMinh` | `null \| 2 \| 4 \| 6 \| 8` | Theo `tinhBacDaChungMinh` của S5. |
| `luotHoi` | `{ daHoi, tranLuot, cauDaHoi[], cauKhongRo[], luotMienTinh? }` | Sổ đếm lượt hỏi. `tranLuot` mặc định `4` (CEO quyết 13/12/2026). `luotMienTinh` chỉ có khi ca đã có lượt được miễn tính vì bằng chứng bị bác (mục 5, luật 2). |
| `trangThaiBoDiBac` | tuỳ chọn | Trạng thái bộ đi bậc trả ở lượt gần nhất (`TIEN_LE_LECH_MA` khi bật `tienLeLechThanhDieuKien` và chỉ hạ chốt vì tiền lệ lệch mã). |
| `tienLeLech[]` | tuỳ chọn | Danh sách tiền lệ Hải quan lệch nhánh khi `trangThaiBoDiBac` là `TIEN_LE_LECH_MA`: `{ ma, maGoc?, soTb?, tenHang? }` (`ma` là mã còn sống trên biểu thuế hiện hành). |
| `loiDongCo` | tuỳ chọn | Mã lỗi kỹ thuật của lượt gần nhất (ví dụ `ENGINE_TIMEOUT`). |

## 4. Luật dừng: mỗi lượt đúng một trong năm lối ra

`quyetLoiRa(soCa)` xét theo đúng thứ tự dưới đây và dừng ở luật đầu tiên khớp. Luật dựa trên **chứng cứ trong sổ ca**, không dựa trên điểm tự tin.

| Thứ tự | Điều kiện | Lối ra |
|---|---|---|
| R0 | Động cơ lỗi hoặc quá giờ | `THU_LAI` |
| R1 | Bộ đi bậc trả `TACH_DONG`, `CHUA_PHU_TU_DIEN` hoặc `CHUA_DU_CAN_CU`; hoặc không còn ứng viên | `CHUYEN_GIA`, lý do tương ứng |
| R2 | Có hai dữ kiện đứng được trên cùng một khoá mà trái nhau, **còn** lượt hỏi và khoá đó chưa bị trả lời "không rõ" | `DUNG_HOI` với đúng một câu xác nhận (`xacNhanMauThuan: true`). Không loại ứng viên nào bằng khoá đó. |
| R3 | Mâu thuẫn như R2 nhưng đã hỏi xác nhận mà không gỡ được, hoặc hết lượt | `CHUYEN_GIA`, lý do `MAU_THUAN_DU_KIEN` |
| R3b | Tuỳ chọn `tienLeLechThanhDieuKien` bật (mặc định tắt): bộ đi bậc đã tới lá 8 số, vết đạt `kiemVet` tới bậc 8, không giả định, không bị ma trận rủi ro chặn, chỉ bị hạ vì tiền lệ Hải quan lệch nhánh (`TIEN_LE_LECH_MA`) | `CO_DIEU_KIEN`, lý do `TIEN_LE_LECH_MA` (kèm mã luật và các mã tiền lệ lệch với số thông báo, tên hàng; không bao giờ thành `CHOT` hay một mã) |
| R4 | Còn đúng một ứng viên. Bậc đang xét là 8, vết đạt `kiemVet` tới bậc 8 và kết ở chính dòng đó, mọi ứng viên bị loại đều có câu luật và dữ kiện đứng được | `CHOT` |
| R4b | Còn đúng một ứng viên nhưng thiếu một trong các điều của R4 (chưa tới bậc 8, vết chưa đạt, dữ kiện dùng để loại không còn đứng được) | `CHUYEN_GIA`, lý do `CHUA_DU_CAN_CU` |
| R5 | Còn từ hai ứng viên, còn lượt hỏi, và có ít nhất một câu hỏi được phép (mục 4.2) | `DUNG_HOI` |
| R6 | Còn từ hai ứng viên nhưng hết lượt, hoặc mọi câu còn lại đã bị trả lời "không rõ", hoặc không còn câu nào được phép | `CO_DIEU_KIEN` |

### 4.1. Nghĩa của từng lối ra và ánh xạ sang hợp đồng kết quả

| Lối ra | `status` | Nhãn bắt buộc | Bên nhận làm gì |
|---|---|---|---|
| `CHOT` | `RESOLVED_BY_TABLE` | "Mã đã chốt (chờ người khai xác nhận)" | Như hợp đồng kết quả. Người khai vẫn xác nhận. |
| `DUNG_HOI` | `NEED_FACTS` | "Dự kiến — chưa chốt", hoặc "Dự kiến mã 8 số — chưa chốt" khi `bacDaChungMinh = 6` | Hỏi đúng các câu trong `cauHoi`, gửi lại dữ kiện kèm bằng chứng. |
| `CO_DIEU_KIEN` | `NEED_FACTS` | như `DUNG_HOI` | Hiện bảng `dapAnDieuKien` và gợi ý **"Hỏi chuyên gia OZ"** (`goiYTiepTheo`). **Không hỏi lại chính người vừa trả lời không rõ**; câu còn thiếu nằm ở `cauChuyenVai`, giao cho chuyên viên. |
| `CHUYEN_GIA` | `NEEDS_EXPERT` | "Chưa xác định được mã — cần chuyên viên / thử lại", riêng tách dòng: "Tách dòng khai riêng — chờ người khai kiểm tra" | Mời chuyên viên. Không hiện mã như đề xuất. |
| `THU_LAI` | `NEEDS_EXPERT` (`RETRY`) | như `CHUYEN_GIA` | Gọi lại sau. Không tính vào lượt hỏi. |

`CO_DIEU_KIEN` là thứ duy nhất S7 thêm vào đầu ra. Nó đi kèm `NEED_FACTS` vì trạng thái pháp lý đúng là thiếu dữ kiện; phần thêm là ba trường `dapAnDieuKien[]`, `goiYTiepTheo` và `cauChuyenVai[]`, bên nhận cũ không đọc thì vẫn chạy như trước. Với lý do `TIEN_LE_LECH_MA` (khi bật `tienLeLechThanhDieuKien`, mặc định tắt), `dapAnDieuKien[]` liệt kê ít nhất hai phương án gồm mã theo luật biểu thuế đã chứng minh (`LUAT_BIEU_THUE`) và từng mã từ tiền lệ Hải quan lệch nhánh kèm `soTb`, `tenHang` (`TIEN_LE_HAI_QUAN`); mã 8 số cũ đã gộp trên biểu thuế hiện hành được ánh xạ về mã sống qua `chuanMaSong` và giữ `maGoc`. `bacDaChungMinh` giữ mức `6` (nhãn "Dự kiến mã 8 số — chưa chốt"), không bao giờ trở thành `CHOT`.

`goiYTiepTheo`: luôn là `{ hanhDong: "HOI_CHUYEN_GIA_OZ", chuHienThi: "Hỏi chuyên gia OZ" }` (CEO quyết 13/12/2026: khách trả lời không rõ thì gợi ý hỏi chuyên gia OZ, không chuyển câu hỏi lòng vòng). `cauChuyenVai[]`: `{ khoa, vaiTroNguoiTraLoi: "CHUYEN_VIEN_XNK", vaiTroGoc, hinhThucThuThap }` — câu còn thiếu giao cho chuyên viên; `vaiTroGoc` là vai mà S5 đã gắn cho câu, để chuyên viên biết nên hỏi khách hay nhà cung cấp.

`dapAnDieuKien[]`: `{ neu[{ khoa, giaTri, dienGiai }], ma, canCuCau[] }`. Bảng dựng từ các câu trong `cauCoTheHoi` chưa có câu trả lời đứng được: mỗi lựa chọn của mỗi câu cho một nhánh với từng mã trong `giu[]`. Ứng viên không có câu nào phân biệt vẫn có nhánh riêng, ghi rõ `CHUA_PHAN_BIET`. **Mọi ứng viên còn sống phải nằm trong ít nhất một nhánh.** Nhánh không bao giờ nâng `bacDaChungMinh`. **Không nhánh nào được chọn sẵn hay đánh dấu là mặc định** (CEO quyết 13/12/2026: chỉ trả bảng rẽ nhánh).

### 4.2. Câu hỏi được phép

Một câu chỉ được vào `cauHoi` khi đủ cả sáu điều:

1. **Là câu dữ kiện** (`loaiCau: DU_KIEN`). Câu tham chiếu ("có thuộc nhóm X không") bị cấm theo ADR-0012; gặp dòng luật viết kiểu tham chiếu thì máy tự đi sang nơi được tham chiếu và hỏi dữ kiện của nơi đó (ca `s7-07`).
2. **Do lõi câu hỏi hiện có dựng** và có `canCuCau` (Luật `L2`). Câu do mô hình tự nghĩ không được vào đây.
3. **Tách được ứng viên:** `ungVienPhanBiet` có từ hai mã đang còn sống; mỗi lựa chọn ghi `giu[]` là các mã còn lại nếu khách chọn nó; hợp các `giu` phủ đủ `ungVienPhanBiet`; có ít nhất hai lựa chọn cho hai tập `giu` khác nhau.
4. **Chưa có câu trả lời đứng được** cho khoá đó (trừ câu xác nhận mâu thuẫn của R2).
5. **Chưa bị trả lời "không rõ"** bởi chính người đang trả lời.
6. **Có vai và hình thức thu thập** theo S5 (`vaiTroNguoiTraLoi`, `hinhThucThuThap`).

Thứ tự chọn câu: bậc thấp trước (nhóm 4 số, rồi phân nhóm 6 số, rồi dòng 8 số — ADR-0016 cấm lấy thông số bậc dưới chặn cửa bậc trên); trong cùng bậc thì theo `uuTien` của `lib/hop-dong-cau-hoi.js`.

### 4.3. Trần

- **Mỗi lượt tối đa `3` câu.** Đơn vị sinh câu có trần thấp hơn thì theo trần thấp hơn (S1b: `2` câu ở Bước 0; ADR-0016: `1` câu chốt bậc 4).
- **Mỗi ca tối đa `tranLuot` lượt hỏi, mặc định `4`** (CEO quyết 13/12/2026: "tối đa 4 lượt cho chắc chắn"). Hết trần thì lối ra là `CO_DIEU_KIEN` hoặc `CHUYEN_GIA`, không bao giờ là `DUNG_HOI`. `nhanTraLoi` là nơi duy nhất tăng `daHoi`: mỗi lượt có ít nhất một câu trả lời được nhận (kể cả "không rõ") tính một lượt.
- **Quyết định CEO 15/12/2026 (#3116 Việc F):** câu hỏi mở Bước 0 (`hoiMoBuoc0`, quy tắc G12) **không tính vào trần `4` lượt** khi tuỳ chọn `mienLuotHoiMo` (mặc định tắt, chỉ bật cùng `hoiMoBuoc0`) được kích hoạt. Các câu hỏi khác (nhận dạng nhóm, sổ tay, cây biểu) vẫn tính vào `daHoi` như cũ, nên một ca tối đa `5` câu và câu thứ `5` chỉ xuất hiện ở ca đã hỏi câu mở.
- Lượt `THU_LAI` và lượt bị từ chối vì bằng chứng không đứng được **không** tính vào `daHoi`.

## 5. Bằng chứng của dữ kiện

Mỗi dữ kiện mang `bangChung { loai, luot?, trich?, quyTac?, khoaCau?, value? }`:

| `loai` | Đứng được khi |
|---|---|
| `LOI_KHACH` | `trich` (từ 2 ký tự) nằm nguyên văn trong `vanBanKhach` vai `KHACH` (đúng lượt `luot` nếu có ghi). So sau khi chuẩn Unicode, hạ chữ thường, gộp khoảng trắng. |
| `TAI_LIEU` | Như trên nhưng trong `vanBanKhach` vai `TAI_LIEU` (tem, catalog, bảng thành phần khách gửi). |
| `MAY_SUY` | Có `quyTac` (tên luật tất định đã suy ra) **và** `trich` nằm nguyên văn trong `vanBanKhach`. |
| `LUA_CHON` | Chỉ khi `nguoiTraLoi` là `NGUOI`: người bấm chọn một lựa chọn trên giao diện, ghi `khoaCau` và `value`. |
| `TIEN_TRI` | Chỉ khi `nguoiTraLoi` là `KHACH_GIA_LAP` (thước đo). |

Luật:

1. Câu trả lời "không rõ" (`KHONG_RO`) không cần bằng chứng.
2. Dữ kiện có bằng chứng **không đứng được** thì máy đổi giá trị thành `KHONG_RO`, ghi `biDoiKhongRo: true`, giữ giá trị gốc ở `giaTriGui` và lý do ở `lyDoKhongHopLe` (ca `s7-03`). **Lần đầu** một câu bị như vậy thì lượt đó không tính vào `daHoi` và câu được hỏi lại. Đã hỏi lại `TRAN_HOI_LAI_KHI_BANG_CHUNG_BI_BAC` lần (hiện là `1`) mà bằng chứng của câu đó vẫn không đứng được thì câu được coi là "không rõ": lượt được tính, khoá vào `cauKhongRo`, dữ kiện ghi thêm `hetLanHoiLai: true`, và câu **không được hỏi nữa**. Dữ kiện vẫn không đứng được và không loại ứng viên nào. Mỗi ca chỉ được miễn tính `TRAN_LUOT_MIEN_TINH` lượt (hiện là `1`, ghi ở `luotHoi.luotMienTinh`) vì cả lượt bị bác bằng chứng; lượt như vậy sau đó vẫn tính vào `daHoi`, vì với khách bị hỏi lại cũng là một lượt. Nhờ hai trần này số lượt của một ca không bao giờ vượt `tranLuot` cộng `TRAN_LUOT_MIEN_TINH`. Lý do: người trả lời là mô hình thường trích lệch nguyên văn nhiều lần liền; không có trần này thì máy hỏi mãi một câu và ca bị treo (đo 14/12/2026 trên bộ ghép chuỗi với `qwen3:8b` đóng vai khách: `92` ca treo, cả `92` đều có bằng chứng bị bác; thẻ #3057).
3. **Chỉ dữ kiện đứng được mới được dùng để loại ứng viên.**
4. Hai dữ kiện đứng được trên cùng một khoá mà trái nhau là **mâu thuẫn** (R2, R3; ca `s7-05`, `s7-06`). Máy không chọn hộ bên nào.

Giới hạn phải nói rõ: ở kênh `CONG_MCP` máy chủ không nhìn thấy cuộc trò chuyện, nên `vanBanKhach` là do chatbot của khách gửi lên. Luật này không ngăn được một chatbot bịa cả lời khách. Điều nó làm được là buộc chatbot **ghi rõ khách đã nói câu nào**, biến suy đoán ngầm thành lời khai có thể soát lại.

## 6. Người trả lời là một vai thay được

| `nguoiTraLoi` | Kênh | Ai giữ lời khách | Bằng chứng dùng |
|---|---|---|---|
| `LLM_CUA_KHACH` | `CONG_MCP` | Chatbot của khách gửi lên | `LOI_KHACH`, `TAI_LIEU` |
| `LLM_NHA` | `TRO_LY`, `ZALO`, `ERP` | Máy chủ của mình | `LOI_KHACH`, `TAI_LIEU`, `MAY_SUY` |
| `NGUOI` | `ERP`, giao diện | Máy chủ của mình | `LUA_CHON`, `LOI_KHACH`, `TAI_LIEU` |
| `KHACH_GIA_LAP` | thước đo | Bộ ca thử | `TIEN_TRI`, `LOI_KHACH` |

Mọi người trả lời làm đúng một việc: nhận các câu trong `cauHoi`, trả cho mỗi câu một lựa chọn hoặc `KHONG_RO`, kèm bằng chứng. **Không người trả lời nào được chọn mã, chọn nhóm hay trả lời câu tham chiếu** (ADR-0012, Luật `L3`). Chọn mô hình nào cho vai `LLM_NHA` là việc đo bằng thước đo, không phải việc của khế ước.

## 7. Lớp trả ngay

Lượt đầu của một ca phải có câu trả lời **không cần mô hình ở máy chủ**: danh sách nhóm theo `thuTuDoc`, lối ra của lượt đầu (thường là `DUNG_HOI` với câu đầu tiên) và sổ ca. Lượt chạy nền bằng mô hình, nếu có, chỉ bổ sung vào cùng sổ ca; nó không được đổi lối ra đã trả theo hướng bỏ câu hỏi hay bỏ ứng viên mà không có câu luật.

## 8. Bất biến (cổng máy kiểm từng điều)

Bộ kiểm `kiemLoiRa` trong cổng là bản viết bằng mã của khế ước này. Mỗi mã vi phạm có ít nhất một ca phản chứng.

| Mã vi phạm | Điều bị cấm | Phản chứng |
|---|---|---|
| `CHOT_CON_NHIEU_UNG_VIEN` | Chốt khi còn hơn một ứng viên hoặc chưa tới bậc 8 | `pc-01` |
| `LOAI_BANG_DU_KIEN_KHONG_HOP_LE` | Loại ứng viên bằng dữ kiện không đứng được | `pc-02` |
| `CAU_THAM_CHIEU` | Hỏi câu tham chiếu | `pc-03` |
| `DIEU_KIEN_LAM_LOT_UNG_VIEN` | Bảng rẽ nhánh bỏ sót ứng viên còn sống | `pc-04` |
| `HOI_QUA_TRAN_LUOT` | Vẫn hỏi khi đã hết lượt | `pc-05` |
| `BANG_CHUNG_KHONG_CO_TRONG_LOI_KHACH` | Coi là đứng được một lời trích không có trong lời khách | `pc-06` |
| `CAU_KHONG_TACH_UNG_VIEN` | Hỏi câu mà mọi lựa chọn giữ cùng một tập ứng viên | `pc-07` |
| `HOI_LAI_DIEU_DA_CO` | Hỏi lại điều khách đã nói | `pc-08` |
| `ANH_XA_STATUS_SAI` | Ánh xạ lối ra sang `status` sai bảng mục 4.1 | `pc-09` |
| `CO_DIEU_KIEN_CHE_MAU_THUAN` | Trả lời có điều kiện khi dữ kiện còn trái nhau | `pc-10` |
| `QUA_TRAN_CAU_MOI_LUOT` | Hỏi quá 3 câu một lượt | `pc-11` |
| `BAC_VUOT_VET` | Ghi bậc đã chứng minh cao hơn vết đạt được | `pc-12` |
| `THIEU_GOI_Y_CHUYEN_GIA` | Trả lời có điều kiện mà thiếu gợi ý "Hỏi chuyên gia OZ", hoặc câu còn thiếu không giao cho chuyên viên | `pc-13` |
| `NHANH_CHON_SAN` | Đánh dấu một nhánh là mặc định hoặc chọn sẵn | `pc-14` |

Cổng còn bắt các mã không có ca phản chứng riêng: `CHOT_SAI_MA`, `CHOT_KHI_MAU_THUAN`, `CHOT_VET_KHONG_DAT`, `LOAI_KHONG_CAN_CU`, `LOAI_BANG_DU_KIEN_MAU_THUAN`, `DE_TRANG_THAI_BO_DI_BAC`, `HOI_LAI_CAU_DA_KHONG_RO`, `CAU_NGOAI_UNG_VIEN`, `CAU_KHONG_CAN_CU`, `LUA_CHON_NGOAI_UNG_VIEN`, `LUA_CHON_LAM_LOT_UNG_VIEN`, `MAU_THUAN_KHONG_HOI_XAC_NHAN`, `CO_DIEU_KIEN_KHI_CON_LUOT`, `CO_DIEU_KIEN_KHI_CHI_MOT_UNG_VIEN`, `NHANH_NGOAI_UNG_VIEN`, `NHANH_THIEU_DIEU_KIEN`, `NHANH_KHONG_CAN_CU`, `LY_DO_KHONG_KHOP`, `CHUYEN_GIA_CO_MA_CHOT`, `ANH_XA_PHAP_LY_SAI`, `HIEN_THI_SAI`, `THIEU_VAI_TRO`, `DU_KIEN_KHONG_HOP_LE_CON_GIA_TRI`.

## 9. Bộ ca mẫu

| Ca | Hàng | Lối ra | Điều ca này chốt |
|---|---|---|---|
| `s7-01` | Bóng đèn LED 9W, lượt đầu | `DUNG_HOI` | Còn hai dòng 8 số thì hỏi đúng một câu, mỗi lựa chọn ghi giữ dòng nào. |
| `s7-02` | Bóng đèn LED, lượt hai | `CHOT` | Dữ kiện có lời khách làm bằng chứng, vết đạt tới bậc 8, còn một dòng. |
| `s7-03` | Bóng đèn LED, chatbot tự suy | `DUNG_HOI` | Lời trích không có trong lời khách thì dữ kiện thành không rõ. |
| `s7-04` | Thép mạ dạng cuộn, khách không rõ chiều rộng | `CO_DIEU_KIEN` | Hết bốn lượt thì trả bảng rẽ nhánh phủ đủ 72.10 và 72.12, không chọn sẵn nhánh nào, gợi ý hỏi chuyên gia OZ. |
| `s7-05` | Thép mạ, mô tả ghi hai chiều rộng | `DUNG_HOI` | Dữ kiện trái nhau thì không loại nhóm nào, hỏi xác nhận. |
| `s7-06` | Thép mạ, hỏi rồi vẫn trái nhau | `CHUYEN_GIA` | Mâu thuẫn không gỡ được thì không rẽ nhánh. |
| `s7-07` | Động cơ 3 pha 15 kW | `DUNG_HOI` | Không hỏi lại số pha, công suất; dòng luật kiểu tham chiếu thành câu dữ kiện. |
| `s7-08` | Bộ quà tặng hai món | `CHUYEN_GIA` | Không đè lên `TACH_DONG` của bộ đi bậc. |
| `s7-09` | Bóng đèn LED 9W, đuôi xoáy E27, có tiền lệ lệch mã | `CO_DIEU_KIEN` | Khi bật `tienLeLechThanhDieuKien`: trả bảng gồm mã theo luật và mã tiền lệ lệch kèm số thông báo, lý do `TIEN_LE_LECH_MA`, không thành `CHOT`. |

Ca `s7-05` và `s7-06` rút từ thông báo 2151/TB-TCHQ (bộ kiểm chéo `nua-duc` bắt được ngày 13/12/2026).

## 10. Chỗ S7 chọn giữa các tài liệu đang nói khác nhau

| Điểm lệch | S7 theo | Lý do |
|---|---|---|
| Số câu tối đa (3 câu bắt buộc; 3 câu lượt đầu; 2 câu ở Bước 0; 1 câu chốt bậc 4) | Trần chung 3 mỗi lượt, đơn vị nào có trần thấp hơn thì giữ trần đó | Bốn con số nói về bốn chỗ khác nhau, không loại nhau. |
| "Chốt kèm giả định" (kế hoạch giai đoạn 2) và "mã dự kiến là chưa chốt" (hợp đồng kết quả) | Hợp đồng kết quả và `anhXaHopDongKetQua`: có giả định thì là `REVIEW`, không phải mã đã chốt | Mã bộ đi bậc đã làm đúng như vậy. |
| Ai trả lời (chatbot của khách; mô hình quyết định; người theo ba vai) | Một vai `nguoiTraLoi` chung, bốn giá trị | Ba tài liệu nói về ba kênh. |
| Câu do mô hình sinh trong `questions[]` (`factKeyNguon: llm`) và Luật `L2` cấm | Luật `L2`: câu của mô hình không được vào `cauHoi` của S7 | S7 chỉ nhận câu có `canCuCau`. |
| Dạng `facts` (mảng `{key, valueVi}` và đối tượng phẳng) | Mảng, thêm `bangChung` | Đối tượng phẳng không chở được bằng chứng. |

Các điểm lệch khác (hỏi mục đích sử dụng, tên cờ đi bảng viết hoa chưa khai, khế ước S5 còn ghi cờ chữ thường) không thuộc S7 và được nêu ở ADR-0018 để xử lý riêng.

## 11. Chưa làm và giới hạn

- Mới có lõi thuần và `12` ca kiểm ở `scripts/test-hoi-thoai.mjs`. Chưa có phần nối bộ đi bậc (điền `ungVien`, `vet`, `cauCoTheHoi` kèm `giu[]`), chưa có khách giả lập và kịch bản đo; mọi con số về hiệu quả phải chờ thước đo chạy.
- `tranLuot = 4` do CEO quyết; trần 3 câu mỗi lượt giữ theo hợp đồng kết quả. Cả hai chưa được đo; thước đo sẽ cho biết thực tế một ca cần mấy lượt.
- Luật bằng chứng không chặn được chatbot bịa lời khách ở kênh Cổng (mục 5).
- Câu hỏi phân biệt nhóm 4 số mới sinh được ở ít ca; S7 không sinh câu hỏi mới, nên với các ca đó lối ra sẽ thường là `CO_DIEU_KIEN`.
- Ca mẫu `s7-04`, `s7-05`, `s7-06`, `s7-08` dựng ứng viên bằng tay để minh hoạ luật; chỉ `s7-01`, `s7-02`, `s7-03`, `s7-07` có vết đi qua `kiemVet` thật.

## 12. Đổi khế ước

Đổi nghĩa một lối ra, một loại bằng chứng hay một trần là đổi khế ước: sửa tài liệu này, tệp mẫu và cổng trong cùng một PR, kèm số đo trước và sau của thước đo. Thêm trường thì không cần đổi `phienBan`; đổi nghĩa trường thì tăng `phienBan` của sổ ca.
