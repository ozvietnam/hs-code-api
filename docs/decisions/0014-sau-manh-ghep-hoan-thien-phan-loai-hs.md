# ADR-0014: Sáu mảnh ghép chiến lược hoàn thiện phân loại HS thực chiến quanh lõi Móng v2

- **Ngày:** 06/12/2026
- **Trạng thái:** ĐỀ XUẤT CHIẾN LƯỢC (Tư lệnh `hs-code-api` soạn theo yêu cầu phản biện & chia việc đồng loạt của CEO Anh Thắng 06/12/2026)
- **Kế thừa & đứng dưới:** [ADR-0004](0004-quy-trinh-phan-loai-chuan-6-quy-tac.md) (luật cao nhất 6 Quy tắc), [ADR-0005](0005-repo-la-ban-do-luat-llm-la-nguoi-doc.md) (repo là bản đồ luật, LLM là người đọc), [ADR-0011](0011-doc-mot-lan-tu-chuong-xuong-8-so.md) (đọc một lần), [ADR-0013](0013-mong-v2-da-huong.md) (Móng v2 đa hướng)
- **Tài liệu điều phối:** [`../viec/ke-hoach-6-mui-phan-loai-hs-2026-12-06.md`](../viec/ke-hoach-6-mui-phan-loai-hs-2026-12-06.md)

---

## 1. Bối cảnh — Ba thế hệ sai lầm và khoảng trống sau Móng v2

Tính tới `origin/main` `df221238a`, dự án đã hoàn thành nền Móng v2 ở quy mô toàn biểu (`96/96` chương đọc một lần, `11.414/11.414` dòng 8 số có thực thể nút, `23.018` thực thể, lõi `lib/tri-thuc/` và ba cửa Cổng). Tuy nhiên, đối chiếu chéo từ bản phê bình đầu tiên ([`phe-binh-2026-09-24.md`](../phe-binh-2026-09-24.md)), sổ tay thực địa Chương `84`/`85` ([`84.md`](../so-tay-tra-sai/nguon-thuc-te/84.md), [`85.md`](../so-tay-tra-sai/nguon-thuc-te/85.md)), ca khoan `"Van điện từ 6V"` ([`van-dien-tu-6v.md`](../mui-khoan/van-dien-tu-6v.md)) và số đo lô `ERP` (hệ thống quản trị đơn hàng nội bộ) `05–06/12` cho thấy 3 thế hệ sai lầm đã qua:

1. **Thế hệ 1 (học vẹt tờ khai & đoán thẳng 8 số):** Lấy tờ khai lịch sử làm chuẩn (trong khi `3/5` ca mẫu tờ khai khai sai luật), bịa điểm tự tin (`85` điểm vẫn sai), rò rỉ dữ liệu kiểm chứng.
2. **Thế hệ 2 (so từ khoá & viết cổng ép nghĩa thay mô hình ngôn ngữ lớn — LLM):** Cổng máy càng siết chữ càng biến thành quy tắc từ khoá cứng trái ADR-0005, sinh ra `89` công tắc `HS_*` chồng chéo.
3. **Thế hệ 3 (có Móng v2 nhưng cô lập ngữ cảnh & rơi mất điều kiện):** Cho LLM đọc từng nhóm 4 số đơn lẻ không thấy đối thủ nên hỏi thừa `10/17` ca; ép trần `8 KB` ở bậc 4 làm cắt cụt chữ luật ở `928/1.269` nhóm và mất câu loại trừ ở `1.021/1.269` nhóm; đóng thực thể tên thị trường chỉ giữ cái tên ngắn mà cắt điều kiện (`t84:0016` *"Van điện từ"* chốt `84812090` với `dieuKien: null`); đồng thời đường `ERP` chưa nối `B0` nên `56/67` dòng tiếng Trung khiến Cửa A câm `54/67` dòng.

Kết luận chiến lược: **Móng v2 đã giải quyết "Cuốn sách luật cho 1 món hàng đơn chất tiếng Việt sạch", nhưng chưa giải trọn "Phân loại & Bảo vệ Tờ khai Hải quan ngoài đời thật".**

---

## 2. Kiến trúc tổng thể 6 mảnh ghép chiến lược (`S1..S6`)

```mermaid
flowchart LR
    B0["S1 · Định danh thực chứng B0<br/>(Tiếng Trung, tem máy, CAS/MSDS, bắt mâu thuẫn model)"] --> G23["S2 · Hàng phức hợp & Máy chủ<br/>(GIR 2a/3b/3c/5, Phần XVI, đệ quy máy chủ)"]
    G23 --> MONG["Lõi Móng v2 (Đã có)<br/>(Cửa A timTriThuc · Cửa B goiBac · Cửa C kiemVet)"]
    MONG --> LK["S3 · Loại khác & Vai trò câu<br/>(3.357 dòng Loại khác · phamViVe · Ch.98)"]
    LK --> RR["S4 · Ma trận rủi ro Hải quan<br/>(16 FTA/RCEP · KTCN NĐ 37 · TB-TCHQ ngược)"]
    RR --> HD["S5 · Hỏi-đáp phân vai & Tích sản<br/>(Khách/NCC/XNK · bacDaChungMinh · ngu-dem)"]
    HD --> BV["S6 · Gói bảo vệ ECUS & KTSTQ<br/>(Khớp chữ mô tả <= 200 ký tự · hồ sơ 5 năm)"]
    HD -.->|"Ca đã kiểm vết xanh"| MONG
```

