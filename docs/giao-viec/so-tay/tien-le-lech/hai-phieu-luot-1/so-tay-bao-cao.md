# Hai phiếu đọc thông báo nửa đúc theo điều kiện sổ tay

Hai phiếu độc lập: `gemma4:31b` và `qwen4:35b-a3b` (mô hình chạy tại chỗ, không tốn phí). Phép so tất định, 0 LLM.
Một điều kiện chỉ được nhận là thoả hoặc trái khi cả hai phiếu cùng nhãn và mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo.

Đầu vào: thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực, thuộc nửa dùng để đúc, còn hiệu lực, của 5 nhóm thử 3004, 2106, 3926, 8517, 3824. Đã loại 70 thông báo nửa thử (chỉ để đo, không để đúc) và 2 thông báo đã bị thay thế.

Thông báo: 90. Điều kiện trên đường tới mã kết luận: 396.

| Kết luận theo thông báo | Số thông báo |
|---|---|
| Chữ thông báo nói ngược ít nhất một điều kiện sổ tay (`LECH_SO_TAY`) | 1 |
| Một trong hai phiếu đọc thấy điều ngược sổ tay, phiếu kia không; chưa kết luận, người đọc trước (`MOT_PHIEU_NOI_TRAI`) | 21 |
| Mọi điều kiện đều được chữ thông báo xác nhận (`KHOP_DU`) | 37 |
| Có điều kiện được xác nhận, phần còn lại thông báo không nêu (`KHOP_MOT_PHAN`) | 10 |
| Thông báo không nêu điều kiện nào (`KHONG_NEU`) | 1 |
| Hai phiếu còn lệch nhau, chưa kết luận (`CHUA_KET_LUAN`) | 20 |
| Thiếu một trong hai phiếu (`THIEU_PHIEU`) | 0 |

| Theo điều kiện | Thoả | Trái | Không nêu | Hai phiếu lệch |
|---|---|---|---|---|
| Cả 396 điều kiện | 242 | 1 | 55 | 98 |
| Bậc 4 số | 125 | 1 | 46 | 95 |
| Bậc 6 số | 36 | 0 | 3 | 0 |
| Bậc 8 số | 81 | 0 | 6 | 3 |

Trong 242 điều kiện thoả: 165 có chứng lấy từ phần mô tả hàng, 77 có chứng chỉ là câu kết luận của chính thông báo (chứng yếu, chỉ lặp lại kết luận).

Lý do hai phiếu lệch: `HAI_PHIEU_KHAC_NHAN` 97, `TRICH_KHONG_NGUYEN_VAN` 1.

Trong các chỗ hai phiếu khác nhãn: 30 chỗ có một phiếu đọc thấy điều ngược sổ tay, 67 chỗ chỉ là một phiếu thấy thoả còn phiếu kia nói thông báo không nêu (không thể dẫn tới lệch sổ tay).

| Nhóm | Lệch sổ tay | Một phiếu nói trái | Khớp đủ | Khớp một phần | Không nêu | Chưa kết luận | Thiếu phiếu |
|---|---|---|---|---|---|---|---|
| 2106 | 0 | 18 | 0 | 1 | 0 | 4 | 0 |
| 3004 | 0 | 0 | 17 | 2 | 0 | 0 | 0 |
| 3824 | 1 | 3 | 7 | 2 | 0 | 4 | 0 |
| 3926 | 0 | 0 | 3 | 3 | 0 | 11 | 0 |
| 8517 | 0 | 0 | 10 | 2 | 1 | 1 | 0 |

## Thông báo có chữ nói ngược điều kiện sổ tay (việc cho người soát sổ tay)

### 20104/TB-CHQ (2025-08-19), mã kết luận 38249999, sổ tay nhóm 3824

- Điều kiện `3824#4.0` (bậc 4 số): sổ tay đòi mệnh đề sau phải SAI, hai phiếu cùng đọc thấy điều ngược lại. Mệnh đề: Hàng thuộc trường hợp: la nguyen to hoac hop chat xac dinh hoa hoc rieng biet
  - Phiếu 1 trích: "Hợp chất ferit dùng sản xuất nam châm"
  - Phiếu 2 trích: "Hợp chất ferit dùng sản xuất nam châm (chưa được từ hóa), dạng viên"

## Thông báo có một phiếu đọc thấy điều ngược sổ tay (người soát đọc trước)

Chưa phải kết luận lệch: hai phiếu không thống nhất nên máy không nhận. Mỗi dòng ghi nhãn và câu trích của từng phiếu để người soát đọc nhanh.

