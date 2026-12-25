# Hợp đồng kết quả phân loại — `POST /api/classify`

Đây là **một nguồn** cho mọi bên đọc kết quả phân loại: Cổng OZ (`phan_loai_hs`, `ket_qua_phan_loai`, lô REST, `/tro-ly`), ERP (erp-xnk), bot Zalo (zalo-bot). Bên nhận chỉ suy ra "mã đã chốt hay chưa" theo bảng dưới, không tự đặt ngưỡng `confidence`.

- Mẫu phản hồi thật: [`mau/ket-qua-phan-loai.json`](mau/ket-qua-phan-loai.json). Mỗi mẫu có `phanHoi`, tức thân JSON backend trả, và `kyVong`, tức điều bên nhận PHẢI suy ra.
- Cổng máy giữ hợp đồng khỏi trôi: `scripts/test-hop-dong-ket-qua.mjs`. Khi backend thêm một `status` hay `reasonCode` mà tài liệu này chưa ghi, test đỏ.
- Bên tiêu thụ chép tệp mẫu vào test của mình (Cổng: `apps/gateway/test/hop-dong/`; zalo-bot: `packs/hs/test/fixtures/`), ghi kèm sha nguồn.
- Nguồn mã: `lib/classify-guards.js#classifyStatus`, `lib/engine-loop.js` (đoạn ráp `status`), `lib/legal-basis.js#STATUS_MAP`, `lib/suggest-status.js`.

## 1. Quy tắc "mã chắc" (đọc trước mọi bảng)

Một kết quả chỉ là **mã đã chốt** khi có đủ các điều kiện sau:

1. `status === "RESOLVED_BY_TABLE"`;
2. `results[0].hs` có 8 số và không mang `duKien: true`;
3. `review.needed` không phải `true`;
4. không có `degraded: true`, `crossCheck.secondDegraded: true`, `engine.error` hay `llmError`.

Mọi kết quả khác là **đề xuất**. Mã (nếu có) chỉ được trình bày kèm chữ "đề xuất / chờ xác nhận" và mã thay thế, không bao giờ ghi thẳng vào chứng từ như mã cuối.

**Số đo 06/12/2026:**
- 787 dòng `classify_cache` máy thật (13/11 → 05/12): 0 dòng `RESOLVED_BY_TABLE`.
- 689 lượt `phan_loai_hs` qua Cổng trong 30 ngày: 0 lượt `RESOLVED_BY_TABLE`.

Nghĩa là **hiện chưa có mã nào tới khách đạt mức "đã chốt"**. Mọi mã đang hiện ra đều phải mang nhãn đề xuất. Backend cũng tự ghi trong `lib/suggest-status.js`: "Không có trạng thái tự động chốt: confidence chưa hiệu chuẩn."

Ngay cả khi đã chốt, `canCuPhapLy.disclaimer` vẫn đúng: người khai hải quan chịu trách nhiệm về mã khai.

## 2. `status` → ý nghĩa pháp lý → bên nhận hiển thị gì

