# Hợp đồng Đơn vị S11: Tách thông báo theo nét và Luật dừng theo độ mới của thông báo

Tài liệu này chốt khế ước kỹ thuật cho phần thi công mục 6 và 7 của [ADR-0023](../decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md), dựng trên [khế ước S10](s10-bang-truc-va-the-ban-chat.md). Tất định, 0 gọi LLM, 0 gọi mạng.

- **Test:** [`scripts/test-ban-chat-thong-bao-va-luat-dung.mjs`](../../scripts/test-ban-chat-thong-bao-va-luat-dung.mjs) (87 phép kiểm).
- **Thước đo:** [`scripts/ban-chat/do-thong-bao.mjs`](../../scripts/ban-chat/do-thong-bao.mjs).
- **Cờ:** một công tắc chế độ `HS_THE_BAN_CHAT`, mặc định TẮT, đã khai ở `data/luat/bang-co.json`, không đổi quyết định LLM. Hai chế độ bật riêng được: `tb-moi-bat-soat` (luật dừng) và `net-thu-nam` (nét thứ năm ở Bước 0, xem [khế ước S1b mục 2.3](s1b-cong-du-ban-chat-buoc-0.md)); `on` bật cả hai. ADR-0023 mục 8 dự kiến hai cờ; gộp một cờ vì repo không cho tăng ròng số cờ `HS_*` (ADR-0002). Đọc cờ ở `lib/ban-chat/che-do.js`.

---

## 1. Tài sản hiện có PHẢI tái sử dụng

1. `lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js` (`traDoiChieuTienLeCuoi`): phép đối chiếu tiền lệ cuối đường đi bậc. Luật dừng nối vào đúng chỗ này, không dựng phép đối chiếu thứ hai.
2. `lib/so-tay-gates.js` (`loadSoTay`): bộ đọc sổ tay duy nhất.
3. `lib/tri-thuc/trich-thong-so.js` (`trichThongSoTuMoTa`): bộ trích con số và đơn vị.
4. `lib/tri-thuc/chia-doi-tb-tchq.js` (`nuaCuaSo`): thông báo thuộc nửa thử chỉ dùng để đo, không bao giờ đúc thành tri thức.
5. Ô `issuedDate` của `data/precedents.json` và ô `ngay` của `data/luat-goc/thong-bao.jsonl`.
6. `lib/tien-le-thay-the.js` (`thayTheCua`, `danhSach`) và bảng `data/tien-le-thay-the.json`: quan hệ sửa đổi, thay thế giữa các thông báo.

## 2. Tách thông báo theo nét — `lib/ban-chat/tach-thong-bao.js`

```js
tachThongBao(moTa, { chuong }) -> { soNhanMuc, coNhanMuc, muc, net }
```

Phần mô tả hàng của thông báo chép lại các mục của đơn đề nghị xác định trước mã số. Mô-đun cắt văn bản theo nhãn mục rồi xếp chữ vào nét:

| Mục trong thông báo | Nét |
|---|---|
| Thành phần, cấu tạo, công thức hóa học | Chất liệu; Dạng tồn tại và kích thước |
| Hàm lượng tính trên trọng lượng | Chất liệu |
| Cơ chế hoạt động, cách thức sử dụng | Cách làm việc; Công dụng |
| Thông số kỹ thuật | Dạng tồn tại và kích thước; Cách làm việc |
| Quy trình sản xuất | Quy trình sản xuất, mức độ chế biến |
| Công dụng theo thiết kế; Tên gọi theo cấu tạo, công dụng | Công dụng |
| Ký, mã hiệu, chủng loại; Nhà sản xuất | Không thuộc nét nào, không trả chữ |

- `net[<nét>].coChu` nghĩa là thông báo **có chữ** nói về nét đó. Nó không có nghĩa là đã đọc ra giá trị (Luật `L6`).
- Trong từng mục, mô-đun tìm thêm cụm giá trị (cùng bộ cụm của khế ước S10) và con số có đơn vị. Con số phần trăm chỉ tính là hàm lượng khi nằm trong mục nói về thành phần.
- Thông báo không chia mục (phần lớn bản trước năm 2023): chỉ biết nét nào có cụm chữ nhận ra được trong toàn văn.
- Mô-đun **không** đọc hiểu câu chữ và **không** kết luận hàng thuộc mã nào.

## 3. Cùng mặt hàng và luật dừng — `lib/ban-chat/luat-dung-thong-bao.js`

