# Hợp đồng S2: Hàng Phức Hợp (`GIR 2a, 3b, 3c, 5`, Tổ hợp máy Phần XVI) & Đệ quy Máy Chủ (`B6` bộ phận)

Đây là **tài liệu khế ước duy nhất** cho Đơn vị **S2** trước khi viết mã thực thi hai mô-đun (khối mã chức năng độc lập) tại `lib/tri-thuc/hang-phuc-hop.js` và `lib/tri-thuc/may-chu-bo-phan.js`. Mọi mã nguồn S2 và bài kiểm tự động phải bám đúng lược đồ cấu trúc dữ liệu (`schema`), thứ tự luật của `ADR-0004` và bộ 6 ca mẫu kiểm chứng tại [`mau/s2-hang-phuc-hop.json`](mau/s2-hang-phuc-hop.json).

> **Quy ước chữ viết & an toàn cổng máy:** Tài liệu không dùng ký tự phần trăm (chỉ dùng số đếm và tỷ lệ nguyên), không viết hoa tên cờ mới chưa khai báo trong `data/luat/bang-co.json` (cờ mới dự kiến viết chữ thường là `hs_goi_bac_hang_phuc_hop`; cờ đã có trên nhánh chính là `HS_GOI_BAC_DU`), và mọi câu trích luật phải ghim nguyên văn qua `lib/tri-thuc/ghim-toa-do.js`.

---

## 1. Hai mô-đun đích khóa riêng cho S2

| Tệp mô-đun | Hàm xuất chính | Trách nhiệm duy nhất |
|---|---|---|
| `lib/tri-thuc/hang-phuc-hop.js` | `phanRaHangPhucHop(dauVao, tuyChon)` | Phân loại cấu trúc lô hàng vào đúng 1 trong 6 dạng (`DON_LE`, `BO_BAN_LE`, `TO_HOP_LIEN_HOP`, `DA_CHUC_NANG`, `THAO_ROI_DONG_BO`, `BO_PHAN_PHU_THUOC_MAY_CHU`), xác định danh sách món phải tách dòng hoặc nhóm giữ lại, dựng câu hỏi khi thiếu dữ kiện, và phát trích dẫn qua `lib/gir.js`. |
| `lib/tri-thuc/may-chu-bo-phan.js` | `xacDinhMayChuBoPhan(dauVao, tuyChon)` | Xử lý bước `B0` và `B6` (trong `ADR-0004`) cho bộ phận máy: xét Chú giải 2 Phần XVI theo đúng thứ tự `2(a) -> 2(b) -> 2(c)`, và khi gặp dòng 8 số dạng `"Của hàng hóa thuộc phân nhóm X"` thì gọi đệ quy phân loại máy chủ tới đúng mức `X` hoặc trả `DUNG_HOI` nếu thiếu thông tin máy chủ. |

### Lược đồ đầu vào và đầu ra (`schema`)

**Đầu vào chuẩn `dauVao`:**
- `tenHang` (`string`): tên hàng hóa chuẩn hóa.
- `moTa` (`string`): mô tả lô hàng, công dụng, vật liệu, trạng thái đóng gói hoặc tháo rời.
- `vatLieu` (`string`, tùy chọn): vật liệu chính hoặc tỷ lệ khối lượng/giá trị nguyên liệu (ghi bằng số nguyên, không dùng ký tự phần trăm).
- `thanhPhan` (`Array`, tùy chọn): danh sách các món/bộ phận cấu thành `[{ ten, vaiTro, vatLieu, nhomDuKien, giaTriTyLe, laBaoBi }]`.
- `mayChu` (`object`, tùy chọn): thông tin máy chủ `{ ten, nhom, phanNhom, duKien }` khi hàng là bộ phận máy.
- `dongGoiBanLe` (`boolean | null`): lô hàng có đóng gói sẵn để bán trực tiếp cho người tiêu dùng cuối cùng hay không.
- `dongBoThaoRoi` (`boolean | null`): các bộ phận có đi đồng bộ để lắp thành một máy/sản phẩm hoàn chỉnh hay không.
- `duKienBoSung` (`object`, tùy chọn): câu trả lời bổ sung của người khai sau lượt `DUNG_HOI`.

