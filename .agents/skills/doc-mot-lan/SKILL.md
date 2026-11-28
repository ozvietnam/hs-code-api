---
name: doc-mot-lan
description: "Quy trình đọc một lần từ Chương (2 số) xuống Nhóm (4 số), Phân nhóm (6 số) và Dòng (8 số) theo tiêu chuẩn QT (ADR-0011, thẻ M-82): dựng gói đủ luật, mô hình mạnh đọc trọn một lần, mô hình mạnh khác dòng phản biện đúng 1 vòng cho mọi điểm mơ hồ đồng thời soát theo bảng 5 luật, máy chỉ kiểm câu trích nguyên văn và vân tay gói đọc, kèm 5 luật đọc cốt tử từ thực chiến chấm bảng vàng."
---

# Skill `doc-mot-lan` — Đọc Một Lần Từ Chương Xuống Dòng 8 Số Theo Tiêu Chuẩn QT (ADR-0011 · M-82)

## 1. Mục đích, Phạm vi & Phân vai (ADR-0011)

Xây dựng cơ sở dữ liệu luật phân loại mã HS theo phương pháp **đọc một lần từ trên xuống dưới (`2 → 4 → 6 → 8`)** thay cho vòng lặp *"mô hình rẻ soạn — sai thì sửa cổng"*. Cổng máy chỉ kiểm hình thức và câu trích nguyên văn; phần nghĩa luật do cặp **Người đọc mạnh** và **Người phản biện mạnh khác dòng** giải quyết trong đúng một vòng phản biện rồi hệ thống hoá theo tiêu chuẩn QT.

- **Nơi lưu:** `data/ho-so-ma/doc-mot-lan/<chương>/` (`chuong.json`, `<nhóm>.json`, `diem-mo-ho.jsonl`, `dieu-kien.jsonl`, `bang-anh-em.jsonl`), chưa thay dữ liệu cũ ở `data/ho-so-ma/dieu-kien/`.
- **Nhánh & Worktree:** Làm việc trên worktree cô lập `/Users/ozvietnamdesktop/Documents/Claude/Projects/hs-code-api-wt/<slug>` với nhánh `agy/...` tách sạch từ `origin/main`.
- **An toàn & Soạn mù:**
  - Không sửa đường khách L1 (`api/`, `lib/`, `data/prompts/`, `lib/llm-tier.js`, `lib/llm.mjs`), không lộ dữ liệu riêng tư (`data/oz-export/*`, `oz-gold*`, `.env`, `.keys/`), không dùng tiền lệ `tb:` hay `wco:`, tuyệt đối không chạy `gh pr merge` hay push thẳng lên `main`.
  - Khi thí điểm chương có bảng vàng kiểm định: **tuyệt đối không mở** tệp bảng vàng (`docs/mong/the/M-81-vang-*.md`), `docs/mong/phieu-*/`, bình luận chấm điểm cũ, hay dữ liệu cũ của chương đó trong `data/ho-so-ma/dieu-kien/<chương>.jsonl` (dùng cờ `--soan-mu` khi dựng gói nhóm).
- **Phân vai 4 bên (`ADR-0011` mục 1):**
  1. **Người đọc (`nguoiDoc`)**: Mô hình mạnh nhất sẵn có trong gói (Claude Opus hoặc Gemini Pro bậc cao trong Antigravity; **cấm** dùng bản Gemini nhẹ làm người đọc, **cấm** dùng hạn mức Claude Max hay mô hình cục bộ yếu).
  2. **Người phản biện (`nguoiPhanBien`)**: Một mô hình mạnh **khác với người đọc** (`nguoiPhanBien !== nguoiDoc`, ví dụ `gemini-4-argon-high`; cấm lấy mô hình cục bộ yếu hơn đi chấm/phản biện mô hình mạnh hơn).
  3. **Máy (`goi-chuong.mjs`, `goi-nhom.mjs`, `khuon.mjs`, `doc-mot-lan.mjs`)**: Dựng gói đủ luật và chỉ kiểm tất định một điều: **mọi câu trích có thật nguyên văn trong `data/luat-goc` và gắn đúng câu nguồn** (`0` lỗi trích, `0` lỗi khuôn). Cổng `6–14` cũ chỉ chạy để xem cảnh báo, không phải điều kiện nghiệm thu.
  4. **QT**: Giữ tiêu chuẩn bản ghi, chấm đối chiếu bảng vàng theo đúng/sai và báo *"dùng N lần thì mấy lần sai"* (tuyệt đối không dùng phần trăm).

---

