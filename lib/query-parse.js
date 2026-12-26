/**
 * Bóc câu hỏi thành thực thể: danh từ lõi + cơ cấu + thông số + mác vật liệu.
 *
 * VÌ SAO CẦN — ca thật đã tái hiện:
 *   "bàn nâng thủy lực"                   → 25223000 Vôi thủy lực
 *   "xe bàn nâng thủy lực 500kg cao 1.5m" → 73043120 Ống dẫn chịu áp lực cao
 * Tầng tìm kiếm khớp "thủy lực" như từ khoá thường nên dính vôi, xi măng, dầu
 * phanh; còn "500kg", "1.5m" bị NOISE_TOKEN vứt đi thay vì bóc ra. Danh từ lõi
 * "bàn nâng" — thứ duy nhất nói lên mặt hàng — không được ưu tiên gì.
 *
 * Registry thuộc tính (lib/attributes.js) có 32 regex dò, nhưng chỉ trả lời
 * CÓ/KHÔNG (isPresent). Ở đây bóc ra GIÁ TRỊ và, quan trọng hơn, GỠ chúng khỏi
 * câu để phần còn lại là danh từ lõi đem đi tìm.
 *
 * KHÔNG dùng model. Toàn bộ là regex + từ điển JSON, đúng kiểu hs-aliases và
 * trade-synonyms: chạy được trên serverless, không có gì để "học sai".
 *
 * RÀO AN TOÀN — lý do tồn tại, đừng gỡ:
 *   · Alias và từ điển tên thương mại vẫn chạy trên CÂU GỐC (search-utils lo),
 *     nên "xi lanh khí nén" → 8412 qua alias không bị ảnh hưởng.
 *   · Cơ cấu chỉ bị gỡ khi nó là TÍNH CHẤT của mặt hàng khác. "dầu thủy lực"
 *     thì "thủy lực" là một phần tên hàng — mechanisms.json khai
 *     keepWhenHeadNounIs để giữ. Gỡ nhầm ở đây là mất luôn mặt hàng.
 *   · Gỡ xong mà không còn từ nào ≥3 ký tự thì trả về câu gốc. Thà nhiễu còn
 *     hơn rỗng.
 */
const mechanismsData = require('../data/mechanisms.json');

