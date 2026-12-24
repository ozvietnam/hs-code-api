#!/usr/bin/env node
/**
 * OZV-1266: /api/classify phải đọc cùng từ điển trade-synonyms như /api/suggest.
 * Ca khách: «giác hút chân không smc zp-905…» — suggest đã 40169999 (#1371),
 * classify loop vẫn NEED_FACTS / 841490 vì gather không nạp trade + không loại avoid.
 */
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { gather, classifyLoop } = require('../lib/engine-loop.js');
const { getCandidates } = require('../lib/retrieve-candidates.js');
const llmTier = require('../lib/llm-tier.js');

let pass = 0;
let fail = 0;
const check = (n, c, x = '') => {
  if (c) {
    pass += 1;
    console.log(`PASS ${n}`);
  } else {
    fail += 1;
    console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 400)}`);
  }
};

const TEN = 'giác hút chân không smc zp-905-08eu-cjxn0333';
const R1_SAI_8414 = {
  product: {
    nameVi: 'giác hút chân không SMC ZP-905',
    purpose: 'hút linh kiện',
    mechanism: 'chân không',
    material: 'cao su',
    form: 'miếng/núm',
    evidence: {},
  },
  hypotheses: [
    {
      chapter: '84',
      heading4: '8414',
      subheading6: '841490',
      why: 'bộ phận bơm chân không',
      confidence: 70,
    },
  ],
  verify: {
    searchVi: ['giác hút chân không', 'smc zp'],
    codes8: ['84149041', '84149029'],
    micQuery: null,
    unknowns: [],
  },
};

{
  const g = await gather(R1_SAI_8414, { tenHang: TEN }, { micAllowed: false });
  check(
    'gather giác hút: có nhóm 4016 (cao su) trong headings',
    (g.headings || []).includes('4016'),
    g.headings,
  );
  check(
    'gather giác hút: KHÔNG còn nhóm bẫy 8414',
    !(g.headings || []).includes('8414'),
    g.headings,
  );
  check(
    'gather giác hút: pool/codes có 40169999',
    (g.codes8 || []).includes('40169999')
      || (g.poolCodes || []).some((p) => String(p.hs || p).startsWith('40169999')),
    { codes8: g.codes8, pool: (g.poolCodes || []).slice(0, 8) },
  );
  check(
    'gather giác hút: gói vòng 2 ghi khối TỪ ĐIỂN TÊN THƯƠNG MẠI',
    /TỪ ĐIỂN TÊN THƯƠNG MẠI/.test(g.pack || '') && /40169999/.test(g.pack || ''),
    (g.pack || '').slice(0, 600),
  );
  check(
    'gather giác hút: mã 841490* bị loại khỏi codes8',
    !(g.codes8 || []).some((c) => String(c).startsWith('841490')),
    g.codes8,
  );
}

{
  const saved = llmTier.callLLMJson;
  llmTier.callLLMJson = async () => ({ json: { headings: ['8414', '3926', '8481'] } });
  const c = await getCandidates({ tenHang: TEN }, { timeoutMs: 1000 });
  llmTier.callLLMJson = saved;
  const h4 = (c.headings || []).map((h) => h.code4 || h);
  const h4016 = (c.headings || []).find((h) => (h.code4 || h) === '4016');
  check(
    'getCandidates giác hút: có 4016 nguồn trade-synonyms',
    h4.includes('4016') && (h4016?.sources || []).includes('trade-synonyms'),
    h4016 || h4,
  );
  check('getCandidates giác hút: không còn 8414 (avoid)', !h4.includes('8414'), h4);
  check(
    'getCandidates giác hút: precedentCodes không còn 841490*',
    !(c.precedentCodes || []).some((x) => String(x.hs || '').startsWith('841490')),
    c.precedentCodes,
  );
}

{
  const saved = llmTier.callLLMJson;
  const queue = [
    R1_SAI_8414,
    {
      decision: 'HOI',
      hs: '841490',
      confidence: 55,
      reason: 'thiếu chất liệu bộ phận bơm',
      basis: [{ stream: 'SUY_LUAN', claim: '8414.90', evidence: 'hút chân không' }],
      conditions: [],
      alternatives: [{ hs: '39269099', whyNot: 'có thể nhựa' }],
      questions: [{ fact: 'chatLieu', question: 'Chất liệu?', whereToFind: 'catalogue' }],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM');
    return { json: next };
  };
  const out = await classifyLoop({ tenHang: TEN }, { mic: false, crossCheck: false, timeoutMs: 5000 });
  llmTier.callLLMJson = saved;
  const top3 = (out.results || []).map((r) => r.hs);
  check(
    'classifyLoop giác hút: top-3 có mã 4016… (không kẹt NEED_FACTS 841490)',
    top3.some((h) => String(h).startsWith('4016')) && out.status !== 'NEEDS_EXPERT',
    { status: out.status, top3 },
  );
  check(
    'classifyLoop giác hút: AI nói 841490 thì mã đầu vẫn là của AI, mã từ điển 40169999 đứng ngay sau, vẫn hỏi khách',
    top3[0] === '841490' && top3[1] === '40169999' && out.status === 'NEED_FACTS',
    { status: out.status, top3 },
  );
}

// ── OZV-1290: camera CMR12 — classify còn NEED_FACTS 6 số dù từ điển đã 85258920 ─────────
// Search/suggest đã top1 85258920 (#1381). Classify: R2 HOI dừng 852589 (cùng nhánh, KHÔNG
// biCam) hoặc cổng NHA_SAN_XUAT_KHAC_NHOM vì MIC model CMR* đồng thuận nhiễu 8544.
const TEN_CAM = 'camera truyền hình cmr12';
const R1_CAM = {
  product: {
    nameVi: 'camera truyền hình CMR12',
    nameEn: 'television camera CMR12',
    purpose: 'quan sát / truyền hình',
    mechanism: 'điện tử',
    material: null,
    form: 'hoàn chỉnh',
    model: 'CMR12',
    evidence: {},
  },
  hypotheses: [
    {
      chapter: '85',
      heading4: '8525',
      subheading6: '852589',
      why: 'camera truyền hình',
      confidence: 75,
    },
  ],
  verify: {
    searchVi: ['camera truyền hình', 'cmr12'],
    codes8: ['85258920'],
    micQuery: 'television camera CMR12',
    unknowns: [],
  },
};

{
  const saved = llmTier.callLLMJson;
  const queue = [
    R1_CAM,
    {
      decision: 'HOI',
      hs: '852589',
      confidence: 60,
      reason: 'cần xác nhận nhà sản xuất / loại camera',
      basis: [{ stream: 'SAN_PHAM', claim: 'camera truyền hình', evidence: 'camera truyền hình' }],
      conditions: [],
      alternatives: [],
      questions: [{
        fact: 'nhaSanXuat',
        question: 'Nhà sản xuất hoặc thương hiệu trên tem là gì?',
        whereToFind: 'tem nhãn / catalogue',
      }],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM camera HOI');
    return { json: next };
  };
  const out = await classifyLoop({ tenHang: TEN_CAM, model: 'CMR12' }, { mic: false, crossCheck: false, timeoutMs: 5000 });
  llmTier.callLLMJson = saved;
  check(
    'OZV-1290 camera HOI 852589: đôn 85258920 (không NEED_FACTS vì hỏi NSX)',
    out.results?.[0]?.hs === '85258920' && out.status !== 'NEED_FACTS',
    { status: out.status, top: out.results?.[0]?.hs, next: out.nextAction },
  );
  check(
    'OZV-1290 camera HOI: câu hỏi nextAction không còn bắt nhà sản xuất',
    !(out.nextAction?.questions || []).some((q) => /nhà sản xuất|NSX|manufacturer/i.test(q.questionVi || '')),
    out.nextAction,
  );
}

{
  // MIC nhiễu 8544 (cùng chương 85) trong khi AI đã CHOT 85258920 — cổng NSX không được chặn.
  const micMod = require('../lib/mic-lookup.js');
  const savedMic = micMod.micLookup;
  const savedLlm = llmTier.callLLMJson;
  const PG = (shop, hsCode, name) => ({
    shop,
    url: `https://${shop}.en.made-in-china.com/product/x/y.html`,
    name,
    hsCode,
    props: {},
  });
  micMod.micLookup = async () => ({
    query: 'CMR12',
    searched: true,
    pages: [
      PG('s1', '8544422900', 'CMR cable'),
      PG('s2', '8544492900', 'CMR wire'),
      PG('s3', '8544421900', 'CMR12 cable'),
    ],
    consensus: null,
  });
  process.env.MIC_OFF = '';
  const queue = [
    R1_CAM,
    {
      decision: 'CHOT',
      hs: '85258920',
      confidence: 82,
      reason: 'camera truyền hình — dòng 8525.89.20',
      basis: [{ stream: 'SAN_PHAM', claim: 'camera truyền hình', evidence: 'camera truyền hình' }],
      conditions: [],
      alternatives: [],
      questions: [],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM camera MIC');
    return { json: next };
  };
  const out = await classifyLoop(
    { tenHang: TEN_CAM, model: 'CMR12' },
    { mic: true, crossCheck: false, timeoutMs: 8000 },
  );
  llmTier.callLLMJson = savedLlm;
  micMod.micLookup = savedMic;
  const gates = (out.engine?.gates || []).flatMap((g) => g.blocks || []);
  check(
    'OZV-1290 camera + MIC 8544: không cổng NHA_SAN_XUAT_KHAC_NHOM',
    !gates.includes('NHA_SAN_XUAT_KHAC_NHOM'),
    { gates, engineGates: out.engine?.gates },
  );
  check(
    'OZV-1290 camera + MIC 8544: chốt 85258920, không NEED_FACTS/NEEDS_EXPERT vì NSX',
    out.results?.[0]?.hs === '85258920'
      && out.status !== 'NEED_FACTS'
      && !(out.status === 'NEEDS_EXPERT' && /NHA_SAN_XUAT|nhà sản xuất|made-in-china/i.test(JSON.stringify(out.nextAction || {}))),
    { status: out.status, top: out.results?.[0]?.hs, next: out.nextAction },
  );
}

