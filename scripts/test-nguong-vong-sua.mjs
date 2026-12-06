#!/usr/bin/env node
/**
 * Cổng máy cho ngưỡng "còn bao nhiêu ms mới mở vòng sửa / vòng giải trình sổ tay" (lib/engine-loop.js, cờ HS_NGAN_SACH_VONG_3).
 *
 * Vì sao: ngưỡng 80 s đặt 07/10/2026 khi ngân sách một món là 285 s. #1396 (17/11/2026) hạ ngân sách mặc định xuống 85 s mà
 * không ai đổi ngưỡng ⇒ vòng sửa không bao giờ chạy, sổ tay nêu nghi là ra NO_TIME ("hết giờ giả"). Lô ERP 05–06/12: 0/365 dòng
 * có vòng 3. Hai hằng số thời gian tuyệt đối không ràng nhau nên không cổng nào đỏ suốt 19 ngày.
 *
 * Không LLM thật (callLLMJson giả). ĐỎ khi:
 *   (a) cờ tắt mà ngưỡng khác 80.000 ms — hành vi main phải giữ nguyên khi chưa bật cờ;
 *   (b) cờ bật mà ngưỡng không nhỏ hơn BUDGET_MS_MAC_DINH − 30.000 ms;
 *   (c) BẤT BIẾN: trên cấu hình mặc định, khi cờ bật, BUDGET_MS_MAC_DINH − ngưỡng < 30.000 ms (ai đó hạ ngân sách hoặc nâng
 *       ngưỡng) ⇒ vòng sửa/giải trình sẽ không bao giờ chạy; hoặc mã còn so left() thẳng với hằng số thay vì ngưỡng đọc theo cờ;
 *   (d) ca chạy thật qua classifyLoop: vòng 1–2 đã tốn 40 s (còn 45 s), sổ tay nêu nghi → cờ tắt phải NO_TIME (như main),
 *       cờ bật phải gọi vòng giải trình; còn 20 s thì dù cờ bật vẫn không mở vòng mới.
 *
 * Phần ngưỡng tách từ PR #2719 (agy) — giữ đúng tên cờ và cách đọc cờ của PR đó.
 */
import './test-isolate-data.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of ['HS_NGAN_SACH_VONG_3', 'HS_CHOT_SOM_CO_KIEM', 'HS_CLASSIFY_FAST_FIRST', 'HS_SO_TAY', 'HS_TIM_TRUOC', 'HS_HO_SO', 'HS_FACTS_KHACH', 'CLASSIFY_BUDGET_MS']) delete process.env[k];

const llmTier = require('../lib/llm-tier.js');
const ozSearch = require('../lib/oz-precedent-search.js');
const micMod = require('../lib/mic-lookup.js');
const el = require('../lib/engine-loop.js');

let script = [];
let llmCalls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  llmCalls.push({ step: opts.step });
  const next = script.shift();
  if (!next) throw new Error('hết kịch bản LLM giả');
  return { json: JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};
ozSearch.searchOzByKeyword = async () => ({ items: [] });
micMod.micLookup = async () => ({ pages: [], cached: false });
console.error = () => {};
console.warn = () => {};

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name}${extra ? ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra).slice(0, 500)}` : ''}`); }
};

const DU_CHO_MOT_VONG_MS = 30000; // một vòng LLM cần chừng này mới có nghĩa (hanBuoc của vòng 1 cũng lấy 30 s làm sàn)
const { BUDGET_MS_MAC_DINH, RETRY_MIN_LEFT_MS, RETRY_MIN_LEFT_MS_VONG_3, nganSachVong3Bat, nguongVongSuaMs } = el;

// ── (a) Cờ tắt (mặc định) → ngưỡng 80.000 ms như main ───────────────────────────────────────────
check('(a) HS_NGAN_SACH_VONG_3 mặc định TẮT', nganSachVong3Bat() === false);
check('(a) cờ tắt → ngưỡng 80.000 ms (hành vi main không đổi)', nguongVongSuaMs() === 80000 && RETRY_MIN_LEFT_MS === 80000, { nguong: nguongVongSuaMs() });
for (const v of ['off', '0', 'false', '', 'shadow']) {
  process.env.HS_NGAN_SACH_VONG_3 = v;
  check(`(a) "${v}" = tắt → 80.000 ms`, !nganSachVong3Bat() && nguongVongSuaMs() === 80000);
}

// ── (b) Cờ bật → ngưỡng nhỏ hơn ngân sách mặc định trừ một vòng ─────────────────────────────────
for (const v of ['on', '1', 'true', 'yes', 'ON', ' on ']) {
  process.env.HS_NGAN_SACH_VONG_3 = v;
  check(`(b) "${v}" = bật → ngưỡng ${RETRY_MIN_LEFT_MS_VONG_3} ms < BUDGET_MS_MAC_DINH − 30.000`,
    nganSachVong3Bat() && nguongVongSuaMs() === RETRY_MIN_LEFT_MS_VONG_3 && nguongVongSuaMs() < BUDGET_MS_MAC_DINH - DU_CHO_MOT_VONG_MS,
    { nguong: nguongVongSuaMs(), BUDGET_MS_MAC_DINH });
}

