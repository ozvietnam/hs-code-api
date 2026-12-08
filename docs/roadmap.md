# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ (08/12/2026):** `docs/roadmap.md` và [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết lưu tại [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Ba ô kết quả ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường:** Báo `X/Y` theo `2/4/6/8` số; cấm ký tự phần trăm, không đoán mã từ trí nhớ.
- **3 ô kết quả (8 số):** **ĐÚNG** (đủ luật `4 → 6 → 8`) · **SAI** (trái luật) · **CHƯA ĐỦ DỮ KIỆN** (nêu dữ kiện thiếu, vai hỏi).
- **Móng mới (`L1–L11`):** Chỉ nối đường khách sau cờ mặc định TẮT và chạy bóng đo trên `Cổng thật`.

## 2. Đã xong trên `origin/main` (`0f953adf2`, `08/12/2026` chiều)

| Hạng mục | Độ phủ đã kiểm máy trên `main` |
|---|---|
| Đọc 1 lần (`M-82`) & Thực thể (`M-88`) | `96/96` chương · `457` Ch.`98` · `11.414/11.414` dòng 8 số (`0` lệch trích dẫn) · `#2837` nạp `69` mục `soat-chot-85` (Ch.`85/39/84`) + `canCuCau` |
| Từ điển & Sổ tay | `62/96` chương · `56/56` `canCuCau` (`4.725` câu) · lọc `593` nhiễu · sạch `55` Ch.`85` (`#2816`) · `#2838` (`#2725`) thêm `7` cặp hay trượt (`12` sổ tay, `9` hồ sơ) |
| Lõi `4–8`, `S1..S6` & Nhóm `1` | Xuyên `334` `:tdN`, `5.170` `"Loại khác"`; trọn `S1..S6` & `ADR-0016` (`#2804/#2814/#2817` `HS_GOI_BAC_LIEN_TUONG`); trọn Nhóm `1`: `#2826` (`S5`/chấm ngược `7` kênh), `#2833` (`cua-vao-pheu`), `#2827` (đấu bảng `H4`) |
| Đường khách, Chính sách & `.120` | `#2821` (`HS_CHOT_6SO_MOT_DONG_8`), `#2824` (`7/7`), `#2836` xong Bước `6` hóa chất (`367/367` mã sang `26/2026/NĐ-CP`) + `warnings.severity=LOW` (`2.594` mã); `.120` bóng cả `H1` (`TIM_MA_TRI_THUC=shadow`, `61/61` log) & `H3` (`HS_BONG_TRI_THUC_E_A=shadow`, `#2835`, xét `2026-12-14`) |

## 3. Bốn Nhóm Việc Về Đích

| Nhóm | Mục tiêu | Tài liệu | Trạng thái |
|---|---|---|---|
| **Nhóm 0 — Bước `0`** | Làm sạch `1688/ERP`, `4` nét *"Nhắm mắt vẽ hàng"*, trần `0/2/4/8` | [`giao-viec/dan-ong-buoc-0-hieu-hang.md`](giao-viec/dan-ong-buoc-0-hieu-hang.md) | `mac-agy` mở `9/9` mảnh (`553` mục): `#2819/#2825` chờ duyệt |
| **Nhóm 1 — Phễu `7` kênh** | `S1b` + phễu `7` kênh + `cua-vao-pheu` + `S5/H4` | `#2826`, `#2833`, `#2827` | Đã gộp trọn; `5060-agy` sửa `4` điểm QT (`bo-di-bac.js`, `cua-vao-pheu.js`) → nối phễu sau cờ tắt + bóng |
| **Nhóm 2 — `Đ2/Đ3` & Bóng `H1/H3`** | Phủ `34` chương, CF Pha 1, PLHQ, `#2748`, `#2739/H6` | [`van-hanh/ke-hoach-ve-dich-2026-12.md`](van-hanh/ke-hoach-ve-dich-2026-12.md) | Xong `#2835..#2838`; `H1/H3` bóng `.120`; mở `#2834` (CF Pha 1), `#2839` (`#2794` M3), `#2840` (`#2776` M5), `#2820/#2822/#2828/#2832` (`#2739/H6`), `#2693/#2778` (PLHQ), `#2748` (chờ PDF Ch.`98`) |
| **Nhóm 3 — `hs-pack@v2` (`Đ4`)** | `SQLite` chỉ-đọc + `.e5` ngoài Git + `NEED_FACTS` | [`ke-hoach-mong-v2.md`](ke-hoach-mong-v2.md) | `#2823` xanh `CI`, chờ `qt-duyet` |

## 4. Phân vùng 3 trạm chống giẫm chân

| Trạm | Ô việc đang cầm (`A ∩ B = ∅`) |
|---|---|
| **`mac-agy`** | `ADR-0015/0016`, Bước `0` (`#2819/#2825`), `hs-pack@v2` (`#2823`), nối phễu `7` kênh sau cờ + bóng (sau `4` điểm QT) |
| **`5060-agy`** | Sửa `4` điểm QT `#2827/#2833` (`#1830`), theo dõi bóng `H3` (`HS_BONG_TRI_THUC_E_A`, xét `2026-12-14`), `#2834`, `#2839`, `#2840`, `#2748` |
| **`gpu-nha-agy`** | `#2739` ERP & `H6` (`#2820/#2822/#2828/#2832`); phối hợp PLHQ (`#2693/#2778`) & rà đóng PR cũ (`#2706`, `#2734`) |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