// ── OZV-1322: camera CMR12 — earlyExit lệch 852581 (tốc độ cao) hoặc dừng 852589 6 số ──
// Đo prod 17/11: lượt 2 earlyExitHoi hs=852581 → ra 85258120 (sai nhánh); lượt khác NEED_FACTS 6 số.
{
  const R1_CAM_852581 = {
    ...R1_CAM,
    hypotheses: [
      {
        chapter: '85',
        heading4: '8525',
        subheading6: '852581',
        why: 'camera truyền hình chuyên dụng tốc độ cao',
        confidence: 90,
      },
    ],
    verify: {
      ...R1_CAM.verify,
      unknowns: ['Thông số kỹ thuật chi tiết của camera', 'Độ phân giải và khả năng quay'],
    },
  };
  const saved = llmTier.callLLMJson;
  llmTier.callLLMJson = async () => ({ json: R1_CAM_852581 });
  const out = await classifyLoop({ tenHang: TEN_CAM, model: 'CMR12' }, { mic: false, crossCheck: false, timeoutMs: 8000 });
  llmTier.callLLMJson = saved;
  check(
    'OZV-1322 camera earlyExit 852581: đôn 85258920 (không kẹt 852581*)',
    out.results?.[0]?.hs === '85258920' && out.status !== 'NEED_FACTS',
    { status: out.status, top: out.results?.[0]?.hs, gates: out.engine?.gates?.slice(-3) },
  );
  check(
    'OZV-1322 camera earlyExit 852581: top không còn 852581*',
    !(out.results || []).some((r) => String(r.hs || '').startsWith('852581')),
    (out.results || []).map((r) => r.hs),
  );
}

{
  const R1_CAM_852589_UNK = {
    ...R1_CAM,
    verify: {
      ...R1_CAM.verify,
      unknowns: ['Thông số kỹ thuật chi tiết của camera', 'Nhà sản xuất trên tem'],
    },
  };
  const saved = llmTier.callLLMJson;
  llmTier.callLLMJson = async () => ({ json: R1_CAM_852589_UNK });
  const out = await classifyLoop({ tenHang: TEN_CAM, model: 'CMR12' }, { mic: false, crossCheck: false, timeoutMs: 8000 });
  llmTier.callLLMJson = saved;
  check(
    'OZV-1322 camera earlyExit 852589+unknowns: đôn 85258920 (hết dừng 6 số)',
    out.results?.[0]?.hs === '85258920'
      && out.status !== 'NEED_FACTS'
      && String(out.results?.[0]?.hs || '').length === 8,
    { status: out.status, top: out.results?.[0]?.hs, next: out.nextAction, gates: out.engine?.gates?.slice(-3) },
  );
}

// ── OZV-1300: Zonye AR2000 — classify lệch 842199 (phụ tùng lọc) + NEED_FACTS hỏi lọc ──
// Prod 17/11: /api/classify «bộ lọc khí zonye ar2000» → NEED_FACTS hs=842199 (6 số).
// Avoid cũ chỉ 842139/842132/… → 842199 không biCam → không đôn 84812090.
const TEN_AR = 'bộ lọc khí zonye ar2000';
const R1_AR_SAI_8421 = {
  product: {
    nameVi: 'bộ lọc khí Zonye AR2000',
    purpose: 'lọc khí',
    mechanism: null,
    material: null,
    form: 'thiết bị',
    model: 'AR2000',
    evidence: {},
  },
  hypotheses: [
    {
      chapter: '84',
      heading4: '8421',
      subheading6: '842199',
      why: 'phụ tùng máy lọc',
      confidence: 65,
    },
  ],
  verify: {
    searchVi: ['bộ lọc khí', 'zonye ar2000'],
    codes8: ['84219900', '84213990'],
    micQuery: null,
    unknowns: [],
  },
};

