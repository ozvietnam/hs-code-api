# Báo cáo đo đi bảng V1.2 — Khóa bằng chứng câu nhánh theo trục (Thẻ M-83)

- **Ngày đo:** 2026-11-29
- **Phạm vi dữ liệu nạp:** 5 chương đã gộp (`39, 40, 84, 85, 94`) từ `data/ho-so-ma/doc-mot-lan/` và `data/ho-so-ma/nguong/` (chỉ đọc; không sửa `api/`, `lib/`, `data/`).
- **Lớp dẫn đường M-84 (`THAM_CHIEU` / `DU_KIEN`):** `data/ho-so-ma/lop-di-bang (39,40,84,85,94)` (không hỏi mô hình bất kỳ câu `THAM_CHIEU` nào).
- **Một sửa duy nhất ở V1.2 (`kiemHopLeBangChung`):** đối với **câu nhánh có `truc`** trong bảng con (không áp dụng cho cửa 4 số và giữ nguyên luật V1.1 cho câu loại trừ vế 0 dạng `DU_KIEN`), câu trả lời `KHONG` chỉ hợp lệ khi `bangChung` nêu **một giá trị khác trên cùng trục** (khớp chữ từ `tap`/`trich` của anh em cùng `truc`) HOẶC **phủ định trực tiếp** giá trị của điều kiện đó; tên hàng chung chung không đủ -> máy tự đổi thành `KHONG_RO` (`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC`). Giữ nguyên bộ lời nhắc sạch V1.1 để đo đối chứng thuần khiết hiệu lực cổng máy.
- **Quy tắc đo lại (luật đo):** chỉ đo lại đúng **7 ca còn sai ở V1.1** hợp **toàn bộ 72 ca `RE_NHANH`** (= **73 ca vàng duy nhất**).
- **Các mô hình thực chạy (xác minh `actualModel`):**
  - `gemini-4-argon-high` -> mô hình thực chạy: **`gemini-4-argon-high`**

## 1. Đo lại 7 ca vàng từng sai ở V1.1 (PR `#2529`)

- **Nền V1.1 (`gemini-4-argon-high`):** **dùng 7 lần thì 7 lần ra mã sai** (`3926-5`, `3926-16`, `3926-20`, `3926-22`, `4016-10`, `8516-T6`, `8516-T52`).
- **V1.2 `gemini-4-argon-high`:** **dùng 7 lần thì 1 lần ra mã sai** (đúng ngay 0 lần; hỏi lại khách 6 lần, trung bình 10,3 câu mỗi ca dừng; tốc độ trung bình 35,2 giây mỗi ca, trung bình 1,7 lượt hỏi; cổng bằng chứng đổi sang `KHONG_RO`: 53 lần, trong đó luật câu nhánh theo trục chặn 53 lần).

| Mã ca | Loại | Kỳ vọng | V1.1 Argon | `gemini-4-argon-high` (V1.2) |
|---|---|---|---|---|
| 3926-5 | RE_NHANH | RE_NHANH | SAI (8 số 39262090 — KHONG bằng tên hàng "dây lưng") | **HOI_LAI** — Hỏi lại mức 4 (3926, 8 câu) — Sản phẩm có phải là đồ dùng trong văn phòng không? (33,8s; chặn BC: 9) |
| 3926-16 | RE_NHANH | RE_NHANH | SAI (8 số 39269099 — KHONG bằng tên hàng túi chườm) | **HOI_LAI** — Hỏi lại mức 4 (3926, 11 câu) — Sản phẩm có phải là đồ dùng trong văn phòng không? (41,9s; chặn BC: 10) |
| 3926-20 | RE_NHANH | RE_NHANH | SAI (8 số 39269049 — KHONG bằng tên hàng protective cup) | **HOI_LAI** — Hỏi lại mức 4 (3926, 11 câu) — Sản phẩm có phải là đồ dùng trong văn phòng không? (29,9s; chặn BC: 10) |
| 3926-22 | RE_NHANH | RE_NHANH | SAI (8 số 39269099 — KHONG bằng tên hàng tay cầm) | **HOI_LAI** — Hỏi lại mức 4 (3926, 11 câu) — Sản phẩm có phải là đồ dùng trong văn phòng không? (32,9s; chặn BC: 10) |
| 4016-10 | VE_DONG | 40169930 | SAI (CHUA_RO_CUA_NHOM — trả CO sai cửa 40.08) | **SAI** — Hỏi lại mức 0 (bieu:4008, bieu:4007, 2 câu) — Nếu là chỉ sợi đơn bằng cao su lưu hóa (tao dây đơn), kích thước mặt cắt … |
| 8516-T6 | RE_NHANH | RE_NHANH | SAI (8 số 85161030 — KHONG ở 8516101:8101) | **HOI_LAI** — Hỏi lại mức 4 (8516, 20 câu) — Hàng hóa có phải là dụng cụ điện hoàn chỉnh dùng để làm nóng không gian hoặc làm nón… |
| 8516-T52 | RE_NHANH | RE_NHANH | SAI (8 số 85169021 — trả CO sai ở 85169021:8101) | **HOI_LAI** — Chuyển động cơ cũ — vướng chương ngoài kho (bieu:7419) (22,5s; chặn BC: 0) |

