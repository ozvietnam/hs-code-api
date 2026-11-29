---
name: lop-di-bang
description: "Quy trình chuẩn dựng và kiểm chứng lớp dẫn đường đi bảng (ADR-0012, thẻ M-84 / M-84b: dich.jsonl, cau-khach.jsonl, soat-mo-hinh.json và nguyen-tu.jsonl) trên kho ozvietnam/hs-code-api: phân tách THAM_CHIEU/DU_KIEN, đọc mắt câu hỏi khách, nguyên tử hoá điều kiện không đảo chiều hay tách nhầm danh sách HOẶC, và soát chéo khác dòng mô hình trước khi mở PR."
---

# Skill `lop-di-bang` — Dựng Lớp Dẫn Đường Đi Bảng & Nguyên Tử Hoá Điều Kiện (ADR-0012 · M-84 / M-84b)

## 1. Mục đích, Phạm vi & Phân vai (ADR-0012)

Chuyển đổi gói luật đã đọc một lần (`data/ho-so-ma/doc-mot-lan/<chương>/`) sang **lớp dẫn đường tất định phục vụ động cơ đi bảng (`scripts/di-bang/di-bang.mjs`)**, giúp máy tự dẫn chiếu chéo nhóm/chương cho các câu loại trừ `THAM_CHIEU`, hỏi đúng câu hỏi sạch ngôn ngữ tự nhiên cho khách (`cau-khach.jsonl`), và tách các điều kiện gộp nhiều ý thành từng câu hỏi đơn nguyên tử (`nguyen-tu.jsonl`).

- **Nơi lưu:** `data/ho-so-ma/lop-di-bang/<chương>/` (`dich.jsonl`, `cau-khach.jsonl`, tuỳ chọn `nguyen-tu.jsonl`) và tệp soát dùng chung ở gốc `data/ho-so-ma/lop-di-bang/soat-mo-hinh.json`.
- **Nhánh & Worktree:** Làm việc trên `worktree` cô lập `hs-code-api-wt/<slug>` tách sạch từ `origin/main` (tiền tố nhánh theo trạm `agy/...`, `gpu-agy/...`, `5060-agy/...`, `hitachi-agy/...`).
- **Ranh giới an toàn bắt buộc:**
  - Cấm sửa gói gốc `data/ho-so-ma/doc-mot-lan/<chương>/` (giữ nguyên trọn vẹn từng byte vân tay `vanTayGoi`), cấm chạm đường khách L1 (`api/`, `lib/`, `data/prompts/`, `lib/llm-tier.js`, `lib/llm.mjs`).
  - Cấm lộ dữ liệu riêng tư (`data/oz-export/*`, `oz-gold*`, `.env`, `.keys/`), địa chỉ mạng nội bộ hay thư điện tử; tuyệt đối không chạy `gh pr merge` và cấm push thẳng lên `main`.
- **Phân vai đọc & soát chéo (`#2535`, `#2537`):**
  1. **Người đọc (`nguoiDoc`)**: Mô hình mạnh trong gói Google Ultra Antigravity (`gemini-4-hydrogen-high`, `gemini-4-neon-high`, `gemini-4-carbon-high`, hoặc `claude-opus-5-5-high` chạy trong phiên chính / `subagent`; cấm dùng mô hình nhẹ `flash` / `gpt-oss`).
  2. **Người soát (`nguoiSoat`)**: Mô hình mạnh **khác dòng với `nguoiDoc`** (`nguoiSoat !== nguoiDoc`, ví dụ `gemini-4-argon-high` soát `gemini-4-carbon-high` hoặc `gemini-4-neon-high`). Mọi bản ghi `cachLay === "SOAT_MO_HINH"` trong `dich.jsonl` và mọi điều kiện ghép `soDuKien >= 2` trong `nguyen-tu.jsonl` bắt buộc được soát chéo trước khi mở PR.

---

## 2. Quy trình thực hiện 4 bước cho một chương

