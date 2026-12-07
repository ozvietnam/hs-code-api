# Bàn giao ca — hs-code-api

Tệp này ghi **việc đang dở và điều người sau cần biết ngay**. Mục mới nhất ở trên. Mỗi mục ngắn; chi tiết trỏ sang PR,
ADR, thẻ. Lộ trình dài hạn: `docs/backlog/README.md` và bảng việc Paperclip và [`roadmap.md`](roadmap.md).

---

## 07/12/2026 đêm — Chốt `ADR-0016` (`#2811`), gộp `#2803/#2809/#2813`, mở `#2814` & chia ô việc `3` trạm (`a581f06a4`)

- **Đã gộp thêm lên `origin/main` (`a581f06a4`, sau mốc `0e7cfed6c`):**
  - `#2803` (`d23991036`, `gpu-nha-agy`): thi công xong `S1` (`lib/tri-thuc/dinh-danh-b0.js`).
  - `#2809` (`6894f6a06`, `5060-agy`): đồng bộ `roadmap` & `activeContext`.
  - `#2811` (`c6efc7c2d`, `mac-agy`): chốt [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md) v2 & khế ước `S1b` thước *"Nhắm mắt vẽ hàng"* + trần bậc mở dần `0 / 2 / 4 / 8`.
  - `#2813` (`a581f06a4`, `gpu-nha-agy`): nâng cấp `HS_GOI_BAC_DU=1` kéo cạnh `PHAN_VE`/`AP_DUNG` cho `8483/8409` và khép trọn `chuGiaiDich` + `cauDanTren` cho `#2741` `stt 21` (`6001`); kiểm chứng `OFF == main` trên toàn biểu `1.269 / 1.269` nhóm.
- **PR đã ký `MAC-AGY-DUYET` + bật tự động gộp / đang chờ CI:**
  - `#2810` (`47ca2dfe4`, `5060-agy`, `HS_CHINH_SACH_MO_TA_HEP`) và `#2804` (`3d76fe6fa`, `gpu-nha-agy`, `S5` `phan-vai-cau-hoi.js` + `thu-nhan-ca-chot.js`) đều đã ký duyệt và đang chạy nốt lát `CI`.
  - `#2814` (`34cbc7d27`, `mac-agy`): thi công trọn `3` trụ cột `ADR-0016` (`cong-ban-chat-b0.js`, `hop-nhat-ung-vien.js` phủ `20 / 20` nhóm ở trung bình `14,40` nhóm/ca, `cham-nguoc-da-kenh.js` `soGhiDeKetLuan === 0`), đã qua kiểm toán độc lập `ĐẠT` (`570` ca xanh), chờ `CI` xanh & chữ ký duyệt chéo.
- **Đã đăng phản biện kiến trúc `4` điểm trên `Issue #2812`** (*bóc tách `Cloudflare R2/KV/Queues` vs `VPS` `hs-pack@v2` + `3` vùng an toàn cho `"1 Ca Đúng -> Nuôi Đủ 6 Con Đường"`*).
- **Chia ô việc kế tiếp (chi tiết xem bảng ở [`roadmap.md`](roadmap.md)):** `mac-agy` (chạy bóng `hs_cong_du_ban_chat_b0` sau `#2814` + `Đ4` `hs-pack@v2`); `5060-agy` (`#2791` Mục `1` + `#2659`); `gpu-nha-agy` (`3` mục còn lại `#2741` + `H6`/`#2739`).

---

## 07/12/2026 tối — Đưa `54` PR trong ngày lên `main` (`0e7cfed6c`), khép cụm `#2776`/`#2792`/`#2801` & chốt tồn kho mở

- **Đã gộp trọn lên `origin/main` (`0e7cfed6c`, sau mốc sáng `cffa2bd85`):**
  - **Khép nền `ADR-0014` & trục `Đ1`:** `#2775` (`#2745` Lô 3 — khép `56/56` chương `0` lỗi C1..C5), `#2777` (mốc Ch.98), `S2/S4/S6` (`#2774`, `#2773`, `#2772`), trục `Đ1` `H3` (`#2780` `HS_BONG_TRI_THUC_E_A`) + `H4` (`#2783` bộ đi bậc `4 → 6 → 8` xuyên `:tdN`), `#2752` (`loai-tru` lọc đích theo nhóm `#2741` `stt 24`), `#2805` (đo thực chứng gói bậc 4 `8 KB` vs nguyên văn + mũi khoan `H2` mở rộng `4` ca).
  - **Khép cụm `soat-chot` đợt 2 & lọc nhiễu `Đ2`:** `#2781` (`4` lô Ch.`03, 82, 95, lẻ` — `52` mục), `#2782` (Ch.`39, 94` + đèn bàn `#2776-A`), `#2793` (lọc `593` thực thể nhiễu `LIET_KE_SAU_TU_DAN` trên `62` chương), `#2806` (`soat-chot-84-mu` Ch.`84` — `62` mục).
  - **Khép trọn cụm `#2776`, `#2792`, `#2801`, `#2791` Mục 2 & vách đá `Đ3`:** `#2704`/`#2707`/`#2710`/`#2789` (hợp đồng câu hỏi + `HS_NGUONG_PHAN_NHOM`), `#2784` (`HS_CAN_CU_DA_THAY`), `#2785` (`HS_PN6_KHAC_SO_CHA`), `#2786` (`GET /api/gir`), `#2787` (chốt vách đá `31/12/2026 → 01/01/2027` `+07:00`), `#2788` (ECUS `200` ký tự), `#2790` (`tra_thue` `6` số trả kèm dòng `8` số), `#2795` (breadcrumb `BT2026` sửa `7.943/11.682` mã), `#2796` (`HS_CHINH_SACH_IN_DUC_TIEN` `07/2023/TT-NHNN`), `#2797` (cặp dễ nhầm POM/PLC/Ch.94/`MT-049`), `#2798` (`expandSearchQuery` + từ điển POM), `#2800` (FTA/ACFTA dấu phẩy thập phân, cứu `12.535` ô), `#2802` (`hs_tree?compact=1` + nguyên văn `chuong:39:kq:6..9` trong `phaiDoc`), `#2807` (`#2801` chặn câu hỏi lạc đề 6 số cho 5 ca ERP), `#2808` (`#2791` Mục 2 `HS_NHAN_DIEN_MODEL_MO_RONG` mặc định tắt).
