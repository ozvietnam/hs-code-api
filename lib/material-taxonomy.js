const path = require('path');
const fs = require('fs');

const TAXONOMY_FILES = ['polymers', 'woods', 'fibers', 'chemicals', 'metals', 'rubbers', 'textiles'];
const MAX_MAT_CACHE = 512;
const matCache = new Map();

let mergedIndex = null;

function cloneMaterialHits(hits) {
  return hits.map((m) => ({ ...m, hsHints: m.hsHints.slice() }));
}

function loadTaxonomyFile(name) {
  const fullPath = path.join(__dirname, '..', 'data', 'taxonomy', `${name}.json`);
  if (!fs.existsSync(fullPath)) return {};
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function buildIndex() {
  if (mergedIndex) return mergedIndex;
  mergedIndex = [];
  for (const file of TAXONOMY_FILES) {
    const data = loadTaxonomyFile(file);
    for (const [key, meta] of Object.entries(data)) {
      const lowKey = key.toLowerCase();
      const lowAsciiSafe = /^[\x20-\x7e]+$/.test(lowKey) && lowKey === lowKey.toLowerCase();
      mergedIndex.push({
        key: lowKey,
        _re: lowKey.length >= 2 ? new RegExp(`\\b${lowKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : null,
        family: file,
        ...meta,
        asciiLowerSafe: lowAsciiSafe,
      });
      if (meta.nameVi) {
        const normVi = normalizeText(meta.nameVi);
        // Min 5 chars: avoids short normalized keys (e.g. "soi" for "Sồi") colliding with
        // common Vietnamese syllables ("sợi" = fiber) after diacritic stripping.
        if (normVi.length >= 5) {
          const viAsciiSafe = /^[\x20-\x7e]+$/.test(normVi) && normVi === normVi.toLowerCase();
          mergedIndex.push({
            key: normVi,
            _re: new RegExp(`\\b${normVi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
            family: file,
            aliasOf: key,
            ...meta,
            asciiLowerSafe: viAsciiSafe,
          });
        }
      }
    }
  }
  return mergedIndex;
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function detectMaterials(text) {
  const norm = normalizeText(text);
  const cached = matCache.get(norm);
  if (cached !== undefined) return cloneMaterialHits(cached);

  const hits = [];
  const seen = new Set();
  const index = buildIndex();

  for (let i = 0; i < index.length; i += 1) {
    const entry = index[i];
    const key = entry.key;
    if (key.length < 2) continue;
    if (!norm.includes(key)) {
      if (entry.asciiLowerSafe) continue;
      if (!(entry._re && entry._re.test(norm))) continue;
    }
    const id = entry.aliasOf || entry.key;
    if (seen.has(id)) continue;
    seen.add(id);
    hits.push({
      material: id,
      family: entry.family,
      nameVi: entry.nameVi || null,
      category: entry.category || entry.type || null,
      hsHints: (entry.hsHints || []).slice(),
    });
  }

  if (matCache.size >= MAX_MAT_CACHE) {
    const oldestKey = matCache.keys().next().value;
    matCache.delete(oldestKey);
  }
  matCache.set(norm, hits);
  return cloneMaterialHits(hits);
}

function materialExpansionTerms(text) {
  const materials = detectMaterials(text);
  const terms = new Set();
  const chapterPrefixes = new Set();

  for (const m of materials) {
    if (m.nameVi) terms.add(m.nameVi);
    terms.add(m.material);
    for (const hint of m.hsHints || []) {
      if (hint.length >= 2) {
        terms.add(hint);
        chapterPrefixes.add(hint.slice(0, 2));
      }
    }
  }

  return {
    materials,
    terms: [...terms],
    preferChapterPrefixes: [...chapterPrefixes],
  };
}

function listTaxonomySummary() {
  return TAXONOMY_FILES.map((name) => ({
    family: name,
    count: Object.keys(loadTaxonomyFile(name)).length,
  }));
}

module.exports = {
  detectMaterials,
  materialExpansionTerms,
  listTaxonomySummary,
};
