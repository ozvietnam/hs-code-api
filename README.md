# hs-code-api

Lightweight HS Code + tariff API for ERP `erp-xnk`.

**Live:** https://hs-kb.uythacnhapkhau.com (server riêng của Oz, chạy `server.js` — xem [docs/deploy-coolify.md](docs/deploy-coolify.md))

## Auth

Lookups (GET) and the four AI endpoints (`/api/suggest`, `/api/describe`, `/api/classify`, `/api/match`) need **no token and have no rate limit** (CEO decision 2026-10-09; kill switch: `HS_PUBLIC_LLM=false`). Admin and write endpoints require:

```http
Authorization: Bearer $HS_API_TOKEN
```

Biến môi trường đặt trên server (file `.env` / bảng biến của Coolify):

```bash
HS_API_TOKEN=...              # Bearer token cho ERP và nội bộ
GEMINI_API_KEY=...            # dự phòng, xem chuỗi LLM trong CLAUDE.md
GEMINI_RERANK_MODEL=...       # optional, default gemini-2.5-flash
GEMINI_DESCRIBE_MODEL=...     # optional, default gemini-2.5-flash
GEMINI_ENRICH_MODEL=...       # optional, default gemini-2.5-pro (chỉ script enrich offline)
HS_PUBLIC_LLM=true             # mặc định true: suggest/describe/classify/match không cần token; false = đóng lại, cần Bearer
CORS_ORIGINS=...              # optional, danh sách phẩy; mặc định gồm ERP + localhost
```

Agent tự hành trên VPS riêng (xin cấp máy + thiết kế harness, bàn giao cho dev quản trị server): **[docs/vps-agent-tu-hanh.md](docs/vps-agent-tu-hanh.md)**. Dựng 4 endpoint LLM trên server nhà: [docs/server-nha.md](docs/server-nha.md).

Local fallback LLM (OpenRouter free models): copy [`.env.example`](.env.example) → `.env`, set `OPENROUTER_API_KEY`, then `npm run openrouter:ping`. See **[docs/openrouter.md](docs/openrouter.md)**.

The AI endpoints cost real LLM money per call and are uncapped by design; set `HS_PUBLIC_LLM=false` to close them if abused.

Generate token:

```bash
openssl rand -hex 32
```

## Endpoints

