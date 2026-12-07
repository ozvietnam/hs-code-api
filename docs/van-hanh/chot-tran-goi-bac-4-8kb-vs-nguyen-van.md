# Chốt trần gói bậc 4: `8 KB` mặc định hay nguyên văn đầy đủ (`HS_GOI_BAC_DU`)

- **Ngày lập:** 06/12/2026 *(vừa đo lại và cập nhật toàn bộ số thật ngày 07/12/2026 trên `origin/main` `640d4a52e` sau khi `#2765` và `#2766` đã gộp lên `main`)*
- **Người thực hiện:** `gpu-nha-agy`
- **Mốc đối chiếu:** `origin/main` (`640d4a52e`) · `lib/tri-thuc/goi-bac.js` · [`ADR-0013`](../decisions/0013-mong-v2-da-huong.md)
- **Kịch bản đo:** `node scripts/tri-thuc/do-kich-thuoc-goi-bac-4.mjs` (chỉ đọc, hoàn toàn tất định — đầu ra giống hệt qua mọi lần chạy, không gọi `LLM` (mô hình ngôn ngữ lớn)).
- **Quy ước số đo:** Dùng số đếm trực tiếp và kích thước `byte` (đơn vị đo dung lượng dữ liệu) / `KB` (kilobyte, `1 KB = 1.024 byte`), tuyệt đối không dùng ký tự phần trăm. Mọi tên cờ chưa có trong `data/luat/bang-co.json` viết chữ thường (`hs_*`) theo cổng `L8` (`scripts/test-bang-co.mjs`).

---

## 1. Bảng số đo thật trên toàn bộ `1.269` nhóm 4 số (`origin/main` `640d4a52e`)

Kết quả chạy lại trực tiếp `node scripts/tri-thuc/do-kich-thuoc-goi-bac-4.mjs` trên `origin/main` (`640d4a52e` — sau khi `#2765` mở rộng `HS_GOI_BAC_DU` xuống bậc 6–8 và `#2766` nối `chaCua` vào `cauDanTren`) cho toàn bộ `1.269` nút `bieu:XXXX` (`cap === 'NHOM'` trong `data/luat-goc/bieu.jsonl`), so sánh 3 chế độ:

### 1.1 Chế độ (a) Trần `8 KB` mặc định vs Chế độ (b) Nguyên văn (`HS_GOI_BAC_DU=1`), 1 nhóm/lượt

| Chỉ tiêu đo (`1.269` nhóm hợp lệ, `0` lỗi dựng gói) | (a) Trần `8 KB` mặc định (`HS_GOI_BAC_DU` tắt) | (b) Nguyên văn (`HS_GOI_BAC_DU=1`) | Chênh lệch / Ý nghĩa |
|---|---:|---:|---|
| Nhỏ nhất (`min`, `byte`) | `1.554` | `2.312` | Tăng `758` `byte` |
| Trung vị (`p50`, `byte`) | `7.926` | `10.790` | Tăng `2.864` `byte` |
| Trung bình (`mean`, `byte`) | `6.263` | `10.543` | Tăng `4.280` `byte` |
| Phân vị `p90` (`byte`) | `8.162` | `15.333` | Tăng `7.171` `byte` |
| Phân vị `p99` (`byte`) | `8.190` | `21.495` | Tăng `13.305` `byte` |
| Lớn nhất (`max`, `byte`) | `8.192` | `25.192` | Nhóm `8541` lớn nhất kho sau `#2766` |
| Tổng dung lượng `1.269` gói (`byte`) | `7.947.988` | `13.378.647` | Tăng `5.430.659` `byte` |
| Phân bố `<= 8 KB` (`<= 8.192 B`) | `1.269` | `336` | Chỉ `336 / 1.269` nhóm đủ nguyên văn dưới `8 KB` |
| Phân bố `8–12 KB` (`8.193..12.288 B`) | `0` | `518` | Dải phổ biến nhất khi nối đủ câu dẫn cha |
| Phân bố `12–16 KB` (`12.289..16.384 B`) | `0` | `336` | Nhóm có nhiều chú giải dẫn chiếu |
| Phân bố `> 16 KB` (`> 16.384 B`) | `0` | `79` | Dải đuôi nặng, cao nhất `25.192 B` |
| Nhóm bị cắt chữ / khác nguyên văn | **`928` nhóm (`6.689` chỗ)** | **`0` nhóm (`0` chỗ)** | Sạch hoàn toàn chữ cắt `"…"` |
| Trong đó: câu bị rút thành dạng `"→ xx.xx"` | **`11` nhóm (`407` chỗ)** | **`0` nhóm (`0` chỗ)** | Không còn mất văn bản gốc |
| Nhóm thiếu chú giải được dẫn chiếu | **`667` nhóm (`1.675` chỗ)** | **`0` nhóm (`0` chỗ)** | Dẫn chiếu khép kín đủ vòng |
| Nhóm thiếu chú giải chi tiết riêng loại trừ | **`1.021` nhóm (`3.948` đoạn)** | **`0` nhóm (`0` chỗ)** | Đủ đoạn `nhom:XXXX:ct:*` loại sang nơi khác |
| Nhóm còn mục tuỳ chọn `phaiDocConLai` | `1.230` | `1.230` | Phần tuỳ chọn vẫn giữ trần để tránh phình gói |
| Nhóm còn `chuGiaiDichConLai` | `251` | `251` | Vẫn ghi rõ danh sách đích còn lại để gọi tiếp |

