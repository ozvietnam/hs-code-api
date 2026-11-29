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