- **2194/TB-TCHQ** (2023-05-10), mã kết luận 21069041, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "100% chiết xuất nấm men (CAS Number: 84604-16-0)"
- **2196/TB-TCHQ** (2023-05-10), mã kết luận 21069041, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Chất chiết nấm men tự phân, dạng bột mịn màu be nhạt"
- **731/TB-TCHQ** (2023-02-21), mã kết luận 21069071, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "gelatin (từ cá)"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Thực phẩm bảo vệ sức khỏe Pharmaton Energy - Thành phần, cấu tạo, công thức hóa học: Mỗi viên nén bao phim chứa: Thành phần chính: Magnesi"
    - Phiếu 2: ngược sổ tay, trích "cần bổ sung vitamin và khoáng chất"
- **2710/TB-TCHQ** (2024-06-12), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Thực phẩm bảo vệ sức khỏe (food supplements) khác; hỗn hợp vi chất để bổ sung vào thực phẩm"
    - Phiếu 2: ngược sổ tay, trích "phân nhóm "- - Thực phẩm bảo vệ sức khỏe (food supplements) khác"
- **3969/TB-TCHQ** (2024-08-20), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Thành phần: cho 1 viên nang mềm. Omega-3 từ dầu cá 450 mg"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Nhà sản xuất: thuộc nhóm 21.06 “Các chế phẩm thực phẩm chưa được chi tiết hoặc ghi ở nơi khác.”"
    - Phiếu 2: ngược sổ tay, trích "phân nhóm "- - Thực phẩm bảo vệ sức khỏe (food supplements) khác"
- **4788/TB-TCHQ** (2024-10-04), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: khớp sổ tay, trích "Thành phần cho 2 viên nang mềm: Dầu hoa anh thảo... Chiết xuất rễ maca... chiết xuất nhân sâm... chiết xuất trinh nữ Châu Âu... Vitamin E"
    - Phiếu 2: ngược sổ tay, trích "Dầu hoa anh thảo (chứa gamma-linolenic acid (GLA): 110 mg) 1000 mg"
- **6158/TB-TCHQ** (2024-12-09), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Dầu cá: 1000mg"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "bổ sung Omega 3 (DHA+EPA) và một số vitamin, hỗ trợ giảm mỡ máu, tốt cho tim mạch, não bộ và thị lực."
    - Phiếu 2: ngược sổ tay, trích "Thực phẩm bảo vệ sức khoẻ Omega 3 SUPRA KAPSELN"
- **119/TB-CHQ** (2025-03-13), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Thực phẩm bảo vệ sức khỏe DRLIFE ULTRA BRAIN"
    - Phiếu 2: ngược sổ tay, trích "Thực phẩm bảo vệ sức khỏe DRLIFE ULTRA BRAIN"
- **509/TB-TCHQ** (2025-02-05), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Tổng probiotics ... 141 mg (5 x 10□ CFU) Fructooligosaccharides (FOS): 88 mg"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Bổ sung lợi khuẩn cho cơ thể."
    - Phiếu 2: ngược sổ tay, trích "Công dụng theo thiết kế: Bổ sung lợi khuẩn cho cơ thể"
- **512/TB-TCHQ** (2025-02-05), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: khớp sổ tay, trích "Thành phần, cấu tạo, công thức hóa học: Trong 1 viên nang cứng: * Tổng số probiotic"
    - Phiếu 2: ngược sổ tay, trích "Phụ liệu: chất độn (Tinh bột khoai tây); vỏ nang thực vật"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Công dụng: Bổ sung lợi khuẩn cho cơ thể, hỗ trợ duy trì hệ vi sinh đường ruột."
    - Phiếu 2: ngược sổ tay, trích "Tên thương mại: Thực phẩm bảo vệ sức khỏe Optibac For Those On Antibiotics"
