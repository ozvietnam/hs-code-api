# Lộ trình hs-code-api

Tệp này là bản đồ tiến độ của repo: đang ở đâu, đi về đâu, việc kế là gì. Cập nhật cuối mỗi phiên lớn. Việc đang dở ghi ở [`activeContext.md`](activeContext.md); quyết định ở [`decisions/`](decisions/).

## Mục tiêu

Repo **số hoá luật phân loại HS thành dữ liệu** để LLM đọc, đối chiếu và suy luận theo luật ([ADR-0005](decisions/0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md)). Repo không làm thay LLM việc chọn mã. Trình tự pháp lý theo [ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md).

Kết quả cuối cho mỗi mã 8 số chỉ có ba ô:
- **ĐÚNG**: có câu luật dẫn ở từng bậc 4 → 6 → 8;
- **SAI**: có câu luật bị vi phạm;
- **CHƯA ĐỦ DỮ KIỆN**: nêu rõ phải hỏi khách điều gì.

## Cách làm nền: "đọc một lần" ([ADR-0011](decisions/0011-doc-mot-lan-tu-chuong-xuong-8-so.md), M-82) & Móng v2 đa hướng ([ADR-0013](ke-hoach-mong-v2.md), M-88)

- **Đọc một lần (`M-82`):** Mô hình mạnh đọc trọn gói luật một lần từ chương (2 số) xuống 4, 6, 8 số; mô hình mạnh khác dòng phản biện một vòng các điểm mơ hồ kèm soát theo 5 luật đọc (skill [`.agents/skills/doc-mot-lan`](../.agents/skills/doc-mot-lan/)). Máy chỉ kiểm câu trích có thật và vân tay gói (`node scripts/ho-so-ma/doc-mot-lan.mjs --kiem --chuong <XX>`).
- **Thực thể & từ điển tên thị trường (`M-88`):** Mỗi dòng 8 số, chú giải, WCO và tên thị trường (2 bộ giải độc lập + trọng tài cho tên lệch + câu hỏi cho tên thiếu dữ kiện) được đóng thành thực thể ghim toạ độ câu luật tại `data/thuc-the/<chương>.jsonl`.
- Đo **đúng/sai** trên nhóm có bảng vàng, báo dạng "dùng N lần thì mấy lần sai". Không dùng phần trăm.
- Dữ liệu Móng mới ghi tách biệt, **chỉ nối vào đường khách sau cờ chạy bóng và kiểm chứng thực tế** theo Luật `L1`–`L11`.

## Tiến độ Móng toàn kho (cập nhật 04/12/2026 — `origin/main` `d39040ffd`)

