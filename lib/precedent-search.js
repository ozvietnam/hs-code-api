const { precedentsData, precedentsMaChetDaGop, precedentsBiThayThe, normalizeHs } = require('./data');
const { chuanMaSong, lamSachConfusedWith, khoaTb, tenKhaiBao, LY_DO_MA_DA_BIET_GOP } = require('./tien-le-thay-the');
const wcoOp = require('./wco-op');
const fs = require('fs');
const path = require('path');

let flatIndex = null;
let deadPrefixIndex = null;

// ─────────────────────────────────────────────────────────────────────────────
// Ngưỡng similarity cho tìm tiền lệ theo MÔ TẢ (issue #359).
// Trước đây `searchPrecedents` chỉ lọc `>= 0,15` nên trả top-k bất kể độ liên quan:
// ERP hỏi "nắp che ổ khóa tủ điện" nhận về tiền lệ "điều khiển từ xa bảng giá điện tử"
// (0,537) + glovebox TCO Úc (0,510) với found:true — người đọc tưởng "có tiền lệ".
//
// CHỐT 0,55 sau khi ĐO (không lấy đề xuất 0,70 của issue):
//   · bộ mẫu vàng 38 ca (tests/fixtures/soat/ca-tong-hop.json) — top-1 SAI nhóm
//     cao nhất = 0,504; ca lỗi trong issue = 0,537; top-1 ĐÚNG kế tiếp = 0,591
//     ⇒ 0,55 loại hết match sai mà không giết ca đúng nào.
//   · 0,70 KHÔNG dùng được: đo trên 120 tờ khai Oz thật (đã loại holdout) thì điểm
//     top-1 trung vị 0,225 / lớn nhất 0,507 → 0,70 loại 120/120, kể cả ca đúng.
//     Ngoài ra scorePrecedent chặn trần 0,45 khi câu hỏi không trùng tên tiền lệ,
//     nên ngưỡng > 0,45 khiến ý kiến WCO không bao giờ hiện qua tìm theo mô tả.
//
// Hàm này là thang xếp hạng, KHÔNG tự quyết có trả về hay không: ngưỡng là tham số
// opt-in (`minSimilarity`). Nội bộ (applyPrecedentBoost, engine-loop, evidence-pack)
// giữ mặc định cũ — chúng cần cả tiền lệ anh em/cầu nối (điểm ~0,16) để dựng bộ
// đồng thuận, và đã có ngưỡng riêng. Endpoint tra theo mô tả thì bật ngưỡng lên.
// ─────────────────────────────────────────────────────────────────────────────
const NGUONG_KHOP_TIEN_LE = 0.55;
const TRAN_BI_CHAN_TRAN = 0.45;

// Boost nhẹ cho tiền lệ CÙNG NHÓM 4 SỐ với mã caller đang xét (#359): chỉ đẩy thứ hạng,
// KHÔNG lọc — người gọi vẫn phải tự đọc tiền lệ nhóm khác nếu cần.
// GIỚI HẠN ĐÃ BIẾT: cầu nối chéo nguồn (#311) đặt trần mọi tiền lệ quốc tế ở 0,95 × điểm
// top-1, nên boost này KHÔNG đủ để vượt top-1 ở câu mà bộ đồng thuận đang đẩy trần — đó là
// điều kiện cố ý của #311 (điểm cầu nối không được vượt điểm khớp trực tiếp), không sửa ở đây.
const BOOST_CUNG_NHOM = 0.06;

// ─────────────────────────────────────────────────────────────────────────────
// Tier-1 synonyms index (issue #309, #311): chỉ dùng data/synonyms.json với
// nhãn phapLy:true + nhan:"NGUYEN_VAN". Tuyệt đối KHÔNG sinh từ mới, KHÔNG
// index tự do. Hai mục đích:
//   (a) seed tăng điểm: query EN chứa cụm nguyên văn → suy ra HS → boost
//   (b) mở rộng token cho precedent: cụm tier-1 cho cùng HS được thêm vào token
//       set để query có thể khớp dù văn bản gốc tiền lệ không có cụm đó
//       (vd tiền lệ CBP-M82907 HS 847989 có token "machines and mechanical
//       appliances" từ tier-1).
// ─────────────────────────────────────────────────────────────────────────────
let tier1ByHs = null; // hs (4,6,8) → Set<token> (token từ các cụm tier-1 cho HS đó)
let tier1PhraseIndex = null; // phraseTokens → Set<hs> (dùng để boost ngược)
let tier1Phrases = null; // [{ meaningful, meaningfulStems, hsList }]
let tier1TokenToPhrases = null; // token|stem → Set<phraseIdx>

function loadTier1() {
  if (tier1ByHs && tier1PhraseIndex && tier1Phrases && tier1TokenToPhrases) return;
  tier1ByHs = new Map();
  tier1PhraseIndex = new Map();
  tier1Phrases = [];
  tier1TokenToPhrases = new Map();
  let syn;
  try {
    syn = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'synonyms.json'), 'utf8'));
  } catch {
    return; // test cô lập / bản sao chưa có → không seed
  }
  const muc = syn.muc || {};
  for (const [hs, entries] of Object.entries(muc)) {
    const tokens = new Set();
    for (const e of entries) {
      // LUẬT SẮT tier-1: chỉ phapLy:true + nhan:"NGUYEN_VAN". Mọi mục khác BỎ QUA.
      if (!(e.phapLy === true && e.nhan === 'NGUYEN_VAN')) continue;
      const phraseTokens = tokenize(e.en);
      if (!phraseTokens.length) continue;
      for (const t of phraseTokens) tokens.add(t);
      // Index cụm (nguyên văn, đã chuẩn hoá) → HS, dùng để boost khi query khớp.
      const phraseKey = phraseTokens.join(' ');
      if (!tier1PhraseIndex.has(phraseKey)) tier1PhraseIndex.set(phraseKey, new Set());
      tier1PhraseIndex.get(phraseKey).add(hs);
    }
    if (tokens.size) tier1ByHs.set(hs, tokens);
  }
  for (const [phraseKey, hsSet] of tier1PhraseIndex.entries()) {
    const phraseTokens = phraseKey.split(' ').filter((t) => t.length >= 2);
    const meaningful = phraseTokens.filter((t) => !STOP_TOKENS.has(t) && t.length >= 3);
    if (!meaningful.length) continue;
    const meaningfulStems = meaningful.map(stemLight);
    const pIdx = tier1Phrases.length;
    tier1Phrases.push({ meaningful, meaningfulStems, hsList: [...hsSet] });
    for (let i = 0; i < meaningful.length; i += 1) {
      const t = meaningful[i];
      const st = meaningfulStems[i];
      let s1 = tier1TokenToPhrases.get(t);
      if (!s1) { s1 = new Set(); tier1TokenToPhrases.set(t, s1); }
      s1.add(pIdx);
      let s2 = tier1TokenToPhrases.get(st);
      if (!s2) { s2 = new Set(); tier1TokenToPhrases.set(st, s2); }
      s2.add(pIdx);
    }
  }
}

// Cụm tier-1 nào có ≥50% token trùng với query? Trả Set<hs>.
// LUẬT chặt (không lift lung tung): cụm tier-1 chỉ tính là khớp khi
//   (a) cụm có ≥3 token mang nghĩa (đã bỏ stop-word) VÀ overlap ≥2 + ratio ≥0.5,
//   HOẶC (b) cụm có 2 token mang nghĩa VÀ khớp 2/2 (100%).
// → tránh "retainer box" (HS 732393, 1/2 = 50%) bị nhận là khớp khi user hỏi glove box.
const STOP_TOKENS = new Set([
  'and', 'or', 'the', 'of', 'for', 'in', 'this', 'other', 'included', 'not',
  'n.e.c', 'n.e.c.', 'having', 'are', 'be', 'by', 'with', 'their', 'to', 'from',
  'as', 'an', 'a', 'i', 'ii', 'iii', 'its', 'on', 'at', 'no', 'so',
]);
function tier1HsForQuery(queryTokens) {
  loadTier1();
  const hits = new Map(); // hs → {exact: count, stem: count}
  if (!tier1Phrases.length) return hits;
  const q = new Set(queryTokens);
  const qStem = new Set();
  const candPhrases = new Set();
  for (const t of q) {
    const st = stemLight(t);
    qStem.add(st);
    const s1 = tier1TokenToPhrases.get(t);
    if (s1) for (const idx of s1) candPhrases.add(idx);
    const s2 = tier1TokenToPhrases.get(st);
    if (s2) for (const idx of s2) candPhrases.add(idx);
  }
  for (const pIdx of candPhrases) {
    const { meaningful, meaningfulStems, hsList } = tier1Phrases[pIdx];
    const mLen = meaningful.length;
    let overlapExact = 0;
    let overlapStem = 0;
    for (let i = 0; i < mLen; i += 1) {
      if (q.has(meaningful[i])) overlapExact += 1;
      if (qStem.has(meaningfulStems[i])) overlapStem += 1;
    }
    const overlap = Math.max(overlapExact, overlapStem);
    const ratio = overlap / mLen;
    let matched = false;
    if (mLen >= 4 && overlap >= 2 && ratio >= 0.4) matched = true;
    if (mLen === 3 && overlap >= 2 && ratio >= 0.5) matched = true;
    if (mLen === 3 && overlap === 1 && stemOnlyPhrasesMatch(meaningful, qStem)) matched = true;
    if (mLen === 2 && overlap === 2 && ratio === 1) matched = true;
    if (mLen <= 2 && ratio === 1 && meaningful[0] && meaningful[0].length >= 5) matched = true;
    if (matched) {
      for (let i = 0; i < hsList.length; i += 1) {
        const hs = hsList[i];
        const prev = hits.get(hs) || { exact: 0, stem: 0 };
        prev.exact = Math.max(prev.exact, overlapExact);
        prev.stem = Math.max(prev.stem, overlapStem);
        hits.set(hs, prev);
      }
    }
  }
  return hits;
}

