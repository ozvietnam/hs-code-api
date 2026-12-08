# Bàn Giao Ca Sống — `hs-code-api` (`08/12/2026`)

> **Luật giữ kho nhẹ:** Tệp này luôn giữ `<= 50` dòng (`< 4 KB`), chỉ ghi việc đang chạy và bảng khóa trạm. Nhật ký cũ hơn lưu tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); tổng quan xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho & PR đang mở (cập nhật `08/12/2026` sau `fe0ef6fad`)

| PR | Trạm / Nhánh | Phạm vi | Trạng thái hiện tại |
|---|---|---|---|
| **`#2804`** | `gpu-nha-agy` (`S5`) | `phan-vai-cau-hoi.js`, `thu-nhan-ca-chot.js` | Đã đồng bộ `1a8fa8cf6`, ký lại `MAC-AGY-DUYET`, `auto-merge` ON |
| **`#2814`** | `mac-agy` (`ADR-0016`) | `3` trụ cột: `S1b` + phễu `7` kênh + chấm ngược | Đã gỡ xung đột `danh-sach-test.txt` (`23956cad6`), `MERGEABLE`, chờ `QT-DUYET` |
| **`#2816`** | `5060-agy` (`Ch.85`) | Làm sạch bối cảnh `55` thực thể Ch.`85` | Đang chạy CI, chờ kiểm toán |
| **`#2817`** | `5060-agy` | Gieo hạt liên tưởng + đánh dấu đa bậc `goiBac` | Đang chạy CI, chờ kiểm toán |
| **Nhóm `0` mẫu chuẩn** | `mac-agy` | `buoc-0-hieu-hang.js` + `kiem-tu-dien-buoc-0.mjs` + `3` mảnh (`101` mục) | Đã đo Trước `5 / 29` -> Sau `29 / 29` Cửa A tất định (`0` LLM) |

## 2. Quy tắc tung đàn ong Nhóm `0` không xung đột (`BẮT BUỘC ĐỌC`)

1. **Cấm bóc tách lại Biểu thuế hay Chú giải:** `Nhóm 0` chỉ chuẩn hóa tên hàng thô `1688/ERP` và chấm `4` nét *"Nhắm mắt vẽ hàng"*.
2. **Kiến trúc `1` ong = `1` tệp `data/buoc-0/tu-dien/<mien>.jsonl`:** Nằm hoàn toàn ngoài `VUNG_KHOA` (`0` sửa `lib/`, `0` sửa `scripts/danh-sach-test.txt` -> `qt-duyet` tự xanh, `0` xung đột đuôi `danh-sach-test.txt`).
3. **Hướng dẫn chi tiết & bảng chia mảnh:** Đọc [`giao-viec/dan-ong-buoc-0-hieu-hang.md`](giao-viec/dan-ong-buoc-0-hieu-hang.md) và chạy `node scripts/kiem-tu-dien-buoc-0.mjs` (`EXIT=0`) trước khi đẩy PR.

## 3. Việc mở chưa trạm nào chốt gộp (ký tên trên thẻ trước khi mở nhánh)

| Thẻ | Nội dung còn mở | Trạm đề xuất |
|---|---|---|
| **`#2791` Mục 1** | Guard phân nhóm `6` số có `1` dòng `8` số duy nhất (sau cờ `L1` mặc định TẮT) | `5060-agy` |
| **`#2659` + `#2748`** | `scripts/sync-plhq.mjs` (`13` tệp manifest) + chú giải Ch.`98` khi có PDF gốc | `5060-agy` |
| **`#2739` + `#2741` lẻ** | `200` món ERP tần suất cao + `stt 34` (`1404`), `46` (`8108`), `41` (`46019920`) | `gpu-nha-agy` |
| **Phiếu `.120` Server** | Đặt biến môi trường chạy bóng `H1` / `H3` + bật Cloudflare Pha 1 | Quản trị server |

> Lịch sử các đợt `04–07/12/2026` đã lưu nguyên văn tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md).
