// Động cơ hai vòng + chốt chặn (lib/engine-loop.js) — AI giả, kiểm luồng và các cổng chặn.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
const llmTier = require('../lib/llm-tier');
let script = []; let calls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  calls.push({ round: system.startsWith('VÒNG 1') ? 1 : 2, user, thinkingOff: opts.minimax?.extraBody?.thinking?.type === 'disabled' });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user) : next, provider: 'stub', model: 'stub' };
};
console.error = () => {}; console.warn = () => {};
const { classify } = require('../lib/classify');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };
const run = async (attrs, steps, opts = {}) => { script = steps; calls = []; return classify(attrs, opts); };

const R1_KNIFE = { product: { nameVi: 'dao hái cau cán dài', nameEn: 'telescopic pole fruit picker knife', nameZh: '摘割槟榔刀伸缩杆', purpose: 'hái quả cau, cắt cành trên cao', mechanism: 'cơ-tay', material: 'hợp kim nhôm', evidence: { purpose: '用于摘取槟榔', mechanism: '', material: '铝合金' } }, hypotheses: [{ chapter: '82', heading4: '8201', subheading6: '820190', why: 'dụng cụ cầm tay nông nghiệp', confidence: 80 }], verify: { searchVi: ['dao hái cau', 'dụng cụ hái quả cán dài'], notesChapters: ['82'], codes8: ['82019000'], micQuery: null, unknowns: [] } };
const KNIFE = { tenHang: '加粗防电摘割槟榔刀伸缩杆加长12米铝合金', nameZh: '加粗防电摘割槟榔刀伸缩杆加长12米铝合金', specs: '用途: 用于摘取槟榔; 材质: 铝合金' };