**Đầu ra chuẩn của `phanRaHangPhucHop` và `xacDinhMayChuBoPhan`:**
- `cauTruc` (`string`): một trong 6 mã cấu trúc ở mục 3.
- `trangThai` (`"CHOT" | "DUNG_HOI" | "TACH_DONG"`):
  - `CHOT`: đã đủ dữ kiện và có trích dẫn nguyên văn ở cấp nhóm/phân nhóm/dòng cần tìm.
  - `DUNG_HOI`: thiếu dữ kiện luật định (ví dụ chưa rõ máy chủ chở người hay không, hoặc chưa rõ 3 điều kiện bộ bán lẻ) -> **cấm đoán mã 8 số**.
  - `TACH_DONG`: lô hàng không đạt điều kiện gộp bộ hoặc có món phụ không thuộc bộ -> trả danh sách `dongKhaiRieng[]` để người khai tách dòng trên tờ khai.
- `nhom4` (`string | null`), `phanNhom6` (`string | null`), `ma8` (`string | null`), `ungVienMa8` (`string[]`).
- `thanhPhanChinh` (`object | null`), `dongKhaiRieng` (`Array<{ ten, lyDo, nhomDuKien }>`).
- `truyVetMayChu` (`object | null`): kết quả đệ quy máy chủ tới mức `X` (`maMayChuMucX`, `trangThai`, `cauHoi`).
- `cauHoi` (`object | null`): `{ khoa, noiDung, luaChon, dieuKienLuat, batBuoc: true }` khi `trangThai === "DUNG_HOI"`.
- `gir` (`object`): đầu ra bắt buộc đi qua `lib/gir.js` gồm `determinations[]` (mỗi mục có `basis` — mức căn cứ pháp lý của trích dẫn, và `evidence` — bằng chứng đối chiếu nguyên văn) và `disclaimer`.
- `trichDan` (`Array<{ idCau, nguyenVan }>`): mọi đoạn luật đã được `ghim` (ghim tọa độ nguyên văn) thành công từ `data/luat-goc/`.

---

## 2. Tài sản kho luật bắt buộc tái sử dụng

S2 **không tự viết lại** bảng luật hay cơ chế trích dẫn đã có trong kho; mọi xử lý phải gọi lại đúng các tài sản sau:

1. **Kho luật gốc (`data/luat-goc/`):**
   - `data/luat-goc/gir.jsonl`: các nút `gir:1`, `gir:2:a`, `gir:2:b`, `gir:3:a`, `gir:3:b`, `gir:3:c`, `gir:5`, `gir:5:a`, `gir:5:b`, `gir:6`.
   - `data/luat-goc/phan.jsonl`: các nút `phan:XVI:cg:2:a`, `phan:XVI:cg:2:b`, `phan:XVI:cg:2:c`, `phan:XVI:cg:3`, `phan:XVI:cg:4`, `phan:XV:cg:1:f`, `phan:XV:cg:2`.
   - `data/luat-goc/nhom.jsonl`, `data/luat-goc/bieu.jsonl`, `data/luat-goc/wco.jsonl`: tên biểu thuế, chú giải chi tiết nhóm và ý kiến phân loại `WCO` (Tổ chức Hải quan Thế giới).
2. **`lib/gir.js` (Luật bất biến 6):**
   - Mọi nhãn `GIR` (Quy tắc tổng quát giải thích việc phân loại hàng hoá) phát ra từ S2 **bắt buộc** đi qua `lib/gir.js` kèm `basis` (`RULE_TABLE` hoặc `DETERMINISTIC`, không dùng `LLM_ASSERTED` để chốt) và `evidence` dẫn tọa độ nguyên văn.
3. **`lib/do-thi/chu-giai-2-phan-xvi.js`:**
   - Tái sử dụng `xetChuGiai2PhanXVI` và `THU_TU_AP_DUNG` (`LOAI_TRU_CHU_GIAI_1` -> `2a_DINH_DANH_RIENG` -> `2b_BO_PHAN_CHUYEN_DUNG` -> `2c_BO_PHAN_CON_LAI`) làm lớp tiền xử lý bắt buộc trước khi tách máy chủ ở `B6`.
