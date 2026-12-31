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
const { inChuBang, sapXepPolicyLinesTheoTinhTrang, lyDoPhaiXem, dongThue, DA_TRA_LOI, CHU_BANG, LISTING_RULES } = require('./policy-levels');
const { mapTaxLookup, mapTaxRecord, mapTaxPayloadGon, compactWarningSummary: rutTomTat, CHU_GOC } = require('./tax-mapper');
const { usedBanSummary } = require('./policy-rules');
const { getProceduresForHs, danhGiaMayMocQuaSuDung, suyDienTinhTrangMayQuaSuDungTuTen } = require('./policy-procedures');
const { taxData } = require('./data');
const { breadcrumbOf, duongDanNguyenVan } = require('./hs-breadcrumb');
const { expiryInfo, quyetDinhVatHienThi } = require('./vat-reduction');
const { VAN_BAN_THUE_GTGT, VIEC_THEO_DANH_MUC } = require('./legal-basis');
const { bvmtDetailOf, compactBvmtDetail } = require('./thue-bvmt');
const { parseAcfta, acftaForOrigin } = require('./acfta');
const { ftaChoXuatXu } = require('./fta'); // #251
const { enrichTax } = require('./bieu-thue-enrich.js'); // #336
const { nghiaVuChat } = require('./substance-duties.js'); // #322: nghĩa vụ theo chất: moTaEn + dvtEn + canCu nguyên văn
const { tariffInfo } = require('./data-freshness');
const { vanBanQuanLyFromText, normalizeDocCode, getDocByCode } = require('./legal-docs');
const { splitPolicyText, levelOfLine } = require('./policy-levels');
const { traChinh, PHIEN_BAN } = require('./bieu-thue-2026'); // #336
const { buildLegalDocsTable } = require('./tax-mapper');

const FTA_NOTE_VI = 'Mức ưu đãi FTA chỉ áp dụng khi hàng đáp ứng quy tắc xuất xứ (ROO) và có C/O hợp lệ.';
const laDvtEnHopLe = (v) => typeof v === 'string' && v.trim() !== '' && !/^\d+$/.test(v.trim());

// Thông tư 42/2019/TT-BCT chỉ sửa đổi chế độ báo cáo định kỳ trên 38 thông tư BCT, không phải căn cứ QCVN nhập khẩu (#2957 Mục 8).
const VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO = Object.freeze(new Set(['42/2019/TT-BCT']));
const LA_MUC_IN_DUC_TIEN_NHNN_RE = /(?:07\/2023|38\/2018)\/tt-nhnn|cơ\s+s[ởỏ]\s+in,\s*đúc\s+tiền/iu;
const LUAT_CS_LOAI_BO_VAN_BAN = Object.freeze(new Set(['BORDER_RESIDENT_LIST', 'REPORTING_REGIME']));

/**
 * #328, #2824, #2792 & #2957 Mục 8: trích mảng số hiệu văn bản quản lý sạch từ cột `cs`,
 * lọc bỏ mệnh đề cư dân biên giới (BORDER_RESIDENT_LIST), mệnh đề chế độ báo cáo định kỳ (REPORTING_REGIME),
 * văn bản chế độ báo cáo trong `VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO` (42/2019/TT-BCT), và văn bản NHNN
 * khi `csInDucTienDaHa` bật. Không sửa bất kỳ trường chính sách gốc nào khác.
 */
function locVanBanQuanLyTuCs(rawCs, { csInDucTienDaHa = false } = {}) {
  const csQuanLy = splitPolicyText(rawCs || '')
    .filter((dong) => {
      const { rule } = levelOfLine(dong);
      if (LUAT_CS_LOAI_BO_VAN_BAN.has(rule)) return false;
      if (csInDucTienDaHa && LA_MUC_IN_DUC_TIEN_NHNN_RE.test(dong)) return false;
      return true;
    })
    .join('; ');
  if (!csQuanLy) return [];
  const out = [];
  const seen = new Set();
  for (const ma of vanBanQuanLyFromText(csQuanLy)) {
    const chuan = normalizeDocCode(ma) || String(ma).trim().toUpperCase();
    if (VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO.has(chuan)) continue;
    if (seen.has(chuan)) continue;
    seen.add(chuan);
    out.push(ma);
  }
  return out;
}

/**
 * #3233 S1: danh sách văn bản quản lý HIỆN HÀNH, một nguồn.
 * Cột `cs` của biểu thuế dẫn văn bản cũ và không biết văn bản đã thay; các dòng chính sách `LISTING_*`
 * dựng từ bảng danh mục hiện hành (vd 36/2026/TT-BKHCN mức chặn). Trước đây mảng chỉ lấy từ `cs` nên thiếu
 * văn bản mức chặn ở 2.146 mã và còn ghi văn bản hết hiệu lực đã có dòng báo ở 2.764 chỗ (đo 22/12).
 * Thứ tự: văn bản của dòng danh mục mức chặn, rồi văn bản còn lại của `cs`.
 * Văn bản `cs` mà sổ văn bản ghi EXPIRED và policyLines đã có dòng báo hết hiệu lực thì bỏ, không suy văn bản
 * thay thế; so khớp chuẩn hoá để tránh bí danh lệch năm.
 */