> **Biến động sau `#2766` (`chaCua` trong `cauDanTren`):** So với số nền trước `#2766` (`p50 = 10.405 B`, `max = 24.229 B`, `<= 8 KB: 355` nhóm), việc nối trọn các câu dẫn cha không khớp hậu tố vào `soatLoaiTru` và `chuGiaiDanChieu` làm trung vị tăng thêm `+385 B` (`10.790 B`), nhóm `> 16 KB` tăng từ `60` lên `79` nhóm, và đẩy `8541` (`25.192 B`) cùng `3824` (`24.848 B`) vượt lên trên `7110` (`24.545 B`). Chế độ (a) `8 KB` giữ nguyên từng `byte` vì `HS_GOI_BAC_DU` mặc định vẫn TẮT.

### 1.2 Top 5 nhóm có kích thước nguyên văn lớn nhất (`HS_GOI_BAC_DU=1`)

| Hạng | Nhóm | Tổng kích thước (`byte`) | `luaChon` | `soatLoaiTru` | `chuGiaiDich` | `chuGiaiDanChieu` | `phaiDoc` |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | `8541` *(Thiết bị bán dẫn, LED...)* | `25.192` | `441` | `10.279` | `1.907` | `9.982` | `2` |
| 2 | `3824` *(Chất gắn đã điều chế; chế phẩm hóa học...)* | `24.848` | `398` | `16.670` | `1.543` | `3.714` | `2` |
| 3 | `7110` *(Bạch kim...)* | `24.545` | `114` | `3.631` | `1.677` | `6.691` | `9.998` |
| 4 | `2833` *(Sulphat; phèn...)* | `24.152` | `79` | `8.216` | `236` | `5.269` | `7.880` |
| 5 | `2827` *(Clorua, bromua, iođua...)* | `24.073` | `116` | `5.985` | `236` | `5.269` | `10.011` |

> **Nhận xét kỹ thuật từ Top 5:** Sau `#2766`, ở hai nhóm đứng đầu `8541` (`soatLoaiTru` `10.279 B` + `chuGiaiDanChieu` `9.982 B` + `chuGiaiDich` `1.907 B`, phần bắt buộc trên `22,6 KB`) và `3824` (`soatLoaiTru` `16.670 B` + `chuGiaiDanChieu` `3.714 B` + `chuGiaiDich` `1.543 B`, phần bắt buộc trên `22,3 KB`), `phaiDoc` tự co về `2 B` (`[]`) theo cơ chế `tran = Math.max(TRAN, co(ra) + DU_PHONG)` trong `lib/tri-thuc/goi-bac.js`. Ở các nhóm kim loại quý / hoá chất vô cơ (`7110`, `2833`, `2827`), `phaiDoc` phần tuỳ chọn vẫn giữ `7,8–10 KB` nhờ `duPhong` và phần `buGoiCu` (bù siêu tập gói cũ).

