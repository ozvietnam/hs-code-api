// BẢNG PHƯƠNG ÁN KHAI (CEO 10/10/2026, ca tấm bảo vệ gầm/pin thép mangan dập định hình theo xe Leapmotor):
//  "Kết quả hơi bó hẹp vào 1 nhóm (8708.29 vs 8708.99), trong khi khai là tấm thép định hình sẵn (7326) cũng có
//   thể được. Làm sao để không bỏ lỡ những phương án kiểu như vậy."
// Động cơ chỉ đưa phương án thay thế TRONG cùng nhóm. Module này dựng bảng ≤ 4 phương án cho CHUYÊN VIÊN:
//   (a) mã máy chọn (CHON, khuyến nghị) · (b) mã cùng nhóm AI đã cân nhắc (CUNG_NHOM) ·
//   (c) đường phân loại THEO VẬT LIỆU (THEO_VAT_LIEU — data/material-fallback-headings.json) ·
//   (d) nguồn khác nhóm: NCC khai / made-in-china / tiền lệ Oz (KHAC).
// Luật đi kèm, không giấu: Chú giải 2 Phần XV/XVI/XVII — bộ phận nhận dạng được là dùng riêng/chủ yếu cho máy/xe
// phải xếp theo máy/xe; chỉ "bộ phận công dụng chung" (73.18, 73.20, 83.01…) mới xếp theo vật liệu → đường vật
// liệu cho hàng "đúng lỗ vít nguyên bản xe" ghi rủi ro CAO nhưng vẫn LIỆT KÊ để chuyên viên thấy và tự quyết.
// Thuế/cờ từng phương án: lib/tax-lookup (mapTaxRecord + acfta.forOrigin + policyLevel). Không AI, tất định.
const path = require('path');
const fs = require('fs');
const { taxData: TAX } = require('./data.js');
const { buildTaxLookup } = require('./tax-lookup.js');
const { breadcrumbOf } = require('./hs-breadcrumb.js');
const { loadJson } = require('./data-cache');
const { dataReadPath } = require('./data-paths');
const { kiemLyDoLoai, timTienLeTraiChieuNhomCanhTranh } = require('./kiem-truoc-chot.js');
const { quyetDinhVatHienThi } = require('./vat-reduction.js');
const { mfnChoPhuongAnKhai } = require('./thue-tam-thoi.js');
const { bvmtDetailOf, compactBvmtDetail } = require('./thue-bvmt.js');
const { laGirChiLlmThap, coDieuKienChuaRo } = require('./bang-trang-thai-phan-loai.js');

const MAX_OPTIONS = 4;
const nz = (s) => String(s || '').replace(/\D/g, '');
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const lower = (s) => String(s || '').normalize('NFC').toLowerCase();

let _table = null;
function materialTable() {
  if (_table) return _table;
  try { _table = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'material-fallback-headings.json'), 'utf8')); } catch { _table = { materials: [], generalUseHeadings: { list: [] }, sectionRules: {} }; }
  return _table;
}

const HAN = /\p{Script=Han}/u;
const LETTER = /[\p{L}\p{N}]/u;
/** Vị trí xuất hiện sớm nhất của từ khoá trong chữ (có kiểm biên từ với chữ Latin/Việt; chữ Hán không cần). */
function indexOfWord(text, kw) {
  const k = lower(kw);
  if (!k) return -1;
  let from = 0;
  while (from <= text.length) {
    const i = text.indexOf(k, from);
    if (i < 0) return -1;
    if (HAN.test(k)) return i;
    const before = i > 0 ? text[i - 1] : '';
    const after = text[i + k.length] || '';
    if (!LETTER.test(before) && !LETTER.test(after)) return i;
    from = i + 1;
  }
  return -1;
}

/**
 * Vật liệu chính từ chữ (chất liệu AI chuẩn hoá / ô chất liệu / thông số). Thử từng nguồn theo thứ tự — nguồn
 * nào ra kết quả thì dừng (thông số liệt kê nhiều vật liệu phụ: bao bì, đệm…). Trong một nguồn: vật liệu có từ
 * khoá xuất hiện SỚM NHẤT thắng ("thép mangan, lót cao su" → thép).
 */
function detectMainMaterial(texts) {
  const { materials } = materialTable();
  for (const raw of Array.isArray(texts) ? texts : [texts]) {
    const text = lower(raw);
    if (!text.trim()) continue;
    let best = null;
    for (const m of materials) {
      for (const kw of m.keywords || []) {
        const i = indexOfWord(text, kw);
        if (i >= 0 && (!best || i < best.index)) best = { id: m.id, nameVi: m.nameVi, keyword: kw, index: i, headings: m.headings || [] };
      }
    }
    if (best) return best;
  }
  return null;
}

