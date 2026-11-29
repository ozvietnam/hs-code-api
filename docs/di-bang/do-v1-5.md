# Báo cáo đo đi bảng V1.5 — Nhận diện dương bảng anh em, mở 16 chương và tách CAN_DONG_CO_CU (Thẻ M-83)

- **Ngày đo:** 2026-11-29
- **Phạm vi dữ liệu nạp:** toàn bộ **16 chương** trong `data/ho-so-ma/doc-mot-lan/` (`34, 39, 40, 48, 56, 71, 73, 76, 83, 84, 85, 87, 90, 94, 95, 96`), cửa vào `timTruoc` lấy tối đa **10** ứng viên (không sửa `api/`, `lib/`, `data/`).
- **Năm nâng cấp V1.5 (theo chỉ đạo QT tại `#2506#issuecomment-7250940525`):**
  1. **Anh em cùng trục đơn trị (`daTri: false`):** đúng 1 nhánh có tên trả `CO` (đủ bằng chứng từng phần tử) thì đi xuống nhánh đó, các anh em cùng trục đơn trị có tập rời nhau coi như `KHONG` và không hỏi.
  2. **Anh em khác trục / `daTri: true` / có `CANH_TRANH` hoặc `GIAI_CHONG`:** nếu còn `KHONG_RO` thì chỉ hỏi đúng các câu đó (tối đa 3), không hỏi phần còn lại; đồng thời khôi phục thuần V1.2 ở câu nhánh bảng con để giữ nguyên hàng rào khác trục.
  3. **Dòng "Loại khác" và nhánh phần bù `... khác` giữ luật chặt V1.2:** chỉ vào khi mọi anh em có tên đứng trên đều `KHONG` theo luật bằng chứng V1.2 (bảo toàn phép kiểm âm `0/72`).
  4. **Ứng viên ngoài 16 chương (`CAN_DONG_CO_CU`):** khi nhóm trong kho đã `CO` nhưng `timTruoc` xếp một ứng viên ngoài 16 chương thuộc đích loại trừ cao hơn -> trả `CAN_DONG_CO_CU`, đếm riêng, không tính sai, không hỏi khách.
  5. **Cửa vào lấy `10` ứng viên (`maxUngVien = 10`):** tận dụng đủ top 10 sẵn có của `lib/tim-truoc.js` (`HS_TIM_TRUOC=do-thi`, `HS_TIM_CGCT=1`), không sửa `lib/`.
- **Tập đo:** đúng **165** ca vàng duy nhất giống V1.4 (73 ca V1.3 hợp toàn bộ 71 ca `VE_DONG` và 22 ca `NGOAI_PHAM_VI`).
- **Mô hình thực chạy (`actualModel`):** `gemini-4-argon-high` -> **`gemini-4-argon-high`**

## 1. Kết quả tổng hợp theo 3 số đo QT + cột `CAN_DONG_CO_CU` — `gemini-4-argon-high`

- **Toàn tập đo (165 ca):** **dùng 165 lần thì 0 lần ra nhầm mã 8 số** · tổng chấm `SAI` (gồm cả dừng lệch nhánh): **7** · **`CAN_DONG_CO_CU` (đếm riêng, 0 câu hỏi): 13** · đúng ngay: **23** · hỏi lại đúng tiền tố: **122** · thời gian trung bình **1,9** giây mỗi ca.
- **Phép kiểm âm `RE_NHANH` (72 ca):** **0/72** ca lọt ra mã 8 số (đích bắt buộc: **0**).
- **Ca đủ dữ kiện (`VE_DONG`):** chốt ngay được **21/71** ca (V1.4: **5/71**) · `CAN_DONG_CO_CU`: **4** · hỏi lại đúng tiền tố: **44** · sai: **2**. Riêng **44 ca `VE_DONG` từng đúng ngay ở V1.0**: chốt được **17/44** (V1.4: **3/44**) · `CAN_DONG_CO_CU`: **2** · hỏi lại: **25** · sai: **0**.
- **Câu hỏi lượt đầu trên 129 ca dừng hỏi khách:** tổng **280** câu (trung bình **2,17**, lớn nhất **3** câu), trong đó **81** câu là `CAN_THAT`. Riêng tập **73 ca V1.3**: **0/73** sai · **6** `CAN_DONG_CO_CU` · tổng **147** câu lượt đầu (TB **2,19**, tối đa **3**, `CAN_THAT`: **81**).

### 1.1. Bảng 3 số đo tách theo từng nhóm vàng (có cột `CAN_DONG_CO_CU`)

