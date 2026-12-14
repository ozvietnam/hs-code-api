# ADR-0020 — Ba làn duyệt PR theo rủi ro: cửa một chiều cần Giám đốc dự án duyệt thay CEO, phần còn lại giữ như cũ, tài liệu vận hành đi nhanh

- **Trạng thái:** CEO Anh Thắng quyết ngày `13/12/2026`: đồng ý hướng ("đồng ý, em soạn quyết định ba làn duyệt đi"), rồi đồng ý cả ba điểm theo kiến nghị và **uỷ quyền duyệt làn 2 cho Giám đốc dự án** (mục "CEO đã quyết"). Có hiệu lực khi Quản trị dự án duyệt gộp PR #3013. PR đó không đổi cơ chế gộp nào; nó chỉ thêm bộ xếp làn ở chế độ báo. Cổng chặn theo làn là việc của bước 2.
- **Liên quan:** [ADR-0015](0015-ban-giao-quyen-quan-tri-va-duyet-mac-agy.md) (khoá duyệt gộp), [`docs/van-hanh/cong-gop-chay-test.md`](../van-hanh/cong-gop-chay-test.md) (Luật 9, "không tự gộp PR do chính mình viết"), `.github/qt-duyet/qt-duyet.mjs` (vùng khoá), Luật `L1`, `L5` của [`docs/luat-duong-khach.md`](../luat-duong-khach.md).
- **Mã:** `scripts/lan-duyet.mjs` (bộ xếp làn và phép đo), `scripts/test-lan-duyet.mjs`.

## Bối cảnh

Kho đã có **hai mức** duyệt, không phải một:

1. PR chạm **vùng khoá** (`lib/`, `api/`, `server.js`, `data/luat/`, `data/prompts/`, `.github/`, `Dockerfile`, `package*.json`) cần chữ ký `ed25519` của Quản trị trên đúng commit đầu nhánh (ADR-0015).
2. Mọi PR cần một trạm khác soát độc lập, và người viết không tự gộp (Luật 9).

Chỗ còn hở: trong vùng khoá, **một hàm tiện ích và việc mở một đường vào công khai được duyệt y như nhau**. Mọi trạm và CEO lại dùng chung một tài khoản GitHub, nên một dòng "CEO đồng ý" gõ trên PR không chứng minh được gì.

## Số đo (13/12/2026, `node scripts/lan-duyet.mjs --do=200`, 200 PR gộp gần nhất, từ 07/12 đến 13/12)

| | Làn 0 | Làn 1 | Làn 2 |
|---|---|---|---|
| Số PR | `13` | `180` (trong đó `106` chạm vùng khoá) | `7` |
| Giờ từ lúc mở tới lúc gộp, trung vị | `0,7` | `1,19` | `1,38` |
| Giờ chờ dài nhất | `4,19` | `109,63` | `20,89` |
| Số dòng đổi, trung vị | `47` | `407` | `586` |

Bảy PR làn 2 đều thuộc nhóm mở đường vào (`routes.json`, `lib/public-access.js`) hoặc triển khai (`server.js`). Còn `23` PR chạm bảng cờ mà phép đo này không so được hai bản, nên số PR làn 2 vì bật sẵn cờ chưa đếm được.

Đọc số:

- **Kho không tắc ở khâu duyệt.** Trung vị chờ gộp chỉ hơn một giờ ở cả ba làn. Nhận định "mọi PR đi chung một làn nên hàng đợi dồn lại" nêu khi đề xuất là **sai**; hàng đợi thật nằm ở sức làm và sức kiểm của các trạm, không ở khâu gộp.
- **Làn 0 lợi ít:** `13` trên `200` PR, mỗi PR vốn chỉ chờ trung vị `42` phút.
- **Giá trị của ba làn nằm ở làn 2:** PR mở đường vào ra ngoài đang được gộp sau trung vị `83` phút với trung vị `586` dòng, cùng một cửa với mọi PR khác.

## Quyết định

1. **Làn do máy xếp, không do người viết tự khai.** `scripts/lan-duyet.mjs` đọc danh sách tệp (và hai bản bảng cờ khi PR chạm bảng cờ) rồi trả làn kèm lý do. Một tệp làn 2 là đủ để cả PR vào làn 2. Làn 0 đòi mọi tệp thuộc danh sách trắng. Không xếp được (chạm bảng cờ mà thiếu bản để so) thì coi là chưa xếp xong, không mặc nhiên là làn 1.