```js
soSanhMatHang({ trucDung, moTaKhach, moTaThongBao, chuong }) -> { ketLuan, lyDo, truc }
phanLoaiThongBaoLech({ ngay, trucDung, moTaKhach, moTaThongBao, chuong, biThayThe }) -> { muc, doMoi, matHang, moc, biThayThe }
```

| Thông báo lệch mã | Cùng mặt hàng | Mức |
|---|---|---|
| Đã bị sửa đổi, thay thế | bất kỳ | `CANH_BAO`, nêu thông báo thay nó |
| `MOI` (ban hành từ 01/12/2022) | `CUNG` | `BAT_SOAT_TB_MOI` |
| `MOI` | `KHAC` hoặc `CHUA_XAC_DINH` | `CANH_BAO` |
| `CU` (trước mốc) | bất kỳ | `CANH_BAO` |
| `KHONG_RO_NGAY` | bất kỳ | `CANH_BAO` |

- "Cùng mặt hàng": trùng giá trị trên **mọi** trục mà thẻ bản chất của nhóm ghi là có dùng. Thiếu giá trị ở một trục, hoặc chỉ trùng một phần, là `CHUA_XAC_DINH`. Khác hẳn giá trị ở một trục là `KHAC`.
- **Thẻ phải đầy đủ thì phép so trục mới được kết luận `CUNG`.** Máy chỉ biết các trục nó nhận ra. Thẻ còn nét ở trạng thái `CHUA_THAY` (khế ước S10 mục 5), hoặc sổ tay còn điều kiện chưa xếp trục, thì có thể còn một trục quyết định mà máy không thấy; khi đó trùng mọi trục máy thấy chỉ ra `CHUA_XAC_DINH`, lý do `THE_CON_NET_CHUA_THAY`. Ca người soát độc lập chỉ ra: khách "Thịt lợn đông lạnh" mã `02032900`, thông báo "Thịt lợn đông lạnh, chân giò còn xương" mã `02032200`; nhóm 02.03 máy chỉ nhận ra trục bảo quản nên bản trước đã ghi nhầm "cho cùng mặt hàng". Thẻ đầy đủ là thẻ mà mọi nét đều `CO` hoặc được người soát xác nhận `KHONG_DUNG`, và không còn điều kiện chưa xếp. Tham số `theDayDu` mặc định `false`. Ở đường nối, thẻ của cả nhóm đi theo luật lẫn nhóm của thông báo đều phải đầy đủ. Kết luận `KHAC` vẫn rút được khi thẻ chưa đầy đủ.
- Cụm chỉ báo hiệu ("dùng cho", "hàm lượng", "chiều rộng") không tính là giá trị: hai mô tả cùng có chữ "dùng cho" chưa chắc dùng cho cùng một việc.
- **Mở rộng duy nhất so với chữ của ADR-0023:** hai mô tả trùng nguyên văn (sau khi bỏ dấu và khoảng trắng thừa) được coi là cùng mặt hàng.
- Không rõ ngày ban hành thì ghi `KHONG_RO_NGAY`, không đoán.
- `biThayThe: false` nghĩa là không thấy trong bảng thay thế, không có nghĩa là đã kiểm còn hiệu lực (Luật `L6`).

## 4. Chỗ nối vào đường đi bậc (sau công tắc)

`traDoiChieuTienLeCuoi` đang bật cần người soát cho **mọi** thông báo trùng mô tả mà khác mã, không phân biệt cũ mới. Khi `HS_THE_BAN_CHAT` bật chế độ `tb-moi-bat-soat`:

| | Tắt (như `main`) | Bật |
|---|---|---|
| `reviewNeeded` khi có thông báo lệch mã | `true` | `true` (không đổi) |
| Mã đi theo luật | giữ nguyên | giữ nguyên (Luật `L3`) |
| Lý do gửi kèm | một câu chung, chỉ nêu mã | nêu số hiệu, ngày thông báo, mức, và quan hệ thay thế |
| Trường `theoDoMoi` | không có | `{ moc, mucCaoNhat, danhSach, khopDaBiThay }` |

- Bật công tắc **không** làm giảm số ca cần người soát. Thông báo trước mốc và thông báo đã bị thay thế vẫn hạ trạng thái tự chốt như ADR-0014 mục 5; chúng chỉ được gắn nhãn để người đọc biết vì sao.
- `khopDaBiThay`: thông báo đang **khớp** mã đi theo luật mà đã bị thay thế. Lý do ghi thêm một câu "Lưu ý" để người soát biết căn cứ khớp đó không còn dùng được.
- Test kiểm: tắt công tắc thì đầu ra đúng 6 trường cũ và đúng nguyên văn câu cảnh báo cũ; không có thông báo lệch mã thì bật hay tắt cho cùng đầu ra.

