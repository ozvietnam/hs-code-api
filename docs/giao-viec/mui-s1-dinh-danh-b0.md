# Mũi S1: Thi công khế ước Định danh thực chứng đa phương thức B0 trước Cửa A

## 1. Phiếu việc 6 dòng chuẩn ADR-0036

- **Mốc:** `M3` (kế hoạch hành động đưa Móng v2 ra đường hệ thống quản lý đơn nội bộ `ERP` — phần mềm điều hành xuất nhập khẩu — bước `H3`: nối tầng hiểu hàng trước Cửa A trong `docs/roadmap.md`).
- **ADR:** [ADR-0013](../decisions/0013-mong-v2-da-huong.md) (kiến trúc Móng v2 đa hướng tách hiểu hàng trước Cửa A), [ADR-0004](../decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md) (6 Quy tắc và phép đo bậc thang `T1`/`T2`/`T3`).
- **Kho đã có:** `lib/ho-so/dinh-danh-san.js` (`chuanDinhDanh`, `tuDinhDanhSan`), `lib/zh-specs.js` (`extractZhSpecs`), `lib/bieu-thue-zh.js` (`tenZhOf`, `tenZhChaOf`), `lib/identify.js`, `lib/image-facts.js`, `lib/extract-specs.js`, `lib/xac-minh-nguon.js`, `lib/tri-thuc/cua-vao-cong.js` (`timTriThuc`) và cờ `HS_KHO_DINH_DANH` trên nhánh `main` (nhánh chính sản phẩm).
- **Cổng:** `node scripts/test-hop-dong-s1-dinh-danh-b0.mjs` (Chặng 1 kiểm tài liệu + `6` ca mẫu + chạy thật hàm tái sử dụng; Chặng 2 tự bật khi có `lib/tri-thuc/dinh-danh-b0.js` để kiểm từng ca trong `docs/hop-dong/mau/s1-dinh-danh-b0.json`) và `node scripts/test-bang-co.mjs` (cổng bảng cờ).
- **Một ca đi trọn:** Dòng hàng tiếng Trung 1688 kèm thông số chữ Hán (`s1-01` — van điện từ) hoặc ca mâu thuẫn `"bộ lọc khí Zonye AR2000 ren 1/4"` (`s1-02`) đi qua `chuanHoaB0` ra đúng `tenBanChatVi`, `trangThaiB0`, `mauThuan` và `cauTruyVanCuaA` (chuỗi sạch cho Cửa A), giải quyết lỗi `56/67` dòng `ERP` tiếng Trung khiến Cửa A câm `54/67`.
- **Dừng:** Khi mở hoặc sửa đường khách thật (`/api/classify`) chưa bọc sau công tắc mặc định TẮT (`hs_dinh_danh_b0_cua_a` khi đăng ký vào `data/luat/bang-co.json`), hoặc khi sửa chồm sang `lib/identify.js`, `lib/image-facts.js`, `lib/extract-specs.js`, `lib/xac-minh-nguon.js` thay vì tái sử dụng.

---

## 2. Khuôn lệnh 6 mục OZV-810

1. **Mục tiêu:** Cài đặt hàm thuần tuý (hàm chỉ biến đổi đầu vào thành đầu ra, không gọi mạng hay gọi mô hình ngôn ngữ lớn `LLM`) `chuanHoaB0(dauVao)` tại `lib/tri-thuc/dinh-danh-b0.js` đúng theo khế ước [`docs/hop-dong/s1-dinh-danh-thuc-chung-b0.md`](../hop-dong/s1-dinh-danh-thuc-chung-b0.md).
2. **Ô đất được chạm:**
   - Tạo mới `lib/tri-thuc/dinh-danh-b0.js` (chức năng chính của mũi này).
   - Cập nhật `scripts/danh-sach-test.txt` (thêm đúng một dòng `scripts/test-hop-dong-s1-dinh-danh-b0.mjs` theo quy ước chạy tự động `CI` — hệ thống kiểm thử tự động trên GitHub).
   - Chỉ khi mở thêm `PR` (đề xuất gộp mã) nối vào đường khách mới đụng tới đầu nối tại `lib/tri-thuc/cua-vao-cong.js` hoặc `api/classify.js`, sau công tắc mới mặc định TẮT (dự kiến `hs_dinh_danh_b0_cua_a`, đăng ký đủ vào `data/luat/bang-co.json` kèm chế độ `shadow` — chạy song song đối chiếu không đổi phản hồi khách).
3. **Đã biết:**
   - Khế ước đầu vào `5` nguồn (`moTaKhach`, `dinhDanhSan`, `thongSoZh`, `duLieuHoaChat`, `tepAnhTemMay`) và đầu ra `7` trường (`tenBanChatVi`, `trangThaiB0`, `thuocTinhDaXacMinh`, `mauThuan`, `cauTruyVanCuaA`, `thieuDuKienB0`, `nguonChungCo`).
   - Toàn bộ `6` ca mẫu đối chứng trong [`docs/hop-dong/mau/s1-dinh-danh-b0.json`](../hop-dong/mau/s1-dinh-danh-b0.json), đã kiểm chứng `idCau` (mã định danh câu luật trong `data/luat-goc/`) và mã 8 số trong `data/tax.json`.
   - Bộ trích thông số chữ Hán `extractZhSpecs` (`lib/zh-specs.js`), hàm kiểm hình dạng (`schema` — cấu trúc dữ liệu chuẩn) phòng thủ `chuanDinhDanh` (`lib/ho-so/dinh-danh-san.js`) và tra tên biểu thuế Trung Quốc `tenZhOf` (`lib/bieu-thue-zh.js`) chạy thật bằng Node.js đạt `0` lỗi.
