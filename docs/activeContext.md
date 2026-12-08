# Bàn Giao Ca Sống — `hs-code-api` (`08/12/2026` chiều)

> **Luật giữ kho nhẹ:** Tệp này luôn giữ `<= 50` dòng (`< 4 KB`), chỉ ghi việc đang chạy và bảng khóa trạm. Nhật ký cũ hơn lưu tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); tổng quan xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `d158bef97` (`08/12/2026` chiều) & máy thật `.120`

- **Đã gộp thêm sau `651b459d9`:** `#2835` (`cce807119`, đánh dấu bóng `H3` `HS_BONG_TRI_THUC_E_A` đang chạy thật); `#2836` (`c8315599e`, xong Bước `6` hóa chất `367/367` mã thay `113/2017` & `82/2022` sang `26/2026/NĐ-CP` và khóa `warnings.severity=LOW` trên `2.594` mã không `BLOCKING`); `#2837` (`918987112`, nạp `69` mục `soat-chot-85` Ch.`85/39/84` + chuẩn hoá `canCuCau`); trọn Nhóm `1` `#2826` (`bb0e095a6`, `S5` ngủ đêm/chấm ngược `7` kênh), `#2833` (`580fe8c29`, `cua-vao-pheu`), `#2827` (`6c2071d69`, đấu bảng bậc `4` `H4`); `#2838` (`0f953adf2`, `#2725` cạnh tranh `7` cặp hay trượt: `12` sổ tay, `9` hồ sơ đọc 1 lần); `#2839` (`d158bef97`, `#2794` M3 `tra_tien_le` đồng nghĩa PLC, khử nhiễu `Plc` & cờ tiền lệ khác mã cùng phân nhóm).
- **Máy thật `.120`:** QT xác nhận cả **`H1`** (`TIM_MA_TRI_THUC=shadow` trên `cong-oz`, chạy từ `07/12 22:33` VN, ghi đủ `61/61` dòng log kênh thực thể) và **`H3`** (`HS_BONG_TRI_THUC_E_A=shadow` trên `hs-code-api`, mốc xét `2026-12-14`) đều đang chạy bóng; Cloudflare Pha 1 đang bật đệm biên.

## 2. PR đang mở thực tế (chờ `qt-duyet` / duyệt gộp)

| PR | Trạm | Phạm vi | Trạng thái |
|---|---|---|---|
| **`#2834`, `#2840`** | `5060-agy` | `#2834` CF Pha 1 (`4xx`, `ETag/304`, `/api/gir`); `#2840` (`#2776` M5 cảnh báo `QCVN 19:2025/BKHCN` LED & khử trùng `HS8`) | `#2834` `13/13` xanh chờ `qt-duyet`; `#2840` chờ duyệt; đang làm nhánh sửa `4` điểm QT `#2827/#2833` (`#1830`) |
| **`#2819`, `#2825`** | `mac-agy` | Bước `0` trọn `9/9` mảnh (`553` mục) | Đã mở, chờ duyệt gộp |
| **`#2823`** | `mac-agy` | `hs-pack@v2` (`SQLite` chỉ-đọc + `.e5` ngoài Git) | Xanh `CI`, chờ `qt-duyet` |
| **`#2820`, `#2822`, `#2828`, `#2832`** | `gpu-nha-agy` | Thực chiến `#2739` (ERP) & `H6` | Đã mở, chờ soát / duyệt |
| **`#2693`, `#2778`** | `PLHQ` | Pháp lý hải quan (`PLHQ`) | Đang mở, chờ duyệt |

## 3. Việc còn mở trọng tâm (theo `#1830` của QT `15:10` ngày `08/12`)

| Thẻ / Mục | Nội dung còn mở | Trạm / Vai trò |
|---|---|---|
| **Sửa `4` điểm QT `#2827/#2833`** | Khắc phục `bo-di-bac.js` + `cua-vao-pheu.js` → sau đó nối phễu `7` kênh vào đường gọi sau cờ mặc định tắt + chạy bóng | `5060-agy` (đang làm) → `mac-agy` / dev chính |
| **`H3` (`HS_BONG_TRI_THUC_E_A=shadow`)** | Theo dõi số đo bóng `.120` tới ngày xét `2026-12-14` | `5060-agy` |
| **`#2748`** | Chờ PDF văn bản gốc bổ sung chú giải Ch.`98` | `5060-agy` |
| **PR cũ xung đột** | Rà đóng PR cũ xung đột (`#2706`, `#2734`) | Phối hợp 3 trạm / `QT` |

> **Quy tắc Bước `0`:** `1` ong = `1` tệp `data/buoc-0/tu-dien/<mien>.jsonl` (ngoài `VUNG_KHOA`), không bóc lại biểu/chú giải; chạy `node scripts/kiem-tu-dien-buoc-0.mjs` (`EXIT=0`) trước khi đẩy PR.
> Lịch sử `04–07/12/2026` lưu nguyên văn tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md).
