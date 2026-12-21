#!/usr/bin/env node
/**
 * scripts/do-hoi-quy-phan-hoi.mjs — Bộ đo hồi quy tất định từ phản hồi người dùng (#3085).
 *
 * Đặc tính bắt buộc:
 *   - 0 lượt gọi LLM, 0 gọi mạng, 0 ghi đĩa (chỉ ghi tệp JSON khi truyền --json=<đường-dẫn>).
 *   - Gọi trực tiếp các mô-đun thật trong kho (tax, search, describe, tree, conflicts, precedents,
 *     so_tay_phan_biet, hop_dong_cau_hoi, ghep_chuoi, doc_tra_loi_bo_sung).
 *   - Ca đánh dấu canLlm=true (congCu=classify_llm) trả CAN_LLM_KHONG_CHAY_CI, không chạy trong CI.
 *   - Hai lần chạy liên tiếp cho đầu ra văn bản và JSON trùng nhau từng byte (không gắn dấu thời gian).
 *
 * Dùng:
 *   node scripts/do-hoi-quy-phan-hoi.mjs
 *   node scripts/do-hoi-quy-phan-hoi.mjs --json=/duong-dan/ket-qua.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

export const TEP_MAC_DINH = path.join(GOC, 'data', 'bo-chuan', 'phan-hoi-nguoi-dung.jsonl');

export const LOAI_LOI_HOP_LE = Object.freeze([
  'CHINH_SACH_SAI_MUC',
  'HOI_LAP_HOAC_THUA',
  'TIM_MA_LAC_DE',
  'THIEU_CAP_NHAM_HOAC_TIEN_LE',
  'MO_TA_ROI_THONG_SO',
  'DAU_RA_QUA_LON',
  'PHAN_LOAI_SAI_HOAC_TREO',
]);

export const CONG_CU_HOP_LE = Object.freeze([
  'tax',
  'search',
  'describe',
  'tree',
  'conflicts',
  'precedents',
  'so_tay_phan_biet',
  'hop_dong_cau_hoi',
  'ghep_chuoi',
  'doc_tra_loi_bo_sung',
  'classify_llm',
]);

export const THE_NGUON_BAT_BUOC = Object.freeze([
  279, 2776, 2791, 2792, 2794, 2824, 2956, 2957, 3067, 3072, 3080,
]);

const RE_PHAN_TRAM = new RegExp(String.fromCharCode(37), 'g');
const sachChu = (s) => String(s ?? '').replace(RE_PHAN_TRAM, ' phần trăm').replace(/\|/g, '/').replace(/\r?\n/g, ' ').trim();

let _mods = null;
function napMoDun() {
  if (_mods) return _mods;
  // Vô hiệu hóa ghi nhật ký truy cập trước khi nạp api/search.js để bảo đảm 0 ghi đĩa.
  const accessLog = require(path.join(GOC, 'lib', 'access-log.js'));
  accessLog.appendAccess = () => {};

  _mods = {
    buildTaxLookup: require(path.join(GOC, 'lib', 'tax-lookup.js')).buildTaxLookup,
    plhq: require(path.join(GOC, 'lib', 'plhq-registry.js')),
    searchHandler: require(path.join(GOC, 'api', 'search.js')),
    datasetHandler: require(path.join(GOC, 'api', 'dataset.js')),
    notesHandler: require(path.join(GOC, 'api', 'notes.js')),
    phaiDoc: require(path.join(GOC, 'lib', 'do-thi', 'phai-doc.js')).phaiDoc,
    conflictsData: require(path.join(GOC, 'lib', 'data.js')).conflictsData,
    confusionPairs: require(path.join(GOC, 'lib', 'confusion-pairs.js')),
    bangTrangThai: require(path.join(GOC, 'lib', 'bang-trang-thai-phan-loai.js')),
    describeProduct: require(path.join(GOC, 'lib', 'describe-core.js')).describeProduct,
    validateDeclaration: require(path.join(GOC, 'lib', 'declaration-validator.js')).validateDeclaration,
    timMaHang: require(path.join(GOC, 'lib', 'truong-dac-thu.js')).timMaHang,
    hts: require(path.join(GOC, 'lib', 'hoi-theo-so-tay.js')),
    st: require(path.join(GOC, 'lib', 'so-tay-gates.js')),
    hd: require(path.join(GOC, 'lib', 'hop-dong-cau-hoi.js')),
    noiGhepChuoi: require(path.join(GOC, 'lib', 'tri-thuc', 'noi-ghep-chuoi.js')),
    docTraLoi: require(path.join(GOC, 'lib', 'doc-tra-loi-bo-sung.js')),
    timTruoc: require(path.join(GOC, 'lib', 'tim-truoc.js')),
    pn6VatLieuTroi: require(path.join(GOC, 'lib', 'pn6-vat-lieu-troi.js')),
    kiemTruocChot: require(path.join(GOC, 'lib', 'kiem-truoc-chot.js')),
  };
  return _mods;
}

async function goiHandlerGet(handler, url, query) {
  let status = 200;
  let body = null;
  const headers = {};
  const res = {
    statusCode: 200,
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
    getHeader(k) { return headers[String(k).toLowerCase()]; },
    removeHeader(k) { delete headers[String(k).toLowerCase()]; },
    status(c) { status = c; this.statusCode = c; return this; },
    json(j) { body = j; return this; },
    end() { return this; },
  };
  await handler({ method: 'GET', url, query: { ...query }, headers: {} }, res);
  return { status, body, jsonChars: JSON.stringify(body ?? null).length };
}

export function docBoCa(duongDan = TEP_MAC_DINH) {
  const raw = fs.readFileSync(duongDan, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line, idx) => {
    try {
      return JSON.parse(line);
    } catch (e) {
      throw new Error(`Dòng ${idx + 1} không phải JSON hợp lệ: ${e.message}`);
    }
  });
}

function kiemTax(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'plhq') {
    const r = M.plhq.lookup(dauVao.soHieu);
    const dk = dieuKienDat.legalDocValid || {};
    if (dk.found && !r) loi.push(`không thấy ${dauVao.soHieu} trong plhq-registry`);
    if (r && dk.tinhTrang && r.tinhTrang !== dk.tinhTrang) {
      loi.push(`tinhTrang=${r.tinhTrang} (kỳ vọng ${dk.tinhTrang})`);
    }
    if (r && Array.isArray(dk.noBiSuaDoiBoi)) {
      const ds = Array.isArray(r.biSuaDoiBoi) ? r.biSuaDoiBoi : [];
      for (const cam of dk.noBiSuaDoiBoi) {
        if (ds.some((x) => String(x).includes(cam))) loi.push(`biSuaDoiBoi vẫn chứa ${cam}`);
      }
    }
    return loi;
  }

  if (dauVao.mode === 'plhq_multi') {
    const dk = dieuKienDat.legalDocValid || {};
    const thieu = [];
    for (const s of dauVao.soHieuList || []) {
      if (!M.plhq.lookup(s)) thieu.push(s);
    }
    if (dk.allFound && thieu.length > 0) loi.push(`thiếu trong plhq-registry: ${thieu.join(', ')}`);
    return loi;
  }

  const r = M.buildTaxLookup(dauVao.hs, {
    ...(dauVao.origin ? { origin: dauVao.origin } : {}),
    ...(dauVao.name ? { name: dauVao.name } : {}),
    ...(dauVao.purpose ? { purpose: dauVao.purpose } : {}),
  });
  const jsonStr = JSON.stringify(r);

  if (dieuKienDat.notPolicyLevel && r.policyLevel === dieuKienDat.notPolicyLevel) {
    const blk = (r.policyLines || []).filter((l) => l.level === 'BLOCKING').map((l) => l.soHieu || l.rule || 'BLOCKING');
    loi.push(`policyLevel=${r.policyLevel} (${blk.slice(0, 3).join(', ')})`);
  }
  if (Array.isArray(dieuKienDat.noBlockingByDoc)) {
    const blkLines = (r.policyLines || []).filter((l) => l.level === 'BLOCKING');
    for (const doc of dieuKienDat.noBlockingByDoc) {
      if (blkLines.some((l) => String(l.soHieu || '').includes(doc) || String(l.text || '').includes(doc))) {
        loi.push(`vẫn BLOCKING theo ${doc}`);
      }
    }
  }
  if (dieuKienDat.noOutdatedBlocking) {
    const outdated = r.policyBasisReview?.status === 'OUTDATED_BASIS'
      || (Array.isArray(r.policyBasisReview?.outdated) && r.policyBasisReview.outdated.length > 0);
    if (outdated && r.policyLevel === 'BLOCKING') {
      loi.push(`vẫn giữ BLOCKING dù policyBasisReview=${r.policyBasisReview?.status || 'OUTDATED'}`);
    }
  }
  if (dieuKienDat.noDuplicatePolicyByHsDoc) {
    const doc = dieuKienDat.noDuplicatePolicyByHsDoc;
    const text = String(r.policyByHs || '');
    const count = text.split(doc).length - 1;
    if (count > 1) loi.push(`policyByHs lặp ${doc} ${count} lần`);
  }
  if (Array.isArray(dieuKienDat.noWarningSummarySubstrings)) {
    const summary = String(r.warnings?.summary || '');
    for (const sub of dieuKienDat.noWarningSummarySubstrings) {
      if (summary.toLowerCase().includes(sub.toLowerCase())) {
        loi.push(`warnings.summary vẫn chứa "${sub}"`);
      }
    }
  }
  if (dieuKienDat.licenseConsistentWithBlocking) {
    const coGiayPhepBo = (r.warnings?.ministries || []).some((m) => Array.isArray(m.licenseTypes) && m.licenseTypes.length > 0);
    if (r.policyLevel === 'BLOCKING' && coGiayPhepBo && r.warnings?.requiresLicense === false) {
      loi.push('mâu thuẫn requiresLicense=false dù BLOCKING và bộ quản lý yêu cầu giấy phép');
    }
  }
  if (Array.isArray(dieuKienDat.noTextSubstrings)) {
    for (const sub of dieuKienDat.noTextSubstrings) {
      if (jsonStr.includes(sub)) loi.push(`đầu ra vẫn chứa "${sub}"`);
    }
  }
  if (dieuKienDat.mfnCanCuConsistent) {
    const a = String(r.canCu?.mfn?.vanBan || r.canCu?.mfn || '');
    const b = String(r.canCuChiTiet?.mfn?.vanBan || '');
    const reSo = /\d+\/\d{4}\/[A-ZĐ-]+/i;
    const maA = reSo.exec(a)?.[0] || '';
    const maB = reSo.exec(b)?.[0] || '';
    if (!maA || !maB || maA !== maB) {
      loi.push(`lệch căn cứ MFN: canCu="${a}" vs canCuChiTiet="${b}"`);
    }
  }
  if (typeof dieuKienDat.isSubheadingWithSubcodesMin === 'number') {
    const n = Array.isArray(r.relatedHsCodes) ? r.relatedHsCodes.length : 0;
    const duThue = n >= dieuKienDat.isSubheadingWithSubcodesMin
      && r.relatedHsCodes.every((x) => x.taxNkPreferential !== undefined);
    if (!r.isSubheading || !duThue) {
      loi.push(`phân nhóm 6 số chỉ có ${n} dòng con có thuế (kỳ vọng >= ${dieuKienDat.isSubheadingWithSubcodesMin})`);
    }
  }
  if (Array.isArray(dieuKienDat.mustHavePolicySubstrings)) {
    const linesStr = JSON.stringify(r.policyLines || []);
    for (const sub of dieuKienDat.mustHavePolicySubstrings) {
      if (!linesStr.includes(sub)) loi.push(`policyLines thiếu "${sub}"`);
    }
  }
  if (Array.isArray(dieuKienDat.mustHaveAnyPolicySubstrings)) {
    const scopeStr = JSON.stringify({
      policyLines: r.policyLines,
      policyByHs: r.policyByHs,
      vanBanQuanLy: r.vanBanQuanLy,
      warnings: r.warnings,
    });
    if (!dieuKienDat.mustHaveAnyPolicySubstrings.some((sub) => scopeStr.includes(sub))) {
      loi.push(`không thấy cảnh báo nào trong [${dieuKienDat.mustHaveAnyPolicySubstrings.join(', ')}]`);
    }
  }
  if (typeof dieuKienDat.maxJsonChars === 'number' && jsonStr.length > dieuKienDat.maxJsonChars) {
    loi.push(`độ dài JSON ${jsonStr.length} > trần ${dieuKienDat.maxJsonChars}`);
  }
  if (Array.isArray(dieuKienDat.breadcrumbMustContain) || Array.isArray(dieuKienDat.breadcrumbMustNotContain)) {
    const bc = (r.breadcrumb?.duongDanNguyenVan?.vi || []).join(' > ');
    for (const s of dieuKienDat.breadcrumbMustContain || []) {
      if (!bc.includes(s)) loi.push(`breadcrumb thiếu "${s}"`);
    }
    for (const s of dieuKienDat.breadcrumbMustNotContain || []) {
      if (bc.includes(s)) loi.push(`breadcrumb chứa nhánh sai "${s}"`);
    }
  }
  if (dieuKienDat.ftaNumericRate) {
    const { fta, expected } = dieuKienDat.ftaNumericRate;
    const item = (r.fta?.danhSach || []).find((x) => x.fta === fta);
    if (!item || typeof item.rate !== 'number' || item.rate !== expected) {
      loi.push(`FTA ${fta} rate=${JSON.stringify(item?.rate)} (kỳ vọng số ${expected})`);
    }
  }
  if (Array.isArray(dieuKienDat.noVanBanQuanLy)) {
    const ds = Array.isArray(r.vanBanQuanLy) ? r.vanBanQuanLy : [];
    for (const vb of dieuKienDat.noVanBanQuanLy) {
      if (ds.some((x) => String(x).includes(vb))) loi.push(`vanBanQuanLy vẫn chứa ${vb}`);
    }
  }
  if (Array.isArray(dieuKienDat.noPolicyNoteSubstrings)) {
    const note = sachChu(r.policyNoteVi || '');
    for (const sub of dieuKienDat.noPolicyNoteSubstrings) {
      if (note.toLowerCase().includes(String(sub).toLowerCase())) loi.push(`policyNoteVi vẫn chứa "${sub}"`);
    }
  }
  if (dieuKienDat.bvmtCheck && typeof dieuKienDat.bvmtCheck === 'object') {
    const b = dieuKienDat.bvmtCheck;
    const d = r.bvmtDetail || null;
    if (b.mustExist === true && !d) loi.push('thiếu bvmtDetail');
    if (b.mustExist === false && d) loi.push(`lại có bvmtDetail=${JSON.stringify(d.category || d.code)}`);
    if (d) {
      if (b.expectedStatus && d.status !== b.expectedStatus) loi.push(`bvmtDetail.status=${d.status} (kỳ vọng ${b.expectedStatus})`);
      if (b.expectedRateValue !== undefined && d.rateValue !== b.expectedRateValue) loi.push(`bvmtDetail.rateValue=${d.rateValue} (kỳ vọng ${b.expectedRateValue})`);
      if (b.expectedUnit && d.unit !== b.expectedUnit) loi.push(`bvmtDetail.unit=${d.unit} (kỳ vọng ${b.expectedUnit})`);
      if (b.requireMultiLayerFormula && !String(d.multiLayerFormulaVi || '').trim()) loi.push('bvmtDetail thiếu multiLayerFormulaVi');
      if (b.requireExemptionSubstring) {
        const exText = JSON.stringify(d.exemptions || []);
        if (!exText.includes(b.requireExemptionSubstring)) loi.push(`bvmtDetail.exemptions thiếu "${b.requireExemptionSubstring}"`);
      }
      if (Array.isArray(b.mustIncludeDocs)) {
        const docs = Array.isArray(d.legalBasis) ? d.legalBasis : [];
        for (const doc of b.mustIncludeDocs) {
          if (!docs.some((x) => String(x).includes(doc))) loi.push(`bvmtDetail.legalBasis thiếu ${doc}`);
        }
      }
    }
  }
  return loi;
}

async function kiemSearch(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];
  if (dauVao.mode === 'tim_truoc_pn6') {
    const prevEnv = {
      HS_TIM_TRUOC: process.env.HS_TIM_TRUOC,
      HS_TIEN_XU_LY: process.env.HS_TIEN_XU_LY,
      HS_PN6_VAT_LIEU_TROI: process.env.HS_PN6_VAT_LIEU_TROI,
    };
    let kqTim = null;
    try {
      process.env.HS_TIM_TRUOC = 'on';
      process.env.HS_TIEN_XU_LY = dauVao.tienXuLy ? 'on' : 'off';
      process.env.HS_PN6_VAT_LIEU_TROI = 'on';
      kqTim = await M.timTruoc.timTruoc(dauVao.raw || {});
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    const pn6List = kqTim?.tomTat?.pn6?.[dauVao.heading4] || [];
    const goiY = M.pn6VatLieuTroi.goiYPn6TheoVatLieu(dauVao.heading4, dauVao.raw || {}).map((x) => x.pn6);
    const hop = [...new Set([...pn6List, ...goiY])];
    for (const p of dieuKienDat.mustIncludePn6 || []) {
      if (!hop.includes(p)) loi.push(`pn6[${dauVao.heading4}] thiếu ${p} (nhận [${hop.join(', ')}])`);
    }
    for (const p of dieuKienDat.mustNotIncludePn6 || []) {
      if (pn6List.includes(p) || goiY.includes(p)) loi.push(`pn6[${dauVao.heading4}] vẫn lẫn ${p}`);
    }
    if (dauVao.contradictCondition) {
      const checked = M.kiemTruocChot.kiemDieuKien([dauVao.contradictCondition], dauVao.topHs || '39232990');
      if (checked[0]?.status === 'MET') loi.push('kiemDieuKien vẫn giữ MET cho điều kiện mâu thuẫn bằng chứng vật liệu trội');
    }
    return loi;
  }
  const res = await goiHandlerGet(M.searchHandler, '/api/search', {
    q: dauVao.q,
    limit: String(dauVao.limit ?? 15),
  });
  if (res.status !== 200 || !res.body) {
    return [`HTTP ${res.status} từ /api/search`];
  }
  const results = Array.isArray(res.body.results) ? res.body.results : [];
  const codes = results.map((x) => String(x.hsCode || ''));
  const topK = Number(dieuKienDat.topK || 3);
  const topCodes = codes.slice(0, topK);

  if (dieuKienDat.mustIncludePrefix) {
    if (!topCodes.some((c) => c.startsWith(dieuKienDat.mustIncludePrefix))) {
      loi.push(`top ${topK} [${topCodes.join(', ')}] không có tiền tố ${dieuKienDat.mustIncludePrefix}`);
    }
  }
  if (dieuKienDat.noTopKPrefix) {
    if (topCodes.some((c) => c.startsWith(dieuKienDat.noTopKPrefix))) {
      loi.push(`top ${topK} [${topCodes.join(', ')}] vẫn dính tiền tố cấm ${dieuKienDat.noTopKPrefix}`);
    }
  }
  if (Array.isArray(dieuKienDat.noAnyPrefix)) {
    const dinh = codes.filter((c) => dieuKienDat.noAnyPrefix.some((p) => c.startsWith(p)));
    if (dinh.length > 0) loi.push(`kết quả dính mã rác [${dinh.slice(0, 5).join(', ')}]`);
  }
  if (dieuKienDat.noResolvedDecisionHs) {
    const hit = (res.body.decisions || []).find(
      (d) => d.status === 'RESOLVED' && String(d.hsCode || '') === dieuKienDat.noResolvedDecisionHs,
    );
    if (hit) loi.push(`decisions tự chốt RESOLVED ${dieuKienDat.noResolvedDecisionHs}`);
  }
  if (Array.isArray(dieuKienDat.noClarifyingQuestionSubstrings)) {
    const qs = Array.isArray(res.body.clarifyingQuestionsVi) ? res.body.clarifyingQuestionsVi : [];
    for (const sub of dieuKienDat.noClarifyingQuestionSubstrings) {
      if (qs.some((q) => String(q).includes(sub))) {
        loi.push(`clarifyingQuestionsVi vẫn hỏi "${sub}"`);
      }
    }
  }
  if (typeof dieuKienDat.maxJsonChars === 'number' && res.jsonChars > dieuKienDat.maxJsonChars) {
    loi.push(`độ dài JSON ${res.jsonChars} > trần ${dieuKienDat.maxJsonChars}`);
  }
  return loi;
}

async function kiemDescribe(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'validate') {
    const v = M.validateDeclaration(dauVao.declaration, dauVao.hsCode);
    const warns = (v.warnings || []).map((w) => w.code);
    for (const code of dieuKienDat.noWarningCodes || []) {
      if (warns.includes(code)) loi.push(`validateDeclaration vẫn cảnh báo ${code}`);
    }
    if (dieuKienDat.mustDetectModel) {
      const got = M.timMaHang(dauVao.declaration?.tenHang || '');
      if (got !== dieuKienDat.mustDetectModel) {
        loi.push(`timMaHang=${JSON.stringify(got)} (kỳ vọng "${dieuKienDat.mustDetectModel}")`);
      }
    }
    return loi;
  }

  const out = await M.describeProduct({
    hsCode: dauVao.hsCode,
    validateOnly: true,
    declaration: dauVao.declaration,
  });
  if (out.status !== 200 || !out.json) return [`describeProduct status=${out.status}`];
  const text = String(out.json.customsDescription || '');
  const warns = (out.json.compliance?.warnings || []).map((w) => w.code);

  if (typeof dieuKienDat.maxLength === 'number' && text.length > dieuKienDat.maxLength) {
    loi.push(`độ dài ECUS ${text.length} > ${dieuKienDat.maxLength}`);
  }
  for (const sub of dieuKienDat.mustContainSubstrings || []) {
    if (!text.includes(sub)) loi.push(`mô tả ECUS làm rơi "${sub}"`);
  }
  for (const sub of dieuKienDat.noSubstrings || []) {
    if (text.toLowerCase().includes(sub.toLowerCase())) loi.push(`mô tả ECUS vẫn chứa "${sub}"`);
  }
  for (const code of dieuKienDat.noWarningCodes || []) {
    if (warns.includes(code)) loi.push(`còn cảnh báo ${code}`);
  }
  return loi;
}

async function kiemTree(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'phai_doc') {
    const r = M.phaiDoc(dauVao.hs);
    const str = JSON.stringify(r ?? null);
    for (const sub of dieuKienDat.mustContainSubstrings || []) {
      if (!str.includes(sub)) loi.push(`phaiDoc(${dauVao.hs}) thiếu "${sub}"`);
    }
    return loi;
  }

  if (dauVao.mode === 'notes') {
    const q = { hs: dauVao.hs };
    if (dauVao.nutLuat !== undefined) q.nutLuat = String(dauVao.nutLuat);
    const res = await goiHandlerGet(M.notesHandler, '/api/notes', q);
    if (res.status !== 200 || !res.body) return [`HTTP ${res.status} từ /api/notes`];
    const str = JSON.stringify(res.body);
    if (typeof dieuKienDat.headingNoteViMinLen === 'number') {
      const heading = (res.body.chain || []).find((c) => c.level === 'HEADING');
      const len = String(heading?.noteVi || '').trim().length;
      if (len < dieuKienDat.headingNoteViMinLen) {
        loi.push(`HEADING.noteVi dài ${len} < ${dieuKienDat.headingNoteViMinLen}`);
      }
    }
    for (const sub of dieuKienDat.noTextSubstrings || []) {
      if (str.includes(sub)) loi.push(`notes vẫn chứa "${sub}"`);
    }
    if (typeof dieuKienDat.maxJsonChars === 'number' && res.jsonChars > dieuKienDat.maxJsonChars) {
      loi.push(`độ dài JSON notes ${res.jsonChars} > trần ${dieuKienDat.maxJsonChars}`);
    }
    return loi;
  }

  if (dauVao.mode === 'gir') {
    const res = await goiHandlerGet(M.datasetHandler, '/api/gir', { resource: 'gir' });
    if (res.status !== 200 || !res.body) return [`HTTP ${res.status} từ /api/gir`];
    const n = Array.isArray(res.body.rules) ? res.body.rules.length : 0;
    if (n < (dieuKienDat.minRules || 6)) loi.push(`số quy tắc GIR=${n} < ${dieuKienDat.minRules || 6}`);
    return loi;
  }

  const q = { resource: 'hs_tree', hs: dauVao.hs };
  if (dauVao.compact !== undefined) q.compact = String(dauVao.compact);
  const res = await goiHandlerGet(M.datasetHandler, '/api/tree', q);
  if (res.status !== 200 || !res.body) return [`HTTP ${res.status} từ /api/tree`];
  if (dieuKienDat.mustBeCompact && res.body.compact !== true) {
    loi.push('compact không bằng true');
  }
  if (typeof dieuKienDat.maxJsonChars === 'number' && res.jsonChars > dieuKienDat.maxJsonChars) {
    loi.push(`độ dài JSON tree ${res.jsonChars} > trần ${dieuKienDat.maxJsonChars}`);
  }
  return loi;
}

function kiemConflicts(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'confusion_alerts') {
    const alerts = M.confusionPairs.confusionAlertsFor(dauVao.text, dauVao.candidates || []);
    for (const id of dieuKienDat.mustHaveIds || []) {
      if (!alerts.some((a) => a.id === id)) loi.push(`thiếu cảnh báo cặp mã ${id}`);
    }
    if (dieuKienDat.mustHaveSeverity) {
      if (!alerts.some((a) => a.severity === dieuKienDat.mustHaveSeverity)) {
        loi.push(`thiếu mức cảnh báo ${dieuKienDat.mustHaveSeverity}`);
      }
    }
    return loi;
  }

  if (dauVao.mode === 'trang_thai_phan_loai') {
    const qd = M.bangTrangThai.quyDoiTrangThaiPhanLoai(dauVao.input || {});
    if (dieuKienDat.expectedTrangThai && qd.trangThaiPhanLoai !== dieuKienDat.expectedTrangThai) {
      loi.push(`trangThaiPhanLoai=${qd.trangThaiPhanLoai} (kỳ vọng ${dieuKienDat.expectedTrangThai})`);
    }
    if (dieuKienDat.expectedDecision && qd.decision !== dieuKienDat.expectedDecision) {
      loi.push(`decision=${qd.decision} (kỳ vọng ${dieuKienDat.expectedDecision})`);
    }
    if (dieuKienDat.expectedRuiRo && qd.ruiRoChon !== dieuKienDat.expectedRuiRo) {
      loi.push(`ruiRoChon=${qd.ruiRoChon} (kỳ vọng ${dieuKienDat.expectedRuiRo})`);
    }
    const batBien = M.bangTrangThai.kiemBatBienTrangThai({
      status: qd.status,
      trangThaiPhanLoai: qd.trangThaiPhanLoai,
      review: { needed: qd.reviewNeeded },
      girRulesApplied: dauVao.input?.girRulesApplied || [],
      antiPatternWarnings: dauVao.input?.antiPatternWarnings || [],
      dossier: { decision: qd.decision, declarationOptions: [{ ruiRo: qd.ruiRoChon }] },
    });
    if (!batBien.dat) loi.push(`vi phạm bất biến: ${batBien.loi.join(', ')}`);
    return loi;
  }

  if (dauVao.mode === 'confusion_pair_id') {
    const entry = M.confusionPairs.getEntry(dauVao.id);
    if (!entry) return [`không thấy cặp ${dauVao.id}`];
    const precs = Array.isArray(entry.precedents) ? entry.precedents : [];
    if (dieuKienDat.mustHavePrecedentTb) {
      if (!precs.some((p) => String(p.tbTchqNumber || '').includes(dieuKienDat.mustHavePrecedentTb))) {
        loi.push(`${dauVao.id} thiếu tiền lệ ${dieuKienDat.mustHavePrecedentTb}`);
      }
    }
    if (dieuKienDat.allPrecedentsSameChapterPrefix) {
      const sai = precs.filter((p) => !String(p.hsCode || '').startsWith(dieuKienDat.allPrecedentsSameChapterPrefix));
      if (sai.length > 0) loi.push(`${dauVao.id} lẫn tiền lệ khác chương (${sai.map((x) => x.hsCode).join(', ')})`);
    }
    return loi;
  }

  if (dauVao.mode === 'confusion_rank') {
    const hits = M.confusionPairs.lookupByHs(dauVao.hs);
    const ids = hits.map((h) => h.id);
    for (const pair of [dieuKienDat.rankBefore, dieuKienDat.rankBefore2].filter(Array.isArray)) {
      const [a, b] = pair;
      const ia = ids.indexOf(a);
      const ib = ids.indexOf(b);
      if (ia < 0 || ib < 0 || ia >= ib) {
        loi.push(`xếp hạng ${a}(#${ia + 1}) không đứng trước ${b}(#${ib + 1})`);
      }
    }
    return loi;
  }

  const hs = String(dauVao.hs || '');
  const kiemCap = (pair) => {
    const [a, b] = pair;
    const caA = M.conflictsData[a];
    const caB = M.conflictsData[b];
    const coA = Boolean(caA && Array.isArray(caA.confusedWith) && caA.confusedWith.some((x) => String(x).startsWith(b)));
    const coB = Boolean(caB && Array.isArray(caB.confusedWith) && caB.confusedWith.some((x) => String(x).startsWith(a)));
    if (!coA && !coB) loi.push(`conflicts.json thiếu cặp ${a} <-> ${b}`);
  };
  if (Array.isArray(dieuKienDat.mustHavePair)) kiemCap(dieuKienDat.mustHavePair);
  if (Array.isArray(dieuKienDat.mustHavePair2)) kiemCap(dieuKienDat.mustHavePair2);
  if (typeof dieuKienDat.minConfusionPairs === 'number') {
    const cp = M.confusionPairs.lookupByHs(hs);
    if (cp.length < dieuKienDat.minConfusionPairs) {
      loi.push(`confusion-pairs(${hs}) có ${cp.length} < ${dieuKienDat.minConfusionPairs}`);
    }
  }
  return loi;
}

async function kiemPrecedents(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];
  const q = { resource: 'precedents' };
  if (dauVao.hs) q.hs = dauVao.hs;
  if (dauVao.q) q.q = dauVao.q;
  const res = await goiHandlerGet(M.datasetHandler, '/api/precedents', q);
  if (res.status !== 200 || !res.body) return [`HTTP ${res.status} từ /api/precedents`];
  const b = res.body;
  const items = Array.isArray(b.items) ? b.items : Array.isArray(b.matches) ? b.matches : [];
  const gan = Array.isArray(b.ganKetQua) ? b.ganKetQua : [];

  if (dieuKienDat.mustNotFoundOutsidePrefix && b.found === true) {
    const pfx = String(dieuKienDat.mustNotFoundOutsidePrefix);
    const ngoai = items
      .map((it) => String(
        it?.finalHsCode || it?.outcomeHs || it?.outcome || it?.hsCode
        || it?.precedent?.finalHsCode || it?.precedent?.outcomeHs || it?.precedent?.outcome
        || b.hsCode || '',
      ).replace(/\D/g, ''))
      .filter((code) => !code.startsWith(pfx));
    if (items.length === 0 || ngoai.length > 0) {
      loi.push(`trả found=true nhưng chứa tiền lệ ngoài đầu mã ${pfx} [${ngoai.slice(0, 5).join(', ')}]`);
    }
  }
  if (typeof dieuKienDat.minCount === 'number' && (!b.found || items.length < dieuKienDat.minCount)) {
    loi.push(`chỉ có ${items.length} tiền lệ trực tiếp (kỳ vọng >= ${dieuKienDat.minCount})`);
  }
  if (typeof dieuKienDat.minCountOrSibling === 'number') {
    const tong = items.length + Number(b.tienLeAnhEmCungTieuDe?.soLuong || 0);
    if (tong < dieuKienDat.minCountOrSibling) {
      loi.push(`không có tiền lệ trực tiếp lẫn tiền lệ mã anh em (tong=${tong})`);
    }
  }
  if (dieuKienDat.mustHaveSiblingPrecedents) {
    if (!b.tienLeAnhEmCungTieuDe || Number(b.tienLeAnhEmCungTieuDe.soLuong || 0) < 1) {
      loi.push('không có gợi ý tienLeAnhEmCungTieuDe');
    }
  }
  if (typeof dieuKienDat.minGanKetQuaOrMatches === 'number') {
    const tong = items.length + gan.length;
    if (tong < dieuKienDat.minGanKetQuaOrMatches) {
      loi.push(`matches+ganKetQua=${tong} < ${dieuKienDat.minGanKetQuaOrMatches}`);
    }
  }
  if (dieuKienDat.mustFlagKhacMaCungPhanNhom && b.coTienLeKhacMaCungPhanNhom !== true) {
    loi.push('thiếu cờ coTienLeKhacMaCungPhanNhom=true');
  }
  if (dieuKienDat.noDuplicateTbNumber) {
    const seen = new Set();
    const dup = [];
    for (const it of items) {
      const tb = String(it?.tbTchqNumber || it?.precedent?.tbTchqNumber || '').trim().toUpperCase();
      if (!tb) continue;
      if (seen.has(tb)) dup.push(tb);
      seen.add(tb);
    }
    if (dup.length > 0) loi.push(`lặp số hiệu tiền lệ [${[...new Set(dup)].join(', ')}]`);
  }
  return loi;
}

function kiemSoTayPhanBiet(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'phan_biet_nhom') {
    const ds4 = (dauVao.ungVien || []).map((x) => String(x).slice(0, 4));
    const qs = M.hts.cauPhanBietNhom(ds4[0], ds4, dauVao.productText || '');
    const texts = qs.map((q) => String(q.questionVi || ''));
    if (typeof dieuKienDat.mustHaveQuestionCountMin === 'number' && qs.length < dieuKienDat.mustHaveQuestionCountMin) {
      loi.push(`số câu phân biệt=${qs.length} < ${dieuKienDat.mustHaveQuestionCountMin}`);
    }
    for (const sub of dieuKienDat.noQuestionSubstrings || []) {
      if (texts.some((t) => t.includes(sub))) loi.push(`câu hỏi vẫn chứa chuỗi lạc đề "${sub}"`);
    }
    for (const sub of dieuKienDat.mustHaveQuestionSubstrings || []) {
      if (!texts.some((t) => t.includes(sub))) loi.push(`câu hỏi thiếu tiêu chí "${sub}"`);
    }
    return loi;
  }

  if (dauVao.mode === 'chot_dong8') {
    const cd = M.st.chotDong8({ hs: dauVao.hs, productText: dauVao.productText });
    const qs = M.hts.cauDong8({ h4: dauVao.hs.slice(0, 4), maXet: dauVao.hs, text: dauVao.productText }) || [];
    const keys = qs.map((q) => q.key || q.khoa || '');
    if (dieuKienDat.mustResolveHs8) {
      if (!cd?.checked || cd.hs !== dieuKienDat.mustResolveHs8 || !['CHOT', 'LOAI_KHAC'].includes(cd.ketQua)) {
        loi.push(`chotDong8=${cd?.ketQua || 'null'}:${cd?.hs || ''} (kỳ vọng ${dieuKienDat.mustResolveHs8})`);
      }
    }
    if (dieuKienDat.mustNotResolveHs8) {
      if (cd?.checked && cd.hs === dieuKienDat.mustNotResolveHs8 && cd.ketQua === 'CHOT') {
        loi.push(`chotDong8 tự chốt nhầm ${dieuKienDat.mustNotResolveHs8}`);
      }
    }
    for (const k of dieuKienDat.noQuestionKeys || []) {
      if (!['CHOT', 'LOAI_KHAC'].includes(cd?.ketQua) && keys.includes(k)) {
        loi.push(`vẫn hỏi lại khóa ${k}`);
      }
    }
    for (const k of dieuKienDat.mustAskQuestionKeys || []) {
      if (!keys.includes(k)) loi.push(`thiếu câu hỏi khóa ${k} trên ca ngược`);
    }
    return loi;
  }

  if (dauVao.mode === 'ap_dung') {
    const prev = process.env.HS_HOI_THEO_SO_TAY;
    process.env.HS_HOI_THEO_SO_TAY = 'on';
    let out;
    try {
      out = M.hts.apDung(JSON.parse(JSON.stringify(dauVao.out)), { rawAttrs: dauVao.rawAttrs || {} });
    } finally {
      if (prev === undefined) delete process.env.HS_HOI_THEO_SO_TAY;
      else process.env.HS_HOI_THEO_SO_TAY = prev;
    }
    const texts = (out?.nextAction?.questions || []).map((q) => String(q.questionVi || ''));
    for (const sub of dieuKienDat.noQuestionSubstrings || []) {
      if (texts.some((t) => t.includes(sub))) loi.push(`câu hỏi vẫn chứa "${sub}"`);
    }
    return loi;
  }

  return [`mode so_tay_phan_biet không hỗ trợ: ${dauVao.mode}`];
}

function kiemHopDongCauHoi(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'phan_biet_ung_vien') {
    const r = M.hd.cauPhanBietUngVien({ ungVien: dauVao.ungVien, productText: dauVao.productText || '' });
    const qs = r?.questions || [];
    const texts = qs.map((q) => String(q.questionVi || ''));
    if (typeof dieuKienDat.mustHaveQuestionCountMin === 'number' && qs.length < dieuKienDat.mustHaveQuestionCountMin) {
      loi.push(`số câu phân biệt=${qs.length} < ${dieuKienDat.mustHaveQuestionCountMin}`);
    }
    for (const sub of dieuKienDat.mustHaveQuestionSubstrings || []) {
      if (!texts.some((t) => t.toLowerCase().includes(sub.toLowerCase()))) loi.push(`câu hỏi thiếu "${sub}"`);
    }
    for (const sub of dieuKienDat.noQuestionSubstrings || []) {
      if (texts.some((t) => t.toLowerCase().includes(sub.toLowerCase()))) loi.push(`câu hỏi dính chuỗi cấm "${sub}"`);
    }
    return loi;
  }

  const out = M.hd.ganHopDongCauHoi(
    JSON.parse(JSON.stringify(dauVao.out)),
    { attrs: dauVao.attrs, body: dauVao.body },
  );
  const qs = out?.nextAction?.questions || [];
  const remainingKeys = qs.flatMap((q) => [q.factKey, q.fact, q.khoa, q.attribute].filter(Boolean).map((x) => String(x).toLowerCase()));
  const texts = qs.map((q) => String(q.questionVi || ''));

  for (const k of dieuKienDat.mustFilterFactKeys || []) {
    if (remainingKeys.includes(String(k).toLowerCase())) {
      loi.push(`chưa lọc câu hỏi trùng khóa ${k}`);
    }
  }
  for (const sub of dieuKienDat.noQuestionSubstrings || []) {
    if (texts.some((t) => t.toLowerCase().includes(sub.toLowerCase()))) {
      loi.push(`chưa lọc câu hỏi chứa "${sub}"`);
    }
  }
  if (dieuKienDat.mustFillProductFields && typeof dieuKienDat.mustFillProductFields === 'object') {
    const prod = out?.dossier?.product || {};
    for (const [k, expected] of Object.entries(dieuKienDat.mustFillProductFields)) {
      if (prod[k] !== expected) {
        loi.push(`dossier.product.${k}=${JSON.stringify(prod[k])} (kỳ vọng ${JSON.stringify(expected)})`);
      }
    }
  }
  return loi;
}

async function kiemGhepChuoi(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];
  const r = await M.noiGhepChuoi.hoiTruocBangGhepChuoi({
    attrs: { tenHang: dauVao.tenHang },
    kenhGoi: 'cong-oz',
    body: { tenHang: dauVao.tenHang },
    env: { HS_GHEP_CHUOI: 'on' },
    tuyChon: Array.isArray(dauVao.thuTuDoc)
      ? { lapCacTruongHop: async () => ({ thuTuDoc: dauVao.thuTuDoc }) }
      : {},
  });
  if (!r) return ['hoiTruocBangGhepChuoi trả null'];
  const qs = r.hoiNgay ? (r.than?.nextAction?.questions || []) : [];
  const askedKeys = qs.map((q) => q.factKey || q.khoa || '');
  const moDauKeys = (r.khoi?.duKienTuMoDau || []).map((d) => d.khoa);

  for (const k of dieuKienDat.noQuestionFactKeys || []) {
    if (askedKeys.includes(k)) loi.push(`vẫn hỏi lại ${k}`);
  }
  for (const k of dieuKienDat.mustAskFactKeys || []) {
    if (!askedKeys.includes(k)) loi.push(`không hỏi ${k} trên ca ngược`);
  }
  for (const k of dieuKienDat.mustReadMoDauKeys || []) {
    if (!moDauKeys.includes(k)) loi.push(`chưa đọc ${k} từ lời mở đầu`);
  }
  if (dieuKienDat.mustContainHeading4) {
    const xet = r.khoi?.nhomDaXet || [];
    if (!xet.includes(dieuKienDat.mustContainHeading4)) {
      loi.push(`nhomDaXet [${xet.join(', ')}] thiếu ${dieuKienDat.mustContainHeading4}`);
    }
  }
  return loi;
}

function kiemDocTraLoiBoSung(ca, M) {
  const { dauVao = {}, dieuKienDat = {} } = ca;
  const loi = [];

  if (dauVao.mode === 'giu_phan_nhom') {
    const g = M.docTraLoi.giuPhanNhomLuotTruoc({
      lichSuLuot: dauVao.lichSuLuot || [],
      curHs: dauVao.curHs || '',
      productText: dauVao.productText || '',
      boSungList: dauVao.boSungList || [],
    });
    if (dieuKienDat.mustKeepPrevHs6 && g?.prevHs6 !== dieuKienDat.mustKeepPrevHs6) {
      loi.push(`giuPhanNhomLuotTruoc=${JSON.stringify(g)} (kỳ vọng prevHs6=${dieuKienDat.mustKeepPrevHs6})`);
    }
    return loi;
  }

  const r = M.docTraLoi.docTraLoiBoSung({ tenHang: dauVao.tenHang, top6: dauVao.top6 });
  if (dieuKienDat.mustExtractFacts && typeof dieuKienDat.mustExtractFacts === 'object') {
    for (const [hs8, expected] of Object.entries(dieuKienDat.mustExtractFacts)) {
      const got = r.traLoiDong?.get(hs8)?.ketQua;
      if (got !== expected) loi.push(`traLoiDong[${hs8}]=${JSON.stringify(got)} (kỳ vọng ${expected})`);
    }
  }
  if (dieuKienDat.mustResolveHs8) {
    const chot = M.docTraLoi.chotDong8TuTraLoi({
      pn6: dauVao.top6,
      productText: dauVao.tenHang,
      traLoiDong: r.traLoiDong,
    });
    if (!chot?.checked || chot.hs !== dieuKienDat.mustResolveHs8) {
      loi.push(`chotDong8TuTraLoi=${JSON.stringify(chot?.hs || null)} (kỳ vọng ${dieuKienDat.mustResolveHs8})`);
    }
  }
  return loi;
}

async function chayMotCa(ca, M) {
  if (ca.canLlm === true || ca.congCu === 'classify_llm') {
    return {
      id: ca.id,
      theNguon: ca.theNguon,
      muc: ca.muc,
      trangThaiThe: ca.trangThaiThe,
      loaiLoi: ca.loaiLoi,
      congCu: ca.congCu,
      canLlm: true,
      ketQua: 'CAN_LLM_KHONG_CHAY_CI',
      lyDo: 'Cần chạy vòng LLM sống qua Cổng thật (không chạy trong CI)',
    };
  }

  try {
    let loi = [];
    switch (ca.congCu) {
      case 'tax': loi = kiemTax(ca, M); break;
      case 'search': loi = await kiemSearch(ca, M); break;
      case 'describe': loi = await kiemDescribe(ca, M); break;
      case 'tree': loi = await kiemTree(ca, M); break;
      case 'conflicts': loi = kiemConflicts(ca, M); break;
      case 'precedents': loi = await kiemPrecedents(ca, M); break;
      case 'so_tay_phan_biet': loi = kiemSoTayPhanBiet(ca, M); break;
      case 'hop_dong_cau_hoi': loi = kiemHopDongCauHoi(ca, M); break;
      case 'ghep_chuoi': loi = await kiemGhepChuoi(ca, M); break;
      case 'doc_tra_loi_bo_sung': loi = kiemDocTraLoiBoSung(ca, M); break;
      default:
        return {
          id: ca.id,
          theNguon: ca.theNguon,
          muc: ca.muc,
          trangThaiThe: ca.trangThaiThe,
          loaiLoi: ca.loaiLoi,
          congCu: ca.congCu,
          canLlm: false,
          ketQua: 'LOI_THUC_THI',
          lyDo: `Công cụ không hợp lệ: ${sachChu(ca.congCu)}`,
        };
    }
    return {
      id: ca.id,
      theNguon: ca.theNguon,
      muc: ca.muc,
      trangThaiThe: ca.trangThaiThe,
      loaiLoi: ca.loaiLoi,
      congCu: ca.congCu,
      canLlm: false,
      ketQua: loi.length === 0 ? 'DAT' : 'CHUA_DAT',
      lyDo: loi.length === 0 ? 'Đạt toàn bộ điều kiện kiểm máy' : sachChu(loi.join('; ')),
    };
  } catch (e) {
    return {
      id: ca.id,
      theNguon: ca.theNguon,
      muc: ca.muc,
      trangThaiThe: ca.trangThaiThe,
      loaiLoi: ca.loaiLoi,
      congCu: ca.congCu,
      canLlm: false,
      ketQua: 'LOI_THUC_THI',
      lyDo: sachChu(`Ngoại lệ: ${e?.message || e}`),
    };
  }
}

export function dinhDangBaoCao(kq) {
  const dong = [];
  dong.push('# Báo cáo đo bộ hồi quy phản hồi người dùng (#3085)');
  dong.push('');
  dong.push(
    `- Tổng ca: **${kq.tong}** | Chạy tất định (0 LLM, 0 mạng): **${kq.chayTatDinh}** | Đạt: **${kq.dat}** | Chưa đạt: **${kq.chuaDat}** | Cần LLM (không chạy CI): **${kq.canLlm}** | Lỗi thực thi: **${kq.loiThucThi}**`,
  );
  const theDongConLoi = kq.theoTheNguon.filter((x) => x.theDongConLoi);
  if (theDongConLoi.length > 0) {
    dong.push(
      `- Thẻ trạng thái \`CLOSED\` nhưng vẫn còn ca \`CHUA_DAT\` trên cấu hình mặc định: **${theDongConLoi.length} thẻ** (${theDongConLoi.map((x) => `#${x.theNguon}: ${x.chuaDat} ca`).join(', ')})`,
    );
  }
  dong.push('');
  dong.push('## Bảng 1 — Theo loại lỗi (`loaiLoi`)');
  dong.push('');
  dong.push('| Loại lỗi | Tổng ca | Chạy tất định | Đạt | Chưa đạt | Cần LLM |');
  dong.push('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const r of kq.theoLoaiLoi) {
    dong.push(`| \`${r.loaiLoi}\` | ${r.tong} | ${r.chayTatDinh} | ${r.dat} | ${r.chuaDat} | ${r.canLlm} |`);
  }
  dong.push(`| **Tổng cộng** | **${kq.tong}** | **${kq.chayTatDinh}** | **${kq.dat}** | **${kq.chuaDat}** | **${kq.canLlm}** |`);
  dong.push('');
  dong.push('## Bảng 2 — Theo thẻ nguồn (`theNguon`)');
  dong.push('');
  dong.push('| Thẻ nguồn | Trạng thái thẻ | Tổng ca | Đạt | Chưa đạt | Cần LLM | Ghi chú |');
  dong.push('| --- | --- | ---: | ---: | ---: | ---: | --- |');
  for (const r of kq.theoTheNguon) {
    const ghiChu = r.theDongConLoi
      ? `Thẻ đã đóng nhưng còn ${r.chuaDat} ca chưa đạt`
      : r.chuaDat > 0
        ? `Còn ${r.chuaDat} ca chưa đạt`
        : r.canLlm > 0
          ? `Tất định đạt hết; còn ${r.canLlm} ca cần đo LLM qua Cổng`
          : 'Đạt toàn bộ ca tất định';
    dong.push(`| #${r.theNguon} | \`${r.trangThaiThe}\` | ${r.tong} | ${r.dat} | ${r.chuaDat} | ${r.canLlm} | ${ghiChu} |`);
  }
  dong.push('');
  dong.push('## Danh sách ca chưa đạt (`CHUA_DAT`)');
  dong.push('');
  const dsChuaDat = kq.chiTiet.filter((x) => x.ketQua === 'CHUA_DAT');
  if (dsChuaDat.length === 0) {
    dong.push('- Không có ca tất định nào chưa đạt.');
  } else {
    dong.push('| ID | Thẻ nguồn | Trạng thái thẻ | Loại lỗi | Công cụ | Lý do đo thực tế |');
    dong.push('| --- | --- | --- | --- | --- | --- |');
    for (const c of dsChuaDat) {
      dong.push(`| \`${c.id}\` | #${c.theNguon} | \`${c.trangThaiThe}\` | \`${c.loaiLoi}\` | \`${c.congCu}\` | ${sachChu(c.lyDo)} |`);
    }
  }
  const dsCanLlm = kq.chiTiet.filter((x) => x.ketQua === 'CAN_LLM_KHONG_CHAY_CI');
  if (dsCanLlm.length > 0) {
    dong.push('');
    dong.push('## Danh sách ca cần LLM (`CAN_LLM_KHONG_CHAY_CI`, không chạy trong CI)');
    dong.push('');
    for (const c of dsCanLlm) {
      dong.push(`- \`${c.id}\` (#${c.theNguon}, \`${c.trangThaiThe}\`, \`${c.loaiLoi}\`)`);
    }
  }
  return `${dong.join('\n')}\n`;
}

export async function chayBoHoiQuy(opts = {}) {
  const M = napMoDun();
  const caList = Array.isArray(opts.caList) ? opts.caList : docBoCa(opts.tep || TEP_MAC_DINH);
  const chiTiet = [];
  for (const ca of caList) {
    chiTiet.push(await chayMotCa(ca, M));
  }

  let dat = 0;
  let chuaDat = 0;
  let canLlm = 0;
  let loiThucThi = 0;
  for (const c of chiTiet) {
    if (c.ketQua === 'DAT') dat += 1;
    else if (c.ketQua === 'CHUA_DAT') chuaDat += 1;
    else if (c.ketQua === 'CAN_LLM_KHONG_CHAY_CI') canLlm += 1;
    else loiThucThi += 1;
  }

  const mapLoai = new Map(LOAI_LOI_HOP_LE.map((k) => [k, { loaiLoi: k, tong: 0, chayTatDinh: 0, dat: 0, chuaDat: 0, canLlm: 0 }]));
  const mapThe = new Map();
  for (const c of chiTiet) {
    if (!mapLoai.has(c.loaiLoi)) {
      mapLoai.set(c.loaiLoi, { loaiLoi: c.loaiLoi, tong: 0, chayTatDinh: 0, dat: 0, chuaDat: 0, canLlm: 0 });
    }
    const rl = mapLoai.get(c.loaiLoi);
    rl.tong += 1;
    if (c.ketQua === 'CAN_LLM_KHONG_CHAY_CI') rl.canLlm += 1;
    else {
      rl.chayTatDinh += 1;
      if (c.ketQua === 'DAT') rl.dat += 1;
      else if (c.ketQua === 'CHUA_DAT') rl.chuaDat += 1;
    }

    if (!mapThe.has(c.theNguon)) {
      mapThe.set(c.theNguon, {
        theNguon: c.theNguon,
        trangThaiThe: c.trangThaiThe,
        tong: 0,
        dat: 0,
        chuaDat: 0,
        canLlm: 0,
        theDongConLoi: false,
      });
    }
    const rt = mapThe.get(c.theNguon);
    rt.tong += 1;
    if (c.ketQua === 'DAT') rt.dat += 1;
    else if (c.ketQua === 'CHUA_DAT') rt.chuaDat += 1;
    else if (c.ketQua === 'CAN_LLM_KHONG_CHAY_CI') rt.canLlm += 1;
  }

  const theoLoaiLoi = [...mapLoai.values()];
  const theoTheNguon = [...mapThe.values()]
    .sort((a, b) => a.theNguon - b.theNguon)
    .map((r) => ({ ...r, theDongConLoi: r.trangThaiThe === 'CLOSED' && r.chuaDat > 0 }));

  const kq = {
    tong: chiTiet.length,
    chayTatDinh: dat + chuaDat + loiThucThi,
    dat,
    chuaDat,
    canLlm,
    loiThucThi,
    theoLoaiLoi,
    theoTheNguon,
    chiTiet,
  };
  kq.markdown = dinhDangBaoCao(kq);
  return kq;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const jsonArg = process.argv.slice(2).find((a) => a.startsWith('--json='));
  const tepArg = process.argv.slice(2).find((a) => a.startsWith('--tep='));
  const kq = await chayBoHoiQuy(tepArg ? { tep: tepArg.slice('--tep='.length) } : {});
  if (jsonArg) {
    const outPath = jsonArg.slice('--json='.length);
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(kq, null, 2)}\n`, 'utf8');
  }
  process.stdout.write(kq.markdown);
  process.exit(kq.loiThucThi > 0 ? 1 : 0);
}
