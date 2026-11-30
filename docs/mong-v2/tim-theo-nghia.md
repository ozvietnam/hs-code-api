# Cửa vào theo NGHĨA cho lớp thực thể (M-88)

Căn cứ: [ADR-0013](../../docs/decisions/0013-mong-v2-da-huong.md) (hướng C) · thẻ **M-88** (#2577) · `#2493#issuecomment-7269726497`.

## Vì sao

Cửa vào thực thể (`lib/tri-thuc/thuc-the.js` → `cuaVao`) khớp **theo chữ**: tên/tên khác phải chứa **nguyên cụm** của câu khách. Câu khách có thêm vài chữ (*"…bằng nhựa"*, *"…trang trí"*, *"…nilon"*) là trượt cả — đo trên 12 câu khách thật kiểu Chương 39: **3/12** đúng hạng 1.

Thêm tìm theo **nghĩa** (vector e5 của tên + tên khác) đưa câu đó về **9/12** đúng trong 3 hạng đầu, **8/12** đúng hạng 1.

## Ba luật cứng

1. **`ketLuan` KHÔNG BAO GIỜ sinh từ thực thể tìm bằng nghĩa.** Thực thể nghĩa chỉ là **cửa vào**; `canCu` và `chot` vẫn lấy **nguyên văn từ chữ luật** (kiểm bằng `ghim-toa-do.ghim`).
2. **Cờ tắt thì đầu ra y hệt trước** — `/api/search?che_do=tri_thuc` khớp **từng byte** (đối chiếu tệp chuẩn `scripts/ca-do/tri-thuc-cua-vao-flag-off.json`, sinh từ mã `origin/main`).
3. **Lỗi mô hình hoặc thiếu chỉ mục → quay về khớp chữ**, không ném lỗi ra Cổng.

## Chỉ mục vector

`data/thuc-the/<ch>.e5.json` — vector của `ten` và các `tenKhac`:

| Thuộc tính | Giá trị |
|---|---|
| Tiền tố | `passage: ` |
| Pooling / normalize | `mean` / `true` |
| Mô hình | `Xenova/multilingual-e5-small`, dtype `q8` — **cùng singleton** `khoiTaoModel()` của `lib/embed-pool.js` (không nạp bản thứ hai) |
| Chiều | 384 |
| Tất định | id sắp xếp, thứ tự chuỗi cố định, số làm tròn 6 chữ số ⇒ **dựng hai lần ra cùng tệp** (sha256 `e3db7e00…`) |

Dựng bằng `node scripts/tri-thuc/dung-chi-muc-e5.mjs --chuong 39` (ghi riêng chỉ mục, **không** ghi lại `.jsonl` — tệp đó có dấu thời gian trong bản ghi); `scripts/tri-thuc/dung-thuc-the.mjs` (dựng cả lớp thực thể) gọi chung mô-đun đó.

## Cờ

`HS_TRI_THUC_THEO_NGHIA=on` — mặc định **tắt**. Bảng cờ của repo (`data/luat/bang-co.json`) và cổng `scripts/test-bang-co.mjs` chỉ theo dõi tên `HS_*`, nên tên trong đề bài `TRI_THUC_THEO_NGHIA` vẫn được nhận làm **bí danh** — bảng cờ khai `chungCu.doan` là **đúng đoạn đọc cả hai tên**, nên cổng `test-bang-co` canh được cả hai.

## Chi tiết cài đặt

- **Câu hỏi được nhúng MỘT lần** (`embedCau`) rồi dùng lại cho cả điểm của thực thể khớp chữ lẫn tìm nghĩa — không nhúng hai lần.
- **Thực thể nghĩa được tra ở tệp `.jsonl` của CHÍNH NÓ** (`napThucThe(chuongCuaThucThe)`), không phải "chương đầu tiên trong thư mục" — khi có chương 40+ thì thực thể thuộc chương khác không mất `thuoc`/`dinhNghia`/`chot`.
- Gói trả kèm `dinhNghia` (mã câu luật định nghĩa) khi cờ bật; cờ tắt thì **không** có trường này ⇒ đầu ra vẫn khớp từng byte.

## Đo

`node scripts/do-cua-vao-theo-nghia.mjs` — 12 câu của #2577 (không đổi mẫu) + ca bổ sung hiển thị riêng. Cổng mở khi **đúng trong 3 hạng đầu ≥ 9/12** và **số `ketLuan` sai = 0**.

| Trạng thái | Đúng hạng 1 | Đúng trong 3 hạng đầu | `ketLuan` sai |
|---|---|---|---|
| Cờ tắt (khớp chữ như cũ) | 3/12 | 3/12 | 0 |
| **Cờ bật (khớp chữ + tìm nghĩa)** | **8/12** | **9/12** | **0** |

Cổng riêng: `node scripts/test-tri-thuc-tim-theo-nghia.mjs` → 18/18 (luật `ketLuan`, byte-for-byte khi cờ tắt, `canCu`/`chot` nguyên văn, fallback khi lỗi, tính đúng của chỉ mục, nhúng câu hỏi đúng một lần, thực thể nghĩa tra đúng chương của nó).
