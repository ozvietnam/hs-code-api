# Kế hoạch củng cố móng v2: quản trị tri thức luật HS đa hướng

QT lập ngày 30/11/2026 theo yêu cầu CEO: đi hai hướng và đa hướng, các hướng bổ trợ nhau; với tri thức, dữ liệu, luật thì thêm một cách quản trị vẫn hơn dùng một cách; xây một lần, dùng được cho nhiều bài toán, nhất là HS code trước hàng tỷ sản phẩm.

Luật nền giữ nguyên: ADR-0004 (bậc 4 → 6 → 8), ADR-0005 (kho số hoá luật, LLM đọc và quyết định), ADR-0011 (máy chỉ kiểm trích có thật).

## 1. Vì sao cần v2 (bằng chứng một ca)

Ca móng tay giả, ghi ở [`mui-khoan/3926.md`](mui-khoan/3926.md):
- Kho luật đã có đủ 3 câu quyết định.
- Đường khách cũ không dùng 3 câu đó, nên dừng ở 6 số và hỏi khách câu lạc đề.
- Khi tìm theo tên trong chữ luật, rồi cho MiniMax 3.1 Flash đi từng bậc, kết quả ra 3926.90.99 và không phải hỏi khách câu nào.

Vậy móng đủ. Thứ thiếu là **cách quản trị và đưa tri thức ra**. Hiện chỉ có một cách: dồn gói 64 KB, hoặc đi bảng bằng máy.

## 2. Tài sản đã có (nâng cấp, không xây lại)

| Tài sản | Ở đâu |
|---|---|
| Luật nguyên văn, tách câu kèm toạ độ ký tự `tu..den` (M-31) | `data/luat-goc/`, `cau/` |
| Hiệu lực ngoài đời (`hieuLuc`) trên 21.478 nút biểu thuế; biểu theo phiên bản | `bieu.jsonl`, `data/versions/` |
| Cạnh loại trừ/chuyển hướng có điều kiện; cạnh nhắc tới / được nhắc | `nghia-canh/`, gói `phaiDoc` |
| Tóm tắt nút, tên khác theo mã, hồ sơ mã | `tom-tat/`, `doc-mot-lan/*/ten-khac.jsonl`, `data/ho-so-ma/` |
| Sổ vết và cổng ADR-0004; chỉ mục vector M-37 | `lib/so-vet`, `lib/cong-adr-0004.js`, `lib/chi-muc-luat.js` |
| **Mẫu để học: `oz-cortex`**, dự án content-factory đang dùng. Bốn lõi: ghim toạ độ, đồ thị hai trục thời gian, truy hồi kiểu hải mã (FTS5 + PageRank 0,85), củng cố ban đêm. Viết bằng Node 22, không thư viện ngoài. Chỉ học thiết kế, không phụ thuộc | Mac của CEO: `~/Documents/Claude/Projects/oz-cortex` |

Nghiên cứu ngoài, xem `oz-infra-codex/brain/ket-luan/thuc-the-hs-2026-11-30.md`:
- **HSGraphAgent** (ACL 2026): đồ thị chứa và loại trừ, LLM đi từ trên xuống. Tìm vector chững lại ở 6 số.
- **HippoRAG 2**: lan truyền PageRank từ thực thể.
- **Sleep-time compute**: củng cố tri thức lúc rảnh.
- **KAG**: lược đồ chặt cho miền chuyên môn.

## 3. Bảy hướng, bổ trợ và kiểm chéo nhau

