/**
 * lib/dau-ra-khach.js — MỘT chỗ bỏ số đo và dấu vết nội bộ khỏi phản hồi của các cổng gọi AI (#3233, thẻ d2).
 *
 * Trước bản này mỗi cổng tự đính tên mô hình, mốc giờ từng pha, trần token, phiên bản câu lệnh vào thân trả về,
 * rồi Cổng OZ chuyển nguyên văn tới khách. Bên nhận không dùng trường nào trong số đó; người đo (khoá quản trị
 * HS_API_TOKEN, khoá nội bộ HS_INTERNAL_CALLERS) thì vẫn cần, nên lọc theo NGƯỜI GỌI, ngay trước khi gửi.
 *
 * Bộ đệm, kho đáp án, nhật ký và lượt chạy bóng vẫn giữ bản đủ: hàm này không sửa đối tượng gốc.
 * `usage` không thuộc phần bị bỏ: khoá dịch vụ dùng nó để tính phí và ghi mô hình (Cổng tự gỡ trước khi giao khách).
 */
const { serviceCaller, laNoiBoOz, getBearerToken, isApiTokenConfigured } = require('./auth');

/** Khoá chỉ phục vụ đo đạc; không khoá nào nằm trong hợp đồng với bên nhận. */
const KHOA_NOI_BO = new Set([
  'phases', 'llmModel', 'enrichModel', 'promptVersion', 'promptVariant', 'decisionLlmGoc', 'embedPool', 'timWeb',
  'sourceFile', 'contributor', // tiền lệ: tệp trong kho và tên máy đã nhập; số thông báo, ngày, đường dẫn văn bản thì giữ
  'phieu', // hồ sơ mã: phiếu của từng mô hình đã đọc
  'ozCount', // số lần OZ đã khai mã đó: chuyện làm ăn của OZ, chỉ khoá nội bộ (ERP) dùng
]);
/**
 * Phần chép lại của kết quả phân loại (thẻ d3): nội dung đã có ở `results[]`, `missing[]` hoặc `dossier.product`; bên nhận đã rà
 * (Cổng, ERP, bot Zalo) không đọc; hai trường ERP có đọc thì giữ (xem dưới). `explanatoryNote` là chữ AI chưa kiểm, không làm căn cứ được nên không gửi khách.
 */
const KHOA_CHEP_LAI = new Set(['queryUnderstanding', 'explanatoryNote']);
const KHOA_CHEP_LAI_TRONG = {
  dossier: new Set(['verify', 'unknowns', 'conditions']), // giữ `hypotheses`, `alternatives`: ERP dựng khung "Căn cứ từng bước 4, 6, 8 số" từ hai trường này
  soTay: new Set(['viTri']), // vị trí trong cây: đã có ở /api/tree
};
/** Chưa có mã thì chưa có gì để làm căn cứ: chỉ gửi trạng thái, văn bản, lưu ý; không chép lại các bước và điều khoản ở từng lượt hỏi. */
const CHUA_CO_MA = new Set(['NEED_FACTS', 'NO_CANDIDATES', 'NEEDS_EXPERT']);
/** Mốc giờ: ms, tranMs, totalMs, msTimWeb… — chỉ bỏ khi giá trị là SỐ. */
const RE_KHOA_MOC_GIO = /^(?:ms|ms[A-Z]\w*|\w+Ms)$/;
/** Tên nhà cung cấp chỉ bị soi trong chữ BÁO LỖI, không soi chữ mô tả hàng (Hermes, Gemini còn là nhãn hàng thật). */
const RE_TEN_MO_HINH = /minimax|gemini|deepseek|openrouter|hermes|qwen|gemma|claude|openai|gpt-|9router|ollama|(?:^|[^a-z0-9])(?:glm|z[._]?ai)(?![a-z])/i;
/** Chữ của một câu người viết: từ thuần chữ (có thể có gạch nối), hoặc số kèm đơn vị viết hoa ("3 MB", "512KB"). */
const RE_TU_CUA_CAU = /^(?:\p{L}+(?:-\p{L}+)*|\d[\d.,]*[A-Z]{0,3})$/u;
const RE_CHU_NOI_LUNG = /\p{Ll}\p{Lu}/u; // maxTokens, tenHang: tên trong mã

