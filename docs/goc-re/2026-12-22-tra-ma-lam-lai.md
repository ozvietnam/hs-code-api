# Gốc rễ: tra mã làm đi làm lại, chưa thông minh lên (#3229)

- **Ngày:** 22/12/2026 · **Người viết:** `gd-hs-code-api` · **Thẻ:** #3229
- **Phạm vi:** chỉ kho `hs-code-api`, đối chiếu `main` 3b2aaa1d (cùng bản máy chủ chạy: lượt sống trả `engineVersion dc:3b2aaa1da79c`).
- **Cách làm:** bốn lượt soát độc lập (đường tra mã, bộ nhớ và dùng lại, tri thức và đầu ra, quy trình) chỉ đọc; mọi lỗi có tệp:dòng hoặc số đo; GĐ tự tái hiện lại các lỗi nặng (đánh dấu "GĐ kiểm"). Không sửa mã trong tài liệu này.
- **Chưa đo được từ kho** (cần QT trên máy chủ): giá trị cờ thật trong `hs.env`, số dòng `kho_dap_an` / `classify_cache`, tỷ lệ hỏi lại món cũ hiện tại (câu SQL ở `docs/design/2026-11-14-kho-dap-an-khep-vong.md` mục 1.1).

## 1. Kết luận gốc rễ

Một gốc chung, năm biểu hiện.

**Gốc chung: không có thước đo đầu ra chung, đo trên cấu hình máy chủ thật, làm điều kiện để một thay đổi được coi là xong.** Mỗi bản sửa được đo trên đúng ca của nó, bằng test chỉ đo hình thức (độ dài, không lây, cờ tắt trùng `main`), rồi gộp sau một công tắc tắt. Không có bộ ca thật cố định đo đồng thời "đúng mã 8 số / số câu hỏi thừa / số lần phải gọi AI lại cho món đã tra" trên đúng cấu hình máy chủ. Vì không có thước đo đó:

| Biểu hiện | Vì sao sinh ra từ gốc chung |
|---|---|
| G1. Bản sửa không tới khách | Không có số để quyết bật, nên công tắc ở tắt mãi; triệu chứng còn, thẻ mới mở, sửa lại ở chỗ khác |
| G2. Không có hợp đồng quyết định duy nhất | Mỗi bản sửa vá một khâu (trạng thái, câu hỏi, trường khai) độc lập vì không có phép đo toàn đường buộc chúng khớp nhau |
| G3. So chữ, cắt chữ thay cho đọc và chọn | Test chỉ đo "có câu trả lời / dưới trần ký tự", không đo "đúng nghĩa / còn đủ câu loại trừ" |
| G4. Không có một nguồn tri thức và một trí nhớ | Mỗi đường tự làm kho riêng; không phép đo nào bắt lỗi lệch giữa chúng |
| G5. Kiểm thử và quy trình đo hình thức | Chính là thiếu thước đo, ở tầng CI |

## 2. Lỗi theo mảng

Mức: **P0** sai mã / mất nội dung pháp lý; **P1** hỏi thừa, làm lại, tốn; **P2** vệ sinh.

### A. Đường tra mã (`/api/classify`)

