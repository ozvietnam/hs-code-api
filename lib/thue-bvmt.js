/**
 * lib/thue-bvmt.js — Diễn giải tất định Thuế bảo vệ môi trường (BVMT) từ cột `bvmt` của biểu thuế (#3148 mục 4).
 *
 * Biểu thuế thô chỉ ghi "MT" hoặc "MT?" không kèm mức thu, đơn vị, điều kiện hay ngoại lệ (vd túi ni lông
 * 50.000 đ/kg theo NQ 579/2018/UBTVQH14, túi đa lớp tính theo tỷ lệ trọng lượng HDPE/LDPE/LLDPE theo TT 159/2012/TT-BTC,
 * ngoại lệ bao bì đóng gói sẵn theo NĐ 69/2012/NĐ-CP; xăng dầu giảm 0 đ/lít đến 31/03/2027 theo NQ 19/2026/QH16,
 * NQ 43/2026/NQ-CP & NQ 54/2026/NQ-CP rồi quay về NQ 579/2018/UBTVQH14 từ 01/04/2027; dầu/mỡ nhờn về mức nền từ 01/01/2027).
 *
 * Chỉ gắn `bvmtDetail` khi dòng biểu thuế có cờ `bvmt` (`!row?.bvmt` → `null`, giữ nguyên 0 byte cho 11.737 mã còn lại).
 */
const fs = require('fs');
const { dataReadPath } = require('./data-paths');
const { ngayVN } = require('./thue-tam-thoi');
const { trichDanCanCuBvmt } = require('./legal-basis');

let _cache = null;
function loadBvmtData() {
  if (_cache) return _cache;
  try {
    _cache = JSON.parse(fs.readFileSync(dataReadPath('thue-bvmt.json'), 'utf8'));
  } catch {
    _cache = { groups: {} };
  }
  return _cache;
}

let _lookupIndex = null;
function getLookupIndex() {
  if (_lookupIndex) return _lookupIndex;
  const groups = Object.values(loadBvmtData().groups || {});
  const byCode = new Map();
  const byPrefix = [];
  for (const g of groups) {
    for (const code of g.ma || []) byCode.set(String(code), g);
    for (const p of g.prefixes || []) byPrefix.push([String(p), g]);
  }
  byPrefix.sort((a, b) => b[0].length - a[0].length);
  _lookupIndex = { byCode, byPrefix };
  return _lookupIndex;
}

function findBvmtGroup(hs) {
  const { byCode, byPrefix } = getLookupIndex();
  if (byCode.has(hs)) return byCode.get(hs);
  for (const [prefix, g] of byPrefix) {
    if (hs.startsWith(prefix)) return g;
  }
  return null;
}