// 1. Đường hạnh phúc: 2 lượt AI, CHỐT, không cờ
let r = await run(KNIFE, [R1_KNIFE, { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay nông nghiệp, cơ-tay', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }, { stream: 'CHU_GIAI', claim: 'nhóm 8201 gồm dụng cụ cầm tay nông nghiệp', ref: '8201' }], conditions: [{ fact: 'thao tác bằng tay, không động cơ', status: 'MET', evidence: '伸缩杆' }], alternatives: [], questions: [] }]);
check('đường hạnh phúc: REVIEW, không cờ, 2 lượt AI', r.status === 'REVIEW' && r.results[0]?.hs === '82019000' && r.review.needed === false && calls.length === 2, JSON.stringify([r.status, r.results[0]?.hs, calls.length]));
check('câu trích đặc tính kiểm với hồ sơ GỐC → verified', r.results[0].basis[0].verified === true);
check('vòng 2 nhận chú giải + dòng biểu thuế nhóm 8201', /NHÓM 8201/.test(calls[1].user) && /82019000/.test(calls[1].user));
check('có ECUS, dossier 3 thứ tiếng', r.ecus && r.dossier.product.nameEn === 'telescopic pole fruit picker knife');

// 1b. Thông báo phân loại chỉ trùng chất liệu ("vải lưới polyester") không được kéo giày sang nhóm vải: đo máy thật 23/12/2026 ra 5903.90.90.
{
  const R1_GIAY = { product: { nameVi: 'Giày chạy bộ nam', nameEn: "Men's running shoes", purpose: 'chạy bộ, đi hàng ngày', material: 'mũ vải lưới polyester, đế ngoài cao su' }, hypotheses: [{ heading4: '6404', subheading6: '640411', confidence: 90, why: 'giày mũ vải, đế cao su' }], verify: { headings: ['6404'], codes8: ['64041190', '64041990'], unknowns: [] } };
  const HOI = { decision: 'HOI', hs: '640411', confidence: 88, reason: 'chưa rõ đế có gắn đinh không', basis: [], conditions: [], alternatives: [{ hs: '64041190', whyNot: '' }], questions: [{ question: 'Đế giày có gắn đinh không?', fact: 'đế gắn đinh' }] };
  const g = await run({ tenHang: 'Giày chạy bộ nam', chatLieu: 'mũ vải lưới polyester, đế ngoài cao su', congDung: 'chạy bộ, đi hàng ngày' }, [R1_GIAY, HOI, HOI, HOI]);
  check('giày có mũ vải lưới polyester không bị thông báo về vải lưới kéo sang nhóm 59.03', (g.results || []).length > 0 && g.results.every((x) => x.hs.startsWith('64')), JSON.stringify([(g.results || []).map((x) => x.hs), g.status]));
  // Ca thuận: thông báo TB-TCHQ về đúng loại hàng đó vẫn chốt được, kể cả khi AI đang đứng ở nhóm khác.
  const R1_CPU = { product: { nameVi: 'Bộ vi xử lý trung tâm máy tính', nameEn: 'computer central processing unit', purpose: '', material: '' }, hypotheses: [{ heading4: '8473', subheading6: '847330', confidence: 80, why: 'bộ phận máy tính' }], verify: { headings: ['8473'], codes8: ['84733010', '84733090'], unknowns: [] } };
  const HOI2 = { decision: 'HOI', hs: '847330', confidence: 80, reason: 'chưa rõ dạng tấm mạch', basis: [], conditions: [], alternatives: [{ hs: '84733010', whyNot: '' }], questions: [{ question: 'Hàng có phải tấm mạch in đã lắp ráp không?', fact: 'tấm mạch' }] };
  const m = await run({ tenHang: 'Bộ vi xử lý trung tâm máy tính' }, [R1_CPU, HOI2, HOI2, HOI2]);
  check('ca thuận: thông báo cùng loại hàng (vi xử lý) vẫn chốt 85423100', m.results?.[0]?.hs === '85423100' && m.status === 'REVIEW', JSON.stringify([(m.results || []).map((x) => x.hs), m.status]));
}

// 0b. Đo ms từng pha (backlog 09 bước 0): phases có r1Ms/gatherMs/llmMs hợp lệ, tổng khớp engine.ms.
{
  const ph = r.engine.phases || {};
  const ok = ['r1Ms', 'gatherMs', 'llmMs'].every((k) => Number.isFinite(ph[k]) && ph[k] >= 0);
  check('engine.phases đo r1/gather/llm (ms)', ok, JSON.stringify(ph));
  check('engine.ms ≥ tổng các pha', Number.isFinite(r.engine.ms) && r.engine.ms >= ph.r1Ms + ph.gatherMs + ph.llmMs - 5, JSON.stringify([r.engine.ms, ph]));
}

// 2. Chốt chặn "trừ plastic" → vòng 3 sửa mã
const R1_TOY = { product: { nameVi: 'đồ chơi súng ngón tay in 3D', nameEn: '3D printed finger gun toy keychain', nameZh: '3D打印钥匙扣手指枪', purpose: 'đồ chơi giải trí bắn bi', mechanism: 'cơ-tay', material: 'nhựa PLA', evidence: { material: '材质: 塑料' } }, hypotheses: [{ chapter: '95', heading4: '9503', subheading6: '950300', why: 'đồ chơi khác', confidence: 85 }], verify: { searchVi: ['đồ chơi súng nhựa'], codes8: ['95030050', '95030099'], micQuery: null, unknowns: [] } };
const TOY = { tenHang: '3D打印钥匙扣可发射小球解压玩具手指枪', nameZh: '3D打印钥匙扣可发射小球解压玩具手指枪', specs: '材质: 塑料; 工艺: 3D打印' };
r = await run(TOY, [R1_TOY,
  { decision: 'CHOT', hs: '95030050', confidence: 80, reason: 'đồ chơi khác', basis: [{ stream: 'SAN_PHAM', claim: 'bằng nhựa', evidence: '材质: 塑料' }], conditions: [], alternatives: [], questions: [] },
  (user) => (/LẦN TRƯỚC BỊ CHẶN/.test(user) && /MAU_THUAN_NHAN_DONG/.test(user) ? { decision: 'CHOT', hs: '95030099', confidence: 82, reason: 'đồ chơi khác bằng plastic → Loại khác', basis: [{ stream: 'SAN_PHAM', claim: 'bằng nhựa', evidence: '材质: 塑料' }], conditions: [], alternatives: [], questions: [] } : { decision: 'CHOT', hs: '95030050', confidence: 80 }),
]);
check('cổng "trừ plastic" chặn 9503.00.50 → vòng 3 → 9503.00.99', r.results[0]?.hs === '95030099' && calls.length === 3 && r.engine.gates[0].blocks.includes('MAU_THUAN_NHAN_DONG'), JSON.stringify([r.results[0]?.hs, calls.length, r.engine.gates]));
check('lý do chặn được gửi cho vòng 3', /trừ plastic|plastic/i.test(calls[2].user));

// 0c. OZV-507 việc 2 — ms TỪNG VÒNG cho khoá dịch vụ (A3 đo trên prod): phases.llmTungVong = llmMs từng vòng ≥2,
// tổng khớp phases.llmMs; có cho KHOÁ DỊCH VỤ (kenhGoi) và cho lượt thường; KHÔNG đổi shape khác của phản hồi.
{
  // Ca 3 lời gọi AI vừa chạy ở trên (vòng 2 bị chặn → vòng 3 sửa): llmTungVong phải có đúng 2 phần tử.
  const ph3 = r.engine.phases || {};
  const tv = ph3.llmTungVong;
  check('OZV-507: llmTungVong đúng số vòng AI ≥2 (3 lời gọi → 2 phần tử), mỗi phần tử số ≥ 0', Array.isArray(tv) && tv.length === calls.length - 1 && tv.length === 2 && tv.every((m) => Number.isFinite(m) && m >= 0), JSON.stringify([calls.length, tv]));
  check('OZV-507: tổng llmTungVong = phases.llmMs (cùng phép đo)', Array.isArray(tv) && Number.isFinite(ph3.llmMs) && Math.abs(ph3.llmMs - tv.reduce((a, b) => a + b, 0)) <= 1, JSON.stringify([ph3.llmMs, tv]));
  check('OZV-507: shape khác không đổi — engine.log không xuất hiện khi không debug', r.engine.log === undefined, JSON.stringify(Object.keys(r.engine)));
  // Lượt KHOÁ DỊCH VỤ (api/classify.js đẩy serviceCaller vào opts.kenhGoi): cùng phases.llmTungVong để đo A3 trên prod.
  script = [R1_KNIFE, { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay nông nghiệp, cơ-tay', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }, { stream: 'CHU_GIAI', claim: 'nhóm 8201 gồm dụng cụ cầm tay nông nghiệp', ref: '8201' }], conditions: [{ fact: 'thao tác bằng tay, không động cơ', status: 'MET', evidence: '伸缩杆' }], alternatives: [], questions: [] }];
  calls = [];
  const rk = await classify(KNIFE, { kenhGoi: 'cong-oz' });
  const phk = rk.engine.phases || {};
  check('OZV-507: khoá dịch vụ đọc được r1Ms + llmTungVong + engine.ms (tổng)', Number.isFinite(phk.r1Ms) && phk.r1Ms >= 0 && Array.isArray(phk.llmTungVong) && phk.llmTungVong.length === 1 && Number.isFinite(rk.engine.ms), JSON.stringify(phk));
}

// 3. HỎI → NEED_FACTS với câu hỏi về thuộc tính
r = await run(TOY, [R1_TOY, { decision: 'HOI', hs: '950300', confidence: 50, reason: 'chưa rõ có phải mô hình theo tỷ lệ', basis: [], conditions: [{ fact: 'là mô hình thu nhỏ theo tỷ lệ của vật thật', status: 'UNKNOWN', evidence: '' }], alternatives: [], questions: [{ fact: 'mô hình theo tỷ lệ', question: 'Sản phẩm có phải bản thu nhỏ theo tỷ lệ của một vật thật không?', whereToFind: 'ảnh / hỏi người bán' }] }]);
check('HỎI → NEED_FACTS, câu hỏi về thuộc tính, không nhắc mã', r.status === 'NEED_FACTS' && r.nextAction.questions[0].questionVi.includes('tỷ lệ') && !/9503/.test(r.nextAction.questions[0].questionVi), JSON.stringify([r.status, r.nextAction]));

// 4. Bảng quyết định đã duyệt (8536) ghi đè
const R1_SOCKET = { product: { nameVi: 'ổ cắm điện âm tường', nameEn: 'wall socket 86 type', nameZh: '86型墙壁暗装电源插座', purpose: 'ổ cắm điện gia dụng', mechanism: 'điện', material: 'PC', evidence: {} }, hypotheses: [{ chapter: '85', heading4: '8536', subheading6: '853669', why: 'ổ cắm', confidence: 90 }], verify: { searchVi: ['ổ cắm điện'], codes8: ['85366932', '85366992'], micQuery: 'wall socket 86', unknowns: [] } };
r = await run({ tenHang: '86型墙壁暗装电源插座带开关五孔面板家用', nameZh: '86型墙壁暗装电源插座带开关五孔面板家用', specs: '额定电流: 10A; 额定电压: 250V' }, [R1_SOCKET, { decision: 'CHOT', hs: '85366932', confidence: 80, reason: 'ổ cắm', basis: [{ stream: 'SAN_PHAM', claim: 'ổ cắm 10A', evidence: '额定电流: 10A' }], conditions: [], alternatives: [], questions: [] }]);
check('bảng 8536 đã duyệt ghi đè → 85366992 đứng đầu, hai mã khác nhau nên chờ người xác nhận', r.status === 'REVIEW' && r.results[0]?.hs === '85366992' && r.results[0].resolverOverride?.from === '85366932', JSON.stringify([r.status, r.results.map((x) => x.hs)]));

// 4b. Bảng quyết định CHƯA duyệt (8412) chỉ về mã khác → CHỈ TƯ VẤN (ADR-0017, đo trên ERP 10/12/2026: xi lanh khí nén
// chốt 84123100 độ tin 98 từng bị gắn "cần chuyên viên" do bảng 8412 cũ đọc chữ "linh kiện" thành BỘ PHẬN → 84129090).
// Sau #2958 Phần 1 bảng 8412 thật đã sửa chốt đúng 84123100; tách fixture tạm trong HS_DATA_DIR để kiểm độc lập cơ chế ADR-0017
// (cờ review chỉ phụ thuộc `verified` của bảng — Pha 1 verified=false chỉ tư vấn, Pha 2 verified=true ghi đè).
{
  const fs = require('fs');
  const path = require('path');
  const dt = require('../lib/decision-tables');
  const R1_CYL = { product: { nameVi: 'xi lanh khí nén', nameEn: 'pneumatic cylinder', nameZh: '', purpose: 'tạo chuyển động tịnh tiến bằng khí nén', mechanism: 'khí nén', material: 'hợp kim nhôm', evidence: {} }, hypotheses: [{ chapter: '84', heading4: '8412', subheading6: '841231', why: 'xi lanh khí nén tịnh tiến', confidence: 95 }], verify: { searchVi: ['xi lanh khí nén'], codes8: ['84123100', '84129090'], micQuery: 'pneumatic cylinder', unknowns: [] } };
  const R2_CYL = { decision: 'CHOT', hs: '84123100', confidence: 98, reason: 'xi lanh khí nén chuyển động tịnh tiến', basis: [{ stream: 'SAN_PHAM', claim: 'xi lanh khí nén', evidence: 'Xi lanh khí nén' }], conditions: [], alternatives: [], questions: [] };
  const CYL = { tenHang: 'Xi lanh khí nén RMT20-300SA-AV (linh kiện máy tự động hóa)' };
  check('#2958 Phần 1: bảng 8412 thật (chưa duyệt) chốt đúng 84123100 cho RMT20-300SA-AV kèm chữ linh kiện', dt.loadTable('8412')?.verified === false && dt.resolveHeading('8412', { text: CYL.tenHang }).hs === '84123100');

  const src = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/decision-tables/8412.json'), 'utf8'));
  const dir = path.join(process.env.HS_DATA_DIR, 'decision-tables');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, '8412.json');
  const fixtureRule = {
    id: 'fixture-unverified-diff',
    priority: 999,
    when: {},
    hs: '84129090',
    gir: 'GIR 6',
    reasonVi: 'Fixture bảng chưa duyệt chỉ sang mã khác để kiểm ADR-0017',
    source: 'ADR-0017 test fixture',
  };
  try {
    // Pha 1: fixture bảng 8412 CHƯA duyệt chỉ sang mã khác (84129090) → chỉ tư vấn, không đổi mã, không bật review.
    fs.writeFileSync(file, JSON.stringify({ ...src, verified: false, verifiedBy: null, verifiedAt: null, rules: [fixtureRule, ...src.rules] }));
    dt._reset();
    check('tiền đề fixture: bảng 8412 chưa duyệt chỉ về 84129090 với tên hàng này', dt.loadTable('8412')?.verified === false && dt.resolveHeading('8412', { text: CYL.tenHang }).hs === '84129090');
    r = await run(CYL, [R1_CYL, R2_CYL]);
    const noteAdv = r.decisionAdvisory?.noteVi || '';
    check('bảng chưa duyệt khác mã → mã động cơ giữ nguyên 84123100, độ tin 98 không bị hạ, trạng thái REVIEW', r.status === 'REVIEW' && r.results[0]?.hs === '84123100' && r.results[0].confidence === 98 && !r.results[0].resolverOverride, JSON.stringify([r.status, r.results.map((x) => [x.hs, x.confidence])]));
    check('… KHÔNG bật review.needed, review.reasons không có chữ của bảng', r.review.needed === false && !r.review.reasons.some((x) => /Bảng quyết định/.test(x)), JSON.stringify(r.review));
    check('… chữ tư vấn vẫn tới bên gọi: decisionAdvisory (hs, agrees=false, tableVerified=false, noteVi) + antiPatternWarnings', r.decisionAdvisory?.hs === '84129090' && r.decisionAdvisory.agrees === false && r.decisionAdvisory.tableVerified === false && /chưa CEO duyệt — chỉ tư vấn, không đổi mã/.test(noteAdv) && r.antiPatternWarnings.some((w) => w.description === noteAdv), JSON.stringify(r.decisionAdvisory));
    check('… mã bảng có mặt trong results để chọn (source decision-table-advisory, không đứng đầu)', r.results.some((x, i) => i > 0 && x.hs === '84129090' && x.source === 'decision-table-advisory' && x.tableVerified === false));

    // Pha 2 (ca ngược): CÙNG fixture chỉ sang 84129090, đổi verified=true → bảng ghi đè.
    fs.writeFileSync(file, JSON.stringify({ ...src, verified: true, verifiedBy: 'test', verifiedAt: '2026-12-11', rules: [fixtureRule, ...src.rules] }));
    dt._reset();
    r = await run(CYL, [R1_CYL, R2_CYL]);
    check('ca ngược: bảng 8412 ĐÃ duyệt → ghi đè 84129090, chờ người xác nhận, không còn decisionAdvisory', r.status === 'REVIEW' && r.results[0]?.hs === '84129090' && r.results[0].resolverOverride?.from === '84123100' && r.decisionAdvisory == null, JSON.stringify([r.status, r.results.map((x) => x.hs), r.decisionAdvisory]));
  } finally {
    fs.rmSync(file, { force: true });
    dt._reset();
  }
  check('sau dọn fixture: bảng 8412 thật chốt lại đúng 84123100', dt.resolveHeading('8412', { text: CYL.tenHang }).hs === '84123100');
}

// 4c. Điều bảng giả định (không đọc ra loại xe thì coi là xe con) không đè được mã AI trái với giả định đó; điều bảng đọc được thì vẫn đè, chắc tới đâu đè tới đó: chỉ chắc phân nhóm thì về
// phân nhóm và hỏi tiếp.
const aiChon = (ten, ma) => [{ product: { nameVi: ten, evidence: {} }, hypotheses: [{ chapter: ma.slice(0, 2), heading4: ma.slice(0, 4), subheading6: ma.slice(0, 6), why: ten, confidence: 90 }], verify: { searchVi: [ten], codes8: [ma], unknowns: [] } }, { decision: 'CHOT', hs: ma, confidence: 90, reason: ten, basis: [{ stream: 'SAN_PHAM', claim: ten, evidence: ten }], conditions: [], alternatives: [], questions: [] }];
for (const [ten, maAI, maDau, kq, viSao] of [
  ['Két nước làm mát ô tô tải', '87089199', '87089199', 'TƯ VẤN', 'mã AI trái giả định'], ['Két nước làm mát ô tô tải', '87089118', '87089118', 'TƯ VẤN', 'AI đúng, giữ mã AI'],
  ['Két nước làm mát xe tải', '87089199', '87089118', 'ĐÈ', 'ca ngược: bảng đọc ra xe tải'], ['Vành bánh xe ô tô, tải trọng 690kg', '87087032', '87087032', 'GIỮ', 'tải trọng không phải xe tải'],
  ['Két nước làm mát', '87089510', '870891', 'VỀ PHÂN NHÓM', 'đọc ra két nước, AI chọn túi khí'], ['Giảm xóc ô tô tải 5 tấn', '87082918', '870880', 'VỀ PHÂN NHÓM', 'đọc ra giảm xóc, AI chọn thân xe'],
  ['Ống dẫn dầu phanh ô tô tải', '87083090', '87083090', 'GIỮ', '"ống dẫn" không nói của bộ phận nào, "phanh" thì nói'],
  ['Két nước làm mát', '87089195', '87089116', 'ĐÈ', 'ca ngược: cùng xe con, khác bộ phận'], ['Ổ cắm điện âm tường', '85366999', '85366999', 'TƯ VẤN', 'mã AI từ 16 A, bảng giả định dưới 16 A']]) {
  r = await run({ tenHang: ten }, aiChon(ten, maAI));
  const ra = r.results[0]?.resolverOverride ? 'ĐÈ' : r.results[0]?.hs.length === 6 && r.results[0].confidence <= 60 && r.results[1]?.hs === maAI && r.results[1].reason === ten ? 'VỀ PHÂN NHÓM' : r.decisionAdvisory?.assumedFacts?.length ? 'TƯ VẤN' : 'GIỮ';
  check(`4c ${ten}, AI ${maAI} → ${kq} ${maDau} (${viSao})`, ra === kq && r.results[0]?.hs === maDau && r.status === (kq === 'VỀ PHÂN NHÓM' ? 'NEED_FACTS' : 'REVIEW') && (kq !== 'TƯ VẤN' || (r.decisionAdvisory.tableVerified === false && r.decisionAdvisory.tableApproved === true)), JSON.stringify([ra, r.results.map((x) => x.hs), r.decisionAdvisory?.noteVi]));
}
// Về phân nhóm của bảng thì câu hỏi AI đặt cho mã sai không gửi khách; câu trích của AI bịa thì bảng không kéo
{
  const ten = 'Két nước làm mát ô tô tải'; const [r1, r2] = aiChon(ten, '87089963');
  r = await run({ tenHang: ten }, [r1, { ...r2, decision: 'HOI', questions: [{ fact: 'taiTrong', question: 'Xe tải trọng bao nhiêu tấn?' }] }]);
  check('4c về phân nhóm: bỏ câu AI hỏi cho mã sai', r.results[0]?.hs === '870891' && !JSON.stringify(r.nextAction?.questions || []).includes('bao nhiêu tấn'), JSON.stringify(r.nextAction?.questions));
  const bia = { ...r2, basis: [{ stream: 'SAN_PHAM', claim: 'x', evidence: 'túi khí an toàn ghế lái' }] };
  r = await run({ tenHang: ten }, [r1, bia, bia, bia, bia]);
  check('4c AI trích bịa: không kéo, chuyển người xem', r.results[0]?.hs !== '870891' && !r.log?.some?.((l) => l.note === 've-phan-nhom-bang-doc-duoc'), JSON.stringify([r.status, r.results.map((x) => x.hs)]));
}
// Lời khách đứng trước bảng, dù bảng đè tới 8 số hay chỉ về phân nhóm; lời khách hợp với bảng thì vẫn theo bảng
const chon = (key, valueVi) => ({ facts: [{ key, valueVi }] });
for (const [viSao, loi, maAI, dau] of [
  ['chọn "Loại khác"', chon('phanNhom6:87089', 'Loại khác (không thuộc các loại trên)'), '87089963', '87089963'],
  ['chọn ống xả, AI theo khách, bảng đè sang két nước', chon('phanNhom6:87089', 'Ống xả và bộ giảm thanh; bộ phận của chúng'), '87089220', '87089220'],
  ['đáp "Không" ở câu có phải két nước', chon('la_870891', 'Không'), '87089963', '87089963'],
  ['kể thêm là không phải két nước', { tenHang: 'Két nước làm mát ô tô tải | Bổ sung: nhầm, hàng là quạt gió cabin chứ không phải két nước' }, '87089963', '87089963'],
  ['kể thêm là không phải giảm xóc (biểu gọi là "Hệ thống giảm chấn")', { tenHang: 'Giảm xóc ô tô tải 5 tấn | Bổ sung: là ốp cabin chứ không phải giảm xóc' }, '87082918', '87082918'],
  ['chỉ bác loại xe, AI sai phân nhóm: bảng vẫn giữ phân nhóm má phanh', { tenHang: 'Má phanh xe tải | Bổ sung: không phải xe tải' }, '87089980', '870830'],
  ['chỉ bác loại xe, AI đúng phân nhóm: giữ mã AI, bảng không đè về dòng xe tải', { tenHang: 'Má phanh xe tải | Bổ sung: không phải xe tải' }, '87083029', '87083029'],
  ['bác món anh em chung một giá trị của bảng: vẫn theo bảng', { tenHang: 'Nắp ca pô xe tải | Bổ sung: không phải cửa xe' }, '87089999', '87082998'],
  ['ca ngược: chọn két nước', chon('phanNhom6:87089', 'Két nước làm mát và bộ phận của chúng'), '87089963', '870891'],
  ['ca ngược: kể thêm điều khác', { tenHang: 'Két nước làm mát ô tô tải | Bổ sung: hàng mới, không phải hàng cũ' }, '87089963', '870891']]) {
  const tenHang = loi.tenHang || 'Két nước làm mát ô tô tải'; const ten = tenHang.split(' | ')[0];
  r = await run({ ...loi, tenHang }, aiChon(ten, maAI), { lichSuLuot: [{ status: 'NEED_FACTS', hs: ten.startsWith('Giảm xóc') ? '870880' : ten.startsWith('Má phanh') ? '870830' : '870891', questions: [{ factKey: 'phanNhom6:87089', questionVi: 'Hàng thuộc loại nào?' }] }] });
  check(`4c khách ${viSao}, AI ${maAI} → ${dau}`, r.results[0]?.hs === dau, JSON.stringify([r.status, r.results.map((x) => x.hs)]));
}

// 5. Câu trích bịa → chặn; AI vẫn bịa → sau trần vòng → NEEDS_EXPERT/NEED_FACTS, không chốt
const BIA = { decision: 'CHOT', hs: '84672900', confidence: 90, reason: 'dụng cụ có động cơ điện', basis: [{ stream: 'SAN_PHAM', claim: 'có động cơ điện', evidence: '电动机 220V' }], conditions: [], alternatives: [], questions: [] };
// 5a. HS_MAX_VONG_SUA=off → trần cũ MAX_ROUNDS = 4 (hai vòng sửa).
process.env.HS_MAX_VONG_SUA = 'off';
r = await run(KNIFE, [R1_KNIFE, BIA, BIA, BIA]);
delete process.env.HS_MAX_VONG_SUA;
check('câu trích không có trong hồ sơ → chặn tới trần vòng → không CHỐT', r.status !== 'REVIEW' && r.status !== 'RESOLVED_BY_TABLE' && r.missing.some((m) => /Chưa chốt được/.test(m)) && calls.length === 4, JSON.stringify([r.status, calls.length, r.engine.gates.map((x) => x.blocks)]));
check('nhóm 8467 chưa kiểm → máy chủ tự bổ sung chú giải cho vòng sau', /NHÓM 8467/.test(calls[2].user));
// 5b. Mặc định (HS_MAX_VONG_SUA trống = 1 vòng sửa): dừng sau vòng 3, vẫn không CHỐT, cùng cờ GATE_BLOCKED, có ghi chú trần.
r = await run(KNIFE, [R1_KNIFE, BIA, BIA, BIA]);
check('mặc định 1 vòng sửa: dừng ở vòng 3, vẫn NEEDS_EXPERT/GATE_BLOCKED + "Chưa chốt được", log ghi trần', calls.length === 3 && r.status === 'NEEDS_EXPERT' && r.nextAction?.reasonCode === 'GATE_BLOCKED' && r.missing.some((m) => /Chưa chốt được/.test(m)) && r.engine.gates.some((x) => /trần vòng sửa HS_MAX_VONG_SUA=1/.test(x.note || '')), JSON.stringify([r.status, calls.length, r.engine.gates]));

// 5c. #3233: đầu ra động cơ không mang mã ngoài biểu, điểm cộng lạc đề, lời cổng viết cho AI.
{
  const HA = { tenHang: 'Máy đo huyết áp điện tử bắp tay Omron', congDung: 'đo huyết áp tại nhà' };
  const R1_HA = { product: { nameVi: 'máy đo huyết áp điện tử bắp tay', nameEn: 'electronic blood pressure monitor', purpose: 'đo huyết áp tại nhà', mechanism: 'điện', material: '', evidence: {} }, hypotheses: [{ chapter: '90', heading4: '9026', subheading6: '902620', why: 'đo áp suất', confidence: 80 }, { chapter: '90', heading4: '9018', subheading6: '901890', why: 'thiết bị y tế', confidence: 70 }], verify: { searchVi: ['máy đo huyết áp'], codes8: ['90262090'], micQuery: null, unknowns: [] } };
  const R2_HA = { decision: 'CHOT', hs: '90262090', confidence: 80, reason: 'thiết bị đo áp suất', basis: [{ stream: 'SAN_PHAM', claim: 'đo huyết áp', evidence: 'đo huyết áp tại nhà' }], conditions: [], alternatives: [{ hs: '90181990', whyNot: 'không phải thiết bị điện chẩn đoán' }, { hs: '90999990', whyNot: 'nhóm khác' }, { hs: '90189090', whyNot: 'không phải dụng cụ khám' }], questions: [] };
  const h = await run(HA, [R1_HA, R2_HA, R2_HA, R2_HA]);
  check('#3233 ý kiến WCO trùng 6 số không cộng điểm, không ghi đã xác minh', h.results[0]?.hs === '90262090' && h.results[0].confidence === 80 && !h.results[0].basis.some((b) => b.stream === 'WCO'), JSON.stringify(h.results[0]));
  const thay = [...h.results.slice(1), ...h.dossier.alternatives].map((x) => x.hs);
  check('#3233 mã thay thế ngoài biểu (90181990) lùi về phân nhóm có thật, phân nhóm cũng không có (909999) thì bỏ; mã trong biểu giữ nguyên', thay.includes('901819') && thay.includes('90189090') && !thay.some((x) => /90181990|9099/.test(x)) && new Set(h.dossier.alternatives.map((x) => x.hs)).size === h.dossier.alternatives.length && h.dossier.alternatives[0].downgradedFrom === '90181990' && !/90181990|9099/.test(JSON.stringify([h.review, h.nextAction])), JSON.stringify([thay, h.review]));

  const PN_LA = { ...BIA, hs: '730700', basis: [], reason: 'phụ kiện ống' };
  const la = await run(KNIFE, [R1_KNIFE, PN_LA, PN_LA, PN_LA]);
  const choKhach = await run(KNIFE, [R1_KNIFE, PN_LA, PN_LA, PN_LA], { choKhach: true });
  check('#3233 AI chọn phân nhóm không có trong biểu: cổng cứng giữ nguyên, người đo và ERP thấy đúng lý do; khách nhận câu chung, không nhận lời cổng viết cho AI', la.engine.gates.some((x) => x.blocks.includes('MA_KHONG_TON_TAI')) && la.missing.some((x) => /^Chưa chốt được: Mã 730700 không có trong biểu thuế\. Cần người chọn mã khác\.$/.test(x)) && !la.missing.some((x) => /Phân nhóm 730700/.test(x))
    && choKhach.missing.filter((x) => /^Chưa chốt được: Hồ sơ chưa đủ căn cứ/.test(x)).length === 1 && !/730700|không có trong biểu thuế|đọc lại rồi quyết|bạn chọn/.test(JSON.stringify([choKhach.missing, choKhach.nextAction, choKhach.results])), JSON.stringify([la.missing, choKhach.missing, choKhach.nextAction]));
}

// 5b. Điều kiện phủ định CHƯA RÕ ("Hàng KHÔNG phải kéo…") không thành câu hỏi cho khách
r = await run(KNIFE, [R1_KNIFE, { decision: 'CHOT', hs: '82019000', confidence: 85, reason: 'x', basis: [{ stream: 'SAN_PHAM', claim: 'hái cau', evidence: '用于摘取槟榔' }], conditions: [{ fact: 'Hàng KHÔNG phải kéo cắt cành có vòng xỏ ngón tay', status: 'UNKNOWN', evidence: '' }, { fact: 'Vận hành bằng tay, không có động cơ', status: 'UNKNOWN', evidence: '' }, { fact: 'Chiều dài cán', status: 'UNKNOWN', evidence: '' }], alternatives: [], questions: [] }]);
check('điều kiện phủ định không thành câu hỏi; điều kiện khẳng định (kể cả có chữ "không" bên trong) thì có', r.missing.some((m) => /Chiều dài cán/.test(m)) && r.missing.some((m) => /Vận hành bằng tay/.test(m)) && !r.missing.some((m) => /KHÔNG phải kéo/.test(m)), JSON.stringify(r.missing));

// Khách chỉ gửi tên Việt, vòng 1 chép tên đó vào nameZh: ô tên tiếng Trung trả ra phải trống (máy thật 23/12/2026). Có chữ Hán thì giữ.
for (const [zh, mong] of [['Dao hái cau cán dài 12 m', ''], ['摘割槟榔刀伸缩杆', '摘割槟榔刀伸缩杆']]) {
  const kq = await run(KNIFE, [{ ...R1_KNIFE, product: { ...R1_KNIFE.product, nameZh: zh } }, { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }], conditions: [], alternatives: [], questions: [] }]);
  check(`tên tiếng Trung trả ra: "${zh}" → "${mong}"`, kq.dossier?.product?.nameZh === mong && kq.dossier.product.nameVi === 'dao hái cau cán dài', JSON.stringify(kq.dossier?.product));
  const loi = await run(KNIFE, [{ ...R1_KNIFE, product: { ...R1_KNIFE.product, nameZh: zh } }, new Error('hết giờ'), new Error('hết giờ')]);
  check(`tên tiếng Trung trả ra khi vòng 2 hỏng: "${zh}" → "${mong}"`, loi.dossier?.product?.nameZh === mong && !loi.results.length, JSON.stringify(loi.dossier?.product));
}
// Tờ khai cũ của món hàng khác không được lọt ra ngoài (máy thật 23/12/2026: "Quặng sắt" bị gợi ý 84099139 "Bộ hơi động cơ xe máy", kèm lý do soát và mười mã lạc).
{
  const QUANG = { decision: 'CHOT', hs: '26011190', confidence: 90, reason: 'quặng sắt chưa nung kết', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'quặng sắt', evidence: 'Quặng sắt' }, { stream: 'CHU_GIAI', claim: 'nhóm 26.01', ref: '2601' }], conditions: [], alternatives: [], questions: [] };
  const kq = await run({ tenHang: 'Quặng sắt chưa nung kết' }, [{ product: { nameVi: 'quặng sắt', nameEn: 'iron ore', nameZh: '', purpose: 'luyện gang', mechanism: 'không áp dụng', material: 'quặng', form: 'nguyên liệu', evidence: {} }, hypotheses: [{ chapter: '26', heading4: '2601', subheading6: '260111', why: 'quặng sắt', confidence: 90 }], verify: { searchVi: ['quặng sắt'], codes8: ['26011190'], micQuery: null, unknowns: [] } }, QUANG, QUANG, QUANG]);
  const pa = (kq.dossier?.declarationOptions || []).map((o) => o.hs);
  check('tờ khai cũ của món hàng khác không ra phương án, lý do soát, precedentCodes', kq.results[0]?.hs === '26011190' && pa[0] === '26011190' && !pa.some((h) => !h.startsWith('26')) && !(kq.review?.reasons || []).some((x) => /Tiền lệ Oz/.test(x)) && !kq.candidates.precedentCodes.some((x) => !x.hs.startsWith('26')), JSON.stringify([kq.results[0]?.hs, pa, kq.review, kq.candidates.precedentCodes]));
}
// 6a. Tiền lệ Oz khớp cao nhưng khác nhóm → cờ xem lại (không chặn, không đổi mã)
const ozMod = require('../lib/oz-precedent-search');
const origOz = ozMod.searchOzByKeyword;
ozMod.searchOzByKeyword = async () => ({ items: [{ hsCode: '87168010', tenHang: 'Xe đẩy thức ăn dùng trong khách sạn', ozCount: 3, matchCoverage: 80 }] });
r = await run({ tenHang: 'Xe đẩy thức ăn dùng trong khách sạn, khung inox', nameZh: null }, [
  { product: { nameVi: 'xe đẩy thức ăn khách sạn', nameEn: 'hotel food service trolley', purpose: 'phục vụ thức ăn', mechanism: 'cơ-tay', material: 'inox' }, hypotheses: [{ chapter: '94', heading4: '9403', subheading6: '940320', why: 'đồ nội thất', confidence: 80 }], verify: { searchVi: ['xe đẩy thức ăn'], codes8: ['94032090'], micQuery: null, unknowns: [] } },
  { decision: 'CHOT', hs: '94032090', confidence: 85, reason: 'đồ nội thất kim loại', basis: [{ stream: 'SAN_PHAM', claim: 'khung inox', evidence: 'khung inox' }], conditions: [], alternatives: [], questions: [] },
]);
ozMod.searchOzByKeyword = origOz;
check('tiền lệ Oz khác nhóm → giữ mã AI nhưng gắn cờ xem lại', r.results[0]?.hs === '94032090' && r.review.needed && /8716/.test(r.review.reasons[0]), JSON.stringify([r.results[0]?.hs, r.review]));

