# V1.6-G — Mỗi nút một câu hỏi chọn (đo trên 165 vết, 0 lượt gọi mô hình)

- **Ngày đo:** `2026-11-29` · **Thẻ:** `M-83` (#2506, bình luận `7257719332`) · **Nhánh:** `5060-agy/m-83-v1-6-g`
- **Bộ đề:** `docs/di-bang/vet-165-ca-v1-5.jsonl` — **165** ca, 4 nhóm vàng 3926 · 4016 · 8516 · 9405.
- **Chế độ:** R1' (`docs/di-bang/thu-loai-nhanh-4-nhom.json`, 141 dòng) · điều 3 của R1 **tắt**.
- **Lượt gọi mô hình:** **0** (tái chạy vết đã lưu). Bước 2 với câu trả lời thật được QT giao riêng sau.
- **Lệnh đo (QT tự chạy được):**
  ```bash
  node scripts/di-bang/chay-v1-6-buoc-1.mjs --loai-nhanh docs/di-bang/thu-loai-nhanh-4-nhom.json --r1-dieu3 0 --out-md <tệp tạm>
  ```
  Bộ chạy in thêm 4 số của QT ở dòng cuối (`demCauHoi: caHoiKhach=… · cauLuatDau=… · cauMoiLuot=… · caHaiLuot=… · cauChon=…`).

## 1. Bốn số QT yêu cầu (trước → sau)

| Số đo | Trước (QT đo trên `main` `c6f9f1958`) | Trước (đo lại bằng bộ chạy này) | Sau (V1.6-G) | Chênh lệch |
|---|---:|---:|---:|---:|
| Số ca phải hỏi khách | 130 | **130** | 130 | 0 |
| Tổng câu lượt đầu | 268 | **268** | **172** | **-96** |
| Tổng câu mọi lượt | 330 | **330** | **218** | **-112** |
| Số ca cần từ 2 lượt | 45 | **45** | **32** | **-13** |

Cột "Trước (đo lại bằng bộ chạy này)" chạy đúng bản `di-bang.mjs` của `origin/main` (`c6f9f1958`) với cùng bộ đề và cùng bộ đếm ⇒ **khớp đúng 4 số QT đo** (130 / 268 / 330 / 45), nên phép so sánh là cùng thước đo.

Thêm: **số câu hỏi chọn theo nút** ở lượt đầu: trước **0** → sau **106**.

## 2. Gộp chỉ đổi cách hỏi, không đổi kết luận

Đối chiếu từng ca trên 165 vết, so `ketQua` · `maDaChot` · `capDaChot` · `duongDi`:

**Lệch: 0 / 165** — không ca nào đổi kết luận, không ca nào đổi nút dừng, không ca nào đổi đường đi.

## 3. Ca tay QT (`3926-23`, móng tay giả bằng plastic)

Trước: dừng ở `bieu:3926`, **4 câu** ở lượt đầu theo 4 trục + 1 câu ở lượt sau.
Sau: dừng ở `bieu:3926`, **1 câu ở lượt đầu**, **0 câu ở lượt sau**:

```
Hàng thuộc dòng nào dưới đây của nhóm 3926? Đồ dùng trong văn phòng hoặc trường học |
Hàng may mặc và đồ phụ trợ may mặc (kể cả găng tay, găng hở ngón và găng bao tay) |
Phụ kiện lắp vào đồ nội thất, trên thân xe (coachwork) hoặc các loại tương tự |
Tượng nhỏ và các đồ trang trí khác | Không thuộc dòng nào ở trên?
```

Mỗi lựa chọn mang `nut` · `chu` · `cacDieuKienIds` (đúng tập điều kiện cũ của dòng đó):

| Lựa chọn | `nut` | `cacDieuKienIds` |
|---|---|---|
| Đồ dùng trong văn phòng hoặc trường học | `bieu:392610` | `hs:bieu:392610:8101`, `hs:bieu:392610:8102` |
| Hàng may mặc và đồ phụ trợ may mặc (…) | `bieu:392620` | `hs:bieu:392620:8101`, `hs:bieu:392620:8102` |
| Phụ kiện lắp vào đồ nội thất, trên thân xe (coachwork) … | `bieu:392630` | `hs:bieu:392630:8101` … `:8104` |
| Tượng nhỏ và các đồ trang trí khác | `bieu:392640` | `hs:bieu:392640:8101`, `hs:bieu:392640:8102` |
| Không thuộc dòng nào ở trên (dòng phần bù) | `bieu:392690` | (dòng phần bù không có điều kiện riêng) |

Chữ lựa chọn lấy nguyên văn từ dữ liệu luật đã nạp (cột `ten` của dòng anh em trong `data/ho-so-ma/bang-anh-em/<ch>.jsonl`), **không gõ lại**; dấu `-` đầu dòng và `:` cuối (do chính dữ liệu mang) được cắt cho sạch.

## 4. Luật đã cài (đóng cả hai chiều)

1. **Câu được gộp:** mọi điều kiện của câu đều thuộc các dòng anh em **trực tiếp** của **nút cha đang đi** (nút hiện tại của bước đi). Mọi câu như vậy của một nút → **một** câu chọn.
2. **Câu không được gộp (giữ nguyên):** câu thuộc tính bên dưới một dòng đã CÓ (điều kiện vế ≥ 1 của dòng con) · câu thuộc nút khác · **câu bằng chứng** (điều kiện loại trừ vế 0, `ve === 0 && phu === true`).
3. **Lựa chọn:** mỗi dòng anh em **còn mở** (chưa bị loại, chưa CÓ) là một lựa chọn, **theo thứ tự biểu**; chữ lấy từ dữ liệu luật đã nạp; mỗi lựa chọn mang `nut` · `chu` · `cacDieuKienIds`; nút có dòng phần bù (Loại khác) thì thêm lựa chọn **"Không thuộc dòng nào ở trên"**. Cần **≥ 2** lựa chọn thì mới thành câu hỏi chọn (1 lựa chọn thì giữ câu cũ).
4. **Trần lượt đầu:** câu gộp tính là **1 câu** trong trần 3 câu (đã đúng như cũ: hàm `xepHangVaCatCauHoiLuotDau` cắt sau khi gộp).
5. **Chỗ sửa:** gộp nằm trong **một chỗ** — hàm `gopCauHoiTheoNutCha()` được gọi bên trong `xepHangVaCatCauHoiLuotDau()`; mọi chỗ gọi hàm này (7 chỗ) đều tự động được gộp, **không** sửa từng chỗ gọi. Bốn luật "ánh xạ câu trả lời về đúng các điều kiện cũ" (dòng được chọn → CÓ; dòng không chọn → KHÔNG; chọn "Không thuộc dòng nào" → KHÔNG cho mọi dòng + R2 suy về Loại khác; chọn ≥ 2 dòng → đi đường chồng lấn đang có) **chưa cài** trong PR này: phần ánh xạ nằm ở tầng trả lời của khách, chưa nằm trong `di-bang.mjs` — xem mục "Chưa làm".

## 5. Kiểm

- `node scripts/test-di-bang.mjs` → **PASS 71/71** (67 ca cũ + 1 ca V1.6-G + **3 ca ngược**).
- Phạm vi: `git diff --name-only origin/main...HEAD | node scripts/kiem-pham-vi-the.mjs "[M-83] …" "5060-agy/m-83-v1-6-g"` → **PASS phạm vi M-83**.

### 5.0. Ba ca ngược — và bằng chứng chúng thật sự bắt lỗi

| Ca | Ngược về | Bắt được loại lỗi nào |
|---|---|---|
| 69 | Câu **bằng chứng** (điều kiện loại trừ vế 0) **không** được gộp | Gộp nhầm câu của nút khác: câu `hs:bieu:4016:8103` phải còn nguyên `id` và không được nằm trong `cacDieuKienIds` của câu chọn nào |
| 70 | Không được gộp nhầm **nút khác** vào câu chọn của nút đang đi | Mọi câu chọn phải bám đúng nút đang đi (`chon:bieu:3926`) và mọi lựa chọn phải thuộc nút `39.26` |
| 71 | Gộp **không** được nuốt câu của nút con và **không** được đổi kết luận | Hai câu lượt sau (`hs:bieu:94051:8204`, `hs:bieu:94053:8203`) phải còn nguyên; `ketQua`/`lyDo`/`maDaChot`/`capDaChot` phải giữ nguyên |

**Chứng minh bằng biến đột (mutation) trên chính bản mã này** — mỗi biến đột làm đúng một lỗi, rồi đo lại toàn bộ bộ kiểm:

| Biến đột | Kết quả |
|---|---|
| Tắt phép gộp (`nutHienTai` → `null`) | **đỏ** ở ca 68 + ca 70 (và ca 41 cũ) |
| Bỏ ràng buộc "chỉ gộp nút đang đi" | **đỏ** ở **ca 69** (và ca 44 cũ) — tái lập đúng lỗi `chon:chuong:40` đã gặp |
| Kéo cả câu lượt sau vào danh sách gộp | **đỏ** ở **ca 71** (và ca 41 cũ) |

Mã được **khôi phục nguyên trạng** sau mỗi biến đột (`git diff` chỉ còn tệp kiểm).

### 5.1. Một ca kiểm cũ đã điều chỉnh theo đặc tả mới (cần QT xác nhận)

Ca `v1-4-ca-qt-lam-tay-9405-a6-den-hien-va-cong-nha` (ca 41) **đổi phần kỳ vọng**, không bỏ ca:

| | Trước V1.6-G | Sau V1.6-G |
|---|---|---|
| Số câu lượt đầu ở nút 94.05 | `2..3` câu (theo từng trục) | **1 câu hỏi chọn** (đúng luật "mỗi nút một câu hỏi chọn") |
| Kiểm tra chữ "đèn trần / đèn tường" | trên `cauHoi` của câu theo trục | trên **`luaChon`** của câu chọn (`/trần\|tường/i`) + kiểm có lựa chọn `nut = bieu:94051` |
| Kiểm tra chữ "điện" | trên `cauHoi` | trên `luaChon` (`/điện/i`) |
| Cấm lọt câu hỏi từ nhóm ứng viên sai | giữ nguyên | giữ nguyên |
| Cấm ký tự phần trăm | giữ nguyên | giữ nguyên |

Lý do: dưới V1.6-G, nút 94.05 còn **đúng 1** câu hỏi chọn, nên kỳ vọng "≥ 2 câu" không còn đúng; phần kiểm về nội dung câu hỏi được chuyển sang kiểm trên `luaChon` (mạnh hơn: kiểm đúng `nut` của dòng thay vì kiểm chuỗi trong câu). **Các ca cũ còn lại (66/67) không đổi một ký tự nào.**

## 6. Chưa làm / giới hạn

- **Chưa cài luật 4 (ánh xạ câu trả lời về điều kiện cũ).** `di-bang.mjs` hiện trả câu hỏi cho khách, chưa nhận lại câu trả lời của khách; luật 4 thuộc tầng dưới (nơi câu trả lời khách được quy về CÓ/KHÔNG cho từng điều kiện) — **cần QT chỉ định chỗ cài** (có thể nằm ở bước 2 với câu trả lời thật, hoặc ở lớp đọc câu trả lời của khách nếu đã có). PR này chỉ cài **cách dựng câu hỏi chọn** + **cấu trúc lựa chọn** đủ để ánh xạ được.
- **Chưa chạy Bước 2 (câu trả lời thật).** Hạn mức mô hình trên trạm đã cạn ở tầng nhà cung cấp (túi Gemini 4 còn `0,01 / 1,00`, đặt lại `2026-12-03T07:02:12Z`; túi Claude báo `1,00 / 1,00` nhưng log `language_server.log` ghi `429 Third-party quota reached`). QT giao riêng sau.
- **Chưa chạy Cổng thật** — PR không đụng `api/`, `lib/`, `data/`, không đổi hành vi LLM trên đường khách.

## 7. Nguồn

Kho `ozvietnam/hs-code-api` · dữ liệu `docs/di-bang/vet-165-ca-v1-5.jsonl`, `docs/di-bang/thu-loai-nhanh-4-nhom.json` (QT soát 141/141 dòng ngày 29/11/2026), `data/ho-so-ma/bang-anh-em/<ch>.jsonl` (chữ biểu của dòng anh em).
Tham khảo nghiệp vụ — không phải phán quyết phân loại của cơ quan Hải quan.