/** Hàng là bộ phận/phụ kiện/tấm/vỏ/giá đỡ… (CEO: chỉ những hàng này mới cần xét đường vật liệu). */
const PART_RE = /(?<![\p{L}\p{N}])(?:bộ phận|phụ kiện|phụ tùng|linh kiện|chi tiết rời|tấm|vỏ|giá đỡ|giá treo|khung|nắp|ốp|chụp|đế|kẹp|bệ|tấm chắn|bảo vệ|gá|giá kẹp|miếng|parts?|accessor(?:y|ies)|bracket|cover|plate|guard|shield|housing)(?![\p{L}\p{N}])|配件|零件|支架|护板|盖|壳|板/iu;
const RE_FORM_BO_PHAN = /(?<![\p{L}\p{N}])(?:bộ phận|phụ kiện|phụ tùng|linh kiện|chi tiết rời|parts?|accessor(?:y|ies))(?![\p{L}\p{N}])/iu;
const RE_FORM_HOAN_CHINH = /(?<![\p{L}\p{N}])(?:hoàn chỉnh|nguyên chiếc|đồng bộ|complete)(?![\p{L}\p{N}])/iu;
const RE_DAU_DANH_TU_BO_PHAN = /^(?:(?:các|những|bộ|cặp|chiếc|cái|thanh|cụm)\s+)?(?:bộ phận|phụ kiện|phụ tùng|linh kiện|chi tiết rời|tấm|vỏ|giá đỡ|giá treo|khung|nắp|ốp|chụp|đế|chân đế|bản đế|kẹp|bệ|đồ gá|gá|giá kẹp|miếng|parts?|accessor(?:y|ies)|bracket|cover|plate|guard|shield|housing)(?![\p{L}\p{N}])|^(?:配件|零件|支架|护板|盖|壳|板)|(?:配件|零件|支架|护板|盖|壳|板)$/iu;
const RE_NGAT_CUM_EN = /(?<![\p{L}\p{N}])(?:with|having|including|mounted|fitted|for|of|to|used|in|on|from)(?![\p{L}\p{N}])|[,;(—–]|\s-\s/iu;
const RE_DUOI_BO_PHAN_EN = /(?<![\p{L}\p{N}])(?:parts?|accessor(?:y|ies)|bracket|cover|plate|guard|shield|housing)(?![\p{L}\p{N}])$/iu;
const RE_DAU_CAU_CUOI = /[\s.,;:!?)}\]-]/u;
const RE_NHAN_BO_PHAN = /^(?:các\s+)?(?:bộ phận|phụ tùng|phụ kiện)(?![\p{L}\p{N}])/iu;
const RE_KE_CA_BO_PHAN = /(?<![\p{L}\p{N}])kể cả\s+(?:các\s+)?(?:bộ phận|phụ tùng|phụ kiện)(?![\p{L}\p{N}])/iu;
const RE_VA_BO_PHAN_CUA = /(?:và|,)\s+(?:các\s+)?(?:bộ phận|phụ tùng|phụ kiện)\s+của\s+(?:chúng|các\s+loại|các\s+thiết\s+bị|các\s+loại\s+xe)(?![\p{L}\p{N}])/iu;
const RE_LOAI_KHAC = /^loại khác(?![\p{L}\p{N}])/iu;

function boNgoacTron(s) {
  let out = String(s || '');
  for (let i = 0; i < 4; i += 1) {
    const next = out.replace(/\([^()]{0,200}\)/g, ' ');
    if (next === out) break;
    out = next;
  }
  return out;
}

function sachNhanTang(s) {
  return String(s || '')
    .normalize('NFC')
    .replace(/^[^:]+:\s*/, '')
    .replace(/^[-\s]+/, '')
    .replace(/^\d{2}\.\d{2}\.?\s*[-–—]?\s*/, '')
    .replace(/^[-\s]+/, '')
    .trim();
}

function laNhanBoPhanSach(text) {
  const sach = boNgoacTron(text).trim();
  if (!sach) return false;
  const cacVe = sach.split(';').map((x) => x.trim()).filter(Boolean);
  if (cacVe.some((ve) => RE_NHAN_BO_PHAN.test(ve))) return true;
  if (RE_KE_CA_BO_PHAN.test(sach)) return true;
  if (RE_VA_BO_PHAN_CUA.test(sach)) return true;
  return false;
}

/**
 * Kiểm tên hàng chính có đứng đầu là danh từ bộ phận (tiếng Việt/Trung) hoặc danh từ hạt nhân tiếng Anh
 * ở cuối cụm danh từ chính (head-final, trước giới từ with/for/of/in… hoặc dấu ngắt).
 */
function laTenBoPhanChinh(tenChinh) {
  const s = String(tenChinh || '').normalize('NFC').trim();
  if (!s) return false;
  if (RE_DAU_DANH_TU_BO_PHAN.test(s)) return true;
  const idx = s.search(RE_NGAT_CUM_EN);
  let end = idx >= 0 ? idx : s.length;
  while (end > 0 && RE_DAU_CAU_CUOI.test(s[end - 1])) end -= 1;
  const head = s.slice(0, end);
  return Boolean(head) && RE_DUOI_BO_PHAN_EN.test(head);
}

/**
 * Kiểm mã chọn thuộc nhánh máy móc/thiết bị/xe hoàn chỉnh Ch.84–90 (không phải nhóm/phân nhóm/dòng chuyên hoặc hỗn hợp bộ phận).
 * Dùng để chặn đường THEO_VAT_LIEU (7326/3926…) cho máy/xe hoàn chỉnh có mô tả khung/vỏ/tấm chắn (#3067).
 */
function laNhanhMayXeHoanChinh(rawHs) {
  const hs = nz(rawHs);
  if (!/^(?:8[4-9]|90)\d{4,6}$/.test(hs)) return false;
  const hs8 = (hs.length === 8 && TAX[hs]) ? hs : (vnLineFor(hs.slice(0, 6))?.hs || vnLineFor(hs.slice(0, 4))?.hs || null);
  if (!hs8) return false;
  const lv = (breadcrumbOf(hs8)?.levels || []).slice(2);
  if (!lv.length) return false;
  const nhom4 = boNgoacTron(sachNhanTang(lv[0]));
  const cacVeLv0 = nhom4.split(';').map((x) => x.trim()).filter(Boolean);
  if (cacVeLv0.length && cacVeLv0.every((ve) => RE_NHAN_BO_PHAN.test(ve))) return false;
  for (const rawLv of lv.slice(1)) {
    if (laNhanBoPhanSach(sachNhanTang(rawLv))) return false;
  }
  const dongVn = String(TAX[hs8]?.vn || '').normalize('NFC').replace(/^[-\s]+/, '').trim();
  if (laNhanBoPhanSach(dongVn)) return false;
  if (cacVeLv0.length && RE_NHAN_BO_PHAN.test(cacVeLv0[0]) && RE_LOAI_KHAC.test(dongVn)) return false;
  return true;
}

