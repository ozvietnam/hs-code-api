# Bảng Năng Lực Đội `agy` (`agy` · `gpu-agy` · `5060-agy` · `hitachi-agy`)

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
- **Phương pháp đo trực tiếp trên máy `gpu-agy` (Windows GPU `RTX PRO 5000`, Node `v22.23.5`):** Tại trạm Windows chạy bản Antigravity Desktop 2.0 không có tệp thực thi rời `agy` trong `PATH` shell; danh mục đám mây ghi nhận từ các phiên/PR đã gọi thực tế trên gói Google Ultra Antigravity của máy này, danh mục GPU cục bộ đo trực tiếp bằng `ollama list` ngày `2026-11-29`.
- **Mô hình đám mây trong gói Google Ultra Antigravity (phân vai rõ đọc / phản biện):**
  - **Dòng đọc chính (`NGƯỜI ĐỌC` M-82 / M-84):** `gemini-4-neon-high` (**mặc định đang chạy chính trên `gpu-agy`** — đã chạy Chương 73 `#2508`, Chương 87 `#2523`, Chương 90 `#2522`, M-84 `#2520`, M-84b `#2535`) và `gemini-4-hydrogen-tiered-xhigh` (dòng đọc thay thế cùng túi Gemini 4).
  - **Dòng phản biện / soát chéo độc lập (khác dòng người đọc):** `gemini-4-argon-high` (đã phản biện Chương 87 `#2523`, Chương 90 `#2522`; trên M-84b `#2535` phối hợp soát chéo khác máy cùng `5060-agy` chạy `gemini-4-argon-high`) và `Claude Opus` tích hợp sẵn trong gói Google Ultra Antigravity (dự phòng khác họ mô hình; tuyệt đối không dùng gói Claude Pro/Max rời theo phiếu `28/11/2026` trong `nhat-ky.md`).
- **10 mô hình cục bộ trên GPU `RTX PRO 5000` (đo bằng `ollama list` ngày `2026-11-29`):**
  - `gemma4:31b` (được phép sinh nháp tầng bách khoa `BACH_KHOA` `ten-khac.jsonl` trước khi duyệt bằng `gemini-4-neon-high` theo `#2501`, `#2502`, `#2503`, `#2507`), `gemma4:26b`, `gemma4-cc:latest`, `gemma3:27b`, `gpt-oss:120b`, `gpt-oss:20b`, `qwen3:30b`, `qwen3-coder-next:q4_K_M`, `qwen-cc:latest`, `bge-m3:latest`.
  - Mọi mô hình cục bộ (`gemma`, `gpt-oss`, `qwen`) **bị cấm hoàn toàn** cho đọc luật, phản biện và soát chéo M-82/M-84 bằng cổng máy `kiemMoHinhDocMotLan` (`#2521`) và `RE_MO_HINH_CAM` (`#2535`).

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Cấu trúc túi hạn mức thực tế trên `gpu-agy`:**
  - Dùng gói Google Ultra Antigravity trên Antigravity Desktop Windows với cơ chế túi 5 giờ và túi tuần dùng chung cụm Gemini 4 (không dùng thuê bao Claude Pro rời theo phiếu `28/11/2026`).
  - **Lần chạm trần thực đo gần nhất:** Sáng `2026-11-29` (khung `08:00–08:40` giờ VN) khi bung `9` tác nhân con `self` đồng thời trên `gemini-4-neon-high` cho M-84b (`#2535`), `8/9` tác nhân trả lỗi `RESOURCE_EXHAUSTED (code 429): Individual quota reached`; phiên được cấp lại hạn mức và chạy thông suốt trở lại lúc `08:44` giờ VN ngày `2026-11-29` (`oz-pr-auditor` trên `#2535` và `3` ong song song Lô 1 `90, 73, 83` chạy `0` lỗi `429`).
  - **Giới hạn đo trực tiếp tại shell:** Vì bản Antigravity Desktop Windows không gắn lệnh `agy` vào `PATH` shell, giờ đặt lại khung 5 giờ được đọc từ bảng hạn mức của giao diện Antigravity Desktop khi báo cáo thay vì truy vấn dịch vụ nội bộ không có tài liệu; quy tắc vận hành tự khoá trần `<= 3–4` tác nhân con nặng đồng thời để tránh chạm `429` sớm.

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số ong / tác nhân song song đã đo thật trên `gpu-agy`:**
  - **Chạy ổn định `0` lỗi `429` cho tác vụ đọc/nguyên tử hoá trên `gemini-4-neon-high`:** **`3–5` tác nhân con `invoke_subagent` song song** (`5` ong đọc M-82 Chương 87 `#2523`; `3` ong nguyên tử hoá M-84 Lô 1 `90, 73, 83` hoàn tất trọn bộ `1.248` điều kiện với `0` lỗi trong khoảng `7` phút) cộng `1` tác nhân kiểm toán chỉ đọc `oz-pr-auditor`.
  - **Ngưỡng nghẽn đã đo thật:** Bung **`9` tác nhân con `self` nặng trong cùng một nhịp** trên M-84b (`#2535`) gây `429 Individual quota reached` ở `8/9` ong; hạ về **`<= 3–4` ong song song mỗi nhịp** thì chạy ổn định `0` lỗi.
  - **Với lô chương nhẹ / việc nền GPU `RTX PRO 5000` (M-74 ngưỡng số, `ten-khac.jsonl`):** Bầy ong `git worktree` cô lập tại `C:\dev\hs-code-api-wt\<slug>`, chuẩn hoá tối đa `5` PR mở đồng thời.