| Hướng | Đi thế nào | Mạnh ở | Nguồn |
|---|---|---|---|
| **A. Tên → luật** (từ dưới lên) | Tìm cụm tên hàng (FTS5, khớp cụm) trên câu luật và tên thực thể | Hàng luật gọi đích danh. Cửa vào nhanh nhất | luật, thực thể |
| **B. Đi lần bậc** (từ trên xuống) | Chương → nhóm → phân nhóm → dòng. Mỗi bậc là một gói ≤ 8 KB các dòng cùng cấp; LLM chọn | Bậc 6–8 số. Đúng trình tự ADR-0004 | biểu, chú giải |
| **C. Liên tưởng đồ thị** | Lan PageRank từ hạt giống của A qua cạnh loại trừ, nhắc tới, chứa | Tìm nhóm cạnh tranh, câu loại trừ, chú giải bắt buộc đọc | cạnh luật |
| **D. Thời gian** | Lọc theo hiệu lực ở ngày khai; luật đổi thì đóng hạn mã đã chốt | Văn bản thay thế, biểu năm mới | `hieuLuc`, phiên bản |
| **E. Hiểu hàng** | Tra web nội bộ (SearXNG), `dinh_danh_hang`; trích nguồn, gắn nhãn BO_TRO | Hàng chỉ có tên thương mại hoặc model | web |
| **F. Tiền lệ, tờ khai** | TB-TCHQ, tờ khai đã thông quan | Chỉ để đối chiếu cuối và gợi ý tên cho thực thể. Không phải đáp án | tiền lệ |
| **G. Vector** (M-37) | Tìm theo nghĩa | Lối phụ ở cửa vào khi A không trúng. Không dùng ở 6–8 số | luật |

**Luật kiểm chéo:**
- **Chốt mã** khi đủ ba điều:
  - A và B gặp nhau;
  - C không còn câu loại trừ nào chưa xét;
  - mọi câu trích khớp toạ độ.
- **A và B lệch:** LLM đọc riêng các câu gây lệch, hoặc hỏi khách đúng câu luật đó.
- **F ngược kết luận:** soát lại bằng luật, không đổi mã theo F.
- **D báo văn bản đã hết hiệu lực:** mở lại mã đã chốt.

## 4. Thực thể: đơn vị để đối mặt hàng tỷ sản phẩm

Hàng tỷ mã hàng (SKU) không cần hàng tỷ lời giải. Luật chỉ phân biệt theo bản chất và đặc điểm. Vì vậy:

```
mã hàng / tên thương mại ──E──▶ thực thể ──A──▶ nút luật (mã đã chốt + căn cứ + điều kiện)
                                      ╰──B, C, D──▶ khi chưa chốt hoặc khi luật đổi
```

Bản ghi thực thể:

```
{ ten (nguyên văn luật), tenKhac [{ten, canCu|null, lop}], dinhNghia [câu tu..den],
  thuoc [{nut, cau, dieuKien}], loaiTru [{nut, cau}],
  chot {ma, cap, vet, moHinh, kiemCheo{A,B,khop}}, hieuLuc {validFrom, validUntil}, nap {ingestedAt, supersededAt} }
```

Ba luật cho thực thể:
- Không có câu luật thì không thành thực thể. Tên thị trường chỉ là tên khác, nhãn BO_TRO.
- Mã chỉ chốt tới bậc chưa cần thông số. Bậc sau ghi rõ còn thiếu dữ kiện gì.
- Mỗi điều kiện là một câu luật. Ví dụ "bằng plastic" (33.04 mục c) thì vào 39.26; vật liệu khác thì không.

## 5. Cấu trúc dữ liệu và chỗ đặt

- **Nguồn sự thật vẫn ở git** (`data/luat-goc`, `data/thuc-the/<chương>.jsonl`), dạng chữ, đọc được, có cổng kiểm.
- **Chỉ mục truy hồi do máy dựng lại được.** Tự xây trong hs-code-api, nạp từ `data/luat-goc` như sau:
  - câu luật thành `passages`, giữ nguyên `tu..den`, không chia đoạn lại;
  - nút biểu và thực thể thành `nodes`;
  - cạnh chứa, loại trừ, nhắc tới, định nghĩa thành `edges`, có `evidence_passage_id` và hai trục thời gian.
- **Lõi tự xây trong hs-code-api, học từ bốn lõi của `oz-cortex`.** Đặt ở `lib/tri-thuc/`, gồm bốn mô-đun:
  - `ghim-toa-do`: kiểm trích theo `id + tu..den`, che thông tin riêng trong vết;
  - `thoi-gian`: hai trục thời gian cho cạnh và thực thể;
  - `lien-tuong`: hạt giống FTS5 + PageRank;
  - `ngu-dem`: củng cố ban đêm.

  SQLite FTS5 có sẵn trong `node:sqlite` của Node 22 (ảnh `node:22-alpine` đang chạy), không thêm thư viện. Không phụ thuộc kho khác.
