# Giao việc Đơn vị S5 — Khế ước Vòng Khép Kín Hỏi–Đáp Phân Vai (`ERP ↔ Khách ↔ NCC`) & Tích Sản Đêm

> **Trạng thái hiện tại:** Đã hoàn tất khế ước, bộ 6 ca mẫu và cổng kiểm chứng chặng 1. Tài liệu này giao việc cho dev (lập trình viên) thực thi `PR` (đề xuất gộp mã) viết 2 mô-đun mã sản phẩm của Đơn vị `S5` và phối hợp đồng bộ với kho `erp-xnk`.

---

## 1. Phiếu việc 6 dòng chuẩn `ADR-0036` (quyết định kiến trúc đọc bản đồ trước, làm theo phiếu việc)

- **(a) Mốc:** Mốc `M3` → `M4` trong [`docs/roadmap.md`](../roadmap.md) (đưa Móng v2 ra đường `ERP` (hệ thống quản trị nguồn lực doanh nghiệp) với vòng hỏi–đáp phân vai song song từ `H3–H4` và tích sản Ngủ đêm có kiểm chứng).
- **(b) ADR:** `ADR-0013` điều 4–5 ([`docs/decisions/0013-mong-v2-da-huong.md`](../decisions/0013-mong-v2-da-huong.md)) — *"Bổ sung tên khác: Ngủ đêm chạy lô ban đêm đối chiếu từ điển không ghi đè kết luận"*; và quy tắc hiển thị theo `STATUS_MAP` (bảng ánh xạ trạng thái pháp lý) của [`docs/hop-dong/ket-qua-phan-loai.md`](../hop-dong/ket-qua-phan-loai.md) — *"Mọi kết quả khác là đề xuất"*.
- **(c) Kho đã có & ai đang nạp:** Đã có `lib/legal-basis.js` (`STATUS_MAP`), `lib/facts-khach.js` (`batFactsKhach`, `locCauHoi` tiếp nhận `facts` (dữ kiện có cấu trúc đã xác nhận)), `lib/feedback-store.js`, `lib/tri-thuc/kiem-vet.js` (`kiemVet`), và `lib/tri-thuc/ngu-dem.js` (`chayNguDem`, `kiemBatBienNguDem`); `erp-xnk` đang đọc `establishedDigits` (số chữ số được coi là đã xác định) từ `src/lib/hs/customer-view.ts` và chờ kênh phân vai câu hỏi.
- **(d) Cổng của mốc & việc này trả lời cổng nào:** Cổng của `M3`/`M4` là `0` lần sai trên nhóm bật, `0` ca hiện nhầm *"Đã xác định"* khi chưa chứng minh đủ bậc, và `0` ghi đè kết luận người đọc `M-82`; việc `S5` trả lời trực tiếp bằng `scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs` (Chặng 1 kiểm khế ước + mẫu theo `schema` (cấu trúc dữ liệu chuẩn), Chặng 2 tự bật chạy thật `6` ca mẫu trên 2 mô-đun mới).
- **(e) Một ca thật đi trọn:** Ca `s5-05` (*"Van điện từ 6V"* → `84818099` có đủ vết `bieu:8481` → `bieu:848180` → `bieu:84818099` đạt `kiemVet`) đi vào `CHO_VAO_NGU_DEM`, đối chứng ca `s5-04` (nồi cơm điện `REVIEW` (trạng thái có gợi ý chờ người khai xác nhận) dừng `bacDaChungMinh = 4`, cấm hiện 6 số) và `s5-06` (từ chối `payload` (gói dữ liệu gửi vào) mã tờ khai cũ không `idCau` (mã câu luật nguyên văn) với `TU_CHOI_THIEU_CAN_CU`).
- **(f) Việc gì dừng lại để nhường chỗ:** Dừng sửa chắp vá ngưỡng `confidence` (điểm tự tin chưa hiệu chuẩn) trong `customer-view.ts`, dừng nhận thô mã tờ khai cũ vào nền tri thức, và không đụng `PR` `#2710` đang giữ phần `factKey` (khóa dữ kiện ổn định) câu hỏi `ERP`.

---

## 2. Khuôn lệnh 6 mục chuẩn `OZV-810` (giao dev viết mã `S5`)

1. **MỤC TIÊU (1 câu):**
   Cài đặt đúng 2 mô-đun `lib/tri-thuc/phan-vai-cau-hoi.js` và `lib/tri-thuc/thu-nhan-ca-chot.js` sau cờ mặc định TẮT `hs_hoi_dap_phan_vai` để phân vai `3` người trả lời, tách `bacDaChungMinh` khỏi `results[0].hsLevel`, và chỉ đưa ca soát tay đạt `kiemVet` + `idCau` vào hàng chờ Ngủ đêm.

