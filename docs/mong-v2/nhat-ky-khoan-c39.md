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
