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
const RE_DUONG_KINH = /(?:đường\s+kính|duong\s+kinh)/iu;
const RE_DUONG_KINH_TRONG = /(?:đường\s+kính\s+(?:bên\s+)?trong|duong\s+kinh\s+(?:ben\s+)?trong|đường\s+kính\s+(?:lỗ\s+trong|cửa\s+nạp|cửa\s+thoát|cửa\s+hút)|(?<![\p{L}\d])(?:inner\s+diameter|internal\s+diameter|bore\s+diameter)(?![\p{L}\d]))/iu;
const RE_DUONG_KINH_NGOAI = /(?:đường\s+kính\s+(?:bên\s+)?ngoài|duong\s+kinh\s+(?:ben\s+)?ngoai|(?<![\p{L}\d])(?:outer\s+diameter|external\s+diameter)(?![\p{L}\d]))/iu;
const RE_REN = /(?:(?:tiêu\s+chuẩn|tieu\s+chuan|kiểu|kieu|loại|loai|bước|buoc|thông\s+số|thong\s+so|cỡ|co)\s+ren(?![\p{L}\d])|(?<![\p{L}\d])(?:ren\s+(?:trong|ngoài|ngoai|ống|ong|kết\s+nối|ket\s+noi|hệ|he)|thread(?:\s+(?:type|standard|size|pitch))?)(?![\p{L}\d])|(?:và|va|hoặc|hoac|[,/])\s*ren(?![\p{L}\d]))/iu;
const RE_NSX = /(?:nhà\s+sản\s+xuất|nha\s+san\s+xuat|hãng\s+sản\s+xuất|hang\s+san\s+xuat|(?<![\p{L}\d])(?:nsx|manufacturer)(?![\p{L}\d]))/iu;
const RE_NHAN_HIEU = /(?:nhãn\s+hiệu|nhan\s+hieu|thương\s+hiệu|thuong\s+hieu|(?<![\p{L}\d])(?:brand|trademark)(?![\p{L}\d]))/iu;
const RE_MAT_CAT = /(?:mặt\s+cắt|mat\s+cat|cross[\s-]?section)/iu;
const RE_HINH_DANG_DAC_THU = /(?:bên\s+trong|cắt\s+góc|hình\s+chữ\s+nhật|hình\s+thuôn)/iu;
const RE_KICH_THUOC = /(?:kích\s+thước|kich\s+thuoc|quy\s+cách\s+kích\s+thước|quy\s+cach\s+kich\s+thuoc|hình\s+dạng|hinh\s+dang|(?<![\p{L}\d])(?:dimensions?|sizes?)(?![\p{L}\d]))/iu;
const RE_CONG_DUNG = /(?:công\s+dụng\s+cụ\s+thể|cong\s+dung\s+cu\s+the|mục\s+đích\s+sử\s+dụng|muc\s+dich\s+su\s+dung|công\s+dụng\s+(?:chính|của\s+(?:hàng|sản\s+phẩm)|thực\s+tế)|công\s+dụng(?![\p{L}\d])|(?<![\p{L}\d])(?:application|intended\s+use|purpose)(?![\p{L}\d]))/iu;

/** Câu LLM chỉ có chữ: dò khoá tu-vung theo nhãn (khớp trọn nhãn / cách đọc) và khuôn chữ phổ biến. Không chắc ⇒ null. */
function factKeyTheoChu(chu) {
  const cat = String(chu || '').slice(0, DAI_CHU_TOI_DA);
  const t = thuong(cat).replace(/[?.:]+$/g, '');
  if (!t) return null;
  const tv = tuVung();
  if (tv.theoNhan.has(t)) return tv.theoNhan.get(t);
  // Câu gộp hai dữ kiện độc lập ⇒ không gắn nhầm một khoá đơn lẻ (để bộ lọc câu gộp xét đủ điều kiện).
  const coDk = RE_DUONG_KINH.test(t);
  const coRen = RE_REN.test(t);
  if (coDk && coRen) return null;
  const coNsx = RE_NSX.test(t);
  const coNhan = RE_NHAN_HIEU.test(t);
  if (coNsx && coNhan) return null;
  const coDkTrong = RE_DUONG_KINH_TRONG.test(t);
  const coDkNgoai = RE_DUONG_KINH_NGOAI.test(t);
  if (coDkTrong && coDkNgoai) return null;
  if (coDkTrong) return 'duongKinhTrong';
  if (coDkNgoai) return 'duongKinhNgoai';
  if (coRen) return 'kieuRen';
  if (coNsx) return 'nhaSanXuat';
  if (coNhan) return 'nhanHieu';
  if (RE_CONG_DUNG.test(t)) return 'dungCho';
  if (RE_KICH_THUOC.test(t) && !RE_MAT_CAT.test(t) && !RE_HINH_DANG_DAC_THU.test(t)) return 'kichThuoc';
  let tot = null;
  for (const [nhan, k] of tv.theoNhan) {
    if (nhan.length >= 6 && ` ${t} `.includes(` ${nhan} `) && (!tot || nhan.length > tot.nhan.length)) tot = { nhan, k };
  }
  return tot ? tot.k : null;
}

module.exports = { factKeyCua, factKeyTheoChu };