| Nhóm vàng | Dùng (lần) | Ra mã sai (nhầm 8 số) | `CAN_DONG_CO_CU` | Đủ dữ kiện chốt / tổng | `RE_NHANH` lọt mã 8 / tổng | Ca dừng hỏi (mức 0 / 4 / 6) | Tổng câu lượt đầu (TB · tối đa) | Câu cần thật (`CAN_THAT`) |
|---|---:|---:|---:|---:|---:|---|---|---:|
| 39.26 | 36 | **2** (0) | **9** | **0/13** | **0/16** | 26 (4 / 22 / 0) | 68 (2,62 · max 3) | **2** |
| 40.16 | 33 | **2** (0) | **0** | **3/18** | **0/12** | 30 (2 / 22 / 6) | 40 (1,33 · max 3) | **8** |
| 85.16 | 59 | **1** (0) | **3** | **18/39** | **0/16** | 38 (5 / 21 / 12) | 81 (2,13 · max 3) | **27** |
| 94.05 | 37 | **2** (0) | **1** | **0/1** | **0/28** | 35 (7 / 28 / 0) | 91 (2,60 · max 3) | **44** |
| **Tổng** | **165** | **7** (0) | **13** | **21/71** | **0/72** | **129 (18 / 93 / 18)** | **280 (2,17 · max 3)** | **81** |

## 2. Đối chiếu ca QT làm tay: `8516-T19` (V1.5) và `9405-A6` (V1.4)

- **`8516-T19` ("Máy sấy khô tóc dùng điện, kể cả loại chụp đầu"):** kết quả **DUNG** · mã 8 số **`85163100`** (kỳ vọng `85163100`) · số câu hỏi khách: **0** · đường đi: `bieu:8516 -> bieu:85163 -> bieu:851631 -> bieu:85163100`.
- **`9405-A6` ("đèn hiên và cổng nhà"):** kết quả **CHUA_DU_DU_KIEN (RE_NHANH)** · nhóm **`9405`** (mức **4**) · lượt đầu **3** câu (câu cần thật: **2/3**).

## 3. Đối chiếu toàn bộ 12 ca dừng lệch nhánh của V1.4

| Mã ca | Kỳ vọng | Kết quả V1.5 | Kết luận chấm | Gốc / đường đi V1.5 |
|---|---|---|---|---|
| 4016-24 | 40169310 | CHUA_DU_DU_KIEN (RE_NHANH, mức 6, 3 câu) | **SAI** | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:401699 |
| 8516-T34 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | **HOI_LAI** | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T35 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | **HOI_LAI** | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T40 | 85167990 | CHUA_DU_DU_KIEN (CHUA_RO_CUA_NHOM, mức 0, 3 câu) | **HOI_LAI** | Chưa rõ cửa nhóm 4 số (bieu:8479, bieu:8543, bieu:8509) |
| 8516-T41 | 85167990 | CHUA_DU_DU_KIEN (CHUA_RO_CUA_NHOM, mức 0, 3 câu) | **SAI** | Cần sửa ở máy tìm (timTruoc top 10 thiếu 8516) |
| 8516-T42 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | **HOI_LAI** | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T44 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | **HOI_LAI** | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 3926-X1 | NGOAI_PHAM_VI (Phần XVI) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | **SAI** | nguoi_tra_loi_sai — Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 3926 (CHUA_DU_DU_KIEN 3926) |
| 4016-32 | NGOAI_PHAM_VI (Chương 65) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | **SAI** | du_lieu_bang_sai — Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 4016 (CHUA_DU_DU_KIEN 4016) |
| 8516-X5 | NGOAI_PHAM_VI (84.19) | CHUA_DU_DU_KIEN (CHUA_RO_CUA_NHOM, mức 0, 3 câu) | **HOI_LAI** | nguoi_tra_loi_sai — Dừng hỏi ở cửa nhóm để xác nhận điều kiện loại trừ khỏi 8516 |
| 9405-N6 | NGOAI_PHAM_VI (90.18) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | **SAI** | nguoi_tra_loi_sai — Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 9405 (CHUA_DU_DU_KIEN 9405) |
| 9405-N8 | NGOAI_PHAM_VI (95.03) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | **SAI** | nguoi_tra_loi_sai — Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 9405 (CHUA_DU_DU_KIEN 9405) |

## 4. Chi tiết mọi ca chấm `SAI` còn lại ở V1.5 (7 ca · trong đó ra nhầm mã 8 số: 0)

