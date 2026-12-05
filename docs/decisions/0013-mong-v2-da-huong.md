# ADR-0013: Móng v2: quản trị tri thức luật đa hướng, lõi tự xây trong hs-code-api (học từ `oz-cortex`)

- **Ngày:** 30/11/2026
- **Người quyết:** QT, theo chỉ đạo của CEO ngày 30/11 ("đi 2 hướng + đa hướng, bổ trợ lẫn nhau … tốt cho nhiều bài toán, đặc biệt HS code đối diện hàng tỷ sản phẩm")
- **Kế hoạch chi tiết:** [`ke-hoach-mong-v2.md`](../ke-hoach-mong-v2.md)

## Bối cảnh

Ca móng tay giả cho thấy móng luật đã đủ. Cái hỏng nằm ở chỗ chỉ có một cách đưa tri thức ra: dồn cả gói, hoặc để máy đi bảng tự quyết. Đường khách cũ vì thế hỏi câu lạc đề. Tìm theo tên trong chữ luật rồi cho LLM đi từng bậc thì ra đúng 8 số, không hỏi câu nào.

## Quyết định

1. **Bảy hướng truy hồi**, bổ trợ và kiểm chéo nhau:
   - A: tên → luật;
   - B: đi lần bậc;
   - C: liên tưởng đồ thị;
   - D: thời gian;
   - E: hiểu hàng;
   - F: tiền lệ (chỉ để đối chiếu);
   - G: vector (lối phụ).

   Chỉ chốt mã khi A và B gặp nhau, C không còn câu loại trừ chưa xét, và mọi câu trích khớp toạ độ.
2. **Thực thể hàng hoá** là đơn vị chốt mã. Luật không gọi tên thì không thành thực thể. Mỗi thực thể mang điều kiện là câu luật và hai trục thời gian.
3. **Lõi truy hồi tự xây trong hs-code-api** (`lib/tri-thuc/`), học thiết kế bốn lõi của `oz-cortex`: ghim toạ độ, hai trục thời gian, FTS5 + PageRank, củng cố ban đêm. Viết lại cho bài toán HS, không phụ thuộc kho khác. Nguồn sự thật vẫn là dữ liệu chữ trong git, còn chỉ mục thì máy dựng lại được.
4. **Cổng có ba công cụ** nâng cấp từ cái đang có: `tim_ma_hs` (A), `tra_cay_hs` theo bậc ≤ 8 KB (B và C), `kiem_vet` (toạ độ và D).
5. Ở ADR-0012, phần **máy đi bảng tự quyết** trên đường khách bị thay bằng: **Cổng đưa gói theo bậc, LLM chọn.**

## Hệ quả

- Làm theo năm giai đoạn GĐ 0–4. Mỗi giai đoạn đo bằng một ca đi trọn trước.
