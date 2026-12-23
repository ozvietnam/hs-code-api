# Luật dừng theo độ mới của thông báo — lượt 1 (24/12/2026)

Phiếu này ghi kết quả chạy luật dừng của [ADR-0023](../../../decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md) mục 7 trên kho `data/precedents.json`, và những việc cần người quyết. Khế ước: [S11](../../../hop-dong/s11-thong-bao-theo-truc-va-luat-dung.md). Dựng lại: `node scripts/ban-chat/do-thong-bao.mjs` (0 LLM).

Máy không tự chọn bên nào đúng và không tự đổi mã (Luật `L3`). Số hiệu, ngày và mã dưới đây lấy từ kho; **chưa mở văn bản gốc để đối chiếu.**

## 1. Cặp thông báo mới, trùng mô tả, khác mã

| # | Hàng (theo chữ thông báo) | Thông báo thứ nhất | Mã | Thông báo thứ hai | Mã | Đã có trong 42 ca |
|---|---|---|---|---|---|---|
| 1 | Hạt nhựa PET tái sinh | 3347/TB-TCHQ ngày 10/07/2024 | 3907.61.00 | 3348/TB-TCHQ ngày 10/07/2024 | 3907.69.10 | **Chưa** |
| 2 | Khối thu phát RRU5502N | 6449/TB-TCHQ ngày 13/12/2023 | 8517.79.92 | 3246/TB-TCHQ ngày 05/07/2024 | 8517.79.99 | Có: `ca/851779-02.json` |
| 3 | Modem RU (Radio Unit) | 6448/TB-TCHQ ngày 13/12/2023 | 8517.79.92 | 3245/TB-TCHQ ngày 05/07/2024 | 8517.79.99 | Có: `ca/851779-03.json` |
| 4 | Khung điện thoại bằng nhôm hợp kim | 18172/TB-CHQ ngày 07/08/2025 | 8517.79.99 | 19758/TB-CHQ ngày 15/08/2025 | 8517.79.21 | Có: `ca/851779-01.json` |

Cặp 2, 3, 4 là bản gốc và bản sửa đổi, thay thế (nhóm A trong `nhom.json`); bảng `data/tien-le-thay-the.json` đã ghi quan hệ đó. Khi bật công tắc, luật dừng đọc bảng này: bản thay thế lệch mã thì xếp mức bắt soát và ghi rõ nó thay bản nào; bản đã bị thay thế chỉ ở mức cảnh báo.

**Cặp 1 cần người xem.** Hai thông báo cùng ngày, cùng tên hàng trong kho, hai mã khác nhau ở chỉ số độ nhớt (dòng 3907.61.00 là loại có chỉ số độ nhớt từ 78 ml/g trở lên). Phần mô tả trong kho không chép chỉ số độ nhớt của từng lô. Câu hỏi:

1. Hai thông báo có phải cho hai loại hạt khác chỉ số độ nhớt không? Nếu phải, đây không phải mâu thuẫn mà là kho thiếu một dữ kiện.
2. Nếu phải: bổ sung chỉ số độ nhớt vào mô tả của hai mục trong kho, và kiểm sổ tay nhóm 39.07 đã hỏi dữ kiện này ở bậc 6 số chưa.

## 2. Cặp có một bên là thông báo trước mốc (chỉ cảnh báo)

| Hàng | Thông báo mới | Mã | Thông báo trước mốc | Mã |
|---|---|---|---|---|
| Hương liệu tổng hợp | 1883/TB-TCHQ ngày 21/04/2023 | 3302.10.30 | 1752/TB-TCHQ ngày 17/05/2022 | 2208.70.10 |
| Đầu nối dây điện (terminal), dưới 1000 V, dưới 16 A | 6200/TB-TCHQ và 6201/TB-TCHQ ngày 01/12/2023 | 8536.90.12 | 3056/TB-TCHQ và 3057/TB-TCHQ ngày 31/05/2018 | 8536.90.19 |

## 3. Phát hiện kèm theo

Phép đối chiếu tiền lệ của bộ đi bậc (`lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js`) đọc thẳng `data/precedents.json`, chưa qua bộ lọc thông báo đã bị thay thế (`locHieuLuc` của `lib/tien-le-thay-the.js`) mà `lib/data.js` đang dùng. Vì vậy trên đường đi bậc, ba thông báo đã bị thay thế ở trên (6448, 6449, 18172) vẫn được tính như tiền lệ còn dùng. README của thư mục này đã ghi việc sửa kho đang chờ CEO chốt; việc cho bộ đi bậc dùng bộ lọc sẵn có là một thay đổi riêng, cần người duyệt độc lập.

## 4. Chưa làm

- Chưa gán điều kiện của sổ tay theo chữ từng thông báo (bước hai phiếu đọc của ADR-0007 mục 5), nên chưa biết thông báo nào khớp, thông báo nào lệch sổ tay.
- Chưa mở văn bản gốc của các thông báo trong phiếu.
