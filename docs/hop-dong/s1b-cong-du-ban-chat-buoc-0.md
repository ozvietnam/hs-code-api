# Hợp đồng Đơn vị S1b: Thước "Nhắm Mắt Vẽ Hàng" & Trần Bậc Mở Dần ở Bước 0 (`cong-ban-chat-b0.js`)

Tài liệu này chốt khế ước kỹ thuật cho **S1b — Chấm `4` nét hình dung sản phẩm và định tuyến trần bậc `0 / 2 / 4 / 8` ở Bước `0` (xóa bỏ nút thắt cổ chai)** tại `lib/tri-thuc/cong-ban-chat-b0.js`, nối tiếp ngay sau `chuanHoaB0` của [`S1` (`dinh-danh-b0.js`)](s1-dinh-danh-thuc-chung-b0.md) theo quyết định [ADR-0016](../decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md).

- **Bộ mẫu đối chứng:** [`mau/s1b-cong-du-ban-chat-buoc-0.json`](mau/s1b-cong-du-ban-chat-buoc-0.json) (gồm `8` ca thực chứng `s1b-01` đến `s1b-08`).
- **Cổng máy kiểm hợp đồng:** [`scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs`](../../scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs).
- **Cờ bật dự kiến khi nối đường khách (mặc định TẮT theo Luật `L1`, `L8`):** `hs_cong_du_ban_chat_b0` (viết chữ thường vì chưa đăng ký vào `data/luat/bang-co.json`).

---

## 1. Tài sản hiện có PHẢI tái sử dụng (cấm viết lại song song)

Tầng thi công `lib/tri-thuc/cong-ban-chat-b0.js` tái sử dụng trực tiếp các bộ chuẩn hóa đang có:
1. `lib/tri-thuc/dinh-danh-b0.js` (`chuanHoaB0`, `TRANG_THAI_B0`) khi đã có trên `main`, hoặc tiếp nhận trực tiếp cấu trúc `KetQuaB0` đầu ra của `S1`.
2. `lib/attribute-frames.js` (`frameFor`, `doanChuong`) để đối chiếu khung thuộc tính bắt buộc theo chương.
3. `lib/identify.js` (`identify`, `docAnhNameplate`) và `lib/zh-specs.js` (`extractZhSpecs`) để tận dụng thông số đã trích được từ ảnh tem máy (`tepAnhTemMay`) và thông số tiếng Trung (`thongSoZh`).
4. `lib/xac-minh-nguon.js` (`khopModel`, `tuNguCanh`) để xác minh thông tin bù từ `model`.

---

## 2. Chữ ký hàm thuần túy & Thước `4` nét "Nhắm Mắt Vẽ Hàng"

```js
// Đặt tại lib/tri-thuc/cong-ban-chat-b0.js
// Hàm thuần túy: 0 gọi LLM, 0 gọi mạng, cùng đầu vào luôn trả cùng đầu ra, không làm biến đổi tham số đầu vào.
function danhGiaDuBanChatB0(dauVao) -> KetQuaCongBanChatB0
```

### 2.1 Phép thử `4` nét hình dung (`bonNetHinhDung`)

| Nét hình dung | Ý nghĩa chuyên môn Hải quan | Ví dụ nhận diện sạch |
|---|---|---|
| `chatLieu` | Sản phẩm làm từ chất liệu nào (hoặc thành phần vật chất chính) | *"thân gang cánh đồng"*, *"nhựa POM đặc"*, *"cao su NBR"*, *"dung dịch hóa chất"* |
| `dangTonTaiKichThuoc` | Hình thái tồn tại + kích thước / quy cách cơ bản để hình dung ra vật thể | *"tấm cắt chữ nhật 10x500x1000mm"*, *"trục ngang họng hút xả 50x40mm"*, *"can 20 lít"* |
| `congDung` | Hàng sinh ra để làm gì, dùng cho mục đích / hệ thống nào | *"cấp nước tòa nhà"*, *"tẩy rửa bề mặt kim loại"*, *"chống trượt sàn xưởng"*, *"làm đồ gá"* |
| `cachLamViec` | Nguyên lý vận hành, cơ chế tác động hoặc cách xử lý/gia công cốt lõi | *"ly tâm trục ngang"*, *"tác động điện một chiều 24V"*, *"ép đùn chưa gia cố"*, *"bằng tay"* |

