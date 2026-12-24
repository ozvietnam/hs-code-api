# Khế ước S9 — Bộ ghép chuỗi: một lượt hội thoại đi qua đủ các mảnh đã có

> **Quyết định kiến trúc:** [ADR-0021](../decisions/0021-ghep-chuoi-hoi-thoai.md). **Mô-đun:** `lib/tri-thuc/ghep-chuoi.js` (0 lượt LLM, không ghi). **Ca mẫu:** [`mau/s9-ghep-chuoi.json`](mau/s9-ghep-chuoi.json). **Cổng kiểm:** `scripts/kiem-hop-dong-s9-ghep-chuoi.mjs`. **Thước đo:** `scripts/do-hoi-thoai.mjs --dieu-phoi=ghep-chuoi`.
>
> **Trạng thái:** mô-đun đã có và đã đo; đã nối vào `/api/classify` qua `lib/tri-thuc/noi-ghep-chuoi.js` sau cờ `HS_GHEP_CHUOI` (mặc định tắt, khai ở `data/luat/bang-co.json`).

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
| `locCauHoi` | hàm của kênh gọi: nhận một câu, trả lý do câu đó không hỏi được ở kênh (ví dụ quá dài so với chỗ kênh hiển thị) hoặc `null`; câu bị từ chối ghi vào `ghepChuoi.cauBoQua` |

| `nhanDangNhom` | `true` thì bật câu nhận dạng nhóm (G10) và luật không chốt khi nhóm do khách nhận dạng (G11). **Mặc định tắt**: tắt thì mô-đun chạy y như trước. Đầu nối đường khách (mục 8) chưa bật tuỳ chọn này |
| `xacNhanMotNhom` | `true` (và `nhanDangNhom` bật) thì không bao giờ chốt khi nhóm 4 số chưa được khách xác nhận, kể cả cửa sổ chỉ có `1` nhóm (Việc C). **Mặc định tắt** |
| `loiThoatCayBieu` | `true` (và `nhanDangNhom` bật) thì câu cây biểu đầu tiên dưới nhóm khách nhận dạng có lựa chọn lối thoát `"Không mục nào đúng với hàng của tôi"` (`KHONG_MUC_NAO_DUNG`, quy tắc G13). **Mặc định tắt** |
| `xacNhanLechChuong` | `true` (và `nhanDangNhom` bật) thì khách chọn ở câu nhận dạng một nhóm khác chương với nhóm còn đứng đầu cửa sổ sẽ được hỏi lại một câu xác nhận hai nhóm trước khi máy đi theo (quy tắc G14, `#3057`). **Mặc định tắt** |
| `hoiMoBuoc0` | `true` (và `nhanDangNhom` bật) thì bật câu hỏi mở của Bước 0 (G12). **Mặc định tắt**: tắt thì mô-đun chạy y như trước |
| `hoiMoNgayKhiKhongNghia` | tuỳ chọn phụ của G12 để so phương án (b) trong thước đo: hỏi mở ngay lượt đầu khi lời mở đầu có dưới `3` từ có nghĩa |
| `hieuHangBuoc0` | chỉ dùng trong test: tiêm kết quả `hieuHangBuoc0` cố định |

Các hàm khác: `chuCuaKhach(soCa)`, `laMoDauKhongNghia(moDau)`, `bacNhom(soCa, opts)`, `haChotKhiKhachNhanDang(kq)`.

## 3. Một lượt đi thế nào

Mỗi lượt là **hàm thuần của sổ ca**: tính lại từ đầu từ chữ của khách và các dữ kiện, không giữ trạng thái riêng.

0. **Bộ đi bậc tự đi trước** (cầu nối S7 nguyên bản). Nếu nó chốt được bằng vết đạt tới bậc 8 thì lấy kết quả đó.
1. **Chữ tìm ứng viên** = lời mô tả của khách và chữ tài liệu qua mọi lượt, **không gồm** các lượt trả lời câu hỏi đóng (lượt có `traLoiCho`). Quá `4.000` ký tự thì giữ lời mở đầu và phần mới nhất, bỏ phần giữa.
2. **Cửa sổ ứng viên bậc 4** = `SO_NHOM_HOI` nhóm đầu của `thuTuDoc` do `lapCacTruongHop` trả (mã trùng được gộp).
3. **Câu hỏi** = `hopNhatCauHoi` của cửa S8 trên cửa sổ.
4. **Áp dữ kiện:** mỗi dữ kiện đứng được trong sổ ca (đã qua `kiemBangChung`, không phải "không rõ", không mâu thuẫn) có câu cùng khoá thì đi qua `apDungTraLoi`. Nhóm bị loại mang căn cứ của câu, khoá dữ kiện và `bac: 4`.
5. **Trượt cửa sổ:** nếu một dữ kiện bác **mọi** nhóm còn sống (lựa chọn khách chọn không giữ nhóm nào, và mọi nhóm còn sống đều thuộc phạm vi của câu), đó là bằng chứng nhóm đúng nằm ngoài cửa sổ. Cả cửa sổ bị loại bằng chính dữ kiện đó, rồi cửa sổ lấy `SO_NHOM_HOI` nhóm kế tiếp của thứ tự đọc và áp lại các dữ kiện. Tối đa `TRAN_TRUOT` lần mỗi lượt.
5b. **Câu nhận dạng nhóm (G10, chỉ khi `nhanDangNhom` bật).** Trước bước 3, bộ ghép chuỗi áp lần lượt các câu nhận dạng đã có câu trả lời đứng được, bắt đầu từ cửa sổ đầu: khách chọn một nhóm thì còn đúng nhóm đó (sang chặng `BAC_6_8`); khách chọn "Không mô tả nào ở trên đúng" thì cả cửa sổ bị loại và cửa sổ trượt; hết thứ tự đọc thì `HET_UNG_VIEN`. Cửa sổ hiện tại chưa từng được hỏi câu nhận dạng thì lượt này hỏi đúng một câu đó.
5c. **Câu hỏi mở của Bước 0 (G12, chỉ khi `nhanDangNhom` và `hoiMoBuoc0` cùng bật).** Khi khách đã được hỏi câu nhận dạng cửa sổ đầu và trả lời `"không rõ"` hoặc `"không mô tả nào ở trên đúng"` (chưa chọn nhóm nào, chưa từng hỏi câu mở trong ca, còn lượt hỏi và `hieuHangBuoc0` có `cauHoiMoCua4So`), lượt này hỏi đúng một câu mở của Bước 0, đi một mình. Câu trả lời có thêm từ có nghĩa mới được tính vào `chuCuaKhach` để tính lại thứ tự đọc; các nhóm khách đã gạt bằng `"không mô tả nào"` vẫn bị loại nếu xuất hiện lại.
6. **Rẽ theo số nhóm còn sống:**

| Chặng (`ghepChuoi.chang`) | Khi nào | Làm gì |
|---|---|---|
| `BO_DI_BAC_CHOT` | bước 0 chốt được | trả nguyên kết quả của cầu nối S7 |
| `BAC_4` | còn từ hai nhóm | dựng lại câu hỏi trên các nhóm còn sống, đặt `ungVien` và `cauCoTheHoi` vào sổ ca, gọi `quyetLoiRa` của S7: hỏi tiếp hoặc trả lời có điều kiện |
| `BAC_6_8` | còn đúng một nhóm | gọi cầu nối S7 với `nhom4DauVao` là nhóm đó (đường T2 của bộ đi bậc, phễu của bộ đi bậc không chạy lại; câu mà `chuanHoaB0` không đọc được, ví dụ tên tiếng Trung, thì dùng lại điều `hieuHangBuoc0` đã hiểu ở bước 1); giữ các nhóm đã loại ở bậc 4 trong `ungVien.biLoai`; gọi `quyetLoiRa` |
| `HET_UNG_VIEN` | mọi cửa sổ đều bị dữ kiện bác và thứ tự đọc đã hết | không còn nhóm sống; `quyetLoiRa` chuyển chuyên gia với lý do hết ứng viên |
| `BO_DI_BAC_TU_DAU` | thứ tự đọc rỗng hoặc bậc 4 lỗi | giữ kết quả của bước 0; lỗi được ghi ở `ghepChuoi.loiBac4`, không nuốt |

