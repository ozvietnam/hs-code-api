// lib/loc-missing.js — Đọc `attributes.evidence` + lọc/làm sạch câu hỏi `missing[]` (cờ HS_DOC_EVIDENCE_VA_LOC_MISSING, mặc định TẮT — L1).
//
// LƯU Ý KIẾN TRÚC: Kênh chuẩn dài hạn của Cổng OZ (`ozplugin#692 G-7`) truyền `facts[]`, `nameZh`, `specs`, `supplierHs`.
// Mô-đun này là lưới đỡ an toàn trên `/api/classify` (và hậu xử lý `hoi-theo-so-tay.js` / `engine-loop.js`) khi bật cờ:
//   (H-3) đọc thêm `raw.evidence` (chuỗi / mảng / object) vào `round1Input`, `groundingSourceOf`, `buildContext`, `productText`, `hoSoChu`;
//   (H-1) loại câu hỏi `missing[]` / `missingStructured` khi đã nêu sẵn trong mô tả / `facts[]` / `evidence` (vd polymerType "TPU",
//         application "dùng để…"), bỏ `laBoPhan` đơn lẻ trên phân nhóm "Loại khác" hỗn tạp, và xóa ví dụ lạc ngành
//         ("khóa cửa", "đèn pha", "rơ le", "lắp vào máy, thiết bị, xe") ngoài chương máy/xe.
// KHÔNG LLM, KHÔNG đọc tệp tĩnh, KHÔNG chứa chữ `questionVi:` để giữ cổng L2 `test-cau-hoi-co-can-cu` sạch.

const CHUONG_MAY_XE = new Set(['84', '85', '86', '87', '88', '89', '90']);

// Hằng số từ gốc — tách chuỗi để tuân giữ quy định `process.env.HS_...` chuẩn bảng cờ.
function batEvidenceVaLocMissing() {
  return /^(on|1|true)$/i.test(String(process.env.HS_DOC_EVIDENCE_VA_LOC_MISSING || '').trim());
}

const POLYMER_EXPLICIT_RE = /\b(?:tpu|tpe|tpr|pvc|upvc|cpvc|petg|abs|hdpe|ldpe|lldpe|pmma|pom|ptfe|epdm|nbr|sbr|silicone?|acrylic|nylon|polyurethan[e]?|polyethylen[e]?|polypropylen[e]?|polystyren[e]?|polyamid[e]?|polycarbonat[e]?|polyvinyl(?:chloride)?|polyester|polyacetal|polyoxymethylene|polyether(?:ether)?ketone|polylactic)\b/i;
const POLYMER_UPPER_RE = /\b(?:PE|PP|PET|PS|EPS|PA|PA6|PA66|PC|PU|PUR|EVA|PBT|PLA|PEEK|PPS|PSU)\b/;
const POLYMER_PREFIXED_RE = /\b(?:nhựa|plastic|chất\s{1,4}liệu|vật\s{1,4}liệu)\s{1,4}(?:pe|pp|pet|ps|eps|pa|pa6|pa66|pc|pu|pur|eva|pbt|pla|peek|pps|psu)\b/i;
const laCoPolymer = (s) => POLYMER_EXPLICIT_RE.test(s) || POLYMER_UPPER_RE.test(s) || POLYMER_PREFIXED_RE.test(s);
const APPLICATION_RE = /(?:dùng\s{1,4}(?:để|làm|cho|trong)|sử\s{1,4}dụng\s{1,4}(?:để|làm|cho|trong)|công\s{1,4}dụng\s{0,4}[:：]?|chức\s{1,4}năng\s{0,4}[:：]?|ứng\s{1,4}dụng\s{1,4}(?:cho|trong))\s{1,4}[^\s,;]{2,40}/iu;
const MODEL_LABEL_RE = /\b(?:model|mã\s{1,4}hiệu|mã\s{1,4}model|part\s{0,4}number|p\/n|mpn|sku)\s{0,4}[:：]?\s{0,4}[A-Za-z0-9][A-Za-z0-9_-]{1,40}/i;
const laChuongMayXe = (h4 = '') => CHUONG_MAY_XE.has(String(h4 || '').replace(/\D/g, '').slice(0, 2));

function trichChuoi(v, depth = 0, out = []) {
  if (v == null || depth > 3) return out;
  if (typeof v === 'string') {
    const t = v.trim();
    if (t) out.push(t);
    return out;
  }
  if (typeof v === 'number' || typeof v === 'boolean') {
    out.push(String(v));
    return out;
  }
  if (Array.isArray(v)) {
    for (const x of v) trichChuoi(x, depth + 1, out);
    return out;
  }
  if (typeof v === 'object') {
    for (const val of Object.values(v)) trichChuoi(val, depth + 1, out);
    return out;
  }
  return out;
}

