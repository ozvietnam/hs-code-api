// lib/confusion-pairs.js — "Từ điển mâu thuẫn HS": mặt hàng doanh nghiệp hay khai
// mã A nhưng Hải quan hay ấn định mã B, kèm TIÊU CHÍ PHÂN BIỆT.
//
// Nguồn: CEO soạn với Grok (Drive "MASTER_Tu_Dien_Mau_Thuan_HS_System", 50 mục
// MT-001…050 + 150 cặp theo nhóm ngành), nhập vào data/confusion-pairs.json bằng
// scripts/build-confusion-pairs.mjs. Mọi mục `verified:false` cho tới khi CEO duyệt.
//
// Khác gì conflicts.json? conflicts.json đứng ở MÃ 8 số ("mã này hay nhầm với
// mã kia"). Từ điển này đứng ở MẶT HÀNG: nhận diện qua tên gọi trong câu hỏi,
// rồi nói "hàng này hay bị ấn định về đâu, và câu hỏi nào phân định". Đúng tinh
// thần "hiểu bản chất hàng trước, luật sau" (docs/huong-dan-agent-mo-rong-tu-dien.md §3.5).
//
// Không nơi nào ở đây gắn nhãn GIR — trường girRule chỉ là trích dẫn của nguồn,
// đi ra ngoài dưới tên `girRuleVi` (chuỗi hiển thị), không phải determination.
const path = require('path');
const fs = require('fs');
const { precedentsData, precedentsMaChetDaGop } = require('./data');
const { chuanMaSong, LY_DO_MA_DA_BIET_GOP } = require('./tien-le-thay-the');

let cache = null;
let _locCapDeNham = null;

