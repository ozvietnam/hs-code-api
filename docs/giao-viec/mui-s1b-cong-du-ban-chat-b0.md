# Mũi S1b: Thi công Thước "Nhắm Mắt Vẽ Hàng" & Trần Bậc Mở Dần ở Bước 0 (`cong-ban-chat-b0.js`)

## 1. Phiếu việc 6 dòng chuẩn ADR-0036

- **Mốc:** `M3` / `H3` (kết hợp cùng `S1` trước khi nối `H3` mở Cửa A trên đường hệ thống quản lý đơn nội bộ `ERP`).
- **ADR:** [ADR-0016](../decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md) (Thước "Nhắm mắt vẽ hàng" 4 nét và định tuyến trần bậc `0 → 2 → 4 → 6 → 8` xóa bỏ nút thắt cổ chai), [ADR-0014](../decisions/0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md).
- **Kho đã có:** `lib/tri-thuc/dinh-danh-b0.js` (`S1` ở `PR #2803`), `lib/attribute-frames.js`, `lib/identify.js`, `lib/zh-specs.js`, `lib/xac-minh-nguon.js`.
- **Cổng:** `node scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs` (Chặng 1 kiểm khế ước + `8` ca mẫu thật; Chặng 2 tự bật khi có `lib/tri-thuc/cong-ban-chat-b0.js`) và `node scripts/test-bang-co.mjs`.
- **Một ca đi trọn:** Đề bài rỗng cả 2 bản chất (`s1b-01` `"Phụ kiện hàng mẫu"`) dừng ở trần `0`; các ca có ít nhất 1–2 bản chất sống còn (`s1b-03` tấm lót `500x300mm`, `s1b-04` dung dịch tẩy rửa can `20` lít, `s1b-05` động cơ `24V` thiếu `W`) **mở thông** vào bậc `4` hoặc `8` không nghẽn cổ chai; ca đủ trọn `4` nét vẽ hàng (`s1b-07`, `s1b-08`) trả `veDuocSanPham: true`.
- **Dừng:** Khi biến danh sách từ chặn mơ hồ thành rào cản khiến ca đã đủ bản chất `2–4` số bị chặn ở Bước `0`, hoặc khi sửa thẳng đường khách chưa qua công tắc mặc định TẮT (`hs_cong_du_ban_chat_b0` khi khai báo trong `data/luat/bang-co.json`).

---

## 2. Khuôn lệnh 6 mục OZV-810

1. **Mục tiêu:** Cài đặt hàm thuần túy `danhGiaDuBanChatB0(dauVao)` tại `lib/tri-thuc/cong-ban-chat-b0.js` theo đúng khế ước [`docs/hop-dong/s1b-cong-du-ban-chat-buoc-0.md`](../hop-dong/s1b-cong-du-ban-chat-buoc-0.md).
2. **Ô đất được chạm:**
   - Tạo mới `lib/tri-thuc/cong-ban-chat-b0.js`.
   - Cập nhật `scripts/danh-sach-test.txt` (thêm đúng 1 dòng `node scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs`, không sửa `package.json`).
   - Không sửa `api/`, `lib/engine-loop.js` hay đường khách trong `PR` (đề xuất gộp mã) thi công mô-đun này.
3. **Đã biết:**
   - `4` nét vẽ sản phẩm (`bonNetHinhDung`): `chatLieu`, `dangTonTaiKichThuoc`, `congDung`, `cachLamViec`.
   - `3` trạng thái (`RONG_CA_HAI_BAN_CHAT`, `DU_DINH_HUONG_2_4_SO`, `DU_MO_TA_CHUAN_HAI_QUAN`) và `tranBacChoPhep` (`0 | 2 | 4 | 8`).
   - Toàn bộ `8` ca mẫu trong [`docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json`](../hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json), đã kiểm chứng `hsThamChieu` trong `data/tax.json` và `idCau` trong `data/luat-goc/`.
4. **Đầu nối rút-cắm (`adapter` — lớp chuyển đổi mỏng giữa các mô-đun):**
   - Nối sau `chuanHoaB0` (`S1`) và đẩy `tranBacChoPhep` sang `bo-di-bac.js` cùng gợi ý mô tả `goiYBoSungMoTaHaiQuan` sang `S6`.
5. **Hợp đồng xong khi nào:**
   - Chạy `node scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs` đạt trọn cả Chặng 1 và Chặng 2 (`8/8` ca mẫu xanh, `0` lỗi qua `scripts/dem-ca-test.mjs`).
   - Đạt kiểm toán chéo độc lập (`oz-pr-auditor`) và xanh trọn bộ `CI` (kiểm thử tự động trên GitHub).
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
