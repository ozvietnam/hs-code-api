# Phiếu giao việc S3 — Định tuyến hình hàng dương `"Loại khác"`, vai trò câu luật gốc (`phamViVe`) & khung Chương 98 (`#2748`)

---

## 1. Phiếu việc 6 dòng (`ADR-0036`)

1. **Mã đơn vị & Thẻ liên quan:** `S3` · liên kết `#2748` (số hoá Chú giải Chương 98), `ADR-0007` (đóng dòng `"Loại khác"` bằng điều kiện nguyên tử), `ADR-0013` (Móng v2), và vết đo H2 [`docs/mui-khoan/van-dien-tu-6v.md`](../mui-khoan/van-dien-tu-6v.md).
2. **Mục tiêu & Tác động đo được:** Đóng kín tuyến định hướng ví dụ hàng dương vào `3.357 / 11.871` dòng `"Loại khác"` xuyên nút tiêu đề quốc gia `:td*`; gắn nhãn `vaiTroCau` + `phamViVe` chặn dứt 3 lỗi sai phạm vi vế đo ngày `06/12/2026` (`bieu:3506`, `nhom:4601:ct:6`, `chuong:91:cg:1:g` / `chuong:84:cgpn:3`); dựng sẵn khung nút `chuong:98:cg:1:1...` cho `264` dòng trỏ khoản `1.1` (`856` nút `bieu:98*`, `457` dòng 8 số trong `data/tax.json`) mà vẫn giữ chặt rào `filterChapter98`.
3. **Tài liệu khế ước & Mẫu chuẩn:** [`docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md`](../hop-dong/s3-loai-khac-va-vai-tro-cau.md) và [`docs/hop-dong/mau/s3-loai-khac-vai-tro-cau.json`](../hop-dong/mau/s3-loai-khac-vai-tro-cau.json) (`7` ca mẫu `s3-01..s3-07`).
4. **Ô đất triển khai & Tài sản tái sử dụng:** Đề xuất gộp mã (`PR`) viết mã thực thi chỉ tạo/sửa `lib/tri-thuc/dinh-tuyen-loai-khac.js`, `data/luat-goc/vai-tro-cau.jsonl`, `scripts/luat-goc/kiem-vai-tro-cau.mjs` và bổ sung `scripts/danh-sach-test.txt`; bắt buộc tái sử dụng `lib/hs-tree.js`, `lib/chapter98.js`, `lib/tri-thuc/ghim-toa-do.js`, `lib/tri-thuc/loai-tru.js`.
5. **Rào chắn & Luật sắt:** Không ký tự phần trăm; không tạo cờ viết hoa chưa khai trong `data/luat/bang-co.json` (cờ dự kiến viết chữ thường `hs_dinh_tuyen_loai_khac`, mặc định TẮT); không tự bịa chữ Chú giải Chương 98 khi chưa có `PDF` (tệp tài liệu định dạng di động) Biểu thuế XNK gốc; không chạm đường khách cũ `api/`, `lib/engine-loop.js`, `lib/llm*`.
6. **Cổng nghiệm thu & Nhắc nhở bước tiếp:** Chạy xanh `node scripts/test-hop-dong-s3-loai-khac-luat-goc.mjs` (đủ cả Chặng 1 + Chặng 2) và `node scripts/luat-goc/kiem-vai-tro-cau.mjs` ra `EXIT=0`, đếm ca qua `scripts/dem-ca-test.mjs`; **lưu ý bắt buộc tại PR (đề xuất gộp mã) phần mã thực thi:** thêm dòng `scripts/test-hop-dong-s3-loai-khac-luat-goc.mjs` và `scripts/luat-goc/kiem-vai-tro-cau.mjs` vào `scripts/danh-sach-test.txt` để hệ thống kiểm tra tự động (`CI` — tích hợp liên tục) chạy thường trực mọi lượt.

---

## 2. Khuôn lệnh 6 mục (`OZV-810`)

