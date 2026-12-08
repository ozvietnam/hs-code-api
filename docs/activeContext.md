# Bàn Giao Ca Sống — `hs-code-api` (`08/12/2026`)

> **Luật giữ kho nhẹ:** Tệp này luôn giữ `<= 50` dòng (`< 4 KB`), chỉ ghi việc đang chạy và bảng khóa trạm. Nhật ký cũ hơn lưu tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); tổng quan xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `651b459d9` (`08/12/2026`) & PR đã gộp sáng `08/12`

- **Đã gộp `origin/main`:** `#2804` (`S5`), `#2814` (`ADR-0016` 3 trụ cột), `#2816` (`55` mục Ch.`85`), `#2817` (`HS_GOI_BAC_LIEN_TUONG` đa bậc), `#2821` (`#2791` Mục 1, `HS_CHOT_6SO_MOT_DONG_8`), `#2829` + `#2830` + `#2831` (hoàn tất `7/7` mục `#2824`, cùng `#2802/#2810`).
- **Máy thật `.120`:** QT đã bật `HS_BONG_TRI_THUC_E_A=shadow` (`H3`, bản `81ca1547` từ `08:09` ngày `08/12`) và bật đệm biên Cloudflare Pha 1.

## 2. PR đang mở thực tế (chờ `QT-DUYET` / duyệt gộp)

| PR | Trạm | Phạm vi | Trạng thái |
|---|---|---|---|
| **`#2819`, `#2825`** | `mac-agy` | Bước `0` hiểu hàng trọn `9/9` mảnh (`553` mục) | `#2825` `CI` xanh, `#2819` đang chạy `CI`; chờ duyệt gộp |
| **`#2823`, `#2826`, `#2827`, `#2833`** | `mac-agy` | `hs-pack@v2` (`#2823`) + nối `S5` / `H4` / phễu | Đã mở, chờ `QT-DUYET` |
| **`#2820`, `#2822`, `#2828`, `#2832`** | `gpu-nha-agy` | Thực chiến `#2739` (ERP) & `H6` | Đã mở, chờ soát / `QT-DUYET` |
| **`#2834`** | `5060-agy` | Cloudflare Pha 1 (`4xx`, `ETag/304`, `/api/gir`) | `13/13` xanh, chờ duyệt |
| **`#2693`, `#2778`** | `PLHQ` | Pháp lý hải quan (`PLHQ`) | Đang mở, chờ duyệt |

## 3. Việc còn mở (ký tên trên thẻ trước khi mở nhánh)

| Thẻ / Mục | Nội dung còn mở | Trạm / Vai trò |
|---|---|---|
| **`H1` (`TIM_MA_TRI_THUC=shadow`)** | Đặt biến chạy bóng `H1` trên Cổng máy thật `.120` | Quản trị server (`QT .120`) |
| **`H3` (`HS_BONG_TRI_THUC_E_A=shadow`)** | Theo dõi số đo bóng `.120` tới ngày xét `2026-12-14` | `5060-agy` |
| **Bước 6 hóa chất / cảnh báo (`#1830`)** | Khắc phục Bước 6 hóa chất và cảnh báo chính sách (`#1830`) | `5060-agy` |
| **`#2748`** | Bổ sung chú giải Ch.`98` khi có PDF văn bản gốc | `5060-agy` |
| **PR cũ xung đột** | Rà đóng PR cũ xung đột (`#2706`, `#2734`) | Phối hợp 3 trạm / `QT` |

> **Quy tắc Bước `0`:** `1` ong = `1` tệp `data/buoc-0/tu-dien/<mien>.jsonl` (ngoài `VUNG_KHOA`), không bóc lại biểu/chú giải; chạy `node scripts/kiem-tu-dien-buoc-0.mjs` (`EXIT=0`) trước khi đẩy PR.
> Lịch sử `04–07/12/2026` lưu nguyên văn tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md).
