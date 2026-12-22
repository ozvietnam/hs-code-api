/**
 * lib/loc-dung-som-hoi.js — Kiểm soát nhánh dừng sớm hỏi ở vòng 1 (`earlyExitHoiTuR1`) theo #3222 (B0 + B1).
 *
 * Công tắc `HS_CHE_DO_EARLY_EXIT_HOI` (mặc định TẮT = `'mac-dinh'`, khớp SHA-256 origin/main):
 *   - `tat`: (B0) tắt riêng bước `earlyExitHoiTuR1` trên đường khách (giữ HS_GON_DAU_RA, earlyExitChotTuConflict và maDuKien).
 *   - `tach-ung-vien`: (B1) chỉ cho dừng sớm vòng 1 khi:
 *       (1) r1.hypotheses có từ 2 nhóm 4 số hoặc phân nhóm 6 số hợp lệ khác nhau trong biểu thuế;
 *       (2) unknown thuộc loại trường khai (model, hãng, kích thước, xuất xứ...) KHÔNG bao giờ được kích hoạt dừng sớm;
 *       (3) còn ít nhất 1 unknown thật sự tách tiêu chí phân biệt giữa các ứng viên (đối chiếu đối xứng biểu thuế, chú giải, sổ tay).
 *   - Khác / trống: `'mac-dinh'` — hành vi giữ nguyên như origin/main.
 */
'use strict';

const nz = (s) => String(s || '').replace(/\D/g, '');
const chiMucCache = new WeakMap();

const CHE_DO_TAT = new Set(['tat', 'tat-dung-som', 'b0']);
const CHE_DO_TACH = new Set(['tach-ung-vien', 'tach', 'co-dieu-kien', 'b1', 'on', '1', 'true']);

/** Đọc chế độ từ biến môi trường tại thời điểm gọi. Mặc định `'mac-dinh'`. */
function cheDoEarlyExitHoi() {
  const gt = String(process.env.HS_CHE_DO_EARLY_EXIT_HOI ?? '').trim().toLowerCase();
  if (CHE_DO_TAT.has(gt)) return 'tat';
  if (CHE_DO_TACH.has(gt)) return 'tach-ung-vien';
  return 'mac-dinh';
}

const DOI_THANH_DIEU_CU = [
  [/hoà/gu, 'hòa'], [/hoả/gu, 'hỏa'], [/hoã/gu, 'hõa'], [/hoạ/gu, 'họa'], [/hoá/gu, 'hóa'],
  [/thuỷ/gu, 'thủy'], [/thuỳ/gu, 'thùy'], [/thuý/gu, 'thúy'], [/thuỹ/gu, 'thũy'], [/thuỵ/gu, 'thụy'],
  [/toà/gu, 'tòa'], [/loà/gu, 'lòa'], [/loạ/gu, 'lọa'], [/khoá/gu, 'khóa'],
];

/** Chuẩn hoá giữ nguyên dấu tiếng Việt (tránh nhập nhầm "động" vs "đồng" vs "dòng"). */
function chuanCoDau(s) {
  let out = String(s == null ? '' : s).normalize('NFC').toLowerCase();
  for (const [re, rep] of DOI_THANH_DIEU_CU) out = out.replace(re, rep);
  return out;
}

const TU_DUNG_CO_DAU = new Set([
  'và', 'hoặc', 'của', 'cho', 'có', 'không', 'loại', 'khác', 'dùng', 'bằng', 'từ', 'trên', 'dưới',
  'các', 'những', 'đã', 'hay', 'thế', 'này', 'với', 'trong', 'ngoài', 'được', 'là', 'thuộc',
  'kể', 'cả', 'trừ', 'đến', 'qua', 'tới', 'trở', 'lên', 'xuống', 'chưa', 'một', 'hai', 'theo',
  'như', 'tại', 'để', 'khi', 'mà', 'ra', 'vào', 'nhóm', 'phân', 'chương', 'mục', 'chi', 'tiết',
  'nếu', 'thì', 'do', 'bởi', 'về', 'số', 'lúc', 'việc', 'sự', 'bị', 'phải', 'cần', 'nào', 'gì',
  'ấy', 'đó', 'đây', 'kia', 'xem', 'tương', 'tự', 'chung', 'riêng', 'mới', 'vì', 'nên', 'cũng',
  'chỉ', 'đều', 'hơn', 'kém', 'nhiều', 'ít', 'bao', 'nhiêu', 'sử', 'dụng', 'chủ', 'yếu', 'phù',
  'hợp', 'trực', 'tiếp', 'liên', 'quan', 'đối', 'gồm', 'làm', 'tạo', 'chế', 'hoạt', 'động',
  'máy', 'bộ', 'thiết', 'bị', 'sản', 'phẩm', 'hàng', 'hóa', 'vật', 'đồ', 'phần', 'linh', 'kiện',
  'phụ', 'tùng', 'cụm', 'hệ', 'thống', 'chất', 'liệu', 'vật', 'tư', 'công', 'dụng', 'chức',
  'năng', 'nguyên', 'lý', 'thông', 'kỹ', 'thuật', 'đặc', 'điểm', 'tình', 'trạng', 'cấu', 'hình',
  'dạng', 'thành', 'chính', 'xác', 'định', 'kiểm', 'tra', 'kèm', 'tích', 'chuyên', 'chạy',
  'other', 'of', 'or', 'and', 'the', 'for', 'with', 'not', 'than', 'in', 'to', 'is', 'are', 'used',
]);

