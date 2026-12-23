# Báo cáo C1: Chạy bóng nhóm 39.26 qua 3 công cụ Cổng (GĐ 3 Móng v2, ADR-0013)

- **Ngày đo:** 2026-12-05 (`origin/main @ e187726d3`)
- **Kịch bản kiểm chứng:** [`scripts/test-chay-bong-3926-c1.mjs`](../../scripts/test-chay-bong-3926-c1.mjs) (16/16 ca đạt, đã đăng ký vào `scripts/danh-sach-test.txt`)
- **Ca chuẩn:** `"móng tay giả"` → `39269099` (nhóm `39.26`, không có LLM thật / không chạm đường L1)

---

## 1. Số đo toàn chuỗi 3 công cụ (nhóm 39.26 — ca `"móng tay giả"`)

| Khâu | Công cụ Cổng (`ozplugin`) | API `hs-code-api` | Kích thước gói (trần 8.192 B) | Kết quả |
|---|---|---|---|---|
| 1. Cửa vào | `tim_ma_hs` (khi `TIM_MA_TRI_THUC=on`) | `GET /api/search?q=móng+tay+giả&che_do=tri_thuc` | **7.372 byte** | `ketLuan.ma = "39269099"`, `daKiemVet = true`, **0 câu hỏi thừa** (`hoiKhach = undefined`), giữ giả định `"bằng plastic"` + `boQuaBac = ["bieu:3926909"]` |
| 2a. Bậc 4 | `goi_luat_theo_bac` (`ungVien: ["3926","3304"]`) | `GET /api/goi-bac` (`dataset?resource=goi_bac`) | **8.126 byte** | `luaChon: [bieu:3926, bieu:3304]`, `phanBiet` `3304-3926`, `soatLoaiTru` đủ, **0 câu hỏi thừa** |
| 2b. Bậc 6 | `goi_luat_theo_bac` (`nut: "3926"`) | `GET /api/goi-bac` | **8.128 byte** | Đúng dòng con trực tiếp của `3926` (gồm `bieu:392690`), `nhom:3926:ct:16` đánh dấu `lienQuan=true`, **0 câu hỏi thừa** |
| 2c. Bậc 7 | `goi_luat_theo_bac` (`nut: "392690"`) | `GET /api/goi-bac` | **8.093 byte** | Đúng dòng gạch cấp dưới `392690` (gồm `bieu:3926909`, Quy tắc 6 không nhảy xuống `39269099`), **0 câu hỏi thừa** |
| 2d. Bậc 8 | `goi_luat_theo_bac` (`nut: "3926909"`) | `GET /api/goi-bac` | **8.080 byte** | Gồm `bieu:39269099` (`- - - Loại khác`), **0 câu hỏi thừa** |
| 3. Kiểm vết | `kiem_trich_luat` (`vet: 4→6→7→8`) | `POST /api/kiem-vet` (`dataset?resource=kiem_vet`) | **1.070 byte** | `dat = true`, `sai = 0`, `tong = 8` trích khớp nguyên văn, `soatLoaiTru.ok = true` |

> **Đính chính 22/12/2026:** `daKiemVet = true` ở khâu 1 là hằng số viết sẵn trong `cua-vao-cong.js`, không phải kết quả kiểm. Chạy `kiemVet` trên vết của chính mục "Móng tay giả" thì **chưa đạt** (bỏ qua bậc, thiếu trích câu loại trừ, thiếu dòng anh em của "Loại khác"); `dat = true` ở khâu 3 là của vết đi tay 4 → 6 → 7 → 8, không phải của mục từ điển. Nay cửa vào trả `daKiemVet = false` cho ca này và `huongDan` nói đây là mã gợi ý, phải đối chiếu chú giải.

### Ba căn cứ quyết định ghim khớp toạ độ (`lib/tri-thuc/ghim-toa-do.js`)

| STT | Id câu luật | Đoạn trích nguyên văn | Toạ độ tuyệt đối (`tu..den`) |
|---|---|---|---|
| 1 | `nhom:3304:ct:12#1` | `(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26;` | `[0..47]` |
| 2 | `nhom:3926:ct:16#1` | `(13) Móng tay nhân tạo.` | `[0..22]` |
| 3 | `wco:392690:13#1` | `Artificial fingernails of plastics, also known as “false nails”` | `[4..67]` |

Cùng các nút biểu trên đường đi `bieu:3926`, `bieu:392690`, `bieu:3926909`, `bieu:39269099`, `en:39269099` đều ghim `ok: true` trong `kiem_vet` (`8/8` trích khớp, `0` sai).

---

## 2. Đối chiếu Cổng OZ (`ozplugin`) & Luật L5

Đã đối chiếu trực tiếp mã nguồn Cổng OZ (chỉ đọc):
- `apps/gateway/src/tools/tim-ma-hs.ts`:
  - Khi `TIM_MA_TRI_THUC` tắt (`""`): gọi đúng `/api/search` như cũ, không gọi `che_do=tri_thuc`.
  - Khi `TIM_MA_TRI_THUC=shadow`: gọi `/api/search` bình thường để trả khách, sau đó chạy nền `void ghiBongTriThuc(ctx, input.tuKhoa, "tim_ma_hs", ...)` **không `await`** (không chặn đường trả lời khách — đúng Luật L5).
  - Khi `TIM_MA_TRI_THUC=on`: gọi `/api/search?che_do=tri_thuc`; chỉ trả kết quả mới khi `coKetQuaTriThuc(tt.data)` có thực thể hoặc câu luật, rỗng thì quay về đường cũ.