1. **Bước 1 — Sinh `dich.jsonl` và `cau-khach.jsonl` (`M-84`):**
   - Chạy `node scripts/ho-so-ma/lop-di-bang.mjs --chuong <ch>` để phân loại toàn bộ điều kiện loại trừ vế `0` thành `THAM_CHIEU` (có đích nút biểu/chương/phần để máy tự đi chéo) hoặc `DU_KIEN` (hỏi về tính chất hàng hoá), đồng thời sinh bộ câu hỏi lựa chọn theo trục `cau-khach.jsonl`.
   - Nếu lượt chạy đầu báo `canSoat > 0` (kịch bản không tự suy được đích từ chữ luật, tạm để `cachLay: "CHU_LUAT"`), xuất danh sách bằng `--xuat-can-soat <tep-json>`, dùng mô hình mạnh đọc câu luật gốc điền vào tệp dùng chung `data/ho-so-ma/lop-di-bang/soat-mo-hinh.json` (hoặc truyền `--soat <tep-json>`), nhờ mô hình khác dòng soát ghi `nguoiSoat`, rồi chạy lại `lop-di-bang.mjs --chuong <ch>` để `dich.jsonl` mang `cachLay: "SOAT_MO_HINH"` và `canSoat=0`.
2. **Bước 2 — Đếm cả tệp bằng lệnh, rồi mới đọc mắt (`#2520`, `#2537`, `#2554`):**
   - Số đếm luôn lấy trên **toàn bộ** `cau-khach.jsonl` bằng lệnh hoặc cổng máy, không đếm trên mẫu. Báo vào thân PR từng chương: số câu hoặc nhãn chứa mã nội bộ (`snake_case`, `camelCase`, tên trục tách dấu cách không dấu) trong cả `cau` lẫn từng `luaChon[].nhan`; số nhãn dài hơn `160` ký tự. Hai số này phải bằng `0`; khác `0` là lỗi của bộ dựng, ghi nhận và sửa ở PR riêng (`#2554`: đọc 20 câu đầu báo `0` nhãn mã ở Chương 96, đếm cả tệp ra `27`).
   - Sau đó đọc mắt ít nhất `20` câu để bắt lỗi nghĩa mà máy không bắt được: nhãn hoặc tên nút cha bị cắt giữa mệnh đề (ngoài dấu `,`, `;`, `:` của chữ luật), hai dòng con khác nhau hiện trùng nhãn.
   - Mở riêng PR phần `[M-84] Lớp dẫn đường đi bảng — Chương ...` chỉ chứa `dich.jsonl`, `cau-khach.jsonl` (và cập nhật `data/ho-so-ma/lop-di-bang/soat-mo-hinh.json` nếu chương có `canSoat > 0`). Nếu phát hiện lỗi của bộ sinh chung, ghi nhận để nâng cấp kịch bản và cổng máy ở PR riêng thay vì sửa tay tệp sinh tự động.
3. **Bước 3 — Nguyên tử hoá điều kiện `DU_KIEN` (`M-84b` — `nguyen-tu.jsonl`):**
   - Phủ `1-1` toàn bộ tập điều kiện `DIEU_KIEN` gồm: (a) điều kiện `ve === 0` có `dich.jsonl` mang `loaiCau === "DU_KIEN"`, và (b) mọi điều kiện `ve >= 1` trong `doc-mot-lan/<ch>/dieu-kien.jsonl`.
   - Với điều kiện chỉ hỏi đúng một dữ kiện (hoặc đã được tách sẵn thành các dòng `DIEU_KIEN` anh em cùng `nut` + `ve`, hoặc là danh sách `HOẶC`), ghi `soDuKien: 1`, `nguoiSoat: null` và không mang `phanTu`.
   - Với điều kiện gộp từ `2` dữ kiện đồng thời trở lên (`A ∧ B`), tách thành `soDuKien: k` kèm `phanTu: [{ cau, trich }, ...]` tuân thủ nghiêm 3 Luật ở Mục 3.
4. **Bước 4 — Đẩy nhánh soát chéo khác dòng mô hình trước khi mở PR `M-84b`:**
   - Chạy xanh `lop-di-bang.mjs --kiem --chuong <ch>` và `test-lop-di-bang.mjs`, lưu lịch sử và đẩy nhánh lên `origin` để trạm bạn soát chéo bằng dòng mô hình khác, điền `nguoiSoat` cho toàn bộ bản ghi `soDuKien >= 2` (đồng thời rà ngẫu nhiên các bản ghi `soDuKien === 1` xem có sót điều kiện ghép không).
   - Chỉ mở PR `M-84b` sau khi đã gộp commit soát chéo và chạy lại đủ cổng kiểm.

---

## 3. Quy tắc & Bài học thực tế

