# ADR-0018 — Tầng hội thoại: sổ ca, luật dừng theo chứng cứ, bằng chứng của dữ kiện, người trả lời thay được và thước đo khách giả lập

- **Trạng thái:** CEO Anh Thắng chỉ đạo và quyết năm điểm ngày `13/12/2026` ("làm chắc hợp đồng giữa Cổng và chatbot trước, áp cho mọi chatbot; viết đặc tả thước đo"). Có hiệu lực khi Quản trị dự án duyệt gộp PR #3001.
- **Liên quan:** [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md), [ADR-0012](0012-di-bang-may-di-llm-tra-loi.md), [ADR-0014](0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md), [ADR-0016](0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md), [`docs/hop-dong/ket-qua-phan-loai.md`](../hop-dong/ket-qua-phan-loai.md), [`docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md`](../hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md), Luật `L1`, `L2`, `L3`, `L5` của [`docs/luat-duong-khach.md`](../luat-duong-khach.md).
- **Khế ước:** [`docs/hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md`](../hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md). **Thước đo:** [`docs/van-hanh/thuoc-do-hoi-thoai.md`](../van-hanh/thuoc-do-hoi-thoai.md).

## Bối cảnh

Đến ngày 13/12/2026 các bậc đi từ Bước 0 xuống dòng 8 số và vòng học đã có thiết kế, phần lớn đã có mã. Câu hỏi còn lại của CEO: Cổng tương tác với mô hình và chatbot của người dùng ra sao, làm sao kết quả chính xác, làm sao biết dừng hỏi đúng lúc.

Rà toàn bộ tài liệu và mã cùng ngày cho ba nhận định:

1. **Phần tìm đã khá, phần quyết và hỏi chưa có luật.** Nhóm đúng nằm trong `10` nhóm đọc đầu ở `2.148 / 2.393` ca thử sạch; nhưng `0 / 689` lượt qua Cổng đạt mã đã chốt, và `144` dòng `ERP` treo vì câu hỏi.
2. **Các mảnh rời đã có, chưa có khung nối chúng thành một cuộc hội thoại.** Bộ đi bậc (`lib/tri-thuc/bo-di-bac`) biết chốt và dừng hỏi nhưng không chạy trên đường khách nào. Luật bằng chứng (`kiemHopLeBangChung`) chỉ nằm trong kịch bản đo M-83. Trường `facts[].evidence` được nhận mà không được kiểm. Không có trần số lượt hỏi qua các lượt của khách. Không có trả lời có điều kiện trong đầu ra.
3. **Các kế hoạch cũ nói lệch nhau ở chín chỗ** (số câu tối đa, ai trả lời, chốt kèm giả định, dạng dữ kiện, câu do mô hình sinh…), nên mỗi kênh đang hiểu một kiểu.

CEO cũng cân nhắc đặt một mô hình nhỏ tại máy chủ nhà để tra cứu và quyết định phân loại thay chatbot của khách. Kết luận trao đổi ngày 13/12: làm hợp đồng trước; mô hình nhỏ cắm vào hợp đồng ở vai người trả lời và được chọn bằng số đo.

## Quyết định

1. **Máy quyết, người trả lời chỉ đưa dữ kiện.** Giữ nguyên ADR-0012 và Luật `L3`, áp cho mọi kênh và mọi mô hình, kể cả mô hình nhỏ tại nhà: không mô hình nào chọn nhóm, chọn mã hay trả lời câu tham chiếu. Chương trình điều khiển luồng và gọi mô hình cho từng việc hẹp; không để mô hình tự gọi công cụ nhiều bước.
2. **Một sổ ca cho một ca.** Mỗi lượt là hàm thuần từ sổ ca cũ và câu trả lời sang sổ ca mới và lối ra. Cả cuộc hội thoại vì thế chạy lại được, đo được, không cần mô hình.
3. **Dừng theo chứng cứ, năm lối ra:** `CHOT`, `DUNG_HOI`, `CO_DIEU_KIEN`, `CHUYEN_GIA`, `THU_LAI`. Không dùng điểm tự tin để chốt. Hết lượt hỏi thì trả lời có điều kiện ("nếu A thì mã X, nếu B thì mã Y"), không treo. Dữ kiện trái nhau mà không gỡ được thì chuyển chuyên gia, không rẽ nhánh.
4. **Dữ kiện phải có bằng chứng.** Lời trích phải nằm nguyên văn trong lời khách hoặc tài liệu khách đưa; không có thì dữ kiện thành "không rõ" và không được dùng để loại ứng viên. Đây là luật đã đo ở M-83, nay thành luật của mọi kênh.
5. **Người trả lời là một vai thay được:** chatbot của khách, mô hình của mình, người thật, khách giả lập. Cùng một giao diện, cùng một luật bằng chứng.
6. **Đo trước khi tin.** Thước đo khách giả lập với ba người trả lời: im lặng (sàn an toàn), tiên tri (trần của máy hỏi, không cần mô hình), mô hình (chọn mô hình đủ dùng). Bốn số phải bằng 0: chốt sai, treo, câu tham chiếu, dữ kiện không bằng chứng.
7. **Không thêm `status` mới, không đổi nghĩa "mã đã chốt".** Lối ra ánh xạ sang hợp đồng kết quả bằng `anhXaHopDongKetQua` sẵn có; `CO_DIEU_KIEN` đi kèm `NEED_FACTS` và chỉ thêm hai trường.
8. **Nối vào đường khách sau cờ mặc định tắt** `hs_tang_hoi_thoai` (chữ thường cho tới khi PR nối khai cờ), chạy bóng trước. Lõi thuần chưa nối đường nào nên chưa cần cờ. Việc nối và đo giao trạm `mac-agy` theo phiếu [`docs/giao-viec/mui-s7-tang-hoi-thoai.md`](../giao-viec/mui-s7-tang-hoi-thoai.md).

