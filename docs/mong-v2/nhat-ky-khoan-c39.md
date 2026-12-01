# Nhật ký khoan Móng v2: Chương 39 (QT tự làm)

Kế hoạch gốc: [`ke-hoach-mong-v2.md`](../ke-hoach-mong-v2.md), ADR-0013. CEO chốt ngày 30/11: làm từng chương một theo mũi khoan kim cương. QT tự tay làm và ghi lại những gì diễn ra, mình nghĩ thế nào. Làm tới đâu thử tay đạt tới đó, rồi mới xếp việc chạy toàn biểu.

## Bốn câu trước khi viết mã (luật repo)

1. **Bậc ADR-0004.** Cửa vào bậc 4 (Quy tắc 1: câu luật nhắc tên hàng, chú giải loại trừ) và gói dòng cùng cấp ở bậc 6–8 (Quy tắc 6).
2. **Triệu chứng của cấu trúc nào.** Tri thức chỉ có một đường ra: gói 64 KB, hoặc máy đi bảng tự quyết. Ca móng tay: kho có đủ 3 câu quyết định mà đường khách không dùng tới.
3. **Kho đã có gì.**
   - toạ độ câu `data/luat-goc/cau` (M-31);
   - tìm chữ trên luật `lib/tim-luat.js` (M-41), đã có chế độ `/api/search?che_do=luat`;
   - gói phải đọc kèm cạnh `lib/do-thi/phai-doc.js`;
   - tên khác theo mã `doc-mot-lan/*/ten-khac.jsonl`;
   - `lib/so-vet` và `lib/cong-adr-0004.js`;
   - mẫu thiết kế bốn lõi của `oz-cortex`.

   Mọi thứ đều dùng lại hoặc nâng cấp, không viết trùng.
4. **Cổng máy giữ không tái phát.** `scripts/test-tri-thuc.mjs` chạy các ca tay ghi trong nhật ký này, mỗi ca có chiều ngược.

## Bước 1. Thử tay hướng A bằng công cụ có sẵn (`tim-luat`)

| Truy vấn | Kết quả | Nhận xét |
|---|---|---|
| "móng tay nhân tạo" (chữ của luật) | 3 câu: `nhom:3304:ct:12` (LOAI → 39.26), `nhom:3926:ct:16` (13), và 1 câu nhiễu `nhom:3212:ct:6` (sơn móng tay … ngọc trai nhân tạo). Lần đầu 2,8 giây vì nạp chỉ mục | Đúng 2 câu quyết định. Câu nhiễu khớp từng chữ rời, không khớp cả cụm |
| "móng tay giả" (chữ của khách) | 3 câu đều nhiễu: da chim (41.03), bàn chải móng tay (71.14), máy xay (82.10) | **Hỏng.** Khách nói "giả", luật viết "nhân tạo" |

**Suy nghĩ:**
- Thiếu cầu nối từ chữ của khách sang chữ của luật.
- Tầng tên khác (16.060 tên cho 5.296 mã, 6.304 tên có căn cứ) không có "móng tay". Tầng này đi theo mã, nên các món luật gọi tên bên trong dòng "Loại khác" (3926.90.99) không có chỗ đứng. **Lớp thực thể lấp đúng chỗ này.**
- Cầu nối đã có sẵn trong luật: `wco:392690:13` ghi "Artificial fingernails of plastics, also known as 'false nails'". Nhưng `tim-luat` cố ý bỏ WCO, vì đây là bản quét OCR.

**Quyết định:**
- WCO vẫn được tìm, nhưng gắn nhãn `HUONG_DAN_OCR`, xếp sau câu luật gốc. Lý do: theo Điều 6.1.b TT 85/2026, ý kiến WCO là tài liệu được dùng; bản quét chỉ làm giảm độ tin của chữ, không làm mất giá trị pháp lý.
- Tên khác của thực thể lấy từ ba nguồn, mỗi tên ghi rõ nguồn:
  - chính chữ luật và WCO ("also known as");
  - định danh hàng qua web (`dinh_danh_hang`, nhãn BO_TRO);
  - câu hỏi thật của khách, sau khi hai hướng gặp nhau.

## Bước 2. Lõi ghim toạ độ (`lib/tri-thuc/ghim-toa-do.js`)

**Làm:**
- Đọc chữ câu bằng `nguyenVan.slice(tu, den)` theo bảng toạ độ M-31. Không chép lại chữ.
- `ghim(id, trich)` tìm câu trích nguyên văn trong nút hoặc câu được dẫn. Chỉ nới khoảng trắng và dấu ở đuôi câu; không nới hoa/thường, không bỏ dấu. Trả toạ độ tuyệt đối và các câu chạm tới.
- `cheThongTin()` học từ oz-cortex, thêm dải IP 172.16–31.

**Thử tay: 7/7 đạt.**
- Ba câu quyết định của ca móng tay khớp toạ độ.
- Câu nới khoảng trắng khớp.
- Ba ca ngược bị chặn:
  - kiểu dán kèm chữ tiếng Anh mà MiniMax từng mắc ngày 30/11;
  - câu bịa "(13) Móng tay giả.";
  - nút không tồn tại.

Nạp kho mất 0,7 giây: 51.787 nút, 79.723 câu.

**Suy nghĩ:** khác oz-cortex, ở đây không cho khớp không phân biệt hoa/thường. Chữ luật phải nguyên văn; oz-cortex nới vì làm với chữ của video.

## Bước 3. Hướng A bằng FTS5 (`lib/tri-thuc/chi-muc.js`)

**Làm:**
- Dựng FTS5 trong bộ nhớ (`node:sqlite`), giữ dấu tiếng Việt (`remove_diacritics 0`). Dựng mất 1,3 giây; mỗi lần tìm khoảng 1 phần nghìn giây.
- Tìm theo **cụm** trước. Cụm rỗng thì mới thử mọi từ nằm chung một câu (`RAI_TU`).
- WCO vẫn tìm, gắn nhãn `HUONG_DAN_OCR`, xếp sau luật.
- Không lấy thông báo phân loại làm cửa vào.

**Thử tay:**

| Truy vấn | `tim-luat` cũ | FTS5 mới |
|---|---|---|
| "móng tay nhân tạo" | 2 đúng + 1 nhiễu | **đúng 2 câu quyết định, 0 nhiễu** |
| "móng tay giả" | 3 nhiễu | **0**, báo thật là luật không có cụm này |
| "false nails" / "artificial fingernails" | không tìm WCO | `wco:392690:13` |
| "ống tiêm" | — | `nhom:3926:ct:14#7` "ống của ống tiêm", kèm chú giải Ch.70, 38, 90 |

**Suy nghĩ:**
- Rỗng còn tốt hơn nhiễu, vì nhiễu đẩy LLM vào nhầm nhóm.
- Chữ của khách cần **cầu nối**, chính là tên khác của thực thể, gồm cả tiếng Việt dân gian, tiếng Anh, tiếng Trung (hàng 1688).
- Tên khác chỉ làm **cửa vào**, không làm căn cứ. Căn cứ vẫn phải là câu luật, qua hướng B và lõi ghim toạ độ. Vì vậy tên khác do LLM đề xuất vẫn dùng được, nhãn BO_TRO.

**Bài kiểm máy:** `scripts/test-tri-thuc.mjs`, 14 ca.

## Ghi chú vận hành: dây chuyền MiniMax xác minh thực thể (`.131 ~/tu-dien/di.py`)

Chạy song song với việc khoan để đổ phần token MiniMax còn dư trước giờ đặt lại. Đây là đầu vào cho bước chốt thực thể.

