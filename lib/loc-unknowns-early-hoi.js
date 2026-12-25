// lib/loc-unknowns-early-hoi.js — Bộ lọc tất định cho r1.verify.unknowns (#3221 mục 3a): điều vòng 1 khai "chưa rõ" mà mô tả
// đã trả lời thì không tính là còn thiếu khi chốt dòng 8 số (chotDong8 / nâng NEED_FACTS → REVIEW trong lib/engine-loop.js).
//
// Nguyên tắc:
//  - CHỈ đọc văn bản CÓ CĂN CỨ (groundedText = groundingSourceOf(raw) + imageTexts + evidence đạt verifyQuote).
//    Không dùng phỏng đoán chưa kiểm chứng của LLM vòng 1.
//  - Không viết luật theo từng mặt hàng hay mã HS cụ thể (phần bo mạch/8534 tách sang #3222).
//  - Không dùng coCumPhanBiet; không bỏ câu hỏi nhiều vế khi mới trả lời được một phần.
//  - Mọi nhánh lọc (kể cả gộp chung / làm mát / máy đích 2(b)) đều đi qua tachCacVe: CHỈ bỏ khi TẤT CẢ các vế đều đạt.
//  - Mọi bằng chứng DA_CO_TRONG_MO_TA / DA_CO_MAY_DICH_2B bắt buộc là chuỗi con nguyên văn của groundedText.
//  - Thuần tất định, 0 LLM, 0 mạng, không đọc tệp kho trực tiếp (tránh trôi đồ thị dau-noi.json).

const nz = (s) => String(s || '').replace(/\D/g, '');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

let _tv = null;
const TV = () => (_tv ||= require('./tu-vung.js'));

const STOP_CHUC_NANG = new Set([
  'của', 'cho', 'và', 'các', 'loại', 'dùng', 'trong', 'bằng', 'để', 'với',
  'hoặc', 'hay', 'khác', 'thiết', 'bị', 'máy', 'sản', 'phẩm', 'hàng', 'hóa', 'hoá',
]);

const STOP_CHUNG_MAY = new Set([
  ...STOP_CHUC_NANG,
  'kể', 'cả', 'có', 'không', 'trên', 'dưới', 'từ', 'theo', 'phần', 'nguyên', 'lý',
  'tự', 'động', 'hoàn', 'toàn', 'một', 'bán', 'thủ', 'công', 'tay', 'xách', 'cố',
  'định', 'nghiệp', 'gia', 'đình', 'dụng', 'điện', 'tử', 'kim', 'vật', 'liệu',
  'khả', 'năng', 'nhóm', 'phân', 'được', 'làm', 'tạo', 'nên', 'chất', 'những',
  'mà', 'thể', 'vì', 'này', 'đó', 'như', 'nào', 'chiều', 'xoay', 'kiểu', 'hệ',
  'thống', 'chuyên', 'riêng', 'mới', 'cũ', 'nhập', 'khẩu', 'bộ', 'linh', 'kiện',
]);

