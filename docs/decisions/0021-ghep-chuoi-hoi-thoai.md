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

## Thử trên chatbot thật sau khi bật (14/12/2026)

Cờ được Quản trị máy chủ bật lúc `01:53` ngày `14/12/2026` (giờ Việt Nam), bản chạy `f9a5c21a5`. Ba cuộc hỏi thử trên `chatbot.uythacnhapkhau.com` với tư cách khách vãng lai:

| Khách gõ | Máy hỏi gì ở chặng ghép chuỗi | Kết quả |
|---|---|---|
| thép cuộn cán phẳng không hợp kim, chưa phủ mạ | "cán nóng hay cán nguội?", rồi "chiều rộng bao nhiêu mm?" | sau hai câu, động cơ gợi ý `7208.39` và hỏi tiếp ba thông số (carbon, độ dày, độ bền kéo) |
| bóng đèn led | hai câu dài `223` và `188` ký tự, bị Lễ tân cắt ở `160` ký tự (mất phần lựa chọn) | động cơ gợi ý `8539.52`, và **hỏi lại** đúng câu khách vừa trả lời |
| máy khoan cầm tay dùng pin | bốn câu liền, trong đó **ba câu cùng một ý** ("có phải dụng cụ cầm tay hoạt động bằng khí nén, thủy lực hoặc gắn động cơ…") viết bằng chữ của ba chú giải khác nhau | sau năm tin nhắn khách vẫn chưa có gợi ý mã |

Mỗi lượt hỏi mất khoảng `21` đến `24` giây trên chatbot, dù đầu nối trả lời trong dưới nửa giây (phần còn lại ở Lễ tân và Cổng).

Chạy lại đúng các câu đó trên máy phát triển lộ thêm hai lỗi không nhìn thấy trên màn hình: câu trả lời trần ("có", "1200 mm") lọt vào chữ tìm nhóm và làm đổi cửa sổ giữa chừng (trái luật G1 ở tầng đầu nối); và một câu chọn giữa hai vế không có dấu phẩy ("Là bóng đèn (…) hay nguồn sáng LED?") với lựa chọn Có / Không lọt qua bộ lọc.

**Sửa (cùng sau cờ `HS_GHEP_CHUOI`, không thêm cờ):**

1. Quy tắc **G8** của khế ước S9: không hỏi lại cùng một câu.
2. Đầu nối không hỏi câu dài quá `160` ký tự ở kênh chữ tự do.
3. Câu hỏi của động cơ trùng chữ với câu khách đã được hỏi bị bỏ khỏi phản hồi.
4. Câu trả lời trần không vào chữ tìm nhóm.
5. Bộ lọc câu hai vế của cửa S8 bắt thêm dạng không dấu phẩy (trên `3.265` câu phân biệt của sổ tay: từ `87` lên `197` câu bị lọc; đếm bằng kịch bản tạm, không phải thước đo chính thức).

**Số đo trước và sau bản sửa** (`scripts/do-hoi-thoai.mjs --buoc=1 --dieu-phoi=ghep-chuoi`, bộ `thu-sach-hai-phan`, `1.815` ca, 0 lượt LLM; "trước" tại `f9a5c21a5`, "sau" tại `a2ab178c1`, hai cây làm việc sạch; thước đo không đi qua đầu nối nên chỉ đo mục 1 và mục 5):

| | `TIEN_TRI` mở đầu ngắn, trước | sau | `DOI_KHANG` mở đầu ngắn, trước | sau | `DOI_KHANG` mở đầu đầy đủ, trước | sau |
|---|---|---|---|---|---|---|
| **Chốt sai** | `0` | `0` | `0` | `0` | `0` | `0` |
| Chốt đúng mã | `6` | `6` | `7` | `8` | `15` | `13` |
| Bảng trả lời có mã đúng | `1.229` | `1.229` | `1.225` | `1.223` | `1.525` | `1.524` |
| Mã đúng rơi khỏi bảng | `557` | `557` | `551` | `552` | `267` | `274` |
| Chuyển chuyên gia | `23` | `23` | `32` | `32` | `8` | `4` |
| Tổng số câu máy hỏi | `4.070` | `3.902` | `3.636` | `3.518` | `4.483` | `4.266` |

