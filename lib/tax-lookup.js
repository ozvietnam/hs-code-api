/**
 * Một hàm duy nhất dựng kết quả tra thuế theo mã — cho CẢ api/tax.js lẫn bản
 * tĩnh scripts/build-static.mjs.
 *
 * VÌ SAO PHẢI GOM: bản tĩnh ghi "Mirror api/tax.js" rồi chép tay ba dòng làm
 * giàu. Khi api/tax.js có thêm vatReduction và breadcrumb, bản tĩnh không có —
 * mặt CDN cho cộng đồng lệch API mà không test nào kêu. Cùng bệnh với
 * lib/kg-stats.js trước đây: chép tay thì trôi, dùng chung một hàm thì không.
 *
 * Trả về đúng shape api/tax.js đang trả. `found: false` thì trả nguyên như thế
 * để handler tự chọn mã HTTP.
 */
const { mapTaxLookup } = require('./tax-mapper');
const { getEnrichedForHs } = require('./enriched-data');
const { getProcedures } = require('./policy-procedures');
const { taxData } = require('./data');
const { breadcrumbOf, duongDanNguyenVan, nguCanhCoNhan } = require('./hs-breadcrumb');
const { vatReductionOf } = require('./vat-reduction');
const { parseAcfta, acftaForOrigin } = require('./acfta');
const { ftaChoXuatXu } = require('./fta'); // #251
const { enrichTax } = require('./bieu-thue-enrich.js'); // #336
const { nghiaVuChat } = require('./substance-duties.js'); // #322: nghĩa vụ theo chất: moTaEn + dvtEn + canCu nguyên văn
const { tariffInfo } = require('./data-freshness');
const { vanBanQuanLyFromText } = require('./legal-docs');
const { traChinh, PHIEN_BAN } = require('./bieu-thue-2026'); // #336