### 1.3 Chế độ (c) Mô phỏng phương án đọc 2 bước

#### Bước 1 — Chỉ mục khoanh ứng viên

| Hình thức chỉ mục Bước 1 | Số lượng đơn vị | Kích thước đo (`byte`) | Ghi chú khả thi |
|---|---:|---:|---|
| Toàn bộ chỉ mục tên nhóm 4 số (`{ id, ten }`) | `1.269` nhóm | `244.950` (`~239 KB`) | Quá lớn để đưa nguyên khối vào 1 lượt gọi công cụ |
| Chỉ mục theo Chương (tên Chương + tên nhóm trong Chương) | `97` chương | `min 456` · **`p50 2.143`** · `p90 5.350` · `max 21.389` | Gọn nhẹ ở mức `2 KB` trung vị khi đã biết Chương |
| Chỉ mục theo Chương kèm đủ chú giải Phần/Chương | `97` chương | `min 1.473` · `p50 7.029` · `p90 20.883` · `max 41.816` | Nặng ở các Chương có chú giải dài (Ch. 39, 84, 85) |
| Chỉ mục rút gọn ứng viên từ Cửa A (`tim_ma_hs`) | `5` nhóm / `10` nhóm | `345` (`5` nhóm) / `760` (`10` nhóm) | Thực tế Cửa A đã làm sẵn bước thu hẹp ứng viên |

#### Bước 2 — Kéo gói đầy đủ (`HS_GOI_BAC_DU=1`) cho `K <= 3` và `K <= 5` nhóm ứng viên

| Tổ hợp ứng viên Bước 2 | Số tổ hợp đo | `min` (`B`) | `p50` (`B`) | `p90` (`B`) | `p99` (`B`) | `max` (`B`) | Phân bố `<=8 / 8-12 / 12-16 / >16 KB` | Tổng ước lượng 2 bước (Bước 1 theo Chương `p50=2.143 B` + Bước 2 `p50`) |
|---|---:|---:|---:|---:|---:|---:|---|---:|
| Cùng Chương, `K <= 3` | `391` | `2.527` | `14.434` | `21.161` | `30.916` | `35.534` | `35 / 78 / 134 / 144` | `~16.577` B *(nếu từ Cửa A top `10`: `~15.194` B)* |
| Cùng Chương, `K <= 5` | `216` | `2.678` | `17.950` | `26.965` | `36.563` | `40.403` | `13 / 18 / 60 / 125` | `~20.093` B *(nếu từ Cửa A top `10`: `~18.710` B)* |
| Liên Chương, `K = 3` *(nhóm gốc + 2 đích loại trừ)* | `1.136` | `7.892` | `21.023` | `27.841` | `34.616` | `38.569` | `3 / 41 / 265 / 827` | `~23.166` B *(nếu từ Cửa A top `10`: `~21.783` B)* |
| Liên Chương, `K = 5` *(nhóm gốc + 4 đích loại trừ)* | `1.081` | `11.920` | `29.011` | `36.701` | `44.864` | `49.150` | `0 / 4 / 21 / 1.056` | `~31.154` B *(nếu từ Cửa A top `10`: `~29.771` B)* |

---

## 2. Đối chiếu Phương án A vs Phương án B cho ADR chốt trần bậc 4