// Chỉ nhìn chữ về HÀNG (tên/công dụng/dạng hàng/tên gốc) — không nhìn tên nhóm biểu thuế: tên nhóm hay có
// "và các bộ phận của chúng" (73.23 đồ nhà bếp…) sẽ bắt nhầm hàng hoàn chỉnh thành bộ phận.
function isPartLike({ product, topHs, texts } = {}) {
  const form = lower(product?.form || '');
  if (RE_FORM_BO_PHAN.test(form)) return true;
  const tenChinh = [product?.nameVi, product?.nameEn, ...(Array.isArray(texts) ? texts : [])]
    .map((x) => String(x || '').normalize('NFC').trim())
    .find(Boolean) || '';
  if ((laNhanhMayXeHoanChinh(topHs) || RE_FORM_HOAN_CHINH.test(form)) && !laTenBoPhanChinh(tenChinh)) return false;
  const pool = [product?.nameVi, product?.nameEn, product?.purpose, ...(texts || [])].filter(Boolean).join(' | ').normalize('NFC');
  // Ngoài chương máy và xe, hàng CÓ cái đế, vỏ, khung… khác hàng LÀ cái đế, vỏ, khung: "Giày … đế ngoài cao su" không phải bộ phận (máy thật
  // 23/12: gợi ý mã hàng dệt 63079090 cho giày). Tên bộ phận phải đứng đầu tên hàng; chữ gọi thẳng "bộ phận", "phụ kiện" thì ở đâu cũng tính.
  if (!/^(?:8[4-9]|90)/.test(nz(topHs))) return laTenBoPhanChinh(tenChinh) || RE_FORM_BO_PHAN.test(pool);
  return PART_RE.test(pool);
}

/** Thuế + cờ theo mã (origin mặc định CN; ACFTA tôn trọng loại trừ "(-CN)") kèm cờ chính sách theo tên/công dụng (#243 mục 3.3). Mã 6 số → thue rỗng, ghi chú. */
function taxOf(hs, origin, product, now) {
  if (hs.length !== 8 || !TAX[hs]) return { thue: { mfn: null, acftaCn: null, acftaNoteVi: 'Chưa tới dòng 8 số — chọn dòng rồi tra thuế.', vat: null }, coChinhSach: { level: 'NONE', lineVi: null } };
  let t = null;
  try {
    t = buildTaxLookup(hs, {
      origin,
      ...(product?.nameVi ? { name: product.nameVi } : {}),
      ...(product?.purpose ? { purpose: product.purpose } : {}),
      ...(now !== undefined ? { now } : {}),
    });
  } catch { t = null; }
  const vatHienThi = quyetDinhVatHienThi(TAX[hs], now).taxVat;
  if (!t?.found) {
    const bvmtFallback = compactBvmtDetail(bvmtDetailOf(TAX[hs], ...(now !== undefined ? [{ now }] : [])));
    return {
      thue: {
        ...mfnChoPhuongAnKhai(hs, { baseRate: TAX[hs].mfn || null, ...(now !== undefined ? { now } : {}) }),
        acftaCn: null,
        acftaNoteVi: null,
        vat: vatHienThi,
        ...(bvmtFallback ? { bvmt: bvmtFallback } : {}),
      },
      coChinhSach: { level: 'NONE', lineVi: null },
    };
  }
  const fo = t.acfta?.forOrigin || null;
  const lines = Array.isArray(t.policyLines) ? t.policyLines : [];
  const first = lines.find((l) => l.level === 'BLOCKING') || lines.find((l) => l.level === 'NOTICE') || lines[0] || null;
  const dongTheoTen = lines.find((l) => l.reviewByName === true && l.text && l.text !== first?.text) || null;
  const bvmtCompact = t.bvmtDetail ? compactBvmtDetail(t.bvmtDetail) : null;
  return {
    thue: {
      mfn: t.mfnTemporary?.rate ?? t.taxNkPreferential ?? null,
      ...(t.mfnTemporary ? { mfnTemporary: t.mfnTemporary } : {}),
      ...(t.mfnTemporaryNote ? { mfnTemporaryNote: t.mfnTemporaryNote } : {}),
      acftaCn: fo && fo.eligible ? fo.rate : null,
      acftaNoteVi: fo?.noteVi ? clip(fo.noteVi, 160) : null,
      vat: t.taxVat ?? vatHienThi,
      ...(bvmtCompact ? { bvmt: bvmtCompact } : {}),
    },
    coChinhSach: {
      level: t.policyLevel || 'NONE',
      lineVi: first ? clip(first.text, 160) : null,
      ...(dongTheoTen ? { theoTenVi: clip(dongTheoTen.text, 160) } : {}),
    },
  };
}

let _headingNames = null;
/** Tên nhóm tiếng Việt (chu-giai-heading.json `ten_nhom`: "87.08 - Bộ phận và phụ kiện…") → bỏ tiền tố số. */
function headingNameVi(h4) {
  if (!_headingNames) _headingNames = loadJson(dataReadPath('chu-giai-heading.json'), {}); // #239: bản dùng chung
  const t = String(_headingNames[h4]?.ten_nhom || '').replace(/^\s*\d{2}\.\d{2}\s*[-–—]?\s*/, '').trim();
  return t || null;
}

