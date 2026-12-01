# Lộ trình hs-code-api

Tệp này là bản đồ tiến độ của repo: đang ở đâu, đi về đâu, việc kế là gì. QT cập nhật cuối mỗi phiên. Việc đang dở ghi ở [`activeContext.md`](activeContext.md); quyết định ở [`decisions/`](decisions/).

## Mục tiêu

Repo **số hoá luật phân loại HS thành dữ liệu** để LLM đọc, đối chiếu và suy luận theo luật ([ADR-0005](decisions/0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md)). Repo không làm thay LLM việc chọn mã. Trình tự pháp lý theo [ADR-0004](decisions/0004-quy-trinh-phan-loai-chuan-6-quy-tac.md).

Kết quả cuối cho mỗi mã 8 số chỉ có ba ô:
- **ĐÚNG**: có câu luật dẫn ở từng bậc 4 → 6 → 8;
- **SAI**: có câu luật bị vi phạm;
- **CHƯA ĐỦ DỮ KIỆN**: nêu rõ phải hỏi khách điều gì.

## Cách làm hiện hành: "đọc một lần" ([ADR-0011](decisions/0011-doc-mot-lan-tu-chuong-xuong-8-so.md), thẻ M-82 #2483)

- Mô hình mạnh đọc trọn gói luật một lần, từ chương (2 số) xuống 4, 6, 8 số. Gói do máy dựng, đã kéo đủ nhóm cạnh tranh và nguyên văn GIR.
- Một mô hình mạnh khác phản biện một vòng các điểm mơ hồ, có **soát theo 5 luật đọc** (skill [`.agents/skills/doc-mot-lan`](../.agents/skills/doc-mot-lan/)).
- Máy chỉ kiểm câu trích có thật và vân tay gói (`node scripts/ho-so-ma/doc-mot-lan.mjs --kiem --chuong <XX>`). Máy không phán đúng sai.
- Đo **đúng/sai** trên nhóm có bảng vàng, báo dạng "dùng N lần thì mấy lần sai". Không dùng phần trăm.
- Mỗi lỗi tìm được trở thành một luật đọc trong skill, không thành cổng mới.
- Dữ liệu ghi riêng ở `data/ho-so-ma/doc-mot-lan/<chương>/`, **chưa nối vào đường khách**.

## Tiến độ móng theo chương (cập nhật 28/11/2026)

| Chương | Trạng thái | Nhóm chấm với vàng | Lần đọc đầu | Sau sửa | PR |
|---|---|---|---|---|---|
| 39 Plastic | đã gộp | 39.26 | 29 lần → 3 sai | 0 sai | #2489 |
| 40 Cao su | đã gộp | 40.16 | 38 lần → 2 sai | 0 sai | #2484, #2490 |
| 85 Máy điện | đã gộp | 85.16 | **65 lần → 0 sai** | (sửa thêm 6 điểm) | #2491, #2492 |
| 94 Nội thất, đèn | đã gộp | 94.05 | 41 lần → 0 sai | 104/105 điều kiện | #2486 |
| 84 Máy móc | đọc xong 86/86; chờ phản biện 51 nhóm | 84.71 | 47 lần → 5 sai | đạt phần sửa | #2494 (nháp) |
| 73 Sắt thép | đọc xong, chờ phản biện | 73.26 | — | — | nhánh `gpu-agy/m-82-c73` |
| 87 Xe cộ | đọc xong, chờ phản biện | 87.08 | — | — | nhánh `gpu-agy/m-82-c87` |
| 90 Dụng cụ đo | đang đọc | 90.31 | — | — | — |

So với cách làm M-81 cũ ở vòng thử 2b: 12/191 ca ra mã sai (khoảng 16 lần dùng có 1 lần sai). 85.16 trước sai 8/65, nay 0/65.

**Đi kèm:**
- Tầng tên khác (lớp `BACH_KHOA`, không phải luật, đã qua mô hình mạnh kiểm duyệt) cho các Ch.39, 40, 85, 94 (#2495–#2498).
- Sổ tay [vì sao hay tra sai](so-tay-tra-sai/), có cả nguồn câu hỏi thật của khách.
- [Sổ tay phương pháp và tổng quan nghiên cứu](nghien-cuu/), làm chất liệu cho bài nghiên cứu.

## Mốc tiếp theo

| Mốc | Nội dung | Điều kiện xong |
|---|---|---|
| M1 | Các chương chứa 60 nhóm khách hỏi nhiều nhất (`data/ho-so-ma/thu-tu-cuon-chieu.json`): 84, 85, 39, 73, 87, 90, … | Mỗi chương gộp, nhóm vàng 0 lần sai |
| M2 | Đo rộng cho chương không có bảng vàng: dùng thông báo phân loại chính thức của Hải quan làm phép thử cuối. Đây không phải đáp án; ngược thì soát lại | Có báo cáo theo chương |
| M2b | **Móng v2 đa hướng** ([kế hoạch](ke-hoach-mong-v2.md), ADR-0013): lõi tri thức tự xây (học từ oz-cortex), thực thể, 3 công cụ Cổng; GĐ 0–4 | Móng tay giả qua Cổng bằng MiniMax 3.1 Flash: 0 câu hỏi, đủ căn cứ. **30/11:** Ch.39 đủ 3 khâu trên máy thật (#2568–#2572); mốc đạt trên máy dev và qua mã Cổng (4/8 lần), còn đo `/tro-ly` sau khi gộp ozplugin#646 |
| M3 | Giai đoạn 2: nối dữ liệu mới vào Cổng MCP, **chạy bóng** song song bản cũ ([kế hoạch](ke-hoach-giai-doan-2-di-bang.md)) | So trên câu hỏi thật, 0 lần sai ở nhóm bật |
| M4 | Bật thật theo từng nhóm đã đạt | — |
| M5 | Đủ 97 chương | — |

## Thợ và nút thắt

- **agy** (Mac): người phản biện chính, vì máy có `gemini-4-argon-high`. Đây đang là **nút thắt**: Ch.73, 87 và 51 nhóm Ch.84 chờ phản biện.
- **gpu-agy** (máy GPU nhà): người đọc (`neon-high`), chạy Gemma cho việc cơ bắp như tầng tên khác.
- **5060-agy** (máy mới, #2493): đang cài. Nếu có argon thì gỡ được nút thắt.
- **Thợ HS Paperclip 01–03**: việc phụ (J2, nguồn sổ tay, tổng quan nghiên cứu).
