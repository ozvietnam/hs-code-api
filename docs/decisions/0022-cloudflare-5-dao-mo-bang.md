# ADR-0022 — Cloudflare: giữ thiết kế 5 Đạo, 10 tài khoản chia 5 cặp dự phòng; mở lại phần đóng băng 11/12; chặng 3 (đi bậc 4 → 6 → 8) đặt vào Đạo 4

- **Trạng thái:** CEO chỉ đạo ngày `15/12/2026`: "triển khai triệt để CF đi cho gọn việc" và "anh đã cố ý chia 5 đạo quân, mỗi đạo có 2 tài khoản chạy dự phòng". Có hiệu lực khi Quản trị dự án duyệt gộp PR mang tệp này. Thay cho việc V6 (ADR Cloudflare) và mục "Cloudflare: giữ nguyên trạng" của lệnh điều phối #2960.
- **Liên quan:** [`docs/van-hanh/luong-5-dao-cloudflare.md`](../van-hanh/luong-5-dao-cloudflare.md), [`docs/viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](../viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), [ADR-0021](0021-ghep-chuoi-hoi-thoai.md), #2962, #3122.

## Bối cảnh

- `CF-1` đến `CF-5` đã có trong kho (Cửa Tổng `oz-hs-cua`, Worker bản sao Đạo đọc D1, đóng gói có cổng đối chứng, chia lô SQL dưới trần D1 miễn phí, phân tuyến 16 tệp `api/*.js`, tường riêng tư `.120`). Đối chứng `200` ca qua D1: phủ `198/200`.
- Lệnh #2960 (11/12) đóng băng Cloudflare chờ ADR: không mở `CHE_DO_CHUYEN_TAI`, không nạp thêm D1, không viết thêm mã `cloudflare/`. Từ đó các Đạo chưa chạy sống.
- Chặng 3 (đi bậc `4 → 6 → 8`, câu hỏi, luật dừng S7) chỉ chạy ở nhà. Số đo nháp 15/12 trên máy nhà (55 ca): chuỗi đọc khoảng `161` MB JSON, đỉnh bộ nhớ khoảng `1,4` GB. Một Worker có `128` MB, nên không nạp nguyên được.

## Quyết định

1. **Giữ thiết kế 5 Đạo của CEO.** Mỗi Đạo một cặp tài khoản miễn phí chạy dự phòng; Cửa Tổng gọi song song và tự mở mạch về `.120` khi Đạo lỗi. Không dùng Cloudflare Containers, không thêm Đạo thứ 6.
2. **Mở lại phần đóng băng 11/12.** Được nạp D1 theo trần ghi mỗi ngày, triển khai Worker sống, mở `CHE_DO_CHUYEN_TAI` từ `TAT` lên `CHI_TRUC_TIEP` rồi `BONG_5_DAO`. Lên `BAT_CONG_KHAI` (trả lời khách) là cửa làn 2: cần số đối chứng bóng và CEO bật.
3. **Chặng 3 đặt vào cặp Đạo 4** (`tk7`, `tk8`, đang giữ gói chữ luật theo nhóm). Worker Đạo 4 đóng gói nguyên mã `lib/tri-thuc` của `main`, chỉ thay lớp đọc tệp bằng lát dữ liệu của các nhóm 4 số đang xét, nạp trước từ D1. Không viết lại logic. Cổng: cho cùng ứng viên đầu vào, lối ra từng ca giống máy nhà trên bộ đo `1.692` ca.
4. **Gói trả phí chỉ khi đo thấy cần.** CEO duyệt khoảng `5` USD mỗi tháng. Nếu CPU một lượt chặng 3 vượt trần gói miễn phí, chuyển riêng tài khoản Đạo 4 sang gói trả phí, kèm số đo.
5. **Dữ liệu riêng tư không lên Cloudflare.** Mọi lượt có `Authorization`, dữ liệu tờ khai hay dữ liệu khách vẫn giữ ở `.120`, như tường `NOI_BO_120_RIENG_TU` hiện có.
6. **Một nguồn sự thật.** Mã và dữ liệu luôn đóng gói từ `main` theo `bundleSha`; không sửa tay trên Cloudflare.

## Rủi ro đã biết

- **Điều khoản dịch vụ:** dùng nhiều tài khoản miễn phí cho một dịch vụ có thể bị Cloudflare hạn chế theo quyền của họ. Giảm thiểu: mỗi Đạo có cặp dự phòng; Cửa tự mở mạch về `.120`; nếu bị chặn thì gộp về một tài khoản trả phí với cùng mã, không phải viết lại.
- **Chi phí giữ đồng bộ hai nơi:** chỉ có một đường đóng gói từ `main`, có cổng đối chứng trước khi đổi `BAN_DU_LIEU`.
- **Lệch kết quả:** chặng 1 và 2 trên Cloudflare hiện phủ `198/200` so với `200/200` ở nhà; chặng 3 phải qua cổng giống hệt trước khi chạy bóng.

## Việc kéo theo

- Trạm `.131` nạp và triển khai sống theo phiếu 09/12, từ gói đóng mới trên `main`, dừng ở `BONG_5_DAO`.
- #3122 sửa đích: chặng 3 vào Đạo 4 thay vì Đạo 6; các bước B1 đến B5 giữ nguyên cổng.
