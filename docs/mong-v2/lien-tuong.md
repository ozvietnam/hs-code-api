# Lõi liên tưởng (hướng C) — `lib/tri-thuc/lien-tuong.js`

Căn cứ: [ADR-0013](../../docs/decisions/0013-mong-v2-da-huong.md) (hướng C: *liên tưởng đồ thị*) · thẻ **M-86** (`#2493#issuecomment-7259598185`) · bản vá `[M-86] Lõi liên tưởng: lớp 1 chỉ nối nút biểu + sửa công bố` (`#2493#issuecomment-7268584903`).

Mục đích: từ một cụm tên hàng, chỉ ra **các mã HS liên quan** để Cổng đưa cho LLM đúng những câu luật cần đọc, thay cho khối 64 KB. Đồ thị dựng **một lần** rồi giữ trong bộ nhớ (bài học từ `oz-cortex`); không dựng lại mỗi lượt hỏi.

## 1. Đồ thị

Nút = mọi id trong `require('./ghim-toa-do').nap().van` — **51 787 nút** (`bieu:` 21 478 · `nhom:` 20 706 · `tb:` 3 085 · `sen:` 730 · `wco:` 980 · `phan:` 701 · `chuong:` 3 571 · `pn:` 482 · `gir:` 54). Cạnh có trọng số, theo bốn lớp:

| Lớp | Nguồn | Quy tắc | Trọng số | Chiều |
|---|---|---|---|---|
| 1 | Cấu trúc biểu | **chỉ nút biểu**: `bieu:x` nối `cha` của nó trong `bieu.jsonl` (21 381 quan hệ cha–con = 42 762 cạnh có hướng) | 1 | vô hướng |
| 2 | Chú giải thuộc nút | `nhom:XXXX:*`→`bieu:XXXX` · `pn:XXXXXX:*`→`bieu:XXXXXX` · `sen:`/`wco:`→`bieu:` gần nhất có thật (bỏ dần chữ số cuối) · `chuong:CC:*`→`bieu:CC` | 1 | vô hướng |
| 3 | Cạnh có điều kiện | `data/luat-goc/nghia-canh/*.jsonl`: câu `tu` (quy về nút của câu) → `den` | 1,5 | **có chiều** |
| 4 | Dẫn chiếu | `lib/do-thi/dan-chieu.js` → `dungDoThiDanChieu` (22 855 cạnh) | 1 | **có chiều** |

Kề dạng CSR (`Int32Array` chỉ số, `Float64Array` trọng số), cùng cặp nút thì cộng dồn trọng số. **Tổng 116 496 cạnh.**

Nút loại khác cũng có trường `cha` trong kho luật gốc (`nhom` 15 285 · `chuong` 3 475 · `phan` 680 · `gir` 48) nhưng **không** thuộc lớp 1 — lớp 1 chỉ là cấu trúc **biểu thuế**. Thêm chúng vào lớp 1 sẽ sinh thêm **19 488 quan hệ** (tương đương **38 976 cạnh có hướng**) và làm lệch với đầu bài.

**Nút cô lập:** 3 085 nút `tb:` (tiền lệ TB-TCHQ) có trong đồ thị nhưng **không có cạnh ra nào** (lọc `lop === 'TIEN_LE'` ở `docKhoLuatGoc`), nên **3 439 nút** rơi vào nhóm treo toàn đồ thị (`tb` 3 085 · `phan` 324 · `gir` 18 · `sen` 11 · `pn` 1). Nút treo **không nhận dòng chảy từ nút khác**, chỉ mang điểm khi chính nó là hạt giống. Ở hai ca nghiệm thu, 48 nút trong nhóm đó (44 `phan` + 4 `gir`) mang điểm > 0 (tổng **2,53e-3** ở *móng tay nhân tạo*, **2,82e-3** ở *ống tiêm*; `tb`/`sen`/`pn` ở hai ca này bằng 0) — **tổng điểm phụ thuộc hạt giống**: *phụ kiện ô tô* → 49 nút (45 `phan` + 4 `gir`), tổng 6,90e-2; *Nguồn: Indonesia* → 49 nút (44 `phan` + 4 `gir` + 1 `sen`), tổng 8,81e-3; *SEN phải được sử dụng kết hợp với chú giải HS* (hạt giống chỉ có `sen:md:2`) → chỉ 1 nút mang điểm, tổng 1,0. Các nút này bị lọc khỏi kết quả vì `chiBieu = true` chỉ trả nút biểu.

