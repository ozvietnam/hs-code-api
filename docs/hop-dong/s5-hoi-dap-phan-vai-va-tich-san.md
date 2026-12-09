# Hợp đồng Đơn vị S5 — Hỏi–Đáp Phân Vai (`ERP ↔ Khách ↔ NCC`) & Tích Sản Đêm Có Kiểm Chứng

Tài liệu này là **khế ước đơn vị S5** (bản thỏa thuận kỹ thuật giữa kho `hs-code-api` và kho `erp-xnk`) để xử lý khép vòng câu hỏi thiếu dữ kiện, chặn báo nhầm mức chắc chắn của mã HS, và đưa kết quả đã soát tay vào tích sản ban đêm có kiểm chứng.

- **Tuân thủ tuyệt đối hợp đồng hiện hành:** [`ket-qua-phan-loai.md`](ket-qua-phan-loai.md) (bảng ánh xạ trạng thái pháp lý `STATUS_MAP` trong `lib/legal-basis.js`) và bất biến Ngủ đêm của `lib/tri-thuc/ngu-dem.js` (`kiemBatBienNguDem` — `0` bản ghi được phép ghi đè kết luận của người đọc `M-82`).
- **Tệp mẫu hợp đồng:** [`mau/s5-hoi-dap-khep-vong.json`](mau/s5-hoi-dap-khep-vong.json) (`6` ca mẫu thật `s5-01` đến `s5-06` theo `schema` (cấu trúc dữ liệu chuẩn) thống nhất).
- **Cổng máy kiểm chứng:** [`scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs`](../../scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs).
- **Cờ bật dự kiến (mặc định TẮT theo Luật `L1`):** `hs_hoi_dap_phan_vai` (viết chữ thường vì chưa đăng ký vào `data/luat/bang-co.json`; chỉ đổi sang tên chính thức khi `PR` (đề xuất gộp mã) viết mã khai báo xong trong `bang-co.json`, chạy chế độ `shadow` (chạy bóng song song không đổi kết quả khách) trước theo Luật `L5`).

---

## 1. Bối cảnh & 3 đứt gãy thực tế từ lô `ERP` (`05–06/12/2026`)

Qua số đo lô hàng thật ngày `05–06/12/2026` trên `ERP` (hệ thống quản trị nguồn lực doanh nghiệp `erp-xnk`), có `3` điểm đứt gãy làm tắc vòng hỏi–đáp và sai nhãn hiển thị:

1. **Treo câu hỏi không biết ai trả lời:** `187 / 365` dòng dừng ở vòng 1 để hỏi thêm dữ kiện, và `144` dòng đang treo trên `ERP` vì câu hỏi trả về chung chung, không phân rõ câu nào hỏi người mua hàng, câu nào hỏi xưởng/nhà cung cấp Trung Quốc, câu nào cần chuyên viên xuất nhập khẩu (`XNK`) đối chiếu tài liệu kỹ thuật.
2. **Báo sai mức chắc chắn cho khách:** `232 / 282` dòng có nguy cơ hiện sai chữ *"Đã xác định tới phân nhóm 6 số"* (thực tế có `0 / 282` dòng chốt thật) do trường `establishedDigits` (số chữ số được coi là đã xác định) bên `ERP` lấy nhầm từ `results[0].hsLevel` (độ dài mã AI (trí tuệ nhân tạo) đoán ở đầu danh sách `results` (danh sách kết quả)). Ví dụ ca thật: nồi cơm điện ra `"Đã xác định 6 số: 8516.79"` trong khi Biểu thuế có dòng đích danh `8516.60.10` (*"Nồi nấu cơm"*).
3. **Chưa tích sản có kiểm chứng hoặc có nguy cơ ô nhiễm nền:** Các ca đã được Giám đốc `ERP` / chuyên viên soát tay chưa có cổng nạp chuẩn vào hàng chờ Ngủ đêm (`ngu-dem`), ngược lại nếu nhận bừa mã từ tờ khai cũ không kèm câu luật chứng minh thì nền tri thức bị nhiễm thói quen sai.

---

## 2. Hai mô-đun khóa riêng & tài sản bắt buộc tái sử dụng

Để tránh chồng tệp với `PR` (đề xuất gộp mã) `#2710` và các nhánh đang mở khác, vòng `S5` khoanh đúng **2 mô-đun mới độc lập** trong `lib/tri-thuc/`:

| Mô-đun mới của `S5` | Hàm xuất khẩu chính | Trách nhiệm duy nhất |
|---|---|---|
| `lib/tri-thuc/phan-vai-cau-hoi.js` | `ganVaiTroCauHoi`, `tinhBacDaChungMinh` | Gắn vai trò người trả lời + hình thức thu thập + căn cứ câu luật cho từng câu hỏi; tính `bacDaChungMinh` tách rời khỏi `results[0].hsLevel` |
| `lib/tri-thuc/thu-nhan-ca-chot.js` | `thuNhanCaDaSoat` | Kiểm vết (`kiemVet`) + kiểm tọa độ câu luật (`idCau`) cho ca đã soát tay; đạt mới cho vào hàng chờ `ngu-dem`, thiếu căn cứ thì từ chối thẳng |

