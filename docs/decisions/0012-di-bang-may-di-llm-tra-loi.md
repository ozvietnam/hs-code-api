# ADR-0012: Đi bảng — máy đi bảng, LLM đang nói chuyện với khách trả lời từng câu dữ kiện, Cổng phục vụ từng nút

- Ngày: 29/11/2026
- Người quyết: QT (CEO giao 28/11: "triển khai giai đoạn 2, đi bảng trên những chương làm chắc… mở mũi nhọn tiến công bước tiếp")
- Liên quan: ADR-0004 (quy trình 6 quy tắc), ADR-0005 (repo là bản đồ luật, LLM là người đọc), ADR-0011 (đọc một lần), `docs/ke-hoach-giai-doan-2-di-bang.md`, thẻ M-83 (#2506)

## Bối cảnh: QT chạy thử một lần, đóng đủ vai

Ngày 29/11 QT đóng vai LLM của khách, gửi 3 ca thật qua Cổng đang chạy (`phan_loai_hs`), rồi đi tay trên dữ liệu `data/ho-so-ma/doc-mot-lan/` của cùng ca.

| Ca (khách viết) | Hệ đang chạy trả | Đi bảng trên dữ liệu móng |
|---|---|---|
| Động cơ điện 3 pha không đồng bộ rotor lồng sóc, 15 kW, 380 V, 50 Hz | Dừng ở **8501.40** (động cơ xoay chiều **một pha**): sai ở bậc 6 số. Hỏi lại "công suất (kW)?" dù khách đã đưa 15 kW. | 8501 → 8501.5 (đa pha) → 8501.52 (trên 750 W đến 75 kW) → 8501.52.2 (trên 1 kW đến 37,5 kW). Còn đúng **1 câu**: động cơ lắp vào loại máy nào (8501.52.21 / .22 / .29). |
| Bóng đèn LED 9W | 8539.52, hỏi "đầu đèn ren xoáy không?" | Giống hệt: 8539.52, 1 câu (8539.52.10 hay 8539.52.90). |
| Giác hút chân không SMC ZP, lắp trên tay máy gắp phôi | 3926.90, hỏi 4 câu, 2 câu lạc đề (một câu trích dòng "tấm thẻ để trình bày đồ nữ trang"). Câu quyết định (chất liệu) bị đẩy xuống ghi chú. | Cần đi chéo 3 chương đã xong: 39.26 ↔ Phần XVI (Chú giải 2(s) Chương 39) ↔ 40.16 (Chú giải 1(a) Phần XVI). Câu quyết định: **chất liệu** (cao su lưu hoá / plastic). |

Kết luận ngắn: dữ liệu móng đã đủ để máy đi đúng đường và hỏi đúng câu ở hai ca đầu. Ca thứ ba lộ ra chỗ móng còn thiếu.

## Năm vấn đề thấy được

1. **Đi chéo chương chưa có cạnh.** 5 chương đã gộp có 3.513 điều kiện loại trừ (vế 0). Chỉ 918 điều kiện có đích ở dạng dữ liệu (lấy từ `chuongDich` của loại trừ cấp chương). 1.174 điều kiện chỉ nêu đích bằng chữ ("nhóm 85.09", "Phần XVI"). Phần còn lại là điều kiện dữ kiện hoặc loại trừ anh em trong cùng nhóm. Thiếu đích thì máy không nhảy sang nhóm đích được, và câu "sản phẩm có thuộc Phần XVI không?" bị đẩy cho mô hình trả lời. Như vậy là mô hình tự phân loại, trái ADR-0005.
2. **Câu hỏi khách không trả lời được.** `cauHoi` của dòng "Loại khác" viết dạng phủ định anh em kèm số nhóm ("có chắc chắn KHÔNG thuộc loại dùng cho hàng hóa nhóm 84.15, 84.18…"). Khách cần một câu chọn theo trục, nêu tên hàng của nhóm đích.
3. **Cỡ dữ liệu.** Chương 84 nặng 127 MB, một tệp nhóm tới hơn 300 KB. Cổng không thể trả nguyên tệp. Phải phục vụ từng nút.
4. **Cửa vào.** `timCgct` tìm nhóm cạnh tranh khi đóng gói đọc, không hợp làm cửa vào cho khách: với giác hút, 39.26 và 40.16 không có trong 6 nhóm đầu. `timTruoc` của động cơ hiện có thì cho đúng 39.26 và 40.16.
5. **Độ phủ.** Mới 5 chương đã gộp (73, 76 sắp gộp). Hàng rơi vào chương chưa đọc thì chưa đi bảng được.

Ba lỗi đường khách hiện tại thấy được, giao GĐ hs-code-api sửa theo luồng thường, không vá trong đi bảng:

- `thongSo` khách đưa bị rơi trước động cơ.
- Động cơ 3 pha ra 8501.40.
- Mã 9405.42.90 gắn cờ chính sách "phải có đăng ký lưu hành — 19/2024/TT-BYT".

## Quyết định

1. **Máy đi bảng, LLM đang nói chuyện với khách trả lời.**
   - Qua Cổng MCP: người trả lời là LLM của khách. Ta không làm thay LLM của khách (ADR-0005).
   - Ở /tro-ly, bot Zalo, ERP: người trả lời là LLM của mình. Mô hình nào đủ thì do M-83 đo.
   - Người trả lời chỉ trả lời **câu dữ kiện** (có / không / không rõ).
   - Người trả lời **không bao giờ** trả lời **câu tham chiếu** ("có thuộc nhóm X / Phần Y không"). Gặp câu tham chiếu thì máy tự đi sang X, Y và hỏi câu dữ kiện của nút đó.
2. **Cổng có hai công cụ đọc.** Cả hai chạy đồng bộ và không gọi LLM ở máy chủ.
   - `di_bang_hs`: nhận mô tả hàng, trả nhóm ứng viên (từ `timTruoc`) và câu cửa nhóm.
   - `di_bang_buoc`: nhận nút và các câu trả lời, trả một trong ba thứ: nút kế, nhánh đích sang chương khác, hoặc câu cần hỏi khách. Luôn kèm câu luật nguyên văn và vân tay.
   - Trả gọn, không lặp khối pháp lý ở mỗi lượt.
   - Nằm sau cờ, tắt mặc định, chỉ phục vụ chương đã xong. Nhóm ứng viên nào thuộc chương chưa xong thì báo rõ và để động cơ cũ trả lời.
3. **Móng bổ sung một lớp dẫn đường (M-84).** Lớp này nằm riêng ở `data/ho-so-ma/lop-di-bang/<chương>/` và dựng lại được bằng máy. Không sửa tệp đọc một lần, không đụng vân tay. Mỗi điều kiện vế 0 có:
   - `dich`: danh sách nút đích (`bieu:XXXX`, `chuong:NN`, `phan:X`);
   - `loaiCau`: `DU_KIEN` hoặc `THAM_CHIEU`.

   Mỗi trục có một câu hỏi khách dạng chọn, dựng từ `tap` của các anh em cùng trục và tên nhóm đích.

   Máy lấy đích từ chính chữ luật: `chuongDich` đã có, số nhóm, chương, phần nằm trong câu trích. Không đoán theo tên hàng. Điều kiện nào máy không tự quyết được thì mô hình mạnh soát, ghi người soát.
4. **Đo trước khi bật.**
   - M-83 là bản đi bảng mẫu (scripts, không chạm đường khách).
   - Báo theo dạng: dùng N lần thì mấy lần sai, mấy lần phải hỏi, trung bình mấy câu. Không dùng phần trăm.
   - Đích sai bằng 0 trên ca vàng và bộ tiền lệ của chương đó thì mới chạy bóng trên Cổng.
   - Bật thật theo từng chương.

## Thứ tự làm

- **M-83** (5060-agy): đi bảng mẫu và đo V1.0. Làm song song M-84.
- **M-84** (gpu-agy): lớp dẫn đường `dich`, `loaiCau`, câu khách theo trục cho 5 chương đã gộp. Mỗi chương mới gộp thì chạy lại.
- **M-85** (sau M-83 và M-84 đạt):
  - `lib/di-bang/` và `api/` ở hs-code-api;
  - hai công cụ Cổng ở ozplugin;
  - chạy bóng.

  Đụng `lib/` thì `qt-duyet` ký kèm báo cáo bậc thang khớp sha.

## Không làm

- Không cho mô hình chọn mã hay trả lời câu tham chiếu.
- Không viết luật tất định theo tên hàng.
- Không đọc lại chương để thêm trường.
- Không bật trên đường khách khi chưa có số đo.
