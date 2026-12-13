# ADR-0018 — Tầng hội thoại: sổ ca, luật dừng theo chứng cứ, bằng chứng của dữ kiện, người trả lời thay được và thước đo khách giả lập

- **Trạng thái:** Đề xuất — theo chỉ đạo CEO Anh Thắng ngày `13/12/2026` ("làm chắc hợp đồng giữa Cổng và chatbot trước, áp cho mọi chatbot; viết đặc tả thước đo"). Có hiệu lực từng phần khi các điểm ở mục "Chờ CEO quyết" được trả lời.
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

## Chờ CEO quyết

Những điểm dưới đây thuộc quyền CEO. Khế ước đang ghi phương án đề xuất; đổi thì sửa khế ước, tệp mẫu và cổng trong cùng một PR.

| Số | Câu hỏi | Đề xuất trong khế ước | Vì sao cần CEO |
|---|---|---|---|
| 1 | Một ca được hỏi tối đa mấy lượt? | `3` lượt, mỗi lượt tối đa `3` câu | Đổi trải nghiệm của khách; con số sẽ được đo lại bằng thước đo. |
| 2 | Hết lượt thì trả bảng rẽ nhánh hay chọn sẵn nhánh hay gặp nhất? | Chỉ trả bảng, không chọn sẵn | Ngày 24/11 CEO từng cho phép "chốt kèm giả định khi một nhánh gần như luôn đúng"; hợp đồng kết quả lại coi mã dự kiến là chưa chốt. Hai điều này cần một câu chốt. |
| 3 | Câu chữ hiện cho khách ở lối ra trả lời có điều kiện | Dùng lại nhãn "Dự kiến — chưa chốt" | Chữ nói với khách do CEO duyệt (kế hoạch giai đoạn 2, nguyên tắc 3). |
| 4 | Khách trả lời "không rõ" thì chuyển câu hỏi cho ai? | Theo vai của S5: nhà cung cấp hoặc chuyên viên | Đụng quy trình của `ERP` và nhân sự. |
| 5 | Mô hình tại nhà dùng cho vai `LLM_NHA` ở kênh nào trước? | Chờ số đo của thước đo rồi mới chọn | Liên quan chi phí máy và luật dữ liệu riêng tư. |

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

1. CEO trả lời năm câu ở mục "Chờ CEO quyết".
2. Lõi thuần `lib/tri-thuc/hoi-thoai.js` đã có cùng ADR này (cổng `scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs` qua cả hai chặng). Trạm `mac-agy` làm phần còn lại theo phiếu giao việc: nối bộ đi bậc vào sổ ca, khách giả lập và `scripts/do-hoi-thoai.mjs`.
3. Chạy thước đo với `IM_LANG` và `TIEN_TRI` trên đủ bộ; báo số theo đặc tả.
4. Đo vai `MO_HINH` với chuỗi mô hình đang dùng và với mô hình nhỏ tại nhà; chọn mô hình nhỏ nhất có chốt sai bằng 0.
5. Nối lối ra vào Cổng (`phan_loai_hs`, `bo_sung_du_kien`, `ket_qua_phan_loai`) ở kho `ozplugin`; việc này cần quyền kho đó.
