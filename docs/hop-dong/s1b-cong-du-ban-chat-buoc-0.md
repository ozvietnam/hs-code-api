# Hợp đồng Đơn vị S1b: Cổng Đủ Bản Chất Hàng Hóa ở Bước 0 (`cong-ban-chat-b0.js`)

Tài liệu này chốt khế ước kỹ thuật cho **S1b — Cổng chặn đề bài mơ hồ, sơ sài trước khi mở tìm kiếm từ khóa** tại `lib/tri-thuc/cong-ban-chat-b0.js`, đứng nối tiếp ngay sau `chuanHoaB0` của [`S1` (`dinh-danh-b0.js`)](s1-dinh-danh-thuc-chung-b0.md) theo quyết định [ADR-0016](../decisions/0016-cong-du-ban-chat-buoc-0-va-pheu-hop-nhat-loai-tru.md).

- **Bộ mẫu đối chứng:** [`mau/s1b-cong-du-ban-chat-buoc-0.json`](mau/s1b-cong-du-ban-chat-buoc-0.json) (gồm `8` ca thực chứng `s1b-01` đến `s1b-08`).
- **Cổng máy kiểm hợp đồng:** [`scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs`](../../scripts/kiem-hop-dong-s1b-cong-du-ban-chat.mjs).
- **Cờ bật dự kiến khi nối đường khách (mặc định TẮT theo Luật `L1`, `L8`):** `hs_cong_du_ban_chat_b0` (viết chữ thường vì chưa đăng ký vào `data/luat/bang-co.json`).

---

## 1. Tài sản hiện có PHẢI tái sử dụng (cấm viết lại song song)

Tầng thi công `lib/tri-thuc/cong-ban-chat-b0.js` tái sử dụng trực tiếp các bộ chuẩn hóa đang có:
1. `lib/tri-thuc/dinh-danh-b0.js` (`chuanHoaB0`, `TRANG_THAI_B0`) khi đã có trên `main`, hoặc tiếp nhận trực tiếp cấu trúc `KetQuaB0` đầu ra của `S1`.
2. `lib/attribute-frames.js` (`frameFor`, `doanChuong`) để đối chiếu khung thuộc tính bắt buộc theo chương.
3. `lib/identify.js` (`identify`, `docAnhNameplate`) và `lib/zh-specs.js` (`extractZhSpecs`) để tận dụng thông số đã trích được từ ảnh tem máy (`tepAnhTemMay`) và thông số tiếng Trung (`thongSoZh`).
4. `lib/xac-minh-nguon.js` (`khopModel`, `tuNguCanh`) để xác minh xem thông tin bù từ `model` đã đủ bản chất hay chưa.

---

## 2. Chữ ký hàm thuần túy & Quy tắc 4 Trục Bản Chất

```js
// Đặt tại lib/tri-thuc/cong-ban-chat-b0.js
// Hàm thuần túy: 0 gọi LLM, 0 gọi mạng, cùng đầu vào luôn trả cùng đầu ra, không làm biến đổi tham số đầu vào.
function danhGiaDuBanChatB0(dauVao) -> KetQuaCongBanChatB0
```

### 2.1 Bốn trục đánh giá bắt buộc (`TRUC_BAN_CHAT`)

| Mã trục | Tên trục | Dấu hiệu bị coi là MƠ HỒ (phải chặn tìm từ khóa nếu không có bằng chứng bù) | Bằng chứng bù hợp lệ để cho qua |
|---|---|---|---|
| `DANH_TU_BAN_CHAT` | Tên bản chất hàng hóa | Chỉ có từ chung chung phi bản chất (*"phụ kiện"*, *"phụ tùng"*, *"linh kiện"*, *"vật tư"*, *"thiết bị"*, *"hàng mẫu"*, *"linh kiện điện tử"*, *"đồ gia dụng"*, hoặc chữ Hán tương đương như `"配件"`, `"零件"`, `"耗材"`) mà không nêu vật thể cụ thể | Đã có `machineFunction` hoặc tên bản chất tiếng Việt cụ thể sau khi tra `model` / `thongSoZh` / `dinhDanhSan` |
| `CHAT_LIEU_CAU_THANH` | Chất liệu cấu thành | Gọi theo hình dạng hoặc công dụng chung mà biểu thuế chia chương theo chất liệu (*"tấm lót"*, *"tấm đệm"*, *"ống dẫn"*, *"thanh"*, *"hộp đựng"*, *"túi"*, *"vòng đệm/gioăng"*, *"dây đai"*, *"băng keo"*, *"lưới"*) nhưng không có chất liệu chính | Có `thuocTinh.material` hoặc từ khóa chất liệu rõ ràng trong mô tả sạch (*nhựa/POM/PVC/silicone/cao su/thép không gỉ/đồng/nhôm/giấy/vải...*) |
| `TINH_NANG_MAY_CHU` | Tính năng, nguyên lý & máy chủ lắp riêng | Mặt hàng máy móc hoặc bộ phận rời (*"bo mạch"*, *"mô-đun"*, *"cảm biến"*, *"khuôn"*, *"van"*, *"bơm"*, *"quạt"*, *"bộ điều khiển"*) thiếu cả cơ chế hoạt động lẫn máy chủ dùng riêng (trừ loại có mã công dụng chung độc lập như van đường ống thông thường đã nêu rõ cơ chế) | Có ít nhất `machineFunction` / `nguyenLyHoatDong` / máy chủ dùng riêng (`dungChoMay`) hoặc bằng chứng từ `tepAnhTemMay` / `thongSoZh` |
| `THANH_PHAN_HOA_CHAT` | Thành phần hóa chất & quy cách hỗn hợp | Tên gọi thương mại hoặc công dụng hóa học chung (*"chất tẩy rửa"*, *"dung môi pha sơn"*, *"chất kết dính"*, *"phụ gia"*, *"keo dán"*) thiếu `cas` + `tenHoaHoc` (với đơn chất) và thiếu thành phần/quy cách (với chế phẩm Chương `34`, `38`) | Có cặp `cas` + `tenHoaHoc` hoặc có thành phần chính + tỷ lệ/công dụng cụ thể |

