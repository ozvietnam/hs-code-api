# Kiểm kê thực chứng 4 tệp Việc 4 và 69 đường `routes.json` Việc 5 (`#3228`)

- **Mốc đối chiếu:** `origin/main` `e58d84d89` (ngày `25/12/2026`).
- **Phạm vi:** Thực hiện **Việc 4** (xác thực thực chứng 4 tệp `lib/` ghi nhận ở phiếu `#3228`) và **Việc 5** (lập bảng đầy đủ `69` mục trong `routes.json` đối chiếu `16` tệp `api/*.js`, `lib/public-access.js`, `lib/public-llm.js`, `data/luat/dau-noi.json`, `docs/huong-dan-ai-tra-ma.md`, `public/openapi.json` và `cloudflare/5-dao/cua-worker.mjs`).
- **Nguyên tắc an toàn:** Chỉ kiểm kê và đề xuất — **không xóa mù tệp `lib/`** và **không gỡ đường đang có bên gọi**. Mọi thay đổi gỡ cờ `doiQuyetDinhLLM: true` hoặc sửa `routes.json` đều thuộc **Làn 2** (`scripts/lan-duyet.mjs`), cần quản trị server (QT) xác nhận số đo / nhật ký truy cập `30` ngày trên `.120`.

---

## Phần A — Xác thực thực chứng 4 tệp Việc 4

Trong phiếu giao việc `#3228` (lập tại mốc cũ `8b79405b`), 4 tệp dưới đây được liệt kê tạm là *"không có `api/`/`lib/` nào gọi (chỉ `scripts/`)"*. Kết quả quét thực chứng đồ thị `require` / `require.resolve` / `import` và grep toàn kho trên `origin/main` (`e58d84d89`) cho thấy **3 trên 4 tệp thực tế đang có nơi nạp trực tiếp trong `lib/` (và bắc cầu từ `api/`)**, còn **1 tệp duy nhất (`lib/do-thi/hoi-truoc-4so.js`) không có nơi gọi trong `api/`/`lib/` nhưng đang được `17` script (gồm `16` cổng test CI) trực tiếp nạp**.

### A.1. Bảng đếm thực chứng số nơi gọi

> Quy ước đếm: **nạp thật** = câu lệnh `require(...)`, `require.resolve(...)` hoặc `import` còn hiệu lực (không tính chú thích); **nhắc tên** = xuất hiện trong chú thích, danh sách kiểm thử hoặc bảng đấu nối.

| Tệp | `api/` (trực tiếp) | `lib/` (nạp thật / chuỗi bắc cầu) | `scripts/` (nạp thật / nhắc tên) | `tests/` | `cloudflare/` | Cờ trong `data/luat/bang-co.json` | Đọc chú giải thô? | Kết luận |
|---|---|---|---|---:|---:|---|---|---|
| `lib/do-thi/doi-ma-nguon.js` | `0` (bắc cầu từ `api/classify.js`, `api/suggest.js`) | **`1` nạp thật**: `lib/ban-chat/tang-can-cu.js:11` (→ `the-ban-chat.js` → `luat-dung-thong-bao.js` → `bo-di-bac/tien-le-va-hop-dong.js` → `bong-pheu-h4.js` & `noi-ghep-chuoi.js`) | `1` nạp thật (`test-doi-ma-nguon.mjs`) · `2` nhắc (`danh-sach-test.txt`, `kiem-hop-dong-s10-the-ban-chat.mjs`) | `0` | `0` | Không có cờ riêng (chạy gián tiếp dưới `HS_THE_BAN_CHAT`, `HS_BONG_PHEU_7_KENH`, `HS_GHEP_CHUOI` — đều mặc định tắt) | **Không** (chỉ đọc bảng đổi `data/luat-goc/doi-ma.json`) | **GIỮ (CẤM XÓA)** |
| `lib/do-thi/hoi-truoc-4so.js` | `0` | **`0`** (cô lập hoàn toàn khỏi đường khách) | **`17` nạp thật** (`16` tệp `scripts/test-*.mjs` trong `danh-sach-test.txt` + `demo-hoi-truoc-4so.mjs`) · `2` nhắc (`danh-sach-test.txt`, `chay-danh-sach-test.mjs`) | `0` | `0` | Không có cờ | **CÓ** (`require('../chu-giai-goc')` + đọc `chu-giai-heading.json`, `chu-giai-chuong.json`, `notes.json`) | **TẠM GIỮ — GỠ THEO LỘ TRÌNH** |
| `lib/tim-cgct.js` | `0` (bắc cầu từ `api/classify.js`, `server.js`) | **`1` nạp thật**: `lib/tim-truoc.js:98` (→ `engine-loop.js` → `classify.js` → `api/classify.js`; và `server.js`) · `1` nhắc (`lib/nguon-loai.js:64`) | **`3` nạp thật** (`scripts/ho-so-ma/goi-nhom.mjs:56` qua `require.resolve`, `test-tim-cgct.mjs`, `test-gd2-toc-do-parity.mjs`) · `5` nhắc (`danh-sach-test.txt`, `chay-danh-sach-test.mjs`, `di-bang/chay-do-v1-0.mjs`, `ho-so-ma/goi-chuong.mjs`, `test-suggest-classify-parity.mjs`) | `0` | `0` | **`HS_TIM_CGCT`** (mặc định `tắt`, `doiQuyetDinhLLM: true`, chủ `QT`, chỉ chạy khi `HS_TIM_TRUOC` bật) | **CÓ** (đọc `chu-giai-heading.json`, `explanatory-notes.json` — tệp cuối cùng đọc `explanatory-notes.json` trong `lib/`) | **GIỮ (KHÔNG TỰ GỠ)** |
| `lib/tri-thuc/ca-tuong-tu.js` | `0` (bắc cầu từ `api/classify.js`) | **`1` nạp thật**: `lib/engine-loop.js:68` (gọi tại `gather()` dòng `858` và `1004` → `classify.js` → `api/classify.js`) | **`4` nạp thật** (`phan-quyet/do-ca-tuong-tu.mjs`, `phan-quyet/nhung-ebti.mjs`, `test-ca-tuong-tu.mjs`, `test-rrf-bin48-va-cong-a.mjs`) · `2` nhắc (`danh-sach-test.txt`, `test-engine-loop-ca-tuong-tu.mjs`) | `0` | `0` | **`HS_CA_TUONG_TU`** (mặc định `off`, `doiQuyetDinhLLM: true`, chủ `GĐ hs-code-api`) | **Không** (chỉ tìm BM25 trên phán quyết EBTI `data/phan-quyet/ebti-en/*.jsonl.gz`, lớp `TIEN_LE`) | **GIỮ (KHÔNG TỰ GỠ)** |