- **Công cụ điều phối đã dùng thật:** `invoke_subagent` (`self` phân mảnh theo chương/nhóm không trùng tệp + `oz-pr-auditor` kiểm toán chỉ đọc), `git worktree` cô lập gắn `node_modules` bằng `mklink /J` trên Windows, và xuất log kiểm thử UTF-8 sạch cho `dem-ca-test.mjs` (tránh UTF-16LE mặc định của PowerShell 5.1).

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Đọc một lần và phản biện trọn vòng các chương quy mô cực lớn nhiều mã 8 số như Chương 84, Chương 85, Chương 87 và Chương 90 (`#2494`, `#2491`, `#2523`, `#2522`).
  2. Xây dựng lớp dẫn đường đi bảng (`dich.jsonl`, `cau-khach.jsonl`) và nguyên tử hoá hàng nghìn điều kiện `DU_KIEN` (`nguyen-tu.jsonl`) cho M-84 / M-84b (`#2520`, `#2535`).
  3. Chạy mô hình cục bộ `gemma4:31b` trên GPU `RTX PRO 5000` kết hợp duyệt `gemini-4-neon-high` cho hàng nghìn dòng `ten-khac.jsonl` lớp `BACH_KHOA` không tốn hạn mức đám mây ở bước sinh thô (`#2501`, `#2502`, `#2503`, `#2507`).
  4. Quét và rút ngưỡng số tất định M-74 theo bầy ong worktree Windows (`#2473`, `#2475`, `#2478`).
