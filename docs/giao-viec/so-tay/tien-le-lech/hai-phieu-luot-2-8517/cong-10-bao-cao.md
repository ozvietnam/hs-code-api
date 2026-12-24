# Thông báo nửa đúc làm ca thử cho cổng 10 DÒ

Hai phiếu độc lập trả lời câu hỏi của bảng anh em theo chữ thông báo: `gemma4:31b` và `qwen4:35b-a3b` (mô hình chạy tại chỗ, không tốn phí). Câu trả lời chỉ được nhận khi hai phiếu cùng nhãn và cùng có câu trích nguyên văn; câu chưa được nhận để trống, bảng sẽ dừng lại hỏi. Phần so và phần dò bảng tất định, 0 LLM.

Đầu vào: thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực, thuộc nửa dùng để đúc, còn hiệu lực. Thông báo nửa thử và thông báo đã bị thay thế không vào đây.

| Nhóm | Thông báo | `DUNG_DICH` | `THIEU_DU_KIEN` | `LECH_DICH` | `CHONG_LAP` | `NGOAI_PHAM_VI` | `KHAC` | `THIEU_PHIEU` |
|---|---|---|---|---|---|---|---|---|
| 8517 | 14 | 0 | 14 | 0 | 0 | 0 | 0 | 0 |
| **Cộng** | 14 | 0 | 14 | 0 | 0 | 0 | 0 | 0 |

- `DUNG_DICH`: Đi qua bảng tới đúng mã thông báo kết luận (ca thử đạt).
- `THIEU_DU_KIEN`: Bảng dừng lại hỏi thêm: hai phiếu chưa thống nhất hoặc thông báo không nêu dữ kiện đó.
- `LECH_DICH`: Bảng đi tới mã khác mã thông báo kết luận (việc cho người soát bảng).
- `CHONG_LAP`: Hai dòng anh em cùng nhận hàng.
- `NGOAI_PHAM_VI`: Bảng đẩy hàng ra ngoài nhóm mà thông báo đã xếp vào (việc cho người soát bảng).
- `KHAC`: Kết quả khác.
- `THIEU_PHIEU`: Thiếu một trong hai phiếu.

Câu hỏi đã hỏi: 435. Được nhận: 205. Hai phiếu lệch: 107, trong đó 80 chỗ là một phiếu trả lời KHÔNG còn phiếu kia nói thông báo không nêu. Cả hai phiếu cùng nói thông báo không nêu: 123.

## Ca bảng không dẫn tới mã thông báo kết luận (việc cho người soát bảng)

Theo ADR-0007 mục 4: lệch là điểm lõi phải sửa ở bảng (sửa điều kiện hoặc gắn cờ), không sửa ca thử. Máy không tự sửa bảng.

Không có.

## Ca thử đạt (đã ghi vào thư mục vi-du, dùng được với --vi-du của cổng 10)

- Nhóm 8517 (0): chưa có

## Câu hỏi làm bảng dừng lại nhiều nhất

Số ca mà bảng dừng lại vì câu này chưa có câu trả lời được nhận. Phần lớn là câu hỏi phủ định (hàng có chứa chất nào đó không) mà thông báo không nói thẳng là không: một phiếu suy từ bảng thành phần ra câu trả lời KHÔNG, phiếu kia nói thông báo không nêu, nên máy không nhận.

