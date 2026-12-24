// HS_CHOT_SOM_CO_KIEM (mặc định TẮT) — không CHỐT sớm (từ điển tên thương mại, bảng xung đột, fast-first) khi hồ sơ vụ việc đã có
// tín hiệu tất định TRÁI NHÓM 4 SỐ với mã sắp chốt. Ca gốc: van điện từ khí nén 5/2 qua Cổng 21/11 (vòng 1 neo 8412.21, tiền lệ
// Oz + 3 shop nói 8481, một nhánh dừng sớm bỏ vòng 2 → khách nhận 84122100).
// Luật L3: mỗi ca chứng minh CƠ CHẾ và có CA NGƯỢC (đổi một dữ kiện → kết quả đổi theo).
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of ['ZAI_WEB_FACTS', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'R1_MAX_TOKENS', 'GIR_MAX_TOKENS', 'HS_CHOT_SOM_CO_KIEM', 'HS_HOI_THEO_SO_TAY', 'HS_EMBED_POOL']) {
  delete process.env[k];
}
process.env.CLASSIFY_BUDGET_MS = '285000';

const llmTier = require('../lib/llm-tier');
let script = [];
let llmCalls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  llmCalls.push({ r1: String(system).startsWith('VÒNG 1'), step: opts.step, system: String(system), user: String(user) });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user, system) : JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};
// Tờ khai Oz: thay bằng dữ liệu cố định (kho thật thay đổi theo ngày) — đúng hình dạng searchOzByKeyword trả.
const ozSearch = require('../lib/oz-precedent-search.js');
let ozItems = [];
ozSearch.searchOzByKeyword = async () => ({ items: JSON.parse(JSON.stringify(ozItems)) });
console.error = () => {};
console.warn = () => {};
const { classifyLoop } = require('../lib/engine-loop.js');
const cs = require('../lib/chot-som-co-kiem.js');

let pass = 0;
let fail = 0;
const check = (n, c, x = '') => {
  if (c) { pass += 1; console.log(`PASS ${n}`); }
  else { fail += 1; console.log(`FAIL ${n} ${String(x).slice(0, 700)}`); }
};
const ma = (ds) => ds.map((t) => `${t.ma}:${t.nhom}`).join(',');

// ───────────────────────── 1. Công tắc ─────────────────────────
check('công tắc: mặc định TẮT', cs.bat() === false);
for (const v of ['on', '1', 'true', 'ON']) { process.env.HS_CHOT_SOM_CO_KIEM = v; check(`công tắc: "${v}" → bật`, cs.bat() === true); }
for (const v of ['off', '0', 'false', '', 'shadow']) { process.env.HS_CHOT_SOM_CO_KIEM = v; check(`công tắc: "${v}" → tắt`, cs.bat() === false); }
delete process.env.HS_CHOT_SOM_CO_KIEM;

// ───────────────────────── 2. Tín hiệu (hàm thuần) ─────────────────────────
const OZ_VAN = [
  { hsCode: '84812090', tenHang: 'Van điện từ khí nén', ozCount: 11, matchCoverage: 100 },
  { hsCode: '84812090', tenHang: 'Van điện từ', ozCount: 6, matchCoverage: 100 },
  { hsCode: '84123100', tenHang: 'Xi lanh khí nén', ozCount: 25, matchCoverage: 22 }, // khớp thấp — không được tính
];
const ozGather = (items) => items.map((it) => ({ q: 'x', hs: it.hsCode, name: it.tenHang, oz: it.ozCount, cov: it.matchCoverage }));
const G = (o = {}) => ({ headings: ['8412', '8481'], ozPrecedents: [], mic: null, tradeHints: null, ...o });

// (1) tiền lệ Oz — cùng ngưỡng cờ review: khớp ≥75%, nhóm dẫn đầu ≥3 tờ khai và ≥60% trọng số
check('tiền lệ Oz 8481 (17 tờ khai, khớp 100%) vs giả thuyết 8412 → chặn dừng sớm',
  ma(cs.tinHieuTraiNhom({ hs: '841221', gathered: G({ ozPrecedents: ozGather(OZ_VAN) }) })) === 'tien-le-oz:8481');