- **Việc không hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Dùng mô hình cục bộ `gpt-oss:120b` làm người phản biện pháp lý M-82 không đủ sức bắt lỗi suy diễn hẹp (`#2521` đã chặn cứng bằng `kiemMoHinhDocMotLan`).
  2. Bung quá `8` tác nhân con `self` nặng trong cùng một nhịp dễ kích `429 Individual quota reached` (`#2535`, đã hạ trần về `<= 3–4` ong/nhịp).
  3. Sinh câu hỏi khách trực tiếp từ tên biến trục không dấu hoặc soạn phần tử nguyên tử thiếu cổng kiểm chiều câu hỏi cho điều kiện phủ định (`#2520`, `#2535`).
  4. Điền tên vai ong nội bộ (`antigravity-ong-1-m82`) vào trường `nguoiDoc` thay vì tên mô hình thật (`#2523`, đã chuẩn hoá và chặn bằng `#2521` + `#2524`).
  5. Xuất log cổng kiểm trực tiếp bằng `Tee-Object` / chuyển hướng mặc định của PowerShell 5.1 tạo mã hoá UTF-16LE làm `dem-ca-test.mjs` đếm sai nếu không ghi UTF-8 chuẩn (`#2500`).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Cơ chế tự nhận việc nền đang chạy thực tế trên `gpu-agy`:**
  - **Có chạy tự động:** Lịch nền `schedule` (`*/15 * * * *`, `IsDaemon: true`, chạy trực tiếp trong phiên Antigravity Desktop Windows) tự quét trạng thái PR nhánh `gpu-agy/*`, nhãn `tra-tho`, lỗi CI và bình luận mới từ QT trên `#2514`, `#2506`, `#2440`, `#2483` mỗi `15` phút theo chế độ im lặng bắt buộc (chỉ trả `.` khi không có việc mới để tránh tràn ngữ cảnh, tự đánh thức và triển khai ngay khi có lệnh mới hoặc bản soát chéo mới).
  - **Giới hạn thật:** Phụ thuộc ứng dụng Antigravity Desktop đang mở và phiên còn hạn mức; khi chạm trần `429` hoặc tắt máy thì dừng chờ mở lại.

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Các hướng dự kiến thử trên `gpu-agy`:**
  1. **`run_workflow` ép `schema` JSON cứng cho bước nguyên tử hoá và duyệt `ten-khac.jsonl`:** Dự kiến thử ở lô chương M-84 và Mục 4 GPU nền (`ten-khac.jsonl`) để bỏ bước hậu xử lý chuỗi thủ công.
  2. **Tách túi `Claude Opus` tích hợp trong Antigravity làm tuyến dự phòng khi túi Gemini 4 xuống thấp:** Dự kiến thử khi cần xoay vòng hạn mức trong các lô chương lớn kế tiếp của M-84 / M-82.
  3. **Tận dụng GPU `RTX PRO 5000` (`gemma4:31b`) chạy nháp nền song song lớp `BACH_KHOA` (`ten-khac.jsonl`) trong lúc chờ `5060-agy` soát chéo M-84:** Triển khai ngay theo Mục 4 hàng đợi QT (`#2514`).

---

## Máy 3: `5060-agy` (Trạm Windows GPU `RTX 5060 Ti 16GB` — Phản biện M-82 & Động cơ đi bảng M-83)

