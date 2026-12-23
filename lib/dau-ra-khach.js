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
]);
/**
 * Phần chép lại của kết quả phân loại (thẻ d3): nội dung đã có ở `results[]`, `missing[]` hoặc `dossier.product`; bên nhận đã rà
 * (Cổng, ERP, bot Zalo) không đọc. `explanatoryNote` là chữ AI chưa kiểm, không làm căn cứ được nên không gửi khách.
 */
const KHOA_CHEP_LAI = new Set(['queryUnderstanding', 'explanatoryNote']);
const KHOA_CHEP_LAI_TRONG = {
  dossier: new Set(['hypotheses', 'verify', 'unknowns', 'conditions', 'alternatives']),
  soTay: new Set(['viTri']), // vị trí trong cây: đã có ở /api/tree
};
/** Chưa có mã thì chưa có gì để làm căn cứ: chỉ gửi trạng thái, văn bản, lưu ý; không chép lại các bước và điều khoản ở từng lượt hỏi. */
const CHUA_CO_MA = new Set(['NEED_FACTS', 'NO_CANDIDATES', 'NEEDS_EXPERT']);
/** Mốc giờ: ms, tranMs, totalMs, msTimWeb… — chỉ bỏ khi giá trị là SỐ. */
const RE_KHOA_MOC_GIO = /^(?:ms|ms[A-Z]\w*|\w+Ms)$/;
/** Tên nhà cung cấp chỉ bị soi trong chữ BÁO LỖI, không soi chữ mô tả hàng (Hermes, Gemini còn là nhãn hàng thật). */
const RE_TEN_MO_HINH = /minimax|gemini|deepseek|openrouter|hermes|qwen|gemma|claude|openai|gpt-/i;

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
const RE_LA_TEP = /\.(?:jsonl?|m?js|py|csv)(?:#.*)?$/;

/** `data/tax.json#64041190` → `Biểu thuế xuất nhập khẩu, mục 64041190`. Chữ không chứa tên tệp trả nguyên. */
function tenNguonDocDuoc(chu) {
  if (!/\.(?:js|py|csv)/.test(chu)) return chu;
  return chu.replace(/[^\s(),;"'«»]+/g, (tu) => {
    if (!RE_LA_TEP.test(tu)) return tu;
    const ma = /#(\d{2,8})\b/.exec(tu)?.[1];
    return `${(TEN_NGUON.find(([khoa]) => tu.includes(khoa)) || [null, 'Dữ liệu OZ'])[1]}${ma ? `, mục ${ma}` : ''}`;
  });
}

const laObj = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x) && typeof x.toJSON !== 'function';

function gonLoi(loi) {
  if (laObj(loi)) return { code: loi.code || 'LLM_FAILED' };
  return typeof loi === 'string' && RE_TEN_MO_HINH.test(loi) ? 'LLM_FAILED' : loi;
}

/** Bỏ phần chép lại ở mọi khối mang kết quả phân loại (thân chính, hoặc `ketQuaPhanLoai` trong soát tờ khai). */
function boChepLai(x) {
  if (!Array.isArray(x.results) || typeof x.status !== 'string') return x;
  const bo = (o, khoa) => Object.fromEntries(Object.entries(o).filter(([k]) => !khoa.has(k)));
  const ra = bo(x, KHOA_CHEP_LAI);
  for (const [k, khoa] of Object.entries(KHOA_CHEP_LAI_TRONG)) if (laObj(ra[k])) ra[k] = bo(ra[k], khoa);
  if (CHUA_CO_MA.has(ra.status) && laObj(ra.canCuPhapLy)) ra.canCuPhapLy = bo(ra.canCuPhapLy, new Set(['dieuKhoan', 'cacBuoc']));
  return ra;
}

/** Bản sao đã bỏ dấu vết nội bộ. Hàm thuần, không chạm đối tượng vào. */
function boNoiBo(x) {
  if (typeof x === 'string') return tenNguonDocDuoc(x);
  if (Array.isArray(x)) return x.map(boNoiBo);
  if (!laObj(x)) return x;
  const ra = {};
  for (const [k, v] of Object.entries(boChepLai(x))) {
    if (KHOA_NOI_BO.has(k) || (typeof v === 'number' && RE_KHOA_MOC_GIO.test(k))) continue;
    if (k === 'usage') ra[k] = v;
    else if (k === 'engine' && laObj(v)) {
      // Khối số đo của động cơ: bên nhận chỉ cần biết động cơ có HỎNG không. ('llm' | 'deterministic' của suggest giữ nguyên.)
      if (v.error) ra[k] = { error: gonLoi(v.error) };
    }
    else if (k === 'llmError') ra[k] = gonLoi(v);
    else if (k === 'detail' && typeof v === 'string' && RE_TEN_MO_HINH.test(v)) continue;
    else ra[k] = boNoiBo(v);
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
  res.json = (than) => gui(boNoiBo(than));
}

module.exports = { boNoiBo, laKhach, locDauRaKhach, RE_TEN_MO_HINH };
