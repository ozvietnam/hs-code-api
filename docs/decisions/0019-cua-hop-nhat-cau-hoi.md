# ADR-0019 — Cửa hợp nhất câu hỏi phân biệt: một khuôn chung, đầu đọc cắm thêm, chỉ câu dữ kiện đã duyệt mới tới khách, đo độ phủ theo cặp đối thủ thật

- **Trạng thái:** CEO Anh Thắng chỉ đạo ngày `13/12/2026` ("câu hỏi phân biệt đã làm rất kỹ ở các phần trước rồi, em nghiên cứu lại sẽ tìm thấy" rồi "em thiết kế cửa hợp nhất câu hỏi đi"). Có hiệu lực khi Quản trị dự án duyệt gộp PR mang tệp này.
- **Liên quan:** [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md), [ADR-0012](0012-di-bang-may-di-llm-tra-loi.md), [ADR-0016](0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md), [ADR-0018](0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md), Luật `L1`, `L2`, `L3` của [`docs/luat-duong-khach.md`](../luat-duong-khach.md).
- **Khế ước:** [`docs/hop-dong/s8-cua-hop-nhat-cau-hoi.md`](../hop-dong/s8-cua-hop-nhat-cau-hoi.md). **Mã:** `lib/tri-thuc/cua-cau-hoi.js`. **Thước đo:** `scripts/do-phu-cau-hoi.mjs`.

## Bối cảnh

ADR-0018 dựng tầng hội thoại: sổ ca nhận một danh sách `cauCoTheHoi[]`, mỗi lựa chọn ghi `giu[]` (các mã còn lại nếu khách chọn nó), rồi luật dừng quyết chốt hay hỏi. Tầng đó cần một nguồn cấp câu hỏi đúng khuôn.

Rà lại kho ngày 13/12/2026 cho thấy **câu hỏi phân biệt không thiếu, mà nằm rải ở nhiều nơi, mỗi nơi một khuôn**:

| Nguồn | Lượng | Đang chạy ở đâu |
|---|---|---|
| Sổ tay nhóm `data/so-tay/<4 số>.json` | `1.269` nhóm; `3.265` câu `phanBiet`, `5.683` dòng `loaiTru` | `lib/hop-dong-cau-hoi.js` (`cauPhanBietUngVien`) |
| Ranh giới phân nhóm `data/ho-so/ranh-gioi/<6 số>.json` | `2.140` bản đã duyệt | động cơ hai vòng |
| Hồ sơ đọc một lần `data/ho-so-ma/doc-mot-lan/` | `44.607` bản ghi | gói bậc |
| Lớp đi bảng `data/ho-so-ma/lop-di-bang/<chương>/cau-khach.jsonl` | `10` chương, mọi lựa chọn có `nut` | chưa nối đường nào |
| Bản đồ 4 số `data/do-thi/ban-do-4so` | `372` nhóm, nhãn `AI_NHAP` | `lib/do-thi/hoi-truoc-4so.js`, đứng riêng |
| Bảng quyết định | `32` bảng | động cơ, dạng tư vấn |
| Trục đọc từ chữ tên nhóm `lib/tri-thuc/soi-truc.js` | chiều rộng, phủ mạ, cách cán, cách dệt… | phễu loại trừ |

Ba chỗ hở thật khi đem kho này ra hỏi khách:

1. **Không có khuôn chung.** Câu của sổ tay ghi nhánh trong chữ gợi ý ở cuối câu ("phải → nhóm …"), không ghi thành dữ liệu; câu của lớp đi bảng ghi `nut`; trục ghi khoảng số. Tầng hội thoại không thể dùng lẫn.
2. **Câu tham chiếu lẫn trong câu dữ kiện.** Nhiều dòng `loaiTru` sinh câu "Hàng có thuộc nhóm 32.08 không?". Khách không trả lời được loại câu này (ADR-0012), và trả lời nó chính là tự phân loại.
3. **Chưa ai đo độ phủ trên đối thủ thật.** Kho được đúc theo từng nhóm, không theo các cặp nhóm mà phễu thật sự đưa ra cùng lúc.

## Số đo (13/12/2026, `scripts/do-phu-cau-hoi.mjs --buoc=1`, hai nguồn `SO_TAY` và `SOI_TRUC`, `2.393` ca thử sạch, 0 lượt LLM)

| | `5` nhóm đọc đầu | `3` nhóm đọc đầu |
|---|---|---|
| Ca có nhóm đúng nằm trong số nhóm đọc đầu | `2.036` | `1.895` |
| Ca có ít nhất một câu dữ kiện hỏi được | `1.752` | `1.133` |
| Ca có câu đụng tới nhóm đúng | `1.503` | `1.060` |
| Cặp (nhóm đúng, đối thủ) | `8.144` | `3.790` |
| Cặp đã có câu tách | `2.727` | `1.282` |
| **Ca tách được nhóm đúng khỏi mọi đối thủ** | **`53`** | **`222`** |
| Câu bị lọc vì là câu tham chiếu | `1.760` | `554` |
| Cặp nhóm khác nhau chưa có câu tách | `2.247` | `1.315` |

Đọc số: kho câu hỏi **đụng tới nhóm đúng ở phần lớn ca**, nhưng **hiếm khi đủ để tách nhóm đúng khỏi tất cả đối thủ mà phễu đưa ra**. Chỗ thiếu là độ phủ theo cặp và các nguồn chưa nối, không phải lượng câu.