| `status` | `canCuPhapLy.trangThai` (TT 85/2026) | Mã chắc? | `kyVong.hienThi` | Bên nhận PHẢI hiển thị |
|---|---|---|---|---|
| `RESOLVED_BY_TABLE` | `XAC_DINH_THEO_DIEU_4` | Có, nếu đủ điều kiện mục 1 | `MA_DA_CHOT` | Mã 8 số + căn cứ (`girRulesApplied`, bảng quyết định) + nút xác nhận của người khai |
| `REVIEW` | `CHUA_CHOT_CAN_XAC_NHAN` | Không | `DE_XUAT` | Mã đề xuất + `nextAction.optionsHs` (mã thay thế) + lý do. `review.needed=true` thì hiện `review.reasons` (phân vân 2 mã). Người khai chọn |
| `NEED_FACTS` | `THIEU_DU_KIEN` | Không | `HOI_DU_KIEN` | Hỏi đúng `nextAction.questions` (giữ `options`, `whereToFind`). Mã 6 số hoặc mã `duKien` chỉ hiện như "dự kiến, phụ thuộc câu trả lời"; `results` rỗng là chưa có mã nào, chỉ hiện câu hỏi. Gọi lại với `facts` / `attributes` |
| `NEEDS_EXPERT` + `nextAction.type=RETRY` | `CHUA_XAC_DINH_DUOC` | Không | `THU_LAI` | **Không có mã.** "AI bận / quá giờ — gọi lại sau". Không lưu, không đệm, không tính là kết quả |
| `NEEDS_EXPERT` (khác) | `CHUA_XAC_DINH_DUOC` | Không | `CHUYEN_GIA` | "Chưa xác định được mã" + `nextAction.reasonVi`. Mã trong `results` (nếu có) chỉ là ứng viên chưa kiểm. Mời chuyên gia |
| `NO_CANDIDATES` | `CHUA_XAC_DINH_DUOC` | Không | `KHONG_RA_MA` | `nextAction.hintVi`: mời mô tả lại |
| HTTP 503, `trangThai: "QUA_GIO"` | — | Không | `THU_LAI` | Như RETRY. Thân không có `results` |
| HTTP 502 `{error:"Classify failed"}` / 4xx | — | Không | — | Lỗi, không phải kết quả |

## 3. `nextAction`

| `type` | Đi với | Trường kèm | Việc bên nhận làm |
|---|---|---|---|
| `USER_CONFIRM` | REVIEW, RESOLVED_BY_TABLE | `optionsHs[]`, `duDuKien` | Người khai xác nhận hoặc chọn trong `optionsHs`. `duDuKien: true`: không câu nào còn thiếu, mọi điều kiện của mã đã được chứng minh, không cờ xem lại; chỉ chờ xác nhận. `duDuKien: false`: còn điều chưa rõ, xem `missing[]`, `review.reasons`, `results[0].conditions`, nên hỏi thêm trước khi mời xác nhận. Vắng trường (bản lưu cũ, lượt thiếu AI): chưa biết, đừng hiểu là đủ |
| `ASK_USER` | NEED_FACTS | `questions[]{attribute, questionVi, whereToFind?, options?, khoa?, canCu?, trich?, factKey?, factKeyNguon?, ungVienPhanBiet?, tacDongThue?, uuTien?, batBuoc?, daTraLoi?}` (nghĩa các trường: mục 3.1), `howToAnswerVi` | Hỏi từng câu. **Không được bỏ câu hỏi**. Câu đã đáp thì máy không gửi lại; chưa rõ thì gửi lại một lần, có lời dẫn; hết câu thì trả `REVIEW` hoặc `NEEDS_EXPERT` chờ người xem (`#3080`, `s9-ghep-chuoi.md` mục Hỏi lại tối đa một lần) |
| `HUMAN_REVIEW` | NEEDS_EXPERT; REVIEW khi `reasonCode=PRIMARY_EMPTY` (động cơ cũ) | `reasonCode`, `reasonVi`, `optionsHs?` | Chuyên viên xem, không tự chốt |
| `RETRY` | NEEDS_EXPERT | `reasonCode=ENGINE_TIMEOUT`, `reasonVi`, `optionsHeadings?` | Gọi lại sau. Đây là trạng thái tạm thời |
| `REPHRASE` | NO_CANDIDATES | `hintVi` | Mời mô tả lại |
| `CALL` | chỉ trong `nextAction.then` của `/api/suggest` | `endpoint`, `body` | Không xuất hiện ở `/api/classify` |

### 3.1. Trường của mỗi câu trong `nextAction.questions[]`