4. **Đầu nối rút-cắm (`adapter` — lớp chuyển đổi mỏng giữa các hệ thống):**
   - `dinh-danh-b0.js` đứng vai đầu nối thuần tuý trước `timTriThuc`: tiếp nhận kết quả đọc ảnh `nameplate` (tem thông số kỹ thuật gắn trên thân máy) từ `lib/image-facts.js`, chữ nhận dạng hình ảnh `OCR` từ `lib/extract-specs.js`, dữ liệu hoá chất gồm số `CAS` (số đăng ký định danh hoá chất quốc tế) hay phiếu an toàn hoá chất `MSDS`, và `dinhDanhSan` từ `/api/identify`.
   - Tách rời lớp chuẩn hoá B0 khỏi tầng gọi mạng (`lib/xac-minh-nguon.js`) và tầng đối chiếu `catalog` (tài liệu thông số sản phẩm của nhà sản xuất) để dễ rút-cắm hoặc thay bộ đọc `model` (mã hiệu sản phẩm của nhà sản xuất) mà không đụng lõi Cửa A.
5. **Hợp đồng xong khi nào:**
   - Chạy `node scripts/test-hop-dong-s1-dinh-danh-b0.mjs > /tmp/oz-s1-impl.log 2>&1; echo "EXIT=$?" >> /tmp/oz-s1-impl.log; node scripts/dem-ca-test.mjs /tmp/oz-s1-impl.log` đạt cả Chặng 1 và Chặng 2 (`6/6` ca mẫu xanh trọn vẹn, `EXIT=0`).
   - Chạy `node scripts/test-bang-co.mjs`, `node scripts/test-dau-noi.mjs`, `node scripts/test-cau-hoi-co-can-cu.mjs` và `node scripts/test-kiem-pr-l1.mjs` đều `EXIT=0`.
   - Đạt kiểm toán chéo độc lập (`oz-pr-auditor`, nguyên tắc Người viết khác Người chấm) trước khi trình duyệt gộp `PR`.
6. **Trần & bàn giao:**
   - Không chạy trọn bộ `npm test` `26` phút trên máy Mac cục bộ (chỉ chạy các cổng đích danh + đếm ca bằng `scripts/dem-ca-test.mjs`; số toàn bộ `test` lấy từ `CI` trên `commit` — lần lưu mã — cuối cùng).
   - Không ghi chú hay giữ dữ liệu riêng tư khách hàng (`data/oz-export/*`, hoá đơn thật) trong ca thử hay `JSON` (định dạng văn bản lưu dữ liệu có cấu trúc) mẫu.
   - Bàn giao gồm: đường dẫn nhánh `agy/...`, nhật ký đo `dem-ca-test.mjs`, và báo cáo kiểm toán chéo.

---

## 3. Lệnh dựng `worktree` (thư mục làm việc cô lập từ một kho git) để bắt tay làm ngay

Lập trình viên nhận mũi S1 chạy tuần tự đúng bộ lệnh dưới đây từ máy Mac (không sửa trực tiếp trên nhánh `main` hay thư mục kho gốc):

```bash
cd /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api
git fetch origin main
git worktree add -b agy/s1-thi-cong-dinh-danh-b0 \
  /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/s1-thi-cong-dinh-danh-b0 \
  origin/main
cd /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/s1-thi-cong-dinh-danh-b0
ln -s /Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api/node_modules node_modules
```

---

## 4. Lưu ý bắt buộc khi nộp `PR` thi công `lib/tri-thuc/dinh-danh-b0.js`

1. **Đăng ký test tự động:** Khi tạo xong `lib/tri-thuc/dinh-danh-b0.js`, **nhớ bổ sung đúng 1 dòng** `scripts/test-hop-dong-s1-dinh-danh-b0.mjs` vào `scripts/danh-sach-test.txt` (không sửa `package.json`) để mọi lần chạy `CI` tự động kích hoạt cả Chặng 1 và Chặng 2.
2. **Đặt tên nhánh & tiêu đề `PR`:** Nhánh (`branch` — nhánh tách mã độc lập) bắt buộc mang tiền tố `agy/`, tạo từ `origin/main` mới nhất; không tự bấm gộp `PR` khi chưa có kiểm toán chéo và `CI` xanh trên `commit` cuối.
3. **Không phá rào `L1`:** Nếu chưa nối vào `/api/classify` hay `lib/tri-thuc/cua-vao-cong.js`, giữ `lib/tri-thuc/dinh-danh-b0.js` đứng độc lập, không thêm cờ `HS_*` chưa khai báo vào `lib/`, `api/` hay `server.js`.
