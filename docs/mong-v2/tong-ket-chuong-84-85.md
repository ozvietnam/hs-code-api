# Tổng kết mũi khoan Chương 84 + 85 (Móng v2) và kế hoạch cả biểu, bản cập nhật

QT, 1/12/2026. Goal CEO: "Chốt goal 84 + 85". Làm đúng quy trình 7 bước và 4 cổng đã chốt ở Chương 39 (`tong-ket-chuong-39.md`).

## 1. Bốn cổng, đo bằng hàng thật

| Cổng | Đo bằng | Trước | Sau |
|---|---|---|---|
| 1. Luật đọc trọn | hồ sơ đọc một lần Ch.84/85 qua cổng `doc-mot-lan --kiem` | đạt | đạt |
| 2. Cửa vào thấy mọi dòng | dòng 8 số có thực thể nút (#2593) | 0 | **100%** |
| 3. Tên hàng thị trường có lời giải | 2.646 tên (tờ khai đã thông quan, câu khách, kho tên cũ) | 3 kết luận, **2 sai** | **1.165 kết luận, sai 0**; hỏi đúng 1.148/1.153 tên phải hỏi |
| 4. Câu khách thật Ch.84/85 | 201 câu (155 có đáp án hai bộ giải) | kết luận 0; đúng nhóm 4 số 63/155 | **kết luận đúng 42, sai 0; đúng nhóm 4 số 154/155** |

Ch.39 không tụt: 40 câu khách vẫn 39/39, kết luận sai 0. QT đo lại độc lập hai PR (#2595, #2596) bằng script riêng: mọi kết luận trùng mã từ điển, không kết luận trên tên phải hỏi hay tên chưa có lời giải.

**Giới hạn của số đo:** 200/201 câu khách cũng nằm trong danh sách tên dùng dựng từ điển, nên cổng 4 là đo TRONG MẪU. Cần bộ câu khách ngoài mẫu (xem mục 5).

## 2. Từ điển hai chương

| | Ch.84 | Ch.85 |
|---|---|---|
| Chốt: hai mô hình mạnh độc lập cùng mã 8 số | 666 | 334 |
| Chốt qua trọng tài (mô hình thứ ba, giấu nhãn X/Y, trùng một bên) | 151 | 145 |
| Phải hỏi khách (kèm câu hỏi, ứng viên, bậc phải hỏi) | 474 | 679 |

2.646 tên = đồng thuận 879 + đồng thuận được trọng tài xác nhận 121 + trọng tài chốt 296 + cùng hỏi 882 + trọng tài nói hỏi 271 + thuộc chương khác 46 + chưa giải 2 + tên tổng hợp bỏ 149.

Trọng tài: 575 cặp lệch (Argon đúng 228, Hydrogen 200, Neon 142; thiếu dữ kiện 5). 123 ca hai bên cùng chốt mà khác tờ khai ở 4 số: trọng tài giữ mã đồng thuận 121, đổi thành hỏi khách 2 (ví dụ "ổ cứng di động": HDD hay SSD quyết nhóm), chọn mã tờ khai 0. Ở các ca này, đối chiếu cho thấy lời giải theo luật đúng hơn tờ khai, ví dụ:
- IGBT → 8541.29;
- máy cán ren → 8463.20;
- máy ép lọc khung bản → 8421.29;
- bơm tuần hoàn → 8413.70;
- card mạng → 8517.62.

## 3. Chỗ sinh lỗi đã sửa (dùng cho mọi chương sau)

1. **Cùng một chữ, nhiều chương, khác kết quả.** Ví dụ "Quạt cầm tay": Ch.39 chốt quạt nhựa, Ch.84 phải hỏi có động cơ không; hay "Băng tải". Luật cửa vào mới: tên trùng hẳn câu khách mà các mục từ điển cho kết quả khác nhau thì không mục nào tự kết luận, và xét cả 20 thực thể. Tên chốt bị chặn và tên khác do một mô hình đề xuất không được che câu hỏi của hai mô hình mạnh. (#2595, `lib/tri-thuc/cua-vao-cong.js`)
2. **Bộ xuất từ điển bỏ sót đáp án "phải hỏi".** Khi trọng tài chọn bên *hỏi khách*, đáp án đúng là hỏi. 87 ca đã bị bỏ trước khi sửa. Nay vào tệp cần hỏi.
3. **Trọng tài không độc lập.** Có ca mô hình trọng tài trùng một bộ giải. Nay bị loại và phân xử lại bằng mô hình thứ ba thật sự.
4. **Tên tổng hợp lọt vào bước gom tên.** 149/2.646 tên (5,6%) là "Hàng hóa nhóm NNNN loại thông thường…" sinh từ nguồn mô tả mặc định. Đó không phải tên thị trường, lại lộ sẵn nhóm 4 số, và tốn công giải. Nay bỏ ngay ở bước 3.
5. **Hai bên cùng chốt chưa chắc đúng.** Nay thêm bước *soát lệch tờ khai*: ca đồng thuận mà khác tờ khai ở 4 số được đưa trọng tài tự đi bảng lại, hai mã giấu nhãn, không lộ mã nào của tờ khai. Kết quả: 2/123 ca bắt được phải hỏi.

## 4. Quy trình một chương, bản cập nhật

Giữ 7 bước của Ch.39, sửa bốn chỗ:
- **Bước 3 (gom tên):** bỏ tên tổng hợp và mô tả mặc định; khử trùng; không đưa mã gợi ý vào đề.
- **Bước 5 (đồng thuận + trọng tài):**
  - Ba loại ca phải phân xử: cặp lệch; cặp hai bên cùng hỏi nhưng khác bậc (giữ như cũ); và ca đồng thuận mà khác tờ khai 4 số (soát).
  - Trọng tài luôn khác cả hai bộ giải.
  - Kết quả "bên thắng là bên hỏi" thì vào tệp cần hỏi.
- **Phân việc theo tốc độ đã đo:** Neon ~1,5–3 phút/gói 10 ca; Hydrogen ~10 phút; Carbon 7–12 phút. Studio ngắt lượt ở ~60 phút; mỗi tài khoản có hạn mức riêng cho từng mô hình. Neon làm mọi gói nó được phép, mô hình chậm chỉ làm phần Neon bị cấm. Một repo chỉ một tab ghi; chia hàng bằng cách chép gói sang repo kia. Nhập kho có thể báo hết hạn mức ở một tài khoản, khi đó đổi tài khoản.
- **Công cụ dùng chung** (máy dev, ngoài repo công khai vì đọc dữ liệu khách):
  - `dong_thuan.py` đồng thuận;
  - `dung_trong_tai.py` / `dung_soat.py` / `dung_treo.py` gói trọng tài;
  - `xuat_tu_dien.py` xuất 3 tệp nguồn 6c theo chương;
  - `chay-lai.sh` dựng, test và đo.
  - Các công cụ này chạy được cho mọi chương: chỉ đổi danh sách tên và dải số gói.

Thời gian đo được: Ch.84/85 (2.646 tên) từ gói giải tới từ điển gộp vào main mất khoảng một ngày, trong đó trọng tài ~3 giờ khi chia hai tab, CI mỗi PR ~75 phút.

## 5. Kế hoạch cả biểu, bản cập nhật

- **Đợt 1 tiếp theo** (đã đọc một lần, xếp theo số câu khách hỏi): 73, 94, 90, 40, 96, 83, 87, 76, 71, 34, 56, 95, 48, 10, 12, 13, 14.
  - Chương nhỏ (< 600 tên) ghép 2–3 chương một lượt giải.
  - Mỗi lượt: hai bộ giải ở hai tài khoản, trọng tài ở tài khoản thứ ba.
  - Ước tính 2–3 chương/ngày khi đủ hạn mức Neon.
- **Đợt 2:** 77 chương chưa đọc một lần. Đọc một lần theo nhu cầu, rồi chạy ngay bước 2 → 7 như trên.
- **Việc làm trước khi bật cho khách** (cờ `TIM_MA_TRI_THUC` vẫn tắt / chạy bóng):
  1. Bộ câu khách ngoài mẫu cho 39/84/85: câu khách mới sau ngày dựng từ điển, chưa có trong danh sách tên. Đo cổng 4 trên bộ này.
  2. Đo `/tro-ly` bằng câu khách thật qua Cổng.
  3. Mở cờ theo danh sách nhóm đã đạt cổng; câu chữ với khách do CEO duyệt.

## 6. Nợ còn lại

- 130 tên đã chốt nhưng không tự kết luận, vì một tên dài/ngắn hơn có mã khác chặn (ví dụ "Vỏ đựng thẻ nhớ" bị "Thẻ nhớ" chặn). Thiếu, không sai; giữ luật chặt.
- 48 tên trọng tài không chốt (chọn khác cả hai bên, hoặc mã lệch bên thắng).
- Chưa dựng chỉ mục nghĩa e5 cho 84/85; cổng đạt khi không có e5.
- Câu hỏi khách của tên cần hỏi lấy từ hai mô hình. Một số tên có 2–4 câu hỏi trùng ý, nên gọn lại trước khi đưa khách.
- Bốn ca trọng tài chốt kèm giả định ở bậc 8 (mô-đun DTMF MT8870 ×3: 8543.70.90 "không thiết kế để đấu vào mạng điện thoại"; bo PLC 8537.10.99). QT đã soát theo luật, giữ.
