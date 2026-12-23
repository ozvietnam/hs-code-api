// Test luồng đầu vào kiểu ERP (tiêu đề Taobao tiếng Trung) cho /api/suggest.
// LLM được giả lập để kiểm TẤT ĐỊNH các bước quanh LLM: hiểu hàng, tìm ứng viên
// bằng dữ kiện tiếng Việt, kiểm cấp 8 số, cửa chặn độ tin thấp, không cache kết
// quả kém. Không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { TEST_DATA_DIR } from './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
{
  fs.mkdirSync(path.join(TEST_DATA_DIR, 'so-tay'), { recursive: true });
  const st8481 = JSON.parse(fs.readFileSync('data/so-tay/8481.json', 'utf8'));
  st8481.dong8 = (st8481.dong8 || []).map((d) => (d.hs === '84814010' ? { ...d, dieuKienSo: (d.dieuKienSo || []).filter((c) => c.fact !== 'chatLieu') } : d));
  fs.writeFileSync(path.join(TEST_DATA_DIR, 'so-tay/8481.json'), JSON.stringify(st8481));
}
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'test-token';

let rerankReply = null;
const calls = [];
const llmTier = require('../lib/llm-tier');
llmTier.callLLMJson = async (system, user) => {
  calls.push(system.slice(0, 40));
  if (system.includes('DỮ KIỆN HÀNG HÓA')) {
    if (user.includes('碳酸饮料')) {
      return { json: { tenHangVi: 'nước ngọt có ga', banChat: 'đồ uống có ga khác dùng ngay được không cần pha loãng, chai thủy tinh', thuongHieu: 'Coca-Cola', noiSanXuat: 'MX' }, provider: 'stub', model: 'stub' };
    }
    if (user.includes('可口可乐')) {
      return { json: { tenHangVi: 'nước ngọt có ga', banChat: 'đồ uống có ga vị cola, có đường mía, đóng chai thủy tinh 355ml', thanhPhan: 'nước, đường mía, CO2, hương liệu', thuongHieu: 'Coca-Cola', noiSanXuat: 'MX' }, provider: 'stub', model: 'stub' };
    }
    return { json: { tenHangVi: 'hàng thử', banChat: 'hàng thử nghiệm' }, provider: 'stub', model: 'stub' };
  }
  if (system.includes('mã HS 4 số')) return { json: { headings: ['2202'] }, provider: 'stub', model: 'stub' };
  return { json: rerankReply, provider: 'stub', model: 'stub' };
};
console.error = () => {};
console.warn = () => {};

