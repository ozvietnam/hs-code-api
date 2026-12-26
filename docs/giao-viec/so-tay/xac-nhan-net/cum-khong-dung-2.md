# Phiếu xác nhận theo cụm, lượt 2: nhóm nào KHÔNG dùng nét nào

Trạng thái: **CEO đã ký ngày 26/12/2026** ("Không dùng"). CEO ký theo cụm, không đọc riêng từng ô; mỗi ô trong `data/ban-chat/ghi-de-tay.json` mang `theo: cum:<chữ>` để rút được cả cụm. Câu hỏi định nghĩa ở cuối phiếu CEO trả lời cùng ngày: **"Có tính đi."** Lập ngày 26/12/2026, tiếp phiếu sáu cụm A đến F ([`cum-khong-dung.md`](cum-khong-dung.md)). Danh sách máy đọc: [`cum-khong-dung-2.json`](cum-khong-dung-2.json).

**Ký nghĩa là gì.** Như phiếu trước: "không dùng" nghĩa là chữ của Biểu thuế ở nhóm đó không lấy nét này để chia mã. Ký nhầm thì máy có thể bỏ qua một khác biệt có thật. Sau này chữ luật cho thấy có dùng thì "có" tự thắng, không cần gỡ chữ ký.

| Cụm | Nét | Số nhóm | Ô đã biết là có dùng mà bộ từ không thấy | Trong đó chữ biểu có nêu |
|---|---|---|---|---|
| G | Quy trình sản xuất, mức độ chế biến | 138 | 13/648 | 5 |
| H | Dạng tồn tại và kích thước | 104 | 44/852 | 24 |
| I | Cách làm việc | 73 | 1/210 | 0 |
| K | Công dụng | 63 | không đo, xem dưới | |
| L | Chất liệu | 18 | 33/980 | 4 |

Lúc ký có 454 ô, nay còn 396 ô (rút 58 ô vì chú giải Phần, Chương, xem dưới). Ký cả năm cụm đưa số thẻ đủ năm nét từ 458 lên 662; cùng [phiếu lượt 5](cum-khong-dung-5.md) thì là 674. (Số thẻ tính lại sau khi bỏ vế "đã hoặc chưa" ở tên nhóm, xem [phiếu lượt 5](cum-khong-dung-5.md).) Các ô còn lại nằm ở [phiếu lượt 3](cum-khong-dung-3.md).

## Danh sách này lập thế nào

1. Đọc lại toàn bộ 1.325 ô còn trống (Claude đọc tên nhóm và cụm từ hai mô hình trích). Lượt đọc này thấy thêm các ô luật **có** dùng mà hai mô hình bỏ sót hoặc nói lệch nhau, đã ghi ở khoá `doTuKhoa` của `net-hai-phieu.json`.
2. Dò **toàn văn** tên nhóm và mọi tên dòng thuế bằng một bộ từ rộng cho từng nét. Dính từ nào thì để riêng, không đưa vào phiếu. Có trừ sẵn vài chữ vay mượn: "thuộc nhóm…", "loại tương tự", vế "đã hoặc chưa…", tỷ lệ "tính theo trọng lượng"; và ở Chương 82 đến 96, các động từ chỉ việc máy hay dụng cụ làm (cắt, hàn, chế biến).
3. Đo bộ từ trên các ô đã biết là có dùng (hai cột cuối): cột trước là số ô có dùng mà bộ từ không thấy từ nào. Cột sau là số ô trong đó chính chữ biểu có nêu, tức chỗ bộ từ hở thật; còn lại là nét chỉ có trong sổ tay. Cụm H hở nhiều nhất, nên nếu anh chỉ muốn đọc kỹ một cụm thì đọc cụm H.
4. Cụm K chọn tay, chỉ lấy nguyên liệu và bán thành phẩm, nên phép đo ở bước 3 không áp dụng.

**Giới hạn.** Chỉ một người đọc (Claude), chưa có người soát hải quan. Phép dò lúc lập phiếu chỉ xét chữ của Biểu thuế; chú giải Phần, Chương đối chiếu sau khi ký, chú giải chi tiết chưa đối chiếu.

**Đã rút một ô trước khi ghi chữ ký:** nét quy trình sản xuất của `25.23` (xi măng). Biểu tách 2523.10 "Clanhke xi măng" khỏi xi măng, và chú giải phân nhóm nói xi măng poóc lăng là "xi măng thu được từ việc nghiền clinker", tức có chia theo mức gia công. Ô này nay ghi là nhóm **có** dùng nét. Sau đó đã dò thêm chú giải phân nhóm cho các ô của phiếu này và phiếu lượt 5 bằng một bộ từ, không thấy ô nào khác; phép dò theo từ nên có thể còn sót.

