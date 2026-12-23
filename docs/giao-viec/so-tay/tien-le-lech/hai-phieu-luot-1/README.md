# Hai phiếu đọc thông báo, lượt 1 (24/12/2026)

Việc của [ADR-0023](../../../../decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md) mục 6: lấy thông báo kết quả phân loại làm ca mẫu để dò sổ tay và dò bảng anh em. Thông báo vẫn là văn bản cá biệt: ca mẫu chỉ để dò, không bao giờ là điều kiện đóng.

## Cách làm

1. **Đầu vào.** Thông báo ban hành từ `01/12/2022` (ngày Danh mục đang áp dụng có hiệu lực), thuộc nửa dùng để đúc, còn hiệu lực, của 5 nhóm thử `3004, 2106, 3926, 8517, 3824`: 90 thông báo. Đã loại 70 thông báo nửa thử (chỉ để đo) và 2 thông báo đã bị Hải quan thay thế (`6449/TB-TCHQ`, `18172/TB-CHQ`).
2. **Hai phiếu.** Hai mô hình khác hãng chạy tại máy chủ nhà (`gemma4:31b` và `qwen4:35b-a3b`), không tốn phí, không gọi Claude, chữ thông báo không rời máy chủ. Mỗi phiếu nhận chữ thông báo và danh sách mệnh đề, trả lời từng mệnh đề là đúng, sai hay thông báo không nêu, kèm một câu trích nguyên văn. Phiếu không được thấy sổ tay đòi mệnh đề đúng hay sai.
3. **Cổng tự chấm.** Mỗi lượt kèm 4 ca bẫy đã biết đáp án (6 mệnh đề, có ca phủ định). Sai một ca bẫy, thiếu quá một phần mười số dòng, hoặc dưới sáu phần mười câu trích nằm nguyên văn trong thông báo thì bỏ cả phiếu.
4. **So hai phiếu, tất định.** Một câu trả lời chỉ được nhận khi hai phiếu cùng nhãn và mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo. Còn lại là lệch phiếu: chưa kết luận, không phải "không có".

Hai phép đo dùng chung cách làm trên, khác nhau ở bộ mệnh đề:

| Phép đo | Mệnh đề lấy từ | Báo cáo | Hai phiếu |
|---|---|---|---|
| Dò sổ tay | điều kiện trên đường tới mã kết luận trong `data/so-tay/<nhóm>.json` (bậc 4, 6, 8 số) | [`so-tay-bao-cao.md`](so-tay-bao-cao.md) | `so-tay-phieu-1.jsonl`, `so-tay-phieu-2.jsonl` |
| Dò bảng anh em (cổng 10 DÒ) | câu hỏi của các bảng anh em trên đường tới mã kết luận trong `data/ho-so-ma/` | [`cong-10-bao-cao.md`](cong-10-bao-cao.md) | `cong-10-phieu-1.jsonl`, `cong-10-phieu-2.jsonl` |

## Kết quả

**Dò sổ tay: 90 thông báo, 396 điều kiện.** Theo điều kiện: 242 thoả, 1 trái, 55 thông báo không nêu, 98 hai phiếu lệch. Ở bậc 6 và 8 số không có điều kiện nào trái. Theo thông báo:

| Kết luận | Số thông báo |
|---|---|
| Chữ thông báo nói ngược một điều kiện sổ tay, cả hai phiếu cùng thấy | 1 |
| Một phiếu thấy ngược, phiếu kia không: chưa kết luận, người đọc trước | 21 |
| Khớp đủ mọi điều kiện | 37 |
| Khớp một phần, phần còn lại thông báo không nêu | 10 |
| Thông báo không nêu điều kiện nào | 1 |
| Hai phiếu lệch nhau, không phiếu nào thấy ngược | 20 |

**Dò bảng anh em: 50 thông báo của 3 nhóm đã có bảng (`3004, 3926, 8517`), 1.512 câu hỏi.** Hai nhóm `2106, 3824` chưa có bảng anh em nên chưa làm được.