// 6b. Lưới an toàn: vòng 2 trả JSON không đọc được (M3 suy nghĩ quá dài) → gọi lại cùng mẫu tắt suy nghĩ
r = await run(KNIFE, [R1_KNIFE, new Error('No parseable JSON in LLM output [minimax/MiniMax-M3, 46103 ký tự]'), { decision: 'CHOT', hs: '82019000', confidence: 80, reason: 'dụng cụ nông nghiệp', basis: [{ stream: 'SAN_PHAM', claim: 'hái cau', evidence: '用于摘取槟榔' }], conditions: [], alternatives: [], questions: [] }]);
check('JSON hỏng → gọi lại tắt suy nghĩ → vẫn ra mã', r.results[0]?.hs === '82019000' && r.engine.gates.some((x) => x.fallback === 'thinking-off') && calls.length === 3 && calls[2].thinkingOff === true, JSON.stringify([r.status, calls.length, r.engine.gates]));

// 6. Vòng 1 lỗi → RETRY, không rỗng-DONE
r = await run(KNIFE, [new Error('HTTP 429 Token Plan rate limit')]);
check('vòng 1 lỗi tạm thời → nextAction RETRY', r.nextAction?.type === 'RETRY' && r.results.length === 0);


// 09/10/2026: key Gemini hết tiền nạp (402) → không thử lại 5/15/30 s, lùi MiniMax ngay.
{
  const { isGeminiBillingError } = await import('../lib/engine-loop.js').then((m) => m.default || m);
  check('402 credits depleted là lỗi thanh toán', isGeminiBillingError('Gemini API error 402: {"error":{"code":402,"message":"Your prepayment credits are depleted."}}'));
  check('403 PERMISSION_DENIED là lỗi khoá key', isGeminiBillingError('Gemini API error 403: PERMISSION_DENIED'));
  check('503 quá tải KHÔNG phải lỗi thanh toán (vẫn thử lại)', !isGeminiBillingError('Gemini API error 503: high demand'));
  check('timeout KHÔNG phải lỗi thanh toán', !isGeminiBillingError('Gemini timeout after 90000ms'));
}
// 09/10/2026: mã HS nhà cung cấp tự khai trên trang sản phẩm (made-in-china) = MỘT nguồn kiểm chứng, không phải đáp án.
{
  const { normalizeSupplierHs } = require('../lib/engine-loop.js');
  const R2_OK = { decision: 'CHOT', hs: '82019000', confidence: 85, reason: 'dụng cụ cầm tay nông nghiệp', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'hái cau', evidence: '用于摘取槟榔' }], conditions: [], alternatives: [], questions: [] };
  const SUP_URL = 'https://abc.en.made-in-china.com/product/x/Knife.html';

  // 7a. Chuẩn hoá: 6 số / 10 số / chữ rác / nhóm không có trong biểu thuế
  check('supplierHs 10 số → hs6 + nhóm', normalizeSupplierHs({ code: '8467290000' })?.hs6 === '846729' && normalizeSupplierHs({ code: '8467290000' }).heading4 === '8467');
  check('supplierHs 6 số (chuỗi) → nhận', normalizeSupplierHs('846729')?.hs6 === '846729');
  check('supplierHs chữ rác / <6 số / nhóm không tồn tại → bỏ', normalizeSupplierHs('abc') === null && normalizeSupplierHs({ code: '84-67' }) === null && normalizeSupplierHs({ code: '00009999' }) === null);

  // 7b. Cùng 6 số → không cổng, tăng tin cậy, ghi basis NHA_SAN_XUAT, agree SAME6
  r = await run({ ...KNIFE, supplierHs: { code: '82019000', source: 'made-in-china', url: SUP_URL } }, [R1_KNIFE, R2_OK]);
  check('NCC cùng 6 số → không chặn, 2 lượt AI, agree SAME6, basis NHA_SAN_XUAT, tin cậy +5', calls.length === 2 && r.status === 'REVIEW' && r.dossier.supplier?.agree === 'SAME6' && r.results[0].basis.some((b) => b.stream === 'NHA_SAN_XUAT' && b.ref === SUP_URL) && r.results[0].confidence === 90 && r.review.needed === false, JSON.stringify([calls.length, r.status, r.dossier.supplier, r.results[0]?.confidence]));
  // 7b-1. #2701 mục 2: mã NCC TỰ KHAI là TÍN HIỆU, không phải căn cứ đã kiểm ⇒ mục basis phải mang
  // verified:false + nguonLoai NCC_TU_KHAI (L6: "chưa kiểm" khác "đã kiểm"). Ca hồi quy HÀNH VI
  // (không grep mã nguồn): ai đó đổi verified thành true thì ca này đỏ ngay.
  const bNcc = (r.results[0]?.basis || []).find((b) => b.stream === 'NHA_SAN_XUAT');
  check('basis NHA_SAN_XUAT của NCC tự khai mang verified:false + nguonLoai NCC_TU_KHAI (chưa kiểm, không phải căn cứ)', bNcc?.verified === false && bNcc?.nguonLoai === 'NCC_TU_KHAI' && /tự khai/i.test(bNcc?.claim || ''), JSON.stringify(bNcc));
  check('vòng 2 thấy "NHÀ CUNG CẤP KHAI HS" kèm dòng biểu thuế VN 820190', /NHÀ CUNG CẤP KHAI HS[^\n]*820190 \(nhóm 8201\)/.test(calls[1].user) && /82019000 [^\n]*/.test(calls[1].user.split('NHÀ CUNG CẤP KHAI HS')[1]));
  check('precedentCodes không trộn mã TQ', !r.candidates.precedentCodes.some((p) => p.hs === '82019000' && p.ozCount == null));

  // 7c. Cùng nhóm, khác 6 số → không chặn, chỉ cảnh báo nhẹ, agree SAME4
  r = await run({ ...KNIFE, supplierHs: { code: '82013000', source: 'made-in-china' } }, [R1_KNIFE, R2_OK]);
  check('NCC cùng nhóm khác 6 số → không chặn, warning nhẹ, agree SAME4, không review', calls.length === 2 && r.dossier.supplier?.agree === 'SAME4' && r.antiPatternWarnings.some((w) => /820130/.test(w.description)) && r.review.needed === false, JSON.stringify([calls.length, r.dossier.supplier, r.antiPatternWarnings]));

  // 7d. Khác nhóm → cổng NCC_KHAI_KHAC_NHOM vòng 2 → vòng 3 AI giải trình → qua, nhưng review.needed
  r = await run({ ...KNIFE, supplierHs: { code: '84672900', source: 'made-in-china', url: SUP_URL } }, [R1_KNIFE, R2_OK,
    (user) => (/NCC_KHAI_KHAC_NHOM/.test(user) && /8467/.test(user) ? { ...R2_OK, reason: 'Nhà cung cấp khai 8467 (dụng cụ có động cơ) nhưng hồ sơ không có động cơ — giữ 8201', alternatives: [{ hs: '84672900', whyNot: 'không có động cơ' }] } : R2_OK),
  ]);
  check('NCC khác nhóm → chặn vòng 2 → vòng 3 giải trình → qua', calls.length === 3 && r.engine.gates[0].blocks.includes('NCC_KHAI_KHAC_NHOM') && r.results[0]?.hs === '82019000' && r.status === 'REVIEW', JSON.stringify([calls.length, r.engine.gates, r.status]));
  check('lý do chặn nêu mã NCC + nhóm đã chọn', /846729[^\n]*8467[^\n]*8201/.test(calls[2].user));
  check('nhóm NCC được gom vào headings (chú giải 8467 trong gói kiểm chứng)', r.candidates.headings.includes('8467') && /NHÓM 8467/.test(calls[1].user));
  check('vẫn khác nhóm sau giải trình → review.needed "NCC khai … / hệ thống chọn …", agree DIFF', r.review.needed && r.review.reasons.some((x) => /NCC khai HS 846729[^\n]*hệ thống chọn 82019000/.test(x)) && r.dossier.supplier?.agree === 'DIFF', JSON.stringify(r.review));

  // 7e. AI không giải trình tới trần → không chặn mãi (chỉ 1 lần), vẫn REVIEW + cờ
  r = await run({ ...KNIFE, supplierHs: { code: '84672900' } }, [R1_KNIFE, R2_OK, R2_OK, R2_OK]);
  check('không giải trình → chặn 1 lần rồi cảnh báo, review.needed', calls.length === 3 && r.status === 'REVIEW' && r.review.needed && r.antiPatternWarnings.some((w) => /Nhà cung cấp khai 846729/.test(w.description)), JSON.stringify([calls.length, r.status, r.review, r.antiPatternWarnings]));

  // 7f. supplierHs rác → bỏ hẳn, không cổng, dossier.supplier null
  r = await run({ ...KNIFE, supplierHs: { code: 'N/A' } }, [R1_KNIFE, R2_OK]);
  check('supplierHs rác → bỏ, không ảnh hưởng', calls.length === 2 && r.dossier.supplier === null && !/NHÀ CUNG CẤP KHAI HS/.test(calls[1].user));
}