### A.2. Kết luận và lộ trình chi tiết cho từng tệp

1. **`lib/do-thi/doi-ma-nguon.js` — GIỮ NGUYÊN (đang phục vụ đường khách và hệ thẻ bản chất ADR-0023):**
   - Không phải tệp mồ côi: `lib/ban-chat/tang-can-cu.js` nạp trực tiếp `doiMaNguon` để ánh xạ mã nguồn cũ sang nút luật gốc cho `lib/ban-chat/the-ban-chat.js` → `lib/ban-chat/luat-dung-thong-bao.js` → `lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js`.
   - Chuỗi này đã nối tới cả `api/classify.js` (qua `lib/tri-thuc/bong-pheu-h4.js` và `lib/tri-thuc/noi-ghep-chuoi.js`), `api/suggest.js` (qua `lib/tri-thuc/bong-pheu-h4.js`) lẫn công cụ hậu kiểm `lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js`.
   - Cũng được khai trong `data/luat/dau-noi.json` (`kho.bangCanh.moDun`), khoá hợp đồng ở `scripts/kiem-hop-dong-s10-the-ban-chat.mjs` (`DUOC_NAP`) và kiểm hằng ngày qua `scripts/test-doi-ma-nguon.mjs`.
   - **Hành động:** Giữ nguyên; không đụng tới trong phạm vi `#3228` vì mô-đun này không đọc chú giải thô.

2. **`lib/do-thi/hoi-truoc-4so.js` — TẠM GIỮ (tệp duy nhất chỉ còn script/test gọi, đồng thời là 1 trong 7 tệp nằm trong `CHO_PHEP_CHU_GIAI_GOC`):**
   - Thực sự có `0` nơi gọi trong `api/`, `lib/`, `tests/`, `cloudflare/`.
   - Tuy nhiên hiện có tới **`17` script nạp trực tiếp**, gồm `scripts/demo-hoi-truoc-4so.mjs` và **`16` tệp test trong `scripts/danh-sach-test.txt`**: `test-ca-doi-chung-vat-lieu.mjs`, `test-cuon-chieu-v1.mjs`, `test-hoi-theo-so-tay.mjs`, `test-hoi-truoc-4so.mjs`, `test-loai-tru-nhom.mjs`, `test-loai-tru-vat-lieu-san-pham.mjs`, `test-loai-tru-wco.mjs`, `test-mo-rong-ung-vien-so-tay.mjs`, `test-phan-biet-vat-lieu-t2.mjs`, `test-phan-biet-vat-lieu-t3.mjs`, `test-phan-biet-vat-lieu.mjs`, `test-so-tay-gates.mjs`, `test-so-tay-phan-nhom-6so.mjs`, `test-so-tay-questions.mjs`, `test-so-tay-runtime.mjs`, `test-so-tay.mjs`.
   - Ngoài ra tệp này đang `require('../chu-giai-goc')` và đọc thẳng `chu-giai-heading.json`, `chu-giai-chuong.json`, `notes.json`, nên đã được khoá vào danh sách chỉ giảm dần `CHO_PHEP_CHU_GIAI_GOC` (`7` tệp) của Việc 1.
   - **Lộ trình gỡ an toàn (PR riêng sau khi chốt dọn test `#1645`):** (1) Chuyển hoặc tách các ca kiểm còn bám `phanTichHoiTruoc4So` trong `16` tệp test kể trên sang kiểm trực tiếp sổ tay / bộ đi bậc H4–H5; (2) Gỡ đồng bộ `lib/do-thi/hoi-truoc-4so.js`, `scripts/demo-hoi-truoc-4so.mjs`, `scripts/test-hoi-truoc-4so.mjs`, mục tương ứng trong `scripts/danh-sach-test.txt`, `scripts/chay-danh-sach-test.mjs` và `data/luat/dau-noi.json`; (3) Rút khỏi `CHO_PHEP_CHU_GIAI_GOC` trong `scripts/test-chu-giai-goc.mjs` (hạ trần `7 → 6`).

3. **`lib/tim-cgct.js` — GIỮ (đang phục vụ cả cờ đường khách `HS_TIM_CGCT` lẫn toàn bộ dây chuyền `scripts/ho-so-ma/`):**
   - Trong `lib/`: được `lib/tim-truoc.js:98` gọi trực tiếp sau công tắc `HS_TIM_CGCT` (`data/luat/bang-co.json`, mặc định tắt, `doiQuyetDinhLLM: true`), đã khai trong `data/luat/dau-noi.json` (`kho.chuGiai.moDun` và đường `/api/classify`).
   - Trong `scripts/`: ngoài `scripts/test-tim-cgct.mjs` và `scripts/test-gd2-toc-do-parity.mjs`, tệp `scripts/ho-so-ma/goi-nhom.mjs:56` nạp động `require.resolve('../../lib/tim-cgct.js')` và xuất `timCgct` cho cả dây chuyền dựng và chấm gói nhóm/chương M-81/M-82 (`goi-chuong.mjs`, `doc-mot-lan.mjs`, `cong.mjs`, `so-diem.mjs`, `soi-chong.mjs`, `tach-dieu-kien.mjs`, `hang-doi-m81.mjs`, `test-dieu-kien.mjs`, `test-dieu-kien-soi-chong.mjs`, `test-doc-mot-lan.mjs`, `kiem-van-tay-khi-sua-so-tay.mjs`).
   - Điểm cần lưu ý cho mục tiêu *"Một nguồn tri thức"* (`#3228`): theo `lib/nguon-loai.js:64`, đây là **mắt xích cuối cùng** trong `lib/` còn đọc tệp `data/explanatory-notes.json` (`AI_CHUA_KIEM`, đã thu gọn còn 1 đoạn mỗi nhóm để xếp hạng ứng viên, không trả ra phản hồi).
   - **Lộ trình an toàn:** Không tự xóa. Nếu QT và CEO quyết định ngừng thử nghiệm `HS_TIM_CGCT` trên đường khách: mở PR **Làn 2** (`GO_CO_DOI_QUYET_DINH_LLM`) gỡ nhánh gọi từ `lib/tim-truoc.js` và cờ `HS_TIM_CGCT` khỏi `data/luat/bang-co.json` + `data/luat/dau-noi.json`, đồng thời **giữ nguyên hoặc chuyển hẳn** bộ tìm chỉ mục sang `scripts/ho-so-ma/` để không làm gãy `vanTayGoi` của M-81/M-82.

