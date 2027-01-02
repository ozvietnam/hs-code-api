const { getTaxRecord, normalizeHs } = require('./data');
const { classifyPolicy, caMaLaLoaiCites, laDongChuaKetLuan, thongTinCayBieu, giuDongHetHan, listingLines, levelOfLine, nameLines, loaiGiayPhepCuaDong, inChuBang, CHU_BANG, TU_CS, DA_TRA_LOI, suaLoiGoCs, thayTheToanBoVanBan } = require('./policy-levels');
const { acftaForOrigin } = require('./acfta');
const { getEnrichedForHs } = require('./enriched-data');
const { cleanTenZhOf, tenZhChaOf, rawTenZhOf, laTenZhCut } = require('./bieu-thue-zh');
const { trichDanHoaChat } = require('./legal-basis');
const { enrichLegalCitations, getDocByCode, normalizeDocCode, vanBanQuanLyFromText } = require('./legal-docs');
const { getTreeMeta } = require('./tree-metadata');
const { expandMinistryCodes, getMinistriesByChapter } = require('./ministries');
const { policyBasisReview, regimeStatusForCode } = require('./policy-regime');
const { registryReview, hsListings, lookup: registryLookup, trichSoHieu } = require('./plhq-registry');
const { matchPolicyByName } = require('./policy-name-match');
const { kdtvSoatBang } = require('./kdtv-010124');
const { mfnTemporaryOf, ngayVN } = require('./thue-tam-thoi');
const { theoMaHs } = require('./substance-duties');
const { quyetDinhVatHienThi } = require('./vat-reduction');
const { bvmtDetailOf, compactBvmtDetail } = require('./thue-bvmt');
const { danhGiaChinhSachHoaChat } = require('./hoa-chat-nd24');
const { chatTheoTenDong, matchHoaChatTheoTenDong, doiChieuHoChat, dongNgoaiTru, boDongHoaChatBang, HOA_CHAT_BANG } = require('./hoa-chat-ten-dong');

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
    const chan = (policy?.policyLines || []).filter((l) => l.level === 'BLOCKING');
    const hasListingBlocking = chan.some((l) => l.source === 'oz-wiki-plhq');
    const chiCamNhap = chan.length > 0 && chan.every((l) => l.rule === 'LISTING_CAM_NHAP_KHAU');
    return {
      policyStatus: 'NOT_RECORDED',
      policyCheckStatus,
      policyNoteVi: chiCamNhap
        ? 'Cột chính sách trên biểu thuế đang để trống, nhưng hệ thống đã ghi nhận lệnh cấm nhập khẩu cho mã này tại policyLines — phải xác định hàng có thuộc diện cấm hay không trước khi nhập.'
        : hasListingBlocking
        ? 'Cột chính sách trên biểu thuế đang để trống, nhưng sổ pháp lý hải quan đã ghi nhận chính sách quản lý bắt buộc cho mã này tại policyLines — bắt buộc kiểm tra giấy phép/kiểm tra chuyên ngành theo policyLines và hsListings.'
        : 'Cột chính sách trên biểu thuế đang để trống, nhưng hệ thống đã ghi nhận nghĩa vụ quản lý bắt buộc tại policyLines và nghiaVuHoaChat — bắt buộc kiểm tra giấy chứng nhận/giấy phép trước khi thông quan.',
      policyNoteSeverity: 'warning',
    };
  }
  if (policy?.hasActionablePolicy === true) {
    return {
      policyStatus: 'NOT_RECORDED',
      policyCheckStatus,
      policyNoteVi: !policy.reviewByName && policy.policyLines.every((l) => l.level === 'INFO' || l.rule === 'CHEMICAL_DECLARATION')
        ? 'Cột chính sách trên biểu thuế đang để trống, nhưng hoá chất Chương 28, 29 phải khai báo nhập khẩu trước khi thông quan (xem policyLines); có phải xin giấy phép hay không thì xác định theo tên chất, mã CAS và nồng độ.'
        : 'Cột chính sách trên biểu thuế đang để trống, nhưng policyLines có dòng chỉ áp dụng tuỳ tên và tính chất của hàng — chuyên viên cần kiểm tra điều kiện áp dụng giấy phép/kiểm tra chuyên ngành trước khi thông quan.',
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
      nameZh: cleanTenZhOf(raw) || null,
      unitVi: m?.dvt || null,
      taxVat: m ? quyetDinhVatHienThi(m, now).taxVat : null,
      policyByHs: suaLoiGoCs(m?.cs) || null,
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

/** Chỉ nói AI hay người làm giàu dòng này. Tên mô hình nằm ở data/tax-enriched.json, không gửi ra ngoài (#3233). */
function deriveEnrichmentSource(enrichModel) {
  if (!String(enrichModel || '').trim()) return null;
  return /manual-verify/i.test(enrichModel) ? 'manual' : 'ai';
}

function normDieuKienKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function compactHsListings(listings) {
  const groups = new Map();
  for (const l of Array.isArray(listings) ? listings : []) {
    if (!l || (l.active === false && l.tinhTrang !== 'CHUA_CO_HIEU_LUC')) continue;
    const dk = l.dieuKien ? String(l.dieuKien).replace(/\s+/g, ' ').trim() : '';
    const normDk = normDieuKienKey(dk);
    const gKey = `${l.soHieu || ''}|${l.active === false ? '0' : '1'}|${l.match?.level || ''}|${l.match?.code || ''}|${l.phuLuc || ''}|${l.nhom || ''}|${l.loaiTacDong || ''}|${l.mucRuiRo || ''}|${l.flag || ''}|${normDk}|${l.table?.verified === false ? '0' : '1'}`;
    let entry = groups.get(gKey);
    const rawMoTa = String(l.moTa || '').replace(/\s+/g, ' ').trim();
    if (!entry) {
      entry = {
        soHieu: l.soHieu,
        ...(l.active === false ? { active: false } : {}),
        match: l.match,
        ...(l.phuLuc ? { phuLuc: l.phuLuc } : {}),
        ...(l.nhom ? { nhom: l.nhom } : {}),
        ...(l.loaiTacDong ? { loaiTacDong: l.loaiTacDong } : {}),
        ...(l.mucRuiRo ? { mucRuiRo: l.mucRuiRo } : {}),
        ...(l.flag ? { flag: l.flag } : {}),
        ...(dk ? { dieuKien: dk } : {}),
        ...(l.soDong > 1 ? { soDong: l.soDong } : {}),
        ...(l.trang != null ? { trang: l.trang } : {}),
        // Văn bản ghi hết hiệu lực mà nghĩa vụ còn giữ (lib/policy-levels.js): dòng bảng còn mặt, kèm ngày hết, để điều kiện ("trừ vật liệu nổ công nghiệp") không rơi.
        ...(l.hetHanChuaThay ? { expiredFrom: l.hetHanChuaThay.ngay } : {}),
        ...(l.table?.verified === false ? { table: { verified: false } } : {}),
        _moTaKeys: new Set(),
        _moTaList: [],
      };
      groups.set(gKey, entry);
    } else if (l.soDong) {
      entry.soDong = (entry.soDong || 1) + l.soDong;
    }
    const pushMoTa = (m) => {
      const s = String(m || '').replace(/\s+/g, ' ').trim();
      if (!s) return;
      const k = s.toLowerCase();
      if (!entry._moTaKeys.has(k)) {
        entry._moTaKeys.add(k);
        entry._moTaList.push(s);
      }
    };
    pushMoTa(rawMoTa);
    for (const m of Array.isArray(l.moTaMau) ? l.moTaMau : []) pushMoTa(m);
  }
  return Array.from(groups.values()).map(({ _moTaKeys, _moTaList, ...rest }) => ({
    ...rest,
    ...(_moTaList.length ? { moTa: _moTaList[0] } : {}),
    ...(_moTaList.length > 1 ? { moTaMau: _moTaList } : {}),
  }));
}

function compactWarningSummary(summary) {
  if (typeof summary !== 'string') return summary;
  const dupPhrase = ' — hàng mới không thuộc diện cấm, không cần giấy phép NK vì quy định này';
  const parts = summary.split(dupPhrase);
  return parts.length > 1
    ? parts.join(' — chỉ áp hàng cũ')
    : summary;
}

function compactWarnings(warnings, policy) {
  if (!warnings) return null;
  const hasFlagsWithoutBasis = Array.isArray(warnings.flagsWithoutBasis) && warnings.flagsWithoutBasis.length > 0;
  if (
    policy?.policyLevel === 'NONE'
    && !hasFlagsWithoutBasis
    && !warnings.kdtvSoatBang
    && !warnings.orphanedFromTariffCs
  ) {
    return null;
  }
  const out = {
    requiresLicense: Boolean(warnings.requiresLicense),
    requiresInspection: Boolean(warnings.requiresInspection),
    requiresQuarantine: Boolean(warnings.requiresQuarantine),
    dualUseControl: Boolean(warnings.dualUseControl),
    ...(warnings.usedGoodsImportBan ? { usedGoodsImportBan: true } : {}),
    ...(Array.isArray(warnings.licenseTypes) && warnings.licenseTypes.length ? { licenseTypes: warnings.licenseTypes } : {}),
    ...(Array.isArray(warnings.inspectionTypes) && warnings.inspectionTypes.length ? { inspectionTypes: warnings.inspectionTypes } : {}),
    ...(warnings.severity !== undefined ? { severity: warnings.severity } : {}),
    ...(warnings.rawSeverityBeforeGate !== undefined ? { rawSeverityBeforeGate: warnings.rawSeverityBeforeGate } : {}),
    ...(warnings.summary !== undefined ? { summary: compactWarningSummary(warnings.summary) } : {}),
    ...(warnings.enrichmentSource ? { enrichmentSource: warnings.enrichmentSource } : {}),
    ...(Array.isArray(warnings.ministries) && warnings.ministries.length ? { ministries: warnings.ministries } : {}),
    ...(Array.isArray(warnings.legalDocs) && warnings.legalDocs.length ? { legalDocs: warnings.legalDocs } : {}),
    ...(Array.isArray(warnings.legalCitations) && warnings.legalCitations.length ? { legalCitations: warnings.legalCitations } : {}),
    ...(warnings.kdtvSoatBang ? { kdtvSoatBang: warnings.kdtvSoatBang } : {}),
    ...(hasFlagsWithoutBasis ? { flagsWithoutBasis: warnings.flagsWithoutBasis } : {}),
    ...(warnings.listingDerived ? { listingDerived: warnings.listingDerived } : {}),
    ...(warnings.casDerived ? { casDerived: warnings.casDerived } : {}),
    ...(warnings.orphanedFromTariffCs ? { orphanedFromTariffCs: warnings.orphanedFromTariffCs } : {}),
    ...(warnings.enrichmentStatus ? { enrichmentStatus: warnings.enrichmentStatus } : {}),
    ...(Array.isArray(warnings.staleEnrichmentDocs) && warnings.staleEnrichmentDocs.length
      ? { staleEnrichmentDocs: warnings.staleEnrichmentDocs }
      : {}),
  };
  return out;
}

const GIAY_THEO_CAS = {
  YEU_CAU_GIAY_PHEP_NHAP_KHAU_HOA_CHAT_KSDB: 'Giấy phép nhập khẩu hoá chất cần kiểm soát đặc biệt (24/2026/NĐ-CP)',
  YEU_CAU_GCN_DU_DIEU_KIEN_KINH_DOANH_HOA_CHAT: 'Giấy chứng nhận đủ điều kiện kinh doanh hoá chất có điều kiện (24/2026/NĐ-CP)',
};

// Chỉ giữ cờ `requiresLicense` khi có ít nhất một dòng BLOCKING thật sự về giấy phép, đăng ký lưu hành,
// cấm nhập (hàng mới), CITES, dược / phóng xạ hoặc hóa chất Bảng 1–3; KTCL/CBHQ/ATTP/KDTV/KDDV hay M4 không tự đỡ cho cờ giấy phép.
const CONTROL_CO_GIAY_PHEP_RE = /09\/2024\/TT-BYT|16\/2024\/TT-BYT|173\/2018\/TT-BQP|41\/2019\/TT-BCT|11\/2024\/TT-BTTTT|22\/2018\/TT-BTTTT|10[/.]2022[/.]TT[/.]BTTT+|211\/2025\/NĐ-CP|07\/2023\/TT-NHNN|47\/2018\/TT-NHNN|37\/2013\/TT-BCT|08\/2023\/TT-BCT\s*-\s*PL[45]|13\/2023\/QĐ-TTg|\bcites\b|17\/2023\/TT-BNNPTNT|mẫu\s*vật\s*(?:thực|động)\s*vật\s*rừng\s*nguy\s*cấp|hóa chất bảng [123]\b/iu;
const coCanCuGiayPhep = (lines, flags, hs, listings) => flags.some((l) => l.level === 'BLOCKING' && l.flag === 'requiresLicense')
  || lines.some((l) => l.level === 'BLOCKING' && (
    l.rule === 'NGHIA_VU_THEO_VAN_BAN'
    || l.rule === 'LISTING_CAM_NHAP_KHAU'
    || l.rule === 'CHEMICAL_BANNED'
    || (l.rule === 'LISTING_KHAC' && /\bcites\b/iu.test(l.text || ''))
    || (l.rule === 'CONTROL' && CONTROL_CO_GIAY_PHEP_RE.test(l.text || ''))
  ))
  || Boolean(
    hs
    && lines.some((l) => l.level === 'NOTICE' && l.rule === 'LISTING_KHAC' && /\bcites\b/iu.test(l.text || ''))
    && caMaLaLoaiCites(hs, listings),
  );

/** Khai báo hoá chất nhập khẩu: áp cho mọi mã chương 28, 29, biết được từ chính mã nên không cần chuyên viên xác nhận. */
function dongKhaiBaoHoaChat(hoaChatEval) {
  if (!hoaChatEval?.trackA_khaiBaoNsw?.batBuoc) return [];
  const canCu = trichDanHoaChat('6.1');
  return [{ text: `Phải khai báo hoá chất nhập khẩu trước khi thông quan, trừ khi nhập dưới 10 kg hoặc đã có giấy phép nhập khẩu hoá chất ấy — ${trichDanHoaChat('6.1-7').tham_chieu}`, level: 'NOTICE', rule: 'CHEMICAL_DECLARATION', soHieu: canCu.vanBan, reasonVi: canCu.trich, source: 'lib/legal-basis.js' }];
}

/**
 * mapTaxRecord(record, opts) — tên hàng / công dụng (ERP gửi, tuỳ chọn) dùng cho cờ theo tên và trích CAS;
 * tham số hóa chất tuỳ chọn (cas, ingredients, importPurpose, netMassKg, productCategory, isNewChemicalForTesting,
 * isMixture) nuôi HoaChatPolicyEngineV2026 (NĐ 24/2026 + NĐ 26/2026). `now` (tuỳ chọn) neo thời điểm tính MFN tạm thời.
 */
function mapTaxRecord(
  record,
  {
    productNameVi = null,
    purposeVi = null,
    condition = null,
    tinhTrang = null,
    now,
    cas = null,
    ingredients = null,
    importPurpose = null,
    netMassKg = null,
    productCategory = null,
    isNewChemicalForTesting = false,
    isMixture,
    choNguoiDoc = false, // mọi nơi in chính sách cho người đọc đặt true; lời nhắc AI và các bước trong máy giữ mức chặn
  } = {},
) {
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
    const derivedSource = deriveEnrichmentSource(enrichedRow.enrichModel);
    warnings = {
      ...enrichedWarnings,
      ...(derivedSource ? { enrichmentSource: derivedSource } : {}),
      enrichedAt: enrichedRow.enrichedAt || null,
    };
    if (isOrphanedEnrichment) {
      warnings.orphanedFromTariffCs = true;
      warnings.enrichmentStatus = 'AI_CHUA_KIEM_COT_CS_TRONG';
    }
    // Gắn link tra cứu từ index văn bản pháp luật (data/legal-docs.json)
    if (Array.isArray(warnings.legalDocs)) {
      warnings.legalDocs = warnings.legalDocs.map((d) => {
        const indexed = d.code ? getDocByCode(d.code) : null;
        const regime = d.code ? regimeStatusForCode(d.code, { csText: citationSourceText || record.cs, choNguoiDoc }) : null;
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
    const regime = regimeStatusForCode(c.code, { csText: citationSourceText, choNguoiDoc });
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
  // Danh mục (phụ lục có mã HS) trong sổ cộng đồng chứa mã này — độc lập với cột cs của biểu thuế.
  const listings = giuDongHetHan(hsListings(record.hs), record.cs);
  // Bảng danh mục đang áp dụng bật cờ thủ tục (hợp quy/KTCL/ATTP → kiểm tra; kiểm dịch; giấy phép).
  // Cột cs của biểu thuế chưa dẫn văn bản 2026 nào → không có bước này thì cờ không bao giờ bật.
  const hangText = [productNameVi, purposeVi].filter(Boolean).join(' ');
  const effCondition = condition ?? tinhTrang ?? null;
  // Cờ theo tên (CEO 08/10/2026): văn bản không có bảng mã (05/2022/TT-BYT "Kính mắt…") hoặc dòng không mã
  // trong sổ cộng đồng → khớp cụm từ vào tên dòng biểu thuế + tên hàng + công dụng, mức "NV kiểm".
  // Khử trùng văn bản đã có dòng khớp đúng 8 số (HS8) trong bảng danh mục đang hiệu lực để không sinh dòng đôi
  // cùng soHieu, đồng thời không làm tụt reviewByName / hasActionablePolicy khi listings chỉ khớp tiền tố HS4/HS6.
  const activeListingDocs = new Set(
    listings
      .filter((l) => l && l.active !== false && l.match?.level === 'HS8' && l.soHieu)
      .map((l) => String(l.soHieu).trim().toUpperCase()),
  );
  const cayBieu = thongTinCayBieu(record.hs).treeVi.split(' | ');
  const hoaChatEval = danhGiaChinhSachHoaChat({
    hsCode: record.hs,
    cas,
    ingredients,
    text: hangText,
    importPurpose,
    netMassKg,
    productCategory,
    isNewChemicalForTesting,
    hoChat: choNguoiDoc ? doiChieuHoChat({ hs: record.hs, cay: cayBieu, tenHang: productNameVi }) : null,
    ...(typeof isMixture === 'boolean' ? { isMixture } : {}),
  });
  const theoTen = matchPolicyByName({ hs: record.hs, tariffNameVi: record.vn, productNameVi, purposeVi })
    .filter((m) => !activeListingDocs.has(String(m.soHieu || '').trim().toUpperCase()));
  const dongBang = listingLines(listings, { hangText, condition: effCondition, importPurpose, choNguoiDoc });
  // Tên dòng biểu là hoá chất của 24/2026/NĐ-CP: chỉ nói ở cửa ra cho người đọc, lời nhắc AI và các bước trong máy giữ nguyên chữ cũ.
  // Khách ghi số CAS có trong bảng thì phần đối chiếu theo CAS và hàm lượng nói thay, trừ khi phần ấy còn phải hỏi hàm lượng.
  // Tiền chất (28/2026, Mục A của Phụ lục III), hoá chất Bảng (33/2024, Mục B) đã có dòng và cờ giấy phép thì không nói lại; chất ở Mục C (paraquat) thì văn bản ấy không nói tới.
  const coTienChat = theoTen.some((m) => m.level === 'BLOCKING' && m.soHieu === '28/2026/NĐ-CP')
    || dongBang.some((l) => l.level === 'BLOCKING' && l.soHieu === '28/2026/NĐ-CP' && l.flag === 'requiresLicense');
  const coHoaChatBang = Boolean(warnings?.requiresLicense) && listings.some((l) => l?.active !== false && l.soHieu === '33/2024/NĐ-CP');
  // Mọi chất dưới dòng Biểu đều thuộc Phụ lục III thì số CAS của một chất Phụ lục II không đỡ được: hoặc mã, hoặc số CAS sai, vẫn nói theo dòng.
  const dongPl3 = choNguoiDoc && chatTheoTenDong(record.hs, cayBieu).du; const casTrung = hoaChatEval?.casTrung || [];
  const casNoiThay = casTrung.length > 0 && !/^CAN_XAC_MINH_HAM_LUONG/.test(hoaChatEval.trackB_danhMucNd24.maKetLuan) && (!dongPl3 || casTrung.some((x) => x.phuLuc.includes('III')));
  const nameMatches = [...theoTen, ...(!choNguoiDoc ? [] : matchHoaChatTheoTenDong({ hs: record.hs, cay: cayBieu, tenHang: productNameVi, importPurpose, casNoiThay, soCoBang: activeListingDocs, mucDaCo: `${coTienChat ? 'A' : ''}${coHoaChatBang ? 'B' : ''}` }))]
    // `ten` của dòng khớp theo tên là câu trích hoặc tên chất; bảng văn bản in cho người đọc cần tên của chính văn bản, lấy ở sổ.
    .map((m) => { const tenVanBan = choNguoiDoc ? registryLookup(m.soHieu)?.ten : null; return tenVanBan && tenVanBan !== m.ten ? { ...m, tenVanBan } : m; });
  // Phải có giấy phép nhập khẩu hoá chất thì được miễn khai báo (Điều 6 khoản 7 điểm a 26/2026/NĐ-CP): không in cả hai nghĩa vụ.
  const phaiXinPhepHoaChat = nameMatches.some((m) => m.ruleId === 'nd24-phu-luc-3' && m.level === 'BLOCKING') || dongPl3;
  const chanChatKiemSoat = nameMatches.some((m) => m.ruleId === 'chat-kiem-soat' && m.level === 'BLOCKING');
  // Lệnh cấm nhập không có cờ riêng, nhưng câu tóm tắt vẫn phải nói.
  const listingFlags = [...dongBang, ...nameLines(nameMatches)].filter((l) => l.flag || (chanChatKiemSoat && l.source === 'name' && l.rule === 'LISTING_CAM_NHAP_KHAU'));
  if (listingFlags.length) {
    warnings = {
      requiresLicense: false, requiresInspection: false, requiresQuarantine: false, dualUseControl: false,
      ...(warnings || {}),
      listingDerived: [...new Set(listingFlags.map((l) => l.rule))],
    };
    for (const l of listingFlags) if (l.flag) warnings[l.flag] = true;
    // Chính dòng biểu là chất trong danh mục (vd 28/2026/NĐ-CP) hoặc phải xin phép/cấm nhập thì cho người đọc ít nhất là HIGH; mức có sẵn do AI ghi trước khi biết. Lời nhắc AI giữ mức cũ.
    const nangChanNguoiDoc = choNguoiDoc
      && warnings.severity === 'MEDIUM'
      && listingFlags.some((l) => l.level === 'BLOCKING' && (l.source === 'name' || /^LISTING_(?:GIAY_PHEP|CAM_NHAP)/.test(String(l.rule || ''))));
    if (listingFlags.some((l) => l.level === 'BLOCKING') && (!warnings.severity || warnings.severity === 'LOW' || nangChanNguoiDoc)) {
      warnings.severity = 'HIGH';
    }
    if (!warnings.summary || /cư dân biên giới|không áp dụng cơ chế kiểm soát/i.test(warnings.summary)) {
      warnings.summary = listingFlags.map((l) => l.text).join('; ');
    } else {
      // Chính dòng biểu là chất trong danh mục: câu tóm tắt có sẵn viết theo mã ("cần giấy phép CITES") không nhắc tới, nên phải nói trước.
      const theoDongBieu = listingFlags.filter((l) => l.source === 'name').map((l) => l.text);
      const coSan = phaiXinPhepHoaChat ? warnings.summary.split(/;\s*/).filter((x) => levelOfLine(x).rule !== 'CHEMICAL_DECLARATION').join('; ') : warnings.summary;
      warnings.summary = [...theoDongBieu, coSan].filter(Boolean).join('. ');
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
  if (hasPolicy && Array.isArray(enrichedWarnings?.legalDocs)) {
    for (const d of enrichedWarnings.legalDocs) {
      if (!d || !d.code || String(record.cs || '').includes(d.code)) continue;
      const regDoc = registryLookup(d.code);
      if (regDoc?.tinhTrang !== 'HET_HIEU_LUC') continue;
      const replaced = thayTheToanBoVanBan(regDoc);
      if (!staleDocMap.has(d.code)) {
        staleDocMap.set(d.code, {
          code: d.code,
          expiredFrom: regDoc.hetHieuLucTu || null,
          replacedBy: Array.isArray(replaced) ? [...new Set(replaced)] : [],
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
      ...(listingFlags.length === 0 || (choNguoiDoc && listingFlags.every((l) => l.source === 'name')) // dòng theo tên không thay nghĩa vụ ghi ở cột chính sách
        ? String(record.cs || '')
            .split(/;\s*/)
            .map((s) => s.replace(/\*+$/, '').trim())
            .filter(Boolean)
            .filter((seg) => !expiredDocCodes.some((code) => seg.includes(code)))
            .filter((seg) => levelOfLine(seg).level !== 'INFO' && !(phaiXinPhepHoaChat && levelOfLine(seg).rule === 'CHEMICAL_DECLARATION'))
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
    // Tên dòng biểu đã là hoá chất phải xin phép thì không nói ngược lại rằng chưa kết luận được từ mã.
    const cauTheoChat = chanChatKiemSoat ? ' Ngoài ra, hoá chất Chương 28, 29 đều phải khai báo nhập khẩu.' : choNguoiDoc && /^2[89]/.test(record.hs) ? ' Hoá chất Chương 28, 29 đều phải khai báo nhập khẩu; có phải xin giấy phép hay giấy chứng nhận không thì xác định theo tên chất, mã CAS và nồng độ.'
      : ' Nghĩa vụ hóa chất phải xác định theo tên chất cụ thể, mã CAS và nồng độ, không kết luận chỉ từ mã HS 8 số.';
    const orphanSummary = `Cột chính sách trên biểu thuế đang trống; ghi chú làm giàu cũ dẫn văn bản đã hết hiệu lực (${expiredPhrase}).${phaiXinPhepHoaChat ? '' : cauTheoChat}`;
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
  const dongTru = choNguoiDoc ? dongNgoaiTru({ hs: record.hs, chu: [hangText, cas].flat().filter(Boolean).join(' ; '), ingredients, hoaChatEval }) : null;
  const { policy, boGiayPhep } = boDongHoaChatBang(classifyPolicy(record.cs, null, listings, nameMatches, {
    kdtv: kdtvSua,
    hangText,
    condition: effCondition,
    importPurpose,
    hs: record.hs,
    choNguoiDoc,
  }), dongTru);

  const tree = getTreeMeta(record.hs);
  const chapter = record.hs.slice(0, 2);
  const precursorList = theoMaHs(record.hs);

  // Nối dòng chính sách hóa chất từ HoaChatPolicyEngineV2026:
  // - Khi có mã CAS đầu vào: luôn nối đầy đủ và cập nhật policyLevel / hasActionablePolicy / hasPolicyWarning.
  // - Khi không có mã CAS đầu vào trên chế phẩm hóa chất Ch.32 hoặc Ch.38 cột cs trống: gắn dòng NOTICE
  //   CAS_CAN_XAC_MINH_MSDS nhắc đối chiếu MSDS/COA (giữ nguyên Ch.28/29 và các mã đã có cs cho hồi quy #1830/#2914).
  const POLICY_RANK = { NONE: 0, INFO: 1, NOTICE: 2, BLOCKING: 3 };
  const shouldAttachCasLines = Boolean(
    hoaChatEval
    && Array.isArray(hoaChatEval.policyLines)
    && hoaChatEval.policyLines.length > 0
    && (hoaChatEval.coCasDauVao || (!hasPolicy && (chapter === '32' || chapter === '38'))),
  );
  // Dòng "phải khai báo" giữ mức chặn, nhưng còn điều chuyên viên phải xem thì dòng ấy không nâng mức của mã: ghi thêm số CAS không được làm mã hiện thấp hơn khi không ghi.
  const conPhaiXem = choNguoiDoc && !hoaChatEval?.trackB_danhMucNd24?.customsBlocking && (policy.reviewByName || (hoaChatEval?.policyLines || []).some((l) => l.reviewByName));
  const dongHoaChat = shouldAttachCasLines ? hoaChatEval.policyLines : [];
  let casBlocking = false;
  if (dongHoaChat.length > 0) {
    policy.policyLines = [...(policy.policyLines || []), ...dongHoaChat];
    for (const line of dongHoaChat) {
      const muc = conPhaiXem && line.rule === 'CAS_ND26_KHAI_BAO_NSW' ? 'NOTICE' : line.level;
      if ((POLICY_RANK[muc] || 0) > (POLICY_RANK[policy.policyLevel] || 0)) policy.policyLevel = muc;
      if (line.level === 'BLOCKING') casBlocking = true;
    }
    if (policy.policyLevel === 'BLOCKING') {
      policy.hasActionablePolicy = true;
      // Số CAS vừa nâng mã lên mức chặn: dòng tuỳ hàng thôi mang cờ, như mọi mã đã chặn khác (classifyPolicy).
      policy.policyLines = policy.policyLines.map((l) => { if (!l.reviewByName || l.source === 'name') return l; const { reviewByName, ...conLai } = l; return conLai; });
      policy.reviewByName = policy.policyLines.some((l) => l.reviewByName);
    } else if (dongHoaChat.some((l) => l.reviewByName)) { policy.reviewByName = true; policy.hasActionablePolicy = true; }
  }

  // Dòng hoá chất chưa có mã CAS nối vào sau classifyPolicy: ở cửa cho người đọc cũng phải có chuyên viên xem.
  if (choNguoiDoc && policy.policyLevel !== 'BLOCKING') {
    policy.policyLines = policy.policyLines.map((l) => (l.level === 'NOTICE' && !l.reviewByName && laDongChuaKetLuan(l) ? { ...l, reviewByName: true } : l));
    policy.reviewByName = policy.policyLines.some((l) => l.reviewByName);
    policy.hasActionablePolicy ||= policy.reviewByName;
  }
  // Mọi mã chương 28, 29 đều phải khai báo: có hành động phải làm (ERP thôi hiện xanh) nhưng không đỡ cho cờ nào và không cần chuyên viên xác nhận.
  if (choNguoiDoc && !phaiXinPhepHoaChat && !policy.policyLines.some((l) => l.rule === 'CHEMICAL_DECLARATION' || l.rule === 'CAS_ND26_KHAI_BAO_NSW')) {
    const khaiBao = dongKhaiBaoHoaChat(hoaChatEval);
    if (khaiBao.length) {
      policy.policyLines = [...policy.policyLines, ...khaiBao]; policy.hasActionablePolicy = true;
      if (policy.policyLevel !== 'BLOCKING') policy.policyLevel = 'NOTICE';
    }
  }
  // Có chính sách ghi nhận theo mã: tính cả dòng khai báo của chương 28, 29, không tính dòng mới chỉ là "có thể", máy chưa kết luận được.
  const daGhiNhanTheoMa = policy.policyLevel === 'BLOCKING' || policy.policyLines.some((l) => l.rule === 'CHEMICAL_DECLARATION' || (l.reviewByName && !laDongChuaKetLuan(l)));

  // Gỡ cờ AI chỉ dựa vào mức BẮT BUỘC thật (bảng danh mục / cột cs / đối chiếu CAS NĐ 24-26) — cờ theo tên là "NV kiểm", không
  // đủ căn cứ để giữ cờ AI bóc.
  const blocking = policy.policyLevel === 'BLOCKING';
  const FLAG_KEYS = ['requiresLicense', 'requiresInspection', 'requiresQuarantine', 'dualUseControl'];
  // Chặn chỉ vì tên dòng biểu hoặc số CAS là chất trong danh mục thì căn cứ ấy chỉ đỡ cho cờ của chính nó, không đỡ cho cờ AI khác (phải khai báo không phải là phải xin phép).
  const coCanCu = blocking && choNguoiDoc && policy.policyLines.every((l) => l.level !== 'BLOCKING' || l.source === 'name' || /^CAS_/.test(l.rule)) ? new Set(listingFlags.filter((l) => l.level === 'BLOCKING').map((l) => l.flag)) : new Set(blocking ? FLAG_KEYS : []);
  if (boGiayPhep || (choNguoiDoc && !coCanCuGiayPhep(policy.policyLines, listingFlags, record.hs, listings))) {
    coCanCu.delete('requiresLicense');
  }
  if (dongTru && warnings?.summary) warnings = { ...warnings, summary: warnings.summary.split(/;\s*/).filter((x) => !HOA_CHAT_BANG.test(x)).join('; ') };
  const khongCanCu = FLAG_KEYS.filter((k) => warnings?.[k] && !coCanCu.has(k));
  if (khongCanCu.length) {
    warnings = { ...warnings, flagsWithoutBasis: khongCanCu };
    for (const k of khongCanCu) warnings[k] = false;
  }
  // Đứng sau bước gỡ cờ: dòng khai báo ở cột chính sách vẫn là căn cứ của cờ lưỡng dụng.
  if (phaiXinPhepHoaChat) policy.policyLines = policy.policyLines.filter((l) => l.rule !== 'CHEMICAL_DECLARATION' && !(l.rule === 'CAS_ND26_KHAI_BAO_NSW' && !casNoiThay));
  if (casBlocking && hoaChatEval?.trackB_danhMucNd24?.customsBlocking) {
    if (warnings) {
      warnings = { ...warnings, requiresLicense: true, casDerived: true };
    } else {
      warnings = {
        requiresLicense: true,
        requiresInspection: false,
        requiresQuarantine: false,
        dualUseControl: false,
        severity: 'HIGH',
        casDerived: true,
        summary: hoaChatEval.trackB_danhMucNd24.tomTatVi,
      };
    }
  }
  if (warnings && warnings.requiresInspection === false && Array.isArray(warnings.inspectionTypes) && warnings.inspectionTypes.length > 0) {
    warnings = { ...warnings, inspectionTypes: [] };
  }
  if (warnings && warnings.requiresLicense === false && Array.isArray(warnings.licenseTypes) && warnings.licenseTypes.length > 0) {
    warnings = { ...warnings, licenseTypes: [] };
  }
  // Cột chính sách trống thì loại giấy phép do AI ghi ("Hạn chế sản xuất kinh doanh") không có chữ nào đỡ: người đọc nhận tên giấy của chính dòng luật, hay số CAS, đã bật cờ; không có thì bỏ.
  if (choNguoiDoc && !hasPolicy && warnings?.licenseTypes?.length) {
    const theoCas = warnings.casDerived ? GIAY_THEO_CAS[hoaChatEval.trackB_danhMucNd24.maKetLuan] : null;
    warnings = { ...warnings, licenseTypes: [...new Set([...listingFlags.filter((l) => l.flag === 'requiresLicense' && l.level === 'BLOCKING').map(loaiGiayPhepCuaDong), theoCas].filter(Boolean))] };
  }
  if (warnings?.flagsWithoutBasis && !blocking && policy.policyLevel === 'NONE') policy.policyLevel = 'INFO';
  if (warnings && !blocking && warnings.severity && warnings.severity !== 'LOW') {
    warnings = { ...warnings, rawSeverityBeforeGate: warnings.severity, severity: 'LOW' };
  }

  // Giữ nguyên phạm vi nghiaVuHoaChatTheoMa (Ch.28, 29, 38 + tiền chất + orphan 113/82/26) cho tương thích ngược #1830.
  const isLegacyChemScope = ['28', '29', '38'].includes(chapter)
    || precursorList.length > 0
    || (!hasPolicy && /(?:113\/2017|82\/2022|26\/2026)\/N[ĐD]-CP/i.test(warnings?.rawText || ''));
  const expiredDate = expiredDates.length ? expiredDates.join(', ') : null;
  let nghiaVuHoaChatTheoMa = null;
  if (isLegacyChemScope) {
    if (precursorList.length > 0 && !hasPolicy && !daGhiNhanTheoMa) {
      nghiaVuHoaChatTheoMa = {
        trangThai: 'CO_TIEN_CHAT_THAM_CHIEU_THEO_CHAT',
        canCuHienHanh: ['26/2026/NĐ-CP'],
        soChatThamChieu: precursorList.length,
        ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
        ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
        ghiChuVi: 'Biểu thuế để trống cột chính sách theo mã HS nhưng mã thuộc danh sách tiền chất tham chiếu theo chất (substance-duties); cần kiểm tra tên chất, mã CAS và ngưỡng miễn giảm theo Nghị định 26/2026/NĐ-CP (thay thế NĐ 113/2017/NĐ-CP và NĐ 82/2022/NĐ-CP hết hiệu lực từ 17/01/2026).',
      };
    } else if (hasPolicy || daGhiNhanTheoMa) {
      nghiaVuHoaChatTheoMa = {
        trangThai: 'CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS',
        canCuHienHanh: ['26/2026/NĐ-CP'],
        ...(precursorList.length ? { soChatThamChieu: precursorList.length } : {}),
        ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
        ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
        ghiChuVi: 'Đã có dòng chính sách ghi nhận theo mã HS (xem policyLines); đối với hóa chất vẫn cần đối chiếu thêm tên chất, mã CAS và nồng độ theo Nghị định 26/2026/NĐ-CP nếu áp dụng.',
      };
    } else {
      nghiaVuHoaChatTheoMa = {
        trangThai: 'CHUA_RO_THEO_MA_HS_CAN_TRA_THEO_CHAT_CAS',
        canCuHienHanh: ['26/2026/NĐ-CP'],
        ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
        ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
        ghiChuVi: 'Biểu thuế để trống cột chính sách theo mã HS; nghĩa vụ khai báo hoặc giấy phép hóa chất phụ thuộc tên chất, mã CAS và nồng độ theo Nghị định 26/2026/NĐ-CP (thay thế NĐ 113/2017/NĐ-CP và NĐ 82/2022/NĐ-CP hết hiệu lực từ 17/01/2026), không kết luận có hoặc không chỉ từ mã HS 8 số.',
      };
    }
  }

  // Phạm vi hóa chất mở rộng #1475: Ch.28, 29, 32, 34, 35, 36, 38 hoặc có mã CAS đầu vào.
  const isChemicalScope = ['28', '29', '32', '34', '35', '36', '38'].includes(chapter)
    || precursorList.length > 0
    || Boolean(hoaChatEval?.coCasDauVao)
    || (!hasPolicy && /(?:113\/2017|82\/2022|26\/2026)\/N[ĐD]-CP/i.test(warnings?.rawText || ''));
  let nghiaVuHoaChat = null;
  if (isChemicalScope && hoaChatEval) {
    const trangThaiHoaChat = hoaChatEval.coCasDauVao
      ? hoaChatEval.trackB_danhMucNd24.maKetLuan
      : (nghiaVuHoaChatTheoMa?.trangThai || (
        precursorList.length > 0 && !hasPolicy && !daGhiNhanTheoMa
          ? 'CO_TIEN_CHAT_THAM_CHIEU_THEO_CHAT'
          : ((hasPolicy || daGhiNhanTheoMa)
            ? 'CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS'
            : 'CHUA_RO_THEO_MA_HS_CAN_TRA_THEO_CHAT_CAS')
      ));
    const ghiChuHoaChat = hoaChatEval.coCasDauVao
      ? `${hoaChatEval.trackA_khaiBaoNsw.tomTatVi} ${hoaChatEval.trackB_danhMucNd24.tomTatVi}`
      : (nghiaVuHoaChatTheoMa?.ghiChuVi || `${hoaChatEval.trackA_khaiBaoNsw.tomTatVi} ${hoaChatEval.trackB_danhMucNd24.tomTatVi}`);
    nghiaVuHoaChat = {
      trangThai: trangThaiHoaChat,
      canCuHienHanh: hoaChatEval.canCuHienHanh,
      ...(precursorList.length ? { soChatThamChieu: precursorList.length } : {}),
      ...(expiredDocCodes.length ? { vanBanCuHetHieuLuc: expiredDocCodes } : {}),
      ...(expiredDate ? { hetHieuLucTu: expiredDate } : {}),
      ghiChuVi: ghiChuHoaChat,
      trackA_khaiBaoNsw: hoaChatEval.trackA_khaiBaoNsw,
      trackB_danhMucNd24: hoaChatEval.trackB_danhMucNd24,
      casDaTra: hoaChatEval.casDaTra,
      ...(hoaChatEval.phuLucThamChieu.length ? { phuLucThamChieu: hoaChatEval.phuLucThamChieu } : {}),
      ...(hoaChatEval.luuYBoSung.length ? { luuYBoSung: hoaChatEval.luuYBoSung } : {}),
    };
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
    ? suaLoiGoCs(csPartsRaw
        .map((seg) => {
          const hit = expiredCitations.find((c) => c.soHieu && seg.includes(c.soHieu));
          if (!hit) return seg;
          const thay = thayTheToanBoVanBan(hit);
          return `${seg} [hết hiệu lực${hit.hetHieuLucTu ? ` từ ${hit.hetHieuLucTu}` : ''}${thay.length ? `, thay bởi ${thay.join(', ')}` : ''}]`;
        })
        .join('; '))
    : null;

  // Cửa cho người đọc: căn cứ cũ mà bảng mới đã trả lời cho mã thì không báo là còn phải đối chiếu.
  const canCuConLai = (policy[DA_TRA_LOI] || []).reduce((s, l) => s.replaceAll(l[TU_CS], ''), citationSourceText);
  const basisReview = policyBasisReview(canCuConLai, { chiDaXacNhan: choNguoiDoc, ...(canCuConLai === citationSourceText ? { registry: legalBasis } : {}) });
  const bvmtDetail = bvmtDetailOf(record, now !== undefined ? { now } : {});
  const compactedListings = compactHsListings(listings);
  const compactedWarnings = compactWarnings(warnings, policy);
  const hasRelevantPolicy = policy.policyLevel !== 'NONE' || hasPolicy || casBlocking || policy.hasActionablePolicy;
  const compactedMinistries = hasRelevantPolicy
    ? ministries.map((m) => ({
        code: m.code,
        fullNameVi: m.fullNameVi,
        ...(m.fromPolicyDoc ? { fromPolicyDoc: true } : {}),
      }))
    : [];
  const rawZh = rawTenZhOf(record.hs);
  const zhTruncated = Boolean(rawZh && laTenZhCut(rawZh));
  const cleanZh = zhTruncated ? undefined : (cleanTenZhOf(record.hs) || null);
  const basePayload = {
    hsCode: record.hs,
    ...(Array.isArray(tree.siblingHsCodes) && tree.siblingHsCodes.length ? { siblingHsCodes: tree.siblingHsCodes } : {}),
    nameVi: record.vn || null,
    nameEn: enrichedRow?.nameEn || record.en || null,
    // Tên tiếng Trung cấp 6 số theo 税则 2026 (PR #356): bỏ trường nếu dòng nguồn bị cắt cụt; giữ nameZhCha cho mã 「其他」.
    ...(zhTruncated ? {} : { nameZh: cleanZh }),
    nameZhCha: tenZhChaOf(record.hs) || null,
    ...(enrichedRow?.discriminatingFeatures ? { discriminatingFeatures: enrichedRow.discriminatingFeatures } : {}),
    unitVi: record.dvt || null,
    taxNkTt: record.tt || null,
    taxNkPreferential: record.mfn || null,
    ...mfnTemporaryFields(record, now),
    taxAcfta: record.acfta || null,
    taxAcftaChina: acftaForOrigin(record.acfta, 'CN', record.mfn),
    taxVat: quyetDinhVatHienThi(record, now).taxVat,
    ...(record.bvmt ? { taxBvmt: record.bvmt } : {}),
    ...(bvmtDetail ? { bvmtDetail } : {}),
    // Câu loại trừ dẫn nghị định giảm thuế GTGT chỉ đúng khi nghị định còn hiệu lực; hết hạn thì giữ khoá, giá trị null (bộ khoá không đổi qua mốc).
    ...(record.giam_vat ? { taxVatReduction: quyetDinhVatHienThi(record, now).vatReduction?.noteVi ? record.giam_vat : null } : {}),
    policyByHs: suaLoiGoCs(record.cs) || null,
    ...(csHienHanh ? { policyByHsHienHanh: csHienHanh } : {}),
    hasPolicyWarning: hasPolicy || casBlocking || (choNguoiDoc && phaiXinPhepHoaChat) || chanChatKiemSoat,
    // Mức từng dòng chính sách (CEO 05/10/2026) — giữ nguyên toàn bộ dòng và cờ hành động.
    ...policy,
    ...policyStatusOf(record, policy),
    ...(basisReview ? { policyBasisReview: basisReview } : {}),
    ...(basisReview?.status ? { policyBasisStatus: basisReview.status } : {}),
    ...(legalBasis ? { legalBasisRegistry: legalBasis } : {}),
    ...(nghiaVuHoaChatTheoMa ? { nghiaVuHoaChatTheoMa } : {}),
    nghiaVuHoaChat,
    ...(compactedListings.length ? { hsListings: compactedListings } : {}),
    ...(nameMatches.length ? { policyByName: nameMatches } : {}),
    warnings: compactedWarnings,
    ministries: compactedMinistries,
    ...(record.ma_tuong_ung !== undefined ? { mappedHs: mappedHsOf(record, now) } : {}),
    ...(quotaOf(record) ? { tariffQuota: quotaOf(record) } : {}),
  };
  basePayload.legalDocs = buildLegalDocsTable(basePayload, { compact: false, rawListings: listings });
  return basePayload;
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
    nameZh: item.zh && !laTenZhCut(item.zh) ? item.zh : null,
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

function chonGiaTriGon(compactVal, gonVal) {
  if (typeof compactVal === 'boolean') return compactVal;
  if (compactVal != null && String(compactVal).trim() !== '') return compactVal;
  return gonVal;
}

/**
 * Phân giải cờ gọn `compact` / `gon` thống nhất cho 5 endpoint (#3086):
 * - Ưu tiên `compactVal` khi không rỗng (hoặc là boolean); ngược lại đọc `gonVal`.
 * - Chỉ trả `true` khi là boolean `true` hoặc khớp `/^(1|true|on)$/i`.
 * - Do đó `compact=0&gon=1` trả `false` (khớp bất biến cũ của `/api/tree`).
 */
function laThamSoGon(compactVal, gonVal) {
  const v = chonGiaTriGon(compactVal, gonVal);
  if (v === true) return true;
  if (v === false || v == null) return false;
  return /^(1|true|on)$/i.test(String(v).trim());
}

function hasCompactVal(v) {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}

function stripAiChuaKiemDeep(val) {
  if (Array.isArray(val)) return val.map(stripAiChuaKiemDeep);
  if (!val || typeof val !== 'object') return val;
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (k === 'scopeVi' || k === 'excludesVi' || k === 'nguonLoaiTruong' || k === 'ghiChuNguonLoai' || k === 'enrichmentStatus') continue;
    if (typeof v === 'string' && v.includes('AI_CHUA_KIEM')) continue;
    out[k] = stripAiChuaKiemDeep(v);
  }
  return out;
}

/**
 * Bản gọn: câu hạn ngạch chỉ in ở dòng mức tốt nhất (`giuHanNgach`), các dòng khác giữ cờ và phần còn lại của câu. Vế "… 5\u0025 khi có C/O E hợp lệ." bỏ đi
 * ở mức có cờ: tên hiệp định, mức, mẫu C/O đã là trường riêng.
 */
function cauGon(muc, giuHanNgach) {
  if (!muc?.noteVi || !muc.needsReview || muc.rate == null) return muc;
  const { noteVi, ...con } = muc;
  const cau = noteVi.replace(/^.{0,60}?\u0025 khi có C\/O (?:mẫu )?\S+ hợp lệ\.\s*/, '').replace(giuHanNgach ? /$^/ : / ?Mức này chỉ áp trong lượng hạn ngạch thuế quan[^()]*\([^()]*\)\./, '').trim();
  return cau ? { ...muc, noteVi: cau } : con;
}

/** Bản gọn: hai mức trong và ngoài hạn ngạch đã là trường riêng, câu chỉ còn điều kiện được hưởng. */
function hanNgachGon(q) {
  return { ...q, noteVi: q.noteVi.replace(/^.*\(NHN\)\.\s*/, '') };
}

function compactAcftaForOrigin(fo) {
  if (!fo || typeof fo !== 'object') return null;
  const eligible = typeof fo.eligible === 'boolean' ? fo.eligible : null;
  return cauGon({
    ...(fo.origin !== undefined ? { origin: fo.origin } : {}),
    eligible,
    rate: fo.rate ?? null,
    ...(fo.higherThanMfn ? { higherThanMfn: true } : {}),
    ...(fo.needsReview ? { needsReview: true } : {}),
    ...(fo.noteVi && (eligible === null || fo.higherThanMfn || fo.needsReview) ? { noteVi: fo.noteVi } : {}),
  });
}

function compactVatReductionObj(v, { maxNoteLen = 0 } = {}) {
  if (!v || typeof v !== 'object') return null;
  const reduced = typeof v.reduced === 'boolean' ? v.reduced : null;
  const eligible = typeof v.eligible === 'boolean' ? v.eligible : null;
  // Dòng nhiều mức ("5/8/10"): câu này là chỗ duy nhất kể các mức; vế về hạn giảm đã có ở căn cứ thuế.
  const loi = eligible === false ? v.noteVi : (v.rate !== '8' && v.noteVi ? v.noteVi.split(';')[0] : null);
  const note = loi ? (maxNoteLen > 0 ? clipGon(loi, maxNoteLen) : loi) : null;
  return {
    rate: v.rate,
    ...(v.alternateRate !== undefined ? { alternateRate: v.alternateRate } : {}),
    reduced,
    eligible,
    ...(v.validUntil ? { validUntil: v.validUntil } : {}),
    ...(v.legalBasis ? { legalBasis: v.legalBasis } : {}),
    ...(note ? { noteVi: note } : {}),
  };
}

function clipGon(text, maxLen) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > maxLen * 0.6 ? cut.slice(0, sp) : cut).trim()}…`;
}

/**
 * Phạm vi bãi bỏ dài: chỉ bỏ phần từ dấu ngoặc hoặc chấm phẩy, không cắt giữa câu. Câu có vế chuyển tiếp ("Phụ lục I còn thực hiện chuyển tiếp đến 31-12-2026") thì giữ
 * vế đó, vì bỏ đi là đọc thành đã hết; chỉ bớt điều khoản dẫn sau dấu gạch.
 */
function gonPhamVi(s) {
  if (/chuyển\s+tiếp/iu.test(s)) return s.replace(/\s+—\s+(?:khoản|điều)\s[^()]*\)$/iu, ')');
  const i = s.search(/\s*[(;]/u);
  return s.length > 72 && i > 0 ? `${s.slice(0, i)}…` : s;
}

/** Rút gọn chuỗi liệt kê/điều khoản theo ranh giới dấu `;` hoặc `. ` để không cắt giữa số hiệu văn bản. */
function clipBienCauGon(text, maxLen) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length <= maxLen) return s;
  const sub = s.slice(0, maxLen - 1);
  const idx = Math.max(sub.lastIndexOf(';'), sub.lastIndexOf('. '));
  if (idx > maxLen * 0.45) return `${sub.slice(0, idx).trim()}…`;
  return clipGon(s, maxLen);
}

function compactSearchTrailVi(crumb, hsCode) {
  const rawParts = Array.isArray(crumb.levels) && crumb.levels.length
    ? crumb.levels.map((x) => String(x || '').trim()).filter(Boolean)
    : (Array.isArray(crumb.trail)
      ? crumb.trail.map((x) => String(x || '').trim()).filter(Boolean)
      : String(crumb.trail || '').split(/\s*(?:→|>)\s*/).map((x) => x.trim()).filter(Boolean));
  const filtered = [];
  for (const seg of rawParts) {
    if (/^(?:Phần|Chương)\s+/i.test(seg)) continue;
    if (hsCode && seg.startsWith(`${hsCode}:`)) continue;
    filtered.push(seg);
  }
  const hasDeeper = filtered.some((s) => /^(?:Nhóm con|Phân nhóm|Tiêu đề)\s/i.test(s));
  const out = [];
  for (const seg of filtered) {
    const mNhom = /^(Nhóm\s+\d{4})\s*:\s*(.+)$/i.exec(seg);
    if (mNhom) {
      out.push(hasDeeper ? mNhom[1] : `${mNhom[1]}: ${clipGon(mNhom[2], 55)}`);
      continue;
    }
    const mLabeled = /^((?:Nhóm con|Phân nhóm|Tiêu đề)\s+[0-9A-Za-z.]+)\s*:\s*(.+)$/i.exec(seg);
    if (mLabeled) {
      out.push(`${mLabeled[1]}: ${clipGon(mLabeled[2], 65)}`);
      continue;
    }
    out.push(clipGon(seg, 65));
  }
  if (out.length) return out.join(' > ');
  if (Array.isArray(crumb.trail)) return crumb.trail.join(' > ');
  return clipGon(crumb.trail || '', 140);
}

/**
 * Ánh xạ gọn thuần cho phản hồi mặc định của `GET /api/search?gon=1` (#3086).
 * Không đột biến đầu vào; nhấc `vatReduction`, `tradeTerms` và nút cha lặp lên đầu phản hồi,
 * giữ đủ trường thuế + định danh + căn cứ phân biệt, bỏ `AI_CHUA_KIEM` và `levels` trùng lặp.
 */
function mapSearchPayloadGon(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  if (payload.lowConfidence) {
    return {
      gon: true,
      keyword: payload.keyword,
      total: payload.total ?? 0,
      results: [],
      lowConfidence: true,
      ...(payload.suggestionVi ? { suggestionVi: payload.suggestionVi } : {}),
    };
  }

  const rawResults = Array.isArray(payload.results) ? payload.results : [];

  // 1. Đếm `vatReduction` để nhấc khối chung khi >= 2 kết quả chia sẻ cùng lõi thuế VAT.
  // Nếu mọi kết quả cùng lõi cũng dùng chung `noteVi`, nhấc luôn `noteVi` lên đầu; ngược lại giữ `vatReductionNoteVi` ngắn theo từng dòng.
  const vatCoreOf = (vc) => {
    if (!vc) return null;
    const { noteVi: _note, ...core } = vc;
    return core;
  };
  const itemVatCompacts = rawResults.map((item) => compactVatReductionObj(item?.vatReduction, { maxNoteLen: 110 }));
  const vatCoreCounts = new Map();
  for (const vc of itemVatCompacts) {
    if (!vc) continue;
    const core = vatCoreOf(vc);
    const key = JSON.stringify(core);
    const prev = vatCoreCounts.get(key);
    if (!prev) {
      vatCoreCounts.set(key, { count: 1, core, notes: new Set([vc.noteVi || '']) });
    } else {
      prev.count += 1;
      prev.notes.add(vc.noteVi || '');
    }
  }
  let sharedVatCoreKey = null;
  let sharedVatObj = null;
  let sharedVatNote = null;
  let bestVatCount = 0;
  for (const [k, entry] of vatCoreCounts.entries()) {
    if (entry.count > bestVatCount) {
      bestVatCount = entry.count;
      sharedVatCoreKey = k;
      const singleNote = entry.notes.size === 1 ? [...entry.notes][0] : '';
      sharedVatNote = singleNote || null;
      sharedVatObj = singleNote ? { ...entry.core, noteVi: singleNote } : entry.core;
    }
  }
  if (bestVatCount < 2) {
    sharedVatCoreKey = null;
    sharedVatObj = null;
    sharedVatNote = null;
  }

  // 2. Nhấc bảng tra cứu `tradeTerms` mỗi `entryId` đúng một lần.
  const tradeTermMap = new Map();
  for (const item of rawResults) {
    const tt = item?.tradeTerm;
    if (!tt || typeof tt !== 'object') continue;
    const id = tt.entryId || tt.titleVi;
    if (!id || tradeTermMap.has(id)) continue;
    tradeTermMap.set(id, {
      entryId: tt.entryId || id,
      ...(tt.titleVi ? { titleVi: clipGon(tt.titleVi, 90) } : {}),
      ...(tt.appliesWhenVi ? { appliesWhenVi: clipGon(tt.appliesWhenVi, 130) } : {}),
      ...(tt.basis ? { basis: tt.basis } : {}),
      ...(tt.sourceVi ? { sourceVi: clipGon(tt.sourceVi, 130) } : {}),
      ...(tt.confidence ? { confidence: tt.confidence } : {}),
    });
  }
  const tradeTerms = [...tradeTermMap.values()];

  // 3. Ánh xạ từng kết quả gọn.
  const results = rawResults.map((item, idx) => {
    const cleanNameVi = typeof item.nameVi === 'string' ? item.nameVi.replace(/^(?:-\s*)+/, '').trim() : item.nameVi;
    const out = {
      hsCode: item.hsCode,
      nameVi: cleanNameVi,
      ...(item.nameZh ? { nameZh: item.nameZh } : {}),
      taxNkPreferential: item.taxNkPreferential ?? null,
      ...(item.mfnTemporary ? { mfnTemporary: item.mfnTemporary } : {}),
      ...(item.mfnTemporaryNote ? { mfnTemporaryNote: item.mfnTemporaryNote } : {}),
      taxAcfta: item.taxAcfta ?? null,
      taxAcftaChina: item.taxAcftaChina
        ? (() => {
            const eligible = typeof item.taxAcftaChina.eligible === 'boolean' ? item.taxAcftaChina.eligible : null;
            return {
              eligible,
              rate: item.taxAcftaChina.rate ?? null,
              ...(item.taxAcftaChina.higherThanMfn ? { higherThanMfn: true } : {}),
              ...(item.taxAcftaChina.needsReview ? { needsReview: true } : {}),
              ...(item.taxAcftaChina.noteVi && (eligible === null || item.taxAcftaChina.higherThanMfn)
                ? { noteVi: item.taxAcftaChina.noteVi }
                : {}),
            };
          })()
        : null,
      taxVat: item.taxVat ?? null,
      hasPolicyWarning: Boolean(item.hasPolicyWarning),
    };
    if (item.precedent) out.precedent = { ...item.precedent };
    if (item.decision) out.decision = { ...item.decision };
    if (item.tradeTerm && typeof item.tradeTerm === 'object') {
      const ttId = item.tradeTerm.entryId || item.tradeTerm.titleVi;
      const hoisted = tradeTermMap.get(ttId);
      const itemWhen = item.tradeTerm.appliesWhenVi ? clipGon(item.tradeTerm.appliesWhenVi, 110) : '';
      const sameWhen = Boolean(hoisted && hoisted.appliesWhenVi && itemWhen && hoisted.appliesWhenVi.startsWith(itemWhen.slice(0, 40)));
      out.tradeTerm = {
        tradeTermId: ttId,
        ...(!sameWhen && itemWhen ? { appliesWhenVi: itemWhen } : {}),
        ...(item.tradeTerm.basis ? { basis: item.tradeTerm.basis } : {}),
      };
    }
    if (item.breadcrumb && typeof item.breadcrumb === 'object') {
      const isResidual = Boolean(item.breadcrumb.isResidual);
      const sibs = Array.isArray(item.breadcrumb.siblingCodes) ? item.breadcrumb.siblingCodes : [];
      out.breadcrumb = {
        trailVi: compactSearchTrailVi(item.breadcrumb, item.hsCode),
        isResidual,
        ...(isResidual && sibs.length
          ? { siblingCodes: sibs.slice(0, 6).map((s) => ({ hsCode: s.hsCode, nameVi: clipGon(s.nameVi, 48) })) }
          : {}),
      };
    }
    const vc = itemVatCompacts[idx];
    if (sharedVatCoreKey) {
      if (!vc) out.vatReduction = null;
      else if (JSON.stringify(vatCoreOf(vc)) !== sharedVatCoreKey) out.vatReduction = vc;
      else if (vc.noteVi && vc.noteVi !== sharedVatNote) out.vatReductionNoteVi = vc.noteVi;
    } else if (vc) {
      out.vatReduction = vc;
    }
    return out;
  });

  // 4. Thu gọn `confusionAlerts` (tối đa 3, giữ mã + tiêu đề + tiêu chí phân biệt nguyên văn; tránh vượt trần khi cảnh báo đầu đã rất dài).
  const rawAlerts = Array.isArray(payload.confusionAlerts) ? payload.confusionAlerts : [];
  const confusionAlerts = [];
  let alertChars = 0;
  for (const a of rawAlerts.slice(0, 3)) {
    const warnText = a.warningVi && String(a.warningVi).trim() !== String(a.essenceTestVi || '').trim()
      ? (a.essenceTestVi ? clipGon(a.warningVi, 160) : a.warningVi)
      : null;
    const item = {
      ...(a.id ? { id: a.id } : {}),
      ...(a.nameVi ? { nameVi: a.nameVi } : {}),
      ...(Array.isArray(a.correctHs) && a.correctHs.length ? { correctHs: [...a.correctHs] } : {}),
      ...(Array.isArray(a.declaredHs) && a.declaredHs.length ? { declaredHs: [...a.declaredHs] } : {}),
      ...(a.essenceTestVi ? { essenceTestVi: a.essenceTestVi } : {}),
      ...(warnText ? { warningVi: warnText } : {}),
    };
    const itemLen = JSON.stringify(item).length;
    if (confusionAlerts.length >= 1 && alertChars + itemLen > 1250) break;
    confusionAlerts.push(item);
    alertChars += itemLen;
  }

  // 5. Thu gọn `avoidedCodes` (tối đa 5 mục, ưu tiên đa dạng lý do loại trừ).
  const rawAvoided = Array.isArray(payload.avoidedCodes) ? payload.avoidedCodes : [];
  const avoidedCodes = [];
  const seenAvoidWhy = new Set();
  for (const a of rawAvoided) {
    if (avoidedCodes.length >= 5) break;
    const whyKey = String(a?.whyVi || '').trim();
    if (whyKey && seenAvoidWhy.has(whyKey)) continue;
    if (whyKey) seenAvoidWhy.add(whyKey);
    avoidedCodes.push({
      hsCode: a.hsCode,
      nameVi: clipGon(a.nameVi, 50),
      whyVi: clipGon(a.whyVi, 100),
    });
  }
  const avoidedTotal = payload.avoidedTotal ?? rawAvoided.length;

  // 6. Thu gọn `decisions` (không lặp `questionVi` đã có ở `clarifyingQuestionsVi` hay default `factsUsed`).
  const rawDecisions = Array.isArray(payload.decisions) ? payload.decisions : [];
  const decisions = rawDecisions.map((d) => ({
    heading: d.heading,
    status: d.status,
    ...(d.hsCode ? { hsCode: d.hsCode } : {}),
    ...(d.ruleId ? { ruleId: d.ruleId } : {}),
    ...(d.reasonVi ? { reasonVi: d.reasonVi } : {}),
    ...(d.source ? { source: d.source } : {}),
    tableVerified: Boolean(d.tableVerified),
    basis: d.basis,
    ...(Array.isArray(d.narrowed) && d.narrowed.length ? { narrowed: [...d.narrowed] } : {}),
    ...(Array.isArray(d.missingFacts) && d.missingFacts.length
      ? {
          missingFacts: d.missingFacts.map((m) => ({
            attribute: m.attribute,
            ...(m.labelVi ? { labelVi: m.labelVi } : {}),
            ...(m.unit ? { unit: m.unit } : {}),
          })),
        }
      : {}),
  }));

  // 7. `parsedQuery` chỉ giữ khóa không rỗng.
  let parsedQuery = null;
  if (payload.parsedQuery && typeof payload.parsedQuery === 'object') {
    const pq = {};
    for (const [k, v] of Object.entries(payload.parsedQuery)) {
      if (hasCompactVal(v)) pq[k] = Array.isArray(v) ? [...v] : v;
    }
    if (Object.keys(pq).length > 0) parsedQuery = pq;
  }

  return {
    gon: true,
    keyword: payload.keyword,
    total: payload.total,
    ...(sharedVatObj ? { vatReduction: sharedVatObj } : {}),
    ...(tradeTerms.length ? { tradeTerms } : {}),
    results,
    ...(payload.daLocTheoQuyetDinh ? { daLocTheoQuyetDinh: { ...payload.daLocTheoQuyetDinh } } : {}),
    ...(confusionAlerts.length ? { confusionAlerts } : {}),
    ...(payload.formWarning ? { formWarning: { ...payload.formWarning } } : {}),
    ...(parsedQuery ? { parsedQuery } : {}),
    ...(avoidedCodes.length ? { avoidedCodes, avoidedTotal } : {}),
    ...(Array.isArray(payload.clarifyingQuestionsVi) && payload.clarifyingQuestionsVi.length
      ? { clarifyingQuestionsVi: [...payload.clarifyingQuestionsVi] }
      : {}),
    ...(decisions.length ? { decisions } : {}),
  };
}

function chuanMaVanBanGon(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const extracted = vanBanQuanLyFromText(s);
  return extracted.length ? extracted[0] : s;
}

const RE_CHI_DEM = /bảng kê \d+ mục, đối chiếu/u; // câu chỉ nói số mục, không kể tên (`keHang` ở lib/policy-levels.js)
const RE_TOAN_BO_PHAM_VI = /^toàn\s+bộ(?![\p{L}\p{M}\p{N}_])/iu;
const RE_THAY_BOI_DOAN = /\bthay\s+b[ởo]i\s+([^;()\n]{1,120})/giu;

function rutPhamViBaiBoMotPhan(reg, { compact = true } = {}) {
  if (!reg || reg.tinhTrang !== 'HET_HIEU_LUC_MOT_PHAN') return [];
  const ng = reg.quanHeNguoc || {};
  const ungVien = [
    ...(Array.isArray(ng.bi_bai_bo_boi) ? ng.bi_bai_bo_boi : []).map((e) => ({ edge: e, relation: 'bai_bo' })),
    ...(Array.isArray(ng.bi_thay_the_boi) ? ng.bi_thay_the_boi : []).map((e) => ({ edge: e, relation: 'thay_the' })),
    ...(Array.isArray(ng.bi_sua_doi_boi) ? ng.bi_sua_doi_boi : [])
      .filter((e) => e?.pham_vi && /(?<!sau đó bị )bãi bỏ|thay thế|hết hiệu lực/iu.test(String(e.pham_vi)))
      .map((e) => ({ edge: e, relation: 'sua_doi' })),
  ];
  const seen = new Set();
  const out = [];
  for (const { edge, relation } of ungVien) {
    const code = chuanMaVanBanGon(edge?.tu || edge?.so_hieu);
    if (!code) continue;
    const pv = String(edge?.pham_vi || '').replace(/\s+/g, ' ').trim();
    if (pv && RE_TOAN_BO_PHAM_VI.test(pv)) continue;
    const k = compact ? khoaVanBanChuan(code) : `${khoaVanBanChuan(code)}|${relation}`; // bản gọn: mỗi văn bản một lần
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({
      code,
      relation,
      ...(pv ? { scopeVi: compact ? clipGon(pv, 120) : pv } : {}),
      ...(edge?.tu_ngay ? { effectiveFrom: edge.tu_ngay } : {}),
    });
  }
  return out;
}

function laThayTheToanBoThucSu(reg) {
  if (!reg || reg.tinhTrang !== 'HET_HIEU_LUC_MOT_PHAN') return true;
  const ng = reg.quanHeNguoc || {};
  const edges = [...(ng.bi_thay_the_boi || []), ...(ng.bi_bai_bo_boi || [])];
  if (!edges.length) return true;
  return edges.some((e) => e && (!e.pham_vi || RE_TOAN_BO_PHAM_VI.test(String(e.pham_vi).trim())));
}

function khoaVanBanChuan(code) {
  const s = String(code || '').trim();
  if (!s) return '';
  return normalizeDocCode(s) || s.toUpperCase();
}

function compactNghiaVuHoaChat(hc, { chiDem = false } = {}) {
  if (!hc || typeof hc !== 'object') return null;
  const a = hc.trackA_khaiBaoNsw || null;
  const b = hc.trackB_danhMucNd24 || null;
  return {
    trangThai: hc.trangThai,
    canCuHienHanh: Array.isArray(hc.canCuHienHanh) ? [...hc.canCuHienHanh] : ['69/2025/QH15', '24/2026/NĐ-CP', '26/2026/NĐ-CP'],
    ...(!chiDem && hc.ghiChuVi ? { ghiChuVi: clipGon(hc.ghiChuVi, 240) } : {}),
    ...(a ? {
      trackA_khaiBaoNsw: {
        batBuoc: Boolean(a.batBuoc),
        maKetLuan: a.maKetLuan,
        ...(!chiDem && a.canCu ? { canCu: a.canCu } : {}),
      },
    } : {}),
    ...(b ? {
      trackB_danhMucNd24: {
        maKetLuan: b.maKetLuan,
        muc: b.muc,
        customsBlocking: Boolean(b.customsBlocking),
        ...(!chiDem && b.canCu ? { canCu: b.canCu } : {}),
        ...(Array.isArray(b.nhanhXuLy) && b.nhanhXuLy.length
          ? {
              nhanhXuLy: b.nhanhXuLy.map((n) => ({
                importPurpose: n.importPurpose,
                maKetLuan: n.maKetLuan,
                muc: n.muc,
                customsBlocking: Boolean(n.customsBlocking),
                canCu: n.canCu,
              })),
            }
          : {}),
      },
    } : {}),
    ...(Array.isArray(hc.casDaTra) && (!chiDem || hc.casDaTra.length)
      ? {
          casDaTra: hc.casDaTra.map((x) => ({
            cas: x.cas,
            weightPercent: x.weightPercent ?? null,
            casMod10Ok: Boolean(x.casMod10Ok),
            coTrongNd24: Boolean(x.coTrongNd24),
            phuLuc: Array.isArray(x.phuLuc) ? [...x.phuLuc] : [],
          })),
        }
      : (chiDem ? {} : { casDaTra: [] })),
    ...(Array.isArray(hc.phuLucThamChieu) && hc.phuLucThamChieu.length
      ? {
          phuLucThamChieu: hc.phuLucThamChieu.map((p) => ({
            phuLuc: p.phuLuc,
            cas: p.cas,
            tenVi: p.tenVi,
            ...(p.nguongKg ? { nguongKg: p.nguongKg } : {}),
          })),
        }
      : {}),
  };
}

function createLegalDocsCollector({ compact = false } = {}) {
  const docsByKey = new Map();
  const registerDoc = (rawCode, info = {}, depth = 0) => {
    const code = chuanMaVanBanGon(rawCode);
    if (!code) return null;
    const reg = registryLookup(code);
    const canonicalCode = reg?.soHieu || code;
    const key = khoaVanBanChuan(canonicalCode);
    if (!key) return null;
    const existing = docsByKey.get(key) || { code: canonicalCode };
    if (!existing.titleVi && !info.skipTitle) {
      const fullTitle = info.titleVi || reg?.ten || (!compact ? getDocByCode(canonicalCode)?.titleVi : null) || null;
      if (fullTitle) existing.titleVi = compact ? clipGon(fullTitle, 48) : fullTitle;
    }
    if (!existing.status && (info.status || reg?.tinhTrang)) existing.status = info.status || reg.tinhTrang;
    if (!existing.effectiveFrom && (info.effectiveFrom || reg?.hieuLucTu)) existing.effectiveFrom = info.effectiveFrom || reg.hieuLucTu;
    if (!existing.expiredFrom && (info.expiredFrom || reg?.hetHieuLucTu)) existing.expiredFrom = info.expiredFrom || reg.hetHieuLucTu;
    const partials = reg ? rutPhamViBaiBoMotPhan(reg, { compact }) : [];
    const allowFullRep = !reg || laThayTheToanBoThucSu(reg);
    const rep = allowFullRep
      ? (info.replacedBy?.length ? info.replacedBy : (reg ? thayTheToanBoVanBan(reg) : []))
      : [];
    if (!existing.replacedBy && rep.length) existing.replacedBy = [...new Set(rep)];
    if (!existing.partialRepeals && partials.length) existing.partialRepeals = partials;
    if (!compact && !existing.ministryCode && (info.ministryCode || reg?.coQuan)) existing.ministryCode = info.ministryCode || reg.coQuan;
    if (!compact && !existing.url) {
      const u = info.url || reg?.url || getDocByCode(canonicalCode)?.url || null;
      if (u) existing.url = u;
    }
    docsByKey.set(key, existing);
    if (!compact && depth === 0 && existing.replacedBy) {
      for (const repCode of existing.replacedBy) {
        registerDoc(repCode, {}, 1);
      }
    }
    return existing.code;
  };
  return { docsByKey, registerDoc };
}

function buildLegalDocsTable(payload, { compact = false, rawListings = null } = {}) {
  const { docsByKey, registerDoc } = createLegalDocsCollector({ compact });
  for (const d of Array.isArray(payload.legalDocs) ? payload.legalDocs : []) {
    if (!d?.code) continue;
    registerDoc(d.code, {
      titleVi: d.titleVi,
      status: d.status,
      effectiveFrom: d.effectiveFrom,
      expiredFrom: d.expiredFrom,
      replacedBy: d.replacedBy,
      ministryCode: d.ministryCode,
      url: d.url,
    });
  }
  const basisCitations = payload.legalBasisRegistry?.citations
    || (payload.policyByHs ? registryReview(payload.policyByHs)?.citations : null)
    || [];
  for (const c of basisCitations) {
    if (!c) continue;
    registerDoc(c.soHieu || c.cited, {
      titleVi: c.ten,
      status: c.tinhTrang,
      effectiveFrom: c.hieuLucTu,
      expiredFrom: c.hetHieuLucTu,
      replacedBy: thayTheToanBoVanBan(c),
      ministryCode: c.coQuan,
      url: c.url,
    });
  }
  for (const item of payload.policyBasisReview?.items || []) {
    if (!item) continue;
    for (const rep of item.replacedBy || []) {
      if (!rep?.code) continue;
      registerDoc(rep.code, {
        titleVi: rep.ten,
        status: rep.tinhTrang,
        effectiveFrom: rep.effectiveDate,
        ministryCode: rep.ministry,
        url: rep.url,
      });
    }
  }
  const listingsSrc = Array.isArray(rawListings)
    ? [...rawListings, ...(Array.isArray(payload.hsListings) ? payload.hsListings : [])]
    : (Array.isArray(payload.hsListings) ? payload.hsListings : []);
  for (const l of listingsSrc) {
    registerDoc(l.soHieu, {
      titleVi: l.ten,
      status: l.tinhTrang,
      effectiveFrom: l.effectiveFrom,
      expiredFrom: l.effectiveTo,
      ministryCode: l.coQuan,
      url: l.url,
    });
  }
  for (const m of Array.isArray(payload.policyByName) ? payload.policyByName : []) {
    registerDoc(m.soHieu, { titleVi: m.tenVanBan || m.ten, ministryCode: m.coQuan });
  }
  for (const l of Array.isArray(payload.policyLines) ? payload.policyLines : []) {
    if (!l || typeof l !== 'object') continue;
    for (const b of l.canCuDaThay?.boi || []) registerDoc(b);
    const rawText = String(l.text || '');
    if (l.rule === 'CS_VB_HET_HIEU_LUC' || /\bthay\s+b[ởo]i\b/iu.test(rawText)) {
      for (const m of rawText.matchAll(RE_THAY_BOI_DOAN)) {
        for (const found of vanBanQuanLyFromText(m[1])) registerDoc(found);
        for (const t of trichSoHieu(m[1])) registerDoc(t.raw);
      }
    }
    if (l.soHieu) registerDoc(l.soHieu);
    for (const found of vanBanQuanLyFromText(rawText)) registerDoc(found);
    if (l.rule === 'CS_CAN_CU_DA_THAY' || l.rule === 'CS_VB_HET_HIEU_LUC') {
      for (const t of trichSoHieu(rawText)) registerDoc(t.raw);
    }
  }
  for (const d of payload.warnings?.legalDocs || []) {
    if (d?.code) registerDoc(d.code, { expiredFrom: d.expiredFrom, replacedBy: d.replacedBy, url: d.url });
  }
  for (const c of payload.warnings?.legalCitations || []) {
    if (c?.code) registerDoc(c.code, { titleVi: c.titleVi, expiredFrom: c.expiredFrom, replacedBy: c.replacedBy, url: c.url });
  }
  for (const s of payload.warnings?.staleEnrichmentDocs || []) {
    if (s?.code) registerDoc(s.code, { expiredFrom: s.expiredFrom, replacedBy: s.replacedBy });
  }
  for (const ma of payload.vanBanQuanLy || []) registerDoc(ma);
  for (const ma of payload.nghiaVuHoaChat?.canCuHienHanh || []) registerDoc(ma);
  for (const ma of payload.bvmtDetail?.legalBasis || []) registerDoc(ma, { skipTitle: true });
  for (const f of payload.fta?.danhSach || []) {
    const vb = typeof f?.canCu === 'string' ? f.canCu : f?.canCu?.vanBan;
    if (vb) registerDoc(vb, { effectiveFrom: f.canCu?.hieuLuc, skipTitle: true });
  }
  if (payload.canCu && typeof payload.canCu === 'object') {
    for (const key of ['tt', 'mfn', 'vat', 'acfta', 'bvmt']) {
      const vb = payload.canCu[key]?.vanBan;
      if (!vb) continue;
      for (const found of vanBanQuanLyFromText(vb)) registerDoc(found, { skipTitle: true });
    }
  }
  for (const p of Array.isArray(payload.policyProcedures) ? payload.policyProcedures : []) {
    if (!p?.legalBasis) continue;
    for (const found of vanBanQuanLyFromText(p.legalBasis)) registerDoc(found, { skipTitle: true });
  }
  return [...docsByKey.values()];
}

/**
 * Ánh xạ gọn thuần cho kết quả `buildTaxLookup` / `GET /api/tax?gon=1` (#3086).
 * Không đột biến đầu vào; khử trùng bảng `legalDocs` đúng 1 lần theo số hiệu văn bản chuẩn hóa,
 * giữ đủ thuế suất, ưu đãi, căn cứ, chính sách nguyên văn; bỏ khối Gemini `warnings`, lặp đường dẫn và `AI_CHUA_KIEM`.
 */
function mapTaxPayloadGon(payload) {
  // Bản gọn vào chatbot: trần 6.000 ký tự, chừa 100 cho lớp vỏ của Cổng. Quá trần thì bớt theo bậc: 1 bỏ tên và ngày của văn bản, 2 thôi kể tên hàng của bảng,
  // chỉ nói bao nhiêu mục. Bớt hết vẫn quá thì giữ bậc 1: mất tên hàng mà không lọt trần là mất không.
  if (!payload?.found) return dungBanGon(payload, 0);
  const dai = (b) => JSON.stringify(b).length;
  const ban = [];
  for (const bac of [0, 1, 2]) {
    ban.push(dungBanGon(payload, bac));
    if (dai(ban[bac]) <= 5900) return ban[bac];
  }
  return ban.find((b) => dai(b) <= 6000) || ban[1];
}

function dungBanGon(payload, bac) {
  if (!payload || typeof payload !== 'object') return payload;

  if (!payload.found) {
    if (!payload.isSubheading) return payload;
    const rawRel = Array.isArray(payload.relatedHsCodes) ? payload.relatedHsCodes : [];
    const vatCounts = new Map();
    const relVats = rawRel.map((r) => compactVatReductionObj(r?.vatReduction));
    for (const vc of relVats) {
      if (!vc) continue;
      const key = JSON.stringify(vc);
      const prev = vatCounts.get(key);
      vatCounts.set(key, { count: (prev ? prev.count : 0) + 1, obj: vc });
    }
    let sharedVatKey = null;
    let sharedVatObj = null;
    let bestCount = 0;
    for (const [k, entry] of vatCounts.entries()) {
      if (entry.count > bestCount) {
        bestCount = entry.count;
        sharedVatKey = k;
        sharedVatObj = entry.obj;
      }
    }
    if (bestCount < 2) {
      sharedVatKey = null;
      sharedVatObj = null;
    }

    const relatedHsCodes = rawRel.map((r, idx) => {
      const vc = relVats[idx];
      const item = {
        hsCode: r.hsCode,
        nameVi: r.nameVi,
        ...(r.nameEn ? { nameEn: r.nameEn } : {}),
        ...(r.unitVi ? { unitVi: r.unitVi } : {}),
        taxNkTt: r.taxNkTt ?? null,
        taxNkPreferential: r.taxNkPreferential ?? null,
        ...(r.mfnTemporary ? { mfnTemporary: r.mfnTemporary } : {}),
        ...(r.mfnTemporaryNote ? { mfnTemporaryNote: r.mfnTemporaryNote } : {}),
        ...(r.tariffQuota ? { tariffQuota: hanNgachGon(r.tariffQuota) } : {}),
        taxAcfta: r.taxAcfta ?? null,
        ...(r.acfta
          ? {
              acfta: {
                available: typeof r.acfta.available === 'boolean' ? r.acfta.available : null,
                ...(r.acfta.mauCO ? { mauCO: r.acfta.mauCO } : {}),
                ...(r.acfta.needsReview ? { needsReview: true } : {}),
                forOrigin: compactAcftaForOrigin(r.acfta.forOrigin),
              },
            }
          : {}),
        ...(r.fta
          ? {
              fta: {
                xuatXu: r.fta.xuatXu,
                mfn: r.fta.mfn,
                totNhat: r.fta.totNhat
                  ? cauGon({
                      fta: r.fta.totNhat.fta,
                      co: r.fta.totNhat.co,
                      rate: r.fta.totNhat.rate,
                      ...(r.fta.totNhat.higherThanMfn ? { higherThanMfn: true } : {}),
                      ...(r.fta.totNhat.needsReview ? { needsReview: true } : {}),
                      ...(r.tariffQuota && r.fta.totNhat.noteVi ? { noteVi: r.fta.totNhat.noteVi } : {}),
                      ...(r.fta.totNhat.canCu ? { docCode: chuanMaVanBanGon(r.fta.totNhat.canCu) } : {}),
                    }, true)
                  : null,
              },
            }
          : {}),
        taxVat: r.taxVat ?? null,
        ...(r.taxBvmt ? { taxBvmt: r.taxBvmt } : {}),
        ...(r.bvmtDetail ? { bvmtDetail: r.bvmtDetail } : {}),
        ...(r.canCu ? { canCu: r.canCu } : {}),
        policyLevel: r.policyLevel || 'NONE',
        hasActionablePolicy: Boolean(r.hasActionablePolicy),
        hasPolicyWarning: Boolean(r.hasPolicyWarning),
        ...(r.policyStatus ? { policyStatus: r.policyStatus } : {}),
      };
      if (sharedVatKey) {
        if (!vc) item.vatReduction = null;
        else if (JSON.stringify(vc) !== sharedVatKey) item.vatReduction = vc;
      } else if (vc) {
        item.vatReduction = vc;
      }
      return item;
    });

    return {
      found: false,
      gon: true,
      isSubheading: true,
      subheading: payload.subheading,
      origin: payload.origin,
      totalSubcodes: payload.totalSubcodes,
      message: payload.message,
      ...(payload.subheadingPath ? { subheadingPath: payload.subheadingPath } : {}),
      ...(payload.tariff
        ? {
            tariff: {
              ...(payload.tariff.version ? { version: payload.tariff.version } : {}),
              ...(payload.tariff.effectiveFrom || payload.tariff.effectiveDate
                ? { effectiveFrom: payload.tariff.effectiveFrom || payload.tariff.effectiveDate }
                : {}),
              ...(payload.tariff.verifiedAt || payload.tariff.lastCheckedAt
                ? { verifiedAt: payload.tariff.verifiedAt || payload.tariff.lastCheckedAt }
                : {}),
              ...(payload.tariff.freshness ? { freshness: payload.tariff.freshness } : {}),
            },
          }
        : {}),
      ...(payload.ftaNoteVi ? { ftaNoteVi: payload.ftaNoteVi } : {}),
      ...(payload.usedMachineryPolicy ? { usedMachineryPolicy: {
        applicable: payload.usedMachineryPolicy.applicable,
        inScope: payload.usedMachineryPolicy.inScope,
        condition: payload.usedMachineryPolicy.condition,
        reasonVi: payload.usedMachineryPolicy.reasonVi,
        legalBasis: payload.usedMachineryPolicy.legalBasis,
      } } : {}),
      ...(sharedVatObj ? { vatReduction: sharedVatObj } : {}),
      relatedHsCodes,
    };
  }

  // Bảng `legalDocs` khử trùng 1 lần duy nhất theo số hiệu văn bản chuẩn hóa.
  const { docsByKey, registerDoc } = createLegalDocsCollector({ compact: true });

  // Gom nguồn văn bản theo thứ tự giàu siêu dữ liệu trước.
  const basisCitations = payload.legalBasisRegistry?.citations
    || (payload.policyByHs ? registryReview(payload.policyByHs)?.citations : null)
    || [];
  for (const c of basisCitations) {
    if (!c) continue;
    registerDoc(c.soHieu || c.cited, {
      titleVi: c.ten,
      status: c.tinhTrang,
      effectiveFrom: c.hieuLucTu,
      expiredFrom: c.hetHieuLucTu,
      replacedBy: thayTheToanBoVanBan(c),
      ministryCode: c.coQuan,
    });
  }

  const normHeadingCmp = (s) => String(s || '')
    .replace(/\([^()]{1,40}\)/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const headingTextPrefix = normHeadingCmp(payload.breadcrumb?.duongDanNguyenVan?.vi?.[0] || '').slice(0, 32);

  const namePrefixCmp = normHeadingCmp(String(payload.nameVi || '').replace(/^[-\s–]+/, '')).slice(0, 32);

  const seenListingKey = new Map();
  const compactListings = [];
  for (const l of Array.isArray(payload.hsListings) ? payload.hsListings : []) {
    if (!l || l.active === false) continue;
    const docCode = registerDoc(l.soHieu, {
      titleVi: l.ten,
      status: l.tinhTrang,
      effectiveFrom: l.effectiveFrom,
      expiredFrom: l.effectiveTo,
      ministryCode: l.coQuan,
    }) || l.soHieu;
    const rawCond = String(l.dieuKien || '').replace(/\s+/g, ' ').trim();
    const rawMoTa = String(l.moTa || '').replace(/\s+/g, ' ').trim();
    const normMoTaCmp = normHeadingCmp(rawMoTa);
    const isHeadingCopy = Boolean(
      (headingTextPrefix.length >= 20 && rawMoTa.length >= 25 && normMoTaCmp.startsWith(headingTextPrefix))
      || (namePrefixCmp.length >= 12 && normMoTaCmp.startsWith(namePrefixCmp)),
    );
    // Dòng của văn bản đã hết hiệu lực: điều kiện ghi trọn, mô tả dài thì bỏ thay vì cắt, giữ bản gọn dưới 6.000 ký tự.
    const boMoTa = isHeadingCopy || (l.expiredFrom !== undefined && rawMoTa.length > 90);
    const itemTextVi = rawMoTa && !boMoTa ? clipGon(rawMoTa, 90) : undefined;
    const normDk = normDieuKienKey(rawCond);
    const dieuKien = rawCond ? (l.loaiTacDong === 'PHONG_VE_THUONG_MAI' ? rawCond
      // Dòng đã hết hiệu lực ghi trọn điều kiện, chỉ bớt vế chuyển tiếp đã qua hạn.
      : l.expiredFrom !== undefined ? rawCond.replace(/;[^;]*chuyển tiếp đến hết[^;]*/iu, '') : clipGon(rawCond, 90)) : undefined;
    const groupKey = `${khoaVanBanChuan(docCode)}|${l.match?.level || ''}|${l.phuLuc || ''}|${l.flag || l.level || l.loaiTacDong || ''}|${itemTextVi || ''}|${l.table?.verified === false ? '0' : '1'}`;
    if (seenListingKey.has(groupKey)) {
      const existing = seenListingKey.get(groupKey);
      if (dieuKien && normDk && !existing._dkKeys.has(normDk)) {
        existing._dkKeys.add(normDk);
        const cu = existing.obj.dieuKien || '';
        // Cùng câu chỉ khác chữ cuối ("… theo cam kết WTO", "… CPTPP") thì câu ghi một lần; trùng hẳn thì không chép lại.
        const cau = dieuKien.slice(0, dieuKien.lastIndexOf(' ') + 1);
        if (!cu) existing.obj.dieuKien = dieuKien;
        else if (cau.length > 20 && cu.split('; ').pop().startsWith(cau)) existing.obj.dieuKien = cu.endsWith(dieuKien) ? cu : `${cu}, ${dieuKien.slice(cau.length)}`;
        else existing.obj.dieuKien = `${cu}; ${dieuKien}`;
      }
      continue;
    }
    const obj = {
      docCode,
      ...(l.match?.level ? { matchLevel: l.match.level } : {}),
      ...(l.phuLuc ? { appendixVi: l.phuLuc } : {}),
      ...(itemTextVi ? { itemTextVi } : {}),
      ...(dieuKien ? { dieuKien } : {}),
      ...(l.expiredFrom !== undefined ? { expiredFrom: l.expiredFrom } : {}),
      ...(l.flag ? { flag: l.flag } : {}),
      ...(l.level ? { level: l.level } : (l.loaiTacDong ? { actionType: l.loaiTacDong } : {})),
      // Lễ tân in "theo danh mục trích, chưa đối chiếu bản gốc" từ cờ này — không được rơi ở hình dạng gọn.
      ...(l.table?.verified === false ? { tableVerified: false } : {}),
    };
    const dkKeys = new Set();
    if (normDk) dkKeys.add(normDk);
    seenListingKey.set(groupKey, { obj, _dkKeys: dkKeys });
    compactListings.push(obj);
  }

  const compactPolicyByName = (Array.isArray(payload.policyByName) ? payload.policyByName : []).map((m) => {
    const docCode = registerDoc(m.soHieu, {
      titleVi: m.tenVanBan || m.ten,
      ministryCode: m.coQuan,
    });
    return {
      docCode: docCode || m.soHieu,
      ...(m.level ? { level: m.level } : {}),
      ...(m.cumTu ? { matchedPhrase: m.cumTu } : {}),
      ...(m.canCu ? { basisVi: m.canCu } : {}),
      ...(m.ghiChu ? { noteVi: m.ghiChu } : {}),
    };
  });

  const unverifiedListingDocKeys = new Set();
  for (const l of Array.isArray(payload.hsListings) ? payload.hsListings : []) {
    if (l?.table?.verified !== false) continue;
    const k = khoaVanBanChuan(chuanMaVanBanGon(l.soHieu) || l.soHieu);
    if (k) unverifiedListingDocKeys.add(k);
  }

  const cauRa = inChuBang(payload.policyLines, bac === 2);
  const compactPolicyLines = (Array.isArray(payload.policyLines) ? payload.policyLines : []).map((l, i) => {
    const codes = [];
    const replacementCodes = [];
    const seenCited = new Set();
    const seenRep = new Set();
    const repKeys = new Set();

    const addRepCode = (raw) => {
      const c = registerDoc(raw);
      if (!c) return;
      const k = khoaVanBanChuan(c);
      repKeys.add(k);
      if (seenRep.has(k)) return;
      seenRep.add(k);
      replacementCodes.push(c);
    };
    const addCitedCode = (raw) => {
      const c = registerDoc(raw);
      if (!c) return;
      const k = khoaVanBanChuan(c);
      if (repKeys.has(k) || seenCited.has(k)) return;
      seenCited.add(k);
      codes.push(c);
    };

    for (const b of l.canCuDaThay?.boi || []) addRepCode(b);
    const rawText = String(l.text || '');
    if (l.rule === 'CS_VB_HET_HIEU_LUC' || /\bthay\s+b[ởo]i\b/iu.test(rawText)) {
      for (const m of rawText.matchAll(RE_THAY_BOI_DOAN)) {
        for (const found of vanBanQuanLyFromText(m[1])) addRepCode(found);
        for (const t of trichSoHieu(m[1])) addRepCode(t.raw);
      }
    }

    if (l.soHieu) addCitedCode(l.soHieu);
    for (const found of vanBanQuanLyFromText(rawText)) addCitedCode(found);
    if (l.rule === 'CS_CAN_CU_DA_THAY' || l.rule === 'CS_VB_HET_HIEU_LUC') {
      for (const t of trichSoHieu(rawText)) addCitedCode(t.raw);
    }

    const cond = l.dieuKienMoTa || l.dieuKien || null;
    const condAlreadyInText = Boolean(l[CHU_BANG]?.them || (bac === 2 && RE_CHI_DEM.test(cauRa[i].text)) || (cond && String(cauRa[i].text || '').includes(cond)));
    const revByName = Boolean(l.reviewByName || l.canDoiChieuTenHang);
    const isUnverifiedTable = Boolean(
      l.table?.verified === false
      || (
        l.source === 'oz-wiki-plhq'
        && l.rule !== 'LISTING_KDTV_SOAT_BANG'
        && l.soHieu
        && unverifiedListingDocKeys.has(khoaVanBanChuan(l.soHieu))
      ),
    );
    return {
      text: cauRa[i].text,
      level: l.level,
      rule: l.rule,
      ...(codes.length ? { docCodes: codes } : {}),
      ...(replacementCodes.length ? { docCodesThayThe: replacementCodes } : {}),
      ...(cond && !condAlreadyInText ? { conditionVi: cond } : {}),
      ...(revByName ? { reviewByName: true } : {}),
      ...(isUnverifiedTable && bac < 2 ? { chuaDoiChieu: true } : {}),
    };
  });

  // Tránh lặp nguyên văn `itemTextVi` trong `hsListings` khi cùng số hiệu đã nêu nguyên văn trong `policyLines`.
  const policyTextByDoc = new Map();
  for (const pl of compactPolicyLines) {
    const joined = `${pl.text || ''} ${pl.conditionVi || ''}`;
    for (const c of pl.docCodes || []) {
      const k = khoaVanBanChuan(c);
      policyTextByDoc.set(k, `${policyTextByDoc.get(k) || ''} ${joined}`);
    }
  }
  for (const item of compactListings) {
    if (!item.itemTextVi) continue;
    const docPolicyText = policyTextByDoc.get(khoaVanBanChuan(item.docCode)) || '';
    if (docPolicyText && (docPolicyText.includes(item.itemTextVi.replace(/…$/u, '')) || (bac === 2 && RE_CHI_DEM.test(docPolicyText)))) {
      delete item.itemTextVi;
    }
  }
  if (bac === 2 && compactListings.length > 1) {
    const kNhom = (x) => `${khoaVanBanChuan(x.docCode)}|${x.matchLevel || ''}|${x.appendixVi || ''}|${x.actionType || ''}`;
    const nhomCo = new Map();
    for (const x of compactListings) nhomCo.set(kNhom(x), (nhomCo.get(kNhom(x)) || 0) + 1);
    for (let i = compactListings.length - 1; i >= 0; i -= 1) {
      const x = compactListings[i];
      const key = kNhom(x);
      if ((nhomCo.get(key) || 0) > 1 && !x.itemTextVi && !x.dieuKien && !x.expiredFrom && x.tableVerified === undefined) {
        compactListings.splice(i, 1);
        nhomCo.set(key, nhomCo.get(key) - 1);
      }
    }
  }

  for (const ma of payload.vanBanQuanLy || []) {
    registerDoc(ma);
  }
  if (payload.nghiaVuHoaChat && Array.isArray(payload.nghiaVuHoaChat.canCuHienHanh)) {
    for (const ma of payload.nghiaVuHoaChat.canCuHienHanh) {
      registerDoc(ma);
    }
  }
  if (payload.bvmtDetail && Array.isArray(payload.bvmtDetail.legalBasis)) {
    for (const ma of payload.bvmtDetail.legalBasis) {
      registerDoc(ma, { skipTitle: true });
    }
  }

  let compactFta = null;
  if (payload.fta && typeof payload.fta === 'object') {
    const mapFtaItem = (f) => {
      if (!f || typeof f !== 'object') return null;
      const docCode = f.canCu?.vanBan
        ? registerDoc(f.canCu.vanBan, { effectiveFrom: f.canCu.hieuLuc, skipTitle: true })
        : null;
      return {
        fta: f.fta,
        co: f.co,
        rate: f.rate,
        ...(f.higherThanMfn ? { higherThanMfn: true } : {}),
        ...(f.needsReview ? { needsReview: true } : {}),
        ...((f.higherThanMfn || f.needsReview) && f.noteVi ? { noteVi: f.noteVi } : {}),
        ...(docCode ? { docCode } : {}),
      };
    };
    compactFta = {
      xuatXu: payload.fta.xuatXu,
      mfn: payload.fta.mfn,
      totNhat: payload.fta.totNhat ? cauGon(mapFtaItem(payload.fta.totNhat), true) : null,
      ...(payload.fta.ghiChu ? { ghiChu: 'Cần đạt ROO và C/O hợp lệ.' } : {}),
      danhSach: (Array.isArray(payload.fta.danhSach) ? payload.fta.danhSach : []).map((f) => cauGon(mapFtaItem(f))).filter(Boolean),
    };
  }

  if (payload.canCu && typeof payload.canCu === 'object') {
    for (const key of ['tt', 'mfn', 'vat', 'acfta', 'bvmt']) {
      const vb = payload.canCu[key]?.vanBan;
      if (!vb) continue;
      for (const found of vanBanQuanLyFromText(vb)) registerDoc(found, { skipTitle: true });
    }
  }

  // Nếu có nhiều văn bản trên cùng một mã (> 8), lược `titleVi` dài và `effectiveFrom` để giữ `legalDocs` gọn dưới trần 6.000 ký tự.
  if (docsByKey.size > 8 || bac) {
    for (const d of docsByKey.values()) {
      delete d.titleVi;
      if (docsByKey.size > 8 || d.status !== 'CHUA_CO_HIEU_LUC') delete d.effectiveFrom;
      if (docsByKey.size > 8 && d.status === 'CON_HIEU_LUC' && !d.expiredFrom && !d.replacedBy && !d.partialRepeals) delete d.status;
      if (Array.isArray(d.partialRepeals)) {
        // Phần bãi bỏ đã tới ngày thì bớt ngày (bản đầy đủ vẫn có), nhường chỗ cho vế chuyển tiếp; chưa tới ngày thì giữ.
        d.partialRepeals = d.partialRepeals.map(({ effectiveFrom, ...p }) => ({
          ...p, ...(p.scopeVi ? { scopeVi: gonPhamVi(p.scopeVi) } : {}), ...(effectiveFrom > ngayVN() ? { effectiveFrom } : {}),
        }));
      }
    }
  }

  let compactBreadcrumb = null;
  if (payload.breadcrumb && typeof payload.breadcrumb === 'object') {
    const b = payload.breadcrumb;
    const nv = b.duongDanNguyenVan;
    const nvCompact = nv && typeof nv === 'object' && Array.isArray(nv.vi) ? { vi: nv.vi } : nv;
    const trailVi = Array.isArray(b.trail) ? b.trail.join(' > ') : String(b.trail || '');
    compactBreadcrumb = {
      ...(nvCompact ? { duongDanNguyenVan: nvCompact } : { trailVi }),
      isResidual: Boolean(b.isResidual),
    };
  }

  const w = payload.warnings && typeof payload.warnings === 'object' ? payload.warnings : null;
  const policyFlags = {
    requiresLicense: Boolean(w?.requiresLicense || payload.nghiaVuHoaChat?.trackB_danhMucNd24?.customsBlocking),
    requiresInspection: Boolean(w?.requiresInspection),
    requiresQuarantine: Boolean(w?.requiresQuarantine),
    dualUseControl: Boolean(w?.dualUseControl),
  };

  const ministries = (Array.isArray(payload.ministries) ? payload.ministries : []).map((m) => ({
    code: m.code,
    fullNameVi: m.fullNameVi,
  }));

  const legalDocs = [...docsByKey.values()];

  return {
    found: true,
    gon: true,
    hsCode: payload.hsCode,
    nameVi: payload.nameVi,
    nameEn: payload.nameEn,
    ...(payload.nameZh ? { nameZh: payload.nameZh } : {}),
    ...(payload.nameZh === '其他' && payload.nameZhCha ? { nameZhCha: payload.nameZhCha } : {}),
    unitVi: payload.unitVi,
    ...(payload.phienBan ? { phienBan: payload.phienBan } : {}),
    ...(payload.tariff
      ? {
          tariff: {
            ...(payload.tariff.version ? { version: payload.tariff.version } : {}),
            ...(payload.tariff.effectiveFrom || payload.tariff.effectiveDate
              ? { effectiveFrom: payload.tariff.effectiveFrom || payload.tariff.effectiveDate }
              : {}),
            ...(payload.tariff.verifiedAt || payload.tariff.lastCheckedAt
              ? { verifiedAt: payload.tariff.verifiedAt || payload.tariff.lastCheckedAt }
              : {}),
            ...(payload.tariff.freshness ? { freshness: payload.tariff.freshness } : {}),
          },
        }
      : {}),
    taxNkTt: payload.taxNkTt ?? null,
    taxNkPreferential: payload.taxNkPreferential ?? null,
    ...(payload.mfnTemporary ? { mfnTemporary: payload.mfnTemporary } : {}),
    ...(payload.mfnTemporaryNote ? { mfnTemporaryNote: payload.mfnTemporaryNote } : {}),
    ...(payload.tariffQuota ? { tariffQuota: hanNgachGon(payload.tariffQuota) } : {}),
    ...(payload.mappedHs ? { mappedHs: payload.mappedHs } : {}),
    taxAcfta: payload.taxAcfta ?? null,
    ...(payload.acfta
      ? {
          acfta: {
            available: typeof payload.acfta.available === 'boolean' ? payload.acfta.available : null,
            ...(payload.acfta.mauCO ? { mauCO: payload.acfta.mauCO } : {}),
            ...(payload.acfta.nam ? { nam: payload.acfta.nam } : {}),
            ...(payload.acfta.needsReview ? { needsReview: true } : {}),
            forOrigin: compactAcftaForOrigin(payload.acfta.forOrigin),
          },
        }
      : {}),
    ...(compactFta ? { fta: compactFta } : {}),
    taxVat: payload.taxVat ?? null,
    ...(payload.vatReduction ? { vatReduction: compactVatReductionObj(payload.vatReduction) } : {}),
    ...(payload.taxBvmt ? { taxBvmt: payload.taxBvmt } : {}),
    ...(payload.bvmtDetail ? { bvmtDetail: compactBvmtDetail(payload.bvmtDetail) } : {}),
    ...(payload.canCu ? { canCu: payload.canCu } : {}),
    // Lễ tân đọc canCuChiTiet trước canCu (có ngày hiệu lực), siblingHsCodes để nêu mã anh em cạnh mã "Loại khác".
    ...(payload.canCuChiTiet && typeof payload.canCuChiTiet === 'object' ? { canCuChiTiet: payload.canCuChiTiet } : {}),
    ...(Array.isArray(payload.siblingHsCodes) && payload.siblingHsCodes.length ? { siblingHsCodes: [...payload.siblingHsCodes] } : {}),
    ...(compactBreadcrumb ? { breadcrumb: compactBreadcrumb } : {}),
    hasPolicyWarning: Boolean(payload.hasPolicyWarning),
    hasActionablePolicy: Boolean(payload.hasActionablePolicy),
    policyLevel: payload.policyLevel || 'NONE',
    policyStatus: payload.policyStatus || null,
    policyCheckStatus: payload.policyCheckStatus || null,
    // Chỉ giữ trạng thái (vd OUTDATED_BASIS: chính sách còn dẫn văn bản cũ); chi tiết đã nằm trong policyLines + legalDocs.
    ...(payload.policyBasisStatus || payload.policyBasisReview?.status
      ? { policyBasisStatus: payload.policyBasisStatus || payload.policyBasisReview.status }
      : {}),
    ...(payload.policyNoteVi ? { policyNoteVi: payload.policyNoteVi } : {}),
    ...(payload.policyNoteSeverity ? { policyNoteSeverity: payload.policyNoteSeverity } : {}),
    ...(Array.isArray(payload.vanBanQuanLy) && !(bac === 2 && docsByKey.size) ? { vanBanQuanLy: [...payload.vanBanQuanLy] } : {}),
    ...(bac === 2 && compactPolicyLines.length ? {} : { policyByHs: payload.policyByHs ?? null }),
    ...(compactPolicyLines.length ? {} : (payload.policyByHsHienHanh ? { policyByHsHienHanh: payload.policyByHsHienHanh } : {})),
    ...(compactPolicyLines.length ? { policyLines: compactPolicyLines } : {}),
    ...(compactListings.length ? { hsListings: compactListings } : {}),
    ...(compactPolicyByName.length ? { policyByName: compactPolicyByName } : {}),
    ...(payload.nghiaVuHoaChatTheoMa && !(bac === 2 && payload.nghiaVuHoaChat) ? { nghiaVuHoaChatTheoMa: payload.nghiaVuHoaChatTheoMa } : {}),
    ...(payload.nghiaVuHoaChat ? { nghiaVuHoaChat: compactNghiaVuHoaChat(payload.nghiaVuHoaChat, { chiDem: bac === 2 }) } : {}),
    ...(payload.nghiaVuChat ? { nghiaVuChat: payload.nghiaVuChat } : {}),
    ...(payload.usedMachineryPolicy ? { usedMachineryPolicy: {
      applicable: payload.usedMachineryPolicy.applicable,
      inScope: payload.usedMachineryPolicy.inScope,
      condition: payload.usedMachineryPolicy.condition,
      reasonVi: payload.usedMachineryPolicy.reasonVi,
      legalBasis: payload.usedMachineryPolicy.legalBasis,
    } } : {}),
    ...(w?.kdtvSoatBang ? { kdtvSoatBang: w.kdtvSoatBang } : {}),
    policyFlags,
    ministries,
    legalDocs,
  };
}

/**
 * Ánh xạ gọn thuần cho nhánh `resource === 'hs_tree'` của `GET /api/tree?gon=1|compact=1` (#3086).
 * Giữ hợp đồng `test-2792-2794-tree-compact-phai-doc.mjs`; chỉ mở bậc kế tiếp khi nút có con
 * (không đổ 100 nút `anhEm` cùng cấp chương/nhóm), chỉ giữ `anhEm` (tối đa 20) khi nút là lá.
 */
function mapTreePayloadGon(ctx) {
  if (!ctx || typeof ctx !== 'object' || !ctx.node) return ctx;
  const { node, parent = null, ancestors = [], siblings = [], children = [], loaiKhac = null, labelOf, taxData: taxMap = {} } = ctx;
  const getLabel = typeof labelOf === 'function' ? labelOf : (x) => x?.tenVi || x?.tenEn || x?.id || '';
  const nutGon = (x) => {
    const ten = getLabel(x);
    const tenVi = x.tenVi || null;
    return {
      id: x.id,
      cap: x.cap,
      ten,
      ...(tenVi && tenVi !== ten ? { tenVi } : {}),
      ...(x.cap === 8 ? { mfn: taxMap[x.id]?.mfn ?? null, loaiKhac: Boolean(x.loaiKhac), gach: x.gach } : {}),
      ...(x.suyRa ? { suyRa: true } : {}),
    };
  };

  const allChildren = Array.isArray(children) ? children.filter(Boolean) : [];
  const allSiblings = Array.isArray(siblings) ? siblings.filter(Boolean) : [];
  const hasChildren = allChildren.length > 0;
  const cleanLk = loaiKhac ? stripAiChuaKiemDeep(loaiKhac) : null;

  return {
    found: true,
    hs: node.id,
    compact: true,
    nut: nutGon(node),
    duongDan: (Array.isArray(ancestors) ? ancestors : []).map(nutGon),
    cha: parent ? nutGon(parent) : null,
    ...(hasChildren
      ? { soAnhEm: allSiblings.length }
      : {
          anhEm: allSiblings.slice(0, 20).map(nutGon),
          ...(allSiblings.length > 20 ? { anhEmConLai: allSiblings.length - 20 } : {}),
        }),
    con: allChildren.slice(0, 200).map(nutGon),
    ...(allChildren.length > 200 ? { conConLai: allChildren.length - 200 } : {}),
    ...(cleanLk ? { loaiKhac: cleanLk } : {}),
  };
}

function compactCanCuPhapLy(cc) {
  if (!cc || typeof cc !== 'object') return cc;
  const out = {};
  if (cc.vanBan && typeof cc.vanBan === 'object') {
    out.vanBan = {
      ...(cc.vanBan.soHieu ? { soHieu: cc.vanBan.soHieu } : {}),
      ...(cc.vanBan.hieuLucTu ? { hieuLucTu: cc.vanBan.hieuLucTu } : {}),
    };
  }
  if (cc.trangThai !== undefined) out.trangThai = cc.trangThai;
  if (Array.isArray(cc.cacBuoc)) {
    out.cacBuoc = cc.cacBuoc.map((b) => {
      const step = {
        buoc: b.buoc,
        ...(Array.isArray(b.canCu) ? { canCu: [...b.canCu] } : {}),
        ...(b.trangThai ? { trangThai: b.trangThai } : {}),
        ...(b.canDung !== undefined ? { canDung: b.canDung } : {}),
      };
      if (Array.isArray(b.taiLieu)) {
        step.taiLieu = b.taiLieu.map((t) => ({
          id: t.id,
          trangThai: t.trangThai,
          ...(t.nhom ? { nhom: t.nhom } : {}),
          ...(Array.isArray(t.yKien) && t.yKien.length ? { yKien: t.yKien } : {}),
        }));
      }
      return step;
    });
  }
  if (Array.isArray(cc.luuYPhapLy) && cc.luuYPhapLy.length) {
    out.luuYPhapLy = cc.luuYPhapLy.map((l) => ({ ...l }));
  }
  if (cc.disclaimer) out.disclaimer = cc.disclaimer;
  return out;
}

/**
 * Ánh xạ gọn thuần cho phản hồi `POST /api/classify?gon=1` (#3086).
 * Giữ nguyên toàn bộ trường hợp đồng (`docs/hop-dong/ket-qua-phan-loai.md`) để `laMaChac(full) === laMaChac(gon)`
 * và giữ đủ `nextAction.questions[]` mục 3.1; bỏ các khối nội bộ/trùng lặp và `AI_CHUA_KIEM`.
 */
function mapClassifyPayloadGon(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const out = { gon: true };

  if (payload.status !== undefined) out.status = payload.status;
  if (payload.trangThaiPhanLoai !== undefined) out.trangThaiPhanLoai = payload.trangThaiPhanLoai;
  if (payload.canCuPhapLy) out.canCuPhapLy = compactCanCuPhapLy(payload.canCuPhapLy);
  if (payload.nextAction !== undefined) out.nextAction = stripAiChuaKiemDeep(payload.nextAction);
  if (payload.results !== undefined) out.results = stripAiChuaKiemDeep(payload.results);
  if (Array.isArray(payload.missing) && payload.missing.length) out.missing = payload.missing; // lý do của nextAction.duDuKien: false
  if (payload.review !== undefined) out.review = { ...payload.review };
  if (payload.girRulesApplied !== undefined) out.girRulesApplied = payload.girRulesApplied;
  if (payload.girDisclaimer !== undefined) out.girDisclaimer = payload.girDisclaimer;
  if (payload.ecus !== undefined) out.ecus = payload.ecus;
  if (payload.confusionWarning) out.confusionWarning = { ...payload.confusionWarning };
  if (payload.resolver && payload.resolver.status !== 'NOT_APPLICABLE') out.resolver = { ...payload.resolver };
  if (payload.decisionAdvisory) out.decisionAdvisory = payload.decisionAdvisory;
  // Lễ tân (zalo-bot packs/hs/ma-tham-khao.js) đọc nhóm ứng viên + mã tiền lệ để nêu "mã tham khảo" khi chưa chốt:
  // chỉ giữ mã nhóm và cặp { hs, ozCount }, bỏ mọi trường khác của mục tiền lệ.
  if (payload.candidates && typeof payload.candidates === 'object') {
    const heads = (Array.isArray(payload.candidates.headings) ? payload.candidates.headings : [])
      .map((h) => (h && typeof h === 'object' ? h.code4 || h.code || null : h))
      .filter((h) => typeof h === 'string' && h);
    const tienLe = (Array.isArray(payload.candidates.precedentCodes) ? payload.candidates.precedentCodes : [])
      .filter((x) => x && typeof x === 'object' && x.hs)
      .map((x) => ({ hs: x.hs, ...(x.ozCount != null ? { ozCount: x.ozCount } : {}) }));
    if (heads.length || tienLe.length) out.candidates = { headings: heads, precedentCodes: tienLe };
  }

  if (payload.dossier && typeof payload.dossier === 'object') {
    const d = {};
    if (payload.dossier.product !== undefined) d.product = payload.dossier.product;
    if (payload.dossier.declarationOptions !== undefined) d.declarationOptions = stripAiChuaKiemDeep(payload.dossier.declarationOptions);
    if (payload.dossier.supplier !== undefined) d.supplier = payload.dossier.supplier;
    if (Object.keys(d).length > 0) out.dossier = d;
  }

  if (payload.degraded !== undefined) out.degraded = payload.degraded;
  if (payload.crossCheck?.secondDegraded === true) out.crossCheck = { secondDegraded: true };
  if (payload.llmError) out.llmError = payload.llmError;

  if (payload.engine && typeof payload.engine === 'object') {
    const eng = {};
    if (payload.engine.provider !== undefined) eng.provider = payload.engine.provider;
    if (payload.engine.tier !== undefined) eng.tier = payload.engine.tier;
    if (payload.engine.error) eng.error = payload.engine.error;
    if (Object.keys(eng).length > 0) out.engine = eng;
  }

  if (payload.ghepChuoi && typeof payload.ghepChuoi === 'object') {
    const gc = payload.ghepChuoi;
    out.ghepChuoi = {
      chang: gc.chang ?? null,
      loiRa: gc.loiRa ?? null,
      lyDo: gc.lyDo ?? null,
      nhomConLai: Array.isArray(gc.nhomConLai) ? [...gc.nhomConLai] : [],
      ...(Array.isArray(gc.duKienTuMoDau) && gc.duKienTuMoDau.length ? { duKienTuMoDau: gc.duKienTuMoDau } : {}),
      ...(Array.isArray(gc.dapAnDieuKien) && gc.dapAnDieuKien.length ? { dapAnDieuKien: gc.dapAnDieuKien } : {}),
      ...(gc.goiYTiepTheo ? { goiYTiepTheo: gc.goiYTiepTheo } : {}),
      soLuotDaDung: gc.soLuotDaDung ?? 0,
    };
  }

  if (payload.cached !== undefined) out.cached = payload.cached;
  if (payload.khoDapAn !== undefined) out.khoDapAn = payload.khoDapAn;
  if (payload.phienBanDuLieu !== undefined) out.phienBanDuLieu = payload.phienBanDuLieu;
  if (payload.engineVersion !== undefined) out.engineVersion = payload.engineVersion;
  if (payload.onDinh !== undefined) out.onDinh = payload.onDinh;
  if (payload.onDinhCanCu !== undefined) out.onDinhCanCu = payload.onDinhCanCu;
  if (Array.isArray(payload.usage)) out.usage = payload.usage;
  if (payload.ms !== undefined) out.ms = payload.ms;

  return out;
}

/**
 * Ánh xạ gọn thuần cho phản hồi chính `POST /api/describe?gon=1` (#3086).
 * Giữ đủ câu khai ECUS, `declaration` (chỉ trường có giá trị), `descriptionMeta`, `compliance` gọn,
 * `trademarkRisk` gọn và `policyByHs`; bỏ `fullText`, `fieldSpec`/`chapterFields` và bảng mẫu lớn
 * (hạch toán `usage` do handler `api/describe.js` gắn riêng cho khoá dịch vụ).
 */
function mapDescribePayloadGon(payload) {
  if (!payload || typeof payload !== 'object') return payload;

  const hsCode = payload.hsCode || payload.contextUsed?.hsCode || null;
  const policyByHs = payload.policyByHs !== undefined
    ? payload.policyByHs
    : (payload.contextUsed?.policyByHs ?? null);

  let declaration = null;
  if (payload.declaration && typeof payload.declaration === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(payload.declaration)) {
      if (hasCompactVal(v)) clean[k] = v;
    }
    declaration = clean;
  }

  let descriptionMeta = null;
  if (payload.descriptionMeta && typeof payload.descriptionMeta === 'object') {
    const dm = payload.descriptionMeta;
    descriptionMeta = {
      length: dm.length,
      maxLength: dm.maxLength,
      truncated: Boolean(dm.truncated),
      ...(Array.isArray(dm.dropped) && dm.dropped.length ? { dropped: [...dm.dropped] } : {}),
      ...(Array.isArray(dm.thieuTruong) && dm.thieuTruong.length ? { thieuTruong: dm.thieuTruong } : {}),
      ...(dm.banNhapCoGhiChu ? { banNhapCoGhiChu: dm.banNhapCoGhiChu } : {}),
    };
  }

  let compliance = null;
  if (payload.compliance && typeof payload.compliance === 'object') {
    const c = payload.compliance;
    const warnings = Array.isArray(c.warnings)
      ? c.warnings.map((w) => ({
          ...(w.code ? { code: w.code } : {}),
          ...(w.field ? { field: w.field } : {}),
          ...(w.severity ? { severity: w.severity } : {}),
          message: w.message || w.messageVi || '',
        }))
      : [];
    compliance = {
      level: c.level,
      score: c.score,
      valid: Boolean(c.valid !== undefined ? c.valid : c.passesCustomsAudit),
      ...(Array.isArray(c.missingRequired) && c.missingRequired.length ? { missingRequired: [...c.missingRequired] } : {}),
      ...(warnings.length ? { warnings } : {}),
    };
  }

  let trademarkRisk = null;
  if (payload.trademarkRisk && typeof payload.trademarkRisk === 'object') {
    const tr = payload.trademarkRisk;
    const matched = Boolean(tr.matched);
    trademarkRisk = {
      matched,
      riskLevel: tr.riskLevel || 'NONE',
      ...(matched && tr.summary ? { summary: tr.summary } : {}),
      ...(matched && Array.isArray(tr.matches) && tr.matches.length
        ? {
            matches: tr.matches.slice(0, 3).map((m) => ({
              mark: m.mark,
              ...(m.riskLevel ? { riskLevel: m.riskLevel } : {}),
              ...(m.status ? { status: m.status } : {}),
              ...(m.source ? { source: m.source } : {}),
              ...(m.customsRecorded !== undefined ? { customsRecorded: Boolean(m.customsRecorded) } : {}),
            })),
          }
        : {}),
    };
  }

  return {
    gon: true,
    hsCode,
    customsDescription: payload.customsDescription ?? null,
    ...(declaration ? { declaration } : {}),
    ...(descriptionMeta ? { descriptionMeta } : {}),
    ...(compliance ? { compliance } : {}),
    ...(trademarkRisk ? { trademarkRisk } : {}),
    policyByHs,
    ...(payload.degraded ? { degraded: true } : {}),
    ...(payload.llmError ? { llmError: payload.llmError } : {}),
    ...(payload.ms !== undefined ? { ms: payload.ms } : {}),
  };
}

function compactPolicyProcedureItem(p) {
  if (!p || typeof p !== 'object') return p;
  const docs = Array.isArray(p.documents) ? p.documents.slice(0, 4).filter(Boolean) : [];
  const exemptions = Array.isArray(p.exemptions) ? p.exemptions.slice(0, 4).filter(Boolean) : [];
  return {
    code: p.code,
    label: p.labelShort || p.label,
    ...(p.ministry ? { ministry: p.ministry } : {}),
    ...(p.severity ? { severity: p.severity } : {}),
    ...(p.conditional ? { conditional: true } : {}),
    ...(p.matchedRaw ? { matchedRaw: clipGon(p.matchedRaw, 180) } : {}),
    ...(p.legalBasis ? { legalBasis: clipBienCauGon(p.legalBasis, 520) } : {}),
    ...(exemptions.length ? { exemptions: exemptions.map((e) => clipBienCauGon(e, 180)) } : {}),
    ...(p.notes ? { notes: clipBienCauGon(p.notes, 320) } : {}),
    ...(docs.length ? { documents: docs.map((d) => clipGon(d, 200)) } : {}),
    ...(p.onFail ? { onFail: clipGon(p.onFail, 200) } : {}),
  };
}

/**
 * Ánh xạ gọn thuần cho phản hồi `GET /api/policy-procedures?gon=1|compact=1` (#3226).
 * Giữ nguyên kết luận, cảnh báo điều kiện, miễn/rủi ro `exemptions`, lưu ý trọng yếu `notes`,
 * căn cứ pháp lý (không cắt giữa danh sách văn bản), hồ sơ cốt lõi và hậu quả;
 * bỏ `matchPatterns`, trường mô tả trùng lặp và thêm liên kết `chiTietDayDu`.
 */
function mapPolicyProceduresPayloadGon(payload, { fullUrl = '/api/policy-procedures' } = {}) {
  if (!payload || typeof payload !== 'object') return payload;
  if (payload.code && payload.found) {
    const docs = Array.isArray(payload.documents) ? payload.documents.slice(0, 6).filter(Boolean) : [];
    const exemptions = Array.isArray(payload.exemptions) ? payload.exemptions.slice(0, 4).filter(Boolean) : [];
    return {
      found: true,
      gon: true,
      code: payload.code,
      label: payload.label,
      ...(payload.labelShort ? { labelShort: payload.labelShort } : {}),
      ...(payload.ministry ? { ministry: payload.ministry } : {}),
      ...(payload.ministryLabel ? { ministryLabel: payload.ministryLabel } : {}),
      ...(payload.trigger ? { trigger: clipGon(payload.trigger, 240) } : {}),
      ...(docs.length ? { documents: docs } : {}),
      ...(payload.estimatedDays ? { estimatedDays: { min: payload.estimatedDays.min, max: payload.estimatedDays.max } } : {}),
      ...(payload.estimatedCost ? { estimatedCost: clipGon(payload.estimatedCost, 120) } : {}),
      ...(payload.agency ? { agency: clipGon(payload.agency, 200) } : {}),
      ...(payload.legalBasis ? { legalBasis: clipBienCauGon(payload.legalBasis, 520) } : {}),
      ...(exemptions.length ? { exemptions: exemptions.map((e) => clipBienCauGon(e, 180)) } : {}),
      ...(payload.notes ? { notes: clipBienCauGon(payload.notes, 320) } : {}),
      ...(payload.severity ? { severity: payload.severity } : {}),
      ...(payload.onFail ? { onFail: clipGon(payload.onFail, 220) } : {}),
      chiTietDayDu: fullUrl,
    };
  }
  if (payload.hsCode !== undefined) {
    const used = payload.usedMachineryPolicy;
    const procedures = Array.isArray(payload.procedures)
      ? payload.procedures.map(compactPolicyProcedureItem)
      : [];
    return {
      gon: true,
      hsCode: payload.hsCode,
      ...(payload.condition !== undefined ? { condition: payload.condition } : {}),
      ...(payload.applicable !== undefined ? { applicable: payload.applicable } : {}),
      ...(payload.conditional !== undefined ? { conditional: payload.conditional } : {}),
      ...(payload.askConditionVi ? { askConditionVi: payload.askConditionVi } : {}),
      ...(Array.isArray(payload.conditionOptions) ? { conditionOptions: payload.conditionOptions } : {}),
      ...(Array.isArray(payload.legalBasis) ? { legalBasis: payload.legalBasis } : {}),
      ...(used && used.reasonVi ? { usedMachineryReasonVi: used.reasonVi } : {}),
      total: payload.total ?? procedures.length,
      procedures,
      chiTietDayDu: fullUrl,
    };
  }
  const list = Array.isArray(payload.procedures)
    ? payload.procedures.map((p) => ({
        code: p.code,
        label: p.labelShort || p.label,
        ...(p.ministry ? { ministry: p.ministry } : {}),
        ...(p.severity ? { severity: p.severity } : {}),
        ...(p.legalBasis ? { legalBasis: clipBienCauGon(p.legalBasis, 200) } : {}),
      }))
    : [];
  return {
    gon: true,
    total: payload.total ?? list.length,
    procedures: list,
    chiTietDayDu: fullUrl,
  };
}

module.exports = {
  mapTaxRecord,
  mapTaxLookup,
  mapSearchResult,
  laThamSoGon,
  mapSearchPayloadGon,
  mapTaxPayloadGon,
  mapTreePayloadGon,
  mapClassifyPayloadGon,
  mapDescribePayloadGon,
  mapPolicyProceduresPayloadGon,
  buildLegalDocsTable,
};