### Quy tắc tái sử dụng tài sản sẵn có (Không phát minh lại bánh xe)

Mọi mũi thi công **bắt buộc tái sử dụng** mô-đun nền đã tồn tại trong `lib/`, tuyệt đối không viết song song bản trùng:

| Mũi | Mô-đun / dữ liệu nền đã có trong kho (dùng lại) | Ô đất mới khóa riêng cho mũi | Khế ước & bộ mẫu chuẩn |
|---|---|---|---|
| **S1** | `lib/ho-so/dinh-danh-san.js`, `lib/zh-specs.js`, `lib/bieu-thue-zh.js`, `lib/identify.js`, `lib/image-facts.js`, `lib/extract-specs.js`, `lib/xac-minh-nguon.js` | `lib/tri-thuc/dinh-danh-b0.js` | [`docs/hop-dong/s1-dinh-danh-thuc-chung-b0.md`](../hop-dong/s1-dinh-danh-thuc-chung-b0.md) |
| **S2** | `data/luat-goc/gir.jsonl`, `data/luat-goc/phan.jsonl`, `lib/gir.js`, `lib/do-thi/chu-giai-2-phan-xvi.js`, `lib/tri-thuc/goi-bac.js`, `lib/tri-thuc/kiem-vet.js` | `lib/tri-thuc/hang-phuc-hop.js`, `lib/tri-thuc/may-chu-bo-phan.js` | [`docs/hop-dong/s2-hang-phuc-hop-va-may-chu.md`](../hop-dong/s2-hang-phuc-hop-va-may-chu.md) |
| **S3** | `lib/hs-tree.js`, `lib/chapter98.js`, `lib/tri-thuc/ghim-toa-do.js`, `lib/tri-thuc/loai-tru.js` | `lib/tri-thuc/dinh-tuyen-loai-khac.js`, `data/luat-goc/vai-tro-cau.jsonl`, `scripts/luat-goc/kiem-vai-tro-cau.mjs` | [`docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md`](../hop-dong/s3-loai-khac-va-vai-tro-cau.md) |
| **S4** | `lib/fta.js` (`16 FTA + RCEP`), `lib/acfta.js`, `lib/tax-lookup.js`, `lib/rui-ro-phan-loai.js`, `lib/kiem-truoc-chot.js`, `lib/plhq-registry.js` | `lib/tri-thuc/trong-so-rui-ro.js` | [`docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md`](../hop-dong/s4-trong-so-rui-ro-hai-quan.md) |
| **S5** | `lib/legal-basis.js`, `lib/facts-khach.js`, `lib/feedback-store.js`, `lib/tri-thuc/ngu-dem.js`, `lib/tri-thuc/kiem-vet.js` | `lib/tri-thuc/phan-vai-cau-hoi.js`, `lib/tri-thuc/thu-nhan-ca-chot.js` | [`docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md`](../hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md) |
| **S6** | `lib/describe-ecus.js`, `lib/declaration-validator.js`, `lib/evidence-pack.js`, `lib/legal-basis.js`, `lib/tri-thuc/kiem-vet.js` | `lib/tri-thuc/goi-bao-ve-to-khai.js` | [`docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md`](../hop-dong/s6-bao-ve-ecus-va-ktstq.md) |

---

## 3. Quyết định kiến trúc (Bất biến bắt buộc khi thi công `S1..S6`)

