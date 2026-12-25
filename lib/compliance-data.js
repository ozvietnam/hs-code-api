const fs = require('fs');
const path = require('path');
const { batGiuCongSuatVaLocDc, khongCanSoPhaTheoBieu } = require('./giu-cong-suat-loc-dc');

/**
 * HS_CHE_DO_GIAM_HOI_THUA (#3221): mặc định TẮT (trống / off / tat / 0 / false / no / mac-dinh).
 * Bật cả 3 cơ chế: on | 1 | true | yes | all | day-du.
 * Bật bậc thang (ngăn bởi dấu phẩy, +, | hoặc khoảng trắng):
 *   - loc-unknowns (hoặc 3a): lọc r1.verify.unknowns đã có căn cứ trước khi chốt dòng 8 số
 *   - tu-tra-loi-dong8 (hoặc 3b): tự trả lời tất định điều kiện DONG_8 có trích nguyên văn
 *   - tach-truong-khai (hoặc 3c): tách câu TRUONG_KHAI sang truongKhaiThieu và nâng REVIEW qua 6 cổng
 */
function coCheDoGiamHoiThua(muc) {
  const raw = String(process.env.HS_CHE_DO_GIAM_HOI_THUA ?? '').trim().toLowerCase();
  if (!raw || raw === 'off' || raw === 'tat' || raw === '0' || raw === 'false' || raw === 'no' || raw === 'mac-dinh') return false;
  if (raw === 'on' || raw === '1' || raw === 'true' || raw === 'yes' || raw === 'all' || raw === 'day-du') return true;
  const tap = new Set(raw.split(/[,+|\s]+/).filter(Boolean));
  return tap.has(muc) || tap.has('on') || tap.has('all') || tap.has('day-du');
}

function batTachTruongKhaiHoi() {
  return coCheDoGiamHoiThua('tach-truong-khai') || coCheDoGiamHoiThua('3c');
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

// Mã vùng Node biết tên mà ISO 3166-1 không có (đảo, khối nước, mã thử).
const KHONG_THUOC_ISO = new Set('AC CP CQ DG EA EU EZ IC QO TA UN XA XB XK ZZ'.split(' '));
let _nuoc = null;
/** Đủ nước ISO 3166-1: bảng data/iso-3166-vn.json giữ tên đang dùng trên tờ khai, nước còn lại lấy tên có sẵn của Node. */
function nuocIso() {
  if (_nuoc) return _nuoc;
  const [vi, en] = ['vi', 'en'].map((ngu) => new Intl.DisplayNames([ngu], { type: 'region', fallback: 'none' }));
  const chu = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const them = chu.flatMap((a) => chu.map((b) => a + b))
    // Mã đã bỏ (SU, UK, YU) bị Intl.Locale đổi sang mã khác nên không qua.
    .filter((ma) => vi.of(ma) && !KHONG_THUOC_ISO.has(ma) && new Intl.Locale(`und-${ma}`).region === ma && !iso3166Data.countries.some((c) => c.alpha2 === ma))
    .map((ma) => ({ alpha2: ma, nameVi: vi.of(ma), nameEn: en.of(ma) }));
  return (_nuoc = [...iso3166Data.countries, ...them]);
}

function getCountryByAlpha2(alpha2) {
  const code = String(alpha2 || '').toUpperCase();
  return nuocIso().find((c) => c.alpha2 === code) || null;
}

function getCountryByName(name) {
  const boDau = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
  const n = boDau(name);
  if (!n) return null;
  // Trùng cả tên thì xét mọi nước; khớp một phần thì phải từ đầu một từ và chỉ xét bảng nước hay gặp ("Nga" không phải Singapore, "Mỹ" không phải Myanmar).
  return nuocIso().find((c) => boDau(c.nameVi) === n || boDau(c.nameEn) === n)
    || iso3166Data.countries.find((c) => ` ${boDau(c.nameVi)} ${boDau(c.nameEn)}`.includes(` ${n}`)) || null;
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
    // Dòng 8 số nằm dưới nút "Bộ phận" của biểu thuế khai theo khuôn bộ phận, không theo khuôn cả cái máy (#3233 S7).
    const idBoPhan = Object.keys(headingRule.boPhan || {}).find((id) => headingRule.boPhan[id].split(' ').some((x) => x.startsWith(hs.endsWith('00') ? hs.slice(0, 6) : hs))); // gọi mã 6 số: đuôi 00
    const idPhanNhom = !idBoPhan ? headingRule.phanNhom?.[hs.slice(0, 6)] : null;
    const khuon = idBoPhan
      ? headingFieldsData.khuonBoPhan[idBoPhan]
      : (idPhanNhom && headingFieldsData.khuonPhanNhom?.[idPhanNhom]) || headingRule;
    required = [...new Set(khuon.required || [])];
    recommended = [...new Set((khuon.recommended || []).filter((k) => !required.includes(k)))];
    source = 'heading';
    titleVi = khuon === headingRule ? headingRule.titleVi : khuon.noteVi.split(' — ')[0];
    noteVi = khuon.noteVi;
    template = khuon.template;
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
  coCheDoGiamHoiThua,
  batTachTruongKhaiHoi,
};
