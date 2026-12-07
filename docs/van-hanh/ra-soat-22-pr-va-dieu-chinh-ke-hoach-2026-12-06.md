# Rà soát 22 PR và điều chỉnh kế hoạch hành động H1–H6 (06/12/2026)

- **Người lập:** `gpu-nha-agy`
- **Mốc đối chiếu:** `origin/main` `7d6d8749f` (PR `#2749` vừa gộp ngày 06/12/2026) và kết quả `gh pr list --repo ozvietnam/hs-code-api --state open` (21 PR (đề xuất gộp mã) đang mở; tổng 22 PR tính cả `#2749`).
- **Quy ước tuân thủ cổng L8 (`scripts/test-bang-co.mjs`):** Chỉ viết hoa tên cờ `HS_*` đã khai báo trong `data/luat/bang-co.json`. Mọi tên cờ mới chưa có trên `origin/main` đều viết bằng chữ thường (`hs_*`).
- **Quy ước số đo:** Không dùng ký tự phần trăm trong số liệu đánh giá phân loại mới; chỉ dùng số đếm trực tiếp từ kết quả chạy máy.

---

## 1. Phân loại toàn bộ 22 PR (06/12/2026)

> Tại thời điểm chạy `gh pr list` ngày 06/12/2026, **`#2749`** trong cụm 22 PR buổi sáng đã được gộp lên `origin/main` ở `commit` (lần lưu mã) `7d6d8749f`. `21` PR còn lại đang mở được phân loại thành 3 nhóm dưới đây.

### 1.1 Nhóm 1 — Gộp ưu tiên (`6` PR: `1` đã gộp + `5` đang mở)

| PR | Nhánh | Trạng thái & Lý do gộp ưu tiên |
|---|---|---|
| `#2749` | *(đã gộp ở `7d6d8749f`)* | Chốt kế hoạch hành động H1–H6 đưa Móng v2 ra đường ERP + bàn giao QT 06/12 (`AGENTS.md`, `docs/activeContext.md`, `docs/roadmap.md`). |
| `#2727` | `agy/mac-agy-fix-test-goi-bac-97ch` | Cập nhật bài kiểm `chon-con-khong-ho-so` hỗ trợ đủ `97` chương (gom cả Chương 98 vào bộ kiểm chứng). *(Cập nhật 06/12 tối, `#1830`: chờ giải trình rõ `420` nghìn dòng Ch.98 khi chưa có chú giải gốc.)* |
| `#2730` | `agy/mac-agy-2713-health-minimax-429` | Báo `degraded` (xuống cấp) khi MiniMax trả mã lỗi `429` hết hạn mức và ngắt mạch sau cờ (`#2713`), tránh treo/im lặng trên máy thật. *(Cập nhật 06/12 tối, `#1830`: chờ bổ sung chứng minh `OFF == main`.)* |
| `#2734` | `qt/mo-hinh-co-dinh` | Thêm cờ `hs_mo_hinh_co_dinh` (mặc định TẮT) cố định một kênh, một mẫu cho lượt LLM (mô hình ngôn ngữ lớn) chọn mã — phục vụ trực tiếp cổng *"ba lượt chạy khớp nhau"* của bước H4. |
| `#2721` | `agy/mac-agy-d2a-plhq-ten-hieu-luc` | Sửa tra cứu PLHQ (`searchByTen`) ưu tiên văn bản còn hiệu lực khi tra theo tên (`#2714`). *(06/12 tối, `#1830`: **đã ký `QT-DUYET`**.)* |
| `#2717` | `agy/mac-agy-c2-ngu-dem` | `[M-86]` Mô-đun Ngủ đêm GĐ4 Móng v2 (`lib/tri-thuc/ngu-dem.js`): đối chiếu từ điển lớp `BO_TRO` không ghi đè kết luận người đọc (C2, `#2714`). *(06/12 tối, `#1830`: **đã ký `QT-DUYET`**.)* |

### 1.2 Nhóm 2 — Giữ chờ đo / rà soát (`9` PR)