{
  const saved = llmTier.callLLMJson;
  const queue = [
    R1_AR_SAI_8421,
    {
      decision: 'HOI',
      hs: '842199',
      confidence: 60,
      reason: 'Hồ sơ thiếu dữ kiện quyết định mã: Hàng là bộ lọc thay thế hay thiết bị lọc hoàn chỉnh',
      basis: [{ stream: 'SUY_LUAN', claim: '8421.99', evidence: 'bộ lọc khí' }],
      conditions: [],
      alternatives: [{ hs: '84213990', whyNot: 'có thể thiết bị lọc hoàn chỉnh' }],
      questions: [
        { fact: 'boLoc', question: 'Hàng là bộ lọc thay thế hay thiết bị lọc hoàn chỉnh', whereToFind: 'catalogue' },
        { fact: 'congDung', question: 'Hàng dùng cho đội bảo hộ, máy thở hay thiết bị công nghiệp', whereToFind: 'catalogue' },
      ],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM AR2000');
    return { json: next };
  };
  const out = await classifyLoop({ tenHang: TEN_AR, model: 'AR2000' }, { mic: false, crossCheck: false, timeoutMs: 5000 });
  llmTier.callLLMJson = saved;
  const top3 = (out.results || []).map((r) => r.hs);
  check(
    'OZV-1300 AR2000: giữ câu hỏi và mã AI 842199, mã từ điển 84812011 đứng ngay sau',
    out.status === 'NEED_FACTS' && top3[0] === '842199' && top3[1] === '84812011',
    { status: out.status, top3, next: out.nextAction },
  );
}

// ── OZV-1307: R2 CHOT 84812090, từ điển chỉ 84812011 (thân sắt, thép: điều khách chưa nói) → giữ mã AI, mã từ điển làm mã thay thế ──
// Prod GĐ 08:00 17/11 (sau #1391 search ĐẠT): classify REVIEW · top 84812090.
{
  const saved = llmTier.callLLMJson;
  const queue = [
    {
      product: {
        nameVi: 'bộ lọc khí Zonye AR2000-02',
        purpose: 'điều áp khí nén',
        mechanism: null,
        material: null,
        form: 'thiết bị',
        model: 'AR2000-02',
        evidence: {},
      },
      hypotheses: [
        {
          chapter: '84',
          heading4: '8481',
          subheading6: '848120',
          why: 'van truyền động khí nén',
          confidence: 80,
        },
      ],
      verify: {
        searchVi: ['bộ lọc khí', 'zonye ar2000'],
        codes8: ['84812090', '84812011', '63079069'],
        micQuery: null,
        unknowns: [],
      },
    },
    {
      decision: 'CHOT',
      hs: '84812090',
      confidence: 72,
      reason: 'Van khí nén loại khác — chưa nêu chất liệu thân',
      basis: [{ stream: 'SUY_LUAN', claim: '8481.20.90', evidence: 'AR2000 điều áp' }],
      conditions: [],
      alternatives: [
        { hs: '84812011', whyNot: 'cần xác nhận thân sắt/thép' },
        { hs: '63079069', whyNot: 'không phải hàng dệt' },
      ],
      questions: [],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM AR2000 residual');
    return { json: next };
  };
  const out = await classifyLoop(
    { tenHang: 'bộ lọc khí zonye ar2000-02', model: 'AR2000-02' },
    { mic: false, crossCheck: false, timeoutMs: 5000 },
  );
  llmTier.callLLMJson = saved;
  const top3 = (out.results || []).map((r) => r.hs);
  check(
    'OZV-1307 AR2000: R2 CHOT 84812090 → giữ 84812090, 84812011 đứng ngay sau',
    out.status !== 'NEED_FACTS' && top3[0] === '84812090' && top3[1] === '84812011',
    { status: out.status, top3, next: out.nextAction },
  );
}

// ── OZV-1313: R2 HOI 848110 (van giảm áp), từ điển chỉ 84812011 → giữ câu hỏi, mã từ điển làm mã thay thế ──
// Prod GĐ 08:41 VN (sau #1394): classify NEED_FACTS · kết quả 848110 · gemini-free.
// Series AR = van truyền động khí nén 8481.20, không phải pressure-reducing 8481.10.
{
  const saved = llmTier.callLLMJson;
  const queue = [
    {
      product: {
        nameVi: 'bộ lọc khí Zonye AR2000-02',
        purpose: 'điều áp khí nén',
        mechanism: null,
        material: null,
        form: 'thiết bị',
        model: 'AR2000-02',
        evidence: {},
      },
      hypotheses: [
        {
          chapter: '84',
          heading4: '8481',
          subheading6: '848110',
          why: 'van giảm áp',
          confidence: 70,
        },
      ],
      verify: {
        searchVi: ['bộ lọc khí', 'zonye ar2000'],
        codes8: ['84811011', '84812011', '84811099'],
        micQuery: null,
        unknowns: [],
      },
    },
    {
      decision: 'HOI',
      hs: '848110',
      confidence: 62,
      reason: 'Hồ sơ thiếu dữ kiện quyết định mã: van giảm áp loại nào / chất liệu thân',
      basis: [{ stream: 'SUY_LUAN', claim: '8481.10', evidence: 'điều áp' }],
      conditions: [],
      alternatives: [
        { hs: '84812011', whyNot: 'có thể van truyền động khí nén' },
        { hs: '84811011', whyNot: 'cần xác nhận van giảm áp thân sắt/thép' },
      ],
      questions: [
        {
          fact: 'loaiVan',
          question: 'Đây là van giảm áp (pressure reducing) hay van/điều áp trên mạch truyền động khí nén?',
          whereToFind: 'catalogue',
        },
      ],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM AR2000 848110');
    return { json: next };
  };
  const out = await classifyLoop(
    { tenHang: 'bộ lọc khí zonye ar2000-02', model: 'AR2000-02' },
    { mic: false, crossCheck: false, timeoutMs: 5000 },
  );
  llmTier.callLLMJson = saved;
  const top3 = (out.results || []).map((r) => r.hs);
  check(
    'OZV-1313 AR2000: R2 HOI 848110 → vẫn hỏi khách, 84812011 đứng ngay sau, không còn 84811011',
    out.status === 'NEED_FACTS' && top3[0] === '848110' && top3[1] === '84812011' && !top3.includes('84811011'),
    { status: out.status, top3, next: out.nextAction },
  );
}

// ── OZV-1320: R2 HOI 848120 vì chưa biết chất liệu thân van → vẫn hỏi khách; từ điển không tự chọn dòng 8 số "bằng sắt hoặc thép" ──
{
  const saved = llmTier.callLLMJson;
  const queue = [
    {
      product: {
        nameVi: 'bộ lọc khí Zonye AR2000-02',
        purpose: 'điều áp khí nén',
        mechanism: null,
        material: null,
        form: 'hoàn chỉnh',
        brand: 'Zonye',
        model: 'AR2000-02',
        evidence: {},
      },
      hypotheses: [
        {
          chapter: '84',
          heading4: '8481',
          subheading6: '848120',
          why: 'van truyền động khí nén',
          confidence: 78,
        },
      ],
      verify: {
        searchVi: ['bộ lọc khí', 'zonye ar2000'],
        codes8: ['84812011', '84812090'],
        micQuery: null,
        unknowns: [
          'Chất liệu vỏ chính',
          'Có tích hợp van điều áp (regulator) hay chỉ lọc khí đơn thuần',
        ],
      },
    },
    {
      decision: 'HOI',
      hs: '848120',
      confidence: 58,
      reason: 'Hồ sơ thiếu dữ kiện: chất liệu thân / có regulator hay không',
      basis: [{ stream: 'SUY_LUAN', claim: '8481.20', evidence: 'AR2000' }],
      conditions: [],
      alternatives: [
        { hs: '84812011', whyNot: 'cần xác nhận thân sắt/thép' },
        { hs: '84819000', whyNot: 'không phải phụ tùng' },
      ],
      questions: [
        {
          fact: 'chatLieuVo',
          question: 'Chất liệu vỏ chính là gì?',
          whereToFind: 'catalogue',
        },
      ],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM OZV-1320 HOI+unknowns');
    return { json: next };
  };
  // gon=off: bỏ earlyExit để buộc đi GIR HOI (đúng lỗ prod lần 3 — đã leo GIR).
  const savedGon = process.env.HS_GON_DAU_RA;
  process.env.HS_GON_DAU_RA = 'off';
  let out;
  try {
    out = await classifyLoop(
      { tenHang: 'bộ lọc khí zonye ar2000 -02', model: 'AR2000-02' },
      { mic: false, crossCheck: false, timeoutMs: 5000 },
    );
  } finally {
    if (savedGon === undefined) delete process.env.HS_GON_DAU_RA;
    else process.env.HS_GON_DAU_RA = savedGon;
    llmTier.callLLMJson = saved;
  }
  const top3 = (out.results || []).map((r) => r.hs);
  const gates = out.engine?.gates || [];
  check(
    'OZV-1320 HOI 848120 + unknowns: vẫn hỏi chất liệu, không tự chốt 84812011',
    out.status === 'NEED_FACTS' && top3[0] === '848120' && /Chất liệu/.test(JSON.stringify(out.nextAction?.questions || [])),
    { status: out.status, top3, next: out.nextAction, gates: gates.slice(-3) },
  );
  check(
    'OZV-1320 HOI+unknowns: không earlyExitHoi (đã leo GIR)',
    !gates.some((g) => g.earlyExitHoi === true),
    gates.slice(-3),
  );
}

// ── OZV-1330: máy phun socola 5 tầng — earlyExit/HOI lệch 84807990 → đôn 84382010 ──
// Prod đo thẻ: NEED_FACTS hs=84807990 (chữ «phun» → khuôn 8480); lần đo sau REVIEW 84388091.
{
  const TEN_SOCOLA = 'máy phun socola 5 tầng';
  const R1_SOCOLA_8480 = {
    product: {
      nameVi: 'máy phun socola 5 tầng',
      purpose: 'phun/phủ socola trưng bày',
      mechanism: null,
      material: null,
      form: 'thiết bị hoàn chỉnh',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '84',
        heading4: '8480',
        subheading6: '848079',
        why: 'khuôn loại khác cho cao su/plastic (chữ phun)',
        confidence: 58,
      },
    ],
    verify: {
      searchVi: ['máy phun socola', '5 tầng'],
      codes8: ['84807990', '84807190', '84382010'],
      micQuery: null,
      unknowns: [
        'Khuôn dùng cho cao su hay plastic',
        'Khuôn loại phun/nén hay loại khác',
        'Máy nguyên chiếc hay chỉ khuôn',
      ],
    },
  };

  {
    const g = await gather(R1_SOCOLA_8480, { tenHang: TEN_SOCOLA }, { micAllowed: false });
    check(
      'OZV-1330 gather socola: có nhóm 8438, không còn 8480 (avoid)',
      (g.headings || []).includes('8438') && !(g.headings || []).includes('8480'),
      g.headings,
    );
    check(
      'OZV-1330 gather socola: codes8 có 84382010, không còn 8480*',
      (g.codes8 || []).includes('84382010')
        && !(g.codes8 || []).some((c) => String(c).startsWith('8480')),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    const queue = [
      R1_SOCOLA_8480,
      {
        decision: 'HOI',
        hs: '84807990',
        confidence: 50,
        reason: 'Hồ sơ thiếu dữ kiện quyết định mã: khuôn phun hay máy phủ socola',
        basis: [{ stream: 'SUY_LUAN', claim: '8480.79', evidence: 'phun' }],
        conditions: [],
        alternatives: [
          { hs: '84807190', whyNot: 'có thể khuôn phun' },
          { hs: '84382010', whyNot: 'có thể máy chế biến socola' },
        ],
        questions: [
          {
            fact: 'loai',
            question: 'Khuôn hay máy nguyên chiếc',
            whereToFind: 'catalogue',
          },
        ],
      },
    ];
    llmTier.callLLMJson = async () => {
      const next = queue.shift();
      if (!next) throw new Error('hết stub LLM socola 8480');
      return { json: next };
    };
    const savedGon = process.env.HS_GON_DAU_RA;
    process.env.HS_GON_DAU_RA = 'off';
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_SOCOLA }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      if (savedGon === undefined) delete process.env.HS_GON_DAU_RA;
      else process.env.HS_GON_DAU_RA = savedGon;
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1330 socola HOI 84807990: đôn 84382010 (không NEED_FACTS)',
      out.status !== 'NEED_FACTS' && top3[0] === '84382010',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1330 socola: top3 không còn 8480*',
      top3.every((h) => !String(h).startsWith('8480')),
      top3,
    );
    check(
      'OZV-1330 socola: chốt sớm 84382010 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '84382010'),
      gates.slice(-4),
    );
  }

  // REVIEW lệch 84388091 (máy thực phẩm loại khác) → avoid 843880 đôn 84382010
  {
    const saved = llmTier.callLLMJson;
    const queue = [
      {
        ...R1_SOCOLA_8480,
        hypotheses: [
          {
            chapter: '84',
            heading4: '8438',
            subheading6: '843880',
            why: 'máy chế biến thực phẩm loại khác',
            confidence: 60,
          },
        ],
        verify: {
          searchVi: ['máy phun socola', '5 tầng'],
          codes8: ['84388091', '84389029', '84382010'],
          micQuery: null,
          unknowns: [],
        },
      },
      {
        decision: 'DE_XUAT',
        hs: '84388091',
        confidence: 70,
        reason: 'máy chế biến thực phẩm hoạt động bằng điện',
        basis: [{ stream: 'SUY_LUAN', claim: '8438.80', evidence: 'máy' }],
        conditions: [],
        alternatives: [
          { hs: '84389029', whyNot: 'phụ tùng' },
          { hs: '84382010', whyNot: 'có thể máy socola' },
        ],
        questions: [],
      },
    ];
    llmTier.callLLMJson = async () => {
      const next = queue.shift();
      if (!next) throw new Error('hết stub LLM socola 843880');
      return { json: next };
    };
    const savedGon = process.env.HS_GON_DAU_RA;
    process.env.HS_GON_DAU_RA = 'off';
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_SOCOLA }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      if (savedGon === undefined) delete process.env.HS_GON_DAU_RA;
      else process.env.HS_GON_DAU_RA = savedGon;
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    check(
      'OZV-1330 socola DE_XUAT 84388091: đôn 84382010 (không kẹt loại khác)',
      out.status !== 'NEED_FACTS' && top3[0] === '84382010',
      { status: out.status, top3, gates: (out.engine?.gates || []).slice(-4) },
    );
    check(
      'OZV-1330 socola: top3 không còn 843880*',
      top3.every((h) => !String(h).startsWith('843880')),
      top3,
    );
  }
}

// ── OZV-1324: máy phun socola 5 tầng — earlyExit/HOI lệch 841990 → đôn 84382010 ──
// Prod 17/11 ×3: 2/3 REVIEW+promote 84382010; 1/3 earlyExitHoi=true hs=841990 NEED_FACTS
// (8419 chưa avoid → không biCam; cungNhanhHigh bị chặn bởi daEarlyExitHoi).
{
  const TEN_SOCOLA = 'máy phun socola 5 tầng';
  const R1_SOCOLA_8419 = {
    product: {
      nameVi: 'máy phun socola 5 tầng',
      purpose: 'phun/phủ socola trưng bày',
      mechanism: null,
      material: null,
      form: 'thiết bị hoàn chỉnh',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '84',
        heading4: '8419',
        subheading6: '841990',
        why: 'phụ tùng máy gia nhiệt / nấu socola',
        confidence: 62,
      },
    ],
    verify: {
      searchVi: ['máy phun socola', '5 tầng'],
      codes8: ['84199019', '84198110', '84382010'],
      micQuery: null,
      unknowns: [
        'Máy dùng điện hay cơ-tay để vận hành',
        'Vật liệu các bộ phận tiếp xúc socola',
        'Kích thước, công suất và áp suất bơm',
        'Nhãn hiệu và model',
        'Máy có bộ điều khiển, bơm và đầu phun đi kèm không',
      ],
    },
  };

  {
    const g = await gather(R1_SOCOLA_8419, { tenHang: TEN_SOCOLA }, { micAllowed: false });
    check(
      'OZV-1324 gather socola: có nhóm 8438, không còn 8419 (avoid)',
      (g.headings || []).includes('8438') && !(g.headings || []).includes('8419'),
      g.headings,
    );
    check(
      'OZV-1324 gather socola: codes8 có 84382010, không còn 8419*',
      (g.codes8 || []).includes('84382010')
        && !(g.codes8 || []).some((c) => String(c).startsWith('8419')),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    const queue = [
      R1_SOCOLA_8419,
      {
        decision: 'HOI',
        hs: '841990',
        confidence: 55,
        reason: 'Hồ sơ thiếu dữ kiện quyết định mã: máy nấu/gia nhiệt hay máy phun phủ',
        basis: [{ stream: 'SUY_LUAN', claim: '8419.90', evidence: 'socola' }],
        conditions: [],
        alternatives: [
          { hs: '84198110', whyNot: 'có thể máy nấu đồ uống' },
          { hs: '84382010', whyNot: 'có thể máy chế biến socola' },
        ],
        questions: [
          {
            fact: 'dien',
            question: 'Máy dùng điện hay cơ-tay để vận hành',
            whereToFind: 'catalogue',
          },
        ],
      },
    ];
    llmTier.callLLMJson = async () => {
      const next = queue.shift();
      if (!next) throw new Error('hết stub LLM socola 8419');
      return { json: next };
    };
    // gon=off: buộc leo GIR HOI 841990 (đúng nhánh biCam sau khi earlyExit bị NHOM_CHUA_KIEM).
    const savedGon = process.env.HS_GON_DAU_RA;
    process.env.HS_GON_DAU_RA = 'off';
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_SOCOLA }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      if (savedGon === undefined) delete process.env.HS_GON_DAU_RA;
      else process.env.HS_GON_DAU_RA = savedGon;
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1324 socola HOI 841990: đôn 84382010 (không NEED_FACTS)',
      out.status !== 'NEED_FACTS' && top3[0] === '84382010',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1324 socola: top3 không còn 8419*',
      top3.every((h) => !String(h).startsWith('8419')),
      top3,
    );
    check(
      'OZV-1324 socola: chốt sớm 84382010 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '84382010'),
      gates.slice(-4),
    );
  }

  // earlyExitHoi (gon bật) + R1 lệch 841990: avoid 8419 → earlyExit thường bị NHOM_CHUA_KIEM,
  // leo GIR. Canary: không kẹt NEED_FACTS 841990.
  {
    const saved = llmTier.callLLMJson;
    const queue = [
      R1_SOCOLA_8419,
      {
        decision: 'HOI',
        hs: '841990',
        confidence: 50,
        reason: 'thiếu dữ kiện máy gia nhiệt',
        basis: [{ stream: 'SUY_LUAN', claim: '8419.90', evidence: 'socola' }],
        conditions: [],
        alternatives: [{ hs: '84382010', whyNot: 'máy chế biến socola' }],
        questions: [
          { fact: 'dien', question: 'Máy dùng điện hay cơ-tay', whereToFind: 'catalogue' },
        ],
      },
    ];
    llmTier.callLLMJson = async () => {
      const next = queue.shift();
      if (!next) throw new Error('hết stub LLM socola earlyExit');
      return { json: next };
    };
    const savedGon = process.env.HS_GON_DAU_RA;
    delete process.env.HS_GON_DAU_RA; // mặc định gon bật
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_SOCOLA }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      if (savedGon !== undefined) process.env.HS_GON_DAU_RA = savedGon;
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    check(
      'OZV-1324 socola earlyExit/HOI 8419: ra 84382010 8 số, không NEED_FACTS',
      out.status !== 'NEED_FACTS'
        && top3[0] === '84382010'
        && String(top3[0]).length === 8,
      { status: out.status, top3, gates: (out.engine?.gates || []).slice(-4) },
    );
  }
}

