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
6. `lib/tien-le-thay-the.js` (`thayTheCua`, `danhSach`) đọc `data/luat-goc/thong-bao.jsonl`: quan hệ sửa đổi, thay thế giữa các thông báo.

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

**Chốt thêm ngày 26/12/2026.** CEO ký sáu cụm nét làm số thẻ đầy đủ ở đường khách tăng từ 10 lên 107. Ở 33 nhóm khác, nét chất liệu chính là tên chất, tên loài (định nghĩa CEO chốt); bộ cụm không đọc được tên đó trong mô tả nên hai axit khác nhau cùng "đựng thùng bằng nhựa" từng ra `CUNG`. `thongTinNhom` không coi các nhóm này là đầy đủ, tới khi có bộ đọc tên chất, tên loài. **Hoãn viết bộ đọc (đo ngày 26/12/2026):** nay là 81 nhóm, tính cả các nhóm có công dụng là chính tên hàng (định nghĩa CEO chốt cùng ngày, cùng chốt chặn này). Trong 794 thông báo từ mốc Danh mục 01/12/2022 trở đi ở `data/precedents.json`, chỉ 4 cái thuộc các nhóm này: `6471/TB-CHQ` (etan, 29.01), `21662/TB-CHQ` (1,4-butanediol, 29.05), `4009/TB-TCHQ` (o-TDA, 29.21), `7700/TB-CHQ` (tảo biển đỏ, 12.12). Ba chất đầu không có tên trong dòng thuế của nhóm, nên bộ đọc lấy tên từ Biểu thuế cũng không nhận ra. Khi chưa có bộ đọc, thông báo lệch mã ở các nhóm này vẫn được nêu ở mức cảnh báo, không bị bỏ qua. Đo lại khi có thêm thông báo mới thuộc Chương 28, 29. Công tắc `HS_THE_BAN_CHAT` vẫn mặc định tắt, và khi bật thì luật dừng cũng không đổi mã. QT gợi ý ở #3415: bộ cụm nay nhận thêm "chưa cách điện", "có cách điện" (`73.12`, `74.13`, `76.14`, `85.44`) và "chưa lắp ghép với thiết bị" (`73.09`, `73.10`, `76.11`, `76.12`) ở tên nhóm, chỉ làm cụm báo hiệu.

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

Đọc số: 85 trên 162 thông báo có đủ chữ để một người (hoặc hai phiếu đọc) gán điều kiện của sổ tay. Không thông báo nào cho ra giá trị tất định trên **mọi** trục nhóm dùng: phép so cụm cố định không thay được việc đọc hiểu. **Số thông báo khớp hay lệch sổ tay:** đo ở phần G.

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

**E. Bộ đi bậc bỏ thông báo đã bị thay thế** (đơn vị hoàn tất, cùng phép đo với phần D: 4.837 mô tả của kho tiền lệ).

| Bộ lọc thông báo đã bị thay thế | Mục trong kho đối chiếu | Ca có thông báo lệch mã | 16 ký tự đầu mã băm đối chiếu tiền lệ |
|---|---|---|---|
| Tắt (`HS_LOC_TB_THAY_THE=false`) | 4.914 | 83 | `17e9f563c2cbd1ec` (trùng mốc của phần D) |
| Bật (mặc định mới) | 4.893 | 76 | `4d96eea713ab1d03` |

Bộ lọc bỏ 21 mục của các thông báo đã bị Hải quan sửa đổi, thay thế; 49 mô tả đổi đầu ra, 7 ca thôi bị gắn lệch mã vì bên lệch là bản đã bị thay thế (ví dụ `2090/TB-TCHQ` không còn bị `3682/TB-TCHQ` kéo lệch). Các dòng "Nhánh này" của phần D đo trước thay đổi này; số của phần D ứng với bộ lọc tắt.

**F. Chạy lại ngoại tuyến trên 5.727 tờ khai thật** (`data/oz-gold-final.jsonl`, `node scripts/ban-chat/chay-lai-to-khai.mjs`, 0 LLM). Đây **không phải** chạy bóng trên lưu lượng thật: nó chỉ đo hai phép tất định (đối chiếu tiền lệ, cổng Bước 0) trên mô tả và mã của tờ khai đã thông quan.

| Cấu hình | Có thông báo trùng mô tả, cùng mã | Trùng mô tả, khác mã | Cần người soát | Ca đổi đầu ra đối chiếu so với dòng trên | Ca đổi đầu ra cổng Bước 0 so với dòng trên |
|---|---|---|---|---|---|
| Công tắc tắt, không lọc thông báo đã bị thay thế | 2.297 | 0 | 0 | (mốc) | (mốc) |
| Công tắc tắt, có lọc (mặc định mới) | 2.297 | 0 | 0 | 0 | 0 |
| `HS_THE_BAN_CHAT=on` | 2.297 | 0 | 0 | 0 | 5.727 |

