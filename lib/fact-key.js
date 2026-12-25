// lib/fact-key.js — KHOÁ DỮ KIỆN ổn định (factKey) cho mọi câu hỏi gửi khách (#2700 H-5, ozvietnam/ozplugin#692 G-10).
//
// Cùng một dữ kiện ⇒ cùng khoá ở /api/classify, /api/so-tay-questions, /api/declaration-sheet và ở mọi lần chạy, để ERP
// lưu câu trả lời theo dữ kiện chứ không theo câu chữ. Ưu tiên khoá tu-vung@2; khoá cũ (sổ tay snake_case, trường khai,
// thuộc tính) tra qua data/tu-vung/anh-xa-cu.json; trường khai chưa có khoá tu-vung giữ tên trường (nguồn 'truong-khai').
// Chỉ đọc hai tệp từ vựng tĩnh — không đọc sổ tay, không gọi LLM.
const thuong = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();

let _tv = null;
function tuVung() {
  if (_tv) return _tv;
  const tv = { khoa: new Set(), theoNhan: new Map(), cu: new Map() };
  try {
    const t = require('../data/tu-vung/tu-vung@2.json');
    for (const k of t.khoa || []) {
      tv.khoa.add(k.khoa);
      for (const n of [k.nhanVi, ...((k.cachDoc && k.cachDoc.vi) || [])]) if (n && !tv.theoNhan.has(thuong(n))) tv.theoNhan.set(thuong(n), k.khoa);
    }
  } catch { /* thiếu tệp ⇒ không có khoá tu-vung */ }
  try {
    const ax = require('../data/tu-vung/anh-xa-cu.json').anhXa || {};
    // "<tệp>#<khoá cũ>" → khoá mới. Đo 05/12: không có hậu tố nào trỏ hai đích khác nhau ⇒ tra theo hậu tố là ổn định.
    for (const k of Object.keys(ax).sort()) { const cu = k.split('#')[1]; if (cu && !tv.cu.has(cu)) tv.cu.set(cu, ax[k]); }
  } catch { /* bỏ qua */ }
  _tv = tv;
  return tv;
}

let _truongKhai = null;
function truongKhai() {
  if (_truongKhai) return _truongKhai;
  try { _truongKhai = new Set(Object.keys(require('../data/chapter-declaration-fields.json').fields || {})); } catch { _truongKhai = new Set(); }
  return _truongKhai;
}

/** Khoá câu hỏi trong `facts[].key` của bên gọi. ERP gửi lại khoá máy đã phát kèm tiền tố `hoSo:`; gỡ ở đây, một chỗ. */
const khoaBenGoi = (khoa) => String(khoa || '').replace(/^hoSo:/, '');

/** Khoá dữ kiện ổn định của một khoá thô (fact sổ tay / trường khai / thuộc tính). Không biết ⇒ null. */
function factKeyCua(khoa) {
  const k = String(khoa || '').trim();
  if (!k) return null;
  const tv = tuVung();
  if (tv.khoa.has(k)) return { factKey: k, factKeyNguon: 'tu-vung@2' };
  if (tv.cu.has(k)) return { factKey: tv.cu.get(k), factKeyNguon: 'tu-vung@2' };
  if (k === 'chat_lieu' || k === 'vat_lieu') return tv.khoa.has('chatLieu') ? { factKey: 'chatLieu', factKeyNguon: 'tu-vung@2' } : null;
  if (truongKhai().has(k)) return { factKey: k, factKeyNguon: 'truong-khai' };
  return null;
}

