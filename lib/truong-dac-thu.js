// lib/truong-dac-thu.js — nhận diện TRƯỜNG ĐẶC THÙ của mô tả khai báo (#725 nhóm A).
//
// Gốc lỗi: bộ chấm (declaration-validator) chỉ dò TỪ KHOÁ của data/chapter-declaration-fields.json trên một khối chữ:
//   - không đọc số kèm đơn vị: "100mA" không khớp `\d+\s*a\b`, "100-240VAC" không khớp `\b\d+\s*v\b`;
//   - không đọc trường có cấu trúc: `model: "A204"` không chứa chữ "model" nên vẫn báo MISSING_MODELNUMBER,
//     `congDung` không chứa "dùng cho" nên vẫn báo MISSING_APPLICATION;
//   - ngược lại báo "có" khi chỉ có từ chung chung: "cảm biến áp suất" bị coi là đã có áp suất làm việc + nguyên lý.
//
// Module này đọc CẢ trường có cấu trúc (model, congDung, thanhPhanCauTao, quyCach, chapterSpecific) LẪN chữ trong
// tenHang/moTa/thông số, và trả về giá trị tìm được (đoạn chữ làm bằng chứng). Trường không có bộ đọc riêng thì dùng
// patterns của data/chapter-declaration-fields.json như cũ. Chỉ báo "có" khi có bằng chứng (số + đơn vị, mã hàng, cụm
// "dùng cho…"), không báo "có" vì một từ chung chung.

const { removeDiacritics } = require('./search-utils');
const { batGiuCongSuatVaLocDc, timBangChungSoPhaHoacDc } = require('./giu-cong-suat-loc-dc');

const fold = (s) => removeDiacritics(String(s || '').toLowerCase());
const VI_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const SO = '\\d+(?:[.,]\\d+)?';
const DAI = `${SO}(?:\\s*(?:-|~|/|den|to)\\s*${SO})?`;
// Không dính chữ/số phía trước (tránh bắt giữa mã hàng "AB12V").
const TRUOC = '(?<![a-z0-9])';
const SAU = '(?![a-z0-9])';

/** Đơn vị đo phổ biến — dùng cho "có ít nhất một thông số" và để loại số đo khỏi mã hàng. */
const DON_VI = '(?:k?v|vac|vdc|m?a|ma|k?w|hp|kva|va|hz|khz|mhz|mm|cm|m|bar|mpa|kpa|psi|inch|in|p|kg|g|l|ml|rpm|nm|mah|ah|db|lm|ohm|k|mf|uf|nf|pf)';
const SO_DON_VI_RE = new RegExp(`${TRUOC}${DAI}\\s*${DON_VI}${SAU}|${SO}\\s*(?:x|\\*|×)\\s*${SO}|\\d+\\s*(?:chan|cuc|ky tu)\\b|${SO}\\s*(?:°c|%|")`, 'i');

const reF = (src) => new RegExp(src, 'i'); // khớp trên chuỗi đã bỏ dấu

/**
 * Bộ đọc theo khoá. `f`: biểu thức trên chuỗi bỏ dấu; `r`: biểu thức trên chuỗi còn dấu (chữ thường);
 * `cauTruc`: trường có cấu trúc của declaration mà có giá trị là coi như có.
 */