check('CA NGƯỢC: cùng tiền lệ Oz 8481, giả thuyết đứng đầu CŨNG 8481 → không chặn',
  cs.tinHieuTraiNhom({ hs: '848180', gathered: G({ ozPrecedents: ozGather(OZ_VAN) }) }).length === 0);
check('CA NGƯỢC: tiền lệ Oz chỉ khớp 60% từ khoá → không chặn',
  cs.tinHieuTraiNhom({ hs: '841221', gathered: G({ ozPrecedents: ozGather(OZ_VAN.map((o) => ({ ...o, matchCoverage: 60 }))) }) }).length === 0);
check('CA NGƯỢC: tiền lệ Oz chỉ 2 tờ khai → không chặn',
  cs.tinHieuTraiNhom({ hs: '841221', gathered: G({ ozPrecedents: ozGather([{ hsCode: '84812090', tenHang: 'Van', ozCount: 2, matchCoverage: 100 }]) }) }).length === 0);
check('CA NGƯỢC: tiền lệ Oz chia đôi hai nhóm (50% < 60% trọng số) → không chặn',
  cs.tinHieuTraiNhom({ hs: '841221', gathered: G({ ozPrecedents: ozGather([{ hsCode: '84812090', tenHang: 'Van', ozCount: 5, matchCoverage: 100 }, { hsCode: '90328100', tenHang: 'Van', ozCount: 5, matchCoverage: 100 }]) }) }).length === 0);

// (3) made-in-china — ≥3 shop; 2 shop vẫn chỉ cảnh báo (OZV-1389); nhóm từ điển đã loại → nhiễu (OZV-1290)
const MIC = (heading4, shops) => ({ consensus: { heading4, shops }, pages: [] });
check('3 shop made-in-china ghi 8481 vs giả thuyết 8412 → chặn dừng sớm',
  ma(cs.tinHieuTraiNhom({ hs: '841221', gathered: G({ mic: MIC('8481', 3) }) })) === 'made-in-china:8481');
check('CA NGƯỢC: chỉ 2 shop → không chặn (giữ hành vi OZV-1389)',
  cs.tinHieuTraiNhom({ hs: '841221', gathered: G({ mic: MIC('8481', 2) }) }).length === 0);
check('CA NGƯỢC: 3 shop cùng nhóm với giả thuyết → không chặn',
  cs.tinHieuTraiNhom({ hs: '848180', gathered: G({ mic: MIC('8481', 3) }) }).length === 0);
check('CA NGƯỢC: 3 shop nhưng nhóm đó từ điển tên thương mại đã loại (avoid) → không chặn',
  cs.tinHieuTraiNhom({ hs: '852589', gathered: G({ mic: MIC('8544', 3), tradeHints: { avoidPrefixes: ['8544'] } }) }).length === 0);

// (2) TB-TCHQ khớp tên hàng — cùng phép kiểm gather() (giống ≥0,6 VÀ lib/giong-ten-hang.js: giong)
const TEN_TB_852 = 'Van truyền động bằng khí nén: van định hướng đảo chiều loại 5/2, thân hợp kim nhôm, hoạt động bằng cuộn solenoid, dùng trong hệ thống truyền động khí nén';
const tb1 = cs.tinHieuTraiNhom({ hs: '841221', gathered: G(), raw: { tenHang: TEN_TB_852 }, r1: { product: {} } });
check('TB-TCHQ 851/852 khớp tên hàng (mô tả theo chữ thông báo) vs giả thuyết 8412 → chặn dừng sớm', ma(tb1).startsWith('tb-tchq:8481'), JSON.stringify(tb1));
check('CA NGƯỢC: cùng mô tả, giả thuyết đứng đầu 8481 → không chặn',
  cs.tinHieuTraiNhom({ hs: '848120', gathered: G(), raw: { tenHang: TEN_TB_852 }, r1: { product: {} } }).length === 0);