**Đã rút 22 ô sau khi ký**, vì chú giải Chương có nêu nét đó làm điều kiện vào nhóm. Quy trình sản xuất: `04.10` (côn trùng "đã chế biến hoặc bảo quản bằng cách khác" không vào), `10.02`, `10.03`, `10.04`, `10.07`, `10.08` (hạt "đã xát vỏ hoặc chế biến cách khác" không vào Chương 10), `25.07`, `25.09`, `25.12`, `25.21`, `25.24`, `25.29` (Chương 25 không gồm hàng "đã nung, tôi"), `69.03`, `69.10`, `69.11`, `69.12`, `69.14` (Chương 69 chỉ gồm gốm "đã được nung sau khi tạo hình"). Dạng: `31.03`, `31.04` ("không được tạo thành các hình dạng hoặc đóng gói" như 31.05); `32.03`, `32.05`, `32.06` (thuốc màu "ở dạng lỏng hoặc dạng nhão" để sản xuất sơn thì sang 32.12). Các ô này nay ghi là nhóm **có** dùng nét, kèm nguyên câu chú giải (khoá `tuChuGiai` của `net-hai-phieu.json`).

**Đã rút thêm 34 ô, lượt hai**, sau khi QT soát #3411 chỉ ra phép đối chiếu trước còn sót (chú giải của Chương khác, của Phần, định nghĩa một chữ trong tên nhóm). Quy trình sản xuất (13 ô): `28.04`, `44.10`, `44.11`, `48.20`, `53.06`, `62.16`, `70.09`, `72.02`, `75.05`, `75.06`, `78.04`, `79.04`, `79.05`. Dạng (19 ô): `04.05`, `04.10`, `28.27`, `31.01`, `33.03`, `34.04`, `43.03`, `43.04`, `53.08`, `59.03`, `59.10`, `61.05`, `61.06`, `61.09`, `62.05`, `63.09`, `66.02`, `72.02`, `74.05`. Công dụng: `40.04`. Chất liệu: `82.12`. Cụm H rút nhiều nhất, đúng như cột "bộ từ hở" ở bảng trên đã báo.