4. **`lib/tri-thuc/goi-bac.js`:**
   - Gọi `goiBac` (và chế độ đủ khi bật công tắc `HS_GOI_BAC_DU`) để nạp trọn câu loại trừ, chú giải dẫn chiếu và dòng biểu thuế cùng cấp khi cần mở rộng ứng viên phức hợp hoặc đệ quy máy chủ.
5. **`lib/tri-thuc/ghim-toa-do.js` và `lib/tri-thuc/kiem-vet.js`:**
   - Mọi đoạn trích `trichDan[]` đều phải kiểm `ghim(idCau, nguyenVan).ok === true` và đường đi nhiều bước phải vượt qua `kiemVet` (kiểm vết nguyên văn và liền mạch bậc).

---

## 3. Khế ước phân rã 6 cấu trúc lô hàng

| Mã cấu trúc | Điều kiện nhận diện | Quy tắc cốt lõi & đầu ra bắt buộc |
|---|---|---|
| `DON_LE` | Một mặt hàng thuần nhất hoàn chỉnh, không kèm món khác, không tháo rời, không phải bộ phận phụ thuộc máy chủ. | Đi thẳng `B0 -> B1 -> B6` theo `GIR 1` (`gir:1`) và `GIR 6` (`gir:6`). Không kích hoạt `GIR 2a/3/5`. |
| `BO_BAN_LE` | Hàng đóng cùng nhau nhiều món khác nhóm, hoặc kèm phụ kiện/linh kiện phụ khi bán. | Kiểm đủ **3 điều kiện bộ bán lẻ** theo chú giải `gir:3:b`: (1) có ít nhất 2 sản phẩm thoạt nhìn thuộc các nhóm khác nhau; (2) đóng cùng nhau phục vụ một nhu cầu/hoạt động cụ thể; (3) đóng gói sẵn phù hợp bán trực tiếp cho người tiêu dùng cuối cùng không cần đóng gói lại. Đạt đủ 3 điều kiện -> xác định `thanhPhanChinh` tạo đặc trưng cơ bản theo `gir:3:b`. **Không đạt đủ 3 điều kiện** -> trả `TACH_DONG` kèm `dongKhaiRieng[]` cho các món phụ phải tách dòng khai riêng. Lưu ý: nếu `GIR 1` + chú giải/ý kiến `WCO` đã quy định đích danh (như đầu sen đơn với bộ vòi sen có van chia nước), ghi rõ ranh giới trước khi kết luận. |
| `TO_HOP_LIEN_HOP` | Hai hay nhiều máy lắp ghép thành thiết bị đồng bộ (`phan:XVI:cg:3`) hoặc các bộ phận cấu thành riêng lẻ liên kết bằng ống, bộ phận truyền, cáp điện để thực hiện 1 chức năng rõ (`phan:XVI:cg:4`). | Ưu tiên kiểm Chú giải 4 Phần XVI (`phan:XVI:cg:4`): nếu thực hiện **1 chức năng xác định rõ** quy định chi tiết tại Chương 84/85 -> xếp toàn bộ tổ hợp vào nhóm chức năng đó theo `GIR 1`. Nếu thực hiện **nhiều chức năng khác nhau/bổ trợ** không rơi vào Chú giải 4 -> áp Chú giải 3 Phần XVI (`phan:XVI:cg:3`) theo máy thực hiện chức năng chính; thiếu dữ kiện về chức năng chính -> trả `DUNG_HOI`. |
| `DA_CHUC_NANG` | Thiết bị đa chức năng ngoài phạm vi giải quyết của `GIR 1` + Chú giải Phần/Chương, hoặc bộ nhiều món ngang bằng không phân định được theo `3(a)`/`3(b)`, hoặc có bao bì/hộp đựng chuyên dùng đi kèm. | Bắt buộc chứng minh lý do `GIR 1` không giải quyết được, rồi đi tuần tự `GIR 3(a) -> 3(b) -> 3(c)` (`gir:3:b`, `gir:3:c`), dừng ở quy tắc đầu tiên giải quyết được. Chỉ khi không xác định được đặc trưng cơ bản mới rơi xuống `gir:3:c` (nhóm cuối cùng theo thứ tự đánh số). Nếu có hộp/bao đựng chuyên dùng đi kèm, kiểm 3 điều kiện `gir:5:a` và điều kiện dùng lặp lại `gir:5:b` (`gir:5`): bao bì không nổi trội hơn hàng chứa đựng mới xếp cùng hàng. |
| `THAO_ROI_DONG_BO` | Hàng ở dạng chưa hoàn chỉnh, chưa hoàn thiện, hoặc tháo rời chưa lắp ráp đồng bộ để đóng gói/vận chuyển (`SKD/CKD` — bộ linh kiện lắp ráp bán phần hoặc bộ linh kiện đồng bộ chưa lắp ráp hoàn toàn). | Áp `gir:2:a`: chỉ xếp vào nhóm hàng hoàn chỉnh khi đã có **đặc trưng cơ bản** của hàng hoàn chỉnh hoặc đủ các bộ phận cấu thành để lắp ráp thành hàng hoàn chỉnh (không tính linh kiện dự phòng vượt nhu cầu đồng bộ). Thiếu dữ kiện đồng bộ hoặc thiếu thành phần cốt lõi -> trả `DUNG_HOI` hoặc `TACH_DONG` cho phần dư thừa. |
| `BO_PHAN_PHU_THUOC_MAY_CHU` | Bộ phận, linh kiện, phụ tùng của máy móc hoặc thiết bị; đặc biệt khi xuống bậc 8 số gặp dòng dạng `"Của hàng hóa thuộc phân nhóm X"`. | **Bước 1 (B0 & B1):** Soát Chú giải 1 Phần XV (`phan:XV:cg:1:f`), Chú giải 2 Phần XV (`phan:XV:cg:2` — bộ phận công dụng chung không sang Phần XVI), và chạy `xetChuGiai2PhanXVI` đúng thứ tự `2(a) -> 2(b) -> 2(c)`. Nhóm định danh riêng (`2(a)`, ví dụ `8414`, `8482`, `8483`) **luôn thắng** nhóm bộ phận (`8431`, `8504.90`). **Bước 2 (B6 đệ quy máy chủ):** Nếu dòng 8 số có dạng `"Của hàng hóa thuộc phân nhóm X"`, bắt buộc gọi đệ quy `xacDinhMayChuBoPhan` để phân loại máy chủ tới đúng mức `X`. Nếu thiếu dữ kiện quyết định nhánh `X` của máy chủ (ví dụ vận thăng `8428.10` chở người hay chở hàng) -> trả `DUNG_HOI` kèm câu hỏi pháp lý đúng điều kiện tách `X`. |

