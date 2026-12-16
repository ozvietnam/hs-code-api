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
| **Đạo `2` (`dao_2_chi_muc`)** | `tk3`, `tk4` | `/chi-muc`, `/ho-so-tui` | Chỉ mục ngược biên dịch sẵn cho `K_BIEU_THUE`, `K_THUC_THE`, `K_TIEN_LE`; từ #3122 gói toàn biểu thêm `32.769` dòng túi hồ sơ chữ (khoá `hs:meta`, `hs:c:<n>`, `hs:n:<n>`, cùng bảng `d2_chi_muc`, không đổi lược đồ; tệp `dao-2-ho-so-tui.jsonl`, bỏ bằng `--khong-ho-so`). `/ho-so-tui` chỉ trả túi theo khoá (tối đa `2.000` khoá một lần), não tự chấm BM25 qua `taoNguonHoSoChuTuDao2`. Tổng khoảng `309.013` dòng, vẫn `4` đợt nạp; dòng túi nằm hết ở đợt `4` | Vượt trần `10 ms CPU / 128 MB RAM` của Worker miễn phí |
| **Đạo `3` (`dao_3_do_thi`)** | `tk5`, `tk6` | `/do-thi` | Câu luật đã khử lặp nút gốc (chỉ lấy dòng có `#`) + cạnh loại trừ đồ thị `LOAI_SANG` | Loại bỏ `21.478` dòng `bieu:` lặp đôi của `cau_luat` |
| **Đạo `4` (`dao_4_goi_bac`)** | `tk7`, `tk8` | `/goi`, `/goi-nhom` | Gói chữ luật nguyên văn chia mảnh `<= 6.500 B` khớp `ghim-toa-do.chu()`; từ #3122 thêm dòng `en:<mã>` (tên tiếng Anh) và `cau:<nut>` (toạ độ câu) trong cùng bảng `d4_goi` để `chu(id)` trả lời đủ, khoảng `117.768` dòng, `2` đợt nạp; từ #3122 gói toàn biểu thêm tệp não cho Cửa (khoá `tep:<rel>` và mục lục `tep:@muc-luc`, cùng bảng `d4_goi`, tệp `dao-4-tep-nao.jsonl`, bỏ bằng `--khong-tep-nao`): lát hồ sơ đọc một lần theo nhóm, `chuong.json`, lớp đi bảng, sổ tay, bản đồ 4 số, ranh giới, nghĩa cạnh, cây biểu và bảng nhỏ (`lib/cloudflare/kho-tep-cf.js#dongGoiTepNao`), Cửa đọc qua `/goi` bằng `taoKhoTepTuDao4` | Giữ `100` trên `100` chữ luật gốc, không cắt cụt |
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
3. Chỉ khi cổng trả `dat: true` (`0` dòng câu thiếu `#`, `0` lệch chữ luật `ghim-toa-do.chu()`, đủ rổ mẫu chuẩn và khớp vách đá thuế), tiếp tục tách lô `SQL` an toàn dưới trần `D1` miễn phí (`<= 60.000` byte `UTF-8` mỗi tệp `.sql`, `<= 90.000` dòng ghi mỗi đợt `dot-k`):
   ```bash
   node scripts/cloudflare/xuat-sql-d1-5-dao.mjs --tu-goi /tmp/goi-5-dao --ra /tmp/sql-5-dao --json
   ```
   Sau đó nạp tuần tự từng đợt `dot-1/`, `dot-2/`, ... trong `/tmp/sql-5-dao/<daoId>/` vào `10` kho `D1` (`oz-hs-luat` trên `tk1..tk10`) qua `oz-cf`, triển khai `cloudflare/5-dao/dao-worker.mjs` (`wrangler.dao.jsonc`) cho `10` tài khoản và đặt `DAO_BEARER_TOKEN` bí mật trên Cửa Tổng lẫn các Đạo.
4. Sau khi cả `5` đạo lên xong bản dữ liệu mới: chạy cổng đối chứng song song `200` ca chuẩn qua `D1`:
   ```bash
   node scripts/cloudflare/doi-chung-song-song-5-dao.mjs --qua-d1-sqlite --nguong 185 --json
   ```
   Sau khi cổng đạt ngưỡng, cập nhật `BAN_DU_LIEU = <bundleSha>` trên Cửa Tổng (`oz-hs-cua`) để vô hiệu bộ đệm cũ nguyên tử, gọi `oz-b0-tra` `POST /xoa-dem` theo nhãn `hs-public-data`, và chỉ bật `TAM_DUNG_PHEU = "0"` khi Đạo `2+3` đã nạp đủ toàn bộ `96` chương.

5. Hoặc kiểm vận hành bộ phân tuyến biên, tường bảo mật `.120` và kẹp trần nửa đêm `VN` (tùy chọn `--url-cua https://...` để kiểm `GET /suc-khoe` và `GET /suc-khoe-5-dao` trên cửa thật):
   ```bash
   node scripts/cloudflare/kiem-van-hanh-5-dao.mjs --json
   ```

