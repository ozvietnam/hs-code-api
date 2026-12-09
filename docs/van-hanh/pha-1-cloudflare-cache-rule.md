# Sổ tay vận hành Pha 1: Bật Cloudflare Cache Rule & Xóa đệm `Cache-Tag` an toàn

Tài liệu này quy định quy trình kích hoạt, kiểm chứng và gỡ sự cố cho **Pha 1 — Khiên đệm biên Cloudflare (`Edge Cache`)** trên tên miền `hs-kb.uythacnhapkhau.com`, phối hợp với phiếu yêu cầu [`docs/viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md`](../viec/yeu-cau-2026-12-04-bat-cloudflare-cache-rule-pha-1.md).

---

## 1. Bối cảnh & Nguyên tắc bất biến bảo mật biên

Mặc định, Cloudflare không lưu bộ nhớ đệm cho các đường dẫn `/api/*` không có đuôi tệp tĩnh (`cf-cache-status: DYNAMIC`), khiến máy chủ gốc phải xử lý lại mọi lượt tra thuế, chú giải chương và tập dữ liệu công khai từ bên ngoài Internet.

Để bật bộ nhớ đệm biên an toàn trước mốc chuyển giao năm lịch `31/12/2026` sang `01/01/2027` mà không rò rỉ tín hiệu nội bộ hay làm gãy trình duyệt, **Pha 0 (PR `#2674`, commit `d39040ffd` ngày `04/12/2026`)** đã khóa cứng 4 hàng rào tại máy chủ gốc:

1. **Khóa múi giờ Việt Nam (`UTC+7`) & kẹp trần nửa đêm (`lib/cache-ttl-vn.js`):**
   - Mốc hết hạn giảm thuế GTGT (`NĐ 174/2025/NĐ-CP`) và thuế nhập khẩu ưu đãi tạm thời xăng dầu (`NQ 43/2026/NQ-CP`) đồng loạt lật trạng thái đúng `23:59:59.999+07:00` ngày `31/12/2026` (tức `2026-12-31T17:00:00.000Z`).
   - Hàm `publicCacheHeaderDenNuaDemVN(baseSeconds, swrSeconds)` tự động cắt cả `max-age` lẫn `stale-while-revalidate` sao cho tổng thời gian sống của bản đệm không bao giờ tràn qua `00:00:00+07:00` kế tiếp (dưới 1 giây cuối trước nửa đêm trả `no-store`).
2. **Cách ly tuyệt đối lượt gọi có `Authorization` & quy ước `CORS` (lưu ý của QT trên PR `#2674`):**
   - **Cloudflare không tách khoá bộ đệm theo `Vary: Origin` theo mặc định.** Nếu đệm lẫn phản hồi phụ thuộc `Origin` hoặc có xác thực, người gọi sau sẽ nhận nhầm tiêu đề `Access-Control-Allow-Origin` hoặc lộ tín hiệu nội bộ (`laNoiBoOz`).
   - Do đó: trên máy chủ gốc, chỉ lượt đọc công khai **không mang tiêu đề `Authorization`** mới phát cố định `Access-Control-Allow-Origin: *` (gỡ `Vary`) và gắn nhãn `Cache-Tag` (`hs-public-data`, `hs-tax`, `hs-tax-<ma4>`); mọi lượt có `Authorization` hoặc qua `requireAuth` / `requireAdmin` đều ép cứng `Cache-Control: private, no-store`, gỡ `Cache-Tag` và giữ `Vary: Authorization, Origin`.
   - Trên biên Cloudflare, biểu thức `Cache Rule` **bắt buộc loại trừ ngay từ đầu mọi lượt có mặt tiêu đề `Authorization`** và chỉ xét danh sách trắng các đường đọc công khai đã trả `*`.
3. **Loại trừ các đường động, phản hồi lỗi `4xx`/`5xx` và nhánh có ghi nhật ký:**
   - `/api/search` (chứa câu truy vấn tự do `q` của khách và ghi nhật ký truy cập), `/api/dataset?resource=demand` (tín hiệu tổng hợp động), tham số `name`/`purpose` trên `/api/tax`, `dataset?resource=kg_stats`, và `/api/dataset?resource=legal_status` khi có số hiệu `found: false` (bảo toàn `ghiMissSoHieu` cho tiến trình quét đêm) đều không gắn `Cache-Tag` và trả `no-store` hoặc `private`.
   - Mọi phản hồi lỗi từ `400` trở lên (`4xx`/`5xx`) đều bị khóa cứng ở cả `lib/public-access.js` lẫn `server.js`: tự động gỡ `Cache-Tag`, gỡ `ETag` và ép `Cache-Control` về `no-store` (hoặc `private, no-store` khi có `Authorization`), không bao giờ để lọt `Cache-Control: public` lên biên Cloudflare.