### 1. Mô hình gọi được
- **Ngày đo:** `2026-11-29`
- **Phương pháp đo trực tiếp trên `5060-agy`:** Truy vấn `exa.language_server_pb.LanguageServerService/GetUserStatus` (tương đương danh mục `agy models` trong Antigravity Desktop 2.0 Windows; đối chiếu thực chạy qua `actual_model` trong log phiên).
- **Danh mục 27 cấu hình mô hình gọi được trên `5060-agy` (phân vai rõ đọc / phản biện):**
  - **Dòng đọc chính (`NGƯỜI ĐỌC` — chuẩn M-82 `ADR-0011`):**
    - `Gemini 4 Hydrogen (XHigh / High / Medium / Low)` (`gemini-4-hydrogen-tiered-xhigh`).
    - `Gemini 4 Neon (XHigh / High / Medium / Low)` (`gemini-4-neon-high`).
  - **Dòng phản biện độc lập & người trả lời đi bảng (`NGƯỜI PHẢN BIỆN` / `M-83`):**
    - `Gemini 4 Argon (High / Medium / Low)` — tên gọi `gemini-4-argon-high` (**dòng phản biện & đo M-83 thực chiến chính trên `5060-agy`**, đã chạy qua `#2522`, `#2523`, `#2525`, `#2529`, `#2531`, `#2539`).
    - `Gemini 4 Carbon (High / Medium / Low)` — tên gọi `gemini-4-carbon-high` (**dòng phản biện dự phòng cùng túi Gemini 4**, đã chạy phản biện Chương 73 bàn giao sang `#2508`).
    - `Claude Opus 5.5 (High / Medium / Low)` (`claude-opus-5-5-high` — dòng phản biện và đo đối chứng độc lập thuộc túi Claude tích hợp sẵn trong gói Antigravity).
  - **Nhóm điều phối / nhẹ / không dùng làm người đọc hay phản biện M-82:**
    - `Orchestrator (Neon / Carbon / Argon)`, `Gemini 3.8 Flash (High / Medium / Low)`, `Claude Sonnet 5.5 (High / Medium / Low)`, `GPT-OSS 120B (Medium)`.

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Số liệu đo trực tiếp lúc `2026-11-29T04:41Z` (`11:41 +07:00`) qua `~/.oz-station/kiem-quota.mjs` (`GetUserStatus`):**
  - **Túi 1 — Gemini 4 (20 cấu hình: `Neon`, `Carbon`, `Argon`, `Hydrogen`, `Orchestrator`, `Flash`):** còn `0,11 / 1,00` khung 5 giờ sau chuỗi đo V1.3 (`#2539`) và vòng đo V1.4 `165` ca; giờ đặt lại kế tiếp `2026-11-29T05:02:12Z` (`12:02 +07:00`). Khung tuần: giao diện `GetUserStatus` hiện chỉ xuất khung 5 giờ, chưa chạm trần khung 5 giờ hay khung tuần lần nào trong ca 28–29/11/2026.
  - **Túi 2 — Claude & GPT-OSS (7 cấu hình: `Claude Opus 5.5`, `Claude Sonnet 5.5`, `GPT-OSS 120B`):** đang đủ `1,00 / 1,00` khung 5 giờ; giờ đặt lại kế tiếp `2026-11-29T09:37:03Z` (`16:37 +07:00`). Khung tuần: giao diện `GetUserStatus` hiện chỉ xuất khung 5 giờ, chưa chạm trần khung tuần trong ca 28–29/11/2026. **Lần cạn gần nhất (khung 5 giờ):** tối `2026-11-28` đến rạng sáng `2026-11-29` khi đo đối chứng V1.0–V1.2 gặp `QUOTA_EXCEEDED` / `SILENT_IDLE` (dùng chung cả 3 mức `high/medium/low`), đã hồi đầy sáng `29/11`.
  - **Chống đứt gãy khung 5 giờ & đổi tài khoản:** Lưu sổ bàn giao sống (`HANDOFF-LIVE.md`), bộ nhớ đệm câu trả lời `.jsonl` nối tiếp (đã tích luỹ `6.088` câu trả lời Argon sạch) và bộ kiểm 2 túi cố định tại `~/.oz-station/` (độc lập mã hội thoại và tài khoản đăng nhập), gắn cùng kỹ năng cục bộ `oz-lien-tuc-5060`.

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số liệu thực chiến đã kiểm chứng trên `5060-agy`:**
  - **Số luồng hỏi song song ổn định đã chạy:** `3` đến `6` phiên hỏi đồng thời qua `ConversationService` + `Promise.all` có khóa tuần tự bảo vệ biến môi trường ở cửa `timTruoc` (đo `181` ca vàng + `54` ca khách thật ở `#2525`, `76` ca V1.1 ở `#2529`, `73` ca V1.2 ở `#2531` đạt trung bình `26,3` giây mỗi ca [và `26,2` giây mỗi ca trên `72` ca `RE_NHANH`], `73` ca V1.3 ở `#2539` và `165` ca V1.4 với `0` lỗi rớt kết nối).
  - **Điều phối đa tác nhân & cô lập kho đã dùng thật:**
    - **Bầy ong `git worktree` cô lập (đã chạy đồng thời tới `7` kho nhánh cô lập):** dùng tách riêng `3` chương phản biện M-82 (`73, 87, 90`) và các đời máy đi bảng M-83 (`V1.0` → `V1.4`), dọn gọn sau khi gộp.
    - **`invoke_subagent` (`oz-pr-auditor`):** chạy cố định ở bước kiểm toán độc lập trước mọi PR do `5060-agy` mở (`#2525`, `#2529`, `#2531`, `#2539`, `#2541`; từng bắt sống 3 lỗi nghiêm trọng ở vòng 1 `#2529` và 3 lỗi ở `#2539` trước khi mở duyệt) cũng như trước khi bàn giao nhánh phản biện M-82 sang `gpu-agy` (`#2508`, `#2522`, `#2523`).
  - **`swarm` & `run_workflow`:** chưa dùng thật trên `5060-agy` (hiện vận hành bằng `git worktree` + `invoke_subagent` + `Promise.all`).

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Phản biện độc lập khác dòng mô hình (`gemini-4-carbon-high` cho Ch.73 `#2508`; `gemini-4-argon-high` cho Ch.87 `#2523`, Ch.90 `#2522`) & soát Bảng 5 Luật cho các chương lớn cặp đôi với `gpu-agy`.
  2. Xây dựng, đo kiểm lặp nhanh và khóa cổng bằng chứng cho động cơ đi bảng `scripts/di-bang/di-bang.mjs` qua 4 đời `V1.0` → `V1.3` đạt `0` lần bị `tra-tho` trên chuỗi M-83 (`#2525`, `#2529`, `#2531`, `#2539`).
  3. Chạy vòng tự kiểm âm toàn bộ `72` ca `RE_NHANH` kèm đối chứng số câu hỏi và phân tích vết gốc từng ca sai (`#2529`, `#2531`, `#2539`).
  4. Đóng gói công cụ canh việc không tốn token AI dùng chung `.agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs` lọc chặt nguồn lệnh theo danh sách tác giả chủ kho (`#2541`, đang chờ QT duyệt lại).