// Giới hạn đã biết (ghi lại để không ai tưởng đã xong): chữ khách "van điện từ … 5/2" KHÔNG khớp tên TB "van truyền động bằng
// khí nén … cuộn solenoid" theo lib/giong-ten-hang.js ⇒ tín hiệu tb-tchq KHÔNG bắn cho ca van; ca van được chặn nhờ tiền lệ Oz
// và shop made-in-china. Sửa truy hồi (từ đồng nghĩa điện từ ↔ solenoid) là việc riêng.
const TEN_VAN = 'Van điện từ khí nén 5/2 thân nhôm, cổng ren 1/4 inch, dùng điều khiển xi lanh khí nén';
check('GIỚI HẠN ĐÃ BIẾT: chữ khách "van điện từ khí nén 5/2…" chưa khớp TB 851/852 → tb-tchq không bắn',
  !ma(cs.tinHieuTraiNhom({ hs: '841221', gathered: G(), raw: { tenHang: TEN_VAN }, r1: { product: {} } })).includes('tb-tchq'));

// (4) sổ tay nhóm đứng đầu loại trừ đích danh — chỉ khi HS_SO_TAY ≠ off
const VAN_NEN = { hs: '848180', gathered: G({ headings: ['8481'] }), productName: 'Van nén dùng cho máy nén không khí', productText: 'Van nén dùng cho máy nén không khí' };
process.env.HS_SO_TAY = 'full';
const st1 = cs.tinHieuTraiNhom(VAN_NEN);
check('sổ tay 84.81 loại trừ "van hút hoặc van nén dùng cho máy nén không khí" sang 84.14 → chặn dừng sớm', ma(st1) === 'so-tay-loai-tru:8414', JSON.stringify(st1));
check('CA NGƯỢC: tên hàng không khớp cụm loại trừ nào ("van điện từ khí nén") → không chặn',
  cs.tinHieuTraiNhom({ ...VAN_NEN, productName: TEN_VAN, productText: TEN_VAN }).length === 0);
delete process.env.HS_SO_TAY;
check('CA NGƯỢC: HS_SO_TAY tắt → không đọc sổ tay, không chặn', cs.tinHieuTraiNhom(VAN_NEN).length === 0);

check('nhomCanNap: chỉ nhóm CHƯA có trong hồ sơ, tối đa 2', JSON.stringify(cs.nhomCanNap([{ nhom: '8481' }, { nhom: '9032' }, { nhom: '8414' }, { nhom: '8481' }], ['8412', '8481'])) === '["9032","8414"]');
check('tinHieuTraiNhom: thiếu hồ sơ / mã < 4 số → rỗng, không ném lỗi', cs.tinHieuTraiNhom({ hs: '84', gathered: G() }).length === 0 && cs.tinHieuTraiNhom({}).length === 0 && cs.tinHieuTraiNhom().length === 0);

