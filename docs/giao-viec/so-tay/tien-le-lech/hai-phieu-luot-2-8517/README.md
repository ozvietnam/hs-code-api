# Hai phiếu đọc thông báo, lượt 2: riêng nhóm 85.17 sau khi bảng có vế cho bộ phận (24/12/2026)

Nối tiếp [`hai-phieu-luot-1/`](../hai-phieu-luot-1/README.md), việc cho người soát số 1: bảng anh em cấp nhóm `8517` không có vế nào cho bộ phận, nên ba thông báo kết luận `85177921` (`4475`, `4707`, `5876/TB-TCHQ`) bị đẩy ra ngoài nhóm.

## Nguyên nhân và cách sửa

Lời văn nhóm 85.17 chỉ kể thiết bị hoàn chỉnh. Bộ phận vào nhóm nhờ **Chú giải 2(b) Phần XVI**, trừ bộ phận tự nó đã là hàng của một nhóm khác thuộc Chương 84 hoặc 85 (**Chú giải 2(a) Phần XVI**). Bảng con `bieu:85177` đã có điều này, bảng cấp nhóm thì chưa.

| Chỗ sửa | Nội dung |
|---|---|
| `data/ho-so-ma/dieu-kien/85.jsonl` | 4 điều kiện mới `hs:bieu:8517:8108` đến `8111`: vế 4 (bộ phận chỉ dùng hoặc chủ yếu dùng cho hàng 85.17), vế 5 (bộ phận dùng cho cả 85.17 và 85.25 đến 85.28), mỗi vế kèm điều kiện loại trừ theo Chú giải 2(a). Câu trích nguyên văn, có vân tay câu luật |
| `data/ho-so-ma/bang-anh-em/85.jsonl` | máy sinh lại từ điều kiện; 13 bảng của nhóm 8517 đổi, 39 bảng còn lại của chương giữ nguyên |
| `data/so-tay/8517.json` | **không đổi**: mục `boPhan` đã nói đúng luật. Bản đầu của lượt này có ghi thêm vào ô `ngoaiTru`, QT bắt được là khối gửi mô hình in thành "(trừ: bộ phận…)", đọc ngược luật, nên đã bỏ (#3317) |
| `scripts/ban-chat/doc-thong-bao-gpu.mjs`, `so-hai-phieu-thong-bao.mjs` | hỏi riêng một mệnh đề cho ngoại lệ của điều kiện, ngoại lệ bộ phận đọc từ mục `boPhan`; hàng thuộc ngoại lệ (cả hai phiếu cùng trích được chữ) thì điều kiện được coi là thoả và báo cáo ghi rõ là nhờ ngoại lệ |

## Kết quả, 14 thông báo nửa đúc còn hiệu lực của nhóm

| Phép đo | Lượt 1 | Lượt 2 |
|---|---|---|
| Bảng đẩy hàng ra ngoài nhóm mà thông báo đã xếp vào | 3 | **0** |
| Bảng đi tới mã khác | 0 | 0 |
| Bảng dừng lại hỏi thêm | 11 | 14 |
| Chữ thông báo nói ngược sổ tay (cả hai phiếu, hoặc một phiếu) | xem báo cáo lượt 1 | 0 |

Ở phép dò sổ tay: 12 thông báo khớp đủ, 1 không nêu, 1 hai phiếu còn lệch. Năm thông báo bộ phận (`4475`, `4707`, `5876`, `3246`, `5970/TB-TCHQ`) thoả điều kiện vào nhóm nhờ ngoại lệ bộ phận. Ba trong số đó (`4707`, `3246`, `5970`) có một phiếu chỉ trích được câu kết luận "phân nhóm Bộ phận" của chính thông báo, là chứng yếu.

Cả 14 ca dừng lại hỏi vì thông báo không nói thẳng các điều kiện loại trừ, nhiều nhất là `hs:bieu:85177:8103` và `hs:bieu:85177:8102`. Bảng dừng để hỏi là đúng thiết kế; nó **không** có nghĩa là bảng đã dẫn tới đúng mã. Kiểm thử có thêm ca dựng tay: bộ phận điện thoại qua được cấp nhóm, loa điện thoại vẫn ra ngoài (đi 85.18), hàng không phải thiết bị cũng không phải bộ phận vẫn ra ngoài.

## Việc còn cho người soát

1. ~~Cùng khuôn lỗi ở `8479`, `8543`, `9031`~~ đã kiểm và đã sửa sau lượt này: cả ba bảng cấp nhóm đều thiếu vế cho bộ phận. `8479`, `8543` theo Chú giải 2 Phần XVI; `9031` theo Chú giải 2 Chương 90. Kiểm bằng ca dựng tay, chưa đo trên thông báo thật.
2. Hai nguồn trong kho chép Chú giải 2(b) Phần XVI khác nhau một cụm: `data/chu-giai-chuong.json` ghi "chỉ sử dụng", `data/luat-goc/phan.jsonl` ghi "chủ yếu sử dụng". Bốn điều kiện mới trích theo `luat-goc`. Chưa đối chiếu bản gốc Thông tư 31/2022/TT-BTC để biết bản nào đúng chữ.

## Làm lại

```bash
node scripts/test-ban-chat-hai-phieu-va-phieu-net.mjs
```

Kiểm thử dựng lại hai báo cáo từ các tệp đã lưu ở thư mục này và cho ba thông báo bộ phận chạy qua bảng hiện tại.