/** Đặt (hoặc gỡ, với null) bộ lọc cho kho cặp dễ nhầm — chỉ thước đo dùng để bỏ mục dẫn nửa THU. */
function datBoLocCapDeNham(fn) {
  _locCapDeNham = typeof fn === 'function' ? fn : null;
  cache = null;
}

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** "8412.31.xx" / "8412.31" / "8412" → chuỗi số để so tiền tố ("841231"). */
function hsDigits(code) {
  return String(code || '').replace(/[^0-9]/g, '');
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function load() {
  if (cache) return cache;
  const p = path.join(__dirname, '..', 'data', 'confusion-pairs.json');
  let doc = { version: null, entries: [] };
  if (fs.existsSync(p)) {
    try {
      doc = JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      doc = { version: null, entries: [] };
    }
  }
  const rawEntries = _locCapDeNham
    ? (doc.entries || []).filter((e) => _locCapDeNham(e))
    : (doc.entries || []);
  const entries = rawEntries.map((e) => {
    const aliases = [...new Set((e.aliases || []).map(fold).filter((a) => a.length >= 3))].sort((a, b) => b.length - a.length);
    return {
      ...e,
      _aliases: aliases.map((a) => ({ text: a, re: new RegExp(`(^|[^a-z0-9])${escapeRe(a)}([^a-z0-9]|$)`) })),
      _correct: (e.correctHs || []).map(hsDigits).filter(Boolean),
      _declared: (e.declaredHs || []).map(hsDigits).filter(Boolean),
    };
  });
  const byId = new Map();
  const idxByEntry = new Map();
  const aliasPaddedByIdx = new Array(entries.length);
  const rawByFirstToken = new Map();
  const rawByHs4 = new Map();
  let allCodesAtLeast4 = true;

  for (let idx = 0; idx < entries.length; idx++) {
    const e = entries[idx];
    byId.set(e.id, e);
    idxByEntry.set(e, idx);

    const padded = new Array(e._aliases.length);
    for (let j = 0; j < e._aliases.length; j++) {
      const a = e._aliases[j].text;
      padded[j] = ` ${a} `;
      const sp = a.indexOf(' ');
      const firstTok = sp === -1 ? a : a.slice(0, sp);
      let tokBucket = rawByFirstToken.get(firstTok);
      if (!tokBucket) {
        tokBucket = [];
        rawByFirstToken.set(firstTok, tokBucket);
      }
      if (tokBucket.length === 0 || tokBucket[tokBucket.length - 1] !== idx) {
        tokBucket.push(idx);
      }
    }
    aliasPaddedByIdx[idx] = padded;

    for (let j = 0; j < e._correct.length; j++) {
      const code = e._correct[j];
      if (code.length < 4) {
        allCodesAtLeast4 = false;
      } else {
        const h4 = code.slice(0, 4);
        let hsBucket = rawByHs4.get(h4);
        if (!hsBucket) {
          hsBucket = [];
          rawByHs4.set(h4, hsBucket);
        }
        if (hsBucket.length === 0 || hsBucket[hsBucket.length - 1] !== idx) {
          hsBucket.push(idx);
        }
      }
    }
    for (let j = 0; j < e._declared.length; j++) {
      const code = e._declared[j];
      if (code.length < 4) {
        allCodesAtLeast4 = false;
      } else {
        const h4 = code.slice(0, 4);
        let hsBucket = rawByHs4.get(h4);
        if (!hsBucket) {
          hsBucket = [];
          rawByHs4.set(h4, hsBucket);
        }
        if (hsBucket.length === 0 || hsBucket[hsBucket.length - 1] !== idx) {
          hsBucket.push(idx);
        }
      }
    }
  }

  const byFirstToken = new Map();
  for (const [tok, list] of rawByFirstToken) {
    byFirstToken.set(tok, Int32Array.from(list));
  }
  const byHs4 = new Map();
  for (const [h4, list] of rawByHs4) {
    byHs4.set(h4, Int32Array.from(list));
  }

  cache = {
    version: doc.version || null,
    entries,
    byId,
    idxByEntry,
    aliasPaddedByIdx,
    byFirstToken,
    seenEntry: new Uint8Array(entries.length),
    byHs4,
    allCodesAtLeast4,
    precIndex: null,
    precedentsByEntryIdx: new Map(),
    meta: { noteVi: doc.noteVi, sources: doc.sources, groups: doc.groups },
  };
  return cache;
}

/** Rút năm 4 chữ số (19xx hoặc 20xx) đầu tiên trong chuỗi, hoặc null. */
function yearFromText(s) {
  const m = String(s || '').match(/(?:^|[^0-9])(19\d{2}|20\d{2})(?:[^0-9]|$)/);
  return m ? Number(m[1]) : null;
}

/**
 * Độ khớp mã HS giữa một tiền lệ (`hs8`) và một mục trong từ điển mâu thuẫn:
 *  4 = tiền tố của correctHs; 3 = tiền tố của declaredHs;
 *  2 = cùng nhóm 4 số với correctHs/declaredHs; 1 = cùng chương hợp lệ;
 *  0 = khác chương/nhóm (loại bỏ để chống nhiễm chéo khác năm cùng số hiệu TB).
 */
function entryHsTier(entry, hs8) {
  const d = hsDigits(hs8);
  if (d.length < 4) return 0;
  const corr = entry._correct || [];
  const decl = entry._declared || [];
  const chs = new Set((entry.chapters || []).map((c) => String(c).padStart(2, '0')));
  for (const p of [...corr, ...decl]) {
    if (p.length >= 2) chs.add(p.slice(0, 2));
  }
  if (corr.length === 0 && decl.length === 0 && chs.size === 0) return 1;
  if (corr.some((p) => p.length >= 4 && d.startsWith(p))) return 4;
  if (decl.some((p) => p.length >= 4 && d.startsWith(p))) return 3;
  const h4 = d.slice(0, 4);
  if (corr.some((p) => p.length >= 4 && p.slice(0, 4) === h4) || decl.some((p) => p.length >= 4 && p.slice(0, 4) === h4)) return 2;
  if (chs.has(d.slice(0, 2))) return 1;
  return 0;
}

/** Cắt phần tiêu đề hàng chính của tiền lệ trước phần giải trình cấu tạo dài. */
function headProductTitle(raw) {
  let s = String(raw || '');
  s = s.split(/\s*(?:-\s*-\s*Thành phần|\|\s*(?:Thành phần|Cấu tạo|Cơ chế|Công dụng)|—\s*(?:Bản mạch|Là bộ)|;\s*Theo hồ sơ|-\s*Theo hồ sơ|\.\s*-\s*(?:Thành phần|Theo hồ sơ))/i)[0];
  s = s.split(/\b(?:gồm|bao gồm|cấu tạo gồm|kèm theo|lắp với|dùng cho xe)\b/i)[0];
  return s.slice(0, 120).trim();
}

/** Bỏ bản ghi thiếu năm (`yearNum === 0`) khi đã có bản ghi có năm cụ thể cùng cặp `hsCode|num`. */
function dropUndatedDup(cands) {
  const datedPairs = new Set();
  for (const c of cands) {
    if (c.yearNum > 0) datedPairs.add(`${c.rec.hsCode}|${c.num}`);
  }
  return cands.filter((c) => !(c.yearNum === 0 && datedPairs.has(`${c.rec.hsCode}|${c.num}`)));
}

function richnessOf(p) {
  return String(p.productName || '').length + (p.issuedDate ? 50 : 0) + (p.sourceUrl ? 30 : 0);
}

function ensurePrecIndex(c) {
  if (c.precIndex) return c.precIndex;
  const byTbNum = new Map();
  const autoByHs4 = new Map();
  let seq = 0;

  for (const [hs, list] of Object.entries(precedentsData || {})) {
    const chuan = chuanMaSong(hs);
    const liveHs = chuan.maDaBietGop ? (chuan.maSong || hs) : hs;
    const liveDigits = hsDigits(liveHs);
    const hs4 = liveDigits.length >= 4 ? liveDigits.slice(0, 4) : '';
    for (const p of Array.isArray(list) ? list : []) {
      const num = String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase();
      if (!num) continue;
      const isGop = Boolean(p.maSong || chuan.maDaBietGop);
      const lyDo = p.lyDoMaDaBietGop || chuan.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP;
      const yearNum = Number(p.year) || 0;
      const richness = richnessOf(p);
      const curSeq = seq++;
      let numList = byTbNum.get(num);
      if (!numList) {
        numList = [];
        byTbNum.set(num, numList);
      }
      numList.push({ liveHs, p, isGop, lyDo, yearNum, richness, seq: curSeq });

      if (hs4) {
        const pFold = fold(headProductTitle(p.productName));
        if (pFold) {
          let hsList = autoByHs4.get(hs4);
          if (!hsList) {
            hsList = [];
            autoByHs4.set(hs4, hsList);
          }
          hsList.push({ liveHs, liveDigits, p, num, pFold, pFoldPadded: ` ${pFold} `, isGop, lyDo, yearNum, richness, seq: curSeq });
        }
      }
    }
  }

  const listChet = Array.isArray(precedentsMaChetDaGop)
    ? precedentsMaChetDaGop
    : Object.values(precedentsMaChetDaGop || {}).flat();
  for (const p of listChet) {
    if (!p || !p.maSong) continue;
    const num = String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase();
    if (!num) continue;
    const lyDo = p.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP;
    const yearNum = Number(p.year) || 0;
    const richness = richnessOf(p);
    const curSeq = seq++;
    let numList = byTbNum.get(num);
    if (!numList) {
      numList = [];
      byTbNum.set(num, numList);
    }
    numList.push({ liveHs: p.maSong, p, isGop: true, lyDo, yearNum, richness, seq: curSeq });
  }

  c.precIndex = { byTbNum, autoByHs4 };
  return c.precIndex;
}

/**
 * Tiền lệ TB-TCHQ trong kho khớp mục từ điển (tối đa 3):
 *  - Bước 1: đối chiếu `sourceRefs` (khớp số hiệu, lọc khác năm/khác chương, khử trùng lặp, xếp hạng).
 *  - Bước 2 (#2791 Mục 3): khi Bước 1 chưa có tiền lệ nào, tự liên kết tiền lệ cùng tiền tố `correctHs`
 *    (từ 4 số trở lên) có tiêu đề hàng chính (`headProductTitle`) khớp ít nhất một alias của mục.
 */
function precedentsFor(entry) {
  const c = load();
  const entryIdx = c.idxByEntry.get(entry);
  if (entryIdx !== undefined) {
    const cached = c.precedentsByEntryIdx.get(entryIdx);
    if (cached) return cached.map((r) => ({ ...r }));
  }

  const refSpecs = (entry.sourceRefs || [])
    .map((r) => ({
      num: String(r.reference || '').replace(/\s+/g, '').toUpperCase(),
      year: yearFromText(r.date) || yearFromText(r.year) || yearFromText(String(r.reference || '').replace(/^\s*\d+\//, '')),
    }))
    .filter((r) => r.num);

  const isBetterCand = (cand, prev) => {
    if (!prev) return true;
    if (cand.isGop !== prev.isGop) return !cand.isGop;
    return cand.richness > prev.richness;
  };

  let out = [];
  if (refSpecs.length) {
    const { byTbNum } = ensurePrecIndex(c);
    const specsByNum = new Map();
    for (let i = 0; i < refSpecs.length; i++) {
      const spec = refSpecs[i];
      let list = specsByNum.get(spec.num);
      if (!list) {
        list = [];
        specsByNum.set(spec.num, list);
      }
      list.push(spec);
    }
    const best = new Map();
    for (const [num, specs] of specsByNum) {
      const items = byTbNum.get(num);
      if (!items) continue;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const p = item.p;
        let matched = false;
        let exactYear = 0;
        for (let s = 0; s < specs.length; s++) {
          const spec = specs[s];
          if (spec.year && p.year && Number(p.year) !== spec.year) continue;
          matched = true;
          if (spec.year && p.year && Number(p.year) === spec.year) exactYear = 1;
        }
        if (!matched) continue;
        const tier = entryHsTier(entry, item.liveHs);
        if (tier === 0) continue;
        const key = `${item.liveHs}|${num}|${p.year || ''}`;
        const prev = best.get(key);
        const cand = {
          num,
          isGop: item.isGop,
          exactYear,
          tier,
          yearNum: item.yearNum,
          richness: item.richness,
          firstSeq: prev ? prev.firstSeq : item.seq,
          rec: {
            hsCode: item.liveHs,
            tbTchqNumber: p.tbTchqNumber,
            productName: p.productName,
            year: p.year,
            ...(item.isGop ? { maDaBietGop: true, lyDoMaDaBietGop: item.lyDo || LY_DO_MA_DA_BIET_GOP } : {}),
          },
        };
        if (isBetterCand(cand, prev)) best.set(key, cand);
      }
    }

    out = dropUndatedDup([...best.values()])
      .sort((a, b) => (b.exactYear - a.exactYear) || (b.tier - a.tier) || (b.yearNum - a.yearNum) || (b.richness - a.richness) || (a.firstSeq - b.firstSeq))
      .slice(0, 3)
      .map((x) => x.rec);
  }

  const correctPrefixes = (entry._correct || []).filter((p) => p.length >= 4);
  if (out.length === 0 && correctPrefixes.length && (entry._aliases || []).length) {
    const { autoByHs4 } = ensurePrecIndex(c);
    const uniqueHs4 = new Set();
    for (let i = 0; i < correctPrefixes.length; i++) {
      uniqueHs4.add(correctPrefixes[i].slice(0, 4));
    }
    const paddedList = entryIdx !== undefined && c.aliasPaddedByIdx[entryIdx].length === entry._aliases.length
      ? c.aliasPaddedByIdx[entryIdx]
      : null;
    const autoBest = new Map();
    for (const h4 of uniqueHs4) {
      const items = autoByHs4.get(h4);
      if (!items) continue;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let prefixOk = false;
        for (let k = 0; k < correctPrefixes.length; k++) {
          if (item.liveDigits.startsWith(correctPrefixes[k])) {
            prefixOk = true;
            break;
          }
        }
        if (!prefixOk) continue;
        let aliasOk = false;
        if (paddedList) {
          for (let j = 0; j < paddedList.length; j++) {
            if (item.pFoldPadded.indexOf(paddedList[j]) !== -1) {
              aliasOk = true;
              break;
            }
          }
        } else {
          aliasOk = entry._aliases.some((a) => a.re.test(item.pFold));
        }
        if (!aliasOk) continue;
        const p = item.p;
        const key = `${item.liveHs}|${item.num}|${p.year || ''}`;
        const prev = autoBest.get(key);
        const cand = {
          num: item.num,
          isGop: item.isGop,
          yearNum: item.yearNum,
          richness: item.richness,
          firstSeq: prev ? prev.firstSeq : item.seq,
          rec: {
            hsCode: item.liveHs,
            tbTchqNumber: p.tbTchqNumber,
            productName: p.productName,
            year: p.year,
            autoLinkedByHs: true,
            ...(item.isGop ? { maDaBietGop: true, lyDoMaDaBietGop: item.lyDo } : {}),
          },
        };
        if (isBetterCand(cand, prev)) autoBest.set(key, cand);
      }
    }
    out = dropUndatedDup([...autoBest.values()])
      .sort((a, b) => (b.yearNum - a.yearNum) || (b.richness - a.richness) || (a.firstSeq - b.firstSeq))
      .slice(0, 3)
      .map((x) => x.rec);
  }

  if (entryIdx !== undefined) {
    c.precedentsByEntryIdx.set(entryIdx, out);
    return out.map((r) => ({ ...r }));
  }
  return out;
}

function publicView(entry, extra = {}) {
  return {
    id: entry.id,
    group: entry.group,
    nameVi: entry.nameVi,
    nameEn: entry.nameEn,
    chapters: entry.chapters,
    correctHs: entry.correctHs,
    declaredHs: entry.declaredHs,
    essenceTestVi: entry.essenceTestVi,
    rules: entry.rules || [],
    whyMisdeclaredVi: entry.whyMisdeclaredVi,
    warningVi: entry.warningVi,
    girRuleVi: entry.girRule || null,
    legalBasisVi: entry.legalBasisVi,
    sourceRefs: entry.sourceRefs || [],
    precedents: precedentsFor(entry),
    relatedIds: entry.relatedIds || [],
    verified: Boolean(entry.verified),
    ...(entry.needsReview ? { needsReview: true, reviewNoteVi: entry.reviewNoteVi } : {}),
    ...(entry.oldTariff ? { oldTariff: true, oldTariffCodes: entry.oldTariffCodes } : {}),
    origin: entry.origin,
    ...extra,
  };
}

/** Các mục có alias xuất hiện trong câu (đủ ranh giới từ, bỏ dấu). */
function matchByText(text) {
  const q = fold(text);
  if (!q) return [];
  const { entries, aliasPaddedByIdx, byFirstToken, seenEntry } = load();
  const tokens = q.split(' ');
  const cands = [];
  try {
    for (let i = 0; i < tokens.length; i++) {
      const bucket = byFirstToken.get(tokens[i]);
      if (!bucket) continue;
      for (let j = 0; j < bucket.length; j++) {
        const idx = bucket[j];
        if (!seenEntry[idx]) {
          seenEntry[idx] = 1;
          cands.push(idx);
        }
      }
    }
    if (cands.length === 0) return [];
    if (cands.length > 1) cands.sort((a, b) => a - b);
    const paddedQ = ` ${q} `;
    const hits = [];
    for (let i = 0; i < cands.length; i++) {
      const idx = cands[i];
      const e = entries[idx];
      const paddedList = aliasPaddedByIdx[idx];
      if (e._aliases.length === paddedList.length) {
        for (let j = 0; j < paddedList.length; j++) {
          if (paddedQ.indexOf(paddedList[j]) !== -1) {
            hits.push({ entry: e, matchedAlias: e._aliases[j].text });
            break;
          }
        }
      } else {
        const alias = e._aliases.find((a) => a.re.test(q));
        if (alias) hits.push({ entry: e, matchedAlias: alias.text });
      }
    }
    return hits;
  } finally {
    for (let i = 0; i < cands.length; i++) {
      seenEntry[cands[i]] = 0;
    }
  }
}

/** Các mục có mã (đúng hoặc hay khai) là tiền tố của hs. `side` = 'correct' | 'declared'. */
function matchByHs(hs, { minPrefix = 4 } = {}) {
  const d = hsDigits(hs);
  if (d.length < 4) return [];
  const c = load();
  const hits = [];
  if (c.allCodesAtLeast4) {
    const bucket = c.byHs4.get(d.slice(0, 4));
    if (!bucket) return hits;
    for (let i = 0; i < bucket.length; i++) {
      const e = c.entries[bucket[i]];
      const corr = e._correct.find((p) => p.length >= minPrefix && d.startsWith(p));
      const decl = e._declared.find((p) => p.length >= minPrefix && d.startsWith(p));
      if (corr || decl) hits.push({ entry: e, side: corr ? 'correct' : 'declared', prefix: corr || decl });
    }
    return hits;
  }
  for (const e of c.entries) {
    const corr = e._correct.find((p) => p.length >= minPrefix && d.startsWith(p));
    const decl = e._declared.find((p) => p.length >= minPrefix && d.startsWith(p));
    if (corr || decl) hits.push({ entry: e, side: corr ? 'correct' : 'declared', prefix: corr || decl });
  }
  return hits;
}

/**
 * Bậc bằng chứng của một mục từ điển mâu thuẫn (#2794 Mục 1b):
 *  3 = đã kiểm chứng (verified=true)
 *  2 = có căn cứ / nguồn đối chiếu (origin=agent-evidence, có sourceRefs hoặc có tiền lệ TB-TCHQ)
 *  1 = mục chuẩn hóa MT (origin=grok-mt) chưa gắn tiền lệ/sourceRefs
 *  0 = mục dự thảo grok-deep chưa kiểm chứng, không có sourceRefs/tiền lệ
 */
function evidenceTierOf(entry, precCount = 0) {
  if (!entry) return 0;
  if (Boolean(entry.verified)) return 3;
  if (
    entry.origin === 'agent-evidence'
    || (Array.isArray(entry.sourceRefs) && entry.sourceRefs.length > 0)
    || precCount > 0
  ) return 2;
  if (entry.origin === 'grok-mt') return 1;
  return 0;
}

/** Tiền tố dài nhất trong `prefixes` khớp đầu `digits` với độ dài tối thiểu `minPrefix`, hoặc null. */
function longestMatchingPrefix(prefixes, digits, minPrefix = 4) {
  let best = null;
  for (const p of prefixes || []) {
    if (p.length >= minPrefix && digits.startsWith(p)) {
      if (!best || p.length > best.length) best = p;
    }
  }
  return best;
}

/** Hai danh sách tiền tố HS (từ minPrefix chữ số trở lên) có ít nhất một cặp chồng/khớp đầu nhau. */
function prefixesOverlap(listA, listB, minPrefix = 4) {
  for (const a of listA || []) {
    if (a.length < minPrefix) continue;
    for (const b of listB || []) {
      if (b.length < minPrefix) continue;
      if (a.startsWith(b) || b.startsWith(a)) return true;
    }
  }
  return false;
}

/** Tập tên hàng và alias đã chuẩn hoá (bỏ dấu, dài >= 3) để kiểm hai mục có nói cùng mặt hàng hay không. */
function tapTenHangChuanHoa(entry) {
  const out = new Set();
  if (!entry) return out;
  for (const raw of [
    entry.nameVi,
    entry.nameEn,
    headProductTitle(entry.nameVi),
    headProductTitle(entry.nameEn),
    ...(Array.isArray(entry.aliases) ? entry.aliases : []),
  ]) {
    const f = fold(raw);
    if (f && f.length >= 3) out.add(f);
  }
  return out;
}

/** Hai mục có chung ít nhất một tên hàng hoặc alias chuẩn hoá. */
function cungMatHang(a, b) {
  const sa = tapTenHangChuanHoa(a);
  if (sa.size === 0) return false;
  const sb = tapTenHangChuanHoa(b);
  for (const x of sa) {
    if (sb.has(x)) return true;
  }
  return false;
}

/**
 * Phát hiện mâu thuẫn đảo chiều trong cùng danh sách trả về của lookupByText / lookupByHs (#3146):
 * chỉ gắn mauThuanVoi + canhBaoMauThuanVi khi hai mục CÙNG mặt hàng (trùng tên hàng hoặc alias chuẩn hoá),
 * KHÔNG chung tiền tố mã đúng (_correct) VÀ có tiền tố _correct/_declared đảo ngược nhau.
 */
function ganCanhBaoMauThuan(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return;
  const conflicts = rows.map(() => new Set());
  for (let i = 0; i < rows.length; i += 1) {
    const a = rows[i].entry;
    for (let j = i + 1; j < rows.length; j += 1) {
      const b = rows[j].entry;
      if (!a || !b || a.id === b.id) continue;
      if (
        cungMatHang(a, b)
        && !prefixesOverlap(a._correct, b._correct, 4)
        && prefixesOverlap(a._correct, b._declared, 4)
        && prefixesOverlap(b._correct, a._declared, 4)
      ) {
        conflicts[i].add(b.id);
        conflicts[j].add(a.id);
      }
    }
  }
  for (let i = 0; i < rows.length; i += 1) {
    if (conflicts[i].size === 0) continue;
    const ids = [...conflicts[i]].sort();
    rows[i].pub.mauThuanVoi = ids;
    rows[i].pub.canhBaoMauThuanVi = `Phát hiện mục từ điển mâu thuẫn đảo chiều (cùng mặt hàng nhưng mã đúng/mã hay khai ngược nhau) với ${ids.join(', ')} — cần đối chiếu chú giải và thông báo phân loại mới nhất trước khi áp dụng.`;
  }
}

/**
 * Tra cứu theo mã HS cho API/MCP (#2794 Mục 1b): chọn tiền tố khớp dài nhất (8 > 6 > 4)
 * và xếp hạng theo bậc kiểm chứng/bằng chứng thay vì thứ tự mảng gốc.
 * Giữ nguyên matchByHs để không đổi hành vi nội bộ của lib/so-tay-cau-hoi.js và lib/tim-truoc.js.
 */
function lookupByHs(hs, { minPrefix = 4 } = {}) {
  const d = hsDigits(hs);
  if (d.length < minPrefix) return [];
  const rows = [];
  const c = load();
  const { entries } = c;
  const pushIfMatch = (idx) => {
    const entry = entries[idx];
    const bestC = longestMatchingPrefix(entry._correct, d, minPrefix);
    const bestW = longestMatchingPrefix(entry._declared, d, minPrefix);
    if (!bestC && !bestW) return;
    let side;
    let prefix;
    if (bestC && bestW) {
      if (bestW.length > bestC.length) {
        side = 'declared';
        prefix = bestW;
      } else {
        side = 'correct';
        prefix = bestC;
      }
    } else if (bestC) {
      side = 'correct';
      prefix = bestC;
    } else {
      side = 'declared';
      prefix = bestW;
    }
    const pub = publicView(entry, { side, matchedPrefix: prefix });
    const tier = evidenceTierOf(entry, pub.precedents.length);
    rows.push({ idx, entry, pub, tier });
  };
  if (c.allCodesAtLeast4 && d.length >= 4) {
    const bucket = c.byHs4.get(d.slice(0, 4));
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) pushIfMatch(bucket[i]);
    }
  } else {
    for (let idx = 0; idx < entries.length; idx++) pushIfMatch(idx);
  }
  rows.sort((a, b) => (
    ((b.pub.verified ? 1 : 0) - (a.pub.verified ? 1 : 0))
    || (b.pub.matchedPrefix.length - a.pub.matchedPrefix.length)
    || ((b.pub.side === 'correct' ? 1 : 0) - (a.pub.side === 'correct' ? 1 : 0))
    || (b.tier - a.tier)
    || ((!b.entry.needsReview ? 1 : 0) - (!a.entry.needsReview ? 1 : 0))
    || (b.pub.precedents.length - a.pub.precedents.length)
    || ((b.entry.rules || []).length - (a.entry.rules || []).length)
    || (a.idx - b.idx)
  ));
  ganCanhBaoMauThuan(rows);
  // Khử lặp nguyên bản ghi tiền lệ đã xuất hiện ở mục xếp trên trong cùng phản hồi lookupByHs
  const seenPrecKeys = new Set();
  for (const r of rows) {
    if (!Array.isArray(r.pub.precedents) || r.pub.precedents.length === 0) continue;
    const unique = [];
    for (const p of r.pub.precedents) {
      const pk = `${p.hsCode || ''}|${String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase()}`;
      if (seenPrecKeys.has(pk)) continue;
      seenPrecKeys.add(pk);
      unique.push(p);
    }
    r.pub.precedents = unique;
  }
  return rows.map((r) => r.pub);
}

