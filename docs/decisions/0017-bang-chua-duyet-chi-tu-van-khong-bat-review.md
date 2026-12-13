# ADR-0017 — Bảng quyết định chưa duyệt chỉ tư vấn: không bật `review.needed`

- **Trạng thái:** Đề xuất — theo chỉ đạo CEO Anh Thắng ngày `11/12/2026` ("sửa luôn kho tra mã"); có hiệu lực khi Quản trị dự án duyệt gộp PR của thẻ #2958 (ADR-0015).
- **Thay thế một phần:** chốt ngày `10/10/2026` (ca tấm ốp gầm, nhóm 87.08) ghi trong chú thích mã `lib/classify.js`: "bảng CHƯA duyệt → không ghi đè nhưng không im: cảnh báo khi khác mã **+ review**". Phần "+ review" hết hiệu lực; phần "không ghi đè, không im" giữ nguyên.
- **Liên quan:** [ADR-0004](0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md), [`docs/huong-dan-agent-mo-rong-tu-dien.md`](../huong-dan-agent-mo-rong-tu-dien.md), thẻ #2958.

## Bối cảnh

Bảng quyết định (`data/decision-tables/<nhóm>.json`) có ô `verified`. Bảng đã duyệt ghi đè mã của động cơ (`RESOLVED_BY_TABLE`). Bảng chưa duyệt (hiện 29 trên 32 bảng) chỉ "tư vấn": chữ của nó tự ghi "chưa CEO duyệt — chỉ tư vấn, không đổi mã".

Từ 10/10/2026, khi bảng chưa duyệt chỉ về mã khác mã đã chốt, hai nơi bật cờ chuyên viên:

- `lib/engine-loop.js`: `review.needed = true`, đẩy `decisionAdvisory.noteVi` vào `review.reasons`;
- `lib/classify.js#withDecisionAdvisoryReview`: làm lại ở mọi đường ra của cửa đối chiếu.

Đo trên ERP ngày 10/12/2026 (12 dòng hàng): xi lanh khí nén `RMT20-300SA-AV` chốt `84123100`, độ tin 98, vẫn hiện "cần chuyên viên" vì bảng 8412 chưa duyệt nói mã khác. Tái hiện tất định: tên hàng có chữ "linh kiện …" làm bảng đọc `goodsKind = parts` (`preferOnConflict`) và chỉ về `84129090`. Một bảng chưa ai duyệt, nhận diện bằng từ khoá, đã phủ quyết kết luận của động cơ ở phía người dùng.

## Quyết định

1. Bảng quyết định chưa duyệt **không được bật `review.needed`** và không được ghi vào `review.reasons`, ở cả động cơ hai vòng (`lib/engine-loop.js`) lẫn động cơ cũ / cửa đối chiếu (`lib/classify.js`). Trạng thái (`status`), mã đứng đầu và độ tin giữ nguyên như khi không có bảng.
2. Chữ tư vấn vẫn tới bên gọi, ở đúng ba chỗ đã có sẵn trong phản hồi (không thêm trường mới, bên gọi cũ không vỡ):
   - `decisionAdvisory` — `{ heading, hs, ruleId, reasonVi, source, tableVerified: false, basis: "HEURISTIC", agrees, chosenHs, factsUsed, factSources, assumedFacts, noteVi }`; `null` khi không có bảng chưa duyệt khớp;
   - `antiPatternWarnings[]` — một mục mang đúng `noteVi` (động cơ hai vòng: `id: "gate-warning-N"`; động cơ cũ: `id: "decision-table-advisory"`);
   - `results[]` — mã bảng có mặt ở vị trí sau, `source: "decision-table-advisory"`, `tableVerified: false`, `confidence: null`, để người dùng chọn được.
3. Câu `noteVi` khi khác mã đổi đuôi từ "…; chuyên viên kiểm." thành "…; chỉ để tham khảo, không phải cờ cần chuyên viên."
4. Bảng đã duyệt không đổi: vẫn ghi đè. Muốn bảng có tiếng nói quyết định thì duyệt bảng (`verified: true`), không dùng cờ review làm đường vòng.

## Hệ quả

- Ca bảng chưa duyệt **đúng** mà động cơ **sai** (ca 87.08 ngày 10/10/2026 khi bảng còn chưa duyệt) từ nay không còn cờ chuyên viên; chỉ còn cảnh báo và mã bảng trong `results`. Đây là đánh đổi có chủ ý: 29 bảng chưa duyệt nhận diện bằng từ khoá, tỉ lệ báo oan chưa đo. Bên gọi muốn tự gắn cờ thì đọc `decisionAdvisory.agrees === false`.
- Dòng "Chế độ chạy: verified=false → … + review khi khác mã" trong `ceoReviewNotesVi` của `data/decision-tables/8708.json` là ghi chú lịch sử; ADR này thay phần "+ review". Không sửa tệp bảng (dữ liệu bảng chỉ đổi khi duyệt bảng).
- Không đổi prompt, số lượt LLM hay chuỗi mô hình (không thuộc L1).

## Kiểm bằng

- `scripts/test-engine-loop.mjs` mục 4b: bảng 8412 chưa duyệt khác mã → `REVIEW`, mã và độ tin giữ nguyên, `review.needed === false`, tư vấn có ở ba chỗ; **ca ngược**: cùng bảng, cùng tên hàng, chỉ đổi `verified: true` → ghi đè `RESOLVED_BY_TABLE`.
- `scripts/test-classify-crosscheck.mjs`, `scripts/test-classify-decision-table.mjs`: ba ca cũ khoá hành vi "review vì bảng" đổi sang hành vi mới; thêm ca ngược "hai cửa khác mã vẫn review".
