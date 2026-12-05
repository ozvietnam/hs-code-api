# Danh sách việc hs-code-api cho đội agy — làm chắc móng (05/12/2026)

Người lập: QT (theo lệnh CEO 05/12). Nhánh: `qt/danh-sach-viec-agy`.
Việc Studio (liệt kê "Loại khác", phản biện chéo các chương còn lại) **vẫn chạy riêng**, đội agy **không đụng** vào phần đó.

## Luật chung cho mọi việc (đọc trước khi nhận)

1. **Luật cao nhất: ADR-0004.** Bản chất hàng → Quy tắc 1 chọn nhóm 4 số (soát loại trừ) → Quy tắc 6 xuống 6 rồi 8 số. Bậc nào thiếu câu luật nguyên văn hoặc thiếu dữ kiện thì DỪNG HỎI ở bậc đó.
2. **Repo số hoá luật, không làm thay LLM (ADR-0005).** Cấm viết luật tất định đoán nhóm từ chữ khoá. Việc nào không làm dữ liệu luật đầy đủ hơn, đúng hơn, dễ đọc hơn thì không làm.
3. **Trước khi sửa một dòng mã:** viết 4 câu vào PR — lỗi ở bậc nào của ADR-0004; triệu chứng của cấu trúc nào; kho đã có gì chưa nối (`grep`); cổng máy nào giữ không tái phát.
4. **Đo:** bậc thang T1 (4 số) / T2 (đưa sẵn 4 → 6) / T3 (đưa sẵn 6 → 8), ba ô đúng / sai / dừng hỏi. **Đích sai = 0.** Báo bằng số lần ("dùng N lần, sai mấy lần"), cấm phần trăm, cấm "8 số đúng %". Chỉ đo lại ca còn sai.
5. **Người viết khác người chấm:** đọc bằng hydrogen/neon, phản biện bằng argon/carbon; ghi `actualModel` trong nhật ký. Gemma, flash, gpt-oss không được làm người đọc hay người phản biện.
6. **Đường khách** (`api/`, `lib/engine-loop.js`, `lib/do-thi/`, `lib/tim-truoc.js`, `lib/classify.js`): chỉ thợ bậc 4; mọi thay đổi nằm sau cờ mặc định TẮT (khai ở `data/luat/bang-co.json`), kèm chứng cứ "cờ tắt = main" (băm prompt). Bật cờ chỉ khi có báo cáo bậc thang khớp sha → `qt-duyet`.
7. **Phạm vi:** khai tệp trong `docs/mong/phan-cong.json`; PR đụng tệp ngoài thẻ là bị trả. Mỗi PR một nhóm việc nhỏ.
8. **Nhận việc:** bình luận `NHẬN` trên issue nhãn `giao:<thợ>`. Hết hạn mức: đẩy bản dở lên `<thợ>/<thẻ>-dang-do`, ghi dòng `HẠN MỨC … đặt lại lúc HH:MM` đầu `HANDOFF-LIVE.md`.

---

## A. Ưu tiên 1 — Ca thật của khách đang dừng/sai (đích vòng khoan kế)

