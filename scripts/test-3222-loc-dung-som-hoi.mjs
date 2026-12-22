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
check('cờ mặc định (unset/off/mac-dinh) → mac-dinh', (() => {
  delete process.env.HS_CHE_DO_EARLY_EXIT_HOI;
  const a = cheDoEarlyExitHoi();
  process.env.HS_CHE_DO_EARLY_EXIT_HOI = 'off';
  const b = cheDoEarlyExitHoi();
  process.env.HS_CHE_DO_EARLY_EXIT_HOI = 'mac-dinh';
  const c = cheDoEarlyExitHoi();
  process.env.HS_CHE_DO_EARLY_EXIT_HOI = 'tat';
  const d = cheDoEarlyExitHoi();
  process.env.HS_CHE_DO_EARLY_EXIT_HOI = 'tach-ung-vien';
  const e = cheDoEarlyExitHoi();
  delete process.env.HS_CHE_DO_EARLY_EXIT_HOI;
  return a === 'mac-dinh' && b === 'mac-dinh' && c === 'mac-dinh' && d === 'tat' && e === 'tach-ung-vien';
})());

check('laUnknownTruongKhai nhận đúng model, hãng, kích thước, xuất xứ', [
  'Model và hãng sản xuất?',
  'Kích thước dài x rộng x cao (mm)?',
  'Đường kính ngoài của ống là bao nhiêu?',
  'Nước xuất xứ (C/O)?',
  'Catalogue và hình ảnh sản phẩm?',
].every((u) => laUnknownTruongKhai(u)));

check('laUnknownTruongKhai KHÔNG chặn tiêu chí hàng hóa / công suất / chất liệu / tên hàng', [
  'Chất liệu là nhựa hay cao su?',
  'Có dùng cho truyền động khí nén hay thủy lực không?',
  'Công suất định mức nhỏ hơn hay lớn hơn 37,5 W?',
  'Đây là động cơ gắn trên máy sản xuất hoàn chỉnh hay mạch in trần?',
].every((u) => !laUnknownTruongKhai(u)));

// ── 2. Kiểm định B1 (locDungSomHoi) ───────────────────────────────────────────────────────────────────────────────
// (a) Ca chỉ có 1 giả thuyết (bo mạch RK3566 / bép hàn MIG) -> KHÔNG được dừng sớm
const r1MotNhanh = {
  hypotheses: [{ chapter: '85', heading4: '8534', subheading6: '853400', why: 'mạch in', confidence: 90 }],
  verify: { unknowns: ['Bo mạch đã gắn linh kiện chưa hay mạch in trần?'] },
};
const kq1 = locDungSomHoi({ r1: r1MotNhanh });
check('B1: 1 giả thuyết (853400) -> KHÔNG dừng sớm (KHONG_DU_2_UNG_VIEN)',
  kq1.duocDungSom === false && kq1.lyDo === 'KHONG_DU_2_UNG_VIEN', JSON.stringify(kq1));

// (b) 2 giả thuyết cùng 1 nhóm/phân nhóm hoặc 8481 + 848120 (cha + con) -> gộp còn 1 ứng viên -> KHÔNG dừng sớm
const r1ChaCon = {
  hypotheses: [
    { heading4: '8481', subheading6: '', confidence: 70 },
    { heading4: '8481', subheading6: '848120', confidence: 65 },
  ],
  verify: { unknowns: ['Dùng cho truyền động khí nén hay thủy lực?'] },
};
check('B1: rutUngVien gộp cha 8481 và con 848120 thành 1 ứng viên', rutUngVien(r1ChaCon, require('../lib/data.js').taxData).ungVien.length === 1);
check('B1: cha+con 8481 & 848120 -> KHÔNG dừng sớm', locDungSomHoi({ r1: r1ChaCon }).duocDungSom === false);

// (c) >= 2 giả thuyết khác nhóm/phân nhóm nhưng toàn unknown trường khai -> KHÔNG dừng sớm
const r1ToanTruongKhai = {
  hypotheses: [
    { heading4: '8481', subheading6: '848120', confidence: 70 },
    { heading4: '8481', subheading6: '848180', confidence: 65 },
  ],
  verify: { unknowns: ['Model và hãng sản xuất là gì?', 'Kích thước đường kính ren?'] },
};
const kqTk = locDungSomHoi({ r1: r1ToanTruongKhai });
check('B1: toàn unknown trường khai (model/hãng/kích thước) -> KHÔNG dừng sớm',
  kqTk.duocDungSom === false && kqTk.lyDo === 'TOAN_UNKNOWN_TRUONG_KHAI', JSON.stringify(kqTk));

