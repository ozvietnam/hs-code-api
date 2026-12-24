# Khế ước S8 — Cửa hợp nhất câu hỏi phân biệt

> **Quyết định kiến trúc:** [ADR-0019](../decisions/0019-cua-hop-nhat-cau-hoi.md). **Mô-đun:** `lib/tri-thuc/cua-cau-hoi.js` (thuần tất định, 0 lượt LLM, không mạng, không ghi). **Ca mẫu:** [`mau/s8-cua-hop-nhat-cau-hoi.json`](mau/s8-cua-hop-nhat-cau-hoi.json). **Cổng kiểm:** `scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs`. **Thước đo độ phủ:** `scripts/do-phu-cau-hoi.mjs`.
>
> **Trạng thái:** lõi và hai đầu đọc đã có, chưa nối đường khách nào. Cờ dự kiến khi nối: `hs_cua_cau_hoi` (viết thường cho tới khi PR nối khai cờ trong `data/luat/bang-co.json`).

## 1. Cửa này làm gì và không làm gì

Kho câu hỏi phân biệt đã có sẵn ở nhiều nguồn, mỗi nguồn một khuôn. Cửa đổi chúng về **một khuôn chung**, lọc, gộp trùng, xếp thứ tự rồi đưa cho tầng hội thoại S7 ([`s7-tang-hoi-thoai-dung-hoi-chot.md`](s7-tang-hoi-thoai-dung-hoi-chot.md)).

Cửa **không**:

- dựng chữ câu hỏi mới hay sửa nghĩa câu hỏi (Luật `L2`); việc duy nhất làm với chữ là bỏ phần gợi ý nhánh ở cuối câu của sổ tay;
- chọn nhóm, chọn mã (Luật `L3`); nó chỉ nói "nếu khách chọn lựa chọn này thì còn các mã nào";
- gọi mô hình, gọi mạng, ghi tệp;
- quyết hỏi hay chốt: đó là luật dừng của S7.

## 2. Giao diện

| Hàm | Vào | Ra |
|---|---|---|
| `hopNhatCauHoi({ ungVien, moTa, nguon? })` | `ungVien`: các mã còn sống theo thứ tự đọc; `moTa`: mô tả hàng; `nguon`: tên các đầu đọc (mặc định tất cả) | `{ phienBan, cauCoTheHoi[], biLoc[], thongKe }` |
| `gopCau(ds, { ungVien })` | `ds`: câu ở khuôn chung | `{ cauCoTheHoi[], biLoc[], thongKe }` |
| `apDungTraLoi(conSong, cau, giaTri)` | tập mã còn sống, một câu, giá trị khách chọn | `{ conSong[], biLoai[{ ma, canCuCau, duKien }] }` |
| `phanLoaiCau(noiDung)` | chữ câu hỏi | `'DU_KIEN'` hoặc `'THAM_CHIEU'` |
| `cauTachDuoc(cau, conSong)` | một câu, tập mã còn sống | đúng / sai |
| `dauDocSoTay`, `dauDocSoiTruc`, `dauDocLopDiBang`, `dauDocRanhGioiPn6`, `dauDocSoTayBacSau`, `dauDocBangQuyetDinh`, `dauDocBanDo4So` | `{ ungVien, moTa }` | `{ cau[], biLoc[] }` |

Mọi hàm không sửa đầu vào và cho cùng kết quả khi chạy lại. `cauCoTheHoi` đặt thẳng vào sổ ca S7; `biLoai` đặt thẳng vào `ungVien.biLoai` của sổ ca.

## 3. Khuôn chung của một câu