## 5. Số đo (ngày 24/12/2026, `node scripts/ban-chat/do-thong-bao.mjs`, 0 LLM)

**A. Tách 162 thông báo ban hành từ 01/12/2022 của 5 nhóm thử.**

| Nhóm | Thông báo | Nửa đúc / nửa thử | Có chia mục | Số nét nhóm dùng | Đủ chữ cho mọi nét nhóm dùng | Đủ giá trị tất định cho mọi trục | Mã kết luận có dòng trong sổ tay |
|---|---|---|---|---|---|---|---|
| 30.04 | 38 | 19 / 19 | 31 | 3 | 30 | 0 | 38 |
| 21.06 | 37 | 23 / 14 | 30 | 4 | 22 | 0 | 37 |
| 39.26 | 30 | 17 / 13 | 25 | 3 | 18 | 0 | 30 |
| 85.17 | 29 | 16 / 13 | 11 | 3 | 7 | 0 | 29 |
| 38.24 | 28 | 17 / 11 | 13 | 4 | 8 | 0 | 28 |
| Cộng | 162 | 92 / 70 | 110 | | 85 | 0 | 162 |

Theo nét (mẫu số là số thông báo thuộc nhóm có dùng nét đó): chất liệu 113 trên 133; dạng tồn tại và kích thước 122 trên 162; công dụng 124 trên 162; cách làm việc 10 trên 29; quy trình sản xuất 36 trên 65.

Đọc số: 85 trên 162 thông báo có đủ chữ để một người (hoặc hai phiếu đọc) gán điều kiện của sổ tay. Không thông báo nào cho ra giá trị tất định trên **mọi** trục nhóm dùng: phép so cụm cố định không thay được việc đọc hiểu. **Số thông báo khớp hay lệch sổ tay: chưa đo.**

**B. Luật dừng chạy trên kho tiền lệ thật** (826 mục ban hành từ mốc, mã 8 số; lấy mô tả từng mục làm hàng của khách với mã của chính nó).

| Phạm vi | Mục xét | Có thông báo khác trùng mô tả, khác mã | Mức bắt soát | Mức cảnh báo | Thông báo lệch đã bị thay thế |
|---|---|---|---|---|---|
| 30.04, 21.06, 39.26, 38.24 | 167 | 0 | 0 | 0 | 0 |
| 85.17 | 31 | 6 | 2 | 4 | 3 |
| Toàn kho | 826 | 11 | 4 | 7 | 3 |

11 ca thuộc 6 cặp thông báo, đã soát tay từng ca:

- 3 cặp là bản gốc và bản sửa đổi, thay thế mà repo đã phân tích (ca `851779-01`, `851779-02`, `851779-03`, nhóm A của [`docs/giao-viec/so-tay/tien-le-lech/`](../giao-viec/so-tay/tien-le-lech/README.md)). Luật dừng xếp đúng chiều: bản thay thế lệch mã thì bắt soát, bản đã bị thay thế thì chỉ cảnh báo.
- 1 cặp mới, chưa có trong 42 ca đã phân tích: hai thông báo cùng ngày 10/07/2024 về hạt nhựa PET tái sinh, hai mã khác nhau. Xem [phiếu lượt 1](../giao-viec/so-tay/tien-le-lech/luat-dung-tb-moi-luot-1.md).
- 2 cặp có một bên là thông báo trước mốc: chỉ cảnh báo.

**C. Bộ 50 ca thông báo.** `node scripts/test-benchmark-50-ca-tb-tchq.mjs`: 26 trên 26 đạt cả khi tắt lẫn khi bật chế độ `tb-moi-bat-soat`, cùng danh sách kết quả. Số đúng mã qua Cổng thật (ảnh chụp 05/12/2026 trong bộ đề: 47 trên 50) **chưa đo lại**: công tắc không đổi mã, và phép đo đó gọi LLM trên Cổng thật.

**D. Tắt công tắc thì đầu ra như trước.** Chạy `traDoiChieuTienLeCuoi` trên 4.837 mô tả của kho tiền lệ (mỗi mô tả đi với mã của chính nó) và `danhGiaDuBanChatB0` trên 1.210 mô tả, rồi băm SHA-256 toàn bộ đầu ra:

| Cây mã | Công tắc | Ca có thông báo lệch mã | 16 ký tự đầu mã băm đối chiếu tiền lệ | 16 ký tự đầu mã băm cổng Bước 0 |
|---|---|---|---|---|
| Trước đơn vị này (`a54b7628d`, là `main` cộng khế ước S10) | không có | 83 | `17e9f563c2cbd1ec` | `30c1bcca3e1fc7cf` |
| Nhánh này | tắt | 83 | `17e9f563c2cbd1ec` | `30c1bcca3e1fc7cf` |
| Nhánh này | `on` (cả hai chế độ) | 83 | `2b288d33ecb1883a` | `36cad49e172532aa` |
| Nhánh này | `tb-moi-bat-soat` | 83 | `2b288d33ecb1883a` | `30c1bcca3e1fc7cf` |
| Nhánh này | `net-thu-nam` | 83 | `17e9f563c2cbd1ec` | `36cad49e172532aa` |

Tắt công tắc: trùng từng byte. Bật từng chế độ chỉ đổi đúng phần của chế độ đó. Bật công tắc: số ca lệch mã không đổi (83), tức không ca nào được bớt cần người soát.

## 6. Giới hạn đã biết

- Phép so "cùng mặt hàng" chỉ nhận cụm tiếng Việt có dấu. Khách khai không dấu, tiếng Anh hoặc tiếng Trung thì ra `CHUA_XAC_DINH`, tức mức cảnh báo.
- Hiện 1.259 trên 1.269 thẻ còn ít nhất một nét `CHUA_THAY` và chưa có lời xác nhận nào của người soát, nên trên thực tế mức bắt soát chỉ bật khi hai mô tả **trùng nguyên văn**. Đo lại trên kho thật sau khi siết: vẫn 11 mục có thông báo trùng mô tả khác mã, 4 mục lên mức bắt soát (cả 4 đều do trùng nguyên văn), 7 mục cảnh báo; mã băm đầu ra khi bật công tắc không đổi so với trước khi siết. Muốn luật bắt được nhiều hơn phải có người soát xác nhận thẻ từng nhóm và có giá trị trên trục của từng thông báo (việc ở mục 7).
- Bộ trích con số sẵn có bỏ qua con số đi sau dấu so sánh (lớn hơn, nhỏ hơn), nên hàm lượng dạng khoảng thường không đọc ra.
- Kho tiền lệ có mục trùng số hiệu với mô tả hơi khác nhau; danh sách lệch có thể nêu một số hiệu hai lần.
- **Phát hiện ngoài phạm vi:** phép đối chiếu tiền lệ của bộ đi bậc đọc thẳng `data/precedents.json`, chưa qua bộ lọc thông báo đã bị thay thế (`locHieuLuc` của `lib/tien-le-thay-the.js`) như `lib/data.js`. Khi tắt công tắc, thông báo đã bị thay thế vẫn được tính là tiền lệ khớp hoặc lệch. Đơn vị này không sửa hành vi đó; khi bật công tắc nó chỉ gắn nhãn.
- Bảng đấu nối (`data/luat/dau-noi.json`): hai đường `/api/classify` và `/api/suggest` đã khai cờ `HS_THE_BAN_CHAT` ở kho sổ tay nhóm và ghi chú ở kho tiền lệ. `data/ban-chat/` chưa là một kho riêng trong bảng đó; nó được khai lớp `BO_TRO` ở `data/lop-kho.json`.

## 7. Việc tiếp theo (ngoài phạm vi đơn vị này)

1. Gán điều kiện của sổ tay theo chữ thông báo cho 92 thông báo nửa đúc của 5 nhóm thử, bằng công cụ hai phiếu sẵn có (`scripts/ho-so-ma/so-phieu-dieu-kien.mjs`), mô hình miễn phí, chỉ gửi chữ thông báo công khai. Ca khớp thành ca thử của cổng 10 DÒ; ca lệch vào `docs/giao-viec/so-tay/tien-le-lech/`. Thông báo nửa thử chỉ để đo.
2. Cho bộ đi bậc lọc thông báo đã bị thay thế bằng `locHieuLuc` (đổi hành vi đường khách: cần PR riêng và người duyệt độc lập).
3. Chạy bóng từng chế độ của `HS_THE_BAN_CHAT` trên lưu lượng thật trước khi đề nghị bật.
4. Khi thẻ bản chất được dùng để hỏi khách: khai `data/ban-chat/` thành một kho riêng trong bảng đấu nối.
5. Người soát đọc thẻ từng nhóm và ghi lời xác nhận nét nào nhóm không dùng vào `data/ban-chat/ghi-de-tay.json` (khoá `xacNhanKhongDung`, kèm tên và ngày), bắt đầu từ 5 nhóm thử. Chỉ khi thẻ đầy đủ thì phép so trục mới được kết luận cùng mặt hàng.