```text
1. MỤC TIÊU (1 câu):
   Hoàn thiện bộ định tuyến ví dụ hàng dương vào 3.357 dòng "Loại khác" xuyên nút tiêu đề quốc gia :td*, kho vai trò câu vaiTroCau + phamViVe cho data/luat-goc/ và cổng kiểm để chặn 3 lỗi phạm vi vế đo ngày 06/12/2026 cùng khung chờ Chú giải Chương 98 (#2748).

2. Ô ĐẤT ĐƯỢC CHẠM:
   - Gói hợp đồng (đã hoàn thành ở nhánh hiện tại):
     1) docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md
     2) docs/hop-dong/mau/s3-loai-khac-vai-tro-cau.json
     3) docs/giao-viec/mui-s3-loai-khac-luat-goc.md
     4) scripts/test-hop-dong-s3-loai-khac-luat-goc.mjs
   - Ô đất cho PR (đề xuất gộp mã) thực thi tiếp theo:
     1) lib/tri-thuc/dinh-tuyen-loai-khac.js (tạo mới, bọc sau adapter (đầu nối rút-cắm))
     2) data/luat-goc/vai-tro-cau.jsonl (tạo mới theo lược đồ schema (khuôn dữ liệu chuẩn) mục 3 hợp đồng)
     3) scripts/luat-goc/kiem-vai-tro-cau.mjs (tạo mới cổng kiểm tất định)
     4) scripts/danh-sach-test.txt (BẮT BUỘC cập nhật ở PR code: thêm 2 cổng S3 để CI (tích hợp liên tục) tự chạy)
     5) Chỉ khi nối công tắc lên đường khách mới bổ sung khai báo vào data/luat/bang-co.json theo luật L1.
   - CẤM ĐỤNG: api/, lib/engine-loop.js, lib/llm-tier.js, lib/llm.mjs, data/prompts/, data/oz-export/, AGENTS.md, CLAUDE.md, docs/roadmap.md, mọi nhánh mong/*.

3. ĐÃ BIẾT:
   - Toàn biểu có 3.357 / 11.871 dòng 8 số "Loại khác" (3.095 trần + 262 có điều kiện phụ như 84818097); riêng Chương 98 có 856 nút bieu:98*, 457 dòng 8 số trong data/tax.json, 264 dòng biểu trỏ khoản 1.1 Chương 98 (#2748) nhưng data/luat-goc/chuong.jsonl hiện có 0 bản ghi chuong:98*.
   - Ca khoan H2 (docs/mui-khoan/van-dien-tu-6v.md) phát hiện nút :td* (như bieu:848180:td6 -> bieu:848180:td6:td6 -> bieu:84818099) làm tắc đường đi xuống dòng 8 số.
   - 3 lỗi phạm vi vế thật: nhom:4601:ct:6 ("gồm … trừ 46.02"), bieu:3506 (ngưỡng 1 kg chỉ gắn vế 2), chuong:91:cg:1:g + chuong:84:cgpn:3 (loại/ưu tiên gắn điều kiện hạn định).
   - Tài sản bắt buộc tái sử dụng: lib/hs-tree.js, lib/chapter98.js, lib/tri-thuc/ghim-toa-do.js, lib/tri-thuc/loai-tru.js.

4. ĐẦU NỐI RÚT-CẮM (adapter):
   - Toàn bộ định tuyến mới nằm trong 1 tệp lib/tri-thuc/dinh-tuyen-loai-khac.js, tất định hoàn toàn không gọi mô hình ngôn ngữ lớn (LLM).
   - Khi nối đường khách ở bước sau, bọc sau cờ dự kiến viết chữ thường hs_dinh_tuyen_loai_khac (mặc định TẮT, chứng minh đầu ra khi TẮT trùng khớp tuyệt đối với origin/main bằng mã băm sha256).

5. HỢP ĐỒNG "XONG KHI NÀO":
   - node scripts/luat-goc/kiem-vai-tro-cau.mjs > /tmp/oz-s3-code.log 2>&1
   - node scripts/test-hop-dong-s3-loai-khac-luat-goc.mjs >> /tmp/oz-s3-code.log 2>&1; echo "EXIT=$?" >> /tmp/oz-s3-code.log
   - node scripts/dem-ca-test.mjs /tmp/oz-s3-code.log phải trả EXIT=0 với cả Chặng 1 và Chặng 2 đều xanh, 0 ca FAIL (trượt).
   - Cập nhật scripts/danh-sach-test.txt ở PR code để test tổng CI chạy đủ 2 cổng mới.

6. TRẦN & BÀN GIAO:
   - Tối đa 2 vòng sửa. Người viết khác Người chấm: bắt buộc qua kiểm toán độc lập oz-pr-auditor trước khi mở/báo PR.
   - Bàn giao tóm tắt tối đa 10 dòng kèm số đếm trước/sau trên các ca mẫu (số ca tuyến đúng :td*, số câu gán vaiTroCau ghim nguyên văn đạt, 0 rò rỉ 98xx); KHÔNG tự chạy gh pr merge.
```
