# Lộ Trình Điều Phối `hs-code-api` (Bản Gọn `<= 50` Dòng)

> **Luật giữ kho nhẹ (08/12/2026):** `docs/roadmap.md` và [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`) để đàn ong không đốt `token`; chi tiết lưu tại [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Ba ô kết quả ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường:** Báo tỷ lệ ca (`X / Y`) và độ sâu `2 / 4 / 6 / 8` số; cấm ký tự phần trăm, không đoán mã từ trí nhớ.
- **Ba ô kết quả (mã 8 số):** **ĐÚNG** (đủ câu luật `4 → 6 → 8`) · **SAI** (vi phạm luật) · **CHƯA ĐỦ DỮ KIỆN** (nêu rõ dữ kiện thiếu và vai cần hỏi).
- **Móng mới (`L1–L11`):** Chỉ nối đường khách sau cờ mặc định TẮT và chạy bóng đo trên `Cổng thật`.

## 2. Nền tảng đã xong trên `origin/main` (tới `651b459d9`)

| Hạng mục | Độ phủ đã kiểm máy trên `main` |
|---|---|
| Đọc 1 lần (`M-82`) & Thực thể (`M-88`) | `96 / 96` chương tiêu chuẩn · `457` dòng Ch.`98` · `11.414 / 11.414` dòng 8 số (`0` lệch trích dẫn) |
| Từ điển (`#2745`, `#2816`) | `62 / 96` chương · `56 / 56` `canCuCau` (`4.725` câu) · lọc `593` nhiễu · làm sạch `55` mục Ch.`85` (`#2816`) |
| Lõi `4–8`, `S1..S6` & `ADR-0016` | Xuyên `334` `:tdN`, `5.170` `"Loại khác"`; trọn `S1..S6` gồm `S5` (`#2804`), `ADR-0016` 3 trụ cột (`#2814`), `HS_GOI_BAC_LIEN_TUONG` đa bậc (`#2817`), `Đ1 H3/H4` (`#2780`, `#2783`) |
| Đường khách & `.120` | Gộp `#2791` M1 (`#2821`, `HS_CHOT_6SO_MOT_DONG_8`), `#2829/#2830/#2831` hoàn tất `7/7` mục `#2824` (cùng `#2802/#2810`); `H3` (`HS_BONG_TRI_THUC_E_A=shadow`) chạy bóng `.120` `08/12`; CF Pha 1 bật đệm biên |

## 3. Bốn Nhóm Việc Về Đích

| Nhóm | Mục tiêu | Tài liệu | Trạng thái |
|---|---|---|---|
| **Nhóm 0 — Bước `0`** | Làm sạch `1688/ERP`, chấm `4` nét *"Nhắm mắt vẽ hàng"* + trần `0/2/4/8` (`0` bóc biểu/chú giải) | [`giao-viec/dan-ong-buoc-0-hieu-hang.md`](giao-viec/dan-ong-buoc-0-hieu-hang.md) | `mac-agy` mở trọn `9/9` mảnh Bước 0 (`553` mục): `#2825` `CI` xanh, `#2819` đang chạy `CI` |
| **Nhóm 1 — Phễu `7` kênh** | `S1b` + phễu `7` kênh + cầu loại trừ `cua-vao-cong` + chấm ngược | `#2814`, `#2817` | `#2814` & `#2817` đã gộp; mở nối `S5/H4`/phễu (`#2826`, `#2827`, `#2833`) |
| **Nhóm 2 — `Đ2/Đ3` & Bóng `H1/H3/H4`** | Phủ `34` chương, CF Pha 1, PLHQ, `#2748`, Bước 6 (`#1830`) | [`van-hanh/ke-hoach-ve-dich-2026-12.md`](van-hanh/ke-hoach-ve-dich-2026-12.md) | `#2821` (`#2791` M1) & `#2824` đã gộp; `H3` chạy bóng `.120`; mở `H6`/`#2739` (`#2820/#2822/#2828/#2832`), `#2834` (CF Pha 1: `4xx`, `ETag/304`, `/api/gir`), `#2693`/`#2778` (PLHQ), `#2748` (chờ PDF Ch.`98`) & Bước 6 hóa chất/chính sách (`#1830`) |
| **Nhóm 3 — `hs-pack@v2` (`Đ4`)** | `SQLite` chỉ-đọc + `.e5` ngoài Git + `NEED_FACTS` `erp-xnk` | [`ke-hoach-mong-v2.md`](ke-hoach-mong-v2.md) | `#2823` (`hs-pack@v2`) mở xanh `CI`, chờ `QT-DUYET` |

## 4. Phân vùng 3 trạm chống giẫm chân

| Trạm | Ô việc đang cầm hiện tại (`A ∩ B = ∅`) |
|---|---|
| **`mac-agy`** | Kiến trúc `ADR-0015/0016`, kiểm toán chéo, Bước `0` `9/9` (`#2819/#2825`), nối `S5/H4`/phễu (`#2826/#2827/#2833`), `hs-pack@v2` (`#2823`) |
| **`5060-agy`** | Theo dõi bóng `H3` (`HS_BONG_TRI_THUC_E_A`), `#2834` (CF Pha 1), PLHQ (`#2693/#2778`), `#2748` (chờ PDF Ch.`98`), Bước 6 hóa chất/chính sách (`#1830`) |
| **`gpu-nha-agy`** | `H6`/`#2739` (`#2820/#2822/#2828/#2832`), `#2741` lẻ (`1404`, `8108`, `46019920`) |

> Chi tiết lịch sử trước `08/12/2026` xem tại [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