4. **Hỗ trợ `ETag` mạnh và tái kiểm chứng `304 Not Modified` cho đường công khai có đệm:**
   - `server.js` gắn `ETag` mạnh (SHA-256 rút gọn 32 ký tự thập lục phân) và trả `304 Not Modified` (0 byte thân) khi khớp `If-None-Match` (hỗ trợ cả `W/` và danh sách nhiều thẻ) cho phản hồi `200` của `GET`/`HEAD` khuyết danh có `Cache-Control: public` (gồm `/api/tax`, `/api/gir`, `/api/dataset`, `/openapi.json`, `/community-data.json`, `/llms.txt`...).
   - Tuyệt đối không gắn `ETag` và không trả `304` cho lượt có `Authorization`, phản hồi `no-store`/`private`, đường `POST`, hay phản hồi lỗi.
5. **Đường nội bộ đi thẳng máy chủ gốc, không vòng qua Cloudflare:**
   - `erp-xnk` và Cổng `ozplugin` gọi trực tiếp địa chỉ nội bộ của `hs-code-api` (độ trễ dưới `1 ms`, miễn nhiễm hoàn toàn khi đứt cáp quang biển hoặc sự cố mạng ngoài).

---

## 2. Cấu hình `Cloudflare Cache Rule` chuẩn xác (Pha 1)

Trên bảng điều khiển Cloudflare của vùng tên miền `uythacnhapkhau.com` → **Caching** → **Cache Rules** → **Create rule**:

- **Rule name:** `hs-kb-pha-1-public-read`
- **When incoming requests match (`Edit expression`):**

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

- **Then — Cache eligibility:** Chọn **`Eligible for cache`**.
- **Edge TTL:** Chọn **`Use cache-control header if present, bypass cache if not`**.
  - **CẤM TUYỆT ĐỐI** chọn `Ignore cache-control header and use this TTL` (vì sẽ ghi đè `no-store` / `private` của các nhánh mật, lỗi `404`, `legal_status` miss và làm thủng trần nửa đêm giờ Việt Nam!).
- **Browser TTL:** Chọn **`Respect origin TTL`**.

> **Ghi chú về đường dẫn viết lại (`routes.json`):** Ở Pha 1, danh sách trắng giữ hẹp đúng các đường dẫn gốc ở biểu thức trên, bao gồm `"/api/gir"` (dữ liệu luật gốc tĩnh nguyên văn 6 Quy tắc tổng quát GIR, khoảng 99 KB, được bổ sung vào danh sách trắng Pha 1 theo yêu cầu QT trên `#1830`). Các bí danh khác như `/api/precedents`, `/api/conflicts`, `/api/legal-docs` được `server.js` viết lại về `/api/dataset?resource=...` tại máy chủ gốc (sau tầng biên Cloudflare), nên khi khách gọi trực tiếp bí danh sẽ giữ `DYNAMIC` an toàn, còn gọi qua `/api/dataset?resource=...` sẽ được đệm biên. Có thể bổ sung thêm bí danh vào tập đường dẫn sau khi Pha 1 vận hành ổn định.

---

## 3. Đầu nối xóa đệm `scripts/cloudflare-purge-tag.mjs`

Mỗi phản hồi công khai được đệm đều mang nhãn `Cache-Tag`:
- Toàn bộ đường đọc công khai: `hs-public-data`
- Riêng `/api/tax`: thêm `hs-tax` và `hs-tax-<ma4>` (ví dụ `hs-tax-3926`)

### 3.1. Biến môi trường trên máy chủ triển khai

Tạo một API Token phạm vi tối thiểu trên Cloudflare (**My Profile → API Tokens → Create Custom Token**):
- **Permissions:** `Zone` → `Cache Purge` → `Purge`
- **Zone Resources:** `Include` → `Specific zone` → `uythacnhapkhau.com`

Thêm 2 biến vào tệp môi trường trên máy chủ triển khai (tuyệt đối không đưa khoá thật vào Git, PR hay tài liệu):

```bash
CF_ZONE_ID=<ma_zone_cloudflare_32_ky_tu>
CF_CACHE_PURGE_TOKEN=<khoa_api_chi_co_quyen_cache_purge>
```

### 3.2. Cách chạy kiểm tra và tích hợp vào `deploy-safe.sh`

1. **Tự kiểm cú pháp offline (không cần khoá, không gọi mạng):**

```bash
node scripts/cloudflare-purge-tag.mjs --dry-run
node scripts/cloudflare-purge-tag.mjs --dry-run --tags hs-public-data,hs-tax,hs-tax-3926
```

2. **Xóa đệm toàn bộ dữ liệu công khai sau khi container mới đã sẵn sàng (`200 OK` tại `/api/health`):**

```bash
node scripts/cloudflare-purge-tag.mjs --tags hs-public-data
```