Sổ ca được ghi thêm `ghepChuoi { phienBan, chang, docDau[], conSongBac4[], soCauBac4, soLanTruot, nhom4?, coLapBang?, loiBac4?, cauBoQua[]?, choXet[]?, hoiNhanDang?, hoiMoBuoc0?, bacNhomNhanDang?, haChot? }`. Năm trường cuối chỉ có khi `nhanDangNhom` / `hoiMoBuoc0` / `loiThoatCayBieu` bật: `choXet` là các nhóm của thứ tự đọc chưa vào cửa sổ; `hoiNhanDang` là khoá của câu nhận dạng vừa gửi; `hoiMoBuoc0` là khoá câu hỏi mở Bước 0 vừa gửi (`hoiMoBuoc0`); `bacNhomNhanDang` ghi khoá câu cây biểu vừa dùng để bác nhóm khách nhận dạng (G13); `haChot` ghi lý do một lối ra `CHOT` bị hạ (G11, G12). Khi nhóm khách chọn trái với một dữ kiện khác, sổ ca có thêm `mauThuanNhanDang` (khoá của câu nhận dạng). `coLapBang` nhận thêm giá trị `KHACH_NHAN_DANG`. `cauBoQua` là các câu tách được nhưng không hỏi, mỗi mục ghi `khoa` và `lyDo` (`CUNG_CAU_DA_HOI`, `CUNG_CAU_TRONG_DANH_SACH`, `DA_NHAN_DIEN_NHOM`, hoặc lý do của kênh gọi). Nhóm bị loại nhờ quy tắc G8 mang thêm `cungCau` (khoá của câu được áp theo). `docDau` là mọi nhóm đã từng vào cửa sổ trong lượt, theo thứ tự đọc. `coLapBang` là `CHI_MOT_NHOM_DOC_DAU` hoặc `LOAI_TRU_TRONG_NHOM_DOC_DAU`.

## 4. Luật

- **G0. Bằng chứng khẳng định thắng loại trừ.** Bộ đi bậc tự chốt được thì dùng kết quả đó, không đi đường loại trừ.
- **G1. Câu trả lời câu đóng không làm xáo cửa sổ.** Câu trả lời "Có", "Dưới 600 mm" tác động qua `apDungTraLoi`, không qua tìm kiếm. Nó chỉ có thể làm cửa sổ **trượt thêm** (G5); các nhóm đã từng vào cửa sổ giữ nguyên vị trí ở đầu `docDau`.
- **G2. Chỉ loại bằng dữ kiện đứng được.** Bằng chứng không đứng được và câu trả lời "không rõ" không loại nhóm nào. Câu khách đã nói "không rõ" không được hỏi lại (luật của S7).
- **G3. Mọi câu tới khách đi qua cửa S8 hoặc bộ đi bậc,** rồi qua luật câu hỏi của S7. Bộ ghép chuỗi không dựng chữ câu hỏi (Luật `L2`). Ngoại lệ nằm ở hai đầu đọc chuyên trách của S9 và Bước 0: câu nhận dạng nhóm của G10 do đầu đọc `lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js` dựng, và câu hỏi mở của G12 lấy **nguyên văn** `noiDung`, `canCuCau`, `vaiTroNguoiTraLoi`, `hinhThucThuThap` từ `lib/tri-thuc/buoc-0-hieu-hang.js` (`cauHoiMoCua4So`, vì câu mở không có lựa chọn nên chưa đi qua phép "tách được" của S7). Cổng S9 kiểm riêng hình dạng hai loại câu này ở mọi lượt (`CAU_KHONG_HOP_LE`, `NHAN_DANG_KHONG_MOT_MINH`, `CAU_MO_KHONG_MOT_MINH`).
- **G4. Bộ ghép chuỗi không tự chốt.** Lối ra `CHOT` chỉ đến từ `quyetLoiRa` khi vết của bộ đi bậc đạt tới bậc 8 (Luật `L3`).
- **G5. Không nhóm nào biến mất, và không giả vờ còn nhóm.** Mỗi nhóm đã vào cửa sổ hoặc còn sống hoặc nằm trong phần bị loại kèm căn cứ. Dữ kiện bác cả cửa sổ thì trượt; hết thứ tự đọc thì báo `HET_UNG_VIEN`.
- **G6. Thuần và chạy lại được.** Cùng sổ ca cho cùng kết quả; đầu vào không bị sửa; thứ tự nhận các câu trả lời không đổi nhóm được cô lập.
- **G7. Cô lập bằng loại trừ chưa phải bằng chứng khẳng định.** Một nhóm còn lại sau khi loại các nhóm khác trong cửa sổ **chưa** được coi là đã chứng minh: nhóm đúng có thể nằm ngoài cửa sổ, và loại bốn ứng viên không chứng minh ứng viên thứ năm thoả chú giải phần, chương (quy tắc 1). Vì vậy `coLapBang` luôn được ghi, bộ ghép chuỗi không tự chốt (G4), và phép đo đối kháng ở mục 6 là điều kiện bắt buộc trước khi nối đường khách.
- **G8. Không hỏi lại cùng một câu.** Chú giải của nhiều nhóm chép cùng một mô tả bằng chữ gần như y hệt, và mỗi cặp nhóm sinh một câu riêng (thử trên chatbot thật 14/12/2026: "máy khoan cầm tay" bị hỏi ba lần liền cùng một ý về dụng cụ cầm tay của nhóm 84.67). Hai câu Có / Không là **cùng một câu** (`cungMotCau`) khi đủ hai điều kiện:
  1. **cùng chiều trên một nhóm chung:** có một nhóm mà cùng một lựa chọn (Có, hoặc Không) giữ nó ở cả hai câu. Đây là điều kiện an toàn: nhờ nó, áp câu trả lời của câu này cho câu kia không bao giờ loại nhóm mà chính câu trả lời đó vừa giữ; nó cũng chặn cặp câu trái nghĩa có cùng tập từ ("đã nấu chín chưa" và "chưa nấu chín");
  2. **chữ gần như trùng:** độ giống chữ từ `0,8` trở lên (`NGUONG_CUNG_CAU`: số từ chung chia cho số từ khác nhau của hai câu, sau khi bỏ dấu thanh).

  Hệ quả:
  - khách đã trả lời một câu bằng dữ kiện đứng được thì câu cùng câu với nó nhận cùng câu trả lời, áp theo nhánh `giu[]` của **chính câu đó**; phép loại ghi khoá của câu khách **đã trả lời** làm dữ kiện và ghi `cungCau`;
  - khách trả lời "không rõ", hoặc hai câu cùng câu đã hỏi có câu trả lời trái nhau, thì không áp gì và câu đó **không** được hỏi lại;
  - hai câu cùng câu cùng nằm trong danh sách chưa hỏi thì chỉ giữ câu đứng trước;
  - khách đã nhận "Có" cho một câu nhận diện của nhóm X (dạng `Hàng có phải là "<mô tả>" không?` mà nhánh Có giữ đúng nhóm X) thì các câu nhận diện khác chữ về chính nhóm X không hỏi nữa; hai nhóm của câu bị bỏ cùng ở lại, không nhóm nào bị loại vì phép bỏ này.

  Ngưỡng `0,8` chọn theo số đo trên `40.515` cặp mô tả loại trừ cùng nhóm đích của sổ tay: từ ngưỡng đó trở lên có `1.970` cặp (`1.398` cặp trùng nguyên văn), soát mẫu đều là một mô tả chép lại; dưới `0,6` bắt đầu có cặp khác nghĩa. Bản đầu của quy tắc này chỉ so chữ, thiếu điều kiện 1, và thước đo bắt được: `7` ca trên `1.815` mất mã đúng khỏi bảng (ADR-0021, mục thử trên chatbot thật). Câu suy ra không bao giờ làm trượt cửa sổ.

