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
| M2b | Đo `/tro-ly` và chạy bóng nhóm `39.26` qua 3 công cụ Cổng (`tim_ma_hs`, `goi_bac`, `kiem_vet` sau cờ `TIM_MA_TRI_THUC`, `ozplugin#646`) | Đã gộp `ozplugin#646` (30/11) và kịch bản C1 `#2716` (05/12). **Còn nợ:** đặt `TIM_MA_TRI_THUC=shadow` 3 ngày theo danh sách kiểm ở [`mong-v2/bao-cao-chay-bong-3926-c1.md`](mong-v2/bao-cao-chay-bong-3926-c1.md) mục 4, rồi đo `/tro-ly`. Điều kiện xong: MiniMax 3.1 Flash đi ca móng tay giả: 0 câu hỏi, kiểm vết đạt, gói mỗi bậc tối đa `8 KB` |
| M2c | **Pha 1 — Khiên đệm biên Cloudflare + đường tắt nội bộ** | Đã xong Pha 0 (`#2674`) và đóng gói `scripts/cloudflare-purge-tag.mjs` + phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md); chờ quản trị server bật Cache Rule & xác nhận checklist `HIT` / `BYPASS` |
| M2d | **Pha 2 — Ảnh chụp bất biến `hs-pack@v2`** (`SQLite` chỉ-đọc mở trực tiếp trên máy chủ nhà + gói nút tĩnh tối đa `8 KB` + dời vector `.e5.json` khỏi Git) | Khởi động tức thì, khớp mã băm `sha256` toạ độ câu luật gốc, kẹp trần hiệu lực thời gian qua nửa đêm giờ Việt Nam |
| M3 | **Pha 3 — Nối dữ liệu mới & Thang leo mô hình sau cờ `L1` (`shadow`)** | Mô hình nhỏ đi trước + cổng chặn tất định `L11` (`kiem-truoc-chot` + tiền lệ `TB-TCHQ`) + mô hình mạnh thẩm định ca khó; so trên câu hỏi thật qua Cổng thật, 0 lần sai ở nhóm bật |
| M4 | Bật thật cuốn chiếu theo từng nhóm / chương đã đạt chạy bóng | — |

## Kế hoạch hành động: đưa Móng v2 ra đường ERP (lập 06/12/2026)

Phạm vi: mốc **M2b → M3 → M4** ở bảng trên, áp cho đường ERP (`POST /api/classify`). Căn cứ: [ADR-0013](decisions/0013-mong-v2-da-huong.md) điều 1, 4, 5 và [`ke-hoach-mong-v2.md`](ke-hoach-mong-v2.md) mục 3, 6, 8. Kế hoạch này **không thêm quyết định mới**; nó chỉ xếp thứ tự việc để thứ đã xây được nối vào đường khách.

### Điểm xuất phát (đo 06/12 trên `origin/main` `d28b1f071`, tất định, không gọi mô hình)

- Đường ERP đang chạy động cơ cũ (`HS_CLASSIFY_ENGINE=loop`). Nó **không gọi cửa nào** của Móng v2. Nhóm ứng viên lấy từ `lib/tim-truoc.js` (tờ khai, TB-TCHQ, từ điển cũ), tức hướng F đang làm cửa chính; ADR-0013 chỉ cho F đối chiếu ở cuối, và kế hoạch Móng v2 mục 8 ghi bỏ "xếp hạng theo tờ khai" khỏi đường khách.
- Lô ERP 05–06/12 có 1.386 dòng hàng, 67 dòng bị gắn "cần chuyên gia". Giám đốc ERP soát tay 67 dòng: 31 báo động giả · 10 mã cũ đúng, máy sai · 6 máy đúng · 11 cả hai chưa đúng · 9 cần hải quan chốt (hồ sơ ở repo `erp-xnk`, `docs/qa/2026-12-06-hs-67-ca-can-chuyen-gia.md`).
- Đưa 67 tên hàng đó qua cửa A (`lib/tri-thuc/cua-vao-cong.js` → `timTriThuc`):

  | Phép đếm | Số dòng |
  |---|---|
  | Tên hàng ERP gửi sang bằng tiếng Trung | 56 / 67 |
  | Cửa A không trả gì | 54 / 67 |
  | Tên tiếng Việt: cửa A có nhóm 4 số đúng | 9 / 11 |
  | Cửa A tự kết luận | 2 (đúng 2, sai 0) |
  | 19 dòng đang sai có tên tiếng Trung, dịch sát sang tiếng Việt rồi hỏi lại: cửa A có nhóm 4 số đúng | 13 / 19 (kết luận 0, sai 0, 6 dòng không trả gì) |

  Bản dịch ở dòng cuối do người soát tự làm, nên con số đó chỉ là gợi ý hướng, chưa phải số nghiệm thu.