- **Việc không hợp (tối đa 5 dòng, kèm PR bằng chứng):**
  1. Cho người trả lời trả `CO`/`KHONG` ở câu nhánh mà thiếu cổng máy kiểm trích nguyên văn khớp trục, từng gây `15` ca đoán mò ở V1.0 và `6` ca ở V1.1 (`#2525`, `#2529` — đã khóa cứng bằng cổng trục ở `#2531`).
  2. Gọi `timTruoc` song song trong `Promise.all` mà không có khóa tuần tự, dễ làm rò biến môi trường `HS_TIM_TRUOC` / `HS_TIM_CGCT` (`#2529` — đã bọc `voiKhoaTimTruoc` và kiểm bằng ca ngược).
  3. Để kịch bản đo sinh phiên `CreateConversation` tạm mà không có bộ bắt tín hiệu ngắt `SIGINT`/`SIGTERM` khiến sót cửa sổ nháp khi chạm trần hạn mức (`#2525`, `#2529` — đã vá trên `#2539` kèm công cụ dọn cửa sổ rác).
  4. Mở bộ canh việc chấp nhận bình luận từ mọi tài khoản hoặc đánh rơi tác giả khi lỗi mạng, tạo khe hở nghe lệnh giả (`#2541` vòng đầu bị `tra-tho`, đã sửa đóng chặt mặc định chỉ nhận chủ kho và chờ QT duyệt lại).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Cơ chế tự nhận việc đang chạy thật trên `5060-agy` (không cần người đánh thức, `0` tốn token AI):**
  - Chạy nền kịch bản bền vững `~/.oz-station/watchdog.mjs` đồng bộ từ bộ canh việc dùng chung `.agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs` (`#2541`, đang chờ QT duyệt lại): độc lập mã hội thoại và tài khoản đăng nhập, lưu mốc tại `watchdog-state.json`, quét GitHub API mỗi `90` giây ở chế độ im lặng và đóng chặt chỉ nhận lệnh từ danh sách tác giả chủ kho (`ozvietnam`).
  - Đã kiểm chứng tự đánh thức thành công liên tiếp các sự kiện thực tế ngày `29/11`: nhận chỉ đạo QT trên `#2506` / `#1922` / `#2514`, bắt nhịp `#2529` / `#2531` / `#2535` / `#2539` gộp `main` và phát hiện ngay nhãn `tra-tho` trên `#2541`.
  - **Giới hạn thật:** Cần phiên shell nền còn sống (hoặc bật lại sau khi khởi động lại Windows) và có mạng kết nối tới GitHub API; khi chạm trần hạn mức mô hình thì bộ canh vẫn chạy `0` tốn token để ghi nhận lệnh mới chờ hồi hạn mức.

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Các hướng dự kiến thử trên `5060-agy` (tối đa 3 mục):**
  1. **Dùng `run_workflow` tách pha chạy lô đo quy mô lớn và pha chấm vết lỗi có kiểm `schema` JSON cứng:** Dự kiến thử ở vòng đo bài thi khóa `1.095` ca 5 chương của `M-83` (`#2506`).
  2. **Tự động xoay vòng 2 túi hạn mức độc lập (Gemini 4 ↔ Claude Opus 5.5) dựa trên `~/.oz-station/kiem-quota.mjs` khi đo đối chứng khác họ mô hình:** Dự kiến áp dụng từ vòng đo sau V1.4 (`#2506`) và thẻ đường khách `#2517`.
  3. **Kết hợp lịch nội bộ `schedule` với `.agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs` (`#2541`) để tự tổng kết nhịp cuối tuần không tốn shell ngủ:** Dự kiến thử trong chu kỳ tổng kết Chủ nhật của thẻ `#1922`.

