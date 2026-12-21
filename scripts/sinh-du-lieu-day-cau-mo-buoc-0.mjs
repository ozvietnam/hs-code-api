// scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs — Sinh bộ dữ liệu huấn luyện tất định cho câu mở Bước 0 hoiMoBuoc0 (#3099).
// Không gọi mạng, không dùng dữ liệu khách hàng thật, chỉ đọc tiền lệ nửa DUC, khử trùng cụm theo nguonId/Jaccard, kiểm lọt 0 với 1.815 ca.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { khongDau, xayChiMucBoThu3099, kiemBanGhiLotBoThu } from './kiem-lot-bo-thu-3099.mjs';
import {
  kiemTraDuongDanRaAnToan,
  docPhienBanDuLieu,
  chonPhanTheoBam,
  sha256Hex,
} from './sinh-du-lieu-day-nhan-dang-nhom.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const { nuaCuaSo, lyDoBanGhiHong, chuanSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { hieuHangBuoc0 } = require('../lib/tri-thuc/buoc-0-hieu-hang');
const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0');
const { KHOA_HOI_MO_BUOC_0, NGUON_HOI_MO_BUOC_0, laMoDauKhongNghia } = require('../lib/tri-thuc/ghep-chuoi');
const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi');

const VAI_TRO_HOP_LE_MO = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_HOP_LE_MO = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'NHAP_THONG_SO_SO', 'TAI_MSDS_CATALOG']);

// Pha trộn lời mở đầu Phương án B (<3 từ có nghĩa), tách biệt ngữ cảnh chung và linh kiện/công nghiệp
const MO_DAU_CHUNG = [
  'Hàng mẫu',
  'Sản phẩm mới',
  'Mặt hàng mới',
  'Hàng hóa nhập khẩu',
  'Sản phẩm chưa rõ chất liệu và công dụng',
];

const MO_DAU_CONG_NGHIEP = [
  ...MO_DAU_CHUNG,
  'Linh kiện',
  'Phụ tùng',
  'Vật tư công nghiệp',
];