| Trường | Nghĩa |
|---|---|
| `khoa` | khoá dữ kiện, ổn định qua các lượt. Sổ tay: `phanBietNhom:<cặp mã xếp tăng>:<8 ký tự băm của nguồn và lời trích>`. Trục: `truc:<tên trục>` |
| `nguon` | tên đầu đọc: `SO_TAY`, `SOI_TRUC`, … |
| `doTin` | một trong `NGUOI_DUYET`, `CLAUDE_DUYET`, `AI_DA_KIEM`, `LUAT_SUY`, `AI_NHAP` (xếp theo `THU_TU_DO_TIN`) |
| `loaiCau` | cửa gán; câu ra khỏi cửa luôn là `DU_KIEN` |
| `noiDung` | chữ câu hỏi tới khách, tối đa `600` ký tự, **không chứa chữ gợi ý nhánh** |
| `ungVienPhanBiet[]` | các mã câu này phân biệt, xếp tăng |
| `luaChon[]` | `{ value, labelVi, giu[] }`; `giu` là các mã thuộc `ungVienPhanBiet` còn lại nếu khách chọn lựa chọn này |
| `canCuCau[]` | `{ nguon, trich, idCau? }`; `trich` là nguyên văn chữ luật hoặc chữ sổ tay làm căn cứ |
| `vaiTroNguoiTraLoi` | `KHACH_MUA`, `NHA_CUNG_CAP` hoặc `CHUYEN_VIEN_XNK` |
| `hinhThucThuThap` | `CHON_1_CHAM`, `CHUP_TEM_NHAN`, `TAI_MSDS_CATALOG` hoặc `NHAP_THONG_SO_SO` |
| `tacDongThue?` | nếu nguồn có: chênh thuế giữa các nhánh, dùng để xếp thứ tự |
| `uuTien` | cửa gán: `1` là câu nên hỏi trước |
| `trungVoi?` | cửa gán: các câu đã gộp vào câu này |

### 3.1 Ô lối ra

Câu chỉ được gửi khi khách có câu trả lời thật. Câu chọn ô mà còn mã sống nằm ngoài `ungVienPhanBiet` thì cửa thêm một ô cuối `{ value: '__KHAC__', labelVi: 'Không phải loại nào ở trên', giu }`, thêm ở một chỗ (`gopCau`) cho mọi nguồn. Câu đã có ô "Không" hoặc ô `KHAC`, và câu khoảng số, thì không thêm.

`giu` của ô này là **toàn bộ** `ungVienPhanBiet`: chọn nó không loại mã nào. Nhãn các ô là chữ viết gọn, khách không thấy hàng mình trong đó chưa phải bằng chứng hàng nằm ngoài chữ luật: băng dính là 39.19 dù nhãn chỉ ghi "tấm, màng, dải"; nho khô là 08.06 ("tươi hoặc khô") dù trục bảo quản chỉ có ô tươi và ô đông lạnh. Cùng lẽ với nhánh Không của câu một chiều ở mục 4.1. Luật dừng S7 không đưa ô này vào bảng trả lời có điều kiện.

## 4. Đầu đọc

Một đầu đọc là một hàm `({ ungVien, moTa }) => { cau[], biLoc[] }` đăng ký trong `DAU_DOC` của mô-đun. Luật của đầu đọc:

1. **Chỉ đổi khuôn.** Chữ câu hỏi lấy nguyên từ nguồn hoặc từ lõi dựng câu sẵn có; không viết câu mới.
2. **`giu[]` lấy từ dữ liệu gốc** (trường nhánh, trường nút, khoảng số), không đọc từ chữ hiển thị.
3. **Không đổi được thì ghi vào `biLoc` kèm lý do**, không bỏ im lặng.
4. **Giữ nhãn độ tin của nguồn.** Không nâng nhãn.
5. Kho mới mà đầu đọc mở phải có tên trong `data/lop-kho.json`.

### 4.1 Hai đầu đọc đã có

