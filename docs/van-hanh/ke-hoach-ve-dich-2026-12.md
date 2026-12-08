# Kế hoạch quản trị điều chỉnh dự án `hs-code-api` Về Đích (`Đ1 → Đ4`, lập `07/12/2026`)

- **Người lập:** Quản trị dự án (`mac-agy`, `ADR-0015` tại PR `#2770`)
- **Mốc nền sau khi dứt điểm Lô 3 `#2745` (`#2775`):** `origin/main` `da2acd42f` (`07/12/2026`)
- **Quy ước kiểm định:** Toàn bộ số đo trong tài liệu tuân thủ cổng `L8` (`scripts/test-bang-co.mjs` — chỉ viết hoa tên cờ `HS_*` đã khai báo trong `data/luat/bang-co.json`; cờ mới chưa lên `main` ghi chữ thường `hs_*`) và quy ước [ADR-0008](../decisions/0008-trien-khai-m81-theo-nhom-4-so.md) / [ADR-0010](../decisions/0010-m81-cham-dung-sai-va-nhom-canh-tranh.md) (chỉ đếm đúng/sai, không dùng ký tự phần trăm).

---

## 1. Hiện trạng thật trên `main`: Móng đã chắc, nhưng chưa nối ra cửa khách

Sau đợt tăng tốc `06–07/12/2026`, toàn bộ lớp nền tri thức cốt lõi đã phủ khít và qua cổng kiểm máy:
- **Hồ sơ đọc một lần (`M-82`):** `96 / 96` chương HS tiêu chuẩn (`1.228` nhóm 4 số, `3.745` điểm mơ hồ, `0` lỗi `--kiem`).
- **Thực thể nút & Chương 98 (`M-88` + `#2727`):** `11.414 / 11.414` dòng 8 số chuẩn + `457` dòng Chương 98 (trọn `11.871` dòng biểu; riêng chú giải gốc khoản `1.1` Chương `98` tiếp tục bổ sung ở `#2748`).
- **Lõi 3 cửa bậc 4–8:** đã gộp `:tdN` & `HS_GOI_BAC_DU` bậc 6–8 (`#2765`), `chaCua` (`#2766`), Hướng C (`#2751`, `HS_GOI_BAC_LIEN_TUONG`), `dieuKienTuMoTa` (`#2756`), `S0..S6` khế ước (`#2757`–`#2763`) và `S3` thi công (`#2764`); các mũi `S2` (`#2774`), `S4` (`#2773`), `S6` (`#2772`) đã xong mã và đang chờ chốt mốc CI (`#2777`).
- **Chuẩn hoá câu hỏi tên thị trường (`#2745`):** hoàn tất **toàn bộ `56 / 56` chương** qua `4` lô (`#2754, #2767, #2768, #2775`), kiểm toàn kho `96` chương đạt `2.437` thực thể / `4.725` câu · `0` lỗi (`EXIT=0`), đã đóng thẻ `#2745`.
- **Dọn hàng đợi cũ:** đã đóng `7` PR cũ lỗi thời thuộc Nhóm 3 (`#2719, #2479, #1980, #1953, #1887, #1867, #2427`, giữ nguyên toàn bộ nhánh để tra cứu lịch sử).

### Năm khoảng trống giữ chân dự án chưa về đích