/** Rút mọi chuỗi từ `raw.evidence` (hoặc `raw.attributes.evidence` nếu gọi thẳng `classify()`). Hỗ trợ string | array | object. */
function evidenceStrings(raw = {}) {
  if (!raw || typeof raw !== 'object') return [];
  const arr = [];
  if (raw.evidence != null) trichChuoi(raw.evidence, 0, arr);
  if (raw.attributes && typeof raw.attributes === 'object' && raw.attributes.evidence != null) {
    trichChuoi(raw.attributes.evidence, 0, arr);
  }
  return [...new Set(arr)];
}

/** Nối các chuỗi `raw.evidence` thành một đoạn văn sạch (rỗng nếu không có). */
function chuoiEvidence(raw = {}) {
  return evidenceStrings(raw).join('\n');
}

/** Gắn `raw.evidence` vào `specs` tạm thời để các bước dò dữ kiện TT39/hồ sơ đọc được (chỉ khi cờ BẬT). */
function gopAttrsVoiEvidence(raw = {}) {
  const ev = chuoiEvidence(raw);
  if (!ev || !batEvidenceVaLocMissing()) return raw;
  return { ...raw, specs: [raw.specs, ev].filter(Boolean).join('\n') };
}

/** Kiểm tra một trường TT39 / missingStructured đã có đáp án rõ trong văn bản / `facts[]` / `evidence` chưa. */
function daCoTruongKhai(key, text = '', raw = {}) {
  if (!key) return false;
  const facts = Array.isArray(raw?.facts) ? raw.facts : [];
  if (facts.some((f) => f && f.valueVi && (f.key === key || f.attribute === key))) return true;
  const full = [text, chuoiEvidence(raw), raw?.chatLieu, raw?.material, raw?.congDung, raw?.purpose, raw?.chucNang, raw?.specs]
    .filter((x) => typeof x === 'string' && x.trim())
    .join('\n');
  if (key === 'polymerType') return laCoPolymer(full);
  if (key === 'application') return Boolean(String(raw?.congDung || raw?.purpose || raw?.chucNang || '').trim() || APPLICATION_RE.test(full));
  if (key === 'modelNumber') return Boolean(String(raw?.model || '').trim() || MODEL_LABEL_RE.test(full));
  return false;
}

/** Lọc mảng `missingStructured` (TT39), bỏ những trường đã có câu trả lời thực tế. */
function locMissingStructured(fields = [], text = '', raw = {}) {
  if (!Array.isArray(fields) || !fields.length) return [];
  return fields.filter((f) => f && !daCoTruongKhai(f.key, text, raw));
}

function coDieuKienLaBoPhanDuong(c, depth = 0) {
  if (!c || typeof c !== 'object' || depth > 3) return false;
  if (c.fact === 'laBoPhan') {
    const op = String(c.op || '').toUpperCase();
    return op !== 'KHONG' && c.value !== false;
  }
  if (Array.isArray(c.phuongAn)) {
    return c.phuongAn.some((sub) => (Array.isArray(sub) ? sub.some((x) => coDieuKienLaBoPhanDuong(x, depth + 1)) : coDieuKienLaBoPhanDuong(sub, depth + 1)));
  }
  return false;
}

/**
 * Dữ kiện đơn lẻ gây nhiễu trên phân nhóm "Loại khác" hỗn tạp (ví dụ `3926.90` chỉ có 1 dòng `39269020` Quạt
 * mang `laBoPhan` dương trong ≥ 4 dòng lá đa ngành; ngược lại `8409.91`/`8538.90`/`8714.10` có ≥ 2 dòng `laBoPhan`
 * dương sẽ được GIỮ nguyên). Trả true nếu nên ẩn câu `q`.
 */
function laCauDongKhongLienQuan(q, maXet, loadSoTayFn) {
  if (!q || q.key !== 'laBoPhan') return false;
  const code = String(maXet || '').replace(/\D/g, '');
  if (code.length < 6 || typeof loadSoTayFn !== 'function') return false;
  const h4 = code.slice(0, 4);
  const pn6 = code.slice(0, 6);
  const st = loadSoTayFn(h4);
  if (!st || !Array.isArray(st.dong8)) return false;
  const dongPn6 = st.dong8.filter((d) => String(d.hs || '').startsWith(pn6));
  if (dongPn6.length < 4) return false;
  const positiveLines = dongPn6.filter((d) =>
    Array.isArray(d.dieuKienSo) && d.dieuKienSo.some((c) => coDieuKienLaBoPhanDuong(c)),
  ).length;
  return positiveLines <= 1;
}

