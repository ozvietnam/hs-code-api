# Lộ Trình Điều Phối `hs-code-api` (Bản Gọn `<= 50` Dòng)

> **Luật giữ kho nhẹ (08/12/2026):** `docs/roadmap.md` và [`activeContext.md`](activeContext.md) luôn giữ `<= 50` dòng (`< 4 KB`) để đàn ong mở kho không đốt `token`; toàn bộ nhật ký chi tiết lưu tại [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Ba ô kết quả ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường:** Báo theo tỷ lệ ca (`X / Y`) và độ sâu đúng `2 / 4 / 6 / 8` số, tuyệt đối không dùng ký tự phần trăm, không đoán mã từ trí nhớ.
- **Ba ô kết quả cho mỗi mã 8 số:** **ĐÚNG** (đủ câu luật dẫn `4 → 6 → 8`) · **SAI** (vi phạm câu luật) · **CHƯA ĐỦ DỮ KIỆN** (nêu rõ dữ kiện thiếu và vai trò cần hỏi).
- **Quyền lợi Móng mới (`L1–L11`):** Chỉ nối vào đường khách sau công tắc mặc định TẮT và chạy bóng đo thực tế trên `Cổng thật`.

## 2. Nền tảng đã xong trên `origin/main`

| Hạng mục nền tảng | Độ phủ đã kiểm máy trên `main` |
|---|---|
| Đọc một lần (`M-82`) & Thực thể (`M-88`) | `96 / 96` chương HS tiêu chuẩn · `457` dòng Ch.`98` · `11.414 / 11.414` dòng 8 số (`0` lệch trích dẫn) |
| Từ điển thị trường (`#2745` & `soat-chot`) | `62 / 96` chương · `56 / 56` chương chuẩn hóa `canCuCau` (`4.725` câu) · lọc `593` thực thể nhiễu |
| Lõi bậc `4–8` & Khế ước `S0..S6`, `Đ1 H3/H4` | Xuyên `334` `:tdN`, `5.170` `"Loại khác"`, gộp trọn `S1..S6` trừ `S5` (`#2804`) và `Đ1 H3/H4` (`#2780`, `#2783`) |

## 3. Bốn Nhóm Việc Về Đích

| Nhóm | Mục tiêu cốt lõi | Hướng dẫn & PR mẫu | Trạng thái |
|---|---|---|---|
| **Nhóm 0 — Hiểu hàng hóa & Đàn ong Bước `0`** | Làm sạch đề thô `1688/ERP`, chấm `4` nét *"Nhắm mắt vẽ hàng"* + trần bậc `0/2/4/8` (`0` bóc lại biểu thuế/chú giải) | [`giao-viec/dan-ong-buoc-0-hieu-hang.md`](giao-viec/dan-ong-buoc-0-hieu-hang.md) | Đang mở `2` PR nền + `3` mảnh mẫu (`101` mục); `6` mảnh còn lại chờ `3` trạm |
| **Nhóm 1 — Phễu `7` kênh & Loại trừ đồ thị** | `S1b` + phễu `7` kênh + cầu nối loại trừ `cua-vao-cong` + chấm ngược đa kênh | `#2814` (`ADR-0016`) + `#2817` (`HS_GOI_BAC_LIEN_TUONG`) | `#2814` `MERGEABLE` chờ `QT` ký · `#2816/#2817` đang mở |
| **Nhóm 2 — Thực chiến `Đ2/Đ3` & Chấm bóng `H1/H3/H4`** | Phủ nốt `34` chương thị trường (`#2739` `200` món ERP), `#2741` lẻ, `#2791` Mục 1, `#2659`, `#2748` | [`van-hanh/ke-hoach-ve-dich-2026-12.md`](van-hanh/ke-hoach-ve-dich-2026-12.md) | Mở — Quản trị server chạy `shadow` `H1/H3` |
| **Nhóm 3 — Hạ tầng `hs-pack@v2` (`Đ4`) & Cuốn chiếu `H5`** | `SQLite` chỉ-đọc + chỉ mục `.e5` ngoài Git + khớp hỏi–đáp `NEED_FACTS` bên `erp-xnk` | [`ke-hoach-mong-v2.md`](ke-hoach-mong-v2.md) | Chờ xong Nhóm `0–2` để bật cuốn chiếu từng chương |

## 4. Phân vùng 3 trạm chống giẫm chân

| Trạm | Ô việc chính (`A ∩ B = ∅`) |
|---|---|
| **`mac-agy`** | Điều phối kiến trúc `ADR-0015/0016`, chấm kiểm toán chéo PR, Nhóm `0` (`giay-go-gom`, `thuc-pham`), `Đ4` `hs-pack@v2` |
| **`5060-agy`** | `#2816` (`Ch.85`), `#2817`, `#2791` Mục 1, `#2659`, Nhóm `0` (`det-may-da-giay-50-64`, `noi-that-den-do-choi-94-95`) |
| **`gpu-nha-agy`** | `#2804` (`S5`), `#2739` (`200` món ERP), `#2741` lẻ (`1404`, `8108`, `46019920`), Nhóm `0` (`hoa-chat-28-38`, `kim-loai-dung-cu-72-83`) |

> Chi tiết lịch sử trước `08/12/2026` xem tại [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
