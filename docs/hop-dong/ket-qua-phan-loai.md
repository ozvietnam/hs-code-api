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
| `NEED_FACTS` | `THIEU_DU_KIEN` | Không | `HOI_DU_KIEN` | Hỏi đúng `nextAction.questions` (giữ `options`, `whereToFind`). Mã 6 số hoặc mã `duKien` chỉ hiện như "dự kiến, phụ thuộc câu trả lời". Gọi lại với `facts` / `attributes` |
| `NEEDS_EXPERT` + `nextAction.type=RETRY` | `CHUA_XAC_DINH_DUOC` | Không | `THU_LAI` | **Không có mã.** "AI bận / quá giờ — gọi lại sau". Không lưu, không đệm, không tính là kết quả |
| `NEEDS_EXPERT` (khác) | `CHUA_XAC_DINH_DUOC` | Không | `CHUYEN_GIA` | "Chưa xác định được mã" + `nextAction.reasonVi`. Mã trong `results` (nếu có) chỉ là ứng viên chưa kiểm. Mời chuyên gia |
| `NO_CANDIDATES` | `CHUA_XAC_DINH_DUOC` | Không | `KHONG_RA_MA` | `nextAction.hintVi`: mời mô tả lại |
| HTTP 503, `trangThai: "QUA_GIO"` | — | Không | `THU_LAI` | Như RETRY. Thân không có `results` |
| HTTP 502 `{error:"Classify failed"}` / 4xx | — | Không | — | Lỗi, không phải kết quả |

## 3. `nextAction`

| `type` | Đi với | Trường kèm | Việc bên nhận làm |
|---|---|---|---|
| `USER_CONFIRM` | REVIEW, RESOLVED_BY_TABLE | `optionsHs[]` | Người khai xác nhận hoặc chọn trong `optionsHs` |
| `ASK_USER` | NEED_FACTS | `questions[]{attribute, questionVi, whereToFind?, options?, khoa?, canCu?, trich?}`, `howToAnswerVi` | Hỏi từng câu. **Không được bỏ câu hỏi** |
| `HUMAN_REVIEW` | NEEDS_EXPERT; REVIEW khi `reasonCode=PRIMARY_EMPTY` (động cơ cũ) | `reasonCode`, `reasonVi`, `optionsHs?` | Chuyên viên xem, không tự chốt |
| `RETRY` | NEEDS_EXPERT | `reasonCode=ENGINE_TIMEOUT`, `reasonVi`, `optionsHeadings?` | Gọi lại sau. Đây là trạng thái tạm thời |
| `REPHRASE` | NO_CANDIDATES | `hintVi` | Mời mô tả lại |
| `CALL` | chỉ trong `nextAction.then` của `/api/suggest` | `endpoint`, `body` | Không xuất hiện ở `/api/classify` |

`reasonCode` hiện có: `ENGINE_TIMEOUT` (RETRY), `LLM_REJECTED` (AI trả mã ngoài biểu hoặc ngoài nhóm ứng viên, không có mã), `GATE_BLOCKED` (cổng tất định chặn chốt: sổ tay loại trừ, kiểm trước chốt…), `FEATURE_CONFLICT` (mâu thuẫn có/không với mô tả), `LOW_CONFIDENCE` (AI tự tin < 40), `PRIMARY_EMPTY` (động cơ cũ: bước chính rỗng, dùng cửa đối chiếu).

## 4. Các trường khác ảnh hưởng tới "chắc hay không"

| Trường | Ý nghĩa | Cách đọc |
|---|---|---|
| `results[].hs`, `hsLevel` | Mã 6 hoặc 8 số. `hsLevel` = độ dài | `hsLevel < 8` thì chưa phải mã khai được |
| `results[].duKien` | Mã dự kiến khi động cơ đang HỎI | Chỉ hiện kèm câu hỏi |
| `results[].confidence` | Tự tin của AI, 0–100, **chưa hiệu chuẩn** | Không dùng làm ngưỡng "chắc". (ERP từng so ≥ 0,85 trên thang 0–100, nên mọi mã thành "chắc".) |
| `review.needed`, `review.reasons` | Phân vân hai mã, NCC khai khác nhóm, bảng chưa duyệt khác mã | `true` thì luôn hiện lý do |
| `dossier.decision` | Lời AI vòng 2: `CHOT` / `DE_XUAT` / `HOI` | **Nội bộ động cơ, không phải trạng thái pháp lý.** Đo thật: 172 dòng `REVIEW` + `CHOT`, 8 dòng `NEEDS_EXPERT/GATE_BLOCKED` + `CHOT`, 1 dòng `NEED_FACTS` + `CHOT`. Đọc `status`, không đọc `decision` |
| `missing[]`, `missingStructured[]` | Câu chữ thiếu dữ kiện, ô tờ khai thiếu | Bổ trợ cho `nextAction.questions`, không thay |
| `ecus` | Mô tả khai ECUS cho mã 8 số đầu (không có khi `duKien` hay bị chặn) | Có `ecus` **không** có nghĩa là đã chốt |
| `degraded`, `crossCheck.secondDegraded` | Lượt chạy thiếu AI (chỉ đường động cơ cũ) | Không bao giờ là mã chắc |
| `engine.provider`, `engine.providers[]` | Nhà cung cấp AI của vòng cuối | Rơi khỏi `gemini` (minimax, deepseek, openrouter `:free`, gemini-free) thì đây là mô hình dự phòng. Hiện chưa có cờ riêng, chỉ có tên nhà cung cấp |
| `engine.error`, `llmError` | Động cơ không chạy xong | Đi với RETRY / không có mã |

## 5. Trường do lớp vỏ `api/classify.js` gắn (không phải của động cơ)

| Trường | Khi nào | Lưu ý |
|---|---|---|
| `cached: true`, `phienBanDuLieu` | Trả từ `classify_cache` (khoá dịch vụ) | Đệm hiện khoá theo phiên bản dữ liệu biểu thuế. **Chưa** khoá theo động cơ khi cờ `HS_CLASSIFY_CACHE_CHAT` tắt: kết quả có thể là của động cơ cũ (đo: 787 dòng, một phiên bản, từ 13/11) |
| `khoDapAn: true` | Trả từ kho đáp án đã duyệt (`HS_KHO_DAP_AN=on`, máy thật đang tắt) | — |
| `engineVersion` | Mọi phản hồi có `results[]` | `dc:<commit>;dl:<dữ liệu>;st:<sổ tay>;rg:<ranh giới>`. Máy thật hiện ra `dc:khong-ro` vì container không có `SOURCE_COMMIT`. Lượt `cached` được gắn phiên bản **của lúc trả**, không phải của lúc tính |
| `onDinh`, `onDinhCanCu` | Mọi phản hồi có `results[]` | `true` chỉ vì lấy từ đệm/kho, **không** có nghĩa là mã đúng hay đã chốt |
| `attrs`, `usage`, `ms`, `phases` | Mọi lượt 200 | `usage` không bao giờ tới khách (Cổng bỏ) |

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