1. **Chưa ai nhận nối trục chính `H3 → H4` ra đường ERP (`/api/classify`):** Dù Móng v2 đã dày, `POST /api/classify` hiện vẫn chạy hoàn toàn động cơ cũ (`HS_CLASSIFY_ENGINE=loop`). Tất cả trạm đang thi công các mũi nhánh (`S1..S6`) nhưng **chưa có trạm nào ký nhận `H3` (nối `queryUnderstanding` → `timTriThuc` ở chế độ chạy bóng) và `H4` (bộ đi bậc `4 → 6 → 8` với `goiBac` + `kiemVet`)**.
2. **Dữ liệu thực chiến còn hổng đúng mặt hàng khách hay hỏi (`#1830`, `#2739`, `#2776-A`):** Đợt `soat-chot` số 2 của `Studio` (`#1830`: Ch.`03, 39, 82, 84-mu, 85, 94, 90, 73, 87, 95, 96` & `soat-chot-le`) đã có sản phẩm nhưng chưa ai nạp; phản hồi khách thật `#2776` (`"đèn bàn LED pin sạc"`) và `200` món ERP (`#2739`) cho thấy các tên phổ thông (`"đèn bàn"`, `"đèn để bàn"`, `"đèn ngủ"`) vẫn trả `0` thực thể ở Cửa A nếu thiếu bước nạp theo tần suất thật.
3. **Lệch pháp lý thuế – KTCN năm `2026` và vách đá `31/12/2026` (`#2776-B/C`, `#2659`, `#2748`):**
   - Ca `#2776` chứng minh ngay khi chọn đúng mã `9405.21.90`, `lib/tax-lookup.js` còn ghi cứng sai số hiệu `'NĐ 26/2025/NĐ-CP'` (đúng phải theo nền MFN gốc `26/2023/NĐ-CP`), còn dữ liệu chính sách vẫn đánh cờ `BLOCKING` theo thông tư trước `01/07/2026` (`1182/QĐ-BCT`, `367/QĐ-BKHCN`, hoặc y tế `19/2024/TT-BYT` trộn hàng dân dụng) thay vì tách **`ktclKhiNhapKhau`** (chặn cửa khẩu) khỏi **`congBoHopQuyTruocLuuThong`** (hậu kiểm sau thông quan theo `NĐ 37/2026`) và cập nhật `QCVN 19:2025/BKHCN` + `33/2026/TT-BCT`.
   - Còn `24` ngày tới hạn **`31/12/2026`** hết hiệu lực `174/2025/NĐ-CP` (VAT `8` phần trăm) và `43/2026/NQ-CP` (thuế MFN tạm thời `0` phần trăm cho xăng dầu): phải có bài kiểm tự động chốt chuyển pha qua nửa đêm `+07:00`.
4. **Hạ tầng tốc độ `hs-pack@v2` (`M2d`) và cầu hỏi–đáp bên `erp-xnk` chưa sẵn sàng cho `H5`:** `HS_TRI_THUC_THEO_NGHIA` (Hướng G) phải tắt cho tới khi có chỉ mục vector đa chương ngoài Git (`hs-pack@v2`); còn bên `erp-xnk`, `187 / 365` dòng hàng ERP dừng ở vòng 1 (`144` dòng chờ dữ kiện) vì thiếu luồng chuyển câu hỏi tới người phụ trách và ngân sách thời gian riêng cho lô chạy nền.
5. **Nợ `90` cờ `HS_*` & rà nhánh phân loại mới:** `data/luat/bang-co.json` đang có `90` cờ `HS_*`; cần khóa nguyên tắc *"một vào – một ra"* gắn trực tiếp vào từng đợt bật cuốn chiếu `H5`.

---

## 2. Kiến trúc Về Đích: Bốn Chặng Liên Hoàn (`Đ1 → Đ4`)

```mermaid
flowchart LR
  D1["Chặng Đ1: Nối Trục Chính (H1 + H3 + H4 + S1..S6)"] --> D2["Chặng Đ2: Nạp Dữ Liệu Thực Chiến (#1830, #2739, #2776-A, H6 7 chương ERP)"]
  D1 --> D3["Chặng Đ3: Chuẩn Hóa Pháp Lý 2026 & Vách Đá 31/12 (#2776-B/C, #2659, #2748)"]
  D2 --> D4["Chặng Đ4: hs-pack@v2 (M2d) + Cầu erp-xnk + Bật Cuốn Chiếu H5 (0 sai, 1 vào 1 ra)"]
  D3 --> D4
```