---

## 3. Cấu trúc đầu ra bắt buộc `KetQuaCongBanChatB0`

```ts
type TrangThaiBanChatB0 = 'DU_BAN_CHAT' | 'MO_HO_CHAN_TIM_TU_KHOA';

type TrucBanChat =
  | 'DANH_TU_BAN_CHAT'
  | 'CHAT_LIEU_CAU_THANH'
  | 'TINH_NANG_MAY_CHU'
  | 'THANH_PHAN_HOA_CHAT';

interface CauHoiBanChatB0 {
  truc: TrucBanChat;
  questionVi: string;
  vaiTroNguoiTraLoi: 'KHACH_MUA' | 'NHA_CUNG_CAP' | 'CHUYEN_VIEN_XNK';
  hinhThucThuThap: 'CHON_1_CHAM' | 'CHUP_TEM_NHAN' | 'TAI_MSDS_CATALOG' | 'NHAP_THONG_SO_SO';
  canCuCau: string[]; // Danh sách idCau có thật trong data/luat-goc/ giải thích vì sao luật đòi trục này
}

interface KetQuaCongBanChatB0 {
  trangThaiBanChat: TrangThaiBanChatB0;
  choPhepTimTuKhoa: boolean;            // Bắt buộc false khi MO_HO_CHAN_TIM_TU_KHOA
  trucThieu: TrucBanChat[];             // Rỗng [] khi DU_BAN_CHAT; >= 1 phần tử khi bị chặn
  lyDoChanVi: string | null;            // Lý do rõ ràng bằng tiếng Việt khi bị chặn
  cauTruyVanCuaA: string | null;        // Chuỗi sạch cho phép mở tìm kiếm; BẮT BUỘC null khi choPhepTimTuKhoa=false
  cauHoiLamRoBanChat: CauHoiBanChatB0[]; // Tối đa 3 câu hỏi ưu tiên theo trục thiếu
}
```

### Quy tắc bất biến khi chặn và cho qua
1. Khi `trangThaiBanChat === 'MO_HO_CHAN_TIM_TU_KHOA'`:
   - `choPhepTimTuKhoa` **bắt buộc bằng `false`**.
   - `cauTruyVanCuaA` **bắt buộc bằng `null`** (ngăn tuyệt đối mọi lệnh gọi `timCau`, `searchCandidates`, `timTriThuc` phía sau chạy từ khóa mù).
   - `trucThieu` có ít nhất `1` trục trong `TRUC_BAN_CHAT` và `cauHoiLamRoBanChat` có ít nhất `1` câu hỏi kèm `vaiTroNguoiTraLoi`, `hinhThucThuThap` khớp `S5` và `canCuCau` có thật trong `data/luat-goc/`.
2. Khi `trangThaiBanChat === 'DU_BAN_CHAT'`:
   - `choPhepTimTuKhoa === true`, `trucThieu === []`, `lyDoChanVi === null`.
   - `cauTruyVanCuaA` là chuỗi bản chất tiếng Việt sạch (khác rỗng) sẵn sàng đi vào **Phễu Hợp Nhất `7` Kênh `0`-đồng** theo `ADR-0016`.
3. **Không bao giờ tự chọn hay gợi mã HS 4/6/8 số** tại `danhGiaDuBanChatB0`.
