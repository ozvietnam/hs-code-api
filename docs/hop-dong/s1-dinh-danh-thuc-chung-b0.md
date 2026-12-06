# Hợp đồng S1: Định danh thực chứng đa phương thức B0 trước Cửa A

Tài liệu này chốt khế ước kỹ thuật cho **B0 (bước chuẩn hoá định danh thực chứng đa phương thức đứng trước Cửa A)** tại đầu mối dự kiến `lib/tri-thuc/dinh-danh-b0.js`.

- **Đo thực tế 06/12/2026 (`docs/roadmap.md`):** trong `67` dòng hàng hệ thống quản lý đơn (`ERP` — phần mềm điều hành xuất nhập khẩu nội bộ) bị gắn "cần chuyên gia", có `56/67` dòng gửi sang bằng tiếng Trung, khiến Cửa A (`lib/tri-thuc/cua-vao-cong.js#timTriThuc`) câm `54/67` dòng do thiếu bước hiểu bản chất hàng bằng tiếng Việt trước khi tra từ điển thực thể.
- **Bộ mẫu đối chứng:** [`mau/s1-dinh-danh-b0.json`](mau/s1-dinh-danh-b0.json) (gồm `6` ca chuẩn thực chiến `s1-01` đến `s1-06`).
- **Cổng máy kiểm hợp đồng:** `scripts/test-hop-dong-s1-dinh-danh-b0.mjs` (Chặng 1 kiểm tài liệu, mẫu, `idCau` trong `data/luat-goc/`, mã 8 số trong `data/tax.json` và chạy thật các hàm tái sử dụng; Chặng 2 tự bật khi đã thi công `lib/tri-thuc/dinh-danh-b0.js`).

---

## 1. Tài sản sẵn có PHẢI tái sử dụng (cấm viết lại)

Tầng thi công `lib/tri-thuc/dinh-danh-b0.js` chỉ làm nhiệm vụ ghép nối chuẩn hoá, **không viết lại** các bộ phân tích đã có sẵn trong kho:

1. `lib/ho-so/dinh-danh-san.js`:
   - `chuanDinhDanh(v)`: kiểm hình dạng (`schema` — cấu trúc dữ liệu chuẩn) phòng thủ cho khối `dinhDanh` từ `/api/identify`, cắt gọn khoá lạ, kiểm tra `urlAnToan` và chuẩn hoá số chương.
   - `tuDinhDanhSan(san, model, xacMinhNhieu)`: dựng lại kết quả định danh mà **không** gọi lại `LLM` (mô hình ngôn ngữ lớn), máy tự mở lại tối đa `5` nguồn công khai để tự gán nhãn kiểm chứng.
2. `lib/zh-specs.js`:
   - `extractZhSpecs({ specs, texts })`: rút cặp `nhãn: giá trị` tiếng Trung (từ trang sàn 1688/Taobao và chữ đọc ảnh) về khoá trường chuẩn dựa trên `data/attribute-synonyms-zh.json`, tự gắn `ambiguous: true` với nhãn đa nghĩa.
3. `lib/bieu-thue-zh.js`:
   - `tenZhOf(hs6)` và `tenZhChaOf(hs6)`: đối chiếu tên tiếng Trung chính thức trong ấn bản biểu thuế Trung Quốc (`data/bieu-thue/zh/hs6-zh.jsonl`) làm ngữ cảnh đối chứng thuật ngữ Hán-Việt.
4. `lib/identify.js`: cung cấp khung thuộc tính chương (`frameFor`, `cauHoiDinhDanh`) và luồng định danh trước khi phân loại.
5. `lib/image-facts.js`: đọc chữ và thuộc tính quan sát từ ảnh sản phẩm/tem nhãn với trần tin cậy giới hạn.
6. `lib/extract-specs.js`: rút thông số chuẩn từ chữ nguồn (`OCR` — nhận dạng chữ từ hình ảnh) kèm bằng chứng trích đoạn và giữ nguyên tên riêng (`brand`, `modelNumber`, `partNumber`).
7. `lib/xac-minh-nguon.js`: kiểm tra an toàn liên kết (`urlAnToan`), quy tắc khớp mã `model` (mã hiệu sản phẩm của nhà sản xuất) theo ranh giới từ cho mã ngắn và lọc ngữ cảnh hàng hoá.

---

## 2. Đầu mối hàm thuần tuý và hình dạng đầu vào

### 2.1 Chữ ký hàm đầu mối

```js
// Tầng thi công sau này tại lib/tri-thuc/dinh-danh-b0.js
// Hàm thuần tuý (pure function): cùng đầu vào luôn trả cùng đầu ra, không gọi mạng, không gọi LLM, không sửa tham số truyền vào.
function chuanHoaB0(dauVao) -> KetQuaB0
```

### 2.2 Năm nguồn đầu vào hỗ trợ trong `dauVao`

