# Tổng kết mũi khoan Chương 39 (Móng v2) và kế hoạch cả cuốn biểu

QT, đêm 30/11 → 1/12/2026. Goal CEO: dùng mọi nguồn lực đang có làm trọn Chương 39, kể cả các mã "Loại khác"; rồi chốt cách làm và kế hoạch cho cả biểu.

## 1. Chương 39 "xong" nghĩa là gì (bốn cổng, đo bằng hàng thật)

| Cổng | Đo bằng | Trước đêm | Sau đêm |
|---|---|---|---|
| 1. Luật đọc trọn | 385/385 dòng 8 số có hồ sơ đọc một lần qua cổng `doc-mot-lan --kiem` | 385/385 | 385/385 |
| 2. Cửa vào thấy mọi dòng | dòng 8 số có thực thể nút + tên khác đã duyệt | 16 nút | **385/385** (127 dòng "Loại khác") |
| 3. Tên hàng thị trường có lời giải | 635 tên từ tờ khai + câu khách: chốt mã hoặc trả đúng câu hỏi | 5 kết luận | **323 kết luận (sai 0) + 247 câu hỏi đúng**, 65 chưa có |
| 4. Câu khách thật | 40 câu khách Ch.39: kết luận đúng hoặc đưa đúng nhóm 4 số cho LLM | 7/39 | **39/39** (kết luận 9/9 đúng, hỏi 30/31 có nhóm đúng) |

Kết luận sai trên mọi bộ đo: **0**. Tờ khai chỉ dùng để đối chiếu cuối: ở 27 ca tờ khai lệch 4 số, lời giải theo luật đúng hơn (bánh răng/gối đỡ/khớp nối nhựa → 84.83 theo Chú giải 2 Chương 39 và Phần XVI; hạt nhựa PP/ABS/POM/PA6/PC → đúng nhóm polyme; pallet → 39.23; ống PVC → 39.17).

## 2. Chỗ sinh lỗi đã sửa (sửa một lần, dùng cho mọi chương)

1. **Cửa vào so cả câu khách như một cụm** → "Móng tay giả" trúng, "Móng tay giả bằng nhựa" trượt. Sửa: khớp cụm hai chiều (tên nằm trong câu khách; cụm con trên câu luật). PR #2587. 241 câu khách: có câu luật 8 → 201.
2. **Hồ sơ đọc một lần có 1.042 tên khác đã duyệt nhưng không nối vào cửa vào.** Sửa: bước dựng 6b, mỗi dòng 8 số một thực thể nút. PR #2588.
3. **Tên hàng thị trường không có đường 1 lượt.** Sửa: từ điển tên thị trường do mô hình mạnh giải độc lập (6c), tên cần hỏi mang sẵn câu hỏi. PR #2589, #2590.
4. **Quyền kết luận lỏng.** Luật mới: tên do MỘT mô hình đề xuất không bao giờ tự kết luận; tên thị trường phải trùng hẳn; mọi thực thể xếp trên không được trái mã. Kết luận sai 13 → 0.
5. **Gói luật bậc 4 thiếu câu loại trừ; bậc 6/8 thiếu điểm mơ hồ đã đọc** → bộ phận máy bằng nhựa bị xếp 39.26; "dùng cho công nghiệp" chọn bừa. Sửa ở gói bậc (PR của trợ lý B).
6. **Bài đo một ca tự chọn** ("móng tay") đạt mà khách thật phủ 2/241. Sửa cách đo: cổng chốt luôn đo trên câu khách thật + tên thị trường.

## 2b. Đo trọn chuỗi với LLM khách yếu (MiniMax 3.1 Flash chỉ dùng ba cửa)

11 món khách thật Ch.39, kịch bản `~/tu-dien/moc-ba-cua.py` (đã sửa 1/12: chờ cửa vào bất đồng bộ, JSON chịu ký tự thừa, bỏ ứng viên mẫu trong lời hệ thống, 20 lượt). Đáp án = hai bộ giải mạnh đồng thuận.

| | Mốc: cửa vào mới, gói bậc cũ | Đủ: + gói bậc loại trừ/điểm mơ hồ |
|---|---|---|
| Đúng 8 số | 4 | 5 |
| **Trả lời sai** | **5** (bộ phận máy → 39.23/39.26 sai bậc 4; tủ linh kiện → 39.24; dây thun 99 thay 59; núm hút đoán 84.87) | **2** (núm hút nhảy thẳng 14012021 — nay bị chặn bởi luật `THIEU_BAC_4`; con lăn PVA chốt 59 khi phải hỏi) |
| Hỏi khách | 1 | 1 (giác hút SMC: hỏi đúng, Ch.39 hay Ch.84) |
| Hết lượt, không trả lời | 1 | 3 (nắp camera, tủ linh kiện, con lăn PU) |

Đọc số:
- Sai bậc 4 ở bộ phận máy hết hẳn khi gói bậc 4 mang câu loại trừ; câu trả lời sai giảm 5 → 2 (→ 1 sau luật `THIEU_BAC_4`).
- Cổng chặt hơn làm LLM yếu hết lượt nhiều hơn: thà không trả lời còn hơn trả lời sai (đích sai = 0), nhưng đây là việc của đường một lượt (từ điển) và của LLM khách mạnh hơn, không phải nới cổng.
- MiniMax hay bỏ qua `hoiKhach`, tự bịa ứng viên, vỡ khuôn JSON — đo LLM khách phải đo bằng đúng mô hình khách dùng (`/tro-ly`), không lấy MiniMax làm thước cho cả hệ.
- Lỗ cổng tìm được nhờ đo trọn chuỗi: `kiem_vet` từng cho đạt vết một bước nhảy thẳng tới 8 số → đã thêm luật vết phải bắt đầu ở bậc 4.