| # | Mức | Lỗi | Bằng chứng |
|---|---|---|---|
| A1 | P0 | Khách trả lời "Không phải …" thì máy chốt đúng nhánh vừa bị phủ nhận (#3231) | `lib/so-tay-gates.js:811` lấy `danhGiaTuChu` không xét phủ định. GĐ kiểm: bép hàn + 3 câu "Không phải …" → `LOAI_KHAC 85159029` (dưới nhánh mạch in); đúng 85159090 |
| A2 | P0 | Bộ chốt dòng 8 số chạy trên máy thật dù cờ an toàn `HS_SO_TAY_DONG` tắt | `lib/engine-loop.js:2328-2331` gọi `chotDong8` khi `capVong != null`; `capVong = maxVongSua()` mặc định 1 (`:805`); không ghi `engine.gates` |
| A3 | P1 | Dừng sớm theo `verify.unknowns` của vòng 1, bỏ qua `verify.codes8`, tiền lệ, `evidence` | `lib/engine-loop.js:206-213`. GĐ kiểm (#3221): `codes8:["85159090"]`, tiền lệ 85159090 ozCount 4, vẫn `NEED_FACTS 851590` |
| A4 | P1 | `unknowns` là danh sách việc kiểm chứng của vòng 1 (chưa đọc biểu thuế/chú giải) nhưng bị dùng làm câu hỏi khách và tín hiệu dừng | Prompt R1 `engine-loop.js:1060-1064`; chép vào `questions` ở `:231-240` |
| A5 | P1 | Điều kiện "dùng cho X" của dòng 8 số không tầng tất định nào quyết được; vòng 2 (tầng duy nhất đọc luật) lại bị bỏ | `chotDong8(851590, "…dùng cho máy hàn MIG…")` → `KHONG_THE_CHOT`; chạy vòng 2 thì TIG ra 85159090 trong 2,2 s |
| A6 | P1 | "Tăng tốc" dừng sớm nay chỉ đỡ khoảng 2 s mà tốn thêm một lượt khách | Lượt sống TIG: `r1Ms 19699`, `llmMs 2176`; tiền đề "~21 s" là số 16/11 |
| A7 | P1 | Trạng thái quyết trước và tách khỏi câu hỏi: `NEED_FACTS` không có câu bắt buộc hoặc câu dựng cho có | `needFacts` `engine-loop.js:2721`, trạng thái `:2764`; `hoi-theo-so-tay.js:9-10` "không đổi status"; `TRUONG_KHAI` 0 điểm `hop-dong-cau-hoi.js:54` |
| A8 | P1 | Trường khai của máy đòi cho phân nhóm bộ phận | `compliance-data.js:107-131` theo nhóm 4 số; 59 nhóm có "Bộ phận" mà đòi công suất/điện áp |
| A9 | P1 | Khoá câu dòng từ nút cây (`la_8515902`, 7 số) không đọc lại được | `hoi-theo-so-tay.js:649`; `doc-tra-loi-bo-sung.js:138` chỉ nhận 8 số |
| A10 | P1 | Đọc lại lượt trước luôn hỏng mà không báo | `api/classify.js:316` dùng `dinhDanh` trước khai báo `:344`, `catch {}` nuốt lỗi (GĐ kiểm) |
| A11 | P1 | Cùng phép kiểm chạy hai lần trên hai bản chữ khác nhau | `chotDong8` ở `engine-loop.js:2331` và `hoi-theo-so-tay.js:820`; `docTraLoiBoSung` ở `:2359` và `:798` |
| A12 | P1/P2 | Vòng 1 ghi đè tên hàng, tên sai đi vào mô tả khai báo | Lượt sống: "bép hàn TIG" thành "Bộ hàn TIG" / "TIG welding torch" trong `ecus.description` |
| A13 | P2 | Bảng từ khoá → mã trên đường sống (ADR-0005 mục 5) | Đã gỡ 25/12 (#3335): hàm chốt sớm theo từ điển trong `engine-loop.js` + cờ trong `data/trade-synonyms.json` (LED chốt 85395210, 0 lời gọi AI). Còn: regex giày `doc-tra-loi-bo-sung.js:99,237` |
| A14 | P2 | Trường trái nhau trong cùng phản hồi | `soTay.outcome DA_TRA_KHONG_NGHI` với `daTra:false`; `declarationOptions` "khuyến nghị" mã 6 số |

### B. Bộ nhớ và dùng lại

| # | Mức | Lỗi | Bằng chứng |
|---|---|---|---|
| B1 | P0 | Không có bước nào đưa đáp án vào trạng thái dùng được (`DUYET`) | Chỉ `scripts/seed-kho-dap-an.mjs` (3 dòng LED); PR 1b/1c/2/3 của thiết kế chưa viết; `HS_KHO_DAP_AN` off, chưa từng chạy bóng |
| B2 | P0 | Đáp án đã duyệt cũng không trả được: cột phiên bản 20 ký tự, phiên bản dữ liệu 23 ký tự | `db/migrations/0003_kho_dap_an.sql:26` `varchar(20)`; `lib/kho-dap-an.js:371,411` cắt 20; so khớp `:447`. GĐ kiểm: `v6-2026-12-14-sua-co-so` dài 23 |
| B3 | P0 | Đổi phiên bản dữ liệu (6 lần / 7 tuần) làm mọi đáp án duyệt thành vô dụng | Upsert `:357-365`, `:397-404` không cập nhật `phien_ban_bieu` |
| B4 | P0 | Bộ đệm đóng băng kết quả cũ (kể cả `NEED_FACTS`, kết quả lỗi), bản sửa lõi không tới món đã đệm | `lib/classify-cache.js:92` khoá theo phiên bản dữ liệu, không theo mã động cơ; `laKetQuaTamThoi` không coi `NEED_FACTS` là tạm; bản đệm gắn `onDinh:true` |
| B5 | P1 | Khoá đệm quá chặt (kênh gọi, đóng gói, "0.37kW" khác "0,37 kW") | `classify-cache.js:135-144`; giải thích khoảng cách 19,8 / 54,6 phần trăm (đo 14/11) |
| B6 | P1 | Câu trả lời của khách không được giữ | Bộ nhớ trong tiến trình 256 mục, 30 phút (`doc-tra-loi-bo-sung.js:12-14`); `NEED_FACTS` cấm ghi kho (`kho-dap-an.js:27`) |
| B7 | P1 | Góp ý nhân viên không tới `/api/classify` | `feedback.jsonl` chỉ `learned-corrections.js` đọc, cho `/api/suggest` |
| B8 | P1 | Tờ khai thật đã thông quan không quay về dạy máy | `data/oz-gold-final.jsonl` đổi lần cuối 07/11; nhập tay xlsx |
| B9 | P2 | Tra kho có thể trượt đúng dòng của món hay hỏi nhất | `kho-dap-an.js:276-277` `LIMIT 5` không `ORDER BY` |
| B10 | P2 | Sáu khoá nhận dạng hàng khác nhau giữa các lớp | khoá đệm, `khoa_dap_an`, `khoa_du_kien`, `khoa_hang_model`, khoá lượt bổ sung, khoá kho định danh |

### C. Tri thức và đầu ra

| # | Mức | Lỗi | Bằng chứng |
|---|---|---|---|
| C1 | P0 | Khối sổ tay đưa vào động cơ bỏ trọn danh sách loại trừ ở 10 nhóm | `lib/so-tay-gates.js:213` `maxChars = 1800`, `:233` bỏ cả mục. GĐ kiểm: 1901, 2106, 3206, 3824, 3926, 4811, 6307, 8419, 8424, 8479. Ngoài ra `clip(dieuKien, 55)` cắt 2.670/5.683 điều kiện; `tieuChi6` không bao giờ in |
| C2 | P0 | `/api/notes` cắt chú giải nhóm (cụ thể nhất) trước, giữ nguyên chú giải chương/phần | `api/notes.js:181-206`; 85365099: nhóm 8.327 → 6.087, chương 85 15.044 giữ nguyên |
| C3 | P0/P1 | Kho chú giải thứ hai có trường AI chưa kiểm vẫn nuôi prompt và câu hỏi | `lib/classify.js:123` `headingNotes()` đọc `chu-giai-heading.json`; `loc-dung-som-hoi.js:316` dùng `phanBiet` AI_CHUA_KIEM dựng câu hỏi |
| C4 | P1 | `explanatoryNote` AI chưa kiểm giống nhau cho mọi mã trong nhóm, thường sai mã | 815 nhóm; 84145110 (quạt bàn) nhận chữ "nắp chụp hút mùi bếp" |
| C5 | P1 | `scopeVi`/`excludesVi` AI chưa kiểm trả ra như dữ liệu, có mục lặp và mục cụt | `/api/tax` 85365099; `/api/search` 20 mục `excludesVi` |
| C6 | P1 | Trích GIR 1 chỉ lấy câu dẫn "Nhóm này không bao gồm:" | `lib/gir.js:417-421`; 348/1.022 nhóm |
| C7 | P1 | Không có đường nào trả "lát sổ tay của mã" | `lib/so-tay-runtime.js` chỉ có `advise`, `yKienWco`, `viTri`, `loaiKhac`, `dong8`; khoảng 10 mô-đun tự đọc `data/so-tay` với bộ lọc khác nhau |
| C8 | P1 | Đầu ra quá dài cho agent | `/api/tree?hs=8414` 106.767; `/api/notes` 47/50 mã trên 8.000; `/api/gir` 82.093 (22.319 lặp) |
| C9 | P2 | Sổ tay còn hở | 170 nhóm `loaiTru` rỗng (30 nhóm chú giải gốc có câu loại trừ); 367 nhóm có ≥ 2 phân nhóm mà thiếu `tieuChi6` |

### D. Quy trình, công tắc, kiểm thử

| # | Mức | Lỗi | Bằng chứng |
|---|---|---|---|
| D1 | P0 | `main` tự đỏ 00:00 UTC 23/12 do hạn ngày trong test bắt buộc (#3230) | GĐ kiểm: `LUAT_HOM_NAY=2026-12-23 node scripts/test-bang-co.mjs` → FAIL `HS_BONG_TRI_THUC_E_A` |
| D2 | P0 | Bản sửa gộp sau công tắc tắt không tới khách | Chuỗi `HS_GHEP_CHUOI` khoảng 6.450 dòng, các bản sửa hỏi thừa #3030, #3076, #3078, #3104, #3108 không chạy trên máy thật |
| D3 | P1 | Công tắc tăng, không gỡ | 75 (21/11) → 113; cờ đổi quyết định AI 21 → 40; đề xuất dọn 25/11 (gỡ 8 ngay) gỡ 0 |
| D4 | P1 | Trạng thái cờ máy chủ không nhìn thấy, lệch bảng cờ | `HS_HOI_THEO_SO_TAY` bảng ghi tắt nhưng đầu ra máy thật cho thấy bật; `HS_CHE_DO_EARLY_EXIT_HOI=tat` đang đặt; `api/health.js` không báo cờ |
| D5 | P1 | Cổng chạy bóng (L5) bỏ qua được; 2 cờ quá hạn | `test-bang-co.mjs:96` chỉ xét `dangChayMayThat === true`; `HS_HO_SO`, `HS_BONG_PHEU_7_KENH` |
| D6 | P1 | Công tắc lọt khỏi bảng cờ | 4 cờ chữ thường `hs_*`; `LOOP_PROVIDER`, `LOOP_MODEL`, `PREMIUM_PROVIDER` đổi chuỗi mô hình mà ngoài bảng |
| D7 | P1 | Mọi PR có test xung đột `scripts/danh-sach-test.txt` | Thêm ở cuối tệp; 80/306 commit đụng tệp |
| D8 | P1 | `dem-ca-test` qua log có bộ đỏ ở giữa (#3217) | `scripts/dem-ca-test.mjs:80-85` chỉ đọc `EXIT=` cuối |
| D9 | P1 | 37 phần trăm commit `main` không chạy CI; nhánh bảo vệ `strict: false`; `luat-l1` không bắt buộc | 110/300 lượt test-all bị huỷ |
| D10 | P1 | Test theo lịch/đồng hồ | `test-community-data-fresh` (sâu 1 nên `git log -- data/` trả HEAD); nửa đêm Thái Bình Dương sửa 2 lần từng tệp |
| D11 | P1 | Sửa theo ca, không theo cơ chế | 2 ca (#2956, #2957) sinh 18 PR trên khoảng 12 mô-đun; 62/300 PR trỏ thẻ chung #1830 |
| D12 | P2 | Test không cách ly; tệp sinh không có mã băm nguồn | 110/476 test thiếu `test-isolate-data`; `chi-muc-nghia.bin` lệch biểu thuế 4 mã |
| D13 | P2 | Mã chết | 36 tệp `lib/`+`api/` (16.116 dòng) không ai nạp |

## 3. Cây nhân quả (tóm tắt)

```
Không có thước đo đầu ra chung trên cấu hình máy chủ
├─ Không ai quyết bật/gỡ công tắc ─────────── D2, D3, D4, D5, D6, B1, A2
│   └─ Triệu chứng còn → thẻ mới → sửa ở chỗ khác ─ D11, A13 (làm đi làm lại)
├─ Mỗi bản sửa vá một khâu riêng ─────────────── A3, A4, A7, A11, A14, B10
│   └─ Vai trò bước đảo: vòng 1 mù luật được dừng; vòng 2 đọc luật bị bỏ ─ A3–A6
├─ Test đo hình thức, không đo nội dung ───────── C1, C2, B2, B3, D8, D10
│   └─ Cắt theo ký tự / so chữ thay đọc ───────── A1, C1, C2, C6, A13
└─ Mỗi đường tự làm kho riêng ─────────────────── C3, C4, C7, B6, B7, B8, B10
    └─ Không có trí nhớ qua lượt ─────────────── B4–B6 (54,6 phần trăm hỏi lại)
```

## 4. Hướng sửa duy nhất (chỉ nêu, chưa giao)

Dựng **một thước đo đầu ra chung** rồi buộc mọi thay đổi đường khách đi qua nó:

- Bộ ca thật cố định (tên hàng công khai, không dữ liệu khách), có mã 8 số đúng và câu hỏi chính đáng đã duyệt; chạy trên **đúng cấu hình máy chủ** (bảng cờ phải phản ánh `hs.env` thật).
- Ba số: đúng mã 8 số; số câu hỏi thừa mỗi lượt; tỷ lệ món đã tra mà vẫn phải gọi AI và hỏi lại.
- Một thay đổi chỉ "xong" khi ba số không xấu đi và cờ của nó đã được bật hoặc gỡ (không còn ở tắt quá một mốc).

Các lỗi P0 đang chạy trên máy thật (A1/A2 sai mã, C1 mất loại trừ, D1 `main` đỏ) được sửa ngay theo thẻ riêng, đo bằng chính thước đo này khi có.
