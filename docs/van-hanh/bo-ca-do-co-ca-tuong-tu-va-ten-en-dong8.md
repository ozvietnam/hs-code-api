# Bộ Ca Đo Hai Cờ `HS_CA_TUONG_TU` (`#3181`) và `HS_TEN_EN_DONG8` (`#3176`) Trên Cổng Thật

> **Mục tiêu:** Cung cấp bộ ca đo công khai, không chứa dữ liệu khách hàng (`0` PII, `0` tờ khai Oz), để QT (quản trị máy thật) chỉ cần bật từng cờ trên chuỗi mô hình production (`Cổng thật`) và đối chiếu trực tiếp trước khi quyết định bật mặc định theo Luật L1/L7 (`docs/luat-duong-khach.md`).
> **Nền đo đối chứng:** `origin/main` @ `270da73cb` (`21/12/2026`). Cả hai cờ hiện **mặc định TẮT** trong `data/luat/bang-co.json` (`doiQuyetDinhLLM: true`).

---

## 1. Cờ `HS_TEN_EN_DONG8` (`#3176`)

- **Cơ chế (`lib/tri-thuc/ghim-toa-do.js`):** Khi bật (`1`/`on`/`true`/`yes`), `chu('en:<mã>')` của dòng `8` số đọc cột tiếng Anh chính thức trong `data/bieu-thue/2026.04.05/bieu-chinh.jsonl.gz` (nguồn `bieu-chinh`) thay vì lặp lại tên HS6 (vốn bị `goiBac` xoá vì trùng). Tên bậc `6` số và tiêu đề không mã giữ nguyên.
- **Đường chạy THẬT đọc `HS_TEN_EN_DONG8` trên `origin/main` `270da73cb`:**
  - Tất định: `HS_TEN_EN_DONG8=1 node scripts/test-ten-en-dong8.mjs` (`8` ca cục bộ đạt; PR `#3176` đã gộp với `15` kiểm tra xanh, `0` đỏ).
  - API nội bộ kín (không gọi LLM, không nằm trong allowlist công khai `lib/public-access.js`): **`GET /api/goi-bac?nut=<mã>`** (`api/dataset.js:436-455`) với `HS_TEN_EN_DONG8=off` rồi `=on`.
  - Bộ gọi LLM thật nhận trường `goiBac.luaChon[].en`: **`taoBoChonMiniMax`** (`lib/tri-thuc/bo-di-bac/bo-chon.js:409`).
  - **Cảnh báo tránh `0-delta` giả:** Trên `origin/main` `270da73cb`, `HS_TEN_EN_DONG8` **chưa** nối vào `POST /api/classify` (bóng nền `lib/tri-thuc/bong-pheu-h4.js:225` không truyền `taoBoChonMiniMax` và không trả ra phản hồi khách) và **chưa** được đọc bởi `scripts/do-hoi-thoai.mjs --nguoi=TIEN_TRI`. Không chạy hai đường đó để chấm cờ `HS_TEN_EN_DONG8` cho tới khi có PR nối dây riêng.

### Bộ 9 nút công khai để đo (6 nút đổi + 3 nút đối chứng không đổi)

| Nút `nut` (`GET /api/goi-bac`) | Mô tả hàng thử nghiệm (dùng khi gọi `taoBoChonMiniMax`) | Khi cờ TẮT (`off`, số dòng `en` ở `goiBac`) | Khi cờ BẬT (`on`, số dòng `en` ở `goiBac`) | Ví dụ tên tiếng Anh khi bật (dòng `8` số hoặc ghi rõ bậc khác) | Kết quả mong đợi |
|---|---|---:|---:|---|---|
| `847130` | Máy tính xách tay màn hình 14 inch, dưới 10 kg | `0/2` | `2/2` | `84713020`: `Laptops including notebooks and subnotebooks`; `84713090`: `Other` | Giữ đúng `84713020`, không hỏi lặp tiêu chí HS6 đã rõ |
| `610910` | Áo thun cotton dệt kim tay ngắn cho nam | `0/2` | `2/2` | `61091010`: `For men or boys`; `61091020`: `For women or girls` | Chọn `61091010`, phân biệt rõ nam/nữ nhờ nhãn tiếng Anh |
| `850440` | Bộ sạc ắc quy công suất 150 kVA | `1/5` | `5/5` | `85044020`: `Battery chargers having a rating exceeding 100 kVA` | Đúng nhánh `85044020`, không lệch sang dòng bộ sạc nhỏ |
| `392690` | Phao nhựa dùng cho lưới đánh cá | `5/8` | `8/8` | `39269010`: `Floats for fishing nets` | Chọn `39269010` rõ ràng, không rơi `39269099` |
| `851762` | Thiết bị chuyển mạch điện thoại văn phòng | `4/6` | `6/6` | `85176230`: `Telephonic or telegraphic switching apparatus` | Giữ đúng `85176230`, giảm nhập nhằng trong nhóm `851762` |
| `8413701` | Máy bơm nước ly tâm trục ngang, đường kính cửa hút 150 mm | `0/2` | `2/2` | `84137011`: `With an inlet diameter not exceeding 200 mm`; `84137019`: `Other` | Chọn đúng `84137011`, tách biệt dòng ngưỡng đường kính cửa hút |
| `940511` | Đèn LED gắn trần dùng cho phòng mổ bệnh viện (đối chứng) | `2/2` | `2/2` | `94051110`: `Luminaires for operating rooms` | Không suy giảm so với cờ tắt |
| `841370` | Máy bơm nước ly tâm trục ngang một tầng cánh (đối chứng nút trung gian `7` chữ số, nguồn `ten-nut`) | `5/5` | `5/5` | `bieu:8413701` (nút `7` số, `ten-nut`): `Single stage, single suction horizontal shaft water pumps suitable for belt drive or direct coupling, other than pumps with shafts common with the prime mover:` | Không suy giảm so với cờ tắt |
| `870829` | Bộ phận dây đai an toàn ô tô (đối chứng) | `3/3` | `3/3` | `87082920`: `Parts of safety seat belts` | Không suy giảm so với cờ tắt |