const RE_KICH_THUOC = /(?:M\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?(?:\s*[x×*]\s*\d+(?:\.\d+)?)?\s*(?:mm|cm|m)?|\d+(?:[.,]\d+)?\s*[*x×]\s*\d+(?:[.,]\d+)?(?:\s*[*x×]\s*\d+(?:[.,]\d+)?)?\s*(?:mm|cm|m)?|[Øø]\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|m)?|\d+(?:[.,]\d+)?\s*(?:mm|cm|inch|")\b)/iu;
const RE_TINH_TRANG = /(?<![\p{L}\d])(?:mới\s*100|mới\s+nguyên\s+hộp|hàng\s+mới|brand\s+new|đã\s+qua\s+sử\s+dụng|hàng\s+cũ)(?![\p{L}\d])/iu;
const RE_NHAN_HIEU = /(?<![\p{L}\d])(?:hiệu|nhãn\s+hiệu|thương\s+hiệu|brand)\s*[:：]?\s*([A-Za-z0-9][\w.-]{1,30})/iu;
const RE_CONG_SUAT = /(?<![\p{L}\d])(\d+(?:[.,]\d+)?\s*(?:w|kw|mw|hp|va|kva))(?![\p{L}\d])/iu;
const RE_DIEN_AP = /(?<![\p{L}\d])(\d+(?:[.,]\d+)?\s*(?:v|kv|mv|vdc|vac))(?![\p{L}\d])/iu;
const RE_DONG_DIEN_LOAI = /(?<![\p{L}\d])(?:1\s*chiều|một\s+chiều|dc|xoay\s+chiều|ac)(?![\p{L}\d])/iu;
const RE_NHAP_RIENG = /(?<![\p{L}\d])(?:nhập\s+khẩu\s+riêng\s+rẽ|nhập\s+riêng\s+rẽ|nhập\s+riêng)(?![\p{L}\d])/iu;
const RE_CHUNG_DUNG_CHUYEN = /(?<![\p{L}\d])(?:chuyên\s+dùng|chuyên\s+dụng|dùng\s+riêng|chỉ\s+dùng\s+cho|độc\s+quyền|có\s+dùng\s+được\s+cho\s+máy\s+khác|thuộc\s+mã\s+nào|mã\s+(?:hs|nhóm)\s+nào)(?![\p{L}\d])/iu;
const RE_DA_NANG = /(?<![\p{L}\d])(?:dùng\s+chung|đa\s+năng|nhiều\s+loại\s+máy)(?![\p{L}\d])/iu;
const RE_THUOC_TINH_KHAC_TRONG_LAM_MAT = /(?:chất\s+liệu|vật\s+liệu|công\s+suất|điện\s+áp|dung\s+tích|kích\s+thước|đường\s+kính|trọng\s+lượng|khối\s+lượng|năm\s+sản\s+xuất|gioăng|môi\s+chất|thành\s+phần|chức\s+năng)/iu;
const RE_LAM_MAT_KHI_NUOC = /^(?:(?:loại|kiểu|cơ\s+chế|hệ\s+thống|có\s+dùng\s+cho|dùng\s+cho|dùng|làm\s+mát|giải\s+nhiệt)\s+)*(?:làm\s+mát|giải\s+nhiệt)(?:\s+bằng)?\s+(?:khí\s+hay\s+nước|nước\s+hay\s+khí)(?:\s*\([^)]*\))?\s*[?.:]*$/iu;
const RE_GOP_CHUNG = /\([^)]*(?<![\p{L}\d])gộp\s+chung(?![\p{L}\d])[^)]*\)/iu;
const RE_CAP_GACH_CHEOT_GIU = /^(?:mới\/cũ|cũ\/mới|ac\/dc|dc\/ac|wifi\/4g|4g\/wifi|\d+\/\d+)$/iu;

function catRe(re, text) {
  const s = String(text || '').slice(0, 8000);
  const m = re.exec(s);
  return m ? m[0].trim() : null;
}

function tachTuNoiDung(text, stop = STOP_CHUC_NANG) {
  return [...new Set(
    String(text || '')
      .normalize('NFC')
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .filter((w) => w.length >= 2 && !stop.has(w)),
  )];
}

/**
 * Bất biến bằng chứng nguyên văn: mọi đoạn ngăn bởi ' | ' phải là chuỗi con nguyên văn
 * (không phân biệt hoa/thường) của groundedText.
 */
function bangChungNguyenVan(bc, groundedText) {
  const b = String(bc || '').trim();
  const gLow = String(groundedText || '').slice(0, 8000).normalize('NFC').toLowerCase();
  if (!b || !gLow) return false;
  const parts = b.split(' | ').map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return false;
  return parts.every((seg) => gLow.includes(seg.normalize('NFC').toLowerCase()));
}

/**
 * Tập tên fact đã có trong sổ tay của các nhóm giả thuyết (để biết tiêu chí có quyết định mã không).
 * `soTayDayDu` chỉ true khi MỌI nhóm giả thuyết đều nạp được sổ tay (tránh kết luận thiếu dữ kiện giả).
 */
