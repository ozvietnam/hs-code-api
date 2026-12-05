/**
 * Đọc quyền giảm thuế GTGT của một dòng hàng thành dữ liệu có cấu trúc.
 *
 * VÌ SAO QUAN TRỌNG:
 * Nghị định 174/2025/NĐ-CP giảm VAT 10% → 8%, NHƯNG có phụ lục loại trừ. Sắt
 * thép cán nóng, một số hóa chất nằm trong phụ lục đó: vẫn phải khai 10%. Người
 * khai nhìn thấy "được giảm VAT" trên báo rồi khai 8% cho thép tấm là bị truy
 * thu — tiền thật, cộng phạt chậm nộp.
 *
 * Dữ liệu đã có sẵn trong data/tax.json từ trước: trường `vat` ghi "10/8" hoặc
 * "8/10", trường `giam_vat` ghi nguyên văn lý do không được giảm. Việc còn
 * thiếu là ĐỌC ĐƯỢC BẰNG MÁY:
 *   · /api/tax vốn đã trả `taxVatReduction` — nhưng là một đoạn văn xuôi. Máy
 *     gọi API không branch được trên đoạn văn, ERP không tô đỏ được ô thuế.
 *   · /api/search thì chưa trả gì cả, trong khi đây mới là nơi người ta nhìn
 *     trước khi chọn mã.
 *   · Quy ước "10/8" so với "8/10" chưa ở đâu ghi ra, nên đọc ngược rất dễ.
 * Hàm này biến hai trường đó thành { eligible, rate, noteVi, legalBasis }.
 *
 * QUY ƯỚC TRƯỜNG `vat` trong biểu thuế: "A/B" = thuế suất A đang áp dụng, B là
 * mức còn lại. Nên "10/8" nghĩa là ĐANG 10% (không được giảm), "8/10" nghĩa là
 * ĐANG 8% (đã giảm). Đọc ngược là sai cả nghìn dòng — có `giam_vat` đi kèm để
 * đối chiếu: dòng nào có chữ "Không được giảm" thì chắc chắn đang ở mức cao.
 */

const NGHI_DINH = '174/2025/NĐ-CP';
const { vatReductionPolicy } = require('./data-freshness');
const { cuoiNgayVN } = require('./cache-ttl-vn');

/**
 * Chính sách giảm GTGT có thời hạn (data/data-freshness.json → vatReduction.validUntil).
 * Mốc hết hạn tính theo cuối ngày giờ Việt Nam (`23:59:59.999+07:00`, không dùng `23:59:59Z` lệch 7 giờ).
 * Quá hạn mà dữ liệu chưa cập nhật → mức "8" không còn đúng; báo rõ thay vì im lặng.
 */
function expiryInfo(now = new Date()) {
  const p = vatReductionPolicy();
  if (!p?.validUntil) return null;
  const d = now instanceof Date ? now : new Date(now);
  const end = cuoiNgayVN(p.validUntil);
  const daysLeft = Math.floor((end.getTime() - d.getTime()) / 86400000);
  return { validUntil: p.validUntil, expired: daysLeft < 0, daysLeft, warnBeforeDays: p.warnBeforeDays || 60 };
}

/**
 * Tách trường `vat` (vd "10/8", "8/10", "5/8/10") → { current, other, rates }.
 * Giữ tương thích ngược: "10/8" → { current: '10', other: '8', rates: ['10', '8'] }.
 * Khi dòng có ≥ 3 mức (vd "5/8/10"), mức '8' ở giữa là mức giảm tạm thời theo NĐ 174;
 * `other` là mức cao nhất trong các mức còn lại (loại '8' và `current`), tức '10'.
 */
function parseVatField(vat) {
  const parts = String(vat || '')
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p !== '');
  if (!parts.length) return { current: null, other: null, rates: [] };
  if (parts.length <= 2) {
    return { current: parts[0], other: parts[1] ?? null, rates: parts };
  }
  const restNon8 = parts
    .slice(1)
    .filter((p) => p !== '8')
    .map((raw) => ({ raw, num: Number(raw) }))
    .filter((x) => Number.isFinite(x.num))
    .sort((a, b) => b.num - a.num);
  const other = restNon8[0]?.raw ?? parts[parts.length - 1] ?? null;
  return { current: parts[0], other, rates: parts };
}

