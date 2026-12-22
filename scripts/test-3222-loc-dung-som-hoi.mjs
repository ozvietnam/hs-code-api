#!/usr/bin/env node
// #3222 (B0 + B1): Kiểm định công tắc HS_CHE_DO_EARLY_EXIT_HOI (mac-dinh = origin/main | tat = B0 | tach-ung-vien = B1).
import './test-isolate-data.mjs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.CLASSIFY_BUDGET_MS = '285000';
for (const k of ['HS_CHE_DO_EARLY_EXIT_HOI', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST']) {
  delete process.env[k];
}

const llmTier = require('../lib/llm-tier');
let script = [];
let llmCalls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  llmCalls.push({ r1: String(system).startsWith('VÒNG 1'), step: opts.step });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};
console.error = () => {};
console.warn = () => {};

const { classifyLoop } = require('../lib/engine-loop.js');
const { cheDoEarlyExitHoi, laUnknownTruongKhai, rutUngVien, locDungSomHoi } = require('../lib/loc-dung-som-hoi.js');
const { taxData } = require('../lib/data.js');

let pass = 0;
let fail = 0;
const check = (name, cond, detail = '') => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

const sha256 = (o) => crypto.createHash('sha256').update(JSON.stringify(o, (k, v) => (k === 'ms' || k.endsWith('Ms') ? 0 : v))).digest('hex');

async function chay(raw, r1, r2, env = {}) {
  const prev = {};
  for (const [k, v] of Object.entries(env)) {
    prev[k] = process.env[k];
    if (v == null) delete process.env[k];
    else process.env[k] = v;
  }
  script = [r1, r2];
  llmCalls = [];
  let out;
  try {
    out = await classifyLoop(raw, { debug: true });
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
  return { out, girCalls: llmCalls.filter((c) => !c.r1).length, gates: out.engine?.gates || [] };
}

// ── 1. Kiểm tra đọc cờ & phân loại trường khai ────────────────────────────────────────────────────────────────────
check('cờ mặc định (unset/off/0/false/mac-dinh) → mac-dinh; tat → tat; tach-ung-vien → tach-ung-vien', (() => {
  const vals = [undefined, '', 'off', '0', 'false', 'mac-dinh'];
  const allOff = vals.every((v) => {
    if (v === undefined) delete process.env.HS_CHE_DO_EARLY_EXIT_HOI;
    else process.env.HS_CHE_DO_EARLY_EXIT_HOI = v;
    return cheDoEarlyExitHoi() === 'mac-dinh';
  });
  process.env.HS_CHE_DO_EARLY_EXIT_HOI = 'tat';
  const d = cheDoEarlyExitHoi();
  process.env.HS_CHE_DO_EARLY_EXIT_HOI = 'tach-ung-vien';
  const e = cheDoEarlyExitHoi();
  delete process.env.HS_CHE_DO_EARLY_EXIT_HOI;
  return allOff && d === 'tat' && e === 'tach-ung-vien';
})());

check('laUnknownTruongKhai nhận đúng model, hãng, kích thước, xuất xứ', [
  'Model và hãng sản xuất?',
  'Kích thước dài x rộng x cao (mm)?',
  'Đường kính ngoài của ống là bao nhiêu?',
  'Nước xuất xứ (C/O)?',
  'Catalogue và hình ảnh sản phẩm?',
].every((u) => laUnknownTruongKhai(u)));

check('laUnknownTruongKhai KHÔNG chặn tiêu chí hàng hóa / công suất / chất liệu', [
  'Chất liệu là nhựa hay cao su?',
  'Có dùng cho truyền động khí nén hay thủy lực không?',
  'Công suất định mức nhỏ hơn hay lớn hơn 37,5 W?',
  'Đây là động cơ gắn trên máy sản xuất hoàn chỉnh hay mạch in trần?',
].every((u) => !laUnknownTruongKhai(u)));

// ── 2. Kiểm định B1: Dương tính thật kèm r1.product thực tế (P1-1, P1-3, Round 3 P1-2) ─────────────────────────
check('B1 dương tính: 903149 vs 853650 + product "cảm biến quang" -> giữ câu quang học/bán dẫn, bỏ điện áp & model', (() => {
  const kq = locDungSomHoi({
    r1: {
      product: { nameVi: 'cảm biến quang' },
      hypotheses: [
        { heading4: '9031', subheading6: '903149', confidence: 70 },
        { heading4: '8536', subheading6: '853650', confidence: 65 },
      ],
      verify: {
        unknowns: [
          'Model cảm biến là gì?',
          'Điện áp hoạt động (V)?',
          'Là thiết bị đo/kiểm tra quang học hay công tắc bán dẫn đóng ngắt mạch?',
        ],
      },
    },
  });
  return kq.duocDungSom === true
    && kq.unknownsGiu.length === 1
    && /quang học|công tắc|bán dẫn/iu.test(kq.unknownsGiu[0]);
})());

check('B1 dương tính: 853400 vs 847150 + product "bo mạch" + mạch in/linh kiện chủ động -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      product: { nameVi: 'bo mạch điều khiển' },
      hypotheses: [
        { heading4: '8534', subheading6: '853400', confidence: 75 },
        { heading4: '8471', subheading6: '847150', confidence: 60 },
      ],
      verify: { unknowns: ['Bo mạch đã gắn linh kiện chủ động chưa hay chỉ là mạch in trần?'] },
    },
  });
  return kq.duocDungSom === true;
})());