### 2.2 Quy tắc Trần Bậc Mở Dần (`tranBacChoPhep`) — Chống nút thắt cổ chai

| Trạng thái (`trangThaiBanChat`) | Điều kiện kích hoạt | `tranBacChoPhep` | `choPhepTimUngVien` | Ý nghĩa điều phối sang `bo-di-bac.js` & `S6` |
|---|---|---|---|---|
| `RONG_CA_HAI_BAN_CHAT` | Nhắm mắt không thấy cả `chatLieu/dangTonTaiKichThuoc` lẫn `congDung/cachLamViec`, cũng không có `model` tra được | `0` | `false` | Duy nhất trường hợp chặn tìm từ khóa (`cauTruyVanCuaA = null`), hỏi `2` bản chất gốc |
| `DU_DINH_HUONG_2_4_SO` | Có ít nhất `1` bản chất sống còn định vị được Chương `2` số hoặc cụm Nhóm `4` số (ví dụ đã có hình thái+công dụng nhưng thiếu chất liệu, hoặc đã có tên máy/bộ phận nhưng thiếu máy chủ lắp riêng) | `2` hoặc `4` | **`true`** | **Không chặn ở Bước `0`!** Cho vào tìm cụm ứng viên ở trần bậc `2–4`, sinh câu hỏi chốt nhóm. Trần `2` và trần `4` đi cùng một đường trong `bo-di-bac.js`: vào bảng đấu bậc `4` với rổ phễu, dừng ở bậc `4`, không đi sâu `6 → 8` (chỉ trần `0` dừng trước bậc `4`) |
| `DU_MO_TA_CHUAN_HAI_QUAN` | Có đủ cả `2` bản chất sống còn (**Công dụng/cách làm việc** + **Chất liệu/dạng tồn tại**); `veDuocSanPham = true` khi đạt trọn `4` nét `bonNetHinhDung` | `8` | **`true`** | Cho đi thông `2 → 4 → 6 → 8` số; thiếu thông số thứ cấp (`W`, `CAS` tinh...) để tầng `6–8` hỏi; thiếu nét phụ `ECUS` thì nhắc nhẹ ở `goiYBoSungMoTaHaiQuan` |

---

### 2.3 Nét thứ năm: quy trình sản xuất, mức độ chế biến (ADR-0023)

[ADR-0023](../decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md) mục 1 và 2 nâng thước lên `5` nét. Bốn nét ở mục 2.1 giữ nguyên tên và nguyên cách chấm; `bonNetHinhDung` vẫn chỉ có bốn khóa đó.

| Nét (bảng trục `data/ban-chat/bang-truc.json`) | Tên ở Bước 0 (`tenBuoc0`) | Chặn Bước 0 |
|---|---|---|
| `chatLieu` | `chatLieu` | theo mục 2.2 |
| `dang` | `dangTonTaiKichThuoc` | theo mục 2.2 |
| `congDung` | `congDung` | theo mục 2.2 |
| `lamViec` | `cachLamViec` | theo mục 2.2 |
| `cheBien` | `quyTrinhSanXuatMucDoCheBien` | **không bao giờ** |

Quy tắc của nét thứ năm:

1. **Không chặn Bước 0.** Nó không tham gia tính `trangThaiBanChat`, `tranBacChoPhep`, `veDuocSanPham`, `choPhepTimUngVien`. Trần bậc `0 / 2 / 4 / 8` và "hai bản chất sống còn" ở mục 2.2 không đổi.
2. **Bước 0 chỉ ghi nhận, không hỏi.** Khi công tắc chế độ `HS_THE_BAN_CHAT` bật chế độ `net-thu-nam` (mặc định TẮT, đã khai ở `data/luat/bang-co.json`), đầu ra có thêm trường:

   ```ts
   netThuNam?: {
     ten: 'quyTrinhSanXuatMucDoCheBien';
     coChu: boolean;      // mô tả của khách có cụm chữ về nét này
     chanBuoc0: false;    // luôn false
     truc: Array<{ truc: string; cum: string[] }>; // ví dụ { truc: 'cheBien.baoQuan', cum: ['đông lạnh'] }
   };
   ```

   Tắt công tắc thì đầu ra giữ nguyên từng trường như trước khi có ADR-0023.
