# Hợp đồng đơn vị S3 — Định tuyến hình hàng dương vào dòng `"Loại khác"`, vai trò câu luật gốc (`phamViVe`) và khung Chú giải Chương 98 (`#2748`)

Đây là **tài liệu khế ước kỹ thuật duy nhất** giữa đội thiết kế và đội lập trình cho **Đơn vị S3**. Người nhận việc S3 chỉ triển khai đúng 3 thành phần đích bên dưới, tái sử dụng đúng các mô-đun (khối mã dùng lại) đã có trong kho, và phải chạy xanh toàn bộ cổng kiểm [`scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs`](../../scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs) (cả Chặng 1 lẫn Chặng 2).

- **Tệp mẫu chuẩn đi kèm:** [`mau/s3-loai-khac-vai-tro-cau.json`](mau/s3-loai-khac-vai-tro-cau.json) (gồm `7` ca mẫu thật từ `data/luat-goc/` và `data/tax.json`).
- **Phiếu giao việc đi kèm:** [`../giao-viec/mui-s3-loai-khac-luat-goc.md`](../giao-viec/mui-s3-loai-khac-luat-goc.md).
- **Cổng máy chống trôi hợp đồng:** `scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs`.
- **Cờ triển khai dự kiến (chưa đưa vào `data/luat/bang-co.json` ở gói tài liệu này):** `hs_dinh_tuyen_loai_khac` (viết chữ thường, mặc định TẮT theo luật L1 — chỉ khai chính thức ở đề xuất gộp mã (`PR`) phần mã thực thi nếu nối vào đường khách).

---

## 1. Ba thành phần phải giao và tài sản bắt buộc tái sử dụng

### 1.1 Ba thành phần đích của đội nhận S3

| Thành phần | Đường dẫn tệp đích | Nhiệm vụ cốt lõi |
|---|---|---|
| Bộ định tuyến hình hàng dương `"Loại khác"` | `lib/tri-thuc/dinh-tuyen-loai-khac.js` | Định tuyến ví dụ hàng dương từ Chú giải chi tiết `nhom:*:ct:*` hoặc tài liệu `WCO` (Tổ chức Hải quan Thế giới) xuống nhánh 6/8 số (`VE_DONG_CO_TEN`, `VE_LOAI_KHAC`, `RE_NHANH_THEO_DU_KIEN`), hỗ trợ đi qua nút tiêu đề quốc gia `:td*` và tôn trọng rào Chương 98. |
| Kho vai trò câu & phạm vi vế luật gốc | `data/luat-goc/vai-tro-cau.jsonl` | Tệp `JSONL` (tệp văn bản mỗi dòng là một đối tượng dữ liệu JSON độc lập) gán nhãn `vaiTroCau` và `phamViVe` cho các câu luật gốc có cấu trúc kép, câu ngoại lệ có điều kiện, câu ưu tiên phân nhóm hoặc câu gắn ngưỡng hẹp theo từng vế. |
| Cổng kiểm vai trò câu luật gốc | `scripts/luat-goc/kiem-vai-tro-cau.mjs` | Kiểm tra tất định (chạy lặp luôn ra cùng kết quả, không gọi mô hình ngôn ngữ lớn `LLM`) toàn bộ bản ghi trong `data/luat-goc/vai-tro-cau.jsonl`: xác minh `idCau` có thật, trích đoạn `veChinh` / `veNgoaiLe` / `veBiRangBuoc` khớp nguyên văn qua `ghim`, đủ 5 nhãn vai trò và khớp ranh giới với `loai-tru.js`. |

### 1.2 Tài sản có sẵn bắt buộc tái sử dụng (cấm viết lại)

