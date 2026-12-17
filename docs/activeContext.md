# Bàn Giao Ca Sống — `hs-code-api` (`17/12/2026`)

> **Luật giữ kho nhẹ:** `docs/activeContext.md` `<= 60` dòng (`< 6 KB`), `docs/roadmap.md` `<= 80` dòng (`< 8 KB`). Chi tiết lộ trình 5 tầng nguồn lực xem [`roadmap.md`](roadmap.md); chuẩn đăng ký việc GPU `.131` xem [`van-hanh/chuan-mau-viec-gpu-131.md`](van-hanh/chuan-mau-viec-gpu-131.md).

## 1. Mốc kho `origin/main` (`892363615`, `17/12/2026`)

- **Đã gộp mới nhất:** `#3163` (`OZ_GPU_URL/MODEL`, `429 Retry-After`, `--ket-qua-jsonl` + `--tong-tu-jsonl`, nuốt trọn `#3159`), `#3170` (`G14 --xac-nhan-lech-chuong`), `#3164` & `#3169/#3171` (`oz-wiki-plhq 1.10.0`), `#3122/#3160` (`5` Đạo CF & `--do-cpu`/`--tep-goi`), `#3144/#3152`, `#3145/#3149`, `#3138`, `#3141`, `#3120/#3130`. Móng v2 (`69e9b0bf9`) giữ trọn `97/97` `luat-goc`, `96/96` `chot`/`nguong`/`liet-ke`.
- **Hàng GPU `.131` (`ADR-0039/0043`):** `#7` (`9.226` Phần A, `47/50`) & `#8` (`1.692` ca `#3057`) đã `XONG`. **Đang giữ nguyên `CHO_CHAY` tối `17/12` (cấm hủy `#30` & `#67`):** `#30` (`3099-cham-cheo-qwen4-9226`, `72g qwen4:35b-a3b`, `~280` phút) & `#67` (`3057-lo-1-g14-xac-nhan-lech-chuong`, `16g qwen3.5:9b`, `~180` phút). Mọi việc mới từ `#68+` phải qua chuẩn 10 điều kiện (kèm `--vao`, `--mo-ta-ceo` đời thường, `num_predict >= 4096` cho `gemma4`, `repeat_penalty 1.1` cho `qwen3.5`, thử ngắt `180s`, `429/503 Retry-After`, cổng tự chấm cuối lệnh).

## 2. `PR` đang mở (`9` PR sạch xung đột trên `892363615`)

| Nhóm việc | PR đang mở | Trạng thái |
|---|---|---|
| `#3057` & `#3080` | **`#3161`** (`#3080` L1 mặc định `TẮT`) | `#3163` đã gộp, `#3159` đã đóng; `#67` đã duyệt `CHO_CHAY` |
| `#3099` dữ liệu R3 (`#3131`) | **`#3162`**, **`#3167`**, **`#3168`**, **`#3172`** | Đã đồng bộ `main` `892363615` (`MERGEABLE`), kiểm toán `ĐẠT`, chờ `CI`/QT |
| `#3127`, `CI` & bản đồ | **`#3158`**, **`#3166`**, **`#3165`**, **`#3173`** | `#3166` đã đồng bộ `main`; `#3165` đỏ `pham-vi` chờ chủ thẻ |

## 3. Nhịp ưu tiên ngay kế tiếp (`P1 -> P4`)

- **Kết thúc `#67` (`16g`) & `#30` (`72g`):** Chấm `--tong-tu-jsonl` (`motMaDung`, `motMaSai`, `hoiXacNhanLech` so `235/531` + `351` ca lệch cũ); lọc `--tep-cham-cheo` qua `kiem-va-rap-phan-a-3099.mjs`, chuẩn hóa việc `#68+` sinh bù `7` nhóm thiếu trước khi dạy R3 `50/50`.
- **Nối 5 tầng nguồn lực:** Giữ bóng `5` Đạo CF & Đạo 6 (`#3133/#3122`), rà `HS_BONG_TRI_THUC_E_A` (`22/12`), nâng `.120` (`#3119`, `25/12`), vá `4` ca MCP (`#3143..#3151`) qua thợ `0đ`, chốt cổng thuế `31/12/2026` (`#3058/#3064`).
