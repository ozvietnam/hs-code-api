// #2517 trên động cơ hai vòng THẬT (lib/engine-loop.js, AI giả): thông số đối tượng của bên gọi (thongSoKhach) phải tới
// cổng chốt dòng 8 số ⇒ không hỏi lại khách "Công suất (định mức)…" khi khách đã gửi 15 kW. Không mạng, không ghi data/.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_SO_TAY = 'full'; // như máy thật (Dockerfile)
process.env.HS_SO_TAY_DONG = 'on'; // nhánh #195 chốt/hỏi dòng 8 số theo điều kiện số sổ tay
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
delete process.env.HS_THONG_SO_VAO_HO_SO;
const llmTier = require('../lib/llm-tier');
let script = []; let calls = [];
llmTier.callLLMJson = async (system, user) => {
  calls.push({ round: system.startsWith('VÒNG 1') ? 1 : 2, user });
  const next = script.shift();
  return { json: typeof next === 'function' ? next(user) : next, provider: 'stub', model: 'stub' };
};
console.error = () => {}; console.warn = () => {};
const { classify } = require('../lib/classify');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`); } };

const TEN = 'Động cơ điện 3 pha không đồng bộ rotor lồng sóc';
const R1 = { product: { nameVi: 'động cơ điện xoay chiều ba pha', purpose: 'truyền động', mechanism: 'điện', material: 'thép', evidence: {} }, hypotheses: [{ chapter: '85', heading4: '8501', subheading6: '850152', why: 'động cơ xoay chiều đa pha', confidence: 75 }], verify: { searchVi: ['động cơ điện ba pha'], notesChapters: ['85'], codes8: ['85015229'], micQuery: null, unknowns: [] } };
const R2 = { decision: 'HOI', hs: '850152', confidence: 60, reason: 'động cơ xoay chiều đa pha', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'động cơ 3 pha', evidence: 'Động cơ điện 3 pha' }], conditions: [], alternatives: [], questions: [] };
const run = async (attrs) => { script = [R1, R2, R2, R2]; calls = []; return classify(attrs, {}); };
const hoiCongSuat = (r) => (r.missing || []).some((q) => /công suất/i.test(q)) || (r.missingFacts || []).some((m) => /congSuat|công suất/i.test(JSON.stringify(m)));

const rMain = await run({ tenHang: TEN, congSuat: '15 kW', dienAp: '380V', tanSo: '50Hz' }); // như main: khoá rời, không có thongSoKhach
const rMoi = await run({ tenHang: TEN, congSuat: '15 kW', dienAp: '380V', tanSo: '50Hz', thongSoKhach: 'Công suất: 15 kW; Điện áp: 380V; Tần số: 50Hz' });
check('đối chứng (như main): khoá rời congSuat ⇒ máy hỏi lại công suất', hoiCongSuat(rMain), { missing: rMain.missing, chot: rMain.soTay?.chotDong });
check('#2517: có thongSoKhach ⇒ KHÔNG hỏi lại công suất', !hoiCongSuat(rMoi), { missing: rMoi.missing, chot: rMoi.soTay?.chotDong });
check('#2517 (L1): cờ TẮT ⇒ prompt vòng 1 không có thongSoKhach', calls.length && !calls[0].user.includes('Công suất: 15 kW'));


if (process.env.DEBUG2517) console.log(JSON.stringify({s:rMain.status,hs:rMain.results?.[0]?.hs,chot:rMain.soTay?.chotDong,nx:rMain.nextAction,mode:rMain.soTay?.mode, calls: calls.length}).slice(0,900));
// evidence (câu trả lời khách ERP gói trong thongSo.evidence) tới productText của cổng tất định và (cờ bật) prompt vòng 1.
{
  const EVI = 'Khách trả lời: công suất 15 kW';
  const rEv = await run({ tenHang: TEN, thongSoKhach: EVI });
  check('evidence: câu trả lời khách tới cổng chốt dòng ⇒ không hỏi lại công suất', !hoiCongSuat(rEv), rEv.missing);
}

// #2695 qua cửa /api/classify (động cơ hai vòng): vòng 1 rút tên còn "Động cơ điện một chiều 24V" — phản hồi giữ "2.2w".
process.env.HS_API_TOKEN = 'test-2517-loop';
process.env.HS_ACCESS_LOG = '0';
const handler = require('../api/classify.js');
const R1_DC = { ...R1, product: { ...R1.product, nameVi: 'Động cơ điện một chiều 24V' }, hypotheses: [{ chapter: '85', heading4: '8501', subheading6: '850110', why: 'x', confidence: 60 }] };
script = [R1_DC, { ...R2, hs: '850110' }, { ...R2, hs: '850110' }];
const goiDC = async () => {
  script = [R1_DC, { ...R2, hs: '850110' }, { ...R2, hs: '850110' }];
  const r = { _j: null, setHeader() {}, getHeader() {}, status() { return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-loop' }, body: { tenHang: 'phân loại hs code động cơ điện 1 chiều 24 v, 2.2w' } }, r);
  return r._j?.queryUnderstanding;
};
const qu0 = await goiDC(); // cờ TẮT
process.env.HS_THONG_SO_VAO_HO_SO = 'on';
const qu = await goiDC(); // cờ BẬT
delete process.env.HS_THONG_SO_VAO_HO_SO;
check('#2695 (L1): cờ TẮT ⇒ searchTextVi không nối thêm cụm (như main)', !/2\.2w/i.test(qu0?.searchTextVi || ''), qu0);
// L1: cờ BẬT ⇒ thông số khách (thongSo đối tượng qua cửa API) vào prompt vòng 1 của động cơ hai vòng
process.env.HS_THONG_SO_VAO_HO_SO = 'on';
script = [R1, R2, R2]; calls = [];
await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-loop' }, body: { tenHang: TEN, attributes: { congSuat: '15 kW', dienAp: '380V' } } }, { setHeader() {}, getHeader() {}, status() { return this; }, json() { return this; }, end() { return this; } });
check('#2517 (L1): cờ BẬT ⇒ prompt vòng 1 có thông số khách', calls.length && calls[0].user.includes('Công suất: 15 kW'), calls[0]?.user?.slice(0, 300));
delete process.env.HS_THONG_SO_VAO_HO_SO;
script = [R1, R2, R2]; calls = [];
await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: 'Bearer test-2517-loop' }, body: { tenHang: TEN, attributes: { congSuat: '15 kW', dienAp: '380V' } } }, { setHeader() {}, getHeader() {}, status() { return this; }, json() { return this; }, end() { return this; } });
check('#2517 (L1): cờ TẮT ⇒ prompt vòng 1 qua cửa API không có thông số khách (như main)', calls.length && !calls[0].user.includes('15 kW'));
check('#2695: cờ BẬT ⇒ phản hồi /api/classify — searchTextVi giữ cụm "2.2w" khách đã ghi', /2\.2w/i.test(qu?.searchTextVi || ''), qu);
check('#2695: productFactsVi.tenHangVi (chữ của vòng 1) giữ nguyên', qu?.productFactsVi?.tenHangVi === 'Động cơ điện một chiều 24V', qu?.productFactsVi);

// #3067 mục 2: dossier.verify.codes8 phải lọc theo biểu thuế VN (taxData), bỏ mã ngoài biểu VN (84742010/84742090), mã 4 số, trùng lặp
{
  const verifyGoc = {
    searchVi: ['trạm nghiền đá di động'],
    notesChapters: ['84'],
    codes8: ['84742010', '84742090', '84742011', '84742021', '84742011', '8474', 'abc'],
    micQuery: null,
    unknowns: ['nguồn cấp điện'],
  };
  const r1TramNghien = {
    product: {
      nameVi: 'trạm nghiền đá di động lắp trên rơ moóc bánh lốp',
      purpose: 'nghiền đá khai thác khoáng sản',
      mechanism: 'hoạt động bằng điện',
      material: 'thép',
      form: 'hoàn chỉnh',
      evidence: {},
    },
    hypotheses: [{ chapter: '84', heading4: '8474', subheading6: '847420', why: 'máy nghiền đá', confidence: 85 }],
    verify: verifyGoc,
  };
  const r2TramNghien = {
    decision: 'CHOT',
    hs: '84742011',
    confidence: 85,
    reason: 'Trạm nghiền đá hoạt động bằng điện, dùng cho đá',
    gir: 'GIR 1',
    basis: [{ stream: 'SAN_PHAM', claim: 'máy nghiền đá', evidence: 'trạm nghiền đá di động' }],
    conditions: [],
    alternatives: [],
    questions: [],
  };
  script = [r1TramNghien, r2TramNghien, r2TramNghien];
  calls = [];
  const res3067 = await classify({
    tenHang: 'Trạm nghiền đá di động lắp trên rơ moóc bánh lốp, hoạt động bằng điện, không tự hành',
    chatLieu: 'thép',
  }, {});
  const outCodes8 = res3067?.dossier?.verify?.codes8;
  check(
    '#3067 mục 2: dossier.verify.codes8 chỉ còn đúng ["84742011","84742021"] (bỏ 84742010/84742090, 4 số, trùng lặp)',
    Array.isArray(outCodes8) && outCodes8.length === 2 && outCodes8[0] === '84742011' && outCodes8[1] === '84742021',
    res3067?.dossier?.verify,
  );
  check(
    '#3067 mục 2: giữ nguyên các trường khác của dossier.verify và không mutate r1.verify gốc',
    JSON.stringify(res3067?.dossier?.verify?.searchVi) === JSON.stringify(['trạm nghiền đá di động'])
      && JSON.stringify(res3067?.dossier?.verify?.notesChapters) === JSON.stringify(['84'])
      && res3067?.dossier?.verify?.micQuery === null
      && JSON.stringify(res3067?.dossier?.verify?.unknowns) === JSON.stringify(['nguồn cấp điện'])
      && verifyGoc.codes8.length === 7,
    { out: res3067?.dossier?.verify, gocLen: verifyGoc.codes8.length },
  );
  check(
    '#3067 tích hợp mục 2+4 trên engine-loop: trạm nghiền đá bánh lốp 84742011 có 0 phương án THEO_VAT_LIEU (không lộ 73269099)',
    !(res3067?.dossier?.declarationOptions || []).some((x) => x.kind === 'THEO_VAT_LIEU' || x.hs === '73269099'),
    res3067?.dossier?.declarationOptions,
  );

  // Lỗi #3: R1 trả verify.codes8 là chuỗi không phải mảng ('84742090') → không ném TypeError và dossier.verify.codes8 chuẩn hóa thành []
  const verifyChuoiGoc = {
    searchVi: ['trạm nghiền đá di động'],
    notesChapters: ['84'],
    codes8: '84742090',
    micQuery: null,
    unknowns: [],
  };
  script = [
    { ...r1TramNghien, verify: verifyChuoiGoc },
    { ...r2TramNghien, decision: 'HOI', hs: '847420' },
    { ...r2TramNghien, decision: 'HOI', hs: '847420' },
  ];
  calls = [];
  const resChuoi = await classify({
    tenHang: 'Trạm nghiền đá di động lắp trên rơ moóc bánh lốp',
    chatLieu: 'thép',
  }, {});
  check(
    '#3067 mục 2 biên non-array: verify.codes8="84742090" không ném lỗi và chuẩn hóa về [] (không mutate bản gốc)',
    Array.isArray(resChuoi?.dossier?.verify?.codes8)
      && resChuoi.dossier.verify.codes8.length === 0
      && verifyChuoiGoc.codes8 === '84742090',
    { out: resChuoi?.dossier?.verify, goc: verifyChuoiGoc.codes8 },
  );

  // #3067 mục 3: lọc nhiễu candidates.precedentCodes (giữ 84742011/84742019/84742021 + off-heading >=85, bỏ ngoài biểu + cov<60 + off-heading <85)
  const ozMod = require('../lib/oz-precedent-search.js');
  const { locPrecedentCodes } = require('../lib/engine-loop.js');
  const savedOz = ozMod.searchOzByKeyword;
  ozMod.searchOzByKeyword = async () => ({
    items: [
      { hsCode: '84742011', tenHang: 'Trạm nghiền đá di động', ozCount: 1, matchCoverage: 65 },
      { hsCode: '84742011', tenHang: 'Máy nghiền đá hàm kẹp', ozCount: 4, matchCoverage: 92 },
      { hsCode: '84742010', tenHang: 'Mã giả ngoài biểu VN', ozCount: 5, matchCoverage: 95 },
      { hsCode: '84742019', tenHang: 'Máy nghiền đá búa', ozCount: 2, matchCoverage: 75 },
      { hsCode: '84742021', tenHang: 'Máy sàng đá rung', ozCount: 1, matchCoverage: 60 },
      { hsCode: '84099137', tenHang: 'Piston động cơ', ozCount: 6, matchCoverage: 68 },
      { hsCode: '70072990', tenHang: 'Kính an toàn nhiều lớp', ozCount: 3, matchCoverage: 65 },
      { hsCode: '70071990', tenHang: 'Kính tôi an toàn', ozCount: 4, matchCoverage: 52 },
      { hsCode: '69141000', tenHang: 'Sản phẩm bằng sứ khác', ozCount: 9, matchCoverage: 45 },
      { hsCode: '87168010', tenHang: 'Rơ moóc khác khớp rất cao', ozCount: 2, matchCoverage: 88 },
    ],
  });
  try {
    script = [r1TramNghien, r2TramNghien, r2TramNghien];
    calls = [];
    const resMuc3 = await classify({
      tenHang: 'Trạm nghiền đá di động lắp trên rơ moóc bánh lốp, hoạt động bằng điện, không tự hành',
      chatLieu: 'thép',
    }, {});
    const pc = resMuc3?.candidates?.precedentCodes || [];
    const hsList = pc.map((x) => x.hs);
    check(
      '#3067 mục 3: giữ đúng tiền lệ thật 84742011/84742019/84742021 (+ off-heading >= 85) theo thứ tự cov/ozCount',
      JSON.stringify(pc) === JSON.stringify([
        { hs: '84742011', ozCount: 4 },
        { hs: '87168010', ozCount: 2 },
        { hs: '84742019', ozCount: 2 },
        { hs: '84742021', ozCount: 1 },
      ]),
      pc,
    );
    check(
      '#3067 mục 3: loại sạch nhiễu 84099137, 70072990, 70071990, 69141000 và mã ngoài biểu 84742010',
      ['84742010', '84099137', '70072990', '70071990', '69141000'].every((bad) => !hsList.includes(bad)),
      hsList,
    );
    check(
      '#3067 mục 3: giữ nguyên shape {hs, ozCount} và không đổi số lượt LLM (1 lượt earlyExitHoi như đối chứng)',
      pc.every((x) => Object.keys(x).join(',') === 'hs,ozCount') && calls.length === 1,
      { keys: pc.map((x) => Object.keys(x)), calls: calls.length },
    );
    // Kiểm tra thêm đường đủ 2 vòng LLM (unknowns rỗng): vẫn 2 lượt LLM và locPrecedentCodes lọc sạch nhiễu
    script = [{ ...r1TramNghien, verify: { ...verifyGoc, unknowns: [] } }, r2TramNghien, r2TramNghien];
    calls = [];
    const resMuc3V2 = await classify({
      tenHang: 'Trạm nghiền đá di động lắp trên rơ moóc bánh lốp, hoạt động bằng điện, không tự hành',
      chatLieu: 'thép',
    }, {});
    check(
      '#3067 mục 3 (đường 2 vòng): 2 lượt LLM không đổi và precedentCodes sạch nhiễu',
      calls.length === 2
        && JSON.stringify(resMuc3V2?.candidates?.precedentCodes) === JSON.stringify([
          { hs: '84742011', ozCount: 4 },
          { hs: '87168010', ozCount: 2 },
          { hs: '84742019', ozCount: 2 },
          { hs: '84742021', ozCount: 1 },
        ]),
      { calls: calls.length, pc: resMuc3V2?.candidates?.precedentCodes },
    );
    const filteredAvoid = locPrecedentCodes(
      [{ hs: '87168010', oz: 2, cov: 95 }, { hs: '84742011', oz: 3, cov: 80 }],
      { headings: ['8474'], avoidPrefixes: ['8716'] },
    );
    check(
      '#3067 mục 3 ca ngược: locPrecedentCodes tôn trọng avoidPrefixes từ điển cấm',
      filteredAvoid.length === 1 && filteredAvoid[0].hs === '84742011',
      filteredAvoid,
    );
  } finally {
    ozMod.searchOzByKeyword = savedOz;
  }
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