## 4. Lộ Trình `4` Chặng Nâng Cấp Song Song

- **`CF-1` (Đã dựng trong kho):** Khung `lib/cloudflare/nam-dao-cf.js`, Cửa Tổng `cloudflare/5-dao/cua-worker.mjs`, CLI `scripts/cloudflare/dong-goi-5-dao.mjs`, kiểm thử `scripts/test-cloudflare-5-dao.mjs` và phiếu phối hợp `.131`.
- **`CF-2` (Đã dựng Worker D1 & bộ chia lô SQL chuẩn hoá):** Đưa đủ dữ liệu Bước `0`, từ điển thương mại và từ điển dễ nhầm vào `dao-1-buoc0.jsonl`; thêm `dao-4-goi-nhom.jsonl`; tạo Worker bản sao `cloudflare/5-dao/dao-worker.mjs` (`wrangler.dao.jsonc`) đọc trực tiếp `D1` với lô `<= 80` tham số `SQL`; thêm `scripts/cloudflare/xuat-sql-d1-5-dao.mjs` chia tệp `.sql` `<= 60 KB` và chia đợt `<= 90.000` dòng/ngày để `.131` nạp đủ `96` chương lên `tk1..tk10`.
- **`CF-3` (Đã nâng cấp chỉ mục giữ dấu + IDF + đối chứng song song `200` ca):** Tách từ theo mệnh đề giữ dấu tiếng Việt (kèm khoá phụ `kd:` cho truy vấn gõ không dấu), nạp thêm `ten-nut.json` (`4/6` số), nhân trọng số `IDF` và hợp nhất thứ hạng nghịch đảo top `15`/`6` từng kênh. Đo thật đầu-cuối qua `5` kho `D1` (`node:sqlite`, đủ `96` chương) trên `200` ca chuẩn (`data/bo-chuan/4so-v1+v2`): nâng độ phủ từ `144/200` lên **`198/200`** (Top-5 đạt `180/200`, Top-1 đạt `107/200`, so với `200/200` ở nhà); kích thước SQL `96` chương giữ gọn trong trần `D1` (`dao_1_buoc0`: `1` đợt `3.267` dòng / `55.884 B`; `dao_2_chi_muc`: `4` đợt `275.270` dòng / `59.997 B`; `dao_3_do_thi`: `3` đợt `207.252` dòng / `59.989 B`; `dao_4_goi_bac`: `1` đợt `49.975` dòng / `59.843 B`; `dao_5_thue_chinh_sach`: `1` đợt `11.875` dòng / `57.524 B`).
- **`CF-4` (Đã hoàn tất bộ phân tuyến biên, tường bảo mật & chạy bóng `4` nấc):** Dựng hàm dùng chung `phanTuyenBien5Dao` (`lib/cloudflare/nam-dao-cf.js` và `cloudflare/5-dao/cua-worker.mjs`) phủ đủ `16/16` tệp `api/*.js`, khóa cứng tường bảo mật `NOI_BO_120_RIENG_TU` về `.120` với `Cache-Control: private, no-store` cho mọi lượt mang `Authorization`, `Cookie`, `x-api-key`, `x-oz-noi-bo`, phương thức ghi hay đường tờ khai/quản trị; kẹp trần `tinhCacheControlDenNuaDemVn` không tràn qua `00:00:00+07:00`; thêm `GET /suc-khoe-5-dao`, cơ chế tự mở mạch (`fail-open`) về `.120`, CLI `scripts/cloudflare/kiem-van-hanh-5-dao.mjs` và `4` nấc chuyển tải an toàn trên `wrangler.cua.jsonc` (`CHE_DO_CHUYEN_TAI`: mặc định `TAT` -> `CHI_TRUC_TIEP` -> `BONG_5_DAO` qua `ctx.waitUntil` -> `BAT_CONG_KHAI`). Mọi đường nội bộ (`erp-xnk`, Cổng OZ, lượt có xác thực) tiếp tục đi thẳng `.120` dưới `1 ms`.

## Kiểm não chạy không cần đĩa (Cửa, #3122)

`node scripts/cloudflare/kiem-nao-khong-dia.mjs [--so-mo-ta 40] [--cho-dia] [--json]`: pha nhà đóng gói tệp não, chữ luật Đạo 4, túi hồ sơ chữ ra thư mục tạm và chạy đường khách thật `hoiTruocBangGhepChuoi` (`HS_GHEP_CHUOI=on`, kênh `cong-oz`) trên mô tả hàng công khai; pha Cửa (tiến trình mới) chặn mọi lần đọc `data/` bằng fs trước khi nạp module não, chỉ dùng gói, phễu phát lại từ bản ghi, chạy lại và so kết quả. `--cho-dia` không chặn mà chỉ ghi lần đọc đĩa trực tiếp, để đo bộ nhớ riêng của não (`heapNaoMB` = heap sau khi chạy trừ heap của các kho giả lập Đạo). Đạt khi 0 lệch, 0 lần bị chặn, 0 đọc ngoài gói, 0 khoá chữ hay truy vấn phễu thiếu.
