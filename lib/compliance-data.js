const fs = require('fs');
const path = require('path');
const { batGiuCongSuatVaLocDc, khongCanSoPhaTheoBieu } = require('./giu-cong-suat-loc-dc');

/** HS_TACH_TRUONG_KHAI_HOI (#3221 mục 3c): on|1|true|yes = bật; mặc định TẮT. Đọc lúc gọi. */
function batTachTruongKhaiHoi() {
  return ['on', '1', 'true', 'yes'].includes(String(process.env.HS_TACH_TRUONG_KHAI_HOI ?? '').trim().toLowerCase());
}

const TRUONG_VAN_HANH_MAY = new Set([
  'power', 'voltage', 'frequency', 'phaseCount', 'rpm',
  'machineFunction', 'applianceFunction', 'flowRate', 'coolingCapacity',
  'refrigerant', 'capacity', 'spindlePower', 'controlType',
  'liftingCapacity', 'printingMethod', 'btu',
]);

/**
 * Kiểm tra mã 6/8 số có phải phân nhóm bộ phận nằm bên trong nhóm máy không (vd 851590 trong 8515, 841490 trong 8414).
 * Trả false với mã 4 số hoặc nhóm bản thân đã là nhóm bộ phận (8473, 8503, 8522, 8529, 8538, 8708, 8714...).
 */
function laPhanNhomBoPhanTrongNhomMay(rawCode) {
  const digits = String(rawCode || '').replace(/\D/g, '');
  if (digits.length < 6) return false;
  const h4 = digits.slice(0, 4);
  const h6 = digits.slice(0, 6);
  try {
    const T = require('./hs-tree.js');
    const t4 = String(T.nodeOf(h4)?.tenVi || '').replace(/^[-–\s]+/, '').trim();
    if (/^(?:các\s+)?(?:bộ\s+phận|phụ\s+tùng)/iu.test(t4)) return false;
    const t6 = String(T.nodeOf(h6)?.tenVi || '').replace(/^[-–\s]+/, '').trim();
    if (/^(?:các\s+)?bộ\s+phận\b/iu.test(t6)) return true;
    let cur = digits.length >= 8 ? T.chaTang(digits.slice(0, 8)) : null;
    for (let i = 0; cur && cur !== h4 && i < 6; i += 1) {
      const tn = String(T.nodeOf(cur)?.tenVi || '').replace(/^[-–\s]+/, '').trim();
      if (/^(?:các\s+)?bộ\s+phận\b/iu.test(tn)) return true;
      cur = T.chaTang(cur);
    }
  } catch { return false; }
  return false;
}

