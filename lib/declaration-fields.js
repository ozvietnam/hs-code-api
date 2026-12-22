// lib/declaration-fields.js — danh mục trường cần khai theo nhóm hàng, dạng dùng được cho
// ERP và addon: nhãn tiếng Việt, câu hỏi tiếng Việt + tiếng Trung (gửi shop), nhãn tiếng
// Trung hay gặp trên trang nguồn. Nguồn: getDeclarationFieldSpec (HS 8 số → nhóm 4 số →
// chương) + từ điển mở data/attribute-synonyms-zh.json.
//
// Kế hoạch OZSource H3 + H6: danh sách "còn thiếu" lấy theo NHÓM 4 SỐ thay vì mẫu chung
// của chương (SSD không còn bị đòi điện áp, công suất).

const { getDeclarationFieldSpec, fieldCatalog } = require('./compliance-data');
const { dictionary, presentKeysFromZh } = require('./zh-specs');
const { registry, isPresent, haystacks } = require('./attributes');
const { removeDiacritics } = require('./search-utils');
const { batGiuCongSuatVaLocDc, daCoSoPhaHoacDcTrongChu } = require('./giu-cong-suat-loc-dc');

/** "8413" | "841370" | "84137011" → mã 8 số để tra (nhóm/phân nhóm đệm 0 bên phải). */
function toLookupHs(code) {
  const d = String(code || '').replace(/\D/g, '');
  if (d.length < 4) return null;
  return d.slice(0, 8).padEnd(8, '0');
}

function enrichField(f, required) {
  const zh = dictionary().keys?.[f.key]?.zh || [];
  const hint = f.ecusHint && f.ecusHint !== f.key ? ` (${f.ecusHint})` : '';
  return {
    key: f.key,
    labelVi: f.labelVi || f.key,
    required,
    ecusHint: f.ecusHint || null,
    examples: f.examples || [],
    zhLabels: zh,
    questionVi: `${f.labelVi || f.key} của hàng là gì?${hint}`,
    questionZh: zh.length ? `请问${zh[0]}是什么？` : null,
  };
}

/**
 * declarationFields(code) → { hsCode, heading, chapter, source, template, titleVi, noteVi, fields: [...] } | null
 * code: 4, 6 hoặc 8 số. 4/6 số thì chỉ áp quy tắc nhóm/chương (không có ngoại lệ 8 số).
 */
function declarationFields(code) {
  const hs = toLookupHs(code);
  if (!hs) return null;
  const spec = getDeclarationFieldSpec(hs, { rawCode: code });
  if (!spec) return null;
  const exact = String(code).replace(/\D/g, '').length >= 8;
  return {
    hsCode: exact ? spec.hsCode : null,
    heading: spec.heading,
    chapter: spec.chapter,
    source: spec.source,
    template: spec.template,
    titleVi: spec.titleVi,
    noteVi: spec.noteVi,
    fields: [
      ...spec.required.map((f) => enrichField(f, true)),
      ...spec.recommended.map((f) => enrichField(f, false)),
    ],
  };
}

const RE_GIA_TRI_RONG_KT = /^(?:-|n\/a|none|null|undefined|chua\s*ro|khong\s*ro|\?+)$/i;

function laGiaTriKichThuocHopLe(v) {
  if (v == null) return false;
  const s = String(v).trim();
  if (!s) return false;
  const f = removeDiacritics(s).toLowerCase().replace(/\s+/g, ' ').trim();
  return !RE_GIA_TRI_RONG_KT.test(f);
}

function fieldPresent(field, attrs, hays) {
  if (field.key === 'dimensions') {
    const kT = attrs?.thongSo;
    const kA = attrs?.attributes;
    const ungVien = [
      attrs?.dimensions, attrs?.kichThuoc, attrs?.kich_thuoc, attrs?.size, attrs?.quyCach,
      ...(kT && typeof kT === 'object' ? [kT.dimensions, kT.kichThuoc, kT.kich_thuoc, kT.size, kT.quyCach] : []),
      ...(kA && typeof kA === 'object' ? [kA.dimensions, kA.kichThuoc, kA.kich_thuoc, kA.size, kA.quyCach] : []),
    ];
    if (ungVien.some(laGiaTriKichThuocHopLe)) return true;
  } else if (attrs[field.key] != null && String(attrs[field.key]).trim() !== '') {
    return true;
  }
  if (hays.zhKeys.has(field.key)) return true;
  if (batGiuCongSuatVaLocDc() && field.key === 'phaseCount' && daCoSoPhaHoacDcTrongChu(hays.raw)) return true;
  if (registry()[field.key]) return isPresent(field.key, attrs, hays);
  for (const pat of field.patterns || []) {
    try {
      if (new RegExp(pat, 'iu').test(hays.raw) || new RegExp(removeDiacritics(pat), 'i').test(hays.folded)) return true;
    } catch { /* regex hỏng → bỏ qua */ }
  }
  return false;
}

