# Thông báo nửa đúc làm ca thử cho cổng 10 DÒ

Hai phiếu độc lập trả lời câu hỏi của bảng anh em theo chữ thông báo: `gemma4:31b` và `qwen4:35b-a3b` (mô hình chạy tại chỗ, không tốn phí). Câu trả lời chỉ được nhận khi hai phiếu cùng nhãn và cùng có câu trích nguyên văn; câu chưa được nhận để trống, bảng sẽ dừng lại hỏi. Phần so và phần dò bảng tất định, 0 LLM.

Đầu vào: thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực, thuộc nửa dùng để đúc, còn hiệu lực. Thông báo nửa thử và thông báo đã bị thay thế không vào đây.

Nhóm chưa có bảng anh em nên CHƯA làm được, không có nghĩa là không lệch: 2106, 3824.

| Nhóm | Thông báo | `DUNG_DICH` | `THIEU_DU_KIEN` | `LECH_DICH` | `CHONG_LAP` | `NGOAI_PHAM_VI` | `KHAC` | `THIEU_PHIEU` |
|---|---|---|---|---|---|---|---|---|
| 3004 | 19 | 0 | 19 | 0 | 0 | 0 | 0 | 0 |
| 3926 | 17 | 8 | 9 | 0 | 0 | 0 | 0 | 0 |
| 8517 | 14 | 0 | 11 | 0 | 0 | 3 | 0 | 0 |
| **Cộng** | 50 | 8 | 39 | 0 | 0 | 3 | 0 | 0 |

- `DUNG_DICH`: Đi qua bảng tới đúng mã thông báo kết luận (ca thử đạt).
- `THIEU_DU_KIEN`: Bảng dừng lại hỏi thêm: hai phiếu chưa thống nhất hoặc thông báo không nêu dữ kiện đó.
- `LECH_DICH`: Bảng đi tới mã khác mã thông báo kết luận (việc cho người soát bảng).
- `CHONG_LAP`: Hai dòng anh em cùng nhận hàng.
- `NGOAI_PHAM_VI`: Bảng đẩy hàng ra ngoài nhóm mà thông báo đã xếp vào (việc cho người soát bảng).
- `KHAC`: Kết quả khác.
- `THIEU_PHIEU`: Thiếu một trong hai phiếu.

Câu hỏi đã hỏi: 1512. Được nhận: 724. Hai phiếu lệch: 503, trong đó 405 chỗ là một phiếu trả lời KHÔNG còn phiếu kia nói thông báo không nêu. Cả hai phiếu cùng nói thông báo không nêu: 285.

## Ca bảng không dẫn tới mã thông báo kết luận (việc cho người soát bảng)

Theo ADR-0007 mục 4: lệch là điểm lõi phải sửa ở bảng (sửa điều kiện hoặc gắn cờ), không sửa ca thử. Máy không tự sửa bảng.

