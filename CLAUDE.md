# CLAUDE.md — Quy ước cho tác nhân sửa mã trên `hs-code-api`

Mọi thay đổi đi qua PR (không đẩy thẳng `main`). **Sắp sửa `api/` hoặc `lib/`?** Đọc [`docs/luat-duong-khach.md`](docs/luat-duong-khach.md) trước; tổng quan điểm vào và quy tắc dùng tri thức xem [`AGENTS.md`](AGENTS.md) và [`docs/huong-dan-ai-tra-ma.md`](docs/huong-dan-ai-tra-ma.md).

## Mục tiêu & Kiến trúc

- **Dịch vụ HTTP API & Nền tảng tra mã (`#2962`):** Cung cấp API cho `erp-xnk`, Cổng OZ và chatbot/MCP (`POST /api/classify`, `/api/suggest`, `/api/identify`, `/api/describe`, `GET /api/tax?hs=X`), kết hợp kiến trúc nền tảng 5 Đạo Cloudflare (`ADR-0016` / `cloudflare/5-dao/`). Track B công khai + trang SEO đã hoãn vô thời hạn (`#34`).
- **Runtime:** `16` handler trong `api/*.js` chạy qua `server.js` + `routes.json` (Docker/Coolify trên máy chủ `.120`, tên miền `hs-kb.uythacnhapkhau.com`, đã gỡ Vercel `09/10/2026`), cùng 2 Worker Cloudflare (`cloudflare/5-dao/{cua,dao}-worker.mjs`) đọc D1. **Nguồn sự thật là GitHub `ozvietnam/hs-code-api`** (Gitea ERP chỉ đồng bộ dữ liệu tĩnh một chiều).
- **Dữ liệu:** Bảng tra tĩnh JSON trong `data/` + Postgres cho dữ liệu ghi lúc chạy / bảng chỉ đọc được duyệt (`data/rui-ro-phan-loai/qd-2079.json`). Tìm ngữ nghĩa nhúng (`lib/embed-pool.js`, `Xenova/multilingual-e5-small`) đi sau cờ `HS_EMBED_POOL` (mặc định TẮT, xem `data/luat/bang-co.json`).
- **Chuỗi LLM & Quyền riêng tư (`lib/llm-tier.js`, `lib/llm.mjs`, `lib/llm-privacy.js`):** MiniMax trả phí (`MiniMax-M2.7-highspeed`) → DeepSeek → Hermes → OpenRouter → Gemini free (`GEMINI_FREE_KEYS`) → khóa Gemini trả phí (`GEMINI_TRA_PHI_CHOT_CUOI`). Dữ liệu chỉ mô tả hàng hóa bọc `withHangHoa()` (phụ thuộc env `HS_KHACH_MO_CHUOI_AI`); dữ liệu tờ khai thật (`declaration-sheet`, `dispute-draft`, `declaration-check`, `data/oz-export/`, `oz-gold`, `HS_INTERNAL_CALLERS`, `locTheoQuyen`, `lib/ho-so/*` dùng câu Oz) **LUÔN bọc `withPrivateData()`** → chỉ đi `LLM_NO_TRAIN_PROVIDERS`, hết thì trả `NO_PRIVATE_LLM`. Batch trên tờ khai Oz đặt `HS_LLM_PRIVATE_ALL=true`. Chi tiết `HS_GEMINI_FREE_CHO_KHACH` ghi ở `bang-co.json`.

## Cấu trúc mã chính

- `api/` (`16` tệp handler, gộp route qua `routes.json` — `dataset.js`, `tariff.js`; `requireAuth(req, res)` mặc định kín trừ allowlist ở `lib/public-access.js` và 4 endpoint AI công khai qua `requireAuthOrPublicLlm` / `HS_PUBLIC_LLM=false`).
- `lib/` (mã nghiệp vụ: `data.js`, `data-paths.js`, `hs-tree.js`, `hs-tree-sources.js`, `nguon-loai.js`, `bieu-thue.js`, `so-tay.js`, `so-tay-runtime.js`, `engine-loop.js`, `classify.js`, `gir.js`, `legal-basis.js`, `tax-mapper.js`, `search-utils.js`, `tri-thuc/*` Móng v2 & `bo-di-bac/`, `do-thi/*`, `cloudflare/*`).
- `cloudflare/5-dao/`, `data/` (`~1 GB` không tính `data/oz-export/`), `scripts/`, `public/admin/`, `tests/` (`data/oz-export/` gitignored chứa dữ liệu riêng tư; `data/wco-op/` công khai từ 11/10/2026 kèm `lib/wco-op.js#BAN_QUYEN`).

## Workflow sửa mã & Luật bất biến