// ── OZV-1315: STT 26 strip CRC khổ hẹp — R2 lệch 72091610 → đôn 72112390 (avoid 7209) ──
{
  const TEN_26 =
    'Thép không hợp kim cán phẳng dạng cuộn cán nguội (cold rolled steel strip in coil, SPCC-4B), hàm lượng carbon dưới 0,25%, chiều dày 1 mm, chiều rộng 450 mm (dưới 600 mm), chưa phủ, mạ hoặc tráng, không gia công quá mức cán nguội';
  const R1_SAI_7209 = {
    product: {
      nameVi: 'thép cán nguội dạng cuộn SPCC-4B',
      purpose: 'cán phẳng',
      mechanism: 'cán nguội',
      material: 'thép không hợp kim',
      form: 'cuộn / dải',
      evidence: { widthMm: 450, thicknessMm: 1 },
    },
    hypotheses: [
      {
        chapter: '72',
        heading4: '7209',
        subheading6: '720916',
        why: 'cán nguội dạng cuộn',
        confidence: 70,
      },
    ],
    verify: {
      searchVi: ['thép cán nguội', 'spcc', 'cuộn'],
      codes8: ['72091610', '72091710', '72112390'],
      micQuery: null,
      unknowns: [],
    },
  };
  const saved = llmTier.callLLMJson;
  const queue = [
    R1_SAI_7209,
    {
      decision: 'HOI',
      hs: '720916',
      confidence: 62,
      reason: 'Cần xác nhận chiều rộng ≥600 mm hay <600 mm',
      basis: [{ stream: 'SUY_LUAN', claim: '7209.16', evidence: 'cán nguội cuộn' }],
      conditions: [],
      alternatives: [
        { hs: '72091610', whyNot: 'rộng ≤1250 mm' },
        { hs: '72112390', whyNot: 'có thể khổ hẹp' },
      ],
      questions: [
        { fact: 'chieuRong', question: 'Chiều rộng ≥ 600 mm hay dưới 600 mm?', whereToFind: 'catalogue' },
      ],
    },
  ];
  llmTier.callLLMJson = async () => {
    const next = queue.shift();
    if (!next) throw new Error('hết stub LLM STT26');
    return { json: next };
  };
  const out = await classifyLoop({ tenHang: TEN_26 }, { mic: false, crossCheck: false, timeoutMs: 5000 });
  llmTier.callLLMJson = saved;
  const top3 = (out.results || []).map((r) => r.hs);
  check(
    'OZV-1315 STT26: đôn top1 72112390 (không kẹt 720916*)',
    out.status !== 'NEED_FACTS' && top3[0] === '72112390',
    { status: out.status, top3, next: out.nextAction },
  );
  check(
    'OZV-1315 STT26: top3 không còn 7209*',
    top3.every((h) => !String(h).startsWith('7209')),
    top3,
  );
}

