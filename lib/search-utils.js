const { searchData, taxData } = require('./data');
const { acftaForOrigin } = require('./acfta');
const { expandSearchQuery } = require('./search-query-expand');
const { getBrandHint } = require('./glossary');
const { lookupAliases } = require('./hs-aliases');
const { lookupTradeTerms } = require('./trade-synonyms');
const { contextPlainOf, contextHitCounts, dongHopNhat, SO_DONG } = require('./hs-breadcrumb');
const { nhomTheoTen } = require('./tri-thuc/dau-ten');
const { hoSoChu } = require('./tri-thuc/ho-so-chu');
const { LOW_CONFIDENCE_THRESHOLD } = require('./search-low-confidence');
const { isChapter98, userAskedForChapter98 } = require('./chapter98');
const { parseCommodityQuery } = require('./query-parse');
const { resolveHeading } = require('./decision-tables');
const { cleanTenZhOf } = require('./bieu-thue-zh');

const ACFTA_CN_CACHE = new Map();
function acftaCnTplOf(acfta, mfn) {
  const key = `${acfta ?? ''}\u0000${mfn ?? ''}`;
  let tpl = ACFTA_CN_CACHE.get(key);
  if (tpl === undefined) {
    tpl = acftaForOrigin(acfta, 'CN', mfn);
    ACFTA_CN_CACHE.set(key, tpl);
  }
  return tpl;
}
function acftaCnCopy(acfta, mfn) {
  const tpl = acftaCnTplOf(acfta, mfn);
  return tpl ? { ...tpl } : null;
}

const CHAR_PLAIN_CACHE = new Map();
function isPositional1To1(raw, plain) {
  if (raw.length !== plain.length) return false;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 0x80) {
      if (code !== plain.charCodeAt(i)) return false;
      continue;
    }
    if (code >= 0xd800 && code <= 0xdfff) return false;
    let mapped = CHAR_PLAIN_CACHE.get(code);
    if (mapped === undefined) {
      mapped = removeDiacritics(raw[i]);
      CHAR_PLAIN_CACHE.set(code, mapped);
    }
    if (mapped !== plain[i]) return false;
  }
  return true;
}

function toOneByteIfPossible(text) {
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) > 0xff) return text;
  }
  return Buffer.from(text, 'latin1').toString('latin1');
}

const OWN_WORD_RE_CACHE = new Map();
function wordBoundaryRe(word) {
  let re = OWN_WORD_RE_CACHE.get(word);
  if (!re) {
    const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`(^|[^\\p{L}\\d])${esc}([^\\p{L}\\d]|$)`, 'u');
    if (OWN_WORD_RE_CACHE.size < 4096) OWN_WORD_RE_CACHE.set(word, re);
  }
  return re;
}

function isAsciiString(text) {
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) >= 128) return false;
  }
  return true;
}

function isAsciiAlnum(code) {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122)
  );
}

function hasWordAscii(haystack, needle) {
  const nLen = needle.length;
  const hLen = haystack.length;
  let pos = haystack.indexOf(needle, 0);
  while (pos !== -1) {
    if (pos === 0 || !isAsciiAlnum(haystack.charCodeAt(pos - 1))) {
      const end = pos + nLen;
      if (end === hLen || !isAsciiAlnum(haystack.charCodeAt(end))) return true;
    }
    pos = haystack.indexOf(needle, pos + 1);
  }
  return false;
}

function ownRe(oc) {
  if (!oc.re) oc.re = wordBoundaryRe(oc.w);
  return oc.re;
}

function ownRePlain(oc) {
  if (!oc.rePlain) oc.rePlain = wordBoundaryRe(oc.wp);
  return oc.rePlain;
}

let wordScoreW = new Float64Array(64);
let wordScoreWp = new Float64Array(64);
let uPlainHit = new Uint8Array(64);
let uPlainStamp = new Uint32Array(64);
let uStampSeq = 0;

function ensureUPlainBuffers(need) {
  if (need > uPlainHit.length) {
    uPlainHit = new Uint8Array(need);
    uPlainStamp = new Uint32Array(need);
    uStampSeq = 0;
  }
}

/**
 * Điểm mồi cho ứng viên đến từ bảng alias (tiền lệ tờ khai đã thông quan).
 *
 * Đặt cao hơn mọi điểm khớp từ khoá (tối đa ~250) là CỐ Ý: rất nhiều mã đúng có
 * tên chính thức là "Loại khác", không từ khoá nào chạm tới. Một cụm từ đã được
 * khai đúng hàng chục lần đáng tin hơn một dòng biểu thuế tình cờ trùng chữ.
 */
const ALIAS_BASE_SCORE = { high: 300, medium: 200, low: 120 };

/**
 * Ngưỡng cho lớp ngữ cảnh dòng dư. BA SỐ NÀY ĐO RA, KHÔNG PHẢI ĐOÁN.
 *
 * Đo trên ĐỦ 763 tờ khai giữ riêng, alias + từ điển bật ở mọi lượt, chỉ đổi
 * riêng ba số này (top-1 / top-3 ở mức 8 số — mức khắt khe nhất):
 *   TẮT hẳn lớp ngữ cảnh   →  8,9 / 14,0
 *   2 token / 0,4 / 12đ    →  9,4 / 14,5   ← đang dùng
 *   3 token / 0,6 /  8đ    →  9,0 / 14,0   ngang với tắt hẳn
 *
 * 24/12/2026 (#3229): chữ của lớp này đổi từ câu do AI viết sang tên các dòng tiêu đề cha trong biểu thuế, và
 * dòng dư chỉ được cộng điểm khi qua đúng hai ngưỡng dưới đây. Trước đó một mô tả dài hàng chục từ, trùng rời
 * vài từ phổ biến, cũng cộng điểm cho hàng trăm dòng dư và đẩy nhóm đúng xuống.
 *
 * HAI CÁI BẪY ĐÃ SẬP, ghi lại để khỏi sập lần nữa:
 *
 * 1. Đừng chỉnh ba số này trên tập con. Quét trên 300 tờ khai đầu cho kết quả
 *    NGƯỢC LẠI: 3/0,6/8 thắng 2/0,4/12 ở mức chương (35,3 so với 34,3). Chạy
 *    đủ 763 thì thứ tự đảo. Chênh lệch ở đây cỡ 1–4 tờ khai, tập con không đủ
 *    phân giải. Đo thì đo đủ, mất 16 phút.
 *
 * 2. Lần đầu bộ ba 2/0,4/12 này bị kết tội oan là làm giảm kết quả. Thủ phạm
 *    thật là MẪU SỐ tính tỉ lệ (xem chỗ dựng contextTokens bên dưới), không
 *    phải ngưỡng. Sửa mẫu số xong thì không cấu hình nào còn tệ hơn tắt hẳn.
 *    Thấy lớp này có vẻ kém thì soi lại cách đếm trước khi vặn ngưỡng.
 */
const CONTEXT_MIN_HITS = 2;
const CONTEXT_MIN_RATIO = 0.4;
const CONTEXT_WEIGHT = 12;

/**
 * Điểm mồi cho ứng viên đến từ từ điển tên thương mại (data/trade-synonyms.json).
 *
 * Cao hơn alias vì đây là bảng NGƯỜI SOẠN đọc biểu thuế rồi chốt, có sourceVi
 * dẫn chứng — còn alias là thống kê từ tờ khai cũ, đúng theo số đông chứ không
 * theo văn bản. Mục confidence "low" cố tình đặt dưới alias "high": bảng tay
 * thừa nhận mình chưa chắc thì không được đè lên bằng chứng thực tế.
 */
// high phải thắng điểm từ khoá biểu thuế chương dày (vd Ch.72 thường 600–1000),
// nếu không lá "Loại khác" do người soạn chốt (OZV-1315 → 72112390) mãi thua anh em
// khớp chữ "chiều dày…" trong tên dòng thuế.
const TRADE_BASE_SCORE = { high: 900, medium: 330, low: 260 };
const TRADE_WHEN_MATERIAL_BOOST = 25;

// Biểu thức nhận diện 5 họ vật liệu có ranh giới từ Unicode an toàn, tuyến tính
// (không nested quantifier, không backtracking trên đầu vào dài).
const RE_WHEN_NEG_PAREN = /\((?:không phải|trừ)[^()]*\)/g;
const RE_WHEN_NEG_CLAUSE = /(?:^|[^\p{L}\d])(?:không phải|trừ)(?=$|[^\p{L}\d])[^,;()]*/gu;

const RE_Q_INOX = /(?<![\p{L}\d])(?:inox|thép không gỉ|thep khong gi|stainless|sus ?30[46])(?![\p{L}\d])/u;
const RE_W_INOX = /(?<![\p{L}\d])(?:thép không gỉ|inox|stainless)(?![\p{L}\d])/u;

const RE_Q_GANG = /(?<![\p{L}\d])(?:gang|cast iron)(?![\p{L}\d])/u;
const RE_W_GANG = /(?<![\p{L}\d])gang(?![\p{L}\d])/u;

const RE_Q_SAT_THEP = /(?<![\p{L}\d])(?:sắt|thép|iron|steel)(?![\p{L}\d])/u;
const RE_W_SAT_THEP = /(?<![\p{L}\d])(?:sắt|thép|gang)(?![\p{L}\d])/u;

const RE_DONG = /(?<![\p{L}\d])(?:(?<!hợp )đồng(?![\p{L}\d])(?! (?:hồ|bộ|nhất|thời|loạt|ý|nghĩa|dạng|phục|trục|tâm|phân|vị|xu)(?![\p{L}\d]))|đồng thau|brass|copper)(?![\p{L}\d])/u;

const RE_Q_NHUA = /(?<![\p{L}\d])(?:nhựa|chất dẻo|plastic|pvc|ppr|hdpe|pe|pp|pu|ptfe)(?![\p{L}\d])/u;
const RE_W_NHUA = /(?<![\p{L}\d])(?:nhựa|chất dẻo|plastic)(?![\p{L}\d])/u;

/**
 * Nhận diện 5 họ vật liệu có ranh giới từ Unicode an toàn trên truy vấn.
 * Dùng chung cho `whenMaterialBoost` và `api/search.js` (tránh lặp regex).
 *
 * @param {string} query
 * @returns {{inox: boolean, gang: boolean, satThep: boolean, dong: boolean, nhua: boolean, hasAny: boolean}}
 */