function nameOf(hs) {
  const r = TAX[hs];
  if (!r) return null;
  const self = String(r.vn || '').replace(/^[-\s]+/, '').trim();
  // Dòng "Loại khác" tự nó vô nghĩa → ghép tên nhóm tiếng Việt (chú giải nhóm), không có thì tên WCO tiếng Anh.
  if (/^loại khác$/i.test(self)) {
    const c = breadcrumbOf(hs);
    return clip(`${headingNameVi(hs.slice(0, 4)) || c?.subheadingEn || c?.headingEn || `Nhóm ${hs.slice(0, 4)}`} — Loại khác`, 120);
  }
  return clip(self, 120);
}

/** Chọn dòng 8 số VN cho một phân nhóm 6 số / nhóm 4 số (nguồn ngoài chỉ cho tới 6 số): duy nhất → lấy; nhiều → dòng cuối ("Loại khác"), ghi chú NV chọn dòng. */
function vnLineFor(prefix) {
  const codes = Object.keys(TAX).filter((k) => k.startsWith(prefix)).sort();
  if (!codes.length) return null;
  return { hs: codes[codes.length - 1], exact: codes.length === 1, count: codes.length };
}

function makeOption(hs, kind, fields, origin, product, now) {
  const tax = taxOf(hs, origin, product, now);
  return {
    hs, nameVi: nameOf(hs) || fields.nameVi || null, kind,
    canCuVi: clip(fields.canCuVi, 300), dieuKienVi: clip(fields.dieuKienVi, 300),
    ruiRo: fields.ruiRo, ruiRoVi: clip(fields.ruiRoVi, 300),
    thue: tax.thue, coChinhSach: tax.coChinhSach, khuyenNghi: Boolean(fields.khuyenNghi),
  };
}

const chuanSoTb = (s) => String(s || '').replace(/\s+/g, '').toUpperCase();

/** Ánh xạ số hiệu TB mới -> danh sách số hiệu TB cũ đã bị thay thế cho một mã đích `maMoi`. */
function banDoThayTheTheoMoi(tienLeBiThay, maMoi) {
  const map = new Map();
  const list = [];
  for (const b of Array.isArray(tienLeBiThay) ? tienLeBiThay : []) {
    if (!b || b.maMoi !== maMoi) continue;
    list.push(b);
    const k = chuanSoTb(b.soHieuMoi);
    if (!k) continue;
    if (!map.has(k)) map.set(k, []);
    if (b.soHieuCu && !map.get(k).includes(b.soHieuCu)) map.get(k).push(b.soHieuCu);
  }
  return { map, list };
}

/** Tóm tắt chuỗi số hiệu tiền lệ trái chiều/thay thế (giữ đủ ánh xạ `(thay ...)` khi nhiều TB cũ trỏ về cùng mã). */
function tomTatTienLeCanhTranh(ct, topHs) {
  const dau = ct?.nhomCanhTranh?.[0];
  if (!dau) return '';
  const { map } = banDoThayTheTheoMoi(ct.tienLeBiThay, dau.hs);
  const ds = (dau.tienLe || []).slice(0, 5).map((t) => {
    const cuList = map.get(chuanSoTb(t.soHieu));
    return cuList?.length ? `${t.soHieu} (thay ${cuList.join(', ')})` : t.soHieu;
  });
  const cungNhom = dau.cungNhom === true || dau.nhom4 === nz(topHs).slice(0, 4);
  if (cungNhom) {
    return `Có tiền lệ thay thế cùng nhóm ${dau.nhom4} sang ${dau.hs} (${ds.join(', ')}) — cần đối chiếu trước khi khai.`;
  }
  return `Có tiền lệ nhóm cạnh tranh trái chiều sang ${dau.hs} (${ds.join(', ')}) — cần đối chiếu trước khi khai.`;
}