Số trần của việc viết lại câu tham chiếu: tạm tắt phép lọc câu tham chiếu (bản thử, không gộp) rồi đo lại bản `5` nhóm thì cặp có câu tách lên `3.060` và ca tách hết lên `81`. Tức viết lại toàn bộ `1.760` câu tham chiếu thành câu dữ kiện cũng chỉ thêm được nhiều nhất `28` ca; phần lớn chỗ thiếu nằm ở các cặp chưa có câu nào.

Mười cặp chưa có câu tách gặp nhiều nhất (bản `5` nhóm): `3812|3824` (`165` ca), `2202|2208` (`65`), `7212|7226` (`48`), `3810|3824` (`45`), `3808|3824` (`41`), `7226|7228` (`36`), `5407|5408` (`35`), `3006|3824` (`31`), `8504|8536` (`30`), `7228|7229` (`28`). Bốn cặp trong đó có nhóm còn lại `38.24`: tách một nhóm có tên khỏi nhóm còn lại là việc của câu hỏi về nhóm có tên, không cần câu riêng cho nhóm còn lại.

## Quyết định

1. **Không đúc kho mới. Dựng một cửa duy nhất giữa kho câu hỏi và tầng hội thoại.** Mọi câu hỏi phân biệt tới khách qua tầng hội thoại S7 đều đi qua `hopNhatCauHoi`. Cửa không dựng chữ câu hỏi mới (Luật `L2`), không chọn nhóm (Luật `L3`), không gọi mô hình.
2. **Một khuôn chung** là đúng khuôn `cauCoTheHoi` của khế ước S7. Mỗi lựa chọn mang `giu[]` **lấy từ bản ghi gốc của nguồn**, không đọc từ chữ gợi ý trong câu. Chữ gợi ý nhánh bị bỏ khỏi câu tới khách.
3. **Đầu đọc là đơn vị cắm thêm.** Mỗi nguồn một đầu đọc; đầu đọc chỉ đổi khuôn và ghi rõ câu nào nó không đổi được, kèm lý do. Thêm nguồn là thêm đầu đọc, không sửa lõi gộp.
4. **Chỉ câu dữ kiện tới khách.** Câu có chữ gọi tới nhóm, phân nhóm, chương, phần, mã hay chú giải là câu tham chiếu và bị lọc bằng luật tất định. Câu tham chiếu vẫn được đếm để biết kho còn bao nhiêu câu cần viết lại.
5. **Chỉ nguồn đã duyệt mới được hỏi.** Câu trả lời sẽ được dùng để loại mã, nên câu mang nhãn `AI_NHAP` chỉ được ghi ở phần bị lọc. Câu suy từ chữ luật (`LUAT_SUY`) được hỏi vì căn cứ của nó là chính chữ tên nhóm.
6. **Áp câu trả lời theo phạm vi của câu.** Một câu trả lời chỉ loại mã nằm trong các mã câu đó phân biệt mà lựa chọn đã chọn không giữ; "không rõ" không loại gì; không câu trả lời nào được loại sạch ứng viên.
7. **Đo độ phủ theo cặp đối thủ thật, đếm bằng ca.** Số phải theo dõi là "ca tách được nhóm đúng khỏi mọi đối thủ" và "cặp đã có câu tách". Danh sách cặp chưa có câu tách, xếp theo số ca, là **hàng đợi duy nhất** cho việc nối nguồn và đúc bù sau này; không đúc tràn theo từng nhóm.
8. **Thứ tự việc:** nối các nguồn đã có trước (lớp đi bảng, ranh giới phân nhóm, tiêu chí 6 số và dòng 8 số của sổ tay, bảng quyết định), đo lại, rồi mới xét viết lại câu tham chiếu thành câu dữ kiện và đúc bù theo hàng đợi. Việc đúc bù cần CEO duyệt riêng vì lệnh đóng băng từ điển đúc tay ngày 09/12 còn hiệu lực.
9. **Nối vào đường khách sau cờ mặc định tắt** `hs_cua_cau_hoi` (chữ thường cho tới khi PR nối khai cờ), đi cùng tầng hội thoại S7. Lõi thuần chưa nối đường nào nên chưa cần cờ.

## Hệ quả

- Tầng hội thoại S7 có nguồn cấp `cauCoTheHoi[]` đúng khuôn, và `apDungTraLoi` trả đúng dạng `ungVien.biLoai` của sổ ca.
- Mọi nguồn câu hỏi về sau có một chỗ cắm và một cổng kiểm chung (`scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs`).
- Có một con số để biết thêm nguồn nào thì lợi bao nhiêu ca, thay vì cảm tính.
- Việc nối các đầu đọc còn lại giao trạm `mac-agy` theo phiếu [`docs/giao-viec/mui-s8-cua-hop-nhat-cau-hoi.md`](../giao-viec/mui-s8-cua-hop-nhat-cau-hoi.md).

## Giới hạn đã biết

- Bản này mới có hai đầu đọc, nên số độ phủ ở trên là **sàn**, chưa phải sức của cả kho.
- Thước đo độ phủ đếm việc **có câu để hỏi**, chưa đo khách có trả lời được không và trả lời có đúng không; phần đó thuộc thước đo khách giả lập của S7 ([`docs/van-hanh/thuoc-do-hoi-thoai.md`](../van-hanh/thuoc-do-hoi-thoai.md)).
- Luật nhận câu tham chiếu dựa trên chữ. Câu tham chiếu viết vòng ("hàng thuộc loại sơn của nhóm trước") có thể lọt; cổng kiểm đếm theo luật hiện có, chưa có người rà mẫu.
- Bộ đo là thông báo phân loại, tức hàng khó và lệch về hoá chất, thép; chưa phải phân bố hàng của khách thật.