function loadJson(fileName, fallback) {
  const fullPath = path.join(__dirname, '..', 'data', fileName);
  if (!fs.existsSync(fullPath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch {
    return fallback;
  }
}

const iso3166Data = loadJson('iso-3166-vn.json', { countries: [] });
const unitsTchqData = loadJson('units-tchq.json', { units: [] });
const chapterRulesData = loadJson('chapter-specific-rules.json', { chapters: {} });
const fieldCatalog = loadJson('chapter-declaration-fields.json', { fields: {}, chapters: {} });
const headingFieldsData = loadJson('heading-declaration-fields.json', { headings: {} });
const hsOverridesData = loadJson('hs-declaration-overrides.json', { hsCodes: {} });
const antiPatternsData = loadJson('anti-patterns.json', { patterns: [], validation: [] });

function getCountryByAlpha2(alpha2) {
  const code = String(alpha2 || '').toUpperCase();
  return iso3166Data.countries.find((c) => c.alpha2 === code) || null;
}

function getCountryByName(name) {
  const n = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
  return (
    iso3166Data.countries.find((c) => {
      const vi = (c.nameVi || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
      const en = (c.nameEn || '').toLowerCase();
      return vi === n || en === n || vi.includes(n) || en.includes(n);
    }) || null
  );
}

function getUnitByCode(code) {
  const u = String(code || '').toUpperCase();
  const byCode = unitsTchqData.units.find((item) => item.code === u);
  if (byCode) return byCode;
  const lower = String(code || '').toLowerCase();
  return (
    unitsTchqData.units.find(
      (item) =>
        item.nameVi?.toLowerCase() === lower ||
        item.nameEn?.toLowerCase() === lower
    ) || null
  );
}

function getChapterRules(chapter) {
  const ch = String(chapter || '').padStart(2, '0').slice(-2);
  return chapterRulesData.chapters[ch] || null;
}

function normalizeHsCode(hsCode) {
  return String(hsCode || '')
    .replace(/\D/g, '')
    .padStart(8, '0')
    .slice(0, 8);
}

function mapFieldKeys(keys) {
  const fields = fieldCatalog.fields || {};
  return (keys || []).map((key) => fields[key] || { key, labelVi: key, ecusHint: key, patterns: [] });
}

function applyHsOverride(required, recommended, hsRule) {
  let req = [...new Set(required || [])];
  let rec = [...new Set((recommended || []).filter((k) => !req.includes(k)))];
  if (hsRule.replace) {
    req = [...new Set(hsRule.required || [])];
    rec = [...new Set((hsRule.recommended || []).filter((k) => !req.includes(k)))];
    return { required: req, recommended: rec };
  }
  for (const key of hsRule.removeRequired || []) {
    req = req.filter((k) => k !== key);
    rec = rec.filter((k) => k !== key);
  }
  for (const key of hsRule.addRequired || []) {
    if (!req.includes(key)) req.push(key);
    rec = rec.filter((k) => k !== key);
  }
  for (const key of hsRule.addRecommended || []) {
    if (!req.includes(key) && !rec.includes(key)) rec.push(key);
  }
  return { required: req, recommended: rec };
}

/**
 * Resolve ECUS field requirements: HS 8 số → nhóm 6 số → nhóm 4 số → chương 2 số.
 * Tầng nhóm 6 số (OZV-1617) dành cho heading có khuôn quá rộng so với cách mã 8 số
 * thực tế chia trong nhóm con (vd 8536 áp switchgear cả heading, nhưng 853650 chỉ
 * chia theo loại công tắc + dòng <16A) — chốt ở data, mã 8 số vẫn thắng tầng này.
 */
function getDeclarationFieldSpec(hsCode, opts = {}) {
  const hs = normalizeHsCode(hsCode);
  if (!hs || hs === '00000000') return null;

  const chapter = String(parseInt(hs.slice(0, 2), 10)).padStart(2, '0');
  const heading = hs.slice(0, 4);
  const headingRule = headingFieldsData.headings?.[heading];
  const chapterRule = fieldCatalog.chapters?.[chapter];
  const groupRule = hsOverridesData.hsCodes?.[hs.slice(0, 6)];
  const hsRule = hsOverridesData.hsCodes?.[hs];

  let required = [];
  let recommended = [];
  let source = 'none';
  let titleVi = null;
  let noteVi = null;
  let template = null;

  if (headingRule) {
    required = [...new Set(headingRule.required || [])];
    recommended = [...new Set((headingRule.recommended || []).filter((k) => !required.includes(k)))];
    source = 'heading';
    titleVi = headingRule.titleVi;
    noteVi = headingRule.noteVi;
    template = headingRule.template;
  } else if (chapterRule) {
    required = [...new Set(chapterRule.required || [])];
    recommended = [...new Set((chapterRule.recommended || []).filter((k) => !required.includes(k)))];
    source = 'chapter';
    titleVi = chapterRule.titleVi;
  }

  if (groupRule) {
    const merged = applyHsOverride(required, recommended, groupRule);
    required = merged.required;
    recommended = merged.recommended;
    source = 'hs6';
    titleVi = groupRule.titleVi || titleVi;
    noteVi = groupRule.noteVi || noteVi;
  }

  if (hsRule) {
    const merged = applyHsOverride(required, recommended, hsRule);
    required = merged.required;
    recommended = merged.recommended;
    source = 'hs';
    titleVi = hsRule.titleVi || titleVi;
    noteVi = hsRule.noteVi || noteVi;
  }

  if (batGiuCongSuatVaLocDc() && khongCanSoPhaTheoBieu(opts?.rawCode ?? hsCode)) {
    required = required.filter((k) => k !== 'phaseCount');
    recommended = recommended.filter((k) => k !== 'phaseCount');
  }

  // #3221 (3c-1): trường vận hành của nhóm máy không áp lên phân nhóm bộ phận khi không có ghi đè hs6/hs8.
  // Thay thế bằng khuôn bộ phận máy (theo 8503: application, material, dimensions, modelNumber / form) để không
  // bao giờ trả required: [] hay null hoặc noteVi lệch với required (P0-2 #3223).
  if (batTachTruongKhaiHoi() && (source === 'heading' || source === 'chapter') && laPhanNhomBoPhanTrongNhomMay(opts?.rawCode ?? hsCode)) {
    const hasRemoved = required.some((k) => TRUONG_VAN_HANH_MAY.has(k))
      || recommended.some((k) => TRUONG_VAN_HANH_MAY.has(k));
    required = required.filter((k) => !TRUONG_VAN_HANH_MAY.has(k));
    recommended = recommended.filter((k) => !TRUONG_VAN_HANH_MAY.has(k));
    if (hasRemoved) {
      const partSpec = headingFieldsData.headings?.['8503'];
      const partReq = partSpec?.required?.length ? partSpec.required : ['application', 'material', 'dimensions', 'modelNumber'];
      const partRec = partSpec?.recommended?.length ? partSpec.recommended : ['form'];
      required = [...new Set([...partReq, ...required])];
      recommended = [...new Set([...partRec, ...recommended].filter((k) => !required.includes(k)))];
      if (partSpec) {
        titleVi = partSpec.titleVi || titleVi;
        noteVi = partSpec.noteVi || noteVi;
        template = partSpec.template || template;
      }
      source = 'parts-fallback';
    }
  }

  if (!required.length && !recommended.length) return null;

  return {
    hsCode: hs,
    chapter,
    heading,
    source,
    template,
    titleVi,
    noteVi,
    required: mapFieldKeys(required),
    recommended: mapFieldKeys(recommended),
    headingMeta: headingRule
      ? { subcodeCount: headingRule.subcodeCount, sampleHs: headingRule.sampleHs }
      : null,
  };
}

/** @deprecated use getDeclarationFieldSpec */
function getChapterDeclarationSpec(chapter, hsCode) {
  return getDeclarationFieldSpec(hsCode || `${String(chapter).padStart(2, '0')}000000`);
}

function listAntiPatterns() {
  return antiPatternsData.patterns || [];
}

module.exports = {
  iso3166Data,
  unitsTchqData,
  chapterRulesData,
  fieldCatalog,
  headingFieldsData,
  hsOverridesData,
  antiPatternsData,
  getCountryByAlpha2,
  getCountryByName,
  getUnitByCode,
  getChapterRules,
  applyHsOverride,
  getDeclarationFieldSpec,
  getChapterDeclarationSpec,
  listAntiPatterns,
  batTachTruongKhaiHoi,
  laPhanNhomBoPhanTrongNhomMay,
  TRUONG_VAN_HANH_MAY,
};