const DAI_CHU_TOI_DA = 600;
const RE_DUONG_KINH = /(?:đường\s+kính|duong\s+kinh|(?<![\p{L}\d])diameter(?![\p{L}\d]))/iu;
const RE_DUONG_KINH_TRONG = /(?:đường\s+kính\s+(?:bên\s+)?trong|duong\s+kinh\s+(?:ben\s+)?trong|đường\s+kính\s+(?:lỗ\s+trong|cửa\s+nạp|cửa\s+thoát|cửa\s+hút)|(?<![\p{L}\d])(?:inner\s+diameter|internal\s+diameter|bore\s+diameter)(?![\p{L}\d]))/iu;
const RE_DUONG_KINH_NGOAI = /(?:đường\s+kính\s+(?:bên\s+)?ngoài|duong\s+kinh\s+(?:ben\s+)?ngoai|(?<![\p{L}\d])(?:outer\s+diameter|external\s+diameter)(?![\p{L}\d]))/iu;
const RE_REN = /(?:(?:tiêu\s+chuẩn|tieu\s+chuan|kiểu|kieu|loại|loai|bước|buoc|thông\s+số|thong\s+so|cỡ|co)\s+ren(?![\p{L}\d])|(?<![\p{L}\d])(?:ren\s+(?:trong|ngoài|ngoai|ống|ong|kết\s+nối|ket\s+noi|hệ|he)|thread(?:\s+(?:type|standard|size|pitch))?)(?![\p{L}\d])|(?:và|va|hoặc|hoac|[,/])\s*ren(?![\p{L}\d]))/iu;
const RE_NSX = /(?:nhà\s+sản\s+xuất|nha\s+san\s+xuat|hãng\s+sản\s+xuất|hang\s+san\s+xuat|(?<![\p{L}\d])(?:nsx|manufacturer)(?![\p{L}\d]))/iu;
const RE_NHAN_HIEU = /(?:nhãn\s+hiệu|nhan\s+hieu|thương\s+hiệu|thuong\s+hieu|(?<![\p{L}\d])(?:brand|trademark)(?![\p{L}\d]))/iu;
const RE_MAT_CAT = /(?:mặt\s+cắt|mat\s+cat|cross[\s-]?section)/iu;
const RE_HINH_DANG_DAC_THU = /(?:bên\s+trong|cắt\s+góc|hình\s+chữ\s+nhật|hình\s+thuôn)/iu;
const RE_KICH_THUOC = /(?:kích\s+thước|kich\s+thuoc|quy\s+cách\s+kích\s+thước|quy\s+cach\s+kich\s+thuoc|(?<![\p{L}\d])(?:dimensions?|sizes?)(?![\p{L}\d]))/iu;
const RE_CONG_DUNG = /(?:công\s+dụng\s+cụ\s+thể|cong\s+dung\s+cu\s+the|mục\s+đích\s+sử\s+dụng|muc\s+dich\s+su\s+dung|công\s+dụng\s+(?:chính|của\s+(?:hàng|sản\s+phẩm)|thực\s+tế)|công\s+dụng(?![\p{L}\d])|(?<![\p{L}\d])(?:application|intended\s+use|purpose)(?![\p{L}\d]))/iu;

const NHOM_DU_KIEN_PHU = [
  ['congSuat', /(?:công\s+suất|cong\s+suat|(?<![\p{L}\d])(?:power|wattage)(?![\p{L}\d]))/iu],
  ['dienAp', /(?:điện\s+áp|dien\s+ap|hiệu\s+điện\s+thế|(?<![\p{L}\d])voltage(?![\p{L}\d]))/iu],
  ['apSuat', /(?:áp\s+suất|ap\s+suat|(?<![\p{L}\d])pressure(?![\p{L}\d]))/iu],
  ['chatLieu', /(?:chất\s+liệu|chat\s+lieu|vật\s+liệu|vat\s+lieu|(?<![\p{L}\d])material(?![\p{L}\d]))/iu],
  ['khoiLuong', /(?:trọng\s+lượng|trong\s+luong|khối\s+lượng|khoi\s+luong|(?<![\p{L}\d])weight(?![\p{L}\d]))/iu],
  ['dungTich', /(?:dung\s+tích|dung\s+tich|thể\s+tích|the\s+tich|(?<![\p{L}\d])(?:capacity|volume)(?![\p{L}\d]))/iu],
  ['model', /(?<![\p{L}\d])(?:model|mã\s+hiệu|ma\s+hieu)(?![\p{L}\d])/iu],
  ['nhietDo', /(?:nhiệt\s+độ|nhiet\s+do|(?<![\p{L}\d])temperature(?![\p{L}\d]))/iu],
  ['tanSo', /(?:tần\s+số|tan\s+so|(?<![\p{L}\d])frequency(?![\p{L}\d]))/iu],
  ['dongDien', /(?:dòng\s+điện|dong\s+dien|(?<![\p{L}\d])current(?![\p{L}\d]))/iu],
];

