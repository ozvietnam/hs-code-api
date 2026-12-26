# Phiếu xác nhận theo cụm, lượt 3: nhóm nào KHÔNG dùng nét nào

Trạng thái: **CEO đã ký ngày 26/12/2026** ("Ký cả 2 đi", trả lời câu hỏi ký phiếu lượt 3 và lượt 4). CEO ký theo cụm, không đọc riêng từng ô; mỗi ô trong `data/ban-chat/ghi-de-tay.json` mang `theo: cum:<chữ>` để rút được cả cụm. Lập ngày 26/12/2026, tiếp [phiếu lượt 2](cum-khong-dung-2.md). Danh sách máy đọc: [`cum-khong-dung-3.json`](cum-khong-dung-3.json).

**Khác phiếu lượt 2 ở đâu.** Ô ở lượt 2 không dính từ nào trong bộ từ dò. Ô ở lượt 3 có dính ít nhất một từ (vài ô không dính nhưng bị chừa ra), Claude đọc chỗ dính và kết luận từ đó không phải tiêu chí của nét. Căn cứ vì vậy yếu hơn lượt 2. Ký nhầm thì máy có thể bỏ qua một khác biệt có thật; sau này chữ luật cho thấy có dùng thì "có" tự thắng.

| Cụm | Nét | Số nhóm |
|---|---|---|
| M | Quy trình sản xuất, mức độ chế biến | 142 |
| N | Dạng tồn tại và kích thước | 81 |
| P | Cách làm việc | 94 |
| Q | Công dụng | 29 |
| R | Chất liệu | 52 |
| S | Dạng, khi chữ luật chỉ nói cách xử lý | 71 |

Lúc ký có 470 ô, nay còn 469 ô (rút một ô, xem cụm Q). Cả năm lượt đã ký: số thẻ đủ năm nét từ 764 lên 1.162; cộng câu CEO trả lời "tên hàng nói công dụng" là có tính (80 nhóm ở phiếu lượt 2) thì là 1.234 trên 1.269. (Số thẻ tính lại sau khi bỏ vế "đã hoặc chưa" ở tên nhóm, xem [phiếu lượt 5](cum-khong-dung-5.md).)

## Danh sách này lập thế nào

1. Đọc 752 ô còn lại sau phiếu lượt 2, mỗi ô xem đúng đoạn chữ luật dính từ. Kết quả: 38 ô luật **có** dùng (đã ghi vào `doTuKhoa` của `net-hai-phieu.json`), 585 ô vào phiếu này, 129 ô để riêng (khoá `deRieng`) vì chưa đủ căn cứ nói có hay không. Sau đó đã đọc lại 129 ô này: 27 ô có dùng, 60 ô sang [phiếu bổ sung](cum-khong-dung-4.md), còn 42 ô ở `deRieng` (nay 30 ô, vì chú giải đã trả lời thêm 12 ô).
2. Rút mẫu ngẫu nhiên đọc lại nguyên câu. Vòng một 140 ô: sai một ô (85.44, luật có chia theo lớp phủ, đã chuyển sang "có") và lộ loại ô nay là cụm S. Sửa xong rút vòng hai 90 ô khác: không thấy ô sai.
3. Sau đó đọc lại nguyên câu luật của mọi ô "dạng" ở chương hàng chế tạo, bỏ khỏi phiếu hai ô (`91.01` "Chỉ có mặt hiển thị bằng cơ học", `92.07` "Nhạc cụ có phím bấm") vì luật có chia theo cấu tạo. Phiếu còn 583 ô.
4. Sau đó đọc chú giải phân nhóm của các ô ở phiếu này và phiếu lượt 4 (chỉ những nhóm có chú giải phân nhóm), bỏ thêm một ô: nét quy trình của `54.02`. Biểu tách 5402.3 "Sợi dún", chú giải nói sợi dún là sợi "đã được làm thay đổi bằng quá trình cơ học hoặc vật lý". Phiếu còn 582 ô.
5. Sau đó đối chiếu chú giải Phần và Chương, bỏ thêm 26 ô nét quy trình vì chú giải Chương nêu nét đó làm điều kiện vào nhóm. Ví dụ `84.82`: chỉ nhận bi thép "đã đánh bóng", bi khác sang 73.26; `38.25`: "bùn cặn chưa làm ổn định"; Chương 69: gốm "đã được nung sau khi tạo hình". Phiếu còn 556 ô. Dò tiếp nét công dụng và chất liệu thì bỏ thêm 5 ô: công dụng của `03.02`, `03.03`, `03.04` (cá "không thích hợp dùng làm thức ăn cho người" ra khỏi Chương 3), chất liệu của `66.03` (phụ kiện "từ vật liệu dệt" không vào) và `94.02` (tấm "bằng thủy tinh" không phải bộ phận). Phiếu còn 551 ô.
6. QT soát #3411 chỉ ra bước 5 còn sót: chú giải của Chương khác hoặc của Phần gọi đích danh nhóm, chú giải định nghĩa chữ trong tên nhóm, tên nhóm khác loại trừ nhóm này. Dò lại đủ các kiểu đó, đọc từng chỗ trúng, bỏ thêm 81 ô. Phiếu còn 470 ô. Từ nay `scripts/ban-chat/do-chu-giai.mjs` dò lại mỗi lần chạy kiểm; chỗ trúng nào chưa đọc thì cổng đỏ.
7. Trước khi ghi chữ ký, thêm hai chữ "cắt", "làm thành" vào bộ từ của cổng theo lời soát của QT ở #3411, đọc 231 chỗ trúng mới: không ô nào của phiếu này hay phiếu lượt 4 phải bỏ.