function tapFactSoTay(headings, loadSoTay) {
  const facts = new Set();
  if (typeof loadSoTay !== 'function' || !headings.length) {
    return { facts, soTayDayDu: false };
  }
  let soTayDayDu = true;
  for (const h4 of headings) {
    if (!/^\d{4}$/.test(h4)) { soTayDayDu = false; continue; }
    let s = null;
    try { s = loadSoTay(h4); } catch { s = null; }
    if (!s) { soTayDayDu = false; continue; }
    const rawStr = JSON.stringify({
      tieuChi6: s.tieuChi6 || [],
      dieuKienNut: s.dieuKienNut || [],
      dong8: (s.dong8 || []).map((d) => ({ dieuKien: d.dieuKien, dieuKienSo: d.dieuKienSo })),
    }).toLowerCase();
    for (const tok of [
      'congsuat', 'cong_suat', 'dienap', 'dien_ap',
      'khoiluong', 'khoi_luong', 'trongluong', 'trong_luong', 'weight',
      'kichthuoc', 'kich_thuoc', 'chieudai', 'chieu_dai', 'chieurong', 'chieu_rong', 'chieucao', 'chieu_cao',
      'duongkinh', 'duong_kinh', 'beday', 'be_day', 'doday', 'do_day', 'thickness', 'length', 'width', 'height', 'diameter',
      'lammat', 'lam_mat', 'water', 'air-cooled', 'giainhiet', 'cooling',
    ]) {
      if (rawStr.includes(tok)) facts.add(tok);
    }
  }
  return { facts, soTayDayDu };
}

/** Lấy chuỗi từ unknown (hỗ trợ cả string lẫn object {fact|question}). */
function chuanUnknown(u) {
  if (u && typeof u === 'object') return String(u.fact || u.question || '').trim();
  return String(u || '').trim();
}

/** Tách unknown thành các vế con (bỏ qua dấu phẩy/chữ "và" bên trong ngoặc đơn; giữ cặp viết tắt ngắn như mới/cũ, AC/DC, WiFi/4G). */
function tachCacVe(u) {
  const s = String(u || '').trim();
  if (!s) return [];
  const raw = [];
  let cur = '';
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') { depth += 1; cur += ch; continue; }
    if (ch === ')' && depth > 0) { depth -= 1; cur += ch; continue; }
    if (depth === 0) {
      if (ch === ',' || ch === ';') {
        raw.push(cur); cur = ''; continue;
      }
      if (ch === '/') {
        const coKhoang = (i > 0 && /\s/.test(s[i - 1])) || (i + 1 < s.length && /\s/.test(s[i + 1]));
        const mPrev = /([\p{L}\d]+)$/u.exec(s.slice(0, i));
        const mNext = /^([\p{L}\d]+)/u.exec(s.slice(i + 1));
        const pair = (mPrev && mNext) ? `${mPrev[1]}/${mNext[1]}` : '';
        if (coKhoang || !pair || !RE_CAP_GACH_CHEOT_GIU.test(pair)) {
          raw.push(cur); cur = ''; continue;
        }
      }
      const rest = s.slice(i);
      const mSep = /^\s+(?:và|cùng|kèm\s+theo|kèm)\s+/iu.exec(rest);
      if (mSep) {
        raw.push(cur); cur = ''; i += mSep[0].length - 1; continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) raw.push(cur);
  return raw.map((x) => x.trim()).filter(Boolean);
}

/**
 * Kiểm một vế đơn lẻ có phải metadata không quyết định mã HS không (khớp neo ^...$).
 * Mọi nhánh suy từ sổ tay đều đòi `soTayDayDu === true`.
 */
function xetMotVeMetadata(cl, factSet, { soTayDayDu = false, soVe = 1 } = {}) {
  const c = String(cl || '').trim();
  if (!c) return null;
  // A1. Câu đơn mà chính R1 tự ghi chú thích "(nếu cần thiết ... dù mã ... thường gộp chung)"
  if (soVe === 1 && RE_GOP_CHUNG.test(c)) {
    const ngoaiNgoac = c.replace(/\([^)]*\)/g, ' ').trim();
    if (tachCacVe(ngoaiNgoac).length <= 1 && !/(?<![\p{L}\d])(?:và|hoặc)(?![\p{L}\d])/iu.test(ngoaiNgoac)) {
      return 'chính R1 ghi mã phân nhóm gộp chung';
    }
  }
  // A2. Câu đơn hỏi làm mát khí/nước khi sổ tay mọi nhóm giả thuyết đều không tách theo làm mát
  if (soTayDayDu && !RE_THUOC_TINH_KHAC_TRONG_LAM_MAT.test(c) && RE_LAM_MAT_KHI_NUOC.test(c)) {
    if (!['lammat', 'lam_mat', 'water', 'giainhiet', 'cooling'].some((t) => factSet.has(t))) {
      return 'phân nhóm ứng viên không tách theo làm mát khí/nước';
    }
  }
  if (/^(?:xác\s+(?:định|nhận)\s+(?:rõ\s+)?)?(?:sơ\s+đồ\s+chân(?:\s+pinout)?(?:\s+[A-Za-z0-9._-]+)?|pinout(?:\s+[A-Za-z0-9._-]+)?|schematic|chứng\s+nhận(?:\s+(?:wifi|4g|wifi\s*\/\s*4g|hợp\s+quy|fcc|ce|rohs|cr))?|chứng\s+chỉ\s+hợp\s+quy|hợp\s+quy|số\s+serial|serial|số\s+lô|batch|model|mã\s+model|nhà\s+sản\s+xuất|hãng\s+sản\s+xuất|nsx|thương\s+hiệu)\s*[?.:]*$/iu.test(c)) {
    return 'thông tin chứng nhận/model/sơ đồ chân không quyết định mã HS';
  }
  if (soTayDayDu && /^(?:kích\s+thước|trọng\s+lượng|khối\s+lượng)\s*[?.:]*$/iu.test(c)) {
    const coFactKtTl = [
      'khoiluong', 'khoi_luong', 'trongluong', 'trong_luong', 'weight',
      'kichthuoc', 'kich_thuoc', 'chieudai', 'chieu_dai', 'chieurong', 'chieu_rong',
      'chieucao', 'chieu_cao', 'duongkinh', 'duong_kinh', 'beday', 'be_day', 'doday', 'do_day',
      'thickness', 'length', 'width', 'height', 'diameter',
    ].some((t) => factSet.has(t));
    if (!coFactKtTl) return 'nhóm ứng viên không tách theo kích thước/trọng lượng';
  }
  if (soTayDayDu && /^(?:nguồn\s+điện|nguồn|công\s+suất)\s*[?.:]*$/iu.test(c)) {
    if (!factSet.has('congsuat') && !factSet.has('cong_suat') && !factSet.has('dienap') && !factSet.has('dien_ap')) {
      return 'nhóm/phân nhóm ứng viên không tách theo nguồn/công suất';
    }
  }
  return null;
}