**Mắc lỗi và cách sửa:**
- **Kết quả chỉ ghi khi xong cả loạt.** Mất khoảng 13 phút việc đã chạy. Đã sửa để mỗi thực thể ghi ngay khi xong.
- **29/62 lượt lỗi 503** (cổng MiniMax quá tải). Bản đầu không thử lại, lại ghi các thực thể đó là đã xong. Đã sửa: thử lại sau 5, 15, 45 giây; lượt lỗi được chạy lại; giảm từ 3 xuống 2 luồng.
- **7 lượt lỗi chọn nút**, MiniMax 3.1 Flash có hai kiểu:
  - chọn id câu chú giải (`nhom:3926:ct:7`) thay cho dòng biểu;
  - chọn mã 6 số trong khi dòng biểu là mã 8 số đuôi `00`.

  Đã quy đổi theo cấu trúc biểu: câu chú giải đổi về nhóm chứa nó; `xxxxxx` đổi thành `xxxxxx00` khi dòng đó có trong biểu. Không đoán.
- **QT tái phạm bẫy `pkill -f` tự giết phiên SSH** (đã có trong trí nhớ). Từ nay dừng tiến trình bằng cách đọc `/proc/<pid>/cmdline`.

**Số sau 62 thực thể đầu:** chốt 8 số 13, chốt 6 số 7, chốt 4 số 3, lệch trích 3. Phần còn lại là lỗi đã xử lý ở trên.

## Bước 4. Lớp thực thể Chương 39

**Bốn câu trước khi viết mã.**
1. **Bậc ADR-0004.** Cửa vào bậc 4 (Quy tắc 1: chữ luật gọi tên hàng). Thực thể không chọn mã. `chot` chỉ chép lại một lượt đi bậc 4 → 6 → 8 đã qua kiểm, và chỉ nhận khi mọi câu trích ghim được.
2. **Triệu chứng của cấu trúc nào.** Tầng tên khác đi theo mã, nên món hàng mà luật gọi tên bên trong dòng "Loại khác" không có chỗ đứng. Thêm vào đó, chữ của khách khác chữ luật ("móng tay giả" so với "móng tay nhân tạo"). Ca móng tay ở bước 1–3 cho thấy cả hai.
3. **Kho đã có gì.** Đã có sẵn các thứ sau, việc này chỉ nối chúng lại:
   - `ghim-toa-do`, `chi-muc` (bước 2–3);
   - danh sách thực thể và id của `~/tu-dien/di.py`;
   - tên khác Gemma (`ten-khac-gpu.jsonl`);
   - kết quả đi bậc MiniMax (`ket-qua.jsonl`);
   - tầng tên khác theo mã `doc-mot-lan/39/ten-khac.jsonl`;
   - cột `dan` trong bảng câu M-31.
4. **Cổng máy giữ không tái phát.** Có hai cổng:
   - Bộ dựng tự kiểm: căn cứ phải là câu luật ghim được, tên khác lớp luật phải nguyên văn, trích của chốt phải ghim được. Hỏng thì không ghi tệp.
   - `scripts/test-tri-thuc-thuc-the.mjs`: 20 ca, có ca ngược.

### Làm

**Bộ dựng** `scripts/tri-thuc/dung-thuc-the.mjs`:
- tất định, không gọi LLM;
- ra `data/thuc-the/39.jsonl`, mỗi dòng một thực thể;
- dựng mất 1,75 giây;
- chạy hai lần trên cùng đầu vào ra cùng byte (sha256 `0b4705e5…`).

Đầu vào lấy từ dây chuyền .131 được chụp vào `data/thuc-the/nguon/39.*.jsonl` bằng cờ `--lam-moi-tu ~/tu-dien`. Nhờ vậy dựng lại được từ repo, không phụ thuộc máy chủ.

**Nguồn thực thể.**
- **Chú giải chi tiết.** Lấy mục `nhom:39xx:ct:N` mở đầu bằng "(n) ", tách tên theo ";". Quy tắc tách giữ đúng `di.py`, để id nối được với kết quả MiniMax và Gemma; máy đối chiếu thấy lệch 0 id. Sửa một chỗ: không cắt ở dấu chấm nằm giữa hai chữ số. Trước đây tên mục (8) bị cụt thành "… thuộc nhóm 39", nay đủ "… thuộc nhóm 39.14".
- **Ý kiến WCO.** Tên là mệnh đề đầu (tiếng Anh). Cắt ở dấu phẩy, chấm phẩy hoặc chấm hết câu nằm ngoài ngoặc. Nếu đoạn trước dấu cắt chỉ có một chữ ("Sterile", "Tray") thì đi tiếp tới dấu cắt sau. Tên khác lấy từ cụm "also known as “X”".

**Căn cứ.**
- `dinhNghia`: các câu của mục.
  - Mục chỉ có một tên: lấy cả đoạn, kèm các mục con "dẫn" từ nó theo cột `dan` của M-31. Ví dụ "Các polyeste" kéo theo các mục (a)–(e).
  - Mục liệt kê nhiều tên, như 39.26 mục (11): chỉ lấy câu chứa đúng tên đó.
  - Với WCO, bỏ các câu "Adoption", "Application of GIRs", "See also".
- `thuoc` có ba loại (trường `theo`):
  - `CHU_GIAI_NHOM`: nhóm của chính chú giải;
  - `WCO`: phân nhóm 6 số của ý kiến;
  - `DAN_CHIEU`: câu ở chú giải nhóm khác có dạng "<tên> (<điều kiện>, nhóm XX.XX". Điều kiện chép nguyên văn và phải ghim được. Ví dụ 33.04 mục (c) cho ra `bieu:3926` kèm điều kiện "bằng plastic", đúng như kế hoạch §4.

**Tên khác** có ba lớp:
- `HUONG_DAN`: lấy từ chữ chú giải "(hoặc “X”)" hoặc WCO;
- `BO_TRO` do Gemma đề xuất;
- `BO_TRO` từ tầng tên khác theo mã. Chỉ gắn khi mã đã chốt là dòng có tên, không phải "Loại khác". Lý do: tên của dòng "Loại khác" là tên của cả rổ hàng, không phải tên thực thể. Giữ nguyên `canCu` của tầng đó.

**Ghép WCO với chú giải.** Chỉ ghép khi cùng nhóm 4 số và có một tên trùng hẳn (không phân biệt hoa thường, bỏ ngoặc kép). Cặp nào mơ hồ (một bên khớp hai bên kia) thì không ghép; hiện không có cặp mơ hồ. Lý do ghép ghi ở trường `ghep`, gồm tên trùng và nguồn của từng tên.

**Chốt.** Chỉ nhận khi `ketQua` là `CHOT_*` và mọi câu trích trong vết qua `ghim()`. Nếu có câu không ghim được thì `chot` để null, và trường `chotBiLoai` ghi rõ câu trích nào hỏng.

**Thư viện** `lib/tri-thuc/thuc-the.js`:
- `napThucThe(chuong)`;
- `timThucThe(cum)`: khớp cả cụm theo ranh giới chữ (NFC, không phân biệt hoa thường). Trả nút `thuoc`, `dinhNghia`, `chot`, và danh sách `khop` ghi rõ khớp qua tên nào, lớp nào. Trường `lopKhop` là lớp mạnh nhất đã khớp;
- `cuaVao(cum)` = `timThucThe` hợp `chi-muc.timCau`. Mỗi hạt giống ghi nguồn `THUC_THE`, `FTS`, hoặc cả hai.

### Mình nghĩ thế nào

- **Rỗng hơn đoán.** Tên do LLM đề xuất chỉ mở cửa. Kết quả luôn nói rõ thực thể được tìm thấy qua lớp nào. Ca 3 dưới đây đạt là nhờ Gemma, không phải nhờ chữ luật, và bài kiểm in ra đúng như vậy.
- **Khớp một chiều.** Tên phải chứa nguyên cụm khách gõ. Cụm dài hơn tên ("sơn móng tay nhân tạo") không khớp ngược vào "móng tay nhân tạo". Tách câu dài của khách thành tên hàng là việc của LLM đứng trước. Máy không đoán chỗ cắt.
- **Một tên có thể nằm ở hai lớp.** Ví dụ "false nails" vừa có trong WCO (`HUONG_DAN`) vừa do Gemma đề xuất (`BO_TRO`). Giữ cả hai để thấy hai nguồn độc lập cùng gọi một tên. Chính chỗ trùng này là căn cứ để ghép.
- **Lớp luật luôn đứng trước.** Ví dụ "bao cao su" khớp trọn một tên Gemma và khớp một phần tên chính. `lopKhop` vẫn là lớp của tên chính, để LLM biết chữ luật đã gọi tên món này.