| Kết quả đi qua bảng | Số thông báo |
|---|---|
| Tới đúng mã thông báo kết luận | 8 (đều là `39263000`) |
| Bảng dừng lại hỏi thêm | 39 |
| Bảng đẩy hàng ra ngoài nhóm mà thông báo đã xếp vào | 3 (đều là `85177921`) |
| Bảng đi tới mã khác | 0 |

8 ca tới đúng mã nằm ở [`vi-du/3926.jsonl`](vi-du/3926.jsonl), đúng khuôn tệp `--vi-du` của cổng 10 (`node scripts/ho-so-ma/cong.mjs --pham-vi 3926 --cong 10 --vi-du <tệp>` trả 8 mục kiểm, 0 lỗi). Kiểm thử chung cho 8 ca này chạy lại qua bảng mỗi lần, nên từ nay chúng là ca thử thật của bảng nhóm 3926.

## Việc cho người soát (máy không tự sửa sổ tay, không tự sửa bảng)

1. **Bảng anh em cấp nhóm `8517` không có vế nào cho bộ phận.** Ba thông báo kết luận `85177921` (`4475`, `4707`, `5876/TB-TCHQ`): hai phiếu cùng trả lời hàng không phải bộ điện thoại, không phải thiết bị truyền nhận, không phải thiết bị nối mạng, nên bảng đẩy hàng ra ngoài nhóm trước khi tới dòng bộ phận `bieu:85177`. Lượt đo đầu (trước khi loại thông báo đã bị thay thế) cũng thấy đúng chỗ này ở sổ tay nhóm 8517 với `18172/TB-CHQ`. Người soát đối chiếu Chú giải 2 Phần XVI (hồ sơ mã đã dẫn nguồn `phan:XVI:cg:2:a#1` ở bản ghi `hs:bieu:8517:8151`) rồi quyết định thêm vế cho bộ phận ở bảng và ở điều kiện vào nhóm của sổ tay.
2. **`20104/TB-CHQ` (19/08/2025) → `38249999`,** hợp chất ferit dùng sản xuất nam châm: sổ tay nhóm 3824 đòi hàng không phải hợp chất xác định về mặt hoá học riêng biệt; cả hai phiếu đọc chữ "hợp chất ferit" là hợp chất riêng biệt. Cần người có chuyên môn hoá chất đọc.
3. **21 thông báo có một phiếu thấy ngược sổ tay:** danh sách kèm câu trích của từng phiếu ở [`so-tay-bao-cao.md`](so-tay-bao-cao.md). Cả 30 chỗ một phiếu thấy ngược đều ở điều kiện bậc 4 số, 26 chỗ rơi vào hai điều kiện `2106#4.2` và `2106#4.3`, là điều kiện viết bằng tên dữ kiện không dấu. Việc đầu tiên là viết lại câu chữ các điều kiện đó cho người và máy cùng đọc được, rồi mới kết luận gì về thông báo.
4. **39 ca bảng dừng lại hỏi:** bảng cần câu trả lời cho các câu hỏi phủ định (hàng có chứa penicillin, kháng sinh, hormon... không) mà thông báo không nói thẳng. 405 trên 503 chỗ hai phiếu lệch là dạng một phiếu suy ra câu trả lời không, phiếu kia nói thông báo không nêu. Người soát quyết: với thuốc có bảng thành phần đầy đủ, có cho phép suy "không chứa" từ bảng thành phần hay không.

## Giới hạn

- 77 trên 242 điều kiện thoả ở phép dò sổ tay chỉ có chứng là câu kết luận của chính thông báo (có mã số hoặc tên phân nhóm). Chứng này yếu: nó lặp lại kết luận, không nói gì thêm về hàng. Báo cáo đếm riêng.
- "Khớp đủ" nghĩa là chữ thông báo xác nhận các điều kiện sổ tay đang có trên đường tới mã đó. Nó không chứng minh sổ tay đủ điều kiện để phân biệt mã đó với mã anh em.
- Mô hình nhỏ trên làn 16 GB (`qwen3.5:9b`) trượt cổng tự chấm (đúng 1 trên 4 ca bẫy), phiếu đó đã bỏ, không dùng.
- Lượt đầu tiên của công cụ gửi điều kiện phủ định không kèm câu chữ đọc được, sinh ra một ca lệch giả (`4977/TB-TCHQ`). Đã sửa cách hỏi thành mệnh đề, thêm ca bẫy phủ định, chạy lại cả hai phiếu; kết quả lượt đầu không dùng.
- Thông báo nửa thử (70 bản của 5 nhóm) chưa được đọc ở đây; chúng chỉ dành cho phép đo sau khi sổ tay và bảng được sửa.