const uBoundary = (inner) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${inner})(?![\\p{L}\\p{N}])`, 'iu');

const RE_LOI_CHUA_TACH = /(?:chưa tách được mô tả|không có (?:data|dữ liệu|thông tin) mô tả|hàng hóa theo thông báo)/iu;
const RE_TIEN_TO_THU_TUC = /^(?:theo hồ sơ(?:\s+đề nghị)?\s+xác định trước mã số[^:\n]{0,80}:\s*|thông tin mặt hàng như sau\s*:\s*|\d+\.\s*tóm tắt mô tả(?:\s+hàng hóa)?[^:\n]{0,80}:\s*|tóm tắt mô tả(?:\s+hàng hóa)?[^:\n]{0,80}:\s*|tờ khai hải quan\s*:\s*|[-–—]\s*thành phần,?\s*cấu tạo\s*:\s*|[-–—]\s*công dụng\s*:\s*)/iu;
const RE_MO_DAU_THU_TUC_HOAC_CUT = /^(?:theo hồ(?:\s|$)|theo hồ sơ|\d+\.\s*tóm tắt|thông tin mặt hàng|hàng hóa theo thông báo|tờ khai hải quan)/iu;
const RE_DUOI_CUT = /(?<![\p{L}\p{N}])(?:gồm(?:\s+có)?|như\s+sau|cấu\s+tạo\s+gồm|bằng|gắn|dùng\s+cho|của|từ|với|theo|hoặc|và|là)$/iu;
const RE_DUOI_CUT_MO_AM = /(?<![\p{L}\p{N}])(?:gồm(?:\s+có)?|như\s+sau|cấu\s+tạo\s+gồm|bằng|gắn|dùng\s+cho|của|từ|với|theo|hoặc|và|là|cho|bảo|làm|dùng|có|không|để|về|trên|dưới|trong|ngoài|đã|chưa|tự|bịt|đánh|ra|vào|vệ|bao|ngâm|tái|hợp|đồng|tinh|xi|phù|thích|tăng|loại|khác|lắp|đóng|mở|cố|định|phụ)$/iu;
const RE_DAU_PHU_THUOC_MO_AM = /^(?:của|từ(?!\s+điển)|bằng|với|theo|để|cho|được|đã|chưa|không|có|dạng|loại|hình\s+(?:tròn|vuông|chữ\s*nhật|tam\s*giác|vương\s*miện|lục\s*giác|thang|ống)|kiểu|(?:bộ\s*phận|phụ\s*tùng|linh\s*kiện|sản\s*phẩm)(?!\s*$)(?!\s+(?:mới|chưa\s+rõ))|phù\s*hợp|thích\s*hợp|tăng\s*cường|hoạt\s*động|sử\s*dụng|dùng|trừ|kể\s*cả|bao\s*gồm|gồm|các|những|khối\s*lượng|trọng\s*lượng|công\s*suất|hàm\s*lượng|dung\s*tích|kích\s*thước|tốc\s*độ|điện\s*áp|tần\s*số|nhiệt\s*độ|chiều|đường\s*kính|dệt\s*kim|điều\s*khiển|ở|thu|làm|đóng|định\s*lượng|hàn|hợp\s*chất)(?![\p{L}\p{N}])/iu;

const RE_HAS_HS_AM = uBoundary('(?:nhóm|phân\\s*nhóm|chương|mục)\\s*\\d|\\d{2,4}\\.\\d{2}(?:\\.\\d{2})?|\\d{4,8}');
const RE_MAT_BROAD_AM = uBoundary(
  'nhựa|cao\\s*su|thép|inox|sắt|gang|đồng|nhôm|kẽm|chì|thiếc|niken|titan|kim\\s*loại|hợp\\s*kim|gỗ|ván|cây|tre|nứa|giấy|carton|bìa|vải|bông|len|lụa|sợi|da|thủy\\s*tinh|pha\\s*lê|gốm|sứ|đá|xi\\s*măng|cát|đất\\s*sét|xenlophan|vật\\s*liệu|chất\\s*dẻo|bitum|sáp|dầu|mỡ|axit|acid|muối|nước|bột\\s*giấy|tinh\\s*thể|kính|plastic|poly[a-z0-9]{0,24}|copolymer|silicone|acrylic|nylon|metal|steel|iron|copper|brass|aluminum|aluminium|rubber|wood|glass|ceramic|paper|leather|fabric|cotton|polyester|epoxy|graphite|than\\s*chì|cao\\s*lanh|thạch\\s*anh|amiăng|mica|bê\\s*tông|vàng|bạc|platin|bạch\\s*kim|protein|lá\\s*kim|rơm\\s*rạ|xơ|tơ|carbon|cacbon|silicon|phospho|monofilament|abaca|lông|gốm\\s*kim\\s*loại|lie|crếp|rss|nitroxenlulo|amiang|fomica|phíp|bakelit|than\\s*gáo|kim\\s*cương|ngọc\\s*bích|đá\\s*quý|dệt\\s*(?:may|kim|thoi)|phoi|phôi|vảy\\s*cán|gạch|ngói|sổ\\s*đăng\\s*ký|xenlulo|melamin|song\\s*mây|aramit|viscose|rayon|thực\\s*vật|đậu\\s*tương|cam\\s*thảo|hoa\\s*bia|cọ\\s*sago|gan\\s*động\\s*vật|cá\\s*ngừ|cam\\s*quýt|thóc\\s*gạo|sắn|dừa|mầm\\s*ngô|natri|kali|canxi|magie|clorua|sunfat|sulphat|nitrat|cacbonat|carbonat|silic|este|tinh\\s*bột|đường',
);
const RE_USE_BROAD_AM = uBoundary(
  'dùng\\s*(?:để|cho|làm|trong)|sử\\s*dụng|phục\\s*vụ|chuyên\\s*dùng|để\\s+(?:làm|đúc|đắp|ghép|buộc|đóng|vẽ|tạo|chứa|đựng|giữ|bọc|bảo\\s*vệ|cắt|khoan|hàn|nướng|sưởi|lọc|bơm|nén|hút|đo|chống|bắt|phóng|phát|nhân\\s*giống|chở|kéo|nâng|mang|gieo\\s*trồng)|làm\\s+[\\p{L}]{2,20}|vệ\\s*sinh|nhiên\\s*liệu|cốt\\s*bê\\s*tông|chuyển\\s*nhiệt|dán\\s*tường|vàng\\s*mã|điện\\s*tâm\\s*đồ|thuốc\\s*(?:lá|thú\\s*y|trừ|nhuộm)|bảo\\s*vệ|chiếu\\s*sáng|tẩy\\s*rửa|bôi\\s*trơn|đóng\\s*gói|cách\\s*nhiệt|cách\\s*điện|bịt\\s*kín|bịt\\s*nút|lọc|bơm|nén|hút|đo|cắt|khoan|hàn|nướng|sưởi|giặt|sấy|in|vận\\s*tải|chở\\s*(?:hàng|người)|lắp\\s*(?:cho|trên|trong)|sản\\s*xuất|chế\\s*biến|nấu|đựng|chứa|giữ|tránh\\s*thai|chắn\\s*ánh\\s*sáng|lấy\\s*dấu|tắm|cầu\\s*nguyện|đánh\\s*lửa|khử\\s*mùi|điều\\s*chỉnh|trang\\s*trí|an\\s*toàn|xịt\\s*tóc|đánh\\s*cá|nhạc\\s*cụ|câu\\s*cá|thể\\s*thao|bowling|cảnh\\s*sát|văn\\s*phòng|gia\\s*dụng|công\\s*nghiệp|điện\\s*ảnh|điện\\s*thoại|viễn\\s*thông|tàu\\s*thủy|khai\\s*thác\\s*mỏ|ô\\s*tô|xe\\s*đạp|yên\\s*cương|y\\s*tế|phẫu\\s*thuật|nội\\s*thất|xây\\s*dựng|truyền\\s*hình|vô\\s*tuyến|phát\\s*sóng|máy\\s*nghiền|bật\\s*lửa|bảo\\s*quản|giải\\s*phẫu|thí\\s*nghiệm|đánh\\s*dấu|tạo\\s*vân|đổi\\s*tiền|mực\\s*dấu|sàn\\s*khảm|chịu\\s*áp\\s*lực|cần\\s*trục|máy\\s*rèn|máy\\s*đúc|máy\\s*thanh\\s*toán|ống\\s*nhòm|ống\\s*xì|ống\\s*huỳnh\\s*quang|ống\\s*camera|ống\\s*phát|khối\\s*phổ\\s*kế|rơ\\s*le|cuộn\\s*cảm|tụ\\s*(?:giấy|gốm)|bút\\s*(?:chì|phớt)|giá\\s*đỡ|khung\\s*giá|khung\\s*ray|khung\\s*ô|ống\\s*xả|giảm\\s*thanh|thùng\\s*xe|túi\\s*khí|thanh\\s*chống|tấm\\s*hướng|nắp\\s*cống|bao\\s*ngón|lưới\\s*bao|đồng\\s*hồ|chỉ\\s*huy|múa|đồ\\s*chơi|trò\\s*chơi|hái\\s*bông|vẽ|viết|trang\\s*điểm|ruột\\s*chì|thiết\\s*bị\\s*ghi|rãnh\\s*tiếng|cơ\\s*điện',
);
const RE_GIA_CONG_AM = uBoundary(
  '(?:đã|được|chưa|không|còn|có|hóa|ngâm|tái|chế|tinh|lưu|tráng|phủ|mạ|sấy|nướng|nung|luộc|rang|xay|nghiền|cán|kéo|rèn|đúc|dập|ép|hàn|sơn|nhuộm|tẩy|cắt|bào|chà|đánh|giặt|làm|rập|đục|chải|pha|trộn|lắp|dát|ghép|xếp|chiết|cô\\s*đặc|thiêu\\s*kết|bóc|uốn|xe|bện|dệt|móc|đan|luyện|chưng\\s*cất|xử\\s*lý|điều\\s*chế|tổng\\s*hợp|biến\\s*tính|tăng\\s*cường)?\\s*(?:làm\\s*(?:chun|nhăn|khô|cứng|mát|sạch|kín|mỏng|dày)|rập\\s*nổi|đục\\s*lỗ|tráng\\s*(?:cao\\s*su|thiếc|men|nhựa|kẽm|bạc|vàng|phủ)|mạ\\s*(?:vàng|bạc|kẽm|thiếc|crom|niken)|dát\\s*phủ|pha\\s*trộn|ngâm\\s*tẩm|tái\\s*(?:sinh|chế|este)|tẩy\\s*trắng|chải\\s*(?:thô|kỹ)|chưa\\s*gia\\s*công|đã\\s*gia\\s*công|gia\\s*công|hóa\\s*dẻo|tinh\\s*chế|tinh\\s*luyện|lưu\\s*hóa|lắp\\s*ráp|dệt\\s*(?:kim|thoi|vân)|không\\s*dệt|cán\\s*(?:nóng|nguội)|ép\\s*đùn|thiêu\\s*kết|bảo\\s*quản|làm\\s*khô|xử\\s*lý|điều\\s*chế|chiết|chưng\\s*cất|cô\\s*đặc|tổng\\s*hợp|biến\\s*tính|tăng\\s*cường|đánh\\s*bóng|bào|chà\\s*nhám|nối\\s*đầu|cắt\\s*sẵn|xi\\s*măng\\s*hóa|kết\\s*tủa|ghép\\s*(?:nhiều|từng)|tráng|phủ|mạ|nhuộm|bện|xe|dệt|nén|phóng\\s*điện|khử\\s*protein|epoxy\\s*hóa|bóng\\s*mờ|tự\\s*nhân\\s*bản|tạo\\s*ngọt|bổ\\s*sung)',
);
const RE_FORM_AM = uBoundary(
  'dạng\\s*(?:tờ|tấm|hạt|lỏng|bột|mảnh|ống|viên|nhão|khối|sợi|thanh|cuộn|phân\\s*tán|hòa\\s*tan|keo|vân|tranh|xirô|cốm|lượn\\s*sóng)|hình\\s*(?:tròn|vuông|chữ\\s*nhật|tam\\s*giác|vương\\s*miện|lục\\s*giác|làn\\s*sóng)|nhiều\\s*lớp|một\\s*lớp|vân\\s*(?:điểm|chéo)|khổ\\s*(?:mở|đóng)|đặc\\s*không\\s*xốp|chưa\\s*bóc\\s*vỏ|đã\\s*bóc\\s*vỏ|làn\\s*sóng|cô\\s*đặc|lượn\\s*sóng',
);
const RE_DEP_TAX_AM = /^(?:của|từ(?!\s+điển)|loại\s+(?:có|dùng|sử\s+dụng|khác|chưa|đã|không|phù\s+hợp|thích\s+hợp|ăn\s+được|tươi|sống|đông\s+lạnh)|có\s+(?:chỉ\s+số|lực\s+đẩy|dung\s+tích|công\s+suất|chiều|đường\s+kính|hàm\s+lượng|khối\s+lượng|trọng\s+lượng|độ|tốc\s+độ|tần\s+số|điện\s+áp)|đã\s+(?:tinh\s+chế|hóa\s+dẻo|chế\s+biến|tái|bóc|tách|làm|sấy|cắt|gia\s+công|nấu|luộc|rang|nghiền|xay|trộn|lọc|đóng|phủ|mạ|thuộc)|chưa\s+(?:có|bóc|tách|hóa\s+dẻo|tinh\s+chế|gia\s+công|lắp|làm|được)|không\s+(?:hoạt\s+động|có|quá|chứa)|hoạt\s+động\s+bằng|phù\s+hợp|thích\s+hợp|công\s+suất|bộ\s+phận|phụ\s+tùng|linh\s+kiện|dạng\s+(?:phân\s+tán|hạt|lỏng|bột|mảnh|tấm|ống|viên|nhão|khối|khác)|hình\s+(?:vuông|tròn|chữ\s+nhật)|tăng\s+cường)(?![\p{L}\p{N}])/iu;
const RE_VI_SP_AM = uBoundary('bánh|kẹo|rượu|cà\\s*phê|trà|si\\s*rô|nước\\s*xốt|thạch|mỳ|bột|chất|dầu|mỡ|miến|dán|đèn|máy|tủ|xe|quặng|xỉ|sợi|vải|gạch|đá|gương|lọ|đĩa|thanh|băng|vòng|ghế|thẻ|cảm\\s*biến|mặt\\s*nạ|hỗn\\s*hợp|dung\\s*dịch|chế\\s*phẩm|phụ\\s*gia|thực\\s*phẩm|dụng\\s*cụ|thiết\\s*bị|hóa\\s*chất');
const RE_EN_SP_AM = uBoundary('coffee|fiber|case|speaker|blower|tailgate|wire|card|sensor|soap|flavour|oil|terminal|light|mask|masque|deck|film|lace|warmer|membrane|optics|fluid|aromatics|patch|controller|spaghetti|cell|sterols|kindle|electric|car');
const RE_CHEM_OR_CODE_KNOWN = uBoundary('#&|CAS|Ferro|oxide|salicylate|Bentonit|Platinum|Solution|Chế phẩm hóa học');
const RE_RANH_GIOI_CUM_AM = /(?:\s*[,;(]\s*|\s+(?:của|dùng|sử\s+dụng|cho|để|và|hoặc|kể\s+cả|lắp|trừ|bằng|với|ở|trên|trong|có|không|đã|chưa|bảo\s+hộ|cách\s+điện|chống\s+cháy|xe\s+đạp|xe\s+máy|lao\s+động|quần\s+áo|giày|khác)\s*|\s+khác$)/iu;
const RE_KY_TU_NGOAC_NHAY_MO = /[()[\]"'\u201c\u201d]/;

function coNgoacVaNhayCanBang(text) {
  const s = String(text || '');
  let dTron = 0;
  let dVuong = 0;
  for (const ch of s) {
    if (ch === '(') dTron += 1;
    else if (ch === ')') { if (dTron === 0) return false; dTron -= 1; }
    else if (ch === '[') dVuong += 1;
    else if (ch === ']') { if (dVuong === 0) return false; dVuong -= 1; }
  }
  if (dTron !== 0 || dVuong !== 0) return false;
  // Bo ky hieu inch sau chu so (vd 58"), kiem tra dau nhay doi con lai phai chan
  const boInch = s.replace(/\d+(?:[.,]\d+)?\s*"/g, '');
  if (((boInch.match(/"/g) || []).length & 1) !== 0) return false;
  let dCurly = 0;
  for (const ch of s) {
    if (ch === '\u201c') dCurly += 1;
    else if (ch === '\u201d') { if (dCurly === 0) return false; dCurly -= 1; }
  }
  return dCurly === 0;
}

function trichCumMoDauSach(vn) {
  const s = String(vn || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const idx = s.search(RE_RANH_GIOI_CUM_AM);
  if (idx <= 0) return '';
  const cum = s.slice(0, idx).replace(/[,;:\-–—]+$/, '').trim();
  const words = cum.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return '';
  if (cum.length < 5 || cum.length > 32) return '';
  if (s.length < cum.length + 4) return '';
  if (RE_KY_TU_NGOAC_NHAY_MO.test(cum) || cum.includes(',')) return '';
  if (RE_DAU_PHU_THUOC_MO_AM.test(cum) || RE_DUOI_CUT_MO_AM.test(cum) || RE_MO_DAU_THU_TUC_HOAC_CUT.test(cum)) return '';
  return coNgoacVaNhayCanBang(cum) ? cum : '';
}

function mod(a, b) {
  if (!b || b <= 0) return 0;
  return a - Math.floor(a / b) * b;
}

function chiSoBam(khoa, tran) {
  if (!tran || tran <= 0) return 0;
  return mod(parseInt(sha256Hex(khoa).slice(0, 8), 16), tran);
}

function tapTuCoNghiaDonGian(chuoi) {
  const sach = String(chuoi == null ? '' : chuoi).normalize('NFC').toLowerCase().trim();
  const tokens = sach.match(/[\p{L}\p{N}]+/gu) || [];
  const ra = new Set();
  for (const t of tokens) {
    if (/^\p{L}{2,}$/u.test(t) || /[\u3400-\u9fff\uf900-\ufaff]/.test(t)) ra.add(t);
  }
  return ra;
}

function demTuMoi(dapAn, moDau) {
  const goc = tapTuCoNghiaDonGian(moDau);
  let dem = 0;
  for (const w of tapTuCoNghiaDonGian(dapAn)) {
    if (!goc.has(w)) dem += 1;
  }
  return dem;
}

function lamSachVanBanMoTa(text) {
  let s = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  let truoc = '';
  while (s !== truoc) {
    truoc = s;
    s = s.replace(RE_TIEN_TO_THU_TUC, '').replace(/^[-–—\s•]+/, '').trim();
  }
  return s;
}

function layCauHoiMoTuB0(moDau) {
  let b0 = null;
  try {
    b0 = hieuHangBuoc0({ moTaKhach: String(moDau || '') });
  } catch {
    return null;
  }
  const ds = Array.isArray(b0?.cauHoiMoCua4So) ? b0.cauHoiMoCua4So : [];
  const c0 = ds.find(
    (c) => c
      && String(c.noiDung || '').trim()
      && phanLoaiCau(c.noiDung) === 'DU_KIEN'
      && Array.isArray(c.canCuCau)
      && c.canCuCau.length > 0
      && VAI_TRO_HOP_LE_MO.has(c.vaiTroNguoiTraLoi)
      && HINH_THUC_HOP_LE_MO.has(c.hinhThucThuThap),
  );
  if (!c0) return null;
  return {
    khoa: KHOA_HOI_MO_BUOC_0,
    nguon: NGUON_HOI_MO_BUOC_0,
    loaiCau: 'DU_KIEN',
    cauMo: true,
    noiDung: String(c0.noiDung).trim(),
    vaiTroNguoiTraLoi: c0.vaiTroNguoiTraLoi,
    hinhThucThuThap: c0.hinhThucThuThap,
    canCuCau: c0.canCuCau.map((x) => (typeof x === 'string' ? x : { ...x })),
    luaChon: [],
  };
}

/** Tách câu an toàn không cắt ngang số thập phân (0.20mm), số hàng nghìn (1.000) hay số thứ tự (2. ...). */
function tachMenhDeAnToan(text) {
  const s = String(text || '');
  const ketQua = [];
  let batDau = 0;
  let doSauNgoac = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[') { doSauNgoac += 1; continue; }
    if ((ch === ')' || ch === ']') && doSauNgoac > 0) { doSauNgoac -= 1; continue; }
    if (doSauNgoac > 0) continue;
    if (ch !== ';' && ch !== '.') continue;
    const sau = i + 1 < s.length ? s[i + 1] : '';
    if (sau && !/\s/.test(sau)) continue; // Tránh cắt 0.20mm, 1.000kg
    if (ch === '.') {
      const truoc = s.slice(batDau, i).trim();
      if (/(?:^|\s)\d{1,3}$/.test(truoc)) continue; // Tránh tách số thứ tự "2. Tóm tắt"
    }
    const doan = s.slice(batDau, i).replace(/^[-–—\s]+/, '').trim();
    if (doan) ketQua.push(doan);
    batDau = i + 1;
  }
  const cuoi = s.slice(batDau).replace(/^[-–—\s]+/, '').trim();
  if (cuoi) ketQua.push(cuoi);
  return ketQua;
}

/** Tìm ranh giới ` - ` / ` – ` / ` — ` / `: ` đầu tiên nằm ngoài ngoặc đơn/vuông. */
function tachDoiMoDauVaSau(text) {
  const s = String(text || '');
  let doSau = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[') { doSau += 1; continue; }
    if ((ch === ')' || ch === ']') && doSau > 0) { doSau -= 1; continue; }
    if (doSau > 0) continue;
    if (ch === ':' && i + 1 < s.length && /\s/.test(s[i + 1])) {
      const mSp = /^:\s+/.exec(s.slice(i));
      if (mSp) return { truoc: s.slice(0, i), sau: s.slice(i + mSp[0].length) };
    }
    if (/\s/.test(ch)) {
      const mDash = /^\s[-–—]\s/.exec(s.slice(i));
      if (mDash) return { truoc: s.slice(0, i), sau: s.slice(i + mDash[0].length) };
    }
  }
  return null;
}

/** Đóng/lùi trước dấu ngoặc '(' hoặc '[' chưa đóng và cắt đúng ranh giới tự nhiên, không cắt số thập phân. */
function catGonRanhGioiAnToan(text, maxLen) {
  const s = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s) return '';

  const layViTriNgoacMoThua = (str) => {
    const stack = [];
    for (let i = 0; i < str.length; i += 1) {
      if (str[i] === '(' || str[i] === '[') stack.push(i);
      else if (str[i] === ')' || str[i] === ']') {
        if (stack.length === 0) return -2; // Dư ngoặc đóng trong chuỗi
        stack.pop();
      }
    }
    return stack.length > 0 ? stack[0] : -1;
  };

  const layViTriNhayMoThua = (str) => {
    const cStack = [];
    const qPositions = [];
    for (let i = 0; i < str.length; i += 1) {
      const ch = str[i];
      if (ch === '\u201c') cStack.push(i);
      else if (ch === '\u201d') {
        if (cStack.length === 0) return -2;
        cStack.pop();
      } else if (ch === '"') {
        const truoc = str.slice(0, i);
        if (!/\d\s*$/.test(truoc)) qPositions.push(i);
      }
    }
    if (cStack.length > 0) return cStack[0];
    return (qPositions.length & 1) !== 0 ? qPositions[qPositions.length - 1] : -1;
  };

  let ket = s;
  if (s.length > maxLen) {
    const cat = s.slice(0, maxLen);
    let diemCat = -1;
    let doSau = 0;
    for (let i = 0; i < cat.length - 1; i += 1) {
      const c = cat[i];
      if (c === '(' || c === '[') doSau += 1;
      else if ((c === ')' || c === ']') && doSau > 0) doSau -= 1;
      if (doSau > 0) continue;
      if ((c === ';' || c === '.' || c === ',') && cat[i + 1] === ' ') {
        if (c === '.' && /\d$/.test(cat.slice(0, i))) continue;
        if (i >= Math.floor(maxLen * 0.35)) diemCat = i;
      }
    }
    if (diemCat < 0) {
      const sp = cat.lastIndexOf(' ');
      if (sp >= 15) diemCat = sp;
    }
    ket = diemCat >= 15 ? cat.slice(0, diemCat) : cat;
  }

  const ngoacThua = layViTriNgoacMoThua(ket);
  if (ngoacThua === -2) return '';
  if (ngoacThua >= 12) {
    ket = ket.slice(0, ngoacThua);
  } else if (ngoacThua >= 0) {
    return '';
  }

  const nhayThua = layViTriNhayMoThua(ket);
  if (nhayThua === -2) return '';
  if (nhayThua >= 15) {
    ket = ket.slice(0, nhayThua);
  } else if (nhayThua >= 0) {
    return '';
  }

  ket = ket.replace(/[,;:\-–—\s]+$/, '').trim();
  return (layViTriNgoacMoThua(ket) === -1 && coNgoacVaNhayCanBang(ket)) ? ket : '';
}

function chonTrichNguyenVan(hoSoThat, moDau) {
  const s = String(hoSoThat || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length < 15 || RE_LOI_CHUA_TACH.test(s)) return '';
  const cacMenhDe = tachMenhDeAnToan(s).filter((x) => x.length >= 15);
  for (const md of cacMenhDe) {
    const sach = catGonRanhGioiAnToan(md, 130);
    if (
      sach.length >= 15
      && s.includes(sach)
      && demTuMoi(sach, moDau) >= 2
      && !laMoDauKhongNghia(sach)
      && !RE_TIEN_TO_THU_TUC.test(sach)
    ) {
      return sach;
    }
  }
  const cat = catGonRanhGioiAnToan(s.replace(/^[-–—\s]+/, ''), 120);
  if (cat.length >= 15 && s.includes(cat) && demTuMoi(cat, moDau) >= 1 && !RE_TIEN_TO_THU_TUC.test(cat)) {
    return cat;
  }
  return '';
}

function rutDapAnTuHoSo(hoSoThat, moDau) {
  const sach = lamSachVanBanMoTa(hoSoThat);
  if (sach.length < 15 || RE_LOI_CHUA_TACH.test(sach)) return '';
  const dapAn = catGonRanhGioiAnToan(sach, 200);
  if (dapAn.length < 15 || dapAn === 'KHONG_RO' || laMoDauKhongNghia(dapAn)) return '';
  if (demTuMoi(dapAn, moDau) < 2) return '';
  return dapAn;
}

function hoSoTraLoiDuocCauHoi(noiDungCau, b0Sau) {
  const net = b0Sau?.bonNetHinhDung || {};
  const qLower = String(noiDungCau || '').toLowerCase();
  if (qLower.includes('bộ phận/bo mạch') || qLower.includes('bộ phận/linh kiện')) {
    return !b0Sau?.laBoPhanRoi && Boolean(net.congDung || net.cachLamViec);
  }
  if (qLower.includes('chất liệu cấu thành chính') || qLower.includes('làm từ chất liệu chính nào')) {
    return Boolean(net.chatLieu);
  }
  if (qLower.includes('dùng cho công dụng gì') || qLower.includes('mục đích sử dụng chính')) {
    return Boolean(net.congDung || net.cachLamViec || b0Sau?.veDuocSanPham);
  }
  return Boolean(
    net.chatLieu || net.dangTonTaiKichThuoc || net.congDung || net.cachLamViec || b0Sau?.veDuocSanPham || b0Sau?.choPhepTimUngVien,
  );
}

function thuThapTienLeDuc(precedentsRaw, chiMucBoThu, gioiHan = 0) {
  const theoMoTa = new Map();
  // Sắp xếp khóa ưu tiên mã 8 số lên trước mã 6/4 số, loại Chương 98
  const khoaList = Object.keys(precedentsRaw || {})
    .filter((k) => !k.startsWith('98'))
    .sort((a, b) => ((b.length === 8 ? 1 : 0) - (a.length === 8 ? 1 : 0)) || a.localeCompare(b));

  for (const maKhoa of khoaList) {
    const arr = precedentsRaw[maKhoa];
    if (!Array.isArray(arr)) continue;
    const maDung = /^\d{8}$/.test(maKhoa) ? maKhoa : null;
    for (const o of arr) {
      if (!o || lyDoBanGhiHong(o)) continue;
      const so = chuanSoThongBao(o.tbTchqNumber);
      if (!so || nuaCuaSo(so) !== 'DUC') continue;
      const productName = lamSachVanBanMoTa(o.productName);
      if (productName.length < 20 || RE_LOI_CHUA_TACH.test(productName)) continue;
      const canonicalKey = khongDau(productName);
      if (!canonicalKey) continue;
      const nguonId = `tb:${so}`;
      if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: productName }, chiMucBoThu)) continue;
      if (!theoMoTa.has(canonicalKey)) {
        theoMoTa.set(canonicalKey, {
          nguonId,
          productName,
          maDung,
          nhomDung: /^\d{4,8}$/.test(maKhoa) ? maKhoa.slice(0, 4) : null,
          canonicalKey,
        });
      }
    }
  }
  const ds = [...theoMoTa.values()].sort((a, b) => (
    a.nguonId.localeCompare(b.nguonId) || a.canonicalKey.localeCompare(b.canonicalKey)
  ));
  return gioiHan > 0 ? ds.slice(0, gioiHan) : ds;
}

/** Gom cụm chống rò giữa train/val/holdout theo nguonId, tiền tố 48 ký tự đầu, dapAn/trich trùng (chỉ mẫu dương) và Jaccard moTa >= 0.65 (cả mẫu dương và âm). */
function ganPhanTheoCum(banGhi) {
  const n = banGhi.length;
  const cha = Array.from({ length: n }, (_, i) => i);
  const tim = (x) => {
    let r = x;
    while (cha[r] !== r) r = cha[r];
    let cur = x;
    while (cur !== r) { const nx = cha[cur]; cha[cur] = r; cur = nx; }
    return r;
  };
  const hop = (a, b) => {
    const ra = tim(a);
    const rb = tim(b);
    if (ra !== rb) cha[rb] = ra;
  };

  const theoKhoa = new Map();
  const noiKhoa = (k, idx) => {
    if (!k) return;
    if (theoKhoa.has(k)) hop(theoKhoa.get(k), idx);
    else theoKhoa.set(k, idx);
  };

  const tokenSets = [];
  const nguocToken = new Map();
  for (let i = 0; i < n; i += 1) {
    const r = banGhi[i];
    const mk = khongDau(r.moTa);
    noiKhoa(`id:${r.nguonId}`, i);
    noiKhoa(`mk:${mk}`, i);
    if (mk.length >= 24) noiKhoa(`p48:${mk.slice(0, 48)}`, i);
    if (!r.laDapAnAm) {
      const dk = khongDau(r.dapAn);
      if (dk) noiKhoa(`dap:${dk}`, i);
      const tk = khongDau(r.trich);
      if (tk) noiKhoa(`tr:${tk}`, i);
    }

    const tokens = new Set(mk.split(/[^a-z0-9]+/).filter((t) => t.length >= 3));
    tokenSets.push(tokens);
    for (const t of tokens) {
      if (!nguocToken.has(t)) nguocToken.set(t, []);
      nguocToken.get(t).push(i);
    }
  }

  for (let i = 0; i < n; i += 1) {
    const sA = tokenSets[i];
    if (sA.size === 0) continue;
    // Bất kỳ tập B nào có Jaccard(A, B) >= 0.65 đều có giao |A ∩ B| >= ceil(0.65 * |A|).
    // Theo nguyên lý chuồng bồ câu, B buộc phải chứa ít nhất 1 trong (|A| - minOverlap + 1) từ hiếm nhất của A.
    const minOverlap = Math.ceil(0.65 * sA.size);
    const soTuQuet = sA.size - minOverlap + 1;
    const sapXepTu = [...sA].sort(
      (a, b) => (nguocToken.get(a)?.length || 0) - (nguocToken.get(b)?.length || 0),
    );
    const ungVien = new Set();
    for (let k = 0; k < soTuQuet; k += 1) {
      const dsIdx = nguocToken.get(sapXepTu[k]);
      if (!dsIdx) continue;
      for (const j of dsIdx) {
        if (j > i) ungVien.add(j);
      }
    }
    for (const j of ungVien) {
      if (tim(i) === tim(j)) continue;
      const sB = tokenSets[j];
      let exactInter = 0;
      if (sA.size <= sB.size) {
        for (const t of sA) if (sB.has(t)) exactInter += 1;
      } else {
        for (const t of sB) if (sA.has(t)) exactInter += 1;
      }
      const hopTap = sA.size + sB.size - exactInter;
      if (hopTap > 0 && exactInter / hopTap >= 0.65) hop(i, j);
    }
  }

  const gocCum = new Map();
  for (let i = 0; i < n; i += 1) {
    const r = tim(i);
    const nid = banGhi[i].nguonId;
    if (!gocCum.has(r) || nid < gocCum.get(r)) gocCum.set(r, nid);
  }
  for (let i = 0; i < n; i += 1) {
    banGhi[i].phan = chonPhanTheoBam(`cum:${gocCum.get(tim(i))}`);
  }
}

function thuThapMauAmTuKho({ precedentsRaw, chiMucBoThu, tapSplitKeyDung, phienBanDuLieu, soMauAm }) {
  if (!soMauAm || soMauAm <= 0) return [];

  const cauMoCache = new Map();
  const layCauMoCached = (moDau) => {
    if (!cauMoCache.has(moDau)) cauMoCache.set(moDau, layCauHoiMoTuB0(moDau));
    return cauMoCache.get(moDau);
  };

  const ungVien = [];
  const daThayKd = new Set();

  const themUngVien = (nguonId, moTa, loaiThieu, moDauRieng = null, chNum = 0) => {
    const kd = khongDau(moTa);
    if (!kd || tapSplitKeyDung.has(kd) || daThayKd.has(kd)) return;
    if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa }, chiMucBoThu)) return;
    daThayKd.add(kd);
    ungVien.push({
      nguonId,
      moTa,
      kd,
      loaiThieu,
      moDauRieng,
      chNum,
      sortKey: sha256Hex(`${nguonId}|${kd}`),
    });
  };

  // 1. Tiền lệ nửa DUC công khai thật nhưng thiếu dữ kiện (chỉ có tên thương mại/mã hiệu hoặc thiếu phụ lục đính kèm)
  const khoaList = Object.keys(precedentsRaw || {})
    .filter((k) => !k.startsWith('98'))
    .sort((a, b) => ((b.length === 8 ? 1 : 0) - (a.length === 8 ? 1 : 0)) || a.localeCompare(b));
  for (const maKhoa of khoaList) {
    const arr = precedentsRaw[maKhoa];
    if (!Array.isArray(arr)) continue;
    const chNum = Number(maKhoa.slice(0, 2)) || 0;
    for (const o of arr) {
      if (!o) continue;
      const so = chuanSoThongBao(o.tbTchqNumber);
      if (!so || nuaCuaSo(so) !== 'DUC') continue;
      const name = String(o.productName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (!name || /^CBP CROSS/i.test(name)) continue;
      const nguonId = `tb:${so}`;
      const hong = lyDoBanGhiHong(o);
      const laMoHo = (s) => (
        !RE_HAS_HS_AM.test(s)
        && !RE_LOI_CHUA_TACH.test(s)
        && !RE_MAT_BROAD_AM.test(s)
        && !RE_USE_BROAD_AM.test(s)
        && !RE_GIA_CONG_AM.test(s)
        && !RE_FORM_AM.test(s)
        && !RE_VI_SP_AM.test(s)
        && !RE_EN_SP_AM.test(s)
        && !RE_CHEM_OR_CODE_KNOWN.test(s)
        && !/#&/.test(s)
      );
      if (hong) {
        if (hong === 'KHONG_MO_TA' && name.length >= 10 && laMoHo(name)) {
          themUngVien(nguonId, name, 'thieu_chung', null, chNum);
        }
        continue;
      }
      if (name.length >= 6 && name.length < 35 && laMoHo(name) && coNgoacVaNhayCanBang(name)) {
        themUngVien(nguonId, name, 'thieu_chung', null, chNum);
      }
      const idxDash = name.indexOf(' — ');
      if (idxDash > 0) {
        const tr = name.slice(0, idxDash).trim();
        if (tr.length >= 6 && tr.length <= 35 && laMoHo(tr) && coNgoacVaNhayCanBang(tr)) {
          themUngVien(nguonId, tr, 'thieu_chung', null, chNum);
        }
      }
    }
  }

  // 2. Mẫu mô tả mơ hồ công khai trong data/anti-patterns.json
  try {
    const apRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/anti-patterns.json'), 'utf8'));
    for (const pat of (apRaw?.patterns || [])) {
      if (pat?.id !== 'marketing-only' && pat?.id !== 'origin-missing') continue;
      const ex = String(pat.example || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (ex.length >= 6 && !RE_HAS_HS_AM.test(ex)) {
        themUngVien(`anti_pattern:${pat.id}`, ex, 'thieu_chung', null, 0);
      }
    }
  } catch { /* bỏ qua nếu thiếu tệp tùy chọn */ }

  // 3. Biểu thuế công khai thật (data/tax.json): dòng phụ thuộc thiếu tên hàng hoặc cặp (cụm mở đầu sạch, mô tả thật còn thiếu chính chiều đang hỏi)
  const taxRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
  for (const ma of Object.keys(taxRaw || {}).sort()) {
    const x = taxRaw[ma];
    if (!x || !x.vn || String(x.hs || ma).startsWith('98')) continue;
    const hs = String(x.hs || ma);
    const chNum = Number(hs.slice(0, 2));
    const vn = String(x.vn)
      .normalize('NFC')
      .replace(/^[-–—\s]+/, '')
      .replace(/\s*\((?:SEN|\d+)\)\s*$/giu, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (vn.length < 10) continue;
    if (/^(?:loại khác|các loại khác|khác)$/iu.test(vn) || /\(\*\)/.test(vn) || /\(\d+\)/.test(vn)) continue;
    if (RE_HAS_HS_AM.test(vn)) continue;

    const nguonId = `tax:${hs}`;
    const coMatChu = RE_MAT_BROAD_AM.test(vn);
    const coUseChu = RE_USE_BROAD_AM.test(vn);
    const coGiaCongChu = RE_GIA_CONG_AM.test(vn);
    const coFormChu = RE_FORM_AM.test(vn);

    if (RE_DEP_TAX_AM.test(vn)) {
      if (!coMatChu && !coUseChu && !coGiaCongChu && !coFormChu) {
        themUngVien(nguonId, vn, 'thieu_chung', null, chNum);
      }
      continue;
    }

    const cumMoDau = trichCumMoDauSach(vn);
    if (!cumMoDau) continue;
    const cauMoTuDau = layCauMoCached(cumMoDau);
    if (!cauMoTuDau) continue;
    const qNoiDung = String(cauMoTuDau.noiDung || '');
    const laNhomVatLieu = ((chNum >= 39 && chNum <= 83) || (chNum >= 94 && chNum <= 96)) && chNum !== 49;
    if (
      laNhomVatLieu
      && !coMatChu
      && (qNoiDung.includes('chất liệu cấu thành chính') || qNoiDung.includes('làm từ chất liệu chính nào'))
    ) {
      themUngVien(nguonId, vn, 'thieu_chat_lieu', cumMoDau, chNum);
    } else if (
      chNum >= 44
      && !/^(?:axit|muối|máy)(?![\p{L}\p{N}])/iu.test(vn)
      && !coUseChu
      && !coGiaCongChu
      && !coFormChu
      && qNoiDung.includes('dùng cho công dụng gì')
    ) {
      themUngVien(nguonId, vn, 'thieu_cong_dung', cumMoDau, chNum);
    }
  }

  ungVien.sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.nguonId.localeCompare(b.nguonId));

  const ketQua = [];
  for (const uv of ungVien) {
    if (ketQua.length >= soMauAm) break;
    let b0Am = null;
    let s1bAm = null;
    try {
      b0Am = hieuHangBuoc0({ moTaKhach: uv.moTa });
      s1bAm = danhGiaDuBanChatB0({ moTaKhach: uv.moTa });
    } catch {
      continue;
    }
    const net0 = b0Am?.bonNetHinhDung || {};
    const net1 = s1bAm?.bonNetHinhDung || {};
    const hasMat = Boolean(net0.chatLieu || net1.chatLieu || RE_MAT_BROAD_AM.test(uv.moTa));
    const hasForm = Boolean(net0.dangTonTaiKichThuoc || net1.dangTonTaiKichThuoc || RE_FORM_AM.test(uv.moTa));
    const hasUse = Boolean(
      net0.congDung || net1.congDung || net0.cachLamViec || net1.cachLamViec
      || RE_USE_BROAD_AM.test(uv.moTa) || RE_GIA_CONG_AM.test(uv.moTa),
    );

    if (uv.loaiThieu === 'thieu_chung') {
      if (b0Am?.veDuocSanPham || hasMat || hasForm || hasUse) continue;
    } else if (uv.loaiThieu === 'thieu_chat_lieu') {
      if (hasMat) continue;
    } else if (uv.loaiThieu === 'thieu_cong_dung') {
      if (hasUse || hasForm) continue;
    } else {
      continue;
    }

    const laNhomCongNghiep = uv.chNum >= 72
      || /(?:bộ\s*phận|phụ\s*tùng|linh\s*kiện|máy|động\s*cơ|thiết\s*bị|xe|tàu)/iu.test(uv.moTa);
    const nguonMoDauChung = laNhomCongNghiep ? MO_DAU_CONG_NGHIEP : MO_DAU_CHUNG;
    const moDauAm = uv.moDauRieng
      || nguonMoDauChung[chiSoBam(`${uv.nguonId}|${uv.kd}:moAm`, nguonMoDauChung.length)];
    const cauAm = layCauMoCached(moDauAm);
    if (!cauAm) continue;
    // Khớp chéo lần cuối giữa cặp (moTa, noiDung) bảo đảm 0 câu hỏi mở bị trả lời sẵn trong moTa
    if (cauAm.noiDung.includes('chất liệu') && hasMat) continue;
    if (cauAm.noiDung.includes('công dụng') && hasUse) continue;

    tapSplitKeyDung.add(uv.kd);
    const hashAm = sha256Hex(`${uv.nguonId}:${uv.kd}:${moDauAm}`).slice(0, 16);
    ketQua.push(taoBanGhi({
      id: `mau_am_thieu_thong_tin:${hashAm}:am`,
      nguonDuLieu: 'mau_am_thieu_thong_tin',
      nguonId: uv.nguonId,
      phienBanDuLieu,
      moTa: uv.moTa,
      moDauKhach: moDauAm,
      maDung: null,
      nhomDung: null,
      cauHoi: cauAm,
      dapAn: 'KHONG_RO',
      trich: '',
      laDapAnAm: true,
      phan: 'train',
    }));
  }

  return ketQua;
}

function taoBanGhi({ id, nguonDuLieu, nguonId, phienBanDuLieu, moTa, moDauKhach, maDung, nhomDung, cauHoi, dapAn, trich, laDapAnAm, phan }) {
  return {
    id,
    nguon: cauHoi.nguon,
    nguonDuLieu,
    nguonId,
    phienBanDuLieu,
    loaiCau: cauHoi.loaiCau,
    moTa,
    moDauKhach,
    maDung: maDung || null,
    nhomDung: nhomDung || null,
    khoa: cauHoi.khoa,
    cauMo: true,
    noiDung: cauHoi.noiDung,
    vaiTroNguoiTraLoi: cauHoi.vaiTroNguoiTraLoi,
    hinhThucThuThap: cauHoi.hinhThucThuThap,
    canCuCau: cauHoi.canCuCau,
    luaChon: [],
    dapAn,
    trich,
    laDapAnAm,
    phan,
  };
}

export function sinhDuLieuCauMoBuoc0(tuyChon = {}) {
  const kqRa = kiemTraDuongDanRaAnToan(tuyChon.ra || '');
  if (!kqRa.ok) throw new Error(kqRa.lyDo || 'Duong dan --ra khong hop le');
  const outDir = kqRa.absOut;

  const gioiHanTienLe = Number.isFinite(tuyChon.gioiHanTienLe) ? Math.max(0, Math.floor(tuyChon.gioiHanTienLe)) : 0;
  const soMauAm = Number.isFinite(tuyChon.soMauAm) ? Math.max(0, Math.floor(tuyChon.soMauAm)) : 450;

  const precedentsRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
  const phienBanDuLieu = docPhienBanDuLieu();
  const chiMucBoThu = xayChiMucBoThu3099();
  const dsTienLe = thuThapTienLeDuc(precedentsRaw, chiMucBoThu, gioiHanTienLe);

  const banGhiDuong = [];
  const tapSplitKeyDung = new Set(dsTienLe.map((u) => u.canonicalKey));
  const tapNoiDungCau = new Set();

  for (let i = 0; i < dsTienLe.length; i += 1) {
    const uv = dsTienLe[i];
    const hashBase = sha256Hex(`${uv.nguonId}|${uv.canonicalKey}`).slice(0, 16);

    // 1. Trường hợp tách đôi tự nhiên (ngoài ngoặc) có bảo vệ ranh giới và thủ tục
    const capTach = tachDoiMoDauVaSau(uv.productName);
    if (capTach) {
      const truoc = lamSachVanBanMoTa(capTach.truoc);
      const sau = lamSachVanBanMoTa(capTach.sau);
      if (
        truoc.length >= 3
        && coNgoacVaNhayCanBang(truoc)
        && !RE_MO_DAU_THU_TUC_HOAC_CUT.test(truoc)
        && !RE_DUOI_CUT.test(truoc)
        && sau.length >= 18
        && !RE_LOI_CHUA_TACH.test(sau)
      ) {
        const cauTach = layCauHoiMoTuB0(truoc);
        if (cauTach) {
          const b0Sau = hieuHangBuoc0({ moTaKhach: sau });
          if (hoSoTraLoiDuocCauHoi(cauTach.noiDung, b0Sau)) {
            const trich = chonTrichNguyenVan(sau, truoc);
            const dapAn = rutDapAnTuHoSo(sau, truoc);
            if (trich && dapAn && !kiemBanGhiLotBoThu({ id: `${uv.nguonId}:m0`, nguonId: uv.nguonId, moTa: sau }, chiMucBoThu)) {
              tapSplitKeyDung.add(khongDau(sau));
              tapNoiDungCau.add(cauTach.noiDung);
              banGhiDuong.push(taoBanGhi({
                id: `tien_le_tach:${hashBase}:m0`,
                nguonDuLieu: 'tien_le_tach',
                nguonId: uv.nguonId,
                phienBanDuLieu,
                moTa: sau,
                moDauKhach: truoc,
                maDung: uv.maDung,
                nhomDung: uv.nhomDung,
                cauHoi: cauTach,
                dapAn,
                trich,
                laDapAnAm: false,
                phan: 'train',
              }));
            }
          }
        }
      }
    }

    // 2. Trường hợp lời mở đầu ngắn/mơ hồ (phương án B <3 từ hoặc thiếu chất liệu/công dụng) trên tiền lệ nửa DUC
    const b0Full = hieuHangBuoc0({ moTaKhach: uv.productName });
    const tuDau = uv.productName.split(/\s+/).slice(0, 2).join(' ').replace(/[,;:\-–—]+$/, '').trim();
    const ungVienMoDau = [];
    if (
      tuDau.length >= 3
      && tuDau.length < 24
      && coNgoacVaNhayCanBang(tuDau)
      && !RE_DUOI_CUT_MO_AM.test(tuDau)
      && !RE_DAU_PHU_THUOC_MO_AM.test(tuDau)
      && !RE_MO_DAU_THU_TUC_HOAC_CUT.test(tuDau)
    ) {
      ungVienMoDau.push(tuDau);
    }
    ungVienMoDau.push(MO_DAU_CONG_NGHIEP[chiSoBam(`${uv.canonicalKey}:mo`, MO_DAU_CONG_NGHIEP.length)]);
    const moDauChon = ungVienMoDau[chiSoBam(`${uv.canonicalKey}:chon_mo`, ungVienMoDau.length)];

    const cauDayDu = layCauHoiMoTuB0(moDauChon);
    if (cauDayDu && hoSoTraLoiDuocCauHoi(cauDayDu.noiDung, b0Full)) {
      const trich = chonTrichNguyenVan(uv.productName, moDauChon);
      const dapAn = rutDapAnTuHoSo(uv.productName, moDauChon);
      if (trich && dapAn) {
        tapNoiDungCau.add(cauDayDu.noiDung);
        banGhiDuong.push(taoBanGhi({
          id: `tien_le_day_du:${hashBase}:m1`,
          nguonDuLieu: 'tien_le_day_du',
          nguonId: uv.nguonId,
          phienBanDuLieu,
          moTa: uv.productName,
          moDauKhach: moDauChon,
          maDung: uv.maDung,
          nhomDung: uv.nhomDung,
          cauHoi: cauDayDu,
          dapAn,
          trich,
          laDapAnAm: false,
          phan: 'train',
        }));
      }
    }
  }

  // 3. Mẫu âm KHONG_RO lấy từ bản ghi công khai thật trong kho thực sự thiếu dữ kiện (không dùng khuôn bịa)
  const banGhiAm = thuThapMauAmTuKho({
    precedentsRaw,
    chiMucBoThu,
    tapSplitKeyDung,
    phienBanDuLieu,
    soMauAm,
  });
  for (const r of banGhiAm) tapNoiDungCau.add(r.noiDung);

  const banGhi = [...banGhiDuong, ...banGhiAm];
  // Gom cụm đồng thời trên cả mẫu dương và mẫu âm để bảo đảm 0 rò nguonId/tiền tố/dapAn/trich/Jaccard >= 0.65
  ganPhanTheoCum(banGhi);

  banGhi.sort((a, b) => a.id.localeCompare(b.id));

  const theoPhan = { train: [], val: [], holdout: [] };
  const theoNguonDuLieu = { tien_le_tach: 0, tien_le_day_du: 0, mau_am_thieu_thong_tin: 0 };
  const theoDapAn = { CO_MO_TA: 0, KHONG_RO: 0 };

  for (const r of banGhi) {
    theoPhan[r.phan].push(r);
    theoNguonDuLieu[r.nguonDuLieu] = (theoNguonDuLieu[r.nguonDuLieu] || 0) + 1;
    if (r.laDapAnAm) theoDapAn.KHONG_RO += 1;
    else theoDapAn.CO_MO_TA += 1;
  }

  fs.mkdirSync(outDir, { recursive: true });
  const ghiJsonl = (tenTep, ds) => {
    const duongDan = path.join(outDir, tenTep);
    const noiDung = ds.map((x) => JSON.stringify(x)).join('\n') + (ds.length ? '\n' : '');
    fs.writeFileSync(duongDan, noiDung, 'utf8');
    return sha256Hex(noiDung);
  };

  const shaAll = ghiJsonl('all.jsonl', banGhi);
  const shaTrain = ghiJsonl('train.jsonl', theoPhan.train);
  const shaVal = ghiJsonl('val.jsonl', theoPhan.val);
  const shaHoldout = ghiJsonl('holdout.jsonl', theoPhan.holdout);

  const manifest = {
    phienBanKichBan: 'sinh-du-lieu-day-cau-mo-buoc-0@1',
    phienBanDuLieu,
    cauHinh: {
      gioiHanTienLe,
      soMauAm,
    },
    ungVienTienLeDuc: dsTienLe.length,
    tongViDu: banGhi.length,
    soMauCauHoiMoKhacNhau: tapNoiDungCau.size,
    theoPhan: {
      train: theoPhan.train.length,
      val: theoPhan.val.length,
      holdout: theoPhan.holdout.length,
    },
    theoNguonDuLieu,
    theoDapAn,
    sha256: {
      all: shaAll,
      train: shaTrain,
      val: shaVal,
      holdout: shaHoldout,
    },
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { outDir, manifest };
}

function docThamSoCli(argv) {
  const kq = {
    ra: '',
    gioiHanTienLe: 0,
    soMauAm: 450,
    json: false,
  };
  for (const a of argv) {
    if (a.startsWith('--ra=')) kq.ra = a.slice('--ra='.length);
    else if (a.startsWith('--gioi-han-tien-le=')) kq.gioiHanTienLe = Number(a.slice('--gioi-han-tien-le='.length));
    else if (a.startsWith('--so-mau-am=')) kq.soMauAm = Number(a.slice('--so-mau-am='.length));
    else if (a === '--json') kq.json = true;
  }
  return kq;
}

function main() {
  const t0 = Date.now();
  const thamSo = docThamSoCli(process.argv.slice(2));
  try {
    const kq = sinhDuLieuCauMoBuoc0(thamSo);
    const out = {
      outDir: kq.outDir,
      elapsedMs: Date.now() - t0,
      manifest: kq.manifest,
    };
    if (thamSo.json) {
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(
        `sinh-du-lieu-day-cau-mo-buoc-0: out=${kq.outDir} tongViDu=${kq.manifest.tongViDu} `
        + `coMoTa=${kq.manifest.theoDapAn.CO_MO_TA} khongRo=${kq.manifest.theoDapAn.KHONG_RO} `
        + `train=${kq.manifest.theoPhan.train} val=${kq.manifest.theoPhan.val} `
        + `holdout=${kq.manifest.theoPhan.holdout} (${out.elapsedMs}ms)`,
      );
    }
  } catch (err) {
    console.error(`LOI: ${err && err.message ? err.message : String(err)}`);
    process.exit(2);
  }
}

const laDiemVaoChinh = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (laDiemVaoChinh) {
  main();
}