4. **`lib/tri-thuc/ca-tuong-tu.js` — GIỮ (đang phục vụ cờ đường khách `HS_CA_TUONG_TU` và 2 công cụ đo phán quyết EBTI):**
   - Trong `lib/`: được `lib/engine-loop.js:68` nạp lười và gọi trong `gather()` (`lib/engine-loop.js:858, 1004`) khi bật `HS_CA_TUONG_TU` (`data/luat/bang-co.json`, mặc định `off`, `doiQuyetDinhLLM: true`), khai tại `data/luat/dau-noi.json` (`kho.tienLe.moDun` và `/api/classify`).
   - Trong `scripts/`: phục vụ 2 công cụ đo/nhúng phán quyết EU (`scripts/phan-quyet/do-ca-tuong-tu.mjs`, `scripts/phan-quyet/nhung-ebti.mjs`) và 3 cổng kiểm (`scripts/test-ca-tuong-tu.mjs`, `scripts/test-engine-loop-ca-tuong-tu.mjs`, `scripts/test-rrf-bin48-va-cong-a.mjs`).
   - Không đọc chú giải thô (chỉ dùng kho phán quyết quốc tế `data/phan-quyet/ebti-en/*.jsonl.gz`, lớp `TIEN_LE`).
   - **Lộ trình an toàn:** Giữ nguyên tới khi QT hoàn tất đo cờ `HS_CA_TUONG_TU` bằng chuỗi mô hình máy thật trên bộ hội thoại chuẩn. Chỉ gỡ bằng PR **Làn 2** (`GO_CO_DOI_QUYET_DINH_LLM`) nếu sau khi đo quyết định bỏ kênh EBTI.

---

## Phần B — Bảng kiểm kê đầy đủ 69 mục `routes.json` và đối chiếu 16 tệp `api/*.js` (Việc 5)

Tổng quan cấu trúc định tuyến thực tế trên `origin/main` (`e58d84d89`):
- **`routes.json` gồm đúng `69` mục:** **`63` dòng `rewrites`** (`2` trang quản trị tĩnh `/admin` + `61` tuyến `/api/*`) và **`6` dòng `headers`** (tệp tĩnh công khai gốc).
- **`api/` có `16` tệp handler:** trong đó `1` tệp có dòng self-rewrite trong `routes.json` (`/api/so-tay-questions`) và **`15` đường gọi thẳng `/api/<ten-tep>`** không qua `rewrites` (như `/api/classify`, `/api/suggest`, `/api/identify`, `/api/tax`, `/api/notes`, `/api/search`, `/api/describe`, `/api/ho-so-ma`, …).
- Ngoài ra `api/dataset.js` có **`3` tài nguyên** chưa có dòng rewrite trong `routes.json` (`material_taxonomy`, `phai_doc`, `hieu_luc_sap_doi` — chỉ gọi qua `/api/dataset?resource=...`).

### B.1. Bảng đầy đủ 63 dòng `rewrites` trong `routes.json`

> Chú thích cột **Quyền truy cập** (đối chiếu `lib/public-access.js`, `lib/public-llm.js`, `api/*.js`):
> - `Công khai đọc`: GET/HEAD không cần token (mặc định bật, tắt khẩn cấp bằng `HS_PUBLIC_READ=false`).
> - `Công khai LLM`: POST không cần token (mặc định bật theo quyết định 09/10/2026, tắt khẩn cấp bằng `HS_PUBLIC_LLM=false`).
> - `Bearer`: đòi `Authorization: Bearer <HS_API_TOKEN hoặc HS_SERVICE_TOKENS>`.
> - `Chỉ khoá dịch vụ`: chỉ nhận `HS_SERVICE_TOKENS` (gửi `HS_API_TOKEN` trả `403 CHI_KHOA_DICH_VU`).
> - `Bearer + Admin`: đòi thêm `HS_ADMIN_TOKEN` (`requireAdmin`).