const BO_DOC = {
  voltage: { f: [reF(`${TRUOC}${DAI}\\s*(?:k?v|vac|vdc|v ac|v dc|volt|von)${SAU}`), reF(`dien ap\\s*(?:dinh muc|vao|ra)?\\s*:?\\s*${SO}`)] },
  currentRating: { f: [reF(`${TRUOC}${DAI}\\s*(?:m?a|amp|ampe)${SAU}`), reF(`dong (?:dien|dinh muc|tai)\\s*(?:dinh muc)?\\s*:?\\s*${SO}`)] },
  power: { f: [reF(`${TRUOC}${DAI}\\s*(?:k?w|hp|kva|va|watt|ma luc)${SAU}`), reF(`cong suat\\s*(?:laser|dinh muc|dong co|nguon)?\\s*:?\\s*${SO}`)] },
  frequency: { f: [reF(`${TRUOC}${DAI}\\s*(?:k|m|g)?hz${SAU}`), reF(`tan so\\s*:?\\s*${SO}`)] },
  poleCount: { f: [reF(`${TRUOC}\\d+\\s*(?:p|cuc|chan|pin|pole|poles|way|tiep diem)${SAU}`), reF('\\bso (?:cuc|chan)\\s*:?\\s*\\d'), reF('\\b(?:mot|hai|ba|bon|nam|sau) (?:chan|cuc)\\b')] },
  dimensions: {
    cauTruc: ['quyCach'],
    // "20x4 ký tự", "16x2 dòng", "128x64 điểm ảnh" là độ phân giải/số ký tự hiển thị, không phải kích thước (#725 lỗi 34).
    // Cặp "AxB" chỉ là kích thước khi đứng riêng: không dính phía trước vào chữ/số/dấu nối ("M16x10mm" = cỡ ren, "ABC-20x4") và
    // không nối tiếp "-chữ/số" phía sau ("20X4-I2C" = model) — #725 lỗi 42.
    // Phân số inch ("1/4\"", "1-1/2 inch") đọc trọn cụm thay vì cắt mẫu số thành "4\"" (#2957).
    f: [
      reF(`(?<![a-z0-9.,\\-/])${SO}\\s*(?:x|\\*|×)\\s*${SO}(?![\\d.,])(?!-[a-z0-9])(?!\\s*(?:ky tu|chars?|characters?|pixels?|px|diem anh|dong|hang|cot)(?![a-z]))`),
      reF(`${TRUOC}${DAI}\\s*(?:mm|cm|m)(?![a-z0-9/²³])`),
      reF('(?<![a-z0-9.,\\-/])(?:\\d+\\s*-\\s*)?\\d+\\/\\d+\\s*(?:inch|")(?![a-z0-9])'),
      reF(`(?<!/)${TRUOC}${DAI}\\s*inch(?![a-z0-9/²³])`),
      reF(`(?<!/)${TRUOC}${SO}\\s*"`),
      reF('\\b(?:phi|dn)\\s*=?\\s*\\d+'),
      reF(`(?:kich thuoc|duong kinh|chieu dai|chieu rong|chieu cao|be day|do day)\\s*:?\\s*${SO}`),
    ],
  },
  pressureRating: { f: [reF(`${TRUOC}${DAI}\\s*(?:bar|mpa|kpa|psi|atm|kgf/cm2|kg/cm2)${SAU}`), reF('\\bpn\\s?\\d+'), reF(`ap suat\\s*(?:lam viec|toi da|dinh muc|danh nghia|do)?\\s*:?\\s*(?:tu\\s*)?${SO}`)] },
  resolution: {
    f: [
      reF(`\\d+\\s*(?:x|\\*|×)\\s*\\d+\\s*(?:ky tu|chars?|characters?|pixels?|px|diem anh|dong)\\b`),
      reF('\\b\\d{3,4}\\s*(?:x|\\*|×)\\s*\\d{2,4}\\b'),
      reF('\\b(?:1080p|720p|2160p|4k|8k|uhd|fhd|qhd|hd|qvga|wvga|vga|svga|xga)\\b'),
      reF('ky tu\\s*:?\\s*\\d+\\s*(?:x|\\*|×)\\s*\\d+'),
      reF('do phan giai'),
      reF('\\b(?:1602|2004|12864|0802|1604|4004)\\b'),
    ],
  },
  screenSize: { f: [reF(`(?<!/)${TRUOC}${SO}\\s*(?:inch|")`), reF(`man hinh\\s*${SO}`)] },
  outputVoltage: { f: [reF(`(?:dau ra|output|out|ra|->|→|sang)\\s*:?\\s*${DAI}\\s*(?:v|vdc|vac)${SAU}`), reF(`${TRUOC}${SO}\\s*vdc${SAU}`)] },
  voltagePrimary: { f: [reF(`(?:dau vao|input|vao|in)\\s*:?\\s*${DAI}\\s*(?:v|vac|vdc|kv)${SAU}`), reF(`${TRUOC}${DAI}\\s*vac${SAU}`), reF(`${TRUOC}${SO}\\s*kv${SAU}`)] },
  voltageSecondary: { f: [reF(`(?:dau ra|output|out|ra|->|→|sang)\\s*:?\\s*${DAI}\\s*(?:v|vdc|vac|kv)${SAU}`), reF(`${TRUOC}${SO}\\s*vdc${SAU}`)] },
  modelNumber: { cauTruc: ['model'], ma: true },
  partNumber: { cauTruc: ['model'], ma: true },
  application: {
    cauTruc: ['congDung'],
    // Cụm động từ phải có vế sau ("dùng cho máy in"); "dùng cho" đứng một mình (cụt) không phải công dụng (#725 lỗi 34).
    hopLe: (v) => !/^\s*(?:(?:được\s+)?(?:dùng|sử dụng|để|lắp|công dụng)\s*(?:cho|để|trong|với|vào|:)?\s*)?$/iu.test(String(v)),
    mo: true,
    r: [
      /dùng (?:cho|để|trong|kết nối|nối|làm|lắp|vẽ|bảo vệ|đo|điều khiển|đấu|gắn|hàn|bấm)(?=\s+[\p{L}\p{N}])/u,
      /(?<![\p{L}\p{N}])dùng (?:xoa|chấm|tán|chải|quét|viết|vẽ|cắt|kẹp|giữ|bảo quản|vệ sinh|trang điểm)(?=\s+[\p{L}\p{N}])/u,
      /sử dụng (?:cho|trong|để|với)(?=\s+[\p{L}\p{N}])/u,
      /công dụng(?=\s*:?\s*[\p{L}\p{N}])/u,
      /lắp (?:cho|vào|trên|trong)(?=\s+[\p{L}\p{N}])/u,
      /để (?:nối|kết nối|lắp|bảo vệ|điều khiển|đo|đấu|gắn|cấp|truyền)(?=\s+[\p{L}\p{N}])/u,
      /(?:bảo vệ|đóng ngắt|đóng cắt) (?:mạch|màn hình|thiết bị)/u,
    ],
    f: [reF('\\bdung (?:cho|de|trong|ket noi)\\b(?=\\s+[a-z0-9])'), reF('\\bsu dung (?:cho|trong|de)\\b(?=\\s+[a-z0-9])'), reF('\\bcong dung\\b(?=\\s*:?\\s*[a-z0-9])'), reF('\\b(?:for|used for|use for|application)\\b(?=\\s*:?\\s*[a-z0-9])')],
  },
  material: {
    cauTruc: ['thanhPhanCauTao'],
    r: [
      /(?<![\p{L}\p{N}])(?:nhôm|thép|nhựa|inox|sắt|gang|kẽm|thiếc|gỗ|cao su|silicon|silicone|gốm|sứ|thủy tinh|thuỷ tinh|giấy|bìa|vải|da thuộc|titan|niken|chì|sợi thủy tinh|đồng thau|bông|len|lụa|kim loại|composite|tre|xơ|sợi|xốp|polyurethane|pu(?!(?:\s{1,3}|-)li(?![\p{L}\p{N}]))|tpu|eva|sáp|sừng|vỏ trai)(?![\p{L}\p{N}])/u,
      /(?<!đường )(?<![\p{L}\p{N}])kính(?![\p{L}\p{N}])/u,
      /(?<![\p{L}\p{N}])đồng(?![\p{L}\p{N}])(?! hồ| bộ| nhất| thời| ý| nghĩa| loạt| dạng| phục)/u,
      /(?<!bu(?:\s{1,3}|-))(?<!(?:cạo|tỉa|triệt|nhổ|tẩy|rụng|kẻ|cầu|(?<!bàn )chải) )(?<![\p{L}\p{N}])lông(?![\p{L}\p{N}])(?! (?:mày|mi|mũi|nách|chân|tay))/u,
      /(?<!(?:khung|tách|cắt|lọc|nẹp|gắn|đỡ|cố định|mật độ) )(?<![\p{L}\p{N}])xương(?![\p{L}\p{N}])(?! (?:cá|sống|sườn|khớp|gà|heo|lợn|bò|cẳng|chậu|đùi|rồng))/u,
      /(?<!(?:đầu|giác|kẹo|ống) )(?<![\p{L}\p{N}])mút(?![\p{L}\p{N}])/u,
      /(?<!(?:trắng|màu|vàng|kem) )(?<![\p{L}\p{N}])ngà(?![\p{L}\p{N}])/u,
      /(?:chất liệu|vật liệu|làm bằng)\s*:?\s*\S/u,
    ],
    f: [reF('\\b(?:pvc|pp|pe|abs|pa|pa6|pa66|pc|pom|pbt|ptfe|pet|pu(?!(?:\\s{1,3}|-)li\\b)|tpu|eva|nylon|brass|copper|steel|aluminium|aluminum|stainless|plastic|rubber|cotton|polyester|carbon|polyme|polymer|polypropylen\\w*|polyetylen\\w*|silic\\w*|sus\\s?\\d{3}|ss\\s?\\d{3})\\b')],
  },
  connectorType: {
    r: [/giắc|đầu cốt|chân pin|chân cắm|pin cắm|cầu đấu|domino|ổ cắm|phích cắm|đầu bấm|bấm (?:vào )?dây|đầu nối (?!và |hoặc )\p{L}+|\d+\s*(?:chân|cực)(?!\p{L})/u],
    f: [reF('\\b(?:jack|terminal|socket|header|connector|cos|cosse|plug|rj\\d{2}|usb|hdmi|dc jack)\\b')],
  },
  principle: {
    r: [/nguyên lý|điện dung|điện cảm|cảm ứng từ|áp điện|điện trở|siêu âm|hồng ngoại|quang học|quang điện|từ tính|hiệu ứng hall|cơ học|kiểu màng|kiểu phao|nhiệt điện|bán dẫn/u],
    f: [reF('\\b(?:inductive|capacitive|piezo\\w*|resistive|strain gauge|ultrasonic|infrared|optical|hall|mems|thermocouple|rtd|pt100|laser)\\b')],
  },
  measurementType: {
    r: [/(?:đo|cảm biến|đồng hồ|bộ chuyển đổi|transmitter)\s+(?:áp suất|nhiệt độ|lưu lượng|mức|độ ẩm|tốc độ|vị trí|khoảng cách|dòng điện|điện áp|khối lượng|lực|độ rung|chênh áp)/u, /(?:áp suất|nhiệt độ|lưu lượng|chênh áp)/u],
    f: [reF('\\b(?:pressure|temperature|flow|level|humidity)\\b')],
  },
  function: {
    r: [/vi mạch|mạch tích hợp|bộ nhớ|vi xử lý|vi điều khiển|khuếch đại|điều khiển nguồn|ổn áp/u],
    f: [reF('\\b(?:ic|mcu|cpu|gpu|fpga|dsp|pmic|ldo|eeprom|flash|dram|sram|diode|transistor|mosfet|igbt|opamp|op-amp|amplifier|driver|logic|memory|processor|controller|regulator)\\b')],
  },
  packageType: { f: [reF('\\b(?:qfp|lqfp|tqfp|qfn|dfn|smd|smt|dip|sop|ssop|tssop|soic|bga|sot-?\\d+|to-?\\d+|lga|plcc)\\b')] },
  spindlePower: { r: [/trục chính|công suất trục/u], f: [reF('\\bspindle\\b')] },
  controlType: { r: [/thủ công|điều khiển số|bằng tay|tự động/u], f: [reF('\\b(?:cnc|plc|nc|manual)\\b')] },
};