## 2. Trình tự đọc 6 bước & Khuôn tiêu chuẩn QT (ADR-0011 mục 2 & 3)

Mọi bản ghi đều mang các trường gốc: `ma`, `ten` (nguyên văn biểu thuế), `canCu: [{ idCau, trich }]` (chuỗi con nguyên văn từ `data/luat-goc`), `nguoiDoc` (tên mô hình thực tế), `vanTayGoi` (sha256 của gói đọc).

1. **Bước 1 — Bậc 2 (Chương 2 số):**
   - Chạy `node scripts/ho-so-ma/goi-chuong.mjs --chuong <ch> --out <goi-chuong.json>` để gom quy tắc GIR 1–6, chú giải Phần, chú giải Chương (`:cg:`), chú giải tổng quát (`:kq:`), tên nguyên văn mọi nhóm 4 số, cạnh loại trừ ra/vào của Chương và các nhóm/chương cạnh tranh do `timCgct` tìm.
   - Người đọc đọc trọn một lần, xuất bản ghi `CHUONG` (`phamVi`, `loaiTru`, `dinhNghia`, `uuTien`, `trucChinh`, `canhTranh`) và danh sách `DIEM_MO_HO` cấp chương.
2. **Bước 2 — Bậc 4 (Nhóm 4 số):**
   - Chạy `node scripts/ho-so-ma/goi-nhom.mjs --nhom <ma4> --soan-mu --out <goi-nhom.json>`.
   - Người đọc lấy bản ghi `CHUONG` làm bối cảnh bậc trên, đọc trọn gói nhóm một lần, ghi bản ghi `NHOM`:
     - `dieuKienCanDu`: điều kiện cần và đủ để hàng thuộc nhóm kèm câu luật;
     - `loaiTru`: hàng bị loại khỏi nhóm, nhóm/chương đích và câu luật;
     - `canhTranh`: **mọi nhóm được `timCgct` xếp trên nhóm này** (`canhTranhTimThay`) bắt buộc có câu phân ranh (`laCanhTranh: true`) hoặc lý do không cạnh tranh (`laCanhTranh: false`) kèm `canCu` nguyên văn;
     - `trucPhanNhom`: các trục chia từ 4 số xuống 6 số.
3. **Bước 3 — Bậc 6 và Bậc 8 (`DIEU_KIEN`, `bang-anh-em@1`, `MA_KET_QUA`):**
   - Đọc nối tiếp từ bậc 4 xuống tiêu đề 5 số (`:td`), phân nhóm 6 số và dòng 8 số trong cùng lượt đọc gói nhóm, lấy bản ghi bậc trên làm bối cảnh.
   - Mỗi nút có tên (`!loaiKhac`) tách đủ điều kiện nguyên tử (`DIEU_KIEN`) phân biệt với anh em cùng cấp và quy tắc `GIAI_CHONG` khi có giao thoa; dòng `"Loại khác"` là phần bù tất định của các anh em có tên cùng cha (`bang-anh-em.mjs`).
   - Dựng `MA_KET_QUA` cho từng mã 6 số và 8 số kèm `ketQua`: **`ĐÚNG`** khi có đủ câu luật nguyên văn ở mọi bậc trên đường đi và mọi anh em cùng cấp đều bị loại bằng câu luật; ngược lại ghi **`CHƯA ĐỦ DỮ KIỆN`** kèm `cauHoi` cụ thể để hỏi khách.