| Trường đầu vào | Nguồn gốc dữ liệu | Quy tắc xử lý bắt buộc tại B0 |
|---|---|---|
| `moTaKhach` | Chuỗi mô tả hàng hoá bằng tiếng Việt, tiếng Trung hoặc tiếng Anh do khách/nhân viên nhập | Giữ nguyên văn để làm bằng chứng đối chiếu khi kiểm tra mâu thuẫn tên hàng với mã `model`; bóc tách tên bản chất tiếng Việt sau khi loại nhiễu thương mại |
| `dinhDanhSan` | Cấu trúc (`shape` — hình dạng dữ liệu) khớp đầu ra `/api/identify` theo `lib/ho-so/dinh-danh-san.js` (`{ frame, xacMinh }`) | Bắt buộc đi qua `chuanDinhDanh(dauVao.dinhDanhSan)`; nếu hợp lệ thì lấy `frame.truong`, `frame.model`, `frame.thuongHieu`, `xacMinh.nguon` mà **không** gọi lại `LLM` và **không** tin nhãn `xacMinh.muc` bên gọi tự gắn nếu chưa qua máy xác minh |
| `thongSoZh` | Chuỗi hoặc mảng thông số tiếng Trung trên trang sàn TQ (`specs`) và chữ đọc từ ảnh (`texts`) | Đưa qua `extractZhSpecs({ specs, texts })` để ánh xạ sang khoá trường chuẩn (`material`, `voltage`, `power`, `pipeDiameter`, `modelNumber`, `brand`...); giữ nguyên chữ gốc nếu là tên riêng |
| `duLieuHoaChat` | Thông tin hoá chất gồm `cas` (số đăng ký định danh hoá chất quốc tế `CAS`), `doTinhKhiet`, `tenHoaHoc`, `trangThaiVatLy` | Chuẩn hoá định dạng số `CAS` (`^\d{2,7}-\d{2}-\d$`) và độ tinh khiết (viết rõ bằng chữ hoặc số thập phân, không làm mất đơn vị); không tự suy ra phân nhóm muối/este nếu thiếu tên hoá học chuẩn |
| `tepAnhTemMay` | Dữ liệu mô tả ảnh (`metadata` — thông tin kèm tệp) của ảnh tem nhãn hoặc `nameplate` (tem thông số kỹ thuật gắn trên thân máy), gồm `tenTep`, `loaiAnh`, `chuDocDuoc`, `thongSoDocDuoc` | Trích các đại lượng đo được (`V`, `W`, `kW`, `Hz`, `RPM`, `bar`, mã `model`) vào `thuocTinhDaXacMinh` kèm vết nguồn ảnh; không nhảy cóc sang suy đoán mã HS 8 số |

---

## 3. Đầu ra bắt buộc `KetQuaB0`

Mọi lượt gọi `chuanHoaB0(dauVao)` bắt buộc trả về đúng `7` trường sau:

```ts
type TrangThaiB0 =
  | 'DU_DINH_DANH'
  | 'THIEU_DU_KIEN_B0'
  | 'MAU_THUAN_TEN_VA_MODEL';

interface MauThuanB0 {
  truong: string;          // Tên trường phát sinh mâu thuẫn (ví dụ: 'banChatVaNguyenLy')
  loiKhach: string;        // Khẳng định/gợi hướng từ chuỗi khách gõ
  bangChungModel: string;  // Bằng chứng thực chứng từ mã model / catalog (tài liệu kỹ thuật sản phẩm) / tem máy
  goiYCanXacNhan: string; // Câu hỏi ngắn gọn để người khai xác nhận lại bản chất thật
}

interface KetQuaB0 {
  tenBanChatVi: string;               // Tên bản chất tiếng Việt sạch nhiễu thương mại/model
  trangThaiB0: TrangThaiB0;           // Một trong 3 trạng thái chuẩn
  thuocTinhDaXacMinh: Record<string, string>; // Các thông số đã chuẩn hoá kèm đơn vị
  mauThuan: MauThuanB0[];             // Rỗng [] nếu không có mâu thuẫn; >= 1 phần tử khi MAU_THUAN_TEN_VA_MODEL
  cauTruyVanCuaA: string | null;      // Chuỗi sạch đưa vào timTriThuc; BẮT BUỘC null khi MAU_THUAN_TEN_VA_MODEL hoặc thiếu dữ kiện lõi
  thieuDuKienB0: string[];            // Danh sách câu hỏi cần bổ sung trước khi qua Cửa A; [] khi DU_DINH_DANH
  nguonChungCo: Array<{
    nguon: 'moTaKhach' | 'dinhDanhSan' | 'thongSoZh' | 'duLieuHoaChat' | 'tepAnhTemMay';
    trich: string;
    url?: string;
  }>;
}
```

### Quy ước cho 3 trạng thái `trangThaiB0`

1. **`DU_DINH_DANH`**:
   - Đã xác định rõ `tenBanChatVi` bằng tiếng Việt, không có mâu thuẫn giữa tên khách và mã `model`, không thiếu dữ kiện định danh tối thiểu ở B0.
   - `cauTruyVanCuaA` phải là chuỗi khác rỗng, chỉ giữ tên bản chất tiếng Việt để Cửa A (`timTriThuc`) khớp chính xác thực thể trong `data/thuc-the/` (tránh dính nhiễu từ mã `model` hay chữ Hán).
   - `thieuDuKienB0` = `[]`, `mauThuan` = `[]`.
