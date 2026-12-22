const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(process.cwd(), 'data', 'policy-procedures.json');

let _db = null;
function loadDb() {
  if (_db) return _db;
  try { _db = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')); }
  catch { _db = {}; }
  return _db;
}

const MAY_MOC_QUA_SU_DUNG = Object.freeze({
  code: 'may-moc-da-qua-su-dung',
  label: 'Kiểm tra điều kiện nhập khẩu máy móc, thiết bị, dây chuyền công nghệ đã qua sử dụng',
  labelShort: 'Máy cũ QĐ 18',
  ministry: 'BKHCN',
  ministryLabel: 'Bộ Khoa học và Công nghệ',
  trigger: 'Máy móc, thiết bị, dây chuyền công nghệ thuộc Chương 84 hoặc Chương 85 khi nhập khẩu ở tình trạng đã qua sử dụng',
  matchPatterns: ['máy móc đã qua sử dụng', 'thiết bị đã qua sử dụng', 'máy cũ', '18/2019/QĐ-TTg', '02/2026/QĐ-TTg'],
  documents: [
    'Giấy xác nhận của nhà sản xuất về năm sản xuất và tiêu chuẩn sản xuất (hoặc Chứng thư giám định của tổ chức giám định được chỉ định theo Điều 10 QĐ 18/2019/QĐ-TTg)',
    'Chứng thư giám định máy móc, thiết bị, dây chuyền công nghệ đã qua sử dụng (kiểm tra tuổi thiết bị không quá 10 năm và đáp ứng QCVN, TCVN hoặc tiêu chuẩn G7, Hàn Quốc về an toàn, tiết kiệm năng lượng, bảo vệ môi trường)',
    'Văn bản đề nghị cho phép nhập khẩu theo Mẫu số 01 ban hành kèm theo QĐ 02/2026/QĐ-TTg (nếu thuộc trường hợp ngoại lệ vượt tuổi hoặc chưa có tiêu chuẩn quy định tại Điều 9 QĐ 18/2019/QĐ-TTg)',
    'Hợp đồng thương mại, Invoice, Packing List, Vận đơn và tài liệu kỹ thuật (catalogue, thông số năm sản xuất)',
  ],
  estimatedDays: {
    min: 3,
    max: 15,
    note: 'Giám định tại cửa khẩu hoặc đưa hàng về bảo quản chờ kết quả giám định (thường 3-10 ngày làm việc); trường hợp xin phép Bộ KH&CN theo Điều 9 mất thêm thời gian thẩm định hồ sơ.',
  },
  estimatedCost: '5,000,000-25,000,000 VND/lô (phí giám định chất lượng, năm sản xuất và hiệu suất năng lượng/an toàn tùy chủng loại máy)',
  agency: 'Cơ quan Hải quan cửa khẩu (kiểm tra hồ sơ và chứng thư giám định); Tổ chức giám định được Bộ KH&CN chỉ định; Bộ Khoa học và Công nghệ (trường hợp Điều 9)',
  legalBasis: 'Quyết định 18/2019/QĐ-TTg (hiệu lực 15/6/2019 — Quy định việc nhập khẩu máy móc, thiết bị, dây chuyền công nghệ đã qua sử dụng); sửa đổi, bổ sung bởi Quyết định 02/2026/QĐ-TTg (hiệu lực 08/01/2026 — sửa điểm b khoản 2, điểm c khoản 3 Điều 9 và thay Phụ lục II bằng Mẫu số 01); hợp nhất tại 14/2026/VBHN-QĐ-BKHCN (27/8/2026)',
  exemptions: [
    'Máy móc, thiết bị mới chưa qua sử dụng (miễn áp dụng QĐ 18/2019/QĐ-TTg)',
    'Các trường hợp loại trừ tại Điều 1 khoản 2 QĐ 18/2019/QĐ-TTg (hàng quá cảnh, tạm nhập tái xuất thực hiện hợp đồng gia công/sản xuất xuất khẩu, nghiên cứu khoa học mà trong nước chưa sản xuất được, khắc phục sự cố, chuyển giao nội bộ đặc thù theo quy định)',
  ],
  notes: 'Tuổi thiết bị tối đa không quá 10 năm (trừ một số lĩnh vực cơ khí, chế tạo, gỗ, giấy và bột giấy quy định riêng tại Điều 6 và trường hợp đặc biệt tại Điều 9); phải đạt quy chuẩn kỹ thuật quốc gia (QCVN), tiêu chuẩn quốc gia (TCVN) hoặc tiêu chuẩn của các nước G7, Hàn Quốc về an toàn, tiết kiệm năng lượng và bảo vệ môi trường.',
  severity: 'HIGH',
  onFail: 'Không được thông quan nhập khẩu; buộc tái xuất hoặc xử lý vi phạm hành chính nếu không đáp ứng tuổi thiết bị, tiêu chuẩn kỹ thuật hoặc thiếu chứng thư giám định hợp lệ.',
  basisReviewedAt: '2026-12-14',
});

const USED_MACHINERY_LEGAL_BASIS = Object.freeze(['18/2019/QĐ-TTg', '02/2026/QĐ-TTg', '14/2026/VBHN-QĐ-BKHCN']);

function normalizeCondition(raw) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const norm = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;
  if (/\bchua qua su dung\b/.test(norm) || /^(new|moi|hang moi|may moi|brand ?new)\b/.test(norm)) return 'new';
  if (/^(used|da qua su dung|qua su dung|qsd|cu|hang cu|may cu|second ?hand)\b/.test(norm) || /\bda qua su dung\b/.test(norm)) return 'used';
  return null;
}

