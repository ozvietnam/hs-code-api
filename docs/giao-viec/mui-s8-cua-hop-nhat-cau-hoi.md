# Mũi giao việc S8 — Nối các nguồn câu hỏi còn lại vào cửa hợp nhất (`lib/tri-thuc/cua-cau-hoi.js`) và đo lại độ phủ

> **Trạng thái hiện tại:** Đã có khế ước, `10` ca mẫu, `17` ca phản chứng (mỗi mã vi phạm một ca), cổng kiểm ba chặng, lõi `lib/tri-thuc/cua-cau-hoi.js` với hai đầu đọc (`SO_TAY`, `SOI_TRUC`), thước đo `scripts/do-phu-cau-hoi.mjs` và `scripts/test-cua-cau-hoi.mjs`. Phiếu này giao dev phần còn thiếu: bốn đầu đọc cho các nguồn đã có sẵn trong kho và báo cáo độ phủ sau từng đầu đọc. Chưa nối vào đường khách nào.

---

## 1. Phiếu việc 6 dòng (chuẩn `ADR-0036`)

- **(a) Mốc lộ trình:** Sau tầng hội thoại S7 trong [`docs/roadmap.md`](../roadmap.md): cấp cho sổ ca một danh sách câu hỏi dữ kiện đúng khuôn, lấy từ kho đã có, trước khi nối Cổng.
- **(b) Quyết định kiến trúc & trích nguyên văn:**
  - `ADR-0019` ([`0019-cua-hop-nhat-cau-hoi.md`](../decisions/0019-cua-hop-nhat-cau-hoi.md)): *"Không đúc kho mới. Dựng một cửa duy nhất giữa kho câu hỏi và tầng hội thoại."* và *"Đầu đọc là đơn vị cắm thêm."*
  - `ADR-0012` ([`0012-di-bang-may-di-llm-tra-loi.md`](../decisions/0012-di-bang-may-di-llm-tra-loi.md)): *"Người trả lời chỉ trả lời **câu dữ kiện** (có / không / không rõ)."*
- **(c) Kho đã có & ai đang nạp:** `data/ho-so-ma/lop-di-bang/` (`10` chương, đã có tên trong `data/lop-kho.json`), `data/ho-so/ranh-gioi/` (`2.140` bản đã duyệt), `tieuChi6` và `dong8` của `data/so-tay/`, các bảng quyết định, `data/do-thi/ban-do-4so` (`372` nhóm, nhãn `AI_NHAP`). Trạm `mac-agy` đang làm phần nối S7 theo thẻ #3002; S8 không đụng các tệp đó.
- **(d) Cổng của mốc & việc này trả lời cổng nào:** `0` vi phạm bất biến ở `scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs`, và hai số của `scripts/do-phu-cau-hoi.mjs` phải tăng so với số gốc ngày 13/12/2026: ca tách được nhóm đúng khỏi mọi đối thủ (`53` với `5` nhóm đọc đầu, `222` với `3` nhóm) và cặp đã có câu tách (`2.727` trên `8.144`; `1.282` trên `3.790`).
- **(e) Một ca thật đi trọn:** Ca `s8-02` (*"Thép không hợp kim cán phẳng"*, ứng viên `7210`, `7212`, `7208`, `7209`): cửa trả câu chiều rộng, câu phủ mạ, câu cách cán; áp câu trả lời "dưới 600 mm" ở ca `s8-05` thì chỉ còn `7212`, ba nhóm kia vào phần bị loại kèm căn cứ là chữ tên nhóm, mã `8544` ngoài phạm vi không bị đụng tới.
- **(f) Việc gì dừng lại để nhường chỗ:** Dừng đúc thêm câu hỏi mới theo từng nhóm; dừng thêm nơi dựng chữ câu hỏi (Luật `L2`); chưa viết lại câu tham chiếu trong mũi này.

---

## 2. Khuôn lệnh 6 mục (chuẩn `OZV-810`)

1. **MỤC TIÊU (1 câu):**
   Viết bốn đầu đọc `LOP_DI_BANG`, `RANH_GIOI_PN6`, `SO_TAY_BAC_SAU`, `BANG_QUYET_DINH` (và `BAN_DO_4SO` nếu còn sức) đổi câu của nguồn sang khuôn chung của khế ước S8, đăng ký vào `DAU_DOC`, rồi đo lại độ phủ sau từng đầu đọc.

