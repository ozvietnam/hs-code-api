# ADR-0013: Mũi khoan theo nhóm: làm trọn một nhóm từ móng tới khách rồi mới trải rộng

- Ngày: 29/11/2026
- Người quyết: QT, theo yêu cầu CEO ngày 29/11: "khoan sâu vào móng, tầng 2, rồi tầng 3, nhưng chỉ cho 1 chương, 1 nhóm cụ thể".
- Liên quan: ADR-0004 (luật cao nhất), ADR-0005, ADR-0011, ADR-0012, kế hoạch [làm chắc móng](../ke-hoach-lam-chac-mong.md), [giai đoạn 2](../ke-hoach-giai-doan-2-di-bang.md), thẻ M-85.

## Bối cảnh

Từ 25/11, repo làm theo lớp ngang: móng cho mọi chương, rồi mới tới cách đi bảng, rồi mới tới Cổng.

Số đo ngày 29/11:
- 16 chương đã đọc một lần. Lớp dẫn đường có ở 10 chương.
- Không mô-đun nào trong `lib/` hay `api/` nạp các dữ liệu mới này.
- Khách vẫn nhận kết quả từ động cơ cũ.

Khoan thử nhóm 39.26 cho thấy ba chỗ tắc nằm ở ba tầng khác nhau. Chi tiết ở [`docs/mui-khoan/3926.md`](../mui-khoan/3926.md). Nếu chỉ làm theo lớp, chỗ tắc ở tầng 3 không lộ ra cho tới khi đủ 97 chương.

## Quyết định

1. **Đơn vị giao việc là một nhóm 4 số đi trọn ba tầng.**
   - **Móng**: chữ luật và nguồn đủ, sơ đồ quan hệ kín, bảng anh em và điều kiện nguyên tử có trích nguyên văn.
   - **Tầng 2**: máy đi bảng có ghi vết, đo trên ca vàng của chính nhóm đó.
   - **Tầng 3**: Cổng MCP phục vụ từng bước, chạy bóng trên câu hỏi thật của khách rơi vào nhóm, rồi bật thật cho riêng nhóm.
2. **Hộ chiếu nhóm tính từ dữ liệu, không có tệp trạng thái riêng.**
   - Mở rộng `scripts/ho-so-ma/so-diem.mjs` (đã tính trạng thái theo nhóm), không viết công cụ mới.
   - Lệnh `--mui-khoan` in số của từng tầng bằng các cổng đang có.
   - Nhóm chỉ vào danh sách trắng của cờ M-85 khi hộ chiếu xanh cả ba tầng.
3. **Dây chuyền theo nhóm, mỗi trạm một loại thợ:**
   - **móng**: mô hình mạnh đọc, dòng khác phản biện;
   - **mã tầng 2** (`scripts/`): thợ viết mã có máy kiểm;
   - **đường khách** (`lib/`, `api/`, Cổng): thợ bậc 4 hoặc trợ lý của QT, kèm `qt-duyet`;
   - **đo bóng**: máy.

   Tối đa hai nhóm cùng khoan. Nhóm kế lấy theo `data/ho-so-ma/thu-tu-cuon-chieu.json`.
4. **Lỗi về đúng tầng sinh ra nó.** Tầng trên thấy lỗi thì ghi việc cho tầng dưới. Không vá ở tầng trên, không vá động cơ cũ cho nhóm đang khoan.
5. **M-85 mở theo nhóm, không chờ đủ chương.**
   - Cờ `HS_DI_BANG` tắt mặc định, có danh sách trắng theo nhóm 4 số.
   - Nhóm đầu tiên là 39.26.
   - Nhóm nằm ngoài danh sách trắng: động cơ cũ trả lời và báo rõ điều đó.
6. **Cổng trả từng bước, gọn.**
   - Dùng hai công cụ `di_bang_hs` và `di_bang_buoc` của ADR-0012. Mỗi lượt không quá 8 KB, kèm sổ ghi vết.
   - `tra_cay_hs` mặc định gọn, có lối lấy đủ theo id.
   - `/tro-ly` và bot Zalo đi qua đúng các công cụ này, không có đường riêng.
7. **Báo CEO theo nhóm.**
   - Số nhóm đã bật thật.
   - Với mỗi nhóm: trong N câu khách thật, mấy câu ra mã sai, mấy câu phải hỏi lại, trung bình mấy câu hỏi.

## Hệ quả

- Cách làm theo lớp ngang của kế hoạch móng giữ nguyên cho các chương đang đọc. Thứ tự ưu tiên đổi: nhóm đang khoan đi trước mọi việc ngang.
- Kế hoạch giai đoạn 2 (V1.0–V1.4) giữ nguyên nội dung, nhưng làm theo từng nhóm thay vì từng chương.
- Khi nhóm đầu tới khách sẽ có số thật để chọn tiếp: nhân rộng, hay đổi cách làm ở tầng nào.
