# Lộ Trình Điều Phối `hs-code-api` (`<= 50` Dòng)

> **Luật giữ kho nhẹ:** `docs/roadmap.md` & [`activeContext.md`](activeContext.md) luôn `<= 50` dòng (`< 4 KB`); chi tiết xem [`lich-su/`](lich-su/).

## 1. Nguyên tắc & Kiến trúc ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo & An toàn:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; nối đường khách bọc cờ `TẮT` (`off`), chạy `shadow` trên `Cổng thật`; mọi việc GPU trên `.131` theo `ADR-0043` (`khungGio` trống, `--ket-qua ket-qua.jsonl`, có `docKetQua` + cách chấm).
- **Từ điển chuẩn cuối chuỗi (CEO `09/12`):** Chỉ đúc sau **`Bước 0 + Phễu 7 kênh -> Đi bậc (4 -> 6 -> 8) -> kiemVet`**; đóng băng `146` lô Hàng B. Hậu kiểm ERP `#2882/#2919` chạy tất định (`0` GPU).

## 2. Đã xong trên `origin/main` (`892363615`, `17/12/2026`)

| Mảng | Độ phủ đã gộp & kiểm máy trên `main` |
|---|---|
| **Móng v2 & Đồ thị** | **Xong trọn (`97/97` `luat-goc` `3.613` nút, `96/96` `chot`/`nguong`/`liet-ke`, `11.414/11.414` dòng `8` số):** `#1966..#1968`, `#2739/#2979` (`3.149` thực thể `chot`), `#2741/#2976/#2992`, `#2748/#2984` (Ch.`98`), `#2586/#2985` (`HS_BAT_BUOC_VET_CG2_PXVI`), `#1822` (`171/171` cạnh). `#2404` giữ `mong-cho`. |
| **Ghép chuỗi & Bước `0`** | Đã gộp G10–G14 (`#3170`), `ADR-0043 --ket-qua-jsonl` (`#3163`), `#3116` (`#3120..#3130`), `#3114` (`#3115`), `#3145/#3149`, `#3144/#3152`, `#3108/#3109`. Đã xong `#2975` & `#2982`. |
| **Pháp lý & Chính sách** | Đồng bộ `oz-wiki-plhq 1.10.0` (`#3164`, `#3169`, `#3171`), khung KTCN NĐ `37/2026` + `113` văn bản (`#3141`), hóa chất CAS NĐ `24/26/2026` (`#3138`). |
| **`5` Đạo CF & Dạy tại nhà** | `ADR-0022` Đạo 2+4 & `--do-cpu`/`--tep-goi` (`#3132..#3160`). `.131` đã `XONG` `#7` (`9.226` Phần A) & `#8` (`1.692` ca `#3057`); đang chờ `#30` (`72g`) & `#67` (`16g`, `3057-lo-1-g14`). |

## 3. Thứ tự ưu tiên `P1 -> P4` & Phân bổ trạm (`A ∩ B = ∅`)

| Ưu tiên | Việc trọng tâm kế tiếp | Trạm |
|---|---|---|
| **`P1` (`.131` & `#3057/#3099`)** | Chạy `#67` (`16g`, `3057-lo-1-g14`) & `#30` (`72g` chấm chéo `9.226` dòng) + sinh bù `7` nhóm thiếu/ca `SAI` -> dữ liệu R3 (`#3131`); rà lỗi MCP (`#3143..#3151`) & `#3080` (`#3161`). | `mac-agy`, `gpu-nha-agy`, `QT` (`.131`) |
| **`P2` (CF & `.120`)** | Vận hành `5` Đạo CF / Đạo 6 (`#3122/#3133/#3157`), bóng `HS_BONG_TRI_THUC_E_A` (xét `22/12`), nâng bản `.120` (`#3119`, hạn `25/12`) & `#3127` (`#3158/#3166`). | `QT` (`.120`/`.131`), `5060-agy`, `claude` |
| **`P3` & `P4`** | Giữ cổng vách đá `31/12/2026` (`#3058/#3064`); mở rộng dữ liệu `PLHQ` + nạp có chọn lọc (`#3123/#3125/#3126`); đóng băng `146` lô Hàng B. | `PLHQ`, `mac-agy`, `La Hán × NLM` |

> Lịch sử trước `08/12/2026`: [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).
