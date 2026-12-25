// ECUS/VNACCS "Mô tả hàng hóa" giới hạn 200 ký tự (tính cả dấu cách).
// Quy ước khai báo: xuất xứ + tình trạng luôn nằm CUỐI mô tả — không bao giờ bị cắt.
const ECUS_MAX_LENGTH = 200;

const SEP = '; ';

// #2776 V9: giá trị phủ nhận nhãn hiệu — không ghép "nhãn hiệu Không hiệu" vào câu khai ECUS.
// Giữ nguyên OEM/ODM (#725 yêu cầu "nhãn hiệu OEM" vẫn được ghép khi người khai ghi OEM).
const KHONG_CO_HIEU_RE = /^(?:n\/a|none|no ?brand|non ?brand|nobrand|unbranded|không|khong|ko|chưa có|không có|không nhãn|không nhãn hiệu|không thương hiệu|không hiệu|khong hieu|khong nhan hieu)$/iu;

function laKhongCoHieu(v) {
  return KHONG_CO_HIEU_RE.test(String(v || '').replace(/\s+/g, ' ').trim());
}

const CHAPTER_SPEC_BO_QUA = new Set([
  'application', 'congDung', 'purpose',
  'material', 'composition', 'thanhPhanCauTao',
  'modelNumber', 'model',
  'brand', 'nhanHieu',
  'origin', 'xuatXu',
  'condition', 'tinhTrang',
  'productName', 'tenHang',
  'quyCach',
]);
const CHAPTER_SPEC_RONG_RE = /^(?:không rõ|khong ro|chưa rõ|chua ro|chưa rõ thông tin|chua ro thong tin|chưa xác định|chua xac dinh|không xác định|khong xac dinh|chưa có thông tin|chua co thong tin|chưa có|chua co|không có|khong co|n\/a|none|null|undefined|tbd|unknown|-|--|\?)$/iu;

function laThongSoRongNghia(sp) {
  const s = String(sp || '').replace(/\s+/g, ' ').trim();
  if (!s) return true;
  if (CHAPTER_SPEC_RONG_RE.test(s)) return true;
  const idx = s.indexOf(':');
  if (idx !== -1) {
    const val = s.slice(idx + 1).trim();
    if (!val || CHAPTER_SPEC_RONG_RE.test(val) || laKhongCoHieu(val)) return true;
  }
  return false;
}

function buildHeadParts(declaration) {
  const parts = [];
  if (declaration.tenHang) parts.push({ key: 'tenHang', text: declaration.tenHang });
  if (declaration.nhanHieu && String(declaration.nhanHieu).trim() && !laKhongCoHieu(declaration.nhanHieu)) {
    const hieu = String(declaration.nhanHieu).trim();
    parts.push({ key: 'nhanHieu', text: `nhãn hiệu ${hieu}`, giaTri: hieu });
  }
  if (declaration.model) parts.push({ key: 'model', text: `model ${declaration.model}`, giaTri: declaration.model });
  if (declaration.thanhPhanCauTao) {
    parts.push({ key: 'thanhPhanCauTao', text: `thành phần: ${declaration.thanhPhanCauTao}`, giaTri: declaration.thanhPhanCauTao });
  }
  const rawSpecs = Array.isArray(declaration.thongSoKyThuat)
    ? declaration.thongSoKyThuat.filter((sp) => sp && !laThongSoRongNghia(sp))
    : [];
  const csSpecs = rutThongSoTuChapterSpecific(declaration, rawSpecs);
  const specs = [...rawSpecs, ...csSpecs];
  if (specs.length) {
    parts.push({ key: 'thongSoKyThuat', specs });
  }
  if (declaration.congDung) parts.push({ key: 'congDung', text: `công dụng: ${declaration.congDung}`, giaTri: declaration.congDung });
  if (declaration.quyCach) parts.push({ key: 'quyCach', text: `quy cách: ${declaration.quyCach}`, giaTri: declaration.quyCach });
  return parts;
}

function buildTailParts(declaration) {
  const parts = [];
  if (declaration.xuatXu?.nameVi) parts.push(`xuất xứ ${declaration.xuatXu.nameVi}`);
  if (declaration.tinhTrang) parts.push(declaration.tinhTrang);
  return parts;
}

function partText(p) {
  if (p.specs) return `thông số: ${p.specs.join('; ')}`;
  return p.text;
}

function joinAll(headParts, tailParts) {
  const texts = [...headParts.map(partText), ...tailParts];
  return texts.join(SEP).replace(/\s+/g, ' ').trim();
}

// Thứ tự hy sinh khi vượt 200 ký tự — phần phụ trước, phần định danh sau.
// tenHang + xuất xứ + tình trạng không bao giờ bị drop (tenHang chỉ bị cắt ngắn khi bất khả khóng).
const DROP_ORDER = ['quyCach', 'congDung', 'thongSoKyThuat', 'thanhPhanCauTao', 'model', 'nhanHieu'];
// #324: nhóm máy móc (84/85 — template machineryGeneric bắt buộc power/voltage): thông số là chứng từ
// phân loại, KHÔNG bị hy sinh trước phụ đề. Đưa thông số xuống cuối thứ tự cắt + ưu tiên giữ dòng có số+đơn vị.
const DROP_ORDER_KEEP_SPECS = ['quyCach', 'congDung', 'thanhPhanCauTao', 'model', 'nhanHieu', 'thongSoKyThuat'];
// Đường dự phòng của /api/describe (LLM lỗi, #725 nhóm C): thứ tự GIỮ = tên hàng > model/mã > thông số phân biệt mã >
// chất liệu/công dụng (xuất xứ + tình trạng luôn ở cuối, không bao giờ cắt) → thứ tự BỎ ngược lại.
// #725 lỗi 41: nhãn hiệu bỏ SAU công dụng/thành phần (trước đây ở đường dự phòng nó bị bỏ ngay sau quy cách, trước cả công dụng —
// mất nhãn hiệu mà giữ phần phụ lặp ý). Model + thông số phân biệt mã vẫn được giữ trên nhãn hiệu (#725 lỗi 31).
const DROP_ORDER_DU_PHONG = ['quyCach', 'congDung', 'thanhPhanCauTao', 'nhanHieu', 'thongSoKyThuat', 'model'];
// #725 lỗi 44: thêm mA/kA/kV/VA/VAC/VDC và nhãn "công suất/điện áp/dòng điện" — trước đây "100mA" không được coi là thông số
// phân biệt mã (8536.50.9x tách theo dòng điện) nên bị bỏ trước.
const SPEC_CO_BAT_BUOC_RE = /\d\s*(?:k?w|mw|hp|k?va|k?v|v(?:ac|dc)|[mk]?a)\b|công suất|điện áp|dòng điện|đường kính trong|đường kính ngoài|\bdn\s*\d+\b|\bphi\s*\d+|\bkích thước\b|\b\d+(?:[.,]\d+)?\s*[x×*]\s*\d+(?:[.,]\d+)?(?:\s*[x×*]\s*\d+(?:[.,]\d+)?)?\s*(?:mm|cm|m|inch)\b/iu;
const SPEC_DINH_DANH_RE = /^(?:nsx|nhà sản xuất|ren|cỡ ren|tiêu chuẩn ren)\s*:/iu;
// Thông số phân biệt mã nằm trong chữ tự do (tên hàng): "dòng điện 100mA", "điện áp 1000V", "công suất 0,75 kW", "24VDC".
const THONG_SO_TRONG_CHU_RE = /(?:(?:dòng điện|điện áp|công suất)(?:\s+(?:định mức|danh định|tối đa|đầu vào|đầu ra|vào|ra))?\s*:?\s*)?\d+(?:[.,]\d+)?\s*(?:k?w|mw|hp|k?va|k?v|v(?:ac|dc)|[mk]?a)\b/giu;
/** Thông số phân biệt mã (công suất/điện áp/dòng điện có số + đơn vị) trong một đoạn chữ. */
function thongSoUuTienTrong(text) {
  return [...new Set((String(text || '').match(THONG_SO_TRONG_CHU_RE) || []).map((x) => x.replace(/\s+/g, ' ').trim()))];
}
function xepSpecsUuTien(specs) {
  // Dòng mang số+đơn vị phân dòng (công suất/điện áp/dòng/kích thước/đường kính trong) → xếp ĐẦU;
  // dòng định danh có nhãn (NSX, cỡ ren) xếp tiếp; mô tả phụ nằm cuối để pop() bỏ trước (#725 lỗi 31, #2956, #2957).
  const coSo = []; const dinhDanh = []; const khongSo = [];
  for (const sp of specs) {
    if (SPEC_CO_BAT_BUOC_RE.test(sp)) coSo.push(sp);
    else if (SPEC_DINH_DANH_RE.test(sp)) dinhDanh.push(sp);
    else khongSo.push(sp);
  }
  return [...coSo, ...dinhDanh, ...khongSo];
}