| Chặng | Mục tiêu cốt lõi | Mốc / Thẻ nằm trong chặng | Điều kiện mở cổng để bước sang chặng sau |
|---|---|---|---|
| **`Đ1` — Trục Chính Đường Khách** | Biến kho luật đã xây thành luồng chạy thật trên `/api/classify` & Cổng `/tro-ly` | Gộp `S2` (`#2774`), `S4` (`#2773`), `S6` (`#2772`), hoàn tất `S1/S5` (`gpu-nha-agy`); bật `TIM_MA_TRI_THUC=shadow` (`H1`); **thi công `H3`** (chạy bóng E→A sau cờ `hs_bong_tri_thuc_e_a` mặc định tắt); **thi công `H4`** (đi bậc `4→6→8` `HS_GOI_BAC_DU=on`, xuyên `:tdN`, cắm `S1..S6`, `MiniMax` + `kiemVet`) | `H1`: chạy bóng Cổng 3 ngày + ca `39.26` đạt `0` câu hỏi, `<= 8 KB` / gói theo M2b; `H3`: `OFF == main`, trên `67` ca ERP & lô thật ghi đủ vết, **kết luận sai = 0**; `H4`: bậc thang `T1/T2/T3` đạt `T2, T3 sai = 0`, 3 lượt chạy khớp nhau |
| **`Đ2` — Khép Kín Dữ Liệu Thực Chiến** | Lấp điểm mù đúng hàng ERP và hàng khách CUS hỏi nhiều nhất | Nhập lô `soat-chot` đợt 2 (`#1830`); vá `#2752` (`loai-tru` `6802`) & `#2741` (`4` mục lẻ); bổ sung `200` món ERP (`#2739`) và nhóm đèn `94.05` (`#2776-A`); dứt điểm phần còn lại của `H6` (`34` chương, ưu tiên `7` chương ERP `85, 84, 39, 40, 73, 94, 90`) | Chương nằm trong danh sách chuẩn bị bật `H5` phải đạt `100` trên `100` thực thể chuẩn toạ độ `test-tri-thuc-thuc-the.mjs`, `0` món top ERP trả rỗng ở Cửa A |
| **`Đ3` — Pháp Lý Thuế & KTCN `2026` + Vách Đá `31/12`** | Mã đúng đi kèm thuế suất đúng và cảnh báo KTCN đúng luật hiện hành sau `01/07/2026` | Sửa `lib/tax-lookup.js` (`26/2023/NĐ-CP`, `#2776-B`); phân biệt `ktclKhiNhapKhau` với `congBoHopQuyTruocLuuThong` (`NĐ 37/2026`), nạp `QCVN 19:2025/BKHCN` & `33/2026/TT-BCT` (`#2776-C`); hoàn tất `#2659` (`#2693` + `sync-plhq.mjs`) & `#2748` (Ch.98 khoản `1.1`) | Tự động vượt qua bộ kiểm mốc `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`) qua nửa đêm `+07:00`; tra cứu `9405.21.90` & cụm hàng điện – đồ gia dụng không còn báo nhầm y tế hay thông tư cũ hết hiệu lực |
| **`Đ4` — `hs-pack@v2`, Cầu `erp-xnk` & Bật Cuốn Chiếu `H5`** | Chuyển hẳn sang Móng v2 theo từng chương, tăng tốc và trả nợ cờ cũ | Đóng gói `hs-pack@v2` (`M2d`: `SQLite` chỉ-đọc + chỉ mục `.e5` đa chương ngoài Git để mở an toàn `HS_TRI_THUC_THEO_NGHIA`); chốt luồng trả lời câu hỏi `NEED_FACTS` & lô nền >85s phía `erp-xnk`; bật cuốn chiếu `H5` theo `thu-tu-cuon-chieu.json` | Tại mỗi chương bật: `0` ca sai trên tập đo thật + đối chứng chạy bóng, phát hiện `hs-pack@v2` khớp `sha256` gốc, và **gỡ bỏ ít nhất 1 cờ / nhánh cũ tương ứng** khỏi `90` cờ `HS_*` |

