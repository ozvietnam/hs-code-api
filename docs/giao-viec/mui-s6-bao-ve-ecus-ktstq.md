# Mũi giao việc S6 — Dựng mô-đun Gói Bảo Vệ Tờ Khai `ECUS` & Hồ Sơ `KTSTQ`

Tài liệu này là phiếu giao việc chuẩn cho lập trình viên (`dev`) nhận mũi **S6** để cài đặt mô-đun (`module` — khối mã độc lập) tất định `0` `LLM` (mô hình ngôn ngữ lớn) tại **`lib/tri-thuc/goi-bao-ve-to-khai.js`**, bám sát khế ước [`docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md`](../hop-dong/s6-bao-ve-ecus-va-ktstq.md) và bộ mẫu [`docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json`](../hop-dong/mau/s6-bao-ve-ecus-ktstq.json).

---

## 1. Phiếu việc 6 dòng (chuẩn `ADR-0036`)

- **(a) Mốc lộ trình:** Giai đoạn bảo vệ đầu ra khai báo hải quan tiếp nối mốc `M3` / `M4` trong [`docs/roadmap.md`](../roadmap.md) — nối chặt khâu chọn mã 8 số (đã qua kiểm vết) với khâu sinh mô tả tờ khai `ECUS` (phần mềm khai báo hải quan doanh nghiệp) / `VNACCS` (hệ thống thông quan tự động của Hải quan) tối đa `200` ký tự và đóng gói hồ sơ lưu `5` năm phục vụ `KTSTQ` (kiểm tra sau thông quan).
- **(b) Quyết định kiến trúc (`ADR`) & trích nguyên văn:**
  - `ADR-0004` ([`0004-quy-trinh-phan-loai-chuan-6-quy-tac.md`](../decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md)): *"Không có trích dẫn thì không được trả mã."* và *"Dòng 8 số có dạng \"của hàng thuộc phân nhóm X\" thì phải phân loại máy chủ tới mức X."*
  - `ADR-0013` ([`0013-mong-v2-da-huong.md`](../decisions/0013-mong-v2-da-huong.md)): *"Chỉ chốt mã khi A và B gặp nhau, C không còn câu loại trừ chưa xét, và mọi câu trích khớp toạ độ."*
  - `ADR-0001` ([`0001-luat-duong-khach-va-bang-dau-noi.md`](../decisions/0001-luat-duong-khach-va-bang-dau-noi.md)): mọi thay đổi nối vào đường khách về sau phải bọc sau cờ tắt mặc định.
- **(c) Kho đã có gì & ai đang nạp:**
  - Bộ sinh mô tả và kiểm tra `compliance` (mức độ tuân thủ quy định khai báo): `lib/describe-ecus.js` (`buildEcus`, `attrsToDeclaration`) và `lib/declaration-validator.js`.
  - Bộ gom căn cứ tất định `0` `LLM`: `lib/evidence-pack.js` (`buildEvidencePack`), `lib/legal-basis.js`, `lib/vat-reduction.js`, `lib/thue-tam-thoi.js`.
  - Bộ kiểm vết toạ độ: `lib/tri-thuc/kiem-vet.js` (`kiemVet`) và `lib/tri-thuc/ghim-toa-do.js` (`chu`).
  - Khế ước S6 và cổng máy Chặng 1 đã có sẵn tại `docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md`, `docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json`, và `scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs`.
- **(d) Cổng của mốc & việc này trả lời cổng nào:**
  - Trả lời cổng `scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs` (Chặng 1 kiểm khế ước + tài sản lõi; **Chặng 2 tự động bật** khi phát hiện tệp `lib/tri-thuc/goi-bao-ve-to-khai.js`, chạy `dungGoiBaoVeToKhai` qua toàn bộ `7` ca mẫu `s6-01`..`s6-06`).
  - Ở `PR` (đề xuất gộp mã) cài đặt code, bắt buộc thêm một dòng `scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs` vào `scripts/danh-sach-test.txt` và đo qua `node scripts/dem-ca-test.mjs`.
- **(e) Một ca thật đi trọn:**
  - Ca `s6-01` (`84137042` — bơm nước ly tâm trục ngang hoạt động bằng điện, đường kính cửa hút `100 mm`) đi trọn `buildEcus` → `kiemVet` → `buildEvidencePack` → `dungGoiBaoVeToKhai` → trả `SAN_SANG_KHAI` kèm đủ `hoSoKtstq`.
  - Ca `s6-02` (`85015229` — động cơ điện bị `buildEcus` cắt rơi `"công suất 15 kW, 3 pha"` ở đuôi vượt `200` ký tự) → bắt buộc trả `THIEU_CHU_TREN_ECUS` với `dieuKienBiRoi = ["công suất 15 kW", "3 pha"]`.
- **(f) Việc dừng lại để nhường chỗ:**
  - Không viết lại bộ sinh mô tả `ECUS` mới thay cho `lib/describe-ecus.js`.
  - Không sửa lời nhắc `LLM` đường khách (`api/`, `lib/engine-loop.js`, `lib/llm-tier.js`) trong mũi này.
  - Chưa nối vào phản hồi trực tiếp tới khách khi chưa đo qua cờ chữ thường mặc định tắt `hs_goi_bao_ve_ecus`.

---

## 2. Khuôn lệnh 6 mục (chuẩn `OZV-810`)

```text
1. MỤC TIÊU (1 câu):
   Cài đặt hàm tất định `dungGoiBaoVeToKhai` tại `lib/tri-thuc/goi-bao-ve-to-khai.js` để chặn xuất giấy chứng nhận sẵn sàng khai báo khi thiếu chốt bảng/kiểm vết, phát hiện điều kiện quyết định bị rơi khỏi ô ECUS 200 ký tự, và đóng gói hồ sơ KTSTQ lưu 5 năm neo đúng ngày đăng ký tờ khai.

2. Ô ĐẤT ĐƯỢC CHẠM:
   - ĐƯỢC tạo/sửa trong PR code: `lib/tri-thuc/goi-bao-ve-to-khai.js`, bài kiểm đơn vị (nếu cần tách thêm), và thêm đúng 1 dòng `scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs` vào `scripts/danh-sach-test.txt`.
   - CẤM đụng: `api/classify.js`, `lib/engine-loop.js`, `lib/llm-tier.js`, `data/prompts/`, `data/oz-export/`, `AGENTS.md`, hoặc sửa ngược khế ước `docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md` khi chưa có PR khế ước riêng.

3. ĐÃ BIẾT:
   - Khế ước chi tiết: `docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md`.
   - Tệp 7 ca mẫu: `docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json`.
   - Lõi tái sử dụng đã kiểm chứng chạy 0 lỗi: `lib/describe-ecus.js` (`buildEcus`, `attrsToDeclaration`), `lib/declaration-validator.js`, `lib/evidence-pack.js` (`buildEvidencePack`), `lib/legal-basis.js`, `lib/tri-thuc/kiem-vet.js` (`kiemVet`), `lib/vat-reduction.js`, `lib/thue-tam-thoi.js`.
   - Lưu ý: đầu vào và đầu ra tuân thủ quy tắc không chứa ký tự phần trăm; nếu `attrs.tinhTrang` là `"Mới chưa qua sử dụng"`, tránh để bộ lọc sinh chữ phần trăm ra chuỗi ECUS.

4. ĐẦU NỐI RÚT-CẮM:
   - Giữ `lib/tri-thuc/goi-bao-ve-to-khai.js` tách rời thành 1 mô-đun thuần túy (`0` LLM, `0` mạng).
   - Khi nối vào đường sản phẩm ở PR sau, bọc sau cờ dự kiến chữ thường `hs_goi_bao_ve_ecus` (chỉ đăng ký `data/luat/bang-co.json` ở PR bật cờ có đo kiểm đầy đủ).

5. HỢP ĐỒNG "XONG KHI NÀO":
   - Chạy `node scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs` đạt cả Chặng 1 lẫn Chặng 2 (toàn bộ 7 ca mẫu xanh, EXIT=0).
   - Đếm ca thật bằng `node scripts/dem-ca-test.mjs` không có ca bỏ qua hay hạ chuẩn.
   - Đã cập nhật `scripts/danh-sach-test.txt` ở PR code để cổng máy chạy trong hệ thống kiểm tra tự động (`CI`).
   - Toàn bộ mã và tài liệu không chứa ký tự phần trăm, không chứa dữ liệu khách hàng thật, và có mã băm `sha256` (mã băm kiểm toàn vẹn dữ liệu) trong `hoSoKtstq`.

6. TRẦN & BÀN GIAO:
   - Tối đa 2 vòng sửa theo nhận xét kiểm toán độc lập (`Người viết` khác `Người chấm`); không tự gộp `PR` (không chạy `gh pr merge`).
   - Bàn giao tóm tắt <= 10 dòng gồm: danh sách tệp đã tạo/sửa, kết quả `dem-ca-test.mjs`, xác nhận đã thêm vào `scripts/danh-sach-test.txt`, và `commit` (lượt lưu mã nguồn) cuối cùng trên nhánh `agy/...`.
```