/**
 * Đánh giá điều kiện nhập khẩu máy móc, thiết bị đã qua sử dụng Chương 84/85 (#3067 mục 5)
 * theo QĐ 18/2019/QĐ-TTg, sửa đổi bởi QĐ 02/2026/QĐ-TTg, hợp nhất 14/2026/VBHN-QĐ-BKHCN.
 */
function danhGiaMayMocQuaSuDung(hsCode, condition) {
  const digits = String(hsCode || '').replace(/\D/g, '').slice(0, 8);
  const inScope = /^(84|85)(\d{2,6})?$/.test(digits);
  const cond = normalizeCondition(condition);
  const chapter = digits.length >= 2 ? digits.slice(0, 2) : null;

  if (!inScope) {
    return {
      applicable: false,
      conditional: false,
      inScope: false,
      hsCode: digits || null,
      chapter,
      condition: cond,
      reasonVi: 'Mã HS không thuộc Chương 84 hoặc Chương 85 — không thuộc phạm vi áp dụng chung cho máy móc, thiết bị, dây chuyền công nghệ đã qua sử dụng theo QĐ 18/2019/QĐ-TTg.',
      legalBasis: [...USED_MACHINERY_LEGAL_BASIS],
      procedure: null,
    };
  }

  if (cond === 'new') {
    return {
      applicable: false,
      conditional: false,
      inScope: true,
      hsCode: digits,
      chapter,
      condition: 'new',
      reasonVi: 'Miễn áp dụng QĐ 18/2019/QĐ-TTg (sửa đổi bởi QĐ 02/2026/QĐ-TTg) đối với máy móc, thiết bị mới chưa qua sử dụng.',
      legalBasis: [...USED_MACHINERY_LEGAL_BASIS],
      procedure: null,
    };
  }

  if (cond === 'used') {
    return {
      applicable: true,
      conditional: false,
      inScope: true,
      hsCode: digits,
      chapter,
      condition: 'used',
      reasonVi: 'Máy móc, thiết bị thuộc Chương 84/85 đã qua sử dụng phải đáp ứng điều kiện tuổi thiết bị (không quá 10 năm theo quy định chung), tiêu chuẩn kỹ thuật an toàn, tiết kiệm năng lượng, bảo vệ môi trường và có chứng thư giám định theo QĐ 18/2019/QĐ-TTg (sửa đổi bởi QĐ 02/2026/QĐ-TTg).',
      legalBasis: [...USED_MACHINERY_LEGAL_BASIS],
      procedure: { ...MAY_MOC_QUA_SU_DUNG },
    };
  }

  return {
    applicable: null,
    conditional: true,
    inScope: true,
    hsCode: digits,
    chapter,
    condition: null,
    askConditionVi: 'Hàng hóa là máy móc, thiết bị mới (moi) hay đã qua sử dụng (da_qua_su_dung)? Nếu đã qua sử dụng, áp dụng QĐ 18/2019/QĐ-TTg (sửa đổi bởi QĐ 02/2026/QĐ-TTg).',
    conditionOptions: ['moi', 'da_qua_su_dung'],
    reasonVi: 'Mã HS thuộc Chương 84/85 — cần xác định tình trạng hàng (mới hay đã qua sử dụng) để kết luận nghĩa vụ theo QĐ 18/2019/QĐ-TTg (sửa đổi bởi QĐ 02/2026/QĐ-TTg).',
    legalBasis: [...USED_MACHINERY_LEGAL_BASIS],
    procedure: { ...MAY_MOC_QUA_SU_DUNG, conditional: true },
  };
}