1. **Cách tiếp cận Khế ước trước (`Contract-First`, nhiều người làm đồng thời mà không đụng nhau):** Mỗi mũi tách thành 4 tệp độc quyền gồm khế ước văn bản, tối thiểu `6` ca mẫu thật kiểm toạ độ nguyên văn từ `data/luat-goc/`, phiếu giao việc `6` dòng theo chuẩn vận hành công ty, và cổng kiểm tất định (`0` LLM) chặn sai ngay từ lúc viết mã. Giao tập tệp sở hữu giữa 6 mũi bằng tập rỗng.
2. **Định danh thực chứng B0 (`S1`) không bao giờ chọn mã HS:** B0 chỉ bóc tên bản chất tiếng Việt, thông số kỹ thuật, ảnh tem máy (`nameplate`), mã hoá chất (`CAS`) và bắt **mâu thuẫn giữa tên khách gõ với mã `model`** (như `"bộ lọc khí AR2000"`). Khi có mâu thuẫn, bắt buộc chặn chốt sớm và hỏi xác nhận.
3. **Đệ quy máy chủ & Hàng phức hợp (`S2`) đi đúng thứ tự ADR-0004:** Cấm viện dẫn Quy tắc 3 khi Quy tắc 1 + Chú giải Phần/Chương (như Chú giải 2 Phần XVI) đã giải quyết xong; dòng *"của hàng thuộc phân nhóm X"* bắt buộc giải đệ quy máy chủ trước khi chốt 8 số.
4. **Hố đen `"Loại khác"` & phạm vi vế (`S3`) chống loại oan:** Gắn `vaiTroCau` + phạm vi vế cho câu luật gốc (`bieu:3506`, `nhom:4601:ct:6`, `chuong:91:cg:1:g`) để cổng kiểm vết không chỉ kiểm *"trích có chữ thật"* mà kiểm cả *"trích đúng vai trò điều kiện"* của câu; riêng Chú giải Chương 98 (`#2748`) chỉ số hoá khi có văn bản biểu thuế gốc, tuyệt đối không bịa chữ luật.
5. **Trọng số rủi ro (`S4`) chỉ cảnh báo, tuyệt đối không tự đổi mã (Luật `L3`):** Mọi tín hiệu từ `QĐ 2079`, biên độ chênh thuế `MFN`/16 `FTA` (`RCEP`, `ACFTA`), chính sách `NĐ 37/2026` và tiền lệ `TB-TCHQ` ngược chiều chỉ sinh cảnh báo rủi ro truy thu và hạ trạng thái tự chốt; luôn phân biệt `CHUA_KIEM` với `KHONG_CO` (Luật `L6`).
6. **Phân vai trả lời & Khóa đồng nhất mô tả khai báo (`S5`, `S6`):** Tách `bacDaChungMinh` khỏi độ sâu mã đoán của mô hình để `ERP` không hiển thị nhầm *"Đã xác định"* khi chưa qua `kiemVet`; ca soát tay muốn đưa vào tích sản ban đêm (`ngu-dem`) phải có vết trích nguyên văn đạt chuẩn; mô tả `ECUS` (`<= 200` ký tự) phải bảo toàn trọn vẹn các điều kiện quyết định dòng biểu 8 số và neo hiệu lực theo ngày đăng ký tờ khai phục vụ `KTSTQ` (kiểm tra sau thông quan 5 năm).

---

## 4. Nhịp khớp nối vào kế hoạch hành động `H1–H6` (Không làm vỡ mạch đang chạy)

| Nhịp triển khai | Mũi tham gia | Khớp nối vào `H1–H6` trên `roadmap.md` | Công tắc mặc định TẮT dự kiến (`L1`, viết chữ thường trước khi khai trong `bang-co.json`) |
|---|---|---|---|
| **Nhịp 1 — Khẩn cấp cùng `H3–H5`** | **`S1`**, **`S5`** | Nối B0 đa ngôn ngữ trước Cửa A (`H3`); giải toả `144` dòng câu hỏi ERP đang treo và chặn sai nhãn `"Đã xác định"` (`H5`) | `hs_dinh_danh_b0_cua_a`, `hs_hoi_dap_phan_vai` |
| **Nhịp 2 — Lấp vùng mù pháp lý sau `H5`** | **`S3`**, **`S4`** | Gỡ bẫy câu nửa vời ở `kiemVet` (`S3`), mở định tuyến `"Loại khác"` + Chương 98; gắn ma trận 16 FTA/RCEP và cảnh báo chênh thuế/KTCN/TB-TCHQ cuối luồng (`S4`) | `hs_dinh_tuyen_loai_khac`, `hs_trong_so_rui_ro_thue` |
| **Nhịp 3 — Hoàn chỉnh sản phẩm OZ** | **`S2`**, **`S6`** | Mở phân rã bộ bán lẻ `GIR 3b` / liên hợp máy Phần XVI / đệ quy máy chủ (`S2`); hợp nhất gói `ECUS <= 200` ký tự và hồ sơ bảo vệ `KTSTQ` (`S6`) | `hs_goi_bac_hang_phuc_hop`, `hs_goi_bao_ve_ecus` |

---

## 5. Hệ quả vận hành

- Mọi dev (hoặc trạm ong) nhận mũi `S1..S6` phải bình luận `NHẬN S<N>` tại PR khế ước tương ứng, mở nhánh `agy/...` tách sạch từ `origin/main`, chỉ chạm đúng ô đất tệp đã khoá cho mũi đó, hoàn tất kiểm toán chéo (`Người viết khác họ mô hình với Người chấm`) và đo bậc thang `T1/T2/T3` qua chuỗi mô hình thật khi có thay đổi hành vi LLM (`L1`).
- Không cho phép gắn công tắc `HS_*` viết hoa vào tài liệu vận hành hoặc mã sản phẩm trước khi PR thi công khai báo đầy đủ công tắc đó trong `data/luat/bang-co.json` (`L8`).
