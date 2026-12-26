#!/usr/bin/env node
/**
 * Sinh data/heading-declaration-fields.json từ biểu thuế + template chuyên gia 4 số.
 * Chạy: npm run build:declaration-fields
 */
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const { resolveTemplateId, resolveSubheadingTemplateId, resolvePartTemplateId, TEMPLATES } = require('./lib/declaration-field-templates.js');
const { duongDanNguyenVan } = require('./lib/hs-breadcrumb.js');
const { traChinh } = require('./lib/bieu-thue-2026.js');
const { sxTho } = require('./lib/sx-tat-dinh.js');

const tax = JSON.parse(readFileSync(join(root, 'data', 'tax.json'), 'utf8'));
const catalog = JSON.parse(readFileSync(join(root, 'data', 'chapter-declaration-fields.json'), 'utf8'));
const hsOverrides = JSON.parse(
  readFileSync(join(root, 'data', 'hs-declaration-overrides.json'), 'utf8')
);

const PRIORITY_CHAPTERS = new Set([
  '33', '34', '39', '40', '61', '62', '63', '64', '70', '73', '82', '84', '85', '90', '94',
]);

const headingMeta = {};
for (const [hs, row] of Object.entries(tax)) {
  const ch = hs.slice(0, 2);
  if (!PRIORITY_CHAPTERS.has(ch) && !resolveTemplateId(hs.slice(0, 4))) continue;
  const heading = hs.slice(0, 4);
  if (!headingMeta[heading]) {
    headingMeta[heading] = {
      chapter: ch,
      // Dòng đầu của nhóm có thể là dòng CON ("- - Thích hợp dùng cho quạt điện") — tên đó
      // không phải tên nhóm; để null rồi lấy từ template bên dưới.
      titleVi: /^\s*-/.test(row.vn || '') ? null : (row.vn || '').replace(/\s+/g, ' ').trim(),
      sampleHs: hs,
      subcodeCount: 0,
    };
  }
  headingMeta[heading].subcodeCount += 1;
  const khuonNhom = resolveTemplateId(heading);
  const khuonBoPhan = khuonNhom && resolvePartTemplateId(khuonNhom, ch, [...(duongDanNguyenVan(hs)?.en || []), traChinh(hs)?.moTaEn || '']);
  if (khuonBoPhan) {
    ((headingMeta[heading].boPhan ??= {})[khuonBoPhan] ??= []).push(hs);
  } else {
    const hs6 = hs.slice(0, 6);
    const khuonPn = khuonNhom && resolveSubheadingTemplateId(hs6);
    if (khuonPn && khuonPn !== khuonNhom && TEMPLATES[khuonPn]) {
      (headingMeta[heading].phanNhom ??= {})[hs6] = khuonPn;
    }
  }
}

const headings = {};
let mapped = 0;
let fallback = 0;

// sxTho (OZV-373): thứ tự này đi vào data/heading-declaration-fields.json ⇒ tất định, không theo ICU của máy chạy.
for (const [heading, meta] of Object.entries(headingMeta).sort(([a], [b]) => sxTho(a, b))) {
  const templateId = resolveTemplateId(heading);
  const template = templateId ? TEMPLATES[templateId] : null;
  if (template) {
    mapped += 1;
    headings[heading] = {
      chapter: meta.chapter,
      titleVi: meta.titleVi || String(template.noteVi || '').split(' — ')[0] || null,
      template: templateId,
      required: [...template.required],
      recommended: [...(template.recommended || [])],
      noteVi: template.noteVi,
      subcodeCount: meta.subcodeCount,
      sampleHs: meta.sampleHs,
      // Dòng 8 số nằm dưới nút "Bộ phận" của biểu thuế: khai theo khuôn bộ phận, không theo khuôn cả cái máy.
      ...(meta.boPhan ? { boPhan: Object.fromEntries(Object.entries(meta.boPhan).sort(([a], [b]) => sxTho(a, b)).map(([id, hs]) => [id, hs.sort(sxTho).join(' ')])) } : {}),
      // Phân nhóm 6 số có bản chất thiết bị khác khuôn chung nhóm 4 số (vd quạt điện 8414.51/59/60 khác máy nén 8414).
      ...(meta.phanNhom ? { phanNhom: Object.fromEntries(Object.entries(meta.phanNhom).sort(([a], [b]) => sxTho(a, b))) } : {}),
    };
  } else {
    fallback += 1;
    const chFallback = catalog.chapters?.[meta.chapter];
    headings[heading] = {
      chapter: meta.chapter,
      titleVi: meta.titleVi,
      template: 'chapterFallback',
      required: [...(chFallback?.required || [])],
      recommended: [...(chFallback?.recommended || [])],
      noteVi: `Fallback chương ${meta.chapter} — cần bổ sung template nhóm ${heading}`,
      subcodeCount: meta.subcodeCount,
      sampleHs: meta.sampleHs,
    };
  }
}

const usedPhanNhomIds = [...new Set(
  Object.values(headings).flatMap((h) => Object.values(h.phanNhom || {}))
)].sort(sxTho);

const out = {
  version: new Date().toISOString().slice(0, 10),
  generatedBy: 'scripts/build-heading-declaration-fields.mjs',
  stats: {
    headings: Object.keys(headings).length,
    mappedTemplates: mapped,
    chapterFallback: fallback,
    hsOverrides: Object.keys(hsOverrides.hsCodes || {}).length,
  },
  khuonBoPhan: Object.fromEntries(['machinePart', 'officeMachinePart'].map((id) => [id, { ...TEMPLATES[id], template: id }])),
  ...(usedPhanNhomIds.length
    ? { khuonPhanNhom: Object.fromEntries(usedPhanNhomIds.map((id) => [id, { ...TEMPLATES[id], template: id }])) }
    : {}),
  headings,
};

writeFileSync(join(root, 'data', 'heading-declaration-fields.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(
  `Wrote heading-declaration-fields.json — ${out.stats.headings} headings (${mapped} templated, ${fallback} fallback)`
);
