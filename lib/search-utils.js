const { searchData, taxData } = require('./data');
const { acftaForOrigin } = require('./acfta');
const { expandSearchQuery } = require('./search-query-expand');
const { getBrandHint } = require('./glossary');
const { lookupAliases } = require('./hs-aliases');
const { lookupTradeTerms } = require('./trade-synonyms');
const { contextPlainOf, contextHitCounts } = require('./hs-breadcrumb');
const { parseCommodityQuery } = require('./query-parse');
const { resolveHeading } = require('./decision-tables');
const { tenZhOf } = require('./bieu-thue-zh');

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
/**
 * Lá do bảng quyết định chốt bằng thuộc tính đứng trên mọi tín hiệu tên gọi —
 * đó là ý nghĩa của "cây quyết định": tên đưa tới nhóm, thuộc tính chốt lá.
 */
const DECISION_BOOST = 300;
/** Lá còn khả dĩ theo bảng (chưa đủ dữ kiện để chốt) đứng trên lá đã bị loại. */
const NARROW_BOOST = 120;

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
function injectTradeCandidates(query, scored, csOnly) {
  const { matches, excluded } = lookupTradeTerms(query);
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
      const base = TRADE_BASE_SCORE[c.confidence] || 200;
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
            const full = taxData[hs];
            if (!full) continue;
            if (csOnly && full.cs !== '1') continue;
            const candidate = {
              hsCode: hs,
              nameVi: full.vn || '',
              score: base - 60,
              source: 'trade-synonyms',
              taxNkPreferential: full.mfn || null,
              taxAcfta: full.acfta || null,
              taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
              taxVat: full.vat || null,
              policyByHs: full.cs || null,
              hasPolicyWarning: full.cs === '1',
              tradeMatch: { ...meta, viaPrefix: c.hsCode },
            };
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
      const full = taxData[c.hsCode];
      if (!full) continue;
      if (csOnly && full.cs !== '1') continue;
      const candidate = {
        hsCode: c.hsCode,
        nameVi: full.vn || '',
        score: base,
        source: 'trade-synonyms',
        taxNkPreferential: full.mfn || null,
        taxAcfta: full.acfta || null,
        taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
        taxVat: full.vat || null,
        policyByHs: full.cs || null,
        hasPolicyWarning: full.cs === '1',
        tradeMatch: meta,
      };
      list.push(candidate);
      byHs.set(c.hsCode, candidate);
    }
  }

  return { list, avoided, trade: matches, excluded };
}

/**
 * Trộn ứng viên từ bảng alias vào danh sách khớp theo lời văn biểu thuế.
 * Mã đã có sẵn thì cộng điểm; mã chưa có thì thêm mới.
 */