function detectQueryMaterials(query) {
  const q = String(query || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const inox = RE_Q_INOX.test(q);
  const gang = RE_Q_GANG.test(q);
  const satThep = RE_Q_SAT_THEP.test(q);
  const dong = RE_DONG.test(q);
  const nhua = RE_Q_NHUA.test(q);
  return {
    inox,
    gang,
    satThep,
    dong,
    nhua,
    hasAny: inox || gang || satThep || dong || nhua,
  };
}

/**
 * Cộng điểm ưu tiên khi truy vấn nêu rõ họ vật liệu khớp phần khẳng định của
 * `whenVi` (đã loại bỏ mệnh đề phủ định "không phải ..." / "trừ ...").
 *
 * @param {string} query
 * @param {string} whenVi
 * @returns {number} 0 hoặc TRADE_WHEN_MATERIAL_BOOST (25)
 */
function whenMaterialBoost(query, whenVi) {
  if (!query || !whenVi) return 0;
  const mat = detectQueryMaterials(query);
  if (!mat.hasAny) return 0;

  const whenPositive = String(whenVi)
    .normalize('NFC')
    .toLowerCase()
    .replace(RE_WHEN_NEG_PAREN, ' ')
    .replace(RE_WHEN_NEG_CLAUSE, ' ')
    .replace(/\s+/g, ' ');

  if (mat.inox && RE_W_INOX.test(whenPositive)) return TRADE_WHEN_MATERIAL_BOOST;
  if (mat.gang && RE_W_GANG.test(whenPositive)) return TRADE_WHEN_MATERIAL_BOOST;
  if (!mat.inox && mat.satThep && RE_W_SAT_THEP.test(whenPositive)) {
    return TRADE_WHEN_MATERIAL_BOOST;
  }
  if (mat.dong && RE_DONG.test(whenPositive)) return TRADE_WHEN_MATERIAL_BOOST;
  if (mat.nhua && RE_W_NHUA.test(whenPositive)) return TRADE_WHEN_MATERIAL_BOOST;
  return 0;
}
/**
 * Lá do bảng quyết định chốt bằng thuộc tính đứng trên mọi tín hiệu tên gọi —
 * đó là ý nghĩa của "cây quyết định": tên đưa tới nhóm, thuộc tính chốt lá.
 */
const DECISION_BOOST = 300;
/** Lá còn khả dĩ theo bảng (chưa đủ dữ kiện để chốt) đứng trên lá đã bị loại. */
const NARROW_BOOST = 120;

/** Ứng viên thêm ngoài phần khớp chữ biểu thuế (từ điển, tiền lệ, bảng quyết định). null khi biểu thuế hiện hành không có mã hoặc `csOnly` loại. */
function taoUngVien(hs, csOnly, score, source, them = {}) {
  const full = taxData[hs];
  if (!full || (csOnly && !full.cs)) return null;
  return {
    hsCode: hs,
    nameVi: full.vn || '',
    score,
    source,
    taxNkPreferential: full.mfn || null,
    taxAcfta: full.acfta || null,
    taxAcftaChina: acftaCnCopy(full.acfta, full.mfn),
    taxVat: full.vat || null,
    policyByHs: full.cs || null,
    hasPolicyWarning: Boolean(full.cs), // `cs` ở biểu thuế là chữ chính sách, không phải cờ '1' như ở search.json
    ...them,
  };
}

/**
 * Trộn ứng viên từ từ điển tên thương mại, và LOẠI HẲN các mã mà từ điển đã chỉ
 * đích danh là bẫy nhầm lẫn.
 *
 * Vì sao loại hẳn chứ không chỉ trừ điểm: hỏi "tấm thép làm khuôn nhựa" mà máy
 * trả về bộ khuôn 8480 thì người khai rất dễ gật — tên hàng nghe khớp hoàn
 * toàn. Trừ điểm chỉ đẩy nó xuống hạng hai, vẫn nằm trong tầm mắt. Mã bị loại
 * được trả ra ở trường riêng kèm lý do, nên đây là loại CÔNG KHAI, không phải
 * giấu đi.
 *
 * @returns {{list: Array, avoided: Array, trade: Array, excluded: Array}}
 */
function injectTradeCandidates(query, scored, csOnly, tra, khongLoai = false) {
  const { excluded } = tra;
  const matches = khongLoai ? tra.matches.map((m) => ({ ...m, avoid: [] })) : tra.matches;
  if (!matches.length) return { list: scored, avoided: [], trade: [], excluded };

  const avoidRules = [];
  for (const m of matches) for (const a of m.avoid || []) avoidRules.push({ ...a, entryId: m.entryId });

  const avoided = [];
  let list = scored;
  if (avoidRules.length) {
    const kept = [];
    for (const c of scored) {
      const rule = avoidRules.find((a) => c.hsCode.startsWith(a.prefix));
      if (rule) {
        avoided.push({ hsCode: c.hsCode, nameVi: c.nameVi, prefix: rule.prefix, whyVi: rule.whyVi, entryId: rule.entryId });
        continue;
      }
      kept.push(c);
    }
    list = kept;
  }

  const byHs = new Map(list.map((c) => [c.hsCode, c]));
  for (const m of matches) {
    for (const c of m.candidates) {
      const base = (TRADE_BASE_SCORE[c.confidence] || 200) + whenMaterialBoost(query, c.whenVi);
      const meta = {
        entryId: m.entryId,
        titleVi: m.titleVi,
        matchedTerms: m.matchedTerms,
        whenVi: c.whenVi,
        confidence: c.confidence,
        basis: m.basis,
        sourceVi: m.sourceVi,
      };
      if (c.prefix) {
        // Ứng viên cấp NHÓM: tên gọi chỉ nói được tới nhóm. Cộng điểm cho lá đã
        // khớp lời văn trong nhóm; lá 8 số do bảng quyết định (thuộc tính) chọn.
        let boosted = 0;
        for (const s of list) {
          if (!s.hsCode.startsWith(c.hsCode)) continue;
          s.score += base;
          s.tradeMatch = { ...meta, viaPrefix: c.hsCode };
          boosted++;
        }
        if (!boosted) {
          // Không lá nào khớp lời văn → đưa nhóm vào với điểm thấp hơn để nó
          // hiện ra; bảng quyết định / câu hỏi gạn sẽ dẫn xuống lá.
          for (const hs of c.leaves.slice(0, 40)) {
            if (byHs.has(hs)) continue;
            const candidate = taoUngVien(hs, csOnly, base - 60, 'trade-synonyms', { tradeMatch: { ...meta, viaPrefix: c.hsCode } });
            if (!candidate) continue;
            list.push(candidate);
            byHs.set(hs, candidate);
          }
        }
        continue;
      }
      const existing = byHs.get(c.hsCode);
      if (existing) {
        existing.score += base;
        existing.tradeMatch = meta;
        continue;
      }
      const candidate = taoUngVien(c.hsCode, csOnly, base, 'trade-synonyms', { tradeMatch: meta });
      if (!candidate) continue;
      list.push(candidate);
      byHs.set(c.hsCode, candidate);
    }
  }

  return { list, avoided, trade: matches, excluded };
}

/**
 * Nhóm của tên khách gõ theo hai từ điển tên hàng (lib/tri-thuc/dau-ten.js): cộng điểm cho ba dòng khớp nhất của nhóm đó; nhóm chưa có dòng nào thì
 * đưa ba dòng hợp câu nhất vào. Khớp trọn tên ngang mục "high" của từ điển người soạn; khớp một phần đầu tên thì được đúng phần đó.
 */
function injectTenHang(query, list, csOnly) {
  const theoNhom = new Map();
  for (const c of list) {
    const k = c.hsCode.slice(0, 4);
    if (theoNhom.has(k)) theoNhom.get(k).push(c); else theoNhom.set(k, [c]);
  }
  for (const { ma4, diem } of nhomTheoTen(query)) {
    const base = TRADE_BASE_SCORE.high * diem;
    if (theoNhom.has(ma4)) for (const c of theoNhom.get(ma4).sort((a, b) => b.score - a.score).slice(0, SO_DONG)) c.score += base;
    else for (const { hs, khop } of dongHopNhat(ma4, query, csOnly)) list.push(taoUngVien(hs, csOnly, base + khop, 'tu-dien-ten-hang'));
  }
}

/**
 * Trộn ứng viên từ bảng alias vào danh sách khớp theo lời văn biểu thuế.
 * Mã đã có sẵn thì cộng điểm; mã chưa có thì thêm mới.
 */
function injectAliasCandidates(scored, csOnly, matches) {
  const byHs = new Map(scored.map((c) => [c.hsCode, c]));
  for (const m of matches) {
    const base = ALIAS_BASE_SCORE[m.confidence] || 100;
    const aliasMeta = {
      phrase: m.phrase,
      declarationCount: m.declarationCount,
      confidence: m.confidence,
      share: m.share,
    };

    const existing = byHs.get(m.hsCode);
    if (existing) {
      existing.score += base;
      existing.aliasMatch = aliasMeta;
      continue;
    }

    const candidate = taoUngVien(m.hsCode, csOnly, base, 'oz-alias', { aliasMatch: aliasMeta });
    if (!candidate) continue;
    scored.push(candidate);
    byHs.set(m.hsCode, candidate);
  }
  return scored;
}

function removeDiacritics(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

// Mệnh đề CÔNG DỤNG trong tên dòng biểu thuế: "Ống … dùng cho … nồi cơm điện",
// "Công tắc mini thích hợp dùng cho nồi cơm điện", "Bộ phận của máy bơm". Phần
// sau mốc này nói hàng dùng CHO cái gì, không phải hàng LÀ cái gì. Trước đây
// "nồi cơm điện" khớp nguyên cụm ở đuôi dòng ống thép 7306 nên thắng "Nồi nấu
// cơm" 8516. Từ/cụm chỉ khớp ở mệnh đề công dụng được tính USAGE_WEIGHT điểm.
// Không lấy "dùng trong/dùng để/dùng làm": "Đồ dùng trong văn phòng" là tên hàng.
const USAGE_MARKER_RE = /\b(?:thích hợp )?(?:dùng cho|sử dụng cho|lắp vào|dành cho|chuyên dùng cho|của)\b/;
const USAGE_WEIGHT = 0.4;
function headOfLine(text) {
  const m = USAGE_MARKER_RE.exec(text);
  if (!m) return text;
  // Dòng bộ phận bắt đầu ngay bằng mốc ("- - Của máy thuộc nhóm 84.65", "Dùng cho
  // máy…") không có tên hàng riêng: cả dòng LÀ định nghĩa, không hạ điểm.
  const head = text.slice(0, m.index).replace(/[-\s]+/g, ' ').trim();
  return head.length < 3 ? text : text.slice(0, m.index);
}
// 1 = khớp ở phần tên hàng; USAGE_WEIGHT = chỉ khớp ở mệnh đề công dụng; 0 = không khớp.
function hitWeight(full, head, needle) {
  if (!full.includes(needle)) return 0;
  return head === full || head.includes(needle) ? 1 : USAGE_WEIGHT;
}

function rarestGramPosting(str, bigramPostings, trigramPostings) {
  let best = null;
  let bestLen = Infinity;
  const len = str.length;
  if (len >= 3) {
    let checkedTri = false;
    for (let i = 0; i < len - 2; i += 1) {
      const c0 = str.charCodeAt(i);
      const c1 = str.charCodeAt(i + 1);
      const c2 = str.charCodeAt(i + 2);
      if ((c0 | c1 | c2) > 255) continue;
      checkedTri = true;
      const post = trigramPostings.get((c0 << 16) | (c1 << 8) | c2);
      if (!post) return null;
      if (post.length < bestLen) {
        best = post;
        bestLen = post.length;
        if (bestLen <= 8) return best;
      }
    }
    if (checkedTri) return best;
  }
  for (let i = 0; i < len - 1; i += 1) {
    const key = (str.charCodeAt(i) << 16) | str.charCodeAt(i + 1);
    const post = bigramPostings.get(key);
    if (!post) return null;
    if (post.length < bestLen) {
      best = post;
      bestLen = post.length;
      if (bestLen <= 8) break;
    }
  }
  return best;
}

function canMatchGramIndex(plain, pos1To1, gramIndex) {
  if (!gramIndex || !pos1To1 || plain.length < 2) return true;
  return rarestGramPosting(plain, gramIndex.bigramPostings, gramIndex.trigramPostings) !== null;
}

function markPostingBits(bits, post) {
  if (!post) return;
  for (let i = 0; i < post.length; i += 1) {
    const idx = post[i];
    bits[idx >>> 5] |= 1 << (idx & 31);
  }
}

// Tiền tính một lần cho bảng biểu thuế (vnLower, vnPlain, vnHead, vnHeadPlain,
// pos1To1, full, acftaCnTpl và chỉ mục bigram/trigram) để mỗi truy vấn không
// lặp chuẩn hoá NFD, regex, phân tích ACFTA hay quét toàn bộ 11.871 dòng.
let cachedSearchSource = null;
let cachedTaxSource = null;
let cachedSearchLen = -1;
let cachedSearchMeta = null;
function getSearchMeta() {
  if (
    cachedSearchMeta &&
    cachedSearchSource === searchData &&
    cachedTaxSource === taxData &&
    cachedSearchLen === searchData.length
  ) {
    return cachedSearchMeta;
  }
  const len = searchData.length;
  const arr = new Array(len);
  const bitsetWords = (len + 31) >>> 5;
  const csMask = new Uint32Array(bitsetWords);
  const nonLinhTruongMask = new Uint32Array(bitsetWords);
  const hasMayMask = new Uint32Array(bitsetWords);
  const hs8415Mask = new Uint32Array(bitsetWords);
  const hs852Mask = new Uint32Array(bitsetWords);
  const bigramBuckets = new Map();
  const trigramBuckets = new Map();
  const hsToIndices = new Map();
  const hs4ToIndices = new Map();
  const nonPos1List = [];
  const zhList = [];
  for (let i = 0; i < len; i += 1) {
    const item = searchData[i];
    const vn = (item.vn || '').toLowerCase();
    const vnPlain = toOneByteIfPossible(removeDiacritics(vn));
    const vnHead = headOfLine(vn);
    const hasUsageMarker = vnHead !== vn;
    const vnHeadPlain = hasUsageMarker ? toOneByteIfPossible(removeDiacritics(vnHead)) : vnPlain;
    const headPlainInVnPlain = !hasUsageMarker || vnPlain.includes(vnHeadPlain);
    const headPlainIsAscii = isAsciiString(vnHeadPlain);
    const pos1To1 = isPositional1To1(vn, vnPlain);
    const headPos1To1 = hasUsageMarker ? isPositional1To1(vnHead, vnHeadPlain) : pos1To1;
    const hasMayInVn = vn.includes('máy') || vn.includes('may');
    const hasLinhTruong = vnPlain.includes('linh truong');
    const zh = item.zh || '';
    const full = taxData[item.hs] || {};
    arr[i] = {
      idx: i,
      item,
      full,
      acftaCnTpl: acftaCnTplOf(full.acfta, full.mfn),
      vn,
      vnPlain,
      vnHead,
      vnHeadPlain,
      headPlainInVnPlain,
      headPlainIsAscii,
      pos1To1,
      headPos1To1,
      hasUsageMarker,
      hasMayInVn,
      hasLinhTruong,
      zh,
      zhLen: zh.length,
    };

    const wordIdx = i >>> 5;
    const bitMask = 1 << (i & 31);
    if (item.cs === '1') csMask[wordIdx] |= bitMask;
    if (!hasLinhTruong) nonLinhTruongMask[wordIdx] |= bitMask;
    if (hasMayInVn) hasMayMask[wordIdx] |= bitMask;
    if (item.hs.startsWith('8415')) hs8415Mask[wordIdx] |= bitMask;
    if (item.hs.startsWith('852')) hs852Mask[wordIdx] |= bitMask;

    if (pos1To1) {
      const pLen = vnPlain.length;
      for (let p = 0; p < pLen - 1; p += 1) {
        const c0 = vnPlain.charCodeAt(p);
        const c1 = vnPlain.charCodeAt(p + 1);
        const biKey = (c0 << 16) | c1;
        let biBucket = bigramBuckets.get(biKey);
        if (!biBucket) {
          biBucket = [i];
          bigramBuckets.set(biKey, biBucket);
        } else if (biBucket[biBucket.length - 1] !== i) {
          biBucket.push(i);
        }
        if (p < pLen - 2) {
          const c2 = vnPlain.charCodeAt(p + 2);
          if ((c0 | c1 | c2) <= 255) {
            const triKey = (c0 << 16) | (c1 << 8) | c2;
            let triBucket = trigramBuckets.get(triKey);
            if (!triBucket) {
              triBucket = [i];
              trigramBuckets.set(triKey, triBucket);
            } else if (triBucket[triBucket.length - 1] !== i) {
              triBucket.push(i);
            }
          }
        }
      }
    } else {
      nonPos1List.push(i);
    }
    if (zh.length > 0) zhList.push(i);

    let hsIdxs = hsToIndices.get(item.hs);
    if (!hsIdxs) {
      hsIdxs = [i];
      hsToIndices.set(item.hs, hsIdxs);
    } else {
      hsIdxs.push(i);
    }
    const hs4 = item.hs.slice(0, 4);
    let hs4Idxs = hs4ToIndices.get(hs4);
    if (!hs4Idxs) {
      hs4Idxs = [i];
      hs4ToIndices.set(hs4, hs4Idxs);
    } else {
      hs4Idxs.push(i);
    }
  }
  const IndexArray = len <= 65535 ? Uint16Array : Uint32Array;
  const bigramPostings = new Map();
  for (const [key, bucket] of bigramBuckets) {
    bigramPostings.set(key, IndexArray.from(bucket));
  }
  const trigramPostings = new Map();
  for (const [key, bucket] of trigramBuckets) {
    trigramPostings.set(key, IndexArray.from(bucket));
  }
  const bundle = {
    rows: arr,
    bigramPostings,
    trigramPostings,
    nonPos1Indices: IndexArray.from(nonPos1List),
    zhIndices: IndexArray.from(zhList),
    hsToIndices,
    hs4ToIndices,
    bitsetWords,
    candBits: new Uint32Array(bitsetWords),
    seenOnce: new Uint32Array(bitsetWords),
    candIdxBuf: new Int32Array(len),
    rowWordMask: new Uint32Array(len),
    csMask,
    nonLinhTruongMask,
    hasMayMask,
    hs8415Mask,
    hs852Mask,
  };
  cachedSearchSource = searchData;
  cachedTaxSource = taxData;
  cachedSearchLen = len;
  cachedSearchMeta = bundle;
  return bundle;
}

function buildQueryScorePrep(
  searchKeyword,
  extraTokens,
  keywordPlain = removeDiacritics(searchKeyword),
  gramIndex = null,
) {
  const splitSearch = searchKeyword.split(/\s+/);
  const own = splitSearch.filter((w) => w.length >= 2);
  const words = [...splitSearch, ...extraTokens];
  const uniqueWords = [];
  const wordChecks = [];
  const wordSeen = new Map();
  const plainSeen = new Map();
  let hasDupWord = false;
  let hasFourDigits = false;
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w.length < 2) continue;
    const prevIdx = wordSeen.get(w);
    if (prevIdx !== undefined) {
      hasDupWord = true;
      const prev = wordChecks[prevIdx];
      wordChecks.push({
        word: prev.word,
        wordPlain: prev.wordPlain,
        pos1To1: prev.pos1To1,
        canMatchPos1: prev.canMatchPos1,
        isFourDigits: prev.isFourDigits,
        dupOf: prevIdx,
        uIdx: prev.uIdx,
      });
      continue;
    }
    const wp = toOneByteIfPossible(removeDiacritics(w));
    const pos1To1 = isPositional1To1(w, wp);
    const idx = wordChecks.length;
    const uIdx = uniqueWords.length;
    const isFourDigits = /^\d{4}$/.test(w);
    if (isFourDigits) hasFourDigits = true;
    const prevPlainUIdx = plainSeen.get(wp);
    const plainDupOf = prevPlainUIdx !== undefined ? prevPlainUIdx : -1;
    if (plainDupOf < 0) plainSeen.set(wp, uIdx);
    let post;
    let canMatchPos1;
    if (plainDupOf >= 0 && uniqueWords[plainDupOf].pos1To1 === pos1To1) {
      post = uniqueWords[plainDupOf].post;
      canMatchPos1 = uniqueWords[plainDupOf].canMatchPos1;
    } else if (!gramIndex || !pos1To1 || wp.length < 2) {
      canMatchPos1 = true;
    } else {
      post = rarestGramPosting(wp, gramIndex.bigramPostings, gramIndex.trigramPostings);
      canMatchPos1 = post !== null;
    }
    wordSeen.set(w, idx);
    const entry = {
      word: w,
      wordPlain: wp,
      pos1To1,
      canMatchPos1,
      skipIfMetaPos1: pos1To1 && !canMatchPos1,
      post,
      gramBit: 0,
      isFourDigits,
      dupOf: -1,
      uIdx,
      plainDupOf,
      canonUIdx: plainDupOf >= 0 ? plainDupOf : uIdx,
    };
    wordChecks.push(entry);
    uniqueWords.push(entry);
  }

  const ownChecks = [];
  const ownSeen = new Set();
  for (let i = 0; i < own.length; i += 1) {
    const w = own[i];
    if (ownSeen.has(w)) continue;
    ownSeen.add(w);
    const wIdx = wordSeen.get(w);
    if (wIdx !== undefined) {
      const wc = wordChecks[wIdx];
      ownChecks.push({
        w,
        wp: wc.wordPlain,
        pos1To1: wc.pos1To1,
        canMatchPos1: wc.canMatchPos1,
        uIdx: wc.uIdx,
        re: null,
        rePlain: null,
      });
    } else {
      const wp = toOneByteIfPossible(removeDiacritics(w));
      const pos1To1 = isPositional1To1(w, wp);
      ownChecks.push({
        w,
        wp,
        pos1To1,
        canMatchPos1: canMatchGramIndex(wp, pos1To1, gramIndex),
        uIdx: -1,
        re: null,
        rePlain: null,
      });
    }
  }

  const parts = own;
  const phraseChecks = [];
  for (let i = 0; i < parts.length - 1; i += 1) {
    const a = parts[i];
    const b = parts[i + 1];
    const phrase = `${a} ${b}`;
    if (phrase.length < 4) continue;
    const phrasePlain = toOneByteIfPossible(removeDiacritics(phrase));
    const pos1To1 = isPositional1To1(phrase, phrasePlain);
    const idxA = wordSeen.get(a);
    const idxB = wordSeen.get(b);
    const uIdxA = idxA !== undefined ? wordChecks[idxA].uIdx : -1;
    const uIdxB = idxB !== undefined ? wordChecks[idxB].uIdx : -1;
    const requiresBothPlain =
      uIdxA >= 0 &&
      uIdxB >= 0 &&
      phrasePlain.includes(uniqueWords[uIdxA].wordPlain) &&
      phrasePlain.includes(uniqueWords[uIdxB].wordPlain);
    phraseChecks.push({
      phrase,
      phrasePlain,
      pos1To1,
      canMatchPos1: canMatchGramIndex(phrasePlain, pos1To1, gramIndex),
      uIdxA,
      uIdxB,
      requiresBothPlain,
    });
  }

  let guardKwUIdx = -1;
  let guardKwLen = 0;
  const kwGuardUIdxs = [];
  for (let u = 0; u < uniqueWords.length; u += 1) {
    const wp = uniqueWords[u].wordPlain;
    if (keywordPlain.includes(wp)) {
      kwGuardUIdxs.push(u);
      if (wp.length > guardKwLen) {
        guardKwLen = wp.length;
        guardKwUIdx = u;
      }
    }
  }
  const guardKwExact = guardKwUIdx >= 0 && uniqueWords[guardKwUIdx].wordPlain === keywordPlain;
  const guardKwRest = [];
  for (let k = 0; k < kwGuardUIdxs.length; k += 1) {
    const u = kwGuardUIdxs[k];
    if (u !== guardKwUIdx) guardKwRest.push(u);
  }

  const keywordPos1To1 = isPositional1To1(searchKeyword, keywordPlain);
  return {
    keywordNoDots: searchKeyword.replace(/\./g, ''),
    keywordPos1To1,
    keywordCanMatchPos1: canMatchGramIndex(keywordPlain, keywordPos1To1, gramIndex),
    hasDupWord,
    hasFourDigits,
    guardKwUIdx,
    guardKwExact,
    guardKwRest,
    uniqueWords,
    wordSeen,
    ownChecks,
    wordChecks,
    phraseChecks,
  };
}