// ── OZV-1316: STT 10 nhãn nhựa tự dính — earlyExitHoi unknowns → đôn 39199092 (TB 16238) ──
// Đo A1 17/11: NEED_FACTS / không ra mã vì unknowns độ dày/gia cố + checkSubheading chặn chacChan.
{
  const TEN_10 =
    'Nhãn nhựa tự dính đã in (PLASTIC LABEL, tem nhãn) dạng chiếc phẳng 26x12 mm, dạng cuộn: lớp mặt PET phủ SiO2 in mực UV (logo, thông tin sản phẩm, mã vạch), lớp keo acrylic polymer, lớp đế giấy glassine phủ silicone/PE bóc bỏ trước khi dán';
  const R1_STT10 = {
    product: {
      nameVi: 'Nhãn nhựa tự dính đã in PET',
      purpose: 'nhãn dán sản phẩm',
      mechanism: 'tự dính',
      material: 'PET / acrylic',
      form: 'chiếc phẳng / cuộn',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '39',
        heading4: '3919',
        subheading6: '391990',
        why: 'tấm/màng tự dính bằng plastic',
        confidence: 72,
      },
    ],
    verify: {
      searchVi: ['nhãn nhựa tự dính', 'plastic label'],
      codes8: ['49119990', '39191099'],
      micQuery: null,
      unknowns: [
        'Độ dày tổng thể của nhãn nhựa có vượt quá 1 mm không',
        'Màng nhựa có gia cố hoặc kết hợp với vật liệu khác ngoài chất dẻo không',
      ],
    },
  };
  const saved = llmTier.callLLMJson;
  llmTier.callLLMJson = async () => ({ json: R1_STT10 });
  const out = await classifyLoop({ tenHang: TEN_10 }, { mic: false, crossCheck: false, timeoutMs: 8000 });
  llmTier.callLLMJson = saved;
  const top3 = (out.results || []).map((r) => r.hs);
  check(
    'OZV-1316 STT10: hết NEED_FACTS, top1 39199092',
    out.status !== 'NEED_FACTS' && top3[0] === '39199092',
    { status: out.status, top3, next: out.nextAction },
  );
  check(
    'OZV-1316 STT10: top3 không còn 4911* / 391910*',
    top3.every((h) => !/^(4911|391910)/.test(String(h))),
    top3,
  );
}

