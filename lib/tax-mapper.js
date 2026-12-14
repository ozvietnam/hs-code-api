const { getTaxRecord, normalizeHs } = require('./data');
const { classifyPolicy, listingLines, levelOfLine, thayTheToanBoVanBan } = require('./policy-levels');
const { acftaForOrigin } = require('./acfta');
const { getEnrichedForHs } = require('./enriched-data');
const { tenZhOf, tenZhChaOf } = require('./bieu-thue-zh');
const { enrichLegalCitations, getDocByCode } = require('./legal-docs');
const { getTreeMeta } = require('./tree-metadata');
const { expandMinistryCodes, getMinistriesByChapter } = require('./ministries');
const { policyBasisReview, regimeStatusForCode } = require('./policy-regime');
const { registryReview, hsListings, lookup: registryLookup } = require('./plhq-registry');
const { matchPolicyByName } = require('./policy-name-match');
const { kdtvSoatBang } = require('./kdtv-010124');
const { mfnTemporaryOf } = require('./thue-tam-thoi');
const { theoMaHs } = require('./substance-duties');
const { quyetDinhVatHienThi } = require('./vat-reduction');

/** MFN tạm thời có thời hạn (xăng dầu 2026): mfnTemporary chỉ khi đang trong khoảng hiệu lực,
 *  mfnTemporaryNote khi dòng thuộc diện nhưng hôm nay ngoài khoảng. taxNkPreferential giữ mức nền. */
function mfnTemporaryFields(record, now) {
  try {
    return mfnTemporaryOf(record.hs, { baseRate: record.mfn || null, ...(now !== undefined ? { now } : {}) }) || {};
  } catch {
    return {};
  }
}

function heuristicWarnings(csText) {
  const t = String(csText || '');
  return {
    requiresLicense: /giấy phép|giay phep/i.test(t),
    requiresInspection: /kiểm tra|kiem tra|CR\b/i.test(t),
    requiresQuarantine: /kiểm dịch|kiem dich/i.test(t),
    dualUseControl: /mật mã|mat ma|chuyên dụng|chuyen dung/i.test(t),
    ministryCodes: extractMinistries(t),
    summary: summarizePolicy(t),
  };
}

/**
 * Ô chính sách (`cs`) TRỐNG không có nghĩa là mặt hàng không chịu chính sách
 * quản lý: 3.943 dòng trống, trong đó có insulin (30033100), súng săn
 * (93033010), thuốc nổ chương 36… Trước đây API trả hasPolicyWarning=false —
 * người dùng hiểu là "không cần giấy phép". Nay trả policyStatus rõ ràng.
 */
const HIGH_RISK_CHAPTERS = new Set(['30', '36', '93']); // dược phẩm, thuốc nổ, vũ khí
let _chapterPolicyRatio = null;
function chapterPolicyRatio(ch) {
  if (!_chapterPolicyRatio) {
    const acc = {};
    for (const r of Object.values(require('./data').taxData)) {
      const c = r.hs.slice(0, 2);
      acc[c] = acc[c] || [0, 0];
      acc[c][0] += 1;
      const segs = String(r.cs || '').split(/;\s*/).map((s) => s.replace(/\*+$/, '').trim()).filter(Boolean);
      if (segs.some((seg) => levelOfLine(seg).level === 'BLOCKING')) acc[c][1] += 1;
    }
    _chapterPolicyRatio = Object.fromEntries(Object.entries(acc).map(([c, [n, p]]) => [c, p / n]));
  }
  return _chapterPolicyRatio[ch] ?? 0;
}

function policyCheckStatusOf(hasPolicy, policy) {
  if (policy?.policyLevel === 'BLOCKING') return 'DA_CO_CHINH_SACH_BAT_BUOC';
  if (hasPolicy || (policy?.policyLines || []).length > 0) return 'CO_LUU_Y_DIEU_KIEN';
  return 'DA_RA_KHONG_PHAT_HIEN';
}

