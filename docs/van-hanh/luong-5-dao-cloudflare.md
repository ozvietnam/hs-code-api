# Luồng Vận Hành & Đồng Bộ Song Song `5` Đạo Cloudflare (`hs-code-api`)

> **Nguyên tắc sống còn:** Dữ liệu và logic trong kho chính `ozvietnam/hs-code-api` (nhánh `main`) là **nguồn sự thật duy nhất**. `5` Đạo trên Cloudflare chạy song song với máy chủ `.120`, đồng bộ một chiều theo mã băm `bundleSha` bằng `scripts/cloudflare/dong-goi-5-dao.mjs`, và bắt buộc qua cổng đối chứng với nhà trước khi đổi biến `BAN_DU_LIEU`.

## 1. Kiến Trúc `5` Đạo Song Song (`10` Tài Khoản Chia `5` Cặp Dự Phòng)

```mermaid
flowchart LR
  MAIN["Kho chính GitHub main + .120"] -->|"dong-goi-5-dao.mjs --kiem-doi-chung"| PACK["Gói 5 Đạo (bundleSha)"]
  PACK -->|"Nạp tuần tự qua oz-cf 1..10"| CUA["Cửa Tổng oz-hs-cua (tk1)"]
  CUA -->|"B1: Bước 0 & Cửa tắt"| D1["Đạo 1: tk1 + tk2"]
  CUA -->|"B2 song song: Chỉ mục"| D2["Đạo 2: tk3 + tk4"]
  CUA -->|"B2 song song: Câu & Đồ thị"| D3["Đạo 3: tk5 + tk6"]
  CUA -->|"B3 song song: Gói 6.5 KB"| D4["Đạo 4: tk7 + tk8"]
  CUA -->|"B3 song song: Thuế & Chính sách"| D5["Đạo 5: tk9 + tk10"]
  DEPLOY["Đổi BAN_DU_LIEU trên Cửa"] -->|"POST /xoa-dem"| PURGE["Worker oz-b0-tra"]
```

| Đạo | Tài khoản | Đường biên | Nhiệm vụ & Dữ liệu chính | Giải quyết nút thắt trước đây |
|---|---|---|---|---|
| **Đạo `1` (`dao_1_buoc0`)** | `tk1`, `tk2` | `/buoc0`, `/cua-tat` | Cửa tắt Từ điển chuẩn, Từ điển Bước `0`, `K_THUONG_MAI`, `K_DE_NHAM`, đầu nối `oz-b0-tra` | Tách hẳn khâu hiểu hàng; trượt mới gọi Đạo `2+3` |
| **Đạo `2` (`dao_2_chi_muc`)** | `tk3`, `tk4` | `/chi-muc` | Chỉ mục ngược biên dịch sẵn cho `K_BIEU_THUE`, `K_THUC_THE`, `K_TIEN_LE` | Vượt trần `10 ms CPU / 128 MB RAM` của Worker miễn phí |
| **Đạo `3` (`dao_3_do_thi`)** | `tk5`, `tk6` | `/do-thi` | Câu luật đã khử lặp nút gốc (chỉ lấy dòng có `#`) + cạnh loại trừ đồ thị `LOAI_SANG` | Loại bỏ `21.478` dòng `bieu:` lặp đôi của `cau_luat` |
| **Đạo `4` (`dao_4_goi_bac`)** | `tk7`, `tk8` | `/goi`, `/goi-nhom` | Gói chữ luật nguyên văn chia mảnh `<= 6.500 B` khớp `ghim-toa-do.chu()` | Giữ `100` trên `100` chữ luật gốc, không cắt cụt |
| **Đạo `5` (`dao_5_thue_chinh_sach`)** | `tk9`, `tk10` | `/thue` | Tra thuế MFN/ACFTA/VAT (kèm vách đá `31/12/2026 -> 01/01/2027`) & chính sách theo mã `8` số | Độc lập phần tra thuế & thủ tục sau chốt |

## 2. Phân Tuyến `16` Tệp `api/*.js` (`BANG_DINH_TUYEN_16_API_CF`)

