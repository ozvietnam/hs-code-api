// Tên tiếng Trung cấp 6 số từ《进出口税则 2026》(PR #356, issue #350):
// data/bieu-thue/zh/hs6-zh.jsonl — 5.594/5.784 mã, nguyên văn + nguon.viTri.
// Loader lazy theo mô-đun khác (lib/enriched-data.js): cache theo process.
const fs = require('fs');
const { dataReadPath } = require('./data-paths');

let map = null; // hs6 → {tenZh, tenZhCha}

function load() {
  if (map !== null) return map;
  map = new Map();
  try {
    const raw = fs.readFileSync(dataReadPath('bieu-thue/zh/hs6-zh.jsonl'), 'utf8');
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        if (o.hs6 && o.tenZh) map.set(o.hs6, o);
      } catch {
        // dòng hỏng bỏ qua — bộ kiểm riêng đã soát toàn bộ tệp
      }
    }
  } catch {
    // bản cắt thiếu data → tra cứu trả null, không làm gãy API
  }
  return map;
}

/** Kiểm tra tên tiếng Trung bị cắt cụt theo độ rộng cột PDF gốc (không giữ chữ sai ở API). */
const VALID_LIST_1CHAR_ENDINGS = /(?:板、片|块、片|条、杆)$|(?:、带|、箔|、缆|、匣|、渣)$/;

function laTenZhCut(s) {
  if (typeof s !== 'string') return false;
  const t = s.trim();
  if (!t) return false;
  if (/[、，：:（(\[【—\-,;]$/.test(t)) return true;
  const count = (re) => (t.match(re) || []).length;
  if (count(/（/g) !== count(/）/g)) return true;
  if (count(/\(/g) !== count(/\)/g)) return true;
  if (count(/［/g) !== count(/］/g)) return true;
  if (count(/\[/g) !== count(/\]/g)) return true;
  if (count(/【/g) !== count(/】/g)) return true;
  if (t.length >= 12 && /、[一-龥]$/.test(t) && !VALID_LIST_1CHAR_ENDINGS.test(t)) return true;
  if (
    /(?:超过|不超过|大于|小于|低于|高于|在)\d+(?:\.\d+)?$/.test(t)
    && !/白利糖度值不超过\d+$|比重(?:小于|大于|不超过)\d+\.\d+$/.test(t)
  ) return true;
  if (/(?:但|或|及|和|与|含|不论是否带|是否可|用税目|按|从|由|向|对|以|在|未|已|经|被|将)$/.test(t)) return true;
  if (/(?:从.*制|但未制成|咖啡代用|及混合)$/.test(t)) return true;
  // Cụm cắt ngang ngay sau dấu phẩy/chấm phẩy (vd 851590 "；用", 854190 "；发光", 520943 "，包", 870829 "，税目", 200410 "，但税", 262060 "，用于").
  if (/[；;，,]\s*(?:用|用于|轻|表|包|截|税|税目|但税|但子|但不包|包括|不论|厚度|宽度|外径|发光)$/.test(t)) return true;
  return false;
}

/** Tên tiếng Trung nguyên văn gốc (kể cả dòng bị cắt cụt trong file nguồn). */
function rawTenZhOf(hs6) {
  const o = load().get(String(hs6 || '').slice(0, 6));
  return o ? o.tenZh : null;
}

/** Tên tiếng Trung nguyên văn gốc của mã 6 số (dùng cho build-search-index giữ khớp data/search.json); null khi ấn bản TQ không có. */
function tenZhOf(hs6) {
  return rawTenZhOf(hs6);
}

/** Tên tiếng Trung sạch của mã 6 số dùng ở API; trả null khi thiếu hoặc dòng nguồn bị cắt cụt. */
function cleanTenZhOf(hs6) {
  const raw = rawTenZhOf(hs6);
  if (!raw || laTenZhCut(raw)) return null;
  return raw;
}

/** Tên dòng cha nguyên văn gốc (kể cả dòng bị cắt cụt theo cột PDF). */
function rawTenZhChaOf(hs6) {
  const o = load().get(String(hs6 || '').slice(0, 6));
  return o ? o.tenZhCha || null : null;
}

/** Tên dòng cha gần nhất (nhóm 4 số / gạch cấp trên) cho tên 「其他」hoặc tên cụt; null khi thiếu hoặc bị cắt cụt (#3233 S4). */
function tenZhChaOf(hs6) {
  const raw = rawTenZhChaOf(hs6);
  if (!raw || laTenZhCut(raw)) return null;
  return raw;
}

function soLuong() {
  return load().size;
}

/** Cho test xoá cache khi file đổi giữa các lượt chạy. */
function resetCache() {
  map = null;
}

module.exports = { tenZhOf, cleanTenZhOf, tenZhChaOf, rawTenZhChaOf, rawTenZhOf, laTenZhCut, soLuong, resetCache };