/**
 * Normalize raw inspectionType strings from tax-enriched.json
 * to canonical procedure codes.
 */
function normalizeType(raw) {
  const s = String(raw || '').toLowerCase().trim();
  if (!s) return null;

  if (/attp|an toàn thực phẩm|food safety|ktattp/.test(s)) return 'attp';
  if (/kiểm dịch thực vật|kdtv|phytosanitary|plant quarantine/.test(s)) return 'kiem-dich-thuc-vat';
  if (/kiểm dịch động vật|kiểm dịch thủy sản|kdđv|animal quarantine|veterinary|thú y/.test(s)) return 'kiem-dich-dong-vat';
  if (/dược|thuốc|nguyên liệu làm thuốc|pharmaceutical|dược liệu/.test(s)) return 'duoc';
  if (/bức xạ|phóng xạ|hạt nhân|radiation|nuclear/.test(s)) return 'buc-xa';
  if (/hóa chất|tiền chất|chemical/.test(s)) return 'hoa-chat';
  if (/cites|động vật hoang dã|wildlife/.test(s)) return 'cites';
  if (/hiệu suất năng lượng|dán nhãn năng lượng|energy efficiency|energy label/.test(s)) return 'nang-luong';
  if (/vật liệu xây dựng|vlxd|xi măng|kính xây dựng/.test(s)) return 'vat-lieu-xd';
  if (/phế liệu|scrap|phế thải/.test(s)) return 'phe-lieu';
  if (/đăng kiểm|giao thông|bgtvt|an toàn phương tiện/.test(s)) return 'giao-thong';
  if (/văn hóa phẩm|xuất bản phẩm|phim|trò chơi|game/.test(s)) return 'giai-tri';
  if (/giấy phép nhập khẩu|hạn ngạch|quota|import license/.test(s)) return 'gp-nk';
  if (/máy\s*(?:móc|cũ)|đã qua sử dụng|18\/2019\/qđ-ttg|02\/2026\/qđ-ttg/.test(s)) return 'may-moc-da-qua-su-dung';
  // Generic quality inspection (catch-all)
  if (/chất lượng|ktcl|ktcn|nhóm 2|hợp quy|atkt/.test(s)) return 'chat-luong';
  return null;
}

const RE_QUARANTINE_NEGATION = /(?:không thuộc diện|không phải|miễn|đã loại trừ)\s*kiểm dịch/i;
const RE_ANIMAL_DIRECT = /kiểm dịch\s*(?:động vật|thủy sản)|kdđv|animal quarantine|veterinary|thú y|01\/2026\/tt-bnnmt/i;
const RE_PLANT_DIRECT = /kiểm dịch\s*thực\s*vật|kdtv|phytosanitary|plant quarantine|14\/2024\/tt-bnnptnt|30\/2014\/tt-bnnptnt/i;

function classifyQuarantineText(text) {
  let animal = false;
  let plant = false;
  if (!text) return { animal, plant };
  for (const rawSeg of String(text).split(/[\n.;|]+/)) {
    const seg = rawSeg.trim();
    if (!seg || RE_QUARANTINE_NEGATION.test(seg)) continue;
    if (!animal && (
      RE_ANIMAL_DIRECT.test(seg)
      || (/động vật/i.test(seg) && /phải\s*kiểm\s*dịch/i.test(seg))
      || (/01\/2024\/tt-bnnptnt/i.test(seg) && /\bM(?:1|5)\b/i.test(seg))
    )) {
      animal = true;
    }
    if (!plant && (
      RE_PLANT_DIRECT.test(seg)
      || (/01\/2024\/tt-bnnptnt/i.test(seg) && /\bM9\b/i.test(seg))
    )) {
      plant = true;
    }
    if (animal && plant) break;
  }
  return { animal, plant };
}

