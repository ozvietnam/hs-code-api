/**
 * Trademark Watch — cảnh báo rủi ro nhãn hiệu được bảo hộ khi nhập khẩu.
 *
 * Bối cảnh pháp lý:
 *  - TT 13/2015/TT-BTC (sửa bởi TT 13/2020/TT-BTC): kiểm tra, giám sát, TẠM DỪNG
 *    làm thủ tục hải quan với hàng XNK có yêu cầu bảo vệ quyền SHTT.
 *  - Từ 1/3/2026: hải quan được CHỦ ĐỘNG dừng thông quan khi nghi vấn hàng giả,
 *    không cần chủ nhãn yêu cầu trước.
 *
 * Tập tín hiệu cao nhất là "danh sách nhãn hiệu đã đăng ký giám sát tại Tổng cục
 * Hải quan" (customsRecorded=true) — đây mới là tập gây tạm dừng thông quan thực tế.
 *
 * QUAN TRỌNG: kết quả là TƯ VẤN THAM KHẢO, không phải phán quyết hải quan.
 */
const fs = require('fs');
const path = require('path');
const { removeDiacritics } = require('./search-utils');
const shttClient = require('./shtt-client');
const congMcpClient = require('./cong-mcp-client');

/**
 * Chọn client tra SHTT (chỉ thị CEO 26/10 — mọi tuyến qua Cổng OZ, cấm nối tắt):
 * đủ env cổng (OZ_CONG_MCP_URL + OZ_CONG_MCP_KEY) ⇒ client cổng MCP; ngược lại ⇒
 * đường thẳng oz-shtt (chuyển tiếp — bỏ ở Pha 3 sau khi cổng chạy ổn); chưa cấu hình
 * gì ⇒ null (chỉ watchlist nội bộ). Đọc env MỖI LẦN gọi để lật env không restart.
 * Cả 2 client cùng interface (isEnabled/checkRisk) nên logic chấm không đổi.
 */
function pickShttClient() {
  if (congMcpClient.isEnabled()) return congMcpClient;
  if (shttClient.isEnabled()) return shttClient;
  return null;
}

const DATA_DIR = path.join(__dirname, '..', 'data');

function loadJson(file, fallback) {
  const full = path.join(DATA_DIR, file);
  if (!fs.existsSync(full)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return fallback;
  }
}

const niceHsRaw = loadJson('nice-hs-map.json', { map: {} });
const NICE_HS_MAP = niceHsRaw.map || {};

const watchRaw = loadJson('trademark-watch.json', { marks: {} });
const WATCH = watchRaw.marks || {};

const LEGAL_BASIS = [
  'TT 13/2015/TT-BTC (sửa bởi TT 13/2020/TT-BTC) — giám sát & tạm dừng thông quan hàng XNK có yêu cầu bảo vệ SHTT',
  'Hải quan được chủ động dừng thông quan khi nghi vấn hàng giả từ 1/3/2026',
];
// Chiều XUẤT KHẨU phía Trung Quốc — Hải quan TQ (GACC) thực thi SHTT trên cả hàng xuất.
const CN_LEGAL_BASIS = [
  'Regulations of the PRC on Customs Protection of IPR — GACC ghi nhận nhãn hiệu/sáng chế/bản quyền (hiệu lực 10 năm)',
  'Hải quan TQ chủ động kiểm tra & TẠM DỪNG cả hàng XUẤT KHẨU nghi vi phạm SHTT đã ghi nhận tại GACC',
  'Chủ thể quyền chỉ có 3 ngày làm việc (KHÔNG gia hạn) để yêu cầu giữ hàng — Smart Customs TQ (2024-2025) dùng AI nhận diện rủi ro',
];
const DISCLAIMER =
  'Tư vấn tham khảo, không phải phán quyết hải quan. Cần xác minh quyền sở hữu/uỷ quyền trước khi nhập khẩu.';