function scoreCandidatePrecomputed(
  meta,
  searchKeyword,
  keywordPlain,
  prep,
  scoreMeta = {},
  preHitStamp = 0,
  rowGramMask = 0,
) {
  const item = meta.item;
  const vn = meta.vn;
  const vnPlain = meta.vnPlain;
  const metaPos1To1 = meta.pos1To1;
  const metaHeadPos1To1 = meta.headPos1To1;
  const uniqueWords = prep.uniqueWords;
  const uniqueCount = uniqueWords.length;
  ensureUPlainBuffers(uniqueCount);
  if (preHitStamp) {
    if (metaPos1To1 && rowGramMask !== -1) {
      for (let u = 0; u < uniqueCount; u += 1) {
        const uw = uniqueWords[u];
        if (uw.plainDupOf >= 0) {
          uPlainHit[u] = uPlainHit[uw.plainDupOf];
          continue;
        }
        if (uPlainStamp[u] === preHitStamp) continue;
        const gb = uw.gramBit;
        if (uw.skipIfMetaPos1 || (gb !== 0 && (rowGramMask & gb) === 0)) {
          uPlainHit[u] = 0;
        } else {
          uPlainHit[u] = vnPlain.includes(uw.wordPlain) ? 1 : 0;
        }
      }
    } else {
      for (let u = 0; u < uniqueCount; u += 1) {
        const uw = uniqueWords[u];
        if (uw.plainDupOf >= 0) {
          uPlainHit[u] = uPlainHit[uw.plainDupOf];
          continue;
        }
        if (uPlainStamp[u] === preHitStamp) continue;
        uPlainHit[u] =
          !(metaPos1To1 && uw.skipIfMetaPos1) && vnPlain.includes(uw.wordPlain) ? 1 : 0;
      }
    }
  } else if (metaPos1To1 && rowGramMask !== -1) {
    for (let u = 0; u < uniqueCount; u += 1) {
      const uw = uniqueWords[u];
      if (uw.plainDupOf >= 0) {
        uPlainHit[u] = uPlainHit[uw.plainDupOf];
        continue;
      }
      const gb = uw.gramBit;
      if (uw.skipIfMetaPos1 || (gb !== 0 && (rowGramMask & gb) === 0)) {
        uPlainHit[u] = 0;
      } else {
        uPlainHit[u] = vnPlain.includes(uw.wordPlain) ? 1 : 0;
      }
    }
  } else {
    for (let u = 0; u < uniqueCount; u += 1) {
      const uw = uniqueWords[u];
      if (uw.plainDupOf >= 0) {
        uPlainHit[u] = uPlainHit[uw.plainDupOf];
        continue;
      }
      uPlainHit[u] =
        !(metaPos1To1 && uw.skipIfMetaPos1) && vnPlain.includes(uw.wordPlain) ? 1 : 0;
    }
  }

  let vnHead = meta.vnHead;
  let vnHeadPlain = meta.vnHeadPlain;
  if (meta.hasUsageMarker) {
    const ownChecks = prep.ownChecks;
    const headPlainInVnPlain = meta.headPlainInVnPlain;
    const headPlainIsAscii = meta.headPlainIsAscii;
    for (let i = 0; i < ownChecks.length; i += 1) {
      const oc = ownChecks[i];
      if (metaPos1To1 && metaHeadPos1To1 && oc.pos1To1 && !oc.canMatchPos1) continue;
      let matched;
      if (oc.uIdx >= 0 && headPlainInVnPlain && uPlainHit[oc.uIdx] === 0) {
        if (metaHeadPos1To1 && oc.pos1To1) continue;
        matched = vnHead.includes(oc.w) && ownRe(oc).test(vnHead);
      } else if (metaHeadPos1To1 && oc.pos1To1) {
        matched =
          headPlainIsAscii && oc.wp.length > 0
            ? hasWordAscii(vnHeadPlain, oc.wp)
            : vnHeadPlain.includes(oc.wp) && ownRePlain(oc).test(vnHeadPlain);
      } else {
        matched =
          (vnHead.includes(oc.w) && ownRe(oc).test(vnHead)) ||
          (headPlainIsAscii && oc.wp.length > 0
            ? hasWordAscii(vnHeadPlain, oc.wp)
            : vnHeadPlain.includes(oc.wp) && ownRePlain(oc).test(vnHeadPlain));
      }
      if (matched) {
        vnHead = vn;
        vnHeadPlain = vnPlain;
        break;
      }
    }
  }
  const fullHead = vnHead === vn;
  let score = 0;

  // Tên tiếng Trung: khớp nguyên đoạn dài đủ vượt ngưỡng lowConfidence (80),
  // đoạn ngắn (2–3 chữ Hán, vd 驴、逆变器) chỉ là tín hiệu phụ.
  if (meta.zh && scoreMeta.zhRuns) {
    const zhRuns = scoreMeta.zhRuns;
    for (let i = 0; i < zhRuns.length; i += 1) {
      const z = zhRuns[i];
      if (meta.zh.includes(z)) score += z.length >= 4 ? 80 : 40;
      else if (z.length >= 4 && meta.zhLen >= 4 && z.includes(meta.zh)) score += 80;
    }
  }

  if (item.hs.startsWith(prep.keywordNoDots)) score += 100;
  if (!(metaPos1To1 && prep.keywordPos1To1 && !prep.keywordCanMatchPos1)) {
    let pHit;
    if (prep.guardKwUIdx >= 0) {
      if (uPlainHit[prep.guardKwUIdx] === 0) {
        pHit = false;
      } else if (prep.guardKwExact) {
        pHit = true;
      } else {
        let allHit = true;
        const rest = prep.guardKwRest;
        for (let g = 0; g < rest.length; g += 1) {
          if (uPlainHit[rest[g]] === 0) {
            allHit = false;
            break;
          }
        }
        pHit = allHit && vnPlain.includes(keywordPlain);
      }
    } else {
      pHit = vnPlain.includes(keywordPlain);
    }
    if (pHit) {
      const pHeadHit = fullHead || vnHeadPlain.includes(keywordPlain);
      if (vn.includes(searchKeyword)) {
        const wHeadHit =
          fullHead || ((pHeadHit || !(metaHeadPos1To1 && prep.keywordPos1To1)) && vnHead.includes(searchKeyword));
        score += 50 * (wHeadHit ? 1 : USAGE_WEIGHT);
      }
      score += 40 * (pHeadHit ? 1 : USAGE_WEIGHT);
    } else if (!(metaPos1To1 && prep.keywordPos1To1)) {
      score += 50 * hitWeight(vn, vnHead, searchKeyword);
    }
  }

  const wordChecks = prep.wordChecks;
  const wcLen = wordChecks.length;
  const hasDupWord = prep.hasDupWord;
  const hasFourDigits = prep.hasFourDigits;
  if (hasDupWord && wcLen > wordScoreW.length) {
    wordScoreW = new Float64Array(wcLen);
    wordScoreWp = new Float64Array(wcLen);
  }
  for (let i = 0; i < wcLen; i += 1) {
    const wc = wordChecks[i];
    if (hasFourDigits && wc.isFourDigits && item.hs.startsWith(wc.word)) score += 60;
    if (hasDupWord && wc.dupOf >= 0) {
      const sw = wordScoreW[wc.dupOf];
      const swp = wordScoreWp[wc.dupOf];
      if (sw) score += sw;
      if (swp) score += swp;
      continue;
    }
    let sw = 0;
    let swp = 0;
    const pHit = uPlainHit[wc.uIdx] === 1;
    if (pHit) {
      const pHeadHit = fullHead || vnHeadPlain.includes(wc.wordPlain);
      if (vn.includes(wc.word)) {
        const wHeadHit =
          fullHead || ((pHeadHit || !(metaHeadPos1To1 && wc.pos1To1)) && vnHead.includes(wc.word));
        sw = 10 * (wHeadHit ? 1 : USAGE_WEIGHT);
      }
      swp = 8 * (pHeadHit ? 1 : USAGE_WEIGHT);
    } else if (!(metaPos1To1 && wc.pos1To1)) {
      sw = 10 * hitWeight(vn, vnHead, wc.word);
    }
    if (sw) score += sw;
    if (swp) score += swp;
    if (hasDupWord) {
      wordScoreW[i] = sw;
      wordScoreWp[i] = swp;
    }
  }

  const phraseChecks = prep.phraseChecks;
  for (let i = 0; i < phraseChecks.length; i += 1) {
    const pc = phraseChecks[i];
    if (metaPos1To1 && pc.pos1To1 && !pc.canMatchPos1) continue;
    let pHit;
    if (pc.requiresBothPlain && (uPlainHit[pc.uIdxA] === 0 || uPlainHit[pc.uIdxB] === 0)) {
      if (metaPos1To1 && pc.pos1To1) continue;
      pHit = false;
    } else {
      pHit = vnPlain.includes(pc.phrasePlain);
    }
    if (pHit) {
      const pHeadHit = fullHead || vnHeadPlain.includes(pc.phrasePlain);
      if (vn.includes(pc.phrase)) {
        const wHeadHit =
          fullHead || ((pHeadHit || !(metaHeadPos1To1 && pc.pos1To1)) && vnHead.includes(pc.phrase));
        score += 35 * (wHeadHit ? 1 : USAGE_WEIGHT);
      }
      score += 30 * (pHeadHit ? 1 : USAGE_WEIGHT);
    } else if (!(metaPos1To1 && pc.pos1To1)) {
      score += 35 * hitWeight(vn, vnHead, pc.phrase);
    }
  }

  // Ngữ cảnh dòng dư: 25,7% biểu thuế tên đúng bằng "Loại khác", lời văn dòng
  // đó không mang tin gì. Cộng điểm theo số từ khớp tên các dòng tiêu đề cha.
  // Điểm cố ý THẤP hơn khớp trực tiếp: đây là ngữ cảnh cha, không phải tên hàng.
  const ctxHits = scoreMeta.contextHits ? scoreMeta.contextHits.get(item.hs) || 0 : 0;
  if (ctxHits >= scoreMeta.minCtxHits) {
    score += CONTEXT_WEIGHT * ctxHits;
    if (keywordPlain.length >= 6 && contextPlainOf(item.hs).includes(keywordPlain)) score += 40;
  }

  const prefer = scoreMeta.preferChapterPrefixes;
  if (prefer) {
    for (let i = 0; i < prefer.length; i += 1) {
      if (item.hs.startsWith(prefer[i])) score += 70;
    }
  }
  const penalize = scoreMeta.penalizeChapterPrefixes;
  if (penalize) {
    for (let i = 0; i < penalize.length; i += 1) {
      if (item.hs.startsWith(penalize[i])) score -= 50;
    }
  }

  if (item.cs === '1') score += 1;
  return score;
}