function ngaySauIsoVn(isoDate) {
  const s = String(isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ms = Date.parse(`${s}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + 86400000).toISOString().slice(0, 10).split('-').reverse().join('/');
}

/**
 * Trả diễn giải có cấu trúc của thuế BVMT cho một dòng biểu thuế, hoặc `null` nếu dòng không có cờ `bvmt`.
 * @param {object} row bản ghi tax.json (`hs`, `bvmt`)
 * @param {{ now?: Date|string|number }} [opts]
 */
function bvmtDetailOf(row, { now } = {}) {
  const rawFlag = String(row?.bvmt || '').trim();
  if (!rawFlag) return null;
  const hs = String(row?.hs || '').replace(/\D/g, '');
  if (!hs) return null;

  const group = findBvmtGroup(hs);
  if (!group) {
    return {
      code: rawFlag,
      category: 'CHUA_PHAN_NHOM',
      labelVi: 'Thuế bảo vệ môi trường (cần đối chiếu biểu thuế)',
      status: 'CHUA_XAC_DINH',
      rateValue: null,
      unit: null,
      rateDisplay: null,
      legalBasis: ['579/2018/UBTVQH14', '57/2010/QH12'],
      legalBasisTextVi: trichDanCanCuBvmt(),
      noteVi: `Biểu thuế gắn cờ "${rawFlag}". Cần đối chiếu trực tiếp Luật 57/2010/QH12 và Nghị quyết 579/2018/UBTVQH14 trước khi kê khai.`,
    };
  }

  const today = ngayVN(now);
  let status = group.status || 'CO_DIEU_KIEN';
  let rateValue = group.rateValue ?? null;
  let rateDisplay = group.rateDisplay ?? null;
  let baseRateValue = group.baseRateValue ?? null;
  let baseRateDisplay = group.baseRateDisplay ?? null;
  let validUntil = null;
  let expiredTemporaryTo = null;
  let legalBasis = [...(group.legalBasis || group.baseLegalBasis || ['579/2018/UBTVQH14', '57/2010/QH12'])];
  let noteVi = group.scopeConditionVi || '';

  if (Array.isArray(group.periods) && group.periods.length > 0) {
    const active = group.periods.find((p) => p.from <= today && today <= p.to);
    const last = group.periods[group.periods.length - 1];
    if (active) {
      status = active.status;
      rateValue = active.rateValue;
      rateDisplay = active.rateDisplay;
      validUntil = active.to;
      legalBasis = [...(active.legalBasis || legalBasis)];
    } else if (today > last.to) {
      status = 'AP_DUNG_MUC_NEN';
      rateValue = baseRateValue;
      rateDisplay = baseRateDisplay;
      expiredTemporaryTo = last.to;
      legalBasis = [...(group.baseLegalBasis || ['579/2018/UBTVQH14', '57/2010/QH12'])];
      const ngayApNen = ngaySauIsoVn(last.to);
      const tuCum = ngayApNen ? `từ ${ngayApNen} trở đi` : 'kể từ sau ngày hết hạn';
      noteVi = `${group.labelVi}: mức tạm thời đến ${last.to} đã hết hạn — ${tuCum} áp mức nền ${baseRateDisplay} theo NQ 579/2018/UBTVQH14 (nếu chưa có văn bản gia hạn mới).`;
    } else {
      status = 'AP_DUNG_MUC_NEN';
      rateValue = baseRateValue;
      rateDisplay = baseRateDisplay;
      legalBasis = [...(group.baseLegalBasis || ['579/2018/UBTVQH14', '57/2010/QH12'])];
    }
  }

  if (Array.isArray(group.ethanolMa) && group.ethanolMa.includes(hs) && group.ethanolNoteVi) {
    noteVi = noteVi ? `${noteVi} ${group.ethanolNoteVi}` : group.ethanolNoteVi;
  }
  if (group.category === 'TUI_NI_LONG' && hs.startsWith('392329') && group.nonEthyleneNoteVi) {
    noteVi = noteVi ? `${noteVi} ${group.nonEthyleneNoteVi}` : group.nonEthyleneNoteVi;
  }

  return {
    code: rawFlag,
    category: group.category,
    labelVi: group.labelVi,
    status,
    rateValue,
    unit: group.unit || null,
    rateDisplay,
    ...(baseRateValue !== null ? { baseRateValue } : {}),
    ...(baseRateDisplay ? { baseRateDisplay } : {}),
    ...(validUntil ? { validUntil } : {}),
    ...(expiredTemporaryTo ? { expiredTemporaryTo } : {}),
    ...(group.multiLayerFormulaVi ? { multiLayerFormulaVi: group.multiLayerFormulaVi } : {}),
    ...(Array.isArray(group.exemptions) && group.exemptions.length ? { exemptions: [...group.exemptions] } : {}),
    legalBasis,
    legalBasisTextVi: trichDanCanCuBvmt({ status, rateDisplay, validUntil, legalBasis }),
    noteVi,
  };
}

/** Bản rút gọn cho `tomTatThueDongCon` (tra phân nhóm 6 số giữ gói dưới 65 KB) và `gon=1` / `declarationOptions[].thue`. */
function compactBvmtDetail(detail) {
  if (!detail || typeof detail !== 'object') return null;
  return {
    code: detail.code,
    category: detail.category,
    status: detail.status,
    rateValue: detail.rateValue,
    unit: detail.unit,
    rateDisplay: detail.rateDisplay,
    ...(detail.validUntil ? { validUntil: detail.validUntil } : {}),
    ...(detail.expiredTemporaryTo ? { expiredTemporaryTo: detail.expiredTemporaryTo } : {}),
    ...(detail.multiLayerFormulaVi ? { multiLayerFormulaVi: detail.multiLayerFormulaVi } : {}),
    legalBasis: Array.isArray(detail.legalBasis) ? [...detail.legalBasis] : [],
    noteVi: detail.noteVi,
  };
}

module.exports = {
  loadBvmtData,
  bvmtDetailOf,
  compactBvmtDetail,
};
