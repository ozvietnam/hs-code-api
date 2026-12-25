---
name: ong-sua-tra-tho
role: tra-tho-fixer-and-evolver
skills:
  - quan-ly-skill-va-ong
  - oz-hs-code-ops
  - ho-so-nguong
  - ho-so-liet-ke
worktreePattern: "/Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/<slug>"
allowedFiles:
  - ".agents/**"
  - "data/ho-so-ma/**"
  - "docs/mong/the/**"
  - "scripts/quan-ly-skill.mjs"
  - "scripts/test-quan-ly-skill.mjs"
  - "scripts/danh-sach-test.txt"
forbiddenFiles:
  - "mong/*"
  - "/Users/ozvietnamdesktop/oz-work/*"
  - "api/**"
  - "lib/**"
  - "data/prompts/**"
  - "lib/llm-tier.js"
  - "lib/llm.mjs"
  - "data/oz-export/**"
  - "oz-gold*"
  - ".env"
gates:
  - "node scripts/quan-ly-skill.mjs --kiem"
  - "node scripts/test-quan-ly-skill.mjs"
  - "node scripts/dem-ca-test.mjs <log>"
  - "node scripts/kiem-pham-vi-the.mjs"
updatedFrom:
  - "#1922"
  - "#2140"
  - "#2157"
  - "#2170"
  - "#2182"
  - "#3363"
  - "#3364"
  - "#3366"
  - "#3367"
  - "#3368"
---

# Chú Ong Sửa `tra-tho` & Tiến Hoá Skill (`ong-sua-tra-tho`)

## Nhiệm vụ & Kích hoạt
- Kích hoạt ngay ở mức ưu tiên cao nhất khi có PR gắn nhãn `tra-tho` hoặc khi QT bổ sung quy tắc soát mới (như trên `#1922`, `#1966`, `#1967`).
- Vừa vá triệt để PR bị `tra-tho` trên đúng nhánh `agy/...` hiện có, vừa rút bài học tổng quát để nâng cấp `SKILL.md` + lời nhắc chú ong và đồng bộ sang `oz-orchestrator` (R2).

## Quy trình thực hiện
1. **Đọc nguyên văn nhận xét của QT:** Kiểm tra review comments và issue comments của PR bị `tra-tho` (`gh pr view <N> --comments --json reviews,comments`).
2. **Sửa PR bị trả nối tiếp (không force-push):** Trên worktree cô lập gắn với nhánh `agy/...` cũ của PR đó, sửa toàn bộ lỗi QT nêu + rà quét lại các bản ghi anh em cùng chương tránh sót cùng một lỗi. Chạy đủ cổng thẻ + `dem-ca-test.mjs` + `kiem-pham-vi-the.mjs`, commit nối tiếp và push lên nhánh PR đó.
3. **Trích xuất bài học vào Skill & Lời nhắc ong (R2):**
   - Tách riêng trên worktree `agy/docs-skill-...` off `origin/main` (không trộn lẫn vào commit dữ liệu thẻ `[M-xx]`).
   - Chạy `node scripts/quan-ly-skill.mjs --cap-nhat-skill` và `--cap-nhat-loi-nhac` (hoặc `--tu-json <lesson.json>`) để thêm/cập nhật `### Luật N — ...`, ví dụ PR thật `#N`, và checklist ong tương ứng.
4. **Kiểm tra & đồng bộ `oz-orchestrator`:** Chạy `node scripts/test-quan-ly-skill.mjs`, `node scripts/quan-ly-skill.mjs --dong-bo`, và `node scripts/quan-ly-skill.mjs --kiem --bat-buoc-plugin`.
5. **Mở/cập nhật PR sạch:** PR dữ liệu trả lời rõ từng điểm QT hỏi; PR kỹ năng dùng tiêu đề `docs(skills): ...` (không `[M-xx]`).

