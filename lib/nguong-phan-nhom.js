/**
 * Ngưỡng số ghi trong TÊN phân nhóm 6 số (biểu thuế, nguyên văn) — cổng chặn chốt dòng 8 số trái ngưỡng.
 *
 * VÌ SAO (#2694, #2695, rà 05/12/2026): 508/659 phân nhóm có ngưỡng số trong tên ("Công suất không quá 750 W",
 * "Ở dạng cuộn có chiều rộng không quá 20 cm"…) mà dữ liệu chốt dòng (sổ tay, ranh giới) không mang ngưỡng đó.
 * Khi bước trước đưa nhầm vào phân nhóm (vd động cơ DC 2,2 W vào 8501.31), `chotDong8` vẫn chốt luôn dòng 8 số
 * (85013170) vì dòng chỉ có điều kiện tên loại "Động cơ". Đo trên `main` 05/12: 113 ca / 54 phân nhóm chốt sai.
 *
 * LUẬT CỦA CỔNG (chỉ chặn chiều an toàn — biến CHOT sai thành KHONG_THE_CHOT, không bao giờ tự chốt):
 *  1. Ngưỡng TƯỜNG MINH: tên phân nhóm có cụm "<trên|không quá|dưới|từ> N <đơn vị>" (một đại lượng duy nhất,
 *     có thể kèm "nhưng không quá M") ⇒ khoảng hợp lệ.
 *  2. Ngưỡng NGẦM "… khác": tên nút cha 1 gạch (hoặc chính phân nhóm) dạng "<danh từ> … khác" và một phân nhóm
 *     anh em ĐỨNG TRƯỚC cùng nhóm 4 số có tên thuần "<danh từ> có <đại lượng> không quá X" (vd 8501.10 "Động cơ có
 *     công suất không quá 37,5 W" ⇒ "Động cơ một chiều khác" của 8501.31 ngầm đòi > 37,5 W). Chỉ áp khi mô tả hàng
 *     có chính danh từ đó và không thuộc vế thứ hai sau dấu ";" của tên nút cha (vd "máy phát điện một chiều").
 *  3. Chỉ kết luận TRÁI khi đọc được giá trị cùng đại lượng trong mô tả (có từ khoá đại lượng đứng gần, hoặc là giá
 *     trị duy nhất của đại lượng không nhập nhằng như W/cc/decitex) và MỌI giá trị đọc được đều trái. Đọc không ra ⇒
 *     không kết luận (giữ hành vi cũ).
 * Đại lượng bỏ qua có chủ đích: %, vòng xoắn, số chỗ… (dễ nhầm nghĩa) — thêm sau khi có ca.
 */
const T = require('./hs-tree.js');

const LOP = {
  congSuat: { donVi: { w: 1, kw: 1000 }, tuKhoa: ['công suất', 'cong suat', 'power', 'output'], duyNhat: true },
  dienAp: { donVi: { v: 1, kv: 1000 }, tuKhoa: ['điện áp', 'dien ap', 'voltage'], duyNhat: false },
  xiLanh: { donVi: { cc: 1, cm3: 1 }, tuKhoa: ['xi lanh', 'xilanh', 'dung tích', 'phân khối'], duyNhat: true },
  theTich: { donVi: { 'lít': 1, l: 1, ml: 0.001 }, tuKhoa: ['dung tích', 'thể tích', 'chứa'], duyNhat: false },
  khoiLuong: { donVi: { g: 0.001, kg: 1, 'tấn': 1000 }, tuKhoa: ['khối lượng', 'trọng lượng', 'nặng', 'tịnh', 'cân tối đa', 'khả năng cân', 'tối đa', 'cả bì', 'không tải'], duyNhat: false },
  chieuDai: { donVi: { mm: 1, cm: 10, m: 1000 }, tuKhoa: [], duyNhat: false },
  dinhLuong: { donVi: { 'g/m2': 1, 'g/m²': 1 }, tuKhoa: ['định lượng', 'trọng lượng'], duyNhat: true },
  doManh: { donVi: { decitex: 1, dtex: 1 }, tuKhoa: ['độ mảnh', 'decitex'], duyNhat: true },
};
// Từ khoá chiều dài lấy theo chính tên phân nhóm (rộng / dày / đường kính / ngang / dài) — "kích thước 5x5x2cm" không được
// coi là chiều rộng.
const TU_CHIEU_DAI = ['chiều rộng', 'khổ rộng', 'rộng', 'chiều dày', 'dày', 'đường kính', 'chiều ngang', 'ngang', 'chiều dài', 'dài', 'nhỏ nhất'];