function removeDiacritics(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

const fold = (s) => removeDiacritics(String(s || '').toLowerCase()).replace(/\s+/g, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Đơn vị đo. Khớp trên bản KHÔNG dấu, chữ thường ("tan" = tấn, "lit" = lít).
 * Thứ tự: đơn vị dài trước để "m3/h" không bị "m" ăn mất.
 */
const UNITS = [
  'm3/h', 'm3', 'kva', 'kw', 'hp', 'mah', 'kg', 'tan', 'gram', 'g',
  'mm', 'ly', 'cm', 'inch', 'in', 'm', 'ml', 'lit', 'l', 'v', 'a', 'w', 'ghz', 'mhz', 'hz',
  'gb', 'tb', 'dn', 'phi', 'pha', 'btu', 'ton', 'rpm', 'bar', 'psi', 'mpa',
];
// "ly" là cách dân thép gọi milimét ("tôn 0,8 ly") — trả về mm để bảng quyết định so được.
const UNIT_CANON = { tan: 'tấn', ton: 'tấn', lit: 'lít', gram: 'g', in: 'inch', ly: 'mm' };

/** Từ dẫn thông số tiếng Việt: "tải trọng 500kg", "cao 1.5m", "dày 20mm". */
const DIMENSION_WORDS = {
  'tai trong': 'capacity', 'suc nang': 'capacity',
  cao: 'height', 'chieu cao': 'height', dai: 'length', 'chieu dai': 'length',
  rong: 'width', 'chieu rong': 'width', 'kho': 'width', day: 'thickness', 'do day': 'thickness',
  'duong kinh': 'diameter', 'dk': 'diameter', 'cong suat': 'power', 'dien ap': 'voltage',
  'dung tich': 'volume', 'the tich': 'volume', 'luu luong': 'flow', 'ap suat': 'pressure',
  'toc do': 'speed', 'trong luong': 'weight',
};

/**
 * Đơn vị tự nói lên đại lượng khi không có từ dẫn: "ổ cắm 10A" — "A" chỉ có thể là
 * cường độ dòng điện. Bảng quyết định nhóm 85.36 tách lá theo ngưỡng 16 A
 * (fromSpec "current"); trước đây "10A" ra dimension null nên bảng không bao giờ
 * đọc được, câu đã ghi rõ 10A vẫn bị hỏi lại dòng điện. Chỉ khai đơn vị KHÔNG
 * mơ hồ — "v"/"w" chưa gán vì có bảng đang dùng fromSpec voltage/power với nghĩa hẹp hơn.
 */
const UNIT_DIMENSION = { a: 'current' };

const UNIT_RE = new RegExp(
  `(?:\\b(${Object.keys(DIMENSION_WORDS).map(escapeRe).sort((a, b) => b.length - a.length).join('|')})\\s*[:=]?\\s*)?` +
    `(\\d+(?:[.,]\\d+)?)\\s*(${UNITS.map(escapeRe).join('|')})(?![a-z0-9])`,
  'g'
);

/** Mác vật liệu hay gặp. Chỉ bóc để trả ra; ánh xạ mã do trade-synonyms lo. */
const GRADE_RE =
  /\b(p20|2311|2738|nak80|718h?|s136|skd\d{1,2}|skh\d{1,2}|dc53|d2|h13|s45c|s50c|q235[ab]?|q345[ab]?|ss\d{3}|sus\d{3}|inox\s?\d{3}|a36|6061|7075|al\d{4}|abs|pp|pe|pvc|hdpe|ldpe|pet|pa6|pa66|pom|pc)\b/gi;

/** Từ điển cơ cấu, chuẩn hoá trước một lần. */
const MECHANISMS = mechanismsData.entries.map((e) => {
  const _terms = e.terms.map(fold).sort((a, b) => b.length - a.length);
  const _keep = (e.keepWhenHeadNounIs || []).map(fold);
  return {
    ...e,
    _terms,
    _keep,
    _termMatchers: _terms.map((t) => ({ term: t, re: new RegExp(`(^|\\s)${escapeRe(t)}(\\s|$)`) })),
    _keepRes: _keep.map((k) => new RegExp(`(^|\\s)${escapeRe(k)}(\\s|$)`)),
  };
});

/**
 * Xoá các đoạn [start,end) khỏi chuỗi, giữ khoảng trắng sạch.
 * Làm trên bản không dấu để khớp, nhưng phải xoá trên bản gốc theo TỪ —
 * vì bỏ dấu đổi độ dài chuỗi, không dùng chỉ số ký tự chéo được.
 */
function stripWords(original, foldedPhrases) {
  const words = original.split(/\s+/).filter(Boolean);
  const foldedWords = words.map(fold);
  const drop = new Array(words.length).fill(false);
  for (const phrase of foldedPhrases) {
    const p = phrase.split(' ');
    for (let i = 0; i + p.length <= foldedWords.length; i++) {
      if (p.every((w, k) => foldedWords[i + k] === w)) for (let k = 0; k < p.length; k++) drop[i + k] = true;
    }
  }
  return words.filter((_, i) => !drop[i]).join(' ');
}

/**
 * @param {string} query
 * Số có từ so sánh hay nằm trong khoảng ("dưới 16A", "10-16A") mang thêm `gioiHan: [{op, value}]`; `value` vẫn là con số như
 * trước, nên nơi chỉ cần con số thì đọc như cũ, nơi so ngưỡng thì phải xem `gioiHan` (bảng quyết định).
 * @returns {{original:string, coreVi:string, specs:Array, mechanisms:Array,
 *            materialGrades:string[], stripped:boolean}}
 */
function parseCommodityQuery(query) {
  const original = String(query || '').trim();
  const empty = { original, coreVi: original, specs: [], mechanisms: [], materialGrades: [], stripped: false };
  if (!original) return empty;

  const folded = fold(original);

  // 1) Thông số: số + đơn vị (+ từ dẫn nếu có).
  const specs = [];
  const specPhrases = [];
  const coDau = original.toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
  const chu = coDau.length === folded.length ? coDau : folded; // cùng vị trí ký tự với bản bỏ dấu; lệch thì đọc bản bỏ dấu
  let truoc = null;
  for (const m of folded.matchAll(UNIT_RE)) {
    let [raw, dimWord, num, unit] = m;
    // Đơn vị đã nói rõ đại lượng thì từ đứng trước KHÔNG phải từ dẫn: "cầu đấu dây
    // 60A" — "dây" (bỏ dấu = "dày") không biến 60 A thành chiều dày, và không bị gỡ
    // khỏi danh từ lõi.
    if (dimWord && UNIT_DIMENSION[unit]) {
      raw = raw.slice(raw.lastIndexOf(num));
      dimWord = undefined;
    }
    const spec = {
      dimension: dimWord ? DIMENSION_WORDS[dimWord] : UNIT_DIMENSION[unit] || null,
      value: Number(num.replace(',', '.')),
      unit: UNIT_CANON[unit] || unit,
      raw: raw.trim(),
    };
    if (spec.dimension) {
      const s = m.index + m[0].search(/\d/);
      const e = m.index + m[0].length;
      const gioiHan = require('./khoang-so').gioiHanQuanh(chu, s, e, spec.value, chu === folded);
      if (gioiHan) spec.gioiHan = gioiHan;
      // "10A đến 16A": đầu dưới cũng là một thông số đã bóc — nó thuộc cùng khoảng, không phải 10 A.
      if (gioiHan?.length === 2 && truoc?.spec.value === gioiHan[0].value && truoc.spec.dimension === spec.dimension && !/\d/.test(chu.slice(truoc.e, s))) truoc.spec.gioiHan = gioiHan;
      truoc = { spec, e };
    }
    specs.push(spec);
    specPhrases.push(raw.trim());
  }

  // 1b) Quy cách tấm/cuộn/dải dạng "<dày> [mm|ly] x <rộng> (mm|ly)" (vd "3,6 mm x 1312 mm x cuộn", "1,2 mm x 1219 mm"):
  // khi chưa có từ dẫn "dày"/"rộng", số nhỏ (0.02..50 mm) đứng trước dấu nhân với khổ rộng (≥ 100 mm, gấp ≥ 3 lần) là chiều dày và chiều rộng.
  const COIL_DIM_RE = /\b(\d+(?:[.,]\d+)?)\s*(?:(mm|ly)\s*)?[x×*]\s*(\d+(?:[.,]\d+)?)\s*(mm|ly)\b/g;
  for (const m of folded.matchAll(COIL_DIM_RE)) {
    const v1 = Number(m[1].replace(',', '.'));
    const v2 = Number(m[3].replace(',', '.'));
    if (!(v1 >= 0.02 && v1 <= 50 && v2 >= 100 && v2 >= v1 * 3)) continue;
    if (!specs.some((s) => s.dimension === 'thickness')) {
      const hit1 = specs.find((s) => s.dimension === null && s.unit === 'mm' && Math.abs(s.value - v1) < 1e-6);
      if (hit1) hit1.dimension = 'thickness';
      else specs.push({ dimension: 'thickness', value: v1, unit: 'mm', raw: m[1] });
    }
    if (!specs.some((s) => s.dimension === 'width')) {
      const hit2 = specs.find((s) => s.dimension === null && s.unit === 'mm' && Math.abs(s.value - v2) < 1e-6);
      if (hit2) hit2.dimension = 'width';
    }
  }

  // 2) Mác vật liệu.
  const materialGrades = [...new Set([...folded.matchAll(GRADE_RE)].map((m) => m[1].toUpperCase()))];

  // 3) Cơ cấu — ghi nhận, và gỡ nếu không phải một phần tên hàng.
  const mechanisms = [];
  const mechPhrases = [];
  for (const e of MECHANISMS) {
    const hitMatcher = e._termMatchers.find((m) => m.re.test(folded));
    if (!hitMatcher) continue;
    const hit = hitMatcher.term;
    const partOfName = e._keepRes.some((re) => re.test(folded));
    mechanisms.push({
      canonical: e.canonical,
      matched: hit,
      ...(e.driveType ? { driveType: e.driveType } : {}),
      ...(e.mobility ? { mobility: e.mobility } : {}),
      keptInCore: partOfName,
    });
    if (!partOfName) mechPhrases.push(hit);
  }

  // 4) Danh từ lõi = câu gốc trừ thông số trừ cơ cấu. Rỗng thì giữ câu gốc.
  // specPhrases đã chứa cả từ dẫn đi kèm ("cao 1.5m"), nên chỉ những từ dẫn
  // THỰC SỰ dẫn một con số mới bị gỡ. "nâng" trong "bàn nâng" đứng một mình thì
  // là tên hàng — bản đầu gỡ tuốt và biến "xe bàn nâng" thành "xe bàn".
  let coreVi = stripWords(original, [...specPhrases, ...mechPhrases]);
  const stripped = coreVi !== original;
  if (!coreVi.split(/\s+/).some((w) => fold(w).length >= 3)) coreVi = original;

  return { original, coreVi, specs, mechanisms, materialGrades, stripped: stripped && coreVi !== original };
}

module.exports = { parseCommodityQuery };