function scoreCandidate(item, keyword, keywordPlain, extraTokens = [], scoreMeta = {}) {
  const vn = (item.vn || '').toLowerCase();
  const vnPlain = removeDiacritics(vn);
  const hasLinhTruong = vnPlain.includes('linh truong');
  if (hasLinhTruong && !keywordPlain.includes('linh truong') && !(scoreMeta.zhRuns && scoreMeta.zhRuns.length)) return 0;
  const vnHead = headOfLine(vn);
  const hasUsageMarker = vnHead !== vn;
  const vnHeadPlain = hasUsageMarker ? removeDiacritics(vnHead) : vnPlain;
  const headPlainInVnPlain = !hasUsageMarker || vnPlain.includes(vnHeadPlain);
  const headPlainIsAscii = isAsciiString(vnHeadPlain);
  const pos1To1 = isPositional1To1(vn, vnPlain);
  const headPos1To1 = hasUsageMarker ? isPositional1To1(vnHead, vnHeadPlain) : pos1To1;
  const zh = item.zh || '';
  const prep = buildQueryScorePrep(keyword, extraTokens, keywordPlain);
  return scoreCandidatePrecomputed(
    {
      idx: -1,
      item,
      vn,
      vnPlain,
      vnHead,
      vnHeadPlain,
      headPlainInVnPlain,
      headPlainIsAscii,
      pos1To1,
      headPos1To1,
      hasUsageMarker,
      hasLinhTruong,
      zh,
      zhLen: zh.length,
    },
    keyword,
    keywordPlain,
    prep,
    scoreMeta,
    0,
    -1,
  );
}

