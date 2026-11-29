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
  1. Dồn quá `8` luồng gọi mô hình nặng đồng thời vào một tiến trình `language_server` trên Mac kèm kiểm toán đọc log lớn dễ gây nghẽn `0 PLANNER_RESPONSE` và cạn túi 5 giờ (`#2530`, `#2533`).
  2. Sửa bộ dựng gói đọc bổ sung câu định nghĩa cùng Phần nhưng chưa gắn cổng kiểm toàn kho làm lệch `vanTayGoi` trên các chương đã gộp (`#2512`, `#2524`).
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
  4. Quét và rút ngưỡng số tất định M-74 theo bầy ong worktree Windows (`#2473`, `#2475`, `#2478`).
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

## Máy 3: `5060-agy` (Trạm Windows GPU `RTX 5060 Ti 16GB` — Phản biện M-82 & Động cơ đi bảng M-83)

### 1. Mô hình gọi được
- **Ngày đo:** `2026-11-29`
- **Phương pháp đo trực tiếp trên `5060-agy`:** Truy vấn `exa.language_server_pb.LanguageServerService/GetUserStatus` (tương đương danh mục `agy models` trong Antigravity Desktop 2.0 Windows; xác thực thực chạy qua `actual_model` trong log phiên).
- **Danh mục 27 cấu hình mô hình gọi được trên `5060-agy` (phân vai rõ đọc / phản biện):**
  - **Dòng đọc chính (`NGƯỜI ĐỌC` — chuẩn M-82 `ADR-0011`):**
    - `Gemini 4 Hydrogen (XHigh / High / Medium / Low)` (`gemini-4-hydrogen-tiered-xhigh`).
    - `Gemini 4 Neon (XHigh / High / Medium / Low)` (`gemini-4-neon-high`).
  - **Dòng phản biện độc lập & người trả lời đi bảng (`NGƯỜI PHẢN BIỆN` / `M-83`):**
    - `Gemini 4 Argon (High / Medium / Low)` — tên gọi `gemini-4-argon-high` (**dòng phản biện & đo M-83 thực chiến chính trên `5060-agy`**, đã chạy qua `#2508`, `#2522`, `#2523`, `#2525`, `#2529`, `#2531`).
    - `Gemini 4 Carbon (High / Medium / Low)` (`gemini-4-carbon-high` — dòng phản biện dự phòng cùng túi Gemini 4).
    - `Claude Opus 5.5 (High / Medium / Low)` (`claude-opus-5-5-high` — dòng phản biện / đo đối chứng độc lập thuộc túi Claude trong gói Google Ultra Antigravity).
  - **Nhóm điều phối / nhẹ / không dùng làm người đọc hay phản biện M-82:**
    - `Orchestrator (Neon / Carbon / Argon)`, `Gemini 3.8 Flash (High / Medium / Low)`, `Claude Sonnet 5.5 (High / Medium / Low)`, `GPT-OSS 120B (Medium)`.

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Số liệu đo trực tiếp lúc `2026-11-29T01:58Z` (`08:58 +07:00`) qua `C:\Users\OZVN\.oz-station\kiem-quota.mjs` (`GetUserStatus`):**
  - **Túi 1 — Gemini 4 (20 cấu hình: `Neon`, `Carbon`, `Argon`, `Hydrogen`, `Orchestrator`, `Flash`):** còn `0,83 / 1,00` khung 5 giờ; giờ đặt lại kế tiếp `2026-11-29T05:02:12Z` (`12:02 +07:00`). Chưa cạn lần nào trong ca đêm 28–29/11.
  - **Túi 2 — Claude & GPT-OSS (7 cấu hình: `Claude Opus 5.5`, `Claude Sonnet 5.5`, `GPT-OSS 120B`):** vừa đặt lại đủ `1,00 / 1,00` khung 5 giờ; giờ đặt lại kế tiếp `2026-11-29T06:56:26Z` (`13:56 +07:00`). **Lần cạn gần nhất:** tối `2026-11-28` đến rạng sáng `2026-11-29` (khi đo đối chứng V1.0–V1.2 gặp `QUOTA_EXCEEDED` / `SILENT_IDLE` dùng chung cả 3 mức `high/medium/low`, đã hồi đầy lúc sáng 29/11).
  - **Chống đứt gãy khung 5 giờ & đổi tài khoản:** Lưu sổ bàn giao sống (`HANDOFF-LIVE.md` + `state.json`), bộ nhớ đệm nối tiếp `.jsonl` và công cụ kiểm 2 túi cố định tại `C:\Users\OZVN\.oz-station\` (ngoài mã hội thoại), gắn cùng kỹ năng cục bộ `oz-lien-tuc-5060` để đổi tài khoản nối tiếp ngay từ dòng kế tiếp mà không mất công đã chạy.

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số liệu thực chiến đã kiểm chứng trên `5060-agy`:**
  - **Số luồng hỏi song song ổn định đã chạy:** `6` phiên hỏi đồng thời qua `ConversationService` + `Promise.all` có khóa tuần tự bảo vệ biến môi trường ở cửa `timTruoc` (đo trọn 181 ca vàng + 20 ca khách thật ở `#2525`, 76 ca V1.1 ở `#2529`, 73 ca V1.2 ở `#2531`; đạt tốc độ trung bình `26,2` giây mỗi ca ở V1.2).
  - **Điều phối đa tác nhân & cô lập kho đã dùng thật:**
    - **Bầy ong `git worktree` cô lập (đã chạy đồng thời tới `7` kho nhánh cô lập):** dùng tách riêng 3 chương phản biện M-82 (`73, 87, 90`) và 4 đời máy đi bảng M-83 (`V1.0` → `V1.3`), dọn gọn sau khi gộp.
    - **`invoke_subagent` (`oz-pr-auditor`):** dùng cố định ở bước kiểm toán độc lập trước mọi đợt bàn giao và mở PR (`#2508`, `#2522`, `#2523`, `#2525`, `#2529`, `#2531`; từng bắt sống 3 lỗi nghiêm trọng ở vòng 1 `#2529` giúp sửa sạch trước khi nộp).
  - **`swarm` & `run_workflow`:** chưa dùng thật trên `5060-agy` (mới dùng `worktree` + `invoke_subagent` + `Promise.all`).

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Phản biện độc lập khác dòng mô hình (`gemini-4-argon-high`) & soát Bảng 5 Luật cho các chương lớn (`73, 87, 90`) làm cặp đôi với `gpu-agy` (`#2508`, `#2522`, `#2523`).
  2. Xây dựng, đo kiểm lặp nhanh và khóa cổng bằng chứng cho động cơ đi bảng `scripts/di-bang/di-bang.mjs` qua 3 đời V1.0 → V1.1 → V1.2 đạt 0 lần bị `tra-tho` (`#2525`, `#2529`, `#2531`).
  3. Chạy vòng tự kiểm âm toàn bộ 72 ca `RE_NHANH` kèm đối chứng số câu hỏi và phân tích vết gốc từng ca sai (`#2529`, `#2531`).
