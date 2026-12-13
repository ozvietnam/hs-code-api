# Mũi giao việc S7 — Nối bộ đi bậc vào tầng hội thoại (`lib/tri-thuc/hoi-thoai.js`) và dựng thước đo khách giả lập (`scripts/do-hoi-thoai.mjs`)

> **Trạng thái hiện tại:** Đã có khế ước, `8` ca mẫu, `14` ca phản chứng, cổng kiểm qua cả hai chặng, và lõi thuần `lib/tri-thuc/hoi-thoai.js` (`moSoCa`, `kiemBangChung`, `nhanTraLoi`, `quyetLoiRa`) cùng `scripts/test-hoi-thoai.mjs`. Phiếu này giao dev phần còn thiếu: nối bộ đi bậc vào sổ ca, ba người trả lời giả lập và kịch bản đo. Chưa nối vào đường khách nào.

---

## 1. Phiếu việc 6 dòng (chuẩn `ADR-0036`)

- **(a) Mốc lộ trình:** Sau Móng v2 trong [`docs/roadmap.md`](../roadmap.md): đưa đường không LLM và bộ đi bậc ra thành một cuộc hội thoại có luật dừng, đo được, trước khi nối Cổng.
- **(b) Quyết định kiến trúc & trích nguyên văn:**
  - `ADR-0018` ([`0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md`](../decisions/0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md)): *"Máy quyết, người trả lời chỉ đưa dữ kiện."* và *"Dừng theo chứng cứ, năm lối ra."*
  - `ADR-0012` ([`0012-di-bang-may-di-llm-tra-loi.md`](../decisions/0012-di-bang-may-di-llm-tra-loi.md)): *"Người trả lời chỉ trả lời **câu dữ kiện** (có / không / không rõ)."*
- **(c) Kho đã có & ai đang nạp:** `lib/tri-thuc/bo-di-bac` (`diBacPhanLoai`, `anhXaHopDongKetQua`), `lib/hop-dong-cau-hoi.js`, `lib/facts-khach.js`, `lib/tri-thuc/phan-vai-cau-hoi.js`, `lib/tri-thuc/kiem-vet.js`, `lib/tri-thuc/cac-truong-hop.js`, `scripts/di-bang/di-bang.mjs` (`kiemHopLeBangChung`), `lib/tri-thuc/chia-doi-tb-tchq.js` (bộ thử sạch). Trạm `mac-agy` đang làm phần chương theo thẻ #2995; S7 không đụng các tệp đó.
- **(d) Cổng của mốc & việc này trả lời cổng nào:** Bốn số phải bằng `0` của thước đo (`chotSai`, `treo`, `cauThamChieu`, `duKienKhongBangChung`) và `0` vi phạm bất biến ở `scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs` chặng 2.
- **(e) Một ca thật đi trọn:** Ca `s7-01` rồi `s7-02` (*"Bóng đèn LED 9W"*): lượt đầu `DUNG_HOI` một câu về đầu đèn, khách trả lời "Đuôi xoáy E27", lượt hai `CHOT` `85395210` với vết `bieu:8539` → `bieu:85395` → `bieu:853952` → `bieu:85395210` đạt `kiemVet`. Đối chứng ca `s7-03`: cùng câu trả lời nhưng lời trích không có trong lời khách thì không được chốt.
- **(f) Việc gì dừng lại để nhường chỗ:** Dừng thêm ngưỡng điểm tự tin để quyết chốt hay hỏi; dừng thêm nơi dựng câu hỏi mới (Luật `L2`); không mở rộng lưới tìm nhóm thêm trong mũi này.

---

## 2. Khuôn lệnh 6 mục (chuẩn `OZV-810`)

1. **MỤC TIÊU (1 câu):**
   Viết phần nối bộ đi bậc vào sổ ca (điền `ungVien`, `vet`, `cauCoTheHoi` kèm `giu[]`, `trangThaiBoDiBac` sau mỗi lượt) và `scripts/do-hoi-thoai.mjs` đúng đặc tả thước đo, để đếm được số ca chốt sai, số câu hỏi và số ca treo trên bộ thử sạch. Lõi `lib/tri-thuc/hoi-thoai.js` đã có: chỉ sửa khi khế ước đổi.

2. **Ô ĐẤT ĐƯỢC CHẠM:**
   - **ĐƯỢC tạo / sửa:**
     - `lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js` (mới: gọi `diBacPhanLoai`, điền sổ ca, suy `giu[]` cho từng lựa chọn)
     - `lib/tri-thuc/khach-gia-lap.js` (mới: ba người trả lời `IM_LANG`, `TIEN_TRI`, `MO_HINH`)
     - `scripts/do-hoi-thoai.mjs` (mới), `scripts/test-noi-hoi-thoai.mjs` (mới)
     - `scripts/danh-sach-test.txt`: thêm dòng cho tệp test mới (dòng của cổng S7 và của `scripts/test-hoi-thoai.mjs` đã có sẵn)
     - `lib/tri-thuc/hoi-thoai.js`: chỉ sửa cùng lúc với khế ước, tệp mẫu và cổng
     - Khi nối vào một đường: khai cờ trong `data/luat/bang-co.json`, đầu nối trong `data/luat/dau-noi.json` (Luật `L1`, `L4`, `L5`, `L8`)
   - **CẤM đụng:** `lib/tri-thuc/bo-di-bac/*` (chỉ gọi, không sửa), `lib/hop-dong-cau-hoi.js`, `lib/legal-basis.js`, tệp của thẻ #2995 (`lib/tri-thuc/ho-so-doc.js`, `lib/tri-thuc/goi-bac.js`, kho thực thể), chữ câu hỏi của sổ tay. Không dùng ký tự phần trăm trong mã, tài liệu và báo cáo đo.