1. **`CF_TRUC_TIEP` (Biên + Đệm công khai):** `api/tax.js`, `api/notes.js`, `api/kg_chapter.js`, `api/customs-types.js`, `api/destination-facts.js`, `api/so-tay-questions.js`, `api/dataset.js` (`23` tài nguyên tĩnh công khai; `demand` và nhánh kín giữ ở `.120`), `api/health.js`.
2. **`CF_5_DAO_SONG_SONG` (Tính & Đối chứng hàng hoá công khai qua `5` Đạo):** `api/search.js`, `api/classify.js`, `api/describe.js`, `api/suggest.js`, `api/identify.js` *(chỉ cho lượt hàng hoá công khai; mọi lượt mang `Authorization` hay dữ liệu khách riêng tư ép giữ ở `.120` với `Cache-Control: private, no-store`)*.
3. **`NOI_BO_120_RIENG_TU` (Chỉ chạy nội bộ tại `.120`):** `api/ho-so-ma.js` (phần ghi/quản trị; gói đọc công khai đẩy lên Đạo `4`), `api/feedback.js`, `api/tariff.js`.

## 3. Quy Trình Đồng Bộ Chuẩn Khi `main` Có Thay Đổi Mới

1. Kéo `origin/main` mới nhất về trạm chạy đóng gói.
2. Chạy xuất gói + cổng đối chứng bắt buộc:
   ```bash
   node scripts/cloudflare/dong-goi-5-dao.mjs --ra /tmp/goi-5-dao --kiem-doi-chung --json
   ```
3. Chỉ khi cổng trả `dat: true` (`0` dòng câu thiếu `#`, `0` lệch chữ luật `ghim-toa-do.chu()`, đủ rổ mẫu chuẩn và khớp vách đá thuế): mới nạp lần lượt các tệp `dao-1-buoc0.jsonl .. dao-5-thue.jsonl` lên `5` cặp tài khoản qua `oz-cf`.
4. Sau khi cả `5` đạo lên xong bản dữ liệu mới: cập nhật `BAN_DU_LIEU = <bundleSha>` trên Cửa Tổng (`oz-hs-cua`) để vô hiệu bộ đệm cũ nguyên tử, gọi `oz-b0-tra` `POST /xoa-dem` theo nhãn `hs-public-data`, và chỉ bật `TAM_DUNG_PHEU = "0"` khi Đạo `2+3` đã nạp đủ toàn bộ `96` chương qua cổng đối chứng.

## 4. Lộ Trình `4` Chặng Nâng Cấp Song Song

- **`CF-1` (Đã dựng trong kho):** Khung `lib/cloudflare/nam-dao-cf.js`, Cửa Tổng `cloudflare/5-dao/cua-worker.mjs`, CLI `scripts/cloudflare/dong-goi-5-dao.mjs`, kiểm thử `scripts/test-cloudflare-5-dao.mjs` và phiếu phối hợp `.131`.
- **`CF-2` (Nối nạp tự động từ `main`):** Quản trị `.131` nối `oz-cf 1..10` vào gói do `dong-goi-5-dao.mjs` sinh ra, tách `Worker` riêng cho Đạo `1..5` (dự phòng chéo trong từng cặp `tk`) và nạp đủ `96` chương lên Đạo `2, 3, 4, 5`.
- **`CF-3` (Chạy bóng đối chiếu song song):** Cổng đối chứng mở rộng toàn bộ tập kiểm thử `177`/`712` tên hàng khách thật với điều kiện rổ `CF` phủ sạch rổ ở nhà (thiếu nhóm = `0`) trước khi bỏ `TAM_DUNG_PHEU="1"`.
- **`CF-4` (Chuyển tải từng nhóm đường công khai):** Mở dần các đường `CF_TRUC_TIEP` + `CF_5_DAO_SONG_SONG` cho lưu lượng cộng đồng ngoài Internet, giữ nguyên mạng nhà `.120` `< 1 ms` cho `erp-xnk`, Cổng OZ và dữ liệu tờ khai riêng tư.