4. **Bước 4 — Phản biện đúng 1 vòng cho mọi `DIEM_MO_HO` đồng thời Soát theo Bảng 5 Luật (`#2483#issuecomment-7236230558`):**
   - Chuyển toàn bộ bản nháp (`NHOM`, `DIEU_KIEN`, `DIEM_MO_HO`) sang **Người phản biện** (`nguoiPhanBien` khác dòng mô hình với `nguoiDoc`, ví dụ `gemini-4-argon-high`) để đi **đúng một vòng** thực hiện đồng thời hai nhiệm vụ bằng chính mô hình mạnh đọc luật (không dùng cổng máy thay cho người phản biện):
     1. **Phản biện mọi `DIEM_MO_HO`:** viết `giaiThich`, `chungMinh[]` (chỉ trích nguyên văn câu luật, chú giải chi tiết và GIR), `phanBien` (lập luận pháp lý mạnh nhất cho cách hiểu đối lập), và đề xuất kết luận.
     2. **Soát theo Bảng 5 Luật (`soatBang5Luat`):** đọc kỹ đầu ra của Người đọc và đối chiếu từng mục thuộc ba nhóm bắt buộc:
        - **(a) Mọi dòng `"Loại khác"` và mọi mã có điều kiện lấy từ chú giải cấp trên (Luật 1 & Luật 2):** rà có chỗ nào kéo danh sách ví dụ ở chú giải nhóm 4 số xuống ép làm điều kiện cho phân nhóm con / dòng `"Loại khác"` làm mất câu hỏi về anh em có tên không; rà loại trừ ngoại nhóm có bị đặt nhầm ở nút con hay sót ở cửa nhóm `bieu:XXXX` (`ve: 0, phu: true`) không.
        - **(b) Mọi trục có `daTri: false` dùng chung cho nhiều anh em và mọi nút có chữ `"khác"` (Luật 3 & Luật 5):** với **từng cặp giá trị `(A, B)`** trên mọi trục đơn trị (`daTri: false`), Người phản biện **bắt buộc tự hỏi và trả lời bằng câu luật**: *"một món hàng có thể vừa là A vừa là B không?"*. Nếu luật không có câu nói rõ `A` và `B` loại trừ nhau (hoặc `tapDu` chỉ liệt kê tên dòng chứ không trích câu nói rõ loại trừ lẫn nhau), bắt buộc đổi sang `daTri: true` hoặc tách trục (không được cho qua `GIỮ`); đồng thời rà mọi dòng có chữ `"khác"` đã có đủ `phu: true` loại anh em cùng cấp đứng trên kèm các cặp `GIAI_CHONG` (`cach: "TRU"`) theo Quy tắc 6 chưa.
        - **(c) Mọi câu `"không giao thoa"` hay `"rời nhau"` trong phần lý do (`canhTranh`, `khongCanhTranh`, `lyDo`) và mọi bản ghi `GIAI_CHONG` (Luật 4):** rà câu luật trích dẫn có thật sự chứng minh rời nhau/ưu tiên không, hay tự suy diễn thiếu câu luật / dùng `QUY_TAC_3` trái phép.
        - Với **mỗi chỗ đã soát**, Người phản biện bắt buộc ghi rõ một trong ba quyết định: **`giữ` (`GIỮ`), `sửa` (`SỬA`), hoặc `chuyển thành điểm mơ hồ` (`CHUYỂN_DIEM_MO_HO`)**, kèm **câu luật nguyên văn (`idCau` + `trich`)**.
   - **Người đọc xem lại đúng một lần:** áp triệt để các mục `SỬA` và `CHUYỂN_DIEM_MO_HO` hợp lệ vào `NHOM`, `DIEU_KIEN`, `DIEM_MO_HO`; với từng điểm mơ hồ, đồng ý thì chốt (`CHỐT` hoặc `CHỐT KÈM GIẢ ĐỊNH`), không đồng ý hoặc hai cách hiểu đều mở khi thiếu thông tin hàng thực tế thì ghi cả hai cách hiểu, kết luận **`CHƯA ĐỦ DỮ KIỆN`** kèm `cauHoiKhach`. Không lặp vòng thứ hai; nếu đổi kết luận thì cập nhật đồng bộ điều kiện bậc 4/6/8 liên quan và đánh dấu `doiKetLuanSauPhanBien: true`.
5. **Bước 5 — Hệ thống hoá & Kiểm nguyên văn tất định:**
   - Chạy `node scripts/ho-so-ma/doc-mot-lan.mjs --dung-bang --chuong <ch>` và `--kiem --chuong <ch>` để kiểm `0` lỗi khuôn, `0` lỗi câu trích nguyên văn, phủ đủ 100% nhóm/mã và in bảng cảnh báo cổng `6–14`.
6. **Bước 6 — Vừa làm vừa ghi 3 sản phẩm tri thức:**
   - Cập nhật các luật đọc mới vào chính `SKILL.md` này;
   - Viết sổ tay `docs/so-tay-tra-sai/<chương>.md` (hàng gì hay khai nhầm vào đâu, vì sao nhầm, câu luật nguyên văn gỡ bẫy, kết hợp nguồn thực tế tại `docs/so-tay-tra-sai/nguon-thuc-te/<chương>.md` nếu có);
   - Ghi nhật ký đo kiểm `docs/nghien-cuu/doc-mot-lan.md` (tên mô hình, số lượt gọi, thời gian, số điểm mơ hồ theo kiểu, kết quả soát bảng 5 luật, và những điểm nào vòng phản biện làm đổi kết luận).

---

## 3. Các Luật Đọc Cốt Tử Rút Từ Thực Chiến Chấm Bảng Vàng (Bắt Buộc Áp Dụng Trước Khi Đọc Bậc 6/8)