### Thử tay (`node --no-warnings scripts/test-tri-thuc-thuc-the.mjs`: 20/20 đạt; bài cũ `test-tri-thuc.mjs` vẫn 14/14)

| Ca | Truy vấn | Kết quả thật |
|---|---|---|
| 1 | "móng tay nhân tạo" | Đúng 1 thực thể `nhom:3926:ct:16#móng tay nhân tạo`, khớp trọn tên chính.<br>`thuoc`:<br>• `bieu:3926` ← `nhom:3926:ct:16#1`<br>• `bieu:392690` ← `wco:392690:13#1`<br>• `bieu:3926` ← `nhom:3304:ct:12#1`, điều kiện "bằng plastic"<br>`dinhNghia`: `nhom:3926:ct:16#1`, `wco:392690:13#1`, `wco:392690:13#2` |
| 2 | "false nails" | Cùng thực thể, `lopKhop` = `HUONG_DAN`.<br>Khớp hai tên:<br>• "false nails" (WCO, `wco:392690:13#1`)<br>• "False nails" (Gemma, `BO_TRO`)<br>Có `wco:392690:13` và nút `bieu:392690`. Bản ghi WCO riêng đã gộp vào; `ghep.tenTrung` = "false nails", nguồn gemma-de-xuat và wco:392690:13#1 |
| 3 | "móng tay giả" | Cùng thực thể. **Đạt nhờ tên khác `BO_TRO` do Gemma đề xuất ("Móng tay giả")**, không nhờ chữ luật; `lopKhop` = `BO_TRO`, mọi tên khớp đều `BO_TRO`. Nếu Gemma không đề xuất tên này, bài kiểm in "KHOẢNG TRỐNG ĐÃ BIẾT", không im lặng cho đạt |
| 4a | khớp qua `BO_TRO` | `dinhNghia` và `thuoc` y hệt bản ghi, toàn câu luật |
| 4b | cả chương | 273 căn cứ, không cái nào là tên hay nguồn `BO_TRO` |
| 4c | "móng chân giả bằng gỗ lim" | `[]` |
| 4d | "sơn móng tay nhân tạo" | `[]`, cố ý không khớp ngược |
| 4e | "urinary drainage bag" | `wco:392690:11#…` đứng riêng, không bị ghép vào túi thụt hay túi chườm |
| 4g | chốt bị loại | Hai ca, đều vì trích tên tiếng Anh của biểu (`KHONG_CO_NUT`):<br>• tượng nhỏ 39264000 (`en:392640`, `en:39264000`)<br>• bao cao su 39269099 (`en:392690`) |
| 4h | "bao cao su" | `lopKhop` = `HUONG_DAN`: tên chính chứa cụm. Tên Gemma "bao cao su" khớp trọn nhưng đứng sau |
| 5 | toàn chương | 273 id trong `dinhNghia` và `thuoc.cau` đều qua `ghim(id, chu(id))`, 0 hỏng. Tên chính và tên khác lớp luật nguyên văn. Năm chốt, mọi câu trích ghim được. Móng tay = 39269099, cấp 8 |
| cửa vào | "móng tay giả" | FTS ra 0 câu. Hạt giống từ thực thể: `nhom:3926:ct:16#1`, `wco:392690:13#1`, `#2`, `bieu:3926`, `bieu:392690`, `nhom:3304:ct:12#1` |
| cửa vào | "móng tay nhân tạo" | `nhom:3926:ct:16#1` và `nhom:3304:ct:12#1` có cả hai nguồn (thực thể và FTS) |

Cổng GĐ 2 của kế hoạch là "móng tay ra `CHOT_8` 3926.90.99". Cổng này đạt ở lớp thực thể: chốt 39269099 có mọi câu trích ghim được.

### Số đếm (bản chụp đầu vào 29/11 17:20 UTC)

| Mục | Số |
|---|---|
| Mục chú giải "(n)" Chương 39 | 37. Trong đó 24 mục ra 30 thực thể; 13 mục không ra tên (xem vấn đề 1) |
| Ý kiến WCO Chương 39 | 50. Trong đó 1 ghép vào chú giải, 49 đứng riêng |
| **Tổng bản ghi thực thể** | **79** |
| Ghép chú giải với WCO | 1 (móng tay, qua "false nails"). 0 cặp mơ hồ |
| Có kết quả MiniMax | 13/30 thực thể chú giải. Trong đó 7 `CHOT_8`: nhận 5, loại 2 |
| Chốt 8 / 6 / 4 số | 5 / 0 / 0 |
| Tên khác | 189:<br>• Gemma: 183 (`BO_TRO`, phủ 13/30 thực thể chú giải)<br>• tầng tên khác theo mã: 3 (`BO_TRO`)<br>• chữ chú giải: 1 (`HUONG_DAN`, "núm vú của em bé")<br>• WCO: 2 (`HUONG_DAN`) |
| Dẫn chiếu có điều kiện | 1 (33.04 mục (c) → 39.26, "bằng plastic") |
| Căn cứ (`dinhNghia` + `thuoc.cau`) | 273 id câu, ghim hỏng 0 |

### Vấn đề phát hiện, cần QT quyết

1. **13/37 mục chú giải không thành thực thể.** Theo quy tắc của `di.py`, các mục này mở đầu bằng một đoạn mô tả dài hơn 90 ký tự, không phải tên. Mất nhiều tên khách hay hỏi:
   - 39.26 mục (12): khóa túi xách, bọc góc vali, móc treo, tay cầm…;
   - mục (1): hàng may mặc (áo mưa, tạp dề…);
   - mục (4): tấm che bụi, bìa bọc…;
   - mục (7) dây đai băng truyền, mục (9) vật chứa nạp CMC, mục (10) hộp đồ nghề;
   - 39.10: dầu, nhựa, chất đàn hồi silicon;
   - 39.11: nhựa dầu mỏ, polysulphide, polysulphone, mục (5).

   Các mục con đánh chữ (a), (b)… cũng không thành thực thể, ví dụ PET và polylactide ở 39.07. Hiện chúng chỉ nằm trong `dinhNghia` của "Các polyeste", nên "PET" chưa có thực thể (FTS vẫn ra 5 câu). Muốn lấy thêm cần quy tắc tách tên thứ hai, chẳng hạn tách danh sách sau "như", "ví dụ", hoặc lấy mục chữ cái. Quy tắc này đụng cả `di.py` và id, nên để QT quyết.
2. **Chốt rơi vì trích tên tiếng Anh của biểu.** MiniMax trích `en:…` (tên tiếng Anh trong `ten-nut.json`). `ghim` không kiểm được vì các tên này không nằm trong `data/luat-goc`. 2/7 `CHOT_8` bị loại vì vậy. Có hai hướng:
   - cho `ghim` đọc tên tiếng Anh của biểu;
   - dặn `di.py` không trích `en:`.

   Cần soát thêm một chỗ: cùng mục (11), MiniMax đi hai ngả. Vòng tránh thai ra 3926.90.39 (dòng y tế); bao cao su ra 3926.90.99. Nếu nới `ghim` thì phải soát ca này trước khi nhận chốt.