const { checkSubheading } = require('../lib/subheading-check.js');
const { understandQuery } = require('../lib/query-understand.js');
const handler = require('../api/suggest.js');

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
}
async function suggest(description) {
  const res = { _s: 0, _j: null, setHeader() {}, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await handler({ method: 'POST', url: '/api/suggest', query: {}, headers: { authorization: 'Bearer test-token' }, body: { description } }, res);
  return res._j || {};
}

// 1. Kiểm cấp 8 số
const s1 = checkSubheading('22021020', 'nước ngọt có ga vị cola đóng chai thủy tinh');
check('subheading: nước tăng lực không có dấu hiệu → cờ', s1.ok === false && s1.alternative === '22021030', JSON.stringify(s1));
// Máy thật 23/12/2026: giày chạy bộ bị chọn dòng giày đấu vật, lời cảnh báo lại chỉ sang dòng giày gắn đinh vì trùng chữ rời "đế".
const sGiay = checkSubheading('64041120', 'Giày chạy bộ nam mũ vải dệt polyester đế ngoài cao su size 42');
check('subheading: giày chạy bộ ở dòng đấu vật → cờ, chỉ sang "Loại khác" 64041190', sGiay.ok === false && sGiay.alternative === '64041190', JSON.stringify(sGiay));
for (const [ma, ten, dung, vi] of [
  ['64041120', 'Dép thể thao có gắn đinh, mũ vải', '64041110', 'gọi đủ tên một vế'],
  ['64041120', 'Giày thể thao có gắn đinh, mũ vải', '64041110', '"Giày, dép có gắn đinh": điều kiện chung cho cả hai tên'],
  ['64062010', 'Đế giày bằng nhựa plastic', '64062020', 'tên dòng chỉ có một chữ riêng'],
  ['28273920', 'Bột coban clorua', '28273910', 'tên dòng chỉ có một chữ riêng'],
  ['29242920', 'Chất tạo ngọt tổng hợp aspartame', '29242910', 'tên dòng chỉ có một chữ riêng'],
  ['12122911', 'Rong biển khô nấu chè', '12122919', '"Loại khác" trần trước "Loại khác, đông lạnh"'],
  ['84798910', 'Máy dán nhãn tự động', '84798969', '"Loại khác" trần trước "Loại khác, không hoạt động bằng điện"'],
  ['70109010', 'Chai thủy tinh', '70109099', '"Chai, lọ … đựng thuốc": một chữ đầu danh sách chưa đủ'],
  ['19059010', 'Bánh bột nhào nhân đậu đỏ', '19059040', '"Các loại bánh không bột" là vế phủ định, không khớp hàng có bột'],
  ['19059010', 'Bánh quy ngọt vị bơ 190g', '19059090', '"Bánh quy không ngọt khác" không khớp bánh quy ngọt'],
  ['84729010', 'Máy đục lỗ giấy văn phòng không hoạt động bằng điện', '84729090', 'khách nói không dùng điện'],
  ['84798910', 'Máy dán nhãn tự động hoạt động bằng điện', '84798969', 'dòng "không hoạt động bằng điện" trái lời khách'],
  ['64041120', 'Giày thể thao không gắn đinh, mũ vải', '64041190', 'khách nói không gắn đinh'],
  ['21069092', 'Bột ngũ cốc pha sẵn', '21069099', '"Nước cốt dừa, đã hoặc chưa làm thành bột": phần tuỳ chọn không phải điều kiện'],
  ['96019012', 'Bình trang trí bằng xương', '96019099', 'không ghép tên qua dấu chấm phẩy'],
  ['21069092', 'Thạch rau câu vị sữa', '21069099', '"Kem không sữa": chữ nằm trong vế phủ định không tính'],
]) {
  const r = checkSubheading(ma, ten);
  check(`subheading: "${ten}" ở ${ma} → chỉ sang ${dung} (${vi})`, r.ok === false && r.alternative === dung, JSON.stringify(r.alternative));
}
{
  const t0 = Date.now();
  checkSubheading('64041120', 'giày đế '.repeat(40000));
  check('subheading: mô tả 80.000 từ lặp dưới 2 giây', Date.now() - t0 < 2000, String(Date.now() - t0));
}
check('subheading: có chữ "tăng lực" → qua', checkSubheading('22021020', 'Nước tăng lực Red Bull lon 250ml').ok);
// Dòng có điều kiện số trong sổ tay: ký hiệu ren M8x30 là đường kính → không cảnh báo "đòi đường kính, thân" (prod 25/10/2026);
// M20 trái ngưỡng ≤ 16 mm → vẫn cảnh báo, nêu đúng số và chỉ dòng .90. Chỉ khi công tắc sổ tay HS_SO_TAY bật (Dockerfile: full);
// tắt → y từng byte như origin/main 55ef84d (ảnh chụp dưới).
const BOLT = 'Bu lông lục giác bằng thép mạ kẽm M8x30, kèm đai ốc';
const BOLT_ORIGIN_MAIN = {"ok":false,"hsCode":"73181510","distinctive":["duong","kinh","than"],"alternative":"73181590","alternativeName":"- - - Loại khác","reasonVi":"Mã 73181510 (\"Đường kính ngoài của thân không quá 16 mm\") đòi dấu hiệu \"duong\", \"kinh\", \"than\" nhưng mô tả không có. Dòng cùng phân nhóm phù hợp hơn: 73181590 (\"Loại khác\")."};
const soTayEnv = process.env.HS_SO_TAY;
delete process.env.HS_SO_TAY;
check('subheading: HS_SO_TAY tắt (không đặt) → bu lông M8x30 vẫn cờ cũ, y từng byte origin/main', JSON.stringify(checkSubheading('73181510', BOLT)) === JSON.stringify(BOLT_ORIGIN_MAIN), JSON.stringify(checkSubheading('73181510', BOLT)));
process.env.HS_SO_TAY = 'off';
check('subheading: HS_SO_TAY=off → y từng byte origin/main', JSON.stringify(checkSubheading('73181510', BOLT)) === JSON.stringify(BOLT_ORIGIN_MAIN));
process.env.HS_SO_TAY = 'full';
const sBolt = checkSubheading('73181510', BOLT);
check('subheading: HS_SO_TAY=full → bu lông M8x30 qua bằng điều kiện số sổ tay', sBolt.ok === true && sBolt.reason === 'SO_TAY_THOA', JSON.stringify(sBolt));
const sM20 = checkSubheading('73181510', 'M20x80 bu lông');
check('subheading: bu lông M20x80 → cờ, nêu 20 mm, gợi ý 73181590', sM20.ok === false && sM20.alternative === '73181590' && /20 mm/.test(sM20.reasonVi), JSON.stringify(sM20));
check('subheading: không có ký hiệu / chữ đường kính → cờ như cũ', checkSubheading('73181510', 'Bu lông lục giác thép mạ kẽm').ok === false);
// Sổ tay chỉ chấm vế đường kính của 8481.40.10 ("Bằng đồng hoặc hợp kim đồng" chưa mô hình) → THOẢ đường kính không đủ để
// bỏ cảnh báo thiếu "đồng / hợp kim" — lời cảnh báo giữ nguyên bản cũ.
const sVan = checkSubheading('84814010', 'Van an toàn bằng thép DN40');
check('subheading: van thép DN40 chọn 84814010 → vẫn cờ thiếu "dong/hop/kim" dù vế đường kính THOẢ (vế đồng chưa được chấm)', sVan.ok === false && /đòi dấu hiệu "dong", "hop", "kim"/.test(sVan.reasonVi), JSON.stringify(sVan));
if (soTayEnv === undefined) delete process.env.HS_SO_TAY; else process.env.HS_SO_TAY = soTayEnv;
check('subheading: dòng "Loại khác" không bị cờ', checkSubheading('22021090', 'nước ngọt').ok);

// 2. Hiểu hàng
const u0 = await understandQuery('Nước ngọt có ga chai 355ml');
check('understand: tiếng Việt không gọi LLM', u0.applied === false && u0.reason === 'NO_CJK');
const u1 = await understandQuery('进口墨西哥可口可乐玻璃瓶蔗糖 mexico Coca Cola珍藏版355ml汽水');
check('understand: tiêu đề Trung → dữ kiện Việt', u1.applied && /nước ngọt có ga/.test(u1.searchText) && u1.facts.noiSanXuat === 'MX', JSON.stringify(u1));
check('understand: câu tìm kiếm không còn chữ Hán, không có tên thương hiệu làm tên hàng', !/[一-鿿]/.test(u1.searchText) && !/coca/i.test(u1.facts.tenHangVi));

// 3. Luồng đầy đủ: AI chọn nước tăng lực nhưng lý do tự phủ định → đổi sang dòng có ga
rerankReply = { suggestions: [
  { hsCode: '22021020', confidence: 85, reasoning: 'Đây là nước ngọt thông thường (Cola), không phải nước tăng lực, nhưng vẫn thuộc nước giải khát có ga.', gir: null },
  { hsCode: '22021090', confidence: 40, reasoning: 'Loại khác', gir: null },
] };
const r1 = await suggest('进口墨西哥可口可乐玻璃瓶蔗糖 mexico Coca Cola珍藏版355ml汽水');
const codes1 = (r1.suggestions || []).map((s) => s.hsCode);
check('suggest: queryUnderstanding.applied', r1.queryUnderstanding?.applied === true, JSON.stringify(r1.queryUnderstanding));
check('suggest: ứng viên có nhóm 2202, không có 2939 (cocaine)', (r1.evidence || []).some((e) => String(e.hsCode).startsWith('2202')) && !(r1.evidence || []).some((e) => String(e.hsCode).startsWith('2939')), JSON.stringify((r1.evidence || []).map((e) => e.hsCode)));
check('suggest: AI tự mâu thuẫn → 2202.10.30 lên đầu', codes1[0] === '22021030', JSON.stringify(codes1));
check('suggest: có cảnh báo subheading-self-contradiction', (r1.antiPatternWarnings || []).some((w) => w.id === 'subheading-self-contradiction'));

// 4. Độ tin thấp → NEEDS_EXPERT, không cache
rerankReply = { suggestions: [{ hsCode: '22021090', confidence: 15, reasoning: 'Không chắc.', gir: null }] };
const lowDesc = 'Nước giải khát đóng chai loại mới 500ml thử nghiệm';
const r2 = await suggest(lowDesc);
check('suggest: conf 15 → NEEDS_EXPERT/LOW_CONFIDENCE', r2.status === 'NEEDS_EXPERT' && r2.nextAction?.reasonCode === 'LOW_CONFIDENCE', JSON.stringify({ s: r2.status, n: r2.nextAction }));
const r3 = await suggest(lowDesc);
check('suggest: kết quả độ tin thấp không bị cache', !r3.cached);

// 5. Độ tin bình thường vẫn cache như cũ
rerankReply = { suggestions: [{ hsCode: '22021030', confidence: 80, reasoning: 'Nước có ga có hương liệu.', gir: null }] };
const okDesc = 'Nước ngọt có ga có hương liệu đóng chai 500ml';
await suggest(okDesc);
const r5 = await suggest(okDesc);
check('suggest: độ tin ≥ 40 vẫn cache', r5.cached === true);

// 6. Xuất xứ: nơi sản xuất ≠ nơi mua
const { originAssessment } = require('../lib/origin-hints.js');
const o1 = originAssessment('进口墨西哥可口可乐玻璃瓶蔗糖 mexico Coca Cola珍藏版355ml汽水');
check('origin: 墨西哥 + 进口 → MX, không áp C/O E', o1.detectedOrigin === 'MX' && o1.acftaApplicable === false, JSON.stringify(o1));
check('origin: 韩版 là phong cách, không phải xuất xứ', originAssessment('韩版宽松卫衣女').detectedOrigin === null);
check('origin: hàng TQ thường → không cảnh báo', originAssessment('小米充电宝20000毫安快充').acftaApplicable === null);
check('suggest: response có originAssessment MX', r1.originAssessment?.detectedOrigin === 'MX', JSON.stringify(r1.originAssessment));

// 7. Kiểm mô tả khai: chữ Hán + xuất xứ mâu thuẫn
const { validateDeclaration } = require('../lib/declaration-validator.js');
const v1 = validateDeclaration(
  { tenHang: 'Coca-Cola Mexico nhập khẩu đường mía 355ml soda / 进口墨西哥可口可乐', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, donViTinh: 'Chai' },
  '22021030',
  { sourceText: '进口墨西哥可口可乐玻璃瓶蔗糖 mexico Coca Cola珍藏版355ml汽水' },
);
const codesV = (v1.warnings || []).map((w) => w.code);
check('validator: chữ Hán trong mô tả → CJK_IN_DECLARATION', codesV.includes('CJK_IN_DECLARATION'), JSON.stringify(codesV));
check('validator: khai CN nhưng tiêu đề Mexico → ORIGIN_CONFLICT', codesV.includes('ORIGIN_CONFLICT'), JSON.stringify(codesV));

// 8. Mâu thuẫn có/không: nhãn "không có ga" cho hàng "có ga" (Coca-Cola → 2202.99.50 conf 90)
const { checkPolarity } = require('../lib/subheading-check.js');
const p1 = checkPolarity('22029950', 'nước ngọt có ga; đồ uống có ga, chai thủy tinh');
check('polarity: "không có ga" vs mô tả "có ga" → cờ, gợi ý 2202.10.30', p1.ok === false && p1.conflicts[0]?.feature === 'ga' && p1.alternative === '22021030', JSON.stringify(p1));
check('polarity: nước trái cây không có ga → 2202.99.50 qua', checkPolarity('22029950', 'Nước ép táo đóng chai, không có ga').ok);
check('polarity: "ko có khung" viết tắt hiểu là phủ định', checkPolarity('85183020', 'Tai nghe có dây, ko có khung chụp qua đầu').ok);
check('polarity: mô tả không nói có/không → qua', checkPolarity('22029950', 'Đồ uống đóng chai 500ml').ok);

rerankReply = { suggestions: [
  { hsCode: '22029950', confidence: 90, reasoning: 'Đồ uống dùng ngay.', gir: null },
] };
const polDesc = '墨西哥原装进口 可口可乐 玻璃瓶 355ml*12瓶 碳酸饮料';
const r8 = await suggest(polDesc);
const codes8 = (r8.suggestions || []).map((s) => s.hsCode);
check('suggest: mã "không có ga" xuống cuối, 2202.10.30 lên đầu', codes8[0] === '22021030' && codes8[codes8.length - 1] === '22029950', JSON.stringify(codes8));
check('suggest: mâu thuẫn có/không → NEEDS_EXPERT/FEATURE_CONFLICT', r8.status === 'NEEDS_EXPERT' && r8.nextAction?.reasonCode === 'FEATURE_CONFLICT', JSON.stringify({ s: r8.status, n: r8.nextAction }));
check('suggest: có cảnh báo feature-polarity-conflict', (r8.antiPatternWarnings || []).some((w) => w.id === 'feature-polarity-conflict'));
check('suggest: kết quả mâu thuẫn không bị cache', !(await suggest(polDesc)).cached);

// Dòng ngược lời khách (#3228): khách khẳng định thì chỉ báo người xem, giữ nguyên thứ tự mã; khách phủ định rõ mới đưa đúng mã đối ứng lên đầu.
for (const [cau, vao, ra] of [
  ['Bình lọc nước gia đình hoạt động bằng điện 220V', ['84212123', '84212122'], ['84212123', '84212122']],
  ['Bộ lọc nước máy và thiết bị lọc nước gia đình không hoạt động bằng điện, hoạt động bằng áp lực nước', ['84212122', '84212123'], ['84212123', '84212122']],
]) {
  rerankReply = { suggestions: vao.map((hsCode, i) => ({ hsCode, confidence: 85 - 30 * i, reasoning: 'Theo mô tả.', gir: null })) };
  const r = await suggest(cau); const ma = (r.suggestions || []).map((s) => s.hsCode);
  check(`suggest: "${cau}" ra thứ tự ${ra.join(', ')} và có cảnh báo`, ma.join() === ra.join() && r.status === 'NEEDS_EXPERT' && (r.antiPatternWarnings || []).some((w) => w.id === 'feature-polarity-conflict'), JSON.stringify([ma, r.status]));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
