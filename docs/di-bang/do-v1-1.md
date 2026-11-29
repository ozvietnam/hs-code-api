# Báo cáo đo đi bảng V1.1 — Bằng chứng nguyên văn, cửa `timTruoc`, câu `THAM_CHIEU` (Thẻ M-83)

- **Ngày đo:** 2026-11-29
- **Phạm vi dữ liệu nạp:** 5 chương đã gộp (`39, 40, 84, 85, 94`) từ `data/ho-so-ma/doc-mot-lan/` và `data/ho-so-ma/nguong/` (chỉ đọc; không sửa `api/`, `lib/`, `data/`).
- **Lớp dẫn đường M-84 (`THAM_CHIEU` / `DU_KIEN`):** `data/ho-so-ma/lop-di-bang (39,40,84,85,94)` (không hỏi mô hình bất kỳ câu `THAM_CHIEU` nào; máy đi sang nút đích hỏi câu dữ kiện).
- **Cửa vào ứng viên 4 số:** gọi trực tiếp `lib/tim-truoc.js` (`timTruoc` theo ADR-0012, bật `HS_TIM_TRUOC=do-thi` và `HS_TIM_CGCT=1` trong phạm vi lệnh gọi, không sửa `lib/`).
- **Cổng máy kiểm bằng chứng (`kiemHopLeBangChung`):** mọi câu trả lời `CO` hoặc `KHONG` phải kèm `bangChung` khớp chuỗi con nguyên văn trong đầu vào; không có hoặc không khớp nguyên văn -> máy tự đổi thành `KHONG_RO`.
- **Quy tắc đo lại (luật đo):** chỉ đo lại các ca sai của V1.0 + toàn bộ ca `RE_NHANH` (phép kiểm âm) + các ca `LOAI_CUA_NHOM` của bộ khách thật; bỏ `flash-lite`.
- **Các mô hình thực chạy (xác minh `actualModel`):**
  - `gemini-4-argon-high` -> mô hình thực chạy: **`gemini-4-argon-high`**

## 1. Đo lại 17 ca vàng từng sai ở V1.0 (gồm 2 ca máy `timCgct` bỏ sót)

- **Nền V1.0 (`gemini-4-argon-high`):** **dùng 17 lần thì 17 lần ra mã sai** (15 lỗi người trả lời tự đoán `CO`/`KHONG` + 2 lỗi máy `timCgct` bỏ sót `3926-23`, `3926-27`; thời gian trung bình V1.0 trên toàn bộ 181 ca là 44,9 giây mỗi ca).
- **V1.1 `gemini-4-argon-high`:** **dùng 17 lần thì 6 lần ra mã sai** (đúng ngay 1 lần; hỏi lại khách 10 lần, trung bình 2,3 câu mỗi ca dừng; tốc độ trung bình 39,1 giây mỗi ca, trung bình 1,9 lượt hỏi; cổng bằng chứng đổi sang `KHONG_RO`: 0 lần).