Đọc số: bộ lọc không đổi đầu ra của tờ khai nào. Bật công tắc: không tờ khai nào lên mức bắt soát hay nhận cảnh báo; cả 5.727 tờ khai có thêm trường nét thứ năm, 647 tờ khai có chữ về quy trình sản xuất hoặc mức độ chế biến, không tờ khai nào bị nét này chặn ở Bước 0.

**G. Hai phiếu đọc 90 thông báo nửa đúc còn hiệu lực của 5 nhóm thử** (hai mô hình khác hãng chạy tại máy chủ nhà, không tốn phí; phép so tất định). Chi tiết, việc cho người soát và giới hạn: [`hai-phieu-luot-1/`](../giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/README.md).

| Dò sổ tay (396 điều kiện) | Số |
|---|---|
| Điều kiện thoả / trái / thông báo không nêu / hai phiếu lệch | 242 / 1 / 55 / 98 |
| Thông báo nói ngược sổ tay, cả hai phiếu cùng thấy | 1 (`20104/TB-CHQ`, nhóm 3824) |
| Thông báo có một phiếu thấy ngược (người đọc trước) | 21 |
| Thông báo khớp đủ / khớp một phần / không nêu / còn lệch phiếu | 37 / 10 / 1 / 20 |

| Dò bảng anh em, cổng 10 DÒ (50 thông báo của `3004, 3926, 8517`) | Số |
|---|---|
| Tới đúng mã thông báo kết luận (thành ca thử, [`vi-du/3926.jsonl`](../giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/vi-du/3926.jsonl)) | 8 |
| Bảng dừng lại hỏi thêm | 39 |
| Bảng đẩy hàng ra ngoài nhóm (bộ phận của nhóm 8517, mã `85177921`) | 3 |
| Bảng đi tới mã khác | 0 |

**H. Vế bộ phận của nhóm 85.17 và số đo chạy bóng (24/12/2026).** Bảng anh em cấp nhóm `8517` thêm hai vế cho bộ phận theo Chú giải 2(b) Phần XVI, kèm loại trừ theo Chú giải 2(a). Sổ tay không đổi vì mục `boPhan` đã nói đúng luật; công cụ đọc thông báo lấy ngoại lệ từ mục đó. Đo lại 14 thông báo: số ca bị đẩy ra ngoài nhóm `3 → 0`, chi tiết ở [`hai-phieu-luot-2-8517/`](../giao-viec/so-tay/tien-le-lech/hai-phieu-luot-2-8517/README.md).

Lượt chạy bóng sẵn có (`HS_BONG_PHEU_7_KENH=shadow`) nay ghi thêm 5 ô, chỉ số đếm và đúng/sai, chạy sau khi đã trả khách, 0 lượt LLM. Không thêm cờ mới, không cần bật `HS_THE_BAN_CHAT`:

| Ô | Nghĩa |
|---|---|
| `bcNetThuNam` | câu của khách có chữ thuộc nét thứ năm hay không |
| `bcDoiChieu` | lượt có tới bước đối chiếu thông báo hay không |
| `bcTbLech` | số thông báo cùng tên hàng mà khác mã |
| `bcTbBatSoat` | trong đó bao nhiêu sẽ làm máy dừng chờ người soát nếu bật `tb-moi-bat-soat` |
| `bcTbCanhBao` | bao nhiêu chỉ ở mức cảnh báo |
| `bcCuTbLech`, `bcCuTbBatSoat`, `bcCuTbCanhBao` | cùng ba số trên nhưng so với mã 8 số động cơ đang chạy đã trả khách |

Ba ô `bcCu*` có vì trên máy thật khoảng 19 trên 20 lượt bộ đi bậc dừng hỏi ngay ở cửa nhóm 4 số (QT đọc, `#3316`), nên hiếm khi tới bước đối chiếu ở cuối đường. Chúng cho biết luật dừng sẽ gặp bao nhiêu lượt thật, không nói bộ đi bậc đúng hay sai.

`null` là chưa đo được, khác với `0` là đã đo và không có (L6). Tổng hợp ở mục `banChat` của `GET /api/admin/bong-pheu-7-kenh`, mẫu số tách riêng từng ô (L7).

## 6. Giới hạn đã biết

