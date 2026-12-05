// Đo L1 cho cờ HS_FACTS_KHACH (#2701 mục 3): chạy CÙNG bộ ca LLM giả, in sha256 của (prompt gửi LLM + phản hồi động cơ,
// đã bỏ trường thời gian). Chạy trên origin/main và trên nhánh với cờ tắt ⇒ hai mã băm phải trùng.
//   node scripts/do-bam-facts-khach.mjs            (cờ theo env)
//   HS_FACTS_KHACH=on node scripts/do-bam-facts-khach.mjs
import './test-isolate-data.mjs';
import crypto from 'crypto';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
const llmTier = require('../lib/llm-tier');
let script = []; let calls = [];
llmTier.callLLMJson = async (system, user) => {
  calls.push(user);
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user) : next, provider: 'stub', model: 'stub' };
};
console.error = () => {}; console.warn = () => {};
const { classify } = require('../lib/classify');

const FACTS_TPU = [
  { key: 'loaiNhua', labelVi: 'Loại nhựa', valueVi: 'TPU (polyurethane nhiệt dẻo)', evidence: 'Chất liệu: nhựa TPU, ghi trên trang sản phẩm và tem bao bì của nhà sản xuất — ảnh tem số 2, mục Material: TPU 100%' },
  { key: 'dangHang', labelVi: 'Dạng hàng', valueVi: 'vòng đàn hồi cắt sẵn, không phải sợi liên tục', evidence: '12000 sợi/kg, mỗi sợi là một vòng khép kín đường kính 25 mm' },
  { key: 'congDung', labelVi: 'Công dụng', valueVi: 'cột sản phẩm trong sản xuất điện tử', evidence: 'dùng để cột sản phẩm trong sản xuất, điện tử' },
];
const CA = [
  {
    ten: 'dây thun TPU — HOI kèm câu hỏi trùng dữ kiện khách',
    attrs: { tenHang: 'Dây thun TPU – T4024 (12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử)', facts: FACTS_TPU },
    steps: [
      { product: { nameVi: 'dây thun TPU', nameEn: 'TPU elastic band', purpose: 'cột sản phẩm', mechanism: 'cơ', material: 'TPU' }, hypotheses: [{ chapter: '39', heading4: '3926', subheading6: '392690', why: 'sản phẩm khác bằng plastic', confidence: 60 }], verify: { searchVi: ['dây thun nhựa'], codes8: ['39269099'], micQuery: null, unknowns: ['loại nhựa'] } },
      { decision: 'HOI', hs: '392690', confidence: 55, reason: 'cần xác nhận', basis: [], conditions: [], alternatives: [], questions: [{ fact: 'Loại nhựa', question: 'Loại nhựa của hàng là gì? (PE, PP, PVC…)' }, { fact: 'Kích thước mặt cắt', question: 'Kích thước mặt cắt ngang của sợi là bao nhiêu mm?' }] },
    ],
  },
  {
    ten: 'dao hái cau — CHOT, có facts',
    attrs: { tenHang: '加粗防电摘割槟榔刀伸缩杆加长12米铝合金', nameZh: '加粗防电摘割槟榔刀伸缩杆加长12米铝合金', specs: '用途: 用于摘取槟榔; 材质: 铝合金', facts: [{ key: 'chatLieu', labelVi: 'Chất liệu', valueVi: 'hợp kim nhôm', evidence: '材质: 铝合金' }] },
    steps: [
      { product: { nameVi: 'dao hái cau cán dài', nameEn: 'pole fruit picker knife', purpose: 'hái quả cau', mechanism: 'cơ-tay', material: 'hợp kim nhôm' }, hypotheses: [{ chapter: '82', heading4: '8201', subheading6: '820190', why: 'dụng cụ cầm tay nông nghiệp', confidence: 80 }], verify: { searchVi: ['dao hái cau'], codes8: ['82019000'], micQuery: null, unknowns: [] } },
      { decision: 'CHOT', hs: '82019000', confidence: 88, reason: 'dụng cụ cầm tay nông nghiệp', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'dùng hái cau', evidence: '用于摘取槟榔' }], conditions: [], alternatives: [], questions: [] },
    ],
  },
  {
    ten: 'động cơ DC 2,2 W — HOI, facts công suất',
    attrs: { tenHang: 'Động cơ điện một chiều 24V', facts: [{ key: 'congSuat', labelVi: 'Công suất', valueVi: '2,2 W', evidence: 'nhãn động cơ: 24V 2.2W' }, { key: 'loaiDongDien', labelVi: 'Loại dòng điện', valueVi: 'một chiều (DC)', evidence: 'DC 24V' }] },
    steps: [
      { product: { nameVi: 'động cơ điện một chiều', nameEn: 'DC motor', purpose: 'truyền động', mechanism: 'điện', material: 'thép' }, hypotheses: [{ chapter: '85', heading4: '8501', subheading6: '850110', why: 'động cơ ≤ 37,5 W', confidence: 60 }], verify: { searchVi: ['động cơ một chiều'], codes8: ['85011049'], micQuery: null, unknowns: ['công suất'] } },
      { decision: 'HOI', hs: '850110', confidence: 55, reason: 'cần công suất', basis: [], conditions: [], alternatives: [], questions: [{ fact: 'congSuat', question: 'Công suất của hàng là gì?' }, { fact: 'Số pha', question: '1 pha hay 3 pha?' }] },
    ],
  },
  {
    ten: 'không có facts — đường cũ',
    attrs: { tenHang: 'Đồ chơi súng ngón tay in 3D bằng nhựa', specs: 'Chất liệu: nhựa PLA' },
    steps: [
      { product: { nameVi: 'đồ chơi súng ngón tay', nameEn: 'finger gun toy', purpose: 'đồ chơi', mechanism: 'cơ-tay', material: 'nhựa PLA' }, hypotheses: [{ chapter: '95', heading4: '9503', subheading6: '950300', why: 'đồ chơi khác', confidence: 85 }], verify: { searchVi: ['đồ chơi nhựa'], codes8: ['95030099'], micQuery: null, unknowns: [] } },
      { decision: 'CHOT', hs: '95030099', confidence: 82, reason: 'đồ chơi khác', basis: [{ stream: 'SAN_PHAM', claim: 'bằng nhựa', evidence: 'nhựa PLA' }], conditions: [], alternatives: [], questions: [] },
    ],
  },
];

const BO_THOI_GIAN = new Set(['ms', 'phases', 'llmTungVong', 'r1Ms', 'gatherMs', 'llmMs', 'startedAt', 'ts', 'thoiGian', 'tongMs']);
const sach = (x) => JSON.parse(JSON.stringify(x, (k, v) => (BO_THOI_GIAN.has(k) || /Ms$/.test(k) ? undefined : v)));

export async function chayBo() {
  const ket = [];
  for (const c of CA) {
    script = c.steps.map((s) => (typeof s === 'object' ? structuredClone(s) : s));
    calls = [];
    const out = await classify(structuredClone(c.attrs), {});
    ket.push({ ten: c.ten, prompts: calls.slice(), out: sach(out) });
  }
  return ket;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const ket = await chayBo();
  const bam = crypto.createHash('sha256').update(JSON.stringify(ket)).digest('hex');
  for (const k of ket) console.log(`${k.ten}: status=${k.out.status} hs=${k.out.results?.[0]?.hs} missing=${(k.out.missing || []).length}`);
  console.log(`HS_FACTS_KHACH=${process.env.HS_FACTS_KHACH || '(trống)'} sha256=${bam}`);
}