const NON_8501_MOTOR_RE = /(?<![\p{L}])(?:đốt\s+trong|diesel|điêzen|xăng|piston|pít[\s-]?tông|thủy\s+lực|thuỷ\s+lực|khí\s+nén|phản\s+lực|tua[\s-]?bin|hơi\s+nước|dây\s+cót|lò\s+xo|khởi\s+động|củ\s+đề|starter|động\s+cơ\s+rung|rung\s+điện\s+từ|máy\s+bơm|bơm\s+(?:nước|chìm|dầu|hóa\s+chất)|quạt|máy\s+nén|tổ\s+máy\s+phát|đồng\s+hồ)(?![\p{L}])/iu;

function resolveElectricMotor8501(rawQuery, parsed) {
  const qNorm = String(rawQuery || '').normalize('NFC').toLowerCase().trim();
  if (!qNorm || NON_8501_MOTOR_RE.test(qNorm)) return null;
  const motorAtHead = /^(?:cụm\s+)?(?:động\s+cơ|mô\s*tơ|môtơ|motor)(?![\p{L}])/u.test(qNorm);
  const integratedActuator = /^(?:thiết\s+bị\s+truyền\s+động\s+)?(?:\(\s*)?xi\s+lanh\s+điện(?:\s*\))?\s+tích\s+hợp\s+(?:động\s+cơ|mô\s*tơ)(?![\p{L}])/u.test(qNorm);
  if (!motorAtHead && !integratedActuator) return null;

  const hasElecSignal = integratedActuator
    || /(?<![\p{L}])(?:động\s+cơ\s+(?:điện|bước|servo|vạn\s+năng|hướng\s+trục|không\s+chổi\s+than|một\s+chiều|1\s+chiều|xoay\s+chiều)|(?:mô\s*tơ|môtơ|motor)\s+(?:điện|bước|servo|một\s+chiều|1\s+chiều|xoay\s+chiều)|stepper\s+motor|servo\s+motor|dc\s+motor|ac\s+motor|electric\s+motor|bldc|vdc|vac)(?![\p{L}])/iu.test(qNorm)
    || (/(?<![\p{L}])(?:dc|ac)(?![\p{L}])|(?:\b1|một|xoay)\s+chiều|(?:\b1|một|\b3|ba|đa|nhiều)\s+pha/iu.test(qNorm)
      && /\d+(?:[.,]\d+)?\s*(?:v|vdc|vac|kv|w|kw)(?![\p{L}])/iu.test(qNorm));
  if (!hasElecSignal) return null;

  const powerMatches = [];
  for (const s of parsed?.specs || []) {
    const u = String(s.unit || '').toLowerCase();
    if (s.dimension === 'power' || u === 'w' || u === 'kw') {
      const w = u === 'kw' ? s.value * 1000 : u === 'hp' ? s.value * 745.7 : u === 'w' ? s.value : null;
      if (w != null && Number.isFinite(w) && w > 0) powerMatches.push(w);
    }
  }
  if (!powerMatches.length) {
    for (const m of qNorm.matchAll(/(\d+(?:[.,]\d+)?)\s*(kw|w)(?![\p{L}\d])/giu)) {
      const v = Number(m[1].replace(',', '.'));
      const u = m[2].toLowerCase();
      if (Number.isFinite(v) && v > 0) powerMatches.push(u === 'kw' ? v * 1000 : v);
    }
  }
  const uniquePowers = [...new Set(powerMatches.map((x) => Number(x.toFixed(6))))];
  const powerW = uniquePowers.length === 1 ? uniquePowers[0] : null;

  const isUniversal = /vạn\s+năng|ac\s*\/\s*dc|một\s+chiều\s*\/\s*xoay\s+chiều/iu.test(qNorm);
  const isDC = !isUniversal && (/(?<![\p{L}])(?:dc|vdc|bldc)(?![\p{L}])|(?:\b1|một)\s+chiều/iu.test(qNorm));
  const isAC = !isUniversal && (/(?<![\p{L}])(?:ac|vac)(?![\p{L}])|xoay\s+chiều/iu.test(qNorm));
  const isStepper = /động\s+cơ\s+bước|(?<![\p{L}])step(?:per|ping)?\s+motor(?![\p{L}])/iu.test(qNorm);
  const isSpindle = /hướng\s+trục|(?<![\p{L}])spindle\s+motor(?![\p{L}])/iu.test(qNorm);
  const isSinglePhase = /(?:\b1|một)\s+pha|(?<![\p{L}])single[-\s]?phase(?![\p{L}])/iu.test(qNorm);
  const isMultiPhase = /(?:\b3|ba|đa|nhiều)\s+pha|(?<![\p{L}])(?:three|3|multi)[-\s]?phase(?![\p{L}])/iu.test(qNorm);
  const forAppliance = /(?<![\d.])(?:84\.15|84\.18|84\.50|85\.09|85\.16)(?![\d])|máy\s+điều\s+h[òo]a|tủ\s+lạnh|máy\s+giặt/iu.test(qNorm);
  const forCh87 = /chương\s+87|(?<![\p{L}])(?:ô\s*tô|xe\s+hơi|xe\s+tải|xe\s+máy|xe\s+có\s+động\s+cơ)(?![\p{L}])/iu.test(qNorm);

  let leaves = [];
  let demotePrefixes = [];
  if (powerW != null && powerW <= 37.5) {
    demotePrefixes = ['85012', '85013', '85014', '85015', '85016', '85017', '85018'];
    if (isSpindle) leaves = isDC ? ['85011030', '85011060'] : ['85011060', '85011030'];
    else if (forAppliance) leaves = isDC ? ['85011041', '85011021'] : ['85011091', '85011041'];
    else if (isStepper) {
      if (powerW <= 5) leaves = isAC ? ['85011059', '85011022'] : ['85011022', '85011049'];
      else leaves = isAC ? ['85011059', '85011029'] : ['85011029', '85011049'];
    } else if (isDC) {
      leaves = powerW <= 5 ? ['85011049', '85011022', '85011029'] : ['85011049', '85011029'];
    } else if (isAC) {
      leaves = ['85011099', '85011059'];
    } else {
      leaves = powerW <= 5 ? ['85011099', '85011049', '85011022'] : ['85011099', '85011049'];
    }
  } else if (powerW != null && powerW > 37.5) {
    demotePrefixes = ['850110', '85016', '85017', '85018'];
    if (isUniversal) {
      leaves = powerW <= 1000 ? (forAppliance ? ['85012012', '85012019'] : ['85012019']) : (forAppliance ? ['85012021', '85012029'] : ['85012029']);
    } else if (isDC) {
      demotePrefixes.push('85014', '85015');
      if (powerW <= 750) leaves = forCh87 ? ['85013160', '85013170'] : forAppliance ? ['85013130', '85013170'] : ['85013170'];
      else if (powerW <= 37500) leaves = forCh87 ? ['85013224', '85013225'] : forAppliance ? ['85013221', '85013225'] : ['85013225'];
      else if (powerW <= 75000) leaves = forAppliance ? ['85013231', '85013232'] : ['85013232'];
      else if (powerW <= 375000) leaves = forCh87 ? ['85013310', '85013390'] : ['85013390'];
      else leaves = ['85013400'];
    } else if (isAC && isSinglePhase) {
      demotePrefixes.push('85013', '85015');
      leaves = powerW <= 1000 ? (forAppliance ? ['85014011', '85014019'] : ['85014019']) : (forAppliance ? ['85014021', '85014029'] : ['85014029']);
    } else if (isAC && isMultiPhase) {
      demotePrefixes.push('85013', '85014');
      if (powerW <= 750) leaves = forAppliance ? ['85015111', '85015119'] : ['85015119'];
      else if (powerW <= 1000) leaves = forCh87 ? ['85015212', '85015219'] : forAppliance ? ['85015211', '85015219'] : ['85015219'];
      else if (powerW <= 37500) leaves = forCh87 ? ['85015222', '85015229'] : forAppliance ? ['85015221', '85015229'] : ['85015229'];
      else if (powerW <= 75000) leaves = forCh87 ? ['85015232', '85015239'] : forAppliance ? ['85015231', '85015239'] : ['85015239'];
      else leaves = forCh87 ? ['85015310', '85015390'] : ['85015390'];
    }
  } else if (motorAtHead) {
    demotePrefixes = ['85016', '85017', '85018'];
    if (isStepper) leaves = ['85011022', '85011029', '85013170'];
    else if (isDC) leaves = ['85011049', '85013170', '85011022'];
    else if (isAC && isSinglePhase) leaves = ['85014019', '85011099'];
    else if (isAC && isMultiPhase) leaves = ['85015119', '85015229'];
  }

  return { leaves, demotePrefixes, powerW, penalize98: !/(?:98\.\d\d|chương\s+98)/iu.test(qNorm) };
}