// 10/10/2026: trang made-in-china lạc Chương/Phần (câu tìm ra món khác) → bỏ; toàn lạc → mic null, cổng G6 không bật.
{
  const micMod = require('../lib/mic-lookup.js');
  const savedMic = micMod.micLookup;
  const { gather } = require('../lib/engine-loop.js');
  const PG = (shop, hsCode, name) => ({ shop, url: `https://${shop}.en.made-in-china.com/product/x/y.html`, name, hsCode, props: {} });
  // 8a. Ổ cắm 8536 nhưng 2 shop cùng ghi 9507 (cần câu) + 1 shop 8716 → toàn lạc → gathered.mic null
  micMod.micLookup = async (q) => ({ query: q, searched: true, pages: [PG('rodshop', '9507100000', 'Fishing Rod'), PG('rodshop2', '9507100000', 'Carbon Rod'), PG('trailer', '8716900000', 'Trailer Axle')], consensus: null });
  let gth = await gather(R1_SOCKET, { tenHang: '86型墙壁暗装电源插座', nameZh: '86型墙壁暗装电源插座' }, { micAllowed: true });
  check('toàn trang lạc chương → gathered.mic = null, gói kiểm chứng không có bảng made-in-china', gth.mic === null && !/MADE-IN-CHINA/.test(gth.pack), JSON.stringify(gth.mic));
  // 8b. Cùng dữ liệu qua classify: trước đây 2 shop 9507 ≠ 8536 (hàng máy) → cổng NHA_SAN_XUAT_KHAC_NHOM; nay không chặn, 2 lượt AI
  r = await run({ tenHang: '86型墙壁暗装电源插座带开关五孔面板家用', nameZh: '86型墙壁暗装电源插座带开关五孔面板家用', specs: '额定电流: 10A; 额定电压: 250V' }, [R1_SOCKET, { decision: 'CHOT', hs: '85366992', confidence: 80, reason: 'ổ cắm', basis: [{ stream: 'SAN_PHAM', claim: 'ổ cắm 10A', evidence: '额定电流: 10A' }], conditions: [], alternatives: [], questions: [] }]);
  check('mic null → cổng NHA_SAN_XUAT_KHAC_NHOM không bật, dossier.mic null, 2 lượt AI', calls.length === 2 && !r.engine.gates.some((x) => (x.blocks || []).includes('NHA_SAN_XUAT_KHAC_NHOM')) && r.dossier.mic === null, JSON.stringify([calls.length, r.engine.gates, r.dossier.mic]));
  // 8c. Trộn: 2 shop 8536 + 1 shop 9507 → giữ 2 trang cùng chương, droppedOffChapter 1, queryKind 'name' (không có model)
  micMod.micLookup = async (q) => ({ query: q, searched: true, pages: [PG('sock1', '8536699000', 'Wall Socket'), PG('rodshop', '9507100000', 'Fishing Rod'), PG('sock2', '8536690000', 'Socket 86')], consensus: null });
  gth = await gather(R1_SOCKET, { tenHang: '86型墙壁暗装电源插座', nameZh: '86型墙壁暗装电源插座' }, { micAllowed: true });
  check('trang lạc bị bỏ khỏi pages, giữ cùng chương, đồng thuận 8536, queryKind name', gth.mic?.pages.length === 2 && gth.mic.droppedOffChapter === 1 && gth.mic.consensus.heading4 === '8536' && gth.mic.queryKind === 'name' && !/Fishing Rod/.test(gth.pack), JSON.stringify(gth.mic));
  micMod.micLookup = savedMic;
  // 8c2. HS_GOI_CAY_BIEU (mặc định TẮT): gói vòng 2 in trọn cây biểu đủ tiêu đề cha, bỏ khối chính sách luôn ghi sai; sổ tay, cổng và số lượt AI như cũ.
  const { headingBlock } = require('../lib/engine-loop.js');
  const { taxData } = require('../lib/data.js');
  const voiCo = async (co, fn) => {
    const cu = [process.env.HS_GOI_CAY_BIEU, process.env.HS_SO_TAY];
    process.env.HS_SO_TAY = 'full'; if (co) process.env.HS_GOI_CAY_BIEU = 'on'; else delete process.env.HS_GOI_CAY_BIEU;
    try { return await fn(); } finally { ['HS_GOI_CAY_BIEU', 'HS_SO_TAY'].forEach((k, i) => { if (cu[i] === undefined) delete process.env[k]; else process.env[k] = cu[i]; }); }
  };
  const goi = (co, r1, them = {}) => voiCo(co, async () => (await gather(r1, { tenHang: 'ổ cắm', ...them }, { micAllowed: false })).pack);
  const khoi = (co, h4) => voiCo(co, () => headingBlock(h4, ''));
  const cay = (k) => k.split(/\n {2}Cây biểu thuế nhóm .*:\n/)[1].split('\n');
  const truocBieu = (k) => k.split(/\n {2}(?:Cây biểu thuế nhóm|Dòng biểu thuế \()/)[0];
  const [tat, bat] = [await goi(false, R1_SOCKET), await goi(true, R1_SOCKET)];
  check('bật HS_GOI_CAY_BIEU: không còn câu sai về chính sách; sổ tay y như khi tắt; tắt thì không có cây', /không có yêu cầu quản lý bắt buộc/.test(tat) && !/CHÍNH SÁCH THEO MÃ|yêu cầu quản lý bắt buộc/.test(bat) && !/Cây biểu thuế/.test(tat) && truocBieu(bat) === truocBieu(tat) && truocBieu(await khoi(true, '2304')) === truocBieu(await khoi(false, '2304')) && /TIỀN LỆ OZ/.test(bat));
  // #3221: "RS232" khớp mục card cổng, mục đó loại 847330. Bật thì nhóm 84.73 và mã 84733010 còn trong hồ sơ, từ điển chỉ là gợi ý; tắt thì như cũ.
  const R1_BO = { ...R1_SOCKET, product: { ...R1_SOCKET.product, nameVi: 'bo mạch chủ RK3566' }, hypotheses: [{ chapter: '84', heading4: '8473', subheading6: '847330', why: 'bộ phận máy tính', confidence: 80 }], verify: { ...R1_SOCKET.verify, codes8: ['84733010'] } };
  const goiBo = (co) => goi(co, R1_BO, { tenHang: 'Bo mạch chủ RK3566 có cổng RS232/RS485' }); const [boTat, boBat] = [await goiBo(false), await goiBo(true)];
  check('bật: từ điển không giấu 84733010 và 847330, không còn lời "loại hẳn"; tắt: như cũ', /84733010/.test(boBat) && /thường là 84718010/.test(boBat) && !/loại hẳn/.test(boBat) && /loại hẳn 847330/.test(boTat), boBat.slice(0, 900));
  // Các tiêu đề cha của một mã, đọc lại từ chính chữ AI nhận: dòng gần nhất phía trên thụt ít hơn. Trạm nghiền đá từng ra 847410; bép hàn #3231 ra 85159029;
  // túi PE/PA/EVOH #3148 ra 39232119, vì danh sách cũ chỉ có tên dòng cuối. 98.08: dòng tiêu đề mang lại mã nhóm.
  const chaCua = async (ma) => {
    const L = cay(await khoi(true, ma.slice(0, 4))); const thut = (l) => /^ */.exec(l)[0].length; const cha = [];
    let i = L.findIndex((l) => l.trim().startsWith(`${ma} `));
    for (let g = i < 0 ? 0 : thut(L[i]); i > 0 && g > 0; i -= 1) if (thut(L[i - 1]) < g) { cha.unshift(L[i - 1].trim()); g = thut(L[i - 1]); }
    return cha.join(' > ');
  };
  const CHA = { 84742011: /847420 Máy nghiền hoặc xay: > Hoạt động bằng điện:$/, 85159029: /tấm mạch in/, 85159090: /851590 Bộ phận:$/, 39232119: /392321 [^>]*etylen: > Túi vô trùng/, 39232199: /392321 [^>]*etylen: > Loại khác:$/, 98080090: /^9808 [^>]*> Loại khác:$/ };
  const saiCha = []; for (const [ma, re] of Object.entries(CHA)) { const c = await chaCua(ma); if (!re.test(c)) saiCha.push([ma, c]); }
  check('cây biểu: dòng 8 số cùng tên phân biệt được bằng tiêu đề cha', !saiCha.length, JSON.stringify(saiCha));
  const thieu = []; for (const h4 of ['8703', '8704', '9849', '9811', '0501']) { const L = cay(await khoi(true, h4)); const ma = Object.keys(taxData).filter((k) => k.startsWith(h4)); if (ma.some((m) => L.filter((l) => l.trim().startsWith(`${m} `)).length !== 1)) thieu.push(h4); }
  check('cây in trọn, mỗi dòng 8 số đúng một lần, kể cả nhóm dài và dòng lặp ở Chương 98; dòng cùng chữ ở 98.11 kèm mã hàng tương ứng', !thieu.length && (await khoi(true, '9811')).match(/^ 981100[19]0 .*mã hàng tương ứng: \d/gm)?.length === 2, JSON.stringify(thieu));
  const R1_BIA = { ...R1_SOCKET, hypotheses: [{ chapter: '84', heading4: '8474', subheading6: '847412', why: 'x', confidence: 80 }, { chapter: '84', heading4: '8474', subheading6: '847420', why: 'y', confidence: 60 }] };
  r = await voiCo(true, () => run({ tenHang: 'trạm nghiền đá' }, [R1_BIA, { decision: 'CHOT', hs: '84742011', confidence: 80, reason: 'x', basis: [], conditions: [], alternatives: [], questions: [] }]));
  check('phân nhóm 6 số vòng 1 nêu mà biểu không có (847412) bị bỏ trống ở gói và ở hồ sơ trả ra, mã có thật giữ nguyên; tắt thì giữ cả hai', !/847412/.test(calls[1].user) && r.dossier.hypotheses.map((h) => h.subheading6).join() === ',847420' && /847412/.test(await goi(false, R1_BIA)));
  const ncc = (p) => p.slice(p.indexOf('NHÀ CUNG CẤP KHAI HS'));
  check('nhà cung cấp khai mã: nhóm đã có cây thì trỏ về cây, không in lại danh sách phẳng; tắt thì in như cũ', !/^ {4}\d{8} /m.test(ncc(await goi(true, R1_SOCKET, { supplierHs: '8703800099' }))) && /phân nhóm 870380: xem cây/.test(await goi(true, R1_SOCKET, { supplierHs: '8703800099' })) && /phân nhóm 870380:\n {4}87038011 /.test(await goi(false, R1_SOCKET, { supplierHs: '8703800099' })));
}

// 8d. Backlog 09 bước 2: 3 truy vấn made-in-china bắn ĐỒNG THỜI (không xếp hàng chờ nhau) nhưng vẫn
// xử lý theo thứ tự ưu tiên model → model+tên Anh → tên Anh; đủ đồng thuận thì truy vấn sau bị bỏ.
{
  const micMod = require('../lib/mic-lookup.js');
  const savedMic = micMod.micLookup;
  const { gather } = require('../lib/engine-loop.js');
  const PG = (shop, hsCode, name) => ({ shop, url: `https://${shop}.en.made-in-china.com/product/x/y.html`, name, hsCode, props: {} });
  const R1_DRILL = { product: { nameVi: 'máy khoan đục bê tông', nameEn: 'rotary hammer drill', model: 'HD-2200X', purpose: 'khoan đục bê tông', mechanism: 'điện', material: 'kim loại', evidence: {} }, hypotheses: [{ chapter: '84', heading4: '8467', subheading6: '846721', why: 'máy khoan điện cầm tay', confidence: 88 }], verify: { codes8: ['8467210000'], micQuery: 'rotary hammer drill', unknowns: [] } };
  const gọi = []; const nhả = new Map();
  micMod.micLookup = (q) => { gọi.push(q); return new Promise((res) => nhả.set(q, res)); };
  const p = gather(R1_DRILL, { tenHang: '电锤 HD-2200X', nameZh: '电锤', specs: '功率: 800W' }, { micAllowed: true });
  await new Promise((r) => setImmediate(r));
  check('mic: 3 truy vấn bắn đồng thời trước khi lượt nào có kết quả, đúng thứ tự ưu tiên', gọi.length === 3 && gọi[0] === 'HD-2200X' && gọi[1] === 'rotary hammer drill HD-2200X' && gọi[2] === 'rotary hammer drill', JSON.stringify(gọi));
  nhả.get('HD-2200X')({ query: 'HD-2200X', searched: true, pages: [PG('d1', '8467210000', 'Rotary Hammer'), PG('x1', '8207500000', 'Masonry Chisel')] });
  nhả.get('rotary hammer drill HD-2200X')({ query: 'rotary hammer drill HD-2200X', searched: true, pages: [PG('d2', '8467210000', 'Electric Hammer'), PG('d3', '8467210000', 'Hammer Drill 800W')] });
  nhả.get('rotary hammer drill')({ query: 'rotary hammer drill', searched: true, pages: [PG('zz', '9503000000', 'Toy Drill')] });
  const g = await p;
  check('mic: đồng thuận 8467 gộp từ 2 truy vấn đầu (3 shop), queryKind model', g.mic?.consensus?.heading4 === '8467' && g.mic.queryKind === 'model' && g.mic.pages.some((x) => x.shop === 'd3'), JSON.stringify(g.mic?.consensus));
  check('mic: đủ đồng thuận rồi thì truy vấn sau không lọt vào gói (không có trang zz)', !g.pack.includes('Toy Drill'), JSON.stringify(g.mic?.pages.map((x) => x.shop)));
  // Truy vấn model tự nó đủ đồng thuận → dừng ngay, không đợi 2 truy vấn chậm (kể cả khi chúng còn treo).
  const gọi2 = []; const treo2 = new Map();
  micMod.micLookup = (q) => { gọi2.push(q); return new Promise((res) => treo2.set(q, res)); };
  const p2 = gather(R1_DRILL, { tenHang: '电锤 HD-2200X', nameZh: '电锤', specs: '功率: 800W' }, { micAllowed: true });
  await new Promise((r) => setImmediate(r));
  treo2.get('HD-2200X')({ query: 'HD-2200X', searched: true, pages: [PG('d1', '8467210000', 'Rotary Hammer'), PG('d2', '8467210000', 'Electric Hammer')] });
  const g2 = await p2;
  check('mic: model đã đồng thuận → không đợi 2 truy vấn sau (vẫn trả được khi chúng còn treo)', g2.mic?.consensus?.heading4 === '8467' && gọi2.length === 3, JSON.stringify(g2.mic?.consensus));
  micMod.micLookup = savedMic;
}

// 8e. R1_MAX_TOKENS (backlog 09 bước 4): hạ trần token vòng 1 qua env, vòng 2 không đổi.
{
  const saved = llmTier.callLLMJson;
  let cap1 = null; let cap2 = null;
  llmTier.callLLMJson = async (system, user, opts = {}) => { if (system.startsWith('VÒNG 1')) cap1 = opts.maxTokens; else cap2 = opts.maxTokens; return saved(system, user, opts); };
  const CHOT = { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay nông nghiệp, cơ-tay', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }, { stream: 'CHU_GIAI', claim: 'nhóm 8201 gồm dụng cụ cầm tay nông nghiệp', ref: '8201' }], conditions: [], alternatives: [], questions: [] };
  // HS_GON_DAU_RA=off → trần cũ 12000/20000 (y như trước 26/10/2026).
  process.env.HS_GON_DAU_RA = 'off';
  await run(KNIFE, [R1_KNIFE, CHOT]);
  check('R1_MAX_TOKENS: mặc định 12000 (HS_GON_DAU_RA=off)', cap1 === 12000 && cap2 === 20000, JSON.stringify([cap1, cap2]));
  process.env.R1_MAX_TOKENS = '6000';
  await run(KNIFE, [R1_KNIFE, CHOT]);
  delete process.env.R1_MAX_TOKENS;
  check('R1_MAX_TOKENS=6000 hạ trần vòng 1, vòng 2 giữ nguyên', cap1 === 6000 && cap2 === 20000, JSON.stringify([cap1, cap2]));
  delete process.env.HS_GON_DAU_RA;
  // Mặc định (HS_GON_DAU_RA bật): 6000/10000; env tường minh vẫn thắng.
  await run(KNIFE, [R1_KNIFE, CHOT]);
  check('HS_GON_DAU_RA mặc định: trần R1 6000 / R2 10000', cap1 === 6000 && cap2 === 10000, JSON.stringify([cap1, cap2]));
  process.env.R1_MAX_TOKENS = '9000'; process.env.GIR_MAX_TOKENS = '15000';
  await run(KNIFE, [R1_KNIFE, CHOT]);
  delete process.env.R1_MAX_TOKENS; delete process.env.GIR_MAX_TOKENS;
  llmTier.callLLMJson = saved;
  check('HS_GON_DAU_RA bật + R1_MAX_TOKENS/GIR_MAX_TOKENS tường minh → env thắng', cap1 === 9000 && cap2 === 15000, JSON.stringify([cap1, cap2]));
}

// ── Sổ tay (chế độ CỐ VẤN, #196/bước 3): đính vào phản hồi, KHÔNG đổi mã/trạng thái/cờ/lượt gọi AI ──
{
  const SOCKET = { tenHang: '86型墙壁暗装电源插座带开关五孔面板家用', nameZh: '86型墙壁暗装电源插座带开关五孔面板家用', specs: '额定电流: 10A; 额定电压: 250V' };
  const steps = () => [R1_SOCKET, { decision: 'CHOT', hs: '85366932', confidence: 80, reason: 'ổ cắm', basis: [{ stream: 'SAN_PHAM', claim: 'ổ cắm 10A', evidence: '额定电流: 10A' }], conditions: [], alternatives: [], questions: [] }];
  const strip = (o) => JSON.stringify({ status: o.status, results: o.results, review: o.review, nextAction: o.nextAction, missing: o.missing, candidates: o.candidates, resolver: o.resolver });
  const on = await run(SOCKET, steps()); const callsOn = calls.length;
  process.env.HS_SOTAY_RUNTIME = 'false';
  const off = await run(SOCKET, steps()); const callsOff = calls.length;
  delete process.env.HS_SOTAY_RUNTIME;
  check('sổ tay bật: phản hồi có khối soTay (nhóm 8536, chế độ CỐ VẤN)', on.soTay?.trangThai === 'CO_SO_TAY' && on.soTay.nhom === '8536' && on.soTay.cheDo === 'CO_VAN', JSON.stringify(on.soTay)?.slice(0, 200));
  check('sổ tay tắt khẩn cấp: không có khối soTay', off.soTay === undefined);
  check('BẤT BIẾN: bật/tắt sổ tay → cùng mã, cùng trạng thái, cùng cờ, cùng ứng viên, cùng số lượt gọi AI', strip(on) === strip(off) && callsOn === callsOff, `${callsOn}/${callsOff}`);
  check('prompt vòng 2 không chứa dữ liệu sổ tay (chưa đổi prompt)', !/yKienWco|canGiaiTrinh|wco-op\./.test(calls.map((c) => c.user).join('\n')));
}



// ── Bước 12 (C-2): tín hiệu HS người bán MiC — LUẬT SẮT: hint sai KHÔNG kéo mã, hint chỉ là chú thích ──
{
  const micMod2 = require('../lib/mic-lookup.js');
  const saved2 = micMod2.micLookup;
  const PG2 = (shop, hsCode, name) => ({ shop, url: `https://${shop}.en.made-in-china.com/product/x/y.html`, name, hsCode, props: {} });
  const R1_MIC = { product: { nameVi: 'quạt thông gió gia dụng', nameEn: 'household exhaust fan', purpose: 'hút khí', mechanism: 'điện', material: 'nhựa', form: 'hoàn chỉnh', model: 'HY-30', evidence: {} }, hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841451', why: 'quạt có động cơ', confidence: 70 }], verify: { searchVi: ['quạt'], codes8: ['84145199'], micQuery: null, unknowns: [] } };
  const CHOT_8414 = { decision: 'CHOT', hs: '84145199', confidence: 80, reason: 'quạt thông gió có động cơ điện — nhóm 84.14', basis: [{ stream: 'SAN_PHAM', claim: 'quạt hút', evidence: '换气扇' }], conditions: [], alternatives: [], questions: [] };
  // 3 shop đồng thuận khai 8479.89.98 (SAI — thực tế là máy công nghiệp khác) trong khi AI đúng 8414
  micMod2.micLookup = async (q) => ({ query: q, searched: true, pages: [PG2('s1', '8479899800', 'Exhaust Fan'), PG2('s2', '8479899800', 'Fan 30W'), PG2('s3', '8479899800', 'Vent Fan')], consensus: null });
  // Vòng 2 bị cổng made-in-china CHẶN hỏi lại (đúng thiết kế — hint buộc AI đối chiếu, không tự đổi mã);
  // vòng 3 AI giải trình xong và vẫn chốt 84.14 → hint sai KHÔNG kéo mã.
  const CHOT_8414_DA_GIAI_TRINH = { ...CHOT_8414, reason: 'quạt thông gió gia dụng có động cơ điện — nhóm 84.14; đã đối chiếu NCC/made-in-china ghi 8479: đó là nhóm máy công nghiệp khác, không phải quạt gia dụng' };
  let rMic = await run({ tenHang: '家用排气扇 厨房换气扇', nameZh: '家用排气扇 厨房换气扇', specs: '功率: 30W; 材质: 塑料', model: 'HY-30' }, [R1_MIC, CHOT_8414, CHOT_8414_DA_GIAI_TRINH]);
  check('C-2: hint MiC sai (3 shop 8479) KHÔNG kéo mã — cổng chỉ bắt AI giải trình, AI giữ 84.14', rMic.results[0]?.hs === '84145199', JSON.stringify(rMic.results?.[0]?.hs));
  check('C-2: tín hiệu vẫn hiện trong phản hồi kèm ghi chú ranh giới', Boolean(rMic.dossier?.mic?.signal?.ghiChu) && /TÍN HIỆU/i.test(rMic.dossier.mic.signal.ghiChu), JSON.stringify(rMic.dossier?.mic ?? null).slice(0, 220));
  const { micSignal: micSignalFn, GHI_CHU } = require('../lib/mic-signal.js');
  const sig = micSignalFn('8479899800');
  check('C-2: ánh xạ 10 số TQ → PN6 847989 + dòng VN ứng viên', sig?.hs6 === '847989' && Array.isArray(sig.dong8UngVien) && sig.dong8UngVien.length > 0 && sig.loai === 'SIGNAL', JSON.stringify(sig).slice(0, 120));
  check('C-2: mã rác → null; module không xuất hàm chốt mã', micSignalFn('abc') === null && Object.keys(require('../lib/mic-signal.js')).every((k) => !/chot|override|final/i.test(k)));
  micMod2.micLookup = saved2;
}

// ── Nhãn hồ sơ gốc (prod 25/10/2026): kẹp giấy 83059010 tự tin 97 bị cổng CAU_TRICH_KHONG_CO chặn vì AI chép cả nhãn của
// prompt ("Tiêu đề gốc: … | chatLieu: … | congDung: …") trong khi nguồn căn cứ chỉ có giá trị; vòng 3 hết ngân sách giờ
// → NEEDS_EXPERT / GATE_BLOCKED sau 213 s, kèm câu hỏi rác "Cần xác nhận: Vật liệu của hàng là thép mạ niken…". ──
{
  const { gates, round1Input } = require('../lib/engine-loop.js');
  const { groundingSourceOf, verifyQuote, DOSSIER_LABELS } = require('../lib/classify.js');
  const CLIP = { tenHang: 'Kẹp giấy văn phòng bằng thép mạ niken, dài 28 mm, hộp 100 chiếc', chatLieu: 'thép mạ niken', congDung: 'kẹp giữ giấy tờ văn phòng' };
  const LIVE = 'Tiêu đề gốc: Kẹp giấy văn phòng bằng thép mạ niken, dài 28 mm, hộp 100 chiếc | chatLieu: thép mạ niken | congDung: kẹp giữ giấy tờ văn phòng';
  const R2_CLIP = { decision: 'CHOT', hs: '83059010', confidence: 97, reason: 'kẹp giấy bằng kim loại cơ bản — nhóm 83.05, dòng 8305.90.10', gir: 'GIR 1',
    basis: [{ stream: 'SAN_PHAM', claim: 'kẹp giấy văn phòng bằng thép mạ niken', evidence: LIVE }, { stream: 'CHU_GIAI', claim: 'nhóm 83.05 gồm kẹp giấy', ref: '8305' }],
    conditions: [{ fact: 'Vật liệu của hàng là thép mạ niken (kim loại cơ bản)', status: 'MET', evidence: 'chatLieu: thép mạ niken' }, { fact: 'Hàng dùng để kẹp giữ giấy tờ văn phòng', status: 'MET', evidence: 'congDung: kẹp giữ giấy tờ văn phòng' }],
    alternatives: [], questions: [] };
  // ctx dựng như classifyLoop (không có ảnh → nguồn căn cứ = groundingSourceOf).
  const ctx = { source: groundingSourceOf(CLIP), productText: [CLIP.tenHang, CLIP.chatLieu, CLIP.congDung, 'kẹp giấy văn phòng'].join('\n'), gathered: { headings: ['8305'], mic: null, supplier: null }, machinery: false, round: 2, productName: 'kẹp giấy văn phòng', form: 'hoàn chỉnh', pool: [] };
  const gl = gates(R2_CLIP, ctx);
  check('nhãn hồ sơ: gates() ca prod — không còn CAU_TRICH_KHONG_CO, câu trích SAN_PHAM verified', !gl.blocks.some((b) => b.gate === 'CAU_TRICH_KHONG_CO') && gl.basis[0].verified === true, JSON.stringify([gl.blocks, gl.basis]));
  check('nhãn hồ sơ: điều kiện có câu trích kèm nhãn ("congDung: …") giữ MET, không bị hạ CHƯA RÕ', gl.conditions.length === 2 && gl.conditions.every((c) => c.status === 'MET' && !c.unverified && c.evidence) && !gl.warnings.some((w) => /câu trích không có/i.test(w)), JSON.stringify([gl.conditions, gl.warnings]));
  // Phủ định: nhãn đúng, giá trị bịa → cổng vẫn chặn, điều kiện vẫn bị hạ.
  const gb = gates({ ...R2_CLIP, basis: [{ stream: 'SAN_PHAM', claim: 'bằng nhôm', evidence: 'chatLieu: nhôm' }], conditions: [{ fact: 'Vật liệu là nhôm', status: 'MET', evidence: 'chatLieu: nhôm' }] }, ctx);
  check('nhãn hồ sơ: "chatLieu: nhôm" (gốc ghi thép) → vẫn CAU_TRICH_KHONG_CO + điều kiện hạ CHƯA RÕ', gb.blocks.some((b) => b.gate === 'CAU_TRICH_KHONG_CO') && gb.conditions[0].status === 'UNKNOWN' && gb.conditions[0].unverified === true, JSON.stringify([gb.blocks, gb.conditions]));

  // Cả luồng (AI giả lặp lại đúng câu trả lời prod ở mọi vòng): 2 lượt AI, chốt, không câu hỏi rác.
  const R1_CLIP = { product: { nameVi: 'kẹp giấy văn phòng', nameEn: 'nickel plated steel paper clip', nameZh: '', purpose: 'kẹp giữ giấy tờ văn phòng', mechanism: 'không áp dụng', material: 'thép mạ niken', dimensions: 'dài 28 mm', form: 'hoàn chỉnh', evidence: { purpose: 'kẹp giữ giấy tờ văn phòng', material: 'thép mạ niken' } }, hypotheses: [{ chapter: '83', heading4: '8305', subheading6: '830590', why: 'kẹp giấy bằng kim loại cơ bản', confidence: 95 }], verify: { searchVi: ['kẹp giấy văn phòng'], notesChapters: ['83'], codes8: ['83059010'], micQuery: null, unknowns: [] } };
  const rc = await run(CLIP, [R1_CLIP, R2_CLIP, R2_CLIP, R2_CLIP]);
  check('nhãn hồ sơ: cả luồng ca prod → 83059010 sau 2 lượt AI, không NEEDS_EXPERT/GATE_BLOCKED', calls.length === 2 && rc.results[0]?.hs === '83059010' && rc.status !== 'NEEDS_EXPERT' && rc.nextAction?.reasonCode !== 'GATE_BLOCKED' && !(rc.engine.gates[0].blocks || []).length, JSON.stringify([calls.length, rc.status, rc.nextAction?.reasonCode, rc.engine.gates]));
  check('nhãn hồ sơ: không còn "Cần xác nhận: Vật liệu… / Hàng dùng…" cho điều kiện đã có câu trích', !rc.missing.some((m) => /Cần xác nhận: (Vật liệu|Hàng dùng)/.test(m)), JSON.stringify(rc.missing));

  // Máy thật 23/12/2026: AI ghi ĐẠT nhưng câu trích diễn đạt lại nên bị hạ CHƯA RÕ, rồi máy đem hỏi khách đúng điều khách đã nói; kèm câu về
  // cấu trúc biểu thuế. Chỉ điều khách chưa nói mới được hỏi.
  const R2_DE_NGO = { ...R2_CLIP, conditions: [
    { fact: 'Hàng dùng để kẹp giữ giấy tờ văn phòng', status: 'MET', evidence: 'dùng kẹp các tờ giấy trong văn phòng' },
    { fact: 'Thuộc phần còn lại của phân nhóm 8305.90', status: 'UNKNOWN', evidence: '' },
    { fact: 'Kẹp có lò xo', status: 'UNKNOWN', evidence: '' }] };
  const rn = await run(CLIP, [R1_CLIP, R2_DE_NGO, R2_DE_NGO, R2_DE_NGO]);
  check('điều kiện để ngỏ: chỉ hỏi điều khách chưa nói, không hỏi lại công dụng, không hỏi chuyện phân nhóm', rn.results[0]?.hs === '83059010' && JSON.stringify(rn.missing) === JSON.stringify(['Cần xác nhận: Kẹp có lò xo']), JSON.stringify([rn.results[0]?.hs, rn.missing]));
  // Bị cổng chặn mà điều kiện để ngỏ toàn chuyện biểu thuế: khách phải nhận câu hỏi trả lời được, không nhận lý do chặn làm câu hỏi duy nhất.
  const DO_CHOI = { tenHang: 'Đồ chơi lắp ráp bằng nhựa ABS', chatLieu: 'nhựa ABS' };
  const R1_DO_CHOI = { product: { nameVi: 'đồ chơi lắp ráp', nameEn: 'building toy', nameZh: '', purpose: 'chơi', mechanism: 'không áp dụng', material: 'nhựa ABS', form: 'hoàn chỉnh', evidence: { material: 'nhựa ABS' } }, hypotheses: [{ chapter: '95', heading4: '9503', subheading6: '950300', why: 'đồ chơi', confidence: 80 }], verify: { searchVi: ['đồ chơi lắp ráp'], codes8: ['95030050'], micQuery: null, unknowns: [] } };
  const R2_DO_CHOI = { decision: 'HOI', hs: '95030050', confidence: 60, reason: 'đồ chơi', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'nhựa', evidence: 'nhựa ABS' }, { stream: 'CHU_GIAI', claim: 'nhóm 95.03', ref: '9503' }], conditions: [{ fact: 'Thuộc phần còn lại của phân nhóm 9503.00', status: 'UNKNOWN', evidence: '' }], alternatives: [], questions: [] };
  const rd = await run(DO_CHOI, [R1_DO_CHOI, R2_DO_CHOI, R2_DO_CHOI, R2_DO_CHOI]);
  const cauHoi = (rd.nextAction?.questions || []).map((q) => q.questionVi);
  check('bị chặn mà chỉ còn chuyện biểu thuế: vẫn có câu hỏi khách trả lời được, không nhắc số nhóm', rd.status !== 'NEED_FACTS' || (cauHoi.length > 0 && cauHoi.every((c) => !/^Chưa chốt được|phần còn lại|\d{4}\.\d{2}/.test(c))), JSON.stringify([rd.status, cauHoi, rd.missing]));

  // Chống lệch: prompt in nhãn từ CHÍNH bảng verifyQuote dùng, và MỌI dòng có nội dung của khối "HỒ SƠ GỐC" chép nguyên văn
  // (kèm nhãn) đều kiểm được với nguồn căn cứ classifyLoop dựng. Thêm dòng/nhãn mới vào round1Input mà quên bảng hoặc quên
  // nguồn căn cứ → đỏ ở đây.
  const RICH = { nameZh: '回形针 镀镍 28mm 100枚/盒', tenHang: 'Kẹp giấy văn phòng bằng thép mạ niken', specs: 'Chiều dài: 28 mm\nSố lượng: 100 chiếc/hộp', chatLieu: 'thép mạ niken', congDung: 'kẹp giữ giấy tờ văn phòng', chucNang: 'kẹp giấy', customerDescription: 'kẹp giấy loại tròn', model: 'KG-28', brand: 'Deli', facts: [{ key: 'material', labelVi: 'Chất liệu', valueVi: 'thép mạ niken', evidence: '材质：镀镍钢' }], imageTexts: ['材质 镀镍钢\n规格 28mm', { url: 'x', text: '100枚/盒' }] };
  const prompt = round1Input(RICH);
  const srcRich = [groundingSourceOf(RICH), RICH.imageTexts.map((t) => (typeof t === 'string' ? t : t.text)).join('\n')].join('\n');
  const lines = prompt.split('\n').map((l) => l.trim()).filter(Boolean);
  const content = lines.filter((l) => !l.endsWith(':'));
  const headers = lines.filter((l) => l.endsWith(':'));
  check('nhãn hồ sơ: round1Input in nhãn từ bảng dùng chung DOSSIER_LABELS', [DOSSIER_LABELS.tieuDe, DOSSIER_LABELS.tenKhac, DOSSIER_LABELS.thongSo, DOSSIER_LABELS.duKien, DOSSIER_LABELS.chuAnh, ...DOSSIER_LABELS.truong].every((l) => prompt.includes(`${l}:`)) && prompt.includes(`[${DOSSIER_LABELS.goc}: `) && prompt.includes(`[${DOSSIER_LABELS.anh} 1] `), prompt);
  const lech = content.filter((l) => verifyQuote(l, srcRich) !== 'ok');
  check('nhãn hồ sơ: mọi dòng có nội dung của HỒ SƠ GỐC chép nguyên văn kèm nhãn → kiểm được', content.length === 12 && !lech.length, JSON.stringify([content.length, lech]));
  check('nhãn hồ sơ: dòng tiêu đề mục (chỉ có nhãn) không phải câu trích', headers.length === 3 && headers.every((l) => verifyQuote(l, srcRich) === 'bad'), JSON.stringify(headers));
}

  // Máy thật 23/12/2026: khách ghi "chưa qua nung kết", AI chọn dòng dưới "Đã nung kết". Máy đổi sang dòng đối ứng, không gọi thêm AI.
  const QUANG = { tenHang: 'Quặng sắt chưa qua nung kết, khoáng Goethite, hàm lượng sắt 64,3 phần trăm' };
  const R1_QUANG = { product: { nameVi: 'quặng sắt', nameEn: 'iron ore', nameZh: '', purpose: 'luyện gang', mechanism: 'không áp dụng', material: 'quặng', form: 'nguyên liệu', evidence: { material: 'Quặng sắt' } }, hypotheses: [{ chapter: '26', heading4: '2601', subheading6: '260112', why: 'quặng sắt', confidence: 90 }], verify: { searchVi: ['quặng sắt'], codes8: ['26011290'], micQuery: null, unknowns: [] } };
  const R2_QUANG = { decision: 'CHOT', hs: '26011290', confidence: 92, reason: 'quặng sắt nhóm 26.01', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'quặng sắt', evidence: 'Quặng sắt chưa qua nung kết' }, { stream: 'CHU_GIAI', claim: 'nhóm 26.01', ref: '2601' }], conditions: [], alternatives: [{ hs: '26011190', whyNot: 'không nung kết' }], questions: [] };
  const rq = await run(QUANG, [R1_QUANG, R2_QUANG, R2_QUANG, R2_QUANG]);
  check('dòng ngược lời khách: "chưa qua nung kết" → 26011190, bỏ 26011290, vẫn 2 lượt AI', calls.length === 2 && rq.results[0]?.hs === '26011190' && !rq.results.some((x) => x.hs === '26011290') && /Chưa nung kết/.test(rq.results[0]?.reason || ''), JSON.stringify([calls.length, rq.status, rq.results.map((x) => [x.hs, x.reason])]));

  check('dòng ngược lời khách: đổi dòng thì tin cậy không quá 60 và cần người xem', rq.results[0]?.confidence <= 60 && rq.review?.needed === true, JSON.stringify([rq.results[0]?.confidence, rq.review]));
  // AI hỏi lại đúng điều khách đã nói: đổi dòng rồi thì bỏ câu đó, giữ câu khác.
  const cauNung = { question: 'Quặng đã nung kết hay chưa?', fact: 'nung kết' }; const cauHat = { question: 'Cỡ hạt bao nhiêu mm?', fact: 'cỡ hạt' };
  for (const [ten, cauHoi, conLai] of [['chỉ hỏi nung kết', [cauNung], 0], ['hỏi cả cỡ hạt', [cauNung, cauHat], 1]]) {
    const kq = await run(QUANG, [R1_QUANG, { ...R2_QUANG, decision: 'HOI', questions: cauHoi }, { ...R2_QUANG, decision: 'HOI', questions: cauHoi }, { ...R2_QUANG, decision: 'HOI', questions: cauHoi }]);
    const hoi = kq.nextAction?.questions || [];
    check(`dòng ngược lời khách, ${ten}: → 26011190, không hỏi lại điều khách đã nói`, kq.results[0]?.hs === '26011190' && hoi.length === conLai && !hoi.some((q) => /nung kết/.test(q.questionVi)), JSON.stringify([kq.status, kq.results.map((x) => x.hs), hoi]));
  }
  // Thông số gửi dạng mảng cũng là lời khách.
  const rm = await run({ tenHang: 'Quặng sắt, khoáng Goethite', specs: ['chưa qua nung kết', 'cỡ hạt dưới 15 cm'] }, [R1_QUANG, { ...R2_QUANG, basis: [{ stream: 'SAN_PHAM', claim: 'quặng sắt', evidence: 'Quặng sắt' }, R2_QUANG.basis[1]] }, R2_QUANG, R2_QUANG]);
  check('dòng ngược lời khách: thông số dạng mảng cũng được đọc', rm.results[0]?.hs === '26011190', JSON.stringify([rm.status, rm.results.map((x) => x.hs)]));
  for (const specs of [[{ ten: 'Nung kết', giaTri: 'không' }], [{ id: '7', ten: 'Nung kết', giaTri: 'không', donVi: 'lần' }], { 'Cỡ hạt': 'dưới 15 cm', 'Nung kết': 'không' }]) {
    const ro = await run({ tenHang: 'Quặng sắt, khoáng Goethite', specs }, [R1_QUANG, { ...R2_QUANG, basis: [{ stream: 'SAN_PHAM', claim: 'quặng sắt', evidence: 'Quặng sắt' }, R2_QUANG.basis[1]] }, R2_QUANG, R2_QUANG]);
    check(`dòng ngược lời khách: thông số dạng ${JSON.stringify(specs)} cũng được đọc`, ro.results[0]?.hs === '26011190', JSON.stringify([ro.status, ro.results.map((x) => x.hs)]));
  }
  // Mã AI chọn đang ĐÚNG và khách ghi đúng như vậy ở thông số: không được lật.
  for (const them of [{ specs: [{ ten: 'Nung kết', giaTri: false }] }, { specs: { 'Nung kết': false } }, { specs: ['Nung kết: không rõ'] }, { facts: [{ attribute: 'sintered', labelVi: 'Nung kết', valueVi: 'không' }] }]) {
    const R2_DUNG = { ...R2_QUANG, hs: '26011190', basis: [{ stream: 'SAN_PHAM', claim: 'quặng sắt', evidence: 'Quặng sắt' }, R2_QUANG.basis[1]], alternatives: [] };
    const rg = await run({ tenHang: 'Quặng sắt, khoáng Goethite', ...them }, [R1_QUANG, R2_DUNG, R2_DUNG, R2_DUNG]);
    check(`dòng ngược lời khách: mã đúng 26011190 giữ nguyên với ${JSON.stringify(them)}`, rg.results[0]?.hs === '26011190', JSON.stringify([rg.status, rg.results.map((x) => x.hs)]));
  }
  // AI hỏi "có dùng điện hay quay tay" trong khi khách đã ghi quay tay: đổi dòng, không hỏi lại, tin cậy vẫn không quá 60 sau mọi bước cộng điểm.
  const LOC = { tenHang: 'Bình lọc nước gia đình 1.000 lít/giờ quay tay' };
  const R1_LOC = { product: { nameVi: 'bình lọc nước', nameEn: 'water filter', nameZh: '', purpose: 'lọc nước', mechanism: 'lọc', material: 'nhựa', form: 'hoàn chỉnh', evidence: {} }, hypotheses: [{ chapter: '84', heading4: '8421', subheading6: '842121', why: 'máy lọc nước', confidence: 90 }], verify: { searchVi: ['bình lọc nước'], codes8: ['84212122'], micQuery: null, unknowns: [] } };
  const R2_LOC = { decision: 'HOI', hs: '84212122', confidence: 92, reason: 'lọc nước 84.21', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'bình lọc nước', evidence: 'Bình lọc nước' }, { stream: 'CHU_GIAI', claim: 'nhóm 84.21', ref: '8421' }], conditions: [], alternatives: [], questions: [{ question: 'Bình lọc nước có dùng điện hay quay tay?', fact: 'nguồn năng lượng' }] };
  const rl = await run(LOC, [R1_LOC, R2_LOC, R2_LOC, R2_LOC]);
  check('dòng ngược lời khách: khách ghi quay tay thì không hỏi lại điện hay quay tay, tin cậy không quá 60', rl.results[0]?.hs === '84212123' && rl.results[0].confidence <= 60 && !(rl.nextAction?.questions || []).some((q) => /quay tay/.test(q.questionVi)) && rl.review?.needed === true, JSON.stringify([rl.status, rl.results.map((x) => [x.hs, x.confidence]), rl.nextAction?.questions, rl.review]));
  // Không có dòng đối ứng duy nhất: giữ mã, nhưng nói rõ và cần người xem.
  const HUT = { tenHang: 'Máy hút mùi nhà bếp chưa lắp bộ phận lọc' };
  const R1_HUT = { product: { nameVi: 'máy hút mùi', nameEn: 'cooker hood', nameZh: '', purpose: 'hút mùi bếp', mechanism: 'quạt hút', material: 'thép', form: 'hoàn chỉnh', evidence: {} }, hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841460', why: 'nắp chụp hút có quạt', confidence: 90 }], verify: { searchVi: ['máy hút mùi'], codes8: ['84146011'], micQuery: null, unknowns: [] } };
  const R2_HUT = { decision: 'CHOT', hs: '84146011', confidence: 92, reason: 'nắp chụp hút 84.14', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'máy hút mùi', evidence: 'Máy hút mùi nhà bếp' }, { stream: 'CHU_GIAI', claim: 'nhóm 84.14', ref: '8414' }], conditions: [], alternatives: [], questions: [] };
  const rh = await run(HUT, [R1_HUT, R2_HUT, R2_HUT, R2_HUT]);
  const coCu = process.env.HS_CHAN_CHOT_DONG_HOI_R1; process.env.HS_CHAN_CHOT_DONG_HOI_R1 = 'on';
  const HUT_HOI = { ...R2_HUT, decision: 'HOI', questions: [{ question: 'Chiều ngang tối đa bao nhiêu cm?', fact: 'chiều ngang' }] };
  const rh2 = await run(HUT, [R1_HUT, HUT_HOI, HUT_HOI, HUT_HOI]);
  if (coCu === undefined) delete process.env.HS_CHAN_CHOT_DONG_HOI_R1; else process.env.HS_CHAN_CHOT_DONG_HOI_R1 = coCu;
  check('dòng ngược lời khách, không có dòng thay mà đang hỏi thêm: vẫn báo người xem', rh2.results[0]?.hs !== '84146011' || (rh2.review?.needed === true && rh2.antiPatternWarnings?.some((w) => w.id === 'dong-nguoc-loi-khach')), JSON.stringify([rh2.status, rh2.results.map((x) => [x.hs, x.confidence]), rh2.review]));
  check('dòng ngược lời khách, không có dòng thay: cần người xem, có lý do và cảnh báo, tin cậy không quá 60', rh.results[0]?.hs !== '84146011' || (rh.review?.needed === true && /Khách nói rõ/.test(rh.review.reasons.join(' ')) && rh.antiPatternWarnings?.some((w) => w.id === 'dong-nguoc-loi-khach') && rh.results[0].confidence <= 60), JSON.stringify([rh.status, rh.results.map((x) => [x.hs, x.confidence]), rh.review, rh.antiPatternWarnings]));