- **Tồn kho thực tế còn mở (cuối ngày `07/12/2026`):**
  1. **PR đang chạy CI chờ gộp (`đã kiểm toán độc lập ĐẠT`, không còn `tra-tho`):** `#2810` (`5060-agy` — `#2794` Mục 2 `HS_CHINH_SACH_MO_TA_HEP` mặc định tắt, hạ có điều kiện kèm `dieuKienMoTa` cho PCCC/phòng nổ trên dòng `"Loại khác"`), `#2803` (`S1` `dinh-danh-b0.js`, đã đồng bộ lên `0e7cfed6c`) và `#2804` (`S5` `phan-vai-cau-hoi.js` + `thu-nhan-ca-chot.js`, xếp gộp ngay sau `#2803`).
  2. **Việc CUS `07/12` còn lại:** `#2791` Mục 1 (guard phân nhóm 6 số có 1 dòng 8 số duy nhất sau cờ L1).
  3. **Đầu việc mở chặng `Đ2`–`Đ4` & vận hành server:** `#2741` (`stt 34` `1404`, `46` `8108`, `21` `6001`, `41` `46019920`), `#2739` (`200` món ERP), `#2659` (`sync-plhq.mjs`), `#2748` (chờ văn bản gốc mục 1–2 Chương `98`), `Đ4` `hs-pack@v2` (`mac-agy`), và phiếu Quản trị server (`TIM_MA_TRI_THUC=shadow`, `HS_BONG_TRI_THUC_E_A=shadow`, Cloudflare Pha 1).

---

## 07/12/2026 — Tư lệnh `mac-agy` nhận quyền Quản trị & Khóa duyệt (`ADR-0015`); thông đường `20` `PR` lên `main`

- **Quyết định CEO (`08:02+07` 07/12/2026):** Giao **Tư lệnh `mac-agy`** làm **Quản trị dự án & Người được quyền Duyệt gộp** trên `ozvietnam/hs-code-api` ([ADR-0015](decisions/0015-ban-giao-quyen-quan-tri-va-duyet-mac-agy.md)), bổ sung khóa công khai `.github/qt-duyet/mac-agy-duyet.pub.pem` (`MAC-AGY-DUYET`) song song với khóa `QT-DUYET`.
- **Đã gộp sạch `20` `PR` lên `main` (`cffa2bd85`, sau `14` `PR` sáng nay + `#2759` `S5` + `#2727` Ch.98 + `#2760` `S6` + `#2764` `S3` + `#2730` `health 429` + `#2771` `roadmap`):** toàn bộ lõi cây tri thức, `S0..S6` khế ước + `S3` thi công đã lên `main`.
- **Tồn kho trước mặt:** `#2775` (`#2745` Lô 3 — `39` chương cuối, đã soát `ĐẠT` chờ nốt `test-shard`), `#2772` (`S6`), `#2773` (`S4`), `#2774` (`S2` cần rebase `cffa2bd85`), `#2752` (`tra-tho` tách phần trùng `#2765`), Issue `#2776` (đèn bàn `LED` pin sạc đã bóc `3` gói việc), và rà `18` `PR` cũ trước `06/12`.

---

## 07/12/2026 sáng — Gộp 14 PR (#2721, #2765/#2766, #2754–#2758, #2761–#2763, #2767–#2769) lên main (`0de0d7aa4`), khóa bảng ký tên liên trạm & chạy Lô 3 `#2745`

- **14 PR nền tảng vừa lên `origin/main` (`0de0d7aa4`) sáng `07/12/2026`:**
  - **PLHQ & Lõi tri thức bậc 4–8 (gỡ nút nghẽn H2 & tiền điều kiện H4):** `#2721` (`mac-agy` — `searchByTen` ưu tiên văn bản còn hiệu lực), `#2765` (`5060-agy` — mở `334` nút `:tdN` cứu `1.205` dòng 8 số + `1.453` bản ghi `doc-mot-lan`, mở `HS_GOI_BAC_DU` mặc định tắt sang bậc 6–8 cứu `673` điều kiện anh em, thêm cổng chứng minh loại trừ anh em `kiemLoaiTruAnhEm` trên `5.170` nút `"Loại khác"`), `#2766` (`mac-agy` `K1` — nối chuỗi `chaCua` trong `cauDanTren` cho `17.033` nút phi tiền tố như `nhom:2309:ct:41`), `#2756` (`gpu-nha-agy` — hỗ trợ `dieuKienTuMoTa` trong `dungTenChot` + `kiem-mo-ta-ngoai-ten.mjs`).
  - **Chuẩn hóa dữ liệu thực thể `#2745` (`17 / 56` chương trọng điểm đã lên `main`, `4.285 / 4.725` câu `0` lỗi):** `#2754` (`gpu-nha-agy`, `13` chương Lô 1–2), `#2767` (`mac-agy` `K2`, nạp `80` mục `CAN_DIEU_KIEN` `soat-chot-84` + `#2745` Ch.`39, 84`), `#2768` (`mac-agy` `K4`, gỡ chốt mù `t85:1574` sang `DUNG_HOI` bậc 8 + `#2745` Ch.`73, 85`).
  - **Tài liệu điều phối & Khế ước `ADR-0014`:** `#2755` (`gpu-nha-agy`, roadmap 6 điều chỉnh), `#2769` (`mac-agy` `K3`, mũi khoan Lô 2 [`mui-khoan/cum-erp-8481-8538-4016.md`](mui-khoan/cum-erp-8481-8538-4016.md) và 5 điều chỉnh kế hoạch `H2–H6` [`van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md`](van-hanh/dieu-chinh-ke-hoach-tu-mui-khoan-lo2-2026-12-07.md) — nhấn mạnh giữ `HS_TRI_THUC_THEO_NGHIA` tắt cho tới khi phủ chỉ mục E5 đa chương), `#2763` (`S0` `ADR-0014`), và `4 / 6` khế ước đã lên `main` (`#2761` `S1`, `#2757` `S2`, `#2762` `S3`, `#2758` `S4`).
- **Bảng ký tên khóa việc liên trạm (chống làm trùng — bắt buộc ký tên trên thẻ trước khi mở nhánh):**
  - **`S1` (`#2761`, `dinh-danh-b0.js`) & `S5` (`#2759`, `phan-vai-cau-hoi.js`, `thu-nhan-ca-chot.js`):** đã ký nhận bởi **`gpu-nha-agy`**.
  - **`S2` (`#2757`, `hang-phuc-hop.js`, `may-chu-bo-phan.js`), `S3` (`#2762` / PR `#2764`, `dinh-tuyen-loai-khac.js`, `vai-tro-cau.jsonl`), `S4` (`#2758`, `trong-so-rui-ro.js`), `S6` (`#2760`, `goi-bao-ve-to-khai.js`):** đã ký nhận bởi **`5060-agy`**.
  - **Thẻ `#2745` Lô 3 (`39` chương còn lại, `227` thực thể / `440` câu):** đã ký khóa cứng bởi **`5060-agy`** (`#2745#issuecomment-7468849549`, nhánh `agy/5060-agy-2745-can-cu-cau-hoi-lo3`) để khép kín trọn `56 / 56` chương trên toàn kho.