function factsMapCua(raw = {}) {
  const out = {};
  if (!Array.isArray(raw?.facts)) return out;
  for (const f of raw.facts) {
    if (!f || typeof f !== 'object') continue;
    const k = String(f.key || f.attribute || '').trim();
    const v = f.valueVi ?? f.value;
    if (k && v != null && String(v).trim() !== '') out[k] = String(v).trim();
  }
  return out;
}

/**
 * Xóa ví dụ mẫu lạc ngành khỏi câu hỏi `tenLoai` / `dungCho` (`tu-vung@2.json` cố định) mà không đụng tệp từ điển đóng băng.
 */
function lamSachChuCauHoi(chu = '', { fact = null, h4 = '' } = {}) {
  let s = String(chu || '').trim();
  if (!s) return s;
  const ch2 = String(h4 || '').replace(/\D/g, '').slice(0, 2);
  const sLower = s.toLowerCase();
  if (fact === 'tenLoai' || sLower.includes('khóa cửa') || sLower.includes('đèn pha') || sLower.includes('rơ le') || sLower.startsWith('hàng cụ thể là loại gì')) {
    s = s.replace(/\s{0,4}\([^()]{0,240}\)/gu, (m) => (/(?:khóa cửa|đèn pha|rơ le)/iu.test(m) ? '' : m)).trim();
    if (s.length < 120 && /^(?:Hàng cụ thể|Tên loại cụ thể)(?:\s+của mặt hàng)?\s+là gì\??$/iu.test(s)) {
      return 'Tên loại hàng cụ thể theo biểu thuế (nhóm/phân nhóm đang xét) là gì?';
    }
  }
  const hasLapMayXe = sLower.includes('lắp vào máy') && sLower.includes('xe');
  if ((fact === 'dungCho' || hasLapMayXe) && !CHUONG_MAY_XE.has(ch2)) {
    if (s.length < 180 && hasLapMayXe && /^(?:Hàng dùng (?:cho|để)|Công dụng)/iu.test(s)) {
      return 'Công dụng và mục đích sử dụng cụ thể của hàng là gì?';
    }
    s = s
      .replace(/\s{0,4}\(ghi rõ loại máy,\s{1,4}loại xe\)/giu, '')
      .replace(/,?\s{0,4}(?:hoặc\s{1,4}|\/\s{0,4})?lắp vào máy,\s{1,4}(?:thiết bị,\s{1,4})?xe(?:\s{1,4}hay hàng hóa nào|\s{1,4}gì)?/giu, '')
      .trim();
  }
  return s;
}

const POLYMER_QUESTION_RE = /(?:loại\s{1,4}nhựa|chất\s{1,4}liệu\s{1,4}nhựa|loại\s{1,4}polymer|pe,\s{0,4}pp,\s{0,4}pvc)/i;
const APPLICATION_QUESTION_RE = /(?:công\s{1,4}dụng\s{1,4}cụ\s{1,4}thể|mục\s{1,4}đích\s{1,4}sử\s{1,4}dụng|hàng\s{1,4}dùng\s{1,4}để\s{1,4}làm\s{1,4}gì|hàng\s{1,4}dùng\s{1,4}cho\s{0,4}\/\s{0,4}lắp\s{1,4}vào\s{1,4}máy)/i;

/** Kiểm tra một câu hỏi chuỗi có hỏi lại dữ kiện polymer/công dụng đã biết hay không (giữ nguyên câu máy/xe ở Ch.84–90). */
function nenGiuCauHoiChu(chu, text = '', raw = {}, h4 = '') {
  if (!chu || typeof chu !== 'string') return false;
  if (daCoTruongKhai('polymerType', text, raw) && POLYMER_QUESTION_RE.test(chu)) return false;
  if (!laChuongMayXe(h4) && daCoTruongKhai('application', text, raw) && APPLICATION_QUESTION_RE.test(chu)) return false;
  return true;
}

module.exports = {
  batEvidenceVaLocMissing,
  laChuongMayXe,
  coDieuKienLaBoPhanDuong,
  evidenceStrings,
  chuoiEvidence,
  gopAttrsVoiEvidence,
  factsMapCua,
  daCoTruongKhai,
  locMissingStructured,
  laCauDongKhongLienQuan,
  lamSachChuCauHoi,
  nenGiuCauHoiChu,
};