- **G10. Hỏi thẳng hàng là gì (câu nhận dạng nhóm).** Chỉ chạy khi `nhanDangNhom` bật. Các câu của cửa S8 ở bậc nhóm đều là câu loại trừ từng cặp: hỏi hết câu vẫn thường còn từ ba nhóm, và nhóm đúng đứng ngoài cửa sổ thì không câu nào kéo nó vào (số đo ở ADR-0021). Câu nhận dạng là **một câu chọn một** cho cửa sổ đang xét:
  - chữ câu cố định: "Mô tả nào dưới đây đúng với hàng của anh/chị?"; mỗi nhóm của cửa sổ là một lựa chọn (`NHOM_<mã>`), nhãn là **nguyên văn chữ của nhóm trong biểu thuế**, không nhắc số nhóm; căn cứ của câu là chính các dòng biểu thuế đó;
  - lựa chọn cuối `KHONG_MO_TA_NAO` ("Không mô tả nào ở trên đúng") giữ đúng các nhóm chờ xét; hết nhóm chờ xét thì giữ rỗng;
  - khách chọn một nhóm: các nhóm khác của cửa sổ bị loại, căn cứ là chữ của nhóm được chọn, dữ kiện là khoá của câu; `coLapBang` ghi `KHACH_NHAN_DANG`;
  - khách chọn `KHONG_MO_TA_NAO`: mỗi nhóm của cửa sổ bị loại bằng chính chữ của nó, cửa sổ trượt (tính vào `soLanTruot`); hết thứ tự đọc thì `HET_UNG_VIEN`;
  - khách "không rõ": câu không được hỏi lại (luật của S7), lượt sau quay về các câu loại trừ của bước 3;
  - một dữ kiện có sẵn đã loại bớt nhóm của cửa sổ mà cửa sổ không trượt (dữ kiện bên gọi gửi kèm, hoặc câu trả lời cũ áp lên cửa sổ mới sau khi khách tả thêm): câu nhận dạng chỉ đưa **các nhóm còn sống** ra cho khách chọn; khoá câu vẫn ghi cả cửa sổ, vì lượt sau câu trả lời nhận dạng được áp trước các dữ kiện khác trên đúng cửa sổ đó;
  - **lựa chọn nhận dạng được đối chiếu với đường thường.** Trước khi áp một lựa chọn `NHOM_<mã>`, bộ ghép chuỗi chạy trọn các bước 3 tới 5 trên cửa sổ đó như khi không có câu nhận dạng (áp mọi dữ kiện đứng được, kể cả phép suy từ câu cùng chữ của G8 và phép bác cả cửa sổ). Nhóm khách chọn còn sống và cửa sổ không trượt thì lựa chọn được áp: các nhóm còn sống khác bị loại bằng chữ của nhóm được chọn, nhóm đã bị dữ kiện khác loại giữ căn cứ của dữ kiện đó. Ngược lại là **hai dữ kiện trái nhau**: lựa chọn không được áp, ứng viên giữ đúng như đường thường, sổ ca ghi `ghepChuoi.mauThuanNhanDang`, lối ra là `CHUYEN_GIA` với lý do `MAU_THUAN_NHAN_DANG_NHOM`. Mâu thuẫn được xét **trước mọi nhánh khác**, kể cả khi bộ đi bậc tự chốt được ở bước 0;
  - câu nhận dạng **đi một mình** trong lượt và **đi trước** các câu loại trừ; luật dừng S7 vẫn có tiếng nói trước: lỗi kỹ thuật, dữ kiện trái nhau, hết ứng viên và trần lượt hỏi giữ nguyên. Mỗi câu nhận dạng tốn một lượt hỏi của ca;
  - theo **Việc C** (`#3116`, tuỳ chọn `xacNhanMotNhom`, mặc định tắt, chỉ có hiệu lực khi `nhanDangNhom` bật): không chốt khi nhóm 4 số chưa được khách xác nhận — ngay cả khi cửa sổ chỉ có `1` nhóm duy nhất (`choXet` rỗng), máy vẫn hỏi câu nhận dạng kèm lựa chọn `"Không mô tả nào ở trên đúng"` trước khi xuống `BAC_6_8`, và khi bật tuỳ chọn này `haChotKhiKhachNhanDang` luôn hạ `CHOT` thành `CO_DIEU_KIEN` nếu nhóm chưa từng được xác nhận.
- **G11. Nhóm do khách nhận dạng thì không chốt.** Một lựa chọn của khách không phải bằng chứng độc lập về hàng: người trả lời `DOI_KHANG` chọn đại lựa chọn đầu vẫn dắt được máy tới một mã 8 số (số đo ở ADR-0021). Ca nào có lựa chọn nhận dạng nhóm đứng được (hoặc khi `xacNhanMotNhom` bật mà nhóm 4 số chưa từng được khách xác nhận) mà lối ra là `CHOT`, ở **bất kỳ chặng nào** kể cả `BO_DI_BAC_CHOT` (bộ đi bậc tự đi tiếp được nhờ chính các dữ kiện khách trả lời sau khi chọn nhóm), thì `haChotKhiKhachNhanDang` hạ lối ra thành `CO_DIEU_KIEN`, lý do `NHOM_DO_KHACH_NHAN_DANG`, bảng **một dòng**: điều kiện là hàng đúng mô tả của nhóm khách đã chọn, mã là mã lẽ ra được chốt, căn cứ là dòng biểu thuế của nhóm. Câu trả lời `KHONG_MO_TA_NAO` cũng tính: nhóm còn lại sau khi khách gạt các nhóm khác (ví dụ nhóm cuối cùng của thứ tự đọc) vẫn là nhóm do lời khách dựng nên; điều kiện khi đó là hàng đúng mô tả của nhóm chứa mã. Khách đã chọn một nhóm mà mã lẽ ra được chốt nằm ngoài mọi nhóm khách đã chọn là hai nguồn trái nhau: lối ra là `CHUYEN_GIA`, lý do `MAU_THUAN_NHAN_DANG_NHOM`. Muốn chốt thật thì cần một nguồn xác nhận hàng **độc lập với lựa chọn của khách** (tài liệu của hàng, mô hình đọc mô tả, hoặc chuyên viên); nguồn đó chưa nằm trong khế ước này.
- **G12. Câu hỏi mở của Bước 0 khi khách không nhận ra mô tả nào.** Chỉ chạy khi `nhanDangNhom` và `hoiMoBuoc0` cùng bật (mặc định tắt; đầu nối đường khách chưa bật):
  - **khi nào hỏi mở:** khách đã được hỏi câu nhận dạng của cửa sổ ĐẦU và trả lời `"không rõ"` hoặc `"không mô tả nào ở trên đúng"` (chưa chọn nhóm nào), Bước 0 (`hieuHangBuoc0`) có `cauHoiMoCua4So` khác rỗng, câu mở (`khoa = hoiMoBuoc0`) chưa từng được hỏi trong ca, và còn lượt hỏi. Tuỳ chọn phụ `hoiMoNgayKhiKhongNghia` (phương án b để so trên thước đo) hỏi mở ngay ở lượt đầu khi lời mở đầu có dưới `3` từ có nghĩa; còn lại như phương án chuẩn. Lượt này hỏi đúng **một câu mở** (`nguon = BUOC_0_CAU_MO`, `cauMo = true`, `luaChon = []`), **đi một mình**; mỗi ca hỏi tối đa **một** câu mở. Theo quyết định CEO ngày `15/12/2026` (`#3116` Việc F), khi bật thêm tuỳ chọn `mienLuotHoiMo` (mặc định tắt, chỉ có tác dụng khi `hoiMoBuoc0` bật; chưa bật trên đường khách), câu mở `hoiMoBuoc0` **không cộng vào `luotHoi.daHoi`** của khế ước S7 (`daMienLuotHoiMo = true`, tối đa `5` câu và câu thứ `5` chỉ xuất hiện ở ca đã hỏi câu mở);
  - **chữ câu hỏi:** lấy nguyên văn `noiDung`, `canCuCau`, `vaiTroNguoiTraLoi`, `hinhThucThuThap` từ `hieuHangBuoc0`; bộ ghép chuỗi không tự viết câu (Luật `L2`);
  - **câu trả lời là chữ của khách:** lượt trả lời `hoiMoBuoc0` có bằng chứng đứng được, không phải `"không rõ"` và có thêm ít nhất một từ có nghĩa mới được tính vào `chuCuaKhach` (giữ nguyên trần `4.000` ký tự để tránh tràn phễu theo quy tắc 6b). Thứ tự đọc tính lại trên chữ mới; câu nhận dạng hỏi lại trên cửa sổ mới (khoá câu khác vì cửa sổ khác); mọi nhóm khách đã gạt ở các lượt `"không mô tả nào"` trước đó vẫn bị loại kèm căn cứ nếu xuất hiện lại trong thứ tự đọc mới;
  - **khách không trả lời được câu mở** (`"không rõ"` hoặc không thêm từ có nghĩa mới nào): không hỏi lại, giữ nguyên `chuCuaKhach` và thứ tự đọc cũ, quay về đường cũ (trượt cửa sổ hoặc câu loại trừ S8);
  - **giữ G11:** mọi ca có câu trả lời câu mở đứng được mà đạt `CHOT` (kể cả ở chặng `BO_DI_BAC_CHOT`) vẫn bị `haChotKhiKhachNhanDang` hạ thành `CO_DIEU_KIEN` một dòng (không bao giờ `CHOT` sau câu mở).