| STT | Method + Path (`source`) | Đích `destination` (Handler) | Công cụ Cổng OZ / ERP / Quản trị / Bên gọi đã thấy trong kho | Quyền truy cập | Ghi chú trùng / chồng chức năng |
|---:|---|---|---|---|---|
| 1 | `GET /admin` | `/admin/index.html` (tĩnh) | Giao diện Quản trị nội bộ (`public/admin/*.html`) · CF ép đi thẳng `.120` | Tĩnh (HTML không giữ mật khẩu; API gọi bên trong đòi Bearer) | Trùng với STT `2` |
| 2 | `GET /admin/` | `/admin/index.html` (tĩnh) | Bí danh có dấu `/` của `/admin` | Như STT `1` | **Bí danh thừa**: `server.js#compileSource` đã tự khớp `/?$` |
| 3 | `GET /api/kg_stats` | `/api/dataset?resource=kg_stats` (`api/dataset.js`) | OpenAPI · `api-guide.json` · Cổng/ERP (`dataset` `congGoi: true`) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`) | Giao thoa chỉ số với `/api/admin/overview` và `/api/data-quality` |
| 4 | `GET /api/conflicts` | `/api/dataset?resource=conflicts` (`api/dataset.js`) | OpenAPI · `public/admin/browse.html` · `huong-dan-ai-tra-ma.md` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`) | Cụm nhầm lẫn cùng `/api/confusion-pairs` và `/api/rui-ro-phan-loai` |
| 5 | `GET /api/precedents` | `/api/dataset?resource=precedents` (`api/dataset.js`) | OpenAPI · Cổng OZ (`tra_tien_le`) · `public/admin/browse.html` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`) | Cụm tiền lệ cùng `/api/oz-precedents`, `/api/wco-opinions`, `/api/products` |
| 6 | `POST /api/evidence-pack` | `/api/dataset?resource=evidence_pack` (`api/dataset.js`) | Cổng OZ / ERP (gói căn cứ soát/giải trình, `#337`) · CF ép `.120` | Bearer (KÍN) | Cùng nhóm căn cứ/giải trình với `/api/dispute-draft` và `/api/declaration-check` |
| 7 | `POST /api/kiem-vet` | `/api/dataset?resource=kiem_vet` (`api/dataset.js`) | Cổng OZ (`kiem_vet` / `kiem_trich_luat`, Móng v2 khâu 3) · CF ép `.120` | Bearer (KÍN) | Bộ 3 công cụ Móng v2 (`search?che_do=truong_hop`, `goi-bac`, `kiem-vet`) |
| 8 | `GET /api/goi-bac` | `/api/dataset?resource=goi_bac` (`api/dataset.js`) | Cổng OZ (`tra_cay_hs` / `goi_bac`, Móng v2 khâu 2) · CF ép `.120` | Bearer (KÍN) | Gói luật theo bậc; giao thoa một phần với `/api/tree` và `/api/notes` |
| 9 | `GET /api/confusion-pairs` | `/api/dataset?resource=confusion_pairs` (`api/dataset.js`) | OpenAPI (seed 220 cặp chưa duyệt) · CF ép `.120` | Bearer (KÍN — cố ý giữ kín) | Chồng miền với `/api/conflicts` (chờ CEO duyệt mới gộp hoặc mở) |
| 10 | `GET /api/admin/llm-cost` | `/api/dataset?resource=llm_cost` (`api/dataset.js`) | Quản trị vận hành (chi phí LLM lượt công khai, `#547`) | Bearer (KÍN) | Nhóm quản trị vận hành (`api/dataset.js`) |
| 11 | `GET /api/admin/ho-so-shadow` | `/api/dataset?resource=ho_so_shadow` (`api/dataset.js`) | Quản trị chạy bóng `HS_HO_SO` (`bao-cao-shadow.mjs`) | Bearer (KÍN) | **Nhóm shadow phân mảnh** (`HS_HO_SO` đã TẮT ngày `25/11/2026`) |
| 12 | `GET /api/admin/bong-tri-thuc-e-a` | `/api/dataset?resource=bong_tri_thuc_e_a` (`api/dataset.js`) | Quản trị chạy bóng `HS_BONG_TRI_THUC_E_A` (`#2779`) | Bearer (KÍN) | **Nhóm shadow phân mảnh** (đã chốt TẮT ngày `22/12/2026`, `#3230`) |
| 13 | `GET /api/admin/bong-pheu-7-kenh` | `/api/dataset?resource=bong_pheu_7_kenh` (`api/dataset.js`) | Quản trị chạy bóng `HS_BONG_PHEU_7_KENH` + 5 ô bản chất (`#3316`) | Bearer (KÍN) | **Nhóm shadow phân mảnh** (đang thu 5 ô bản chất trên `.120`, chưa tắt) |
| 14 | `GET /api/admin/bong-buoc-0-tra-web` | `/api/dataset?resource=bong_buoc_0_tra_web` (`api/dataset.js`) | Quản trị chạy bóng `HS_BUOC_0_TRA_WEB` (`#1830`) | Bearer (KÍN) | **Nhóm shadow phân mảnh** — có thể gom vào 1 đường quản trị shadow |
| 15 | `GET /api/admin/bong-s5-hoi-dap` | `/api/dataset?resource=bong_s5_hoi_dap` (`api/dataset.js`) | Quản trị chạy bóng `HS_HOI_DAP_PHAN_VAI` (`#1830 P1b`) | Bearer (KÍN) | **Nhóm shadow phân mảnh** — có thể gom vào 1 đường quản trị shadow |
| 16 | `GET /api/admin/xet-moc-bong-p1a` | `/api/dataset?resource=xet_moc_bong_p1a` (`api/dataset.js`) | Quản trị tổng hợp mốc 3 luồng shadow P1a (`#2904`) | Bearer (KÍN) | Điểm tổng hợp sẵn có để gom nhóm shadow STT `11`–`15` |
| 17 | `GET /api/admin/overview` | `/api/dataset?resource=admin_overview` (`api/dataset.js`) | `public/admin/index.html` · `api-guide.json` | Bearer (KÍN) | Dashboard tổng quản trị |
| 18 | `GET /api/versions` | `/api/tariff?op=versions` (`api/tariff.js`) | `public/admin/tariff.html` · `api-guide.json` · CF ép `.120` | Bearer (KÍN) | Trùng bí danh với STT `19` |
| 19 | `GET /api/versions/` | `/api/tariff?op=versions` (`api/tariff.js`) | Bí danh có dấu `/` của `/api/versions` | Bearer (KÍN) | **Bí danh thừa**: `server.js#compileSource` đã tự khớp `/?$` |
| 20 | `GET /api/version` | `/api/tariff?op=detail` (`api/tariff.js`) | `public/admin/tariff.html` · `api-guide.json` · CF ép `.120` | Bearer (KÍN) | Trùng bí danh với STT `21` |
| 21 | `GET /api/version/` | `/api/tariff?op=detail` (`api/tariff.js`) | Bí danh có dấu `/` của `/api/version` | Bearer (KÍN) | **Bí danh thừa**: `server.js#compileSource` đã tự khớp `/?$` |
| 22 | `GET /api/version/diff` | `/api/tariff?op=diff` (`api/tariff.js`) | `public/admin/tariff.html` · `api-guide.json` · CF ép `.120` | Bearer (KÍN) | Trùng bí danh với STT `23` |
| 23 | `GET /api/version-diff` | `/api/tariff?op=diff` (`api/tariff.js`) | Bí danh gạch nối của `/api/version/diff` · CF ép `.120` | Bearer (KÍN) | **Bí danh thừa**: `public/admin/tariff.html` không gọi đường này |
| 24 | `POST /api/customs-types/recommend` | `/api/customs-types?action=recommend` (`api/customs-types.js`) | ERP / `api-guide.json` (`dau-noi`: `congGoi: false`) | Bearer (KÍN vì method `POST` không qua `isPublicRead`) | Lưu ý `api-guide.json` đang ghi nhầm ví dụ `GET`; thực tế `api/customs-types.js:21` chỉ chạy nhánh `recommend` với `POST` |
| 25 | `GET /api/customs-types/:code` | `/api/customs-types?code=:code` (`api/customs-types.js`) | ERP / cộng đồng · `api-guide.json` · CF trực tiếp | Công khai đọc (`PUBLIC_ENDPOINTS`: `customs-types`) | Tra 1 mã loại hình QĐ 1357 |
| 26 | `GET /api/legal-docs/:code` | `/api/dataset?resource=legal_doc&code=:code` (`api/dataset.js`) | `public/index.html` · `api-guide.json` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `legal_doc`) | Tra chi tiết 1 văn bản; cùng miền với STT `27` |
| 27 | `GET /api/legal-docs` | `/api/dataset?resource=legal_docs` (`api/dataset.js`) | OpenAPI · `public/index.html` · `huong-dan-ai-tra-ma.md` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `legal_docs`) | Cụm pháp lý cùng `/api/legal-status` và `/api/ktcn-regime` |
| 28 | `POST /api/match` | `/api/search?mode=match` (`api/search.js`) | `public/index.html` · `api-guide.json` (`dau-noi`: `congGoi: false`) · CF ép `.120` | Công khai LLM (`requireAuthOrPublicLlm`) | **ĐÃ ĐÁNH DẤU NGỪNG DÙNG (`Deprecation: true`)**; thay bằng `POST /api/classify` |
| 29 | `POST /api/extract-specs` | `/api/classify?mode=extract_specs` (`api/classify.js`) | OpenAPI (`dau-noi`: `congGoi: false`) · CF ép `.120` | Bearer (KÍN) | Chồng bước hiểu hàng với `/api/identify` và `/api/search?che_do=truong_hop` |
| 30 | `POST /api/declaration-check` | `/api/classify?mode=check` (`api/classify.js`) | Cổng OZ / ERP (`soat_to_khai`, `congGoi: true`) · CF ép `.120` | Bearer (KÍN, giới hạn `HS_DECL_CHECK`) | Soát tờ khai trên mã đã có (gọi `evidence-pack` bên trong) |
| 31 | `POST /api/declaration-sheet` | `/api/describe?mode=sheet` (`api/describe.js`) | OpenAPI · ERP (`dau-noi`: `congGoi: false`) · CF ép `.120` | Bearer (KÍN, luôn `withPrivateData`) | Cụm hồ sơ/mô tả cùng `/api/describe` và `/api/ho-so` |
| 32 | `POST /api/ho-so` | `/api/describe?mode=ho_so` (`api/describe.js`) | OpenAPI (`dau-noi`: `congGoi: false`) · CF ép `.120` | Chỉ khoá dịch vụ (`HS_SERVICE_TOKENS`) | Cùng lõi `lib/ho-so/*` với `/api/describe` (cờ `HS_HO_SO` đang `off`) |
| 33 | `POST /api/dispute-draft` | `/api/describe?mode=dispute` (`api/describe.js`) | Cổng OZ / ERP (`soan_giai_trinh`, `congGoi: true`) · CF ép `.120` | Bearer (KÍN, luôn `withPrivateData`) | Cùng chuỗi giải trình với `/api/evidence-pack` |
| 34 | `POST /api/mkt/sourcing-assist` | `/api/describe?mode=sourcing` (`api/describe.js`) | Cổng OZ / `oz-mkt` (`congGoi: true`, cờ `HS_MKT_SOURCING`) · CF ép `.120` | Chỉ khoá dịch vụ (`HS_SERVICE_TOKENS`) | Nghiệp vụ tìm nguồn (ghép ké vào `api/describe.js`) |
| 35 | `GET /api/tree` | `/api/dataset?resource=hs_tree` (`api/dataset.js`) | OpenAPI · Cổng OZ (`tra_cay_hs`, có `phaiDoc`) · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `hs_tree`) | Giao thoa với `/api/goi-bac` và `/api/kg_chapter` |
| 36 | `GET /api/wco-opinions` | `/api/dataset?resource=wco_opinions` (`api/dataset.js`) | OpenAPI · Cổng OZ (`dataset`) · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `wco_opinions`) | Cụm tiền lệ cùng `/api/precedents` |
| 37 | `GET /api/rui-ro-phan-loai` | `/api/dataset?resource=rui_ro_phan_loai` (`api/dataset.js`) | OpenAPI · Cổng OZ / ERP (QĐ 2079) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `rui_ro_phan_loai`) | Cụm rủi ro/nhầm lẫn cùng `/api/conflicts` |
| 38 | `GET /api/demand` | `/api/dataset?resource=demand` (`api/dataset.js`) | OpenAPI · `oz-wiki-plhq` (báo cáo điểm mù) · CF ép `.120` (`no-store`) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `demand`, không đệm biên) | Ngoại lệ không tĩnh (tín hiệu nhu cầu ẩn danh) |
| 39 | `GET /api/declaration-fields` | `/api/dataset?resource=declaration_fields` (`api/dataset.js`) | OpenAPI · Cổng OZ / ERP (trường khai nhóm) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `declaration_fields`) | **Trùng nguồn với STT `40`** (`lib/declaration-fields.js`) và được bọc trong STT `41` |
| 40 | `GET /api/chapter-declaration-fields` | `/api/dataset?resource=chapter_declaration_fields` (`api/dataset.js`) | ERP / cổng tra cứu theo chương (không có trong OpenAPI) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `chapter_declaration_fields`) | **Chồng với STT `39`**: cùng tệp `lib/declaration-fields.js`, có thể gom thành `?chapter=` của `/api/declaration-fields` |
| 41 | `POST /api/so-tay-questions` | `/api/so-tay-questions` (`api/so-tay-questions.js`) | OpenAPI · Cổng OZ (`so_tay_questions`, `congGoi: true`) · ERP · CF trực tiếp | Công khai theo `HS_PUBLIC_READ` (Bearer nếu tắt `HS_PUBLIC_READ=false`) | **Self-rewrite thừa** trong `routes.json` (nguồn và đích trùng nhau) |
| 42 | `GET /api/attribute-synonyms` | `/api/dataset?resource=attribute_synonyms` (`api/dataset.js`) | OpenAPI · từ điển thông số tiếng Trung | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `attribute_synonyms`) | Tĩnh, ít biến động |
| 43 | `GET /api/ktcn-regime` | `/api/dataset?resource=ktcn_regime` (`api/dataset.js`) | OpenAPI · Cổng OZ / KTCL (khung KTCN 2026) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `ktcn_regime`) | Cụm pháp lý cùng `/api/legal-docs` và `/api/legal-status` |
| 44 | `GET /api/gir` | `/api/dataset?resource=gir` (`api/dataset.js`) | OpenAPI · Cổng OZ · CF trực tiếp (nguyên văn 6 quy tắc GIR) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `gir`) | Nguồn luật gốc tĩnh |
| 45 | `GET /api/legal-status` | `/api/dataset?resource=legal_status` (`api/dataset.js`) | OpenAPI · Cổng OZ (`tra_hieu_luc_van_ban`) | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `legal_status`) | Cùng cụm pháp lý với `/api/legal-docs` và `dataset?resource=hieu_luc_sap_doi` |
| 46 | `GET /api/ministries` | `/api/dataset?resource=ministries` (`api/dataset.js`) | OpenAPI · 14 bộ ngành QLCN · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `ministries`) | Danh mục tĩnh |
| 47 | `GET /api/materials` | `/api/dataset?resource=materials` (`api/dataset.js`) | OpenAPI · phân loại vật liệu · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `materials`) | Còn bí danh `material_taxonomy` trong `api/dataset.js` |
| 48 | `GET /api/chapters` | `/api/dataset?resource=chapters` (`api/dataset.js`) | OpenAPI · `public/admin/browse.html` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `chapters`) | Chỉ mục chương (đi cặp `/api/kg_chapter`) |
| 49 | `POST /api/admin/update` | `/api/tariff?op=admin_update` (`api/tariff.js`) | `public/admin/edit.html` (sửa nóng dòng thuế) | Bearer + Admin (`requireAdmin`) | Ghi biểu thuế quản trị |
| 50 | `POST /api/admin/revert` | `/api/tariff?op=admin_revert` (`api/tariff.js`) | Quản trị hoàn nguyên dòng thuế | Bearer + Admin (`requireAdmin`) | Hoàn nguyên biểu thuế quản trị |
| 51 | `GET /api/admin/audit` | `/api/dataset?resource=admin_audit` (`api/dataset.js`) | `public/admin/edit.html` | Bearer (KÍN) | Nhật ký sửa dữ liệu quản trị |
| 52 | `GET /api/admin/kpi` | `/api/dataset?resource=kpi` (`api/dataset.js`) | `public/admin/kpi.html` | Bearer (KÍN) | Chỉ số vận hành quản trị |
| 53 | `GET /api/oz-precedents` | `/api/dataset?resource=oz_precedents` (`api/dataset.js`) | Nội bộ ERP (lịch sử tờ khai Oz đã ẩn danh) · CF ép `.120` | Bearer (KÍN — tri thức kinh doanh riêng) | Cụm tiền lệ nội bộ |
| 54 | `GET /api/products` | `/api/dataset?resource=products` (`api/dataset.js`) | OpenAPI · `public/index.html` · `api-guide.json` | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `products`) | Tên hàng ví dụ cho dòng `"Loại khác"` |
| 55 | `POST /api/suggest/batch` | `/api/suggest` (`api/suggest.js`) | Gọi lô gợi ý mã (`dau-noi`: `congGoi: false`, không có trong OpenAPI) | Công khai LLM (`requireAuthOrPublicLlm`) | **Chồng với `/api/suggest` và `/api/classify`**: `api/suggest.js` vốn tự nhận mảng `items[]` |
| 56 | `GET /api/accuracy` | `/api/dataset?resource=accuracy` (`api/dataset.js`) | OpenAPI · benchmark độ chính xác | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `accuracy`) | Cụm báo cáo chất lượng cùng `/api/data-quality` và `/api/kg_stats` |
| 57 | `GET /api/errors` | `/api/dataset?resource=error_log` (`api/dataset.js`) | Quản trị vận hành · CF ép `.120` | Bearer (KÍN) | Đặt tên lệch chuẩn nhóm `/api/admin/*` (chỉ admin đọc) |
| 58 | `GET /api/policy-procedures` | `/api/dataset?resource=policy_procedures` (`api/dataset.js`) | OpenAPI · `huong-dan-ai-tra-ma.md` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `policy_procedures`) | Thủ tục KTCN (đi cặp STT `59`) |
| 59 | `GET /api/policy-procedures/:code` | `/api/dataset?resource=policy_procedures&code=:code` (`api/dataset.js`) | Chi tiết 1 thủ tục KTCN · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `policy_procedures`) | Tra 1 thủ tục KTCN theo mã |
| 60 | `GET /api/admin/suggestions` | `/api/dataset?resource=admin_suggestions` (`api/dataset.js`) | Quản trị nội bộ (mẫu phản hồi lặp) | Bearer (KÍN) | Chồng với `GET /api/feedback?patterns=1` (`public/admin/feedback.html` gọi `/api/feedback?patterns=1`, không gọi đường này) |
| 61 | `GET /api/admin/prompts` | `/api/dataset?resource=prompt_versions` (`api/dataset.js`) | Quản trị nội bộ (danh sách phiên bản prompt) | Bearer (KÍN) | Không có trang `public/admin/*.html` nào gọi |
| 62 | `GET /api/data-quality` | `/api/dataset?resource=data_quality` (`api/dataset.js`) | OpenAPI · `api-guide.json` · `huong-dan-ai-tra-ma.md` · CF trực tiếp | Công khai đọc (`PUBLIC_DATASET_RESOURCES`: `data_quality`) | Minh bạch chất lượng dữ liệu công khai |
| 63 | `GET / POST /api/trademark` | `/api/dataset?resource=trademark` (`api/dataset.js`) | `public/admin/trademark.html` · ERP batch screening · CF ép `.120` | Bearer (KÍN — chưa duyệt đủ watchlist) | Giữ kín tới khi xác minh đủ nhãn |