### Luật 1 — Chữ phân nhóm không nói thì không chốt, bắt buộc ghi điểm mơ hồ
- **Quy tắc:** Ở bậc phân nhóm 6 số và dòng 8 số, chỉ được lập điều kiện khẳng định từ **chính lời văn của phân nhóm/dòng đó** và chú giải phân nhóm/SEN gắn trực tiếp với nó. Khi chữ phân nhóm không nói rõ về một biến thể hàng hoá (hoặc dùng từ hẹp hơn phạm vi chú giải nhóm), **tuyệt đối cấm kéo chú giải chi tiết hay danh sách ví dụ của cấp nhóm 4 số xuống ép làm điều kiện cho phân nhóm con hoặc dòng `"Loại khác"` 8 số để chốt sớm**; bắt buộc giữ ở **`CHƯA ĐỦ DỮ KIỆN`** kèm câu hỏi khách và đưa ngay vào `DIEM_MO_HO` để phản biện.
- **Lỗi cấm & Ví dụ thực tế (PR thật / nhận xét QT & thí điểm Chương 94, Chương 39):**
  - `#2484` (`40.16`, ca 9 *đệm nước* và ca 25a *cốt làm lốp*): Lời văn phân nhóm `4016.95.00` chỉ ghi *"Các mặt hàng bơm hơi khác"*, không hề nói tới hàng bơm nước hay túi cốt lưu hoá lốp dùng hơi nước/nước nóng. Người đọc tự kéo chú giải cấp nhóm `40.16` xuống làm điều kiện cấp phân nhóm nên chốt thẳng sai vào `4016.95.00`, thay vì ghi `CHƯA ĐỦ DỮ KIỆN` và mở `DIEM_MO_HO` giữa `4016.95` (chỉ bơm khí/hơi) với `4016.99` (`"Loại khác"`).
  - `#2489` (`39.26`, dòng `3926.20.90` `"- - Loại khác"`, ca 4 *áo mưa*, ca 5 *dây lưng*, ca 6 *mũ trùm*): Lượt đọc đầu kéo danh sách ví dụ áo đi mưa, dây đeo quần, mũ trùm trong chú giải cấp nhóm `nhom:3926:ct:3` xuống gán cho dòng 8 số `"Loại khác"` `3926.20.90`, làm hệ thống chốt thẳng vào `3926.20.90` mà không dừng hỏi khách xem hàng có thuộc dòng anh em có tên `3926.20.60` (*"dùng để chống các chất hóa học, phóng xạ hoặc chống cháy"*) hay không. Phải gỡ điều kiện lấy ví dụ chú giải cấp nhóm khỏi `3926.20.90` để giữ `CHƯA ĐỦ DỮ KIỆN` và hỏi rõ `3926.20.60`.
  - Chương `94` (`94.05`, phân nhóm `9405.11` / `9405.21` / `9405.42`): Dòng `"- - Chỉ được thiết kế để sử dụng với các nguồn sáng đi-ốt phát quang (LED)"` chỉ cho phép chốt khi hàng thiết kế **duy nhất** cho nguồn LED; nếu bộ đèn có đui chuẩn (như `E27`, `GU10`) lắp vừa cả bóng LED rời lẫn bóng sợi đốt/huỳnh quang mà hồ sơ không ghi rõ thiết kế giới hạn chỉ cho LED thì không được tự ý chốt vào `.11/.21/.42`, phải giữ `CHƯA ĐỦ DỮ KIỆN` kèm câu hỏi và ghi `DIEM_MO_HO`.