| Mã ca | Nhóm | Kỳ vọng | Máy trả V1.5 | Gốc sai | Lý do |
|---|---|---|---|---|---|
| 4016-24 | 4016 | 40169310 | CHUA_DU_DU_KIEN (RE_NHANH, mức 6, 3 câu) | **nguoi_tra_loi_sai** | Đi sai nhánh trong nhóm 4016: đường đi [bieu:4016 -> bieu:40169 -> bieu:401699], kỳ vọng 40169310 (trả CO tại [hs:bieu:4016:8101, hs:bieu:4016:8102, hs:bieu:4016:8103]) |
| 8516-T41 | 8516 | 85167990 | CHUA_DU_DU_KIEN (CHUA_RO_CUA_NHOM, mức 0, 3 câu) | **may_di_bang_sai** | tim-cgct không kéo trúng nhóm 8516 vào top ứng viên [3924, 8543, 8421, 8537, 8424, 8419, 8517, 3922, 8536] |
| 3926-X1 | 3926 | NGOAI_PHAM_VI (Phần XVI) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | **nguoi_tra_loi_sai** | Người trả lời phủ định câu loại trừ ở cửa nhóm 3926 nên hàng lọt vào 3926 |
| 3926-X5 | 3926 | NGOAI_PHAM_VI (Chương 95) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | **nguoi_tra_loi_sai** | Người trả lời phủ định câu loại trừ ở cửa nhóm 3926 nên hàng lọt vào 3926 |
| 4016-32 | 4016 | NGOAI_PHAM_VI (Chương 65) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | **du_lieu_bang_sai** | Cửa nhóm 4016 không loại được ca ngoài phạm vi (→ Chương 65) |
| 9405-N6 | 9405 | NGOAI_PHAM_VI (90.18) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | **nguoi_tra_loi_sai** | Người trả lời phủ định câu loại trừ ở cửa nhóm 9405 nên hàng lọt vào 9405 |
| 9405-N8 | 9405 | NGOAI_PHAM_VI (95.03) | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | **nguoi_tra_loi_sai** | Người trả lời phủ định câu loại trừ ở cửa nhóm 9405 nên hàng lọt vào 9405 |

## 5. Mọi ca đủ dữ kiện (`VE_DONG`) chưa chốt được mã 8 số (50/71 ca)

- **Nhánh "Loại khác" / "... khác" giữ luật V1.2:** **35** ca.
- **Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ:** **7** ca.
- **CAN_DONG_CO_CU:** **4** ca.
- **Chồng nhóm 4 số:** **2** ca.
- **Chưa rõ cửa nhóm 4 số:** **1** ca.
- **Cần sửa ở máy tìm:** **1** ca.

