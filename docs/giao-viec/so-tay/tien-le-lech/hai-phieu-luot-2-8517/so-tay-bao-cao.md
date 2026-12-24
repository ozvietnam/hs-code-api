# Hai phiếu đọc thông báo nửa đúc theo điều kiện sổ tay

Hai phiếu độc lập: `gemma4:31b` và `qwen4:35b-a3b` (mô hình chạy tại chỗ, không tốn phí). Phép so tất định, 0 LLM.
Một điều kiện chỉ được nhận là thoả hoặc trái khi cả hai phiếu cùng nhãn và mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo.

Đầu vào của lượt: 14 thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực, thuộc nửa dùng để đúc, còn hiệu lực lúc chạy phiếu, của 1 nhóm 8517. Thông báo nửa thử và thông báo đã bị thay thế không vào đây.

Thông báo: 14. Điều kiện trên đường tới mã kết luận: 51.

| Kết luận theo thông báo | Số thông báo |
|---|---|
| Chữ thông báo nói ngược ít nhất một điều kiện sổ tay (`LECH_SO_TAY`) | 0 |
| Một trong hai phiếu đọc thấy điều ngược sổ tay, phiếu kia không; chưa kết luận, người đọc trước (`MOT_PHIEU_NOI_TRAI`) | 0 |
| Mọi điều kiện đều được chữ thông báo xác nhận (`KHOP_DU`) | 12 |
| Có điều kiện được xác nhận, phần còn lại thông báo không nêu (`KHOP_MOT_PHAN`) | 0 |
| Thông báo không nêu điều kiện nào (`KHONG_NEU`) | 1 |
| Hai phiếu còn lệch nhau, chưa kết luận (`CHUA_KET_LUAN`) | 1 |
| Thiếu một trong hai phiếu (`THIEU_PHIEU`) | 0 |

| Theo điều kiện | Thoả | Trái | Không nêu | Hai phiếu lệch |
|---|---|---|---|---|
| Cả 51 điều kiện | 45 | 0 | 5 | 1 |
| Bậc 4 số | 13 | 0 | 1 | 0 |
| Bậc 6 số | 20 | 0 | 2 | 1 |
| Bậc 8 số | 12 | 0 | 2 | 0 |

Trong 45 điều kiện thoả: 31 có chứng lấy từ phần mô tả hàng, 14 có chứng chỉ là câu kết luận của chính thông báo (chứng yếu, chỉ lặp lại kết luận).

Trong đó 5 điều kiện thoả nhờ ngoại lệ mà sổ tay ghi theo luật (hàng không đạt chính điều kiện, nhưng cả hai phiếu cùng trích chữ cho thấy hàng thuộc ngoại lệ):
- **4475/TB-TCHQ** → 85177921, điều kiện `8517#4.0` (trước khi xét ngoại lệ: LECH_PHIEU); Hàng thuộc một trong các ngoại lệ sau: bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa của nhóm 85.17 (Chú giải 2(b) Phần XVI: vẫn vào 85.17, dòng Bộ phận; căn cứ ở mục boPhan); trích: "chỉ sử dụng lắp đặt trên bản mạch của điện thoại Samsung Galaxy A54 (SM- A546)" / "chỉ sử dụng lắp đặt trên bản mạch của điện thoại Samsung Galaxy A54"
- **4707/TB-TCHQ** → 85177921, điều kiện `8517#4.0` (trước khi xét ngoại lệ: LECH_PHIEU); Hàng thuộc một trong các ngoại lệ sau: bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa của nhóm 85.17 (Chú giải 2(b) Phần XVI: vẫn vào 85.17, dòng Bộ phận; căn cứ ở mục boPhan); trích: "phân nhóm “- Bộ phận”" / "Tấm chắn của module màn hình OLED điện thoại di động"
- **5876/TB-TCHQ** → 85177921, điều kiện `8517#4.0` (trước khi xét ngoại lệ: LECH_PHIEU); Hàng thuộc một trong các ngoại lệ sau: bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa của nhóm 85.17 (Chú giải 2(b) Phần XVI: vẫn vào 85.17, dòng Bộ phận; căn cứ ở mục boPhan); trích: "là linh kiện bộ phận dùng trong sản xuất điện thoại di động" / "linh kiện bộ phận dùng trong sản xuất điện thoại di động"
- **3246/TB-TCHQ** → 85177999, điều kiện `8517#4.0` (trước khi xét ngoại lệ: LECH_PHIEU); Hàng thuộc một trong các ngoại lệ sau: bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa của nhóm 85.17 (Chú giải 2(b) Phần XVI: vẫn vào 85.17, dòng Bộ phận; căn cứ ở mục boPhan); trích: "phân nhóm “- Bộ phận”, phân nhóm 8517.79 “- - Loại khác”" / "Bộ phận thiết bị trạm gốc thông tin di động UMTS/LTE FDD"
- **5970/TB-TCHQ** → 85177999, điều kiện `8517#4.0` (trước khi xét ngoại lệ: LECH_PHIEU); Hàng thuộc một trong các ngoại lệ sau: bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho hàng hóa của nhóm 85.17 (Chú giải 2(b) Phần XVI: vẫn vào 85.17, dòng Bộ phận; căn cứ ở mục boPhan); trích: "Linh kiện điện tử tuần hoàn sóng, là bộ phận được được thiết kế để lắp trong bản mạch của thiết bị thu phát sóng vô tuyến" / "phân nhóm “- Bộ phận”, phân nhóm 8517.79 “- - Loại khác”"