### Luật 2 — Loại trừ có đích ngoài nhóm bắt buộc đặt ở nút nhóm 4 số, cấm đặt ở nút con 6/8 số
- **Quy tắc:** Mọi mệnh đề loại trừ đẩy hàng ra **ngoài nhóm 4 số đang xét** (chuyển sang nhóm 4 số khác hoặc chương khác) **bắt buộc đặt ở cấp nhóm 4 số** (`bieu:XXXX` với `ve: 0, phu: true` và trong `NHOM.loaiTru`). **Tuyệt đối cấm** gắn điều kiện loại trừ ngoại nhóm vào nút phân nhóm 6 số hay dòng 8 số con! Ở cấp 6/8 số chỉ đặt điều kiện loại trừ nội bộ khi lời văn chính dòng con đó ghi `"trừ..."` để nhường hàng cho một anh em khác **cùng nằm trong nhóm 4 số đó**.
- **Lỗi cấm & Ví dụ thực tế (PR thật / nhận xét QT & thí điểm Chương 94):**
  - `#2484` (`40.16`, ca 36 *bộ gioăng 84.84* và 6 điều kiện loại trừ ngoại nhóm + đệm xốp sang `94.04`): Người đọc đặt các câu loại trừ sang `34.05`, Chương `57`, `40.08`, `84.84`, `40.14`, `63.06` và đệm cao su xốp sang `94.04` ở các nút con bên dưới `40.16`. Nghĩa câu luật đúng nhưng đặt sai tầng: khi chạy công thức phần bù `¬(Anh Cả ∨ Anh Hai …)`, món hàng bị loại khỏi nút con có tên nhưng không bị chặn ở cửa nhóm `40.16`, nên rơi thẳng vào dòng `"Loại khác"` ngay trong `40.16` (ca 36 bộ gioăng `84.84` bị tụt sai vào `4016.99.59`).
  - Chương `94` (`94.05` & `94.06`): Toàn bộ 33 mệnh đề loại trừ/ràng buộc cửa nhóm của `94.05` (đủ các mục Chú giải 1 `a..m` Chương 94, bóng đèn/mô-đun nguồn sáng sang `85.39`, chip LED sang `85.41`, đèn pin nguồn tự thân sang `85.13`, đèn xe cơ giới/xe đạp sang `85.12`, đèn khám y tế sang `90.18`, đèn flash chụp ảnh sang `90.06`, phụ tùng điện để riêng như chấn lưu/LED driver sang Chương `85`, hạt thuỷ tinh xâu chuỗi trang trí chụp đèn sang `70.18`, đèn lồng lễ hội sang `95.05`…) bắt buộc đặt toàn bộ tại cửa `bieu:9405` (`ve: 0, phu: true`). Ngược lại, mệnh đề *"trừ các loại được sử dụng ở các không gian mở công cộng hoặc đường phố lớn"* tại `bieu:94051` và mệnh đề loại nhà lắp ghép *"gói phẳng"* tại `bieu:940620` (`pn:940620:ct:1#1`) là loại trừ **nội nhóm** (đẩy sang anh em `9405.4x` và `9406.90` cùng nhóm) nên đặt đúng tại nút con `bieu:94051` và `bieu:940620`.

### Luật 3 — Câu hỏi bắt buộc trước mọi trục đơn trị: *"Một món hàng có thể vừa là A vừa là B không?"*
- **Quy tắc bắt buộc (cả Người đọc lẫn Người phản biện đều phải tự kiểm cho TỪNG cặp giá trị):**
  1. **Câu hỏi chặn cửa trước khi đặt `daTri: false`:** Trước khi đặt hai giá trị `A` và `B` lên cùng một trục đơn trị (`daTri: false`), cả Người đọc lẫn Người phản biện **bắt buộc trả lời bằng câu luật nguyên văn**: ***"Một món hàng có thể vừa là A vừa là B không?"***.
     - Nếu câu trả lời là **"CÓ"** hoặc **luật không có câu nói rõ `A` và `B` loại trừ lẫn nhau** → **tuyệt đối cấm đặt `daTri: false` chung trục**; bắt buộc chọn một trong hai cách: **(a) bật `daTri: true`** (khi cùng một trục bản chất cho phép một món mang nhiều giá trị, ví dụ một khối chức năng gộp nhiều chức năng theo `nhom:8471:ct:25#1`, sản phẩm đa vật liệu, hay bộ phận quang học dùng cho cả đèn rọi và đèn pha), hoặc **(b) tách thành hai trục độc lập** (khi `A` và `B` thuộc hai bản chất phân loại khác nhau như *dạng hàng* vs *loại máy*, *công dụng* vs *hình thái*, *loại đối tượng* vs *kiểu hàng*).
  2. **Chuẩn cứng cho `tapDu`:** Trường `tapDu` (và `tapDuNguon` / `tapDuTrich`) **bắt buộc phải trích câu luật nói rõ các giá trị loại trừ lẫn nhau**, tuyệt đối **không được chỉ trích câu liệt kê tên dòng hay tiêu đề nhóm có dấu chấm phẩy/dấu phẩy** để ngầm khẳng định loại trừ. Khi không có câu luật khẳng định loại trừ lẫn nhau, không khai `tapDu` trên trục `daTri: false`.
  3. **Tách bạch trục dạng hàng / loại đối tượng với trục loại máy / kiểu hàng; không dùng `CO_KHONG` rời thay trục `GIA_TRI` và không gộp ý:** Không trộn *"dạng hàng"* (`máy hoàn chỉnh` / `khối chức năng` / `bộ phận`) với *"loại máy"* (`đầu đọc`, `máy truyền`…), không trộn *"loại đối tượng"* với *"kiểu hàng"*, không trộn *"công dụng chuyên biệt"* với *"hình thái vật phẩm"*, không trộn *"vật liệu"* với *"công dụng"*. Mỗi điều kiện là một mệnh đề nguyên tử đủ nghĩa (không gộp ý gây lỗi *"đúng một phần"*).