3. **Chỉ được hỏi ở bậc sổ tay có dùng.** Câu hỏi về nét thứ năm chỉ được sinh tại bậc (`4`, `6`, `8` số) mà sổ tay của nhóm đang xét có điều kiện trên trục `cheBien.*`; riêng bậc `4` số còn được hỏi khi chính tên nhóm nêu nét đó. Phép kiểm: `netDuocHoiTaiBac(the, 'cheBien', bac)` của `lib/ban-chat/the-ban-chat.js` ([khế ước S10](s10-bang-truc-va-the-ban-chat.md)). Ví dụ: nhóm `03.03` được hỏi ở bậc `4` số vì tên nhóm là cá đông lạnh; nhóm `44.07` chỉ được hỏi ở bậc `8` số; nhóm `85.17` không bao giờ hỏi.
4. `coChu: false` nghĩa là chưa thấy cụm chữ nhận ra được, không có nghĩa là hàng chưa qua chế biến (Luật `L6`).

Test: [`scripts/test-ban-chat-thong-bao-va-luat-dung.mjs`](../../scripts/test-ban-chat-thong-bao-va-luat-dung.mjs) mục 7.

---

## 3. Cấu trúc đầu ra bắt buộc `KetQuaCongBanChatB0`

```ts
type TrangThaiBanChatB0 =
  | 'RONG_CA_HAI_BAN_CHAT'
  | 'DU_DINH_HUONG_2_4_SO'
  | 'DU_MO_TA_CHUAN_HAI_QUAN';

interface BonNetHinhDung {
  chatLieu: boolean;
  dangTonTaiKichThuoc: boolean;
  congDung: boolean;
  cachLamViec: boolean;
}

interface CauHoiBanChatB0 {
  mucTieuBac: 0 | 2 | 4;
  questionVi: string;
  vaiTroNguoiTraLoi: 'KHACH_MUA' | 'NHA_CUNG_CAP' | 'CHUYEN_VIEN_XNK';
  hinhThucThuThap: 'CHON_1_CHAM' | 'CHUP_TEM_NHAN' | 'TAI_MSDS_CATALOG' | 'NHAP_THONG_SO_SO';
  canCuCau: string[]; // Danh sách idCau có thật trong data/luat-goc/
}

interface KetQuaCongBanChatB0 {
  trangThaiBanChat: TrangThaiBanChatB0;
  bonNetHinhDung: BonNetHinhDung;
  veDuocSanPham: boolean;                 // true khi đạt đủ 4 nét hình dung để Hải quan hài lòng
  tranBacChoPhep: 0 | 2 | 4 | 8;
  choPhepTimUngVien: boolean;             // Chỉ false khi tranBacChoPhep === 0; luôn true từ bậc 2 trở lên
  cauTruyVanCuaA: string | null;          // Chuỗi sạch tìm ứng viên; null duy nhất khi tranBacChoPhep === 0
  cauHoiMoCua4So: CauHoiBanChatB0[];      // Tối đa 2 câu khi trần 0/2/4 để chốt Nhóm 4 số
  goiYBoSungMoTaHaiQuan: string[];        // Nhắc nhẹ bổ sung nét còn thiếu cho tờ khai ECUS (S6), không chặn tra mã
}
```

### Bất biến bắt buộc
1. **Không lấy thông số bậc `6–8` số chặn bậc `2–4` số:** Ca *"động cơ điện một chiều 24V vỏ nhôm"* thiếu công suất `W` vẫn phải nhận `choPhepTimUngVien = true` và `tranBacChoPhep >= 4` để vào thẳng Nhóm `85.01`, sau đó bộ đi bậc `H4` mới hỏi `W` ở bước `4 → 6` số.
2. **Duy nhất `tranBacChoPhep === 0` mới đặt `choPhepTimUngVien = false` và `cauTruyVanCuaA = null`.**
3. **Không bao giờ tự chọn hay gợi mã HS 4/6/8 số** tại `danhGiaDuBanChatB0`.
