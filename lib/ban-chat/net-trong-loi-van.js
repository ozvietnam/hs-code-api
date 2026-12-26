// lib/ban-chat/net-trong-loi-van.js — tìm các nét bản chất mà LỜI VĂN TÊN NHÓM (chữ luật, có dấu) tự nêu. Tất định, 0 LLM.
//
// Vì sao: nhiều sổ tay không có điều kiện vào nhóm mang tên dữ kiện (nhóm 03.03 chỉ hỏi tên loài cá), trong khi
// bản chất ở bậc 4 số nằm ngay trong tên nhóm: "Cá, đông lạnh, trừ phi-lê cá…". Mô-đun đọc đúng câu luật đó.
//
// An toàn: chỉ so trên nguyên văn tên nhóm của kho luật gốc (không phải chữ khách), trần 2.000 ký tự;
// khuôn là phép hoặc phẳng của các cụm cố định có dấu, không lượng từ lồng nhau. Kết quả luôn kèm đúng cụm đã khớp
// để người đọc tự kiểm bằng mắt.
//
// Giới hạn đã biết (soát tay toàn bộ 230 cụm ngày 24/12/2026):
//  - Ở các chương máy và dụng cụ (82, 84 đến 93) chữ chỉ sự chế biến trong tên nhóm thường tả VIỆC MÁY LÀM
//    ("máy làm khô", "máy công cụ để gia công kim loại", "thiết bị tái tạo âm thanh"), không tả món hàng.
//    Ở đó mô-đun bỏ các trục dễ nhầm; chấp nhận sót còn hơn ghi sai.
//  - Cụm một từ dễ trùng nghĩa khác đã bỏ hoặc kèm điều kiện đứng cạnh (khô dầu, bột thô, men tráng, khuôn đúc,
//    lông cứng, bánh xốp, thùng chứa, đã qua sử dụng).
//  - Mô-đun không hiểu câu phủ định hay câu loại trừ: "trừ phi-lê cá" vẫn ghi nét hình thái là nét nhóm dùng
//    để phân biệt (đúng), nhưng không nói hàng thuộc bên nào.
'use strict';