/** (a) mã máy chọn. */
function chosenOption(top, { decision, review, origin, product, now, status = null, girRulesApplied = null, antiPatternWarnings = null, confusionHighAlert = null, altPrecedentUncontrasted = false, competingPrecedents = null, ruiRoOverride = null, ruiRoViOverride = null } = {}) {
  const hs = nz(top.hs);
  const conds = Array.isArray(top.conditions) ? top.conditions : [];
  const met = conds.filter((c) => String(c.status).toUpperCase() === 'MET').map((c) => c.fact);
  const unknown = conds.filter((c) => String(c.status).toUpperCase() === 'UNKNOWN').map((c) => c.fact);
  const dieuKien = [met.length ? `Đã kiểm: ${met.join('; ')}` : '', unknown.length ? `Cần xác nhận: ${unknown.join('; ')}` : ''].filter(Boolean).join('. ') || 'Theo lập luận máy đã nêu.';
  const conf = Number(top.confidence) || 0;
  const reviewNeeded = Boolean(review?.needed);
  const coCanhBaoCanhTranh = Array.isArray(antiPatternWarnings)
    && antiPatternWarnings.some((w) => String(w?.id || w?.ma || '') === 'TIEN_LE_NHOM_CANH_TRANH_TRAI_CHIEU');
  const coTienLeCanhTranh = Boolean(competingPrecedents?.coTraiChieu) || coCanhBaoCanhTranh;
  const ghiChuCanhTranh = competingPrecedents?.coTraiChieu
    ? tomTatTienLeCanhTranh(competingPrecedents, hs)
    : (coCanhBaoCanhTranh ? 'Có tiền lệ nhóm cạnh tranh trái chiều cùng năm hoặc mới hơn — cần chuyên viên đối chiếu trước khi khai.' : '');
  let ruiRo = 'THAP'; let ruiRoVi = 'Máy chốt đủ căn cứ, không có cờ xem lại.';
  if (hs.length < 8) { ruiRo = 'CAO'; ruiRoVi = 'Mới tới phân nhóm 6 số — còn thiếu dữ kiện để chọn dòng 8 số.'; }
  else if (decision === 'HOI') { ruiRo = 'CAO'; ruiRoVi = 'Máy còn phải hỏi thêm dữ kiện về hàng.'; }
  else if (coTienLeCanhTranh) { ruiRo = 'VUA'; ruiRoVi = clip(ghiChuCanhTranh, 280); }
  else if (confusionHighAlert) { ruiRo = 'VUA'; ruiRoVi = clip(`Có cảnh báo cặp mã dễ nhầm mức cao (${confusionHighAlert.id || 'HIGH'}${confusionHighAlert.verified ? '' : ', chưa duyệt, chỉ tham khảo'}) — cần đối chiếu trước khi khai.`, 200); }
  else if (altPrecedentUncontrasted) { ruiRo = 'VUA'; ruiRoVi = 'Có ứng viên mang tiền lệ TB-TCHQ chưa đối chiếu bằng dữ kiện hàng — cần chuyên viên kiểm tra.'; }
  else if (decision === 'DE_XUAT' || reviewNeeded) { ruiRo = 'VUA'; ruiRoVi = reviewNeeded ? clip(`Có cờ xem lại: ${(review.reasons || [])[0] || 'chuyên viên đối chiếu'}`, 200) : 'Máy đề xuất — chưa chốt cuối, người khai/chuyên viên đối chiếu trước khi áp.'; }
  else if (status && status !== 'RESOLVED_BY_TABLE') { ruiRo = 'VUA'; ruiRoVi = 'Chưa chốt bằng bảng quyết định đã duyệt — đang ở trạng thái chờ xác nhận.'; }
  else if (Array.isArray(girRulesApplied) && laGirChiLlmThap(girRulesApplied)) { ruiRo = 'VUA'; ruiRoVi = 'Căn cứ GIR mới ở mức mô hình tự khai (LLM_ASSERTED, độ tin thấp) — cần chuyên viên kiểm chứng.'; }
  else if (status && coDieuKienChuaRo(top)) { ruiRo = 'VUA'; ruiRoVi = 'Còn điều kiện phân loại chưa được chứng minh đạt — chưa đủ căn cứ rủi ro thấp.'; }
  else if (status && Array.isArray(antiPatternWarnings) && antiPatternWarnings.length > 0) { ruiRo = 'VUA'; ruiRoVi = clip(`Có cảnh báo cần kiểm lại: ${antiPatternWarnings[0]?.description || 'xem antiPatternWarnings'}`, 200); }
  else if (conf < 75) { ruiRo = 'VUA'; ruiRoVi = `Độ tin ${conf} trên 100 — dưới ngưỡng chốt.`; }
  if (ruiRoOverride) ruiRo = ruiRoOverride;
  if (ruiRoViOverride) ruiRoVi = ruiRoViOverride;
  if (coTienLeCanhTranh) {
    if (ruiRo === 'THAP') ruiRo = 'VUA';
    if (ghiChuCanhTranh && !String(ruiRoVi || '').includes(competingPrecedents?.nhomCanhTranh?.[0]?.hs || 'tiền lệ nhóm cạnh tranh')) {
      ruiRoVi = ruiRoVi ? clip(`${ghiChuCanhTranh} ${ruiRoVi}`, 300) : clip(ghiChuCanhTranh, 300);
    }
  }
  // Bảng quyết định ĐÃ DUYỆT ghi đè mã AI → nói rõ nguồn căn cứ; nếu nhận girRulesApplied đã lọc chỉ gắn nhãn GIR đã kiểm chứng (#3144 mục 2).
  let prefix = '';
  if (top.resolverOverride) {
    prefix = `Bảng quyết định đã duyệt${top.resolverOverride.from ? ` (ghi đè ${top.resolverOverride.from})` : ''}: `;
  } else if (Array.isArray(girRulesApplied)) {
    const verifiedIds = girRulesApplied
      .filter((g) => g && (g.basis === 'RULE_TABLE' || g.basis === 'DETERMINISTIC'))
      .map((g) => g.rule || g.ruleKey || g.id)
      .filter(Boolean);
    if (verifiedIds.length) {
      prefix = `${verifiedIds.join('; ')}: `;
    } else if (girRulesApplied.length) {
      const refIds = girRulesApplied.map((g) => g.rule || g.ruleKey || g.id).filter(Boolean);
      prefix = refIds.length ? `GIR tham khảo (${refIds.join('; ')}, mô hình tự khai — chưa kiểm chứng): ` : '';
    }
  } else if (top.gir) {
    prefix = `${top.gir}: `;
  }
  return makeOption(hs, 'CHON', {
    canCuVi: `${prefix}${top.reason || 'mã máy chọn'}`,
    dieuKienVi: dieuKien, ruiRo, ruiRoVi, khuyenNghi: true,
  }, origin, product, now);
}