1. **Nhánh & PR:** Mở nhánh riêng từ `origin/main` (trạm Antigravity dùng `agy/...`), thân PR theo `.github/pull_request_template.md`, không tự gộp PR do chính mình viết (`oz-pr-auditor` soát độc lập + CI xanh trên `head_sha`).
2. **Bảo vệ dữ liệu & CORS:** Cấm commit `.env`, `.keys/`, `data/oz-export/*`, dữ liệu/PII khách hàng thật hoặc bản nháp WCO PDF/OCR. Luôn `setCors(res)` + `handleOptions(req, res)`. Resource mới trong `dataset.js` mặc định KÍN; mở đọc công khai phải cập nhật `lib/public-access.js` và chạy `scripts/test-public-access.mjs`.
3. **Chuẩn đầu ra & Pháp lý:** Shape camelCase qua `lib/tax-mapper.js`; `/api/describe` đủ `declaration` + `compliance.{score,level,warnings}` (TT 39/2018); mọi trích dẫn GIR đi qua `lib/gir.js` (`basis` + `evidence` + `source`); mọi trích dẫn TT 85/2026 đi qua `lib/legal-basis.js` (kiểm bằng `scripts/check-legal-basis.mjs`); danh mục rủi ro `QĐ 2079` (`QD_2079_BAC_C`) chỉ là tín hiệu cảnh báo. Khối `soTay` ở `lib/so-tay-runtime.js` (`HS_SOTAY_RUNTIME=false`) chỉ là cố vấn; động cơ hai vòng dùng `HS_CLASSIFY_ENGINE=loop` và `HS_SO_TAY=full` theo `data/luat/dau-noi.json` + `scripts/check-cay.mjs`.
4. **Cách ly dữ liệu kiểm thử:** Mọi hàm ghi dùng `lib/data-paths.js` (`HS_DATA_DIR`); tệp test bắt buộc `import './test-isolate-data.mjs'` ở dòng đầu để không làm bẩn `data/`.
5. **Kỷ luật chạy test & gộp PR (Luật 9, chi tiết [`docs/van-hanh/cong-gop-chay-test.md`](docs/van-hanh/cong-gop-chay-test.md)):**
   - Cài đủ `devDependencies` (`npm ci --include=dev` hoặc symlink `node_modules` vào worktree).
   - **Không chạy trọn bộ `npm test` 26 phút trên máy agent** (đứt `EXIT=143`); số trọn bộ lấy ở GitHub Actions CI (`test-all.yml`). Cục bộ chỉ chạy các bộ liên quan, ghi log kèm `EXIT=$?` và kiểm bằng `node scripts/dem-ca-test.mjs <log>`. Kiểm `loadavg` trước khi đo tốc độ.
   - **Quy tắc 4:** Kiểm tra bằng ref có tên (`refs/pr<n>-head`), đối chiếu `git diff --stat` khớp PR, không dùng `FETCH_HEAD`.
   - **Quy tắc 5:** PR sửa lỗi phải đo trực tiếp hành vi trước/sau trên dữ liệu thật (delta 0 trên cổng không đủ).
   - **Quy tắc 6a (`tra-tho`):** Gắn/kiểm nhãn qua REST `gh api` (tránh `gh pr edit` hỏng im lặng); còn nhãn `tra-tho` hoặc kết luận `TRẢ THỢ` chưa có commit sửa mới ⇒ cấm gộp.
   - **Quy tắc 6b / 6b-bis / 6c:** Regex chạm dữ liệu thật hoặc chữ khách phải rã nhánh, đo 2 chiều và giữ ca ReDoS ~40.000 từ lặp `< 2 giây`; PR sửa script chấm điểm đo 3 chiều (`main`, chỉ-data, đầy đủ); chép mẫu repo ngoài phải ghi rõ căn cứ chịu được ngữ cảnh mới.
6. **Luật đường khách (L1–L11):** Đầy đủ tại [`docs/luat-duong-khach.md`](docs/luat-duong-khach.md) (`data/luat/dau-noi.json`, `data/luat/bang-co.json`). Mọi thay đổi hành vi LLM (`api/`, `lib/`, `data/prompts/`) bắt buộc đi sau cờ `HS_*` mặc định TẮT và chứng minh qua Cổng thật bằng chuỗi mô hình prod. Cấm nhắc tên cờ `HS_*` không khai báo trong `bang-co.json`.

## Khi nối phiên / Tham chiếu nhanh

- **Hồi phục ngữ cảnh:** `README.md` → `AGENTS.md` → `docs/activeContext.md` + `docs/roadmap.md` → `docs/luat-duong-khach.md` → `gh issue view <số>` → `api/<handler>` + `lib/<helper>`.
- **Định dạng commit:** `<type>(<scope>): <vi-subject> (#issue)` (`feat|fix|refactor|test|docs|chore|perf|deploy`).
- **Luôn tránh:** đẩy thẳng `main`; tự gộp PR tự viết; lộ khóa/PII khách hàng; làm lại repo đã có trên `ozvietnam`.