- **Điểm lõi:** đường ERP thiếu hướng E (hiểu hàng: từ tên tiếng Trung, model, tên thương mại ra tên hàng theo bản chất bằng tiếng Việt) đứng trước hướng A. Động cơ cũ đã có bước hiểu hàng ở vòng 1 (trường `queryUnderstanding`, xem [`erp-tich-hop-hs.md`](erp-tich-hop-hs.md) mục 2); kết quả bước đó chưa được đưa vào cửa A.

### Các bước (làm lần lượt, bước sau chỉ mở khi bước trước đạt cổng)

| Bước | Mốc | Việc | Tài sản đã có, dùng lại | Cổng xong |
|---|---|---|---|---|
| H1 | M2b | Đặt `TIM_MA_TRI_THUC=shadow` trên Cổng 3 ngày; đo `/tro-ly` bằng MiniMax 3.1 Flash | `ozplugin#646`, kịch bản `scripts/test-chay-bong-3926-c1.mjs`, danh sách kiểm C1 mục 4 | Điều kiện xong của M2b ở bảng mốc |
| H2 | M3 | **Một ca ERP thật đi trọn bằng tay** qua ba cửa, chưa viết mã: "Van điện từ 6V" (động cơ cũ ra dòng van săm xe `8481.80.11`; giám đốc ERP soát ra `8481.80.99`). Trình tự: E → A (`/api/search?che_do=tri_thuc`) → B bậc 4, 6, 8 (`/api/goi-bac`, các dòng cùng cấp đặt cạnh nhau) → `/api/kiem-vet`. Ghi vết từng bậc vào `docs/mui-khoan/` | ba cửa đang chạy trên máy thật; mẫu vết ở [`mui-khoan/3926.md`](mui-khoan/3926.md) | Nhìn tận mắt từng bậc: bậc nào thiếu câu luật, thiếu dữ kiện hay thiếu tên thì ghi đúng chỗ đó. Ra một điểm lõi, không ra danh sách việc |
| H3 | M3 | Nối E → A trên `/api/classify` sau cờ mặc định tắt, chế độ bóng (ghi song song, khách vẫn nhận bản cũ; Luật `L1`, `L5`). Câu hỏi đưa vào `timTriThuc` lấy từ kết quả hiểu hàng đang có, không viết bước dịch mới | `queryUnderstanding` của vòng 1; `timTriThuc`; khuôn chạy bóng của `ozplugin` (`bong-tri-thuc.ts`) | Trên 67 dòng và trên lô ERP thật: đếm số dòng cửa A có nhóm đúng; **kết luận sai = 0** |
| H4 | M3 | Đi bậc 4 → 6 → 8 theo ADR-0013 điều 5: mỗi bậc một gói tối đa `8 KB` gồm các dòng cùng cấp đặt cạnh nhau kèm câu phân biệt và câu loại trừ (`goiBac({ ungVien: [...] })`), MiniMax 3.1 Flash chọn, `kiemVet` trước khi trả. Tờ khai và TB-TCHQ chỉ đối chiếu ở cuối: lệch thì soát lại bằng luật, không đổi mã theo tờ khai. Chương chưa có từ điển tên thị trường thì trả rõ "chưa phủ", động cơ cũ trả lời | `lib/tri-thuc/goi-bac.js`, `kiem-vet.js`, `loai-tru.js`; kịch bản mốc ba cửa (nhật ký khoan bước 8–9) | Bậc thang T1 / T2 / T3 trên câu thật của chương định bật: T2, T3 sai = 0; ba lượt chạy khớp nhau |
| H5 | M4 | Bật thật cuốn chiếu theo chương đã đạt H4, thứ tự theo lượng hàng ERP và câu khách hỏi (85, 84, 39, 40, 73, 94, 90). Lô chạy nền của ERP dùng ngân sách thời gian riêng, không dùng trần 85 giây của cửa khách | từ điển 41/96 chương; `data/ho-so-ma/thu-tu-cuon-chieu.json` | 0 lần sai ở chương bật; có danh sách thứ bị thay và ngày gỡ (một vào, một ra) |
| H6 | M2 | Song song: từ điển tên thị trường cho 55 chương còn lại, ưu tiên chương có hàng trong ERP | quy trình 7 bước ở [`mong-v2/tong-ket-chuong-84-85.md`](mong-v2/tong-ket-chuong-84-85.md) | như mốc M2 |