// ── Mã hàng / model trong chữ ──────────────────────────────────────────────────────────────────────────────────────────
const MA_SAU_NHAN = /(?:\bmodel|\bmã hàng|\bmã sp|\bmã sản phẩm|\bmã hiệu|\bpart\s?(?:number|no)|\bp\/n|\bký hiệu|\bsố hiệu|\bmã)\s*[:#.]?\s*([A-Za-z0-9][A-Za-z0-9\-./]{1,})/iu;
const DON_VI_RE_DUOI = /^\d+(?:[.,]\d+)?(?:k?v|vac|vdc|m?a|k?w|hp|kva|va|hz|mm|cm|m|bar|mpa|kpa|psi|inch|p|kg|g|l|ml|mah|°c|%)?$/i;

/** Công tắc mặc định TẮT (#2791 mục 2): mở rộng nhận diện mã model sau nhãn tường minh (chỉ nhận 1/true/on). */
function batNhanDienModelMoRong() {
  return /^(1|true|on)$/i.test(String(process.env.HS_NHAN_DIEN_MODEL_MO_RONG || '').trim());
}

const DON_VI_RE_DUOI_MO_RONG = /^\d+(?:[.,]\d+)?(?:k?v|vac|vdc|m?a|k?w|hp|kva|va|k?m?g?hz|mm|cm|m|bar|mpa|kpa|psi|inch|in|p|k|kg|g|l|ml|rpm|nm|mah|ah|db|lm|ohm|mf|uf|nf|pf|°c|%)$/i;
const DON_VI_ROI_SAU_RE = /^\s*(?:k?v|vac|vdc|m?a|k?w|hp|kva|va|(?:k|m|g)?hz|mm|cm|m|bar|mpa|kpa|psi|inch|kg|g|l|ml|rpm|mah|ah|db|lm|ohm|°c|%)(?![a-z0-9])/i;
const DON_VI_DEM_ROI_SAU_RE = /^\s*(?:cái|chiếc|bộ|dây|chân|cực|độ|vòng|chiều|tầng|ngăn|cổng|lỗ|pha|kênh|mét|pcs?|sets?|units?)(?![\p{L}\p{N}])/iu;
const KICH_THUOC_TRAN_RE = /^\d+(?:[.,]\d+)?[xX×*]\d+(?:[.,]\d+)?(?:[xX×*]\d+(?:[.,]\d+)?)?(?:mm|cm|m|inch|in)?$/i;
const KICH_THUOC_CO_DON_VI_RE = /^\d+(?:[.,]\d+)?[xX×*]\d+(?:[.,]\d+)?(?:[xX×*]\d+(?:[.,]\d+)?)?(?:mm|cm|m|inch|in)$/i;
const NHAN_MODEL_MO_RONG_RE = /(?<![\p{L}\p{N}])(?:(model|mã\s+model|mã\s+hàng|mã\s+sp|mã\s+sản\s+phẩm|mã\s+hiệu|part\s*(?:number|no\.?)|p\/n|mpn|sku|ký\s+hiệu|số\s+hiệu|số\s+loại)|(type(?!\s*[-:]?\s*[abc](?![\p{L}\p{N}]))|mã(?!\s*(?:hs|hscode|hs-code|số\s*hs|số\s+thuế|thuế|biểu|vạch|cas|ean|upc|gtin|qr|pin|đơn|lượt|loại\s+hình|bưu\s+điện|vùng|quốc\s+gia|nước|kho|bill|cont|inv|tax)(?![\p{L}\p{N}]))))(?![\p{L}\p{N}])\s*[:#.]?\s*/giu;
const TU_LOAI_TIEN_TO = new Set([
  'moi', 'cu', 'loai', 'hang', 'so', 'dung', 'cho', 'bang', 'cua', 'va', 'co', 'khong', 'la',
  'phi', 'dn', 'pn', 'od', 'id', 'in', 'for', 'of', 'to', 'with', 'new', 'old', 'ac', 'dc', 'usb',
  'thep', 'nhom', 'nhua', 'inox', 'dong', 'cao', 'su', 'mau', 'chuan', 'cong', 'suat', 'dien', 'ap',
  'hscode', 'ean', 'upc', 'gtin', 'qr', 'pin', 'kho', 'bill', 'cont', 'inv', 'tax', 'input', 'output', 'max', 'min',
]);

/** Nhận diện dải số đo kỹ thuật có '-'/'/' (vd 100-240VAC, 12-24VDC, 0-16bar, 300/500V, 50/60Hz). */
function laDaiSoDo(tok) {
  const seg = String(tok || '').split(/[-/]/).filter(Boolean);
  if (seg.length < 2) return false;
  if (!seg.every((x) => DON_VI_RE_DUOI_MO_RONG.test(x) || /^\d+(?:[.,]\d+)?$/.test(x))) return false;
  return !seg.every((x) => /^\d+$/.test(x));
}

function trimDuoi(tok) {
  const s = String(tok || '');
  let end = s.length;
  while (end > 0 && '.,;:)'.includes(s[end - 1])) end -= 1;
  return end === s.length ? s : s.slice(0, end);
}

/** Kiểm tra một ứng viên đứng NGAY SAU nhãn model tường minh (#2791 mục 2, chỉ gọi khi bật HS_NHAN_DIEN_MODEL_MO_RONG). */
const CO_REN_TIEN_TO = '(?:pt|pf|ps|g|rc|rp|r|bspt|bspp|bspf|bsp|nptf|npt|npsm|npsl|nps|unef|unf|unc|uns)';
const PHAN_SO_REN = '(?:\\d+-)?\\d+\\/\\d+(?:-(?:[ab]|\\d{1,2}[a-z]{0,2})|[ab])?(?: ?(?:"|inch|in|tpi))?';
const RE_CO_REN_DON_PHAN_SO = new RegExp(`^(?:${CO_REN_TIEN_TO}(?: ?[-=] ?| )?${PHAN_SO_REN}|${PHAN_SO_REN}(?: ?-| )?${CO_REN_TIEN_TO})$`, 'i');
const RE_CO_REN_SO_UNIFIED = /^(?:#?(?:[0-9]|1[0-2])-\d{2}(?: ?- ?| )?(?:unef|unf|unc|uns)|(?:unef|unf|unc|uns)(?: ?- ?| )?#?(?:[0-9]|1[0-2])-\d{2})$/i;

function laCoRenDon(tok) {
  const s = String(tok || '');
  if (!s || s.length > 48) return false;
  if (/^m ?\d+(?:[.,]\d+)?(?: ?[x×*] ?\d+(?:[.,]\d+)?)+(?:mm|cm|l)?$/i.test(s)) return true;
  if (/^(?:pn|dn) ?\d+$/i.test(s)) return true;
  return RE_CO_REN_DON_PHAN_SO.test(s) || RE_CO_REN_SO_UNIFIED.test(s);
}

// Cỡ ren / ống nối chuẩn (PT1/4, G1/4, PT1/4/G1/4, PT1/4xG1/4, G1/4-A, R1/2, NPT1/4, BSP1/2, 10-32 UNF, M16x10mm, PN16, DN15):
// thông số kỹ thuật, không phải mã hàng / model (#2957). O(n) với độ dài chặn trên chống ReDoS.
function laCoRen(tok) {
  const raw = trimDuoi(tok).trim();
  if (!raw || raw.length > 80) return false;
  const s = raw.replace(/\s+/g, ' ');
  if (laCoRenDon(s)) return true;
  const parts = s.split(/(?: ?[~×] ?| x (?=[a-z])|x(?=[a-z])| ?\/ ?(?=[a-z])|-(?=[a-z]+ ?\d))/i).filter(Boolean);
  return parts.length >= 2 && parts.every(laCoRenDon);
}

function laMaHangSauNhan(tok, laNhanManh = true, phanSau = '') {
  const t = trimDuoi(tok);
  if (!t || !/^[A-Za-z0-9\-./×*]+$/.test(t) || !/\d/.test(t)) return false;
  // Loại cỡ ren / ống chuẩn: M16x10mm, M8x1.25, PN16, DN15, PT1/4, G1/4, NPT3/8, 1-1/2 NPT...
  if (laCoRen(t)) return false;
  const phanSauTok = trimDuoi(String(phanSau || '').slice(0, 64).trimStart().split(/[\s,;()]+/, 1)[0] || '');
  if (phanSauTok && laCoRen(`${t} ${phanSauTok}`)) return false;
  // Loại số đo kèm đơn vị (220V, 100mA, 1.5kW, 100mm, 16bar, 1080p, 4k...)
  if (DON_VI_RE_DUOI_MO_RONG.test(t)) return false;
  // Loại kích thước trần không có chữ cái, kể cả khi gắn đơn vị (32x100, 32x100mm, 100x50x2mm, 20x4)
  if (KICH_THUOC_TRAN_RE.test(t)) return false;
  // Khúc có dấu '-' hoặc '/' (vd 100-240VAC, 5VDC-2A là dải điện; 987654-01, 50520-567-01-000, CDQ2B32-50DZ là mã hàng)
  const seg = t.split(/[-/]/).filter(Boolean);
  if (seg.length >= 2) {
    if (laDaiSoDo(t)) return false;
    if (seg.every((x) => /^\d+$/.test(x))) {
      if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(t) || /^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
      const tongSo = seg.reduce((a, b) => a + b.length, 0);
      return tongSo >= 3 && tongSo <= 18 && !DON_VI_ROI_SAU_RE.test(phanSau);
    }
    return /[a-z]/i.test(t) && t.length >= 3;
  }
  // Mã thuần chữ số sau nhãn tường minh (vd "model 2848", "mã hàng 123456"), tránh số rời đứng trước đơn vị ("model 100 mm", "10 cái")
  if (/^\d+$/.test(t)) {
    return t.length >= 3 && t.length <= 12 && !DON_VI_ROI_SAU_RE.test(phanSau) && !DON_VI_DEM_ROI_SAU_RE.test(phanSau);
  }
  // Mã gồm cả chữ cái ASCII và chữ số (chấp nhận cả chữ thường như "sc32x100" và dòng M như "M250" khi đứng sau nhãn)
  if (/[a-z]/i.test(t) && /\d/.test(t)) {
    if (t.length >= 3) return true;
    return Boolean(laNhanManh) && /^[A-Za-z]\d$/.test(t);
  }
  return false;
}

function timMaHangMoRong(goc) {
  const s = String(goc || '');
  NHAN_MODEL_MO_RONG_RE.lastIndex = 0;
  let m;
  while ((m = NHAN_MODEL_MO_RONG_RE.exec(s)) !== null) {
    const laNhanManh = Boolean(m[1]);
    const laNhanMaYeu = !laNhanManh && /^mã$/iu.test((m[2] || '').trim());
    const truocNhan = s.slice(Math.max(0, m.index - 24), m.index);
    const laNguCanhKhaiMa = laNhanMaYeu && /(?:khai|áp|thuộc)\s*$/iu.test(truocNhan);
    const sau = s.slice(m.index + m[0].length);
    // (a) Hai khúc cách 1 khoảng trắng: họ chữ ngắn + khúc mã có số (vd "model SC 32x100", "type MAL 25x50", "model S7 1200")
    const haiKhuc = sau.match(/^([A-Za-z][A-Za-z0-9]{0,5})\s+([A-Za-z0-9]*\d[A-Za-z0-9\-./×*]*)(?=$|[\s,;:)])/);
    if (haiKhuc) {
      const k1 = haiKhuc[1];
      const k2 = trimDuoi(haiKhuc[2]);
      const conLai = sau.slice(haiKhuc[0].length);
      const k1LaChu = /^[A-Za-z]/.test(k1) && !TU_LOAI_TIEN_TO.has(fold(k1)) && !DON_VI_RE_DUOI_MO_RONG.test(k1);
      const k2HopLe = k2.length >= 2
        && !DON_VI_RE_DUOI_MO_RONG.test(k2)
        && !laDaiSoDo(k2)
        && !KICH_THUOC_CO_DON_VI_RE.test(k2)
        && !DON_VI_ROI_SAU_RE.test(conLai)
        && !(/^\d+(?:[.,]\d+)?$/.test(k2) && DON_VI_DEM_ROI_SAU_RE.test(conLai))
        && !laCoRen(k2)
        && !laCoRen(`${k1} ${k2}`);
      if (k1LaChu && k2HopLe) return `${k1} ${k2}`;
    }
    // (b) Một khúc liền sau nhãn (vd "model sc32x100", "type CDQ2B32-50DZ", "model 2848", "mã hàng 123456", "model M250", "ký hiệu V1")
    const motKhuc = sau.match(/^([A-Za-z0-9][A-Za-z0-9\-./×*]{1,})(?=$|[\s,;:)])/);
    if (motKhuc) {
      const tok = trimDuoi(motKhuc[1]);
      const conLai = sau.slice(motKhuc[1].length);
      if (laNguCanhKhaiMa && /^\d{4,10}$/.test(tok)) continue;
      if (laMaHangSauNhan(tok, laNhanManh, conLai)) return tok;
    }
  }
  for (const tok of s.split(/[\s,;()]+/)) if (laMaHang(tok)) return trimDuoi(tok);
  return null;
}

/** Một mã hàng có vẻ là mã sản phẩm (không phải số đo / khoảng số / ngày). */
function laMaHang(tok) {
  const t = trimDuoi(tok);
  if (t.length < 3 || !/\d/.test(t)) return false;
  if (/^m\d+$/i.test(t) || laCoRen(t)) return false; // M8, PN16, DN15, PT1/4, G1/4, M16x10mm: thông số, không phải mã (#2957)
  const seg = t.split(/[-/]/).filter(Boolean);
  if (seg.length >= 2) {
    if (seg.every((s) => DON_VI_RE_DUOI.test(s))) {
      // 100-240VAC, 5VDC-2A: dải số / thông số. Riêng "123456-1": số dài + hậu tố số → mã hàng.
      const tranSo = seg.every((s) => /^\d+$/.test(s));
      return tranSo && seg[0].length >= 5;
    }
    return /[a-z]/i.test(t);
  }
  // Một khúc: chữ + số, ≥ 4 ký tự, có chữ IN HOA (A204, STM32F103, KSA1E) và không phải số + đơn vị (220V, 1080P)
  return t.length >= 4 && /[A-Z]/.test(t) && /[0-9]/.test(t) && !DON_VI_RE_DUOI.test(t) && !/^\d+[xX×]\d+/.test(t);
}

function timMaHang(goc) {
  if (batNhanDienModelMoRong()) return timMaHangMoRong(goc);
  const s = String(goc || '');
  const m = s.match(MA_SAU_NHAN);
  if (m && laMaHang(m[1])) return trimDuoi(m[1]);
  for (const tok of s.split(/[\s,;()]+/)) if (laMaHang(tok)) return trimDuoi(tok);
  return null;
}

// ── Nguồn chữ ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Gom chữ để đọc: trường có cấu trúc + tenHang + mô tả khách + thông số + giá trị chapterSpecific. */
function nguonChu(declaration = {}, context = {}) {
  const specs = Array.isArray(declaration.thongSoKyThuat) ? declaration.thongSoKyThuat : [];
  const cs = Object.values(declaration.chapterSpecific || {}).filter((v) => v != null && String(v).trim() !== '');
  const goc = [declaration.tenHang, declaration.model, declaration.thanhPhanCauTao, declaration.congDung, declaration.quyCach,
    context.customerDescription, ...specs, ...cs].filter(Boolean).join(' • ');
  const raw = goc.toLowerCase();
  return { goc, raw, f: fold(raw) };
}

/** Đoạn chữ GỐC (giữ hoa/thường, dấu) ứng với một kết quả khớp trên chuỗi chữ thường/bỏ dấu (cùng độ dài). */
function trich(c, m) {
  const s = c.goc.length === c.f.length && c.goc.length === c.raw.length ? c.goc.substr(m.index, m[0].length) : m[0];
  return s.trim();
}

/** Như trich, nhưng kéo tới hết mệnh đề (dấu , ; . • ( hoặc tối đa 80 ký tự): "dùng cho máy cắt CNC" thay vì "dùng cho". */
/** Bộ phận khác trong cùng vế: chữ sau đó nói về bộ phận kia, không phải giá trị của nhãn đang đọc. */
const RE_BO_PHAN_KE_TIEP = /(?<![\p{L}\p{N}])(?:đế|mũ|lót|quai|dây|gọng|tròng|lưỡi|cán|vỏ|và|có)(?![\p{L}\p{N}])/iu;

/**
 * Chữ khớp chỉ là NHÃN của trường ("mũ giày", "đế", "size") thì giá trị nằm ở phần sau nhãn: "mũ giày bằng vải dệt" -> "vải dệt".
 * undefined = chữ khớp không phải nhãn, hoặc không chắc phần sau là giá trị: giữ cách đọc cũ. null = trường vật liệu có nhãn mà
 * không kèm giá trị.
 */
function giaTriSauNhan(c, m, fieldDef) {
  const laVatLieu = /Material$/.test(fieldDef.key);
  if (!laVatLieu && fieldDef.key !== 'size') return undefined; // trường khác: chữ sau nhãn hay là phần tả tiếp, không phải giá trị
  if (/\d/.test(m[0]) || c.goc.length !== c.f.length || c.goc.length !== c.raw.length) return undefined;
  const tu = (s) => fold(String(s || '').toLowerCase()).match(/[a-z0-9]+/g) || [];
  const nhan = new Set([...tu(fieldDef.labelVi), ...(laVatLieu ? ['giay', 'dep', 'kinh', 'ngoai'] : [])]);
  if (!tu(m[0]).every((w) => nhan.has(w))) return undefined;
  let sau = c.goc.slice(m.index + m[0].length, m.index + m[0].length + 80);
  const het = sau.search(/[,;•(\n]|\.(?:\s|$)/);
  if (het >= 0) sau = sau.slice(0, het);
  if (laVatLieu) {
    const keTiep = sau.search(RE_BO_PHAN_KE_TIEP);
    if (keTiep >= 0) sau = sau.slice(0, keTiep);
  }
  const noi = sau.match(/^(?:\s+\p{L}+){0,2}?\s*(?::|=|(?<!\p{L})(?:làm bằng|làm từ|bằng|là)(?!\p{L}))\s*(\S.*)$/iu);
  if (laVatLieu) {
    const v = noi ? noi[1].trim() : sau.replace(/^\s*(?:ngoài|trong|giữa|trên|kính|giày|dép)(?!\p{L})/iu, '').trim();
    return !v || /^(?:màu|không\s+rõ|chưa\s+rõ|không\s+biết)(?!\p{L})/iu.test(v) ? null : v;
  }
  if (noi) return noi[1].trim();
  const so = sau.match(/^\s*(\d.*)$/u);
  return so ? so[1].trim() : undefined;
}

function trichMenhDe(c, m) {
  const cungDoDai = c.goc.length === c.f.length && c.goc.length === c.raw.length;
  if (!cungDoDai) return m[0].trim();
  const sau = c.goc.slice(m.index);
  const het = sau.search(/[,;•(\n]|\.(?:\s|$)/);
  return sau.slice(0, het < 0 ? 80 : Math.min(het, 80)).trim();
}

const coGiaTri = (v) => v != null && String(v).trim() !== '';

/**
 * Trường `fieldDef.key` có mặt không, kèm bằng chứng.
 * @returns {{co: boolean, giaTri: string|null, nguon: 'chapterSpecific'|'cauTruc'|'chu'|null}}
 */
function phatHienTruong(fieldDef, declaration = {}, context = {}, chu = null) {
  const key = fieldDef.key;
  const dat = declaration.chapterSpecific?.[key];
  if (coGiaTri(dat)) return { co: true, giaTri: String(dat).trim(), nguon: 'chapterSpecific' };
  const bo = BO_DOC[key];
  for (const k of bo?.cauTruc || []) {
    if (coGiaTri(declaration[k]) && (!bo.hopLe || bo.hopLe(declaration[k]))) return { co: true, giaTri: String(declaration[k]).trim().slice(0, 120), nguon: 'cauTruc' };
  }
  const c = chu || nguonChu(declaration, context);
  if (key === 'phaseCount' && batGiuCongSuatVaLocDc()) {
    const bangChung = timBangChungSoPhaHoacDc(c.goc);
    if (bangChung) return { co: true, giaTri: bangChung, nguon: 'chu' };
  }
  if (bo) {
    if (bo.ma) {
      const ma = timMaHang(c.goc);
      if (ma) return { co: true, giaTri: ma, nguon: 'chu' };
    }
    const lay = (m) => (bo.mo ? trichMenhDe(c, m) : trich(c, m));
    for (const re of bo.r || []) { const m = c.raw.match(re); if (m) return { co: true, giaTri: lay(m), nguon: 'chu' }; }
    for (const re of bo.f || []) { const m = c.f.match(re); if (m) return { co: true, giaTri: lay(m), nguon: 'chu' }; }
    return { co: false, giaTri: null, nguon: null };
  }
  // Không có bộ đọc riêng: patterns của data/chapter-declaration-fields.json (có dấu → chuỗi còn dấu; ascii → chuỗi bỏ dấu).
  for (const pat of fieldDef.patterns || []) {
    try {
      const cacLan = VI_RE.test(pat) ? c.raw.matchAll(new RegExp(pat, 'giu')) : c.f.matchAll(new RegExp(fold(pat), 'gi'));
      for (const m of cacLan) {
        const sauNhan = giaTriSauNhan(c, m, fieldDef);
        if (sauNhan === null) continue; // "có đế, đế ngoài cao su": nhãn đứng trơ thì chưa có giá trị, đọc tiếp chỗ sau
        return { co: true, giaTri: sauNhan === undefined ? trich(c, m) : sauNhan, nguon: 'chu' };
      }
    } catch { /* regex hỏng → bỏ qua */ }
  }
  return { co: false, giaTri: null, nguon: null };
}

// ── Đồng nghĩa thương mại → chữ biểu thuế ──────────────────────────────────────────────────────────────────────────────
// Bảng nhỏ, có kiểm: khách gọi tên thương mại, biểu thuế gọi tên khác ("cọ vẽ" ↔ "bút lông vẽ", "LCD" ↔ "tinh thể lỏng",
// "chân pin/đầu cốt" là một loại "đầu nối"). Chỉ dùng để SO KHỚP (MISMATCH_HS, luật "Loại khác" bị trừ) — không bao giờ
// đưa vào câu khai.
const DONG_NGHIA = [
  [/(?<![\p{L}\p{N}])cọ(?![\p{L}\p{N}])/u, ['bút lông']],
  [/\blcd\b|màn hình tinh thể lỏng/u, ['tinh thể lỏng', 'màn hình']],
  [/\bled\b/u, ['điốt phát quang']],
  [/\b(?:ic|chip)\b|vi mạch/u, ['mạch tích hợp', 'mạch điện tử tích hợp']],
  [/\b(?:pcb|pcba)\b|bo mạch|bảng mạch|board mạch/u, ['mạch in']],
  [/chân pin|chân cắm|đầu cốt|\bcos\b|giắc|\bjack\b|\bterminal\b|\bconnector\b|cầu đấu/u, ['đầu nối']],
  [/\badapt(?:er|or)\b|củ sạc|bộ nguồn|nguồn (?:tổ ong|xung|adapter)/u, ['biến đổi tĩnh điện', 'bộ nguồn']],
  [/cảm biến|\bsensor\b|transmitter/u, ['dụng cụ đo', 'thiết bị đo']],
  [/(?<![\p{L}\p{N}])vòi(?![\p{L}\p{N}])/u, ['vòi', 'van']],
  [/van\s+(?:điện\s+từ|đảo\s+chiều|định\s+hướng|chia\s+khí|tiết\s+lưu|điều\s+áp|khí\s+nén)(?=[\s\S]*khí\s+nén)|van\s+truyền\s+động\s+(?:bằng\s+)?khí\s+nén/u, ['van truyền', 'van điện', 'van khí', 'truyền động', 'định hướng', 'đảo chiều', 'solenoid']],
  [/(?<![\p{L}\p{N}])(?:chạc\s*(?:chia|ba|3|nối)|tê\s+(?:nối|ren|ống|đều|thu)|cút\s+(?:nối|ren|ống|góc)|kép\s+(?:nối\s+ống|ren)|rắc\s*co|lơ\s+thu)(?![\p{L}\p{N}])/u, ['khớp nối']],
];
/** Chuỗi chữ thường còn dấu + các từ biểu thuế đồng nghĩa (chỉ để so khớp). */
function moRongDongNghia(textLower) {
  const t = String(textLower || '').toLowerCase();
  const them = [];
  for (const [re, tu] of DONG_NGHIA) if (re.test(t)) them.push(...tu);
  return them.length ? `${t} ${them.join(' ')}` : t;
}

/** Câu khai có ít nhất một thông số (số kèm đơn vị, kích thước AxB, số chân/cực) hay không. */
function coThongSoTrongChu(text) {
  return SO_DON_VI_RE.test(fold(text));
}

module.exports = { phatHienTruong, nguonChu, timMaHang, laMaHang, laMaHangSauNhan, laCoRen, batNhanDienModelMoRong, coThongSoTrongChu, moRongDongNghia, BO_DOC, fold };
