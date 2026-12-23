// Thẻ d2 + t1 (#3233): phản hồi tới KHÁCH không mang tên mô hình, mốc giờ, phiên bản câu lệnh, đường dẫn mã nguồn.
// Gọi thẳng handler từng cổng bằng khoá Cổng OZ và lượt công khai; người đo (khoá quản trị, khoá nội bộ) vẫn nhận bản đủ.
// Không LLM, không mạng: mọi lời gọi AI bị chặn để thử cả nhánh lỗi (nơi tên nhà cung cấp hay lọt nhất).
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

process.env.HS_API_TOKEN = 'khoa-quan-tri-thu';
process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong-thu,erp:khoa-erp-thu';
process.env.HS_ACCESS_LOG = '0';
process.env.HS_PUBLIC_LLM = 'true';
process.env.MIC_OFF = '1';
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.CLASSIFY_BUDGET_MS = '285000';
for (const k of ['ZAI_WEB_FACTS', 'HS_EMBED_POOL', 'HS_CLASSIFY_FAST_FIRST', 'HS_INTERNAL_CALLERS', 'HS_HO_SO']) delete process.env[k];

require('../lib/llm-tier').callLLMJson = async () => {
  throw Object.assign(new Error('MiniMax-M2.7-highspeed 529 overloaded; gemini-2.5-flash 429'), { code: 'LLM_TIMEOUT' });
};
console.error = () => {};
console.warn = () => {};

const { boNoiBo, RE_TEN_MO_HINH } = require('../lib/dau-ra-khach.js');
const HANDLER = Object.fromEntries(['classify', 'suggest', 'describe', 'identify', 'tax', 'notes', 'search', 'dataset']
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
      method: body ? 'POST' : 'GET', url: `/api/${cong}`, query, body,
      headers: khoa ? { authorization: `Bearer ${khoa}` } : {},
    }, res)).catch((e) => xong({ s: 500, j: { error: String(e?.stack || e) } }));
  });
}

const KHOA_CAM = new Set(['phases', 'llmModel', 'enrichModel', 'promptVersion', 'promptVariant', 'decisionLlmGoc', 'embedPool',
  'provider', 'providers', 'toiUu', 'timTruoc', 'log', 'r1MaxTokens', 'r2MaxTokens']);
const RE_MOC_GIO = /^(?:ms|ms[A-Z]\w*|\w+Ms)$/;
const RE_DUONG_DAN = /\b(?:lib|scripts|data|api|legacy)\/[\w./-]+\.(?:m?js|jsonl?|py|md)\b/;

