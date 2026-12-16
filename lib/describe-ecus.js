// Pha 3 — Sinh mô tả ECUS (M8) từ attrs + mã HS đã chốt. Tái dùng compose + validator sẵn có.
// buildEcus(hs, attrs) → { description, level, score, missing }
// Chủ yếu FREE (composeCustomsDescription), validator chấm compliance TT39 + cờ field thiếu.

const { composeCustomsDescription } = require('./describe-compose');
const { validateDeclaration } = require('./declaration-validator');
const { getCountryByAlpha2, getCountryByName } = require('./compliance-data');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const MOI_CHUAN = `Mới 100${KY_TU_PHAN_TRAM}`;
const TINH_TRANG_MAP = new Map([
  [MOI_CHUAN.toLowerCase(), MOI_CHUAN],
  ['đã qua sử dụng', 'Đã qua sử dụng'],
  ['tân trang', 'Tân trang'],
  ['mới đã mở hộp', 'Mới đã mở hộp'],
  ['mới chưa qua sử dụng', 'Mới chưa qua sử dụng'],
  ['mới 100 phần trăm', 'Mới 100 phần trăm'],
]);
const ORIGIN_EMPTY_RE = /^(?:không rõ|khong ro|chưa rõ|chua ro|unknown|n\/a|none|null|undefined|-|--|\?)$/iu;
const HIEU_IN_TEXT_RE = /(?:nhãn\s*hiệu|thương\s*hiệu|(?<![\p{L}])(?<!(?:tín|ký|kí|mã|số|dấu)\s)hiệu)\s*[:#]?\s*([^,;\n]+)/iu;
const MODEL_IN_TEXT_RE = /\bmodel\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\-./_]{1,})/iu;
const NSX_IN_TEXT_RE = /\b(?:NSX|năm\s*(?:sản\s*xuất|SX))\s*[:#]?\s*(\d{4})\b/iu;
const MOI_TU_CAU_RE = new RegExp(`(?:mới|moi)\\s*100(?:\\s*${KY_TU_PHAN_TRAM}|\\s+phần\\s+trăm)|\\bbrand\\s+new\\b|\\bnew\\s*100\\s*${KY_TU_PHAN_TRAM}`, 'iu');
const CU_TU_CAU_RE = /(?:đã qua sử dụng|(?<!\p{L})cũ(?!\p{L})|tân trang|\bused\b)/iu;

function strTrim(v) {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
}

function chuanHoaXuatXu(attrs = {}) {
  const ts = attrs.thongSo && typeof attrs.thongSo === 'object' ? attrs.thongSo : null;
  if (attrs.xuatXu && typeof attrs.xuatXu === 'object') {
    const code = strTrim(attrs.xuatXu.code);
    const nameVi = strTrim(attrs.xuatXu.nameVi) || (code ? (getCountryByAlpha2(code)?.nameVi || code) : '');
    if (code || nameVi) return { ...(code ? { code } : {}), ...(nameVi ? { nameVi } : {}) };
    return null;
  }
  const rawOrigin = strTrim(
    (typeof attrs.xuatXu === 'string' ? attrs.xuatXu : '')
    || attrs.origin
    || attrs.nuocXuatXu
    || attrs.countryOfOrigin
    || ts?.xuatXu
    || ts?.origin,
  );
  if (!rawOrigin || ORIGIN_EMPTY_RE.test(rawOrigin)) return null;
  const hit = getCountryByAlpha2(rawOrigin) || getCountryByName(rawOrigin);
  return hit
    ? { code: hit.alpha2, nameVi: hit.nameVi }
    : { code: rawOrigin.slice(0, 2).toUpperCase(), nameVi: rawOrigin };
}

function chuanHoaTinhTrang(attrs = {}) {
  const ts = attrs.thongSo && typeof attrs.thongSo === 'object' ? attrs.thongSo : null;
  const rawVal = strTrim(attrs.condition ?? attrs.tinhTrang ?? ts?.tinhTrang ?? ts?.condition);
  if (rawVal) {
    const norm = TINH_TRANG_MAP.get(rawVal.toLowerCase()) || rawVal;
    return { value: norm, defaulted: false };
  }
  const blob = [attrs.tenHang, attrs.tenHangGoc, attrs.specs, attrs.thongSoKhach].filter(Boolean).join(' ');
  if (CU_TU_CAU_RE.test(blob)) {
    return { value: /tân trang/iu.test(blob) ? 'Tân trang' : 'Đã qua sử dụng', defaulted: false };
  }
  if (MOI_TU_CAU_RE.test(blob)) {
    return { value: MOI_CHUAN, defaulted: false };
  }
  return { value: MOI_CHUAN, defaulted: true };
}

function rutVeDacTinhBiRoi(attrs, { tenHang, brand, model, nsx, existingSpecs }) {
  const nguon = strTrim(attrs.tenHangGoc);
  if (!nguon) return [];
  const tenLower = String(tenHang || '').toLowerCase();
  const specsJoined = existingSpecs.map((s) => String(s).toLowerCase()).join(' | ');
  const parts = nguon.split(/[,;\n]+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const low = part.toLowerCase();
    if (tenLower && (tenLower === low || tenLower.includes(low))) continue;
    if (brand && low.includes(brand.toLowerCase())) continue;
    if (model && low.includes(model.toLowerCase())) continue;
    if (nsx && (NSX_IN_TEXT_RE.test(part) || low === String(nsx).toLowerCase())) continue;
    if (MOI_TU_CAU_RE.test(part) || /^xuất xứ\b/iu.test(part)) continue;
    if (specsJoined.includes(low)) continue;
    out.push(part);
  }
  return out;
}

function attrsToDeclarationWithMeta(attrs = {}) {
  const ts = attrs.thongSo && typeof attrs.thongSo === 'object' ? attrs.thongSo : null;
  const tenHang = attrs.tenHang || null;
  const nguonChu = [attrs.tenHangGoc, attrs.thongSoKhach, attrs.specs].filter(Boolean).join('; ');
  const hieuMatch = HIEU_IN_TEXT_RE.exec(nguonChu);
  const modelMatch = MODEL_IN_TEXT_RE.exec(nguonChu);
  const nsxMatch = NSX_IN_TEXT_RE.exec([tenHang, nguonChu].filter(Boolean).join('; '));

  const nhanHieu = strTrim(
    attrs.brand || attrs.nhanHieu || attrs.hieu || attrs.thuongHieu
    || ts?.brand || ts?.nhanHieu || ts?.hieu || ts?.thuongHieu
    || (hieuMatch ? hieuMatch[1] : ''),
  ) || null;
  const model = strTrim(
    attrs.model || attrs.modelNo || attrs.kyHieu || attrs.maModel
    || ts?.model || ts?.modelNo || ts?.kyHieu
    || (modelMatch ? modelMatch[1] : ''),
  ) || null;
  const nsx = strTrim(
    attrs.nsx ?? attrs.namSanXuat ?? attrs.namSx ?? attrs.nhaSanXuat ?? attrs.manufacturer
    ?? ts?.nsx ?? ts?.namSanXuat ?? ts?.nhaSanXuat
    ?? (nsxMatch ? nsxMatch[1] : ''),
  ) || null;

  const baseSpecs = attrs.specs ? [String(attrs.specs)] : (Array.isArray(attrs.thongSoKyThuat) ? [...attrs.thongSoKyThuat] : []);
  const rescuedTraits = rutVeDacTinhBiRoi(attrs, {
    tenHang,
    brand: nhanHieu,
    model,
    nsx,
    existingSpecs: baseSpecs,
  });
  const thongSoKyThuat = [...baseSpecs];
  for (const trait of rescuedTraits) {
    if (!thongSoKyThuat.some((s) => String(s).toLowerCase() === trait.toLowerCase())) {
      thongSoKyThuat.push(trait);
    }
  }
  if (nsx && !String(tenHang || '').toLowerCase().includes(nsx.toLowerCase())
      && !thongSoKyThuat.some((s) => String(s).toLowerCase().includes(nsx.toLowerCase()))) {
    thongSoKyThuat.push(`NSX: ${nsx}`);
  }

  const tt = chuanHoaTinhTrang(attrs);
  const decl = {
    tenHang,
    nhanHieu,
    model,
    thanhPhanCauTao: attrs.chatLieu || attrs.thanhPhanCauTao || null,
    thongSoKyThuat,
    congDung: attrs.congDung || null,
    quyCach: attrs.quyCach || null,
    xuatXu: chuanHoaXuatXu(attrs),
    tinhTrang: tt.value,
    tinhTrangDefaulted: tt.defaulted,
    donViTinh: attrs.unit || attrs.donViTinh || 'Cái',
  };
  return {
    decl,
    meta: {
      brand: nhanHieu,
      model,
      nsx,
      distinguishingTraits: rescuedTraits,
    },
  };
}

function attrsToDeclaration(attrs = {}) {
  return attrsToDeclarationWithMeta(attrs).decl;
}

function buildEcus(hs, attrs = {}) {
  const { decl, meta } = attrsToDeclarationWithMeta(attrs);
  const description = composeCustomsDescription(decl);
  let compliance = { level: 'UNKNOWN', score: null, missingRequired: [] };
  try {
    const extraDesc = [attrs.congDung, attrs.tenHangGoc, attrs.specs, attrs.thongSoKhach].filter(Boolean).join('; ');
    compliance = validateDeclaration(decl, hs, {
      brand: meta.brand,
      model: meta.model,
      nsx: meta.nsx,
      distinguishingTraits: meta.distinguishingTraits,
      customerDescription: extraDesc || undefined,
    });
  } catch { /* validator có thể kén dữ kiện — giữ description FREE */ }
  return {
    description,
    level: compliance.level,
    score: compliance.score,
    missing: compliance.missingRequired || [],
  };
}

module.exports = { buildEcus, attrsToDeclaration };