function policyStatusOf(record, policy) {
  const hasPolicy = Boolean(String(record.cs || '').trim());
  const policyCheckStatus = policyCheckStatusOf(hasPolicy, policy);
  if (hasPolicy) return { policyStatus: 'RECORDED', policyCheckStatus };
  if (policy?.policyLevel === 'BLOCKING') {
    return {
      policyStatus: 'NOT_RECORDED',
      policyCheckStatus,
      policyNoteVi:
        'Cột chính sách trên biểu thuế đang để trống, nhưng sổ pháp lý hải quan đã ghi nhận chính sách quản lý bắt buộc cho mã này tại policyLines — bắt buộc kiểm tra giấy phép/kiểm tra chuyên ngành theo policyLines và hsListings.',
      policyNoteSeverity: 'warning',
    };
  }
  if (policy?.hasActionablePolicy === true) {
    return {
      policyStatus: 'NOT_RECORDED',
      policyCheckStatus,
      policyNoteVi:
        'Cột chính sách trên biểu thuế đang để trống, nhưng hệ thống phát hiện cảnh báo khớp theo tên hàng tại policyLines/policyByName — chuyên viên cần kiểm tra điều kiện áp dụng giấy phép/kiểm tra chuyên ngành trước khi thông quan.',
      policyNoteSeverity: 'warning',
    };
  }
  const ch = record.hs.slice(0, 2);
  const ratio = chapterPolicyRatio(ch);
  const risky = HIGH_RISK_CHAPTERS.has(ch) || ratio >= 0.5;
  return {
    policyStatus: 'NOT_RECORDED',
    policyCheckStatus,
    policyNoteVi:
      'Dữ liệu CHƯA ghi nhận chính sách quản lý cho mã này — không có nghĩa là không có. ' +
      (risky
        ? `${Math.round(ratio * 100)}% mã cùng chương ${ch} có chính sách quản lý chuyên ngành; bắt buộc kiểm tra giấy phép/kiểm tra chuyên ngành trước khi nhập.`
        : 'Kiểm tra văn bản quản lý chuyên ngành nếu hàng có tính chất đặc thù.'),
    policyNoteSeverity: risky ? 'warning' : 'info',
  };
}

/**
 * Chương 98: mỗi dòng có "mã hàng tương ứng tại Mục I" (trường `ma_tuong_ung`,
 * xem scripts/fix-chapter98-mapped.mjs). VAT, chính sách, tên tiếng Anh theo
 * mã tương ứng — trả kèm để người khai đối chiếu, KHÔNG tự điền vào ô thuế.
 */
function mappedHsOf(record, now) {
  const raw = String(record.ma_tuong_ung || '').trim();
  if (!raw) return null;
  const noteVi = 'Mã chương 98 — VAT, chính sách quản lý và tên tiếng Anh theo mã hàng tương ứng tại Mục I Phụ lục II.';
  if (/^\d{8}$/.test(raw)) {
    const m = getTaxRecord(raw);
    return {
      hsCode: raw,
      nameVi: m?.vn || null,
      nameEn: m?.en || null,
      nameZh: tenZhOf(raw) || null,
      unitVi: m?.dvt || null,
      taxVat: m ? quyetDinhVatHienThi(m, now).taxVat : null,
      policyByHs: m?.cs || null,
      noteVi,
    };
  }
  if (/^\d{4}$/.test(raw)) return { heading: raw, noteVi };
  return { noteVi: raw };
}

/**
 * 31 dòng (đường, muối, trứng, lá thuốc…) ghi thuế trong/ngoài hạn ngạch gộp
 * một chuỗi: mfn "25 (NHN: 80)" — 25% trong hạn ngạch, 80% ngoài hạn ngạch
 * (NHN). Tách ra để ERP không đọc nhầm số đầu.
 */
function quotaOf(record) {
  const re = /^\s*(\d+(?:\.\d+)?)\s*\(\s*NHN\s*:\s*(\d+(?:\.\d+)?)\s*\)\s*$/i;
  const m = String(record.mfn || '').match(re);
  if (!m) return null;
  const t = String(record.tt || '').match(re);
  return {
    mfnInQuota: Number(m[1]),
    mfnOutQuota: Number(m[2]),
    ...(t ? { ttInQuota: Number(t[1]), ttOutQuota: Number(t[2]) } : {}),
    noteVi: `Mặt hàng áp dụng hạn ngạch thuế quan: ${m[1]}% trong hạn ngạch, ${m[2]}% ngoài hạn ngạch (NHN). Chỉ hưởng mức trong hạn ngạch khi có phân giao hạn ngạch.`,
  };
}

