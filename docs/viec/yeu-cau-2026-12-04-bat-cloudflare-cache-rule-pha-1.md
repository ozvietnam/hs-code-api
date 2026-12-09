# Yêu cầu: Bật Cloudflare Cache Rule Pha 1 và nối xóa đệm Cache-Tag cho hs-kb.uythacnhapkhau.com — gửi: quản trị server — từ: DA-HS (hs-code-api)

- **Mục đích:** Bật khiên đệm biên Cloudflare (`Edge Cache` Pha 1, chi phí 0 đồng) cho các đầu nối đọc dữ liệu công khai khuyết danh trên `hs-kb.uythacnhapkhau.com` để giảm tải lặp lại cho máy chủ gốc và hạ độ trễ tra cứu ngoài Internet xuống mức vài chục mili-giây, đồng thời giữ nguyên đường nội bộ (`erp-xnk`, Cổng `ozplugin`) gọi thẳng máy chủ gốc và bảo vệ tuyệt đối ranh giới múi giờ `31/12/2026` cùng tín hiệu xác thực `Authorization`.
- **Điều kiện trước:**
  - PR `#2674` (commit `d39040ffd`, ngày `04/12/2026` — Pha 0) **đã gộp lên `main`**: khóa mốc hết hạn theo giờ Việt Nam `23:59:59.999+07:00`, kẹp trần `Cache-Control` không vượt quá `00:00:00+07:00` (`lib/cache-ttl-vn.js`), ép cứng `Cache-Control: private, no-store` + gỡ `Cache-Tag` + kiểm `CORS` theo danh sách nguồn cho mọi lượt có tiêu đề `Authorization`, và gắn `Access-Control-Allow-Origin: *` + `Cache-Tag` (`hs-public-data`, `hs-tax`, `hs-tax-<ma4>`) cho lượt đọc công khai khuyết danh (cổng kiểm `scripts/test-pha0-mui-gio-cache.mjs` đạt `39/39`).
  - Nhánh chứa công cụ `scripts/cloudflare-purge-tag.mjs` và sổ tay [`docs/van-hanh/pha-1-cloudflare-cache-rule.md`](../van-hanh/pha-1-cloudflare-cache-rule.md) đã gộp vào `main` và máy chủ gốc đã kéo bản mới nhất.
- **Cần làm:**
  1. **Xác nhận máy chủ gốc đang chạy mã từ `d39040ffd` trở đi:** Kiểm tra nhanh phản hồi từ máy chủ gốc với `GET /api/tax?hs=39261000` (không gửi `Authorization`) đã có đủ `Cache-Tag: hs-public-data, hs-tax, hs-tax-3926`, `Access-Control-Allow-Origin: *` và `Cache-Control: public, max-age=...`.
  2. **Tạo khoá xóa đệm phạm vi hẹp và nối `scripts/cloudflare-purge-tag.mjs` vào `deploy-safe.sh`:**
     - Trên Cloudflare tạo API Token chỉ có duy nhất quyền `Zone -> Cache Purge -> Purge` cho đúng vùng tên miền `uythacnhapkhau.com`.
     - Khai báo `CF_ZONE_ID` và `CF_CACHE_PURGE_TOKEN` vào tệp môi trường trên máy chủ triển khai (**tuyệt đối không ghi khoá vào Git, issue hay tài liệu**).
     - Cuối `deploy-safe.sh` (ngay sau khi container mới đã trả `HTTP 200` tại `/api/health` và chuyển lưu lượng xong), gọi xóa đệm tự động không chặn tiến trình triển khai:

   ```bash
   if [ -n "${CF_ZONE_ID:-}" ] && [ -n "${CF_CACHE_PURGE_TOKEN:-}" ]; then
     node scripts/cloudflare-purge-tag.mjs --tags hs-public-data || echo "[WARN] Purge Cache-Tag that bai"
   fi
   ```
  3. **Tạo và bật `Cloudflare Cache Rule` Pha 1 (`Caching -> Cache Rules -> Create rule`):**
     - **Rule name:** `hs-kb-pha-1-public-read`
     - **Lưu ý bắt buộc từ QT trên PR `#2674`:** Cloudflare không tách khoá bộ đệm theo `Vary: Origin` -> `Cache Rule` chỉ được đệm lượt **không có `Authorization`** của các đầu nối đọc công khai đã trả cố định `*`, và bắt buộc bỏ qua bộ đệm ngay khi có `Authorization`.
     - **Biểu thức (`Expression`) chính xác:**

   ```text
   (http.host eq "hs-kb.uythacnhapkhau.com")
   and (http.request.method in {"GET" "HEAD"})
   and (not any(http.request.headers["authorization"][*] ne ""))
   and (
     http.request.uri.path in {"/api/tax" "/api/notes" "/api/kg_chapter" "/api/customs-types" "/api/destination-facts" "/api/gir" "/community-data.json" "/openapi.json"}
     or (
       http.request.uri.path eq "/api/dataset"
       and not (http.request.uri.query contains "resource=demand")
       and not (http.request.uri.query contains "resource=oz_")
       and not (http.request.uri.query contains "resource=admin_")
     )
   )
   ```
     - **Cache eligibility:** `Eligible for cache` → Edge TTL chọn đúng **`Use cache-control header if present, bypass cache if not`** (tuyệt đối không bật ghi đè TTL của máy chủ gốc); Browser TTL chọn **`Respect origin TTL`**.
  4. **Rà đường gọi nội bộ:** Xác nhận cấu hình `erp-xnk` và Cổng `ozplugin` đang gọi thẳng địa chỉ nội bộ của `hs-code-api`, không đi vòng qua tên miền công khai trên Cloudflare.
