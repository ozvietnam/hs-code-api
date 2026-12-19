// lib/pn6-vat-lieu-troi.js — Suy luận phân nhóm 6 số theo vật liệu / polyme chiếm trọng lượng lớn nhất (#3148 mục 1).
//
// Chạy hoàn toàn tất định trên cây biểu thuế thật (lib/hs-tree.js) và danh mục vật liệu (lib/material-taxonomy.js),
// không viết bảng từ khoá -> mã HS thủ công (ADR-0005), không gọi LLM, không ghi đĩa.
//
// Căn cứ pháp lý cấu trúc:
//   - Chú giải phân nhóm 1 Chương 39: đơn vị monome / polyme có trọng lượng cao nhất quyết định phân nhóm cùng cấp.
//   - Chú giải 2 Phần XI: vật liệu dệt chiếm trọng lượng cao nhất quyết định phân nhóm hàng dệt pha.

const T = require('./hs-tree.js');
const { detectMaterials } = require('./material-taxonomy.js');

const RE_NEW_100 = new RegExp('(?:hàng\\s+)?(?:mới|new)\\s*100\\s*(?:\\x25|phần\\s*trăm|phan\\s*tram)', 'giu');
const RE_EXPLICIT_PCT = new RegExp('(\\d+(?:[.,]\\d+)?)\\s*(?:\\x25|phần\\s*trăm|phan\\s*tram)(?![\\p{L}\\p{N}])', 'iu');
const RE_PCT_BEFORE = new RegExp('(?:^|[\\s:,;/+(])(\\d+(?:[.,]\\d+)?)\\s*(?:\\x25|phần\\s*trăm|phan\\s*tram)\\s+([\\p{L}\\p{N}()\\-\\s]{2,40})', 'iu');
const RE_BARE_NUM_AFTER = /^([\p{L}\p{N}()\-\s]{1,35}?)\s+(\d+(?:[.,]\d+)?)\s*$/u;
const RE_NON_PCT_UNIT = /(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?\s*(?:mm|cm|dm|m|km|kg|g|mg|ml|l|lit|lít|w|kw|v|kv|a|ma|hz|khz|bar|mpa|psi|rpm|gsm|oz|den|um|micron)(?![\p{L}\p{N}])/iu;
const RE_RESIDUAL_PLASTIC = /(?:từ|bằng)\s+plastic\s+khác|(?:plastics\s+other\s+than|other\s+plastics)/iu;
const RE_RESIDUAL_TEXTILE = /(?:vật\s+liệu\s+dệt\s+khác|other\s+textile\s+materials)/iu;
const RE_EXPLICIT_NEG_SPAN = /(?:không\s+phải|trừ(?:\s+loại)?|ngoài|other\s+than|not(?:\s+of)?|excluding)\s+([^.;)]+)/giu;
const RE_LABEL_PREFIX = /^(?:chất\s+liệu|thành\s+phần|nguyên\s+liệu|vật\s+liệu|material|composition)\s*[:=\-]?\s*/iu;

const norm = (s) => String(s || '')
  .normalize('NFC')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}\s()+\-]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const plain = (s) => norm(s)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd');