// ───────────────────────── 3. Qua động cơ thật (LLM giả) — dựng lại ca van ─────────────────────────
const VAN = { tenHang: TEN_VAN };
const R1_VAN = (dau = '8412') => ({
  product: {
    nameVi: 'Van điện từ khí nén 5/2', nameEn: 'Pneumatic solenoid valve 5/2', purpose: 'điều khiển xi lanh khí nén',
    mechanism: 'cuộn dây điện từ đảo chiều dòng khí nén', material: 'nhôm', form: 'hoàn chỉnh', evidence: {},
  },
  hypotheses: dau === '8412'
    ? [{ chapter: '84', heading4: '8412', subheading6: '841221', why: 'thiết bị truyền động khí nén/thuỷ lực', confidence: 94 },
      { chapter: '84', heading4: '8481', subheading6: '848180', why: 'van', confidence: 15 }]
    : [{ chapter: '84', heading4: '8481', subheading6: '848180', why: 'van', confidence: 82 },
      { chapter: '84', heading4: '8412', subheading6: '841231', why: 'thiết bị truyền động khí nén', confidence: 18 }],
  verify: {
    searchVi: ['van điện từ khí nén'], codes8: ['84122100', '84818099'],
    unknowns: ['Điện áp cuộn dây', 'Model / hãng sản xuất', 'Áp suất làm việc'],
  },
});
const R2_VAN = {
  decision: 'CHOT', hs: '84812090', confidence: 88,
  reason: 'Van dùng trong truyền động khí nén — phân nhóm 8481.20; tờ khai Oz cùng tên xếp 84812090',
  basis: [{ stream: 'SAN_PHAM', claim: 'van điện từ khí nén', evidence: 'Van điện từ khí nén 5/2' }, { stream: 'TIEN_LE', claim: 'tờ khai Oz 84812090', evidence: 'Van điện từ khí nén', ref: 'tờ khai Oz' }],
  conditions: [], alternatives: [{ hs: '84122100', whyNot: 'xi lanh thuỷ lực — hàng là van, không phải động cơ/xi lanh' }], questions: [],
};
async function run(r1, { env = {}, r2 = R2_VAN, oz = OZ_VAN, hang = VAN } = {}) {
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  script = [r1, r2, r2];
  llmCalls = [];
  ozItems = oz;
  let out;
  try { out = await classifyLoop(hang, {}); }
  finally { for (const k of Object.keys(env)) delete process.env[k]; }
  return { out, llm: llmCalls, girCalls: llmCalls.filter((c) => !c.r1).length, gates: out.engine?.gates || [] };
}
const tom = (r) => JSON.stringify({ status: r.out.status, hs: r.out.results?.[0]?.hs, gir: r.girCalls, gates: r.gates, review: r.out.review, soTay: r.out.soTay && { outcome: r.out.soTay.outcome, daTra: r.out.soTay.daTra, lyDoChuaTra: r.out.soTay.lyDoChuaTra } });

