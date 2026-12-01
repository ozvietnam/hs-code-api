# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 7
- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `#2521` (`tra-tho`)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Phiếu lỗi 1 ghi đã có kiểm máy `nguoiPhanBien !== nguoiDoc` nhưng phép kiểm đó không chặn được giá trị lỗi thật `gpt-oss:120b`.
- **Luật vi phạm:** Chỉ thị tự nâng cấp `#1922` (kiểm máy phải chặn trúng lỗi thật)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Thêm hàm `kiemMoHinhDocMotLan` và `kiemTepSoat5Luat` trong `scripts/ho-so-ma/doc-mot-lan.mjs` (được phép: `gemini-4-*-high`, `gemini-4-hydrogen-*`, Claude Opus Antigravity; chặn: `gpt-oss`, `gemma`, `flash`, `lite`, `qwen`, `deepseek`) + ca thử ngược `nguoiPhanBien: "gpt-oss:120b"` trong `scripts/test-doc-mot-lan.mjs` + bổ sung Luật 5 `quan-ly-skill-va-ong/SKILL.md`.
- **Lần thứ mấy:** 1