// Khi cụm có 3 token có nghĩa và chỉ khớp 1 qua stem, đòi hỏi token đó là CHUYÊN NGÀNH
// (>=6 ký tự và không phải generic) để tránh "lamps" stem-match "lamp" trong cụm "Lamps; sealed beam units".
function stemOnlyPhrasesMatch(meaningful, qStem) {
  if (meaningful.length !== 3) return false;
  const matchedOnes = meaningful.filter((t) => qStem.has(stemLight(t)));
  if (matchedOnes.length !== 1) return false;
  const token = matchedOnes[0];
  // Token phải đủ dài (chuyên ngành) và qStem phải có dạng khác (stem khớp nhau không phải "exact").
  return token.length >= 6;
}

// HS nào thuộc kho tiền lệ? (để boost) — thử 8 → 6 → 4 số.
function tier1HsTokens(hs) {
  loadTier1();
  const h = String(hs || '').replace(/\D/g, '');
  return tier1ByHs.get(h)
    || (h.length >= 8 ? tier1ByHs.get(h.slice(0, 6)) : null)
    || (h.length >= 6 ? tier1ByHs.get(h.slice(0, 4)) : null)
    || (h.length >= 4 ? tier1ByHs.get(h.slice(0, 2)) : null)
    || null;
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
}

function tokenize(text) {
  return normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
}

function coGiuDauTienLe() {
  return /^(1|on|true|yes)$/i.test(String(process.env.HS_TIEN_LE_GIU_DAU || '').trim());
}

const TONE_MARKS_VI = {
  '\u0300': 'f',
  '\u0301': 's',
  '\u0303': 'x',
  '\u0309': 'r',
  '\u0323': 'j',
};

function hasDiacritics(text) {
  const s = String(text || '');
  return /[\u0300-\u036f]/.test(s.normalize('NFD')) || /[đĐ]/.test(s);
}

/**
 * Chuẩn hoá token giữ dấu tiếng Việt theo bất biến đặt dấu cũ/mới
 * ("hóa" === "hoá", "thủy" === "thuỷ"), đồng thời tách cứng dấu thanh và
 * mũ/móc ("vang" !== "váng", "vân" !== "ván", "cơ" !== "cọ").
 */
function canonDiacriticToken(word) {
  const nfd = String(word || '').toLowerCase().normalize('NFD');
  let tone = '';
  let body = '';
  for (const ch of nfd) {
    if (TONE_MARKS_VI[ch]) {
      if (!tone) tone = TONE_MARKS_VI[ch];
    } else {
      body += ch;
    }
  }
  return `${body.normalize('NFC')}|${tone}`;
}

function tokenizeWithDiacritics(text) {
  const rawWords = String(text || '')
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const out = [];
  for (const w of rawWords) {
    const stripped = normalizeText(w).replace(/[^a-z0-9]/g, '');
    if (stripped.length < 2) continue;
    out.push({ stripped, diac: canonDiacriticToken(w) });
  }
  return out;
}

function hasAnyDiac(targetSet, formsSet) {
  if (!targetSet || !formsSet) return false;
  for (const f of formsSet) {
    if (targetSet.has(f)) return true;
  }
  return false;
}

function buildQueryDiacInfo(rawText) {
  if (!coGiuDauTienLe() || typeof rawText !== 'string' || !hasDiacritics(rawText)) return null;
  const pairs = tokenizeWithDiacritics(rawText);
  if (!pairs.length) return null;
  const qDiac = new Set();
  const qDiacByStripped = new Map();
  for (const { stripped, diac } of pairs) {
    qDiac.add(diac);
    let set = qDiacByStripped.get(stripped);
    if (!set) {
      set = new Set();
      qDiacByStripped.set(stripped, set);
    }
    set.add(diac);
  }
  return { qDiac, qDiacByStripped };
}

