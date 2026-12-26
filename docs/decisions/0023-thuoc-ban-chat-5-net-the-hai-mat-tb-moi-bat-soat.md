# ADR-0023 — Thước bản chất 5 nét neo vào chữ luật; thẻ bản chất hai mặt cho từng sổ tay; TB-TCHQ theo Danh mục hiện hành lệch sổ tay thì dừng chờ người soát

- **Trạng thái:** ĐỀ XUẤT (bản nháp). CEO chốt ba điểm trong phiên làm việc `23/12/2026`: "Thêm nét thứ năm", "Cả máy và người", "TB mới thì bắt soát". Có hiệu lực khi Quản trị dự án duyệt gộp PR mang tệp này.
- **Thay thế một phần:** [ADR-0016](0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md) trụ cột 1 mục 1 (thước `4` nét thành `5` nét; phần trần bậc giữ nguyên). **Bổ sung:** [ADR-0014](0014-sau-manh-ghep-hoan-thien-phan-loai-hs.md) mục 3.5 (tiền lệ `TB-TCHQ`).
- **Liên quan:** [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md), [ADR-0007](0007-dieu-kien-nguyen-tu-bang-anh-em.md), [ADR-0017](0017-bang-chua-duyet-chi-tu-van-khong-bat-review.md), [`docs/huong-dan-trich-tb-tchq.md`](../huong-dan-trich-tb-tchq.md), kho [`oz-wiki-plhq`](https://github.com/ozvietnam/oz-wiki-plhq).

## Bối cảnh

"Bản chất hàng hoá" đang nằm ở ba nơi, mỗi nơi một bộ từ: thước 4 nét ở Bước 0 (ADR-0016), điều kiện trong sổ tay nhóm 4 số, và phần mô tả hàng trong thông báo `TB-TCHQ`. Chữ luật định nghĩa nó thì nằm bên `oz-wiki-plhq` và sổ tay chưa dẫn tới.

Số đo ngày `23/12/2026` trên `origin/main` `aefb4ed62`, đếm bằng `jq` trên tệp dữ liệu, `0` lượt LLM:

- **Sổ tay** (`data/so-tay/`, `1.269` tệp, mỗi nhóm 4 số một tệp). Ô `nguon` trích: chú giải nhóm `12.708` lượt, biểu thuế `11.520`, chú giải chi tiết WCO `3.722`, tiêu đề `2.142`, chú giải chương `1.295`, ý kiến WCO `430`, SEN `156`, chú giải phần `127`, văn bản chuyên ngành `1`. Không lượt nào trích `TB-TCHQ`.
- **Ô `nguonLoai` ghi ai duyệt** (`AI_DA_KIEM` `20.412`, `CLAUDE_DUYET` `6.619`, `MAY_SUY` `4.626`, `NGUOI_DUYET` `4.306`), không ghi câu trích thuộc tầng căn cứ nào.
- **Từ vựng dữ kiện phân mảnh:** ô `fact` có `3.497` tên khác nhau. `chatLieu` (`274` lượt) và `chat_lieu` (`115`) cùng nghĩa; `congDung` (`501`) và `dungCho` (`1.399`) cùng nghĩa; `tenLoai` xuất hiện `5.614` lượt nhưng chứa tên dòng, không phải loại dữ kiện (bệnh ADR-0007 đã nêu).
- **Mức độ chế biến:** dò theo tên dữ kiện, ít nhất `172/1.269` sổ tay có điều kiện kiểu chế biến, dưới `185` tên khác nhau. Đây là mức sàn: Chương `09`, `24`, `48` ra `0` dù biểu thuế có phân biệt (rang hay chưa rang, tráng phủ hay không).
- **`TB-TCHQ`** (`data/luat-goc/thong-bao.jsonl`, `3.085` bản ghi, phủ `453/1.269` nhóm): `2.444` bản ban hành trước `01/12/2022`, `641` bản từ `01/12/2022`. `2.182` bản có sẵn đoạn "Tên gọi theo cấu tạo, công dụng" nhưng để trong ô `nguyenVan` dạng chữ liền.
- **Luật khung chưa được dẫn:** trong `lib/`, `data/luat/`, `docs/decisions/`, `docs/hop-dong/`, số tệp nhắc `117/QĐ-CHQ` là `0`, `2169/QĐ-CHQ` là `0`, `85/2026/TT-BTC` là `3`.

Chữ luật, đọc trong `oz-wiki-plhq` `ed75f672` ngày `23/12/2026`:

| Văn bản | Nguyên văn | Bậc nguồn |
|---|---|---|
| NĐ `08/2015/NĐ-CP` Điều 16 khoản 2 | "Việc phân loại hàng hóa căn cứ vào hồ sơ hải quan, tài liệu kỹ thuật và các thông tin về thành phần, tính chất lý, hóa, tính năng, công dụng của hàng hóa xuất khẩu, nhập khẩu." | A |
| TT `85/2026/TT-BTC` Điều 3 khoản 3 | "để xác định các thông tin về thành phần, tính chất lý, hóa, tính năng, công dụng của hàng hóa xuất khẩu, nhập khẩu" | A |
| TT `85/2026/TT-BTC`, Mẫu số `04/TBKQPTPL/2026`, mục 3 | "Kết quả phân tích hàng hoá và các thông tin khác về thuộc tính của hàng hoá (như công dụng, quy trình sản xuất,… nếu ảnh hưởng đến việc xác định bản chất hàng hóa)" | A |
| TT `121/2025/TT-BTC`, chỉ tiêu `1.78` tờ khai nhập | "Ghi rõ tên hàng, nhãn hiệu, quy cách phẩm chất, thông số kĩ thuật, thành phần, hàm lượng, tính chất lý hóa, cấu tạo, model, kí/mã hiệu, đặc tính, công dụng quy cách đóng gói, nhà sản xuất và các tiêu chí khác được sử dụng làm căn cứ xác định mã số của hàng hóa" | A |
| Quy trình kèm QĐ `117/QĐ-CHQ`, phần hồ sơ báo cáo vướng mắc phân loại | "bản chất hàng hóa (thành phần, cấu tạo, chất liệu, tính chất lý, hóa, tính năng, công dụng, cơ chế hoạt động...)" | B (bản quét chữ từ PDF ký số) |

TT `14/2015/TT-BTC` và TT `17/2021/TT-BTC` đã hết hiệu lực từ `15/09/2026`, bị TT `85/2026/TT-BTC` thay; tài liệu mới không dẫn hai thông tư cũ.

## Quyết định

1. **Thước bản chất có 5 nét.** Bốn nét của ADR-0016 giữ nguyên, thêm nét thứ năm.

   | Nét | Chữ luật tương ứng |
   |---|---|
   | Chất liệu | thành phần, chất liệu, hàm lượng |
   | Dạng tồn tại và kích thước | cấu tạo, tính chất lý hóa, quy cách |
   | Công dụng | công dụng, tính năng |
   | Cách làm việc | cơ chế hoạt động |
   | **Quy trình sản xuất / mức độ chế biến** | quy trình sản xuất (Mẫu số `04/TBKQPTPL/2026` mục 3) |

   Nét thứ năm trả lời câu "hàng đã qua công đoạn nào": tươi, ướp lạnh, đông lạnh, sấy, hun khói; thô hay tinh chế; cán nóng, cán nguội, mạ, phủ; nguyên sinh hay tái sinh. "Đã lắp ráp hay tháo rời" thuộc nét dạng tồn tại, vì luật xử bằng Quy tắc 2a (TT `85/2026/TT-BTC` Điều 8).

2. **Nét thứ năm không chặn Bước 0.** Trần bậc `0 → 4 → 8` và "hai bản chất sống còn" của ADR-0016 giữ nguyên. Nét thứ năm chỉ được hỏi tại bậc mà sổ tay của nhóm đang xét có điều kiện dùng tới nó.

3. **Một bảng trục bản chất dùng chung.** Mỗi tên dữ kiện (`fact`) trong sổ tay quy về đúng một trục, mỗi trục nằm dưới đúng một nét. Không sửa tay `1.269` sổ tay: gom bằng bảng ánh xạ và cổng máy; tên dữ kiện mới phải khai vào bảng mới qua cổng. Người thi công đọc `data/tu-vung/tu-vung@2.json` trước để không dựng trùng.

4. **Mỗi câu trích mang tầng căn cứ, máy suy từ ô `nguon`.** Dùng bốn tầng `oz-wiki-plhq` đã chốt (`wiki/summary/dong-bo-quan-diem-phan-loai.md`): quy tắc phân loại, biểu thuế kèm chú giải, văn bản danh mục, tiền lệ. Nghĩa của `nguonLoai` không đổi. Chữ luật khung không chép vào kho này: dẫn bằng mã `vb.<số hiệu>.d<điều>` (khuôn đã có trong sổ tay, ví dụ `vb.tt08-2021-bnnptnt.d1`), nội dung do `oz-wiki-plhq` giữ.

5. **Mỗi sổ tay có một thẻ bản chất hai mặt, máy sinh, không viết tay, không LLM.**
   - Với từng nét: nhóm dùng trục nào, trục đó quyết định ở bậc `4`, `6` hay `8` số, câu trích và tầng căn cứ. Nét nhóm không dùng thì ghi rõ "không dùng để phân biệt".
   - Mặt máy đọc là dữ liệu có khuôn. Mặt người đọc sinh từ đúng dữ liệu đó, thêm cột chứng từ chứng minh từng nét.
   - Cột chứng từ chỉ ghi khi có nguồn dẫn (chỉ tiêu `1.78`; TT `85/2026/TT-BTC` Điều 10 khoản 1 điểm d). Ô chưa có nguồn để trống và mang trạng thái `CHUA_KIEM`, phân biệt với `KHONG_CO` (L6).

6. **`TB-TCHQ` vào sổ tay làm ca mẫu.** Tách phần "Tóm tắt mô tả và đặc tính hàng hóa" của thông báo thành giá trị trên các trục. Việc tách theo ADR-0007 mục 5: hai phiếu khác hãng, chỉ gửi chữ thông báo công khai, không gửi tên doanh nghiệp hay số tờ khai. Ca khớp sổ tay thành ca thử của cổng 10 DÒ. Ca lệch vào `docs/giao-viec/so-tay/tien-le-lech/`. Thông báo vẫn là văn bản cá biệt: không bao giờ là điều kiện đóng.

7. **Luật dừng theo độ mới của thông báo.**
   - Thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực (hiện là `01/12/2022`, TT `31/2022/TT-BTC`), cùng mặt hàng, kết luận lệch sổ tay: không tự chốt, trả trạng thái cần người soát bằng cơ chế `review.needed` sẵn có, kèm số hiệu thông báo.
   - Thông báo trước mốc đó: chỉ cảnh báo và hạ trạng thái tự chốt như ADR-0014.
   - "Cùng mặt hàng" nghĩa là trùng giá trị trên mọi trục mà sổ tay của nhóm dùng để phân biệt ở bậc đang xét. Thiếu giá trị ở trục nào thì chưa xác định là cùng mặt hàng, chỉ cảnh báo.
   - Mọi trường hợp máy không tự đổi mã (L3).

8. **ADR này không đổi đường khách.** Thi công đi sau công tắc mặc định tắt (tên dự kiến `hs_the_ban_chat`, `hs_tb_moi_bat_soat`, khai trong `data/luat/bang-co.json` khi thi công, L8), chạy bóng và đo trước khi bật.

## Thử trước khi cuốn chiếu

Năm nhóm có nhiều thông báo nhất tính từ `01/12/2022`: `3004` (`38` bản), `2106` (`37`), `3926` (`30`), `8517` (`29`), `3824` (`28`). Thước đo:

- Bộ `50` ca `TB-TCHQ` sẵn có (`tests/bo-50-ca-tb-tchq.json`, `scripts/test-benchmark-50-ca-tb-tchq.mjs`): số trước và sau.
- Với từng nhóm thử: số thông báo tách được đủ trục, số khớp, số lệch, số lượt bật "cần người soát".

## Rủi ro đã biết

- Con số `172` sổ tay là mức sàn do dò theo tên. Phải gom từ vựng (mục 3) trước thì nét thứ năm mới phủ đúng.
- Định nghĩa trong ngoặc của Quy trình `117/QĐ-CHQ` là nguồn bậc B và nằm ở phần hồ sơ vướng mắc, không phải điều khoản định nghĩa. Dùng để giải thích; căn cứ bắt buộc vẫn là NĐ `08/2015/NĐ-CP` và TT `85/2026/TT-BTC`.
- Luật dừng (mục 7) làm tăng việc cho người soát. Phải đo tỉ lệ bật ở chạy bóng trước khi mở cho khách.
- Định nghĩa "cùng mặt hàng" phụ thuộc chất lượng bảng trục; bảng thiếu trục thì luật dừng ít bật hơn thực tế.
- Người thi công đối chiếu ADR-0017 trước khi nối `review.needed`.

## Việc kéo theo

- **`hs-code-api`:** khế ước, bộ mẫu và cổng máy cho bảng trục và thẻ bản chất (làm theo cách khế ước trước của ADR-0014); sửa khế ước `docs/hop-dong/s1b-cong-du-ban-chat-buoc-0.md` sang 5 nét; cập nhật `docs/roadmap.md` và `docs/activeContext.md` khi PR này gộp.
- **`oz-wiki-plhq`** (đã mở ozvietnam/oz-wiki-plhq#1327):
  - Tệp `data/dieu-khoan-day-du/85-2026-tt-btc.dieu.jsonl` đang cụt ở chỗ văn bản sang trang: Điều 6 dừng ở điểm c khoản 1, Điều 11 dừng giữa khoản 3, Điều 12 chỉ có khoản 1.
  - Quy trình kèm QĐ `117/QĐ-CHQ` chưa tách thành từng điều (tệp điều khoản chỉ có 3 điều của quyết định), nên chưa dẫn được bằng mã.
  - Trang `wiki/concepts/phan-loai-ma-hs.md` ghi Điều 16 NĐ `08/2015/NĐ-CP` được sửa bởi khoản 15 Điều 1 NĐ `167/2025/NĐ-CP`, trong khi TT `85/2026/TT-BTC` Điều 3 dẫn khoản đó cho khoản 5 Điều 29. Cần đối chiếu nguyên văn.

## Bổ sung ngày 26/12/2026

CEO đồng ý cả hai điểm trình trong `docs/giao-viec/so-tay/xac-nhan-net/cum-khong-dung.md` ("Đồng ý tất cả"):

1. **Ký theo cụm.** Sáu cụm A đến F, 1.607 ô nét, được xác nhận là nhóm không dùng nét đó. CEO ký theo cụm, không đọc riêng từng ô; mỗi ô mang `theo: cum:<chữ>` để rút được cả cụm. Chữ luật cho thấy có dùng thì vẫn thắng chữ ký.
2. **Tên chất, tên loài là chất liệu.** Khi tên hàng chính là tên một chất hoặc một loài ("axit nitric", "thịt lợn") thì tên đó trả lời câu "hàng làm bằng gì". Áp cho 164 nhóm.

3. **Ký tiếp hai phiếu.** CEO trả lời "Không dùng" cho câu hỏi ký cả bốn phiếu hay chỉ phiếu lượt 2 và lượt 5. Câu trả lời không nêu phạm vi nên chỉ ghi phần có trong cả hai lựa chọn: phiếu lượt 2 (cụm G, H, I, K, L, 454 ô) và phiếu lượt 5 (cụm Z, 23 ô). Phiếu lượt 3, lượt 4 và câu hỏi "tên hàng nói luôn công dụng" (92 nhóm) vẫn chờ. Sau đó đối chiếu chú giải Chương, rút 23 ô khỏi hai phiếu đã ký (còn 432 và 22) và 14 ô khỏi sáu cụm A đến F ký trước đó (còn 1.593) vì chú giải nêu nét đó làm điều kiện vào nhóm: theo S10, điều kiện từ chú giải pháp lý cũng là "có dùng", và phiếu đã ghi trước rằng chữ luật thắng chữ ký.
4. **Cách đọc chú giải pháp lý khi xét một nét** (Claude chốt khi sửa theo lời soát của QT ở #3411, chưa có người hải quan xác nhận):
   - "Đóng gói để bán lẻ" là nét dạng, áp đều cho mọi nhóm.
   - "Pha trộn" là thành phần, thuộc nét chất liệu, theo bảng từ sẵn có của kho. Vì vậy quy trình của `15.21`, `30.04`, `31.02`, `31.04` vẫn là không dùng.
   - Chú giải chung của cả Chương hoặc Phần: nói về chính hàng của Chương (`08` "không ăn được", `82` chất liệu lưỡi cắt) thì ghi vào từng nhóm; nói về chất được pha thêm, cách đóng bộ, hoàn thiện, hoặc hàng thuộc nơi khác thì để ở tầng Chương.
   - Định nghĩa một chất liệu ("plastic", "lông thô") chỉ tính cho nét chất liệu, không lan sang nét khác của nhóm làm từ chất đó.
   - "Có hoặc không", "bất kể", "ngay cả khi", "có thể được" nghĩa là không ảnh hưởng tới nhóm.
   - Tên hàng được chuyển sang nhóm khác ("đá lợp mái") không phải điều kiện; tên nhóm có nói luôn công dụng thì xem điểm 6.

   Áp cách đọc này cho cả kho thì thêm 208 ô có dùng, rút thêm 100 chữ ký: sáu cụm A đến F còn 1.529 ô, phiếu lượt 2 còn 398, phiếu lượt 5 còn 20. Hai phiếu chờ ký còn 470 và 51 ô, câu hỏi "tên hàng nói luôn công dụng" còn 79 nhóm. Cổng máy ở S10 chặn lỗi này lọt lại. QT đồng ý dùng các cách đọc này để ghi dữ liệu, với điều kiện có người hải quan đọc trước khi bật `HS_THE_BAN_CHAT`.
5. **Ký phiếu lượt 3 và lượt 4.** CEO trả lời "Ký cả 2 đi" cho câu hỏi ký "không dùng" phiếu lượt 3 (cụm M, N, P, Q, R, S, 470 ô) và lượt 4 (cụm T, U, V, X, Y, 51 ô). Ký theo cụm như điểm 1. Cùng lúc rút hai chữ ký của phiếu lượt 2 (quy trình của `42.06`, `95.07`) vì chú giải 1(c) Chương 95, còn 396 ô.
6. **Tên hàng nói luôn công dụng là nét công dụng.** CEO trả lời "Có tính đi" (26/12/2026) cho danh sách 79 nhóm mà tên nhóm tự nói công dụng, không cần chữ "dùng để" (nến, phân bón, diêm, nhạc cụ hơi). QT soát #3417 bỏ ba nhóm có tên chỉ nói chất liệu hoặc dạng (`71.16`, `83.07`, `98.47`), ba ô đó chờ người hải quan. Bốn ô CEO đã ký "không dùng" trước đó có tên cùng kiểu (`65.02` thân mũ, `74.15` đinh, `90.12` kính hiển vi, `97.04` tem bưu chính): CEO trả lời "Đổi cả bốn", đã rút chữ ký và ghi là có dùng. Nay là 80 nhóm.

Hệ quả kỹ thuật kèm theo: máy chưa đọc được tên chất, tên loài trong mô tả hàng, và chưa đọc được công dụng từ tên hàng, nên ở các nhóm thuộc điểm 2 và điểm 6 phép so trục chưa được kết luận "cùng mặt hàng" (S11 mục 3). Hoãn viết bộ đọc tên chất: đo ngày 26/12/2026 chỉ 4 trong 794 thông báo mới rơi vào các nhóm này, và ba trong bốn chất không có tên trong dòng thuế.
