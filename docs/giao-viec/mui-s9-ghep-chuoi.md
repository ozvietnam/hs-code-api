# Mũi giao việc S9 — Đo bộ ghép chuỗi (`lib/tri-thuc/ghep-chuoi.js`) bằng người trả lời mô hình và làm ba phần còn thiếu

> **Trạng thái hiện tại:** Đã có khế ước, `10` kịch bản mẫu, `10` ca phản chứng, cổng kiểm ba chặng, mô-đun `lib/tri-thuc/ghep-chuoi.js`, `scripts/test-ghep-chuoi.mjs`, và hai tuỳ chọn mới của thước đo (`--dieu-phoi=ghep-chuoi`, `--nguoi=DOI_KHANG`). Số đo bản đầu ghi ở `ADR-0021`. Phiếu này giao dev phần còn thiếu. Đã nối vào `/api/classify` sau cờ `HS_GHEP_CHUOI` (mặc định tắt) qua `lib/tri-thuc/noi-ghep-chuoi.js`.

---

## 1. Phiếu việc 6 dòng (chuẩn `ADR-0036`)

- **(a) Mốc lộ trình:** Sau tầng hội thoại S7 và cửa câu hỏi S8 trong [`docs/roadmap.md`](../roadmap.md): ghép các mảnh thành một cuộc hội thoại chốt được mã, đo bằng thước đo khách giả lập, trước khi nối Cổng.
- **(b) Quyết định kiến trúc & trích nguyên văn:**
  - `ADR-0021` ([`0021-ghep-chuoi-hoi-thoai.md`](../decisions/0021-ghep-chuoi-hoi-thoai.md)): *"Một bộ điều phối duy nhất, không thêm kho."* và *"Cô lập bằng loại trừ chưa phải bằng chứng khẳng định."*
  - `ADR-0018` ([`0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md`](../decisions/0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md)): *"Máy quyết, người trả lời chỉ đưa dữ kiện."*
- **(c) Kho đã có & ai đang nạp:** `lib/tri-thuc/cac-truong-hop.js`, `lib/tri-thuc/cua-cau-hoi.js`, `lib/tri-thuc/hoi-thoai.js`, `lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js`, `lib/tri-thuc/khach-gia-lap.js` (vai `MO_HINH` đã có, chưa đo), `lib/tri-thuc/cong-ban-chat-b0.js` (`cauHoiMoCua4So`). Trạm `5060-agy` đang làm thẻ #3010 (nguồn câu hỏi); thẻ #3017 đo chặng 6 và 8 số. S9 không đụng các tệp của hai thẻ đó.
- **(d) Cổng của mốc & việc này trả lời cổng nào:** `0` vi phạm ở `scripts/kiem-hop-dong-s9-ghep-chuoi.mjs`; `chotSai = 0` dưới mọi người trả lời kể cả `DOI_KHANG`; các số ở khế ước mục 6 đi đúng hướng so với số của bản đầu trong `ADR-0021`.
- **(e) Một ca thật đi trọn:** Kịch bản `gc-01` đến `gc-03` (*"Thép không hợp kim cán phẳng"*): lượt đầu máy hỏi ba câu dữ kiện; khách trả lời "đã phủ mạ" thì còn `7210` và `7212`, máy hỏi tiếp chiều rộng; trả lời "dưới 600 mm" thì còn `7212` và bộ đi bậc đi tiếp từ nhóm đó. Đối chứng `gc-05`: cùng câu trả lời nhưng lời trích không có trong lời khách thì không nhóm nào bị loại.
- **(f) Việc gì dừng lại để nhường chỗ:** Dừng thêm đường gọi bộ đi bậc riêng cho hội thoại; dừng thêm nơi dựng câu hỏi (Luật `L2`); chưa nối đường khách.

---

## 2. Khuôn lệnh 6 mục (chuẩn `OZV-810`)

1. **MỤC TIÊU (1 câu):**
   Đo bộ ghép chuỗi bằng người trả lời `MO_HINH` trên ba mô hình CEO đã chọn, rồi làm lần lượt các phần còn thiếu của khế ước mục 9 theo thứ tự: câu hỏi mở của Bước 0, tự áp dữ kiện máy đọc được, đường lùi từ chặng 6 và 8 số, số nhóm trong cửa sổ, mỗi phần kèm số trước và sau.

