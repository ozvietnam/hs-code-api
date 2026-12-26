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
/** Dạng NFC, bỏ dấu và hạ chữ từng ký tự một: vị trí mọi ký tự giữ nguyên. */
const phang = (s) => s.normalize('NFC').replace(/[^\0-\x7f]/g, (c) => removeDiacritics(c)[0] || ' ').toLowerCase();
/** Hạ chữ, thay ký tự lạ bằng khoảng trắng; giữ dấu nếu keep=true. */
function tidy(s, keep) {
  const base = keep ? String(s || '').normalize('NFC') : removeDiacritics(s);
  // Giữ "." "," chỉ khi nằm GIỮA hai chữ số (3.5mm, 0,8 ly). Dấu câu cuối cụm
  // ("…đóng ngắt mạch tự động, loại hộp đúc") trước đây dính vào từ ("động,")
  // làm cụm "ngắt mạch tự động" không bao giờ khớp ranh giới từ.
  return ` ${base.toLowerCase().replace(/[^\p{L}\p{N}.,]/gu, ' ').replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

// Dấu KHÔNG ngăn ý: nằm giữa hai con số ("220V/380V", "10-16A"), gạch nối và dấu nháy dính liền hai bên ("pick-up").
const DAU_NOI_RE = /(?<=\d\p{L}{0,3}\s?)[-–~/](?=\s?\d)|(?<=[\p{L}\p{N}])[-‐‑'’](?=[\p{L}\p{N}])|[\p{M}\p{Cf}]/gu;
// Mọi dấu còn lại đều ngăn ý, kể cả xuống dòng; trừ "." "," nằm giữa hai chữ số (3.5mm, 0,8 ly).
const DAU_NGAN_RE = /(?<!\d)[.,]|[.,](?!\d)|[^\p{L}\p{N}\s.,]|[\t\n\v\f\r\u2028\u2029]/gu;
// Lời phủ định: chữ phủ định, sau đó chỉ có chữ đệm rồi tới cụm ("không phải loại dùng cho xe tải"). Chữ khác chen vào thì phủ định thuộc về
// chữ đó ("không lốp xe tải" vẫn là xe tải). "Chân không", "hàng không", "không khí" không phải phủ định; "chưa dùng" là hàng mới.
const PHU_DINH = new Set('chưa không khong ko not without'.split(' ')); // "chua" chỉ là "chưa" trong câu gõ không dấu
const KHONG_PHU_DINH_RE = /^chan khong|khong khi$|chua dung$|^hang khong (?!co|phai|duoc|dung|kem|bao)/;
const CHU_DEM = new Set('có đi được bao gồm gắn kèm theo phải là loại dùng cho để của hàng chiếc cái bộ cụm bánh xe'.split(' ').flatMap((x) => [x, removeDiacritics(x)]));
/**
 * Đọc chữ của khách một lần: `chu` y như tidy(text, true), `bo` là bản bỏ dấu cùng vị trí, `vach` có ";" ở đầu mỗi vế, `phu` là những chỗ mà
 * cụm bắt đầu từ đó bị phủ định. Hết vế thì hết phủ định, trừ ":" và dấu mở ngoặc.
 */
function docKhach(text) {
  const khongDau = !hasDiacritics(text);
  const tu = text.normalize('NFC').toLowerCase().replace(DAU_NOI_RE, ' ').replace(DAU_NGAN_RE, (d) => (/[:：(（[【{=]/.test(d) ? ' : ' : ' ; ')).split(/\s+/).filter(Boolean);
  const phu = new Set();
  let [chu, vach, dau, bac] = ['', '', ';', false];
  tu.forEach((t, k) => {
    if (t === ';' || t === ':') { dau = ';'; bac = bac && t === ':'; return; }
    if (bac) phu.add(chu.length);
    chu += ` ${t}`;
    vach += dau.padEnd(t.length + 1);
    dau = '';
    bac = PHU_DINH.has(t) || (khongDau && t === 'chua') ? !KHONG_PHU_DINH_RE.test(phang(`${tu[k - 1]} ${t} ${tu[k + 1]}`)) : bac && CHU_DEM.has(t);
  });
  chu += ' ';
  return { chu, bo: phang(chu), khongDau, vach, phu };
}
/**
 * Khách nói cụm này tới đâu: 0 không nói hay phủ định; 1 cụm bắc qua dấu câu từ giữa một vế ("phanh đĩa, phanh hơi" có "đĩa phanh"); 2 bắc
 * qua dấu câu từ đầu vế ("Cầu chì (thủy tinh)" có "cầu chì thủy tinh"); 3 nói liền.
 */
function mucNoi({ chu, bo, khongDau, vach, phu }, p) {
  const trong = p.cjk || (p.dia && !khongDau) ? chu : bo;
  const kim = p.cjk ? p.key : ` ${khongDau ? p.folded : p.key} `;
  let muc = 0;
  for (let i = trong.indexOf(kim); i >= 0 && muc < 3; i = trong.indexOf(kim, i + 1)) {
    if (p.cjk ? /[未没沒无無不非]有?$/u.test(chu.slice(Math.max(0, i - 2), i)) : phu.has(i)) continue;
    muc = Math.max(muc, !vach.slice(i + 1, i + kim.length - 1).includes(';') ? 3 : vach[i] === ';' ? 2 : 1);
  }
  return muc;
}
/**
 * Đọc hai lượt rồi so, `chot(n)` là giá trị đọc được từ các cụm có mức từ n (undefined: không có; null: trái nhau). Lượt một nhận mọi cụm. Lượt
 * hai chỉ nhận cụm nói liền, không ra thì nhận thêm cụm bắc qua dấu từ đầu vế. Hai lượt khác nhau thì CHUA_RO. Bảng nháp chỉ có lượt một.
 */
const CHUA_RO = Symbol('chưa rõ');
function haiLuot(inp, chot) {
  const xuyen = chot(1);
  return !inp._daDuyet || (chot(3) ?? chot(2)) === xuyen ? xuyen : CHUA_RO;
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
    const ra = {
      ...inp,
      type,
      domain,
      labelVi: inp.labelVi || def.labelVi || inp.attribute,
      questionVi: inp.questionVi || def.questionVi || `${inp.labelVi || def.labelVi || inp.attribute}?`,
      _detect: detect,
      _daDuyet: raw.verified === true,
    };
    ra._cau = [phang(ra.questionVi), phang(ra.labelVi)]; // cho tachCauHoi, cùng các ô xếp từ dài tới ngắn
    ra._o = (optionsViOf(ra) || []).map((o) => ({ value: o.value, chu: phang(o.labelVi).replace(/^[^a-z0-9]+/, '') })).sort((x, y) => y.chu.length - x.chu.length);
    return ra;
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
  const chu = String(v ?? '').replace(',', '.').replace(/[^\d.-]/g, ''); const n = Number(chu);
  return /\d/.test(chu) && Number.isFinite(n) ? n : null; // "không biết" không có chữ số nào: không phải là 0
}

/** Khách đáp câu hỏi số bằng một khoảng ("dưới 16", "16-32A", "từ 16A trở lên") → [{op, value}]; đáp một con số thì null. */
function khoangKhachDap(v, donVi) {
  if (typeof v !== 'string') return null;
  const t = v.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200);
  const re = new RegExp(`\\d+(?:[.,]\\d+)?(?:\\s*${String(donVi || '').toLowerCase().replace(/[^\p{L}\p{N}/]/gu, '\\$&')}(?!\\p{L}))?`, 'gu');
  for (const m of [...t.matchAll(re)].reverse()) {
    const g = require('./khoang-so').gioiHanQuanh(t, m.index, m.index + m[0].length, toNumber(m[0]), !hasDiacritics(t));
    if (g) return g;
  }
  return null;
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
  const khach = docKhach(v); // cùng phép đọc với extractFacts
  const value = haiLuot(inp, (muc) => {
    const hits = Object.entries(inp._detect || {}).filter(([, phrases]) => phrases.some((p) => mucNoi(khach, p) >= muc)).map(([x]) => x);
    return hits.length > 1 ? null : hits[0];
  });
  return typeof value === 'string' ? value : null;
}

/**
 * Cổng và ERP gửi câu trả lời bằng chữ: "<câu hỏi>: <ô đã chọn>", câu hỏi có khi bị cắt ở 60 tới 200 ký tự. Câu hỏi là chữ của bảng, kể ra
 * mọi lựa chọn, không phải lời khách: trùng từ 50 ký tự đầu (cùng ngưỡng với cungGon ở doc-tra-loi-bo-sung) hay trọn câu thì bỏ khỏi chữ
 * tả hàng. Ngay sau nó đúng trọn một ô thì đó là câu trả lời. "<tên câu hỏi>: ..." chỉ là câu hỏi khi phía sau đúng một ô.
 */
function tachCauHoi(table, text) {
  let [con, chu] = [text, phang(text)];
  const dap = {};
  for (const { attribute, _cau, _o } of table.inputs) for (const cau of _cau) {
    for (let i = chu.indexOf(cau.slice(0, 50)); i >= 0; i = chu.indexOf(cau.slice(0, 50), i + 1)) {
      let j = i;
      while (j - i < cau.length && chu[j] === cau[j - i]) j += 1;
      const [, dau, sau] = /^([^a-z0-9]*)([^]*)$/.exec(chu.slice(j, j + 400));
      const o = _o.find((x) => sau.startsWith(x.chu) && /^(?:[^a-z0-9]|.[ \t]*(?:[^a-z0-9 \t]|$))/.test(sau.slice(x.chu.length - 1)));
      if (cau === _cau[1] && !(o && dau.trim())) continue;
      if (o) dap[attribute] = o.value;
      con = `${con.slice(0, i)}\n${con.slice(j)}`;
      chu = `${chu.slice(0, i)}\n${chu.slice(j)}`;
    }
  }
  return { con, dap };
}

/**
 * Gom dữ kiện cho một bảng từ ba nguồn, ưu tiên: facts tường minh (ERP/người
 * dùng) > cụm dò trong câu > thông số parser bóc được.
 */
function extractFacts(table, { text = '', parsed = null, facts = {} } = {}) {
  const gioiHan = {}; // số khách ghi là một khoảng ("dưới 16A") — xem condState
  const out = {};
  const source = {};
  const rejected = [];
  text = String(text || '').normalize('NFC');
  const { con, dap } = tachCauHoi(table, text);
  if (parsed && con !== text) parsed = require('./query-parse').parseCommodityQuery(con); // câu hỏi về số có ghi sẵn ngưỡng ("<16 / 16–32 A")
  // Câu CÓ dấu: cụm có dấu phải khớp đúng dấu, cụm không dấu khớp bản bỏ dấu.
  // Câu KHÔNG dấu (tờ khai Oz, người gõ vội): mọi cụm khớp bản bỏ dấu — nếu
  // không, "xi lanh khi nen" không bao giờ gặp "xi lanh khí nén" trong bảng.
  const khach = docKhach(con);

  for (const inp of table.inputs) {
    const a = inp.attribute;
    // 1. tường minh
    if (facts && facts[a] != null && String(facts[a]).trim() !== '') {
      if (inp.type === 'number') {
        const khoang = khoangKhachDap(facts[a], inp.unit);
        const n = khoang ? khoang[khoang.length - 1].value : toNumber(facts[a]);
        if (n != null) {
          out[a] = n;
          source[a] = 'explicit';
          if (khoang) gioiHan[a] = khoang;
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
    if (dap[a] !== undefined) {
      out[a] = dap[a];
      source[a] = 'explicit';
      continue;
    }
    // 2. dò cụm trong câu (enum)
    if (inp.type === 'enum') {
      // Mỗi giá trị ghi độ dài cụm dài nhất đã khớp. "vòng bi côn" khớp cả
      // ball ("vòng bi") lẫn taperedRoller ("vòng bi côn"): cụm dài hơn là cụ
      // thể hơn → thắng. Chỉ khi hai giá trị khớp cụm dài bằng nhau mới là
      // mâu thuẫn thật (hoặc dùng preferOnConflict).
      const cum = Object.entries(inp._detect || {}).flatMap(([value, phrases]) => phrases.map((p) => ({ value, muc: mucNoi(khach, p), len: (khach.khongDau ? p.folded : p.key).length })))
        .filter((x) => x.muc).sort((x, y) => y.len - x.len);
      const value = haiLuot(inp, (muc) => {
        const best = cum.filter((x) => x.muc >= muc);
        // preferOnConflict đi trước cả luật cụm dài: "bộ phớt xi lanh thủy lực" là
        // BỘ PHẬN dù cụm "xi lanh thủy lực" dài hơn "phớt".
        if (best.some((x) => x.value === inp.preferOnConflict)) return inp.preferOnConflict;
        return best.some((x) => x.value !== best[0].value && x.len === best[0].len) ? null : best[0]?.value;
      });
      if (value === CHUA_RO) continue; // chữ khách đọc được hai kiểu: để hỏi, không giả định
      if (value) {
        out[a] = value;
        source[a] = 'detect';
        continue;
      }
      // Hai giá trị khớp cụm dài bằng nhau → mâu thuẫn thật → hỏi.
    }
    // 3. thông số parser
    if (inp.type === 'number' && inp.fromSpec && parsed?.specs?.length) {
      const spec = parsed.specs.find((s) => s.dimension === inp.fromSpec);
      if (spec) {
        const v = convert(spec.value, spec.unit, inp.unit);
        if (v != null) {
          out[a] = v;
          source[a] = 'spec';
          if (spec.gioiHan) gioiHan[a] = spec.gioiHan.map((g) => ({ op: g.op, value: convert(g.value, spec.unit, inp.unit) }));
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
  return { facts: out, source, rejected, gioiHan };
}

/* ---------------- đánh giá ---------------- */

const OP_CUA = { gte: '>=', gt: '>', lte: '<=', lt: '<', eq: '=' };
/**
 * `gioiHan` ([{op, value}]): khách ghi một khoảng chứ không ghi con số. Khoảng nằm trọn trong điều kiện thì khớp, rời hẳn thì loại,
 * chồng lấn thì chưa biết để còn hỏi. "Tối đa 16A" cũng là khoảng: có thể là dòng định mức đúng 16 A nên không được coi là dưới 16 A.
 */
function condState(cond, value, gioiHan = null) {
  if (value === undefined) return 'unknown';
  if (cond && typeof cond === 'object') {
    // {in:[...]} áp cho cả enum chữ (vehicleClass, radiatorPartKind…) — xét TRƯỚC khi ép số,
    // nếu không giá trị chữ bị coi là "unknown" và luật treo mãi ở trạng thái khả dĩ.
    if (Array.isArray(cond.in)) return cond.in.map(String).includes(String(value)) ? 'ok' : 'fail';
    if (gioiHan) {
      const { khoangOp, giaoKhoang, conCua, roiNhau } = require('./khoang-so');
      const f = gioiHan.map((g) => khoangOp(g.op, g.value)).reduce(giaoKhoang);
      const ve = Object.keys(OP_CUA).filter((k) => cond[k] != null).map((k) => khoangOp(OP_CUA[k], cond[k]));
      return ve.some((c) => roiNhau(f, c)) ? 'fail' : ve.every((c) => conCua(f, c)) ? 'ok' : 'unknown';
    }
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

function ruleState(rule, facts, gioiHan = {}) {
  let unknown = [];
  for (const [attr, cond] of Object.entries(rule.when || {})) {
    const st = condState(cond, facts[attr], gioiHan[attr]);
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
  const { facts, source, rejected, gioiHan } = extractFacts(table, input);

  const states = table.rules.map((r) => ({ rule: r, ...ruleState(r, facts, gioiHan) }));
  const alive = states.filter((s) => s.state !== 'impossible');
  const base = {
    heading: table.heading,
    titleVi: table.titleVi || null,
    essenceTestVi: table.essenceTestVi || null,
    tableVerified: table.verified === true,
    factsUsed: facts,
    factSources: source,
    ...(Object.keys(gioiHan).length ? { factBounds: gioiHan } : {}),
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
      giaDinh: Object.keys(source).filter((a) => source[a] === 'assumed' && r.when?.[a] !== undefined), // điều máy giả định mà luật thắng có dùng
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

/**
 * Bảng đã duyệt có được đè lên mã `ma` không. Điều máy giả định không đè được mã đã chọn: luật thắng có dùng giả định thì `ma` phải có luật trong bảng nói rõ
 * là hợp với chính các giả định ấy, khi đó chỗ hai mã khác nhau là điều bảng đọc được. Trái giả định (AI chọn dòng xe tải, bảng giả định xe con), hoặc bảng
 * không nói `ma` hợp hay trái, thì chỉ tư vấn. Chưa có `ma`, hay `ma` mới tới 6 số mà mã của bảng nằm trong đó, thì bảng điền tiếp chứ không đè: giả định dùng được như đã duyệt.
 */
const duocDe = (dec, ma) => dec?.status === 'RESOLVED' && dec.tableVerified === true && (!dec.giaDinh?.length || dec.hs.startsWith(ma || '')
  || loadTable(dec.heading).rules.some((r) => r.hs === ma && dec.giaDinh.every((a) => r.when?.[a] !== undefined && condState(r.when[a], dec.factsUsed[a]) === 'ok')));

/**
 * Bảng đã duyệt không được đè tới 8 số vì còn dựa vào điều giả định, nhưng phân nhóm thì luôn do điều ĐỌC được quyết ("két nước": 8708.91 dù chưa rõ loại xe; test-decision-tables giữ
 * tính chất này cho mọi bảng đã duyệt). Mã AI nằm ngoài phân nhóm ấy thì trả mã 6 số của bảng; không thì null.
 */
const phanNhomTheoBang = (dec, ma) => (dec?.status === 'RESOLVED' && dec.tableVerified === true && !duocDe(dec, ma) && !String(ma).startsWith(dec.hs.slice(0, 6)) ? dec.hs.slice(0, 6) : null);

/**
 * Khách bác điều bảng dùng để ra mã, đọc được hay tự giả định ("không phải két nước", "không phải xe tải"), thì bảng mất đúng điều ấy. Trả các phân nhóm mà phần còn lại còn chỉ tới;
 * null khi khách không bác gì trong đó. `bac` nhận mọi cách gọi của một giá trị ("két nước", "két làm mát", "bộ tản nhiệt"…): khách nói theo tên thường gọi, không theo chữ biểu.
 */
function phanNhomKhiBac(dec, bac) {
  const { inputs, rules } = loadTable(dec.heading); const when = rules.find((r) => r.id === dec.ruleId)?.when || {}; const con = { ...dec.factsUsed };
  const bi = inputs.filter((i) => i.attribute in when && bac((i._detect?.[con[i.attribute]] || []).map((p) => p.raw)));
  if (!bi.length) return null;
  for (const i of bi) delete con[i.attribute];
  return [...new Set(rules.filter((r) => ruleState(r, con, dec.factBounds).state !== 'impossible').map((r) => r.hs.slice(0, 6)))];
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
const loiTuVan = ({ heading, hs, reasonVi, agrees, chosenHs, assumedFacts, factsUsed, tableApproved }, chuaDuyet) => {
  const duyet = tableApproved ? 'dựa vào điều hồ sơ chưa ghi' : chuaDuyet;
  const assumedVi = assumedFacts.length ? ` (giả định: ${assumedFacts.map((a) => `${a}=${factsUsed?.[a]}`).join(', ')})` : '';
  return agrees
    ? `Bảng quyết định nhóm ${heading} (${duyet} — chỉ tư vấn) cũng chỉ về ${hs}${assumedVi}.`
    : `Bảng quyết định nhóm ${heading} (${duyet} — chỉ tư vấn, không đổi mã) chỉ về ${hs}: ${reasonVi || ''}${assumedVi} — khác mã đã chọn ${chosenHs}; chỉ để tham khảo, không phải cờ cần chuyên viên.`;
};
/** Cùng lời tư vấn, viết cho khách: không nêu ai phải duyệt. */
const tuVanChoKhach = (adv) => (adv ? { ...adv, noteVi: loiTuVan(adv, 'chưa duyệt') } : null);

function advisoryFromDecision(dec, chosenHs, taxData = null) {
  const hs = String(chosenHs || '').replace(/\D/g, '');
  if (!dec || dec.status !== 'RESOLVED' || duocDe(dec, hs) || !dec.hs || hs.length < 4) return null;
  if (taxData && !taxData[dec.hs]) return null;
  if (dec.hs.slice(0, 4) !== hs.slice(0, 4)) return null;
  const agrees = hs.length >= 8 ? dec.hs === hs : dec.hs.startsWith(hs);
  const assumedFacts = dec.giaDinh || [];
  const adv = {
    heading: dec.heading,
    hs: dec.hs,
    ruleId: dec.ruleId || null,
    reasonVi: dec.reasonVi || null,
    source: dec.source || null,
    tableVerified: false, // mã này không do bảng đã duyệt chốt; ERP chỉ hiện lời tư vấn khi trường này khác true
    tableApproved: dec.tableVerified === true, // bảng thì đã duyệt, chỉ lần này là tư vấn
    basis: 'HEURISTIC',
    agrees,
    chosenHs: hs,
    factsUsed: dec.factsUsed || {},
    factSources: dec.factSources || {},
    assumedFacts,
  };
  return { ...adv, noteVi: loiTuVan(adv, 'chưa CEO duyệt') };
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

module.exports = { coerceEnumFact, optionsViOf, loadTable, listTables, resolveHeading, extractFacts, duocDe, phanNhomTheoBang, phanNhomKhiBac, toResolverShape, advisoryFromDecision, tuVanChoKhach, adviseHeading, tableCoverage, validateTable, acceptanceGate, datBoLocLuatQuyetDinh, _reset };
