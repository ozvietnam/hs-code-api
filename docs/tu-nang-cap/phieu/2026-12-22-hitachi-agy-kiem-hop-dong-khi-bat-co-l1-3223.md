# Phiếu Tự Nâng Cấp

- **Ngày:** 22/12/2026
- **Thợ:** `hitachi-agy`
- **Thẻ / PR:** `#3221` / `#3223`
- **Mô hình đang chạy:** `claude-opus-5.5`
- **Lỗi (1 câu):** Khi mở PR `#3223` có 3 công tắc mặc định tắt, thợ chỉ chạy bộ kiểm thử hợp đồng ở trạng thái cờ tắt nên bỏ lọt 2 lỗi P0 (`coCumPhanBiet` tự phủ định cụm chung/hãng trên `851590`; gỡ trường vận hành máy làm rỗng `required` trên 138 mã bộ phận và gãy `test-describe`, `test-declaration-fields`, `test-hoi-theo-so-tay` khi bật cờ) cùng 3 lỗi P1 (`khí hay nước` thiếu ngữ cảnh làm mát, `coTuTraLoiDu` thiếu `!coCauHoiR2`, `doiQuyetDinhLLM` và mẫu hợp đồng lệch đầu ra thật).
- **Luật vi phạm:** Luật L1, L3, L10, L11 (`docs/luat-duong-khach.md`) và chỉ thị tự nâng cấp (`#1922`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Bỏ phủ định bằng `coCumPhanBiet` (siết về cặp công nghệ hàn dây MIG/MAG/GMAW/CO2 tách rời, chặn `PHAI_KHONG`, bọc `kemTl` ở nhánh `nutMap`), thay khuôn `parts-fallback` theo nhóm `8503` thay vì để rỗng `required` và đồng bộ `lib/customs-prompt.js` + `lib/hoi-theo-so-tay.js` (`ma8MotDong`, `nhanRoiLlm`) + 3 bộ kiểm hợp đồng (`test-declaration-fields`, `test-describe`, `test-hoi-theo-so-tay`), siết regex làm mát khí/nước, thêm `!coCauHoiR2`, đặt `doiQuyetDinhLLM: true` + đồng bộ mẫu `ket-qua-phan-loai.json`, thêm `D12` vào `scripts/test-3221-bep-han-mig-851590.mjs`, và bổ sung mục 8 (`Mandatory Flag-ON Contract Sweep`) vào `.agents/skills/oz-hs-code-ops/SKILL.md` kèm đồng bộ plugin `oz-orchestrator`.
- **Lần thứ mấy:** 1