// Tên hàng sau khi cắt (bất khả kháng) phải còn ít nhất ngần này ký tự thì mới nhường chỗ cho nhãn hiệu/model.
const TEN_TOI_THIEU = 80;
const DUOI_LUNG_LUNG_RE = /\s+(?:và|hoặc|hay|cho|dùng|của|với|để|bằng|loại|có|trong|từ|các)$/iu;
/**
 * Cắt tên hàng ≤ budget (bất khả kháng): ưu tiên ranh giới cụm (", " / "; "), rồi ranh giới từ; bỏ đuôi lửng ("… dùng cho"),
 * bỏ ngoặc mở chưa đóng — không bao giờ để mảnh từ cụt hay "(ví dụ, cầu dao, rơ" (#725 lỗi 2/44).
 */
function catTen(ten, budget) {
  const t = String(ten || '').replace(/\s+/g, ' ').trim();
  if (t.length <= budget) return t;
  const dau = t.slice(0, budget + 1);
  const cum = Math.max(dau.lastIndexOf(', '), dau.lastIndexOf('; '));
  let r;
  if (cum > budget * 0.5) r = dau.slice(0, cum);
  else {
    const tu = dau.lastIndexOf(' ');
    r = tu > budget * 0.5 ? dau.slice(0, tu) : t.slice(0, budget);
  }
  for (let i = 0; i < 4; i += 1) {
    const mo = r.lastIndexOf('(');
    if (mo > r.lastIndexOf(')')) r = r.slice(0, mo);
    r = r.replace(/[;,:(\s-]+$/, '').replace(DUOI_LUNG_LUNG_RE, '');
  }
  return r.trim();
}

// Tiền tố động từ thừa khi đặt ngay sau nhãn "công dụng: " (#3358): "công dụng: Dùng để giữ nhiệt..." → "công dụng: giữ nhiệt...".
// Hỗ trợ cả bản có dấu và không dấu ("Dung de "); KHÔNG bỏ "Dùng cho " trước danh từ ("Dùng cho hệ thống...").
const TIEN_TO_CONG_DUNG_RE = /^(?:(?:được|duoc)\s+)?(?:(?:sử|su)\s+(?:dụng|dung)|(?:dùng|dung))\s+(?:(?:để|de)|cho\s+(?:việc|viec))\s+/iu;
// Bỏ dấu tiếng Việt cục bộ (giữ describe-compose thuần, không phụ thuộc module ngoài).
const boDau = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
// Phủ định / loại trừ / giới hạn phạm vi ở BẤT KỲ vế nào của công dụng (#3358):
// so trên bản đã bỏ dấu cho các từ không đồng âm; với "chưa / trừ / cấm / ngoài", phân biệt dấu để không ăn nhầm "chứa", "chữa", "cầm tay", "cắm trại", "lưu trữ", "dã ngoại", "hồng ngoại".
const PHU_DINH_CHUNG_RE = /(?<![\p{L}\p{N}])(?:khong|ngoai\s+tru|mien|tranh|chong\s+chi\s+dinh|chi\s+khi|not|non|without|except|excluding)(?![\p{L}\p{N}])/iu;
const PHU_DINH_CO_DAU_RE = /(?<![\p{L}\p{N}])(?:chưa|trừ|cấm|ngoài)(?![\p{L}\p{N}])/iu;
const PHU_DINH_KHONG_DAU_RE = /(?<![\p{L}\p{N}])(?:chua|(?<!(?:luu|du|tich|hinh|cu)\s+)tru|cam(?!\s+(?:tay|bien|trai|dien|ung|giac|nhiet)(?![\p{L}\p{N}]))|(?<!(?:da|hong|tu|nuoc)\s+)ngoai(?!\s+(?:vi|that|khoa|quan|hinh|nhap|ngu|thuong|te)(?![\p{L}\p{N}])))(?![\p{L}\p{N}])/iu;
const CONG_DUNG_TOI_THIEU = 8;

/** Công dụng có từ/cụm phủ định hoặc giới hạn phạm vi ở bất kỳ vế nào (cả có dấu, không dấu lẫn NFD) → không cắt vế nào, không xóa khối công dụng. */
function coPhuDinhCongDung(s) {
  const goc = String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!goc) return false;
  return PHU_DINH_CHUNG_RE.test(boDau(goc))
    || PHU_DINH_CO_DAU_RE.test(goc)
    || PHU_DINH_KHONG_DAU_RE.test(goc.toLowerCase());
}

/** Bỏ tiền tố động từ thừa ("Dùng để ", "Dung de ", "Sử dụng để ", "Dùng cho việc ") ngay sau nhãn "công dụng: "; không mất ý. */
function boTienToCongDung(giaTri) {
  const goc = String(giaTri || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!goc) return goc;
  const bo = goc.replace(TIEN_TO_CONG_DUNG_RE, '').trim();
  return bo.length >= CONG_DUNG_TOI_THIEU ? bo : goc;
}