// ── (c) BẤT BIẾN chống tái phát, cấu hình mặc định, cờ bật ───────────────────────────────────────
process.env.HS_NGAN_SACH_VONG_3 = 'on';
{
  const du = BUDGET_MS_MAC_DINH - nguongVongSuaMs();
  check('(c) BẤT BIẾN: cờ bật thì BUDGET_MS_MAC_DINH − ngưỡng ≥ 30.000 ms', du >= DU_CHO_MOT_VONG_MS,
    `BUDGET_MS_MAC_DINH=${BUDGET_MS_MAC_DINH} − ngưỡng=${nguongVongSuaMs()} = ${du} ms < ${DU_CHO_MOT_VONG_MS} ms: vòng sửa/giải trình sẽ không bao giờ chạy `
    + '(vòng 1 + vòng 2 không thể xong mà còn dư đủ ngưỡng). Hạ ngân sách thì hạ ngưỡng theo, hoặc ngược lại — xem lib/engine-loop.js.');
  const ma = readFileSync(new URL('../lib/engine-loop.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  const soThang = (ma.match(/left\(\)\s*(<|>=|>|<=)\s*RETRY_MIN_LEFT_MS/g) || []).length;
  check('(c) không chỗ nào so left() thẳng với hằng số RETRY_MIN_LEFT_MS*', soThang === 0, `${soThang} chỗ — phải so với ngưỡng đọc theo cờ (retryMinLeft), không thì cờ bật mà vòng sửa/giải trình vẫn không bao giờ chạy`);
  const soNguong = (ma.match(/left\(\)\s*(<|>=)\s*retryMinLeft\b/g) || []).length;
  check('(c) đủ 3 chỗ dùng ngưỡng đọc theo cờ (vòng > 2, giải trình sổ tay, chamTran)', soNguong === 3, { soNguong });
}
delete process.env.HS_NGAN_SACH_VONG_3;

// ── (d) Ca chạy qua classifyLoop với LLM giả: sổ tay nêu nghi khi còn 45 s ───────────────────────
const TEN = 'Máy tính công nghiệp dạng hộp không quạt, CPU Intel Core i5, RAM 8GB, ổ SSD 256GB, dùng điều khiển dây chuyền sản xuất';
const R1 = {
  product: { nameVi: 'Máy tính công nghiệp dạng hộp', nameEn: 'Industrial box PC', purpose: 'điều khiển dây chuyền sản xuất', mechanism: 'xử lý dữ liệu tự động', material: 'kim loại', form: 'hoàn chỉnh', evidence: {} },
  hypotheses: [{ chapter: '84', heading4: '8471', subheading6: '847150', why: 'bộ xử lý của máy xử lý dữ liệu tự động', confidence: 90 }],
  verify: { searchVi: ['máy tính công nghiệp'], codes8: ['84715090'], unknowns: [] },
};
const R2 = {
  decision: 'CHOT', hs: '84715090', confidence: 88, reason: 'Bộ xử lý của máy xử lý dữ liệu tự động, dòng 8471.50.90',
  basis: [{ stream: 'SAN_PHAM', claim: 'máy tính công nghiệp', evidence: 'Máy tính công nghiệp dạng hộp không quạt' }],
  conditions: [], alternatives: [], questions: [],
};
// Vòng giải trình: giữ mã, trả lời câu sổ tay hỏi bằng câu chép nguyên văn từ hồ sơ gốc.
const R3 = { ...R2, explanations: [{ gate: 'SO_TAY_LOAI_TRU', answer: 'Hàng là máy xử lý dữ liệu tự động có CPU, RAM, ổ SSD — không phải máy tính (calculator) nhóm 84.70.', evidence: 'CPU Intel Core i5, RAM 8GB, ổ SSD 256GB' }] };

async function chay({ co, conMs }) {
  if (co) process.env.HS_NGAN_SACH_VONG_3 = co; else delete process.env.HS_NGAN_SACH_VONG_3;
  process.env.HS_SO_TAY = 'full';
  script = [R1, R2, R3];
  llmCalls = [];
  try {
    const out = await el.classifyLoop({ tenHang: TEN }, { hanChotMs: Date.now() + conMs });
    return { status: out.status, hs: out.results?.[0]?.hs, rounds: out.engine?.rounds, llm: llmCalls.length, outcome: out.soTay?.outcome, nghi: (out.soTay?.challenges || []).map((c) => c.gate), daGiaiTrinh: (out.soTay?.giaiTrinh || []).length };
  } finally {
    delete process.env.HS_NGAN_SACH_VONG_3;
    delete process.env.HS_SO_TAY;
  }
}

{
  // Còn 45 s = vòng 1–2 đã tốn 40 s trên ngân sách 85 s (trung vị lô ERP 05–06/12: 41 s).
  const tat = await chay({ co: '', conMs: 45000 });
  check('(d) ca thử có sổ tay nêu nghi (điều kiện của ca)', tat.nghi.includes('SO_TAY_LOAI_TRU'), tat);
  check('(d) cờ TẮT, còn 45 s: không mở vòng giải trình → NO_TIME, 2 lượt LLM (như main)', tat.outcome === 'NO_TIME' && tat.rounds === 2 && tat.llm === 2 && tat.daGiaiTrinh === 0, tat);
  const bat = await chay({ co: 'on', conMs: 45000 });
  check('(d) cờ BẬT, còn 45 s: vòng giải trình ĐƯỢC GỌI (3 lượt LLM), không còn NO_TIME', bat.outcome !== 'NO_TIME' && bat.rounds === 3 && bat.llm === 3 && bat.daGiaiTrinh === 1, bat);
  check('(d) cờ BẬT: vòng giải trình không tự đổi mã của ca thử', bat.hs === tat.hs && bat.hs === '84715090', { tat: tat.hs, bat: bat.hs });
  const itGio = await chay({ co: 'on', conMs: 20000 });
  check('(d) CA NGƯỢC cờ BẬT, còn 20 s (< 25 s): vẫn không mở vòng mới → NO_TIME, 2 lượt LLM', itGio.outcome === 'NO_TIME' && itGio.rounds === 2 && itGio.llm === 2, itGio);
}

console.log(`\ntest-nguong-vong-sua: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