check('B1 dương tính: 730419 vs 730619 + product "ống thép không hàn" -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      product: { nameVi: 'ống thép không hàn' },
      hypotheses: [
        { heading4: '7304', subheading6: '730419', confidence: 70 },
        { heading4: '7306', subheading6: '730619', confidence: 65 },
      ],
      verify: { unknowns: ['Ống thép này là ống đúc không hàn hay ống thép hàn?'] },
    },
  });
  return kq.duocDungSom === true;
})());

check('B1 dương tính: 851590 vs 741999 + product "bép hàn bằng đồng" + máy hàn vs đồng thông dụng -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      product: { nameVi: 'bép hàn bằng đồng' },
      hypotheses: [
        { heading4: '8515', subheading6: '851590', confidence: 75 },
        { heading4: '7419', subheading6: '741999', confidence: 60 },
      ],
      verify: { unknowns: ['Bép hàn dùng cho máy hàn hay chi tiết đồng thông dụng?'] },
    },
  });
  return kq.duocDungSom === true;
})());

check('B1 dương tính: 853650 vs 853690 + product "thiết bị đóng ngắt" + công tắc vs đầu nối -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      product: { nameVi: 'thiết bị đóng ngắt' },
      hypotheses: [
        { heading4: '8536', subheading6: '853650', confidence: 72 },
        { heading4: '8536', subheading6: '853690', confidence: 68 },
      ],
      verify: { unknowns: ['Là công tắc đóng ngắt mạch điện hay chỉ là đầu nối tiếp xúc không có cơ cấu ngắt?'] },
    },
  });
  return kq.duocDungSom === true;
})());

check('B1 dương tính ngưỡng biên P1-3: 7305 vs 7306 + trên hay dưới 406,4 mm -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '7305', subheading6: '730511', confidence: 70 },
        { heading4: '7306', subheading6: '730619', confidence: 65 },
      ],
      verify: { unknowns: ['Đường kính ngoài của ống thép là trên hay dưới 406,4 mm?'] },
    },
  });
  return kq.duocDungSom === true && kq.chiTiet.some((c) => c.startsWith('nguong:406.4mm'));
})());