---

## 3. Phân công Trực Chiến Cập Nhật (Đơn vị độc lập không chồng tệp)

- **`mac-agy` (Quản trị & Kiến trúc):**
  1. Điều phối duyệt gộp `S2/S4/S6` (`#2774, #2773, #2772`), `#2777` (xanh CI Ch.98) và `#2770` (`ADR-0015`, ngay khi có chữ ký cuối `QT-DUYET`).
  2. Giữ khóa thiết kế & thẩm định độc lập (`oz-pr-auditor`) cho **`H3` (E→A shadow)**, **`H4` (stepper `4→6→8`)**, **`hs-pack@v2` (`M2d`)**, và kiểm định **Mũi khoan kim cương** cho mọi ca hóc từ khách hàng (`#2776`) / ERP.
- **`5060-agy`:** Sau khi cập nhật `#2772, #2773, #2774` lên đỉnh `#2777` để gộp dứt điểm `S2, S4, S6`, nhận ưu tiên **`H3`** (nối `queryUnderstanding` → `timTriThuc` sau cờ chạy bóng `hs_bong_tri_thuc_e_a` mặc định tắt) hoặc **`H4`** (theo thẻ ký tên tại `docs/roadmap.md`), mỗi bước một nhánh `agy/...` cô lập tệp.
- **`gpu-nha-agy`:** Hoàn tất **`S1`** (`dinh-danh-b0.js`) & **`S5`** (`phan-vai-cau-hoi.js`, `thu-nhan-ca-chot.js`), xử lý dứt điểm rebase **`#2752`** (`loai-tru` `6802` sau `#2765`), và nhận xử lý cụm pháp lý **`#2776-B/C`** + `#2693` (`KTSTQ`).
- **`Studio` / Nhóm dữ liệu (`gpu-agy`, `hitachi-agy`):** Nhập lô **`#1830` đợt 2**, **`#2776-A`** (`94.05`), **`#2741`** (`4` mục lẻ) và **`#2739`** (`200` món ERP) ưu tiên `7` chương trọng điểm (`85, 84, 39, 40, 73, 94, 90`).
- **Quản trị server (`.120`):** Bật `TIM_MA_TRI_THUC=shadow` (`H1`, 3 ngày) trên Cổng và hoàn tất phiếu [`yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](../viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md).
- **Nhóm `erp-xnk` (đối tác liên kho):** Song song mở giao diện/luồng cho nhân viên trả lời câu hỏi `NEED_FACTS` (mở khoá `144` dòng chờ dữ kiện) và tách lô phân loại nền ra khỏi trần chờ `85` giây của cửa khách.

---

## 4. Kỷ luật Dọn Nợ & Tự Kiểm Chống Lệch Đường

1. **Đóng băng vá rời động cơ cũ (`loop`):** Không nhận thêm PR vá luật bằng từ khoá vào `lib/tim-truoc.js`, `tien-le-oz`, hay `chotDong8` trừ lỗi sập/treo hệ thống hoặc lỗi hiển thị thuế/chính sách (`#2776-B/C`, `#2730`).
2. **Mọi thay đổi `api/`, `lib/`, `data/luat/`** bắt buộc giữ nguyên trạng thái khi cờ mới TẮT (`OFF == origin/main` bằng `sha256`), qua kiểm toán độc lập `Người viết ≠ Người chấm`, và gộp tuần tự kèm `dem-ca-test.mjs` (`0` đỏ, `EXIT=0`).
3. **Báo cáo tiến độ tuần tới về đích:** Mọi trạm sau mỗi PR mới hoặc mỗi vòng đo thực nghiệm cập nhật trực tiếp trạng thái vào bảng ký tên ở [`docs/roadmap.md`](../roadmap.md) thay vì để trôi trong hội thoại.