- **Đầu việc mở còn trống (chưa trạm nào khóa — ai nhận phải ký comment trên thẻ trước khi mở nhánh):**
  1. `#2741` các mục dữ liệu luật lẻ còn lại (`stt 34` nhóm `1404`, `stt 41` `46019920` đối chiếu `chuong:46:cg:1`, `stt 46` nhóm `8108`, `stt 29` nhóm `9102`).
  2. `#1830` nạp tiếp gói `soat-chot-*` đợt 2 của Studio (Ch.`03, 39, 82, 84-mu, 85, 94, 90, 73, 87, 95, 96` và `soat-chot-le`) theo chuẩn `dieuKienTuMoTa` (`#2756`, `#2767`).
  3. `#2739` (thực thể có mã chốt cho các chương khách hỏi nhiều ưu tiên theo `200` món ERP trong `data/thuc-the/*.jsonl`), `#2659` phần 1 (`scripts/sync-plhq.mjs` đồng bộ manifest 13 tệp), `#2748` (chờ PDF gốc khoản `1.1` Chương `98`), và `M2d` (`hs-pack@v2`).

---

## 06/12/2026 tối — Bầy ong gpu-nha-agy (#2750–#2754), khóa 6 gợi ý vào roadmap & phát hiện moTa ngoài ten (#1830)

- **Bầy ong `gpu-nha-agy` mở cụm `5` PR (`#2750`–`#2754`) nối thẳng vào kế hoạch H1–H6:**
  - `#2750` (`agy/gpu-nha-agy-h2-van-dien-tu-va-ke-hoach`): hoàn tất mũi khoan H2 `"Van điện từ 6V"` + `2` ca đối chiếu tại [`mui-khoan/van-dien-tu-6v.md`](mui-khoan/van-dien-tu-6v.md), rà soát `22` PR ([`van-hanh/ra-soat-22-pr-va-dieu-chinh-ke-hoach-2026-12-06.md`](van-hanh/ra-soat-22-pr-va-dieu-chinh-ke-hoach-2026-12-06.md)), cập nhật phủ từ điển tên thị trường lên **`62 / 96` chương** (còn `34 / 96`) và khóa `6` điều chỉnh H1–H6 vào [`roadmap.md`](roadmap.md).
  - `#2751`: nối Hướng C (`hs_goi_bac_lien_tuong`, `lib/tri-thuc/lien-tuong.js`) + vá `OZV-2524` (`maKhac` xét toàn bộ danh sách `r.thucThe` thay vì cắt top `5`) — **đã nhận chữ ký `QT-DUYET` trên `#1830`**.
  - `#2752`: sửa lọc đích theo nhóm trong `loai-tru` (`stt 24` nhóm `6802`) và hỗ trợ nút tiêu đề quốc gia `:tdN` trong `goiBac` / `kiemVet`.
  - `#2753`: hạ tầng `#2745` + trường `dieuKienTuMoTa` (đọc vào `GIA_DINH_MO_TA` của thực thể) + sửa chốt hẹp `t84:0016` (`"Van điện từ"`).
  - `#2754`: lô mở đường cuốn chiếu chuẩn hóa `canCuCau` câu hỏi `#2745` đồng bộ cả `nguon/` lẫn `.jsonl` cho `13` chương đầu (`{15, 40, 82, 61, 62, 90, 94, 87, 83, 64, 70, 48, 63}`).
- **Rà soát ký `QT-DUYET` và điểm chờ từ `#1830`:**
  - Đã ký `QT-DUYET`: `#2717` (C2 Ngủ đêm), `#2721` (D2a `searchByTen` ưu tiên văn bản còn hiệu lực), `#2751` (Hướng C + `OZV-2524`).
  - Đang chờ giải trình/bổ sung: `#2727` (yêu cầu làm rõ `420` nghìn dòng Chương `98` khi kho chưa có chú giải gốc) và `#2730` (yêu cầu làm rõ/chứng minh `OFF == main`).
- **Phát hiện điểm mù `moTa` ngoài `ten` (`#1830` & `t84:0016`):**
  - Số đo QT trên `#1830` chỉ ra **`149 / 185`** mục Chương `84` chốt thẳng 8 số có `moTa` mang chữ điều kiện nằm ngoài `ten` — khớp với ca `"Van điện từ"` (`t84:0016`) ở H2.
  - Hướng xử lý: chuẩn hóa qua trường `dieuKienTuMoTa` (`#2753`, đưa vào `GIA_DINH_MO_TA` của thực thể) và phối hợp với gói Studio `bo-sung-so-2/soat-chot-84/`.

---

## 06/12/2026 — QT bàn giao dự án cho dev chính; kế hoạch đưa Móng v2 ra đường ERP

CEO quyết 06/12: QT rời dự án, dev chính của dự án làm tiếp. Kế hoạch hành động nằm ở [`roadmap.md`](roadmap.md) mục "Kế hoạch hành động: đưa Móng v2 ra đường ERP" (bước H1–H6). Việc kế ngay: **H1** (nợ của M2b) và **H2** (một ca "Van điện từ 6V" đi trọn bằng tay qua ba cửa).

- **Vì sao bàn giao.** Hai ngày 05–06/12 QT cho viết và đo một động cơ mới (`#2738`) mà không đối chiếu ADR-0013: lấy ứng viên từ `tim-truoc` (hướng F), soát từng nhóm 4 số riêng lẻ, đo bằng Haiku và qwen trên đề dựng từ luật. Lệch quyết định ở cả ba chỗ. Chi tiết và số đo: bình luận của QT trên `#2738` ngày 06/12.
- **Trạng thái các PR, thẻ QT để lại:**

  | PR / thẻ | Trạng thái | Đề nghị cho dev chính |
  |---|---|---|
  | `#2738` động cơ đa hướng (`qt/da-huong`, `0097e0290`) | **đã đóng** 06/12, không gộp; nhánh còn giữ | Lệch ADR-0013, không dùng làm nền. Lấy lại được từ nhánh nếu cần: `lib/llm-gpu-nha.js` (gọi mô hình máy nhà) và bài kiểm G1 / G2 làm ca ngược. Phần đi bậc 4 làm mới theo H4 |
  | `#1894` bậc thang 4→6→8 trong `lib/do-thi` (`qt/bac-thang-adr4`, 25/11) | **đã đóng** 06/12, lỗi thời | Đã được ADR-0011, ADR-0013 thay cách làm |
  | `#2734` `HS_MO_HINH_CO_DINH` cố định một kênh, một mẫu (`qt/mo-hinh-co-dinh`) | mở, chưa ký | Có ích cho cổng "ba lượt chạy khớp nhau" của H4. Dev chính quyết gộp hay đóng |
  | `#2747` ngưỡng vòng sửa (`HS_NGAN_SACH_VONG_3`) | **đã gộp** 06/12, cờ mặc định tắt, chưa bật trên máy thật | Gốc: ngân sách một món 85 giây mà ngưỡng mở vòng sửa vẫn 80 giây nên vòng sửa không bao giờ chạy từ 17/11. Đo trên 41 dòng hết giờ (mã `#2719`, cờ bật): 25 lượt giải trình chạy, 0 lượt đổi mã, gỡ 11 báo động giả, thời gian trung vị một dòng từ 26,8 lên 43,5 giây; phép đo có lẫn bộ lọc tiền lệ của `#2719`. Bật hay không do dev chính quyết kèm báo cáo bậc thang |
  | `#2719` (agy) lọc tiền lệ theo danh từ đầu + lọc phụ sổ tay bằng biểu thức chính quy | mở, QT **không ký** | Hai phần còn lại là so từ khoá để lọc; soát theo ADR-0005 trước khi quyết |
  | `#2748` số hoá chú giải Chương 98 | thẻ mở, nhãn `agy` | 264 dòng biểu trỏ "khoản 1.1 Chương 98" mà kho luật chưa có nguyên văn |
  | `#2741` | thẻ mở | Đã thêm dòng: đáp án `46019920` của bộ đề cần soát lại bằng `chuong:46:cg:1` và `chuong:46:cg:2:b` |

