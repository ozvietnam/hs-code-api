#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Test /api/describe KHÔNG fail-silent khi LLM lỗi (Issue #67).
 * Mock llmTier.callLLMJson TRƯỚC khi require handler.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

process.env.HS_API_TOKEN = 'test-token';

// ── mock LLM: /api/describe gọi qua lib/llm-tier (Gemini miễn phí → dự phòng → khóa trả phí) ──
const llmTier = require('../lib/llm-tier');
let mode = 'ok';
let customReply = null;
let lastPrompt = null;
let lastSystem = null;
llmTier.callLLMJson = async (system, user) => {
  lastSystem = system;
  lastPrompt = user;
  if (mode === 'custom' && customReply) return customReply;
  if (mode === 'retryable') throw Object.assign(new Error('rate limit exceeded'), { status: 429 });
  if (mode === 'fatal') throw new Error('unexpected token in JSON at position 0');
  if (mode === 'none') throw Object.assign(new Error('Không có provider LLM nào được cấu hình'), { code: 'LLM_NOT_CONFIGURED' });
  if (mode === 'fallback') return { json: { declaration: { tenHang: 'Sản phẩm fallback' } }, model: 'minimax-test', provider: 'minimax' };
  return { json: { declaration: { tenHang: 'Sản phẩm test' } }, model: 'gemini-2.5-flash', provider: 'gemini-free' };
};

const handler = require('../api/describe.js');
const { taxData } = require('../lib/data');
const HS = Object.keys(taxData)[0];