/**
 * mapTaxRecord(record, { productNameVi, purposeVi, now }) — tên hàng / công dụng (ERP gửi, tuỳ chọn) chỉ dùng cho
 * cờ theo tên; thiếu thì vẫn khớp bằng tên dòng biểu thuế (record.vn). `now` (tuỳ chọn) neo thời điểm tính MFN tạm thời.
 */
function mapTaxRecord(record, { productNameVi = null, purposeVi = null, now } = {}) {
  if (!record) return null;

  const hasPolicy = Boolean(record.cs && String(record.cs).trim());
  const enrichedRow = getEnrichedForHs(record.hs);
  const enrichedWarnings = enrichedRow && enrichedRow.warnings && typeof enrichedRow.warnings === 'object'
    ? enrichedRow.warnings
    : null;
  const isOrphanedEnrichment = Boolean(!hasPolicy && enrichedWarnings?.rawText && String(enrichedWarnings.rawText).trim());
  const citationSourceText = hasPolicy
    ? String(record.cs)
    : (isOrphanedEnrichment ? String(enrichedWarnings.rawText) : '');
  const hasCitationSource = Boolean(citationSourceText.trim());

  let warnings = null;
  if (enrichedWarnings) {
    warnings = {
      ...enrichedWarnings,
      enrichmentSource: 'gemini',
      enrichedAt: enrichedRow.enrichedAt || null,
      enrichModel: enrichedRow.enrichModel || null,
    };
    if (isOrphanedEnrichment) {
      warnings.orphanedFromTariffCs = true;
      warnings.enrichmentStatus = 'AI_CHUA_KIEM_COT_CS_TRONG';
    }
    // Gắn link tra cứu từ index văn bản pháp luật (data/legal-docs.json)
    if (Array.isArray(warnings.legalDocs)) {
      warnings.legalDocs = warnings.legalDocs.map((d) => {
        const indexed = d.code ? getDocByCode(d.code) : null;
        const regime = d.code ? regimeStatusForCode(d.code, { csText: citationSourceText || record.cs }) : null;
        const regDoc = d.code ? registryLookup(d.code) : null;
        const replaced = thayTheToanBoVanBan(regDoc);
        return {
          ...d,
          url: indexed?.url || `https://vbpl.vn/TW/Pages/vbpq-timkiem.aspx?Keyword=${encodeURIComponent(d.code || '')}`,
          citedInHsCount: indexed?.citedInHsCount,
          ...(regime ? { regime2026: regime } : {}),
          ...(regDoc?.tinhTrang ? { registryStatus: regDoc.tinhTrang } : {}),
          ...(regDoc?.hetHieuLucTu ? { expiredFrom: regDoc.hetHieuLucTu } : {}),
          ...(replaced?.length ? { replacedBy: replaced } : {}),
        };
      });
    }
  } else if (hasPolicy) {
    warnings = {
      ...heuristicWarnings(record.cs),
      enrichmentSource: 'heuristic',
    };
  }

  // Khung KTCN 2026 (lib/policy-regime): đánh dấu trích dẫn đã bị thay, không đổi nội dung `cs`.
  const legalCitations = (hasCitationSource ? enrichLegalCitations(citationSourceText) : []).map((c) => {
    const regime = regimeStatusForCode(c.code, { csText: citationSourceText });
    const regDoc = c.code ? registryLookup(c.code) : null;
    const replaced = thayTheToanBoVanBan(regDoc);
    return {
      ...c,
      ...(regime ? { regime2026: regime } : {}),
      ...(regDoc?.tinhTrang ? { registryStatus: regDoc.tinhTrang } : {}),
      ...(regDoc?.hetHieuLucTu ? { expiredFrom: regDoc.hetHieuLucTu } : {}),
      ...(replaced?.length ? { replacedBy: replaced } : {}),
    };
  });
  // Hiệu lực từng văn bản được dẫn, theo sổ đăng ký cộng đồng oz-wiki-plhq — tính một lần, dùng hai nơi.
  const legalBasis = hasCitationSource ? registryReview(citationSourceText) : null;
  const basisReview = hasCitationSource ? policyBasisReview(citationSourceText, { registry: legalBasis }) : null;
  // Danh mục (phụ lục có mã HS) trong sổ cộng đồng chứa mã này — độc lập với cột cs của biểu thuế.
  const listings = hsListings(record.hs);
  // Bảng danh mục đang áp dụng bật cờ thủ tục (hợp quy/KTCL/ATTP → kiểm tra; kiểm dịch; giấy phép).
  // Cột cs của biểu thuế chưa dẫn văn bản 2026 nào → không có bước này thì cờ không bao giờ bật.
  const hangText = [productNameVi, purposeVi].filter(Boolean).join(' ');
  const listingFlags = listingLines(listings, { hangText }).filter((l) => l.flag);
  if (listingFlags.length) {
    warnings = {
      requiresLicense: false, requiresInspection: false, requiresQuarantine: false, dualUseControl: false,
      ...(warnings || {}),
      listingDerived: [...new Set(listingFlags.map((l) => l.rule))],
    };
    for (const l of listingFlags) warnings[l.flag] = true;
    if (listingFlags.some((l) => l.level === 'BLOCKING') && (!warnings.severity || warnings.severity === 'LOW')) {
      warnings.severity = 'HIGH';
    }
    if (!warnings.summary || /cư dân biên giới|không áp dụng cơ chế kiểm soát/i.test(warnings.summary)) {
      warnings.summary = listingFlags.map((l) => l.text).join('; ');
    }
  }
  const expiredCitations = (legalBasis?.citations || []).filter((c) => c.found && c.tinhTrang === 'HET_HIEU_LUC');
  const expiredDocCodes = [...new Set(expiredCitations.map((c) => c.soHieu).filter(Boolean))];
  const expiredDates = [...new Set(expiredCitations.map((c) => c.hetHieuLucTu).filter(Boolean))];
  const replacedByCodes = [
    ...new Set(
      expiredCitations.flatMap((c) => thayTheToanBoVanBan(c)),
    ),
  ];
  // #2914 Mục 5: làm giàu Gemini cũ còn giữ trích dẫn hết hiệu lực (vd 82/2022/NĐ-CP, 113/2017/NĐ-CP) trong khi cột cs hiện hành đã bỏ.
  const staleDocMap = new Map();
  if (hasPolicy && Array.isArray(warnings?.legalDocs)) {
    for (const d of warnings.legalDocs) {
      if (!d || !d.code || d.registryStatus !== 'HET_HIEU_LUC' || String(record.cs || '').includes(d.code)) continue;
      if (!staleDocMap.has(d.code)) {
        staleDocMap.set(d.code, {
          code: d.code,
          expiredFrom: d.expiredFrom || null,
          replacedBy: Array.isArray(d.replacedBy) ? [...new Set(d.replacedBy)] : [],
        });
      }
    }
  }
  const staleEnrichedDocs = [...staleDocMap.values()];
  if (warnings && staleEnrichedDocs.length > 0) {
    const staleCodes = staleEnrichedDocs.map((d) => d.code);
    const staleDates = [...new Set(staleEnrichedDocs.map((d) => d.expiredFrom).filter(Boolean))];
    const staleReplaced = [...new Set(staleEnrichedDocs.flatMap((d) => d.replacedBy || []))];
    if (warnings.summary) warnings.rawSummaryBeforeGate = warnings.summary;
    if (warnings.rawText) warnings.rawTextBeforeGate = warnings.rawText;
    warnings.staleEnrichmentDocs = staleEnrichedDocs;
    const rawParts = String(warnings.rawText || '')
      .split(/;\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanRawParts = [...new Set(rawParts.filter((seg) => !staleCodes.some((code) => seg.includes(code))))];
    warnings.rawText = cleanRawParts.length ? cleanRawParts.join('; ') : String(record.cs || '').trim();
    if (Array.isArray(warnings.licenseTypes) && staleCodes.some((c) => /82\/2022/.test(c)) && !/hạn\s*chế\s*sx/i.test(String(record.cs || ''))) {
      warnings.licenseTypes = warnings.licenseTypes.filter((t) => !/^hạn\s*chế\s*sxkd$/i.test(String(t || '').trim()));
    }
    const laHoaChatHet = staleCodes.some((c) => /(?:82\/2022|113\/2017)\/N[ĐD]-CP/i.test(c));
    const stalePhrase = `${staleCodes.join(', ')}${staleDates.length ? ` từ ${staleDates.join(', ')}` : ''}${staleReplaced.length ? `, thay bởi ${staleReplaced.join(', ')}` : ''}`;
    const duoiHoaChat = laHoaChatHet && staleReplaced.length
      ? `; nghĩa vụ hóa chất (nếu có) xác định theo tên chất, mã CAS và nồng độ theo ${staleReplaced.join(', ')}`
      : (staleReplaced.length ? `; đối chiếu văn bản thay thế ${staleReplaced.join(', ')}` : '');
    const staleNote = `Ghi chú làm giàu cũ từng dẫn văn bản đã hết hiệu lực (${stalePhrase}) — không còn trong cột chính sách hiện hành${duoiHoaChat}.`;

    const activeSummaryParts = [...new Set([
      ...listingFlags.map((l) => l.text),
      ...(listingFlags.length === 0
        ? String(record.cs || '')
            .split(/;\s*/)
            .map((s) => s.replace(/\*+$/, '').trim())
            .filter(Boolean)
            .filter((seg) => !expiredDocCodes.some((code) => seg.includes(code)))
            .filter((seg) => levelOfLine(seg).level !== 'INFO')
        : []),
    ])];
    warnings.summary = activeSummaryParts.length
      ? `${activeSummaryParts.join('; ')}. ${staleNote}`
      : staleNote;
  }
  if (
    warnings
    && isOrphanedEnrichment
    && legalBasis?.counts?.total > 0
    && legalBasis.counts.expired === legalBasis.counts.total
  ) {
    if (warnings.summary) warnings.rawSummaryBeforeGate = warnings.summary;
    const expiredPhrase = `${expiredDocCodes.join(', ')}${expiredDates.length ? ` từ ${expiredDates.join(', ')}` : ''}${replacedByCodes.length ? `, thay thế bởi ${replacedByCodes.join(', ')}` : ''}`;
    const orphanSummary = `Cột chính sách trên biểu thuế đang trống; ghi chú làm giàu cũ dẫn văn bản đã hết hiệu lực (${expiredPhrase}). Nghĩa vụ hóa chất phải xác định theo tên chất cụ thể, mã CAS và nồng độ, không kết luận chỉ từ mã HS 8 số.`;
    warnings.summary = listingFlags.length
      ? `${listingFlags.map((l) => l.text).join('; ')}. ${orphanSummary}`
      : orphanSummary;
  }
  if (warnings && legalCitations.length) {
    warnings.legalCitations = legalCitations;
  }
  if (warnings && warnings.ministryCodes) {
    warnings.ministries = expandMinistryCodes(warnings.ministryCodes);
    delete warnings.ministryCodes;
  } else if (warnings && Array.isArray(warnings.ministries) && warnings.ministries.every((x) => typeof x === 'string')) {
    warnings.ministries = expandMinistryCodes(warnings.ministries);
  }

  // #494: cột cs dẫn TT 01/2024/TT-BNNPTNT cho diện kiểm dịch theo cả nhóm 4 số, nhưng bảng
  // của chính văn bản đó liệt kê TỪNG DÒNG (vd 2008.30 không có trong Mục 9 — nhóm chế biến sâu
  // bị loại khi TT 01/2024 thay TT 11/2021) → tắt cờ KDTV sai chiều, kèm dẫn chứng đối chiếu.
  const kdtvSua = kdtvSoatBang(record.hs, record.cs);
  if (kdtvSua && warnings?.requiresQuarantine) {
    warnings = { ...warnings, requiresQuarantine: false, kdtvSoatBang: kdtvSua };
  }

  // Cờ do AI (Gemini) bóc chưa ai soát: không có dòng căn cứ nào ở mức BẮT BUỘC → gỡ cờ, ghi lại để NV
  // biết (review 05/10/2026: 198 mã, vd than chì 25041000 bị "phải kiểm tra" vì tiêu chuẩn XUẤT khẩu).
  // Cờ theo tên (CEO 08/10/2026): văn bản không có bảng mã (05/2022/TT-BYT "Kính mắt…") hoặc dòng không mã
  // trong sổ cộng đồng → khớp cụm từ vào tên dòng biểu thuế + tên hàng + công dụng, mức "NV kiểm".
  // Khử trùng văn bản đã có dòng khớp đúng 8 số (HS8) trong bảng danh mục đang hiệu lực để không sinh dòng đôi
  // cùng soHieu, đồng thời không làm tụt reviewByName / hasActionablePolicy khi listings chỉ khớp tiền tố HS4/HS6.
  const activeListingDocs = new Set(
    listings
      .filter((l) => l && l.active !== false && l.match?.level === 'HS8' && l.soHieu)
      .map((l) => String(l.soHieu).trim().toUpperCase()),
  );
  const nameMatches = matchPolicyByName({ hs: record.hs, tariffNameVi: record.vn, productNameVi, purposeVi })
    .filter((m) => !activeListingDocs.has(String(m.soHieu || '').trim().toUpperCase()));
  const policy = classifyPolicy(record.cs, null, listings, nameMatches, { kdtv: kdtvSua, hangText, hs: record.hs });
  // Gỡ cờ AI chỉ dựa vào mức BẮT BUỘC thật (bảng danh mục / cột cs) — cờ theo tên là "NV kiểm", không
  // đủ căn cứ để giữ cờ AI bóc.
  const blocking = policy.policyLevel === 'BLOCKING';
  const FLAG_KEYS = ['requiresLicense', 'requiresInspection', 'requiresQuarantine', 'dualUseControl'];
  if (warnings && !blocking && FLAG_KEYS.some((k) => warnings[k])) {
    warnings = { ...warnings, flagsWithoutBasis: FLAG_KEYS.filter((k) => warnings[k]) };
    for (const k of FLAG_KEYS) warnings[k] = false;
  }
  if (warnings?.flagsWithoutBasis && !blocking && policy.policyLevel === 'NONE') policy.policyLevel = 'INFO';
  if (warnings && !blocking && warnings.severity && warnings.severity !== 'LOW') {
    warnings = { ...warnings, rawSeverityBeforeGate: warnings.severity, severity: 'LOW' };
  }

  const tree = getTreeMeta(record.hs);
  const chapter = record.hs.slice(0, 2);
  const precursorList = theoMaHs(record.hs);
  const isChemicalScope = ['28', '29', '38'].includes(chapter)
    || precursorList.length > 0
    || (!hasPolicy && /(?:113\/2017|82\/2022|26\/2026)\/N[ĐD]-CP/i.test(warnings?.rawText || ''));
  let nghiaVuHoaChat = null;
  if (isChemicalScope) {
    const expiredDate = expiredDates.length ? expiredDates.join(', ') : null;
    if (precursorList.length > 0 && !hasPolicy && !policy.hasActionablePolicy) {
      nghiaVuHoaChat = {
        trangThai: 'CO_TIEN_CHAT_THAM_CHIEU_THEO_CHAT',
        canCuHienHanh: ['26/2026/NĐ-CP'],
        soChatThamChieu: precursorList.length,
        ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
        ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
        ghiChuVi: 'Biểu thuế để trống cột chính sách theo mã HS nhưng mã thuộc danh sách tiền chất tham chiếu theo chất (substance-duties); cần kiểm tra tên chất, mã CAS và ngưỡng miễn giảm theo Nghị định 26/2026/NĐ-CP (thay thế NĐ 113/2017/NĐ-CP và NĐ 82/2022/NĐ-CP hết hiệu lực từ 17/01/2026).',
      };
    } else if (hasPolicy || policy.hasActionablePolicy) {
      nghiaVuHoaChat = {
        trangThai: 'CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS',
        canCuHienHanh: ['26/2026/NĐ-CP'],
        ...(precursorList.length ? { soChatThamChieu: precursorList.length } : {}),
        ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
        ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
        ghiChuVi: 'Đã có dòng chính sách ghi nhận theo mã HS (xem policyLines); đối với hóa chất vẫn cần đối chiếu thêm tên chất, mã CAS và nồng độ theo Nghị định 26/2026/NĐ-CP nếu áp dụng.',
      };
    } else {
      nghiaVuHoaChat = {
        trangThai: 'CHUA_RO_THEO_MA_HS_CAN_TRA_THEO_CHAT_CAS',
        canCuHienHanh: ['26/2026/NĐ-CP'],
        ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
        ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
        ghiChuVi: 'Biểu thuế để trống cột chính sách theo mã HS; nghĩa vụ khai báo hoặc giấy phép hóa chất phụ thuộc tên chất, mã CAS và nồng độ theo Nghị định 26/2026/NĐ-CP (thay thế NĐ 113/2017/NĐ-CP và NĐ 82/2022/NĐ-CP hết hiệu lực từ 17/01/2026), không kết luận có hoặc không chỉ từ mã HS 8 số.',
      };
    }
  }
  const ministries = warnings?.ministries?.length
    ? warnings.ministries
    : getMinistriesByChapter(chapter).map((m) => ({
        code: m.code,
        fullNameVi: m.fullNameVi,
        domain: m.domain || [],
      }));
  // Cơ quan BAN HÀNH văn bản đã khớp (bảng danh mục đang áp dụng / cờ theo tên) phải có mặt — theo chương
  // thì 9004 chỉ ra BKHCN, còn kính thuốc khớp 19/2024/TT-BYT lại là việc của Bộ Y tế. Lấy từ sổ cộng đồng
  // (co_quan), không có thì rút từ đuôi số hiệu (…-BYT). Không bỏ cơ quan theo chương — chỉ cộng thêm.
  const docCodes = new Set();
  for (const l of listings) if (l.active !== false) docCodes.add(l.coQuan || registryLookup(l.soHieu)?.coQuan || (l.soHieu.match(/-([A-ZĐ]+)$/) || [])[1]);
  for (const m of nameMatches) docCodes.add(m.coQuan || registryLookup(m.soHieu)?.coQuan || (m.soHieu.match(/-([A-ZĐ]+)$/) || [])[1]);
  const have = new Set(ministries.map((m) => m.code));
  for (const m of expandMinistryCodes([...docCodes].filter((c) => c && !have.has(c)))) {
    ministries.push({ code: m.code, fullNameVi: m.fullNameVi, domain: m.domain || [], fromPolicyDoc: true });
  }

  const csPartsRaw = hasPolicy
    ? [...new Set(String(record.cs).split(/;\s*/).map((s) => s.trim()).filter(Boolean))]
    : [];
  const csHienHanh = hasPolicy && (expiredCitations.length > 0 || csPartsRaw.length < String(record.cs).split(/;\s*/).filter(Boolean).length)
    ? csPartsRaw
        .map((seg) => {
          const hit = expiredCitations.find((c) => c.soHieu && seg.includes(c.soHieu));
          if (!hit) return seg;
          const thay = thayTheToanBoVanBan(hit);
          return `${seg} [hết hiệu lực${hit.hetHieuLucTu ? ` từ ${hit.hetHieuLucTu}` : ''}${thay.length ? `, thay bởi ${thay.join(', ')}` : ''}]`;
        })
        .join('; ')
    : null;

  return {
    hsCode: record.hs,
    indentationLevel: tree.indentationLevel,
    parentSubheadingCode: tree.parentSubheadingCode,
    siblingHsCodes: tree.siblingHsCodes,
    treeLevel: tree.level,
    // Cây theo chữ số (#236): cha thật (có thể là tiêu đề bị lược → parentSuyRa), anh em là nhóm con, đường từ phần.
    parentCode: tree.parentCode ?? null,
    parentSuyRa: Boolean(tree.parentSuyRa),
    siblingGroupCodes: tree.siblingGroupCodes || [],
    treePath: tree.treePath || [],
    nameVi: record.vn || null,
    nameEn: enrichedRow?.nameEn || record.en || null,
    // Tên tiếng Trung cấp 6 số theo 税则 2026 (PR #356): VN và TQ chia 8 số khác
    // nhau nên luôn nối theo 6 số đầu; null = ấn bản TQ không có dòng tương ứng.
    nameZh: tenZhOf(record.hs) || null,
    nameZhCha: tenZhChaOf(record.hs) || null,
    discriminatingFeatures: enrichedRow?.discriminatingFeatures || null,
    unitVi: record.dvt || null,
    taxNkTt: record.tt || null,
    taxNkPreferential: record.mfn || null,
    ...mfnTemporaryFields(record, now),
    taxAcfta: record.acfta || null,
    taxAcftaChina: acftaForOrigin(record.acfta, 'CN', record.mfn),
    taxVat: quyetDinhVatHienThi(record, now).taxVat,
    taxBvmt: record.bvmt || null,
    taxVatReduction: record.giam_vat || null,
    policyByHs: record.cs || null,
    ...(csHienHanh ? { policyByHsHienHanh: csHienHanh } : {}),
    hasPolicyWarning: hasPolicy,
    // Mức từng dòng chính sách (CEO 05/10/2026) — bên dùng bật cờ theo hasActionablePolicy,
    // KHÔNG theo việc cột cs có chữ (dòng cư dân biên giới trích ở ~1.700 mã là INFO).
    ...policy,
    ...policyStatusOf(record, policy),
    ...(basisReview ? { policyBasisReview: basisReview } : {}),
    ...(legalBasis ? { legalBasisRegistry: legalBasis } : {}),
    ...(nghiaVuHoaChat ? { nghiaVuHoaChatTheoMa: nghiaVuHoaChat } : {}),
    ...(listings.length ? { hsListings: listings } : {}),
    ...(nameMatches.length ? { policyByName: nameMatches } : {}),
    warnings,
    ministries,
    ...(record.ma_tuong_ung !== undefined ? { mappedHs: mappedHsOf(record, now) } : {}),
    ...(quotaOf(record) ? { tariffQuota: quotaOf(record) } : {}),
  };
}

function mapTaxLookup(hs, opts = {}) {
  const code = normalizeHs(hs);
  const record = getTaxRecord(code);
  if (record) {
    return { found: true, ...mapTaxRecord(record, opts) };
  }

  const prefix6 = code.slice(0, 6);
  const related = Object.values(require('./data').taxData)
    .filter((x) => x.hs.startsWith(prefix6))
    .slice(0, 5)
    .map((x) => ({ hsCode: x.hs, nameVi: x.vn }));

  return {
    found: false,
    message: `Không tìm thấy mã ${code}`,
    relatedHsCodes: related,
  };
}

function mapSearchResult(item, full, { now } = {}) {
  return {
    hsCode: item.hs,
    nameVi: item.vn,
    nameZh: item.zh || null,
    taxNkPreferential: full.mfn || null,
    ...mfnTemporaryFields({ hs: item.hs, mfn: full.mfn }, now),
    taxAcfta: full.acfta || null,
    taxAcftaChina: acftaForOrigin(full.acfta, 'CN', full.mfn),
    taxVat: quyetDinhVatHienThi(full, now).taxVat,
    hasPolicyWarning: item.cs === '1',
  };
}

function extractMinistries(text) {
  const known = ['BNNPTNT', 'BYT', 'BCT', 'BKHCN', 'BTNMT', 'BCA', 'BQP', 'BTTTT', 'BLDTBXH'];
  return known.filter((code) => text.includes(code));
}

function summarizePolicy(text) {
  const parts = [];
  if (/giấy phép|giay phep/i.test(text)) parts.push('Cần giấy phép NK');
  if (/kiểm dịch|kiem dich/i.test(text)) parts.push('Cần kiểm dịch');
  if (/kiểm tra|kiem tra/i.test(text)) parts.push('Cần kiểm tra chất lượng');
  if (/mật mã|mat ma/i.test(text)) parts.push('Thuộc diện kiểm soát mật mã');
  return parts.length > 0 ? parts.join('; ') : text.slice(0, 180);
}

module.exports = {
  mapTaxRecord,
  mapTaxLookup,
  mapSearchResult,
};