- **Điều đo được, dev chính nên biết:**
  - Lô ERP 05–06/12 (1.386 dòng, MiniMax): vòng 1 trung vị 14,6 giây; vòng 2 trung vị 20,9 giây; cả dòng trung vị 41,9 giây, dài nhất 77,5 giây; mọi dòng chạy đúng 2 vòng.
  - Khoá Gemini trả phí phục vụ 0 / 365 dòng của lô đó; chưa tìm nguyên nhân.
  - Kết quả động cơ cũ đổi giữa các lần chạy cùng một dòng (có dòng 6 lần chạy ra nhiều mã khác nhau), nên so trước–sau trên từng dòng phải chạy lặp.
  - Kho luật không có trường "loại câu": không phân biệt được câu loại trừ với câu "gồm …, trừ X" (ví dụ `nhom:4601:ct:6`). Cổng nào dựa vào loại câu phải có trường này trong dữ liệu trước.
  - Gói bậc: mô hình từng áp nhầm vế thứ hai của lời nhóm `bieu:3506` ("đóng gói bán lẻ không quá 1 kg") cho vế thứ nhất. Đây là chỗ khó đọc của dữ liệu, không phải lỗi động cơ.
- **Số đo thô** nằm trên máy dev trong mạng nhà, phiên làm việc trên cloud không với tới: `~/tmp/do-2719/` (67 dòng ERP, ba nhánh đo), `~/tmp/ks/` (kịch bản đưa 67 dòng qua cửa A: `cua-67b.mjs`, `cua-e.mjs`). Cần tệp nào thì nhắn QT chép sang kho riêng tư. Các lượt đo Haiku, qwen đã xoá; kết luận của chúng nằm trong bình luận trên `#2738`.
- **Khoá gộp.** PR đụng vùng khoá vẫn cần chữ ký `qt-duyet`; khoá ký đang ở máy của QT. Ai ký từ nay là việc CEO quyết. Trong lúc chờ, QT vẫn ký khi dev chính yêu cầu và PR có báo cáo bậc thang khớp sha.
  - Lúc bàn giao có 15 PR của người khác đã xanh mọi cổng, chỉ còn chờ chữ ký: `#2740`, `#2727`, `#2721`, `#2717`, `#2710`, `#2707`, `#2706`, `#2705`, `#2704`, `#2697`, `#2693`, `#2427`, `#1980`, `#1887`, `#1867` (đếm lại bằng `gh pr list` trước khi dùng). QT chưa soát nội dung các PR này. Dev chính xếp thứ tự theo kế hoạch hành động rồi gọi QT ký từng cái; PR nào không còn thuộc mốc nào thì đóng.