---

## 4. Rào nghiêm ngặt `ADR-0004` và an toàn đường khách (`L1`)

1. **Cấm viện dẫn `GIR 3` khi `GIR 1` + Chú giải Phần/Chương đã giải quyết xong:**
   - Ví dụ: quạt giải nhiệt máy biến áp thuộc `8414` theo Chú giải 2(a) Phần XVI (`phan:XVI:cg:2:a`), hay bộ phận có công dụng chung bằng thép thuộc Phần XV theo Chú giải 2 Phần XV (`phan:XV:cg:2`), hay tổ hợp máy thực hiện 1 chức năng rõ thuộc Chú giải 4 Phần XVI (`phan:XVI:cg:4`) đều chốt ở `GIR 1` + `GIR 6`. Phát sinh nhãn `GIR 3(a)/3(b)/3(c)` trong các trường hợp này là **vi phạm hợp đồng**.
2. **Bắt buộc đi qua `lib/gir.js` kèm `basis` và `evidence`:**
   - Cấm gắn chuỗi `"GIR ..."` tự do trong phản hồi. Mọi trích dẫn quy tắc phải gọi `lib/gir.js` với `basis` là `RULE_TABLE` hoặc `DETERMINISTIC` và đính kèm `evidence` có `idCau` ghim được bằng `ghim-toa-do.js`.