**Tài sản hiện có BẮT BUỘC tái sử dụng (cấm viết lại song song):**

- `lib/legal-basis.js` (`STATUS_MAP` — bảng ánh xạ `status` (trạng thái phản hồi máy) sang trạng thái pháp lý theo Thông tư `85/2026/TT-BTC`).
- `lib/facts-khach.js` (`batFactsKhach`, `locCauHoi` — tiếp nhận dữ kiện `facts` (dữ kiện có cấu trúc đã xác nhận) gửi lại và chống hỏi lặp).
- `lib/feedback-store.js` (cửa lưu nhận xét / ca soát tay ở tầng lưu trữ hiện hành).
- `lib/tri-thuc/kiem-vet.js` (`kiemVet` — máy kiểm câu trích nguyên văn và đường đi liền mạch từng bậc).
- `lib/tri-thuc/ngu-dem.js` (`chayNguDem`, `kiemBatBienNguDem` — chạy lô ban đêm lớp `BO_TRO` và cổng kiểm `0` ghi đè kết luận `M-82`).

---

## 3. Khế ước 1 — Phân vai người trả lời trong `nextAction.questions[]`

Mỗi phần tử trong `nextAction.questions[]` (danh sách câu hỏi trong khối hành động tiếp theo `nextAction`, giữ nguyên toàn bộ trường hiện có như `attribute` (tên thuộc tính), `factKey` (khóa dữ kiện ổn định của `PR #2710`), `questionVi` (câu hỏi tiếng Việt), `whereToFind` (nơi tìm thông tin), `options` (các lựa chọn), `khoa`, `canCu`, `trich`, `ungVien`, `uuTien`, `batBuoc`) được mở rộng thêm **3 trường tùy chọn tương thích ngược** do `ganVaiTroCauHoi` gắn:

| Trường mở rộng | Tập giá trị hợp lệ | Ý nghĩa & quy tắc gán tất định |
|---|---|---|
| `vaiTroNguoiTraLoi` | `KHACH_MUA` \| `NHA_CUNG_CAP` \| `CHUYEN_VIEN_XNK` | Ai là người có thông tin thật để trả lời nhanh và chính xác nhất |
| `hinhThucThuThap` | `CHON_1_CHAM` \| `CHUP_TEM_NHAN` \| `TAI_MSDS_CATALOG` \| `NHAP_THONG_SO_SO` | Giao diện thu thập tương ứng trên `ERP` (nút chọn 1 chạm, chụp tem nhãn, tải `MSDS` (bảng dữ liệu an toàn hóa chất) / `catalog` (tài liệu kỹ thuật sản phẩm), hoặc nhập thông số số) |
| `canCuCau` | Mảng `[{ idCau, trich? }]`, ít nhất `1` phần tử | Mã câu luật (`idCau`) có thật trong `data/luat-goc/` chứng minh vì sao câu hỏi này cần thiết (bắt buộc theo Luật `L2`) |

### Quy tắc định tuyến 3 vai trò (`ganVaiTroCauHoi`)

1. **`KHACH_MUA` (Khách hàng đặt mua / chủ hàng):** Áp dụng khi câu hỏi về **mục đích sử dụng thực tế, môi trường lắp đặt, tình trạng mới/cũ hoặc quy mô gia dụng hay công nghiệp**.
   - `hinhThucThuThap`: ưu tiên `CHON_1_CHAM` (chọn 1 chạm trên bảng lựa chọn tiếng Việt).
   - Ví dụ chuẩn (`s5-01`): `"máy sấy sinh tố"` phân vân `85167990` (gia dụng) hay `84193990` (công nghiệp/thương mại), căn cứ `nhom:8516:ct:32#1` và `bieu:8419#1`.
2. **`NHA_CUNG_CAP` (Nhà cung cấp / xưởng sản xuất Trung Quốc):** Áp dụng khi câu hỏi về **thông số kỹ thuật thiếu trên mã hiệu (`model`), công suất điện (W / kW), điện áp, thành phần chất liệu, bảng mạch bên trong** mà chỉ tem máy hoặc nhà sản xuất biết.
   - `hinhThucThuThap`: `CHUP_TEM_NHAN` (chụp ảnh tem nhãn gắn trên máy), `NHAP_THONG_SO_SO` (nhập trị số công suất/điện áp), hoặc `TAI_MSDS_CATALOG` (tải bảng thông số/thành phần).
   - Ví dụ chuẩn (`s5-02`): `"động cơ bước 57CM22C"` thiếu công suất định mức cắt ngưỡng `37,5 W` của nhóm `85.01` (`bieu:850110#1` và `bieu:850120#1`) → `NHA_CUNG_CAP` + `CHUP_TEM_NHAN`.