function vanBanQuanLyHienHanh(tuCs = [], policyLines = []) {
  const khoa = (c) => normalizeDocCode(c) || String(c).trim().toUpperCase();
  const out = [];
  const seen = new Set();
  const them = (ma) => {
    const k = khoa(ma);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(ma);
  };
  // Chỉ dòng danh mục mức chặn (khớp đúng 8 số, đo 22/12: 4.108 dòng, 0 dòng "có thể thuộc diện");
  // dòng NOTICE/INFO theo nhóm 4–6 số giữ ở policyLines, không đẩy vào danh sách văn bản quản lý.
  for (const l of (Array.isArray(policyLines) ? policyLines : [])) {
    if (l && l.soHieu && l.level === 'BLOCKING' && /^LISTING_/.test(String(l.rule || ''))) them(l.soHieu);
  }
  const daBaoHetHieuLuc = new Set();
  for (const l of (Array.isArray(policyLines) ? policyLines : [])) {
    if (!l || !/^CS_(VB_HET_HIEU_LUC|CAN_CU_DA_THAY)$/.test(String(l.rule || ''))) continue;
    for (const ma of vanBanQuanLyFromText(`${l.text || ''} ${l.reasonVi || ''}`)) daBaoHetHieuLuc.add(khoa(ma));
  }
  for (const ma of tuCs) {
    const doc = getDocByCode(ma);
    // Hết hiệu lực VÀ đã có dòng CS_VB_HET_HIEU_LUC / CS_CAN_CU_DA_THAY trong policyLines báo đúng văn bản đó
    // (dặn đối chiếu văn bản thay thế): bỏ khỏi danh sách, không suy văn bản thay thế (#2824).
    // Chưa có dòng nào báo thì giữ, để thông tin không mất khỏi đầu ra.
    if (doc && khoa(doc.code) === khoa(ma) && doc.status === 'EXPIRED' && daBaoHetHieuLuc.has(khoa(ma))) continue;
    them(ma);
  }
  return out;
}

/**
 * #2776: dựng đối tượng căn cứ thuế một nguồn từ `canCuChiTiet` của từng dòng (dùng chung cho tra mã 8 số và dòng con của mã 6 số).
 */
function dungCanCuThue(thue, canCuChiTiet, { row = null, now } = {}) {
  if (!thue || !Object.keys(thue).length) return null;
  const vbDong = (k) => {
    const cc = canCuChiTiet?.[k];
    return cc?.vanBan || 'Biểu thuế XNK của Tổng cục Hải quan (chưa có căn cứ từng dòng)';
  };
  const vatSrc = row && String(row.vat ?? '').trim() ? row : { vat: thue.vat, giam_vat: row?.giam_vat || '' };
  const canCuVat = thue.vat ? quyetDinhVatHienThi(vatSrc, now).canCuVat : null;
  const bvmtDetail = row?.bvmt ? bvmtDetailOf(row, ...(now !== undefined ? [{ now }] : [])) : null;
  return {
    ...(thue.tt ? { tt: { vanBan: vbDong('tt'), muc: String(thue.tt) } } : {}),
    ...(thue.mfn ? { mfn: { vanBan: vbDong('mfn'), muc: String(thue.mfn) } } : {}),
    ...(canCuVat ? { vat: canCuVat } : {}),
    ...(thue.acfta !== undefined ? { acfta: { vanBan: 'Hiệp định ACFTA (ASEAN–Trung Quốc)', muc: String(thue.acfta) } } : {}),
    ...(bvmtDetail ? { bvmt: { vanBan: bvmtDetail.legalBasisTextVi, muc: bvmtDetail.rateDisplay || String(row.bvmt) } } : {}),
  };
}

/** Mục ACFTA riêng mang cùng cờ và câu với dòng ACFTA trong danh sách hiệp định (mức chỉ áp trong lượng hạn ngạch, mức của cột đã qua). */
function theoCauFta(forOrigin, fta) {
  const dong = fta?.ftaList.find((f) => f.fta === 'acfta');
  if (forOrigin?.eligible && dong?.eligible && dong.needsReview) Object.assign(forOrigin, { needsReview: true, noteVi: dong.noteVi, ...(dong.higherThanMfn ? { higherThanMfn: true } : {}) });
}

/**
 * #2776 V10: tóm tắt đầy đủ thuế suất & mức chính sách cho từng dòng 8 số thuộc phân nhóm 6 số.
 * Giữ gọn (không lặp breadcrumb/fta.danhSach/ghiChu dài cho từng dòng) để phân nhóm lớn nhất (68 dòng) vẫn < 65 KB.
 */
