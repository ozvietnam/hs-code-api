/**
 * Nối từ điển tên thương mại (data/trade-synonyms) vào đường /api/classify.
 *
 * /api/suggest đã bơm qua searchCandidates → injectTradeCandidates. Classify
 * (getCandidates + engine-loop gather) trước đây không đọc bảng này → ca khách
 * «giác hút SMC ZP» suggest ra 40169999 nhưng classify kẹt NEED_FACTS 841490
 * (OZV-1266 / #1371).
 *
 * Helper thuần: không gọi LLM, không đổi biểu thuế — chỉ đọc lookupTradeTerms.
 */
'use strict';

const { lookupTradeTerms } = require('./trade-synonyms');

/**
 * HS_GOI_CAY_BIEU (mặc định TẮT, L1): từ điển chỉ gợi ý thêm, không rút nhóm hay mã nào khỏi hồ sơ AI đọc. Mục khớp theo cụm chữ ở bất kỳ đâu trong tên
 * ("có cổng RS232" trên một bo mạch chủ), nên danh sách `avoid` của nó có lúc rút nhầm nhóm đúng ("Điện trở nhiệt NTC" mất 85.33) (#3221).
 */
const chiGoiY = () => /^(on|1|true)$/i.test(String(process.env.HS_GOI_CAY_BIEU || '').trim());

function nz(s) {
  return String(s || '').replace(/\D/g, '');
}

/**
 * @param {string} query
 * @returns {{
 *   matches: Array,
 *   excluded: Array,
 *   avoidPrefixes: string[],
 *   preferHeadings: string[],
 *   preferCodes: Array<{hs:string,confidence:string,whenVi:?string,entryId:string,titleVi:?string}>,
 *   packBlock: ?string,
 * }}
 */
function tradeClassifyHints(query) {
  const { matches, excluded } = lookupTradeTerms(query || '');
  const avoidPrefixes = [];
  const preferHeadings = [];
  const preferCodes = [];
  const lines = [];
  const goiY = chiGoiY();

  for (const m of matches) {
    for (const a of m.avoid || []) {
      if (a?.prefix) avoidPrefixes.push(String(a.prefix));
    }
    for (const c of m.candidates || []) {
      // lookupTradeTerms chuẩn hoá thành hsCode; bản JSON gốc dùng hs.
      const hs = nz(c.hsCode || c.hs);
      if (hs.length >= 4) preferHeadings.push(hs.slice(0, 4));
      if (hs.length === 8) {
        preferCodes.push({
          hs,
          confidence: c.confidence || 'medium',
          whenVi: c.whenVi || null,
          entryId: m.entryId,
          titleVi: m.titleVi || null,
        });
      }
    }
    const candHs = (m.candidates || []).map((c) => c.hsCode || c.hs).filter(Boolean).join(', ');
    const avoid = (m.avoid || []).map((a) => a.prefix).filter(Boolean).join(goiY ? ', ' : '/');
    lines.push(
      `• ${m.titleVi || m.entryId}: ${goiY ? 'thường là' : 'ưu tiên'} ${candHs || '—'}`
      + (avoid ? (goiY ? `; hay nhầm với ${avoid}, đọc chú giải để phân biệt` : `; loại hẳn ${avoid}`) : '')
      + (m.sourceVi ? ` — ${String(m.sourceVi).slice(0, 180)}` : ''),
    );
  }

  return {
    matches,
    excluded: excluded || [],
    avoidPrefixes: goiY ? [] : [...new Set(avoidPrefixes)],
    nghiPrefixes: [...new Set(avoidPrefixes)], // không lọc hồ sơ; chỉ để chặn máy tự chốt và báo khách
    preferHeadings: [...new Set(preferHeadings)],
    preferCodes,
    packBlock: lines.length
      ? `TỪ ĐIỂN TÊN THƯƠNG MẠI (${goiY
        ? 'gợi ý do người soạn, khớp theo cụm chữ trong tên; cụm đó có thể chỉ nói một chi tiết của hàng, nên không thay được chú giải'
        : 'data/trade-synonyms — người soạn, có căn cứ; mã avoid loại hẳn khỏi hồ sơ vòng 2'}):\n${lines.join('\n')}`
      : null,
  };
}

function biCamTrade(hs, avoidPrefixes) {
  const code = nz(hs);
  if (!code || !avoidPrefixes?.length) return false;
  return avoidPrefixes.some((p) => code.startsWith(String(p)));
}

/** Ưu tiên confidence=high, không thì mã đầu trong danh sách ứng viên. */
function tradePreferredHs(hints) {
  if (!hints?.preferCodes?.length) return null;
  return hints.preferCodes.find((c) => c.confidence === 'high') || hints.preferCodes[0] || null;
}

module.exports = { chiGoiY, tradeClassifyHints, biCamTrade, tradePreferredHs };
