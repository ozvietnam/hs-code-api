# Giao việc Mũi S2: Thực thi Hàng Phức Hợp & Đệ quy Máy Chủ (`B6`)

Tài liệu giao việc cho giai đoạn viết mã thực thi sau khi đã chốt khế ước tại [`docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md`](../hop-dong/s2-hang-phuc-hop-va-may-chu.md) và bộ 6 ca mẫu tại [`docs/hop-dong/mau/s2-hang-phuc-hop.json`](../hop-dong/mau/s2-hang-phuc-hop.json).

---

## 1. Phiếu việc 6 dòng (`ADR-0036`)

1. **Đơn vị & Thẻ:** Mũi `S2` — Thực thi hai mô-đun (khối mã chức năng độc lập) phân rã hàng phức hợp và đệ quy máy chủ bước `B6` (`ADR-0004`).
2. **Ô đất sở hữu độc quyền:** `lib/tri-thuc/hang-phuc-hop.js`, `lib/tri-thuc/may-chu-bo-phan.js`, và bật Chặng 2 trong `scripts/test-hop-dong-s2-hang-phuc-hop.mjs` (cùng đăng ký `scripts/danh-sach-test.txt` khi mở `PR` — đề xuất gộp mã).
3. **Tài sản bắt buộc bám:** `docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md`, `docs/hop-dong/mau/s2-hang-phuc-hop.json`, `lib/gir.js`, `lib/do-thi/chu-giai-2-phan-xvi.js`, `lib/tri-thuc/goi-bac.js`, `lib/tri-thuc/ghim-toa-do.js`, `lib/tri-thuc/kiem-vet.js`.
4. **Ranh giới an toàn (`L1` & không chạm đường khách):** Không sửa `api/`, `lib/engine-loop.js`, `lib/classify.js`, `data/prompts/`, `data/luat/bang-co.json`; nếu nối vào `goi-bac.js` về sau thì bọc sau lớp nối trung gian dễ rút-cắm (`adapter`) và công tắc mặc định TẮT (`hs_goi_bac_hang_phuc_hop`, chưa mở cờ chữ hoa ở mũi này).
5. **Cổng hoàn thành (`EXIT=0`):** Chạy `node scripts/test-hop-dong-s2-hang-phuc-hop.mjs` đạt cả Chặng 1 lẫn Chặng 2 (đủ 6 ca mẫu xanh, 0 ký tự phần trăm, 0 tên cờ lạ) kèm `node scripts/dem-ca-test.mjs`.
6. **Bàn giao & Trần sửa:** Tối đa 2 vòng tự sửa sau kiểm toán độc lập; cấm tự chạy `gh pr merge` (lệnh tự gộp đề xuất trên kho); giữ nguyên `0` tệp ngoài ô đất.

---

## 2. Khuôn lệnh giao việc 6 mục (chuẩn `OZV-810`)

1. **MỤC TIÊU (1 câu):** Xây dựng `lib/tri-thuc/hang-phuc-hop.js` (`phanRaHangPhucHop`) và `lib/tri-thuc/may-chu-bo-phan.js` (`xacDinhMayChuBoPhan`) chạy tất định theo đúng khế ước `S2`, vượt qua 100 trên 100 điểm kiểm chứng (tức đủ 6 trên 6 ca mẫu) ở cả Chặng 1 và Chặng 2 của `scripts/test-hop-dong-s2-hang-phuc-hop.mjs`.
2. **Ô ĐẤT ĐƯỢC CHẠM:**
   - **Được tạo/sửa:** `lib/tri-thuc/hang-phuc-hop.js`, `lib/tri-thuc/may-chu-bo-phan.js`, `scripts/danh-sach-test.txt` (thêm đúng 1 dòng cho `scripts/test-hop-dong-s2-hang-phuc-hop.mjs` khi mở `PR` thực thi mã).
   - **Cấm đụng:** `api/`, `lib/engine-loop.js`, `lib/classify.js`, `lib/do-thi/chu-giai-2-phan-xvi.js`, `lib/gir.js`, `data/`, `AGENTS.md`, `CLAUDE.md`, `docs/roadmap.md`, và mọi ô đất của đơn vị S1, S3, S4, S5, S6.