function tomTatThueDongCon(row, { effOrigin, name, purpose, condition, now, choNguoiDoc }) {
  const hs = row.hs;
  const hasCond = condition !== undefined && condition !== null && String(condition).trim() !== '';
  const mapped = mapTaxRecord(row, {
    productNameVi: name,
    purposeVi: purpose,
    ...(hasCond ? { condition } : {}),
    ...(now !== undefined ? { now } : {}),
    choNguoiDoc,
  }) || {};
  let chinh = null;
  try { chinh = traChinh(hs); } catch { chinh = null; }
  let et = null;
  try { et = enrichTax(hs); } catch { et = null; }
  const vatQuyetDinh = quyetDinhVatHienThi(row, now);
  const vatInfo = vatQuyetDinh.vatReduction;
  const acftaParsed = parseAcfta(row.acfta);
  const forOrigin = acftaParsed ? acftaForOrigin(row.acfta, effOrigin, row.mfn) : null;
  let fta = null;
  try { fta = ftaChoXuatXu(hs, effOrigin, ...(now !== undefined ? [{ now }] : [])); } catch { fta = null; }
  theoCauFta(forOrigin, fta);
  const canCuFull = chinh?.thue ? dungCanCuThue(chinh.thue, et?.canCuChiTiet, { row, now }) : null;
  const canCu = canCuFull && (canCuFull.mfn || canCuFull.tt || canCuFull.bvmt)
    ? {
        ...(canCuFull.mfn ? { mfn: canCuFull.mfn.vanBan } : {}),
        ...(canCuFull.tt ? { tt: canCuFull.tt.vanBan } : {}),
        ...(canCuFull.bvmt ? { bvmt: canCuFull.bvmt.vanBan } : {}),
      }
    : null;

  return {
    hsCode: hs,
    nameVi: mapped.nameVi || row.vn || null,
    nameEn: chinh?.moTaEn || et?.moTaEn || mapped.nameEn || null,
    unitVi: mapped.unitVi || null,
    taxNkTt: mapped.taxNkTt ?? null,
    taxNkPreferential: mapped.taxNkPreferential ?? null,
    ...(mapped.mfnTemporary ? { mfnTemporary: mapped.mfnTemporary } : {}),
    ...(mapped.mfnTemporaryNote ? { mfnTemporaryNote: mapped.mfnTemporaryNote } : {}),
    ...(mapped.tariffQuota ? { tariffQuota: mapped.tariffQuota } : {}),
    taxAcfta: mapped.taxAcfta ?? null,
    acfta: acftaParsed && forOrigin
      ? {
          available: acftaParsed.available,
          ...(acftaParsed.needsReview ? { needsReview: true } : {}),
          forOrigin: {
            origin: forOrigin.origin,
            eligible: forOrigin.eligible,
            rate: forOrigin.rate,
            ...(forOrigin.higherThanMfn ? { higherThanMfn: true } : {}),
            ...(forOrigin.needsReview ? { needsReview: true } : {}),
            ...(forOrigin.needsReview && forOrigin.eligible ? { noteVi: forOrigin.noteVi } : {}),
          },
          ...(forOrigin.eligible ? { mauCO: 'E' } : {}),
        }
      : null,
    fta: fta
      ? {
          xuatXu: fta.origin,
          mfn: fta.mfn,
          totNhat: fta.totNhat
            ? {
                fta: fta.totNhat.fta,
                ...(fta.totNhat.tenVi ? { tenVi: fta.totNhat.tenVi } : {}),
                co: fta.totNhat.co,
                rate: fta.totNhat.rate,
                ...(fta.totNhat.higherThanMfn ? { higherThanMfn: true } : {}),
                ...(fta.totNhat.needsReview ? { needsReview: true } : {}),
                ...((fta.totNhat.higherThanMfn || fta.totNhat.needsReview) && fta.totNhat.noteVi ? { noteVi: fta.totNhat.noteVi } : {}),
                ...(fta.totNhat.canCu?.vanBan ? { canCu: fta.totNhat.canCu.vanBan } : {}),
              }
            : null,
        }
      : null,
    taxVat: vatQuyetDinh.taxVat,
    vatReduction: vatInfo
      ? {
          rate: vatInfo.rate,
          alternateRate: vatInfo.alternateRate,
          reduced: vatInfo.reduced,
          eligible: vatInfo.eligible,
          ...(vatInfo.validUntil ? { validUntil: vatInfo.validUntil } : {}),
          legalBasis: vatInfo.legalBasis,
        }
      : null,
    ...(mapped.taxBvmt ? { taxBvmt: mapped.taxBvmt } : {}),
    ...(mapped.bvmtDetail ? { bvmtDetail: compactBvmtDetail(mapped.bvmtDetail) } : {}),
    ...(canCu ? { canCu } : {}),
    policyLevel: mapped.policyLevel || 'NONE',
    hasActionablePolicy: Boolean(mapped.hasActionablePolicy),
    hasPolicyWarning: Boolean(mapped.hasPolicyWarning),
    policyStatus: mapped.policyStatus || null,
  };
}