---

## 3. Ghi chú kỹ thuật cho lập trình viên khi nhận mũi S6

1. **Khớp điều kiện quyết định trên chuỗi `ECUS` `<= 200` ký tự (Khóa 2):**
   - Chuẩn hóa `Unicode NFC` (chuẩn ghép dấu tiếng Việt), chữ thường, gom khoảng trắng và chuẩn hóa khoảng trắng giữa số với đơn vị (`15kW` tương đương `15 kW`).
   - Hỗ trợ nhận diện điều kiện ngưỡng số dạng `<tên chỉ tiêu> <= <ngưỡng> <đơn vị>` (ví dụ `"đường kính cửa hút <= 200 mm"` được coi là đạt khi trong `moTa200KyTu` có `"đường kính cửa hút 100 mm"` vì `100 <= 200`).
   - Nếu `moTa200KyTu` không truyền sẵn trong `dauVao`, tự gọi `buildEcus(maHs, attrs)` để lấy `description`, `level`, `score`, `missing`.
2. **Neo ngày đăng ký tờ khai (Khóa 3):**
   - Chuyển `ngayDangKyToKhai` (`YYYY-MM-DD`) thành mốc thời gian giờ Việt Nam (`+07:00`) truyền vào `vatReductionOf(row, now)` và `mfnTemporaryOf(maHs, { baseRate: row.mfn, now })` để không lệch qua nửa đêm ngày `2026-12-31` của `174/2025/NĐ-CP` và `43/2026/NQ-CP`.
   - Kiểm tra sự có mặt của `C/O` (giấy chứng nhận xuất xứ hàng hóa), `VAT` (thuế giá trị gia tăng), `MFN` (thuế nhập khẩu ưu đãi tối huệ quốc) tại đúng ngày khai để ghi vào `hoSoKtstq.thueTaiNgayKhai`.
3. **Danh mục lưu `5` năm khi có máy chủ (`84313120` → `8428.10.31`):**
   - Khi `mayChuBatBuoc` có mặt (hoặc tên dòng trong `data/tax.json` có cụm `"Của hàng hóa thuộc phân nhóm"`), bắt buộc chèn vào `hoSoKtstq.hoSoLuu5Nam` yêu cầu lưu chứng từ kỹ thuật/hợp đồng chứng minh máy chủ đúng phân nhóm phụ thuộc (như ca `s6-06`).
4. **Cập nhật sổ test ở `PR` code:**
   - Nhớ thêm dòng `scripts/test-hop-dong-s6-bao-ve-ecus-ktstq.mjs` vào `scripts/danh-sach-test.txt` trong `PR` cài đặt `lib/tri-thuc/goi-bao-ve-to-khai.js` (riêng `PR` khế ước hiện tại chưa chạm `scripts/danh-sach-test.txt` theo ranh giới sở hữu tệp).