- **4475/TB-TCHQ** (2024-09-19), thông báo kết luận 85177921: `NGOAI_PHAM_VI`. Đã gán 12 trên 21 câu hỏi.
  - `hs:bieu:8517:8103` hai phiếu cùng trả lời KHÔNG: Hàng có phải bộ điện thoại — thiết bị viễn thông chuyển đổi giọng nói thành tín hiệu để truyền sang thiết bị khác và chuyển tín hiệu nhận được trở lại thành giọng nói (nhom:8517:ct:5#1, ct:5#2), kể cả điện thoại thông minh và điện thoại cho mạng di động tế bào
  - `hs:bieu:8517:8104` hai phiếu cùng trả lời KHÔNG: Hàng có phải thiết bị để truyền hoặc nhận tiếng, hình ảnh hoặc dữ liệu khác giữa hai điểm bằng sự biến đổi của dòng điện hoặc sóng quang trong mạng hữu tuyến, hoặc sóng điện từ trong mạng không dây (nhom:8517:ct:1#1) không?
  - `hs:bieu:8517:8105` hai phiếu cùng trả lời KHÔNG: Hàng có phải thiết bị viễn thông nối mạng hữu tuyến hoặc không dây — thiết bị cho phép kết nối tới mạng có dây hoặc không dây, hoặc phát/thu tiếng, hình ảnh, dữ liệu trong mạng đó (nhom:8517:ct:54#1), ví dụ mạng nội bộ, mạng diện rộng — không?
- **4707/TB-TCHQ** (2024-10-01), thông báo kết luận 85177921: `NGOAI_PHAM_VI`. Đã gán 14 trên 21 câu hỏi.
  - `hs:bieu:8517:8103` hai phiếu cùng trả lời KHÔNG: Hàng có phải bộ điện thoại — thiết bị viễn thông chuyển đổi giọng nói thành tín hiệu để truyền sang thiết bị khác và chuyển tín hiệu nhận được trở lại thành giọng nói (nhom:8517:ct:5#1, ct:5#2), kể cả điện thoại thông minh và điện thoại cho mạng di động tế bào
  - `hs:bieu:8517:8104` hai phiếu cùng trả lời KHÔNG: Hàng có phải thiết bị để truyền hoặc nhận tiếng, hình ảnh hoặc dữ liệu khác giữa hai điểm bằng sự biến đổi của dòng điện hoặc sóng quang trong mạng hữu tuyến, hoặc sóng điện từ trong mạng không dây (nhom:8517:ct:1#1) không?
  - `hs:bieu:8517:8105` hai phiếu cùng trả lời KHÔNG: Hàng có phải thiết bị viễn thông nối mạng hữu tuyến hoặc không dây — thiết bị cho phép kết nối tới mạng có dây hoặc không dây, hoặc phát/thu tiếng, hình ảnh, dữ liệu trong mạng đó (nhom:8517:ct:54#1), ví dụ mạng nội bộ, mạng diện rộng — không?
- **5876/TB-TCHQ** (2024-11-26), thông báo kết luận 85177921: `NGOAI_PHAM_VI`. Đã gán 11 trên 21 câu hỏi.
  - `hs:bieu:8517:8103` hai phiếu cùng trả lời KHÔNG: Hàng có phải bộ điện thoại — thiết bị viễn thông chuyển đổi giọng nói thành tín hiệu để truyền sang thiết bị khác và chuyển tín hiệu nhận được trở lại thành giọng nói (nhom:8517:ct:5#1, ct:5#2), kể cả điện thoại thông minh và điện thoại cho mạng di động tế bào
  - `hs:bieu:8517:8104` hai phiếu cùng trả lời KHÔNG: Hàng có phải thiết bị để truyền hoặc nhận tiếng, hình ảnh hoặc dữ liệu khác giữa hai điểm bằng sự biến đổi của dòng điện hoặc sóng quang trong mạng hữu tuyến, hoặc sóng điện từ trong mạng không dây (nhom:8517:ct:1#1) không?
  - `hs:bieu:8517:8105` hai phiếu cùng trả lời KHÔNG: Hàng có phải thiết bị viễn thông nối mạng hữu tuyến hoặc không dây — thiết bị cho phép kết nối tới mạng có dây hoặc không dây, hoặc phát/thu tiếng, hình ảnh, dữ liệu trong mạng đó (nhom:8517:ct:54#1), ví dụ mạng nội bộ, mạng diện rộng — không?

## Ca thử đạt (đã ghi vào thư mục vi-du, dùng được với --vi-du của cổng 10)

- Nhóm 3004 (0): chưa có
- Nhóm 3926 (8): 280/TB-TCHQ → 39263000; 282/TB-TCHQ → 39263000; 283/TB-TCHQ → 39263000; 284/TB-TCHQ → 39263000; 285/TB-TCHQ → 39263000; 287/TB-TCHQ → 39263000; 301/TB-TCHQ → 39263000; 302/TB-TCHQ → 39263000
- Nhóm 8517 (0): chưa có

## Câu hỏi làm bảng dừng lại nhiều nhất

Số ca mà bảng dừng lại vì câu này chưa có câu trả lời được nhận. Phần lớn là câu hỏi phủ định (hàng có chứa chất nào đó không) mà thông báo không nói thẳng là không: một phiếu suy từ bảng thành phần ra câu trả lời KHÔNG, phiếu kia nói thông báo không nêu, nên máy không nhận.

| Số ca | Điều kiện | Câu hỏi của bảng |
|---|---|---|
| 19 | `hs:bieu:300410:8101` | Hàng có chứa penicillin hoặc dẫn xuất của chúng có cấu trúc axit penicillanic không? |
| 19 | `hs:bieu:300410:8102` | Hàng có chứa streptomycin hoặc dẫn xuất của chúng không? |
| 19 | `hs:bieu:300420:8101` | Hàng có chứa penicillin hoặc dẫn xuất của chúng có cấu trúc axit penicillanic không? |
| 19 | `hs:bieu:300420:8102` | Hàng có chứa streptomycin hoặc dẫn xuất của chúng không? |
| 19 | `hs:bieu:30044:8103` | Hàng có chứa alkaloit (sản phẩm thuộc nhóm 29.39) hoặc dẫn xuất của chúng không? |
| 19 | `hs:bieu:3004:8102` | Hàng có thuộc nhóm 30.02, 30.05 hoặc 30.06 không (sản phẩm miễn dịch, vắc xin; bông băng gạc tẩm thuốc; hoặc một mặt hàng kể ở Chú giải 4 Chương 30 như thuốc tránh thai hóa học dựa trên hormon, giả dược, chế phẩm cản qua |
| 18 | `hs:bieu:300420:8103` | Hàng có chứa kháng sinh (chất do vi sinh vật sống tiết ra, hoặc kháng sinh biến đổi hóa học, tái tổng hợp, có tác dụng giết hoặc ức chế vi sinh vật khác) không? |
| 18 | `hs:bieu:30043:8101` | Hàng có chứa kháng sinh (chất do vi sinh vật sống tiết ra, hoặc kháng sinh biến đổi hóa học, tái tổng hợp, có tác dụng giết hoặc ức chế vi sinh vật khác) không? |
| 18 | `hs:bieu:30044:8101` | Hàng có chứa kháng sinh (chất do vi sinh vật sống tiết ra, hoặc kháng sinh biến đổi hóa học, tái tổng hợp, có tác dụng giết hoặc ức chế vi sinh vật khác) không? |
| 18 | `hs:bieu:30044:8102` | Hàng có chứa hormon hoặc sản phẩm khác thuộc nhóm 29.37 (prostaglandin, thromboxane, leukotriene, dẫn xuất và chất có cấu trúc tương tự của chúng) không? |
| 17 | `hs:bieu:30043:8102` | Hàng có chứa hormon hoặc sản phẩm khác thuộc nhóm 29.37 (prostaglandin, thromboxane, leukotriene, dẫn xuất và chất có cấu trúc tương tự của chúng) không? |
| 16 | `hs:bieu:300450:8101` | Hàng có chứa kháng sinh (chất do vi sinh vật sống tiết ra, hoặc kháng sinh biến đổi hóa học, tái tổng hợp, có tác dụng giết hoặc ức chế vi sinh vật khác) không? |
| 16 | `hs:bieu:300450:8103` | Hàng có chứa alkaloit (sản phẩm thuộc nhóm 29.39) hoặc dẫn xuất của chúng không? |
| 16 | `hs:bieu:300450:8104` | Hàng có chứa vitamin, tiền vitamin hoặc sản phẩm khác thuộc nhóm 29.36 không? |
| 16 | `hs:bieu:300460:8101` | Hàng có chứa kháng sinh (chất do vi sinh vật sống tiết ra, hoặc kháng sinh biến đổi hóa học, tái tổng hợp, có tác dụng giết hoặc ức chế vi sinh vật khác) không? |
| 16 | `hs:bieu:300460:8103` | Hàng có chứa alkaloit (sản phẩm thuộc nhóm 29.39) hoặc dẫn xuất của chúng không? |
| 16 | `hs:bieu:300460:8104` | Hàng có chứa vitamin, tiền vitamin hoặc sản phẩm khác thuộc nhóm 29.36 không? |
| 15 | `hs:bieu:300450:8102` | Hàng có chứa hormon hoặc sản phẩm khác thuộc nhóm 29.37 (prostaglandin, thromboxane, leukotriene, dẫn xuất và chất có cấu trúc tương tự của chúng) không? |
| 15 | `hs:bieu:300460:8102` | Hàng có chứa hormon hoặc sản phẩm khác thuộc nhóm 29.37 (prostaglandin, thromboxane, leukotriene, dẫn xuất và chất có cấu trúc tương tự của chúng) không? |
| 15 | `hs:bieu:300460:8106` | Hàng có chứa (làm hoạt chất chính) một trong các chất: amodiaquine, artelinic axit hoặc muối của nó, artenimol, artemotil, artemether, artesunate, chloroquine, dihydroartemisinin, lumefantrine, mefloquine, piperaquine, p |
