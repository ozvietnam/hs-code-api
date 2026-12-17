# Bàn Giao Ca Sống — `hs-code-api` (`17/12/2026`)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `origin/main` (`6434ea9a8`, `17/12/2026`)

- **Đã gộp sau `13/12`:** `#3164` (`oz-wiki-plhq` tải `dist` 17 tệp lược đồ `1.10.0`), `#3169/#3171` (đồng bộ sổ văn bản `16–17/12`), `#3170` (`G14 --xac-nhan-lech-chuong`), `#3122/#3160` (5 Đạo Cloudflare Đạo 2+4 & `--do-cpu`/`--tep-goi`), `#3144/#3152` (bảng trạng thái & rủi ro duy nhất), `#3145/#3149` (ECUS giữ dữ kiện phân biệt), `#3138` (lớp chính sách CAS NĐ 24/26/2026), `#3141` (khung KTCN NĐ 37/2026 + 113 văn bản), `#3120/#3130` (`#3116` chặng cuối). Móng v2 (`69e9b0bf9`) vẫn giữ trọn `97/97` `luat-goc`, `96/96` `chot`/`nguong`/`liet-ke`.
- **Rổ việc `.131` (`ADR-0043`):** `#7` (`gemma4:31b`, `9.226` dòng Phần A `#3099`, `47/50`) & `#8` (`qwen3.5:9b`, `1.692` ca `#3057`) đã `XONG`; **đã đăng ký & QT duyệt `#30`** (`3099-cham-cheo-qwen4-9226`, `72g qwen4:35b-a3b`, `khungGio` trống, `~280` phút) chấm chéo khác họ toàn bộ `9.226` dòng (ưu tiên `1.499` `DE_NHAM` trước).

## 2. `PR` đang mở & chờ xử lý (`10` PR, `43` Issue mở)

| Nhóm việc | PR đang chờ | Trạng thái |
|---|---|---|
| `#3057` Lô 1 (`16g`) & ghép chuỗi | **`#3159`**, **`#3163`** (`OZ_GPU_KEY` + `--tong-tu-jsonl`), **`#3161`** (`#3080`) | Đã sửa phản biện `#3159`/`#3163`, chờ CI + gộp để chạy `3057-lo-1-g14` |
| `#3099` dữ liệu R3 (`#3131`) | **`#3162`** (bộ sinh GPU), **`#3167`** (`CAY_BIEU`), **`#3168`** (`hoiMoBuoc0`), **`#3172`** (`cham-cheo qwen4`) | Đã kiểm toán `ĐẠT`; `#3172` nối `#30` trên `.131` |
| `#3127` trích thông số & `CI` | **`#3158`** (`T1`), **`#3166`** (`T2` đã dời nạp muộn `require`), **`#3165`** (`claude` `plhq-pipefail`) | `#3165` đỏ `lan-duyet` (thư mục `plhq-sync`), chờ chủ thẻ |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4`)

- **`#30` & `#3099` / `#3131`:** Chạy xong `#30` (`9.226` dòng), lọc `--tep-cham-cheo` qua `kiem-va-rap-phan-a-3099.mjs`, rồi sinh bù `7` nhóm thiếu Đợt 2 + các dòng `SAI/MO_HO` trước khi nạp tập dạy R3 `50/50`.
- **`#3057` (`16g`):** Sau khi `#3159` & `#3163` gộp vào `main`, đăng ký ngay `3057-lo-1-g14-xac-nhan-lech-chuong` (`qwen3.5:9b`, `1.692` ca, `~160` phút, bỏ khoá đêm).
- **`P1–P4` / `.120`:** Theo dõi bóng `5` Đạo CF (`#3133`), `HS_BONG_TRI_THUC_E_A` (hạn `22/12`), nâng bản `.120` (`#3119`, hạn `25/12`), `MCP` (`#3143..#3151`) và vách đá thuế `31/12/2026` (`#3058/#3064`).
