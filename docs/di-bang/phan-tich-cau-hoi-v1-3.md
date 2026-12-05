# Phân tích câu hỏi của 73 vết V1.3 (`docs/di-bang/phan-tich-cau-hoi-v1-3.md`)

- **Nguồn dữ liệu (0 lượt gọi thêm mô hình):** toàn bộ **73 vết JSON** đã đo sạch của V1.3 (`gemini-4-argon-high`, PR `#2539` @ `7fb81695c` trên dữ liệu M-84b `#2535` @ `7c0679645`).
- **Tổng số câu hỏi V1.3 định hỏi khách ở lượt đầu:** **758 câu** trên **73 ca** (trung bình **10,4 câu** mỗi ca). Mọi câu hỏi đều được gán đúng 1 loại duy nhất; kiểm tổng 6 loại = **758 / 758 câu** (khớp tuyệt đối).
- **Ghi chú quy tắc gán nhãn ưu tiên (từ gốc nguyên nhân):** `CAN_THAT` -> `TACH_PHAN_TU` (phần tử thứ 2 trở đi của cùng 1 điều kiện cha hoặc phần tử của điều kiện loại trừ vế 0 bị tách rời) -> `UNG_VIEN_SAI` (câu thuộc nhóm 4 số ứng viên không đúng, chưa loại được ở cửa 4 số) -> `LOAI_TRU_XA` (câu loại trừ trên chính nhóm đúng nhưng bản chất hàng rõ ràng không liên quan) -> `DA_CO_TRONG_MO_TA` (câu trên nhánh hợp lệ mà mô tả đã nêu dữ kiện nhưng bị cổng bằng chứng đổi sang `KHONG_RO`) -> `KHAC` (nêu rõ từng nhóm nguyên nhân bên dưới).

## 1. Bảng đếm theo 6 loại và theo từng nhóm vàng

| Nhóm vàng | Số ca | Tổng câu V1.3 (TB) | `CAN_THAT` | `UNG_VIEN_SAI` | `LOAI_TRU_XA` | `DA_CO_TRONG_MO_TA` | `TACH_PHAN_TU` | `KHAC` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 39.26 | 16 | 130 (8,1) | 1 | 75 | 11 | 19 | 15 | 9 |
| 40.16 | 13 | 124 (9,5) | 0 | 71 | 0 | 0 | 52 | 1 |
| 85.16 | 16 | 105 (6,6) | 1 | 97 | 2 | 1 | 4 | 0 |
| 94.05 | 28 | 399 (14,3) | 4 | 280 | 5 | 7 | 30 | 73 |
| **Tổng 4 nhóm** | **73** | **758 (10,4)** | **6** | **523** | **18** | **27** | **101** | **83** |

### Phân rã chi tiết bên trong các loại lớn (để thấy đúng đòn bẩy sửa V1.4)

| Loại chính | Nhóm nguyên nhân con | Số câu | Giải thích gốc kỹ thuật |
|---|---|---:|---|
| `UNG_VIEN_SAI` | `UV_SAI_FLIP_KHONG` | 262 | Mô hình đã trả `KHONG` ở cửa 4 số ứng viên sai, nhưng khoá bằng chứng vế 1 trở lên đổi thành `KHONG_RO` khiến nhóm sai không bị loại |
| `UNG_VIEN_SAI` | `UV_SAI_RAW_KHONG_RO` | 137 | Mô hình trả `KHONG_RO` ở cửa 4 số ứng viên sai (thường do câu hỏi phụ thuộc vế trước hoặc điều kiện dài không chắc chắn) |
| `TACH_PHAN_TU` | `PHAN_TU_SINH_THEM` | 92 | Phần tử `#pt1`, `#pt2` sinh thêm từ cùng một điều kiện ghép đã có câu hỏi ở `#pt0` (1 điều kiện biến thành 2 đến 3 câu hỏi) |
| `KHAC` | `VE_OR_THUA_NHOM_DUNG_DA_CO` | 78 | **Vế OR thừa ở cửa nhóm đúng đã thoả `CO`:** nhóm đúng (`94.05`, `39.26`) đã có 1 vế cửa nhóm đạt `CO`, nhưng máy vẫn gom các vế OR `KHONG_RO` còn lại vào danh sách hỏi khách (`CO OR KHONG_RO = CO`) |
| `UNG_VIEN_SAI` | `UV_SAI_PT_DAU_BI_DOI_BC` | 72 | Phần tử `#pt0` đầu tiên của điều kiện ghép thuộc nhóm ứng viên sai: mô hình đã trả `KHONG` nhưng bị đổi `KHONG_RO` |
| `UNG_VIEN_SAI` | `UV_SAI_NGOAI_KHO` | 28 | Câu loại trừ sang chương chưa nạp đi kèm theo nhóm ứng viên sai (vì nhóm sai chưa bị loại nên kéo theo câu loại trừ của nó) |
| `DA_CO_TRONG_MO_TA` | `DA_CO_BI_DOI_BANG_CHUNG` | 26 | Trên nhánh đúng, mô tả đã nêu rõ vật liệu hoặc bản chất hàng (`Chụp đèn bằng vật liệu dệt`, `túi chườm đá`, `miếng bảo hộ thân thể`, `biển quảng cáo`), mô hình trả `KHONG` đúng nhưng bằng chứng không khớp chữ nên đổi thành `KHONG_RO` |
| `UNG_VIEN_SAI` | `UV_SAI_PT_DAU_KHONG_RO` | 24 | Phần tử `#pt0` đầu tiên của điều kiện ghép thuộc nhóm ứng viên sai: mô hình trả `KHONG_RO` |
| `LOAI_TRU_XA` | `LOAI_TRU_XA_NGOAI_KHO` | 18 | Câu loại trừ sang chương chưa nạp trên chính nhóm đúng nhưng bản chất hàng hoàn toàn khác (vít nhựa hỏi loại trừ vít sắt, nồi điện hỏi loại trừ nồi không điện, áo mưa nhựa hỏi loại trừ áo dệt) |
| `TACH_PHAN_TU` | `PHAN_TU_VE0_LOAI_TRU` | 9 | Điều kiện loại trừ vế 0 (ví dụ `4008:8103`, `4008:8104`, `4007:8103`) bị tách nguyên tử thành nhiều phần tử rời ở cửa nhóm |
| `CAN_THAT` | `RANH_GIOI_4SO_BANG_VANG` | 4 | Đúng câu hỏi ranh giới nhóm 4 số bảng vàng ghi là thiếu (`9405-A13`, `9405-A14` ranh giới `85.13`) |
| `KHAC` | `TRICH_NGAN_THIEU_CUA_NHOM` | 3 | Trích ngắn bảng vàng thiếu chữ xác định cửa nhóm đúng (`9405-A20` thiếu chữ "chiếu sáng", `9405-A25` thiếu chữ "đèn") |
| `CAN_THAT` | `TRUC_68_BANG_VANG` | 2 | Đúng câu hỏi phân tầng 6 số / 8 số mà bảng vàng ghi là thiếu (`8516-T24`, `3926-20`) |
| `KHAC` | `NGOAI_KHO_RANH_GIOI_GAN` | 1 | Loại trừ sang chương chưa nạp có ranh giới thật (`3926-10` "bìa bọc cặp hồ sơ" đối chiếu `42.02`) |
| `KHAC` | `CUA_NHOM_THIEU_TY_LE_CAU_TAO` | 1 | Câu cửa nhóm `4016:8101` hỏi "làm toàn bộ từ cao su" cho ca `4016-21` ("búa có đầu bằng cao su") |
| `DA_CO_TRONG_MO_TA` | `DA_CO_CAU_MENU_NHIEU_VE` | 1 | Ca `8516-T4` ("Nồi đun nước nóng bằng điện cực dùng điện") bị hỏi lại câu menu gộp nhiều vế `8516:8101` |

## 2. Số câu `CAN_THAT` trung bình mỗi ca (sàn tối thiểu một máy tốt phải hỏi)

- Cần phân biệt rành mạch hai con số khi đọc kết quả V1.3:
  1. **Sàn lý tưởng theo bảng vàng (số câu `CAN_THAT` tối thiểu một máy tốt phải hỏi trên 73 ca):** tổng **140 câu** trên **73 ca**, trung bình **1,92 câu mỗi ca** (ca `VE_DONG` như `4016-10` cần **0 câu**; các ca `RE_NHANH` cần từ **1 đến 5 câu** tuỳ số trục dữ kiện bảng vàng ghi thiếu).
  2. **Số câu `CAN_THAT` mà máy V1.3 thực sự hỏi trúng ở lượt đầu:** chỉ có **6 câu** trong tổng **758 câu** (trung bình **0,08 câu mỗi ca**). Nguyên nhân trực tiếp: **69 trên 73 ca** (68 ca `RE_NHANH` cộng ca `4016-10`) dừng ngay ở cửa nhóm 4 số (`capDaChot = 0`) do không loại được nhóm ứng viên sai, nên máy chưa đi xuống được tầng 6 số và 8 số nơi chứa câu `CAN_THAT`.

| Nhóm vàng | Số ca | Số ca dừng ở mức 0 (chưa vào nhóm) | Tổng câu `CAN_THAT` theo bảng vàng (TB mỗi ca) | Số câu `CAN_THAT` V1.3 thực sự hỏi trúng lượt đầu |
|---|---:|---:|---:|---:|
| 39.26 | 16 | 14 | 21 (1,31) | 1 |
| 40.16 | 13 | 13 | 16 (1,23) | 0 |
| 85.16 | 16 | 15 | 27 (1,69) | 1 |
| 94.05 | 28 | 27 | 76 (2,71) | 4 |
| **Tổng** | **73** | **69** | **140 (1,92)** | **6** |

