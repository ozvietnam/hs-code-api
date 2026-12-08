# Bàn Giao Ca Sống — `hs-code-api` (`09/12/2026`)

> **Luật giữ kho nhẹ:** Tệp này luôn giữ `<= 50` dòng (`< 4 KB`), chỉ ghi việc đang chạy và bảng khóa trạm. Nhật ký cũ hơn lưu tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md); tổng quan xem [`roadmap.md`](roadmap.md).

## 1. Mốc kho `2b22184cc` (`09/12/2026`), `.120` & Cloudflare

- **Hoàn tất 100 phần trăm `Đ2 soat-chot` (`96/96` chương `#1830`):** Gộp trọn `11` PR `gpu-nha-agy` (`#2844, #2848, #2849, #2850, #2851, #2854, #2855, #2857, #2859, #2862, #2856`) khớp đồng bộ với `#2820/#2822/#2828/#2832` (`#2739/H6`) và `#2837`.
- **Đã gộp thêm trên `main`:** Bước `0` (`#2819`, `#2825` `365` mục, `#2845` `HS_BUOC_0_TRA_WEB`, `#2853` `SearXNG+MiniMax`, `#2860` một thước + Luật `9`, `#2864` cổng đa thợ + gắn `tenEn` `1.228/1.228` nhóm 4 số, `#2861`, `#2865` `8481`, `#2866` `4016` → tổng `12` mảnh `442` mục); Lõi/Đ4/Đường khách (`#2823` `hs-pack@v2`, `#2843` `4` điểm QT + `HS_BONG_PHEU_7_KENH`, `#2842` sạch `32/32` cặp dễ nhầm, `#2840` `#2776` LED M5, `#2846` `#2776/#2792`, `#2847` `#2794`, `#2858` `#2695` `HS_GIU_CONG_SUAT_VA_LOC_DC`).
- **Máy thật `.120` & Cloudflare:** `.120` đang chạy bóng `H1` (`TIM_MA_TRI_THUC=shadow`, `61/61` log) và `H3` (`HS_BONG_TRI_THUC_E_A=shadow`, mốc xét `2026-12-14`); QT đã dựng Cloudflare song song (`oz-b0-tra 0.7.1` vá lỗ xóa đệm + `oz-hs-pheu 0.2.0` trên `D1/FTS5` `9` kênh song song).

## 2. `11` PR đang mở thực tế (trước đợt mới của `gpu-nha-agy`)

| PR | Trạm / Đội | Phạm vi | Trạng thái |
|---|---|---|---|
| **`#2867`, `#2868`, `#2869`** | `QT` / `La Hán-NLM` | Bước `0` (`#2863`): `#2867` Lô `05–06` (`33` mục); `#2868/#2869` khách thật Lô `03–04` | Đã mở, chờ soát / duyệt |
| **`#2834`** | `5060-agy` | CF Pha 1 (`4xx/5xx`, `ETag/304`, `/api/gir`) | Đã mở, chờ `qt-duyet` |
| **`#2778`, `#2740`, `#2734`** | `PLHQ` / `Dev` / `QT` | `#2778` PLHQ; `#2740` Gemini Decision; `#2734` `hs_mo_hinh_co_dinh` | Đang mở, chờ soát / duyệt |
| **`#2731`, `#2706`, `#2697`, `#2693`** | `mac-agy` | `#2731` Chú giải `2` Phần XVI; `#2706` `attributes.evidence`; `#2697` `8501`; `#2693` PLHQ KTSTQ | Đang mở, chờ duyệt |

## 3. Chiến dịch Bước `0` (`#2852/#2863`) & Việc còn mở trọng tâm

| Thẻ / Mục | Nội dung đang chạy & còn mở | Trạm / Đội |
|---|---|---|
| **Đúc & nâng cấp Bước `0` (`#2863`)** | Mở `3` nhánh nâng `9` tệp nền `365` mục lên đủ Trung+Việt+Anh (Luật `7/8/9/10`); Studio Hàng A`01–02` & B`037/016/079`; La Hán/NLM Hàng B`080/044/156/008/015/039/053/065/110` | `gpu-nha-agy` + `Studio` + `La Hán/NLM` |
| **Bóng `H3` & Phễu `7` kênh** | Theo dõi bóng `H3` `.120` tới `2026-12-14`; chuẩn bị chạy bóng `HS_BONG_PHEU_7_KENH` (mốc `2026-12-15`) | `5060-agy` / `mac-agy` |
| **Thẻ còn mở trọng tâm** | `#2748` chờ PDF Ch.`98` (`5060-agy`); `#2741` cần `3` điểm sửa trong `lib/`; `#2812` đối soát Cloudflare vs VPS | `5060-agy` / `QT` |

> **Quy tắc Bước `0`:** `1` ong = `1` tệp `data/buoc-0/tu-dien/<mien>.jsonl`, đủ Trung+Việt+Anh theo Luật `7/8/9/10`, chạy `node scripts/kiem-tu-dien-buoc-0.mjs` (`EXIT=0`) trước khi mở PR.
> Lịch sử `04–07/12/2026` lưu nguyên văn tại [`lich-su/activeContext-2026-11-den-07-12.md`](lich-su/activeContext-2026-11-den-07-12.md).
