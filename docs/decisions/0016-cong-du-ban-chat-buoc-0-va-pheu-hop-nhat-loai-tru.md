# ADR-0016: Thước "Nhắm Mắt Vẽ Hàng" ở Bước 0 (`S1b`), Trần Bậc Mở Dần `2 → 4 → 6 → 8` & Phễu Hợp Nhất Đa Kênh → Loại Trừ Bằng Luật

- **Ngày:** 07/12/2026
- **Trạng thái:** ĐÃ CHỐT — **CEO Anh Thắng** phê duyệt & hiệu chỉnh theo kinh nghiệm chuyên gia ngày `07/12/2026` (`22:34+07`), **Tư lệnh `mac-agy`** thực nghiệm kiểm chứng và đóng chuẩn kiến trúc
- **Kế thừa & đứng dưới:** [ADR-0004](0004-quy-trinh-phan-loai-chuan-6-quy-tac.md) (`GIR` 1–6), [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md), [ADR-0013](0013-mong-v2-da-huong.md) (Móng v2 `7` hướng), [ADR-0014](0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md) (`S1..S6`)
- **Khế ước thi công:** [`../hop-dong/s1b-cong-du-ban-chat-buoc-0.md`](../hop-dong/s1b-cong-du-ban-chat-buoc-0.md) · Bộ mẫu [`s1b-cong-du-ban-chat-buoc-0.json`](../hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json) · Cổng máy [`kiem-hop-dong-s1b-cong-du-ban-chat.mjs`](../../scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs)

---

## 1. Bối cảnh — Hai bài học gốc rễ: Chống tra mù từ khóa & Chống nút thắt cổ chai ở Bước 0

Kinh nghiệm thực chiến của CEO Anh Thắng và số đo thực nghiệm trên `hs-code-api` chỉ ra hai thái cực đều hỏng:

1. **Thái cực 1 — Đề bài rỗng bản chất vẫn đem đi tìm từ khóa:** Khi mô tả đầu vào không có cả công dụng lẫn chất liệu/hình thái (ví dụ *"phụ kiện"*, *"hàng mẫu"*, `"配件"`), việc tìm theo từ khóa bề mặt sẽ sinh ra hàng loạt kết quả giả.
2. **Thái cực 2 — Dùng danh sách "từ chặn mơ hồ" cứng biến Bước 0 thành nút thắt cổ chai:** Nếu Bước 0 đòi đủ mọi thông số chi tiết của bậc `6–8` số (*công suất W, hàm lượng hóa học, máy chủ lắp riêng...*) ngay trước khi cho vào tìm Chương `2` số và Nhóm `4` số, thì hàng loạt mặt hàng đã rõ hướng (*"dung dịch tẩy rửa bề mặt kim loại can 20 lít"* thuộc `34.02`, *"động cơ điện 24V vỏ nhôm"* thuộc `85.01`, *"tấm lót chống trượt 500x300mm"* khoanh cụm `39/40/73`) bị chặn oan ngay từ cửa vào.
3. **Bẫy Đồng Thuận Sai khi chạy nhiều kênh tìm kiếm song song:** Thực nghiệm đối chứng ngày `07/12/2026` (chạy trực tiếp bằng `Node.js` `v22` gọi `7` mô-đun tất định `timCau`, `searchCandidates`, `timTriThuc`, `tradeClassifyHints`, `searchPrecedents`, `matchByText`, `loaiTruNhom` + `lienTuong`, `0` lượt mô hình ngôn ngữ lớn `LLM`) trên bộ `20` ca đại diện gồm `5` nhóm (`3` ca đích danh `3926/7611/8516`; `4` ca thương mại/POM/TPU/xi-lanh `3920/3916/3926/8412`; `5` ca loại trừ liên chương `PLC 8538 / LED 9405 / SSD 8523 / cánh quạt 8414 / cáp 8544`; `4` ca ngưỡng số `20W/500W/3506/8481`; `4` ca thiếu/mâu thuẫn `AR2000`/tiếng Trung thô) cho thấy:

| Phương pháp tra độc lập | Đúng nhóm 4 số ở vị trí đầu (`Top-1`) | Có nhóm 4 số đúng trong `5` vị trí đầu | Số ca trả rỗng | Nhận xét thực nghiệm |
|---|---|---|---|---|
| Tìm cụm chữ Câu luật gốc (`chi-muc.js` `FTS5`) | `6 / 20` | `10 / 20` | `1 / 20` | Bị câu loại trừ lừa xếp hạng đầu (*"móng tay nhân tạo"* ra nhóm mỹ phẩm `3304`) |
| Tìm kiếm Biểu thuế + Từ mở rộng (`search-utils.js`) | `14 / 20` | `15 / 20` | `1 / 20` | Rơi khi danh từ phụ lấn danh từ chính (*mô-đun `PLC` ra `8537` thay vì `8538`*) |
| Sổ tay Thực thể từ dưới lên (`cua-vao-cong.js`) | `10 / 20` | `13 / 20` | `4 / 20` | Cứu ca khó (`8538`, `8501`), nhưng mù tiếng Trung thô và mặt hàng chưa phủ |
| Từ điển thương mại (`trade-classify-hints.js`) | `3 / 20` | `3 / 20` | `16 / 20` | Phủ hẹp nhưng bắn chuẩn ca nhựa kỹ thuật `POM` (`3920`, `3916`) và `AR2000` (`8481`) |
| Tiền lệ `TB-TCHQ` (`precedent-search.js`) | `6 / 20` | `9 / 20` | `0 / 20` | Nhiễu rất nặng ở vị trí đầu, nhưng cứu ca *"keo đóng phuy 200 kg"* (`3506`) |
| Sổ cặp mã dễ nhầm (`confusion-pairs.js`) | `3 / 20` | `4 / 20` | `16 / 20` | Chỉ kích hoạt với cụm dễ nhầm đã ghi sổ (`3920` vs `3916`, `8481`) |
| Bỏ phiếu đa số mù giữa các kênh | `14 / 20` | — | — | **Thất bại do đồng thuận sai:** số đông bề mặt đè chết phiếu đúng lẻ loi (`8537` thắng `8538`) |
| **Bước 0 làm sạch + Tập hợp nhất `7` kênh + Đồ thị** | **`20 / 20` giữ đúng trong rổ (`~13,6` nhóm/ca)** | **`20 / 20`** | **`0 / 20`** | Cắt bỏ hơn `1.255 / 1.269` nhóm nhiễu với chi phí `0` lượt `LLM`, giữ trọn đáp án đúng để đi bậc `GIR` |

---

## 2. Quyết định kiến trúc (3 trụ cột bắt buộc)

### Trụ cột 1 — Thước "Nhắm Mắt Vẽ Hàng" (`4` nét) & Định tuyến Trần Bậc `0 → 2 → 4 → 6 → 8` (`S1b`)

1. **Chuẩn vàng "Nhắm Mắt Vẽ Hàng" (cho cả đầu vào lẫn mô tả Hải quan `ECUS`):** Một mô tả hàng hóa đạt chuẩn đầy đủ khi người đọc nhắm mắt lại vẫn vẽ/hình dung ra được sản phẩm với đủ **`4` nét**:
   - **Chất liệu** (nhựa, cao su, thép, đồng, gang, hợp kim, hỗn hợp hóa chất...)
   - **Dạng tồn tại & Kích thước** (dạng tấm/thanh/ống/lỏng/bột, kích thước mặt cắt, thể tích can/phuy...)
   - **Công dụng** (dùng làm gì, cho mục đích gì, hoặc lắp cho hệ thống nào)
   - **Cách làm việc** (nguyên lý cơ/điện/khí nén/tác dụng vật lý-hóa học...)
2. **Bản đồ ý nghĩa phân tầng `2 số → 4 số → 6 số → 8 số` (Cấm lấy thông số bậc dưới chặn cửa bậc trên):**
   - **Hai bản chất sống còn** giúp định vị Chương (`2` số) và Nhóm (`4` số) là **Công dụng / cách làm việc cốt lõi** và **Chất liệu tồn tại ở dạng hình thái / kích thước cơ bản nào**.
   - Các đặc điểm thứ cấp như **công suất (`W/kW`), điện áp (`V`), máy chủ lắp riêng, hàm lượng pha trộn tinh...** chỉ dùng để **củng cố và phân loại sâu từ `4` số xuống `6` số hoặc `8` số**, tuyệt đối không dùng để chặn cửa ở Bước `0`.
   - Khi nối vào `S1` (`dinh-danh-b0.js` sau `#2803`), các ca như *"động cơ điện thiếu công suất `W`"* phải được **`S1b` cho phép đi thông vào Nhóm `4` số (`85.01`)**, rồi mới dừng hỏi `W` ở bước phân tách `4 → 6` số trong bộ đi bậc `H4`.