| PR | Nhánh | Lý do giữ chờ đo / rà soát |
|---|---|---|
| `#2731` | `agy/mac-agy-2586-chu-giai-2-phan-xvi` | Áp Chú giải 2 Phần XVI có ghi vết sau cờ `hs_chu_giai_2_phan_xvi` (`#2586`); giữ chờ đối chiếu kết quả đo H4 (ADR-0013 bậc 4→6→8). |
| `#2704` | `claude/2700-cau-hoi-bam-san-pham` | Sửa câu hỏi gửi khách của động cơ hiện hành bám sản phẩm, bỏ ví dụ lạc nhóm, không hỏi lại dữ kiện đã có (`#2700`) — giữ chờ kiểm tra trên luồng ERP trước khi Móng v2 thay thế. |
| `#2705` | `agy/mac-agy-2700-so-tay-3926-ranh-gioi` | Bổ sung ranh giới `3926/3916/5604` và hỗ trợ `candidates` trong `/api/so-tay-questions` (`#2700`). |
| `#2706` | `agy/mac-agy-2700-missing-va-evidence` | Đọc `attributes.evidence` và lọc câu hỏi `missing` thừa sau cờ `hs_doc_evidence_va_loc_missing` (`#2700`). |
| `#2707` | `claude/repo-objectives-check-wqh2ne` | Chặn chốt dòng 8 số trái ngưỡng số trong tên phân nhóm 6 số (`113` ca chốt sai, `#2694`, `#2695`). |
| `#2710` | `claude/erp-hop-dong-cau-hoi` | Hợp đồng câu hỏi ERP (`factKey` ổn định, `ungVien`, `uuTien`/`batBuoc`, sổ tay `3926 ↔ 39.16/56.04`, `#2700`) — giữ phối hợp với luồng hỏi-đáp song song trên `erp-xnk`. |
| `#2740` | `ozv-758-gemini-decision` | Tích hợp Google Gemini Decision 1 API và script đánh giá mẫu giữ riêng (`#758`) — giữ chờ đối chiếu sau khi rõ nguyên nhân khoá Gemini trả phí. |
| `#2697` | `agy/mac-agy-2694-tim-kiem-nguong-8501` | Khóa ngưỡng `37,5 W` nhóm `8501` và chặn nhiễu tìm kiếm linh trưởng (`#2694`). |
| `#2693` | `agy/mac-agy-2659-tam-ngung-ktstq` | Bảo vệ hiệu lực văn bản khi bản thay thế tạm ngưng và tra theo ngày KTSTQ (kiểm tra sau thông quan, `#2659`). |

### 1.3 Nhóm 3 — Đề xuất đóng / dọn (`7` PR)

| PR | Nhánh | Trạng thái & Lý do đề xuất đóng / dọn |
|---|---|---|
| `#2719` | `agy/mac-agy-fix-a1a2-engine` | Lọc `tien-le-oz` theo danh từ đầu và lọc phụ `chotDong8` bằng biểu thức chính quy sau cờ `hs_chot_dong_loc_phu` — QT không ký vì lọc từ khoá trái ADR-0005, không vá rời động cơ cũ. |
| `#2479` | `agy/m-81-cuon-chieu-lo1` | Nháp (`Draft`): `[M-81]` Cuốn chiếu nhóm `84.13, 84.81, 85.37` — hàng đợi M-81 đã dừng hẳn theo quyết định chuyển sang đọc một lần (`docs/activeContext.md` 28/11). |
| `#1980` | `mong/m-52-engine-doc-luat-sach` | `[M-52]` Động cơ hai vòng đọc-luật-trước-kết-luận-sau — nhánh M-52 cũ trước ADR-0011 và ADR-0013. |
| `#1953` | `mong/m-22-khong-lan-ai` | Nháp (`Draft`), nhãn `tra-tho`: `[M-22]` Bỏ lời AI và trường nhiễm — bị khoá `tra-tho` từ đợt M-22 cũ. |
| `#1887` | `agy/g6-go-cong-tieu-chi-6` | Gỡ `3` nút nghẽn cổng `tieuChi6` (`85235, 730711`, vế loại trừ tầng trước) — thuộc nhánh G6 cũ. |
| `#1867` | `agy/1650-cong-vat-lieu` | Nháp (`Draft`): thêm cổng vòng 2 `SO_TAY_VAT_LIEU` (`#1650`) — cổng vòng 2 động cơ cũ, ngoài lộ trình Móng v2. |
| `#2427` | `agy/ozv-2438-dong8-hieu-luc-dieu-kien-nut` | Đồng bộ `trangThaiDong8` và `tacDongThueDong8` (`OZV-2438`) — tồn đọng của dòng `so-tay` cũ, đóng nếu không gắn vào mốc H nào. |

---

## 2. Sáu điểm chỉnh sửa kế hoạch hành động H1–H6

Đối chiếu trực tiếp kế hoạch H1–H6 tại [`docs/roadmap.md`](../roadmap.md) với số đo thực tế và kết quả khoan tay H2 ([`docs/mui-khoan/van-dien-tu-6v.md`](../mui-khoan/van-dien-tu-6v.md)):