/**
 * Tra cứu theo văn bản/tên hàng cho API/MCP (#2794 Mục 1b):
 * xếp hạng ưu tiên mục đã kiểm chứng, bậc bằng chứng cao, alias dài hơn, giàu quy tắc hơn.
 * Giữ nguyên matchByText để không đổi hành vi nội bộ của lib/tim-truoc.js và lib/so-tay-cau-hoi.js.
 */
function lookupByText(text) {
  const rows = matchByText(text).map((h, idx) => {
    const pub = publicView(h.entry, { matchedAlias: h.matchedAlias });
    const tier = evidenceTierOf(h.entry, pub.precedents.length);
    return { idx, entry: h.entry, matchedAlias: h.matchedAlias, pub, tier };
  });
  rows.sort((a, b) => (
    ((b.pub.verified ? 1 : 0) - (a.pub.verified ? 1 : 0))
    || (b.tier - a.tier)
    || (b.matchedAlias.length - a.matchedAlias.length)
    || ((!b.entry.needsReview ? 1 : 0) - (!a.entry.needsReview ? 1 : 0))
    || (b.pub.precedents.length - a.pub.precedents.length)
    || ((b.entry.rules || []).length - (a.entry.rules || []).length)
    || (a.idx - b.idx)
  ));
  ganCanhBaoMauThuan(rows);
  return rows.map((r) => r.pub);
}