| Endpoint | Method | Auth | Description |
|---|---|---|---|
| `/api/health` | GET | No | Service health + config checks |
| `/api/tax?hs=` | GET | No (open) | Tariff lookup (camelCase; per `lib/public-access.js`) |
| `/api/search?q=` | GET | No (open) | Keyword / HS search |
| `/api/classify` | POST | No (open) | AI HS classification (động cơ hai vòng `lib/engine-loop.js`, trả `status`, `nextAction`, `canCuPhapLy`, `girRulesApplied[]`) |
| `/api/identify` | POST | Yes | Định danh hàng hoá (hàng là gì), không ra mã HS, không tự suy nhóm |
| `/api/match` | POST | No (open) | **[DEPRECATED]** keyword-only match → top-K HS (OZSource ERP). Use `/api/classify` or `/api/suggest` instead — see note below the table |
| `/api/notes?chapter=` | GET | No (open) | Chapter notes |
| `/api/conflicts?hs=` | GET | No (open) | HS conflict/risk details |
| `/api/precedents?hs=` | GET | No (open) | TB-TCHQ precedent list by HS |
| `/api/legal-docs` | GET | No (open) | Thư viện văn bản pháp luật (`?chapter=&status=&issuer=` hoặc `/api/legal-docs/:code`; rewrite → `/api/dataset?resource=legal_docs`) |
| `/api/wco-opinions` | GET | No (open) | Ý kiến phân loại WCO Compendium 2022 (`?hs=` hoặc `&n=`, kèm `banQuyen`; rewrite → `/api/dataset?resource=wco_opinions`) |
| `/api/confusion-pairs?q=\|hs=\|id=` | GET | Yes | Từ điển mâu thuẫn HS: mặt hàng DN hay khai mã A, HQ hay ấn định mã B + tiêu chí phân biệt (rewrite → `/api/dataset?resource=confusion_pairs`); `/api/suggest` và `/api/search` trả `confusionAlerts[]` |
| `/api/suggest` | POST | No (open) | AI HS suggestions (chuỗi LLM — MiniMax chính, xem CLAUDE.md) |
| `/api/describe` | POST | No (open) | AI customs description (chuỗi LLM — MiniMax chính, xem CLAUDE.md) — auto-fit 200 ký tự ECUS, xuất xứ + tình trạng luôn ở cuối; trả `descriptionMeta {length, truncated, dropped, fullText}`. Khi LLM lỗi: **không fail-silent** — trả `degraded:true` + `llmError {code,message,retryable}` + warning `DESCRIPTION_DEGRADED` (mô tả là fallback context thô) |
| `/api/evidence-pack` | POST | Yes | Gói căn cứ soát/giải trình cho 1–2 mã HS, không gọi LLM (rewrite → `/api/dataset?resource=evidence_pack`) |
| `/api/declaration-check` | POST | Yes | Soát tờ khai K1–K7, không gọi LLM trừ khi `kiemMa: true` (rewrite → `/api/classify?mode=check`) |
| `/api/dispute-draft` | POST | Yes | Soạn hồ sơ giải trình tranh chấp mã HS, luôn `withPrivateData` (rewrite → `/api/describe?mode=dispute`) |
| `/api/feedback` | POST | Yes | Capture director override feedback |
| `/api/so-tay-questions` | POST | No (open) | Câu hỏi phân loại **tất định** (không AI, chỉ đọc sổ tay tĩnh) cho bước "Oz rà soát" của ERP/Cổng OZ: body `{hs, productText?, facts?}`. Mỗi câu có `loai` — `DONG_BIEU` (đặc điểm chốt đuôi 8 số, có `trich` dòng biểu + `tacDongThue {mfnMin, mfnMax, chenh, acftaKhac, dong[]}` = chênh MFN giữa các dòng mà câu quyết định) · `CONG` (cổng sổ tay, `askStaff`) · `TT39` (trường khai chung). Máy **tự đọc `productText` trước khi hỏi** (#411, 24/10/2026): câu đã có trong mô tả ("PN16", "inox 304", "25 mm", "380V", "3 pha"…) không trả về, câu TT39 còn lại `required:false`; không gửi `productText` → như cũ. Nhóm chưa có sổ tay → `coSoTay:false` |
| `/api/kg_chapter?chapter=` | GET | No (open) | List HS codes in chapter |
| `/api/kg_stats` | GET | No (open) | Dataset overview (rewrite → `/api/dataset?resource=kg_stats`) |
| `/api/versions` | GET | Yes | Tariff snapshot index (rewrite → `/api/tariff?op=versions`) |
| `/api/version?id=` | GET | Yes | Snapshot metadata (rewrite → `/api/tariff?op=detail`) |
| `/api/version/diff?from=&to=` | GET | Yes | Diff snapshots (rewrite → `/api/tariff?op=diff`) |
| `/api/admin/overview` | GET | Yes | Admin KPI JSON (rewrite → `/api/dataset?resource=admin_overview`) |
| `/api/oz-precedents?hs=` | GET | Yes | Oz historical declarations by HS code |
| `/api/oz-precedents?q=` | GET | Yes | Oz precedents semantic search (needs GEMINI_API_KEY) |
| `/api/products?hs=` | GET | No (open) | Tên hàng thật từ tờ khai cho mã HS Loại khác — 968 tên / 458 mã; mã chưa có tên thì trả danh sách rỗng |
| `/api/products?hs=A,B` | GET | No (open) | Batch tra nhiều mã cùng lúc |
| `/api/products?stats=1` | GET | No (open) | Quy mô kho tên hàng (số tên, số mã) |
| `/api/data-quality` | GET | No (open) | Data quality report — anomaly tax.json + enriched (`?category=missingVat` lọc 1 nhóm; regen: `npm run data:quality-report`) |
| `/api/trademark?q=` | GET | Yes | Trademark Watch — cảnh báo nhãn hiệu (VN nhập + TQ xuất); `&origin=CN` bật trục GACC (rewrite → `/api/dataset?resource=trademark`) |

> **`/api/match` is deprecated** (responses carry `Deprecation: true` and `Link: </api/classify>; rel="successor-version"`). It only matches keywords and reports a fixed confidence of ~0.94 even when wrong (e.g. a query containing "người" returns foods and swimwear). Do not use it to choose an HS code: use `POST /api/classify` (decision tree, returns `status` + `nextAction`) or `POST /api/suggest` (AI rerank with GIR audit trail). It stays open only so existing callers do not break (issues #170, #174).

### Trademark Watch (cảnh báo SHTT — đa pháp tài VN nhập + TQ xuất)

Cảnh báo khi lô hàng mang nhãn hiệu có thể được bảo hộ. Hai trục rủi ro:
- **VN nhập** — TT 13/2015 & 13/2020/TT-BTC (giám sát + tạm dừng thông quan); HQ chủ động dừng từ 1/3/2026.
- **TQ xuất** — Hải quan TQ (GACC) tạm dừng cả hàng XUẤT nghi vi phạm SHTT đã ghi nhận; chủ thể quyền chỉ có **3 ngày làm việc** (không gia hạn); Smart Customs TQ dùng AI nhận diện rủi ro. **Kích hoạt khi `origin` là Trung Quốc** (phần lớn hàng của hệ thống).

**Nguồn dữ liệu (10/2026):** `/api/describe` + phiếu khai báo ưu tiên gọi **API OZ SHTT** (kho nhãn VN đầy đủ + đèn 🟡/🟢/⚪ theo ADR-0010) qua `lib/shtt-client.js`; khi chưa cấu hình/không gọi được thì tự rơi về **watchlist nội bộ** (~53 nhãn seed) — tra HS không bao giờ bị chặn. Cấu hình env: `OZ_SHTT_URL` (gốc API, trống = tắt), `OZ_SHTT_API_KEY` (header `x-api-key`), `OZ_SHTT_TIMEOUT_MS` (mặc định 1500). Đèn hiện **chỉ tham khảo, chưa có 🔴 ĐỎ** (đỏ cần recordal hải quan — chưa có nguồn). Chi tiết: [`docs/trademark-sources.md`](docs/trademark-sources.md).

Endpoint:
- `GET /api/trademark?q=vpower[&hs=27101990][&origin=CN]` — tra watchlist; `hs` cross-check nhóm Nice ↔ chương HS; `origin=CN` bật trục rủi ro xuất khẩu TQ.
- `GET /api/trademark?q=vpower&risk=1&hs=...&origin=CN` — object cảnh báo (`riskLevel` tổng = max(VN, CN); `matches[].vnImportRisk` + `matches[].cnExportRisk`; recommendations).
- `GET /api/trademark?stats=1` — thống kê (`customsRecorded` VN + `gaccRecorded` TQ).
- `POST /api/trademark` — **screening hàng loạt (số lượng lớn)**: body `{ "items": [{ "id?", "brand", "hs?", "origin?" }, ...] }` (tối đa 1000). Trả gọn mỗi item: `matched`, `riskLevel`, `mark`, `owner`, `customsRecorded`, `classMatch`, `cnExportLevel`, `verified` + `byLevel{}` + `coverageNote`. Không kèm giải trình — dùng cho ERP quét lô. ⚠️ `matched:false` chỉ chắc khi watchlist đủ phủ.
- `/api/describe` tự đính kèm `trademarkRisk` (truyền `origin` từ `xuatXu`) + cảnh báo `TRADEMARK_WATCH` vào `compliance.warnings`.

Data & ingest:
- `data/trademark-watch.json` (mỗi nhãn có field VN + khối `cn` cho GACC), `data/nice-hs-map.json`. Seed: `npm run data:build-trademark-seed`.
- Nạp dữ liệu thật: `npm run data:ingest-trademark -- --customs <csv>` (giám sát TCHQ) / `-- --wipo <json>` (WIPO) / `-- --gacc <json>` (ghi nhận Hải quan TQ); hoặc tự động CN+VN qua `npm run data:ingest-tmview -- --brands "Kamoer,..."`. **Nguồn dữ liệu + cách lấy: [`docs/trademark-sources.md`](docs/trademark-sources.md)** (gồm xử lý chặn allowlist của sandbox web).
- Admin UI: `/admin/trademark.html` (cột rủi ro VN + cột xuất khẩu TQ, ô nhập Xuất xứ).
- ⚠️ Tư vấn tham khảo, **không phải phán quyết hải quan**; entry `verified:false` là seed cần xác minh tại iplib.noip.gov.vn / WIPO / danh sách GACC.

This project runs as a plain Node process (`server.js`) on Oz's own server; a request may run up to 300s. Several “logical” endpoints are still consolidated into **`/api/dataset`** and **`/api/tariff`** with `resource` / `op` query params — an intentional choice for fewer cold starts and a tidier repo; `routes.json` rewrites preserve the public URLs above.

## Admin dashboard

- **URL:** `/admin` — read-only operator UI (paste Bearer token; optional one-time `?token=` then stored in `localStorage`).
- **Data:** `GET /api/admin/overview` (rewrites to dataset handler) aggregates health, tariff coverage, feedback file summary, version index, and knowledge layer counts.
- **Follow-up:** request logging for “today stats” (see `todayStats.note` in JSON).

## Examples

```bash
# Public read & AI endpoints (no Bearer token required)
curl https://hs-kb.uythacnhapkhau.com/api/health

curl "https://hs-kb.uythacnhapkhau.com/api/tax?hs=85171300"

curl "https://hs-kb.uythacnhapkhau.com/api/search?q=điện+thoại&limit=5"

curl -X POST -H "Content-Type: application/json" \
  -d '{"description":"iPhone 15 Pro Max 256GB"}' \
  https://hs-kb.uythacnhapkhau.com/api/suggest

# Bearer token is only required for admin / write / private endpoints:
# curl -H "Authorization: Bearer $HS_API_TOKEN" https://hs-kb.uythacnhapkhau.com/api/admin/overview
```

## Response shape (ERP contract)

Tax/search responses use camelCase fields expected by `erp-xnk` client:

- `hsCode`, `nameVi`, `unitVi`
- `taxNkTt`, `taxNkPreferential`, `taxAcfta`, `taxVat`
- `policyByHs`, `hasPolicyWarning`, `warnings`

## Data

- `data/tax.json` — 11,871 HS codes + tariffs + policies
- `data/search.json` — search index
- `data/notes.json` — chapter notes
- `data/tax-enriched.json` — optional Gemini-enriched policy structure (see below)
- `data/precedents.json` — TB-TCHQ precedents by HS: 4.908 records / 1.250 code keys (1.099 codes in current tariff) (legacy import + `data/community/tb-tchq/` merged via `npm run data:merge-community`; audit with `node scripts/audit-community-precedents.mjs`)
- `data/conflicts.json` — Level 5 conflict/risk hints by HS (from legacy import)
- `data/feedback.jsonl` — feedback events (append-only; runs on Oz's own `server.js`, Postgres optional)
- `data/versions/index.json` — tariff version catalog (`current` + metadata)
- `data/versions/tax-v2026-01-01-base.json` — baseline snapshot (same row set as `tax.json` at import)

## Oz historical training

- `data/oz-declarations.jsonl` — Oz historical declarations (gitignored private training data)
- `data/oz-declaration-embeddings.json` — declaration vectors (768-dim, gitignored)
- Import declarations from private Excel in `data/oz-export/` (supports `--dry-run`, `--file`, `--mapping`):
  - `node scripts/import-oz-declarations.mjs --dry-run --file=data/oz-export/1.BaoCaoHangChiTiet.xlsx`
  - `node scripts/import-oz-declarations.mjs --file=data/oz-export/1.BaoCaoHangChiTiet.xlsx`
- Build embeddings (resume-safe):
  - `node scripts/embed-oz-declarations.mjs`

### Suggest guardrails (historical + current policy)

- `/api/suggest` includes `evidenceTrace.matchedOzPrecedents` (top-5 similar Oz declarations).
- Historical precedents are advisory only:
  - response adds warning: `Historical precedent only... đối chiếu biểu thuế/policy hiện hành`.
  - `confidenceBreakdown` shows `baseConfidence`, `ozPrecedentBoost`, `ozDeclarationCount`, `ozMatchCoverage`, and `policyConflictBlockedBoost`.
- Boost is familiarity-based: how many times Oz declared this HS for similar products (`ozCount × matchCoverage`, log-scaled, capped at +8). No recency decay.
- Historical boost is blocked when candidate HS has current `hasPolicyWarning`. Precedents are **Oz's own declarations**, not customs rulings — treat as advisory only.
- Oz precedent candidates are deduplicated by HS + normalized description cluster to reduce embedding bias.

### Từ điển tên thương mại + dòng "Loại khác"

25,7% mã trong biểu thuế có tên đúng bằng "Loại khác" — không từ khoá nào chạm
tới. Các lớp xử lý: tên các dòng tiêu đề cha trong biểu thuế (`lib/hs-breadcrumb.js`), từ điển tên
thương mại do người soạn (`data/trade-synonyms.json`), hai từ điển tên hàng (`lib/tri-thuc/dau-ten.js`), hồ sơ chữ
của từng nhóm (`lib/tri-thuc/ho-so-chu.js`), và cảnh báo VAT theo NĐ 174/2025. Mọi nơi tìm mã theo chữ đều gọi một
hàm: `searchCandidates` (`lib/search-utils.js`). Chi tiết + cách thêm mục mới: [`docs/trade-synonyms.md`](docs/trade-synonyms.md).
Tên gọi đưa hàng tới nhóm 4 số; xuống lá 8 số do **bảng quyết định theo thuộc tính** (`data/decision-tables/<nhóm>.json`, `lib/decision-tables.js`): chốt được lá thì trả `decisions[]` kèm luật + căn cứ, thiếu dữ kiện thì trả `missingFacts[]` / `clarifyingQuestionsVi` và nhận `facts` để chốt. Vòng lặp giao agent viết bảng đi hết cuốn biểu thuế (`npm run dict:queue` → `dict:table` → `dict:check`): [`docs/huong-dan-agent-mo-rong-tu-dien.md`](docs/huong-dan-agent-mo-rong-tu-dien.md).
Câu hỏi được bóc thành danh từ lõi + cơ cấu + thông số trước khi tìm (`lib/query-parse.js`, `data/mechanisms.json`) — "bàn nâng thủy lực" không còn ra "vôi thủy lực".

```bash
npm run test:trade-synonyms
```

### Tests

- `node scripts/test-suggest-confidence.mjs` — verifies `familiarityBoost`, policy conflict blocking, `confidenceBreakdown` fields, and honest-disclaimer warning messages.

## Offline data pipeline (Issues #5, #7, partial #4)

```bash
# Snapshot current tariff JSON (updates data/versions/index.json)
npm run data:snapshot-tax -- --label=v2026-w27 --set-current

# Diff two snapshots on disk
npm run data:diff-tax -- --from=tax-v2026-01-01-base.json --to=tax-other.json

# Rollback live tax.json from a snapshot (local only; redeploy after)
npm run data:rollback-tax -- --to=tax-v2026-01-01-base.json --backup

# Import legacy knowledge datasets from hs-knowledge-api (writes 3 data files)
npm run data:import-legacy

# Gemini deep-parse policy strings → data/tax-enriched.json (resume-safe, commits API batches)
GEMINI_API_KEY=... npm run data:enrich-policies -- --dry-run --limit=3
GEMINI_API_KEY=... npm run data:enrich-policies -- --batch=5 --concurrency=2

# Merge legacy blobs (place data/legacy-knowledge.json export first)
npm run data:merge-legacy
```

When `tax-enriched.json` contains entries keyed by HS, `/api/tax` returns those `warnings` with `enrichmentSource: "ai"` (or `"manual"` once a person has verified the row). Until then the API uses heuristic regex (`enrichmentSource: "heuristic"`).

## Giấy phép

Dự án dùng **giấy phép kép** — code và dữ liệu tách riêng:

| Phần | Đường dẫn | Giấy phép |
|---|---|---|
| Mã nguồn | `api/`, `lib/`, `scripts/`, `public/**/*.html` | [MIT](LICENSE) |
| Dữ liệu + tài liệu | `data/**`, `public/*.json`, `docs/**`, `tests/**` | [CC BY-SA 4.0](LICENSE-DATA) |
| Tờ khai gốc | `data/oz-export/**` | Không phát hành (gitignored) |

Dùng lại dữ liệu được, kể cả cho mục đích thương mại và để huấn luyện AI — miễn
**ghi nguồn** và **chia sẻ ngược** bản phái sinh theo cùng giấy phép. Chi tiết,
nguồn dữ liệu gốc và miễn trừ trách nhiệm: [`NOTICE.md`](NOTICE.md).

⚠️ Đây là tài liệu tham khảo nghiệp vụ, **không phải** phán quyết phân loại của
Hải quan và **không phải** tư vấn pháp lý. Pháp luật XNK thay đổi liên tục — luôn
đối chiếu văn bản gốc còn hiệu lực tại thời điểm khai báo.