// ── Sổ tay tắt: khối nhóm in trọn chú giải chi tiết từ kho luật gốc, không còn chữ AI viết (GỒM / KHÔNG GỒM / LOẠI TRỪ của kho cũ) ──
{
  const { gather, headingBlock } = require('../lib/engine-loop.js');
  const { chuGiaiNhom } = require('../lib/chu-giai-goc.js');
  const nhom = [...new Set(Object.keys(require('../lib/data.js').taxData).map((k) => k.slice(0, 4)))].filter((h) => chuGiaiNhom(h));
  const hong = nhom.filter((h) => { const k = headingBlock(h, ''); return !k.includes(`\n${chuGiaiNhom(h)}\n`) || /^ {2}(?:Phạm vi|GỒM|KHÔNG GỒM|LOẠI TRỪ): /m.test(k); });
  check(`sổ tay tắt: ${nhom.length} nhóm đều in trọn chú giải chi tiết nguyên văn`, nhom.length >= 1228 && !hong.length, JSON.stringify([hong.length, hong.slice(0, 5)]));
  const pack9503 = (await gather(R1_TOY, TOY, { micAllowed: false })).pack.normalize('NFC');
  check('sổ tay tắt: gói vòng 2 của đồ chơi có đủ mục con của 95.03 (D)', ['(D) Đồ chơi khác', 'Khinh khí cầu và diều đồ chơi', 'vũ khí đồ chơi', 'xe cút-kít', 'đèn ảo thuật'].every((kw) => pack9503.includes(kw)), pack9503.slice(0, 300));
}