3. **Nhiễu của tên `BO_TRO`.** Gemma đề xuất tiếng lóng trùng với hàng khác: "áo mưa" và "rubber" cho bao cao su. Trong khi đó luật dùng "áo mưa" cho áo mưa (62.01…, 39.26 mục (1)). `cuaVao("áo mưa")` vẫn trả 15 câu luật FTS về áo mưa, đặt cạnh thực thể có nhãn `BO_TRO`, nên LLM thấy cả hai. Đề xuất: máy gắn cờ cho tên `BO_TRO` mà chữ luật đã dùng ở nhóm khác. Chỉ gắn cờ, không xoá, vì có tên trùng là thật, ví dụ núm vú bằng plastic (39.26) và bằng cao su (40.14).
4. **Tầng tên khác theo mã mới gắn được 3 tên.** Lý do: phải chờ chốt ở dòng có tên. "nhựa PU" chưa ra thực thể "Các polyurethane", vì MiniMax và Gemma chưa chạy tới 39.09. Khoảng trống này tự lấp khi dây chuyền chạy tới; khi đó dựng lại bằng `--lam-moi-tu ~/tu-dien`.
5. **Tên WCO lấy theo mệnh đề đầu nên không đều.** Có tên chung chung ("Granules, light yellow", "Tray, of plastics") và tên rất dài (album ảnh). Chúng vẫn nguyên văn và vẫn làm cửa vào được, nhưng dễ trúng rộng khi khách gõ một từ, ví dụ "container". Phần lớn ý kiến WCO Chương 39 nằm ở 39.01–39.25, mà các nhóm này không có mục liệt kê, nên chưa có chỗ để ghép.

## Bước 4b. Sửa theo soát của QT: "áo mưa" ra bao cao su

**QT bắt lỗi.** `timThucThe("áo mưa")` trả về thực thể **bao cao su**, vì Gemma đề xuất "áo mưa" làm tiếng lóng. Trong luật, "áo mưa" là hàng may mặc ở 39.26 mục (1). Mục này lại không thành thực thể, vì quy tắc tên ở bước 4 bỏ các mục mở đầu bằng đoạn mô tả dài. Lỗi này nguy hiểm, nên phải sửa trước khi nối vào Cổng.

**Bốn câu.**
1. **Bậc ADR-0004.** Cửa vào bậc 4. Một tên lóng do LLM đề xuất đang dẫn khách vào nhầm nhóm, trong khi chữ luật gọi tên đúng món đó ở nơi khác.
2. **Triệu chứng của cấu trúc nào.** Có hai chỗ hở cùng lúc:
   - lớp thực thể thiếu tên luật, vì mục mô tả dài bị bỏ;
   - tên `BO_TRO` không được đối chiếu với chữ luật.

   Lỗi chốt cũng có hai chỗ cấu trúc: không ghim được tên tiếng Anh của biểu, và không ai so các chốt tách từ cùng một mục.
3. **Kho đã có gì.** `chi-muc.timCau` (FTS5), tên tiếng Anh của biểu (`ten-nut.json`, `tax-2026-11-21-pvtm.json`), và chính bảng thực thể.
4. **Cổng máy giữ không tái phát.** Thêm 10 ca vào `test-tri-thuc-thuc-the.mjs` và 2 ca vào `test-tri-thuc.mjs`. Bộ dựng chặn thêm hai trường hợp: có `lechCungMuc` mà vẫn chốt, và có `vaCham` trên tên không phải `BO_TRO`.

### (a) Quy tắc tên thứ hai (chỉ trong `dung-thuc-the.mjs`, không sửa `di.py`)

**Cách làm.** Quy tắc chỉ chạy với mục "(n)" mà đầu mục là đoạn mô tả dài. Máy lấy các món được kể tên sau từ dẫn:
- từ dẫn gồm "ví dụ,", "chẳng hạn như", "kể cả", "bao gồm", "như";
- từ dẫn phải nằm trong **câu đầu** của mục và ngoài ngoặc;
- lấy tới dấu "." đầu tiên ngoài ngoặc;
- tách theo "," và ";" ngoài ngoặc; không cắt dấu phẩy giữa hai chữ số, như "1,4".

**Ba chỗ mình quyết khác với gợi ý, kèm lý do:**
- **Giữ nguyên văn cả ngoặc.** Ví dụ "tay cầm (của các công cụ, dao, nĩa,...)", "hạt (của chuỗi hạt)", "“mặt kính” đồng hồ". Ngoặc chứa phạm vi của món hàng: "hạt" ở đây là hạt của chuỗi hạt, không phải hạt nhựa. Khách gõ "tay cầm" hay "mặt kính đồng hồ" vẫn ra đúng (ca 4b-4).
- **"như" chỉ làm từ dẫn khi không đứng sau "sử dụng / dùng / được / làm / coi" hay sau dấu phẩy.** Câu "được sử dụng như các chất bôi trơn…, như các sản phẩm điện môi…" ở 39.10 mục (1) kể **công dụng**, không kể tên hàng. Nếu lấy, "chất bôi trơn" sẽ thành tên luật của dầu silicon và kéo khách vào nhầm nhóm (ca 4b-5).
- **"và" chỉ tách khi hai vế đều từ 3 chữ trở lên.**
  - "miếng bảo hộ thân thể (protective cup) và chân đệm đặt dưới đồ nội thất" tách thành hai;
  - "con số và chữ cái" giữ nguyên.

  Thêm từ dẫn "bao gồm" để lấy 39.11 mục (5).

**Căn cứ.**
- `dinhNghia` là **cả đoạn mục**. Câu đầu chứa loại hàng và điều kiện, ví dụ "sản xuất bằng cách may hoặc hàn kín các tấm plastic". Thiếu câu này thì LLM không biết áo mưa bằng vải không thuộc đây.
- `thuoc.cau` là câu chứa tên.
- Trường `quyTacTen` ghi quy tắc đã dùng: `DAU_MUC`, `LIET_KE_SAU_TU_DAN` hoặc `WCO_MENH_DE_DAU`.

**Kết quả: 20 thực thể mới từ 4 mục.**
- 39.26 mục (1), 5 món: tạp dề, dây lưng, yếm trẻ con, áo mưa, vải lót áo.
- 39.26 mục (12), 10 món: khóa cho túi xách, bọc góc cho vali, móc treo, miếng bảo hộ thân thể (protective cup), chân đệm đặt dưới đồ nội thất, tay cầm (…), hạt (của chuỗi hạt), “mặt kính” đồng hồ, con số và chữ cái, vật chứa nhãn hành lý.
- 39.11 mục (2), 1 món: poly(phenylene sulphide).
- 39.11 mục (5), 4 món: nhựa polyxylene, poly (1,4 diisopropylbenzene), polyvinyl xeton, polyethyleneimines và polyimides.

Số mục có thực thể tăng từ 24/37 lên 28/37.

**9 mục vẫn chưa ra tên**, vì câu đầu không có danh sách:
- 39.10 mục (1), (2), (3);
- 39.11 mục (1), và mục (3): danh sách sau "ví dụ," dài hơn 90 ký tự;
- 39.26 mục (4), (7), (9), (10).

### (b) Va chạm của tên khác `BO_TRO`

**Quy tắc.** Tên `BO_TRO` bị gắn `vaCham: true` và `vaChamVoi: [id]` khi có một trong hai điều:
1. tên đó trùng một tên lấy từ chữ luật (tên chính, tên khác `LUAT`/`HUONG_DAN`) của **thực thể khác**;
2. `timCau()` thấy nguyên cụm đó trong câu luật **không** thuộc các nút của thực thể này. Các nút của thực thể gồm nguồn, nút của câu căn cứ, nút `thuoc`, đường chốt, và tổ tiên của chúng trên biểu.

**Thứ tự trả về của `timThucThe`.** Khớp tên luật đứng trước, rồi `BO_TRO` không va chạm, cuối cùng `BO_TRO` va chạm. Khi một thực thể chỉ khớp qua tên va chạm, kết quả có `vaCham: true` và câu `canhBao` bảo LLM đọc câu luật trước.

**Kết quả.** 11 tên `BO_TRO` trên 6 thực thể bị gắn va chạm. Mỗi cái đều có lý do thật:
- của **bao cao su**:
  - "áo mưa" va 15 câu (62.01… và thực thể áo mưa 39.26);
  - "rubber" va 33 câu;
  - "vỏ bao";
  - "bao tránh thai" va 40.14. Đây đúng là chỗ phải hỏi: bao cao su bằng cao su thuộc 40.14, bằng plastic thuộc 39.26.