/** Mọi chỗ rò trong một phản hồi; `usage` là phần của khoá dịch vụ (Cổng tự gỡ) nên không soi. */
function roRi(x, duong = '') {
  if (typeof x === 'string') return RE_TEN_MO_HINH.test(x) || RE_DUONG_DAN.test(x) ? [`${duong} = ${x.slice(0, 90)}`] : [];
  if (!x || typeof x !== 'object') return [];
  return Object.entries(x).flatMap(([k, v]) => {
    if (k === 'usage') return [];
    const day = Array.isArray(x) ? `${duong}[]` : `${duong}.${k}`;
    const cam = !Array.isArray(x) && (KHOA_CAM.has(k) || (typeof v === 'number' && RE_MOC_GIO.test(k)));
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
  dossier: tach('product mic decision supplier declarationOptions'),
  suggest: tach(`status nextAction suggestions evidence evidenceTrace girRulesApplied girDisclaimer canCuPhapLy chapterGuidance
    precedentMatches rankingSignals antiPatternWarnings confusionWarning notesCoverage explanatoryNote sen soTay originAssessment
    queryUnderstanding glossaryTranslation brandHint engine degraded llmError usage results total truncated`),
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
check('câu của mình giữ nguyên', ['Invalid JSON body', 'Classify failed', 'description is required (min 3 chars)', 'Method not allowed — dùng POST', 'Cần ít nhất một trong: titleZh, specsZh'].every((c) => boNoiBo({ error: c }).error === c)
  && boNoiBo({ anhBoVi: ['ảnh quá 3 MB'] }).anhBoVi[0] === 'ảnh quá 3 MB');
check('usage và ngày giữ nguyên', loc.usage === goc.usage && JSON.stringify(loc.ngay) === JSON.stringify(goc.ngay));
check('bỏ phases, ms, decisionLlmGoc, embedPool', JSON.stringify(Object.keys(loc)) === '["results","engine","dossier","llmError","usage","ngay"]'
  && JSON.stringify(loc.dossier) === '{"decision":"CHOT"}', loc);
for (const [vao, ra] of [
  ['data/tax.json#64041190', 'Biểu thuế xuất nhập khẩu, mục 64041190'],
  ['chu-giai-heading.json#8471', 'Chú giải chi tiết nhóm HS 2022, mục 8471'],
  ['Khớp (data/so-tay/6404.json), xem thêm', 'Khớp (Sổ tay chú giải HS 2022), xem thêm'],
  ['lib/soat-luat-re.js#nghiBoMachKhai8542', 'Dữ liệu OZ'],
  ['Bu lông M8.8 thép, tờ khai .py? không', 'Bu lông M8.8 thép, tờ khai .py? không'],
  ['Sách Node.js runtime, đĩa chứa file.csv và cau-hinh.json', 'Sách Node.js runtime, đĩa chứa file.csv và cau-hinh.json'],
  ['scripts/abc.mjs#1', 'Dữ liệu OZ'],
  ['[data/tax.json#64041190]', '[Biểu thuế xuất nhập khẩu, mục 64041190]'],
]) check(`tên nguồn đọc được: ${vao}`, boNoiBo(vao) === ra, boNoiBo(vao));
{
  const t0 = Date.now(); boNoiBo('a.js#'.repeat(40000)); boNoiBo('x.json '.repeat(40000)); boNoiBo('data/'.repeat(40000) + '.js');
  check('40.000 cụm lặp dưới 2 giây', Date.now() - t0 < 2000, String(Date.now() - t0));
}
check('engine dạng chuỗi của suggest giữ nguyên', boNoiBo({ engine: 'deterministic' }).engine === 'deterministic');

// ---------- 2. Từng cổng, người gọi là khách ----------
const COC = { tenHang: 'cốc giữ nhiệt chân không (bình chân không)' };
const LA = { tenHang: 'phụ kiện lạ chưa rõ công dụng xyz' };
const GIAY = { productName: 'giày thể thao nam mũ vải đế cao su', hsCode: '64041190' };
const CA = [
  ['classify', 'chốt từ điển', { body: COC }], ['classify', 'gọn', { body: { ...COC, gon: true } }],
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
];
for (const [cong, ten, vao] of CA) {
  for (const [ai, khoa] of [['Cổng OZ', 'khoa-cong-thu'], ['công khai', null]]) {
    if (!khoa && cong === 'identify') continue; // định danh chỉ nhận lượt có khoá
    const { s, j } = await goi(cong, { ...vao, khoa });
    const ro = roRi(j);
    check(`${cong} (${ten}, ${ai}): có thân trả về, không rò nội bộ`, s < 500 && j && typeof j === 'object' && ro.length === 0, { s, ro: ro.slice(0, 6) });
    if (!MAU[cong]) continue;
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
  check(`khách nhận ${k} y như bản đủ`, JSON.stringify(cong[k]) === JSON.stringify(chinh[k]), [cong[k], chinh[k]]);
}
const loi = (d) => JSON.stringify(d.results.map((r) => [r.hs, r.confidence, r.reason, r.gir, r.conditions, r.basis.map((b) => [b.stream, b.claim, b.evidence])]));
const hoi = boNoiBo({ status: 'NEED_FACTS', results: [], canCuPhapLy: { trangThai: 'THIEU_DU_KIEN', cacBuoc: [{ buoc: 1, canCu: ['6.1'] }], dieuKhoan: { 6.1: { trich: 'x' } } } });
check('lượt đang hỏi: căn cứ chỉ còn trạng thái, không chép lại các bước và điều khoản', JSON.stringify(hoi.canCuPhapLy) === '{"trangThai":"THIEU_DU_KIEN"}', hoi);
check('đã có mã: giữ nguyên văn điều khoản', Boolean(cong.canCuPhapLy.dieuKhoan) === Boolean(chinh.canCuPhapLy.dieuKhoan) && Object.keys(cong.canCuPhapLy.dieuKhoan).length > 0);
check('khách nhận mã, lý do, căn cứ y như bản đủ', cong.results.length > 0 && loi(cong) === loi(chinh), [cong.results, chinh.results]);
check('khoá dịch vụ vẫn có usage để tính phí', Array.isArray(cong.usage), Object.keys(cong));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
