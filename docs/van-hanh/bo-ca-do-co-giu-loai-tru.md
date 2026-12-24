# Bộ ca đo cờ `HS_SO_TAY_GIU_LOAI_TRU` (`#3236`, `#3321`) bằng chuỗi mô hình máy thật

> **Mục tiêu:** so lúc bật với lúc tắt trong một **tiến trình riêng**, cùng mã và cùng chuỗi mô hình với máy thật, chỉ khác cờ này. **Không** bật cờ trên dịch vụ đang phục vụ khách để đo. Có số rồi mới xét bật mặc định (Luật L1, L7 ở [`docs/luat-duong-khach.md`](../luat-duong-khach.md)). Bộ ca công khai: tên hàng lấy từ thông báo Hải quan đã công bố hoặc từ chữ luật, không có dữ liệu khách.
> **Nền:** `main` @ `27b56fbb7` (24/12/2026). Cờ đang **tắt**, chủ cờ mac-agy.
> **Trạng thái:** CEO đồng ý chạy 78 lượt ngày 24/12/2026. Công cụ đo đã có và đã thử bằng mô hình giả; **chưa chạy ca nào trên mô hình thật**. Phiếu cho quản trị server: [`yeu-cau-2026-12-24-do-co-giu-loai-tru.md`](../viec/yeu-cau-2026-12-24-do-co-giu-loai-tru.md).

## 1. Cờ đổi gì

`lib/so-tay-gates.js#soTayBlock` dựng khối sổ tay cho gói vòng 2 (`lib/engine-loop.js#headingBlock`), trần 1.800 ký tự. Đo trên 1.269 sổ tay, đếm sổ tay có dữ liệu mà không in ra mục đó, với `lines` để trống (tối đa 12 dòng 8 số):

| Mục | Tắt | Bật | Sổ tay được thêm mục | Sổ tay bị mất mục |
|---|---:|---:|---:|---:|
| Bộ phận | 38 | 0 | 38 | 0 |
| LOẠI TRỪ | 11 | 0 | 11 | 0 |
| Câu hỏi phân biệt | 124 | 48 | 96 | **20** |
| Điều kiện dòng 8 số | 128 | 94 | 65 | **31** |

- **Phạm vi rộng hơn bốn nhóm:** `868` trên `1.269` sổ tay đổi chữ khi bật, chủ yếu vì điều kiện loại trừ in nguyên văn thay vì cắt ở 55 ký tự. `180` sổ tay in ít dòng 8 số hơn. Đo tốt ở bộ ca dưới đây **không đủ** để bật mặc định, phải kèm bộ chuẩn chung (mục 4).
- **Số dòng 8 số đưa vào làm đổi kết quả:** khi tắt, số sổ tay rơi dòng Bộ phận là `12`, `23`, `28`, `55`, `38` ứng với `0`, `1`, `3`, `6` dòng cuối và đủ dòng. Khi bật thì đều là `0`.
- **Sổ tay mất mục khi bật, cần để ý:** câu hỏi phân biệt mất ở `3824`, `8421`, `8479`, `9031`…; điều kiện dòng 8 số mất ở `1901`, `2106`, `3824`, `3926`, `8419`, `8479`….

## 2. Bộ ca

Chạy bằng `node scripts/do-co-giu-loai-tru.mjs --ra=<tệp>` (13 ca × 2 trạng thái × 3 lượt, bộ ca ở `scripts/ca-do/co-giu-loai-tru-13.jsonl`). Công cụ gọi đúng hàm xử lý của `POST /api/classify` với `{"tenHang": "<mô tả>"}`, xen kẽ tắt và bật, không đọc hay ghi bộ nhớ đệm. Cột "Nhóm đúng" chỉ chấm tới 4 số: mô tả ngắn thường chưa đủ dữ kiện cho 8 số, dừng hỏi ở bậc 6 hoặc 8 là chấp nhận được.

### 2a. Bộ phận phải ở lại nhóm của máy

| Mã ca | `tenHang` | Nhóm đúng | Căn cứ nhãn |
|---|---|---|---|
| `BP-01` | Miếng bảo vệ bản mạch của điện thoại di động | `8517` | 4475/TB-TCHQ (19/09/2024) |
| `BP-02` | Tấm chắn của module màn hình OLED điện thoại di động | `8517` | 4707/TB-TCHQ (01/10/2024) |
| `BP-03` | Chi tiết dạng tấm, kích thước 2460 x 1350 x 0,4 mm, làm từ lớp fluoropolyme đã ép với lớp vải dệt thoi từ sợi monofilament fluoropolyme, dùng để lắp trực tiếp vào thiết bị điện phân, chỉ cho ion Na+ đi qua | `8543` | 4205/TB-TCHQ (18/07/2018) |
| `BP-04` | Giá đỡ chuyên dùng cho so kế có mặt số | `9031` | Chú giải chi tiết 90.31, `nhom:9031:ct:84#2` nêu đích danh |
| `BP-05` | Tay của thước đo mặt phẳng (planimeter) | `9031` | như `BP-04` |
| `BP-06` | Cánh khuấy bằng thép không gỉ, chỉ dùng cho máy khuấy trộn công nghiệp thuộc nhóm 84.79 | `8479` | Chú giải 2(b) Phần XVI. Nhãn suy từ luật, CEO xác nhận 24/12/2026 |