- "Núm vú giả" và "Núm ti" của núm vú giả: va SEN 4001 và 91.14.
- "túi chườm đá": va 40.14.
- "Chặn giấy" và "Dao rọc giấy": va 82.14, 96.01, 70.13…
- "Cột trao đổi ion": va 39.14.
- "Vật phẩm trang trí": va 48.18.

Tên va chạm không bị xoá, vì nhiều món có hai vật liệu là thật.

### (c) Ghim tên tiếng Anh của biểu (`lib/tri-thuc/ghim-toa-do.js`)

**Cách làm.** Id `en:<mã>` đọc tên theo thứ tự sau, cùng thứ tự với `di.py`:
1. `ten-nut.json` (`ten[mã].tenEn`);
2. `tax-2026-11-21-pvtm.json` (`[mã].en`);
3. với mã 6 số không có tên riêng: nhận tên của các dòng 8 số con, **chỉ khi mọi dòng con cùng một tên**.

Kết quả có lớp `LUAT_EN` và trường `nguonEn`. Lý do cần điều kiện ở bước 3: kiểm cả biểu thấy trường `en` của tệp tax thực chất là tên bậc HS6. Cả 5.612 mã HS6 đều có mọi dòng con cùng một tên, nên nhận tên đó là đúng, không phải đoán.

**Kết quả.**
- Chốt **tượng nhỏ 39264000 nay nhận được**: `en:392640` khớp qua tên HS6 chung của các dòng con, `en:39264000` khớp qua tên dòng trong tệp tax.
- Câu trích `en:392690` của bao cao su cũng ghim được, nhưng chốt bị giữ lại ở bước (d).

### (d) Kiểm chéo cùng nguồn

**Quy tắc.** Nếu các thực thể tách từ **cùng một mục "(n)"** mà MiniMax chốt ra mã 8 số khác nhau, thì không chốt thực thể nào. Bản ghi để `chot: null`, ghi `lechCungMuc: [id]`, và giữ lượt đi bậc trong `chotBiLoai.ungVien` để mô hình mạnh soát. Kiểm cả ứng viên bị loại vì trích không ghim được: lệch thì vẫn là lệch.

**Cặp lệch ở 39.26 mục (11):**
- vòng tránh thai 39269039 ↔ bao cao su 39269099;
- bao cao su 39269099 ↔ ống của ống tiêm 39269039.

Ba chốt này đều bị giữ lại.

### Thử tay

Kết quả chạy: `test-tri-thuc.mjs` 16/16 (thêm 2 ca), `test-tri-thuc-thuc-the.mjs` 30/30 (thêm 10 ca). Các ca cũ vẫn xanh.

| Ca | Kết quả thật |
|---|---|
| 4b-1 "áo mưa" | Hai kết quả theo thứ tự:<br>1. `nhom:3926:ct:3#áo mưa`, `lopKhop` = `HUONG_DAN`, `dinhNghia` có `nhom:3926:ct:3#1`;<br>2. `nhom:3926:ct:14#bao cao su tránh thai (phòng ngừa)`, `lopKhop` = `BO_TRO`, `vaCham` = true, kèm `canhBao`; `vaChamVoi` gồm `nhom:3926:ct:3#áo mưa`, `bieu:62012010#1`, `bieu:62013010#1`… |
| 4b-2 / 4b-3 | Mục (1) ra đủ 5 món, mục (12) ra đủ 10 món như liệt kê ở trên |
| 4b-4 | "mặt kính đồng hồ" ra `nhom:3926:ct:15#“mặt kính” đồng hồ`; "tay cầm" ra `nhom:3926:ct:15#tay cầm (…)` |
| 4b-5 ngược | "các sản phẩm điện môi" ra `[]`; 39.10 mục (1) không sinh thực thể |
| 4b-6 | 20/20 tên của quy tắc hai nguyên văn tại câu mục và thuộc đúng nhóm |
| 4b-7 | 11 tên `BO_TRO` va chạm, đều có id va chạm. "áo mưa" và "rubber" của bao cao su bị gắn |
| 4b-8 ngược | "móng tay giả" vẫn ra móng tay, không va chạm, không cảnh báo |
| 4b-9 | Chốt tượng nhỏ = 39264000, có trích `en:` lớp `LUAT_EN` |
| 4b-10 | Ba thực thể của mục (11) đều `chot: null`, `lyDo` = `LECH_CUNG_MUC` |
| ghim (16 ca) | `en:39269099` khớp "Plastics; other articles n.e.c. in chapter 39" (`LUAT_EN`); "Plastics; artificial fingernails" bị chặn (`KHONG_NGUYEN_VAN`) |

### Số đếm sau 4b (cùng bản chụp đầu vào 29/11 17:20 UTC, chưa làm mới)

| Mục | Số |
|---|---|
| Bản ghi thực thể | **99**:<br>• 30 theo đầu mục<br>• 20 theo liệt kê<br>• 49 WCO riêng<br>Thêm 1 WCO đã ghép vào móng tay |
| Mục chú giải có thực thể | 28/37 |
| Chốt 8 số | 4: phụ kiện 39263000, tượng nhỏ 39264000, đinh vít 39269099, móng tay 39269099 |
| Bị giữ vì lệch cùng mục | 3 thực thể, 2 cặp (mục 11) |
| Tên khác | 190:<br>• Gemma 183<br>• tầng theo mã 4<br>• chữ chú giải 1<br>• WCO 2 |
| Tên `BO_TRO` va chạm | 11, trên 6 thực thể |
| Dựng hai lần | cùng byte (sha256 `ab9dc68c…`) |

### Còn lại, cần QT quyết

1. **20 thực thể mới chưa có đường đi vào dây chuyền.** Chúng không có trong danh sách của `di.py`, nên dây chuyền MiniMax và Gemma sẽ không bao giờ chạy tới. Muốn chúng có chốt và tên khác thì phải cho `di.py` đọc danh sách thực thể từ `data/thuc-the/39.jsonl` thay cho quy tắc riêng. Việc này chỉ làm được khi `di.py` không chạy.
2. **Mục (11) cần mô hình mạnh soát.** Câu hỏi: bao cao su và vòng tránh thai có cùng là "sản phẩm vệ sinh, y tế" (3926.90.39) không? Va chạm "bao tránh thai" với 40.14 cũng cho thấy cần hỏi khách vật liệu.
3. **Còn 9 mục mô tả không có danh sách tên**, gồm các mục silicon và các mục 39.26 (4), (7), (9), (10). Muốn lấy tên ở đây phải có quy tắc thứ ba, ví dụ lấy cụm danh từ đầu mục trước "được"/"là". Để sau khi đo xem khách có hỏi tới những món này không.

## Bước 5. Khâu 1: nối cửa vào lên đường gọi API (M-87)

**Làm:**
- `lib/tri-thuc/cua-vao-cong.js` đóng gói kết quả của `cuaVao()` để gửi ra Cổng:
  - gắn nguyên văn câu luật (đọc theo toạ độ);
  - bỏ vết nội bộ;
  - trả mã **chỉ khi** thực thể đã chốt (hai hướng khớp, trích đã ghim), kèm điều kiện luật để LLM tự đối chiếu với mô tả;
  - trần 8 KB.
- `api/search.js` thêm chế độ `che_do=tri_thuc`. Hai cách gọi cũ không đổi.

**Thử tay** (gọi thẳng hàm xử lý trên .131):

| Chế độ | Kết quả "móng tay giả" | Cỡ |
|---|---|---|
| `tri_thuc` (mới) | Thực thể "Móng tay nhân tạo"; chốt 39269099; điều kiện "bằng plastic" (33.04 c) | 1,6 KB; lần đầu 1,3 giây vì dựng chỉ mục |
| `luat` (M-41 cũ) | 3 câu nhiễu (da chim, bàn chải, máy xay) | 2,3 KB |
| mặc định (tìm mã cũ) | 39269099 đứng đầu nhờ tờ khai, kèm 7 mã áo khoác và cảnh báo lạc đề | 48 KB |