// name/purpose: tên hàng + công dụng do ERP gửi (tuỳ chọn) — chỉ dùng cho cờ theo tên (policyByName).
function buildTaxLookup(hs, { origin = 'CN', xuatXu = null, name = null, purpose = null } = {}) {
  const result = mapTaxLookup(hs, { productNameVi: name, purposeVi: purpose });
  if (!result.found) return result;

  // #328: mảng số hiệu văn bản quản lý sạch (đã khử trùng, đủ đuôi Đ-CP) để cổng OZ
  // dùng cho `tra_thu_tuc_nhap_khau` — không cần tự regex trên policyByHs text nữa.
  const row = taxData[String(hs).replace(/\D/g, '')] || {};
  result.vanBanQuanLy = vanBanQuanLyFromText(row.cs || '');

  // Thủ tục kiểm tra chuyên ngành đã phân tích sẵn từ cột chính sách.
  // #494: enriched thô gắn KDTV theo cả nhóm 4 số — nếu mapTaxRecord đã soát bằng bảng TỪNG DÒNG
  // của TT 01/2024/TT-BNNPTNT và kết luận mã KHÔNG thuộc diện → bỏ thủ tục kiểm dịch ra danh sách.
  const enriched = getEnrichedForHs(hs);
  let procedures = enriched?.warnings ? getProcedures(enriched.warnings) : [];
  if (result.warnings?.kdtvSoatBang?.thuocDien === false) {
    procedures = procedures.filter((p) => p.code !== 'kiem-dich-thuc-vat' && p.code !== 'kiem-dich-dong-vat');
  }
  if (procedures.length > 0) result.policyProcedures = procedures;

  // VAT: 1.561 mã KHÔNG được giảm theo NĐ 174/2025 dù biểu thuế ghi "10/8".
  // `taxVatReduction` đã có từ trước nhưng là văn xuôi — ERP không branch được.
  // Đây là bản đọc được bằng máy: eligible true/false + mức đang áp dụng.
  const vatInfo = vatReductionOf(row);
  if (vatInfo) result.vatReduction = vatInfo;

  // ACFTA: chuỗi "0 (-CN)" nghĩa là hàng Trung Quốc KHÔNG được 0%. Trả bản
  // đọc được bằng máy + mức áp cho nước xuất xứ người gọi hỏi (mặc định CN).
  const acfta = parseAcfta(row?.acfta);
  if (acfta) result.acfta = { ...acfta, forOrigin: acftaForOrigin(row.acfta, origin, row.mfn) };

  // #251: FTA đầy đủ theo xuất xứ — 16 FTA + RCEP 6 nhóm từ biểu gốc 2026.04.05.
  // Trả danh sách FTA áp dụng + mức tốt nhất + so MFN + loại C/O + căn cứ NĐ. KHÔNG khẳng định
  // hàng đạt ROO (quy tắc xuất xứ là điều kiện riêng của từng lô).
  try {
    const fta = ftaChoXuatXu(hs, origin);
    if (fta) {
      result.fta = {
        xuatXu: fta.origin,
        mfn: fta.mfn,
        totNhat: fta.totNhat,
        ghiChu: fta.ghiChu,
        danhSach: fta.ftaList.filter((f) => f.eligible !== false).map(({ fta: k, tenVi, co, eligible, rate, noteVi, canCu, needsReview }) => ({ fta: k, tenVi, co, eligible, rate, noteVi, canCu, needsReview })),
      };
    }
  } catch { /* biểu gốc khuyết → bỏ, không chặn tra thuế */ }

  // #336: moTaEn đúng từng dòng + dvtEn + canCu nguyên văn (vanBan + hieuLuc) từ biểu gốc
  try {
    const et = enrichTax(hs);
    if (et) {
      if (et.moTaEn) result.moTaEn = et.moTaEn; // EN đúng dòng, không dùng chung cả nhóm
      if (et.dvtEn) result.dvtEn = et.dvtEn;
      if (et.canCuChiTiet) result.canCuChiTiet = et.canCuChiTiet;
    }
  } catch { /* biểu gốc khuyết → giữ giá trị cũ */ }

  // #336: ACFTA kèm mẫu C/O + lộ trình năm hiện hành
  if (result.acfta?.forOrigin?.eligible) result.acfta.mauCO = 'E';

  // #322: nghĩa vụ quản lý theo CHẤT (tiền chất bảng I/II NĐ 113/2017) — tra khi mã HS
  // không trả giấy phép (tiền chất quản theo chất, không theo HS)
  try {
    const nc = nghiaVuChat(hs, name || '');
    if (nc) result.nghiaVuChat = nc;
  } catch { /* bảng chất khuyết → không chặn */ }

  // Biểu thuế hiệu lực từ ngày nào, đối chiếu lần cuối khi nào — trả lời không
  // có ngày là trả lời không kiểm chứng được (AGENTS.md).
  const tariff = tariffInfo();
  if (tariff) result.tariff = tariff;

  // Với mã tên đúng bằng "Loại khác" thì bản thân dòng kết quả vô nghĩa —
  // breadcrumb cho biết mã nằm ở đâu và phạm vi thật của nó là gì.
  // #336 mục 3: đường dẫn nguyên văn VI+EN từ chính biểu thuế (ưu tiên —
  // nguyên văn nhóm thật, vd "Chứa amiăng:" mà chú giải không có).
  const nguyenVan = duongDanNguyenVan(hs);
  const crumb = breadcrumbOf(hs);
  if (nguyenVan && !crumb) {
    result.breadcrumb = { duongDanNguyenVan: nguyenVan };
  } else if (nguyenVan) {
    result.breadcrumb = { ...(result.breadcrumb || {}), duongDanNguyenVan: nguyenVan };
  }
  if (crumb) {
    result.breadcrumb = {
      ...(result.breadcrumb || {}), // giữ duongDanNguyenVan đã gắn ở trên
      trail: crumb.trail,
      levels: crumb.levels,
      isResidual: crumb.isResidual,
      // scopeVi/excludesVi là chữ AI (hs-context, AI_CHUA_KIEM) → luôn kèm nguonLoaiTruong + ghiChuNguonLoai (#560).
      ...nguCanhCoNhan(crumb),
    };
  }

  // #336: biểu thuế 2026.04.05 — nameEn đúng TỪNG DÒNG, canCu, dvtEn, phienBan, mauCO. SYNC.
  try {
    const chinh = traChinh(hs);
    if (chinh) {
      result.phienBan = PHIEN_BAN;
      if (chinh.moTaEn) result.nameEn = chinh.moTaEn;
      if (chinh.dvtEn) result.dvtEn = chinh.dvtEn;
      if (chinh.thue && Object.keys(chinh.thue).length) {
        // #2776: căn cứ thuế suất thông thường / MFN lấy ĐÚNG văn bản của từng dòng (canCuChiTiet — biểu thuế Tổng cục ghi căn
        // cứ từng mức: 15/2023/QĐ-TTg; 26/2023, 73/2025, 144/2024, 199/2025/NĐ-CP…). Trước đây ghi cứng "NĐ 26/2025/NĐ-CP" —
        // số hiệu không có trong sổ văn bản, mâu thuẫn với canCuChiTiet của chính phản hồi.
        const vbDong = (k) => {
          const cc = result.canCuChiTiet?.[k];
          return cc?.vanBan ? `${cc.vanBan}${cc.hieuLuc ? ` (hiệu lực ${cc.hieuLuc})` : ''}` : 'Biểu thuế XNK của Tổng cục Hải quan (chưa có căn cứ từng dòng)';
        };
        result.canCu = {
          ...(chinh.thue.tt ? { tt: { vanBan: vbDong('tt'), muc: String(chinh.thue.tt) } } : {}),
          ...(chinh.thue.mfn ? { mfn: { vanBan: vbDong('mfn'), muc: String(chinh.thue.mfn) } } : {}),
          ...(chinh.thue.vat ? { vat: { vanBan: String(chinh.thue.vat).includes('8/10') ? 'NĐ 174/2025/NĐ-CP (giảm 8% cho đến 31/12/2026)' : 'Luật Thuế GTGT', muc: String(chinh.thue.vat) } } : {}),
          ...(chinh.thue.acfta !== undefined ? { acfta: { vanBan: 'Hiệp định ACFTA (ASEAN–Trung Quốc)', muc: String(chinh.thue.acfta) } } : {}),
        };
      }
      if (result.acfta && result.acfta.available !== false) {
        result.acfta.mauCO = 'E';
        result.acfta.nam = new Date().getFullYear();
      }
    }
  } catch { /* biểu gốc khượng → bỏ */ }

  return result;
}

module.exports = { buildTaxLookup };