- `apps/gateway/src/tools/phan-loai-hs.ts`: khi `TIM_MA_TRI_THUC=shadow`, gọi `void ghiBongTriThuc(ctx, input.tenHang, "phan_loai_hs")` **không `await`**, trước nhánh trả biên nhận/kết quả.
- `apps/gateway/src/tools/bong-tri-thuc.ts`: bọc trọn trong `try { ... } catch {}` (lỗi chạy bóng tự nuốt, không bao giờ làm hỏng lượt khách), ghi dòng JSON `type: "bong_tri_thuc"` ra `stdout` gồm `maLuot`, `congCu`, `tuKhoa`, `ok`, `soThucThe`, `soCau`, `chot`, `ketLuan`, `kichThuoc`, `cuTop`.
- `apps/gateway/src/tools/index.ts`, `goi-luat-theo-bac.ts`, `kiem-trich-luat.ts`: hai công cụ `goi_luat_theo_bac` (`GET /api/goi-bac`) và `kiem_trich_luat` (`POST /api/kiem-vet`) **chỉ vào danh mục công cụ khi `TIM_MA_TRI_THUC=on`**; ở trạng thái tắt hoặc `shadow` khách không thấy công cụ mới.

---

## 3. Lỗi OZV-2524 (`cua-vao-cong.js`: `maKhac` chỉ soi top 5)

- **Hiện trạng trên `origin/main` (`e187726d3`):** Vẫn còn ở [`lib/tri-thuc/cua-vao-cong.js`](../../lib/tri-thuc/cua-vao-cong.js#L70): `maKhac` chỉ duyệt `thucThe` (đã `.slice(0, 5)`), trong khi `trungHan` ở dòng 96 đã xét cả `r.thucThe`. Đã viết ca tái hiện ở `scripts/test-chay-bong-3926-c1.mjs` (`C1.12`, `C1.13`).
- **Tác động khi thử vá trên nhánh:** Khi đổi `maKhac` sang `(r.thucThe || [])`, `scripts/test-tri-thuc-cua-vao.mjs` đỏ ở ca `"Dây Curoa"` (`ketLuan 39269053`) vì ở hạng 12 trong `r.thucThe` có `thi-truong:t40:0001#dây curoa dẹt` (`CHUA_CUM`, mã `40103900`).
- **Quyết định & đề xuất PR riêng:** Giữ nguyên `lib/tri-thuc/cua-vao-cong.js` như `origin/main` trong PR C1/C2 này (`OFF == origin/main` tuyệt đối, `test-tri-thuc-cua-vao.mjs` và `test-tri-thuc-tim-theo-nghia.mjs` xanh 12/12 byte-for-byte). Đề xuất tách **1 PR riêng cho OZV-2524** để QT chốt phương án cho `"Dây Curoa"` (cập nhật kỳ vọng ca `"Dây Curoa"` thành không tự kết luận vì thiếu chất liệu nhựa/cao su, hoặc giới hạn `maKhac` theo lớp khớp).

---

## 4. Checklist kích hoạt `TIM_MA_TRI_THUC=shadow` 3 ngày trên Cổng (trình QT ký)

| Hạng mục | Nội dung kiểm tra / hành động | Tiêu chí đạt | Trạng thái |
|---|---|---|---|
| 1. Điểm đầu vào backend | `hs-code-api` đã có `GET /api/search?che_do=tri_thuc`, `GET /api/goi-bac`, `POST /api/kiem-vet` và bản vá OZV-2524 | CI `hs-code-api` xanh, `test-chay-bong-3926-c1.mjs` xanh | Chờ gộp PR |
| 2. Cấu hình biến môi trường Cổng | Đặt `TIM_MA_TRI_THUC=shadow` trên container Gateway (`ozplugin`); giữ nguyên `HS_TRI_THUC_THEO_NGHIA=off` ở `hs-code-api` nếu chưa đo e5 | `goi_luat_theo_bac` & `kiem_trich_luat` chưa lộ ra cho khách; khách vẫn nhận kết quả cũ | Chờ QT bật |
| 3. Không chặn đường khách (Luật L5) | Xác minh `tim_ma_hs` và `phan_loai_hs` gọi `void ghiBongTriThuc(...)` không `await` | Độ trễ p95 `/api/search` & `phan_loai_hs` phía khách không tăng; tỷ lệ lỗi khách = 0% do bóng | Đã đối chiếu mã |
| 4. Thu log chạy bóng 3 ngày | Gom dòng log `type: "bong_tri_thuc"` từ `stdout` Gateway trong 72 giờ | Có log nối `maLuot` cho `tim_ma_hs` và `phan_loai_hs` | Chờ QT chạy |
| 5. Tiêu chí nghiệm thu sau 3 ngày | Kiểm tra tỷ lệ `ok: true`, kích thước gói `<= 8.192 B`, tỷ lệ khớp/bổ sung trên nhóm 39.26 (`ketLuan` sai = 0), không tăng timeout/CPU container | Đủ số liệu 3 ngày trình CEO + QT duyệt trước khi mở `TIM_MA_TRI_THUC=on` theo nhóm | Chờ QT ký |
| 6. Van dừng khẩn cấp | Xoá/đặt `TIM_MA_TRI_THUC=""` ở env Gateway và restart container | Quay về hành vi cũ ngay lập tức, không cần sửa mã | Sẵn sàng |

- **Ký duyệt kích hoạt `TIM_MA_TRI_THUC=shadow` (3 ngày):**
  - Ngày bắt đầu: `____-__-__` · Ngày xét lại: `____-__-__` (sau 3 ngày)
  - Chủ theo dõi: QT (hạ tầng & Cổng OZ) · Chữ ký xác nhận: `____________`