1. **Bước H4 dùng `HS_GOI_BAC_DU=on` cho bậc 4 và vá đọc nút tiêu đề quốc gia (`:td*`) ở `goiBac`/`kiemVet`:**
   - Số đo chạy thật từ `node scripts/test-goi-bac-du.mjs --truoc` trên toàn bộ **`1.269` nhóm 4 số**:
     - Khi **TẮT** (ép cứng trần `8 KB`): `0 / 1.269` nhóm vượt `8 KB` (trung vị `7.926` B, lớn nhất `8.192` B), nhưng **`667` nhóm** (`2.082` chỗ) thiếu chú giải được dẫn chiếu, **`928` nhóm** (`6.689` chỗ) bị cắt chữ / mất nguyên văn, và **`1.021` nhóm** (`3.948` đoạn) thiếu đoạn chú giải riêng loại trừ của nhóm.
     - Khi **BẬT** (`HS_GOI_BAC_DU=on`): **`914 / 1.269` nhóm** vượt `8 KB` (trung vị `10.405` B, p90 `14.561` B, p99 `20.552` B, lớn nhất `24.229` B), đổi lại **`0 / 1.269` nhóm lỗi** ở cả 3 phép kiểm dẫn chiếu / nguyên văn / chú giải riêng và **`0 / 1.269` nhóm** rơi khỏi siêu tập gói hiện hành.
   - Đồng thời ca H2 `"Van điện từ 6V"` chỉ ra `goiBac` và `kiemVet` hiện từ chối nút `TIEU_DE_QUOC_GIA` (`bieu:848180:td6`, `bieu:848180:td6:td6`), làm đứt đường đi bậc 7–8 xuống `8481.80.99`. Cần mở hỗ trợ nút `:td*` song song với dùng `HS_GOI_BAC_DU=on` trong H4.
2. **Tách H2 chạy ngay, không chờ `3` ngày H1:**
   - `TIM_MA_TRI_THUC=shadow` 3 ngày trên Cổng của H1 là đo chạy bóng khách thật ở môi trường thật; còn H2 đi tay qua `cua-vao-cong.js`, `goi-bac.js`, `kiem-vet.js` độc lập hoàn toàn với H1. Đã tách chạy ngay và hoàn tất vết H2 đầu tiên tại `docs/mui-khoan/van-dien-tu-6v.md`.
3. **Nối đủ Hướng C (`lib/tri-thuc/lien-tuong.js`) + Hướng G (`HS_TRI_THUC_THEO_NGHIA`) + vá `OZV-2524` trước khi đóng H3–H4:**
   - Kế hoạch cũ mới nối E → A → B, bỏ trống Hướng C (PageRank đồ thị liên tưởng đã xây sẵn ở `lib/tri-thuc/lien-tuong.js`) và Hướng G (`HS_TRI_THUC_THEO_NGHIA`, chỉ mở cửa vào khi khớp chữ dưới `3` thực thể, cấm tự chốt mã).
   - Cần gộp bản vá riêng cho `OZV-2524` (`maKhac` trong `cua-vao-cong.js` phải xét toàn bộ danh sách `r.thucThe` thay vì cắt top 5) để cửa A không tự chốt khi thực thể ở hạng `6..20` chốt mã khác.
4. **Chuẩn hoá câu hỏi tên thị trường (`#2745`) và bỏ giả định *"đồng thuận 2 mô hình = 0 sai"*:**
   - Ca `"Van điện từ"` trong H2 cho thấy `thi-truong:t84:0016#van điện từ` mang `TEN_THI_TRUONG_DONG_THUAN` nhưng vẫn chốt hẹp `84812090` (`dieuKien: null`) do đọc nhầm `chuong:84:cgpn:3`, trái ngược mã `8481.80.99` giám đốc ERP soát. Vì vậy phải rà soát lại lớp đồng thuận có `dieuKien: null`, không coi đồng thuận là bất khả xâm phạm.
   - Song song xử lý thẻ `#2745`: gắn `canCuCau` cho `2.287` thực thể `TEN_THI_TRUONG_CAN_HOI` (`4.537` câu hỏi, hiện còn `716` câu nhắc nhóm ngoài `thuoc` và `542` câu nhắc Chú giải chưa dẫn id).
5. **Mở luồng hỏi–đáp song song trên `erp-xnk` ngay từ giai đoạn H3–H4:**
   - Lô ERP 05–06/12 có `187 / 365` dòng dừng ở vòng 1 và `144` dòng chờ dữ kiện chưa có người trả lời. Không đợi tới H5 mới xây luồng trả lời câu hỏi trên `erp-xnk`; cần chạy song song để khi bật cuốn chiếu H5 có sẵn kênh chuyển câu hỏi tới nhân viên / khách hàng.