## 2. Xếp hạng

PageRank **cá nhân hoá**: `r ← (1−α)·s + α·Pᵀ·r`, α = 0,85 (về hạt giống 0,15), khởi tạo `r₀ = s`, lặp **tối đa 30 vòng**; khối lượng ở nút treo trả về hạt giống. Hạt giống chia đều theo các nút của câu mà `chi-muc.timCau(cum)` trả về.

**Điều kiện dừng `L1 < 1e-6` không chạm ở phần lớn trường hợp, nhưng không phải lúc nào cũng vậy.** Đo trên máy này:

- hai ca nghiệm thu: L1 cuối **4,71e-3 … 4,91e-3**, đều đủ 30 vòng;
- **596 tập hạt giống thật** (lấy từ văn bản câu luật, qua `chi-muc.timCau`): L1 cuối **1,06e-4 … 1,51e-2**, đều đủ 30 vòng;
- **mẫu 301 hạt giống đơn** không phải nút treo: L1 cuối **1,37e-3 … 1,53e-2**, đều đủ 30 vòng;
- **ngoại lệ:** `timCau` sinh được **48 702** nút hạt giống, trong đó **354 là nút treo** — làm hạt giống thì vòng lặp **hội tụ ngay** (vòng = 1, L1 = 0; mẫu 40/40 đúng với cả ba loại treo `tb`/`sen`/`gir`); và `gir:3:c` cho L1 cuối **4,66e-7** < 1e-6 ⇒ điều kiện dừng **có** chạm (sau 30 vòng).

Với hạt giống kiểu ca nghiệm thu, vòng lặp **luôn chạy đủ 30 vòng**; xếp hạng là phân phối sau 30 vòng, chưa hội tụ hoàn toàn. Giữ nguyên như đầu bài ("tối đa 30 vòng, dừng khi L1 < 1e-6") nhưng nói rõ để không ai đọc nhầm là luôn không hội tụ.

## 3. API

```js
const { doThi, lienTuong, lienTuongTuCum } = require('./lib/tri-thuc/lien-tuong');

lienTuong(['bieu:3926'], { top = 20, chiBieu = true });   // [{ id, diem }]
lienTuongTuCum('móng tay nhân tạo', { top = 20, chiBieu = true });
```

`chiBieu = true` (mặc định): chỉ trả **nút biểu** (`bieu:`) — đó là thứ Cổng `tra_cay_hs` cần đưa cho LLM đọc. Đặt `false` để lấy cả nút chú giải / chương / WCO.

**Biên hạt giống:** hạt giống phải là **mảng** id. `lienTuong(undefined)` hoặc hạt giống không phải mảng → ném `NUT_KHONG_CO_THAT`; mảng rỗng → trả **rỗng**; mảng chứa id không có thật → ném `NUT_KHONG_CO_THAT: <id>`.

## 4. Số đo đo được trên máy này

| Số đo | Giá trị | Ngưỡng |
|---|---|---|
| Dựng đồ thị (một lần, giữ trong bộ nhớ) | **2 375–2 560 ms** (3 lần chạy × 2 mức tải máy) | ≤ 5 000 ms |
| Mỗi lượt hỏi (sau lượt đầu) | **17–22 ms** (máy rảnh) · **31–40 ms** (máy đang tải) | ≤ 200 ms |
| Lượt đầu (dựng chỉ mục FTS của `chi-muc`) | ~355–425 ms | không tính vào ngưỡng lượt hỏi |
| Nút / cạnh | 51 787 / **116 496** | — |

Số thời gian phụ thuộc tải máy; các mốc trên là khoảng đo được khi máy rảnh và khi máy đang chạy song song việc khác — cả hai đều trong ngưỡng.