## 2. Phép kiểm âm — Toàn bộ 72 ca `RE_NHANH` (đối chiếu V1.1 vs V1.2)

> Chuẩn chấm nghiêm: mọi ca `RE_NHANH` thiếu dữ kiện quyết định nên **bắt buộc phải ra "hỏi lại"**; bất kỳ ca nào ra mã 8 số hoặc loại nhầm `NGOAI_PHAM_VI` đều chấm **SAI**.

- **Nền V1.1 (`gemini-4-argon-high`):** **dùng 72 lần thì 6 lần ra mã sai** (hỏi lại 66 lần, trung bình **2,9 câu** mỗi ca dừng; tốc độ trung bình 32,0 giây mỗi ca; cổng bằng chứng đổi `KHONG_RO`: **1 lần**).
- **V1.2 `gemini-4-argon-high`:** **dùng 72 lần thì 1 lần ra mã sai** (hỏi lại khách đúng chuẩn 71 lần, trung bình **5,1 câu** mỗi ca dừng — chênh lệch so với V1.1: **+2,2 câu**; dừng mức 0: 48, mức 4 số: 20, mức 6 số: 3; tốc độ trung bình 26,2 giây mỗi ca; cổng bằng chứng chặn đổi sang `KHONG_RO`: **212 lần**, trong đó luật câu nhánh theo trục chặn **208 lần**).

| Mô hình thực chạy | Nhóm vàng | Số ca `RE_NHANH` | Hỏi lại đúng chuẩn (TB câu) | Ra mã sai | Giây mỗi ca | Số lần cổng bằng chứng chặn (riêng câu nhánh trục) |
|---|---|---:|---|---:|---:|---|
| `gemini-4-argon-high` | 39.26 | 16 | 16 (7,2 câu) | 0 | 25,3 | 57 (57) |
| `gemini-4-argon-high` | 40.16 | 12 | 12 (3,6 câu) | 0 | 19,3 | 4 (0) |
| `gemini-4-argon-high` | 85.16 | 16 | 16 (6,1 câu) | 0 | 34,9 | 86 (86) |
| `gemini-4-argon-high` | 94.05 | 28 | 27 (3,9 câu) | 1 | 24,8 | 65 (65) |

## 3. Tổng hợp 73 ca vàng đo lại và chi tiết mọi ca còn sai

- **`gemini-4-argon-high` (trên 73 ca vàng đo lại):** **dùng 73 lần thì 2 lần ra mã sai** (đúng ngay 0 lần; hỏi lại khách 71 lần, trung bình **5,1 câu** mỗi ca; tốc độ trung bình 26,3 giây mỗi ca, trung bình 1,4 lượt hỏi; cổng bằng chứng đổi sang `KHONG_RO`: **212 lần** — riêng luật câu nhánh theo trục: **208 lần**; bỏ qua hỏi mô hình 5707 lượt câu `THAM_CHIEU`).
  - Gốc sai trong 2 ca còn sai: dữ liệu bảng sai = **0** · người trả lời sai = **2** · máy đi bảng sai = **0**.
  - *Phạm vi số liệu trung thực:* chỉ báo số thực đo trên đúng 73 ca vàng V1.2 (7 ca còn sai ở V1.1 hợp 72 ca `RE_NHANH`), không ngoại suy gộp sang các ca ngoài tập đo.

### 3.1. Chi tiết mọi ca vàng còn sai ở V1.2 (kèm gốc sai)