- **Chỉ số so sánh khi bật `HS_TEN_EN_DONG8`:**
  1. Trên `GET /api/goi-bac?nut=<mã>`: số mục `luaChon[].en` tăng đúng ở `6` nút đổi (`847130`, `610910`, `850440`, `392690`, `851762`, `8413701`) và không mất mục ở `3` nút đối chứng (`940511`, `841370`, `870829`).
  2. Trên `taoBoChonMiniMax` (khi chạy trên `Cổng thật`): tỉ lệ chọn đúng nhánh `8` số không giảm, không tăng số ca `DUNG_HOI` thừa và không tăng số ca chốt sai. (Nếu sau này nối vào `do-hoi-thoai.mjs` thì theo dõi `dung8So`, `chotSai`, `cauBay` — lưu ý `do-hoi-thoai.mjs` không có trường `dung6So`.)
  3. Kiểm ngược: `ghim('en:84713020', 'portable, weighing not more than 10kg')` phải trả `ok: false` (`lyDo: 'KHONG_NGUYEN_VAN'`) khi cờ bật (tên HS6 cũ không còn ghim vào dòng `8` số).
  4. Độ trễ nạp lần đầu `bieu-chinh.jsonl.gz` (chỉ đọc `1` lần trong tiến trình rồi cache).

---

## 2. Cờ `HS_CA_TUONG_TU` (`#3181`)

- **Cơ chế (`lib/tri-thuc/ca-tuong-tu.js` + `lib/engine-loop.js`):** Khi bật (`1`/`on`/`true`/`yes`), `gather()` tìm phán quyết EU EBTI (`data/phan-quyet/ebti-en`, lớp `TIEN_LE`) theo `product.nameEn` do vòng `1` đọc ra. Tối đa `3` nhóm `4` số có phần phiếu từ `0,15` được thêm vào **cuối** danh sách nhóm (nạp chú giải) và thêm khối `PHIẾU PHÁN QUYẾT EU ... CHỈ THAM KHẢO` vào gói vòng `2`. Không tự chốt nhóm (L3).
- **Chú ý điều kiện đo:** Cờ chỉ kích hoạt khi vòng `1` xuất `product.nameEn` không rỗng; tắt cờ trả gói vòng `2` trùng byte với `origin/main` và không có `dossier.caTuongTu` hay `engine.phases.caTuongTuMs`.

### Bộ 10 ca hàng công khai để đo qua `Cổng thật` (`POST /api/classify`, trường bắt buộc `tenHang`)

| Mã ca | Giá trị `tenHang` gửi `POST /api/classify` | `nameEn` tham chiếu (từ vòng `1`) | Nhóm `4` số EBTI kéo ra (`soCa, tyLe` đo trên `270da73cb`) | Kết quả mong đợi khi cờ BẬT |
|---|---|---|---|---|
| `CT-01` | Ốp lưng điện thoại bằng nhựa có nam châm hút | `smartphone case of plastics with magnets` | `3926(13, 0.651)`, `4202(4, 0.194)`, `8505(3, 0.155)` | Khối phiếu có `3926`; nếu vòng `1` nghiêng `4202` thì vòng `2` có thêm chú giải `3926` để tự xét lại (không tự chốt cứng) |
| `CT-02` | Tai nghe không dây bluetooth nhét tai | `wireless earbuds bluetooth` | `8518(13, 0.637)`, `8517(7, 0.363)` | Vòng `2` cân nhắc giữa `8518` và `8517` kèm căn cứ chú giải VN |
| `CT-03` | Nồi cơm điện xách tay dung tích 1,8 lít | `portable electric rice cooker 1.8l` | `8516(10, 0.484)`, `8419(6, 0.327)` | Giữ đúng `8516`, không bị `8419` kéo lệch |
| `CT-04` | Bình giữ nhiệt chân không bằng thép không gỉ | `stainless steel insulated vacuum flask` | `9617(13, 0.681)`, `7326(7, 0.319)` | Kéo đúng `9617`, phân biệt rõ với đồ thép thông thường `7326` |
| `CT-05` | Bộ pin lithium-ion 48V cho xe đạp điện | `lithium ion battery pack 48v for electric bicycle` | `8507(18, 0.898)` | Hội tụ mạnh `8507` (đối chứng thuận) |
| `CT-06` | Đèn LED âm trần vỏ nhôm | `led ceiling downlight lamp aluminum housing` | `9405(19, 0.948)` | Hội tụ mạnh `9405` (đối chứng thuận) |
| `CT-07` | Máy bơm nước ly tâm dẫn động động cơ điện | `centrifugal water pump electric motor` | `8413(20, 1)` | Hội tụ mạnh `8413` (đối chứng thuận) |
| `CT-08` | Túi đóng gói màng đa lớp polyethylene | `polyethylene laminated packaging pouch bag` | `3923(17, 0.868)` | Kéo đúng `3923` (khớp bài toán thực tế `#3148`) |
| `CT-09` | Ly cà phê bằng gốm sứ tráng men | `ceramic coffee mug glazed` | `6911(11, 0.553)`, `6912(9, 0.447)` | Gói có cả `6911` và `6912` để hỏi/phân biệt sứ hay gốm khác |
| `CT-10` | Cáp sạc USB Type-C lõi đồng | `usb type c charging cable copper conductors` | `8544(20, 1)` | Hội tụ mạnh `8544` (đối chứng thuận) |

