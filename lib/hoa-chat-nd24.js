/**
 * Bộ máy tất định đánh giá chính sách hóa chất theo mã CAS và nồng độ (HoaChatPolicyEngineV2026).
 *
 * Căn cứ pháp lý hiện hành từ 17/01/2026:
 * - Luật Hóa chất 69/2025/QH15 (hiệu lực 01/01/2026)
 * - Nghị định 24/2026/NĐ-CP (4 Phụ lục danh mục hóa chất, 1.387 dòng)
 * - Nghị định 26/2026/NĐ-CP (Điều 6 khai báo NSW; Điều 10, 14, 15, 21, 29 quản lý danh mục & miễn trừ)
 * - Thông tư 01/2026/TT-BCT (phân cấp thẩm quyền PL III, Phụ lục XIX công bố hóa chất nguy hiểm trong sản phẩm)
 *
 * Tách biệt 2 trục độc lập:
 * - Trục A (trackA_khaiBaoNsw): Chương HS 28-29 cho khai báo hóa chất nhập khẩu qua 1CQG (Điều 6 NĐ 26/2026/NĐ-CP).
 * - Trục B (trackB_danhMucNd24): Mã CAS + hàm lượng khối lượng + mục đích nhập khẩu + ngoại lệ thành phẩm Điều 21 khoản 6.
 */
const fs = require('fs');
const path = require('path');
const { dataReadPath } = require('./data-paths');

const CHEM_SCOPE_CHAPTERS = Object.freeze(new Set(['28', '29', '32', '34', '35', '36', '38']));
const MIXTURE_CHAPTERS = Object.freeze(new Set(['32', '34', '35', '38']));
const TRACK_A_CHAPTERS = Object.freeze(new Set(['28', '29']));

const PRODUCT_CATEGORY_VALUES = Object.freeze([
  'NGUYEN_LIEU_HOA_CHAT',
  'SON_MUC_IN_THANH_PHAM',
  'VAT_LIEU_XAY_DUNG',
  'KEO_DAN_TAY_RUA_GIA_DUNG',
  'XANG_DAU_NAPHTA_CHE_BIEN',
  'DUOC_MY_THUC_PHAM_DIET_KHUAN',
  'THUC_AN_THU_Y_BVTV_PHAN_BON',
  'PIN_AC_QUY_THIET_BI_YTE_THI_NGHIEM',
  'UNKNOWN',
]);

const EXEMPT_PRODUCT_DIEU21_K6 = Object.freeze({
  DUOC_MY_THUC_PHAM_DIET_KHUAN: {
    diem: 'a',
    nhanVi: 'dược phẩm; chế phẩm diệt khuẩn, diệt côn trùng; thực phẩm; mỹ phẩm',
  },
  THUC_AN_THU_Y_BVTV_PHAN_BON: {
    diem: 'b',
    nhanVi: 'thức ăn chăn nuôi/thủy sản; thuốc thú y; thuốc BVTV; phân bón hỗn hợp/hữu cơ/sinh học',
  },
  SON_MUC_IN_THANH_PHAM: {
    diem: 'c',
    nhanVi: 'sơn, mực in thành phẩm',
  },
  VAT_LIEU_XAY_DUNG: {
    diem: 'c',
    nhanVi: 'vật liệu xây dựng',
  },
  KEO_DAN_TAY_RUA_GIA_DUNG: {
    diem: 'd',
    nhanVi: 'sản phẩm sử dụng trong lĩnh vực gia dụng (keo dán, sản phẩm tẩy rửa, hóa mỹ phẩm)',
  },
  XANG_DAU_NAPHTA_CHE_BIEN: {
    diem: 'đ',
    nhanVi: 'xăng, dầu; condensate, naphta sử dụng trong chế biến xăng dầu',
  },
  PIN_AC_QUY_THIET_BI_YTE_THI_NGHIEM: {
    diem: 'e',
    nhanVi: 'pin, ắc quy, thiết bị y tế, thiết bị thí nghiệm',
  },
});

/** Điều 21 khoản 6 26/2026/NĐ-CP, nói gọn cho người đọc. */
const CAU_MIEN_THANH_PHAM = 'thành phẩm như dược phẩm, mỹ phẩm, sơn, mực in, keo dán và chất tẩy rửa gia dụng, thuốc bảo vệ thực vật, pin, ắc quy';

const EXEMPT_PRODUCT_CATEGORIES = Object.freeze(new Set(Object.keys(EXEMPT_PRODUCT_DIEU21_K6)));