**Giới hạn.** Người lập và người đọc lại mẫu là một (Claude), chưa có người soát hải quan. Mẫu 90 ô không thấy sai không có nghĩa cả phiếu sạch: vẫn có thể còn tới khoảng 3% ô sai. Đã xét chữ của Biểu thuế, chú giải phân nhóm, chú giải Phần và Chương (tìm bằng bộ từ rồi đọc câu); chưa xét chú giải chi tiết.

## Cụm M. Quy trình sản xuất, mức độ chế biến: 142 nhóm

Từ bị dính là việc máy làm ("máy ép", "đúc kim loại"), là tên chất ("tổng hợp", "nhân tạo"), là trạng thái lắp ráp (thuộc nét dạng), hoặc trùng chữ ("may mặc", "thuộc da").

- Chương 01: 0101, 0102, 0103, 0104, 0105, 0106
- Chương 03: 0301
- Chương 06: 0601
- Chương 12: 1208
- Chương 13: 1301
- Chương 17: 1704
- Chương 22: 2203, 2209
- Chương 24: 2402, 2404
- Chương 27: 2701, 2711, 2714, 2715
- Chương 28: 2818, 2826, 2853
- Chương 29: 2904, 2906, 2908, 2911, 2919, 2932, 2933, 2934, 2939
- Chương 31: 3102, 3104
- Chương 32: 3202, 3208, 3209, 3213, 3214
- Chương 33: 3304, 3305
- Chương 34: 3402, 3407
- Chương 35: 3504
- Chương 36: 3606
- Chương 38: 3801, 3807, 3810, 3813
- Chương 39: 3923, 3924
- Chương 42: 4201, 4203, 4205
- Chương 44: 4417, 4419, 4421
- Chương 45: 4503
- Chương 48: 4816, 4819, 4822
- Chương 49: 4903
- Chương 52: 5207
- Chương 53: 5307
- Chương 56: 5601, 5609
- Chương 59: 5909
- Chương 64: 6403, 6405
- Chương 65: 6507
- Chương 66: 6601, 6602, 6603
- Chương 67: 6704
- Chương 68: 6801, 6810, 6811, 6813
- Chương 70: 7011, 7013
- Chương 71: 7105, 7116, 7118
- Chương 73: 7302, 7309, 7316, 7317, 7319
- Chương 74: 7413, 7418
- Chương 75: 7507
- Chương 76: 7609, 7611, 7614, 7615
- Chương 79: 7907
- Chương 82: 8205, 8207, 8211, 8212
- Chương 83: 8305, 8308
- Chương 84: 8424, 8441, 8446, 8449, 8454, 8455, 8460, 8474, 8477, 8479, 8480, 8486
- Chương 85: 8504, 8511, 8512, 8515, 8518, 8529, 8531, 8535
- Chương 87: 8704, 8708
- Chương 89: 8901
- Chương 90: 9010
- Chương 91: 9108, 9109, 9110
- Chương 93: 9305
- Chương 94: 9404, 9405, 9406
- Chương 95: 9503
- Chương 96: 9613
- Chương 98: 9822, 9830, 9836, 9841, 9842, 9844, 9845, 9847

