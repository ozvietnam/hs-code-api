# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Ba ô kết quả ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo lường:** Báo `X/Y` theo `2/4/6/8` số; cấm ký tự phần trăm, không đoán mã từ trí nhớ.
- **3 ô kết quả (8 số):** **ĐÚNG** (đủ luật `4 → 6 → 8`) · **SAI** (trái luật) · **CHƯA ĐỦ DỮ KIỆN** (nêu dữ kiện thiếu, vai hỏi).
- **Móng mới (`L1–L11`):** Chỉ nối đường khách sau cờ mặc định TẮT và chạy bóng trên `Cổng thật`.

## 2. Đã xong trên `origin/main` (`2b22184cc`, `09/12/2026`)

| Hạng mục | Độ phủ đã kiểm máy trên `main` |
|---|---|
| `M-82`, `M-88` & `Đ2` | `96/96` ch. · `457` Ch.`98` · `11.414/11.414` dòng 8 số · **Xong 100 phần trăm `Đ2 soat-chot` (`96/96` ch. `#1830`)**: `#2837`, `#2820/#2822/#2828/#2832`, trọn `11` PR `gpu-nha-agy` (`#2844..#2857,#2859,#2862,#2856`) |
| Bước `0` & Tiền lệ | `#2819`, `#2825` (`365` mục), `#2845` (`HS_BUOC_0_TRA_WEB`), `#2853`, `#2860`, `#2864` (`tenEn` `1.228/1.228`), `#2861/#2865/#2866` → `12` mảnh (`442` mục); `56/56` `canCuCau`; `#2838/#2839/#2842/#2847` |
| Lõi `4–8`, Phễu & `Đ4` | `334` `:tdN`, `5.170` `"Loại khác"`; `S1..S6`, `ADR-0016` (`HS_GOI_BAC_LIEN_TUONG`), Nhóm `1` (`#2826/#2833/#2827/#2843`, `HS_BONG_PHEU_7_KENH`); `#2823` (`hs-pack@v2`) |
| Khách, `.120` & CF | `#2821` (`HS_CHOT_6SO_MOT_DONG_8`), `#2824`, `#2836`, `#2840`, `#2846`, `#2858` (`HS_GIU_CONG_SUAT_VA_LOC_DC`); `.120` bóng `H1/H3` (`HS_BONG_TRI_THUC_E_A`); CF `oz-b0-tra 0.7.1`, `oz-hs-pheu 0.2.0` (`D1/FTS5`) |

## 3. Bốn Nhóm Việc Về Đích

| Nhóm | Mục tiêu | Tài liệu | Trạng thái |
|---|---|---|---|
| **Nhóm 0 — Bước `0`** | Từ điển đa ngữ Luật `7/8/9/10`, `4` nét, trần `0/2/4/8` | [`giao-viec/dan-ong-buoc-0-hieu-hang.md`](giao-viec/dan-ong-buoc-0-hieu-hang.md) | `12` mảnh (`442` mục) trên `main`; mở `#2867/#2868/#2869`, Studio A`01–02` & B`037/016/079`, La Hán/NLM `9` lô B, `gpu-nha-agy` `3` nhánh nâng `9` tệp nền |
| **Nhóm 1 — Phễu `7` kênh** | `S1b` + phễu `7` kênh + `cua-vao-pheu` + `S5/H4` | `#2826`, `#2833`, `#2827`, `#2843` | Xong mã + `4` điểm QT; chuẩn bị bóng `HS_BONG_PHEU_7_KENH` (`2026-12-15`) rồi nối sau cờ |
| **Nhóm 2 — `Đ3`, CF & PLHQ** | Bóng `H1/H3`, CF vs VPS (`#2812`), PLHQ, `#2748`, `#2741` | [`van-hanh/ke-hoach-ve-dich-2026-12.md`](van-hanh/ke-hoach-ve-dich-2026-12.md) | `H1/H3` bóng `.120`; CF chạy song song; mở `#2834`, `#2778/#2693`, `#2740`, `#2734`, `#2731/#2706/#2697`; chờ `#2748`, `#2741` |
| **Nhóm 3 — `hs-pack@v2` (`Đ4`)** | `SQLite` chỉ-đọc + `.e5` ngoài Git + `NEED_FACTS` | [`ke-hoach-mong-v2.md`](ke-hoach-mong-v2.md) | `#2823` đã gộp vào `main`; chuyển nối đọc & đóng gói `.120` |

## 4. Phân vùng trạm & đội song song (`09/12`)

| Trạm / Đội | Ô việc đang cầm (`A ∩ B = ∅`) |
|---|---|
| **`gpu-nha-agy`** | Xong `100` phần trăm `Đ2` (`96/96` ch.); mở `3` nhánh nâng `9` tệp nền `365` mục Bước `0` (Trung+Việt+Anh) + đồng bộ Roadmap/ActiveContext |
| **`mac-agy` / `5060-agy`** | `mac-agy`: `#2731/#2706/#2697/#2693`, `HS_BONG_PHEU_7_KENH`; `5060-agy`: `#2834` CF Pha 1, theo dõi `H3` (`2026-12-14`), `#2748` |
| **`QT / Studio / La Hán`** | `QT`: `#2867`, `#2734` (`hs_mo_hinh_co_dinh`), CF `oz-b0-tra`/`oz-hs-pheu`; Studio: A`01–02`, B`037/016/079`; La Hán/NLM: `#2868/#2869`, `9` lô B |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