## CEO đã quyết (13/12/2026)

Năm điểm thuộc quyền CEO, đã có câu trả lời cùng ngày. Khế ước, tệp mẫu, cổng và lõi `lib/tri-thuc/hoi-thoai.js` đã theo đúng các câu trả lời này.

| Số | Câu hỏi | CEO quyết | Đã vào đâu |
|---|---|---|---|
| 1 | Một ca được hỏi tối đa mấy lượt? | **Tối đa 4 lượt** ("cho chắc chắn"). Mỗi lượt giữ trần 3 câu.<br>*(Cập nhật 15/12/2026, #3116 Việc F: câu hỏi mở Bước 0 [G12] **không tính vào trần 4 lượt** khi bật `mienLuotHoiMo` cùng `hoiMoBuoc0`; mọi câu khác vẫn tính như cũ, tối đa `5` câu cho ca có câu mở.)* | `TRAN_LUOT_HOI = 4`; `nhanTraLoi` + `ghep-chuoi.js` (`mienLuotHoiMo`, mặc định tắt); khế ước mục 4.3 |
| 2 | Hết lượt thì trả bảng rẽ nhánh hay chọn sẵn nhánh hay gặp nhất? | **Chỉ trả bảng rẽ nhánh**, không chọn sẵn. | Khế ước mục 4.1; mã vi phạm `NHANH_CHON_SAN` |
| 3 | Chữ hiện cho khách ở lối ra trả lời có điều kiện | **Đồng ý** dùng lại nhãn "Dự kiến — chưa chốt". | Khế ước mục 4.1 |
| 4 | Khách trả lời "không rõ" thì sao? | **Gợi ý "Hỏi chuyên gia OZ".** | `goiYTiepTheo`; câu còn thiếu giao `CHUYEN_VIEN_XNK`; mã vi phạm `THIEU_GOI_Y_CHUYEN_GIA` |
| 5 | Đo vai mô hình bằng những mô hình nào? | **MiniMax, Gemini Flash (bản miễn phí), và mô hình tại nhà chạy trên card RTX 5060 Ti 16 GB — chọn mô hình bé nhất để thử.** | Đặc tả thước đo mục 3 |

Ghi chú cho điểm 5: bộ đo là thông báo phân loại công khai nên được phép gửi cho bản miễn phí. Dữ liệu tờ khai thật của khách vẫn theo luật riêng tư hiện hành, không đi bản miễn phí.

## Hệ quả

- Kênh nào cũng đọc được cùng một lối ra; chatbot yếu không làm hỏng kết quả vì nó không được quyết.
- Mọi cải tiến câu hỏi từ nay đo được bằng số câu thừa, câu bẫy, câu hỏi lại.
- Số lượt hỏi có trần nên không còn ca treo vô hạn; đổi lại sẽ có ca kết thúc bằng bảng rẽ nhánh thay vì một mã.
- Luật bằng chứng làm một phần dữ kiện mà chatbot gửi bị đổi thành "không rõ"; ngắn hạn số câu hỏi có thể tăng.

## Việc không thuộc ADR này

Ba chỗ lệch thấy được khi rà, ghi lại để xử lý riêng, không sửa trong S7:

- Khế ước S5 còn ghi cờ `hs_hoi_dap_phan_vai` là "chưa đăng ký" trong khi cờ `HS_HOI_DAP_PHAN_VAI` đã khai.
- Kế hoạch giai đoạn 2 nhắc một cờ đi bảng viết hoa chưa khai trong `data/luat/bang-co.json`.
- S5 định tuyến câu hỏi "mục đích sử dụng" cho khách mua, còn Luật `L2` (CEO 21/11) hạn chế hỏi công dụng.

## Việc tiếp theo

1. Quản trị dự án soát và gộp PR #3001.
2. Lõi thuần `lib/tri-thuc/hoi-thoai.js` đã có cùng ADR này (cổng `scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs` qua cả hai chặng). Trạm `mac-agy` làm phần còn lại theo phiếu giao việc: nối bộ đi bậc vào sổ ca, khách giả lập và `scripts/do-hoi-thoai.mjs`.
3. Chạy thước đo với `IM_LANG` và `TIEN_TRI` trên đủ bộ; báo số theo đặc tả.
4. Đo vai `MO_HINH` với MiniMax, Gemini Flash (bản miễn phí) và mô hình bé nhất chạy được trên card RTX 5060 Ti 16 GB; chọn mô hình nhỏ nhất có chốt sai bằng 0.
5. Nối lối ra vào Cổng (`phan_loai_hs`, `bo_sung_du_kien`, `ket_qua_phan_loai`) ở kho `ozplugin`; việc này cần quyền kho đó.