### Đối chiếu ca chuẩn QT đã làm tay: `"Bóng đèn LED 9W"`

- **Mô tả hàng:** `"Bóng đèn LED 9W"` (nhóm `85.39`, phân nhóm `8539.52` — bóng đèn đi-ốt phát quang LED).
- **Cách đếm `CAN_THAT` theo chuẩn QT:** mô tả đã xác định đủ cửa nhóm `85.39` (bóng đèn), phân nhóm `8539.52` (bóng đèn LED, không phải mô-đun LED `8539.51`). Từ `8539.52` xuống 8 số chỉ còn đúng 1 trục phân dòng: có đầu đèn ren xoáy (`8539.52.10`) hay loại khác (`8539.52.90`). Do đó số câu `CAN_THAT` tối thiểu đúng bằng **1 câu**.
- **Điều kiện đối chiếu trong kho `doc-mot-lan/85/dieu-kien.jsonl`:** `hs:bieu:853952:8101` ("- - Bóng đèn đi-ốt phát quang (LED):"); `hs:bieu:85395210:8101` ("- - - Loại đầu đèn ren xoáy").
- Áp cùng thước đo đó lên 73 ca V1.3: những ca như `8516-T24` (*"Bàn là điện dùng trong gia đình hoặc tiệm may"*) cũng chỉ có đúng **1** câu `CAN_THAT` (`hs:bieu:85164010:8101`), và máy V1.3 khi qua được cửa nhóm đã hỏi đúng 1 câu duy nhất đó.

## 3. Ba vết đầy đủ cho mỗi loại lớn

### 3.1. Loại `UNG_VIEN_SAI` (tổng 523 câu trên 73 vết — trình bày 3 vết tiêu biểu)

#### Vết `9405-A6` — Nhóm vàng 94.05 (48 câu `UNG_VIEN_SAI` trên tổng 52 câu hỏi)

