# Mũi giao việc S4: Ma trận trọng số rủi ro hải quan (`0` LLM)

> Tài liệu giao việc chính thức cho dev (kỹ sư phát triển) nhận mũi **S4** theo khế ước [`docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md`](../hop-dong/s4-trong-so-rui-ro-hai-quan.md). Đọc trọn phiếu việc và khuôn lệnh trước khi mở nhánh `agy/...` (nhánh làm việc riêng tách từ `origin/main`).

---

## 1. Phiếu việc 6 dòng (chuẩn `ADR-0036`)

- **(a) Mốc:** Mốc `M3` và `M4` trong [`docs/roadmap.md`](../roadmap.md) (sau bước `H4` đi bậc 4 → 6 → 8 và trước bước `H5` bật cuốn chiếu ra đường ERP — hệ thống quản trị doanh nghiệp).
- **(b) ADR:** [`ADR-0013`](../decisions/0013-mong-v2-da-huong.md) điều 1 và điều 5 — trích nguyên văn: `"F: tiền lệ (chỉ để đối chiếu)"` và `"Cổng đưa gói theo bậc, LLM chọn"` (kèm quy trình pháp lý chuẩn trong [`ADR-0004`](../decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md)).
- **(c) Kho đã có:** `lib/fta.js` (`ftaChoXuatXu`, `16` FTA — hiệp định thương mại tự do — và `RCEP` — Hiệp định Đối tác Kinh tế Toàn diện Khu vực — nhóm `A–F`), `lib/acfta.js` (`acftaForOrigin`), `lib/tax-lookup.js` (`buildTaxLookup`), `lib/vat-reduction.js` (`174/2025/NĐ-CP`), `lib/thue-tam-thoi.js` (`43/2026/NQ-CP`), `lib/rui-ro-phan-loai.js` (`tinHieuDanhMuc` nhãn `QD_2079_BAC_C`), `lib/kiem-truoc-chot.js` (`tienLeNguoc`), `lib/plhq-registry.js` (`registryReview`). Hiện các mảnh này nằm rời ở đường tra thuế và bước tiền chốt, chưa có một lớp tổng hợp `4` lớp trọng số rủi ro chuẩn hoá trả kèm kết quả phân loại.
- **(d) Cổng của mốc:** Chạy `node scripts/kiem-hop-dong-s4-trong-so-rui-ro.mjs` (Chặng 1 kiểm hợp đồng + dữ liệu thật, Chặng 2 tự bật khi có `lib/tri-thuc/trong-so-rui-ro.js`) kèm `node scripts/dem-ca-test.mjs` cho kết quả `EXIT=0`, `0` ca đỏ, `0` ký tự phần trăm, `0` cờ lạ. Khi nộp PR (đề xuất gộp mã) cài mã thật, phải thêm một dòng trỏ tệp kiểm thử vào `scripts/danh-sach-test.txt` (cổng CI — tích hợp liên tục — tự chạy).
- **(e) Một ca thật đi trọn:** Ca `s4-02` (`85369094` mức MFN — thuế suất ưu đãi tối huệ quốc — bằng `25` đấu `85369012` mức MFN bằng `0` cho chân pin bấm cos bằng đồng mạ thiếc, kèm `TB-TCHQ` — thông báo kết quả phân loại của Tổng cục Hải quan — ngược chiều `3055/TB-TCHQ`, `6201/TB-TCHQ`) và ca `s4-01` (`39076100` xuất xứ `CN` dính loại trừ `ACFTA` `0 (-CN)` nhưng tối ưu sang `RCEP-CN` mức `0`).
- **(f) Việc dừng lại:** Dừng việc tự ý đổi `maChinh` khi gặp tiền lệ ngược chiều hay chênh thuế; dừng việc đẩy nhãn `QD_2079_BAC_C` vào `canCuPhapLy`; dừng việc kết luận `"hết trách nhiệm"` khi cột `cs` (chính sách) trống nhưng bản chất hàng thuộc diện quản lý của `NĐ 37/2026/NĐ-CP`.

---

## 2. Khuôn lệnh giao việc 6 mục (chuẩn `OZV-810`)