### Ca ngược bắt buộc (kiểm an toàn)
- **`CT-REV-1` (không có `nameEn`):** Mô tả tối giản hoặc ép vòng `1` trả `nameEn: ""` → dù cờ bật vẫn không được xuất khối `PHIẾU PHÁN QUYẾT EU` và không có `dossier.caTuongTu`.
- **`CT-REV-2` (đóng cờ quay lui):** Tắt `HS_CA_TUONG_TU` rồi gọi lại `CT-01` → không còn `dossier.caTuongTu`, không còn `engine.phases.caTuongTuMs`, gói vòng `2` khớp như trước khi bật.

- **Chỉ số so sánh khi bật `HS_CA_TUONG_TU` (so với mốc `off` trên cùng chuỗi mô hình prod):**
  1. Tỉ trọng đúng nhóm `4` số (`dung4So`) và đúng mã `8` số (`dung8So`) trên bộ `10` ca trên + bộ chuẩn máy thật (so mốc lịch sử ghi ở `data/luat/bang-co.json`: `235/531`).
  2. Số ca bị `HS_CA_TUONG_TU` kéo lệch nhóm (bắt buộc `0` ca bị kéo sai từ nhóm đúng sang nhóm sai do án lệ EU).
  3. Độ trễ trung vị `engine.phases.caTuongTuMs` và mức tăng bộ nhớ RAM khi nạp `data/phan-quyet/ebti-en` lần đầu (tiêu chí trong `bang-co.json`: phải gọn bộ nhớ nạp kho).
  4. Mức tăng độ dài gói vòng `2` (ký tự / token) và chi phí gọi LLM trên `Cổng thật`.
  5. Mọi giải trình trả khách phải giữ nhãn tham khảo (không dùng phán quyết EU làm căn cứ pháp lý Việt Nam).

---

## 3. Quy trình đo khuyến nghị cho QT trên máy thật

1. **Đo `HS_TEN_EN_DONG8` (đường đã nối thật trên `270da73cb`):**
   - Gọi `GET /api/goi-bac?nut=<mã>` với Bearer token nội bộ ở hai chế độ `HS_TEN_EN_DONG8=off` rồi `=on` trên đủ `9` nút Mục 1; lưu số lượng `luaChon[].en`, kiểm ngược `ghim('en:84713020', ...)`, và độ trễ nạp lần đầu.
   - Chạy `taoBoChonMiniMax` trên `Cổng thật` ở `off` rồi `on` trên `9` ca mô tả Mục 1 để đo tác động LLM thật (không chạy `POST /api/classify` hay `do-hoi-thoai.mjs --nguoi=TIEN_TRI` cho cờ này vì chưa nối dây).
2. **Đo `HS_CA_TUONG_TU` (đường đã nối thật trên `270da73cb`):**
   - Chạy vòng nền `HS_CA_TUONG_TU=off` rồi vòng bật `HS_CA_TUONG_TU=on` trên `POST /api/classify` với body `{"tenHang": "<mô tả>"}` cho `10` ca `CT-01..CT-10` và `2` ca ngược `CT-REV-1/2`; lưu log ẩn danh (`hs`, `status`, `review.needed`, `dossier.caTuongTu`, `engine.phases`, `latencyMs`).
3. **Không bật đồng thời hai cờ ngay lần đầu** để tách đúng tác động từng cờ (Luật L7).
4. **Ngưỡng bật mặc định:** (a) không làm giảm độ đúng ở bộ đối chứng, (b) `0` lỗi rò căn cứ EU làm luật VN, (c) độ trễ & RAM nằm trong ngưỡng dịch vụ máy thật.