// Nhóm họ vật liệu cùng đơn vị monome/ngành theo chú giải HS (vd LDPE + HDPE cùng quy về polyme từ etylen 3901).
const FAMILY_RULES = [
  {
    id: '3901',
    labelVi: 'Polyme từ etylen',
    hintPrefix: ['3901'],
    segRe: /(?<![\p{L}\p{N}])(?:pe|ldpe|hdpe|lldpe|mdpe|uhmwpe|eva|polyetylen|polyethylene|etylen|etilen|ethylene)(?!\s*(?:terephtalat|terephthalate|glycol|oxit|oxide|clorua|chloride|diamin))(?![\p{L}\p{N}])/iu,
    subRe: /(?:polyme\s+từ\s+etylen|polymers\s+of\s+ethylene|polyetylen(?!\s+terephtalat)|polyethylene(?!\s+terephthalate))/iu,
    isPlastic: true,
  },
  {
    id: '3902',
    labelVi: 'Polyme từ propylen',
    hintPrefix: ['3902'],
    segRe: /(?<![\p{L}\p{N}])(?:pp|ppr|pp-r|bopp|cpp|polypropylen|polypropylene|propylen|propylene|polyisobutylen)(?![\p{L}\p{N}])/iu,
    subRe: /(?:polyme\s+từ\s+propylen|polymers\s+of\s+propylene|polypropylen|polypropylene)/iu,
    isPlastic: true,
  },
  {
    id: '3903',
    labelVi: 'Polyme từ styren',
    hintPrefix: ['3903'],
    segRe: /(?<![\p{L}\p{N}])(?:ps|eps|gpps|hips|abs|san|asa|polystyren|polystyrene|styren|styrene)(?![\p{L}\p{N}])/iu,
    subRe: /(?:polyme\s+từ\s+styren|polymers\s+of\s+styrene|polystyren|polystyrene)/iu,
    isPlastic: true,
  },
  {
    id: '3904',
    labelVi: 'Polyme từ vinyl clorua',
    hintPrefix: ['3904'],
    segRe: /(?<![\p{L}\p{N}])(?:pvc|upvc|cpvc|pvdc|ptfe|teflon|pvdf|polyvinyl\s+clorua|polyvinyl\s+chloride|vinyl\s+clorua|vinyl\s+chloride)(?![\p{L}\p{N}])/iu,
    subRe: /(?:polyme\s+từ\s+vinyl\s+clorua|polymers\s+of\s+vinyl\s+chloride|polyvinyl\s+clorua|polyvinyl\s+chloride)/iu,
    isPlastic: true,
  },
  {
    id: '3906',
    labelVi: 'Poly(metyl metacrylat) / Acrylic',
    hintPrefix: ['3906'],
    segRe: /(?<![\p{L}\p{N}])(?:pmma|acrylic|metacrylat|methacrylate)(?![\p{L}\p{N}])/iu,
    subRe: /(?:metyl\s+metacrylat|methyl\s+methacrylate|acrylic)/iu,
    isPlastic: true,
  },
  {
    id: '390740',
    labelVi: 'Polycarbonat',
    hintPrefix: ['390740'],
    segRe: /(?<![\p{L}\p{N}])(?:pc|polycarbonat|polycarbonate)(?![\p{L}\p{N}])/iu,
    subRe: /(?:polycarbonat|polycarbonate)/iu,
    isPlastic: true,
  },
  {
    id: '39076',
    labelVi: 'Poly(etylen terephtalat)',
    hintPrefix: ['3907'],
    segRe: /(?<![\p{L}\p{N}])(?:pet|petg|poly\s*\(?etylen\s+terephtalat\)?|polyethylene\s+terephthalate)(?![\p{L}\p{N}])/iu,
    subRe: /(?:etylen\s+terephtalat|ethylene\s+terephthalate)/iu,
    isPlastic: true,
  },
  {
    id: '3908',
    labelVi: 'Polyamid / Nylon',
    hintPrefix: ['3908'],
    segRe: /(?<![\p{L}\p{N}])(?:pa|pa6|pa66|pa12|polyamit|polyamide|nylon)(?![\p{L}\p{N}])/iu,
    subRe: /(?:polyamid|polyamit|polyamide|nylon)/iu,
    isPlastic: true,
  },
  {
    id: '3909',
    labelVi: 'Polyurethan / Amino / Phenolic',
    hintPrefix: ['3909'],
    segRe: /(?<![\p{L}\p{N}])(?:pu|tpu|polyurethan|polyurethane|phenolic|melamine|amino)(?![\p{L}\p{N}])/iu,
    subRe: /(?:polyurethan|polyurethane|nhựa\s+phenolic|phenolic|nhựa\s+amino|amino)/iu,
    isPlastic: true,
  },
  {
    id: 'cotton',
    labelVi: 'Bông / Cotton',
    hintPrefix: ['52'],
    segRe: /(?<![\p{L}\p{N}])(?:cotton|bông|sợi\s+bông)(?![\p{L}\p{N}])/iu,
    subRe: /(?<![\p{L}\p{N}])(?:từ\s+bông|bằng\s+bông|chủ\s+yếu\s+(?:là\s+)?bông|cotton)(?![\p{L}\p{N}])/iu,
    isTextile: true,
  },
  {
    id: 'synthetic_fiber',
    labelVi: 'Sợi tổng hợp / Polyester',
    hintPrefix: ['54', '55'],
    segRe: /(?<![\p{L}\p{N}])(?:polyester|polyeste|spandex|elastane|sợi\s+tổng\s+hợp)(?![\p{L}\p{N}])/iu,
    subRe: /(?:sợi\s+tổng\s+hợp|synthetic\s+fib|polyeste|polyester)/iu,
    isTextile: true,
  },
];