2. **Ô ĐẤT ĐƯỢC CHẠM:**
   - **ĐƯỢC sửa / tạo ở `PR` viết mã `S5`:**
     - `lib/tri-thuc/phan-vai-cau-hoi.js` (`ganVaiTroCauHoi`, `tinhBacDaChungMinh`)
     - `lib/tri-thuc/thu-nhan-ca-chot.js` (`thuNhanCaDaSoat`)
     - Nối sau cờ mặc định TẮT tại lớp vỏ đầu ra / tiếp nhận phản hồi (khai báo cờ mới vào `data/luat/bang-co.json` và `data/luat/dau-noi.json` đúng Luật `L1`, `L5`, `L8`)
     - **Nhắc bắt buộc trong `PR` viết mã:** thêm 1 dòng `scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs` vào `scripts/danh-sach-test.txt` (không sửa `package.json`) để chạy tự động trong `CI` (hệ thống kiểm tra tự động trên GitHub).
   - **CẤM đụng:** Không sửa tệp của `PR` `#2710`, không sửa chữ câu hỏi gốc từ `M-82` / `data/thuc-the/*.jsonl`, không bỏ qua `kiemBatBienNguDem`, không dùng ký tự phần trăm trong báo cáo đo.

3. **ĐÃ BIẾT:**
   - Hợp đồng chi tiết nằm tại [`docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md`](../hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md) và `6` ca mẫu nằm tại [`docs/hop-dong/mau/s5-hoi-dap-khep-vong.json`](../hop-dong/mau/s5-hoi-dap-khep-vong.json).
   - Tài sản tái sử dụng bắt buộc: `lib/legal-basis.js` (`STATUS_MAP`), `lib/facts-khach.js`, `lib/feedback-store.js`, `lib/tri-thuc/kiem-vet.js` (`kiemVet`), `lib/tri-thuc/ngu-dem.js` (`chayNguDem`, `kiemBatBienNguDem`), `lib/tri-thuc/ghim-toa-do.js` (`ghim`, `chu`).
   - Phối hợp liên kho với `erp-xnk`: Tư lệnh `hs-code-api` gửi thư qua hộp thư `ai-memory` (hệ thống trí nhớ chung và hộp thư liên kho, `workspace: "oz"`, `from_project: "hs-code-api"`, `to_project: "erp-xnk"`) kèm đường dẫn khế ước `docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md` và tệp mẫu để `erp-xnk` đọc `vaiTroNguoiTraLoi`, `hinhThucThuThap`, `bacDaChungMinh`, đồng thời gửi ca soát tay đủ `vetKiemTra` + `canCuCau` về cổng thu nhận.

4. **ĐẦU NỐI RÚT-CẮM:**
   - Bọc toàn bộ phần gắn thêm trường phân vai (`vaiTroNguoiTraLoi`, `hinhThucThuThap`, `canCuCau`) và `bacDaChungMinh` sau 1 đầu nối duy nhất dưới cờ mặc định TẮT `hs_hoi_dap_phan_vai` (khi tắt: đầu ra `JSON` (định dạng trao đổi dữ liệu) ở `commit` (lần lưu mã) mới trùng khớp từng băm `sha256` (mã băm kiểm tra toàn vẹn) với `origin/main` đúng Luật `L1`, trước khi bật chạy chế độ `shadow` (chạy bóng song song không đổi kết quả khách) theo Luật `L5`).

5. **HỢP ĐỒNG "XONG KHI NÀO":**
   - Chạy `node scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs` đạt cả **Chặng 1** lẫn **Chặng 2** (`6 / 6` ca mẫu `s5-01..s5-06` xanh, thoát mã `EXIT=0`, đếm qua `node scripts/dem-ca-test.mjs`).
   - Chạy thêm `node scripts/test-hop-dong-ket-qua.mjs`, `node scripts/test-bang-co.mjs`, `node scripts/test-dau-noi.mjs`, và bộ kiểm `ngu-dem` đều ra `EXIT=0`.
   - Có ảnh chụp / số đo kiểm chứng rằng khi cờ tắt thì đầu ra khớp `origin/main`, khi cờ bật thì `s5-04` ra `bacDaChungMinh = 4` (`"Dự kiến — chưa chốt"`), `s5-05` ra `CHO_VAO_NGU_DEM` với `soGhiDeKetLuan = 0`, `s5-06` ra `TU_CHOI_THIEU_CAN_CU`.

6. **TRẦN & BÀN GIAO:**
   - Tối đa `2` vòng sửa nếu kiểm toán chéo (`Người viết khác Người chấm`) trả thợ.
   - Bàn giao lại tóm tắt không quá `10` dòng kèm đường dẫn tệp, nhật ký chạy lệnh kiểm qua `dem-ca-test.mjs`, và báo lại cho `erp-xnk` qua hộp thư `ai-memory` ngay khi `PR` viết mã xanh cổng.