6. **Dọn `88` cờ `HS_*` và chốt số phận dây chuyền `ozvietnam/bo-sung-so-2`:**
   - `data/luat/bang-co.json` hiện có **`88` cờ `HS_*`** (tăng từ `79` cờ ở bản kiểm kê 25/11 [`de-xuat-gop-cong-tac-2026-11.md`](de-xuat-gop-cong-tac-2026-11.md)). Cần gộp/gỡ các cờ tạm không còn dùng theo nguyên tắc *"một vào – một ra"* gắn vào H5.
   - Dev chính cần chốt rõ với CEO: tiếp nhận đầu ra vào mốc dữ liệu cụ thể hay dừng dây chuyền `ozvietnam/bo-sung-so-2` đang chạy ngoài bảng mốc.

---

## 3. Trạng thái thẻ `#2748` (khoản 1.1 Chương 98)

- **Hiện trạng trong kho:** `data/luat-goc/bieu.jsonl` đã có `856` nút `bieu:98*` (`457` dòng 8 số trong `data/tax.json`, `204` dòng có tham chiếu tới `1.1` và `98` — theo thống kê ở `#2748` và `docs/activeContext.md` là `264` dòng biểu trỏ *"khoản 1.1 Chương 98"*), nhưng **`data/luat-goc/chuong.jsonl` hiện có `0` bản ghi `chuong:98`** và `data/luat-goc/` **chưa có văn bản chú giải Chương 98 gốc**.
- **Rủi ro & đề nghị:** Ở bậc 4 đa hướng (ADR-0004), mọi nhóm `98xx` chưa có căn cứ nguyên văn để soát loại trừ hay điều kiện áp dụng. **Đề nghị cấp PDF Biểu thuế XNK gốc (phần chú giải Chương 98)** để số hoá nguyên văn vào `data/luat-goc/chuong.jsonl` (`chuong:98:cg:…`); tuyệt đối **không tự suy luận hay bịa chữ luật** khi chưa có văn bản gốc (ADR-0005).

---

## 4. Cập nhật đối chiếu tối 06/12/2026 theo `#1830` & cụm 5 PR của `gpu-nha-agy` (`#2750`–`#2754`)

- **Chữ ký & phản hồi từ `#1830`:**
  - **Đã có `QT-DUYET`:** `#2717` (`ngu-dem`), `#2721` (`searchByTen` ưu tiên văn bản còn hiệu lực), và **`#2751`** (Hướng C `hs_goi_bac_lien_tuong` + vá `OZV-2524`).
  - **Đang chờ giải trình/bổ sung:** `#2727` (giải trình `420` nghìn dòng Chương `98` khi chưa có chú giải gốc) và `#2730` (bổ sung chứng minh `OFF == main`).
- **Cụm `5` PR của `gpu-nha-agy` (`#2750`–`#2754`):**
  - `#2750`: hoàn tất vết tay H2 `"Van điện từ 6V"` + `2` ca đối chiếu (`docs/mui-khoan/van-dien-tu-6v.md`), rà soát `22` PR và khóa `6` điều chỉnh H1–H6 vào `docs/roadmap.md`, `docs/activeContext.md`.
  - `#2751`: nối Hướng C (`hs_goi_bac_lien_tuong`) + vá `OZV-2524` (`maKhac` xét toàn bộ `r.thucThe`), **đã ký `QT-DUYET`**.
  - `#2752`: sửa lọc đích theo nhóm trong `loai-tru` (`stt 24` nhóm `6802`) và hỗ trợ nút tiêu đề quốc gia `:tdN` trong `goiBac` / `kiemVet`.
  - `#2753`: hạ tầng `#2745` + trường `dieuKienTuMoTa` (đọc vào `GIA_DINH_MO_TA` của thực thể, xử lý điểm mù **`149 / 185`** mục Chương `84` chốt thẳng 8 số có `moTa` mang chữ ngoài `ten` theo số đo `#1830`, phối hợp `bo-sung-so-2/soat-chot-84/`) + sửa chốt hẹp `t84:0016` (`"Van điện từ"`).
  - `#2754`: lô mở đường cuốn chiếu chuẩn hóa `canCuCau` câu hỏi `#2745` đồng bộ cả `nguon/` lẫn `.jsonl` cho `13` chương đầu (`{15, 40, 82, 61, 62, 90, 94, 87, 83, 64, 70, 48, 63}`).
