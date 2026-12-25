/**
 * Bảng quyết định theo NHÓM 4 số (data/decision-tables/<nhóm>.json).
 *
 * VÌ SAO CÓ TẦNG NÀY (CEO chốt 2026-09-17):
 * Tên gọi / chức năng / công dụng chỉ đưa hàng tới NHÓM 4 số (GIR 1). Từ 6
 * xuống 8 số, biểu thuế không tách theo tên nữa mà theo THUỘC TÍNH khách quan:
 * Ø cửa nạp, chiều dày, hàm lượng carbon, dung tích xi-lanh, tự hành hay không.
 * Không ai gõ tên hàng khác nhau cho 84818021 và 84818022. Ép từ điển tên phủ
 * tới từng lá là bắt công cụ sai làm việc sai (7 nhóm đầu: 106 dòng chép tên
 * biểu thuế, mục 16 mã điểm bằng nhau). Tầng này thay việc đó bằng bảng:
 * thuộc tính nào tách nhóm, giá trị nào về lá nào, thiếu dữ kiện nào thì HỎI.
 *
 * KHÁC data/conflict-tables.json: bảng đó gỡ CỤM mã dễ nhầm giữa các nhóm/chương
 * (dệt kim vs dệt thoi). Bảng ở đây phân giải TRONG một nhóm tới lá 8 số, và
 * mọi lá của nhóm phải có đường tới (test khoá).
 *
 * CÁCH ĐÁNH GIÁ (không phải "luật đầu tiên khớp"):
 *   - Một luật là KHẢ DĨ khi không điều kiện nào bị dữ kiện đã biết bác bỏ.
 *   - Một luật là KHỚP khi mọi điều kiện được dữ kiện đã biết thoả.
 *   - Lấy luật khả dĩ có priority cao nhất. Nó khớp → RESOLVED. Nó chưa khớp
 *     (còn thiếu dữ kiện) → INSUFFICIENT + hỏi đúng dữ kiện đó. Nhờ vậy luật
 *     "Loại khác" (when rỗng, priority thấp) không bao giờ thắng chỉ vì người
 *     dùng chưa nói gì — thứ mà "luật đầu tiên khớp" làm sai.
 *
 * GIR: quyết định trong nhóm là GIR 6 (mutatis mutandis cho dòng 8 số quốc
 * gia). Trích dẫn đi qua lib/gir.js; bảng chưa `verified` không được trích quy tắc.
 */
const fs = require('fs');
const path = require('path');
const { dataReadPath } = require('./data-paths');

const DIR = 'decision-tables';
const cache = new Map();
let listCache = null;
let _locLuatQuyetDinh = null;

/** Đặt (hoặc gỡ, với null) bộ lọc luật của bảng quyết định — chỉ thước đo dùng để bỏ luật chưa duyệt dẫn nửa THU. */
function datBoLocLuatQuyetDinh(fn) {
  _locLuatQuyetDinh = typeof fn === 'function' ? fn : null;
  cache.clear();
}

