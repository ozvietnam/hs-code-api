# Tổng quan dự án `hs-code-api`

> Bản đồ nhanh để hiểu **đang có gì, gọi API thế nào, data thu thập ra sao, cần làm gì tiếp.**
> Dành cho CEO đọc trong 5 phút. Chi tiết kỹ thuật xem `README.md`.

**Domain production:** `https://hs-kb.uythacnhapkhau.com`

---

## 1. Dự án này để làm gì?

Một dịch vụ **API tra cứu HS code + thuế + chính sách**. Đang gọi sang: ERP `erp-xnk`, Cổng OZ (trợ lý trên web, Claude, ChatGPT), bot Zalo và trang tính cước `oz-freight-api`. Đích: chọn đúng mã 8 số theo luật, kèm căn cứ, và máy thật luôn khoẻ. Bản chất công việc:

> **Thu thập tài liệu (biểu thuế, chú giải, văn bản pháp luật, tờ khai cũ) → chuẩn hoá thành dữ liệu sạch → phơi ra API chuẩn** để các hệ thống trên cùng dùng, thay vì mỗi nơi tự tra tay.

**Bản đồ đang có, mở ra xem, không cần vẽ lại:**

| Muốn biết | Mở |
|---|---|
| Kho dữ liệu nào nuôi API nào | [Trang sơ đồ](https://hs-kb.uythacnhapkhau.com/so-do/) (đo 25/12/2026) |
| Món hàng đi từ cửa vào tới lúc ra mã | Trang ghi ở thẻ #3369 (trang riêng tư, vẽ 25/12/2026) |
| Luật nào nối vào bước nào | [`luat-duong-khach.md`](luat-duong-khach.md) (sơ đồ do máy sinh) |
| Đang ở mốc nào, việc kế là gì | [`roadmap.md`](roadmap.md) · [`activeContext.md`](activeContext.md) |

Các năng lực chính API làm được:
1. **Xác định mã HS & định danh hàng** (`/api/classify` — chính, động cơ hai vòng; `/api/suggest`; `/api/identify` định danh hàng; `/api/match` đã deprecated)
2. **Tra thuế & căn cứ** theo mã HS (`/api/tax`, `/api/evidence-pack` gói căn cứ soát/giải trình)
3. **Sinh mô tả, soát tờ khai & giải trình** (`/api/describe` chuẩn TT 39/2018, `/api/declaration-check` soát tờ khai K1–K7, `/api/dispute-draft` soạn hồ sơ giải trình)

---

## 2. Chúng ta ĐANG CÓ GÌ (kho dữ liệu)

| Lớp dữ liệu | Số lượng | Dùng để |
|---|---|---|
| **Biểu thuế HS** | 11.871 mã | Tra thuế NK/ACFTA/VAT, tên hàng |
| **Chính sách đã bóc tách (AI)** | 7.915 mã (`tax-enriched.json`) | Cảnh báo giấy phép / kiểm tra / hạn ngạch khi NK |
| **Văn bản pháp luật** | 113 văn bản đánh index, **đủ 113 đã verify tiêu đề thật**; sổ PLHQ dùng để đối chiếu hiệu lực có 3.664 văn bản | Trả tên + link văn bản gốc thay vì chỉ mã |
| **Chú giải chương/nhóm** | 97 chương (`chu-giai-chuong.json`) · 1.228 nhóm 4 số (đủ mọi nhóm trừ Chương 98 — `luat-goc/nhom.jsonl`); `notes.json` 94 chương | Hỗ trợ phân loại đúng (quy tắc GIR) |
| **Sổ tay chú giải** | 1.269 nhóm (`data/so-tay/`) | Câu hỏi đặc điểm chốt 8 số, cổng loại trừ, ngưỡng và căn cứ dòng biểu |
| **Sổ ranh giới phân nhóm 6 số** | 2.140 phân nhóm (`data/ho-so/ranh-gioi/`) | Tiêu chí phân biệt ở cấp phân nhóm 6 số |
| **Ý kiến phân loại WCO** | 1.038 ý kiến (`data/wco-op/opinions.json`) | Ý kiến phân loại Compendium 2022 kèm bản dịch tham khảo |
| **Tiền lệ TB-TCHQ** | 1.129 mã HS trong biểu hiện hành (1.276 khoá mã) · 5.046 bản ghi, gồm 132 thông báo 2025–2026 | Dẫn chứng cách Hải quan đã phân loại; thu thập từ nguồn công khai, mỗi bản ghi kèm url |
| **Cảnh báo dễ nhầm** | 102 mã HS (`conflicts.json`) · 7 bảng (`conflict-tables.json`) và 36 bảng quyết định 8 số (`decision-tables/`) | Chống nhầm mã và phân giải tất định |
| **Từ điển mâu thuẫn HS** | 326 mặt hàng | DN hay khai mã A, Hải quan hay ấn định mã B + tiêu chí phân biệt; `confusionAlerts[]` trong suggest/search |
| **Tờ khai cũ của Oz** | 10.283 tờ (dữ liệu riêng tư) | AI học từ lịch sử thực tế của công ty |
| **Bộ ngành quản lý** | 16 bộ, ngành | Ánh xạ mã HS → cơ quan cấp phép |

Ngoài ra còn: chú giải chi tiết (explanatory notes), mã loại hình XNK (QĐ 1357), từ điển thuật ngữ, đơn vị tính TCHQ, bản đồ thương hiệu → sản phẩm...

---

## 3. Gọi API thế nào?

**Xác thực:** nhóm tra cứu chỉ đọc và 4 đường AI (`suggest`, `describe`, `classify`, `match`) mở công khai, không cần
token (CEO chốt 09/10/2026 — xem `AGENTS.md` mục 2). Nhóm quản trị, ghi dữ liệu và các endpoint kín (`/api/identify`, `/api/declaration-check`, `/api/evidence-pack`, `/api/dispute-draft`, `/api/confusion-pairs`) cần header:
```
Authorization: Bearer <HS_API_TOKEN>
```

**Các endpoint chính** (nhóm theo mục đích):

| Mục đích | Endpoint |
|---|---|
| Kiểm tra dịch vụ sống | `GET /api/health` (không cần token) |
| Tra thuế 1 mã HS | `GET /api/tax?hs=85171300` (mở công khai) |
| Tìm HS theo từ khoá | `GET /api/search?q=điện thoại` (mở công khai) |
| Phân loại HS (chính, động cơ hai vòng) | `POST /api/classify` (mở công khai) |
| Gợi ý HS bằng AI | `POST /api/suggest` (mở công khai, body: `{description}`) |
| Định danh hàng hoá | `POST /api/identify` (Bearer) |
| Soát tờ khai (K1–K7) | `POST /api/declaration-check` (Bearer) |
| Gói căn cứ soát/giải trình | `POST /api/evidence-pack` (Bearer) |
| Soạn hồ sơ giải trình | `POST /api/dispute-draft` (Bearer) |
| Sản phẩm ERP → HS | `POST /api/match` (**[DEPRECATED]** — dùng `/api/classify` hoặc `/api/suggest`) |
| Sinh mô tả khai báo | `POST /api/describe` (mở công khai) |
| **Tra văn bản pháp luật** | `GET /api/legal-docs` · `GET /api/legal-docs/:code` (mở công khai) |
| **Ý kiến phân loại WCO** | `GET /api/wco-opinions?hs=` (mở công khai) |
| Chú giải chương | `GET /api/notes?chapter=39` (mở công khai) |
| Tiền lệ / cảnh báo nhầm | `GET /api/precedents?hs=` · `GET /api/conflicts?hs=` (mở công khai) · `GET /api/confusion-pairs?q=` (Bearer) |

Ví dụ:
```bash
# Tra thuế mở công khai, không cần Bearer token:
curl "https://hs-kb.uythacnhapkhau.com/api/tax?hs=85171300"
```

> Chi tiết riêng thư viện văn bản pháp luật: xem **`docs/legal-docs-api.md`**.

---

## 4. API trả kết quả dạng gì?

JSON, tên trường **camelCase** đúng chuẩn ERP mong đợi.

**a) Tra thuế** — `/api/tax?hs=85171300`:
```json
{
  "hsCode": "85171300",
  "nameVi": "- - Điện thoại thông minh",
  "taxNkPreferential": "0",
  "taxAcfta": "0 (-BN)",
  "taxVat": "8/10",
  "vatReduction": { "rate": "8", "alternateRate": "10", "reduced": true, "validUntil": "2026-12-31" },
  "hasPolicyWarning": true,
  "warnings": {
    "summary": "Hàng thuộc diện quản lý chuyên ngành...",
    "legalCitations": [
      { "code": "08/2023/TT-BCT", "titleVi": "...", "url": "https://...", "status": "AMENDED" }
    ]
  }
}
```
→ ERP chỉ cần đọc `titleVi` + `url` để hiển thị văn bản, không phải tự tra. Ví dụ lấy ngày 28/12/2026, đã rút gọn. Từ 01/01/2027 mức giảm VAT hết hạn, API tự thôi trả mức 8.