Đọc số: với khách trả lời đúng, kết quả giữ nguyên từng con số trong khi máy hỏi ít hơn `168` câu. Với khách cố ý trả lời sai, câu trả lời sai nay được áp cho cả các câu cùng chữ, nên mở đầu đầy đủ có thêm `7` ca mã đúng rơi khỏi bảng và bớt `2` ca chốt đúng; số chốt sai vẫn là `0`. Trên chatbot, ca máy khoan từ bốn câu ở chặng nhóm còn một câu.

**Bản đầu của quy tắc G8 đã sai và thước đo bắt được:** bản chỉ so chữ (đo tại `610a9aff0`) làm `7` ca mất mã đúng khỏi bảng ngay với khách trả lời đúng (bảng có mã đúng từ `1.229` xuống `1.222`). Nguyên nhân: thiếu điều kiện "cùng chiều trên một nhóm chung". Bản gộp là bản đã thêm điều kiện đó.

**Chưa sửa, đã ghi ở khế ước mục 9:** câu kỹ thuật khách không biết mà vẫn trả lời (bóng đèn LED: câu về phần tử cấp nguồn); độ trễ mỗi lượt hỏi và việc Lễ tân hỏi một câu riêng trước khi gọi phân loại (thuộc kho của Lễ tân và Cổng).

## Sau khi giao việc cho Lễ tân và Cổng (14/12/2026)

CEO chỉ đạo việc của Cổng và chatbot giao thẳng qua hộp thư `ai-memory`. Hai phiếu gửi lúc 07:55; hai dự án trả lời trong khoảng nửa giờ:

- **Lễ tân (zalo-bot PR #397):** trần hiển thị câu hỏi lên `480` ký tự; lượt chỉ hỏi lại không còn đi qua hàng chờ nền; câu hỏi mở đầu của Lễ tân thu hẹp. Tôi đo lại trên chatbot thật lúc 08:30: ba câu mở đầu nhận câu hỏi của chặng ghép chuỗi sau `0,7`, `0,9` và `1,8` giây (trước đó `21` đến `25` giây); một lượt trả lời tiếp mất `1,6` giây; máy khoan cầm tay không còn bị hỏi câu mở đầu.
- **Cổng (ozplugin PR #767):** trần nối tên hàng lên `1.200` ký tự; đánh thức thợ nền ngay khi có việc; không phục vụ lại kết quả `NEED_FACTS` từ lớp đệm; xác nhận chuyển nguyên `options[]`, `factKey` và khối `ghepChuoi`. Cổng đề xuất trường `traLoiGhepChuoi` cho câu trả lời có khoá.

Phía hs-code-api làm theo: `DAI_CAU_KENH` lên `480`, và nhận `traLoiGhepChuoi` (khế ước S9 mục 8). Một điểm tôi thêm vào đề xuất của Cổng: mỗi mục phải mang nguyên văn lời khách (`chu`), vì khế ước S7 không cho mô hình của bên gọi tự khẳng định dữ kiện mà không có lời khách.

## Thử lại trên chatbot thật sau khi bản `traLoiGhepChuoi` lên (14/12/2026, 11:22)

Ba cuộc hỏi trên `chatbot.uythacnhapkhau.com`, giờ lấy từ dấu thời gian của tin nhắn:

| Mặt hàng | Diễn biến | Kết luận |
|---|---|---|
| máy khoan cầm tay dùng pin | một câu của chặng ghép chuỗi sau `6,9` giây; trả lời "có"; kết quả `8467.21.00` kèm thuế, chính sách sau `5,7` giây | đạt |
| bóng đèn led | ba lượt liên tiếp đều nhận một câu chép nguyên mô tả chú giải dài hơn `200` ký tự; câu thứ ba hỏi về "driver động cơ bước/servo" | **hỏng** |
| thép cuộn cán phẳng không hợp kim, chưa phủ mạ | Lễ tân không gọi phân loại ở tin đầu, hỏi lại tên hàng ở tin hai; ở tin ba gửi tên hàng đã bị viết lại, mất "chưa phủ mạ" và "cán nóng"; máy hỏi chiều rộng dù khách đã ghi "rộng 1200 mm" | hỏng, hai lỗi khác nhau |

**Bóng đèn led là lỗi của chính bản nâng trần lên `480`.** Với trần `160` (đêm 13/12) cùng mặt hàng đi hai câu ngắn rồi ra `8539.52`. Câu ngắn của cửa S8 là câu về một đặc tính; câu dài là nguyên một đoạn chú giải loại trừ của một nhóm trong cửa sổ. Khách trả lời "không" cho đoạn chú giải đó chỉ loại được một nhóm của một cặp, cửa sổ còn lại toàn nhóm xa mặt hàng, và câu kế tiếp càng lạc đề. Trần `160` vô tình là cái lọc chất lượng câu hỏi; nâng nó theo trần hiển thị của kênh là sai lý do. Sửa: `DAI_CAU_KENH` về `160` và ghi rõ đây là trần độ dễ đọc (`noi-ghep-chuoi@4`). Độ dài chỉ là thước thay thế; thước đúng (câu có hỏi về một đặc tính của hàng hay không) thuộc khế ước chặng đầu sẽ viết sau.

Hai lỗi của ca thép cuộn chưa sửa ở đây: (1) phía Lễ tân (giao qua hộp thư `ai-memory` cho `oz/zalo-bot`); (2) phía hs-code-api: chuỗi hỏi lại một thông số khách đã ghi trong lời mở đầu, vì dữ kiện chỉ được đọc từ câu trả lời cho câu đã hỏi, chưa đọc từ lời mở đầu. Lỗi (2) vi phạm điều `HOI_LAI_DIEU_DA_CO` của khế ước S7 và sẽ có thẻ riêng.

### Chín cuộc hỏi trên chatbot thật (14/12/2026, 11:22 đến 12:20) và quyết định về câu nhận diện

Ngoài ba mặt hàng ở trên, thử thêm sáu mặt hàng thông dụng. Câu đầu tiên khách nhận từ chặng ghép chuỗi:

| Khách gõ | Câu máy hỏi |
|---|---|
| bàn phím máy tính có dây | Hàng có phải là "Máy tính (calculator), máy kế toán, máy tính tiền" không? |
| tai nghe bluetooth không dây | Hàng là bộ điện thoại? |
| ghế văn phòng xoay, khung thép, đệm mút bọc vải | Hàng có phải là "Các loại đệm, đệm ghế loại dài có gắn lò xo…, nếu được trình bày riêng" không? |
| máy khoan cầm tay dùng pin | Hàng có phải là "Dụng cụ cầm tay hoạt động bằng khí nén, thủy lực hoặc gắn động cơ…" không? |
| thép cuộn cán phẳng… rộng 1200 mm | Chiều rộng của hàng là bao nhiêu mm? |

Bốn câu đầu là **câu nhận diện**: máy đọc mô tả của một nhóm khác (hoặc của chính nhóm khách vừa nêu) rồi hỏi khách có phải không. Khách đã nói hàng là gì; hỏi vậy là hỏi lại điều đã có hoặc hỏi điều lạc đề. Số đo cùng ngày nói cùng một ý: với khách trả lời hoàn hảo, loại câu này chiếm phần lớn câu ở bậc nhóm (nguồn `SO_TAY`: 2.693 câu trên 1.815 ca, 858 câu không lựa chọn nào giữ nhóm đúng; số kịch bản nháp) mà chỉ 30 trên 1.239 ca thu về một nhóm. Trên đường khách, động cơ vẫn chạy sau chặng này và quyết nhóm trên chính mô tả của khách, nên các câu đó chỉ thêm lượt hỏi.

**Quyết định:** ở kênh khách, chặng ghép chuỗi chỉ hỏi câu về **đặc điểm của hàng**; câu nhận diện không gửi khách (`CAU_NHAN_DIEN_DE_DONG_CO`, `noi-ghep-chuoi@5`). Câu thứ năm (thông số theo trục) và các câu như "đã lên men chưa" giữ nguyên. Bộ ghép chuỗi và thước đo không đổi: phép lọc nằm ở đầu nối kênh, giống trần độ dài.

Câu nhận diện viết dạng cụm danh từ ("ốp lưng điện thoại bằng nhựa" bị hỏi "Hòm, vali hoặc túi xách tay?") không bắt được bằng chữ, nên thêm phép nhận ra bằng cấu trúc: câu Có / Không mà "Có" chỉ giữ một nhóm không đứng đầu thứ tự đọc (`CAU_HOI_SANG_NHOM_KHAC`). Soi 20 tên hàng thông dụng qua phễu thật trên máy dựng (gọi thẳng `hoiTruocBangGhepChuoi`, không qua chatbot): sau hai phép lọc, 15 tên không còn câu nào của chặng này (tới thẳng động cơ), 5 tên nhận một câu: cán nóng hay cán nguội (thép cuộn); sợi filament hay xơ staple (vải dệt thoi polyester); đã lên men chưa (sữa chua uống); nguồn sáng LED có kèm bộ nguồn không (bóng đèn led); phích cắm hoặc ổ cắm có kèm dây dẫn không (dây cáp điện, câu này chưa hay).

Đã cân nhắc và không chọn: (a) dùng bằng chứng tên mạnh của phễu (`bangChungTen.hang = MANH`) để coi nhóm đứng đầu là đã xác lập. Đo trên 1.815 ca (kịch bản nháp): nhóm đứng đầu có bằng chứng tên mạnh duy nhất ở 89 ca, đúng 80, sai 9; chưa đủ để tự xác lập nhóm. (b) Hỏi xác nhận theo chữ của chính nhóm: `chotSai` khác `0` với người trả lời đối kháng và số câu gần gấp đôi (ghi ở thẻ #3056).

## Chặng đầu: câu nhận dạng nhóm và luật không chốt khi nhóm do khách nhận dạng (14/12/2026, quy tắc G10 và G11)

**Việc phải giải.** Sau khi chặng 4 → 6 → 8 số được gỡ ba chỗ nghẽn (cho sẵn nhóm đúng: `1.457` trên `1.692` ca chốt đúng, `0` ca chốt sai), cả chuỗi tính từ lời mở đầu của khách vẫn chỉ chốt đúng `12` trên `1.815` ca. Chỗ nghẽn nằm ở chặng đầu, từ lời khách tới nhóm 4 số.

**Nguyên nhân gốc** (số chính thức, `main` `96f9ba5fd`, `scripts/do-hoi-thoai.mjs --buoc=1 --dieu-phoi=ghep-chuoi --nguoi=TIEN_TRI`, `1.815` ca, 0 lượt LLM):

| Nhóm đúng đứng ở đâu trong thứ tự đọc | Số ca | Kết cục |
|---|---|---|
| đứng đầu | `895` | giữ được trong bảng `892` |
| thứ 2 tới 5 | `343` | giữ được trong bảng `340` |
| thứ 6 tới 40 | `295` | **mất cả `295`** |
| không có trong thứ tự đọc | `282` | mất `261`, chuyển chuyên gia `21` |

1. **Máy chỉ có câu loại trừ từng cặp, không có câu hỏi thẳng hàng là gì.** Trong `1.238` ca nhóm đúng nằm ở 5 nhóm đọc đầu, hỏi hết câu chỉ `29` ca thu về một nhóm; `1.096` ca còn từ ba nhóm; `872` ca dừng vì hết câu. `1.983` trên `4.051` câu đã hỏi là câu mà không lựa chọn nào đúng với hàng.
2. **Khách không có cách nói "không cái nào trong số này".** Cửa sổ chỉ trượt khi một dữ kiện bác cả cửa sổ, việc gần như không xảy ra, nên `295` ca nhóm đúng đứng thứ 6 tới 40 mất hết.
3. **Kết quả chốt của cả chuỗi đang an toàn chỉ vì chặng đầu hiếm khi thu được về một nhóm.** Loại trừ chỉ đúng khi danh sách ứng viên có chứa nhóm đúng; làm cho chặng đầu thu hẹp tốt hơn mà không đổi luật chốt thì lộ ngay lỗ hổng này (đo ở dưới: `23` ca).

**Quyết định.** Thêm hai quy tắc vào khế ước S9, sau tuỳ chọn `nhanDangNhom` của `chayMotLuotGhepChuoi`, **mặc định tắt**; đầu nối đường khách chưa bật.

- **G10, hỏi thẳng hàng là gì.** Một câu chọn một cho cửa sổ: nhãn mỗi lựa chọn là nguyên văn chữ của nhóm trong biểu thuế (quy tắc 1), cộng lựa chọn "Không mô tả nào ở trên đúng" giữ các nhóm chờ xét. Chọn một nhóm thì còn đúng nhóm đó; chọn "không mô tả nào" thì cửa sổ trượt; "không rõ" thì quay về câu loại trừ. Câu này đi một mình và đi trước.
- **G11, nhóm do khách nhận dạng thì không chốt.** Lựa chọn của khách không phải bằng chứng độc lập về hàng. Ca có câu trả lời nhận dạng (chọn một nhóm, hoặc "không mô tả nào") mà vết đạt tới bậc 8 thì lối ra là **một mã 8 số kèm điều kiện** "nếu hàng đúng mô tả của nhóm đó", không phải `CHOT`. Muốn chốt thật cần một nguồn xác nhận hàng độc lập với lựa chọn của khách; nguồn đó là việc tiếp theo.

**Số đo sau** (số chính thức, cây sạch ở commit `7ad9e270e`, cùng lệnh, thêm `--nhan-dang-nhom`; tắt tuỳ chọn thì mọi số trùng `main`: `chotDung=12`, `coDieuKienChua=1220`, `coDieuKienLot=558`, `chuyenGia=25`, `tongCauHoi=4051`):

| Số, `1.815` ca | `TIEN_TRI` tắt | `TIEN_TRI` bật | `DOI_KHANG` bật | `IM_LANG` bật |
|---|---|---|---|---|
| `chotSai`, `treo`, `cauThamChieu`, `duKienKhongBangChung` | `0` | `0` | `0` | `0` |
| đi tới **đúng mã 8 số** (`chotDung` cộng `motMaDung`) | `12` | **`874`** | `874` | `0` |
| một mã kèm điều kiện mà mã sai (`motMaSai`) | không có | `1` | `23` | `0` |
| `coDieuKienChua` (gồm cả `motMaDung`) | `1.220` | `1.273` | `1.273` | `1.238` |
| `coDieuKienLot` | `558` | `395` | `81` | `556` |
| `chuyenGia` | `25` | `146` | `460` | `21` |
| tổng số câu đã hỏi | `4.051` | `6.092` | `6.119` | `6.525` |

Trên `1.692` ca còn lại sau khi bỏ `123` ca mã 8 số đúng không còn trong biểu hiện hành (`--bo-ma-cu`, `TIEN_TRI`):

| Số, `1.692` ca | tắt | bật |
|---|---|---|
| đi tới đúng mã 8 số | `12` | **`874`** |
| `motMaSai` | không có | `0` |
| `coDieuKienChua` | `1.132` | `1.266` |
| `coDieuKienLot` | `523` | `286` |
| `chuyenGia` | `25` | `139` |
| nhóm đúng trong 5 nhóm đọc đầu, thu về đúng một nhóm | `27` trên `1.148` | `1.148` trên `1.148` |
| nhóm đúng đứng thứ 6 tới 40, giữ được | `0` trên `278` | `222` trên `278` |

Cùng `1.692` ca nhưng lời mở đầu là mô tả đầy đủ của hàng thay cho tên khai (`--mo-dau-day-du`, `TIEN_TRI`): đi tới đúng mã 8 số từ `19` lên **`1.132`**, `motMaSai=0`; `coDieuKienChua` từ `1.422` lên `1.520`; `coDieuKienLot` từ `251` xuống `104`; `chuyenGia` từ `0` lên `68`. Khách tả hàng càng đủ thì nhóm đúng càng hay nằm trong thứ tự đọc, và câu nhận dạng càng có đất dùng.

Đọc các số này:

- **Soát độc lập** (`mac-agy`, 14/12) bắt được một lỗi của bản đầu: khi sổ ca đã có một dữ kiện loại bớt nhóm của cửa sổ, câu nhận dạng vẫn đưa cả nhóm đã bị loại ra cho khách chọn. Đã sửa ở commit `b8c220307` (câu chỉ đưa nhóm còn sống; khách chọn nhóm trái với dữ kiện khác thì chuyển chuyên gia). Đo lại bốn phép đo chính trên `b8c220307` (`TIEN_TRI` tắt và bật, `DOI_KHANG` bật, `TIEN_TRI` bật với `--bo-ma-cu`): mọi số trùng bảng trên. Vòng soát thứ hai bắt thêm ba đường lọt trong chính phép kiểm mâu thuẫn đó (bỏ sót phép suy G8; bị che khi dữ kiện bác nhóm cuối cùng; bộ đi bậc tự chốt ở bước 0). Sửa tận gốc ở commit `e7960839c`: lựa chọn nhận dạng chỉ được áp sau khi đường thường chạy xong trên cửa sổ đó, và mâu thuẫn được xét trước mọi nhánh. Đo lại cùng bốn phép đo trên `e7960839c`: mọi số vẫn trùng bảng trên. Bài học ghi lại: không viết bản rút gọn của một vòng luật đã có để kiểm chính vòng đó.
- `motMaSai=1` dưới `TIEN_TRI` trên bộ đủ là một ca mã cũ (`55099110` không còn trong biểu); bỏ mã cũ thì bằng `0`.
- **`23` ca `motMaSai` dưới `DOI_KHANG` là `23` ca sẽ thành `chotSai` nếu không có G11.** Đây là bằng chứng cho nguyên nhân 3 và là lý do G11 đi cùng G10 trong một bản.
- `286` ca còn lọt: `245` ca nhóm đúng không có trong thứ tự đọc, `41` ca nhóm đúng đứng quá xa (bốn lượt hỏi không tới).
- `chuyenGia` tăng từ `25` lên `139`: phần lớn (`88`) là ca đã tới đúng một nhóm, bộ đi bậc tới một mã nhưng vết chưa đủ căn cứ để đứng (`CHUA_DU_CAN_CU`, cùng loại với `169` ca của phép đo cho sẵn nhóm đúng). Trước đây các ca này nằm trong bảng năm nhóm.
- Số câu hỏi tăng vì ca nào cũng có thêm ít nhất một câu nhận dạng. Số câu mà không lựa chọn nào đúng giảm từ `1.983` xuống `770`.
- **`TIEN_TRI` là trần, không phải dự báo.** Nó nhận ra nhóm đúng từ chữ của biểu thuế trong mọi ca. Khách thật và mô hình đóng vai khách làm được bao nhiêu thì chưa đo (thẻ #3057).

**Phương án đã cân và không chọn:**

- *Mỗi nhóm một câu Có / Không theo chữ của chính nhóm* (bản nháp G9 sáng 14/12): số câu gần gấp đôi và `DOI_KHANG` cho `chotSai` bằng `3` và `2` ở hai biến thể. Một câu chọn một hỏi ít hơn, và G11 chặn đường chốt sai.
- *Để bằng chứng tên mạnh của phễu tự xác lập nhóm:* nhóm đứng đầu duy nhất có bằng chứng tên mạnh đúng `80` ca, sai `9` ca (số kịch bản nháp, chưa qua kịch bản chính thức). Chưa đủ tin để chốt.
- *Hỏi chương trước, nhóm sau:* thứ tự đọc của một ca thường trải trên từ 13 chương trở lên (số kịch bản nháp: `1.220` trên `1.815` ca), quá nhiều lựa chọn cho một câu.
- *Coi cả thứ tự đọc là ứng viên còn sống của S7:* bảng trả lời có điều kiện sẽ dài tới 40 dòng. Giữ cửa sổ, ghi phần còn lại là nhóm chờ xét.

**Chưa giải được, việc tiếp theo:**

- Lời mở đầu không có nghĩa và nhóm đúng ngoài thứ tự đọc (`245` ca): đã thêm câu hỏi mở của Bước 0 ở mục "Quy tắc G12" bên dưới; phần phễu bị chữ bề mặt đánh lừa khi khách đã tả đầy đủ vẫn là thẻ riêng của phễu.
- Nguồn xác nhận hàng độc lập để nâng "một mã kèm điều kiện" thành chốt.
- Đo bằng mô hình đóng vai khách trước khi nghĩ tới đường khách; quyết khi nào câu nhận dạng đáng tốn một lượt hỏi.

## Câu hỏi mở của Bước 0 khi khách không nhận ra mô tả nào (14/12/2026, quy tắc G12, thẻ #3098)

**Việc phải giải.** Sau G10 và G11, đường không dùng mô hình trên `1.692` ca (`--bo-ma-cu`, `TIEN_TRI`) vẫn để rơi mã đúng ở `286` ca (`O 1` mở đầu không có nghĩa `72`, `O 2` ngoài danh sách phễu `165`, `O 3` ngoài cửa sổ `37`, `O 5` khác `12`). Khi đổi lời mở đầu sang mô tả đầy đủ (`--mo-dau-day-du`), `coDieuKienLot` tụt xuống `104` (`O 1 = 0`). Nguyên nhân gốc là khách nói quá ít ở lượt mở đầu, trong khi `hieuHangBuoc0` (`lib/tri-thuc/buoc-0-hieu-hang.js`) đã có sẵn `cauHoiMoCua4So` chưa được nối qua S9.

**Quyết định.** Thêm **quy tắc G12** vào [`docs/hop-dong/s9-ghep-chuoi.md`](../hop-dong/s9-ghep-chuoi.md) sau tuỳ chọn `hoiMoBuoc0` của `chayMotLuotGhepChuoi` (chỉ có tác dụng khi `nhanDangNhom` bật; **mặc định tắt**, chưa nối đường khách):

1. Khi khách đã được hỏi câu nhận dạng của cửa sổ đầu và trả lời `"không rõ"` hoặc `"không mô tả nào ở trên đúng"`, nếu `hieuHangBuoc0` có `cauHoiMoCua4So`, câu mở chưa hỏi và còn lượt hỏi, máy hỏi đúng một câu mở Bước 0 (lấy nguyên văn `noiDung`, `canCuCau`, `vaiTroNguoiTraLoi`, `hinhThucThuThap` từ Bước 0, Luật `L2`), đi một mình, tối đa một lần mỗi ca.
2. Câu trả lời có thêm từ có nghĩa mới được cộng vào `chuCuaKhach` (giữ nguyên trần `4.000` ký tự và mức hiệu năng `40.000` từ lặp dưới `2` giây theo quy tắc 6b) để tính lại `thuTuDoc`; các nhóm khách đã gạt bằng `"không mô tả nào"` trước đó vẫn bị loại kèm căn cứ nếu xuất hiện lại trong `thuTuDoc` mới. Khách trả lời `"không rõ"` hoặc không thêm từ mới thì không đổi `chuCuaKhach`, đi tiếp đường cũ.
3. Giữ nguyên G11: mọi ca đi qua câu mở rồi đi tới `CHOT` (kể cả qua `BO_DI_BAC_CHOT`) đều hạ thành `CO_DIEU_KIEN` một dòng.

**Số đo chính thức** (`scripts/do-hoi-thoai.mjs --buoc=1 --dieu-phoi=ghep-chuoi --nhan-dang-nhom --bo-ma-cu`, `1.692` trên `1.815` ca sau khi bỏ `123` ca mã cũ, cây sạch đã commit tại `0b02f8011c85c40453ae1b0f165125cf0ca8a77c`, `EXIT=0`, `0` lượt LLM):

| Số, `1.692` ca (`--bo-ma-cu`) | Tắt G12 (`TIEN_TRI`) | Phương án (a) `TIEN_TRI` | Phương án (a) `DOI_KHANG` | Phương án (a) `IM_LANG` | Phương án (b) `TIEN_TRI` | Phương án (b) `DOI_KHANG` |
|---|---|---|---|---|---|---|
| `chotSai`, `treo`, `cauThamChieu`, `duKienKhongBangChung` | `0` | `0` | `0` | `0` | `0` | `0` |
| đi tới **đúng mã 8 số** (`chotDung` cộng `motMaDung`) | `874` (`1+873`) | **`878`** (`1+877`) | `862` (`1+861`) | `0` | `858` (`0+858`) | `852` (`0+852`) |
| `motMaSai` | `0` | `0` | `12` | `0` | `0` | `3` |
| `coDieuKienChua` | `1.266` | **`1.396`** | `1.273` | `1.148` | `1.406` | `1.333` |
| `coDieuKienLot` | `286` | **`144`** | `43` | `523` | `154` | `47` |
| `chuyenGia` | `139` | `151` | `375` | `21` | `132` | `312` |
| tổng số câu đã hỏi | `5.702` | `6.011` | `5.698` | `6.953` | `6.104` | `5.851` |
| số câu mở đã hỏi (`soCauMoDaHoi`) | `0` | `397` | `202` | `1.126` | `505` | `376` |
| ca trả lời mở có nghĩa / đổi `thuTuDoc` | `0 / 0` | `386 / 386` | `195 / 195` | `0 / 0` | `494 / 494` | `369 / 369` |
| nhóm đúng vào `5` nhóm đầu nhờ câu mở | `0` | `267` | `156` | `0` | `280` | `218` |

**Rã `144` ca `coDieuKienLot` còn lại (phương án a) so với tắt (`286`) và phương án b (`154`) dưới `TIEN_TRI`:**

| Ô nguyên nhân (#3056) | Tắt G12 (`286`) | Phương án a (`144`) | Phương án b (`154`) |
|---|---|---|---|
| `O 1`: mở đầu không có nghĩa | `72` | `2` | `1` |
| `O 2`: ngoài danh sách phễu | `165` | `77` | `79` |
| `O 3`: ngoài cửa sổ (`6_10 / 11_20 / 21_40`) | `37` (`0 / 0 / 37`) | `46` (`0 / 13 / 33`) | `53` (`0 / 13 / 40`) |
| `O 4`: bị loại trong cửa sổ | `0` | `0` | `0` |
| `O 5`: khác (`CO_TRONG_PHEU_NGOAI_THU_TU_DOC_40` / bị bác Bước 0) | `12` | `19` | `21` |

**Phân bố số lượt hỏi mỗi ca (`luotHoi.daHoi`, `1.692` ca, `TIEN_TRI`) và so sánh (a) vs (b):**

- Tắt G12: `0` lượt `21` · `1` lượt `132` · `2` lượt `194` · `3` lượt `408` · `4` lượt `937` · `5+` lượt `0`.
- Phương án (a): `0` lượt `21` · `1` lượt `53` · `2` lượt `108` · `3` lượt `403` · `4` lượt `1.107` · `5+` lượt `0`.
- Phương án (b): `0` lượt `1` · `1` lượt `48` · `2` lượt `119` · `3` lượt `393` · `4` lượt `1.131` · `5+` lượt `0`.
- So sánh hai phương án (#3098 mục 7): phương án (a) giữ và tăng nhẹ số ca đi tới đúng `8` số (`878` so với `874`), kéo `coDieuKienLot` xuống thấp hơn (`144` so với `154`), giữ ô "quá xa" (`O 3`) ở `46` so với `53`, và hỏi ít câu mở hơn (`397` so với `505`). Phương án (b) kéo thêm `10` ca vào bảng có điều kiện (`1.406` so với `1.396`) nhưng tiêu mất một lượt ở các ca mở đầu ngắn vốn đã đúng ở cửa sổ đầu, nên giảm `20` ca `8` số đúng (`858` so với `878`) và đẩy thêm `7` ca vào ô `21_40` (`40` so với `33`).
- Ghi nhận về `TIEN_TRI` cho ô nhóm đúng vắng mặt: khi nhóm đúng không nằm trong cửa sổ cuối hay phần chờ xét, `TIEN_TRI` không có lựa chọn khớp nên trả `"không rõ"` thay vì `"không mô tả nào"`, làm các ca đó vẫn đếm vào `coDieuKienLot` trong thước đo trong khi khách thật chọn `"không mô tả nào"` sẽ được chuyển chuyên gia.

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
