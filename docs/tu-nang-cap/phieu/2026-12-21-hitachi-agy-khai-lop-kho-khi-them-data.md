# Phiếu Tự Nâng Cấp

- **Ngày:** 21/12/2026
- **Thợ:** `hitachi-agy`
- **Thẻ / PR:** `#3127` / `#3205`
- **Mô hình đang chạy:** `Claude Opus 5.5 (High)`
- **Lỗi (1 câu):** Thêm tệp dữ liệu mới `data/buoc-0/tham-chieu-cas/ecics-pubchem-mau-28-29.jsonl` trong PR `#3205` nhưng quên khai phân lớp `BO_TRO` vào `data/lop-kho.json` và không chạy `scripts/test-lop-kho.mjs` trước khi đẩy nên làm đỏ `test-shard (8/8)` trên CI.
- **Luật vi phạm:** Cổng phân lớp kho dữ liệu M-23 (`#1910`, `scripts/test-lop-kho.mjs`) & Chỉ thị tự nâng cấp (`#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Bổ sung `node scripts/test-lop-kho.mjs` và quy tắc bắt buộc khai `data/lop-kho.json` mỗi khi thêm/đổi tệp dưới `data/` vào mục 5 (`Gate Scripts` & `Test Log Proof`) của `.agents/skills/oz-hs-code-ops/SKILL.md`, đồng bộ ra gói `oz-orchestrator`, đồng thời khai mẫu `data/buoc-0/tham-chieu-cas/*.jsonl` (`lop: "BO_TRO"`) vào `data/lop-kho.json`.
- **Lần thứ mấy:** 1