3. **`CHUYEN_VIEN_XNK` (Chuyên viên xuất nhập khẩu):** Áp dụng khi có **mâu thuẫn ngữ nghĩa kỹ thuật, ranh giới bộ phận máy theo Chú giải 2 Phần XVI, hoặc giằng co giữa hai nhóm cần đối chiếu sơ đồ khối / `catalog` (tài liệu kỹ thuật)**.
   - `hinhThucThuThap`: `TAI_MSDS_CATALOG` (đính kèm `catalog` / sơ đồ kỹ thuật kèm nhận định đối chiếu luật).
   - Ví dụ chuẩn (`s5-03`): `"tay cáp robot hàn"` giằng co `8515` (`85159090` — bộ phận máy hàn theo `phan:XVI:cg:2:b#1`) vs `8544` (`85444299` — dây cáp cách điện có đầu nối theo `phan:XVI:cg:2:a#1` và `nhom:8544:ct:1#1`) → `CHUYEN_VIEN_XNK` + `TAI_MSDS_CATALOG`.

---

## 4. Khế ước 2 — Tách `bacDaChungMinh` khỏi `results[0].hsLevel`

Để chấm dứt lỗi `establishedDigits` (bên `ERP` lấy nhầm độ dài mã đoán đầu bảng làm mức chắc chắn), `tinhBacDaChungMinh` tính và trả về trường **`bacDaChungMinh`** (`null | 2 | 4 | 6 | 8`) độc lập hoàn toàn với `results[0].hsLevel`:

| Điều kiện đầu vào (`status` (trạng thái phản hồi), `kiemVet` (kết quả kiểm vết), `review` (khối đánh giá cần rà soát)) | Giá trị `bacDaChungMinh` | `hienThiBatBuoc` (nhãn bắt buộc trên `ERP`) | Căn cứ `STATUS_MAP` (`lib/legal-basis.js`) |
|---|---|---|---|
| `NEEDS_EXPERT` (trạng thái chưa xác định được, cần chuyên gia — gồm cả `RETRY` (chờ gọi lại sau)), `NO_CANDIDATES` (trạng thái không ra ứng viên), `degraded` (xuống cấp thiếu AI), `crossCheck.secondDegraded` (vòng đối chiếu chéo bị xuống cấp), hoặc có lỗi `engine.error` / `llmError` (lỗi động cơ / lỗi mô hình ngôn ngữ lớn) | `null` | `"Chưa xác định được mã — cần chuyên viên / thử lại"` | `CHUA_XAC_DINH_DUOC` |
| `NEED_FACTS` (trạng thái thiếu dữ kiện cần hỏi) hoặc `REVIEW` (trạng thái có gợi ý chờ người khai xác nhận) chưa qua kiểm vết bậc 4 | `null` hoặc `2` (nếu mới chứng minh được Chương) | `"Dự kiến — chưa chốt"` | `THIEU_DU_KIEN` / `CHUA_CHOT_CAN_XAC_NHAN` |
| `NEED_FACTS` hoặc `REVIEW` đã có `kiemVet.dat === true` ở bậc 4, nhưng bậc 6 đang hỏi hoặc còn cạnh tranh | `4` | `"Dự kiến — chưa chốt"` (cấm nói *"Đã xác định tới phân nhóm 6 số"*) | `THIEU_DU_KIEN` / `CHUA_CHOT_CAN_XAC_NHAN` |
| `NEED_FACTS` hoặc `REVIEW` đã có `kiemVet.dat === true` liền mạch tới bậc 6, nhưng bậc 8 đang hỏi hoặc còn cạnh tranh | `6` | `"Dự kiến mã 8 số — chưa chốt"` (cấm gắn nhãn chốt 8 số) | `THIEU_DU_KIEN` / `CHUA_CHOT_CAN_XAC_NHAN` |
| `RESOLVED_BY_TABLE` (trạng thái đã xác định theo bảng quyết định) đủ 4 điều kiện mục 1 [`ket-qua-phan-loai.md`](ket-qua-phan-loai.md) (trong đó `duKien` (cờ mã dự kiến) khác `true`) VÀ `kiemVet.dat === true` có bước bậc `8` | `8` | `"Mã đã chốt (chờ người khai xác nhận)"` | `XAC_DINH_THEO_DIEU_4` |