function defineHiddenProp(obj, key, value) {
  Object.defineProperty(obj, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

function ensurePrecedentDiac(p) {
  if (p._coDau !== undefined) return;
  const rawName = p.productNameRaw || p.productName || '';
  const coDau = hasDiacritics(rawName);
  defineHiddenProp(p, '_coDau', coDau);
  if (!coDau) {
    defineHiddenProp(p, '_headDiac', null);
    defineHiddenProp(p, '_nameDiac', null);
    defineHiddenProp(p, '_specDiac', null);
    defineHiddenProp(p, '_headDiacByStripped', null);
    return;
  }
  const headPairs = tokenizeWithDiacritics(headOf(rawName));
  const namePairs = tokenizeWithDiacritics(rawName);
  const specPairs = tokenizeWithDiacritics([p.technicalSpec, p.tbTchqNumber].filter(Boolean).join(' '));
  const seedTokens = tier1HsTokens(normalizeHs(p.finalHsCode)) || new Set();
  const headDiac = new Set(headPairs.map((x) => x.diac));
  const nameDiac = new Set(namePairs.map((x) => x.diac));
  const specDiac = new Set(specPairs.map((x) => x.diac));
  for (const st of seedTokens) specDiac.add(canonDiacriticToken(st));
  const headDiacByStripped = new Map();
  for (const { stripped, diac } of headPairs) {
    let set = headDiacByStripped.get(stripped);
    if (!set) {
      set = new Set();
      headDiacByStripped.set(stripped, set);
    }
    set.add(diac);
  }
  defineHiddenProp(p, '_headDiac', headDiac);
  defineHiddenProp(p, '_nameDiac', nameDiac);
  defineHiddenProp(p, '_specDiac', specDiac);
  defineHiddenProp(p, '_headDiacByStripped', headDiacByStripped);
}

// Light prefix stem (5-char) — để "purification" khớp "purifying" (cùng 5-char prefix "purif").
// Không sinh từ mới, không thay đổi kho: chỉ là ánh xạ token → không gian so sánh.
function stemLight(token) {
  return String(token || '').toLowerCase().slice(0, 5);
}

const INT_TYPE_BY_SOURCE = {
  'CBP-CROSS-RULING': { source: 'RULING_CBP', loaiNguon: 'RULING_CBP', instrumentType: 'RULING' },
  'ABF-TCO': { source: 'TCO_ABF', loaiNguon: 'TCO_ABF', instrumentType: 'TCO' },
  'TB-TCHQ': { source: 'TB-TCHQ', loaiNguon: 'TB-TCHQ', instrumentType: null },
};
const TCO_BAN_CHAT = 'TCO = mã do người đề xuất khai, ABF phê duyệt — không phải phán quyết trọng tài.';

// B-7 xacMinh — TẤT ĐỊNH từ field sẵn có (brief #311). KHÔNG fetch URL lúc request.
// NGUON_A: có đủ sourceUrl + snapshotHash + retrievedAt. WCO OP thuộc Compendium chính thức
// có id+line truy nguyên được + doTinCay === 'CHAC' (mã đọc thẳng từ tiêu đề OCR) → cũng NGUON_A.
// NGUON_B: ≥2 nguồn độc lập cùng outcome cho cùng mã (đếm sau khi cả bảng đã dựng).
// CHUA: còn lại — bao gồm TB-TCHQ không có snapshotHash/retrievedAt.
function computeXacMinhStrict(p) {
  if (p.snapshotHash && p.retrievedAt && p.sourceUrl) return 'NGUON_A';
  if (p.source === 'WCO_OP' && p.doTinCay === 'CHAC') return 'NGUON_A';
  return 'CHUA';
}

function banChatFor(p) {
  return p.instrumentType === 'TCO' ? TCO_BAN_CHAT : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// outcome / outcomeHs — đọc đúng định dạng (issue #359 Lỗi 2).
//
// Kho đang lưu `outcome` là MÃ HS mà văn bản chốt (4781/4837 bản ghi TB-TCHQ là mã 8 số;
// 56 bản ghi còn lại là mã 4/6 số vì merge-community ghi thẳng hsCode). Trước đây chỗ đọc
// kiểm /^\d{8}$/ nên mã 4/6 số lọt xuyên ra ngoài thành chuỗi vô nghĩa ("842139"), và
// outcomeHs đệm 0 BÊN TRÁI ("842139" → "00842139") trong khi mã HS đệm bên PHẢI.
// Hậu quả: so khớp theo outcomeHs (đếm nguồn đồng thuận NGUON_B, soNguonDongThuan) rơi hẳn.
// ─────────────────────────────────────────────────────────────────────────────
const OUTCOME_ENUM = new Set(['APPROVED', 'REJECTED', 'PENDING', 'NO_RULING']);

// Văn bản phân loại đã ban hành = đã CHỐT một mã. Kho không ghi riêng trạng thái nên mã HS
// trong `outcome` chính là kết luận "đã phân loại" → APPROVED. Trường rỗng cũng vậy.
function normalizeOutcome(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (!v) return 'APPROVED';
  if (OUTCOME_ENUM.has(v)) return v;
  return /^\d{4,8}$/.test(v) ? 'APPROVED' : v;
}

// Mã HS đệm 0 BÊN PHẢI (normalizeHs = padEnd). Ưu tiên `outcomeHs` tường minh, rồi `outcome`.
function normalizeOutcomeHs(rawOutcomeHs, rawOutcome, fallbackHs) {
  const digits = String(rawOutcomeHs == null ? '' : rawOutcomeHs).replace(/\D/g, '')
    || String(rawOutcome == null ? '' : rawOutcome).replace(/\D/g, '');
  if (!digits) return normalizeHs(fallbackHs);
  return normalizeHs(digits);
}

function loadFlatPrecedents() {
  if (flatIndex) return flatIndex;
  loadTier1();
  flatIndex = [];
  deadPrefixIndex = [];

  // (1) TB-TCHQ + intl (CBP/ABF) — intl nằm cùng precedentsData, tách bằng sourceType.
  for (const [finalHsCode, list] of Object.entries(precedentsData)) {
    const items = Array.isArray(list) ? list : [];
    for (const p of items) {
      const st = String(p.sourceType || 'TB-TCHQ');
      const meta = INT_TYPE_BY_SOURCE[st] || { source: 'TB-TCHQ', loaiNguon: 'TB-TCHQ', instrumentType: null };
      const kCheck = chuanMaSong(finalHsCode);
      const oCheck = chuanMaSong(p.outcome || finalHsCode);
      const { cw: cwClean, daGop: cwDaGop } = lamSachConfusedWith(p.confusedWith);
      const isDeadOut = Boolean(kCheck.maDaBietGop || oCheck.maDaBietGop);
      const maSong = isDeadOut ? ((oCheck.maDaBietGop ? oCheck.maSong : kCheck.maSong) || kCheck.maSong) : finalHsCode;
      const normHs = isDeadOut ? String(maSong || '') : normalizeHs(finalHsCode);
      const seedTokens = tier1HsTokens(normalizeHs(normHs)) || new Set();
      // Augment: thêm token từ tier-1 phrases cho cùng HS để query có thể khớp dù văn bản gốc không có cụm.
      const head = tokenize(headOf(p.productName));
      const name = tokenize(p.productName);
      const spec = tokenize([p.technicalSpec, p.tbTchqNumber].filter(Boolean).join(' '));
      const rec = {
        precedentId: `tb-${String(p.tbTchqNumber || 'unknown').replace(/\//g, '-')}`,
        source: meta.source,
        loaiNguon: meta.loaiNguon,
        instrumentType: meta.instrumentType,
        country: p.country || (meta.source === 'TB-TCHQ' ? 'VN' : null),
        tbTchqNumber: p.tbTchqNumber,
        productName: p.productName,
        productNameRaw: p.productName,
        technicalSpec: p.technicalSpec,
        finalHsCode: normHs,
        outcome: normalizeOutcome(p.outcome),
        outcomeHs: isDeadOut ? normHs : normalizeOutcomeHs(p.outcomeHs, p.outcome, normHs),
        year: p.year,
        issuedDate: p.issuedDate || null,
        sourceUrl: p.sourceUrl || null,
        sourceFile: p.sourceFile,
        snapshotHash: p.snapshotHash || null,
        retrievedAt: p.retrievedAt || null,
        confusedWith: Array.isArray(cwClean) ? cwClean : [],
        ...((p.maDaBietGop || isDeadOut || cwDaGop) ? {
          maDaBietGop: true,
          lyDoMaDaBietGop: p.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP,
        } : {}),
        // token sets — KHÔNG gộp tier-1 phrase tokens vào head/name (làm loãng covH);
        // chỉ gộp vào _specTokens để query có thể khớp qua cụm tier-1 (cửa phụ).
        _headTokens: new Set(head),
        _nameTokens: new Set(name),
        _specTokens: new Set([...spec, ...seedTokens]),
        // B-7: nhãn xác minh — tính trước cho mỗi record (NGUON_A/CHUA); NGUON_B cần biết
        // cả bảng → set sau ở giai đoạn finalize.
        _xacMinhBase: computeXacMinhStrict({ snapshotHash: p.snapshotHash, retrievedAt: p.retrievedAt, sourceUrl: p.sourceUrl, source: meta.source, doTinCay: null }),
      };
      if (isDeadOut) deadPrefixIndex.push(rec);
      else flatIndex.push(rec);
    }
  }

  for (const p of Array.isArray(precedentsMaChetDaGop) ? precedentsMaChetDaGop : []) {
    const st = String(p.sourceType || 'TB-TCHQ');
    const meta = INT_TYPE_BY_SOURCE[st] || { source: 'TB-TCHQ', loaiNguon: 'TB-TCHQ', instrumentType: null };
    const maSong = String(p.maSong || p.outcome || '').trim();
    if (!maSong) continue;
    const { cw: cwClean } = lamSachConfusedWith(p.confusedWith);
    const seedTokens = tier1HsTokens(normalizeHs(maSong)) || new Set();
    const head = tokenize(headOf(p.productName));
    const name = tokenize(p.productName);
    const spec = tokenize([p.technicalSpec, p.tbTchqNumber].filter(Boolean).join(' '));
    deadPrefixIndex.push({
      precedentId: `tb-${String(p.tbTchqNumber || 'unknown').replace(/\//g, '-')}`,
      source: meta.source,
      loaiNguon: meta.loaiNguon,
      instrumentType: meta.instrumentType,
      country: p.country || (meta.source === 'TB-TCHQ' ? 'VN' : null),
      tbTchqNumber: p.tbTchqNumber,
      productNameRaw: p.productName,
      technicalSpec: p.technicalSpec,
      finalHsCode: maSong,
      outcome: normalizeOutcome(p.outcome),
      outcomeHs: maSong,
      year: p.year,
      issuedDate: p.issuedDate || null,
      sourceUrl: p.sourceUrl || null,
      sourceFile: p.sourceFile,
      snapshotHash: p.snapshotHash || null,
      retrievedAt: p.retrievedAt || null,
      confusedWith: Array.isArray(cwClean) ? cwClean : [],
      maDaBietGop: true,
      lyDoMaDaBietGop: p.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP,
      _headTokens: new Set(head),
      _nameTokens: new Set(name),
      _specTokens: new Set([...spec, ...seedTokens]),
      _xacMinhBase: computeXacMinhStrict({ snapshotHash: p.snapshotHash, retrievedAt: p.retrievedAt, sourceUrl: p.sourceUrl, source: meta.source, doTinCay: null }),
    });
  }

  // Thông báo mới thay thông báo cũ là cùng một mặt hàng, nên tra bằng tên khai báo của bản cũ phải ra bản mới (#3342). Kho chép tên bản mới có khi bị cụt
  // ("Thực", "Ống địa kỹ thuật làm bằng vải mã"): khi tên bản mới chỉ là khúc đầu của tên bản cũ thì thêm một mục tìm của BẢN MỚI mang tên đủ. Không lấy phần
  // cơ quan mô tả hàng, vì hai bản có thể tả khác nhau (1900/TB-TCHQ tả "dạng cuộn", 657/TB-TCHQ tả "dạng ống").
  const theoTb = Map.groupBy(flatIndex, (p) => khoaTb(p.tbTchqNumber, p.issuedDate || p.year));
  const chuanTen = (ten) => normalizeText(tenKhaiBao(ten));
  for (const b of precedentsBiThayThe) {
    const moi = (b.thayBoi && theoTb.get(khoaTb(b.thayBoi, b.ngayMoi))) || [];
    const ten = tenKhaiBao(b.ten);
    const biCut = moi.find((p) => chuanTen(ten).startsWith(chuanTen(p.productName)));
    if (!biCut || moi.some((p) => chuanTen(p.productName).startsWith(chuanTen(ten)))) continue;
    const muc = { ...biCut, productName: ten, productNameRaw: ten, tenTuBanCu: b.soHieu, _headTokens: new Set(tokenize(headOf(ten))), _nameTokens: new Set(tokenize(ten)) };
    moi.push(muc);
    flatIndex.push(muc);
  }

  // (2) WCO OP — qua lib/wco-op.js. Không có productName/technicalSpec; dùng section +
  // đoạn đầu text làm "tên", toàn văn làm "mô tả". Augment tier-1 cùng HS (đã làm ở các
  // record TB-TCHQ cùng HS — WCO HS trùng với HS trong precedentsData).
  // wco-op không export list trực tiếp; đọc thẳng tệp (cùng cổng headingSuspect như byHs).
  const wcoList = (() => {
    // eslint-disable-next-line no-undef
    const fs2 = require('fs');
    try {
      return JSON.parse(fs2.readFileSync(path.join(process.cwd(), 'data', 'wco-op', 'opinions.json'), 'utf8'));
    } catch {
      return [];
    }
  })();
  for (const o of wcoList) {
    if (o.headingSuspect) continue; // cổng mã — bỏ ý kiến chưa qua cổng
    const hs6 = String(o.hs || '').padStart(6, '0').slice(0, 6);
    const hs8 = (hs6 + '0000').slice(0, 8);
    const normHs = normalizeHs(hs8);
    const doTinCay = wcoOp.doTinCay(o);
    const section = String(o.section || '').split('—')[0].trim();
    const productName = `${section} — WCO opinion ${o.hs}/${o.ord}`;
    const spec = String(o.text || '');
    const seedTokens = tier1HsTokens(normHs) || new Set();
    const head = tokenize(productName);
    const name = tokenize(productName);
    const sp = tokenize(spec);
    flatIndex.push({
      precedentId: `wco-op-${o.hs}-${o.ord}`,
      source: 'WCO_OP',
      loaiNguon: 'WCO_OP',
      instrumentType: 'WCO_OPINION',
      country: 'WCO',
      tbTchqNumber: null,
      productNameRaw: productName,
      technicalSpec: spec,
      finalHsCode: normHs,
      outcome: 'APPROVED',
      outcomeHs: hs8,
      year: o.adoption || null,
      issuedDate: o.adoption ? `${o.adoption}-01-01` : null,
      sourceUrl: `/api/wco-opinions?hs=${o.hs}&n=${o.ord}`,
      sourceFile: `wco-op/${o.hs}.${o.ord}`,
      snapshotHash: null,
      retrievedAt: null,
      doTinCay,
      _headTokens: new Set(head),
      _nameTokens: new Set(name),
      _specTokens: new Set([...sp, ...seedTokens]),
      _xacMinhBase: computeXacMinhStrict({ snapshotHash: null, retrievedAt: null, sourceUrl: null, source: 'WCO_OP', doTinCay }),
      wcoLine: o.line || null,
    });
  }

  buildIdf([...flatIndex, ...deadPrefixIndex]);
  finalizeXacMinhNGUON_B(flatIndex);
  finalizeXacMinhNGUON_B(deadPrefixIndex);
  buildSearchAccel();
  return flatIndex;
}

let allPrecedentsCache = null;
let indexedFlatLen = -1;
let indexedDeadLen = -1;
let precTokenMap = null;
let precByHs4 = null;
let intlIndices = null;
let postingsH = null;
let postingsN = null;
let postingsS = null;
let precHeadIdfArr = null;
let precHeadDenArr = null;
let accelAllHaveTokenSets = false;
let intlByTok4 = null;
let seenBuf = null;
let candBuf = null;
let numBuf = null;
let nameHitsBuf = null;
let headHitsBuf = null;
let lastHeadIdfBuf = null;
let slotBuf = null;
let bridgeFlagBuf = null;

function sourceOrderOf(s) {
  if (s === 'WCO_OP') return 0;
  if (s === 'RULING_CBP') return 1;
  if (s === 'TCO_ABF') return 2;
  return 99;
}

function checkConfusedWith(cw, topHsLong) {
  for (let i = 0; i < cw.length; i += 1) {
    const cNorm = String(cw[i]).replace(/\D/g, '');
    if (cNorm.length < 4) continue;
    const c4 = cNorm.slice(0, 4);
    const c6 = cNorm.slice(0, 6);
    for (let j = 0; j < topHsLong.length; j += 1) {
      const h = topHsLong[j];
      const h6 = h.slice(0, 6);
      if (c4 === h.slice(0, 4) || c6 === h6 || h.startsWith(c6) || c6.startsWith(h6)) {
        return true;
      }
    }
  }
  return false;
}

function buildSearchAccel() {
  allPrecedentsCache = [...flatIndex, ...deadPrefixIndex];
  indexedFlatLen = flatIndex.length;
  indexedDeadLen = deadPrefixIndex.length;
  const n = allPrecedentsCache.length;
  precTokenMap = new Map();
  precByHs4 = new Map();
  intlIndices = [];
  const rawPostingsH = new Map();
  const rawPostingsN = new Map();
  const rawPostingsS = new Map();
  const rawIntlByTok4 = new Map();
  precHeadIdfArr = new Array(n);
  precHeadDenArr = new Float64Array(n);
  accelAllHaveTokenSets = true;
  const giuDau = coGiuDauTienLe();

  const pushMap = (map, key, val) => {
    let list = map.get(key);
    if (!list) {
      list = [];
      map.set(key, list);
    }
    list.push(val);
  };

  for (let i = 0; i < n; i += 1) {
    const p = allPrecedentsCache[i];
    const headSet = p._headTokens;
    const nameSet = p._nameTokens;
    const specSet = p._specTokens;
    const hasSets = headSet instanceof Set && nameSet instanceof Set && specSet instanceof Set;
    if (!hasSets) accelAllHaveTokenSets = false;

    let hDen = 0;
    const headPairs = [];
    if (headSet) {
      for (const t of headSet) {
        const wIdf = idf(t);
        hDen += wIdf;
        headPairs.push(t, wIdf);
      }
    }
    precHeadIdfArr[i] = headPairs;
    precHeadDenArr[i] = hDen;
    // Trường nội bộ: không liệt kê được, để không lọt vào dữ liệu trả về (kết quả trả nguyên đối tượng tiền lệ).
    if (headSet) {
      Object.defineProperty(p, '_hDen', { value: hDen, writable: true, configurable: true, enumerable: false });
    }
    if (giuDau) ensurePrecedentDiac(p);

    if (hasSets) {
      for (const t of headSet) {
        pushMap(rawPostingsH, t, i);
        pushMap(precTokenMap, t, i);
      }
      for (const t of nameSet) {
        if (headSet.has(t)) continue;
        pushMap(rawPostingsN, t, i);
        pushMap(precTokenMap, t, i);
      }
      for (const t of specSet) {
        if (headSet.has(t) || nameSet.has(t)) continue;
        pushMap(rawPostingsS, t, i);
        pushMap(precTokenMap, t, i);
      }
    } else {
      const seenTok = new Set();
      const addTok = (t) => {
        if (seenTok.has(t)) return;
        seenTok.add(t);
        pushMap(precTokenMap, t, i);
      };
      if (headSet) for (const t of headSet) addTok(t);
      if (nameSet) for (const t of nameSet) addTok(t);
      if (specSet) for (const t of specSet) addTok(t);
    }

    const hs4 = String(p.finalHsCode || '').slice(0, 4);
    if (hs4) pushMap(precByHs4, hs4, i);

    if (p.source === 'RULING_CBP' || p.source === 'TCO_ABF' || p.source === 'WCO_OP') {
      intlIndices.push(i);
      const seenIntlTok = new Set();
      if (nameSet) {
        for (const nt of nameSet) {
          if (nt.length >= 4 && !seenIntlTok.has(nt)) {
            seenIntlTok.add(nt);
            pushMap(rawIntlByTok4, nt, i);
          }
        }
      }
      if (headSet) {
        for (const nt of headSet) {
          if (nt.length >= 4 && !seenIntlTok.has(nt)) {
            seenIntlTok.add(nt);
            pushMap(rawIntlByTok4, nt, i);
          }
        }
      }
    }
  }

  postingsH = new Map();
  for (const [k, arr] of rawPostingsH) postingsH.set(k, Int32Array.from(arr));
  postingsN = new Map();
  for (const [k, arr] of rawPostingsN) postingsN.set(k, Int32Array.from(arr));
  postingsS = new Map();
  for (const [k, arr] of rawPostingsS) postingsS.set(k, Int32Array.from(arr));
  intlByTok4 = new Map();
  for (const [k, arr] of rawIntlByTok4) intlByTok4.set(k, Int32Array.from(arr));

  seenBuf = new Uint8Array(n);
  candBuf = new Int32Array(n);
  numBuf = new Float64Array(n);
  nameHitsBuf = new Uint16Array(n);
  headHitsBuf = new Uint16Array(n);
  lastHeadIdfBuf = new Float64Array(n);
  slotBuf = new Int32Array(n).fill(-1);
  bridgeFlagBuf = new Uint8Array(n);
}

function getAllPrecedents() {
  if (!flatIndex) loadFlatPrecedents();
  else if (!allPrecedentsCache || indexedFlatLen !== flatIndex.length || indexedDeadLen !== deadPrefixIndex.length) {
    buildSearchAccel();
  }
  return allPrecedentsCache;
}

function loadDeadPrefixPrecedents() {
  if (!deadPrefixIndex) loadFlatPrecedents();
  return deadPrefixIndex || [];
}

// NGUON_B: ≥2 nguồn ĐỘC LẬP (loaiNguon khác + domain khác — domain khác nhau cho URL ngoài)
// cùng outcomeHs. Đếm SAU khi đã dựng index để có đủ thông tin so sánh.
function finalizeXacMinhNGUON_B(index) {
  // Gom record theo outcomeHs (chuẩn 8 số)
  const byHs = new Map();
  for (const p of index) {
    const k = p.outcomeHs || p.finalHsCode;
    if (!byHs.has(k)) byHs.set(k, []);
    byHs.get(k).push(p);
  }
  for (const p of index) {
    if (p._xacMinhBase === 'NGUON_A') { p.xacMinh = 'NGUON_A'; continue; }
    const peers = byHs.get(p.outcomeHs || p.finalHsCode) || [];
    const indep = peers.filter((q) => q !== p && q.loaiNguon !== p.loaiNguon && (q.sourceUrl || '') !== (p.sourceUrl || ''));
    p.xacMinh = indep.length >= 1 ? 'NGUON_B' : 'CHUA';
  }
}

// IDF trên toàn kho tiền lệ: từ xuất hiện ở khắp nơi ("thuoc", "nhom", "ma",
// "danh", "muc"…) gần như không có trọng số; từ hiếm ("pentax", "lm8uu") nặng.
let idfMap = null;
let idfDefault = 1;
function buildIdf(index) {
  const df = new Map();
  for (const p of index) {
    const seen = new Set([...p._nameTokens, ...p._specTokens]);
    for (const t of seen) df.set(t, (df.get(t) || 0) + 1);
  }
  const n = index.length || 1;
  idfMap = new Map();
  for (const [t, d] of df) idfMap.set(t, Math.log((n + 1) / (d + 1)) + 1);
  idfDefault = Math.log(n + 1) + 1;
}
function idf(token) {
  return idfMap && idfMap.has(token) ? idfMap.get(token) : idfDefault;
}
// Trọng số của từ TRONG CÂU HỎI: từ chưa từng xuất hiện trong kho tiền lệ
// (nhãn hiệu "airtac", mã model "sc50x100") không thể khớp bất kỳ tiền lệ nào.
// Trước đây nó nhận IDF tối đa và kéo "xi lanh khí nén Airtac" từ 0,68 xuống 0,45
// — tờ khai thật luôn kèm nhãn hiệu + model. Cho về 0 hẳn thì "máy bơm Pentax"
// lại khớp 0,72 với "dầu bôi trơn máy bơm keo", nên dùng trung bình có trần.
function queryWeight(token) {
  return idfMap && idfMap.has(token) ? idfMap.get(token) : 0;
}
function oovQueryWeight(tokens) {
  const known = tokens.map(queryWeight).filter(Boolean);
  if (!known.length) return 0;
  const sum = known.reduce((x, y) => x + y, 0);
  const nOov = tokens.length - known.length;
  // Mỗi từ lạ nặng bằng trung bình các từ đã biết, và tổng từ lạ không quá
  // một nửa khối lượng từ đã biết — nhãn hiệu/model không thể nhấn chìm tên hàng.
  return nOov ? Math.min(sum / known.length, (0.5 * sum) / nOov) : 0;
}

// Phần "tên lõi" của mô tả: đoạn trước dấu ':' / ' — ' / '(' / ',' đầu tiên,
// tối đa 10 từ. "Đầu phun áp lực chất lỏng (đầu bơm piston…) : cụm gồm…" → "Đầu phun áp lực chất lỏng".
function headOf(name) {
  const raw = String(name || '');
  let cut = raw.split(/\s[—–-]\s|[:(,;]/)[0] || raw;
  // #364: tên quốc tế có tiền tố số hiệu ("ABF TCO 1679759: GLOVE BOXES…") —
  // đoạn trước ':' chỉ là mã, mô tả hàng nằm sau. Lấy cả hai nếu đầu trống từ khoá.
  const hasWord = /[a-zA-Zà-ỹ]{3,}/.test(cut);
  if (!hasWord && raw.includes(':')) {
    const after = raw.split(':')[1]?.trim();
    if (after && /[a-zA-Zà-ỹ]{3,}/.test(after)) {
      cut = after.split(/\s[—–-]\s|[:(,;]/)[0] || after;
    }
  }
  return cut.split(/\s+/).slice(0, 10).join(' ');
}

/**
 * Điểm (0..0,99) = độ phủ câu hỏi × độ khớp tên lõi.
 *  - covQ: phần trọng số IDF của các từ trong CÂU HỎI được tiền lệ phủ
 *    (khớp tên lõi 1,0 · khớp phần còn lại của tên 0,8 · khớp mô tả/lý do 0,5);
 *    từ ngoài kho (nhãn hiệu, mã model) chỉ nặng bằng trung bình có trần
 *  - covH: phần trọng số IDF của TÊN LÕI tiền lệ được câu hỏi phủ — phạt tiền lệ
 *    có tên dài chứa câu hỏi ở phần phụ ("… có 03 xi lanh hành trình…")
 *  - similarity = covQ × (0,4 + 0,6·√covH); không trúng từ nào trong tên → ≤ 0,45.
 * Trước đây đếm số từ của tiền lệ trùng câu hỏi chia cho độ dài câu hỏi — lý do
 * dài lặp "thủy lực" 5 lần là chạm trần 0,99 dù tên hàng chẳng liên quan.
 */
/**
 * Điểm chi tiết (#443): `{ similarity, biChanTran }`. `biChanTran` = câu hỏi KHÔNG
 * trúng từ nào trong tên tiền lệ nên similarity bị chặn trần 0,45 (chống nhiễu
 * #359/#363) — người đọc tầng trên cần biết điểm thấp là do "câu chữ lệch",
 * không phải "không liên quan".
 */
function prepareQueryScore(descTokens, diacInfo = null) {
  const q = new Set(descTokens);
  const oovWeight = oovQueryWeight(descTokens);
  const weights = [];
  let den = 0;
  for (let i = 0; i < descTokens.length; i += 1) {
    const t = descTokens[i];
    const w = queryWeight(t) || oovWeight;
    if (!w) continue;
    weights.push([t, w]);
    den += w;
  }
  return {
    descTokens,
    q,
    weights,
    den,
    qDiac: diacInfo ? diacInfo.qDiac : null,
    qDiacByStripped: diacInfo ? diacInfo.qDiacByStripped : null,
  };
}

function scorePrecedentPrepared(qCtx, precedent) {
  if (!qCtx.den) return { similarity: 0, biChanTran: false };
  const headTokens = precedent._headTokens || new Set(tokenize(headOf(precedent.productNameRaw)));
  const nameTokens = precedent._nameTokens || new Set(tokenize(precedent.productNameRaw));
  const specTokens = precedent._specTokens || new Set(tokenize(precedent.technicalSpec));
  if (qCtx.qDiac && precedent._coDau === undefined) ensurePrecedentDiac(precedent);
  const useDiac = Boolean(
    qCtx.qDiac
    && qCtx.qDiacByStripped
    && precedent._coDau
    && precedent._headDiac
    && precedent._nameDiac
    && precedent._specDiac
    && precedent._headDiacByStripped,
  );
  let num = 0;
  let nameHits = 0;
  const weights = qCtx.weights;
  for (let i = 0; i < weights.length; i += 1) {
    const [t, w] = weights[i];
    if (useDiac) {
      const forms = qCtx.qDiacByStripped.get(t);
      if (hasAnyDiac(precedent._headDiac, forms)) {
        num += w;
        nameHits += 1;
      } else if (hasAnyDiac(precedent._nameDiac, forms)) {
        num += 0.8 * w;
        nameHits += 1;
      } else if (hasAnyDiac(precedent._specDiac, forms)) {
        num += 0.5 * w;
      }
    } else if (headTokens.has(t)) {
      num += w;
      nameHits += 1;
    } else if (nameTokens.has(t)) {
      num += 0.8 * w;
      nameHits += 1;
    } else if (specTokens.has(t)) {
      num += 0.5 * w;
    }
  }
  const covQ = num / qCtx.den;
  let hNum = 0;
  let hDen = precedent._hDen;
  if (hDen == null) {
    hDen = 0;
    for (const t of headTokens) hDen += idf(t);
  }
  for (const t of headTokens) {
    if (useDiac) {
      const pForms = precedent._headDiacByStripped.get(t);
      if (pForms && hasAnyDiac(qCtx.qDiac, pForms)) hNum += idf(t);
    } else if (qCtx.q.has(t)) {
      hNum += idf(t);
    }
  }
  const covH = hDen ? hNum / hDen : 0;
  let similarity = covQ * (0.4 + 0.6 * Math.sqrt(covH));
  const biChanTran = !nameHits;
  if (biChanTran) similarity = Math.min(similarity, TRAN_BI_CHAN_TRAN);
  return { similarity: Math.min(0.99, similarity), biChanTran };
}

function scorePrecedent(description, precedent) {
  const descTokens = Array.isArray(description) ? description : [...new Set(tokenize(description))];
  if (!descTokens.length) return { similarity: 0, biChanTran: false };
  const diacInfo = Array.isArray(description) ? null : buildQueryDiacInfo(description);
  return scorePrecedentPrepared(prepareQueryScore(descTokens, diacInfo), precedent);
}

function detectSet(description) {
  return /\b(bo|set|combo|kit|dong bo|goi)\b/i.test(normalizeText(description));
}

// Câu chữ khuôn mẫu của tờ khai ("hàng mới 100%", "hiệu X", "model Y", "xuất xứ Z")
// không nói gì về bản chất hàng — bỏ trước khi chấm, kẻo kéo độ phủ câu hỏi xuống.
// "hiệu"/"hãng" chỉ bỏ khi đứng trước tên viết hoa/mã (giữ "tín hiệu", "hiệu suất").
const BOILERPLATE_RES = [
  /\b(?:hàng\s+mới\s+100\s*%|mới\s+100\s*%|hàng\s+mới|hàng\s+cũ|đã\s+qua\s+sử\s+dụng)(?![\p{L}\d])/giu,
  /\b(?:nhãn\s+hiệu|thương\s+hiệu|hiệu|hãng\s+sx|hãng|brand)\s*[:：]?\s+(?=[A-Z0-9])/gu,
  /\b(?:model|mã\s+hàng|mã\s+sp|p\/n|part\s+no\.?|xuất\s+xứ|nhà\s+sản\s+xuất|nsx|sx)\s*[:：]?\s*/giu,
];
function stripDeclarationBoilerplate(text) {
  let out = String(text || '');
  for (const re of BOILERPLATE_RES) out = out.replace(re, ' ');
  return out.replace(/\s+/g, ' ').trim();
}

// Tier-1 boost: query EN chứa cụm nguyên văn (phapLy:true + nhan:NGUYEN_VAN)
// → suy ra hs4/hs6 → cộng điểm cho precedent cùng HS. Phép truy xuất, không dịch sáng tạo.
//   Trọng số: hs6 / hs8 đúng (level=6) nặng hơn hs4 (level=4) — cụm tier-1 ở level 6 cụ thể
//   cho mục, cụm ở level 4 chỉ chung cho cả nhóm. Nhiều cụm khớp → cộng dồn có trần.
//   Sàn 0,16 đảm bảo record khớp qua tier-1 vượt ngưỡng 0,15 của searchPrecedents.
const TIER1_BOOST_FLOOR = 0.16;
const TIER1_BOOST_MAX = 0.30;
const TIER1_BOOST_PER_HIT = 0.04; // hs6 đúng
const TIER1_BOOST_PER_HEAD = 0.02; // hs4 (cụm heading)

function applyTier1Boost(similarity, precedent, queryTokens) {
  const hs = precedent.finalHsCode;
  const hs6 = hs.slice(0, 6);
  const hs4 = hs.slice(0, 4);
  let added = 0;
  let matched = false;
  for (const qHs of queryTokens._tier1Hs || []) {
    if (qHs === hs || qHs === hs6 || qHs === hs8(hs)) {
      matched = true; added += TIER1_BOOST_PER_HIT;
    } else if (qHs === hs4) {
      matched = true; added += TIER1_BOOST_PER_HEAD;
    } else if (hs.startsWith(qHs)) {
      matched = true; added += TIER1_BOOST_PER_HEAD;
    }
  }
  if (!matched) return similarity;
  const boost = Math.max(TIER1_BOOST_FLOOR - similarity, Math.min(added, TIER1_BOOST_MAX));
  return Math.min(0.99, similarity + boost);
}
const hs8 = (s) => String(s || '').replace(/\D/g, '').padEnd(8, '0').slice(0, 8);

/**
 * Tìm tiền lệ theo mô tả.
 *
 * @param {string} description  mô tả hàng (đã bỏ khuôn mẫu tờ khai)
 * @param {object} [opts]
 * @param {number} [opts.topK=5]
 * @param {number} [opts.minSimilarity]  ngưỡng tối thiểu (#359). Bỏ trống ⇒ giữ mặc định
 *        0,15 vốn chỉ để lọc rác. Endpoint tra theo mô tả truyền NGUONG_KHOP_TIEN_LE.
 * @param {string} [opts.maHs]  mã đang xét — tiền lệ CÙNG NHÓM 4 SỐ được boost nhẹ.
 *        Chỉ đẩy thứ hạng, KHÔNG lọc: người gọi vẫn thấy tiền lệ nhóm khác nếu khớp thật.
 */
/**
 * Định dạng 1 kết quả chấm điểm thành payload trả ra ngoài (dùng chung cho
 * searchPrecedents và findBySoHieu — #443).
 */
function formatPrecedentHit(r) {
  r.loaiNguon = r.precedent.loaiNguon;
  r.instrumentType = r.precedent.instrumentType || null;
  r.country = r.precedent.country || null;
  r.sourceUrl = r.precedent.sourceUrl || null;
  r.xacMinh = r.precedent.xacMinh || 'CHUA';
  if (r.precedent.maDaBietGop) {
    r.maDaBietGop = true;
    r.lyDoMaDaBietGop = r.precedent.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP;
  }
  const bc = banChatFor(r.precedent);
  if (bc) r.banChat = bc;
  // Luật 1 (CLAUDE.md): nội dung WCO lộ ra phản hồi phải kèm banQuyen và chỉ là CON TRỎ tới toàn văn
  // (/api/wco-opinions). Không trả toàn văn ý kiến trong kết quả tìm tiền lệ (/api/precedents mở công khai).
  if (r.precedent.source === 'WCO_OP') {
    const full = String(r.precedent.technicalSpec || '');
    r.precedent = { ...r.precedent, technicalSpec: full.length > WCO_TRICH_TOI_DA ? `${full.slice(0, WCO_TRICH_TOI_DA)}…` : full };
    r.xemToanVan = r.precedent.sourceUrl;
    r.banQuyen = wcoOp.BAN_QUYEN;
  }
  return r;
}
const WCO_TRICH_TOI_DA = 200;

/**
 * Tra THẲNG theo số hiệu văn bản (#443 — đường xác minh/trích dẫn, không qua chấm điểm):
 * khách/broker thường có sẵn số TB ("3609" / "3609/TB-TCHQ"), cần kéo đúng bản ghi
 * nguyên văn thay vì tìm theo mô tả rồi rơi dưới ngưỡng. Khớp theo PHẦN SỐ đầu của
 * tbTchqNumber nên "3609", "3609/TB-TCHQ", "TB 3609" đều về cùng bản ghi. Số hiệu
 * quốc tế (TCO/CBP) cũng khớp được qua phần số của precedentId.
 * @returns {Array} bản ghi đã format (không có similarity — tra theo số hiệu là khớp chính xác).
 */
function findBySoHieu(soHieu) {
  const raw = String(soHieu || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return [];
  const index = [...loadFlatPrecedents(), ...loadDeadPrefixPrecedents()];
  return index
    .filter((p) => {
      if (p.tenTuBanCu) return false; // mục tìm thêm, bản ghi thật của thông báo này đã có trong danh sách
      if (p.tbTchqNumber) {
        const lead = (/^(\d+)/.exec(String(p.tbTchqNumber).trim()) || [])[1] || '';
        return lead === digits;
      }
      // Số hiệu quốc tế (TCO/CBP): chỉ khớp qua phần số của precedentId (tb-1679759…)
      const idDigits = (/\d{4,}/.exec(String(p.precedentId || '')) || [])[0] || '';
      return Boolean(idDigits) && idDigits === digits;
    })
    .map((precedent) => formatPrecedentHit({
      precedent,
      similarity: null,
      biChanTran: false,
      finalHsCode: precedent.finalHsCode,
      outcome: precedent.outcome,
      traTheo: 'soHieu',
    }));
}

/**
 * Tìm tiền lệ theo mô tả.
 *
 * Mỗi kết quả có `biChanTran` (#443): true = điểm bị chặn trần 0,45 vì câu hỏi không
 * trúng từ nào trong tên tiền lệ (câu chữ lệch, không phải không liên quan).
 *
 * @param {string} description  mô tả hàng (đã bỏ khuôn mẫu tờ khai)
 *
 * @param {object} [opts]
 * @param {number} [opts.topK=5]
 * @param {number} [opts.minSimilarity]  ngưỡng tối thiểu (#359). Bỏ trống ⇒ giữ mặc định
 *        0,15 vốn chỉ để lọc rác. Endpoint tra theo mô tả truyền NGUONG_KHOP_TIEN_LE.
 * @param {string} [opts.maHs]  mã đang xét — tiền lệ CÙNG NHÓM 4 SỐ được boost nhẹ.
 *        Chỉ đẩy thứ hạng, KHÔNG lọc: người gọi vẫn thấy tiền lệ nhóm khác nếu khớp thật.
 */
function searchPrecedents(description, { topK = 5, minSimilarity = null, maHs = null } = {}) {
  const desc = stripDeclarationBoilerplate(description);
  if (desc.length < 3) return [];

  const all = getAllPrecedents();
  const descTokens = [...new Set(tokenize(desc))];
  const tier1Hits = tier1HsForQuery(descTokens);
  const queryTokensObj = descTokens;
  queryTokensObj._tier1Hs = tier1Hits;
  const qCtx = prepareQueryScore(descTokens, buildQueryDiacInfo(desc));
  const nhomCanUuTien = String(maHs || '').replace(/\D/g, '').slice(0, 4);
  const threshold = minSimilarity == null ? 0.15 : minSimilarity;
  const hasTier1Hits = tier1Hits.size > 0;
  const hasNhomUuTien = nhomCanUuTien.length === 4;

  const makeEntry = (precedent, idx) => {
    const uuTienNhom = hasNhomUuTien && precedent.finalHsCode.slice(0, 4) === nhomCanUuTien;
    const diem = scorePrecedentPrepared(qCtx, precedent);
    let simTruocUuTien = hasTier1Hits ? applyTier1Boost(diem.similarity, precedent, queryTokensObj) : diem.similarity;
    if (diem.biChanTran) simTruocUuTien = Math.min(simTruocUuTien, TRAN_BI_CHAN_TRAN);
    let similarity = uuTienNhom ? Math.min(0.99, simTruocUuTien + BOOST_CUNG_NHOM) : simTruocUuTien;
    if (diem.biChanTran) similarity = Math.min(similarity, TRAN_BI_CHAN_TRAN);
    return uuTienNhom
      ? {
        _idx: idx,
        _simTruocUuTien: simTruocUuTien,
        precedent,
        similarity,
        biChanTran: diem.biChanTran,
        finalHsCode: precedent.finalHsCode,
        outcome: precedent.outcome,
        uuTienNhom: true,
      }
      : {
        _idx: idx,
        precedent,
        similarity,
        biChanTran: diem.biChanTran,
        finalHsCode: precedent.finalHsCode,
        outcome: precedent.outcome,
      };
  };

  let scored = null;
  let useSlotBuf = false;
  let slotBufDirty = false;
  let bridgeDirty = false;
  let fastCandCount = 0;
  let fastCleanFrom = 0;

  try {
    if (threshold <= 0) {
      scored = all.map(makeEntry);
    } else if (!qCtx.qDiac && accelAllHaveTokenSets) {
      useSlotBuf = true;
      const weights = qCtx.weights;
      const allTokensWeighted = weights.length === descTokens.length;
      if (qCtx.den > 0) {
        for (let wi = 0; wi < weights.length; wi += 1) {
          const pair = weights[wi];
          const t = pair[0];
          const w = pair[1];
          const listH = postingsH.get(t);
          if (listH) {
            const idfT = idf(t);
            for (let j = 0; j < listH.length; j += 1) {
              const idx = listH[j];
              if (seenBuf[idx] === 0) {
                seenBuf[idx] = 1;
                candBuf[fastCandCount] = idx;
                fastCandCount += 1;
              }
              numBuf[idx] += w;
              nameHitsBuf[idx] += 1;
              headHitsBuf[idx] += 1;
              lastHeadIdfBuf[idx] = idfT;
            }
          }
          const listN = postingsN.get(t);
          if (listN) {
            const w08 = 0.8 * w;
            for (let j = 0; j < listN.length; j += 1) {
              const idx = listN[j];
              if (seenBuf[idx] === 0) {
                seenBuf[idx] = 1;
                candBuf[fastCandCount] = idx;
                fastCandCount += 1;
              }
              numBuf[idx] += w08;
              nameHitsBuf[idx] += 1;
            }
          }
          const listS = postingsS.get(t);
          if (listS) {
            const w05 = 0.5 * w;
            for (let j = 0; j < listS.length; j += 1) {
              const idx = listS[j];
              if (seenBuf[idx] === 0) {
                seenBuf[idx] = 1;
                candBuf[fastCandCount] = idx;
                fastCandCount += 1;
              }
              numBuf[idx] += w05;
            }
          }
        }
        if (!allTokensWeighted) {
          for (let i = 0; i < descTokens.length; i += 1) {
            const list = precTokenMap.get(descTokens[i]);
            if (!list) continue;
            for (let j = 0; j < list.length; j += 1) {
              const idx = list[j];
              if (seenBuf[idx] === 0) {
                seenBuf[idx] = 1;
                candBuf[fastCandCount] = idx;
                fastCandCount += 1;
              }
            }
          }
        }
      } else {
        for (let i = 0; i < descTokens.length; i += 1) {
          const list = precTokenMap.get(descTokens[i]);
          if (!list) continue;
          for (let j = 0; j < list.length; j += 1) {
            const idx = list[j];
            if (seenBuf[idx] === 0) {
              seenBuf[idx] = 1;
              candBuf[fastCandCount] = idx;
              fastCandCount += 1;
            }
          }
        }
      }
      if (hasNhomUuTien) {
        const hsList = precByHs4.get(nhomCanUuTien);
        if (hsList) {
          for (let j = 0; j < hsList.length; j += 1) {
            const idx = hsList[j];
            if (seenBuf[idx] === 0) {
              seenBuf[idx] = 1;
              candBuf[fastCandCount] = idx;
              fastCandCount += 1;
            }
          }
        }
      }

      const den = qCtx.den;
      const qSet = qCtx.q;
      scored = new Array(fastCandCount);
      for (let c = 0; c < fastCandCount; c += 1) {
        const idx = candBuf[c];
        const num = numBuf[idx];
        const nameHits = nameHitsBuf[idx];
        const headHits = headHitsBuf[idx];
        const lastIdf = lastHeadIdfBuf[idx];
        seenBuf[idx] = 0;
        numBuf[idx] = 0;
        nameHitsBuf[idx] = 0;
        headHitsBuf[idx] = 0;
        lastHeadIdfBuf[idx] = 0;
        fastCleanFrom = c + 1;

        const precedent = all[idx];
        let sim;
        let biChanTran;
        if (den > 0) {
          const covQ = num / den;
          let hNum = 0;
          if (allTokensWeighted) {
            if (headHits === 1) {
              hNum = lastIdf;
            } else if (headHits > 1) {
              const pairs = precHeadIdfArr[idx];
              for (let pIdx = 0; pIdx < pairs.length; pIdx += 2) {
                if (qSet.has(pairs[pIdx])) hNum += pairs[pIdx + 1];
              }
            }
          } else {
            const pairs = precHeadIdfArr[idx];
            for (let pIdx = 0; pIdx < pairs.length; pIdx += 2) {
              if (qSet.has(pairs[pIdx])) hNum += pairs[pIdx + 1];
            }
          }
          const hDen = precHeadDenArr[idx];
          const covH = hDen ? hNum / hDen : 0;
          sim = covQ * (0.4 + 0.6 * Math.sqrt(covH));
          biChanTran = !nameHits;
          if (biChanTran) sim = Math.min(sim, TRAN_BI_CHAN_TRAN);
          sim = Math.min(0.99, sim);
        } else {
          sim = 0;
          biChanTran = false;
        }
        if (hasTier1Hits) sim = applyTier1Boost(sim, precedent, queryTokensObj);
        if (biChanTran) sim = Math.min(sim, TRAN_BI_CHAN_TRAN);
        const uuTienNhom = hasNhomUuTien && precedent.finalHsCode.slice(0, 4) === nhomCanUuTien;
        const simTruocUuTien = sim;
        if (uuTienNhom) sim = Math.min(0.99, sim + BOOST_CUNG_NHOM);
        if (biChanTran) sim = Math.min(sim, TRAN_BI_CHAN_TRAN);
        scored[c] = uuTienNhom
          ? {
            _idx: idx,
            _simTruocUuTien: simTruocUuTien,
            precedent,
            similarity: sim,
            biChanTran,
            finalHsCode: precedent.finalHsCode,
            outcome: precedent.outcome,
            uuTienNhom: true,
          }
          : {
            _idx: idx,
            precedent,
            similarity: sim,
            biChanTran,
            finalHsCode: precedent.finalHsCode,
            outcome: precedent.outcome,
          };
      }
    } else {
      useSlotBuf = true;
      for (let i = 0; i < descTokens.length; i += 1) {
        const list = precTokenMap.get(descTokens[i]);
        if (!list) continue;
        for (let j = 0; j < list.length; j += 1) {
          const idx = list[j];
          if (seenBuf[idx] === 0) {
            seenBuf[idx] = 1;
            candBuf[fastCandCount] = idx;
            fastCandCount += 1;
          }
        }
      }
      if (hasNhomUuTien) {
        const hsList = precByHs4.get(nhomCanUuTien);
        if (hsList) {
          for (let j = 0; j < hsList.length; j += 1) {
            const idx = hsList[j];
            if (seenBuf[idx] === 0) {
              seenBuf[idx] = 1;
              candBuf[fastCandCount] = idx;
              fastCandCount += 1;
            }
          }
        }
      }
      scored = new Array(fastCandCount);
      for (let c = 0; c < fastCandCount; c += 1) {
        const idx = candBuf[c];
        seenBuf[idx] = 0;
        fastCleanFrom = c + 1;
        scored[c] = makeEntry(all[idx], idx);
      }
    }

    scored.sort((a, b) => {
      if (b.similarity !== a.similarity) return b.similarity - a.similarity;
      const dSrc = sourceOrderOf(a.precedent.source) - sourceOrderOf(b.precedent.source);
      return dSrc !== 0 ? dSrc : a._idx - b._idx;
    });
    if (useSlotBuf) {
      slotBufDirty = true;
      for (let i = 0; i < scored.length; i += 1) {
        scored[i]._rank = i;
        slotBuf[scored[i]._idx] = i;
      }
    } else {
      for (let i = 0; i < scored.length; i += 1) scored[i]._rank = i;
    }

    // Cascade boost (B-4): gom HS của TOP-N tiền lệ đã match (sim >= 0.15). MỌI tiền lệ khác
    // cùng HS (đặc biệt cross-source: WCO OP, CBP, TCO) được cộng sàn 0,16 để bộ ba xuất hiện
    // trong bảng xếp hạng — đáp ứng nghiệm thu brief. Giới hạn TOP-5 để tránh lift hàng loạt HS.
    const SIBLING_FLOOR = 0.16;
    const CASCADE_TOP_N = 5;
    const topHits = [];
    for (let i = 0; i < scored.length && topHits.length < CASCADE_TOP_N; i += 1) {
      if (scored[i].similarity >= 0.15) topHits.push(scored[i]);
    }
    const topHsSet = new Set();
    const topHs4Set = new Set();
    for (const t of topHits) {
      const h = t.finalHsCode;
      topHsSet.add(h); topHsSet.add(h.slice(0, 6)); topHsSet.add(h.slice(0, 4));
      topHs4Set.add(h.slice(0, 4));
    }
    if (useSlotBuf && topHs4Set.size) {
      for (const hs4 of topHs4Set) {
        const list = precByHs4.get(hs4);
        if (!list) continue;
        for (let i = 0; i < list.length; i += 1) {
          const idx = list[i];
          if (slotBuf[idx] >= 0) continue;
          const entry = makeEntry(all[idx], idx);
          const slot = scored.length;
          scored.push(entry);
          slotBuf[idx] = slot;
        }
      }
    }
    for (let i = 0; i < scored.length; i += 1) {
      const r = scored[i];
      if (r.similarity >= SIBLING_FLOOR) continue;
      const h = r.finalHsCode;
      let depth = 0;
      if (topHsSet.has(h)) depth = 3;
      else if (topHsSet.has(h.slice(0, 6))) depth = 2;
      else if (topHsSet.has(h.slice(0, 4))) depth = 1;
      if (depth > 0) {
        const floored = Math.max(r.similarity, SIBLING_FLOOR);
        r.similarity = r.biChanTran ? Math.min(TRAN_BI_CHAN_TRAN, floored) : floored;
        r._cascadeBoosted = true;
        r._cascadeDepth = depth;
      }
    }

    // Brief #311 vòng 2: cầu nối confusedWith + fallback productName-tier-1.
    const BRIDGE_RATIO = 0.95; // ≈top1 (không vượt) — 0.7 từng làm cầu nối rơi dưới ngưỡng 0,15 khi top1 yếu (đo thật ca 'sealed chamber glove ports': 0,7×0,172=0,12)
    const BRIDGE_FLOOR = 0.16; // sàn bridge để vượt ngưỡng 0,15 của searchPrecedents
    const top1 = scored[0];
    const top1Sim = top1 ? top1.similarity : 0;
    if (top1Sim > 0 && topHsSet.size) {
      const topHsLong = [...topHsSet].filter((h) => h.length >= 6); // hs6 + hs8 (đã pad)
      if (topHsLong.length) {
        const unionTierTokens4 = new Set();
        for (let i = 0; i < topHsLong.length; i += 1) {
          const tierTokens = tier1HsTokens(topHsLong[i].slice(0, 8));
          if (!tierTokens) continue;
          for (const tok of tierTokens) {
            if (tok.length >= 4) unionTierTokens4.add(tok);
          }
        }
        if (unionTierTokens4.size) {
          for (const tok of unionTierTokens4) {
            const list = intlByTok4.get(tok);
            if (!list) continue;
            bridgeDirty = true;
            for (let j = 0; j < list.length; j += 1) {
              bridgeFlagBuf[list[j]] = 1;
            }
          }
        }

        const newSim = Math.max(BRIDGE_FLOOR, top1Sim * BRIDGE_RATIO);
        if (useSlotBuf) {
          for (let i = 0; i < intlIndices.length; i += 1) {
            const idx = intlIndices[i];
            const p = all[idx];
            let bridged = bridgeFlagBuf[idx] === 1;
            if (bridged) bridgeFlagBuf[idx] = 0;
            else if (Array.isArray(p.confusedWith) && p.confusedWith.length > 0) {
              bridged = checkConfusedWith(p.confusedWith, topHsLong);
            }
            if (!bridged) continue;
            const slot = slotBuf[idx];
            let r;
            if (slot < 0) {
              r = makeEntry(p, idx);
              const newSlot = scored.length;
              scored.push(r);
              slotBuf[idx] = newSlot;
            } else {
              r = scored[slot];
            }
            const bridgeSim = r.biChanTran ? Math.min(TRAN_BI_CHAN_TRAN, newSim) : newSim;
            if (bridgeSim > r.similarity) {
              r.similarity = bridgeSim;
              if (r.uuTienNhom) r._simTruocUuTien = Math.max(r._simTruocUuTien ?? 0, bridgeSim);
              r._bridgeBoosted = true;
              r.viConfusedWith = true;
            }
          }
          bridgeDirty = false;
        } else {
          for (let i = 0; i < scored.length; i += 1) {
            const r = scored[i];
            const p = r.precedent;
            const isIntl = p.source === 'RULING_CBP' || p.source === 'TCO_ABF' || p.source === 'WCO_OP';
            if (!isIntl) continue;
            let bridged = bridgeFlagBuf[r._idx] === 1;
            if (bridged) bridgeFlagBuf[r._idx] = 0;
            else if (Array.isArray(p.confusedWith) && p.confusedWith.length > 0) {
              bridged = checkConfusedWith(p.confusedWith, topHsLong);
            }
            if (!bridged) continue;
            const bridgeSim = r.biChanTran ? Math.min(TRAN_BI_CHAN_TRAN, newSim) : newSim;
            if (bridgeSim > r.similarity) {
              r.similarity = bridgeSim;
              if (r.uuTienNhom) r._simTruocUuTien = Math.max(r._simTruocUuTien ?? 0, bridgeSim);
              r._bridgeBoosted = true;
              r.viConfusedWith = true;
            }
          }
          bridgeDirty = false;
        }
      }
    }

    if (slotBufDirty) {
      for (let i = 0; i < scored.length; i += 1) {
        slotBuf[scored[i]._idx] = -1;
      }
      slotBufDirty = false;
    }

    return scored
      .filter((x) => x.similarity >= threshold
        && !(threshold >= NGUONG_KHOP_TIEN_LE && x.biChanTran === true)
        && !(threshold >= NGUONG_KHOP_TIEN_LE && x.uuTienNhom === true && (x._simTruocUuTien ?? x.similarity) < threshold))
      .sort((a, b) => {
        if (b.similarity !== a.similarity) return b.similarity - a.similarity;
        const dDepth = (b._cascadeDepth || 0) - (a._cascadeDepth || 0);
        if (dDepth !== 0) return dDepth;
        const dSrc = sourceOrderOf(a.precedent.source) - sourceOrderOf(b.precedent.source);
        if (dSrc !== 0) return dSrc;
        if (a._rank != null && b._rank != null) return a._rank - b._rank;
        if (a._rank != null) return -1;
        if (b._rank != null) return 1;
        return a._idx - b._idx;
      })
      .slice(0, topK)
      .map((r) => {
        delete r._idx;
        delete r._rank;
        delete r._simTruocUuTien;
        return formatPrecedentHit(r);
      });
  } finally {
    if (fastCleanFrom < fastCandCount) {
      for (let c = fastCleanFrom; c < fastCandCount; c += 1) {
        const idx = candBuf[c];
        seenBuf[idx] = 0;
        numBuf[idx] = 0;
        nameHitsBuf[idx] = 0;
        headHitsBuf[idx] = 0;
        lastHeadIdfBuf[idx] = 0;
      }
    }
    if (slotBufDirty && scored) {
      for (let i = 0; i < scored.length; i += 1) {
        const idx = scored[i]._idx;
        if (idx >= 0) slotBuf[idx] = -1;
      }
    }
    if (bridgeDirty) {
      for (let i = 0; i < intlIndices.length; i += 1) {
        bridgeFlagBuf[intlIndices[i]] = 0;
      }
    }
  }
}

// Ngưỡng: ≥ 0,5 mới đủ cộng điểm cho ứng viên đã có mã đó. KHÔNG tự đưa mã
// tiền lệ vào danh sách: đo trên 218 tên mục từ điển mâu thuẫn, ở ngưỡng 0,7 lẫn
// 0,9 cứ 2 lần đưa vào thì ~1 lần sai nhóm ("máy in nhiệt" → máy in lưới,
// "cáp nguồn" → bộ cấp nguồn LED) — khớp từ vựng không đủ tin để thêm mã.
// precedentMatches vẫn trả về để ERP/LLM tự cân nhắc.
const BOOST_MIN = 0.5;

function applyPrecedentBoost(suggestions, description) {
  const matches = searchPrecedents(description, { topK: 3 });
  const approved = matches.find((m) => m.outcome === 'APPROVED' && m.similarity >= BOOST_MIN);
  if (!approved) {
    return { suggestions, precedentMatches: matches, precedentDrove: false };
  }

  const reasoning = `Tương tự ${approved.precedent.tbTchqNumber || approved.precedent.precedentId} (${Math.round(approved.similarity * 100)}%)`;
  let touched = false;
  const boosted = suggestions.map((s) => {
    if (normalizeHs(s.hsCode) !== approved.finalHsCode) return s;
    touched = true;
    return {
      ...s,
      confidence: (Number(s.confidence) || 0) + Math.round(approved.similarity * 12),
      precedentReasoning: reasoning,
    };
  });
  if (!touched) {
    // Có tiền lệ nhưng không ứng viên nào mang mã đó: KHÔNG được gắn GIR-4 —
    // tiền lệ không quyết định gì cả (trước đây vẫn gắn, audit trail sai).
    return { suggestions, precedentMatches: matches, precedentDrove: false };
  }
  boosted.sort((a, b) => (b.confidence || 0) - (a.confidence || 0));

  return {
    suggestions: boosted,
    precedentMatches: matches,
    // Chỉ là cờ "tiền lệ đã đẩy thứ hạng" — việc có trích GIR 4 hay không do lib/gir.js quyết.
    precedentDrove: true,
  };
}

// Đếm số nguồn ĐỘC LẬP (loaiNguon khác nhau + URL khác nhau) đồng thuận cùng outcomeHs.
// Dùng cho rankingSignals.soNguonDongThuan — không đưa vào basis/GIR (luật bất biến).
//
// #725 lỗi 46: trước đây đếm MỌI tiền lệ cùng 4 số đầu với mã chốt ("41 nguồn độc lập đồng thuận 85369094" = TB kết luận
// 8536.xx cho pinblock, POGO board, nắp chụp tụ…) → người đọc tưởng 41 nguồn đồng thuận cho CHÍNH hàng đang phân loại.
// Nay `hang` ({ tenHang, moTa }) là bắt buộc để đếm: chỉ tiền lệ có TÊN HÀNG GIỐNG hàng đang phân loại
// (lib/giong-ten-hang.js — danh từ chính + ≥ 60 % từ tên lõi) VÀ kết luận ĐÚNG mã: TB-TCHQ (mã 8 số) phải trùng 8 số; nguồn
// chỉ tới 6 số (WCO, TCO/CBP đệm "00") trùng 6 số. Thiếu `hang` → 0 nguồn (không đếm theo mã nữa — đếm theo mã là đếm sai).
function countIndependentSources(finalHsCode, hang = null) {
  const index = loadFlatPrecedents();
  const target = String(finalHsCode || '').replace(/\D/g, '');
  const rong = { total: 0, independent: 0, byLoai: {}, sample: [] };
  if (!target || !hang || !(hang.tenHang || hang.moTa)) return rong;
  const { doGiongTenHang } = require('./giong-ten-hang');
  const peers = index.filter((p) => {
    const oh = String(p.outcomeHs || p.finalHsCode || '').replace(/\D/g, '');
    const cungMa = oh === target || (p.loaiNguon !== 'TB-TCHQ' && /00$/.test(oh) && target.length >= 6 && oh.slice(0, 6) === target.slice(0, 6));
    if (!cungMa) return false;
    return doGiongTenHang(hang, p.productNameRaw).giong;
  });
  if (!peers.length) return rong;
  const byLoai = {};
  for (const p of peers) byLoai[p.loaiNguon] = (byLoai[p.loaiNguon] || 0) + 1;
  const seen = new Set();
  const indep = [];
  for (const p of peers) {
    const key = `${p.loaiNguon}|${p.sourceUrl || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    indep.push(p);
  }
  return {
    total: peers.length,
    independent: indep.length,
    byLoai,
    sample: indep.slice(0, 3).map((p) => ({ id: p.precedentId, loaiNguon: p.loaiNguon, sourceUrl: p.sourceUrl, xacMinh: p.xacMinh, ten: String(p.productNameRaw || '').slice(0, 80) })),
  };
}

module.exports = {
  searchPrecedents,
  findBySoHieu,
  stripDeclarationBoilerplate,
  detectSet,
  applyPrecedentBoost,
  loadFlatPrecedents,
  countIndependentSources,
  tier1HsTokens,
  tier1HsForQuery,
  canonDiacriticToken,
  coGiuDauTienLe,
  NGUONG_KHOP_TIEN_LE,
  OUTCOME_ENUM,
  // exposed for tests
  reset: () => {
    flatIndex = null;
    deadPrefixIndex = null;
    allPrecedentsCache = null;
    indexedFlatLen = -1;
    indexedDeadLen = -1;
    precTokenMap = null;
    precByHs4 = null;
    intlIndices = null;
    postingsH = null;
    postingsN = null;
    postingsS = null;
    precHeadIdfArr = null;
    precHeadDenArr = null;
    accelAllHaveTokenSets = false;
    intlByTok4 = null;
    seenBuf = null;
    candBuf = null;
    numBuf = null;
    nameHitsBuf = null;
    headHitsBuf = null;
    lastHeadIdfBuf = null;
    slotBuf = null;
    bridgeFlagBuf = null;
    tier1ByHs = null;
    tier1PhraseIndex = null;
    tier1Phrases = null;
    tier1TokenToPhrases = null;
    wcoOp.reset();
  },
};