- **513/TB-TCHQ** (2025-02-05), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Tổng số probiotic (Lactobacillus paracasei F-19®, Lactobacillus reuteri RC-14®"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Công dụng: Bổ sung lợi khuẩn cho cơ thể."
    - Phiếu 2: ngược sổ tay, trích "Tên thương mại: Thực phẩm bảo vệ sức khỏe Optibac For Women"
- **514/TB-TCHQ** (2025-02-05), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Tổng số probiotics (Lactobacillus rhamnosus HN001, Lactobacillus acidophilus La-14®"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Bổ sung lợi khuẩn cho cơ thể, hỗ trợ duy trì hệ vi sinh đường ruột."
    - Phiếu 2: ngược sổ tay, trích "phân nhóm “- - Thực phẩm bảo vệ sức khỏe (food supplements) khác"
- **516/TB-TCHQ** (2025-02-05), mã kết luận 21069072, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: khớp sổ tay, trích "Thành phần, cấu tạo, công thức hóa học: + Tổng số probiotic 3 x 109 CFU"
    - Phiếu 2: ngược sổ tay, trích "Bifidobacterium breve, Lactobacillus rhamnosus, Lactobacillus rhamnosus"
  - `2106#4.3` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the
    - Phiếu 1: khớp sổ tay, trích "Thực phẩm bảo vệ sức khỏe Optibac Babies & Children."
    - Phiếu 2: ngược sổ tay, trích "Tên thương mại: Thực phẩm bảo vệ sức khỏe Optibac Babies & Children"
- **2708/TB-TCHQ** (2023-06-01), mã kết luận 21069098, sổ tay nhóm 2106:
  - `2106#4.1` (sổ tay đòi mệnh đề đúng): Hàng thuộc trường hợp: dung lam thuc an cho nguoi hoac che bien do uong thuc pham
    - Phiếu 1: khớp sổ tay, trích "Dùng làm nguyên liệu thô để tạo hương cho các sản phẩm thực phẩm."
    - Phiếu 2: ngược sổ tay, trích "Dùng để tạo hương cho các sản phẩm thực phẩm"
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Hỗn hợp bao gồm: - Chất tạo hương: hương giống tự nhiên; hương tự nhiên"
- **5655/TB-TCHQ** (2023-11-02), mã kết luận 21069098, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Đường 35 - 40% Tapioca maltodextrin 34 - 39% Starch sodium octenyl succinate 16 - 21%"
- **3811/TB-TCHQ** (2024-08-09), mã kết luận 21069098, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: khớp sổ tay, trích "Thành phần Hàm lượng Maltodextrin (khoai mì, khoai tây) 46 - 51% Lactose 33 - 38%"
    - Phiếu 2: ngược sổ tay, trích "Maltodextrin (khoai mì, khoai tây) 46 - 51% Lactose 33 - 38%"
- **2905/TB-TCHQ** (2023-06-12), mã kết luận 21069099, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "≥70% chất xơ (cơ bản khô), chất đạm ≤20%, độ ẩm ≤8%"
- **638/TB-TCHQ** (2025-02-12), mã kết luận 21069099, sổ tay nhóm 2106:
  - `2106#4.2` (sổ tay đòi mệnh đề đúng): Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 %
    - Phiếu 1: khớp sổ tay, trích "Protein đậu phân lập; maltodextrin; hương vani tự nhiên; bột protein gạo; bột tảo xoắn sprirulina; bột tảo lục chlorella"
    - Phiếu 2: ngược sổ tay, trích "Protein đậu phân lập; maltodextrin; hương vani tự nhiên; bột protein gạo"
- **4977/TB-TCHQ** (2023-09-26), mã kết luận 38249970, sổ tay nhóm 3824:
  - `3824#4.1` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: hon hop hoa chat voi thuc pham co gia tri dinh duong dung che bien thuc pham
    - Phiếu 1: ngược sổ tay, trích "Hỗn hợp hợp chất phosphat tiêu chuẩn thực phẩm: Chất tạo phức kim loại... maltodextrin"
    - Phiếu 2: khớp sổ tay, trích "chẳng hạn như xúc xích, giăm bông, hàm lượng khuyên dùng ~ <5g/kg"
- **4746/TB-TCHQ** (2024-10-02), mã kết luận 38249970, sổ tay nhóm 3824:
  - `3824#4.1` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: hon hop hoa chat voi thuc pham co gia tri dinh duong dung che bien thuc pham
    - Phiếu 1: thông báo không nêu
    - Phiếu 2: ngược sổ tay, trích "Hàm lượng tính trên trọng lượng: Maltitol: ≥ 50%, Sorbitol: ≤ 8%, Nước: ≤ 25%"
- **170/TB-TCHQ** (2024-01-11), mã kết luận 38249999, sổ tay nhóm 3824:
  - `3824#4.0` (sổ tay đòi mệnh đề sai): Hàng thuộc trường hợp: la nguyen to hoac hop chat xac dinh hoa hoc rieng biet
    - Phiếu 1: khớp sổ tay, trích "Thành phần, cấu tạo, công thức hóa học, hàm lượng tính trên trọng lượng: Tên chất Số CAS Hàm lượng % Nước 7732-18-5 90-99"
    - Phiếu 2: ngược sổ tay, trích "chưa được chi tiết hoặc ghi ở nơi khác"

## Thông báo khớp đủ mọi điều kiện (ứng viên ca mẫu của sổ tay)

Thông báo vẫn là văn bản cá biệt: ca mẫu chỉ để dò sổ tay, không bao giờ là điều kiện đóng.

- Nhóm 2106 (0): chưa có
- Nhóm 3004 (17): 3904/TB-TCHQ → 30043290; 4099/TB-TCHQ → 30049089; 4100/TB-TCHQ → 30049089; 6063/TB-CHQ → 30049089; 5758/TB-TCHQ → 30049099; 587/TB-TCHQ → 30049099; 1107/TB-TCHQ → 30049099; 1715/TB-TCHQ → 30049099; 1800/TB-TCHQ → 30049099; 1802/TB-TCHQ → 30049099; 4945/TB-TCHQ → 30049099; 5750/TB-TCHQ → 30049099; 191/TB-TCHQ → 30049099; 4215/TB-TCHQ → 30049099; 5284/TB-TCHQ → 30049099; 5285/TB-TCHQ → 30049099; 6101/TB-TCHQ → 30049099
- Nhóm 3824 (7): 1293/TB-TCHQ → 38249999; 1294/TB-TCHQ → 38249999; 171/TB-TCHQ → 38249999; 173/TB-TCHQ → 38249999; 210/TB-TCHQ → 38249999; 211/TB-TCHQ → 38249999; 4614/TB-TCHQ → 38249999
- Nhóm 3926 (3): 101/TB-TCHQ → 39269099; 352/TB-CHQ → 39269099; 8601/TB-CHQ → 39269099
- Nhóm 8517 (10): 3668/TB-TCHQ → 85176259; 4090/TB-TCHQ → 85176259; 6441/TB-TCHQ → 85176259; 6443/TB-TCHQ → 85176259; 4032/TB-TCHQ → 85176269; 49/TB-TCHQ → 85176299; 51/TB-TCHQ → 85176299; 4707/TB-TCHQ → 85177921; 5876/TB-TCHQ → 85177921; 3246/TB-TCHQ → 85177999

## Điều kiện hai phiếu hay lệch nhau hoặc bị thông báo nói ngược

Chỉ nêu điều kiện có ít nhất một lần trái hoặc ít nhất hai lần lệch phiếu. Điều kiện lệch phiếu nhiều lần thường là điều kiện viết khó đọc, nên xem lại câu chữ trong sổ tay trước khi kết luận gì về thông báo.

| Điều kiện | Nhóm | Bậc | Sổ tay đòi mệnh đề | Thoả | Trái | Không nêu | Lệch phiếu | Mệnh đề |
|---|---|---|---|---|---|---|---|---|
| `3824#4.0` | 3824 | 4 | sai | 11 | 1 | 1 | 4 | Hàng thuộc trường hợp: la nguyen to hoac hop chat xac dinh hoa hoc rieng biet |
| `2106#4.2` | 2106 | 4 | đúng | 0 | 0 | 6 | 17 | Hàng thoả điều kiện: ty le xuc xich thit con trung ca giap xac than mem khoi luong <= 20 % |
| `2106#4.3` | 2106 | 4 | sai | 5 | 0 | 4 | 14 | Hàng thuộc trường hợp: thuc pham bao ve suc khoe du hoat chat dieu tri phong benh cu the |
| `2106#4.4` | 2106 | 4 | sai | 6 | 0 | 4 | 13 | Hàng thuộc trường hợp: che pham san xuat do uong dua tren chat thom |
| `2106#4.0` | 2106 | 4 | đúng | 10 | 0 | 3 | 10 | Hàng thuộc trường hợp: chua thuoc nhom khac trong danh muc |
| `3926#4.1` | 3926 | 4 | sai | 3 | 0 | 6 | 8 | Hàng thuộc trường hợp: la mat hang det phan XI |
| `3926#4.2` | 3926 | 4 | sai | 3 | 0 | 7 | 7 | Hàng thuộc trường hợp: la mat hang phan XVI hoac phu tung phuong tien phan XVII hoac chuong 90 |
| `3926#4.3` | 3926 | 4 | sai | 3 | 0 | 7 | 7 | Hàng thuộc trường hợp: la mat hang chuong 94 95 96 |
| `2106#4.1` | 2106 | 4 | đúng | 15 | 0 | 2 | 6 | Hàng thuộc trường hợp: dung lam thuc an cho nguoi hoac che bien do uong thuc pham |
| `3926#4.4` | 3926 | 4 | sai | 10 | 0 | 3 | 4 | Hàng thuộc trường hợp: la vat dung gia dinh thung rac |
| `3824#4.1` | 3824 | 4 | sai | 12 | 0 | 1 | 4 | Hàng thuộc trường hợp: hon hop hoa chat voi thuc pham co gia tri dinh duong dung che bien thuc pham |
| `38249999#8.0` | 3824 | 8 | đúng | 10 | 0 | 2 | 2 | Hàng thuộc dòng "Loại khác", tức không thuộc dòng cụ thể nào cùng cấp. Sản phẩm/chế phẩm hóa học khác của nhóm không thuộc các dòng trên |