const DV_RE = 'g\\/m2|g\\/m²|decitex|dtex|kw|kv|cm3|cc|mm|cm|ml|lít|kg|tấn|w|v|g|l|m';
const OP_RE = 'không quá|không vượt quá|không dưới|tối thiểu|tối đa|trên|dưới|từ';
const SO_RE = '\\d+(?:[.,]\\d+)*';

function lopCua(dv) {
  for (const [ten, l] of Object.entries(LOP)) if (Object.prototype.hasOwnProperty.call(l.donVi, dv)) return ten;
  return null;
}

/** "1.000" → 1000 · "37,5" → 37.5 · "3.5" → 3.5 (dấu chấm chỉ là phân cách nghìn khi đúng nhóm 3 chữ số). */
function docSo(s) {
  const t = String(s);
  if (/^\d{1,3}(\.\d{3})+$/.test(t) && !t.includes(',')) return Number(t.replace(/\./g, ''));
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(t);
}

const thuong = (s) => String(s || '').toLowerCase().normalize('NFC');
const ten = (id) => thuong(T.nodeOf(id)?.tenVi).replace(/^[-\s–]+/, '').replace(/\s*[:：.]\s*$/, '').trim();

/** Các ràng buộc số trong một tên nút: [{lop, op, x, chu}] — chỉ nhận khi CHỈ MỘT đại lượng. */
function rangBuocTen(tenNut) {
  const re = new RegExp(`(${OP_RE})\\s*(${SO_RE})\\s*(${DV_RE})(?![\\p{L}\\d])`, 'giu');
  const ds = [];
  for (const m of tenNut.matchAll(re)) {
    const dv = m[3].toLowerCase();
    const lop = lopCua(dv);
    if (!lop) return [];
    const x = docSo(m[2]) * LOP[lop].donVi[dv];
    if (!Number.isFinite(x)) return [];
    const opChu = m[1];
    const op = /không quá|không vượt quá|tối đa/.test(opChu) ? '<=' : /dưới/.test(opChu) && !/không dưới/.test(opChu) ? '<'
      : /trên/.test(opChu) ? '>' : '>=';
    ds.push({ lop, op, x, chu: m[0] });
  }
  if (!ds.length || new Set(ds.map((d) => d.lop)).size !== 1) return [];
  return ds;
}

function tuKhoaChieuDai(tenNut) {
  return TU_CHIEU_DAI.filter((k) => tenNut.includes(k));
}

/** Giá trị cùng đại lượng đọc được trong mô tả hàng (đơn vị chuẩn của lớp). */
function giaTriTrongMoTa(moTa, lop, tuKhoa) {
  const re = new RegExp(`(${SO_RE})\\s*(${DV_RE})(?![\\p{L}\\d])`, 'giu');
  const tatCa = [];
  for (const m of moTa.matchAll(re)) {
    const dv = m[2].toLowerCase();
    if (lopCua(dv) !== lop) continue;
    // "5x5x2cm": số đứng sau dấu x là một chiều của kích thước, không phải đại lượng có tên
    const truoc = moTa.slice(Math.max(0, m.index - 32), m.index);
    if (/[x×*]\s*$/.test(truoc)) continue;
    // "trên 1.000 cc", "không quá 750 W": câu GIỚI HẠN (thường chép từ tên biểu thuế), không phải thông số đo của hàng
    // ("tối đa 50 kg" của cân là số đo khả năng cân, KHÔNG phải câu giới hạn ⇒ không có trong danh sách này)
    if (/(?:không quá|không vượt quá|không dưới|trên|dưới|từ|nhưng|đến|tới|-)\s*$/u.test(truoc)) continue;
    const v = docSo(m[1]) * LOP[lop].donVi[dv];
    if (!Number.isFinite(v)) continue;
    tatCa.push({ v, coTuKhoa: tuKhoa.some((k) => truoc.includes(k)) });
  }
  const coTu = tatCa.filter((g) => g.coTuKhoa);
  if (coTu.length) return coTu.map((g) => g.v);
  if (LOP[lop].duyNhat && tatCa.length === 1) return [tatCa[0].v];
  return [];
}