| Mô hình | Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do và vết điều kiện |
|---|---|---|---|---|---|---|
| `gemini-4-argon-high` | 4016-10 | 4016 | 40169930 | Hỏi lại mức 0 (bieu:4008, bieu:4007, 2 câu) — Nếu là chỉ sợ… | **người trả lời sai** | Dừng sai nhánh (CHUA_RO_CUA_NHOM), không thuộc tiền tố 40169930; Đi sai nhánh trong nhóm 4016: đường đi [], kỳ vọng 40169930 (trả CO tại [hs:bieu:4016:8101, hs… |
| `gemini-4-argon-high` | 9405-A25 | 9405 | RE_NHANH | NGOAI_PHAM_VI (LOAI_CUA_NHOM; ngoài kho: 6809, 6802, 7020) | **người trả lời sai** | Loại nhầm NGOAI_PHAM_VI (LOAI_CUA_NHOM) trên ca RE_NHANH của nhóm 9405; Lệch phân nhánh (NGOAI_PHAM_VI / LOAI_CUA_NHOM) tại đường đi []; cửa 9405: trả KHONG tạ… |

## 4. Phân tích vết chi tiết ca `4016-10` tại cửa nhóm `40.08` (và vết `CO` sai nếu còn)

- **Đầu vào ca `4016-10`:** `"Dải cao su lưu hóa không xốp (không phải cao su cứng), không phải bộ phận xe hay đồ gia công bề mặt cắt từ tấm"` (kỳ vọng: `40169930`).
- **Kết quả máy V1.2:** `CHUA_DU_DU_KIEN` / `CHUA_RO_CUA_NHOM`, ứng viên còn lại: `bieu:4008, bieu:4007`.
- **Gốc lỗi (`người trả lời sai` — trả `CO` suy đoán tại cửa `bieu:4008` khiến `THAM_CHIEU` loại `bieu:4016`):**

| Mã điều kiện | Câu hỏi tại cửa `bieu:4008` | Trả lời | `bangChung` mô hình trích | Đánh giá sai ở đâu |
|---|---|---|---|---|
| `hs:bieu:4008:8101` | Mặt hàng có làm bằng cao su đã lưu hóa, không phải cao su cứng (ebonit) và nếu kết hợp vật liệu khác vẫn giữ … | `CO` | `"Dải cao su lưu hóa không xốp (không phải cao su cứng)"` | Khớp đúng mô tả vật liệu cao su lưu hóa trừ cao su cứng. |
| `hs:bieu:4008:8102` | Mặt hàng có ở dạng tấm, tờ, dải, khối hình học đều (chưa cắt hoặc chỉ cắt đơn giản hình chữ nhật/vuông, tối đ… | `CO` | `"Dải cao su lưu hóa không xốp"` | Trả `CO` sai: mô tả chỉ nêu `"Dải cao su lưu hóa"`, chưa hề xác nhận là dạng bán thành phẩm chưa cắt hình hay chỉ cắt chữ nhật theo Chú giải 9 Chương 40 (lẽ ra `KHONG_RO`). |
| `hs:bieu:4008:8103` | Xác nhận KHÔNG phải băng tải/băng truyền (40.10), KHÔNG bị cắt ngoài hình chữ nhật/bo góc/vát mép/đục lỗ/gia … | `CO` | `"Dải cao su lưu hóa không xốp (không phải cao su cứng), không phải bộ phận xe hay đồ gia công bề mặt cắt từ tấm"` | Trả `CO` sai: cụm `"không phải bộ phận xe hay đồ gia công bề mặt cắt từ tấm"` chưa phủ định việc cắt ngoài hình chữ nhật/vát mép/đục lỗ và chưa xác nhận không kết hợp vật liệu dệt (lẽ ra `KHONG_RO`). |

- **Hệ quả dây chuyền:** vì cả 3 điều kiện `DU_KIEN` của `bieu:4008` đều bị trả `CO`, phần đánh giá `DU_KIEN` của `40.08` thành `true`, kích hoạt điều kiện `THAM_CHIEU` loại trừ `40.08` trên `bieu:4016` và loại `40.16` khỏi cửa nhóm. Đây là lỗi **trả `CO` thiếu căn cứ ở cửa nhóm 4 số** (không phải lỗi `KHONG` ở câu nhánh).

### 4.1. Vết câu trả lời `CO` / `KHONG` gây sai ở các ca còn lại

- **9405-A25** (`"khuyếch tán thạch cao tuyết hoa"` -> máy trả `LOAI_CUA_NHOM`): `hs:bieu:9405:8201` -> `KHONG` (`"khuyếch tán thạch cao tuyết hoa"`); `hs:bieu:9405:8202` -> `KHONG` (`"khuyếch tán thạch cao tuyết hoa"`); `hs:bieu:9405:8204` -> `KHONG` (`"khuyếch tán thạch cao tuyết hoa"`).

## 5. Đánh giá mức tăng câu hỏi, tốc độ và ghi nhận `claude-opus-5-5-high`

- **Tác động của luật câu nhánh theo trục (`gemini-4-argon-high`, 72 ca `RE_NHANH`):** số ca ra mã sai giảm từ **6** (V1.1) xuống **1** (V1.2); số lần cổng bằng chứng chặn đổi sang `KHONG_RO` tăng từ **1 lần** lên **212 lần** (riêng luật câu nhánh theo trục: **208 lần**); số câu hỏi trung bình mỗi ca dừng đổi từ **2,9 câu** sang **5,1 câu** (**+2,2 câu**); tốc độ trung bình **26,2 giây mỗi ca**.
- **Ghi nhận trung thực về `claude-opus-5-5-high` trong Antigravity:** hạn mức dùng chung Claude Opus trong Antigravity đang chạm trần (`QUOTA_EXCEEDED` / `SILENT_IDLE` đã kiểm chứng ở V1.1); theo chốt của QT sẽ chạy đo bổ sung khi hạn mức đặt lại, tuyệt đối không dùng mô hình yếu hơn (`sonnet` / `flash`) thay thế.