/**
 * missingStructured(code, attrs) → [{ key, labelVi, required, heading, questionVi, questionZh, zhLabels }]
 * Chỉ trả trường BẮT BUỘC chưa có trong hồ sơ (field có cấu trúc, chữ tiếng Việt, hoặc
 * thông số tiếng Trung khớp từ điển).
 */
function missingStructured(code, attrs = {}) {
  const hs = toLookupHs(code);
  if (!hs) return [];
  const spec = getDeclarationFieldSpec(hs, { rawCode: code });
  if (!spec) return [];
  const hays = haystacks(attrs);
  if (!hays.zhKeys) hays.zhKeys = presentKeysFromZh(attrs.nameZh, attrs.specs, attrs.specsZh);
  return spec.required
    .filter((f) => !fieldPresent(f, attrs, hays))
    .map((f) => ({ ...enrichField(f, true), heading: spec.heading }));
}

/**
 * chapterDeclarationFields(chapter) → khuôn khai CHUNG của một chương 2 số (dùng khi chưa có
 * danh mục theo nhóm 4 số): { chapter, titleVi, source:'chapter', version, legalRefs, fields:[...] }
 * | null. Nguồn: data/chapter-declaration-fields.json (tĩnh). Dùng lại enrichField để đồng shape
 * với declarationFields (fields có questionVi/questionZh/required/zhLabels).
 */
function chapterDeclarationFields(chapter) {
  const ch = String(chapter || '').replace(/\D/g, '');
  if (ch.length < 2) return null;
  const ch2 = String(parseInt(ch.slice(0, 2), 10)).padStart(2, '0');
  const rule = (fieldCatalog.chapters || {})[ch2];
  if (!rule) return null;
  const catalog = fieldCatalog.fields || {};
  const resolve = (key) => catalog[key] || { key, labelVi: key };
  return {
    chapter: ch2,
    titleVi: rule.titleVi || null,
    source: 'chapter',
    version: fieldCatalog.version || null,
    legalRefs: fieldCatalog.legalRefs || [],
    fields: [
      ...(rule.required || []).map((k) => enrichField(resolve(k), true)),
      ...(rule.recommended || []).map((k) => enrichField(resolve(k), false)),
    ],
  };
}

/**
 * Xác định tất định tập khoá trường khai báo TT39 đã có mặt trong dữ liệu đầu vào
 * (tenHang, moTa, model, brand, specs, nameZh, specsZh).
 * Tái sử dụng fieldCatalog.fields, haystacks, presentKeysFromZh và fieldPresent.
 * @param {Iterable<string>} keys
 * @param {object} attrs
 * @returns {Set<string>}
 */
function daCoTruongTrongMoTa(keys, attrs = {}) {
  const daCo = new Set();
  if (!keys || !attrs || typeof attrs !== 'object') return daCo;
  const catalog = fieldCatalog.fields || {};
  const specsParts = [attrs.specs, attrs.moTa, attrs.model, attrs.brand]
    .filter((v) => v != null && String(v).trim() !== '')
    .map((v) => String(v).trim());
  const a = {
    ...attrs,
    ...(specsParts.length ? { specs: specsParts.join(' | ') } : {}),
    ...(attrs.model != null && String(attrs.model).trim() !== '' && attrs.modelNumber == null
      ? { modelNumber: String(attrs.model).trim() }
      : {}),
  };
  const hays = haystacks(a);
  if (!hays.zhKeys) hays.zhKeys = presentKeysFromZh(a.nameZh, a.specs, a.specsZh);
  for (const key of keys) {
    const field = catalog[key];
    if (!field) continue;
    if (fieldPresent(field, a, hays)) daCo.add(key);
  }
  return daCo;
}

module.exports = { declarationFields, missingStructured, toLookupHs, chapterDeclarationFields, daCoTruongTrongMoTa };