function resolveQuarantineRawTypes(warnings, policyLines) {
  if (!warnings?.requiresQuarantine) return [];
  const listingRules = new Set(Array.isArray(warnings.listingDerived) ? warnings.listingDerived : []);
  const blockingLines = Array.isArray(policyLines)
    ? policyLines.filter((l) => l && l.level === 'BLOCKING')
    : [];

  let isAnimal = listingRules.has('LISTING_KIEM_DICH_DONG_VAT')
    || blockingLines.some((l) => l.rule === 'LISTING_KIEM_DICH_DONG_VAT' || classifyQuarantineText(l.text).animal);
  let isPlant = listingRules.has('LISTING_KIEM_DICH_THUC_VAT')
    || blockingLines.some((l) => l.rule === 'LISTING_KIEM_DICH_THUC_VAT' || classifyQuarantineText(l.text).plant);

  if (!isAnimal || !isPlant) {
    const textSignals = [
      ...(Array.isArray(warnings.inspectionTypes) ? warnings.inspectionTypes : []),
      ...(Array.isArray(warnings.licenseTypes) ? warnings.licenseTypes : []),
      warnings.rawText,
      warnings.summary,
    ].filter(Boolean).join('\n');
    const parsed = classifyQuarantineText(textSignals);
    if (parsed.animal) isAnimal = true;
    if (parsed.plant) isPlant = true;
  }

  // Chỉ tham chiếu dòng NOTICE khi chưa có bất kỳ căn cứ BLOCKING / listingDerived / rawText nào
  // (tránh lôi dòng "Có thể" ở bậc 4 số như 0106/2309 làm rò thủ tục sai loài cho HS8 thuần động vật).
  if (!isAnimal && !isPlant && Array.isArray(policyLines)) {
    const noticeLines = policyLines.filter((l) => l && l.level === 'NOTICE');
    if (noticeLines.some((l) => l.rule === 'LISTING_KIEM_DICH_DONG_VAT' || classifyQuarantineText(l.text).animal)) {
      isAnimal = true;
    }
    if (noticeLines.some((l) => l.rule === 'LISTING_KIEM_DICH_THUC_VAT' || classifyQuarantineText(l.text).plant)) {
      isPlant = true;
    }
  }

  const out = [];
  if (isAnimal) out.push('kiểm dịch động vật');
  if (isPlant) out.push('kiểm dịch thực vật');
  if (out.length === 0) out.push('kiểm dịch thực vật');
  return out;
}

/**
 * getProcedures(warnings, opts?) → [{...procedure, matchedRaw}]
 * Given a warnings object from tax-enriched.json, return applicable procedures.
 */
function getProcedures(warnings, opts = {}) {
  if (!warnings) return [];
  const db = loadDb();
  const seen = new Set();
  const results = [];

  const rawTypes = [
    ...(warnings.inspectionTypes || []),
    ...(warnings.licenseTypes || []),
    ...resolveQuarantineRawTypes(warnings, opts?.policyLines),
  ];

  for (const raw of rawTypes) {
    const code = normalizeType(raw);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const proc = db[code] || (code === MAY_MOC_QUA_SU_DUNG.code ? MAY_MOC_QUA_SU_DUNG : null);
    if (proc) results.push({ ...proc, matchedRaw: raw });
  }

  // Special: CITES from licenseTypes
  if ((warnings.licenseTypes || []).some(t => /cites/i.test(t)) && !seen.has('cites')) {
    const proc = db['cites'];
    if (proc) results.push({ ...proc, matchedRaw: 'CITES' });
  }

  return results.sort((a, b) => {
    const order = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    return (order[a.severity] ?? 4) - (order[b.severity] ?? 4);
  });
}

/** Get procedure by canonical code. */
function getProcedureByCode(code) {
  if (code === MAY_MOC_QUA_SU_DUNG.code) return { ...MAY_MOC_QUA_SU_DUNG };
  return loadDb()[code] || null;
}

/** List all procedures (for documentation/admin). */
function listProcedures() {
  return Object.values(loadDb());
}

module.exports = {
  getProcedures,
  getProcedureByCode,
  listProcedures,
  normalizeType,
  normalizeCondition,
  danhGiaMayMocQuaSuDung,
  MAY_MOC_QUA_SU_DUNG,
};
