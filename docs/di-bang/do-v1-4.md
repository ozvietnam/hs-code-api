# Báo cáo đo đi bảng V1.4 — Qua cửa nhận diện dương, ngắt mạch vế HOẶC, gộp phần tử và trần 3 câu lượt đầu (Thẻ M-83)

- **Ngày đo:** 2026-11-29
- **Phạm vi dữ liệu nạp:** 5 chương (`39, 40, 84, 85, 94`) từ `data/ho-so-ma/doc-mot-lan/`, `data/ho-so-ma/nguong/` và `data/ho-so-ma/lop-di-bang/` (kèm `nguyen-tu.jsonl` đã gộp ở `#2535`; chỉ đọc, không sửa `api/`, `lib/`, `data/`).
- **Bốn nâng cấp ở V1.4 (theo chỉ đạo QT tại `#2506`):**
  1. Qua cửa nhóm 4 số bằng **nhận diện dương** (Quy tắc 1): đúng 1 nhóm `CO` thì bỏ hết nhóm còn lại và soát loại trừ vế 0 + cạnh `THAM_CHIEU` trên riêng nhóm đó; từ 2 nhóm `CO` trở lên chỉ hỏi phép thử phân biệt (`CANH_TRANH.phepThu` hoặc loại trừ trỏ nhau); 0 nhóm `CO` hỏi tối đa 3 nhóm đứng đầu; `KHONG` ở cửa nhóm không cần bằng chứng nữa (giữ nguyên luật bằng chứng V1.2 bên trong nhóm).
  2. **Ngắt mạch vế HOẶC:** một vế `ve >= 1` đã `CO` thì không hỏi các vế HOẶC còn lại.
  3. **Điều kiện ghép (`phanTu`):** có 1 phần tử `KHONG` thì bỏ phần còn lại; nhiều phần tử chưa rõ của cùng điều kiện gộp thành đúng 1 câu.
  4. **Trần 3 câu lượt đầu:** gộp câu hỏi theo trục (`cau-khach.jsonl` kèm nhãn lựa chọn), xếp theo sức quyết định (số anh em chưa rõ phụ thuộc), cắt tối đa 3 câu lượt đầu và lưu phần dư vào `cauHoiLuotSau`.
- **Tập đo V1.4 (165 ca vàng duy nhất):** gồm toàn bộ **73 ca V1.3** (`4016-10`, `9405-A25`, toàn bộ **72 ca RE_NHANH**) hợp toàn bộ **71 ca đủ dữ kiện (`VE_DONG`)** và **22 ca `NGOAI_PHAM_VI`** từng "đúng ngay" ở V1.0.
- **Mô hình thực chạy (xác minh `actualModel`):**
  - `gemini-4-argon-high` -> mô hình thực chạy: **`gemini-4-argon-high`**

## 1. Kết quả tổng hợp theo 3 số đo QT — `gemini-4-argon-high`

- **Toàn tập đo (165 ca):** **dùng 165 lần thì 0 lần ra nhầm mã 8 số** (và **12** ca chấm `SAI` đều dừng hỏi lại lệch nhánh: 5 ca `timTruoc` thiếu nhóm vàng trong top 6, 5 ca `NGOAI_PHAM_VI` vào nhóm vật liệu rồi dừng hỏi lại, 2 ca lệch nhánh con; đúng ngay **6** · hỏi lại đúng tiền tố **147** · thời gian trung bình 23,8 giây mỗi ca).
- **Riêng tập 73 ca V1.3 (`4016-10`, `9405-A25` và 72 ca `RE_NHANH`):** **dùng 73 lần thì 0 lần ra mã sai** (phép kiểm âm 72 ca `RE_NHANH`: **0/72** ca lọt ra mã 8 số, đích: **0**).
- **Ca đủ dữ kiện (`VE_DONG`):** chốt được **5/71** ca (bị hỏi lại: **59**, sai dừng lệch nhánh: **7**, ra nhầm mã 8 số: **0**). Riêng nhóm **44 ca `VE_DONG` từng "đúng ngay" ở V1.0**: chốt được **3/44** ca (bị hỏi lại: **36**, sai dừng lệch nhánh: **5**).
- **Câu hỏi lượt đầu trên 73 ca dừng của tập 73 ca V1.3 (đối chiếu V1.3):** tổng **165** câu (trung bình **2,26** câu mỗi ca, lớn nhất **3** câu, đích không quá 3), trong đó **90** câu là **câu cần thật (`CAN_THAT`)** — so với V1.3 là **758** câu với chỉ **6** câu cần thật (mức dừng 73 ca: cửa nhóm mức 0 = **14** · mức 4 số = **50** · mức 6 số = **9**; so với V1.3 kẹt 69/73 ở mức 0).

