/**
 * lib/loc-dung-som-hoi.js — Kiểm soát nhánh dừng sớm hỏi ở vòng 1 (`earlyExitHoiTuR1`) theo #3222 (B0 + B1).
 *
 * Công tắc `HS_CHE_DO_EARLY_EXIT_HOI` (mặc định TẮT = `'mac-dinh'`, khớp SHA-256 origin/main):
 *   - `tat`: (B0) tắt riêng bước `earlyExitHoiTuR1` trên đường khách (giữ HS_GON_DAU_RA, earlyExitChotTuConflict và maDuKien).
 *   - `tach-ung-vien`: (B1) chỉ cho dừng sớm vòng 1 khi:
 *       (1) r1.hypotheses có từ 2 nhóm 4 số hoặc phân nhóm 6 số hợp lệ khác nhau trong biểu thuế;
 *       (2) unknown thuộc loại trường khai (model, hãng, kích thước, xuất xứ, màu sắc...) KHÔNG được kích hoạt dừng sớm
 *           (chỉ mở lại cho câu ngưỡng/đóng gói khi chạm đúng ngưỡng số hoặc cặp phanBiet thật);
 *       (3) vị ngữ của unknown (sau khi tách chủ ngữ / tên sản phẩm đã biết) thật sự tách tiêu chí phân biệt giữa
 *           các ứng viên (cụm/cặp từ có dấu, ngưỡng số, hoặc loaiTru gán đúng nhóm đích / cặp phanBiet hai chiều).
 *   - Khác / trống / off / 0 / false: `'mac-dinh'` — hành vi giữ nguyên như origin/main.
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

/** Chuẩn hoá giữ nguyên dấu tiếng Việt (tránh nhập nhầm "động" vs "đồng" vs "tủ đông" vs "tự động"). */
function chuanCoDau(s) {
  let out = String(s == null ? '' : s).normalize('NFC').toLowerCase();
  for (const [re, rep] of DOI_THANH_DIEU_CU) out = out.replace(re, rep);
  return out;
}

const TU_DON_VI_TRAN = new Set([
  'mm', 'cm', 'dm', 'km', 'kg', 'mg', 'tan', 'tấn', 'kw', 'mw', 'kv', 'mv', 'ma', 'hz', 'khz', 'mhz',
  'bar', 'mpa', 'kpa', 'psi', 'lit', 'lít', 'ml',
]);

const TU_DUNG_CO_DAU = new Set([
  'và', 'hoặc', 'của', 'cho', 'có', 'không', 'loại', 'khác', 'dùng', 'bằng', 'từ', 'trên', 'dưới',
  'các', 'những', 'đã', 'hay', 'thế', 'này', 'với', 'trong', 'ngoài', 'được', 'là', 'thuộc',
  'kể', 'cả', 'trừ', 'đến', 'qua', 'tới', 'trở', 'lên', 'xuống', 'chưa', 'một', 'hai', 'theo',
  'như', 'tại', 'để', 'khi', 'mà', 'ra', 'vào', 'nhóm', 'phân', 'chương', 'mục', 'chi', 'tiết',
  'nếu', 'thì', 'do', 'bởi', 'về', 'số', 'lúc', 'việc', 'sự', 'bị', 'phải', 'cần', 'nào', 'gì',
  'ấy', 'đó', 'đây', 'kia', 'xem', 'tương', 'tự', 'chung', 'riêng', 'mới', 'vì', 'nên', 'cũng',
  'chỉ', 'đều', 'hơn', 'kém', 'nhiều', 'ít', 'bao', 'nhiêu', 'sử', 'dụng', 'chủ', 'yếu', 'phù',
  'hợp', 'trực', 'tiếp', 'liên', 'quan', 'đối', 'gồm', 'làm', 'tạo', 'chế', 'hoạt', 'động',
  'máy', 'bộ', 'thiết', 'bị', 'sản', 'phẩm', 'hàng', 'hóa', 'vật', 'đồ', 'phần', 'phụ',
  'tùng', 'cụm', 'hệ', 'thống', 'chất', 'liệu', 'vật', 'tư', 'dụng', 'chức', 'năng', 'nguyên',
  'lý', 'thông', 'kỹ', 'thuật', 'đặc', 'điểm', 'tình', 'trạng', 'cấu', 'hình', 'dạng', 'thành',
  'chính', 'xác', 'định', 'kiểm', 'tra', 'kèm', 'tích', 'chuyên', 'chạy', 'mục', 'đích',
  'ứng', 'cụ', 'thể', 'móc', 'áp', 'suất', 'vận', 'hành', 'lưu', 'lượng', 'trọng', 'cấp',
  'mức', 'tiêu', 'thụ', 'cuộn', 'giá', 'trị', 'tối', 'đa', 'thiểu', 'thường', 'thực', 'hiện',
  'nhận', 'biết', 'bản', 'chế', 'phương', 'pháp', 'gắn', 'nào', 'nhưng', 'vẫn', 'nêu', 'lắp',
  'other', 'of', 'or', 'and', 'the', 'for', 'with', 'not', 'than', 'in', 'to', 'is', 'are', 'used',
]);