/** Tên tệp dữ liệu trong căn cứ → tên nguồn người khai đọc được. Thứ tự từ cụ thể tới chung. */
const TEN_NGUON = [
  ['chu-giai-heading', 'Chú giải chi tiết nhóm HS 2022'],
  ['chu-giai-chuong', 'Chú giải Phần và Chương HS 2022'],
  ['so-tay/', 'Sổ tay chú giải HS 2022'],
  ['luat-goc/', 'Kho luật gốc HS 2022'],
  ['precedents', 'Thông báo kết quả phân loại (TB-TCHQ)'],
  ['wco-op', 'Tuyển tập ý kiến phân loại WCO'],
  ['wco-hs-international', 'Danh mục HS của WCO'],
  ['trade-synonyms', 'Từ điển tên thương mại OZ'],
  ['confusion-pairs', 'Bảng cặp mã dễ nhầm OZ'],
  ['conflict', 'Bảng cặp mã dễ nhầm OZ'],
  ['thue-tam-thoi', 'Thuế suất MFN tạm thời đang áp dụng'],
  ['acfta', 'Biểu thuế ACFTA'],
  ['declaration-fields', 'Danh mục trường phải khai theo nhóm hàng'],
  ['tax.json', 'Biểu thuế xuất nhập khẩu'],
];
const RE_LA_TEP = /^(?:data|lib|scripts|api|legacy|tests|so-tay)\/.*\.(?:jsonl?|m?js|py|csv)(?:#.*)?$/;
const RE_TEP_DU_LIEU = /^[\w-]+\.json(?:#.*)?$/; // tên trần, chỉ nhận khi có trong TEN_NGUON

/** Lời kể chuyện nhập kho: ghi chú ý kiến WCO của `lib/legal-basis.js`, nhãn nguồn của `data/luat-goc/wco.jsonl`. */
const RE_CHUYEN_NHAP_KHO = / do OCR làm rơi tiêu đề| \(đang khôi phục tiêu đề mã bị OCR làm rơi\)|, OCR tiếng Anh/g;

/** Lời giải thích trong từ điển tên thương mại: dẫn biểu thuế trước, nhật ký sửa lỗi (số phiếu, lần đo) theo sau. Khách chỉ nhận phần dẫn. */
const KHOA_LOI_GIAI = new Set(['sourceVi', 'whyVi', 'reasonVi']);
const RE_NHAT_KY = /\bOZV\b|#\d{3}|\bCEO\b|\bprod\b|\bNEED_FACTS\b|earlyExit|[Tt]hực địa|Ca thật/;
function boNhatKy(chu) {
  const cho = chu.search(RE_NHAT_KY);
  if (cho < 0) return chu;
  const dau = chu.slice(0, cho);
  return dau.slice(0, Math.max(0, dau.lastIndexOf('. ') + 1, dau.lastIndexOf('» ') + 1, ...['; ', ' — ', ' ('].map((d) => dau.lastIndexOf(d)))).trim();
}

/** `data/tax.json#64041190` → `Biểu thuế xuất nhập khẩu, mục 64041190`. Chữ không chứa tên tệp trả nguyên. */
function tenNguonDocDuoc(chu) {
  if (!/\.(?:json|m?js|py|csv)| OCR /.test(chu)) return chu;
  return chu.replace(RE_CHUYEN_NHAP_KHO, '').replace(/[^\s(),;"'`«»[\]]+/g, (ca) => {
    const cham = /[.…]$/.exec(ca)?.[0] || ''; const tu = cham ? ca.slice(0, -1) : ca; // dấu cuối câu không thuộc tên tệp
    const ten = TEN_NGUON.find(([khoa]) => tu.includes(khoa))?.[1];
    if (!RE_LA_TEP.test(tu) && !(ten && RE_TEP_DU_LIEU.test(tu))) return ca; // "Node.js", "file.csv" là chữ của khách
    const ma = /#(\d{2,8})\b/.exec(tu)?.[1];
    return `${ten || 'Dữ liệu OZ'}${ma ? `, mục ${ma}` : ''}${cham}`;
  });
}

const laObj = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x) && typeof x.toJSON !== 'function';

/** Mã lỗi máy đọc: chỉ giữ dạng CHU_HOA không mang tên nhà cung cấp; lời lỗi thô thành LLM_FAILED. */
const maLoi = (ma) => (/^[A-Z][A-Z0-9_]{2,60}$/.test(String(ma)) && !RE_TEN_MO_HINH.test(ma) ? ma : 'LLM_FAILED');
/** `retryable` giữ lại: Cổng dựa vào nó để báo khách "bản tạm, nên gọi lại". */
const gonLoi = (loi) => (laObj(loi) ? { code: maLoi(loi.code), ...(typeof loi.retryable === 'boolean' ? { retryable: loi.retryable } : {}) } : maLoi(loi));
const LOI_CHUNG = 'Dịch vụ đang lỗi, thử lại sau ít phút.';
/**
 * Câu do người viết cho người đọc: có chữ tiếng Việt và MỌI từ đều là từ thường. Đường dẫn, địa chỉ, khoá, tên biến, tên tham số, lời ngoại lệ
 * ghép vào câu tiếng Việt đều có ít nhất một từ không phải từ thường, nên không phải kể tên từng dạng rò.
 */
const laCauThuong = (chu) => /[À-ỹ]/.test(chu) && chu.length <= 300 && !RE_TEN_MO_HINH.test(chu)
  && chu.split(/\s+/).every((t) => { const tu = t.replace(/^[("'“«]+|[)"'”».,;:!?…]+$/g, ''); return !tu || /^[—–&+-]$/.test(tu) || (RE_TU_CUA_CAU.test(tu) && !RE_CHU_NOI_LUNG.test(tu)); });
/**
 * Lời báo lỗi khi máy hỏng (5xx, hoặc lỗi nằm trong thân 200): chỉ qua câu thường, hoặc nhãn ngắn ở `error` ("Classify failed", "NO_PRIVATE_LLM").
 * Thay chứ không bỏ trường, vì Cổng coi thân lỗi có `detail` là lỗi ứng dụng (không tự gọi lại).
 */
const chuLoi = (chu, nhanNgan = false) => (laCauThuong(chu) || (nhanNgan && /^[A-Za-z][\w ,'()-]{0,79}$/.test(chu) && !RE_TEN_MO_HINH.test(chu)) ? chu : LOI_CHUNG);

/** Bỏ phần chép lại ở mọi khối mang kết quả phân loại (thân chính, hoặc `ketQuaPhanLoai` trong soát tờ khai). */
function boChepLai(x) {
  if (!Array.isArray(x.results) || typeof x.status !== 'string') return x;
  const bo = (o, khoa) => Object.fromEntries(Object.entries(o).filter(([k]) => !khoa.has(k)));
  const ra = bo(x, KHOA_CHEP_LAI);
  for (const [k, khoa] of Object.entries(KHOA_CHEP_LAI_TRONG)) if (laObj(ra[k])) ra[k] = bo(ra[k], khoa);
  // Lý do của mã thay thế đã nằm ở `results[]` thì không chép lại trong hồ sơ.
  if (Array.isArray(ra.dossier?.alternatives)) ra.dossier.alternatives = ra.dossier.alternatives.map((a) => (x.results.some((r) => r.hs === a?.hs && r.lyDoThayThe) ? bo(a, new Set(['lyDoThayThe'])) : a));
  if (CHUA_CO_MA.has(ra.status) && laObj(ra.canCuPhapLy)) ra.canCuPhapLy = bo(ra.canCuPhapLy, new Set(['dieuKhoan', 'cacBuoc']));
  return ra;
}

/**
 * Bản sao đã bỏ dấu vết nội bộ. Hàm thuần, không chạm đối tượng vào.
 * `loiDauVao`: thân của mã 4xx, là lời của mình chỉ cho người gọi sửa đầu vào ("tenHang bắt buộc") nên giữ nguyên chữ.
 */
function boNoiBo(x, loiDauVao = false) {
  if (typeof x === 'string') return tenNguonDocDuoc(x);
  if (Array.isArray(x)) return x.map((v) => boNoiBo(v, loiDauVao));
  if (!laObj(x)) return x;
  const ra = {};
  for (const [k, v] of Object.entries(boChepLai(x))) {
    if (KHOA_NOI_BO.has(k) || k.startsWith('_') || (typeof v === 'number' && RE_KHOA_MOC_GIO.test(k))) continue;
    if (k === 'usage') ra[k] = v;
    else if (KHOA_LOI_GIAI.has(k) && typeof v === 'string') ra[k] = tenNguonDocDuoc(boNhatKy(v));
    else if (k === 'engine' && laObj(v)) {
      // Khối số đo của động cơ: bên nhận chỉ cần biết động cơ có HỎNG không. ('llm' | 'deterministic' của suggest giữ nguyên.)
      if (v.error) ra[k] = { error: maLoi(v.error) };
    }
    else if (k === 'llmError') { if (v) ra[k] = gonLoi(v); } // không lỗi thì không có trường
    else if (k === 'dongCo' && laObj(v)) continue; // {provider, model} của bản nháp giải trình; phiên bản động cơ dạng chữ thì giữ
    else if (k === 'kiemCheo' && laObj(v)) ra[k] = { khop: v.khop === true }; // hai mô hình đã đọc độc lập: chỉ nói có khớp không
    else if (!loiDauVao && (k === 'error' || k === 'detail') && typeof v === 'string') ra[k] = chuLoi(v, k === 'error');
    else if (!loiDauVao && k === 'loi' && typeof v === 'string' && 'moDuoc' in x) ra[k] = laCauThuong(v) ? v : 'Không mở được trang.';
    else if (!loiDauVao && (k === 'anhBoVi' || ((k === 'chiTiet' || k === 'message') && typeof x.error === 'string'))) {
      const loc = (c) => (typeof c === 'string' ? chuLoi(c) : boNoiBo(c));
      ra[k] = Array.isArray(v) ? v.map(loc) : loc(v);
    }
    else ra[k] = boNoiBo(v, loiDauVao);
  }
  return ra;
}

// ── Bản gọn của hai cổng tra danh sách (#3233). Đường nội bộ (ERP, khoá quản trị) vẫn nhận bản đủ. ──
const boRong = (o, bo = []) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length) && !bo.includes(k)));

/** Mục nào còn lọt `tranDu` ký tự thì đủ chữ, mục không lọt chỉ còn phần nhận diện, hết `tranNgan` thì dừng. Không cắt giữa mục. */
function haiMuc(ds, du, ngan, tranDu = 5000, tranNgan = 2400) {
  const ra = [];
  for (const x of ds) {
    const d = du(x); const dai = JSON.stringify(d).length;
    if (!ra.length || dai <= tranDu) { ra.push(d); tranDu -= dai; continue; }
    const n = ngan(x); tranNgan -= JSON.stringify(n).length;
    if (tranNgan < 0) break;
    ra.push(n);
  }
  return ra;
}

/** Tên gọi của món trong thông báo: phần đứng trước đoạn chép hồ sơ ("… - Theo hồ sơ xác định trước mã số…"). */
function tenNgan(ten) {
  const dau = String(ten || '').split(/\s+[-–—]\s+|[;|]/)[0].trim();
  return dau.length > 100 ? dau.split(/,\s/)[0] : dau;
}
const ngayCua = (x) => String(x.issuedDate || x.year || '');
/** `sourceType` chỉ ghi khi không phải thông báo của Hải quan Việt Nam; `bieuThueGoc`, `hsCodeGoc`: thông báo viết theo biểu cũ. */
const tienLeDu = ({ tbTchqNumber, productName, technicalSpec, year, issuedDate, outcome, tuMa, confusedWith, girRule, sourceType, country, bieuThueGoc, hsCodeGoc, maDaBietGop, sourceUrl }) => boRong({
  tbTchqNumber, year, issuedDate, outcome, tuMa: tuMa === outcome ? null : tuMa, productName, technicalSpec, confusedWith, girRule,
  sourceType: sourceType === 'TB-TCHQ' ? null : sourceType, country, bieuThueGoc, hsCodeGoc, maDaBietGop, sourceUrl,
});
const gonDsTienLe = (ds, maHoi) => haiMuc([...ds].sort((a, b) => ngayCua(b).localeCompare(ngayCua(a))), tienLeDu, // mới trước
  ({ tbTchqNumber, year, outcome, productName }) => boRong({ tbTchqNumber, year, outcome: outcome === maHoi ? null : outcome, productName: tenNgan(productName) }));

/** Kết quả tìm theo mô tả: mỗi điều nói một lần (bản trong `precedent` trùng bản ngoài thì bỏ bản trong). */
function gonKhop(m) {
  const { precedent = {}, ...ngoai } = m;
  const trung = Object.keys(precedent).filter((k) => JSON.stringify(precedent[k]) === JSON.stringify(ngoai[k]));
  const bo = ['source', 'outcome', 'outcomeHs', 'snapshotHash', 'retrievedAt', ...trung, ...(precedent.tbTchqNumber ? ['precedentId'] : []), ...(precedent.productNameRaw === precedent.productName ? ['productNameRaw'] : [])];
  return { ...boRong(ngoai, ['outcome', ...(ngoai.biChanTran ? [] : ['biChanTran'])]), precedent: boRong(precedent, bo) };
}

/** `/api/precedents` cho khách. */
function gonTienLe(p) {
  const ra = { ...p };
  if (Array.isArray(p.items)) {
    ra.items = p.items.some((x) => x?.precedent) ? p.items.map(gonKhop) : gonDsTienLe(p.items, p.hsCode);
    const conLai = p.items.length - ra.items.length;
    if (conLai > 0) Object.assign(ra, { conLai, ghiChu: `Còn ${conLai} thông báo cũ hơn chưa liệt kê: tra kèm mô tả hàng để ra đúng thông báo cần.` });
  }
  if (Array.isArray(p.tienLeAnhEmCungTieuDe?.items)) ra.tienLeAnhEmCungTieuDe = { ...p.tienLeAnhEmCungTieuDe, items: gonDsTienLe(p.tienLeAnhEmCungTieuDe.items) };
  for (const k of ['matches', 'ganKetQua']) if (Array.isArray(p[k])) ra[k] = p[k].map(gonKhop);
  return ra;
}

const capDu = (e) => ({
  ...boRong(e, ['group', 'nameEn', 'chapters', 'relatedIds', 'alsoIds', 'matchedBy', 'candidateHs', 'candidateInDeclared', 'candidateInCorrect', 'precedents', 'sourceRefs', 'needsReview', 'reviewNoteVi']), // reviewNoteVi: việc còn nợ của người soạn từ điển
  ...boRong({ sourceRefs: (e.sourceRefs || []).map((r) => boRong(r)), precedents: (e.precedents || []).map(({ tbTchqNumber, hsCode, year }) => boRong({ tbTchqNumber, hsCode, year })) }),
});
const capNgan = ({ id, nameVi, correctHs, declaredHs, essenceTestVi }) => ({ id, nameVi, correctHs, declaredHs, essenceTestVi });

/**
 * `/api/confusion-pairs` cho khách. Món khác hay bị khai vào cả nhóm 8471 thì không dính gì tới máy tính xách tay đang hỏi: hỏi mã 6–8 số thì bỏ cặp mà
 * mã hay khai chỉ trùng bốn số đầu. `alerts` là chính các cặp đó kèm mức cảnh báo nên gộp làm một.
 */
function gonCapDeNham(p) {
  if (p.entry) return { ...p, entry: capDu(p.entry) };
  if (!Array.isArray(p.entries) || !(p.hsCode || p.query)) return p;
  const { alerts = [], ...ra } = p;
  const laMonKhac = (e) => String(p.hsCode || '').replace(/\D/g, '').length >= 6 && e.side === 'declared' && e.matchedPrefix.length < 6;
  const ds = [...alerts, ...p.entries.filter((e) => !alerts.some((a) => a.id === e.id) && !laMonKhac(e))];
  const entries = haiMuc(ds, capDu, capNgan);
  return { ...ra, found: ds.length > 0, total: ds.length, entries, ...(ds.length > entries.length ? { conLai: ds.length - entries.length } : {}) };
}

/**
 * Người gọi có phải khách không: Cổng OZ, khoá dịch vụ ngoài danh sách nội bộ, và lượt công khai không khoá.
 * Máy phát triển chưa đặt khoá nào thì không có khái niệm khách, trả bản đủ.
 */
function laKhach(req) {
  if (serviceCaller(req) !== null) return !laNoiBoOz(req);
  if (!isApiTokenConfigured()) return false;
  return !process.env.HS_API_TOKEN || getBearerToken(req) !== process.env.HS_API_TOKEN;
}

/** Gọi một lần ngay sau bước xác thực: mọi `res.json` về sau của lượt khách đi qua boNoiBo; `gon` là bản gọn riêng của cổng. */
function locDauRaKhach(req, res, gon = (than) => than) {
  if (!laKhach(req) || typeof res?.json !== 'function') return;
  const gui = res.json.bind(res);
  res.json = (than) => gui(boNoiBo(gon(than), res.statusCode >= 400 && res.statusCode < 500));
}

module.exports = { gonTienLe, gonCapDeNham, boNoiBo, laKhach, locDauRaKhach, RE_TEN_MO_HINH };