## Cụm N. Dạng tồn tại và kích thước: 81 nhóm

Từ bị dính nằm trong tên hàng ("dây", "bộ", "ống", "quả", "phần phân đoạn"), không phải tiêu chí chia mã theo hình dạng hay kích thước.

- Chương 07: 0711
- Chương 08: 0812
- Chương 11: 1108
- Chương 13: 1301
- Chương 15: 1501, 1506
- Chương 19: 1905
- Chương 20: 2003
- Chương 25: 2505, 2511, 2513, 2520
- Chương 26: 2620
- Chương 27: 2715, 2716
- Chương 28: 2803, 2842
- Chương 29: 2933, 2934, 2937, 2941
- Chương 32: 3211
- Chương 35: 3505
- Chương 36: 3602
- Chương 38: 3802, 3825, 3827
- Chương 41: 4114
- Chương 42: 4201, 4203, 4205, 4206
- Chương 44: 4402, 4419
- Chương 45: 4503
- Chương 49: 4906, 4910
- Chương 56: 5609
- Chương 60: 6005
- Chương 61: 6113
- Chương 63: 6304, 6306
- Chương 65: 6504
- Chương 69: 6904, 6905, 6911, 6912, 6913
- Chương 70: 7017, 7020
- Chương 71: 7116, 7118
- Chương 73: 7319, 7325
- Chương 74: 7402
- Chương 76: 7613
- Chương 83: 8304, 8306
- Chương 84: 8425, 8449, 8461, 8480
- Chương 85: 8501, 8502, 8526
- Chương 86: 8604, 8609
- Chương 87: 8713
- Chương 88: 8801
- Chương 92: 9208
- Chương 93: 9301, 9304
- Chương 95: 9507
- Chương 96: 9605, 9618
- Chương 97: 9703
- Chương 98: 9805, 9808, 9819, 9832, 9833

## Cụm P. Cách làm việc: 94 nhóm

Từ bị dính là phương pháp làm ra hàng ("in bằng phương pháp batik", 19 nhóm vải và quần áo), là nơi dùng ("dùng cho nồi hơi", "dùng cho đèn điện"), hoặc trùng chữ ("nhiệt độ", "điện ảnh").

- Chương 27: 2707
- Chương 29: 2936
- Chương 36: 3604
- Chương 37: 3704, 3705, 3706
- Chương 38: 3805, 3809, 3810, 3818
- Chương 39: 3907, 3920
- Chương 47: 4705
- Chương 48: 4802, 4810
- Chương 49: 4906
- Chương 50: 5007
- Chương 51: 5112
- Chương 52: 5208, 5209, 5210, 5212
- Chương 53: 5311
- Chương 59: 5907, 5911
- Chương 62: 6203, 6204, 6205, 6206, 6207, 6208, 6213, 6214, 6215
- Chương 63: 6302
- Chương 70: 7002, 7011, 7013, 7014, 7017, 7020
- Chương 73: 7309, 7310, 7311, 7315
- Chương 74: 7419
- Chương 75: 7508
- Chương 76: 7606, 7611, 7612, 7613, 7616
- Chương 82: 8208, 8213, 8214
- Chương 83: 8305, 8309
- Chương 84: 8404, 8466, 8473, 8475, 8487
- Chương 85: 8529, 8546, 8547
- Chương 87: 8714, 8715
- Chương 88: 8802, 8805, 8807
- Chương 89: 8905
- Chương 90: 9007, 9008, 9021, 9028
- Chương 91: 9104
- Chương 92: 9209
- Chương 93: 9305, 9306
- Chương 94: 9403, 9406
- Chương 95: 9505, 9508
- Chương 96: 9607, 9612
- Chương 98: 9804, 9810, 9811, 9819, 9839, 9840, 9845, 9848, 9852