- **Khi nào:** Ngay trong ca vận hành kế tiếp sau khi PR đóng gói Pha 1 gộp vào `main` (hoàn tất trước mốc `31/12/2026`).
- **Kiểm tra xong (checklist):**
  - [ ] Gọi 2 lần liên tiếp khuyết danh `curl -sSI "https://hs-kb.uythacnhapkhau.com/api/tax?hs=39261000"`: lần 2 trả `cf-cache-status: HIT`, `Access-Control-Allow-Origin: *`, có `Cache-Tag: hs-public-data, hs-tax, hs-tax-3926`, và giá trị `max-age` nhỏ hơn hoặc bằng số giây còn lại tới `00:00:00+07:00`.
  - [ ] Gọi kèm `Authorization` (`curl -sSI -H "Authorization: Bearer test-bypass" -H "Origin: https://untrusted.example" "https://hs-kb.uythacnhapkhau.com/api/tax?hs=39261000"`): trả `cf-cache-status: DYNAMIC` (hoặc `BYPASS`), `Cache-Control: private, no-store`, không trả bản `HIT` công khai và không trả `Access-Control-Allow-Origin: *`.
  - [ ] Gọi `curl -sSI "https://hs-kb.uythacnhapkhau.com/api/search?q=may+bom&limit=2"` và `curl -sSI "https://hs-kb.uythacnhapkhau.com/api/dataset?resource=demand"`: cả hai đều không bị lưu đệm biên (`DYNAMIC` / `BYPASS`, `Cache-Control: no-store`).
  - [ ] Chạy thật `node scripts/cloudflare-purge-tag.mjs --tags hs-tax-3926` trên máy chủ triển khai trả `{"mode":"live","ok":true,"status":200,...}`, và lượt `GET /api/tax?hs=39261000` kế tiếp quay về `cf-cache-status: MISS` (hoặc `EXPIRED`) trước khi lên lại `HIT`.
  - [ ] Gọi 2 lần liên tiếp khuyết danh `curl -sSI "https://hs-kb.uythacnhapkhau.com/api/gir"`: lần 2 lên `cf-cache-status: HIT`, có `ETag` mạnh và `Cache-Tag: hs-public-data`; gửi lại kèm `If-None-Match: <etag>` nhận `304 Not Modified` (0 byte thân).
  - [ ] Gọi `curl -sS -D - -o /dev/null "https://hs-kb.uythacnhapkhau.com/api/dataset?resource=precedents"` (lỗi `400` thiếu tham số): `Cache-Control: no-store`, không có `public`, không có `Cache-Tag`, không có `ETag`.
- **Đường lùi (rollback):** Vào Cloudflare Dashboard → `Caching -> Cache Rules -> hs-kb-pha-1-public-read` → gạt công tắc sang **Off (Disabled)** (có hiệu lực toàn cầu trong khoảng **3 giây**, toàn bộ lưu lượng trở lại `cf-cache-status: DYNAMIC` đi thẳng máy chủ gốc như trước Pha 1, không cần khởi động lại container `hs-code-api`); nếu cần dọn ngay bản đệm còn lưu thì chạy thêm `node scripts/cloudflare-purge-tag.mjs --tags hs-public-data`.