- **G13. Lối thoát ở câu cây biểu đầu tiên dưới nhóm khách nhận dạng (Việc D2 `#3116`).** Chỉ chạy khi `nhanDangNhom` và `loiThoatCayBieu` cùng bật (mặc định tắt; chưa bật trên đường khách):
  - **chỗ dựng câu (Luật `L2`):** câu cây biểu đầu tiên hỏi dưới một nhóm 4 số do khách chọn ở câu nhận dạng được lõi `lib/tri-thuc/bo-di-bac/cay-va-vet.js` (`dungCauHoiTuGoi`) gắn thêm một lựa chọn cố định ở cuối: `value = KHONG_MUC_NAO_DUNG`, `labelVi = "Không mục nào đúng với hàng của tôi"`, `phuDinhNhanh = true`, `giu = []`. Khi nhóm đó đã có câu cây biểu được trả lời trước đó (hoặc đã bị coi là không rõ), các câu cây biểu tiếp theo dưới chính nhóm này không gắn thêm lối thoát;
  - **còn lượt:** khách chọn `KHONG_MUC_NAO_DUNG` được coi là bác nhóm 4 số vừa chọn (đưa nhóm đó vào `biLoai` kèm căn cứ chữ của nhóm và `duKien = [khoaCauCayBieu]`). Nếu còn lượt hỏi, máy mở lại cửa sổ đang xét bỏ nhóm vừa bác (còn nhóm thì hỏi lại câu nhận dạng trên phần còn lại, hết nhóm của cửa sổ thì trượt sang cửa sổ kế tiếp của thứ tự đọc); `docDau` giữ nguyên đầu danh sách để không xáo lịch sử hỏi (bất biến G1);
  - **hết lượt hoặc hết ứng viên:** nếu ngay khi khách chọn `KHONG_MUC_NAO_DUNG` mà ca đã hết lượt hỏi (`daHoi >= tranLuot`) hoặc đã bác hết mọi nhóm của thứ tự đọc, lối ra là `CHUYEN_GIA` với lý do riêng `BAC_NHOM_NHAN_DANG` (`ghepChuoi.bacNhomNhanDang` ghi khoá câu cây biểu đã bác).

- **G14. Chọn lệch chương thì hỏi lại (`#3057`).** Chỉ chạy khi `nhanDangNhom` và `xacNhanLechChuong` cùng bật (mặc định tắt; chưa bật trên đường khách). Lý do: lô 1 trên GPU (mô hình nhỏ làm khách, 1.692 ca) có 351 ca khách chọn sai nhóm ở câu G10 rồi máy đi theo tới một mã sai; 146 ca trong đó nhóm đúng đứng đầu cửa sổ, 225 ca khách chọn sang chương khác.
  - **khi nào hỏi:** khách đã chọn một nhóm ở câu nhận dạng của cửa sổ, và nhóm **còn đứng đầu** cửa sổ (nhóm đầu tiên trong thứ tự đọc chưa bị dữ kiện S8 đã trả lời loại, chưa bị bác ở cây biểu theo G13) khác **chương** (2 số đầu) với nhóm khách chọn. Nhóm khách chọn đã bị dữ kiện S8 loại thì không hỏi lại (luật G10 xử như cũ).
  - **câu hỏi (Luật `L2`):** dựng bằng chính đầu đọc G10 (`dauDocNhanDangNhom`) trên cửa sổ hai nhóm `[nhóm đầu, nhóm khách chọn]`, gắn `lyDoHoi = XAC_NHAN_LECH_CHUONG`. Cửa sổ sống (`conSong`) của lượt vẫn là cả cửa sổ (chưa nhóm nào bị loại khi khách chưa trả lời); lựa chọn "không mô tả nào" giữ các nhóm còn sống khác của cửa sổ rồi tới các nhóm chờ xét (`choXet`). Nhóm nào của câu bị dữ kiện S8 loại trong lượt thì bị bỏ khỏi câu. Câu đi một mình.
  - **trả lời:** giữ nhóm cũ thì đi theo như G10; chọn nhóm đầu thì đổi sang nhóm đầu (căn cứ và dữ kiện là câu xác nhận; nhóm đó đã bị bác ở cây biểu thì loại nó theo G13 và hỏi lại phần còn lại của cửa sổ); `KHONG_MO_TA_NAO` thì cả hai nhóm bị loại bằng chữ của chính chúng và phần còn lại của cửa sổ được hỏi nhận dạng tiếp; `KHONG_RO` thì giữ nhóm cũ.
  - **G11 và G12 khi có G14:** nhóm khách đã gạt ở câu xác nhận không còn được tính là nhóm khách chọn (`haChotKhiKhachNhanDang`, `chonCauHoiMoBuoc0`, quyết định giữ chốt từ đầu).
  - **lượt hỏi:** câu xác nhận được đánh dấu `ghepChuoi.mienLuotXacNhan`; `hoi-thoai.nhanTraLoi` **không cộng** nó vào `luotHoi.daHoi`, tối đa `2` lần một ca (`luotHoi.soMienXacNhan`). Bản đầu tính lượt làm 60 ca khách trả lời đúng hết lượt trước khi xuống 8 số.
  - **chữ cho bộ đi bậc:** khi đi bậc 6/8, lời trả lời câu nhận dạng chỉ tới nhóm khác nhóm đang đi bị bỏ, và mỗi lời trả lời nhận dạng chỉ đưa vào một lần (`locLoiNhanDangChoDiBac`); sổ ca gốc giữ nguyên.

