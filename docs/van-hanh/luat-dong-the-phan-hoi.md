# Luật đóng thẻ phản hồi người dùng và vận hành bộ hồi quy (`#3085`)

Tài liệu này chốt quy chuẩn bắt buộc để **mọi lỗi người dùng đã báo đều thành phép thử chạy lại được và không được quay lại** trên kho `ozvietnam/hs-code-api`.

## 1. Luật đóng thẻ phản hồi người dùng

Một thẻ phản hồi từ nhân viên khai báo hoặc người dùng thực tế **chỉ được đóng (`CLOSED`)** khi thỏa mãn đồng thời cả ba điều kiện sau:

1. **Tất cả ca tất định của thẻ đều `DAT` trên `main`:** chạy `node scripts/do-hoi-quy-phan-hoi.mjs` trên commit `main` hiện hành (với cấu hình mặc định thực tế), mọi ca mang `theNguon` của thẻ có `canLlm: false` đều đạt `DAT` (`0` ca `CHUA_DAT`, `0` ca `LOI_THUC_THI`).
   - Bản sửa nằm sau công tắc đang mặc định TẮT chưa được bật trên `main` **không** được tính là đã xong để đóng thẻ.
   - **Minh bạch cờ cục bộ trong kịch bản đo:** chỉ có hai nhánh harness bật cờ riêng của chính phân hệ đang đo để gọi được vào phân hệ đó — `ghep_chuoi` truyền `env: { HS_GHEP_CHUOI: 'on' }` vào tham số hàm và `so_tay_phan_biet` chế độ `ap_dung` tạm đặt `HS_HOI_THEO_SO_TAY='on'` (hoàn nguyên trong `finally`). Toàn bộ các công cụ còn lại (`tax`, `search`, `describe`, `tree`, `conflicts`, `precedents`, `hop_dong_cau_hoi`, `doc_tra_loi_bo_sung` cùng `so_tay_phan_biet` chế độ `phan_biet_nhom` và `chot_dong8`) chạy nguyên cấu hình mặc định của `main`, không tự bật bất kỳ công tắc mặc định tắt nào khác.
2. **Ca cần LLM (`canLlm: true`) có bằng chứng chạy thật qua Cổng:** các ca đánh dấu `CAN_LLM_KHONG_CHAY_CI` không chạy trong CI; trước khi đóng thẻ phải dán bằng chứng tái chạy thật qua Cổng trên chuỗi mô hình máy thật (không dùng số liệu LLM giả hay mô hình dev để đóng thẻ).
3. **Không xóa bớt ca hay hạ lỏng điều kiện đạt** chỉ để làm xanh bảng đo; nếu quy định pháp lý hoặc biểu thuế thay đổi thật sự, phải ghi rõ căn cứ văn bản gốc ngay trong PR cập nhật ca.

## 2. Luật mở rộng chống vá đơn lẻ (bắt buộc tối thiểu 2 ca anh em)

Để chấm dứt tình trạng sửa cứng cho đúng một cụm từ được báo rồi đóng thẻ:

- Mọi PR sửa một ca lỗi trong `data/bo-chuan/phan-hoi-nguoi-dung.jsonl` **bắt buộc bổ sung ít nhất 2 ca anh em** cùng mã `loaiLoi` trên **mặt hàng hoặc nhóm HS khác** (chưa từng được báo trong thẻ gốc) để chứng minh cơ chế sửa mang tính tổng quát.
- Với các lỗi lọc câu hỏi (`HOI_LAP_HOAC_THUA`), hạ mức chính sách (`CHINH_SACH_SAI_MUC`), hoặc chặn chốt sớm (`TIM_MA_LAC_DE`), bắt buộc có ít nhất một **ca ngược an toàn** (chứng minh không lọc oan câu cần hỏi, không hạ nhầm hàng thuộc diện quản lý thật).

## 3. Quy trình thêm ca mới vào `data/bo-chuan/phan-hoi-nguoi-dung.jsonl`

Mỗi dòng trong `data/bo-chuan/phan-hoi-nguoi-dung.jsonl` là một đối tượng JSON độc lập gồm đủ 10 trường bắt buộc:

| Trường | Kiểu & quy ước |
| --- | --- |
| `id` | Chuỗi duy nhất theo khuôn `fb-<số-thẻ>-<số-thứ-tự>` (ví dụ `fb-2792-01`) |
| `theNguon` | Số nguyên là số thẻ GitHub nguồn |
| `muc` | Nhãn mục gốc trong thẻ (ví dụ `muc-1`, `ca-giay-the-thao`) |
| `trangThaiThe` | `OPEN` hoặc `CLOSED` theo trạng thái thẻ tại thời điểm cập nhật |
| `loaiLoi` | Đúng 1 trong 7 mã: `CHINH_SACH_SAI_MUC`, `HOI_LAP_HOAC_THUA`, `TIM_MA_LAC_DE`, `THIEU_CAP_NHAM_HOAC_TIEN_LE`, `MO_TA_ROI_THONG_SO`, `DAU_RA_QUA_LON`, `PHAN_LOAI_SAI_HOAC_TREO` |
| `congCu` | Đúng 1 trong 10 công cụ tất định (`tax`, `search`, `describe`, `tree`, `conflicts`, `precedents`, `so_tay_phan_biet`, `hop_dong_cau_hoi`, `ghep_chuoi`, `doc_tra_loi_bo_sung`) hoặc `classify_llm` |
| `canLlm` | `false` cho mọi công cụ tất định; chỉ `true` khi `congCu` là `classify_llm` |
| `tomTat` | Tóm tắt tiếng Việt bình dân về lỗi đã báo |
| `dauVao` | Đầu vào sạch, tái hiện đúng tình huống người dùng gặp |
| `dieuKienDat` | Điều kiện đạt kiểm được bằng máy (tường minh, không mơ hồ) |