// ── OZV-1325: đầu lắc xilanh FD1016 — AI HOI 730799, từ điển chỉ 84129090 → giữ câu hỏi, mã từ điển làm mã thay thế ──
// Prod 17/11 ×3 classify: cả 3 NEED_FACTS · earlyExitHoi hs=730799 (nối ống thép).
// Suggest lệch 841231 / 840991. Oz-gold + hs-aliases: FD1016 → 84129090.
{
  const TEN_DAU_LAC = 'đầu lắc xilanh fd1016';
  const R1_DAU_LAC_7307 = {
    product: {
      nameVi: 'đầu lắc xilanh fd1016',
      purpose: 'khớp nối đu đưa cho xi lanh khí nén',
      mechanism: null,
      material: 'thép',
      form: 'bộ phận',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '73',
        heading4: '7307',
        subheading6: '730799',
        why: 'phụ kiện ống / đầu nối thép',
        confidence: 58,
      },
    ],
    verify: {
      searchVi: ['đầu lắc', 'xilanh', 'fd1016'],
      codes8: ['73079990', '84123100', '84129090'],
      micQuery: null,
      unknowns: [
        'Chất liệu và kiểu ren (M16…)',
        'Hàng là đầu lắc thay thế hay xi lanh nguyên chiếc',
      ],
    },
  };

  {
    const g = await gather(R1_DAU_LAC_7307, { tenHang: TEN_DAU_LAC }, { micAllowed: false });
    check(
      'OZV-1325 gather đầu lắc: có nhóm 8412, không còn 7307 (avoid)',
      (g.headings || []).includes('8412') && !(g.headings || []).includes('7307'),
      g.headings,
    );
    check(
      'OZV-1325 gather đầu lắc: codes8 có 84129090, không còn 7307*',
      (g.codes8 || []).includes('84129090')
        && !(g.codes8 || []).some((c) => String(c).startsWith('7307')),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    const queue = [
      R1_DAU_LAC_7307,
      {
        decision: 'HOI',
        hs: '730799',
        confidence: 50,
        reason: 'Hồ sơ thiếu dữ kiện quyết định mã: đầu nối ống hay bộ phận xi lanh',
        basis: [{ stream: 'SUY_LUAN', claim: '7307.99', evidence: 'đầu lắc' }],
        conditions: [],
        alternatives: [
          { hs: '73079990', whyNot: 'có thể phụ kiện ống thép' },
          { hs: '84129090', whyNot: 'có thể bộ phận xi lanh khí nén' },
        ],
        questions: [
          {
            fact: 'loaiHang',
            question: 'Đây là đầu lắc/khớp nối của xi lanh khí nén hay phụ kiện ống thép?',
            whereToFind: 'catalogue / tem model FD',
          },
        ],
      },
    ];
    llmTier.callLLMJson = async () => {
      const next = queue.shift();
      if (!next) throw new Error('hết stub LLM đầu lắc 7307');
      return { json: next };
    };
    const savedGon = process.env.HS_GON_DAU_RA;
    process.env.HS_GON_DAU_RA = 'off';
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_DAU_LAC }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      if (savedGon === undefined) delete process.env.HS_GON_DAU_RA;
      else process.env.HS_GON_DAU_RA = savedGon;
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1325 đầu lắc HOI 730799: vẫn hỏi khách, 84129090 đứng ngay sau mã AI',
      out.status === 'NEED_FACTS' && top3[0] === '730799' && top3[1] === '84129090',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
  }

  // Như trên khi đầu ra gọn đang bật.
  {
    const saved = llmTier.callLLMJson;
    const queue = [
      R1_DAU_LAC_7307,
      {
        decision: 'HOI',
        hs: '730799',
        confidence: 50,
        reason: 'thiếu dữ kiện đầu nối ống',
        basis: [{ stream: 'SUY_LUAN', claim: '7307.99', evidence: 'đầu lắc' }],
        conditions: [],
        alternatives: [{ hs: '84129090', whyNot: 'bộ phận xi lanh' }],
        questions: [
          { fact: 'loaiHang', question: 'Đầu lắc xi lanh hay nối ống?', whereToFind: 'catalogue' },
        ],
      },
    ];
    llmTier.callLLMJson = async () => {
      const next = queue.shift();
      if (!next) throw new Error('hết stub LLM đầu lắc earlyExit');
      return { json: next };
    };
    const savedGon = process.env.HS_GON_DAU_RA;
    delete process.env.HS_GON_DAU_RA; // mặc định gon bật
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_DAU_LAC }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      if (savedGon !== undefined) process.env.HS_GON_DAU_RA = savedGon;
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    check(
      'OZV-1325 đầu lắc HOI 7307, đầu ra gọn: 84129090 vẫn tới tay khách ở vị trí thứ hai',
      out.status === 'NEED_FACTS' && top3[0] === '730799' && top3[1] === '84129090',
      { status: out.status, top3, gates: (out.engine?.gates || []).slice(-4) },
    );
  }
}

// ── OZV-1326: bàn ga TFS-1 (2 mét) — earlyExit/HOI 853650 → đôn 85365099 ──
// Prod 17/11 ×2 classify «bàn ga tfs-1 (2 mét)»:
//   lượt 1 NEEDS_EXPERT · CHOT 85365099 (đúng lá) nhưng bị CAU_TRICH/NHOM_CHUA_KIEM;
//   lượt 2 NEED_FACTS · earlyExitHoi hs=853650 (hỏi điện áp công tắc).
// Shop VN: TFS-1/TFS-01 = công tắc bàn đạp chân dây 2m (250V/10A) — alias Oz «cong tac ban dap» → 85365099.
{
  const TEN_TFS = 'bàn ga tfs-1 (2 mét)';
  const R1_TFS_853650 = {
    product: {
      nameVi: 'bàn đạp điện điều khiển máy may',
      purpose: 'điều khiển bật tắt thiết bị điện bằng chân',
      mechanism: null,
      material: 'nhựa và kim loại',
      form: 'công tắc đạp chân',
      model: 'TFS-1',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '85',
        heading4: '8536',
        subheading6: '853650',
        why: 'công tắc điện áp ≤1000V',
        confidence: 80,
      },
    ],
    verify: {
      searchVi: ['bàn đạp', 'công tắc chân', 'tfs-1'],
      codes8: ['85365099', '85371099', '84529099'],
      micQuery: null,
      unknowns: ['Điện áp và dòng điện định mức của công tắc'],
    },
  };

  {
    const g = await gather(R1_TFS_853650, { tenHang: TEN_TFS }, { micAllowed: false });
    check(
      'OZV-1326 gather bàn ga TFS: có nhóm 8536, không còn 8452/8708 (avoid)',
      (g.headings || []).includes('8536')
        && !(g.headings || []).includes('8452')
        && !(g.headings || []).includes('8708'),
      g.headings,
    );
    check(
      'OZV-1326 gather bàn ga TFS: codes8 có 85365099, không còn 8452*/8708*',
      (g.codes8 || []).includes('85365099')
        && !(g.codes8 || []).some((c) => /^(8452|8708)/.test(String(c))),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    llmTier.callLLMJson = async () => ({ json: R1_TFS_853650 });
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_TFS, model: 'TFS-1' }, { mic: false, crossCheck: false, timeoutMs: 8000 });
    } finally {
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1326 bàn ga TFS earlyExit/HOI 853650: đôn 85365099 (không NEED_FACTS)',
      out.status !== 'NEED_FACTS' && top3[0] === '85365099',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1326 bàn ga TFS: top3 không còn 8452*/8708*',
      top3.every((h) => !/^(8452|8708)/.test(String(h))),
      top3,
    );
    check(
      'OZV-1326 bàn ga TFS: chốt sớm 85365099 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '85365099'),
      gates.slice(-4),
    );
  }
}