- **Mô tả hàng:** đèn hiên và cổng nhà
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 9405.41.40, 9405.42.60, 9405.49.60 · Dữ kiện quyết định bảng vàng: lắp tường/trần không; điện; LED; quang điện — máy hỏi: `94051:8101` (sàn `CAN_THAT` bảng vàng: **4 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[8517, 8537, 8471, 9405, 8539, 8536]` · còn lại: `[bieu:8517, bieu:8537, bieu:8471, bieu:9405]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8517:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bộ điện thoại, thiết bị truyền/nhận tiếng nói, hình ảnh hoặc dữ liệu qua mạng hữu tuyến/k… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8517: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `hs:bieu:8537:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có dạng bảng, panel, giá đỡ, bàn, tủ, hộp hoặc đế đỡ dùng để lắp thiết bị điện không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 3 | `hs:bieu:8537:8202` | KHONG_RO | Bảng/panel/tủ có được lắp sẵn từ hai thiết bị trở lên thuộc nhóm 85.35 hoặc 85.36 không (kể cả có gắn thêm dụ… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình trả KHONG_RO nên chưa loại được nhóm 8537 |
| 4 | `hs:bieu:8537:8203` | KHONG_RO | Cụm bảng/panel/tủ đó được dùng để điều khiển điện hay phân phối điện? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình trả KHONG_RO nên chưa loại được nhóm 8537 |
| 5 | `hs:bieu:8537:8212` | KHONG_RO | Hàng hóa có thuộc các trường hợp bị loại trừ khỏi Phần XVI theo Chú giải 1 Phần XVI (như bộ phận công dụng ch… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình trả KHONG_RO nên chưa loại được nhóm 8537 |
| 6 | `hs:bieu:8537:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là thiết bị điều khiển số (như bảng điều khiển số CNC, bảng chuyển mạch lập trình hoặc bộ đi… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 7 | `hs:bieu:8471:8240` | KHONG_RO | Máy có chỉ hoạt động theo những chương trình cố định, không thể thay đổi bởi người sử dụng (ngay cả khi người… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 8 | `hs:bieu:8471:8245` | KHONG -> KHONG_RO (đổi BC) | Dạng hàng của mặt hàng có phải là máy xử lý dữ liệu tự động hoàn chỉnh (một khối hoặc dạng hệ thống; không ph… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 9 | `hs:bieu:8471:8246` | KHONG_RO | Máy xử lý dữ liệu tự động có khả năng lưu trữ chương trình xử lý hoặc các chương trình và ít nhất lưu trữ các… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 10 | `hs:bieu:8471:8247` | KHONG_RO | Máy có khả năng lập/cài đặt chương trình tự do tùy theo yêu cầu của người sử dụng (không bị khóa trong chương… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 11 | `hs:bieu:8471:8248` | KHONG_RO | Máy có khả năng thực hiện các phép tính số học tùy theo yêu cầu của người sử dụng không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 12 | `hs:bieu:8471:8249` | KHONG_RO | Máy có khả năng thực hiện một chương trình xử lý đòi hỏi tự biến đổi quy trình thực hiện bằng các quyết định … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 13 | `ngoai_kho:hs:bieu:8471:8203` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 14 | `ngoai_kho:hs:bieu:8471:8204` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 15 | `ngoai_kho:hs:bieu:8471:8207` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 16 | `ngoai_kho:hs:bieu:8471:8208` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 17 | `ngoai_kho:hs:bieu:8471:8209` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 18 | `ngoai_kho:hs:bieu:8471:8218` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 19 | `ngoai_kho:hs:bieu:8471:8222` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8471 |
| 20 | `hs:bieu:8539:8101` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn dây tóc, bóng đèn phóng điện, đèn pha gắn kín, bóng đèn tia cực tím hoặc bóng đèn t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 21 | `hs:bieu:8539:8102` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn hồ quang phát sáng bằng hồ quang duy trì giữa hai điện cực không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 22 | `hs:bieu:8539:8103` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải nguồn sáng đi-ốt phát quang (LED) — gồm mô-đun LED hoặc bóng đèn LED có phần tử cấp/điều khi… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 23 | `hs:bieu:8539:8104` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bộ phận chỉ dùng hoặc chủ yếu dùng cho các loại bóng đèn hoặc nguồn sáng thuộc nhóm 85.39 kh… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 24 | `hs:bieu:8471:8250` | KHONG -> KHONG_RO (đổi BC) | Dạng hàng của mặt hàng có phải là khối chức năng của máy xử lý dữ liệu tự động xuất trình riêng rẽ (không phả… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 25 | `hs:bieu:8471:8251` | KHONG_RO | Khối chức năng xuất trình riêng rẽ có thực hiện chức năng xử lý dữ liệu không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 26 | `hs:bieu:8471:8252` | KHONG_RO | Khối chức năng có thuộc loại chỉ sử dụng hoặc chủ yếu sử dụng trong hệ thống xử lý dữ liệu tự động không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 27 | `hs:bieu:8471:8253` | KHONG_RO | Khối chức năng có khả năng kết nối với bộ xử lý trung tâm hoặc trực tiếp hoặc thông qua một hoặc nhiều khối c… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 28 | `hs:bieu:8471:8254` | KHONG_RO | Khối chức năng có khả năng tiếp nhận hoặc cung cấp dữ liệu theo định dạng (mã hoặc tín hiệu) mà hệ thống có t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 29 | `hs:bieu:8471:8255` | KHONG -> KHONG_RO (đổi BC) | Dạng hàng của mặt hàng có phải là khối chức năng thuộc diện ngoại lệ tại đoạn kết Chú giải 6(C) Chương 84 (bà… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 30 | `hs:bieu:8471:8256` | KHONG_RO | Thiết bị thuộc loại nào trong 3 loại luôn được xếp như khối chức năng nhóm 84.71 khi đáp ứng Chú giải 6(C)(ii… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 31 | `hs:bieu:8471:8257` | KHONG_RO | Bàn phím, thiết bị nhập tọa độ X-Y hoặc bộ (ổ) lưu trữ dạng đĩa có khả năng kết nối với bộ xử lý trung tâm ho… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 32 | `hs:bieu:8471:8258` | KHONG_RO | Bàn phím, thiết bị nhập tọa độ X-Y hoặc bộ (ổ) lưu trữ dạng đĩa có khả năng tiếp nhận hoặc cung cấp dữ liệu t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 33 | `hs:bieu:8471:8241` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy tính, máy kế toán hoặc máy tính tiền thuộc nhóm 84.70 không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 34 | `hs:bieu:8471:8242` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy chữ tự động hoặc máy soạn thảo/xử lý văn bản (nhóm 84.72) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 35 | `hs:bieu:8471:8244` | KHONG_RO | Hàng hóa thuộc Phần II (đầu đọc từ tính/quang học, máy truyền hoặc máy xử lý dữ liệu mã hóa) có đã được chi t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 36 | `hs:bieu:8471:8259` | KHONG -> KHONG_RO (đổi BC) | Loại máy thuộc Phần II nhóm 84.71 có phải là đầu đọc từ tính hoặc đầu đọc quang học (trình bày tách biệt; lưu… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 37 | `hs:bieu:8471:8283` | KHONG_RO | Đầu đọc từ tính hoặc đầu đọc quang học có ở dạng xuất trình tách biệt không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 38 | `hs:bieu:8471:8284` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy xử lý dữ liệu tự động hoặc khối chức năng/bộ phận của chúng mô tả ở Phần I (đáp ứng C… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 39 | `hs:bieu:8471:8285` | KHONG -> KHONG_RO (đổi BC) | Loại máy thuộc Phần II nhóm 84.71 có phải là máy truyền dữ liệu lên các phương tiện truyền dữ liệu dưới dạng … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 40 | `hs:bieu:8471:8286` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy xử lý dữ liệu tự động hoặc khối chức năng/bộ phận của chúng mô tả ở Phần I (đáp ứng C… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 41 | `hs:bieu:8471:8287` | KHONG_RO | Hàng hóa thuộc Phần II (đầu đọc từ tính/quang học, máy truyền hoặc máy xử lý dữ liệu mã hóa) có đã được chi t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 42 | `hs:bieu:8471:8288` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy tính, máy kế toán hoặc máy tính tiền thuộc nhóm 84.70 không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 43 | `hs:bieu:8471:8289` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy chữ tự động hoặc máy soạn thảo/xử lý văn bản (nhóm 84.72) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 44 | `hs:bieu:8471:8290` | KHONG -> KHONG_RO (đổi BC) | Loại máy thuộc Phần II nhóm 84.71 có phải là máy xử lý dữ liệu đã mã hóa và giải mã kết quả (lưu ý vẫn phải k… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 45 | `hs:bieu:8471:8291` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy xử lý dữ liệu tự động hoặc khối chức năng/bộ phận của chúng mô tả ở Phần I (đáp ứng C… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 46 | `hs:bieu:8471:8292` | KHONG_RO | Hàng hóa thuộc Phần II (đầu đọc từ tính/quang học, máy truyền hoặc máy xử lý dữ liệu mã hóa) có đã được chi t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình trả KHONG_RO nên chưa loại được nhóm 8471 |
| 47 | `hs:bieu:8471:8293` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy tính, máy kế toán hoặc máy tính tiền thuộc nhóm 84.70 không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 48 | `hs:bieu:8471:8294` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy chữ tự động hoặc máy soạn thảo/xử lý văn bản (nhóm 84.72) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8471: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 49 | `ngoai_kho:hs:bieu:9405:8209` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng sắt hoặc thép) để độ… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:9405:8209) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 50 | `hs:bieu:9405:8202` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là biển hiệu được chiếu sáng, biển đề tên được chiếu sáng hoặc các loại tương tự không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8202) |
| 51 | `hs:bieu:9405:8203` | KHONG_RO | Biển hiệu hoặc biển đề tên này có gắn nguồn sáng cố định thường xuyên không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8203) |
| 52 | `hs:bieu:9405:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bộ phận được thiết kế chỉ sử dụng hoặc chủ yếu sử dụng cho đèn, bộ đèn hoặc biển hiệu/biể… | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8204) |

#### Vết `3926-15` — Nhóm vàng 39.26 (20 câu `UNG_VIEN_SAI` trên tổng 21 câu hỏi)

- **Mô tả hàng:** Các cột trao đổi ion được nạp bằng polyme thuộc polyme trao đổi ion
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 39269059, 39269099 · Dữ kiện quyết định bảng vàng: có phải sản phẩm dùng cho công nghiệp không (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[3914, 8419, 8481, 3917, 8504, 3926]` · còn lại: `[bieu:3926]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:3917:8102` | KHONG -> KHONG_RO (đổi BC) | Đối tượng hàng hóa là ống, ống dẫn và ống vòi hay là phụ kiện dùng để ghép nối chúng? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `hs:bieu:3917:8103#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là sản phẩm rỗng nòng ở dạng bán thành phẩm hoặc thành phẩm không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 3917 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 3 | `hs:bieu:3917:8103#pt1` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có công dụng loại thường dùng để vận chuyển, dẫn hoặc phân phối khí hoặc chất lỏng không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:3917:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 4 | `hs:bieu:3917:8104` | KHONG_RO | Mặt cắt trong của ống thuộc hình dạng nào (phải là hình tròn, ô van, hình chữ nhật hoặc hình đa giác đều)? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình trả KHONG_RO nên chưa loại được nhóm 3917 |
| 5 | `hs:bieu:3917:8105` | KHONG_RO | Nếu ống có mặt cắt trong hình chữ nhật, tỷ lệ chiều dài trên chiều rộng mặt cắt trong là bao nhiêu lần (phải … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình trả KHONG_RO nên chưa loại được nhóm 3917 |
| 6 | `hs:bieu:3917:8113` | KHONG_RO | Sản phẩm rỗng nòng (trừ vỏ xúc xích và ống cuộn phẳng dẹt) có mặt cắt trong không phải hình tròn, ô van, chữ … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình trả KHONG_RO nên chưa loại được nhóm 3917 |
| 7 | `hs:bieu:3917:8106` | KHONG -> KHONG_RO (đổi BC) | Đối tượng hàng hóa có thuộc nhóm ống, ống dẫn và ống vòi (theo mở rộng của Chú giải 8 Chương 39) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 8 | `hs:bieu:3917:8107` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có thuộc kiểu vỏ xúc xích hoặc ống cuộn phẳng dẹt (lay-flat tubing) bằng plastic không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 9 | `hs:bieu:3917:8108` | KHONG -> KHONG_RO (đổi BC) | Đối tượng hàng hóa có phải là phụ kiện bằng plastic dùng để ghép nối ống, ống dẫn và ống vòi (ví dụ đoạn nối,… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3917: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 10 | `hs:bieu:8419:8209` | KHONG_RO | Hàng hóa là máy/thiết bị hoàn chỉnh (hoặc chưa hoàn chỉnh đã có đặc trưng cơ bản / ở dạng tháo rời theo Quy t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 11 | `hs:bieu:8419:8210` | KHONG -> KHONG_RO (đổi BC) | Chức năng chính của thiết bị là xử lý vật liệu (rắn, lỏng hoặc khí) bằng quá trình thay đổi nhiệt (làm nóng, … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 12 | `hs:bieu:8419:8211` | KHONG_RO | Thiết bị xử lý vật liệu bằng thay đổi nhiệt này là loại dùng trong công nghiệp/thương mại/phòng thí nghiệm (k… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 13 | `hs:bieu:8419:8212` | KHONG_RO | Thiết bị xử lý vật liệu bằng thay đổi nhiệt này được gia nhiệt bằng điện hay bằng nguồn nhiệt không dùng điện… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 14 | `hs:bieu:8419:8213` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là thiết bị đun nước nóng hoàn chỉnh hay chỉ là bộ phận tách rời? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 15 | `hs:bieu:8419:8214` | KHONG -> KHONG_RO (đổi BC) | Thiết bị có chức năng đun nước nóng nhanh (tức thời) hay đun nước nóng có dự trữ (bình chứa tích nhiệt) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 16 | `hs:bieu:8419:8215` | KHONG_RO | Thiết bị đun nước nóng nhanh hoặc có dự trữ này có hoàn toàn không dùng điện để gia nhiệt (kể cả năng lượng m… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 17 | `hs:bieu:8419:8216` | KHONG_RO | Thiết bị đun nước nóng không dùng điện này dùng trong gia đình hay ngoài gia đình (cả hai đều thuộc 84.19 ở b… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 18 | `hs:bieu:8419:8217` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là bộ phận tách rời của thiết bị thuộc nhóm 84.19 hay là thiết bị hoàn chỉnh? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 19 | `hs:bieu:8419:8218` | KHONG -> KHONG_RO (đổi BC) | Bộ phận này có được thiết kế để chỉ sử dụng hoặc chủ yếu sử dụng cho thiết bị thuộc nhóm 84.19 không (nếu dùn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 20 | `hs:bieu:8481:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là vòi, van hoặc thiết bị điều chỉnh lưu lượng/áp lực tương tự hoàn chỉnh (hoặc chưa hoàn chỉnh đã c… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8481: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 21 | `hs:bieu:8481:8202` | KHONG -> KHONG_RO (đổi BC) | Thiết bị (hoặc bộ phận dùng cho thiết bị) có được dùng trên hoặc trong đường ống, thân nồi hơi, bể chứa, bình… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8481: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |

#### Vết `8516-T26b` — Nhóm vàng 85.16 (17 câu `UNG_VIEN_SAI` trên tổng 17 câu hỏi)

- **Mô tả hàng:** Bàn là hơi nước dùng điện được thiết kế để nối với ống cấp hơi nước từ bên ngoài
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: theo nhánh · Dữ kiện quyết định bảng vàng: hs:bieu:85164010:8102 (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[8516, 3926, 8481, 8419, 8524, 8404]` · còn lại: `[bieu:8516, bieu:8481, bieu:8524]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:3926:8101` | KHONG_RO | Sản phẩm có được làm bằng plastic theo định nghĩa tại Chú giải 1 Chương 39 (vật liệu thuộc các nhóm 39.01 đến… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3926: mô hình trả KHONG_RO nên chưa loại được nhóm 3926 |
| 2 | `hs:bieu:3926:8102` | KHONG_RO | Sản phẩm có được làm bằng các vật liệu khác của các nhóm từ 39.01 đến 39.14 không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3926: mô hình trả KHONG_RO nên chưa loại được nhóm 3926 |
| 3 | `hs:bieu:8481:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là vòi, van hoặc thiết bị điều chỉnh lưu lượng/áp lực tương tự hoàn chỉnh (hoặc chưa hoàn chỉnh đã c… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8481: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 4 | `hs:bieu:8481:8202` | KHONG -> KHONG_RO (đổi BC) | Thiết bị (hoặc bộ phận dùng cho thiết bị) có được dùng trên hoặc trong đường ống, thân nồi hơi, bể chứa, bình… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8481: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 5 | `hs:bieu:8419:8210` | KHONG -> KHONG_RO (đổi BC) | Chức năng chính của thiết bị là xử lý vật liệu (rắn, lỏng hoặc khí) bằng quá trình thay đổi nhiệt (làm nóng, … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 6 | `hs:bieu:8419:8211` | KHONG_RO | Thiết bị xử lý vật liệu bằng thay đổi nhiệt này là loại dùng trong công nghiệp/thương mại/phòng thí nghiệm (k… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 7 | `hs:bieu:8419:8212` | KHONG_RO | Thiết bị xử lý vật liệu bằng thay đổi nhiệt này được gia nhiệt bằng điện hay bằng nguồn nhiệt không dùng điện… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 8 | `hs:bieu:8419:8213` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là thiết bị đun nước nóng hoàn chỉnh hay chỉ là bộ phận tách rời? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 9 | `hs:bieu:8419:8214` | KHONG -> KHONG_RO (đổi BC) | Thiết bị có chức năng đun nước nóng nhanh (tức thời) hay đun nước nóng có dự trữ (bình chứa tích nhiệt) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 10 | `hs:bieu:8419:8215` | KHONG -> KHONG_RO (đổi BC) | Thiết bị đun nước nóng nhanh hoặc có dự trữ này có hoàn toàn không dùng điện để gia nhiệt (kể cả năng lượng m… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 11 | `hs:bieu:8419:8216` | KHONG_RO | Thiết bị đun nước nóng không dùng điện này dùng trong gia đình hay ngoài gia đình (cả hai đều thuộc 84.19 ở b… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 12 | `hs:bieu:8419:8217` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là bộ phận tách rời của thiết bị thuộc nhóm 84.19 hay là thiết bị hoàn chỉnh? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 13 | `hs:bieu:8419:8218` | KHONG -> KHONG_RO (đổi BC) | Bộ phận này có được thiết kế để chỉ sử dụng hoặc chủ yếu sử dụng cho thiết bị thuộc nhóm 84.19 không (nếu dùn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 14 | `hs:bieu:8524:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là mô-đun màn hình dẹt (dạng dẹt, cong, linh hoạt, gập hoặc co giãn; tối thiểu một màn hiển … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8524: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 15 | `hs:bieu:8404:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa nhập khẩu là thiết bị hoàn chỉnh (kể cả chưa hoàn chỉnh đã có đặc trưng cơ bản hoặc dạng tháo rời ch… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8404: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 16 | `hs:bieu:8404:8202` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là (hoặc là bộ phận chỉ dùng/chủ yếu dùng cho) thiết bị phụ trợ của nồi hơi thuộc nhóm 84.02 hoặc 84… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8404: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 17 | `ngoai_kho:hs:bieu:8524:8206` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Máy hiện sóng, máy phân tích phổ và các dụn… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8524 |

### 3.2. Loại `TACH_PHAN_TU` (tổng 101 câu trên 73 vết — trình bày 3 vết tiêu biểu)

#### Vết `4016-1` — Nhóm vàng 40.16 (7 câu `TACH_PHAN_TU` trên tổng 14 câu hỏi)

- **Mô tả hàng:** Các mặt hàng bằng cao su lưu hóa xốp (không phải cao su cứng)
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 40161010, 40161020, 40161090 · Dữ kiện quyết định bảng vàng: lót đệm may mặc? tấm ghép lát nền/ốp tường? (sàn `CAN_THAT` bảng vàng: **2 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[4016, 4008, 4015, 8544, 4007, 4014]` · còn lại: `[bieu:4016, bieu:4008, bieu:4015, bieu:8544, bieu:4007, bieu:4014]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8544:8201` | KHONG_RO | Hàng hóa là dây/cáp/vật dẫn điện có lớp cách điện (kể cả tráng men, mạ cách điện, đã hoặc chưa gắn đầu nối) h… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8544: mô hình trả KHONG_RO nên chưa loại được nhóm 8544 |
| 2 | `hs:bieu:4008:8102#pt0` | KHONG_RO | Hàng hóa có ở dạng tấm, tờ, dải hoặc khối hình học đều không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4008 chưa loại được ở cửa 4 số (mô hình trả KHONG_RO) |
| 3 | `hs:bieu:4008:8102#pt1` | KHONG_RO | Hàng hóa có ở mức chưa cắt hoặc mới chỉ cắt đơn giản thành hình chữ nhật (kể cả hình vuông), chưa cắt thành h… | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4008:8102 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 4 | `hs:bieu:4008:8103#pt0` | KHONG_RO | Tấm, tờ hoặc dải này có xác nhận là KHÔNG có mép cắt vát hoặc tạo gờ, góc làm tròn, đường biên có lỗ thủng ha… | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4008 chưa loại được ở cửa 4 số (mô hình trả KHONG_RO) |
| 5 | `hs:bieu:4008:8103#pt1` | KHONG_RO | Hàng hóa có xác nhận là KHÔNG bị cắt thành các dạng khác trừ hình chữ nhật (kể cả hình vuông) không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4008:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 6 | `hs:bieu:4008:8104#pt0` | KHONG_RO | Hàng hóa có phải là chỉ sợi hoàn toàn bằng cao su lưu hóa không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4008 chưa loại được ở cửa 4 số (mô hình trả KHONG_RO) |
| 7 | `hs:bieu:4008:8104#pt1` | KHONG_RO | Kích thước mặt cắt ngang của chỉ sợi cao su này có từ 5 mm trở xuống (không phải loại có kích thước mặt cắt n… | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4008:8104 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 8 | `hs:bieu:4014:8201#pt0` | KHONG_RO | Hàng hóa có phải là sản phẩm vệ sinh hoặc y tế (kể cả núm vú cao su) không? | `TACH_PHAN_TU` | Điều kiện loại trừ vế 0 (hs:bieu:4014:8201) bị tách nguyên tử thành nhiều phần tử hỏi rời |
| 9 | `hs:bieu:4015:8201#pt0` | KHONG_RO | Hàng hóa có phải là sản phẩm may mặc hoặc đồ phụ trợ may mặc (kể cả găng tay, găng hở ngón, găng bao tay) khô… | `TACH_PHAN_TU` | Điều kiện loại trừ vế 0 (hs:bieu:4015:8201) bị tách nguyên tử thành nhiều phần tử hỏi rời |
| 10 | `hs:bieu:4007:8102#pt0` | KHONG_RO | Hàng hóa có ở dạng chỉ sợi hoặc dây bện không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4007 chưa loại được ở cửa 4 số (mô hình trả KHONG_RO) |
| 11 | `hs:bieu:4007:8102#pt1` | KHONG_RO | Chỉ sợi hoặc dây bện này có làm bằng cao su lưu hóa không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4007:8102 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 12 | `hs:bieu:4007:8103#pt0` | KHONG_RO | Hàng hóa có phải là chỉ sợi hoàn toàn bằng cao su lưu hóa không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4007 chưa loại được ở cửa 4 số (mô hình trả KHONG_RO) |
| 13 | `hs:bieu:4007:8103#pt1` | KHONG_RO | Kích thước mặt cắt ngang bất kỳ của chỉ sợi có không vượt quá 5 mm (không trên 5 mm) không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4007:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 14 | `hs:bieu:4007:8104` | KHONG_RO | Xác nhận chỉ sợi hoặc dây bện cao su KHÔNG bọc, phủ hoặc kết hợp với vật liệu dệt (nếu có phủ vật liệu dệt sẽ… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 4007: mô hình trả KHONG_RO nên chưa loại được nhóm 4007 |

#### Vết `9405-A17` — Nhóm vàng 94.05 (6 câu `TACH_PHAN_TU` trên tổng 14 câu hỏi)

- **Mô tả hàng:** đèn pha rọi và đèn rọi
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 9405.11.91, 9405.19.91 · Dữ kiện quyết định bảng vàng: kiểu lắp; điện; LED; quang điện — máy hỏi: `94051:8101` (sàn `CAN_THAT` bảng vàng: **4 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[9405, 8539, 9403, 8543, 8512, 8531]` · còn lại: `[bieu:9405, bieu:8543, bieu:8512]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8539:8101` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn dây tóc, bóng đèn phóng điện, đèn pha gắn kín, bóng đèn tia cực tím hoặc bóng đèn t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `hs:bieu:8539:8102` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn hồ quang phát sáng bằng hồ quang duy trì giữa hai điện cực không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 3 | `hs:bieu:8539:8103` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải nguồn sáng đi-ốt phát quang (LED) — gồm mô-đun LED hoặc bóng đèn LED có phần tử cấp/điều khi… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 4 | `hs:bieu:8539:8104` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bộ phận chỉ dùng hoặc chủ yếu dùng cho các loại bóng đèn hoặc nguồn sáng thuộc nhóm 85.39 kh… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 5 | `hs:bieu:8543:8201#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy hoặc thiết bị điện không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 8543 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 6 | `hs:bieu:8543:8201#pt1` | KHONG_RO | Máy hoặc thiết bị điện này có chức năng riêng không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:8543:8201 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 7 | `hs:bieu:8543:8201#pt2` | KHONG_RO | Máy hoặc thiết bị này có chưa được chi tiết hoặc ghi ở nơi khác trong Chương 85 không? | `TACH_PHAN_TU` | Phần tử tách thứ 3 của cùng điều kiện ghép hs:bieu:8543:8201 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 8 | `hs:bieu:8512:8201#pt0` | KHONG_RO | Hàng hóa có phải là thiết bị chiếu sáng/tín hiệu điện (trừ nhóm 85.39), gạt nước, gạt hoặc chống tạo sương tu… | `TACH_PHAN_TU` | Điều kiện loại trừ vế 0 (hs:bieu:8512:8201) bị tách nguyên tử thành nhiều phần tử hỏi rời |
| 9 | `hs:bieu:8512:8201#pt1` | KHONG_RO | Thiết bị này có phải loại dùng cho xe đạp hoặc xe có động cơ không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:8512:8201 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 10 | `hs:bieu:8512:8202#pt0` | KHONG_RO | Hàng hóa có phải là thiết bị chiếu sáng/tín hiệu điện (trừ nhóm 85.39), gạt nước, gạt hoặc chống tạo sương tu… | `TACH_PHAN_TU` | Điều kiện loại trừ vế 0 (hs:bieu:8512:8202) bị tách nguyên tử thành nhiều phần tử hỏi rời |
| 11 | `hs:bieu:8512:8202#pt1` | KHONG_RO | Thiết bị này có phải loại dùng cho xe đạp hoặc xe có động cơ không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:8512:8202 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 12 | `hs:bieu:9405:8202` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là biển hiệu được chiếu sáng, biển đề tên được chiếu sáng hoặc các loại tương tự không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8202) |
| 13 | `hs:bieu:9405:8203` | KHONG_RO | Biển hiệu hoặc biển đề tên này có gắn nguồn sáng cố định thường xuyên không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8203) |
| 14 | `hs:bieu:9405:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bộ phận được thiết kế chỉ sử dụng hoặc chủ yếu sử dụng cho đèn, bộ đèn hoặc biển hiệu/biể… | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8204) |

#### Vết `3926-5` — Nhóm vàng 39.26 (4 câu `TACH_PHAN_TU` trên tổng 8 câu hỏi)

- **Mô tả hàng:** dây lưng, bằng plastic (nhựa)
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 39262090, 39262060 · Dữ kiện quyết định bảng vàng: là hàng may mặc hay đồ phụ trợ; có chống hoá chất/phóng xạ/cháy không (sàn `CAN_THAT` bảng vàng: **2 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[3926, 8544, 3920]` · còn lại: `[bieu:3926]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:3920:8102#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có ở dạng tấm, phiến, màng, lá, dải (trừ loại thuộc Chương 54) hoặc dạng khối hình học đều không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 3920 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 2 | `hs:bieu:3920:8102#pt1` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có ở mức chưa cắt hoặc chỉ được cắt thành hình chữ nhật (kể cả hình vuông) không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:3920:8102 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 3 | `hs:bieu:3920:8102#pt2` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có ở trạng thái chưa được gia công thêm (ngoài in hoặc gia công bề mặt) không? | `TACH_PHAN_TU` | Phần tử tách thứ 3 của cùng điều kiện ghép hs:bieu:3920:8102 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 4 | `hs:bieu:3920:8104` | KHONG_RO | Cấu trúc vật liệu plastic của sản phẩm có phải là loại không xốp (không chứa nhiều lỗ hở/kín rải rác trong kh… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3920: mô hình trả KHONG_RO nên chưa loại được nhóm 3920 |
| 5 | `hs:bieu:3920:8105` | KHONG_RO | Sản phẩm có chưa được gia cố, chưa gắn lớp mặt, chưa được bổ trợ hoặc chưa kết hợp tương tự với vật liệu khôn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 3920: mô hình trả KHONG_RO nên chưa loại được nhóm 3920 |
| 6 | `hs:bieu:3920:8103#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bột giấy tổng hợp tồn tại ở dạng các tấm không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 3920 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 7 | `hs:bieu:3920:8103#pt1` | KHONG -> KHONG_RO (đổi BC) | Các tấm này có làm từ các sợi nhỏ polyethylene hoặc polypropylene rời không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:3920:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 8 | `hs:bieu:3920:8103#pt2` | KHONG_RO | Các sợi này có chiều dài trung bình khoảng 1 mm không? | `TACH_PHAN_TU` | Phần tử tách thứ 3 của cùng điều kiện ghép hs:bieu:3920:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |

### 3.3. Loại `KHAC` (tổng 83 câu trên 73 vết — trình bày 3 vết tiêu biểu)

#### Vết `9405-A1` — Nhóm vàng 94.05 (3 câu `KHAC` trên tổng 16 câu hỏi)

- **Mô tả hàng:** đèn chùm
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 9405.50.90 · Dữ kiện quyết định bảng vàng: điện hay không; nếu điện: chỉ dùng LED (940511/940519); phòng mổ; đèn rọi; huỳnh quang — máy hỏi: `94051:8102` (sàn `CAN_THAT` bảng vàng: **3 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[9405, 8504, 8512, 8537, 8539, 8456]` · còn lại: `[bieu:9405, bieu:8537, bieu:8456]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8537:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có dạng bảng, panel, giá đỡ, bàn, tủ, hộp hoặc đế đỡ dùng để lắp thiết bị điện không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `hs:bieu:8537:8202` | KHONG_RO | Bảng/panel/tủ có được lắp sẵn từ hai thiết bị trở lên thuộc nhóm 85.35 hoặc 85.36 không (kể cả có gắn thêm dụ… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình trả KHONG_RO nên chưa loại được nhóm 8537 |
| 3 | `hs:bieu:8537:8203` | KHONG_RO | Cụm bảng/panel/tủ đó được dùng để điều khiển điện hay phân phối điện? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình trả KHONG_RO nên chưa loại được nhóm 8537 |
| 4 | `hs:bieu:8537:8212` | KHONG_RO | Hàng hóa có thuộc các trường hợp bị loại trừ khỏi Phần XVI theo Chú giải 1 Phần XVI (như bộ phận công dụng ch… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình trả KHONG_RO nên chưa loại được nhóm 8537 |
| 5 | `hs:bieu:8537:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là thiết bị điều khiển số (như bảng điều khiển số CNC, bảng chuyển mạch lập trình hoặc bộ đi… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8537: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 6 | `hs:bieu:8539:8101` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn dây tóc, bóng đèn phóng điện, đèn pha gắn kín, bóng đèn tia cực tím hoặc bóng đèn t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 7 | `hs:bieu:8539:8102` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn hồ quang phát sáng bằng hồ quang duy trì giữa hai điện cực không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 8 | `hs:bieu:8539:8103` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải nguồn sáng đi-ốt phát quang (LED) — gồm mô-đun LED hoặc bóng đèn LED có phần tử cấp/điều khi… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 9 | `hs:bieu:8539:8104` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bộ phận chỉ dùng hoặc chủ yếu dùng cho các loại bóng đèn hoặc nguồn sáng thuộc nhóm 85.39 kh… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 10 | `hs:bieu:9405:8202` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là biển hiệu được chiếu sáng, biển đề tên được chiếu sáng hoặc các loại tương tự không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8202) |
| 11 | `hs:bieu:9405:8203` | KHONG_RO | Biển hiệu hoặc biển đề tên này có gắn nguồn sáng cố định thường xuyên không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8203) |
| 12 | `hs:bieu:9405:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bộ phận được thiết kế chỉ sử dụng hoặc chủ yếu sử dụng cho đèn, bộ đèn hoặc biển hiệu/biể… | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8204) |
| 13 | `hs:bieu:8456:8201#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là máy công cụ không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 8456 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 14 | `hs:bieu:8456:8201#pt1` | KHONG_RO | Máy công cụ này có gia công vật liệu bằng cách bóc tách vật liệu không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:8456:8201 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 15 | `hs:bieu:8456:8202` | KHONG_RO | Máy công cụ sử dụng quy trình công nghệ nào trong 7 quy trình của nhóm 84.56 (laser/tia sáng khác/chùm phô-tô… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8456: mô hình trả KHONG_RO nên chưa loại được nhóm 8456 |
| 16 | `hs:bieu:8456:8203` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải máy cắt bằng tia nước hoặc tia hỗn hợp nước và chất mài mòn áp suất cao không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8456: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |

#### Vết `3926-10` — Nhóm vàng 39.26 (1 câu `KHAC` trên tổng 5 câu hỏi)

- **Mô tả hàng:** bìa bọc cặp hồ sơ, bìa bọc tài liệu, bọc vở và bìa bọc sổ ghi, bằng plastic (nhựa)
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 39261000, 39269049, 39269099 · Dữ kiện quyết định bảng vàng: có phải đồ dùng văn phòng/trường học không; "bảo vệ" ở 3926904 có gồm bảo vệ đồ vật không (sàn `CAN_THAT` bảng vàng: **2 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[8544, 3926, 8421]` · còn lại: `[bieu:8544, bieu:3926]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8544:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là dây/cáp/vật dẫn điện có lớp cách điện (kể cả tráng men, mạ cách điện, đã hoặc chưa gắn đầu nối) h… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8544: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `ngoai_kho:hs:bieu:3926:8121` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Hòm, vali, xắc đựng đồ nữ trang, cặp tài li… | `KHAC` | Loại trừ sang nhóm 42.02 (chương chưa nạp) có ranh giới gần với "bìa bọc cặp hồ sơ bằng plastic" |
| 3 | `hs:bieu:8421:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là máy hoặc thiết bị hoàn chỉnh (kể cả dạng chưa hoàn chỉnh có đặc trưng cơ bản hoặc dạng tháo rời),… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8421: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 4 | `hs:bieu:8421:8202` | KHONG -> KHONG_RO (đổi BC) | Máy hoặc thiết bị (hoặc máy gốc mà bộ phận chuyên dùng cho) thực hiện chức năng nào: ly tâm kể cả làm khô bằn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8421: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 5 | `ngoai_kho:hs:bieu:3926:8140` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Sổ đăng ký, sổ sách kế toán, vở ghi chép, s… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:3926:8140) sang nhóm/chương không liên quan bản chất hàng trong mô tả |

#### Vết `4016-21` — Nhóm vàng 40.16 (1 câu `KHAC` trên tổng 14 câu hỏi)

- **Mô tả hàng:** Búa có đầu bằng cao su lưu hóa không xốp (không phải cao su cứng)
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 40169959, 40169999 · Dữ kiện quyết định bảng vàng: mục đích kỹ thuật? (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[4016, 4008, 4015, 8544, 4014, 4007]` · còn lại: `[bieu:4016, bieu:4008, bieu:8544, bieu:4007]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:4016:8101` | KHONG_RO | Sản phẩm có được làm toàn bộ từ cao su (theo định nghĩa tại Chú giải 1 Chương 40) không? | `KHAC` | Mô tả "búa có đầu bằng cao su" không nêu thân búa nên cửa nhóm 40.16 hỏi lại có làm toàn bộ từ cao su kh… |
| 2 | `hs:bieu:8544:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là dây/cáp/vật dẫn điện có lớp cách điện (kể cả tráng men, mạ cách điện, đã hoặc chưa gắn đầu nối) h… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8544: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 3 | `hs:bieu:4008:8102#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có ở dạng tấm, tờ, dải hoặc khối hình học đều không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4008 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 4 | `hs:bieu:4008:8102#pt1` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có ở mức chưa cắt hoặc mới chỉ cắt đơn giản thành hình chữ nhật (kể cả hình vuông), chưa cắt thành h… | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4008:8102 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 5 | `hs:bieu:4008:8103#pt0` | KHONG_RO | Tấm, tờ hoặc dải này có xác nhận là KHÔNG có mép cắt vát hoặc tạo gờ, góc làm tròn, đường biên có lỗ thủng ha… | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4008 chưa loại được ở cửa 4 số (mô hình trả KHONG_RO) |
| 6 | `hs:bieu:4008:8103#pt1` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có xác nhận là KHÔNG bị cắt thành các dạng khác trừ hình chữ nhật (kể cả hình vuông) không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4008:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 7 | `hs:bieu:4008:8104#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là chỉ sợi hoàn toàn bằng cao su lưu hóa không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4008 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 8 | `hs:bieu:4008:8104#pt1` | KHONG_RO | Kích thước mặt cắt ngang của chỉ sợi cao su này có từ 5 mm trở xuống (không phải loại có kích thước mặt cắt n… | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4008:8104 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 9 | `hs:bieu:4007:8102#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có ở dạng chỉ sợi hoặc dây bện không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4007 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 10 | `hs:bieu:4007:8102#pt1` | KHONG_RO | Chỉ sợi hoặc dây bện này có làm bằng cao su lưu hóa không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4007:8102 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 11 | `hs:bieu:4007:8101` | KHONG_RO | Mặt hàng có làm hoàn toàn bằng cao su đã lưu hóa (kể cả cao su tổng hợp lưu hóa với tác nhân bất kỳ, không ph… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 4007: mô hình trả KHONG_RO nên chưa loại được nhóm 4007 |
| 12 | `hs:bieu:4007:8103#pt0` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là chỉ sợi hoàn toàn bằng cao su lưu hóa không? | `UNG_VIEN_SAI` | Phần tử đầu của nhóm ứng viên sai 4007 chưa loại được ở cửa 4 số (mô hình trả KHONG, bị đổi KHONG_RO) |
| 13 | `hs:bieu:4007:8103#pt1` | KHONG_RO | Kích thước mặt cắt ngang bất kỳ của chỉ sợi có không vượt quá 5 mm (không trên 5 mm) không? | `TACH_PHAN_TU` | Phần tử tách thứ 2 của cùng điều kiện ghép hs:bieu:4007:8103 (nhân thêm câu hỏi cho cùng 1 điều kiện) |
| 14 | `hs:bieu:4007:8104` | KHONG_RO | Xác nhận chỉ sợi hoặc dây bện cao su KHÔNG bọc, phủ hoặc kết hợp với vật liệu dệt (nếu có phủ vật liệu dệt sẽ… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 4007: mô hình trả KHONG_RO nên chưa loại được nhóm 4007 |

### 3.4. Loại `DA_CO_TRONG_MO_TA` (tổng 27 câu trên 73 vết — trình bày 3 vết tiêu biểu)

#### Vết `3926-16` — Nhóm vàng 39.26 (10 câu `DA_CO_TRONG_MO_TA` trên tổng 11 câu hỏi)

- **Mô tả hàng:** Các vật chứa bằng plastic được nạp carboxymethylcellulose (được sử dụng như các túi chườm nước đá)
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 39269039, 39269099 · Dữ kiện quyết định bảng vàng: có phải sản phẩm vệ sinh/y tế không (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `RE_NHANH` · mức chốt `4` (`3926`) · ứng viên 4 số: `[3926, 8544, 8419, 3920, 3925]` · còn lại: `[bieu:392610, bieu:392620, bieu:392630, bieu:392640]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:392610:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ dùng trong văn phòng không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 2 | `hs:bieu:392610:8102` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ dùng trong trường học không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 3 | `hs:bieu:392620:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là hàng may mặc bằng plastic (như áo mưa, quần áo bảo hộ từ tấm plastic) không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 4 | `hs:bieu:392620:8102` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ phụ trợ may mặc bằng plastic (kể cả găng tay, găng hở ngón và găng bao tay) không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 5 | `hs:bieu:392630:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là phụ kiện lắp đặt bằng plastic (không thuộc phụ kiện lắp cố định vào công trình xây dựng n… | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 6 | `hs:bieu:392630:8102` | KHONG -> KHONG_RO (đổi BC) | Phụ kiện lắp đặt đó có dùng để lắp vào đồ nội thất không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 7 | `hs:bieu:392630:8103` | KHONG -> KHONG_RO (đổi BC) | Phụ kiện lắp đặt đó có dùng để lắp trên thân xe (coachwork) không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 8 | `hs:bieu:392630:8104` | KHONG -> KHONG_RO (đổi BC) | Phụ kiện lắp đặt đó có dùng để lắp vào các loại tương tự đồ nội thất hoặc thân xe không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 9 | `hs:bieu:392640:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là tượng nhỏ bằng plastic không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 10 | `hs:bieu:392640:8102` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ trang trí khác (ngoài tượng nhỏ) bằng plastic không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 11 | `hs:bieu:3926:8102` | KHONG_RO | Sản phẩm có được làm bằng các vật liệu khác của các nhóm từ 39.01 đến 39.14 không? | `KHAC` | Nhóm đúng 3926 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:3926:8102) |

#### Vết `9405-A25` — Nhóm vàng 94.05 (3 câu `DA_CO_TRONG_MO_TA` trên tổng 10 câu hỏi)

- **Mô tả hàng:** khuyếch tán thạch cao tuyết hoa
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 9405.99.30, 9405.99.40, 9405.99.90 · Dữ kiện quyết định bảng vàng: đèn chủ (đèn dầu 9405.50.11/.19? đèn pha/rọi?) — máy hỏi: `94059930:8101`, `94059940:8101` (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[9405, 8421]` · còn lại: `[bieu:9405, bieu:8421]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:9405:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là đèn (luminaires) hoặc bộ đèn (kể cả đèn pha và đèn rọi) không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 2 | `ngoai_kho:hs:bieu:9405:8229` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng thủy tinh) để động c… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:9405:8229) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 3 | `hs:bieu:9405:8202` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là biển hiệu được chiếu sáng, biển đề tên được chiếu sáng hoặc các loại tương tự không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 4 | `hs:bieu:9405:8203` | KHONG_RO | Biển hiệu hoặc biển đề tên này có gắn nguồn sáng cố định thường xuyên không? | `KHAC` | Trích ngắn bảng vàng của 9405-A25 thiếu chữ xác định cửa nhóm 9405 (chưa đạt CO ở bất kỳ vế nào) |
| 5 | `hs:bieu:9405:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bộ phận được thiết kế chỉ sử dụng hoặc chủ yếu sử dụng cho đèn, bộ đèn hoặc biển hiệu/biể… | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 6 | `hs:bieu:8421:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là máy hoặc thiết bị hoàn chỉnh (kể cả dạng chưa hoàn chỉnh có đặc trưng cơ bản hoặc dạng tháo rời),… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8421: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 7 | `hs:bieu:8421:8202` | KHONG -> KHONG_RO (đổi BC) | Máy hoặc thiết bị (hoặc máy gốc mà bộ phận chuyên dùng cho) thực hiện chức năng nào: ly tâm kể cả làm khô bằn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8421: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 8 | `ngoai_kho:hs:bieu:8421:8223` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm làm bằng thạch cao hoặc bằng c… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8421 |
| 9 | `ngoai_kho:hs:bieu:8421:8225` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng thủy tinh) để động c… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8421 |
| 10 | `ngoai_kho:hs:bieu:8421:8243` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các sản phẩm khác bằng thủy tinh) để động c… | `UNG_VIEN_SAI` | Câu loại trừ sang chương chưa nạp đi theo nhóm ứng viên sai 8421 |

#### Vết `8516-T4` — Nhóm vàng 85.16 (1 câu `DA_CO_TRONG_MO_TA` trên tổng 9 câu hỏi)

- **Mô tả hàng:** Nồi đun nước nóng bằng điện cực dùng điện
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: theo nhánh · Dữ kiện quyết định bảng vàng: hs:bieu:8516101:8101, hs:bieu:85161030:8101 (sàn `CAN_THAT` bảng vàng: **2 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[8516, 8419, 8504, 8524, 8514, 8544]` · còn lại: `[bieu:8516, bieu:8419, bieu:8524, bieu:8544]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8516:8101` | KHONG_RO | Hàng hóa thuộc vế nào của nhóm 85.16: (1) đun nước nóng tức thời/dự trữ/nhúng; (2) làm nóng không gian/đất; (… | `DA_CO_TRONG_MO_TA` | Mô tả đã ghi "Nồi đun nước nóng bằng điện cực dùng điện" nhưng câu hỏi menu nhiều vế 8516:8101 vẫn trả K… |
| 2 | `hs:bieu:8419:8211` | KHONG_RO | Thiết bị xử lý vật liệu bằng thay đổi nhiệt này là loại dùng trong công nghiệp/thương mại/phòng thí nghiệm (k… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 3 | `hs:bieu:8419:8214` | KHONG_RO | Thiết bị có chức năng đun nước nóng nhanh (tức thời) hay đun nước nóng có dự trữ (bình chứa tích nhiệt) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 4 | `hs:bieu:8419:8215` | KHONG -> KHONG_RO (đổi BC) | Thiết bị đun nước nóng nhanh hoặc có dự trữ này có hoàn toàn không dùng điện để gia nhiệt (kể cả năng lượng m… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 5 | `hs:bieu:8419:8216` | KHONG_RO | Thiết bị đun nước nóng không dùng điện này dùng trong gia đình hay ngoài gia đình (cả hai đều thuộc 84.19 ở b… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 6 | `hs:bieu:8419:8217` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là bộ phận tách rời của thiết bị thuộc nhóm 84.19 hay là thiết bị hoàn chỉnh? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 7 | `hs:bieu:8419:8218` | KHONG_RO | Bộ phận này có được thiết kế để chỉ sử dụng hoặc chủ yếu sử dụng cho thiết bị thuộc nhóm 84.19 không (nếu dùn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình trả KHONG_RO nên chưa loại được nhóm 8419 |
| 8 | `hs:bieu:8524:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là mô-đun màn hình dẹt (dạng dẹt, cong, linh hoạt, gập hoặc co giãn; tối thiểu một màn hiển … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8524: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 9 | `hs:bieu:8544:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là dây/cáp/vật dẫn điện có lớp cách điện (kể cả tráng men, mạ cách điện, đã hoặc chưa gắn đầu nối) h… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8544: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |

### 3.5. Loại `LOAI_TRU_XA` (tổng 18 câu trên 73 vết — trình bày 3 vết tiêu biểu)

#### Vết `3926-6` — Nhóm vàng 39.26 (4 câu `LOAI_TRU_XA` trên tổng 5 câu hỏi)

- **Mô tả hàng:** Loại mũ trùm đầu bằng plastic có thể tháo rời vẫn được phân loại trong nhóm này nếu được đi kèm với áo mưa bằng plastic của mũ này
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 39262060, 39262090, Phần XII · Dữ kiện quyết định bảng vàng: có trình bày kèm áo mưa không; như ca áo mưa (sàn `CAN_THAT` bảng vàng: **2 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[3918, 8544, 3926]` · còn lại: `[bieu:3926]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `ngoai_kho:hs:bieu:3926:8124` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Áo khoác ngoài, áo choàng mặc khi đi xe (ca… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:3926:8124) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 2 | `ngoai_kho:hs:bieu:3926:8125` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Áo khoác ngoài, áo choàng mặc khi đi xe (ca… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:3926:8125) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 3 | `ngoai_kho:hs:bieu:3926:8126` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các loại mũ và các vật đội đầu khác, được l… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:3926:8126) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 4 | `ngoai_kho:hs:bieu:3926:8140` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Các dụng cụ có thể thay đổi được dùng cho c… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:3926:8140) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 5 | `hs:bieu:3926:8102` | KHONG_RO | Sản phẩm có được làm bằng các vật liệu khác của các nhóm từ 39.01 đến 39.14 không? | `KHAC` | Nhóm đúng 3926 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:3926:8102) |

#### Vết `8516-T29` — Nhóm vàng 85.16 (2 câu `LOAI_TRU_XA` trên tổng 13 câu hỏi)

- **Mô tả hàng:** Nồi nấu dùng điện trong gia đình
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: theo nhánh · Dữ kiện quyết định bảng vàng: hs:bieu:85166010:8101 (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[8421, 8536, 8419, 8422, 8516, 8514]` · còn lại: `[bieu:8516]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `ngoai_kho:hs:bieu:8516:8110` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Dụng cụ cầm tay (kể cả đầu nạm kim cương để… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:8516:8110) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 2 | `ngoai_kho:hs:bieu:8516:8112` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Dụng cụ cầm tay (kể cả đầu nạm kim cương để… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:8516:8112) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 3 | `hs:bieu:8421:8202` | KHONG -> KHONG_RO (đổi BC) | Máy hoặc thiết bị (hoặc máy gốc mà bộ phận chuyên dùng cho) thực hiện chức năng nào: ly tâm kể cả làm khô bằn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8421: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 4 | `hs:bieu:8419:8211` | KHONG -> KHONG_RO (đổi BC) | Thiết bị xử lý vật liệu bằng thay đổi nhiệt này là loại dùng trong công nghiệp/thương mại/phòng thí nghiệm (k… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 5 | `hs:bieu:8419:8213` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là thiết bị đun nước nóng hoàn chỉnh hay chỉ là bộ phận tách rời? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 6 | `hs:bieu:8419:8214` | KHONG -> KHONG_RO (đổi BC) | Thiết bị có chức năng đun nước nóng nhanh (tức thời) hay đun nước nóng có dự trữ (bình chứa tích nhiệt) không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 7 | `hs:bieu:8419:8215` | KHONG -> KHONG_RO (đổi BC) | Thiết bị đun nước nóng nhanh hoặc có dự trữ này có hoàn toàn không dùng điện để gia nhiệt (kể cả năng lượng m… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 8 | `hs:bieu:8419:8216` | KHONG -> KHONG_RO (đổi BC) | Thiết bị đun nước nóng không dùng điện này dùng trong gia đình hay ngoài gia đình (cả hai đều thuộc 84.19 ở b… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 9 | `hs:bieu:8419:8217` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là bộ phận tách rời của thiết bị thuộc nhóm 84.19 hay là thiết bị hoàn chỉnh? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 10 | `hs:bieu:8419:8218` | KHONG -> KHONG_RO (đổi BC) | Bộ phận này có được thiết kế để chỉ sử dụng hoặc chủ yếu sử dụng cho thiết bị thuộc nhóm 84.19 không (nếu dùn… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8419: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 11 | `hs:bieu:8422:8202` | KHONG -> KHONG_RO (đổi BC) | Máy thực hiện những chức năng nào trong số: rửa bát đĩa; làm sạch hoặc làm khô chai lọ/đồ chứa; rót, đóng kín… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8422: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 12 | `hs:bieu:8422:8203` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa là bộ phận rời của máy hay là máy/thiết bị hoàn chỉnh (hoặc chưa hoàn chỉnh có đặc trưng cơ bản)? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8422: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 13 | `hs:bieu:8422:8204` | KHONG -> KHONG_RO (đổi BC) | Bộ phận này có được thiết kế phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho máy móc/thiết bị thuộc nhóm 84.2… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8422: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |

#### Vết `9405-A24` — Nhóm vàng 94.05 (2 câu `LOAI_TRU_XA` trên tổng 3 câu hỏi)

- **Mô tả hàng:** Bộ phận nhỏ dạng hình trụ bằng thủy tinh dầy dùng cho đèn an toàn của thợ mỏ
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 9405.91.40, 9405.91.90 · Dữ kiện quyết định bảng vàng: trụ thủy tinh có phải «thông phong đèn» không — máy hỏi: `94059140:8101` (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[8524, 9405]` · còn lại: `[bieu:8524, bieu:9405]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8524:8201` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là mô-đun màn hình dẹt (dạng dẹt, cong, linh hoạt, gập hoặc co giãn; tối thiểu một màn hiển … | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8524: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `ngoai_kho:hs:bieu:9405:8229` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Bộ đồ ăn, đồ nhà bếp, đồ vệ sinh, đồ dùng v… | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:9405:8229) sang nhóm/chương không liên quan bản chất hàng trong mô tả |
| 3 | `ngoai_kho:hs:bieu:9405:8233` | ngoai_kho | Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (Hạt bi thủy tinh, thủy tinh giả ngọc trai, … | `LOAI_TRU_XA` | Điều kiện loại trừ (hs:bieu:9405:8233) sang nhóm/chương không liên quan bản chất hàng trong mô tả |

### 3.6. Loại `CAN_THAT` (tổng 6 câu trên 73 vết — trình bày 3 vết tiêu biểu)

#### Vết `9405-A13` — Nhóm vàng 94.05 (2 câu `CAN_THAT` trên tổng 9 câu hỏi)

- **Mô tả hàng:** đèn bão
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 9405.50.40, 85.13 · Dữ kiện quyết định bảng vàng: điện hay không; nguồn năng lượng riêng (85.13); đốt bằng dầu — máy hỏi: `940550:8101`, `94054:8101` (sàn `CAN_THAT` bảng vàng: **3 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `CHUA_RO_CUA_NHOM` · mức chốt `0` (`chưa chốt`) · ứng viên 4 số: `[9405, 8539, 8504, 8531, 8513, 8512]` · còn lại: `[bieu:9405]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:8539:8101` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn dây tóc, bóng đèn phóng điện, đèn pha gắn kín, bóng đèn tia cực tím hoặc bóng đèn t… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 2 | `hs:bieu:8539:8102` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bóng đèn hồ quang phát sáng bằng hồ quang duy trì giữa hai điện cực không? | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 3 | `hs:bieu:8539:8103` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải nguồn sáng đi-ốt phát quang (LED) — gồm mô-đun LED hoặc bóng đèn LED có phần tử cấp/điều khi… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 4 | `hs:bieu:8539:8104` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải bộ phận chỉ dùng hoặc chủ yếu dùng cho các loại bóng đèn hoặc nguồn sáng thuộc nhóm 85.39 kh… | `UNG_VIEN_SAI` | Câu của nhóm ứng viên sai 8539: mô hình đã trả KHONG nhưng cổng bằng chứng cửa 4 số đổi thành KHONG_RO |
| 5 | `hs:bieu:8513:8201#pt0` | KHONG_RO | Hàng hóa có phải là đèn điện xách tay không? | `CAN_THAT` | Khớp đúng ranh giới 4 số bảng vàng ghi thiếu (85.13 nguồn năng lượng riêng trong 9405-A13) |
| 6 | `hs:bieu:8513:8201#pt1` | KHONG_RO | Đèn này có được thiết kế để hoạt động bằng nguồn năng lượng riêng của nó (như pin khô, ắc qui, magneto) không? | `CAN_THAT` | Khớp đúng ranh giới 4 số bảng vàng ghi thiếu (85.13 nguồn năng lượng riêng trong 9405-A13) |
| 7 | `hs:bieu:9405:8202` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là biển hiệu được chiếu sáng, biển đề tên được chiếu sáng hoặc các loại tương tự không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8202) |
| 8 | `hs:bieu:9405:8203` | KHONG_RO | Biển hiệu hoặc biển đề tên này có gắn nguồn sáng cố định thường xuyên không? | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8203) |
| 9 | `hs:bieu:9405:8204` | KHONG -> KHONG_RO (đổi BC) | Hàng hóa có phải là bộ phận được thiết kế chỉ sử dụng hoặc chủ yếu sử dụng cho đèn, bộ đèn hoặc biển hiệu/biể… | `KHAC` | Nhóm đúng 9405 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:9405:8204) |

#### Vết `3926-20` — Nhóm vàng 39.26 (1 câu `CAN_THAT` trên tổng 11 câu hỏi)

- **Mô tả hàng:** miếng bảo hộ thân thể (protective cup), bằng plastic (nhựa)
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: 39262090, 39269049 · Dữ kiện quyết định bảng vàng: có phải đồ phụ trợ may mặc không; có phải dụng cụ bảo vệ không (sàn `CAN_THAT` bảng vàng: **2 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `RE_NHANH` · mức chốt `4` (`3926`) · ứng viên 4 số: `[3926, 3919]` · còn lại: `[bieu:392610, bieu:392620, bieu:392630, bieu:392640]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:392610:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ dùng trong văn phòng không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 2 | `hs:bieu:392610:8102` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ dùng trong trường học không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 3 | `hs:bieu:392620:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là hàng may mặc bằng plastic (như áo mưa, quần áo bảo hộ từ tấm plastic) không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 4 | `hs:bieu:392620:8102` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ phụ trợ may mặc bằng plastic (kể cả găng tay, găng hở ngón và găng bao tay) không? | `CAN_THAT` | Khớp đúng dữ kiện quyết định bảng vàng ghi thiếu (có phải đồ phụ trợ may mặc không; có phải dụng cụ bảo … |
| 5 | `hs:bieu:392630:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là phụ kiện lắp đặt bằng plastic (không thuộc phụ kiện lắp cố định vào công trình xây dựng n… | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 6 | `hs:bieu:392630:8102` | KHONG -> KHONG_RO (đổi BC) | Phụ kiện lắp đặt đó có dùng để lắp vào đồ nội thất không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 7 | `hs:bieu:392630:8103` | KHONG -> KHONG_RO (đổi BC) | Phụ kiện lắp đặt đó có dùng để lắp trên thân xe (coachwork) không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 8 | `hs:bieu:392630:8104` | KHONG -> KHONG_RO (đổi BC) | Phụ kiện lắp đặt đó có dùng để lắp vào các loại tương tự đồ nội thất hoặc thân xe không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 9 | `hs:bieu:392640:8101` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là tượng nhỏ bằng plastic không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 10 | `hs:bieu:392640:8102` | KHONG -> KHONG_RO (đổi BC) | Sản phẩm có phải là đồ trang trí khác (ngoài tượng nhỏ) bằng plastic không? | `DA_CO_TRONG_MO_TA` | Mô tả đã nêu rõ bản chất/vật liệu hàng, mô hình trả KHONG đúng nhưng cổng bằng chứng không khớp chữ nên … |
| 11 | `hs:bieu:3926:8102` | KHONG_RO | Sản phẩm có được làm bằng các vật liệu khác của các nhóm từ 39.01 đến 39.14 không? | `KHAC` | Nhóm đúng 3926 đã thoả một vế CO ở cửa nhóm nhưng máy vẫn gom hỏi vế OR còn lại (hs:bieu:3926:8102) |

#### Vết `8516-T24` — Nhóm vàng 85.16 (1 câu `CAN_THAT` trên tổng 1 câu hỏi)

- **Mô tả hàng:** Bàn là điện dùng trong gia đình hoặc tiệm may
- **Kỳ vọng bảng vàng:** `RE_NHANH` · Đích: theo nhánh · Dữ kiện quyết định bảng vàng: hs:bieu:85164010:8101 (sàn `CAN_THAT` bảng vàng: **1 câu**)
- **Kết quả V1.3:** `CHUA_DU_DU_KIEN` · lý do `RE_NHANH` · mức chốt `6` (`851640`) · ứng viên 4 số: `[8421, 8536, 8516, 8423, 8451, 8509]` · còn lại: `[bieu:85164010]`

| # | Mã câu hỏi | Trả lời gốc / đổi BC | Nội dung câu máy định hỏi khách | Loại gán | Lý do gán |
|---:|---|---|---|---|---|
| 1 | `hs:bieu:85164010:8101` | KHONG_RO | Bàn là điện có được thiết kế để sử dụng hơi nước cấp từ hệ thống nồi hơi công nghiệp không? | `CAN_THAT` | Khớp đúng dữ kiện quyết định bảng vàng ghi thiếu (hs:bieu:85164010:8101) |

## 4. Tóm tắt số đếm phục vụ QT giao thiết kế V1.4 (chưa sửa luật ở đợt này)

1. **Nguồn phình số câu lớn nhất — `UNG_VIEN_SAI` (523 trên 758 câu):** xảy ra vì khoá bằng chứng cửa 4 số đổi câu trả lời `KHONG` của mô hình thành `KHONG_RO` trên các nhóm ứng viên sai (`262` câu đơn + `72` câu phần tử đầu), giữ lại nhiều nhóm sai và làm **69 trên 73 ca** (68 ca `RE_NHANH` cộng ca `4016-10`) dừng ngay ở mức 0.
2. **Nguồn lớn thứ hai — `TACH_PHAN_TU` (101 trên 758 câu):** tách phần tử nguyên tử nhân một điều kiện ghép thành 2 đến 3 câu hỏi rời (`92` câu phần tử thứ 2 trở đi) và tách rời cả điều kiện loại trừ vế 0 (`9` câu).
3. **Nguồn lớn thứ ba — `KHAC` (83 trên 758 câu, trong đó `78` câu là vế OR thừa):** ngay trên chính nhóm đúng đã có một vế cửa nhóm trả lời `CO` (`94.05`, `39.26`), máy vẫn gom hỏi toàn bộ các vế OR `KHONG_RO` còn lại dù phép tuyển `CO OR KHONG_RO` đã chắc chắn đúng.
4. **Nguồn thứ tư và thứ năm — `DA_CO_TRONG_MO_TA` (27 câu) và `LOAI_TRU_XA` (18 câu):** xuất hiện khi máy đã vào trong nhóm đúng (ví dụ `3926-16`, `3926-20`, `9405-A28`) hoặc khi điều kiện loại trừ sang chương chưa nạp bắn ra dù bản chất vật liệu/công dụng đã khác hẳn.
5. **Mốc đích tham chiếu:** sàn `CAN_THAT` theo bảng vàng trên 73 ca là **1,92 câu mỗi ca**, tiệm cận đích tạm của CEO (không quá 3 câu và 0 ca sai).