function tachChuoiTuCoDau(s) {
  const ra = [];
  for (const w of chuanCoDau(s).split(/[^\p{L}\p{N}]+/gu)) {
    if (w.length < 2 || TU_DUNG_CO_DAU.has(w) || /^\d+$/.test(w)) continue;
    ra.push(w);
  }
  return ra;
}

function trichCum2(tokens) {
  const ds = [];
  for (let i = 0; i + 1 < tokens.length; i += 1) {
    ds.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return ds;
}

const CHUAN_DON_VI = { w: 'w', kw: 'w', mw: 'w', v: 'v', kv: 'v', mv: 'v', a: 'a', ma: 'a', hz: 'hz', khz: 'hz', mhz: 'hz', bar: 'bar', mpa: 'bar', kpa: 'bar', psi: 'bar', kg: 'kg', g: 'kg', mg: 'kg', tấn: 'kg', tan: 'kg', l: 'lit', lít: 'lit', lit: 'lit', ml: 'lit', mm: 'mm', cm: 'mm', m: 'mm' };
const RE_SO_DON_VI = /(\d+(?:[.,]\d+)?)\s*(kw|mw|w|kv|mv|v|ma|a|khz|mhz|hz|mpa|kpa|bar|psi|kg|mg|g|tấn|tan|lít|lit|ml|mm|cm|m|l)(?![\p{L}\d])/giu;
const TRUC_CAU_HOI_DON_VI = [
  ['w', /(?<![\p{L}\d])(?:công\s*suất|watt|kw)(?![\p{L}\d])/iu],
  ['v', /(?<![\p{L}\d])(?:điện\s*áp|hiệu\s*điện\s*thế|volt|voltage)(?![\p{L}\d])/iu],
  ['a', /(?<![\p{L}\d])(?:dòng\s*điện|cường\s*độ\s*dòng|ampe|ampere)(?![\p{L}\d])/iu],
  ['bar', /(?<![\p{L}\d])(?:áp\s*suất|áp\s*lực)(?![\p{L}\d])/iu],
  ['lit', /(?<![\p{L}\d])(?:dung\s*tích|thể\s*tích)(?![\p{L}\d])/iu],
  ['hz', /(?<![\p{L}\d])(?:tần\s*số)(?![\p{L}\d])/iu],
];

function trichSoDonVi(s) {
  const exact = new Set();
  const truc = new Set();
  const txt = chuanCoDau(s);
  for (const m of txt.matchAll(RE_SO_DON_VI)) {
    const rawNum = m[1].replace(',', '.');
    const num = Number(rawNum);
    const dv = m[2].toLowerCase();
    const axis = CHUAN_DON_VI[dv] || dv;
    if (!Number.isFinite(num)) continue;
    let val = num;
    if (dv === 'kw') val = num * 1000;
    else if (dv === 'mw') val = num / 1000;
    else if (dv === 'kv') val = num * 1000;
    else if (dv === 'mv') val = num / 1000;
    else if (dv === 'ma' || dv === 'mg' || dv === 'ml') val = num / 1000;
    else if (dv === 'khz') val = num * 1000;
    else if (dv === 'mhz') val = num * 1000000;
    else if (dv === 'tấn' || dv === 'tan') val = num * 1000;
    else if (dv === 'mpa') val = num * 10;
    else if (dv === 'kpa') val = num / 100;
    else if (dv === 'cm') val = num * 10;
    else if (dv === 'm') val = num * 1000;
    exact.add(`${Number(val.toFixed(4))}${axis}`);
    truc.add(axis);
  }
  return { exact, truc };
}

// #3222 B1: Unknown thuộc loại trường khai (model, hãng, kích thước, xuất xứ...) KHÔNG bao giờ được làm dừng sớm.
const RE_TRUONG_KHAI = /(?<![\p{L}\d])(?:model|mã\s*(?:hàng|sản\s*phẩm|hiệu|linh\s*kiện|thiết\s*bị|model|sku|part)|ký\s*(?:mã\s*)?hiệu|part\s*number|serial(?:\s*number)?|nhà\s*sản\s*xuất|nhãn\s*hiệu|thương\s*hiệu|hãng\s*(?:sản\s*xuất)?|brand|manufacturer|xuất\s*xứ|nước\s*sản\s*xuất|country\s*of\s*origin|c\/o|kích\s*thước|kích\s*cỡ|dài\s*[x×]\s*rộng|chiều\s*(?:dài|rộng|cao)|bề\s*dày|độ\s*dày|đường\s*kính|dimensions?|sizes?|màu\s*sắc|quy\s*cách\s*đóng\s*gói|hình\s*thức\s*đóng\s*gói|đóng\s*gói|bao\s*bì|catalogue|catalog|hình\s*ảnh\s*(?:sản\s*phẩm|tem|nhãn)|tên\s*thương\s*mại|số\s*lượng\s*(?:đặt|nhập|cái|chiếc)|trọng\s*lượng\s*tịnh)(?![\p{L}\d])/iu;

function laUnknownTruongKhai(uText) {
  return RE_TRUONG_KHAI.test(chuanCoDau(uText));
}

function layChiMucBieu(taxData) {
  if (!taxData || typeof taxData !== 'object') {
    return { h4: new Set(), h6: new Set(), pn6CuaH4: new Map(), ma8TheoPn6: new Map() };
  }
  const hit = chiMucCache.get(taxData);
  if (hit) return hit;
  const h4Set = new Set();
  const h6Set = new Set();
  const pn6CuaH4 = new Map();
  const ma8TheoPn6 = new Map();
  for (const k of Object.keys(taxData)) {
    const code = nz(k);
    if (code.length < 6) continue;
    const h4 = code.slice(0, 4);
    const h6 = code.slice(0, 6);
    h4Set.add(h4);
    h6Set.add(h6);
    if (!pn6CuaH4.has(h4)) pn6CuaH4.set(h4, new Set());
    pn6CuaH4.get(h4).add(h6);
    if (code.length === 8) {
      if (!ma8TheoPn6.has(h6)) ma8TheoPn6.set(h6, []);
      ma8TheoPn6.get(h6).push(code);
    }
  }
  const built = { h4: h4Set, h6: h6Set, pn6CuaH4, ma8TheoPn6 };
  chiMucCache.set(taxData, built);
  return built;
}

/** Rút danh sách ứng viên nhóm 4 số / phân nhóm 6 số phân biệt hợp lệ từ r1.hypotheses. */
function rutUngVien(r1, taxData) {
  const idx = layChiMucBieu(taxData);
  const ds = Array.isArray(r1?.hypotheses) ? r1.hypotheses : [];
  const raw = [];
  for (const h of ds) {
    const h6 = nz(h?.subheading6).slice(0, 6);
    const h4 = nz(h?.heading4).slice(0, 4);
    if (h6.length === 6 && idx.h6.has(h6)) {
      raw.push({ key: h6, h4: h6.slice(0, 4), h6, cap: 6 });
    } else if (h4.length === 4 && idx.h4.has(h4)) {
      const pnSet = idx.pn6CuaH4.get(h4);
      if (pnSet && pnSet.size === 1) {
        const duyNhat = [...pnSet][0];
        raw.push({ key: duyNhat, h4, h6: duyNhat, cap: 6 });
      } else {
        raw.push({ key: h4, h4, h6: '', cap: 4 });
      }
    }
  }
  const h4CoCap6 = new Set(raw.filter((x) => x.cap === 6).map((x) => x.h4));
  const seen = new Set();
  const ra = [];
  for (const item of raw) {
    if (item.cap === 4 && h4CoCap6.has(item.h4)) continue;
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    ra.push(item);
  }
  return { ungVien: ra, idx };
}

function gomVanBanPn6(pn6, h4, { taxData, idx, hsTree, soTay }) {
  const parts = [];
  try {
    const node = hsTree?.nodeOf?.(pn6);
    if (node?.tenVi) parts.push(node.tenVi);
    let cur = hsTree?.chaTang?.(pn6);
    for (let i = 0; cur && cur !== h4 && i < 4; i += 1) {
      const cn = hsTree?.nodeOf?.(cur);
      if (cn?.tenVi) parts.push(cn.tenVi);
      cur = hsTree?.chaTang?.(cur);
    }
  } catch { /* bỏ qua lỗi cây */ }
  for (const hs8 of idx.ma8TheoPn6.get(pn6) || []) {
    const dong = taxData?.[hs8];
    if (dong?.vn) parts.push(dong.vn);
  }
  if (soTay && Array.isArray(soTay.tieuChi6)) {
    for (const tc of soTay.tieuChi6) {
      if (nz(tc?.hs6).slice(0, 6) !== pn6) continue;
      if (tc.dieuKien) parts.push(tc.dieuKien);
      if (Array.isArray(tc.tuKhoa)) parts.push(...tc.tuKhoa);
      if (Array.isArray(tc.value)) parts.push(...tc.value.map(String));
      else if (tc.value) parts.push(String(tc.value));
    }
  }
  return parts.join(' . ');
}

function xayDungPhanBiet(ungVien, { taxData, idx, hsTree, headingNotes, loadSoTay }) {
  const n = ungVien.length;
  const cungH4 = ungVien.every((u) => u.h4 === ungVien[0].h4);
  const cacheSoTay = new Map();
  const docSoTay = (h4) => {
    if (!loadSoTay || !h4) return null;
    if (!cacheSoTay.has(h4)) {
      try { cacheSoTay.set(h4, loadSoTay(h4) || null); } catch { cacheSoTay.set(h4, null); }
    }
    return cacheSoTay.get(h4);
  };
  const h4UngVien = new Set(ungVien.map((u) => u.h4));
  const tapText = ungVien.map((u) => {
    const st = docSoTay(u.h4);
    if (cungH4 && u.h6) return gomVanBanPn6(u.h6, u.h4, { taxData, idx, hsTree, soTay: st });
    const parts = [];
    try {
      const n4 = hsTree?.nodeOf?.(u.h4);
      if (n4?.tenVi) parts.push(n4.tenVi);
    } catch { /* bỏ qua */ }
    try {
      const note = headingNotes?.(u.h4);
      if (note) parts.push(note.nhom, note.baoGom, note.khongBaoGom, note.loaiTru);
    } catch { /* bỏ qua */ }
    if (u.h6) {
      parts.push(gomVanBanPn6(u.h6, u.h4, { taxData, idx, hsTree, soTay: st }));
    } else {
      for (const pn of idx.pn6CuaH4.get(u.h4) || []) {
        const node = hsTree?.nodeOf?.(pn);
        if (node?.tenVi) parts.push(node.tenVi);
      }
    }
    if (st) {
      for (const pb of Array.isArray(st.phanBiet) ? st.phanBiet : []) {
        const co = String(pb?.neuCo || '').split('|').map((x) => nz(x).slice(0, 4));
        const khong = String(pb?.neuKhong || '').split('|').map((x) => nz(x).slice(0, 4));
        if ([...co, ...khong].some((h) => h && h !== u.h4 && h4UngVien.has(h))) {
          if (pb?.hoi) parts.push(pb.hoi);
        }
      }
      for (const lt of Array.isArray(st.loaiTru) ? st.loaiTru : []) {
        const sang = nz(lt?.sangNhom).slice(0, 4);
        if (sang && sang !== u.h4 && h4UngVien.has(sang) && lt?.dieuKien) parts.push(lt.dieuKien);
      }
    }
    return parts.filter(Boolean).join(' . ');
  });

  const demTu = new Map();
  const demCum2 = new Map();
  const demSo = new Map();
  const trucCoNguong = new Set();
  for (let i = 0; i < n; i += 1) {
    const tokens = tachChuoiTuCoDau(tapText[i]);
    for (const w of new Set(tokens)) {
      if (!demTu.has(w)) demTu.set(w, new Set());
      demTu.get(w).add(i);
    }
    for (const c2 of new Set(trichCum2(tokens))) {
      if (!demCum2.has(c2)) demCum2.set(c2, new Set());
      demCum2.get(c2).add(i);
    }
    const { exact } = trichSoDonVi(tapText[i]);
    for (const s of exact) {
      if (!demSo.has(s)) demSo.set(s, new Set());
      demSo.get(s).add(i);
    }
  }
  const pbTu = new Set();
  for (const [w, set] of demTu) if (set.size >= 1 && set.size < n) pbTu.add(w);
  const pbCum2 = new Set();
  for (const [c2, set] of demCum2) if (set.size >= 1 && set.size < n) pbCum2.add(c2);
  const pbSo = new Set();
  for (const [s, set] of demSo) {
    if (set.size >= 1 && set.size < n) {
      pbSo.add(s);
      const axisMatch = /([a-z]+)$/.exec(s);
      if (axisMatch) trucCoNguong.add(axisMatch[1]);
    }
  }
  return { pbTu, pbCum2, pbSo, trucCoNguong };
}

const RE_LUA_CHON = /(?<![\p{L}\d])(?:hay|hoặc|có\s+phải|không\b|\?)/iu;

function laUnknownTachUngVien(uText, phanBiet) {
  const tokens = tachChuoiTuCoDau(uText);
  const cum2 = trichCum2(tokens);
  const hitCum2 = cum2.filter((c) => phanBiet.pbCum2.has(c));
  if (hitCum2.length >= 1) return { giu: true, dauVet: `cum:${hitCum2[0]}` };

  const { exact, truc } = trichSoDonVi(uText);
  for (const s of exact) {
    if (phanBiet.pbSo.has(s)) return { giu: true, dauVet: `nguong:${s}` };
  }
  for (const axis of truc) {
    if (phanBiet.trucCoNguong.has(axis)) return { giu: true, dauVet: `donVi:${axis}` };
  }
  for (const [axis, re] of TRUC_CAU_HOI_DON_VI) {
    if (phanBiet.trucCoNguong.has(axis) && re.test(uText)) return { giu: true, dauVet: `truc:${axis}` };
  }

  const hitTu = [...new Set(tokens)].filter((w) => phanBiet.pbTu.has(w));
  if (hitTu.length >= 2) return { giu: true, dauVet: `tu:${hitTu.slice(0, 3).join(',')}` };
  if (hitTu.length === 1 && hitTu[0].length >= 4 && RE_LUA_CHON.test(uText)) {
    return { giu: true, dauVet: `tu1:${hitTu[0]}` };
  }
  return { giu: false, dauVet: '' };
}

/**
 * Đánh giá điều kiện B1 trên kết quả vòng 1 (`r1`):
 * Trả về `{ duocDungSom, lyDo, unknownsGiu, ungVien, chiTiet }`.
 */
function locDungSomHoi({ r1, taxData, headingNotes, loadSoTay, hsTree } = {}) {
  const unknownsRaw = (Array.isArray(r1?.verify?.unknowns) ? r1.verify.unknowns : [])
    .map((u) => ({
      raw: u,
      text: (u && typeof u === 'object' ? String(u.fact || u.question || '') : String(u || '')).trim(),
    }))
    .filter((x) => x.text.length > 0);
  if (!unknownsRaw.length) {
    return { duocDungSom: false, lyDo: 'KHONG_CO_UNKNOWN', unknownsGiu: [], ungVien: [] };
  }

  const data = taxData || require('./data.js').taxData;
  const tree = hsTree || require('./hs-tree.js');
  const notesFn = headingNotes || require('./classify.js').headingNotes;
  const soTayFn = loadSoTay || require('./so-tay-gates.js').loadSoTay;

  const { ungVien, idx } = rutUngVien(r1, data);
  if (ungVien.length < 2) {
    return {
      duocDungSom: false,
      lyDo: 'KHONG_DU_2_UNG_VIEN',
      unknownsGiu: [],
      ungVien: ungVien.map((u) => u.key),
    };
  }

  const khongTruongKhai = unknownsRaw.filter((u) => !laUnknownTruongKhai(u.text));
  if (!khongTruongKhai.length) {
    return {
      duocDungSom: false,
      lyDo: 'TOAN_UNKNOWN_TRUONG_KHAI',
      unknownsGiu: [],
      ungVien: ungVien.map((u) => u.key),
    };
  }

  const phanBiet = xayDungPhanBiet(ungVien, {
    taxData: data, idx, hsTree: tree, headingNotes: notesFn, loadSoTay: soTayFn,
  });

  const unknownsGiu = [];
  const dauVet = [];
  for (const u of khongTruongKhai) {
    const kq = laUnknownTachUngVien(u.text, phanBiet);
    if (kq.giu) {
      unknownsGiu.push(u.raw);
      dauVet.push(kq.dauVet);
    }
  }

  if (!unknownsGiu.length) {
    return {
      duocDungSom: false,
      lyDo: 'UNKNOWN_KHONG_TACH_UNG_VIEN',
      unknownsGiu: [],
      ungVien: ungVien.map((u) => u.key),
    };
  }

  return {
    duocDungSom: true,
    lyDo: 'DU_DIEU_KIEN_TACH_UNG_VIEN',
    unknownsGiu,
    ungVien: ungVien.map((u) => u.key),
    chiTiet: dauVet,
  };
}

module.exports = {
  cheDoEarlyExitHoi,
  laUnknownTruongKhai,
  rutUngVien,
  locDungSomHoi,
};