### B.2. Bảng đầy đủ 6 dòng `headers` trong `routes.json` (hoàn thành 69 trên 69 mục)

| STT | Path (`source`) | Tệp tĩnh phục vụ | Tiêu đề áp dụng | Vai trò & Quyền |
|---:|---|---|---|---|
| 64 | `GET /llms.txt` | `public/llms.txt` | `Content-Type: text/plain`, `CORS: *`, `max-age=3600` | Hướng dẫn máy đọc cho tác nhân AI (công khai, CF trực tiếp) |
| 65 | `GET /openapi.json` | `public/openapi.json` | `Content-Type: application/json`, `CORS: *`, `max-age=3600` | Đặc tả OpenAPI (công khai, CF trực tiếp) |
| 66 | `GET /community-data.json` | `public/community-data.json` | `CORS: *`, `max-age=3600` | Số liệu tổng quan cộng đồng (công khai, CF trực tiếp) |
| 67 | `GET /api-guide.json` | `public/api-guide.json` | `CORS: *`, `max-age=3600` | Sổ tay ví dụ gọi API (công khai, CF trực tiếp) |
| 68 | `GET /robots.txt` | `public/robots.txt` | `Content-Type: text/plain`, `max-age=3600` | Cho phép bot/AI thu thập (`Allow: /`, công khai) |
| 69 | `GET /sitemap.xml` | `public/sitemap.xml` | `Content-Type: application/xml`, `max-age=86400` | Sơ đồ trang công khai |