| Mô-đun có sẵn | Hàm/biểu tượng bắt buộc gọi | Vai trò trong đơn vị S3 |
|---|---|---|
| `lib/hs-tree.js` | `tree`, `nodeOf`, `loaiKhacOf`, `tangCua`, `chaTang`, `conTang`, `isBareOther`, `isOther`, `stats` | Lấy cấu trúc cây 4→6→8 số, tập anh em có tên cần loại trừ (`truDayDu`, `anhEmCoTen`), phát hiện dòng `"Loại khác, ..."` có điều kiện phụ (`TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN`), và số liệu tổng biểu (`3.357 / 11.871`). |
| `lib/chapter98.js` | `isChapter98`, `filterChapter98`, `chapter98Warning` | Chặn tuyệt đối việc rò rỉ mã Chương 98 (`98xx`) vào đáp án phân loại thông thường; chỉ giữ lại khi người dùng chủ động hỏi Chương 98 hoặc bật tùy chọn riêng, và luôn gắn cảnh báo `CHAPTER_98_SPECIAL_REGIME`. |
| `lib/tri-thuc/ghim-toa-do.js` | `nap`, `chu`, `ghim` | Xác nhận mọi `idCau` (mã câu) tồn tại trong `data/luat-goc/` và ghim nguyên văn mọi chuỗi trích `veChinh`, `veNgoaiLe`, `veBiRangBuoc` về toạ độ tuyệt đối `tu..den`. |
| `lib/tri-thuc/loai-tru.js` | `loaiTruRa`, `loaiTruNhom`, `chuGiaiDich`, `tapSoat` | Đối chiếu các cạnh `LOAI_SANG` và chú giải dẫn chiếu quanh nhóm 4 số để không định tuyến vượt rào loại trừ và không gán nhầm câu `BAO_GOM_TRU_NGOAI_LE` thành loại trừ toàn phần. |

---

## 2. Phần (A) — Định tuyến hình hàng dương vào `3.357` dòng `"Loại khác"`

### 2.1 Bối cảnh và vấn đề cần giải quyết

Theo số đo từ `lib/hs-tree.js` (`stats`) và `ADR-0007`:
- Toàn biểu thuế Việt Nam có `11.871` dòng 8 số, trong đó có **`3.357` dòng mang tên `"Loại khác"`** (gồm `3.095` dòng `"Loại khác"` trần và `262` dòng `"Loại khác, ..."` có điều kiện phụ như `84818097`).
- Theo `ADR-0007`, dòng `"Loại khác"` không có nội dung tự thân mà bằng phần bù của cha `P` sau khi loại trừ hợp các anh em có tên cùng cấp (`loaiKhacOf`). Tuy nhiên, nếu một ví dụ hàng dương nêu trong Chú giải chi tiết `nhom:*:ct:*` hoặc tài liệu `WCO` (Tổ chức Hải quan Thế giới) / tuyển tập ý kiến phân loại `SEN` (Chú giải bổ sung hoặc tuyển tập ý kiến phân loại) không được định tuyến xuống đúng nhánh 6/8 số kèm điều kiện vật lý/kỹ thuật phân tách với các anh em có tên, mô hình dễ rơi mù vào `"Loại khác"` hoặc nhầm sang dòng có tên gần chữ.
- Đồng thời, ca khoan thực tế H2 (`docs/mui-khoan/van-dien-tu-6v.md`, 06/12/2026) cho thấy nhánh `8481.80` chứa nút tiêu đề quốc gia `:td*` lồng nhau (`bieu:848180:td6` `"- - Loại khác:"` → `bieu:848180:td6:td6` `"- - - Loại khác:"` → `bieu:84818099`), khiến bộ gói cũ vốn chỉ nhận mã số bị tắc đường trước khi tới `84818099`.

### 2.2 Ba loại tuyến đầu ra bắt buộc

Mỗi ví dụ hàng dương hoặc ca định tuyến đi qua `lib/tri-thuc/dinh-tuyen-loai-khac.js` phải phân về đúng 1 trong 3 loại tuyến sau:

| Loại tuyến | Ý nghĩa nghiệp vụ | Điều kiện bắt buộc để trả loại tuyến này | Ví dụ thật trong kho |
|---|---|---|---|
| `VE_DONG_CO_TEN` | Mặt hàng dương khớp trực tiếp một dòng 8 số có tên cụ thể (không phải dòng `"Loại khác"` trần). | Đã kiểm chuỗi cha từ 4→6→8 số; thông số vật lý/kỹ thuật khớp điều kiện dòng đích và không bị câu ngoại lệ/ưu tiên chặn. | Vòi nước bằng đồng hoặc hợp kim đồng đường kính trong từ `2,5 cm` trở xuống → `bieu:84818098`. |
| `VE_LOAI_KHAC` | Mặt hàng dương rơi vào một dòng `"Loại khác"` (như `84818099`, `84149029`) sau khi đã loại trừ sạch mọi anh em có tên và dòng `"Loại khác, ..."` có điều kiện phụ. | Có danh sách `dieuKienPhanTach` (vật liệu, công dụng, kích thước, cơ chế, khối lượng) phủ hết các nhánh anh em trong `loaiKhacOf(ma8).truDayDu`, đồng thời ghi rõ đường đi qua các nút `:td*` (nếu có). | Van điện từ 6V đóng mở đường ống nước/lưu chất thông thường → qua `bieu:848180:td6` → `bieu:848180:td6:td6` → `bieu:84818099`; hoặc bộ cánh quạt tháp giải nhiệt (`nhom:8414:ct:14`) → `bieu:84149029`. |
| `RE_NHANH_THEO_DU_KIEN` | Mô tả hoặc ví dụ thiếu một hoặc nhiều thông số vật lý/kỹ thuật để tách khỏi các anh em có tên hoặc dòng `"Loại khác, ..."` có điều kiện. | BẮT BUỘC dừng hỏi đúng các `duKienConThieu` (dữ kiện còn thiếu) gắn với các dòng anh em cạnh tranh; **cấm** tự chốt vào `"Loại khác"` khi còn thiếu dữ kiện phân tách. | Mô tả chỉ ghi `"Van điện từ 6V"` (chưa rõ có dùng cho truyền động thủy lực/khí nén `8481.20` hay không, chưa rõ lưu chất, vật liệu thân van, đường kính trong). |

### 2.3 Hỗ trợ đường đi qua nút tiêu đề quốc gia `:td*`

Bộ định tuyến trong `lib/tri-thuc/dinh-tuyen-loai-khac.js` phải chuẩn hoá và đi xuyên qua cả 2 biểu diễn tầng trung gian:
1. **Nút tiêu đề quốc gia trong `data/luat-goc/bieu.jsonl`:** dạng `bieu:<ma6>:td<k>` và lồng nhau `bieu:<ma6>:td<k>:td<m>` (ví dụ `bieu:848180:td6` `"- - Loại khác:"` → `bieu:848180:td6:td6` `"- - - Loại khác:"` → `bieu:84818099`).
2. **Nút tầng không mã của `lib/hs-tree.js#tangCua`:** dạng `<ma6>~r<dong>` (ví dụ `848180~r14562` → `848180~r14584` → `84818099`).

Quy tắc bắt buộc khi xây vết tuyến (`duongDi`):
- Mọi nút `:td*` trên đường từ mã 6 số xuống mã 8 số phải được kiểm tồn tại qua `ghim-toa-do.js#chu` và giữ nguyên thứ tự cha → con.
- Khi `loaiKhacOf(ma8)` báo `TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN` (ví dụ `84818097`: *"- - - Loại khác, điều khiển bằng tay, khối lượng dưới 3 kg, đã được xử lý bề mặt hoặc làm bằng thép không gỉ hoặc niken"*), bộ định tuyến bắt buộc đưa điều kiện của dòng đó vào danh sách kiểm loại trừ trước khi cho phép về `84818099`.

### 2.4 Khuôn dữ liệu (`schema` — cấu trúc trường chuẩn) và giao diện hàm của `lib/tri-thuc/dinh-tuyen-loai-khac.js`

- **Đầu nối rút-cắm (`adapter` — lớp bọc tách biệt khỏi đường khách chính):**
  - Xuất hàm thuần tất định: `dinhTuyenDuong({ idNguon, moTa, duKien, nutBatDau, hoiChuong98 })` và `giaiDuongTieuDeQuocGia(ma8)`.
  - Phải bọc điều kiện kiểm tra cờ `hs_dinh_tuyen_loai_khac` ở cửa nối đường khách (khi cờ tắt hoặc chưa khai trên đường khách, đường khách hiện hành không đổi hành vi).
  - Mọi ứng viên đầu ra đều đi qua `filterChapter98` của `lib/chapter98.js`.

---

## 3. Phần (B) — Lược đồ (`schema`) `vaiTroCau` & phạm vi vế (`phamViVe`) cho `data/luat-goc/`

### 3.1 Nguồn gốc: 3 lỗi thật đã đo ngày 06/12/2026

