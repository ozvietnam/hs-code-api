// HS_CA_TUONG_TU trong lib/engine-loop.js gather(): phiếu nhóm từ phán quyết EBTI theo product.nameEn — AI giả.
// Cờ tắt: gói vòng 2 và phản hồi y như cũ (không khối PHIẾU PHÁN QUYẾT, không dossier.caTuongTu, không phases.caTuongTuMs).
// Cờ bật: nhóm có phiếu được nạp chú giải (đứng sau giả thuyết vòng 1), gói có khối tham khảo, MÃ CHỌN KHÔNG ĐỔI (L3).
import './test-isolate-data.mjs';
import crypto from 'node:crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.CLASSIFY_BUDGET_MS = '285000'; // máy bận: lần chạy đầu nạp dữ liệu nguội hết giờ thì động cơ bỏ lượt AI sau, hai lần chạy lệch nhau
for (const k of ['HS_CA_TUONG_TU']) delete process.env[k];
const llmTier = require('../lib/llm-tier');
let script = []; let calls = [];
llmTier.callLLMJson = async (system, user) => {
  calls.push({ round: system.startsWith('VÒNG 1') ? 1 : 2, user });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user) : next, provider: 'stub', model: 'stub' };
};
console.error = () => {}; console.warn = () => {};
const { classify } = require('../lib/classify');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };
const run = async (attrs, steps) => { script = steps; calls = []; return classify(attrs, {}); };
const bam = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

// Ốp điện thoại: vòng 1 chỉ nghĩ tới 4202 (hộp/bao), phán quyết EU kéo thêm 3926.
const R1_OP = {
  product: { nameVi: 'ốp lưng điện thoại', nameEn: 'smartphone case of plastics with magnets', nameZh: '手机壳', purpose: 'bảo vệ điện thoại', mechanism: 'không áp dụng', material: 'nhựa', form: 'hoàn chỉnh', evidence: {} },
  hypotheses: [{ chapter: '42', heading4: '4202', subheading6: '420232', why: 'bao đựng đồ cá nhân', confidence: 60 }],
  verify: { searchVi: ['ốp lưng điện thoại'], codes8: ['42023290'], micQuery: null, unknowns: [] },
};
const CHOT = { decision: 'CHOT', hs: '42023290', confidence: 70, reason: 'bao đựng', basis: [{ stream: 'SAN_PHAM', claim: 'ốp điện thoại', evidence: '手机壳' }], conditions: [], alternatives: [], questions: [] };
const OP = { tenHang: '手机壳 磁吸 塑料', nameZh: '手机壳 磁吸 塑料', specs: '材质: 塑料' };

const rTat = await run(OP, [R1_OP, CHOT]);
const goiTat = calls.filter((c) => c.round === 2).map((c) => c.user).join('\n');
check('cờ tắt: không khối PHIẾU PHÁN QUYẾT EU', !/PHIẾU PHÁN QUYẾT EU/.test(goiTat));
check('cờ tắt: không dossier.caTuongTu, không phases.caTuongTuMs', !('caTuongTu' in (rTat.dossier || {})) && !('caTuongTuMs' in (rTat.engine?.phases || {})), JSON.stringify(Object.keys(rTat.engine?.phases || {})));

process.env.HS_CA_TUONG_TU = 'on';
const rBat = await run(OP, [R1_OP, CHOT]);
const goiBat = calls.filter((c) => c.round === 2).map((c) => c.user).join('\n');
check('cờ bật: gói vòng 2 có khối PHIẾU PHÁN QUYẾT EU ghi rõ chỉ tham khảo', /PHIẾU PHÁN QUYẾT EU/.test(goiBat) && /CHỈ THAM KHẢO/.test(goiBat));
check('cờ bật: nhóm 3926 từ phiếu được nạp chú giải (NHÓM 3926 trong gói)', /NHÓM 3926/.test(goiBat), '');
check('cờ bật: dossier.caTuongTu có nhom4 chứa 3926, phases.caTuongTuMs là số', (rBat.dossier?.caTuongTu?.nhom4 || []).some((g) => g.ma === '3926') && Number.isFinite(rBat.engine?.phases?.caTuongTuMs), JSON.stringify(rBat.dossier?.caTuongTu));
check('cờ bật: trạng thái và mã kết quả KHÔNG ĐỔI so với cờ tắt (tín hiệu không quyết định — L3)', rBat.status === rTat.status && JSON.stringify((rBat.results || []).map((x) => x.hs)) === JSON.stringify((rTat.results || []).map((x) => x.hs)), JSON.stringify([rTat.status, rBat.status, (rTat.results || []).map((x) => x.hs), (rBat.results || []).map((x) => x.hs)]));

// Ca ngược: vòng 1 không có nameEn ⇒ cờ bật cũng không chạy (không đoán từ tiếng Việt).
const R1_KHONG_EN = { ...R1_OP, product: { ...R1_OP.product, nameEn: '' } };
await run(OP, [R1_KHONG_EN, CHOT]);
const goiKhongEn = calls.filter((c) => c.round === 2).map((c) => c.user).join('\n');
check('ca ngược: thiếu nameEn ⇒ không khối phiếu dù cờ bật', !/PHIẾU PHÁN QUYẾT EU/.test(goiKhongEn));

// Ca ngược: đổi một dữ kiện (tên tiếng Anh) ⇒ phiếu đổi theo (không phải hằng số).
const R1_TAI_NGHE = { ...R1_OP, product: { ...R1_OP.product, nameEn: 'wireless earbuds bluetooth' } };
const rTaiNghe = await run(OP, [R1_TAI_NGHE, CHOT]);
check('ca ngược: tên tiếng Anh khác ⇒ phiếu khác (8518 thay 3926)', (rTaiNghe.dossier?.caTuongTu?.nhom4 || [])[0]?.ma === '8518', JSON.stringify(rTaiNghe.dossier?.caTuongTu?.nhom4));

// Cờ tắt lại ⇒ gói vòng 2 trùng byte với lần tắt đầu (nút quay lui thật).
delete process.env.HS_CA_TUONG_TU;
await run(OP, [R1_OP, CHOT]);
const goiTat2 = calls.filter((c) => c.round === 2).map((c) => c.user).join('\n');
check('tắt lại: gói vòng 2 trùng byte lần tắt đầu', bam(goiTat2) === bam(goiTat), `${bam(goiTat)} / ${bam(goiTat2)}`);

console.log(`\ntest-engine-loop-ca-tuong-tu: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
