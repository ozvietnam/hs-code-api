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

const { VAN_BAN_THUE_GTGT, trichDanCanCuVat, dinhDangNgayVnTuIso } = require('./legal-basis');
const NGHI_DINH = VAN_BAN_THUE_GTGT.nghiDinhGiamGtgt.soHieu;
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
 * Vế sau của câu gửi khách khi mức giảm đã hết hạn; mức áp dụng đứng đầu câu vì bản gọn cắt phần đuôi.
 * Người vận hành có văn bản gia hạn thì cập nhật data/data-freshness.json (vatReduction.validUntil).
 */
const cauHetHan = (exp) => `mức giảm 8\u0025 theo ${NGHI_DINH} đã hết hạn ngày ${dinhDangNgayVnTuIso(exp.validUntil)}, chưa ghi nhận văn bản gia hạn.`;

/** Các mức của biểu thành chữ khách đọc được: "*" là không chịu thuế GTGT. */
const cacMuc = (rates) => rates.map((r) => (r === '*' ? 'không chịu thuế' : `${r}\u0025`)).join(', ');

/**
 * @param {object} row một dòng của data/tax.json
 * @returns {null|{rate:string|null, alternateRate:string|null, reduced:boolean|null,
 *                 eligible:boolean|null, noteVi:string|null, legalBasis:string|null,
 *                 severity:'warning'|'info'}}
 *   Dòng biểu ghi từ ba mức trở lên: mức nào áp là tuỳ mặt hàng cụ thể. `rate` là mức cao nhất của dòng (bên đọc chỉ lấy `rate` thì không khai thiếu),
 *   hoặc null khi dòng có "*" (không chịu thuế). `alternateRate`, `reduced`, `eligible`, `legalBasis` đều null, `noteVi` kể đủ các mức và dặn đối chiếu.
 */
