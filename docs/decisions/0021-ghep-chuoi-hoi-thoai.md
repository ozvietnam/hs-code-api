# ADR-0021 — Ghép chuỗi hội thoại: một bộ điều phối nối thứ tự đọc, cửa câu hỏi, bộ đi bậc và luật dừng; nối vào đường khách sau cờ, hỏi dữ kiện trước khi gọi động cơ

- **Trạng thái:** CEO Anh Thắng chỉ đạo ngày `13/12/2026` ("thấy cần thiết phải làm thì làm đi", rồi đặt mục tiêu "bật cờ ra khách, test thẳng trên chatbot.uythacnhapkhau.com"). Có hiệu lực khi Quản trị dự án duyệt gộp PR mang tệp này. Cờ mặc định tắt trong mã; việc bật trên máy thật là quyết định của CEO, ghi ở mục "Bật trên máy thật".
- **Liên quan:** [ADR-0012](0012-di-bang-may-di-llm-tra-loi.md), [ADR-0016](0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md), [ADR-0018](0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md), [ADR-0019](0019-cua-hop-nhat-cau-hoi.md), Luật `L1`, `L2`, `L3`, `L5` của [`docs/luat-duong-khach.md`](../luat-duong-khach.md).
- **Khế ước:** [`docs/hop-dong/s9-ghep-chuoi.md`](../hop-dong/s9-ghep-chuoi.md). **Mã:** `lib/tri-thuc/ghep-chuoi.js`, `lib/tri-thuc/noi-ghep-chuoi.js`. **Thước đo:** `scripts/do-hoi-thoai.mjs`.

## Bối cảnh