### 1.1. Bảng 3 số đo tách theo từng nhóm vàng

| Nhóm vàng | Dùng (lần) | Ra mã sai | Đủ dữ kiện chốt được / tổng | RE_NHANH lọt mã 8 / tổng | Ca dừng (mức 0 / 4 / 6) | Tổng câu lượt đầu (TB · lớn nhất) | Câu cần thật (`CAN_THAT`) |
|---|---:|---:|---:|---:|---|---|---:|
| 39.26 | 36 | **1** | 1/13 | 0/16 | 34 (18 / 16 / 0) | 80 (2,35 · max 3) | **1** |
| 40.16 | 33 | **2** | 2/18 | 0/12 | 31 (2 / 23 / 6) | 39 (1,26 · max 3) | **8** |
| 85.16 | 59 | **7** | 2/39 | 0/16 | 57 (17 / 33 / 7) | 139 (2,44 · max 3) | **37** |
| 94.05 | 37 | **2** | 0/1 | 0/28 | 37 (10 / 27 / 0) | 96 (2,59 · max 3) | **44** |
| **Tổng** | **165** | **12** | **5/71** | **0/72** | **159 (47 / 99 / 13)** | **354 (2,23 · max 3)** | **90** |

## 2. Đối chiếu ca QT làm tay: `9405-A6` ("đèn hiên và cổng nhà")

- **V1.3:** ứng viên `[8517, 8537, 8471, 9405, 8539, 8536]`, kẹt ở cửa nhóm mức 0, hỏi **52** câu (0 câu cần thật).
- **V1.4:** ứng viên `[8517, 8537, 8471, 9405, 8539, 8536]`, kết quả **CHUA_DU_DU_KIEN (RE_NHANH)**, chốt vào nhóm **`9405`** (mức **4**, đường đi `bieu:9405`), lượt đầu **3** câu (câu cần thật: **2/3**; lượt sau: **1** câu).
  1. `truc:bieu:9405:kieuDen` [CAN_THAT]: Với "Đèn (luminaires) và bộ đèn kể cả đèn pha và đèn rọi và bộ phận của chúng", hàng hóa thuộc trường hợp nào: Bộ đèn chùm; đèn trần; đèn tường / Đèn bàn; đèn giường; đèn cây / Dâ…
  2. `truc:bieu:9405:nguonNangLuong` [CAN_THAT]: Với "Đèn (luminaires) và bộ đèn kể cả đèn pha và đèn rọi và bộ phận của chúng", hàng hóa thuộc trường hợp nào: điện / không hoạt động bằng điện (hay loại khác)?
  3. `truc:bieu:9405:loaiDoiTuong9405` [NHANH_NGOAI_KY_VONG]: Với "Đèn (luminaires) và bộ đèn kể cả đèn pha và đèn rọi và bộ phận của chúng", hàng hóa thuộc trường hợp nào: Đèn (luminaires) và bộ đèn / biển hiệu được chiếu sáng, biển đề tên …

## 3. Chi tiết mọi ca ra mã sai (12 ca)

| Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do / đường đi |
|---|---|---|---|---|---|
| 4016-24 | 4016 | 40169310 | Hỏi lại mức 6 (RE_NHANH, 3 câu lượt đầu + 2 lượt sau) | **nguoi_tra_loi_sai** | Dừng sai nhánh (401699), không thuộc tiền tố 40169310 |
| 8516-T34 | 8516 | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 2 lượt sau) | **may_di_bang_sai** | Dừng sai nhánh (CHONG_NHOM_4_SO), không thuộc tiền tố 85167990 |
| 8516-T35 | 8516 | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 1 lượt sau) | **may_di_bang_sai** | Dừng sai nhánh (CHONG_NHOM_4_SO), không thuộc tiền tố 85167990 |
| 8516-T40 | 8516 | 85167990 | Hỏi lại mức 4 (CHONG_LAP, 3 câu lượt đầu + 2 lượt sau) | **nguoi_tra_loi_sai** | Dừng sai nhánh (8479), không thuộc tiền tố 85167990 |
| 8516-T41 | 8516 | 85167990 | Hỏi lại mức 0 (CHUA_RO_CUA_NHOM, 3 câu lượt đầu) | **may_di_bang_sai** | Dừng sai nhánh (CHUA_RO_CUA_NHOM), không thuộc tiền tố 85167990 |
| 8516-T42 | 8516 | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 1 lượt sau) | **may_di_bang_sai** | Dừng sai nhánh (CHONG_NHOM_4_SO), không thuộc tiền tố 85167990 |
| 8516-T44 | 8516 | 85167990 | Hỏi lại mức 4 (CHONG_LAP, 3 câu lượt đầu + 2 lượt sau) | **may_di_bang_sai** | Dừng sai nhánh (8479), không thuộc tiền tố 85167990 |
| 3926-X1 | 3926 | NGOAI_PHAM_VI (Phần XVI) | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | **nguoi_tra_loi_sai** | Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 3926 (CHUA_DU_DU_KIEN 3926) |
| 4016-32 | 4016 | NGOAI_PHAM_VI (Chương 65) | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | **du_lieu_bang_sai** | Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 4016 (CHUA_DU_DU_KIEN 4016) |
| 8516-X5 | 8516 | NGOAI_PHAM_VI (84.19) | Hỏi lại mức 4 (CHONG_LAP, 3 câu lượt đầu + 2 lượt sau) | **nguoi_tra_loi_sai** | Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 8479 (CHUA_DU_DU_KIEN 8479) |
| 9405-N6 | 9405 | NGOAI_PHAM_VI (90.18) | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | **nguoi_tra_loi_sai** | Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 9405 (CHUA_DU_DU_KIEN 9405) |
| 9405-N8 | 9405 | NGOAI_PHAM_VI (95.03) | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 1 lượt sau) | **nguoi_tra_loi_sai** | Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm 9405 (CHUA_DU_DU_KIEN 9405) |

## 4. Các ca đủ dữ kiện (`VE_DONG`) chưa chốt ngay được mã (66/71 ca)

**Xác nhận điểm nghi trước khi đo của QT (phân bổ gốc từ vết JSON):**
- **Gốc 1 — Luật bằng chứng câu nhánh V1.2 (`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC`) giữ nguyên theo yêu cầu V1.4 kết hợp `doBangAnhEm` đòi loại âm hết anh em:** **45/66** ca đã vào đúng nhóm 4 số nhưng bị kẹt `RE_NHANH` bên trong nhóm (trong đó **29** ca đã có ít nhất một nhánh con trả lời `CO` kèm bằng chứng nguyên văn, như `8516-T19` máy sấy tóc có `bieu:85163 = CO`, `3926-2` miếng đệm vai có `bieu:392620 = CO`, `4016-3` thảm nhà tắm có `401691:8102 = CO`, nhưng các phân nhóm anh em bị đổi `KHONG -> KHONG_RO` vì tên hàng cụ thể không trùng chuỗi con nguyên văn của `tap`/`trich`).
- **Gốc 2 — `CAN_CHUONG_NGOAI_KHO` (ứng viên ngoài 5 chương xếp cao hơn nhóm vàng trong `timTruoc`):** **8** ca.
- **Gốc 3 — `CHONG_NHOM_4_SO` (hai nhóm 4 số cùng nhận diện `CO`):** **7** ca.
- **Gốc 4 — `lib/tim-truoc.js` không kéo nhóm vàng vào top 6 ứng viên:** **5** ca (`8516-T34, 8516-T35, 8516-T41, 8516-T42, 8516-T44`).
- **Gốc khác (lệch nhánh con hoặc thiếu dữ kiện trên câu nhánh):** **1** ca.