- Phép so "cùng mặt hàng" chỉ nhận cụm tiếng Việt có dấu. Khách khai không dấu, tiếng Anh hoặc tiếng Trung thì ra `CHUA_XAC_DINH`, tức mức cảnh báo.
- Hiện 1.259 trên 1.269 thẻ còn ít nhất một nét `CHUA_THAY` và chưa có lời xác nhận nào của người soát, nên trên thực tế mức bắt soát chỉ bật khi hai mô tả **trùng nguyên văn**. Đo lại trên kho thật sau khi siết: vẫn 11 mục có thông báo trùng mô tả khác mã, 4 mục lên mức bắt soát (cả 4 đều do trùng nguyên văn), 7 mục cảnh báo; mã băm đầu ra khi bật công tắc không đổi so với trước khi siết. Muốn luật bắt được nhiều hơn phải có người soát xác nhận thẻ từng nhóm và có giá trị trên trục của từng thông báo (việc ở mục 7).
- Bộ trích con số sẵn có bỏ qua con số đi sau dấu so sánh (lớn hơn, nhỏ hơn), nên hàm lượng dạng khoảng thường không đọc ra.
- Kho tiền lệ có mục trùng số hiệu với mô tả hơi khác nhau; danh sách lệch có thể nêu một số hiệu hai lần.
- **Đã sửa ở đơn vị hoàn tất (mục 5, phần E):** phép đối chiếu tiền lệ của bộ đi bậc trước đây đọc thẳng `data/precedents.json`, không qua bảng thông báo đã bị thay thế. Nay nó bỏ thông báo đã bị thay thế bằng chính danh sách của `lib/tien-le-thay-the.js` mà `lib/data.js` dùng, mặc định bật, tắt khẩn cấp bằng `HS_LOC_TB_THAY_THE=false`.
- Hai phiếu đọc chỉ nhận điều cả hai phiếu cùng trích nguyên văn. Câu hỏi phủ định mà thông báo không nói thẳng (hàng không chứa chất nào đó) vì vậy thường không được nhận, và bảng anh em dừng lại hỏi. Hai nhóm thử `2106, 3824` chưa có bảng anh em nên chưa dò được cổng 10.
- Bảng đấu nối (`data/luat/dau-noi.json`): hai đường `/api/classify` và `/api/suggest` đã khai cờ `HS_THE_BAN_CHAT` ở kho sổ tay nhóm và ghi chú ở kho tiền lệ. `data/ban-chat/` chưa là một kho riêng trong bảng đó; nó được khai lớp `BO_TRO` ở `data/lop-kho.json`.

## 7. Việc tiếp theo (ngoài phạm vi đơn vị này)

Bốn việc máy làm được đã xong ở đơn vị hoàn tất (mục 5, phần E đến G): gán điều kiện bằng hai phiếu, lọc thông báo đã bị thay thế ở bộ đi bậc, chạy lại ngoại tuyến trên tờ khai thật, soạn phiếu xác nhận nét. Còn lại là việc của người:

1. ~~Thêm vế cho bộ phận ở bảng anh em nhóm `8517`~~ đã làm (mục 5, phần H). Cùng khuôn lỗi ở `8479`, `8543`, `9031` cũng đã sửa. Các bảng này mới dùng ở phép đo ngoại tuyến: không tệp nào trong `lib/`, `api/` đọc chúng, và đó là chủ ý: hướng để máy đi bảng tự quyết trên đường khách (ADR-0012, `#2515`) đã được ADR-0013 mục 5 thay bằng gói theo bậc cho LLM chọn. Đường khách lấy quy tắc bộ phận từ sổ tay (`soTayBlock`), không từ bảng này.
2. Người soát sổ tay: đọc `20104/TB-CHQ` (nhóm 3824) và 21 thông báo có một phiếu thấy ngược sổ tay; viết lại câu chữ các điều kiện bậc 4 số mà hai phiếu hay đọc lệch (`2106#4.2`, `2106#4.3`).
3. ~~Người soát ký [phiếu xác nhận nét](../giao-viec/so-tay/xac-nhan-net/) của 5 nhóm thử~~ CEO đã xác nhận đủ 8 nét ngày 24/12/2026, ghi ở `data/ban-chat/ghi-de-tay.json`: 7 nét không dùng (khoá `xacNhanKhongDung`), 1 nét có dùng mà máy sót (khoá `xacNhanCoDung`: `3926`, cách làm việc, dòng 39269020 "kéo bằng tay"). Thẻ của cả 5 nhóm thử đã đầy đủ. Khi mới đủ `2106`, `3824`, `8517`, chạy lại 5.727 tờ khai cho kết quả y hệt trước khi xếp (0 ca bắt soát). Lời xác nhận mang tên máy bị từ chối. Chỉ khi thẻ đầy đủ thì phép so trục mới được kết luận cùng mặt hàng.
4. Đọc số đo chạy bóng trên lưu lượng thật (mục 5, phần H) trước khi đề nghị bật `HS_THE_BAN_CHAT`. Máy thật đang đặt sẵn `HS_BONG_PHEU_7_KENH=shadow` (QT đọc ngày 24/12/2026, `#3316`), nên số có ngay khi bản này lên máy thật, miễn là cờ không bị tắt. Phép chạy lại ngoại tuyến ở phần F không thay được việc này. Sổ công tắc đang ghi cờ này chưa chạy và ngày xét 15/12/2026 đã qua; chủ cờ sửa ở `#3316`.
5. Khi thẻ bản chất được dùng để hỏi khách: khai `data/ban-chat/` thành một kho riêng trong bảng đấu nối.
6. Sau khi người soát đã xem 5 nhóm thử: mở rộng hai phiếu sang nhóm khác, và đọc 70 thông báo nửa thử để đo sổ tay và bảng đã sửa.