/** (b) mã cùng nhóm / (AI loại) khác nhóm từ results[1..] + dossier.alternatives. */
function alternativeOptions(top, results, dossier, origin, product, now) {
  const topHs = nz(top.hs); const h4 = topHs.slice(0, 4);
  const seen = new Set([topHs]);
  const biLoaiSaiNhanh = new Set();
  const out = [];
  const pool = [
    ...(Array.isArray(results) ? results.slice(1) : []).map((r) => ({ hs: nz(r.hs), why: r.reason, src: r.source, tieuChiPhanBietVi: r.tieuChiPhanBietVi || null })),
    ...(Array.isArray(dossier?.alternatives) ? dossier.alternatives : []).map((a) => ({ hs: nz(a.hs), why: a.reason || a.whyNot, src: 'engine-loop:alt', tieuChiPhanBietVi: a.tieuChiPhanBietVi || null })),
  ];
  for (const a of pool) {
    if (a.hs.length < 6 || seen.has(a.hs)) continue;
    if (a.hs.length === 8 && !TAX[a.hs]) continue;
    if (a.hs.length === 6 && !Object.keys(TAX).some((k) => k.startsWith(a.hs))) continue;
    const same = a.hs.slice(0, 4) === h4;
    // #725-46: mã do luật tất định trước khi chốt đưa lên (lib/kiem-truoc-chot.js) — máy nghi, không phải AI cân nhắc rồi loại.
    const mayDeXuat = String(a.src || '').startsWith('kiem-truoc-chot:');
    // #2957 mục 2: loại mã thay thế mà lý do AI gán mâu thuẫn cứng với nhánh vật liệu/dạng hàng trong cây biểu thuế.
    if (!mayDeXuat) {
      if (biLoaiSaiNhanh.has(a.hs) && !String(a.why || '').trim()) continue;
      let f = null;
      try { f = kiemLyDoLoai({ hs: a.hs, reason: a.why }); } catch { f = null; }
      if (f?.saiNhanhCay === true) { biLoaiSaiNhanh.add(a.hs); continue; }
    }
    seen.add(a.hs);
    const srcVi = a.src === 'suggest' ? 'cửa đối chiếu'
      : a.src === 'decision-table-advisory' ? 'bảng quyết định (chưa duyệt)'
      : a.src === 'kiem-truoc-chot:tien-le-canh-tranh' ? 'Máy đề nghị xem (tiền lệ nhóm cạnh tranh trái chiều)'
      : a.src === 'kiem-truoc-chot:tien-le' ? 'Máy đề nghị xem (tiền lệ cùng loại hàng)'
      : a.src === 'kiem-truoc-chot:loai-khac' ? 'Máy đề nghị xem (luật "Loại khác" bị trừ)' : 'AI vòng 2';
    const opt = makeOption(a.hs, same ? 'CUNG_NHOM' : 'KHAC', {
      canCuVi: mayDeXuat ? `${srcVi}: ${a.why || ''}` : `${srcVi} đã cân nhắc${a.why ? `: ${a.why}` : ''}`,
      dieuKienVi: a.tieuChiPhanBietVi
        || (same ? `Cùng nhóm ${h4}, khác dòng — chọn khi dữ kiện phân định dòng 8 số nghiêng về mã này.` : `Khác nhóm với mã chọn — chỉ khi chú giải nhóm ${a.hs.slice(0, 4)} mô tả hàng cụ thể hơn (quy tắc 3(a) của GIR).`),
      ruiRo: 'VUA', ruiRoVi: mayDeXuat ? 'Máy nghi mã chốt sai (luật từ khoá / tiền lệ — tín hiệu, không phải căn cứ GIR); chuyên viên đối chiếu tên dòng nguyên văn với hàng.'
        : same ? 'Khác dòng 8 số trong cùng nhóm — sai dòng ít bị truy thu thuế nhưng vẫn là khai sai mã.' : 'Khác nhóm — máy đã loại; chỉ dùng khi chuyên viên có căn cứ chú giải ngược lại.',
    }, origin, product, now);
    if (mayDeXuat) opt._mayDeXuat = true;
    out.push(opt);
  }
  return out;
}

/** (b2) Phương án từ tiền lệ nhóm cạnh tranh hoặc TB thay thế cùng nhóm (#3143 Tầng 2 — không tự ghi đè mã chọn). */
function competingPrecedentOptions(top, { results, product, partTexts, origin, now }) {
  const topHs = nz(top.hs);
  if (topHs.length !== 8) return { options: [], ct: null };
  const tenHang = product?.nameVi || (Array.isArray(partTexts) ? partTexts.find(Boolean) : '') || '';
  const moTa = [product?.nameVi, product?.purpose, product?.nameEn, ...(Array.isArray(partTexts) ? partTexts : [])].filter(Boolean).join('. ');
  if (!tenHang && !moTa) return { options: [], ct: null };
  const ct = timTienLeTraiChieuNhomCanhTranh(topHs, { tenHang: tenHang || moTa, moTa: moTa || tenHang }, (Array.isArray(results) ? results : []).map((r) => r.hs));
  if (!ct?.coTraiChieu) return { options: [], ct };
  const options = [];
  for (const item of (ct.nhomCanhTranh || []).slice(0, 2)) {
    if (!item?.hs || item.hs === topHs || !TAX[item.hs]) continue;
    const cungNhom = item.cungNhom === true || item.nhom4 === topHs.slice(0, 4);
    const { map, list } = banDoThayTheTheoMoi(ct.tienLeBiThay, item.hs);
    const dsTb = (item.tienLe || []).slice(0, 5).map((t) => {
      const cuList = map.get(chuanSoTb(t.soHieu));
      return cuList?.length ? `${t.soHieu} (thay ${cuList.join(', ')})` : t.soHieu;
    }).join(', ');
    const namLabel = item.maxYear ? ` (${item.maxYear})` : '';
    const thayNote = list.length === 1
      ? ` — lưu ý ${list[0].soHieuCu} tại ${list[0].maCu} đã bị ${list[0].soHieuMoi} thay thế sang ${list[0].maMoi}`
      : (list.length > 1 ? ` — lưu ý ${list.length} TB cũ tại ${list[0].maCu} đã bị thay thế sang ${list[0].maMoi}` : '');
    const nhanCanCu = cungNhom
      ? `Tiền lệ thay thế cùng nhóm ${item.nhom4}${namLabel}`
      : `Tiền lệ nhóm cạnh tranh trái chiều${namLabel}`;
    const dieuKienMacDinh = cungNhom
      ? `Cùng nhóm ${item.nhom4} — đối chiếu tiêu đề phân nhóm và mô tả nguyên văn dòng ${item.hs} với ${topHs}.`
      : `Đối chiếu chú giải nhóm ${item.nhom4} với nhóm ${topHs.slice(0, 4)} theo bản chất và điều kiện sử dụng thực tế của hàng.`;
    const ruiRoMacDinh = cungNhom
      ? 'Tiền lệ đã được Hải quan sửa đổi/thay thế sang dòng khác trong cùng nhóm — chuyên viên đối chiếu mô tả dòng 8 số và dữ kiện kỹ thuật của hàng trước khi khai.'
      : 'Tiền lệ nhóm cạnh tranh cùng năm hoặc mới hơn trái chiều với mã đang chọn — chuyên viên đối chiếu chú giải và dữ kiện thực tế của hàng trước khi khai.';
    options.push(makeOption(item.hs, cungNhom ? 'CUNG_NHOM' : 'KHAC', {
      canCuVi: `${nhanCanCu}: ${dsTb}${thayNote}.`,
      dieuKienVi: item.tieuChiPhanBietVi || dieuKienMacDinh,
      ruiRo: 'VUA',
      ruiRoVi: ruiRoMacDinh,
    }, origin, product, now));
  }
  return { options, ct };
}