/**
 * Dựng tập từ vựng nhánh con dương tính của nhóm `h4` (hs-tree + sổ tay + mục con chú giải nhóm nếu có)
 * và danh sách cụm điều kiện loại trừ từ `st.loaiTru` — dùng cho kiểm máy đích Chú giải 2(b) tổng quát.
 */
function tapTuNhanhConNhom(h4, loadSoTay, vanBanNhom) {
  const positiveParts = [];
  const exclusionPhrases = [];
  try {
    const T = require('./hs-tree.js');
    const root = T.nodeOf(h4);
    const walk = (id, depth = 0) => {
      if (depth > 6) return;
      const n = T.nodeOf(id);
      if (!n) return;
      if (depth > 0 && n.tenVi) positiveParts.push(String(n.tenVi));
      for (const ch of (n.children || [])) walk(ch, depth + 1);
    };
    if (root) walk(h4, 0);
  } catch { /* bỏ qua nếu hs-tree lỗi */ }

  let st = null;
  if (typeof loadSoTay === 'function') {
    try { st = loadSoTay(h4); } catch { st = null; }
  }
  if (st) {
    for (const tc of (st.tieuChi6 || [])) {
      if (tc?.trich) positiveParts.push(String(tc.trich));
      if (tc?.dieuKien) positiveParts.push(String(tc.dieuKien));
      for (const kc of (tc?.kiemChung || [])) {
        if (kc?.trich) positiveParts.push(String(kc.trich));
      }
    }
    for (const d of [...(st.dieuKienNut || []), ...(st.dong8 || [])]) {
      if (d?.trich) positiveParts.push(String(d.trich));
    }
    for (const lt of (st.loaiTru || [])) {
      const dk = String(lt?.dieuKien || '').trim();
      if (dk) exclusionPhrases.push(dk);
    }
  }

  if (typeof vanBanNhom === 'string' && vanBanNhom.trim()) {
    const phanChinh = vanBanNhom.split(/\n(?:Nhóm\s+này\s+không\s+bao\s+gồm|Nhóm\s+này\s+cũng\s+không\s+bao\s+gồm|Các\s+loại\s+trừ)/iu)[0] || '';
    const secs = phanChinh.split(/\n(?=\([A-Z]{1,2}\)\s+)/g);
    for (const sec of secs) {
      if (/^\([A-Z]{1,2}\)\s+/.test(sec)) positiveParts.push(sec);
    }
  }

  const positiveTokens = new Set(tachTuNoiDung(positiveParts.join(' | '), STOP_CHUNG_MAY));
  return { positiveTokens, exclusionPhrases };
}

