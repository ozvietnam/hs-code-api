// lib/do-thi/dan-chieu.js — M-32: Rút mọi dẫn chiếu thành cạnh NHAC, tất định, hai chiều.
//
// Chỉ đọc kho lớp 1 (data/luat-goc/*.jsonl, dùng kho `bieu` làm căn cứ tồn tại của nút biểu thuế);
// KHÔNG dùng lib/hs-tree.js, KHÔNG LLM, KHÔNG mạng, KHÔNG gán nhãn nghĩa cho cạnh.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const BANG_PHAN_CHUONG = [
  ['I', ['01', '02', '03', '04', '05']],
  ['II', ['06', '07', '08', '09', '10', '11', '12', '13', '14']],
  ['III', ['15']],
  ['IV', ['16', '17', '18', '19', '20', '21', '22', '23', '24']],
  ['V', ['25', '26', '27']],
  ['VI', ['28', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38']],
  ['VII', ['39', '40']],
  ['VIII', ['41', '42', '43']],
  ['IX', ['44', '45', '46']],
  ['X', ['47', '48', '49']],
  ['XI', ['50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '62', '63']],
  ['XII', ['64', '65', '66', '67']],
  ['XIII', ['68', '69', '70']],
  ['XIV', ['71']],
  ['XV', ['72', '73', '74', '75', '76', '78', '79', '80', '81', '82', '83']],
  ['XVI', ['84', '85']],
  ['XVII', ['86', '87', '88', '89']],
  ['XVIII', ['90', '91', '92']],
  ['XIX', ['93']],
  ['XX', ['94', '95', '96']],
  ['XXI', ['97']],
];

const PHAN_LA_MA = BANG_PHAN_CHUONG.map(([p]) => p);
const PHAN_SANG_SO = Object.fromEntries(PHAN_LA_MA.map((p, i) => [p, i + 1]));
const SO_SANG_PHAN = Object.fromEntries(PHAN_LA_MA.map((p, i) => [String(i + 1), p]));
const CHUONG_SANG_PHAN = Object.fromEntries(
  BANG_PHAN_CHUONG.flatMap(([p, ds]) => ds.map((c) => [c, p])),
);

const LA_MA_CHUAN = new Set([
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
  'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI',
]);

const chuanChuong = (so) => {
  const n = Number.parseInt(String(so), 10);
  if (!Number.isFinite(n) || n < 1 || n > 99) return null;
  return String(n).padStart(2, '0');
};

const RE_SO_1_2 = /^\d{1,2}$/;
const RE_BC_PHAN = /^phan:([IVX]+)(?::|$)/;
const RE_BC_CHUONG = /^chuong:(\d{2})(?::pc:([IVX]+))?(?::|$)/;
const RE_BC_SEN_PHAN = /^sen:phan:([IVX]+)(?::|$)/;
const RE_BC_SEN_CHUONG = /^sen:chuong:(\d{2})(?::|$)/;
const RE_BC_MA_4_8 = /^(?:nhom|pn|bieu|wco|sen):(\d{4,8})(?::|$)/;

const chuanPhan = (raw, { choPhepSo = false } = {}) => {
  const s = String(raw || '').trim();
  if (LA_MA_CHUAN.has(s)) return s;
  if (choPhepSo && RE_SO_1_2.test(s)) return SO_SANG_PHAN[String(Number.parseInt(s, 10))] || null;
  return null;
};

/** Suy Phần và Chương ngữ cảnh từ id của nút chứa câu luật. */
function suyBoiCanhNut(nutId) {
  const s = String(nutId || '');
  let m = RE_BC_PHAN.exec(s);
  if (m) return { phan: m[1], chuong: null, nhomSo: null, goc: `phan:${m[1]}` };
  m = RE_BC_CHUONG.exec(s);
  if (m) return { phan: CHUONG_SANG_PHAN[m[1]] || null, chuong: m[1], phanChuong: m[2] || null, nhomSo: null, goc: `chuong:${m[1]}` };
  m = RE_BC_SEN_PHAN.exec(s);
  if (m) return { phan: m[1], chuong: null, nhomSo: null, goc: null };
  m = RE_BC_SEN_CHUONG.exec(s);
  if (m) return { phan: CHUONG_SANG_PHAN[m[1]] || null, chuong: m[1], nhomSo: null, goc: `chuong:${m[1]}` };
  m = RE_BC_MA_4_8.exec(s);
  if (m) {
    const ch = m[1].slice(0, 2);
    return { phan: CHUONG_SANG_PHAN[ch] || null, chuong: ch, nhomSo: m[1].slice(0, 4), goc: null };
  }
  return { phan: null, chuong: null, nhomSo: null, goc: null };
}

/**
 * Lập chỉ mục tồn tại các nút từ kho lớp 1 (không đụng hs-tree).
 * @param {Array<{id: string, loai?: string}>} danhSachNut
 */
function taoKhoNut(danhSachNut) {
  const tatCa = new Set();
  const theoThuong = new Map();
  const nhomSet = new Set();
  const pnSet = new Set();
  const dongSet = new Set();
  const chuongCo = new Set();
  const phanCo = new Set();
  let coNhomKho = false;

  for (const n of danhSachNut || []) {
    if (!n || !n.id) continue;
    tatCa.add(n.id);
    const th = n.id.toLowerCase();
    if (!theoThuong.has(th)) theoThuong.set(th, n.id);
    if (/^phan:[IVX]+$/.test(n.id)) phanCo.add(n.id.slice(5));
    else if (/^chuong:\d{2}$/.test(n.id)) chuongCo.add(n.id.slice(7));
    else if (/^bieu:\d{4}$/.test(n.id)) nhomSet.add(n.id.slice(5));
    else if (/^bieu:\d{6}$/.test(n.id)) pnSet.add(n.id.slice(5));
    else if (/^bieu:\d{8}$/.test(n.id)) dongSet.add(n.id.slice(5));
    else if (/^nhom:\d{4}:/.test(n.id)) coNhomKho = true;
  }

  return {
    tatCa,
    theoThuong,
    nhomBieu: [...nhomSet].sort(),
    nhomSet,
    phanNhomBieu: [...pnSet].sort(),
    pnSet,
    dongBieu: [...dongSet].sort(),
    dongSet,
    chuongCo,
    phanCo,
    coKho: {
      phan: phanCo.size > 0,
      chuong: chuongCo.size > 0,
      bieu: nhomSet.size > 0 || pnSet.size > 0 || dongSet.size > 0,
      gir: tatCa.has('gir:1'),
      nhom: coNhomKho,
    },
    giaiId(id) {
      if (!id) return null;
      if (tatCa.has(id)) return id;
      return theoThuong.get(id.toLowerCase()) || null;
    },
  };
}

/** Bộ tách câu dự phòng khi chưa truyền sẵn danh sách câu từ M-31. */
function tachCauCoBan(v) {
  const str = String(v || '');
  const tat = /(?:^|[\s(])(?:v\.v|vv|tr|sp|spp|var|subsp|cf|etc|No|St|Dr|[A-ZĐ])$/u;
  const dauMuc = /^\s*(?:\((?:[a-zđ]|ij|[ivxlc]+|[A-Z]|\d{1,2})\)|\d{1,2}\s*[.)]\s*-?|[-–•*])\s+/u;
  const neoDangDo = /(?:nhóm(?:\s+hàng)?|phân\s+nhóm|chương|phần|chú\s+giải|quy\s+tắc|heading|từ|đến|tới|tơi|hoặc|và|hay|and|thuộc|như|ví\s+dụ|,)\s*$/iu;
  const cat = new Set();
  for (let i = 0; i < str.length; i += 1) {
    const c = str[i];
    if (c === '\n') {
      const truocDong = str.slice(Math.max(0, i - 45), i).replace(/\s+$/, '');
      if (neoDangDo.test(truocDong)) continue;
      const sau = str.slice(i + 1);
      if (/^\s*\n/.test(sau) || dauMuc.test(sau)) cat.add(i + 1);
      continue;
    }
    if (c === ';') {
      if (/^\s/.test(str.slice(i + 1))) cat.add(i + 1);
      continue;
    }
    if (c !== '.' && c !== '?' && c !== '!') continue;
    const truoc = str.slice(Math.max(0, i - 12), i);
    const sau = str.slice(i + 1);
    if (c === '.' && /\d$/.test(truoc) && /^\d/.test(sau)) continue;
    if (c === '.' && tat.test(truoc)) continue;
    if (c === '.' && /(?:^|\n)\s*\d{1,2}$/.test(str.slice(0, i))) continue;
    if (/^["”’»)\]]*\s+["“(‘«]?[\p{Lu}\d(–-]/u.test(sau)) {
      const m = /^["”’»)\]]*/.exec(sau)[0].length;
      cat.add(i + 1 + m);
    }
  }
  const moc = [...cat].sort((a, b) => a - b);
  const ra = [];
  let tu = 0;
  for (const m of [...moc, str.length]) {
    let den = m;
    while (den < str.length && /\s/.test(str[den])) den += 1;
    if (den <= tu) continue;
    if (!str.slice(tu, den).trim() && ra.length) ra[ra.length - 1][1] = den;
    else ra.push([tu, den]);
    tu = den;
  }
  return ra;
}

const moRongKhoang = (mangSapTang, tu, den) => {
  if (tu > den) return [];
  const kq = [];
  for (const m of mangSapTang) {
    if (m >= tu && m <= den) kq.push(m);
    else if (m > den) break;
  }
  return kq;
};

const RE_DIEM_CON = /\(\s*([a-zđ]{1,4}|[A-Z]|\d{1,2})\s*\)/gu;

const tachDiemCon = (chuoiDiem) => {
  const ds = [];
  RE_DIEM_CON.lastIndex = 0;
  let m;
  while ((m = RE_DIEM_CON.exec(chuoiDiem)) !== null) ds.push(m[1]);
  return ds;
};

const boKhoaVung = () => {
  const vung = [];
  return {
    biKhoa(tu, den) {
      return vung.some(([a, b]) => tu < b && den > a);
    },
    khoa(tu, den) {
      vung.push([tu, den]);
    },
    danhSach() {
      return vung;
    },
  };
};

// Kiểm tra tiền tố không phải mã HS (tiêu chuẩn kỹ thuật / số văn bản / đo lường).
const TIEN_TO_CHUAN = /(?:ISO|CAS|C\.I\.?|TCVN|ASTM|IEC|IEEE|DIN|JIS|AISI|SAE|API|EN|BS|UNI|GOST|Số|No\.?|TT-?\w*)\s*[-–:/]?\s*$/iu;
const HAU_TO_DON_VI = /^\s*(?:mmHg|mm|cm|dm|km|µm|nm|mg|kg|ml|g|l|m|kV|mA|Ah|Wh|kW|MW|W|V|kHz|MHz|GHz|Hz|kPa|MPa|GPa|Pa|bar|mbar|atm|psi|rpm|dB|mol|mmol|cal|kcal|kJ|ohm|dpi|cc|ppm|ppb|%|°[CF]?|giờ|phút|giây|năm|tháng|ngày|tuổi)(?![\p{L}\p{N}_])/iu;
const TRUOC_LA_TU_VUNG = /[\p{L}\p{N}_]$/u;
const SAU_LA_TU_VUNG = /^[\p{L}\p{N}_]/u;

function ghepChuGiaiId(phanHoacChuong, kieuCg, muc) {
  if (!phanHoacChuong || !muc || !muc.so) return null;
  const goc = phanHoacChuong.loai === 'PHAN' ? `phan:${phanHoacChuong.ma}` : `chuong:${phanHoacChuong.ma}`;
  const thanhPhan = [goc, kieuCg, String(Number.parseInt(muc.so, 10))];
  for (const d of muc.diem || []) {
    // Trong khuôn id lớp 1, điểm thường viết thường (phan/chuong sẽ đối chiếu theoThuong).
    thanhPhan.push(d);
  }
  return thanhPhan.join(':');
}

const RE_TOKEN_MUC_CG = /(?:(?:\((\d{1,2})\)|(\d{1,2}))(?:([a-zA-Z])(?![\p{L}\p{N}_])|((?:\s*\([a-zA-Zđ0-9]{1,4}\))*)))|((?:\s*\([a-zA-Zđ0-9]{1,4}\))+)/gu;
const RE_KHOANG_MUC_CG = /^(?:đến|tới|tơi|-|–)$/iu;
const RE_CHU_DON = /^[a-z]$/i;

// Biểu thức lọc nhanh ở cấp câu (không dùng cờ /g).
const RE_CO_SO = /\d/;
const RE_CO_LA_MA = /[IVXivx]/;
const RE_CO_LA_MA_HOA = /[IVX]/;
const RE_CO_CHU_GIAI = /chú\s+giải/iu;
const RE_CO_QUY_TAC = /quy\s+tắc/iu;
const RE_CO_NEO_NHOM = /(?:nhóm|heading|thuộc|phân\s+loại|ví\s+dụ|xem)/iu;
const RE_CO_PHAN_CHUONG = /phân\s+chương/iu;
const RE_CO_CHUONG = /chương/iu;
const RE_CO_PHAN = /[Pp][Hh][Ầầ][Nn]/u;

// Tiền biên dịch biểu thức chính quy cho 7 khối dẫn chiếu (tách riêng mọi /g giữa vòng ngoài và vòng trong).
const RE_1A = /\bchú\s+giải\s+(\d{2}\.\d{2}(?:\s*(?:,?\s*(?:và|hoặc|hay|and)|,|đến|tới|tơi|–|-)\s*(?:nhóm\s+)?\d{2}\.\d{2})*)(?![\p{L}\p{N}_])/giu;
const RE_1A_MA = /\d{2}\.\d{2}/g;

const RE_1B = /\bchú\s+giải\s+phần\s+(\d{1,2}(?:\s*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)\s*\d{1,2})*)(?:\s*(?:của|thuộc|cho)?\s*(phần\s+(?:[IVX]+|này)|phần))?(?![\p{L}\p{N}_])/giu;
const RE_1B_PHAN = /phần\s+([IVX]+)/i;

const MUC_PAT_1C = '(?:\\(\\d{1,2}\\)|\\d{1,2})(?:[a-zA-Z](?![\\p{L}\\p{N}_])|(?:\\s*\\([a-zA-Zđ0-9]{1,4}\\))*)';
const MUC_LIST_PAT_1C = `${MUC_PAT_1C}(?:\\s*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)\\s*(?:đoạn\\s+|điểm\\s+)?(?:${MUC_PAT_1C}|(?:\\([a-zA-Zđ0-9]{1,4}\\))+))*`;
const PHAM_VI_PAT_1C = '(?:(?:,?\\s*(?:của|thuộc|tại|trong|cho)?\\s*)(?:phần\\s+(?:[ivx]+|\\d{1,2}|này|đó)|chương\\s+(?:\\d{1,2}|này|đó)|phần(?!\\s+(?:này|đó|[ivx0-9]))|chương(?!\\s+(?:này|đó|\\d))|này)|ở\\s+trên|nêu\\s+trên|trên\\s+đây)';
const DIEM_SAU_PHAM_VI_PAT_1C = '(?:[ \\t]*,[ \\t]+((?:\\([a-zA-Zđ0-9]{1,4}\\))+(?:[ \\t]*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)[ \\t]*(?:\\([a-zA-Zđ0-9]{1,4}\\))+)*))?';
const RE_1C = new RegExp(
  `\\bchú\\s+giải(?:\\s+(phân\\s+nhóm|bổ\\s+sung))?\\s+(${MUC_LIST_PAT_1C})(?:\\s*${PHAM_VI_PAT_1C}${DIEM_SAU_PHAM_VI_PAT_1C})?(?![\\p{L}\\p{N}_])`,
  'giu',
);
const RE_CHAM_2SO = /^\.\d{2}/;
const RE_1C_BO_SUNG = /bổ/iu;
const RE_1C_PHAN_RO = /\bphần\s+([ivx]+|\d{1,2})(?![\p{L}\p{N}_])/iu;
const RE_1C_CHUONG_RO = /\bchương\s+(\d{1,2})(?![\p{L}\p{N}_])/iu;
const RE_TOAN_SO = /^\d+$/;
const RE_1C_CHUONG_DO = /\bchương\s+đó(?![\p{L}\p{N}_])/iu;
const RE_1C_CHUONG_TRUOC = /\bchương\s+(\d{1,2})(?![\p{L}\p{N}_])/giu;
const RE_1C_PHAN_DO = /\bphần\s+đó(?![\p{L}\p{N}_])/iu;
const RE_1C_PHAN_TRUOC = /\bphần\s+([IVX]+)(?![\p{L}\p{N}_])/gu;
const RE_1C_PHAN_NAY = /\bphần(?:\s+này)?(?![\p{L}\p{N}_])/iu;
const RE_1C_CHUONG_NAY = /\bchương(?:\s+này)?(?![\p{L}\p{N}_])/iu;
const RE_BAT_DAU_PHAN = /^phan:/;

const QT_ITEM_2 = '(?:từ\\s+)?[1-6](?:\\s*\\([abc]\\))?';
const RE_2 = new RegExp(
  `\\b(?:các\\s+)?quy\\s+tắc(?:\\s+tổng\\s+quát)?\\s+(${QT_ITEM_2}(?:\\s*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)\\s*(?:quy\\s+tắc\\s+)?(?:[1-6](?:\\s*\\([abc]\\))?|\\([abc]\\)))*)(?![\\p{L}\\p{N}_])`,
  'giu',
);
const RE_2_RANGE = /([1-6])\s*(?:đến|tới|tơi|-|–)\s*(?:quy\s+tắc\s+)?([1-6])/giu;
const RE_2_ITEM = /([1-6])(?:\s*\(([abc])\))?|\(([abc])\)/giu;

const MA68_PAT_3 = '(?:\\d{4}\\.\\d{2}(?:\\.\\d{2})?|\\d{2}\\.\\d{2}\\.\\d{2}|\\.\\d{2}(?:\\.\\d{2})?)';
const RE_3_ANC = new RegExp(
  `\\b(?:từ\\s+)?(?:các\\s+)?(?:phân\\s+nhóm|nhóm(?:\\s+hàng)?|mã(?:\\s+hàng)?)(?:\\s+từ)?\\s+(${MA68_PAT_3}(?:\\s*(?:,|và|hoặc|hay|and|đến|tới|tơi|–|-)\\s*(?:từ\\s+|phân\\s+nhóm\\s+|mã\\s+)?${MA68_PAT_3})*)(?![\\p{L}\\p{N}_])`,
  'giu',
);
const RE_3_CO_MA_DAY_DU = /(?:\d{4}\.\d{2}|\d{2}\.\d{2}\.\d{2})/;
const RE_3_TOKEN = /(\d{4}\.\d{2}(?:\.\d{2})?|\d{2}\.\d{2}\.\d{2}|\.\d{2}(?:\.\d{2})?)/g;
const RE_DAU_CHAM_G = /\./g;
const RE_DAU_4SO = /^\d{4}/;
const RE_3_KHOANG = /^\s*(?:đến|tới|tơi|-|–)\s*(?:phân\s+nhóm\s+|mã\s+)?$/iu;
const RE_3_BARE = /\b(\d{4}\.\d{2}(?:\.\d{2})?)\b(?![.\d])/g;

const RE_4_NGOAC_G = /\([^()\n]*\)/g;
const RE_4_TOKEN_CO_NHOM = /(\d{2}\.\d{2}|\d{4})/g;
const RE_4_TOKEN_CHAM = /(\d{2}\.\d{2})/g;
const RE_4_KHOANG = /^\s*(?:đến|tới|tơi|to|-|–)\s*(?:nhóm(?:\s+hàng)?\s+)?$/iu;
const NHOM_CODE_4 = '(?:\\d{2}\\.\\d{2}|\\d{4})';
const GLOSS_PAT_4 = '(?:\\s*\\((?:(?!\\d{2}\\.\\d{2}|\\b(?:nhóm|phân\\s+nhóm|chương|phần|chú\\s+giải|heading)\\b)[^()\\n]){1,75}\\))?';
const DOI_VOI_PAT_4 = '(?:\\s+đối\\s+với\\s+[\\p{L}\\s]{1,25})?';
const SEP_PAT_4 = `(?:,?\\s*(?:và|hoặc|hay|and)\\s+(?:từ\\s+)?|,\\s*(?:từ\\s+)?|\\s*(?:đến|tới|tơi|to|–|-)\\s*(?:nhóm(?:\\s+hàng)?\\s+)?|\\s*\\.\\s+(?=\\d{2}\\.\\d{2}\\s*(?:,|và|hoặc|hay|and|đến|tới|tơi|-|–|\\)))|\\s+(?=\\d{2}\\.\\d{2}))`;
const ANCHOR_PAT_4 = '\\b(?:từ\\s+)?(?:các\\s+)?(?:(?:nhóm(?:\\s+hàng)?|headings?)(?:\\s+(?:thích\\s+hợp|tương\\s+ứng))?(?:\\s+(?:như|gồm|sau(?:\\s+của\\s+chương\\s+này)?|từ))?|(?:thuộc|phân\\s+loại(?:\\s+vào)?|ví\\s+dụ,?\\s*(?:nhóm)?|xem(?:\\s+nhóm)?)(?:\\s+(?:nhóm(?:\\s+hàng)?|từ))?)';
const RE_4_ANC = new RegExp(
  `${ANCHOR_PAT_4}(?:\\s+|(?<=nhóm))(${NHOM_CODE_4}(?:${GLOSS_PAT_4}${DOI_VOI_PAT_4}${SEP_PAT_4}${NHOM_CODE_4})*${GLOSS_PAT_4})(?![\\p{L}\\p{N}_])`,
  'giu',
);
const RE_4_SAU_CHAM_2SO = /^\s*\.\d{2}/;
const RE_4_CO_CHU_NHOM = /\b(?:nhóm|headings?)\b/iu;
const RE_4_CO_NN_NN = /\d{2}\.\d{2}/;
const RE_4_CO_MA_NHOM = /\d{2}\.\d{2}|\d{4}/;
const RE_4_CO_2_NN = /\d{2}\.\d{2}/g;
const RE_4_LIST = new RegExp(
  `(?<![\\d.])(\\d{2}\\.\\d{2}(?:${GLOSS_PAT_4}${DOI_VOI_PAT_4}(?:,?\\s*(?:và|hoặc|hay|and)\\s+(?:từ\\s+)?|,\\s*(?:từ\\s+)?|\\s*(?:đến|tới|tơi|–|-)\\s*|\\s*\\.\\s+(?=\\d{2}\\.\\d{2}\\s*(?:,|và|hoặc|hay|and|đến|tới|tơi|-|–|\\)))|\\s+(?=\\d{2}\\.\\d{2}))\\d{2}\\.\\d{2})+)(?!\\.\\d|\\d)`,
  'giu',
);
const RE_4_GACH_TRAN = /^\d{2}\.\d{2}\s*[-–]\s*\d{2}\.\d{2}$/;
const RE_4_MA_NN_NN = /\d{2}\.\d{2}/g;

const RE_5 = /\bphân\s+chương\s+([IVX]+(?:\s*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)\s*(?:phân\s+chương\s+)?[IVX]+)*)(?:\s*(?:của|thuộc)?\s*(chương\s+(?:\d{1,2}|này)|chương))?(?![\p{L}\p{N}_])/giu;
const RE_5_CHUONG = /chương\s+(\d{1,2})/i;
const RE_5_CHUONG_TRUOC = /\bchương\s+(\d{1,2})\s*\(\s*$/iu;
const RE_5_LM = /[IVX]+/g;
const RE_5_KHOANG = /^\s*(?:đến|tới|tơi|-|–)\s*(?:phân\s+chương\s+)?$/iu;

const RE_6 = /\b(?:từ\s+)?(?:các\s+)?chương(?:\s+từ)?\s+(\d{1,2}(?:\s*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)\s*(?:từ\s+|chương\s+)?\d{1,2})*)(?![\p{L}\p{N}_])/giu;
const RE_6_TOK = /\d{1,2}/g;
const RE_6_KHOANG = /^\s*(?:đến|tới|tơi|-|–)\s*(?:chương\s+)?$/iu;

const LM_PAT_7 = '(?:XXI|XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)';
const RE_7 = new RegExp(
  `\\b(?:từ\\s+)?(?:các\\s+)?[Pp][Hh][Ầầ][Nn](?:\\s+từ)?\\s+(${LM_PAT_7}(?:\\s*(?:,|và|hoặc|hay|đến|tới|tơi|–|-)\\s*(?:từ\\s+|[Pp][Hh][Ầầ][Nn]\\s+)?${LM_PAT_7})*)(?![\\p{L}\\p{N}_])`,
  'gu',
);
const RE_7_LM = new RegExp(LM_PAT_7, 'g');
const RE_7_KHOANG = /^\s*(?:đến|tới|tơi|-|–)\s*(?:phần\s+)?$/iu;

function phanTichDanhSachMucCg(chuoiMuc) {
  const kq = [];
  RE_TOKEN_MUC_CG.lastIndex = 0;
  let soGanNhat = null;
  let m;
  let pos = 0;
  let ketNoiTruoc = '';
  while ((m = RE_TOKEN_MUC_CG.exec(chuoiMuc)) !== null) {
    const gap = chuoiMuc.slice(pos, m.index).trim();
    if (gap) ketNoiTruoc = gap;
    pos = m.index + m[0].length;
    const laKhoang = RE_KHOANG_MUC_CG.test(ketNoiTruoc);
    if (m[1] || m[2]) {
      const so = Number.parseInt(m[1] || m[2], 10);
      const diem = m[3] ? [m[3]] : tachDiemCon(m[4] || '');
      if (laKhoang && diem.length === 0 && kq.length > 0 && kq[kq.length - 1].diem.length === 0) {
        const tuSo = Number.parseInt(kq[kq.length - 1].so, 10);
        if (so > tuSo && so - tuSo <= 30) {
          for (let k = tuSo + 1; k <= so; k += 1) kq.push({ so: String(k), diem: [] });
          soGanNhat = String(so);
          ketNoiTruoc = '';
          continue;
        }
      }
      soGanNhat = String(so);
      kq.push({ so: soGanNhat, diem });
    } else if (m[5] && soGanNhat) {
      const diemMoi = tachDiemCon(m[5]);
      const truoc = kq.length > 0 && kq[kq.length - 1].so === soGanNhat ? kq[kq.length - 1].diem : [];
      const gocCha = truoc.length > diemMoi.length ? truoc.slice(0, truoc.length - diemMoi.length) : [];
      const diemDayDu = [...gocCha, ...diemMoi];
      if (
        laKhoang &&
        diemMoi.length === 1 &&
        truoc.length > 0 &&
        RE_CHU_DON.test(truoc[truoc.length - 1]) &&
        RE_CHU_DON.test(diemMoi[0])
      ) {
        const c1 = truoc[truoc.length - 1].toLowerCase().charCodeAt(0);
        const c2 = diemMoi[0].toLowerCase().charCodeAt(0);
        if (c2 > c1 && c2 - c1 <= 20) {
          for (let c = c1 + 1; c <= c2; c += 1) {
            kq.push({ so: soGanNhat, diem: [...gocCha, String.fromCharCode(c)] });
          }
          ketNoiTruoc = '';
          continue;
        }
      }
      kq.push({ so: soGanNhat, diem: diemDayDu });
    }
    ketNoiTruoc = '';
  }
  return kq;
}

/**
 * Rút toàn bộ dẫn chiếu từ một câu luật (tất định, ưu tiên cụ thể -> khái quát).
 * @param {string} vanBan
 * @param {{id: string, nutId?: string, loaiNut?: string, khoNut?: ReturnType<typeof taoKhoNut>}} opts
 */
function rutDanChieuCau(vanBan, opts = {}) {
  const s = String(vanBan || '');
  const coSo = RE_CO_SO.test(s);
  const coLaMa = RE_CO_LA_MA.test(s);
  if (!coSo && !coLaMa) return { canh: [], khongTonTai: [], nghiLoiIn: [], vungDaKhoa: [] };

  const coDauCham = coSo && s.includes('.');
  const chay1 = coSo && RE_CO_CHU_GIAI.test(s);
  const chay2 = coSo && RE_CO_QUY_TAC.test(s);
  const chay3 = coDauCham && RE_3_CO_MA_DAY_DU.test(s);
  const chay4Anc = coSo && RE_4_CO_MA_NHOM.test(s) && RE_CO_NEO_NHOM.test(s);
  let chay4List = false;
  if (coDauCham) {
    RE_4_CO_2_NN.lastIndex = 0;
    chay4List = RE_4_CO_2_NN.test(s) && RE_4_CO_2_NN.test(s);
  }
  const chay5 = coLaMa && RE_CO_PHAN_CHUONG.test(s);
  const chay6 = coSo && RE_CO_CHUONG.test(s);
  const chay7 = coLaMa && RE_CO_LA_MA_HOA.test(s) && RE_CO_PHAN.test(s);
  if (!chay1 && !chay2 && !chay3 && !chay4Anc && !chay4List && !chay5 && !chay6 && !chay7) {
    return { canh: [], khongTonTai: [], nghiLoiIn: [], vungDaKhoa: [] };
  }

  const cauId = opts.id || '';
  const nutId = opts.nutId || (cauId.includes('#') ? cauId.slice(0, cauId.lastIndexOf('#')) : cauId);
  const loaiNut = opts.loaiNut || null;
  const khoNut = opts.khoNut || null;
  const boiCanh = suyBoiCanhNut(nutId);

  const khoa = boKhoaVung();
  const canh = [];
  const khongTonTai = [];
  const nghiLoiIn = [];
  const boQua = new Set();
  const daThemCanh = new Set();
  const daThemThieu = new Set();

  const ghiNhan = (denChuan, dang, trich, viTri, extra = null) => {
    if (!denChuan) return;
    const daGiai = khoNut ? khoNut.giaiId(denChuan) : denChuan;
    const mucTieu = daGiai || denChuan;
    // Tự trỏ vào chính nút đang đọc (hoặc tiêu đề của chính Phần/Chương/Phân chương)
    if (mucTieu === nutId || (loaiNut === 'TEN' && mucTieu === boiCanh.goc)) {
      boQua.add(viTri[0] + ':' + viTri[1]);
      return;
    }
    if (khoNut && !daGiai) {
      const khoaThieu = `${cauId}|${denChuan}`;
      if (!daThemThieu.has(khoaThieu)) {
        daThemThieu.add(khoaThieu);
        khongTonTai.push({
          tu: cauId,
          tuNut: nutId,
          den: denChuan,
          dang,
          trich,
          viTri,
          cau: s.trim(),
          ...(extra && extra.nghiLoiIn ? { nghiLoiIn: true } : {}),
        });
      }
      return;
    }
    const khoaCanh = `${cauId}|${mucTieu}`;
    if (daThemCanh.has(khoaCanh)) return;
    daThemCanh.add(khoaCanh);
    canh.push({
      tu: cauId,
      tuNut: nutId,
      den: mucTieu,
      loai: 'NHAC',
      dang,
      trich,
      viTri,
      ...(extra && extra.nghiLoiIn ? { nghiLoiIn: true } : {}),
    });
  };

  // ── 1a, 1b, 1c. Chú giải (chỉ quét khi có số và cụm "chú giải")
  if (chay1) {
    // ── 1a. "Chú giải 72.14" / "Chú giải 29.01, 29.07, và 29.33" → nhóm 4 số bieu:NNNN
    {
      RE_1A.lastIndex = 0;
      let m;
      while ((m = RE_1A.exec(s)) !== null) {
        const tu = m.index;
        const den = tu + m[0].length;
        if (khoa.biKhoa(tu, den)) continue;
        khoa.khoa(tu, den);
        RE_1A_MA.lastIndex = 0;
        let mm;
        while ((mm = RE_1A_MA.exec(m[1])) !== null) {
          const ma4 = mm[0].replace('.', '');
          ghiNhan(`bieu:${ma4}`, 'nhom', m[0], [tu, den]);
        }
      }
    }

    // ── 1b. "Chú giải Phần 2" / "Chú giải Phần 3 và 4 của Phần này" → phan:<P>:cg:<n>
    {
      RE_1B.lastIndex = 0;
      let m;
      while ((m = RE_1B.exec(s)) !== null) {
        const tu = m.index;
        const den = tu + m[0].length;
        if (khoa.biKhoa(tu, den)) continue;
        let phanMa = boiCanh.phan;
        const mPhan1b = m[2] ? RE_1B_PHAN.exec(m[2]) : null;
        if (mPhan1b) {
          phanMa = chuanPhan(mPhan1b[1].toUpperCase());
        }
        if (!phanMa) continue;
        khoa.khoa(tu, den);
        const dsMuc = phanTichDanhSachMucCg(m[1]);
        for (const muc of dsMuc) {
          ghiNhan(ghepChuGiaiId({ loai: 'PHAN', ma: phanMa }, 'cg', muc), 'chu_giai', m[0], [tu, den]);
        }
      }
    }

    // ── 1c. Chú giải / Chú giải phân nhóm / Chú giải bổ sung đầy đủ (/iu)
    {
      RE_1C.lastIndex = 0;
      let m;
      while ((m = RE_1C.exec(s)) !== null) {
        const tu = m.index;
        const den = tu + m[0].length;
        if (khoa.biKhoa(tu, den)) continue;
        const sauNgay = s.slice(den, den + 12);
        if (RE_CHAM_2SO.test(sauNgay)) continue;
        const kieuCg = m[1]
          ? (RE_1C_BO_SUNG.test(m[1]) ? 'cgbs' : 'cgpn')
          : 'cg';
        const toanCum = m[0];
        let targetScope = null;
        const phanExplicit = RE_1C_PHAN_RO.exec(toanCum);
        const chuongExplicit = RE_1C_CHUONG_RO.exec(toanCum);
        if (phanExplicit) {
          const rawP = RE_TOAN_SO.test(phanExplicit[1]) ? phanExplicit[1] : phanExplicit[1].toUpperCase();
          const p = chuanPhan(rawP, { choPhepSo: true });
          if (p) targetScope = { loai: 'PHAN', ma: p };
        } else if (chuongExplicit) {
          const c = chuanChuong(chuongExplicit[1]);
          if (c) targetScope = { loai: 'CHUONG', ma: c };
        } else if (RE_1C_CHUONG_DO.test(toanCum)) {
          RE_1C_CHUONG_TRUOC.lastIndex = 0;
          const prev = [...s.slice(0, tu).matchAll(RE_1C_CHUONG_TRUOC)];
          if (prev.length) targetScope = { loai: 'CHUONG', ma: chuanChuong(prev[prev.length - 1][1]) };
        } else if (RE_1C_PHAN_DO.test(toanCum)) {
          RE_1C_PHAN_TRUOC.lastIndex = 0;
          const prev = [...s.slice(0, tu).matchAll(RE_1C_PHAN_TRUOC)];
          if (prev.length) targetScope = { loai: 'PHAN', ma: chuanPhan(prev[prev.length - 1][1]) };
        } else if (RE_1C_PHAN_NAY.test(toanCum)) {
          if (boiCanh.phan) targetScope = { loai: 'PHAN', ma: boiCanh.phan };
        } else if (RE_1C_CHUONG_NAY.test(toanCum)) {
          if (boiCanh.chuong) targetScope = { loai: 'CHUONG', ma: boiCanh.chuong };
        } else if (boiCanh.phan && RE_BAT_DAU_PHAN.test(nutId)) {
          targetScope = { loai: 'PHAN', ma: boiCanh.phan };
        } else if (boiCanh.chuong) {
          targetScope = { loai: 'CHUONG', ma: boiCanh.chuong };
        } else if (boiCanh.phan) {
          targetScope = { loai: 'PHAN', ma: boiCanh.phan };
        }
        if (!targetScope || !targetScope.ma) continue;
        khoa.khoa(tu, den);
        const chuoiMucDayDu = m[3] ? `${m[2]} ${m[3]}` : m[2];
        const dsMuc = phanTichDanhSachMucCg(chuoiMucDayDu);
        const mucGhi = m[3] && dsMuc.length > 1 ? dsMuc.slice(1) : dsMuc;
        for (const muc of mucGhi) {
          ghiNhan(ghepChuGiaiId(targetScope, kieuCg, muc), 'chu_giai', toanCum, [tu, den]);
        }
      }
    }
  }

  // ── 2. Quy tắc tổng quát (GIR) 1..6
  if (chay2) {
    RE_2.lastIndex = 0;
    let m;
    while ((m = RE_2.exec(s)) !== null) {
      const tu = m.index;
      const den = tu + m[0].length;
      if (khoa.biKhoa(tu, den)) continue;
      khoa.khoa(tu, den);
      const phan = m[1];
      RE_2_RANGE.lastIndex = 0;
      let rm;
      const daKhoang = new Set();
      while ((rm = RE_2_RANGE.exec(phan)) !== null) {
        const a = Number.parseInt(rm[1], 10);
        const b = Number.parseInt(rm[2], 10);
        if (b >= a) {
          for (let k = a; k <= b; k += 1) {
            ghiNhan(`gir:${k}`, 'quy_tac', m[0], [tu, den]);
            daKhoang.add(k);
          }
        }
      }
      RE_2_ITEM.lastIndex = 0;
      let im;
      let lastRule = null;
      while ((im = RE_2_ITEM.exec(phan)) !== null) {
        if (im[1]) {
          const so = Number.parseInt(im[1], 10);
          lastRule = so;
          if (im[2]) ghiNhan(`gir:${so}:${im[2].toLowerCase()}`, 'quy_tac', m[0], [tu, den]);
          else if (!daKhoang.has(so)) ghiNhan(`gir:${so}`, 'quy_tac', m[0], [tu, den]);
        } else if (im[3] && lastRule) {
          ghiNhan(`gir:${lastRule}:${im[3].toLowerCase()}`, 'quy_tac', m[0], [tu, den]);
        }
      }
    }
  }

  // ── 3. Phân nhóm 6 số & Dòng 8 số
  if (chay3) {
    RE_3_ANC.lastIndex = 0;
    let m;
    while ((m = RE_3_ANC.exec(s)) !== null) {
      const tu = m.index;
      const den = tu + m[0].length;
      if (khoa.biKhoa(tu, den)) continue;
      if (!RE_3_CO_MA_DAY_DU.test(m[1])) continue;
      khoa.khoa(tu, den);
      RE_3_TOKEN.lastIndex = 0;
      const rawTokens = [];
      let prefix4 = null;
      let tm;
      while ((tm = RE_3_TOKEN.exec(m[1])) !== null) {
        const full = tm[1].startsWith('.') && prefix4 ? `${prefix4}${tm[1]}` : tm[1];
        const digits = full.replace(RE_DAU_CHAM_G, '');
        if (RE_DAU_4SO.test(digits)) prefix4 = digits.slice(0, 4);
        rawTokens.push({ raw: tm[1], digits, start: tm.index, end: tm.index + tm[0].length });
      }
      for (let i = 0; i < rawTokens.length; i += 1) {
        const cur = rawTokens[i];
        const nxt = rawTokens[i + 1];
        const giua = nxt ? m[1].slice(cur.end, nxt.start) : '';
        if (nxt && RE_3_KHOANG.test(giua) && cur.digits.length === nxt.digits.length) {
          const dang68 = cur.digits.length === 8 ? 'dong' : 'phan_nhom';
          const set68 = khoNut ? (cur.digits.length === 8 ? khoNut.dongSet : khoNut.pnSet) : null;
          const ds68 = khoNut ? (cur.digits.length === 8 ? khoNut.dongBieu : khoNut.phanNhomBieu) : null;
          if (cur.digits > nxt.digits) {
            nghiLoiIn.push({ tu: cauId, tuNut: nutId, trich: m[0], tuMa: cur.digits, denMa: nxt.digits, lyDo: 'khoang_nguoc' });
            ghiNhan(`bieu:${cur.digits}`, dang68, m[0], [tu, den], { nghiLoiIn: true });
            ghiNhan(`bieu:${nxt.digits}`, dang68, m[0], [tu, den], { nghiLoiIn: true });
          } else if (khoNut) {
            if (!set68.has(cur.digits)) ghiNhan(`bieu:${cur.digits}`, dang68, m[0], [tu, den]);
            if (!set68.has(nxt.digits)) ghiNhan(`bieu:${nxt.digits}`, dang68, m[0], [tu, den]);
            for (const k of moRongKhoang(ds68, cur.digits, nxt.digits)) ghiNhan(`bieu:${k}`, dang68, m[0], [tu, den]);
          } else {
            ghiNhan(`bieu:${cur.digits}`, dang68, m[0], [tu, den]);
            ghiNhan(`bieu:${nxt.digits}`, dang68, m[0], [tu, den]);
          }
          i += 1;
        } else {
          ghiNhan(`bieu:${cur.digits}`, cur.digits.length === 8 ? 'dong' : 'phan_nhom', m[0], [tu, den]);
        }
      }
    }

    // Mã chuẩn DDDD.DD(.DD) đứng riêng (ngoài tiền tố tiêu chuẩn / đơn vị đo)
    RE_3_BARE.lastIndex = 0;
    while ((m = RE_3_BARE.exec(s)) !== null) {
      const tu = m.index;
      const den = tu + m[0].length;
      if (khoa.biKhoa(tu, den)) continue;
      if (TIEN_TO_CHUAN.test(s.slice(Math.max(0, tu - 18), tu))) continue;
      if (HAU_TO_DON_VI.test(s.slice(den, den + 12))) continue;
      const digits = m[1].replace(RE_DAU_CHAM_G, '');
      khoa.khoa(tu, den);
      ghiNhan(`bieu:${digits}`, digits.length === 8 ? 'dong' : 'phan_nhom', m[0], [tu, den]);
    }
  }

  // ── 4. Nhóm 4 số (hỗ trợ cả chú giải xen giữa, "hay"/"and", "từ..đến" giữa dãy, "heading", và khoảng ngược)
  if (chay4Anc || chay4List) {
    const ghiNhanDanhSachNhom = (listStr, { coChuNhom, toanCum, tu, den }) => {
      const masked = listStr.replace(RE_4_NGOAC_G, (x) => ' '.repeat(x.length));
      const tokenRe = coChuNhom ? RE_4_TOKEN_CO_NHOM : RE_4_TOKEN_CHAM;
      tokenRe.lastIndex = 0;
      const rawTokens = [];
      let tm;
      while ((tm = tokenRe.exec(masked)) !== null) {
        if (RE_CHAM_2SO.test(masked.slice(tm.index + tm[0].length, tm.index + tm[0].length + 4))) continue;
        if (!tm[1].includes('.') && HAU_TO_DON_VI.test(masked.slice(tm.index + tm[0].length, tm.index + tm[0].length + 12))) continue;
        const digits = tm[1].replace('.', '');
        rawTokens.push({ digits, start: tm.index, end: tm.index + tm[0].length });
      }
      if (!rawTokens.length) return false;
      for (let i = 0; i < rawTokens.length; i += 1) {
        const cur = rawTokens[i];
        const nxt = rawTokens[i + 1];
        const giua = nxt ? masked.slice(cur.end, nxt.start) : '';
        if (nxt && RE_4_KHOANG.test(giua)) {
          if (cur.digits > nxt.digits) {
            nghiLoiIn.push({ tu: cauId, tuNut: nutId, trich: toanCum, tuMa: cur.digits, denMa: nxt.digits, lyDo: 'khoang_nguoc' });
            ghiNhan(`bieu:${cur.digits}`, 'nhom', toanCum, [tu, den], { nghiLoiIn: true });
            ghiNhan(`bieu:${nxt.digits}`, 'nhom', toanCum, [tu, den], { nghiLoiIn: true });
          } else if (khoNut) {
            if (!khoNut.nhomSet.has(cur.digits)) ghiNhan(`bieu:${cur.digits}`, 'nhom', toanCum, [tu, den]);
            if (!khoNut.nhomSet.has(nxt.digits)) ghiNhan(`bieu:${nxt.digits}`, 'nhom', toanCum, [tu, den]);
            for (const k of moRongKhoang(khoNut.nhomBieu, cur.digits, nxt.digits)) {
              ghiNhan(`bieu:${k}`, 'nhom', toanCum, [tu, den]);
            }
          } else {
            ghiNhan(`bieu:${cur.digits}`, 'nhom', toanCum, [tu, den]);
            ghiNhan(`bieu:${nxt.digits}`, 'nhom', toanCum, [tu, den]);
          }
          i += 1;
        } else {
          ghiNhan(`bieu:${cur.digits}`, 'nhom', toanCum, [tu, den]);
        }
      }
      return true;
    };

    if (chay4Anc) {
      RE_4_ANC.lastIndex = 0;
      let m;
      while ((m = RE_4_ANC.exec(s)) !== null) {
        const tu = m.index;
        const den = tu + m[0].length;
        if (khoa.biKhoa(tu, den)) continue;
        if (RE_4_SAU_CHAM_2SO.test(s.slice(den, den + 5))) continue;
        const coChuNhom = RE_4_CO_CHU_NHOM.test(m[0]);
        if (!coChuNhom && !RE_4_CO_NN_NN.test(m[1])) continue;
        if (!ghiNhanDanhSachNhom(m[1], { coChuNhom, toanCum: m[0], tu, den })) continue;
        khoa.khoa(tu, den);
      }
    }

    // Dãy >=2 mã NN.NN nối tiếp nhau không có từ "nhóm" phía trước (vd: "32.08 đến 32.10,32.12 hoặc 32.13", "29.07, và 29.33.", tiêu đề SEN "39.02 39.03 39.04")
    if (chay4List) {
      RE_4_LIST.lastIndex = 0;
      let m;
      while ((m = RE_4_LIST.exec(s)) !== null) {
        const tu = m.index;
        const den = tu + m[0].length;
        if (khoa.biKhoa(tu, den)) continue;
        if (TIEN_TO_CHUAN.test(s.slice(Math.max(0, tu - 18), tu))) continue;
        // Nếu chỉ nối bằng gạch ngang trần ("13.23 – 94.64" trong bảng vật lý), ít nhất một đầu mút phải là nhóm có thật
        if (RE_4_GACH_TRAN.test(m[1]) && khoNut) {
          RE_4_MA_NN_NN.lastIndex = 0;
          const ms = [...m[1].matchAll(RE_4_MA_NN_NN)].map((x) => x[0].replace('.', ''));
          if (!ms.some((d) => khoNut.nhomSet.has(d))) continue;
        }
        khoa.khoa(tu, den);
        ghiNhanDanhSachNhom(m[1], { coChuNhom: false, toanCum: m[0], tu, den });
      }
    }
  }

  // ── 5. Phân Chương
  if (chay5) {
    RE_5.lastIndex = 0;
    let m;
    while ((m = RE_5.exec(s)) !== null) {
      const tu = m.index;
      const den = tu + m[0].length;
      if (khoa.biKhoa(tu, den)) continue;
      let ch = boiCanh.chuong;
      const mCh5 = m[2] ? RE_5_CHUONG.exec(m[2]) : null;
      if (mCh5) {
        ch = chuanChuong(mCh5[1]);
      } else {
        const truoc = s.slice(Math.max(0, tu - 30), tu);
        const pcM = RE_5_CHUONG_TRUOC.exec(truoc);
        if (pcM) ch = chuanChuong(pcM[1]);
      }
      if (!ch) continue;
      khoa.khoa(tu, den);
      const pcTokens = [];
      RE_5_LM.lastIndex = 0;
      let lm;
      while ((lm = RE_5_LM.exec(m[1])) !== null) {
        if (LA_MA_CHUAN.has(lm[0])) pcTokens.push({ ma: lm[0], start: lm.index, end: lm.index + lm[0].length });
      }
      for (let i = 0; i < pcTokens.length; i += 1) {
        const cur = pcTokens[i];
        const nxt = pcTokens[i + 1];
        const giua = nxt ? m[1].slice(cur.end, nxt.start) : '';
        if (nxt && RE_5_KHOANG.test(giua)) {
          const s1 = PHAN_SANG_SO[cur.ma];
          const s2 = PHAN_SANG_SO[nxt.ma];
          if (s1 && s2 && s2 >= s1) {
            for (let k = s1; k <= s2; k += 1) {
              ghiNhan(`chuong:${ch}:pc:${SO_SANG_PHAN[String(k)]}`, 'phan_chuong', m[0], [tu, den]);
            }
          }
          i += 1;
        } else {
          ghiNhan(`chuong:${ch}:pc:${cur.ma}`, 'phan_chuong', m[0], [tu, den]);
        }
      }
    }
  }

  // ── 6. Chương (2 chữ số, xử lý khoảng qua Chương 77 dự phòng)
  if (chay6) {
    RE_6.lastIndex = 0;
    let m;
    while ((m = RE_6.exec(s)) !== null) {
      const tu = m.index;
      const den = tu + m[0].length;
      if (khoa.biKhoa(tu, den)) continue;
      khoa.khoa(tu, den);
      RE_6_TOK.lastIndex = 0;
      const tokens = [];
      let tm;
      while ((tm = RE_6_TOK.exec(m[1])) !== null) {
        const so = Number.parseInt(tm[0], 10);
        if (so >= 1 && so <= 99) tokens.push({ so, ch: chuanChuong(so), start: tm.index, end: tm.index + tm[0].length });
      }
      for (let i = 0; i < tokens.length; i += 1) {
        const cur = tokens[i];
        const nxt = tokens[i + 1];
        const giua = nxt ? m[1].slice(cur.end, nxt.start) : '';
        if (nxt && RE_6_KHOANG.test(giua)) {
          if (nxt.so < cur.so) {
            nghiLoiIn.push({ tu: cauId, tuNut: nutId, trich: m[0], tuMa: cur.ch, denMa: nxt.ch, lyDo: 'khoang_nguoc' });
            ghiNhan(`chuong:${cur.ch}`, 'chuong', m[0], [tu, den], { nghiLoiIn: true });
            ghiNhan(`chuong:${nxt.ch}`, 'chuong', m[0], [tu, den], { nghiLoiIn: true });
          } else {
            for (let k = cur.so; k <= nxt.so; k += 1) {
              const ch = chuanChuong(k);
              // Chương 77 để dự phòng (không có nút trong chuong.jsonl/bieu.jsonl): bỏ qua nếu nằm giữa khoảng
              if (k === 77 && k > cur.so && k < nxt.so) continue;
              ghiNhan(`chuong:${ch}`, 'chuong', m[0], [tu, den]);
            }
          }
          i += 1;
        } else {
          ghiNhan(`chuong:${cur.ch}`, 'chuong', m[0], [tu, den]);
        }
      }
    }
  }

  // ── 7. Phần I..XXI (từ khóa không phân biệt hoa thường, chữ La Mã PHẢI IN HOA [IVX]+)
  if (chay7) {
    RE_7.lastIndex = 0;
    let m;
    while ((m = RE_7.exec(s)) !== null) {
      const tu = m.index;
      const den = tu + m[0].length;
      if (khoa.biKhoa(tu, den)) continue;
      if (TRUOC_LA_TU_VUNG.test(s.slice(Math.max(0, tu - 1), tu)) && tu > 0) continue;
      if (SAU_LA_TU_VUNG.test(s.slice(den, den + 1))) continue;
      khoa.khoa(tu, den);
      RE_7_LM.lastIndex = 0;
      const tokens = [];
      let tm;
      while ((tm = RE_7_LM.exec(m[1])) !== null) {
        if (LA_MA_CHUAN.has(tm[0])) {
          tokens.push({ ma: tm[0], so: PHAN_SANG_SO[tm[0]], start: tm.index, end: tm.index + tm[0].length });
        }
      }
      for (let i = 0; i < tokens.length; i += 1) {
        const cur = tokens[i];
        const nxt = tokens[i + 1];
        const giua = nxt ? m[1].slice(cur.end, nxt.start) : '';
        if (nxt && RE_7_KHOANG.test(giua) && nxt.so >= cur.so) {
          for (let k = cur.so; k <= nxt.so; k += 1) {
            ghiNhan(`phan:${SO_SANG_PHAN[String(k)]}`, 'phan', m[0], [tu, den]);
          }
          i += 1;
        } else {
          ghiNhan(`phan:${cur.ma}`, 'phan', m[0], [tu, den]);
        }
      }
    }
  }

  return { canh, khongTonTai, nghiLoiIn, vungDaKhoa: khoa.danhSach() };
}

/**
 * Dựng đồ thị dẫn chiếu hai chiều (ra & vao) trên tập nút (và câu M-31 nếu có).
 */
function dungDoThiDanChieu({ nut = [], cau = null, khoNut = null, tachTheoCau = true } = {}) {
  const chiMuc = khoNut || taoKhoNut(nut);
  const loaiTheoNut = new Map(nut.map((n) => [n.id, n.loai]));
  const vanBanTheoNut = new Map(nut.map((n) => [n.id, n.nguyenVan || '']));

  const canh = [];
  const khongTonTai = [];
  const nghiLoiIn = [];
  const ra = new Map();
  const raTheoCau = new Map();
  const vao = new Map();
  const vungTheoCau = new Map();

  const themVaoMap = (map, k, v) => {
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  };

  if (Array.isArray(cau) && cau.length > 0) {
    for (const c of cau) {
      const pos = c.id.lastIndexOf('#');
      const nutId = pos > 0 ? c.id.slice(0, pos) : c.id;
      const nv = vanBanTheoNut.get(nutId);
      if (typeof nv !== 'string') continue;
      const text = nv.slice(c.tu, c.den);
      const r = rutDanChieuCau(text, { id: c.id, nutId, loaiNut: loaiTheoNut.get(nutId), khoNut: chiMuc });
      vungTheoCau.set(c.id, { nutId, text, vungDaKhoa: r.vungDaKhoa });
      for (const e of r.canh) {
        canh.push(e);
        themVaoMap(ra, e.tuNut, e);
        themVaoMap(raTheoCau, e.tu, e);
        themVaoMap(vao, e.den, e);
      }
      for (const t of r.khongTonTai) khongTonTai.push(t);
      for (const g of r.nghiLoiIn) nghiLoiIn.push(g);
    }
  } else {
    for (const n of nut) {
      const nv = n.nguyenVan || '';
      const doan = (!tachTheoCau || n.loai === 'TEN') ? [[0, nv.length]] : tachCauCoBan(nv);
      doan.forEach(([tu, den], idx) => {
        const cId = `${n.id}#${idx + 1}`;
        const text = nv.slice(tu, den);
        const r = rutDanChieuCau(text, { id: cId, nutId: n.id, loaiNut: n.loai, khoNut: chiMuc });
        vungTheoCau.set(cId, { nutId: n.id, text, vungDaKhoa: r.vungDaKhoa });
        for (const e of r.canh) {
          canh.push(e);
          themVaoMap(ra, e.tuNut, e);
          themVaoMap(raTheoCau, e.tu, e);
          themVaoMap(vao, e.den, e);
        }
        for (const t of r.khongTonTai) khongTonTai.push(t);
        for (const g of r.nghiLoiIn) nghiLoiIn.push(g);
      });
    }
  }

  let tongRa = 0;
  for (const ds of ra.values()) tongRa += ds.length;
  let tongVao = 0;
  for (const ds of vao.values()) tongVao += ds.length;

  const theoDang = {};
  for (const e of canh) theoDang[e.dang] = (theoDang[e.dang] || 0) + 1;

  return {
    canh,
    khongTonTai,
    nghiLoiIn,
    ra,
    vao,
    vungTheoCau,
    khoNut: chiMuc,
    canhRa(id) {
      if (ra.has(id)) return ra.get(id);
      return raTheoCau.get(id) || [];
    },
    canhVao(den) {
      return vao.get(den) || [];
    },
    thongKe: {
      soNut: nut.length,
      soCanh: canh.length,
      tongRa,
      tongVao,
      khopHaiChieu: tongRa === canh.length && tongVao === canh.length,
      soKhongTonTai: khongTonTai.length,
      soNghiLoiIn: nghiLoiIn.length,
      theoDang,
    },
  };
}

/** Đọc các kho *.jsonl trong thư mục (và tuỳ chọn `.nhom` của data/chu-giai-heading.json). */
function docKhoLuatGoc(thuMuc, { nhomTam = null, coCau = false, caTienLe = false } = {}) { // tiền lệ không phải luật: mặc định không vào đồ thị dẫn chiếu
  const tep = fs.readdirSync(thuMuc).filter((f) => f.endsWith('.jsonl')).sort();
  const nut = [];
  const cau = [];
  for (const f of tep) {
    const raw = fs.readFileSync(path.join(thuMuc, f), 'utf8').split('\n');
    for (const line of raw) {
      if (!line.trim()) continue;
      const n = JSON.parse(line);
      if (typeof n.id !== 'string' || typeof n.nguyenVan !== 'string') continue;
      if (caTienLe || n.lop !== 'TIEN_LE') nut.push(n);
    }
  }
  const coNhomJsonl = tep.includes('nhom.jsonl');
  if (!coNhomJsonl && nhomTam && fs.existsSync(nhomTam)) {
    const cgh = JSON.parse(fs.readFileSync(nhomTam, 'utf8'));
    for (const [ma, obj] of Object.entries(cgh)) {
      if (/^\d{4}$/.test(ma) && obj && typeof obj.nhom === 'string' && obj.nhom.trim()) {
        nut.push({
          id: `nhom:${ma}:ct:1`,
          loai: 'CHU_GIAI_CHI_TIET',
          lop: 'HUONG_DAN',
          cha: `bieu:${ma}`,
          so: '1',
          nguyenVan: obj.nhom,
        });
      }
    }
  }
  if (coCau) {
    const cauDir = path.join(thuMuc, 'cau');
    if (fs.existsSync(cauDir)) {
      for (const f of fs.readdirSync(cauDir).filter((x) => x.endsWith('.jsonl')).sort()) {
        for (const line of fs.readFileSync(path.join(cauDir, f), 'utf8').split('\n')) {
          if (!line.trim()) continue;
          const c = JSON.parse(line);
          if (caTienLe || !c.id.startsWith('tb:')) cau.push(c);
        }
      }
    }
  }
  return { nut, cau, khoNut: taoKhoNut(nut), coNhomJsonl };
}

module.exports = {
  BANG_PHAN_CHUONG,
  PHAN_SANG_SO,
  SO_SANG_PHAN,
  CHUONG_SANG_PHAN,
  suyBoiCanhNut,
  taoKhoNut,
  tachCauCoBan,
  rutDanChieuCau,
  dungDoThiDanChieu,
  docKhoLuatGoc,
};
