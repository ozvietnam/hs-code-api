'use strict';
/**
 * lib/tri-thuc/dinh-danh-b0.js — B0: Định danh thực chứng đa phương thức đứng trước Cửa A.
 *
 * Hàm thuần tuý `chuanHoaB0(dauVao)` (0 LLM, 0 gọi mạng, không đột biến đầu vào)
 * chuẩn hoá 5 nguồn dữ liệu (`moTaKhach`, `dinhDanhSan`, `thongSoZh`, `duLieuHoaChat`,
 * `tepAnhTemMay`) thành đúng 7 trường đầu ra trước khi đưa vào Cửa A (`timTriThuc`).
 *
 * Tái sử dụng trực tiếp các tài sản sẵn có trong kho:
 *  - lib/ho-so/dinh-danh-san.js (`chuanDinhDanh`)
 *  - lib/zh-specs.js (`extractZhSpecs`)
 *  - lib/bieu-thue-zh.js (`tenZhOf`, `tenZhChaOf`)
 *  - lib/extract-specs.js (`cleanMixedValue`, `withUnit`, `plausibleValue`, `PROPER_NOUN_FIELDS`)
 *  - lib/xac-minh-nguon.js (`urlAnToan`, `khopModel`, `tuNguCanh`)
 *  - lib/trade-synonyms.js (`lookupTradeTerms`)
 *  - lib/tri-thuc/thuc-the.js (`timThucThe`)
 */

const { chuanDinhDanh } = require('../ho-so/dinh-danh-san');
const { extractZhSpecs } = require('../zh-specs');
const { tenZhOf, tenZhChaOf } = require('../bieu-thue-zh');
const {
  cleanMixedValue,
  withUnit,
  plausibleValue,
  PROPER_NOUN_FIELDS,
} = require('../extract-specs');
const { urlAnToan, khopModel, tuNguCanh } = require('../xac-minh-nguon');
const { boSoDo } = require('./bo-khuon-mau');
const { lookupTradeTerms } = require('../trade-synonyms');
const { timThucThe, boLoiRao } = require('./thuc-the');

const TRANG_THAI_B0 = Object.freeze({
  DU_DINH_DANH: 'DU_DINH_DANH',
  THIEU_DU_KIEN_B0: 'THIEU_DU_KIEN_B0',
  MAU_THUAN_TEN_VA_MODEL: 'MAU_THUAN_TEN_VA_MODEL',
});

const CJK_RE = /[㐀-鿿豈-﫿]/;
const CAS_RE = /\b(\d{2,7}-\d{2}-\d)\b/;
const NHAN_RO_RANG = /^(?:model|mã\s*hàng|mã\s*sp|mã|type|kiểu)\b/i;

/**
 * Ghép điều kiện HẾT TỪ theo Unicode vào cuối một mẫu. `\b` của JS chỉ biết chữ ASCII nên coi "m|ột", "v|à", "g|ỗ" là hết từ: rút
 * đơn vị từ "0,25 m2 một tấm" ăn luôn chữ "m" của "một". Chỉ chặn chữ Latinh và chữ số: chữ Hán đứng sát đơn vị ("220V电源") vẫn là hết từ.
 */