**Bài kiểm máy:** `scripts/test-tri-thuc-cua-vao.mjs` 7/7, gồm hai ca ngược: chuỗi vô nghĩa trả rỗng; không lộ vết nội bộ.

**Suy nghĩ:**
- Chế độ mới gọn hơn khoảng 30 lần và có căn cứ luật.
- Đường cũ dựa vào tờ khai thì vẫn "đúng" ở ca này, nhưng không có căn cứ và kèm nhiễu.
- Việc kế là cho Cổng gọi chế độ mới sau cờ, chạy bóng cho 39.26.

**Sửa sau CI:** bài kiểm M-41 (`test-tim-luat`) dựng lại phiên bản cũ của `api/search.js` bằng cách cắt dòng `cheDo` cùng nhánh `luat`. Khối `tri_thuc` dùng chung biến đó nên bị `ReferenceError` trên CI. Đã sửa để khối mới tự đọc `req.query.che_do`. Bài học: khối mới đặt cạnh khối cũ không được mượn biến của khối cũ.

## Bước 6. Khâu 3: máy kiểm vết (M-87), và soát lượt MiniMax trên lớp thực thể

**Làm gì:** thêm `lib/tri-thuc/kiem-vet.js` và cửa `POST /api/kiem-vet` (`api/dataset.js`, tài nguyên `kiem_vet`). Cửa này kín: cần khoá dịch vụ, không gọi LLM, không đổi đường cũ. Máy kiểm hai việc:

1. Câu trích có đúng nguyên văn chữ luật của id đã nêu không. Dùng lại `ghim()` của M-31, không viết bộ so mới.
2. Đường đi có liền mạch không: nút chọn ở bậc sau phải nằm dưới nút chọn ở bậc trước.

Trích sai thì máy trả `kieu` cùng chữ luật gốc (`chuLuat[id]`) để LLM tự trích lại. Máy không sửa hộ câu và không xét nghĩa (ADR-0005).

**Thử tay trước khi viết, trên chính lỗi của MiniMax trong lượt đi bảng đêm nay:**
- 42 trên 355 thực thể ra `LOI_TRICH` (trích sai). QT đếm dạng lỗi: 36 lỗi chép (sai chữ hoặc diễn giải), 5 mục dính nhiều dòng, 1 mục dính dòng `[en:…]`.
- Ca tay 8539: mô hình viết "đèn pha **gắt** kín", luật viết "đèn pha **gắn** kín". Bộ kiểm trong `di.py` chặn đúng. Đây là lỗi của mô hình, không phải lỗi bộ kiểm, nên giữ nguyên độ chặt.
- Ca "Van săm" 8481.80: mô hình chép cả dòng biểu lẫn dòng `[en:848180]` vào một mục. Khâu 3 trả `TACH_DONG` để LLM tách thành hai mục.
- Ca chữ thường "móng tay nhân tạo" so với luật "Móng tay nhân tạo": trả `HOA_THUONG` kèm đúng nguyên văn.

**Bài kiểm máy:** `scripts/test-tri-thuc-kiem-vet.mjs` 10/10.
- Ca thuận: vết móng tay giả 3926 → 392690 → 3926909 → 39269099, năm câu trích, gồm một câu chú giải và một câu `en:`.
- Bảy ca ngược: sai một chữ, hoa/thường, dính hai dòng, nhảy nhánh 3926 → 400110, chọn nút không phải nút biểu hoặc không tồn tại, id không có, đầu vào rỗng hoặc quá 40 câu.
- Trần 8 KB: 40 câu sai vẫn nằm trong trần. Chữ luật lặp được gom thành bản đồ theo id, lời gợi ý gom theo `kieu`. Lần đầu viết thì 40 câu sai ra 15,7 KB, nên đã đổi cấu trúc.
- Cửa API: có khoá thì 200, không khoá thì 401, GET thì 405, body hỏng thì 400.

**Suy nghĩ:**
- Khâu 3 là chỗ máy thay người soát trích. Đây là việc máy làm chắc, LLM hay ẩu: MiniMax sai trích 42 trên 355 lần.
- Có khâu 3 thì LLM của khách tự sửa trích trước khi trả lời, không cần QT soát tay.
- Việc kế: cho Cổng gọi `kiem_vet` sau khi LLM đi bảng (sau cờ, cùng `TIM_MA_TRI_THUC`). Sau đó làm khâu 2: gói luật theo bậc, ≤ 8 KB.

**Vận hành đêm 30/11:**
- Lượt đi bảng MiniMax chạy 3 luồng, khoảng 2 thực thể mỗi phút.
- MiniMax còn 88% tuần, 4 giờ nữa đặt lại. Đã khởi động lại với 6 luồng để dùng phần hạn mức có ích trước giờ đặt lại.
- Chốt chặn cũ giữ nguyên: dừng khi tuần dưới 25% hoặc 5 giờ dưới 8%.

## Bước 7. Khâu 2: gói luật theo bậc ≤ 8 KB (M-87)

**Hỏi trước khi viết: kho đã có gì?**
- `phaiDoc` (M-34): chạm một nút là kéo ra trình tự phải đọc theo đúng thứ tự luật. Đã nối vào `api/dataset.js` nhưng nặng 38–58 KB mỗi nút.
- `goiPhanBiet` (`lib/do-thi`): gói phân biệt giữa tối đa 5 nhóm 4 số. Với 39.26 và 33.04 nó cho đúng 175 ký tự: "Móng tay nhân tạo (bằng plastic, nhóm 39.26; bằng vật liệu khác, phân loại theo vật liệu cấu thành)". Đây chính là câu quyết định bậc 4 của ca móng tay.
- Kết luận: không viết luật mới. Khâu 2 chỉ ghép `phaiDoc`, `goiPhanBiet`, khâu 1 (`cuaVao`, đánh dấu câu nhắc tên hàng) và `chu` (nguyên văn). Sau đó cắt xuống dưới 8 KB.

**Làm gì:** `lib/tri-thuc/goi-bac.js` và cửa `GET /api/goi-bac`. Cửa này kín: cần khoá dịch vụ, không gọi LLM.
- `?ungVien=3926,3304&q=…` là bậc 4: tên các nhóm ứng viên, câu phân biệt, và các bước loại trừ / chú giải nhóm của từng nhóm.
- `?nut=<mã>&q=…` là bậc dưới: CHỈ các dòng con trực tiếp, theo Quy tắc 6 "so từng cấp gạch". `di.py` cũ kéo luôn mọi dòng 8 số ở bước 8; khâu 2 không làm thế.
- Lấp gói theo thứ tự: câu nhắc tên hàng (nguyên văn) ở mọi bước, rồi đến loại trừ ra/vào, phân biệt, chú giải phân nhóm, SEN, chú giải nhóm, WCO…; chú giải chương để sau cùng.
- Trình bày vẫn giữ thứ tự luật của `phaiDoc`. Mục nào bớt thì ghi `conLai` và cách lấy đủ (`phai_doc&dayDu=1`). Không bớt im lặng.

**Thử tay, ca móng tay giả đi trọn 4 bậc:**

| Bậc | Dòng để chọn | Cỡ | Câu căn cứ nguyên văn có trong gói |
|---|---|---|---|
| 4 (3926 / 3304) | 2 nhóm + câu phân biệt | 8,0 KB | 33.04(c) "bằng plastic, nhóm 39.26"; 39.26 (13) "Móng tay nhân tạo"; WCO 3926.90/13 "also known as false nails" |
| dưới 3926 | 5 dòng gạch 1, có 392690 | 8,2 KB | như trên |
| dưới 392690 | 8 dòng gạch 2, có 3926909 | 8,1 KB | như trên |
| dưới 3926909 | 4 dòng 8 số, có 39269099 | 8,1 KB | như trên |
| 39269099 | nút lá | 8,1 KB | — |