const RE_CUM_THONG_SO_CHUNG = /(?<![\p{L}\d])(?:điện\s+áp(?:\s+(?:định\s+mức|làm\s+việc|hoạt\s+động|cấp|sử\s+dụng))?|công\s+suất(?:\s+(?:định\s+mức|hoạt\s+động|tiêu\s+thụ))?|áp\s+suất(?:\s+(?:vận\s+hành|làm\s+việc))?|lưu\s+lượng|trọng\s+lượng|khối\s+lượng|ứng\s+dụng|cụ\s+thể|hiệu\s+suất|độ\s+bền|tuổi\s+thọ)(?![\p{L}\d])/giu;

const RE_GHEP_TU_THUAT_NGU = [
  [/\bhàn\s+thau\b/giu, 'hàn_thau'],
  [/\bđồng\s+thau\b/giu, 'đồng_thau'],
  [/\bđồng\s+đỏ\b/giu, 'đồng_đỏ'],
];

function tachChuoiTuCoDau(s) {
  let cleaned = chuanCoDau(s).replace(RE_CUM_THONG_SO_CHUNG, ' ');
  for (const [re, rep] of RE_GHEP_TU_THUAT_NGU) cleaned = cleaned.replace(re, rep);
  const ra = [];
  for (const w of cleaned.split(/[^\p{L}\p{N}_]+/gu)) {
    if (w.length < 2 || TU_DUNG_CO_DAU.has(w) || TU_DON_VI_TRAN.has(w) || /^\d+$/.test(w)) continue;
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
const RE_SO_DON_VI = /(\d+(?:[.,]\d+)?)\s*(kW|MW|mW|W|kV|MV|mV|V|mA|A|kHz|MHz|Hz|MPa|kPa|bar|psi|kg|mg|g|tấn|tan|lít|lit|ml|mm|cm|m|l)(?![\p{L}\d])/gu;
const TRUC_CAU_HOI_DON_VI = [
  ['w', /(?<![\p{L}\d])(?:công\s*suất|watt|kw)(?![\p{L}\d])/iu],
  ['v', /(?<![\p{L}\d])(?:điện\s*áp|hiệu\s*điện\s*thế|volt|voltage)(?![\p{L}\d])/iu],
  ['a', /(?<![\p{L}\d])(?:dòng\s*điện|cường\s*độ\s*dòng|ampe|ampere)(?![\p{L}\d])/iu],
  ['bar', /(?<![\p{L}\d])(?:áp\s*suất|áp\s*lực)(?![\p{L}\d])/iu],
  ['lit', /(?<![\p{L}\d])(?:dung\s*tích|thể\s*tích)(?![\p{L}\d])/iu],
  ['hz', /(?<![\p{L}\d])(?:tần\s*số)(?![\p{L}\d])/iu],
  ['mm', /(?<![\p{L}\d])(?:đường\s*kính|độ\s*dày|bề\s*dày|chiều\s*(?:dài|rộng|cao))(?![\p{L}\d])/iu],
  ['kg', /(?<![\p{L}\d])(?:khối\s*lượng|trọng\s*lượng)(?![\p{L}\d])/iu],
];
const RE_SO_SANH_NGUONG = /(?<![\p{L}\d])(?:nhỏ\s+hơn|lớn\s+hơn|không\s+quá|vượt\s+quá|trên\s+hay\s+dưới|dưới\s+hay\s+trên)(?![\p{L}\d])/iu;

function trichSoDonVi(s) {
  const exact = new Set();
  const truc = new Set();
  const txt = String(s == null ? '' : s).normalize('NFC');
  for (const m of txt.matchAll(RE_SO_DON_VI)) {
    const rawNum = m[1].replace(',', '.');
    const num = Number(rawNum);
    const dvOrig = m[2];
    const dv = dvOrig.toLowerCase();
    const axis = CHUAN_DON_VI[dv] || dv;
    if (!Number.isFinite(num)) continue;
    let val = num;
    if (dv === 'kw') val = num * 1000;
    else if (dvOrig === 'MW') val = num * 1000000;
    else if (dvOrig === 'mW') val = num / 1000;
    else if (dv === 'kv') val = num * 1000;
    else if (dvOrig === 'MV') val = num * 1000000;
    else if (dvOrig === 'mV') val = num / 1000;
    else if (dv === 'ma' || dv === 'mg' || dv === 'ml') val = num / 1000;
    else if (dv === 'g') val = num / 1000;
    else if (dv === 'khz') val = num * 1000;
    else if (dv === 'mhz') val = num * 1000000;
    else if (dv === 'tấn' || dv === 'tan') val = num * 1000;
    else if (dv === 'mpa') val = num * 10;
    else if (dv === 'kpa') val = num / 100;
    else if (dv === 'psi') val = num * 0.0689476;
    else if (dv === 'cm') val = num * 10;
    else if (dv === 'm') val = num * 1000;
    exact.add(`${Number(val.toFixed(4))}${axis}`);
    truc.add(axis);
  }
  return { exact, truc };
}

// #3222 B1: trường hành chính thuần túy (KHÔNG bao giờ được dừng sớm).
const RE_TRUONG_KHAI_TUYET_DOI = /(?<![\p{L}\d])(?:model|mã\s*(?:hàng|sản\s*phẩm|hiệu|linh\s*kiện|thiết\s*bị|model|sku|part)|ký\s*(?:mã\s*)?hiệu|part\s*number|serial(?:\s*number)?|nhà\s*sản\s*xuất|nhãn\s*hiệu|thương\s*hiệu|hãng\s*(?:sản\s*xuất)?|brand|manufacturer|xuất\s*xứ|nước\s*sản\s*xuất|country\s*of\s*origin|c\/o|màu\s*(?:sắc|xanh|đỏ|vàng|trắng|đen|nâu|tím|xám|bạc|hồng|cam|gì|nào)|catalogue|catalog|hình\s*ảnh\s*(?:sản\s*phẩm|tem|nhãn)|tên\s*thương\s*mại|số\s*lượng\s*(?:đặt|nhập|cái|chiếc)|chuẩn\s*(?:chống\s*nước|bảo\s*vệ)\s*ip\d+)(?![\p{L}\d])/iu;

// Trường vật lý biên (kích thước, đường kính, đóng gói...): mặc định xem là trường khai, trừ phi câu hỏi nêu chính ngưỡng số hoặc cụm phân biệt cặp biểu thuế thật.
const RE_TRUONG_KHAI_BIEN = /(?<![\p{L}\d])(?:kích\s*thước|kích\s*cỡ|dài\s*[x×]\s*rộng|chiều\s*(?:dài|rộng|cao)|bề\s*dày|độ\s*dày|đường\s*kính|dimensions?|sizes?|quy\s*cách\s*đóng\s*gói|hình\s*thức\s*đóng\s*gói|đóng\s*gói|bao\s*bì|trọng\s*lượng\s*tịnh)(?![\p{L}\d])/iu;

function laUnknownTruongKhai(uText) {
  const txt = chuanCoDau(uText);
  return RE_TRUONG_KHAI_TUYET_DOI.test(txt) || RE_TRUONG_KHAI_BIEN.test(txt);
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

const boNgoacTru = (s) => String(s || '').replace(/\(\s*trừ[^)]*\)/giu, ' ');
const boMenhDeTru = (s) => String(s || '').replace(/[,;]\s*trừ\s+[^.;]+/giu, '');

function trichMenhDeChinhNhom(notePhanBiet, h4) {
  const s = String(notePhanBiet || '');
  const m = new RegExp(`\\b${h4}\\b\\s*(?:là|:|gồm|bao\\s*gồm)\\s*([^.]*)`, 'iu').exec(s);
  return m ? m[1] : '';
}

function gomVanBanPn6(pn6, h4, { taxData, idx, hsTree, soTay, gomDong8 = true }) {
  const parts = [];
  try {
    const node = hsTree?.nodeOf?.(pn6);
    if (node?.tenVi) parts.push(boNgoacTru(node.tenVi));
    let cur = hsTree?.chaTang?.(pn6);
    for (let i = 0; cur && cur !== h4 && i < 4; i += 1) {
      const cn = hsTree?.nodeOf?.(cur);
      if (cn?.tenVi) parts.push(boNgoacTru(cn.tenVi));
      cur = hsTree?.chaTang?.(cur);
    }
  } catch { /* bỏ qua lỗi cây */ }
  const ma8List = idx.ma8TheoPn6.get(pn6) || [];
  if (gomDong8 || ma8List.length === 1) {
    for (const hs8 of ma8List) {
      const dong = taxData?.[hs8];
      if (dong?.vn) parts.push(boNgoacTru(dong.vn));
    }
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

function themCumVaTu(text, pbCumPair, pbTuPair) {
  const tokens = tachChuoiTuCoDau(text);
  for (const w of tokens) pbTuPair.add(w);
  for (const c2 of trichCum2(tokens)) pbCumPair.add(c2);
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
  // Tách 2 luồng sạch:
  //  (1) `loaiTru` từ sổ tay nhóm nguồn gán đúng sang thùng nhóm ĐÍCH (`sangNhom`) để tên chủ ngữ chung hai bên tự triệt tiêu khi so đối xứng;
  //  (2) `phanBiet[].hoi` hai chiều (như 3003 <-> 3004 đóng gói liều lượng/bán lẻ) vào `pbCumPair` (chỉ vị ngữ sau dấu động từ).
  const pbCumPair = new Set();
  const pbTuPair = new Set();
  const themTheoH4Dich = new Map();
  const ghiDich = (h4Dich, text) => {
    if (!h4Dich || !text) return;
    if (!themTheoH4Dich.has(h4Dich)) themTheoH4Dich.set(h4Dich, []);
    themTheoH4Dich.get(h4Dich).push(text);
  };

  if (!cungH4) {
    for (const h4Nguon of h4UngVien) {
      const st = docSoTay(h4Nguon);
      if (!st) continue;
      for (const lt of Array.isArray(st.loaiTru) ? st.loaiTru : []) {
        const sang = nz(lt?.sangNhom).slice(0, 4);
        if (sang && sang !== h4Nguon && h4UngVien.has(sang) && lt?.dieuKien) {
          ghiDich(sang, boNgoacTru(lt.dieuKien));
        }
      }
      for (const pb of Array.isArray(st.phanBiet) ? st.phanBiet : []) {
        const co = String(pb?.neuCo || '').split('|').map((x) => nz(x).slice(0, 4));
        const khong = String(pb?.neuKhong || '').split('|').map((x) => nz(x).slice(0, 4));
        if ([...co, ...khong].some((h) => h && h !== h4Nguon && h4UngVien.has(h)) && pb?.hoi) {
          themCumVaTu(trichViNguText(boNgoacTru(pb.hoi)), pbCumPair, pbTuPair);
        }
      }
    }
  }

  const tapText = ungVien.map((u) => {
    const st = docSoTay(u.h4);
    if (cungH4 && u.h6) {
      return gomVanBanPn6(u.h6, u.h4, { taxData, idx, hsTree, soTay: st, gomDong8: false });
    }
    const parts = [];
    try {
      const n4 = hsTree?.nodeOf?.(u.h4);
      if (n4?.tenVi) parts.push(boNgoacTru(n4.tenVi));
    } catch { /* bỏ qua */ }
    try {
      const note = headingNotes?.(u.h4);
      const chinh = trichMenhDeChinhNhom(note?.phanBiet, u.h4);
      if (chinh) parts.push(chinh);
    } catch { /* bỏ qua */ }
    if (st?.phamVi?.text) parts.push(boMenhDeTru(boNgoacTru(st.phamVi.text)));
    if (u.h6) {
      parts.push(gomVanBanPn6(u.h6, u.h4, { taxData, idx, hsTree, soTay: st, gomDong8: false }));
    } else {
      for (const pn of idx.pn6CuaH4.get(u.h4) || []) {
        const node = hsTree?.nodeOf?.(pn);
        if (node?.tenVi) parts.push(boNgoacTru(node.tenVi));
      }
    }
    if (themTheoH4Dich.has(u.h4)) parts.push(...themTheoH4Dich.get(u.h4));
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
  const pbTu = new Set(pbTuPair);
  for (const [w, set] of demTu) if (set.size >= 1 && set.size < n) pbTu.add(w);
  const pbCum2 = new Set(pbCumPair);
  for (const [c2, set] of demCum2) if (set.size >= 1 && set.size < n) pbCum2.add(c2);
  const pbSo = new Set();
  for (const [s, set] of demSo) {
    if (set.size >= 1 && set.size < n) {
      pbSo.add(s);
      const axisMatch = /([a-z]+)$/.exec(s);
      if (axisMatch) trucCoNguong.add(axisMatch[1]);
    }
  }
  return { pbTu, pbCum2, pbCumPair, pbSo, trucCoNguong };
}

// Tách bỏ chủ ngữ đứng đầu câu trước từ nối vị ngữ (để "Cảm biến quang có IP67?", "Van điều khiển có màu xanh?", "Bép hàn bằng đồng đỏ hay đồng thau?"
// không tự lấy lại chính tên sản phẩm ở đầu câu làm bằng chứng tách ứng viên).
const RE_CHU_NGU_VI_NGU = /^\s*(?:[\p{L}\p{N}-]+(?:\s+[\p{L}\p{N}-]+){0,4})\s+(?=(?:là|có|dùng|sử\s+dụng|hoạt\s+động|thuộc|chế\s+tạo|được\s+(?:gắn|lắp|đóng\s+gói|chế\s+tạo|làm)|đã\s+(?:gắn|lắp|được\s+đóng\s+gói|đóng\s+gói)|bằng)\b)(.+)$/iu;
function trichViNguText(uText) {
  const s = chuanCoDau(uText);
  // Nếu mở đầu đã là từ nối ("Là thiết bị...", "Có dùng cho...", "Đã gắn...") thì giữ nguyên toàn câu.
  if (/^\s*(?:là|có|dùng|đã|được|đây|thuộc|hàng\s+hóa|sản\s+phẩm|thiết\s+bị|chất\s+liệu|công\s+suất|điện\s+áp|đường\s+kính|kích\s+thước)\b/iu.test(s)) {
    return s;
  }
  const m = RE_CHU_NGU_VI_NGU.exec(s);
  return m ? m[1] : s;
}

function laUnknownTachUngVien(uText, phanBiet, sanPhamTokens = new Set()) {
  const txt = chuanCoDau(uText);
  if (RE_TRUONG_KHAI_TUYET_DOI.test(txt)) return { giu: false, laTruongKhai: true, dauVet: '' };
  const laBien = RE_TRUONG_KHAI_BIEN.test(txt);

  const { exact, truc } = trichSoDonVi(uText);
  for (const s of exact) {
    if (phanBiet.pbSo.has(s)) return { giu: true, laTruongKhai: false, dauVet: `nguong:${s}` };
  }

  const viNgu = trichViNguText(uText);
  const tokensAll = tachChuoiTuCoDau(viNgu);
  const tokens = sanPhamTokens.size ? tokensAll.filter((w) => !sanPhamTokens.has(w)) : tokensAll;
  const cum2 = trichCum2(tokens);
  const hitPair = cum2.filter((c) => phanBiet.pbCumPair.has(c));
  if (hitPair.length >= 1) return { giu: true, laTruongKhai: false, dauVet: `cap:${hitPair[0]}` };

  // Trường vật lý biên (kích thước/đường kính/đóng gói...): nếu không mang đúng ngưỡng số hay cặp phanBiet -> loại là trường khai.
  if (laBien) return { giu: false, laTruongKhai: true, dauVet: '' };

  if (RE_SO_SANH_NGUONG.test(uText)) {
    for (const axis of truc) {
      if (phanBiet.trucCoNguong.has(axis)) return { giu: true, laTruongKhai: false, dauVet: `soSanh:${axis}` };
    }
    for (const [axis, re] of TRUC_CAU_HOI_DON_VI) {
      if (phanBiet.trucCoNguong.has(axis) && re.test(uText)) return { giu: true, laTruongKhai: false, dauVet: `soSanhTruc:${axis}` };
    }
  }

  const hitCum2 = cum2.filter((c) => phanBiet.pbCum2.has(c));
  if (hitCum2.length >= 1) return { giu: true, laTruongKhai: false, dauVet: `cum:${hitCum2[0]}` };

  const hitTu = [...new Set(tokens)].filter((w) => phanBiet.pbTu.has(w));
  if (hitTu.length >= 2) return { giu: true, laTruongKhai: false, dauVet: `tu:${hitTu.slice(0, 3).join(',')}` };
  return { giu: false, laTruongKhai: false, dauVet: '' };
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

  const phanBiet = xayDungPhanBiet(ungVien, {
    taxData: data, idx, hsTree: tree, headingNotes: notesFn, loadSoTay: soTayFn,
  });

  const sanPhamTokens = new Set([
    ...tachChuoiTuCoDau(r1?.product?.nameVi),
    ...tachChuoiTuCoDau(r1?.product?.nameEn),
  ]);

  const unknownsGiu = [];
  const dauVet = [];
  let soTruongKhai = 0;
  for (const u of unknownsRaw) {
    const kq = laUnknownTachUngVien(u.text, phanBiet, sanPhamTokens);
    if (kq.laTruongKhai) soTruongKhai += 1;
    if (kq.giu) {
      unknownsGiu.push(u.raw);
      dauVet.push(kq.dauVet);
    }
  }

  if (!unknownsGiu.length) {
    return {
      duocDungSom: false,
      lyDo: soTruongKhai === unknownsRaw.length ? 'TOAN_UNKNOWN_TRUONG_KHAI' : 'UNKNOWN_KHONG_TACH_UNG_VIEN',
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
