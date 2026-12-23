// Lọc kết quả /api/search có điểm khớp quá thấp — trước đây "trạm sạc" ra top
// là 34013000 (chất tẩy rửa, "sạch" chứa "sạc") thay vì 8504 (thiết bị điện).
// Bug #326 yêu cầu: điểm khớp thấp/tách từ méo → trả 0 + gợi ý đổi từ khoá.
//
// Ngưỡng 80 ĐO RA trên vài chục truy vấn đại diện:
//   trạm sạc           37  (sai miền — chất tẩy rửa)
//   trạm sạc điện      73  (sai miền)
//   trạm sạc ô tô      53  (sai miền)
//   trạm sạc xe        73  (sai miền)
//   máy sạc           122  (giữ — top hợp lệ)
//   sạc dự phòng      173  (giữ)
//   sạc laptop        356  (giữ)
//   bộ sạc ô tô       300  (giữ)
//   sạc điện thoại    192  (giữ)

const LOW_CONFIDENCE_THRESHOLD = 80;

const SUGGESTION_VI =
  'Cụm từ khớp quá rời rạc với lời văn biểu thuế — thử nêu rõ tên mặt hàng kèm chất liệu hoặc công dụng chính, hoặc gọi POST /api/classify (hoặc /api/suggest) để phân loại theo mô tả hàng.';

/**
 * Lọc mảng ứng viên từ searchCandidates: nếu top score < ngưỡng → trả về []
 * kèm lowConfidence + suggestionVi để API trả cho client.
 *
 * @param {Array<{score: number}>} candidates
 * @returns {{results: Array, lowConfidence: boolean, suggestionVi?: string}}
 */
function filterLowConfidence(candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { results: [], lowConfidence: true, suggestionVi: SUGGESTION_VI };
  }
  const top = candidates[0]?.score ?? 0;
  if (top < LOW_CONFIDENCE_THRESHOLD) {
    return { results: [], lowConfidence: true, suggestionVi: SUGGESTION_VI };
  }
  return { results: candidates, lowConfidence: false };
}

/**
 * Khi truy vấn đã khớp từ điển tên thương mại (tradeMatches), cắt đuôi nhiễu
 * điểm thấp (< LOW_CONFIDENCE_THRESHOLD) thuộc chương ngoài các chương neo
 * của từ điển. Giữ nguyên ứng viên có tradeMatch/aliasMatch/decision, điểm
 * đạt ngưỡng, hoặc thuộc cùng chương neo.
 *
 * @param {Array<object>} candidates
 * @param {{tradeMatches?: Array<object>}} [opts]
 * @returns {{results: Array<object>, removed: number}}
 */
function filterTradeAnchoredTail(candidates, { tradeMatches = [] } = {}) {
  if (
    !Array.isArray(candidates) ||
    !candidates.length ||
    !Array.isArray(tradeMatches) ||
    !tradeMatches.length
  ) {
    return { results: candidates, removed: 0 };
  }

  const anchoredChapters = new Set();
  for (const c of candidates) {
    if (c && c.tradeMatch) {
      const ch = String(c.hsCode || '').slice(0, 2);
      if (ch.length === 2) anchoredChapters.add(ch);
    }
  }
  for (const m of tradeMatches) {
    for (const tc of m?.candidates || []) {
      const ch = String(tc?.hsCode || tc?.hs || '').slice(0, 2);
      if (ch.length === 2) anchoredChapters.add(ch);
    }
  }

  const kept = candidates.filter((c) => {
    if (!c) return false;
    if (c.tradeMatch || c.aliasMatch || c.decision) return true;
    if ((c.score ?? 0) >= LOW_CONFIDENCE_THRESHOLD) return true;
    return anchoredChapters.has(String(c.hsCode || '').slice(0, 2));
  });

  if (kept.length > 0 && kept.length < candidates.length) {
    return { results: kept, removed: candidates.length - kept.length };
  }
  return { results: candidates, removed: 0 };
}

module.exports = {
  filterLowConfidence,
  filterTradeAnchoredTail,
  LOW_CONFIDENCE_THRESHOLD,
  SUGGESTION_VI,
};