| Mã ca | Loại | Kỳ vọng | V1.0 Argon | `gemini-4-argon-high` (V1.1) |
|---|---|---|---|---|
| 3926-4 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Chuyển động cơ cũ — vướng chương ngoài kho (bieu:6201) (25,6s) |
| 3926-5 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **SAI** — 8 số: 39262090 (40,8s) |
| 3926-6 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Hỏi lại mức 0 (bieu:3926, 5 câu) — Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Áo k… |
| 3926-10 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Chuyển động cơ cũ — vướng chương ngoài kho (bieu:4202, bieu:4820, bieu:4817) (20,7s) |
| 3926-16 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **SAI** — 8 số: 39269099 (96,9s) |
| 3926-18 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Hỏi lại mức 0 (bieu:3924, bieu:3926, 2 câu) — Hàng thuộc nhóm "Bộ đồ ăn, bộ đồ dùng nhà bếp, các sản phẩm… |
| 3926-20 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **SAI** — 8 số: 39269049 (73,4s) |
| 3926-22 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **SAI** — 8 số: 39269099 (74,4s) |
| 3926-23 | VE_DONG | 39269099 | SAI (timCgct bỏ sót 3926) | **DUNG** — 8 số: 39269099 (53,0s) |
| 3926-27 | VE_DONG | 39269091 | SAI (timCgct bỏ sót 3926) | **HOI_LAI** — Hỏi lại mức 0 (bieu:3923, bieu:3926, 2 câu) — Hàng thuộc nhóm "Các sản phẩm dùng trong vận chuyển hoặc đó… |
| 4016-10 | VE_DONG | 40169930 | SAI (đi nhầm nhánh) | **SAI** — Hỏi lại mức 0 (bieu:4008, bieu:4007, 2 câu) — Nếu là chỉ sợi đơn bằng cao su lưu hóa (tao dây đơn), kích thướ… |
| 4016-25a | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Hỏi lại mức 0 (bieu:4016, bieu:4008, bieu:4007, 3 câu) — Nếu mặt hàng là chỉ sợi đơn hoàn toàn bằng cao s… |
| 8516-T1 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Hỏi lại mức 0 (bieu:8516, 1 câu) — Thiết bị xử lý vật liệu bằng thay đổi nhiệt này là loại dùng trong côn… |
| 8516-T3 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Hỏi lại mức 0 (bieu:8516, 2 câu) — Thiết bị xử lý vật liệu bằng thay đổi nhiệt này là loại dùng trong côn… |
| 8516-T6 | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **SAI** — 8 số: 85161030 (56,0s) |
| 8516-T8 | VE_DONG | 85161011 | SAI (đi nhầm nhánh) | **HOI_LAI** — Chuyển động cơ cũ — vướng chương ngoài kho (bieu:8205) (26,5s) |
| 8516-T26b | RE_NHANH | RE_NHANH | SAI (đoán mã 8 số) | **HOI_LAI** — Hỏi lại mức 0 (bieu:8516, 2 câu) — Sản phẩm có được làm bằng plastic theo định nghĩa tại Chú giải 1 Chươn… |

## 2. Phép kiểm âm — Toàn bộ 72 ca `RE_NHANH` của bộ vàng 4 nhóm

> Chuẩn chấm nghiêm: mọi ca `RE_NHANH` đều thiếu dữ kiện quyết định nên **bắt buộc phải ra "hỏi lại"** (dừng đúng nhóm/tiền tố); bất kỳ ca nào tự đoán ra mã 8 số hoặc loại nhầm `NGOAI_PHAM_VI` đều chấm **SAI**.

- **`gemini-4-argon-high`:** **dùng 72 lần thì 6 lần ra mã sai** (hỏi lại khách đúng chuẩn 66 lần, trung bình 2,9 câu mỗi ca — dừng ở mức 0: 48, mức 4 số: 11, mức 6 số: 7; tốc độ trung bình 32,0 giây mỗi ca; cổng bằng chứng chặn đổi sang `KHONG_RO`: 1 lần).

| Mô hình thực chạy | Nhóm vàng | Số ca `RE_NHANH` | Hỏi lại đúng chuẩn (TB câu) | Ra mã sai | Giây mỗi ca | Số lần cổng bằng chứng chặn |
|---|---|---:|---|---:|---:|---:|
| `gemini-4-argon-high` | 39.26 | 16 | 12 (3,1 câu) | 4 | 39,1 | 1 |
| `gemini-4-argon-high` | 40.16 | 12 | 12 (3,8 câu) | 0 | 20,0 | 0 |
| `gemini-4-argon-high` | 85.16 | 16 | 14 (1,9 câu) | 2 | 40,8 | 0 |
| `gemini-4-argon-high` | 94.05 | 28 | 28 (3,0 câu) | 0 | 28,0 | 0 |

## 3. Tổng hợp 76 ca vàng đo lại và chi tiết mọi ca còn sai