| Mã ca | Nhóm | V1.0 đúng? | Kỳ vọng 8 số | Máy trả V1.4 | Đường đi & câu hỏi đầu tiên (gốc) |
|---|---|---|---|---|---|
| 4016-10 | 4016 | chưa | 40169930 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 3926-1 | 3926 | chưa | 39262010 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 1 câu lượt đầu) | cửa [9403, 3926, 3924, 3920, 8544] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Xe đạp ba bánh, xe đẩy, xe… |
| 3926-2 | 3926 | có | 39262020 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | bieu:3926 / Với "Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác…", hàng hóa thuộc trường hợp nào: trong vă… |
| 3926-7 | 3926 | có | 39263000 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 1 câu lượt đầu) | cửa [3926, 9403, 9402] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Bộ phận và phụ kiện của xe có động cơ … |
| 3926-14 | 3926 | có | 39269053 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 2 câu lượt đầu) | cửa [8544, 4010, 3926, 8479, 3920] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Vải dệt thoi khổ hẹp, trừ … |
| 3926-19 | 3926 | có | 39269093 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 1 câu lượt đầu) | cửa [3926, 3923, 8421] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Hòm, vali, xắc đựng đồ nữ trang, cặp t… |
| 3926-23 | 3926 | chưa | 39269099 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | bieu:3926 / Với "Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác…", hàng hóa thuộc trường hợp nào: hàng may… |
| 3926-24 | 3926 | chưa | 39269042 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | bieu:3926 / Với "Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác…", hàng hóa thuộc trường hợp nào: hàng may… |
| 3926-25 | 3926 | chưa | 39269055 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 3 câu lượt đầu + … | cửa [8477, 3926] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các mặt hàng đã hoàn thiện khác, kể cả mẫu c… |
| 3926-26 | 3926 | có | 39269082 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | bieu:3926 / Với "Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác…", hàng hóa thuộc trường hợp nào: hàng may… |
| 3926-27 | 3926 | chưa | 39269091 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 1 lượ… | cửa [3923, 3904, 3926, 3920, 8421, 3919] / Sản phẩm có thuộc bất kỳ mục nào trong toàn bộ danh mục loại trừ (a)–(z) của Chú giải … |
| 3926-28 | 3926 | có | 39269092 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | bieu:3926 / Với "Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác…", hàng hóa thuộc trường hợp nào: hàng may… |
| 3926-29 | 3926 | chưa | 39269093 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 1 lượt sau) | bieu:3926 / Với "Các sản phẩm khác bằng plastic và các sản phẩm bằng các vật liệu khác…", hàng hóa thuộc trường hợp nào: hàng may… |
| 4016-3 | 4016 | chưa | 40169110 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tẩy / miếng đệm; vòng đệm; miếng chèn khác / đệm chống va cho tàu thuyền… |
| 4016-7 | 4016 | chưa | 40161090 | Hỏi lại mức 6 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:401610 / Với "Từ cao su xốp", hàng hóa thuộc trường hợp nào: cho các sản phẩm may mặc; cho các đồ phụ trợ của q… |
| 4016-8 | 4016 | chưa | 40169500 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-12 | 4016 | chưa | 40169999 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-13 | 4016 | chưa | 40169390 | Hỏi lại mức 6 (RE_NHANH, 2 câu lượt đầu + 1 lượt sau) | bieu:4016 -> bieu:40169 -> bieu:401693 / Với "Miếng đệm, vòng đệm và các miếng chèn khác", hàng hóa thuộc trường hợp nào: miếng đ… |
| 4016-14 | 4016 | chưa | 40169959 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-15 | 4016 | chưa | 40169959 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-16 | 4016 | chưa | 40169916 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-18 | 4016 | chưa | 40169912 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-23 | 4016 | chưa | 40169999 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-24 | 4016 | chưa | 40169310 | Hỏi lại mức 6 (RE_NHANH, 3 câu lượt đầu + 2 lượt sau) | bieu:4016 -> bieu:40169 -> bieu:401699 / Hàng hóa thuộc trường hợp nào: xe thuộc Chương 87 — Xe trừ phương tiện (Chương 87) / dù … |
| 4016-25 | 4016 | có | 40169952 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-26 | 4016 | chưa | 40169918 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-27 | 4016 | chưa | 40169913 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 4016-28 | 4016 | chưa | 40169919 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu) | bieu:4016 -> bieu:40169 / Hàng hóa thuộc trường hợp nào: tấm phủ sàn; tấm, đệm trải sàn (mat) / tẩy / miếng đệm; vòng đệm; miếng … |
| 8516-T5 | 8516 | có | 85161030 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện làm nóng không gian và làm nóng đất / d… |
| 8516-T8 | 8516 | chưa | 85161011 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 1 câu lượt đầu) | cửa [8421, 8424, 8516, 8509, 8544, 8418] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Dụng cụ cầm tay (kể … |
| 8516-T9 | 8516 | có | 85162100 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: đun nước nóng tức thời; đun nước nóng có dự trữ; đun… |
| 8516-T10 | 8516 | có | 85162900 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 2 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: đun nước nóng tức thời; đun nước nóng có dự trữ; đun… |
| 8516-T11 | 8516 | có | 85162900 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 1 câu lượt đầu) | cửa [8525, 8536, 8504, 8414, 8516, 8436] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Dụng cụ và thiết bị … |
| 8516-T12 | 8516 | có | 85162900 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 2 câu lượt đầu) | cửa [8516, 8415, 8414, 8543, 8419, 8479] / Nếu là bộ phận rời, bộ phận đó có tự bản thân đã được chi tiết ở một nhóm riêng của Ch… |
| 8516-T13 | 8516 | có | 85162900 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: đun nước nóng tức thời; đun nước nóng có dự trữ; đun… |
| 8516-T14 | 8516 | có | 85162900 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T15 | 8516 | có | 85162900 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 2 câu lượt đầu) | cửa [8414, 8543, 8419, 8516, 8415, 8479] / Nếu là bộ phận rời, bộ phận đó có tự bản thân đã được chi tiết ở một nhóm riêng của Ch… |
| 8516-T16 | 8516 | chưa | 85162900 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 2 câu lượt đầu) | cửa [8501, 8414, 8415, 8479, 8516, 8543] / Bộ phận có tự thân là mặt hàng chi tiết ở nhóm riêng Chương 84/85 (Chú giải 2(a)), khu… |
| 8516-T19 | 8516 | có | 85163100 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T20 | 8516 | có | 85163200 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T21 | 8516 | có | 85163200 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T22 | 8516 | có | 85163300 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 2 câu lượt đầu) | cửa [8516, 8421, 8543, 8418, 8504, 8419] / Nếu là bộ phận rời, bộ phận đó có tự bản thân đã được chi tiết ở một nhóm riêng của Ch… |
| 8516-T23 | 8516 | có | 85163200 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 6 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T26a | 8516 | có | 85164090 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T28 | 8516 | có | 85166090 | Hỏi lại mức 4 (RE_NHANH, 1 câu lượt đầu + 4 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: các loại điện trở đốt nóng bằng điện: Điện cực than … |
| 8516-T30 | 8516 | có | 85167100 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T31 | 8516 | có | 85167200 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu) | cửa [8514, 8421, 8419, 8516, 8417, 8438] / Nếu là bộ phận rời, bộ phận đó có tự bản thân đã được chi tiết ở một nhóm riêng của Ch… |
| 8516-T32 | 8516 | có | 85167910 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 6 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T33 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T34 | 8516 | có | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 2 lượ… | cửa [8421, 8438, 8543, 8509, 8420, 8479] / Máy có phải là loại để chiết xuất hoặc chế biến dầu hoặc mỡ động vật, hoặc dầu hoặc ch… |
| 8516-T35 | 8516 | có | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 1 lượ… | cửa [8438, 8421, 8479, 8418, 8420, 8509] / Máy có xử lý thực phẩm/đồ uống bằng thay đổi nhiệt là chức năng chính (nấu, nướng, hầm… |
| 8516-T36 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 6 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T37 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 6 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T38 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 6 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T39 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T40 | 8516 | có | 85167990 | Hỏi lại mức 4 (CHONG_LAP, 3 câu lượt đầu + 2 lượt sau) | bieu:8479 / Cần xác định rõ hàng thuộc nhánh "- Máy dùng cho các công trình công cộng, công trình xây dựng hoặc các mục đích tươn… |
| 8516-T41 | 8516 | chưa | 85167990 | Hỏi lại mức 0 (CHUA_RO_CUA_NHOM, 3 câu lượt đầu) | cửa [3924, 8543, 8421, 8537, 8424, 8419] / Sản phẩm có được làm bằng plastic (theo định nghĩa tại Chú giải 1 Chương 39) không? |
| 8516-T42 | 8516 | có | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 1 lượ… | cửa [8421, 8543, 8418, 8414, 8479, 8509] / Để phân biệt giữa "Tủ lạnh, tủ kết đông (1) và thiết bị làm lạnh hoặc kết đông khác, l… |
| 8516-T43 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T44 | 8516 | có | 85167990 | Hỏi lại mức 4 (CHONG_LAP, 3 câu lượt đầu + 2 lượt sau) | bieu:8479 / Cần xác định rõ hàng thuộc nhánh "- Máy dùng cho các công trình công cộng, công trình xây dựng hoặc các mục đích tươn… |
| 8516-T45 | 8516 | có | 85167990 | Hỏi lại mức 0 (CAN_CHUONG_NGOAI_KHO, 2 câu lượt đầu) | cửa [8419, 8516, 8432, 8514, 8509] / Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Giá, khung, phụ kiện và cá… |
| 8516-T46 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 3 câu lượt đầu + 5 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: dụng cụ điện đun nước nóng tức thời hoặc đun nước nó… |
| 8516-T47 | 8516 | có | 85167990 | Hỏi lại mức 0 (CHONG_NHOM_4_SO, 3 câu lượt đầu + 7 lượ… | cửa [8421, 8419, 8543, 8516, 8501, 8504] / Để phân biệt giữa "Thiết bị cho phòng thí nghiệm hoặc máy, thiết bị, gia nhiệt bằng đi… |
| 8516-T48 | 8516 | có | 85167990 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 2 lượt sau) | bieu:8516 / Với "Dụng cụ điện đun nước nóng", hàng hóa thuộc trường hợp nào: đun nước nóng tức thời; đun nước nóng có dự trữ; đun… |
| 8516-T51 | 8516 | có | 85169090 | Hỏi lại mức 6 (RE_NHANH, 1 câu lượt đầu) | bieu:8516 -> bieu:851690 / Với "Bộ phận", hàng hóa thuộc trường hợp nào: hàng hóa thuộc phân nhóm 8516.33: Máy sấy làm… (8516.33)… |
| 9405-A16 | 9405 | chưa | 94055090 | Hỏi lại mức 4 (RE_NHANH, 2 câu lượt đầu + 1 lượt sau) | bieu:9405 / Với "Đèn (luminaires) và bộ đèn kể cả đèn pha và đèn rọi và bộ phận của chúng", hàng hóa thuộc trường hợp nào: Bộ đèn… |