Các trường dưới đây chỉ được THÊM vào câu hỏi. Trường cũ giữ nguyên, thứ tự câu trong mảng không đổi, và không có lượt gọi LLM nào thêm (#2700, #2710, #2704).

| Trường | Kiểu | Nghĩa | Bên nhận dùng thế nào |
|---|---|---|---|
| `factKey` | `string \| null` | Khoá dữ kiện ổn định: cùng một dữ kiện thì cùng khoá ở `/api/classify`, `/api/so-tay-questions`, `/api/declaration-sheet` và ở mọi lần chạy. Câu cấu trúc có dạng `phanBietNhom:3916\|3926:<băm8>`, `phanNhom6:3926` (số sau dấu hai chấm là nút của biểu đang hỏi: 4 số ở tầng đầu, 5 số ở tầng dưới), `chonDong8:850131`, `laDong:85013170`, `congSoTay:<cổng>:<pn6>` | Lưu câu trả lời **theo `factKey`**, không theo chữ của câu hỏi; gửi lại trong `facts[{key: factKey, valueVi}]` |
| `factKeyNguon` | `'tu-vung@2' \| 'truong-khai' \| 'cau-truc' \| 'llm'` | Nguồn của khoá. Với `llm`, khoá được dò theo chữ câu LLM và có thể là `null` | Khoá `llm` kém ổn định nhất; đừng dùng làm khoá chính khi đã có nguồn khác |
| `ungVienPhanBiet` | `string[]` | Các mã mà câu trả lời phân định (nhóm 4 số, phân nhóm 6 số hoặc dòng 8 số) | Cho người khai thấy câu này chọn giữa mã nào. Chữ câu hỏi và `options` không nêu số mã, nên muốn biết mã thì đọc trường này |
| `tacDongThue` | `{mfnMin, mfnMax, chenh, theoMa?[], acftaKhac?, dong?[]}` | Chênh thuế MFN giữa các mã trong `ungVienPhanBiet`, khi tính được | Ưu tiên hỏi câu có chênh thuế lớn |
| `uuTien` | `number` (1..n) | Hạng của câu: phân biệt nhóm > phân nhóm > dòng > cổng sổ tay > trường khai, cộng thêm theo chênh thuế. **Không sắp lại mảng** | Bên nhận tự sắp theo `uuTien` nếu cần |
| `batBuoc` | `boolean` | `true` cho tối đa **3** câu PHÂN LOẠI đứng đầu theo `uuTien` (không tính trường khai TT 39 hay câu do LLM tự sinh) | Câu `batBuoc` phải được trả lời trước khi chốt mã |
| `daTraLoi` | `true` (khi có) | Khách đã trả lời dữ kiện này (khớp theo khoá hoặc nhãn), nhưng máy vẫn giữ câu để danh sách không bị rỗng khi `NEED_FACTS` | Ẩn câu với khách, hoặc điền sẵn câu trả lời đã có |

`/api/so-tay-questions` nhận thêm `ungVien: string[]` (tối đa 5 mã 4/6/8 số), trả thêm câu phân biệt giữa các ứng viên lấy từ sổ tay, và trả lại `ungVien` đã chuẩn hoá.

`reasonCode` hiện có: `ENGINE_TIMEOUT` (RETRY), `LLM_REJECTED` (AI không trả mã, hoặc mã nằm ngoài biểu, ngoài nhóm ứng viên, và không còn câu nào khách chưa đáp; AI không nêu điều gì còn thiếu thì `reasonVi` gửi khách ghi cần gửi thêm gì. Còn câu chưa đáp thì trả `NEED_FACTS` với `results` rỗng), `GATE_BLOCKED` (cổng tất định chặn chốt: sổ tay loại trừ, kiểm trước chốt…), `FEATURE_CONFLICT` (mâu thuẫn có/không với mô tả), `LOW_CONFIDENCE` (AI tự tin < 40), `PRIMARY_EMPTY` (động cơ cũ: bước chính rỗng, dùng cửa đối chiếu).

## 4. Các trường khác ảnh hưởng tới "chắc hay không"

| Trường | Ý nghĩa | Cách đọc |
|---|---|---|
| `results[].hs`, `hsLevel` | Mã 6 hoặc 8 số. `hsLevel` = độ dài | `hsLevel < 8` thì chưa phải mã khai được |
| `results[].duKien` | Mã dự kiến khi động cơ đang HỎI | Chỉ hiện kèm câu hỏi |
| `results[].confidence` | Tự tin của AI, 0–100, **chưa hiệu chuẩn** | Không dùng làm ngưỡng "chắc". (ERP từng so ≥ 0,85 trên thang 0–100, nên mọi mã thành "chắc".) |
| `review.needed`, `review.reasons` | Phân vân hai mã, NCC khai khác nhóm, bảng chưa duyệt khác mã, mã trái điều khách đã chọn khi được hỏi (`antiPatternWarnings[].id` là `trai-lua-chon-khach`) | `true` thì luôn hiện lý do |
| `dossier.decision` | Lời AI vòng 2: `CHOT` / `DE_XUAT` / `HOI` | **Nội bộ động cơ, không phải trạng thái pháp lý.** Đo thật: 172 dòng `REVIEW` + `CHOT`, 8 dòng `NEEDS_EXPERT/GATE_BLOCKED` + `CHOT`, 1 dòng `NEED_FACTS` + `CHOT`. Đọc `status`, không đọc `decision` |
| `missing[]`, `missingStructured[]` | Câu chữ thiếu dữ kiện, ô tờ khai thiếu | Bổ trợ cho `nextAction.questions`, không thay |
| `ecus` | Mô tả khai ECUS cho mã 8 số đầu (không có khi `duKien` hay bị chặn) | Có `ecus` **không** có nghĩa là đã chốt |
| `degraded`, `crossCheck.secondDegraded` | Lượt chạy thiếu AI (chỉ đường động cơ cũ) | Không bao giờ là mã chắc |
| `engine.error`, `llmError` | Động cơ không chạy xong | Đi với RETRY / không có mã |

## 5. Trường do lớp vỏ `api/classify.js` gắn (không phải của động cơ)

| Trường | Khi nào | Lưu ý |
|---|---|---|
| `cached: true`, `phienBanDuLieu` | Trả từ `classify_cache` (khoá dịch vụ) | Đệm hiện khoá theo phiên bản dữ liệu biểu thuế. **Chưa** khoá theo động cơ khi cờ `HS_CLASSIFY_CACHE_CHAT` tắt: kết quả có thể là của động cơ cũ (đo: 787 dòng, một phiên bản, từ 13/11) |
| `khoDapAn: true` | Trả từ kho đáp án đã duyệt (`HS_KHO_DAP_AN=on`, máy thật đang tắt) | — |
| `engineVersion` | Mọi phản hồi có `results[]` | `dc:<commit>;dl:<dữ liệu>;st:<sổ tay>;rg:<ranh giới>`. Máy thật hiện ra `dc:khong-ro` vì container không có `SOURCE_COMMIT`. Lượt `cached` được gắn phiên bản **của lúc trả**, không phải của lúc tính |
| `onDinh`, `onDinhCanCu` | Mọi phản hồi có `results[]` | `true` chỉ vì lấy từ đệm/kho, **không** có nghĩa là mã đúng hay đã chốt |
| `attrs` | Mọi lượt 200 | Dữ kiện động cơ đã dùng |
| `usage` | Khoá dịch vụ | Để tính phí và ghi mô hình đã chạy (`usage[].provider`, `usage[].model`). Không bao giờ tới khách (Cổng bỏ) |

Số đo nội bộ (`ms`, `phases`, `llmModel`, `promptVersion`, `dossier.decisionLlmGoc`, khối `engine` trừ `engine.error` khi động cơ hỏng, lời báo lỗi của nhà cung cấp AI) **không** gửi cho Cổng OZ và lượt công khai; chỉ khoá quản trị và khoá nội bộ (`HS_INTERNAL_CALLERS`) nhận, để đo. Đường dẫn tệp trong căn cứ được đổi thành tên nguồn. Phần chép lại cũng không gửi: `queryUnderstanding`, `explanatoryNote` (chữ AI chưa kiểm), `soTay.viTri`, và `verify`, `unknowns`, `conditions` trong `dossier` (đọc ở `results[]` và `missing[]`). `dossier.hypotheses`, `dossier.alternatives` vẫn gửi: ERP dựng khung "Căn cứ từng bước 4, 6, 8 số" từ đó. Khi chưa có mã (`NEED_FACTS`, `NO_CANDIDATES`, `NEEDS_EXPERT`), `canCuPhapLy` chỉ còn trạng thái, văn bản và lưu ý (không `cacBuoc`, `dieuKhoan`). Một chỗ làm việc này cho cả bốn cổng gọi AI: `lib/dau-ra-khach.js`; bài kiểm `scripts/test-dau-ra-khach.mjs` đỏ khi có cổng nào rò lại.

### 5.1. Khối `ghepChuoi` (chỉ có khi cờ `HS_GHEP_CHUOI` bật và lượt gọi thuộc kênh chữ tự do của Cổng)

Không thêm `status`, `nextAction.type` hay `reasonCode` mới. Khi bộ ghép chuỗi (khế ước S9) còn câu dữ kiện đáng hỏi, lớp vỏ trả ngay `status: NEED_FACTS`, `nextAction.type: ASK_USER` với **một** câu trong `nextAction.questions[]` (các trường như mục 3.1; `factKeyNguon` là `ghep-chuoi`), `results` rỗng, không gọi động cơ. Khi không còn câu để hỏi, động cơ chạy như cũ và phản hồi mang thêm khối:

| Trường | Nghĩa |
|---|---|
| `ghepChuoi.chang`, `loiRa`, `lyDo` | bộ ghép chuỗi dừng ở chặng nào, lối ra của luật dừng S7 |
| `ghepChuoi.nhomDaXet[]`, `nhomConLai[]` | các nhóm 4 số đã vào cửa sổ và các nhóm còn sống |
| `ghepChuoi.nhomDaLoai[]` | `{ ma, duKien[], trich }`: nhóm bị loại, khoá dữ kiện đã loại nó và lời trích căn cứ |
| `ghepChuoi.traLoiKhongKhop[]` | khoá của các câu trả lời có khoá (`traLoiGhepChuoi`) không khớp câu nào đã hỏi; không dùng để loại nhóm |
| `ghepChuoi.cauBoQua[]` | `{ khoa, lyDo }`: câu tách được nhưng không hỏi (cùng chữ với câu đã hỏi, đã nhận diện nhóm, quá dài, hoặc là câu nhận diện không gửi khách: `CAU_NHAN_DIEN_DE_DONG_CO`, `CAU_HOI_SANG_NHOM_KHAC`, `CAU_MOT_CHIEU` (câu một chiều của sổ tay, kênh khách không hỏi), `CAU_NGOAI_HAI_NHOM_DAU` (câu trục chỉ nói về các nhóm từ hạng 3 trở xuống của thứ tự đọc)); tối đa 10 mục |
| `ghepChuoi.dapAnDieuKien[]`, `goiYTiepTheo` | bảng rẽ nhánh và gợi ý hỏi chuyên gia OZ khi lối ra là trả lời có điều kiện. Nhóm chưa có câu phân biệt không có dòng ở bảng, chỉ có ở `nhomConLai[]` |
| `ghepChuoi.duKienTuMoDau[]` | `{ khoa, giaTri, trich }`: các dữ kiện đã đọc sẵn từ chữ khách mở đầu, chất liệu hoặc công dụng trước khi hỏi (#3072) |
| `ghepChuoi.soLuotDaDung`, `loi?` | số lần khách đã bổ sung; lỗi của đầu nối nếu có |

Khối này **chỉ để giải thích và đo**. Nó không phải mã đã chốt và không đổi quy tắc "mã chắc" ở mục 1: bên nhận vẫn chỉ coi là chốt khi `status` là `RESOLVED_BY_TABLE`.

### 5.2. Tách trường khai TT 39 khỏi câu hỏi chặn mã & vết tự trả lời dòng 8 số (#3221)

Không thêm `status`, `nextAction.type` hay `reasonCode` mới. Toàn bộ 3 cơ chế được gộp dưới một công tắc chế độ mặc định tắt `HS_CHE_DO_GIAM_HOI_THUA` (`on` bật cả 3; hoặc bật bậc thang từng phần ngăn bởi dấu phẩy):

| Chế độ (`HS_CHE_DO_GIAM_HOI_THUA`) | Trường / hành vi | Bên nhận đọc thế nào |
|---|---|---|
| `loc-unknowns` | Lọc tất định `r1.verify.unknowns` trước khi chốt dòng 8 số khi mọi vế đều là metadata không chia mã hoặc có bằng chứng nguyên văn trong văn bản gốc có căn cứ / đủ máy đích theo Chú giải 2(b) Phần XVI. | Không đổi cấu trúc JSON phản hồi. |
| `tach-truong-khai` | Câu `TRUONG_KHAI` (`canCu: 'truong-khai-nhom'`, `batBuoc: false`) không đi vào `nextAction.questions[]` và không giữ `status: 'NEED_FACTS'`; vẫn giữ trong `missingStructured[]` và ghi bản tóm tắt ở `hoiTheoSoTay.truongKhaiThieu[]`. Khuôn bộ phận máy đã có sẵn ở tầng dữ liệu `data/heading-declaration-fields.json` (`#3261`). Khi `0` câu phân loại và `0` câu LLM chưa giải còn lại, `lib/engine-loop.js` kiểm đủ 6 cổng an toàn (`taxData` và `!coChan`, `soTay.outcome`, `!tienLeChacChanKhac`, `!biCamTrade`, `checkPolarity` và `checkSubheading`, `!kiemTruocChot`) rồi mới nâng lên `status: 'REVIEW'`, `nextAction.type: 'USER_CONFIRM'`, `missing: []`. | Vẫn coi `REVIEW` là `DE_XUAT` (mục 1), không coi là `MA_DA_CHOT`; đọc `missingStructured[]` / `hoiTheoSoTay.truongKhaiThieu[]` khi soạn tờ khai ECUS. |
| `tu-tra-loi-dong8` | Khi máy tự trả lời câu `DONG_8` từ trích nguyên văn hồ sơ gốc đối chiếu điều kiện dòng biểu thuế và các nhánh máy cùng nhóm, lưu vết ở `soTay.chotDong.cauTuTraLoi[]` và `hoiTheoSoTay.cauTuTraLoi[]`: `{ khoa, dong, traLoi: 'Có' | 'Không', bangChung, nguon, trich }` (dòng 8 số dùng khoá `laDong:<ma>`, nút 7 số dùng `la_<ma>`). | Hiển thị kiểm toán căn cứ đã tự trả lời; không suy từ `tacDongThue.chenh = 0`. |

## 6. Bên tiêu thụ hiện đọc thế nào (06/12/2026)

| Bên | Đọc | Khớp hợp đồng? |
|---|---|---|
| Cổng OZ `trang-thai-phan-loai.ts` (#727) | `daChot` = RESOLVED_BY_TABLE và không thiếu AI hay hỏng. `trangThaiPhanLoai` theo bảng mục 2 | Khớp, nhưng còn hai lệch. (1) `trangThai` cũ (`OZ_TRANG_THAI_PHAN_LOAI` chưa bật) ghi `XONG` cho cả REVIEW và NEEDS_EXPERT. (2) RETRY (`ENGINE_TIMEOUT`) vẫn thành `XONG` / `CAN_CHUYEN_GIA` và vẫn tính điểm nếu không có `llmError` |
| ERP `src/lib/hs/settled.ts` (Gitea PR #750) | Chỉ `daChot` hoặc trạng thái chốt của Cổng | Khớp. Còn ngoài PR: `customer-view.ts` (định nghĩa chốt riêng), `portal-hs-check.ts` (lấy thẳng `results[0]`), `booking-enrich.ts` (nâng 6→8 số theo tiền lệ) |
| zalo-bot `packs/hs/packages.js#pickHs`, `render.js#renderClassify` | Chỉ loại NEED_FACTS / CAN_DU_KIEN | **Không khớp.** REVIEW và NEEDS_EXPERT có mã thì hiện "✅ Mã đề xuất" kèm thuế. Câu hỏi `ASK_USER` đi với REVIEW bị bỏ |

## 7. Đổi hợp đồng

Thêm `status`, `nextAction.type` hay `reasonCode` mới thì làm theo thứ tự:
1. Sửa bảng ở đây.
2. Thêm mẫu vào `mau/ket-qua-phan-loai.json`.
3. `scripts/test-hop-dong-ket-qua.mjs` xanh.
4. Báo Cổng và zalo-bot chép lại tệp mẫu, để test hợp đồng bên đó đỏ hoặc xanh đúng chỗ.
