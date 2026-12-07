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

## Tiến độ Móng toàn kho (cập nhật `07/12/2026` — `origin/main` `a581f06a4`)

| Hạng mục Móng | Phạm vi phủ trên `main` | Chi tiết số lượng đã kiểm máy | Cổng kiểm / PR tiêu biểu |
|---|---|---|---|
| **Hồ sơ đọc một lần (`M-82`)** | **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO) + **`457` dòng Chương `98`** | `1.228` nhóm 4 số · `3.745` điểm mơ hồ · `83` tệp `ten-khac.jsonl` · `46` tệp `doc-mot-lan/98/*` · `0` lỗi `--kiem` | `test-doc-mot-lan-toan-kho.mjs` (#2676, #2677, #2681, #2682, #2727) |
| **Thực thể Móng v2 (`M-88`)** | **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO) | **`11.414 / 11.414` dòng 8 số** có đúng 1 thực thể nút (riêng `457` dòng ưu đãi quốc gia `Chương 98` nằm ngoài 96 chương; tổng biểu `11.871` dòng) · tổng `23.018` thực thể | `test-tri-thuc-thuc-the.mjs` (#2679, #2680, #2683, #2685) |
| **Từ điển tên thị trường (`M-88` bước 6c & `#2745`)** | **`62 / 96` chương**; chuẩn hóa `canCuCau` đạt **`56 / 56` chương (ĐÃ ĐÓNG `#2745`)** | Đã gộp `62 / 96` chương lên `main` (còn `34 / 96` chương đi tiếp); chuẩn hóa `#2745` đã xanh trọn toàn kho `96` chương: **`2.437` thực thể · `4.725` câu · `0` lỗi C1..C5** qua `4` lô (`#2754, #2767, #2768, #2775`); đã áp thêm `7` lô `soat-chot` đợt 2 qua `3` PR (`#2781` `4` lô Ch.`03, 82, 95, lẻ` — `52` mục; `#2782` `2` lô Ch.`39, 94` — `92` mục; `#2806` `1` lô `soat-chot-84-mu` Ch.`84` — `62` mục) & lọc `593` thực thể nhiễu (`#2793`) | `scripts/tri-thuc/kiem-cau-hoi-thi-truong.mjs`, `test-tri-thuc-thuc-the.mjs` (#2753, #2754, #2756, #2767, #2768, #2775, #2781, #2782, #2793, #2806) |
| **Lõi 3 cửa bậc 4–8 & `ADR-0014` / `ADR-0016`** | Toàn bộ `334` nút `:tdN`, `9.506` nút cha & `5.170` nút `"Loại khác"` + Bước `0` `S1/S1b` | Đã gộp `#2765` (mở `334` nút `:tdN`, `HS_GOI_BAC_DU` bậc 6–8, `kiemLoaiTruAnhEm`), `#2813` (`HS_GOI_BAC_DU` kéo `PHAN_VE`/`AP_DUNG` `8483/8409` + khép `#2741` `stt 21` `6001`), `#2766` (`chaCua` `cauDanTren`), `#2751` (`Hướng C`), `#2752` (`loai-tru` `6802`), trọn `7 / 7` khế ước `S0..S6`, `5 / 6` mũi **`S1/S2/S3/S4/S6`** (`#2803`, `#2774`, `#2764`, `#2773`, `#2772`), **`S5`** (`#2804` đã ký gộp), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md) v2 (`#2811`) và PR `#2814` (`3` trụ cột `ADR-0016`) | `test-goi-bac-du.mjs`, `test-goi-bac-du-phan-ve-dich.mjs`, `test-tri-thuc-bo-di-bac.mjs` (#2751–#2766, #2803, #2811, #2813, #2814) |
| **Hạ tầng CI, Sức khoẻ & An toàn biên Pha 0** | Toàn kho (`test-all.yml`, `api/`, `lib/`) | Chia `8` lát CI song song dưới `20` phút; khóa cổng `GIAI_CHONG.cap` (#2585); khóa múi giờ Việt Nam `31/12/2026`, `Cache-Tag` (#2674), báo `degraded` MiniMax 429 (#2730) | #2673, #2678, #2684, #2674, #2730 (`da2acd42f`) |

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
| M2 | Mở rộng từ điển tên thị trường 2 bộ giải + trọng tài cho `34 / 96` chương còn lại (`#2601` Nhóm B, `#2602` Nhóm C và các lô Studio 4) | Đã xong **`62/96` chương** trên `main` (cập nhật 06/12/2026), còn `34/96` chương; mỗi lô qua đủ `test-tri-thuc-thuc-the.mjs` (0 lệch toạ độ trích dẫn) |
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
| H2 | M3 | **ĐÃ XONG (06/12/2026, PR `#2750`):** hoàn tất vết tay `"Van điện từ 6V"` + 2 ca đối chiếu (`docs/mui-khoan/van-dien-tu-6v.md`), tách chạy song song không chờ H1. Phát hiện 2 điểm kẹt cốt lõi: (1) `goiBac` / `kiemVet` từ chối nút tiêu đề quốc gia `:td6` (`bieu:848180:td6`); (2) thực thể `t84:0016` (`"Van điện từ"`, đồng thuận 2 mô hình) chốt hẹp sai `84812090` do đọc nhầm `chuong:84:cgpn:3` và bỏ sót ngữ cảnh `moTa` | ba cửa trên máy; mẫu vết [`mui-khoan/3926.md`](mui-khoan/3926.md) và vết H2 [`mui-khoan/van-dien-tu-6v.md`](mui-khoan/van-dien-tu-6v.md) | Đã ghi đủ vết từng bậc + 2 ca đối chiếu tại [`mui-khoan/van-dien-tu-6v.md`](mui-khoan/van-dien-tu-6v.md); đã đẩy điểm nghẽn vào `#2751`–`#2753` |
| H3 | M3 | Nối E → A trên `/api/classify` sau cờ mặc định tắt, chế độ bóng (ghi song song, khách vẫn nhận bản cũ; Luật `L1`, `L5`). Câu hỏi đưa vào `timTriThuc` lấy từ kết quả hiểu hàng đang có, không viết bước dịch mới | `queryUnderstanding` của vòng 1; `timTriThuc`; khuôn chạy bóng của `ozplugin` (`bong-tri-thuc.ts`) | Trên 67 dòng và trên lô ERP thật: đếm số dòng cửa A có nhóm đúng; **kết luận sai = 0** |
| H4 | M3 | Đi bậc 4 → 6 → 8 theo ADR-0013 điều 5: mỗi bậc một gói tối đa `8 KB` gồm các dòng cùng cấp đặt cạnh nhau kèm câu phân biệt và câu loại trừ (`goiBac({ ungVien: [...] })`), MiniMax 3.1 Flash chọn, `kiemVet` trước khi trả. Tờ khai và TB-TCHQ chỉ đối chiếu ở cuối: lệch thì soát lại bằng luật, không đổi mã theo tờ khai. Chương chưa có từ điển tên thị trường thì trả rõ "chưa phủ", động cơ cũ trả lời | `lib/tri-thuc/goi-bac.js`, `kiem-vet.js`, `loai-tru.js`; kịch bản mốc ba cửa (nhật ký khoan bước 8–9) | Bậc thang T1 / T2 / T3 trên câu thật của chương định bật: T2, T3 sai = 0; ba lượt chạy khớp nhau |
| H5 | M4 | Bật thật cuốn chiếu theo chương đã đạt H4, thứ tự theo lượng hàng ERP và câu khách hỏi (85, 84, 39, 40, 73, 94, 90). Lô chạy nền của ERP dùng ngân sách thời gian riêng, không dùng trần 85 giây của cửa khách | từ điển `62/96` chương (cập nhật 06/12/2026); `data/ho-so-ma/thu-tu-cuon-chieu.json` | 0 lần sai ở chương bật; có danh sách thứ bị thay và ngày gỡ (một vào, một ra) |
| H6 | M2 | Song song: từ điển tên thị trường cho `34` chương còn lại (cập nhật 06/12/2026), ưu tiên chương có hàng trong ERP | quy trình 7 bước ở [`mong-v2/tong-ket-chuong-84-85.md`](mong-v2/tong-ket-chuong-84-85.md) | như mốc M2 |

### Sáu điều chỉnh giữ vững cho kế hoạch H1–H6 (cập nhật 07/12/2026 sau `#2765`, `#2766`, `#2769` và `ADR-0014`)

1. **Chốt bài toán gói bậc 4–8 (đã gộp nền `#2765` + `#2766`):** `HS_GOI_BAC_DU` (mặc định tắt) nay đã phủ đủ cả bậc 4 lẫn bậc 6–8 và xuyên `334` nút `:tdN` (`0` điều kiện anh em rơi, `0` dẫn chiếu thiếu, kèm `chaCua` ở `cauDanTren` từ `#2766` và cổng `kiemLoaiTruAnhEm` trên `5.170` nút `"Loại khác"`). Trước khi đo H4 phải chạy trên nền đã gộp `#2765 + #2766` và bổ sung `#2764` (`S3`). Đo thực chứng trên `origin/main` `640d4a52e` ([`van-hanh/chot-tran-goi-bac-4-8kb-vs-nguyen-van.md`](van-hanh/chot-tran-goi-bac-4-8kb-vs-nguyen-van.md)): bản nguyên văn (`HS_GOI_BAC_DU=1`) đạt `p50=10.790 B`, `p90=15.333 B`, `max=25.192 B` (`0` cắt chữ), so với `928` nhóm cắt chữ dưới trần `8 KB`.
2. **Tách H2 chạy song song với H1 (đã hoàn tất cả Lô 1 `#2750` & Lô 2 `#2769`):** hoàn tất đo ngoài mẫu trên `19` ca ERP thật tại [`mui-khoan/cum-erp-8481-8538-4016.md`](mui-khoan/cum-erp-8481-8538-4016.md) và khóa 5 điều chỉnh chi tiết ở [`van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md`](van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md). Mũi khoan H2 mở rộng `4` ca sạch tại [`mui-khoan/h2-mo-rong-4-ca-that.md`](mui-khoan/h2-mo-rong-4-ca-that.md) phát hiện `phan:XVI:cg:2:a` vắng ở bậc 4 cặp `8483/8409` dù bật `HS_GOI_BAC_DU`.
3. **Nối đúng thứ tự 7 hướng ở H3–H4 (khóa điều kiện Hướng G):** đã gộp Hướng C (`HS_GOI_BAC_LIEN_TUONG` + vá `OZV-2524`, `#2751`), mở `:tdN` (`#2765`), `chaCua` (`#2766`); riêng lọc đích `loai-tru` `6802` (`#2752`) đang ở trạng thái `tra-tho` chờ `gpu-nha-agy` rebase tách phần `:tdN` xung đột `#2765`. **Giữ `HS_TRI_THUC_THEO_NGHIA` tắt mặc định** cho tới khi dựng chỉ mục `.e5.json` đa chương (`M2d` / `H6`) vì đo Lô 2 cho thấy thiếu chỉ mục ngoài Ch.39 làm `5 / 6` ca rỗng lệch về Ch.39.
4. **Chống điểm mù `moTa` ngoài `ten` & hoàn tất trọn `#2745` (`56 / 56` chương):** đã gộp công cụ `dieuKienTuMoTa` (`#2756`), gỡ chốt mù `t84:0016` (`#2753`) & `t85:1574` (`#2768`), nạp `80` mục `CAN_DIEU_KIEN` `soat-chot-84` (`#2767`), và hoàn tất trọn vẹn toàn kho **`56 / 56` chương (`4.725 / 4.725` câu · `0` lỗi C1..C5)** qua `#2754, #2767, #2768, #2775` (đã đóng thẻ `#2745`).
5. **Điều kiện song song phía `erp-xnk` & 6 mũi `ADR-0014` (`#2763`):** song song với luồng hỏi-đáp + hàng đợi nền bên `erp-xnk`, đã gộp trọn bộ khế ước `S0..S6` (`#2757..#2763`) và thi công `S3` (`#2764`); các mũi `S2` (`#2774`), `S4` (`#2773`), `S6` (`#2772`) đã xong mã và đang chờ chốt mốc CI `#2777`.
6. **Giữ kho gọn & kiểm chứng nguồn:** dọn `91` cờ `HS_*` (theo `data/luat/bang-co.json`), đã đóng `7` PR cũ lỗi thời Nhóm 3 (`#2719, #2479, #1980, #1953, #1887, #1867, #2427`, giữ nguyên nhánh), điều tra khóa Gemini trả phí `0 / 365` dòng, và bổ sung PDF Biểu thuế gốc Chương `98` khoản `1.1` cho `#2748`.

### Điều phối Về Đích: Bốn Chặng `Đ1 → Đ4` (cập nhật `07/12/2026`)

Chi tiết chẩn đoán `5` khoảng trống, sơ đồ đường găng và tiêu chuẩn mở cổng xem tại [`van-hanh/ke-hoach-ve-dich-2026-12.md`](van-hanh/ke-hoach-ve-dich-2026-12.md):
- **`Đ1` — Khóa Trục Chính Đường Khách (`H1 + H3 + H4` + hoàn tất `S1..S6`):** ưu tiên số 1 cho **`H3`** (nối `queryUnderstanding` → `timTriThuc` sau cờ chạy bóng `HS_BONG_TRI_THUC_E_A` mặc định tắt) và **`H4`** (đi bậc `4 → 6 → 8` với `HS_GOI_BAC_DU=on`, xuyên `:tdN`, `MiniMax` + `kiemVet`), kèm 3 ngày `TIM_MA_TRI_THUC=shadow` (`H1`).
- **`Đ2` — Khép Kín Dữ Liệu Thực Chiến Theo Mật Độ Hàng (`#1830` đợt 2 + `#2739` + `#2776-A` + `H6`):** nạp ngay gói `soat-chot` của `Studio`, sửa `#2752` (`6802`), bổ sung từ điển đèn `94.05` (`#2776-A`) và `200` món ERP tần suất cao ưu tiên `7` chương trọng điểm (`85, 84, 39, 40, 73, 94, 90`).
- **`Đ3` — Chuẩn Hóa Pháp Lý Thuế – KTCN `2026` & Chốt Vách Đá `31/12/2026` (`#2776-B/C`, `#2659`, `#2748`):** sửa `26/2025/NĐ-CP` → `26/2023/NĐ-CP` (`lib/tax-lookup.js`), tách `ktclKhiNhapKhau` với `congBoHopQuyTruocLuuThong` (`NĐ 37/2026`), nạp `QCVN 19:2025/BKHCN` & `33/2026/TT-BCT`, kiểm mốc chuyển giao `31/12/2026 → 01/01/2027` (`+07:00`).
- **`Đ4` — Hạ Tầng `hs-pack@v2` (`M2d`), Cầu Hỏi–Đáp `erp-xnk` & Bật Cuốn Chiếu `H5`:** `SQLite` chỉ-đọc + chỉ mục `.e5` đa chương ngoài Git để mở `HS_TRI_THUC_THEO_NGHIA`, khớp luồng trả lời `NEED_FACTS` & lô nền >85s bên `erp-xnk`, bật từng chương `0` sai và gỡ tương ứng khỏi `91` cờ `HS_*`.

Việc phía ERP (repo `erp-xnk`, không thuộc repo này nhưng H5 phụ thuộc): câu hỏi máy trả về hiện không ai trả lời (lô 05–06/12: 187 / 365 dòng dừng ở vòng 1; 144 dòng ERP đang chờ dữ kiện). Cần đường đưa câu hỏi tới nhân viên hoặc khách trước khi bật H5.

### Không làm (rút từ hai ngày 05–06/12)

- Không thêm vòng soát hay cổng vào động cơ cũ để chữa từng ca.
- Không đo mô hình ngoài thiết kế (Haiku, qwen); không chạy bộ nhiều ca khi chưa có một ca đi trọn.
- Không lấy tờ khai, TB-TCHQ làm cửa vào hay làm đáp án.
- Không soát từng nhóm 4 số riêng lẻ: ADR-0013 đặt các dòng cùng cấp cạnh nhau cho LLM chọn.

Bốn bệnh ghi trong hồ sơ 67 dòng (cờ theo từ khoá; từ điển cũ ép "PLC" về `8537.10.12`; đọc nhầm dòng `8481.80.11/12`; tiền lệ khớp theo từ khoá) đều sinh ra ở cửa vào cũ. Chúng được chữa bằng H3–H4, không vá riêng từng bệnh.

## Thợ và phân công hiện tại

### Bảng ký tên phân công trực chiến & Đầu việc mở (cập nhật 07/12/2026 — chống làm trùng)

> **Quy tắc bắt buộc:** Trước khi mở nhánh sửa mã hoặc dữ liệu, mọi trạm/dev phải **ký tên nhận việc công khai** (ghi rõ tên trạm, nhánh `agy/...` và danh sách tệp khóa) ngay trên thẻ/PR tương ứng rồi cập nhật bảng này.

| Hạng mục / Mũi việc | Phạm vi tệp khóa / Đầu ra | Trạm ký nhận | Trạng thái (`07/12/2026`) |
|---|---|---|---|
| **Nền Móng v2, `K1`–`K4`, `S0..S6`, `#2745` (`56/56` ch.)** | `bac-bieu`, `ho-so-doc`, `cua-vao-cong`, `goi-bac`, `kiem-vet`, `cauDanTren`, `ADR-0014` (`#2757..#2763`), `S3` (`#2764`), `#2754/#2767/#2768/#2775` | **`5060-agy` / `mac-agy` / `gpu-nha-agy`** | **ĐÃ GỘP XONG** (khép `#2745`, gộp `#2760`, `#2764`, `#2727`, `#2730`, `#2771`, `#2775`; đã đóng `7` PR cũ Nhóm 3 giữ nguyên nhánh) |
| **Đồng bộ mốc kiểm Ch.98 (`#2777`) & Bàn giao quyền Duyệt (`#2770`)** | `scripts/test-tri-thuc-goi-bac.mjs`, `scripts/test-goi-bac-du.mjs`; `.github/qt-duyet/mac-agy-duyet.pub.pem`, `ADR-0015` | **`5060-agy`** (`#2777`), **`mac-agy`** (`#2770`) | **ĐÃ GỘP XONG** (`#2777` `e0cd9f1b9`, `#2770` `23cc3fd20`) |
| **H2, Hướng C, `dieuKienTuMoTa`, `loai-tru` `6802` (`#2752`), `S1, S5`, đo `8 KB` & `#2813`** | `#2752`; `dinh-danh-b0.js` (`#2803`); `phan-vai-cau-hoi.js`, `thu-nhan-ca-chot.js` (`#2804`); đo `8 KB` (`#2805`); `goi-bac` `PHAN_VE`/`6001` (`#2813`) | **`gpu-nha-agy`** | **ĐÃ GỘP `#2752`, `#2803` (`S1` `d23991036`), `#2805` (`0e7cfed6c`) & `#2813` (`a581f06a4`, khép `#2741` `stt 21` `6001` + `8483/8409`)**; `#2804` (`S5` `3d76fe6fa`) đã ký `MAC-AGY-DUYET` + bật tự động gộp |
| **`ADR-0014` Mũi `S2` (`#2774`), `S4` (`#2773`), `S6` (`#2772`)** | `hang-phuc-hop.js`, `may-chu-bo-phan.js`; `trong-so-rui-ro.js`; `goi-bao-ve-to-khai.js` | **`5060-agy`** | **ĐÃ GỘP TRỌN BỘ** (`S2` `#2774`, `S4` `#2773`, `S6` `#2772` `37d40d174`) |
| **`Đ1` — Trục chính `H3` (chạy bóng E→A `/api/classify`)** | `lib/tri-thuc/bong-e-a.js`, `api/classify.js`, `api/dataset.js`, `routes.json`, `bang-co.json` (`HS_BONG_TRI_THUC_E_A` mặc định tắt), `scripts/bao-cao-bong-e-a.mjs` | **`5060-agy`** (`#2780`) | **ĐÃ GỘP XONG** (`#2780`, giữ `OFF == origin/main` và `0` lượt LLM mới; chờ Quản trị server bật `=shadow`) |
| **`Đ1` — Trục chính `H4` (bộ đi bậc `4 → 6 → 8` + `MiniMax` + `kiemVet`)** | `lib/tri-thuc/bo-di-bac.js`, `scripts/do-bac-thang-h4.mjs`, `scripts/test-tri-thuc-bo-di-bac.mjs` | **`5060-agy`** (`#2783`) | **ĐÃ GỘP XONG** (`#2783` `2eb14135a`, xuyên `:tdN`, `T1/T2/T3` `0` sai, khớp `3` lượt) |
| **`Đ2` — Gói `soat-chot` đợt 2 (`#1830`), lọc nhiễu `LIET_KE_SAU_TU_DAN` (`#2793`), `#2741` (`4` mục lẻ), `#2739` (`200` món ERP)** | `data/thuc-the/*.jsonl`, `scripts/tri-thuc/dung-thuc-the.mjs`, `data/ho-so-ma/doc-mot-lan/{14,46,60,81}/...` | **`mac-agy`** (`#2781`, `#2782`, `#2793`), **`5060-agy`** (`#2806`) / phần còn lại *[MỞ]* | **ĐÃ GỘP XONG `7` LÔ `soat-chot` & LỌC NHIỄU** (`#2781` `4` lô Ch.`03, 82, 95, lẻ` `52` mục; `#2782` `2` lô Ch.`39, 94` `92` mục; `#2806` `1` lô `soat-chot-84-mu` `62` mục; `#2793` lọc `593` thực thể nhiễu); còn mở `#2741` (`stt 34` `1404`, `46` `8108`, `21` `6001`, `41` `46019920`) & `#2739` |
| **`Đ2 + Đ3` — Cụm `#2776` (`V2..V11`) & Móng `S5` / `HS_NGUONG_PHAN_NHOM` (`#2704`, `#2710`, `#2707`)** | `data/thuc-the/94.jsonl`, `lib/tax-lookup.js`, `policy-levels.js`, `lib/describe-*`, `api/gir.js`, `lib/classify.js`, `docs/hop-dong/` | **`mac-agy`** (`#2782`, `#2784`, `#2785`), **`5060-agy`** (`#2786`, `#2788`, `#2790`), **`Claude`** (`#2704`, `#2707`, `#2710`, `#2789`) | **ĐÃ GỘP TRỌN BỘ** (`#2782`, `#2784`, `#2785`, `#2786` `GET /api/gir`, `#2788` mô tả ECUS `200` ký tự, `#2789` hợp đồng kết quả, `#2790` thuế `6` số, `#2704` + `#2710` mở khóa `S5`, `#2707` `HS_NGUONG_PHAN_NHOM` mặc định tắt) |
| **`Đ3` — Chốt vách đá `31/12/2026 → 01/01/2027` (`+07:00`), `#2659` (`#2693` + `sync-plhq.mjs`), `#2748` (PDF Ch.`98`)** | `lib/thue-tam-thoi.js`, `lib/tax-mapper.js`, `lib/fta.js`, `scripts/test-vach-da-31-12-2026.mjs`; `scripts/sync-plhq.mjs`; `data/luat-goc/chuong.jsonl` | **`5060-agy`** (`#2787`) / `#2659`, `#2748` *[MỞ]* | **ĐÃ GỘP PHẦN VÁCH ĐÁ (`#2787`)** (`#2787` `6754d6799` đã gộp; `#2659` `sync-plhq.mjs` mở; `#2748` chờ văn bản gốc mục 1–2 Ch.98) |
| **Cụm mũi khoan CUS `07/12/2026` (`#2791`, `#2792`, `#2794`, `#2801`)** | `xay-breadcrumb-tieu-de.mjs` (`#2795`), `policy-levels.js` (`#2796`, `#2810`), `confusion-pairs.json` & `conflicts.json` (`#2797`), `search-query-expand.js` + `trade-synonyms.json` (`#2798`), `fta.js` + `acfta.js` (`#2800`), `api/dataset.js` + `phai-doc.js` (`#2802`), `hs-declaration-overrides.json` + `ranh-gioi`/`so-tay` (`#2807`), `truong-dac-thu.js` + `attributes.js` (`#2808`) | **`5060-agy`** (`#2795`, `#2796`, `#2798`, `#2800`, `#2802`, `#2807`, `#2808`, `#2810`), **`mac-agy`** (`#2797`) / `#2791` Mục 1 *[MỞ]* | **ĐÃ GỘP `8` PR (KHÉP `#2792` & `#2801`):** `#2795`, `#2797`, `#2796`, `#2807`, `#2798`, `#2800`, `#2802`, `#2808`. **`#2810`** (`#2794` Mục 2 `HS_CHINH_SACH_MO_TA_HEP` `47ca2dfe4`) đã ký `MAC-AGY-DUYET` + bật tự động gộp chờ nốt `CI`; còn mở `#2791` Mục 1 (guard phân nhóm `6` số `1` dòng `8` số sau cờ `L1`) |
| **`ADR-0016` & Phản biện `Issue #2812` (`S1b` Bước `0` + Hợp nhất `7` kênh + Lò đêm)** | `0016-*.md` (`#2811`); `cong-ban-chat-b0.js`, `hop-nhat-ung-vien.js`, `cham-nguoc-da-kenh.js`, `dau-noi.json` (`#2814`); phản biện `4` điểm `#2812` | **`mac-agy`** (`#2811`, `#2814`, `#2812`) | **ĐÃ GỘP `#2811` (`c6efc7c2d`) & ĐÃ ĐĂNG PHẢN BIỆN `#2812`**; **PR `#2814`** (`3` trụ cột `ADR-0016`, `570` ca xanh) đã kiểm toán độc lập `ĐẠT` chờ CI xanh & ký duyệt chéo |
| **`Đ4` — Hạ tầng `hs-pack@v2` (`M2d` `SQLite` + `.e5` ngoài Git + đồng bộ `{bundleSha}`)** | trình biên dịch & bộ đọc chỉ-đọc `hs-pack@v2`, khóa `KV` giữ `activeL1FlagsHash` & bypass `holdout` | **`mac-agy`** (giữ kiến trúc) | **MỞ (`Đ4`)** — sẵn sàng mở thẻ thi công sau khi đã chốt phản biện `Issue #2812` |

### Bảng phân công độc lập kế tiếp cho `3` trạm (tách tệp `100` phần, bốc ngay không chờ nhau)

| Trạm | Ô việc 1 (Ưu tiên cao nhất) | Ô việc 2 (Chạy song song hoặc kế tiếp) | Phạm vi tệp khóa (tuyệt đối không chồng chéo) |
|---|---|---|---|
| **`mac-agy`** | Nối đường chạy bóng `ADR-0016` (`S1` `dinh-danh-b0.js` + `S1b` `cong-ban-chat-b0.js` + `hop-nhat-ung-vien.js`) sau công tắc mặc định TẮT (`hs_cong_du_ban_chat_b0`) ngay khi `#2814` gộp | Thiết kế & thi công **`Đ4` `hs-pack@v2`** (`SQLite` chỉ-đọc, đồng bộ nguyên tử `2` pha `{bundleSha}`, khóa `KV` bypass `X-OZ-Eval-Holdout`) theo phản biện `Issue #2812` | `lib/tri-thuc/*`, `scripts/hs-pack*`, `data/luat/bang-co.json` |
| **`5060-agy`** | Thi công **`#2791` Mục 1**: xử lý phân nhóm `6` số chỉ có `1` dòng `8` số duy nhất (như `8412.31.00`) trả đủ dữ kiện thay vì hỏi thừa + bỏ câu hỏi hệ thống khỏi danh sách gửi khách, bọc sau cờ `L1` mặc định TẮT | Giải quyết **`#2659`** (`scripts/sync-plhq.mjs` đồng bộ manifest `13` tệp & bảo vệ văn bản tạm ngưng) trước khi duyệt PR đồng bộ `#2778` | `lib/classify*`, `lib/so-tay-cau-hoi.js`, `lib/plhq-registry.js`, `scripts/sync-plhq.mjs`, `data/luat/bang-co.json` |
| **`gpu-nha-agy`** | Theo dõi hoàn tất `#2804` (`S5`) & xử lý `3` mục còn lại của **`#2741`** (`stt 34` `1404`, `stt 46` `8108`, `stt 41` `46019920`) | Cày tiếp các lô từ điển tên thị trường **`H6` / `#2739`** (`34 / 96` chương còn lại & `200` món ERP tần suất cao, ưu tiên `85, 84, 39, 40, 73, 94, 90`) | `data/thuc-the/*.jsonl`, `data/thuc-the/nguon/*`, `data/ho-so-ma/doc-mot-lan/*`, `scripts/tri-thuc/*` |

- **mac-agy** (Mac, Quản trị & Người duyệt dự án theo `#2770` / `ADR-0015`): hoàn tất `#2600`, `#2604`, `#2673`, `#2674`, `K1`–`K4`, `ADR-0014`, `#2770`, `ADR-0016` v2 (`#2811`), phản biện `Issue #2812`, và thi công `3` trụ cột `ADR-0016` (`#2814`); ký duyệt gộp `#2803`, `#2809`, `#2810`, `#2804`, `#2813`; kế tiếp giữ chạy bóng `hs_cong_du_ban_chat_b0` và hạ tầng `Đ4` `hs-pack@v2` (`M2d`).
- **gpu-agy** & **5060-agy**: phụ trách các lô từ điển tên thị trường còn lại của `#2601` (Nhóm B); riêng **`5060-agy`** đã gộp `23` PR trong ngày `07/12/2026` (gồm `#2809`), đã mở & rebase sạch `PR #2810` (`#2794` Mục 2 `HS_CHINH_SACH_MO_TA_HEP`, đã ký `MAC-AGY-DUYET` chờ nốt `CI`); việc kế tiếp nhận `#2791` Mục 1 và `#2659`.
- **hitachi-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2602` (Nhóm C — sau khi đã gộp Lô C1 `#2672`).
- **Quản trị server**: thực thi phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md) để bật `Cloudflare Cache Rule` Pha 1, nối `scripts/cloudflare-purge-tag.mjs` vào `deploy-safe.sh`, và đặt `TIM_MA_TRI_THUC=shadow` (`H1`) + `HS_BONG_TRI_THUC_E_A=shadow` (`H3`).
- **gpu-nha-agy** (Windows GPU): phụ trách bầy ong Windows GPU — đã gộp `#2750`–`#2756`, `#2805`, **`#2803`** (`S1` `dinh-danh-b0.js`) và **`#2813`** (`HS_GOI_BAC_DU` `PHAN_VE`/`AP_DUNG` & khép `#2741` `stt 21` `6001`); đã rebase sạch `#2804` (`S5`, đã ký `MAC-AGY-DUYET` chờ CI); việc kế tiếp xử lý `3` mục còn lại `#2741` (`1404`, `8108`, `46019920`) và cày tiếp `H6` / `#2739`.
- **QT (quản trị công nghệ)**: rời dự án từ 06/12/2026 theo quyết định CEO; dev chính của dự án nhận kế hoạch hành động ở trên. QT chỉ còn vai quản trị server (phiếu Cloudflare Pha 1, đặt biến môi trường trên máy thật khi dev chính yêu cầu). Bàn giao chi tiết: [`activeContext.md`](activeContext.md) mục 06/12/2026.
