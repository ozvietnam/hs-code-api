# ADR-0016: Cổng Đủ Bản Chất Hàng Hóa ở Bước 0 (`S1b`) & Phễu Hợp Nhất Đa Kênh → Loại Trừ Bằng Luật

- **Ngày:** 07/12/2026
- **Trạng thái:** ĐÃ CHỐT — **CEO Anh Thắng** phê duyệt ngày `07/12/2026` (`22:08+07`), **Tư lệnh `mac-agy`** thực nghiệm kiểm chứng và đóng chuẩn kiến trúc
- **Kế thừa & đứng dưới:** [ADR-0004](0004-quy-trinh-phan-loai-chuan-6-quy-tac.md) (`GIR` 1–6), [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md), [ADR-0013](0013-mong-v2-da-huong.md) (Móng v2 `7` hướng), [ADR-0014](0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md) (`S1..S6`)
- **Khế ước thi công:** [`../hop-dong/s1b-cong-du-ban-chat-buoc-0.md`](../hop-dong/s1b-cong-du-ban-chat-buoc-0.md) · Bộ mẫu [`s1b-cong-du-ban-chat-buoc-0.json`](../hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json) · Cổng máy [`kiem-hop-dong-s1b-cong-du-ban-chat.mjs`](../../scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs)

---

## 1. Bối cảnh — Vì sao càng tìm theo từ khóa càng sai khi đề bài sơ sài?

Kinh nghiệm thực chiến của CEO và số đo thực nghiệm trên `hs-code-api` cho thấy hai lỗ hổng chí mạng nếu đưa thẳng mô tả thô vào công cụ tìm kiếm từ khóa:

1. **Mơ hồ bản chất ở đầu vào (lỗi gốc của Bước 0):** Khi khách chỉ ghi *"phụ kiện máy"*, *"tấm lót cách nhiệt"*, *"bo mạch"*, *"chất tẩy rửa công nghiệp"* mà chưa rõ **tên bản chất, chất liệu cấu thành, nguyên lý hoạt động/máy chủ lắp riêng, hoặc thành phần hóa chất**, việc tìm theo từ khóa bề mặt sẽ kéo hàng loạt mã nhiễu không liên quan (ví dụ *"động cơ cho băng tải"* bị tìm kiếm biểu thuế hút sang nhóm `8428` là băng tải; *"电磁阀...铝合金"* tức van điện từ thân hợp kim nhôm bị so chữ Hán hút sang `7601` là nhôm thô).
2. **Bẫy Đồng Thuận Sai khi chạy nhiều kênh tìm kiếm song song:** Thực nghiệm đối chứng ngày `07/12/2026` (chạy trực tiếp bằng `Node.js` `v22` gọi `7` mô-đun tất định `timCau`, `searchCandidates`, `timTriThuc`, `tradeClassifyHints`, `searchPrecedents`, `matchByText`, `loaiTruNhom` + `lienTuong`, `0` lượt mô hình ngôn ngữ lớn `LLM`) trên bộ `20` ca đại diện gồm `5` nhóm (`3` ca đích danh `3926/7611/8516`; `4` ca thương mại/POM/TPU/xi-lanh `3920/3916/3926/8412`; `5` ca loại trừ liên chương `PLC 8538 / LED 9405 / SSD 8523 / cánh quạt 8414 / cáp 8544`; `4` ca ngưỡng số `20W/500W/3506/8481`; `4` ca thiếu/mâu thuẫn `AR2000`/tiếng Trung thô) cho thấy:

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

### Trụ cột 1 — Cổng Đủ 4 Trục Bản Chất tại Bước 0 (`S1b`: `cong-ban-chat-b0.js`)
Mọi luồng phân loại **cấm đưa mô tả mơ hồ, sơ sài vào tìm kiếm từ khóa** (`FTS5`, biểu thuế, tiền lệ). Sau khi `S1` (`dinh-danh-b0.js`) đã tận dụng tối đa `thongSoZh`, `dinhDanhSan`, `duLieuHoaChat`, `tepAnhTemMay` và đối chứng `catalog` từ mã `model` để bù thông tin, hệ thống phải kiểm đủ **4 trục bản chất**:

1. **Trục 1 — Danh từ bản chất:** Chặn các danh từ rỗng phi bản chất (*"phụ kiện"*, *"phụ tùng"*, *"linh kiện"*, *"vật tư"*, *"thiết bị"*, *"hàng mẫu"*) khi không kèm tên chi tiết kỹ thuật cụ thể hoặc `model` đã xác minh được chức năng.
2. **Trục 2 — Chất liệu cấu thành:** Chặn các mặt hàng gọi theo hình dáng, công dụng chung hoặc vật chứa (*"tấm lót"*, *"tấm đệm"*, *"ống"*, *"thanh"*, *"hộp"*, *"túi"*, *"vòng đệm/gioăng"*, *"băng keo"*, *"dây đai"*, *"lưới"*) khi chưa biết vật liệu chính (nhựa, cao su, thép, đồng, gỗ, giấy, dệt) — vì biểu thuế HS phân chương trực tiếp theo vật liệu cấu thành.
3. **Trục 3 — Tính năng, nguyên lý hoạt động & máy chủ lắp riêng:** Chặn các máy móc hoặc bộ phận rời (*"bo mạch"*, *"mô-đun"*, *"cảm biến"*, *"khuôn"*, *"van"*, *"bơm"*, *"quạt"*) khi thiếu cơ chế vận hành hoặc thiếu tên máy chủ dùng riêng (quy định bắt buộc của Chú giải 2 Phần XVI).
4. **Trục 4 — Thành phần hóa chất / quy cách hỗn hợp:** Chặn hóa chất, dung môi, chế phẩm tẩy rửa, phụ gia, keo dán khi thiếu số `CAS` + tên hóa học chuẩn (cho đơn chất) hoặc thiếu thành phần chính + tỷ lệ/công dụng (cho hỗn hợp Chương `34`, `38`).

Nếu còn thiếu bất kỳ trục bắt buộc nào trong 4 trục tương ứng với loại hàng → đặt **`choPhepTimTuKhoa = false`**, trả **`cauTruyVanCuaA = null`**, và sinh ngay câu hỏi tiếng Việt định tuyến đúng người biết câu trả lời theo hợp đồng `S5` (`KHACH_MUA` / `NHA_CUNG_CAP` / `CHUYEN_VIEN_XNK`).

### Trụ cột 2 — Phễu Hợp Nhất `7` Kênh `0`-đồng → Loại Trừ Bằng Luật Từng Bậc
```mermaid
flowchart LR
    B0["Bước 0 S1 + Cổng 4 Trục S1b - Làm sạch và Khóa mơ hồ"] -->|"choPhepTimTuKhoa = true"| UNION["Hợp nhất 7 kênh tất định 0-đồng (~13,6 nhóm + Đích đồ thị)"]
    B0 -->|"choPhepTimTuKhoa = false"| HOI0["Chặn tìm từ khóa -> Hỏi đúng trục thiếu"]
    UNION --> BAC4["Loại trừ Bậc 4..6..8 (bo-di-bac.js) - Đọc anh em cùng cấp và Chú giải loại trừ"]
    BAC4 --> CHOT["Kiểm tọa độ luật (kiemVet) + Đối chiếu Tiền lệ cuối luồng"]
```
- **Không bỏ phiếu đa số ở bước tìm diện rộng:** Dùng **Tập Hợp Nhất (`Union`)** để mọi kênh bổ trợ lẫn nhau (chỉ cần `1` kênh tìm ra nhóm đúng là giữ vào rổ).
- **Không dùng số đông để chốt mã:** Chỉ dùng **Luật `GIR` + Chú giải Phần/Chương + Tọa độ câu trích (`kiemVet`)** ở bộ đi bậc `H4` (`bo-di-bac.js`) để loại trừ từng tầng `4 → 6 → :tdN → 8`. Tiền lệ `TB-TCHQ` chỉ đứng cuối luồng để bật cảnh báo nếu lệch.

### Trụ cột 3 — Lò Luyện Đêm *"1 kênh đúng dạy các kênh sai"* (`ngu-dem.js`)
Mọi ca chốt thành công qua `kiemVet` trong ngày được dùng làm đề bài chuẩn để chấm ngược lại từng kênh trong `7` kênh đơn lập mỗi đêm (`lib/tri-thuc/ngu-dem.js`). Kênh nào bỏ lọt sẽ tự động ghi nhận đề xuất từ đồng nghĩa lớp `BO_TRO` hoặc cạnh chuyển hướng chờ soát, **giữ nguyên bất biến `0` ghi đè kết luận người đọc `M-82`**.

---

## 3. Hệ quả vận hành

- Khế ước `S1b` chạy thuần túy tất định (`0` gọi `LLM`, `0` gọi mạng), nối ngay sau `S1` (`lib/tri-thuc/dinh-danh-b0.js`) mà không làm hỏng hợp đồng `S1` đã khóa.
- Mọi nối ghép `S1b` vào đường khách (`/api/classify`, `/api/suggest`, `lib/tri-thuc/cua-vao-cong.js`) về sau bắt buộc đặt sau công tắc mới mặc định TẮT (dự kiến `hs_cong_du_ban_chat_b0` khi đăng ký chính thức vào `data/luat/bang-co.json`) và chạy bóng đo số liệu trước khi bật thật.
