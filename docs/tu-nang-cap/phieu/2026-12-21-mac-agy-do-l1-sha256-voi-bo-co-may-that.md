# Phiếu Tự Nâng Cấp

- **Ngày:** 21/12/2026
- **Thợ:** `mac-agy`
- **Thẻ / PR:** `#3148` / `#3194`
- **Mô hình đang chạy:** `Claude Opus 5.5 (High)`
- **Lỗi (1 câu):** Khi sửa `tienLeOzDanDau` trong `lib/chot-som-co-kiem.js` (`#3194`), hàm này còn được `tinHieuTraiNhom` gọi ở các cổng chặn chốt sớm nên có thể làm đổi mã trả khách khi máy chủ thật đang bật `HS_CHOT_SOM_CO_KIEM=on` và `HS_TIM_TRUOC=on`, dù khi đo theo mặc định `bang-co.json` lại tưởng là không đổi mã.
- **Luật vi phạm:** Luật L1 (`docs/luat-duong-khach.md`) & Chỉ thị tự nâng cấp (`#1922`)
- **Gốc quy trình:** `skill thiếu`
- **Đã nâng cấp gì:** Đưa phép lọc trong `tinHieuTraiNhom` ra sau cờ mặc định tắt `HS_LOC_OZ_CHOT_SOM` (`doiQuyetDinhLLM: true` trong `data/luat/bang-co.json`), bổ sung ca đo SHA-256 `OFF == origin/main` chạy dưới **đủ bộ cờ đang bật trên máy thật** (`HS_CLASSIFY_ENGINE=loop`, `HS_SO_TAY=full`, `HS_CHOT_SOM_CO_KIEM=on`, `HS_TIM_TRUOC=on`, `HS_TIM_TRUOC_NAP=0`) vào `scripts/test-3148-oz-khac-chuong.mjs`, đồng thời cập nhật quy tắc đo L1 với bộ cờ máy thật vào `.agents/skills/oz-hs-code-ops/SKILL.md` qua PR `docs(skills): ...` riêng.
- **Lần thứ mấy:** 1