- **Lỗi cấm & Ví dụ thực tế (PR thật / nhận xét QT — Luật 3 bị hụt ở mọi chương thí điểm kể cả khi người phản biện đã soát):**
  - `#2494` (**`84.71` — ví dụ kinh điển làm sai cả 5/5 ca thử `T13, T14, T15, T17, T18` dù `argon` đã soát bảng 5 luật**):
    - (a) Trục `loaiDoiTuong8471` để đơn trị (`daTri: false`) và lấy tiêu đề `bieu:8471#1` làm `tapDu`, đặt `"các khối chức năng của chúng"` đối lập với `"đầu đọc từ tính hoặc đầu đọc quang học"` / `"máy truyền dữ liệu..."` / `"máy xử lý những dữ liệu này"`. Nhưng hỏi *"một món hàng có thể vừa là đầu đọc (hoặc máy truyền) vừa là khối chức năng của máy xử lý dữ liệu tự động không?"* → **CÓ**, theo Chú giải `6(C)` Chương 84! Vì đặt chung trục đơn trị, câu `6(C)(i)` (`8252`) không bao giờ được hỏi và cả 5 ca (T13 đầu đọc từ, T14 đầu đọc OCR, T15 máy đọc mã vạch, T17 máy truyền dữ liệu, T18 máy lập trình mạch) đi thẳng sai vào `.90`. **Cách sửa đúng:** tách thành hai trục độc lập — `dangHang8471` (*dạng hàng*: `máy hoàn chỉnh` / `khối chức năng` / `bộ phận`) và `loaiMayPhanII8471` (*loại máy*: `đầu đọc`, `máy truyền`, `máy xử lý dữ liệu mã hóa`, `daTri: true`) — để mọi đầu đọc/máy truyền bắt buộc đi qua Chú giải `6(C)(i)–(iii)` và dùng `nhom:8471:ct:54#1` cho nhánh II.
    - (b) Trục `loaiKhoiChucNang8471` (`.50/.60/.70/.80`) và `loaiBoKhac847180` (`.80.10/.80.70`) để `daTri: false` với `tapDu` chỉ trích tên dòng, làm mất sạch 4 vùng chồng thực tế `.50 × .60`, `.50 × .70`, `.60 × .70` (trái `nhom:8471:ct:25#1` cho phép gộp hai bộ phận trong một khối) và `.80.10 × .80.70`. Phải bật `daTri: true` và bỏ `tapDu` giả.
  - `#2489` (`39.26`, 4 cặp chồng bị che khuất do dùng chung trục `daTri: false`): (a) Đặt `hs:bieu:39269091:8101` (*dùng cho chăn nuôi gia cầm* — chia theo công dụng) chung trục `daTri: false` với `3926.90.92` và `.93` (chia theo hình thái vật phẩm), làm sót 2 cặp chồng `39269091 × 39269092`, `39269091 × 39269093`; (b) Đặt `3926.20.20` và `.30` (*miếng lót, đệm bảo vệ dùng trong may mặc*) chung trục `daTri: false` với `3926.20.60` (*quần áo chống hóa chất, phóng xạ hoặc chống cháy*), làm sót 2 cặp chồng `39262020 × 39262060`, `39262030 × 39262060`. Hỏi *"một miếng đệm bảo vệ có thể đồng thời chống hóa chất/chống cháy không?"* → **CÓ** → phải tách hai trục độc lập.
  - `#2486` (`94.05`, trục `nhomHang9405`): Lượt đọc đầu trộn chung loại đối tượng (*đèn / biển hiệu / bộ phận*) với kiểu đèn vào một trục rồi lại bật `daTri: true`, làm sinh kết quả vô lý một món vừa là bộ đèn chùm (`9405.1`) vừa là bộ phận (`9405.9`). Phải tách thành `loaiDoiTuong9405` (`daTri: false`) và `kieuDen` (`daTri: false`), còn ở `9405.91`/`9405.92` bật `daTri: true` đúng trên trục `boPhanChoLoaiDen` (`"đèn rọi"` × `"đèn pha"`).
  - `#2484` (`40.16`): (a) Ghép `"xe đạp"` chung một trục `daTri: false` với `"{87.11}"` làm che mất 3 cặp chồng thực tế `4016.99.12 × .16/.17/.18`; (b) Viết 11 điều kiện `CO_KHONG` rời thay vì trục `GIA_TRI`; (c) 17 điều kiện bị chấm sai một phần do gộp ý; (d) Bỏ sót điều kiện *"chắn bùn là phụ kiện"*.