/** (c) đường phân loại theo vật liệu. */
function materialOptions(top, { product, materialTexts, partTexts, origin, now }) {
  const topHs = nz(top.hs); const h4 = topHs.slice(0, 4);
  const t = materialTable();
  if ((t.generalUseHeadings?.list || []).includes(h4)) return []; // mã chọn đã là bộ phận công dụng chung → đường vật liệu chính là đường đã chọn
  const mat = detectMainMaterial([product?.material, product?.evidence?.material, ...(materialTexts || [])]);
  if (!mat) return [];
  if (!isPartLike({ product, topHs, texts: partTexts })) return [];
  const crumb = breadcrumbOf(topHs);
  const section = crumb?.sectionCode || null;
  const ruleKey = h4.slice(0, 2) === '90' ? '90' : section;
  const rule = (ruleKey && t.sectionRules?.[ruleKey]) || t.sectionRules?.default || { ruiRo: 'VUA', ruiRoVi: '' };
  const out = [];
  const pool = [product?.nameVi, product?.purpose, product?.nameEn, ...(partTexts || [])].filter(Boolean).join(' | ');
  for (const h of mat.headings) {
    if (h.heading4 === h4) continue; // mã chọn đã nằm trong nhóm vật liệu này
    if (h.onlyWhenVi && !new RegExp(h.onlyWhenVi, 'i').test(pool)) continue;
    const hs = TAX[h.hs] ? h.hs : (vnLineFor(h.heading4)?.hs || null);
    if (!hs) continue;
    out.push(makeOption(hs, 'THEO_VAT_LIEU', {
      nameVi: h.nameVi,
      canCuVi: `Vật liệu chính: ${mat.nameVi} ("${clip(mat.keyword, 30)}"). ${h.canCuVi}`,
      dieuKienVi: h.dieuKienVi,
      ruiRo: rule.ruiRo, ruiRoVi: rule.ruiRoVi,
    }, origin, product, now));
  }
  return out;
}