- **Viết lại cho đúng bài toán HS.**
  - Loại nút là các bậc luật và thực thể.
  - Đồ thị dựng sẵn một lần, không nạp toàn bộ lại mỗi lượt hỏi như `oz-cortex`, vì kho luật có hàng trăm nghìn câu.
  - Tìm theo cụm tên hàng, không tách lẻ từng từ.

## 6. Cổng MCP: ba công cụ, đều nâng cấp

1. **`tim_ma_hs` (hướng A, kèm E và G):**
   - Trả thực thể và câu luật nhắc tên.
   - Trúng thực thể đã chốt, còn hiệu lực, đúng điều kiện thì trả ngay mã kèm căn cứ.
   - Tờ khai chỉ làm gợi ý.
2. **`tra_cay_hs` (hướng B, kèm C):** mỗi bậc một gói ≤ 8 KB.
   - Dòng cùng cấp, tiếng Việt và tiếng Anh tách riêng.
   - Chú giải, WCO, SEN được xếp hạng bằng PageRank từ hạt giống.
   - Thay hẳn khối 64 KB.
3. **`kiem_vet` (hướng D và kiểm toạ độ):**
   - Kiểm trích theo `id + tu..den`.
   - Kiểm đã đọc đủ chú giải bắt buộc của bậc.
   - Kiểm đúng thứ tự 4 → 6 → 8.
   - Kiểm A và B khớp.
   - Kiểm hiệu lực ở ngày khai.

AI của khách và AI của mình (MiniMax 3.1 Flash, cho Zalo, /tro-ly, ERP) dùng đúng ba công cụ này.

## 7. Giai đoạn và cổng (mỗi giai đoạn đo bằng một ca đi trọn trước)

| GĐ | Việc | Cổng |
|---|---|---|
| 0 | Dựng `lib/tri-thuc/` (4 mô-đun) trong hs-code-api, học từ `oz-cortex` | Bài kiểm của `lib/tri-thuc` xanh; FTS5 chạy trên ảnh `node:22-alpine`; thử 3 câu trích của ca móng tay theo toạ độ |
| 1 | Nạp `luat-goc` vào chỉ mục `lib/tri-thuc`, dựng lại được bằng một lệnh | Tìm "móng tay nhân tạo" ra đúng 3 câu. Lan PageRank ra 39.26, 3926.90 và câu loại trừ 33.04 trong 10 đầu. Ba câu trích khớp toạ độ |
| 2 | Thực thể: 970 mục liệt kê của 5 chương (đang chạy bằng MiniMax). Đảo `ten-khac` thành tên → mã. Chốt khi A khớp B | Móng tay ra `CHOT_8` 3926.90.99. Bơm kiểu màng dừng ở 8413.50 và nêu dữ kiện còn thiếu |
| 3 | Ba công cụ Cổng sau cờ, chạy bóng cho nhóm 39.26 (đường khách, cần `qt-duyet`) | Móng tay qua Cổng bằng MiniMax 3.1 Flash: 0 câu hỏi, đủ 3 căn cứ, mỗi bậc ≤ 8 KB |
| 4 | Ngủ đêm: tên hàng trong câu hỏi thật của khách trong ngày đi qua A, B, C. Khớp thì thêm tên khác hoặc thực thể; lệch thì vào hàng chờ mô hình mạnh soát. Xuất hồ sơ thực thể Markdown | Báo một đêm: N tên, mấy tên chốt được, mấy tên lệch |

Mở rộng theo nhóm khách hỏi nhiều (`thu-tu-cuon-chieu.json`), sau khi GĐ 3 đạt ở 39.26.

## 8. Bỏ khỏi đường khách

- Máy đi bảng M-83: câu hỏi khách do máy sinh, cổng so chữ.
- Mẫu câu `tu-vung@2`.
- Ô tờ khai dùng làm câu hỏi.
- Xếp hạng theo tờ khai.
- Ở ADR-0012, phần "máy đi bảng tự quyết" thay bằng "Cổng đưa gói theo bậc, LLM chọn".

## 9. Token

- Việc nền (GĐ 2 và GĐ 4) chạy bằng MiniMax 3.1 Flash.
- Tự dừng khi hạn mức tuần còn dưới 25%. Có van DỪNG/MỞ sẵn trong kế toán token.
- Việc cần mô hình mạnh (soát chỗ hai hướng lệch) dùng gói Google Ultra hoặc Claude Pro "ngày chót", không dùng Claude Max.
