# Lộ Trình Điều Phối & Kế Hoạch 5 Tầng Nguồn Lực `hs-code-api`

> **Luật giữ kho nhẹ:** `docs/roadmap.md` `<= 80` dòng (`< 8 KB`), `docs/activeContext.md` `<= 60` dòng (`< 6 KB`). Lịch sử cũ xem [`lich-su/roadmap-chi-tiet-2026-12-07.md`](lich-su/roadmap-chi-tiet-2026-12-07.md).

## 1. Bất biến & Chuẩn việc GPU `.131` ([ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md), [ADR-0016](decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md))

- **Đo & L1:** Báo `X/Y` theo `2/4/6/8` số, `0` ký tự phần trăm; đổi hành vi LLM đi sau cờ `TẮT`, đo bóng trên `Cổng thật`. Từ điển chuẩn chỉ đúc sau `Bước 0 + Phễu 7 kênh -> Đi bậc -> kiemVet`; khóa `146` lô Hàng B, hậu kiểm ERP `#2882/#2919` dùng tất định `0` GPU.
- **Chuẩn việc `.131` từ `#68+` (CEO `17/12`):** Giữ nguyên `#30` (`72g`) & `#67` (`16g`) đang `CHO_CHAY`. Mọi việc mới bắt buộc qua cổng kiểm: `--vao` có `id`, `--ket-qua` ghi nối `flush()`, `--mo-ta-ceo` đời thường `20–220` ký tự (cấm tên mô hình, lệnh, tệp, mã cờ, phần cứng), qua cổng `.131:11439` (`72g`) / `.131:11437` (`16g`), `num_predict >= 4096` (`gemma4:31b`), `repeat_penalty: 1.1` (`qwen3.5:9b`), thử ngắt `180s`, chờ `429/503 Retry-After`, có cổng tự chấm cuối lệnh và đạt `0` rò PII (`Luật 91`).

## 2. Móng đã khóa trên `origin/main` (`892363615`, `17/12/2026`)

| Mảng | Độ phủ đã kiểm máy trên `main` |
|---|---|
| **Móng v2 & Đồ thị** | Trọn `97/97` `luat-goc` (`3.613` nút), `96/96` `chot`/`nguong`/`liet-ke`, `11.414/11.414` dòng `8` số (`#1966..#1968`, `#2739/#2979`, `#2741/#2992`, `#2748/#2984`, `#2586/#2985`, `#1822` `171/171` cạnh). `#2404` giữ `mong-cho`. |
| **Ghép chuỗi & Pháp lý** | G10–G14 (`#3170`), `ADR-0043` (`#3163`), `#3116` (`#3120..#3130`), `#3114/#3115`, `#3144/#3152`, `#3145/#3149`; `oz-wiki-plhq 1.10.0` (`#3164..#3171`), KTCN NĐ `37/2026` (`#3141`), CAS NĐ `24/26/2026` (`#3138`), `5` Đạo CF Đạo 2+4 (`#3132..#3160`). |

## 3. Kế Hoạch Phát Triển Theo 5 Tầng Nguồn Lực Công Ty (17/12/2026 -> 01/01/2027)

| Tầng & Tài nguyên | Việc thật của `hs-code-api` được giao vào tầng | Rào an toàn & Ngưỡng nghiệm thu |
|---|---|---|
| **Tầng 1: GPU Nhà `72g`** (`.131:11439`, `--chi-dem` / `RANH`, `0đ`) | Chạy xong `#30` (`9.226` Phần A `#3099`); việc `#68+`: sinh bù `7` nhóm thiếu + sửa dòng `SAI/MO_HO` (`#3099/#3131`), chấm chéo `351` ca lệch `#3057`, thử đọc tài liệu khách `20` tệp / `120` câu kiểu NotebookLM (`#3005`) và long-tail `#365`. | Chỉ dữ liệu sạch `Luật 91`; `gemma4:31b` bắt buộc `num_predict >= 4096`; đạt `50/50` giám khảo khác họ trước khi dạy R3. |
| **Tầng 2: GPU `16g` & `5060` rời** (`.131:11437` `24/7`, `5060-agy`, `0đ`) | Chạy xong `#67` (`1.692` ca `G14`); việc `#68+`: đo kênh nhúng `768d` (`#3112`: `bge-m3`, `nomic`, `qwen3-emb`), đo cửa `S8` trên `611` ca `4->6` (`#3054`) & `557` ca `B0->4` (`#3056`), huấn luyện QLoRA `qwen3.5:9b` (`#3099`); `5060-agy` xử lý bộ trích `CAS`/`T4` (`#3127`). | `qwen3.5:9b` bắt buộc `repeat_penalty: 1.1`; luôn kèm `--vao` và cổng tự chấm cuối lệnh; không chạy việc nặng chèn `72g`. |
| **Tầng 3: Cổng `9Router`** (`.125:20128`: `oz-lon`, `oz-nhe`, `oz-free-zdr`, `MiniMax`) | Đo hồi quy trên `thu-sach-hai-phan` công khai qua `oz-lon`/`oz-free-zdr`; theo dõi bóng `HS_BONG_TRI_THUC_E_A` (hạn `22/12`), nâng bản `.120` mở đường gọi mô hình tại nhà (`#3119`, hạn `25/12`). | Cấm tuyệt đối đưa tờ khai/PII khách ra mây free (`withPrivateData()`); giữ `MiniMax` dư tối thiểu `1/5` tuần cho khách thật. |
| **Tầng 4: Đội Thợ `0-Ultra-Token`** (`OpenCode`, `AI Studio`, `NotebookLM`, `CF`) | `OpenCode` (ZDR / `--public-open-data`): viết test hồi quy MCP (`#3143/#3146/#3148/#3151`), đơn vị `#3127` T1/T3, vách đá thuế `31/12/2026` (`#3058/#3064`). `AI Studio` (`4x4 <=100` lô): từ điển đồng nghĩa sàn công khai (`#3123` B0–B5). `10 Tab NotebookLM`: bóc văn bản/tiền lệ khó (`#243`, `#105`, `#1475`). `CF 5-Đảo + Đạo 6`: `#3133/#3157/#3122` (`#2962`). | Khóa kép `Luật 91`, `kiem.mjs --tu-thu`, thu hoạch chép đè có `oz-pr-auditor`; Đạo 6 CF đạt `1.692/1.692` trên `thu-sach-hai-phan`. |
| **Tầng 5: `Antigravity Ultra` Đa Túi** (tỉ lệ `10 - 80 - 10`) | `10` đầu: thiết kế khế ước, khóa test TDD & cờ `L1` (`#3080/#3161`, `#2956..#2958`, `#2700`, `#2404`). `80` giữa: đẩy cho Tầng 1–4. `10` cuối: kiểm toán độc lập `oz-pr-auditor`, đếm bằng `dem-ca-test.mjs` và đo `Cổng thật`. | Cấm tự gộp PR, cấm chạy `npm test` `26` phút trên Mac; ưu tiên `tra-tho` và bảo vệ `main` xanh sạch. |