## 3. Cách làm một chương (quy trình chốt)

| Bước | Ai làm | Cổng máy | Thời gian đo ở Ch.39 |
|---|---|---|---|
| 1. Đọc một lần (đọc → phản biện → chốt, ADR-0011) | Studio: Neon đọc, Hydrogen phản biện | `doc-mot-lan --kiem` 0 lỗi | đã có (20 chương) |
| 2. Thực thể nút mỗi dòng 8 số + tên khác đã duyệt | máy (`dung-thuc-the.mjs` 6b) | cổng 9: phủ 100% dòng, mọi câu ghim được | phút |
| 3. Gom tên thị trường của chương | máy: tờ khai đã thông quan (`oz-gold-final`), câu khách, kho tên cũ | khử trùng, KHÔNG đưa mã gợi ý vào đề | phút |
| 4. Hai mô hình mạnh giải độc lập | Studio tài khoản A (Neon) + B (Hydrogen), gói 20 tên | `kiem-khach.mjs` 0 lỗi, trích nguyên văn | ~1 giờ / 635 tên / tài khoản |
| 5. Đồng thuận + trọng tài | máy (`dong_thuan_39.py`); ca lệch → mô hình thứ ba (Argon), giấu nhãn X/Y | khoá X/Y ngoài repo | ~20 phút / 121 ca |
| 6. Nạp từ điển (chốt + câu hỏi) | trợ lý Claude sửa mã dựng (6c) | kết luận SAI = 0 trên tên + câu khách | ~30 phút |
| 7. Đo + chạy bóng | máy: cửa vào trên câu khách của chương; Cổng `TIM_MA_TRI_THUC=shadow` | bậc thang, đích sai = 0 | phút |

Vai nguồn lực (đo đêm nay):
- **Mô hình mạnh (Studio Ultra)**: bộ giải và trọng tài. Neon chốt kèm giả định đúng hơn; Hydrogen hay hỏi bậc 4 quá tay (trọng tài: Neon đúng 87, Hydrogen đúng 20, thật sự phải hỏi 14).
- **MiniMax**: không làm bộ giải tên thị trường (503 nhiều; 26 ca tự chốt khi mô hình mạnh đòi hỏi). Chỉ việc cơ học.
- **Gemma / máy 5060**: chỉ việc cơ học; tên do một mô hình đề xuất không được tự kết luận.
- **Claude**: phán đoán + sửa mã ở chỗ sinh lỗi; không soạn dữ liệu.

## 4. Kế hoạch cả cuốn biểu (97 chương, 11.871 dòng 8 số)

**Đợt 1 — 19 chương đã đọc một lần, theo thứ tự khách hỏi (thu-tu-cuon-chieu):** 84, 85 (1.015 + 1.273 tên tờ khai; nhóm khách hỏi nhiều nhất 84.13, 84.81, 85.37, 85.01…), rồi 73, 94, 90, 40, 96, 83, 87, 76, 71, 34, 56, 95, 48, 10, 12, 13, 14. Mỗi chương chạy bước 2 → 7. Chương lớn (84, 85) chia gói theo nhóm 4 số.

**Đợt 2 — 77 chương chưa đọc một lần:** đọc theo thứ tự nhu cầu (tên tờ khai nhiều trước: 61, 82, 64, 42, 70, 63, 62, 65…), mỗi chương đọc xong chạy ngay bước 2 → 7.

**Nhịp và nguồn:** 3 tài khoản Ultra. Mỗi ngày: tài khoản A giải (Neon), B giải (Hydrogen), C đọc một lần + trọng tài (Argon/Carbon) — hạn mức theo từng mô hình mỗi ngày nên xoay mô hình giữa tài khoản. Ước: đợt 1 ~1–2 tuần (84/85 mỗi chương ~1 ngày), đợt 2 ~3–4 tuần (đọc một lần ~3 chương/ngày khi đủ hạn mức Neon).

**Cổng chốt mỗi chương (giống Ch.39):** phủ 100% dòng 8 số; kết luận SAI = 0 trên tên thị trường và câu khách; câu khách của chương: có kết luận đúng hoặc đưa đúng nhóm 4 số ≥ mức Ch.39; ghi vào nhật ký khoan.

**Bật cho khách:** giữ chạy bóng tới khi đủ đợt 1 cho các nhóm khách hỏi nhiều; đo `/tro-ly` bằng câu khách thật; mở `TIM_MA_TRI_THUC=on` theo danh sách nhóm đã đạt cổng (CEO duyệt lời nói với khách).

## 5. Nợ còn lại (ghi để không mất)

- Giả định của tên đồng thuận/trọng tài nằm ở `dieuKien` nhưng chưa trỏ câu luật đòi dữ kiện đó.
- Chỉ mục nghĩa e5 lưu git 10 MB/chương (mỗi số một dòng) — cả biểu phải dựng lúc triển khai hoặc nén.
- 8 mã ngoài chương (84.83, 85.47…) nằm trong `39.jsonl` có ghi chương đích; cần chỗ đặt theo chương đích khi dựng 84/85.
- 38 tên đã chốt chưa kết luận vì có thực thể khác mã cùng khớp (thiếu chứ không sai).
- 65 tên chưa có lời giải (27 chưa có nguồn, 38 như trên).