3. **Quy tắc Trần Bậc Mở Dần (Xóa bỏ nút thắt cổ chai ở Bước `0`):**
   - `tranBacChoPhep = 0` (`choPhepTimUngVien = false`): **chỉ kích hoạt** khi đề bài **trắng cả hai bản chất sống còn** (nhắm mắt lại không vẽ được vật thể gì, không công dụng, không chất liệu/hình thái, và không có `model` tra được `catalog`).
   - `tranBacChoPhep = 4` (`choPhepTimUngVien = true`): khi đã có ít nhất `1` bản chất sống còn để định vị Chương hoặc khoanh cụm Nhóm `4` số nhưng thiếu chất liệu của hàng đa vật liệu (*"tấm lót chống trượt 500x300mm"*) hoặc thiếu máy chủ lắp riêng (*"bo mạch điều khiển 120x80mm"*). Hệ thống vẫn mở tìm ứng viên theo cụm nhóm rồi mới hỏi `1` câu chốt bậc `4`.
   - `tranBacChoPhep = 8` (`choPhepTimUngVien = true`): khi đã rõ cả hai bản chất sống còn để đi thẳng xuống `4 → 6 → 8` số (nếu thiếu nét phụ của chuẩn `4` nét vẽ hàng thì gắn `goiYBoSungMoTaHaiQuan` để hoàn thiện mô tả tờ khai cuối luồng `S6`, không chặn tra mã).

### Trụ cột 2 — Phễu Hợp Nhất `7` Kênh `0`-đồng → Loại Trừ Bằng Luật Từng Bậc
```mermaid
flowchart LR
    B0["Bước 0 S1 + Thước S1b - Nhắm mắt vẽ hàng và Trần bậc"] -->|"choPhepTimUngVien = true (trần 4 hoặc 8)"| UNION["Hợp nhất 7 kênh tất định 0-đồng (~13,6 nhóm + Đích đồ thị)"]
    B0 -->|"choPhepTimUngVien = false (chỉ khi rỗng cả 2 bản chất)"| HOI0["Dừng ở Bước 0 -> Hỏi đúng 2 bản chất sống còn"]
    UNION --> BAC4["Loại trừ Bậc 4..6..8 (bo-di-bac.js) - Thông số thứ cấp hỏi ở 6-8 số"]
    BAC4 --> CHOT["Kiểm tọa độ luật (kiemVet) + Gợi ý tròn mô tả ECUS (S6)"]
```
- **Không bỏ phiếu đa số ở bước tìm diện rộng:** Dùng **Tập Hợp Nhất (`Union`)** để mọi kênh bổ trợ lẫn nhau (chỉ cần `1` kênh tìm ra nhóm đúng là giữ vào rổ).
- **Không dùng số đông để chốt mã:** Chỉ dùng **Luật `GIR` + Chú giải Phần/Chương + Tọa độ câu trích (`kiemVet`)** ở bộ đi bậc `H4` (`bo-di-bac.js`) để loại trừ từng tầng `4 → 6 → :tdN → 8`. Tiền lệ `TB-TCHQ` chỉ đứng cuối luồng để bật cảnh báo nếu lệch.

### Trụ cột 3 — Lò Luyện Đêm *"1 kênh đúng dạy các kênh sai"* (`ngu-dem.js`)
Mọi ca chốt thành công qua `kiemVet` trong ngày được dùng làm đề bài chuẩn để chấm ngược lại từng kênh trong `7` kênh đơn lập mỗi đêm (`lib/tri-thuc/ngu-dem.js`). Kênh nào bỏ lọt sẽ tự động ghi nhận đề xuất từ đồng nghĩa lớp `BO_TRO` hoặc cạnh chuyển hướng chờ soát, **giữ nguyên bất biến `0` ghi đè kết luận người đọc `M-82`**.

---

## 3. Hệ quả vận hành

- Khế ước `S1b` chạy thuần túy tất định (`0` gọi `LLM`, `0` gọi mạng), giữ trơn tru dòng chảy vào Nhóm `4` số và xóa sạch nguy cơ nghẽn cổ chai ở Bước `0`.
- Mọi nối ghép `S1b` vào đường khách (`/api/classify`, `/api/suggest`, `lib/tri-thuc/cua-vao-cong.js`) về sau bắt buộc đặt sau công tắc mới mặc định TẮT (dự kiến `hs_cong_du_ban_chat_b0` khi đăng ký chính thức vào `data/luat/bang-co.json`) và chạy bóng đo số liệu trước khi bật thật.
