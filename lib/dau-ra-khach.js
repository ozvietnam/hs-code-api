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
  'phases', 'llmModel', 'enrichModel', 'promptVersion', 'promptVariant', 'decisionLlmGoc', 'timWeb',
  'embedPool', // không còn nơi sinh ra; giữ để lọc các dòng đệm classify_cache ghi trước khi gỡ
  'sourceFile', 'contributor', // tiền lệ: tệp trong kho và tên máy đã nhập; số thông báo, ngày, đường dẫn văn bản thì giữ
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
const RE_LA_TEP = /^(?:data|lib|scripts|api|legacy|tests)\/.*\.(?:jsonl?|m?js|py|csv)(?:#.*)?$/;
const RE_TEP_DU_LIEU = /^[\w-]+\.json(?:#.*)?$/; // tên trần, chỉ nhận khi có trong TEN_NGUON

/** `data/tax.json#64041190` → `Biểu thuế xuất nhập khẩu, mục 64041190`. Chữ không chứa tên tệp trả nguyên. */
function tenNguonDocDuoc(chu) {
  if (!/\.(?:json|m?js|py|csv)/.test(chu)) return chu;
  return chu.replace(/[^\s(),;"'`«»[\]]+/g, (ca) => {
    const cham = /\.$/.test(ca) ? '.' : ''; const tu = cham ? ca.slice(0, -1) : ca; // dấu chấm cuối câu không thuộc tên tệp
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
    if (KHOA_NOI_BO.has(k) || (typeof v === 'number' && RE_KHOA_MOC_GIO.test(k))) continue;
    if (k === 'usage') ra[k] = v;
    else if (k === 'engine' && laObj(v)) {
      // Khối số đo của động cơ: bên nhận chỉ cần biết động cơ có HỎNG không. ('llm' | 'deterministic' của suggest giữ nguyên.)
      if (v.error) ra[k] = { error: maLoi(v.error) };
    }
    else if (k === 'llmError') ra[k] = gonLoi(v);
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

/**
 * Người gọi có phải khách không: Cổng OZ, khoá dịch vụ ngoài danh sách nội bộ, và lượt công khai không khoá.
 * Máy phát triển chưa đặt khoá nào thì không có khái niệm khách, trả bản đủ.
 */
function laKhach(req) {
  if (serviceCaller(req) !== null) return !laNoiBoOz(req);
  if (!isApiTokenConfigured()) return false;
  return !process.env.HS_API_TOKEN || getBearerToken(req) !== process.env.HS_API_TOKEN;
}

/** Gọi một lần ngay sau bước xác thực: mọi `res.json` về sau của lượt khách đi qua boNoiBo. */
function locDauRaKhach(req, res) {
  if (!laKhach(req) || typeof res?.json !== 'function') return;
  const gui = res.json.bind(res);
  res.json = (than) => gui(boNoiBo(than, res.statusCode >= 400 && res.statusCode < 500));
}

module.exports = { boNoiBo, laKhach, locDauRaKhach, RE_TEN_MO_HINH };
