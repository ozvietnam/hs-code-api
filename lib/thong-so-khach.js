/**
 * Thông số bên gọi gửi dạng ĐỐI TƯỢNG (#2517): Cổng OZ chuyển `thongSo` của ERP xuống `/api/classify` thành `attributes`
 * (vd `{ congSuat: "15 kW", dienAp: "380V", tanSo: "50Hz" }` hoặc khoá tiếng Việt `{ "Công suất": "2.2W" }`). Trước đây
 * các khoá này nằm trong `attrs` nhưng KHÔNG đi vào chữ mà động cơ đọc (`specs`, `productText`) ⇒ cổng chốt dòng 8 số
 * hỏi lại khách "Công suất (định mức)…?" dù khách đã ghi 15 kW.
 *
 * Hàm này dựng MỘT chuỗi "Nhãn: giá trị; …" từ các khoá không phải trường chuẩn. Chuỗi là chữ GỐC của khách (chỉ đổi
 * khoá thành nhãn), nên được dùng làm chữ mô tả hàng cho các cổng tất định; đưa vào prompt LLM thì sau cờ
 * HS_THONG_SO_VAO_HO_SO (L1).
 */
const TRUONG_CHUAN = new Set([
  'tenHang', 'name', 'productName', 'chatLieu', 'material', 'congDung', 'purpose', 'customerDescription', 'chucNang',
  'nameZh', 'tenHangZh', 'specs', 'technicalSpec', 'facts', 'supplierHs', 'imageTexts', 'dinhDanh', 'tier', 'auto', 'debug',
  'thongSoKhach', 'boQuaCache', 'duKien',
]);
// Nhãn tiếng Việt cho khoá camelCase hay gặp (khoá lạ thì tách chữ hoa thành từ).
const NHAN = {
  congSuat: 'Công suất', dienAp: 'Điện áp', tanSo: 'Tần số', dongDien: 'Dòng điện', soPha: 'Số pha', tocDo: 'Tốc độ',
  kichThuoc: 'Kích thước', chieuDai: 'Chiều dài', chieuRong: 'Chiều rộng', chieuDay: 'Chiều dày', duongKinh: 'Đường kính',
  duongKinhTrong: 'Đường kính trong', duongKinhNgoai: 'Đường kính ngoài',
  trongLuong: 'Trọng lượng', khoiLuong: 'Khối lượng', dungTich: 'Dung tích', apSuat: 'Áp suất', nhietDo: 'Nhiệt độ',
  mauSac: 'Màu sắc', model: 'Model', brand: 'Thương hiệu', thuongHieu: 'Thương hiệu', nhanHieu: 'Nhãn hiệu',
  nhaSanXuat: 'Nhà sản xuất', xuatXu: 'Xuất xứ',
  ren: 'Ren', kieuRen: 'Kiểu ren', tieuChuanRen: 'Tiêu chuẩn ren',
  // ERP gói câu trả lời của khách vào `thongSo.evidence` từ 29/10 (#2517 bổ sung) — trước đây không chỗ nào đọc.
  evidence: 'Khách trả lời', bangChung: 'Khách trả lời',
  voltage: 'Điện áp', power: 'Công suất', frequency: 'Tần số', weight: 'Trọng lượng', size: 'Kích thước',
};

function nhanCua(k) {
  if (NHAN[k]) return NHAN[k];
  try {
    const REG = require('../data/attributes.json').attributes || {};
    for (const def of Object.values(REG)) {
      if ((def.aliases || []).includes(k) && def.labelVi) return def.labelVi;
    }
    if (REG[k]?.labelVi) return REG[k].labelVi;
  } catch { /* bảng thuộc tính tuỳ chọn */ }
  // Khoá đã là nhãn tiếng Việt ("Công suất") hoặc camelCase lạ ("soVong" → "so Vong")
  return /\s|[^\x00-\x7F]/.test(k) ? k : k.replace(/([a-z])([A-Z])/g, '$1 $2');
}

function giaTriChu(v) {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v).trim();
  if (Array.isArray(v)) return v.map(giaTriChu).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const gt = v.valueVi ?? v.giaTri ?? v.value;
    const dv = v.donVi ?? v.unit;
    if (gt != null) return `${giaTriChu(gt)}${dv ? ` ${dv}` : ''}`.trim();
  }
  return '';
}

/** thongSoKhach(body) → chuỗi "Nhãn: giá trị; …" (≤ 1500 ký tự) hoặc null. */
function thongSoKhach(body) {
  const phan = [];
  const them = (obj) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    for (const [k, v] of Object.entries(obj)) {
      if (TRUONG_CHUAN.has(k)) continue;
      const g = giaTriChu(v);
      const daiToiDa = k === 'evidence' || k === 'bangChung' ? 1200 : 400;
      if (!g) continue;
      if (g.length > daiToiDa) { phan.push(`${nhanCua(k)}: ${g.slice(0, daiToiDa)}…`); continue; }
      phan.push(`${nhanCua(k)}: ${g}`);
    }
  };
  them(body?.attributes);
  if (typeof body?.thongSo === 'string' && body.thongSo.trim()) phan.push(body.thongSo.trim().slice(0, 1500));
  else them(body?.thongSo);
  const out = [...new Set(phan)].join('; ');
  return out ? out.slice(0, 1500) : null;
}

const DON_VI_KY_THUAT = /(\d+(?:[.,]\d+)?\s*(?:kw|kva|w|v|kv|hz|a|ma|mah|mm|cm|m|kg|g|l|ml|cc|cm3|bar|mpa|psi|rpm|vòng\/phút|°c|inch|")(?![\p{L}\d]))/giu;

/** Cụm số + đơn vị kỹ thuật có trong chữ gốc mà chữ rút gọn đã bỏ (#2695: "2.2w" rơi khỏi tên chuẩn). */
function cumKyThuatBiRoi(goc, rutGon) {
  const g = String(goc || '');
  const r = String(rutGon || '').toLowerCase().replace(/\s+/g, '');
  const ds = [];
  for (const m of g.matchAll(DON_VI_KY_THUAT)) {
    const cum = m[1].trim();
    if (!r.includes(cum.toLowerCase().replace(/\s+/g, ''))) ds.push(cum);
  }
  return [...new Set(ds)];
}

/** Nối cụm kỹ thuật bị rơi vào `queryUnderstanding.searchTextVi` của phản hồi (#2695). Lỗi bất kỳ ⇒ để nguyên. */
function noiCumKyThuat(kq, attrs) {
  try {
    const qu = kq?.queryUnderstanding;
    if (!qu || typeof qu.searchTextVi !== 'string' || !qu.searchTextVi) return kq;
    const bo = cumKyThuatBiRoi([attrs?.tenHang, attrs?.specs, attrs?.thongSoKhach].filter(Boolean).join(' '), qu.searchTextVi);
    if (bo.length) qu.searchTextVi = `${qu.searchTextVi} ${bo.join(' ')}`;
  } catch { /* giữ nguyên phản hồi */ }
  return kq;
}

module.exports = { thongSoKhach, cumKyThuatBiRoi, noiCumKyThuat, nhanCua };