const thoa = (v, r) => (r.op === '<=' ? v <= r.x : r.op === '<' ? v < r.x : r.op === '>' ? v > r.x : v >= r.x);

/** Ràng buộc ngầm "… khác" (luật 2). */
function rangBuocNgam(s6, moTa) {
  const h4 = s6.slice(0, 4);
  const cha = T.chaTang(s6);
  const chuoi = [s6, cha].filter((id) => id && id !== h4);
  for (const id of chuoi) {
    const tenId = ten(id);
    if (!/\bkhác\b/u.test(tenId)) continue;
    // Nút ở tầng ngay dưới nhóm 4 số (1 gạch): là chính id hoặc tổ tiên của nó
    const tang1 = T.chaTang(id) === h4 ? id : null;
    if (!tang1) continue;
    const anhEm = T.conTang(h4) || [];
    const idx = anhEm.indexOf(tang1);
    for (const sib of anhEm.slice(0, Math.max(0, idx))) {
      const tenSib = ten(sib);
      const m = /^(.{3,40}?)\s+có\s+(.{3,40}?)\s+(không quá|không vượt quá)\s+/u.exec(tenSib);
      if (!m) continue;
      const rb = rangBuocTen(tenSib);
      if (rb.length !== 1 || rb[0].op !== '<=') continue;
      const danhTu = m[1].trim();
      const veDau = tenId.split(';')[0];
      if (!veDau.startsWith(danhTu)) continue;
      if (!moTa.includes(danhTu)) continue;
      const veSau = tenId.split(';').slice(1).join(';').trim();
      const dauVeSau = veSau.split(/\s+/).slice(0, 2).join(' ');
      if (dauVeSau && moTa.includes(dauVeSau)) continue;
      return { rb: { ...rb[0], op: '>', ngam: true }, nguon: sib, trich: T.nodeOf(sib)?.tenVi, tuNut: id };
    }
  }
  return null;
}

/**
 * kiemNguongPhanNhom(s6, productText) → null (không kết luận) | { trai: true, giaTri, rangBuoc, nguon, trich, deXuat }
 */
function kiemNguongPhanNhom(s6, productText) {
  try {
    const code = String(s6 || '').replace(/\D/g, '').slice(0, 6);
    if (code.length !== 6 || !T.nodeOf(code)) return null;
    const moTa = thuong(productText);
    if (!moTa.trim()) return null;
    const dsRb = [];
    const tenPn6 = ten(code);
    for (const rb of rangBuocTen(tenPn6)) dsRb.push({ rb, nguon: code, trich: T.nodeOf(code)?.tenVi });
    const ngam = rangBuocNgam(code, moTa);
    if (ngam) dsRb.push(ngam);
    for (const { rb, nguon, trich } of dsRb) {
      const tenNguon = ten(nguon);
      const tuKhoa = rb.lop === 'chieuDai' ? tuKhoaChieuDai(tenNguon) : LOP[rb.lop].tuKhoa;
      if (rb.lop === 'chieuDai' && !tuKhoa.length) continue;
      const gt = giaTriTrongMoTa(moTa, rb.lop, tuKhoa);
      if (!gt.length) continue;
      if (gt.every((v) => !thoa(v, rb))) {
        return {
          trai: true, giaTri: gt, rangBuoc: { lop: rb.lop, op: rb.op, x: rb.x, ngam: Boolean(rb.ngam) },
          nguon: `tieuDe.${nguon}`, trich, deXuat: rb.ngam ? nguon : null,
        };
      }
    }
    return null;
  } catch {
    return null; // lỗi đọc cây ⇒ không kết luận, giữ hành vi cũ
  }
}

module.exports = { kiemNguongPhanNhom, rangBuocTen, giaTriTrongMoTa, docSo };