- **`SO_TAY`** — gọi `cauPhanBietUngVien` của `lib/hop-dong-cau-hoi.js` (lõi dựng câu sẵn có), tối đa `5` ứng viên. Với mỗi câu loại `PHAN_BIET` trên hai mã 4 số: bỏ chữ gợi ý ở cuối câu; tìm lại bản ghi gốc trong sổ tay (`lib/so-tay-gates.js`, `loadSoTay`) bằng cách tính lại khoá; `phanBiet` cho nhánh Có theo `neuCo`, nhánh Không theo `neuKhong`; `loaiTru` cho nhánh Có là nhóm ở `sangNhom`. **Câu một chiều:** bản ghi có gốc là một câu loại trừ của chú giải (mọi bản ghi `loaiTru`, và bản ghi `phanBiet` chép lại một bản ghi `loaiTru` của cùng sổ tay, tức cùng khoá) chỉ nói "hàng là X thì sang nhóm kia". Nó không nói gì về hàng không phải X. Với các bản ghi đó nhánh Không giữ **cả hai** nhóm và câu mang `motChieu: true`; chỉ nhánh Có loại được nhóm. Lý do và số đo: đo với mô hình thật đóng vai khách (thẻ #3057, `qwen3:8b`, 14/12/2026) có `139` ca rơi nhóm đúng ngay trong cửa sổ vì nhánh Không của loại câu này ("hàng là sôcôla trắng?" trả lời Không thì nhóm 17.04 bị loại, trong khi kẹo mềm vẫn thuộc 17.04); người trả lời tất định che mất lỗi vì nó trả lời theo mã đúng chứ không theo sự thật của hàng. **Khai hai chiều có căn cứ nhánh Không (thẻ `#3109`):** bản ghi `phanBiet` là hai chiều thật khi khai `haiChieu: true` kèm `trichKhong` nguyên văn và `nguonKhong`; thiếu một trong hai trường đó thì không được coi là hai chiều. Bản ghi khai hai chiều hợp lệ cho nhánh Không theo `neuKhong`, không mang `motChieu`, và `canCuCau` chứa cả hai lời trích. **Tiêu chí soát bắt buộc cho các lô tiếp theo (phép thử điều kiện bắt buộc của `neuCo`):** nhánh `KHONG` loại `neuCo` chỉ đúng khi điều kiện được hỏi là điều kiện bắt buộc cho **mọi** hàng thuộc `neuCo` (nếu có loại hàng thuộc `neuCo` không thoả điều kiện — như buttermilk chưa lên men vẫn thuộc `04.03`, hay câu gộp tiền giả định như rơ moóc cho `84.74` — thì không được khai `haiChieu`); cổng máy không tự kiểm được ý này, nên người soát phải kiểm tay từng bản ghi và ghi rõ đã kiểm. Bản ghi `phanBiet` chưa khai `haiChieu` và không có gốc loại trừ giữ hai chiều như cũ. Không tìm được bản ghi gốc hoặc nhánh không rõ một-một thì lọc với `KHONG_RO_NHANH`; dạng câu khác thì `CHUA_HO_TRO_DANG_CAU`.
- **`SOI_TRUC`** — đọc ràng buộc từ chữ tên nhóm bằng `rangBuocCuaNhom` của `lib/tri-thuc/soi-truc.js`. Trục trạng thái có từ hai nhóm mang ràng buộc thành một câu, mỗi trạng thái một lựa chọn. Trục thông số thành câu khoảng số với nhãn "Dưới X", "Từ X trở lên", "Từ X đến dưới Y". Trục chỉ hỏi của `soi-truc.js` bị lọc với `TRUC_CHI_HOI` (ràng buộc không đủ chắc để loại nhóm); khoảng số không theo quy ước từ-đến-dưới bị lọc với `NGUONG_KHAC_QUY_UOC`. Căn cứ là nguyên văn tên nhóm trong biểu thuế, độ tin `LUAT_SUY`.

### 4.2 Năm đầu đọc mở rộng (thẻ `#3010`, phiếu [`mui-s8-cua-hop-nhat-cau-hoi.md`](../giao-viec/mui-s8-cua-hop-nhat-cau-hoi.md))

| Tên | Mô-đun | Nguồn | Ghi chú |
|---|---|---|---|
| `LOP_DI_BANG` | `lib/tri-thuc/dau-doc-cau-hoi/lop-di-bang.js` | `data/ho-so-ma/lop-di-bang/<chương>/cau-khach.jsonl` + `data/luat-goc/bieu.jsonl` | `giu[]` suy từ `nut` (giải nút `:td*` qua cây biểu); phủ bậc 4, 6, 8 số; độ tin `AI_DA_KIEM` |
| `RANH_GIOI_PN6` | `lib/tri-thuc/dau-doc-cau-hoi/ranh-gioi-pn6.js` | `data/ho-so/ranh-gioi/<6 số>.json` (qua `loadRanhGioiDuyet`) | bậc 8 số trong cùng phân nhóm 6 số; giữ nguyên `duyet.boi` (`CLAUDE_DUYET` đi qua, `MAY_KIEM` bị lọc `NGUON_CHUA_DUYET`) |
| `SO_TAY_BAC_SAU` | `lib/tri-thuc/dau-doc-cau-hoi/so-tay-bac-sau.js` | `tieuChi6[]`, `dong8[]` của `data/so-tay/<4 số>.json` (qua `loadSoTay`) | bậc 6 số và bậc 8 số thuần sổ tay; không trộn `ranh-gioi`; giữ nhãn độ tin thận trọng nhất |
| `BANG_QUYET_DINH` | `lib/tri-thuc/dau-doc-cau-hoi/bang-quyet-dinh.js` | `data/conflict-tables.json` + `data/decision-tables/<4 số>.json` | `verified: true` mang nhãn `NGUOI_DUYET`, `verified: false` giữ `AI_NHAP` để cửa lọc `NGUON_CHUA_DUYET` (ADR-0017) |
| `BAN_DO_4SO` | `lib/tri-thuc/dau-doc-cau-hoi/ban-do-4so.js` | `data/do-thi/ban-do-4so/<4 số>.json` | giữ nhãn `AI_NHAP`: vào cửa để được đếm, bị lọc `NGUON_CHUA_DUYET` cho tới khi được duyệt |

## 5. Luật lọc

Câu bị lọc luôn nằm trong `biLoc[]` với một lý do. Số câu vào bằng số câu hỏi được cộng số câu bị lọc ở khâu gộp.

| Lý do | Khi nào | Ai ghi |
|---|---|---|
| `CAU_THAM_CHIEU` | chữ câu gọi tới nhóm, phân nhóm, chương, phần, mã hay chú giải | khâu gộp |
| `CAU_HAI_VE` | câu chọn giữa hai vế mà lựa chọn lại là Có / Không: dạng có dấu phẩy ("là A, hay là B?"), và dạng không dấu phẩy ("Là A hay B?") khi câu có chữ "hay" mà không kết bằng "không?" hoặc "chưa?" và không mở bằng "có phải" | khâu gộp |
| `NGUON_CHUA_DUYET` | `doTin` không thuộc `DO_TIN_DUOC_HOI` | khâu gộp |
| `THIEU_CAN_CU` | không có `canCuCau`, hoặc có mục thiếu `trich` | khâu gộp |
| `THIEU_VAI_TRO` | thiếu hoặc sai `vaiTroNguoiTraLoi`, `hinhThucThuThap` | khâu gộp |
| `KHONG_TACH_UNG_VIEN` | câu không tách được tập mã còn sống (mục 5.1) | khâu gộp |
| `TRUNG_CAU` | đã có câu cùng khoá, hoặc cùng tập mã và cùng chữ | khâu gộp |
| `THIEU_KHOA_HOAC_CHU` | thiếu `khoa` hoặc `noiDung` rỗng | khâu gộp |
| `KHONG_RO_NHANH` | không tìm được nhánh một-một từ bản ghi gốc | đầu đọc |
| `CHUA_HO_TRO_DANG_CAU` | dạng câu đầu đọc chưa đổi được | đầu đọc |
| `TRUC_CHI_HOI` | trục chỉ dùng để hỏi, không đủ chắc để loại | đầu đọc |
| `NGUONG_KHAC_QUY_UOC` | khoảng số không theo quy ước từ-đến-dưới | đầu đọc |
| `DAU_DOC_LOI` | đầu đọc ném lỗi; các đầu đọc khác vẫn chạy | cửa |

### 5.1 Câu dữ kiện và câu tham chiếu

`phanLoaiCau` trả `THAM_CHIEU` khi chữ câu khớp một trong các khuôn: "nhóm" kèm số dạng hai-chấm-hai (kể cả "các nhóm từ … đến …"), "phân nhóm" kèm bốn chữ số, "chương" kèm số, "Phần" kèm số La Mã viết hoa, "mã" kèm bốn chữ số, "chú giải". Còn lại là `DU_KIEN`. Luật chỉ xét `2.400` ký tự đầu và chịu được chữ `40.000` từ lặp dưới `2` giây (Luật 9, quy tắc 6b).

### 5.2 Câu tách được ứng viên

`cauTachDuoc` đúng khi: `ungVienPhanBiet` có từ hai mã và mã nào cũng cùng nhánh với một mã còn sống; có từ hai lựa chọn; lựa chọn nào cũng giữ ít nhất một mã và chỉ giữ mã trong `ungVienPhanBiet`; mọi mã được ít nhất một lựa chọn giữ; có ít nhất hai lựa chọn giữ hai tập khác nhau.

## 6. Gộp trùng và xếp thứ tự

- **Trùng** khi cùng `khoa`, hoặc cùng tập mã và cùng chữ sau khi chuẩn hoá (chữ thường, gọn khoảng trắng, bỏ dấu chấm câu cuối). Giữ câu có độ tin cao hơn, gộp `canCuCau` của hai câu, ghi `trungVoi`. Hai câu **khác chữ** trên cùng một cặp mã là hai dữ kiện khác nhau, không gộp.
- **Xếp** lần lượt theo: bậc mã thấp trước (4 số trước 6 số trước 8 số); câu đụng tới mã đứng đầu thứ tự đọc trước; tổng vị trí hai mã gần đầu nhất; độ tin cao trước; chênh thuế lớn trước; cuối cùng theo `khoa` cho ổn định. `uuTien` đánh từ `1`.

## 7. Áp câu trả lời

`apDungTraLoi(conSong, cau, giaTri)`:

1. Tìm lựa chọn có `value` bằng `giaTri`. Không có, hoặc `giaTri` là `KHONG_RO`, thì trả nguyên tập, không loại gì.
2. Các mã bị bỏ là `ungVienPhanBiet` trừ `giu` của lựa chọn đó.
3. Một mã còn sống bị loại khi nó nằm dưới một mã bị bỏ và không cùng nhánh với mã nào được giữ. Mã ngoài phạm vi của câu không đổi. Mã 8 số bị loại theo nhóm 4 số của nó.
4. Nếu loại xong không còn mã nào thì **không loại gì**; tầng hội thoại xử lý như một mâu thuẫn (S7, luật R4b).
5. Mỗi mã bị loại mang `canCuCau` của câu và `duKien: [khoa]`.

Cửa không kiểm bằng chứng của câu trả lời; việc đó là của `nhanTraLoi` và `kiemBangChung` ở `lib/tri-thuc/hoi-thoai.js`. Chỉ dữ kiện đã qua kiểm bằng chứng mới được đưa vào `apDungTraLoi`.

## 8. Bất biến và mã vi phạm

Cổng kiểm cho đầu ra thật của mọi ca mẫu qua hai bộ kiểm bất biến và chứng minh mỗi mã dưới đây bắt được bằng một ca phản chứng.

| Mã vi phạm | Nghĩa |
|---|---|
| `GOI_Y_NHANH_TRONG_CAU` | chữ câu tới khách còn chữ gợi ý nhánh |
| `CAU_THAM_CHIEU_LOT` | câu tham chiếu lọt vào danh sách hỏi |
| `NGUON_CHUA_DUYET_LOT` | câu chưa duyệt lọt vào danh sách hỏi |
| `KHONG_TACH_UNG_VIEN` | câu trong danh sách hỏi không tách được ứng viên |
| `THU_TU_SAI` | `uuTien` không liên tục từ `1` theo thứ tự danh sách |
| `THIEU_CAN_CU` | câu không có căn cứ hoặc căn cứ thiếu lời trích |
| `THIEU_VAI_TRO` | thiếu vai người trả lời hoặc hình thức thu thập |
| `TRUNG_KHOA` | hai câu cùng khoá trong danh sách hỏi |
| `CAN_CU_KHONG_GHIM` | căn cứ của câu trục không khớp nguyên văn tên nhóm trong kho luật |
| `GIU_TRAI_CHU_LUAT` | lựa chọn "dưới ngưỡng" giữ một nhóm mà chữ tên nhóm ghi từ ngưỡng đó trở lên |
| `NHANH_KHONG_KHOP_SO_TAY` | nhánh Có, Không của câu sổ tay không khớp bản ghi gốc; với câu một chiều: nhánh Không không giữ đủ cả hai nhóm, hoặc câu thiếu `motChieu: true` |
| `HAI_CHIEU_THIEU_CAN_CU_KHONG` | bản ghi sổ tay khai hai chiều hoặc câu hai chiều từ gốc loại trừ nhưng thiếu căn cứ nguyên văn cho nhánh Không trong sổ tay hoặc trong `canCuCau` |
| `NHANH_KHONG_KHOP_NGUON` | tập mã `giu[]` của câu nguồn mới (`LOP_DI_BANG`, `RANH_GIOI_PN6`, `SO_TAY_BAC_SAU`, `BANG_QUYET_DINH`) không khớp dữ liệu gốc |
| `LY_DO_LOC_LA` | lý do lọc không thuộc bảng ở mục 5 |
| `MAT_UNG_VIEN` | sau khi áp câu trả lời, có mã không nằm ở phần còn sống lẫn phần bị loại |
| `LOAI_NGOAI_PHAM_VI` | loại một mã nằm ngoài phạm vi của câu |
| `LOAI_THIEU_CAN_CU` | mã bị loại không mang căn cứ và khoá dữ kiện |
| `LOAI_SACH_UNG_VIEN` | loại hết ứng viên |
| `KHONG_RO_MA_VAN_LOAI` | trả lời không rõ mà vẫn loại mã |
| `LOI_RA_SAI` | câu chọn ô còn mã sống nằm ngoài mà thiếu ô lối ra, ô lối ra không đứng cuối hoặc không giữ đủ mã của câu, hoặc câu không cần mà lại có (mục 3.1) |

## 9. Tài sản bắt buộc tái sử dụng

Không viết lại các phần sau; chỉ gọi:

- `lib/hop-dong-cau-hoi.js` (`cauPhanBietUngVien`): nơi dựng chữ câu hỏi của sổ tay.
- `lib/so-tay-gates.js` (`loadSoTay`): đọc sổ tay.
- `lib/tri-thuc/soi-truc.js` (`rangBuocCuaNhom`, `TRUC_TRANG_THAI`, `TRUC_THONG_SO`): đọc trục từ chữ tên nhóm.
- `lib/tri-thuc/ghim-toa-do.js` (`chu`): lấy nguyên văn chữ luật theo toạ độ.
- `lib/tri-thuc/phan-vai-cau-hoi.js` (`ganVaiTroCauHoi`): gán vai người trả lời cho đầu đọc mới.
- `lib/tri-thuc/hoi-thoai.js`: sổ ca, luật bằng chứng, luật dừng của S7.
- `lib/tri-thuc/cac-truong-hop.js` (`lapCacTruongHop`, `thuTuDoc`): tập ứng viên và thứ tự đọc.

## 10. Thước đo độ phủ

`node scripts/do-phu-cau-hoi.mjs [--buoc=1] [--n=5] [--nguon=SO_TAY,SOI_TRUC]` trên nửa thử của kho thông báo phân loại, kênh tiền lệ của phễu tắt. Với mỗi ca có nhóm đúng nằm trong `n` nhóm đọc đầu, đếm:

- `coCau`: ca có ít nhất một câu hỏi được;
- `coCauDungNhomDung`: ca có câu đụng tới nhóm đúng;
- `capDoiThu`, `capCoCauTach`: số cặp (nhóm đúng, đối thủ) và số cặp có câu mà một lựa chọn giữ nhóm đúng, bỏ đối thủ;
- `tachHet`: ca mà mọi đối thủ đều có câu tách;
- câu bị lọc theo lý do; các cặp chưa có câu tách, xếp theo số ca.

Số gốc ngày 13/12/2026 (hai đầu đọc) ghi ở ADR-0019. **Hai số phải tăng khi thêm đầu đọc: `tachHet` và `capCoCauTach`.** Thêm đầu đọc mà hai số không tăng thì đầu đọc đó chưa có ích cho đường này và phải nói rõ trong PR.

## 11. Nối vào đường khách

- Mũi này không nối đường nào. Khi nối: một đầu nối duy nhất, đi cùng tầng hội thoại S7, sau cờ mặc định tắt `hs_cua_cau_hoi`; tắt cờ thì đầu ra trùng từng byte với bản chính; chạy bóng trước (Luật `L1`, `L5`).
- Tệp nào có chữ `questionVi:` vẫn phải khai theo Luật `L2`. Đầu đọc không dựng `questionVi`; nó đọc trường đó từ lõi sẵn có.
- Nối vào Cổng nằm ở repo `ozplugin`, ngoài phạm vi repo này.

## 12. Giới hạn đã biết

- Mới có hai đầu đọc; số độ phủ là sàn.
- Đầu đọc `SO_TAY` chỉ xét `5` ứng viên đầu và tối đa hai câu mỗi cặp, theo giới hạn của lõi sẵn có.
- Luật nhận câu tham chiếu dựa trên chữ; câu tham chiếu viết vòng có thể lọt. Chưa có người rà mẫu.
- Cửa không biết câu nào khách đã trả lời; lọc câu đã hỏi là việc của sổ ca S7.
- Thước đo độ phủ không đo khách có trả lời được hay trả lời đúng không; phần đó thuộc thước đo khách giả lập của S7.