2. **Ô ĐẤT ĐƯỢC CHẠM:**
   - **ĐƯỢC tạo / sửa:**
     - `lib/tri-thuc/dau-doc-cau-hoi/<tên>.js` (mới, mỗi đầu đọc một tệp) và dòng đăng ký trong `DAU_DOC` của `lib/tri-thuc/cua-cau-hoi.js`
     - `docs/hop-dong/mau/s8-cua-hop-nhat-cau-hoi.json`: thêm ít nhất một ca mẫu cho mỗi đầu đọc mới
     - `scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs`: thêm phép kiểm "nhánh khớp bản ghi gốc" cho từng nguồn mới, theo mẫu của `SO_TAY`
     - `scripts/test-cua-cau-hoi.mjs`, và `scripts/danh-sach-test.txt` nếu thêm tệp test
     - `scripts/do-phu-cau-hoi.mjs`: chỉ thêm tên nguồn mới vào mặc định của `--nguon`
     - `data/lop-kho.json`: nếu đầu đọc mở một kho chưa có tên ở đó
   - **CẤM đụng:** lõi gộp, lọc, xếp và `apDungTraLoi` trong `lib/tri-thuc/cua-cau-hoi.js` (chỉ sửa cùng lúc với khế ước, tệp mẫu và cổng, và phải hỏi trước trên thẻ); `lib/hop-dong-cau-hoi.js`; `lib/tri-thuc/soi-truc.js`; `lib/tri-thuc/hoi-thoai.js`; chữ câu hỏi và nhãn độ tin trong mọi kho dữ liệu. Không dùng ký tự phần trăm trong mã, tài liệu và báo cáo đo.

3. **ĐÃ BIẾT:**
   - Khế ước: [`docs/hop-dong/s8-cua-hop-nhat-cau-hoi.md`](../hop-dong/s8-cua-hop-nhat-cau-hoi.md), mục 4 là luật của đầu đọc. Hai đầu đọc mẫu nằm ngay trong `lib/tri-thuc/cua-cau-hoi.js`.
   - `giu[]` phải lấy từ dữ liệu gốc: `nut` của lớp đi bảng, trường nhánh của ranh giới, dòng mã của `dong8`. Không đọc từ chữ hiển thị.
   - Bậc mã: câu của `RANH_GIOI_PN6` và `SO_TAY_BAC_SAU` phân biệt mã 6 và 8 số. `cauTachDuoc` và `apDungTraLoi` đã xử lý mã dài hơn 4 số theo tiền tố; thước đo hiện chỉ đo bậc 4 số, nên báo cáo thêm số câu theo bậc.
   - Vai người trả lời và hình thức thu thập: dùng `ganVaiTroCauHoi` của `lib/tri-thuc/phan-vai-cau-hoi.js`, không tự đặt.
   - Bảng quyết định chưa duyệt và bản đồ 4 số giữ nhãn gốc, nên sẽ bị cửa lọc với `NGUON_CHUA_DUYET`. Đó là kết quả đúng; cứ báo số bị lọc.
   - Số gốc và mười cặp nhóm chưa có câu tách gặp nhiều nhất ghi ở `ADR-0019`.
   - Khoảng `1.760` câu của sổ tay bị lọc vì là câu tham chiếu. Mũi này **không** viết lại chúng; chỉ đếm.

4. **ĐẦU NỐI RÚT-CẮM:**
   - Mũi này **không nối đường khách**. Đầu đọc chỉ được gọi qua `hopNhatCauHoi` và thước đo.
   - Khi nối (mũi sau, cùng S7): một đầu nối duy nhất sau cờ mặc định tắt `hs_cua_cau_hoi`; tắt cờ thì đầu ra trùng từng byte với bản chính; có chế độ bóng theo Luật `L5`.

5. **HỢP ĐỒNG "XONG KHI NÀO":**
   - `node scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs` đạt cả ba chặng, `EXIT=0`, đếm bằng `node scripts/dem-ca-test.mjs`.
   - `node scripts/test-cua-cau-hoi.mjs` xanh; mọi biểu thức chính quy mới chạm chữ câu hỏi hoặc lời khách có ca `40.000` từ lặp dưới `2` giây (Luật 9, quy tắc 6b).
   - `node scripts/do-phu-cau-hoi.mjs --buoc=1 --n=5` và `--n=3` chạy hết bộ sau **từng** đầu đọc; báo bảng trước và sau cho `tachHet`, `capCoCauTach`, số câu theo nguồn, số bị lọc theo lý do, và mười lăm cặp chưa có câu tách gặp nhiều nhất.
   - Phản chứng hai chiều cho mỗi đầu đọc: cố ý đảo nhánh của một câu thì cổng phải bắt được; trả lại thì xanh.
   - Các bộ liên quan vẫn xanh: `kiem-hop-dong-s7-tang-hoi-thoai`, `test-hoi-thoai`, `test-cau-hoi-co-can-cu`, `test-hop-dong-ket-qua`, `test-cac-truong-hop`, `test-bang-co`, `test-dau-noi`, `test-danh-sach-test`.

6. **TRẦN & BÀN GIAO:**
   - Tối đa `2` vòng sửa nếu kiểm toán chéo trả thợ. Mỗi đầu đọc một PR riêng cũng được.
   - Bàn giao không quá `10` dòng: đường dẫn tệp, nhật ký lệnh đo qua `dem-ca-test.mjs`, bảng trước và sau, danh sách câu bị lọc với `KHONG_RO_NHANH` của nguồn mới. Báo trên thẻ giao việc và một dòng lên hộp thư `bus/` của `oz-infra-codex` cho `gd-hs-code-api`.
   - Gặp chỗ khế ước không đủ rõ, hoặc nguồn có dạng câu mà khuôn chung không chứa được, thì **dừng và hỏi trên thẻ**, không tự chọn nghĩa và không tự mở rộng khuôn.
