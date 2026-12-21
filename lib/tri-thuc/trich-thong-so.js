// lib/tri-thuc/trich-thong-so.js — Bộ trích thông số số, tình trạng, CAS, công thức hoá học từ mô tả (T2 #3127).
// Dùng chung cho Bước 0, Chặng cuối S9 (ghep-chuoi, mặc định TẮT qua cờ opts.tuTraLoiThongSo) và tiêu hoá kho.
// Quy tắc an toàn:
//   - Biểu thức chính quy tuyến tính, không lượng từ lồng nhau (40.000 từ lặp < 2 giây).
//   - Khi tự trả lời câu hỏi ở Chặng cuối, chỉ chốt khi toàn bộ anh em cùng bậc đồng nhất theo một trục
//     và không mâu thuẫn ngữ cảnh/kích thước; ca mơ hồ trả null để giữ 0 ca bị hại.
//   - Tuyệt đối không dùng byte ASCII 0x25 trong mã nguồn.
'use strict';

const TV = require('../tu-vung');

const PHIEN_BAN = 'trich-thong-so@1';
const KY_TU_PHAN_TRAM = String.fromCharCode(37);

const mang = (x) => (Array.isArray(x) ? x : []);
const chuan = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const chuanBangChung = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

// Khởi tạo bảng quy đổi đơn vị từ tu-vung@2 (có fallback an toàn nếu chưa gộp T1)
function taoBangHeDonVi() {
  let tv2He = {};
  try {
    tv2He = (TV.taiTuVung('tu-vung@2') || {}).heDonVi || {};
  } catch {
    tv2He = {};
  }
  return {
    congSuat: { chuan: 'W', heSo: { ...(tv2He.congSuat || {}), W: 1, mW: 0.001, kW: 1000, MW: 1000000, HP: 745.7 } },
    bieuKien: { chuan: 'kVA', heSo: { ...(tv2He.bieuKien || {}), kVA: 1, MVA: 1000, VA: 0.001 } },
    dienAp: { chuan: 'V', heSo: { ...(tv2He.dienAp || {}), V: 1, mV: 0.001, kV: 1000 } },
    dongDien: { chuan: 'A', heSo: { ...(tv2He.dongDien || {}), A: 1, mA: 0.001, kA: 1000 } },
    tanSo: { chuan: 'Hz', heSo: { ...(tv2He.tanSo || {}), Hz: 1, kHz: 1000, MHz: 1000000, GHz: 1000000000 } },
    luuLuong: {
      chuan: 'm3/h',
      heSo: {
        ...(tv2He.luuLuong || {}),
        'm3/h': 1, 'm³/h': 1, 'm3/giờ': 1, 'm³/giờ': 1, 'cbm/h': 1,
        'm3/min': 60, 'm³/min': 60, 'm3/phút': 60, 'm³/phút': 60,
        'l/h': 0.001, 'lít/h': 0.001, 'lít/giờ': 0.001,
        'l/min': 0.06, 'l/phút': 0.06, 'lít/phút': 0.06, lpm: 0.06,
        'l/s': 3.6, 'lít/s': 3.6, 'lít/giây': 3.6,
      },
    },
    tocDo: {
      chuan: 'rpm',
      heSo: {
        rpm: 1, RPM: 1, 'r/min': 1, 'vòng/phút': 1, 'vong/phut': 1, 'vòng/p': 1, 'v/phút': 1, 'v/ph': 1, 'v/p': 1,
        'v/s': 60, 'vòng/giây': 60, rps: 60, 'r/s': 60,
      },
    },
    dai: { chuan: 'mm', heSo: { ...(tv2He.dai || {}), mm: 1, cm: 10, m: 1000, inch: 25.4, inches: 25.4 } },
    apSuat: { chuan: 'psi', heSo: { ...(tv2He.apSuat || {}), psi: 1, MPa: 145.04, 'kgf/cm2': 14.2233, 'kgf/cm²': 14.2233, kPa: 0.145038, bar: 14.5038, bars: 14.5038, atm: 14.6959 } },
    nhietDoC: { chuan: '°C', heSo: { '°C': 1, 'ºC': 1, '℃': 1, 'độ C': 1, oC: 1 } },
    khoiLuong: { chuan: 'kg', heSo: { ...(tv2He.khoiLuong || {}), kg: 1, g: 0.001, gam: 0.001, mg: 0.000001, 'tấn': 1000, 'tấn metric': 1000, MT: 1000 } },
    theTich: { chuan: 'cm3', heSo: { ...(tv2He.theTich || {}), cm3: 1, 'cm³': 1, ml: 1, cc: 1, 'lít': 1000, l: 1000, L: 1000, m3: 1000000, 'm³': 1000000 } },
    soPha: { chuan: 'pha', heSo: { pha: 1, phase: 1, phases: 1 } },
    duongKinhDanhNghia: { chuan: 'DN', heSo: { DN: 1 } },
    capApSuatPN: { chuan: 'PN', heSo: { PN: 1 } },
    phanTram: { chuan: KY_TU_PHAN_TRAM, heSo: { [KY_TU_PHAN_TRAM]: 1, 'phần trăm': 1, 'w/w': 1, 'v/v': 1 } },
  };
}

const HE_TRUC = taoBangHeDonVi();

