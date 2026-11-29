# Thư Mục Phiếu Tự Nâng Cấp (`docs/tu-nang-cap/phieu/`)

Mỗi lần bị bắt lỗi (`tra-tho`, CI đỏ, `soat-khac` CHẶN, QT chỉ ra chỗ sai, hoặc tự phát hiện sai sau khi đã nộp), thợ tạo **1 tệp phiếu riêng** trong thư mục này thay vì sửa tay `docs/tu-nang-cap/nhat-ky.md` để hai nhánh PR mở song song luôn gộp với `0` xung đột (`#1922`).

## 1. Tên tệp bắt buộc

```text
docs/tu-nang-cap/phieu/<YYYY-MM-DD>-<thợ>-<tên-ngắn>.md
```

Ví dụ: `docs/tu-nang-cap/phieu/2026-11-29-agy-dong-bo-diem-mo-ho-chuong-40.md`

## 2. Khuôn 9 trường bắt buộc

```markdown
# Phiếu Tự Nâng Cấp

- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `M-82` / `#2551`
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Mô tả ngắn gọn lỗi trong 1 câu.
- **Luật vi phạm:** Luật X (`#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Mô tả kiểm máy hoặc đoạn `SKILL.md` vừa nâng cấp.
- **Lần thứ mấy:** 1
```

Trường **Gốc quy trình** trên mọi phiếu mới bắt buộc chọn đúng 1 trong 5 giá trị:
- `` `skill thiếu` ``
- `` `skill mơ hồ` ``
- `` `có luật nhưng không chạy kiểm` ``
- `` `mô hình không đủ sức` ``
- `` `dữ liệu vào sai` ``

## 3. Lệnh kiểm và dựng bảng

- **Trên nhánh PR công việc song song** (chỉ thêm tệp phiếu mới, **không** chạm `docs/tu-nang-cap/nhat-ky.md`):
  ```bash
  node scripts/dung-nhat-ky-tu-nang-cap.mjs --kiem
  ```
- **Khi dựng lại bảng tổng hợp `docs/tu-nang-cap/nhat-ky.md`** (trên nhánh dọn cấu trúc hoặc tổng kết định kỳ):
  ```bash
  node scripts/dung-nhat-ky-tu-nang-cap.mjs --ghi
  node scripts/dung-nhat-ky-tu-nang-cap.mjs --kiem --khop-het-phieu
  ```
