# Quyết định của repo (ADR)

Mỗi quyết định thật (chọn kiến trúc, bỏ / hoãn tính năng, đổi cách làm, thêm luật) ghi một tệp
`NNNN-<tên-ngắn>.md`, số tăng dần. Tệp gồm: bối cảnh, quyết định, hệ quả, việc tiếp theo. Không sửa nội dung ADR cũ;
đổi ý thì viết ADR mới và ghi "Thay thế: ADR-NNNN".

| Số | Quyết định | Ngày |
|---|---|---|
| [0001](0001-luat-duong-khach-va-bang-dau-noi.md) | Luật đường khách và bảng đấu nối | 21/11/2026 |
| [0002](0002-do-thi-tri-thuc-tim-chon-nhom-di-canh-xuong-ma.md) | Đồ thị tri thức: tìm kiếm chọn nhóm, đi cạnh xuống mã | 21/11/2026 |
| [0003](0003-khuon-tieu-chi-6-so-va-cong-may.md) | Khuôn g6@1 cho `tieuChi6` (cạnh C10 / C13) và cổng máy trước khi nhân bản | 21/11/2026 |

Quyết định cấp công ty (văn phòng OZ) nằm ở Gitea `ozvietnam/oz-infra-codex`, không chép về đây.
- [ADR-0004](0004-quy-trinh-phan-loai-chuan-6-quy-tac.md): quy trình phân loại chuẩn theo 6 Quy tắc (luật cao nhất, CEO duyệt 22/11/2026)
- [0006](0006-ho-so-van-de-ma-8-so.md) — Hồ sơ vấn đề của từng mã 8 số, tách khỏi dữ liệu khách (CEO 26/11/2026)
- [0007](0007-dieu-kien-nguyen-tu-bang-anh-em.md) — Điều kiện nguyên tử và bảng anh em: "Loại khác" đóng bằng tiêu chí (CEO 27/11/2026)
- [0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md) — Repo là bản đồ luật và trình tự đọc; LLM là người đọc và phán đoán (CEO 25/11/2026)
- [0008](0008-trien-khai-m81-theo-nhom-4-so.md) — Triển khai M-81 theo cả nhóm 4 số: người soạn mạnh, tập vàng làm thước, thêm ô truc/moNguon/ve:0 (CEO 27/11/2026)
- [0009](0009-lam-ro-cong-7-8.md) — Làm rõ cổng 7 PHỦ và cổng 8 CHỒNG: bù theo cấu trúc, trục đa trị, chồng số máy chứng minh (27/11/2026)
- [0010](0010-m81-cham-dung-sai-va-nhom-canh-tranh.md) — M-81 chấm đúng/sai; gói nhóm kéo nhóm cạnh tranh bằng máy (28/11/2026)
- [0011](0011-doc-mot-lan-tu-chuong-xuong-8-so.md) — Đọc một lần từ chương xuống dòng 8 số; tiêu chuẩn QT cho cơ sở dữ liệu luật (28/11/2026)
- [0012](0012-di-bang-may-di-llm-tra-loi.md) — Mở rộng lớp đi bảng bằng máy, LLM trả lời (29/11/2026)
- [0013](0013-mong-v2-da-huong.md) — Móng v2: quản trị tri thức luật đa hướng (7 hướng, kiểm chéo A–B), lõi tự xây trong hs-code-api học từ oz-cortex (30/11/2026)
- [0014](0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md) — Sáu mảnh ghép chiến lược hoàn thiện phân loại HS thực chiến quanh lõi Móng v2 (`S1..S6`, 06/12/2026)
- [0015](0015-ban-giao-quyen-quan-tri-va-duyet-mac-agy.md) — Bàn giao quyền Quản trị dự án & Khóa duyệt gộp `mac-agy-duyet` (CEO 07/12/2026)
- [0016](0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md) — Thước "Nhắm Mắt Vẽ Hàng" ở Bước 0 (`S1b`), trần bậc mở dần `2 → 4 → 6 → 8` & Phễu hợp nhất đa kênh loại trừ bằng luật (CEO 07/12/2026)
- [0017](0017-bang-chua-duyet-chi-tu-van-khong-bat-review.md) — Bảng quyết định chưa duyệt chỉ tư vấn: không bật `review.needed`; chữ tư vấn ở `decisionAdvisory` (CEO 11/12/2026, #2958)
- [0018](0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md) — Tầng hội thoại: sổ ca, luật dừng theo chứng cứ (chốt, hỏi, trả lời có điều kiện, chuyển chuyên gia), bằng chứng của dữ kiện, người trả lời thay được, thước đo khách giả lập (đề xuất, CEO 13/12/2026)
- [0019](0019-cua-hop-nhat-cau-hoi.md) — Cửa hợp nhất câu hỏi phân biệt: một khuôn chung, đầu đọc cắm thêm cho từng nguồn, chỉ câu dữ kiện đã duyệt mới tới khách, đo độ phủ theo cặp đối thủ thật (CEO 13/12/2026)
- [0021](0021-ghep-chuoi-hoi-thoai.md) — Ghép chuỗi hội thoại: một bộ điều phối nối thứ tự đọc, cửa câu hỏi S8, bộ đi bậc và luật dừng S7; nối vào `/api/classify` sau cờ `HS_GHEP_CHUOI` mặc định tắt, hỏi dữ kiện trước khi gọi động cơ (CEO 13/12/2026)
- [0022](0022-cloudflare-5-dao-mo-bang.md) — Cloudflare: giữ 5 Đạo, 10 tài khoản chia 5 cặp dự phòng; mở lại phần đóng băng 11/12; chặng 3 đặt vào Đạo 4 (CEO 15/12/2026)
- [0023](0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md) — Thước bản chất 5 nét neo vào chữ luật (thêm nét quy trình sản xuất / mức độ chế biến); thẻ bản chất hai mặt cho từng sổ tay; `TB-TCHQ` theo Danh mục hiện hành lệch sổ tay thì dừng chờ người soát (đề xuất, CEO 23/12/2026)