### B.3. Đối chiếu bổ sung: 15 đường gọi thẳng `api/*.js` (ngoài 63 `rewrites`) và 3 `resource` ẩn của `api/dataset.js`

> `api/` có `16` tệp handler; ngoài `api/so-tay-questions.js` đã nằm ở STT `41`, `15` tệp còn lại được `server.js#loadHandler` phục vụ thẳng theo tên tệp:

| STT | Method + Path trực tiếp | Handler | Cổng OZ (`dau-noi.json` `congGoi`) / Bên gọi | Quyền truy cập | Ghi chú chồng lấn |
|---:|---|---|---|---|---|
| D1 | `POST /api/classify` | `api/classify.js` | **Có** (`phan_loai_hs` — đường chính Cổng OZ & ERP) | Công khai LLM (`HS_PUBLIC_LLM`) | Chồng chức năng phân loại với `D2` (`/api/suggest`) và STT `28` (`/api/match`) |
| D2 | `POST /api/suggest` | `api/suggest.js` | **Không** (cộng đồng / `docs/huong-dan-ai-tra-ma.md`) | Công khai LLM (`HS_PUBLIC_LLM`) | Động cơ cũ dùng `decision-tables.js`; chưa đi qua lõi sổ tay như `D1` |
| D3 | `POST /api/identify` | `api/identify.js` | **Có** (`dinh_danh_hang`) | Bearer (KÍN) | Giao thoa với `D5` (`/api/search?che_do=truong_hop`) và STT `29` (`/api/extract-specs`) |
| D4 | `POST /api/describe` | `api/describe.js` | **Có** (`mo_ta_to_khai`) | Công khai LLM (`HS_PUBLIC_LLM`) | Cùng tệp handler với STT `31`, `32`, `33`, `34` |
| D5 | `GET /api/search` | `api/search.js` | **Có** (`tim_ma_hs`, hỗ trợ `che_do=truong_hop` và `che_do=tri_thuc`) | Công khai đọc (`PUBLIC_ENDPOINTS`) | 3 chế độ trong 1 đường (mặc định, `tri_thuc`, `truong_hop`) |
| D6 | `GET /api/tax` | `api/tax.js` | **Có** (`tra_thue`, có `?gon=1`) | Công khai đọc (`PUBLIC_ENDPOINTS`) | Lõi tra thuế và chính sách |
| D7 | `GET /api/notes` | `api/notes.js` | **Có** (`tra_chu_giai`, có `?gon=1` lát sổ tay và `?full=1`) | Công khai đọc (`PUBLIC_ENDPOINTS`) | Đang chuyển bản gọn sang lát sổ tay (`#3227`, `lib/notes-gon.js`) |
| D8 | `GET /api/destination-facts` | `api/destination-facts.js` | **Có** (nhập khẩu nước đích, `#413`) | Công khai đọc (`PUBLIC_ENDPOINTS`) | Tra cứu độc lập |
| D9 | `GET / POST /api/dataset` | `api/dataset.js` | **Có** (cổng gom `44` tài nguyên — `41` có rewrite, `3` gọi thẳng: `material_taxonomy`, `phai_doc`, `hieu_luc_sap_doi`) | Theo allowlist `PUBLIC_DATASET_RESOURCES` (`24` công khai, `20` kín) | Cổng gốc của `42` dòng rewrite (`41` tài nguyên) STT `3`–`17`, `26`–`27`, `35`–`40`, `42`–`48`, `51`–`54`, `56`–`63` |
| D10 | `GET / POST /api/tariff` | `api/tariff.js` | **Không** (quản trị phiên bản biểu thuế) | Bearer (`POST op=admin_update/admin_revert` đòi thêm Admin) | Cổng gốc của STT `18`–`23`, `49`–`50` |
| D11 | `GET / POST /api/customs-types` | `api/customs-types.js` | **Không** (ERP / cộng đồng) | GET công khai đọc; POST Bearer | Cổng gốc của STT `24`–`25` |
| D12 | `GET /api/kg_chapter` | `api/kg_chapter.js` | **Không** (`public/admin/browse.html` / ERP) | Công khai đọc (`PUBLIC_ENDPOINTS`) | Chồng vai trò duyệt chương với `/api/chapters` và `/api/tree` |
| D13 | `GET / POST / PATCH /api/feedback` | `api/feedback.js` | **Không** (`public/admin/feedback.html`) | Bearer (KÍN) | Nhánh `?patterns=1` trùng với STT `60` (`/api/admin/suggestions`) |
| D14 | `GET /api/health` | `api/health.js` | **Không** (giám sát hạ tầng / Coolify) | Công khai (không kiểm token) | Kiểm sức khoẻ dịch vụ |
| D15 | `GET /api/ho-so-ma` | `api/ho-so-ma.js` | **Có** (`congGoi: true`, M-77 hồ sơ vấn đề mã 8 số) | Bearer (KÍN — chưa mở trong `PUBLIC_ENDPOINTS`) | Có thể hợp nhất vào `api/dataset.js` nếu muốn giữ số handler gọn |

