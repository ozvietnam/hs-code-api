# Lệnh Giao Việc Đàn Ong Nhóm 0 — Từ Điển Hiểu Hàng `0` Xung Đột (`OZV-810`)

> **Chỉ thị CEO `08/12/2026`:** `Nhóm 0` **TUYỆT ĐỐI KHÔNG** bóc tách lại Biểu thuế hay Chú giải. Chỉ xử lý đầu vào hàng thô (`1688/Taobao` tiếng Trung, thuật ngữ thương mại, `model`) để trả lại tên bản chất tiếng Việt sạch và nối vào `4` kênh tìm kiếm Cửa A.

## 1. Mục tiêu & Kiến trúc chống tắc `VUNG_KHOA`

- Lớp nền `lib/tri-thuc/buoc-0-hieu-hang.js` tự động nạp mọi tệp `data/buoc-0/tu-dien/*.jsonl`, còn cổng `scripts/kiem-tu-dien-buoc-0.mjs` đã đăng ký `1` lần duy nhất trong `scripts/danh-sach-test.txt`.
- Mỗi chú ong từ nay chỉ tạo hoặc bổ sung **đúng `1` tệp `data/buoc-0/tu-dien/<mien>.jsonl`** (nằm ngoài `VUNG_KHOA`):
  - **`0` sửa `lib/`** -> kiểm tra `qt-duyet` tự xanh ngay khi CI chạy.
  - **`0` sửa `scripts/danh-sach-test.txt`** -> `10` PR gộp song song vẫn `0` xung đột `CONFLICTING`!

## 2. Bảng phân mảnh 6 miền còn lại cho 3 trạm

| Tệp đích (`data/buoc-0/tu-dien/<mien>.jsonl`) | Tiền tố `id` | Trạm phụ trách | Tối thiểu |
|---|---|---|---|
| `hoa-chat-28-38.jsonl` | `b0-2838` | `gpu-nha-agy` | `32` mục |
| `kim-loai-dung-cu-72-83.jsonl` | `b0-7283` | `gpu-nha-agy` | `32` mục |
| `det-may-da-giay-50-64.jsonl` | `b0-5064` | `5060-agy` | `32` mục |
| `noi-that-den-do-choi-94-95.jsonl` | `b0-9495` | `5060-agy` | `32` mục |
| `giay-go-gom-thuy-tinh-44-49-68-70.jsonl` | `b0-4470` | `mac-agy` | `32` mục |
| `thuc-pham-nong-san-01-24.jsonl` | `b0-0124` | `mac-agy` | `32` mục |

*(Đã làm mẫu chuẩn `3` mảnh đầu gồm `101` mục: `co-khi-van-bom-84.jsonl`, `dien-tu-plc-cam-bien-85-90.jsonl`, `nhua-cao-su-bao-bi-39-40.jsonl`.)*

## 3. Khuôn schema mỗi dòng JSONL & 3 Bài học từ đàn ong thực chiến

Mỗi dòng trong `<mien>.jsonl` gồm đúng `8` trường bắt buộc (thêm `"laBoPhan": true` nếu là phụ tùng/linh kiện rời):
`{"id":"b0-2838-001","mien":"hoa-chat-28-38","cumGoc":["..."],"tenBanChatVi":"...","cauTruyVanCuaA":"...","nhomChucNang":"HOA_CHAT","goiY4Net":{"congDung":"...","cachLamViec":"..."},"nhom4DoiChieu":["2915"]}`

- **Bài học 1 (`cauTruyVanCuaA` phải chuẩn tiếng Việt Biểu thuế):** Tránh từ lai Anh-Việt như `"plastic"` hay cụm mô tả quá dài khiến kênh tìm kiếm trượt nhóm; ưu tiên cụm gọn chuẩn Hải quan (ví dụ `"ống nhựa"`, `"tấm phiến bằng ABS"`, `"băng dính tự dính bằng nhựa"`).
- **Bài học 2 (Kiểm phạm vi worktree trong kịch bản điều phối):** Luôn dùng `git status --porcelain --untracked-files=all` hoặc để chú ong `git add` đúng tệp được giao trước khi kiểm phạm vi, tránh lỗi `git status` báo thư mục mẹ `data/buoc-0/tu-dien/` thay vì tên tệp `.jsonl`.
- **Bài học 3 (Vệ sinh & cấm kỵ):** Tuyệt đối `0` ký tự phần trăm trong tệp, `0` chữ Hán trong `tenBanChatVi` / `cauTruyVanCuaA`, `0` trường bóc tách biểu thuế (`maHs8So`, `thueSuat`, `chuGiaiLuat`, `trichNguyenVanLuat`).

## 4. Hợp đồng "Xong khi nào"

1. Chạy tại thư mục worktree của bạn đạt **`EXIT=0`**: `node scripts/kiem-tu-dien-buoc-0.mjs` (kiểm tra `100` phần trăm mục chạm trực tiếp nhóm `4` số qua `4` kênh tất định Cửa A).
2. Kiểm toán độc lập (`Người viết ≠ Người chấm`) xác nhận chỉ chạm đúng `1` tệp `data/buoc-0/tu-dien/<mien>.jsonl`.
3. Mở PR nhánh `agy/...` tách từ `origin/main` (tiêu đề không mang `[M-xx]`) và chạy `dem-ca-test.mjs` trên log kiểm thực.
