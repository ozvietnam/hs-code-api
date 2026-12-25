# AGENTS.md — Cổng vào tri thức HS Việt Nam (`ozvietnam/hs-code-api`)

> **Sắp sửa mã?** Đọc theo thứ tự:
> 1. [`docs/activeContext.md`](docs/activeContext.md) & [`docs/roadmap.md`](docs/roadmap.md) — việc đang dở, lộ trình.
> 2. [`docs/luat-duong-khach.md`](docs/luat-duong-khach.md) — 11 luật khi sửa `api/`, `lib/` + sơ đồ Mermaid (`npm run gen:diagrams`, cổng `test-so-do-mermaid.mjs`).
> 3. [`CLAUDE.md`](CLAUDE.md) — quy ước sửa mã, chạy kiểm thử và cổng gộp PR.
> 4. [`docs/decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md`](docs/decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md) (ADR-0004) & [`docs/decisions/0013-mong-v2-da-huong.md`](docs/decisions/0013-mong-v2-da-huong.md) (ADR-0013), cùng [`docs/ke-hoach-do-thi-tri-thuc-hs.md`](docs/ke-hoach-do-thi-tri-thuc-hs.md) (ADR-0002).
>
> Hai bảng nguồn sự thật thay cho việc đọc lại mã: `data/luat/dau-noi.json` và `data/luat/bang-co.json`. Thêm bộ kiểm mới vào `scripts/danh-sach-test.txt`, không sửa `package.json`.

---

## 1. Nguyên tắc bất di bất dịch

- **Không đoán mã HS từ trí nhớ:** Biểu thuế có `11.871` mã 8 số (`data/tax.json`). Luôn tra API hoặc tệp dữ liệu trong kho.
- **Dẫn nguồn kèm ngày (`generatedAt` / `version`) và mức `basis`.**
- **Ranh giới bắt buộc:** không khẳng định mã 8 số chắc chắn (nền lịch sử trước ADR-0004 chỉ đạt 24,6 phần trăm ở mức 8 số); không bịa số hiệu văn bản (`113/113 được verify` trong `data/legal-docs.json`); không đọc hay đẩy `data/oz-export/` hoặc thông tin khách hàng lên Git; không tự gắn nhãn GIR ngoài `lib/gir.js`.
- **Cảnh báo:** Tham khảo nghiệp vụ — **không phải** phán quyết phân loại của Hải quan.

---

## 2. Nguồn tri thức & Playbook ngắn

Chi tiết curl, ví dụ hỏi–đáp, quy trình 6 bước và số đo lịch sử xem [`docs/huong-dan-ai-tra-ma.md`](docs/huong-dan-ai-tra-ma.md).

- **API công khai (không token):** `GET /api/tax?hs=...`, `/api/search?q=...`, `/api/notes?chapter=...`, `/api/precedents?hs=...`, `/api/conflicts?hs=...`, `/api/legal-docs`, `/api/policy-procedures`, `/api/customs-types`, `/api/data-quality`; nhóm AI `POST /api/suggest`, `/api/describe`, `/api/classify`, `/api/match` tại `https://hs-kb.uythacnhapkhau.com` (đặc tả `/openapi.json`).
- **Tệp dữ liệu tĩnh & GitHub Raw** (`raw.githubusercontent.com/ozvietnam/hs-code-api/main/<tệp>`):
  - Biểu thuế `11.871` mã: `data/tax.json` (`data/SOURCES.json`, `data/data-freshness.json`)
  - Chú giải chương (`87`) & nhóm 4 số (`1.269`): `data/notes.json`, `data/luat-goc/nhom.jsonl` (mỗi dòng một đoạn in, id `nhom:<4 số>:ct:<n>`)
  - Tiền lệ TB-TCHQ (1.124 mã trong biểu hiện hành): `data/precedents.json`
  - Cảnh báo mã dễ nhầm (102) & bảng quyết định: `data/conflicts.json`, `data/conflict-tables.json`
  - Văn bản pháp luật (113) & mã loại hình: `data/legal-docs.json`, `data/customs-types.json`
- **Playbook ngắn:** `POST /api/suggest` → làm đúng `nextAction` (`NEED_FACTS` hỏi từng câu có `optionsVi` rồi gọi lại kèm `facts`; `REVIEW`/`RESOLVED_BY_TABLE` đưa tối đa 3 gợi ý; `NEEDS_EXPERT` dừng chuyển chuyên viên) → chốt mã xong gọi `GET /api/tax?hs=<mã>&origin=CN` (đọc `acfta.forOrigin`, `mfnTemporary`, `vatReduction`, `policyByHs`) → `POST /api/describe` nếu cần mô tả ECUS.

---

## 3. Đọc `basis`, `status` và ba cái bẫy

| `basis` / `status` | Ý nghĩa & Hành động |
|---|---|
| `RULE_TABLE` / `DETERMINISTIC` | Có căn cứ chắc chắn, dùng được cho giải trình |
| `HEURISTIC` / `LLM_ASSERTED` | Ước lượng hoặc AI khai — phải nói rõ cần kiểm chứng |
| `NEED_FACTS` / `REVIEW` / `RESOLVED_BY_TABLE` | Hỏi tiếp `nextAction.questions`, hoặc đưa tối đa 3 gợi ý để người dùng chọn |
| `NEEDS_EXPERT` / `NO_CANDIDATES` | Báo cần chuyên viên kèm `optionsHs`, hoặc xin mô tả rõ hơn |

> **Ba cái bẫy:** (1) `taxAcfta` ghi `"0 (-CN)"` nghĩa là hàng TQ **không** hưởng 0 phần trăm — đọc `acfta.forOrigin.eligible`; (2) `degraded: true` chỉ là thứ tự tìm kiếm, không phải đáp án; (3) `confidence` chưa hiệu chuẩn, không trình bày như xác suất đúng. Đừng nhầm `rankingSignals[]`, `chapterGuidance[]` với GIR.

---

## 4. Quy luật Q1–Q5 & Văn phòng OZ (`ADR-0001`)

- **Q1–Q5:** Tra tiền lệ đủ 3 đường bằng **mã 8 số** + đối chiếu CROSS/WCO (Q1); mở PR từ điển/issue khi từ vựng trượt (Q2); đọc `dieu_kien` + `canhBao` theo NĐ 37/2026 (Q3); gọi `tra_hieu_luc_van_ban` và trích PDF Công báo/hợp nhất trước khi đáp chế tài theo NĐ 169/2026 (Q4); nội suy dẫn chiếu + ghi phủ định khi nạp rủi ro (Q5). Chi tiết tại [`docs/huong-dan-ai-tra-ma.md`](docs/huong-dan-ai-tra-ma.md).
- **Giấy phép:** Mã nguồn MIT · Dữ liệu CC BY-SA 4.0 ([`NOTICE.md`](NOTICE.md)). Luôn ghi nguồn + ngày dữ liệu.
- **Văn phòng OZ (`ADR-0001`):** Kho `hs-code-api` (`DA-HS`) chỉ lo mã nguồn; việc server `.120` tạo phiếu tại `docs/viec/` (`docs/viec/README.md`). Thắc mắc tiền/xóa dữ liệu/bật production/chiến lược → leo thang CEO qua Giám đốc.
- **Tầng nhóm 4 số:** Đọc [`docs/tang-4so/LUAT-DO.md`](docs/tang-4so/LUAT-DO.md) trước khi sửa.
