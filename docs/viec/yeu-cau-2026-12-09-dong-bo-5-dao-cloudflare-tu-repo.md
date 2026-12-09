# Yêu cầu: Nối đồng bộ `5` đạo Cloudflare từ gói xuất của kho `hs-code-api` — gửi: quản trị `.131` (`QT`) — từ: DA-HS (`mac-agy`)

Mục đích: Thay bản nạp tay `gen2.js` / `gen3.js` cục bộ trên `.131` bằng đúng đầu ra chuẩn hoá đã qua cổng đối chứng của kho `hs-code-api` (`scripts/cloudflare/dong-goi-5-dao.mjs` và `cloudflare/5-dao/cua-worker.mjs`), giữ nguyên `10` kho `D1` hiện có trên `5` đạo và tự động hoá quy trình đồng bộ mỗi khi `main` cập nhật.

Điều kiện trước:
1. PR `Chặng CF-1 -> CF-4` chứa `lib/cloudflare/nam-dao-cf.js`, `cloudflare/5-dao/cua-worker.mjs`, `cloudflare/5-dao/dao-worker.mjs`, `cloudflare/5-dao/wrangler.cua.jsonc`, `scripts/cloudflare/dong-goi-5-dao.mjs`, `scripts/cloudflare/xuat-sql-d1-5-dao.mjs`, `scripts/cloudflare/doi-chung-song-song-5-dao.mjs` và `scripts/cloudflare/kiem-van-hanh-5-dao.mjs` đã được gộp lên `origin/main` (`#2910`, `#2913`, `#2916`, `#2918` / `fdd49ad17`).
2. Đã đọc [docs/van-hanh/luong-5-dao-cloudflare.md](../van-hanh/luong-5-dao-cloudflare.md).

Cần làm (`4` lệnh chuẩn trên `.131`):
1. Đóng gói & đối chứng tại gốc: `node scripts/cloudflare/dong-goi-5-dao.mjs --ra /tmp/goi-5-dao --kiem-doi-chung --json`, kiểm nhận `dat: true` và `bundleSha`.
2. Đặt `Worker` Cửa Tổng `oz-hs-cua` (`cloudflare/5-dao/wrangler.cua.jsonc`) bám mã `cloudflare/5-dao/cua-worker.mjs`, giữ `TAM_DUNG_PHEU="1"` và `CHE_DO_CHUYEN_TAI="TAT"` cho tới khi hoàn tất bước `3` và `4`.
3. Chia tệp và xuất `SQL` nạp `D1` đúng trần `<= 60 KB/tệp` và `<= 90.000` dòng/đợt ngày bằng `node scripts/cloudflare/xuat-sql-d1-5-dao.mjs --tu-goi /tmp/goi-5-dao --ra /tmp/sql-5-dao --json`; chạy `schema-d1.sql` và nạp các `dot-k/*.sql` vào đúng `5` cặp tài khoản (`tk1+2`, `tk3+4`, `tk5+6`, `tk7+8`, `tk9+10`) qua `oz-cf`, triển khai `cloudflare/5-dao/dao-worker.mjs` (`wrangler.dao.jsonc`) kèm `DAO_BEARER_TOKEN`; không xoá kho `D1` nào khi chưa chạy đủ cổng đối chứng toàn bộ `96` chương.
4. Chạy `node scripts/cloudflare/doi-chung-song-song-5-dao.mjs --qua-d1-sqlite --nguong 195 --json` (`198/200`) và `node scripts/cloudflare/kiem-van-hanh-5-dao.mjs --url-cua https://<cua-tong> --json` (kèm `CUA_BEARER_TOKEN` để kiểm `GET /suc-khoe-5-dao`); đặt `ORIGIN_120_URL` và mở dần `CHE_DO_CHUYEN_TAI`: `CHI_TRUC_TIEP` -> `BONG_5_DAO` -> `BAT_CONG_KHAI`.

Khi nào: Ngay sau khi PR `Chặng CF-4` lên `origin/main`; báo kết quả lại trên Issue `#1830` hoặc phiếu này.

Kiểm tra xong (checklist):
- [x] Chạy `dong-goi-5-dao.mjs --kiem-doi-chung`, `xuat-sql-d1-5-dao.mjs`, `doi-chung-song-song-5-dao.mjs --qua-d1-sqlite` đạt `EXIT=0`
- [ ] Cửa `oz-hs-cua` cập nhật bản `cloudflare/5-dao/cua-worker.mjs`, trả `/suc-khoe` và `/suc-khoe-5-dao` xanh đủ `5` đạo
- [ ] Nạp đủ `5` đạo qua `oz-cf 1..10`, đổi `BAN_DU_LIEU` theo `bundleSha`, mở `CHE_DO_CHUYEN_TAI="BONG_5_DAO"` theo dõi ổn định trước khi chuyển `BAT_CONG_KHAI`

Kết quả đóng gói & đối chứng trên `.131` (`09/12/2026`, `mac-agy` báo cáo trên `ai-memory` tại mốc `6dc12423b`):
- `dong-goi-5-dao.mjs --kiem-doi-chung`: `ok: true`, `bundleSha: 43f811d76c236611973762791e11d0396aec6b53a56910c9bb8c4c7597770a55`, `0` lệch chữ luật.
- `xuat-sql-d1-5-dao.mjs`: đã lưu bền tại `~/cf-workers/{goi,sql}-5-dao-latest` (`dao_1_buoc0`: `1` đợt / `3.493` dòng; `dao_2_chi_muc`: `4` đợt / `275.270` dòng; `dao_3_do_thi`: `3` đợt / `207.252` dòng; `dao_4_goi_bac`: `1` đợt / `49.975` dòng; `dao_5_thue_chinh_sach`: `1` đợt / `11.875` dòng; max `59.997` B).
- `doi-chung-song-song-5-dao.mjs --qua-d1-sqlite --nguong 195`: `198/200` (`Top-5: 180`, `Top-1: 107`); `kiem-van-hanh-5-dao.mjs`: `32/32` (`16/16` tệp `api/*.js`, `0` lỗi).
- **2 lưu ý triển khai sống trên `.131` (chưa ghi đè Worker sống):**
  1. `tk2` (`wrangler.tk2.toml`) đang trỏ Worker `oz-hs-pheu-thu` và `D1` `oz-hs-luat-thu` (khác `oz-hs-luat` ở `tk1, tk3..tk10`).
  2. Cần nạp rải `4` ngày (`dot-1..dot-4`) cho `dao_2_chi_muc` và `3` ngày (`dot-1..dot-3`) cho `dao_3_do_thi` dưới trần `100.000` lượt ghi/ngày của `D1` miễn phí rồi mới deploy Worker sống.

Đường lùi (rollback): Đặt `CHE_DO_CHUYEN_TAI="TAT"` và `TAM_DUNG_PHEU="1"` trên Cửa `oz-hs-cua`; toàn bộ đường khách của `hs-code-api` trên `.120` chạy độc lập hoàn toàn nên an toàn tức thì.