/**
 * @param {object} row một dòng của data/tax.json
 * @returns {null|{rate:string|null, alternateRate:string|null, reduced:boolean|null,
 *                 eligible:boolean|null, noteVi:string|null, legalBasis:string|null,
 *                 severity:'warning'|'info'}}
 */
function vatReductionOf(row, now = new Date()) {
  if (!row) return null;
  const { current, other, rates } = parseVatField(row.vat);
  if (current === null) return null;

  const excluded = String(row.giam_vat || '').trim();
  const currentNum = Number(current);
  const otherNum = other === null ? null : Number(other);

  // Có ghi chú loại trừ → chắc chắn KHÔNG được giảm, bất kể đọc trường vat thế nào.
  if (excluded) {
    return {
      rate: current,
      alternateRate: other,
      reduced: false,
      eligible: false,
      noteVi: excluded,
      legalBasis: NGHI_DINH,
      severity: 'warning',
    };
  }

  // Không có ghi chú: suy từ trường vat. Mức đang áp thấp hơn mức còn lại nghĩa
  // là dòng này đã được giảm.
  const reduced =
    Number.isFinite(currentNum) && Number.isFinite(otherNum) ? currentNum < otherNum : null;

  const exp = reduced === true ? expiryInfo(now) : null;
  // Hết hạn (11/11/2026): `rate` về mức KHÔNG giảm. Trước đây vẫn trả rate "8" kèm cảnh báo — ERP đọc `rate` để tính thuế sẽ khai
  // thiếu GTGT (truy thu + phạt). Hướng sai an toàn: hết hạn mà dữ liệu chưa cập nhật văn bản gia hạn ⇒ áp mức cao, ghi rõ lý do.
  if (exp?.expired) {
    const remainingRates = rates
      .filter((r) => r !== '8')
      .map((raw) => ({ raw, num: Number(raw) }))
      .filter((x) => Number.isFinite(x.num))
      .sort((a, b) => b.num - a.num);
    const expiredRate = remainingRates[0]?.raw ?? other;
    const extraLevelsNote =
      remainingRates.length > 1
        ? ` (dòng ${rates.join('/')} loại mức 8%, còn ${remainingRates.map((x) => `${x.raw}%`).reverse().join('/')})`
        : '';
    return {
      rate: expiredRate,
      alternateRate: current,
      reduced: false,
      eligible: false,
      validUntil: exp.validUntil,
      noteVi: `Chính sách giảm GTGT theo ${NGHI_DINH} đã hết hạn ngày ${exp.validUntil}${extraLevelsNote}; dữ liệu chưa ghi văn bản gia hạn ⇒ áp ${expiredRate}%. Nếu có văn bản gia hạn, cập nhật data/data-freshness.json (vatReduction.validUntil).`,
      legalBasis: NGHI_DINH,
      severity: 'warning',
    };
  }

  return {
    rate: current,
    alternateRate: other,
    reduced,
    eligible: reduced === true ? true : null,
    ...(exp ? { validUntil: exp.validUntil } : {}),
    noteVi: exp && exp.daysLeft <= exp.warnBeforeDays
      ? `Mức giảm ${current}% theo ${NGHI_DINH} chỉ áp đến hết ${exp.validUntil} (còn ${exp.daysLeft} ngày).`
      : null,
    legalBasis: reduced === true ? NGHI_DINH : null,
    severity: exp && exp.daysLeft <= exp.warnBeforeDays ? 'warning' : 'info',
  };
}

/** Câu cảnh báo ngắn để hiện thẳng trên kết quả tra cứu. Trả null nếu không có gì phải cảnh báo. */
function vatWarningTextOf(row, now = new Date()) {
  const v = vatReductionOf(row, now);
  if (!v || v.eligible !== false) return null;
  return `VAT ${v.rate}% — KHÔNG được giảm theo ${v.legalBasis}. ${v.noteVi}`;
}

module.exports = { vatReductionOf, vatWarningTextOf, parseVatField, expiryInfo };