- **Phương án A (Nâng trần gói bậc 4 lên ngưỡng đủ nguyên văn cho toàn kho):** Bỏ ép trần `8 KB` lên chữ luật bắt buộc ở bậc 4 theo cơ chế `HS_GOI_BAC_DU=1` (đưa trọn nguyên văn `soatLoaiTru` gồm cả chú giải riêng của nhóm và câu dẫn cha `#2766`, `chuGiaiDanChieu` khép kín và siêu tập gói cũ), đặt ngưỡng an toàn ở mức **`~26 KB` cho `1` nhóm** và **`~39 KB` cho `<= 3` nhóm** (trần mềm cho phần tuỳ chọn `phaiDoc`).
- **Phương án B (Đọc 2 bước):** Bước 1 trả chỉ mục tên nhóm (+ tên Chương/Phần) để `LLM` (mô hình ngôn ngữ lớn) khoanh tối đa `K <= 3` hoặc `K <= 5` ứng viên; Bước 2 mới gọi kéo gói `HS_GOI_BAC_DU=1` cho đúng `K` nhóm đã chọn.

| Tiêu chí so sánh | Phương án A (Nâng trần nguyên văn, 1 bước khi đã có ứng viên) | Phương án B (Đọc 2 bước: chỉ mục trước → nguyên văn sau) |
|---|---|---|
| **Chi phí `token` (đơn vị văn bản mô hình đọc)** | Với `1` nhóm: trung vị `10,8 KB` (`~3.800–5.200` `token` tiếng Việt/`JSON` (định dạng trao đổi dữ liệu có cấu trúc)), lớn nhất `25,2 KB` (`~8.800–11.500` `token`). Với `K=3` cùng Chương: trung vị `14,4 KB`. Không phát sinh thêm lượt nhắc lại `system prompt` (chỉ dẫn hệ thống) và lịch sử hội thoại. | **Tốn nhiều `token` hơn trong mọi ca bình thường:** ngoài `14,4–29,0 KB` ở Bước 2, còn tốn thêm `2,1–7,0 KB` ở Bước 1 **và** cộng thêm toàn bộ chi phí lặp lại ngữ cảnh hội thoại của `1` vòng gọi `tool` (công cụ) tăng thêm. Nếu Bước 1 đẩy cả `1.269` nhóm (`239 KB`) là bất khả thi về chi phí. |
| **Độ trễ (`latency`, thời gian phản hồi)** | **Thấp hơn `1` vòng gọi `LLM` (`round-trip`)**: `goiBac` chạy cục bộ trên máy chủ chỉ mất vài mili-giây; tiết kiệm trọn `1,5–4` giây chờ `LLM` suy luận ở Bước 1. | **Tăng ít nhất `1` lượt `LLM` bắt buộc** ở mỗi ca bậc 4, dễ đẩy tổng thời gian phân loại chạm giới hạn `timeout` (ngưỡng chờ tối đa) trên `Cổng OZ` / `ERP` (hệ thống hoạch định nguồn lực doanh nghiệp). |
| **Độ sạch pháp lý (Quy tắc 1 `ADR-0004` & `ADR-0005`)** | Loại bỏ `928 / 1.269` nhóm bị cắt chữ, `667 / 1.269` nhóm thiếu dẫn chiếu và `1.021 / 1.269` nhóm thiếu chú giải riêng. Tuy nhiên ở nhánh nhiều nhóm (`K=5` liên Chương), gói có thể tới `49,2 KB` và phần `phaiDoc` tuỳ chọn vẫn bị co nhỏ (`8541`, `3824` còn `2 B`). | Bước 1 chỉ đọc tên nhóm rất dễ bỏ sót **hàng bị loại trừ hoặc kéo vào theo Chú giải Phần/Chương** (vì tên nhóm không ghi hết loại trừ) nếu Bước 1 không gửi kèm chú giải; còn nếu gửi kèm chú giải thì Bước 1 đã nặng tới `7–41 KB` trước khi sang Bước 2. |
| **An toàn luật `L1` (không tự ý đổi hành vi `LLM` đường khách)** | **`HS_GOI_BAC_DU` đã khai sẵn trong `data/luat/bang-co.json`** với `doiQuyetDinhLLM: true`, mặc định TẮT, và đã được `#2765` mở rộng xuống bậc 6–8 cùng bộ kiểm chứng `scripts/test-goi-bac-du.mjs`. Chỉ cần đo trên chuỗi mô hình máy thật qua `Cổng thật` rồi quyết định bật. | Phải tạo thêm công cụ / chế độ `index` mới trên cổng `MCP` (giao thức kết nối ngữ cảnh mô hình), sửa `prompt` (lời nhắc) hướng dẫn `LLM` gọi `2` bước, tăng bề mặt rủi ro `L1` và cần thêm cổng kiểm mới. |
| **Tính khả thi cho ADR mới kế tiếp `ADR-0013` / `ADR-0014`** | **Rất cao — dùng ngay được cho mốc `H4`.** Khớp nguyên tắc *"mỗi bậc một gói gọn, đủ chữ luật nguyên văn, không cắt dở"* của `ADR-0005` / `ADR-0013` mà không phải đập lại giao thức `3` công cụ hiện hữu (`tim_ma_hs`, `tra_cay_hs`, `kiem_vet`). | Chỉ hợp lý làm **lối dự phòng (`fallback`)** khi Cửa A (`tim_ma_hs`) trả về `0` ứng viên hoặc trải quá rộng (`> 5` nhóm ở nhiều Chương), cần chỉ mục theo Chương để thu gọn về `<= 3` nhóm trước khi kéo `HS_GOI_BAC_DU=1`. |