check('B1 dương tính đóng gói P1-3: 300390 vs 300490 + đóng gói liều lượng/bán lẻ -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '3003', subheading6: '300390', confidence: 70 },
        { heading4: '3004', subheading6: '300490', confidence: 65 },
      ],
      verify: { unknowns: ['Thuốc đã được đóng gói thành dạng liều hoặc đóng gói để bán lẻ chưa?'] },
    },
  });
  return kq.duocDungSom === true;
})());

check('B1 dương tính: 848120 vs 848180 + khí nén/thủy lực -> ĐƯỢC dừng sớm & bỏ model', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '8481', subheading6: '848120', confidence: 75 },
        { heading4: '8481', subheading6: '848180', confidence: 70 },
      ],
      verify: { unknowns: ['Model sản phẩm là gì?', 'Có dùng cho truyền động khí nén hoặc thủy lực không?'] },
    },
  });
  return kq.duocDungSom === true && kq.unknownsGiu.length === 1 && /khí nén|thủy lực/iu.test(kq.unknownsGiu[0]);
})());

check('B1 dương tính: 392690 vs 401699 + nhựa hay cao su -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '3926', subheading6: '392690', confidence: 75 },
        { heading4: '4016', subheading6: '401699', confidence: 70 },
      ],
      verify: { unknowns: ['Chất liệu chính làm bằng nhựa hay cao su?'] },
    },
  });
  return kq.duocDungSom === true;
})());

check('B1 dương tính: 850110 vs 850131 + ngưỡng 37,5 W -> ĐƯỢC dừng sớm', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '8501', subheading6: '850110', confidence: 72 },
        { heading4: '8501', subheading6: '850131', confidence: 68 },
      ],
      verify: { unknowns: ['Công suất định mức nhỏ hơn hay lớn hơn 37,5 W?'] },
    },
  });
  return kq.duocDungSom === true;
})());

// ── 3. Kiểm định B1: Âm tính / Chống giả dương (P1-2, dấu tiếng Việt, đơn vị MW vs mW, cha+con) ────────────────
check('B1 âm tính: 1 giả thuyết (853400) -> KHÔNG_DU_2_UNG_VIEN', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [{ heading4: '8534', subheading6: '853400', confidence: 90 }],
      verify: { unknowns: ['Bo mạch đã gắn linh kiện chưa?'] },
    },
  });
  return kq.duocDungSom === false && kq.lyDo === 'KHONG_DU_2_UNG_VIEN';
})());

check('B1 âm tính: cha+con 8481 & 848120 gộp còn 1 ứng viên -> KHÔNG dừng sớm', (() => {
  const r1 = {
    hypotheses: [{ heading4: '8481', subheading6: '', confidence: 70 }, { heading4: '8481', subheading6: '848120', confidence: 65 }],
    verify: { unknowns: ['Dùng cho truyền động khí nén hay thủy lực?'] },
  };
  return rutUngVien(r1, taxData).ungVien.length === 1 && locDungSomHoi({ r1 }).duocDungSom === false;
})());