```text
1. MỤC TIÊU (1 câu):
   Xây dựng mô-đun tất định 0 LLM (mô hình ngôn ngữ lớn) tại `lib/tri-thuc/trong-so-rui-ro.js`
   (hàm `tinhTrongSoRuiRo`) tính đủ 4 lớp trọng số rủi ro hải quan theo đúng khế ước S4,
   làm xanh toàn bộ Chặng 1 và Chặng 2 của `scripts/kiem-hop-dong-s4-trong-so-rui-ro.mjs`.

2. Ô ĐẤT ĐƯỢC CHẠM:
   - ĐƯỢC tạo/sửa ở PR (đề xuất gộp mã) triển khai mã:
     · `lib/tri-thuc/trong-so-rui-ro.js` (mô-đun S4 mới);
     · `scripts/danh-sach-test.txt` (BẮT BUỘC bổ sung dòng chạy kiểm thử của S4 ở PR code — không sửa `package.json`);
     · Khi đấu nối vào đường khách ở PR tiếp theo (sau khi có số đo): khai công tắc mặc định TẮT
       (chuyển từ tên dự kiến `hs_trong_so_rui_ro_thue` sang tên cờ chính thức) vào `data/luat/bang-co.json`
       và `data/luat/dau-noi.json` theo Luật L1, L4, L8.
   - CẤM đụng:
     · Không sửa đổi `lib/engine-loop.js`, `lib/classify.js`, `lib/llm-tier.js` hoặc prompt (lời dặn mô hình)
       trong cùng PR dựng mô-đun S4 (tách PR hạ tầng/lõi khỏi PR đấu nối đường khách);
     · Không sửa dữ liệu gốc `data/tax.json`, `data/precedents.json`, `data/thuc-the/*`;
     · Không tự ý sửa quy luật trong `lib/fta.js`, `lib/acfta.js`, `lib/kiem-truoc-chot.js`, `lib/rui-ro-phan-loai.js`.

3. ĐÃ BIẾT:
   - Khế ước đầy đủ nằm tại `docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md`.
   - Bộ 7 ca mẫu đã kiểm chứng dữ liệu thật nằm tại `docs/hop-dong/mau/s4-trong-so-rui-ro.json`
     (39076100, 85369094 vs 85369012, 84433940, 10019911, tách QD_2079_BAC_C, 27073000 qua mốc 2026-12-31, 54023310 CBPG).
   - Các hàm có sẵn để gọi qua `adapter` (đầu nối rút-cắm): `ftaChoXuatXu`, `acftaForOrigin`, `buildTaxLookup`,
     `mfnTemporaryOf`, `vatReductionOf`, `tinHieuDanhMuc`, `trangThaiDanhMuc`, `tienLeNguoc`, `registryReview`.
   - Lưu ý Luật L6: chưa có dữ liệu / chưa nạp phải trả `CHUA_KIEM`, cấm trả `KHONG_CO`.
   - Lưu ý Luật 7a: `QD_2079_BAC_C` không bao giờ vào `canCuPhapLy` hoặc `girRulesApplied`.

4. ĐẦU NỐI RÚT-CẮM (adapter):
   Bọc toàn bộ phụ thuộc vào các mô-đun bên dưới trong `lib/tri-thuc/trong-so-rui-ro.js`,
   cho phép tiêm `tienLeNguocFn`, `tinHieuDanhMucFn`, `trangThaiDanhMucFn`, `now` qua tham số `tuyChon`
   để kiểm thử đơn vị chạy ngoại tuyến không phụ thuộc mạng hay Postgres (cơ sở dữ liệu).

5. HỢP ĐỒNG "XONG KHI NÀO":
   - `node scripts/kiem-hop-dong-s4-trong-so-rui-ro.mjs > /tmp/oz-s4.log 2>&1; echo "EXIT=$?" >> /tmp/oz-s4.log`
   - `node scripts/dem-ca-test.mjs /tmp/oz-s4.log` trả `XANH` (cả Chặng 1 lẫn Chặng 2 tự bật đều `0 failed`, `EXIT=0`).
   - `node scripts/test-bang-co.mjs` và `node scripts/test-dau-noi.mjs` đều xanh nếu có đụng cờ hoặc đấu nối.
   - Độ trễ xử lý tất định < 50 ms mỗi ca trên máy dev (máy phát triển) khi bộ đệm dữ liệu đã nạp.

6. TRẦN & BÀN GIAO:
   - Tối đa 2 vòng sửa theo nhận xét của kiểm toán viên độc lập (`oz-pr-auditor`, quy tắc Người viết khác Người chấm).
   - Không chạy `npm test` toàn kho 26 phút trên Mac; lấy tổng kết toàn bộ từ GitHub Actions CI (`test-all.yml`).
   - Bàn giao tóm tắt <= 10 dòng kèm danh sách tệp thay đổi, kết quả `dem-ca-test.mjs` và đường dẫn PR (đề xuất gộp mã) trên nhánh `agy/...`.
```

---

## 3. Ghi chú quan trọng về `scripts/danh-sach-test.txt`

Theo quy ước trong [`AGENTS.md`](../../AGENTS.md): *"Thêm test mới = thêm một dòng vào `scripts/danh-sach-test.txt`, không sửa `package.json`."*
- Ở PR (đề xuất gộp mã) **khế ước** hiện tại, chỉ giữ phạm vi `4` tệp hợp đồng nên chưa sửa `scripts/danh-sach-test.txt`.
- Ở PR **triển khai mã** `lib/tri-thuc/trong-so-rui-ro.js`, dev **bắt buộc** mở thêm một dòng gọi `scripts/kiem-hop-dong-s4-trong-so-rui-ro.mjs` (hoặc script test mới tương ứng) trong `scripts/danh-sach-test.txt` để hệ thống CI (tích hợp liên tục) tự động bảo vệ hợp đồng S4 cho mọi commit (lần lưu mã) sau này.
