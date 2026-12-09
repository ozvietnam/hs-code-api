# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026` ca trưa)

> **Luật giữ kho nhẹ:** Luôn giữ `<= 50` dòng (`< 4 KB`). Lịch sử cũ xem [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); lộ trình tổng thể xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `e1ae272cd` + `Chặng CF-4` (`09/12/2026` ca trưa)

- **Kiến trúc `5` Đạo Cloudflare (`CF-1 -> CF-4` hoàn tất trong kho):** `#2910` (`CF-1` khung biên dịch + Cửa Tổng), `#2913` (`CF-2` Worker `D1` `dao-worker.mjs` + xuất lô `SQL <= 60 KB / <= 90k dòng`), `#2916` (`e1ae272cd`, `CF-3` chỉ mục giữ dấu + `IDF` + đối chứng `200` ca `node:sqlite` đạt **`198/200`** trên đủ `96` chương), và `Chặng CF-4` (bộ phân tuyến `16/16` `api/*.js`, tường bảo mật `.120`, `GET /suc-khoe-5-dao`, chạy bóng `4` nấc + `kiem-van-hanh-5-dao.mjs`). Xem [`luong-5-dao-cloudflare.md`](van-hanh/luong-5-dao-cloudflare.md).
- **Khách thực tế & `P1 -> P3`:** `#2915` (`77cfcec6f`) giải quyết `#2912` và mục `1–4` của `#2914` (`8505.19`, lọc cầu nối tiền lệ, `capDo` chú giải). `#2911` hoàn thiện `optionsVi` cho `S5`. `.120` đang thu thập đủ `3/3` cờ `shadow` tới `2026-12-14`.

## 2. Danh sách `PR` đang mở thực tế trên GitHub

| PR | Trạm | Nội dung | Trạng thái |
|---|---|---|---|
| **`Chặng CF-4`** | `mac-agy` | Phân tuyến biên `16/16` `api/*.js`, chạy bóng & `kiem-van-hanh-5-dao.mjs` (`#1830`) | Đẩy nghiệm thu hoàn tất `CF-1 -> CF-4` |
| **`#2917`** | `gpu-nha-agy` | Xử lý `#2914` mục `5` (`38249999` chính sách hết hiệu lực & hạ ngưỡng cảnh báo) | Chờ kiểm toán độc lập |
| **`#2867` & `6` lô `#2863`** | `QT`, `La Hán × NLM` | `#2867` lô `05–06` và `#2875, #2876, #2878, #2888, #2892, #2906` | Đang sửa `tra-tho` thu quân rồi đóng sổ; giữ đóng băng `146` lô Hàng B |
| **`#2706, #2731, #2734, #2740`** | Các trạm | `4` PR tồn cũ (`#2706` đã bật `auto-merge`) | Dọn sau khi ổn định `P1` |

## 3. Việc ưu tiên kế tiếp (`P1 -> P4` & `.131`)

- **`.131` (`QT`):** Chạy `4` lệnh chuẩn (`dong-goi-5-dao.mjs`, `xuat-sql-d1-5-dao.mjs`, `doi-chung-song-song-5-dao.mjs --qua-d1-sqlite`, `kiem-van-hanh-5-dao.mjs`) theo phiếu [`yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md`](viec/yeu-cau-2026-12-09-dong-bo-5-dao-cloudflare-tu-repo.md), giữ nguyên `10` kho `D1` tới khi nạp đủ `96` chương rồi bật dần `CHE_DO_CHUYEN_TAI`: `CHI_TRUC_TIEP -> BONG_5_DAO -> BAT_CONG_KHAI`.
- **`P1a` (`.120` & `5060-agy`):** Thu thập bóng tới `2026-12-14` (`GET /api/admin/xet-moc-bong-p1a`), tối ưu làm ấm `H4`.
- **`P1b` (`gpu-nha-agy`):** Theo dõi bóng `S5` (`/api/admin/bong-s5-hoi-dap`).
- **`P2` (`hitachi-agy` / `mac-agy` / `5060-agy`):** Chạy hậu kiểm tờ khai `ERP` 2 trục và nâng cấp `#2885`.
- **`P3` (`PLHQ` / `gpu-nha-agy`):** Giữ vách đá `31/12/2026` (`174/2025/NĐ-CP`, `43/2026/NQ-CP`).