2. **Làn 2 — cửa một chiều.** Việc sai thì khó quay lại hoặc lộ ra ngoài:

   | Mã lý do | Gồm |
   |---|---|
   | `KHOA_VA_CI` | `.github/` (khoá duyệt, cổng bảo vệ, quy trình CI) và `scripts/lan-duyet.mjs` (chính bộ xếp làn: cổng CI chạy tệp này, nới nó là nới cổng; thêm 14/12/2026) |
   | `TRIEN_KHAI` | `Dockerfile`, `docker-compose*`, `package.json`, `package-lock.json`, `server.js` |
   | `MO_DUONG_VAO` | `routes.json`, `lib/auth.js`, `lib/cors.js`, `lib/public-access.js`, `lib/public-llm.js`, `lib/public-llm-meter.js` |
   | `RIENG_TU_VA_CHUOI_MO_HINH` | `lib/llm-privacy.js`, `lib/privacy-filter.js`, `lib/llm-tier.js`, `lib/llm.mjs` |
   | `BAT_SAN_CO_DOI_QUYET_DINH_LLM` | trong `data/luat/bang-co.json`: một cờ có `doiQuyetDinhLLM` chuyển `macDinhBat` sang bật, kể cả cờ mới khai mà bật ngay |
   | `GO_CO_DOI_QUYET_DINH_LLM` | gỡ một cờ như vậy khỏi bảng (mất công tắc quay lại) |

   Yêu cầu của làn 2 = mọi yêu cầu của làn 1 **cộng** hai thứ: **Phiếu làn 2** trong thân PR (mục 5) và **dòng duyệt làn 2 của Giám đốc dự án** trên đúng commit đầu nhánh (mục 6). Quản trị chỉ ký khi đủ cả hai.

3. **Làn 1 — mặc định, giữ nguyên như hiện nay.** Soát độc lập, không tự gộp; chạm vùng khoá thì cần chữ ký. ADR này không nới và không siết gì ở làn 1.

4. **Làn 0 — tài liệu vận hành.** Danh sách trắng, cố ý hẹp: `docs/giao-viec/`, `docs/viec/`, `docs/lich-su/`, `docs/activeContext.md`, `docs/roadmap.md`. CI xanh là người viết được gộp, không cần trạm khác soát. **Không** thuộc làn 0: quyết định kiến trúc, khế ước và tệp mẫu, luật đường khách, `CLAUDE.md`, `AGENTS.md`, `.agents/`, mọi hướng dẫn cho tác nhân; các tệp đó định hướng việc của cả đội nên ở làn 1.

5. **Phiếu làn 2** — viết bằng lời thường, không quá mười dòng:
   - **Phục vụ mục tiêu nào** của dự án, và nếu không làm thì mục tiêu đó chậm ở đâu.
   - **Đổi gì với khách hoặc với bên ngoài.**
   - **Bằng chứng:** số đo trước và sau, hoặc kết quả chạy bóng (Luật `L5`), kèm lệnh đo.
   - **Sai thì sao:** thiệt hại xấu nhất hình dung được.
   - **Quay lại thế nào:** một bước cụ thể (tắt cờ nào, hoàn commit nào) và mất bao lâu.
   - **Ai chịu trách nhiệm theo dõi sau khi gộp**, trong bao lâu.

6. **Ai duyệt làn 2.** CEO không đọc mã và chỉ theo mục tiêu, nên CEO uỷ quyền: **Giám đốc dự án (phiên `gd-hs-code-api`) duyệt làn 2 thay CEO.**
   - **Duyệt gì:** Phiếu làn 2 có khớp với thay đổi thật không; số đo trong phiếu có chạy lại được không; bước quay lại có thật không; các luật cứng về dữ liệu khách, khoá và quyền truy cập có còn nguyên không; thay đổi có phục vụ mục tiêu ghi trong phiếu không.
   - **Ghi thế nào:** một bình luận trên PR có dòng `GD-DUYET-LAN-2 <sha 40 ký tự của commit đầu nhánh>` kèm kết luận ngắn, và một dòng cùng nội dung lên hộp thư công ty. Đẩy commit mới là phải duyệt lại. Dòng này không phải chữ ký số; chữ ký `ed25519` của Quản trị vẫn là khoá gộp.
   - **Không được duyệt thay:** (a) PR làn 2 do chính Giám đốc dự án viết, vì người viết không tự chấm; PR đó cần một trạm khác soát và được báo CEO bằng lời về mục tiêu. (b) Thay đổi **chính luật** về nơi dữ liệu của khách được phép đi (ví dụ thêm một nhà cung cấp mô hình vào danh sách được nhận dữ liệu tờ khai); đó là quyết định kinh doanh, vẫn của CEO.
   - **CEO theo dõi bằng mục tiêu:** mỗi tuần Giám đốc dự án gửi CEO một bản kê các PR làn 2 đã gộp, mỗi PR một dòng lời thường (đổi gì với khách, số đo đi lên hay xuống), kèm PR nào gộp mà không có dòng duyệt. CEO giữ quyền dừng hoặc yêu cầu quay lại bất kỳ thay đổi nào. Thay đổi đưa một tính năng tới khách thật được báo CEO ngay khi duyệt, không chờ bản kê tuần.
   - **Vì cả đội dùng chung một tài khoản GitHub**, dòng duyệt gõ tay có thể bị giả. Bản kê hằng tuần đối chiếu dòng duyệt trên PR với dòng trên hộp thư công ty để giả mạo bị lộ.