/** Tách chuỗi thành các vế kèm vị trí `[start, end)` trong chuỗi gốc để giữ nguyên dấu `, ` / `; ` ban đầu (tôn trọng ngoặc & dấu phẩy thập phân). */
function tachVeCoViTri(text) {
  const s = String(text || '');
  const ve = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[') {
      depth += 1;
    } else if ((ch === ')' || ch === ']') && depth > 0) {
      depth -= 1;
    } else if (depth === 0 && (ch === ',' || ch === ';')) {
      if (ch === ',' && i > 0 && i + 1 < s.length && /\d/.test(s[i - 1]) && /\d/.test(s[i + 1])) {
        continue;
      }
      const raw = s.slice(start, i);
      const trimmed = raw.trim();
      if (trimmed) {
        const lead = raw.indexOf(trimmed);
        ve.push({ text: trimmed, start: start + lead, end: start + lead + trimmed.length });
      }
      start = i + 1;
    }
  }
  const tailRaw = s.slice(start);
  const tail = tailRaw.trim();
  if (tail) {
    const lead = tailRaw.indexOf(tail);
    ve.push({ text: tail, start: start + lead, end: start + lead + tail.length });
  }
  return ve;
}

/**
 * Rút gọn phần giá trị của khối "công dụng: <giaTri>" cho vừa `budget` ký tự (chỉ tính phần giá trị, không gồm nhãn).
 * Tuyệt đối KHÔNG cắt giữa cụm/từ (#3358):
 * B1: bỏ tiền tố động từ thừa ("Dùng để ", "Dung de ", "Sử dụng để ", "Dùng cho việc ") → không mất ý khách (`phanBiCat = []`).
 * B2: nếu `coPhuDinhCongDung(goc)` là true → KHÔNG cắt bất kỳ vế nào (trả null).
 * B3: tách theo dấu phẩy/chấm phẩy (`tachVeCoViTri`, giữ nguyên dấu phẩy gốc khi cắt) và bỏ vế cuối từ phải sang trái.
 * Trả `{ text, phanBiCat }` khi còn vế trọn vừa `budget` và dài ≥ `CONG_DUNG_TOI_THIEU`, hoặc `null` để giữ câu cũ.
 */
function rutGonCongDung(giaTri, budget) {
  const goc = String(giaTri || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!goc || budget < CONG_DUNG_TOI_THIEU) return null;
  if (goc.length <= budget) return { text: goc, phanBiCat: [] };
  const nen = boTienToCongDung(goc);
  if (nen.length <= budget && nen.length >= CONG_DUNG_TOI_THIEU) {
    return { text: nen, phanBiCat: [] };
  }
  if (coPhuDinhCongDung(goc)) return null;
  const ve = tachVeCoViTri(nen);
  if (ve.length < 2) return null;
  const giu = [...ve];
  const phanBiCat = [];
  while (giu.length > 1 && nen.slice(0, giu[giu.length - 1].end).trim().length > budget) {
    phanBiCat.unshift(giu.pop().text);
  }
  const text = nen.slice(0, giu[giu.length - 1].end).trim();
  if (phanBiCat.length && text.length >= CONG_DUNG_TOI_THIEU && text.length <= budget) {
    return { text, phanBiCat };
  }
  return null;
}

/** Cắt ≤ maxLength tại ranh giới cụm ("; ") hoặc từ — không bao giờ để mảnh từ/khoá cụt ("…die", "…van g"). */
function catTheoRanhGioi(text, maxLength) {
  if (text.length <= maxLength) return text;
  const dau = text.slice(0, maxLength + 1);
  const cum = dau.lastIndexOf(SEP);
  if (cum > maxLength * 0.5) return dau.slice(0, cum).trim();
  const tu = dau.lastIndexOf(' ');
  return (tu > maxLength * 0.5 ? dau.slice(0, tu) : text.slice(0, maxLength)).replace(/[;,:\s]+$/, '').trim();
}

