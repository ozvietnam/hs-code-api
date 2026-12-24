# Yêu cầu: tắt chạy bóng tra web Bước 0, rồi đo 12 tên khó trên `.120` — gửi: quản trị server — từ: DA-HS (hs-code-api)

**Mục đích:** biết Bước 0 mới (`HS_BUOC_0_TRA_WEB=on`, #3228) có làm máy phân loại đúng hơn không, bằng đúng chuỗi mô hình và web của máy thật (Luật L1).

## Việc 1: trước khi triển khai bản có PR này

Máy thật đang đặt `HS_BUOC_0_TRA_WEB=shadow`. Ở bản cũ, `shadow` không gọi AI. Ở bản mới, `shadow` gọi AI 2 tới 6 lần cho mỗi câu hỏi phân loại của khách.

- Đổi `HS_BUOC_0_TRA_WEB=off` trong biến môi trường **trước** khi triển khai.
- Gỡ các biến không còn ai đọc, nếu có: `HS_BUOC_0_TRA_WEB_MS`, `OZ_B0_TRA_URL`, `OZ_B0_TRA_KEY`, `OZ_B0_TRA_OFF`.
- Bật lại `shadow` là tăng chi phí AI, cần người duyệt chi phí đồng ý trước; và chỉ sau khi đo 300 lời khách có tên giả bằng mô hình máy thật mà 0 lời lọt ra máy tìm.

## Việc 2: đo 12 tên khó

Công cụ gửi yêu cầu y như khách gõ tên hàng qua Cổng OZ. Bộ nhớ đệm, kho đáp án, hồ sơ và các luồng chạy bóng khác bị tắt trong riêng tiến trình đo. Tệp nhận tới 14 tên.

**Điều kiện trước:** bản đang chạy có `scripts/do-dieu-tra-buoc-0.mjs`; `/api/health` tốt; giờ ít khách; có tệp 12 tên do người giao phiếu gửi, mỗi dòng `{"maCa":"K1","tenHang":"…","nhomDung":"8421"}`.

1. Chạy một container **riêng**, dùng một lần: cùng image, cùng biến môi trường, cùng mạng với `hs-code-api`; không mở cổng, không gắn route, ổ dữ liệu chỉ đọc, trần bộ nhớ 3 GB. Không dùng `docker exec` trong container của khách.
2. Thử một tên trước (tệp chỉ có một dòng):

   ```
   node scripts/do-dieu-tra-buoc-0.mjs --ca=/tmp/mot-ten.jsonl --ra=/tmp/thu.jsonl
   ```

3. Thử ổn thì chạy đủ, tệp kết quả đặt ở thư mục còn lại sau khi container thoát:

   ```
   node scripts/do-dieu-tra-buoc-0.mjs --ca=<12-ten-kho.jsonl> --ra=<thư mục giữ lại>/dieu-tra-buoc-0.jsonl
   ```

4. Gửi lại tệp `.jsonl` và mấy dòng tổng kết cuối. Tệp có mã, lý do, câu hỏi lại, địa chỉ trang web và nguyên văn câu đã gửi ra máy tìm; không có khoá.

**Tốn nhiều nhất bao nhiêu:** 24 lượt phân loại (12 tắt, 12 bật), chạy lần lượt, mỗi lượt không quá 85 giây, tổng không quá 40 phút. So với phân loại thường, 12 lượt bật tốn thêm:

| Việc | Một tên | Cả 12 tên |
|---|---|---|
| Lượt AI của Bước 0 (1 lượt tách chữ, tối đa 5 lượt điều tra) | 6, hoặc 12 nếu lượt nào cũng phải gọi lại | 72, hoặc 144 |
| Vòng 1 hỏi thêm một lượt kèm chữ web | 1, hoặc 2 | 12, hoặc 24 |
| Câu tìm, mỗi máy tìm | 8 | 96 |
| Lần mở trang web, kể cả trang hỏng | 9 | 108 |

**Kiểm tra xong:**

- [ ] Trong container đo, `pdftotext -v` in ra phiên bản. Không có thì ảnh dựng thiếu gói, tờ an toàn hoá chất dạng PDF sẽ không đọc được.
- [ ] Đủ 24 dòng, không dòng nào có `loi`. Công cụ tự dừng với mã thoát 3 khi AI hay máy tìm chết: khi đó số đo bỏ đi, chạy lại sau.
- [ ] Dòng ghi `KHONG_CHAY` là tên mà ghép chuỗi hỏi khách ngay, hoặc từ điển trả lời luôn: Bước 0 không chạy, không dùng để so.
- [ ] Lượt bật có `traWeb.trangThai` khác `BO_QUA_RIENG_TU`. Công cụ tự dừng nếu gặp: khi đó máy chưa mở `HS_KHACH_MO_CHUOI_AI`, báo lại, không tự mở.
- [ ] `traWeb.trangThai` của lượt bật: `DUNG_MON` (có trang đúng món), `CHI_CUNG_LOAI`, `KHONG_RA` (đã tra mà không thấy), `TEN_QUA_CHUNG` (tên khách ghi chưa đủ để biết là món nào) đều là kết quả, không phải lỗi. `HET_HAN` nhiều nghĩa là AI chậm so với 25 giây của Bước 0: báo lại kèm `msKhau`.
- [ ] Không câu nào trong `cauTim` có tên người, số điện thoại, số đơn.
- [ ] Trong lúc đo, dịch vụ của khách không tăng lượt lỗi hay quá giờ. Có thì dừng container đo.
- [ ] Công tắc trên dịch vụ của khách vẫn là `off`. Đã xoá container đo.

**Đường lùi:** dừng và xoá container đo. Dịch vụ của khách không bị đụng tới. Nếu sau này đã bật mà phải lùi: đặt `HS_BUOC_0_TRA_WEB=off` rồi khởi động lại, không cần đổi mã.