## 5. Những điểm lệch đầu bài — và số đo đã dùng để quyết

**5.1 Lớp 3 và lớp 4 dựng CÓ CHIỀU (câu dẫn chiếu → nút được dẫn), lớp 1 và 2 vô hướng.**
Đầu bài ghi *"cạnh vô hướng, có trọng số"*. Khi để **cả bốn lớp vô hướng**, các nút chú giải (`nhom:*`) là nút lá — không có cạnh ra — nên hút giữ khối lượng PageRank và dìm các nút biểu. Đo cùng một bộ ca *móng tay nhân tạo* (lớp 1 đã thu hẹp về `bieu:`):

| Cấu hình | Số cạnh | Hạng `bieu:392690` |
|---|---|---|
| Lớp 3–4 vô hướng, cộng dồn, lấy mọi nút | 137 356 | 51 |
| Lớp 3–4 vô hướng, lấy max, chỉ nút biểu | 137 356 | 19 |
| Lớp 3–4 vô hướng, cộng dồn, chỉ nút biểu | 137 356 | 28 |
| **Lớp 3–4 có chiều, cộng dồn, chỉ nút biểu (đang dùng)** | **116 496** | **13** |

Đầu bài đòi `bieu:392690` nằm trong 20 đầu ⇒ chỉ cấu hình cuối đạt. Cờ `CHI_LOP_3_4` trong `lib/tri-thuc/lien-tuong.js` để đảo ngược nếu QT muốn giữ đồ thị vô hướng.

**5.2 Đầu ra mặc định chỉ lấy nút biểu (`chiBieu = true`).**
Lý do như trên: nút chú giải là "câu luật", không phải mã HS; Cổng cần mã để dựng cây. Đặt `chiBieu = false` để lấy toàn bộ nút.

**5.3 Quy ước ánh xạ nút nguồn của lớp 3.**
"Câu `tu` (quy về nút)" được hiểu là **nút của câu** (bỏ đuôi `#N`), không phải nút biểu của câu. Số đo (lớp 1 đã thu hẹp về `bieu:`):

| Cách quy nút nguồn | Hạng `bieu:3926` | Hạng `bieu:3304` |
|---|---|---|
| Chỉ lớp 3 quy về nút biểu | 1 | 2 |
| Chỉ lớp 4 quy về nút biểu | 1 | 2 |
| **Cả lớp 3 và lớp 4 quy về nút biểu** | **2** | **1** |
| Nút của câu (đang dùng) | 1 | 2 |

⇒ **Chỉ khi CẢ lớp 3 và lớp 4 cùng quy về nút biểu** thì `bieu:3926` mới rơi xuống dưới `bieu:3304` (vi phạm tiêu chí *"3926 xếp trên 3304"*); quy riêng lớp 3 hoặc riêng lớp 4 thì `bieu:3926` vẫn hạng 1. Vì vậy câu lý do ở bản công bố trước đã được sửa lại cho đúng.

Bảng này so **hạng**. Số cạnh của từng cách quy phụ thuộc cách ánh xạ nút nguồn của lớp 4 (`tuNut` → nút biểu) nên không nêu ở đây — hạng mới là kết luận cần dùng.

## 6. Ca nghiệm thu

`node --no-warnings scripts/test-tri-thuc-lien-tuong.mjs` → **14 passed, 0 failed**.

- *móng tay nhân tạo*: 10 đầu có `bieu:3926` (hạng 1) và `bieu:3304` (hạng 2); `bieu:3926` xếp trên `bieu:3304`; 20 đầu có `bieu:392690` (hạng 13).
- *ống tiêm*: `bieu:9018` ở **3 hạng đầu** (hạng 1); 10 đầu có `bieu:3926` (hạng 5).
- Ca ngược: hạt giống rỗng → trả rỗng; id không có thật → ném lỗi `NUT_KHONG_CO_THAT`; cụm không khớp câu nào → trả rỗng; hạt giống không phải mảng (`undefined`, chuỗi) → ném `NUT_KHONG_CO_THAT`.
