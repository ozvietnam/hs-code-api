# Phiếu Tự Nâng Cấp

- **Ngày:** 21/12/2026
- **Thợ:** `mac-agy`
- **Thẻ / PR:** `#3057` / `chạy lô GPU #138, #278, #334`
- **Mô hình đang chạy:** `qwen3.5:9b` (khách giả lập `MO_HINH`)
- **Lỗi (1 câu):** Lệnh chạy `scripts/do-hoi-thoai.mjs --nguoi=MO_HINH:...` bị thoát mã `1` (`FAIL thuoc-do-hoi-thoai (co so bat buoc khac 0)`) cuối lô ngay khi khách mô hình trả lời lệch gây `chotSai > 0`, làm đứt chuỗi `&& --tong-tu-jsonl --cong-khach-mo-hinh` và lặp 6 lần trong 7 ngày tới việc `#334`.
- **Luật vi phạm:** Chỉ thị tự nâng cấp (`#1922`, Luật thép lần 2 — chặn máy trước khi chạy cho lỗi lặp) & quy ước `#3057` (`#3189`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Cho phép `--cong-khach-mo-hinh` chạy trực tiếp cùng `--nguoi=MO_HINH:...` trong `scripts/do-hoi-thoai.mjs` (`dat` kiểm `chotSaiKhongLech === 0` nhưng vẫn giữ chặn `IM_LANG`/`TIEN_TRI`), thêm chốt kiểm máy `kiemTruocKhiChayMoHinh` tại `laMain` chặn ngay trước khi gọi mô hình nếu chạy trực tiếp `--nguoi=MO_HINH` mà thiếu `--cong-khach-mo-hinh` / `--cho-nhom-dung --cau-s8` / `--cong-chuan`, bổ sung test `9b` dương/âm/CLI ở `scripts/test-do-hoi-thoai-mo-hinh.mjs`, cập nhật `docs/van-hanh/thuoc-do-hoi-thoai.md` và `.agents/skills/oz-hs-code-ops/SKILL.md`.
- **Lần thứ mấy:** 6