function injectAliasCandidates(query, scored, csOnly) {
  const { matches } = lookupAliases(query, { limit: 5 });
  if (!matches.length) return scored;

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

    const full = taxData[m.hsCode];
    if (!full) continue; // mã cũ không còn trong biểu thuế hiện hành
    if (csOnly && full.cs !== '1') continue;

    const candidate = {
      hsCode: m.hsCode,
      nameVi: full.vn || '',
      score: base,
      source: 'oz-alias',
      taxNkPreferential: full.mfn || null,
      taxAcfta: full.acfta || null,
      taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
      taxVat: full.vat || null,
      policyByHs: full.cs || null,
      hasPolicyWarning: full.cs === '1',
      aliasMatch: aliasMeta,
    };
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

// Tiền tính một lần cho bảng biểu thuế (vnLower, vnPlain, vnHead, vnHeadPlain)
// để mỗi truy vấn không phải chuẩn hoá NFD + regex 11.800+ lần.
let cachedSearchSource = null;
let cachedSearchLen = -1;
let cachedSearchMeta = null;
function getSearchMeta() {
  if (cachedSearchMeta && cachedSearchSource === searchData && cachedSearchLen === searchData.length) {
    return cachedSearchMeta;
  }
  const len = searchData.length;
  const arr = new Array(len);
  for (let i = 0; i < len; i += 1) {
    const item = searchData[i];
    const vn = (item.vn || '').toLowerCase();
    const vnPlain = removeDiacritics(vn);
    const vnHead = headOfLine(vn);
    const hasUsageMarker = vnHead !== vn;
    const vnHeadPlain = hasUsageMarker ? removeDiacritics(vnHead) : vnPlain;
    const zh = item.zh || '';
    arr[i] = {
      item,
      vn,
      vnPlain,
      vnHead,
      vnHeadPlain,
      hasUsageMarker,
      hasLinhTruong: vnPlain.includes('linh truong'),
      zh,
      zhLen: zh.length,
    };
  }
  cachedSearchSource = searchData;
  cachedSearchLen = len;
  cachedSearchMeta = arr;
  return arr;
}

function buildQueryScorePrep(searchKeyword, extraTokens) {
  const own = searchKeyword.split(/\s+/).filter((w) => w.length >= 2);
  const ownChecks = own.map((w) => {
    const escW = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wp = removeDiacritics(w);
    const escWp = wp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {
      re: new RegExp(`(^|[^\\p{L}\\d])${escW}([^\\p{L}\\d]|$)`, 'u'),
      rePlain: new RegExp(`(^|[^\\p{L}\\d])${escWp}([^\\p{L}\\d]|$)`, 'u'),
    };
  });
  const words = [...searchKeyword.split(/\s+/), ...extraTokens];
  const wordChecks = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w.length < 2) continue;
    wordChecks.push({
      word: w,
      wordPlain: removeDiacritics(w),
      isFourDigits: /^\d{4}$/.test(w),
    });
  }
  const parts = own;
  const phraseChecks = [];
  for (let i = 0; i < parts.length - 1; i += 1) {
    const phrase = `${parts[i]} ${parts[i + 1]}`;
    if (phrase.length < 4) continue;
    phraseChecks.push({
      phrase,
      phrasePlain: removeDiacritics(phrase),
    });
  }
  return {
    keywordNoDots: searchKeyword.replace(/\./g, ''),
    ownChecks,
    wordChecks,
    phraseChecks,
  };
}

