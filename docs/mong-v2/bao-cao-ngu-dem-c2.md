# Báo cáo C2: Diễn tập "Ngủ đêm" (GĐ 4 Móng v2, ADR-0013 §3–4)

- **Ngày chạy:** 2026-12-05 (`origin/main @ e187726d3`)
- **Mô-đun & CLI:** [`lib/tri-thuc/ngu-dem.js`](../../lib/tri-thuc/ngu-dem.js), [`scripts/tri-thuc/ngu-dem.mjs`](../../scripts/tri-thuc/ngu-dem.mjs)
- **Kiểm chứng tự động:** [`scripts/test-tri-thuc-ngu-dem.mjs`](../../scripts/test-tri-thuc-ngu-dem.mjs) (14/14 ca đạt, đã đăng ký vào `scripts/danh-sach-test.txt`)
- **Ranh giới L1:** Chạy lô ngoại tuyến ban đêm, **không** nằm trên đường khách trực tuyến (`api/`, `lib/engine-loop.js`, `lib/classify.js`, `server.js` không nạp `ngu-dem`), không gọi LLM, không dùng mạng.

---

## 1. Kết quả diễn tập 1 đêm trên 100 tên hàng ẩn danh

**Nguồn đầu vào (chỉ giữ `{ id, tenHang }`, bỏ toàn bộ mã đáp án / nguồn TB-TCHQ / trường khách):**
- 50 tên từ `tests/bo-50-ca-tb-tchq.json` (`tb50-1`..`tb50-50`)
- 50 tên từ `refs/pr2712-head:tests/bo-50-ca-luat-2.json` (`luat2-1`..`luat2-50`)

**Bốn con số chốt:**

> **`100 tên · 0 chốt bổ sung · 100 vào hàng chờ · 0 tên ghi đè kết luận của người đọc`**

| Chỉ số | Giá trị đo | Ghi chú |
|---|---|---|
| Tổng tên đầu vào (`N`) | **100** | 100 câu mô tả hàng đa mệnh đề từ 2 bộ TB-TCHQ, đã lọc/che PII |
| Chốt bổ sung (`X`, `lop: "BO_TRO"`, `nguon: "ngu-dem:..."`) | **0** | Không có câu mô tả dài nào trùng khớp trọn cụm một thực thể đồng thuận A=B / trọng tài hiện có — tránh tuyệt đối việc cắt ngắn tên gây chốt nhầm |
| Đưa vào hàng chờ (`Y`, `hang-cho-ngu-dem.jsonl`) | **100** | Toàn bộ 100 ca ở trạng thái `KHOP_MOT_PHAN` (`huongXuLy: "DOC_MOT_LAN"`): **52** ca kèm thực thể ứng viên (trong đó **9** ca có ứng viên mang `ma` từ khớp một phần `NAM_TRONG_CAU`/`CHUA_CUM`), **48** ca có `cauLuatGoiY` từ FTS5 (`CUM_CON`) |
| Ghi đè kết luận / `chot` / `LUAT` / `HUONG_DAN` của thực thể gốc | **0** | Cổng bất biến máy `kiemBatBienNguDem()` đạt (`hopLe: true`, `viPham: []`) |

---

## 2. Kiểm chứng nhánh chốt bổ sung (`BO_TRO`) & các ca ngược (`scripts/test-tri-thuc-ngu-dem.mjs`)

Trên mẻ kiểm thử hỗn hợp 8 ca (`2026-12-05`) trong `scripts/test-tri-thuc-ngu-dem.mjs`:
- **Tổng hợp:** **`8 tên · 2 chốt bổ sung · 6 vào hàng chờ · 0 tên ghi đè kết luận của người đọc`** (`14/14` kiểm định đạt).
- **Chốt bổ sung (`BO_TRO`):**
  - `"móng tay giả"` (đồng thuận `A=B` trong Ch.39, `maThamChieu: "39269099"`) → xuất bản ghi `lop: "BO_TRO"`, `nguon: "ngu-dem:2026-12-05"`, kèm `toaDoGhim` hợp lệ qua `ghim-toa-do`, **không** có trường `chot` hay `ketLuan`.
  - `"Bình nhựa rỗng"` (trọng tài `TRONG_TAI` trong Ch.39, `maThamChieu: "39233090"`) → xuất bản ghi `lop: "BO_TRO"`, `nguon: "ngu-dem:2026-12-05"`, **không** ghi đè thực thể gốc.
- **Đẩy vào hàng chờ (`hang-cho-ngu-dem.jsonl`):**
  - Lệch `goiYChuyenGia` (`"móng tay giả"` kèm gợi ý `"3304"`): `LECH_UNG_VIEN` (`TRONG_TAI`).
  - Lệch nhiều chương (`"Giá đỡ kẹp điện thoại xe ô tô"` Ch.39 vs Ch.73, `"Vòng đệm nhựa"` `39269099` vs `39269059`): `LECH_UNG_VIEN` (`TRONG_TAI`).
  - Cần hỏi khách (`"Gối đỡ"`): `CAN_HOI_KHACH` kèm câu hỏi.
  - Khớp một phần (`"dũa móng tay giả"` `NAM_TRONG_CAU`): `KHOP_MOT_PHAN` (`DOC_MOT_LAN`).
  - Thiếu toạ độ (trích không ghim được bằng `ghim-toa-do`): `THIEU_TOA_DO` (`DOC_MOT_LAN`).
  - Chưa khớp (`"xyzqw qqqzzz"`): `CHUA_KHOP` (`DOC_MOT_LAN`).
- **Cổng bất biến máy (`kiemBatBienNguDem`):** chặn cứng mọi bản ghi bổ sung có trường `chot`/`ketLuan` và chặn mọi sửa đổi lên `chot`, `docMotLan`, `dinhNghia`, `thuoc`, `tenKhac` (`LUAT`/`HUONG_DAN`) của thực thể gốc.
