/**
 * lib/giu-cong-suat-loc-dc.js — #2695: giữ thông số công suất/điện bị rơi ở bước chuẩn hoá Vòng 1
 * và lọc câu hỏi số pha / loại dòng điện thừa cho động cơ một chiều (DC) sau cờ mặc định TẮT
 * `HS_GIU_CONG_SUAT_VA_LOC_DC`.
 *
 * Mọi hành vi mới CHỈ chạy khi cờ BẬT (on / 1 / true / yes); khi TẮT trả về nguyên trạng origin/main.
 * Không gọi LLM, không sửa prompt, không đệm số 0 khi kiểm cây biểu thuế 85.01.
 */
'use strict';

const T = require('./hs-tree');

const WT_ROOT_FLAG = 'HS_GIU_CONG_SUAT_VA_LOC_DC';

function batGiuCongSuatVaLocDc() {
  return /^(1|true|on|yes)$/i.test(String(process.env.HS_GIU_CONG_SUAT_VA_LOC_DC || '').trim());
}

/**
 * Kiểm tra xem mã 85.01 (6/7/8 số theo đúng độ dài gốc, KHÔNG đệm số 0) có nằm hẳn dưới nhánh
 * thuần "một chiều" (không kèm "xoay chiều") hoặc thuần "một pha" trên cây biểu thuế hay không.
 */
function khongCanSoPhaTheoBieu(rawCode) {
  const d = String(rawCode || '').replace(/\D/g, '');
  if (d.length < 6 || !d.startsWith('8501')) return false;

  let startNode = null;
  if (d.length >= 8) {
    startNode = T.nodeOf(d.slice(0, 8)) || T.nodeOf(d.slice(0, 6));
  } else if (d.length === 7) {
    startNode = T.nodeOf(d.slice(0, 7)) || T.nodeOf(d.slice(0, 6));
  } else {
    startNode = T.nodeOf(d);
  }
  if (!startNode) return false;

  let cur = startNode.id;
  const daQua = new Set();
  while (cur && !daQua.has(cur)) {
    daQua.add(cur);
    if (cur === '8501') break;
    const node = T.nodeOf(cur);
    const ten = String(node?.tenVi || '').toLowerCase().normalize('NFC');
    if (/(?<![\p{L}])một\s+chiều(?![\p{L}])/u.test(ten) && !/xoay\s+chiều/u.test(ten)) {
      return true;
    }
    if (/(?<![\p{L}])một\s+pha(?![\p{L}])/u.test(ten)) {
      return true;
    }
    cur = T.chaTang(cur);
  }
  return false;
}

// Ngữ cảnh điện cho cụm số "1 chiều" — tránh bắt nhầm "van 1 chiều", "kính 1 chiều", "vòng bi 1 chiều", "vé 1 chiều".
const RE_DC_NGU_CANH = /(?:điện|dòng|động\s+cơ|mô\s*tơ|motor|máy\s+phát|nguồn|quạt|bơm)(?:\s+điện)?\s+1\s*chiều(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])1\s*chiều\s*(?:\(\s*dc\s*\)|\d+(?:[.,]\d+)?\s*v(?![\p{L}]))/iu;

const RE_SO_PHA_HOAC_DC = [
  RE_DC_NGU_CANH,
  /(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?\s*vdc(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])dc\s*[-]?\s*\d+(?:[.,]\d+)?\s*v(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])direct\s+current(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(?:1|2|3|một|hai|ba|đa)\s*pha(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(?:single|three)[-\s]*phase(?![\p{L}\p{N}])/iu,
];

function daCoSoPhaHoacDcTrongChu(rawText) {
  const t = String(rawText || '').normalize('NFC');
  if (!t.trim()) return false;
  return RE_SO_PHA_HOAC_DC.some((re) => re.test(t));
}

function timBangChungSoPhaHoacDc(rawGoc) {
  const t = String(rawGoc || '').normalize('NFC');
  if (!t.trim()) return null;
  for (const re of RE_SO_PHA_HOAC_DC) {
    const m = t.match(re);
    if (m && m[0]) return m[0].trim();
  }
  return null;
}

const RE_CONG_SUAT_SO_DO = /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:kw|w|hp|kva|va)(?![a-z0-9])/i;
const RE_DIEN_AP_SO_DO = /(?<![a-z0-9])\d+(?:[.,]\d+)?\s*(?:kv|v|vac|vdc)(?![a-z0-9])/i;

const CACH_DOC_LOAI_DONG_DIEN_THEM = {
  MOT_CHIEU: {
    vi: [
      '(?:điện|dòng|động\\s+cơ|mô\\s*tơ|motor|máy\\s+phát|nguồn|quạt|bơm)(?:\\s+điện)?\\s+1\\s*chiều',
      '1\\s*chiều\\s*(?:\\(\\s*dc\\s*\\)|\\d+(?:[.,]\\d+)?\\s*v(?![\\p{L}]))',
    ],
  },
};

module.exports = {
  WT_ROOT_FLAG,
  batGiuCongSuatVaLocDc,
  khongCanSoPhaTheoBieu,
  RE_DC_NGU_CANH,
  RE_SO_PHA_HOAC_DC,
  daCoSoPhaHoacDcTrongChu,
  timBangChungSoPhaHoacDc,
  RE_CONG_SUAT_SO_DO,
  RE_DIEN_AP_SO_DO,
  CACH_DOC_LOAI_DONG_DIEN_THEM,
};
