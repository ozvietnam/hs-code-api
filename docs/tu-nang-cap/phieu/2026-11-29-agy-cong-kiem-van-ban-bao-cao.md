# Phiếu Tự Nâng Cấp

- **Thứ tự lịch sử:** 12
- **Ngày:** 29/11/2026
- **Thợ:** `agy`
- **Thẻ / PR:** `M-82` (`#2526` → `#2483`, cùng mẫu với `7236731239` ngày 28/11)
- **Mô hình đang chạy:** `gemini-4-hydrogen-tiered-xhigh`
- **Lỗi (1 câu):** Đăng bình luận báo hoàn tất Chương 48 trên `#2483` bằng heredoc thiếu nháy đơn (`cat << EOF`) khiến shell đánh giá mất các cụm trong dấu backtick, để lại chỗ trống `( nhóm,  mã 8 số)` và `()` ở bản đăng đầu tiên (phiếu nhỏ QT nhắc tại `#2526`).
- **Luật vi phạm:** Quy tắc bàn giao báo cáo số liệu thật (`#1922`, `#2526`, Luật thép lần 2)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Viết cổng kiểm máy `scripts/kiem-van-ban-bao-cao.mjs` + `scripts/test-kiem-van-ban-bao-cao.mjs` (đăng ký vào `scripts/danh-sach-test.txt`, có ca ngược bắt đúng `( nhóm,  mã 8 số)` và `()`, `0` báo đỏ giả trên 15 PR thật), đồng thời bổ sung Luật 7 vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md` bắt buộc ghi tệp qua `cat << 'EOF'` và chạy kiểm trước mọi lệnh `gh issue/pr comment` hoặc `gh pr create`.
- **Lần thứ mấy:** 2
