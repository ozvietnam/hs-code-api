# Bảng Năng Lực Đội `agy` (`agy` · `gpu-agy` · `5060-agy`)

> **Căn cứ:** Chỉ đạo của QT tại [`#1922 (comment)`](https://github.com/ozvietnam/hs-code-api/issues/1922#issuecomment-7248675862).
> **Nguyên tắc ghi sổ:** Mỗi máy chỉ ghi số liệu **đã đo thật hoặc đã có bằng chứng PR thật trên máy đó**; chỗ nào chưa đo trực tiếp tại máy đó phải ghi rõ trạng thái chờ máy đó tự đo và cập nhật, tuyệt đối không suy đoán thay.
> **Cổng kiểm hạn 14 ngày:** Chạy `node scripts/kiem-nang-luc-doi.mjs` — mọi mục `1..6` của từng máy bắt buộc có dòng `- **Ngày đo:** \`YYYY-MM-DD\``; mục nào quá `14` ngày sẽ báo đỏ để đo lại.

---

## Máy 1: `agy` (Trạm Mac M4 — Tư lệnh điều phối kho `hs-code-api`)

### 1. Mô hình gọi được
- **Ngày đo:** `2026-11-29`
- **Phương pháp đo trên máy `agy`:** Truy vấn trực tiếp máy chủ ngôn ngữ cục bộ của Antigravity Desktop (`LanguageServerService/GetUserStatus` — tương đương danh mục `agy models` trên bản Desktop 2.0 khi tệp thực thi rời `agy` không gắn vào `PATH` shell).
- **Danh mục 27 cấu hình mô hình gọi được trên `agy` (phân vai rõ đọc / phản biện):**
  - **Dòng đọc chính (`NGƯỜI ĐỌC` — chuẩn M-82 `ADR-0011`):**
    - `Gemini 4 Hydrogen (XHigh / High / Medium / Low)` — tên gọi dây chuyền `gemini-4-hydrogen-tiered-xhigh` (**đang dùng làm dòng đọc chính mặc định trên `agy`**).
    - `Gemini 4 Neon (XHigh / High / Medium / Low)` — tên gọi dây chuyền `gemini-4-neon-high` (**dòng đọc chính thay thế cùng túi Gemini 4**).
  - **Dòng phản biện độc lập (`NGƯỜI PHẢN BIỆN` — khác dòng với người đọc):**
    - `Gemini 4 Argon (High / Medium / Low)` — tên gọi dây chuyền `gemini-4-argon-high` (**đang dùng làm dòng phản biện chính trên `agy`**; máy chủ gắn nhãn `Leaving Soon` nên cần sẵn sàng chuyển sang `Claude Opus 5.5 (High)` hoặc `Gemini 4 Carbon (High)` khi ngừng phục vụ).
    - `Claude Opus 5.5 (High / Medium / Low)` — tích hợp sẵn trong gói Antigravity (**dòng phản biện độc lập dự phòng khác họ mô hình và khác túi hạn mức với Gemini 4**).
    - `Gemini 4 Carbon (High / Medium / Low)` — tên gọi dây chuyền `gemini-4-carbon-high` (**đang dùng cho Tư lệnh điều phối và tác nhân kiểm toán độc lập `oz-pr-auditor`**).
  - **Dòng điều phối & tác vụ phụ (không dùng làm người đọc/phản biện M-82):**
    - `Orchestrator (Neon / Carbon / Argon)` — điều phối đa tác nhân.
    - `Claude Sonnet 5.5 (High / Medium / Low)` — rà soát mã nguồn và kiểm thử nhanh.
    - `Gemini 3.8 Flash (High / Medium / Low)` (nhãn `Leaving Soon`) — chỉ dùng cho tác nhân duyệt trình duyệt hoặc việc phụ nhẹ; bị cổng `kiemMoHinhDocMotLan` (`#2521`) chặn khỏi M-82.
    - `GPT-OSS 120B (Medium)` (nhãn `Notice`) — có trong danh mục máy chủ nhưng **bị cấm dùng cho M-82** bằng cổng máy `kiemMoHinhDocMotLan` (`#2521`).

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Cấu trúc túi hạn mức đo trực tiếp từ `quotaInfo` trên `agy` (2 túi độc lập):**
  - **Túi 1 — Cụm Gemini 4 & Orchestrator (`Neon`, `Carbon`, `Argon`, `Hydrogen`, `Orchestrator`, `Gemini 3.8 Flash`):**
    - Khung 5 giờ: Dùng chung một biến `remainingFraction` trên toàn bộ các dòng Gemini; lúc `2026-11-29T01:38:00Z` (`08:38` giờ VN) còn `0.9349` (tức còn khoảng `935/1.000` phần túi), giờ đặt lại khung 5 giờ kế tiếp: `2026-11-29T05:02:12Z` (`12:02:12` giờ VN).
    - Khung tuần & lần cạn gần nhất: Cạn lúc `2026-11-28T22:15:33Z` (`05:15:33` sáng `29/11/2026` giờ VN) khi `oz-pr-auditor` (`gemini-4-carbon-high`) báo `RESOURCE_EXHAUSTED (code 429): Individual quota reached. Resets in 104h59m52s` (đặt lại khung tuần dự kiến khoảng `14:15` ngày `03/12/2026` giờ VN; CEO đã cấp/chuyển phiên hạn mức mới lúc `08:30` ngày `29/11/2026` giờ VN).
  - **Túi 2 — Cụm Claude 5.5 tích hợp trong Antigravity (`Claude Opus 5.5`, `Claude Sonnet 5.5`):**
    - Khung 5 giờ: Tách riêng hoàn toàn khỏi Túi 1; lúc `2026-11-29T01:38:00Z` còn nguyên `1.0` (`1.000/1.000` phần túi), giờ đặt lại khung 5 giờ kế tiếp: `2026-11-29T06:34:37Z` (`13:34:37` giờ VN).
    - Khung tuần & lần cạn gần nhất: Chưa chạm trần lần nào trong tuần `24/11–29/11/2026` trên máy `agy`.

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số ong / luồng mô hình song song lớn nhất đã chạy ổn trên `agy`:**
  - Chạy ổn định không rớt lượt: **`6` luồng song song** (`3` nhóm của một chương × `2` chương đồng thời, hoặc `6` luồng đọc nhóm song song + `1` tác nhân kiểm toán `oz-pr-auditor`).
  - Ngưỡng nghẽn đã đo thật: Khi đẩy lên **`9` cuộc hội thoại ngôn ngữ đồng thời** trên cùng máy chủ cục bộ Antigravity (`6` luồng đuôi + `2` luồng đầu Chương 71 + `1` `oz-pr-auditor` lúc `22:16Z` ngày `28/11/2026`), máy chủ cục bộ trả về `0 PLANNER_RESPONSE`; ngay khi hạ về **`3` luồng song song/chương**, toàn bộ các bước `7108, 7112, 7118, 7115` chạy thông suốt `0` lỗi thử lại.
- **Công cụ điều phối đã dùng thật và loại việc tương ứng:**
  - **Bầy ong `git worktree` cô lập (`hs-code-api-wt/<slug>`) + kịch bản cuốn chương Python (`cuon-m82-chuong.py`):** Điều phối đọc một lần + phản biện `argon-high` + lắp ráp tất định cho dây chuyền các chương M-82 (`76, 83, 48, 96, 95, 34, 56, 71`).
  - **`invoke_subagent` (`self` & `oz-pr-auditor`):** Tách tác nhân sửa mã/kỹ năng với tác nhân kiểm toán chỉ đọc (`Người viết ≠ Người chấm`) và chạy tác nhân canh việc nền (`Watchdog`).

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Dựng hạ tầng gói đọc luật, cổng kiểm máy toàn kho và chuẩn hoá khuôn dữ liệu M-81/M-82 (`#2481`, `#2512`, `#2524`).
  2. Cuốn chiếu trọn vòng đọc mù + phản biện khác dòng + kiểm toán độc lập cho các chương M-82 cỡ vừa và lớn như Chương 48 (`22` nhóm) và Chương 96 (`20` nhóm) (`#2526`, `#2528`).
  3. Viết công cụ kiểm máy tự nâng cấp quy trình đội và quản trị đồng bộ `.agents/` sang plugin cục bộ (`#2521`, `#2527`).
  4. Tổng hợp nghiên cứu kiến trúc phân loại HS tự động và sổ tay bẫy thực tế liên chương (`#2487`, `#2488`).
- **Việc không hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Dồn quá `8` luồng gọi mô hình nặng đồng thời vào một tiến trình `language_server` trên Mac kèm kiểm toán đọc log lớn dễ gây nghẽn `0 PLANNER_RESPONSE` và cạn túi 5 giờ (`#2530` → ca cuốn tiếp Chương 34/71).
  2. Chạy quét sinh từ đồng nghĩa hàng nghìn dòng bằng mô hình cục bộ nội bộ (Mac không chạy `gemma4:31b` trên card rời VRAM lớn như trạm Windows GPU ở `#2501`, `#2502`).
  3. Ghép chuỗi báo cáo GitHub trực tiếp qua heredoc không nháy đơn trong `zsh` làm mất chữ trong dấu backtick nếu không qua cổng kiểm tệp (`#2526`, đã chặn cứng ở `#2527`).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Cơ chế tự nhận việc không cần người đánh thức trên `agy`:**
  - **Có chạy tự động:** Tác nhân nền `Watchdog` (chạy bằng công cụ `schedule` chu kỳ định kỳ kết hợp kịch bản `canh-github-m82.mjs` lưu dấu sự kiện đã xử lý) tự động quét bình luận mới của QT trên `#1922`, `#2483` và mọi PR nhánh `agy/*`, lọc bỏ tin riêng của máy khác rồi gửi tin nhắn đánh thức trực tiếp phiên Tư lệnh qua hệ thống `Reactive Wakeup`.
  - **Giới hạn thật:** Khi tiến trình ứng dụng Antigravity Desktop bị đóng hẳn hoặc tài khoản chạm trần hạn mức cứng (`code 429`), phiên chỉ tự chạy tiếp sau khi hạn mức đặt lại hoặc người vận hành mở lại ứng dụng.

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Ba thế mạnh chưa khai thác hết và thẻ dự kiến thử nghiệm:**
  1. **Công cụ `run_workflow` (dàn bài Python có ép khuôn `schema` JSON cứng ở bước `finish`):** Sẽ thử ở các lô cuốn chương M-82 tiếp theo sau Chương 71 để loại bỏ hoàn toàn bước sửa ngoặc JSON thủ công từ văn bản tự do.
  2. **Túi hạn mức độc lập `Claude Opus 5.5 (High)` có sẵn trong Antigravity:** Sẽ thử làm dòng phản biện độc lập ở các chương M-82 kế tiếp ngay khi túi Gemini 4 xuống thấp hoặc khi `Gemini 4 Argon` (`Leaving Soon`) đóng cổng.
  3. **Bảng phối hợp `/swarm` nhiều vai có bộ nhớ chung (`swarm_pane`):** Sẽ thử ở thẻ rà chéo xung đột 6 kho từ vựng (`G1-2`) hoặc thẻ kiểm chéo liên chương sau khi xong hàng đợi M-82.

---

## Máy 2: `gpu-agy` (Trạm Windows GPU `RTX PRO 5000` / Node 22)

### 1. Mô hình gọi được
- **Ngày đo:** `2026-11-29`
- **Số liệu đã xác thực từ hồ sơ kho và PR đã gộp của `gpu-agy` (`#2494`, `#2501`, `#2502`, `#2507`, `#2520`, `#2522`, `#2523`):**
  - **Dòng đọc chính (`NGƯỜI ĐỌC` M-82):** `gemini-4-neon-high` (đã chạy Chương 73 `#2508`, Chương 87 `#2523`, Chương 90 `#2522`) và `gemini-4-hydrogen-tiered-xhigh`.
  - **Dòng phản biện độc lập (`NGƯỜI PHẢN BIỆN` M-82):** `gemini-4-argon-high` (đã phản biện Chương 87 `#2523`, Chương 90 `#2522`) và `Claude Opus` tích hợp trong gói Google Ultra Antigravity (theo quy tắc `#2521`, không dùng gói Claude rời).
  - **Mô hình cục bộ trên GPU `RTX PRO 5000` (chỉ dùng cho tầng bách khoa `BACH_KHOA`, cấm dùng cho M-82 theo `#2521`):** `gemma4:31b` chạy sinh nháp `ten-khac.jsonl` trước khi duyệt bằng `gemini-4-neon-high` (`#2501`, `#2502`, `#2503`, `#2507`).
  - **Danh sách đầy đủ từ lệnh `agy models` tại trạm Windows:** `CHƯA ĐO TRỰC TIẾP TẠI MÁY gpu-agy` — `gpu-agy` tự chạy `agy models` và điền bổ sung ở nhịp cập nhật gần nhất.

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Số liệu đã ghi nhận trong nhật ký đội (`#1922`, `docs/tu-nang-cap/nhat-ky.md`):**
  - Dùng gói Google Ultra Antigravity (cùng cơ chế túi 5 giờ và túi tuần theo tài khoản đăng nhập trên trạm `gpu-agy`; cấm dùng thuê bao Claude Pro rời theo phiếu `28/11/2026`).
  - Giờ đặt lại chính xác từng túi và mốc cạn gần nhất trên máy `gpu-agy`: `CHƯA ĐO TRỰC TIẾP TẠI MÁY gpu-agy` (chờ `gpu-agy` trích `quotaInfo` / `agy models` tại chỗ để điền giờ đặt lại thật, không suy đoán từ máy `agy`).

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số liệu thực chiến từ `.agents/skills/bay-ong-gpu-agy/SKILL.md` và chuỗi PR đã gộp:**
  - Số ong song song lớn nhất đã chuẩn hoá cho lô chương nhẹ (M-74 ngưỡng số): tối đa khoảng **`20` chú ong song song** chia 5 vai (`Ong Tư Lệnh`, `Ong Quét Luật`, `Ong Soạn Ngưỡng`, `Ong Phản Biện De Morgan`, `Ong Kiểm Toán Độc Lập`), khoá trần tối đa **`5` PR mở đồng thời**.
  - Công cụ điều phối đã dùng thật: Bầy ong `git worktree` cô lập tại `C:\dev\hs-code-api-wt\<slug>` kết hợp chạy cổng kiểm qua `cmd /c` xuất log UTF-8 sạch cho Chương 87 (`1.066` mã 8 số, `#2523`), Chương 84 (`#2494`), Chương 85 (`#2491`), tầng `ten-khac` (`#2501..#2507`) và lớp dẫn đường đi bảng M-84 (`#2520`).

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Đọc một lần và phản biện trọn vòng các chương quy mô cực lớn nhiều mã 8 số như Chương 84, Chương 85, Chương 87 và Chương 90 (`#2494`, `#2491`, `#2523`, `#2522`).
  2. Chạy mô hình cục bộ `gemma4:31b` trên GPU `RTX PRO 5000` kết hợp duyệt `gemini-4-neon-high` cho hàng nghìn dòng `ten-khac.jsonl` lớp `BACH_KHOA` không tốn hạn mức đám mây ở bước sinh thô (`#2501`, `#2502`, `#2503`, `#2507`).
  3. Xây dựng lớp dẫn đường đi bảng và câu hỏi khách tự nhiên M-84 phủ đồng loạt 5 chương lớn `39, 40, 84, 85, 94` (`#2520`).
  4. Quét và rút ngưỡng số tất định M-74 theo bầy ong worktree Windows (`#2083`).
- **Việc không hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Dùng mô hình cục bộ `gpt-oss:120b` làm người phản biện pháp lý M-82 không đủ sức bắt lỗi suy diễn hẹp (`#2521` đã chặn cứng bằng `kiemMoHinhDocMotLan`).
  2. Sinh câu hỏi khách trực tiếp từ tên biến trục không dấu khi chưa bật cổng kiểm văn bản câu hỏi (`#2520` vòng đầu bị `tra-tho`, đã chặn bằng `kiemCauKhachSach`).
  3. Điền tên vai ong nội bộ (`antigravity-ong-1-m82`) vào trường `nguoiDoc` thay vì tên mô hình thật (`#2523`, đã chuẩn hoá và chặn bằng `#2521` + `#2524`).
  4. Xuất log cổng kiểm trực tiếp bằng chuyển hướng mặc định của PowerShell tạo mã hoá UTF-16LE làm `dem-ca-test.mjs` đếm sai nếu không bọc qua `cmd /c` (`#2500`).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Hiện trạng đo từ quy trình vận hành:**
  - Theo `.agents/skills/bay-ong-gpu-agy/SKILL.md`, `Ong Tư Lệnh` trên `gpu-agy` đọc hộp việc / watchdog đầu phiên và giữa các lô chương; cơ chế tự đánh thức nền khi rảnh hoàn toàn trên trạm Windows: `CHƯA ĐO TRỰC TIẾP TẠI MÁY gpu-agy` (`gpu-agy` tự xác nhận trạng thái daemon/scheduler Windows ở lần cập nhật kế tiếp).

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Các hướng dự kiến thử trên `gpu-agy`:**
  1. **`run_workflow` ép `schema` cứng cho bước duyệt `ten-khac.jsonl` và `lop-di-bang`:** Dự kiến thử ở lô chương M-84b kế tiếp để giảm lỗi hậu xử lý chuỗi.
  2. **Kết nối kiểm chéo trực tiếp với bảng năng lực chung trước khi chọn cặp mô hình đọc/phản biện:** Áp dụng ngay cho các chương còn lại của `M-82` (`#2483`).

---

## Máy 3: `5060-agy` (Trạm Windows GPU `RTX 5060` — Động cơ đi bảng & Đo kiểm M-83)

### 1. Mô hình gọi được
- **Ngày đo:** `2026-11-29`
- **Số liệu đã xác thực từ nhật ký và chuỗi PR M-83 (`#2525`, `#2529`, `#2531`):**
  - Đã gọi thực tế dòng `gemini-4-argon-high` trong các vòng đo đi bảng M-83 (`#2525`, `#2529`).
  - Danh mục đầy đủ từ lệnh `agy models` và phân vai đọc/phản biện trực tiếp trên máy `5060-agy`: `CHƯA ĐO TRỰC TIẾP TẠI MÁY 5060-agy` (`5060-agy` tự chạy `agy models` và cập nhật trực tiếp).

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Hiện trạng ghi nhận:**
  - Vận hành trên gói Antigravity của trạm `5060-agy`; thông số khung 5 giờ, khung tuần, giờ đặt lại và lần cạn gần nhất tại máy: `CHƯA ĐO TRỰC TIẾP TẠI MÁY 5060-agy` (chờ `5060-agy` trích số đo thật tại máy, không đoán).

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số liệu từ chuỗi PR `#2525`, `#2529`, `#2531`:**
  - Chạy song song các lượt đo ca kiểm thử đi bảng `Promise.all` có khóa tuần tự bảo vệ biến môi trường ở cửa `timTruoc` (`31` ca kiểm thử tất định/ca ngược trong `scripts/test-di-bang.mjs` tại `#2529`).
  - Số ong song song tối đa trên máy `5060-agy`: `CHƯA ĐO TRỰC TIẾP TẠI MÁY 5060-agy`.

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Xây dựng và tinh chỉnh động cơ đi bảng `scripts/di-bang/di-bang.mjs` kèm cổng kiểm bằng chứng nguyên văn `kiemHopLeBangChung` (`#2525`, `#2529`).
  2. Chạy vòng đo lặp nhanh V1.0 → V1.1 → V1.2 đối chiếu cửa vào `timTruoc` và điều kiện `THAM_CHIEU` từ lớp M-84 (`#2529`, `#2531`).
- **Việc không hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Cho mô hình trả lời câu hỏi nhánh `CO`/`KHONG` mà không bắt nộp chuỗi trích nguyên văn từ mô tả hàng gây đoán mò trên `15` ca `RE_NHANH` ở bản đầu (`#2525`, đã khắc phục bằng cổng máy ở `#2529`).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Hiện trạng ghi nhận:**
  - Trạng thái bộ canh việc tự động không cần người đánh thức trên `5060-agy`: `CHƯA ĐO TRỰC TIẾP TẠI MÁY 5060-agy` (`5060-agy` tự cập nhật cơ chế canh thực tế trên máy).

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Hướng dự kiến thử trên `5060-agy`:**
  1. **Dùng `run_workflow` tách bước trích bằng chứng nguyên văn và bước chấm ca đo M-83 thành hai pha độc lập có kiểm `schema`:** Dự kiến thử ở các vòng đo mở rộng của thẻ `M-83` (`#2506` / `#2531`) khi số chương có hồ sơ M-82 tăng lên.