**Ví dụ chuẩn (`s5-04` — ca nồi cơm điện):**
- Đầu vào: `status = "REVIEW"`, `results[0] = { hs: "85167990", hsLevel: 8 }`, đối thủ `85166010` (*"Nồi nấu cơm"*), vết mới chứng minh nhóm 4 số `bieu:8516`.
- Đầu ra bắt buộc: `bacDaChungMinh = 4`, `maChot = false`, `hienThiBatBuoc = "Dự kiến — chưa chốt"`. Bên `ERP` **bị cấm tuyệt đối** suy từ `hsLevel = 8` hay cắt 6 số `8516.79` để hiện *"Đã xác định tới phân nhóm 6 số"*.

---

## 5. Khế ước 3 — Tích sản ngược từ ca đã soát tay (`thuNhanCaDaSoat`)

Khi người dùng (Giám đốc `ERP`, chuyên viên `XNK`, hoặc luồng xác nhận lại sau khi khách/nhà cung cấp trả lời) gửi về một `payload` (gói dữ liệu gửi vào) ca đã soát tay qua `thuNhanCaDaSoat(caDaSoat)`, hệ thống chỉ có đúng **2 kết quả đầu ra**:

1. **`CHO_VAO_NGU_DEM` (Hợp lệ — xếp hàng chờ Ngủ đêm):**
   - Điều kiện bắt buộc đồng thời:
     1. Có mã HS 8 số hợp lệ (`maHsChot`) tồn tại trong `data/tax.json`.
     2. Có `canCuCau` khác rỗng và **mọi `idCau`** đều tồn tại, ghim được nguyên văn trong `data/luat-goc/` (`ghim-toa-do`).
     3. Có `vetKiemTra` chạy qua `kiemVet(vetKiemTra)` trả **`dat === true`** (trích nguyên văn đạt, đường đi liền mạch `4 → 6 → 8`, bước 4 có soát loại trừ).
   - Hành động tiếp theo: Đưa vào hàng chờ cho `chayNguDem` (`lib/tri-thuc/ngu-dem.js`) kiểm định tạo bản ghi lớp `BO_TRO` (`nguon: "ngu-dem:..."`).
   - **Bất biến cứng (`kiemBatBienNguDem`):** Tuyệt đối **không** ghi đè trực tiếp `chot`, `ketLuan`, `docMotLan`, `dinhNghia`, `thuoc` hoặc tên lớp `LUAT` / `HUONG_DAN` của thực thể `M-82`. Mọi ca đi qua `thuNhanCaDaSoat` đều giữ `0` ghi đè kết luận người đọc `M-82` (`s5-05`: `"Van điện từ 6V"` → `84818099`).
2. **`TU_CHOI_THIEU_CAN_CU` (Từ chối thẳng — không vào hàng chờ):**
   - Kích hoạt ngay khi thiếu `canCuCau`, có `idCau` không tồn tại trong `data/luat-goc/`, thiếu `vetKiemTra`, hoặc `kiemVet(vetKiemTra).dat !== true`.
   - Ví dụ chuẩn (`s5-06`): Khách hoặc nhân viên chỉ gửi mã `84818099` chép từ tờ khai hải quan cũ mà không kèm `idCau` hay vết kiểm luật → trả `TU_CHOI_THIEU_CAN_CU`, `vaoHangChoNguDem = false`, giữ móng tri thức sạch khỏi ô nhiễm thói quen tờ khai.

---

## 6. Phối hợp khép vòng `hs-code-api ↔ erp-xnk`

```text
[hs-code-api] trả status + bacDaChungMinh + nextAction.questions[] (có vaiTroNguoiTraLoi, hinhThucThuThap, canCuCau)
       │
       ├──► [erp-xnk] định tuyến đúng 3 người (KHACH_MUA / NHA_CUNG_CAP / CHUYEN_VIEN_XNK)
       │         và chỉ hiển thị "Dự kiến — chưa chốt" khi bacDaChungMinh < 8
       │
       ├──► Người được phân vai trả lời ──► [erp-xnk] gọi lại kèm facts[] (lib/facts-khach.js lọc trùng)
       │
       └──► Ca đã soát xong (kèm vetKiemTra đạt kiemVet + idCau)
                 └──► [hs-code-api] thuNhanCaDaSoat ──► CHO_VAO_NGU_DEM ──► chayNguDem + kiemBatBienNguDem (0 ghi đè M-82)
```

- Trao đổi liên kho giữa `hs-code-api` và `erp-xnk` thực hiện qua hộp thư `ai-memory` (hệ thống trí nhớ chung và hộp thư liên kho, `workspace: "oz"`, `from_project: "hs-code-api"`, `to_project: "erp-xnk"`).
- Mọi thay đổi mã sản phẩm sau này cho `S5` phải bọc sau cờ `hs_hoi_dap_phan_vai` mặc định TẮT, chỉ chuyển sang tên cờ chuẩn trong `data/luat/bang-co.json` khi `PR` (đề xuất gộp mã) viết mã (kèm `commit` (lần lưu mã) sạch) được mở và kiểm chứng đầy đủ.