### B.4. Các cụm trùng/chồng chức năng và phương án gom gọn an toàn (CHỈ ĐỀ XUẤT)

1. **Cụm 1 — Bí danh đường dẫn thừa trong `routes.json` (gọn ngay `5` dòng ít rủi ro nhất sau khi kiểm log `30` ngày trên `.120`):**
   - Gỡ `3` bí danh có dấu `/` ở cuối (`/admin/`, `/api/versions/`, `/api/version/`) vì `server.js#compileSource` đã tự biên dịch biểu thức `^<source>/?$`.
   - Gỡ `/api/so-tay-questions -> /api/so-tay-questions` (self-rewrite không đổi đích) — cần xác nhận `scripts/test-dau-noi.mjs` và Cloudflare không phụ thuộc sự có mặt của dòng này trong `routes.json`.
   - Hợp nhất `/api/version-diff` về `/api/version/diff` (trang `public/admin/tariff.html` chỉ dùng `/api/version/diff`).

2. **Cụm 2 — Đường phân loại và gợi ý mã chồng chéo (`/api/classify` vs `/api/suggest` + `/api/suggest/batch` vs `/api/match`):**
   - **`/api/match`:** đã gắn `Deprecation: true` từ kế hoạch OZSource H6 và không được Cổng OZ gọi (`congGoi: false`). Đề xuất: đọc log `30` ngày trên `.120`; nếu `0` lượt từ khách/ERP/OZSource thì ngừng phục vụ (trả `410 Gone` kèm `Link: </api/classify>` rồi gỡ rewrite).
   - **`/api/suggest` và `/api/suggest/batch`:** Cổng OZ không gọi (`congGoi: false`), nhưng vẫn được giới thiệu công khai trong `docs/huong-dan-ai-tra-ma.md`, `public/openapi.json` và `public/api-guide.json`. Đề xuất: giữ nguyên để không gãy người dùng bên ngoài; nếu muốn chỉ còn một động cơ phân loại duy nhất, chuyển tài liệu công khai ưu tiên `/api/classify` và chỉ xem xét hợp nhất `/api/suggest/batch` vào `/api/suggest` sau khi đọc log `30` ngày.
   - **`/api/extract-specs` vs `/api/identify` vs `/api/search?che_do=truong_hop`:** Cổng OZ gọi `/api/identify` và `/api/search?che_do=truong_hop`, không gọi `/api/extract-specs`. Kiểm log `30` ngày của `/api/extract-specs` trên `.120` trước khi quyết định đóng hoặc giữ.