// ── OZV-1520: chup() số đo sống gắn vào opts.doTienTrinh — QUA_GIO + debug không vứt số đo lúc chậm nhất ──
// Cửa 503 ở api/classify.js cần ĐÚNG số đo tại giây bị cắt: engine-loop gắn hàm chụp vào object bên gọi truyền
// xuống. Ở đây chạy classifyLoop THẬT (LLM stub): chụp NGAY TRONG LÒNG vòng 2 — thời điểm điển hình lượt bị cắt.
{
  const tienTrinh = {};
  const CHOT2 = { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay nông nghiệp, cơ-tay', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }], conditions: [], alternatives: [], questions: [] };
  let chupGiuaVong2 = null;
  script = [R1_KNIFE, (user) => {
    if (typeof tienTrinh.chup === 'function') chupGiuaVong2 = tienTrinh.chup(); // đúng khoảnh khắc cửa QUA_GIO sẽ bắn
    return CHOT2;
  }];
  calls = [];
  const r = await classify(KNIFE, { doTienTrinh: tienTrinh });
  check('OZV-1520: classifyLoop gắn chup() vào opts.doTienTrinh của bên gọi', typeof tienTrinh.chup === 'function', typeof tienTrinh.chup);
  check('OZV-1520: chup() giữa vòng 2 có phases sống (r1Ms/gatherMs đã xong) + dangChay=vong2',
    chupGiuaVong2 && Number.isFinite(chupGiuaVong2.phases?.r1Ms) && Number.isFinite(chupGiuaVong2.phases?.gatherMs) && chupGiuaVong2.dangChay?.buoc === 'vong2',
    JSON.stringify(chupGiuaVong2 && { ph: chupGiuaVong2.phases, dangChay: chupGiuaVong2.dangChay }));
  check('OZV-1520: chup() có llm.timeoutMs từng bước + rounds/providers như khối debug của phản hồi',
    chupGiuaVong2?.llm?.timeoutMs && 'understand' in chupGiuaVong2.llm.timeoutMs && 'gir' in chupGiuaVong2.llm.timeoutMs && chupGiuaVong2.rounds === 1 && Array.isArray(chupGiuaVong2.providers),
    JSON.stringify(chupGiuaVong2 && { rounds: chupGiuaVong2.rounds, providers: chupGiuaVong2.providers }));
  const chupCuoi = tienTrinh.chup();
  check('OZV-1520: chup() SAU khi chạy xong khớp số đo phản hồi (llmMs) — không lệch trạng thái',
    Math.abs((chupCuoi.phases?.llmMs || 0) - (r.engine?.phases?.llmMs || 0)) <= 2,
    JSON.stringify([chupCuoi.phases?.llmMs, r.engine?.phases?.llmMs]));
  check('OZV-1520: truyền doTienTrinh KHÔNG đổi shape phản hồi (vẫn engine.phases, không thêm khoá lạ)',
    r.engine && r.engine.phases && !('doTienTrinh' in r) && !('chup' in r.engine),
    JSON.stringify({ respKeys: Object.keys(r), engineKeys: Object.keys(r.engine || {}) }));
  // Không truyền doTienTrinh (đường cũ / động cơ khác) ⇒ engine-loop không ném, phản hồi y cũ.
  const rKhongTruyen = await run(KNIFE, [R1_KNIFE, CHOT2]);
  check('OZV-1520: KHÔNG truyền doTienTrinh ⇒ vẫn chạy bình thường, mã như cũ', rKhongTruyen.results?.[0]?.hs === r.results?.[0]?.hs, JSON.stringify([rKhongTruyen.results?.[0]?.hs, r.results?.[0]?.hs]));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

