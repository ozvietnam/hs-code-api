# Mũi khoan kim cương: đọc phán quyết phân loại của Hải quan Mỹ (CROSS)

GĐ hs-code-api làm ngày 18/12/2026 theo yêu cầu CEO: tự tay đi trọn từng phán quyết, ghi lại từng bước và câu luật quyết định,
tìm điểm lõi, rồi mới đóng gói quy trình cho máy nhân bản (việc GPU đọc 120 nghìn phán quyết). Bản chạy thử máy đọc theo lời
nhắc `doc-phan-quyet@1` (PR #3182, việc GPU #100) được giữ làm mốc để so với quy trình rút ra ở đây.

Công cụ dùng tay: toàn văn phán quyết (rulings.cbp.gov), `lib/tri-thuc/goi-bac.js` (dòng 8 số Việt Nam + câu điều kiện),
`lib/tim-luat.js` (câu luật Việt Nam nhắc tới hàng), `lib/tri-thuc/ghim-toa-do.js` (chữ nguyên văn câu luật).

## Ba nguyên tắc CEO chốt (18/12/2026)

1. **Đi từ luật Việt Nam.** Phán quyết nước ngoài là nguồn DỮ KIỆN về hàng, không phải căn cứ. Câu hỏi phải đặt ra từ cây mã
   và câu luật Việt Nam (câu điều kiện dòng 8 số, chú giải loại trừ, chú giải chi tiết); đọc phán quyết là để tìm dữ kiện trả lời
   những câu đó. Kinh nghiệm rút ra cũng ghi theo luật Việt Nam (câu luật nào quyết định, dữ kiện nào trả lời).
2. **Ghi kho nhiều chiều.** Mỗi bản ghi nối theo mã (HS6, dòng 8 số Việt Nam), theo từng trường của khung (chất liệu, cấu tạo,
   chức năng, nguyên lý, nơi dùng…), theo câu luật Việt Nam đã dùng, theo nhóm dễ nhầm có căn cứ, và theo nghĩa.
3. **Cẩn thận từng văn bản một mới sinh ra tài sản.** Bản ghi nào trượt một cổng kiểm (câu trích không nguyên văn, mã Việt Nam
   ngoài cây, trả lời không dẫn dữ kiện, lộ thông tin) thì KHÔNG vào kho mà vào hàng đợi soát tay. Chạy lớn chỉ sau khi CEO duyệt
   mẫu; chạy theo từng lô nhóm ưu tiên ("Loại khác", hay dùng), soát mẫu từng lô.

## Ca 1. N366685 (30/11/2026): bàn là hơi nước mini, xuất xứ Trung Quốc → Mỹ 8516.40.4000

| Bước | Đọc được gì | Căn cứ |
|---|---|---|
| Dữ kiện (nguyên văn phán quyết) | "compact, corded electric steam irons used to smooth wrinkles from garments by applying a heated soleplate and steam" · "a 1,000-watt heating system" · "an 80 ± 5 mL water tank" · "a steam output of 13 ± 4 grams per minute" · "plastic housing, a ceramic-coated soleplate" | phán quyết |
| Nhóm 4 số | Bàn là điện có bình nước gắn liền vẫn là bàn là của nhóm 85.16 | `nhom:8516:ct:30#4` "Nhóm này cũng bao gồm các bàn là hơi mà được gắn với bộ phận chứa nước hoặc được thiết kế để nối với một ống hơi." |
| 6 số | 8516.40 bàn là điện | `bieu:851640` |
| 8 số Việt Nam | Hai dòng: 8516.40.10 "Loại được thiết kế sử dụng hơi nước từ hệ thống nồi hơi công nghiệp" và 8516.40.90 "Loại khác". Câu điều kiện của máy: "Bàn là điện có được thiết kế để sử dụng hơi nước cấp từ hệ thống nồi hơi công nghiệp không?" | `goiBac(851640)` |
| Trả lời điều kiện | KHÔNG: hơi sinh từ bình 80 mL gắn trong máy, công suất 1.000 W, dùng cho quần áo | dữ kiện "80 ± 5 mL water tank" |
| Kết luận Việt Nam | **8516.40.90** | |

**Điểm lõi ca 1.** Mã 10 số của Mỹ (8516.40.4000, "khác") KHÔNG trả lời được câu tách dòng của Việt Nam. Câu tách dòng Việt Nam
lại trả lời được bằng một dữ kiện có sẵn trong phán quyết (bình nước 80 mL). Vậy bản ghi phải giữ **dữ kiện nguyên tử kèm câu
nguyên văn**, rồi đem dữ kiện trả lời **câu điều kiện của cây Việt Nam**. Bản ghi chỉ có tóm tắt diễn giải (lời nhắc @1) thì mất
đúng dữ kiện quyết định.

## Ca 2. N363957 (2026): miếng bảo vệ đầu gối cho thợ lợp mái, xuất xứ Việt Nam → Mỹ 4016.99.6050

| Bước | Đọc được gì | Căn cứ |
|---|---|---|
| Dữ kiện | Ba lớp dán cố định: ngoài "5 mm thick molded layer of vulcanized styrene-butadiene rubber (SBR)" (lớp bám mái); giữa "12 mm molded ethylene vinyl acetate foam"; trong "18 mm polyurethane foam that is covered with a polyester fabric liner"; "two adjustable straps with clips"; "designed for superior traction on any type of roof" | phán quyết |
| Lý do của Mỹ | "composite article per General Rule of Interpretation (GRI) 3(b). The rubber outer traction layer provides the essential character." | phán quyết |
| Nhóm dễ nhầm, CÓ căn cứ Việt Nam | 95.06 (thiết bị bảo vệ cho thể thao): `nhom:9506:ct:17#1` — không áp vì dùng cho lao động lợp mái, không phải thể thao · 64.06 (bộ phận giày dép): `nhom:6406:ct:26#1` loại trừ "miếng đệm đầu gối và các sản phẩm bảo vệ khác" khỏi 64.06 · 61.14 / 62.11 trang phục có miếng lót: `nhom:6114:ct:7#1` — không áp, không phải trang phục | `tim-luat "bảo vệ đầu gối"` |
| 6 số | 4016.99 (không phải 4016.10 "từ cao su xốp"): lớp quyết định là cao su lưu hoá đúc, không xốp | dữ kiện + `bieu:401610#1` |
| 8 số Việt Nam | Dưới 4016.99: xe Chương 87, dù xoay, dải cao su, tấm ốp tường, dùng cho máy, lót đường ray, chịu lực xây dựng: đều KHÔNG · dưới "Loại khác": khăn trải bàn: KHÔNG | `goiBac(401699)`, `goiBac(bieu:4016999)` |
| Kết luận Việt Nam | **4016.99.99** | |

**Điểm lõi ca 2.**
- "Nhóm dễ nhầm" phải lấy từ **câu luật Việt Nam tìm được** (9506, 6406, 6114 đều có câu nhắc "đầu gối"), không để AI tự nghĩ.
- Hàng nhiều lớp cần ghi **từng lớp + vật liệu + lớp tạo đặc trưng cơ bản** (GRI 3(b)) thành dữ kiện riêng.
- Văn bản CROSS cũ hay **dính chữ** ("tractionon", "gluedtogether"). Kiểm nguyên văn phải bỏ qua khoảng trắng, nếu không câu trích đúng vẫn bị chấm trượt.

## Ca 3. N364169 (02/9/2026): tấm rửa cọ trang điểm bằng silicone, Trung Quốc → Mỹ 3924.90.5650

| Bước | Đọc được gì | Căn cứ |
|---|---|---|
| Dữ kiện | "made of 100％ silicone" · "measures approximately 100 centimeters in diameter" · "cleans cosmetic makeup brushes and is designed for home use" · "five suction cups" · "six different raised textures" | phán quyết |
| Silicone có là plastic không | Có: silicon thuộc 39.10; "plastic" là nguyên liệu các nhóm 39.01 đến 39.14 | `chuong:39:cg:1#1`, `chuong:39:cg:3:d#1` |
| Nhóm 4 số | 39.24 sản phẩm gia dụng, vệ sinh bằng plastic (phán quyết không nêu GRI, chỉ trích lời văn nhóm) | `bieu:3924` |
| 8 số Việt Nam | Dưới 3924.90: bô, miếng tạo dáng núm vú / phễu vắt sữa, bộ câu sữa: đều KHÔNG | `goiBac(392490)` |
| Kết luận Việt Nam | **3924.90.90** | |

**Điểm lõi ca 3.** Chuỗi suy luận "silicone → plastic → 39.24" nằm ở **chú giải chương Việt Nam**, không nằm trong phán quyết.
Bước cầu sang luật Việt Nam phải tìm thêm câu luật theo **chất liệu**, không chỉ theo tên hàng.

## Lời nhắc @1 (đang chạy GPU) thiếu gì

1. Không nối sang cây Việt Nam: không trả lời câu điều kiện dòng 8 số, nên không ra mã Việt Nam (ca 1, 2, 3 đều cần).
2. Dữ kiện là câu diễn giải, không nguyên tử, không kèm câu nguyên văn: mất dữ kiện quyết định (bình nước 80 mL, lớp cao su 5 mm).
3. "Nhóm dễ nhầm" AI tự nghĩ, không có căn cứ Việt Nam.
4. Khung trường tự đặt, chưa theo khung có sẵn của kho (`data/attribute-frames.json`: nguyên lý hoạt động, cấu thành, chức năng chính…; trường khai báo TT 39).
5. Kiểm nguyên văn chưa chịu được văn bản dính chữ.

## Quy trình nhân bản (đóng gói)

| Bước | Ai làm | Việc | Công cụ |
|---|---|---|---|
| 1. Làm sạch | máy, tất định | bỏ đầu thư, lời chào, khuôn mẫu cuối thư, thư điện tử | `scripts/phan-quyet/lap-vao-doc.mjs` |
| 2. Đọc dữ kiện, đi từ luật Việt Nam | AI | nhận sẵn câu điều kiện dòng 8 số Việt Nam dưới HS6 của phán quyết; tìm dữ kiện NGUYÊN TỬ trả lời các câu đó, theo khung trường của kho: `{truong, giaTri, nguyenVan}`; với hàng nhiều thành phần ghi từng thành phần và thành phần tạo đặc trưng cơ bản; lý do GRI nguyên văn | lời nhắc @2 |
| 3. Kiểm nguyên văn | máy, tất định | mọi `nguyenVan` phải có trong văn bản (bỏ qua khoảng trắng, dấu nháy) | `cham-doc-phan-quyet.mjs` |
| 4. Cầu sang luật Việt Nam | máy, tất định | từ HS6: các dòng 8 số Việt Nam + câu điều kiện; câu luật Việt Nam theo tên hàng VÀ theo chất liệu; câu thuộc nhóm khác = nhóm dễ nhầm có căn cứ | `scripts/phan-quyet/cau-luat-vn.mjs` |
| 5. Trả lời điều kiện Việt Nam | AI | mỗi câu điều kiện: có / không / chưa rõ, kèm dữ kiện làm bằng chứng; ra mã 8 số Việt Nam đề xuất hoặc "thiếu dữ kiện: …" | lời nhắc @2 phần 2 |
| 6. Ghi kho nhiều chiều | máy | CHỈ bản ghi qua đủ cổng kiểm; bản trượt vào hàng đợi soát tay. Nối theo mã (HS6, dòng Việt Nam), theo từng trường, theo câu luật Việt Nam, theo nhóm dễ nhầm, theo nghĩa | sau khi CEO duyệt mẫu |

Cổng chấm thêm cho @2: mã Việt Nam đề xuất phải nằm trong các dòng của bước 4; mỗi câu trả lời "có / không" phải dẫn ít nhất
một dữ kiện đã qua kiểm nguyên văn; nhóm dễ nhầm chỉ nhận mã có câu luật Việt Nam ở bước 4.

## Việc tiếp

1. Việc GPU #100 (lời nhắc @1, 200 văn bản) chạy làm mốc.
2. Dựng lời nhắc @2 + cổng chấm theo bảng trên, chạy cùng 200 văn bản, so @1 với @2 trên: tỉ lệ có mã Việt Nam, tỉ lệ câu trích đúng, số nhóm dễ nhầm có căn cứ.
3. CEO xem 20 bản ghi mẫu của bản tốt hơn trước khi đọc 120 nghìn văn bản.