const CAS_EXACT_RE = /^\d{2,7}-\d{2}-\d$/;
const CAS_SCAN_RE = /\b(\d{2,7}-\d{2}-\d)\b/g;
// Dùng escape \u0025 để khớp ký tự phần trăm ASCII lúc runtime mà không ghi byte 0x25 thô vào mã nguồn.
const WEIGHT_AFTER_CAS_TEXT_RE = /^(?:[\s:=]{0,8},[\s]{0,6}|[\s()[\]:=]{0,12})([+-]?)(?:\d{1,3}(?:[.,]\d{1,4})?\s*[-–~]\s*)?(\d{1,3}(?:[.,]\d{1,4})?)\s*(?:\u0025|phần\s+trăm|phan\s+tram|wt\b|w\/w\b)/iu;
const WEIGHT_UNIT_SCAN_RE = /(?<![0-9.])([+-]?)(?:\d{1,3}(?:[.,]\d{1,4})?\s*[-–~]\s*)?(\d{1,3}(?:[.,]\d{1,4})?)\s*(?:\u0025|phần\s+trăm|phan\s+tram|wt\b|w\/w\b)/giu;
const WEIGHT_AFTER_CAS_PARAM_RE = /^[\s:=()]{0,12}([+-]?)(?:\d{1,3}(?:[.,]\d{1,4})?\s*[-–~]\s*)?(\d{1,3}(?:[.,]\d{1,4})?)(?:\s*(?:\u0025|phần\s+trăm|phan\s+tram|wt\b|w\/w\b))?/iu;
const BEFORE_CAS_BOUNDARY_RE = /[+;)]|\bvà\b|\band\b|,(?!\d)/giu;
const CAS_PARAM_SPLIT_RE = /[;\n|]+|,(?=\s*(?:cas(?:\s*no\.?|\s*number)?\s*[:#-]?\s*)?\d{2,7}-\d{2}-\d\b)|,(?!\d)/i;

let _cache = null;

function docCatalog() {
  if (_cache) return _cache;
  let filePath = dataReadPath('hoa-chat-nd24-2026.json');
  if (!fs.existsSync(filePath)) {
    filePath = path.join(__dirname, '..', 'data', 'hoa-chat-nd24-2026.json');
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const danhMuc = Array.isArray(raw.danhMuc) ? raw.danhMuc : [];
  const byCas = new Map();
  const rowsWithoutCas = [];
  for (const row of danhMuc) {
    if (row && typeof row.cas === 'string' && row.cas.trim()) {
      const key = row.cas.trim();
      let list = byCas.get(key);
      if (!list) {
        list = [];
        byCas.set(key, list);
      }
      list.push(row);
    } else if (row) {
      rowsWithoutCas.push(row);
    }
  }
  const pl19ByCas = new Map();
  for (const item of Array.isArray(raw.phuLucXIX_tt01_2026) ? raw.phuLucXIX_tt01_2026 : []) {
    if (item && typeof item.cas === 'string' && item.cas.trim()) {
      pl19ByCas.set(item.cas.trim(), item);
    }
  }
  _cache = {
    version: raw.version || null,
    nguonPhapLy: Array.isArray(raw.nguonPhapLy) ? raw.nguonPhapLy : [],
    kiemToanNguon: raw.kiemToanNguon || null,
    phuLucXIX_tt01_2026: Array.isArray(raw.phuLucXIX_tt01_2026) ? raw.phuLucXIX_tt01_2026 : [],
    danhMuc,
    hoKhongCas: raw.hoKhongCas || {},
    chatKiemSoat: raw.chatKiemSoat || { dong: [] },
    byCas,
    pl19ByCas,
    rowsWithoutCas,
  };
  return _cache;
}

function thongTinDanhMucNd24() {
  const c = docCatalog();
  return {
    version: c.version,
    nguonPhapLy: c.nguonPhapLy,
    kiemToanNguon: c.kiemToanNguon,
    tongDong: c.danhMuc.length,
    tongCasDuyNhat: c.byCas.size,
    soDongKhongCas: c.rowsWithoutCas.length,
    soChatPhuLucXIX: c.phuLucXIX_tt01_2026.length,
  };
}

function boDauThuong(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSoKhongAm(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? val : null;
  }
  const s = String(val).trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function dinhDangSoVi(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'chưa rõ';
  return String(n).replace('.', ',');
}

function chuanHoaCas(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/^cas(?:\s*no\.?|\s*number)?\s*[:#-]?\s*/i, '')
    .trim();
  const m = cleaned.match(/\b(\d{2,7}-\d{2}-\d)\b/);
  return m ? m[1] : null;
}

/**
 * Kiểm tra định dạng và chữ số kiểm tra mod-10 chuẩn CAS Registry.
 * Không dùng toán tử dư phần trăm để bảo toàn quy tắc 0 byte 0x25 trong kho.
 */
function kiemCasMod10(cas) {
  const s = String(cas || '').trim();
  if (!CAS_EXACT_RE.test(s)) return false;
  const digits = s.replace(/-/g, '');
  const checkDigit = Number(digits[digits.length - 1]);
  let sum = 0;
  for (let i = digits.length - 2, w = 1; i >= 0; i -= 1, w += 1) {
    sum += Number(digits[i]) * w;
  }
  const mod10 = sum - Math.floor(sum / 10) * 10;
  return mod10 === checkDigit;
}

function chuanHoaMucDich(val) {
  const raw = String(val || '').trim();
  if (!raw) return 'UNKNOWN';
  const upper = raw.toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'KINH_DOANH' || upper === 'COMMERCIAL' || upper === 'TRADE' || upper === 'RESALE' || upper === 'TRADING') {
    return 'KINH_DOANH';
  }
  if (upper === 'TU_SU_DUNG' || upper === 'SELF_USE' || upper === 'INTERNAL_USE' || upper === 'PRODUCTION' || upper === 'MANUFACTURING') {
    return 'TU_SU_DUNG';
  }
  const f = boDauThuong(raw);
  if (/tu\s*su\s*dung|noi\s*bo|san\s*xuat|dung\s*truc\s*tiep/.test(f)) return 'TU_SU_DUNG';
  if (/kinh\s*doanh|thuong\s*mai|ban\s*lai|phan\s*phoi/.test(f)) return 'KINH_DOANH';
  return 'UNKNOWN';
}

function chuanHoaLoaiSanPham(val) {
  const raw = String(val || '').trim();
  if (!raw) return 'UNKNOWN';
  const upper = raw.toUpperCase().replace(/[\s-]+/g, '_');
  if (PRODUCT_CATEGORY_VALUES.includes(upper)) return upper;
  const f = boDauThuong(raw);
  // Kiểm tra nhóm nguyên liệu / phụ gia trước để tuyệt đối không miễn trừ oan cho nguyên liệu hóa chất.
  if (/\b(?:nguyen\s+lieu|ban\s+thanh\s+pham|phu\s+gia|san\s+xuat\s+son|bot\s+mau|bot\s+nhao|dau\s+vao|raw\s+material|precursor|intermediate)\b/.test(f)) {
    return 'NGUYEN_LIEU_HOA_CHAT';
  }
  if (/\b(?:son\s+thanh\s+pham|son\s+phu|son\s+tuong|son\s+dau|son\s+nuoc|son\s+cong\s+nghiep|muc\s+in|finished\s+paint|printing\s+ink)\b/.test(f)) {
    return 'SON_MUC_IN_THANH_PHAM';
  }
  if (/\b(?:vat\s+lieu\s+xay\s+dung|vlxd|building\s+material|construction\s+material)\b/.test(f)) {
    return 'VAT_LIEU_XAY_DUNG';
  }
  if (/\b(?:keo\s+dan\s+gia\s+dung|tay\s+rua\s+gia\s+dung|san\s+pham\s+tay\s+rua\s+gia\s+dung|hoa\s+my\s+pham\s+gia\s+dung|household\s+(?:adhesive|cleaner|detergent))\b/.test(f)) {
    return 'KEO_DAN_TAY_RUA_GIA_DUNG';
  }
  if (/\b(?:xang\s+dau|xang\s+ron|dau\s+diesel|nhien\s+lieu|naphta\s+che\s+bien|condensate\s+che\s+bien|gasoline|diesel\s+fuel)\b/.test(f)) {
    return 'XANG_DAU_NAPHTA_CHE_BIEN';
  }
  if (/\b(?:duoc\s+pham|my\s+pham|thuc\s+pham|che\s+pham\s+diet\s+khuan|diet\s+con\s+trung|pharmaceutical|cosmetic|foodstuff|disinfectant)\b/.test(f)) {
    return 'DUOC_MY_THUC_PHAM_DIET_KHUAN';
  }
  if (/\b(?:thuc\s+an\s+chan\s+nuoi|thuc\s+an\s+thuy\s+san|thuoc\s+thu\s+y|thuoc\s+bao\s+ve\s+thuc\s+vat|bvtv|phan\s+bon\s+(?:hon\s+hop|huu\s+co|sinh\s+hoc|khoang))\b/.test(f)) {
    return 'THUC_AN_THU_Y_BVTV_PHAN_BON';
  }
  if (/\b(?:pin\s+dien|pin\s+lithium|ac\s+quy|battery|accumulator|thiet\s+bi\s+y\s+te|thiet\s+bi\s+thi\s+nghiem|medical\s+device|laboratory\s+equipment)\b/.test(f)) {
    return 'PIN_AC_QUY_THIET_BI_YTE_THI_NGHIEM';
  }
  return 'UNKNOWN';
}

function ghiNhanThanhPhan(map, entry) {
  if (!entry || !entry.cas) return;
  const prev = map.get(entry.cas);
  if (!prev) {
    map.set(entry.cas, {
      cas: entry.cas,
      weightPercent: entry.weightPercent ?? null,
      ...(entry.name ? { name: entry.name } : {}),
    });
    return;
  }
  if (prev.weightPercent === null && entry.weightPercent !== null && entry.weightPercent !== undefined) {
    prev.weightPercent = entry.weightPercent;
  }
  if (!prev.name && entry.name) {
    prev.name = entry.name;
  }
}

function tachChuoiThamSoCas(rawStr, map) {
  const s = String(rawStr || '').slice(0, 2000);
  const parts = s.split(CAS_PARAM_SPLIT_RE);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/\b(\d{2,7}-\d{2}-\d)\b/);
    if (!m) continue;
    const cas = m[1];
    const tail = trimmed.slice((m.index || 0) + cas.length);
    const mw = tail.match(WEIGHT_AFTER_CAS_PARAM_RE);
    const wp = mw && mw[1] !== '-' ? parseSoKhongAm(mw[2]) : null;
    ghiNhanThanhPhan(map, {
      cas,
      weightPercent: wp !== null && wp <= 100 ? wp : null,
    });
  }
}

/** Thành phần khách chỉ ghi tên, không ghi số CAS ở ô riêng ([{ name: 'Chì florua' }]): phần tra theo CAS bỏ qua, nên trả tên và hàm lượng để đối chiếu theo tên. */
function thanhPhanChiCoTen(ingredients) {
  let ds = ingredients;
  if (typeof ds === 'string') { try { ds = JSON.parse(ds); } catch { ds = null; } }
  return (Array.isArray(ds) ? ds : []).slice(0, 100).map((x) => (typeof x === 'string' ? { name: x } : x || {}))
    .filter((x) => !chuanHoaCas(x.cas || x.maCas || '') && typeof (x.name || x.ten) === 'string')
    .map((x) => ({ ten: (x.name || x.ten).slice(0, 500), hamLuong: parseSoKhongAm(x.weightPercent ?? x.hamLuong ?? x.percent ?? null) }));
}

/**
 * Trích danh sách thành phần CAS + hàm lượng khối lượng từ 3 nguồn:
 * 1. ingredients: Array<{ cas, weightPercent, name }> (hoặc chuỗi JSON)
 * 2. cas: chuỗi "7429-90-5:65,64742-94-5:35" / "7429-90-5;64742-94-5" / mảng chuỗi
 * 3. text: văn bản tự do (tên hàng + công dụng) kèm mẫu CAS và hàm lượng
 */
function trichThanhPhanCas({ cas = null, ingredients = null, text = null } = {}) {
  const byCas = new Map();

  // Nguồn 1: ingredients có cấu trúc
  let ingList = ingredients;
  if (typeof ingList === 'string' && ingList.trim().startsWith('[')) {
    try {
      ingList = JSON.parse(ingList);
    } catch {
      ingList = null;
    }
  }
  if (Array.isArray(ingList)) {
    for (const item of ingList.slice(0, 100)) {
      if (typeof item === 'string') {
        tachChuoiThamSoCas(item, byCas);
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const c = chuanHoaCas(item.cas || item.maCas || '');
      if (!c) continue;
      const wpRaw = item.weightPercent ?? item.hamLuong ?? item.percent ?? null;
      const wp = parseSoKhongAm(wpRaw);
      const name = typeof (item.name || item.ten) === 'string' ? String(item.name || item.ten).trim().slice(0, 500) : null; // tên dài nhất ở Phụ lục III 208 chữ; chỗ in ra cắt còn 160
      ghiNhanThanhPhan(byCas, {
        cas: c,
        weightPercent: wp !== null && wp <= 100 ? wp : null,
        name: name || null,
      });
    }
  }

  // Nguồn 2: tham số cas (chuỗi hoặc mảng chuỗi)
  if (Array.isArray(cas)) {
    for (const c of cas.slice(0, 100)) tachChuoiThamSoCas(c, byCas);
  } else if (typeof cas === 'string' && cas.trim()) {
    tachChuoiThamSoCas(cas, byCas);
  }

  // Nguồn 3: trích tuyến tính từ văn bản tự do (an toàn ReDoS, cửa sổ <= 48 ký tự)
  if (typeof text === 'string' && text.trim()) {
    const s = text.slice(0, 4000);
    const matches = [...s.matchAll(CAS_SCAN_RE)];
    let consumedUntil = 0;
    for (let i = 0; i < matches.length; i += 1) {
      const m = matches[i];
      const c = m[1];
      const startIdx = m.index || 0;
      const endIdx = startIdx + c.length;
      const nextCasIdx = i + 1 < matches.length ? (matches[i + 1].index || s.length) : s.length;
      const afterLimit = Math.min(endIdx + 48, nextCasIdx);
      let afterWin = s.slice(endIdx, afterLimit);
      const stopIdx = afterWin.search(/[+;]/);
      if (stopIdx >= 0) afterWin = afterWin.slice(0, stopIdx);

      let wp = null;
      const mAfter = afterWin.match(WEIGHT_AFTER_CAS_TEXT_RE);
      if (mAfter) {
        if (mAfter[1] !== '-') {
          const parsed = parseSoKhongAm(mAfter[2]);
          if (parsed !== null && parsed <= 100) wp = parsed;
        }
        consumedUntil = Math.max(consumedUntil, endIdx + mAfter[0].length);
      } else {
        const prevBound = Math.max(consumedUntil, i > 0 ? ((matches[i - 1].index || 0) + matches[i - 1][0].length) : 0);
        const beforeStart = Math.max(prevBound, startIdx - 44);
        let beforeWin = s.slice(beforeStart, startIdx);
        const boundaries = [...beforeWin.matchAll(BEFORE_CAS_BOUNDARY_RE)];
        if (boundaries.length > 0) {
          const lastB = boundaries[boundaries.length - 1];
          beforeWin = beforeWin.slice((lastB.index || 0) + lastB[0].length);
        }
        const prevWeights = [...beforeWin.matchAll(WEIGHT_UNIT_SCAN_RE)];
        const mBefore = prevWeights.length > 0 ? prevWeights[prevWeights.length - 1] : null;
        if (mBefore && mBefore[1] !== '-') {
          const parsed = parseSoKhongAm(mBefore[2]);
          if (parsed !== null && parsed <= 100) wp = parsed;
        }
        consumedUntil = Math.max(consumedUntil, endIdx);
      }

      ghiNhanThanhPhan(byCas, { cas: c, weightPercent: wp });
    }
  }

  return [...byCas.values()];
}

function traCuuCas(cas) {
  const c = chuanHoaCas(cas);
  if (!c) {
    return {
      cas: String(cas || '').trim() || null,
      casMod10Ok: false,
      coTrongNd24: false,
      matches: [],
      coTrongPhuLucXIX_tt01: false,
      phuLucXIX: null,
    };
  }
  const db = docCatalog();
  const matches = db.byCas.get(c) || [];
  const pl19 = db.pl19ByCas.get(c) || null;
  return {
    cas: c,
    casMod10Ok: kiemCasMod10(c),
    coTrongNd24: matches.length > 0,
    matches,
    coTrongPhuLucXIX_tt01: Boolean(pl19),
    phuLucXIX: pl19,
  };
}

/**
 * Hàm lượng mà hỗn hợp phải có giấy phép nhập khẩu: vừa là hỗn hợp cần kiểm soát đặc biệt (Mục II Phụ lục III 24/2026: nhóm 1 và nhóm 2 công ước trên 1, nhóm 2 tiền chất trên 5),
 * vừa không được miễn (Điều 21 khoản 2 26/2026: nhóm 1 dưới 1, nhóm 2 dưới 5). Nên nhóm 1 là trên 1; nhóm 2 tiền chất trên 5; nhóm 2 công ước từ 5 trở lên.
 */
function nguongHonHopPl3(row) {
  if (String(row?.nhom || '') !== '2') return { so: 1, vuot: (w) => w > 1, chu: 'trên 1 phần trăm' };
  return String(row?.muc || '').toUpperCase() === 'A' ? { so: 5, vuot: (w) => w > 5, chu: 'trên 5 phần trăm' } : { so: 5, vuot: (w) => w >= 5, chu: 'từ 5 phần trăm' };
}

function thamQuyenPl3(nhomList) {
  const has1 = nhomList.includes('1');
  const has2 = nhomList.includes('2');
  if (has1 && has2) return 'Cục Hóa chất (Bộ Công Thương) — thẩm quyền hợp nhất khi đồng thời có nhóm 1 và nhóm 2 (Điều 3 khoản 2 TT 01/2026/TT-BCT)';
  if (has1) return 'Cục Hóa chất (Bộ Công Thương) (Điều 3 khoản 2 TT 01/2026/TT-BCT)';
  return 'UBND cấp tỉnh (Điều 3 khoản 1 TT 01/2026/TT-BCT)';
}

function moTaNganThanhPhan(item, row) {
  const ten = row?.tenIn || row?.tenVi || row?.tenEnIupac || item.name?.slice(0, 160) || item.cas;
  const hl = item.weightPercent !== null && item.weightPercent !== undefined
    ? `, hàm lượng ${dinhDangSoVi(item.weightPercent)} phần trăm`
    : '';
  const sttStr = row?.stt != null ? ` STT ${row.stt}` : '';
  const nhomStr = row?.nhom ? ` nhóm ${row.nhom}` : ''; // STT đánh lại từ 1 ở mỗi nhóm; phần "Hóa chất khác" của nhóm 1 không có chữ mục
  return `CAS ${item.cas} (${ten}, Phụ lục ${row.phuLuc}${nhomStr}${sttStr}${hl})`;
}

/**
 * Thực thi 5 bước của HoaChatPolicyEngineV2026:
 * - Bước 1: Trục A — Khai báo hóa chất nhập khẩu qua 1CQG (Điều 6 NĐ 26/2026/NĐ-CP).
 * - `hoChat` (cửa ra cho người đọc, doiChieuHoChat ở lib/hoa-chat-ten-dong.js): số CAS không in trong Phụ lục III thì đối chiếu tên với các họ chất in không có số CAS;
 *   chưa rõ thì chuyên viên kiểm, không khẳng định là ngoài danh mục.
 * - Bước 2-5: Trục B — Tra cứu NĐ 24/2026/NĐ-CP (1.387 dòng), kiểm ngưỡng hỗn hợp & ưu tiên PL III > PL II > PL IV/I,
 *   miễn trừ nồng độ < 0,1 phần trăm (Điều 21 khoản 1), miễn trừ 6 nhóm thành phẩm (Điều 21 khoản 6),
 *   và phân nhánh mục đích nhập khẩu KINH_DOANH vs TU_SU_DUNG (Điều 10, 14, 15, 29 NĐ 26/2026/NĐ-CP).
 */
function danhGiaChinhSachHoaChat({
  hsCode = '',
  isMixture,
  netMassKg = null,
  isNewChemicalForTesting = false,
  importPurpose = null,
  productCategory = null,
  cas = null,
  ingredients = null,
  text = null,
  hoChat = null,
} = {}) {
  const hs8 = String(hsCode || '').replace(/\D/g, '').slice(0, 8);
  const hsChapter = hs8.slice(0, 2);
  const parsedIngredients = trichThanhPhanCas({ cas, ingredients, text });

  if (parsedIngredients.length === 0 && !CHEM_SCOPE_CHAPTERS.has(hsChapter)) {
    return null;
  }

  const laHonHop = typeof isMixture === 'boolean'
    ? isMixture
    : (
      parsedIngredients.length > 1
      || MIXTURE_CHAPTERS.has(hsChapter)
      || parsedIngredients.some((x) => x.weightPercent !== null && x.weightPercent < 100)
    );
  const mucDich = chuanHoaMucDich(importPurpose);
  const loaiSp = chuanHoaLoaiSanPham(productCategory);
  const massKg = parseSoKhongAm(netMassKg);
  const laThuNghiemMoi = Boolean(isNewChemicalForTesting);
  const laNhom3212 = hs8.startsWith('3212');
  const ranhGioi3212Vi = laNhom3212
    ? 'Lưu ý ranh giới Điều 21 khoản 6 điểm c NĐ 26/2026/NĐ-CP: miễn trừ chỉ áp dụng cho sản phẩm thành phẩm "sơn, mực in" (nhóm 32.08–32.10, 32.15); nguyên liệu bột màu/bột nhão nhóm 32.12 dùng sản xuất sơn KHÔNG mặc nhiên được miễn trừ thành phẩm.'
    : null;

  // ── Bước 2-5: Đánh giá Trục B (NĐ 24/2026/NĐ-CP + Điều 10, 14, 15, 21, 29 NĐ 26/2026/NĐ-CP) ──
  const casDaTra = [];
  const casTrung = [];
  const casKhongTrongNd24 = [];
  const phuLucThamChieu = [];
  const luuYBoSung = [];

  let trackB = null;
  let pl3UnknownWeightExtraNotice = null;
  const ho = hoChat ? hoChat.tim(parsedIngredients.map((x) => ({ ...x, matches: traCuuCas(x.cas).matches }))) : { theoCas: new Map(), chuaRo: [] };
  let canXem = false; // còn thiếu dữ kiện để biết có phải xin phép không: chuyên viên kiểm

  if (parsedIngredients.length === 0) {
    trackB = {
      maKetLuan: 'CAN_XAC_MINH_MSDS_CAS',
      muc: 'NOTICE',
      customsBlocking: false,
      canCu: 'Nghị định 24/2026/NĐ-CP; Điều 10, Điều 14, Điều 21 Nghị định 26/2026/NĐ-CP',
      tomTatVi: [
        'Chưa có mã CAS và hàm lượng khối lượng từ MSDS/COA; nghĩa vụ hóa chất (Phụ lục II có điều kiện, Phụ lục III kiểm soát đặc biệt, Phụ lục IV phòng ngừa sự cố) xác định theo mã CAS và nồng độ, không kết luận chỉ từ mã HS 8 số.',
        'Cần cung cấp: (1) danh sách mã CAS và hàm lượng khối lượng từng chất trên MSDS/COA, (2) mục đích nhập khẩu (KINH_DOANH hay TU_SU_DUNG), và (3) xác định hàng là nguyên liệu hóa chất hay sản phẩm thành phẩm thuộc diện miễn trừ theo Điều 21 khoản 6 NĐ 26/2026/NĐ-CP.',
        ranhGioi3212Vi,
      ].filter(Boolean).join(' '),
      ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
    };
  } else {
    const pl3Triggered = [];
    const pl3UnknownWeight = [];
    const pl3Below01 = [];
    const pl3BelowThreshold = [];

    const pl2Triggered = [];
    const pl2UnknownWeight = [];
    const pl2Below01 = [];
    const pl2BelowOrEq5 = [];

    const seenPl4 = new Set();
    const seenPl1 = new Set();
    const seenPl19 = new Set();

    for (const item of parsedIngredients) {
      const tra = traCuuCas(item.cas); const hoCua = ho.theoCas.get(item.cas);
      const lookup = hoCua ? { ...tra, coTrongNd24: true, matches: [...tra.matches, hoCua] } : tra;
      const phuLucList = [...new Set(lookup.matches.map((r) => r.phuLuc).filter(Boolean))];
      const sourceMod10Alert = lookup.matches.some((r) => r.casMod10Ok === false);
      const traItem = {
        cas: item.cas,
        weightPercent: item.weightPercent,
        ...(item.name ? { name: item.name.slice(0, 160) } : {}),
        casMod10Ok: lookup.casMod10Ok,
        coTrongNd24: lookup.coTrongNd24,
        phuLuc: phuLucList,
        ...(sourceMod10Alert ? { canhBaoLoiInNguonCongBao: true } : {}),
        ...(lookup.coTrongPhuLucXIX_tt01 ? { coTrongPhuLucXIX_tt01: true } : {}),
      };
      casDaTra.push(traItem);

      if (!lookup.casMod10Ok) {
        luuYBoSung.push(`Mã CAS ${item.cas} không đạt chữ số kiểm tra mod-10 chuẩn CAS Registry — cần đối chiếu lại MSDS gốc.`);
      }
      if (sourceMod10Alert) {
        luuYBoSung.push(`Dòng nguồn Công báo 77 cho CAS ${item.cas} được gắn cờ casMod10Ok=false (lỗi in nguồn bậc A) — đã giữ nguyên số in để đối chiếu pháp lý.`);
      }

      if (!lookup.coTrongNd24) {
        casKhongTrongNd24.push(traItem);
      } else {
        casTrung.push({
          ...traItem,
          matches: lookup.matches.map((r) => ({
            phuLuc: r.phuLuc,
            nhom: r.nhom,
            muc: r.muc,
            stt: r.stt,
            tenVi: r.tenVi,
            tenEnIupac: r.tenEnIupac,
            nguongKg: r.nguongKg,
            nhomNghiaVu: r.nhomNghiaVu,
          })),
        });
      }

      // Khử trùng PL III trên cùng một CAS theo ngưỡng nghiêm ngặt nhất (hòa ngưỡng ưu tiên Nhóm 1)
      const pl3Rows = lookup.matches.filter((r) => r.phuLuc === 'III');
      if (pl3Rows.length > 0) {
        pl3Rows.sort((a, b) => (nguongHonHopPl3(a).so - nguongHonHopPl3(b).so) || (Number(a.nhom || 9) - Number(b.nhom || 9)));
        const row = pl3Rows[0];
        const threshold = nguongHonHopPl3(row);
        const w = item.weightPercent;
        const rec = { item, row, threshold };
        if (w !== null && w < 0.1) {
          pl3Below01.push(rec);
        } else if (!laHonHop) {
          pl3Triggered.push(rec);
        } else if (w === null) {
          pl3UnknownWeight.push(rec);
        } else if (threshold.vuot(w)) {
          pl3Triggered.push(rec);
        } else {
          pl3BelowThreshold.push(rec);
        }
      }

      const pl2Rows = lookup.matches.filter((r) => r.phuLuc === 'II');
      if (pl2Rows.length > 0) {
        const row = pl2Rows[0];
        const w = item.weightPercent;
        const rec = { item, row, threshold: 5 };
        if (w !== null && w < 0.1) {
          pl2Below01.push(rec);
        } else if (!laHonHop) {
          pl2Triggered.push(rec);
        } else if (w === null) {
          pl2UnknownWeight.push(rec);
        } else if (w > 5) {
          pl2Triggered.push(rec);
        } else {
          pl2BelowOrEq5.push(rec);
        }
      }

      for (const r of lookup.matches.filter((x) => x.phuLuc === 'IV')) {
        const k = `IV:${item.cas}:${r.stt ?? ''}`;
        if (seenPl4.has(k)) continue;
        seenPl4.add(k);
        phuLucThamChieu.push({
          phuLuc: 'IV',
          cas: item.cas,
          stt: r.stt,
          tenVi: r.tenVi,
          nguongKg: r.nguongKg,
          nhomNghiaVu: r.nhomNghiaVu,
          dieuKhoan: r.dieuKhoan,
        });
        luuYBoSung.push(
          `Phụ lục IV NĐ 24/2026/NĐ-CP: ${item.cas} (${r.tenVi}) có ngưỡng tồn trữ ${r.nguongKg || 'theo Bảng A/GHS'} kg để xác định nghĩa vụ xây dựng Kế hoạch phòng ngừa, ứng phó sự cố hóa chất (khoản 2 Điều 37 Luật 69/2025/QH15).`,
        );
      }

      for (const r of lookup.matches.filter((x) => x.phuLuc === 'I')) {
        const k = `I:${item.cas}:${r.stt ?? ''}`;
        if (seenPl1.has(k)) continue;
        seenPl1.add(k);
        phuLucThamChieu.push({
          phuLuc: 'I',
          cas: item.cas,
          stt: r.stt,
          tenVi: r.tenVi,
          nhomNghiaVu: r.nhomNghiaVu,
          dieuKhoan: r.dieuKhoan,
        });
      }

      if (lookup.coTrongPhuLucXIX_tt01 && !seenPl19.has(item.cas)) {
        seenPl19.add(item.cas);
        phuLucThamChieu.push({
          phuLuc: 'XIX_TT01_2026',
          cas: item.cas,
          tenVi: lookup.phuLucXIX.tenVi,
          tenEn: lookup.phuLucXIX.tenEn,
          nhomNghiaVu: 'CONG_BO_HOA_CHAT_NGUY_HIEM_TRONG_SAN_PHAM',
          dieuKhoan: lookup.phuLucXIX.dieuKhoan,
        });
        luuYBoSung.push(
          `Phụ lục XIX TT 01/2026/TT-BCT: ${item.cas} (${lookup.phuLucXIX.tenVi}) thuộc danh mục 10 hóa chất nguy hiểm trong sản phẩm, hàng hóa phải khai báo trên CSDL chuyên ngành hóa chất và công bố thông tin trước khi lưu thông theo Điều 29 NĐ 26/2026/NĐ-CP.`,
        );
      }
    }

    const exemptInfo = EXEMPT_PRODUCT_CATEGORIES.has(loaiSp) ? EXEMPT_PRODUCT_DIEU21_K6[loaiSp] : null;
    const hasActivePl3OrPl2 = pl3Triggered.length > 0 || pl2Triggered.length > 0;
    const pl3UnknownDesc = pl3UnknownWeight.length > 0
      ? pl3UnknownWeight.map((x) => `${moTaNganThanhPhan(x.item, x.row)} (ngưỡng hỗn hợp ${x.threshold.chu})`).join('; ')
      : null;

    if (exemptInfo && hasActivePl3OrPl2) {
      const triggeredDesc = [...pl3Triggered, ...pl2Triggered].map((x) => moTaNganThanhPhan(x.item, x.row)).join('; ');
      const canhBao3212ThanhPhamVi = laNhom3212 && loaiSp === 'SON_MUC_IN_THANH_PHAM'
        ? 'Cảnh báo đối chiếu mã HS: miễn trừ Điều 21 khoản 6 điểm c chỉ áp dụng cho sản phẩm thành phẩm "sơn, mực in" (nhóm 32.08–32.10, 32.15); mã đang tra thuộc nhóm 32.12 (bột màu/bột nhão nguyên liệu sản xuất sơn) — cần đối chiếu lại phân loại mã HS tương ứng với thành phẩm.'
        : null;
      if (canhBao3212ThanhPhamVi) luuYBoSung.push(canhBao3212ThanhPhamVi);
      trackB = {
        maKetLuan: 'MIEN_TRU_THANH_PHAM_DIEU_21_K6',
        muc: 'INFO',
        customsBlocking: false,
        productCategory: loaiSp,
        canCu: `Điều 21 khoản 6 điểm ${exemptInfo.diem} Nghị định 26/2026/NĐ-CP`,
        tomTatVi: [
          `Miễn trừ cấp Giấy chứng nhận đủ điều kiện SXKD hóa chất có điều kiện (PL II) và Giấy phép SXKD/XNK hóa chất cần kiểm soát đặc biệt (PL III) vì hóa chất chứa trong sản phẩm thành phẩm thuộc nhóm miễn trừ (${exemptInfo.nhanVi}) theo điểm ${exemptInfo.diem} khoản 6 Điều 21 NĐ 26/2026/NĐ-CP. Thành phần đã đối chiếu: ${triggeredDesc}.`,
          canhBao3212ThanhPhamVi,
        ].filter(Boolean).join(' '),
        ...(canhBao3212ThanhPhamVi ? { ranhGioiThanhPhamVi: canhBao3212ThanhPhamVi } : {}),
      };
    } else if (pl3Triggered.length > 0) {
      const nhomList = [...new Set(pl3Triggered.map((x) => String(x.row.nhom || '')).filter(Boolean))];
      const tq = thamQuyenPl3(nhomList);
      const desc = pl3Triggered.map((x) => moTaNganThanhPhan(x.item, x.row)).join('; ');
      trackB = {
        maKetLuan: 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB',
        muc: 'BLOCKING',
        customsBlocking: true,
        phuLucApDung: 'III',
        nhomPl3: nhomList,
        thamQuyenCapPhep: tq,
        canCu: 'Điều 14, Điều 15 Nghị định 26/2026/NĐ-CP; Phụ lục III Nghị định 24/2026/NĐ-CP; Điều 3, Điều 8 Thông tư 01/2026/TT-BCT',
        tomTatVi: `Bắt buộc có Giấy phép nhập khẩu hóa chất cần kiểm soát đặc biệt trước khi thông quan đối với ${desc} (thẩm quyền: ${tq}). Được miễn nếu chất nằm trong ${CAU_MIEN_THANH_PHAM} (Điều 21 khoản 6 NĐ 26/2026). Nếu tự sử dụng cho sản xuất phải công bố mục đích sử dụng trước 30 ngày (Điều 14 khoản 3, Điều 15 NĐ 26/2026); nếu kinh doanh phải lập phiếu kiểm soát mua bán trong 10 ngày trên hệ thống định danh Bộ Công an (Điều 8 TT 01/2026/TT-BCT).`,
        ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
      };
    } else if (pl2Triggered.length > 0) {
      const desc = pl2Triggered.map((x) => moTaNganThanhPhan(x.item, x.row)).join('; ');
      const lyDoPl2Vi = laHonHop
        ? `${desc}, vượt ngưỡng hỗn hợp lớn hơn 5 phần trăm khối lượng theo Mục 2 Phụ lục II NĐ 24/2026/NĐ-CP`
        : `${desc}, là đơn chất thuộc Mục 1 Phụ lục II NĐ 24/2026/NĐ-CP`;
      if (pl3UnknownDesc) {
        pl3UnknownWeightExtraNotice = `Hỗn hợp còn chứa thành phần Phụ lục III chưa rõ hàm lượng khối lượng: ${pl3UnknownDesc}. Cần bổ sung hàm lượng trên MSDS/COA vì nếu vượt ngưỡng sẽ áp dụng chế độ nghiêm ngặt hơn là Giấy phép nhập khẩu hóa chất cần kiểm soát đặc biệt (Điều 14 NĐ 26/2026/NĐ-CP).`;
        luuYBoSung.push(pl3UnknownWeightExtraNotice);
      }
      if (mucDich === 'KINH_DOANH') {
        trackB = {
          maKetLuan: 'YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT',
          muc: 'BLOCKING',
          customsBlocking: true,
          phuLucApDung: 'II',
          importPurpose: mucDich,
          canCu: 'Điều 10 khoản 2, khoản 4 Nghị định 26/2026/NĐ-CP; Phụ lục II Nghị định 24/2026/NĐ-CP',
          tomTatVi: [
            `Thuộc diện hóa chất sản xuất, kinh doanh có điều kiện (${lyDoPl2Vi}). Với mục đích nhập khẩu KINH_DOANH, doanh nghiệp bắt buộc phải có Giấy chứng nhận đủ điều kiện kinh doanh hóa chất có điều kiện kèm theo hồ sơ hải quan (Điều 10 khoản 2, khoản 4 NĐ 26/2026/NĐ-CP).`,
            ranhGioi3212Vi,
          ].filter(Boolean).join(' '),
          ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
        };
      } else if (mucDich === 'TU_SU_DUNG') {
        trackB = {
          maKetLuan: 'CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN',
          muc: 'NOTICE',
          customsBlocking: false,
          phuLucApDung: 'II',
          importPurpose: mucDich,
          canCu: 'Điều 10 khoản 3 Nghị định 26/2026/NĐ-CP; điểm c khoản 2 Điều 12 Luật Hóa chất 69/2025/QH15',
          tomTatVi: [
            `Thuộc diện hóa chất sản xuất, kinh doanh có điều kiện (${lyDoPl2Vi}). Với mục đích nhập khẩu TU_SU_DUNG, tổ chức/cá nhân KHÔNG cần Giấy chứng nhận đủ điều kiện sản xuất, kinh doanh hóa chất có điều kiện nhưng phải công bố mục đích sử dụng hóa chất trên Cơ sở dữ liệu chuyên ngành hóa chất (Điều 10 khoản 3 NĐ 26/2026/NĐ-CP).`,
            ranhGioi3212Vi,
          ].filter(Boolean).join(' '),
          ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
        };
      } else {
        trackB = {
          maKetLuan: 'CAN_XAC_DINH_MUC_DICH_NHAP_KHAU_HOA_CHAT_CO_DIEU_KIEN',
          muc: 'NOTICE',
          customsBlocking: false,
          phuLucApDung: 'II',
          importPurpose: 'UNKNOWN',
          canCu: 'Điều 10 khoản 2, khoản 3, khoản 4 Nghị định 26/2026/NĐ-CP; Phụ lục II Nghị định 24/2026/NĐ-CP',
          tomTatVi: [
            `Thuộc diện hóa chất sản xuất, kinh doanh có điều kiện (${lyDoPl2Vi}). Cần xác định mục đích nhập khẩu (KINH_DOANH hay TU_SU_DUNG) để áp đúng nghĩa vụ theo Điều 10 NĐ 26/2026/NĐ-CP.`,
            ranhGioi3212Vi,
          ].filter(Boolean).join(' '),
          nhanhXuLy: [
            {
              importPurpose: 'KINH_DOANH',
              maKetLuan: 'YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT',
              muc: 'BLOCKING',
              customsBlocking: true,
              canCu: 'Điều 10 khoản 2, khoản 4 Nghị định 26/2026/NĐ-CP',
              hanhDongVi: 'Phải có Giấy chứng nhận đủ điều kiện kinh doanh hóa chất có điều kiện kèm hồ sơ hải quan khi nhập khẩu thương mại bán lại.',
            },
            {
              importPurpose: 'TU_SU_DUNG',
              maKetLuan: 'CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN',
              muc: 'NOTICE',
              customsBlocking: false,
              canCu: 'Điều 10 khoản 3 Nghị định 26/2026/NĐ-CP; điểm c khoản 2 Điều 12 Luật Hóa chất 69/2025/QH15',
              hanhDongVi: 'Không cần Giấy chứng nhận đủ điều kiện SXKD; phải công bố mục đích sử dụng hóa chất trên Cơ sở dữ liệu chuyên ngành hóa chất.',
            },
          ],
          ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
        };
      }
    } else if (pl3UnknownDesc) {
      trackB = {
        maKetLuan: 'CAN_XAC_MINH_HAM_LUONG_PL3',
        muc: 'NOTICE',
        customsBlocking: false,
        phuLucApDung: 'III',
        canCu: 'Mục II Phụ lục III Nghị định 24/2026/NĐ-CP; Điều 14, Điều 21 Nghị định 26/2026/NĐ-CP',
        tomTatVi: `Hỗn hợp có thành phần thuộc Phụ lục III (hóa chất cần kiểm soát đặc biệt) nhưng chưa có hàm lượng khối lượng cụ thể: ${pl3UnknownDesc}. Cần xác minh hàm lượng trên MSDS/COA để quyết định nghĩa vụ xin Giấy phép nhập khẩu (Điều 14 NĐ 26/2026/NĐ-CP).`,
        ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
      };
    } else if (pl2UnknownWeight.length > 0) {
      const desc = pl2UnknownWeight.map((x) => moTaNganThanhPhan(x.item, x.row)).join('; ');
      trackB = {
        maKetLuan: 'CAN_XAC_MINH_HAM_LUONG_PL2',
        muc: 'NOTICE',
        customsBlocking: false,
        phuLucApDung: 'II',
        canCu: 'Mục 2 Phụ lục II Nghị định 24/2026/NĐ-CP; Điều 10, Điều 21 Nghị định 26/2026/NĐ-CP',
        tomTatVi: [
          `Hỗn hợp có thành phần thuộc Phụ lục II (${desc}) nhưng chưa có hàm lượng khối lượng; cần đối chiếu MSDS/COA xem hàm lượng có lớn hơn 5 phần trăm khối lượng hay không để xác định nghĩa vụ theo Điều 10 NĐ 26/2026/NĐ-CP.`,
          ranhGioi3212Vi,
        ].filter(Boolean).join(' '),
        ...(ranhGioi3212Vi ? { ranhGioiThanhPhamVi: ranhGioi3212Vi } : {}),
      };
    } else if (pl3Below01.length > 0 && pl3BelowThreshold.length === 0 && pl2BelowOrEq5.length === 0) {
      const desc = pl3Below01.map((x) => moTaNganThanhPhan(x.item, x.row)).join('; ');
      trackB = {
        maKetLuan: 'MIEN_TRU_NONG_DO_DUOI_0_1_PHAN_TRAM',
        muc: 'INFO',
        customsBlocking: false,
        canCu: 'Điều 21 khoản 1 Nghị định 26/2026/NĐ-CP',
        tomTatVi: `Thành phần thuộc Phụ lục III (${desc}) có nồng độ dưới 0,1 phần trăm khối lượng — được miễn trừ cấp Giấy chứng nhận, Giấy phép sản xuất, kinh doanh theo Điều 21 khoản 1 NĐ 26/2026/NĐ-CP (và dưới ngưỡng hỗn hợp cấp phép nhập khẩu theo Điều 21 khoản 2 NĐ 26/2026/NĐ-CP).`,
      };
    } else if (pl3BelowThreshold.length > 0) {
      const desc = [...pl3BelowThreshold, ...pl3Below01].map((x) => `${moTaNganThanhPhan(x.item, x.row)} (ngưỡng ${x.threshold.chu})`).join('; ');
      trackB = {
        maKetLuan: 'KHONG_THUOC_HON_HOP_HOA_CHAT_KSDB',
        muc: 'INFO',
        customsBlocking: false,
        canCu: 'Mục II Phụ lục III Nghị định 24/2026/NĐ-CP; Điều 21 khoản 2 Nghị định 26/2026/NĐ-CP',
        tomTatVi: `Hỗn hợp có chứa thành phần Phụ lục III (${desc}) nhưng hàm lượng chưa tới mức phải có Giấy phép nhập khẩu theo Mục II Phụ lục III NĐ 24/2026/NĐ-CP và Điều 21 khoản 2 NĐ 26/2026/NĐ-CP.`,
      };
    } else if (pl2BelowOrEq5.length > 0 || pl2Below01.length > 0) {
      const allPl2Low = [...pl2BelowOrEq5, ...pl2Below01];
      const allUnder01 = pl2BelowOrEq5.length === 0 && pl2Below01.length > 0;
      const desc = allPl2Low.map((x) => moTaNganThanhPhan(x.item, x.row)).join('; ');
      trackB = {
        maKetLuan: 'KHONG_THUOC_HON_HOP_HOA_CHAT_CO_DIEU_KIEN',
        muc: 'INFO',
        customsBlocking: false,
        ...(allUnder01 ? { mienTruDieu21K1: true } : {}),
        canCu: allUnder01
          ? 'Điều 21 khoản 1 Nghị định 26/2026/NĐ-CP; Mục 2 Phụ lục II Nghị định 24/2026/NĐ-CP'
          : 'Mục 2 Phụ lục II Nghị định 24/2026/NĐ-CP',
        tomTatVi: allUnder01
          ? `Hỗn hợp có thành phần Phụ lục II (${desc}) nhỏ hơn 0,1 phần trăm khối lượng (nhỏ hơn hoặc bằng ngưỡng 5 phần trăm) — được miễn trừ theo Điều 21 khoản 1 NĐ 26/2026/NĐ-CP và không thuộc hỗn hợp hóa chất có điều kiện.`
          : `Hỗn hợp có thành phần Phụ lục II (${desc}) nhỏ hơn hoặc bằng 5 phần trăm khối lượng — không thuộc hỗn hợp chất sản xuất, kinh doanh có điều kiện theo Mục 2 Phụ lục II NĐ 24/2026/NĐ-CP.`,
      };
    } else if (phuLucThamChieu.length > 0) {
      const plNames = [...new Set(phuLucThamChieu.map((x) => x.phuLuc))].join(', ');
      trackB = {
        maKetLuan: 'CHI_THUOC_PHU_LUC_THAM_CHIEU_ND24',
        muc: 'INFO',
        customsBlocking: false,
        canCu: 'Điều 3, Phụ lục I và Phụ lục IV Nghị định 24/2026/NĐ-CP',
        tomTatVi: hoChat ? `Số CAS ${casDaTra.map((x) => x.cas).join(', ')} không in trong Phụ lục II, Phụ lục III của Nghị định 24/2026/NĐ-CP; phụ lục tham chiếu có ghi: ${plNames} (lưu ý ngưỡng tồn trữ sự cố ở Phụ lục IV). ${hoChat.cau}` : `Không thuộc Phụ lục II (có điều kiện) hay Phụ lục III (kiểm soát đặc biệt); chỉ ghi nhận tại phụ lục tham chiếu (${plNames}) — không phát sinh yêu cầu giấy phép nhập khẩu hóa chất (lưu ý ngưỡng tồn trữ sự cố nếu có ở Phụ lục IV).`,
      };
    } else {
      trackB = {
        maKetLuan: 'KHONG_NAM_TRONG_DANH_MUC_ND24',
        muc: 'INFO',
        customsBlocking: false,
        canCu: hoChat ? 'Phụ lục III Nghị định 24/2026/NĐ-CP' : 'Nghị định 24/2026/NĐ-CP (1.387 dòng qua 4 Phụ lục)',
        tomTatVi: hoChat ? `Số CAS ${casDaTra.map((x) => x.cas).join(', ')} không in trong Phụ lục III của Nghị định 24/2026/NĐ-CP. ${hoChat.cau}` : `Toàn bộ ${casDaTra.length} mã CAS đã tra cứu (${casDaTra.map((x) => x.cas).join(', ')}) không nằm trong cả 4 Phụ lục của Nghị định 24/2026/NĐ-CP.`,
      };
    }
    canXem = Boolean(hoChat) && !trackB.customsBlocking && ((/^CAN_XAC_/.test(trackB.maKetLuan) && !(trackB.phuLucApDung === 'II' && mucDich === 'TU_SU_DUNG')) || Boolean(pl3UnknownWeightExtraNotice) || (ho.chuaRo.length > 0 && !exemptInfo));
    if (canXem && ho.chuaRo.length && ['KHONG_NAM_TRONG_DANH_MUC_ND24', 'CHI_THUOC_PHU_LUC_THAM_CHIEU_ND24'].includes(trackB.maKetLuan)) trackB = { ...trackB, maKetLuan: 'CAN_DOI_CHIEU_HO_CHAT_PL3', muc: 'NOTICE', phuLucApDung: 'III' };
  }

  // ── Bước 1: Đánh giá Trục A (Khai báo hóa chất nhập khẩu qua 1CQG — Điều 6 NĐ 26/2026/NĐ-CP) ──
  let trackA = null;
  if (TRACK_A_CHAPTERS.has(hsChapter)) {
    if (laThuNghiemMoi && massKg !== null && massKg < 1) {
      trackA = {
        batBuoc: false,
        maKetLuan: 'MIEN_TRU_HOA_CHAT_MOI_DUOI_1KG',
        canCu: 'Điều 6 khoản 7 điểm d Nghị định 26/2026/NĐ-CP',
        tomTatVi: `Miễn trừ khai báo hóa chất nhập khẩu qua Cổng thông tin một cửa quốc gia vì nhập khẩu dưới 01 kg (${dinhDangSoVi(massKg)} kg) hóa chất mới để thử nghiệm, đánh giá đặc tính hóa lý theo điểm d khoản 7 Điều 6 NĐ 26/2026/NĐ-CP.`,
      };
    } else if (!laThuNghiemMoi && massKg !== null && massKg < 10) {
      trackA = {
        batBuoc: false,
        maKetLuan: 'MIEN_TRU_DUOI_10KG',
        canCu: 'Điều 6 khoản 7 điểm c Nghị định 26/2026/NĐ-CP',
        tomTatVi: `Miễn trừ khai báo hóa chất nhập khẩu qua Cổng thông tin một cửa quốc gia vì nhập khẩu dưới 10 kg (${dinhDangSoVi(massKg)} kg) hóa chất thuộc Chương 28–29 theo điểm c khoản 7 Điều 6 NĐ 26/2026/NĐ-CP.`,
      };
    } else if (trackB?.maKetLuan === 'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB') {
      trackA = {
        batBuoc: false,
        maKetLuan: 'MIEN_TRU_DA_CO_GP_NK_KSDB',
        canCu: 'Điều 6 khoản 7 điểm a Nghị định 26/2026/NĐ-CP',
        tomTatVi: 'Miễn trừ khai báo hóa chất nhập khẩu qua Cổng thông tin một cửa quốc gia khi đã được cơ quan có thẩm quyền cấp Giấy phép nhập khẩu hóa chất cần kiểm soát đặc biệt (Phụ lục III) theo điểm a khoản 7 Điều 6 NĐ 26/2026/NĐ-CP.',
      };
    } else {
      trackA = {
        batBuoc: true,
        maKetLuan: 'KHAI_BAO_HOA_CHAT_NHAP_KHAU_NSW',
        canCu: 'Điều 6 khoản 1 Nghị định 26/2026/NĐ-CP',
        tomTatVi: 'Mã HS thuộc Chương 28–29 phải thực hiện khai báo hóa chất nhập khẩu trước khi thông quan qua Cổng thông tin một cửa quốc gia theo Điều 6 khoản 1 NĐ 26/2026/NĐ-CP (trừ các trường hợp miễn trừ khoản 7 Điều 6: dưới 10 kg, dưới 01 kg hóa chất mới thử nghiệm, hoặc đã có GP NK hóa chất KSĐB/cấm).',
      };
    }
  } else {
    trackA = {
      batBuoc: false,
      maKetLuan: 'MIEN_TRU_KHAI_BAO_NSW',
      canCu: 'Khoản 1 và điểm đ khoản 7 Điều 6 Nghị định 26/2026/NĐ-CP',
      tomTatVi: 'Mã HS ngoài Chương 28–29 (hỗn hợp chất không thuộc Chương 28 và Chương 29, kể cả có chứa hóa chất thuộc Chương 28–29) được MIỄN TRỪ khai báo hóa chất nhập khẩu qua Cổng thông tin một cửa quốc gia theo khoản 1 và điểm đ khoản 7 Điều 6 NĐ 26/2026/NĐ-CP (Nghị định 113/2017/NĐ-CP đã hết hiệu lực từ 17/01/2026 theo khoản 3 Điều 31 NĐ 26/2026/NĐ-CP).',
    };
  }

  // ── Sinh mảng policyLines tương thích lib/policy-levels.js ──
  const policyLines = [];
  if (parsedIngredients.length === 0) {
    const ghiChuMienNsw = TRACK_A_CHAPTERS.has(hsChapter)
      ? 'Mã thuộc Chương 28–29 lưu ý nghĩa vụ khai báo hóa chất nhập khẩu 1CQG (Điều 6 NĐ 26/2026/NĐ-CP).'
      : 'Hỗn hợp ngoài Chương 28–29 được miễn khai báo hóa chất nhập khẩu 1CQG (điểm đ khoản 7 Điều 6 NĐ 26/2026/NĐ-CP).';
    policyLines.push({
      text: `Chế phẩm/hóa chất (chưa có mã CAS đầu vào) — cần đối chiếu MSDS/COA (mã CAS, hàm lượng khối lượng, mục đích nhập khẩu) theo NĐ 24/2026/NĐ-CP và NĐ 26/2026/NĐ-CP. ${ghiChuMienNsw}`,
      level: 'NOTICE',
      rule: 'CAS_CAN_XAC_MINH_MSDS',
      soHieu: '24/2026/NĐ-CP',
      reasonVi: trackB.tomTatVi,
      source: 'cas-nd24-2026',
    });
  } else {
    const ruleMap = {
      YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB: 'CAS_ND24_PL3_GIAY_PHEP_NK',
      CAN_XAC_MINH_HAM_LUONG_PL3: 'CAS_ND24_PL3_CAN_HAM_LUONG',
      YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT: 'CAS_ND24_PL2_GCN_KINH_DOANH',
      CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN: 'CAS_ND24_PL2_CONG_BO_TU_SU_DUNG',
      CAN_XAC_DINH_MUC_DICH_NHAP_KHAU_HOA_CHAT_CO_DIEU_KIEN: 'CAS_ND24_PL2_CAN_MUC_DICH',
      CAN_XAC_MINH_HAM_LUONG_PL2: 'CAS_ND24_PL2_CAN_HAM_LUONG',
      MIEN_TRU_THANH_PHAM_DIEU_21_K6: 'CAS_ND26_MIEN_THANH_PHAM',
      MIEN_TRU_NONG_DO_DUOI_0_1_PHAN_TRAM: 'CAS_ND26_MIEN_NONG_DO_0_1',
      KHONG_THUOC_HON_HOP_HOA_CHAT_KSDB: 'CAS_ND24_PL3_DUOI_NGUONG',
      KHONG_THUOC_HON_HOP_HOA_CHAT_CO_DIEU_KIEN: 'CAS_ND24_PL2_DUOI_NGUONG',
      CHI_THUOC_PHU_LUC_THAM_CHIEU_ND24: 'CAS_ND24_PHU_LUC_THAM_CHIEU',
      KHONG_NAM_TRONG_DANH_MUC_ND24: 'CAS_ND24_KHONG_THUOC_DANH_MUC',
      CAN_DOI_CHIEU_HO_CHAT_PL3: 'CAS_ND24_PL3_DOI_CHIEU_HO',
    };
    const soHieuTrackB = [
      'YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB',
      'YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT',
      'CONG_BO_MUC_DICH_SU_DUNG_CSDL_HOA_CHAT_KHONG_CAN_GCN',
      'CAN_XAC_DINH_MUC_DICH_NHAP_KHAU_HOA_CHAT_CO_DIEU_KIEN',
      'MIEN_TRU_THANH_PHAM_DIEU_21_K6',
      'MIEN_TRU_NONG_DO_DUOI_0_1_PHAN_TRAM',
    ].includes(trackB.maKetLuan)
      ? '26/2026/NĐ-CP'
      : '24/2026/NĐ-CP';

    policyLines.push({
      text: `${trackB.tomTatVi} (${trackB.canCu})`,
      level: trackB.muc,
      rule: ruleMap[trackB.maKetLuan] || 'CAS_ND24_EVAL',
      soHieu: soHieuTrackB,
      reasonVi: trackB.tomTatVi,
      source: 'cas-nd24-2026',
      ...(canXem ? { reviewByName: true } : {}),
    });
    if (canXem && ho.chuaRo.length && trackB.maKetLuan !== 'CAN_DOI_CHIEU_HO_CHAT_PL3') {
      policyLines.push({ text: `Số CAS ${ho.chuaRo.join(', ')} không in trong Phụ lục III của Nghị định 24/2026/NĐ-CP. ${hoChat.cau}`, level: 'NOTICE', rule: 'CAS_ND24_PL3_DOI_CHIEU_HO', soHieu: '24/2026/NĐ-CP', reasonVi: hoChat.cau, source: 'cas-nd24-2026', reviewByName: true });
    }

    if (pl3UnknownWeightExtraNotice) {
      policyLines.push({
        text: `${pl3UnknownWeightExtraNotice} (Mục II Phụ lục III NĐ 24/2026/NĐ-CP; Điều 14 NĐ 26/2026/NĐ-CP)`,
        level: 'NOTICE',
        rule: 'CAS_ND24_PL3_CAN_HAM_LUONG',
        soHieu: '24/2026/NĐ-CP',
        reasonVi: pl3UnknownWeightExtraNotice,
        source: 'cas-nd24-2026',
      });
    }

    if (trackA.batBuoc) {
      policyLines.push({
        text: `Phải khai báo hóa chất nhập khẩu trước khi thông quan qua Cổng thông tin một cửa quốc gia — ${trackA.canCu}`,
        level: 'BLOCKING',
        rule: 'CAS_ND26_KHAI_BAO_NSW',
        soHieu: '26/2026/NĐ-CP',
        reasonVi: trackA.tomTatVi,
        source: 'cas-nd24-2026',
      });
    } else {
      policyLines.push({
        text: `Miễn khai báo hóa chất nhập khẩu qua Cổng thông tin một cửa quốc gia (${trackA.maKetLuan}) — ${trackA.canCu}`,
        level: 'INFO',
        rule: 'CAS_ND26_MIEN_KHAI_BAO_NSW',
        soHieu: '26/2026/NĐ-CP',
        reasonVi: trackA.tomTatVi,
        source: 'cas-nd24-2026',
      });
    }

    for (const ref of phuLucThamChieu) {
      if (ref.phuLuc === 'IV') {
        policyLines.push({
          text: `Phụ lục IV NĐ 24/2026/NĐ-CP: CAS ${ref.cas} (${ref.tenVi}) có ngưỡng tồn trữ ${ref.nguongKg || 'theo Bảng A'} kg lập Kế hoạch phòng ngừa, ứng phó sự cố hóa chất`,
          level: 'INFO',
          rule: 'CAS_ND24_PL4_SU_CO',
          soHieu: '24/2026/NĐ-CP',
          reasonVi: ref.dieuKhoan,
          source: 'cas-nd24-2026',
        });
      } else if (ref.phuLuc === 'XIX_TT01_2026') {
        policyLines.push({
          text: `Phụ lục XIX TT 01/2026/TT-BCT: CAS ${ref.cas} (${ref.tenVi}) phải khai báo trên CSDL chuyên ngành hóa chất và công bố thông tin hóa chất nguy hiểm trong sản phẩm theo Điều 29 NĐ 26/2026/NĐ-CP`,
          level: 'NOTICE',
          rule: 'CAS_TT01_PL19_CONG_BO',
          soHieu: '01/2026/TT-BCT',
          reasonVi: ref.dieuKhoan,
          source: 'cas-nd24-2026',
        });
      }
    }
  }

  return {
    schema: 'HoaChatPolicyEngineV2026',
    version: docCatalog().version,
    hsCode: hs8 || null,
    hsChapter: hsChapter || null,
    laHonHop,
    coCasDauVao: parsedIngredients.length > 0,
    importPurpose: mucDich,
    productCategory: loaiSp,
    canCuHienHanh: ['69/2025/QH15', '24/2026/NĐ-CP', '26/2026/NĐ-CP'],
    trackA_khaiBaoNsw: trackA,
    trackB_danhMucNd24: trackB,
    casDaTra,
    casTrung,
    casKhongTrongNd24,
    phuLucThamChieu,
    luuYBoSung,
    policyLines,
  };
}

module.exports = {
  CHEM_SCOPE_CHAPTERS,
  MIXTURE_CHAPTERS,
  PRODUCT_CATEGORY_VALUES,
  EXEMPT_PRODUCT_CATEGORIES,
  kiemCasMod10,
  trichThanhPhanCas,
  traCuuCas,
  danhMucNd24: () => docCatalog().danhMuc,
  hoKhongCasNd24: () => docCatalog().hoKhongCas,
  bangChatKiemSoat: () => docCatalog().chatKiemSoat,
  thamQuyenPl3,
  nguongHonHopPl3,
  thanhPhanChiCoTen,
  CAU_MIEN_THANH_PHAM,
  chuanHoaMucDich,
  danhGiaChinhSachHoaChat,
  thongTinDanhMucNd24,
};