**b) Văn bản pháp luật** — `/api/legal-docs`:
```json
{
  "total": 113,
  "items": [
    { "code": "113/2017/ND-CP", "titleVi": "Quy định chi tiết... Luật Hóa chất",
      "issuerFullVi": "Chính phủ", "status": "EXPIRED", "url": "https://...",
      "issuedDate": "2017-10-09", "scopeHsChapters": ["25","26","27", "..."],
      "citedInHsCount": 667, "severityMax": "HIGH", "verified": true }
  ]
}
```
> Cả 113 văn bản đều có `verified: true` + `titleVi`/`url` thật.

**c) Gợi ý HS (AI)** — `/api/suggest`: trả danh sách mã ứng viên + độ tin cậy + `girRulesApplied` (audit trail) + `evidenceTrace` (tiền lệ Oz tương tự).

---

## 5. Chúng ta thu thập & chuẩn hoá data thế nào?

Dữ liệu đi qua **pipeline nhiều lớp**, mỗi lớp làm sạch thêm:

```
Nguồn thô                        →  Script chuẩn hoá            →  File sạch              →  API
─────────────────────────────────────────────────────────────────────────────────────────────
Biểu thuế TCHQ (Excel)           →  import + snapshot           →  tax.json (11,871 mã)   →  /api/tax
Cột chính sách (chữ tự do)       →  Gemini bóc tách (AI)        →  tax-enriched.json      →  warnings
Mã VB trong chính sách           →  extract-legal-refs.mjs      →  legal-docs.json (113)  →  /api/legal-docs
Tiêu đề VB (tra tay, chính thống)→  legal-doc-titles.json       →  apply-verified-titles  →  titleVi thật (113)
Kho tri thức cũ (hs-knowledge)   →  import-legacy               →  notes/precedents/...   →  /api/notes...
Tờ khai Excel của Oz (riêng tư)  →  import + embed vector       →  oz-declarations        →  /api/suggest
```