**Kỷ luật bắt buộc trước khi gửi PR:**

1. **Sạch dữ liệu riêng tư (kho công khai):** chỉ đưa mô tả hàng hóa chung, thông số kỹ thuật và mã HS công khai. Tuyệt đối cấm đưa tên khách hàng, tên công ty, mã số thuế, số tờ khai, trị giá lô hàng, `maLuot` UUID nội bộ hay dữ liệu từ `data/oz-export/`.
2. **Không chứa byte ASCII phần trăm (`0x25`):** viết rõ chữ `"phần trăm"` trong toàn bộ mô tả, kịch bản và tài liệu.
3. **Chạy kiểm định tất định:**
   - Chạy `node scripts/do-hoi-quy-phan-hoi.mjs` hai lần liên tiếp và xác nhận đầu ra trùng nhau từng byte (SHA-256 khớp tuyệt đối).
   - Chạy `node scripts/test-hoi-quy-phan-hoi.mjs` và xác nhận `EXIT=0` (đếm ca qua `node scripts/dem-ca-test.mjs`).

## 4. Mẫu checklist đóng thẻ cho `.github/ISSUE_TEMPLATE/` (dành cho PR làn 2 riêng)

Vì thư mục `.github/` thuộc cửa một chiều làn 2 (ADR-0020), PR làn 1 dựng bộ đo không chạm `.github/*`. Khi mở PR làn 2 cập nhật mẫu thẻ phản hồi trong `.github/ISSUE_TEMPLATE/`, đồng bộ nguyên khối kiểm soát sau:

```markdown
## Kiểm soát trước khi đóng thẻ phản hồi người dùng (Luật #3085)

- [ ] Mọi mục lỗi trong thẻ đã được nhập thành ca chạy lại được trong `data/bo-chuan/phan-hoi-nguoi-dung.jsonl` (sạch riêng tư, 0 byte `0x25`).
- [ ] Đã chạy `node scripts/do-hoi-quy-phan-hoi.mjs` trên `main` (cấu hình mặc định) và toàn bộ ca tất định của thẻ đạt `DAT`.
- [ ] Các ca `canLlm: true` (`CAN_LLM_KHONG_CHAY_CI`) đã có bằng chứng tái chạy thật qua Cổng trên chuỗi mô hình máy thật dán ngay trên thẻ.
- [ ] Mọi PR sửa ca lỗi đã bổ sung ít nhất **2 ca anh em** cùng `loaiLoi` trên mặt hàng / nhóm HS khác (kèm ca ngược an toàn nếu áp dụng).
- [ ] Đã chạy `node scripts/test-hoi-quy-phan-hoi.mjs` xanh và đếm ca thật qua `node scripts/dem-ca-test.mjs`.
```

## 5. Quy trình đối soát kho phản hồi ngoài kho mã nguồn (Việc 5 `#3085`)

Ngoài các thẻ công khai trên GitHub, phản hồi người dùng thực tế còn nằm ở hai kho vận hành kín:

1. **Kho `gui_phan_hoi` phía Cổng (`oz/ozplugin`):** lưu các phản hồi kèm `maPhanHoi` từ người khai báo qua MCP Cổng (các thẻ đã dẫn `maPhanHoi` từ 117 đến 139 trở lên).
2. **Kho `/api/feedback` của `hs-code-api` trên máy chủ thật `.120`:** lưu bản ghi phản hồi trực tiếp trong thư mục dữ liệu bền trên máy chủ sản xuất.

**Nguyên tắc đối soát an toàn:**

- `gd-hs-code-api` gửi phiếu phối hợp qua `ai-memory` sang **Quản trị `.120`** (đếm tổng số bản ghi `/api/feedback` chưa có thẻ GitHub tương ứng) và sang **`oz/ozplugin`** (đếm tổng số bản ghi `gui_phan_hoi` chưa có thẻ GitHub tương ứng).
- Báo cáo đối soát dán lên thẻ `#3085` **chỉ ghi số đếm theo nhóm lỗi và khoảng thời gian**; tuyệt đối không sao chép nguyên văn nội dung phản hồi có thông tin khách hàng, số tờ khai hay `maLuot` nội bộ lên GitHub công khai.
- Khi chuyển một phản hồi từ hai kho trên thành thẻ GitHub và ca mới trong `data/bo-chuan/phan-hoi-nguoi-dung.jsonl`, phải ẩn danh toàn bộ thông tin doanh nghiệp và chỉ giữ mô tả hàng hóa chung cùng điều kiện kiểm máy.