3. **ĐÃ BIẾT:**
   - Hợp đồng chuẩn và lược đồ cấu trúc dữ liệu (`schema`) nằm tại `docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md`.
   - Bộ 6 ca mẫu đã ghim tọa độ luật gốc (`data/luat-goc/`) và mã thuế (`data/tax.json`) nằm tại `docs/hop-dong/mau/s2-hang-phuc-hop.json`.
   - `lib/do-thi/chu-giai-2-phan-xvi.js` đã xử lý sẵn thứ tự `LOAI_TRU_CHU_GIAI_1 -> 2a_DINH_DANH_RIENG -> 2b_BO_PHAN_CHUYEN_DUNG -> 2c_BO_PHAN_CON_LAI`; `lib/gir.js` là nguồn duy nhất phát nhãn `GIR` (Quy tắc tổng quát giải thích việc phân loại hàng hoá) kèm `basis` (mức căn cứ pháp lý của trích dẫn) và `evidence` (bằng chứng đối chiếu nguyên văn).
   - Quy ước chữ viết: tuyệt đối không dùng ký tự phần trăm, không dùng `LLM` (mô hình ngôn ngữ lớn) trong 2 mô-đun cốt lõi, và không viện dẫn `GIR 3` khi `GIR 1` + Chú giải Phần/Chương đã giải quyết xong.
4. **ĐẦU NỐI RÚT-CẮM (`adapter`):**
   - Trong mũi viết 2 mô-đun thuần tất định này, **chưa nối** vào đường trả lời khách hàng; mọi lời gọi từ `lib/tri-thuc/goi-bac.js` (nếu mở ở mũi sau) phải đi qua 1 tệp `adapter` riêng sau công tắc mặc định TẮT `hs_goi_bac_hang_phuc_hop` (và giữ nguyên `HS_GOI_BAC_DU` theo bảng cờ hiện hành).
5. **HỢP ĐỒNG "XONG KHI NÀO":**
   - `node scripts/test-hop-dong-s2-hang-phuc-hop.mjs > /tmp/oz-s2-code.log 2>&1; echo "EXIT=$?" >> /tmp/oz-s2-code.log; node scripts/dem-ca-test.mjs /tmp/oz-s2-code.log` trả `EXIT=0` với Chặng 2 tự kích hoạt và toàn bộ 6 ca mẫu đều `PASS` (đạt).
   - Chạy thêm `node scripts/test-chu-giai-2-phan-xvi.mjs` và `node scripts/test-bang-co.mjs` đều xanh.
6. **TRẦN & BÀN GIAO:**
   - Tối đa 2 vòng sửa theo nhận xét của kiểm toán độc lập; trả tóm tắt không quá 10 dòng gồm đường dẫn tệp, mã `commit` (lần lưu mã), số ca `PASS` đếm từ `dem-ca-test.mjs`, và xác nhận `git status --short` sạch phạm vi.

---

## 3. Lệnh dựng thư mục tách nhánh cô lập (`worktree`)

Khi bắt đầu đợt viết mã cho Mũi `S2`, người điều phối chạy trên kho chính `/Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api` để dựng nhánh `agy/...` (nhánh mã nguồn tách sạch từ `origin/main`):

```bash
git fetch origin main
git worktree add -b agy/s2-thuc-thi-hang-phuc-hop /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/s2-thuc-thi-hang-phuc-hop origin/main
ln -s /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api/node_modules /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/s2-thuc-thi-hang-phuc-hop/node_modules
```

*(Ghi chú: `ln -s` tạo liên kết mềm `symlink` dùng chung `node_modules` mà không sửa kho chính; không chạy lệnh `npm test` toàn phần 26 phút trên máy Mac.)*

---

## 4. Bước cập nhật `scripts/danh-sach-test.txt` khi mở `PR` code

1. Chỉ khi tạo `PR` (đề xuất gộp mã) thực thi hai tệp `lib/tri-thuc/hang-phuc-hop.js` và `lib/tri-thuc/may-chu-bo-phan.js`, mới thêm đúng **1 dòng** sau vào `scripts/danh-sach-test.txt` (không sửa `package.json`):
   ```text
   scripts/test-hop-dong-s2-hang-phuc-hop.mjs
   ```
2. Trước khi đẩy nhánh lên kiểm thử tự động (`CI`), chạy đủ 3 lệnh kiểm tại thư mục tách nhánh (`worktree`):
   ```bash
   node scripts/test-hop-dong-s2-hang-phuc-hop.mjs > /tmp/oz-s2-code.log 2>&1
   echo "EXIT=$?" >> /tmp/oz-s2-code.log
   node scripts/dem-ca-test.mjs /tmp/oz-s2-code.log
   node scripts/test-bang-co.mjs
   node scripts/kiem-pham-vi-the.mjs
   ```
3. Nhờ kiểm toán độc lập đọc soát trước khi gửi `PR`, tuyệt đối không tự gộp mã.
