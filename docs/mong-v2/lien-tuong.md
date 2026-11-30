# Lõi liên tưởng (hướng C) — `lib/tri-thuc/lien-tuong.js`

Căn cứ: [ADR-0013](../../docs/decisions/0013-mong-v2-da-huong.md) (hướng C: *liên tưởng đồ thị*) · thẻ **M-86** (`#2493#issuecomment-7259598185`).

Mục đích: từ một cụm tên hàng, chỉ ra **các mã HS liên quan** để Cổng đưa cho LLM đúng những câu luật cần đọc, thay cho khối 64 KB. Đồ thị dựng **một lần** rồi giữ trong bộ nhớ (bài học từ `oz-cortex`); không dựng lại mỗi lượt hỏi.

## 1. Đồ thị

Nút = mọi id trong `require('./ghim-toa-do').nap().van` — **51 787 nút** (`bieu:` 21 478 · `nhom:` 20 706 · `tb:` 3 085 · `sen:` 730 · `wco:` 980 · `phan:` 701 · `chuong:` 3 571 · `pn:` 482 · `gir:` 54). Cạnh có trọng số, theo bốn lớp:

| Lớp | Nguồn | Quy tắc | Trọng số | Chiều |
|---|---|---|---|---|
| 1 | Cấu trúc biểu | `bieu:x` nối `cha` của nó trong `bieu.jsonl` | 1 | vô hướng |
| 2 | Chú giải thuộc nút | `nhom:XXXX:*`→`bieu:XXXX` · `pn:XXXXXX:*`→`bieu:XXXXXX` · `sen:`/`wco:`→`bieu:` gần nhất có thật (bỏ dần chữ số cuối) · `chuong:CC:*`→`bieu:CC` | 1 | vô hướng |
| 3 | Cạnh có điều kiện | `data/luat-goc/nghia-canh/*.jsonl`: câu `tu` (quy về nút của câu) → `den` | 1,5 | **có chiều** |
| 4 | Dẫn chiếu | `lib/do-thi/dan-chieu.js` → `dungDoThiDanChieu` (22 855 cạnh) | 1 | **có chiều** |

Kề dạng CSR (`Int32Array` chỉ số, `Float64Array` trọng số), cùng cặp nút thì cộng dồn trọng số.

## 2. Xếp hạng

PageRank **cá nhân hoá**: `r ← (1−α)·s + α·Pᵀ·r`, α = 0,85 (về hạt giống 0,15), khởi tạo `r₀ = s`, lặp **tối đa 30 vòng**, dừng khi sai khác L1 < 1e-6; khối lượng ở nút treo trả về hạt giống. Hạt giống chia đều theo các nút của câu mà `chi-muc.timCau(cum)` trả về.

## 3. API

```js
const { doThi, lienTuong, lienTuongTuCum } = require('./lib/tri-thuc/lien-tuong');

lienTuong(['bieu:3926'], { top = 20, chiBieu = true });   // [{ id, diem }]
lienTuongTuCum('móng tay nhân tạo', { top = 20, chiBieu = true });
```

`chiBieu = true` (mặc định): chỉ trả **nút biểu** (`bieu:`) — đó là thứ Cổng `tra_cay_hs` cần đưa cho LLM đọc. Đặt `false` để lấy cả nút chú giải / chương / WCO.

## 4. Số đo đo được trên máy này

| Số đo | Giá trị | Ngưỡng |
|---|---|---|
| Dựng đồ thị (một lần, giữ trong bộ nhớ) | **2 309 ms** | ≤ 5 000 ms |
| Mỗi lượt hỏi (sau lượt đầu) | **20–24 ms** | ≤ 200 ms |
| Lượt đầu (dựng chỉ mục FTS của `chi-muc`) | ~1 100 ms | không tính vào ngưỡng lượt hỏi |
| Nút / cạnh | 51 787 / 155 422 | — |

## 5. Hai điểm lệch đầu bài — và số đo đã dùng để quyết

**5.1 Lớp 3 và lớp 4 dựng CÓ CHIỀU (câu dẫn chiếu → nút được dẫn), lớp 1 và 2 vô hướng.**
Đầu bài ghi *"cạnh vô hướng, có trọng số"*. Khi để **cả bốn lớp vô hướng**, các nút chú giải (`nhom:*`) là nút lá — không có cạnh ra — nên hút giữ khối lượng PageRank và dìm các nút biểu. Đo cùng một bộ ca:

| Cấu hình | Hạng `bieu:392690` trong ca *móng tay nhân tạo* |
|---|---|
| Lớp 3–4 vô hướng, cộng dồn, lấy mọi nút | 72 |
| Lớp 3–4 vô hướng, lấy max, chỉ nút biểu | 22 |
| Lớp 3–4 vô hướng, cộng dồn, chỉ nút biểu | 33 |
| **Lớp 3–4 có chiều, cộng dồn, chỉ nút biểu** | **10** |

Đầu bài đòi `bieu:392690` nằm trong 20 đầu ⇒ chỉ cấu hình cuối đạt. Cờ `CHI_LOP_3_4` trong `lib/tri-thuc/lien-tuong.js` để đảo ngược nếu QT muốn giữ đồ thị vô hướng.

**5.2 Đầu ra mặc định chỉ lấy nút biểu (`chiBieu = true`).**
Lý do như trên: nút chú giải là "câu luật", không phải mã HS; Cổng cần mã để dựng cây. Đặt `chiBieu = false` để lấy toàn bộ nút.

**5.3 Quy ước ánh xạ nút nguồn của lớp 3.**
"Câu `tu` (quy về nút)" được hiểu là **nút của câu** (bỏ đuôi `#N`), không phải nút biểu của câu. Đo hai cách trên cùng bộ ca: quy về nút biểu thì `bieu:3926` **rơi xuống sau** `bieu:3304` (hạng 4 so với 3) ⇒ vi phạm tiêu chí *"3926 xếp trên 3304"*; quy về nút của câu thì `bieu:3926` lên hạng 1.

## 6. Ca nghiệm thu

`node --no-warnings scripts/test-tri-thuc-lien-tuong.mjs` → **11 passed, 0 failed**.

- *móng tay nhân tạo*: 10 đầu có `bieu:3926` (hạng 1) và `bieu:3304` (hạng 2); `bieu:3926` xếp trên `bieu:3304`; 20 đầu có `bieu:392690` (hạng 10).
- *ống tiêm*: 10 đầu có `bieu:3926` (hạng 4) và `bieu:9018` (hạng 2).
- Ca ngược: hạt giống rỗng → trả rỗng; id không có thật → ném lỗi `NUT_KHONG_CO_THAT`; cụm không khớp câu nào → trả rỗng.