// name/purpose: tên hàng + công dụng do ERP gửi (tuỳ chọn) — dùng cho cờ theo tên (policyByName) và trích mã CAS.
// condition/tinhTrang: tình trạng mới / đã qua sử dụng (#3067 mục 5).
// cas/ingredients/importPurpose/netMassKg/productCategory: tham số hóa chất cho HoaChatPolicyEngineV2026 (#1475).
function buildTaxLookup(
  hs,
  {
    origin = null,
    xuatXu = null,
    name = null,
    purpose = null,
    condition = null,
    tinhTrang = null,
    now,
    gon = false,
    cas = null,
    ingredients = null,
    importPurpose = null,
    mucDichNhap = null,
    netMassKg = null,
    khoiLuongKg = null,
    productCategory = null,
    loaiSanPham = null,
    isNewChemicalForTesting = false,
    isMixture,
    choNguoiDoc = false,
  } = {},
) {
  const effOrigin = String(origin || xuatXu || 'CN').trim().toUpperCase() || 'CN';
  const rawCondition = condition ?? tinhTrang;
  const hasCondition = rawCondition !== undefined && rawCondition !== null && String(rawCondition).trim() !== '';
  const inferredUsedFromName = !hasCondition ? suyDienTinhTrangMayQuaSuDungTuTen(name) : null;
  const rawDigits = String(hs || '').replace(/\D/g, '');
  const effConditionInput = hasCondition
    ? rawCondition
    : (inferredUsedFromName === 'used' && /^(84|85)/.test(rawDigits) ? 'used' : null);
  const effImportPurpose = importPurpose || mucDichNhap || null;
  const effNetMassKg = netMassKg ?? khoiLuongKg ?? null;
  const effProductCategory = productCategory || loaiSanPham || null;
  const chemOpts = {
    cas,
    ingredients,
    importPurpose: effImportPurpose,
    netMassKg: effNetMassKg,
    productCategory: effProductCategory,
    isNewChemicalForTesting,
    ...(typeof isMixture === 'boolean' ? { isMixture } : {}),
  };
  const result = mapTaxLookup(hs, {
    productNameVi: name,
    purposeVi: purpose,
    ...(effConditionInput !== null ? { condition: effConditionInput } : {}),
    ...(now !== undefined ? { now } : {}),
    ...chemOpts,
    choNguoiDoc,
  });
  if (!result.found) {
    // #2776 V10: khi người dùng/agent tra mã phân nhóm 6 số (vd 940521 / 9405.21) không có dòng lá 00,
    // giữ found:false (tờ khai VN bắt buộc mã 8 số) và trả ĐỦ các dòng 8 số con kèm thuế suất + mức chính sách.
    if (rawDigits.length === 6) {
      const childRows = Object.values(taxData)
        .filter((r) => r && typeof r.hs === 'string' && r.hs.startsWith(rawDigits))
        .sort((a, b) => a.hs.localeCompare(b.hs));
      if (childRows.length > 0) {
        const related = childRows.map((r) => tomTatThueDongCon(r, { effOrigin, name, purpose, choNguoiDoc, ...(effConditionInput !== null ? { condition: effConditionInput } : {}), ...(now !== undefined ? { now } : {}) }));
        const subheadingPath = duongDanNguyenVan(childRows[0].hs);
        const tariff = tariffInfo();
        const evalSubUsed = effConditionInput !== null ? danhGiaMayMocQuaSuDung(rawDigits, effConditionInput) : null;
        const subPayload = {
          found: false,
          isSubheading: true,
          subheading: rawDigits,
          origin: effOrigin,
          totalSubcodes: related.length,
          message: `Mã 6 số ${rawDigits} là phân nhóm (tờ khai hải quan Việt Nam yêu cầu mã 8 số) — gồm ${related.length} dòng 8 số kèm thuế suất dưới đây.`,
          ...(subheadingPath ? { subheadingPath } : {}),
          ...(tariff ? { tariff } : {}),
          ftaNoteVi: FTA_NOTE_VI,
          ...(evalSubUsed && evalSubUsed.inScope ? { usedMachineryPolicy: evalSubUsed } : {}),
          relatedHsCodes: related,
        };
        return gon ? mapTaxPayloadGon(subPayload) : subPayload;
      }
    }
    return gon ? mapTaxPayloadGon(result) : result;
  }

  // Dùng mã 8 số đã chuẩn hoá từ result.hsCode (để mã 6 số lá đơn như 392610→39261000 hay mã có dấu chấm 9405.21.90
  // đều nạp đủ taxData/vatReduction/acfta/fta/canCu/breadcrumb).
  const hs8 = result.hsCode || String(hs).replace(/\D/g, '');

  // #328, #2824, #2792 & #2957 Mục 8: mảng số hiệu văn bản quản lý sạch (đã khử trùng, đủ đuôi Đ-CP) để cổng OZ
  // dùng cho `tra_thu_tuc_nhap_khau` — lọc bỏ mệnh đề cư dân biên giới (BORDER_RESIDENT_LIST), chế độ báo cáo
  // định kỳ (REPORTING_REGIME), văn bản chế độ báo cáo (42/2019/TT-BCT) và, khi cờ HS_CHINH_SACH_IN_DUC_TIEN
  // đã hạ có điều kiện dòng 07/2023/TT-NHNN (CS_CO_SO_IN_DUC_TIEN), lọc bỏ văn bản NHNN khỏi vanBanQuanLy,
  // chuẩn hóa chính tả "cơ sở", cập nhật tóm tắt và bỏ thủ tục KTCL thừa (72249000), đồng thời giữ nguyên
  // toàn bộ result.policyLines, policyByHs, policyLevel và giữ nguyên toàn vẹn đầu ra khi cờ đang TẮT.
  const csInDucTienDaHa = (result.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN');
  const row = taxData[hs8] || {};
  result.vanBanQuanLy = vanBanQuanLyHienHanh(locVanBanQuanLyTuCs(row.cs || '', { csInDucTienDaHa }), [...(result.policyLines || []), ...(result[DA_TRA_LOI] || [])]);

  if (csInDucTienDaHa) {
    if (typeof result.policyByHs === 'string') {
      result.policyByHs = result.policyByHs.replace(/cơ\s+sỏ/gi, 'cơ sở');
    }
    if (result.policyLevel !== 'BLOCKING' && result.warnings && typeof result.warnings.summary === 'string' && !/nếu là hàng hóa/i.test(result.warnings.summary)) {
      result.warnings.rawSummaryBeforeGate = result.warnings.summary;
      const ghiChuCatGiam = /765\/QĐ-BCT/i.test(result.policyByHs || '')
        ? ' Có ghi chú nằm trong danh mục cắt giảm kiểm tra chuyên ngành (765/QĐ-BCT).'
        : '';
      result.warnings.summary = `Chỉ áp dụng quy định Ngân hàng Nhà nước (07/2023/TT-NHNN) khi là hàng hóa chuyên dùng phục vụ in, đúc tiền do cơ sở in, đúc tiền nhập khẩu theo chỉ định; hàng hóa thương mại thông thường không thuộc diện xin giấy phép NHNN.${ghiChuCatGiam}`;
    }
  }

  // Thủ tục kiểm tra chuyên ngành đã phân tích sẵn từ cột chính sách.
  // #494: enriched thô gắn KDTV theo cả nhóm 4 số — nếu mapTaxRecord đã soát bằng bảng TỪNG DÒNG
  // của TT 01/2024/TT-BNNPTNT và kết luận mã KHÔNG thuộc diện → bỏ thủ tục kiểm dịch ra danh sách.
  // #2792: khi CS_CO_SO_IN_DUC_TIEN đã gỡ flagsWithoutBasis (không còn yêu cầu giấy phép/kiểm tra/kiểm dịch),
  // không trả thủ tục chuyên ngành rỗng nghĩa vụ từ raw enriched (vd 72249000).
  // #494 / #2792 / #3207 / #3233 (G4): dùng chung getProceduresForHs với /api/policy-procedures
  // để đồng nhất phân giải kiểm dịch động/thực vật (#3207), lọc KDTV từng dòng, lọc CS_CO_SO_IN_DUC_TIEN
  // rỗng nghĩa vụ và điền đủ thủ tục bắt buộc cho mọi dòng policyLines mức BLOCKING.
  let procedures = getProceduresForHs(hs8, {
    mapped: result,
    choNguoiDoc,
    kdtvThuocDien: result.warnings?.kdtvSoatBang?.thuocDien ?? null,
  });

  // #3067 mục 5: áp dụng khi caller truyền tường minh `condition` / `tinhTrang`, hoặc khi tên hàng Chương 84/85
  // nêu rõ cụm "đã qua sử dụng" / "second-hand" (bỏ qua khi thiếu để giữ byte-identical mặc định).
  const effCondition = hasCondition
    ? rawCondition
    : (inferredUsedFromName === 'used' && /^(84|85)/.test(hs8) ? 'used' : null);
  if (effCondition !== null) {
    const evalUsed = danhGiaMayMocQuaSuDung(hs8, effCondition);
    result.usedMachineryPolicy = evalUsed;
    if (evalUsed.inScope && evalUsed.condition === 'used') {
      if (evalUsed.procedure && !procedures.some((p) => p.code === 'may-moc-da-qua-su-dung')) {
        procedures.push({ ...evalUsed.procedure, matchedRaw: 'QĐ 18/2019/QĐ-TTg (đã qua sử dụng)' });
      }
      const seenDoc = new Set((result.vanBanQuanLy || []).map((d) => normalizeDocCode(d) || String(d).trim().toUpperCase()));
      for (const ma of ['18/2019/QĐ-TTg', '02/2026/QĐ-TTg']) {
        const chuan = normalizeDocCode(ma) || ma;
        if (!seenDoc.has(chuan)) {
          seenDoc.add(chuan);
          result.vanBanQuanLy.push(ma);
        }
      }
      const usedNoticeText = 'Máy móc, thiết bị thuộc Chương 84/85 đã qua sử dụng phải đáp ứng điều kiện nhập khẩu theo QĐ 18/2019/QĐ-TTg (sửa đổi bởi QĐ 02/2026/QĐ-TTg, hợp nhất 14/2026/VBHN-QĐ-BKHCN): tuổi thiết bị không quá 10 năm theo quy định chung, đạt QCVN/TCVN hoặc tiêu chuẩn G7/Hàn Quốc và có chứng thư giám định.';
      const existingLines = Array.isArray(result.policyLines) ? result.policyLines : [];
      if (!existingLines.some((l) => l && l.rule === 'USED_MACHINERY_QD18')) {
        result.policyLines = sapXepPolicyLinesTheoTinhTrang([
          ...existingLines,
          {
            text: usedNoticeText,
            level: 'NOTICE',
            rule: 'USED_MACHINERY_QD18',
            soHieu: '18/2019/QĐ-TTg',
            canCu: ['18/2019/QĐ-TTg', '02/2026/QĐ-TTg', '14/2026/VBHN-QĐ-BKHCN'],
            dieuKien: 'Áp dụng khi hàng hóa là máy móc, thiết bị đã qua sử dụng',
          },
        ], [name, purpose].filter(Boolean).join(' '), { condition: effCondition, importPurpose: effImportPurpose });
      } else if (effCondition !== null && !hasCondition) {
        result.policyLines = sapXepPolicyLinesTheoTinhTrang(
          existingLines,
          [name, purpose].filter(Boolean).join(' '),
          { condition: effCondition, importPurpose: effImportPurpose },
        );
      }
      if (result.policyLevel === 'NONE' || result.policyLevel === 'INFO') {
        result.policyLevel = 'NOTICE';
      }
      if (result.policyCheckStatus === 'DA_RA_KHONG_PHAT_HIEN') {
        result.policyCheckStatus = 'CO_LUU_Y_DIEU_KIEN';
      }
    }
  }

  if (procedures.length > 0) result.policyProcedures = procedures;

  // VAT: 1.561 mã KHÔNG được giảm theo NĐ 174/2025 dù biểu thuế ghi "10/8".
  // `taxVatReduction` đã có từ trước nhưng là văn xuôi — ERP không branch được.
  // Đây là bản đọc được bằng máy: eligible true/false + mức đang áp dụng.
  const vatInfo = quyetDinhVatHienThi(row, now).vatReduction;
  if (vatInfo) result.vatReduction = vatInfo;

  // ACFTA: chuỗi "0 (-CN)" nghĩa là hàng Trung Quốc KHÔNG được 0%. Trả bản
  // đọc được bằng máy + mức áp cho nước xuất xứ người gọi hỏi (mặc định CN).
  const acfta = parseAcfta(row?.acfta);
  if (acfta) {
    const ac = { ...acfta };
    if (Array.isArray(ac.excludedCountries) && ac.excludedCountries.length === 0) delete ac.excludedCountries;
    if (
      Array.isArray(ac.segments)
      && ac.segments.length === 1
      && (!ac.segments[0].excludedCountries || ac.segments[0].excludedCountries.length === 0)
      && ac.segments[0].rate === ac.rate
    ) {
      delete ac.segments;
    }
    if (ac.needsReview === false) delete ac.needsReview;
    result.acfta = { ...ac, forOrigin: acftaForOrigin(row.acfta, effOrigin, row.mfn) };
  }

  // #251: FTA đầy đủ theo xuất xứ — 16 FTA + RCEP 6 nhóm từ biểu gốc 2026.04.05.
  // Trả danh sách FTA áp dụng + mức tốt nhất + so MFN + loại C/O + căn cứ NĐ. KHÔNG khẳng định
  // hàng đạt ROO (quy tắc xuất xứ là điều kiện riêng của từng lô).
  try {
    const fta = ftaChoXuatXu(hs8, effOrigin, ...(now !== undefined ? [{ now }] : []));
    if (fta) {
      theoCauFta(result.acfta?.forOrigin, fta);
      const tn = fta.totNhat;
      result.fta = {
        xuatXu: fta.origin,
        mfn: fta.mfn,
        totNhat: tn
          ? {
              fta: tn.fta,
              tenVi: tn.tenVi,
              co: tn.co,
              rate: tn.rate,
              ...((tn.higherThanMfn || tn.needsReview) && tn.noteVi ? { noteVi: tn.noteVi } : {}),
              canCu: tn.canCu,
              ...(tn.higherThanMfn ? { higherThanMfn: true } : {}),
              ...(tn.needsReview ? { needsReview: true } : {}),
            }
          : null,
        ghiChu: fta.ghiChu,
        danhSach: fta.ftaList
          .filter((f) => f.eligible !== false)
          .map(({ fta: k, tenVi, co, eligible, rate, canCu, higherThanMfn, needsReview, noteVi }) => ({
            fta: k,
            tenVi,
            co,
            eligible,
            rate,
            ...((higherThanMfn || needsReview) && noteVi ? { noteVi } : {}),
            canCu,
            ...(higherThanMfn ? { higherThanMfn } : {}),
            ...(needsReview ? { needsReview } : {}),
          })),
      };
    }
  } catch { /* biểu gốc khuyết → bỏ, không chặn tra thuế */ }

  // #336: dvtEn + canCu nguyên văn (vanBan + hieuLuc) từ biểu gốc (bỏ moTaEn trùng nameEn)
  try {
    const et = enrichTax(hs8);
    if (et) {
      if (laDvtEnHopLe(et.dvtEn)) result.dvtEn = et.dvtEn.trim();
      if (et.canCuChiTiet) {
        result.canCuChiTiet = et.canCuChiTiet;
        // Dòng loại trừ dẫn nghị định giảm GTGT; nghị định hết hạn thì mức 10 là theo Luật, không viện văn bản đã hết hiệu lực (Lễ tân đọc trường này trước canCu).
        const { luatGtgt, nghiDinhGiamGtgt } = VAN_BAN_THUE_GTGT;
        if (et.canCuChiTiet.vat?.vanBan?.startsWith(nghiDinhGiamGtgt.soHieu) && expiryInfo(now)?.expired) result.canCuChiTiet.vat = { vanBan: luatGtgt.soHieu };
      }
    }
  } catch { /* biểu gốc khuyết → giữ giá trị cũ */ }

  // #336: ACFTA kèm mẫu C/O + lộ trình năm hiện hành
  if (result.acfta?.forOrigin?.eligible) result.acfta.mauCO = 'E';

  // #322: nghĩa vụ quản lý theo CHẤT (tiền chất bảng I/II NĐ 113/2017) — tra khi mã HS
  // không trả giấy phép (tiền chất quản theo chất, không theo HS)
  try {
    const nc = nghiaVuChat(hs8, name || '');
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
  const nguyenVan = duongDanNguyenVan(hs8);
  const crumb = breadcrumbOf(hs8);
  if (nguyenVan && Array.isArray(nguyenVan.vi) && nguyenVan.vi.length) {
    result.breadcrumb = {
      duongDanNguyenVan: { vi: nguyenVan.vi },
      ...(crumb ? {
        ...(crumb.trail ? { trail: crumb.trail } : {}),
        ...(Array.isArray(crumb.levels) ? { levels: crumb.levels } : {}),
        isResidual: crumb.isResidual,
      } : {}),
    };
  } else {
    if (nguyenVan) {
      result.breadcrumb = { ...(result.breadcrumb || {}), duongDanNguyenVan: nguyenVan };
    }
    if (crumb) {
      result.breadcrumb = {
        ...(result.breadcrumb || {}), // giữ duongDanNguyenVan đã gắn ở trên
        trail: crumb.trail,
        levels: crumb.levels,
        isResidual: crumb.isResidual,
      };
    }
  }

  // #336: biểu thuế 2026.04.05 — nameEn đúng TỪNG DÒNG, canCu, dvtEn, phienBan, mauCO. SYNC.
  try {
    const chinh = traChinh(hs8);
    if (chinh) {
      result.phienBan = PHIEN_BAN;
      if (chinh.moTaEn) result.nameEn = chinh.moTaEn;
      if (laDvtEnHopLe(chinh.dvtEn)) result.dvtEn = chinh.dvtEn.trim();
      const canCu = dungCanCuThue(chinh.thue, result.canCuChiTiet, { row, now });
      if (canCu) result.canCu = canCu;
      if (result.acfta && result.acfta.available !== false) {
        result.acfta.mauCO = 'E';
        result.acfta.nam = (now !== undefined ? new Date(now) : new Date()).getFullYear();
      }
    }
  } catch { /* biểu gốc khượng → bỏ */ }
  if (!laDvtEnHopLe(result.dvtEn)) delete result.dvtEn;
  result.legalDocs = buildLegalDocsTable(result, { compact: false });
  if (choNguoiDoc) {
    // Cột cs ghi hai lần cùng danh mục thì hai dòng thành cùng câu: giữ dòng dẫn đủ hơn, y hệt nhau thì giữ dòng đầu.
    result.policyLines = result.policyLines?.map((l) => noiViecPhaiLam(l, hs8)).filter((l, i, ds) => !ds.some((x, j) => l.rule === 'CONTROL' && x.rule === l.rule && `${x.text},`.startsWith(`${l.text},`) && (x.text === l.text ? j < i : j !== i)));
    result.warnings = tomTatChoNguoiDoc(result);
  }

  return gon ? mapTaxPayloadGon(result) : result;
}

const CAU_TUY_HANG = 'Có chính sách chỉ áp dụng khi đúng loại hàng ghi ở từng dòng chính sách. Máy chưa đối chiếu được với món hàng này, cần chuyên viên kiểm.';
const CAU_CAN_CU_CU = 'Chưa rõ danh mục Biểu thuế dẫn cho mã này còn áp dụng không, cần chuyên viên kiểm.';
const CAU_HOA_CHAT = 'Giấy phép, giấy chứng nhận hoá chất tuỳ mã CAS, hàm lượng và mục đích nhập. Máy chưa kết luận được, cần chuyên viên kiểm.';
const KHAI_BAO_HOA_CHAT = /^(?:CHEMICAL_DECLARATION|CAS_ND26_KHAI_BAO_NSW)$/;
/** Câu tóm tắt nói đúng lý do phải có chuyên viên xem. Khai báo hoá chất áp cho mọi lô nên nói trước. Thuế phòng vệ, hạn ngạch: kể đủ mọi quyết định (dongThue). */
function cauPhaiXem(lines) {
  const l = lyDoPhaiXem(lines); const thue = dongThue(lines);
  const cau = [
    lines.some((x) => KHAI_BAO_HOA_CHAT.test(x.rule)) ? 'Phải khai báo hoá chất nhập khẩu trước khi thông quan, trừ trường hợp được miễn.' : '',
    thue.phongVe.length ? `Có thể phải nộp thuế phòng vệ thương mại (thuế chống bán phá giá, chống trợ cấp), tuỳ nước xuất xứ và nhà sản xuất: ${thue.phongVe.join('; ')}.` : '',
    thue.hanNgach.length ? `Có thể ${thue.hanNgach.join('; ')}.` : '',
    l.tuyHang ? CAU_TUY_HANG : l.canCuCu ? CAU_CAN_CU_CU : l.hoaChat ? CAU_HOA_CHAT : '',
  ].filter(Boolean);
  return /chuyên viên kiểm\.$/.test(cau.at(-1) || '') ? cau.join(' ') : [...cau, 'Cần chuyên viên kiểm.'].join(' ');
}
/** Dòng cột chính sách chỉ gọi tên danh mục thì in việc phải làm (VIEC_THEO_DANH_MUC). Chạy sau khi mức, cờ, thủ tục đã tính xong từ chữ gốc. */
function noiViecPhaiLam(l, hs) {
  const v = l.rule === 'CONTROL' && l.level === 'BLOCKING' && VIEC_THEO_DANH_MUC.find((x) => x.dong.test(l.text) && (!x.hs || x.hs.test(hs))); if (!v) return l;
  const cau = v.coThe?.test(hs) ? `Có thể: ${v.cau[0].toLowerCase()}${v.cau.slice(1)}` : v.cau; const [soHieu, ...them] = new Set(l.text.match(/\d+\/\d{4}\/TT-[A-Z]+(?:-DM\d+)?/g));
  return { ...l, [CHU_GOC]: l.text, text: `${cau} — ${[soHieu, ...them.map((x) => x.split('-').at(-1))].join(', ')}`, reasonVi: `Cột chính sách ghi: ${l.text}. Căn cứ: ${v.dieuKhoan.map((d) => `Điều ${d.dieu}${d.khoan ? ` khoản ${d.khoan}` : ''}${d.diem ? ` điểm ${d.diem}` : ''} ${d.vanBan}`).join('; ')}.` };
}
const NGHIA_VU_CUA_CO = [['requiresLicense', /giấy phép|cấm nhập/iu, 'phải có giấy phép nhập khẩu'], ['requiresInspection', /kiểm tra/iu, 'phải kiểm tra chất lượng'], ['requiresQuarantine', /kiểm dịch/iu, 'phải kiểm dịch']];
/**
 * Dòng có nói nghĩa vụ của cờ không, hỏi theo loại dòng: dòng của bảng mã theo loại tác động; dòng đã viết thành việc phải làm (thuốc, mỹ phẩm, xăng dầu) là giấy tờ nhập khẩu; khai báo hoá chất
 * không phải giấy phép, dù câu có chữ "đã có giấy phép nhập khẩu hoá chất ấy". Chỉ dòng không biết loại (chữ cột chính sách, CITES, lệnh cấm) mới đọc chữ.
 */
function dongNoiCo(l, co, re) {
  if (KHAI_BAO_HOA_CHAT.test(l.rule)) return false;
  const cua = l[CHU_GOC] ? 'requiresLicense' : LISTING_RULES[l.rule.replace(/^(?:LISTING|NAME)_/, '')]?.flag;
  return cua ? cua === co : re.test(l.text);
}
/**
 * Tóm tắt cho người đọc là chính các dòng chính sách: dòng bắt buộc trước, rồi dòng nhắc; mã chỉ có dòng tham khảo thì nói dòng ấy. Câu AI viết theo mã (đời cột chính sách cũ) thôi in:
 * nó dẫn văn bản đã bị thay, nói ngược dòng đã đối chiếu, hay nói thừa "không yêu cầu giấy phép". Mã phải có chuyên viên xem mà chưa có dòng bắt buộc thì nói lý do (cauPhaiXem).
 * Câu AI từng dẫn văn bản hoá chất đã hết hiệu lực (`staleEnrichmentDocs`) thì chỉ giữ vế nói nghĩa vụ hoá chất xác định theo đâu; cột chính sách trống (`orphanedFromTariffCs`), hay mã không có dòng nào, thì giữ cả câu.
 */
function tomTatChoNguoiDoc({ warnings: w, policyLines, policyLevel, reviewByName }) {
  const dong = policyLines || []; if (!w?.summary || !dong.length) return w;
  const phaiLam = ['BLOCKING', 'NOTICE'].flatMap((muc) => dong.filter((l) => l.level === muc));
  const cau = w.orphanedFromTariffCs ? w.summary : reviewByName && policyLevel !== 'BLOCKING' ? cauPhaiXem(dong) : [...new Set((phaiLam.length ? phaiLam : dong).map((l) => `${rutTomTat(usedBanSummary(l.text))}${l[CHU_BANG]?.tru ? ' (có loại được trừ)' : ''}`))].join('; ');
  // Cờ đang bật mà không dòng nào nói vì sao: nói "có thể", không để người đọc thấy nhãn mà không biết phải làm gì.
  const chiCo = dong.some((l) => l.rule === 'NGHIA_VU_THEO_VAN_BAN') ? [] : NGHIA_VU_CUA_CO.filter(([co, re]) => w[co] && !phaiLam.some((l) => dongNoiCo(l, co, re))).map(([, , ten]) => ten);
  const hoaChat = w.staleEnrichmentDocs && w.summary.split('hiện hành; nghĩa vụ')[1];
  const them = [chiCo.length && `Có thể ${chiCo.join(', ')}, chưa thấy dòng chính sách nào nói rõ, cần chuyên viên kiểm.`, hoaChat && `Nghĩa vụ${hoaChat}`].filter(Boolean);
  return { ...w, summary: them.length ? [cau.replace(/\.?$/, '.'), ...them].join(' ') : cau };
}
/** Cửa ra cho người đọc (`/api/tax`, bản tĩnh, gói căn cứ): câu chính sách nói luôn bảng ghi cho hàng nào. Các bước trong máy gọi `buildTaxLookup`, đọc câu gốc. */
function traThueChoNguoiDoc(hs, opts = {}) {
  const r = buildTaxLookup(hs, { ...opts, choNguoiDoc: true });
  return r.policyLines && !opts.gon ? { ...r, policyLines: inChuBang(r.policyLines) } : r; // bản gọn đã in ở mapTaxPayloadGon
}

module.exports = { buildTaxLookup, traThueChoNguoiDoc, locVanBanQuanLyTuCs, vanBanQuanLyHienHanh, VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO };
