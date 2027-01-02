const fs = require('fs');
const path = require('path');

const { ngayVN } = require('./cache-ttl-vn');
const { theoNgay } = require('./policy-regime');

const DATA_PATH = path.join(process.cwd(), 'data', 'policy-procedures.json');

let _db = null; let _ngay = null;
/** Bảng thủ tục của ngày hôm nay (giờ Việt Nam): thẻ có `doiTu` đổi căn cứ đúng ngày văn bản mới có hiệu lực, máy chạy qua nửa đêm cũng đổi. */
function loadDb() {
  const ngay = ngayVN(); if (_db && _ngay === ngay) return _db;
  try { _db = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'))).map(([ma, the]) => [ma, theoNgay(the, ngay)])); }
  catch { _db = {}; }
  _ngay = ngay; return _db;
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

const SEVERITY_ORDER = Object.freeze({ CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 });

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
 * Suy diễn thận trọng tình trạng "đã qua sử dụng" trực tiếp từ tên/mô tả hàng (#3067 mục 5, fb-3067-05)
 * khi người gọi không truyền tường minh `condition` / `tinhTrang`. Chặn phủ định trước và chỉ nhận
 * cụm đa từ rõ nghĩa để tránh dương tính giả ("củ sạc", "dụng cụ", "đá qua...", "mới chưa qua sử dụng").
 */
function suyDienTinhTrangMayQuaSuDungTuTen(rawName) {
  if (rawName === undefined || rawName === null) return null;
  const s = String(rawName).trim();
  if (!s) return null;
  if (/(?:chưa|không(?:\s+phải)?|miễn|ngoại\s+trừ)\s+(?:đã\s+)?qua\s+sử\s+dụng/iu.test(s)) return null;
  const norm = s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
  if (/(?:chua|khong(?:\s+phai)?|mien|ngoai\s+tru)\s+(?:da\s+)?qua\s+su\s+dung/i.test(norm)) return null;
  if (/(?:hàng\s+mới|mới\s+(?:100|nguyên|hoàn\s+toàn))/iu.test(s)) return null;
  if (/\b(?:hang\s+moi|moi\s+(?:100|nguyen|hoan\s+toan))\b/i.test(norm)) return null;
  if (/\b(?:chua\s+su\s+dung|brand[\s-]?new)\b/i.test(norm)) return null;
  if (/đã\s+qua\s+sử\s+dụng/iu.test(s)) return 'used';
  if (!/[^\x00-\x7f]/.test(s) && /\bda\s+qua\s+su\s+dung\b/i.test(s)) return 'used';
  if (/\bsecond[\s-]?hand\b/i.test(s)) return 'used';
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
  if (/thuốc\s*l[áà](?![\p{L}\p{N}])/iu.test(s)) return 'giay-phep-nhap-khau';
  if (/dược|thuốc(?!\s*l[áà](?![\p{L}\p{N}]))|nguyên liệu làm thuốc|pharmaceutical|dược liệu/iu.test(s)) return 'duoc';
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
    return (SEVERITY_ORDER[a.severity] ?? 4) - (SEVERITY_ORDER[b.severity] ?? 4);
  });
}

function mapBlockingLineToProcedureCode(line, { kdtvThuocDien = null } = {}) {
  const rule = String(line?.rule || '');
  const soHieu = String(line?.soHieu || '');
  const text = String(line?.text || '');
  const reasonVi = String(line?.reasonVi || '');

  if (rule === 'LISTING_CONG_BO_HOP_QUY' || rule === 'LISTING_KIEM_TRA_CHAT_LUONG') {
    if (/(?:41\/2026|10\/2024)\/TT-BXD/i.test(soHieu)) return 'vat-lieu-xd';
    if (/49\/2026\/TT-BXD|(?:12\/2022|62\/2024)\/TT-BGTVT/i.test(soHieu)) return 'giao-thong';
    return 'chat-luong';
  }
  if (rule === 'LISTING_KIEM_TRA_ATTP') return 'attp';
  if (rule === 'LISTING_KIEM_DICH_THUC_VAT') {
    if (kdtvThuocDien === false && line?.source !== 'oz-wiki-plhq') return null;
    return 'kiem-dich-thuc-vat';
  }
  if (rule === 'LISTING_KIEM_DICH_DONG_VAT') return 'kiem-dich-dong-vat';
  if (rule === 'CHEMICAL_BANNED' || rule === 'LISTING_CAM_NHAP_KHAU') return 'cam-nhap-khau';
  if (rule === 'CHEMICAL_DECLARATION' || /^CAS_/i.test(rule)) return 'hoa-chat';
  if (rule === 'LISTING_DANG_KY_LUU_HANH') {
    if (/(?:09\/2024\/TT-BYT|163\/2025\/NĐ-CP)/i.test(soHieu) && !/DM14/i.test(`${text} ${soHieu}`)) {
      return 'duoc';
    }
    return 'giay-phep-luu-hanh';
  }
  if (rule === 'LISTING_GIAY_PHEP') {
    const hay = `${text} ${reasonVi} ${soHieu}`;
    if (/13\/2023\/QĐ-TTg/i.test(soHieu)) return 'phe-lieu';
    if (/(?:06\/2019|84\/2021)\/NĐ-CP/i.test(soHieu)) return 'cites';
    if (/22\/2018\/TT-BTTTT/i.test(soHieu) && /xuất\s*bản|phát\s*hành|phụ\s*lục\s*(?:ii|2)\b|-pl2\b/i.test(hay)) return 'giai-tri';
    if (/43\/2023\/TT-BCT|06\/2022\/NĐ-CP/i.test(soHieu)) return 'giay-phep-nhap-khau'; // hạn ngạch khí lạnh do Bộ Nông nghiệp và Môi trường phân bổ, không phải Bộ Công Thương
    if (/hạn\s*ngạch|quota/i.test(hay)) return 'gp-nk';
    return 'giay-phep-nhap-khau';
  }

  // CONTROL và mọi dòng BLOCKING còn lại
  const hay = `${text} ${soHieu}`;
  // Chỉ trả cam-nhap-khau khi dòng ghi rõ cấm nhập khẩu / cấm XK, NK / cấm ĐTKD (không bắt "cấm sử dụng" như DM5, M15, M23).
  if (/cấm\s*(?:nhập\s*khẩu|nk|xk,\s*nk|đtkd|đầu\s*tư\s*kinh\s*doanh)|173\/2018\/tt-bqp/i.test(hay)) {
    return 'cam-nhap-khau';
  }
  // 01/2024/TT-BNNPTNT M15 (chất cấm SD trong TACN) và M23 (thuốc BVTV cấm SD tại VN):
  // dòng gốc chỉ nêu chất/hoạt chất cấm sử dụng, không cấm NK hay đòi giấy phép cả mã HS — không gắn thủ tục nào;
  // câu gốc vẫn giữ ở policyLines (tránh gắn nhầm cam-nhap-khau, giay-phep-nhap-khau, 2309→hoa-chat, M23→duoc).
  if (/01\/2024\/tt-bnnptnt\s+m(?:15|23)\b/i.test(hay)) return null;
  if (/phế\s*liệu|13\/2023\/qđ-ttg/i.test(hay)) return 'phe-lieu';
  if (/hóa\s*chất|tiền\s*chất|33\/2024\/nđ-cp|26\/2026\/nđ-cp/i.test(hay)) return 'hoa-chat';
  if (/phóng\s*xạ|bức\s*xạ|142\/2020\/nđ-cp|09\/2024\/tt-byt-dm6/i.test(hay)) return 'buc-xa';
  if (/mỹ\s*phẩm|09\/2024\/tt-byt-dm14|16\/2024\/tt-byt|diệt\s*côn\s*trùng|diệt\s*khuẩn|19\/2024\/tt-byt/i.test(hay)) return 'giay-phep-luu-hanh';
  if (/thuốc\s*l[áà](?![\p{L}\p{N}])/iu.test(hay)) return 'giay-phep-nhap-khau';
  if (/dược|thuốc(?!\s*l[áà](?![\p{L}\p{N}]))|vắc\s*xin|09\/2024\/tt-byt/iu.test(hay)) return 'duoc';
  if (
    hay.split(/[\n.;|]+/).some((seg) => /động\s*vật/i.test(seg) && /kiểm\s*dịch/i.test(seg))
    || /01\/2024\/tt-bnnptnt\s+m[15]\b/i.test(hay)
  ) {
    return 'kiem-dich-dong-vat';
  }
  if (/thực\s*phẩm|phụ\s*gia\s*thực\s*phẩm|15\/2024\/tt-byt/i.test(hay)) return 'attp';
  if (/xuất\s*bản\s*phẩm|văn\s*hóa\s*phẩm|phát\s*hành\s*xuất\s*bản/i.test(hay)) return 'giai-tri';
  if (/cites|06\/2019\/nđ-cp/i.test(hay)) return 'cites';
  const norm = normalizeType(text);
  if (norm === 'gp-nk' && !/hạn\s*ngạch|quota/i.test(hay)) return 'giay-phep-nhap-khau';
  if (norm) return norm;
  return 'giay-phep-nhap-khau';
}

/**
 * Gộp thủ tục bắt buộc từ các dòng `policyLines` có `level === 'BLOCKING'` vào danh sách
 * thủ tục sẵn có mà không nhân đôi theo `code` (#3233, G4).
 */
function mergeBlockingPolicyProcedures(existingProcedures, policyLines, { kdtvThuocDien = null } = {}) {
  const results = Array.isArray(existingProcedures) ? [...existingProcedures] : [];
  const seen = new Set(results.map((p) => p?.code).filter(Boolean));
  const lines = Array.isArray(policyLines) ? policyLines : [];
  let coGiayPhepThuocLa = false;

  for (const line of lines) {
    if (line?.level !== 'BLOCKING') continue;
    const code = mapBlockingLineToProcedureCode(line, { kdtvThuocDien });
    if (!code) continue;
    const laGiayPhepThuocLa = code === 'giay-phep-nhap-khau'
      && /(?:08|43)\/2023\/TT-BCT/i.test(String(line?.soHieu || line?.text || ''));
    // 8 mã thuốc lá 2401* có sẵn gp-nk ("Hạn ngạch thuế quan...") từ tax-enriched cho cùng nghĩa vụ 08/2023/TT-BCT PL4 / 43/2023/TT-BCT PL16:
    // chỉ giữ 1 thủ tục giay-phep-nhap-khau, không ảnh hưởng mã hạn ngạch thuần (1701, 2501...).
    if (laGiayPhepThuocLa) {
      coGiayPhepThuocLa = true;
      if (seen.has('gp-nk')) {
        const idx = results.findIndex((p) => p?.code === 'gp-nk' && /hạn\s*ngạch|quota/i.test(String(p?.matchedRaw || '')));
        if (idx !== -1) {
          results.splice(idx, 1);
          seen.delete('gp-nk');
        }
      }
    }
    if (code === 'gp-nk' && coGiayPhepThuocLa) continue;
    if (seen.has(code)) continue;
    const proc = getProcedureByCode(code);
    if (!proc) continue;
    seen.add(code);
    results.push({ ...proc, matchedRaw: line.text || line.soHieu || line.rule });
  }

  return results.sort((a, b) => {
    return (SEVERITY_ORDER[a.severity] ?? 4) - (SEVERITY_ORDER[b.severity] ?? 4);
  });
}

/**
 * Thủ tục chất lượng nói đúng điều bảng danh mục của các bộ ghi cho mã: hồ sơ theo loại thủ tục và mức rủi ro của từng dòng, bộ và thông tư của chính các dòng đó.
 * Hai chuyện khác nhau: mức rủi ro, và có phải đăng ký kiểm tra khi nhập khẩu không (49/2026/TT-BXD xếp mức trung bình mà vẫn ghi kiểm tra).
 * Chưa có dòng danh mục nào chắc cho mã: giữ bản chung.
 */
const HO_SO_CAO = 'Rủi ro cao:'; const HO_SO_TRUNG_BINH = 'Rủi ro trung bình:';
const HO_SO_KIEM_TRA_KHAC = { TRUNG_BINH: 'Rủi ro trung bình, danh mục của bộ vẫn ghi phải kiểm tra: đăng ký kiểm tra nhà nước về chất lượng khi nhập khẩu', CHUA_GHI: 'Danh mục của bộ ghi phải kiểm tra, không ghi mức rủi ro: đăng ký kiểm tra nhà nước về chất lượng khi nhập khẩu' };
function theoMucRuiRo(proc, policyLines, hs) {
  const dong = (policyLines || []).filter((l) => l.loaiTacDong === 'CONG_BO_HOP_QUY' || l.loaiTacDong === 'KIEM_TRA_CHAT_LUONG');
  if (proc.code === 'vat-lieu-xd') { // 41/2026/TT-BXD chỉ ghi công bố hợp quy cho mã thì hồ sơ không đòi đăng ký kiểm tra
    const cuaXd = dong.filter((l) => mapBlockingLineToProcedureCode(l) === 'vat-lieu-xd');
    if (!cuaXd.length || cuaXd.some((l) => l.loaiTacDong === 'KIEM_TRA_CHAT_LUONG' || l.canDoiChieuTenHang)) return proc;
    const { agency, ...ra } = proc;
    return { ...ra, documents: [...loadDb()['chat-luong'].documents.filter((d) => d.startsWith(HO_SO_TRUNG_BINH)), ...proc.documents.filter((d) => !d.startsWith('Đăng ký kiểm tra'))] };
  }
  if (proc.code !== 'chat-luong') return proc;
  const { danhMucRuiRo, ...chung } = proc;
  if (dong.every((l) => l.canDoiChieuTenHang)) return chung;
  const { getMinistry } = require('./ministries');
  const { hsListings, evaluateStatusAt } = require('./plhq-registry');
  const bang = hsListings(hs);
  const cap = dong.flatMap((l) => { // [phải kiểm tra, mức ghi ở bảng]
    const kiem = l.loaiTacDong === 'KIEM_TRA_CHAT_LUONG';
    const muc = bang.filter((b) => b.soHieu === l.soHieu && b.loaiTacDong === l.loaiTacDong && b.mucRuiRo).map((b) => b.mucRuiRo);
    return (muc.length ? muc : ['CHUA_GHI']).map((m) => [kiem, m]);
  });
  const co = (kiem, muc) => cap.some(([k, m]) => k === kiem && (!muc || m === muc));
  const maBo = (soHieu) => { const ma = soHieu.split('-').pop(); return getMinistry(ma)?.successorCode || ma; };
  const soHieu = [...new Set(dong.map((l) => l.soHieu).filter(Boolean))];
  const bo = [...new Set(soHieu.map(maBo))];
  // Danh mục của mã chỉ nằm ở văn bản đã hết hiệu lực một phần: kèm thông tư rủi ro đang hiệu lực của cùng bộ để người khai đối chiếu.
  if (!soHieu.some((s) => evaluateStatusAt(s)?.tinhTrang === 'CON_HIEU_LUC')) {
    const cungBo = danhMucRuiRo.filter((s) => bo.includes(maBo(s)));
    soHieu.push(...(cungBo.length ? cungBo : danhMucRuiRo));
  }
  const { agency, estimatedDays, estimatedCost, ...ra } = chung;
  const bo2 = (d) => (d.startsWith(HO_SO_CAO) && !co(true, 'CAO')) || (d.startsWith(HO_SO_TRUNG_BINH) && !co(false));
  return {
    ...ra,
    ...(co(true) ? { agency, estimatedDays, estimatedCost } : {}), // không kiểm tra khi nhập khẩu thì không có cơ quan kiểm tra, ngày chờ, phí thử nghiệm theo lô
    ministry: bo.join(' / '),
    ministryLabel: bo.map((ma) => getMinistry(ma)?.fullNameVi || ma).join(' / '),
    documents: [...Object.keys(HO_SO_KIEM_TRA_KHAC).filter((m) => co(true, m)).map((m) => HO_SO_KIEM_TRA_KHAC[m]), ...chung.documents.filter((d) => !bo2(d))],
    exemptions: chung.exemptions.filter((d) => !(d.startsWith(HO_SO_TRUNG_BINH) && co(true, 'TRUNG_BINH'))),
    legalBasis: chung.legalBasis.replace(danhMucRuiRo.map((x) => `TT ${x}`).join(', '), soHieu.join(', ')),
  };
}

/** Thẻ "Phế liệu" cho người đọc: hồ sơ theo Điều 45, 46 08/2022/NĐ-CP và quy chuẩn của đúng loại phế liệu; số ngày, chi phí của thẻ chung không có căn cứ nên bỏ. */
function theHoSoPheLieu({ estimatedDays, estimatedCost, basisReviewedAt, ...the }, hs) { return { ...the, ...require('./phe-lieu').hoSoPheLieu(hs) }; }

/**
 * Hàm dùng chung lấy đầy đủ thủ tục chuyên ngành cho một mã HS (#3233, G4),
 * áp dụng cho cả `api/dataset.js` (`GET /api/policy-procedures?hs=...`) và `lib/tax-lookup.js`.
 */
function getProceduresForHs(hsCode, { productNameVi = null, purposeVi = null, mapped = null, kdtvThuocDien = null, choNguoiDoc = false } = {}) {
  const { getEnrichedForHs } = require('./enriched-data');
  const { mapTaxRecord } = require('./tax-mapper');
  const { taxData, normalizeHs } = require('./data');

  const rawDigits = String(hsCode || '').replace(/\D/g, '');
  const hsClean = rawDigits ? normalizeHs(rawDigits) : '';
  let effMapped = mapped;
  if (!effMapped) {
    const row = taxData[hsClean] || (hsCode ? taxData[String(hsCode).trim()] : null);
    if (row) {
      effMapped = mapTaxRecord(row, { productNameVi, purposeVi, choNguoiDoc });
    }
  }
  const effHs = effMapped?.hsCode || hsClean || String(hsCode || '').trim();
  const enriched = getEnrichedForHs(effHs) || (hsCode && String(hsCode) !== effHs ? getEnrichedForHs(hsCode) : null);
  const baseWarnings = enriched?.warnings || effMapped?.warnings;
  const warningsForProcedures = baseWarnings
    ? {
        ...baseWarnings,
        requiresQuarantine: Boolean(baseWarnings.requiresQuarantine || effMapped?.warnings?.requiresQuarantine),
        ...(Array.isArray(effMapped?.warnings?.listingDerived) ? { listingDerived: effMapped.warnings.listingDerived } : {}),
        ...(effMapped?.warnings?.rawText ? { rawText: effMapped.warnings.rawText } : {}),
      }
    : null;
  let procedures = warningsForProcedures
    ? getProcedures(warningsForProcedures, { policyLines: effMapped?.policyLines })
    : [];

  // Cột chính sách trống thì chữ AI ghi cho mã ("Hạn chế sản xuất kinh doanh") không có gì đỡ: người đọc nhận câu của dòng luật dẫn tới thủ tục ấy.
  if (choNguoiDoc && !effMapped?.policyByHs) {
    procedures = procedures.map(({ matchedRaw, ...p }) => { const dong = (effMapped?.policyLines || []).find((l) => l.level !== 'INFO' && mapBlockingLineToProcedureCode(l) === p.code); return dong ? { ...p, matchedRaw: dong.text } : p; });
  }

  // Phế liệu giám định theo quy chuẩn môi trường, không phải kiểm tra chất lượng theo danh mục rủi ro: thẻ chất lượng do AI ghi mà không dòng nào đỡ thì bỏ.
  const dongMa = effMapped?.policyLines || [];
  if (choNguoiDoc && dongMa.some(require('./phe-lieu').laDongPheLieu) && !dongMa.some((l) => l.level === 'BLOCKING' && mapBlockingLineToProcedureCode(l) === 'chat-luong')) procedures = procedures.filter((p) => p.code !== 'chat-luong');

  const effKdtv = kdtvThuocDien !== null ? kdtvThuocDien : (effMapped?.warnings?.kdtvSoatBang?.thuocDien ?? null);
  if (effKdtv === false) {
    procedures = procedures.filter((p) => p.code !== 'kiem-dich-thuc-vat' && p.code !== 'kiem-dich-dong-vat');
  }

  const csInDucTienDaHa = (effMapped?.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN');
  if (
    csInDucTienDaHa
    && effMapped?.policyLevel !== 'BLOCKING'
    && effMapped?.warnings
    && !effMapped.warnings.requiresLicense
    && !effMapped.warnings.requiresInspection
    && !effMapped.warnings.requiresQuarantine
    && !effMapped.warnings.dualUseControl
  ) {
    procedures = [];
  }

  // Lệnh cấm của danh mục in sẵn mã: thẻ ghi đúng cơ quan và điều luật của dòng cấm, không ghi hai bộ của thẻ chung.
  const cam = (effMapped?.policyByName || []).find((m) => m.level === 'BLOCKING' && m.loaiTacDong === 'CAM_NHAP_KHAU'); const coQuan = cam && require('./ministries').getMinistry(cam.coQuan)?.fullNameVi;
  return mergeBlockingPolicyProcedures(procedures, effMapped?.policyLines, { kdtvThuocDien: effKdtv }).map((p) => (coQuan && p.code === 'cam-nhap-khau'
    ? { ...p, ministry: cam.coQuan, ministryLabel: coQuan, agency: `Cơ quan Hải quan và ${coQuan}`, legalBasis: `${cam.canCu}; ${cam.nguon}` } : choNguoiDoc && p.code === 'phe-lieu' ? theHoSoPheLieu(p, effHs) : theoMucRuiRo(p, effMapped?.policyLines, effHs)));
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
  getProceduresForHs,
  mergeBlockingPolicyProcedures,
  mapBlockingLineToProcedureCode,
  getProcedureByCode,
  listProcedures,
  normalizeType,
  normalizeCondition,
  suyDienTinhTrangMayQuaSuDungTuTen,
  danhGiaMayMocQuaSuDung,
  MAY_MOC_QUA_SU_DUNG,
};