## Làm lại

Thư mục này giữ đủ ba thứ của lượt đo: đầu vào (dạng nén, không kèm chữ thông báo; chữ lấy lại từ `data/luat-goc/thong-bao.jsonl` theo số hiệu), hai phiếu, và kết quả dò bảng. Nhờ đó hai báo cáo dựng lại được từng chữ dù sau này kho có thêm thông báo, sổ tay hay bảng anh em được sửa.

| Tệp | Là gì |
|---|---|
| `so-tay-vao.json`, `cong-10-vao.json` | đầu vào của lượt: danh sách thông báo và mệnh đề đã hỏi |
| `so-tay-phieu-*.jsonl`, `cong-10-phieu-*.jsonl` | câu trả lời của từng mô hình, kèm câu trích |
| `cong-10-ket-qua.json` | kết quả từng ca khi đi qua bảng anh em ngày 24/12/2026 |
| `vi-du/3926.jsonl` | ca thử đạt, đúng khuôn `--vi-du` của cổng 10 |

```bash
node scripts/ban-chat/so-hai-phieu-thong-bao.mjs --vao-nen=docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/so-tay-vao.json --phieu-1=docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/so-tay-phieu-1.jsonl --phieu-2=docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/so-tay-phieu-2.jsonl --bao-cao=/tmp/so-tay-bao-cao.md
```

```bash
node scripts/ban-chat/ca-thu-cong-10-tu-thong-bao.mjs --vao-nen=docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/cong-10-vao.json --phieu-1=docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/cong-10-phieu-1.jsonl --phieu-2=docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1/cong-10-phieu-2.jsonl --bao-cao=/tmp/cong-10-bao-cao.md
```

```bash
node scripts/test-ban-chat-hai-phieu-va-phieu-net.mjs
```

Lệnh thứ hai cho các ca đi qua bảng anh em **đang có** trong kho, nên sau khi bảng được sửa nó cho thấy ngay ca nào đổi kết quả (thêm `--ket-qua-da-luu=.../cong-10-ket-qua.json` để dựng lại đúng báo cáo của ngày đo). Kiểm thử ở lệnh thứ ba so hai báo cáo và thư mục `vi-du/` với bản dựng lại từ các tệp đã lưu, và cho 8 ca thử đạt chạy lại qua bảng hiện tại: ca nào thôi tới đúng mã thì kiểm thử đỏ. Khi đó sửa bảng; chỉ chạy lại lượt đo (và thay các tệp ở đây) khi bảng đổi mã điều kiện.

Muốn chạy lượt mới (nhóm khác, mô hình khác, hoặc sau khi sổ tay và bảng đã sửa): dựng đầu vào bằng `--tao-vao=` (của `scripts/ban-chat/doc-thong-bao-gpu.mjs` cho phép dò sổ tay, của `scripts/ban-chat/ca-thu-cong-10-tu-thong-bao.mjs` cho phép dò bảng) và lưu bản nén bằng `--ghi-vao-nen=` (của `scripts/ban-chat/so-hai-phieu-thong-bao.mjs` hoặc `scripts/ban-chat/ca-thu-cong-10-tu-thong-bao.mjs`); đăng ký việc qua hàng đợi máy chủ theo [`docs/van-hanh/chuan-mau-viec-gpu-131.md`](../../../../van-hanh/chuan-mau-viec-gpu-131.md); ghi kết quả vào một thư mục lượt mới, không ghi đè lượt này.