3. **ĐÃ BIẾT:**
   - Khế ước: [`docs/hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md`](../hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md). Ca mẫu: [`docs/hop-dong/mau/s7-tang-hoi-thoai.json`](../hop-dong/mau/s7-tang-hoi-thoai.json). Thước đo: [`docs/van-hanh/thuoc-do-hoi-thoai.md`](../van-hanh/thuoc-do-hoi-thoai.md).
   - Bộ kiểm bất biến `kiemLoiRa` trong `scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs` là bản viết bằng mã của luật dừng; đọc nó trước khi viết `quyetLoiRa`.
   - Luật bằng chứng đã có bản chạy thật ở `scripts/di-bang/di-bang.mjs` (`kiemHopLeBangChung`, bằng chứng hỏng thì đổi thành không rõ). Đưa đúng luật đó vào `lib/`, không đổi nghĩa.
   - Bộ đi bậc trả `cauHoi` dạng `{khoa, noiDung, luaChon[{value,labelVi}], canCuCau[{idCau}]}` và chưa có `giu[]` cho từng lựa chọn. `giu[]` là phần phải thêm ở S7 (suy từ nhánh mà lựa chọn dẫn tới), không sửa bộ đi bậc.
   - Bộ `thu-sach-hai-phan` đếm ngày 13/12/2026 được `1.815` ca. Bộ `4so-phan-van` có `44` ca.
   - CEO đã quyết năm điểm ngày 13/12/2026 (`ADR-0018` mục "CEO đã quyết"): tối đa `4` lượt hỏi, mỗi lượt `3` câu; hết lượt chỉ trả bảng rẽ nhánh; khách không rõ thì gợi ý "Hỏi chuyên gia OZ"; vai `MO_HINH` đo bằng MiniMax, Gemini Flash (bản miễn phí) và mô hình bé nhất chạy được trên card RTX 5060 Ti 16 GB. Các trần là hằng số đặt tên trong `lib/tri-thuc/hoi-thoai.js`, đổi một chỗ.

4. **ĐẦU NỐI RÚT-CẮM:**
   - Mũi này **không nối đường khách**. Mô-đun và kịch bản đo chạy độc lập.
   - Khi nối (mũi sau): một đầu nối duy nhất sau cờ mặc định tắt `hs_tang_hoi_thoai`; tắt cờ thì đầu ra trùng từng byte với bản chính; có chế độ bóng theo Luật `L5`.

5. **HỢP ĐỒNG "XONG KHI NÀO":**
   - `node scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs` đạt cả chặng 1 lẫn chặng 2 (`8 / 8` ca mẫu), `EXIT=0`, đếm bằng `node scripts/dem-ca-test.mjs`.
   - `node scripts/test-hoi-thoai.mjs` vẫn xanh; tệp test mới xanh, có ca 40.000 từ lặp dưới 2 giây cho mọi biểu thức chính quy chạm lời khách (Luật 9, quy tắc 6b).
   - `node scripts/do-hoi-thoai.mjs --nguoi=IM_LANG --buoc=1` và `--nguoi=TIEN_TRI --buoc=1` chạy hết bộ, `chotSai = 0`, `treo = 0`, `cauThamChieu = 0`, `duKienKhongBangChung = 0`, `EXIT=0`. Báo đủ các số ở mục 5 của đặc tả, kèm `20` ca đầu của từng loại lỗi.
   - Phản chứng hai chiều: tắt phép kiểm bằng chứng thì `duKienKhongBangChung` phải khác `0` và kịch bản thoát mã `1`; bật lại thì về `0`.
   - Các bộ liên quan vẫn xanh: `test-cac-truong-hop`, `test-tri-thuc-bo-di-bac`, `test-hop-dong-ket-qua`, `test-cau-hoi-co-can-cu`, `test-bang-co`, `test-dau-noi`, `test-danh-sach-test`.

6. **TRẦN & BÀN GIAO:**
   - Tối đa `2` vòng sửa nếu kiểm toán chéo trả thợ.
   - Bàn giao không quá `10` dòng: đường dẫn tệp, nhật ký lệnh đo qua `dem-ca-test.mjs`, bảng số của `IM_LANG` và `TIEN_TRI`, danh sách ca `cauBay` và `coDieuKienLot`. Báo trên thẻ giao việc và một dòng lên hộp thư `bus/` của `oz-infra-codex` cho `gd-hs-code-api`.
   - Gặp chỗ khế ước không đủ rõ hoặc trái với mã đang chạy thì **dừng và hỏi trên thẻ**, không tự chọn nghĩa.