2. **`THIEU_DU_KIEN_B0`**:
   - Đã nhận diện được nhóm danh từ sơ bộ nhưng thiếu thông số bắt buộc để phân tầng ngay ở cửa vào (ví dụ: `"động cơ bước, mã hàng 57cm22c"` chưa có công suất đầu ra `W`/`kW` để phân biệt ngưỡng `37,5 W` của `8501.10`).
   - `thieuDuKienB0` chứa tối thiểu `1` câu hỏi tiếng Việt tự nhiên kèm đơn vị đo cần hỏi khách; `cauTruyVanCuaA` đặt `null` để chặn đi tiếp vào bước chốt khi chưa đủ dữ kiện.
3. **`MAU_THUAN_TEN_VA_MODEL`**:
   - Bắt buộc kích hoạt ngay khi phát hiện xung đột giữa tên hàng khách nhập ở `moTaKhach` và bằng chứng kỹ thuật gắn với mã `model` trong dữ liệu đầu vào hoặc `catalog` (tài liệu thông số sản phẩm từ nhà sản xuất) / `dinhDanhSan`.
   - Ca chuẩn: `"bộ lọc khí Zonye AR2000 ren 1/4"` — chữ `"bộ lọc khí"` kéo về nhóm `84.21` (máy và thiết bị lọc khí), nhưng bằng chứng mã `AR2000` lại là van điều áp khí nén thuộc nhóm `84.81` (`8481.10` / `8481.20`).
   - Khi trả `MAU_THUAN_TEN_VA_MODEL`: `mauThuan` bắt buộc có phần tử mô tả rõ `{ truong, loiKhach, bangChungModel, goiYCanXacNhan }`, `cauTruyVanCuaA` bắt buộc bằng `null`, **chặn tuyệt đối chốt sớm**.

---

## 4. Luật chống ảo giác & an toàn `L1`–`L11`

1. **Cấm chọn hoặc gợi mã HS tại B0:** `chuanHoaB0` KHÔNG bao giờ trả về mã HS 4/6/8 số làm kết luận (kể cả khi `tepAnhTemMay` đọc đủ `V`, `W`, `RPM` hay `duLieuHoaChat` có đủ `CAS` và độ tinh khiết). Việc đi bậc `4 -> 6 -> 8` là trách nhiệm của Cửa A, Cửa B (`goiBac`) và Cửa C (`kiemVet`).
2. **Không gọi `LLM` và không đổi đường khách mặc định (`L1`, `L5`):**
   - Bản thân `lib/tri-thuc/dinh-danh-b0.js` là hàm thuần tuý tất định.
   - Khi nối vào đường khách (`/api/classify` hoặc cổng Cửa A) trong các `PR` (đề xuất gộp mã) thi công về sau, phải đặt sau công tắc mới mặc định **TẮT** (tên dự kiến `hs_dinh_danh_b0_cua_a` — chưa đăng ký trong `data/luat/bang-co.json` ở giai đoạn hợp đồng nên viết chữ thường; khi nối mã sản phẩm mới đăng ký chính thức với `doiQuyetDinhLLM: true` và chạy `shadow` — chế độ chạy song song ghi đối chiếu không trả khách — qua Cổng thật).
   - Giữ nguyên ranh giới của cờ `HS_KHO_DINH_DANH` đã có trên nhánh `main` (`off` mặc định, chỉ soi bóng khi bật `shadow` hoặc `on`).
3. **Bảo vệ dữ liệu riêng tư (Luật bất biến 1 trong `CLAUDE.md` / `lib/llm-privacy.js`):**
   - B0 chỉ nhận mô tả hàng hoá, thông số kỹ thuật, `CAS`, `MSDS` (phiếu an toàn hoá chất) hoặc ảnh `nameplate` đã tách thông tin định danh khách hàng. Không nhận số tờ khai, đơn giá, trị giá hoá đơn hay tên khách hàng thật vào `cauTruyVanCuaA`.
4. **Cấm bịa thông số & bằng chứng:** mọi giá trị đưa vào `thuocTinhDaXacMinh` phải trỏ được nguồn về ít nhất một mục trong `nguonChungCo`; nhãn tiếng Trung không khớp từ điển `data/attribute-synonyms-zh.json` giữ ở mảng vết thô hoặc để `thieuDuKienB0`, không tự dịch đoán nghĩa.
5. **Tách vai đầu nối (`adapter` — lớp chuyển đổi mỏng giữa hệ thống):** `dinh-danh-b0.js` chỉ chuẩn hoá cấu trúc dữ liệu vào/ra; phần gọi dịch vụ ngoài (`OCR`, tải ảnh, tra web `B1b`) nằm ở các mô-đun hiện có (`lib/image-facts.js`, `lib/dinh-danh-tim-web.js`, `lib/xac-minh-nguon.js`) trước khi truyền dữ liệu vào `chuanHoaB0`.