Theo nhật ký bàn giao (`docs/activeContext.md` 06/12/2026) và ca khoan H2 (`docs/mui-khoan/van-dien-tu-6v.md`), kho luật gốc hiện thiếu trường phân loại vai trò câu và phạm vi áp dụng theo từng vế, dẫn tới 3 nhóm lỗi thực tế:
1. **Câu vừa `"gồm … trừ X"` bị hiểu thành loại trừ toàn phần:** ví dụ `nhom:4601:ct:6` gồm cả sản phẩm làm từ tao dây xoắn/nối/kết lại (`46.01`) và chỉ trừ riêng họa tiết trang trí sang `46.02`.
2. **Định lượng ở vế sau tràn sang vế trước:** ví dụ `bieu:3506` có ngưỡng *"khối lượng tịnh không quá 1 kg"* chỉ áp cho vế sản phẩm đóng gói bán lẻ làm keo, nhưng mô hình lại áp nhầm cho cả *"Keo đã điều chế và các chất kết dính đã điều chế khác"* ở vế 1.
3. **Mô hình yếu dùng câu ngoại lệ/ưu tiên để loại oan hoặc ép sai nhóm:**
   - `chuong:91:cg:1:g` chỉ loại mặt hàng Chương 85 *chưa lắp ráp* thành máy đồng hồ, nhưng mô hình yếu lại loại oan cả sản phẩm đồng hồ/vòng đeo tay đã lắp ráp đủ điều kiện.
   - `chuong:84:cgpn:3` nêu ưu tiên `8481.20` (`chuong:84:cgpn:3#3`) chỉ sau khi đã thỏa định nghĩa van chuyên dụng truyền động thủy lực/khí nén (`chuong:84:cgpn:3#1`), nhưng thực thể đồng thuận `t84:0016` lại ép mọi van điện từ sang `84812090`.

### 3.2 Năm nhãn `vaiTroCau` bắt buộc

| Nhãn `vaiTroCau` | Định nghĩa chuẩn | Quy tắc chặn áp dụng sai | Ví dụ chuẩn từ `data/luat-goc/` |
|---|---|---|---|
| `LOAI_TRU_HAN` | Câu loại trừ có điều kiện ràng buộc (chỉ loại khi thoả đồng thời đối tượng và điều kiện hạn định). | Chỉ cho phép loại sang đích khi tất cả điều kiện trong `veBiRangBuoc` đúng; chưa biết điều kiện thì dừng hỏi, **cấm** loại thẳng. | `chuong:91:cg:1:g#1` |
| `BAO_GOM_TRU_NGOAI_LE` | Câu có cấu trúc `"gồm A, trừ B"` trong cùng một câu luật. | Đặt `chanApDungToanCau: true`; vế `veChinh` kéo hàng vào nhóm gốc, chỉ `veNgoaiLe` mới được trỏ sang nhóm loại trừ. | `nhom:4601:ct:6#1` |
| `DINH_NGHIA` | Câu giải thích khái niệm hoặc phạm vi của một thuật ngữ/phân nhóm trong luật. | Dùng để đối chiếu điều kiện tiên quyết, không tự biến thành lệnh chốt mã độc lập khi thiếu câu phân nhánh. | `chuong:84:cgpn:3#1` |
| `UU_TIEN` | Câu quy định thứ tự xét trước một nhóm/phân nhóm so với anh em cùng cấp. | Bắt buộc kèm `dieuKienTienQuyet` (trỏ tới câu `DINH_NGHIA` hoặc `veBiRangBuoc`); chỉ kích hoạt ưu tiên khi điều kiện tiên quyết đã thỏa. | `chuong:84:cgpn:3#3` |
| `DINH_LUONG_PHAM_VI_HEP` | Câu gồm nhiều vế mà ngưỡng số lượng/khối lượng/kích thước chỉ gắn riêng với một vế xác định. | Ngưỡng trong `veBiRangBuoc` chỉ ràng buộc đúng `chiSoVe` được chỉ định; **cấm** mang ngưỡng đó áp sang các vế còn lại (`veChinh`). | `bieu:3506#1` |

### 3.3 Lược đồ (`schema`) bản ghi trong `data/luat-goc/vai-tro-cau.jsonl`

Mỗi dòng trong `data/luat-goc/vai-tro-cau.jsonl` là một đối tượng JSON (định dạng trao đổi dữ liệu có cấu trúc) hợp lệ gồm các trường bắt buộc:

