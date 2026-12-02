# Phiếu Tự Nâng Cấp

- **Ngày:** 02/12/2026
- **Thợ:** `5060-agy`
- **Thẻ / PR:** `M-88` / `#2656` (`#2601`)
- **Mô hình đang chạy:** `gemini-4-neon-high`
- **Lỗi (1 câu):** Khi thêm `data/thuc-the/79.jsonl` làm ca `"Bồn tắm"` mất `hoiKhach` (do `nhom:7907:ct:7#bồn tắm` lớp `HUONG_DAN` xếp trước câu hỏi ở `lib/tri-thuc/cua-vao-cong.js`), cả thợ thực thi lẫn người soát `oz-pr-auditor` chỉ kiểm cơ học `cua-vao-cong.js:110` và đếm số lượng `51 -> 52` ca nên để lọt việc đổi kỳ vọng từ `"hỏi khách"` sang `"không hỏi"` (chấp nhận bước lùi bỏ mặc khách ở chỗ mù chất liệu).
- **Luật vi phạm:** Nguyên tắc PR dữ liệu `M-88` không sửa bài kiểm để hợp thức hoá bước lùi hành vi cho khách (`#2656`, `#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Khôi phục kỳ vọng `"Bồn tắm"` phải hỏi khách và ghi vào `KHOANG TRONG DA BIET` trong `scripts/test-tri-thuc-cua-vao.mjs` (giống `4b-4`, giữ ca `"Tấm trải sàn"`, để việc sửa `lib/` đi PR riêng có `qt-duyet`), đồng thời bổ sung quy tắc chặn cứng mọi thay đổi hạ kỳ vọng bài kiểm cửa vào (`ketLuan` hoặc `hoiKhach` lùi về không kết luận và không hỏi) vào `.agents/agents/oz-pr-auditor.md`, `.agents/prompts/ong-kiem-toan.md` và `.agents/skills/oz-hs-code-ops/SKILL.md`.
- **Lần thứ mấy:** 1
