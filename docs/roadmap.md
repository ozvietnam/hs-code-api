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

## Tiến độ Móng toàn kho (cập nhật `07/12/2026` — `origin/main` `0de0d7aa4`)

| Hạng mục Móng | Phạm vi phủ trên `main` | Chi tiết số lượng đã kiểm máy | Cổng kiểm / PR tiêu biểu |
|---|---|---|---|
| **Hồ sơ đọc một lần (`M-82`)** | **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO) | `1.228` nhóm 4 số · `3.745` điểm mơ hồ · `83` tệp `ten-khac.jsonl` · `0` lỗi `--kiem` | `test-doc-mot-lan-toan-kho.mjs` (#2676, #2677, #2681, #2682) |
| **Thực thể Móng v2 (`M-88`)** | **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO) | **`11.414 / 11.414` dòng 8 số** có đúng 1 thực thể nút (riêng `457` dòng ưu đãi quốc gia `Chương 98` nằm ngoài 96 chương; tổng biểu `11.871` dòng) · tổng `23.018` thực thể | `test-tri-thuc-thuc-the.mjs` (#2679, #2680, #2683, #2685) |
| **Từ điển tên thị trường (`M-88` bước 6c & `#2745`)** | **`62 / 96` chương**; chuẩn hóa `canCuCau` đạt **`17 / 56` chương trọng điểm** trên `main` (`07/12/2026`) | Đã gộp `62 / 96` chương lên `main` (còn `34 / 96` chương đi tiếp); riêng chuẩn hóa `#2745` đã xanh **`4.285 / 4.725` câu** (`0` lỗi trên `17` chương trọng điểm `#2754`, `#2767`, `#2768`; còn `39` chương / `440` câu Lô 3 đã được `5060-agy` ký nhận) và nạp `80` mục `CAN_DIEU_KIEN` `soat-chot-84` + gỡ chốt mù `t84:0016`, `t85:1574` | `kiem-cau-hoi-thi-truong.mjs`, `test-tri-thuc-thuc-the.mjs` (#2753, #2754, #2756, #2767, #2768) |
| **Lõi 3 cửa bậc 4–8 (Móng v2)** | Toàn bộ `334` nút `:tdN`, `9.506` nút cha & `5.170` nút `"Loại khác"` | Đã gộp `#2765` (mở `334` nút `:tdN` cứu `1.205` dòng 8 số + `1.453` bản ghi `doc-mot-lan`, `HS_GOI_BAC_DU` bậc 6–8 cứu `673` điều kiện anh em, cổng `kiemLoaiTruAnhEm`), `#2766` (`chaCua` trong `cauDanTren` cho `17.033` nút phi tiền tố như `2309`), và `#2751` (Hướng C `HS_GOI_BAC_LIEN_TUONG` + vá `OZV-2524`) | `test-goi-bac-du.mjs`, `test-tri-thuc-kiem-vet.mjs` (#2751, #2765, #2766) |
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

1. **Chốt bài toán gói bậc 4–8 (đã gộp nền `#2765` + `#2766`):** `HS_GOI_BAC_DU` (mặc định tắt) nay đã phủ đủ cả bậc 4 lẫn bậc 6–8 và xuyên `334` nút `:tdN` (`0` điều kiện anh em rơi, `0` dẫn chiếu thiếu, kèm `chaCua` ở `cauDanTren` từ `#2766` và cổng `kiemLoaiTruAnhEm` trên `5.170` nút `"Loại khác"`). Trước khi đo H4 phải chạy trên nền đã gộp `#2765 + #2766` và bổ sung `#2764` (`S3`).
2. **Tách H2 chạy song song với H1 (đã hoàn tất cả Lô 1 `#2750` & Lô 2 `#2769`):** hoàn tất đo ngoài mẫu trên `19` ca ERP thật tại [`mui-khoan/cum-erp-8481-8538-4016.md`](mui-khoan/cum-erp-8481-8538-4016.md) và khóa 5 điều chỉnh chi tiết ở [`van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md`](van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md).
3. **Nối đúng thứ tự 7 hướng ở H3–H4 (khóa điều kiện Hướng G):** đã gộp Hướng C (`HS_GOI_BAC_LIEN_TUONG` + vá `OZV-2524`, `#2751`), mở `:tdN` (`#2765`), `chaCua` (`#2766`); riêng lọc đích `loai-tru` `6802` (`#2752`) đang ở trạng thái `tra-tho` chờ `gpu-nha-agy` rebase tách phần `:tdN` xung đột `#2765`. **Giữ `HS_TRI_THUC_THEO_NGHIA` tắt mặc định** cho tới khi dựng chỉ mục `.e5.json` đa chương (`M2d` / `H6`) vì đo Lô 2 cho thấy thiếu chỉ mục ngoài Ch.39 làm `5 / 6` ca rỗng lệch về Ch.39.
4. **Chống điểm mù `moTa` ngoài `ten` & hoàn tất trọn `#2745` (`56 / 56` chương):** đã gộp công cụ `dieuKienTuMoTa` (`#2756`), gỡ chốt mù `t84:0016` (`#2753`) & `t85:1574` (`#2768`), nạp `80` mục `CAN_DIEU_KIEN` `soat-chot-84` (`#2767`), và xong `17 / 56` chương trọng điểm `#2745` (`4.285 / 4.725` câu, `#2754`, `#2767`, `#2768`); `39` chương phụ còn lại (`440` câu, Lô 3) đang do `5060-agy` thi công khép sổ.
5. **Điều kiện song song phía `erp-xnk` & 6 mũi `ADR-0014` (`#2763`):** song song với luồng hỏi-đáp + hàng đợi nền bên `erp-xnk`, triển khai đồng bộ 6 mũi độc lập `S1..S6` của `ADR-0014` (định danh thực chứng B0, hàng phức hợp, định tuyến Loại khác, trọng số rủi ro, phân vai hỏi-đáp, gói bảo vệ ECUS/KTSTQ).
6. **Giữ kho gọn & kiểm chứng nguồn:** dọn `89` cờ `HS_*` (theo `data/luat/bang-co.json`), rà tiếp hàng đợi PR mở cũ (`#2727`, `#2730`, `#2734`…), điều tra khóa Gemini trả phí `0 / 365` dòng, và bổ sung PDF Biểu thuế gốc Chương `98` khoản `1.1` cho `#2748`.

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
| **3 lỗ hổng lõi Móng v2 (`:tdN`, `HS_GOI_BAC_DU` 6–8, `kiemLoaiTruAnhEm`)** | `lib/tri-thuc/{bac-bieu,ho-so-doc,cua-vao-cong,goi-bac,kiem-vet}.js`, `api/dataset.js` | **`5060-agy`** | **ĐÃ GỘP (`#2765`, `031fef6a1`)** |
| **Mũi `K1`–`K4` & Khế ước `ADR-0014` (`S0..S6`)** | `chaCua` (`#2766`), `soat-chot-84` + `#2745` Ch.`39, 84, 73, 85` (`#2767`, `#2768`), mũi khoan Lô 2 (`#2769`), `ADR-0014` (`#2763`, `#2757..#2762`) | **`mac-agy`** | **ĐÃ GỘP** (`#2766`–`#2769`, `#2763`, `S1`–`S4`); `S5` (`#2759`), `S6` (`#2760`) đang mở |
| **H2, Hướng C, `dieuKienTuMoTa`, `#2745` Lô 1–2 (`13` ch.), `loai-tru` `6802`** | `#2750`, `#2751`, `#2753`, `#2754`, `#2755`, `#2756`, `#2752` | **`gpu-nha-agy`** | **ĐÃ GỘP** `#2750`, `#2751`, `#2753`–`#2756`; riêng **`#2752` đang `tra-tho`** (xung đột `#2765`, chờ rebase tách `:tdN` giữ `loai-tru` `6802`) |
| **`ADR-0014` Mũi `S1` & `S5` (thi công)** | `lib/tri-thuc/dinh-danh-b0.js`; `lib/tri-thuc/phan-vai-cau-hoi.js`, `thu-nhan-ca-chot.js` | **`gpu-nha-agy`** | **ĐÃ KHÓA — ĐANG THI CÔNG** (ký trên `#2761`, `#2759`) |
| **`ADR-0014` Mũi `S2`, `S3`, `S4`, `S6` (thi công)** | `hang-phuc-hop.js`, `may-chu-bo-phan.js`; `dinh-tuyen-loai-khac.js`, `vai-tro-cau.jsonl`; `trong-so-rui-ro.js`; `goi-bao-ve-to-khai.js` | **`5060-agy`** | **`S3` đã mở PR `#2764`**; **`S2`, `S4`, `S6` ĐÃ KHÓA — ĐANG THI CÔNG** |
| **Thẻ `#2745` Lô 3 (`39` chương còn lại — `227` thực thể / `440` câu)** | `data/thuc-the/<CC>.jsonl` & `nguon/ten-thi-truong-can-hoi-<CC>.json` (`39` chương ngoài `17` chương của `#2754`, `#2767`, `#2768`) | **`5060-agy`** | **ĐÃ KHÓA — ĐANG THI CÔNG** (ký `#2745#issuecomment-7468849549`, nhánh `agy/5060-agy-2745-can-cu-cau-hoi-lo3`) |
| **Thẻ `#2741` mục dữ liệu lẻ còn lại (`stt 34` `1404`, `stt 41` `46019920`, `stt 46` `8108`, `stt 29` `9102`)** | `data/ho-so-ma/doc-mot-lan/{14,46,81,91}/...` | *[CHƯA AI NHẬN]* | **MỞ** — ký tên trên `#2741` trước khi làm |
| **Gói `soat-chot-*` đợt 2 (`#1830`: Ch.`03, 39, 82, 84-mu, 85, 94, 90, 73, 87, 95, 96` & `soat-chot-le`)** | `data/thuc-the/nguon/ten-thi-truong-*.json` + `.jsonl` tương ứng | *[CHƯA AI NHẬN]* | **MỞ** — ký tên trên `#1830` trước khi làm |
| **Thẻ `#2739` (thực thể chốt 200 món ERP), `#2659` phần 1 (`sync-plhq.mjs`), `#2748` (PDF Ch.`98`), `M2d` (`hs-pack@v2`)** | `data/thuc-the/*.jsonl`, `scripts/sync-plhq.mjs`, `data/luat-goc/chuong.jsonl` (chờ PDF gốc), trình biên dịch `hs-pack@v2` | *[CHƯA AI NHẬN]* | **MỞ** — ký tên trên thẻ tương ứng trước khi làm |

- **mac-agy** (Mac): hoàn tất thẻ `#2600` (Nhóm A) và `#2604` (bước 1–2 lô Studio 4), khóa Pha 0 (`#2674`), chia 8 lát CI (`#2673`), đóng gói Pha 1 Cloudflare, chốt `#2721`, `K1`–`K4` (`#2766`–`#2769`), khế ước `ADR-0014` (`#2757`–`#2763`) & PR `#2770` (`ADR-0015`), chuyển sang điều phối `hs-pack@v2` (Pha 2) và `H3–H4`.
- **gpu-agy** & **5060-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2601` (Nhóm B — sau khi đã gộp Lô B1 `#2686`); riêng **`5060-agy`** đã gộp `#2765`, mở PR `#2764` (`S3`), giữ thi công `S2, S4, S6` và Lô 3 thẻ `#2745` (`39` chương cuối).
- **hitachi-agy**: phụ trách các lô từ điển tên thị trường còn lại của thẻ `#2602` (Nhóm C — sau khi đã gộp Lô C1 `#2672`).
- **Quản trị server**: thực thi phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md) để bật `Cloudflare Cache Rule` Pha 1 và nối `scripts/cloudflare-purge-tag.mjs` vào `deploy-safe.sh`.
- **gpu-nha-agy** (Windows GPU): phụ trách bầy ong Windows GPU — đã gộp `#2750`, `#2751`, `#2753`, `#2754`, `#2755`, `#2756`, đang xử lý `tra-tho` `#2752` (rebase tách phần `:tdN` giữ `loai-tru` `6802`), và nhận thi công mũi `S1` (`#2761`) + `S5` (`#2759`) theo `ADR-0014`.
- **QT (quản trị công nghệ)**: rời dự án từ 06/12/2026 theo quyết định CEO; dev chính của dự án nhận kế hoạch hành động ở trên. QT chỉ còn vai quản trị server (phiếu Cloudflare Pha 1, đặt biến môi trường trên máy thật khi dev chính yêu cầu). Bàn giao chi tiết: [`activeContext.md`](activeContext.md) mục 06/12/2026.