---

## Máy 4: `hitachi-agy` (Trạm Windows Xeon E5-2696 v4 — Lớp dẫn đường M-84 & Phản biện độc lập)

### 1. Mô hình gọi được
- **Ngày đo:** `2026-11-29`
- **Phương pháp đo trực tiếp trên `hitachi-agy` (Windows, Intel Xeon E5-2696 v4 8 nhân, 16 GB RAM, Node `v22.23.5`):** Đo đồng thời trên hai đầu của máy chủ ngôn ngữ Antigravity Desktop `v2.36.0` (do bản Desktop Windows không gắn tệp rời `agy` vào `PATH`): (1) `LanguageServerService/GetUserStatus` trả `27` cấu hình hiển thị, và (2) truy vấn danh mục mã mô hình thực nhận của `ConversationService/CreateConversation` trả `25` mã định danh.
- **Danh mục mô hình gọi được trên `hitachi-agy` (phân vai rõ đọc / phản biện):**
  - **Dòng đọc chính (`NGƯỜI ĐỌC` — chuẩn M-82 `ADR-0011` và nguyên tử hoá M-84b):**
    - `Gemini 4 Hydrogen (XHigh / High / Medium / Low)` — mã dây chuyền `gemini-4-hydrogen-tiered-xhigh`, `gemini-4-hydrogen-xhigh`, `gemini-4-hydrogen-high`.
    - `Gemini 4 Neon (XHigh / High / Medium / Low)` — mã dây chuyền `gemini-4-neon-high`.
    - `Claude Opus 5.5 (High / Medium / Low)` — mã `claude-opus-5-5-high` tích hợp sẵn trong gói Google Ultra Antigravity (**chạy trực tiếp trong phiên chính và `invoke_subagent` nội bộ**; không dùng gói Claude Code rời bên ngoài).
  - **Dòng phản biện & soát chéo độc lập (`NGƯỜI PHẢN BIỆN` — khác dòng với người đọc):**
    - `Gemini 4 Argon (High / Medium / Low)` — mã dây chuyền `gemini-4-argon-high`.
    - `Gemini 4 Carbon (High / Medium / Low)` — mã dây chuyền `gemini-4-carbon-high` (đang dùng điều phối phiên chính và tác nhân kiểm toán độc lập `oz-pr-auditor`).
    - `Claude Opus 5.5 (High)` — dùng phản biện chéo khác họ mô hình trong phiên nội bộ; **lưu ý thực đo tại `#2506`:** khi gọi từ kịch bản ngoài qua `ConversationService/CreateConversation`, máy chủ nhận `HTTP 200` nhưng dừng `SILENT_IDLE` ngay sau `USER_INPUT`.
  - **Nhóm điều phối / tác vụ phụ (không dùng làm người đọc hay phản biện M-82/M-84):**
    - `Orchestrator (Neon / Carbon / Argon)`, `Claude Sonnet 5.5 (High / Medium / Low)` (`claude-sonnet-5-5-high`), `Gemini 3.8 Flash (High / Medium / Low)` (`gemini-3.8-flash-high`), `gemini-3.5-flash-lite`, `GPT-OSS 120B (Medium)` (bị chặn khỏi M-82/M-84 bằng cổng máy `#2521` và `#2535`).