/**
 * Bỏ mã trùng, giữ bản điểm cao nhất.
 *
 * data/search.json có 78 mã xuất hiện nhiều lần (toàn Chương 98 — biểu thuế
 * nhập ưu đãi riêng liệt kê một mã nhiều dòng). Trước đây 98110010 chiếm trọn
 * 5 trên 5 chỗ của top-5, đẩy hết ứng viên thật ra ngoài.
 */
function dedupeByHs(list) {
  const seen = new Set();
  const out = [];
  for (const c of list) {
    if (seen.has(c.hsCode)) continue;
    seen.add(c.hsCode);
    out.push(c);
  }
  return out;
}

function topKUniqueByHs(list, limit) {
  if (list.length === 0 || limit === 0 || limit === null || Number.isNaN(limit)) return [];
  if (!Number.isInteger(limit) || limit < 0 || limit > 64 || list.length <= limit * 2) {
    return dedupeByHs(list.sort((a, b) => b.score - a.score)).slice(0, limit);
  }
  const top = [];
  let minScore = -Infinity;
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i];
    const s = c.score;
    if (top.length === limit && s <= minScore) continue;
    let dupPos = -1;
    const hs = c.hsCode;
    for (let j = 0; j < top.length; j += 1) {
      if (top[j].hsCode === hs) {
        dupPos = j;
        break;
      }
    }
    if (dupPos !== -1) {
      if (s <= top[dupPos].score) continue;
      top.splice(dupPos, 1);
    }
    let pos = top.length;
    while (pos > 0 && s > top[pos - 1].score) {
      pos -= 1;
    }
    top.splice(pos, 0, c);
    if (top.length > limit) top.pop();
    if (top.length === limit) minScore = top[limit - 1].score;
  }
  return top;
}

function materializeScoredCandidate(c, queryExpansion) {
  const meta = c._meta;
  if (!meta) return c;
  const item = meta.item;
  const full = meta.full;
  const out = {
    hsCode: c.hsCode,
    nameVi: c.nameVi,
    score: c.score,
    source: c.source,
    taxNkPreferential: full.mfn || null,
    taxAcfta: full.acfta || null,
    taxAcftaChina: meta.acftaCnTpl ? { ...meta.acftaCnTpl } : null,
    taxVat: full.vat || null,
    policyByHs: full.cs || null,
    hasPolicyWarning: item.cs === '1',
    queryExpansion,
  };
  if (c.tradeMatch !== undefined) out.tradeMatch = c.tradeMatch;
  if (c.aliasMatch !== undefined) out.aliasMatch = c.aliasMatch;
  if (c.decision !== undefined) out.decision = c.decision;
  return out;
}