7. **Áp dụng theo ba bước, bước sau chỉ làm khi bước trước có số:**
   - **Bước 1 (PR mang ADR này):** bộ xếp làn và test, chỉ báo, không chặn gì.
   - **Bước 2 (giao Quản trị `mac-agy`):** thêm một cổng CI ghi làn lên PR và đỏ khi PR làn 2 thiếu Phiếu làn 2 hoặc thiếu dòng `GD-DUYET-LAN-2` trên đúng commit đầu nhánh. Việc này sửa `.github/` nên chính nó là PR làn 2. Trước khi có cổng này, Giám đốc dự án vẫn soát các PR làn 2 nhưng có thể soát sau khi PR đã gộp.
   - **Bước 3 (sau hai tuần có số của bước 2):** mới bật quyền tự gộp cho làn 0, và rà lại danh sách cửa một chiều theo các PR thật.

## CEO đã quyết (13/12/2026)

Lời CEO (chép lại, thêm dấu): "đồng ý cả ba điểm theo kiến nghị của em. nhưng em duyệt làn 2 thay anh. anh không biết code, nên không đọc được code viết đúng hay sai. anh chỉ quan tâm tới goal thôi."

| Điểm | Quyết định |
|---|---|
| Làn 0 có bật không | Giữ trong quyết định, bật ở bước 3 sau khi có số của bước 2. Lợi nhỏ (`13` trên `200` PR, mỗi PR vốn chờ `42` phút). |
| Ai duyệt làn 2 | Giám đốc dự án duyệt thay CEO (mục 6). CEO theo dõi bằng bản kê hằng tuần viết theo mục tiêu. |
| Danh sách cửa một chiều | Như mục 2. Theo số đo khoảng `7` PR mỗi tuần, chưa tính các PR bật sẵn cờ. |

## Việc không thuộc ADR này

- **Cỡ PR.** `98` trên `200` PR đổi hơn `400` dòng, `46` PR hơn `1.000` dòng. PR to làm người soát khó đọc kỹ; cần một quyết định riêng.
- **Dữ liệu ngoài vùng khoá.** Nhiều tệp trong `data/` (từ điển thực thể, sổ tay, Bước 0) đổi được kết quả phân loại mà không cần chữ ký; hiện dựa vào các cổng máy của từng kho. Chưa đo.
- Công cụ soát tự động của GitHub đang bỏ qua lượt soát vì hết hạn mức; không nằm trong ba làn.

## Giới hạn đã biết

- Làn xếp theo **đường dẫn**, cộng một phép so nội dung cho bảng cờ. Một thay đổi nguy hiểm nằm trong tệp làn 1 (ví dụ một hàm trong `lib/` tự gọi mô hình ngoài luồng riêng tư) không bị bắt ở đây; phần đó vẫn dựa vào Luật `L1` và các cổng hiện có.
- Số đo lấy trong một tuần, phần lớn PR là của các trạm `agy`; tuần khác có thể khác.
- Phép đo chưa đếm được PR làn 2 vì bật sẵn cờ (`23` PR chạm bảng cờ chưa so hai bản).
- "Giờ chờ gộp" tính từ lúc mở PR, gồm cả thời gian PR còn là bản nháp.
- **Dòng duyệt làn 2 không có chữ ký.** Khác với `MAC-AGY-DUYET` (chữ ký `ed25519`), dòng `GD-DUYET-LAN-2 <sha>` chỉ là chữ. Cổng CI (PR #3023) chỉ nhận dòng này từ tài khoản có quyền trên kho (chủ kho, thành viên, cộng tác viên), nên người ngoài không tự duyệt được. Nhưng mọi trạm của công ty dùng chung một tài khoản GitHub, nên giữa các trạm với nhau dòng này dựa trên kỷ luật: chỉ phiên Giám đốc dự án được viết, và không viết cho PR của chính mình. Muốn chặt hơn thì cần một khoá ký riêng cho vai này; chưa làm.
- **Người duyệt làn 2 là một phiên AI.** Nó đọc được mã và chạy lại được số đo, nhưng có thể sai như mọi người soát; hai lớp còn lại (trạm khác soát độc lập, chữ ký của Quản trị) vẫn giữ nguyên, và các cổng máy vẫn là lớp chính.
- Phiên Giám đốc dự án có thể bị thay bằng phiên khác; quyền duyệt gắn với vai, không gắn với một phiên cụ thể. Phiên mới phải đọc ADR này trước khi duyệt.
- Người có quyền quản trị kho vẫn tắt được bảo vệ nhánh; ADR này, như ADR-0015, chỉ chặn gộp vội và gộp nhầm.