/**
 * Kiểm một vế đơn lẻ hỏi về chuyên dùng / máy đích (Chú giải 2(b) Phần XVI) — KHÔNG dùng coCumPhanBiet:
 * chỉ chấp nhận khi `dungCho` có `bangChung` nguyên văn trong `g`, không khớp cụm loại trừ của nhóm,
 * chia sẻ >= 1 từ nội dung với tiêu đề nhóm 4 số (`hs-tree`) VÀ có >= 1 từ cụ thể hoá (không phải từ chung/tên hãng)
 * nằm trong tập từ vựng nhánh con dương tính của chính nhóm `h4`.
 */
function xetMotVeMayDich2b(cl, { g, topHs, headings, loadSoTay, vanBanNhom }) {
  const c = String(cl || '').trim();
  if (
    !c
    || !RE_CHUNG_DUNG_CHUYEN.test(c)
    || RE_DA_NANG.test(g)
    || /\bhay\s+(?:dùng\s+cho|nhóm|mã)\b/iu.test(c)
    || /(?:công\s+suất|điện\s+áp|dung\s+tích|kích\s+thước|trọng\s+lượng|năm\s+sản\s+xuất|gioăng|chất\s+liệu|vật\s+liệu)/iu.test(c)
  ) {
    return null;
  }
  let dc = null;
  try { dc = TV().docGiaTri('dungCho', g); } catch { dc = null; }
  if (!dc || dc.trangThai !== 'DA_CO' || !dc.giaTri || !dc.bangChung || !bangChungNguyenVan(dc.bangChung, g)) {
    return null;
  }
  const h4 = nz(topHs || headings?.[0] || '').slice(0, 4);
  if (h4.length !== 4) return null;
  let tenNhom4 = '';
  try { tenNhom4 = String(require('./hs-tree.js').nodeOf(h4)?.tenVi || ''); } catch { tenNhom4 = ''; }
  const tuNhom = new Set(tachTuNoiDung(tenNhom4));
  const tuDich = tachTuNoiDung(dc.giaTri);
  if (!tuDich.some((w) => tuNhom.has(w))) return null;

  const { positiveTokens, exclusionPhrases } = tapTuNhanhConNhom(h4, loadSoTay, vanBanNhom);
  const giaTriLow = String(dc.giaTri || '').normalize('NFC').toLowerCase();
  for (const ex of exclusionPhrases) {
    const exToks = tachTuNoiDung(ex, STOP_CHUNG_MAY);
    if (exToks.length >= 2 && exToks.every((t) => new RegExp(`(?<![\\p{L}\\d])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu').test(giaTriLow))) {
      return null;
    }
  }
  const coCuThe = tuDich.some((w) => !tuNhom.has(w) && !STOP_CHUNG_MAY.has(w) && positiveTokens.has(w));
  return coCuThe ? dc.bangChung : null;
}

/**
 * Kiểm một vế đơn lẻ đã có câu trả lời NGUYÊN VĂN trong groundedText chưa (khớp neo ^...$).
 * Không bỏ nếu vế hỏi thuộc tính bộ phận con (gioăng, đế hút, vỏ...) hay hỏi thêm tiêu chí (năm sản xuất, dung tích...).
 */
function xetMotVeDaCo(cl, g) {
  const c = String(cl || '').trim();
  if (!c) return null;

  // 1. Hình thức nhập khẩu riêng rẽ (chỉ khi mô tả ghi rõ nhập riêng rẽ).
  if (/^(?:chứng\s+từ\s+.*?)?nhập\s+(?:khẩu\s+)?riêng(?:\s+rẽ)?(?:\s+không\s+kèm.*?)?\s*[?.:]*$/iu.test(c) && !/\bhay\b/iu.test(c)) {
    return catRe(RE_NHAP_RIENG, g);
  }
  // 2. Loại dòng điện AC hay DC (khớp neo toàn vế).
  if (/^(?:loại\s+)?(?:động\s+cơ|dòng\s+điện|nguồn\s+điện)?\s*(?:ac\s+hay\s+dc|dc\s+hay\s+ac|1\s*chiều\s+hay\s+xoay\s+chiều|một\s+chiều\s+hay\s+xoay\s+chiều)\s*[?.:]*$/iu.test(c)) {
    return catRe(RE_DONG_DIEN_LOAI, g);
  }
  // 3. Công suất (toàn vế chỉ hỏi công suất, không lẫn điện áp/dung tích/kích thước...).
  if (/^(?:mức\s+)?công\s+suất(?:\s+(?:định\s+mức|tiêu\s+thụ|đầu\s+ra))?(?:\s*\([^)]*\))?(?:\s+(?:bao\s+nhiêu|là\s+gì|trên\s+hay\s+dưới\s+\d+(?:[.,]\d+)?\s*(?:w|kw|mw|hp|va|kva)))?\s*[?.:]*$/iu.test(c)) {
    return catRe(RE_CONG_SUAT, g);
  }
  // 4. Điện áp / nguồn điện (toàn vế chỉ hỏi điện áp/nguồn điện).
  if (/^(?:mức\s+)?(?:điện\s+áp|nguồn\s+điện)(?:\s+(?:định\s+mức|hoạt\s+động|đầu\s+vào))?(?:\s*\([^)]*\))?(?:\s+(?:bao\s+nhiêu|là\s+gì|trên\s+hay\s+dưới\s+\d+(?:[.,]\d+)?\s*(?:v|kv|mv|vdc|vac)))?\s*[?.:]*$/iu.test(c)) {
    return catRe(RE_DIEN_AP, g);
  }
  // 5. Kích thước / đường kính chung (không hỏi "trong hay ngoài").
  if (/^(?:kích\s+thước|quy\s+cách|đường\s+kính)(?:\s+(?:thực\s+tế|cổng|ngoài|của\s+hàng|sản\s+phẩm))?(?:\s*\([^)]*\))?(?:\s+(?:bao\s+nhiêu|là\s+gì))?\s*[?.:]*$/iu.test(c)) {
    return catRe(RE_KICH_THUOC, g);
  }
  // 6. Chất liệu CHÍNH của hàng — tuyệt đối KHÔNG khớp bộ phận con (gioăng làm kín, đế hút, vỏ...).
  if (/^(?:chất\s+liệu|vật\s+liệu)(?:\s+(?:chính|cấu\s+tạo|làm\s+hàng|của\s+(?:hàng|hàng\s+hóa|hàng\s+hoá|sản\s+phẩm)))?\s*(?:là\s+gì)?\s*[?.:]*$/iu.test(c)) {
    try {
      const rCl = TV().docGiaTri('chatLieu', g);
      const chiTiet = Array.isArray(rCl?.chiTiet) ? rCl.chiTiet : [];
      const chinh = chiTiet.find((x) => x && (x.viTri || 'CHINH') === 'CHINH' && x.bangChung && bangChungNguyenVan(x.bangChung, g));
      if (chinh) return String(chinh.bangChung).trim();
    } catch { /* bỏ qua nếu tu-vung lỗi */ }
    return null;
  }
  // 7. Tình trạng mới/cũ (không khớp "năm sản xuất" hay "dưới 10 năm").
  if (/^(?:tình\s+trạng(?:\s+(?:hàng|hàng\s+hóa|hàng\s+hoá|sản\s+phẩm|mới\s+hay\s+cũ|mới\s*\/\s*cũ))?|hàng\s+mới\s+hay\s+(?:cũ|đã\s+qua\s+sử\s+dụng)|mới\s+hay\s+(?:cũ|đã\s+qua\s+sử\s+dụng))\s*[?.:]*$/iu.test(c)) {
    return catRe(RE_TINH_TRANG, g);
  }
  // 8. Nhãn hiệu / thương hiệu.
  if (/^(?:nhãn\s+hiệu|thương\s+hiệu|hiệu)(?:\s+(?:hàng|sản\s+phẩm|là\s+gì))?\s*[?.:]*$/iu.test(c)) {
    return catRe(RE_NHAN_HIEU, g);
  }
  return null;
}

/**
 * Kiểm tra một unknown đơn lẻ trên groundedText và các giả thuyết ứng viên.
 * Mọi vế tách bởi tachCacVe đều phải đạt (không nhánh nào lách qua kiểm nhiều vế).
 * Trả { bo: boolean, lyDo?: string, bangChung?: string }.
 */
function xetMotUnknown(uStr, { groundedText, topHs, headings, factSet, soTayDayDu = false, loadSoTay = null, vanBanNhom = null }) {
  const u = String(uStr || '').slice(0, 500).trim();
  if (!u) return { bo: true, lyDo: 'RONG', bangChung: '' };
  const g = String(groundedText || '').slice(0, 8000).normalize('NFC');

  const ves = tachCacVe(u);
  if (ves.length > 0) {
    const bcs = [];
    let coDaCo = false;
    let coMayDich = false;
    let metaLyDo = '';
    let tatCaDat = true;
    for (const ve of ves) {
      const bc = xetMotVeDaCo(ve, g);
      if (bc && bangChungNguyenVan(bc, g)) {
        bcs.push(bc);
        coDaCo = true;
        continue;
      }
      const bc2b = xetMotVeMayDich2b(ve, { g, topHs, headings, loadSoTay, vanBanNhom });
      if (bc2b && bangChungNguyenVan(bc2b, g)) {
        bcs.push(bc2b);
        coMayDich = true;
        continue;
      }
      const lyDoMeta = xetMotVeMetadata(ve, factSet, { soTayDayDu, soVe: ves.length });
      if (lyDoMeta) {
        if (!metaLyDo) metaLyDo = lyDoMeta;
        continue;
      }
      tatCaDat = false;
      break;
    }
    if (tatCaDat) {
      if (coDaCo || coMayDich) {
        const joined = [...new Set(bcs)].join(' | ');
        if (bangChungNguyenVan(joined, g)) {
          return { bo: true, lyDo: (coMayDich && !coDaCo) ? 'DA_CO_MAY_DICH_2B' : 'DA_CO_TRONG_MO_TA', bangChung: joined };
        }
      } else {
        return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: metaLyDo || 'mọi vế là thông tin metadata không quyết định mã HS' };
      }
    }
  }

  // Giữ lại mọi unknown còn lại (chiều an toàn).
  return { bo: false };
}

/**
 * Lọc danh sách r1.verify.unknowns (#3221 mục 3a).
 * Trả { truoc, conLai, daBo: [{ text, lyDo, bangChung }] }.
 */
function locUnknownsEarlyHoi({ r1, groundedText = '', loadSoTay = null, vanBanNhom = null } = {}) {
  const truoc = (Array.isArray(r1?.verify?.unknowns) ? r1.verify.unknowns : [])
    .map(chuanUnknown)
    .filter(Boolean);
  if (!truoc.length) return { truoc: [], conLai: [], daBo: [] };
  const top = Array.isArray(r1?.hypotheses) ? r1.hypotheses[0] : null;
  const topHs = nz(top?.subheading6 || top?.heading4 || '');
  const headings = [...new Set((Array.isArray(r1?.hypotheses) ? r1.hypotheses : []).map((h) => nz(h?.heading4 || h?.subheading6).slice(0, 4)).filter((h) => h.length === 4))];
  const { facts: factSet, soTayDayDu } = tapFactSoTay(headings, loadSoTay);
  const conLai = [];
  const daBo = [];
  for (const u of truoc) {
    const kq = xetMotUnknown(u, { groundedText, topHs, headings, factSet, soTayDayDu, loadSoTay, vanBanNhom });
    if (kq.bo) daBo.push({ text: clip(u, 140), lyDo: kq.lyDo, bangChung: clip(kq.bangChung, 100) });
    else conLai.push(u);
  }
  return { truoc, conLai, daBo };
}

module.exports = {
  bangChungNguyenVan,
  locUnknownsEarlyHoi,
  tachCacVe,
  xetMotUnknown,
};