| Hạng mục Móng | Phạm vi phủ trên `main` | Chi tiết số lượng đã kiểm máy | Cổng kiểm / PR tiêu biểu |
|---|---|---|---|
| **Hồ sơ đọc một lần (`M-82`)** | **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO) | `1.228` nhóm 4 số · `3.745` điểm mơ hồ · `83` tệp `ten-khac.jsonl` · `0` lỗi `--kiem` | `test-doc-mot-lan-toan-kho.mjs` (#2676, #2677, #2681, #2682) |
| **Thực thể Móng v2 (`M-88`)** | **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO) | **`11.414 / 11.414` dòng 8 số** có đúng 1 thực thể nút (riêng `457` dòng ưu đãi quốc gia `Chương 98` nằm ngoài 96 chương; tổng biểu `11.871` dòng) · tổng `23.018` thực thể | `test-tri-thuc-thuc-the.mjs` (#2679, #2680, #2683, #2685) |
| **Từ điển tên thị trường (`M-88` bước 6c)** | **`41 / 96` chương** (`15, 19, 20, 24, 39, 40, 42, 44, 48, 49, 52–67, 71–74, 76, 80–85, 87, 90, 94, 96`) | `5.487` thực thể tên thị trường trong `data/thuc-the/` (`2.585` đồng thuận 2 bộ giải · `672` qua trọng tài · `2.230` thực thể cần hỏi khách từ `2.231` mục nguồn); còn `55 / 96` chương đang đi tiếp | Trọn Nhóm A (#2637, #2642, #2675, #2679, #2683), Lô B1 (#2686), Lô C1 (#2672) |
| **Hạ tầng CI & An toàn biên Pha 0** | Toàn kho (`test-all.yml`, `api/`, `lib/`) | Chia `8` lát CI song song dưới `20` phút (~`14` phút thay vì `98` phút); khóa cổng `GIAI_CHONG.cap` (#2585); khóa múi giờ Việt Nam `31/12/2026`, `private, no-store` khi có `Authorization` và `Cache-Tag` công khai | #2673, #2678, #2684, #2674 (`d39040ffd`) |

### Đối chứng chất lượng trên các nhóm bảng vàng mở đường

| Chương | Nhóm chấm với vàng | Lần đọc đầu | Sau phản biện & sửa | PR mở đường |
|---|---|---|---|---|
| 39 Plastic | 39.26 | 29 lần → 3 sai | 0 sai | #2489 |
| 40 Cao su | 40.16 | 38 lần → 2 sai | 0 sai | #2484, #2490 |
| 85 Máy điện | 85.16 | **65 lần → 0 sai** | sửa thêm 6 điểm mơ hồ | #2491, #2492 |
| 94 Nội thất, đèn | 94.05 | 41 lần → 0 sai | 104/105 điều kiện | #2486 |
| 84 Máy móc | 84.71 | 47 lần → 5 sai | đã phản biện & gộp đủ 86/86 nhóm | #2494 |

So với cách làm M-81 cũ ở vòng thử 2b: 12/191 ca ra mã sai (khoảng 16 lần dùng có 1 lần sai). Nhóm 85.16 trước sai 8/65, sang đọc một lần còn 0/65.

**Tài liệu đi kèm:**
- Sổ tay [vì sao hay tra sai](so-tay-tra-sai/), có nguồn câu hỏi thật của khách.
- [Sổ tay phương pháp và tổng quan nghiên cứu](nghien-cuu/).
- Sổ tay vận hành khiên đệm biên Cloudflare Pha 1: [`van-hanh/pha-1-cloudflare-cache-rule.md`](van-hanh/pha-1-cloudflare-cache-rule.md) và phiếu quản trị server [`viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md).

## Mốc tiếp theo

| Mốc | Nội dung | Trạng thái & điều kiện xong |
|---|---|---|
| M1 & M5 | Đọc một lần (`M-82`) + Thực thể nút dòng 8 số (`M-88`) cho toàn bộ `96 / 96` chương HS tiêu chuẩn (`01..97` trừ `77`) | **ĐÃ XONG (04/12/2026):** `96/96` chương xanh cổng `--kiem` và phủ khít `11.414/11.414` dòng 8 số |
| M2 | Mở rộng từ điển tên thị trường 2 bộ giải + trọng tài cho `55 / 96` chương còn lại (`#2601` Nhóm B, `#2602` Nhóm C và các lô Studio 4) | Đã xong `41/96` chương; mỗi lô qua đủ `test-tri-thuc-thuc-the.mjs` (0 lệch toạ độ trích dẫn) |
| M2b | Đo `/tro-ly` và chạy bóng nhóm `39.26` qua 3 công cụ Cổng (`tim_ma_hs`, `goi_bac`, `kiem_vet` sau cờ `TIM_MA_TRI_THUC`, `ozplugin#646`) | MiniMax 3.1 Flash đi ca móng tay giả: 0 câu hỏi, kiểm vết đạt, gói mỗi bậc tối đa `8 KB` |
| M2c | **Pha 1 — Khiên đệm biên Cloudflare + đường tắt nội bộ** | Đã xong Pha 0 (`#2674`) và đóng gói `scripts/cloudflare-purge-tag.mjs` + phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md); chờ quản trị server bật Cache Rule & xác nhận checklist `HIT` / `BYPASS` |
| M2d | **Pha 2 — Ảnh chụp bất biến `hs-pack@v2`** (`SQLite` chỉ-đọc mở trực tiếp trên máy chủ nhà + gói nút tĩnh tối đa `8 KB` + dời vector `.e5.json` khỏi Git) | Khởi động tức thì, khớp mã băm `sha256` toạ độ câu luật gốc, kẹp trần hiệu lực thời gian qua nửa đêm giờ Việt Nam |
| M3 | **Pha 3 — Nối dữ liệu mới & Thang leo mô hình sau cờ `L1` (`shadow`)** | Mô hình nhỏ đi trước + cổng chặn tất định `L11` (`kiem-truoc-chot` + tiền lệ `TB-TCHQ`) + mô hình mạnh thẩm định ca khó; so trên câu hỏi thật qua Cổng thật, 0 lần sai ở nhóm bật |
| M4 | Bật thật cuốn chiếu theo từng nhóm / chương đã đạt chạy bóng | — |

## Thợ và phân công hiện tại

- **mac-agy** (Mac): hoàn tất thẻ `#2600` (Nhóm A) và `#2604` (bước 1–2 lô Studio 4), khóa Pha 0 (`#2674`), chia 8 lát CI (`#2673`), đóng gói Pha 1 Cloudflare và chuyển sang dựng trình biên dịch `hs-pack@v2` (Pha 2).
- **gpu-agy** & **5060-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2601` (Nhóm B — sau khi đã gộp Lô B1 `#2686`).
- **hitachi-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2602` (Nhóm C — sau khi đã gộp Lô C1 `#2672`).
- **Quản trị server**: thực thi phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md) để bật `Cloudflare Cache Rule` Pha 1 và nối `scripts/cloudflare-purge-tag.mjs` vào `deploy-safe.sh`.