3. **Xóa đệm hẹp riêng biểu thuế hoặc một nhóm 4 số cụ thể:**

```bash
node scripts/cloudflare-purge-tag.mjs --tags hs-tax
node scripts/cloudflare-purge-tag.mjs --tags hs-tax-3926
```

Khi gắn vào cuối kịch bản triển khai `deploy-safe.sh` (ngay sau bước chuyển lưu lượng sang container mới đã qua kiểm tra `/api/health`), nên ghi nhật ký cảnh báo nếu mạng ngoài chập chờn thay vì làm gãy tiến trình triển khai container:

```bash
if [ -n "${CF_ZONE_ID:-}" ] && [ -n "${CF_CACHE_PURGE_TOKEN:-}" ]; then
  node scripts/cloudflare-purge-tag.mjs --tags hs-public-data || echo "[WARN] Xoa dem Cloudflare that bai, se tu het han theo Cache-Control"
fi
```

---

## 4. Quy trình kiểm chứng thực tế & Đường lùi 3 giây

### 4.1. Sáu phép thử bắt buộc ngay sau khi bật rule

```bash
# 1) Lượt khuyết danh lần 1 (MISS/EXPIRED) và lần 2 (phải lên HIT, CORS = *, có Cache-Tag và ETag)
curl -sSI "https://hs-kb.uythacnhapkhau.com/api/tax?hs=39261000" | grep -iE "http/|cf-cache-status|cache-control|cache-tag|etag|access-control-allow-origin|vary"
curl -sSI "https://hs-kb.uythacnhapkhau.com/api/tax?hs=39261000" | grep -iE "http/|cf-cache-status|cache-control|cache-tag|etag|access-control-allow-origin|vary"

# 2) Lượt CÓ tiêu đề Authorization trên cùng URL (BẮT BUỘC: cf-cache-status là DYNAMIC hoặc BYPASS, Cache-Control: private, no-store, KHÔNG có ETag, KHÔNG trả HIT/304 từ bản công khai!)
curl -sSI -H "Authorization: Bearer kiem-thu-khong-dem" -H "Origin: https://untrusted.example" -H "If-None-Match: *" \
  "https://hs-kb.uythacnhapkhau.com/api/tax?hs=39261000" | grep -iE "http/|cf-cache-status|cache-control|cache-tag|etag|access-control-allow-origin|vary"

# 3) Đường tìm kiếm động /api/search (BẮT BUỘC: DYNAMIC/BYPASS + Cache-Control: no-store + không ETag)
curl -sSI "https://hs-kb.uythacnhapkhau.com/api/search?q=ong+nhua&limit=2" | grep -iE "http/|cf-cache-status|cache-control|cache-tag|etag"

# 4) Thử xóa đệm theo nhãn nhóm 3926 rồi gọi lại (lượt đầu sau xóa phải về MISS/EXPIRED, lượt thứ hai lên HIT)
node scripts/cloudflare-purge-tag.mjs --tags hs-tax-3926
curl -sSI "https://hs-kb.uythacnhapkhau.com/api/tax?hs=39261000" | grep -iE "cf-cache-status"

# 5) Đường /api/gir và tái kiểm chứng 304 Not Modified bằng ETag (0 byte thân khi khớp If-None-Match)
ETAG_GIR=$(curl -sSI "https://hs-kb.uythacnhapkhau.com/api/gir" | awk -F': ' 'tolower($1)=="etag"{gsub("\r","",$2); print $2}')
curl -sSI -H "If-None-Match: ${ETAG_GIR}" "https://hs-kb.uythacnhapkhau.com/api/gir" | grep -iE "http/|cf-cache-status|cache-control|cache-tag|etag"

# 6) Phản hồi lỗi 400 (BẮT BUỘC: Cache-Control: no-store, không public, không Cache-Tag, không ETag)
curl -sS -D - -o /dev/null "https://hs-kb.uythacnhapkhau.com/api/dataset?resource=precedents" | grep -iE "http/|cf-cache-status|cache-control|cache-tag|etag"
```

### 4.2. Đường lùi tức thì (`Rollback` dưới 3 giây)

Nếu phát hiện bất kỳ hiện tượng đệm sai tiêu đề nào:
1. Vào **Cloudflare Dashboard → Caching → Cache Rules → `hs-kb-pha-1-public-read`** → gạt công tắc sang **Off (Disabled)**. Toàn bộ lưu lượng lập tức quay về `cf-cache-status: DYNAMIC` đi thẳng máy chủ gốc trong khoảng **3 giây**, không cần khởi động lại container `hs-code-api`.
2. Nếu cần xóa sạch các bản đã lưu trên biên ngay lập tức: chạy `node scripts/cloudflare-purge-tag.mjs --tags hs-public-data` (hoặc bấm **Purge by Tag → `hs-public-data`** trên Cloudflare Dashboard).