---

## 3. Kiến nghị dứt khoát

1. **Bỏ giới hạn cứng `8 KB` cho phần văn bản luật bắt buộc ở bậc 4; chốt kiến trúc theo Phương án A** (cơ chế `HS_GOI_BAC_DU=1` hiện có trong `lib/tri-thuc/goi-bac.js` và đã mở rộng sang bậc 6–8 ở `#2765`):
   - Mọi gói bậc 4 phải mang **trọn nguyên văn** `soatLoaiTru` (gồm cả chú giải riêng `nhom:XXXX:ct:*` và câu dẫn cha qua `chaCua` `#2766`), `chuGiaiDanChieu` khép kín (không còn dạng `"→ xx.xx"` hay cắt `"…"`), và giữ tính chất siêu tập của gói cũ.
   - Ngân sách trần mềm thực tế cần chấp nhận ở bậc 4 trên `640d4a52e`: **`~26 KB` cho `1` nhóm** (`max = 25.192 B`) và **`~39 KB` cho cụm `<= 3` nhóm** (`p90 = 21.161 B` cùng Chương, `27.841 B` liên Chương, `max = 38.569 B`). Hạn chế truyền `K = 5` nhóm liên Chương cùng lúc vì gói phình tới `49.150 B`.
2. **Dùng Phương án B (chỉ mục 2 bước) đúng vai trò dự phòng có điều kiện, không làm đường mặc định:**
   - Khi Cửa A (`tim_ma_hs`) đã khoanh được `1..3` nhóm (đa số ca thực tế), đi thẳng **1 bước** bằng `HS_GOI_BAC_DU=1` để tiết kiệm `1` vòng gọi `LLM` và giữ chi phí `token` thấp hơn.
   - Chỉ khi Cửa A trả `0` nhóm hoặc ứng viên dàn trải `> 5` nhóm, mới đọc chỉ mục tên nhóm theo Chương (`p50 = 2.143 B`) để thu hẹp xuống `<= 3` nhóm trước khi gọi `goiBac`.
3. **Lộ trình tuân thủ `L1` trước khi bật mặc định trên máy thật:**
   - Giữ `HS_GOI_BAC_DU` mặc định TẮT trên `main` đúng luật `L1` cho tới khi dev chính đo `T1`/`T2`/`T3` (độ đúng các bậc theo `ADR-0004`) qua `Cổng thật` bằng chuỗi mô hình máy thật (cả tỷ lệ đúng nhóm và độ trễ), rồi lập ADR chốt trần gói bậc 4 nâng ngưỡng nguyên văn có trần mềm cho phần tuỳ chọn.
   - Ghi nhận thêm từ Top 5 (`8541`, `3824`): cần giữ cơ chế cho phép `LLM` kéo bổ sung mục trong `phaiDocConLai` / `chuGiaiDichConLai` bằng tham số truy vấn từng phần khi nhóm có phần bắt buộc vượt `22 KB`.