```json
{
  "idCau": "bieu:3506#1",
  "nut": "bieu:3506",
  "vaiTroCau": "DINH_LUONG_PHAM_VI_HEP",
  "phamViVe": {
    "chanApDungToanCau": true,
    "veChinh": [
      {
        "chiSoVe": 1,
        "trich": "Keo đã điều chế và các chất kết dính đã điều chế khác, chưa được chi tiết hoặc ghi ở nơi khác",
        "tu": 0,
        "den": 89,
        "huong": "BAO_GOM",
        "dich": "bieu:3506"
      }
    ],
    "veNgoaiLe": [],
    "veBiRangBuoc": [
      {
        "chiSoVe": 2,
        "trich": "các sản phẩm phù hợp dùng như keo hoặc các chất kết dính, đã đóng gói để bán lẻ như keo hoặc như các chất kết dính, khối lượng tịnh không quá 1 kg",
        "tu": 91,
        "den": 241,
        "rangBuoc": "NGUONG_KHOI_LUONG_TINH_TOI_DA_1_KG",
        "dieuKien": "Ngưỡng khối lượng tịnh không quá 1 kg chỉ áp riêng cho vế 2 (đóng gói bán lẻ), KHÔNG áp cho keo đã điều chế ở vế 1"
      }
    ]
  },
  "dieuKienTienQuyet": [],
  "ma8LienQuan": ["35061000", "35069190", "35069900"],
  "nguonDo": "2026-12-06-activeContext"
}
```

Quy tắc kiểm tra của `scripts/luat-goc/kiem-vai-tro-cau.mjs`:
1. Đọc từng dòng `data/luat-goc/vai-tro-cau.jsonl` — không được trùng `idCau`.
2. Gọi `ghim(idCau, ve.trich)` cho mọi phần tử trong `veChinh`, `veNgoaiLe`, `veBiRangBuoc`: bắt buộc `ok === true`, toạ độ `tu`, `den` khớp chính xác với giá trị `ghim` trả về.
3. Với bản ghi có `vaiTroCau === "UU_TIEN"`, bắt buộc `dieuKienTienQuyet` khác rỗng và mọi `idCau` dẫn chiếu trong `dieuKienTienQuyet` đều tồn tại qua `ghim-toa-do.js#chu`.
4. Với bản ghi `BAO_GOM_TRU_NGOAI_LE` hoặc `DINH_LUONG_PHAM_VI_HEP`, bắt buộc `phamViVe.chanApDungToanCau === true`.

---

## 4. Phần (C) — Khung nối Chú giải Chương 98 (`#2748`)

### 4.1 Hiện trạng dữ liệu đã kiểm chứng

- Trong `data/luat-goc/bieu.jsonl` đã có **`856` nút `bieu:98*`**.
- Trong `data/tax.json` đã có **`457` dòng 8 số thuộc Chương 98** (trên tổng `11.871` dòng biểu thuế).
- Theo thống kê tại thẻ `#2748` và `docs/activeContext.md` (`06/12/2026`), có **`264` dòng biểu trỏ tới `"khoản 1.1 Chương 98"`**. Toàn bộ Mục II Chương 98 (khoản `1` gồm `1.1`..`1.9` và khoản `2` gồm `2.1`, `2.2` với `a)`, `b)`, `b.1)`..`b.12)`) đã được số hóa nguyên văn từ Công báo Chính phủ số `767 + 768` ngày `19/06/2023` của Nghị định `26/2023/NĐ-CP` (tr. `76`–`95`, cập nhật tên `3` Bộ theo Điều 2 Nghị định `201/2026/NĐ-CP`) vào `data/luat-goc/chuong.jsonl` gồm **`42` bản ghi `chuong:98*`** và **`224` câu** trong `data/luat-goc/cau/chuong.jsonl`, kiểm chứng offline qua `scripts/luat-goc/chuong-98.mjs`.

### 4.2 Quy cách nút Chú giải Chương 98 (`chuong:98:cg:1:1...`)

Các nút Chương 98 trong `data/luat-goc/chuong.jsonl` và bảng toạ độ câu `data/luat-goc/cau/chuong.jsonl` tuân theo đúng khuôn chuẩn `nut-luat@1` và bất biến cha tiền tố (`id.startsWith(cha + ':')`) của `97` chương hiện có:

- **Quy ước mã nút (`id`):**
  - Gốc chương: `chuong:98` (`cha: null`)
  - Khối chú giải chính: `chuong:98:cg:1`, `chuong:98:cg:1:1`, `chuong:98:cg:1:1:a`, `chuong:98:cg:1:1:b`, ... tới `chuong:98:cg:1:9`, và khối cách thức phân loại / điều kiện / thủ tục: `chuong:98:cg:2`, `chuong:98:cg:2:1`, `chuong:98:cg:2:2`, `chuong:98:cg:2:2:a`, `chuong:98:cg:2:2:b`, `chuong:98:cg:2:2:b:1`..`chuong:98:cg:2:2:b:12` (cùng các nút con `b.1.1`, `b.1.2`, `b.5.1`..`b.5.4`, `b.9.1`, `b.9.2`, `b.10.1`, `b.10.2`, `b.11.1`, `b.11.2`).
- **Khuôn bản ghi (`data/luat-goc/chuong.jsonl`):**

```json
{
  "id": "chuong:98:cg:1:1",
  "loai": "CHU_GIAI",
  "cha": "chuong:98:cg:1",
  "so": "1.1",
  "nguyenVan": "1.1. Bộ linh kiện CKD của ô tô hoặc bộ linh kiện không đồng bộ nhập khẩu để sản xuất, lắp ráp ô tô được phân loại và áp dụng mức thuế suất thuế nhập khẩu ưu đãi quy định tại Chương 98 theo hướng dẫn tại điểm b.5 khoản 2 Chương 98 hoặc quy định tại nhóm 98.21, nhóm 98.36 hoặc nhóm 98.49.",
  "lop": "LUAT",
  "nguon": {
    "vanBan": "Nghị định 26/2023/NĐ-CP (Công báo số 767 + 768 ngày 19/06/2023; cập nhật Điều 2 NĐ 201/2026/NĐ-CP)",
    "ban": "2026.04.05",
    "trang": 76
  },
  "hieuLuc": {
    "tu": "2023-07-15",
    "den": null
  }
}
```

- **Luật sắt chống bịa chữ luật (`ADR-0005`):** **CẤM TUYỆT ĐỐI** tự viết lại, tóm tắt hoặc bịa nội dung vào `nguyenVan`. Mọi bản ghi `chuong:98:cg:*` đi kèm số trang in thật `76..95` trong `nguon.trang`, khớp `sha256` ngoại tuyến trong `scripts/luat-goc/chuong-98.mjs` và vượt qua kiểm tra `ghim` toạ độ câu.

### 4.3 Bảo toàn rào chắn `lib/chapter98.js`

Dù sau này đã nạp đủ `chuong:98:cg:1:1...` cho `264` dòng dẫn chiếu và `856` nút `bieu:98*` (`457` dòng 8 số), hệ thống vẫn phải giữ nguyên rào bảo vệ của `lib/chapter98.js`:
1. `isChapter98(hsCode)` nhận diện mọi mã bắt đầu bằng `"98"`.
2. `filterChapter98(items, opts)` luôn loại mã Chương 98 khỏi kết quả phân loại mặc định trừ khi người dùng chủ động hỏi Chương 98 (`userAskedForChapter98(query) === true`) hoặc truyền `include: true`.
3. Mọi trường hợp buộc phải hiển thị mã Chương 98 (do người dùng hỏi thẳng hoặc danh sách ứng viên chỉ còn mã Chương 98) đều phải gọi `chapter98Warning(hsCode)` để gắn cảnh báo `CHAPTER_98_SPECIAL_REGIME` và nhắc tra mã tương ứng ở Chương `01..97` (như `ma_tuong_ung: "03061500"` của `bieu:98041500`).

---

## 5. Quy trình sửa đổi hợp đồng

Khi cần mở rộng nhãn `vaiTroCau`, thêm loại tuyến mới hoặc nâng cấp khung Chương 98 sau khi nhận `PDF` gốc:
1. Cập nhật tài liệu này (`docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md`).
2. Cập nhật tệp mẫu [`mau/s3-loai-khac-vai-tro-cau.json`](mau/s3-loai-khac-vai-tro-cau.json).
3. Chạy `node scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs` để xác nhận Chặng 1 (và Chặng 2 khi đã có mã nguồn) đều đạt `EXIT=0`.