## Cụm Q. Công dụng: 29 nhóm

Đã rút công dụng của `65.02` (thân mũ) ngày 26/12/2026: CEO chốt tên hàng nói luôn công dụng là nét công dụng (cuối [phiếu lượt 2](cum-khong-dung-2.md)), rồi trả lời "Đổi cả bốn" cho bốn ô đã ký có tên cùng kiểu.

Từ bị dính trùng chữ: "thuộc giống", "làm từ", "đã làm khô", "đã làm cứng".

- Chương 16: 1605
- Chương 24: 2401
- Chương 26: 2618, 2619
- Chương 35: 3502
- Chương 38: 3823
- Chương 39: 3912, 3913, 3915, 3916, 3919, 3921
- Chương 41: 4101
- Chương 44: 4413
- Chương 48: 4808
- Chương 56: 5609
- Chương 58: 5804
- Chương 63: 6310
- Chương 68: 6803, 6814
- Chương 69: 6914
- Chương 70: 7008
- Chương 71: 7104
- Chương 74: 7413
- Chương 97: 9701, 9702, 9703, 9705, 9706

## Cụm R. Chất liệu: 52 nhóm

Từ bị dính là vật liệu mà máy gia công, là thứ hàng chuyên chở hay chứa, hoặc trùng chữ ("hoạt động bằng điện", "của", "làm").

- Chương 32: 3211, 3213
- Chương 33: 3303, 3304
- Chương 36: 3601, 3602, 3604
- Chương 37: 3706
- Chương 38: 3820, 3821
- Chương 42: 4201
- Chương 49: 4905, 4908, 4911
- Chương 65: 6502
- Chương 84: 8415, 8439, 8442, 8455, 8457, 8458, 8460, 8462, 8468, 8474, 8479, 8485, 8486
- Chương 85: 8504, 8515, 8528, 8531
- Chương 87: 8704
- Chương 90: 9024
- Chương 93: 9301, 9303, 9304, 9306, 9307
- Chương 96: 9611, 9616
- Chương 97: 9701, 9703
- Chương 98: 9816, 9817, 9819, 9821, 9832, 9833, 9836, 9844, 9846

## Cụm S. Dạng, khi chữ luật chỉ nói cách xử lý: 71 nhóm

Chữ luật ở đây có thật: "tươi, đông lạnh", "phế liệu và mảnh vụn", "chưa gia công", "tinh quặng", "thô". Bảng trục xếp các chữ này ở nét quy trình, và thẻ của các nhóm này đã có nét quy trình. Ký cụm S nghĩa là: **chữ chỉ cách xử lý thì tính một lần ở nét quy trình, không tính lại ở nét dạng.**

- Chương 02: 0205, 0206, 0208
- Chương 05: 0502
- Chương 07: 0701, 0702, 0703, 0706, 0707, 0708, 0709, 0710
- Chương 08: 0802, 0807, 0808, 0809, 0810
- Chương 12: 1202, 1207, 1212
- Chương 15: 1507, 1508, 1510, 1512, 1514
- Chương 18: 1802
- Chương 25: 2528
- Chương 26: 2601, 2602, 2603, 2604, 2605, 2606, 2607, 2608, 2609, 2611, 2612, 2613, 2614, 2615, 2616, 2617, 2621
- Chương 38: 3805
- Chương 50: 5002, 5007
- Chương 51: 5101, 5102, 5104, 5113
- Chương 52: 5201, 5202, 5203
- Chương 53: 5301, 5302, 5303, 5305
- Chương 55: 5507
- Chương 62: 6215
- Chương 63: 6310
- Chương 71: 7107, 7109
- Chương 74: 7404
- Chương 75: 7502, 7503
- Chương 76: 7601
- Chương 78: 7801
- Chương 79: 7901, 7902
- Chương 80: 8001
