# Hướng dẫn AI tra cứu và phân loại HS Việt Nam

Tài liệu tham khảo chi tiết tách từ `AGENTS.md` để giữ tệp đầu vào gọn nhẹ (`<= 6 KB`).

## 1. Lấy tri thức bằng API, đọc trực tiếp hoặc GitHub Raw

### Cách A — Gọi API mở công khai (không cần token)

```bash
curl "https://hs-kb.uythacnhapkhau.com/api/tax?hs=84137090"
curl "https://hs-kb.uythacnhapkhau.com/api/search?q=máy%20bơm&limit=5"
curl "https://hs-kb.uythacnhapkhau.com/api/notes?chapter=84"
curl "https://hs-kb.uythacnhapkhau.com/api/precedents?hs=84137090"
curl "https://hs-kb.uythacnhapkhau.com/api/conflicts?hs=84137090"
curl "https://hs-kb.uythacnhapkhau.com/api/legal-docs"
```

- Đặc tả máy đọc: [`/openapi.json`](https://hs-kb.uythacnhapkhau.com/openapi.json) · Số liệu tổng quan: [`/community-data.json`](https://hs-kb.uythacnhapkhau.com/community-data.json).
- Nhóm sinh nội dung bằng AI (`/api/suggest`, `/api/describe`, `/api/classify`, `/api/match`) mở công khai không cần Bearer token (CEO chốt 09/10/2026):

```bash
curl -X POST https://hs-kb.uythacnhapkhau.com/api/suggest \
  -H "Content-Type: application/json" -d '{"description":"máy bơm nước ly tâm 1.5HP"}'
```

Mỗi lượt tốn chi phí mô hình thật: gọi có chủ đích một lượt cho mỗi mặt hàng. Chỉ nhóm quản trị và ghi dữ liệu (`/api/feedback`, cập nhật biểu thuế, dashboard) mới cần Bearer token.

### Cách B — Đọc thẳng tệp dữ liệu trong repo (offline / RAG)

| Cần gì | Đọc tệp |
|---|---|
| Biểu thuế 11.871 mã | `data/tax.json` |
| Chính sách đã bóc tách | `data/tax-enriched.json` |
| Chú giải chương (87) | `data/notes.json` |
| Chú giải nhóm 4 số (1.228 — đủ mọi nhóm trừ Chương 98) | `data/luat-goc/nhom.jsonl` (mỗi dòng một đoạn in, id `nhom:<4 số>:ct:<n>`), chú giải phân nhóm ở `data/luat-goc/phan-nhom.jsonl` |
| Sổ tay nhóm (tiêu chí, loại trừ, trích nguyên văn) | `data/so-tay/<nhóm>.json` |
| Tiền lệ TB-TCHQ (1.103 mã trong biểu hiện hành) | `data/precedents.json` ([hướng dẫn trích](huong-dan-trich-tb-tchq.md)) |
| Cảnh báo mã dễ nhầm (92) | `data/conflicts.json` |
| Bảng quyết định phân giải | `data/conflict-tables.json` |
| Văn bản pháp luật (113 — 113/113 đã verify) | `data/legal-docs.json` |
| Mã loại hình XNK | `data/customs-types.json` |
| Sản phẩm ví dụ cho mã "Loại khác" | `data/loai-khac-products.jsonl` |
| Nguồn gốc từng tệp & hạn đối chiếu | `data/SOURCES.json`, `data/data-freshness.json` |

### Cách C — Đọc qua GitHub Raw khi domain bị chặn

```text
https://raw.githubusercontent.com/ozvietnam/hs-code-api/main/<đường-dẫn-tệp>
```

Ví dụ: `.../main/data/tax.json`, `.../main/data/conflicts.json`, `.../main/public/openapi.json`, `.../main/AGENTS.md`. Không dùng CDN bên thứ ba cho dữ liệu thuế (raw cache 5 phút, CDN dễ giữ bản cũ nhiều ngày).

---

## 2. Playbook 7 bước cho mọi agent

1. Có mã 8 số rồi → bước 5. Chưa có → bước 2.
2. `POST /api/suggest` với `{"description": "<tên hàng + chất liệu + công dụng + thông số>"}`.
3. Đọc `status` và làm theo `nextAction`:
   - `NEED_FACTS` → hỏi từng câu trong `nextAction.questions` (có `optionsVi` thì đọc lựa chọn), gọi lại `/api/suggest` kèm `facts`.
   - `REVIEW` / `RESOLVED_BY_TABLE` → sang bước 4.
   - `NEEDS_EXPERT` → báo cần chuyên viên và liệt kê `nextAction.optionsHs`. Dừng.
   - `NO_CANDIDATES` → xin mô tả rõ hơn, quay lại bước 2.
4. Trình bày tối đa 3 gợi ý: `hsCode`, `nameVi`, `reasoning`, mọi mục trong `antiPatternWarnings`, `residualAdvisory`, `confusionWarning`. Không nói phần trăm chắc chắn; giữ nguyên `[chưa kiểm chứng]` trong `reasoning`.
5. `GET /api/tax?hs=<mã>&origin=<ISO-2, mặc định CN>`: đọc `acfta.forOrigin` (`eligible: false` → `taxNkPreferential` MFN), `mfnTemporary` / `mfnTemporaryNote` (mức MFN đang áp tạm thời kèm `validUntil` + `legalBasis`), `vatReduction`, `policyByHs` (`policyStatus: "NOT_RECORDED"` → `policyNoteVi`), và `tariff.noteVi`.
6. Cần mô tả tờ khai → `POST /api/describe`, kiểm tra `compliance.level`, `compliance.warnings[]` và cờ `degraded`.
7. Kết thúc bằng nguồn + ngày dữ liệu (`tariff.effectiveDate`) + cảnh báo tham khảo nghiệp vụ.

**Ví dụ vòng hỏi–đáp:**

```text
→ POST /api/suggest {"description":"thang máy lắp trong tòa nhà, động cơ điện"}
← status: NEED_FACTS, nextAction.questions: [{attribute:"liftKind", optionsVi:[{index:1,value:"passenger",labelVi:"chở người"}, ...]}]
→ POST /api/suggest {"description":"thang máy lắp trong tòa nhà, động cơ điện","facts":{"liftKind":"chở người"}}
← status: REVIEW (hoặc RESOLVED_BY_TABLE), decisions[].factsUsed.liftKind = "passenger"
```

---

## 3. Quy trình 6 bước xác định mã HS

Thực hiện theo trình tự (tương ứng động cơ hai vòng `lib/engine-loop.js` trên máy thật):

1. **Thu đủ dữ kiện** (`data/chapter-specific-rules.json`, `data/attributes.json`): vật liệu/tỷ lệ (Ch. 39, 42, 52, 61, 62, 72–76), công dụng/nguyên lý (Ch. 84, 85, 90), thông số kỹ thuật, tình trạng mới/cũ/rời, mã CAS & độ tinh khiết (Ch. 28, 29).
2. **Khoanh chương, đọc chú giải (GIR 1):** chú ý mệnh đề loại trừ (867/1.269 nhóm có loại trừ).
3. **Chọn nhóm 4 số rồi xuống 6 và 8 số (GIR 6):** chỉ so phân nhóm cùng cấp.
4. **Kiểm cụm mã dễ nhầm & bảng quyết định:** `data/conflicts.json`, `data/conflict-tables.json`.
5. **Đối chiếu tiền lệ (`data/precedents.json`):** kiểm còn hiệu lực.
6. **Tra thuế và chính sách chuyên ngành** để tránh tắc cửa khẩu.

**Các API khác ngoài tra mã:** `POST /api/describe` (mô tả ≤200 ký tự ECUS, TT 39/2018) · `/api/trademark` (Bearer token) · `/api/policy-procedures` · `/api/customs-types` · `/api/data-quality`.

---

## 4. Độ chính xác lịch sử (nền trước ADR-0004)

> **Lưu ý:** Con số dưới đây đo đoán thẳng 8 số một lần trước [`ADR-0004`](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md). Phép đo hiện hành áp dụng bậc thang T1 (4 số) / T2 (4 → 6 số) / T3 (6 → 8 số).

Đo trên 57 tờ khai thật phủ 50 chương HS: đúng chương 73,7% · đúng nhóm 4 số 64,9% · đúng phân nhóm 6 số 40,4% · **đúng đủ 8 số 24,6%** (số mới tại `/community-data.json` → `benchmark`).
Khi `degraded: true` (763 tờ khai giữ riêng, `npm run bench:matrix`, 2026-09-25): đúng 4 số top-1 37,9% / top-3 40,6%; đúng 8 số top-1 8,7% / top-3 14,2%; **0% mã bịa**.

---

## 5. Quy luật test khách thật (Q1–Q5) & Đóng góp ngược

- **Q1 — Tiền lệ:** chạy đủ (1) lời khách nguyên văn, (2) tên EN + cấu tạo, (3) tra ngược bằng **mã 8 số** (tránh `normalizeHs` pad nhầm tiền tố 4/6 số, #538); đối chiếu thêm CROSS/WCO trước khi kết luận "không có".
- **Q2 — Từ vựng trượt:** sau khi trả lời ca 0 kết quả / nhiễu nguy hiểm, mở PR bổ sung từ điển cấp nhóm hoặc mở Issue kèm bảng tái hiện.
- **Q3 — Chính sách & KTCL:** đọc `dieu_kien` kèm `canhBao` theo bản chất hàng; khung KTCL áp từ 01/7/2026 (NĐ 37/2026).
- **Q4 — Chế tài & hiệu lực:** gọi `tra_hieu_luc_van_ban` trước khi trích (NĐ 169/2026 thay NĐ 128/2020 từ 01/7/2026); chỉ trích nguyên văn từ PDF ký/Công báo/hợp nhất.
- **Q5 — Danh mục rủi ro (NĐ 37/2026):** lần chuỗi dẫn chiếu trước khi điền `ma_hs` và ghi đích danh nhóm loại trừ vào `ghi_chu`.
- **Đóng góp ngược:** mở GitHub Issue tại `github.com/ozvietnam/hs-code-api/issues` cho cặp mô tả–mã HS đã thông quan (không kèm PII khách hàng), TB-TCHQ mới, cụm dễ nhầm hoặc lỗi dữ liệu.