2. **Ô ĐẤT ĐƯỢC CHẠM:**
   - **ĐƯỢC tạo / sửa:**
     - `scripts/do-hoi-thoai.mjs` (báo thêm số theo `ghepChuoi.chang` và `coLapBang`), `lib/tri-thuc/khach-gia-lap.js` (chỉ phần gọi mô hình)
     - `lib/tri-thuc/ghep-chuoi.js`, `docs/hop-dong/mau/s9-ghep-chuoi.json`, `scripts/kiem-hop-dong-s9-ghep-chuoi.mjs`, `scripts/test-ghep-chuoi.mjs`: **chỉ sửa cùng lúc với khế ước**, và hỏi trước trên thẻ khi đổi một luật `G1` đến `G7`
     - `scripts/danh-sach-test.txt` nếu thêm tệp test
     - Phần câu hỏi mở cần sửa `lib/tri-thuc/hoi-thoai.js` cùng khế ước S7, tệp mẫu và cổng S7: làm thành PR riêng
   - **CẤM đụng:** `lib/tri-thuc/bo-di-bac/*`, `lib/tri-thuc/cua-cau-hoi.js` (thuộc thẻ #3010), `lib/hop-dong-cau-hoi.js`, `lib/engine-loop.js` và các tệp `api/` ngoài phần đầu nối đã có. Không dùng ký tự phần trăm trong mã, tài liệu và báo cáo đo.

3. **ĐÃ BIẾT:**
   - Khế ước: [`docs/hop-dong/s9-ghep-chuoi.md`](../hop-dong/s9-ghep-chuoi.md). Số đo bản đầu và cách đọc: `ADR-0021`.
   - `TIEN_TRI` chỉ biết mã đúng: với câu phân biệt hai nhóm đều không phải nhóm đúng nó nói "không rõ". Vì vậy số ca cô lập được nhóm đúng dưới `TIEN_TRI` là số thấp; `MO_HINH` đọc mô tả thật mới cho số sát thực tế.
   - Thử trên chatbot thật ngày 14/12/2026 (ADR-0021, mục cùng tên) đã thêm quy tắc `G8` (không hỏi lại cùng một câu) và mã vi phạm `HOI_LAP_CUNG_CAU`. Việc còn mở từ lần thử đó: chọn câu theo `vaiTroNguoiTraLoi` cho kênh khách mua, để câu kỹ thuật không tới tay người không biết trả lời.
   - `DOI_KHANG` là phép thử an toàn: `chotSai` của nó phải bằng `0`. Nếu một thay đổi làm số đó khác `0` thì dừng và báo, không vá bằng cách chặn riêng ca đó.
   - Dữ liệu đo là thông báo phân loại công khai, nên được dùng mô hình miễn phí. Không đưa dữ liệu tờ khai của khách vào bất kỳ phép đo nào ở đây.
   - Ba mô hình cho vai `MO_HINH` (CEO 13/12/2026): MiniMax, Gemini Flash bản miễn phí, và mô hình bé nhất chạy được trên card RTX 5060 Ti 16 GB.

4. **ĐẦU NỐI RÚT-CẮM:**
   - Đầu nối đã có: `lib/tri-thuc/noi-ghep-chuoi.js`, sau cờ `HS_GHEP_CHUOI` mặc định tắt; tắt cờ thì đầu ra của `/api/classify` trùng với bản trước. Mũi này không thêm đầu nối thứ hai.
   - Việc còn thiếu của đầu nối: chạy bóng theo Luật `L5` (ghi số lượt hỏi, số câu đọc được câu trả lời, số câu thành "không rõ"), và để Cổng gửi câu trả lời kèm khoá câu hỏi thay cho chữ tự do (việc ở kho `ozplugin`).

5. **HỢP ĐỒNG "XONG KHI NÀO":**
   - `node scripts/kiem-hop-dong-s9-ghep-chuoi.mjs` và `node scripts/test-ghep-chuoi.mjs` xanh, `EXIT=0`, đếm bằng `node scripts/dem-ca-test.mjs`.
   - Bảng số `--dieu-phoi=ghep-chuoi --buoc=1` cho `IM_LANG`, `TIEN_TRI`, `DOI_KHANG` và từng mô hình của `MO_HINH`, cả mở đầu ngắn lẫn `--mo-dau-day-du`; kèm số theo chặng và theo `coLapBang`, và hai mươi ca đầu của mỗi nhóm lỗi.
   - Với `MO_HINH`: `chotSai = 0`. Nếu khác `0`, báo từng ca kèm câu hỏi, câu trả lời và lời trích; không tự sửa luật.
   - Mỗi phần còn thiếu làm xong có số trước và sau, và phản chứng hai chiều.
   - Các bộ liên quan vẫn xanh: `kiem-hop-dong-s7-tang-hoi-thoai`, `kiem-hop-dong-s8-cua-hop-nhat-cau-hoi`, `test-hoi-thoai`, `test-noi-hoi-thoai`, `test-cua-cau-hoi`, `test-cac-truong-hop`, `test-bang-co`, `test-dau-noi`, `test-danh-sach-test`.

6. **TRẦN & BÀN GIAO:**
   - Tối đa `2` vòng sửa nếu kiểm toán chéo trả thợ. Mỗi phần một PR riêng.
   - Bàn giao không quá `10` dòng: đường dẫn tệp, nhật ký lệnh đo qua `dem-ca-test.mjs`, bảng số. Báo trên thẻ giao việc và một dòng lên hộp thư `bus/` của `oz-infra-codex` cho `gd-hs-code-api`.
   - Gặp chỗ khế ước không đủ rõ hoặc số đo đi ngược hướng thì **dừng và hỏi trên thẻ**.