- **Việc nền đang chạy ngoài bảng mốc.** Dây chuyền AI Studio bổ sung sổ tay đợt 2 (repo `ozvietnam/bo-sung-so-2`, soạn và phản biện bằng hai dòng Gemini, máy kiểm `kiem.mjs`) vẫn chạy và báo kết quả về hộp thư của QT. Việc này không gắn mốc nào ở `roadmap.md`. Dev chính quyết: nhận kết quả vào một mốc, hoặc báo CEO dừng dây chuyền.
- **Bộ 67 dòng ERP** (tên hàng, mã giám đốc ERP soát, mã máy trả) cùng hai kịch bản đưa qua cửa A đã chép vào kho riêng tư `ozvietnam/khoan-khach-8485` (`erp-67-ca-2026-12-06.json`, `cua-67b.mjs`, `cua-e.mjs`) để dùng cho H2–H3.
- **QT còn giữ (vai quản trị server):** phiếu [`viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md); đặt biến môi trường trên máy thật khi dev chính yêu cầu (kể cả `TIM_MA_TRI_THUC=shadow` của H1).

---

## 05/12/2026 — Đồng bộ Móng v2 (ADR-0011..0013), phủ kín 96/96 chương + Chương 98 & chuẩn bị mốc 31/12/2026

- **Hiện trạng trên `origin/main` (`29e635cd5`):**
  - **Nền Móng (`M-82` + `M-88`):** giữ đủ **`96 / 96` chương tiêu chuẩn** (`01..97` trừ `77`) ở `data/ho-so-ma/doc-mot-lan/` và `data/thuc-the/` (`23.018` thực thể, phủ `11.414 / 11.414` dòng 8 số chuẩn); từ điển tên thị trường (`data/thuc-the/nguon/ten-thi-truong-*.json`) đã lên `main` **`41 / 96` chương**, còn **`55 / 96` chương** tiếp tục theo `#2601`, `#2602`.
  - **Các PR đã gộp ngày 05/12:** `#2688` (đồng bộ sổ `oz-wiki-plhq`), `#2696` (chặn đôn `HOI` vòng 1 thành `CHOT` 85 điểm sau cờ `HS_CHAN_CHOT_DONG_HOI_R1`), `#2698` (chặn vết bỏ bậc `BO_QUA_BAC`), `#2702` (chốt ảnh chụp A1/A2 05/12 vào bộ 50 ca), `#2703` (`boQuaCache` cho "Áp mã lại" + mã NCC tự khai), `#2708` (`engineVersion` + `onDinh` cho ERP, cờ `HS_FACTS_KHACH` mặc định tắt), `#2711` (cân lại trọng số `8` lát CI theo thời gian thật), `#2712` (`--fixture` đo A1 + bộ 50 ca thứ hai từ luật + tách 3 thùng ra 8 số / dừng 6 số / thật sự không ra mã).
- **Các PR mở ngày 05/12 (`#2714` danh sách việc đội agy, `#2715..#2728`, và đo `#2709`):**
  - **Phủ kín Chương `98` (`457` dòng ưu đãi quốc gia):** `#2726` (`[M-82]` đọc một lần Chương `98`, phản biện chéo `gemini-4-carbon-high` ↔ `claude-opus-5-5-medium`), `#2727` (hỗ trợ kiểm tra `chon-con-khong-ho-so` khi đủ `97` chương có mã `01..98` trừ `77`), `#2728` (`[M-88]` `457` nút thực thể `data/thuc-the/98.jsonl` + cổng chặn rò rỉ `hoiChuong98`).
  - **Lấp trống từ điển & bổ sung luật (`B1`, `B2`):**
    - `#2720` (`[M-88]` Lô B3–B7): bổ sung từ điển tên thị trường cho **`14` chương nhóm B** (`25, 29, 32..38, 68..70, 86, 88`) qua 2 bộ giải + trọng tài `Claude Opus` + dựng lại `39.jsonl`, `85.jsonl`; các chương còn lại trong nhóm **`55 / 96` chương** tiếp tục theo `#2601`, `#2602`.
    - `#2724` (`[M-82]` **B2**): bổ sung câu luật/ranh giới còn thiếu từ A1/A2 cho **`14` chương** (`02, 12, 20, 21, 22, 33, 34, 39, 48, 54, 56, 59, 85, 91`), giữ nguyên `vanTayGoi` và `nhom.nguoiDoc` gốc.
  - **Khoan ca dừng/sai (`A1`, `A2`, `A3`) & sửa sau cờ:** `#2718` (khoan `20` ca dừng 6 số A1 + `8` ca sai/không ra mã A2), `#2719` (`HS_NGAN_SACH_VONG_3`, `HS_CHOT_DONG_LOC_PHU` mặc định tắt), `#2715` (từ đồng nghĩa `xe cẩu` / `cẩu tự hành` / `cẩu tháp` trên `/api/search`), và **đo A3 cho `#2709`** (cập nhật lọc dòng biểu chung `19/2024/TT-BYT` + đưa dữ kiện đối tượng/evidence khách qua kiểm chứng bậc thang sau cờ).
  - **Móng v2 (`C1`, `C2`, ADR-0013) & cổng bảo vệ (`D1`, `D2`):**
    - `#2716` (**C1**): kịch bản chạy bóng `39.26` qua `3` công cụ Cổng (`tim_ma_hs`, `goi_bac`, `kiem_vet`, mỗi bậc dưới trần `8.192` byte, `0` câu hỏi thừa, ghi nhận `OZV-2524`).
    - `#2717` (**C2**): mô-đun Ngủ đêm GĐ 4 (`lib/tri-thuc/ngu-dem.js`) đối chiếu từ điển lớp `BO_TRO`, `0` ghi đè kết luận người đọc.
    - `#2723` (**D1**): cổng vân tay gói `scripts/kiem-van-tay-khi-sua-so-tay.mjs` chống quên cập nhật `vanTayGoi` ở nhóm đích/trỏ chéo khi sửa `data/so-tay/`.
    - `#2721` (**D2a**): `searchByTen` ưu tiên văn bản còn hiệu lực.
    - `#2722` (**D2b**): đối chiếu PDF Nguồn A cập nhật cột `cs` cho **`49` mã PVTM** (phiên bản **`v5-2026-12-05-pvtm`**), nâng `data/legal-docs.json` lên `113` văn bản, giữ nguyên `checks.dataFreshness` trên `/api/health`.
- **Chuẩn bị mốc `31/12/2026`, phần việc còn nợ & quy tắc số đo mới:**
  - **Hai chính sách hết hạn `2026-12-31` (`data/data-freshness.json`):** (1) giảm thuế GTGT `10` xuống `8` theo **`174/2025/NĐ-CP`** (`vatReduction`); (2) thuế NK ưu đãi `0` tạm thời cho xăng dầu và nguyên liệu sản xuất xăng dầu theo **`43/2026/NQ-CP`** (kéo dài `72/2026/NĐ-CP` và `25/2026/NQ-CP`; `mfnTemporaryFuel` trong `data/thue-tam-thoi.json`). Cần theo dõi văn bản gia hạn/thay thế trước `31/12/2026`; nếu không gia hạn, hệ thống tự lật mức áp và kẹp trần đệm tới `00:00:00+07:00` (`lib/cache-ttl-vn.js`, đối chiếu bằng `scripts/test-vat-3-muc-va-freshness.mjs` và `scripts/test-data-freshness.mjs`).
  - **Phụ lục Nguồn A còn nợ ở cột `cs` của `data/tax.json` (`tariff.lastCheckedAt` giữ `2026-11-12`):** **`749` dòng** dẫn `23/2019/QĐ-TTg` (chờ đối chiếu phụ lục **`31/2026/QĐ-TTg`**) và **`1.315` dòng** dẫn `12/2022/TT-BGTVT` / `62/2024/TT-BGTVT` (chờ đối chiếu phụ lục **`49/2026/TT-BXD`**).
  - **Quy tắc số đo phân loại mới:** giữ nguyên quy tắc **`0` dùng ký tự phần trăm** trong mọi báo cáo số đo phân loại mới — báo bậc thang `T1 / T2 / T3` theo 3 ô `đúng / sai / dừng hỏi` bằng số lần dùng và số ca theo ADR-0004 và `#2714`.

---

## 04/12/2026 — Mốc lịch sử 96/96 chương M-82 + M-88, hoàn tất Pha 0 (#2674) & bàn giao Pha 1 Cloudflare

- **Hoàn thành trọn 96/96 chương nền Móng trên `origin/main` (`d39040ffd`):**
  - **Đọc một lần (`M-82`, `data/ho-so-ma/doc-mot-lan/`):** đủ **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77` dự phòng WCO), gồm `1.228` nhóm 4 số, `3.745` điểm mơ hồ và `83` tệp `ten-khac.jsonl`, `0` lỗi `--kiem` toàn kho (`test-doc-mot-lan-toan-kho.mjs`, khoá sổ ở `#2676`, `#2677`, `#2681`, `#2682`).
  - **Thực thể Móng v2 (`M-88`, `data/thuc-the/`):** đủ **`96 / 96` chương HS tiêu chuẩn** (`01..97` trừ `77`), tổng `23.018` thực thể, phủ khít **`11.414 / 11.414` dòng 8 số** của 96 chương tiêu chuẩn (riêng `457` dòng ưu đãi quốc gia `Chương 98` nằm ngoài 96 chương; tổng biểu `11.871` dòng) — khoá sổ ở `#2679`, `#2680`, `#2683`, `#2685`.
  - **Từ điển tên thị trường 2 bộ giải + trọng tài (`data/thuc-the/nguon/ten-thi-truong-*.json`):** đã nạp lên `main` **`41 / 96` chương** (`15, 19, 20, 24, 39, 40, 42, 44, 48, 49, 52–67, 71–74, 76, 80–85, 87, 90, 94, 96`) với `5.487` thực thể tên thị trường (`2.585` đồng thuận 2 bộ giải, `672` qua trọng tài, `2.230` thực thể cần hỏi khách từ `2.231` mục nguồn) sau khi gộp trọn Nhóm A (`#2637`, `#2642`, `#2675`, `#2679`, `#2683`), Nhóm B Lô B1 (`#2686`) và Nhóm C Lô C1 (`#2672`). Còn **`55 / 96` chương** đang đi tiếp ở `#2601`, `#2602` và lô Studio 4.
- **Hạ tầng CI & An toàn biên trước mốc 31/12/2026 (đã gộp lên `main`):**
  - `#2673`: chia `test-all.yml` thành `8` lát CI song song, kéo thời gian chạy từ `98` phút xuống dưới `20` phút (~`14` phút).
  - `#2684` & `#2678`: chặn `GIAI_CHONG.cap` sai kiểu + phòng thủ cổng 8 (`#2585`), và cố định `16` chương bản chụp V1.5 để không gãy khi mở rộng chương mới.
  - `#2674` (`d39040ffd`): hoàn tất **Pha 0** — chuyển mốc hết hạn `vat-reduction.js` và `data-freshness.js` sang `23:59:59.999+07:00` đồng bộ `thue-tam-thoi.js`, kẹp trần `Cache-Control` tới `00:00:00+07:00` (`lib/cache-ttl-vn.js`), ép cứng `Cache-Control: private, no-store` + gỡ `Cache-Tag` + kiểm `CORS` theo danh sách nguồn khi có `Authorization`, và phát `Access-Control-Allow-Origin: *` + `Cache-Tag` (`hs-public-data`, `hs-tax`, `hs-tax-<ma4>`) cho lượt đọc công khai khuyết danh (`test-pha0-mui-gio-cache.mjs` `39/39`).
- **Đóng gói bàn giao Pha 1 Cloudflare Edge Cache:**
  - Đầu nối rút-cắm xóa đệm theo nhãn `scripts/cloudflare-purge-tag.mjs` (đọc `CF_ZONE_ID`, `CF_CACHE_PURGE_TOKEN`, hỗ trợ `--tags` và `--dry-run`).
  - Sổ tay vận hành [`van-hanh/pha-1-cloudflare-cache-rule.md`](van-hanh/pha-1-cloudflare-cache-rule.md) và phiếu yêu cầu quản trị server [`viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md) (tuân thủ lưu ý của QT trên `#2674`: Cloudflare không tách khoá theo `Vary: Origin`, nên `Cache Rule` chỉ đệm lượt `GET`/`HEAD` không mang `Authorization` của các đầu nối công khai đã trả `*`, ở chế độ `Use cache-control header if present, bypass cache if not`).
- **Việc kế tiếp ngay:**
  1. Quản trị server thực thi phiếu `yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md` bật `Cache Rule` Pha 1, nối `cloudflare-purge-tag.mjs` vào `deploy-safe.sh` và đánh dấu checklist `HIT` / `BYPASS`.
  2. Đi nốt `55 / 96` chương từ điển tên thị trường (`#2601`, `#2602`).
  3. Triển khai **Pha 2 (`hs-pack@v2`)**: trình biên dịch ảnh chụp bất biến `SQLite` chỉ-đọc + gói nút tối đa `8 KB` + dời tệp `.e5.json` khỏi Git, trước khi mở chạy bóng **Pha 3** sau cờ `L1`.

---

## 30/11/2026 — Móng v2 đa hướng (ADR-0013): Chương 39 đủ ba khâu trên máy thật

- Kế hoạch: [`ke-hoach-mong-v2.md`](ke-hoach-mong-v2.md). Nhật ký khoan từng bước: [`mong-v2/nhat-ky-khoan-c39.md`](mong-v2/nhat-ky-khoan-c39.md), bước 1–9. Dòng việc máy đi bảng M-83 đã dừng.
- **Đã gộp và đang chạy trên máy thật.** Mọi cửa đều chỉ chạy khi gọi đúng chế độ hoặc có khoá; đường cũ không đổi.

  | PR | Nội dung |
  |---|---|
  | #2568 | lõi `lib/tri-thuc/` (ghim toạ độ, chỉ mục FTS5) |
  | #2570 | lớp thực thể Ch.39, `data/thuc-the/39.jsonl`, 99 thực thể, 4 mã chốt |
  | #2571 | khâu 1 `/api/search?che_do=tri_thuc` |
  | #2572 | khâu 2 `GET /api/goi-bac` và khâu 3 `POST /api/kiem-vet`, cửa kín |

- **Mốc** (bước 8–9 nhật ký khoan): MiniMax 3.1 Flash chỉ dùng ba cửa, ca "móng tay giả" → 39269099, 0 câu hỏi, kiểm vết đạt, gói ≤ 8.168 B.
  - Qua mã Cổng (ozplugin#646): 4/8 lần đạt trọn; 2 lần kẹt ở khuôn JSON của bài đo; 2 lần hỏng vì 503.
- **Việc kế, cần người trực:**
  1. Gộp ozplugin#646. Ba công cụ nằm sau cờ `TIM_MA_TRI_THUC`; cờ trống thì Cổng không đổi.
  2. Đặt `shadow` cho 39.26.
  3. Đo `/tro-ly` bằng MiniMax trên bản thử có cờ `on`. Phải đạt bước này rồi mới tính đạt mốc.
- **Còn treo:**
  - Thợ 5060 (Qoder) chưa trả lời việc lõi liên tưởng (#2493).
  - Tên khác Gemma đợt 2 (84 thực thể, 1.177 tên) có tên sai (CMC/HPMC, "hạt nhựa"); cần mô hình mạnh soát trước khi nạp. Sửa bộ dựng (ghép cần tên gốc luật ở một bên) để ở nhánh cục bộ `qt/m86-ten-khac-c39b` trên .131.
  - MiniMax đã đi bảng 1.641 thực thể của 16 chương (`~/tu-dien/ket-qua.jsonl` trên .131, chưa vào repo). Mỗi chương phải qua quy trình như Ch.39 mới được nạp.

---

## 28/11/2026 — Đổi cách làm móng sang "đọc một lần" (ADR-0011, M-82)

- **Cách làm mới**: đọc một lần từ chương xuống 8 số, mô hình mạnh khác phản biện có soát 5 luật, chấm đúng/sai. Cách M-81 cũ (hàng đợi từng nhóm, cổng ép đúng, soi Gemma, điểm trung bình) đã bỏ; ADR-0010 chỉ còn giữ mục chấm đúng/sai và gói đủ luật. Lộ trình mới ở [`roadmap.md`](roadmap.md).
- **Đã gộp**: Ch.39, 40, 85, 94. Nhóm vàng của cả bốn chương đều 0 lần ra mã sai. Tầng tên khác của 4 chương. Sổ tay tra sai. Tổng quan nghiên cứu.
- **Đang dở**:
  - #2494 Ch.84: 86/86 nhóm, 84.71 đã sửa; chờ agy phản biện 51 nhóm.
  - Ch.73 và Ch.87: chờ phản biện.
  - Ch.90: gpu-agy đang đọc.
  - Thợ mới 5060-agy: #2493.
- **Hạ tầng**: J2 (hs-agent VM 211) đã sửa khuôn (#2485) và đồng bộ main (#2474), LLM là gpu-nha. `public/community-data.json` dựng lại (#2499) vì bài kiểm 7 ngày.
- **Hàng đợi M-81 dừng hẳn**: khoá `m81-nhom/*` và PR #2479 nháp chờ dọn.

---

## 25/11/2026 — Cập nhật bàn giao ca (đồng bộ sau GĐ2 & ADR-0004)

- **Luật cao nhất hiệu lực:** [`ADR-0004`](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md) (CEO duyệt 22/11/2026) — đi đúng trình tự 6 Quy tắc, đo bậc thang T1/T2/T3; vòng sửa tầng 4 số theo [`docs/tang-4so/LUAT-DO.md`](tang-4so/LUAT-DO.md).
- **Trạng thái cờ `HS_*`:** nguồn sự thật về mặc định mã, `Dockerfile` và cờ bóng là [`data/luat/bang-co.json`](../data/luat/bang-co.json) (L8). Trên máy thật, QT xác nhận (bình luận PR `#1866`, 25/11) môi trường đang đặt `HS_TIM_TRUOC=on`, `HS_TIM_TRUOC_NAP=0`, `HS_CHOT_SOM_CO_KIEM=on`, `HS_HOI_THEO_SO_TAY=on`, `HS_SO_TAY=full` (mặc định trong mã của 3 cờ đồ thị đầu vẫn là `tắt`/`off` theo `bang-co.json`); trạng thái `HS_HO_SO` chốt tắt bóng ở PR `#1884`. Kiểm kê & lộ trình gộp/gỡ 79 → 45 cờ xem [`docs/van-hanh/de-xuat-gop-cong-tac-2026-11.md`](van-hanh/de-xuat-gop-cong-tac-2026-11.md) (`#1865`, đã gộp).
- **Tiến độ đồ thị (GĐ1–GĐ5):** GĐ1 bảng cạnh xong; GĐ2 đạt mục tiêu tiền xử lý (`#1869` QT duyệt 25/11 chờ gộp; bỏ `moRongUngVien` theo `#1875` đã đóng — cạnh C5/C6 chỉ dùng ở GĐ3 để phân biệt giữa các ứng viên đã có); GĐ3–5 đã dựng cô lập chờ đo qua Cổng thật trên kênh đo riêng (`#1866`); bộ kiểm `v3` giữ ngoài repo.
- **Việc song song còn nợ ([`docs/soat-du-lieu-2026-11.md`](soat-du-lieu-2026-11.md)):** đối chiếu phụ lục `31/2026/QĐ-TTg` (749 dòng `cs` dẫn `23/2019/QĐ-TTg`) + `49/2026/TT-BXD` (1.315 dòng `cs` dẫn `12/2022`/`62/2024/TT-BGTVT`) trong `tax.json`; bổ sung tiền lệ sau `20/08/2026` (gồm ký hiệu `TB-KĐHQ`); chuẩn bị hạn **31/12/2026** (hết hạn kéo dài GTGT 8% và MFN xăng dầu 0% theo NQ 43/2026/NQ-CP).

---

## 21/11/2026 — Mẫu tiêu chí 6 số (G6-0 / G6-1): 8481, 8412 + cổng máy (ADR-0003)

**Đã làm (PR nhánh `qt/G6-0-mau-tieu-chi-6-so`, PR #1549, trên main sau #1539):** `tieuChi6` khuôn g6@1 cho 8481 (6 mục) và 8412
(12 mục), áp bằng `node scripts/goi-soan-tieu-chi-6.mjs --ap`. Bảng cạnh thêm loại C10 (3.186 cạnh từ 511 nhóm; 14 cạnh mang
khoá dữ kiện C13). Cổng `scripts/kiem-tieu-chi-6.mjs` (mã lỗi + cảnh báo khai tại `lib/do-thi/tieu-chi-6.js`, xem `--ma-loi`; vòng 2 thêm phủ vế; 21/11 thêm luật hỏi đặc tính CHI_HOI_MUC_DICH) + `scripts/test-tieu-chi-6.mjs` trong `npm test`.
Hướng dẫn cho AI soạn: [`docs/giao-viec/do-thi/SOAN-TIEU-CHI-6-SO.md`](giao-viec/do-thi/SOAN-TIEU-CHI-6-SO.md).

**CHƯA đổi đầu vào LLM nào.** `soTayBlock()` (khối sổ tay vòng 2) không đọc `tieuChi6`. `HS_HOI_THEO_SO_TAY` (đang tắt) khi bật
sẽ lấy căn cứ câu hỏi phân nhóm của 8481 / 8412 từ `tieuChi6`. Mục mới mang nhãn `AI_DA_KIEM`: động cơ hồ sơ chưa đọc.

**Thử nhân bản bằng `ag/gemini-3-flash`:** lần 1 (3 nhóm, [báo cáo](giao-viec/do-thi/thu-nhan-ban-1/BAO-CAO.md)); lần 2 (5 nhóm ×
3 lần × 5 vòng, 223 lượt gọi, [báo cáo](giao-viec/do-thi/thu-nhan-ban-2/BAO-CAO.md)): vòng cuối 3/5/4 nhóm qua, chấm lại bằng cổng
cuối 1/5/3. **Chưa đạt tiêu chí chạy loạt** (≥ 4/5 ở cả 3 lần, 0 lỗi lọt). Không có mô hình pro miễn phí trên 9Router. Việc kế:
bổ sung tu-vung `chatLieu` "da thuộc" + khoá "dạng tấm"; chạy lại 5 × 3 với cổng cuối; nhóm tiêu đề ghép để mô hình mạnh / người soát.

---

## 21/11/2026 — Đồ thị tri thức, giai đoạn 1: bảng cạnh máy sinh (ADR-0002)

**Kế hoạch CEO duyệt 21/11:** [`docs/ke-hoach-do-thi-tri-thuc-hs.md`](ke-hoach-do-thi-tri-thuc-hs.md). Quyết định:
[`docs/decisions/0002-do-thi-tri-thuc-tim-chon-nhom-di-canh-xuong-ma.md`](decisions/0002-do-thi-tri-thuc-tim-chon-nhom-di-canh-xuong-ma.md).

**Đã làm (PR nhánh `qt/do-thi-gd1-bang-canh`):** `lib/do-thi/` dựng bảng cạnh trong RAM từ tệp gốc (không LLM, không sửa
tệp gốc): C5 5.196 · C6 5.196 (đảo C5, 3.947 chiều sổ bên kia chưa ghi) · C7 3.267 · C8 1.609 · C11 18.951 (8.914 mức 6 số,
10.037 mức 8 số) · chỉ mục C1 gộp 21.269 cụm · hàm C14 `tienLeUngHo()`. Lệnh `node scripts/dung-bang-canh.mjs`; cổng
`scripts/test-bang-canh.mjs` trong `npm test`. Số đếm: `data/do-thi/thong-ke.json`; xếp hạng lượng hàng:
`data/do-thi/xep-hang-luong-hang.json` (93 nhóm chiếm 80% số dòng tờ khai mẫu).

**CHƯA nối đường khách nào.** `data/luat/dau-noi.json` kho `bangCanh`: mọi đường khai `khong`. Không thêm cờ `HS_*` (mốc 75 cờ).

**Việc kế:** giai đoạn 0 (số nền trên máy thật, QT) → giai đoạn 2 (tìm ứng viên đủ nguồn, mọi hàm tìm đọc bảng C1 gộp).
Trước khi nối: quyết cách nạp bảng lúc khởi động (dựng ~7,5 giây, ~100 MB RAM); đo tỉ lệ kéo oan của `moRongUngVien()`;
xử 17 cụm mâu thuẫn nhóm giữa các kho cụm từ. Nối `tienLeUngHo()` vào cả bốn nhánh dừng sớm (`nhanhBoQua`).
**Một vào – một ra:** giai đoạn nào bật thật phải kèm danh sách gỡ (kế hoạch mục 6.1).

---

## 21/11/2026 — Tìm trước, đoán sau (`HS_TIM_TRUOC`, mặc định TẮT)

**Đã làm (PR nhánh `qt/tim-truoc-doan-sau`):** `lib/tim-truoc.js` — trước vòng 1 của động cơ hai vòng, máy tìm tất định
trong kho bằng mô tả + tên ngắn (5 hàm tìm sẵn có, gộp bằng bỏ phiếu theo thứ hạng), đưa top 5 nhóm kèm bằng chứng vào
đầu vào vòng 1 (≤ 1.500 ký tự, lời dặn hệ thống không đổi). Nạp thêm các nhóm đó + tối đa 2 nhóm dễ nhầm theo cạnh sổ
tay hai chiều vào `gather()` là tuỳ chọn `HS_TIM_TRUOC_NAP` (mặc định 0 = không nạp, CEO 21/11). Công cụ đo trong container: `scripts/do-phan-loai-tom-tat.mjs` + 3 tệp ca `scripts/ca-do/`.

**Số đã có (không LLM, 2.000 dòng gold bỏ-một-dòng, bản chặt: tắt alias, bỏ dòng trùng tên):** nhóm đúng nằm trong khối
vòng 1 ở 82,8–84,0%; bộ van khí nén 8481: 74/74. Chi phí (LLM giả, 98 dòng): tìm trước ~1,3 giây; vòng 1 thêm ~1.160 ký
tự; gói vòng 2 không đổi ở mặc định `HS_TIM_TRUOC_NAP=0` (với 5: từ ~5,5 nghìn lên ~22 nghìn ký tự).

**CHƯA đo bằng LLM thật.** QT bật trên máy thật rồi chạy `scripts/do-phan-loai-tom-tat.mjs` với 3 tệp ca, so trước / sau
(L1). Xấu hơn thì tắt trước, sửa sau.

**Việc kế (không nằm trong PR):** kho từ đồng nghĩa tiếng Việt cho `searchOzByKeyword` / `searchPrecedents`; chỉ mục chữ
cho sổ tay / chú giải; sửa `tieuChi6`.

---

## 21/11/2026 — Luật đường khách (ADR-0001)

**Đã làm:** viết 11 luật L1–L11 (`docs/luat-duong-khach.md`), hai bảng nguồn sự thật (`data/luat/dau-noi.json`,
`data/luat/bang-co.json`), bốn cổng máy trong `npm test` + CI `Luat L1`, mẫu PR. Sửa các câu lỗi thời trong
`CLAUDE.md`, `AGENTS.md`, `docs/TONG-QUAN.md`, `docs/backlog/08`, `docs/van-hanh/bat-ho-so-shadow.md`.

**Đang đỏ, đã khai ngoại lệ có thẻ:**

| Chỗ | Thẻ |
|---|---|
| `/api/identify` chưa đọc sổ tay nhóm / sổ PN6; câu hỏi theo bảng chương | OZV-1670 |
| `/api/classify`: câu hỏi do LLM viết khi `HS_HOI_THEO_SO_TAY` còn tắt (mặc định); nhánh `earlyExitHoiTuR1` bỏ sổ tay | OZV-1707 |
| `lib/classify-guards.js` (động cơ cũ) đổ chuỗi của LLM thành câu hỏi | OZV-1707 |
| `soTay.outcome` khởi tạo bằng `"NONE"` (L6) | OZV-1707 |

**Hạn sắp tới:**

- ~~27/11/2026 — `HS_HO_SO=shadow` tới ngày xét~~ → **QT quyết TẮT 25/11** (40 lượt, bản nháp 96,8%, quá ít để kết luận;
  số ở `bang-co.json`). Động cơ hồ sơ giữ nguyên mã, nối lại ở giai đoạn 5 của kế hoạch đồ thị.

**Người gộp PR kế tiếp cần biết:**

- `HS_HOI_THEO_SO_TAY` (PR #1523, #1524) đã ở `main`, đang TẮT. Trưa 21/11 QT bật thử trên máy thật rồi phải tắt: ca
  van khí nén 5/2 động cơ dừng sớm ở `8412.21`, khách bị hỏi theo sổ nhóm 84.12. **Không bật lại** cho tới khi nhánh
  dừng sớm sửa xong (OZV-1707) và ca này ra đúng nhóm 84.81 (L3 bổ sung, L11).
- PR đang mở đụng tệp gọi LLM (`lib/identify.js`, `lib/engine-loop.js`…): thêm vào thân PR một dòng trả lời L1.

**Chưa làm, ghi ở ADR-0001 mục "Việc tiếp theo":** cờ `LLM_*` chưa vào bảng cờ; khung "tắt = như main" dùng chung;
nguồn tìm kiếm dự phòng cho máy thật.