### Luật 4 — Không thu hẹp hay mở rộng chữ biểu và chú giải chung; cấm khẳng định `"không giao thoa"` thiếu câu luật; thận trọng tối đa với `"CHỐT KÈM GIẢ ĐỊNH"` và giải chồng Quy tắc 3
- **Quy tắc:**
  1. **Giữ nguyên phạm vi chữ biểu và câu chú giải chung, cấm thu hẹp hay mở rộng bằng giả định, cấm ghi `"không giao thoa"` / `"rời nhau"` khi không có câu luật chứng minh:** Lời văn tên nhóm, chú giải chương và phân nhóm ghi tới đâu thì điều kiện giữ đúng tới đó: (a) **không thu hẹp câu loại trừ chung của Chú giải Chương thành danh sách vài nhóm lẻ**; (b) **ghi đủ toàn bộ các mục loại trừ của Chú giải 1 Chương** tại nút nhóm 4 số; (c) **ghi tường minh điều kiện `"chưa được chi tiết hoặc ghi ở nơi khác"`** khi tên nhóm có cụm đó; (d) không suy diễn từ một dòng con có tên riêng để thu hẹp dòng khác, và không được tự tuyên bố hai nhánh `"không giao thoa"` nếu câu trích không chứng minh điều đó.
  2. **`"CHỐT KÈM GIẢ ĐỊNH"` chỉ dùng khi một nhánh gần như luôn đúng ngoài thực tế, và bắt buộc ghi rõ giả định:** Nếu hai nhánh đều có thể xảy ra tuỳ cấu tạo, kích thước, công dụng hay bản chất cơ bản của hàng hoá thực tế thì bắt buộc kết luận **`CHƯA ĐỦ DỮ KIỆN`** kèm `cauHoiKhach`, không được lạm dụng `"CHỐT KÈM GIẢ ĐỊNH"` để ép chốt.
  3. **Không tự chốt cặp chồng bằng Quy tắc 3 khi câu luật không đủ tiêu chí tất định:** Không tự bịa tiêu chí ngoài lời văn Quy tắc 3(a), không tự ép Quy tắc 3(c) trước khi xét đặc tính cơ bản theo Quy tắc 3(b) trên hàng thực tế. Các cặp giao thoa mở phải để thành **vùng chồng + `DIEM_MO_HO` (`CHƯA ĐỦ DỮ KIỆN`)**, không tự ghi `GIAI_CHONG` kiểu `QUY_TAC_3` để chốt cứng.
- **Lỗi cấm & Ví dụ thực tế (PR thật / nhận xét QT):**
  - `#2489` (`39.26`, khẳng định `"không giao thoa"` thiếu câu luật & `QUY_TAC_3` phom giày): (a) Lượt đầu tự khẳng định `"không giao thoa"` không có câu luật chứng minh tại `3926.20.20/.30` và `3926.90.10/.20/.60/.82` (so với các dòng hình thái `.903/.904/.905`), làm các mã này hiện `ĐÚNG` oan thay vì `CHƯA ĐỦ DỮ KIỆN`; (b) Lập bản ghi `hs:bieu:392690:8151` (`GIAI_CHONG` `QUY_TAC_3` cho *phom giày* `3926.90.81` vs `3926.90.5x`) để tự chốt cặp chồng mở — phải gỡ `QUY_TAC_3` và để mở vùng chồng `3926905 × 3926908` (`CHƯA ĐỦ DỮ KIỆN`).
  - `#2486` (`94.05`, các điều kiện vàng `9405:8102`, `9405:8106`, `9405:8112`): Lượt đầu đã tự thu hẹp câu chung Chú giải `1(f)` Chương 94 (*"(f) Đèn hoặc nguồn sáng và bộ phận của chúng thuộc Chương 85;"*) thành 6 nhóm lẻ của Chương 85, bỏ khuyết các mục `a, b, e, g, h, ij, k` của Chú giải 1 Chương 94 ở nút `bieu:9405`, và thiếu điều kiện tường minh cho cụm *"chưa được chi tiết hoặc ghi ở nơi khác"* trên `bieu:9405#1`.
  - `#2484` (`40.16`, nhận xét QT lần 2): (a) Một phản biện `"CHỐT KÈM GIẢ ĐỊNH"` suy rộng từ `4016.99.54` đã thu hẹp trái phép `4016.99.1`, làm *cao su chân máy ô tô* rơi sai sang `4016.99.59` thay vì `4016.99.11`; (b) 3 bản ghi giải chồng `.12 × .16/.17/.18` tự đặt tiêu chí *"ưu tiên xe thiết kế chuyên dùng"* không có trong Quy tắc 3(a); (c) `dmh:94:1` của Chương 94 bác bỏ `"CHỐT KÈM GIẢ ĐỊNH"` đẩy tủ nhỏ để bàn ra khỏi `94.03` vì Chú giải `2#2` + `2(a)` cho phép đứng trên đồ vật khác.