// 3a. Ca gốc: vòng 1 đứng đầu 8412 và khai điều chưa rõ. Tắt hay bật đều đi vòng 2 (#3222), gói vòng 2 mang tiền lệ Oz nhóm 84.81.
const tat = await run(R1_VAN(), { env: { HS_SO_TAY: 'full' } });
const bat = await run(R1_VAN(), { env: { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' } });
for (const [ten, r] of [['TẮT', tat], ['BẬT', bat]]) {
  check(`${ten}: ca van có đúng MỘT lượt vòng 2 (step gir), kết quả đứng đầu 84812090, không còn 8412`, r.girCalls === 1 && r.llm[1]?.step === 'gir' && r.out.results?.[0]?.hs === '84812090', tom(r));
  const goi = r.llm[1]?.user || '';
  check(`${ten}: gói vòng 2 mang TIỀN LỆ OZ 84812090 và mục nhóm 8481`, /TIỀN LỆ OZ:\n84812090/.test(goi) && /NHÓM 8481|84\.81/.test(goi), goi.slice(0, 300));
}
check('TẮT: không có trường mới (soTay.daTra, chanChotSom)', !('daTra' in (tat.out.soTay || {})) && !tat.gates.some((g) => 'chanChotSom' in g), tom(tat));
check('BẬT: prompt hệ thống vòng 1 / vòng 2 không đổi (vẫn là SYS_R1* / SYS_R2* của động cơ)', bat.llm[0].system === tat.llm[0].system && bat.llm[1].system === tat.llm[1].system && bat.llm[1].system.startsWith('VÒNG 2'), '');
check('BẬT + HS_SO_TAY=full: soTay.daTra = true (vòng 2 đã chạy, cổng sổ tay đã xét)', bat.out.soTay?.daTra === true && !('lyDoChuaTra' in bat.out.soTay), tom(bat));

// 3b. Vòng 2 vẫn muốn hỏi (HOI) → đáp án của vòng 2, không quay lại giả thuyết vòng 1
const R2_HOI = { decision: 'HOI', hs: '848120', confidence: 60, reason: 'thiếu dữ kiện dòng 8 số', basis: [], conditions: [], alternatives: [], questions: [{ fact: 'loại truyền động', question: 'Van dùng cho truyền động dầu thuỷ lực hay khí nén?', whereToFind: 'catalogue' }] };
const hoi = await run(R1_VAN(), { env: { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' }, r2: R2_HOI });
check('BẬT: vòng 2 trả HOI trên 848120 → kết quả theo nhóm 8481, không còn 8412 đứng đầu', hoi.girCalls >= 1 && String(hoi.out.results?.[0]?.hs || '').startsWith('8481'), tom(hoi));

// ───────────────────────── 4. Ba nhánh chốt sớm (OZV-1707, L11) ─────────────────────────
// 4a. earlyExitChotTuConflict (bảng CF-cooling-tower-fan-blade → 84149029)
{
  const QUAT = { tenHang: 'Cánh quạt tháp giải nhiệt nhập riêng rẽ' };
  const R1_QUAT = {
    product: { nameVi: 'Cánh quạt tháp giải nhiệt', nameEn: 'Cooling tower fan blade', purpose: 'lắp cho tháp giải nhiệt', mechanism: 'cơ khí', material: 'nhôm', form: 'bộ phận rời', evidence: {} },
    hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841490', why: 'bộ phận quạt', confidence: 85 }],
    verify: { searchVi: ['cánh quạt tháp giải nhiệt'], codes8: ['84149029'], unknowns: ['đường kính cánh', 'kiểu quạt'] },
  };
  const R2_QUAT = { ...R2_VAN, hs: '84195010', reason: 'Vòng 2 xét đối chiếu tiền lệ trái nhóm 8419 và bảng xung đột 8414' };
  const ozTrai = [
    { hsCode: '84195010', tenHang: 'Cánh quạt tháp giải nhiệt', ozCount: 9, matchCoverage: 100 },
    { hsCode: '84195010', tenHang: 'Tháp giải nhiệt', ozCount: 5, matchCoverage: 100 },
  ];
  const ozCung = [
    { hsCode: '84149029', tenHang: 'Cánh quạt tháp giải nhiệt', ozCount: 9, matchCoverage: 100 },
  ];
  const cfTat = await run(R1_QUAT, { hang: QUAT, oz: ozTrai, r2: R2_QUAT, env: { HS_SO_TAY: 'full' } });
  check('CONFLICT, TẮT: tiền lệ trái nhóm 8419 nhưng cờ tắt → vẫn earlyExitConflict:true, 0 lượt vòng 2',
    cfTat.girCalls === 0 && cfTat.gates.some((g) => g.earlyExitConflict === true && g.hs === '84149029') && !cfTat.gates.some((g) => 'chanChotSom' in g), tom(cfTat));
  const qtBang = cfTat.out.girRulesApplied || [];
  check('CONFLICT chốt sớm: quy tắc của bảng đã duyệt ra khách với basis RULE_TABLE kèm ruleId; trạng thái và mức rủi ro giữ như trước',
    qtBang.length === 1 && qtBang[0].basis === 'RULE_TABLE' && qtBang[0].evidence?.decidedHs === '84149029' && Boolean(qtBang[0].evidence.ruleId)
      && cfTat.out.status === 'REVIEW' && cfTat.out.dossier?.declarationOptions?.[0]?.ruiRo === 'VUA', [qtBang, cfTat.out.status, cfTat.out.dossier?.declarationOptions?.[0]?.ruiRo]);

  // CA NGƯỢC: bảng chốt sớm 84149029 nhưng bước sau đôn tiền lệ TB-TCHQ khớp trùng khít lên đầu → quy tắc của bảng không còn là
  // căn cứ của mã khách nhận, không được trích.
  const kiemTruoc = require('../lib/kiem-truoc-chot.js');
  const kiemGoc = kiemTruoc.kiemTruocChot;
  kiemTruoc.kiemTruocChot = (a) => (a.topHs === '84149029'
    ? { coCo: false, canhBao: [], deXuat: [{ hs: '84149021', chacChan: true, diem: 1, chung: 6, reason: 'tiền lệ giả', source: 'tien-le', evidence: [] }] } : kiemGoc(a));
  let cfDoi;
  try { cfDoi = await run(R1_QUAT, { hang: QUAT, oz: ozCung, r2: R2_QUAT, env: { HS_SO_TAY: 'full' } }); } finally { kiemTruoc.kiemTruocChot = kiemGoc; }
  check('CONFLICT chốt sớm, CA NGƯỢC: bước sau đổi sang 84149021 → không trích quy tắc của bảng cho mã khác',
    cfDoi.gates.some((g) => g.earlyExitConflict === true && g.hs === '84149029') && cfDoi.out.results?.[0]?.hs === '84149021'
      && Array.isArray(cfDoi.out.girRulesApplied) && cfDoi.out.girRulesApplied.length === 0, JSON.stringify([tom(cfDoi), cfDoi.out.girRulesApplied]));

  const cfBat = await run(R1_QUAT, { hang: QUAT, oz: ozTrai, r2: R2_QUAT, env: { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' } });
  const gCf = cfBat.gates.find((g) => g.earlyExitConflict === false && g.lyDo === 'TIN_HIEU_TRAI_NHOM');
  check('CONFLICT, BẬT: tiền lệ Oz trái nhóm 8419 → CHẶN earlyExitConflict, nạp 8419, chạy vòng 2',
    cfBat.girCalls >= 1 && !cfBat.gates.some((g) => g.earlyExitConflict === true) && Boolean(gCf) && gCf.chanChotSom.includes('tien-le-oz') && gCf.nhomTrai.includes('8419'), tom(cfBat));

  const cfCung = await run(R1_QUAT, { hang: QUAT, oz: ozCung, r2: R2_QUAT, env: { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' } });
  check('CONFLICT, BẬT, CA NGƯỢC: tiền lệ cùng nhóm 8414 → vẫn earlyExitConflict:true, 0 lượt vòng 2, soTay.daTra:false + dung-som-bang-xung-dot',
    cfCung.girCalls === 0 && cfCung.gates.some((g) => g.earlyExitConflict === true && g.hs === '84149029') && cfCung.out.soTay?.daTra === false && cfCung.out.soTay?.lyDoChuaTra === 'dung-som-bang-xung-dot', tom(cfCung));
}

// 4b. fastFirstUngVien (HS_CLASSIFY_FAST_FIRST=on)
{
  const FF_HANG = { tenHang: 'vật phẩm thử nghiệm zzq-17 kiểu qx' };
  const R1_FF = {
    product: { nameVi: 'vật phẩm thử nghiệm zzq-17', nameEn: 'test article zzq-17', purpose: 'thử nghiệm', mechanism: 'không', material: 'không rõ', evidence: {} },
    hypotheses: [{ chapter: '40', heading4: '4016', subheading6: '401699', why: 'giả thuyết độ tin cậy cao', confidence: 95 }],
    verify: { searchVi: ['vật phẩm zzq'], codes8: ['40169999'], unknowns: [] },
  };
  const R2_FF = { ...R2_VAN, hs: '39269099', reason: 'Vòng 2 xét tiền lệ trái nhóm 3926' };
  // 3 tờ khai ở 40169999 đủ kích hoạt fastFirstUngVien (nguonDocLap), nhưng 12 tờ khai (80% ≥ 60%) ở 39269099 là tín hiệu trái nhóm!
  const ozFastTrai = [
    { hsCode: '40169999', tenHang: 'vật phẩm thử nghiệm zzq-17', ozCount: 3, matchCoverage: 100 },
    { hsCode: '39269099', tenHang: 'vật phẩm thử nghiệm zzq-17', ozCount: 12, matchCoverage: 100 },
  ];
  const ozFastCung = [
    { hsCode: '40169999', tenHang: 'vật phẩm thử nghiệm zzq-17', ozCount: 8, matchCoverage: 100 },
  ];
  const ffTat = await run(R1_FF, { hang: FF_HANG, oz: ozFastTrai, r2: R2_FF, env: { HS_SO_TAY: 'full', HS_CLASSIFY_FAST_FIRST: 'on' } });
  check('FAST-FIRST, TẮT: tiền lệ Oz đa số 3926 nhưng cờ tắt → vẫn fastFirst:true (bỏ vòng 2)',
    ffTat.girCalls === 0 && ffTat.gates.some((g) => g.fastFirst === true && g.boQuaVong2 === true && g.hs === '40169999'), tom(ffTat));

  const ffBat = await run(R1_FF, { hang: FF_HANG, oz: ozFastTrai, r2: R2_FF, env: { HS_SO_TAY: 'full', HS_CLASSIFY_FAST_FIRST: 'on', HS_CHOT_SOM_CO_KIEM: 'on' } });
  const gFf = ffBat.gates.find((g) => g.fastFirst === false && g.lyDo === 'TIN_HIEU_TRAI_NHOM');
  check('FAST-FIRST, BẬT: tiền lệ Oz đa số trái nhóm 3926 → CHẶN fast-first, chạy vòng 2',
    ffBat.girCalls >= 1 && !ffBat.gates.some((g) => g.fastFirst === true) && Boolean(gFf) && gFf.chanChotSom.includes('tien-le-oz') && gFf.nhomTrai.includes('3926'), tom(ffBat));

  const ffCung = await run(R1_FF, { hang: FF_HANG, oz: ozFastCung, r2: R2_FF, env: { HS_SO_TAY: 'full', HS_CLASSIFY_FAST_FIRST: 'on', HS_CHOT_SOM_CO_KIEM: 'on' } });
  check('FAST-FIRST, BẬT, CA NGƯỢC: tiền lệ cùng nhóm 4016 → vẫn fastFirst:true, 0 lượt vòng 2, soTay.daTra:false + fast-first',
    ffCung.girCalls === 0 && ffCung.gates.some((g) => g.fastFirst === true && g.boQuaVong2 === true) && ffCung.out.soTay?.daTra === false && ffCung.out.soTay?.lyDoChuaTra === 'fast-first', tom(ffCung));
}

// 4c. earlyExitChotTuTrade (từ điển high + chotSom: coc-giu-nhiet-chan-khong → 96170010)
{
  const COC_SACH = { tenHang: 'cốc giữ nhiệt chân không' };
  const trSach = await run(R1_VAN('8481'), { hang: COC_SACH, oz: [], env: { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' } });
  check('TRADE, BẬT, CA NGƯỢC: cốc giữ nhiệt chân không không tín hiệu trái → vẫn earlyExitTradeChotSom:true, 0 lượt LLM, soTay.daTra:false + chot-som-tu-dien',
    trSach.llm.length === 0 && trSach.gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '96170010') && trSach.out.soTay?.daTra === false && trSach.out.soTay?.lyDoChuaTra === 'chot-som-tu-dien', tom(trSach));

  // Mô tả trùng khít tên TB-TCHQ 852 (nhóm 8481) đồng thời dính cụm từ điển 96170010: TẮT vẫn chốt sớm 96170010, BẬT chặn bằng tb-tchq:8481 và chạy vòng 1+2.
  const COC_TRAI_TB = { tenHang: `${TEN_TB_852} (kèm cốc giữ nhiệt chân không)` };
  const trTat = await run(R1_VAN('8481'), { hang: COC_TRAI_TB, oz: [], env: { HS_SO_TAY: 'full' } });
  check('TRADE, TẮT: mô tả trùng TB-TCHQ nhóm 8481 nhưng cờ tắt → vẫn earlyExitTradeChotSom:true (0 lượt LLM)',
    trTat.llm.length === 0 && trTat.gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '96170010'), tom(trTat));

  const trBat = await run(R1_VAN('8481'), { hang: COC_TRAI_TB, oz: [], env: { HS_SO_TAY: 'full', HS_CHOT_SOM_CO_KIEM: 'on' } });
  const gTr = trBat.gates.find((g) => g.earlyExitTradeChotSom === false && g.lyDo === 'TIN_HIEU_TRAI_NHOM');
  check('TRADE, BẬT: TB-TCHQ trái nhóm 8481 → CHẶN chốt sớm từ điển, chạy đường AI bình thường',
    trBat.llm.length >= 1 && !trBat.gates.some((g) => g.earlyExitTradeChotSom === true) && Boolean(gTr) && gTr.chanChotSom.includes('tb-tchq') && gTr.nhomTrai.includes('8481'), tom(trBat));
}

console.log(`\n${fail ? `${fail} failed | ` : ''}${pass} passed`);
if (fail) process.exit(1);
console.log('=== ALL TESTS PASSED ===');
