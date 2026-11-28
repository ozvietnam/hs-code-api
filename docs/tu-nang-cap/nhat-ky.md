# Nhật Ký Tự Nâng Cấp Đội `agy` (`agy` · `gpu-agy` · `5060-agy`)

> **Căn cứ:** Chỉ thị CEO ngày 29/11/2026 tại [`#1922 (comment)`](https://github.com/ozvietnam/hs-code-api/issues/1922#issuecomment-7244006266).
> Đội `agy` (`agy`, `gpu-agy`, `5060-agy`) là đội kỹ thuật duy nhất phụ trách kho `ozvietnam/hs-code-api`. Mục tiêu bắt buộc: **không lặp lại bất kỳ lỗi nào đã bị bắt (số lỗi lặp lại cùng loại = 0)**.

---

## 1. Quy trình 4 bước bắt buộc mỗi lần bị bắt lỗi

Mọi trường hợp bị bắt lỗi — gồm: (a) PR bị gắn nhãn `tra-tho`, (b) CI đỏ, (c) `soat-khac` CHẶN, (d) QT chỉ ra chỗ sai (kể cả ghi chú không chặn), hoặc (e) thợ tự phát hiện sai sau khi đã nộp — đều phải đi đủ **4 bước theo đúng thứ tự**:

1. **Bước 1 — Ghi phiếu lỗi vào bảng nhật ký dưới đây** trước khi sửa dữ liệu/mã, ghi đủ 9 cột, trong đó cột **Gốc quy trình** chỉ chọn đúng gốc thật:
   - `skill thiếu`
   - `skill mơ hồ`
   - `có luật nhưng không chạy kiểm`
   - `mô hình không đủ sức`
   - `dữ liệu vào sai`
2. **Bước 2 — Nâng cấp trước, sửa sau:**
   - Sửa `.agents/skills/<skill>/SKILL.md` (và đồng bộ plugin `oz-orchestrator` qua `node scripts/quan-ly-skill.mjs --dong-bo`) hoặc thêm bước kiểm máy (`--kiem`, `scripts/test-*.mjs`) để chặn lỗi đó **trước khi nộp**.
   - **Luật thép lần 2:** Lỗi lặp lại **lần thứ hai** cùng loại thì **bắt buộc thành kiểm máy** (chỉ thêm chữ vào `SKILL.md` là không đủ).
3. **Bước 3 — PR sửa bắt buộc mang theo phần nâng cấp:**
   - Mọi PR sửa lỗi phải chứa đồng thời: (a) diff `SKILL.md` hoặc diff kiểm máy, và (b) dòng phiếu lỗi mới trong tệp `docs/tu-nang-cap/nhat-ky.md` này (hai đường `.agents/skills/**` và `docs/tu-nang-cap/**` là đường chung cho mọi thẻ theo `#2513`). PR sửa thiếu phần nâng cấp sẽ bị trả lại.
4. **Bước 4 — Tư lệnh phát nâng cấp cho toàn đội & Tổng kết Chủ nhật:**
   - Thợ bắt buộc đọc lại `SKILL.md` liên quan trên `origin/main` trước khi nhận mỗi thẻ mới.
   - Nâng cấp áp dụng chung cho mọi thẻ: Tư lệnh đăng thông báo **1 dòng** trên `#1922`.
   - **Tổng kết mỗi Chủ nhật trên `#1922`** theo từng thợ (`agy`, `gpu-agy`, `5060-agy`):
     - Số PR đã nộp;
     - Số lần bị trả;
     - **Số lỗi lặp lại cùng loại (đích: 0)**;
     - Các nâng cấp đã làm.
     - *(Tuyệt đối không dùng số đo dạng tỉ lệ trên một trăm trong báo cáo).*

---

## 2. Bảng Phiếu Lỗi & Nâng Cấp Đã Thực Hiện

| Ngày | Thợ | Thẻ / PR | Mô hình đang chạy | Lỗi (1 câu) | Luật vi phạm | Gốc quy trình | Đã nâng cấp gì | Lần thứ mấy |
|---|---|---|---|---|---|---|---|---|
| 28/11/2026 | `gpu-agy` | `M-82` / `#2483` | `gpt-oss:120b` | Dùng mô hình cục bộ `gpt-oss:120b` làm người phản biện thay vì mô hình mạnh khác dòng với người đọc. | `ADR-0011` mục 1 (phân vai `nguoiPhanBien`) | `skill mơ hồ` | Thêm danh sách mô hình được phép/bị chặn (`kiemMoHinhDocMotLan`, chặn `gpt-oss`, `gemma`, `flash`, `lite`, `qwen`, `deepseek`) trong `scripts/ho-so-ma/doc-mot-lan.mjs` áp cho `DIEM_MO_HO`, `nhom.nguoiDoc`, `chuong.nguoiDoc` và tệp soát 5 luật + ca thử ngược `gpt-oss:120b` trong `scripts/test-doc-mot-lan.mjs`, đồng thời cập nhật `SKILL.md` (`#2521`). | 1 |
| 28/11/2026 | `agy` | `M-82` (Chương 84) / `#2483` | `gemini-4-hydrogen-tiered-xhigh` | Lưu bản nháp đọc chương chỉ trong thư mục `scratch/` cục bộ của Antigravity nên khi chạm hạn mức suýt mất kết quả. | Quy tắc vận hành an toàn nhánh nháp (`#1922`) | `skill thiếu` | Bổ sung Luật đẩy nhánh nháp định kỳ (`git push origin agy/...`) ngay sau mỗi nhóm/chương vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md`, `.agents/skills/doc-mot-lan/SKILL.md` và `.agents/prompts/ong-dieu-phoi.md`. | 1 |
| 28/11/2026 | `gpu-agy` | `M-82` / `#1922` | `Claude Code (gói Pro rời)` | Định dùng thuê bao `Claude Code` gói Pro rời bên ngoài thay vì chỉ dùng bản Claude Opus tích hợp sẵn trong gói Google Ultra (Antigravity). | `ADR-0011` mục 1 & Chỉ thị mô hình CEO (`#1922`) | `skill thiếu` | Bổ sung quy tắc cứng chỉ dùng mô hình trong gói Google Ultra Antigravity (với Claude chỉ được dùng Claude Opus có sẵn trong Google Ultra, cấm mọi gói Claude Pro/Max rời) vào `.agents/skills/doc-mot-lan/SKILL.md`, `.agents/skills/quan-ly-skill-va-ong/SKILL.md` và `.agents/prompts/ong-dieu-phoi.md`. | 1 |
| 27–28/11/2026 | `agy`, `gpu-agy` | `M-82` (`39.26` `#2489`, `84.71` `#2494`, `73.26` `#2440`/`#2508`) | `gemini-4-neon-high`, `gemini-4-hydrogen-tiered-xhigh`, `carbon-high` | Lượt đọc đầu đóng nghĩa trục đơn trị (`daTri: false`, `tapDu` giả) và ghi `"không giao thoa"` thiếu câu luật; người phản biện cũng vi phạm Luật 4 khi tự thêm chữ ngoài câu trích để thu hẹp dòng `7326.20.50`. | `ADR-0011`, Luật đọc 3 & Luật đọc 4 | `skill mơ hồ` | Nâng cấp Luật 3 v2 (câu hỏi bắt buộc *"một món hàng có thể vừa là A vừa là B không?"*) và Luật 4 áp cho cả người phản biện trong `.agents/skills/doc-mot-lan/SKILL.md`, đồng thời thêm máy tự kéo `dinhNghiaCungPhan` + bộ test `scripts/test-doc-mot-lan.mjs` (`#2494`, `#2512`). | 2 |
| 28/11/2026 | `agy`, `gpu-agy` | `#1922` / các PR sửa nhận xét | `gemini-4-hydrogen-tiered-xhigh` | Bình luận báo `"đã sửa"` trước khi đẩy commit mới lên nhánh từ xa khiến mã `head_sha` trên GitHub chưa thay đổi khi xin chấm lại. | Quy tắc bàn giao & soát lại PR (`#1922`, `CLAUDE.md`) | `có luật nhưng không chạy kiểm` | Bổ sung Luật bắt buộc kiểm `git rev-parse HEAD` khớp `origin/<nhánh>` và xác nhận `head_sha` mới trên PR trước khi đăng bình luận báo sửa vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md` và `.agents/prompts/ong-dieu-phoi.md`. | 1 |
| 29/11/2026 | `agy` | `M-82` (Chương 83) / `#2519` | `gemini-4-hydrogen-tiered-xhigh` | Bản ghi `ma8` của Chương 83 thiếu trường `lyDo` tóm tắt căn cứ chốt `ĐÚNG` hoặc `CHƯA ĐỦ DỮ KIỆN` cho người đọc (ghi chú không chặn của QT). | `ADR-0011` mục 3 (khuôn `ma8` đầy đủ lý do) | `có luật nhưng không chạy kiểm` | Bổ sung quy tắc giữ trường `lyDo` trên mọi phần tử `ma6`/`ma8` vào `.agents/skills/doc-mot-lan/SKILL.md` và cập nhật bộ lắp ráp chương tự sinh `lyDo` từ điều kiện đường đi/điểm mơ hồ kể từ Chương 48 trở đi. | 1 |
| 29/11/2026 | `agy` | `#2521` (`tra-tho`) | `gemini-4-hydrogen-tiered-xhigh` | Phiếu lỗi 1 ghi đã có kiểm máy `nguoiPhanBien !== nguoiDoc` nhưng phép kiểm đó không chặn được giá trị lỗi thật `gpt-oss:120b`. | Chỉ thị tự nâng cấp `#1922` (kiểm máy phải chặn trúng lỗi thật) | `có luật nhưng không chạy kiểm` | Thêm hàm `kiemMoHinhDocMotLan` và `kiemTepSoat5Luat` trong `scripts/ho-so-ma/doc-mot-lan.mjs` (được phép: `gemini-4-*-high`, `gemini-4-hydrogen-*`, Claude Opus Antigravity; chặn: `gpt-oss`, `gemma`, `flash`, `lite`, `qwen`, `deepseek`) + ca thử ngược `nguoiPhanBien: "gpt-oss:120b"` trong `scripts/test-doc-mot-lan.mjs` + bổ sung Luật 5 `quan-ly-skill-va-ong/SKILL.md`. | 1 |
| 29/11/2026 | `agy` | `M-82` (`#2512` → `#2483`) | `gemini-4-hydrogen-tiered-xhigh` | Sửa bộ dựng gói bổ sung định nghĩa cùng Phần (`#2512`) gộp sau `#2508`/`#2511` nhưng chưa chạy `--kiem` cho toàn bộ các chương đã gộp nên làm lệch `vanTayGoi` ở Chương 73 (26 mục) và Chương 76 (2 mục). | `ADR-0011` mục 2.5 (đóng dấu `vanTayGoi` & rà điều kiện khi đổi gói đọc) | `có luật nhưng không chạy kiểm` | Rà soát và nâng 22 điều kiện vật liệu thép lên `DINH_NGHIA_LUAT`, đóng dấu lại `vanTayGoi` cho Chương 73 & 76, và thêm kiểm máy `scripts/test-doc-mot-lan-toan-kho.mjs` vào `scripts/danh-sach-test.txt` bắt buộc chạy `--kiem` cho mọi chương có trong `data/ho-so-ma/doc-mot-lan/` (`#2524`). | 1 |
| 29/11/2026 | `agy` | `M-82` (Chương 48, kiểm nội bộ trước PR `#2526`) | `gemini-4-hydrogen-tiered-xhigh` | Kiểm toán nội bộ `oz-pr-auditor` báo `CHẶN` vòng 1 do parser JSON rơi về đối tượng con khi gặp ngoặc kép chưa thoát ở nhóm `48.14`, sinh câu hỏi `CO_KHONG` tuần hoàn ở `4810.9` và mẫu `lyDo` tĩnh chưa đối chiếu `cauHoi`. | `ADR-0011`, Luật đọc 3 v2, Luật đọc 4 & Luật đọc 5 | `có luật nhưng không chạy kiểm` | Sửa hàm bóc JSON buộc khớp `required_key` + chặn cứng nếu nhóm thiếu `soatBang5Luat`, kế thừa trục `GIA_TRI` vật liệu nền thay cho câu hỏi tuần hoàn, và viết lại hàm dựng `lyDo` bám sát đường đi thực tế/đối chiếu `cauHoi` trước khi mở `#2526`. | 1 |
| 29/11/2026 | `agy` | `M-82` (`#2526` → `#2483`, cùng mẫu với `7236731239` ngày 28/11) | `gemini-4-hydrogen-tiered-xhigh` | Đăng bình luận báo hoàn tất Chương 48 trên `#2483` bằng heredoc thiếu nháy đơn (`cat << EOF`) khiến shell đánh giá mất các cụm trong dấu backtick, để lại chỗ trống `( nhóm,  mã 8 số)` và `()` ở bản đăng đầu tiên (phiếu nhỏ QT nhắc tại `#2526`). | Quy tắc bàn giao báo cáo số liệu thật (`#1922`, `#2526`, Luật thép lần 2) | `skill thiếu` | Viết cổng kiểm máy `scripts/kiem-van-ban-bao-cao.mjs` + `scripts/test-kiem-van-ban-bao-cao.mjs` (đăng ký vào `scripts/danh-sach-test.txt`, có ca ngược bắt đúng `( nhóm,  mã 8 số)` và `()`, `0` báo đỏ giả trên 15 PR thật), đồng thời bổ sung Luật 7 vào `.agents/skills/quan-ly-skill-va-ong/SKILL.md` bắt buộc ghi tệp qua `cat << 'EOF'` và chạy kiểm trước mọi lệnh `gh issue/pr comment` hoặc `gh pr create`. | 2 |
| 29/11/2026 | `gpu-agy` | `M-82` (Chương 87 `#2523` → bắt bởi `#2521` + `#2524`) | `gemini-4-neon-high` | Ghi nhầm tên vai ong `antigravity-ong-1-m82` vào `nhom.nguoiDoc` của `87/8708.json` thay vì tên mô hình thật `gemini-4-neon-high` đã ghi ở `diem-mo-ho.jsonl` và `soat-5-luat-c87-argon.json`. | `ADR-0011` mục 1 & Luật 6 (`#1922`, `#2521`) | `có luật nhưng không chạy kiểm` | Cổng kết hợp `kiemMoHinhDocMotLan` (`#2521`) + `test-doc-mot-lan-toan-kho.mjs` (`#2524`) tự động bắt đỏ ngay khi gộp `origin/main`; chuẩn hoá `87/8708.json` về `gemini-4-neon-high`. | 1 |