/** Phần so chữ của bộ tìm: tên dòng biểu thuế, từ điển người soạn, từ điển tên hàng, tiền lệ, bảng quyết định. */
function timTheoChu(query, { topCandidates = 10, csOnly = false, facts = null, khongLoai = false } = {}) {
  const rawQuery = String(query || '').trim();
  if (rawQuery.length < 2) return [];

  // Bóc cơ cấu + thông số ra khỏi câu TRƯỚC khi so từ khoá. "bàn nâng thủy lực"
  // mà so cả câu thì "thủy lực" kéo về vôi 2522, xi măng 2523, dầu phanh 2710 —
  // trong khi thứ nói lên mặt hàng là "bàn nâng". Alias và từ điển tên thương
  // mại bên dưới vẫn nhận CÂU GỐC (`query`), nên tiền lệ "xi lanh khí nén" → 8412
  // không mất. Chỉ tầng khớp lời văn biểu thuế mới dùng danh từ lõi.
  // Từ khoá tiếng Trung (VD khách TQ gọi hàng theo tên 税则: 静止式变流器):
  // lấy NGUYÊN đoạn CJK của câu gốc — tiếng Trung không có khoảng trắng nên
  // tách từ kiểu space-split vô dụng, khớp chuỗi con trên trường zh của index.
  const zhRuns = rawQuery.match(/[\u4e00-\u9fff][\u4e00-\u9fff、，]*[\u4e00-\u9fff]/g) || [];
  const parsed = parseCommodityQuery(rawQuery);
  const keyword = parsed.coreVi.toLowerCase();

  const expanded = expandSearchQuery(keyword);
  const searchKeyword = expanded.query || keyword;
  const keywordPlain = toOneByteIfPossible(removeDiacritics(searchKeyword));
  const originalPlain = searchKeyword === keyword ? keywordPlain : toOneByteIfPossible(removeDiacritics(keyword));
  const isHSQuery = /^\d{4,}/.test(keyword);
  const keywordTokens = expanded.keywordTokens.length
    ? expanded.keywordTokens
    : keyword.split(/\s+/).filter((w) => w.length >= 2);

  const scoreMeta = { zhRuns };
  if (expanded.preferChapterPrefixes?.length) {
    scoreMeta.preferChapterPrefixes = [...(scoreMeta.preferChapterPrefixes || []), ...expanded.preferChapterPrefixes];
  }
  if (expanded.expansionSources.some((s) => s.term === 'máy điều hòa')) {
    scoreMeta.preferChapterPrefixes = ['8415'];
    scoreMeta.penalizeChapterPrefixes = ['98'];
  }
  if (/\b(tv|tivi)\b/i.test(keyword)) {
    scoreMeta.preferChapterPrefixes = [...(scoreMeta.preferChapterPrefixes || []), '8528'];
  }
  const brandHint = getBrandHint(keyword);
  if (brandHint?.hsHint) {
    const prefix = String(brandHint.hsHint).replace(/\D/g, '').slice(0, 4);
    if (prefix) {
      scoreMeta.preferChapterPrefixes = [...(scoreMeta.preferChapterPrefixes || []), prefix];
      scoreMeta.penalizeChapterPrefixes = [...(scoreMeta.penalizeChapterPrefixes || []), '98'];
    }
  }

  /**
   * Token dùng cho lớp ngữ cảnh: lấy từ câu NGƯỜI TA GÕ, bỏ dấu và bỏ trùng.
   *
   * Hai lỗi của bản trước, đều làm mẫu số phồng lên và tỉ lệ tụt oan:
   *   · keywordTokens là bản ĐÃ MỞ RỘNG, có cả từ tiếng Anh ("alloy", "steel")
   *     mà tên dòng tiêu đề tiếng Việt không đời nào khớp. Đếm chúng vào mẫu
   *     số là tự phạt mình.
   *   · Bộ mở rộng trả cả "thép" lẫn "Thép" — tử số gộp lại thành một (đã bỏ
   *     dấu, bỏ trùng) nhưng mẫu số đếm hai.
   * Hậu quả thật: "thép hợp kim cán phẳng chiều rộng 600mm" ra tỉ lệ 5/10 thay
   * vì 5/8, trượt ngưỡng, và 72254090 — đúng mã cần tìm — biến mất khỏi kết quả.
   */
  const contextTokens = [
    ...new Set(
      keyword
        .split(/\s+/)
        .map((w) => removeDiacritics(w).replace(/[^\w]/g, ''))
        .filter((w) => w.length >= 3)
    ),
  ];
  const countedTokens = contextTokens.length || 1;
  let minCtxHits = CONTEXT_MIN_HITS;
  while (minCtxHits / countedTokens < CONTEXT_MIN_RATIO) minCtxHits += 1;
  // Một lần cho cả truy vấn, thay vì quét lại chuỗi ngữ cảnh ở từng dòng.
  // Tên đã trúng từ điển người soạn thì bỏ lớp này: chữ của dòng cha giống nhau cho cả nhóm, chỉ làm đảo thứ tự
  // các mã mà từ điển đã xếp.
  const tuDien = lookupTradeTerms(query);
  scoreMeta.contextHits = isHSQuery || tuDien.matches.length ? null : contextHitCounts(contextTokens);
  scoreMeta.minCtxHits = minCtxHits;

  const searchIndex = getSearchMeta();
  const searchMeta = searchIndex.rows;
  const scorePrep = buildQueryScorePrep(searchKeyword, keywordTokens, keywordPlain, searchIndex);
  const keywordNoDots = keyword.replace(/\./g, '');
  const sameSearchKw = searchKeyword === keyword;
  const sameKwPlain = keywordPlain === originalPlain;
  const kwPos1To1 = sameSearchKw ? scorePrep.keywordPos1To1 : isPositional1To1(keyword, originalPlain);
  const skwPos1To1 = scorePrep.keywordPos1To1;
  const hasMay = keyword.includes('máy');
  const chapterHint = hasMay ? keywordTokens.find((w) => /^\d{4}$/.test(w)) : null;
  const isAc = expanded.expansionSources.some((s) => s.term === 'máy điều hòa');
  const isTv = /\b(tv|tivi)\b/i.test(keyword);
  const kwTokensInfo = keywordTokens.map((w) => {
    const wIdx = scorePrep.wordSeen.get(w);
    if (wIdx !== undefined) {
      const wc = scorePrep.wordChecks[wIdx];
      const uw = scorePrep.uniqueWords[wc.uIdx];
      const canonUw = scorePrep.uniqueWords[uw.canonUIdx];
      return {
        w,
        plain: wc.wordPlain,
        pos1To1: wc.pos1To1,
        uIdx: uw.canonUIdx,
        post: canonUw.post,
        gramBit: 0,
        postLen: 0,
      };
    }
    const plain = toOneByteIfPossible(removeDiacritics(w));
    return { w, plain, pos1To1: isPositional1To1(w, plain), uIdx: -1, post: undefined, gramBit: 0, postLen: 0 };
  });
  const kwTokenLen = kwTokensInfo.length;
  let textTokenCount = 0;
  for (let i = 0; i < kwTokenLen; i += 1) {
    if (!/^\d{4}$/.test(kwTokensInfo[i].w)) textTokenCount += 1;
  }
  const minTokenHits = textTokenCount <= 2 ? 1 : 2;
  const zhRunsLen = zhRuns.length;
  const hasLinhTruongQuery = keywordPlain.includes('linh truong') || originalPlain.includes('linh truong');
  const contextHitsMap = scoreMeta.contextHits && scoreMeta.contextHits.size > 0 ? scoreMeta.contextHits : null;
  const queryExpansion = expanded.expansionSources.length ? expanded.expansionSources : undefined;
  const motor8501 = isHSQuery ? null : resolveElectricMotor8501(rawQuery, parsed);
  if (motor8501?.penalize98) {
    scoreMeta.penalizeChapterPrefixes = [...new Set([...(scoreMeta.penalizeChapterPrefixes || []), '98'])];
  }

  let canUseGram = false;
  let origCanMatchPos1 = true;
  let kwCanMatchPos1 = true;
  let activePos1Tokens = kwTokensInfo;
  let activePos1TokenLen = kwTokenLen;

  let useRowGramMask = false;
  const rowWordMask = searchIndex.rowWordMask;
  const scored = [];
  const pushScored = (meta, preHitStamp = 0, rowGramMask = -1) => {
    const item = meta.item;
    scored.push({
      hsCode: item.hs,
      nameVi: item.vn,
      score: scoreCandidatePrecomputed(
        meta,
        searchKeyword,
        keywordPlain,
        scorePrep,
        scoreMeta,
        preHitStamp,
        rowGramMask,
      ),
      source: 'tax.json',
      _meta: meta,
    });
  };
  ensureUPlainBuffers(scorePrep.uniqueWords.length);
  const evaluateNonHsRow = (meta) => {
    const item = meta.item;
    if (csOnly && item.cs !== '1') return;
    if (meta.hasLinhTruong && !hasLinhTruongQuery && zhRunsLen === 0) return;
    if (isAc && !item.hs.startsWith('8415')) return;
    if (isTv && !item.hs.startsWith('852')) return;
    if (hasMay && !meta.hasMayInVn) {
      if (!chapterHint || !item.hs.startsWith(chapterHint)) return;
    }

    const vn = meta.vn;
    const vnPlain = meta.vnPlain;
    const metaPos1To1 = meta.pos1To1;
    const rowGramMask = useRowGramMask && metaPos1To1 ? rowWordMask[meta.idx] : -1;

    let hit;
    let preHitStamp = 0;
    if (metaPos1To1 && canUseGram) {
      hit =
        (origCanMatchPos1 && vnPlain.includes(originalPlain)) ||
        (!sameKwPlain && kwCanMatchPos1 && vnPlain.includes(keywordPlain));
      if (!hit && activePos1TokenLen >= minTokenHits) {
        uStampSeq = (uStampSeq + 1) >>> 0;
        if (uStampSeq === 0) {
          uPlainStamp.fill(0);
          uStampSeq = 1;
        }
        preHitStamp = uStampSeq;
        let tokenHits = 0;
        for (let ti = 0; ti < activePos1TokenLen; ti += 1) {
          if (tokenHits + (activePos1TokenLen - ti) < minTokenHits) break;
          const kt = activePos1Tokens[ti];
          const u = kt.uIdx;
          let matched;
          if (u >= 0) {
            if (uPlainStamp[u] === preHitStamp) {
              matched = uPlainHit[u] === 1;
            } else if (rowGramMask !== -1 && kt.gramBit !== 0 && (rowGramMask & kt.gramBit) === 0) {
              matched = false;
              uPlainHit[u] = 0;
              uPlainStamp[u] = preHitStamp;
            } else {
              matched = vnPlain.includes(kt.plain);
              uPlainHit[u] = matched ? 1 : 0;
              uPlainStamp[u] = preHitStamp;
            }
          } else {
            matched = vnPlain.includes(kt.plain);
          }
          if (matched) {
            tokenHits += 1;
            if (tokenHits >= minTokenHits) {
              hit = true;
              break;
            }
          }
        }
      }
    } else {
      hit =
        vnPlain.includes(originalPlain) ||
        (!sameKwPlain && vnPlain.includes(keywordPlain)) ||
        (!(metaPos1To1 && kwPos1To1) && vn.includes(keyword)) ||
        (!sameSearchKw && !(metaPos1To1 && skwPos1To1) && vn.includes(searchKeyword));
      if (!hit) {
        let tokenHits = 0;
        for (let ti = 0; ti < kwTokenLen; ti += 1) {
          if (tokenHits + (kwTokenLen - ti) < minTokenHits) break;
          const kt = kwTokensInfo[ti];
          if (vnPlain.includes(kt.plain) || (!(metaPos1To1 && kt.pos1To1) && vn.includes(kt.w))) {
            tokenHits += 1;
            if (tokenHits >= minTokenHits) {
              hit = true;
              break;
            }
          }
        }
      }
    }
    if (!hit && zhRunsLen > 0 && meta.zh) {
      for (let zi = 0; zi < zhRunsLen; zi += 1) {
        const z = zhRuns[zi];
        if (meta.zh.includes(z) || (z.length >= 4 && meta.zhLen >= 4 && z.includes(meta.zh))) {
          hit = true;
          break;
        }
      }
    }
    if (!hit && contextHitsMap) {
      const ctxHits = contextHitsMap.get(item.hs) || 0;
      if (ctxHits >= minCtxHits) hit = true;
    }
    if (!hit) return;

    pushScored(meta, preHitStamp, rowGramMask);
  };

  if (isHSQuery) {
    const hsIdxs = searchIndex.hs4ToIndices.get(keywordNoDots.slice(0, 4));
    if (hsIdxs) {
      for (let i = 0; i < hsIdxs.length; i += 1) {
        const meta = searchMeta[hsIdxs[i]];
        const item = meta.item;
        if (csOnly && item.cs !== '1') continue;
        if (!item.hs.startsWith(keywordNoDots)) continue;
        pushScored(meta);
      }
    }
  } else {
    canUseGram =
      kwPos1To1 &&
      skwPos1To1 &&
      originalPlain.length >= 2 &&
      keywordPlain.length >= 2;
    if (canUseGram) {
      for (let ti = 0; ti < kwTokenLen; ti += 1) {
        const kt = kwTokensInfo[ti];
        if (!kt.pos1To1 || kt.plain.length < 2) {
          canUseGram = false;
          break;
        }
      }
    }

    if (canUseGram) {
      const {
        bigramPostings,
        trigramPostings,
        nonPos1Indices,
        zhIndices,
        hsToIndices,
        bitsetWords,
        candBits,
        seenOnce,
        candIdxBuf,
        csMask,
        nonLinhTruongMask,
        hasMayMask,
        hs8415Mask,
        hs852Mask,
      } = searchIndex;
      candBits.fill(0);
      markPostingBits(candBits, nonPos1Indices);

      const origPost = rarestGramPosting(originalPlain, bigramPostings, trigramPostings);
      origCanMatchPos1 = origPost !== null;
      markPostingBits(candBits, origPost);
      if (sameKwPlain) {
        kwCanMatchPos1 = origCanMatchPos1;
      } else {
        const kwPost = rarestGramPosting(keywordPlain, bigramPostings, trigramPostings);
        kwCanMatchPos1 = kwPost !== null;
        markPostingBits(candBits, kwPost);
      }

      if (kwTokenLen > 0) {
        activePos1Tokens = [];
        if (minTokenHits <= 1) {
          for (let ti = 0; ti < kwTokenLen; ti += 1) {
            const kt = kwTokensInfo[ti];
            const post =
              kt.post !== undefined
                ? kt.post
                : rarestGramPosting(kt.plain, bigramPostings, trigramPostings);
            if (!post) continue;
            kt.postLen = post.length;
            activePos1Tokens.push(kt);
            markPostingBits(candBits, post);
          }
        } else {
          seenOnce.fill(0);
          for (let ti = 0; ti < kwTokenLen; ti += 1) {
            const kt = kwTokensInfo[ti];
            const post =
              kt.post !== undefined
                ? kt.post
                : rarestGramPosting(kt.plain, bigramPostings, trigramPostings);
            if (!post) continue;
            kt.postLen = post.length;
            activePos1Tokens.push(kt);
            for (let j = 0; j < post.length; j += 1) {
              const idx = post[j];
              const w = idx >>> 5;
              const mask = 1 << (idx & 31);
              if (seenOnce[w] & mask) candBits[w] |= mask;
              else seenOnce[w] |= mask;
            }
          }
        }
        activePos1TokenLen = activePos1Tokens.length;
        if (activePos1TokenLen > 1) {
          activePos1Tokens.sort((a, b) => b.postLen - a.postLen);
        }
      }
      if (zhRunsLen > 0) markPostingBits(candBits, zhIndices);
      if (contextHitsMap) {
        contextHitsMap.forEach((ctxHits, hs) => {
          if (ctxHits >= minCtxHits) {
            const idxs = hsToIndices.get(hs);
            if (idxs) markPostingBits(candBits, idxs);
          }
        });
      }

      const filterNoLinhTruong = !hasLinhTruongQuery && zhRunsLen === 0;
      const filterMayOnly = hasMay && !chapterHint;
      let candCount = 0;
      for (let w = 0; w < bitsetWords; w += 1) {
        let bits = candBits[w];
        if (bits === 0) continue;
        if (filterNoLinhTruong) bits &= nonLinhTruongMask[w];
        if (csOnly) bits &= csMask[w];
        if (isAc) bits &= hs8415Mask[w];
        if (isTv) bits &= hs852Mask[w];
        if (filterMayOnly) bits &= hasMayMask[w];
        bits |= 0;
        const base = w << 5;
        while (bits !== 0) {
          const lsb = bits & -bits;
          candIdxBuf[candCount] = base | (31 - Math.clz32(lsb));
          candCount += 1;
          bits ^= lsb;
        }
      }

      if (candCount >= 32) {
        const uWords = scorePrep.uniqueWords;
        const maxPostLen = Math.min(6000, candCount * 8);
        let bitPos = 0;
        for (let u = 0; u < uWords.length && bitPos < 30; u += 1) {
          const uw = uWords[u];
          if (uw.plainDupOf >= 0 || !uw.pos1To1 || !uw.post || uw.post.length > maxPostLen) continue;
          const gb = 1 << bitPos;
          if (bitPos === 0) rowWordMask.fill(0);
          uw.gramBit = gb;
          const post = uw.post;
          for (let j = 0; j < post.length; j += 1) {
            rowWordMask[post[j]] |= gb;
          }
          bitPos += 1;
        }
        if (bitPos > 0) {
          useRowGramMask = true;
          for (let ti = 0; ti < activePos1TokenLen; ti += 1) {
            const kt = activePos1Tokens[ti];
            if (kt.uIdx >= 0) kt.gramBit = uWords[kt.uIdx].gramBit;
          }
        }
      }

      for (let ci = 0; ci < candCount; ci += 1) {
        evaluateNonHsRow(searchMeta[candIdxBuf[ci]]);
      }
    } else {
      for (let i = 0; i < searchMeta.length; i += 1) {
        evaluateNonHsRow(searchMeta[i]);
      }
    }
  }

  // Alias và từ điển tên thương mại chỉ dành cho câu hỏi bằng chữ. Gõ thẳng mã
  // số thì người ta đã biết mình muốn gì, không cần bắc cầu.
  if (isHSQuery) {
    const topHs = topKUniqueByHs(scored, topCandidates);
    for (let i = 0; i < topHs.length; i += 1) {
      topHs[i] = materializeScoredCandidate(topHs[i], queryExpansion);
    }
    return topHs;
  }

  const trade = injectTradeCandidates(query, scored, csOnly, tuDien, khongLoai);
  const tienLe = lookupAliases(query, { limit: 5 }).matches;
  let merged = injectAliasCandidates(trade.list, csOnly, tienLe);

  // Tiền lệ Oz (alias) chạy SAU từ điển tay — phải áp lại mã bẫy, nếu không
  // 7321 / 8480… đã loại sẽ bị bơm ngược vào kết quả.
  const avoidRules = [];
  for (const m of trade.trade) for (const a of m.avoid || []) {
    avoidRules.push({ ...a, entryId: m.entryId });
  }
  const avoidedExtra = [];
  if (avoidRules.length) {
    const kept = [];
    for (const c of merged) {
      const rule = avoidRules.find((a) => c.hsCode.startsWith(a.prefix));
      if (rule) {
        avoidedExtra.push({
          hsCode: c.hsCode,
          nameVi: c.nameVi,
          prefix: rule.prefix,
          whyVi: rule.whyVi,
          entryId: rule.entryId,
        });
        continue;
      }
      kept.push(c);
    }
    merged = kept;
  }

  if (motor8501 && !trade.trade.some((m) => m.candidates.some((c) => !c.hsCode.startsWith('8501')))) {
    if (motor8501.demotePrefixes.length) {
      for (const c of merged) {
        if (motor8501.demotePrefixes.some((p) => c.hsCode.startsWith(p))) {
          c.score = Math.max(10, c.score - 220);
        }
      }
    }
    if (motor8501.leaves.length) {
      const topTaxScore = merged.reduce((mx, c) => (c.source === 'tax.json' && c.score > mx ? c.score : mx), 220);
      const targetBase = Math.max(topTaxScore + 45, 340);
      motor8501.leaves.forEach((hs, idx) => {
        if (avoidRules.some((a) => hs.startsWith(a.prefix))) return;
        const wantScore = targetBase - idx * 12;
        const existing = merged.find((c) => c.hsCode === hs);
        if (existing) {
          existing.score = Math.max(existing.score + 80, wantScore);
          return;
        }
        const candidate = taoUngVien(hs, csOnly, wantScore, 'tax.json');
        if (candidate) merged.push(candidate);
      });
    }
  }

  // Thứ tự tin: từ điển người soạn, rồi tiền lệ đã thông quan đúng trọn tên này, rồi mới tới từ điển tên hàng.
  if (!trade.trade.length && !tienLe.some((m) => m.tronTen && m.confidence === 'high')) injectTenHang(query, merged, csOnly);

  // Bảng quyết định theo nhóm: từ tên gọi đã tới nhóm, xuống lá 8 số là việc
  // của THUỘC TÍNH (dày, Ø, tự hành…), không phải của tên. Bảng CHỈ nói "trong
  // nhóm này thì lá nào", không nói nhóm có đúng không — nên chỉ chạy cho nhóm
  // của ứng viên đầu. Bản đầu xét 3 nhóm dẫn đầu và cộng điểm cho lá nhóm phụ:
  // holdout 763 tụt 0,5 điểm mức 4 số (18,3 → 17,8) vì lá nhóm sai nhảy lên
  // đầu; câu "máy hút bụi" còn bị bảng 8452 hỏi về kim máy khâu.
  const decisions = [];
  {
    let topItem = null;
    for (let i = 0; i < merged.length; i += 1) {
      const c = merged[i];
      if (!topItem || c.score > topItem.score) topItem = c;
    }
    const headings = topItem ? [topItem.hsCode.slice(0, 4)] : [];
    for (const h of headings) {
      const d = resolveHeading(h, { text: query, parsed, facts: facts || {} });
      if (d.status === 'NO_TABLE') continue;
      decisions.push(d);
      if (d.status !== 'RESOLVED') {
        // Chưa chốt được nhưng đã loại được nhánh: lá còn khả dĩ nhích lên, lá đã
        // bị dữ kiện bác bỏ (vd TMBP khi không nói tới) tụt xuống dưới chúng.
        const alive = new Set(d.narrowed || []);
        if (alive.size) for (const c of merged) if (c.hsCode.startsWith(h) && alive.has(c.hsCode)) c.score += NARROW_BOOST;
        continue;
      }
      let leaf = merged.find((c) => c.hsCode === d.hs);
      if (!leaf) {
        leaf = taoUngVien(d.hs, csOnly, 0, 'decision-table');
        if (!leaf) continue;
        merged.push(leaf);
      }
      leaf.score += DECISION_BOOST;
      leaf.decision = { heading: d.heading, ruleId: d.ruleId, reasonVi: d.reasonVi, tableVerified: d.tableVerified };
    }
  }

  const ranked = topKUniqueByHs(merged, topCandidates);
  for (let i = 0; i < ranked.length; i += 1) {
    ranked[i] = materializeScoredCandidate(ranked[i], queryExpansion);
  }

  // Đính kèm phần giải trình vào mảng kết quả (không đổi kiểu trả về để mọi nơi
  // gọi cũ vẫn chạy). api/search.js đọc ra, các chỗ khác kệ nó.
  if (decisions.length) ranked.decisions = decisions;
  if (parsed.stripped || parsed.specs.length || parsed.mechanisms.length || parsed.materialGrades.length) {
    ranked.parsedQuery = parsed;
  }
  // nameZh cho mọi ứng viên bất kể nhánh gốc (scored/alias/trade/decision-table):
  // một nơi duy nhất, nối theo 6 số đầu — tránh 4 chỗ dựng ứng viên mỗi chỗ một kiểu.
  for (const c of ranked) c.nameZh = cleanTenZhOf(c.hsCode) || null;

  const avoided = [...trade.avoided, ...avoidedExtra];
  if (avoided.length) ranked.avoidedByTradeRules = avoided;
  // OZV-1323: luôn gắn đủ prefix avoid từ mục đã khớp — không chỉ mã đã từng
  // xuất hiện rồi bị loại. Hybrid suggest expand heading (vd 4010 → 401012)
  // cần danh sách này để biCam, kể cả khi keyword không xếp sẵn mã bẫy.
  if (avoidRules.length) {
    ranked.avoidPrefixes = [...new Set(avoidRules.map((a) => String(a.prefix || '')).filter(Boolean))];
  }
  if (trade.trade.length) ranked.tradeTermMatches = trade.trade;
  if (trade.excluded.length) ranked.tradeTermExcluded = trade.excluded;
  return ranked;
}