### A1. Khoan 20 ca "dừng ở 6 số" của bộ 50 ca thông báo phân loại Hải quan
- **Vì sao:** qua Cổng thật, 50 ca: 23 đúng, 20 dừng ở 6 số, ~7 sai hoặc không ra mã. Dừng nhiều là nút thắt lớn nhất của khách.
- **Đầu vào:** tệp kết quả đo đã sửa (#2712), `/paperclip/du-lieu/dieu-hanh/so-do/a1-luat2-classify-2026-12-05.jsonl`.
- **Làm:** mỗi ca ghi 1 dòng vào `docs/mong-v2/ca-dung-6-so.jsonl`: `{ca, bacDung, duKienThieu, cauHoiDung (factKey theo #2710), cauLuatNguyenVan|null, loai: THIEU_LUAT|THIEU_DU_KIEN_THAT|DU_DU_KIEN_MA_VAN_DUNG}`.
  - `THIEU_LUAT` → mở thẻ `[BỔ SUNG SỔ]` cho nhóm đó (việc B).
  - `DU_DU_KIEN_MA_VAN_DUNG` → gom theo chỗ sinh lỗi; ≥ 2 ca cùng chỗ thì sửa chỗ đó (sau cờ), cấm sửa từng ca.
  - `THIEU_DU_KIEN_THAT` → kiểm câu hỏi trả khách đúng 1–3 câu quyết định, không hỏi lan man.
- **Nghiệm thu:** 20/20 ca có dòng phân loại; với nhóm `DU_DU_KIEN_MA_VAN_DUNG`: đo lại chỉ các ca đó trên chuỗi mô hình máy thật, sai = 0.
- **Thợ:** agy (Tư lệnh) phân tích; 5060-agy đo.

### A2. 7 ca sai / không ra mã cùng bộ
- Như A1 nhưng đích là **sai = 0**: mỗi ca chỉ ra bậc sai, câu luật lẽ ra phải đọc, vì sao gói không đưa câu đó (bài học Ch.39: "gói không mang câu quyết định").
- **Nghiệm thu:** báo cáo bậc thang trên đúng 7 ca, sai = 0 hoặc chuyển sang "dừng hỏi đúng chỗ".

### A3. Báo cáo bậc thang cho PR #2709 (QT đang giữ chữ ký)
- Phần "cổng tất định đọc thêm chữ của khách" và nhãn chính sách y tế không nằm sau cờ.
- **Làm:** chạy trên .131 (có khoá LLM) bộ mẫu: ca #2517, #2695, 5 ca ERP `thongSo` dạng đối tượng, các ca Ch.39/84/85 trong `nhat-ky-khoan-c39.md`; so `main` vs sha `fd987a26eb`. Ba ô đúng/sai/dừng hỏi.
- **Nghiệm thu:** bình luận số đo trên #2709, sai không tăng so với main. Xong thì QT ký.
- **Thợ:** 5060-agy.

## B. Ưu tiên 2 — Lấp chỗ trống của móng

### B1. Từ điển tên thị trường: 55/96 chương còn lại
- Đang có thẻ #2601 (Nhóm B, gpu-agy + 5060-agy) và #2602 (Nhóm C, hitachi-agy). **Giữ nguyên chủ thẻ**, chỉ đổi thứ tự lô: đi trước các chương có trong `thu-tu-cuon-chieu` (khách hỏi nhiều) và các chương của ca A1/A2.
- **Nghiệm thu:** mỗi lô xanh `node scripts/test-tri-thuc-thuc-the.mjs` (0 lệch toạ độ trích); 2 bộ giải độc lập + trọng tài cho tên lệch; tên thiếu dữ kiện thành câu hỏi, không đoán.

### B2. Thẻ `[BỔ SUNG SỔ]` sinh ra từ A1/A2
- Nhóm thiếu câu ranh giới (ví dụ 3926 ↔ 3916 sợi monofilament ↔ 5604 chỉ cao su, nêu ở #2704/#2710): bổ sung điểm mơ hồ + câu luật nguyên văn vào hồ sơ đọc một lần của nhóm.
- **Nghiệm thu:** `node scripts/ho-so-ma/doc-mot-lan.mjs --kiem --chuong NN` = 0 lỗi; câu trích có thật (vân tay gói khớp); phản biện bằng dòng mô hình khác người đọc.

### B3. Chương 98 (457 dòng ưu đãi quốc gia) — đang nằm ngoài móng
- Đọc một lần + thực thể nút cho 457 dòng, gắn về dòng 8 số gốc ở 96 chương.
- **Nghiệm thu:** 457/457 dòng có đúng 1 thực thể nút; `test-tri-thuc-thuc-the.mjs` xanh.
- **Thợ:** gpu-agy dựng bằng máy, agy argon phản biện.

### B4. Đối chứng thêm nhóm vàng
- Hiện có 5 nhóm vàng (39.26, 40.16, 85.16, 94.05, 84.71). Thêm 5 nhóm khách hỏi nhiều nhất chưa có vàng (lấy từ `phan_loai_cong_viec`, QT cung cấp danh sách).
- Bảng vàng do Claude làm (ADR-0008), đội agy chỉ đọc và chấm; báo "N lần, sai mấy lần".

## C. Ưu tiên 3 — Nối móng vào đường khách (sau cờ, chạy bóng)

### C1. Chạy bóng nhóm 39.26 qua 3 công cụ Cổng (M2b, GĐ 3 của Móng v2)
- `tim_ma_hs`, `goi_bac`, `kiem_vet` sau cờ `TIM_MA_TRI_THUC` (`ozplugin#646`).
- **Nghiệm thu:** ca móng tay qua Cổng bằng MiniMax 3.1 Flash: 0 câu hỏi thừa, đủ 3 căn cứ, mỗi bậc ≤ 8 KB; chạy bóng ≥ 3 ngày trên câu thật, so động cơ cũ bằng bậc thang.
- **Thợ:** bậc 4 (mac-agy); QT ký.

### C2. "Ngủ đêm" (GĐ 4 Móng v2)
- Mỗi đêm: tên hàng trong câu hỏi thật của khách đi qua từ điển A/B/trọng tài; khớp thì thêm tên khác/thực thể, lệch thì vào hàng chờ mô hình mạnh soát.
- **Nghiệm thu:** báo một đêm: N tên, mấy tên chốt, mấy tên vào hàng chờ, 0 tên ghi đè kết luận của người đọc.
- **Thợ:** gpu-agy (máy) + hitachi-agy (soát).

### C3. Ảnh chụp bất biến `hs-pack@v2` (M2d, đang làm — mac-agy giữ)
- Không giao thêm người; chỉ ghi để đủ danh sách.

## D. Giữ móng không mục

### D1. Cổng chống tái phát
- Mỗi lỗi bị trả lần 2 cùng loại → thêm kiểm máy trong cùng PR, ghi phiếu `docs/tu-nang-cap/nhat-ky.md`.
- `oz-pr-auditor` báo ĐẠT không phải bằng chứng; PR phải dán lệnh + số tự đo.

### D2. Dữ liệu còn hạn
- `/api/health` hiện không trả `dataFreshness`; biểu thuế `data/tax.json` đối chiếu lần cuối 27/05/2026.
- **Làm:** khôi phục `dataFreshness` trong `/api/health`; đối chiếu biểu thuế với văn bản hiện hành (ghi số hiệu văn bản nguồn), liệt kê dòng đổi.
- **Nghiệm thu:** `/api/health` có `dataFreshness`, không mục `DUE`; PR dữ liệu so toàn biểu trước/sau, chỉ dòng có căn cứ mới đổi.

---

## Không làm trong đợt này
- Không mở mặt trận chương mới khi A1/A2 còn ca sai.
- Không đụng việc Studio (liệt kê "Loại khác", phản biện chéo lkk).
- Không gộp M-42/M-52/M-61. Không dùng tờ khai cũ / `oz-gold-final.jsonl` làm chuẩn.
- Không khoá trả phí, không Claude ngoài Opus gói Ultra.

## Báo CEO (QT tổng hợp)
Ba con số: trong N câu khách thật, mấy câu **ra mã sai**, mấy câu **phải hỏi lại**, trung bình **mấy câu hỏi** mỗi lần.