## 5. Bất biến và mã vi phạm

Cổng kiểm cho mọi lượt của mọi kịch bản mẫu qua bộ kiểm bất biến `kiemLuot` và chứng minh mỗi mã dưới đây bắt được bằng ít nhất một ca phản chứng.

| Mã vi phạm | Nghĩa |
|---|---|
| `THIEU_VET_GHEP` | sổ ca không có `ghepChuoi`, hoặc chặng lạ |
| `UNG_VIEN_NGOAI_DOC_DAU` | ở chặng `BAC_4` có nhóm còn sống chưa từng vào cửa sổ, hoặc chặng `HET_UNG_VIEN` mà vẫn còn nhóm sống |
| `MAT_UNG_VIEN` | một nhóm đã vào cửa sổ không còn sống mà cũng không nằm trong phần bị loại |
| `LOAI_THIEU_CAN_CU` | nhóm bậc 4 bị loại không mang căn cứ |
| `LOAI_BANG_DU_KIEN_KHONG_DUNG` | nhóm bậc 4 bị loại bởi dữ kiện không đứng được, hoặc không ghi khoá dữ kiện |
| `CAU_KHONG_HOP_LE` | câu gửi khách không phải câu dữ kiện, thiếu căn cứ, dưới hai lựa chọn, hoặc lựa chọn giữ mã ngoài các ứng viên còn sống. Riêng câu nhận dạng nhóm (G10): mỗi nhóm còn sống phải là đúng một lựa chọn giữ riêng nhóm đó, có nhãn và có căn cứ; lựa chọn "không mô tả nào" phải đứng cuối và giữ **đúng** các nhóm chờ xét (`ghepChuoi.choXet`). Riêng lối thoát câu cây biểu (G13): tối đa một lựa chọn `phuDinhNhanh: true` đứng cuối với `value = KHONG_MUC_NAO_DUNG` và `giu = []`. Riêng câu xác nhận G14 (`lyDoHoi = XAC_NHAN_LECH_CHUONG`): đúng hai lựa chọn nhóm, cả hai đều còn sống, mỗi lựa chọn giữ riêng nhóm đó, có nhãn và căn cứ; lựa chọn "không mô tả nào" đứng cuối và giữ đúng các nhóm còn sống khác của cửa sổ rồi tới các nhóm chờ xét |
| `NHAN_DANG_KHONG_MOT_MINH` | câu nhận dạng nhóm được gửi cùng câu khác trong một lượt (G10) |
| `CAU_MO_KHONG_MOT_MINH` | câu hỏi mở Bước 0 được gửi cùng câu khác trong một lượt (G12) |
| `HOI_CAU_MO_LAN_HAI` | hỏi lại câu hỏi mở Bước 0 quá một lần trong một ca (G12) |
| `CHOT_SAU_CAU_MO` | lối ra `CHOT` ở ca đã có câu trả lời câu hỏi mở Bước 0 đứng được (G12) |
| `CHOT_KHI_KHACH_NHAN_DANG` | lối ra `CHOT` ở ca có câu trả lời nhận dạng nhóm đứng được, kể cả "không mô tả nào" (G11; cổng tự tính từ dữ kiện của sổ ca, không gọi hàm của mô-đun) |
| `TU_CHOT` | lối ra `CHOT` khi không ở chặng `BAC_6_8` hoặc `BO_DI_BAC_CHOT` với vết tới bậc 8 |
| `DOC_DAU_DOI_VI_CAU_DONG` | sau một câu trả lời câu đóng (trừ lượt ngay sau câu trả lời câu mở Bước 0 có nội dung mới), các nhóm đã từng vào cửa sổ không còn đứng nguyên ở đầu `docDau` |
| `HOI_LAP_CUNG_CAU` | câu Có / Không gửi khách là cùng một câu (theo G8) với một câu Có / Không đã hỏi ở lượt trước, hoặc hai câu trong cùng một lượt là cùng một câu (cổng tự tính định nghĩa G8, không gọi hàm của mô-đun) |

## 6. Thước đo và người trả lời đối kháng

`scripts/do-hoi-thoai.mjs` nhận thêm:

- `--dieu-phoi=ghep-chuoi`: mỗi lượt gọi `chayMotLuotGhepChuoi` thay cho cầu nối S7. Không có tuỳ chọn này thì đầu ra như cũ.
- `--nguoi=DOI_KHANG`: như `TIEN_TRI`, nhưng gặp câu mà không lựa chọn nào giữ mã đúng thì **chọn lựa chọn đầu tiên** thay vì nói "không rõ". Khách thật trả lời loại câu đó theo sự thật của hàng, tức cũng chọn một lựa chọn; người trả lời này đo xem chỉ bằng câu trả lời, máy có bị dắt tới một mã chốt sai không.