check('B1 âm tính chống giả dương P1-2 & Round 3: chặn toàn bộ 21 câu rác/thông số chung/lặp tên hàng', (() => {
  const caAm = [
    [['848120', '848180'], ['Điện áp cuộn dây solenoid là 24V hay 220V?']],
    [['841451', '841459'], ['Điện áp sử dụng (V)?']],
    [['841451', '841459'], ['Công suất hoạt động của sản phẩm?']],
    [['850440', '853710'], ['Điện áp định mức là bao nhiêu V?']],
    [['850440', '853710'], ['Công suất định mức là bao nhiêu W?']],
    [['853400', '847150'], ['Điện áp cấp cho bo mạch là bao nhiêu?']],
    [['853400', '847150'], ['Chất liệu lớp phủ và trọng lượng là bao nhiêu?']],
    [['392690', '732690'], ['Ứng dụng cụ thể dùng cho máy móc nào?']],
    [['848180', '841239'], ['Áp suất vận hành và lưu lượng?']],
    [['848120', '848180'], ['Vật liệu thân van là đồng, gang hay thép không gỉ?']],
    [['853650', '853690'], ['Điện áp làm việc tối đa của sản phẩm?']],
    [['903149', '853650'], ['Cảm biến quang có vỏ nhựa hay kim loại?']],
    [['903149', '853650'], ['Cảm biến quang có chuẩn chống nước IP67 không?']],
    [['903149', '853650'], ['Cấp bảo vệ IP67 hay IP68?']],
    [['903149', '853650'], ['Cảm biến quang dùng nguồn 24VDC hay 220VAC?']],
    [['848120', '841231'], ['Van điều khiển có màu xanh hay đỏ?']],
    [['848120', '841231'], ['Van điều khiển là loại gắn ống hay mặt bích?']],
    [['851590', '741999'], ['Bép hàn bằng đồng đỏ hay đồng thau?']],
    [['851590', '741999'], ['Bép hàn là đồng đỏ hay đồng thau?']],
    [['851590', '741999'], ['Vật liệu bép hàn là đồng đỏ hay đồng thau?']],
    [['851590', '741999'], ['Chi tiết hàn là đồng thau hay đồng đỏ?']],
  ];
  const thatBai = [];
  for (const [pair, unks] of caAm) {
    const kq = locDungSomHoi({
      r1: {
        hypotheses: pair.map((hs6, idx) => ({ heading4: hs6.slice(0, 4), subheading6: hs6, confidence: 75 - idx * 5 })),
        verify: { unknowns: unks },
      },
    });
    if (kq.duocDungSom) thatBai.push({ pair, unks, kq });
  }
  return thatBai;
})().length === 0);

check('B1 giữ phân biệt dấu tiếng Việt: "tự động" không đụng "tủ đông" (841810 vs 847989)', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '8418', subheading6: '841810', confidence: 70 },
        { heading4: '8479', subheading6: '847989', confidence: 65 },
      ],
      verify: { unknowns: ['Thiết bị này có tự động điều khiển bằng PLC hay không?'] },
    },
  });
  return kq.duocDungSom === false;
})());

check('B1 phân biệt MW vs mW (không lộn 50 mW thành 50 MW trên 8501)', (() => {
  const kq = locDungSomHoi({
    r1: {
      hypotheses: [
        { heading4: '8501', subheading6: '850110', confidence: 70 },
        { heading4: '8501', subheading6: '850152', confidence: 65 },
      ],
      verify: { unknowns: ['Động cơ dùng công suất 50 mW hay 50 MW là loại nào?'] },
    },
  });
  return !kq.chiTiet?.includes('nguong:50000w') || kq.duocDungSom === false;
})());

// (ReDoS 40.000 token lặp theo CLAUDE.md quy tắc 6b < 2.000 ms)
const t0 = Date.now();
const longU = 'kích thước '.repeat(40000);
laUnknownTruongKhai(longU);
const msRedos = Date.now() - t0;
check(`chống ReDoS 40.000 token lặp (< 2.000 ms, thực tế ${msRedos} ms)`, msRedos < 2000);

// ── 4. Chạy vòng lặp thật với LLM giả: OFF/mac-dinh == origin/main, tat (B0), tach-ung-vien (B1) ───────────────
const HANG_MIG = { tenHang: 'bép hàn dùng cho máy hàn MIG' };
const R1_MIG = {
  product: { nameVi: 'bép hàn MIG', nameEn: 'MIG contact tip', purpose: 'dùng cho máy hàn MIG', material: 'đồng', evidence: {} },
  hypotheses: [{ chapter: '85', heading4: '8515', subheading6: '851590', why: 'bộ phận máy hàn', confidence: 85 }],
  verify: { searchVi: ['bép hàn MIG'], codes8: ['85159090'], unknowns: ['Đường kính lỗ dẫn dây (mm)?'] },
};
const R2_MIG_CHOT = {
  decision: 'CHOT', hs: '85159090', confidence: 90, reason: 'bép hàn MIG thuộc 85159090',
  basis: [{ stream: 'SAN_PHAM', claim: 'bép hàn máy MIG', evidence: 'máy hàn MIG' }],
  conditions: [], alternatives: [], questions: [],
};