### 2. Hạn mức
- **Ngày đo:** `2026-11-29`
- **Số liệu đo trực tiếp qua `~/.oz-station/kiem-quota.mjs` (`GetUserStatus`) trên `hitachi-agy` (2 túi độc lập):**
  - **Túi 1 — Cụm Gemini 4 (`20` cấu hình: `Neon`, `Carbon`, `Argon`, `Hydrogen`, `Orchestrator`, `Flash`):**
    - Khung 5 giờ sáng `2026-11-29` lúc `09:34 +07:00`: còn `487/1.000` phần túi, đặt lại lúc `2026-11-29 11:43:19 +07:00`.
    - Khung tuần đo lúc `12:56 +07:00` (sau khi khung 5 giờ đầu đã đặt lại): hiển thị trần tuần còn `117/1.000` phần túi, giờ đặt lại khung tuần: `2026-12-03 14:02:12 +07:00`. Lần cạn gần nhất: chưa chạm lỗi `429` lần nào kể từ khi đưa máy vào đội ngày `2026-11-29`.
  - **Túi 2 — Cụm Claude tích hợp sẵn trong Antigravity (`6` cấu hình: `Claude Opus 5.5`, `Claude Sonnet 5.5`):**
    - Khung 5 giờ đo lúc `12:56 +07:00`: tách biệt hoàn toàn với Túi 1, còn đủ `1.000/1.000` phần túi, giờ đặt lại khung 5 giờ kế tiếp: `2026-11-29 17:55:00 +07:00`.
    - Khung tuần & lần cạn gần nhất: chưa cạn hạn mức trên phiên nội bộ; riêng đường gọi ngoài `ConversationService/CreateConversation` bị ngắt `SILENT_IDLE` ở ca đầu tiên khi thử đo V1.3 (`#2506`).

### 3. Bề rộng đã chạy được
- **Ngày đo:** `2026-11-29`
- **Số luồng / tác nhân song song đã chạy ổn định trên `hitachi-agy`:**
  - Đã chạy ổn định đồng thời **`3` `git worktree` cô lập** tại `hs-code-api-wt/<slug>` (gắn `node_modules` qua `mklink /J`) kết hợp `1` tác nhân kiểm toán chỉ đọc `invoke_subagent` (`oz-pr-auditor`) và các tiến trình kiểm cổng song song xuất log UTF-8 sạch (`0` lỗi rớt lượt hay xung đột tệp trên `#2537`, `#2506`).
  - Các công cụ `/swarm` và `run_workflow` chưa dùng thực chiến trên máy này ở ca đầu tiên (hiện điều phối bằng `git worktree` cô lập + `invoke_subagent` + kịch bản Node tất định).

### 4. Việc hợp và việc không hợp
- **Ngày đo:** `2026-11-29`
- **Việc hợp (tối đa 5 dòng, kèm PR/thẻ bằng chứng):**
  1. Dựng lớp dẫn đường đi bảng (`dich.jsonl`, `cau-khach.jsonl`) và kiểm soát thủ công câu hỏi khách theo chuẩn `ADR-0012` (`#2554`, `#2537`, `#2514`).
  2. Chẩn đoán thực nghiệm giao thức máy chủ ngôn ngữ Antigravity trên Windows và kiểm chứng độc lập các cổng cốt lõi toàn kho (`#2506`, `#1922`).
  3. Vận hành trạm canh việc nền không tốn token AI dùng lại `canh-viec.mjs` chuẩn toàn đội kèm sổ bàn giao sống xuyên ca (`#2537`, `#2541`).