- `--nhan-dang-nhom` và `--xac-nhan-mot-nhom` (chỉ với `--dieu-phoi=ghep-chuoi`): bật `nhanDangNhom`, còn `--xac-nhan-mot-nhom` truyền `xacNhanMotNhom: true` để bắt buộc xác nhận kể cả khi cửa sổ chỉ có `1` nhóm và không bao giờ chốt khi nhóm chưa xác nhận (Việc C `#3116`). Báo cáo thêm một khối: `motMaDung` và `motMaSai` (ca có lối ra `NHOM_DO_KHACH_NHAN_DANG` mà mã kèm điều kiện đúng, hoặc sai, so với mã đúng của ca), số câu nhận dạng đã hỏi, số lần khách chọn một nhóm, số lần khách nói không mô tả nào. Các ca này vẫn được đếm vào `coDieuKienChua` hoặc `coDieuKienLot` như mọi lối ra có điều kiện khác. `motMaSai` dưới `TIEN_TRI` phải bằng `0`; dưới `DOI_KHANG` nó đo số ca lẽ ra thành `chotSai` nếu thiếu G11.
- `--xac-nhan-lech-chuong` (chỉ với `--nhan-dang-nhom`, G14, #3057): truyền `xacNhanLechChuong: true`. Khách chọn ở câu nhận dạng một nhóm khác chương với nhóm đứng đầu cửa sổ thì máy hỏi lại một câu nhận dạng chỉ gồm hai nhóm đó trước khi đi theo. Giữ lựa chọn cũ thì đi theo như G10; chọn nhóm đầu thì đổi sang nhóm đầu; nói không mô tả nào thì cả hai bị loại và cửa sổ còn lại được hỏi tiếp; không rõ thì giữ lựa chọn cũ. Khối nhận dạng in thêm `hoiXacNhanLech` (số câu xác nhận đã hỏi).
- `--hoi-mo-buoc-0`, `--hoi-mo-ngay-khi-khong-nghia`, và `--mien-luot-hoi-mo` (chỉ với `--dieu-phoi=ghep-chuoi --nhan-dang-nhom`): bật `hoiMoBuoc0` (phương án a) hoặc hỏi mở ngay lượt đầu khi mở đầu dưới `3` từ có nghĩa (phương án b để so sánh), và `--mien-luot-hoi-mo` truyền tuỳ chọn `mienLuotHoiMo: true` thẳng vào bộ ghép chuỗi theo quyết định CEO ngày `15/12/2026`. Báo cáo thêm khối số đo câu mở (`soCauMoDaHoi`, `soCaTraLoiMoCoNghia`, `soCaDoiThuTuDocSauCauMo`, `soCaNhomDungVao5DauNhoCauMo`, `phanBoLuotHoi`) và `thongKeLuotThucHoi`. `TIEN_TRI` và `DOI_KHANG` trả lời câu mở bằng mô tả đầy đủ của ca; `IM_LANG` nói `"không rõ"`; `MO_HINH` đọc `hoSoThat` và trả câu mô tả ngắn kèm trích nguyên văn.
- `--loi-thoat-cay-bieu` (chỉ với `--dieu-phoi=ghep-chuoi --nhan-dang-nhom`, mặc định tắt): truyền `loiThoatCayBieu: true` (G13) vào bộ ghép chuỗi và thống kê thêm `khachThoatCayBieu`, `bacNhomNhanDang`.
- `--tran-luot-rieng=<dau>:<cay>` (chỉ dùng đo ngân sách lượt của thước đo, mặc định tắt): tách riêng trần số lượt cho chặng đầu và trần số lượt cho cây biểu.
- `--bo-ma-cu` (chỉ với `--dieu-phoi=ghep-chuoi`): bỏ các ca mà mã 8 số đúng không còn trong biểu hiện hành, như `--cho-nhom-dung` vẫn làm. Cần khi đo chặng đi sâu tới 8 số: mã đã đổi thì không đường nào tới được.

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

- `lib/tri-thuc/buoc-0-hieu-hang.js` (`hieuHangBuoc0`, trường `cauHoiMoCua4So`).
- `lib/tri-thuc/cac-truong-hop.js` (`lapCacTruongHop`, trường `thuTuDoc`).
- `lib/tri-thuc/cua-cau-hoi.js` (`hopNhatCauHoi`, `apDungTraLoi`, `cauTachDuoc`).
- `lib/tri-thuc/hoi-thoai.js` (`moSoCa`, `nhanTraLoi`, `kiemBangChung`, `quyetLoiRa`).
- `lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js` (`chayMotLuotHoiThoai`, `rutDuKienHopLe`) và qua nó là bộ đi bậc.
- `scripts/do-hoi-thoai.mjs` và `lib/tri-thuc/khach-gia-lap.js` cho mọi phép đo.

## 8. Nối vào đường khách

Một đầu nối duy nhất: `lib/tri-thuc/noi-ghep-chuoi.js`, gọi từ `api/classify.js` **trước** động cơ, sau cờ `HS_GHEP_CHUOI` (chỉ `on` mới bật). Cờ tắt hoặc lượt ngoài kênh: hàm trả `null`, đầu ra của `/api/classify` trùng với bản trước khi có đầu nối.

- **Phạm vi (danh sách trắng):** chỉ lượt của khoá dịch vụ `cong-oz` mà thân yêu cầu **chỉ mang** tên hàng, chất liệu, công dụng (`tenHang`, `name`, `productName`, `chatLieu`, `material`, `congDung`, `purpose`, `customerDescription`) và câu trả lời có khoá của chính đầu nối này (`traLoiGhepChuoi`), không debug, không bench. Mọi trường khác có giá trị, kể cả trường chưa biết tên, đưa lượt gọi ra ngoài kênh. ERP đi qua cùng khoá nhưng luôn mang thêm trường khác (đường mặc định gửi `attributes` có `evidence` và `auto`; ngoài ra `thongSo`, `facts`, `duKien`, mã nhà cung cấp, tên ngoại ngữ, trường hồ sơ khai báo) nên không bị đụng. Hệ quả chấp nhận: lượt chatbot có kèm thương hiệu hoặc model (đi trong `attributes`) cũng không được hỏi trước.
- **Không trạng thái:** Cổng nối câu trả lời của khách vào tên hàng dưới dạng `<tên hàng> | Bổ sung: <chữ khách>`. Đầu nối tách mô tả gốc và từng lần bổ sung, mở sổ ca từ mô tả gốc rồi chạy lại từng lượt. Chữ bổ sung **có nội dung riêng** được thêm vào mô tả để phễu đọc. Chữ bổ sung **chỉ là câu trả lời** (đọc ra được câu trả lời và số từ không vượt quá phần đã đọc cộng hai từ đệm: "có ạ", "cán nóng", "khoảng 500 mm") được ghi cùng dữ kiện và **không** vào mô tả, đúng luật G1; trước 14/12/2026 chữ này lọt vào mô tả và làm đổi cửa sổ giữa chừng.
- **Đọc câu trả lời (`docTraLoi`):** với câu đã hỏi ở lượt trước, theo thứ tự: đúng một nhãn lựa chọn xuất hiện nguyên trong chữ khách; câu Có / Không và chữ khách mở đầu bằng có hoặc không; lựa chọn dạng khoảng số và chữ khách có đúng một số kèm đơn vị `mm`, `cm`, `m`. Đọc được thì thành dữ kiện với bằng chứng `LOI_KHACH` trích từ chính chữ khách; không đọc được thì ghi "không rõ" để câu đó không bị hỏi lại.
- **Đọc dữ kiện có sẵn từ chữ khách (`docDuKienMoDau`, thẻ #3072):** trước khi trả câu ở lối ra `DUNG_HOI`, thử đọc câu trả lời của câu đó từ chữ khách đã có (lời mở đầu, `chatLieu`, `congDung`, các lần bổ sung có mô tả riêng). Chỉ đọc trong hai trường hợp chắc chắn: (1) câu thông số theo trục (`SOI_TRUC`, lựa chọn khoảng số) khi có đúng một số kèm đơn vị đứng ngay sau từ chỉ trục sẵn có; (2) câu chọn theo nhãn (không phải Có / Không, không phải khoảng số) khi đúng một nhãn lựa chọn xuất hiện nguyên văn và không nhãn anh em nào xuất hiện. Đọc được thì ghi dữ kiện bằng chứng `LOI_KHACH` (không tiêu tốn lượt hỏi của khách), chạy lại lượt, ghi khoá + giá trị + đoạn trích vào `ghepChuoi.duKienTuMoDau[]`, và bỏ câu trùng nếu tới động cơ. Hai số cùng trục, số không kèm từ chỉ trục, và mọi câu Có / Không đều không đọc từ lời mở đầu.
- **Một câu mỗi lượt** (`SO_CAU_MOI_LUOT`), để câu trả lời "có" không thể bị gán nhầm câu. Trần số lượt theo S7.
- **Trần độ dài câu** (`DAI_CAU_KENH`, `160` ký tự kể cả phần lựa chọn, trừ ô lối ra của cửa S8 là cụm ngắn cố định nên được miễn): đây là trần **độ dễ đọc** của câu thuộc chặng ghép chuỗi, không đi theo trần hiển thị của kênh. Câu dài của chặng này là câu chép nguyên một mô tả trong chú giải; khách không trả lời nổi và chuỗi câu trả lời "không" dắt cửa sổ sang nhóm lạc đề. Lịch sử: `160` tới sáng 14/12/2026; `480` trưa 14/12 (theo trần hiển thị mới của Lễ tân, zalo-bot PR #397); trả về `160` chiều 14/12 sau khi thử chatbot thật (xem ADR-0021). Trần hiển thị của kênh (`480`) chỉ là chặn trên. Câu dài hơn trần không hỏi ở kênh này (lý do `QUA_DAI_CHO_KENH`, truyền qua `locCauHoi`).
- **Kênh khách không hỏi câu nhận diện** (lý do `CAU_NHAN_DIEN_DE_DONG_CO`, truyền qua `locCauHoi`, ghi trong `ghepChuoi.cauBoQua[]`): câu Có / Không hỏi hàng **là** một thứ khác (`Hàng có phải là "<mô tả trong chú giải của nhóm khác>" không?`, `Hàng là bộ điện thoại?`) không gửi khách; phân biệt hàng với mô tả của nhóm khác do động cơ làm trên chính lời khách. Câu về đặc điểm của hàng (thông số theo trục, `Hàng đã lên men chưa?`, `Nguồn sáng LED có chứa…?`) vẫn hỏi. Nhận dạng bằng `laCauNhanDien` (lựa chọn đúng là Có / Không và chữ câu mở đầu bằng `[Hàng | Hàng hoá | Hàng này | Sản phẩm] [có phải] [chỉ] là`). Cùng loại, nhận ra bằng cấu trúc (lý do `CAU_HOI_SANG_NHOM_KHAC`, hàm `laCauHoiSangNhomKhac`): câu Có / Không mà "Có" chỉ giữ một nhóm và nhóm đó không phải nhóm đang đứng đầu thứ tự đọc (`Hòm, vali hoặc túi xách tay?` với ốp lưng điện thoại); bộ ghép chuỗi truyền thứ hạng hiện tại cho `locCauHoi(câu, { conSong })`. Câu mà "Có" giữ nhóm đứng đầu và câu nhiều lựa chọn vẫn hỏi. Phép lọc chỉ ở đầu nối kênh khách; cách bộ ghép chuỗi loại nhóm và thước đo hội thoại không đổi.
- **Kênh khách không hỏi câu một chiều của sổ tay** (lý do `CAU_MOT_CHIEU`, cũng qua `locCauHoi`). Cửa S8 gắn `motChieu` cho câu có gốc là câu loại trừ của chú giải: chỉ câu trả lời "Có" mới loại được nhóm, "Không" không cho biết gì. Hỏi khách loại câu này phần lớn là tốn một lượt (đo 14/12/2026, người trả lời tất định, lõi không lọc: `773` câu hỏi thừa trên `1.815` ca). Hai phép lọc theo chữ (`CAU_NHAN_DIEN_DE_DONG_CO`, `CAU_HOI_SANG_NHOM_KHAC`) được xét trước nên lý do của các câu đã bị chặn từ trước không đổi.
- **Kênh khách không hỏi câu trục chỉ nói về các nhóm từ hạng 3 trở xuống** (lý do `CAU_NGOAI_HAI_NHOM_DAU`, cũng qua `locCauHoi`, xét sau ba phép lọc trên). Câu nguồn `SOI_TRUC` (chọn ô và khoảng số) mà cả hai nhóm đứng đầu thứ tự đọc đều không có trong `ungVienPhanBiet` thì không gửi. Câu được đưa lên thay cũng qua luật này; không còn câu nào thì động cơ chạy ngay; nhóm đứng trước bị loại thì câu bị hoãn lại hỏi được. Không siết xuống một nhóm đầu: nhóm đứng đầu hay sai, mà câu trả lời còn đi vào bộ đi bậc và vào chữ gửi động cơ ("bông xơ", 52.10 đứng đầu: khách đáp "chưa chải" thì bộ đi bậc chốt 5201.00.00; bản chỉ xét nhóm đầu bỏ câu này và bị người soát bác). Đo 24/12/2026 trên sáu bộ tên (`3.554` tên, hai bộ trùng một phần), người trả lời tất định, so với `main`: `717` câu gửi khách còn `657`; bỏ `60` trên `528` câu trục, `1` câu trong đó có ô giữ nhóm đúng ("sợi viscose"); hạng của nhóm đúng và số ca chốt không đổi ở mọi ca. Bảng quyết định không áp luật này.
- **Câu trả lời có khoá (`traLoiGhepChuoi`, thống nhất với Cổng ngày 14/12/2026).** Thân yêu cầu được mang thêm `traLoiGhepChuoi: [{ factKey, giaTri, chu }]`, Cổng cộng dồn qua các lượt của cùng một mã lượt, tối đa `10` mục:
  - `factKey` là khoá của câu đã hỏi (`nextAction.questions[].factKey`, câu có `factKeyNguon: "ghep-chuoi"`); `giaTri` là một nhãn trong `options[]` của chính câu đó, hoặc "không rõ"; `chu` là nguyên văn lời khách ở lượt đó.
  - Khi câu đang hỏi có mục trùng khoá thì dùng mục đó, không phải đoán khách trả lời câu nào; câu không có mục trùng khoá thì đọc lần bổ sung bằng chữ kế tiếp như trước. Hai cách dùng lẫn trong một cuộc hỏi được, và thứ tự các mục trong mảng không đổi kết quả.
  - **`chu` là bắt buộc để dữ kiện đứng được.** Người trả lời ở kênh này là mô hình của bên gọi (`LLM_CUA_KHACH`); theo khế ước S7 dữ kiện của nó chỉ đứng được khi có lời khách làm bằng chứng (`LOI_KHACH`). Thiếu `chu`, hoặc `giaTri` không phải một lựa chọn của câu, thì ghi "không rõ": không nhóm nào bị loại và câu đó không bị hỏi lại.
  - Cổng gửi cả `chu` lẫn chuỗi `| Bổ sung:` cho cùng một lượt thì lần bổ sung bằng chữ trùng nguyên văn bị bỏ, không tính hai lần.
  - Mục có khoá không khớp câu nào đã hỏi không dùng để loại nhóm; lời khách của mục đó vẫn được đưa cho động cơ đọc và khoá được ghi ở `ghepChuoi.traLoiKhongKhop`.
  - Chỉ dùng cho câu của chặng ghép chuỗi. Câu của động cơ (`factKeyNguon` khác) vẫn trả lời bằng chữ như trước.
- **Hỏi trước:** lối ra là `DUNG_HOI` thì trả ngay `status: NEED_FACTS`, `nextAction.type: ASK_USER` kèm câu hỏi, `results` rỗng, không gọi động cơ. `questionVi` là `noiDung` của câu nối thêm nhãn các lựa chọn của chính câu đó; không dựng chữ câu hỏi mới (Luật `L2`, tệp khai ở `noiDungCauHoi.chuyenTiep` của `data/luat/dau-noi.json`).
- **Hết câu để hỏi:** động cơ chạy như cũ, nhận tên hàng ghi từng cặp "Hỏi: … Trả lời: …" thay cho chuỗi bổ sung không ngữ cảnh, và phản hồi mang thêm khối `ghepChuoi` (mô tả ở `docs/hop-dong/ket-qua-phan-loai.md` mục 5.1). `nguonTraLoi` nói mỗi đoạn trả lời lấy từ lần bổ sung thứ mấy hay từ câu có khoá nào, để "Có" / "Không" không bị gắn nhầm vào câu khác.
- **Hỏi lại tối đa một lần (`boCauDaHoi`, `conDuocHoi`, `#3080`):** chốt cuối trước khi câu ra khách, chạy cả khi cờ `HS_GHEP_CHUOI` tắt, cho câu của chặng ghép chuỗi, của động cơ và của đường lùi.
  - Câu **chắc** đã được đáp thì không hỏi lại: lượt đó chỉ gửi một câu và khách có đáp (dù máy không đọc được), hoặc lời đáp khớp đúng câu đó bằng khoá hay nhãn.
  - Câu **chưa chắc** đã được đáp thì hỏi lại đúng một lần: lượt gửi nhiều câu mà lời đáp không khớp câu này, hoặc máy không còn nhớ lượt đó đã gửi câu gì (khởi động lại, quá 30 phút).
  - Trần: không câu nào ra khách quá hai lần trong một cuộc. Mỗi lần bổ sung mà máy không còn nhớ câu đã gửi được tính như một lần hỏi của mọi câu, nên trần giữ được cả khi mọi lượt đều mất bộ nhớ; đổi lại, mất bộ nhớ từ hai lượt trở lên thì máy thôi hỏi.
  - Câu bị bỏ cũng ra khỏi `missing`, mã giữ nguyên. Còn câu khác thì vẫn `NEED_FACTS`; hết câu thì `REVIEW` / `USER_CONFIRM` với `duDuKien: false`, `review.needed: true`; mã đang bị cổng chặn thì `NEEDS_EXPERT` / `HUMAN_REVIEW`.
- **Lỗi trong đầu nối:** không ném ra ngoài; động cơ chạy như cũ và lỗi được ghi ở `ghepChuoi.loi`.
- Theo ADR-0020, bật sẵn cờ này trong mã là PR làn 2. Bật bằng biến môi trường trên máy thật là việc của Quản trị máy chủ theo lệnh của CEO (ADR-0021 mục "Bật trên máy thật").
- Chưa chạy bóng và chưa đo bằng người trả lời `MO_HINH` trước khi bật; hai việc đó vẫn phải làm (phiếu `mui-s9`).

## 9. Giới hạn đã biết và việc tiếp theo

- **`TIEN_TRI` chỉ biết mã đúng, không biết sự thật của hàng.** Với câu phân biệt hai nhóm đều không phải nhóm đúng, nó trả lời "không rõ", nên không loại được đối thủ nào và đánh giá thấp số ca cô lập được nhóm đúng. `DOI_KHANG` đo mặt an toàn của cùng loại câu đó. Số sát thực tế cần người trả lời `MO_HINH` đọc mô tả thật.
- **Cô lập nhóm đúng phụ thuộc độ phủ câu hỏi của cửa S8** (thẻ #3010). Bản đầu của S9 làm cho máy hỏi và giữ mã đúng trong bảng; nó không tự làm tăng số ca tách hết đối thủ.
- **Không có đường lùi từ chặng 6 và 8 số.** Nếu mọi phân nhóm của nhóm đã cô lập đều trái với dữ kiện của khách, bộ ghép chuỗi chưa quay lại bậc 4 để thử nhóm khác; ca đó kết thúc ở lối ra của bộ đi bậc. Trượt cửa sổ mới chỉ có ở bậc 4.
- **Mô tả bổ sung bằng chữ tự do có thể làm đổi cửa sổ.** Khi khách thêm mô tả hoặc tài liệu, thứ tự đọc được tính lại; nhóm cũ có thể rời cửa sổ mà không có căn cứ loại. Dữ kiện đã có vẫn giữ và được áp lại, nhưng chưa có luật neo các nhóm đã hỏi.
- **Chưa có thao tác đính chính.** Khách nói "nhầm, không phải nhựa mà là thép" thì chữ "nhựa" vẫn nằm trong chữ tìm ứng viên. Cần một thao tác rút lại lượt nói ở sổ ca S7.
- **Hàng bộ, hàng nhiều chức năng, phụ kiện đi kèm (quy tắc 2 và 3).** Chữ của khách được gộp phẳng; một dữ kiện về phụ kiện có thể loại oan nhóm của mặt hàng chính. Khế ước S2 (hàng phức hợp) chưa được nối vào đây.
- **Câu hỏi mở cho "nét còn thiếu" của Bước 0** (`cauHoiMoCua4So`) đã được nối vào S9 qua quy tắc G12 (sau tuỳ chọn `hoiMoBuoc0`, mặc định tắt, chưa bật ở đường khách và chưa đo trên mô hình thật `MO_HINH`). Nhánh phễu bị chữ bề mặt đánh lừa khi khách đã tả đầy đủ vẫn là thẻ riêng của phễu.
- **Dữ kiện máy đọc được ngay từ mô tả** (`duKienTruc` của `lapCacTruongHop`, loại bằng chứng `MAY_SUY`) chưa được tự áp như một câu trả lời; hiện chỉ có tác dụng qua phần bác nhóm của phễu.
- **Câu khách trả lời sai vì không biết.** Thử trên chatbot thật 14/12/2026: với "bóng đèn LED", câu "nguồn sáng LED có chứa thêm phần tử cấp nguồn hoặc điều khiển nguồn không?" là câu kỹ thuật; khách không biết mà trả lời "không" thì nhóm 85.39 bị loại ở bậc 4. Động cơ vẫn chạy tự do sau đó (không bị bó vào các nhóm còn lại), nhưng khối `ghepChuoi` ghi nhóm đúng là đã loại. Cần vai trò người trả lời của câu (`vaiTroNguoiTraLoi`) được dùng để chọn câu cho kênh khách mua, và lựa chọn "không rõ" hiển thị rõ.
- **Độ trễ mỗi lượt hỏi trên chatbot khoảng 21 đến 24 giây** dù bộ ghép chuỗi trả lời trong dưới nửa giây; phần còn lại nằm ở Lễ tân và Cổng (hàng chờ, tin "đang tra"). Ngoài phạm vi kho này.
- **Quy tắc G8 so chữ, không so nghĩa.** Hai câu cùng ý nhưng độ giống chữ dưới ngưỡng vẫn có thể cùng được hỏi; phần "đã nhận diện nhóm" chỉ chặn được dạng câu nhận diện.
- **Câu nhận dạng nhóm (G10) mới đo bằng người trả lời giả lập.** `TIEN_TRI` nhận ra nhóm đúng từ chữ của biểu thuế trong mọi ca; khách thật và mô hình đóng vai khách thì chưa biết. Chưa bật ở đường khách chừng nào chưa có số đo `MO_HINH` (thẻ #3057) và chưa quyết khi nào đáng tốn thêm một lượt hỏi: hỏi câu này ở mọi ca sẽ làm các mặt hàng hôm nay ra mã trong một lượt phải đi hai lượt.
- **Nhãn lựa chọn là nguyên văn chữ nhóm, có nhãn rất dài** (nhóm 85.16 dài hơn 400 ký tự) **và có nhãn nhắc tới nhóm khác** ("trừ loại thuộc nhóm ..."). Bộ ghép chuỗi không tự rút gọn chữ luật. Kênh hiển thị cần cách trình bày riêng trước khi bật.
- **Nhóm "còn lại"** (chữ nhóm định nghĩa bằng cách trừ nhóm khác: "chưa được chi tiết hoặc ghi ở nơi khác") đứng ngang hàng các nhóm khác trong câu nhận dạng. Khách thật dễ chọn nhóm này quá sớm; theo quy tắc 1 và 3 nó chỉ đứng được khi không nhóm nào đặc trưng hơn đúng. Chưa xử lý.
- **Mỗi câu nhận dạng tốn một lượt trong trần bốn lượt hỏi.** Nhóm đúng đứng thứ 21 trở đi của thứ tự đọc thì bốn lượt không tới; nhóm đúng đứng thứ 6 tới 20 thì tới được nhóm nhưng còn ít lượt cho chặng 6 và 8 số.
- **Lời mở đầu không có nghĩa và nhóm đúng nằm ngoài thứ tự đọc** (tên thương mại, mã hàng) không được G10 cứu: không lựa chọn nào đúng, `TIEN_TRI` trả "không rõ". Việc này thuộc câu hỏi mở của Bước 0 (mục dưới) và độ phủ của phễu.
- **G11 chưa có nguồn xác nhận độc lập để nâng lối ra có điều kiện thành chốt.** Ứng viên: tài liệu của hàng (tem nhãn, catalog), mô hình đọc mô tả, chuyên viên.
- `SO_NHOM_HOI` là `5` vì cửa S8 hiện chỉ dựng câu sổ tay cho năm ứng viên đầu. Chưa đo với số khác.
- Mỗi lượt gọi bộ đi bậc hai lần ở các ca vào chặng `BAC_6_8` (bước 0 và đường T2); chưa đo độ trễ.
- Chặng 6 và 8 số chưa từng được đo ở quy mô lớn khi cho sẵn nhóm đúng (thẻ #3017).
