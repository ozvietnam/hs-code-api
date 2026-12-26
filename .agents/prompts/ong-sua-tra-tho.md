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
  - "ADR-0005"
---

# Chú Ong Sửa `tra-tho` & Tiến Hoá Skill (`ong-sua-tra-tho`)

> **Nguyên tắc số 0 trước khi viết luật dò chữ (ADR-0005, #3364, #3367):** Trước khi viết hoặc sửa bất kỳ luật dò chữ nào trong tên hay mô tả hàng, bắt buộc đếm xem bao nhiêu tên hàng khách thật và câu hỏi đầu cho khách bị ảnh hưởng. **Bằng 0 thì dừng và giữ nguyên `main`, không làm** — hiểu tên hàng là việc của AI; dữ liệu luật đưa vào sổ tay cho AI đọc.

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
- **[#3363]** Kiểm giá trị cấu trúc dạng mảng/đối tượng (`{L,W,H}`, `{value,unit}`, `['...']`) có ít nhất 1 giá trị con hợp lệ thì tính là đã khai (`{}` và `[]` vẫn là thiếu); không gắn bí danh chung `khoiLuong`/`weight` vào `operatingWeight`; không viết luật regex riêng cho một loại hàng (như `RE_LOAI_QUAT_*`) mà chuyển trường không bắt buộc chung sang `recommended`; tách dữ liệu khách thật (`raw.congDung`) khỏi trường AI suy đoán vòng 1 (`product.purpose`) khi dựng `attrsForMissing`; khi chạm tệp có `callLLM` mà không đổi lời nhắc phải ghi rõ dòng `Không đổi hành vi LLM:` trên thân PR cho cổng `kiem-pr-l1.mjs`.
- **[#3364]** Đã đóng giữ `main` theo ADR-0005 mục 5: không viết bộ tách câu hàng trăm dòng đoán món hàng chính thay AI; phép đo 0 lượt AI chứng minh chặn `RESOLVED` khi giả định phạm vi `*Scope` trên 11 bảng chưa duyệt làm mất 63 trên 64 tiền lệ đúng 8 số chỉ để giảm 14 ca chốt nhầm sang nhóm khác (không đáng, gốc nằm ở bước tìm kiếm xếp hạng trước khi vào bảng); luôn bảo toàn tuyệt đối bảng `verified: true` (`8536`, `8708`) và kiểm ReDoS `O(N)`.
- **[#3366]** Không vá danh sách từ phủ định vô tận hay xoá thông số không có số quyết định mã: thay bằng 1 bất biến bảo toàn đối chiếu trực tiếp với `main` — mọi điều khách khai có trong câu của `main` phải còn nguyên trong câu mới, chỗ trống chỉ lấy từ tên biểu thuế máy tự thêm (`tenBieuThue`), tiền tố `Dùng để` (chuẩn hoá `.normalize('NFC')`) và khử màu lặp chỉ khi cụm màu đứng trọn một đoạn giữa hai dấu chấm phẩy (`; màu X; `, không cần danh sách bộ phận `BO_PHAN_MAU`), giữ phần thêm trong `lib/` dưới 120 dòng và chứng minh 0 câu mất chữ khách trên toàn tập đối chứng.
- **[#3367]** Đã đóng giữ `main` sau 5 vòng sửa `soi-truc`: dù rút xuống dưới 60 dòng và `O(N)` dưới 0,25 giây nhưng đo trên tên hàng khách thật và câu hỏi đầu cho khách đều đổi 0 câu, trong khi vẫn bác nhầm nhóm đúng ở các ca có lớp phụ (`vải dệt thoi viscose, lót 100 phần trăm PES`); bài học chốt là đo tác động trên tên hàng khách thật trước khi viết luật dò chữ (bằng 0 thì dừng), còn danh mục polyme theo Chú giải 1 Chương 54 để trong sổ tay cho AI đọc chứ không viết thành luật cứng loại nhóm.
- **[#3368]** Không đổi thứ tự phá hoà điểm trong `precedent-search` (nhất là các mục bị nâng sàn `0,16`) khi chưa đo tác động L1 gián tiếp lên lời nhắc gửi AI (600 lượt giả lập) và kiểm độ liên quan top-5 trên tập lớn; nếu gốc là ngưỡng sàn thì giữ nợ theo dõi chứ không đảo thứ tự mục lạc đề.

## Lệnh cổng kiểm & Bằng chứng
```bash
node scripts/quan-ly-skill.mjs --dong-bo --plugin-dir /Users/ozvietnamdesktop/.gemini/config/plugins/oz-orchestrator
node scripts/quan-ly-skill.mjs --kiem --bat-buoc-plugin --plugin-dir /Users/ozvietnamdesktop/.gemini/config/plugins/oz-orchestrator
node scripts/test-quan-ly-skill.mjs
```