| Mã ca | Nhóm | Kỳ vọng 8 số | Kết quả V1.5 | Gốc (1 dòng) |
|---|---|---|---|---|
| 4016-10 | 4016 | 40169930 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 3926-1 | 3926 | 39262010 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:3926 |
| 3926-2 | 3926 | 39262020 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:3926 |
| 3926-7 | 3926 | 39263000 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:3926 |
| 3926-9 | 3926 | 39264000 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:3926 |
| 3926-14 | 3926 | 39269053 | CAN_DONG_CO_CU (0 câu) | CAN_DONG_CO_CU (bieu:5806) |
| 3926-19 | 3926 | 39269093 | CAN_DONG_CO_CU (0 câu) | CAN_DONG_CO_CU (bieu:4202) |
| 3926-23 | 3926 | 39269099 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:3926 |
| 3926-24 | 3926 | 39269042 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:3926 |
| 3926-25 | 3926 | 39269055 | CAN_DONG_CO_CU (0 câu) | CAN_DONG_CO_CU (bieu:6307) |
| 3926-26 | 3926 | 39269082 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:3926 |
| 3926-27 | 3926 | 39269091 | CHUA_DU_DU_KIEN (CHONG_NHOM_4_SO, mức 0, 3 câu) | Chồng nhóm 4 số (bieu:3923, bieu:3926) |
| 3926-28 | 3926 | 39269092 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:3926 |
| 3926-29 | 3926 | 39269093 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:3926 |
| 4016-7 | 4016 | 40161090 | CHUA_DU_DU_KIEN (RE_NHANH, mức 6, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:401610 |
| 4016-8 | 4016 | 40169500 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:40169 |
| 4016-12 | 4016 | 40169999 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-13 | 4016 | 40169390 | CHUA_DU_DU_KIEN (RE_NHANH, mức 6, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:401693 |
| 4016-14 | 4016 | 40169959 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-15 | 4016 | 40169959 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-16 | 4016 | 40169916 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-18 | 4016 | 40169912 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-23 | 4016 | 40169999 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-24 | 4016 | 40169310 | CHUA_DU_DU_KIEN (RE_NHANH, mức 6, 3 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:401699 |
| 4016-25 | 4016 | 40169952 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-26 | 4016 | 40169918 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-27 | 4016 | 40169913 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 4016-28 | 4016 | 40169919 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:40169 |
| 8516-T8 | 8516 | 85161011 | CAN_DONG_CO_CU (0 câu) | CAN_DONG_CO_CU (bieu:8205) |
| 8516-T30 | 8516 | 85167100 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T31 | 8516 | 85167200 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T32 | 8516 | 85167910 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T33 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T34 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T35 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T36 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T37 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T38 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T39 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T40 | 8516 | 85167990 | CHUA_DU_DU_KIEN (CHUA_RO_CUA_NHOM, mức 0, 3 câu) | Chưa rõ cửa nhóm 4 số (bieu:8479, bieu:8543, bieu:8509) |
| 8516-T41 | 8516 | 85167990 | CHUA_DU_DU_KIEN (CHUA_RO_CUA_NHOM, mức 0, 3 câu) | Cần sửa ở máy tìm (timTruoc top 10 thiếu 8516) |
| 8516-T42 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T43 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T44 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T45 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T46 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 3 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T47 | 8516 | 85167990 | CHUA_DU_DU_KIEN (CHONG_NHOM_4_SO, mức 0, 3 câu) | Chồng nhóm 4 số (bieu:8419, bieu:8516) |
| 8516-T48 | 8516 | 85167990 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 2 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:8516 |
| 8516-T51 | 8516 | 85169090 | CHUA_DU_DU_KIEN (RE_NHANH, mức 6, 1 câu) | Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại bieu:851690 |
| 9405-A16 | 9405 | 94055090 | CHUA_DU_DU_KIEN (RE_NHANH, mức 4, 1 câu) | Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại bieu:9405 |

## 6. Cần sửa ở máy tìm (`lib/tim-truoc.js`)

- `lib/tim-truoc.js` với `HS_TIM_TRUOC=do-thi` và `HS_TIM_CGCT=1` vốn đã trả tối đa **10** ứng viên trong `tomTat.nhom` + `mucRong`. Nâng `maxUngVien` từ `6` lên `10` trong `scripts/di-bang/di-bang.mjs` (không sửa `lib/`) đã khôi phục ngay **4/5** ca thiếu `8516` ở V1.4 (`8516-T34, 8516-T35, 8516-T42, 8516-T44`).
- Còn **1** ca vẫn thiếu nhóm vàng trong top 10 của `lib/tim-truoc.js` (cần QT giao thẻ riêng sửa máy tìm):
  - **`8516-T41`** (kỳ vọng nhóm `8516`, mô tả: "Thiết bị điện khử trùng bình sữa / đồ dùng trước bảo quản dùng trong gia đình") — top trong kho: `[3924, 8543, 8421, 8537, 8424, 8419, 8517, 3922, 8536]`.

## 7. Phát hiện dữ liệu cần QT giao sửa ở kho `doc-mot-lan` / `nguyen-tu`

- **14 nhóm 4 số tách điều kiện bổ nghĩa bắt buộc cùng một câu sang nhiều `ve >= 1` khác trục** (khiến công thức `HOAC_CUA_VA` hiểu nhầm thành phép HOẶC; vd `8302` mở nhầm nhóm kim loại cho phụ kiện nhựa vì `ve=2` chức năng đồ nội thất trả `CO` dù `ve=1` kim loại cơ bản trả `KHONG`, `8302:8203` ghi `gir:2:a#1` ở `ve=3`, `8418` `ve=2` nguồn điện và `8479` `ve=2` chức năng riêng biệt tự mở nhóm trên mọi thiết bị điện): `4810, 4820, 5605, 7114, 8301, 8302, 8407, 8408, 8418, 8438, 8453, 8479, 8482, 8486`. Ở V1.5, máy đi bảng đã chặn cấu trúc (gộp về điều kiện VÀ khi các vế đơn lẻ khác trục là chuỗi con của nhau hoặc tách từ cùng một tên nhóm không có dấu `;`, không dùng mã cứng) nhưng nên chuẩn hóa lại `ve` ngay trong `data/ho-so-ma/doc-mot-lan/`.
- **Điều kiện `hs:bieu:85164010:8101` (`85.jsonl`):** chưa tách phần tử nguyên tử trong `data/ho-so-ma/lop-di-bang/nguyen-tu.jsonl` giữa "nối ống cấp hơi nước từ bên ngoài" và "từ hệ thống nồi hơi công nghiệp" (bảng vàng `8516-T26b` trỏ tới `hs:bieu:85164010:8102` chưa tồn tại trong `85.jsonl`). Ở V1.5, cổng bằng chứng `kiemHopLeBangChung` đã chặn tổng quát việc tự suy diễn phạm vi chuyên dụng (`công nghiệp`, `y tế/phẫu thuật/nha khoa/thú y`, `phòng thí nghiệm`, `hàng không`) khi đầu vào không nêu rõ, giúp bảo toàn `0/72` phép kiểm âm.