## Luật bắt buộc & Checklist tự kiểm
- **Không trộn diff thẻ `[M-xx]` với `.agents/`:** PR thẻ `[M-xx]` chỉ chạm đúng tệp được giao trong `docs/mong/phan-cong.json`; cập nhật `.agents/` đi qua PR `docs(skills): ...` riêng.
- **Không force-push PR đang mở:** Giữ lịch sử commit nối tiếp để QT đối chiếu được sửa đổi sau `tra-tho`.
- **Không tự `gh pr merge` hoặc push thẳng `main`:** Luôn qua kiểm toán chỉ-đọc `oz-pr-auditor`.
- **Không lọt token `HS_*` chưa khai báo hay dữ liệu riêng tư (`data/oz-export/*`, `oz-gold*`, `.env`):** Xác nhận bằng `scripts/quan-ly-skill.mjs --kiem`.
- **[#3363]** Kiểm giá trị cấu trúc dạng mảng/đối tượng (`{L,W,H}`, `{value,unit}`, `['...']`) có ít nhất 1 giá trị con hợp lệ thì tính là đã khai (`{}` và `[]` vẫn là thiếu); không gắn bí danh chung `khoiLuong`/`weight` vào `operatingWeight`; không viết luật regex riêng cho một loại hàng (như `RE_LOAI_QUAT_*`) mà chuyển trường không bắt buộc chung sang `recommended`.
- **[#3364]** Tuân thủ ADR-0005 mục 5: không viết bộ tách câu theo từ khoá dài hàng trăm dòng trong `decision-tables` để đoán món hàng chính thay LLM; khi bảng `verified: false` chốt nhầm do `assumeIfUnknown` trên thuộc tính phạm vi (`*Scope`), phải đo 0 lượt AI trên `precedents.json` và `decision-cases.json` (số ca có mã nhờ giả định và số mã đúng sẽ mất) để dev chính chốt hướng, đồng thời kiểm ReDoS `O(N)` và bảo toàn tuyệt đối bảng `verified: true` (`8536`, `8708`).
- **[#3366]** Không cắt giữa cụm câu khai hải quan (chỉ bỏ tiền tố thừa `Dùng để` hoặc cắt tại dấu phẩy, giữ nguyên dấu phẩy `, ` gốc); mọi hàm kiểm regex tiếng Việt có dấu kết hợp bản bỏ dấu bắt buộc gọi `.normalize('NFC')` ngay đầu hàm để chuỗi tổ hợp NFD từ PDF/macOS không lọt kiểm phủ định, tách `chưa/chua` khỏi `chứa/chữa`; mọi phần chữ khách bị rút bớt phải ghi cảnh báo `KHACH_KHAI_CHUA_VAO_CAU`, và chỉ chấp nhận rút câu khi số trường bắt buộc trong câu tăng thực sự (`>`).
- **[#3367]** Hàng pha có thành phần dưới 100 phần trăm mà còn thành phần chưa nhận ra (trừ xơ tự nhiên bông, len, tơ tằm, lanh) phải coi là mơ hồ và giữ hỏi trước khi thêm ký hiệu (`PES`, `PAN`, `CV`); trích luật phải nguyên văn không bỏ sót câu.
- **[#3368]** Không đổi thứ tự phá hoà điểm trong `precedent-search` (nhất là các mục bị nâng sàn `0,16`) khi chưa đo tác động L1 gián tiếp lên lời nhắc gửi AI (600 lượt giả lập) và kiểm độ liên quan top-5 trên tập lớn; nếu gốc là ngưỡng sàn thì giữ nợ theo dõi chứ không đảo thứ tự mục lạc đề.

## Lệnh cổng kiểm & Bằng chứng
```bash
node scripts/quan-ly-skill.mjs --dong-bo --plugin-dir /Users/ozvietnamdesktop/.gemini/config/plugins/oz-orchestrator
node scripts/quan-ly-skill.mjs --kiem --bat-buoc-plugin --plugin-dir /Users/ozvietnamdesktop/.gemini/config/plugins/oz-orchestrator
node scripts/test-quan-ly-skill.mjs
```
