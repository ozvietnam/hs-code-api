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

/** Câu LLM chỉ có chữ: dò khoá tu-vung theo nhãn (khớp trọn nhãn / cách đọc). Không chắc ⇒ null. */
function factKeyTheoChu(chu) {
  const t = thuong(chu).replace(/[?.:]+$/g, '');
  if (!t) return null;
  const tv = tuVung();
  if (tv.theoNhan.has(t)) return tv.theoNhan.get(t);
  let tot = null;
  for (const [nhan, k] of tv.theoNhan) {
    if (nhan.length >= 6 && ` ${t} `.includes(` ${nhan} `) && (!tot || nhan.length > tot.nhan.length)) tot = { nhan, k };
  }
  return tot ? tot.k : null;
}

module.exports = { factKeyCua, factKeyTheoChu };
