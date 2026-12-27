// Thẻ d2 + t1 (#3233): phản hồi tới KHÁCH không mang tên mô hình, mốc giờ, phiên bản câu lệnh, đường dẫn mã nguồn.
// Gọi thẳng handler từng cổng bằng khoá Cổng OZ và lượt công khai; người đo (khoá quản trị, khoá nội bộ) vẫn nhận bản đủ.
// Không LLM, không mạng: lời gọi AI hoặc hỏng (nơi tên nhà cung cấp hay lọt nhất), hoặc trả lời soạn sẵn (ca ghi `ai: true`).
import './test-isolate-data.mjs';
import fs from 'node:fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

process.env.HS_API_TOKEN = 'khoa-quan-tri-thu';
process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong-thu,erp:khoa-erp-thu';
process.env.HS_ACCESS_LOG = '0';
process.env.HS_PUBLIC_LLM = 'true';
process.env.MIC_OFF = '1';
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.CLASSIFY_BUDGET_MS = '285000';
for (const k of ['ZAI_WEB_FACTS', 'HS_CLASSIFY_FAST_FIRST', 'HS_INTERNAL_CALLERS', 'HS_HO_SO']) delete process.env[k];

const TRA_LOI_SAN = {
  IDENTIFY: { chuong: '90', truong: { chucNangChinh: 'đo huyết áp', nguyenLyHoatDong: 'đo dao động' }, nguon: [] },
  DISPUTE: { soSanh: [{ tieuChi: 'động lực', maKhai: 'điện [[K.viTri]]', maHaiQuan: 'xăng [[H.viTri]]', canCu: ['K.viTri'] }], danYLapLuan: [{ luanDiem: 'Hàng chạy điện [[K.viTri]].', canCu: ['K.viTri'], choMa: 'MA_KHAI' }], diemYeu: [], hoSoKemTheo: [], canCuUngHoMaHaiQuan: [], banNhap: { tieuDe: 'x', thanBai: 'Hàng chạy điện [[K.cg.NHOM]].' } },
  R1: { product: { nameVi: 'máy đo huyết áp điện tử bắp tay', nameEn: 'blood pressure monitor', purpose: 'đo huyết áp tại nhà', mechanism: 'điện', material: 'nhựa', evidence: {} }, hypotheses: [{ chapter: '90', heading4: '9018', subheading6: '901890', why: 'y tế', confidence: 80 }, { chapter: '90', heading4: '9026', subheading6: '902620', why: 'áp suất', confidence: 60 }], verify: { searchVi: ['máy đo huyết áp'], codes8: ['90189090'], micQuery: null, unknowns: [] } },
  R2: { decision: 'DE_XUAT', hs: '90189090', confidence: 80, reason: 'thiết bị y tế', basis: [{ stream: 'SAN_PHAM', claim: 'đo huyết áp', evidence: 'đo huyết áp tại nhà' }], conditions: [{ fact: 'dùng trong y tế', status: 'MET', evidence: 'đo huyết áp tại nhà' }], alternatives: [{ hs: '90262090', whyNot: 'thiết bị công nghiệp' }], questions: [] },
  KHAC: { tenHang: 'Giày thể thao nam', thanhPhanCauTao: 'mũ vải, đế cao su', congDung: 'đi bộ', suggestions: [{ hsCode: '64041190', confidence: 80, reason: 'giày' }] },
};
const TRA_LOI_COC = {
  R1: { product: { nameVi: 'cốc giữ nhiệt chân không', evidence: {} }, hypotheses: [{ chapter: '96', heading4: '9617', subheading6: '961700', why: 'bình chân không', confidence: 90 }], verify: { searchVi: ['bình chân không'], codes8: ['96170010'], micQuery: null, unknowns: [] } },
  R2: { decision: 'CHOT', hs: '96170010', confidence: 90, reason: 'bình chân không hoàn chỉnh', basis: [{ stream: 'SAN_PHAM', claim: 'bình chân không', evidence: 'bình chân không' }], conditions: [], alternatives: [], questions: [] },
};
let aiTraLoi = false;
require('../lib/llm-tier').callLLMJson = async (sys, user, { step } = {}) => {
  const vong = /^VÒNG ([12])/.exec(String(sys))?.[1];
  if (vong && String(user).includes('cốc giữ nhiệt chân không')) return { json: TRA_LOI_COC[`R${vong}`], provider: 'minimax', model: 'MiniMax-M2.7-highspeed' };
  if (aiTraLoi) return { json: TRA_LOI_SAN[vong ? `R${vong}` : String(step).toUpperCase()] || TRA_LOI_SAN.KHAC, provider: 'minimax', model: 'MiniMax-M2.7-highspeed' };
  throw Object.assign(new Error('MiniMax-M2.7-highspeed 529 overloaded; gemini-2.5-flash 429'), { code: 'LLM_TIMEOUT' });
};
console.error = () => {};
console.warn = () => {};

const { boNoiBo, RE_TEN_MO_HINH } = require('../lib/dau-ra-khach.js');
const { usedBanSummary } = require('../lib/policy-rules.js');
const HANDLER = Object.fromEntries(['classify', 'suggest', 'describe', 'identify', 'tax', 'notes', 'search', 'dataset', 'destination-facts', 'so-tay-questions', 'kg_chapter']
  .map((t) => [t, require(`../api/${t}.js`)]));

let pass = 0;
let fail = 0;
const check = (ten, dung, them = '') => {
  if (dung) { pass += 1; console.log(`PASS ${ten}`); return; }
  fail += 1;
  console.log(`FAIL ${ten} ${(typeof them === 'string' ? them : JSON.stringify(them)).slice(0, 500)}`);
};

function goi(cong, { khoa = null, query = {}, body } = {}) {
  return new Promise((xong) => {
    const res = {
      statusCode: 200, headers: {}, on() {}, once() {}, removeHeader() {},
      setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; },
      status(c) { this.statusCode = c; return this; },
      json(p) { xong({ s: this.statusCode, j: p }); return this; },
      end(p) { xong({ s: this.statusCode, j: p }); return this; },
    };
    Promise.resolve(HANDLER[cong]({
      method: body ? 'POST' : 'GET', url: `/api/${cong}?${new URLSearchParams(query)}`, query, body,
      headers: khoa ? { authorization: `Bearer ${khoa}` } : {},
    }, res)).catch((e) => xong({ s: 500, j: { error: String(e?.stack || e) } }));
  });
}

const KHOA_CAM = new Set(['phases', 'llmModel', 'enrichModel', 'promptVersion', 'promptVariant', 'decisionLlmGoc', 'embedPool',
  'provider', 'providers', 'reviewNoteVi', 'evidenceTrace', 'rutGonChoLlm', 'toiUu', 'timTruoc', 'log', 'r1MaxTokens', 'r2MaxTokens', 'sourceFile', 'contributor']);
