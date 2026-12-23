# Phiếu Tự Nâng Cấp

- **Ngày:** 22/12/2026
- **Thợ:** `hitachi-agy`
- **Thẻ / PR:** `#3221` / `#3223`
- **Mô hình đang chạy:** `claude-opus-5.5`
- **Lỗi (1 câu):** Bản vá vòng 2 của PR `#3223` vẫn lọt luật theo từng mặt hàng (`851590` MIG, `máy tính cá nhân`, `tấm mạch in đã lắp ráp`, `SO_TAY_8534_DA_GAN_LINH_KIEN` thuộc `#3222`), để nhánh `nhanRoiLlm`/`lyDoRoiLlm` chạy ngoài cờ làm lệch `origin/main` ở ca `853650`, bỏ cả câu unknowns nhiều vế/bằng chứng chuẩn hoá không nguyên văn, và nâng `NEED_FACTS -> REVIEW` trong `hoi-theo-so-tay.js` bỏ qua các kiểm an toàn của `engine-loop.js`.
- **Luật vi phạm:** `ADR-0005` mục 5, Luật L1, L3 (`docs/luat-duong-khach.md`), và chỉ thị tự nâng cấp (`#1922`)
- **Gốc quy trình:** `có luật nhưng không chạy kiểm`
- **Đã nâng cấp gì:** Gỡ sạch mọi luật theo mặt hàng và phạm vi bo mạch/`8534` (tách sang `#3222`), thay bằng cơ chế chung đối chiếu `hs-tree` + `tieuChi6` + mục con văn bản gốc nhóm `vanBanNhom` (qua `lib/classify.js#headingNotes` sẵn có; giữ token 1 ký tự như `"ở"` làm vách ngăn khi lập cặp 2 từ liền kề rồi bỏ qua cặp chứa token dưới 2 ký tự; khoá vết chuẩn `laDong:<8>`), bọc `nhanRoiLlm`/`lyDoRoiLlm` trong nhánh cờ `HS_TACH_TRUONG_KHAI_HOI`, viết lại `loc-unknowns-early-hoi.js` để mọi vế câu (kể cả `A1`/`A2`/`2b`) đều đi qua `tachCacVe` + `soTayDayDu` + kiểm từ vựng nhánh con dương tính của nhóm + bằng chứng chuỗi con nguyên văn (`bangChungNguyenVan`), chuyển phép nâng `NEED_FACTS -> REVIEW` về `lib/engine-loop.js` đủ 6 cổng an toàn (`taxData` và `!coChan`, `soTay.outcome`, `!tienLeChacChanKhac`, `!biCamTrade`, `checkPolarity` và `checkSubheading`, `!kiemTruocChot`), thêm kiểm thử hồi quy mới trong `scripts/test-3221-bep-han-mig-851590.mjs` (`0` ký tự phần trăm ASCII toàn diff), và siết mục 8 của `.agents/skills/oz-hs-code-ops/SKILL.md` kèm đồng bộ plugin `oz-orchestrator`.
- **Lần thứ mấy:** 2