const LEVEL_RANK = { NONE: 0, WATCH: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

function maxLevel(a, b) {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

const CHINA_ALIASES = new Set(['cn', 'chn', 'china', 'trung quoc', 'trungquoc', 'prc', 'p r c']);
function isChinaOrigin(origin) {
  if (!origin) return false;
  const raw = String(origin);
  if (raw.includes('中国') || raw.includes('中國')) return true;
  const n = normalizeMark(raw);
  return CHINA_ALIASES.has(n) || n.includes('china') || n.includes('trung quoc');
}

function normalizeMark(text) {
  return removeDiacritics(String(text || '').toLowerCase())
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chương HS (2 số) suy ra từ danh sách nhóm Nice của 1 nhãn hiệu. */
function hsChaptersForNice(niceClasses = []) {
  const out = new Set();
  for (const cls of niceClasses) {
    for (const ch of NICE_HS_MAP[String(cls)] || []) out.add(ch);
  }
  return [...out];
}

/** Nhóm Nice có là dịch vụ (35-45) hết không → khi đó không cross-check HS được. */
function isAllServiceClasses(niceClasses = []) {
  if (!niceClasses.length) return false;
  return niceClasses.every((c) => Number(c) >= 35);
}

// Giá trị nhãn hiệu CHUNG CHUNG — không phải tên nhãn, không đem đi khớp danh sách nhãn (#725 lỗi 3).
const CUM_HIEU_CHUNG = ['khong co nhan hieu', 'khong nhan hieu', 'khong thuong hieu', 'khong co thuong hieu', 'khong nhan mac', 'khong hieu',
  'chua co nhan hieu', 'no brand', 'non brand', 'nobrand', 'nonbrand', 'unbranded', 'oem', 'odm', 'generic', 'n a'];
const HIEU_CHUNG_RE = new RegExp(`(?:^| )(?:${CUM_HIEU_CHUNG.join('|')})(?= |$)`, 'g');

// Giới hạn độ dài đầu vào CJK để xử lý tuyến tính, tránh ReDoS trên chuỗi bất thường.
const MAX_CJK_INPUT = 8192;
const CJK_RUN_RE = /[\u3400-\u9FFF]+/g;
const UNICODE_ALNUM_RE = /[\p{L}\p{N}]/u;

// Giá trị nhãn hiệu CHUNG CHUNG tiếng Trung thực tế trên 1688/Taobao/tờ khai (Giản + Phồn thể, sắp dài trước ngắn sau).
const CUM_HIEU_CHUNG_HAN = [
  '中性品牌', '中性包装', '中性包裝', '自主品牌', '自有品牌',
  '无品牌', '無品牌', '无商标', '無商標',
  '无牌', '無牌', '无标', '無標', '中性', '白牌', '其他', '其它',
  '无', '無',
];
// Nhãn trường tiếng Trung khi đứng riêng hoặc đi kèm cụm nhãn chung (vd "品牌：无品牌", "商標：無牌").
const NHAN_TRUONG_HAN = ['品牌', '商标', '商標'];
const HIEU_CHUNG_HAN_DAY_DU = [...CUM_HIEU_CHUNG_HAN, ...NHAN_TRUONG_HAN]
  .sort((a, b) => b.length - a.length);

// Tiền tố phủ định tiếng Trung đứng ngay trước bí danh (chặn dương tính giả kiểu "非华为配件", "不是小米", "无 华为").
const PHU_DINH_HAN = ['不是', '不含', '不带', '不帶', '非', '无', '無'];
const HAN_CHAR_RE = /[\u3400-\u9FFF]/;
// Tách giá trị sau nhãn trường thương hiệu tường minh trong văn bản tự do (vd "品牌：美的 电风扇", "商标:小米").
const BRAND_FIELD_HAN_RE = /(?:品牌|商标|商標)\s*[：:]\s*([^\s,，;；/()（）【】]{2,20})/g;

/** Trích và chuẩn hoá các cụm chữ Hán liên tiếp, cách nhau bằng một dấu cách. */
function extractCjkNormalized(text) {
  const raw = String(text || '').slice(0, MAX_CJK_INPUT);
  const seqs = raw.match(CJK_RUN_RE);
  return seqs ? seqs.join(' ') : '';
}

/**
 * Kiểm tra cả một cụm chữ Hán liên tiếp có hoàn toàn là giá trị nhãn chung (+ nhãn trường) hay không.
 * Dùng quy hoạch động O(n * k) để tuyệt đối không xóa rời ký tự trong tên nhãn thật ("无印良品", "大疆", "华为")
 * và không bao giờ quay lui mũ.
 */
function laCumHanChung(seg) {
  if (!seg) return true;
  const n = seg.length;
  const dp = new Uint8Array(n + 1);
  dp[0] = 1;
  for (let i = 0; i < n; i += 1) {
    if (!dp[i]) continue;
    for (const term of HIEU_CHUNG_HAN_DAY_DU) {
      if (i + term.length <= n && seg.startsWith(term, i)) {
        dp[i + term.length] = 1;
      }
    }
  }
  return dp[n] === 1;
}

/** Bỏ các cụm chữ Hán nhãn chung khỏi chuỗi, giữ nguyên các cụm tên nhãn thật. */
function boHieuChungHan(text) {
  const cjk = extractCjkNormalized(text);
  if (!cjk) return '';
  return cjk
    .split(' ')
    .filter((seg) => !laCumHanChung(seg))
    .join(' ');
}

/** Nhãn khai là giá trị chung chung (OEM, ODM, không hiệu, 无品牌, 無品牌, 中性…) — không phải tên nhãn. */
function isGenericBrand(brand) {
  const raw = String(brand || '').slice(0, MAX_CJK_INPUT);
  if (!UNICODE_ALNUM_RE.test(raw)) return true;
  const latinRest = normalizeMark(raw)
    .replace(HIEU_CHUNG_RE, ' ')
    .replace(/\b(?:nhan hieu|thuong hieu|hieu|brand|other|others|none)\b/g, ' ')
    .trim();
  if (latinRest) return false;
  const cjkRest = boHieuChungHan(raw);
  if (cjkRest) return false;
  // Giữ chữ cái/số ngoài hệ Latin & CJK (vd Kana "ソニー", Hangul "삼성") để không coi nhầm là nhãn chung.
  const otherScripts = removeDiacritics(raw).replace(/[a-zA-Z0-9\u3400-\u9FFF]+/g, ' ');
  return !UNICODE_ALNUM_RE.test(otherScripts);
}

/** Bỏ các cụm nhãn chung chung khỏi chuỗi đã chuẩn hoá (giữ ranh giới từ). */
function boHieuChung(norm) {
  return norm.replace(HIEU_CHUNG_RE, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Nhãn mà mọi token chỉ 1 ký tự sau chuẩn hoá ("M&C" → "m c", "P&G" → "p g", "H.A" → "h a"): khớp theo chuẩn hoá thì
 * gặp ở mọi chỗ có "m c" (cuối "OEM" + đầu "chất…": lỗi 3). Loại nhãn này chỉ khớp DẠNG GỐC có ký tự nối (& . -).
 */
function laNhanKyTuDon(markNorm) {
  return markNorm.split(' ').every((t) => t.length <= 1);
}
function khopDangGoc(key, text) {
  const goc = removeDiacritics(String(text || '').toLowerCase());
  const k = removeDiacritics(String(key || '').toLowerCase()).replace(/\s+/g, '');
  if (!/[^a-z0-9]/.test(k)) return false; // không có ký tự nối để bám
  const mau = k.split('').map((ch) => (/[a-z0-9]/.test(ch) ? ch : `\\s*\\${ch}\\s*`)).join('');
  return new RegExp(`(?:^|[^a-z0-9])${mau}(?:[^a-z0-9]|$)`).test(goc);
}

const MATCH_PRIORITY = { exact: 3, phrase: 2, token: 1 };

function pickBetterMatch(cur, next) {
  if (!next) return cur;
  if (!cur) return next;
  return (MATCH_PRIORITY[next] || 0) > (MATCH_PRIORITY[cur] || 0) ? next : cur;
}

function khopUngVienLatin(rawKey, candidateNorm, norm, tokens, coRanh, text) {
  if (!norm || !candidateNorm) return null;
  if (laNhanKyTuDon(candidateNorm)) {
    return khopDangGoc(rawKey, text) ? (norm === candidateNorm ? 'exact' : 'phrase') : null;
  }
  if (norm === candidateNorm) return 'exact';
  if (candidateNorm.includes(' ')) {
    // nhãn nhiều từ: yêu cầu xuất hiện nguyên cụm, đúng ranh giới từ
    return coRanh.includes(` ${candidateNorm} `) ? 'phrase' : null;
  }
  // nhãn 1 từ: khớp nguyên token (tránh substring nhiễu)
  return tokens.has(candidateNorm) ? 'token' : null;
}

/**
 * Kiểm tra một bí danh chữ Hán (>= 2 ký tự Hán) có xuất hiện ít nhất 1 lần KHÔNG bị phủ định
 * ("非华为配件", "不是小米", "不含...", "不带...", "无 华为", '无"华为"', '无【华为】') trong chuỗi gốc hay không.
 * Khi `requireLeftNonHan=true` (bí danh 2 chữ Hán trong văn bản tự do), yêu cầu bên trái không phải chữ Hán.
 */
function coXuatHienHanKhongPhuDinh(rawText, zhAlias, { requireLeftNonHan = false } = {}) {
  let pos = 0;
  while (pos < rawText.length) {
    const idx = rawText.indexOf(zhAlias, pos);
    if (idx === -1) return false;
    if (requireLeftNonHan && idx > 0 && HAN_CHAR_RE.test(rawText[idx - 1])) {
      pos = idx + zhAlias.length;
      continue;
    }
    // Chỉ bỏ khoảng trắng và dấu mở ngoặc/trích dẫn ngay sát bí danh; giữ nguyên dấu phân tách mệnh đề (, ; / ).
    const truoc = rawText
      .slice(Math.max(0, idx - 6), idx)
      .replace(/[\s"'“”‘’「『【(（]+$/u, '');
    const biPhuDinh = PHU_DINH_HAN.some((neg) => truoc.endsWith(neg));
    if (!biPhuDinh) return true;
    pos = idx + zhAlias.length;
  }
  return false;
}

function getZhCandidates(entry, { includeBrandOnly = false } = {}) {
  const out = [];
  if (Array.isArray(entry.zhAliases)) out.push(...entry.zhAliases);
  if (includeBrandOnly && Array.isArray(entry.zhBrandOnly)) out.push(...entry.zhBrandOnly);
  return out;
}

function khopZhAliases(entry, cjkClean, rawText, norm, mode) {
  if (!cjkClean) return null;
  const isBrandMode = mode === 'brand';
  const list = getZhCandidates(entry, { includeBrandOnly: isBrandMode });
  if (!list.length) return null;
  const cjkCompact = cjkClean.replace(/\s+/g, '');
  let best = null;
  for (const rawAlias of list) {
    const zh = extractCjkNormalized(rawAlias).replace(/\s+/g, '');
    if (zh.length < 2) continue;
    const requireLeftNonHan = !isBrandMode && zh.length === 2;
    if (!coXuatHienHanKhongPhuDinh(rawText, zh, { requireLeftNonHan })) continue;
    // Chỉ gắn 'exact' khi toàn bộ chuỗi sau lọc nhãn chung khớp đúng bí danh (không còn phần Latin khác như "Router 5G").
    const mt = !norm && cjkCompact === zh ? 'exact' : 'token';
    best = pickBetterMatch(best, mt);
    if (best === 'exact') break;
  }
  return best;
}

/**
 * Tìm các nhãn hiệu trong watchlist khớp với 1 đoạn text (brand/tên hàng).
 * - `mode: 'text'` (mặc định): văn bản tự do — chỉ đối sánh `zhAliases` (bí danh 2 chữ Hán đòi ranh giới trái không phải chữ Hán),
 *   KHÔNG đối sánh `zhBrandOnly` để chặn dương tính giả ("精美的", "小米碾米机", "苹果汁"...); riêng giá trị ngay sau nhãn trường
 *   tường minh ("品牌：...", "商标:...") vẫn được đối sánh theo `mode: 'brand'`.
 * - `mode: 'brand'`: ô nhãn hiệu riêng — đối sánh cả `zhAliases` lẫn `zhBrandOnly`.
 * @param {string} text
 * @param {object} [opts] { mode?: 'text' | 'brand' }
 * @returns {Array} danh sách entry watchlist kèm matchType.
 */
function findMarks(text, { mode = 'text' } = {}) {
  const raw = String(text || '').slice(0, MAX_CJK_INPUT);
  const norm = boHieuChung(normalizeMark(raw));
  const cjkClean = boHieuChungHan(raw);
  if (!norm && !cjkClean) return [];
  const tokens = norm ? new Set(norm.split(' ').filter((w) => w.length >= 2)) : new Set();
  const coRanh = norm ? ` ${norm} ` : '';
  const hitMap = new Map();

  for (const [key, entry] of Object.entries(WATCH)) {
    const markNorm = entry.normalized || normalizeMark(key);
    let matchType = null;

    if (norm) {
      if (markNorm) {
        matchType = pickBetterMatch(matchType, khopUngVienLatin(key, markNorm, norm, tokens, coRanh, raw));
      }
      if (matchType !== 'exact' && Array.isArray(entry.aliases)) {
        for (const alias of entry.aliases) {
          const aliasNorm = normalizeMark(alias);
          if (!aliasNorm) continue;
          matchType = pickBetterMatch(matchType, khopUngVienLatin(alias, aliasNorm, norm, tokens, coRanh, raw));
          if (matchType === 'exact') break;
        }
      }
    }

    if (!matchType && cjkClean) {
      matchType = khopZhAliases(entry, cjkClean, raw, norm, mode);
    }

    if (matchType) hitMap.set(key, { key, matchType, ...entry });
  }

  // Trong văn bản tự do, nếu có nhãn trường thương hiệu tường minh ("品牌：美的 电风扇", "商标:小米")
  // thì tách riêng phần giá trị sau dấu hai chấm để đối sánh thêm ở mode 'brand' (vẫn kiểm phủ định).
  if (mode !== 'brand' && raw) {
    BRAND_FIELD_HAN_RE.lastIndex = 0;
    const wholeCjkCompact = cjkClean.replace(/\s+/g, '');
    let m;
    while ((m = BRAND_FIELD_HAN_RE.exec(raw)) !== null) {
      const val = m[1];
      if (!val || isGenericBrand(val)) continue;
      const valCjkCompact = boHieuChungHan(val).replace(/\s+/g, '');
      const wholeEqualsVal = !norm && wholeCjkCompact === valCjkCompact;
      for (const h of findMarks(val, { mode: 'brand' })) {
        const effType = h.matchType === 'exact' && !wholeEqualsVal ? 'token' : h.matchType;
        const prev = hitMap.get(h.key);
        if (!prev) {
          hitMap.set(h.key, { ...h, matchType: effType });
        } else {
          const better = pickBetterMatch(prev.matchType, effType);
          if (better !== prev.matchType) hitMap.set(h.key, { ...prev, matchType: better });
        }
      }
    }
  }

  return [...hitMap.values()];
}

/** Gộp nhóm Nice — ingest không được ghi đè (ca Kamoer: [7,9,11] bị thay bằng [35]). */
function mergeNiceClasses(...lists) {
  const out = new Set();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const c of list) {
      const n = Number(c);
      if (Number.isInteger(n) && n >= 1 && n <= 45) out.add(n);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Nhóm hàng hoá (1–34) dùng để cross-check chương HS. */
function goodsClassesOf(entry = {}) {
  const fromGoods = mergeNiceClasses(entry.goodsNiceClasses);
  if (fromGoods.length) return fromGoods;
  return mergeNiceClasses(entry.niceClasses).filter((c) => c < 35);
}

/** Tính mức rủi ro cho 1 entry đã khớp, có cross-check chương HS (nếu có hsCode). */
function scoreMark(entry, hsCode) {
  const chapter = hsCode
    ? String(parseInt(String(hsCode).replace(/\D/g, '').slice(0, 2), 10)).padStart(2, '0')
    : null;

  const goodsClasses = goodsClassesOf(entry);
  const chapterSet = new Set(hsChaptersForNice(goodsClasses));
  if (Array.isArray(entry.hsChapters)) {
    // Hợp nhất thêm chương HS đặc thù đã khai báo sẵn (vd lốp xe Nice 12 → chương 40, hoặc Kamoer class 35 → ch.84)
    for (const ch of entry.hsChapters) chapterSet.add(ch);
  }
  const registeredChapters = [...chapterSet];

  // classMatch: true = cùng nhóm hàng; false = khác nhóm; null = không xác định được
  let classMatch = null;
  if (chapter && registeredChapters.length) {
    classMatch = registeredChapters.includes(chapter);
  }

  const verified = entry.verified === true;
  const status = String(entry.status || 'UNKNOWN').toUpperCase();
  const customsRecorded = entry.customsRecorded === true;

  let level;
  if (customsRecorded && verified) {
    level = 'CRITICAL';
  } else if (customsRecorded) {
    level = 'HIGH';
  } else if (verified && status === 'REGISTERED') {
    level = 'HIGH';
  } else if (status === 'REGISTERED') {
    level = 'MEDIUM';
  } else if (status === 'PENDING') {
    level = 'WATCH';
  } else if (status === 'EXPIRED') {
    level = 'WATCH';
  } else {
    // UNKNOWN / dữ liệu seed chưa xác minh
    level = 'WATCH';
  }

  // Khác nhóm hàng đăng ký → hạ 1 bậc (nhưng không xoá hẳn, vì nhãn có thể đăng ký
  // thêm nhóm khác mà watchlist chưa có).
  if (classMatch === false) {
    const ranks = Object.keys(LEVEL_RANK);
    const cur = LEVEL_RANK[level];
    const downgraded = ranks.find((k) => LEVEL_RANK[k] === Math.max(1, cur - 1)) || 'WATCH';
    level = downgraded;
  }

  return { level, classMatch, chapter, registeredChapters, verified, status, customsRecorded };
}

function recommendationsFor(scored, entry) {
  const recs = [];
  if (scored.customsRecorded) {
    recs.push(
      'Nhãn hiệu nằm trong danh sách giám sát hải quan → lô hàng có thể bị TẠM DỪNG thông quan để xác minh. Chuẩn bị sẵn chứng từ.'
    );
  }
  recs.push('Kiểm tra: doanh nghiệp nhập khẩu có phải chủ sở hữu nhãn hiệu hoặc có hợp đồng phân phối/uỷ quyền hợp lệ không?');
  recs.push('Chuẩn bị chứng từ chứng minh hàng chính hãng (invoice, CO, hợp đồng từ nhà sản xuất/uỷ quyền).');
  recs.push('KHAI BÁO nhãn hiệu đầy đủ trên tờ khai hải quan — không bỏ trống ô nhãn hiệu.');
  if (scored.status === 'PENDING') {
    recs.push('Nhãn đang trong quá trình xử lý đơn (chưa cấp) — theo dõi trạng thái trước thời điểm nhập.');
  }
  if (!scored.verified) {
    recs.push('Dữ liệu nhãn hiệu này CHƯA xác minh (seed) — tra cứu lại tại iplib.noip.gov.vn / WIPO Global Brand Database trước khi quyết định.');
  }
  return recs;
}

/**
 * Rủi ro phía XUẤT KHẨU Trung Quốc (GACC). Chỉ áp dụng khi origin là Trung Quốc.
 * @returns {object|null} null nếu origin không phải TQ.
 */
function scoreCnExport(entry, origin) {
  if (!isChinaOrigin(origin)) return null;
  const cn = entry.cn || {};
  const gaccRecorded = cn.gaccRecorded === true;
  const verified = cn.verified === true;

  let level;
  if (gaccRecorded && verified) level = 'CRITICAL';
  else if (gaccRecorded) level = 'HIGH';
  else level = 'WATCH'; // hàng từ TQ + nhãn trong watchlist nhưng chưa rõ GACC → vẫn cảnh giác

  return {
    level,
    gaccRecorded,
    recordNo: cn.recordNo || null,
    ipTypes: Array.isArray(cn.ipTypes) ? cn.ipTypes : [],
    verified,
    source: cn.source || 'seed',
  };
}

function recommendationsForCn(cnScored) {
  const recs = [];
  if (cnScored.gaccRecorded) {
    recs.push(
      'Hàng XUẤT từ TQ: nhãn đã ghi nhận tại Hải quan TQ (GACC) → lô có thể bị TẠM DỪNG ngay tại cửa khẩu XUẤT, trước khi về VN.'
    );
  } else {
    recs.push('Hàng từ TQ + nhãn trong watchlist: Smart Customs TQ có thể soi xét — xác minh quyền nhãn ở phía cung cấp trước khi book tàu.');
  }
  recs.push('Yêu cầu nhà cung cấp TQ xuất trình uỷ quyền/hợp đồng từ chủ nhãn hiệu; xác nhận hàng chính hãng TRƯỚC khi xuất.');
  recs.push('Lưu ý cửa sổ 3 ngày làm việc phía TQ (không gia hạn) — phản ứng chậm dễ mất hàng.');
  if (!cnScored.verified) {
    recs.push('Trạng thái GACC của nhãn này CHƯA xác minh (seed) — đối chiếu danh sách ghi nhận GACC trước khi quyết định.');
  }
  return recs;
}

/**
 * Cảnh báo rủi ro nhãn hiệu cho 1 lô hàng (đa pháp tài: VN nhập + CN xuất).
 * @param {object} opts
 * @param {string} [opts.brand] nhãn hiệu khai báo (đáng tin nhất)
 * @param {string} [opts.text] tên hàng / mô tả để quét thêm nhãn ẩn
 * @param {string} [opts.hsCode] mã HS để cross-check nhóm hàng
 * @param {string} [opts.origin] xuất xứ (vd "China"/"CN"/"Trung Quốc") → bật trục rủi ro xuất khẩu TQ
 * @returns {object} object cảnh báo, hoặc {matched:false} nếu không có rủi ro
 */
function checkTrademarkRisk({ brand, text, hsCode, origin } = {}) {
  // Tách riêng đường quét ô nhãn hiệu (mode 'brand': gồm cả zhBrandOnly) và văn bản mô tả tự do (mode 'text': chỉ zhAliases).
  // Nhãn khai chung chung (OEM, không hiệu, 无品牌, 中性…) không đem đi khớp (#725 lỗi 3, #141).
  const brandHits = brand && !isGenericBrand(brand) ? findMarks(brand, { mode: 'brand' }) : [];
  const textHits = text ? findMarks(text, { mode: 'text' }) : [];
  const hitMap = new Map();
  for (const h of brandHits) hitMap.set(h.key, h);
  for (const h of textHits) {
    const prev = hitMap.get(h.key);
    if (!prev) {
      hitMap.set(h.key, h);
    } else {
      const better = pickBetterMatch(prev.matchType, h.matchType);
      if (better !== prev.matchType) hitMap.set(h.key, { ...prev, matchType: better });
    }
  }
  const hits = [...hitMap.values()];

  if (!hits.length) {
    return { matched: false };
  }

  const fromChina = isChinaOrigin(origin);

  const matches = hits
    .map((entry) => {
      const scored = scoreMark(entry, hsCode);
      const cnScored = scoreCnExport(entry, origin);
      const recommendations = recommendationsFor(scored, entry);
      if (cnScored) recommendations.push(...recommendationsForCn(cnScored));
      const combinedLevel = cnScored ? maxLevel(scored.level, cnScored.level) : scored.level;
      return {
        mark: entry.key,
        matchType: entry.matchType,
        owner: entry.owner || null,
        appNo: entry.appNo || null,
        regNo: entry.regNo || null,
        niceClasses: entry.niceClasses || [],
        status: scored.status,
        customsRecorded: scored.customsRecorded,
        verified: scored.verified,
        source: entry.source || 'unknown',
        riskLevel: combinedLevel,
        vnImportRisk: {
          level: scored.level,
          customsRecorded: scored.customsRecorded,
          classMatch: scored.classMatch,
        },
        cnExportRisk: cnScored,
        classMatch: scored.classMatch,
        registeredChapters: scored.registeredChapters,
        recommendations,
      };
    })
    .sort((a, b) => LEVEL_RANK[b.riskLevel] - LEVEL_RANK[a.riskLevel]);

  const top = matches[0];
  const messageBits = [`Phát hiện nhãn hiệu "${top.mark}" có thể được bảo hộ`];
  if (top.customsRecorded) messageBits.push('(đã đăng ký giám sát tại hải quan VN — rủi ro tạm dừng thông quan)');
  else if (top.classMatch === false) messageBits.push('(nhưng khác nhóm hàng đăng ký — rủi ro thấp hơn)');
  if (top.cnExportRisk && LEVEL_RANK[top.cnExportRisk.level] >= LEVEL_RANK.HIGH) {
    messageBits.push('+ RỦI RO TẠM DỪNG tại cửa khẩu XUẤT Trung Quốc (GACC)');
  } else if (top.cnExportRisk) {
    messageBits.push('+ lưu ý soi xét phía xuất khẩu Trung Quốc');
  }

  return {
    matched: true,
    riskLevel: top.riskLevel,
    origin: origin || null,
    fromChina,
    summary: messageBits.join(' '),
    matches,
    legalBasis: fromChina ? [...LEGAL_BASIS, ...CN_LEGAL_BASIS] : LEGAL_BASIS,
    disclaimer: DISCLAIMER,
  };
}

/** Tra cứu watchlist theo từ khoá (cho endpoint /api/trademark). */
function searchWatchlist(query, { hsCode, origin } = {}) {
  const hits = findMarks(query, { mode: 'brand' });
  // Cũng cho phép tra theo prefix/substring rộng hơn khi gõ tay (cả Latin, aliases, zhAliases lẫn zhBrandOnly)
  const raw = String(query || '').slice(0, MAX_CJK_INPUT);
  const norm = normalizeMark(raw);
  const cjkSegments = boHieuChungHan(raw).split(' ').filter(Boolean);
  const cjkClean = cjkSegments.join('');
  // Chặn lọt phủ định (vd "无 华为", '无"华为"', '无【华为】', "非华为") trước khi cho khớp partial CJK.
  const cjkQueryKhongPhuDinh = cjkClean.length >= 2
    && (cjkSegments.length === 1
      ? coXuatHienHanKhongPhuDinh(raw, cjkClean)
      : cjkSegments.every((seg) => coXuatHienHanKhongPhuDinh(raw, seg)));
  if ((norm && norm.length >= 2) || cjkClean.length >= 2) {
    for (const [key, entry] of Object.entries(WATCH)) {
      if (hits.some((h) => h.key === key)) continue;
      let matchedPartial = false;
      if (norm && norm.length >= 2) {
        const markNorm = entry.normalized || normalizeMark(key);
        if (markNorm && (markNorm.includes(norm) || norm.includes(markNorm))) {
          matchedPartial = true;
        } else if (Array.isArray(entry.aliases)) {
          matchedPartial = entry.aliases.some((a) => {
            const an = normalizeMark(a);
            return an.length >= 2 && (an.includes(norm) || norm.includes(an));
          });
        }
      }
      if (!matchedPartial && cjkClean.length >= 2) {
        const zhList = getZhCandidates(entry, { includeBrandOnly: true });
        matchedPartial = zhList.some((a) => {
          const zh = extractCjkNormalized(a).replace(/\s+/g, '');
          if (zh.length < 2) return false;
          if (zh.includes(cjkClean)) return cjkQueryKhongPhuDinh;
          return cjkClean.includes(zh) && coXuatHienHanKhongPhuDinh(raw, zh);
        });
      }
      if (matchedPartial) {
        hits.push({ key, matchType: 'partial', ...entry });
      }
    }
  }

  return hits
    .map((entry) => {
      const scored = scoreMark(entry, hsCode);
      const cnScored = scoreCnExport(entry, origin);
      return {
        mark: entry.key,
        matchType: entry.matchType,
        owner: entry.owner || null,
        appNo: entry.appNo || null,
        regNo: entry.regNo || null,
        niceClasses: entry.niceClasses || [],
        registeredChapters: scored.registeredChapters,
        status: scored.status,
        customsRecorded: scored.customsRecorded,
        cnExportRisk: cnScored,
        verified: scored.verified,
        source: entry.source || 'unknown',
        riskLevel: cnScored ? maxLevel(scored.level, cnScored.level) : scored.level,
        classMatch: scored.classMatch,
      };
    })
    .sort((a, b) => LEVEL_RANK[b.riskLevel] - LEVEL_RANK[a.riskLevel]);
}

function watchlistStats() {
  const marks = Object.values(WATCH);
  return {
    total: marks.length,
    customsRecorded: marks.filter((m) => m.customsRecorded === true).length,
    gaccRecorded: marks.filter((m) => m.cn && m.cn.gaccRecorded === true).length,
    verified: marks.filter((m) => m.verified === true).length,
    bySource: marks.reduce((acc, m) => {
      const s = m.source || 'unknown';
      acc[s] = (acc[s] || 0) + 1;
      return acc;
    }, {}),
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Tầng LÀM GIÀU bằng API oz-shtt (kho nhãn VN đầy đủ + đèn tín hiệu ADR-0010).
// Giữ NGUYÊN hình dạng kết quả nội bộ để các chỗ gọi cũ không phải đổi; chỉ thêm
// vài trường mới (level, scope, source…). Khi oz-shtt chưa cấu hình/không trả lời
// → tự rơi về watchlist nội bộ (hành vi y như trước) nên không bao giờ hỏng tra HS.
// ───────────────────────────────────────────────────────────────────────────

// Đèn oz-shtt (RED/YELLOW/GREEN/UNKNOWN) → thang mức nội bộ (NONE…CRITICAL).
// v1 oz-shtt trần ở VÀNG; ĐỎ chỉ khi có đăng ký giám sát hải quan (chưa có nguồn).
const SHTT_LEVEL_TO_INTERNAL = { RED: 'CRITICAL', YELLOW: 'MEDIUM', GREEN: 'NONE', UNKNOWN: 'NONE' };
const SHTT_LEVEL_EMOJI = { RED: '🔴', YELLOW: '🟡', GREEN: '🟢', UNKNOWN: '⚪' };

/** Số nhãn VN kho oz-shtt đã tải / kỳ vọng → câu nói độ phủ khi ra đèn XANH. */
function coverageNote(scope) {
  const cov = scope && scope.coverage;
  if (!cov || !cov.vnExpected) return null;
  const pct = Math.round((Number(cov.vnCrawled || 0) / Number(cov.vnExpected)) * 100);
  return `Kho nhãn VN mới tải ${Number(cov.vnCrawled || 0).toLocaleString('vi-VN')}/${Number(
    cov.vnExpected
  ).toLocaleString('vi-VN')} (~${pct}%) — đèn XANH chỉ chắc khi đã tải gần đủ.`;
}

/** Chuyển CheckResult thô của oz-shtt về hình dạng kết quả nội bộ (checkTrademarkRisk). */
function mapShttResult(res, { origin } = {}) {
  const level = res.level;
  const riskLevel = SHTT_LEVEL_TO_INTERNAL[level] || 'NONE';
  const matched = level === 'RED' || level === 'YELLOW';
  const reasons = Array.isArray(res.reasons) ? res.reasons : [];
  const evidence = Array.isArray(res.evidence) ? res.evidence : [];
  const suggestions = Array.isArray(res.suggestions) ? res.suggestions : [];
  const fromChina = isChinaOrigin(origin);

  // Dựng matches[] từ evidence để giữ nguyên hợp đồng (matches[0].recommendations…).
  const matches = evidence.map((e) => ({
    mark: e.text || e.owner || e.appNo || e.regNo || '(nhãn)',
    matchType:
      typeof e.similarity === 'number'
        ? e.similarity >= 0.72
          ? 'exact'
          : e.similarity >= 0.5
          ? 'phrase'
          : 'partial'
        : 'phrase',
    owner: e.owner || null,
    appNo: e.appNo || null,
    regNo: e.regNo || null,
    recordNo: e.recordNo || null,
    niceClasses: Array.isArray(e.classes) ? e.classes.map((c) => Number(c)).filter(Number.isFinite) : [],
    status: e.status || null,
    similarity: typeof e.similarity === 'number' ? e.similarity : null,
    jurisdiction: e.jurisdiction || null,
    imageUrl: e.imageUrl || null,
    source: e.source || 'oz-shtt',
    sourceUrl: e.sourceUrl || null,
    riskLevel,
    recommendations: suggestions,
  }));

  const emoji = SHTT_LEVEL_EMOJI[level] || '';
  const summary =
    (reasons.length ? reasons.join(' ') : `Đèn ${emoji} ${level} — tra kho nhãn OZ SHTT.`).trim();

  return {
    matched,
    riskLevel,
    level, // đèn thô RED/YELLOW/GREEN/UNKNOWN
    source: 'oz-shtt',
    origin: origin || null,
    fromChina,
    summary: emoji ? `${emoji} ${summary}` : summary,
    matches,
    reasons,
    evidence,
    suggestions,
    scope: res.scope || null,
    coverageNote: coverageNote(res.scope),
    legalBasis: fromChina ? [...LEGAL_BASIS, ...CN_LEGAL_BASIS] : LEGAL_BASIS,
    disclaimer: res.disclaimer || DISCLAIMER,
  };
}

/**
 * Chấm rủi ro nhãn hiệu CÓ làm giàu bằng API oz-shtt. Hình dạng trả về tương thích
 * ngược với {@link checkTrademarkRisk} (các chỗ gọi cũ dùng được ngay); chỉ KHÁC là
 * hàm BẤT ĐỒNG BỘ (phải await) vì có gọi mạng.
 *
 * Quy tắc:
 *  - Luôn chấm watchlist nội bộ trước (đồng bộ, trong bộ nhớ) — giữ nguyên khả năng
 *    bắt nhãn ẩn trong tên hàng và các nhãn đã đăng ký giám sát hải quan (seed).
 *  - Nếu oz-shtt bật + có tên nhãn + mã HS đủ 8 số → gọi API, map về hình dạng nội bộ.
 *  - Chọn bên RỦI RO CAO HƠN (không bỏ sót cú đánh mạnh của watchlist); khi bằng/không
 *    khớp thì ưu tiên kết quả oz-shtt (phủ rộng hơn) và đính kèm bên kia để minh bạch.
 *  - oz-shtt im lặng/chưa cấu hình/lỗi → trả nguyên kết quả watchlist (y như trước).
 *
 * @param {object} opts {brand, text, hsCode, origin, importer, seller, depth}
 * @param {object} [deps] tiêm phụ thuộc cho test ({ fetchFn, timeoutMs, client })
 * @returns {Promise<object>}
 */
async function checkTrademarkRiskEnriched(opts = {}, deps = {}) {
  const local = checkTrademarkRisk(opts); // đồng bộ, không bao giờ ném
  // Nhãn chung chung (OEM, không hiệu…) không gửi đi tra kho nhãn: không có tên nhãn để tra (#725 lỗi 3).
  if (isGenericBrand(opts.brand)) return local;

  // deps.client (test) > Cổng OZ MCP (CEO 26/10) > đường thẳng oz-shtt (chuyển tiếp).
  const client = deps.client || pickShttClient();
  if (!client) return local; // chưa cấu hình nhà tra nào → chỉ watchlist nội bộ, giữ hành vi cũ

  let res = null;
  try {
    res = await client.checkRisk(
      {
        brand: opts.brand,
        hsCode: opts.hsCode,
        origin: opts.origin,
        importer: opts.importer,
        seller: opts.seller,
        depth: opts.depth,
      },
      { fetchFn: deps.fetchFn, timeoutMs: deps.timeoutMs }
    );
  } catch {
    res = null; // phòng xa — client đã tự nuốt lỗi
  }

  if (!res) return local; // không gọi được (thiếu nhãn/mã HS, hoặc im lặng) → fallback watchlist

  const api = mapShttResult(res, { origin: opts.origin });
  const localRank = local.matched ? LEVEL_RANK[local.riskLevel] || 0 : 0;
  const apiRank = api.matched ? LEVEL_RANK[api.riskLevel] || 0 : 0;

  // Watchlist nội bộ cảnh báo mạnh hơn (vd nhãn đã đăng ký giám sát hải quan mà kho
  // công khai oz-shtt chưa có) → giữ cảnh báo đó, kèm phần tra oz-shtt để minh bạch.
  if (localRank > apiRank) {
    return { ...local, shtt: api, scope: api.scope, coverageNote: api.coverageNote };
  }
  // oz-shtt dẫn: đính kèm watchlist nếu nó cũng khớp (cho đầy đủ bằng chứng).
  return { ...api, ...(local.matched ? { watchlist: local } : {}) };
}

module.exports = {
  pickShttClient,
  checkTrademarkRisk,
  checkTrademarkRiskEnriched,
  mapShttResult,
  searchWatchlist,
  watchlistStats,
  findMarks,
  normalizeMark,
  extractCjkNormalized,
  isGenericBrand,
  isChinaOrigin,
  scoreMark,
  scoreCnExport,
  hsChaptersForNice,
  mergeNiceClasses,
  goodsClassesOf,
  isAllServiceClasses,
  LEGAL_BASIS,
  CN_LEGAL_BASIS,
  DISCLAIMER,
};