const macDinh = await chay(HANG_MIG, R1_MIG, R2_MIG_CHOT, {});
const coOff = await chay(HANG_MIG, R1_MIG, R2_MIG_CHOT, { HS_CHE_DO_EARLY_EXIT_HOI: 'off' });
check('L1: cờ OFF/unset trùng SHA-256 hành vi mặc định (earlyExitHoi=true, rounds=1)',
  macDinh.girCalls === 0
  && macDinh.gates.some((g) => g.earlyExitHoi === true)
  && sha256(macDinh.out) === sha256(coOff.out),
  JSON.stringify({ gir: macDinh.girCalls, shaEqual: sha256(macDinh.out) === sha256(coOff.out) }));

// B0: tat -> bỏ qua earlyExitHoi, gọi R2 chốt 85159090, giữ nguyên toiUu.gonDauRa = true
const b0 = await chay(HANG_MIG, R1_MIG, R2_MIG_CHOT, { HS_CHE_DO_EARLY_EXIT_HOI: 'tat' });
check('B0 (tat): không dừng sớm ở R1, gọi R2 ra CHOT 85159090 và giữ gonDauRa=true',
  b0.girCalls === 1
  && !b0.gates.some((g) => g.earlyExitHoi === true)
  && b0.gates.some((g) => g.earlyExitHoi === false && g.lyDo === 'TAT_EARLY_EXIT_HOI')
  && b0.out.engine?.toiUu?.gonDauRa === true
  && b0.out.results?.[0]?.hs === '85159090',
  JSON.stringify({ gir: b0.girCalls, hs: b0.out.results?.[0]?.hs, toiUu: b0.out.engine?.toiUu, gates: b0.gates.filter((g) => g.round) }));

// B1 (tach-ung-vien): ca 1 giả thuyết MIG -> đi R2 chốt 85159090
const b1Mig = await chay(HANG_MIG, R1_MIG, R2_MIG_CHOT, { HS_CHE_DO_EARLY_EXIT_HOI: 'tach-ung-vien' });
check('B1 (tach-ung-vien): MIG 1 giả thuyết -> đi R2 ra 85159090',
  b1Mig.girCalls === 1
  && !b1Mig.gates.some((g) => g.earlyExitHoi === true)
  && b1Mig.gates.some((g) => g.earlyExitHoi === false && g.lyDo === 'KHONG_DU_2_UNG_VIEN')
  && b1Mig.out.results?.[0]?.hs === '85159090',
  JSON.stringify({ gir: b1Mig.girCalls, hs: b1Mig.out.results?.[0]?.hs, gates: b1Mig.gates.filter((g) => g.round) }));

// B1 (tach-ung-vien): ca gộp P1-1 + P1-2 (903149 vs 853650 + câu rác Điện áp + câu tách Quang học/Bán dẫn) -> chỉ giữ 1 câu tách
const b1CamBien = await chay(
  { tenHang: 'cảm biến quang công nghiệp' },
  {
    product: { nameVi: 'cảm biến quang', purpose: '', material: '', evidence: {} },
    hypotheses: [
      { heading4: '9031', subheading6: '903149', confidence: 70 },
      { heading4: '8536', subheading6: '853650', confidence: 65 },
    ],
    verify: {
      codes8: ['90314990', '85365099'],
      unknowns: ['Model cảm biến là gì?', 'Điện áp hoạt động (V)?', 'Là thiết bị đo/kiểm tra quang học hay công tắc bán dẫn đóng ngắt mạch?'],
    },
  },
  { decision: 'CHOT', hs: '90314990', confidence: 85, reason: 'quang', basis: [{ stream: 'SAN_PHAM', claim: 'quang', evidence: 'quang' }], conditions: [], alternatives: [], questions: [] },
  { HS_CHE_DO_EARLY_EXIT_HOI: 'tach-ung-vien' },
);
check('B1 kết hợp (903149 vs 853650): lọc đúng Model & Điện áp, chỉ giữ câu quang học/bán dẫn (log.unknowns=1)',
  b1CamBien.girCalls === 0
  && b1CamBien.out.status === 'NEED_FACTS'
  && b1CamBien.gates.some((g) => g.earlyExitHoi === true && g.unknowns === 1)
  && (b1CamBien.out.nextAction?.questions || []).length === 1
  && /quang học|bán dẫn/iu.test(b1CamBien.out.nextAction?.questions?.[0]?.questionVi || ''),
  JSON.stringify({ gir: b1CamBien.girCalls, qs: b1CamBien.out.nextAction?.questions, gates: b1CamBien.gates.filter((g) => g.round) }));