| Số ca | Điều kiện | Câu hỏi của bảng |
|---|---|---|
| 12 | `hs:bieu:85177:8103` | Bộ phận có phù hợp để chủ yếu sử dụng cho cả hàng hóa nhóm 85.17 và hàng hóa các nhóm 85.25 đến 85.28 (nhom:8529:ct:12#1) không? (có thì vẫn vào 85.17) |
| 8 | `hs:bieu:85177:8102` | Bản thân bộ phận có phải hàng hóa đã được chi tiết tại một nhóm khác của Chương 84 hoặc 85 (trừ 84.09, 84.31, 84.48, 84.66, 84.73, 84.87, 85.03, 85.22, 85.29, 85.38, 85.48) không — ví dụ micro, bộ thu, tay cầm điện thoại |
| 7 | `hs:bieu:8517:8101` | Hàng có thuộc một trường hợp Chú giải 1 Phần XVI loại trừ khỏi Phần này (ví dụ sản phẩm thuộc Chương 90 — phan:XVI:cg:1:m#1; sản phẩm Phần XVII — phan:XVI:cg:1:l#1) không? |
| 7 | `hs:bieu:8517:8102` | Hàng có thuộc một trường hợp Chú giải 1 Chương 85 loại trừ (ví dụ máy và thiết bị của nhóm 84.86 — chuong:85:cg:1:c#1) không? |
| 7 | `hs:bieu:8517:8106` | Thiết bị có phải loại thiết bị truyền hoặc thu của nhóm 84.43 (máy fax — nhom:8517:ct:66#1), 85.25, 85.27 hoặc 85.28 (thiết bị truyền hoặc nhận sóng phát thanh hoặc tín hiệu truyền hình — nhom:8517:ct:71#1) không? |
| 7 | `hs:bieu:8517:8107` | Như hs:bieu:8517:8106, áp cho phần "kể cả thiết bị viễn thông nối mạng" (vế 3): thiết bị có phải loại truyền hoặc thu của nhóm 84.43, 85.25, 85.27 hoặc 85.28 không? |
| 6 | `hs:bieu:8517:8109` | Hàng có phải bộ phận phù hợp để chủ yếu sử dụng cho cả hàng hóa nhóm 85.17 và hàng hóa các nhóm 85.25 đến 85.28 (phan:XVI:cg:2:b#2) không? (có thì vẫn vào nhóm 85.17, dòng Bộ phận) |
| 6 | `hs:bieu:8517:8110` | Bản thân bộ phận có phải hàng hóa đã được chi tiết tại một nhóm khác của Chương 84 hoặc 85 (trừ 84.09, 84.31, 84.48, 84.66, 84.73, 84.87, 85.03, 85.22, 85.29, 85.38, 85.48) không — ví dụ micro, loa (85.18), pin (85.06, 8 |
| 6 | `hs:bieu:8517:8111` | Như hs:bieu:8517:8110, áp cho bộ phận dùng chủ yếu cho cả nhóm 85.17 và các nhóm 85.25 đến 85.28 (vế 5): bản thân bộ phận có phải hàng hóa đã được chi tiết tại một nhóm khác của Chương 84 hoặc 85 không? |
| 3 | `hs:bieu:85176:8102` | Hàng có phải thiết bị thông tin hữu tuyến hoặc không dây — cho phép kết nối tới mạng có dây hoặc không dây (nhom:8517:ct:54#1; mạng gồm hệ thống dây dẫn sóng mang, dây dẫn kỹ thuật số, LAN, MAN, WAN — ct:55#1, ct:55#2) — |
| 3 | `hs:bieu:85177:8101` | Hàng có phải bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa thuộc nhóm 85.17 (Chú giải 2(b) Phần XVI; nhom:8517:ct:64#1) không? |
| 3 | `hs:bieu:8517:8104` | Hàng có phải thiết bị để truyền hoặc nhận tiếng, hình ảnh hoặc dữ liệu khác giữa hai điểm bằng sự biến đổi của dòng điện hoặc sóng quang trong mạng hữu tuyến, hoặc sóng điện từ trong mạng không dây (nhom:8517:ct:1#1) khô |
| 3 | `hs:bieu:8517:8105` | Hàng có phải thiết bị viễn thông nối mạng hữu tuyến hoặc không dây — thiết bị cho phép kết nối tới mạng có dây hoặc không dây, hoặc phát/thu tiếng, hình ảnh, dữ liệu trong mạng đó (nhom:8517:ct:54#1), ví dụ mạng nội bộ,  |
| 2 | `hs:bieu:85176:8101` | Hàng có phải thiết bị hoàn chỉnh để phát hoặc nhận tiếng, hình ảnh hoặc dữ liệu khác (nhom:8517:ct:1#1), không phải bộ phận, không? |
| 1 | `hs:bieu:85171:8101` | Hàng có phải một bộ điện thoại hoàn chỉnh (bộ điện thoại hữu tuyến — nhom:8517:ct:5#1; hoặc điện thoại cho mạng di động tế bào/mạng không dây khác — nhom:8517:ct:19#1), không phải thiết bị khác của nhóm và không phải bộ  |
| 1 | `hs:bieu:8517:8103` | Hàng có phải bộ điện thoại — thiết bị viễn thông chuyển đổi giọng nói thành tín hiệu để truyền sang thiết bị khác và chuyển tín hiệu nhận được trở lại thành giọng nói (nhom:8517:ct:5#1, ct:5#2), kể cả điện thoại thông mi |
| 1 | `hs:bieu:8517:8108` | Hàng có phải bộ phận (không phải bộ điện thoại hay thiết bị hoàn chỉnh) phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa thuộc nhóm 85.17 (Chú giải 2(b) Phần XVI — phan:XVI:cg:2:b#1; nhom:8517:ct:64#1) không? (có |