function resolveFamilyFromSegment(segText) {
  const s = String(segText || '').trim();
  if (!s) return null;
  for (const r of FAMILY_RULES) {
    if (r.segRe.test(s)) return r;
  }
  const hits = detectMaterials(s);
  for (const h of hits) {
    for (const r of FAMILY_RULES) {
      if ((h.hsHints || []).some((x) => r.hintPrefix.some((p) => String(x).startsWith(p)))) {
        return r;
      }
    }
    return {
      id: `tax:${h.material}`,
      labelVi: h.nameVi || h.material,
      hintPrefix: h.hsHints || [],
      subRe: new RegExp(`(?<![\\p{L}\\p{N}])${String(h.material).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'),
      isPlastic: h.family === 'polymers',
      isTextile: h.family === 'fibers',
    };
  }
  return {
    id: `raw:${plain(s)}`,
    labelVi: s,
    hintPrefix: [],
    subRe: null,
    isPlastic: /\bevoh\b/i.test(s),
    isTextile: false,
  };
}

function thuThapTruongVanBan(input) {
  if (!input) return [];
  if (typeof input === 'string') return [input];
  const specs = Array.isArray(input.specs) ? input.specs.join(', ') : input.specs;
  return [input.chatLieu, input.material, input.tenHang, specs, input.congDung, input.chucNang, input.customerDescription]
    .filter((v) => typeof v === 'string' && v.trim());
}

/**
 * Phân tích thành phần vật liệu và tỷ lệ trọng lượng trong mô tả / chất liệu.
 * Gom các biến thể cùng monome (vd LDPE + HDPE → polyme từ etylen) theo Chú giải phân nhóm 1 Chương 39.
 */
function phanTichThanhPhanChatLieu(input) {
  const fields = thuThapTruongVanBan(input);
  const aggregated = new Map();
  let coTyLe = false;

  for (const rawField of fields) {
    const cleaned = String(rawField).replace(RE_NEW_100, ' ').trim();
    if (!cleaned) continue;
    const parts = cleaned.split(/[\n;\/,+|]+/).map((p) => p.trim()).filter(Boolean);
    const anyExplicitPct = parts.some((p) => RE_EXPLICIT_PCT.test(p));

    const parsedParts = [];
    for (const rawPart of parts) {
      const part = rawPart.replace(RE_LABEL_PREFIX, '').trim();
      if (!part) continue;
      let pct = null;
      let matText = part;

      const mAfter = RE_EXPLICIT_PCT.exec(part);
      const mBefore = RE_PCT_BEFORE.exec(part);
      if (mAfter) {
        pct = Number(mAfter[1].replace(',', '.'));
        const beforeText = part.slice(0, mAfter.index).replace(RE_LABEL_PREFIX, '').trim();
        const afterText = part.slice(mAfter.index + mAfter[0].length).trim();
        if (!beforeText) matText = afterText;
        else if (afterText && resolveFamilyFromSegment(beforeText)?.id?.startsWith('raw:') && !resolveFamilyFromSegment(afterText)?.id?.startsWith('raw:')) {
          matText = afterText;
        } else {
          matText = beforeText;
        }
      } else if (mBefore) {
        pct = Number(mBefore[1].replace(',', '.'));
        matText = mBefore[2].trim();
      } else if (anyExplicitPct && !RE_NON_PCT_UNIT.test(part)) {
        const mBare = RE_BARE_NUM_AFTER.exec(part);
        if (mBare) {
          const v = Number(mBare[2].replace(',', '.'));
          if (v > 0 && v <= 100) {
            pct = v;
            matText = mBare[1].trim();
          }
        }
      }

      if (pct != null && Number.isFinite(pct) && pct > 0 && pct <= 100) {
        const fam = resolveFamilyFromSegment(matText);
        if (!fam) continue;
        coTyLe = true;
        parsedParts.push({ fam, pct, raw: matText });
      }
    }

    if (parsedParts.length) {
      for (const p of parsedParts) {
        const prev = aggregated.get(p.fam.id) || { fam: p.fam, pct: 0, order: aggregated.size };
        prev.pct += p.pct;
        aggregated.set(p.fam.id, prev);
      }
      // Nếu trường ưu tiên đầu tiên (vd chatLieu) đã có thành phần phần trăm rõ ràng thì dùng chính nó.
      break;
    }
  }

  if (!aggregated.size) {
    return { coTyLe: false, dominant: null, items: [] };
  }

  const items = [...aggregated.values()].sort((a, b) => (b.pct - a.pct) || (a.order - b.order));
  const maxPct = items[0].pct;
  const tied = items.filter((x) => x.pct === maxPct);
  const dominant = tied.length === 1 ? items[0] : null;

  return { coTyLe, dominant, items };
}

function collectPn6OfHeading(h4) {
  const root = T.nodeOf(h4);
  if (!root) return [];
  const out = [];
  const seen = new Set();

  const walk = (id, trail) => {
    const n = T.nodeOf(id);
    if (!n) return;
    const nextTrail = id === h4 ? trail : [...trail, n];
    if (String(id).length >= 6) {
      const pn6 = String(id).slice(0, 6);
      if (!seen.has(pn6)) {
        seen.add(pn6);
        const selfText = [n.tenVi, n.tenEn].filter(Boolean).join(' | ');
        const parentText = nextTrail.slice(0, -1).map((p) => [p.tenVi, p.tenEn].filter(Boolean).join(' ')).join(' | ');
        const parentId = n.parent || '';
        out.push({ pn6, parentId, selfText, parentText, fullText: [parentText, selfText].filter(Boolean).join(' | ') });
      }
      if (String(id).length === 6) return;
    }
    for (const c of n.children || []) walk(c, nextTrail);
  };

  walk(h4, []);
  return out;
}

function parentContextMatchScore(parentText, queryText) {
  const qNorm = ` ${plain(queryText)} `;
  const pWords = plain(parentText).split(' ').filter((w) => w.length >= 2 && !/^(va|cua|cac|tu|bang|loai|khac|de|hoac)$/.test(w));
  let hits = 0;
  for (const w of new Set(pWords)) {
    if (qNorm.includes(` ${w} `)) hits += 1;
  }
  return hits;
}

/**
 * Gợi ý danh sách phân nhóm 6 số dưới nhóm `h4` khớp vật liệu/polyme chiếm trọng lượng cao nhất.
 * Trả về [] nếu đầu vào không nêu tỷ lệ vật liệu hoặc nhóm không phân tách theo vật liệu đó.
 */
function goiYPn6TheoVatLieu(h4, rawOrText, { max = 2 } = {}) {
  const cleanH4 = String(h4 || '').replace(/\D/g, '').slice(0, 4);
  if (cleanH4.length !== 4) return [];
  const parsed = phanTichThanhPhanChatLieu(rawOrText);
  if (!parsed.coTyLe || !parsed.dominant?.fam) return [];

  const domFam = parsed.dominant.fam;
  const pn6List = collectPn6OfHeading(cleanH4);
  if (!pn6List.length) return [];

  const queryText = thuThapTruongVanBan(rawOrText).join(' ');
  const direct = [];

  for (const item of pn6List) {
    if (!domFam.subRe) continue;
    // Bỏ qua mô tả phủ định / phần còn lại (vd "khác ... polyme từ etylen", "vật liệu dệt khác ... (other than cotton)").
    const selfWithoutNeg = item.selfText.replace(RE_EXPLICIT_NEG_SPAN, ' ');
    const fullWithoutNeg = [item.parentText, selfWithoutNeg].filter(Boolean).join(' | ');
    if ((RE_RESIDUAL_PLASTIC.test(item.selfText) || RE_RESIDUAL_TEXTILE.test(item.selfText)) && !domFam.subRe.test(selfWithoutNeg)) continue;
    if (domFam.subRe.test(fullWithoutNeg)) {
      const ctxScore = parentContextMatchScore(item.parentText, queryText);
      direct.push({ pn6: item.pn6, score: 100 + ctxScore, lyDo: `${domFam.labelVi} (${parsed.dominant.pct} phần trăm)` });
    }
  }

  if (direct.length) {
    direct.sort((a, b) => (b.score - a.score) || (a.pn6 < b.pn6 ? -1 : 1));
    return direct.slice(0, max);
  }

  // Ca ngược hợp lệ: nhóm chia theo loại polyme khác nhau + "Từ plastic khác" (vd 3923.21 vs 3923.29 khi PP 70 phần trăm > PE 30).
  const residualCandidates = [];
  for (const item of pn6List) {
    const isResPlastic = domFam.isPlastic && RE_RESIDUAL_PLASTIC.test(item.selfText);
    const isResTextile = domFam.isTextile && RE_RESIDUAL_TEXTILE.test(item.selfText);
    if (!isResPlastic && !isResTextile) continue;
    const sameParentHasSpecific = pn6List.some((sib) => sib.parentId === item.parentId
      && sib.pn6 !== item.pn6
      && FAMILY_RULES.some((f) => f.id !== domFam.id && f.subRe && f.subRe.test(sib.fullText)));
    if (sameParentHasSpecific) {
      const ctxScore = parentContextMatchScore(item.parentText, queryText);
      residualCandidates.push({
        pn6: item.pn6,
        score: 80 + ctxScore,
        lyDo: `${domFam.labelVi} (${parsed.dominant.pct} phần trăm) không thuộc phân nhóm riêng nên xét phần còn lại`,
      });
    }
  }
  residualCandidates.sort((a, b) => (b.score - a.score) || (a.pn6 < b.pn6 ? -1 : 1));
  return residualCandidates.slice(0, max);
}

/**
 * Kiểm mâu thuẫn trực tiếp giữa điều kiện phủ định ("không phải ethylene polymer") và bằng chứng chứa tỷ lệ vật liệu trội (PE 70 phần trăm).
 */
function mauThuanDieuKienVatLieu(fact, evidence) {
  const f = String(fact || '').trim();
  const ev = String(evidence || '').trim();
  if (!f || !ev) return null;

  const negMatches = [];
  RE_EXPLICIT_NEG_SPAN.lastIndex = 0;
  let m;
  while ((m = RE_EXPLICIT_NEG_SPAN.exec(f)) !== null) {
    const span = String(m[1] || '').trim();
    if (!span) continue;
    for (const r of FAMILY_RULES) {
      if (r.subRe?.test(span) || r.segRe?.test(span)) negMatches.push(r);
    }
  }
  if (!negMatches.length) return null;

  const parsedEv = phanTichThanhPhanChatLieu(ev);
  if (!parsedEv.coTyLe || !parsedEv.dominant?.fam) return null;

  const hit = negMatches.find((r) => r.id === parsedEv.dominant.fam.id);
  if (!hit) return null;

  return {
    famId: hit.id,
    lyDo: `Điều kiện ghi phủ định "${hit.labelVi}" nhưng bằng chứng lại nêu ${hit.labelVi} chiếm ưu thế (${parsedEv.dominant.pct} phần trăm).`,
  };
}

module.exports = {
  phanTichThanhPhanChatLieu,
  goiYPn6TheoVatLieu,
  mauThuanDieuKienVatLieu,
};