Từng mảnh đã có và đo riêng thì tốt: thứ tự đọc đưa nhóm đúng vào 5 nhóm đầu ở `2.033` trên `2.393` ca; luật dừng S7 không chốt sai; cửa S8 cho câu dữ kiện có căn cứ. Nhưng thước đo hội thoại đầu tiên (PR #3012, `1.815` ca, khách trả lời hoàn hảo) cho thấy **ghép lại thì gần như không chạy**: chốt đúng `7` ca, bảng trả lời có mã đúng ở `794` ca, mã đúng rơi khỏi bảng ở `882` ca, chuyển chuyên gia `132` ca.

Nguyên nhân, đo trên mẫu `182` ca: máy chỉ hỏi tổng cộng `4` câu. Cầu nối S7 chỉ gọi bộ đi bậc; ở bậc nhóm 4 số bộ đi bậc chỉ có câu "chọn nhóm nào", là câu tham chiếu nên bị lọc đúng luật. Kho câu hỏi dữ kiện (cửa S8) và thứ tự đọc không được dùng.

## Quyết định

1. **Một bộ điều phối duy nhất, không thêm kho.** `chayMotLuotGhepChuoi` định thứ tự gọi các mảnh đã có: bộ đi bậc tự đi trước; không chốt được thì lấy cửa sổ `5` nhóm đầu của thứ tự đọc, hỏi câu của cửa S8, áp dữ kiện đứng được, rồi giao luật dừng S7. Mỗi lượt là hàm thuần của sổ ca.
2. **Bằng chứng khẳng định thắng loại trừ.** Bộ đi bậc chốt được bằng vết tới bậc 8 thì dùng kết quả đó. Bộ ghép chuỗi không bao giờ tự chốt.
3. **Cô lập bằng loại trừ chưa phải bằng chứng khẳng định.** Một nhóm còn lại sau khi loại các nhóm khác trong cửa sổ chỉ được giao cho bộ đi bậc đi tiếp; nó chưa được coi là đã chứng minh, và cách cô lập luôn được ghi lại.
4. **Dữ kiện bác cả cửa sổ thì trượt cửa sổ.** Đó là bằng chứng nhóm đúng nằm ngoài: loại cả cửa sổ bằng chính dữ kiện đó, lấy các nhóm kế tiếp của thứ tự đọc. Hết thứ tự đọc thì báo hết ứng viên.
5. **Thêm người trả lời đối kháng vào thước đo.** `DOI_KHANG` trả lời bừa các câu mà không lựa chọn nào giữ mã đúng. `chotSai` của nó phải bằng `0`: đó là phép thử xem chỉ bằng câu trả lời, máy có bị dắt tới một mã sai không.
6. **Câu hai vế với lựa chọn Có / Không không được hỏi.** Thử trên tên hàng thật lộ ra câu dạng "là A, hay là B?" mà lựa chọn lại là Có / Không; cửa S8 lọc loại câu này với lý do `CAU_HAI_VE`.
7. **Nối vào `/api/classify` sau cờ `HS_GHEP_CHUOI`, mặc định tắt, theo kiểu hỏi trước.** Khi bật, chỉ lượt của **kênh chữ tự do qua Cổng** (chatbot Lễ tân) được xét: còn câu dữ kiện đáng hỏi thì trả ngay `NEED_FACTS` kèm **một** câu, không gọi động cơ; hết câu thì động cơ chạy như cũ, nhận tên hàng kèm từng cặp câu hỏi và câu trả lời, và phản hồi mang thêm khối `ghepChuoi`. Không thêm `status` mới. Lượt ERP, lượt công khai, debug và bench không bị đụng.
8. **Kênh chữ tự do được dựng lại từ đầu mỗi lượt.** Cổng nối câu trả lời của khách vào tên hàng ("… | Bổ sung: …") và không gửi dữ kiện có khoá, nên đầu nối tách các lần bổ sung, chạy lại từng lượt và đọc câu trả lời bằng luật tất định (nhãn lựa chọn, có / không, số kèm đơn vị). Đọc được thì thành dữ kiện với bằng chứng là chính chữ khách; không đọc được thì ghi "không rõ" để câu đó không bị hỏi lại.

## Số đo (13/12/2026, `scripts/do-hoi-thoai.mjs --buoc=1`, bộ `thu-sach-hai-phan`, `1.815` ca, 0 lượt LLM)

Bản "sau" đo tại commit `85dbc4d69`, cây làm việc sạch. Bản "trước" mở đầu ngắn là số của PR #3012; bản "trước" mở đầu đầy đủ đo tại `034e50557` (phần mã của đường cũ không đổi giữa hai commit).

| Khách hoàn hảo (`TIEN_TRI`) | Mở đầu ngắn, trước | Mở đầu ngắn, sau | Mở đầu đầy đủ, trước | Mở đầu đầy đủ, sau |
|---|---|---|---|---|
| Chốt sai | `0` | `0` | `0` | `0` |
| Chốt đúng mã | `7` | `6` | `2` | `12` |
| Bảng trả lời có mã đúng | `794` | `1.229` | `1.093` | `1.533` |
| Mã đúng rơi khỏi bảng | `882` | `557` | `715` | `270` |
| Chuyển chuyên gia | `132` | `23` | `5` | `0` |
| Tổng số câu máy hỏi | chưa báo | `4.012` | `13` | `4.800` |
| Ca không được hỏi câu nào | chưa báo | `449` | `1.804` | `282` |

| Khách đối kháng (`DOI_KHANG`), sau | Mở đầu ngắn | Mở đầu đầy đủ |
|---|---|---|
| **Chốt sai** | **`0`** | **`0`** |
| Chốt đúng mã | `7` | `15` |
| Bảng trả lời có mã đúng | `1.225` | `1.524` |
| Mã đúng rơi khỏi bảng | `551` | `267` |
| Chuyển chuyên gia | `32` | `9` |

Khách im lặng (`IM_LANG`, đo tại `034e50557`): `0` chốt sai, `0` chốt đúng, bảng có mã đúng `1.238`, mã đúng rơi khỏi bảng `556`, chuyển chuyên gia `21`.

Đọc số:

- **An toàn giữ nguyên:** `0` chốt sai ở mọi cấu hình, kể cả khi khách trả lời bừa.
- **Máy đã hỏi, và mã đúng ở lại trong bảng nhiều hơn hẳn:** với mở đầu ngắn, ca có mã đúng trong bảng từ `794` lên `1.229`.
- **Số ca chốt đúng gần như chưa đổi.** Với mở đầu ngắn còn thấp hơn một ca (`6` so với `7`): ca mà bộ đi bậc cần hỏi vài câu của riêng nó rồi mới chốt, nay đi đường loại trừ trước. Chốt được phụ thuộc hai thứ S9 không tự giải: độ phủ câu hỏi tách đối thủ (thẻ #3010) và chặng 6, 8 số (thẻ #3017).
- **`TIEN_TRI` đánh giá thấp.** Nó chỉ biết mã đúng; gần một nửa số câu máy hỏi (`1.968` trên `4.012`) là câu phân biệt hai nhóm đều không phải nhóm đúng, và nó trả lời "không rõ". Số sát thực tế cần người trả lời đọc mô tả thật (`MO_HINH`), chưa đo.

## Thử trên tên hàng thật trước khi bật (13/12/2026, đầu nối bật, phễu thật)

Sáu tên hàng kiểu khách gõ ("thép cuộn cán phẳng", "bóng đèn led", "áo thun nam cotton", "gioăng cao su cho máy bơm", "sữa chua uống", "máy khoan cầm tay dùng pin"): năm tên được hỏi ngay một câu dữ kiện, một tên không có câu để hỏi nên động cơ chạy như cũ. Lượt đầu mất khoảng `11` giây vì nạp dữ liệu; các lượt sau từ `0,1` đến `0,2` giây. Lần thử này lộ ra câu hai vế nêu ở quyết định 6.

## Bật trên máy thật

- CEO ra lệnh bật ngày `13/12/2026` để thử trực tiếp trên chatbot. Người bật là Quản trị máy chủ, bằng biến môi trường `HS_GHEP_CHUOI=on` rồi triển khai lại; trong mã cờ vẫn mặc định tắt.
- **Khách sẽ thấy gì:** với phần lớn tên hàng, chatbot hỏi lần lượt từng câu dữ kiện (tối đa bốn lượt) trước khi đưa gợi ý mã của động cơ. Trả lời nhanh hơn ở các lượt hỏi (không gọi mô hình), nhưng khách phải trả lời thêm câu.
- **Tắt lại:** bỏ biến môi trường và triển khai lại. Khi tắt, đầu ra của `/api/classify` trùng với bản trước khi có đầu nối.
- **Chưa làm trước khi bật, theo lệnh thử thẳng của CEO:** chạy bóng (Luật `L5`) và phép đo với người trả lời `MO_HINH`. Hai việc này vẫn nằm trong phiếu giao việc.

## Hệ quả

- Tầng hội thoại có một đường chạy thật từ mô tả tới câu hỏi dữ kiện, đo được bằng một thước đo.
- Thước đo có thêm phép thử an toàn `DOI_KHANG` và tuỳ chọn `--dieu-phoi=ghep-chuoi`.
- Việc đo bằng `MO_HINH` và các phần còn thiếu giao đội agy theo phiếu [`docs/giao-viec/mui-s9-ghep-chuoi.md`](../giao-viec/mui-s9-ghep-chuoi.md).

## Giới hạn đã biết

- **Đọc câu trả lời từ chữ tự do là luật thô.** Khách trả lời dài, trả lời hai ý, hoặc trả lời câu khác thì dữ kiện thành "không rõ"; chữ khách vẫn vào mô tả cho phễu và động cơ đọc.
- **Câu của sổ tay chưa được người rà theo góc nhìn khách.** Ngoài câu hai vế có thể còn dạng câu khó trả lời khác; cần theo dõi câu thật trên chatbot sau khi bật.
- **Phạm vi kênh nhận theo danh sách trắng của thân yêu cầu** (chỉ tên hàng, chất liệu, công dụng), vì Cổng chưa gửi danh tính ứng dụng xuống. Bản đầu dùng danh sách chặn và bị người soát bắt: đường mặc định của ERP gửi `attributes` có `evidence` và `auto`, lọt qua danh sách chặn. Hệ quả của danh sách trắng: lượt chatbot có kèm thương hiệu hoặc model không được hỏi trước; ứng dụng khác gọi Cổng chỉ với tên hàng thì có.
- Không có đường lùi từ chặng 6, 8 số; chưa có thao tác đính chính; hàng bộ và hàng kèm phụ kiện chưa xử lý; câu hỏi mở cho nét còn thiếu của Bước 0 chưa đi qua được luật câu hỏi S7. Chi tiết ở khế ước mục 9.
- Lượt đầu sau khi máy khởi động chậm vì nạp dữ liệu; chưa làm nóng sẵn.
- Bộ đo là thông báo phân loại, chưa phải phân bố hàng của khách thật.