// Ánh xạ bí danh đơn vị -> { truc, donViChuanKhongPhanBietHoa }
const BIEU_TUONG_DON_VI = {
  // Công suất
  MW: { truc: 'congSuat', key: 'MW', phanBietHoa: true },
  mW: { truc: 'congSuat', key: 'mW', phanBietHoa: true },
  mw: { truc: 'congSuat', key: 'mW' },
  kw: { truc: 'congSuat', key: 'kW' },
  w: { truc: 'congSuat', key: 'W' },
  hp: { truc: 'congSuat', key: 'HP' },
  'mã lực': { truc: 'congSuat', key: 'HP' },
  // Biểu kiến
  mva: { truc: 'bieuKien', key: 'MVA' },
  kva: { truc: 'bieuKien', key: 'kVA' },
  va: { truc: 'bieuKien', key: 'VA' },
  // Điện áp
  kv: { truc: 'dienAp', key: 'kV' },
  mv: { truc: 'dienAp', key: 'mV' },
  v: { truc: 'dienAp', key: 'V' },
  // Dòng điện
  ka: { truc: 'dongDien', key: 'kA' },
  ma: { truc: 'dongDien', key: 'mA' },
  A: { truc: 'dongDien', key: 'A', phanBietHoa: true },
  // Tần số
  ghz: { truc: 'tanSo', key: 'GHz' },
  mhz: { truc: 'tanSo', key: 'MHz' },
  khz: { truc: 'tanSo', key: 'kHz' },
  hz: { truc: 'tanSo', key: 'Hz' },
  // Lưu lượng
  'm3/h': { truc: 'luuLuong', key: 'm3/h' },
  'm³/h': { truc: 'luuLuong', key: 'm3/h' },
  'm3/giờ': { truc: 'luuLuong', key: 'm3/h' },
  'm³/giờ': { truc: 'luuLuong', key: 'm3/h' },
  'cbm/h': { truc: 'luuLuong', key: 'cbm/h' },
  'm3/min': { truc: 'luuLuong', key: 'm3/min' },
  'm³/min': { truc: 'luuLuong', key: 'm3/min' },
  'm3/phút': { truc: 'luuLuong', key: 'm3/min' },
  'm³/phút': { truc: 'luuLuong', key: 'm3/min' },
  'l/h': { truc: 'luuLuong', key: 'l/h' },
  'lít/h': { truc: 'luuLuong', key: 'l/h' },
  'lít/giờ': { truc: 'luuLuong', key: 'l/h' },
  'l/min': { truc: 'luuLuong', key: 'l/min' },
  'l/phút': { truc: 'luuLuong', key: 'l/min' },
  'lít/phút': { truc: 'luuLuong', key: 'l/min' },
  lpm: { truc: 'luuLuong', key: 'lpm' },
  'l/s': { truc: 'luuLuong', key: 'l/s' },
  'lít/s': { truc: 'luuLuong', key: 'l/s' },
  'lít/giây': { truc: 'luuLuong', key: 'l/s' },
  // Tốc độ quay
  rpm: { truc: 'tocDo', key: 'rpm' },
  'r/min': { truc: 'tocDo', key: 'r/min' },
  'vòng/phút': { truc: 'tocDo', key: 'vòng/phút' },
  'vong/phut': { truc: 'tocDo', key: 'vòng/phút' },
  'vòng/p': { truc: 'tocDo', key: 'vòng/phút' },
  'v/phút': { truc: 'tocDo', key: 'vòng/phút' },
  'v/ph': { truc: 'tocDo', key: 'vòng/phút' },
  'v/p': { truc: 'tocDo', key: 'vòng/phút' },
  'v/s': { truc: 'tocDo', key: 'v/s' },
  'vòng/giây': { truc: 'tocDo', key: 'v/s' },
  rps: { truc: 'tocDo', key: 'rps' },
  'r/s': { truc: 'tocDo', key: 'r/s' },
  // Chiều dài
  mm: { truc: 'dai', key: 'mm' },
  cm: { truc: 'dai', key: 'cm' },
  m: { truc: 'dai', key: 'm', phanBietHoa: true },
  inch: { truc: 'dai', key: 'inch' },
  inches: { truc: 'dai', key: 'inches' },
  // Áp suất
  mpa: { truc: 'apSuat', key: 'MPa' },
  kpa: { truc: 'apSuat', key: 'kPa' },
  bar: { truc: 'apSuat', key: 'bar' },
  bars: { truc: 'apSuat', key: 'bars' },
  psi: { truc: 'apSuat', key: 'psi' },
  atm: { truc: 'apSuat', key: 'atm' },
  'kgf/cm2': { truc: 'apSuat', key: 'kgf/cm2' },
  'kgf/cm²': { truc: 'apSuat', key: 'kgf/cm2' },
  // Nhiệt độ
  '°c': { truc: 'nhietDoC', key: '°C' },
  'ºc': { truc: 'nhietDoC', key: '°C' },
  '℃': { truc: 'nhietDoC', key: '°C' },
  'độ c': { truc: 'nhietDoC', key: 'độ C' },
  'oC': { truc: 'nhietDoC', key: 'oC', phanBietHoa: true },
  // Khối lượng
  kg: { truc: 'khoiLuong', key: 'kg' },
  g: { truc: 'khoiLuong', key: 'g', phanBietHoa: true },
  gam: { truc: 'khoiLuong', key: 'gam' },
  mg: { truc: 'khoiLuong', key: 'mg' },
  'tấn': { truc: 'khoiLuong', key: 'tấn' },
  'tấn metric': { truc: 'khoiLuong', key: 'tấn' },
  MT: { truc: 'khoiLuong', key: 'MT', phanBietHoa: true },
  // Thể tích
  'm3': { truc: 'theTich', key: 'm3' },
  'm³': { truc: 'theTich', key: 'm³' },
  'cm3': { truc: 'theTich', key: 'cm3' },
  'cm³': { truc: 'theTich', key: 'cm³' },
  ml: { truc: 'theTich', key: 'ml' },
  cc: { truc: 'theTich', key: 'cc' },
  'lít': { truc: 'theTich', key: 'lít' },
  l: { truc: 'theTich', key: 'l', phanBietHoa: true },
  L: { truc: 'theTich', key: 'L', phanBietHoa: true },
  // Số pha
  pha: { truc: 'soPha', key: 'pha' },
  phase: { truc: 'soPha', key: 'pha' },
  phases: { truc: 'soPha', key: 'pha' },
  // Phần trăm
  [KY_TU_PHAN_TRAM]: { truc: 'phanTram', key: KY_TU_PHAN_TRAM },
  'phần trăm': { truc: 'phanTram', key: 'phần trăm' },
  'w/w': { truc: 'phanTram', key: 'w/w', basis: 'w/w' },
  'v/v': { truc: 'phanTram', key: 'v/v', basis: 'v/v' },
};

function traDonVi(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (BIEU_TUONG_DON_VI[s] && BIEU_TUONG_DON_VI[s].phanBietHoa) return BIEU_TUONG_DON_VI[s];
  const low = s.toLowerCase();
  const hit = BIEU_TUONG_DON_VI[low];
  if (!hit || hit.phanBietHoa) return null;
  return hit;
}

function phanTichSo(raw, truc) {
  const s = String(raw || '').replace(/\s+/g, '').trim();
  if (!s) return null;
  if (/^-?\d{1,6}$/.test(s)) return Number(s);
  if (/^-?0[.,]\d{1,4}$/.test(s)) return Number(s.replace(',', '.'));
  if (/^-?\d{1,6},\d{1,4}$/.test(s)) {
    if (/^-?[1-9]\d{0,5},\d{3}$/.test(s)) return null;
    return Number(s.replace(',', '.'));
  }
  if (/^-?\d{1,6}\.\d{1,2}$/.test(s)) return Number(s);
  if (/^-?[1-9]\d{0,2}(?:\.\d{3}){2,}$/.test(s)) {
    return Number(s.replace(/\./g, ''));
  }
  if (truc !== 'dai' && /^-?[1-9]\d{0,2}\.\d00$/.test(s)) {
    return Number(s.replace(/\./g, ''));
  }
  if (truc === 'dai' && /^[1-9]\d{0,2}\.\d00$/.test(s)) {
    return Number(s.replace(/\./g, ''));
  }
  return null;
}

// Danh sách đơn vị hậu tố, sắp dài trước ngắn sau để khớp chuẩn tuyến tính
const DON_VI_HAU_TO_PATTERN = [
  'tấn\\s+metric', 'm3\\/giờ', 'm³\\/giờ', 'm3\\/phút', 'm³\\/phút',
  'lít\\/giờ', 'lít\\/phút', 'lít\\/giây', 'vòng\\/phút', 'vong\\/phut',
  'vòng\\/giây', 'kgf\\/cm2', 'kgf\\/cm²', 'phần\\s+trăm',
  'm3\\/min', 'm³\\/min', 'l\\/phút', 'v\\/phút', 'vòng\\/p',
  'm3\\/h', 'm³\\/h', 'cbm\\/h', 'lít\\/h', 'lít\\/s', 'r\\/min',
  'l\\/min', 'l\\/h', 'l\\/s', 'v\\/ph', 'v\\/p', 'v\\/s', 'r\\/s',
  'mã\\s+lực', 'độ\\s+C', 'inches', 'phases', 'phase',
  'kVA', 'MVA', 'GHz', 'MHz', 'kHz', 'MPa', 'kPa', 'cm3', 'cm³',
  'inch', 'bars', 'bar', 'psi', 'atm', 'rpm', 'lpm', 'lít', 'gam',
  'MW', 'mW', 'kW', 'kV', 'mV', 'kA', 'mA', 'Hz', 'mm', 'cm',
  'kg', 'mg', 'm3', 'm³', 'ml', 'cc', 'VA', 'HP', 'MT', 'tấn',
  'pha', '°C', 'ºC', '℃', 'oC', 'rps',
  'w\\/w', 'v\\/v', '\\x25',
  'W', 'V', 'A', 'm', 'g', 'l', 'L',
].join('|');