let pass = 0, fail = 0;
const check = (n, c) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`)); };

function mockRes() {
  return { _s: 0, _j: null, setHeader() {}, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
}
async function call(body) {
  const req = { method: 'POST', url: '/api/describe', query: {}, headers: { authorization: 'Bearer test-token' }, body };
  const res = mockRes();
  await handler(req, res);
  return res;
}
const hasWarn = (r, code) => (r._j?.compliance?.warnings || []).some((w) => w.code === code);

// 1. LLM lỗi tạm thời (429) → 200 nhưng degraded, có cờ + warning, KHÔNG im lặng
mode = 'retryable';
const r1 = await call({ hsCode: HS, productName: 'Bơm test', brand: 'X', origin: 'China' });
check('retryable: status 200 (không nuốt lỗi thành 500)', r1._s === 200);
check('retryable: degraded=true', r1._j?.degraded === true);
check('retryable: llmError.retryable=true', r1._j?.llmError?.retryable === true);
check('retryable: llmModel=null', r1._j?.llmModel === null);
check('retryable: có warning DESCRIPTION_DEGRADED', hasWarn(r1, 'DESCRIPTION_DEGRADED'));
check('retryable: vẫn có declaration fallback', !!r1._j?.declaration);

// 2. LLM lỗi vĩnh viễn (parse) → degraded, retryable=false
mode = 'fatal';
const r2 = await call({ hsCode: HS, productName: 'Bơm test' });
check('fatal: degraded=true', r2._j?.degraded === true);
check('fatal: llmError.retryable=false', r2._j?.llmError?.retryable === false);

// 3. LLM OK → không degraded, không warning degraded
mode = 'ok';
const r3 = await call({ hsCode: HS, productName: 'Bơm test' });
check('ok: degraded=false', r3._j?.degraded === false);
check('ok: llmError=null', r3._j?.llmError === null);
check('ok: llmModel set', typeof r3._j?.llmModel === 'string');
check('ok: KHÔNG có warning degraded', !hasWarn(r3, 'DESCRIPTION_DEGRADED'));

// 4. Gemini miễn phí hết lượt, router trả nhà cung cấp dự phòng → dùng được, không degraded
mode = 'fallback';
const r4 = await call({ hsCode: HS, productName: 'Bơm test' });
check('fallback: status 200', r4._s === 200);
check('fallback: dùng model dự phòng', r4._j?.llmModel === 'minimax-test');
check('fallback: degraded=false', r4._j?.degraded === false);

// 5. Không có provider nào → vẫn 200 + bản khai dựng sẵn, degraded (không 503)
mode = 'none';
const r5 = await call({ hsCode: HS, productName: 'Bơm test' });
check('no-provider: status 200 (không 503)', r5._s === 200);
check('no-provider: degraded=true', r5._j?.degraded === true);
check('no-provider: vẫn có declaration', !!r5._j?.declaration);
check('no-provider: có warning DESCRIPTION_DEGRADED', hasWarn(r5, 'DESCRIPTION_DEGRADED'));

// 6. H5: thông số chuẩn hóa đi vào mô tả; giá trị còn chữ Hán bị bỏ và báo lại
mode = 'ok';
const r6 = await call({ hsCode: HS, productName: 'Máy xay sinh tố', attributes: { material: 'inox 304', power: '1500W', fiberContent: '100%棉' } });
const sent = JSON.parse(lastPrompt || '{}');
check('attributes: material vào ô chất liệu gửi AI', sent.material === 'inox 304');
check('attributes: công suất vào thông số kỹ thuật', /Công suất: 1500W/.test(sent.technicalSpec || ''));
check('attributes: không gửi chữ Hán cho AI', !/[\u3400-\u9fff]/.test(lastPrompt || ''));
check('attributes: báo attributesUsed + attributesSkipped', (r6._j?.attributesUsed || []).includes('power') && (r6._j?.attributesSkipped || [])[0]?.key === 'fiberContent');

// 7. PR #108: quy tắc bám dữ liệu người khai thật sự được gửi cho AI và khớp validator
const { INPUT_FIELDS, SHORT_NAME_EXAMPLE, INPUT_FIDELITY_RULES } = require('../lib/customs-prompt');
const { validateDeclaration, normalizeDeclaration } = require('../lib/declaration-validator');
mode = 'ok';
lastSystem = null;
await call({
  hsCode: '19059090', productName: 'bánh mè 500g/gói', origin: 'China', brand: 'X', model: 'M1',
  material: 'bột mì, mè', purpose: 'thực phẩm', technicalSpec: '500g/gói', customerDescription: 'bánh mè giòn',
});
check('prompt: quy tắc bám dữ liệu người khai nằm trong system prompt gửi AI',
  typeof INPUT_FIDELITY_RULES === 'string' && (lastSystem || '').includes(INPUT_FIDELITY_RULES));
const sent7 = JSON.parse(lastPrompt || '{}');
const absent = (INPUT_FIELDS || ['?']).filter((f) => !(f in sent7));
check(`prompt: mọi trường quy tắc 3 nhắc tới có trong payload gửi AI${absent.length ? ` (thiếu: ${absent})` : ''}`, absent.length === 0);
check('prompt: dặn dịch chữ Hán, không chép xuất xứ/quy cách vào tenHang',
  /chữ Hán[^.]*DỊCH sang tiếng Việt/.test(INPUT_FIDELITY_RULES || '') && /KHÔNG đưa xuất xứ, quy cách/.test(INPUT_FIDELITY_RULES || ''));
const tenHangOk = (t) => {
  const d = normalizeDeclaration({ declaration: { tenHang: t } }, {});
  const c = validateDeclaration(d, '19059090', {});
  return !c.missingRequired.includes('tenHang') && !c.warnings.some((w) => w.field === 'tenHang' && w.code === 'TOO_GENERIC');
};
check('prompt: ví dụ tên ngắn trong prompt tự qua validator tenHang (≥10 ký tự, không mơ hồ)',
  !!SHORT_NAME_EXAMPLE && tenHangOk(SHORT_NAME_EXAMPLE.tenHang) && !tenHangOk(SHORT_NAME_EXAMPLE.input));

// 8. Issue #3358 Mục 2: ưu tiên trường bắt buộc khi chạm trần 200 ký tự & khử lặp màu sắc (phích nước 96170010)
const { composeWithMeta, ECUS_MAX_LENGTH } = require('../lib/describe-compose');
const khachChuaVao = (r) => (r._j?.compliance?.warnings || []).filter((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU');

// 8a. Tái hiện chính xác phích nước 96170010 (AI mode): kích thước bắt buộc lọt vào câu <= 200, không lặp "Màu sắc: xanh"
mode = 'custom';
customReply = {
  json: {
    declaration: {
      tenHang: 'Phích nước giữ nhiệt du lịch',
      thanhPhanCauTao: 'thép không gỉ 304',
      thongSoKyThuat: ['dung tích 750 ml', 'màu xanh'],
      congDung: 'Dùng để giữ nhiệt nước khi du lịch',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100%',
    },
  },
  model: 'gemini-2.5-flash',
  provider: 'gemini-free',
};
const body3358 = {
  hsCode: '96170010',
  productName: 'Phích nước giữ nhiệt du lịch',
  material: 'thép không gỉ 304',
  purpose: 'Dùng để giữ nhiệt nước khi du lịch',
  origin: 'CN',
  condition: 'Mới 100%',
  dimensions: '8 x 8 x 26 cm',
  manufacturer: 'Cong ty TNHH Binh Giu Nhiet Mau',
  attributes: { volumeMl: '750 ml', color: 'xanh' },
};
const r3358 = await call(body3358);
const desc3358 = r3358._j?.customsDescription || '';
const warn3358 = khachChuaVao(r3358).map((w) => w.message).join(' ');
check('#3358 phích nước 96170010 (AI): câu <= 200 ký tự và chứa kích thước 8 x 8 x 26 cm',
  r3358._s === 200 && desc3358.length <= ECUS_MAX_LENGTH && desc3358.includes('Kích thước: 8 x 8 x 26 cm') && desc3358.endsWith('xuất xứ Trung Quốc; Mới 100%'));
check('#3358 phích nước 96170010 (AI): không lặp "Màu sắc: xanh" khi câu đã có "màu xanh"',
  desc3358.includes('màu xanh') && !desc3358.includes('Màu sắc: xanh') && !(r3358._j?.descriptionMeta?.fullText || '').includes('Màu sắc: xanh'));
check('#3358 phích nước 96170010 (AI): hết MISSING_DIMENSIONS và không còn KHACH_KHAI_CHUA_VAO_CAU cho Kích thước',
  !hasWarn(r3358, 'MISSING_DIMENSIONS') && !(r3358._j?.compliance?.missingRequired || []).includes('chapterSpecific.dimensions') && !warn3358.includes('Kích thước'));
check('#3358 phích nước 96170010 (AI): rút gọn phần công dụng gọn nghĩa ("công dụng: giữ nhiệt nước khi du lịch")',
  desc3358.includes('công dụng: giữ nhiệt nước khi du lịch'));

// 8b. Tái hiện phích nước 96170010 ở chế độ dự phòng (degraded): soSanhSpec cũng khử lặp "màu xanh" / "Màu sắc: xanh" và giữ Kích thước
mode = 'retryable';
const r3358Deg = await call({ ...body3358, technicalSpec: 'dung tích 750 ml; màu xanh' });
const desc3358Deg = r3358Deg._j?.customsDescription || '';
check('#3358 phích nước 96170010 (degraded): <= 200 ký tự, có Kích thước, không lặp Màu sắc: xanh',
  r3358Deg._s === 200 && desc3358Deg.length <= ECUS_MAX_LENGTH && desc3358Deg.includes('Kích thước: 8 x 8 x 26 cm')
    && desc3358Deg.includes('màu xanh') && !desc3358Deg.includes('Màu sắc: xanh') && !hasWarn(r3358Deg, 'MISSING_DIMENSIONS'));

// 8c. Công dụng dài không có tiền tố "Dùng để " → cắt ranh giới cụm/từ để nhường chỗ cho trường bắt buộc
mode = 'custom';
customReply = {
  json: {
    declaration: {
      tenHang: 'Phích nước giữ nhiệt du lịch',
      thanhPhanCauTao: 'thép không gỉ 304',
      thongSoKyThuat: ['dung tích 750 ml', 'màu xanh'],
      congDung: 'Giữ nhiệt nước uống nóng lạnh khi đi dã ngoại',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100%',
    },
  },
  model: 'gemini-2.5-flash',
  provider: 'gemini-free',
};
const r3358Trim = await call({ ...body3358, purpose: 'Giữ nhiệt nước uống nóng lạnh khi đi dã ngoại', manufacturer: undefined });
const desc3358Trim = r3358Trim._j?.customsDescription || '';
check('#3358 công dụng dài không có "Dùng để": cắt gọn ranh giới từ để Kích thước vào câu <= 200, hết cảnh báo thiếu',
  desc3358Trim.length <= ECUS_MAX_LENGTH && desc3358Trim.includes('Kích thước: 8 x 8 x 26 cm')
    && desc3358Trim.includes('công dụng: Giữ nhiệt nước uống nóng lạnh') && khachChuaVao(r3358Trim).length === 0);

// 8d. Ca ngược 1: khi câu đã đủ chỗ không bị tràn, giữ nguyên công dụng đầy đủ
mode = 'custom';
customReply = {
  json: {
    declaration: {
      tenHang: 'Phích giữ nhiệt',
      thanhPhanCauTao: 'inox 304',
      thongSoKyThuat: ['màu xanh'],
      congDung: 'Dùng để giữ nhiệt nước khi du lịch',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100%',
    },
  },
  model: 'gemini-2.5-flash',
  provider: 'gemini-free',
};
const r3358DuCho = await call({
  hsCode: '96170010',
  productName: 'Phích giữ nhiệt',
  material: 'inox 304',
  purpose: 'Dùng để giữ nhiệt nước khi du lịch',
  origin: 'CN',
  condition: 'Mới 100%',
  dimensions: '8 x 8 x 26 cm',
  attributes: { color: 'xanh' },
});
const desc3358DuCho = r3358DuCho._j?.customsDescription || '';
check('#3358 CA NGƯỢC 1: câu đủ chỗ không tràn → giữ nguyên công dụng đầy đủ và không cắt gì',
  desc3358DuCho.length <= ECUS_MAX_LENGTH && desc3358DuCho.includes('công dụng: Dùng để giữ nhiệt nước khi du lịch')
    && desc3358DuCho.includes('Kích thước: 8 x 8 x 26 cm') && !desc3358DuCho.includes('Màu sắc: xanh')
    && (r3358DuCho._j?.descriptionMeta?.dropped || []).length === 0);

// 8e. Ca ngược 2: câu chưa có "màu xanh" (không nêu màu / khác màu / chỉ có "trà xanh" hay "mẫu xanh" / màu chi tiết hơn) → vẫn nối "Màu sắc: ..."
const checkMau = async (ten, decl, colorVal, mong) => {
  mode = 'custom';
  customReply = { json: { declaration: { xuatXu: 'CN', donViTinh: 'chiếc', tinhTrang: 'Mới 100%', ...decl } }, model: 'gemini-2.5-flash', provider: 'gemini-free' };
  const r = await call({ hsCode: '96170010', productName: decl.tenHang, origin: 'CN', condition: 'Mới 100%', attributes: { color: colorVal } });
  const text = r._j?.customsDescription || '';
  check(ten, text.includes(mong));
};
await checkMau('#3358 CA NGƯỢC 2a: câu chưa có chữ "màu xanh" → nối "Màu sắc: xanh" bình thường',
  { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['dung tích 750 ml'] }, 'xanh', 'Màu sắc: xanh');
await checkMau('#3358 CA NGƯỢC 2b: câu ghi "màu xanh" nhưng khách khai "đỏ" → không coi là trùng, nối "Màu sắc: đỏ"',
  { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu xanh'] }, 'đỏ', 'Màu sắc: đỏ');
await checkMau('#3358 CA NGƯỢC 2c: câu có "trà xanh" (không có chữ "màu") → không ăn nhầm chuỗi con, vẫn nối "Màu sắc: xanh"',
  { tenHang: 'Bình pha trà xanh giữ nhiệt', thanhPhanCauTao: 'inox 304', thongSoKyThuat: [] }, 'xanh', 'Màu sắc: xanh');
await checkMau('#3358 CA NGƯỢC 2d: câu có "màu xanh" nhưng khách khai cụ thể "xanh dương" → vẫn nối "Màu sắc: xanh dương"',
  { tenHang: 'Phích nước giữ nhiệt', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu xanh'] }, 'xanh dương', 'Màu sắc: xanh dương');
await checkMau('#3358 CA NGƯỢC 2e: câu có "mẫu xanh" (không phải "màu xanh") → vẫn nối "Màu sắc: xanh"',
  { tenHang: 'Phích nước mẫu xanh', thanhPhanCauTao: 'inox 304', thongSoKyThuat: [] }, 'xanh', 'Màu sắc: xanh');
const cMauKhac = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màu xanh', 'Màu sắc: đỏ'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
const cMauTrung = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màu xanh', 'Màu sắc: xanh'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
check('#3358 CA NGƯỢC 2f (composeWithMeta): khử lặp "màu xanh" + "Màu sắc: xanh" nhưng giữ đủ khi khác màu ("màu xanh" + "Màu sắc: đỏ")',
  cMauTrung.text.includes('màu xanh') && !cMauTrung.text.includes('Màu sắc: xanh')
    && cMauKhac.text.includes('màu xanh') && cMauKhac.text.includes('Màu sắc: đỏ'));

// 8f. Ca ngược 3: trường bắt buộc quá dài vượt hẳn trần 200 kể cả sau khi rút gọn hết → trung thực báo KHACH_KHAI_CHUA_VAO_CAU, không cắt nát câu
mode = 'custom';
const tenDai = 'Phích nước giữ nhiệt chân không hai lớp vỏ sơn tĩnh điện';
const congDungDayDu = 'Dùng để giữ nhiệt nước khi du lịch';
customReply = {
  json: {
    declaration: {
      tenHang: tenDai,
      thanhPhanCauTao: 'thép không gỉ 304',
      thongSoKyThuat: ['dung tích 750 ml'],
      congDung: congDungDayDu,
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100%',
    },
  },
  model: 'gemini-2.5-flash',
  provider: 'gemini-free',
};
const ktQuaDai = 'dài 120 cm, rộng 80 cm, cao 60 cm, đường kính miệng 15 cm, đường kính đáy 12 cm, độ dày thành 5 mm';
const r3358QuaDai = await call({
  hsCode: '96170010',
  productName: tenDai,
  material: 'thép không gỉ 304',
  purpose: congDungDayDu,
  origin: 'CN',
  condition: 'Mới 100%',
  dimensions: ktQuaDai,
});
const desc3358QuaDai = r3358QuaDai._j?.customsDescription || '';
const warnQuaDai = khachChuaVao(r3358QuaDai).map((w) => w.message).join(' ');
check('#3358 CA NGƯỢC 3: trường bắt buộc quá dài vượt trần 200 sau khi rút gọn hết → trung thực báo KHACH_KHAI_CHUA_VAO_CAU và không cắt nát câu',
  desc3358QuaDai.length <= ECUS_MAX_LENGTH
    && desc3358QuaDai.startsWith(tenDai)
    && desc3358QuaDai.includes(`công dụng: ${congDungDayDu}`)
    && desc3358QuaDai.endsWith('xuất xứ Trung Quốc; Mới 100%')
    && warnQuaDai.includes(`Kích thước: ${ktQuaDai}`)
    && hasWarn(r3358QuaDai, 'MISSING_DIMENSIONS'));

// 8g. CA NGƯỢC 4 (P1 audit): không xóa trắng trường BẮT BUỘC congDung (application, không lặp tên hàng) để đổi lấy dimensions
mode = 'custom';
const tenBinhAudit = 'Bình chân không hai lớp vỏ sơn tĩnh điện cao cấp kèm quai xách bằng silicone';
const cdBatBuoc = 'đựng đồ uống nóng lạnh';
const ktAudit = 'đường kính 8 cm x cao 26 cm, miệng 5 cm';
customReply = {
  json: {
    declaration: {
      tenHang: tenBinhAudit,
      thanhPhanCauTao: 'thép không gỉ 304',
      thongSoKyThuat: [],
      congDung: cdBatBuoc,
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100%',
    },
  },
  model: 'gemini-2.5-flash',
  provider: 'gemini-free',
};
const r3358GiuCdBatBuoc = await call({
  hsCode: '96170010',
  productName: tenBinhAudit,
  material: 'thép không gỉ 304',
  purpose: cdBatBuoc,
  origin: 'CN',
  condition: 'Mới 100%',
  dimensions: ktAudit,
});
const descGiuCd = r3358GiuCdBatBuoc._j?.customsDescription || '';
const warnGiuCd = khachChuaVao(r3358GiuCdBatBuoc).map((w) => w.message).join(' ');
check('#3358 CA NGƯỢC 4 (P1): không xóa trắng công dụng bắt buộc (application) của 9617, hoàn nguyên và báo KHACH_KHAI_CHUA_VAO_CAU + MISSING_DIMENSIONS',
  descGiuCd.length <= ECUS_MAX_LENGTH
    && descGiuCd.includes(`công dụng: ${cdBatBuoc}`)
    && warnGiuCd.includes(`Kích thước: ${ktAudit}`)
    && hasWarn(r3358GiuCdBatBuoc, 'MISSING_DIMENSIONS')
    && (r3358GiuCdBatBuoc._j?.compliance?.score || 0) < 100);

// 8h. CA BIÊN (P2 audit): không cắt nhầm vào tenHang/thanhPhan khi cauMay.dropped đã có tenHang[trimmed] hoặc quyCach
const { chenDieuKhachKhai } = require('../lib/describe-noi-mau');
const thieuKt = [{ key: 'dimensions', labelVi: 'Kích thước' }];
const cauDaCatTen = {
  text: 'Bình chân không hai lớp vỏ thép không gỉ siêu bền; công dụng: mô tả nằm trong tên hàng đã bị cắt cứng cho vừa giới hạn hai trăm ký tự chuẩn; xuất xứ Trung Quốc; Mới 100%',
  fullText: 'Bình chân không hai lớp vỏ thép không gỉ siêu bền; công dụng: mô tả nằm trong tên hàng đã bị cắt cứng cho vừa giới hạn hai trăm ký tự chuẩn kéo dài thêm phần đuôi; xuất xứ Trung Quốc; Mới 100%',
  maxLength: ECUS_MAX_LENGTH,
  dropped: ['tenHang[trimmed]'],
};
const kqCatTen = chenDieuKhachKhai(cauDaCatTen, {
  declaration: { tenHang: 'Bình chân không hai lớp vỏ thép không gỉ siêu bền; công dụng: mô tả nằm trong tên hàng đã bị cắt cứng cho vừa giới hạn hai trăm ký tự chuẩn kéo dài thêm phần đuôi', congDung: 'giữ nhiệt', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' },
  body: { dimensions: 'đường kính 8 cm x cao 26 cm, miệng 5 cm' },
  hsCode: '96170010',
  thieu: thieuKt,
});
check('#3358 CA BIÊN (P2): cauMay.dropped có tenHang[trimmed] → không cắt nhầm vào tên hàng, báo KHACH_KHAI_CHUA_VAO_CAU',
  kqCatTen.composed.text === cauDaCatTen.text && kqCatTen.bao.some((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU'));

const cauDaCatQc = {
  text: 'Phích nước giữ nhiệt du lịch; thành phần: thép không gỉ 304; quy cách: ghi chú nằm trong thành phần không phải khối quy cách gốc; thông số: công suất 1500W; xuất xứ Trung Quốc; Mới 100%',
  fullText: 'Phích nước giữ nhiệt du lịch; thành phần: thép không gỉ 304; quy cách: ghi chú nằm trong thành phần không phải khối quy cách gốc; thông số: công suất 1500W; quy cách: 1 cái/hộp; xuất xứ Trung Quốc; Mới 100%',
  maxLength: ECUS_MAX_LENGTH,
  dropped: ['quyCach'],
};
const kqCatQc = chenDieuKhachKhai(cauDaCatQc, {
  declaration: { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'thép không gỉ 304; quy cách: ghi chú nằm trong thành phần không phải khối quy cách gốc', quyCach: '1 cái/hộp', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' },
  body: { dimensions: '8 x 8 x 26 cm' },
  hsCode: '96170010',
  thieu: thieuKt,
});
check('#3358 CA BIÊN (P2): cauMay.dropped có quyCach → không cắt nhầm chuỗi "; quy cách:" trong thành phần',
  kqCatQc.composed.text === cauDaCatQc.text
    && kqCatQc.composed.text.includes('thành phần: thép không gỉ 304; quy cách: ghi chú nằm trong thành phần không phải khối quy cách gốc')
    && kqCatQc.bao.some((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU'));

// 8i. CA BIÊN (P2 audit): chuỗi dính "màuxanh" (không khoảng trắng, không dấu hai chấm) KHÔNG bị nhận là màu sắc; "màu:xanh" vẫn khử lặp đúng
await checkMau('#3358 CA BIÊN (P2): chuỗi dính "màuxanh" không bị nhận là màu → vẫn nối "Màu sắc: xanh"',
  { tenHang: 'Phích nước giữ nhiệt', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màuxanh'] }, 'xanh', 'Màu sắc: xanh');
const cMauDinh = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màuxanh', 'Màu sắc: xanh'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
const cMauHaiCham = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màu:xanh', 'Màu sắc: xanh'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
check('#3358 CA BIÊN (P2 composeWithMeta): "màuxanh" không khớp "Màu sắc: xanh" (giữ cả hai), còn "màu:xanh" vẫn khử lặp',
  cMauDinh.text.includes('màuxanh') && cMauDinh.text.includes('Màu sắc: xanh')
    && cMauHaiCham.text.includes('màu:xanh') && !cMauHaiCham.text.includes('Màu sắc: xanh'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