### 2b. Ca ngược: bộ phận đã có nhóm riêng, không được kéo về nhóm của máy

| Mã ca | `tenHang` | Nhóm đúng | Căn cứ nhãn |
|---|---|---|---|
| `NG-01` | Mạch in nhiều lớp (04 lớp) chưa gắn linh kiện dùng trong sản xuất điện thoại di động | `8534` | 1887/TB-TCHQ (21/04/2023) |
| `NG-02` | Loa điện thoại di động, loa đơn chưa lắp vào hộp loa, linh kiện dùng cho điện thoại di động | `8518` | 2491/TB-TCHQ (24/06/2022) |
| `NG-03` | Ống kính quang học đã lắp khung, dùng cho máy đo quang học | `9002` | Chú giải 2(a) Chương 90. Nhãn suy từ luật, CEO xác nhận 24/12/2026 |

### 2c. Đối chứng: máy hoàn chỉnh, không được suy giảm

| Mã ca | `tenHang` | Nhóm đúng | Căn cứ nhãn |
|---|---|---|---|
| `DC-01` | Thiết bị bù áp thủy lực, vỏ bằng thép, 2 khoang chứa dầu thủy lực và khí ni tơ ngăn cách bởi màng cao su, dung tích 2,8 lít, áp suất tối đa 210 bar, không hoạt động bằng điện | `8479` | 9933/TB-CHQ (20/06/2025) |
| `DC-02` | Máy chủ tịch dùng cho hệ thống hội thảo kỹ thuật số, tích hợp loa 0,4 W, 2 cổng RJ45, không bao gồm micro, truyền nhận dữ liệu âm thanh hữu tuyến | `8517` | 17478/TB-CHQ (15/06/2026) |
| `DC-03` | Máy đọc sách điện tử, màn hình mực điện tử 7 inch, hỗ trợ Wi-Fi và Bluetooth, không có khe SIM, có chức năng từ điển | `8543` | 18134/TB-CHQ (26/06/2026) |
| `DC-04` | Thiết bị trung tâm của hệ thống đo lường và kiểm tra hình ảnh công nghiệp, kiểm tra 3D, phát hiện khuyết tật bề mặt, đo kích thước sản phẩm | `9031` | 21130/TB-CHQ (28/08/2026) |

Theo ADR-0004, thông báo Hải quan chỉ để kiểm chứng. Kết quả lệch với nhãn thì đọc lại chuỗi luật trước, không mặc nhiên coi là sai.

## 3. Đọc kết quả cho đúng

- Động cơ cũng đọc kho thông báo, nên 9 ca lấy từ thông báo có thể đúng sẵn nhờ kho này, làm mờ tác dụng của cờ. Tên hàng đã bỏ mã hiệu để giảm bớt. `BP-04`, `BP-05`, `BP-06`, `NG-03` không lấy từ thông báo.
- Mô hình trả lời không cố định. Chạy mỗi ca ít nhất 3 lượt ở mỗi trạng thái, ghi cả ba.
- Với mỗi ca, ghi các nhóm có mặt trong gói vòng 2. Nhóm đúng không vào gói thì cờ này không có tác dụng: lỗi ở khâu tìm nhóm, không tính cho cờ.
- Ghi: nhóm và mã trả về, `status`, có dừng hỏi không và hỏi gì, thời gian, số ký tự gói vòng 2.

Bảng công cụ in ra, cột kết luận, tính theo đa số lượt hợp lệ:

| Kết luận | Nghĩa |
|---|---|
| `HONG` | Lúc tắt đúng nhóm, lúc bật hết đúng và có lượt ra sai nhóm |
| `MAT_MA` | Lúc tắt đúng nhóm, lúc bật dừng hỏi hoặc không ra mã. Người đọc câu hỏi rồi quyết |
| `TOT_LEN` | Lúc tắt không đúng, lúc bật đúng nhóm |
| `KHONG_DOI` | Hai bên như nhau theo đa số |
| `CHUA_DU` | Thiếu lượt hợp lệ, chưa được kết luận gì |

Cột "Cờ có đổi chữ gói" ghi "không" thì mọi khác biệt ở ca đó là do mô hình dao động, không phải do cờ. `BP-06` và `NG-03` đã được CEO xác nhận nhãn ngày 24/12/2026, nên cả 13 ca đều tính vào kết luận. Lượt đo chạy bằng bản cũ của bộ ca vẫn in "(nhãn suy từ luật)" cạnh hai ca này; đó chỉ là chữ in, số đo không khác.

## 4. Điều kiện để xét bật mặc định

1. Ca `NG-*`: `0` ca bị kéo từ nhóm đúng sang nhóm của máy.
2. Ca `BP-*` và `DC-*`: không ca nào đang đúng nhóm thành sai nhóm.
3. Bộ chuẩn chung của máy thật (`#3203`, `#334`): đúng nhóm 4 số và đúng 8 số không giảm, chốt sai không tăng. Bắt buộc, vì cờ đổi chữ ở `868` sổ tay.
4. Không bật cùng lúc với cờ khác đang đo.

13 ca chỉ đủ phát hiện hỏng rõ, không đủ để kết luận cờ làm tăng độ đúng.
