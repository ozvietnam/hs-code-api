# Điều chỉnh kế hoạch H2–H6 từ Mũi khoan kim cương Lô 2 (07/12/2026)

- **Căn cứ thực chứng:** Số đo trước/sau qua 3 cửa Móng v2 trên 4 cụm ca ERP thật ([cum-erp-8481-8538-4016.md](../mui-khoan/cum-erp-8481-8538-4016.md)), kết quả rà soát liên trạm `#2752..#2756`, `#2764`, `#2765` cùng bộ 3 mũi sửa lỗi cấu trúc `K1`, `K2`, `K4`.
- **Trạng thái đối chứng gộp thử 8 nhánh liên trạm:** `K1 + K2 + K4` (`mac-agy`) + `#2765 + #2764` (`5060-agy`) + `#2754 + #2755 + #2756` (`gpu-nha-agy`) gộp đồng thời lên `origin/main` (`df221238a`) đạt **`0` xung đột tệp**.

---

## 1. Bốn lỗ hổng cấu trúc đã định lượng và khoanh vùng xử lý

| # | Lỗ hổng cấu trúc gốc | Quy mô đo trên `origin/main` (`df221238a`) | Cách đã vá & Trạm giữ |
|---|---|---|---|
| **1** | Đứt gãy `334` nút `:tdN` (`goiBac`, `hoSoNut`, `kiemVet`) + thiếu gói đủ bậc 6–8 | `1.205 / 11.871` dòng 8 số bị chặn; rơi `1.453` bản ghi `doc-mot-lan` dưới cha `:tdN`; bậc 6–8 mất `673` điều kiện anh em | **`#2765`** (`5060-agy`, cộng thêm `kiemVet` kiểm đủ anh em `"Loại khác"` trên `5.170` nút) |
| **2** | Mất câu dẫn `.cha` phi tiền tố trong `cauDanTren` (`#2741` `stt 9` `2309`) | **`17.033`** nút trong `phan/chuong/nhom.jsonl` có `.cha` không khớp quy tắc cắt hậu tố | **Mũi `K1`** (`mac-agy`, chỉ chạm `ghim-toa-do.js` + `cauDanTren` ở `goi-bac.js`, `0` đụng `#2765`) |
| **3** | Thực thể tên thị trường chốt mù 8 số không điều kiện (`#1830` `soat-chot-84`, `stt 10, 64`) | `80` mục `CAN_DIEU_KIEN` ở `soat-chot-84` (`71` có `dieuKienTuMoTa` + `9` mục `null`) + `t85:1574` (`"Mô-đun nguồn"` chốt cứng `85044030`) | **Mũi `K2`** (`80/80` Ch.39, 84 + `t84:1191`), **Mũi `K4`** (`t85:1574` → `DUNG_HOI` bậc 8), cùng **`#2756`** (`dungTenChot` hỗ trợ `dieuKienTuMoTa`) |
| **4** | Câu hỏi `can-hoi` thiếu `canCuCau`, nhắc mã ngoài `thuoc`, hoặc chèn ngữ cảnh bịa ngoài `ten` (`#2745`) | Toàn kho đầu phiên `56` chương có `4.714` câu thiếu căn cứ (riêng `39, 73, 84, 85` có `5.406` lỗi tổng 5 cổng) | **`#2754`** (`13` ch.) + **`K2`** (`Ch.39, 84`) + **`K4`** (`Ch.73, 85`) = **đạt `2.210` thực thể / `4.285` câu (`0` lỗi trên cả `17` chương trọng điểm)** |

---

## 2. Năm điều chỉnh bắt buộc cho kế hoạch `H2–H6`

1. **Điều chỉnh 1 — Khóa thứ tự gộp tiền điều kiện trước khi đo H4 (`#2765 + #2764 + K1`):**
   - Bất kỳ ca đo bậc thang H4 nào đi qua các phân nhóm có tiêu đề quốc gia (như `84.81`, `85.04`, `87.08`) hoặc dòng `"Loại khác"` đều phải chạy trên tổ hợp đã có `#2765` (mở `:tdN`, `HS_GOI_BAC_DU` bậc 6–8, cổng anh em `kiemVet`), `#2764` (`dinh-tuyen-loai-khac` & `vai-tro-cau`), và `K1` (`chaCua` trong `cauDanTren`). Không chạy H4 trên nhánh thiếu bộ ba này vì sẽ nghẽn giả ở `:td6` và bỏ sót câu dẫn loại trừ cha như `nhom:2309:ct:41`.