Nhóm nặng (8471, 847130, 8517, 6204) đều ≤ 8 KB và có ghi `conLai`.

**Lỗi bắt được khi thử tay:**
- Trường `conLai` làm gói vượt trần vài chục byte → thêm vòng bớt sau cùng.
- Một câu liên quan lặp ở 3 bước (33.04(c) vừa là loại trừ, vừa là phân biệt) → mỗi id chỉ đưa một lần trong gói.

**Bài kiểm máy:** `scripts/test-tri-thuc-goi-bac.mjs` 10/10.
- Bậc 4 có câu phân biệt.
- Ba bậc dưới luôn có dòng đúng đường đi cùng câu (13).
- Chỉ cấp kế tiếp, không kéo dòng 8 số.
- Nút lá.
- Trần 8 KB trên nhóm nặng.
- Không lặp id.
- Bốn ca đầu vào sai.
- Cửa API: có khoá thì 200, không khoá thì 401, thiếu tham số thì 400.

**Suy nghĩ:**
- Đủ ba khâu: khâu 1 tìm cửa vào, khâu 2 gói từng bậc, khâu 3 kiểm trích. Cả ba đều sau cửa kín, không đổi đường cũ.
- Mốc kế tiếp: MiniMax 3.1 Flash đi ca móng tay giả chỉ bằng ba cửa này, 0 câu hỏi, mỗi bậc ≤ 8 KB. Đo trên máy thật sau khi #2571 và #2572 lên.
- Lõi liên tưởng của thợ 5060 (hướng C) sẽ thay `cuaVao` ở bước "đánh dấu câu liên quan" khi xong. Cấu trúc gói không đổi.

## Bước 8. Thử tay mốc: MiniMax 3.1 Flash chỉ dùng ba cửa (máy dev, chưa qua Cổng)

**Làm gì:** kịch bản `~/tu-dien/moc-ba-cua.py` trên máy dev (không vào repo). MiniMax 3.1 Flash chỉ được gọi ba cửa: `tim_ma` (khâu 1), `goi_bac` (khâu 2), `kiem_vet` (khâu 3). Phải kiểm vết trước khi trả lời. Ca "móng tay giả".

**Kết quả, một ca:**
- Ra 39269099, **0 câu hỏi khách**.
- 8 lượt gọi: `tim_ma` 1,8 KB → `goi_bac` bậc 4 (3926/3304) 8,1 KB → dưới 3926 8,2 KB → dưới 392690 8,1 KB → dưới 3926909 8,2 KB → 39269099 (lá) 8,0 KB → `kiem_vet` → trả lời.
- Kiểm vết cuối 5/5 câu trích đúng nguyên văn ngay lần đầu. Gói lớn nhất 8.168 B, dưới trần 8.192. Tổng 87,5 nghìn token.
- Vết: 3926 theo chú giải 33.04(c) + 39.26 (13); 392690 theo WCO 3926.90/13; 3926909, 39269099 theo "Loại khác".