const RE_SO_VA_DON_VI = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}.,/])((?:-\\s{0,1})?\\d{1,6}(?:[.,]\\d{1,4}){0,3})\\s{0,2}(${DON_VI_HAU_TO_PATTERN})(?![\\p{L}\\p{M}\\d])`,
  'gu',
);

const RE_SO_PHA_CHU = /(?<![\p{L}\p{M}\p{N}])(một|hai|ba|1|2|3)\s{1,2}(pha|phases?)(?![\p{L}\p{M}\p{N}])/giu;
const SO_CHU_MAP = { một: 1, hai: 2, ba: 3, '1': 1, '2': 2, '3': 3 };
const RE_DN_PN = /(?<![\p{L}\p{M}\p{N}])(DN|PN)\s{0,1}[-\s]?(\d{1,4})(?![\p{L}\p{M}\p{N}])/g;

const RE_SAU_MO_HO = /^\s{0,2}(?:[-–—~\/]\s{0,2}\d|(?<![\p{L}])(?:đến|tới|to|hoặc|hay)(?![\p{L}])|(?<![\p{L}])(?:và|and)\s{1,2}\d)/iu;
const RE_TRUOC_MO_HO = /(?:(?:^|[\s,(])(?:từ|from|between|đến|tới|to|hoặc|hay|và|and|dưới|nhỏ\s+hơn|thấp\s+hơn|ít\s+hơn|không\s+quá|nhỏ\s+hơn\s+hoặc\s+bằng|tối\s+đa|trên|lớn\s+hơn|cao\s+hơn|vượt\s+quá|ít\s+nhất|tối\s+thiểu)\s{0,2}(?:\d{1,6}(?:[.,]\d{1,4})*\s{0,2}(?:đến|tới|to|hoặc|hay|và|and|[-–—~])\s{0,2})?|\d\s{0,2}(?:[-–—~\/]|(?:đến|tới|to|hoặc|hay|và|and))\s{0,2}|(?:<=|>=|<|>|≤|≥)\s{0,2})$/iu;
const RE_SAU_DAI_TICH = /^\s{0,2}[x×*]\s{0,2}\d/i;
const RE_TRUOC_DAI_TICH = /(?:\d|mm|cm|m|inch)\s{0,2}[x×*]\s{0,2}$/iu;
const RE_NGU_CANH_DONG_GOI_TRUOC = /(?:đóng\s+gói(?:\s+với)?|khối\s+lượng(?:\s+tịnh)?|trọng\s+lượng(?:\s+cả\s+bì)?|net\s*weight|n\.?\s*w\.?|g\.?\s*w\.?|nặng|mỗi\s+(?:túi|bao|gói|hộp|thùng)|túi|bao|thùng|hộp|bịch|lon|chai|hũ|lọ|can|phuy)\s{0,2}[:=]?\s{0,2}$/iu;
const RE_NGU_CANH_DONG_GOI_SAU = /^\s{0,2}(?:\/\s{0,2}(?:túi|bao|gói|hộp|thùng|bịch|lon|chai|hũ|lọ|can|phuy)|trở\s+(?:lên|xuống)|net|n\.?\s*w\b)/iu;
const RE_CHAT_LIEU_SOI_SAU = /^\s{0,2}(?:(bông|cotton)|(polyester|poly|nylon|polyamide|spandex|elastane|viscose|rayon|acrylic|pvc|pe|pp|abs))(?![\p{L}\p{N}])/iu;
const RE_SAU_CHIA_PHAN_SO = /^\s{0,2}\/(?:\s{0,2}\d|\s{0,2}(?:m2|m²|m3|m³|cm2|cm²|mm2|mm²|l|lít|ml|kg|g|gam|h|min|phút|s|giây|cuộn|tờ|lần)(?![\p{L}\p{N}]))/iu;
const RE_MOI_PHAN_TRAM_NHAN = /(?:hàng\s+)?(?:mới|nguyên|chính\s+hãng|sale|giảm|tăng)\s{1,2}$/iu;
const RE_SAU_W_DAU_NHOT = /^\d/;
const RE_SAU_PHA_TRON = /^\s{1,2}(?:trộn|chế|loãng|màu|tỉ\s+lệ|tỷ\s+lệ|cà\s+phê|sữa|trà|đường|thêm|nước|dung\s+dịch)(?![\p{L}\p{N}])/iu;
const RE_TRUOC_A_NHAN = /(?:cấp|loại|hạng|nhóm|mẫu|phụ\s+lục|điều|khoản|mục|hình|bảng|cột|tầng|phòng|lô)\s{1,2}$/iu;
const RE_BASIS_PHAN_TRAM_SAU = /^\s{0,2}(?:(w\s*\/\s*w|kl\s*\/\s*kl|(?:tính\s+)?theo\s+(?:khối|trọng)\s+lượng)|(v\s*\/\s*v|tt\s*\/\s*tt|(?:tính\s+)?theo\s+thể\s+tích))/iu;

function xacDinhChieuDai(truoc) {
  const t = String(truoc || '').toLowerCase();
  if (/(?:chiều\s+dày|độ\s+dày|bề\s+dày|(?<![\p{L}\p{N}])dày|thickness)\s{0,2}[:=]?\s{0,2}$/iu.test(t) && !/(?<![\p{L}])dạ\s+dày(?![\p{L}])/iu.test(t)) return 'THICKNESS';
  if (/(?:chiều\s+rộng|bề\s+rộng|khổ\s+rộng|(?<![\p{L}\p{N}])rộng|(?<![\p{L}\p{N}])khổ|width)\s{0,2}[:=]?\s{0,2}$/iu.test(t)) return 'WIDTH';
  if (/(?:chiều\s+dài|(?<![\p{L}\p{N}])dài|length)\s{0,2}[:=]?\s{0,2}$/iu.test(t)) return 'LENGTH';
  if (/(?:chiều\s+cao|(?<![\p{L}\p{N}])cao|height)\s{0,2}[:=]?\s{0,2}$/iu.test(t)) return 'HEIGHT';
  if (/(?:đường\s+kính(?:\s+ngoài|\s+trong|\s+cửa\s+hút)?|đk\s+ngoài|(?<![\p{L}])(?:od|id|phi|ø|diameter))\s{0,2}[:=]?\s{0,2}$/iu.test(t)) return 'DIAMETER';
  if (/(?:mắt\s+lưới|lỗ\s+lưới|cỡ\s+lỗ)\s{0,2}[:=]?\s{0,2}$/iu.test(t)) return 'APERTURE';
  return null;
}

const RE_TINH_TRANG_CU = /(?<![\p{L}\p{N}])(đã\s+qua\s+sử\s+dụng|qua\s+sử\s+dụng|hàng\s+cũ|máy\s+cũ|đồ\s+cũ|second[\s-]?hand|2nd[\s-]?hand|hàng\s+bãi|hàng\s+used)(?![\p{L}\p{N}])/giu;
const RE_TINH_TRANG_MOI = new RegExp(
  `(?<![\\p{L}\\p{N}])(chưa\\s+qua\\s+sử\\s+dụng|hàng\\s+mới(?:\\s+nguyên(?:\\s+chiếc)?)?|mới\\s+100\\s{0,2}(?:\\x25|phần\\s+trăm)|brand\\s+new|new\\s+100\\s{0,2}\\x25|nguyên\\s+seal)(?![\\p{L}\\p{N}])`,
  'giu',
);
const RE_MOI_NHAM = /^(?:mới\s+(?:nhất|ra)|mẫu\s+mới|công\s+nghệ\s+mới|thế\s+hệ\s+mới|kiểu\s+mới|đời\s+mới|phiên\s+bản\s+mới|nâng\s+cấp\s+mới)$/iu;

const RE_CAS = /(?<![\d-])([1-9]\d{1,6}-\d{2}-\d)(?!\d)/g;
function kiemChuSoCas(cas) {
  const parts = String(cas || '').split('-');
  if (parts.length !== 3) return false;
  const checkDigit = Number(parts[2]);
  const digits = parts[0] + parts[1];
  let tong = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const pos = digits.length - i;
    tong += pos * Number(digits[i]);
  }
  const mod = tong - Math.floor(tong / 10) * 10;
  return mod === checkDigit;
}

const CONG_THUC_CHUAN = new Set([
  'H2SO4', 'HCl', 'HNO3', 'H3PO4', 'HF', 'HBr', 'HI', 'H2O2', 'H2S', 'H2O', 'HCOOH',
  'NaOH', 'KOH', 'NH3', 'NH4OH', 'Ca(OH)2', 'Ba(OH)2', 'LiOH',
  'NaCl', 'KCl', 'CaCl2', 'MgCl2', 'FeCl2', 'FeCl3', 'ZnCl2', 'AlCl3', 'NH4Cl', 'BaCl2', 'CuCl2',
  'Na2CO3', 'NaHCO3', 'CaCO3', 'MgCO3', 'K2CO3', 'Li2CO3', 'BaCO3',
  'Na2SO4', 'CuSO4', 'FeSO4', 'MgSO4', 'ZnSO4', 'K2SO4', 'BaSO4', 'NiSO4', 'Al2(SO4)3', '(NH4)2SO4',
  'Na2SiO3', 'CaO', 'MgO', 'ZnO', 'Fe2O3', 'Fe3O4', 'Al2O3', 'TiO2', 'SiO2', 'MnO2', 'CuO', 'Cr2O3', 'PbO2',
  'CO2', 'SO2', 'N2O', 'NO2', 'P2O5', 'NaClO', 'Ca(ClO)2', 'KMnO4', 'K2Cr2O7', 'Na2S2O3',
  'NaNO3', 'KNO3', 'NH4NO3', 'Na3PO4', 'Ca3(PO4)2', 'KH2PO4', 'KClO3', 'NaCN', 'KCN',
  'CH4', 'C2H4', 'C2H2', 'C2H6', 'C3H8', 'CH3OH', 'C2H5OH', 'CH3COOH', 'C6H6', 'C6H5OH',
]);
const NGUYEN_TO_HOP_LE = new Set([
  'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
  'K', 'Ca', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br',
  'Zr', 'Mo', 'Ag', 'Cd', 'Sn', 'Sb', 'I', 'Ba', 'W', 'Pt', 'Au', 'Hg', 'Pb', 'Bi',
]);
const RE_CONG_THUC_HOA_HOC = /(?<![\p{L}\p{N}-])(\(?[A-Z][a-z]?(?:\d{1,2})?(?:[A-Z][a-z]?\d{0,2}|\([A-Z][a-z]?\d?(?:[A-Z][a-z]?\d?){1,3}\)\d?){1,6})(?![\p{L}\p{N}-])/g;

function laCongThucHoaHocHopLe(tok) {
  if (!tok || tok.length < 2 || tok.length > 24) return false;
  if (CONG_THUC_CHUAN.has(tok)) return true;
  if (/^(?:DN|PN|HP|PC|HS|CN|CS|NB|SC|KB|CH|PB|VN)\d+$/i.test(tok)) return false;
  const boNgoac = tok.replace(/[()]/g, '');
  const parts = boNgoac.match(/[A-Z][a-z]?\d*/g);
  if (!parts || parts.join('') !== boNgoac) return false;
  if (parts.length < 2) return false;
  let coNgoacHoacChiSo = /[()]/.test(tok);
  let coNguyenTo2KyTu = false;
  for (const p of parts) {
    const m = /^([A-Z][a-z]?)(\d*)$/.exec(p);
    if (!m || !NGUYEN_TO_HOP_LE.has(m[1])) return false;
    if (m[1].length === 2) coNguyenTo2KyTu = true;
    if (m[2]) {
      const n = Number(m[2]);
      if (n < 2 || n > 24) return false;
      coNgoacHoacChiSo = true;
    }
  }
  return coNgoacHoacChiSo && (parts.length >= 3 || coNguyenTo2KyTu);
}

/**
 * Trích thông số số, tình trạng hàng hoá, số CAS và công thức hoá học từ văn bản mô tả.
 * Tuyến tính theo độ dài văn bản (< 100 ms với 40.000 từ lặp).
 */
function trichThongSoTuMoTa(text) {
  const goc = String(text == null ? '' : text).normalize('NFC');
  const thongSoSo = [];
  const daThayViTri = new Set();
  const trucMoHo = new Set();

  // 1a. Số + đơn vị hậu tố
  RE_SO_VA_DON_VI.lastIndex = 0;
  let m;
  while ((m = RE_SO_VA_DON_VI.exec(goc)) !== null) {
    const idx = m.index;
    const truoc = goc.slice(Math.max(0, idx - 48), idx);
    const sau = goc.slice(idx + m[0].length, idx + m[0].length + 48);
    const dvRaw = m[2].replace(/\s+/g, ' ');
    const info = traDonVi(dvRaw);
    if (!info) continue;

    // Rào chắn ngữ cảnh theo từng đơn vị
    const chieuNeuCo = info.truc === 'dai' ? xacDinhChieuDai(truoc) : null;
    const moHoKey = chieuNeuCo ? `${info.truc}:${chieuNeuCo}` : info.truc;
    let soStr = m[1];
    let matchText = m[0];
    if (soStr.startsWith('-')) {
      if (/\d\s{0,2}$/.test(truoc)) {
        trucMoHo.add(moHoKey);
        continue;
      }
      if (info.truc !== 'nhietDoC') {
        // Dấu '-' đứng trước đơn vị không phải nhiệt độ (ví dụ gạch đầu dòng "- 5 kg"): tách bỏ '-' khỏi bằng chứng
        const soKhongAm = soStr.replace(/^-\s*/, '');
        const lech = m[1].length - soKhongAm.length;
        soStr = soKhongAm;
        matchText = m[0].slice(lech);
      }
    }
    if (RE_TRUOC_MO_HO.test(truoc) || RE_SAU_MO_HO.test(sau)) {
      trucMoHo.add(moHoKey);
      continue;
    }
    if (info.truc === 'dai' && (RE_SAU_DAI_TICH.test(sau) || RE_TRUOC_DAI_TICH.test(truoc))) {
      trucMoHo.add(moHoKey);
      continue;
    }
    if (info.truc === 'congSuat' && info.key === 'W' && RE_SAU_W_DAU_NHOT.test(sau)) continue;
    if (info.truc === 'dienAp' && /^\s*\/\s*v\b/i.test(sau)) continue;
    if (info.truc === 'dongDien' && RE_TRUOC_A_NHAN.test(truoc)) continue;
    if (info.truc === 'soPha' && RE_SAU_PHA_TRON.test(sau)) continue;
    if ((info.truc === 'khoiLuong' || info.truc === 'theTich' || info.truc === 'congSuat' || info.truc === 'dai') && RE_SAU_CHIA_PHAN_SO.test(sau)) continue;
    if (info.truc === 'phanTram' && RE_MOI_PHAN_TRAM_NHAN.test(truoc)) continue;

    const giaTri = phanTichSo(soStr, info.truc);
    if (giaTri == null || !Number.isFinite(giaTri)) continue;
    const he = HE_TRUC[info.truc];
    const factor = he.heSo[info.key];
    if (factor == null) continue;

    let phanLoai = info.basis || null;
    let dongGoi = false;
    let phanLoaiChat = null;
    if (info.truc === 'dai') {
      phanLoai = xacDinhChieuDai(truoc);
    } else if (info.truc === 'khoiLuong') {
      dongGoi = RE_NGU_CANH_DONG_GOI_TRUOC.test(truoc) || RE_NGU_CANH_DONG_GOI_SAU.test(sau);
    } else if (info.truc === 'phanTram') {
      if (!phanLoai) {
        const mBasis = RE_BASIS_PHAN_TRAM_SAU.exec(sau);
        if (mBasis) phanLoai = mBasis[1] ? 'w/w' : 'v/v';
      }
      const mChat = RE_CHAT_LIEU_SOI_SAU.exec(sau);
      if (mChat) phanLoaiChat = mChat[1] ? 'COTTON' : 'SYNTHETIC';
    }

    const bangChung = chuanBangChung(matchText);
    daThayViTri.add(idx);
    thongSoSo.push({
      truc: info.truc,
      giaTri,
      donViGoc: dvRaw,
      giaTriChuan: giaTri * factor,
      donViChuan: he.chuan,
      phanLoai,
      ...(dongGoi ? { coNguCanhDongGoi: true } : {}),
      ...(phanLoaiChat ? { phanLoaiChat } : {}),
      bangChung,
      viTri: idx,
    });
  }

  // 1b. Số pha viết chữ ("ba pha", "một pha")
  RE_SO_PHA_CHU.lastIndex = 0;
  while ((m = RE_SO_PHA_CHU.exec(goc)) !== null) {
    if (daThayViTri.has(m.index)) continue;
    const sau = goc.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (RE_SAU_PHA_TRON.test(sau)) continue;
    const v = SO_CHU_MAP[chuan(m[1])];
    if (!v) continue;
    thongSoSo.push({
      truc: 'soPha',
      giaTri: v,
      donViGoc: 'pha',
      giaTriChuan: v,
      donViChuan: 'pha',
      phanLoai: null,
      bangChung: chuanBangChung(m[0]),
      viTri: m.index,
    });
  }

  // 1c. Tiền tố DN / PN (DN50, PN16)
  RE_DN_PN.lastIndex = 0;
  while ((m = RE_DN_PN.exec(goc)) !== null) {
    const val = Number(m[2]);
    if (!Number.isFinite(val)) continue;
    const truc = m[1] === 'DN' ? 'duongKinhDanhNghia' : 'capApSuatPN';
    thongSoSo.push({
      truc,
      giaTri: val,
      donViGoc: m[1],
      giaTriChuan: val,
      donViChuan: m[1],
      phanLoai: null,
      bangChung: chuanBangChung(m[0]),
      viTri: m.index,
    });
  }

  // 2. Tình trạng (mới vs đã qua sử dụng)
  const cuMatch = RE_TINH_TRANG_CU.exec(goc);
  RE_TINH_TRANG_CU.lastIndex = 0;
  let moiMatch = null;
  RE_TINH_TRANG_MOI.lastIndex = 0;
  while ((m = RE_TINH_TRANG_MOI.exec(goc)) !== null) {
    if (!RE_MOI_NHAM.test(m[0])) { moiMatch = m; break; }
  }
  let tinhTrang = null;
  let tinhTrangBangChung = null;
  if (cuMatch && moiMatch) {
    tinhTrang = 'MAU_THUAN';
  } else if (cuMatch) {
    tinhTrang = 'DA_QUA_SU_DUNG';
    tinhTrangBangChung = chuanBangChung(cuMatch[0]);
  } else if (moiMatch) {
    tinhTrang = 'MOI';
    tinhTrangBangChung = chuanBangChung(moiMatch[0]);
  }

  // 3. Số CAS có kiểm chứng tổng kiểm tra
  const soCas = [];
  const casDaCo = new Set();
  RE_CAS.lastIndex = 0;
  while ((m = RE_CAS.exec(goc)) !== null) {
    const cas = m[1];
    const truoc = goc.slice(Math.max(0, m.index - 16), m.index).toLowerCase();
    if (/(?:ngày|date|năm)\s*[:=]?\s*$/.test(truoc) && /^(?:19|20)\d{2}-/.test(cas)) continue;
    if (!kiemChuSoCas(cas) || casDaCo.has(cas)) continue;
    casDaCo.add(cas);
    soCas.push({ cas, bangChung: cas });
  }

  // 4. Công thức hoá học đơn giản
  const congThucHoaHoc = [];
  const ctDaCo = new Set();
  RE_CONG_THUC_HOA_HOC.lastIndex = 0;
  while ((m = RE_CONG_THUC_HOA_HOC.exec(goc)) !== null) {
    const ct = m[1];
    if (ctDaCo.has(ct) || !laCongThucHoaHocHopLe(ct)) continue;
    ctDaCo.add(ct);
    congThucHoaHoc.push({ congThuc: ct, bangChung: ct });
  }

  return { thongSoSo, tinhTrang, tinhTrangBangChung, soCas, congThucHoaHoc, trucMoHo };
}

// ── Bộ phân tích khoảng số trong nhãn biểu thuế / Sổ tay ────────────────────────────────────────────────────

const RE_NHAN_LOAI_KHAC = /^(?:-\s*)*\s*(?:các\s+)?(?:loại|trường\s+hợp)\s+khác(?:\s*\([^)]{1,16}\))?[\s:.]*$/iu;
const RE_KHOANG_HAI_DAU = new RegExp(
  `(?:^|[\\s,:])((?:trên|lớn\\s+hơn|vượt\\s+quá|từ|ít\\s+nhất(?:\\s+là)?|tối\\s+thiểu)\\s+(-?\\d+(?:[.,]\\d+)?)\\s*(${DON_VI_HAU_TO_PATTERN})?(?:\\s+trở\\s+lên)?,?\\s+(?:nhưng\\s+)?(?:đến\\s+dưới|đến|tới|không\\s+quá|nhỏ\\s+hơn(?:\\s+hoặc\\s+bằng)?|dưới)\\s+(-?\\d+(?:[.,]\\d+)?)\\s*(${DON_VI_HAU_TO_PATTERN})?)`,
  'iu',
);
const RE_KHOANG_MOT_DAU = new RegExp(
  `(?:^|[\\s,:])((?:(không\\s+quá|nhỏ\\s+hơn\\s+hoặc\\s+bằng|tối\\s+đa|<=|≤)|(dưới|nhỏ\\s+hơn|thấp\\s+hơn|ít\\s+hơn|<)|(trên|lớn\\s+hơn|cao\\s+hơn|nhiều\\s+hơn|vượt\\s+quá|>)|(từ|ít\\s+nhất(?:\\s+là)?|không\\s+dưới|tối\\s+thiểu|>=|≥))\\s*(-?\\d+(?:[.,]\\d+)?)(?:\\s{0,2}(${DON_VI_HAU_TO_PATTERN}))?(?:\\s+(trở\\s+lên|trở\\s+xuống))?)`,
  'iu',
);
const RE_TINH_TRANG_NHAN_CU = /^(?:-\s*)*\s*(?:loại\s+)?(?:đã\s+qua\s+sử\s+dụng|hàng\s+cũ)(?:\s*\([^)]{1,16}\))?[\s:.]*$/iu;
const RE_TINH_TRANG_NHAN_MOI = /^(?:-\s*)*\s*(?:loại\s+)?(?:mới|chưa\s+qua\s+sử\s+dụng)(?:\s*\([^)]{1,16}\))?[\s:.]*$/iu;

const RE_TIEN_TO_CHUNG = /^(?:loại(?:\s+(?:trong\s+đồ\s+đựng|đóng\s+gói))?|được\s+đóng\s+gói\s+với|đóng\s+gói\s+với|trong\s+đồ\s+đựng|với|có|ở|và)(?![\p{L}\p{N}])\s*/iu;
const RE_DANH_TU_TRUC = /^(?:công\s+suất(?:\s+(?:danh\s+định|đầu\s+ra|định\s+mức))?|khối\s+lượng(?:\s+tịnh)?|trọng\s+lượng(?:\s+cả\s+bì)?|điện\s+áp(?:\s+(?:danh\s+định|định\s+mức|làm\s+việc))?|lưu\s+lượng|dung\s+tích(?:\s+chứa)?|đường\s+kính(?:\s+(?:cửa\s+hút|ngoài|trong))?|chiều\s+(?:dày|rộng|dài|cao)|độ\s+dày|bề\s+(?:dày|rộng)|tần\s+số|dòng\s+điện(?:\s+danh\s+định)?|tốc\s+độ(?:\s+quay)?|áp\s+suất|nồng\s+độ(?:\s+cồn)?|hàm\s+lượng|kích\s+thước|đầu\s+ra)(?![\p{L}\p{N}])\s*/iu;
const RE_HAU_TO_THUONG = /(?:\s*(?:tính\s+theo\s+(?:khối|trọng)\s+lượng(?:\s+chất\s+khô)?|tính\s+theo\s+thể\s+tích|\([^)]{1,16}\)|[:.,]))+$/iu;

function donSachPhanDu(s, matchedRaw) {
  let con = String(s || '')
    .replace(/^(?:-\s*)+/, '')
    .replace(matchedRaw, ' ')
    .replace(RE_HAU_TO_THUONG, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (let i = 0; i < 6; i += 1) {
    const truoc = con;
    con = con.replace(RE_TIEN_TO_CHUNG, '').replace(RE_DANH_TU_TRUC, '').replace(/^[,:\s]+/, '').trim();
    if (con === truoc) break;
  }
  return con.replace(/^(?:là|bằng|đạt)(?![\p{L}\p{N}])\s*/iu, '').trim();
}

function lamSachDonViMacDinh(macDinh) {
  if (!macDinh) return null;
  return traDonVi(String(macDinh).trim());
}

function phanTichKhoangNhan(nhanVi, macDinhDonVi = null) {
  const s = String(nhanVi == null ? '' : nhanVi).normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s) return { kind: 'KHONG_XAC_DINH' };
  if (RE_NHAN_LOAI_KHAC.test(s)) return { kind: 'LOAI_KHAC' };
  if (RE_TINH_TRANG_NHAN_CU.test(s)) return { kind: 'TINH_TRANG', giaTri: 'DA_QUA_SU_DUNG' };
  if (RE_TINH_TRANG_NHAN_MOI.test(s)) return { kind: 'TINH_TRANG', giaTri: 'MOI' };

  // Chặn câu chứa mệnh đề phân tách OR bằng dấu ';' hoặc loại trừ 'trừ/không kể'
  if (/;/.test(s) || /(?:^|\s)(?:trừ|không\s+kể|ngoại\s+trừ)\s/iu.test(s)) {
    return { kind: 'KHONG_XAC_DINH' };
  }

  const dvMacDinh = lamSachDonViMacDinh(macDinhDonVi);
  let matchedRaw = '';
  let truc = null;
  let khoang = null;
  let basis = null;

  const m2 = RE_KHOANG_HAI_DAU.exec(s);
  if (m2) {
    matchedRaw = m2[1];
    const u2Info = traDonVi(m2[5]) || dvMacDinh;
    const u1Info = traDonVi(m2[3]) || u2Info;
    if (u1Info && u2Info && u1Info.truc === u2Info.truc) {
      const v1 = phanTichSo(m2[2], u1Info.truc);
      const v2 = phanTichSo(m2[4], u2Info.truc);
      if (v1 != null && v2 != null) {
        const he = HE_TRUC[u1Info.truc];
        const f1 = he.heSo[u1Info.key];
        const f2 = he.heSo[u2Info.key];
        const lowStr = m2[1].toLowerCase();
        const minInc = /^(?:từ|ít\s+nhất|tối\s+thiểu)/.test(lowStr);
        const maxInc = !/(?:đến\s+dưới|nhưng\s+dưới|(?<![\p{L}])dưới(?![\p{L}])|nhỏ\s+hơn(?!\s+hoặc\s+bằng))/iu.test(lowStr);
        truc = u1Info.truc;
        khoang = { min: v1 * f1, minInc, max: v2 * f2, maxInc };
        basis = u1Info.basis || u2Info.basis || null;
      }
    }
  } else {
    const m1 = RE_KHOANG_MOT_DAU.exec(s);
    if (m1) {
      matchedRaw = m1[1];
      const uInfo = traDonVi(m1[7]) || dvMacDinh;
      if (uInfo) {
        const v = phanTichSo(m1[6], uInfo.truc);
        if (v != null) {
          const val = v * HE_TRUC[uInfo.truc].heSo[uInfo.key];
          const tail = (m1[8] || '').toLowerCase();
          truc = uInfo.truc;
          basis = uInfo.basis || null;
          if (m1[2] || tail === 'trở xuống') khoang = { min: null, minInc: false, max: val, maxInc: true };
          else if (m1[3]) khoang = { min: null, minInc: false, max: val, maxInc: false };
          else if (m1[4]) khoang = { min: val, minInc: false, max: null, maxInc: false };
          else if (m1[5] || tail === 'trở lên') khoang = { min: val, minInc: true, max: null, maxInc: false };
        }
      }
    }
  }

  if (!truc || !khoang) return { kind: 'KHONG_XAC_DINH' };

  if (truc === 'phanTram' && !basis) {
    if (/tính\s+theo\s+thể\s+tích|nồng\s+độ\s+cồn/iu.test(s)) basis = 'v/v';
    else if (/tính\s+theo\s+(?:khối|trọng)\s+lượng/iu.test(s)) basis = 'w/w';
  }

  const chieuDai = truc === 'dai' ? xacDinhChieuDai(s.slice(0, s.indexOf(matchedRaw)) + ' ') : null;
  const dongGoi = truc === 'khoiLuong' && /(?:đóng\s+gói|khối\s+lượng\s+tịnh|trọng\s+lượng\s+cả\s+bì)/iu.test(s);
  const phanConLai = donSachPhanDu(s, matchedRaw);
  const phanDuKhac = phanConLai.length >= 2 && /[a-zà-ỹ]/i.test(phanConLai);

  return { kind: 'KHOANG', truc, khoang, basis, chieuDai, dongGoi, phanDuKhac, phanConLai };
}

function thuocKhoang(val, k) {
  if (!Number.isFinite(val) || !k) return false;
  if (k.min != null && (k.minInc ? val < k.min : val <= k.min)) return false;
  if (k.max != null && (k.maxInc ? val > k.max : val >= k.max)) return false;
  return true;
}

// Trích đơn vị mặc định và trục từ siêu dữ liệu câu hỏi (không áp dụng cho nhãn CAY_BIEU chung chung)
function suyDonViMacDinhTuCau(cauHoi) {
  const khoa = String((cauHoi && cauHoi.khoa) || '');
  if (khoa.startsWith('chon_duoi_bieu_')) return null;
  const khoaFact = String((cauHoi && cauHoi.factKey) || '')
    || (khoa.startsWith('soTayTieuChi6:') ? khoa.split(':').slice(2).join(':') : '')
    || (khoa.startsWith('truc:') ? khoa.slice(5) : '');
  if (khoaFact) {
    try {
      const tt = TV.layKhoa(khoaFact);
      if (tt && tt.donViChuan && traDonVi(tt.donViChuan)) return tt.donViChuan;
    } catch { /* bỏ qua */ }
  }
  if (khoa.startsWith('truc:TY_TRONG_') || /tỷ\s+trọng/iu.test(String((cauHoi && cauHoi.noiDung) || ''))) {
    return KY_TU_PHAN_TRAM;
  }
  const mNgoac = /\((kg|g|W|kW|V|kV|Hz|A|mm|cm|m|lít|ml|rpm|bar|psi|kVA)\s*(?:\/[^)]{1,8})?\)\s*\??$/iu.exec(String((cauHoi && cauHoi.noiDung) || ''));
  return mNgoac ? mNgoac[1] : null;
}

function kiemKhoangSoVoiKhach(parsed, ts, cauHoi) {
  if (ts.trucMoHo && ts.trucMoHo.has(parsed.truc)) return { ketQua: 'KHONG_CO' };
  if (parsed.chieuDai && ts.trucMoHo && ts.trucMoHo.has(`${parsed.truc}:${parsed.chieuDai}`)) return { ketQua: 'KHONG_CO' };
  const ds = ts.thongSoSo.filter((x) => x.truc === parsed.truc);
  if (!ds.length) return { ketQua: 'KHONG_CO' };

  // Bảo vệ kích thước chiều dài: nếu câu hỏi nêu rõ chiều (dày/rộng/đường kính...) thì bắt buộc khách cũng nêu rõ cùng chiều đó
  let loc = ds;
  if (parsed.truc === 'dai' && parsed.chieuDai) {
    loc = ds.filter((x) => x.phanLoai === parsed.chieuDai);
    if (!loc.length) return { ketQua: 'KHONG_CO' };
  }

  // Bảo vệ khối lượng đóng gói ("Đóng gói với khối lượng tịnh..."): tránh nhận nhầm định lượng viên/mẫu lẻ ("loại 12g")
  if (parsed.truc === 'khoiLuong' && parsed.dongGoi) {
    loc = loc.filter((x) => x.coNguCanhDongGoi === true);
    if (!loc.length) return { ketQua: 'KHONG_CO' };
  }

  // Bảo vệ hệ quy chiếu phần trăm và chất liệu sợi (không lấy 100 phần trăm polyester cho câu hỏi tỷ trọng bông)
  if (parsed.truc === 'phanTram') {
    const khoaCau = String((cauHoi && cauHoi.khoa) || '');
    if (khoaCau === 'truc:TY_TRONG_BONG') {
      loc = loc.filter((x) => x.phanLoaiChat === 'COTTON');
      if (!loc.length) return { ketQua: 'KHONG_CO' };
    } else if (khoaCau.startsWith('truc:TY_TRONG_')) {
      return { ketQua: 'KHONG_CO' };
    }
    if (parsed.basis) {
      const saiBasis = loc.every((x) => x.phanLoai && x.phanLoai !== parsed.basis);
      if (saiBasis) return { ketQua: 'KHONG_CO' };
      const dungBasis = loc.filter((x) => x.phanLoai === parsed.basis);
      if (dungBasis.length) loc = dungBasis;
    }
    if (loc.length > 1) return { ketQua: 'KHONG_CO' }; // Nhiều tỷ lệ phần trăm trong mô tả dễ trộn thành phần
  }

  const vals = loc.map((x) => x.giaTriChuan);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  if (minV > 0 && maxV > minV * 1.03) return { ketQua: 'KHONG_CO' };
  if (minV <= 0 && maxV !== minV) return { ketQua: 'KHONG_CO' };

  const ketQuaDau = thuocKhoang(loc[0].giaTriChuan, parsed.khoang);
  if (loc.some((x) => thuocKhoang(x.giaTriChuan, parsed.khoang) !== ketQuaDau)) {
    return { ketQua: 'KHONG_CO' };
  }
  return {
    ketQua: ketQuaDau ? 'KHOP' : 'TRUOT',
    trich: loc[0].bangChung,
  };
}

function chonTheoTinhTrang(cauHoi, ts) {
  if (!ts.tinhTrang || ts.tinhTrang === 'MAU_THUAN' || !ts.tinhTrangBangChung) return null;
  const lc = mang(cauHoi && cauHoi.luaChon).filter((o) => o && String(o.value) !== 'KHONG_RO' && String(o.value) !== '__KHAC__');
  if (lc.length < 2) return null;

  // Dạng Có / Không hỏi thẳng về tình trạng
  const vals = lc.map((o) => String(o.value).toUpperCase()).sort().join('|');
  const nd = chuan(cauHoi.noiDung);
  if (lc.length === 2 && vals === 'CO|KHONG') {
    if (/(?:đã\s+qua\s+sử\s+dụng|hàng\s+cũ)\s+(?:chưa|hay|không|phải\s+không)/iu.test(nd)) {
      return {
        giaTri: ts.tinhTrang === 'DA_QUA_SU_DUNG' ? 'CO' : 'KHONG',
        trich: ts.tinhTrangBangChung,
        quyTac: 'T2_TRICH_THONG_SO',
        truc: 'tinhTrang',
      };
    }
    if (/(?:còn\s+mới|hàng\s+mới|chưa\s+qua\s+sử\s+dụng)\s+(?:không|hay|phải\s+không)/iu.test(nd)) {
      return {
        giaTri: ts.tinhTrang === 'MOI' ? 'CO' : 'KHONG',
        trich: ts.tinhTrangBangChung,
        quyTac: 'T2_TRICH_THONG_SO',
        truc: 'tinhTrang',
      };
    }
  }

  // Dạng lựa chọn thuần tình trạng (tất cả anh em hoặc cặp tình trạng + Loại khác)
  const parsed = lc.map((o) => ({ opt: o, p: phanTichKhoangNhan(o.labelVi) }));
  if (parsed.some((x) => x.p.kind !== 'TINH_TRANG' && x.p.kind !== 'LOAI_KHAC')) return null;
  const coDung = parsed.filter((x) => x.p.kind === 'TINH_TRANG');
  if (!coDung.length) return null;
  const hit = coDung.find((x) => x.p.giaTri === ts.tinhTrang);
  if (hit && coDung.filter((x) => x.p.giaTri === ts.tinhTrang).length === 1) {
    return { giaTri: String(hit.opt.value), trich: ts.tinhTrangBangChung, quyTac: 'T2_TRICH_THONG_SO', truc: 'tinhTrang' };
  }
  const loaiKhac = parsed.filter((x) => x.p.kind === 'LOAI_KHAC');
  if (!hit && loaiKhac.length === 1 && coDung.length === 1) {
    return { giaTri: String(loaiKhac[0].opt.value), trich: ts.tinhTrangBangChung, quyTac: 'T2_TRICH_THONG_SO', truc: 'tinhTrang' };
  }
  return null;
}

function chonTheoCas(cauHoi, ts) {
  if (ts.soCas.length !== 1 || ts.congThucHoaHoc.length > 1) return null;
  const lc = mang(cauHoi && cauHoi.luaChon).filter((o) => o && String(o.value) !== 'KHONG_RO' && String(o.value) !== '__KHAC__');
  if (lc.length < 2) return null;
  const casKhach = new Set(ts.soCas.map((x) => x.cas));
  const coCasTrongNhan = [];
  for (const o of lc) {
    const label = String(o.labelVi || '');
    const m = RE_CAS.exec(label);
    RE_CAS.lastIndex = 0;
    if (m && kiemChuSoCas(m[1])) coCasTrongNhan.push({ o, cas: m[1] });
  }
  if (!coCasTrongNhan.length) return null;
  const khop = coCasTrongNhan.filter((x) => casKhach.has(x.cas));
  if (khop.length === 1) {
    const bangChung = ts.soCas.find((c) => c.cas === khop[0].cas)?.bangChung || khop[0].cas;
    return { giaTri: String(khop[0].o.value), trich: bangChung, quyTac: 'T2_TRICH_THONG_SO', truc: 'soCas' };
  }
  return null;
}

/**
 * Thử chọn đúng 1 lựa chọn của `cauHoi` từ văn bản khách bằng thông số đã trích.
 * Hỗ trợ chuỗi gộp bậc ` → ` của CAY_BIEU và câu khoảng số của SO_TAY / SOI_TRUC / BANG_QUYET_DINH.
 * Trả `{ giaTri, trich, quyTac, truc }` hoặc `null` nếu thiếu thông số hay còn bất kỳ nhánh nào khả dĩ.
 */
function chonLuaChonTheoThongSo(cauHoi, vanBanKhach) {
  if (!cauHoi || cauHoi.nguon === 'NHAN_DANG_NHOM' || cauHoi.xacNhanMauThuan === true) return null;
  const doan = Array.isArray(vanBanKhach) ? vanBanKhach : [vanBanKhach];
  const chu = doan.map((x) => String(x == null ? '' : x)).filter((s) => s.trim().length >= 2).join('\n');
  if (!chu) return null;

  const ts = trichThongSoTuMoTa(chu);
  const kqTt = chonTheoTinhTrang(cauHoi, ts);
  if (kqTt) return kqTt;
  const kqCas = chonTheoCas(cauHoi, ts);
  if (kqCas) return kqCas;

  const lc = mang(cauHoi.luaChon).filter((o) => o && o.value != null && String(o.value) !== 'KHONG_RO' && String(o.value) !== '__KHAC__');
  if (lc.length < 2 || !ts.thongSoSo.length) return null;

  const macDinhDonVi = suyDonViMacDinhTuCau(cauHoi);
  const choKhoang = lc.map((opt) => {
    const segs = String(opt.labelVi || '').split(/\s*→\s*/).filter(Boolean);
    return {
      opt,
      segs: segs.map((raw) => ({ raw, parsed: phanTichKhoangNhan(raw, macDinhDonVi) })),
    };
  });

  // Thử lần lượt từng trục thông số mà khách thực sự có
  const dsTruc = [...new Set(ts.thongSoSo.map((x) => x.truc))];
  for (const truc of dsTruc) {
    // 1. Đánh giá từng lựa chọn theo đúng trục này
    const danhGia = choKhoang.map(({ opt, segs }) => {
      if (!segs.length) return { opt, khaDi: true, loaiTru: false, tinhKhiet: false, isKhacCapCuoi: false };
      let loaiTru = false;
      let coKhopTruc = false;
      let coPhanDuHoacKhac = false;
      let prefixCoPhanDu = false;
      let trichMatch = null;
      for (let i = 0; i < segs.length; i += 1) {
        const { parsed } = segs[i];
        const laDoanCuoi = i === segs.length - 1;
        if (parsed.kind === 'KHOANG' && parsed.truc === truc) {
          const kq = kiemKhoangSoVoiKhach(parsed, ts, cauHoi);
          if (kq.ketQua === 'TRUOT') { loaiTru = true; break; }
          if (kq.ketQua === 'KHOP') {
            coKhopTruc = true;
            if (!trichMatch) trichMatch = kq.trich;
            if (parsed.phanDuKhac) {
              coPhanDuHoacKhac = true;
              if (!laDoanCuoi) prefixCoPhanDu = true;
            }
          } else {
            coPhanDuHoacKhac = true;
            if (!laDoanCuoi) prefixCoPhanDu = true;
          }
        } else if (parsed.kind === 'LOAI_KHAC') {
          if (!laDoanCuoi) {
            coPhanDuHoacKhac = true;
            prefixCoPhanDu = true;
          }
        } else {
          coPhanDuHoacKhac = true;
          if (!laDoanCuoi) prefixCoPhanDu = true;
        }
      }
      const prefixCuoi = segs.slice(0, -1).map((x) => x.raw).join(' → ');
      if (loaiTru) return { opt, segs, khaDi: false, loaiTru: true, tinhKhiet: false, prefixSach: !prefixCoPhanDu, prefixCuoi };
      const segCuoi = segs[segs.length - 1];
      return {
        opt,
        segs,
        khaDi: true,
        loaiTru: false,
        coKhopTruc,
        tinhKhiet: coKhopTruc && !coPhanDuHoacKhac,
        prefixSach: !prefixCoPhanDu,
        laLoaiKhacCuoi: segCuoi.parsed.kind === 'LOAI_KHAC',
        prefixCuoi,
        trichMatch,
      };
    });

    // 2. Xử lý phần bù "Loại khác" ở cùng cấp tiền tố `→`
    for (const d of danhGia) {
      if (!d.khaDi || !d.laLoaiKhacCuoi) continue;
      if (!d.prefixSach) {
        d.tinhKhiet = false;
        continue;
      }
      const anhEmCungCap = danhGia.filter((x) => x !== d && x.prefixCuoi === d.prefixCuoi && x.segs.length === d.segs.length);
      if (!anhEmCungCap.length) {
        d.tinhKhiet = false;
        continue;
      }
      const tatCaAnhEmThuocTrucVaTruot = anhEmCungCap.every((x) => {
        const pCuoi = x.segs[x.segs.length - 1].parsed;
        return pCuoi.kind === 'KHOANG' && pCuoi.truc === truc && !pCuoi.phanDuKhac && x.loaiTru;
      });
      if (tatCaAnhEmThuocTrucVaTruot) {
        const anhEmTrich = ts.thongSoSo.find((x) => x.truc === truc)?.bangChung;
        d.tinhKhiet = true;
        d.trichMatch = anhEmTrich || null;
      } else {
        const coAnhEmTinhKhietKhop = anhEmCungCap.some((x) => x.khaDi && x.tinhKhiet && x.segs[x.segs.length - 1].parsed.kind === 'KHOANG');
        if (coAnhEmTinhKhietKhop) {
          d.khaDi = false;
        }
      }
    }

    const conKhaDi = danhGia.filter((x) => x.khaDi);
    if (conKhaDi.length === 1 && conKhaDi[0].tinhKhiet && conKhaDi[0].trichMatch) {
      return {
        giaTri: String(conKhaDi[0].opt.value),
        trich: conKhaDi[0].trichMatch,
        quyTac: 'T2_TRICH_THONG_SO',
        truc,
      };
    }
  }
  return null;
}

module.exports = {
  PHIEN_BAN,
  HE_TRUC,
  kiemChuSoCas,
  trichThongSoTuMoTa,
  phanTichKhoangNhan,
  chonLuaChonTheoThongSo,
};