function removeDiacritics(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}
// Chữ Hán không có khoảng trắng giữa từ: "86型墙壁暗装电源插座带开关" phải khớp
// cụm "插座" theo CHUỖI CON, không theo ranh giới từ như tiếng Việt.
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;
function hasDiacritics(s) {
  const t = String(s || '');
  return /[̀-ͯ]/.test(t.normalize('NFD')) || /[đĐ]/.test(t);
}
/** Hạ chữ, thay ký tự lạ bằng khoảng trắng; giữ dấu nếu keep=true. */
function tidy(s, keep) {
  const base = keep ? String(s || '').normalize('NFC') : removeDiacritics(s);
  // Giữ "." "," chỉ khi nằm GIỮA hai chữ số (3.5mm, 0,8 ly). Dấu câu cuối cụm
  // ("…đóng ngắt mạch tự động, loại hộp đúc") trước đây dính vào từ ("động,")
  // làm cụm "ngắt mạch tự động" không bao giờ khớp ranh giới từ.
  return ` ${base.toLowerCase().replace(/[^\p{L}\p{N}.,]/gu, ' ').replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

let registryCache = null;
function registry() {
  if (registryCache) return registryCache;
  try {
    registryCache = JSON.parse(fs.readFileSync(dataReadPath('attributes.json'), 'utf8')).attributes || {};
  } catch {
    registryCache = {};
  }
  return registryCache;
}

/** Nạp bảng của một nhóm; không có thì null. Có cache theo tiến trình. */
function loadTable(heading) {
  const h = String(heading || '').slice(0, 4);
  if (!/^\d{4}$/.test(h)) return null;
  if (cache.has(h)) return cache.get(h);
  let table = null;
  try {
    const file = dataReadPath(path.join(DIR, `${h}.json`));
    if (fs.existsSync(file)) table = normalizeTable(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    table = null;
  }
  cache.set(h, table);
  return table;
}

function listTables() {
  if (listCache) return listCache;
  try {
    const dir = dataReadPath(DIR);
    listCache = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).map((f) => f.slice(0, 4)).sort()
      : [];
  } catch {
    listCache = [];
  }
  return listCache;
}

/** Điền thiếu từ registry thuộc tính dùng chung, chuẩn hoá detect trước một lần. */
function normalizeTable(raw) {
  const reg = registry();
  const inputs = (raw.inputs || []).map((inp) => {
    const def = reg[inp.attribute] || {};
    const type = inp.type || (Array.isArray(inp.domain || def.domain) ? 'enum' : 'number');
    const domain = inp.domain || def.domain || null;
    const detect = {};
    for (const [value, phrases] of Object.entries(inp.detect || {})) {
      detect[value] = (phrases || []).map((p) => ({
        raw: p,
        cjk: CJK_RE.test(p),
        dia: hasDiacritics(p),
        key: tidy(p, hasDiacritics(p)).trim(), // đúng dấu (nếu cụm có dấu)
        folded: tidy(p, false).trim(), // bỏ dấu — cho câu gõ không dấu
      }));
    }
    return {
      ...inp,
      type,
      domain,
      labelVi: inp.labelVi || def.labelVi || inp.attribute,
      questionVi: inp.questionVi || def.questionVi || `${inp.labelVi || def.labelVi || inp.attribute}?`,
      _detect: detect,
    };
  });
  const rules = _locLuatQuyetDinh
    ? (raw.rules || []).filter((r) => _locLuatQuyetDinh(r, raw))
    : (raw.rules || []);
  return { ...raw, inputs, rules, hitPolicy: raw.hitPolicy || 'PRIORITY' };
}

/* ---------------- dữ kiện ---------------- */

const LENGTH_MM = { mm: 1, ly: 1, cm: 10, m: 1000, inch: 25.4, in: 25.4 };
const WEIGHT_KG = { kg: 1, g: 0.001, gram: 0.001, 'tấn': 1000, tan: 1000, ton: 1000 };
const POWER_W = { w: 1, kw: 1000, hp: 745.7 };
const VOLUME_L = { l: 1, lit: 1, ml: 0.001, 'lít': 1, m3: 1000 };

/** Đổi giá trị về đơn vị bảng yêu cầu; không đổi được thì null. */
function convert(value, fromUnit, toUnit) {
  const f = String(fromUnit || '').toLowerCase();
  const t = String(toUnit || '').toLowerCase();
  if (!t || f === t) return value;
  for (const tbl of [LENGTH_MM, WEIGHT_KG, POWER_W, VOLUME_L]) {
    if (tbl[f] != null && tbl[t] != null) return (value * tbl[f]) / tbl[t];
  }
  return null;
}

function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = Number(String(v ?? '').replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && String(v).trim() !== '' ? n : null;
}

/* ---------- trả lời của người dùng cho câu hỏi enum ---------- */

// Mô hình yếu / người dùng trả lời "có", "không", "1", "thang máy chở người"…
// chứ không gõ đúng mã nội bộ "yes"/"passenger". Trước đây mọi giá trị ngoài
// domain bị BỎ IM LẶNG → hệ thống hỏi lại đúng câu cũ, vòng hỏi không dứt.
const YES_WORDS = new Set(['yes', 'y', 'co', 'dung', 'phai', 'true', 'roi', 'x']);
const NO_WORDS = new Set(['no', 'n', 'khong', 'ko', 'k', 'false', 'sai', 'chua']);

/** Nhãn tiếng Việt cho từng giá trị enum — để hỏi và để khớp câu trả lời. */
function optionsViOf(inp) {
  if (!Array.isArray(inp.domain)) return null;
  return inp.domain.map((value, i) => {
    const phrases = (inp._detect?.[value] || []).map((p) => p.raw);
    const label = inp.optionsVi?.[value]
      || (value === 'yes' ? 'Có' : value === 'no' ? 'Không' : null)
      || phrases.find((p) => hasDiacritics(p))
      || phrases[0]
      || value;
    return { index: i + 1, value, labelVi: label };
  });
}

/**
 * Quy đổi câu trả lời tự do về một giá trị trong domain; không được thì null.
 * Thứ tự: đúng mã → có/không → số thứ tự lựa chọn → nhãn → cụm detect.
 */
function coerceEnumFact(inp, answer) {
  const domain = inp.domain;
  if (!Array.isArray(domain)) return String(answer).trim();
  const v = String(answer ?? '').trim();
  if (!v) return null;
  const exact = domain.find((d) => d.toLowerCase() === v.toLowerCase());
  if (exact) return exact;
  const folded = tidy(v, false).trim();
  if (domain.includes('yes') && domain.includes('no')) {
    const first = folded.split(' ')[0];
    if (YES_WORDS.has(folded) || YES_WORDS.has(first)) return 'yes';
    if (NO_WORDS.has(folded) || NO_WORDS.has(first)) return 'no';
  }
  if (/^\d+$/.test(v)) {
    const i = Number(v);
    if (i >= 1 && i <= domain.length) return domain[i - 1];
  }
  const byLabel = (optionsViOf(inp) || []).find((o) => tidy(o.labelVi, false).trim() === folded);
  if (byLabel) return byLabel.value;
  const raw = tidy(v, true);
  const fold = tidy(v, false);
  // Câu trả lời không dấu ("cho nguoi") khớp bản bỏ dấu của cụm — cùng quy tắc với extractFacts.
  const answerHasDia = hasDiacritics(v);
  const hits = [];
  for (const [value, phrases] of Object.entries(inp._detect || {})) {
    if (phrases.some((p) => (p.cjk
      ? raw.includes(p.key)
      : answerHasDia
        ? (p.dia ? raw : fold).includes(` ${p.key} `)
        : fold.includes(` ${p.folded ?? p.key} `)))) hits.push(value);
  }
  return hits.length === 1 ? hits[0] : null;
}

// Ranh giới tách MÓN HÀNG CHÍNH (head) khỏi ĐỒ KÈM / ĐÍCH DÙNG / VẾ PHỤ (tail) — #3313.
// Câu CÓ dấu giữ nguyên dấu thanh/mũ để tránh nhầm của≠cưa/cửa, đựng≠dùng, cho≠chở, có≠cơ, kèm≠kẽm, tặng≠tầng/tăng, gồm≠gốm, trong≠trống.
const TAIL_BOUNDARY_DIA_RE = /,(?!\d)|;|(?<![\p{L}\p{N}])(?:đi\s+kèm|kèm\s+theo|tặng\s+kèm|tặng|có\s+kèm|kèm|bao\s+gồm|gồm\s+có|gồm|hỗ\s+trợ|có\s+thể|có\s+khả\s+năng|tích\s+hợp|có\s+gắn|có\s+lắp|lắp\s+sẵn|có\s+chứa|có\s+(?:hộp|túi|balo|ba\s+lô|bao\s+da|bao\s+đựng|cặp|vỏ|ốp|bộ\s+sạc|cục\s+sạc|sạc|pin|quạt|màn\s+hình|tụ\s+điện|điện\s+trở|cầu\s+chì|đi\s*ốt|diode|transistor|transitor|ắc\s+quy|ổ\s+cắm|công\s+tắc|khe\s+cắm)|dùng\s+để\s+đựng|dùng\s+đựng|để\s+đựng|đựng|dùng\s+cho|sử\s+dụng\s+cho|dành\s+cho|phù\s+hợp\s+(?:dùng\s+)?cho|thích\s+hợp\s+(?:dùng\s+)?cho|kết\s+nối(?:\s+với)?|lắp\s+(?:ráp\s+)?(?:trực\s+tiếp\s+)?(?:trong|trên|cho)|dùng\s+trong|cho|của|trong|with|including|for|of)(?![\p{L}\p{N}])/giu;
const TAIL_BOUNDARY_FOLD_RE = /,(?!\d)|;|(?<![a-z0-9])(?:di\s+kem|kem\s+theo|tang\s+kem|tang\s+(?:balo|ba\s+lo|tui|hop|bao|chuot|ban\s+phim|sac)|co\s+kem|kem|bao\s+gom|gom\s+co|ho\s+tro|co\s+the|co\s+kha\s+nang|tich\s+hop|co\s+gan|co\s+lap|lap\s+san|co\s+chua|co\s+(?:hop|tui|balo|ba\s+lo|bao\s+da|bao\s+dung|cap|vo|op|bo\s+sac|cuc\s+sac|sac|pin|quat|man\s+hinh|tu\s+dien|dien\s+tro|cau\s+chi|di\s*ot|diode|transistor|transitor|ac\s+quy|o\s+cam|cong\s+tac|khe\s+cam)|dung\s+de\s+dung|dung\s+dung|de\s+dung|dung\s+cho|su\s+dung\s+cho|danh\s+cho|phu\s+hop\s+(?:dung\s+)?cho|thich\s+hop\s+(?:dung\s+)?cho|ket\s+noi(?:\s+voi)?|lap\s+(?:rap\s+)?(?:truc\s+tiep\s+)?(?:trong|tren|cho)|dung\s+trong|cho|cua|with|including|for|of)(?![a-z0-9])/gi;
// Giới từ đồ chứa / bộ phận của vật khác (KHÔNG gồm cho/for — vì cho/for còn là công dụng hợp lệ ở 8480/8536/8471 target-relation).
const CONTAINER_OR_PARTOF_BEFORE_DIA_RE = /\s(?:dùng\s+để\s+đựng|dùng\s+đựng|để\s+đựng|đựng|của|dùng\s+trong|lắp\s+(?:ráp\s+)?(?:trực\s+tiếp\s+)?trong|trong|of)\s*$/u;
const CONTAINER_OR_PARTOF_BEFORE_FOLD_RE = /\s(?:dung\s+de\s+dung|dung\s+dung|de\s+dung|cua|dung\s+trong|lap\s+(?:rap\s+)?(?:truc\s+tiep\s+)?trong|of)\s*$/;
const PHRASE_STARTS_PREP_RE = /^(?:đựng|dùng\s+đựng|để\s+đựng|của|trong|cho|dùng\s+cho|dành\s+cho|sử\s+dụng\s+cho|for|of|dung\s+cho|danh\s+cho|su\s+dung\s+cho|cua)(?![\p{L}\p{N}])/u;
const LEADING_EXCLUSION_RE = /^\s*(?:trừ|không\s+phải|ngoại\s+trừ|other\s+than|except)(?![\p{L}\p{N}])/iu;
const PRIMARY_SUBJECT_ATTR_RE = /^(?:goodsKind|adpRole|articleCategory|apparatusKind|partKind)$/;
const SPEC_ONLY_ATTR_RE = /(?:voltage|current|capacity|weight|power|band|rated|diameter|thickness|width|length)/i;
const WORD_CHAR_RE = /[\p{L}\p{N}]/u;

function isScopeOrStandaloneGate(inp) {
  if (inp.type !== 'enum' || inp.assumeIfUnknown == null || !Array.isArray(inp.domain)) return false;
  return inp.domain.includes('partOrBoundary') || inp.domain.includes('externalStandalone');
}

function findHeadCut(seg, queryHasDiacritics) {
  const s = queryHasDiacritics ? seg.normalize('NFC') : removeDiacritics(seg);
  // Mệnh đề loại trừ đặt đầu câu ("Trừ tua bin phản lực, động cơ phản lực dòng thẳng"): không cắt tại dấu phẩy đầu.
  let scanFrom = 0;
  if (LEADING_EXCLUSION_RE.test(s)) {
    const commaIdx = s.search(/,(?!\d)|;/);
    if (commaIdx > 0) scanFrom = commaIdx + 1;
  }
  let cut = s.length;
  // Duyệt tuyến tính O(N) cho dấu ngoặc '(' / '[' (không cắt chuỗi hay quét lặp O(N^2)):
  // cắt khi trước ngoặc có ≥2 từ (≥2 ký tự) hoặc trước có 1 từ và trong ngoặc có ≥2 từ (giữ "Vỏ (nắp) phía trên").
  let beforeWords = 0;
  let curWordLen = 0;
  let firstWordEnd = -1;
  let i = scanFrom;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '(' || ch === '[') {
      if (curWordLen >= 2) {
        beforeWords += 1;
        if (firstWordEnd < 0) firstWordEnd = i;
      }
      curWordLen = 0;
      if (beforeWords >= 2) {
        cut = i;
        break;
      }
      if (beforeWords === 1) {
        const closeCh = ch === '(' ? ')' : ']';
        let innerWords = 0;
        let inWordLen = 0;
        let j = i + 1;
        while (j < s.length && s[j] !== closeCh && s[j] !== '(' && s[j] !== '[') {
          if (WORD_CHAR_RE.test(s[j])) {
            inWordLen += 1;
          } else {
            if (inWordLen >= 2) {
              innerWords += 1;
              if (innerWords >= 2) break;
            }
            inWordLen = 0;
          }
          j += 1;
        }
        if (inWordLen >= 2) innerWords += 1;
        if (innerWords >= 2) {
          cut = i;
          break;
        }
        if (j < s.length && s[j] === closeCh) {
          if (innerWords >= 1) beforeWords += innerWords;
          i = j + 1;
          continue;
        }
        i = j;
        continue;
      }
      i += 1;
      continue;
    }
    if (WORD_CHAR_RE.test(ch)) {
      curWordLen += 1;
      if (curWordLen === 2 && firstWordEnd < 0) firstWordEnd = i + 1;
    } else {
      if (curWordLen >= 2) beforeWords += 1;
      curWordLen = 0;
    }
    i += 1;
  }
  if (firstWordEnd >= 0 && firstWordEnd < cut) {
    const re = queryHasDiacritics ? TAIL_BOUNDARY_DIA_RE : TAIL_BOUNDARY_FOLD_RE;
    re.lastIndex = firstWordEnd;
    const m = re.exec(s);
    if (m && m.index < cut) cut = m.index;
  }
  return cut;
}

function buildHeadSegments(text, queryHasDiacritics) {
  const parts = String(text || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .split(/\s*\|\s*|\s+[—–]\s+|\s+-\s+-\s+/)
    .map((seg) => seg.replace(/^\s*(?:tm|tên\s+gọi|tên\s+hàng)\s*[:：]\s*/iu, '').trim())
    .filter(Boolean);
  if (!parts.length) return [];
  return parts.map((seg) => {
    const cut = findHeadCut(seg, queryHasDiacritics);
    const headPrefix = seg.slice(0, cut);
    return {
      raw: tidy(seg, true),
      folded: tidy(seg, false),
      headRawLen: tidy(headPrefix, true).length,
      headFoldLen: tidy(headPrefix, false).length,
    };
  });
}

function hitInSegmentHead(p, seg, queryHasDiacritics) {
  if (!seg) return false;
  const hay = p.cjk ? seg.raw : (queryHasDiacritics ? (p.dia ? seg.raw : seg.folded) : seg.folded);
  const needle = p.cjk ? p.key : ` ${queryHasDiacritics ? p.key : p.folded} `;
  const limit = p.cjk ? seg.headRawLen : (queryHasDiacritics ? (p.dia ? seg.headRawLen : seg.headFoldLen) : seg.headFoldLen);
  const idx = hay.indexOf(needle);
  return idx !== -1 && idx < Math.max(1, limit - 1);
}

/**
 * Phân loại khớp của một cụm trong toàn văn:
 *  - 'direct': có ít nhất 1 vị trí KHÔNG đứng ngay sau giới từ đồ chứa/bộ phận (đựng/của/trong/of)
 *  - 'targetOnly': chỉ xuất hiện ngay sau giới từ đồ chứa/bộ phận ("đựng máy tính xách tay", "của bàn phím máy tính")
 *  - 'none': không khớp
 */
function classifyFullHit(p, raw, folded, queryHasDiacritics) {
  if (p.cjk) return raw.includes(p.key) ? 'direct' : 'none';
  const key = queryHasDiacritics ? p.key : p.folded;
  const hay = queryHasDiacritics ? (p.dia ? raw : folded) : folded;
  const needle = ` ${key} `;
  if (PHRASE_STARTS_PREP_RE.test(key)) return hay.includes(needle) ? 'direct' : 'none';
  const prepRe = (queryHasDiacritics && p.dia) ? CONTAINER_OR_PARTOF_BEFORE_DIA_RE : CONTAINER_OR_PARTOF_BEFORE_FOLD_RE;
  let from = 0;
  let idx;
  let sawAny = false;
  while ((idx = hay.indexOf(needle, from)) !== -1) {
    sawAny = true;
    const before = hay.slice(0, idx + 1);
    if (!prepRe.test(before)) return 'direct';
    from = idx + 1;
  }
  return sawAny ? 'targetOnly' : 'none';
}

function pickFromBest(inp, best) {
  if (!best.length) return null;
  best.sort((x, y) => y.len - x.len);
  // preferOnConflict đi trước cả luật cụm dài: "bộ phớt xi lanh thủy lực" là
  // BỘ PHẬN dù cụm "xi lanh thủy lực" dài hơn "phớt".
  if (best.length > 1 && inp.preferOnConflict && best.some((b) => b.value === inp.preferOnConflict)) {
    return inp.preferOnConflict;
  }
  const hits = best.filter((b) => b.len === best[0]?.len).map((b) => b.value);
  return hits.length === 1 ? hits[0] : null;
}

/**
 * Gom dữ kiện cho một bảng từ ba nguồn, ưu tiên: facts tường minh (ERP/người
 * dùng) > cụm dò trong câu (ưu tiên món hàng chính ở đầu câu cho cổng phạm vi
 * và trục loại hàng chính, tránh đích dùng/đồ kèm chặn nhầm hay cướp mã) >
 * thông số parser bóc được.
 */
function extractFacts(table, { text = '', parsed = null, facts = {} } = {}) {
  const out = {};
  const source = {};
  const rejected = [];
  const raw = tidy(text, true);
  const folded = tidy(text, false);
  // Câu CÓ dấu: cụm có dấu phải khớp đúng dấu, cụm không dấu khớp bản bỏ dấu.
  // Câu KHÔNG dấu (tờ khai Oz, người gõ vội): mọi cụm khớp bản bỏ dấu — nếu
  // không, "xi lanh khi nen" không bao giờ gặp "xi lanh khí nén" trong bảng.
  const queryHasDiacritics = hasDiacritics(text);
  const hit = (p) => (p.cjk
    ? raw.includes(p.key)
    : queryHasDiacritics ? (p.dia ? raw : folded).includes(` ${p.key} `) : folded.includes(` ${p.folded} `));

  // Chỉ kích hoạt cơ chế tách head/tail cho bảng có cổng phạm vi / độc lập (*Scope / standalone*).
  // Bảng không có cổng phạm vi (vd 8536 đã CEO duyệt với quy tắc ghép GIR 3(b) preferOnConflict="plugSocket")
  // giữ nguyên 100% hành vi quét toàn câu để không phá hồi quy hàng ghép.
  const hasScopeOrStandaloneGate = table.inputs.some(isScopeOrStandaloneGate);
  const tableHasParts = table.inputs.some((i) => /part/i.test(i.attribute)
    || (Array.isArray(i.domain) && i.domain.some((d) => /^parts?$/i.test(d))));
  const headSegments = hasScopeOrStandaloneGate ? buildHeadSegments(text, queryHasDiacritics) : [];
  const matchHeadForSeg = (seg) => {
    const byAttr = new Map();
    let anyHead = false;
    let positiveHead = false;
    for (const inp of table.inputs) {
      if (inp.type !== 'enum') continue;
      const best = [];
      for (const [value, phrases] of Object.entries(inp._detect || {})) {
        let len = 0;
        for (const p of phrases) {
          if (hitInSegmentHead(p, seg, queryHasDiacritics)) {
            len = Math.max(len, (queryHasDiacritics ? p.key : p.folded).length);
          }
        }
        if (len) best.push({ value, len });
      }
      if (best.length) {
        byAttr.set(inp.attribute, best);
        anyHead = true;
        // Chỉ tính món hàng chính tích cực (loại trừ thuộc tính thuần thông số điện áp/dòng/khối lượng như panelVoltage "220V").
        if (inp.assumeIfUnknown == null && !SPEC_ONLY_ATTR_RE.test(inp.attribute)) positiveHead = true;
      }
    }
    return { byAttr, anyHead, positiveHead };
  };

  let headScan = headSegments.length ? matchHeadForSeg(headSegments[0]) : { byAttr: new Map(), anyHead: false, positiveHead: false };
  // Mẫu "Mã hiệu/Tên tiếng Anh — Mô tả tiếng Việt": nếu vế đầu chỉ là mã hiệu trần chưa khớp gì, đọc món chính ở vế kế tiếp.
  if (!headScan.anyHead && headSegments.length > 1) {
    const nextScan = matchHeadForSeg(headSegments[1]);
    if (nextScan.anyHead) headScan = nextScan;
  }

  let sawTargetOnlySubject = false;
  let sawDirectSubject = false;
  for (const inp of table.inputs) {
    const a = inp.attribute;
    // 1. tường minh
    if (facts && facts[a] != null && String(facts[a]).trim() !== '') {
      if (inp.type === 'number') {
        const n = toNumber(facts[a]);
        if (n != null) {
          out[a] = n;
          source[a] = 'explicit';
          continue;
        }
        rejected.push({ attribute: a, value: facts[a], reason: 'NOT_A_NUMBER', ...(inp.unit ? { unit: inp.unit } : {}) });
      } else {
        const v = coerceEnumFact(inp, facts[a]);
        if (v != null) {
          out[a] = v;
          source[a] = 'explicit';
          continue;
        }
        rejected.push({ attribute: a, value: facts[a], reason: 'NOT_IN_OPTIONS', optionsVi: optionsViOf(inp) });
      }
    }
    // 2. dò cụm trong câu (enum)
    if (inp.type === 'enum') {
      const isGate = isScopeOrStandaloneGate(inp);
      const headFirst = hasScopeOrStandaloneGate && (isGate || PRIMARY_SUBJECT_ATTR_RE.test(a));
      const headBest = headFirst ? headScan.byAttr.get(a) : null;
      if (headBest && headBest.length) {
        const chosen = pickFromBest(inp, [...headBest]);
        if (chosen != null) {
          out[a] = chosen;
          source[a] = 'detect';
          if (inp.assumeIfUnknown == null && !SPEC_ONLY_ATTR_RE.test(a)) sawDirectSubject = true;
          continue;
        }
        // Hai giá trị mâu thuẫn ngay trong head → hỏi, không để tail đảo kết quả.
      } else if (!(isGate && headScan.positiveHead)) {
        // Khi món chính đầu câu đã khớp rõ thuộc tính nghiệp vụ của nhóm (positiveHead),
        // không để cụm ngoại phạm vi ở phần đồ kèm/đích dùng (tail) chặn nhầm hàng thật.
        const guardTarget = hasScopeOrStandaloneGate && !tableHasParts && inp.assumeIfUnknown == null && !SPEC_ONLY_ATTR_RE.test(a);
        const best = [];
        for (const [value, phrases] of Object.entries(inp._detect || {})) {
          let len = 0;
          for (const p of phrases) {
            if (guardTarget) {
              const kind = classifyFullHit(p, raw, folded, queryHasDiacritics);
              if (kind === 'direct') {
                len = Math.max(len, (queryHasDiacritics ? p.key : p.folded).length);
              } else if (kind === 'targetOnly') {
                sawTargetOnlySubject = true;
              }
            } else if (hit(p)) {
              len = Math.max(len, (queryHasDiacritics ? p.key : p.folded).length);
            }
          }
          if (len) best.push({ value, len });
        }
        const chosen = pickFromBest(inp, best);
        if (chosen != null) {
          out[a] = chosen;
          source[a] = 'detect';
          if (guardTarget) sawDirectSubject = true;
          continue;
        }
      }
    }
    // 3. thông số parser
    if (inp.type === 'number' && inp.fromSpec && parsed?.specs?.length) {
      const spec = parsed.specs.find((s) => s.dimension === inp.fromSpec);
      if (spec) {
        const v = convert(spec.value, spec.unit, inp.unit);
        if (v != null) {
          out[a] = v;
          source[a] = 'spec';
          continue;
        }
      }
    }
    // 4. giả định khi bảng cho phép (nhánh hiếm: "chưa gia công thêm")
    if (inp.assumeIfUnknown != null) {
      out[a] = inp.assumeIfUnknown;
      source[a] = 'assumed';
    }
  }

  // Nhóm KHÔNG có nhánh bộ phận (như 8471): nếu món hàng đầu câu không khớp bất kỳ sản phẩm nào của nhóm,
  // và tên thiết bị của nhóm CHỈ xuất hiện sau giới từ đồ chứa/bộ phận ("đựng máy tính xách tay", "của/trong bàn phím")
  // → chặn sạch ở cổng phạm vi (partOrBoundary) thay vì chốt giả hay để lọt ứng viên.
  if (hasScopeOrStandaloneGate && !tableHasParts && !headScan.positiveHead && !sawDirectSubject && sawTargetOnlySubject) {
    const scopeInp = table.inputs.find((i) => isScopeOrStandaloneGate(i) && i.domain.includes('partOrBoundary'));
    if (scopeInp && source[scopeInp.attribute] === 'assumed') {
      out[scopeInp.attribute] = 'partOrBoundary';
      source[scopeInp.attribute] = 'detect';
    }
  }
  return { facts: out, source, rejected };
}

/* ---------------- đánh giá ---------------- */

function condState(cond, value) {
  if (value === undefined) return 'unknown';
  if (cond && typeof cond === 'object') {
    // {in:[...]} áp cho cả enum chữ (vehicleClass, radiatorPartKind…) — xét TRƯỚC khi ép số,
    // nếu không giá trị chữ bị coi là "unknown" và luật treo mãi ở trạng thái khả dĩ.
    if (Array.isArray(cond.in)) return cond.in.map(String).includes(String(value)) ? 'ok' : 'fail';
    const n = toNumber(value);
    if (n == null) return 'unknown';
    if (cond.gte != null && !(n >= cond.gte)) return 'fail';
    if (cond.gt != null && !(n > cond.gt)) return 'fail';
    if (cond.lte != null && !(n <= cond.lte)) return 'fail';
    if (cond.lt != null && !(n < cond.lt)) return 'fail';
    if (cond.eq != null && !(n === cond.eq)) return 'fail';
    return 'ok';
  }
  return String(value) === String(cond) ? 'ok' : 'fail';
}

function ruleState(rule, facts) {
  let unknown = [];
  for (const [attr, cond] of Object.entries(rule.when || {})) {
    const st = condState(cond, facts[attr]);
    if (st === 'fail') return { state: 'impossible', unknown: [] };
    if (st === 'unknown') unknown.push(attr);
  }
  return unknown.length ? { state: 'possible', unknown } : { state: 'matched', unknown: [] };
}

/**
 * Phân giải một nhóm tới lá.
 * @returns {{status:'NO_TABLE'|'RESOLVED'|'INSUFFICIENT'|'NARROWED', ...}}
 */
function resolveHeading(heading, input = {}) {
  const table = loadTable(heading);
  if (!table) return { status: 'NO_TABLE', heading: String(heading).slice(0, 4) };
  const { facts, source, rejected } = extractFacts(table, input);

  const states = table.rules.map((r) => ({ rule: r, ...ruleState(r, facts) }));
  const alive = states.filter((s) => s.state !== 'impossible');
  const base = {
    heading: table.heading,
    titleVi: table.titleVi || null,
    essenceTestVi: table.essenceTestVi || null,
    tableVerified: table.verified === true,
    factsUsed: facts,
    factSources: source,
    // Câu trả lời không quy đổi được — trả lại kèm lựa chọn hợp lệ để hỏi lại đúng.
    rejectedFacts: rejected,
  };
  if (!alive.length) {
    return { ...base, status: 'NARROWED', narrowed: [], missingFacts: [], trace: [] };
  }
  const topPriority = Math.max(...alive.map((s) => s.rule.priority || 0));
  const top = alive.filter((s) => (s.rule.priority || 0) === topPriority);
  const matchedTop = top.find((s) => s.state === 'matched');

  if (matchedTop && top.every((s) => s.state === 'matched' || s.rule.hs === matchedTop.rule.hs)) {
    const r = matchedTop.rule;
    return {
      ...base,
      status: 'RESOLVED',
      hs: r.hs,
      ruleId: r.id,
      gir: r.gir || 'GIR 6',
      reasonVi: r.reasonVi || null,
      source: r.source || table.sourceVi || null,
      narrowed: [...new Set(alive.map((s) => s.rule.hs))],
      missingFacts: [],
      trace: [{ ruleId: r.id, when: r.when, hs: r.hs, reasonVi: r.reasonVi, source: r.source || table.sourceVi || null }],
    };
  }

  // Còn luật ưu tiên cao chưa khớp vì thiếu dữ kiện → hỏi đúng những dữ kiện đó.
  const need = new Set();
  for (const s of alive) if (s.state === 'possible') for (const a of s.unknown) need.add(a);
  const missingFacts = table.inputs
    .filter((inp) => need.has(inp.attribute))
    .map((inp) => ({
      attribute: inp.attribute,
      labelVi: inp.labelVi,
      questionVi: inp.questionVi,
      type: inp.type,
      ...(inp.unit ? { unit: inp.unit } : {}),
      ...(inp.domain ? { domain: inp.domain, optionsVi: optionsViOf(inp) } : {}),
    }));
  return {
    ...base,
    status: missingFacts.length ? 'INSUFFICIENT' : 'NARROWED',
    narrowed: [...new Set(alive.map((s) => s.rule.hs))],
    missingFacts,
    // Hỏi TỪNG câu theo thứ tự khai báo trong bảng — câu đầu thường là câu gạn
    // nhánh (nguyên chiếc hay bộ phận?), trả lời xong các câu sau tự rụng.
    askNextVi: missingFacts[0]?.questionVi || null,
    trace: [],
  };
}

/** Kết quả bảng → hình dạng `resolver` mà lib/gir.js đã hiểu (RULE_TABLE chỉ khi verified). */
function toResolverShape(decision) {
  if (!decision || decision.status !== 'RESOLVED') return null;
  return {
    status: 'RESOLVED',
    group: `heading:${decision.heading}`,
    decidedHs: decision.hs,
    gir: decision.gir,
    reasonVi: decision.reasonVi,
    tableVerified: decision.tableVerified,
    trace: [{ ruleId: decision.ruleId, source: decision.source || `data/decision-tables/${decision.heading}.json` }],
  };
}

/**
 * TƯ VẤN từ bảng CHƯA DUYỆT (CEO 10/10/2026, ca tấm ốp gầm Leapmotor xếp 8708.29.95 thay vì 8708.99.62).
 *
 * Bảng verified=false không được ghi đè mã (D-2), nhưng trước đây classify/engine-loop BỎ HẲN nó —
 * tri thức đã soạn nằm chết cho tới khi CEO duyệt. Nay: bảng chưa duyệt mà RESOLVED trong CÙNG NHÓM
 * 4 số với mã đã chọn → trả gói tư vấn (advisory): không đổi mã, chỉ (1) gắn cảnh báo khi khác mã,
 * (2) đưa vào gói đối chiếu / vòng 2 để chuyên viên xem. Bảng verified → null (đi đường override).
 * @param {object} dec  kết quả resolveHeading
 * @param {string} chosenHs  mã (6 hoặc 8 số) AI/engine đã chọn
 * @param {object|null} taxData  để chặn mã lá không còn trong biểu thuế
 */
function advisoryFromDecision(dec, chosenHs, taxData = null) {
  const hs = String(chosenHs || '').replace(/\D/g, '');
  if (!dec || dec.status !== 'RESOLVED' || dec.tableVerified || !dec.hs || hs.length < 4) return null;
  if (taxData && !taxData[dec.hs]) return null;
  if (dec.hs.slice(0, 4) !== hs.slice(0, 4)) return null;
  const agrees = hs.length >= 8 ? dec.hs === hs : dec.hs.startsWith(hs);
  // Chỉ nêu giả định mà luật đã khớp THẬT SỰ dựa vào (when), không liệt kê mọi assumeIfUnknown của bảng.
  const usedAttrs = new Set(Object.keys(dec.trace?.[0]?.when || {}));
  const assumedFacts = Object.entries(dec.factSources || {}).filter(([a, s]) => s === 'assumed' && usedAttrs.has(a)).map(([a]) => a);
  const assumedVi = assumedFacts.length ? ` (giả định: ${assumedFacts.map((a) => `${a}=${dec.factsUsed?.[a]}`).join(', ')})` : '';
  const noteVi = agrees
    ? `Bảng quyết định nhóm ${dec.heading} (chưa CEO duyệt — chỉ tư vấn) cũng chỉ về ${dec.hs}${assumedVi}.`
    : `Bảng quyết định nhóm ${dec.heading} (chưa CEO duyệt — chỉ tư vấn, không đổi mã) chỉ về ${dec.hs}: ${dec.reasonVi || ''}${assumedVi} — khác mã đã chọn ${hs}; chỉ để tham khảo, không phải cờ cần chuyên viên.`;
  return {
    heading: dec.heading,
    hs: dec.hs,
    ruleId: dec.ruleId || null,
    reasonVi: dec.reasonVi || null,
    source: dec.source || null,
    tableVerified: false,
    basis: 'HEURISTIC',
    agrees,
    chosenHs: hs,
    factsUsed: dec.factsUsed || {},
    factSources: dec.factSources || {},
    assumedFacts,
    noteVi,
  };
}

/** resolveHeading + advisoryFromDecision gộp một bước (dùng khi chưa có dec). */
function adviseHeading(chosenHs, input = {}, { taxData = null } = {}) {
  const hs = String(chosenHs || '').replace(/\D/g, '');
  if (hs.length < 4) return null;
  let dec = null;
  try { dec = resolveHeading(hs.slice(0, 4), input); } catch { dec = null; }
  return advisoryFromDecision(dec, hs, taxData);
}

/** Mọi lá của nhóm có đường tới chưa? Dùng cho test và dict:check. */
function tableCoverage(heading, taxData) {
  const h = String(heading).slice(0, 4);
  const table = loadTable(h);
  const leaves = Object.keys(taxData).filter((k) => /^\d{8}$/.test(k) && k.startsWith(h)).sort();
  if (!table) return { heading: h, hasTable: false, leaves, covered: [], missingHs: leaves, badHs: [] };
  const targets = new Set(table.rules.map((r) => r.hs));
  const covered = leaves.filter((hs) => targets.has(hs));
  const badHs = [...targets].filter((hs) => !leaves.includes(hs));
  return { heading: h, hasTable: true, leaves, covered, missingHs: leaves.filter((hs) => !targets.has(hs)), badHs };
}

/**
 * CỬA NGHIỆM THU BẰNG DỮ LIỆU THẬT (2026-09-18).
 *
 * Bài học: 26 bảng đầu tiên qua mọi test tự viết (ca "kiểm r-x" + facts) mà
 * đem 305 tên hàng thật trong tờ khai Oz vào thì chốt được 3. Bảng chép cấu
 * trúc biểu thuế thì đúng, nhưng không NHẬN RA hàng — vô dụng với người khai.
 *
 * Chế độ "oz": nhóm có ≥ 3 cụm tờ khai Oz (count ≥ 2) → bảng phải CHỐT được
 *   ≥ 50 % cụm, và không được chốt lệch tiền lệ tập trung (share ≥ 0,8, ≥ 3
 *   tờ khai). Cụm là tên hàng người khai gõ thật, không ai sửa được để qua.
 * Chế độ "text": nhóm Oz không có tờ khai → ca kiểm CHỈ BẰNG CÂU CHỮ (không
 *   facts) phải chốt đúng ≥ 60 % số lá. Ca có facts không tính — facts là
 *   thứ bảng tự nói với chính nó.
 */
function acceptanceGate(heading, { aliases = [], cases = [], taxData, parse = null } = {}) {
  const h = String(heading).slice(0, 4);
  const leaves = Object.keys(taxData || {}).filter((k) => /^\d{8}$/.test(k) && k.startsWith(h));
  const parsed = (text) => (parse ? parse(text) : null);
  const phrases = aliases.filter((a) => String(a.hsCode || '').startsWith(h) && (a.count || 0) >= 2);
  if (phrases.length >= 3) {
    let resolved = 0;
    const disagree = [];
    const unresolved = [];
    for (const a of phrases) {
      const r = resolveHeading(h, { text: a.phrase, parsed: parsed(a.phrase) });
      if (r.status === 'RESOLVED') {
        resolved++;
        if (r.hs !== a.hsCode && (a.share || 0) >= 0.8 && (a.count || 0) >= 3) disagree.push({ phrase: a.phrase, table: r.hs, oz: a.hsCode, count: a.count });
      } else unresolved.push({ phrase: a.phrase, count: a.count, ask: (r.missingFacts || []).map((m) => m.attribute) });
    }
    const ratio = resolved / phrases.length;
    return { heading: h, mode: 'oz', n: phrases.length, resolved, ratio, disagree, unresolved: unresolved.sort((x, y) => y.count - x.count), pass: ratio >= 0.5 && disagree.length === 0, thresholdVi: 'chốt ≥ 50 % cụm tờ khai Oz, không lệch tiền lệ tập trung' };
  }
  const textCases = cases.filter((c) => c.heading === h && c.expectHs && String(c.text || '').trim() && !(c.facts && Object.keys(c.facts).length));
  const hit = new Set();
  const wrong = [];
  for (const c of textCases) {
    const r = resolveHeading(h, { text: c.text, parsed: parsed(c.text) });
    if (r.status === 'RESOLVED' && r.hs === c.expectHs) hit.add(c.expectHs);
    else wrong.push({ id: c.id, text: c.text, got: r.status === 'RESOLVED' ? r.hs : r.status });
  }
  const ratio = leaves.length ? hit.size / leaves.length : 0;
  return { heading: h, mode: 'text', n: textCases.length, leaves: leaves.length, resolved: hit.size, ratio, wrong, missingLeaves: leaves.filter((l) => !hit.has(l)), pass: ratio >= 0.6, thresholdVi: 'ca chỉ bằng câu chữ (không facts) chốt đúng ≥ 60 % số lá' };
}

/** Kiểm cấu trúc một bảng; trả danh sách lỗi (rỗng = hợp lệ). */
function validateTable(table, taxData) {
  const errors = [];
  if (!/^\d{4}$/.test(String(table.heading || ''))) errors.push('heading phải là 4 số');
  if (!table.essenceTestVi) errors.push('thiếu essenceTestVi');
  if (!table.sourceVi) errors.push('thiếu sourceVi');
  if (typeof table.verified !== 'boolean') errors.push('verified phải là true/false');
  const inputs = new Map((table.inputs || []).map((i) => [i.attribute, i]));
  for (const inp of table.inputs || []) {
    if (!inp.questionVi) errors.push(`input ${inp.attribute}: thiếu questionVi`);
    if (inp.type === 'enum' && (!Array.isArray(inp.domain) || inp.domain.length < 2)) errors.push(`input ${inp.attribute}: enum cần domain ≥ 2 giá trị`);
    if (inp.type === 'number' && !inp.unit && inp.fromSpec) errors.push(`input ${inp.attribute}: number lấy từ spec cần unit`);
    if (inp.assumeIfUnknown != null && inp.domain && !inp.domain.includes(inp.assumeIfUnknown)) errors.push(`input ${inp.attribute}: assumeIfUnknown ngoài domain`);
  }
  const ids = new Set();
  for (const r of table.rules || []) {
    if (!r.id) errors.push('luật thiếu id');
    if (ids.has(r.id)) errors.push(`luật ${r.id}: id trùng`);
    ids.add(r.id);
    if (!/^\d{8}$/.test(String(r.hs || ''))) errors.push(`luật ${r.id}: hs phải 8 số`);
    else if (taxData && !taxData[r.hs]) errors.push(`luật ${r.id}: mã ${r.hs} không có trong biểu thuế`);
    else if (!String(r.hs).startsWith(String(table.heading))) errors.push(`luật ${r.id}: mã ${r.hs} ngoài nhóm`);
    if (!r.reasonVi) errors.push(`luật ${r.id}: thiếu reasonVi`);
    for (const [attr, cond] of Object.entries(r.when || {})) {
      const inp = inputs.get(attr);
      if (!inp) {
        errors.push(`luật ${r.id}: điều kiện trên thuộc tính chưa khai báo "${attr}"`);
        continue;
      }
      if (inp.type === 'enum' && typeof cond === 'string' && inp.domain && !inp.domain.includes(cond)) errors.push(`luật ${r.id}: "${attr}=${cond}" ngoài domain`);
      if (inp.type === 'enum' && cond && typeof cond === 'object') {
        if (!Array.isArray(cond.in) || !cond.in.length) errors.push(`luật ${r.id}: thuộc tính enum "${attr}" chỉ nhận chuỗi hoặc {in:[…]}`);
        else for (const v of cond.in) if (inp.domain && !inp.domain.includes(v)) errors.push(`luật ${r.id}: "${attr} in ${v}" ngoài domain`);
      }
      if (inp.type === 'number' && (typeof cond !== 'object' || cond === null)) errors.push(`luật ${r.id}: thuộc tính số "${attr}" cần điều kiện {gte|gt|lte|lt|eq}`);
    }
  }
  return errors;
}

/** Reset cache — dùng trong test khi đổi HS_DATA_DIR. */
function _reset() {
  cache.clear();
  listCache = null;
  registryCache = null;
}

module.exports = { coerceEnumFact, optionsViOf, loadTable, listTables, resolveHeading, extractFacts, toResolverShape, advisoryFromDecision, adviseHeading, tableCoverage, validateTable, acceptanceGate, datBoLocLuatQuyetDinh, _reset };