### Luật 1 — Giữ nguyên chiều câu hỏi của `phanTu` với điều kiện gốc và `phu: true`; bắt buộc thử cả chiều thuận lẫn chiều nghịch
- **Quy tắc:** Trong `scripts/di-bang/di-bang.mjs`, các `phanTu` của một điều kiện được kết hợp bằng phép **VÀ (`AND`)**: `ganDieuKien[id] = true` (`CO`) khi và chỉ khi **mọi** `phanTu` đều trả lời `CO`; bằng `false` (`KHONG`) ngay khi có **bất kỳ** `phanTu` nào trả lời `KHONG`. Sau đó `danhGiaCongThuc` xét `dk.phu ? val === true : val === false` để loại vế. Do đó:
  1. Với `dk.phu === false`: câu trả lời `CO` trên từng `phanTu` bắt buộc mang nghĩa **thoả mãn mệnh đề đó** (kể cả khi chữ luật có cụm `"trừ ..."` hay `"không có ..."`, ví dụ `trich: "trừ ruột thủy tinh"` → câu hỏi phải hỏi *"Bộ phận này có thuộc loại khác ngoài ruột thủy tinh không?"* để `CO` = không phải ruột thủy tinh).
  2. Với `dk.phu === true` (điều kiện loại trừ): `ganDieuKien[id] === true` là kích hoạt loại trừ! Vì vậy mọi `phanTu.cau` của điều kiện `phu === true` bắt buộc giữ **cùng chiều khẳng định với đối tượng bị loại trừ** (khi tất cả `phanTu` đều `CO` thì mặt hàng chính là đối tượng bị loại trừ). Tuyệt đối cấm đảo ngược `<=` thành `>`, hoặc đảo `"có"` thành `"không"` làm ngược dấu `phu: true`.
  3. Trước khi chốt bất kỳ điều kiện ghép nào có `phu === true` hoặc có từ phủ định (`"trừ"`, `"không"`, `"chưa"`), bắt buộc nhẩm thử đủ **ca thuận** (hàng bị loại / hàng khớp dòng) và **ca nghịch** (hàng được giữ lại / hàng khác dòng) qua công thức `tatCaCo` của `di-bang.mjs`.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - `#2535`: Lượt soạn đầu của lô 5 chương (`39, 40, 84, 85, 94`) phát sinh `10` lỗi đảo chiều câu hỏi trên điều kiện `phu === true` hoặc có chữ phủ định, được vòng soát chéo khác máy bắt kịp trước khi nộp QT; QT yêu cầu mọi phần tử của điều kiện `phu = true` hoặc có chữ phủ định phải được kiểm cả chiều thuận lẫn chiều nghịch.

### Luật 2 — Chỉ tách `soDuKien >= 2` khi các ý là điều kiện đồng thời (`AND`); cấm tách danh sách `HOẶC` (`OR`) hoặc quy tắc `GIR 2(a)` dùng chung với hàng hoàn chỉnh
- **Quy tắc:**
  1. Vì `di-bang.mjs` gộp `phanTu` bằng phép `AND`, **chỉ tách `soDuKien >= 2`** khi mặt hàng bắt buộc phải thoả **đồng thời tất cả các ý** (`A ∧ B`, ví dụ `9602.00.10`: *vỏ viên nhộng* `∧` *bằng gelatin* `∧` *dùng cho dược phẩm*; hoặc Chú giải `1(x)` Chương `95`: *thuộc nhóm bộ đồ ăn/bếp/khăn...* `∧` *có chức năng sử dụng thực tế*).
  2. **Tuyệt đối cấm tách danh sách `HOẶC` (`OR`)** (như `"bằng gỗ, giấy hoặc plastic"`, `"bằng sắt và thép"` mang nghĩa sắt hoặc thép trong biểu `9620.00.30`, `"có hoặc không có trang phục"`, hoặc danh sách mặt hàng loại trừ nối bằng `"hoặc"` ở điều kiện `phu: true` như Chú giải `1(w)` Chương `95`). Nếu tách danh sách `OR` trên `phu: true` thành nhiều `phanTu`, một món hàng chỉ khớp 1 vế (ví dụ găng tay nhưng không phải lều bạt) sẽ ra `CO ∧ KHONG = false` và **lọt lưới loại trừ**!
  3. **Cấm tách điều kiện `GIR 2(a)` dùng chung vế với hàng hoàn chỉnh:** Khi nút nhóm đặt điều kiện trạng thái `GIR 2(a)` ở cùng `ve: 1` với hàng hoàn chỉnh, không được tách thành *"hàng chưa hoàn chỉnh?"* `∧` *"có đặc trưng cơ bản?"*, vì hàng hoàn chỉnh sẽ trả lời `KHONG` ở ý đầu và bị đánh rớt sai. Chỉ tách `GIR 2(a)` khi gói `doc-mot-lan` đã tách riêng một vế độc lập dành riêng cho hàng chưa hoàn chỉnh / tháo rời (như `95.07` `ve: 7, 8`).
