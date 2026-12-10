const brandProductMap = require('../data/brand-product-map.json');
const englishProductMap = require('../data/english-product-map.json');
const vnProductSynonyms = require('../data/vn-product-synonyms.json');
const { glossaryExpansionTerms, translateToVi } = require('./glossary');
const { materialExpansionTerms } = require('./material-taxonomy');

function removeDiacritics(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function normPhrase(s) {
  return String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function hasWholePhrase(padded, phrase) {
  return Boolean(phrase) && padded.includes(` ${phrase} `);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NOISE_TOKEN =
  /^(pro|max|plus|mini|ultra|lite|new|series|gen\d*|(\d+(\.\d+)?)?(kg|ml|kw|ghz|mhz|gb|tb|m3|cm|mm|inch)|\d+(\.\d+)?(g|l|w|v|in)?)$/i;

function cleanToken(tok) {
  return String(tok || '')
    .replace(/^[,;:()"'-]+/, '')
    .replace(/[,;:()"'-]+$/, '');
}

function stripNoiseTokens(tokens) {
  return tokens
    .map(cleanToken)
    .filter((t) => t.length >= 2 && !NOISE_TOKEN.test(t));
}

const VN_ENTRIES = Object.keys(vnProductSynonyms)
  .sort((a, b) => b.length - a.length)
  .map((key) => {
    const keyPlain = removeDiacritics(key);
    const synonyms = (vnProductSynonyms[key] || []).map((syn) => ({
      syn,
      isHint4: /^\d{4}$/.test(syn),
      words4: syn.split(/\s+/).filter((w) => w.length >= 4),
    }));
    return {
      key,
      keyPlain,
      keyNorm: normPhrase(key),
      keyPlainNorm: normPhrase(keyPlain),
      synonyms,
    };
  });

const EN_ENTRIES = Object.keys(englishProductMap)
  .sort((a, b) => b.length - a.length)
  .map((key) => {
    const vnTerms = englishProductMap[key];
    if (!vnTerms || !vnTerms.length) return null;
    const keyNorm = normPhrase(key);
    const pluralRe =
      keyNorm.length >= 4 && /^[a-z0-9 ]+$/.test(keyNorm)
        ? new RegExp(`(?:^| )${escapeRe(keyNorm)}(?:e?s)?(?= |$)`)
        : null;
    return {
      key,
      keyNorm,
      pluralRe,
      terms: vnTerms.map((vn) => ({ vn, words2: vn.split(/\s+/).filter((w) => w.length >= 2) })),
    };
  })
  .filter(Boolean);

const BRAND_ENTRIES = Object.entries(brandProductMap).map(([brand, categories]) => {
  const brandLower = brand.toLowerCase();
  const brandPlain = removeDiacritics(brandLower);
  return {
    brand,
    brandLower,
    brandPlain,
    brandNorm: normPhrase(brandLower),
    brandPlainNorm: normPhrase(brandPlain),
    cats: (categories || []).map((cat) => ({
      cat,
      words5: cat.split(/\s+/).filter((w) => w.length >= 5),
    })),
  };
});

function firstPhraseToken(phrase) {
  if (!phrase) return '';
  const idx = phrase.indexOf(' ');
  return idx === -1 ? phrase : phrase.slice(0, idx);
}

function pushPosting(map, tok, index) {
  if (!tok) return;
  let list = map.get(tok);
  if (!list) {
    list = [index];
    map.set(tok, list);
  } else if (list[list.length - 1] !== index) {
    list.push(index);
  }
}

function freezePostingMap(rawMap) {
  const frozen = new Map();
  for (const [tok, list] of rawMap) {
    frozen.set(tok, Int32Array.from(list));
  }
  return frozen;
}

function addPostings(postings, seen, out) {
  if (!postings) return;
  for (let i = 0; i < postings.length; i += 1) {
    const idx = postings[i];
    if (seen[idx] === 0) {
      seen[idx] = 1;
      out.push(idx);
    }
  }
}

const vnRawMap = new Map();
const vnAlwaysList = [];
for (let i = 0; i < VN_ENTRIES.length; i += 1) {
  const { keyNorm, keyPlainNorm } = VN_ENTRIES[i];
  const t1 = firstPhraseToken(keyNorm);
  const t2 = firstPhraseToken(keyPlainNorm);
  if (!t1 && !t2) {
    vnAlwaysList.push(i);
  } else {
    pushPosting(vnRawMap, t1, i);
    pushPosting(vnRawMap, t2, i);
  }
}
const vnByTok = freezePostingMap(vnRawMap);
const vnAlways = Int32Array.from(vnAlwaysList);
const vnSeen = new Uint8Array(VN_ENTRIES.length);

const enRawMap = new Map();
const enAlwaysList = [];
for (let i = 0; i < EN_ENTRIES.length; i += 1) {
  const { keyNorm, pluralRe } = EN_ENTRIES[i];
  if (!keyNorm) {
    enAlwaysList.push(i);
    continue;
  }
  const spaceIdx = keyNorm.indexOf(' ');
  const firstWord = spaceIdx === -1 ? keyNorm : keyNorm.slice(0, spaceIdx);
  pushPosting(enRawMap, firstWord, i);
  if (spaceIdx === -1 && pluralRe !== null) {
    pushPosting(enRawMap, `${firstWord}s`, i);
    pushPosting(enRawMap, `${firstWord}es`, i);
  }
}
const enByTok = freezePostingMap(enRawMap);
const enAlways = Int32Array.from(enAlwaysList);
const enSeen = new Uint8Array(EN_ENTRIES.length);

const brandRawMap = new Map();
const brandAlwaysList = [];
for (let i = 0; i < BRAND_ENTRIES.length; i += 1) {
  const { brandLower, brandPlain, brandNorm, brandPlainNorm } = BRAND_ENTRIES[i];
  const t1 = firstPhraseToken(brandNorm);
  const t2 = firstPhraseToken(brandPlainNorm);
  if (!t1 && !t2 && !brandLower && !brandPlain) {
    brandAlwaysList.push(i);
  } else {
    pushPosting(brandRawMap, t1, i);
    pushPosting(brandRawMap, t2, i);
    pushPosting(brandRawMap, brandLower, i);
    pushPosting(brandRawMap, brandPlain, i);
  }
}
const brandByTok = freezePostingMap(brandRawMap);
const brandAlways = Int32Array.from(brandAlwaysList);
const brandSeen = new Uint8Array(BRAND_ENTRIES.length);

const MAX_EXPAND_CACHE = 1024;
const expandCache = new Map();

function cloneExpandResult(tpl, raw) {
  return {
    original: raw,
    translatedQuery: tpl.translatedQuery,
    query: tpl.query,
    keywordTokens: tpl.keywordTokens.slice(),
    headingHints: tpl.headingHints.slice(),
    expansionSources: tpl.expansionSources.map((s) =>
      Array.isArray(s.hsHints) ? { ...s, hsHints: s.hsHints.slice() } : { ...s },
    ),
    materialsDetected: tpl.materialsDetected.map((m) => ({
      ...m,
      hsHints: m.hsHints.slice(),
    })),
    preferChapterPrefixes: tpl.preferChapterPrefixes.slice(),
  };
}

function expandSearchQuery(raw) {
  const original = String(raw || '').trim();
  if (!original) {
    return { original: raw, query: '', keywordTokens: [], expansionSources: [] };
  }
  const cached = expandCache.get(original);
  if (cached !== undefined) {
    return cloneExpandResult(cached, raw);
  }

  const translated = translateToVi(original);
  const lower = translated.toLowerCase();
  if (!lower) {
    return { original: raw, query: '', keywordTokens: [], expansionSources: [] };
  }

  const tokens = stripNoiseTokens(lower.split(/\s+/).filter(Boolean));
  const expansionTerms = new Set(tokens);
  const expansionSources = [];
  // Mã NHÓM 4 số do từ điển gợi ý ("tủ lạnh" → 8418). Trước đây được add vào
  // expansionTerms rồi bị stripNoiseTokens (nhánh \d+) xoá luôn → +60 điểm cho
  // dòng cùng nhóm và chapterHint trong search-utils là code chết. Giữ riêng và
  // nối lại sau bộ lọc; số người GÕ (kích thước, năm) vẫn bị lọc như cũ.
  const headingHints = new Set();

  const lowerPlain = removeDiacritics(lower);
  const trimmedLower = normPhrase(lower);
  const paddedLower = trimmedLower ? ` ${trimmedLower} ` : '';
  const trimmedPlain = normPhrase(lowerPlain);
  const paddedPlain = trimmedPlain ? ` ${trimmedPlain} ` : '';
  const lowerToks = trimmedLower ? trimmedLower.split(' ') : [];
  const plainToks = trimmedPlain ? trimmedPlain.split(' ') : [];

  const vnCand = [];
  try {
    addPostings(vnAlways, vnSeen, vnCand);
    for (let i = 0; i < lowerToks.length; i += 1) addPostings(vnByTok.get(lowerToks[i]), vnSeen, vnCand);
    for (let i = 0; i < plainToks.length; i += 1) addPostings(vnByTok.get(plainToks[i]), vnSeen, vnCand);
  } finally {
    for (let i = 0; i < vnCand.length; i += 1) vnSeen[vnCand[i]] = 0;
  }
  if (vnCand.length > 1) vnCand.sort((a, b) => a - b);

  for (let idx = 0; idx < vnCand.length; idx += 1) {
    const { key, keyNorm, keyPlainNorm, synonyms } = VN_ENTRIES[vnCand[idx]];
    if (!hasWholePhrase(paddedLower, keyNorm) && !hasWholePhrase(paddedPlain, keyPlainNorm)) continue;
    // Danh ngữ tiếng Việt đặt DANH TỪ LÕI trước: "piston động cơ xe máy" là piston,
    // không phải xe máy. Chỉ lấy mã nhóm gợi ý khi key đứng ĐẦU câu; key ở giữa/cuối
    // (bổ ngữ) vẫn được mở rộng từ đồng nghĩa nhưng không kéo nhóm.
    const keyAtHead =
      (Boolean(keyNorm) && (trimmedLower === keyNorm || trimmedLower.startsWith(`${keyNorm} `))) ||
      (Boolean(keyPlainNorm) && (trimmedPlain === keyPlainNorm || trimmedPlain.startsWith(`${keyPlainNorm} `)));
    for (let j = 0; j < synonyms.length; j += 1) {
      const s = synonyms[j];
      expansionTerms.add(s.syn);
      if (s.isHint4) {
        if (keyAtHead) headingHints.add(s.syn);
        continue;
      }
      for (let k = 0; k < s.words4.length; k += 1) expansionTerms.add(s.words4[k]);
    }
    expansionSources.push({ type: 'vn_synonym', term: key });
  }

  const enCand = [];
  try {
    addPostings(enAlways, enSeen, enCand);
    for (let i = 0; i < lowerToks.length; i += 1) addPostings(enByTok.get(lowerToks[i]), enSeen, enCand);
  } finally {
    for (let i = 0; i < enCand.length; i += 1) enSeen[enCand[i]] = 0;
  }
  if (enCand.length > 1) enCand.sort((a, b) => a - b);

  for (let idx = 0; idx < enCand.length; idx += 1) {
    const { key, keyNorm, pluralRe, terms } = EN_ENTRIES[enCand[idx]];
    const enHit = pluralRe ? pluralRe.test(trimmedLower) : hasWholePhrase(paddedLower, keyNorm);
    if (!enHit) continue;
    for (let j = 0; j < terms.length; j += 1) {
      const t = terms[j];
      expansionTerms.add(t.vn);
      for (let k = 0; k < t.words2.length; k += 1) expansionTerms.add(t.words2[k]);
    }
    expansionSources.push({ type: 'english', term: key });
  }

  const uniqueTokens = [...new Set(tokens)];
  const uniqueTokensSet = new Set(uniqueTokens);
  const uniqueTokensPlain = new Set(uniqueTokens.map(removeDiacritics));
  const brandCand = [];
  try {
    addPostings(brandAlways, brandSeen, brandCand);
    for (let i = 0; i < lowerToks.length; i += 1) addPostings(brandByTok.get(lowerToks[i]), brandSeen, brandCand);
    for (let i = 0; i < plainToks.length; i += 1) addPostings(brandByTok.get(plainToks[i]), brandSeen, brandCand);
    for (let i = 0; i < uniqueTokens.length; i += 1) addPostings(brandByTok.get(uniqueTokens[i]), brandSeen, brandCand);
    for (const pt of uniqueTokensPlain) addPostings(brandByTok.get(pt), brandSeen, brandCand);
  } finally {
    for (let i = 0; i < brandCand.length; i += 1) brandSeen[brandCand[i]] = 0;
  }
  if (brandCand.length > 1) brandCand.sort((a, b) => a - b);

  for (let idx = 0; idx < brandCand.length; idx += 1) {
    const { brand, brandLower, brandPlain, brandNorm, brandPlainNorm, cats } = BRAND_ENTRIES[brandCand[idx]];
    const brandHit =
      hasWholePhrase(paddedLower, brandNorm) ||
      hasWholePhrase(paddedPlain, brandPlainNorm) ||
      uniqueTokensSet.has(brandLower) ||
      uniqueTokensPlain.has(brandPlain);
    if (!brandHit) continue;
    for (let j = 0; j < cats.length; j += 1) {
      const c = cats[j];
      expansionTerms.add(c.cat);
      for (let k = 0; k < c.words5.length; k += 1) expansionTerms.add(c.words5[k]);
    }
    expansionSources.push({ type: 'brand', term: brand });
  }

  for (const term of glossaryExpansionTerms(original)) {
    expansionTerms.add(term);
    if (/^\d{4}$/.test(term)) {
      headingHints.add(term);
      continue;
    }
    term.split(/\s+/).forEach((w) => {
      if (w.length >= 4) expansionTerms.add(w);
    });
    expansionSources.push({ type: 'glossary', term });
  }

  const material = materialExpansionTerms(original);
  for (const term of material.terms) {
    expansionTerms.add(term);
    // gợi ý của vật liệu ("thép không gỉ" → 7219/7220/7304) là nhiều nhóm cùng lúc,
    // đã đi qua preferChapterPrefixes — không đưa vào headingHints kẻo +60 cho cả 7304
    if (/^\d{2,4}$/.test(term)) continue;
    term.split(/\s+/).forEach((w) => {
      if (w.length >= 3) expansionTerms.add(w);
    });
  }
  if (material.materials.length) {
    expansionSources.push({
      type: 'material',
      term: material.materials.map((m) => m.material).join(', '),
      hsHints: material.materials.flatMap((m) => m.hsHints || []),
    });
  }

  const keywordTokens = [];
  const seenKw = new Set();
  for (const t of expansionTerms) {
    const parts = t.split(/\s+/);
    for (let i = 0; i < parts.length; i += 1) {
      const cleaned = cleanToken(parts[i]);
      if (cleaned.length < 2 || NOISE_TOKEN.test(cleaned) || seenKw.has(cleaned)) continue;
      seenKw.add(cleaned);
      keywordTokens.push(cleaned);
    }
  }
  for (const hint of headingHints) {
    if (!seenKw.has(hint)) {
      seenKw.add(hint);
      keywordTokens.push(hint);
    }
  }

  const expandedQuery = keywordTokens.join(' ');
  const template = {
    translatedQuery: translated !== original ? translated : undefined,
    query: expandedQuery || lower,
    keywordTokens: keywordTokens.length ? keywordTokens : tokens,
    headingHints: [...headingHints],
    expansionSources,
    materialsDetected: material.materials,
    preferChapterPrefixes: material.preferChapterPrefixes,
  };
  if (expandCache.size >= MAX_EXPAND_CACHE) {
    const oldestKey = expandCache.keys().next().value;
    expandCache.delete(oldestKey);
  }
  expandCache.set(original, template);
  return cloneExpandResult(template, raw);
}

module.exports = { expandSearchQuery, stripNoiseTokens, NOISE_TOKEN };
