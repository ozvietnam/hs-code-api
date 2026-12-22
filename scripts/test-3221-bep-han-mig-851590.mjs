#!/usr/bin/env node
/**
 * Kiểm thử #3221 (MIG contact tip 851590 -> 85159090 & RK3566 embedded board).
 * Ba cờ mặc định TẮT (L1 / L3 + ADR-0005):
 *   - HS_LOC_UNKNOWNS_EARLY_HOI (3a)
 *   - HS_TU_TRA_LOI_DONG8       (3b)
 *   - HS_TACH_TRUONG_KHAI_HOI   (3c)
 *
 * Thuần tất định, 0 LLM thật, 0 mạng, 0 dữ liệu riêng tư.
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.CLASSIFY_BUDGET_MS = '285000';

const llmTier = require('../lib/llm-tier.js');
const ozSearch = require('../lib/oz-precedent-search.js');
ozSearch.searchOzByKeyword = async () => ({ items: [] });

const engine = require('../lib/engine-loop.js');
const soTayGates = require('../lib/so-tay-gates.js');
const compliance = require('../lib/compliance-data.js');
const declFields = require('../lib/declaration-fields.js');
const hoiTheoSoTay = require('../lib/hoi-theo-so-tay.js');
const hopDongCauHoi = require('../lib/hop-dong-cau-hoi.js');
const { kiemBatBienTrangThai } = require('../lib/bang-trang-thai-phan-loai.js');
const { mapClassifyPayloadGon } = require('../lib/tax-mapper.js');
const { boMachDaGanLinhKien, locUnknownsEarlyHoi } = require('../lib/loc-unknowns-early-hoi.js');

const ALL_NEW_FLAGS = ['HS_LOC_UNKNOWNS_EARLY_HOI', 'HS_TU_TRA_LOI_DONG8', 'HS_TACH_TRUONG_KHAI_HOI'];
const PROD_BASE_ENV = {
  HS_SO_TAY: 'full',
  HS_HOI_THEO_SO_TAY: 'on',
  HS_CHAN_CHOT_DONG_HOI_R1: 'on',
  HS_CHOT_SOM_CO_KIEM: 'on',
};

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}: ${err?.message || err}`);
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}: ${err?.message || err}`);
  }
}

const xoaTruongThoiGian = (val) => {
  if (Array.isArray(val)) return val.map(xoaTruongThoiGian);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (['ms', 'r1Ms', 'gatherMs', 'llmMs', 'llmTungVong', 'b1bMs', 'timWebMs', 'embedMs', 'doThiMs', 'timTruocMs'].includes(k)) continue;
      out[k] = xoaTruongThoiGian(v);
    }
    return out;
  }
  return val;
};
const sha256 = (obj) => crypto.createHash('sha256').update(JSON.stringify(xoaTruongThoiGian(obj))).digest('hex');

async function chayLoop(raw, r1, r2, env = {}) {
  const saved = {};
  const merged = { ...PROD_BASE_ENV, ...env };
  for (const k of [...ALL_NEW_FLAGS, ...Object.keys(merged)]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(merged)) {
    if (v != null) process.env[k] = v;
  }
  const origCall = llmTier.callLLMJson;
  let r1Calls = 0;
  let r2Calls = 0;
  llmTier.callLLMJson = async (sys, user, opts) => {
    if (r1Calls === 0 || opts?.step === 'understand' || String(sys).startsWith('VÒNG 1')) {
      r1Calls += 1;
      return { json: JSON.parse(JSON.stringify(r1)), provider: 'stub-r1' };
    }
    r2Calls += 1;
    return { json: JSON.parse(JSON.stringify(r2)), provider: 'stub-r2' };
  };
  try {
    const out = await engine.classifyLoop(raw, { debug: true, allowMic: false });
    return { out, r1Calls, r2Calls };
  } finally {
    llmTier.callLLMJson = origCall;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

function voiCo(env, fn) {
  const saved = {};
  for (const k of [...ALL_NEW_FLAGS, ...Object.keys(env)]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(env)) {
    if (v != null) process.env[k] = v;
  }
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

const MIG_RAW = {
  tenHang: 'Bép hàn (đầu tiếp xúc dẫn dây hàn), linh kiện dùng cho máy hàn MIG, bằng đồng đỏ, kích thước M6x40x1.0mm, hiệu EOM, mới 100%',
  specs: '40*1.0 紫铜精车 8.8 级（10个',
};
const MIG_TEXT = `${MIG_RAW.tenHang}\n${MIG_RAW.specs}`;
const MIG_R1 = {
  product: {
    nameVi: 'Bép hàn (đầu tiếp xúc dẫn dây hàn)',
    nameEn: 'MIG contact tip',
    purpose: 'linh kiện dùng cho máy hàn MIG',
    material: 'đồng đỏ',
    form: 'bộ phận',
    evidence: { purpose: 'linh kiện dùng cho máy hàn MIG', material: 'bằng đồng đỏ' },
  },
  hypotheses: [{ chapter: '85', heading4: '8515', subheading6: '851590', why: 'bộ phận máy hàn', confidence: 90 }],
  verify: {
    searchVi: ['bép hàn MIG'],
    codes8: ['85159090', '85159010'],
    unknowns: ['Xác định rõ bép hàn này dùng cho súng hàn MIG loại làm mát bằng khí hay nước (nếu cần thiết cho phân loại chi tiết hơn, dù mã 851590 thường gộp chung)'],
  },
};
const MIG_R2_HOI = {
  decision: 'HOI', hs: '851590', confidence: 65, reason: 'bép hàn dùng cho máy hàn MIG',
  basis: [{ stream: 'SAN_PHAM', claim: 'dùng cho máy hàn MIG', evidence: 'linh kiện dùng cho máy hàn MIG' }],
  conditions: [], alternatives: [], questions: [],
};

const RK_RAW = {
  tenHang: 'Bo mạch chủ nhúng chưa lắp vỏ. Trên bo có SoC RK3566 4 nhân, RAM 2GB, eMMC 16GB, chạy Android 11/Linux. Cổng ra hình LVDS/HDMI/eDP; giao tiếp USB, RS232/RS485, GPIO, I2C, Ethernet; có WiFi và đế cắm module 4G.',
};
const makeRkR1 = (h4, hs6, unknowns) => ({
  product: { nameVi: 'Bo mạch chủ nhúng RK3566', purpose: 'bo mạch xử lý dữ liệu nhúng', material: 'PCB gắn linh kiện', form: 'bo mạch', evidence: {} },
  hypotheses: [
    { chapter: h4.slice(0, 2), heading4: h4, subheading6: hs6, confidence: 75 },
    { chapter: '84', heading4: '8471', subheading6: '847150', confidence: 20 },
    { chapter: '84', heading4: '8473', subheading6: '847330', confidence: 15 },
  ],
  verify: { searchVi: ['bo mạch chủ nhúng RK3566'], codes8: ['84715090', '84733010'], unknowns },
});
const RK_R2_8471 = {
  decision: 'HOI', hs: '847150', confidence: 80, reason: 'Bo mạch chủ nhúng có SoC RK3566, RAM, eMMC, chạy Android/Linux',
  basis: [{ stream: 'SAN_PHAM', claim: 'bo mạch chủ nhúng', evidence: 'Bo mạch chủ nhúng' }],
  conditions: [], alternatives: [{ hs: '84733010', whyNot: 'có đủ CPU, RAM, lưu trữ và OS theo Chú giải 6(A) Chương 84' }], questions: [],
};
const RK_R2_8534 = {
  decision: 'CHOT', hs: '85340090', confidence: 70, reason: 'mạch in',
  basis: [{ stream: 'SAN_PHAM', claim: 'bo mạch', evidence: 'Bo mạch chủ nhúng' }],
  conditions: [], alternatives: [], questions: [],
};

// ── A. Mặc định TẮT & bất biến sha256 ──
check('A1. Ba cờ mới mặc định TẮT', () => {
  voiCo({}, () => {
    assert.equal(engine.batLocUnknownsEarlyHoi(), false);
    assert.equal(soTayGates.batTuTraLoiDong8(), false);
    assert.equal(compliance.batTachTruongKhaiHoi(), false);
  });
});

await checkAsync('A2. Cờ TẮT (trống vs off) cho sha256 trùng khít 100 phần trăm trên MIG + RK3566', async () => {
  const unset = await chayLoop(MIG_RAW, MIG_R1, MIG_R2_HOI, {});
  const off = await chayLoop(MIG_RAW, MIG_R1, MIG_R2_HOI, {
    HS_LOC_UNKNOWNS_EARLY_HOI: 'off', HS_TU_TRA_LOI_DONG8: 'off', HS_TACH_TRUONG_KHAI_HOI: 'off',
  });
  assert.equal(unset.out.status, 'NEED_FACTS');
  assert.equal(unset.out.results[0].hs, '851590');
  assert.equal(unset.r2Calls, 0);
  assert.equal(sha256(unset.out), sha256(off.out));

  const rkUnset = await chayLoop(RK_RAW, makeRkR1('8534', '853400', ['Đã lắp đủ linh kiện chưa']), RK_R2_8471, {});
  const rkOff = await chayLoop(RK_RAW, makeRkR1('8534', '853400', ['Đã lắp đủ linh kiện chưa']), RK_R2_8471, {
    HS_LOC_UNKNOWNS_EARLY_HOI: 'off', HS_TU_TRA_LOI_DONG8: 'off', HS_TACH_TRUONG_KHAI_HOI: 'off',
  });
  assert.equal(rkUnset.out.results[0].hs, '853400');
  assert.equal(sha256(rkUnset.out), sha256(rkOff.out));
});

// ── B. Kiểm từng cờ độc lập ──
await checkAsync('B1. Chỉ bật 3a (HS_LOC_UNKNOWNS_EARLY_HOI): MIG lọc unknown thừa, leo R2', async () => {
  const loc = locUnknownsEarlyHoi({
    r1: { ...MIG_R1, verify: { ...MIG_R1.verify, unknowns: ['Máy hàn MIG thuộc mã nào, có chuyên dùng riêng cho máy hàn thuộc 85.15 không?'] } },
    groundedText: MIG_TEXT,
    loadSoTay: soTayGates.loadSoTay,
  });
  assert.equal(loc.conLai.length, 0);
  assert.equal(loc.daBo[0].lyDo, 'DA_CO_MAY_DICH_2B');
  const res = await chayLoop(MIG_RAW, MIG_R1, MIG_R2_HOI, { HS_LOC_UNKNOWNS_EARLY_HOI: 'on' });
  assert.equal(res.r2Calls, 1);
  assert.ok((res.out.engine?.gates || []).some((g) => g.locUnknownsEarlyHoi === true));
});

check('B2. Chỉ bật 3b (HS_TU_TRA_LOI_DONG8): chotDong8 giải 851590 -> 85159090 kèm trich/nguon/bangChung', () => {
  voiCo({ HS_TU_TRA_LOI_DONG8: 'on' }, () => {
    const cd = soTayGates.chotDong8({ hs: '851590', productText: MIG_TEXT, groundedText: MIG_TEXT });
    assert.equal(cd.ketQua, 'LOAI_KHAC');
    assert.equal(cd.hs, '85159090');
    assert.ok(Array.isArray(cd.cauTuTraLoi) && cd.cauTuTraLoi.length === 3, JSON.stringify(cd));
    for (const q of ['la_8515902', 'la_85159010', 'la_85159021']) {
      const m = cd.cauTuTraLoi.find((x) => x.khoa === q);
      assert.ok(m && m.traLoi === 'Không' && m.nguon && m.trich && /máy hàn MIG/i.test(m.bangChung), JSON.stringify(cd.cauTuTraLoi));
    }
  });
});

check('B3. Chỉ bật 3c (HS_TACH_TRUONG_KHAI_HOI): không đòi power/voltage cho 851590, vẫn đòi cho 85153100', () => {
  voiCo({}, () => {
    const offSpec = compliance.getDeclarationFieldSpec('85159090', { rawCode: '85159090' });
    assert.ok(offSpec.required.some((f) => f.key === 'power'));
  });
  voiCo({ HS_TACH_TRUONG_KHAI_HOI: 'on' }, () => {
    const partSpec = compliance.getDeclarationFieldSpec('85159090', { rawCode: '85159090' });
    assert.ok(partSpec && partSpec.required.length > 0, 'parts-fallback không được để required rỗng');
    assert.equal(partSpec.source, 'parts-fallback');
    assert.equal(partSpec.required.some((f) => ['power', 'voltage', 'machineFunction'].includes(f.key)), false, JSON.stringify(partSpec.required));
    for (const k of ['application', 'material', 'dimensions', 'modelNumber']) {
      assert.ok(partSpec.required.some((f) => f.key === k), `thiếu trường bộ phận ${k}`);
    }
    assert.match(String(partSpec.noteVi || ''), /bộ phận máy/iu);
    const partMissing = declFields.missingStructured('851590', MIG_RAW);
    assert.equal(partMissing.some((f) => ['power', 'voltage', 'machineFunction'].includes(f.key)), false);
    const machSpec = compliance.getDeclarationFieldSpec('85153100', { rawCode: '85153100' });
    assert.ok(machSpec.required.some((f) => f.key === 'power'));
    assert.ok(machSpec.required.some((f) => f.key === 'voltage'));
    assert.ok(machSpec.required.some((f) => f.key === 'machineFunction'));
    const fanPart = compliance.getDeclarationFieldSpec('84149029', { rawCode: '84149029' });
    assert.equal(fanPart.source, 'parts-fallback');
    assert.equal(fanPart.required.some((f) => ['power', 'voltage', 'flowRate'].includes(f.key)), false);
    assert.ok(fanPart.required.some((f) => f.key === 'application'));
    const g8479Part = compliance.getDeclarationFieldSpec('84799090', { rawCode: '84799090' });
    assert.equal(g8479Part.source, 'parts-fallback');
    assert.ok(g8479Part.required.length >= 4 && g8479Part.required.some((f) => f.key === 'modelNumber'));
  });
});

// ── C. Cả 3 cờ BẬT — 2 ca đích của #3221 ──
const ALL_ON = {
  HS_LOC_UNKNOWNS_EARLY_HOI: 'on',
  HS_TU_TRA_LOI_DONG8: 'on',
  HS_TACH_TRUONG_KHAI_HOI: 'on',
};

await checkAsync('C1. Ca 1 (bép hàn MIG): 85159090, REVIEW, 0 câu hỏi, hợp đồng + batBien đạt', async () => {
  const { out, r2Calls } = await chayLoop(MIG_RAW, MIG_R1, MIG_R2_HOI, ALL_ON);
  assert.equal(r2Calls, 1);
  assert.equal(out.status, 'REVIEW', JSON.stringify({ status: out.status, q: out.nextAction?.questions }));
  assert.equal(out.trangThaiPhanLoai, 'CAN_XAC_NHAN');
  assert.equal(out.dossier?.decision, 'DE_XUAT');
  assert.equal(out.results[0].hs, '85159090');
  assert.equal(out.nextAction?.type, 'USER_CONFIRM');
  assert.equal((out.nextAction?.questions || []).length, 0);
  assert.equal(out.missingStructured.some((f) => ['power', 'voltage', 'machineFunction'].includes(f.key)), false);
  assert.ok(out.soTay?.chotDong?.cauTuTraLoi?.length === 3, JSON.stringify(out.soTay?.chotDong));
  assert.equal(kiemBatBienTrangThai(out).dat, true, JSON.stringify(kiemBatBienTrangThai(out)));
  const gon = mapClassifyPayloadGon(hopDongCauHoi.ganHopDongCauHoi(out, { attrs: MIG_RAW, body: MIG_RAW }));
  assert.equal(gon.status, 'REVIEW');
  assert.equal(gon.results[0].hs, '85159090');
});

await checkAsync('C2. Ca 2 (bo mạch RK3566): cả 3 xuất phát điểm (847150/853400/847330) đều leo R2, không ra 8534, 0 câu hỏi', async () => {
  const starts = [
    ['8471', '847150', ['Sơ đồ chân pinout V01', 'Module 4G có kèm không', 'Chứng nhận WiFi/4G']],
    ['8534', '853400', ['Đã lắp đủ linh kiện chưa', 'Kích thước, trọng lượng']],
    ['8473', '847330', ['Ứng dụng cuối cùng', 'Model, nhà sản xuất', 'Nguồn điện, công suất']],
  ];
  const hs4Out = [];
  for (const [h4, hs6, unks] of starts) {
    const r = await chayLoop(RK_RAW, makeRkR1(h4, hs6, unks), RK_R2_8471, ALL_ON);
    assert.ok(r.r2Calls >= 1, `${hs6} phải leo R2`);
    assert.notEqual(String(r.out.results[0].hs).slice(0, 4), '8534', `${hs6} không được ra 8534`);
    assert.equal(r.out.status, 'REVIEW', `${hs6} -> ${JSON.stringify({ status: r.out.status, q: r.out.nextAction?.questions })}`);
    assert.equal(r.out.results[0].hs, '84715090');
    assert.equal((r.out.nextAction?.questions || []).length, 0);
    hs4Out.push(r.out.results[0].hs.slice(0, 4));
  }
  assert.equal(new Set(hs4Out).size, 1, `3 lượt phải cùng nhóm 4 số: ${hs4Out}`);

  // Cổng gates() chặn cứng 8534 khi bo đã gắn linh kiện chủ động
  const gBlock = await voiCo(ALL_ON, async () => {
    const g = engine.gates(RK_R2_8534, { source: RK_RAW.tenHang, productText: RK_RAW.tenHang, gathered: { headings: ['8534', '8471', '8473'] }, machinery: true, round: 2 });
    return g;
  });
  assert.ok(gBlock.blocks.some((b) => b.gate === 'SO_TAY_8534_DA_GAN_LINH_KIEN'), JSON.stringify(gBlock.blocks));

  // 84733010 "Tấm mạch in đã lắp ráp" được tự trả lời "Có" từ bằng chứng gốc
  voiCo(ALL_ON, () => {
    const cd73 = soTayGates.chotDong8({ hs: '847330', productText: RK_RAW.tenHang, groundedText: RK_RAW.tenHang });
    assert.equal(cd73.ketQua, 'CHOT');
    assert.equal(cd73.hs, '84733010');
    assert.ok(cd73.cauTuTraLoi?.some((x) => x.khoa === 'la_84733010' && x.traLoi === 'Có'));
  });
});

// ── D. Ca ngược & chống suy diễn sai (bắt buộc giữ NEED_FACTS) ──
check('D1. Bép hàn chung chung (không có "MIG") và không nêu máy -> vẫn phải hỏi', () => {
  voiCo(ALL_ON, () => {
    const generic = 'Bép hàn bằng đồng đỏ, linh kiện dùng cho máy hàn';
    const cd1 = soTayGates.chotDong8({ hs: '851590', productText: generic, groundedText: generic });
    assert.notEqual(cd1.ketQua, 'LOAI_KHAC');
    assert.notEqual(cd1.ketQua, 'CHOT');
    const noMac = 'Bép hàn bằng đồng đỏ kích thước M6x40x1.0mm';
    const cd2 = soTayGates.chotDong8({ hs: '851590', productText: noMac, groundedText: noMac });
    assert.notEqual(cd2.ketQua, 'LOAI_KHAC');
    assert.notEqual(cd2.ketQua, 'CHOT');
  });
});

check('D2. Dòng anh em dương tính 851590: máy hàn sóng -> 85159021; hồ quang biến thế -> 85159010', () => {
  voiCo(ALL_ON, () => {
    const song = 'Bộ phận dùng cho máy hàn sóng trên tấm mạch in';
    const cdSong = soTayGates.chotDong8({ hs: '851590', productText: song, groundedText: song });
    assert.equal(cdSong.ketQua, 'CHOT');
    assert.equal(cdSong.hs, '85159021');
    const bThe = 'Kìm hàn dùng cho máy hàn hồ quang điện xoay chiều, kiểu biến thế';
    const cdBt = soTayGates.chotDong8({ hs: '851590', productText: bShort(bThe), groundedText: bShort(bThe) });
    assert.equal(cdBt.ketQua, 'CHOT');
    assert.equal(cdBt.hs, '85159010');
  });
});
function bShort(s) { return s; }

check('D3. Bảo vệ bẫy 850110 (viện dẫn mã HS) và 830140 (TEN_LOAI chung chung)', () => {
  voiCo(ALL_ON, () => {
    const motor = 'Động cơ điện 15W dùng cho nồi cơm điện';
    const cdM = soTayGates.chotDong8({ hs: '850110', productText: motor, groundedText: motor });
    assert.notEqual(cdM.ketQua, 'LOAI_KHAC');
    assert.ok(!(cdM.cauTuTraLoi || []).some((x) => x.dong === '85011021' && x.traLoi === 'Không'));
    const lock = 'Ổ khoá bằng kim loại cơ bản';
    const cdL = soTayGates.chotDong8({ hs: '830140', productText: lock, groundedText: lock });
    assert.notEqual(cdL.ketQua, 'LOAI_KHAC');
    assert.ok(!(cdL.cauTuTraLoi || []).some((x) => x.dong === '83014020' && x.traLoi === 'Không'));
  });
});

await checkAsync('D4. Giác hút SMC (#1384) giữ NEED_FACTS khi có unknowns thật (locUnknownsEarlyHoi giữ nguyên unknown)', async () => {
  const raw = { tenHang: 'giác hút chân không smc zp-905-08eu' };
  const r1 = {
    product: { nameVi: 'giác hút chân không SMC', purpose: 'hút chi tiết', material: 'cao su', evidence: {} },
    hypotheses: [{ chapter: '40', heading4: '4016', subheading6: '401699', confidence: 78 }],
    verify: { searchVi: ['giác hút SMC'], codes8: ['40169999'], unknowns: ['Cơ cấu tạo chân không (bơm điện gắn liền hay dùng nguồn khí nén ngoài)?'] },
  };
  const loc = locUnknownsEarlyHoi({ r1, groundedText: raw.tenHang, loadSoTay: soTayGates.loadSoTay });
  assert.equal(loc.conLai.length, 1);
  assert.equal(loc.daBo.length, 0);
  // Khi HS_SO_TAY=off + HS_CHOT_SOM_CO_KIEM=off (đúng cấu hình test #1384 trong test-engine-loop-early-hoi.mjs:71),
  // cả 3 cờ mới BẬT vẫn phải giữ earlyExitHoi=true và NEED_FACTS.
  const { out, r2Calls } = await chayLoop(raw, r1, { decision: 'HOI', hs: '401699', confidence: 50, reason: 'thiếu cơ cấu', basis: [], conditions: [], alternatives: [], questions: [{ fact: 'cơ cấu', question: 'Bơm điện hay khí nén ngoài?' }] }, { ...ALL_ON, HS_SO_TAY: 'off', HS_CHOT_SOM_CO_KIEM: 'off' });
  assert.equal(out.status, 'NEED_FACTS');
  assert.equal(r2Calls, 0);
  assert.ok((out.engine?.gates || []).some((g) => g.earlyExitHoi === true));
});

await checkAsync('D5. Bo mạch trần chưa gắn linh kiện (#1384) giữ 853400 NEED_FACTS', async () => {
  assert.equal(boMachDaGanLinhKien('bo mạch điện tử chưa lắp ráp đầy đủ linh kiện'), false);
  assert.equal(boMachDaGanLinhKien(RK_RAW.tenHang), true);
  const raw = { tenHang: 'bo mạch điện tử chưa lắp ráp đầy đủ linh kiện' };
  const r1 = {
    product: { nameVi: raw.tenHang, purpose: '', material: '', evidence: {} },
    hypotheses: [{ chapter: '85', heading4: '8534', subheading6: '853400', confidence: 95 }],
    verify: { searchVi: ['bo mạch'], codes8: ['85340010'], unknowns: ['Mạch in một mặt, hai mặt hay nhiều lớp?'] },
  };
  const { out, r2Calls } = await chayLoop(raw, r1, RK_R2_8534, ALL_ON);
  assert.equal(out.status, 'NEED_FACTS');
  assert.equal(out.results[0].hs, '853400');
  assert.equal(r2Calls, 0);
});

await checkAsync('D6. Van điện từ khí nén 5/2 vẫn leo 848120 (HS_CHOT_SOM_CO_KIEM)', async () => {
  const raw = { tenHang: 'Van điện từ khí nén 5/2 thân nhôm, cổng ren 1/4 inch, dùng điều khiển xi lanh khí nén' };
  const r1 = {
    product: { nameVi: 'van điện từ khí nén 5/2', purpose: 'điều khiển xi lanh khí nén', material: 'nhôm', evidence: {} },
    hypotheses: [{ chapter: '84', heading4: '8481', subheading6: '848180', confidence: 90 }],
    verify: { searchVi: ['van điện từ khí nén 5/2'], codes8: ['84818099'], unknowns: ['Áp suất vận hành và lưu lượng'] },
  };
  const { out } = await chayLoop(raw, r1, { decision: 'HOI', hs: '848120', confidence: 65, reason: 'van', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(out.status, 'NEED_FACTS');
  assert.ok(String(out.results[0].hs).startsWith('848120'), JSON.stringify(out.results[0]));
});

check('D7. Cổng chống ReDoS (< 2000 ms trên chuỗi 40.000 ký tự)', () => {
  const adv = 'bo mạch '.repeat(5000);
  const t0 = Date.now();
  boMachDaGanLinhKien(adv);
  locUnknownsEarlyHoi({ r1: MIG_R1, groundedText: adv, loadSoTay: soTayGates.loadSoTay });
  assert.ok(Date.now() - t0 < 2000);
});

await checkAsync('D8. hoiTheoSoTay tách TRUONG_KHAI: giữ NEED_FACTS nếu còn mã 6 số chưa giải dòng, nâng REVIEW nếu mã 8 số sạch', async () => {
  voiCo({ ...ALL_ON, HS_HOI_THEO_SO_TAY: 'on' }, () => {
    const out6 = {
      status: 'NEED_FACTS',
      results: [{ hs: '851590', confidence: 60 }],
      nextAction: { type: 'ASK_USER', questions: [{ questionVi: 'Dùng cho máy hàn loại nào?' }] },
      missing: ['Dùng cho máy hàn loại nào?'],
      missingStructured: declFields.missingStructured('851590', { tenHang: 'Bép hàn đồng' }),
      dossier: { product: { nameVi: 'Bép hàn đồng' }, hypotheses: [{ heading4: '8515', subheading6: '851590' }] },
      antiPatternWarnings: [],
      girRulesApplied: [],
    };
    const kq6 = hoiTheoSoTay.apDung(out6, { rawAttrs: { tenHang: 'Bép hàn đồng' } });
    assert.equal(kq6.status, 'NEED_FACTS');
    assert.ok(kq6.nextAction.questions.every((q) => q.loai !== 'TRUONG_KHAI'));

    const out8TruongKhai = {
      status: 'NEED_FACTS',
      results: [{ hs: '85159090', confidence: 80, duKien: true }],
      nextAction: {
        type: 'ASK_USER',
        questions: [{ loai: 'TRUONG_KHAI', canCu: 'truong-khai-nhom', khoa: 'power', questionVi: 'Công suất của hàng là gì? (W, kW, HP)' }],
      },
      missing: ['Công suất của hàng là gì? (W, kW, HP)'],
      missingStructured: [{ key: 'power', labelVi: 'Công suất', required: true, heading: '8515', questionVi: 'Công suất của hàng là gì? (W, kW, HP)' }],
      dossier: {
        product: { nameVi: 'Bép hàn MIG' },
        hypotheses: [{ heading4: '8515', subheading6: '851590' }],
        declarationOptions: [{ hs: '85159090', ruiRo: 'CAO', ruiRoVi: 'cần dữ kiện' }],
      },
      antiPatternWarnings: [],
      girRulesApplied: [],
    };
    const kq8 = hoiTheoSoTay.apDung(out8TruongKhai, { rawAttrs: MIG_RAW });
    assert.equal(kq8.status, 'REVIEW');
    assert.equal(kq8.nextAction?.type, 'USER_CONFIRM');
    assert.equal((kq8.missing || []).length, 0);
    assert.equal(kq8.dossier?.declarationOptions?.[0]?.ruiRo, 'VUA');
    assert.ok((kq8.hoiTheoSoTay?.cauTuTraLoi || []).length === 3);
    assert.equal(kiemBatBienTrangThai(kq8).dat, true, JSON.stringify(kiemBatBienTrangThai(kq8)));

    // Kiểm thêm truongKhaiThieu được ghi nhận cho trường thật còn thiếu (modelNumber của 84715090).
    const outRkTk = {
      status: 'NEED_FACTS',
      results: [{ hs: '84715090', confidence: 80, duKien: true }],
      nextAction: {
        type: 'ASK_USER',
        questions: [{ loai: 'TRUONG_KHAI', canCu: 'truong-khai-nhom', khoa: 'modelNumber', questionVi: 'Model của hàng là gì?' }],
      },
      missing: ['Model của hàng là gì?'],
      missingStructured: [{ key: 'modelNumber', labelVi: 'Model', required: true, heading: '8471', questionVi: 'Model của hàng là gì?' }],
      dossier: { product: { nameVi: 'Bo mạch chủ nhúng RK3566' }, hypotheses: [{ heading4: '8471', subheading6: '847150' }] },
      antiPatternWarnings: [],
      girRulesApplied: [],
    };
    const kqRk = hoiTheoSoTay.apDung(outRkTk, { rawAttrs: RK_RAW });
    assert.equal(kqRk.status, 'REVIEW');
    assert.ok((kqRk.hoiTheoSoTay?.truongKhaiThieu || []).some((f) => f.key === 'modelNumber'), JSON.stringify(kqRk.hoiTheoSoTay));
    assert.equal(kiemBatBienTrangThai(kqRk).dat, true);
  });
});

await checkAsync('D9. Phân nhóm 1 dòng (MCF18 32041900, S45C 82089000) vẫn giữ NEED_FACTS khi còn unknowns thật', async () => {
  const mcfRaw = { tenHang: 'Thuốc màu hữu cơ dạng lỏng MCF18, dùng tạo màu cho dung môi' };
  const mcfR1 = {
    product: { nameVi: 'Thuốc màu hữu cơ dạng lỏng', purpose: 'tạo màu trong dung môi', material: 'hợp chất màu hữu cơ tổng hợp', evidence: {} },
    hypotheses: [{ chapter: '32', heading4: '3204', subheading6: '320419', confidence: 90 }],
    verify: { searchVi: ['thuốc màu hữu cơ'], codes8: ['32041900'], unknowns: ['Thành phần hóa học chính xác của chất màu hữu cơ'] },
  };
  const mcfRes = await chayLoop(mcfRaw, mcfR1, { decision: 'HOI', hs: '320419', confidence: 50, reason: 'thiếu thành phần', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(mcfRes.out.status, 'NEED_FACTS', JSON.stringify({ status: mcfRes.out.status, hs: mcfRes.out.results?.[0]?.hs, hoi: mcfRes.out.hoiTheoSoTay }));

  const s45Raw = { tenHang: 'Thép hợp kim dạng cuộn, kích thước 2,5 x 19 mm, tiêu chuẩn JIS G405 S45C (Cr ≈ 0,94%, Mo ≈ 0,16%)' };
  const s45R1 = {
    product: { nameVi: 'thép hợp kim dạng cuộn S45C', purpose: '', material: 'thép hợp kim', evidence: {} },
    hypotheses: [{ chapter: '82', heading4: '8208', subheading6: '820890', confidence: 60 }],
    verify: { searchVi: ['thép S45C'], codes8: ['82089000'], unknowns: ['Công dụng: làm lưỡi dao cắt hay nguyên liệu thép?'] },
  };
  const s45Res = await chayLoop(s45Raw, s45R1, { decision: 'HOI', hs: '820890', confidence: 50, reason: 'thiếu công dụng', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(s45Res.out.status, 'NEED_FACTS', JSON.stringify({ status: s45Res.out.status, hs: s45Res.out.results?.[0]?.hs, hoi: s45Res.out.hoiTheoSoTay }));
});

await checkAsync('D10. Cánh quạt tháp giải nhiệt + nồi điện đa năng (#3080)', async () => {
  const fanGenRaw = { tenHang: 'Cánh quạt tháp giải nhiệt bằng nhựa sợi thủy tinh' };
  const fanGenR1 = {
    product: { nameVi: 'Cánh quạt tháp giải nhiệt', purpose: 'tháp giải nhiệt', material: 'nhựa sợi thủy tinh', evidence: {} },
    hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841490', confidence: 75 }],
    verify: { searchVi: ['cánh quạt tháp giải nhiệt'], codes8: ['84149029', '84195010'], unknowns: ['Hàng nhập riêng rẽ hay đồng bộ cùng tháp làm mát?'] },
  };
  const fanGenRes = await chayLoop(fanGenRaw, fanGenR1, { decision: 'HOI', hs: '841490', confidence: 55, reason: 'thiếu hình thức nhập', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(fanGenRes.out.status, 'NEED_FACTS');

  const fanSepRaw = { tenHang: 'Bộ cánh quạt của tháp giải nhiệt (cooling tower fan) không gồm motor, 1 bộ = 4 cánh + 1 mâm quạt; cánh bằng nhôm hoặc nhựa kết hợp sợi thủy tinh, đường kính 0,5 m đến 10 m tùy công suất giải nhiệt; hoạt động theo nguyên lý hút gió tạo luồng gió mạnh hút hơi nóng qua dòng nước để thải ra khí quyển; chuyên dùng cho tháp làm mát công nghiệp — TRƯỜNG HỢP nhập khẩu riêng rẽ (không kèm các chi tiết khác của tháp làm mát)' };
  const fanSepR1 = {
    product: { nameVi: 'Bộ cánh quạt tháp giải nhiệt', purpose: 'tháp làm mát công nghiệp', material: 'nhôm/nhựa sợi thủy tinh', evidence: {} },
    hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841490', confidence: 78 }],
    verify: { searchVi: ['cánh quạt tháp giải nhiệt'], codes8: ['84149029'], unknowns: ['Quạt tháp giải nhiệt thuộc loại tản gió trục hay hướng tâm'] },
  };
  const fanSepRes = await chayLoop(fanSepRaw, fanSepR1, { decision: 'CHOT', hs: '84149029', confidence: 80, reason: 'riêng rẽ', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(fanSepRes.out.results[0].hs, '84149029');
  assert.notEqual(fanSepRes.out.status, 'NEED_FACTS');

  const noiRaw = { tenHang: 'nồi điện đa năng dùng cho gia đình, 700W, 220V' };
  const noiR1 = {
    product: { nameVi: 'nồi điện đa năng', purpose: 'gia dụng', material: 'kim loại và nhựa', evidence: {} },
    hypotheses: [{ chapter: '85', heading4: '8516', subheading6: '851679', confidence: 85 }],
    verify: { searchVi: ['nồi điện đa năng'], codes8: ['85167990'], unknowns: ['Chức năng chính là nấu cơm, lẩu hay nướng?'] },
  };
  const noiRes = await chayLoop(noiRaw, noiR1, { decision: 'HOI', hs: '851679', confidence: 55, reason: 'thiếu chức năng chính', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(noiRes.out.status, 'NEED_FACTS');
});

await checkAsync('D11. Hồi quy 5 góp ý oz-pr-auditor (trong_luong, hợp chất nguồn/công suất, lỗ vít trên bo, đế cắm 4G)', async () => {
  // 1. tapFactSoTay nhận diện trong_luong / chieu_dai (có dấu gạch dưới trong data/so-tay/)
  const fakeLoad = () => ({ dong8: [{ dieuKienSo: [{ fact: 'trong_luong', op: '<=', value: 10 }] }] });
  const locTl = locUnknownsEarlyHoi({
    r1: { hypotheses: [{ heading4: '8471', subheading6: '847150' }], verify: { unknowns: ['Kích thước, trọng lượng'] } },
    groundedText: 'Thiết bị điện tử',
    loadSoTay: fakeLoad,
  });
  assert.equal(locTl.conLai.length, 1, 'Phải giữ unknown trọng lượng khi sổ tay có trong_luong');

  // 2. Câu ghép "nguồn điện, công suất" KHÔNG được bỏ khi chỉ có điện áp (24V) mà sổ tay có cong_suat
  const fakeLoadCs = () => ({ dong8: [{ dieuKienSo: [{ fact: 'cong_suat', op: '<=', value: 100 }] }] });
  const locCs = locUnknownsEarlyHoi({
    r1: { hypotheses: [{ heading4: '8501', subheading6: '850131' }], verify: { unknowns: ['Nguồn điện, công suất'] } },
    groundedText: 'Động cơ điện 24V',
    loadSoTay: fakeLoadCs,
  });
  assert.equal(locCs.conLai.length, 1, 'Chỉ có 24V thì chưa đủ trả lời công suất');

  // 3. "trên bo có lỗ vít" KHÔNG được nhận nhầm là bo mạch đã gắn linh kiện chủ động
  assert.equal(boMachDaGanLinhKien('Bo mạch nhựa trắng, trên bo có 4 lỗ vít bắt khung'), false);

  // 4. "đế cắm module 4G" KHÔNG được coi là đã trả lời "module 4G có kèm theo không"
  const loc4g = locUnknownsEarlyHoi({
    r1: { hypotheses: [{ heading4: '8471', subheading6: '847150' }], verify: { unknowns: ['Module 4G có kèm theo không'] } },
    groundedText: 'Bo mạch có đế cắm module 4G',
    loadSoTay: soTayGates.loadSoTay,
  });
  assert.equal(loc4g.conLai.length, 1, 'Đế cắm không đồng nghĩa module 4G có kèm');

  // 5. "loại động cơ (chổi than hay không chổi than)" KHÔNG bị bỏ chỉ vì có chữ "DC"
  const locDc = locUnknownsEarlyHoi({
    r1: { hypotheses: [{ heading4: '8501', subheading6: '850131' }], verify: { unknowns: ['Loại động cơ (chổi than hay không chổi than)?'] } },
    groundedText: 'Động cơ DC 24V 3.5W',
    loadSoTay: soTayGates.loadSoTay,
  });
  assert.equal(locDc.conLai.length, 1, 'Có DC chưa trả lời được chổi than hay không chổi than');
});

await checkAsync('D12. Hồi quy 5 lỗi kiểm toán độc lập PR #3223 (P0-1, P0-2, P1-1, P1-2, P1-3)', async () => {
  // P0-1: không suy "Không" từ cụm mở rộng / tính từ / tên hãng / hypernym hoặc TIG/laser/plasma sau "dùng cho" trên 851590
  const falseNegCases = [
    'Linh kiện dùng cho máy hàn mạch điện tử',
    'Bép hàn dùng cho máy hàn công nghiệp',
    'Bép hàn dùng cho máy hàn tự động',
    'Linh kiện dùng cho máy hàn Panasonic',
    'Linh kiện dùng cho máy hàn điện tử',
    'Đầu hàn dùng cho máy hàn TIG',
    'Phụ kiện dùng cho máy hàn laser',
  ];
  voiCo({ HS_TU_TRA_LOI_DONG8: 'on' }, () => {
    for (const txt of falseNegCases) {
      const cd = soTayGates.chotDong8({ hs: '851590', productText: txt, groundedText: txt });
      assert.notEqual(cd.ketQua, 'LOAI_KHAC', `P0-1: không được đẩy "${txt}" về 85159090 Loại khác (${JSON.stringify(cd)})`);
    }
    // Bép hàn MIG vẫn giải được 85159090 LOAI_KHAC nhờ cặp công nghệ hàn tách rời rõ rệt
    const migCd = soTayGates.chotDong8({ hs: '851590', productText: MIG_TEXT, groundedText: MIG_TEXT });
    assert.equal(migCd.ketQua, 'LOAI_KHAC');
    assert.equal(migCd.hs, '85159090');
    // Chắn PHAI_KHONG không đảo cực trên nhánh đặc thù 84715010 / 84733010 (gọi trực tiếp hàm export)
    assert.equal(typeof soTayGates.chamDieuKienDongCoCanCu, 'function', 'phải export chamDieuKienDongCoCanCu');
    const negCond = { fact: 'dungCho', op: 'CONG_DUNG', value: 'máy tính cá nhân', chieu: 'PHAI_KHONG' };
    assert.equal(
      soTayGates.chamDieuKienDongCoCanCu(negCond, 'Bo mạch chủ nhúng RK3566', '84715010'),
      null
    );
    const negPcb = { fact: 'tenLoai', op: 'TEN_LOAI', value: 'Tấm mạch in đã lắp ráp', chieu: 'PHAI_KHONG' };
    assert.equal(
      soTayGates.chamDieuKienDongCoCanCu(negPcb, 'Bo mạch chủ nhúng RK3566 có SoC, RAM 2GB, eMMC 16GB', '84733010'),
      null
    );
  });

  // P0-2: /api/describe buildChapterFieldsPrompt không in mục bắt buộc rỗng khi HS_TACH_TRUONG_KHAI_HOI=on
  const { buildChapterFieldsPrompt } = require('../lib/customs-prompt.js');
  voiCo({ HS_TACH_TRUONG_KHAI_HOI: 'on' }, () => {
    const prompt8515 = buildChapterFieldsPrompt('85', '85159090');
    assert.match(prompt8515, /chapterSpecific\.application/);
    assert.match(prompt8515, /chapterSpecific\.modelNumber/);
    assert.match(prompt8515, /Phân nhóm bộ phận/);
    assert.doesNotMatch(prompt8515, /chapterSpecific\.(power|voltage|machineFunction)/);
    assert.doesNotMatch(prompt8515, /công suất, điện áp/i);
  });

  // P0-2b: 392610 (1 dòng 8 số duy nhất, d.dong rỗng trong hs-tree) + 0 câu LLM chưa giải → nâng 39261000 REVIEW
  await voiCo({ HS_TACH_TRUONG_KHAI_HOI: 'on', HS_HOI_THEO_SO_TAY: 'on' }, async () => {
    const out3926 = {
      status: 'NEED_FACTS',
      results: [{ hs: '392610', confidence: 80, source: 'engine-loop' }],
      nextAction: { type: 'ASK_USER', questions: [], howToAnswerVi: 'Bổ sung dữ kiện.' },
      missing: [],
      missingStructured: [{ key: 'polymerType', labelVi: 'Loại nhựa', questionVi: 'Loại nhựa là gì?', heading: '3926' }],
      dossier: { product: { nameVi: 'kẹp giấy nhựa' }, hypotheses: [{ chapter: '39', heading4: '3926', subheading6: '392610', confidence: 80 }], unknowns: [] },
      engine: { gates: [] },
    };
    const kq3926 = await hoiTheoSoTay.apDung(out3926, { rawAttrs: { tenHang: 'kẹp giấy nhựa' } });
    assert.equal(kq3926.status, 'REVIEW', JSON.stringify({ status: kq3926.status, hs: kq3926.results?.[0]?.hs }));
    assert.equal(kq3926.results[0].hs, '39261000');
    assert.ok((kq3926.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'polymerType'));
  });

  // P1-1: "khí hay nước" không kèm ngữ cảnh làm mát/giải nhiệt trên 848120 phải được giữ nguyên
  const locVan = locUnknownsEarlyHoi({
    r1: { hypotheses: [{ heading4: '8481', subheading6: '848120' }], verify: { unknowns: ['Dùng cho môi chất khí hay nước?'] } },
    groundedText: 'Van điều khiển 5/2 bằng đồng',
    loadSoTay: soTayGates.loadSoTay,
  });
  assert.equal(locVan.conLai.length, 1, 'P1-1: phải giữ unknown môi chất khí hay nước ở 848120');

  // P1-2: khi R2 trả HOI kèm câu hỏi mới (coCauHoiR2 === true), KHÔNG được ép DE_XUAT / REVIEW
  const r2WithNewQ = {
    ...MIG_R2_HOI,
    decision: 'HOI',
    questions: [{ fact: 'chieuDai', questionVi: 'Chiều dài đầu tiếp xúc (mm) và đường kính dây hàn?' }],
  };
  const r2Res = await chayLoop(MIG_RAW, MIG_R1, r2WithNewQ, {
    HS_LOC_UNKNOWNS_EARLY_HOI: 'on',
    HS_TU_TRA_LOI_DONG8: 'on',
  });
  assert.equal(r2Res.out.status, 'NEED_FACTS', `P1-2: còn câu hỏi mới của R2 thì không được ép REVIEW (${r2Res.out.status})`);
  assert.ok((r2Res.out.nextAction?.questions || []).length >= 1, 'P1-2: phải giữ câu hỏi mới của R2');

  // P1-3: HS_TACH_TRUONG_KHAI_HOI khai doiQuyetDinhLLM: true trong bang-co.json
  const bangCo = require('../data/luat/bang-co.json');
  const coTach = (bangCo.co || []).find((c) => c.ten === 'HS_TACH_TRUONG_KHAI_HOI');
  assert.equal(coTach?.doiQuyetDinhLLM, true, 'P1-3: HS_TACH_TRUONG_KHAI_HOI phải khai doiQuyetDinhLLM: true');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