- **Lỗi cấm (PR thật / nhận xét QT):**
  - `#2535` & `#2537`: Lượt soạn đầu lô 5 chương phát sinh `20` ca tách nhầm danh sách `HOẶC` / câu đơn thành nhiều `phanTu` (được vòng soát chéo `gemini-4-argon-high` rút về `soDuKien: 1`, nâng tổng lỗi bắt trước khi nộp QT lên `30` lỗi); thẻ `#2537` nhấn mạnh 3 lỗi phổ biến nhất gồm đảo chiều câu hỏi, tách danh sách `HOẶC` như thể là `VÀ`, và cắt `trich` giữa mệnh đề hoặc ngoài `canCu.trich` của điều kiện gốc.

### Luật 3 — Câu hỏi và nhãn lựa chọn gửi khách phải sạch mã nội bộ, `trich` nguyên văn trong `canCu.trich`, và chỉ cắt tại dấu `,` `;` `:` của chữ luật
- **Quy tắc:**
  1. Mọi `cau` trong `cau-khach.jsonl` và `phanTu[].cau` trong `nguyen-tu.jsonl` phải kết thúc bằng dấu `"?"`, dùng tiếng Việt nghiệp vụ tự nhiên, **tuyệt đối không chứa** mã `snake_case`, `camelCase`, hay tên trục viết tách dấu cách không dấu; nhãn lựa chọn `luaChon[].nhan` phải `<= 160` ký tự và cũng phải được đọc mắt kiểm sạch mã `snake_case` rò từ `dk.tap`.
  2. Mọi `phanTu[].trich` trong `nguyen-tu.jsonl` bắt buộc là chuỗi con nguyên văn, không rỗng, không trùng lặp của chính `canCu.trich` (và câu nguồn trong `data/luat-goc`), cắt trọn ý tại ranh giới mệnh đề.
  3. Khi rút gọn nhãn lựa chọn từ chữ luật, chỉ cắt tại dấu `,`, `;`, `:` của chữ luật (đảm bảo cân bằng ngoặc); không cắt cụt giữa mệnh đề làm đổi nghĩa câu luật.
- **Lỗi cấm (PR thật / nhận xét QT):**
  - `#2520`: Lượt đầu để lọt `1.144/1.757` câu hỏi chứa tên trục không dấu (như `"cong dung thiet bi 8501"`), `294` nhãn dài quá `120` ký tự, và khi cắt gọn lại cắt giữa mệnh đề `"Dùng cho Xe trừ phương tiện (Chương 87)"` làm đổi nghĩa tên Chương 87.
  - `#2554` (Chương `95, 96`): Đọc mắt `cau-khach.jsonl` phát hiện `dk.tap` dạng `snake_case` ở `bieu:960200`, `bieu:9606`, `bieu:9507`, `bieu:9508` lọt vào `luaChon[].nhan` dù `lop-di-bang.mjs --kiem` báo `0` lỗi vì `kiemCauKhachSach` lúc đó mới quét `r.cau`.

---

## 4. Lệnh tự kiểm bắt buộc trước khi đẩy nhánh / mở PR

```bash
node scripts/ho-so-ma/lop-di-bang.mjs --kiem --chuong <ch1,ch2>
node scripts/test-lop-di-bang.mjs
node scripts/ho-so-ma/khuon.mjs
node scripts/test-lop-kho.mjs
node scripts/dem-ca-test.mjs <log>
git diff --name-only origin/main...HEAD | node scripts/kiem-pham-vi-the.mjs "[M-84] ..." "<branch>"
node scripts/kiem-van-ban-bao-cao.mjs --cam-phan-tram .agents/skills/lop-di-bang/SKILL.md
node scripts/kiem-van-ban-bao-cao.mjs --cam-phan-tram <pr-body-or-comment.md>
node scripts/quan-ly-skill.mjs --kiem
node scripts/test-quan-ly-skill.mjs
```
