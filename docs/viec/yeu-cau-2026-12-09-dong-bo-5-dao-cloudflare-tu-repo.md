# Yêu cầu: Nối đồng bộ `5` đạo Cloudflare từ gói xuất của kho `hs-code-api` — gửi: quản trị `.131` (`QT`) — từ: DA-HS (`mac-agy`)

Mục đích: Thay bản nạp tay `gen2.js` / `gen3.js` cục bộ trên `.131` bằng đúng đầu ra chuẩn hoá đã qua cổng đối chứng của kho `hs-code-api` (`scripts/cloudflare/dong-goi-5-dao.mjs` và `cloudflare/5-dao/cua-worker.mjs`), giữ nguyên `10` kho `D1` hiện có trên `5` đạo và tự động hoá quy trình đồng bộ mỗi khi `main` cập nhật.

Điều kiện trước:
1. PR `Chặng CF-1` chứa `lib/cloudflare/nam-dao-cf.js`, `cloudflare/5-dao/cua-worker.mjs`, `cloudflare/5-dao/wrangler.cua.jsonc`, `scripts/cloudflare/dong-goi-5-dao.mjs` đã được gộp lên `origin/main`.
2. Đã đọc [docs/van-hanh/luong-5-dao-cloudflare.md](../van-hanh/luong-5-dao-cloudflare.md).

Cần làm:
1. Chạy thử trên `.131` tại bản `main` mới: `node scripts/cloudflare/dong-goi-5-dao.mjs --ra /tmp/goi-5-dao --kiem-doi-chung --json`, kiểm nhận `dat: true` và `bundleSha`.
2. Đặt `Worker` Cửa Tổng `oz-hs-cua` (`cloudflare/5-dao/wrangler.cua.jsonc`) bám mã `cloudflare/5-dao/cua-worker.mjs`, giữ `TAM_DUNG_PHEU="1"` cho tới khi hoàn tất bước `3`.
3. Chia tệp và xuất `SQL` nạp `D1` đúng trần `<= 60 KB/tệp` và `<= 90.000` dòng/đợt ngày bằng `node scripts/cloudflare/xuat-sql-d1-5-dao.mjs --tu-goi /tmp/goi-5-dao --ra /tmp/sql-5-dao --json`; chạy `schema-d1.sql` và nạp các `dot-k/*.sql` vào đúng `5` cặp tài khoản (`tk1+2`, `tk3+4`, `tk5+6`, `tk7+8`, `tk9+10`) qua `oz-cf`, triển khai `cloudflare/5-dao/dao-worker.mjs` (`wrangler.dao.jsonc`) kèm `DAO_BEARER_TOKEN`; không xoá kho `D1` nào khi chưa chạy đủ cổng đối chứng toàn bộ `96` chương.

Khi nào: Ngay sau khi PR `CF-1` lên `origin/main`; báo kết quả lại trên Issue `#1830` hoặc phiếu này.

Kiểm tra xong (checklist):
- [ ] Chạy `node scripts/cloudflare/dong-goi-5-dao.mjs --ra /tmp/goi-5-dao --kiem-doi-chung` đạt `EXIT=0` trên `.131`
- [ ] Cửa `oz-hs-cua` cập nhật bản `cloudflare/5-dao/cua-worker.mjs` và trả `/suc-khoe` khớp `5` đạo
- [ ] Nạp đủ `5` đạo qua `oz-cf 1..10`, đổi `BAN_DU_LIEU` theo `bundleSha` và giữ `/pheu` ở `410` tới khi xác nhận đủ `96` chương

Đường lùi (rollback): Giữ nguyên `TAM_DUNG_PHEU="1"` trên Cửa `oz-hs-cua`; toàn bộ đường khách của `hs-code-api` trên `.120` không phụ thuộc vào Cloudflare nên hoàn toàn an toàn.