// (d) >= 2 giả thuyết nhưng unknown chung chung không tách tiêu chí phân nhóm/nhóm -> KHÔNG dừng sớm
const r1KhongTach = {
  hypotheses: [
    { heading4: '8536', subheading6: '853650', confidence: 70 },
    { heading4: '8536', subheading6: '853690', confidence: 60 },
  ],
  verify: { unknowns: ['Điện áp làm việc tối đa của sản phẩm?'] },
};
const kqKt = locDungSomHoi({ r1: r1KhongTach });
check('B1: unknown điện áp không tách giữa 853650 và 853690 -> KHÔNG dừng sớm',
  kqKt.duocDungSom === false && kqKt.lyDo === 'UNKNOWN_KHONG_TACH_UNG_VIEN', JSON.stringify(kqKt));

// (e) >= 2 giả thuyết và unknown thật sự tách tiêu chí phân biệt -> ĐƯỢC dừng sớm & gọt bỏ unknown trường khai thừa
const r1TachPn6 = {
  hypotheses: [
    { heading4: '8481', subheading6: '848120', confidence: 75 },
    { heading4: '8481', subheading6: '848180', confidence: 70 },
  ],
  verify: { unknowns: ['Model sản phẩm là gì?', 'Có dùng cho truyền động khí nén hoặc thủy lực không?'] },
};
const kqTach6 = locDungSomHoi({ r1: r1TachPn6 });
check('B1: 848120 vs 848180 + unknown khí nén/thủy lực -> ĐƯỢC dừng sớm & lọc bỏ câu model',
  kqTach6.duocDungSom === true && kqTach6.unknownsGiu.length === 1 && /khí nén|thủy lực/iu.test(kqTach6.unknownsGiu[0]),
  JSON.stringify(kqTach6));

const r1TachNhuaCaoSu = {
  hypotheses: [
    { heading4: '3926', subheading6: '392690', confidence: 75 },
    { heading4: '4016', subheading6: '401699', confidence: 70 },
  ],
  verify: { unknowns: ['Chất liệu chính làm bằng nhựa hay cao su?'] },
};
const kqTach2Nhom = locDungSomHoi({ r1: r1TachNhuaCaoSu });
check('B1: 392690 vs 401699 + unknown nhựa hay cao su -> ĐƯỢC dừng sớm',
  kqTach2Nhom.duocDungSom === true && kqTach2Nhom.unknownsGiu.length === 1, JSON.stringify(kqTach2Nhom));

const r1TachNguong = {
  hypotheses: [
    { heading4: '8501', subheading6: '850110', confidence: 72 },
    { heading4: '8501', subheading6: '850131', confidence: 68 },
  ],
  verify: { unknowns: ['Công suất định mức nhỏ hơn hay lớn hơn 37,5 W?'] },
};
const kqNguong = locDungSomHoi({ r1: r1TachNguong });
check('B1: 850110 vs 850131 + unknown ngưỡng 37,5 W -> ĐƯỢC dừng sớm',
  kqNguong.duocDungSom === true, JSON.stringify(kqNguong));

// (f) Chống ReDoS trên 5.000 token lặp
const t0 = Date.now();
const longU = 'kích thước '.repeat(5000);
laUnknownTruongKhai(longU);
const msRedos = Date.now() - t0;
check(`chống ReDoS 5.000 token lặp (< 200 ms, thực tế ${msRedos} ms)`, msRedos < 200);

// ── 3. Chạy vòng lặp thật với LLM giả: OFF/mac-dinh == origin/main, tat (B0), tach-ung-vien (B1) ───────────────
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
check('L1: cờ OFF/unset trùng SHA-256 với behavior origin/main (earlyExitHoi=true, rounds=1)',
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

// B1 (tach-ung-vien): >= 2 giả thuyết + unknown tách thật (khí nén/thủy lực) -> được dừng sớm, bỏ R2, loại bỏ câu model
const R1_VAN_TACH = {
  ...R1_VAN_TK,
  verify: {
    codes8: ['84812011', '84818099'],
    unknowns: ['Model van là gì?', 'Có dùng cho truyền động khí nén hoặc thủy lực không?'],
  },
};
const b1VanTach = await chay(HANG_VAN, R1_VAN_TACH, R2_VAN, { HS_CHE_DO_EARLY_EXIT_HOI: 'tach-ung-vien' });
check('B1: 848120 vs 848180 + unknown khí nén/thủy lực -> dừng sớm NEED_FACTS, girCalls=0, chỉ giữ câu tách',
  b1VanTach.girCalls === 0
  && b1VanTach.out.status === 'NEED_FACTS'
  && b1VanTach.gates.some((g) => g.earlyExitHoi === true)
  && (b1VanTach.out.nextAction?.questions || []).length === 1
  && /khí nén|thủy lực/iu.test(b1VanTach.out.nextAction?.questions?.[0]?.questionVi || ''),
  JSON.stringify({ gir: b1VanTach.girCalls, status: b1VanTach.out.status, qs: b1VanTach.out.nextAction?.questions }));

console.log(`test-3222-loc-dung-som-hoi: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
