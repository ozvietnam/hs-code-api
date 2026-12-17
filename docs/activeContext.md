# Bàn Giao Ca Sống — `hs-code-api` (`17/12/2026`)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`892363615`, `17/12/2026`)

- **Đã gộp sau `13/12`:** `#3163` (`OZ_GPU_URL/MODEL`, `429 Retry-After`, `--ket-qua-jsonl` + `--tong-tu-jsonl`, nuốt trọn `#3159`), `#3170` (`G14 --xac-nhan-lech-chuong`), `#3164` & `#3169/#3171` (`oz-wiki-plhq 1.10.0` `16–17/12`), `#3122/#3160` (`5` Đạo CF & `--do-cpu`/`--tep-goi`), `#3144/#3152`, `#3145/#3149`, `#3138`, `#3141`, `#3120/#3130`. Móng v2 (`69e9b0bf9`) giữ trọn `97/97` `luat-goc`, `96/96` `chot`/`nguong`/`liet-ke`.
- **Rổ việc `.131` (`ADR-0043`):** `#7` (`9.226` Phần A, `47/50`) & `#8` (`1.692` ca `#3057`) đã `XONG`; **đang đợi chạy `#30`** (`3099-cham-cheo-qwen4-9226`, `72g qwen4:35b-a3b`, `QT duyệt`) và **đã đăng ký `#67`** (`3057-lo-1-g14-xac-nhan-lech-chuong`, `16g qwen3.5:9b`, `~180` phút, `khungGio` trống, chờ `QT duyệt`).

## 2. `PR` đang mở & chờ xử lý (`9` PR, `43` Issue mở)

| Nhóm việc | PR đang chờ | Trạng thái |
|---|---|---|
| `#3057` Lô 1 (`16g`) & `#3080` | **`#3161`** (`#3080` L1 mặc định `TẮT`) | `#3163` đã gộp, `#3159` đã đóng; `#67` đã nộp lên `.131` (`16g`) |
| `#3099` dữ liệu R3 (`#3131`) | **`#3162`**, **`#3167`** (`CAY_BIEU`), **`#3168`** (`hoiMoBuoc0`), **`#3172`** (`cham-cheo qwen4`) | Đã đồng bộ `main` `892363615` & kiểm toán `ĐẠT` |
| `#3127`, `CI` & bản đồ | **`#3158`** (`T1`), **`#3166`** (`T2`), **`#3165`** (`claude`), **`#3173`** (`roadmap`) | `#3166` đã đồng bộ `main`; `#3165` chờ chủ thẻ gỡ `plhq-sync` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4`)

- **`#67` (`16g`) & `#30` (`72g`):** Chờ `#67` xong -> chấm `--tong-tu-jsonl` (`motMaDung`, `motMaSai`, `hoiXacNhanLech` so `235/531` + `351` ca lệch cũ); chờ `#30` xong -> lọc `--tep-cham-cheo` & sinh bù `7` nhóm thiếu trước R3 `50/50`.
- **`P1–P4` / `.120`:** Theo dõi bóng `5` Đạo CF (`#3133`), `HS_BONG_TRI_THUC_E_A` (hạn `22/12`), nâng bản `.120` (`#3119`, hạn `25/12`), `MCP` (`#3143..#3151`) và vách đá thuế `31/12/2026` (`#3058/#3064`).