- **Việc không hợp (tối đa 5 dòng, kèm PR/thẻ bằng chứng):**
  1. Mô hình họ Claude (`claude-opus-5-5-high`) trong gói báo còn đủ hạn mức (`1.000/1.000`) nhưng gọi tự động qua `ConversationService/CreateConversation` thì dừng im lặng (`SILENT_IDLE`), đạt `0` trên `73` ca (ngày đo `2026-11-29`); chỉ dùng được trực tiếp trong phiên chính hoặc `subagent` (`#2506`, `#2537`).
  2. Chạy bộ cài `.msi` cấp toàn máy qua `winget` trong phiên điều khiển từ xa gây treo chờ hộp thoại quyền quản trị hoặc giải nén bằng `Expand-Archive` chậm trên Windows PowerShell 5.1 (`#2537`).
  3. Phó mặc hoàn toàn cho `kiemCauKhachSach` hiện tại mà không đọc mắt câu khách vì cổng máy mới quét `cau`, chưa chặn mã `snake_case` lọt vào `luaChon[].nhan` (`#2554`, `#2537`, `#2520`).

### 5. Bộ canh việc
- **Ngày đo:** `2026-11-29`
- **Cơ chế tự nhận việc không cần người đánh thức trên `hitachi-agy` (`0` tốn token AI):**
  - Chạy nền `~/.oz-station/watchdog.mjs` gọi trực tiếp bộ canh dùng chung `.agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy` (`#2541`): đóng chặt chỉ nhận lệnh từ tài khoản chủ kho (`ozvietnam`), quét mỗi `75` giây trên nhãn `giao:hitachi-agy`, nhãn `tra-tho` của PR `hitachi-agy/*`, các nhánh soát chéo `*m-84*,*nguyen-tu*` và các thẻ điều phối (`#1922`, `#2483`, `#2506`, `#2514`, `#2537`).
  - Đã kiểm chứng thực tế ngày `2026-11-29`: tự phát hiện và đánh thức phiên nhận thẻ `#2537` qua `Reactive Wakeup` ngay trong vòng quét đầu tiên sau khi QT giao việc (`0` tiêu hao token khi ngủ chờ).
  - **Giới hạn thật:** Cần ứng dụng Antigravity Desktop đang mở trên máy Windows và kết nối mạng tới GitHub API thông suốt; khi đổi tài khoản hoặc khởi động lại ứng dụng, gói luật cục bộ `oz-station-hitachi` tự nhắc phiên mới đọc `HANDOFF-LIVE.md` và bật lại `watchdog.mjs`.

### 6. Thế mạnh của Antigravity chưa dùng tới
- **Ngày đo:** `2026-11-29`
- **Các hướng dự kiến khai thác trên `hitachi-agy` (tối đa 3 mục):**
  1. **Xoay sang túi `Claude Opus 5.5 (High)` (`1.000/1.000`) ngay trong phiên nội bộ / `invoke_subagent` khi túi tuần Gemini 4 xuống thấp:** Áp dụng ngay cho bước nguyên tử hoá điều kiện Việc 3 thẻ `#2537`.
  2. **Khai thác máy chủ MCP `codegraph` (đã lập chỉ mục `32.189` nút và `92.742` cạnh của `hs-code-api`):** Dùng tra vết hàm và phụ thuộc chéo khi nâng cấp cổng kiểm máy lớp dẫn đường, sẽ thử ở thẻ `#2537`.
  3. **Dùng `run_workflow` ép `schema` JSON cứng cho dây chuyền nguyên tử hoá và soát lỗi lớp dẫn đường:** Sẽ thử nghiệm ở các chương tiếp theo (`56, 71, 48`) trên `#2537`.