function scoreCandidatePrecomputed(meta, searchKeyword, keywordPlain, prep, scoreMeta = {}) {
  const item = meta.item;
  const vn = meta.vn;
  const vnPlain = meta.vnPlain;
  let vnHead = meta.vnHead;
  let vnHeadPlain = meta.vnHeadPlain;
  if (meta.hasUsageMarker) {
    const ownChecks = prep.ownChecks;
    for (let i = 0; i < ownChecks.length; i += 1) {
      const oc = ownChecks[i];
      if (oc.re.test(vnHead) || oc.rePlain.test(vnHeadPlain)) {
        vnHead = vn;
        vnHeadPlain = vnPlain;
        break;
      }
    }
  }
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
  score += 50 * hitWeight(vn, vnHead, searchKeyword);
  score += 40 * hitWeight(vnPlain, vnHeadPlain, keywordPlain);

  const wordChecks = prep.wordChecks;
  for (let i = 0; i < wordChecks.length; i += 1) {
    const wc = wordChecks[i];
    if (wc.isFourDigits && item.hs.startsWith(wc.word)) score += 60;
    score += 10 * hitWeight(vn, vnHead, wc.word);
    score += 8 * hitWeight(vnPlain, vnHeadPlain, wc.wordPlain);
  }

  const phraseChecks = prep.phraseChecks;
  for (let i = 0; i < phraseChecks.length; i += 1) {
    const pc = phraseChecks[i];
    score += 35 * hitWeight(vn, vnHead, pc.phrase);
    score += 30 * hitWeight(vnPlain, vnHeadPlain, pc.phrasePlain);
  }

  // Ngữ cảnh dòng dư: 25,7% biểu thuế tên đúng bằng "Loại khác", lời văn dòng
  // đó không mang tin gì. Cộng điểm theo số từ khớp câu mô tả phạm vi thật.
  // Điểm cố ý THẤP hơn khớp trực tiếp: đây là ngữ cảnh cha, không phải tên hàng.
  const ctxHits = scoreMeta.contextHits ? scoreMeta.contextHits.get(item.hs) || 0 : 0;
  if (ctxHits) {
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
  const zh = item.zh || '';
  const prep = buildQueryScorePrep(keyword, extraTokens);
  return scoreCandidatePrecomputed(
    { item, vn, vnPlain, vnHead, vnHeadPlain, hasUsageMarker, hasLinhTruong, zh, zhLen: zh.length },
    keyword,
    keywordPlain,
    prep,
    scoreMeta,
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

function searchCandidates(query, { topCandidates = 10, csOnly = false, facts = null } = {}) {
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
  const keywordPlain = removeDiacritics(searchKeyword);
  const originalPlain = removeDiacritics(keyword);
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
   *     mà câu mô tả phạm vi tiếng Việt không đời nào khớp. Đếm chúng vào mẫu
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
  // Một lần cho cả truy vấn, thay vì quét lại chuỗi ngữ cảnh ở từng dòng.
  scoreMeta.contextHits = isHSQuery ? null : contextHitCounts(contextTokens);

  const searchMeta = getSearchMeta();
  const scorePrep = buildQueryScorePrep(searchKeyword, keywordTokens);
  const keywordNoDots = keyword.replace(/\./g, '');
  const hasMay = keyword.includes('máy');
  const chapterHint = hasMay ? keywordTokens.find((w) => /^\d{4}$/.test(w)) : null;
  const isAc = expanded.expansionSources.some((s) => s.term === 'máy điều hòa');
  const isTv = /\b(tv|tivi)\b/i.test(keyword);
  const kwTokensInfo = keywordTokens.map((w) => ({ w, plain: removeDiacritics(w) }));
  const kwTokenLen = kwTokensInfo.length;
  let textTokenCount = 0;
  for (let i = 0; i < kwTokenLen; i += 1) {
    if (!/^\d{4}$/.test(kwTokensInfo[i].w)) textTokenCount += 1;
  }
  const minTokenHits = textTokenCount <= 2 ? 1 : 2;
  const zhRunsLen = zhRuns.length;
  const hasLinhTruongQuery = keywordPlain.includes('linh truong') || originalPlain.includes('linh truong');
  const motor8501 = isHSQuery ? null : resolveElectricMotor8501(rawQuery, parsed);
  if (motor8501?.penalize98) {
    scoreMeta.penalizeChapterPrefixes = [...new Set([...(scoreMeta.penalizeChapterPrefixes || []), '98'])];
  }

  const scored = [];
  for (let i = 0; i < searchMeta.length; i += 1) {
    const meta = searchMeta[i];
    const item = meta.item;
    if (csOnly && item.cs !== '1') continue;
    if (isHSQuery) {
      if (!item.hs.startsWith(keywordNoDots)) continue;
    } else {
      if (meta.hasLinhTruong && !hasLinhTruongQuery && zhRunsLen === 0) continue;
      const vn = meta.vn;
      const vnPlain = meta.vnPlain;
      if (hasMay && !vn.includes('máy') && !vn.includes('may')) {
        if (!chapterHint || !item.hs.startsWith(chapterHint)) continue;
      }
      if (isAc && !item.hs.startsWith('8415')) continue;
      if (isTv && !item.hs.startsWith('852')) continue;

      let hit =
        vn.includes(keyword) ||
        vnPlain.includes(originalPlain) ||
        vn.includes(searchKeyword) ||
        vnPlain.includes(keywordPlain);
      if (!hit) {
        let tokenHits = 0;
        for (let ti = 0; ti < kwTokenLen; ti += 1) {
          const kt = kwTokensInfo[ti];
          if (vn.includes(kt.w) || vnPlain.includes(kt.plain)) {
            tokenHits += 1;
            if (tokenHits >= minTokenHits) {
              hit = true;
              break;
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
      if (!hit && scoreMeta.contextHits) {
        const ctxHits = scoreMeta.contextHits.get(item.hs) || 0;
        if (ctxHits >= CONTEXT_MIN_HITS && ctxHits / countedTokens >= CONTEXT_MIN_RATIO) hit = true;
      }
      if (!hit) continue;
    }

    const full = taxData[item.hs] || {};
    scored.push({
      hsCode: item.hs,
      nameVi: item.vn,
      score: scoreCandidatePrecomputed(meta, searchKeyword, keywordPlain, scorePrep, scoreMeta),
      source: 'tax.json',
      taxNkPreferential: full.mfn || null,
      taxAcfta: full.acfta || null,
      taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
      taxVat: full.vat || null,
      policyByHs: full.cs || null,
      hasPolicyWarning: item.cs === '1',
      queryExpansion: expanded.expansionSources.length ? expanded.expansionSources : undefined,
    });
  }

  // Alias và từ điển tên thương mại chỉ dành cho câu hỏi bằng chữ. Gõ thẳng mã
  // số thì người ta đã biết mình muốn gì, không cần bắc cầu.
  if (isHSQuery) return dedupeByHs(scored.sort((a, b) => b.score - a.score)).slice(0, topCandidates);

  const trade = injectTradeCandidates(query, scored, csOnly);
  let merged = injectAliasCandidates(query, trade.list, csOnly);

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
        const full = taxData[hs];
        if (!full || (csOnly && full.cs !== '1')) return;
        merged.push({
          hsCode: hs,
          nameVi: full.vn || '',
          score: wantScore,
          source: 'tax.json',
          taxNkPreferential: full.mfn || null,
          taxAcfta: full.acfta || null,
          taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
          taxVat: full.vat || null,
          policyByHs: full.cs || null,
          hasPolicyWarning: full.cs === '1',
        });
      });
    }
  }

  // Bảng quyết định theo nhóm: từ tên gọi đã tới nhóm, xuống lá 8 số là việc
  // của THUỘC TÍNH (dày, Ø, tự hành…), không phải của tên. Bảng CHỈ nói "trong
  // nhóm này thì lá nào", không nói nhóm có đúng không — nên chỉ chạy cho nhóm
  // của ứng viên đầu. Bản đầu xét 3 nhóm dẫn đầu và cộng điểm cho lá nhóm phụ:
  // holdout 763 tụt 0,5 điểm mức 4 số (18,3 → 17,8) vì lá nhóm sai nhảy lên
  // đầu; câu "máy hút bụi" còn bị bảng 8452 hỏi về kim máy khâu.
  const decisions = [];
  {
    const byScore = [...merged].sort((a, b) => b.score - a.score);
    const headings = byScore.length ? [byScore[0].hsCode.slice(0, 4)] : [];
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
        const full = taxData[d.hs];
        if (!full || (csOnly && full.cs !== '1')) continue;
        leaf = {
          hsCode: d.hs,
          nameVi: full.vn || '',
          score: 0,
          source: 'decision-table',
          taxNkPreferential: full.mfn || null,
          taxAcfta: full.acfta || null,
          taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
          taxVat: full.vat || null,
          policyByHs: full.cs || null,
          hasPolicyWarning: full.cs === '1',
        };
        merged.push(leaf);
      }
      leaf.score += DECISION_BOOST;
      leaf.decision = { heading: d.heading, ruleId: d.ruleId, reasonVi: d.reasonVi, tableVerified: d.tableVerified };
    }
  }

  const ranked = dedupeByHs(merged.sort((a, b) => b.score - a.score)).slice(0, topCandidates);

  // Đính kèm phần giải trình vào mảng kết quả (không đổi kiểu trả về để mọi nơi
  // gọi cũ vẫn chạy). api/search.js đọc ra, các chỗ khác kệ nó.
  if (decisions.length) ranked.decisions = decisions;
  if (parsed.stripped || parsed.specs.length || parsed.mechanisms.length || parsed.materialGrades.length) {
    ranked.parsedQuery = parsed;
  }
  // nameZh cho mọi ứng viên bất kể nhánh gốc (scored/alias/trade/decision-table):
  // một nơi duy nhất, nối theo 6 số đầu — tránh 4 chỗ dựng ứng viên mỗi chỗ một kiểu.
  for (const c of ranked) c.nameZh = tenZhOf(c.hsCode) || null;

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

module.exports = { searchCandidates, removeDiacritics };