const RE_MOC_GIO = /^(?:ms|ms[A-Z]\w*|\w+Ms)$/;
const RE_DUONG_DAN = /(?:^|[\s("'`])(?:lib|scripts|data|docs|legacy)\/|\b[\w-]+\.(?:m?js|jsonl?|py|md|xlsx?|csv)\b|\.jsonl\b/;
/** Tệp PDF trong kho; bản ký số của văn bản trên cổng Chính phủ thì ai cũng tải được, không tính. */
const laPdfNoiBo = (x) => /[\w-]\.pdf\b/.test(x) && !/\.signed\.pdf|chinhphu\.vn|Công báo/.test(x);

/** Chuyện trong nhà (#3233): số phiếu, tên bộ máy và máy trạm, tên công tắc, việc còn nợ, ai duyệt lúc nào. */
const RE_CHUYEN_NHA = /grok|\bagent-|\bagy\b|Antigravity|\bCEO\b|\bissue\b|\bOCR\b|\(Q\d\)|(?<![\p{L}\d])#\d{3,4}(?!\d)|ADR-\d|OZV-\d|\bHS_[A-Z]|AI vòng \d|máy đã loại|hs-code-api #|\bM-\d\d\b|phu: ?true|SỬA trong|\bprod\b|Ca thật|earlyExit|(?<!^)NEED_FACTS/u;

/** Mọi chỗ rò trong một phản hồi; `usage` là phần của khoá dịch vụ (Cổng tự gỡ) nên không soi. */
function roRi(x, duong = '') {
  if (typeof x === 'string') return /^https?:\/\/\S+$/.test(x) ? [] : RE_TEN_MO_HINH.test(x) || RE_DUONG_DAN.test(x) || laPdfNoiBo(x) || RE_CHUYEN_NHA.test(x) ? [`${duong} = ${x.slice(0, 90)}`] : [];
  if (!x || typeof x !== 'object') return [];
  return Object.entries(x).flatMap(([k, v]) => {
    if (k === 'usage') return [];
    const day = Array.isArray(x) ? `${duong}[]` : `${duong}.${k}`;
    const cam = !Array.isArray(x) && (KHOA_CAM.has(k) || k.startsWith('_') || (k === 'origin' && 'declaredHs' in x) || (typeof v === 'number' && RE_MOC_GIO.test(k)));
    return cam ? [day] : roRi(v, day);
  });
}

/**
 * MẪU ĐẦU RA (thẻ t1): trường cấp ngoài khách được nhận ở từng cổng, chung cho bản gọn và bản đầy đủ. Thêm trường mới cho khách
 * thì thêm ở đây kèm lý do bên nhận cần; trường chỉ để đo thì thêm vào KHOA_NOI_BO của lib/dau-ra-khach.js.
 */
const tach = (s) => new Set(s.trim().split(/\s+/));
const MAU = {
  classify: tach(`status trangThaiPhanLoai nextAction results missing missingStructured review ecus attrs gon usage
    canCuPhapLy girRulesApplied girDisclaimer resolver decisionAdvisory confusionWarning antiPatternWarnings soTay hoiTheoSoTay ghepChuoi
    candidates dossier rankingSignals engine llmError degraded cached khoDapAn phienBanDuLieu engineVersion onDinh onDinhCanCu`),
  dossier: tach('product mic decision supplier declarationOptions hypotheses alternatives'), // ERP đọc `hypotheses`, `alternatives` để dựng khung "Căn cứ từng bước 4, 6, 8 số"
  suggest: tach(`status nextAction suggestions evidence girRulesApplied girDisclaimer canCuPhapLy chapterGuidance
    precedentMatches rankingSignals antiPatternWarnings confusionWarning notesCoverage explanatoryNote sen soTay originAssessment
    queryUnderstanding glossaryTranslation brandHint engine degraded llmError cached usage results total truncated residualAdvisory llmRejectedCodes`),
  describe: tach(`declaration customsDescription descriptionMeta compliance trademarkRisk policyByHs hsCode attributesUsed contextUsed
    degraded llmError gon usage`),
  identify: tach(`frame xacMinh thieuTruong loi questions canCuCauHoi anh anhBoVi goiYChuong xacMinhKetQua hoSo degraded llmError usage`),
};
/** Chữ ≥ 60 ký tự nằm ở HAI trường khác nhau của một phản hồi. Cặp được phép ghi kèm bên đọc cả hai chỗ. */
const LAP_CHO_PHEP = new Set([
  'dossier.declarationOptions[].canCuVi = results[].reason', // ERP: bảng phương án khai và danh sách mã là hai màn khác nhau
]);
function khoiLap(x) {
  const cho = new Map();
  const di = (v, d) => {
    if (typeof v === 'string') { if (v.length >= 60) cho.set(v, (cho.get(v) || new Set()).add(d)); return; }
    if (v && typeof v === 'object') for (const [k, c] of Object.entries(v)) if (k !== 'usage') di(c, Array.isArray(v) ? `${d}[]` : (d ? `${d}.${k}` : k));
  };
  di(x, '');
  return [...cho.values()].filter((s) => s.size > 1).map((s) => [...s].sort().join(' = ')).filter((c) => !LAP_CHO_PHEP.has(c));
}

// ---------- 1. Hàm lọc ----------
const goc = {
  results: [{ hs: '42022100', reason: 'Túi xách nhãn Hermes, mặt ngoài bằng da' }], ms: 9, phases: { r1Ms: 1 },
  engine: { provider: 'gemini', tier: 'standard', phases: {}, toiUu: { r1MaxTokens: 6000 }, error: 'minimax 529' },
  dossier: { decision: 'CHOT', decisionLlmGoc: 'HOI', embedPool: { model: 'x' } },
  llmError: { code: 'LLM_TIMEOUT', message: 'gemini 429' }, usage: [{ provider: 'gemini', ms: 5 }], ngay: new Date(0),
};
const nguyen = JSON.stringify(goc);
const loc = boNoiBo(goc);
check('không sửa đối tượng gốc', JSON.stringify(goc) === nguyen);
check('giữ chữ mô tả hàng có nhãn hiệu trùng tên mô hình', loc.results[0].reason === goc.results[0].reason);
check('không có lỗi AI thì không có trường llmError', !('llmError' in boNoiBo({ llmError: null })));
check('khoá máy (gạch dưới) bị bỏ', JSON.stringify(boNoiBo({ precedent: { _headTokens: {}, _xacMinhBase: 'CHUA', productName: 'x' } })) === '{"precedent":{"productName":"x"}}');
// Hai nơi đọc, đều đi qua Cổng nên nhận bản khách: bot Zalo packs/hs/ma-tham-khao.js (cần từ 3 tờ khai mới gợi ý mã), ERP src/lib/hs/can-cu-tung-buoc.ts và self-research/provisional.ts (chọn dòng 8 số).
check('số tờ khai cùng mã (ozCount) còn nguyên cho ERP và bot Zalo', boNoiBo({ results: [{ hs: '64041190', precedent: { ozCount: 7 } }], candidates: { precedentCodes: [{ hs: '64041190', ozCount: 7 }] } }).candidates.precedentCodes[0].ozCount === 7
  && boNoiBo({ results: [{ precedent: { ozCount: 7 } }] }).results[0].precedent.ozCount === 7);
check('engine hỏng: còn đúng mã lỗi', JSON.stringify(loc.engine) === '{"error":"LLM_FAILED"}', loc.engine);
check('engine chạy êm: bỏ cả khối', !('engine' in boNoiBo({ engine: { provider: 'gemini', tier: 'standard', ms: 3 } })));
check('llmError còn mã, bỏ lời nhà cung cấp', JSON.stringify(loc.llmError) === '{"code":"LLM_TIMEOUT"}', loc.llmError);
const MA_HANG = ['GEMINI_ERROR', 'GLM_ERROR', 'ZAI_TIMEOUT', 'lỗi thô', null];
check('mã lỗi mang tên hãng hoặc lời thô thành LLM_FAILED; retryable giữ cho Cổng', MA_HANG.every((code) => JSON.stringify(boNoiBo({ llmError: { code, message: 'x', retryable: true } })) === '{"llmError":{"code":"LLM_FAILED","retryable":true}}')
  && boNoiBo({ engine: { error: 'HTTP 502 9router' } }).engine.error === 'LLM_FAILED' && boNoiBo({ llmError: { code: 'NO_PRIVATE_LLM' } }).llmError.code === 'NO_PRIVATE_LLM');
for (const tho of ['HTTP 502 from http://10.0.0.9:1/v1: upstream sk-test-1', 'connect ECONNREFUSED [::1]:11439', 'connect ECONNREFUSED localhost:11439', '401 Bearer eyJ.abc', 'ZAI_API_KEY missing',
  'Error at run (/app/lib/llm-tier.js:123:12)', 'TypeError at loop (lib/engine-loop.js:123:45)', 'fetch failed: socket hang up', 'Không gọi được nhà cung cấp: minimax 529']) {
  const r = boNoiBo({ error: tho, detail: tho, chiTiet: tho, anhBoVi: [tho] });
  check(`lời lỗi thô không tới khách, trường vẫn còn: ${tho.slice(0, 40)}`, [r.error, r.detail, r.chiTiet, r.anhBoVi[0]].every((x) => x === 'Dịch vụ đang lỗi, thử lại sau ít phút.'), r);
}
check('lỗi đầu vào (4xx) giữ nguyên chữ chỉ cho người gọi sửa', ['Invalid JSON body', 'description is required (min 3 chars)', 'Cần ít nhất một trong: titleZh, specsZh', 'tenHang bắt buộc, tối thiểu 2 ký tự'].every((c) => boNoiBo({ error: c, chiTiet: [c] }, true).error === c && boNoiBo({ error: c, chiTiet: [c] }, true).chiTiet[0] === c));
check('máy hỏng: câu thường và nhãn ngắn vẫn giữ', ['Classify failed', 'NO_PRIVATE_LLM', 'TRI_THUC_LOI', 'Hệ thống đang bận — gọi lại sau 2 phút.'].every((c) => boNoiBo({ error: c }).error === c)
  && ['ảnh quá 3 MB', 'không có URL ảnh hợp lệ', 'tải ảnh lỗi HTTP 404'].every((c) => boNoiBo({ anhBoVi: [c] }).anhBoVi[0] === c));
// Soát độc lập vòng 3 (#3271): lời ngoại lệ ghép vào câu tiếng Việt. Không kể tên từng dạng rò: câu có từ không phải từ thường thì thay cả câu.
for (const tho of ['No parseable JSON: thiếu khoá bắt buộc của bước understand (nghi JSON cụt ở maxTokens 6000) [vertex, finish_reason=length]',
  'Unexpected token [anthropic/sonnet-4, 512 ký tự, finish_reason=length: "{bad"]',
  'NO_PRIVATE_LLM: không có nhà cung cấp LLM hợp lệ cho dữ liệu khách (danh sách trắng: vertex) — chuỗi chính: timeout sau 30000ms',
  'Không tìm thấy tệp luật gốc GIR: /app/data/luat-goc/gir.jsonl', 'Lỗi kết nối máy chủ [fd00::58]:11439', 'Lỗi xác thực HS_ADMIN_TOKEN không khớp',
  'Lỗi token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc hết hạn', 'Lỗi tại hàm run (C:\\Users\\oz\\lib\\engine-loop.js:42:10)', 'Lỗi kết nối máy chủ may-gpu-1:8080', 'Hỏng ở bước maxTokens']) {
  const r = boNoiBo({ error: tho, detail: tho, chiTiet: [tho], message: tho, anhBoVi: [tho] });
  check(`lời ngoại lệ ghép tiếng Việt không tới khách: ${tho.slice(0, 44)}`, [r.error, r.detail, r.chiTiet[0], r.message, r.anhBoVi[0]].every((x) => x === 'Dịch vụ đang lỗi, thử lại sau ít phút.'), r);
}
{
  const r = boNoiBo({ ok: true, xacMinhKetQua: [{ url: 'https://a.vn', moDuoc: false, loi: 'connect ECONNREFUSED 127.0.0.1:443 (/app/lib/url-cong-khai.js:12)' }, { url: 'https://b.vn', moDuoc: false, loi: 'URL không hợp lệ hoặc bị chặn SSRF' }],
    dongCo: { provider: 'minimax', model: 'MiniMax-M2.7-highspeed' }, phienBan: { dongCo: '85f896fcc754' }, chot: { ma: '64041190', kiemCheo: { A: 'gemini-4-neon-high', B: 'gemini-4-argon', khop: true, miniMax: false } } });
  check('kết quả mở trang: lời lỗi thô thành "Không mở được trang."', r.xacMinhKetQua[0].loi === 'Không mở được trang.' && r.xacMinhKetQua[1].loi === 'URL không hợp lệ hoặc bị chặn SSRF', r.xacMinhKetQua);
  check('bản nháp giải trình: bỏ khối động cơ {hãng, mô hình}, giữ phiên bản dạng chữ', !('dongCo' in r) && r.phienBan.dongCo === '85f896fcc754', r);
  check('kiểm chéo: chỉ còn khớp hay không, không còn tên mô hình', JSON.stringify(r.chot.kiemCheo) === '{"khop":true}', r.chot);
}
{
  const t0 = Date.now();
  boNoiBo({ error: `Lỗi ${'a-'.repeat(40000)}`, detail: `Lỗi ${'từ '.repeat(40000)}`, anhBoVi: [`Lỗi ${'1.'.repeat(40000)}`] });
  check('lời lỗi 40.000 từ lặp: dưới 2 giây', Date.now() - t0 < 2000, Date.now() - t0);
}
check('usage và ngày giữ nguyên', loc.usage === goc.usage && JSON.stringify(loc.ngay) === JSON.stringify(goc.ngay));
{
  // QT soát #3271: màn "Căn cứ từng bước" của ERP mất 11 dòng lý do loại mã khác khi hai trường này bị cắt.
  const alternatives = [{ hs: '85371019', whyNot: 'không phải bảng điều khiển' }]; const hypotheses = [{ heading4: '8537', why: 'tủ điện' }];
  const ra = boNoiBo({ status: 'REVIEW', results: [{ hs: '85369099' }], dossier: { alternatives, hypotheses, verify: {}, unknowns: [], conditions: [] } });
  check('dossier giữ nguyên alternatives, hypotheses cho ERP; bỏ verify, unknowns, conditions', JSON.stringify(ra.dossier) === JSON.stringify({ alternatives, hypotheses }), ra.dossier);
}
check('bỏ phases, ms, decisionLlmGoc, embedPool', JSON.stringify(Object.keys(loc)) === '["results","engine","dossier","llmError","usage","ngay"]'
  && JSON.stringify(loc.dossier) === '{"decision":"CHOT"}', loc);
for (const [vao, ra] of [
  ['data/tax.json#64041190', 'Biểu thuế xuất nhập khẩu, mục 64041190'],
  ['data/luat-goc/nhom.jsonl#8471', 'Chú giải chi tiết nhóm HS 2022, mục 8471'],
  ['data/luat-goc/bieu.jsonl#8545', 'Biểu thuế xuất nhập khẩu, mục 8545'],
  ['data/luat-goc/phan-nhom.jsonl#847130', 'Chú giải chi tiết phân nhóm HS 2022, mục 847130'],
  ['data/luat-goc/sen.jsonl và data/luat-goc/chuong.jsonl#84', 'Chú giải bổ sung AHTN (SEN) và Chú giải Phần và Chương HS 2022, mục 84'],
  ['Khớp (data/so-tay/6404.json), xem thêm', 'Khớp (Sổ tay chú giải HS 2022), xem thêm'],
  ['lib/soat-luat-re.js#nghiBoMachKhai8542', 'Dữ liệu OZ'],
  ['Bu lông M8.8 thép, tờ khai .py? không', 'Bu lông M8.8 thép, tờ khai .py? không'],
  ['Sách Node.js runtime, đĩa chứa file.csv và cau-hinh.json', 'Sách Node.js runtime, đĩa chứa file.csv và cau-hinh.json'],
  ['scripts/abc.mjs#1', 'Dữ liệu OZ'],
  ['Xem data/tax.json.', 'Xem Biểu thuế xuất nhập khẩu.'],
  ['[data/tax.json#64041190]', '[Biểu thuế xuất nhập khẩu, mục 64041190]'],
]) check(`tên nguồn đọc được: ${vao}`, boNoiBo(vao) === ra, boNoiBo(vao));
{
  const t0 = Date.now(); boNoiBo('a.js#'.repeat(40000)); boNoiBo('x.json '.repeat(40000)); boNoiBo('data/'.repeat(40000) + '.js');
  check('40.000 cụm lặp dưới 2 giây', Date.now() - t0 < 2000, String(Date.now() - t0));
}
// Bất biến: cửa ra chỉ bỏ hoặc giữ trường theo tên, không sửa chữ. Chữ khách gõ ra tới phản hồi nguyên vẹn dù trùng tiếng lóng trong nhà.
const CHU_KHACH = 'Bút dịch thông minh quét chữ, OCR tiếng Anh, chip AI, hộp ghi CEO Oz, bản prod #123, mã OZV-9 (đang chờ OCR lại), xuất trình; Ca thật 26/11, M-32';
{
  const o = Object.fromEntries(['tenHang', 'reason', 'nameVi', 'whyVi', 'reasonVi', 'ghiChu', 'noteVi', 'description', 'canCuVi', 'luuY', 'nguon', 'missing'].map((k) => [k, k === 'missing' ? [CHU_KHACH] : CHU_KHACH]));
  check('chữ khách ở ô nào cũng qua cửa ra nguyên vẹn', JSON.stringify(boNoiBo(o)) === JSON.stringify(o), boNoiBo(o));
}
check('engine dạng chuỗi của suggest giữ nguyên', boNoiBo({ engine: 'deterministic' }).engine === 'deterministic');

// ---------- 2. Từng cổng, người gọi là khách ----------
const COC = { tenHang: 'cốc giữ nhiệt chân không (bình chân không)' };
const LA = { tenHang: 'phụ kiện lạ chưa rõ công dụng xyz' };
const GIAY = { productName: 'giày thể thao nam mũ vải đế cao su', hsCode: '64041190' };
const HUYET_AP = { tenHang: 'Máy đo huyết áp điện tử bắp tay', congDung: 'đo huyết áp tại nhà' };
const CA = [
  ['classify', 'có mã', { body: COC }], ['classify', 'gọn', { body: { ...COC, gon: true } }],
  ['classify', 'debug', { body: { ...COC, debug: true } }], ['classify', 'AI hỏng', { body: LA }],
  ['suggest', 'AI hỏng', { body: { description: 'giày thể thao nam mũ vải đế cao su' } }],
  ['suggest', 'lô', { query: { mode: 'batch' }, body: { items: [{ id: 'a', description: 'giày thể thao nam mũ vải' }] } }],
  ['describe', 'đủ', { body: GIAY }], ['describe', 'gọn', { query: { gon: '1' }, body: GIAY }],
  ['identify', 'AI hỏng', { body: { tenHang: 'máy khoan pin cầm tay 20V' } }],
  ['tax', 'đủ', { query: { hs: '84713020' } }], ['notes', 'đủ', { query: { hs: '64041190' } }],
  ['notes', 'gọn', { query: { hs: '64041190', gon: '1' } }], ['notes', 'gọn cả nhóm', { query: { hs: '8471', gon: '1' } }],
  ['search', 'gọn', { query: { q: 'giày thể thao', gon: '1' } }],
  ['dataset', 'cây biểu thuế', { query: { resource: 'hs_tree', hs: '8471', gon: '1' } }],
  ['dataset', 'thủ tục', { query: { resource: 'policy_procedures', hs: '64041190', gon: '1' } }],
  ['dataset', 'tiền lệ theo mã', { query: { resource: 'precedents', hs: '85423100' } }], ['dataset', 'tiền lệ theo nhóm', { query: { resource: 'precedents', hs: '8542' } }],
  ['dataset', 'tiền lệ theo tên', { query: { resource: 'precedents', q: 'bộ vi xử lý máy tính' } }], ['dataset', 'tiền lệ theo số hiệu', { query: { resource: 'precedents', maTb: '11693' } }],
  ['dataset', 'cặp dễ nhầm theo mã', { query: { resource: 'confusion_pairs', hs: '85369099' } }], ['dataset', 'cặp dễ nhầm theo tên', { query: { resource: 'confusion_pairs', q: 'ổ cắm điện công tắc' } }],
  ['dataset', 'bảng xung đột', { query: { resource: 'conflicts', hs: '85369099' } }],
  ['dataset', 'ý kiến WCO', { query: { resource: 'wco_opinions', hs: '902620' } }], ['dataset', 'ý kiến WCO toàn văn', { query: { resource: 'wco_opinions', hs: '902620', n: '1' } }],
  ['destination-facts', 'có dữ liệu', { query: { quocGia: 'qatar' } }], ['destination-facts', 'chưa có dữ liệu', { query: { quocGia: 'chile' } }],
  ['dataset', 'ý kiến WCO mọi bản', { query: { resource: 'wco_opinions', hs: '2106', chiTiet: '1' } }],
  ['dataset', 'cây đủ', { query: { resource: 'hs_tree', hs: '17029091' } }], ['dataset', 'cây có ý kiến WCO dẫn chéo', { query: { resource: 'hs_tree', hs: '1601' } }], ['notes', 'nhóm mới có dòng biểu', { query: { hs: '10011100' } }], ['notes', 'một nút', { query: { id: 'bieu:0101' } }],
  ['tax', 'kiểm dịch', { query: { hs: '11072000' } }], ...['8471', '2901', '281820', '6907'].map((nut) => ['dataset', `gói bậc ${nut}`, { query: { resource: 'goi_bac', nut } }]),
  ['dataset', 'phải đọc', { query: { resource: 'phai_doc', hs: '8471' } }], ['dataset', 'cặp PT-13', { query: { resource: 'confusion_pairs', q: 'tấm bảo vệ gầm xe' } }],
  ['dataset', 'căn cứ hai mã', { query: { resource: 'evidence_pack' }, body: { maHs: ['84271000', '84272000'], moTa: 'xe nâng người' } }],
  ['dataset', 'hiệu lực văn bản', { query: { resource: 'legal_status', soHieu: '74/2018/NĐ-CP' } }], ['dataset', 'khung kiểm tra', { query: { resource: 'ktcn_regime' } }],
  ['dataset', 'thủ tục đủ', { query: { resource: 'policy_procedures', hs: '84145199' } }], ['dataset', 'nhu cầu', { query: { resource: 'demand' } }],
  ['dataset', 'trường khai chương', { query: { resource: 'chapter_declaration_fields', chapter: '64' } }], ['dataset', 'trường khai nhóm', { query: { resource: 'declaration_fields', hs: '6404' } }],
  ['dataset', 'nhãn hiệu', { query: { resource: 'trademark', q: 'nike', hs: '64041190' } }], ['dataset', 'chất lượng dữ liệu', { query: { resource: 'data_quality' } }],
  ...['đèn led cắm tường', 'cảm biến quang điện', 'vỏ chụp loa bằng nhựa tổng hợp', 'điện trở 8 60'].flatMap((q) => [['search', q, { query: { q } }], ['search', `${q}, gọn`, { query: { q, gon: '1' } }]]),
  ['search', 'đủ', { query: { q: 'giày thể thao' } }], ['tax', 'gọn', { query: { hs: '64041190', gon: '1' } }], ['notes', 'chương', { query: { chapter: '53' } }],
  ['so-tay-questions', 'nhóm', { body: { hs: '8537', productText: 'tủ điện 380V' } }], ['kg_chapter', 'chương', { query: { chapter: '64' } }],
  ['classify', 'AI trả lời', { ai: true, body: HUYET_AP }], ['classify', 'AI trả lời, gọn', { ai: true, body: { ...HUYET_AP, gon: true } }],
  ['identify', 'AI trả lời', { ai: true, body: { tenHang: HUYET_AP.tenHang } }], ['describe', 'AI trả lời', { ai: true, body: GIAY }],
  ['suggest', 'AI trả lời', { ai: true, body: { description: GIAY.productName } }],
  ['suggest', 'có ý kiến WCO', { ai: true, body: { description: 'radar' } }], ['dataset', 'tiền lệ gần, có ý kiến WCO', { query: { resource: 'precedents', q: 'radar' } }],
  ['dataset', 'tiền lệ theo biểu cũ', { query: { resource: 'precedents', q: 'súng bắn điện đồ chơi xyz' } }],
  ['describe', 'giải trình', { ai: true, query: { mode: 'dispute' }, body: { loai: 'TRANH_CHAP_MA', maKhai: '84271000', maHaiQuan: '84272000', moTaHang: 'Xe nâng người chạy điện' } }],
  ['classify', 'soát tờ khai', { query: { mode: 'check' }, body: { dongHang: [{ stt: 1, moTa: 'Giày thể thao nam mũ vải đế cao su', maHs: '64041190', xuatXu: 'CN', thueSuatKhai: { nk: '0', loai: 'ACFTA' } }] } }],
];
for (const [cong, ten, vao] of CA) {
  for (const [ai, khoa] of [['Cổng OZ', 'khoa-cong-thu'], ['công khai', null]]) {
    if (!khoa && cong === 'identify') continue; // định danh chỉ nhận lượt có khoá
    aiTraLoi = vao.ai === true;
    const { s, j } = await goi(cong, { ...vao, khoa });
    aiTraLoi = false;
    const ro = roRi(j);
    check(`${cong} (${ten}, ${ai}): có thân trả về, không rò nội bộ`, s < 500 && j && typeof j === 'object' && ro.length === 0, { s, ro: ro.slice(0, 6) });
    if (!MAU[cong] || ['check', 'dispute'].includes(vao.query?.mode)) continue;
    const la = [...Object.keys(j).filter((k) => !MAU[cong].has(k)), ...(cong === 'classify' ? Object.keys(j.dossier || {}).filter((k) => !MAU.dossier.has(k)) : [])];
    check(`${cong} (${ten}, ${ai}): đúng mẫu, không trường thừa`, la.length === 0, la);
    if (cong !== 'suggest') check(`${cong} (${ten}, ${ai}): không khối chép lại`, khoiLap(j).length === 0, khoiLap(j));
  }
}

// ---------- 3. Người đo vẫn nhận bản đủ; phần bên nhận cần thì y nguyên ----------
const cong = (await goi('classify', { khoa: 'khoa-cong-thu', body: COC })).j;
for (const [ai, khoa] of [['khoá quản trị', 'khoa-quan-tri-thu'], ['khoá ERP', 'khoa-erp-thu']]) {
  const { j } = await goi('classify', { khoa, body: COC });
  check(`${ai}: còn phases và engine.ms để đo`, Number.isFinite(j.phases?.classifyMs) && Number.isFinite(j.engine?.ms), Object.keys(j));
}
const chinh = (await goi('classify', { khoa: 'khoa-quan-tri-thu', body: COC })).j;
for (const k of ['status', 'trangThaiPhanLoai', 'nextAction', 'canCuPhapLy', 'girRulesApplied', 'ecus', 'engineVersion', 'onDinh']) {
  check(`khách nhận ${k} y như bản đủ`, JSON.stringify(cong[k]) === JSON.stringify(boNoiBo(chinh[k])), [cong[k], chinh[k]]);
}
const loi = (d) => JSON.stringify(d.results.map((r) => [r.hs, r.confidence, r.reason, r.gir, r.conditions, r.basis.map((b) => [b.stream, b.claim, b.evidence])]));
const hoi = boNoiBo({ status: 'NEED_FACTS', results: [], canCuPhapLy: { trangThai: 'THIEU_DU_KIEN', cacBuoc: [{ buoc: 1, canCu: ['6.1'] }], dieuKhoan: { 6.1: { trich: 'x' } } } });
check('lượt đang hỏi: căn cứ chỉ còn trạng thái, không chép lại các bước và điều khoản', JSON.stringify(hoi.canCuPhapLy) === '{"trangThai":"THIEU_DU_KIEN"}', hoi);
check('đã có mã: giữ nguyên văn điều khoản', Boolean(cong.canCuPhapLy.dieuKhoan) === Boolean(chinh.canCuPhapLy.dieuKhoan) && Object.keys(cong.canCuPhapLy.dieuKhoan).length > 0);
check('khách nhận mã, lý do, căn cứ y như bản đủ', cong.results.length > 0 && loi(cong) === loi(chinh), [cong.results, chinh.results]);
// Hai cổng tra danh sách: khách nhận bản gọn, ERP nhận bản đủ như trước.
const tra = async (resource, hs, khoa) => (await goi('dataset', { query: { resource, hs }, khoa })).j;
for (const hs of ['39269099', '85423100', '3926', '38012000']) {
  const [khach, du] = [await tra('precedents', hs, 'khoa-cong-thu'), await tra('precedents', hs, 'khoa-erp-thu')];
  const so = (x) => `${x.tbTchqNumber || x.source?.reference} → ${x.outcome || x.hsCode}`;
  check(`tiền lệ ${hs}: dưới 8.500 ký tự, đủ mọi số hiệu và mã kết luận, không mục rỗng`, JSON.stringify(khach).length < 8500 && du.items.length > 0 && khach.items.every((x) => x.productName || x.description)
    && [...khach.items.map(so), ...(khach.soHieuConLai || [])].sort().join() === du.items.map(so).sort().join(), [JSON.stringify(khach).length, khach.items.map(so), khach.soHieuConLai]);
  check(`tiền lệ ${hs}: khoá ERP còn tên tệp để truy nguồn`, du.items.some((x) => x.sourceFile || x.source), du.items[0]);
}
const lap = await tra('confusion_pairs', '84713020', 'khoa-cong-thu');
check('cặp chỉ trùng bốn số (laptop): không nằm chung với cặp của mã, cũng không biến mất im lặng', lap.found === true && lap.entries.length === 0 && lap.cungNhomBonSo.length === lap.total
  && lap.cungNhomBonSo.every((e) => e.id && e.nameVi && e.correctHs.length && typeof e.verified === 'boolean') && lap.ghiChuCungNhom.length > 40 && (await tra('confusion_pairs', '84713020', 'khoa-erp-thu')).entries.every((e) => e.origin), lap);
// Hai mục cùng món mà mã đúng ngược nhau: khách nhận mã nào cũng phải nhận kèm cảnh báo của mục đó, ở cả ba dạng (đủ chữ, rút gọn, chỉ trùng bốn số).
const matCanhBao = []; let soCanhBao = 0;
for (const [hs, q] of [['84561110'], ['94054290'], ['90328910'], ['84771010', 'máy in 3D kim loại'], ['90262090', 'công tắc áp suất'], ['85414100', 'thanh led gắn trên PCB']]) {
  const hoiCap = async (khoa) => (await goi('dataset', { query: { resource: 'confusion_pairs', hs, ...(q ? { q } : {}) }, khoa })).j;
  const [khach, du] = [await hoiCap('khoa-cong-thu'), await hoiCap('khoa-erp-thu')];
  const coCanhBao = new Map([...du.entries, ...(du.alerts || [])].filter((e) => e.canhBaoMauThuanVi).map((e) => [e.id, e])); soCanhBao += coCanhBao.size;
  for (const e of [...khach.entries, ...(khach.cungNhomBonSo || [])]) if (coCanhBao.has(e.id) && (e.canhBaoMauThuanVi !== coCanhBao.get(e.id).canhBaoMauThuanVi || !e.mauThuanVoi?.length)) matCanhBao.push([hs, q, e.id]);
}
check('hai mục nói ngược nhau: khách không mất cảnh báo ở mục nào', soCanhBao >= 10 && !matCanhBao.length, [soCanhBao, matCanhBao]);
const tuDien = await tra('confusion_pairs', '85371099', 'khoa-cong-thu');
check('cặp dễ nhầm nhiều nhất kho: dưới 8.500 ký tự, mục nào cũng có mã đúng', JSON.stringify(tuDien).length < 8500 && tuDien.entries.length > 0 && tuDien.entries.every((e) => e.correctHs?.length && e.nameVi), JSON.stringify(tuDien).length);
check('danh sách có mục rút gọn hay còn mục chưa nêu thì nói rõ và chỉ cách lấy đủ', /chỉ ghi tên, mã/.test(tuDien.ghiChu) && /mô tả hàng/.test(tuDien.ghiChu) && tuDien.entries.every((e) => 'verified' in e), tuDien.ghiChu);
{
  const tl = await tra('precedents', '39269099', 'khoa-cong-thu');
  check('tiền lệ: mục bị rút lý do hay đường dẫn được báo ở cấp danh sách', tl.items.some((x) => !x.reasonVi && !x.technicalSpec) && /chỉ ghi số hiệu, tên hàng, mã kết luận/.test(tl.ghiChu) && /số hiệu/.test(tl.ghiChu), tl.ghiChu);
  // Cổng chỉ gửi được mã và mô tả hàng: gửi số hiệu ở ô mô tả thì ra đúng thông báo, kèm lý do và đường dẫn.
  for (const khoa of ['khoa-cong-thu', 'khoa-erp-thu']) {
    const { j } = await goi('dataset', { query: { resource: 'precedents', hs: '39269099', q: '22687/TB-CHQ' }, khoa });
    const m = j.matches?.[0];
    check(`ô mô tả ghi số hiệu thông báo thì tra thẳng (${khoa})`, j.found === true && m.similarity === 1 && m.precedent.tbTchqNumber === '22687/TB-CHQ' && Boolean(m.precedent.technicalSpec || m.precedent.reasonVi) && Boolean(m.sourceUrl), j);
  }
  const { j: hang } = await goi('dataset', { query: { resource: 'precedents', q: 'dây cáp 24/AWG đồng' }, khoa: 'khoa-cong-thu' });
  check('CA NGƯỢC: mô tả hàng có dấu gạch chéo vẫn tìm theo mô tả', hang.traTheo !== 'soHieu', hang);
}
{
  const truong = await tra('declaration_fields', '3303', 'khoa-cong-thu');
  check('trường khai: lời dặn về hàng tới được khách', truong.noteVi?.length > 10, truong);
  const van = async (nut) => (await goi('dataset', { query: { resource: 'goi_bac', nut }, khoa: 'khoa-cong-thu' })).j.diemMoHo || [];
  check('gói bậc: câu mơ hồ nói về hàng thì giữ, câu nói chuyện trong kho thì bỏ cả ô', (await van('3919')).some((m) => m.van) && (await van('3506')).some((m) => !('van' in m)), (await van('3919')).slice(0, 2));
}
// Giải trình: khách không nhận trọn gói căn cứ nhưng còn số hiệu tiền lệ của từng mã; ERP nhận đủ.
aiTraLoi = true;
const GT = { query: { mode: 'dispute' }, body: { loai: 'TRANH_CHAP_MA', maKhai: '39269099', maHaiQuan: '84733010', moTaHang: 'Bo mạch máy tính' } };
const [gtKhach, gtDu] = [(await goi('describe', { ...GT, khoa: 'khoa-cong-thu' })).j, (await goi('describe', { ...GT, khoa: 'khoa-erp-thu' })).j];
check('giải trình: mỗi tiền lệ còn số hiệu, ngày, mã kết luận, tên hàng, mức khớp, đường dẫn, không lặp số hiệu; ERP còn trọn gói', ['maKhai', 'maHaiQuan'].every((k) => gtKhach.goiCanCu[k].tienLe.items.every((x) => x.soHieu && x.ngay && x.maKetLuan && x.tenHang && x.tenHang.length <= 161 && x.khop && x.nguon)
  && JSON.stringify(gtKhach.goiCanCu[k].tienLe.items.map((x) => x.soHieu)) === JSON.stringify([...new Set((gtDu.goiCanCu[k].tienLe.items || []).map((x) => x.soHieu))]))
  && Boolean(gtDu.rutGonChoLlm) && JSON.stringify(gtDu.goiCanCu).length > 50000 && JSON.stringify(gtKhach).length < 9000, [JSON.stringify(gtKhach.goiCanCu).slice(0, 400)]);
{
  const tra = async (khoa) => (await goi('dataset', { query: { resource: 'precedents', maTb: '3672' }, khoa })).j.items[0];
  const [{ precedent: k, finalHsCode }, { precedent: e }] = [await tra('khoa-cong-thu'), await tra('khoa-erp-thu')];
  check('tiền lệ viết theo biểu cũ: khách thấy mã gốc và biểu gốc cạnh mã suy ra; ERP y như trước', k.hsCodeGoc === '22029030' && k.bieuThueGoc === '2017' && finalHsCode === '22029950' && !('hsCodeGoc' in e) && /22029030/.test(e.technicalSpec), k);
}
// Hai người gọi hỏi cùng một món: mỗi bên nhận lời của mình, không lấy nhầm bản đệm của bên kia.
{
  const banQuyen = async (khoa) => (await goi('suggest', { body: { description: 'radar' }, khoa })).j.precedentMatches?.map((m) => m.banQuyen).filter(Boolean) || [];
  const [khach, erp, khach2] = [await banQuyen('khoa-cong-thu'), await banQuyen('khoa-erp-thu'), await banQuyen('khoa-cong-thu')];
  check('gợi ý: tuyên bố bản quyền WCO theo người gọi, kể cả lượt lấy từ bản đệm', khach.length > 0 && khach.every((c) => /Tổ chức Hải quan Thế giới/.test(c) && !/CEO/.test(c)) && erp.every((c) => /CEO/.test(c)) && erp.length === khach.length && JSON.stringify(khach) === JSON.stringify(khach2), [khach, erp]);
}
// Chữ khách qua từng cổng: mọi chuỗi khách nhận có chữ của khách đều y hệt một chuỗi trong bản đủ.
const chuoi = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(chuoi) : []);
for (const [cong, vao] of [['classify', { body: { tenHang: CHU_KHACH } }], ['suggest', { body: { description: CHU_KHACH } }], ['describe', { body: { productName: CHU_KHACH, hsCode: '85437090' } }], ['search', { query: { q: CHU_KHACH } }]]) {
  const [a, b] = [chuoi((await goi(cong, { ...vao, khoa: 'khoa-cong-thu' })).j), new Set(chuoi((await goi(cong, { ...vao, khoa: 'khoa-erp-thu' })).j))].map((x) => (Array.isArray(x) ? x.filter((c) => /quét chữ/.test(c)) : x));
  check(`${cong}: chữ khách gõ ra tới phản hồi nguyên vẹn`, a.length > 0 && a.every((c) => b.has(c)), a.filter((c) => !b.has(c)));
}
aiTraLoi = false;
check('khoá dịch vụ vẫn có usage để tính phí', Array.isArray(cong.usage), Object.keys(cong));

// Câu chính sách ở /api/tax (#3233): dòng lấy từ bảng danh mục nói bảng ghi cho hàng nào; chữ gõ sai của Biểu và tên kho nội bộ không ra khách.
{
  const { buildTaxLookup } = require('../lib/tax-lookup.js');
  const dongThue = async (hs, them = {}) => (await goi('tax', { query: { hs, ...them } })).j;
  const giay = (await dongThue('64051000')).policyLines[0];
  const giayGon = (await dongThue('64051000', { gon: '1' })).policyLines[0];
  const CAU_GOC = 'Phải kiểm tra chất lượng nhà nước (rủi ro cao) — 16/2026/TT-BNV';
  const CHU_BANG = 'Phương tiện bảo vệ chân cho người lao động: - Giày hoặc ủng cách điện; - Giày, ủng an toàn.';
  check('giày mũ da 64051000: vẫn chặn, câu kèm nguyên văn hàng mà bảng ghi, ở bản đủ và bản gọn',
    [giay, giayGon].every((l) => l.level === 'BLOCKING' && l.text === `${CAU_GOC}; bảng ghi cho: ${CHU_BANG}`) && giay.dieuKienMoTa === CHU_BANG, [giay.text, giayGon.text]);
  const chuoiHat = (await dongThue('08039010')).policyLines;
  check('bảng chỉ chép lại chữ của Biểu (chuối 08039010) thì không nêu; câu gốc trong máy, là câu đi vào lời nhắc AI, không đổi',
    chuoiHat.some((l) => l.level === 'BLOCKING') && !chuoiHat.some((l) => l.level === 'BLOCKING' && /bảng ghi cho/.test(l.text))
      && buildTaxLookup('64051000').policyLines[0].text === CAU_GOC && buildTaxLookup('64051000').policyLines[0].dieuKienMoTa === CHU_BANG, chuoiHat.map((l) => l.text));
  // Kể trọn hoặc chỉ đếm, không bao giờ kể một phần: người đọc tưởng hàng mình ngoài diện (29394200 là chính Pseudoephedrine mà câu chỉ kể N-Ethylephedrine).
  const HANG = JSON.parse(fs.readFileSync(new URL('../data/plhq-hs-index.json', import.meta.url), 'utf8')).documents;
  const mucCua = (soHieu, hs, loai) => [...new Set(HANG.filter((d) => d.soHieu === soHieu).flatMap((d) => d.rows).filter((r) => r.hs === hs && r.loaiTacDong === loai).map((r) => r.moTa.trim()))];
  for (const [hs, soHieu, loai, soMuc] of [['29394200', '28/2026/NĐ-CP', 'GIAY_PHEP', 2], ['85258920', '125/2026/TT-BCA', 'CONG_BO_HOP_QUY', 7], ['85176243', '10/2022/TT-BTTTT', 'GIAY_PHEP', 24], ['85176251', '36/2026/TT-BKHCN', 'KIEM_TRA_CHAT_LUONG', 3]]) {
    const muc = mucCua(soHieu, hs, loai);
    const cau = [await dongThue(hs), await dongThue(hs, { gon: '1' })].map((j) => j.policyLines.find((l) => l.rule === `LISTING_${loai}` && l.text.includes(soHieu)));
    check(`${hs}: bảng ${soHieu} có ${soMuc} mục không vừa câu thì chỉ nói số mục, ở bản đủ và bản gọn`,
      muc.length === soMuc && cau.every((l) => l.level === 'BLOCKING' && l.text.length <= 200 && l.text.endsWith(`— ${soHieu}; bảng kê ${soMuc} mục, đối chiếu tên hàng`)), cau.map((l) => l.text));
  }
  const cam = (await dongThue('29411019')).policyLines.find((l) => /09\/2024/.test(l.text));
  check('danh sách vừa câu thì kể trọn mọi mục của bảng, kể cả "Dạng khác"', cam.text.endsWith(`bảng ghi cho: ${mucCua('09/2024/TT-BYT', '29411019', 'KHAC').join('; ')}`) && /Dạng khác/.test(cam.text), cam.text);
  // Bảng một mục: chữ dài thì in phần đầu, báo chưa hết trước tên hàng (39172300 kể ống PE, PP rồi mới tới PVC).
  const motMuc = (await dongThue('84281039')).policyLines.map((l) => l.text);
  check('bảng một mục mà chữ dài: in tên hàng, báo chưa hết trước tên hàng, không nói "bảng kê 1 mục"', motMuc.some((t) => /; chỉ khi là \(trích, chưa hết\): Thang máy .*…$/.test(t) && t.length <= 200) && !motMuc.some((t) => /bảng kê 1 mục/.test(t)), motMuc);
  // Khách gửi tên trùng một mục hẹp: mục đó nhập vào dòng chặn, câu phải kể món khách hỏi trước tiên.
  for (const [hs, name] of [['84281039', 'Vận thăng'], ['85176259', 'Thiết bị lặp thông tin di động GSM']]) {
    const chan = (await dongThue(hs, { name })).policyLines.filter((l) => l.level === 'BLOCKING').map((l) => l.text);
    check(`${hs} gửi tên "${name}": câu chặn kể cả món đó`, chan.some((t) => t.includes(`bảng ghi cho: ${name}`)), chan);
  }
  const coDuoi = (l) => /; (?:bảng kê \d+ mục, đối chiếu tên hàng$|(?:bảng ghi cho|chỉ khi là)(?: \(trích, chưa hết\))?: )/.test(l.text);
  // Bảng một mục mà hết chỗ: tên hàng nằm ở `hsListings`; mục chỉ chép lại tên nhóm trong biểu thuế thì không nhắc.
  const conTen = (gon, l, dai) => gon.hsListings.some((x) => l.text.includes(x.docCode) && x.itemTextVi) || dai.text.includes(`: ${gon.breadcrumb.duongDanNguyenVan.vi[0].slice(0, 32)}`);
  const tran = [];
  for (const hs of ['03063230', '03077200', '87035087', '28363000']) tran.push([await dongThue(hs), await dongThue(hs, { gon: '1' })]);
  check('bản gọn: quá trần thì dòng chuyển sang câu đếm hoặc còn tên hàng ở hsListings, không quá 6.000 ký tự', tran.every(([du, gon]) => JSON.stringify(gon).length <= 6000
    && du.policyLines.some(coDuoi) && du.policyLines.every((l, i) => !coDuoi(l) || coDuoi(gon.policyLines[i]) || conTen(gon, gon.policyLines[i], l))), tran.map(([, gon]) => JSON.stringify(gon).length));
  const hienHanh = (await dongThue('39262060')).policyByHsHienHanh;
  const muc = (await dongThue('44191200')).warnings.legalDocs.map((d) => d.section).filter(Boolean);
  check('chữ Biểu gõ "QSD cấp NK" ra khách là "cấm" ở mọi ô của tra thuế', /QSD cấm NK/.test(hienHanh) && /QSD cấm NK/.test(muc) && !/QSD cấp/.test(hienHanh + muc), [hienHanh, muc]);
  const cu = await dongThue('84713020');
  check('"SP CNTT ĐQSD cấm NK": tóm tắt nói rõ là hàng đã qua sử dụng, không in chữ tắt', /cấm nhập khẩu hàng đã qua sử dụng — \d+\/\d{4}\/TT-/.test(cu.warnings.summary) && !/QSD/.test(cu.warnings.summary) && usedBanSummary('SP CNTT ĐQSD cấm NK (11/2018/TT-BTTTT)').startsWith('SP CNTT ĐÃ QUA SỬ DỤNG bị cấm'), cu.warnings.summary);
  // Bản đủ cho khách: khối chép lại rút gọn, không số hiệu văn bản nào và không tình trạng hiệu lực nào biến mất; khoá ERP nhận trọn.
  const erp = (await goi('tax', { query: { hs: '84713020' }, khoa: 'khoa-erp-thu' })).j;
  const chuKhach = JSON.stringify(cu);
  const thua = [...cu.policyLines, ...(cu.policyBasisReview?.items || [])].some((x) => 'source' in x) || cu.legalDocs.some((d) => 'url' in d)
    || cu.policyProcedures.some((x) => ['matchPatterns', 'matchedRaw', 'riskTiers', 'basisReviewedAt'].some((k) => k in x)) || /\.csv"/.test(chuKhach);
  const tinhTrang = new Set([...cu.legalDocs.map((d) => [d.code, d.status]), ...cu.legalBasisRegistry.citations.map((c) => [c.soHieu, c.tinhTrang]), ...cu.warnings.legalCitations.map((c) => [c.code, c.registryStatus]),
    ...(cu.policyBasisReview?.items || []).flatMap((i) => (i.replacedBy || []).map((r) => [r.code, r.tinhTrang]))].map(String));
  check('tra thuế bản đủ: khách không nhận khối chép lại, vẫn đủ số hiệu và tình trạng hiệu lực; ERP nhận trọn', !thua && chuKhach.length < 0.9 * JSON.stringify(erp).length
    && erp.legalDocs.every((d) => chuKhach.includes(d.code) && (!d.status || tinhTrang.has(`${d.code},${d.status}`))) && erp.legalDocs.some((d) => d.url) && erp.policyLines.some((l) => l.source)
    && cu.warnings.enrichmentSource === 'ai' && cu.hsListings.length === erp.hsListings.length && cu.warnings.legalDocs.length === erp.warnings.legalDocs.length, { dai: [chuKhach.length, JSON.stringify(erp).length] });
  check('không tên kho nội bộ trong câu chính sách', cu.policyLines.length > 0 && !/oz-wiki/.test(cu.policyLines.map((l) => l.text + l.reasonVi) + cu.policyBasisReview?.noteVi));
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
