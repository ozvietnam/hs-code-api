---
name: hau-kiem-to-khai-erp
description: "Quy trình hậu kiểm tờ khai tham chiếu ERP (Hà Sơn PT) 2 trục (Mã HS chạy mù và Mô tả khai báo ECUS), bảo mật dữ liệu doanh nghiệp, tích sản Từ điển chuẩn cuối chuỗi và chia lô nhỏ cho máy chậm."
---

# Skill `hau-kiem-to-khai-erp`

## 1. Mục đích & Phạm vi

Đánh giá đúng/sai mã HS theo ADR-0004 và thừa/thiếu chữ khai báo ECUS trên từng dòng tờ khai thực tế, trả số liệu về trang live nội bộ /staff/to-khai-tham-chieu trên erp-xnk và tích sản khi KHOP có kiemVet.

- **Nhánh & Worktree:** Làm việc trên worktree cô lập `/Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/<slug>` với nhánh `agy/...` tách sạch từ `origin/main`.
- **An toàn:** Không sửa đường khách L1 (`api/`, `lib/`, `data/prompts/`, `lib/llm-tier.js`, `lib/llm.mjs`), không lộ dữ liệu riêng tư (`data/oz-export/*`, `oz-gold*`, `.env`), tuyệt đối không chạy `gh pr merge` hay push thẳng lên `main`.

---

## 2. Quy tắc & Bài học thực tế

*(Các luật mới rút ra từ lỗi `tra-tho` hoặc nhận xét của QT sẽ được nối tiếp dưới dạng `### Luật N — ...`.)*

### Luật 1 — Chạy mù mã đã khai (ADR-0004)
- **Quy tắc:** Tuyệt đối không truyền maDaKhai vào timTriThucKemCongVaPheu hoặc diBacPhanLoai. Phải tra và đi bậc độc lập từ mô tả trước rồi mới đối chiếu với maDaKhai; mọi kết luận KHOP hoặc LECH bắt buộc có canCuCau ghim nguyên văn trong data/luat-goc/.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - #2852: Cùng một mô tả bơm nước ly tâm khi đổi maDaKhai từ 84137099 sang 39269099 thì kết quả tìm nhóm ứng viên của Phễu 7 kênh phải bất biến và gắn LECH kèm câu luật.

### Luật 2 — Kiểm kép 2 trục Mã HS và Mô tả ECUS (lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js)
- **Quy tắc:** Ngoài 3 ô KHOP / LECH / THIEU_DU_KIEN, luôn chạy Trục 2 qua declaration-validator.js để tách thiếu thông số chương (missing), lọc cảnh báo metadata cột riêng Excel (ORIGIN_MISSING, UNIT_MISSING, WRONG_CONDITION), bắt cụt trần 200 ký tự, từ chung chung cấm khai (các loại, hàng khác) và lời rao thừa.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - #2882: Túi đựng laptop bằng vải khai 84713020 bị Trục 2 báo thiếu cpuModel/ramCapacity/storageCapacity; mô tả van điện từ dài hơn 198 ký tự kết thúc dấu phẩy bị gắn biCat200KyTu.

### Luật 3 — Khóa bảo mật dữ liệu tờ khai doanh nghiệp (0 đẩy GitHub công khai)
- **Quy tắc:** Dữ liệu tờ khai Hà Sơn PT chỉ lưu và xử lý trên erp-xnk (bảng ReferenceDeclarationLine) hoặc ngoài Git trên máy nội bộ. Mọi kịch bản lô phải từ chối đường dẫn tệp nằm trong thư mục git ls-files và tự che PII qua cheThongTin.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - #2863: Công cụ dòng lệnh hậu kiểm chỉ nhận tệp JSONL từ thư mục ngoài repo hoặc /tmp và trả kết quả tổng hợp không chứa tên doanh nghiệp hay SĐT.

### Luật 4 — Chỉ tích sản Từ điển chuẩn cuối chuỗi từ ca KHOP có kiemVet
- **Quy tắc:** Không đúc từ điển chuỗi con thủ công hàng loạt khi chưa qua chuỗi Tìm kiếm -> Phản biện -> So sánh. Chỉ ca KHOP đủ 8 số có kiemVet.dat === true mới được đúc qua tu-dien-chuan-dau-ra.js.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - #2877: 6 PR từ điển thủ công #2870-#2872 và #2875/#2876/#2878 đều bị trả thợ vì đụng chuỗi con và bắt nhầm; chuyển sang hậu kiểm tờ khai ERP giúp vừa soi sai thật vừa tích sản an toàn.

### Luật 5 — Chia lô nhỏ <= 25-50 dòng có dấu nối tiếp khi giao máy chậm (hitachi-agy)
- **Quy tắc:** Không chạy cả tệp 16.541 dòng trong 1 lượt trên trạm yếu. Chia lô nhỏ 25-50 dòng, ghi nhận ngay từng dòng đã xong vào tệp kết quả JSONL để hỗ trợ --tiep-tuc khi nối lại.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - #2882: Bài test lô nhỏ 6 dòng trên os.tmpdir chạy dưới 3 giây, không đụng bộ test 26 phút.

---

## 3. Lệnh tự kiểm trước khi nộp

```bash
node scripts/quan-ly-skill.mjs --kiem
node scripts/test-quan-ly-skill.mjs
```