**Đã rút thêm hai ô, lượt ba** (QT chỉ ra khi ký #3411): quy trình sản xuất của `42.06` và `95.07`. Chú giải 1(c) Chương 95 đưa dây cước "đã cắt thành từng đoạn nhưng chưa làm thành dây câu" sang 42.06, Chương 39 hoặc Phần XI.

## Cụm G. Quy trình sản xuất, mức độ chế biến: 138 nhóm

Tên nhóm và tên dòng thuế không chia theo cách làm ra món hàng: ngũ cốc, quặng, muối vô cơ, đồ nhựa, đồ gốm, dụng cụ, xe, đồ chơi. Với máy móc (`84.05`, `84.33`, `84.53`, `84.68`), chữ "hàn", "chế biến", "cắt" nói việc máy làm, không nói máy được làm ra thế nào.

- Chương 09: 0903
- Chương 11: 1108
- Chương 12: 1201, 1204, 1205, 1206, 1209
- Chương 15: 1502
- Chương 18: 1804
- Chương 21: 2105
- Chương 23: 2307
- Chương 27: 2702, 2703, 2705, 2716
- Chương 28: 2805, 2809, 2811, 2830, 2833, 2835, 2842, 2843, 2847, 2849, 2850
- Chương 32: 3205, 3206
- Chương 33: 3303, 3306
- Chương 34: 3406
- Chương 35: 3501
- Chương 36: 3601, 3603, 3604, 3605
- Chương 38: 3815, 3816, 3817
- Chương 39: 3922, 3925
- Chương 44: 4402, 4405, 4414, 4415, 4416
- Chương 48: 4806, 4812
- Chương 49: 4902, 4908
- Chương 50: 5001
- Chương 51: 5109
- Chương 64: 6402
- Chương 65: 6506
- Chương 68: 6807
- Chương 70: 7008
- Chương 72: 7205
- Chương 73: 7313, 7320
- Chương 74: 7405, 7406
- Chương 75: 7504
- Chương 76: 7603, 7608
- Chương 79: 7903
- Chương 82: 8201, 8203, 8204, 8206, 8208, 8209, 8210, 8213, 8214
- Chương 83: 8301, 8302, 8304, 8307, 8309, 8310
- Chương 84: 8405, 8414, 8433, 8437, 8438, 8453, 8468, 8485
- Chương 85: 8538, 8548
- Chương 87: 8701, 8703, 8706, 8707, 8711, 8716
- Chương 89: 8902, 8908
- Chương 93: 9301, 9302, 9303, 9304, 9306, 9307
- Chương 94: 9402, 9403
- Chương 95: 9504, 9505, 9506, 9508
- Chương 96: 9604, 9605, 9607, 9609, 9610, 9615, 9616, 9617, 9618, 9620
- Chương 97: 9705, 9706
- Chương 98: 9805, 9816, 9819, 9820, 9821, 9823, 9825, 9826, 9832, 9833, 9835, 9838, 9846, 9850, 9851, 9853

## Cụm H. Dạng tồn tại và kích thước: 104 nhóm

Tên nhóm và tên dòng thuế không chia theo dạng, kích thước, cấu tạo, bộ phận hay cách đóng gói. Gồm cả chỗ luật viết "đã hoặc chưa…" (cả hai trường hợp đều vào nên không phân biệt được gì) và chỗ chỉ nêu tỷ lệ phần trăm (thuộc nét chất liệu).

- Chương 09: 0903
- Chương 11: 1107, 1109
- Chương 12: 1201, 1204, 1205, 1206
- Chương 15: 1502, 1503, 1505, 1521, 1522
- Chương 17: 1703
- Chương 18: 1804
- Chương 21: 2105
- Chương 22: 2203, 2207, 2209
- Chương 23: 2307
- Chương 25: 2502, 2507, 2509, 2521, 2524, 2529
- Chương 27: 2704, 2706, 2708, 2713
- Chương 28: 2805, 2807, 2818, 2828, 2833, 2849, 2850, 2852
- Chương 29: 2921, 2924, 2940
- Chương 32: 3201, 3202, 3210
- Chương 34: 3406
- Chương 35: 3501
- Chương 36: 3605
- Chương 38: 3803, 3807, 3812, 3814, 3817, 3821
- Chương 41: 4113
- Chương 44: 4414
- Chương 48: 4821
- Chương 49: 4904, 4908
- Chương 50: 5001
- Chương 53: 5309, 5310, 5311
- Chương 55: 5512, 5515, 5516
- Chương 58: 5805, 5809
- Chương 61: 6110, 6111, 6114, 6116
- Chương 62: 6210
- Chương 63: 6301, 6302, 6303
- Chương 65: 6506
- Chương 67: 6703
- Chương 69: 6914
- Chương 74: 7401
- Chương 75: 7501
- Chương 83: 8310
- Chương 84: 8444, 8464
- Chương 86: 8601, 8602, 8603, 8605
- Chương 87: 8705
- Chương 89: 8905, 8908
- Chương 90: 9004, 9019
- Chương 91: 9104
- Chương 93: 9302
- Chương 95: 9505
- Chương 96: 9604
- Chương 97: 9704, 9706
- Chương 98: 9823, 9838, 9846, 9848, 9850, 9851, 9853

## Cụm I. Cách làm việc: 73 nhóm

Hàng không có nguồn năng lượng hay nguyên lý hoạt động trong lời luật: đồ dùng cầm tay đơn giản, đồ kim loại văn phòng, vỏ và dây đồng hồ, đồ trang trí, tem, tượng, vật liệu.

- Chương 22: 2203
- Chương 36: 3605
- Chương 39: 3925
- Chương 40: 4010
- Chương 49: 4905
- Chương 70: 7010
- Chương 82: 8206, 8209, 8212, 8215
- Chương 83: 8303, 8304, 8307, 8308, 8310
- Chương 84: 8434, 8439, 8442, 8449, 8454
- Chương 85: 8534
- Chương 86: 8609
- Chương 89: 8902, 8906, 8908
- Chương 90: 9003, 9004, 9023, 9033
- Chương 91: 9110, 9111, 9112, 9113, 9114
- Chương 93: 9307
- Chương 95: 9507
- Chương 96: 9601, 9602, 9604, 9605, 9606, 9609, 9610, 9614, 9615, 9619, 9620
- Chương 97: 9702, 9703, 9704, 9705, 9706
- Chương 98: 9805, 9808, 9816, 9820, 9823, 9825, 9826, 9827, 9828, 9829, 9830, 9833, 9835, 9837, 9838, 9841, 9842, 9847, 9850, 9851, 9853

## Cụm K. Công dụng: 63 nhóm

Nguyên liệu và bán thành phẩm: nhựa nguyên sinh, cao su, gỗ, sợi, vải, kim loại quý. Tên nhóm và tên dòng thuế không nói dùng vào việc gì.

- Chương 34: 3404
- Chương 35: 3504, 3507
- Chương 38: 3802, 3803, 3805, 3806, 3817
- Chương 39: 3901, 3903, 3904, 3905, 3906, 3908, 3910, 3911
- Chương 40: 4002, 4003, 4005, 4007
- Chương 43: 4302
- Chương 44: 4403, 4405, 4407, 4410, 4411, 4412
- Chương 45: 4501, 4504
- Chương 55: 5503, 5504
- Chương 56: 5602, 5603, 5604, 5605, 5606
- Chương 58: 5801, 5802, 5803, 5810, 5811
- Chương 60: 6002, 6003, 6004
- Chương 68: 6807
- Chương 70: 7001
- Chương 71: 7101, 7103, 7105, 7106, 7107, 7109, 7110, 7111
- Chương 73: 7303
- Chương 98: 9811, 9826, 9830, 9835, 9837, 9839, 9852, 9853

## Cụm L. Chất liệu: 18 nhóm

Hàng gọi tên theo công dụng hoặc loại vật (nến, diêm, bản đồ vẽ tay, ô dù, dao cạo, súng lục, tranh khắc, đồ cổ), lời luật không nêu làm bằng gì.

- Chương 34: 3406
- Chương 36: 3603, 3605
- Chương 37: 3705
- Chương 49: 4903, 4904, 4910
- Chương 65: 6507
- Chương 66: 6601, 6602
- Chương 93: 9302
- Chương 96: 9618
- Chương 97: 9702, 9704, 9706
- Chương 98: 9812, 9820, 9823

## Câu hỏi định nghĩa: tên hàng đã nói luôn công dụng

**CEO trả lời ngày 26/12/2026: "Có tính đi."** Các ô trong danh sách dưới ghi là nhóm **có** dùng nét công dụng, mang `theo: dinh-nghia:ten-hang-noi-cong-dung`, căn cứ là tên nhóm. Máy chưa đọc được công dụng từ tên hàng trong mô tả, nên ở các nhóm này phép so chưa được kết luận "cùng mặt hàng" (S11 mục 3).

**Bốn ô đã ký, đổi theo.** Soát lại các ô công dụng CEO đã ký "không dùng" thì thấy bốn nhóm có tên hàng cũng nói công dụng: `65.02` thân mũ (`65.01` thì đã tính), `74.15` đinh, `90.12` kính hiển vi, `97.04` tem bưu chính. CEO trả lời cùng ngày: **"Đổi cả bốn"**. Bốn chữ ký cũ đã rút, bốn nhóm vào danh sách dưới.

**Ba ô bỏ khỏi danh sách.** QT soát #3417 chỉ ra ba nhóm trong 79 có tên không nói công dụng: `71.16` "Sản phẩm bằng ngọc trai…" chỉ nói chất liệu; `83.07` "Ống dễ uốn…" và `98.47` "Ô ngăn hình mạng…" chỉ nói dạng và chất liệu. Người lập (Claude) xếp nhầm. Ba ô về "máy chưa thấy", chờ người hải quan ([tờ đọc](to-doc-nguoi-hai-quan.md)), khoá `deRieng` của tệp máy đọc. Danh sách còn 79 - 3 + 4 = 80 nhóm.

Ở 80 nhóm, tên hàng tự nói công dụng mà không có chữ "dùng để": `34.06` nến, `31.02` phân bón, `36.05` diêm, `92.05` nhạc cụ hơi. Số thẻ đủ năm nét từ 1.162 lên 1.234.

- Chương 22: 2209
- Chương 24: 2402
- Chương 31: 3101, 3102, 3104
- Chương 32: 3211
- Chương 34: 3406
- Chương 35: 3503, 3505
- Chương 36: 3601, 3602, 3603, 3605
- Chương 38: 3815, 3816
- Chương 39: 3914
- Chương 40: 4010
- Chương 44: 4416
- Chương 48: 4806, 4812, 4817
- Chương 49: 4904, 4905, 4909, 4910
- Chương 58: 5807
- Chương 59: 5910
- Chương 61: 6110, 6117
- Chương 62: 6213, 6214, 6215, 6217
- Chương 63: 6302
- Chương 64: 6401, 6405
- Chương 65: 6501, 6502, 6504
- Chương 67: 6702, 6704
- Chương 69: 6901, 6902
- Chương 71: 7118
- Chương 73: 7316
- Chương 74: 7415
- Chương 82: 8206, 8212
- Chương 84: 8410, 8429, 8482
- Chương 85: 8502, 8506
- Chương 86: 8601
- Chương 87: 8711
- Chương 88: 8801, 8802
- Chương 89: 8904, 8906, 8907
- Chương 90: 9012, 9016
- Chương 91: 9101, 9102, 9103, 9107, 9109
- Chương 92: 9201, 9205, 9207
- Chương 93: 9302, 9307
- Chương 96: 9604, 9606, 9607, 9615, 9617, 9620
- Chương 97: 9704
- Chương 98: 9832

## Còn lại sau phiếu này

752 ô dính ít nhất một từ của nét đang xét nên cần đọc từng ô, không ký theo cụm được.