**Nguyên tắc bất biến:**
- **Không bịa dữ liệu.** Tiêu đề văn bản chỉ ghi khi đã đối chiếu nguồn chính thống (congbao.chinhphu.vn, vbpl.vn, thuvienphapluat.vn...).
- **Dữ liệu verify không mất khi rebuild** (lưu riêng ở `legal-doc-titles.json`).
- **Dữ liệu khách hàng (tờ khai Oz) không commit công khai** (gitignore).
- Mỗi lớp có **test tự động** (VD `npm run test:legal-docs` → 34/34).

---

## 6. Đang CẦN GÌ TIẾP?

Thứ tự việc và số đo nằm ở [`roadmap.md`](roadmap.md), việc đang dở ở [`activeContext.md`](activeContext.md). Tóm tắt ngày 28/12/2026:

1. **Trước 01/01/2027:** bỏ câu dẫn các phụ lục đã bị bãi bỏ (#3442) và chuyển kiểm dịch động vật sang thông tư mới (đang nằm trong #3447).
2. **Đúng nhóm, hỏi trúng:** từ 22/12 máy ra đủ mã 8 số ở 168/204 lượt ERP, khớp nhóm 4 số với nhân viên ở 56/71 dòng so được. Chưa có lượt nào khách trả lời câu máy hỏi.
3. **Bộ đi theo luật từng bậc:** đã viết, chưa bật cho khách; đang chờ thử trên khoảng 10 món khó.
4. **Chính sách:** cần một số đo xem còn bao nhiêu mã dẫn văn bản hết hiệu lực.

**Đã xong hoặc thôi làm so với bản 25/11:** đủ 113/113 văn bản có tiêu đề thật. 457 mã trống thuế VAT và tên tiếng Anh đều thuộc Chương 98; API trả kèm VAT và tên của mã hàng tương ứng ở trường `mappedHs`. Thẻ #34 đã đóng ngày 11/12, thay bằng `roadmap.md`.

---

*Cập nhật: 2026-12-28. Thư mục tài liệu: `README.md` (kỹ thuật đầy đủ) · `docs/legal-docs-api.md` (API văn bản) · `docs/TONG-QUAN.md` (file này).*