3. **Cụm 3 — Hồ sơ, phiếu khai và trường khai báo (`/api/describe`, `/api/declaration-sheet`, `/api/ho-so`, `/api/declaration-fields`, `/api/chapter-declaration-fields`, `/api/ho-so-ma`):**
   - `/api/declaration-fields` và `/api/chapter-declaration-fields` đọc chung `lib/declaration-fields.js`; có thể gom thành `GET /api/declaration-fields?chapter=<2 số>` nếu log `30` ngày cho thấy không bên gọi nào giữ cứng đường `/api/chapter-declaration-fields`.
   - `/api/ho-so` (`congGoi: false`) và `/api/declaration-sheet` (`congGoi: false`) dùng chung handler `api/describe.js`: chờ QT đọc log `30` ngày trên `.120` và xác nhận với đội ERP xem có còn gọi `/api/declaration-sheet` hoặc `/api/ho-so` không (nhất là khi cờ `HS_HO_SO` đang `off`).

4. **Cụm 4 — Quản trị và 6 đường đọc số đo chạy bóng (`/api/admin/*`, `/api/errors`):**
   - Gom nhóm `6` đường chạy bóng (`/api/admin/ho-so-shadow`, `/api/admin/bong-tri-thuc-e-a`, `/api/admin/bong-pheu-7-kenh`, `/api/admin/bong-buoc-0-tra-web`, `/api/admin/bong-s5-hoi-dap`, `/api/admin/xet-moc-bong-p1a`) về 1 cổng quản trị thống nhất (ví dụ `/api/admin/shadow?luong=...`), ưu tiên dọn trước 2 luồng đã chốt tắt là `ho-so-shadow` (`25/11/2026`) và `bong-tri-thuc-e-a` (`22/12/2026`, `#3230`), giữ nguyên `bong-pheu-7-kenh` cho tới khi thu xong 5 ô bản chất (`#3316`).
   - Đối chiếu `/api/admin/suggestions` (trùng `/api/feedback?patterns=1`), `/api/admin/prompts` và `/api/errors` qua log `30` ngày trên `.120`: nếu không có bảng quản trị hay công cụ giám sát nào gọi thì gom gọn về `/api/admin/overview` hoặc ngừng phục vụ.

5. **Bắt buộc kiểm log `30` ngày trên `.120` trước khi sửa `routes.json`:**
   - Theo chỉ thị Việc 5 (*"đường nào không ai gọi `30` ngày (đọc log), đề xuất gộp. Chỉ đề xuất, không gỡ đường đang có bên gọi"*), danh sách đường đề xuất QT thống kê lượt gọi `30` ngày gần nhất trên `.120` (log truy cập `HS_ACCESS_LOG` + log proxy/Cloudflare) kèm đối chiếu mã nguồn `ozplugin` và `erp-xnk`:
     - Bí danh nghi thừa: `/admin/`, `/api/versions/`, `/api/version/`, `/api/version-diff`, `/api/so-tay-questions` (self-rewrite).
     - Đường ngừng dùng / không thấy trong `congGoi`: `/api/match`, `/api/extract-specs`, `/api/declaration-sheet`, `/api/ho-so`, `/api/suggest/batch`, `/api/chapter-declaration-fields`, `/api/customs-types/recommend`.
     - Nhóm quản trị / shadow: `/api/admin/ho-so-shadow`, `/api/admin/bong-tri-thuc-e-a`, `/api/admin/bong-buoc-0-tra-web`, `/api/admin/bong-s5-hoi-dap`, `/api/admin/suggestions`, `/api/admin/prompts`, `/api/errors`.
   - Mọi PR sửa `routes.json` đều rơi vào **Làn 2 (`MO_DUONG_VAO`)** nên chỉ mở sau khi có bảng đếm `30` ngày trên `.120` và đồng thuận của QT + CEO.