/** Đếm số nhóm dữ kiện độc lập xuất hiện trong một câu hỏi tự do (tối đa 600 ký tự, ReDoS-safe). */
function demNhomDuKien(t) {
  const nhom = new Set();
  const coDkTrong = RE_DUONG_KINH_TRONG.test(t);
  const coDkNgoai = RE_DUONG_KINH_NGOAI.test(t);
  if (coDkTrong) nhom.add('duongKinhTrong');
  if (coDkNgoai) nhom.add('duongKinhNgoai');
  if (!coDkTrong && !coDkNgoai && RE_DUONG_KINH.test(t)) nhom.add('duongKinh');
  if (RE_REN.test(t)) nhom.add('ren');
  if (RE_NSX.test(t)) nhom.add('nhaSanXuat');
  if (RE_NHAN_HIEU.test(t)) nhom.add('nhanHieu');
  if (RE_CONG_DUNG.test(t)) nhom.add('congDung');
  if (RE_KICH_THUOC.test(t)) nhom.add('kichThuoc');
  for (const [ten, re] of NHOM_DU_KIEN_PHU) if (re.test(t)) nhom.add(ten);
  return nhom;
}

/** Câu hỏi tự do có đồng thời nhắc từ hai nhóm dữ kiện độc lập trở lên hay không. */
function laCauGopDaDuKien(chu) {
  const t = thuong(String(chu || '').slice(0, DAI_CHU_TOI_DA));
  if (!t) return false;
  return demNhomDuKien(t).size >= 2;
}

/** Câu LLM chỉ có chữ: dò khoá tu-vung theo nhãn (khớp trọn nhãn / cách đọc) và khuôn chữ phổ biến. Không chắc ⇒ null. */
function factKeyTheoChu(chu) {
  const cat = String(chu || '').slice(0, DAI_CHU_TOI_DA);
  const t = thuong(cat).replace(/[?.:]+$/g, '');
  if (!t) return null;
  const tv = tuVung();
  if (tv.theoNhan.has(t)) return tv.theoNhan.get(t);
  // Cổng chặn mặt cắt ngang (vd nhóm 39.16) và hình dạng/kích thước đặc thù: trả null NGAY, không rơi xuống tv.theoNhan.
  if (RE_MAT_CAT.test(t)) return null;
  if (RE_KICH_THUOC.test(t) && RE_HINH_DANG_DAC_THU.test(t)) return null;
  // Câu gộp hai hay nhiều dữ kiện độc lập ⇒ trả null ngay để không gán nhầm một khoá đơn lẻ.
  const nhom = demNhomDuKien(t);
  if (nhom.size >= 2) return null;
  if (nhom.has('duongKinhTrong')) return 'duongKinhTrong';
  if (nhom.has('duongKinhNgoai')) return 'duongKinhNgoai';
  if (nhom.has('ren')) return 'kieuRen';
  if (nhom.has('nhaSanXuat')) return 'nhaSanXuat';
  if (nhom.has('nhanHieu')) return 'nhanHieu';
  if (nhom.has('congDung')) return 'dungCho';
  if (nhom.has('kichThuoc')) return 'kichThuoc';
  let tot = null;
  for (const [nhan, k] of tv.theoNhan) {
    if (nhan.length >= 6 && ` ${t} `.includes(` ${nhan} `) && (!tot || nhan.length > tot.nhan.length)) tot = { nhan, k };
  }
  return tot ? tot.k : null;
}

module.exports = { khoaBenGoi, factKeyCua, factKeyTheoChu, laCauGopDaDuKien };
