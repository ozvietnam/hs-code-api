# Mũi S1b: Thi công Cổng Đủ Bản Chất Hàng Hóa ở Bước 0 (`cong-ban-chat-b0.js`)

## 1. Phiếu việc 6 dòng chuẩn ADR-0036

- **Mốc:** `M3` / `H3` (kết hợp cùng `S1` trước khi nối `H3` mở Cửa A trên đường hệ thống quản lý đơn nội bộ `ERP`).
- **ADR:** [ADR-0016](../decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md) (Cổng đủ 4 trục bản chất ở Bước 0 — cấm đưa mô tả mơ hồ đi tìm từ khóa), [ADR-0014](../decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md).
- **Kho đã có:** `lib/tri-thuc/dinh-danh-b0.js` (`S1` ở `PR #2803`), `lib/attribute-frames.js`, `lib/identify.js`, `lib/zh-specs.js`, `lib/xac-minh-nguon.js`.
- **Cổng:** `node scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs` (Chặng 1 kiểm khế ước + `8` ca mẫu thật; Chặng 2 tự bật khi có `lib/tri-thuc/cong-ban-chat-b0.js`) và `node scripts/test-bang-co.mjs`.
- **Một ca đi trọn:** `"Tấm lót chống trượt kích thước 500x300mm"` (`s1b-02`) hoặc `"Bo mạch điện tử điều khiển thay thế"` (`s1b-03`) qua `danhGiaDuBanChatB0` bị khóa `choPhepTimTuKhoa: false`, `cauTruyVanCuaA: null`, sinh câu hỏi đúng trục thiếu; còn `"Vòng đệm làm kín"` kèm vật liệu cao su `NBR` (`s1b-06`) cho qua `choPhepTimTuKhoa: true`.
- **Dừng:** Khi sửa thẳng đường khách (`/api/classify`, `/api/suggest`) mà chưa đặt sau công tắc mặc định TẮT (`hs_cong_du_ban_chat_b0` khi khai báo trong `data/luat/bang-co.json`), hoặc khi làm gãy hợp đồng `S1` ở `dinh-danh-b0.js`.

---

## 2. Khuôn lệnh 6 mục OZV-810

1. **Mục tiêu:** Cài đặt hàm thuần túy `danhGiaDuBanChatB0(dauVao)` tại `lib/tri-thuc/cong-ban-chat-b0.js` theo đúng khế ước [`docs/hop-dong/s1b-cong-du-ban-chat-buoc-0.md`](../hop-dong/s1b-cong-du-ban-chat-buoc-0.md).
2. **Ô đất được chạm:**
   - Tạo mới `lib/tri-thuc/cong-ban-chat-b0.js`.
   - Cập nhật `scripts/danh-sach-test.txt` (thêm đúng 1 dòng `node scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs`, không sửa `package.json`).
   - Không sửa `api/`, `lib/engine-loop.js` hay đường khách trong `PR` (đề xuất gộp mã) thi công mô-đun này.
3. **Đã biết:**
   - 4 trục kiểm chứng: `DANH_TU_BAN_CHAT`, `CHAT_LIEU_CAU_THANH`, `TINH_NANG_MAY_CHU`, `THANH_PHAN_HOA_CHAT`.
   - Toàn bộ `8` ca mẫu trong [`docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json`](../hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json), mọi `idCau` đều có thật trong `data/luat-goc/` và mọi mã 8 số có thật trong `data/tax.json`.
4. **Đầu nối rút-cắm (`adapter` — lớp chuyển đổi mỏng giữa các mô-đun):**
   - Nhận đầu vào linh hoạt gồm `moTaKhach` và tùy chọn `ketQuaB0` (đã chạy qua `chuanHoaB0` của `S1`), tách biệt hoàn toàn khỏi tầng tìm từ khóa `cua-vao-cong.js` và tầng đi bậc `bo-di-bac.js`.
5. **Hợp đồng xong khi nào:**
   - Chạy `node scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs` đạt trọn cả Chặng 1 và Chặng 2 (`8/8` ca mẫu xanh, `0` lỗi qua `scripts/dem-ca-test.mjs`).
   - Đạt kiểm toán chéo độc lập (`oz-pr-auditor`, nguyên tắc Người viết khác Người chấm) và xanh trọn bộ `CI` (kiểm thử tự động trên GitHub).
6. **Trần & bàn giao:**
   - Chạy `worktree` (thư mục làm việc tách nhánh) riêng nhánh `agy/...` tách từ `origin/main` sau khi `PR #2803` (`S1`) gộp; không chạy `npm test` `26` phút trên máy cục bộ.

---

## 3. Lệnh dựng `worktree` để bắt tay thi công ngay

```bash
cd /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api
git fetch origin main
git worktree add -b agy/s1b-thi-cong-cong-ban-chat-b0 \
  /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/s1b-thi-cong-cong-ban-chat-b0 \
  origin/main
cd /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/s1b-thi-cong-cong-ban-chat-b0
ln -s /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api/node_modules node_modules
```