/**
 * Cảnh báo cho một câu hỏi + danh sách ứng viên (mã 8 số theo thứ tự xếp hạng).
 *
 * Mức:
 *  - HIGH : tên hàng khớp mục VÀ ứng viên đầu rơi vào mã DN hay khai sai → đúng
 *           chỗ Hải quan hay ấn định lại. Đưa tiêu chí phân biệt để người khai
 *           tự kiểm trước.
 *  - CHECK: tên hàng khớp mục, ứng viên đầu nằm trong mã Hải quan hay ấn định
 *           (hoặc chưa có ứng viên) — vẫn nên đối chiếu tiêu chí.
 *  - INFO : tên hàng không khớp, nhưng ứng viên đầu trùng mã DN hay khai sai của
 *           một mục (tiền tố ≥ 6 số). Chỉ nhắc, tối đa 3 mục.
 */
function confusionAlertsFor(text, candidateHs = [], { maxInfo = 3 } = {}) {
  const cands = (Array.isArray(candidateHs) ? candidateHs : [candidateHs]).map(hsDigits).filter((d) => d.length >= 4);
  const top = cands[0] || null;
  const alerts = [];
  const seen = new Set();
  // Cùng một mặt hàng có thể có mục MT (báo cáo chi tiết) lẫn mục nhóm ngành (DEEP):
  // gộp theo NHÓM 4 số của mã đúng đầu tiên, giữ mục giàu hơn, các mục còn lại vào alsoIds.
  const richness = (e) => (e.origin === 'grok-mt' ? 100 : 0) + (e.rules || []).length * 3 + (e.sourceRefs || []).length * 5 + (e.essenceTestVi ? 2 : 0);
  const groups = new Map();
  for (const hit of matchByText(text)) {
    seen.add(hit.entry.id);
    const key = (hit.entry._correct[0] || hit.entry.id).slice(0, 4);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(hit);
  }
  for (const hits of groups.values()) {
    hits.sort((a, b) => richness(b.entry) - richness(a.entry));
    const { entry, matchedAlias } = hits[0];
    const inDeclared = top ? entry._declared.some((p) => top.startsWith(p)) : false;
    const inCorrect = top ? entry._correct.some((p) => top.startsWith(p)) : false;
    const severity = inDeclared && !inCorrect ? 'HIGH' : 'CHECK';
    const alsoIds = hits.slice(1).map((h) => h.entry.id);
    alerts.push(publicView(entry, { severity, matchedBy: 'text', matchedAlias, candidateHs: top, candidateInDeclared: inDeclared, candidateInCorrect: inCorrect, ...(alsoIds.length ? { alsoIds } : {}) }));
  }
  if (top) {
    let n = 0;
    for (const { entry, side, prefix } of matchByHs(top, { minPrefix: 6 })) {
      if (seen.has(entry.id) || side !== 'declared') continue;
      if (n >= maxInfo) break;
      n += 1;
      alerts.push(publicView(entry, { severity: 'INFO', matchedBy: 'hs', matchedPrefix: prefix, candidateHs: top, candidateInDeclared: true, candidateInCorrect: false }));
    }
  }
  const order = { HIGH: 0, CHECK: 1, INFO: 2 };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]);
}

function getEntry(id) {
  const e = load().byId.get(String(id || '').toUpperCase());
  return e ? publicView(e) : null;
}

function listEntries() {
  return load().entries.map((e) => ({ id: e.id, group: e.group, nameVi: e.nameVi, correctHs: e.correctHs, declaredHs: e.declaredHs, verified: Boolean(e.verified) }));
}

function stats() {
  const { entries, version } = load();
  const byGroup = {};
  for (const e of entries) byGroup[e.group || 'khac'] = (byGroup[e.group || 'khac'] || 0) + 1;
  return { version, total: entries.length, verified: entries.filter((e) => e.verified).length, byGroup };
}

function _reset() {
  cache = null;
}

module.exports = { fold, hsDigits, headProductTitle, evidenceTierOf, matchByText, matchByHs, lookupByText, lookupByHs, confusionAlertsFor, getEntry, listEntries, stats, datBoLocCapDeNham, _reset };