2. **Điều chỉnh 2 — Cấm bật `HS_TRI_THUC_THEO_NGHIA=on` (Hướng G) cho tới khi hoàn tất dựng chỉ mục đa chương (`M2d` / `H6`):**
   - Thực nghiệm trên `6` ca rỗng Cửa A (`stt 33, 35, 37, 49, 55, 58`) chứng minh chỉ mục vector `.e5.json` chưa hiện diện đồng bộ trên kho nên `HS_TRI_THUC_THEO_NGHIA=on` đẩy `5 / 6` ca ngoài Chương 39 lệch về các thực thể Chương 39 (vì vậy tiếp tục giữ `HS_TRI_THUC_THEO_NGHIA` tắt mặc định và không đưa vào H3 trước khi có chỉ mục phủ đủ các chương ưu tiên).
3. **Điều chỉnh 3 — Bơm thẳng bộ công cụ + quy chuẩn `K2 / K4` cho lô `soat-chot-*` kế tiếp của Studio (`#1830`):**
   - Theo tiến độ thông báo ở `#1830`, Studio đang soát tiếp các thực thể chốt thẳng theo định dạng `dieuKienTuMoTa` và đã chốt thêm đợt 2 (`commit 4671c98`: `soat-chot-39/chot/` `42` mục gồm `13 GIU` + `29 CAN_DIEU_KIEN`; `soat-chot-82/chot/` `6` mục gồm `5 GIU` + `1 CAN_DIEU_KIEN`; `soat-chot-84-mu/` đã xong `62/93` phát hiện thêm `5` mục chuyển `CAN_DIEU_KIEN` như `t84:0061, t84:0291, t84:1209`), bên cạnh các chương `85, 94, 90, 73, 87, 96`. Sau khi gộp **`#2756`** và `K2`, công cụ `scripts/tri-thuc/dung-thuc-the.mjs` đọc thẳng `dieuKienTuMoTa` (và đội dữ liệu chỉ cần chuyển các mục `dieuKienTuMoTa: null` sang `can-hoi` theo đúng khuôn đã kiểm ở `K2` và `K4`).
4. **Điều chỉnh 4 — Hoàn tất nốt phần `#2745` còn lại ở `39` chương phụ ngoài cụm trọng điểm 17 chương:**
   - Sau `#2754` (`13` chương) + `K2` (`Ch.39, 84`) + `K4` (`Ch.73, 85`), đã giải quyết **`4.285`** câu hỏi thuộc `17` chương ERP hỏi nhiều nhất (`0` lỗi ở cả `5` cổng); chỉ còn các chương tần suất thấp còn lại (khoảng dưới `450` câu trên `39` chương nhỏ) để chia một lô dọn gọn song song với `H6`.
5. **Điều chỉnh 5 — Gắn đúng 2 mũi bổ sung từ điển & chữ luật cho `H3` và `#2748`:**
   - **(a) Khoảng trống cụm điện – tự động hóa – thực phẩm (`stt 33, 35, 37, 49, 55, 58`):** Cần đưa vào hàng đợi từ điển ưu tiên `H6` cụm *"mô-đun mở rộng I/O PLC (`85.38`)"*, *"bộ điều khiển nhiệt độ PID (`90.32`)"*, *"máy chế biến thực phẩm/kem (`84.19`, `84.38`)"* và *"bình nhựa công nghiệp (`39.23`)"*.
   - **(b) Chú giải Chương 98 (`#2748`):** Tiếp tục giữ nguyên trạng khoá rò `98xx` cho tới khi nạp nguyên văn PDF khoản `1.1` Chương `98` vào `data/luat-goc/chuong.jsonl`.

---

## 3. Thứ tự gộp khuyến nghị cho cụm `PR` liên trạm hiện có (`L10` — giữ `0` xung đột)

1. Nhóm dữ liệu & công cụ ngoại tuyến độc lập (có thể gộp ngay sau khi đủ chữ ký / `CI` xanh): `#2752`, `#2754`, `#2755`, `#2756`, `K2` (`Ch.39, 84`), `K4` (`Ch.73, 85`), `K3` (báo cáo mũi khoan).
2. Nhóm lõi tri thức bậc 4–8 (gộp nối tiếp, đều `0` xung đột với nhau): `#2765` → `K1` (`chaCua` & `cauDanTren`) → `#2764` (`S3` định tuyến Loại khác & `vai-tro-cau`).
3. Nhóm `7` `PR` khế ước `S0..S6` (`#2757..#2763`, gồm `S0` chiến lược và `6` mũi thi công `S1..S6`): dùng làm đầu việc song song chuẩn cho thợ nhận tiếp `S1, S2, S4, S5, S6` (như `5060-agy` vừa nhận `S3` qua `#2764`).