// ── OZV-1332: bóng đèn LED đuôi E27 — hết rơi 94054290 / 85391010 ──
// Prod 17/11 suggest «bóng đèn led tròn đuôi e27» → REVIEW 94054290 (bộ đèn LED loại khác).
// Biểu 8539.52.10 = bóng LED loại đầu đèn ren xoáy (đuôi E27).
// Mock giống OZV-1326: AI đúng nhóm 8539.52 nhưng kẹt HOI/lá sai + nhiễu 9405/853910 → chotSom đôn 85395210.
{
  const TEN_LED = 'bóng đèn led tròn đuôi e27';
  const R1_LED_853952 = {
    product: {
      nameVi: 'bóng đèn led tròn đuôi e27',
      purpose: 'chiếu sáng gia dụng',
      mechanism: 'đi-ốt phát quang LED',
      material: null,
      form: 'bóng đèn đầu ren',
      model: 'E27',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '85',
        heading4: '8539',
        subheading6: '853952',
        why: 'bóng đèn LED',
        confidence: 80,
      },
    ],
    verify: {
      searchVi: ['bóng đèn', 'led', 'e27'],
      codes8: ['85395290', '94054290', '85391010'],
      micQuery: null,
      unknowns: ['Công suất định mức và loại đui (ren xoáy hay đui gài)?'],
    },
  };

  {
    const g = await gather(R1_LED_853952, { tenHang: TEN_LED }, { micAllowed: false });
    check(
      'OZV-1332 gather bóng LED E27: có 8539, không còn 9405 (avoid)',
      (g.headings || []).includes('8539')
        && !(g.headings || []).includes('9405'),
      g.headings,
    );
    check(
      'OZV-1332 gather bóng LED E27: codes8 có 85395210, không còn 9405*/853910*',
      (g.codes8 || []).includes('85395210')
        && !(g.codes8 || []).some((c) => /^(9405|853910)/.test(String(c))),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    llmTier.callLLMJson = async () => ({ json: R1_LED_853952 });
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_LED }, { mic: false, crossCheck: false, timeoutMs: 8000 });
    } finally {
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1332 bóng LED E27: đôn 85395210 (không NEED_FACTS lệch 94.05)',
      out.status !== 'NEED_FACTS' && top3[0] === '85395210',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1332 bóng LED E27: top3 không còn 9405*/853910*',
      top3.every((h) => !/^(9405|853910)/.test(String(h))),
      top3,
    );
    check(
      'OZV-1332 bóng LED E27: chốt sớm 85395210 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '85395210'),
      gates.slice(-4),
    );
  }
}


// ── OZV-1333: vỏ chụp loa (nón loa) nhựa — earlyExit/HOI 851890 → đôn 85189090 ──
// GĐ đo 17/11: POST /api/suggest «vỏ chụp loa bằng nhựa tổng hợp» → REVIEW top1 39269099.
// Mock giống OZV-1326: AI đúng nhóm 8518.90 nhưng kẹt HOI/lá 6 số + nhiễu 3926/851829
// → chotSom đôn 85189090; avoid loại 3926* khỏi hồ sơ.
{
  const TEN_LOA = 'vỏ chụp loa bằng nhựa tổng hợp (nón loa)';
  const R1_LOA_851890 = {
    product: {
      nameVi: 'vỏ chụp loa / nón loa bằng nhựa tổng hợp',
      purpose: 'bộ phận tạo sóng âm của loa',
      mechanism: null,
      material: 'nhựa tổng hợp',
      form: 'nón / chụp hình nón',
      model: null,
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '85',
        heading4: '8518',
        subheading6: '851890',
        why: 'bộ phận của loa nhóm 85.18',
        confidence: 80,
      },
    ],
    verify: {
      searchVi: ['vỏ chụp loa', 'nón loa', 'nhựa tổng hợp'],
      codes8: ['85189090', '39269099', '85182990'],
      micQuery: null,
      unknowns: ['Loa thuộc phân nhóm nào (loa thùng / loa chưa vỏ)'],
    },
  };

  {
    const g = await gather(R1_LOA_851890, { tenHang: TEN_LOA }, { micAllowed: false });
    check(
      'OZV-1333 gather nón loa: có nhóm 8518, không còn 3926 (avoid)',
      (g.headings || []).includes('8518')
        && !(g.headings || []).includes('3926'),
      g.headings,
    );
    check(
      'OZV-1333 gather nón loa: codes8 có 85189090, không còn 3926*',
      (g.codes8 || []).includes('85189090')
        && !(g.codes8 || []).some((c) => String(c).startsWith('3926')),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    llmTier.callLLMJson = async () => ({ json: R1_LOA_851890 });
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_LOA }, { mic: false, crossCheck: false, timeoutMs: 8000 });
    } finally {
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1333 nón loa earlyExit/HOI 851890: đôn 85189090 (không NEED_FACTS)',
      out.status !== 'NEED_FACTS' && top3[0] === '85189090',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1333 nón loa: top3 không còn 3926*',
      top3.every((h) => !String(h).startsWith('3926')),
      top3,
    );
    check(
      'OZV-1333 nón loa: chốt sớm 85189090 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '85189090'),
      gates.slice(-4),
    );
  }
}



// ── OZV-1336: cốc giữ nhiệt chân không — earlyExit/HOI 961700 → đôn 96170010 ──
// Prod 17/11: POST /api/classify «cốc giữ nhiệt chân không (bình chân không hoàn c…)»
// → NEED_FACTS earlyExitHoi hs=961700. Mục mới chotSom → đôn 8 số 96170010.
{
  const TEN_COC = 'cốc giữ nhiệt chân không (bình chân không hoàn c';
  const R1_COC_961700 = {
    product: {
      nameVi: 'cốc giữ nhiệt chân không / bình chân không hoàn chỉnh',
      purpose: 'giữ nhiệt đồ uống',
      mechanism: 'chân không giữa hai vách',
      material: 'inox',
      form: 'cốc / bình hoàn chỉnh',
      model: null,
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '96',
        heading4: '9617',
        subheading6: '961700',
        why: 'phích / bình chân không',
        confidence: 80,
      },
    ],
    verify: {
      searchVi: ['cốc giữ nhiệt', 'bình chân không', 'vacuum flask'],
      codes8: ['96170010', '96170020', '73239990', '85162100'],
      micQuery: null,
      unknowns: [
        'Vật liệu thân bình và nắp',
        'Có cấu tạo chân không kép hay chỉ lớp cách nhiệt',
        'Dung tích và kích thước',
      ],
    },
  };

  {
    const g = await gather(R1_COC_961700, { tenHang: TEN_COC }, { micAllowed: false });
    check(
      'OZV-1336 gather cốc chân không: có nhóm 9617, không còn 7323/8516 (avoid)',
      (g.headings || []).includes('9617')
        && !(g.headings || []).includes('7323')
        && !(g.headings || []).includes('8516'),
      g.headings,
    );
    check(
      'OZV-1336 gather cốc chân không: codes8 có 96170010, không còn 7323*/8516*',
      (g.codes8 || []).includes('96170010')
        && !(g.codes8 || []).some((c) => String(c).startsWith('7323'))
        && !(g.codes8 || []).some((c) => String(c).startsWith('8516')),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    llmTier.callLLMJson = async () => ({ json: R1_COC_961700 });
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_COC }, { mic: false, crossCheck: false, timeoutMs: 8000 });
    } finally {
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1336 cốc chân không earlyExit/HOI 961700: đôn 96170010 (không NEED_FACTS)',
      out.status !== 'NEED_FACTS' && top3[0] === '96170010',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1336 cốc chân không: top3 không còn 7323*/8516*',
      top3.every((h) => !String(h).startsWith('7323') && !String(h).startsWith('8516')),
      top3,
    );
    check(
      'OZV-1336 cốc chân không: chốt sớm 96170010 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '96170010'),
      gates.slice(-4),
    );
  }
}