const DIEM_TOI_THIEU = 15; // dưới mức này nhóm đứng đầu hồ sơ gần như luôn sai ("đẹp quá" 9, "hàng tốt giá rẻ" 10)
const SO_NEN = 20; // xếp lại trên chừng này dòng dù bên gọi xin ít hơn, để topCandidates không đổi thứ tự
const SO_NHOM = 8;

/**
 * Điểm cộng cho nhóm đứng đầu hồ sơ, theo độ gần. Điểm khớp trọn tên khi so chữ nằm trong khoảng 150 đến 700. Câu tới ba từ mà so chữ đã khớp chắc
 * ("bếp từ", "quạt điện") thì hồ sơ chỉ góp một phần: câu quá ngắn, một từ chung như "điện" đủ kéo sang nhóm khác.
 */
const diemCong = (gan, soTu, diemCu) => Math.min(700, 8 * gan) * (soTu <= 3 && diemCu >= 140 ? 0.3 : 1);

/**
 * Bộ tìm mã theo chữ: so chữ (timTheoChu) rồi xếp lại theo hồ sơ chữ của từng nhóm (lib/tri-thuc/ho-so-chu.js: chữ luật, từ điển, nửa kho thông báo
 * phân loại). Tất định, 0 LLM. Một bộ tìm cho mọi bên gọi: /api/search, /api/suggest, khối ứng viên vòng 1, phễu ứng viên.
 *
 * Vì sao cần hồ sơ: so chữ bỏ dấu rồi so từng mẩu với MỘT dòng, nên "bạt che" ra cá hồi, "bép" ra khăn nhà bếp; dòng "Loại khác" thì không có chữ nào
 * để khớp. Trả nguyên phần so chữ khi câu không dấu, có chữ Hán, là mã số, trúng từ điển tên thương mại đã duyệt tay (kể cả các mã từ điển đó loại),
 * hoặc hồ sơ không đủ gần.
 */
function searchCandidates(q, { topCandidates = 10, csOnly = false, facts = null, giuChuong98 = false, khongLoai = false } = {}) {
  const nen = timTheoChu(q, { topCandidates: Math.max(topCandidates, SO_NEN), csOnly, facts, khongLoai });
  // Phần giải trình (parsedQuery, decisions…) gắn trên mảng của timTheoChu.
  const giaiTrinh = Object.fromEntries(Object.entries(nen).filter(([k]) => !/^\d+$/.test(k)));
  const cau = String(q || '');
  const theoChu = () => Object.assign(nen.slice(0, topCandidates), giaiTrinh);
  if (nen.tradeTermMatches?.length || !/[\u0300-\u036fđ]/iu.test(cau.normalize('NFD')) || /\p{Script=Han}/u.test(cau) || /^\s*\d{4}/.test(cau)) return theoChu();
  const hoSo = hoSoChu();
  const gan = hoSo.chamNhom(cau, 1)[0]?.diem || 0;
  if (gan < DIEM_TOI_THIEU) return theoChu();

  const diemCu = nen[0]?.score || 0;
  const cong = diemCong(gan, new Set(cau.normalize('NFC').toLowerCase().match(/[\p{L}\d]+/gu)).size, diemCu);
  const nhom = hoSo.chamNhomTheoChuong(cau, 40);
  const he = new Map(nhom.map((x) => [x.ma4, x.diem / nhom[0].diem]));
  const heCua = (c) => he.get(c.hsCode.slice(0, 4)) || 0;
  // So chữ không đủ chắc thì các dòng của nó là mẩu chữ rời: bỏ hẳn, chỉ giữ nhóm theo hồ sơ.
  const goc = diemCu < LOW_CONFIDENCE_THRESHOLD ? [] : nen;
  // Bảng quyết định chỉ cộng điểm cho nhóm mà so chữ cho đứng đầu. Hồ sơ thấy nhóm đó xa món hàng thì bỏ phần cộng ấy.
  const thuongBang = (c) => {
    const d = heCua(c) < 0.15 && (nen.decisions || []).find((x) => c.hsCode.startsWith(x.heading));
    if (!d) return 0;
    return c.decision ? DECISION_BOOST : (d.narrowed || []).includes(c.hsCode) ? NARROW_BOOST : 0;
  };
  const ra = goc.map((c) => ({ ...c, score: c.score - thuongBang(c) + cong * (c.aliasMatch ? 1 : heCua(c)) }));
  const coRoi = new Set(goc.map((c) => c.hsCode.slice(0, 4)));
  for (const { ma4 } of nhom.slice(0, SO_NHOM)) {
    if (coRoi.has(ma4)) continue;
    for (const { hs, khop } of dongHopNhat(ma4, cau, csOnly)) ra.push(taoUngVien(hs, csOnly, cong * he.get(ma4) + khop, 'ho-so-chu', { nameZh: cleanTenZhOf(hs) || null }));
  }
  // Mã Chương 98 để sau: /api/search lọc chúng SAU khi cắt theo topCandidates, để đầu thì số dòng nhỏ chỉ còn mã Chương 98.
  const lui = giuChuong98 || userAskedForChapter98(cau) ? () => 0 : (c) => (isChapter98(c.hsCode) ? 1 : 0);
  const xep = ra.filter((c) => c.score >= LOW_CONFIDENCE_THRESHOLD || heCua(c) >= 0.15)
    .sort((a, b) => (lui(a) - lui(b)) || (b.score - a.score)).slice(0, topCandidates);
  Object.assign(xep, giaiTrinh);
  // Bảng quyết định của nhóm không còn đứng đầu thì bỏ, kẻo hỏi khách sang nhóm khác.
  if (xep.decisions && xep.decisions.some((d) => d.heading !== xep[0]?.hsCode.slice(0, 4))) {
    delete xep.decisions;
    for (const c of xep) delete c.decision;
  }
  return xep;
}

module.exports = {
  DECISION_BOOST,
  NARROW_BOOST,
  searchCandidates,
  timTheoChu,
  removeDiacritics,
  detectQueryMaterials,
  whenMaterialBoost,
  TRADE_WHEN_MATERIAL_BOOST,
};