/** (d) nguồn khác nhóm: NCC tự khai, made-in-china, tiền lệ Oz. */
function externalOptions(top, { dossier, gathered, origin, product, now }) {
  const topHs = nz(top.hs); const h4 = topHs.slice(0, 4);
  const out = [];
  const sup = dossier?.supplier;
  if (sup?.hs6 && sup.heading4 && sup.heading4 !== h4) {
    const line = vnLineFor(sup.hs6) || vnLineFor(sup.heading4);
    if (line) out.push(makeOption(line.hs, 'KHAC', {
      canCuVi: `Nhà cung cấp tự khai HS ${sup.hs6}${sup.source ? ` (${sup.source})` : ''} — mã gốc ${sup.code}, 6 số đầu theo HS quốc tế, đuôi là mã TQ.`,
      dieuKienVi: line.exact ? 'Dòng VN duy nhất của phân nhóm NCC khai.' : `Phân nhóm NCC khai có ${line.count} dòng VN — chuyên viên chọn dòng; mã ghi là dòng "Loại khác".`,
      ruiRo: 'VUA', ruiRoVi: 'NCC tự khai, có thể sai — chỉ là nguồn kiểm chứng; chọn khác nhóm với máy phải đối chiếu chú giải hai nhóm.',
    }, origin, product, now));
  }
  const mic = dossier?.mic;
  if (mic?.consensus?.heading4 && mic.consensus.heading4 !== h4 && !out.some((o) => o.hs.startsWith(mic.consensus.heading4))) {
    const hs6s = (mic.pages || []).map((p) => nz(p.hsCode).slice(0, 6)).filter((c) => c.length === 6 && c.startsWith(mic.consensus.heading4));
    const common = [...hs6s.reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const line = (common && vnLineFor(common)) || vnLineFor(mic.consensus.heading4);
    if (line) out.push(makeOption(line.hs, 'KHAC', {
      canCuVi: `${mic.consensus.shops || 'Nhiều'} shop trên made-in-china cùng ghi nhóm ${mic.consensus.heading4} (truy vấn "${clip(mic.query, 40)}").`,
      dieuKienVi: line.exact ? 'Dòng VN duy nhất của phân nhóm.' : `Nhóm có ${line.count} dòng VN — chuyên viên chọn dòng.`,
      ruiRo: 'VUA', ruiRoVi: 'Mã do shop TQ tự ghi — tham khảo, không phải phán quyết.',
    }, origin, product, now));
  }
  const byHead = new Map();
  for (const o of gathered?.ozPrecedents || []) {
    const hs = nz(o.hs);
    if ((o.cov ?? 0) < 75 || hs.length !== 8 || !TAX[hs] || hs.slice(0, 4) === h4) continue;
    const cur = byHead.get(hs) || { hs, oz: 0, name: o.name };
    cur.oz += o.oz || 1; byHead.set(hs, cur);
  }
  const lead = [...byHead.values()].sort((a, b) => b.oz - a.oz)[0];
  if (lead && lead.oz >= 3 && !out.some((o) => o.hs === lead.hs)) {
    out.push(makeOption(lead.hs, 'KHAC', {
      canCuVi: `Tiền lệ Oz: ${lead.oz} tờ khai đã thông quan mã ${lead.hs} — "${clip(lead.name, 80)}".`,
      dieuKienVi: 'Hàng thật giống tờ khai cũ (cùng bản chất, vật liệu, công dụng).',
      ruiRo: 'VUA', ruiRoVi: 'Tờ khai đã thông quan không phải phán quyết phân loại — chú giải vẫn thắng tiền lệ.',
    }, origin, product, now));
  }
  return out;
}

/**
 * buildDeclarationOptions({ top, results, dossier, gathered, origin, review, materialTexts, partTexts, now })
 *   top: results[0] (hs, reason, confidence, gir?, conditions?) — không có → [].
 *   dossier: { product, decision, alternatives[{hs, whyNot|reason}], supplier, mic } (engine-loop) — tuỳ chọn.
 *   gathered: { ozPrecedents[{hs, name, oz, cov}] } — tuỳ chọn. materialTexts: chữ bổ sung để dò vật liệu
 *   (ô chất liệu, thông số) sau product.material; partTexts: chữ để nhận ra hàng là bộ phận/tấm/vỏ (tên gốc).
 * Trả ≤ 4 phương án, đúng 1 khuyenNghi (mã chọn). Thứ tự ưu tiên khi cắt: chọn → cùng nhóm → vật liệu → khác.
 */
function buildDeclarationOptions({ top, results = [], dossier = null, gathered = null, origin = 'CN', review = null, materialTexts = [], partTexts = [], now, status = null, girRulesApplied = null, antiPatternWarnings = null, confusionHighAlert = null, altPrecedentUncontrasted = false, ruiRoOverride = null, ruiRoViOverride = null } = {}) {
  if (!top || nz(top.hs).length < 6) return [];
  const product = dossier?.product || null;
  const decision = String(dossier?.decision || '').toUpperCase();
  const safe = (fn) => { try { return fn(); } catch { return []; } };
  let comp = { options: [], ct: null };
  try { comp = competingPrecedentOptions(top, { results, product, partTexts, origin, now }); } catch { comp = { options: [], ct: null }; }
  let chosen; try { chosen = chosenOption(top, { decision, review, origin, product, now, status, girRulesApplied, antiPatternWarnings, confusionHighAlert, altPrecedentUncontrasted, competingPrecedents: comp.ct, ruiRoOverride, ruiRoViOverride }); } catch { return []; }
  const alts = safe(() => alternativeOptions(top, results, dossier, origin, product, now));
  const mats = safe(() => materialOptions(top, { product, materialTexts, partTexts, origin, now }));
  const ext = safe(() => externalOptions(top, { dossier, gathered, origin, product, now }));
  const compSameGroup = (comp.options || []).filter((o) => o.kind === 'CUNG_NHOM');
  const compOther = (comp.options || []).filter((o) => o.kind !== 'CUNG_NHOM');
  const sameGroup = [...compSameGroup, ...alts.filter((a) => a.kind === 'CUNG_NHOM')];
  const altsKhac = alts.filter((a) => a.kind === 'KHAC');
  const altsMayDeXuatKhac = altsKhac.filter((a) => a._mayDeXuat === true);
  const altsThuongKhac = altsKhac.filter((a) => !a._mayDeXuat);
  const other = [...compOther, ...altsMayDeXuatKhac, ...altsThuongKhac, ...ext];
  // AI vòng 2 đã cân nhắc đúng mã của đường vật liệu/nguồn ngoài/tiền lệ cạnh tranh rồi loại → giữ phương án đó, ghi thêm lý do AI loại.
  for (const m of [...(comp.options || []), ...mats, ...ext]) {
    const dup = alts.find((a) => a.hs === m.hs);
    if (dup) m.ghiChuVi = clip(dup.canCuVi, 200);
  }
  for (const a of alts) delete a._mayDeXuat;
  const ordered = [chosen, sameGroup[0], mats[0], other[0], mats[1], sameGroup[1], ...other.slice(1), ...sameGroup.slice(2)].filter(Boolean);
  const seen = new Set();
  return ordered.filter((o) => (seen.has(o.hs) ? false : (seen.add(o.hs), true))).slice(0, MAX_OPTIONS);
}

module.exports = { buildDeclarationOptions, detectMainMaterial, isPartLike, laNhanhMayXeHoanChinh, laTenBoPhanChinh, materialTable };