### Luật 5 — Chữ `"khác"` chỉ so với anh em cùng cấp đứng trên (Quy tắc 6), không so với dòng ở nhánh khác
- **Quy tắc:**
  1. Theo **Quy tắc 6 (`gir:6#1`)**, chỉ các phân nhóm **cùng cấp** mới so sánh được với nhau. Khi lời văn một dòng có chữ `"khác"` (như *"Đèn rọi khác"*, *"Loại chiếu sáng bên ngoài khác"*, *"Bằng các loại vật liệu khác"*, *"Đồ nội thất bằng gỗ khác"*), nghĩa của chữ `"khác"` **chỉ được so với các anh em cùng cấp gạch đứng phía trên dưới cùng một nút cha**, tuyệt đối **cấm so chéo với dòng ở nhánh khác cấp hoặc khác cha**.
  2. Phải ghi đủ đồng thời: (a) điều kiện phủ định `phu: true` loại trừ anh em cùng cấp đứng trên mà chữ `"khác"` đó nhường chỗ, và (b) các bản ghi `GIAI_CHONG` (`cach: "TRU"`) cho **mọi** cặp anh em cùng cấp đứng trên bị dòng `"khác"` đó loại trừ (không bỏ sót dòng đứng giữa).
- **Lỗi cấm & Ví dụ thực tế (PR thật / nhận xét QT):**
  - `#2486` (`94.05`, nhận xét chấm mù của QT):
    - Tại `9405.41.20`, `9405.42.20`, `9405.49.20`, dòng 3 gạch `- - - Đèn rọi khác` đứng ngay dưới dòng anh em cùng cấp 3 gạch `- - - Đèn pha` (`9405.41.10`, `9405.42.10`, `9405.49.10`). Lượt đọc đầu đã hiểu sai chữ `"khác"` là *"đèn rọi khác ngoài đèn rọi gắn trần/tường ở nhánh `9405.1`"* (so khác cấp, khác nhánh!). Đúng theo Quy tắc 6: `"Đèn rọi khác"` nghĩa là đèn rọi (`phu: false, tap: ["Đèn rọi"]`) nhưng **không phải `"Đèn pha"` ở dòng `.10` cùng cấp đứng trên** (`phu: true, tap: ["Đèn pha"]`), kèm 3 cặp `GIAI_CHONG` (`cach: "TRU"`) `94054110 × 94054120`, `94054210 × 94054220`, `94054910 × 94054920`.
    - Tại `9405.42.60` và `9405.49.60` (`"- - - Loại chiếu sáng bên ngoài khác"`), chữ `"khác"` cũng loại trừ cả dòng `.40` (`"- - - Đèn báo hiệu dùng cho thiết bị nhiệt điện gia dụng thuộc nhóm 85.16"`) đứng trên cùng cấp → bắt buộc ghi đủ 2 cặp `GIAI_CHONG` (`cach: "TRU"`) `94054240 × 94054260` và `94054940 × 94054960` bên cạnh `.10/.20/.30/.50 × .60`.

---

## 4. Lệnh tự kiểm trước khi nộp

```bash
node scripts/ho-so-ma/goi-chuong.mjs --chuong 84 --tom-tat
node scripts/ho-so-ma/goi-nhom.mjs --nhom 8471 --soan-mu --tom-tat
node scripts/ho-so-ma/doc-mot-lan.mjs --dung-bang --chuong 84 --nguoi-doc <model>
node scripts/ho-so-ma/doc-mot-lan.mjs --kiem --chuong 84
node scripts/ho-so-ma/khuon.mjs
node scripts/test-doc-mot-lan.mjs
node scripts/quan-ly-skill.mjs --dong-bo
node scripts/quan-ly-skill.mjs --kiem --bat-buoc-plugin
```