**Suy nghĩ:**
- Bậc 4 quyết bằng đúng câu phân biệt có sẵn trong kho (`goiPhanBiet`), không cần hỏi "chất liệu gì": mô tả "móng tay giả" đã đủ vì câu luật nói thẳng "bằng plastic, nhóm 39.26".
- Lần đầu đi bảng bằng `di.py` ở đầu đợt có một câu hỏi lạc đề. Lần này 0 câu hỏi vì gói đưa câu nhắc tên hàng lên trước và chỉ đưa cấp kế tiếp.
- Còn thiếu để gọi là đạt mốc: đi **qua Cổng** (`tim_ma_hs` cờ on, `goi_luat_theo_bac`, `kiem_trich_luat`; ozplugin#646) sau khi #2571/#2572 lên máy thật.

## Bước 8. Thử tay mốc: MiniMax 3.1 Flash chỉ dùng ba cửa (máy dev, chưa qua Cổng)

**Làm gì:** kịch bản `~/tu-dien/moc-ba-cua.py` trên máy dev (không vào repo). MiniMax 3.1 Flash chỉ được gọi ba cửa: `tim_ma` (khâu 1), `goi_bac` (khâu 2), `kiem_vet` (khâu 3). Phải kiểm vết trước khi trả lời. Ca "móng tay giả".

**Kết quả, một ca:**
- Ra 39269099, **0 câu hỏi khách**.
- 8 lượt gọi: `tim_ma` 1,8 KB → `goi_bac` bậc 4 (3926/3304) 8,1 KB → dưới 3926 8,2 KB → dưới 392690 8,1 KB → dưới 3926909 8,2 KB → 39269099 (lá) 8,0 KB → `kiem_vet` → trả lời.
- Kiểm vết cuối 5/5 câu trích đúng nguyên văn ngay lần đầu. Gói lớn nhất 8.168 B, dưới trần 8.192. Tổng 87,5 nghìn token.
- Vết: 3926 theo chú giải 33.04(c) + 39.26 (13); 392690 theo WCO 3926.90/13; 3926909, 39269099 theo "Loại khác".

**Suy nghĩ:**
- Bậc 4 quyết bằng đúng câu phân biệt có sẵn trong kho (`goiPhanBiet`), không cần hỏi "chất liệu gì": mô tả "móng tay giả" đã đủ vì câu luật nói thẳng "bằng plastic, nhóm 39.26".
- Lần đầu đi bảng bằng `di.py` ở đầu đợt có một câu hỏi lạc đề. Lần này 0 câu hỏi vì gói đưa câu nhắc tên hàng lên trước và chỉ đưa cấp kế tiếp.
- Còn thiếu để gọi là đạt mốc: đi **qua Cổng** (`tim_ma_hs` cờ on, `goi_luat_theo_bac`, `kiem_trich_luat`; ozplugin#646) sau khi #2571/#2572 lên máy thật.

## Bước 9. Đo mốc qua MÃ CỔNG (ba công cụ Cổng, bộ nối hs-code-api thật của Cổng)

**Làm gì:**
- `apps/gateway/cau-cong.mjs` (không vào repo) gọi đúng ba công cụ Cổng ở bản build của ozplugin#646: `tim_ma_hs` (cờ `TIM_MA_TRI_THUC=on`), `goi_luat_theo_bac`, `kiem_trich_luat`.
- Đi qua `createHsClient` thật của Cổng (HTTP, khoá dịch vụ) tới hs-code-api chạy cục bộ trên máy dev. Mã cục bộ là nhánh #2572, giống main sau khi gộp; khoá thử chỉ có trên máy dev.
- Cổng thật của khách không đổi. Khoá thật của kho luật không đọc (phiên tự vận hành không đọc bí mật).
- Thử trước: tắt cờ thì `goi_luat_theo_bac` và `kiem_trich_luat` biến khỏi danh mục, bật thì có. Ba công cụ trả đúng dữ liệu như gọi thẳng thư viện, cỡ gói trùng tới từng byte.

**Kết quả: 8 lần chạy ca "móng tay giả", MiniMax 3.1 Flash**

| Lần | Kết cục | Lượt | Token | Kiểm vết |
|---|---|---|---|---|
| 2, 4, 6, 7 | **39269099, 0 câu hỏi** | 7–8 | 64–84 nghìn | 7/7, 5/5, 5/5, 7/7 đạt |
| 1, 5 | kẹt: mô hình trả lời đúng (39269099 + vết) nhưng JSON không đọc được, lặp lại 8–9 lần | 14 | ~196 nghìn | — |
| 3, 8 | hỏng vì cổng gọi mô hình trả 503 ba lần liền | — | — | — |

Gói lớn nhất 8.168 B ở mọi lần.

**Suy nghĩ:**
- Đường luật đã chắc. Mọi lần chạy hết đều ra cùng mã, cùng vết (3926 theo 33.04(c) + 39.26 (13), 392690 theo WCO 3926.90/13), không hỏi khách.
- Hai lần kẹt là lỗi của **khuôn JSON tự đặt trong bài đo** (mô hình viết JSON lẫn trong chữ), không phải lỗi của Cổng hay của luật. Lý do dừng là `stop`, không bị cắt. Nghi mô hình chép câu WCO có dấu ngoặc kép mà không thoát, nhưng chưa bắt được nguyên văn để xác nhận.
- Đường thật của Cổng (`/tro-ly`, LLM của khách) gọi công cụ theo khuôn gọi hàm chuẩn, nên phải đo lại trên đường đó trước khi bật cờ cho khách.
- Việc kế:
  1. Gộp ozplugin#646 khi có người trực (cờ để trống thì không đổi gì).
  2. Bật `shadow` cho 39.26.
  3. Đo `/tro-ly` bằng MiniMax trên bản thử có cờ `on`.

## Bước 10. Đường 1 lượt: cửa vào trả kết luận khi trúng mã chốt (CEO 30/11)

**Vì sao:**
- CEO chỉ ra ca "móng tay giả" bắt LLM khách gọi 7–8 lượt (khoảng 70 nghìn token), trong khi lượt đầu đã có mã chốt 39269099 kèm căn cứ.
- Lỗi là thiết kế: mã chốt nằm lẫn trong danh sách thực thể, kèm lời dặn "đi từng bậc".

**Làm gì:** `timTriThuc` thêm khối `ketLuan` khi đủ ba điều kiện:
1. thực thể đứng đầu có mã chốt (đi đủ 4→6→8, trích đã ghim, hai hướng khớp);
2. thực thể đó không va chạm tên;
3. không thực thể nào khác trong kết quả chốt mã khác.

Điều kiện luật (`dieuKien`) thành **giả định** ghi rõ với khách, theo quyết định CEO 24/11: gần như luôn một nhóm thì chốt kèm giả định, không hỏi lại.

**Thử tay:**
- "móng tay giả" → `ketLuan` 39269099, giả định "bằng plastic", gói 2,7 KB. Hướng dẫn: không cần gọi thêm công cụ.
- "áo mưa" (tên va chạm), "bao cao su" (mã chốt đã gỡ chờ mô hình mạnh soát), "núm vú giả" (chưa có trong từ điển) → không có kết luận. Các ca này đi đường bậc như cũ.

**Bài kiểm máy:** `test-tri-thuc-cua-vao` 11/11, thêm 4 ca (2 thuận, 2 ngược).

**Suy nghĩ:**
- Từ nay độ phủ của đường 1 lượt bằng độ phủ của từ điển mã chốt. Việc của MiniMax và mô hình mạnh là đẩy độ phủ đó lên (768 ứng viên của 16 chương đang chờ soát).
- Hàng chưa có trong từ điển sẽ do máy chủ tự đi bảng (việc kế), để khách vẫn chỉ gọi 1 lượt.

## Bước 11. Trọn Chương 39 (goal CEO 1/12): bốn cổng đo bằng hàng thật

Chi tiết số đo, chỗ sinh lỗi đã sửa, quy trình một chương và kế hoạch cả biểu: `docs/mong-v2/tong-ket-chuong-39.md`.

- Cửa vào khớp cụm hai chiều (#2587); thực thể nút 385/385 dòng 8 số từ hồ sơ đọc một lần (#2588); từ điển 635 tên thị trường do hai mô hình mạnh giải độc lập + trọng tài mô hình thứ ba (#2589, #2590).
- 40 câu khách Ch.39: có kết luận đúng hoặc đưa đúng nhóm 4 số 7/39 → 39/39; kết luận sai 0.
- 635 tên thị trường: kết luận 323 (sai 0), hỏi đúng câu 247, chưa có 65.

## Bước 12. Khâu 2: gói bậc mang câu loại trừ và điểm mơ hồ đã đọc (M-87/M-88)

**Vì sao.** Đo trọn chuỗi 11 món hàng thật cho thấy hai kiểu sai.
- Sai bậc 4: nắp camera máy SMT, giác hút SMC.
- Sai bậc 8: tủ linh kiện, dây thun ESD.

Cả hai cùng một gốc: gói không mang câu quyết định.
- Gói 4 số cho 39.26 chỉ có số đếm `CHU_GIAI_CHUONG: conLai 53`, không có Chú giải 2(s) Chương 39.
- Gói chọn con không nối hồ sơ đọc một lần, nên không có điểm mơ hồ "dùng cho công nghiệp".

**Làm.**
- `lib/tri-thuc/loai-tru.js` rút câu loại trừ từ bảng cạnh nghĩa M-33 (`LOAI_SANG` đã KHOP), nạp bằng `napNghiaCanh` của Sổ vết. Không gõ cứng danh sách.
- `goiBac` bậc 4 đưa:
  - `soatLoaiTru`: không bỏ mục, chỉ rút chữ;
  - `chuGiaiDich`: Phần XVI 1(g), Chú giải 2 Phần XVI, …
- `goiBac` chọn con đưa, lấy từ `lib/tri-thuc/ho-so-doc.js`:
  - `diemMoHo`, `giaiChong`;
  - điều kiện từng dòng con, kèm nguyên văn nguồn (`nguonDieuKien`).
- `kiem_vet` đòi bước chọn nhóm 4 số trích ít nhất một câu loại trừ.
- Cửa vào nhắc `dinh_danh_hang` khi câu có mã model mà không ra thực thể.

**Đo** (MiniMax 3.1 Flash, một lượt mỗi món, nên nhiễu lớn):
- Dây thun: sửa được, ra 39269059.
- Vòng đeo tay: 2/3 lượt đúng. Bản giữa, chưa có `nguonDieuKien`, chỉ đúng 1/3 lượt, vì dòng "đồ phụ trợ may mặc" thiếu chữ chú giải chi tiết.
- Tủ linh kiện, con lăn: chưa đổi.
- Hai ca bậc 4: chỉ rời 39.26 khi cửa vào chạy thật.
  - Nắp camera đi sang 84.79, hoặc 84.86 khi cửa vào chạy thật.
  - Giác hút: hết lượt khi đang đọc 84.14.

**Suy nghĩ.**
- Bài đo `~/tu-dien/moc-ba-cua.py` có ba lỗi lấn hết tác dụng của sửa:
  1. `timTriThuc` thành bất đồng bộ từ M-88 mà bài đo không `await`, nên `tim_ma` luôn trả `{}`. Mô hình liền chép ứng viên mẫu `["3926","3304"]` trong lời hệ thống. Vì vậy mọi món mốc trước đều rơi vào 39.26.
  2. Mô hình hay thừa một dấu `}` ở `tra_loi`. Bài đo lấy tới dấu `}` cuối cùng nên ghi SAI_KHUON tới hết 14 lượt.
  3. Trần 14 lượt.
- Phải sửa bài đo trước khi dùng số này để quyết. QT đã sửa `~/tu-dien/moc-ba-cua.py` ngày 01/12 (chờ cửa vào, JSON chịu ký tự thừa, bỏ ứng viên mẫu, 20 lượt) và sẽ tự đo lại.


## Bước 13. Trọn Chương 84 + 85 (goal CEO 1/12)

Chi tiết và số đo ở `tong-ket-chuong-84-85.md`. Tóm tắt:
- **Bốn cổng đạt.** 2.646 tên: 1.165 kết luận, sai 0; hỏi đúng 1.148/1.153. Câu khách Ch.84/85: kết luận đúng 42, sai 0; đúng nhóm 154/155 (đo trong mẫu). Ch.39 không tụt.
- **PR:** #2593 (thực thể nút), #2595 (từ điển đợt 1 + luật cùng chữ khác kết quả), #2596 (từ điển đủ trọng tài, gỡ 149 tên tổng hợp).
- **Chỗ sinh lỗi mới:**
  - cùng chữ khác chương;
  - "bên thắng là bên hỏi";
  - trọng tài không độc lập;
  - tên tổng hợp ở bước gom tên;
  - đồng thuận mà khác tờ khai.
  Đã thành bước trong quy trình và công cụ dùng chung.
