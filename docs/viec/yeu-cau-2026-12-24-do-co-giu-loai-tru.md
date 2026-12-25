# Yêu cầu: chạy 78 lượt đo cờ `HS_SO_TAY_GIU_LOAI_TRU` trong container riêng trên `.120` — gửi: quản trị server — từ: DA-HS (hs-code-api)

> **Cập nhật 25/12/2026 (#3330): phiếu đã xong, đừng chạy lại.** Quản trị server đo đủ 78 lượt, 0 lỗi: tắt đúng nhóm 35 trên 39, bật 34 trên 39, không ca nào tốt lên theo đa số. Công tắc và công cụ đo đã gỡ khỏi mã; cần xem lại thì lấy từ lịch sử git (`9502c9ff4`). Phần dưới là ghi chép, không làm theo.

**Mục đích:** có số đo bằng đúng chuỗi mô hình máy thật (Luật L1) trước khi xét bật cờ. Cờ giữ dòng bộ phận và lời loại trừ trong sổ tay gửi mô hình; hiện dòng bộ phận bị rơi ở 38 sổ tay. Bộ ca, cách đọc kết quả: [`docs/van-hanh/bo-ca-do-co-giu-loai-tru.md`](../van-hanh/bo-ca-do-co-giu-loai-tru.md).

**CEO đã đồng ý ngày 24/12/2026:** chạy 78 lượt trên máy thật, dùng chung hạn mức mô hình với khách. Lời đồng ý này chỉ cho lượt đo. **Không** bao gồm bật cờ cho dịch vụ đang phục vụ khách, sửa `hs.env`, hay deploy lại dịch vụ.

**Điều kiện trước:**

- PR chứa phiếu này đã gộp và có trong image đang chạy (`scripts/do-co-giu-loai-tru.mjs` tồn tại trong image).
- `/api/health` tốt, mô hình chính đang trả lời.
- Chọn giờ ít khách. Không deploy trong lúc đo.

**Cần làm:**

1. Chạy một container **riêng**, dùng một lần: cùng image, cùng tệp biến môi trường và cùng mạng với `hs-code-api`, **không mở cổng, không gắn route**, ổ dữ liệu (nếu dịch vụ có gắn) để chế độ chỉ đọc, có trần bộ nhớ riêng. Tiến trình dịch vụ đang dùng khoảng 0,85 GB, đề nghị trần 3 GB. Không chạy bằng `docker exec` trong container của khách: hết bộ nhớ ở đó có thể kéo sập dịch vụ.
2. Chạy thử một ca trước (2 lượt):

   ```
   node scripts/do-co-giu-loai-tru.mjs --ra=/tmp/thu.jsonl --lap=1 --chi-ca=BP-04
   ```

3. Thử ổn thì chạy đủ 78 lượt, tệp kết quả đặt ở chỗ còn lại sau khi container thoát:

   ```
   node scripts/do-co-giu-loai-tru.mjs --ra=<thư mục giữ lại>/co-giu-loai-tru.jsonl
   ```

   Đứt giữa chừng thì chạy lại đúng lệnh đó, thêm `--tiep`: chỉ chạy lượt còn thiếu hoặc lỗi.
4. Gửi lại tệp `.jsonl` và bảng in cuối cùng vào PR chứa phiếu này. Tệp chỉ có mã, số đo và câu máy hỏi về 13 ca công khai; không có khoá, không có dữ liệu khách.

**Khi nào:** sau khi PR gộp, giờ ít khách gần nhất. Các lượt chạy lần lượt, mỗi lượt động cơ có trần 85 giây, cách nhau 3 giây, nên lâu nhất khoảng 2 giờ.

**Kiểm tra xong (checklist):**

- [ ] Đủ 78 lượt, bảng cuối không còn ca `CHUA_DU`.
- [ ] Trong lúc đo, dịch vụ của khách vẫn khoẻ; không tăng lượt lỗi hay quá giờ. Có thì dừng ngay container đo.
- [ ] Cờ trên dịch vụ của khách vẫn tắt như trước.
- [ ] Đã xoá container đo.

**Đường lùi (rollback):** dừng và xoá container đo. Không có gì phải hoàn lại ở dịch vụ của khách. Công cụ cũng tự dừng khi 5 lượt lỗi liên tiếp.
