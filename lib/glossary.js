const glossaryData = require('../data/glossary-xnk.json');

const entries = glossaryData.entries || {};
const sortedKeys = Object.keys(entries).sort((a, b) => b.length - a.length);
const RULES = sortedKeys.map((key) => {
  const entry = entries[key];
  const vi = entry?.vi || null;
  const keyLower = key.toLowerCase();
  return {
    key,
    keyLower,
    asciiSafe: /^[\x20-\x7e]+$/.test(keyLower),
    re: new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'),
    entry,
    vi,
    viWords: vi ? vi.split(/\s+/).filter((w) => w.length >= 4) : [],
    expansion: entry?.expansion || null,
    isBrandHint: Boolean(entry?.category === 'brand' || entry?.hsHint),
    hasCategory: Boolean(entry?.category && entry.category !== 'brand'),
  };
});

const BRAND_HINT_RULES = RULES.filter((r) => r.isBrandHint);
const CATEGORY_HINT_RULES = RULES.filter((r) => r.hasCategory);

const MAX_GLOSSARY_CACHE = 512;
const translateCache = new Map();
const brandHintCache = new Map();
const categoryHintCache = new Map();
const expansionTermsCache = new Map();

function fifoSet(cache, key, value) {
  if (cache.size >= MAX_GLOSSARY_CACHE) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, value);
}

function lookup(term) {
  const key = String(term || '').toLowerCase();
  return entries[key] || entries[term] || null;
}

function translateToVi(text) {
  const raw = String(text || '');
  if (translateCache.has(raw)) return translateCache.get(raw);

  let out = raw;
  let outLower = out.toLowerCase();
  for (let i = 0; i < RULES.length; i += 1) {
    const r = RULES[i];
    if (!r.vi) continue;
    if (r.asciiSafe && !outLower.includes(r.keyLower)) continue;
    const next = out.replace(r.re, r.vi);
    if (next !== out) {
      out = next;
      outLower = out.toLowerCase();
    }
  }
  const result = out.replace(/\s+/g, ' ').trim();
  fifoSet(translateCache, raw, result);
  return result;
}

function getBrandHint(text) {
  const lower = String(text || '').toLowerCase();
  if (brandHintCache.has(lower)) {
    const cached = brandHintCache.get(lower);
    return cached ? { ...cached } : null;
  }
  let found = null;
  for (let i = 0; i < BRAND_HINT_RULES.length; i += 1) {
    const r = BRAND_HINT_RULES[i];
    if (lower.includes(r.keyLower)) {
      found = { term: r.key, hsHint: r.entry.hsHint || null, vi: r.vi };
      break;
    }
  }
  fifoSet(brandHintCache, lower, found);
  return found ? { ...found } : null;
}

function getCategoryHint(text) {
  const lower = String(text || '').toLowerCase();
  const cached = categoryHintCache.get(lower);
  if (cached !== undefined) return cached.map((h) => ({ ...h }));

  const hints = [];
  for (let i = 0; i < CATEGORY_HINT_RULES.length; i += 1) {
    const r = CATEGORY_HINT_RULES[i];
    if (lower.includes(r.keyLower)) {
      hints.push({ term: r.key, category: r.entry.category, vi: r.vi });
    }
  }
  fifoSet(categoryHintCache, lower, hints);
  return hints.map((h) => ({ ...h }));
}

function glossaryExpansionTerms(text) {
  const lower = String(text || '').toLowerCase();
  const cached = expansionTermsCache.get(lower);
  if (cached !== undefined) return cached.slice();

  const terms = new Set();
  for (let i = 0; i < RULES.length; i += 1) {
    const r = RULES[i];
    if (!lower.includes(r.keyLower)) continue;
    if (r.vi) {
      terms.add(r.vi);
      for (let j = 0; j < r.viWords.length; j += 1) terms.add(r.viWords[j]);
    }
    if (r.expansion) terms.add(r.expansion);
  }
  const result = [...terms];
  fifoSet(expansionTermsCache, lower, result);
  return result.slice();
}

module.exports = {
  glossaryData,
  translateToVi,
  getBrandHint,
  getCategoryHint,
  glossaryExpansionTerms,
  lookup,
};