const reHetTu = (mau) => new RegExp(`(?:${mau.source})(?![\\p{Script=Latin}\\p{M}\\p{N}_])`, mau.flags);
const RE_NHAN_MODEL = reHetTu(/\b(?:model|mã\s*hàng|mã\s*sp|type|sku|p\/n)\s*[:#=-]?\s*[A-Za-z0-9._\-]+/giu);
const RE_CUM_MA_HANG = reHetTu(/,?\s*\b(?:mã\s*hàng|model(?:\s*no\.?)?|mã\s*sp|type)\s*[:#]?\s*[A-Za-z0-9._\-]+/giu);
const RE_DIEN_AP = reHetTu(/\b(\d+(?:[.,]\d+)?\s*(?:VAC|VDC|kV|V))/iu);
const RE_KICH_THUOC_DONG_GOI = reHetTu(
  /\b(\d+(?:[.,]\d+)?\s*(?:x|×|\*)\s*\d+(?:[.,]\d+)?(?:\s*(?:x|×|\*)\s*\d+(?:[.,]\d+)?)?\s*(?:mm|cm|dm|m|inch)?|\d+(?:[.,]\d+)?\s*(?:sợi|cái|chiếc|miếng|tờ|tấm|viên|hạt|cuộn)\s*\/\s*(?:kg|g|gam|tấn|lít|lit|hộp|thùng|bao|túi|bộ|cuộn))/iu
);
const RE_THONG_SO_TRONG_TEN = reHetTu(/\b(?:DC|AC)?\d+(?:[.,]\d+)?\s*(?:V|VAC|VDC|kV|W|kW|Hz|kHz|A|mA|bar|MPa|RPM|mm|cm|m|kg|g|ml|L)/giu);

// Các cụm bổ ngữ phía sau (phủ định, chất liệu, thân/vỏ, lớp phủ) cần tách gọn khi dựng cauTruyVanCuaA.
const RE_LAP_DAU_CHUOI = /^(.{3,80}?)\s+\1(?=\s|,|;|$)/iu;
const RE_PHU_DINH_SAU = /(?:,\s*|\s+)không\s+(?:dùng|có|phải|chứa|kèm|bằng|làm\s+bằng)(?![\p{L}\p{N}]).*$/iu;
const RE_CHAT_LIEU_SAU = /\s+(?:làm\s+)?bằng\s+(?:kim\s+loại|nhựa|plastic|đồng|sắt|thép|inox|nhôm|hợp\s+kim|kẽm|chì|thiếc|niken|titan|gang|gỗ|cao\s+su|silicone|thủy\s+tinh|gốm|sứ|da|vải|giấy)(?![\p{L}\p{N}]).*$/iu;
const RE_THAN_VO_SAU = /\s+(?:thân|vỏ)\s+(?:nhựa|plastic|đồng|gang|thép|nhôm|inox|hợp\s+kim|kim\s+loại|sắt)(?![\p{L}\p{N}])(?:\s+[a-z0-9]+)?.*$/iu;
const RE_LOP_PHU_SAU = /\s+(?:mạ|phủ)\s+(?:vàng|bạc|đồng|crôm|crom|kẽm|niken|thiếc|nhựa|sơn|kim\s+loại)(?![\p{L}\p{N}]).*$/iu;

// Bảng ánh xạ giá trị chất liệu tiếng Trung -> tiếng Việt tất định (mở rộng từ extract-specs).
const CHAT_LIEU_ZH_VI = {
  '黄铜': 'đồng thau',
  '紫铜': 'đồng đỏ',
  '红铜': 'đồng đỏ',
  '铜': 'đồng',
  '不锈钢': 'thép không gỉ',
  '304不锈钢': 'thép không gỉ 304',
  '316不锈钢': 'thép không gỉ 316',
  '铸铁': 'gang đúc',
  '铸钢': 'thép đúc',
  '碳钢': 'thép cacbon',
  '铁': 'sắt',
  '铝合金': 'hợp kim nhôm',
  '铝': 'nhôm',
  '锌合金': 'hợp kim kẽm',
  '金属': 'kim loại',
  '塑料': 'nhựa',
  '塑胶': 'nhựa',
  '工程塑料': 'nhựa kỹ thuật',
  '热塑性聚氨酯': 'nhựa TPU',
  '聚氨酯': 'nhựa PU',
  '尼龙': 'nylon',
  '硅胶': 'silicone',
  '橡胶': 'cao su',
  '陶瓷': 'gốm sứ',
  '玻璃': 'thủy tinh',
  '木材': 'gỗ',
  '木': 'gỗ',
};

// Từ điển cụm bản chất hàng hoá / chức năng tiếng Trung -> tiếng Việt (sắp theo độ dài khi tra).
const CUM_BAN_CHAT_ZH_VI = [
  ['常闭型电磁阀', { vi: 'van điện từ thường đóng', cuaA: 'van điện từ', nhom: 'VAN_DIEN_TU' }],
  ['常开型电磁阀', { vi: 'van điện từ thường mở', cuaA: 'van điện từ', nhom: 'VAN_DIEN_TU' }],
  ['气动电磁阀', { vi: 'van điện từ khí nén', cuaA: 'van điện từ khí nén', nhom: 'VAN_DIEN_TU' }],
  ['气动调压阀', { vi: 'van điều áp khí nén', cuaA: 'van điều áp khí nén', nhom: 'VAN_DIEU_AP' }],
  ['螺杆空压机', { vi: 'máy nén khí trục vít', cuaA: 'máy nén khí trục vít', nhom: 'MAY_NEN_KHI' }],
  ['螺杆空气压缩机', { vi: 'máy nén khí trục vít', cuaA: 'máy nén khí trục vít', nhom: 'MAY_NEN_KHI' }],
  ['空气压缩机', { vi: 'máy nén khí', cuaA: 'máy nén khí', nhom: 'MAY_NEN_KHI' }],
  ['空气过滤器', { vi: 'bộ lọc khí', cuaA: 'bộ lọc khí', nhom: 'LOC_KHI' }],
  ['交流电机', { vi: 'động cơ điện xoay chiều', cuaA: 'động cơ điện xoay chiều', nhom: 'DONG_CO' }],
  ['直流电机', { vi: 'động cơ điện một chiều', cuaA: 'động cơ điện một chiều', nhom: 'DONG_CO' }],
  ['步进电机', { vi: 'động cơ bước', cuaA: 'động cơ bước', nhom: 'DONG_CO' }],
  ['伺服电机', { vi: 'động cơ servo', cuaA: 'động cơ servo', nhom: 'DONG_CO' }],
  ['电磁阀', { vi: 'van điện từ', cuaA: 'van điện từ', nhom: 'VAN_DIEN_TU' }],
  ['调压阀', { vi: 'van điều áp', cuaA: 'van điều áp', nhom: 'VAN_DIEU_AP' }],
  ['减压阀', { vi: 'van giảm áp', cuaA: 'van giảm áp', nhom: 'VAN_DIEU_AP' }],
  ['球阀', { vi: 'van bi', cuaA: 'van bi', nhom: 'VAN' }],
  ['截止阀', { vi: 'van chặn', cuaA: 'van chặn', nhom: 'VAN' }],
  ['止回阀', { vi: 'van một chiều', cuaA: 'van một chiều', nhom: 'VAN' }],
  ['离心泵', { vi: 'máy bơm ly tâm', cuaA: 'máy bơm ly tâm', nhom: 'MAY_BOM' }],
  ['水泵', { vi: 'máy bơm nước', cuaA: 'máy bơm nước', nhom: 'MAY_BOM' }],
  ['空压机', { vi: 'máy nén khí', cuaA: 'máy nén khí', nhom: 'MAY_NEN_KHI' }],
  ['气缸', { vi: 'xi lanh khí nén', cuaA: 'xi lanh khí nén', nhom: 'XI_LANH' }],
  ['变频器', { vi: 'biến tần', cuaA: 'biến tần', nhom: 'BIEN_TAN' }],
  ['传感器', { vi: 'cảm biến', cuaA: 'cảm biến', nhom: 'CAM_BIEN' }],
  ['继电器', { vi: 'rơ le', cuaA: 'rơ le', nhom: 'RO_LE' }],
  ['断路器', { vi: 'aptomat', cuaA: 'aptomat', nhom: 'APTOMAT' }],
  ['电机', { vi: 'động cơ điện', cuaA: 'động cơ điện', nhom: 'DONG_CO' }],
];

// Bổ ngữ thân/cấu tạo tiếng Trung đi kèm trong tên hàng (giữ lại ngữ nghĩa cơ lý thay vì đoán mã).
const BO_NGU_ZH_VI = [
  ['黄铜阀体', 'thân đồng'],
  ['黄铜体', 'thân đồng'],
  ['不锈钢阀体', 'thân thép không gỉ'],
  ['铝合金阀体', 'thân hợp kim nhôm'],
  ['铝合金壳体', 'vỏ hợp kim nhôm'],
];

// Nhóm chức năng lõi để phát hiện mâu thuẫn bản chất giữa tên khách gõ và bằng chứng model/catalog.
const NHOM_CHUC_NANG = [
  { ma: 'LOC_KHI', nhan: 'bộ lọc khí', re: /(?:bộ\s*lọc\s*khí|lọc\s*tách\s*nước|lọc\s*khí|máy\s*lọc\s*không\s*khí|air\s*filter|air\s*purifier)/iu },
  { ma: 'VAN_DIEU_AP', nhan: 'van điều áp khí nén', re: /(?:van\s*điều\s*áp(?:\s*khí\s*nén)?|điều\s*áp\s*khí\s*nén|van\s*giảm\s*áp|pressure\s*regulator|pneumatic\s*regulator)/iu },
  { ma: 'VAN_DIEN_TU', nhan: 'van điện từ', re: /(?:van\s*điện\s*từ|solenoid\s*valve)/iu },
  { ma: 'MAY_BOM', nhan: 'máy bơm', re: /(?:máy\s*bơm|bơm\s*nước|bơm\s*ly\s*tâm|bơm\s*chìm|bơm\s*thủy\s*lực|water\s*pump|centrifugal\s*pump)/iu },
  { ma: 'MAY_NEN_KHI', nhan: 'máy nén khí', re: /(?:máy\s*nén\s*khí|air\s*compressor|rotary\s*screw\s*compressor)/iu },
  { ma: 'DONG_CO', nhan: 'động cơ điện', re: /(?:động\s*cơ(?:\s*điện|\s*bước|\s*servo|\s*xoay\s*chiều|\s*một\s*chiều)?|electric\s*motor|stepper\s*motor|servo\s*motor)/iu },
  { ma: 'XI_LANH', nhan: 'xi lanh', re: /(?:xi\s*lanh|pneumatic\s*cylinder|hydraulic\s*cylinder)/iu },
  { ma: 'BIEN_TAN', nhan: 'biến tần', re: /(?:biến\s*tần|frequency\s*inverter)/iu },
  { ma: 'CAM_BIEN', nhan: 'cảm biến', re: /(?:cảm\s*biến|proximity\s*sensor|photoelectric\s*sensor)/iu },
];

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const RE_PHAN_TRAM_ASCII = new RegExp('\\u0025', 'g');
const lamSachPhanTramChuoi = (v) => chuoiSach(String(v ?? '').replace(RE_PHAN_TRAM_ASCII, ' phần trăm'));
const boDauKhoaEvidence = (k) => String(k ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

const MAX_EVIDENCE_DEPTH = 3;
const MAX_EVIDENCE_ITEMS = 40;
const MAX_EVIDENCE_CHARS = 2000;
const KHOA_SIEU_DU_LIEU_BO_QUA = new Set([
  'url', 'sourceurl', 'source_url', 'id', 'timestamp', 'createdat', 'created_at',
  'updatedat', 'updated_at', 'confidence', 'score', 'verified', 'source', 'nguon',
]);
const RE_LOAI_SIEU_DU_LIEU = /^(?:web|ocr|pdf|image|img|photo|api|manual|user|customer|catalog|text|note|fact|evidence|spec|link|url|site|file|doc|document|sheet|erp|system|auto)$/i;
const RE_MA_DON_NOI_BO = /^OZ-\d{4}-\d+/i;
const RE_MODEL_EVIDENCE = /(?<![\p{L}\p{N}])(?:mã\s*hàng|model(?:\s*no\.?)?|mã\s*sp|kiểu|type|p\/n)\s*[:#]\s*([A-Za-z0-9][A-Za-z0-9._\-]{1,30})/giu;
const RE_NGU_CANH_MAY_CHU_TRUOC = /(?:dùng|lắp|thay\s*thế|tương\s*thích|phù\s*hợp|gắn)\s+(?:cho|vào|trên|với)\b.{0,40}$/iu;
const RE_PHAN_TRAM_HEX = new RegExp('\\u0025[0-9A-Fa-f]{2}', 'g');
const ENTRY_VAL_KEYS = ['valueVi', 'value', 'text', 'quote', 'trich', 'fact'];
const KHOA_ENTRY_EVIDENCE = new Set(['fact', 'label', 'key', 'attribute', 'value', 'valuevi', 'text', 'quote', 'trich']);
const ANH_XA_KHOA_EVIDENCE = Object.freeze(Object.assign(Object.create(null), {
  material: 'material',
  chatlieu: 'material',
  polymertype: 'material',
  vatlieu: 'material',
  intendeduse: 'intendedUse',
  congdung: 'intendedUse',
  application: 'intendedUse',
  mucdichsudung: 'intendedUse',
  dimensions: 'dimensions',
  kichthuoc: 'dimensions',
  quycach: 'dimensions',
  power: 'power',
  congsuat: 'power',
  voltage: 'voltage',
  dienap: 'voltage',
  frequency: 'frequency',
  tanso: 'frequency',
  model: 'modelNumber',
  modelnumber: 'modelNumber',
  brand: 'brand',
  thuonghieu: 'brand',
  nhanhieu: 'brand',
  cas: 'cas',
  casno: 'cas',
}));

const RE_TIEN_TO_NHAN_EVIDENCE = /^(?:tên\s*(?:gốc|hàng|sp|sản\s*phẩm|khai\s*báo)|thông\s*số(?:\s*kỹ\s*thuật)?|mô\s*tả(?:\s*hàng(?:\s*hóa)?)?|ghi\s*chú|chú\s*thích|nguồn|xuất\s*xứ|chất\s*liệu|vật\s*liệu|công\s*dụng|quy\s*cách|kích\s*thước|điện\s*áp|công\s*suất|tần\s*số|nhãn\s*hiệu|thương\s*hiệu|url|link|specs?|specifications?|description|desc|notes?|source|origin|product(?:\s*name)?|name)\s*[:：\-]\s*/iu;
const RE_CHI_LA_NHAN_EVIDENCE = /^(?:tên\s*(?:gốc|hàng|sp|sản\s*phẩm|khai\s*báo)|thông\s*số(?:\s*kỹ\s*thuật)?|mô\s*tả(?:\s*hàng(?:\s*hóa)?)?|ghi\s*chú|chú\s*thích|nguồn|xuất\s*xứ|chất\s*liệu|vật\s*liệu|công\s*dụng|quy\s*cách|kích\s*thước|điện\s*áp|công\s*suất|tần\s*số|nhãn\s*hiệu|thương\s*hiệu|url|link|specs?|specifications?|description|desc|notes?|source|origin|product(?:\s*name)?|name)\s*[:：\-]?$/iu;

/** Tách văn bản hoặc mảng chuỗi evidence thành các đoạn sạch, bóc tiền tố nhãn OCR và URL nội dòng. */
function tachCacDoanEvidenceSach(vanBanHoacMang) {
  const nguonMang = Array.isArray(vanBanHoacMang) ? vanBanHoacMang : [vanBanHoacMang];
  const ketQua = [];
  for (const muc of nguonMang) {
    if (typeof muc !== 'string' || !muc.trim()) continue;
    for (const thoBanDau of muc.split(/[;\n|]+/)) {
      const cacMau = thoBanDau.split(/(?=(?:^|\s)(?:tên\s*(?:gốc|hàng|sp|sản\s*phẩm|khai\s*báo)|thông\s*số(?:\s*kỹ\s*thuật)?|mô\s*tả(?:\s*hàng(?:\s*hóa)?)?|ghi\s*chú|chú\s*thích|chất\s*liệu|vật\s*liệu|công\s*dụng|quy\s*cách|kích\s*thước|điện\s*áp|công\s*suất|url|link|specs?|specifications?|description|desc|product(?:\s*name)?|name)\s*[:：])/iu);
      for (const tho of cacMau) {
        let s = tho.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim();
        for (let vong = 0; vong < 3 && s; vong += 1) {
          const sau = s.replace(RE_TIEN_TO_NHAN_EVIDENCE, '').trim();
          if (sau === s) break;
          s = sau;
        }
        if (!s || RE_CHI_LA_NHAN_EVIDENCE.test(s)) continue;
        ketQua.push(s);
      }
    }
  }
  return ketQua;
}

function laChuoiBoQuaEvidence(s) {
  if (!s) return true;
  if (/^(?:true|false|null|undefined)$/i.test(s)) return true;
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(s)) return true;
  return false;
}

function phanTichEvidenceB0(dauVao) {
  if (!laObj(dauVao)) return { chuoi: [], capKhoa: [], urls: [] };
  const coEv = dauVao.evidence !== undefined;
  const coAttrEv = laObj(dauVao.attributes) && dauVao.attributes.evidence !== undefined;
  if (!coEv && !coAttrEv) return { chuoi: [], capKhoa: [], urls: [] };

  const chuoi = [];
  const capKhoa = [];
  const urls = [];
  const daThayChuoi = new Set();
  const daThayUrl = new Set();
  const daDuyetObj = new WeakSet();
  let tongDoDai = 0;

  const themUrl = (raw) => {
    if (typeof raw !== 'string') return;
    const u = urlAnToan(raw.trim());
    if (u && !daThayUrl.has(u)) {
      daThayUrl.add(u);
      urls.push(u);
    }
  };

  const themChuoi = (raw) => {
    if (typeof raw !== 'string' || chuoi.length >= MAX_EVIDENCE_ITEMS) return;
    if (/[\r\n]/.test(raw)) {
      for (const dong of raw.split(/\r?\n+/)) {
        if (daDayGioiHan()) break;
        themChuoi(dong);
      }
      return;
    }
    let rawTrim = raw.trim();
    if (/^https?:\/\/\S+$/i.test(rawTrim)) {
      themUrl(rawTrim);
      return;
    }
    if (/https?:\/\/\S+/i.test(rawTrim)) {
      for (const m of rawTrim.matchAll(/https?:\/\/\S+/gi)) {
        themUrl(m[0]);
      }
      rawTrim = rawTrim.replace(/https?:\/\/\S+/gi, ' ').trim();
    }
    const s = lamSachPhanTramChuoi(rawTrim);
    if (laChuoiBoQuaEvidence(s) || daThayChuoi.has(s)) return;
    const sep = chuoi.length > 0 ? 2 : 0;
    const conLai = MAX_EVIDENCE_CHARS - tongDoDai - sep;
    if (conLai <= 0) return;
    const muc = s.length > conLai ? s.slice(0, conLai).trim() : s;
    if (!muc || daThayChuoi.has(muc)) return;
    daThayChuoi.add(s);
    daThayChuoi.add(muc);
    chuoi.push(muc);
    tongDoDai += sep + muc.length;
  };

  const daDayGioiHan = () => chuoi.length >= MAX_EVIDENCE_ITEMS || tongDoDai >= MAX_EVIDENCE_CHARS;

  const themCapKhoa = (khoa, rawVal) => {
    if (typeof khoa !== 'string' || typeof rawVal !== 'string') return;
    const rawTrim = rawVal.trim();
    if (/^https?:\/\/\S+$/i.test(rawTrim)) {
      themUrl(rawTrim);
      return;
    }
    const s = lamSachPhanTramChuoi(rawTrim);
    if (laChuoiBoQuaEvidence(s)) return;
    const kSach = lamSachPhanTramChuoi(khoa);
    if (!kSach) return;
    if (kSach.toLowerCase() === 'type' && RE_LOAI_SIEU_DU_LIEU.test(s)) return;
    if (capKhoa.length < MAX_EVIDENCE_ITEMS) {
      capKhoa.push({ khoa: kSach, giaTri: s });
    }
    if (CJK_RE.test(kSach) && !s.includes(kSach)) {
      themChuoi(`${kSach}: ${s}`);
    } else {
      themChuoi(s);
    }
  };

  const duyet = (node, depth) => {
    if (daDayGioiHan() || node == null || typeof node === 'boolean' || typeof node === 'number') return;
    if (typeof node === 'string') {
      themChuoi(node);
      return;
    }
    if (depth >= MAX_EVIDENCE_DEPTH) return;
    if (Array.isArray(node)) {
      if (daDuyetObj.has(node)) return;
      daDuyetObj.add(node);
      for (let i = 0; i < node.length; i += 1) {
        if (daDayGioiHan()) break;
        duyet(node[i], depth + 1);
      }
      return;
    }
    if (!laObj(node)) return;
    if (daDuyetObj.has(node)) return;
    daDuyetObj.add(node);

    themUrl(node.url);
    themUrl(node.sourceUrl);
    themUrl(node.source_url);

    const khoaRawTrucTiep = [node.key, node.attribute, node.label].find((x) => typeof x === 'string' && x.trim()) || null;
    const factLaKhoa = !khoaRawTrucTiep
      && typeof node.fact === 'string'
      && Boolean(ANH_XA_KHOA_EVIDENCE[boDauKhoaEvidence(node.fact)])
      && ['valueVi', 'value'].some((k) => typeof node[k] === 'string' && node[k].trim());
    const khoaRaw = khoaRawTrucTiep || (factLaKhoa ? node.fact : null);
    const khoaLower = typeof khoaRaw === 'string' ? khoaRaw.trim().toLowerCase() : '';
    const boQuaEntryTheoKhoa = Boolean(khoaLower && KHOA_SIEU_DU_LIEU_BO_QUA.has(khoaLower));

    if (!boQuaEntryTheoKhoa) {
      let daGanKhoaChinh = false;
      for (const ek of ENTRY_VAL_KEYS) {
        if (daDayGioiHan()) break;
        if (ek === 'fact' && factLaKhoa) continue;
        if (!Object.prototype.hasOwnProperty.call(node, ek)) continue;
        const evVal = node[ek];
        if (evVal == null || typeof evVal === 'boolean' || typeof evVal === 'number') continue;
        if (typeof evVal === 'string') {
          const trimmed = evVal.trim();
          if (!trimmed) continue;
          if (!daGanKhoaChinh && khoaRaw) {
            daGanKhoaChinh = true;
            themCapKhoa(khoaRaw, trimmed);
          } else {
            themChuoi(trimmed);
          }
        } else if (Array.isArray(evVal) || laObj(evVal)) {
          duyet(evVal, depth + 1);
        }
      }
    }

    for (const k of Object.keys(node)) {
      if (daDayGioiHan()) break;
      const kLower = k.toLowerCase();
      if (KHOA_SIEU_DU_LIEU_BO_QUA.has(kLower) || KHOA_ENTRY_EVIDENCE.has(kLower)) continue;
      const v = node[k];
      if (v == null || typeof v === 'boolean' || typeof v === 'number') continue;
      if (kLower === 'type' && typeof v === 'string' && RE_LOAI_SIEU_DU_LIEU.test(v.trim())) continue;
      if (typeof v === 'string') {
        themCapKhoa(k, v);
      } else if (Array.isArray(v) || laObj(v)) {
        duyet(v, depth + 1);
      }
    }
  };

  if (coEv) duyet(dauVao.evidence, 0);
  if (coAttrEv) duyet(dauVao.attributes.evidence, 0);

  return { chuoi, capKhoa, urls };
}

/**
 * Trích danh sách chuỗi sạch từ `dauVao.evidence` và `dauVao.attributes.evidence`.
 * Hàm thuần túy: 0 LLM, 0 mạng, không đột biến `dauVao`, khử ký tự phần trăm, giới hạn 40 chuỗi / 2000 ký tự.
 */
function trichChuoiEvidenceB0(dauVao) {
  return phanTichEvidenceB0(dauVao).chuoi;
}

/** Nối các chuỗi sạch từ `evidence` / `attributes.evidence` thành một chuỗi duy nhất (<= 2000 ký tự). */
function chuoiEvidenceB0(dauVao) {
  return phanTichEvidenceB0(dauVao).chuoi.join('; ');
}

function chuanHoaCas(val) {
  const m = chuoiSach(val).match(CAS_RE);
  return m ? m[1] : null;
}

function dichChatLieuZh(val) {
  const s = chuoiSach(val);
  if (!s) return '';
  if (!CJK_RE.test(s)) return s;
  const goc = s.replace(/\s+/g, '');
  if (CHAT_LIEU_ZH_VI[goc]) return `${CHAT_LIEU_ZH_VI[goc]} (${s})`;
  for (const [zh, vi] of Object.entries(CHAT_LIEU_ZH_VI)) {
    if (goc.includes(zh)) return `${vi} (${s})`;
  }
  return s;
}

function dichChucNangZh(val) {
  const s = chuoiSach(val);
  if (!s) return '';
  if (!CJK_RE.test(s)) return s;
  const goc = s.replace(/\s+/g, '');
  for (const [zh, info] of CUM_BAN_CHAT_ZH_VI) {
    if (goc.includes(zh)) return info.vi;
  }
  return s;
}

function nhanDienNhomChucNang(vanBan) {
  const s = chuoiSach(vanBan);
  if (!s) return null;
  for (const n of NHOM_CHUC_NANG) {
    if (n.re.test(s)) return n;
  }
  return null;
}

function dinhDangThongSo(key, rawVal) {
  const s = chuoiSach(rawVal);
  if (!s) return '';
  if (key === 'material') return dichChatLieuZh(s);
  if (key === 'machineFunction' || key === 'applianceFunction') return dichChucNangZh(s);
  const cleaned = PROPER_NOUN_FIELDS.has(key) ? cleanMixedValue(s) : s;
  if (!CJK_RE.test(cleaned) && !plausibleValue(key, cleaned)) return '';
  if (key === 'rpm') {
    const m = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(?:rpm|vòng\/phút)?$/i);
    if (m) return `${m[1]} rpm`;
  }
  return withUnit(key, cleaned);
}

/** Rút thuộc tính trực tiếp từ chữ trên mô tả khách mà không ghi đè nguồn có cấu trúc. */
function rutTuMoTaKhach(moTaKhach) {
  const thuocTinh = {};
  if (!moTaKhach) return thuocTinh;

  const modelExplicit = moTaKhach.match(
    /(?:mã\s*hàng|model(?:\s*no\.?)?|mã\s*sp|kiểu|type)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9._\-]{1,30})/iu
  );
  if (modelExplicit && plausibleValue('modelNumber', modelExplicit[1])) {
    thuocTinh.modelNumber = modelExplicit[1];
  }

  const pipeMatch = moTaKhach.match(/\b(?:ren\s+|phi\s+)?(G?\d+\/\d+(?:\s*(?:inch|mm))?)\b/i);
  if (pipeMatch) {
    thuocTinh.pipeDiameter = pipeMatch[1].trim();
  }

  const casMatch = chuanHoaCas(moTaKhach);
  if (casMatch) thuocTinh.cas = casMatch;

  const purityMatch = moTaKhach.match(/độ\s*tinh\s*khiết\s*([\d.,]+\s*phần\s*trăm)/iu);
  if (purityMatch) thuocTinh.doTinhKhiet = chuoiSach(purityMatch[1]);

  if (!thuocTinh.modelNumber) {
    // Tìm token chữ+số dạng mã hiệu sản phẩm (vd AR2000, GA22, YC8024), loại trừ đơn vị đo/CAS.
    const tokens = moTaKhach.split(/[\s,;()[\]]+/).filter(Boolean);
    for (const tok of tokens) {
      if (NHAN_RO_RANG.test(tok)) continue;
      if (CAS_RE.test(tok)) continue;
      if (/^(?:DC|AC)?\d+(?:[.,]\d+)?(?:V|VAC|VDC|W|kW|Hz|kHz|A|mA|bar|MPa|RPM|mm|cm|m|kg|g|ml|L|IP\d+)$/i.test(tok)) continue;
      if (/^G?\d+\/\d+$/i.test(tok)) continue;
      if (/^(?:mm|cm|dm|m|km)[23]$/i.test(tok)) continue; // "0,25 m2": đơn vị diện tích, thể tích, không phải mã hiệu
      if (/[A-Za-z]/.test(tok) && /\d/.test(tok) && plausibleValue('modelNumber', tok)) {
        thuocTinh.modelNumber = tok;
        break;
      }
    }
  }

  return thuocTinh;
}

/** Chuyển đổi thông số đọc từ ảnh tem máy / nameplate (không đoán mã HS). */
function rutTuTepAnhTemMay(tepAnhTemMayRaw, thuocTinh, nguonChungCo) {
  const ds = Array.isArray(tepAnhTemMayRaw)
    ? tepAnhTemMayRaw
    : (laObj(tepAnhTemMayRaw) ? [tepAnhTemMayRaw] : []);
  const ghi = (k, v) => {
    if (!k || v == null) return;
    const val = dinhDangThongSo(k, v);
    if (val && !thuocTinh[k]) thuocTinh[k] = val;
  };

  for (const img of ds) {
    if (!laObj(img)) continue;
    const tenTep = chuoiSach(img.tenTep);
    const loaiAnh = chuoiSach(img.loaiAnh);
    const chuDoc = chuoiSach(img.chuDocDuoc);

    if (laObj(img.thongSoDocDuoc)) {
      for (const [k, v] of Object.entries(img.thongSoDocDuoc)) ghi(k, v);
    }

    if (chuDoc) {
      const mModel = chuDoc.match(/\b(?:TYPE|MODEL|MOD|P\/N)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9._\-]{1,30})/i);
      if (mModel) ghi('modelNumber', mModel[1]);
      const mVolt = chuDoc.match(RE_DIEN_AP);
      if (mVolt) ghi('voltage', mVolt[1].replace(/\s+/g, ''));
      const mFreq = chuDoc.match(/\b(\d+(?:[.,]\d+)?\s*(?:kHz|Hz))\b/i);
      if (mFreq) ghi('frequency', mFreq[1].replace(/\s+/g, ''));
      const mPow = chuDoc.match(/\b(\d+(?:[.,]\d+)?\s*(?:kW|W|kVA))\b/i);
      if (mPow) ghi('power', mPow[1].replace(/\s+/g, ''));
      const mRpm = chuDoc.match(/\b(\d+(?:[.,]\d+)?)\s*(RPM|rpm)\b/);
      if (mRpm) ghi('rpm', `${mRpm[1]} rpm`);
      const mPress = chuDoc.match(/\b(\d+(?:[.,]\d+)?\s*(?:MPa|kPa|bar))\b/i);
      if (mPress) ghi('pressureRating', mPress[1]);
    }

    const trich = [tenTep, loaiAnh, chuDoc].filter(Boolean).join(' | ');
    if (trich) nguonChungCo.push({ nguon: 'tepAnhTemMay', trich: trich.slice(0, 500) });
  }
}

