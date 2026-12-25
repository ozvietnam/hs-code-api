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
const { composeWithMeta, boTienToCongDung, ECUS_MAX_LENGTH } = require('../lib/describe-compose');
const khachChuaVao = (r) => (r._j?.compliance?.warnings || []).filter((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU');
const warnMsg = (r) => khachChuaVao(r).map((w) => w.message).join(' ');
const callAi = (hsCode, decl, extraBody = {}) => {
  mode = 'custom';
  customReply = {
    json: { declaration: { thongSoKyThuat: [], xuatXu: 'CN', donViTinh: 'chiếc', tinhTrang: 'Mới 100%', ...decl } },
    model: 'gemini-2.5-flash',
    provider: 'gemini-free',
  };
  return call({
    hsCode,
    productName: decl.tenHang,
    ...(decl.thanhPhanCauTao ? { material: decl.thanhPhanCauTao } : {}),
    ...(decl.congDung ? { purpose: decl.congDung } : {}),
    origin: 'CN',
    condition: 'Mới 100%',
    ...extraBody,
  });
};

// 8a. Tái hiện chính xác phích nước 96170010 (AI mode): kích thước bắt buộc lọt vào câu <= 200, không lặp "Màu sắc: xanh"
const decl3358 = {
  tenHang: 'Phích nước giữ nhiệt du lịch',
  thanhPhanCauTao: 'thép không gỉ 304',
  thongSoKyThuat: ['dung tích 750 ml', 'màu xanh'],
  congDung: 'Dùng để giữ nhiệt nước khi du lịch',
};
const extra3358 = {
  dimensions: '8 x 8 x 26 cm',
  manufacturer: 'Cong ty TNHH Binh Giu Nhiet Mau',
  attributes: { volumeMl: '750 ml', color: 'xanh' },
};
const r3358 = await callAi('96170010', decl3358, extra3358);
const desc3358 = r3358._j?.customsDescription || '';
const warn3358 = warnMsg(r3358);
check('#3358 phích nước 96170010 (AI): câu <= 200 ký tự và chứa kích thước 8 x 8 x 26 cm',
  r3358._s === 200 && desc3358.length <= ECUS_MAX_LENGTH && desc3358.includes('Kích thước: 8 x 8 x 26 cm') && desc3358.endsWith('xuất xứ Trung Quốc; Mới 100%'));
check('#3358 phích nước 96170010 (AI): không lặp "Màu sắc: xanh" khi câu đã có "màu xanh"',
  desc3358.includes('màu xanh') && !desc3358.includes('Màu sắc: xanh') && !(r3358._j?.descriptionMeta?.fullText || '').includes('Màu sắc: xanh'));
check('#3358 phích nước 96170010 (AI): hết MISSING_DIMENSIONS và không còn KHACH_KHAI_CHUA_VAO_CAU cho Kích thước',
  !hasWarn(r3358, 'MISSING_DIMENSIONS') && !(r3358._j?.compliance?.missingRequired || []).includes('chapterSpecific.dimensions') && !warn3358.includes('Kích thước'));
check('#3358 phích nước 96170010 (AI): chỉ bỏ "Dùng để " ("công dụng: giữ nhiệt nước khi du lịch"), điểm 100, không mất chữ khách',
  desc3358.includes('công dụng: giữ nhiệt nước khi du lịch') && r3358._j?.compliance?.score === 100 && !warn3358.includes('công dụng'));

// 8b. Tái hiện phích nước 96170010 ở chế độ dự phòng (degraded): soSanhSpec cũng khử lặp "màu xanh" / "Màu sắc: xanh" và giữ Kích thước
mode = 'retryable';
const r3358Deg = await call({
  hsCode: '96170010',
  productName: decl3358.tenHang,
  material: decl3358.thanhPhanCauTao,
  purpose: decl3358.congDung,
  origin: 'CN',
  condition: 'Mới 100%',
  technicalSpec: 'dung tích 750 ml; màu xanh',
  ...extra3358,
});
const desc3358Deg = r3358Deg._j?.customsDescription || '';
check('#3358 phích nước 96170010 (degraded): <= 200 ký tự, có Kích thước, không lặp Màu sắc: xanh',
  r3358Deg._s === 200 && desc3358Deg.length <= ECUS_MAX_LENGTH && desc3358Deg.includes('Kích thước: 8 x 8 x 26 cm')
    && desc3358Deg.includes('màu xanh') && !desc3358Deg.includes('Màu sắc: xanh') && !hasWarn(r3358Deg, 'MISSING_DIMENSIONS'));

// 8c. Luật tối giản PR #3366: CHỈ lấy chỗ trống từ chữ lặp, tên biểu thuế máy tự thêm, và "Dùng để " — KHÔNG BAO GIỜ cắt/xoá chữ khách khai so với main
const checkGiuCongDung = async (nhan, hsCode, decl, dimensions, phaiGiu, camChua = null) => {
  const r = await callAi(hsCode, decl, { dimensions });
  const text = r._j?.customsDescription || '';
  check(nhan, text.length <= ECUS_MAX_LENGTH
    && text.normalize('NFC').includes(phaiGiu)
    && (!camChua || !text.includes(camChua))
    && warnMsg(r).includes(`Kích thước: ${dimensions}`));
};

await checkGiuCongDung(
  '#3358 QT 94033000: bỏ "Dùng để " chưa đủ chỗ → hoàn nguyên nguyên vẹn (giữ đủ ", gia đình", không cắt giữa cụm), báo Kích thước',
  '94033000',
  { tenHang: 'Bàn gỗ công nghiệp khung thép sơn tĩnh điện có hộc tủ kéo', thanhPhanCauTao: 'gỗ công nghiệp MDF phủ melamine', congDung: 'Dùng để làm việc trong văn phòng, gia đình' },
  '120 x 60 x 75 cm',
  'công dụng: Dùng để làm việc trong văn phòng, gia đình',
  'làm việc trong văn;',
);
await checkGiuCongDung(
  '#3358 QT 84818099: không cắt "Dùng cho hệ thống phòng cháy chữa cháy" thành "Dùng cho hệ", giữ câu cũ và báo Kích thước chưa vào',
  '84818099',
  { tenHang: 'Van cổng gang mặt bích điều khiển tay quay đóng mở đường ống nước lớn', thanhPhanCauTao: 'gang cầu phủ epoxy chống ăn mòn', thongSoKyThuat: ['áp suất 16 bar'], congDung: 'Dùng cho hệ thống phòng cháy chữa cháy' },
  'DN100 x dài 229 mm',
  'công dụng: Dùng cho hệ thống phòng cháy chữa cháy',
  'Dùng cho hệ;',
);
await checkGiuCongDung(
  '#3358 QT tải trọng 5 tấn: giữ nguyên "có tải trọng trên 5 tấn" và báo Kích thước chưa vào',
  '94033000',
  { tenHang: 'Khung giá đỡ công nghiệp bằng thép hợp kim chịu lực cao cấp dùng nhà xưởng', thanhPhanCauTao: 'thép hợp kim sơn tĩnh điện', congDung: 'Dùng cho xe nâng có tải trọng trên 5 tấn trong kho bãi' },
  '200 x 100 x 50 cm',
  'có tải trọng trên 5 tấn',
);

// 8c-4. 4 ca quyết định mã HS từ dữ liệu thực tế (QT PR #3366): KHÔNG BAO GIỜ xoá thông số không có số của khách khai!
const checkGiuSpec = async (nhan, hsCode, decl, extraBody, phaiGiu) => {
  const r = await callAi(hsCode, decl, extraBody);
  const text = r._j?.customsDescription || '';
  check(nhan, text.length <= ECUS_MAX_LENGTH && phaiGiu.every((s) => text.includes(s)));
};
await checkGiuSpec(
  '#3358 QT 85340020: giữ nguyên thông số quyết định mã "chưa gắn linh kiện điện tử" (không xoá thông số không có số)',
  '85340020',
  { tenHang: 'Mạch in hai lớp phủ sơn hàn màu xanh dùng cho thiết bị điều khiển công nghiệp', thanhPhanCauTao: 'sợi thủy tinh phủ đồng FR4', thongSoKyThuat: ['chưa gắn linh kiện điện tử'], congDung: 'lắp mạch điều khiển' },
  { dimensions: '120 x 80 x 1.6 mm' },
  ['chưa gắn linh kiện điện tử'],
);
await checkGiuSpec(
  '#3358 QT 84145949: giữ nguyên thông số quyết định mã "không lưới bảo vệ" (không xoá thông số không có số)',
  '84145949',
  { tenHang: 'Quạt hướng trục công nghiệp gắn tủ điện làm mát hệ thống máy chủ chuyên dụng', thanhPhanCauTao: 'nhôm đúc, cánh nhựa PBT', thongSoKyThuat: ['không lưới bảo vệ'], congDung: 'làm mát tủ điện' },
  { dimensions: '120 x 120 x 38 mm', attributes: { power: '55 W' } },
  ['không lưới bảo vệ'],
);
await checkGiuSpec(
  '#3358 QT 73079910: giữ nguyên thông số quyết định mã "Không ren; không hàn giáp mối"',
  '73079910',
  { tenHang: 'Phụ kiện nối ống thép mặt bích dùng trong hệ thống cấp thoát nước nhà máy', thanhPhanCauTao: 'thép cacbon mạ kẽm nhúng nóng', thongSoKyThuat: ['Không ren', 'không hàn giáp mối'], congDung: 'nối đường ống dẫn nước' },
  { dimensions: 'DN100 x dày 6 mm' },
  ['Không ren', 'không hàn giáp mối'],
);
await checkGiuSpec(
  '#3358 QT 84834090: giữ nguyên thông số quyết định mã "không tích hợp động cơ"',
  '84834090',
  { tenHang: 'Hộp giảm tốc bánh răng trụ nghiêng dùng trong dây chuyền băng tải công nghiệp', thanhPhanCauTao: 'vỏ gang, bánh răng thép hợp kim', thongSoKyThuat: ['không tích hợp động cơ'], congDung: 'truyền động băng tải' },
  { dimensions: '300 x 250 x 220 mm' },
  ['không tích hợp động cơ'],
);

// 8c-5. Phủ định mọi kiểu (kể cả từ ngoài danh sách cũ như "hạn chế", "đừng", và không dấu, NFD) → KHÔNG BAO GIỜ bị cắt/xoá
await checkGiuCongDung(
  '#3358 QT phủ định lạ "hạn chế" (94036090): giữ trọn "hạn chế đặt nơi ẩm ướt, phòng tắm"',
  '94036090',
  { tenHang: 'Kệ gỗ nhiều tầng ghép khung sắt sơn tĩnh điện đặt phòng khách cao cấp hiện đại', thanhPhanCauTao: 'gỗ MDF phủ veneer', congDung: 'hạn chế đặt nơi ẩm ướt, phòng tắm' },
  '120 x 40 x 180 cm',
  'công dụng: hạn chế đặt nơi ẩm ướt, phòng tắm',
);
await checkGiuCongDung(
  '#3358 QT phủ định lạ "đừng" (94017990): giữ trọn "đừng dùng dưới nước, trên cát lún"',
  '94017990',
  { tenHang: 'Ghế xếp dã ngoại khung nhôm siêu nhẹ có tựa lưng cao kèm túi đựng gọn', thanhPhanCauTao: 'nhôm hợp kim, vải oxford', congDung: 'đừng dùng dưới nước, trên cát lún' },
  '60 x 50 x 80 cm',
  'công dụng: đừng dùng dưới nước, trên cát lún',
);
await checkGiuCongDung(
  '#3358 QT phủ định 39264000: giữ trọn "Để trang trí, không phải đồ chơi trẻ em"',
  '39264000',
  { tenHang: 'Tượng mô hình nhựa trưng bày tủ kính phòng khách thiết kế tinh xảo', thanhPhanCauTao: 'nhựa PVC đặc không chứa chất độc', congDung: 'Để trang trí, không phải đồ chơi trẻ em' },
  '15 x 10 x 25 cm',
  'công dụng: Để trang trí, không phải đồ chơi trẻ em',
);
await checkGiuCongDung(
  '#3358 QT phủ định 39241099 (application không bắt buộc): giữ trọn "không dùng cho trẻ dưới 3 tuổi"',
  '39241099',
  { tenHang: 'Hộp mô hình lắp ghép trưng bày phòng khách bằng nhựa nguyên sinh', thanhPhanCauTao: 'nhựa ABS màu sắc bền đẹp', congDung: 'Dùng để trưng bày, không dùng cho trẻ dưới 3 tuổi' },
  '18 x 12 x 22 cm',
  'không dùng cho trẻ dưới 3 tuổi',
);
await checkGiuCongDung(
  '#3358 QT 94017990 phủ định giữa câu (NFD): giữ trọn "trừ xe tải, xe khách trên 29 chỗ, xe ben"',
  '94017990',
  { tenHang: 'Ghế ngồi gập gọn lắp trong khoang xe du lịch', thanhPhanCauTao: 'vải nỉ', congDung: 'Dùng cho mọi loại xe cắm trại, trừ xe tải, xe khách trên 29 chỗ, xe ben'.normalize('NFD') },
  '60 x 50 x 80 cm',
  'trừ xe tải, xe khách trên 29 chỗ, xe ben',
);
await checkGiuCongDung(
  '#3358 QT 84818099 phủ định liệt kê dài: giữ trọn "...khí nén, hơi bão hòa"',
  '84818099',
  { tenHang: 'Van cổng gang lắp đường ống', thanhPhanCauTao: 'gang cầu', thongSoKyThuat: ['PN16'], congDung: 'Dùng cho nước nóng, không dùng cho xăng, dầu, hóa chất ăn mòn, khí nén, hơi bão hòa' },
  'DN100 x dài 229 mm',
  'không dùng cho xăng, dầu, hóa chất ăn mòn, khí nén, hơi bão hòa',
);

// 8c-6. boTienToCongDung hỗ trợ không dấu & NFD, KHÔNG bỏ "Dùng cho " trước danh từ
check('#3358 boTienToCongDung: hỗ trợ NFD và không dấu "Dung de ", không bỏ "Dùng cho "',
  boTienToCongDung('Dùng để giữ nhiệt nước khi du lịch'.normalize('NFD')) === 'giữ nhiệt nước khi du lịch'
    && boTienToCongDung('Dung de dung nuoc uong, khong dung cho tre em duoi 3 tuoi') === 'dung nuoc uong, khong dung cho tre em duoi 3 tuoi'
    && boTienToCongDung('Dùng cho hệ thống phòng cháy chữa cháy') === 'Dùng cho hệ thống phòng cháy chữa cháy');
const rKhongDauVua = await callAi('96170010', {
  tenHang: 'Phích nước giữ nhiệt du lịch thân tròn hai lớp chân không',
  thanhPhanCauTao: 'inox 304',
  congDung: 'Dung de dung nuoc uong, khong dung cho tre em duoi 3 tuoi',
}, { dimensions: '8 x 8 x 26 cm' });
const descKhongDauVua = rKhongDauVua._j?.customsDescription || '';
check('#3358 QT 96170010 không dấu đủ chỗ sau bỏ "Dung de ": chỉ bỏ "Dung de ", giữ trọn phủ định và chèn Kích thước',
  descKhongDauVua.length <= ECUS_MAX_LENGTH
    && descKhongDauVua.includes('công dụng: dung nuoc uong, khong dung cho tre em duoi 3 tuoi; Kích thước: 8 x 8 x 26 cm'));

// 8c-7. 84818099: KHÔNG BAO GIỜ làm mất điều khách khai mà main đã có ("Loại van: van bi" / "DN100" + "tay quay")
const rVanBi = await callAi('84818099', {
  tenHang: 'Thiết bị đóng mở dòng chảy công nghiệp thân đồng thau hai chiều',
  thanhPhanCauTao: 'đồng thau mạ niken chịu áp',
  congDung: 'Dùng để đóng mở dòng nước đường ống',
}, { dimensions: '8 x 8 x 26 cm', attributes: { valveType: 'van bi', pressureRating: '8 bar' } });
const descVanBi = rVanBi._j?.customsDescription || '';
check('#3358 QT 84818099 van bi / 8 bar / 8 x 8 x 26 cm: tuyệt đối không làm mất "Loại van: van bi" mà main đã có',
  descVanBi.length <= ECUS_MAX_LENGTH && descVanBi.includes('Loại van: van bi'));

const rVan8481 = await callAi('84818099', {
  tenHang: 'Van cổng gang mặt bích lắp đường ống dẫn nước nhà máy',
  thanhPhanCauTao: 'gang cầu phủ sơn epoxy',
  thongSoKyThuat: ['tay quay'],
  congDung: 'đóng mở dòng nước công nghiệp',
}, { dimensions: 'DN100', attributes: { pressureRating: 'PN16' } });
const descVan8481 = rVan8481._j?.customsDescription || '';
check('#3358 QT 84818099 van cổng PN16/DN100/tay quay: giữ nguyên DN100 và "tay quay", không đổi 1 trường bắt buộc lấy 1 trường khác',
  descVan8481.length <= ECUS_MAX_LENGTH
    && descVan8481.includes('Kích thước: DN100')
    && descVan8481.includes('thông số: tay quay')
    && !descVan8481.includes('PN16')
    && warnMsg(rVan8481).includes('Áp suất làm việc: PN16'));

// 8c-8. Giữ nguyên dấu phẩy ", " gốc trong "đựng cơm, canh, thức ăn" (không đổi thành "; ") khi chỉ bỏ "Dùng để "
const rComCanh = await callAi('96170010', {
  tenHang: 'Hộp giữ nhiệt chân không hai lớp nắp kín',
  thanhPhanCauTao: 'thép không gỉ 304',
  thongSoKyThuat: ['dung tích 1000 ml'],
  congDung: 'Dùng để đựng cơm, canh, thức ăn',
}, { dimensions: '15 x 15 x 22 cm' });
const descComCanh = rComCanh._j?.customsDescription || '';
check('#3358 QT dấu phẩy gốc: bỏ "Dùng để ", giữ nguyên "đựng cơm, canh, thức ăn" (không đổi thành "; ") và chèn Kích thước',
  descComCanh.length <= ECUS_MAX_LENGTH
    && descComCanh.includes('công dụng: đựng cơm, canh, thức ăn; Kích thước: 15 x 15 x 22 cm')
    && !descComCanh.includes('đựng cơm; canh; thức ăn'));

// 8c-9. Nhường chỗ bằng cách bỏ đúng tên biểu thuế máy tự kèm (tenBieuThue) để chèn trường bắt buộc, giữ nguyên 100% chữ khách
const { chenDieuKhachKhai } = require('../lib/describe-noi-mau');
const thieuKt = [{ key: 'dimensions', labelVi: 'Kích thước' }];
const cauCoTenBieuThue = {
  text: 'Phích nước giữ nhiệt du lịch; Phích chân không và các loại bình chân không khác; thành phần: thép không gỉ 304; thông số: dung tích 750 ml; xuất xứ Trung Quốc; Mới 100%',
  fullText: 'Phích nước giữ nhiệt du lịch; Phích chân không và các loại bình chân không khác; thành phần: thép không gỉ 304; thông số: dung tích 750 ml; xuất xứ Trung Quốc; Mới 100%',
  tenBieuThue: 'Phích chân không và các loại bình chân không khác',
  maxLength: ECUS_MAX_LENGTH,
  dropped: [],
};
const kqBoTbt = chenDieuKhachKhai(cauCoTenBieuThue, {
  declaration: { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'thép không gỉ 304', thongSoKyThuat: ['dung tích 750 ml'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' },
  body: { dimensions: 'đường kính 8 cm x cao 26 cm, miệng 5 cm' },
  hsCode: '96170010',
  thieu: thieuKt,
});
check('#3358 bỏ tenBieuThue máy tự kèm để chèn Kích thước bắt buộc: không mất chữ khách khai, độ dài <= 200',
  kqBoTbt.composed.length <= ECUS_MAX_LENGTH
    && kqBoTbt.composed.text.includes('Kích thước: đường kính 8 cm x cao 26 cm, miệng 5 cm')
    && !kqBoTbt.composed.text.includes('Phích chân không và các loại bình chân không khác')
    && kqBoTbt.composed.tenBieuThue === null
    && kqBoTbt.composed.dropped.includes('tenBieuThue')
    && kqBoTbt.bao.length === 0);

// 8d. Ca ngược 1: khi câu đã đủ chỗ không bị tràn, giữ nguyên công dụng đầy đủ
const r3358DuCho = await callAi('96170010', {
  tenHang: 'Phích giữ nhiệt',
  thanhPhanCauTao: 'inox 304',
  thongSoKyThuat: ['màu xanh'],
  congDung: 'Dùng để giữ nhiệt nước khi du lịch',
}, { dimensions: '8 x 8 x 26 cm', attributes: { color: 'xanh' } });
const desc3358DuCho = r3358DuCho._j?.customsDescription || '';
check('#3358 CA NGƯỢC 1: câu đủ chỗ không tràn → giữ nguyên công dụng đầy đủ và không cắt gì',
  desc3358DuCho.length <= ECUS_MAX_LENGTH && desc3358DuCho.includes('công dụng: Dùng để giữ nhiệt nước khi du lịch')
    && desc3358DuCho.includes('Kích thước: 8 x 8 x 26 cm') && !desc3358DuCho.includes('Màu sắc: xanh')
    && (r3358DuCho._j?.descriptionMeta?.dropped || []).length === 0);

// 8e. Ca ngược 2 + 4 ca thật của QT về khử lặp màu: CHỈ khử lặp khi "màu <X>" đứng riêng trọn 1 đoạn giữa hai dấu ngăn
const checkMau = async (ten, decl, colorVal, mong, co = true) => {
  const r = await callAi('96170010', decl, { attributes: { color: colorVal } });
  const text = r._j?.customsDescription || '';
  check(ten, co ? text.includes(mong) : !text.includes(mong));
};
await checkMau('#3358 CA NGƯỢC 2a: câu chưa có chữ "màu xanh" → nối "Màu sắc: xanh" bình thường',
  { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['dung tích 750 ml'] }, 'xanh', 'Màu sắc: xanh');
await checkMau('#3358 CA NGƯỢC 2b: câu ghi "màu xanh" nhưng khách khai "đỏ" → không coi là trùng, nối "Màu sắc: đỏ"',
  { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu xanh'] }, 'đỏ', 'Màu sắc: đỏ');
await checkMau('#3358 CA NGƯỢC 2c: câu có "trà xanh" (không có chữ "màu") → không ăn nhầm chuỗi con, vẫn nối "Màu sắc: xanh"',
  { tenHang: 'Bình pha trà xanh giữ nhiệt', thanhPhanCauTao: 'inox 304' }, 'xanh', 'Màu sắc: xanh');
await checkMau('#3358 CA NGƯỢC 2d: câu có "màu xanh" nhưng khách khai cụ thể "xanh dương" → vẫn nối "Màu sắc: xanh dương"',
  { tenHang: 'Phích nước giữ nhiệt', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu xanh'] }, 'xanh dương', 'Màu sắc: xanh dương');
await checkMau('#3358 CA NGƯỢC 2e: câu có "mẫu xanh" (không phải "màu xanh") → vẫn nối "Màu sắc: xanh"',
  { tenHang: 'Phích nước mẫu xanh', thanhPhanCauTao: 'inox 304' }, 'xanh', 'Màu sắc: xanh');
await checkMau('#3358 CA BIÊN (P2): chuỗi dính "màuxanh" không bị nhận là màu → vẫn nối "Màu sắc: xanh"',
  { tenHang: 'Phích nước giữ nhiệt', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màuxanh'] }, 'xanh', 'Màu sắc: xanh');
await checkMau('#3358 QT màu bộ phận con: tên "Bình giữ nhiệt nắp màu đỏ" + color "đỏ" → vẫn giữ "Màu sắc: đỏ"',
  { tenHang: 'Bình giữ nhiệt nắp màu đỏ', thanhPhanCauTao: 'inox 304' }, 'đỏ', 'Màu sắc: đỏ');
await checkMau('#3358 QT màu 1: "Bình giữ nhiệt dây đeo màu đen" + color "đen" → không ăn nhầm màu dây, vẫn giữ "Màu sắc: đen"',
  { tenHang: 'Bình giữ nhiệt dây đeo màu đen', thanhPhanCauTao: 'inox 304' }, 'đen', 'Màu sắc: đen');
await checkMau('#3358 QT màu 2: "Bình giữ nhiệt hiệu Màu Đỏ" + color "đỏ" → không ăn nhầm tên hiệu, vẫn giữ "Màu sắc: đỏ"',
  { tenHang: 'Bình giữ nhiệt hiệu Màu Đỏ', thanhPhanCauTao: 'inox 304' }, 'đỏ', 'Màu sắc: đỏ');
await checkMau('#3358 QT màu 3: thongSo "nhãn dán màu trắng" + color "trắng" → không ăn nhầm màu nhãn, vẫn giữ "Màu sắc: trắng"',
  { tenHang: 'Bình giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['nhãn dán màu trắng'] }, 'trắng', 'Màu sắc: trắng');
await checkMau('#3358 QT màu 4: thongSo "hộp màu nâu" + color "nâu" → không ăn nhầm màu hộp, vẫn giữ "Màu sắc: nâu"',
  { tenHang: 'Bình giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['hộp màu nâu'] }, 'nâu', 'Màu sắc: nâu');
await checkMau('#3358 QT khử lặp thật 1: "Bình giữ nhiệt, màu trắng" + color "trắng" → khử lặp, không nối "Màu sắc: trắng"',
  { tenHang: 'Bình giữ nhiệt, màu trắng', thanhPhanCauTao: 'inox 304' }, 'trắng', 'Màu sắc: trắng', false);
await checkMau('#3358 QT khử lặp thật 2: thongSo "màu trắng; dung tích 500ml" + color "trắng" → khử lặp, không nối "Màu sắc: trắng"',
  { tenHang: 'Bình giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu trắng', 'dung tích 500ml'] }, 'trắng', 'Màu sắc: trắng', false);
await checkMau('#3358 QT khử lặp thật 3: tên "nắp màu xanh" + thongSo độc lập "màu đỏ" + color "đỏ" → khử lặp, không nối "Màu sắc: đỏ"',
  { tenHang: 'Bình giữ nhiệt nắp màu xanh', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu đỏ'] }, 'đỏ', 'Màu sắc: đỏ', false);
await checkMau('#3358 QT khử lặp thật 4: thongSo "màu:xanh" + color "xanh" → khử lặp, không nối "Màu sắc: xanh"',
  { tenHang: 'Bình giữ nhiệt du lịch', thanhPhanCauTao: 'inox 304', thongSoKyThuat: ['màu:xanh'] }, 'xanh', 'Màu sắc: xanh', false);

const cMauKhac = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màu xanh', 'Màu sắc: đỏ'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
const cMauTrung = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màu xanh', 'Màu sắc: xanh'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
const cMauDinh = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màuxanh', 'Màu sắc: xanh'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
const cMauHaiCham = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['màu:xanh', 'Màu sắc: xanh'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
const cMauNhanHop = composeWithMeta({ tenHang: 'Phích giữ nhiệt', thongSoKyThuat: ['nhãn dán màu trắng', 'Màu sắc: trắng', 'hộp màu nâu', 'Màu sắc: nâu'], xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' });
check('#3358 CA NGƯỢC 2f (composeWithMeta): khử lặp đúng "màu xanh"/"màu:xanh", giữ nguyên khi khác màu, dính chữ hoặc màu nhãn/hộp',
  cMauTrung.text.includes('màu xanh') && !cMauTrung.text.includes('Màu sắc: xanh')
    && cMauKhac.text.includes('màu xanh') && cMauKhac.text.includes('Màu sắc: đỏ')
    && cMauDinh.text.includes('màuxanh') && cMauDinh.text.includes('Màu sắc: xanh')
    && cMauHaiCham.text.includes('màu:xanh') && !cMauHaiCham.text.includes('Màu sắc: xanh')
    && cMauNhanHop.text.includes('nhãn dán màu trắng') && cMauNhanHop.text.includes('Màu sắc: trắng')
    && cMauNhanHop.text.includes('hộp màu nâu') && cMauNhanHop.text.includes('Màu sắc: nâu'));

// 8f. Ca ngược 3: trường bắt buộc quá dài vượt hẳn trần 200 → trung thực báo KHACH_KHAI_CHUA_VAO_CAU, không cắt nát câu
const tenDai = 'Phích nước giữ nhiệt chân không hai lớp vỏ sơn tĩnh điện';
const congDungDayDu = 'Dùng để giữ nhiệt nước khi du lịch';
const ktQuaDai = 'dài 120 cm, rộng 80 cm, cao 60 cm, đường kính miệng 15 cm, đường kính đáy 12 cm, độ dày thành 5 mm';
const r3358QuaDai = await callAi('96170010', {
  tenHang: tenDai,
  thanhPhanCauTao: 'thép không gỉ 304',
  thongSoKyThuat: ['dung tích 750 ml'],
  congDung: congDungDayDu,
}, { dimensions: ktQuaDai });
const desc3358QuaDai = r3358QuaDai._j?.customsDescription || '';
check('#3358 CA NGƯỢC 3: trường bắt buộc quá dài vượt trần 200 → trung thực báo KHACH_KHAI_CHUA_VAO_CAU và không cắt nát câu',
  desc3358QuaDai.length <= ECUS_MAX_LENGTH
    && desc3358QuaDai.startsWith(tenDai)
    && desc3358QuaDai.includes(`công dụng: ${congDungDayDu}`)
    && desc3358QuaDai.endsWith('xuất xứ Trung Quốc; Mới 100%')
    && warnMsg(r3358QuaDai).includes(`Kích thước: ${ktQuaDai}`)
    && hasWarn(r3358QuaDai, 'MISSING_DIMENSIONS'));

// 8g. CA NGƯỢC 4 (P1 audit): không xóa trắng trường BẮT BUỘC congDung (application, không lặp tên hàng) để đổi lấy dimensions
const tenBinhAudit = 'Bình chân không hai lớp vỏ sơn tĩnh điện cao cấp kèm quai xách bằng silicone';
const cdBatBuoc = 'đựng đồ uống nóng lạnh';
const ktAudit = 'đường kính 8 cm x cao 26 cm, miệng 5 cm';
const r3358GiuCdBatBuoc = await callAi('96170010', {
  tenHang: tenBinhAudit,
  thanhPhanCauTao: 'thép không gỉ 304',
  congDung: cdBatBuoc,
}, { dimensions: ktAudit });
const descGiuCd = r3358GiuCdBatBuoc._j?.customsDescription || '';
check('#3358 CA NGƯỢC 4 (P1): không xóa trắng công dụng bắt buộc (application) của 9617, hoàn nguyên và báo KHACH_KHAI_CHUA_VAO_CAU + MISSING_DIMENSIONS',
  descGiuCd.length <= ECUS_MAX_LENGTH
    && descGiuCd.includes(`công dụng: ${cdBatBuoc}`)
    && warnMsg(r3358GiuCdBatBuoc).includes(`Kích thước: ${ktAudit}`)
    && hasWarn(r3358GiuCdBatBuoc, 'MISSING_DIMENSIONS')
    && (r3358GiuCdBatBuoc._j?.compliance?.score || 0) < 100);

// 8h. CA BIÊN (P2 audit): không cắt nhầm vào tenHang/thanhPhan khi cauMay.dropped đã có tenHang[trimmed] hoặc congDung
const cauDaCatTen = {
  text: 'Bình chân không hai lớp vỏ thép không gỉ siêu bền; công dụng: Dùng để mô tả nằm trong tên hàng đã bị cắt cứng cho vừa giới hạn hai trăm ký tự chuẩn; xuất xứ Trung Quốc; Mới 100%',
  fullText: 'Bình chân không hai lớp vỏ thép không gỉ siêu bền; công dụng: Dùng để mô tả nằm trong tên hàng đã bị cắt cứng cho vừa giới hạn hai trăm ký tự chuẩn kéo dài thêm; xuất xứ Trung Quốc; Mới 100%',
  maxLength: ECUS_MAX_LENGTH,
  dropped: ['tenHang[trimmed]'],
};
const kqCatTen = chenDieuKhachKhai(cauDaCatTen, {
  declaration: { tenHang: 'Bình chân không hai lớp vỏ thép không gỉ siêu bền; công dụng: Dùng để mô tả nằm trong tên hàng đã bị cắt cứng cho vừa giới hạn hai trăm ký tự chuẩn kéo dài thêm', congDung: 'giữ nhiệt', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' },
  body: { dimensions: '8 x 8 x 26 cm' },
  hsCode: '96170010',
  thieu: thieuKt,
});
check('#3358 CA BIÊN (P2): cauMay.dropped có tenHang[trimmed] → không cắt nhầm vào tên hàng, báo KHACH_KHAI_CHUA_VAO_CAU',
  kqCatTen.composed.text === cauDaCatTen.text && kqCatTen.bao.some((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU'));

const cauDaCatCd = {
  text: 'Phích nước giữ nhiệt du lịch; thành phần: thép không gỉ 304; công dụng: Dùng để ghi chú nằm trong thành phần không phải khối công dụng gốc dài hơn bình thường; xuất xứ Trung Quốc; Mới 100%',
  fullText: 'Phích nước giữ nhiệt du lịch; thành phần: thép không gỉ 304; công dụng: Dùng để ghi chú nằm trong thành phần không phải khối công dụng gốc dài hơn bình thường; công dụng: giữ nhiệt; xuất xứ Trung Quốc; Mới 100%',
  maxLength: ECUS_MAX_LENGTH,
  dropped: ['congDung'],
};
const kqCatCd = chenDieuKhachKhai(cauDaCatCd, {
  declaration: { tenHang: 'Phích nước giữ nhiệt du lịch', thanhPhanCauTao: 'thép không gỉ 304; công dụng: Dùng để ghi chú nằm trong thành phần không phải khối công dụng gốc dài hơn bình thường', congDung: 'giữ nhiệt', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%' },
  body: { dimensions: '8 x 8 x 26 cm' },
  hsCode: '96170010',
  thieu: thieuKt,
});
check('#3358 CA BIÊN (P2): cauMay.dropped có congDung → không đụng chuỗi "; công dụng:" trong thành phần',
  kqCatCd.composed.text === cauDaCatCd.text
    && kqCatCd.composed.text.includes('thành phần: thép không gỉ 304; công dụng: Dùng để ghi chú')
    && kqCatCd.bao.some((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