- **Việc không hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Cho người trả lời trả `CO`/`KHONG` ở câu nhánh mà thiếu cổng máy kiểm trích nguyên văn khớp trục, từng gây 15 ca đoán mò ở V1.0 và 6 ca ở V1.1 (`#2525`, `#2529` — đã vá bằng cổng trục ở `#2531`).
  2. Gọi `timTruoc` song song trong `Promise.all` mà không có khóa tuần tự, dễ làm rò biến môi trường `HS_TIM_TRUOC` / `HS_TIM_CGCT` (`#2529` — đã bọc `voiKhoaTimTruoc` và kiểm bằng ca ngược).
  3. Để kịch bản đo sinh phiên `CreateConversation` tạm mà không có bộ bắt tín hiệu ngắt `SIGINT`/`SIGTERM` khiến sót thẻ nháp trên thanh hội thoại khi chạm trần hạn mức (`#2525`, `#2529` — đã vá trên nhánh V1.3 và công cụ `don-cua-so-rac.mjs`).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Cơ chế tự nhận việc đang chạy thật trên `5060-agy` (không cần người đánh thức, 0 tốn token AI):**
  - Chạy nền kịch bản bền vững `C:\Users\OZVN\.oz-station\watchdog.mjs` (độc lập mã hội thoại và tài khoản đăng nhập, lưu mốc tại `watchdog-state.json`, quét GitHub API + `git ls-remote` mỗi `90` giây).
  - Đã kiểm chứng tự đánh thức thành công liên tiếp 3 sự kiện thực tế sáng `29/11`: QT cập nhật `#2529`, `#2529` gộp `main` (tự `rebase` và mở duyệt `#2531`), `#2531` gộp `main`, và `gpu-agy` vừa đẩy `origin/gpu-agy/m-84b-nguyen-tu` (`0f4c5193f`).
  - Các tín hiệu giám sát: bình luận mới trên `#1922`, `#2506`, `#2514`, `#2517`, `#2493`, `#2440`; thẻ mở `giao:5060-agy`; mọi `PR` `5060-agy/*` (`tra-tho`, nhận xét, gộp/đóng); và commit/PR mới trên nhánh `m-84b`.

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Các hướng dự kiến thử trên `5060-agy` (tối đa 3 mục):**
  1. **Dùng `run_workflow` tách pha soát chéo `M-84b` (kiểm đảo chiều cực tính `phu` & chuỗi `trich`) và pha chạy đo đối chứng 2 mô hình (`gemini-4-argon-high` + `claude-opus-5-5-high`):** Dự kiến thử ngay ở thẻ `M-84b` (`#2514`) và `M-83 V1.3` (`#2506`).
  2. **Kết hợp 2 túi hạn mức độc lập tự động chuyển làn (Gemini 4 ↔ Claude Opus 5.5) qua `kiem-quota.mjs` trước mỗi lô dài:** Dự kiến áp dụng từ vòng đo V1.3 (`#2506`) và thẻ đường khách `#2517`.
  3. **Dùng `schedule` (hẹn giờ nội bộ không tốn shell ngủ) kết hợp `watchdog.mjs` để nối nhịp bàn giao dài và báo cáo tự động cuối tuần:** Dự kiến thử trong chu kỳ tổng kết Chủ nhật của thẻ `#1922`.