function laModelHopLeTuEvidence(raw) {
  const v = cleanMixedValue(raw);
  if (!v) return '';
  if (RE_LOAI_SIEU_DU_LIEU.test(v)) return '';
  if (RE_MA_DON_NOI_BO.test(v)) return '';
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return '';
  if (!plausibleValue('modelNumber', v)) return '';
  return v;
}

/** Rút thuộc tính tất định và nguồn chứng cứ từ `evidence` / `attributes.evidence` (no-op 100 phần trăm nếu rỗng). */
function rutTuEvidenceKhach(input, thuocTinh, nguonChungCo) {
  const coEv = input.evidence !== undefined;
  const coAttrEv = laObj(input.attributes) && input.attributes.evidence !== undefined;
  if (!coEv && !coAttrEv) return { vanBanEvidence: '', chucNangZh: null };

  const { chuoi, capKhoa, urls } = phanTichEvidenceB0(input);
  if (chuoi.length === 0 && capKhoa.length === 0 && urls.length === 0) {
    return { vanBanEvidence: '', chucNangZh: null };
  }

  for (const { khoa, giaTri } of capKhoa) {
    const dich = ANH_XA_KHOA_EVIDENCE[boDauKhoaEvidence(khoa)];
    if (!dich || thuocTinh[dich]) continue;
    if (dich === 'cas') {
      const cas = chuanHoaCas(giaTri);
      if (cas) thuocTinh.cas = cas;
    } else if (dich === 'modelNumber') {
      const modelSach = laModelHopLeTuEvidence(giaTri);
      if (modelSach) thuocTinh.modelNumber = modelSach;
    } else if (dich === 'brand') {
      const brandSach = cleanMixedValue(giaTri);
      if (brandSach && plausibleValue('brand', brandSach)) thuocTinh.brand = brandSach;
    } else if (dich === 'material') {
      const mat = dichChatLieuZh(giaTri);
      if (mat) thuocTinh.material = mat;
    } else if (dich === 'intendedUse' || dich === 'dimensions') {
      const sach = lamSachPhanTramChuoi(giaTri);
      if (sach) thuocTinh[dich] = sach;
    } else {
      const val = dinhDangThongSo(dich, giaTri);
      if (val) thuocTinh[dich] = val;
    }
  }

  const vanBanEvidence = chuoi.join('; ');
  let chucNangZh = null;

  if (vanBanEvidence && CJK_RE.test(vanBanEvidence)) {
    const rows = extractZhSpecs({ texts: chuoi.map((text) => ({ text })) });
    const daCoRawLabel = new Set();
    const sapXep = [...rows].sort((a, b) => {
      const pA = a.key === 'machineFunction' ? 0 : (a.key === 'applianceFunction' ? 2 : 1);
      const pB = b.key === 'machineFunction' ? 0 : (b.key === 'applianceFunction' ? 2 : 1);
      return pA - pB;
    });
    for (const r of sapXep) {
      if (r.ambiguous && daCoRawLabel.has(`${r.rawLabel}|${r.value}`)) continue;
      if (r.ambiguous) daCoRawLabel.add(`${r.rawLabel}|${r.value}`);
      const val = dinhDangThongSo(r.key, lamSachPhanTramChuoi(r.value));
      if (val && !thuocTinh[r.key]) thuocTinh[r.key] = val;
      if ((r.key === 'machineFunction' || r.key === 'applianceFunction') && r.value && !chucNangZh) {
        chucNangZh = lamSachPhanTramChuoi(r.value);
      }
    }
  }

  if (vanBanEvidence) {
    const cas = chuanHoaCas(vanBanEvidence);
    if (cas && !thuocTinh.cas) thuocTinh.cas = cas;

    const mPurity = vanBanEvidence.match(/(?:độ\s*)?tinh\s*khiết\s*[:#]?\s*([\d.,]+\s*phần\s*trăm)/iu);
    if (mPurity && !thuocTinh.doTinhKhiet) thuocTinh.doTinhKhiet = chuoiSach(mPurity[1]);

    // Chỉ bắt pipeDiameter khi có tiền tố ren/phi/G hoặc hậu tố inch/mm và không phải ngày dd/mm/yyyy.
    const mPipe = vanBanEvidence.match(
      /\b(?:(?:ren\s+|phi\s+)(G?\d+\/\d+(?:\s*(?:inch|mm))?)|(G\d+\/\d+(?:\s*(?:inch|mm))?)|(\d+\/\d+\s*(?:inch|mm)))(?!\/\d)\b/i
    );
    if (mPipe && !thuocTinh.pipeDiameter) {
      thuocTinh.pipeDiameter = (mPipe[1] || mPipe[2] || mPipe[3] || '').trim();
    }

    const mVolt = vanBanEvidence.match(RE_DIEN_AP);
    if (mVolt && !thuocTinh.voltage) {
      const v = dinhDangThongSo('voltage', mVolt[1].replace(/\s+/g, ''));
      if (v) thuocTinh.voltage = v;
    }

    const mFreq = vanBanEvidence.match(/\b(\d+(?:[.,]\d+)?\s*(?:kHz|Hz))\b/i);
    if (mFreq && !thuocTinh.frequency) {
      const f = dinhDangThongSo('frequency', mFreq[1].replace(/\s+/g, ''));
      if (f) thuocTinh.frequency = f;
    }

    const mPow = vanBanEvidence.match(/\b(\d+(?:[.,]\d+)?\s*(?:kW|W|kVA))\b/i);
    if (mPow && !thuocTinh.power) {
      const p = dinhDangThongSo('power', mPow[1].replace(/\s+/g, ''));
      if (p) thuocTinh.power = p;
    }

    const mRpm = vanBanEvidence.match(/\b(\d+(?:[.,]\d+)?)\s*(?:RPM|rpm|vòng\/phút)\b/i);
    if (mRpm && !thuocTinh.rpm) thuocTinh.rpm = `${mRpm[1]} rpm`;

    const mPress = vanBanEvidence.match(/\b(\d+(?:[.,]\d+)?\s*(?:MPa|kPa|bar))\b/i);
    if (mPress && !thuocTinh.pressureRating) thuocTinh.pressureRating = chuoiSach(mPress[1]);

    const mDim = vanBanEvidence.match(RE_KICH_THUOC_DONG_GOI);
    if (mDim && !thuocTinh.dimensions) thuocTinh.dimensions = chuoiSach(mDim[1]);

    // Chỉ bắt modelNumber khi có nhãn tường minh độc lập kèm dấu hai chấm/thăng, có đủ chữ+số,
    // không phải mã đơn OZ-xxxx-xxxx và không đứng sau ngữ cảnh máy chủ/tương thích ("dùng cho ... model:").
    if (!thuocTinh.modelNumber) {
      for (const mModel of vanBanEvidence.matchAll(RE_MODEL_EVIDENCE)) {
        const prefix = vanBanEvidence.slice(Math.max(0, mModel.index - 65), mModel.index);
        if (RE_NGU_CANH_MAY_CHU_TRUOC.test(prefix)) continue;
        const modelSach = laModelHopLeTuEvidence(mModel[1]);
        if (modelSach) {
          thuocTinh.modelNumber = modelSach;
          break;
        }
      }
    }
  }

  const urlTho = urls[0] || null;
  const urlHopLe = urlTho && !RE_PHAN_TRAM_ASCII.test(urlTho) ? urlTho : null;
  const urlChoTrich = urlTho
    ? chuoiSach(urlTho.replace(RE_PHAN_TRAM_HEX, ' ').replace(RE_PHAN_TRAM_ASCII, ' '))
    : '';
  const trich = (vanBanEvidence || urlChoTrich).slice(0, 600);
  if (trich) {
    nguonChungCo.push({
      nguon: 'attributes.evidence',
      trich,
      ...(urlHopLe ? { url: urlHopLe } : {}),
    });
  }

  return { vanBanEvidence, chucNangZh };
}

/** Rút thông số tiếng Trung qua lib/zh-specs.js, ưu tiên khoá phù hợp với nhóm không mơ hồ. */
function rutTuThongSoZh(thongSoZhRaw, thuocTinh, nguonChungCo) {
  if (!thongSoZhRaw) return { rawRows: [], chucNangZh: null };
  let zhInput = {};
  if (typeof thongSoZhRaw === 'string' || Array.isArray(thongSoZhRaw)) {
    zhInput = { specs: thongSoZhRaw };
  } else if (laObj(thongSoZhRaw)) {
    zhInput = { specs: thongSoZhRaw.specs, texts: thongSoZhRaw.texts };
  }

  const rows = extractZhSpecs(zhInput);
  // Khi nhãn đa nghĩa (vd 功能 -> machineFunction + applianceFunction), ưu tiên machineFunction trước.
  const daCoRawLabel = new Set();
  const sapXep = [...rows].sort((a, b) => {
    const pA = a.key === 'machineFunction' ? 0 : (a.key === 'applianceFunction' ? 2 : 1);
    const pB = b.key === 'machineFunction' ? 0 : (b.key === 'applianceFunction' ? 2 : 1);
    return pA - pB;
  });

  let chucNangZh = null;
  const bangChungTexts = [];

  for (const r of sapXep) {
    if (r.ambiguous && daCoRawLabel.has(`${r.rawLabel}|${r.value}`)) continue;
    if (r.ambiguous) daCoRawLabel.add(`${r.rawLabel}|${r.value}`);
    const val = dinhDangThongSo(r.key, r.value);
    if (val && !thuocTinh[r.key]) {
      thuocTinh[r.key] = val;
    }
    if ((r.key === 'machineFunction' || r.key === 'applianceFunction') && r.value) {
      chucNangZh = r.value;
    }
    if (r.evidence?.text) bangChungTexts.push(r.evidence.text);
  }

  if (bangChungTexts.length) {
    nguonChungCo.push({
      nguon: 'thongSoZh',
      trich: [...new Set(bangChungTexts)].join('; ').slice(0, 600),
    });
  } else if (typeof thongSoZhRaw === 'string' && thongSoZhRaw.trim()) {
    nguonChungCo.push({ nguon: 'thongSoZh', trich: chuoiSach(thongSoZhRaw).slice(0, 600) });
  }

  return { rawRows: rows, chucNangZh };
}

/** Rút trường và nguồn từ khối dinhDanhSan thông qua chuanDinhDanh (không gọi lại LLM). */
function rutTuDinhDanhSan(dinhDanhSanRaw, thuocTinh, nguonChungCo) {
  if (!dinhDanhSanRaw) return null;
  const san = chuanDinhDanh(dinhDanhSanRaw);
  if (!san) return null;

  if (san.frame.thuongHieu && !thuocTinh.thuongHieu) {
    thuocTinh.thuongHieu = san.frame.thuongHieu;
  }
  if (san.frame.model && !thuocTinh.model) {
    thuocTinh.model = san.frame.model;
  }
  for (const [k, v] of Object.entries(san.frame.truong || {})) {
    const val = dinhDangThongSo(k, v);
    if (val && !thuocTinh[k]) thuocTinh[k] = val;
  }

  for (const n of san.xacMinh.nguon || []) {
    const url = urlAnToan(n.url);
    const trich = n.trich
      || [san.frame.thuongHieu, san.frame.model, san.frame.truong?.nguyenLyHoatDong].filter(Boolean).join(' ').trim()
      || url;
    if (trich) {
      nguonChungCo.push({
        nguon: 'dinhDanhSan',
        trich: trich.slice(0, 600),
        ...(url ? { url } : {}),
      });
    }
  }
  if ((san.xacMinh.nguon || []).length === 0) {
    const trich = [san.frame.thuongHieu, san.frame.model, san.frame.truong?.nguyenLyHoatDong].filter(Boolean).join(' | ');
    if (trich) nguonChungCo.push({ nguon: 'dinhDanhSan', trich: trich.slice(0, 600) });
  }

  return san;
}

/** Rút dữ liệu hoá chất: CAS, độ tinh khiết, tên hoá học, trạng thái vật lý. */
function rutTuDuLieuHoaChat(duLieuHoaChatRaw, thuocTinh, nguonChungCo) {
  if (!laObj(duLieuHoaChatRaw)) return null;
  const cas = chuanHoaCas(duLieuHoaChatRaw.cas);
  const doTinhKhiet = chuoiSach(duLieuHoaChatRaw.doTinhKhiet);
  const tenHoaHoc = chuoiSach(duLieuHoaChatRaw.tenHoaHoc);
  const trangThaiVatLy = chuoiSach(duLieuHoaChatRaw.trangThaiVatLy);

  if (cas && !thuocTinh.cas) thuocTinh.cas = cas;
  if (doTinhKhiet && !thuocTinh.doTinhKhiet) thuocTinh.doTinhKhiet = doTinhKhiet;
  if (tenHoaHoc && !thuocTinh.tenHoaHoc) thuocTinh.tenHoaHoc = tenHoaHoc;
  if (trangThaiVatLy && !thuocTinh.form) thuocTinh.form = trangThaiVatLy;

  const trich = [
    tenHoaHoc,
    cas ? `CAS ${cas}` : '',
    doTinhKhiet,
    trangThaiVatLy,
  ].filter(Boolean).join(', ');
  if (trich) nguonChungCo.push({ nguon: 'duLieuHoaChat', trich: trich.slice(0, 500) });

  return { cas, doTinhKhiet, tenHoaHoc, trangThaiVatLy };
}

/** Làm sạch chuỗi tên tiếng Việt do khách gõ khỏi thương hiệu, mã model, thông số và quy cách đóng gói. */
function lamSachTenViet(moTaKhach, thuocTinh) {
  let s = chuoiSach(moTaKhach);
  if (!s) return '';

  // Khử cụm lặp liền kề ở đầu chuỗi (vd khi ghép "${tenHang} ${moTa}" có cùng tiền tố).
  s = s.replace(RE_LAP_DAU_CHUOI, '$1');

  // Gỡ cụm khai mã hàng / model tường minh.
  s = s.replace(RE_CUM_MA_HANG, ' ');

  const loaiBo = [
    thuocTinh.brand,
    thuocTinh.thuongHieu,
    thuocTinh.modelNumber,
    thuocTinh.model,
  ].filter(Boolean);
  s = boSoDo(s); // trước khi gỡ mã hiệu: "80x30x120 cm" bị nhận là mã hiệu thì chữ "cm" sót lại trong câu tìm
  for (const tu of loaiBo) {
    const esc = String(tu).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'giu'), ' ');
  }

  // Gỡ thông số ren / kích thước / điện áp / vỏ bao gói thương mại.
  s = s
    .replace(/\bren\s+G?\d+(?:\/\d+)?(?:\s*(?:inch|mm))?\b/giu, ' ')
    .replace(RE_THONG_SO_TRONG_TEN, ' ')
    .replace(/\b(?:đóng\s+(?:phuy|thùng|bao|chai|can|hộp)|vỏ\s+(?:nhôm|nhựa|thép|sắt|inox))\b/giu, ' ')
    .replace(/[,;|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Khử lại một nhịp sau khi gỡ model/thông số (vd "Van điện từ 6V Van điện từ đóng mở...").
  s = s.replace(RE_LAP_DAU_CHUOI, '$1').trim();

  return s ? s.toLowerCase() : '';
}

const demAmTiet = (s) => (String(s || '').match(/\p{L}+/gu) || []).length;
const coKhopThucTheTrucTiep = (s) => Boolean(s) && timThucThe(s).some((e) => e.kieuKhop !== 'NAM_TRONG_CAU');

/** Tên thực thể dài nhất còn đáng tra trùng y tên; câu dài hơn là mô tả, không phải tên. */
const DAI_TEN_TRA_TRUNG = 300;
/**
 * Câu khách trùng y tên một thực thể có sẵn thì tra bằng chính câu đó: thông số nằm trong tên là một phần của tên, gỡ đi thì tra không
 * ra ("Cút hàn giáp mối bằng thép cacbon đường kính trong 80mm", "Bộ chia USB 7in1"). Cùng ý với bước đầu của rutGonTruyVanCuaA.
 */
const laTenDaCoMuc = (cau) => {
  const ten = chuoiSach(cau);
  return ten.length > 0 && ten.length <= DAI_TEN_TRA_TRUNG && timThucThe(ten).some((e) => e.kieuKhop === 'TRUNG');
};
/** Câu khách, hoặc câu đã bỏ lời rao, trùng y tên một mục: trả tên đó. Bỏ màu thì để cửa vào xét (màu có khi đổi mã). */
const tenCoMucTrongCau = (cau) => {
  if (laTenDaCoMuc(cau)) return chuoiSach(cau);
  const gon = boLoiRao(cau);
  return gon && !gon.boMau && laTenDaCoMuc(gon.cau) ? gon.cau : '';
};

/**
 * Rút gọn cụm truy vấn Cửa A từ tên tiếng Việt đã làm sạch, giữ nguyên `moTaKhach` gốc trong `nguonChungCo`:
 * - Nếu bản thân chuỗi đã khớp trực tiếp thực thể (`TRUNG`/`CHUA_CUM`) thì giữ nguyên.
 * - Tách các mệnh đề phủ định / chất liệu / thân-vỏ / lớp phủ phía sau khi cụm đứng trước có >= 2 âm tiết
 *   và khớp thực thể trong `timThucThe(cumGoc)` (hoặc đã bỏ mệnh đề phủ định phía sau gây nhiễu).
 */
function rutGonTruyVanCuaA(tenViet) {
  const goc = chuoiSach(tenViet);
  if (!goc || CJK_RE.test(goc)) return goc;

  let daKiemGoc = false;
  let gocKhopTrucTiep = false;
  const gocDaKhop = () => {
    if (!daKiemGoc) {
      daKiemGoc = true;
      gocKhopTrucTiep = coKhopThucTheTrucTiep(goc);
    }
    return gocKhopTrucTiep;
  };

  // 1. Gỡ mệnh đề phủ định phía sau (vd "không dùng nhựa") để tránh nhiễu tìm kiếm dương tính giả.
  let hienTai = goc;
  const boPhuDinh = hienTai.replace(RE_PHU_DINH_SAU, '').trim();
  if (boPhuDinh && boPhuDinh !== hienTai && demAmTiet(boPhuDinh) >= 2) {
    if (gocDaKhop()) return goc;
    hienTai = boPhuDinh;
    if (coKhopThucTheTrucTiep(hienTai)) return hienTai;
  }

  // 2. Tách dần bổ ngữ chất liệu / thân-vỏ / lớp phủ khi cụm đứng trước có >= 2 âm tiết và khớp thực thể.
  let cum = hienTai;
  for (const re of [RE_CHAT_LIEU_SAU, RE_THAN_VO_SAU, RE_LOP_PHU_SAU]) {
    const sau = cum.replace(re, '').trim();
    if (sau && sau !== cum && demAmTiet(sau) >= 2) {
      if (gocDaKhop()) return goc;
      const dsSau = timThucThe(sau);
      if (dsSau.some((e) => e.kieuKhop !== 'NAM_TRONG_CAU')) return sau;
      if (dsSau.length > 0) cum = sau;
    }
  }

  return cum;
}

/** Tìm tên bản chất tiếng Việt + chuỗi truy vấn Cửa A từ các nguồn thực chứng. */
function xacDinhBanChat({ moTaKhach, thuocTinh, san, hoaChat, chucNangZh, vanBanEvidence = '' }) {
  // 1. Nhánh hoá chất có tên hoá học chuẩn (CAS / tenHoaHoc)
  const tenHoaHoc = hoaChat?.tenHoaHoc || thuocTinh.tenHoaHoc || '';
  const cas = hoaChat?.cas || thuocTinh.cas || '';
  if (tenHoaHoc) {
    const lowerHoaHoc = tenHoaHoc.toLowerCase();
    const laHuuCo = /(?:axetat|acetate|etyl|ethyl|metyl|methyl|butyl|propyl|axit\s+axetic|acetic|benzen|toluen|aceton|este|ester|ancol|alcohol|etanol|metanol|dung\s*môi)/iu.test(
      `${moTaKhach} ${tenHoaHoc}`
    );
    const tenBanChatVi = laHuuCo
      ? `hợp chất hữu cơ xác định về mặt hóa học ${lowerHoaHoc}`
      : `hóa chất xác định về mặt hóa học ${lowerHoaHoc}`;
    return {
      tenBanChatVi,
      cauTruyVanCuaA: lowerHoaHoc,
      nhomChucNang: null,
    };
  }
  if (cas && !tenHoaHoc) {
    return { tenBanChatVi: '', cauTruyVanCuaA: '', nhomChucNang: null };
  }

  // 2. Nhánh chữ Hán (khi mô tả khách là tiếng Trung hoặc chưa có cụm danh từ Việt sạch)
  if (CJK_RE.test(moTaKhach) || (!moTaKhach && chucNangZh)) {
    const nguonZh = `${chucNangZh || ''} ${moTaKhach || ''}`.replace(/\s+/g, '');
    let khop = null;
    for (const [zh, info] of CUM_BAN_CHAT_ZH_VI) {
      if (nguonZh.includes(zh)) {
        khop = info;
        break;
      }
    }
    if (khop) {
      let boNgu = '';
      for (const [zhBn, viBn] of BO_NGU_ZH_VI) {
        if (nguonZh.includes(zhBn)) {
          boNgu = viBn;
          break;
        }
      }
      if (!boNgu && thuocTinh.material) {
        const matVi = String(thuocTinh.material).replace(/\s*\([^)]*\)\s*/g, '').trim();
        if (matVi && !khop.vi.includes(matVi)) boNgu = `thân ${matVi}`;
      }
      const tenBanChatVi = [khop.vi, boNgu].filter(Boolean).join(' ').trim();
      return {
        tenBanChatVi,
        cauTruyVanCuaA: khop.cuaA,
        nhomChucNang: khop.nhom,
      };
    }
  }

  // 3. Nhánh mô tả tiếng Việt (có thể kèm dinhDanhSan để làm rõ nguyên lý)
  const tenSach = lamSachTenViet(moTaKhach, thuocTinh);
  const nguyenLySan = chuoiSach(san?.frame?.truong?.nguyenLyHoatDong || '');
  if (nguyenLySan) {
    const nlLower = nguyenLySan.toLowerCase();
    // Nếu nguyên lý từ dinhDanhSan cụ thể hoá đúng danh từ gốc của khách (vd "máy nén khí" -> "máy nén khí trục vít")
    if (tenSach && nlLower.startsWith(tenSach)) {
      const rutGon = nlLower.replace(/\s+(?:có\s+dầu|không\s+dầu|làm\s+mát\s+bằng\s+(?:khí|nước))$/iu, '').trim();
      return {
        tenBanChatVi: rutGon || nlLower,
        cauTruyVanCuaA: rutGon || nlLower,
        nhomChucNang: nhanDienNhomChucNang(rutGon || nlLower)?.ma || null,
      };
    }
  }

  const tenViet = tenSach && !CJK_RE.test(tenSach) ? tenSach : '';
  if (tenViet) {
    const tenCoMuc = tenCoMucTrongCau(moTaKhach);
    const cauTruyVan = tenCoMuc ? tenCoMuc.toLowerCase() : rutGonTruyVanCuaA(tenViet);
    return {
      tenBanChatVi: tenViet,
      cauTruyVanCuaA: cauTruyVan,
      nhomChucNang: nhanDienNhomChucNang(cauTruyVan || tenViet)?.ma || null,
    };
  }

  // 4. Fallback rút tên bản chất từ evidence chỉ khi moTaKhach rỗng hoặc chưa ra tiếng Việt sạch.
  if (vanBanEvidence) {
    if (CJK_RE.test(vanBanEvidence)) {
      const nguonEvZh = vanBanEvidence.replace(/\s+/g, '');
      for (const [zh, info] of CUM_BAN_CHAT_ZH_VI) {
        if (nguonEvZh.includes(zh)) {
          return {
            tenBanChatVi: info.vi,
            cauTruyVanCuaA: info.cuaA,
            nhomChucNang: info.nhom,
          };
        }
      }
    }
    for (const doan of tachCacDoanEvidenceSach(vanBanEvidence)) {
      let veDauRaw = doan;
      if (veDauRaw.length > 60 && veDauRaw.includes(',')) {
        const vePhay = veDauRaw.split(',')[0].trim();
        if (vePhay.length >= 4) veDauRaw = vePhay;
      }
      const veDau = lamSachTenViet(veDauRaw, thuocTinh);
      const tenEvViet = veDau && !CJK_RE.test(veDau) && /\p{L}{2,}/u.test(veDau) ? veDau.slice(0, 120).trim() : '';
      if (tenEvViet) {
        const cauTruyVanEv = rutGonTruyVanCuaA(tenEvViet);
        return {
          tenBanChatVi: tenEvViet,
          cauTruyVanCuaA: cauTruyVanEv,
          nhomChucNang: nhanDienNhomChucNang(cauTruyVanEv || tenEvViet)?.ma || null,
        };
      }
    }
  }

  return {
    tenBanChatVi: '',
    cauTruyVanCuaA: '',
    nhomChucNang: null,
  };
}

/** Phát hiện mâu thuẫn giữa tên khách gõ và bằng chứng thực chứng gắn với mã model. */
function kiemTraMauThuan({ moTaKhach, tenSachViet, thuocTinh, san, chucNangZh }) {
  const mauThuan = [];
  const model = thuocTinh.modelNumber || thuocTinh.model || '';
  const brand = thuocTinh.brand || thuocTinh.thuongHieu || '';
  const tenKhachNgan = tenSachViet || chuoiSach(moTaKhach);
  const nhomKhach = nhanDienNhomChucNang(tenKhachNgan);

  // Kênh 1: Đối chiếu từ điển tên thương mại gắn model (lib/trade-synonyms.js)
  const truyVanTrade = [moTaKhach, brand, model].filter(Boolean).join(' ');
  const { matches: tradeMatches } = lookupTradeTerms(truyVanTrade);
  let _dauMaKhach = null;
  const layDauMaKhach = () => {
    if (_dauMaKhach) return _dauMaKhach;
    const thucTheKhach = tenKhachNgan && !CJK_RE.test(tenKhachNgan) ? timThucThe(tenKhachNgan) : [];
    _dauMaKhach = new Set(
      thucTheKhach
        .map((e) => String(e.id || '').match(/^bieu:(\d{4})/)?.[1])
        .filter(Boolean)
    );
    return _dauMaKhach;
  };

  for (const m of tradeMatches) {
    const khopTheoModel = (m.matchedTerms || []).some((t) => {
      const normT = String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
      const normM = String(model).toLowerCase().replace(/[^a-z0-9]/g, '');
      return (normM && normT.includes(normM)) || /\d/.test(t);
    });
    if (!khopTheoModel) continue;

    const dauMaKhach = layDauMaKhach();
    const avoidPrefixes = (m.avoid || []).map((a) => String(a.prefix || '')).filter(Boolean);
    const biCamTheoMa = [...dauMaKhach].some((h4) => avoidPrefixes.some((p) => h4.startsWith(p) || p.startsWith(h4)));
    const nhomTrade = nhanDienNhomChucNang(m.titleVi || '');
    const biCamTheoNhom = Boolean(nhomKhach && nhomTrade && nhomKhach.ma !== nhomTrade.ma);

    if (biCamTheoMa || biCamTheoNhom) {
      const dauNhomTrade = (m.candidates || [])[0]?.hsCode?.slice(0, 4) || '';
      const nhomHienThiTrade = dauNhomTrade ? `${dauNhomTrade.slice(0, 2)}.${dauNhomTrade.slice(2)}` : '';
      const nhomHienThiKhach = [...dauMaKhach][0]
        ? `${[...dauMaKhach][0].slice(0, 2)}.${[...dauMaKhach][0].slice(2)}`
        : '';
      const chucNangModelVi = thuocTinh.machineFunction || nhomTrade?.nhan || m.titleVi;
      const bangChungChiTiet = [
        brand && model ? `Model ${brand} ${model}` : (model ? `Model ${model}` : m.titleVi),
        `là ${chucNangModelVi}`,
        chucNangZh ? `(${chucNangZh})` : '',
        nhomHienThiTrade ? `hướng nhóm ${nhomHienThiTrade}` : '',
      ].filter(Boolean).join(' ');

      mauThuan.push({
        truong: 'banChatVaNguyenLy',
        loiKhach: nhomHienThiKhach ? `${tenKhachNgan} (gợi hướng nhóm ${nhomHienThiKhach})` : tenKhachNgan,
        bangChungModel: bangChungChiTiet,
        goiYCanXacNhan: `Xác nhận hàng nhập thực tế là ${chucNangModelVi}${model ? ` ${model}` : ''} hay ${tenKhachNgan}?`,
      });
      return { mauThuan, nhomTrade: nhomTrade?.nhan || chucNangModelVi };
    }
  }

  // Kênh 2: Đối chiếu chéo chức năng từ thông số TQ / dinhDanhSan với tên khách gõ
  const vanBanBangChung = [
    thuocTinh.machineFunction,
    san?.frame?.truong?.nguyenLyHoatDong,
    ...(san?.xacMinh?.nguon || []).map((n) => n.trich),
  ].filter(Boolean).join(' ');
  const nhomBangChung = nhanDienNhomChucNang(vanBanBangChung);

  if (nhomKhach && nhomBangChung && nhomKhach.ma !== nhomBangChung.ma) {
    // Kiểm tra thêm bằng khopModel nếu model có mặt trên trang/trích dẫn
    const coKhopModel = !model || khopModel(
      model,
      [vanBanBangChung, moTaKhach],
      tuNguCanh({ thuongHieu: brand, tenHang: vanBanBangChung, model })
    ) || Boolean(thuocTinh.machineFunction);

    if (coKhopModel) {
      mauThuan.push({
        truong: 'banChatVaNguyenLy',
        loiKhach: tenKhachNgan,
        bangChungModel: `${model ? `Model ${model}: ` : ''}${thuocTinh.machineFunction || vanBanBangChung}`.trim(),
        goiYCanXacNhan: `Xác nhận hàng nhập thực tế là ${nhomBangChung.nhan}${model ? ` ${model}` : ''} hay ${tenKhachNgan}?`,
      });
      return { mauThuan, nhomTrade: nhomBangChung.nhan };
    }
  }

  return { mauThuan, nhomTrade: null };
}

/** Kiểm tra thiếu dữ kiện cốt lõi tại B0 trước khi chuyển sang Cửa A. */
function kiemTraThieuDuKien({ tenBanChatVi, thuocTinh, hoaChat }) {
  const thieu = [];
  const model = thuocTinh.modelNumber || thuocTinh.model || '';
  const cas = thuocTinh.cas || hoaChat?.cas || '';
  const tenHoaHoc = thuocTinh.tenHoaHoc || hoaChat?.tenHoaHoc || '';

  if (cas && !tenHoaHoc) {
    thieu.push(`Hoá chất có số CAS ${cas} đang thiếu tên hoá học chuẩn và độ tinh khiết để định danh trước khi qua Cửa A.`);
    return thieu;
  }

  if (!tenBanChatVi || CJK_RE.test(tenBanChatVi)) {
    thieu.push('Chưa xác định được tên bản chất hàng hoá bằng tiếng Việt (vui lòng nêu tên gọi thông thường và nguyên lý hoạt động).');
    return thieu;
  }

  // Động cơ điện (85.01): bắt buộc có công suất đầu ra (W/kW) để phân tầng ngay ở cửa vào (ngưỡng 37,5 W / 750 W).
  if (/(?:động\s*cơ\s*(?:điện|bước|servo|xoay\s*chiều|một\s*chiều)|stepper\s*motor)/iu.test(tenBanChatVi) && !thuocTinh.power) {
    const laBuoc = /động\s*cơ\s*bước/iu.test(tenBanChatVi);
    thieu.push(
      laBuoc
        ? `Công suất đầu ra của ${tenBanChatVi}${model ? ` ${model}` : ''} là bao nhiêu (W hoặc kW) để xác định ngưỡng 37,5 W của phân nhóm 8501.10?`
        : `Công suất đầu ra của ${tenBanChatVi}${model ? ` ${model}` : ''} là bao nhiêu (W hoặc kW) để phân tầng phân nhóm 85.01?`
    );
  }

  return thieu;
}

/**
 * Chuẩn hoá định danh thực chứng đa phương thức B0 trước Cửa A.
 *
 * Hàm thuần tuý: 0 LLM, 0 gọi mạng, không đột biến `dauVao`.
 * Không bao giờ chọn hoặc gợi mã HS 4/6/8 số làm kết luận tại B0.
 *
 * @param {object|string} dauVao
 * @returns {{
 *   tenBanChatVi: string,
 *   trangThaiB0: 'DU_DINH_DANH'|'THIEU_DU_KIEN_B0'|'MAU_THUAN_TEN_VA_MODEL',
 *   thuocTinhDaXacMinh: Record<string, string>,
 *   mauThuan: Array<{truong: string, loiKhach: string, bangChungModel: string, goiYCanXacNhan: string}>,
 *   cauTruyVanCuaA: string|null,
 *   thieuDuKienB0: string[],
 *   nguonChungCo: Array<{nguon: string, trich: string, url?: string}>
 * }}
 */
function chuanHoaB0(dauVao) {
  const input = typeof dauVao === 'string'
    ? { moTaKhach: dauVao }
    : (laObj(dauVao) ? dauVao : {});

  const moTaKhach = chuoiSach(input.moTaKhach);
  const thuocTinhDaXacMinh = {};
  const nguonChungCo = [];

  if (moTaKhach) {
    nguonChungCo.push({ nguon: 'moTaKhach', trich: moTaKhach.slice(0, 600) });
  }

  // 1. Nạp nguồn có cấu trúc trước: dinhDanhSan -> thongSoZh -> duLieuHoaChat -> tepAnhTemMay
  const san = rutTuDinhDanhSan(input.dinhDanhSan, thuocTinhDaXacMinh, nguonChungCo);
  const { chucNangZh: chucNangZhTruoc } = rutTuThongSoZh(input.thongSoZh, thuocTinhDaXacMinh, nguonChungCo);
  const hoaChat = rutTuDuLieuHoaChat(input.duLieuHoaChat, thuocTinhDaXacMinh, nguonChungCo);
  rutTuTepAnhTemMay(input.tepAnhTemMay, thuocTinhDaXacMinh, nguonChungCo);

  // 2. Bổ sung thông số rút tất định từ moTaKhach trước evidence (bảo vệ modelNumber của chính mặt hàng)
  const tuMoTa = rutTuMoTaKhach(moTaKhach);
  for (const [k, v] of Object.entries(tuMoTa)) {
    if (v && !thuocTinhDaXacMinh[k]) thuocTinhDaXacMinh[k] = v;
  }

  // 2b. Bổ sung thông số còn thiếu từ evidence / attributes.evidence (không ghi đè nguồn trên)
  const { vanBanEvidence, chucNangZh: chucNangZhEv } = rutTuEvidenceKhach(input, thuocTinhDaXacMinh, nguonChungCo);
  const chucNangZh = chucNangZhTruoc || chucNangZhEv;

  // Tham chiếu nhẹ ngữ cảnh tên biểu thuế TQ nếu bên gọi có truyền hs6 gợi ý (không chốt mã tại B0).
  if (typeof input.hs6ThamChieu === 'string' && /^\d{6}$/.test(input.hs6ThamChieu)) {
    const zhTen = tenZhOf(input.hs6ThamChieu);
    const zhCha = tenZhChaOf(input.hs6ThamChieu);
    if (zhTen && !thuocTinhDaXacMinh.tenBieuThueZh) {
      thuocTinhDaXacMinh.tenBieuThueZh = zhCha ? `${zhCha} > ${zhTen}` : zhTen;
    }
  }

  // 3. Xác định tên bản chất tiếng Việt và kiểm tra mâu thuẫn tên vs model
  const tenSachViet = lamSachTenViet(moTaKhach, thuocTinhDaXacMinh);
  const { mauThuan, nhomTrade } = kiemTraMauThuan({
    moTaKhach,
    tenSachViet,
    thuocTinh: thuocTinhDaXacMinh,
    san,
    chucNangZh,
  });

  if (mauThuan.length > 0) {
    const doiTuongKhach = tenSachViet || moTaKhach;
    const doiTuongModel = nhomTrade || thuocTinhDaXacMinh.machineFunction || 'bằng chứng model';
    return {
      tenBanChatVi: `chưa xác định giữa ${doiTuongKhach} và ${doiTuongModel}`,
      trangThaiB0: TRANG_THAI_B0.MAU_THUAN_TEN_VA_MODEL,
      thuocTinhDaXacMinh,
      mauThuan,
      cauTruyVanCuaA: null,
      thieuDuKienB0: [mauThuan[0].goiYCanXacNhan],
      nguonChungCo,
    };
  }

  // 4. Suy tên bản chất tiếng Việt sạch & chuỗi truy vấn Cửa A
  const banChat = xacDinhBanChat({
    moTaKhach,
    thuocTinh: thuocTinhDaXacMinh,
    san,
    hoaChat,
    chucNangZh,
    vanBanEvidence,
  });

  // 5. Kiểm tra thiếu dữ kiện B0
  const thieuDuKienB0 = kiemTraThieuDuKien({
    tenBanChatVi: banChat.tenBanChatVi,
    thuocTinh: thuocTinhDaXacMinh,
    hoaChat,
  });

  if (thieuDuKienB0.length > 0 || !banChat.cauTruyVanCuaA) {
    return {
      tenBanChatVi: banChat.tenBanChatVi,
      trangThaiB0: TRANG_THAI_B0.THIEU_DU_KIEN_B0,
      thuocTinhDaXacMinh,
      mauThuan: [],
      cauTruyVanCuaA: null,
      thieuDuKienB0: thieuDuKienB0.length
        ? thieuDuKienB0
        : ['Vui lòng bổ sung tên hàng hoá và thông số kỹ thuật cốt lõi bằng tiếng Việt.'],
      nguonChungCo,
    };
  }

  return {
    tenBanChatVi: banChat.tenBanChatVi,
    trangThaiB0: TRANG_THAI_B0.DU_DINH_DANH,
    thuocTinhDaXacMinh,
    mauThuan: [],
    cauTruyVanCuaA: banChat.cauTruyVanCuaA,
    thieuDuKienB0: [],
    nguonChungCo,
  };
}

module.exports = {
  chuanHoaB0,
  TRANG_THAI_B0,
  chuanHoaCas,
  trichChuoiEvidenceB0,
  chuoiEvidenceB0,
  tachCacDoanEvidenceSach,
  reHetTu,
  RE_NHAN_MODEL,
  RE_DIEN_AP,
  RE_KICH_THUOC_DONG_GOI,
};