3. **Cấm suy đoán khi thiếu dữ kiện ở đệ quy `B6`:**
   - Gặp dòng `"Của hàng hóa thuộc phân nhóm X"` mà thông tin máy chủ ở trạng thái chưa rõ -> bắt buộc dừng hỏi (`DUNG_HOI`), cấm tự suy diễn máy chủ phổ biến để chọn 8 số.
4. **An toàn ranh giới `L1` (không tự ý đổi quyết định mô hình ngôn ngữ lớn `LLM` trên đường khách):**
   - Trong giai đoạn lập hợp đồng này, không sửa `lib/`, `api/`, `data/luat/bang-co.json`.
   - Khi triển khai mã ở PR sau, mọi kết nối vào đường khách phải bọc sau lớp nối trung gian dễ rút-cắm (`adapter`) và công tắc mặc định TẮT (tên cờ mới dự kiến viết chữ thường là `hs_goi_bac_hang_phuc_hop`; chỉ đăng ký tên cờ chữ hoa vào `data/luat/bang-co.json` trong PR thực thi mã theo đúng quy trình `L1`).

---

## 5. Bộ 6 ca mẫu chuẩn và cổng giữ hợp đồng

Bộ 6 ca mẫu tại [`mau/s2-hang-phuc-hop.json`](mau/s2-hang-phuc-hop.json) phủ đủ 6 cấu trúc và các rào chặn trọng yếu:

1. `s2-01` — **Con lăn vận thăng bằng thép** (`BO_PHAN_PHU_THUOC_MAY_CHU`): đệ quy máy chủ `8428.10` tách `84313110` vs `84313120`, thiếu dữ kiện chở người thì `DUNG_HOI`.
2. `s2-02` — **Quạt giải nhiệt máy biến áp GFDD470-150** (`BO_PHAN_PHU_THUOC_MAY_CHU`): Chú giải 2(a) Phần XVI giữ ở `8414` (`84145949` / `84145999`), chặn không cho sang `85049090`.
3. `s2-03` — **Bát sen nhựa ABS kèm vòi + van chia nước vs bát sen đơn** (`BO_BAN_LE`): đối chiếu `wco:392490:6` và `gir:3:b` tách ranh giới `39249090` với `84818099` khi không đạt bộ bán lẻ.
4. `s2-04` — **Cụm dây chuyền phun sơn đồ gỗ liên kết băng tải, buồng phun, buồng sấy** (`TO_HOP_LIEN_HOP`): Chú giải 4 Phần XVI (`phan:XVI:cg:4`) và ranh giới Chú giải 3 (`phan:XVI:cg:3`) -> `84248950`.
5. `s2-05` — **Tủ phân phối điện mô-đun tháo rời đồng bộ để vận chuyển** (`THAO_ROI_DONG_BO`): `GIR 2(a)` (`gir:2:a`) + Chú giải 2(b) Phần XVI + `GIR 6` -> `85381019` / `85381029`.
6. `s2-06` — **Bộ dụng cụ khẩn cấp ô tô kèm túi đựng chuyên dùng** (`DA_CHUC_NANG`): không phân định được theo `3(a)`/`3(b)`, xét bao bì theo `GIR 5(a)` (`gir:5`, `gir:5:a`), áp `GIR 3(c)` (`gir:3:c`) lấy nhóm sau cùng `90262050`.

Cổng kiểm tự động `scripts/test-hop-dong-s2-hang-phuc-hop.mjs`:
- **Chặng 1 (luôn chạy ngay):** kiểm tra toàn vẹn tệp tài liệu, 0 ký tự phần trăm, 0 tên cờ chữ hoa lạ chưa có trong `data/luat/bang-co.json`, kiểm đủ ít nhất 6 ca mẫu, ghim toàn bộ `idCau` + `nguyenVan` qua `lib/tri-thuc/ghim-toa-do.js`, kiểm toàn bộ mã 8 số tồn tại trong `data/tax.json`, và kiểm cấu trúc xuất của `lib/gir.js`.
- **Chặng 2 (tự bật khi có 2 mô-đun đích):** nạp `lib/tri-thuc/hang-phuc-hop.js` và `lib/tri-thuc/may-chu-bo-phan.js`, chạy kiểm thử toàn bộ 6 ca mẫu.