const TRAN_DAI = 2000;
const cum = (...ds) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${ds.join('|')})(?![\\p{L}\\p{N}])`, 'giu');

const KHUON = [
  ['cheBien.baoQuan', cum('tươi', 'ướp lạnh', 'đông lạnh', 'làm khô', 'sấy khô', '(?<!trọng lượng )khô(?! dầu)', 'hun khói', 'ướp muối',
    'ngâm nước muối', 'đã chế biến', 'chưa chế biến', 'chế biến', 'bảo quản', 'đã rang', 'chưa rang', 'làm chín', 'hấp chín', 'luộc chín',
    'lên men', 'tiệt trùng', 'thanh trùng', 'cô đặc')],
  ['cheBien.mucDoGiaCong', cum('tinh chế', 'tinh luyện', '(?<!bột )thô', 'chưa gia công', 'đã gia công', 'gia công', 'tẩy trắng', 'nhuộm', 'đã in',
    'mạ', '(?<!men )tráng', 'dát phủ', 'đã phủ', 'chưa phủ', 'được phủ', 'xay', 'xát', 'nghiền', 'bóc vỏ', 'lưu hóa', 'biến tính', 'hydro hóa',
    'chải thô', 'chải kỹ', 'đã xử lý', 'đã thuộc', 'ngâm tẩm', 'ép lớp', 'đã pha', 'pha thêm')],
  ['cheBien.phuongPhapCheTao', cum('cán nóng', 'cán nguội', 'kéo nguội', 'gia công nguội', 'dệt kim', 'dệt thoi', 'hoặc móc', 'không dệt',
    '(?<!khuôn )đúc', 'mức rèn', 'đã rèn', 'được rèn', 'được hàn', 'đã hàn', 'thủ công', 'thu được từ', 'chưng cất', 'chiết xuất', 'ép đùn')],
  ['cheBien.nguyenSinhTaiSinh', cum('phế liệu', 'mảnh vụn', 'phế thải', 'tái chế', 'tái sinh', 'đã qua sử dụng', 'đắp lại')],
  ['chatLieu.vatLieu', cum('bằng sắt', 'bằng thép', 'bằng gang', 'bằng nhựa', 'bằng plastic', 'bằng gỗ', 'bằng cao su', 'bằng giấy', 'bằng thủy tinh',
    'bằng thuỷ tinh', 'bằng gốm', 'bằng sứ', 'bằng kim loại', 'bằng nhôm', 'bằng đồng', 'bằng da', 'bằng vật liệu dệt', 'bằng đá', 'bằng xi măng',
    'từ sợi', 'từ bông', 'từ xơ', 'từ lông', 'tổng hợp', 'nhân tạo', 'tái tạo', 'tự nhiên', 'hợp kim', 'không hợp kim', 'không gỉ', 'kim loại quý')],
  ['chatLieu.thanhPhanHamLuong', cum('hàm lượng', 'có chứa', 'không chứa', '(?<!thùng )(?<!bể )(?<!bình )(?<!để )chứa', 'tỷ trọng', 'tỉ trọng',
    'nồng độ', 'tính theo trọng lượng', 'tính theo khối lượng', 'pha trộn', 'hỗn hợp', 'nguyên chất', 'tinh khiết')],
  ['dang.hinhThai', cum('ở dạng', 'dạng nguyên sinh', 'dạng bột', 'dạng hạt', 'dạng lỏng', 'dạng cuộn', 'dạng tấm', 'dạng thanh', 'dạng que',
    'dạng hình', 'dạng viên', 'dạng thỏi', 'dạng khối', 'nguyên con', 'phi-lê', 'cán phẳng', 'sống')],
  ['dang.kichThuoc', cum('chiều rộng', 'chiều dày', 'chiều dài', 'đường kính', '(?<!tính theo )trọng lượng', '(?<!tính theo )khối lượng',
    'dung tích', 'kích thước', 'độ dày')],
  ['dang.hoanChinhBoPhan', cum('chưa (?:được )?(?:lắp ghép|lắp ráp|ghép) với thiết bị', 'bộ phận', 'phụ kiện', 'phụ tùng', 'đã lắp ráp', 'chưa lắp ráp', 'tháo rời', 'chưa hoàn chỉnh', 'hoàn chỉnh')],
  ['dang.dongGoi', cum('đóng gói để bán lẻ', 'để bán lẻ', 'bán lẻ', 'đóng gói', 'theo liều lượng')],
  ['dang.tinhChatLyHoa', cum('chịu lửa', 'chịu nhiệt', 'độ nhớt', '(?<!lông )cứng', '(?<!bánh )xốp', 'đàn hồi')],
  ['dang.cauTao', cum('chưa (?:được )?cách điện', 'có cách điện', 'nhiều lớp', 'có ren', 'kèm theo', 'gắn với', 'có hoặc không có')],
  ['congDung.dungCho', cum('dùng cho', 'dùng để', 'dùng làm', 'dùng trong', '(?<!đã qua )sử dụng', 'chuyên dùng', 'thiết kế để', 'thích hợp',
    'làm thức ăn', 'ăn được', 'không ăn được', 'để gieo trồng', 'làm giống', 'phòng bệnh', 'chữa bệnh')],
  ['lamViec.nguonNangLuong', cum('hoạt động bằng điện', 'chạy điện', 'động cơ điện', 'động cơ đốt trong', 'dùng điện', 'không dùng điện',
    'có động cơ', 'tự hành', 'bằng tay')],
  ['lamViec.nguyenLy', cum('điều khiển số', 'tự động', 'laser', 'siêu âm', 'đốt cháy do nén', 'đánh lửa', 'piston', 'ly tâm', 'cảm ứng', 'kỹ thuật số')],
  ['lamViec.thongSoVanHanh', cum('công suất', 'điện áp', 'dung tích xi lanh', 'áp suất', 'tần số', 'lưu lượng')],
];

// Chương máy và dụng cụ: chữ chế biến, thành phần, hình thái trong tên nhóm tả việc máy làm.
const CHUONG_MAY = new Set(['82', '84', '85', '86', '87', '88', '89', '90', '91', '92', '93']);
const TRUC_BO_O_CHUONG_MAY = new Set(['cheBien.baoQuan', 'cheBien.mucDoGiaCong', 'cheBien.phuongPhapCheTao', 'chatLieu.thanhPhanHamLuong',
  'dang.hinhThai', 'dang.tinhChatLyHoa', 'dang.dongGoi']);
const CUM_VAT_LIEU_BO_O_CHUONG_MAY = new Set(['tái tạo', 'nhân tạo', 'tổng hợp', 'tự nhiên']);
// Trước chương 39, "bộ phận" là bộ phận của con vật, của cây — không phải bộ phận của một món hàng lắp ráp.
const CHUONG_DAU_CO_BO_PHAN_MAY = 39;

/**
 * @param {string} loiVan nguyên văn tên nhóm
 * @param {{chuong?: string}} [them] mã chương 2 số của nhóm, để áp các giới hạn theo chương
 * @returns {Array<{truc:string, cum:string[]}>} mỗi trục một dòng, kèm các cụm đã khớp (viết thường, không lặp)
 */
function timNetTrongLoiVan(loiVan, them = {}) {
  const s = String(loiVan == null ? '' : loiVan).slice(0, TRAN_DAI).normalize('NFC').toLowerCase();
  const chuong = /^\d{2}$/.test(String(them.chuong || '')) ? String(them.chuong) : null;
  const laChuongMay = chuong !== null && CHUONG_MAY.has(chuong);
  const kq = [];
  for (const [truc, re] of KHUON) {
    if (laChuongMay && TRUC_BO_O_CHUONG_MAY.has(truc)) continue;
    re.lastIndex = 0;
    let thay = [...new Set([...s.matchAll(re)].map((m) => m[0]))];
    if (laChuongMay && truc === 'chatLieu.vatLieu') thay = thay.filter((c) => !CUM_VAT_LIEU_BO_O_CHUONG_MAY.has(c));
    if (chuong !== null && Number(chuong) < CHUONG_DAU_CO_BO_PHAN_MAY && truc === 'dang.hoanChinhBoPhan') thay = thay.filter((c) => c !== 'bộ phận');
    if (thay.length) kq.push({ truc, cum: thay });
  }
  return kq;
}

// Cụm chỉ BÁO HIỆU rằng câu đang nói về một trục ("dùng cho", "hàm lượng", "chiều rộng") chứ không mang giá trị.
// Hai mô tả cùng có chữ "dùng cho" chưa chắc dùng cho cùng một việc, nên phép so "cùng mặt hàng" không tính các cụm này.
const CUM_DAU_HIEU = new Set(['dùng cho', 'dùng để', 'dùng làm', 'dùng trong', 'sử dụng', 'chuyên dùng', 'thiết kế để', 'thích hợp',
  'ở dạng', 'dạng hình', 'hàm lượng', 'có chứa', 'không chứa', 'chứa', 'tỷ trọng', 'tỉ trọng', 'nồng độ', 'tính theo trọng lượng',
  'tính theo khối lượng', 'chiều rộng', 'chiều dày', 'chiều dài', 'đường kính', 'trọng lượng', 'khối lượng', 'dung tích', 'kích thước',
  'độ dày', 'kèm theo', 'gắn với', 'có hoặc không có', 'công suất', 'điện áp', 'dung tích xi lanh', 'áp suất', 'tần số', 'lưu lượng',
  'chế biến', 'bảo quản', 'gia công', 'thu được từ', 'đóng gói', 'độ nhớt',
  // nhiều cách viết cho cùng một điều ("chưa cách điện", "chưa được cách điện"): so theo chữ thì báo khác nhầm
  'chưa cách điện', 'chưa được cách điện', 'có cách điện', 'chưa lắp ghép với thiết bị', 'chưa được lắp ghép với thiết bị',
  'chưa lắp ráp với thiết bị', 'chưa được lắp ráp với thiết bị', 'chưa ghép với thiết bị', 'chưa được ghép với thiết bị']);

/** Như timNetTrongLoiVan nhưng chỉ giữ cụm mang GIÁ TRỊ (bỏ cụm báo hiệu). Dùng cho phép so hai mô tả. */
function timGiaTriTrenTruc(vanBan, them = {}) {
  const ra = [];
  for (const g of timNetTrongLoiVan(vanBan, them)) {
    const cum = g.cum.filter((c) => !CUM_DAU_HIEU.has(c));
    if (cum.length) ra.push({ truc: g.truc, cum });
  }
  return ra;
}

module.exports = { timNetTrongLoiVan, timGiaTriTrenTruc, CUM_DAU_HIEU };
