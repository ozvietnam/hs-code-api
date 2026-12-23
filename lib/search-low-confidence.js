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

/** Biểu thuế chỉ có chữ Việt, và từ điển tên Trung còn mỏng: nói rõ cách tìm được, đừng để người hỏi (thường là một trợ lý AI) tưởng không có mã. */
const SUGGESTION_ZH_VI =
  'Kho tên hàng tiếng Trung chưa có tên này. Tìm lại bằng tên hàng tiếng Việt kèm chất liệu hoặc công dụng (vd 电水壶: ấm đun nước dùng điện), hoặc gọi POST /api/classify với nameZh.';

/**
 * Lọc mảng ứng viên từ searchCandidates: nếu top score < ngưỡng → trả về []
 * kèm lowConfidence + suggestionVi để API trả cho client.
 *
 * @param {Array<{score: number}>} candidates
 * @param {string} [q] câu tìm gốc, để lời gợi ý đúng thứ tiếng người hỏi đã gõ
 * @returns {{results: Array, lowConfidence: boolean, suggestionVi?: string}}
 */
function filterLowConfidence(candidates, q = '') {
  const suggestionVi = /\p{Script=Han}/u.test(q) && !/\d{4}/.test(q) ? SUGGESTION_ZH_VI : SUGGESTION_VI; // câu lẫn số hiệu nhóm là câu tra mã, không phải thiếu tên
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { results: [], lowConfidence: true, suggestionVi };
  }
  const top = candidates[0]?.score ?? 0;
  if (top < LOW_CONFIDENCE_THRESHOLD) {
    return { results: [], lowConfidence: true, suggestionVi };
  }
  return { results: candidates, lowConfidence: false };
}

/** Dòng đầu từ mức này trở lên là máy đã chắc: chỉ giữ các dòng có điểm từ một nửa dòng đầu. Chưa chắc thì giữ rộng, chỉ bỏ dòng điểm quá thấp. */
const DIEM_CHAC = 400;
/** Nhóm nào có mặt trong mười dòng đầu thì được giữ: chỉ xét bỏ phần đuôi sau đó. */
const SO_DONG_DAU = 10;

/**
 * Bỏ đuôi lạc của /api/search. Bộ tìm luôn trả đủ `limit` dòng, nên sau các dòng đúng là các dòng chỉ trùng một mẩu chữ ("giày thể thao" có đĩa từ và
 * ô tô, "loa bluetooth" có lưu huỳnh và gỗ). Một dòng ở lại khi đủ điểm, hoặc cùng CHƯƠNG với một dòng đủ điểm; dòng đến từ từ điển tên thương mại,
 * tiền lệ khai, bảng quyết định, và nhóm có trong mười dòng đầu luôn ở lại (trừ khi câu đã trúng từ điển tên thương mại). Dòng đầu có thể sai mà điểm rất cao ("Thạch rau câu" ra nhóm 13.02 625
 * điểm, nhóm đúng 21.06 đứng thứ hai 280 điểm), nên không được lấy điểm của nó để bỏ các nhóm đứng ngay sau.
 *
 * @param {Array<object>} candidates đã xếp theo điểm
 * @param {{tradeMatches?: Array<object>}} [opts]
 * @returns {{results: Array<object>, removed: number}}
 */
function boDuoiLac(candidates, { tradeMatches = [] } = {}) {
  if (!Array.isArray(candidates) || !candidates.length) return { results: candidates, removed: 0 };
  const chuong = (c) => String(c?.hsCode || c?.hs || '').slice(0, 2);
  const top = Math.max(...candidates.map((c) => c?.score ?? 0));
  const nguong = Math.max(top >= DIEM_CHAC ? top / 2 : 0, LOW_CONFIDENCE_THRESHOLD);
  const nhom = (c) => String(c?.hsCode || c?.hs || '').slice(0, 4);
  // Câu trúng từ điển tên thương mại (duyệt tay) thì đã biết chắc món hàng, dòng dưới ngưỡng là nhiễu. Không trúng thì không đặt sàn điểm:
  // "bạt che" có nhóm đúng 63.06 ở dòng thứ tư mà chỉ 63 điểm.
  const san = tradeMatches.length || candidates.some((c) => c?.tradeMatch) ? LOW_CONFIDENCE_THRESHOLD : 0;
  const nhomDau = new Set(candidates.slice(0, SO_DONG_DAU).filter((c) => (c?.score ?? 0) >= san).map(nhom));
  const chac = (c) => Boolean(c && (c.tradeMatch || c.aliasMatch || c.decision || (c.score ?? 0) >= nguong));
  const chuongGiu = new Set([...candidates.filter(chac), ...tradeMatches.flatMap((m) => m?.candidates || [])].map(chuong));
  const results = candidates.filter((c) => c && (chac(c) || chuongGiu.has(chuong(c)) || nhomDau.has(nhom(c))));
  return results.length ? { results, removed: candidates.length - results.length } : { results: candidates, removed: 0 };
}

module.exports = {
  filterLowConfidence,
  boDuoiLac,
  LOW_CONFIDENCE_THRESHOLD,
  SUGGESTION_VI,
};