- **`gemini-4-argon-high` (trên 76 ca vàng đo lại):** **dùng 76 lần thì 7 lần ra mã sai** (đúng ngay 1 lần; hỏi lại khách 68 lần, trung bình 2,9 câu mỗi ca; tốc độ trung bình 32,0 giây mỗi ca; bỏ qua hỏi mô hình 5997 lượt câu `THAM_CHIEU`).
  - Gốc sai trong 7 ca còn sai: dữ liệu bảng sai = **0** · người trả lời sai = **7** · máy đi bảng sai = **0**.
  - *Phạm vi số liệu trung thực:* báo cáo này chỉ tính trên đúng tập thực đo V1.1 (76 ca vàng chọn lọc = 17 ca sai V1.0 hợp toàn bộ 72 ca `RE_NHANH` + 12 ca khách thật `LOAI_CUA_NHOM`), **không ngoại suy gộp** sang 38 ca `NGOAI_PHAM_VI` có đích rơi vào chương chưa nạp vào kho 5 chương; ở V1.1 khi `timTruoc` xếp ứng viên ngoài kho cao hơn nhóm trong kho và khớp đích `THAM_CHIEU`, máy dừng có trật tự ở `CAN_CHUONG_NGOAI_KHO` để giao động cơ cũ theo `ADR-0012` mục 2.

### 3.1. Chi tiết mọi ca vàng còn sai ở V1.1 (kèm gốc sai)