Lý do hai phiếu lệch: `HAI_PHIEU_KHAC_NHAN` 1.

Trong các chỗ hai phiếu khác nhãn: 0 chỗ có một phiếu đọc thấy điều ngược sổ tay, 1 chỗ chỉ là một phiếu thấy thoả còn phiếu kia nói thông báo không nêu (không thể dẫn tới lệch sổ tay).

| Nhóm | Lệch sổ tay | Một phiếu nói trái | Khớp đủ | Khớp một phần | Không nêu | Chưa kết luận | Thiếu phiếu |
|---|---|---|---|---|---|---|---|
| 8517 | 0 | 0 | 12 | 0 | 1 | 1 | 0 |

## Thông báo có chữ nói ngược điều kiện sổ tay (việc cho người soát sổ tay)

Không có.
## Thông báo có một phiếu đọc thấy điều ngược sổ tay (người soát đọc trước)

Chưa phải kết luận lệch: hai phiếu không thống nhất nên máy không nhận. Mỗi dòng ghi nhãn và câu trích của từng phiếu để người soát đọc nhanh.

Không có.

## Thông báo khớp đủ mọi điều kiện (ứng viên ca mẫu của sổ tay)

Thông báo vẫn là văn bản cá biệt: ca mẫu chỉ để dò sổ tay, không bao giờ là điều kiện đóng.

- Nhóm 8517 (12): 3668/TB-TCHQ → 85176259; 4090/TB-TCHQ → 85176259; 6441/TB-TCHQ → 85176259; 6443/TB-TCHQ → 85176259; 4032/TB-TCHQ → 85176269; 49/TB-TCHQ → 85176299; 51/TB-TCHQ → 85176299; 4475/TB-TCHQ → 85177921; 4707/TB-TCHQ → 85177921; 5876/TB-TCHQ → 85177921; 3246/TB-TCHQ → 85177999; 5970/TB-TCHQ → 85177999

## Điều kiện hai phiếu hay lệch nhau hoặc bị thông báo nói ngược

Chỉ nêu điều kiện có ít nhất một lần trái hoặc ít nhất hai lần lệch phiếu. Điều kiện lệch phiếu nhiều lần thường là điều kiện viết khó đọc, nên xem lại câu chữ trong sổ tay trước khi kết luận gì về thông báo.

| Điều kiện | Nhóm | Bậc | Sổ tay đòi mệnh đề | Thoả | Trái | Không nêu | Lệch phiếu | Mệnh đề |
|---|---|---|---|---|---|---|---|---|