// B1 (tach-ung-vien): >= 2 giả thuyết nhưng toàn trường khai (kích thước/model) -> đi R2
const HANG_VAN = { tenHang: 'van điều khiển' };
const R1_VAN_TK = {
  product: { nameVi: 'van điều khiển', purpose: '', material: '', evidence: {} },
  hypotheses: [
    { heading4: '8481', subheading6: '848120', why: 'van truyền động', confidence: 70 },
    { heading4: '8481', subheading6: '848180', why: 'van khác', confidence: 65 },
  ],
  verify: { codes8: ['84812011', '84818099'], unknowns: ['Model và kích thước chân ren (mm)?'] },
};
const R2_VAN = {
  decision: 'CHOT', hs: '84818099', confidence: 82, reason: 'van khác',
  basis: [{ stream: 'SAN_PHAM', claim: 'van', evidence: 'van điều khiển' }],
  conditions: [], alternatives: [], questions: [],
};
const b1VanTk = await chay(HANG_VAN, R1_VAN_TK, R2_VAN, { HS_CHE_DO_EARLY_EXIT_HOI: 'tach-ung-vien' });
check('B1: 2 giả thuyết 848120/848180 + unknown trường khai -> đi R2 (TOAN_UNKNOWN_TRUONG_KHAI)',
  b1VanTk.girCalls === 1 && b1VanTk.gates.some((g) => g.earlyExitHoi === false && g.lyDo === 'TOAN_UNKNOWN_TRUONG_KHAI'),
  JSON.stringify({ gir: b1VanTk.girCalls, gates: b1VanTk.gates.filter((g) => g.round) }));

// B1 (tach-ung-vien): >= 2 giả thuyết + unknown tách thật (khí nén/thủy lực) -> dừng sớm, bỏ R2, log unknowns = 1
const R1_VAN_TACH = {
  ...R1_VAN_TK,
  verify: {
    codes8: ['84812011', '84818099'],
    unknowns: ['Model van là gì?', 'Xuất xứ nước nào?', 'Có dùng cho truyền động khí nén hoặc thủy lực không?'],
  },
};
const b1VanTach = await chay(HANG_VAN, R1_VAN_TACH, R2_VAN, { HS_CHE_DO_EARLY_EXIT_HOI: 'tach-ung-vien' });
check('B1: 848120 vs 848180 + unknown khí nén/thủy lực -> dừng sớm NEED_FACTS, girCalls=0, log unknowns=1',
  b1VanTach.girCalls === 0
  && b1VanTach.out.status === 'NEED_FACTS'
  && b1VanTach.gates.some((g) => g.earlyExitHoi === true && g.unknowns === 1)
  && (b1VanTach.out.nextAction?.questions || []).length === 1
  && /khí nén|thủy lực/iu.test(b1VanTach.out.nextAction?.questions?.[0]?.questionVi || ''),
  JSON.stringify({ gir: b1VanTach.girCalls, status: b1VanTach.out.status, qs: b1VanTach.out.nextAction?.questions }));

console.log(`test-3222-loc-dung-som-hoi: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