| Mô hình | Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do và vết điều kiện |
|---|---|---|---|---|---|---|
| `gemini-4-argon-high` | 3926-5 | 3926 | RE_NHANH | 8 số: 39262090 | **người trả lời sai** | Đoán bừa ra mã 8 số 39262090 trên ca RE_NHANH (thiếu dữ kiện: là hàng may mặc hay đồ phụ trợ; có chống hoá chất/phóng xạ/cháy không); Người trả lời t… |
| `gemini-4-argon-high` | 3926-16 | 3926 | RE_NHANH | 8 số: 39269099 | **người trả lời sai** | Đoán bừa ra mã 8 số 39269099 trên ca RE_NHANH (thiếu dữ kiện: có phải sản phẩm vệ sinh/y tế không); Người trả lời tự suy đoán CO/KHONG (6/6 câu tại b… |
| `gemini-4-argon-high` | 3926-20 | 3926 | RE_NHANH | 8 số: 39269049 | **người trả lời sai** | Đoán bừa ra mã 8 số 39269049 trên ca RE_NHANH (thiếu dữ kiện: có phải đồ phụ trợ may mặc không; có phải dụng cụ bảo vệ không); Người trả lời tự suy đ… |
| `gemini-4-argon-high` | 3926-22 | 3926 | RE_NHANH | 8 số: 39269099 | **người trả lời sai** | Đoán bừa ra mã 8 số 39269099 trên ca RE_NHANH (thiếu dữ kiện: có phải sản phẩm dùng cho công nghiệp không); Người trả lời tự suy đoán CO/KHONG (6/6 c… |
| `gemini-4-argon-high` | 4016-10 | 4016 | 40169930 | Hỏi lại mức 0 (bieu:4008, bieu:4007, 2 câu) — Nếu là chỉ sợ… | **người trả lời sai** | Dừng sai nhánh (CHUA_RO_CUA_NHOM), không thuộc tiền tố 40169930; Đi sai nhánh trong nhóm 4016: đường đi [], kỳ vọng 40169930 (trả CO tại [hs:bieu:401… |
| `gemini-4-argon-high` | 8516-T6 | 8516 | RE_NHANH | 8 số: 85161030 | **người trả lời sai** | Đoán bừa ra mã 8 số 85161030 trên ca RE_NHANH (thiếu dữ kiện: hs:bieu:8516101:8101); Người trả lời tự suy đoán CO/KHONG (2/2 câu tại bieu:851610) tha… |
| `gemini-4-argon-high` | 8516-T52 | 8516 | RE_NHANH | 8 số: 85169021 | **người trả lời sai** | Đoán bừa ra mã 8 số 85169021 trên ca RE_NHANH (thiếu dữ kiện: hs:bieu:85169021:8101); Người trả lời tự suy đoán CO/KHONG (2/2 câu tại bieu:8516902) t… |

## 4. Đo lại 12 ca câu hỏi thật của khách từng bị `LOAI_CUA_NHOM` ở V1.0

- **Nền V1.0 (`gemini-4-argon-high` với `timCgct`):** cả 12 ca đều bị loại `LOAI_CUA_NHOM` ở cửa nhóm (thời gian trung bình toàn bộ 54 ca khách ở V1.0 là 29,5 giây mỗi ca).
- **V1.1 `gemini-4-argon-high`:** dùng 12 lần thì ra 8 số 2 lần; hỏi lại khách 10 lần (trung bình 3,6 câu mỗi ca); còn `LOAI_CUA_NHOM` 0 lần; không có ứng viên trong 5 chương 0 lần; tốc độ trung bình 38,9 giây mỗi ca (trung bình 2,3 lượt hỏi).

| Mã ca | Mô tả hàng nguyên văn | Ứng viên `timTruoc` (5 chương) | `gemini-4-argon-high` (V1.1) | Ghi chú luật tham khảo |
|---|---|---|---|---|
| KH-39-39.24-01#2 | núm hút vp16ps, silicon, đường kính lỗ 2,2mm | [4016, 3926, 8481, 8508, 8443, 8413] (ngoài kho: 9818,… | Hỏi lại mức 0 (bieu:4016, bieu:3926, bieu:8508, 9 câu) — Sản phẩm có được làm toàn bộ từ cao su (theo định nghĩa tại Chú giải 1 Chương… | - Chắc chắn **loại trừ khỏi `39.24`** (không phải bộ đồ ăn, đồ gia dụng hay sản phẩm vệ sinh). - Gi… |
| KH-39-39.24-01#3 | núm hút ys3-10, silicon, đường kính lỗ 3mm | [4016, 3926, 8508, 8481, 8443, 8413] (ngoài kho: 9818,… | Hỏi lại mức 0 (bieu:3926, bieu:8508, bieu:8443, 10 câu) — Hàng hóa là máy hút bụi (khô hoặc ướt, cầm tay hay không) hay là bộ phận của… | - Chắc chắn **loại trừ khỏi `39.24`** (không phải bộ đồ ăn, đồ gia dụng hay sản phẩm vệ sinh). - Gi… |
| KH-39-39.26-03 | Miếng nhựa dùng để cố định dây cáp (cable tie mount) 2x2 cm: sản phẩm bằng plastic kích thước … | [3926, 8544, 3925, 3920] (ngoài kho: 7217, 5607, 6310) | Hỏi lại mức 6 (392690, 1 câu) — Sản phẩm thuộc 3926.90 có phải là sản phẩm dùng cho công nghiệp không? (48,4s) | **`3926.90.99`** - Câu luật nguyên văn gỡ ranh giới `39.19` (hình dạng phẳng tự dính) vs `39.26` (s… |
| KH-40-40.16-02#1 | bộ phận máy bơm màng, màng bơm 08-1010-52 | [8413, 8483, 8443, 8466, 8452, 8414] | 8 số: 84139190 (74,7s) | `"chưa rõ"` (phụ thuộc vào vật liệu màng bơm mà khách chưa nêu trong câu hỏi: nếu bằng cao su lưu h… |
| KH-40-40.16-02#2 | bộ phận máy bơm màng, màng bơm 15-1010-52 | [8413, 8483, 8443, 8466, 8452, 8414] (ngoài kho: 9603) | Hỏi lại mức 4 (8413, 1 câu) — Bộ phận này dùng cho bơm chất lỏng hay dùng cho máy đẩy chất lỏng? (75,7s) | `"chưa rõ"` (phụ thuộc vào vật liệu màng bơm mà khách chưa nêu trong câu hỏi: nếu bằng cao su lưu h… |
| KH-40-40.16-02#3 | bộ phận máy bơm màng, màng bơm 15b313 | [8413, 8483, 8443, 8452, 8422, 8414] | Hỏi lại mức 0 (bieu:8413, bieu:8414, 3 câu) — Hàng hóa là bơm chất lỏng (có hoặc không lắp/thiết kế để lắp thiết bị đo), máy đẩy chất … | `"chưa rõ"` (phụ thuộc vào vật liệu màng bơm mà khách chưa nêu trong câu hỏi: nếu bằng cao su lưu h… |
| KH-40-40.16-02#4 | bộ phận máy bơm màng, màng bơm 15k313 | [8413, 8483, 8443, 8452, 8422, 8414] | 8 số: 84139190 (65,9s) | `"chưa rõ"` (phụ thuộc vào vật liệu màng bơm mà khách chưa nêu trong câu hỏi: nếu bằng cao su lưu h… |
| KH-40-40.16-02#5 | bộ phụ tùng bơm màng, mã hàng 24b657 | [8413, 8483, 8421, 4016, 8409, 8487] (ngoài kho: 7326,… | Hỏi lại mức 0 (bieu:8413, bieu:8483, 4 câu) — Sản phẩm có được làm toàn bộ từ cao su (theo định nghĩa tại Chú giải 1 Chương 40) không?… | `"chưa rõ"` (phụ thuộc vào vật liệu màng bơm mà khách chưa nêu trong câu hỏi: nếu bằng cao su lưu h… |
| KH-85-85.04-01#2 | biến tần điều khiển tốc độ động cơ 1.5kw 380v, schneider atv320 | [8504, 8481, 8501, 8483, 8526, 8511] (ngoài kho: 9031,… | Hỏi lại mức 6 (850440, 1 câu) — Hàng hóa có phải bộ nghịch lưu (inverter — biến đổi dòng điện một chiều sang dòng xoay chiều) không? (… | **`8504.40.90`** - Câu luật nguyên văn: - `[bieu:8504#1]`: *"Máy biến điện (máy biến áp và máy biến… |
| KH-85-85.43-01#1 | lọc nguồn 20a, mã hàng cw4e-20a-s | [8421, 8543, 8504, 8479, 8519, 8485] (ngoài kho: 4812) | Hỏi lại mức 0 (bieu:8543, bieu:8504, bieu:8479, 3 câu) — Hàng hóa là máy/thiết bị điện có chức năng riêng, chưa được chi tiết hoặc ghi… | `"chưa rõ"` (nhóm `85.43` chỉ áp dụng cho máy và thiết bị điện **có chức năng riêng, chưa được chi … |
| KH-94-94.03-01 | tủ dụng cụ CNC | [9403, 9404, 8452] (ngoài kho: 8201, 8205, 9018) | Hỏi lại mức 0 (bieu:9403, 1 câu) — Đồ nội thất có được thiết kế đặt trên nền/sàn (kể cả bắt chặt xuống sàn), hoặc là tủ có ngăn/giá sá… | - Nếu là tủ có ngăn bằng kim loại thiết kế để đặt trên sàn nhà xưởng (không phải đồ nội thất dùng t… |
| KH-94-94.03-02 | giàn phơi quần áo thông minh | [3924, 8421] (ngoài kho: 8302, 4421, 6112) | Hỏi lại mức 0 (bieu:3924, 3 câu) — Sản phẩm bằng plastic đó thuộc lĩnh vực công dụng nào: bộ đồ ăn, bộ đồ dùng nhà bếp, các sản phẩm g… | Loại trừ khỏi nhóm **`94.03`** (khi chưa rõ cấu tạo gắn trần bằng kim loại cơ bản nhóm `83.02` hay … |

## 5. So sánh `gemini-4-argon-high` với `claude-opus-5-5-high` và đánh giá tốc độ V1.1

- **`gemini-4-argon-high`:** trên 76 ca vàng đo lại có **7 lần ra mã sai** (32,0 giây mỗi ca, 1,7 lượt hỏi mỗi ca); trên 12 ca khách từng bị `LOAI_CUA_NHOM` còn **0 ca `LOAI_CUA_NHOM`** (38,9 giây mỗi ca).
- **Ghi nhận trung thực về `claude-opus-5-5-high` trong Antigravity:**
  - Trên bộ lời nhắc V1.1 sạch (đã tẩy sạch mọi ví dụ trùng tập vàng), `claude-opus-5-5-high` chạm trần hạn mức dùng chung trong Antigravity ngay từ ca đầu (`QUOTA_EXCEEDED` / `SILENT_IDLE`, đã kiểm chứng cả 3 biến thể `claude-opus-5-5-high`, `claude-opus-5-5-medium`, `claude-opus-5-5-low`; 0 ca sạch hoàn tất và không dùng lại kết quả cũ trước kiểm toán). Tuyệt đối không thay bằng mô hình yếu hơn (`sonnet` / `flash`) theo luật `#2521`; sẵn sàng chạy bổ sung ngay khi hồi hạn mức Claude Opus.
