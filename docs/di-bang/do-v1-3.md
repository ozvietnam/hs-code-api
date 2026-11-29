# Báo cáo đo đi bảng V1.3 — Khóa cửa nhóm vế 1 và đánh giá nguyên tử `phanTu` M-84b (Thẻ M-83)

- **Ngày đo:** 2026-11-29
- **Phạm vi dữ liệu nạp:** 5 chương đã gộp (`39, 40, 84, 85, 94`) từ `data/ho-so-ma/doc-mot-lan/` và `data/ho-so-ma/nguong/` (chỉ đọc; không sửa `api/`, `lib/`, `data/`).
- **Lớp dẫn đường M-84 + M-84b:** `data/ho-so-ma/lop-di-bang (39,40,84,85,94)` (số điều kiện có tách phần tử nguyên tử `phanTu` nạp vào kho: **398**).
- **Hai nâng cấp ở V1.3:** (1) áp luật bằng chứng V1.2 cho **mọi điều kiện vế 1 trở lên kể cả câu cửa nhóm 4 số**; (2) với điều kiện có `phanTu: [{cau, trich}]` từ M-84b, máy tách hỏi từng phần tử nguyên tử và chỉ chấp nhận `CO` khi **mọi** phần tử đều `CO` kèm bằng chứng riêng.
- **Quy tắc đo lại (luật đo):** chỉ đo lại đúng **2 ca còn sai ở V1.2** (`4016-10`, `9405-A25`) hợp **toàn bộ 72 ca `RE_NHANH`** (= **73 ca vàng duy nhất**).
- **Các mô hình thực chạy (xác minh `actualModel`):**
  - `gemini-4-argon-high` -> mô hình thực chạy: **`gemini-4-argon-high`**

## 1. Đo lại 2 ca vàng còn sai ở V1.2 (PR `#2531`)

- **Nền V1.2 (`gemini-4-argon-high`):** **dùng 2 lần thì 2 lần sai** (`4016-10` ở cửa `40.08` và `9405-A25` bị `LOAI_CUA_NHOM` ở cửa `94.05`).
- **V1.3 `gemini-4-argon-high`:** **dùng 2 lần thì 0 lần sai** (đúng ngay 0 lần; hỏi lại khách 2 lần, trung bình 10,0 câu mỗi ca dừng; tốc độ trung bình 24,1 giây mỗi ca; cổng bằng chứng chặn: 10 lần; điều kiện tách `phanTu` kích hoạt: 8 lượt).

| Mã ca | Loại | Kỳ vọng | V1.2 Argon | `gemini-4-argon-high` (V1.3) |
|---|---|---|---|---|
| 4016-10 | VE_DONG | 40169930 | SAI (CO ghép ở cửa 40.08:8102/:8103) | **HOI_LAI** — Hỏi lại mức 0 (bieu:4016, bieu:4008, bieu:4007, 10 câu) — Hàng hóa có ở mức chưa cắt hoặc mới chỉ cắt đơn giản thành hìn… |
| 9405-A25 | RE_NHANH | RE_NHANH | SAI (LOAI_CUA_NHOM ở cửa 94.05) | **HOI_LAI** — Hỏi lại mức 0 (bieu:9405, bieu:8421, 10 câu) — Hàng hóa có phải là đèn (luminaires) hoặc bộ đèn (kể cả đèn pha và đèn rọ… |

## 2. Phép kiểm âm — Toàn bộ 72 ca `RE_NHANH` (đối chiếu V1.2 vs V1.3)

- **Nền V1.2 (`gemini-4-argon-high`):** **dùng 72 lần thì 1 lần sai** (hỏi lại 71 lần, trung bình **5,1 câu**; tốc độ 26,2 giây mỗi ca; cổng bằng chứng chặn: **212 lần**).
- **V1.3 `gemini-4-argon-high`:** **dùng 72 lần thì 0 lần sai** (hỏi lại khách đúng chuẩn 72 lần, trung bình **10,4 câu** mỗi ca dừng — chênh lệch so với V1.2: **+5,3 câu**; dừng mức 0: 68, mức 4 số: 3, mức 6 số: 1; tốc độ trung bình 25,0 giây mỗi ca; cổng bằng chứng chặn: **472 lần**; điều kiện tách `phanTu` kích hoạt: **190 lượt**).

| Mô hình thực chạy | Nhóm vàng | Số ca `RE_NHANH` | Hỏi lại đúng chuẩn (TB câu) | Ra mã sai | Giây mỗi ca | Chặn BC | Tách `phanTu` |
|---|---|---:|---|---:|---:|---:|---:|
| `gemini-4-argon-high` | 39.26 | 16 | 16 (8,1 câu) | 0 | 26,7 | 78 | 26 |
| `gemini-4-argon-high` | 40.16 | 12 | 12 (9,5 câu) | 0 | 25,8 | 50 | 91 |
| `gemini-4-argon-high` | 85.16 | 16 | 16 (6,6 câu) | 0 | 25,9 | 83 | 24 |
| `gemini-4-argon-high` | 94.05 | 28 | 28 (14,3 câu) | 0 | 23,3 | 261 | 49 |

## 3. Tổng hợp 73 ca vàng đo lại và chi tiết mọi ca còn sai

- **`gemini-4-argon-high` (trên 73 ca vàng đo lại):** **dùng 73 lần thì 0 lần sai** (đúng ngay 0 lần; hỏi lại khách 73 lần, trung bình **10,4 câu** mỗi ca; tốc độ trung bình 25,1 giây mỗi ca; gốc sai: dữ liệu = **0** · người trả lời = **0** · máy = **0**).

**Đạt đích sai bằng 0 trên toàn bộ 73 ca vàng đo lại V1.3 (0 ca sai).**

*(Kiểm chứng hậu kiểm toán vòng 1: sau khi vá 3 lỗi `dkCon` định tính `kieu:"SO"`, `idGoc`/`cumCha` và `taoCacMucCauHoi` tại nhánh `RE_NHANH`/`con0`, chạy đối chiếu lại toàn bộ 73 ca trên cùng bộ câu trả lời sạch giữ nguyên 73/73 `HOI_LAI`, `0` ca sai, `10,4` câu trung bình, `0` ca bị bác sai `BANG_CHUNG_NGUONG_THIEU_SO` trên phần tử định tính; bảng trên giữ nguyên số giây thực đo chưa có đệm `25,1` giây mỗi ca.)*