// ── OZV-1349: cảm biến quang FT-S13 24V — NEED_FACTS 853650/903180 → đôn 85365051 ──
// GĐ đo 18/11: «cảm biến quang FT-S13 24V» → NEED_FACTS dừng 853650 (~57s, LLM timeout).
// TB 18181/TB-CHQ + bảng 8536: photoelectric switch <16A → 85365051; chotSom bỏ vòng LLM.
{
  const TEN_FT = 'cảm biến quang FT-S13 24V';
  const R1_FT_853650 = {
    product: {
      nameVi: 'cảm biến quang điện FT-S13',
      purpose: 'phát hiện vật bằng tia quang, đóng ngắt mạch 24V',
      mechanism: 'photoelectric / công tắc bán dẫn',
      material: null,
      form: 'cảm biến hoàn chỉnh',
      model: 'FT-S13',
      evidence: {},
    },
    hypotheses: [
      {
        chapter: '85',
        heading4: '8536',
        subheading6: '853650',
        why: 'công tắc điện tử / cảm biến quang dạng đóng ngắt',
        confidence: 78,
      },
    ],
    verify: {
      searchVi: ['cảm biến quang', 'photoelectric sensor', 'FT-S13'],
      codes8: ['85365051', '85365099', '90318090', '90314990', '85414900'],
      micQuery: null,
      unknowns: [
        'Dòng điện định mức qua ngưỡng 16A?',
        'Chỉ phần tử cảm quang hay có mạch đóng ngắt?',
        'Model FT-S13 là đầu sợi quang rời hay bộ hoàn chỉnh?',
      ],
    },
  };

  {
    const g = await gather(R1_FT_853650, { tenHang: TEN_FT }, { micAllowed: false });
    check(
      'OZV-1349 gather FT-S13: có nhóm 8536, không còn 9031/8541 (avoid)',
      (g.headings || []).includes('8536')
        && !(g.headings || []).includes('9031')
        && !(g.headings || []).includes('8541'),
      g.headings,
    );
    check(
      'OZV-1349 gather FT-S13: codes8 có 85365051, không còn 9031*/8541*',
      (g.codes8 || []).includes('85365051')
        && !(g.codes8 || []).some((c) => String(c).startsWith('9031'))
        && !(g.codes8 || []).some((c) => String(c).startsWith('8541')),
      g.codes8,
    );
  }

  {
    const saved = llmTier.callLLMJson;
    llmTier.callLLMJson = async () => ({ json: R1_FT_853650 });
    let out;
    try {
      out = await classifyLoop({ tenHang: TEN_FT }, { mic: false, crossCheck: false, timeoutMs: 8000 });
    } finally {
      llmTier.callLLMJson = saved;
    }
    const top3 = (out.results || []).map((r) => r.hs);
    const gates = out.engine?.gates || [];
    check(
      'OZV-1349 FT-S13 earlyExit/HOI 853650: đôn 85365051 (không NEED_FACTS)',
      out.status !== 'NEED_FACTS' && top3[0] === '85365051',
      { status: out.status, top3, next: out.nextAction, gates: gates.slice(-4) },
    );
    check(
      'OZV-1349 FT-S13: top3 không còn 9031*/8541*',
      top3.every((h) => !String(h).startsWith('9031') && !String(h).startsWith('8541')),
      top3,
    );
    check(
      'OZV-1349 FT-S13: chốt sớm 85365051 (earlyExitTradeChotSom)',
      gates.some((g) => g.earlyExitTradeChotSom === true && g.hs === '85365051'),
      gates.slice(-4),
    );
  }
}

// ── #3221: từ điển không đè mã AI ──
// Bo mạch chủ RK3566 ghi cổng "RS232/RS485" khớp mục "card chuyển đổi cổng" (84718010, loại hẳn 847330). AI nói đúng 84733010 thì mã đầu phải là 84733010.
{
  const chay = async (tenHang, hs, decision = 'CHOT', alternatives = []) => {
    const saved = llmTier.callLLMJson;
    const queue = [
      {
        product: { nameVi: tenHang, purpose: '', mechanism: null, material: null, form: null, evidence: {} },
        hypotheses: [{ chapter: hs.slice(0, 2), heading4: hs.slice(0, 4), subheading6: hs.slice(0, 6), why: 'stub', confidence: 85 }],
        verify: { searchVi: [tenHang], codes8: hs.length === 8 ? [hs] : [], micQuery: null, unknowns: [] },
      },
    ];
    const r2 = {
      decision, hs, confidence: 85, reason: 'stub', basis: [{ stream: 'SAN_PHAM', claim: 'tên hàng', evidence: tenHang }], conditions: [], alternatives, questions: [],
    };
    llmTier.callLLMJson = async () => ({ json: queue.shift() || r2 });
    try {
      return await classifyLoop({ tenHang }, { mic: false, crossCheck: false, timeoutMs: 5000 });
    } finally {
      llmTier.callLLMJson = saved;
    }
  };
  const ma = (o) => (o.results || []).map((r) => r.hs);

  const coCong = await chay('Bo mạch chủ RK3566 có cổng RS232/RS485', '84733010');
  check('#3221 bo mạch chủ có cổng RS232: giữ 84733010 của AI', ma(coCong)[0] === '84733010' && coCong.status === 'REVIEW', { status: coCong.status, ma: ma(coCong) });
  check(
    '#3221 bo mạch chủ: 84718010 chỉ là mã thay thế, ghi rõ theo từ điển',
    ma(coCong)[1] === '84718010' && coCong.results[1].source === 'trade-synonyms' && /^Theo từ điển tên thương mại: Card mở rộng/.test(coCong.results[1].reason),
    coCong.results?.[1],
  );
  const khongCong = await chay('Bo mạch chủ RK3566', '84733010');
  check('#3221 ca ngược, tên không có cụm của từ điển: 84733010, không có 84718010', ma(khongCong)[0] === '84733010' && !ma(khongCong).includes('84718010'), ma(khongCong));
  check('#3221 cụm của từ điển không hạ, không nâng độ tin mã AI', coCong.results[0].confidence === khongCong.results[0].confidence && coCong.results[1].confidence === null, coCong.results.map((r) => r.confidence));
  const cardThat = await chay('Card PCI-E sang RS232', '84718010');
  check('#3221 ca ngược, đúng là card cổng và AI cùng ý từ điển: 84718010 đứng đầu, một lần', ma(cardThat)[0] === '84718010' && ma(cardThat).filter((h) => h === '84718010').length === 1, ma(cardThat));
  const cardKhac = await chay('Card PCI-E sang RS232', '85176243');
  check('#3221 ca ngược, mã AI khác mã ưu tiên nhưng không bị từ điển loại: không chèn mã từ điển', ma(cardKhac)[0] === '85176243' && !ma(cardKhac).includes('84718010'), ma(cardKhac));

  const themMa = await chay('Bo mạch chủ RK3566 có cổng RS232/RS485', '84733010', 'CHOT', [{ hs: '84719090', whyNot: 'x' }]);
  check('#3221 mã từ điển chèn thêm không xoá mã thay thế khác của AI', ma(themMa).join() === '84733010,84718010,84719090', ma(themMa));
  const haiMuc = await chay('Tủ PLC có biến tần', '85371012');
  check('#3221 hai mục từ điển loại mã của nhau: không chèn mã đang bị loại', ma(haiMuc).join() === '85371012', ma(haiMuc));

  // AI đã tự nêu mã của từ điển và nói vì sao không chọn: giữ lời AI, mỗi mã một lần. Nhóm chưa kiểm (7326) không vào kết quả theo mã AI.
  const lyDo = 'Bo mạch chủ là bộ phận máy tính, không phải card cắm khe mở rộng';
  const aiNeu = await chay('Bo mạch chủ RK3566 có cổng RS232/RS485', '84733010', 'DE_XUAT', [{ hs: '84718010', whyNot: lyDo }, { hs: '73269099', whyNot: 'x' }]);
  check('#3221 AI đã nêu 84718010: giữ lý do của AI, không chèn bản của từ điển', aiNeu.results[1]?.hs === '84718010' && aiNeu.results[1].reason.startsWith(lyDo) && aiNeu.dossier.alternatives.filter((a) => a.hs === '84718010').length === 1, aiNeu.results);
  check('#3221 lý do soát không lặp mã', aiNeu.review.reasons.join(' ').split('84718010').length === 2, aiNeu.review);
  check('#3221 mã AI nêu ở nhóm chưa kiểm không lọt vào kết quả', !ma(aiNeu).includes('73269099'), ma(aiNeu));

  // Từ điển loại cả nhóm 4 số thì nhóm đó không vào hồ sơ vòng 2. AI vẫn chọn nhóm đó thì mã AI phải tới tay khách kèm cờ chưa chốt, không biến mất.
  const camNhom = await chay('Switchgear copper busbar 630A', '85359090');
  check('#3221 AI chọn nhóm bị từ điển loại (8535): mã AI còn trong kết quả, chuyển người xem', ma(camNhom)[0] === '85359090' && camNhom.status === 'NEEDS_EXPERT' && ma(camNhom)[1] === '85372011', { status: camNhom.status, ma: ma(camNhom) });
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