// ── Khử lặp (#725 lỗi 35) ────────────────────────────────────────────────────────────────────────────────────────────
// Tên hàng khách viết thường đã chứa model, thông số, chất liệu, công dụng ("…24VDC 10A, model KX-2410, vỏ nhôm, dùng cho…").
// Nối lại các khối đó vừa lặp vừa đẩy câu vượt 200 ký tự → bản cắt bỏ nhãn hiệu mà giữ phần lặp. Khử lặp TRƯỚC khi cắt:
// khối nào đã có nguyên trong tên hàng (so theo ranh giới chữ/số, không phân biệt hoa thường, "24 V" = "24V") thì không nối.
const chuanKhop = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/(\d)\s+(?=[\p{L}%°"])/gu, '$1').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function coNguyenCum(tenChuan, giaTri) {
  const g = chuanKhop(giaTri).replace(/^[\s,;:.\-]+|[\s,;:.\-]+$/g, '');
  if (g.length < 2 || g.length > tenChuan.length || !tenChuan.includes(g)) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc(g)}(?![\\p{L}\\p{N}])`, 'u').test(tenChuan);
}
const NHAN_CHAT_LIEU_RE = /^(?:chất\s*liệu|vật\s*liệu|thành\s*phần|cấu\s*tạo|material|composition)$/iu;
const NHAN_BAO_QUAT_RE = /^(?:quy\s*cách|thông\s*số|đặc\s*điểm|tính\s*năng|mô\s*tả|spec(?:ification)?s?)$/iu;
const NHAN_PHAN_BIET_CHIEU_RE = /(?<![\p{L}\p{N}])(?:trong|ngoài|vào|ra|sơ\s*cấp|thứ\s*cấp|đầu\s*vào|đầu\s*ra|inner|outer|input|output|dài|rộng|cao|dày|sâu|trên|dưới|trước|sau|trái|phải|id|od)(?![\p{L}\p{N}])/iu;

/**
 * Tách chuỗi thành các vế con theo dấu `,` hoặc `;` CHỈ khi ở độ sâu ngoặc `depth === 0`
 * (tôn trọng ngoặc tròn `(...)` và ngoặc vuông `[...]`, không cắt dấu phẩy thập phân giữa 2 chữ số như "0,75 kW").
 */
function tachVeConChiTiet(text) {
  const s = String(text || '');
  const ve = [];
  let depth = 0;
  let start = 0;
  let coChamPhay = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[') {
      depth += 1;
    } else if ((ch === ')' || ch === ']') && depth > 0) {
      depth -= 1;
    } else if (depth === 0 && (ch === ',' || ch === ';')) {
      if (ch === ',' && i > 0 && i + 1 < s.length && /\d/.test(s[i - 1]) && /\d/.test(s[i + 1])) {
        continue;
      }
      if (ch === ';') coChamPhay = true;
      const piece = s.slice(start, i).trim();
      if (piece) ve.push(piece);
      start = i + 1;
    }
  }
  const tail = s.slice(start).trim();
  if (tail) ve.push(tail);
  return { ve, sep: coChamPhay ? '; ' : ', ' };
}

function tachVeCon(text) {
  return tachVeConChiTiet(text).ve;
}

/** Nhận diện nhãn tùy chọn ở đầu `text` (trước dấu `:` đầu tiên, không chứa `,;()[]`, dài <= 30, không phải tỉ lệ `1:2`). */
function tachNhanDau(text) {
  const s = String(text || '').trim();
  const idx = s.indexOf(':');
  if (idx <= 0) return { nhan: null, than: s };
  if (/\d/.test(s[idx - 1]) && /\d/.test(s[idx + 1] || '')) return { nhan: null, than: s };
  const truoc = s.slice(0, idx).trim();
  if (!truoc || truoc.length > 30 || /[,;()[\]]/.test(truoc)) return { nhan: null, than: s };
  return { nhan: truoc, than: s.slice(idx + 1).trim() };
}

/** Tách một nguồn (tenHang, thanhPhan, spec đã giữ) thành các vế nguồn kèm nhãn từng vế để tránh tỉa chéo nhãn. */
function tachThanhCacVeNguon(srcStr) {
  const s = String(srcStr || '').trim();
  if (!s) return [];
  let { nhan, than } = tachNhanDau(s);
  let tach = tachVeConChiTiet(than);
  if (nhan && tach.ve.length >= 2 && tach.ve.slice(1).some((v) => tachNhanDau(v).nhan !== null)) {
    nhan = null;
    than = s;
    tach = tachVeConChiTiet(s);
  }
  const ketQua = [];
  if (nhan) {
    const nhanChuan = chuanKhop(nhan);
    const laChatLieu = NHAN_CHAT_LIEU_RE.test(nhan);
    const laBaoQuat = NHAN_BAO_QUAT_RE.test(nhan);
    const apChoTatCa = laChatLieu || laBaoQuat;
    for (let i = 0; i < tach.ve.length; i += 1) {
      const ve = tach.ve[i];
      if (i === 0 || apChoTatCa) {
        ketQua.push({
          chuan: chuanKhop(`${nhan}: ${ve}`),
          thanChuan: chuanKhop(ve),
          nhanChuan,
          laChatLieu,
          laBaoQuat,
        });
      } else {
        const sub = tachNhanDau(ve);
        ketQua.push({
          chuan: chuanKhop(ve),
          thanChuan: chuanKhop(sub.than),
          nhanChuan: sub.nhan ? chuanKhop(sub.nhan) : '',
          laChatLieu: Boolean(sub.nhan && NHAN_CHAT_LIEU_RE.test(sub.nhan)),
          laBaoQuat: Boolean(sub.nhan && NHAN_BAO_QUAT_RE.test(sub.nhan)),
        });
      }
    }
    return ketQua;
  }
  for (const ve of tach.ve) {
    const sub = tachNhanDau(ve);
    ketQua.push({
      chuan: chuanKhop(ve),
      thanChuan: chuanKhop(sub.than),
      nhanChuan: sub.nhan ? chuanKhop(sub.nhan) : '',
      laChatLieu: Boolean(sub.nhan && NHAN_CHAT_LIEU_RE.test(sub.nhan)),
      laBaoQuat: Boolean(sub.nhan && NHAN_BAO_QUAT_RE.test(sub.nhan)),
    });
  }
  return ketQua;
}

function nguonCoChuaVe(cacVeNguon, nhanSp, ve, laVeDau) {
  if (!cacVeNguon.length) return false;
  const spLaChatLieu = Boolean(nhanSp && NHAN_CHAT_LIEU_RE.test(nhanSp));
  const spLaBaoQuat = Boolean(nhanSp && NHAN_BAO_QUAT_RE.test(nhanSp));
  const nhanApDung = (laVeDau || spLaChatLieu || spLaBaoQuat) ? nhanSp : null;
  const nhanSpChuan = nhanApDung ? chuanKhop(nhanApDung) : '';
  const spLaNhanCuThe = Boolean(nhanApDung && !spLaChatLieu && !spLaBaoQuat);
  const spLaPhanBietChieu = Boolean(spLaNhanCuThe && NHAN_PHAN_BIET_CHIEU_RE.test(nhanApDung));

  const veParsed = !nhanApDung ? tachNhanDau(ve) : { nhan: null, than: ve };
  const veLaNhanChatLieu = Boolean(veParsed.nhan && NHAN_CHAT_LIEU_RE.test(veParsed.nhan));

  for (const item of cacVeNguon) {
    if (!item.chuan) continue;
    if (spLaNhanCuThe) {
      if (item.nhanChuan) {
        if (!item.laChatLieu && !item.laBaoQuat) {
          if (item.nhanChuan !== nhanSpChuan) continue;
          if (coNguyenCum(item.thanChuan, ve)) return true;
          continue;
        }
        if (spLaPhanBietChieu) {
          if (coNguyenCum(item.chuan, `${nhanApDung} ${ve}`) || coNguyenCum(item.chuan, `${nhanApDung}: ${ve}`)) {
            return true;
          }
          continue;
        }
        if (coNguyenCum(item.thanChuan, ve)) return true;
        continue;
      }
      if (spLaPhanBietChieu) {
        if (coNguyenCum(item.chuan, `${nhanApDung} ${ve}`) || coNguyenCum(item.chuan, `${nhanApDung}: ${ve}`)) {
          return true;
        }
        continue;
      }
      if (coNguyenCum(item.chuan, ve)) return true;
      continue;
    }

    if (coNguyenCum(item.chuan, ve)) return true;
    if (veLaNhanChatLieu && veParsed.than && coNguyenCum(item.chuan, veParsed.than)) return true;
    if (veParsed.nhan && veParsed.than && coNguyenCum(item.chuan, `${veParsed.nhan} ${veParsed.than}`)) return true;
  }
  return false;
}

/**
 * #2956 Mục 4b: tỉa các vế con đã xuất hiện trong `danhSachNguon` (tenHang, thanhPhanCauTao, các spec đã giữ)
 * và khử lặp nội bộ bằng Set O(K). Bảo vệ nhãn đại lượng/phân biệt chiều không gắn sai nhãn sang vế sau.
 */
function tiaPhanTrungTrongSpec(sp, danhSachNguon = []) {
  const s = String(sp || '').trim();
  if (!s) return { ketQua: null, biTia: true };

  let { nhan, than } = tachNhanDau(s);
  let tach = tachVeConChiTiet(than);
  if (nhan && tach.ve.length >= 2 && tach.ve.slice(1).some((v) => tachNhanDau(v).nhan !== null)) {
    nhan = null;
    than = s;
    tach = tachVeConChiTiet(s);
  }
  if (tach.ve.length < 2) {
    return { ketQua: sp, biTia: false };
  }

  const cacVeNguon = [];
  for (const src of danhSachNguon) {
    if (!src) continue;
    for (const item of tachThanhCacVeNguon(src)) {
      cacVeNguon.push(item);
    }
  }

  const conLai = [];
  const daGiuChuan = new Set();
  let biTia = false;
  let biTiaTuNguon = false;
  let veDauBiTia = false;
  for (let idx = 0; idx < tach.ve.length; idx += 1) {
    const ve = tach.ve[idx];
    if (nguonCoChuaVe(cacVeNguon, nhan, ve, idx === 0)) {
      biTia = true;
      biTiaTuNguon = true;
      if (idx === 0) veDauBiTia = true;
      continue;
    }
    const veChuan = chuanKhop(ve);
    if (daGiuChuan.has(veChuan)) {
      biTia = true;
      continue;
    }
    daGiuChuan.add(veChuan);
    conLai.push(ve);
  }

  if (!biTia) {
    return { ketQua: sp, biTia: false };
  }
  if (!conLai.length) {
    return { ketQua: null, biTia: true };
  }

  const noi = conLai.join(tach.sep);
  if (laThongSoRongNghia(noi)) {
    return { ketQua: null, biTia: true };
  }
  if (nhan) {
    if (NHAN_CHAT_LIEU_RE.test(nhan)) {
      if (!biTiaTuNguon && !veDauBiTia) {
        return { ketQua: `${nhan}: ${noi}`, biTia: true };
      }
      return { ketQua: noi, biTia: true };
    }
    if (veDauBiTia && !NHAN_BAO_QUAT_RE.test(nhan)) {
      return { ketQua: noi, biTia: true };
    }
    return { ketQua: `${nhan}: ${noi}`, biTia: true };
  }
  return { ketQua: noi, biTia: true };
}

/** Giá trị đã có trong chữ `ten` (tên hàng / câu khai). Thông số "Nhãn: giá trị" so phần giá trị; "a, b" phải có đủ từng phần. */
function daCoTrongTen(ten, giaTri) {
  const t = chuanKhop(ten);
  if (!t || !String(giaTri || '').trim()) return false;
  if (coNguyenCum(t, giaTri)) return true;
  const v = tachNhanDau(giaTri).than;
  const phan = tachVeCon(v);
  return phan.length > 0 && phan.every((x) => coNguyenCum(t, x));
}
/**
 * #2776 V9: rút thông số kỹ thuật từ declaration.chapterSpecific (vd voltage: "5V", power: "5W")
 * chưa nằm trong tenHang, thanhPhanCauTao hoặc existingSpecs và không trùng lặp với nhau.
 * Loại bỏ số trần không đơn vị, chuỗi < 2 ký tự, và giá trị phủ nhận/rỗng nghĩa ("N/A", "không rõ"...).
 */
function rutThongSoTuChapterSpecific(declaration, existingSpecs = []) {
  const cs = declaration?.chapterSpecific;
  if (!cs || typeof cs !== 'object' || Array.isArray(cs)) return [];
  const ten = declaration.tenHang || '';
  const thanhPhan = declaration.thanhPhanCauTao || '';
  const specs = Array.isArray(existingSpecs) ? existingSpecs.filter(Boolean) : [];
  const out = [];
  for (const [k, rawVal] of Object.entries(cs)) {
    if (CHAPTER_SPEC_BO_QUA.has(k)) continue;
    if (typeof rawVal !== 'string') continue;
    const val = rawVal.trim();
    if (val.length < 2) continue;
    if (/^\d+(?:[.,]\d+)?$/u.test(val)) continue;
    if (laKhongCoHieu(val) || laThongSoRongNghia(val)) continue;
    if (daCoTrongTen(ten, val) || daCoTrongTen(thanhPhan, val)) continue;
    const { ketQua } = tiaPhanTrungTrongSpec(val, [ten, thanhPhan, ...specs, ...out]);
    const valSach = ketQua ? ketQua.trim() : '';
    if (valSach.length < 2) continue;
    if (/^\d+(?:[.,]\d+)?$/u.test(valSach)) continue;
    if (laKhongCoHieu(valSach) || laThongSoRongNghia(valSach)) continue;
    if (daCoTrongTen(ten, valSach) || daCoTrongTen(thanhPhan, valSach)) continue;
    const valChuan = chuanKhop(valSach);
    if (specs.some((sp) => chuanKhop(sp) === valChuan || daCoTrongTen(sp, valSach) || daCoTrongTen(valSach, sp))) continue;
    if (out.some((sp) => chuanKhop(sp) === valChuan || daCoTrongTen(sp, valSach) || daCoTrongTen(valSach, sp))) continue;
    out.push(valSach);
  }
  return out;
}
/** Nhãn hiệu đã có trong tên hàng dưới dạng "hiệu X" / "nhãn hiệu X" / "brand X". */
function nhanHieuTrongTen(ten, hieu) {
  const t = chuanKhop(ten); const h = chuanKhop(hieu);
  if (!t || !h) return false;
  return new RegExp(`(?<![\\p{L}])(?:hiệu|brand)\\s*:?\\s*${esc(h)}(?![\\p{L}\\p{N}])`, 'u').test(t);
}
// ── Khối công dụng lặp ý (#725 lỗi 41) ───────────────────────────────────────────────────────────────────────────────
// "công dụng: Đóng ngắt mạch điện an toàn…" khi tên hàng đã ghi "…dùng đóng ngắt mạch điện…" không khớp nguyên cụm nên khuLap
// không bắt được. Coi là lặp ý nếu ≥ 60% từ có nghĩa của khối đã có trong tên hàng → khi phải cắt, bỏ khối này TRƯỚC mọi khối khác.
const NGUONG_LAP_Y = 0.6;
const TU_RONG = new Set(['dùng', 'cho', 'để', 'và', 'của', 'trong', 'các', 'là', 'có', 'được', 'bằng', 'khi', 'với', 'loại', 'như', 'từ', 'tại', 'này', 'một', 'những', 'việc', 'hoặc', 'the', 'for', 'and', 'of']);
const tachTu = (s) => (chuanKhop(s).match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length >= 2 && !TU_RONG.has(w));
/** Tỉ lệ từ có nghĩa của `khoi` đã xuất hiện trong `ten` (0 nếu khối không có từ có nghĩa). */
function tyLeLapY(ten, khoi) {
  const tuKhoi = tachTu(khoi);
  if (!tuKhoi.length) return 0;
  const tuTen = new Set(tachTu(ten));
  return tuKhoi.filter((w) => tuTen.has(w)).length / tuKhoi.length;
}

const LA_NHAN_MAU_RE = /^màu(?:\s+sắc)?$/u;
const boNhanMau = (s) => chuanKhop(s).replace(/^màu(?:\s+sắc)?(?:\s*:\s*|\s+)/u, '').trim();
function giaTriMauTuSpec(s) {
  const m = chuanKhop(s).match(/^màu(?:\s+sắc)?(?:\s*:\s*|\s+)(\S.*)$/u);
  return m ? boNhanMau(m[1]) : null;
}

function soSanhSpec(x, sp) {
  const sx = String(x || '');
  const ss = String(sp || '');
  const ix = sx.indexOf(':');
  const is = ss.indexOf(':');
  if (ix !== -1 && is !== -1) {
    const lx = chuanKhop(sx.slice(0, ix));
    const ls = chuanKhop(ss.slice(0, is));
    if (LA_NHAN_MAU_RE.test(lx) && LA_NHAN_MAU_RE.test(ls)) {
      const mx = boNhanMau(sx.slice(ix + 1));
      const ms = boNhanMau(ss.slice(is + 1));
      return mx && ms && mx === ms ? 'TRUNG' : 'KHAC';
    }
    if (lx && ls && lx !== ls) return 'KHAC';
    return daCoTrongTen(sx.slice(ix + 1), ss.slice(is + 1)) ? 'TRUNG' : 'KHAC';
  }
  if (ix === -1 && is !== -1) {
    if (coNguyenCum(chuanKhop(sx), ss)) return 'TRUNG';
    const ls = chuanKhop(ss.slice(0, is));
    const vs = ss.slice(is + 1).trim();
    if (LA_NHAN_MAU_RE.test(ls) && vs) {
      const mx = giaTriMauTuSpec(sx);
      const ms = boNhanMau(vs);
      if (mx && ms && mx === ms) return 'TRUNG';
    }
    if (vs && (chuanKhop(sx) === chuanKhop(vs) || chuanKhop(sx) === chuanKhop(ss.replace(':', ' ')))) {
      return 'NANG_CAP';
    }
    return 'KHAC';
  }
  if (ix !== -1 && is === -1) {
    const lx = chuanKhop(sx.slice(0, ix));
    const vx = sx.slice(ix + 1).trim();
    if (LA_NHAN_MAU_RE.test(lx) && vx) {
      const mx = boNhanMau(vx);
      const ms = giaTriMauTuSpec(ss);
      if (mx && ms && mx === ms) return 'TRUNG';
    }
    if ((vx && daCoTrongTen(vx, ss)) || chuanKhop(sx.replace(':', ' ')) === chuanKhop(ss)) {
      return 'TRUNG';
    }
    return 'KHAC';
  }
  return daCoTrongTen(sx, ss) ? 'TRUNG' : 'KHAC';
}

/** Bỏ khối lặp tên hàng (và thông số lặp thành phần / lặp nhau) khỏi headParts (tại chỗ); trả danh sách khoá đã khử. */
/**
 * Thông số chỉ nói lại đúng một vế của thành phần bằng từ nối khác: "mũ giày bằng vải dệt" với vế "Mũ giày vải dệt".
 * Chỉ nhận khi mọi từ có nghĩa của thông số nằm đủ, đúng thứ tự trong MỘT vế; thông số có số thì không bao giờ coi là lặp.
 */
const TU_NOI_VAT_LIEU = new Set(['bằng', 'là', 'làm', 'được']);
function lapYMotVe(nguon, sp) {
  if (!nguon || /\d/.test(sp)) return false;
  // Không dùng tachTu: hàm đó bỏ cả "trong", "từ", là chữ phân biệt ("đế trong", "lõi từ").
  const tachVe = (x) => (chuanKhop(x).match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !TU_NOI_VAT_LIEU.has(w));
  const tuSp = tachVe(sp);
  if (tuSp.length < 2) return false;
  return String(nguon).split(/[,;.]|\s\+\s/).some((ve) => {
    let i = 0;
    for (const w of tachVe(ve)) if (w === tuSp[i]) i += 1;
    return i === tuSp.length;
  });
}

function khuLap(headParts) {
  const ten = headParts.find((p) => p.key === 'tenHang')?.text;
  if (!ten) return [];
  const thanhPhan = headParts.find((p) => p.key === 'thanhPhanCauTao')?.giaTri || '';
  const trung = [];
  const GIA_TRI = { model: (d) => d.giaTri, thanhPhanCauTao: (d) => d.giaTri, congDung: (d) => d.giaTri, quyCach: (d) => d.giaTri };
  for (let i = headParts.length - 1; i >= 0; i -= 1) {
    const p = headParts[i];
    if (p.key === 'tenHang') continue;
    if (p.key === 'thongSoKyThuat') {
      const giu = [];
      for (const sp of p.specs) {
        if (daCoTrongTen(ten, sp) || (thanhPhan && daCoTrongTen(thanhPhan, sp)) || lapYMotVe(thanhPhan, sp)) {
          trung.push('thongSoKyThuat[item]');
          continue;
        }
        const { ketQua, biTia } = tiaPhanTrungTrongSpec(sp, [ten, thanhPhan, ...giu]);
        if (biTia) {
          trung.push('thongSoKyThuat[item]');
          if (!ketQua) continue;
        }
        const ungVien = ketQua || sp;
        let xuLy = false;
        for (let j = 0; j < giu.length; j += 1) {
          const kq = soSanhSpec(giu[j], ungVien);
          if (kq === 'TRUNG') {
            if (!biTia) trung.push('thongSoKyThuat[item]');
            xuLy = true;
            break;
          }
          if (kq === 'NANG_CAP') {
            giu[j] = ungVien;
            if (!biTia) trung.push('thongSoKyThuat[item]');
            xuLy = true;
            break;
          }
        }
        if (!xuLy) giu.push(ungVien);
      }
      p.specs = giu;
      if (!giu.length) { headParts.splice(i, 1); }
      continue;
    }
    if (p.key === 'nhanHieu' ? nhanHieuTrongTen(ten, p.giaTri) : (GIA_TRI[p.key] && daCoTrongTen(ten, p.giaTri))) {
      headParts.splice(i, 1);
      trung.push(p.key);
    }
  }
  return trung.reverse();
}

function composeWithMeta(declaration, opts = {}) {
  if (!declaration) {
    return { text: '', length: 0, fullText: '', fullLength: 0, truncated: false, dropped: [], trungLap: [], maxLength: ECUS_MAX_LENGTH };
  }
  const maxLength = opts.maxLength || ECUS_MAX_LENGTH;
  const headParts = buildHeadParts(declaration);
  const trungLap = khuLap(headParts);
  const specIdx = headParts.findIndex((p) => p.key === 'thongSoKyThuat');
  if (specIdx !== -1 && headParts[specIdx].specs.length > 1) {
    headParts[specIdx].specs = xepSpecsUuTien(headParts[specIdx].specs);
  }
  const tailParts = buildTailParts(declaration);

  const fullText = joinAll(headParts, tailParts);
  let text = fullText;
  const dropped = [];

  if (text.length > maxLength) {
    let order = opts.uuTien === 'duPhong' ? DROP_ORDER_DU_PHONG : opts.keepSpecs ? DROP_ORDER_KEEP_SPECS : DROP_ORDER;
    // Công dụng lặp ý với tên hàng → hy sinh đầu tiên (trước cả quy cách); nhãn hiệu vẫn ở cuối thứ tự.
    const ten = headParts.find((p) => p.key === 'tenHang')?.text;
    const cd = headParts.find((p) => p.key === 'congDung');
    const congDungLapY = Boolean(ten && cd && tyLeLapY(ten, cd.giaTri) >= NGUONG_LAP_Y);
    const giuCongDung = Boolean(opts.keepCongDung) && !congDungLapY;
    const giuMaterial = Boolean(opts.keepMaterial);
    const uuTienSpecs = Boolean(opts.keepSpecs) || opts.uuTien === 'duPhong';
    if (giuCongDung || giuMaterial) {
      // #2776 V9: khi có ưu tiên giữ thông số (keepSpecs hoặc dự phòng), tỉa thông số phụ ở cuối trước
      // (giữ thông số phân biệt mã khớp SPEC_CO_BAT_BUOC_RE); khi !keepSpecs ở nhánh thường thì thongSoKyThuat
      // nằm trong nhóm không bắt buộc (bị cắt trước model/nhanHieu/trường bắt buộc đúng tinh thần DROP_ORDER).
      if (uuTienSpecs) {
        const specPart = headParts.find((p) => p.key === 'thongSoKyThuat');
        if (specPart) {
          while (
            text.length > maxLength
            && specPart.specs.length > 1
            && !SPEC_CO_BAT_BUOC_RE.test(specPart.specs[specPart.specs.length - 1])
          ) {
            specPart.specs.pop();
            dropped.push('thongSoKyThuat[item]');
            text = joinAll(headParts, tailParts);
          }
        }
      }
      const khongBatBuoc = [
        ...(!giuCongDung ? ['congDung'] : []),
        ...(!uuTienSpecs ? ['thongSoKyThuat'] : []),
        ...(!giuMaterial ? ['thanhPhanCauTao'] : []),
      ];
      const batBuoc = [
        ...(giuMaterial ? ['thanhPhanCauTao'] : []),
        ...(giuCongDung ? ['congDung'] : []),
      ];
      order = opts.uuTien === 'duPhong'
        ? ['quyCach', ...khongBatBuoc, 'nhanHieu', ...batBuoc, 'thongSoKyThuat', 'model']
        : ['quyCach', ...khongBatBuoc, 'model', 'nhanHieu', ...batBuoc, ...(uuTienSpecs ? ['thongSoKyThuat'] : [])];
    }
    if (congDungLapY) order = ['congDung', ...order.filter((k) => k !== 'congDung')];
    for (const key of order) {
      if (text.length <= maxLength) break;
      const idx = headParts.findIndex((p) => p.key === key);
      if (idx === -1) continue;

      if (key === 'thongSoKyThuat') {
        // Cắt từng thông số từ cuối trước khi bỏ cả cụm (giữ ít nhất 1 dòng — dòng số+đơn vị đã xếp ĐẦU khi keepSpecs)
        const part = headParts[idx];
        const floor = opts.keepSpecs || opts.uuTien === 'duPhong' ? Math.min(1, part.specs.length) : 1;
        while (part.specs.length > floor && joinAll(headParts, tailParts).length > maxLength) {
          part.specs.pop();
          dropped.push('thongSoKyThuat[item]');
        }
        if (joinAll(headParts, tailParts).length > maxLength) {
          headParts.splice(idx, 1);
          dropped.push(key);
        }
      } else {
        headParts.splice(idx, 1);
        dropped.push(key);
      }
      text = joinAll(headParts, tailParts);
    }

    // Bất khả kháng: chỉ còn tenHang + xuất xứ + tình trạng mà vẫn vượt →
    // cắt tenHang tại ranh giới cụm/từ, giữ nguyên đuôi bắt buộc. Thông số phân biệt mã (công suất/điện áp/dòng điện) mà
    // phần tên bị cắt làm mất — kể cả thông số đã bị khử lặp vì có trong tên đầy đủ — được giữ lại thành khối "thông số"
    // ngay sau tên (#725 lỗi 44, thứ tự ưu tiên #726/#730: tên hàng > thông số phân biệt mã > nhãn hiệu/phần phụ).
    if (text.length > maxLength) {
      const tail = tailParts.join(SEP);
      const tenIdx = headParts.findIndex((p) => p.key === 'tenHang');
      if (tenIdx !== -1) {
        const tenGoc = headParts[tenIdx].text.replace(/\s+/g, ' ').trim();
        const giuThem = headParts.filter((p) => p.key !== 'tenHang'); // phần đầu còn sót (hiếm)
        const budgetTen = (them, specs) => maxLength - (tail ? tail.length + SEP.length : 0)
          - [...them.map(partText), ...(specs.length ? [`thông số: ${specs.join('; ')}`] : [])].reduce((n, x) => n + x.length + SEP.length, 0);
        const rawSpecs = Array.isArray(declaration.thongSoKyThuat)
          ? declaration.thongSoKyThuat.filter((sp) => sp && !laThongSoRongNghia(sp))
          : [];
        const csSpecs = rutThongSoTuChapterSpecific(declaration, rawSpecs);
        const ungVien = [...new Set([
          ...[...rawSpecs, ...csSpecs].filter((sp) => sp && SPEC_CO_BAT_BUOC_RE.test(sp)),
          ...thongSoUuTienTrong(tenGoc),
        ])].filter((sp) => !giuThem.some((p) => p.specs && p.specs.some((x) => daCoTrongTen(x, sp))));
        // Cắt tên theo ngân sách còn lại; thông số phân biệt mã mà phần cắt đi làm mất → giữ thành khối (≤ 2 dòng).
        const giai = (them) => {
          let specsGiu = [];
          let ten = catTen(tenGoc, Math.max(20, budgetTen(them, specsGiu)));
          for (let vong = 0; vong < 3; vong += 1) {
            const mat = ungVien.filter((sp) => !daCoTrongTen(ten, sp)).slice(0, 2);
            if (mat.join('|') === specsGiu.join('|')) break;
            specsGiu = mat;
            ten = catTen(tenGoc, Math.max(20, budgetTen(them, specsGiu)));
          }
          return { ten, specsGiu, budget: budgetTen(them, specsGiu) };
        };
        let them = giuThem;
        let kq = giai(them);
        // Nhãn hiệu / model đã bị bỏ ở vòng trên được đưa lại nếu tên hàng sau khi cắt vẫn còn ≥ TEN_TOI_THIEU ký tự (phần đuôi
        // của tên dài thường là chi tiết phụ; "còn nhãn hiệu khi đủ chỗ" — #725 lỗi 41/44). Thứ tự thử = ngược thứ tự bỏ.
        const nguyenBan = buildHeadParts(declaration);
        for (const key of [...order].reverse().filter((k) => k === 'nhanHieu' || k === 'model')) {
          if (them.some((p) => p.key === key)) continue;
          const part = nguyenBan.find((p) => p.key === key);
          if (!part || (key === 'nhanHieu' ? nhanHieuTrongTen(tenGoc, part.giaTri) : daCoTrongTen(tenGoc, part.giaTri))) continue;
          const thu = [...them, part];
          const k2 = giai(thu);
          if (k2.budget >= TEN_TOI_THIEU) {
            them = thu; kq = k2;
            const iDrop = dropped.lastIndexOf(key);
            if (iDrop !== -1) dropped.splice(iDrop, 1);
          }
        }
        if (kq.ten !== tenGoc) dropped.push('tenHang[trimmed]');
        const THU_TU = ['tenHang', 'nhanHieu', 'model', 'thanhPhanCauTao', 'thongSoKyThuat', 'congDung', 'quyCach'];
        const moi = [{ key: 'tenHang', text: kq.ten }, ...them.map((p) => (p.specs ? { ...p, specs: [...kq.specsGiu, ...p.specs] } : p))];
        if (kq.specsGiu.length && !moi.some((p) => p.key === 'thongSoKyThuat')) moi.push({ key: 'thongSoKyThuat', specs: kq.specsGiu });
        moi.sort((x, y) => THU_TU.indexOf(x.key) - THU_TU.indexOf(y.key));
        headParts.splice(0, headParts.length, ...moi);
      }
      text = joinAll(headParts, tailParts);
      if (text.length > maxLength) text = catTheoRanhGioi(text, maxLength);
    }
  }

  // Tên biểu thuế KÈM (vòng 1, #725 lỗi 44): chỉ khi câu khai chưa phải hy sinh gì và còn chỗ trong maxLength; đặt NGAY SAU
  // tên hàng (không bao giờ thay tên hàng); chọn bản dài nhất vừa chỗ trong các bản cắt an toàn (lib/describe-legal-head.mjs
  // #banCatTenBieuThue) — không vừa bản nào thì bỏ hẳn, không cắt cụt.
  let tenBieuThue = null;
  if (text === fullText && Array.isArray(opts.tenBieuThue) && opts.tenBieuThue.length) {
    const tenIdx = headParts.findIndex((p) => p.key === 'tenHang');
    for (const ban of opts.tenBieuThue) {
      if (!ban || tenIdx === -1) break;
      const thu = [...headParts];
      thu.splice(tenIdx + 1, 0, { key: 'tenBieuThue', text: ban });
      const t = joinAll(thu, tailParts);
      if (t.length <= maxLength) { text = t; tenBieuThue = ban; break; }
    }
  }
  const fullOut = tenBieuThue ? text : fullText;

  return {
    text,
    length: text.length,
    fullText: fullOut,
    fullLength: fullOut.length,
    truncated: text !== fullOut,
    dropped,
    trungLap,
    tenBieuThue,
    maxLength,
  };
}

// ── Tên hàng AI rút gọn có làm mất thông tin của tên khách? (#725 lỗi 44, yêu cầu 1 + 4) ──────────────────────────────────
// Tên AI chỉ được dùng khi (a) còn DANH TỪ CHÍNH của tên khách (2 từ đầu, vd "Công tắc", "Máy bơm") và (b) không mất token
// mang số nào của tên khách ("100mA", "1000V", "3 cực", "M16x10mm"…) — trừ token đã nằm ở trường riêng luôn được ghép
// (model, nhãn hiệu, tình trạng). Thông tin AI chuyển sang thongSoKyThuat vẫn tính là mất khỏi TÊN: khi rút gọn câu khai,
// khối thông số có thể bị hy sinh, còn tên hàng thì không.
const DON_VI_SAU_SO_RE = /(\d)\s+(?=(?:k?w|mw|hp|k?va|k?v|vac|vdc|[mk]?a|mm|cm|m|km|kg|g|mg|l|ml|lít|mét|cực|pha|inch|%|°c?|hz|khz|mhz|bar|mpa|psi)(?![\p{L}\p{N}]))/giu;
const TU_DAU_BO_QUA = new Set(['hàng', 'mẫu', 'sản', 'phẩm']);
function tenAiGiuThongTin(tenAi, tenKhach, truongRieng = {}) {
  const ai = chuanKhop(tenAi);
  const khach = chuanKhop(tenKhach);
  if (!ai) return { giu: false, thieuDanhTu: null, thieuSo: [] };
  if (!khach) return { giu: true, thieuDanhTu: null, thieuSo: [] };
  const tuChu = (khach.match(/[\p{L}][\p{L}-]*/gu) || []).filter((w) => !TU_DAU_BO_QUA.has(w));
  const danhTu = tuChu.slice(0, Math.min(2, tuChu.length)).join(' ');
  const coDanhTu = !danhTu || coNguyenCum(ai, danhTu);
  const rieng = [truongRieng.model, truongRieng.nhanHieu, truongRieng.tinhTrang].filter(Boolean).map(chuanKhop).join(' | ');
  // Tách token trên chữ chỉ gắn số với ĐƠN VỊ ("100 mA" → "100ma"), không gắn với chữ thường ("BV-25 mới" ≠ "bv-25mới").
  const khachTok = String(tenKhach || '').toLowerCase().normalize('NFC').replace(DON_VI_SAU_SO_RE, '$1').replace(/\s+/g, ' ').trim();
  const tokenSo = [...new Set(khachTok.split(/[\s,;()]+/).map((x) => x.replace(/^[.:\-/]+|[.:\-/]+$/g, '')).filter((x) => /\d/.test(x)))];
  const thieuSo = tokenSo.filter((x) => !coNguyenCum(ai, x) && !(rieng && coNguyenCum(rieng, x)));
  return { giu: coDanhTu && thieuSo.length === 0, thieuDanhTu: coDanhTu ? null : danhTu, thieuSo };
}

function composeCustomsDescription(declaration, opts = {}) {
  return composeWithMeta(declaration, opts).text;
}

module.exports = { composeCustomsDescription, composeWithMeta, buildTailParts, catTheoRanhGioi, catTen, boTienToCongDung, rutGonCongDung, coPhuDinhCongDung, daCoTrongTen, tyLeLapY, NGUONG_LAP_Y, tenAiGiuThongTin, thongSoUuTienTrong, laKhongCoHieu, laThongSoRongNghia, rutThongSoTuChapterSpecific, tachVeCon, tiaPhanTrungTrongSpec, SPEC_CO_BAT_BUOC_RE, ECUS_MAX_LENGTH };