Việc phía ERP (repo `erp-xnk`, không thuộc repo này nhưng H5 phụ thuộc): câu hỏi máy trả về hiện không ai trả lời (lô 05–06/12: 187 / 365 dòng dừng ở vòng 1; 144 dòng ERP đang chờ dữ kiện). Cần đường đưa câu hỏi tới nhân viên hoặc khách trước khi bật H5.

### Không làm (rút từ hai ngày 05–06/12)

- Không thêm vòng soát hay cổng vào động cơ cũ để chữa từng ca.
- Không đo mô hình ngoài thiết kế (Haiku, qwen); không chạy bộ nhiều ca khi chưa có một ca đi trọn.
- Không lấy tờ khai, TB-TCHQ làm cửa vào hay làm đáp án.
- Không soát từng nhóm 4 số riêng lẻ: ADR-0013 đặt các dòng cùng cấp cạnh nhau cho LLM chọn.

Bốn bệnh ghi trong hồ sơ 67 dòng (cờ theo từ khoá; từ điển cũ ép "PLC" về `8537.10.12`; đọc nhầm dòng `8481.80.11/12`; tiền lệ khớp theo từ khoá) đều sinh ra ở cửa vào cũ. Chúng được chữa bằng H3–H4, không vá riêng từng bệnh.

## Thợ và phân công hiện tại

- **mac-agy** (Mac): hoàn tất thẻ `#2600` (Nhóm A) và `#2604` (bước 1–2 lô Studio 4), khóa Pha 0 (`#2674`), chia 8 lát CI (`#2673`), đóng gói Pha 1 Cloudflare và chuyển sang dựng trình biên dịch `hs-pack@v2` (Pha 2).
- **gpu-agy** & **5060-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2601` (Nhóm B — sau khi đã gộp Lô B1 `#2686`).
- **hitachi-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2602` (Nhóm C — sau khi đã gộp Lô C1 `#2672`).
- **Quản trị server**: thực thi phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md) để bật `Cloudflare Cache Rule` Pha 1 và nối `scripts/cloudflare-purge-tag.mjs` vào `deploy-safe.sh`.
- **QT (quản trị công nghệ)**: rời dự án từ 06/12/2026 theo quyết định CEO; dev chính của dự án nhận kế hoạch hành động ở trên. QT chỉ còn vai quản trị server (phiếu Cloudflare Pha 1, đặt biến môi trường trên máy thật khi dev chính yêu cầu). Bàn giao chi tiết: [`activeContext.md`](activeContext.md) mục 06/12/2026.