function vatReductionOf(row, now = new Date()) {
  if (!row) return null;
  const { current, other, rates } = parseVatField(row.vat);
  if (current === null) return null;

  const excluded = String(row.giam_vat || '').trim();
  const currentNum = Number(current);
  const otherNum = other === null ? null : Number(other);

  // Có ghi chú loại trừ → chắc chắn KHÔNG được giảm, bất kể đọc trường vat thế nào. Chính sách hết hạn thì mọi hàng cùng mức, không còn gì để loại trừ.
  if (excluded) {
    if (expiryInfo(now)?.expired) return { rate: current, alternateRate: other, reduced: false, eligible: false, noteVi: null, legalBasis: null, severity: 'info' };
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

  const exp = expiryInfo(now);
  const hetHan = Boolean(exp?.expired);
  const sapHet = Boolean(exp) && exp.daysLeft <= exp.warnBeforeDays; // gồm cả đã hết hạn

  if (rates.length > 2 && rates.includes('8')) {
    const cauHan = sapHet ? `; mức 8\u0025 (giảm từ ${other}\u0025) theo ${NGHI_DINH} chỉ áp đến hết ${dinhDangNgayVnTuIso(exp.validUntil)} (còn ${exp.daysLeft} ngày)` : '';
    return {
      rate: rates.includes('*') ? null : String(Math.max(...rates.map(Number))),
      alternateRate: null,
      reduced: null,
      eligible: null,
      ...(exp ? { validUntil: exp.validUntil } : {}),
      noteVi: hetHan
        ? `Còn các mức ${cacMuc(rates.filter((x) => x !== '8'))}, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai: ${cauHetHan(exp)}`
        : `Biểu ghi nhiều mức: ${cacMuc(rates)}, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai${cauHan}.`,
      legalBasis: null,
      severity: sapHet ? 'warning' : 'info',
    };
  }

  // Không có ghi chú: suy từ trường vat. Mức đang áp thấp hơn mức còn lại nghĩa
  // là dòng này đã được giảm.
  const reduced =
    Number.isFinite(currentNum) && Number.isFinite(otherNum) ? currentNum < otherNum : null;

  // Hết hạn (11/11/2026): `rate` về mức KHÔNG giảm. Trước đây vẫn trả rate "8" kèm cảnh báo — ERP đọc `rate` để tính thuế sẽ khai
  // thiếu GTGT (truy thu + phạt). Hướng sai an toàn: hết hạn mà dữ liệu chưa cập nhật văn bản gia hạn ⇒ áp mức cao, ghi rõ lý do.
  if (reduced === true && hetHan) {
    return {
      rate: other,
      alternateRate: current,
      reduced: false,
      eligible: false,
      validUntil: exp.validUntil,
      noteVi: `Áp ${other}\u0025: ${cauHetHan(exp)}`,
      legalBasis: NGHI_DINH,
      severity: 'warning',
    };
  }

  const canNhac = reduced === true && sapHet;
  return {
    rate: current,
    alternateRate: other,
    reduced,
    eligible: reduced === true ? true : null,
    ...(reduced === true && exp ? { validUntil: exp.validUntil } : {}),
    noteVi: canNhac ? `Mức giảm ${current}\u0025 theo ${NGHI_DINH} chỉ áp đến hết ${dinhDangNgayVnTuIso(exp.validUntil)} (còn ${exp.daysLeft} ngày).` : null,
    legalBasis: reduced === true ? NGHI_DINH : null,
    severity: canNhac ? 'warning' : 'info',
  };
}

/**
 * Nguồn duy nhất quyết định chuỗi GTGT hiển thị (`taxVat`) và căn cứ pháp lý (`canCu.vat`)
 * từ `vatReductionOf` + đồng hồ Việt Nam (`now`).
 *  - Trước mốc hết hạn: giữ nguyên chuỗi biểu thuế hiện hành để trùng từng byte đầu ra đang chạy;
 *    trỏ NĐ 174/2025/NĐ-CP qua `lib/legal-basis.js` khi dòng còn áp dụng giảm (không bị loại trừ).
 *  - Sau mốc hết hạn: loại bỏ mức giảm tạm thời '8' khỏi chuỗi hiển thị (`8/10` -> `10`, `5/8/10` -> `5/10`,
 *    `10/8` -> `10`, `star/5/8/10` -> `star/5/10`) và chuyển căn cứ về Luật Thuế GTGT.
 */
function quyetDinhVatHienThi(rowOrVat, now = new Date()) {
  const row = typeof rowOrVat === 'string'
    ? { vat: rowOrVat, giam_vat: '' }
    : (rowOrVat || {});
  const rawVat = String(row.vat ?? '').trim();
  if (!rawVat) {
    return { taxVat: null, canCuVat: null, vatReduction: null };
  }

  const { rates } = parseVatField(rawVat);
  const vatInfo = vatReductionOf(row, now);
  const exp = expiryInfo(now);
  const daHetHan = Boolean(exp?.expired);
  const biLoaiTru = Boolean(String(row.giam_vat || '').trim());

  if (!daHetHan) {
    const dangApDungGiam = vatInfo?.eligible === true || (!biLoaiTru && rawVat.includes('8/10'));
    return {
      taxVat: rawVat,
      canCuVat: {
        vanBan: trichDanCanCuVat({
          dangApDungGiam,
          nhieuMuc: rates.length > 2,
          validUntil: vatInfo?.validUntil || exp?.validUntil || null,
        }),
        muc: rawVat,
      },
      vatReduction: vatInfo,
    };
  }

  const mucConHieuLuc = rates.filter((r) => r !== '8');
  const taxVatSau = mucConHieuLuc.length
    ? mucConHieuLuc.join('/')
    : (vatInfo?.rate ?? rawVat);
  return {
    taxVat: taxVatSau,
    canCuVat: {
      vanBan: trichDanCanCuVat({ dangApDungGiam: false }),
      muc: taxVatSau,
    },
    vatReduction: vatInfo,
  };
}

/** Câu cảnh báo ngắn để hiện thẳng trên kết quả tra cứu. Trả null nếu không có gì phải cảnh báo. */
function vatWarningTextOf(row, now = new Date()) {
  const v = vatReductionOf(row, now);
  if (!v || v.eligible !== false || !v.noteVi) return null;
  if (v.validUntil) return v.noteVi; // chính sách đã hết hạn: câu ghi chú đã nói đủ mức áp dụng
  return `VAT ${v.rate}% — KHÔNG được giảm theo ${v.legalBasis}. ${v.noteVi}`;
}

module.exports = { vatReductionOf, vatWarningTextOf, parseVatField, expiryInfo, quyetDinhVatHienThi };
