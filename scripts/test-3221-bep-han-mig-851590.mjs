#!/usr/bin/env node
/**
 * Kiểm thử #3221 (cơ chế chung: lọc unknowns trước earlyExitHoi, tự trả lời DONG_8 từ đối chiếu
 * nguyên văn nhánh máy cùng nhóm, tách trường khai bộ phận máy và nâng REVIEW trong engine-loop).
 * Lưu ý phạm vi: bo mạch nhúng RK3566 / 8534 tách sang #3222.
 * Một công tắc chế độ mặc định TẮT (L1 / L3 + ADR-0005), giữ nguyên 113 cờ (gỡ bù HS_BUOC_0_CHO_PHEP_GLM):
 *   - HS_CHE_DO_GIAM_HOI_THUA = loc-unknowns (3a) | tu-tra-loi-dong8 (3b) | tach-truong-khai (3c) | on (cả 3)
 *
 * Thuần tất định, 0 LLM thật, 0 mạng, 0 dữ liệu riêng tư, 0 ký tự phần trăm ASCII.
 */
import { TEST_DATA_DIR } from './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
const { headingNotes } = require('../lib/classify.js');
const { kiemBatBienTrangThai } = require('../lib/bang-trang-thai-phan-loai.js');
const { mapClassifyPayloadGon } = require('../lib/tax-mapper.js');
const { bangChungNguyenVan, locUnknownsEarlyHoi } = require('../lib/loc-unknowns-early-hoi.js');

const ALL_NEW_FLAGS = ['HS_CHE_DO_GIAM_HOI_THUA'];
const PROD_BASE_ENV = {
  HS_SO_TAY: 'full',
  HS_HOI_THEO_SO_TAY: 'on',
  HS_CHAN_CHOT_DONG_HOI_R1: 'on',
  HS_CHOT_SOM_CO_KIEM: 'on',
};
const ALL_ON = {
  HS_CHE_DO_GIAM_HOI_THUA: 'on',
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

async function voiCo(env, fn) {
  const saved = {};
  for (const k of [...ALL_NEW_FLAGS, ...Object.keys(env)]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(env)) {
    if (v != null) process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

const VBN_8515 = headingNotes('8515')?.nhom || '';

const MIG_DC_RAW = {
  tenHang: 'Bép hàn (đầu tiếp xúc dẫn dây hàn), linh kiện dùng cho máy hàn MIG một chiều, bằng đồng đỏ, kích thước M6x40x1.0mm, hiệu EOM, mới nguyên hộp',
  specs: '40*1.0 copper',
};
const MIG_DC_TEXT = `${MIG_DC_RAW.tenHang} ${MIG_DC_RAW.specs}`;
const MIG_DC_R1 = {
  product: {
    nameVi: 'Bép hàn (đầu tiếp xúc dẫn dây hàn)',
    purpose: 'linh kiện dùng cho máy hàn MIG một chiều',
    material: 'đồng đỏ',
    form: 'bộ phận',
    evidence: { purpose: 'linh kiện dùng cho máy hàn MIG một chiều', material: 'bằng đồng đỏ' },
  },
  hypotheses: [{ chapter: '85', heading4: '8515', subheading6: '851590', confidence: 90 }],
  verify: {
    searchVi: ['bép hàn MIG'],
    codes8: ['85159090', '85159010'],
    unknowns: ['Xác định rõ bép hàn này dùng cho súng hàn MIG loại làm mát bằng khí hay nước (nếu cần thiết cho phân loại chi tiết hơn, dù mã 851590 thường gộp chung)'],
  },
};
const MIG_R2_HOI = {
  decision: 'HOI',
  hs: '851590',
  confidence: 65,
  reason: 'cần xác định dòng 8 số trong 851590',
  basis: [],
  conditions: [],
  alternatives: [],
  questions: [],
};

// ── A. Mặc định TẮT & tương đương main (L1) ──
await checkAsync('A1. Mặc định cả 3 cờ đều TẮT', async () => {
  await voiCo({}, () => {
    assert.equal(engine.batLocUnknownsEarlyHoi(), false);
    assert.equal(soTayGates.batTuTraLoiDong8(), false);
    assert.equal(compliance.batTachTruongKhaiHoi(), false);
  });
});

await checkAsync('A2. Cờ TẮT (trống vs off) cho sha256 trùng khít trên bép hàn', async () => {
  const unset = await chayLoop(MIG_DC_RAW, MIG_DC_R1, MIG_R2_HOI, {});
  const off = await chayLoop(MIG_DC_RAW, MIG_DC_R1, MIG_R2_HOI, {
    HS_CHE_DO_GIAM_HOI_THUA: 'off',
  });
  assert.equal(unset.out.status, 'NEED_FACTS');
  assert.equal(unset.out.results[0].hs, '851590');
  assert.equal(unset.r2Calls, 0);
  assert.equal(sha256(unset.out), sha256(off.out));
});

// ── B. Kiểm từng cờ độc lập ──
await checkAsync('B1. Chỉ bật 3a (HS_CHE_DO_GIAM_HOI_THUA=loc-unknowns): lọc unknown thừa, leo R2, 2 cơ chế kia vẫn tắt', async () => {
  await voiCo({ HS_CHE_DO_GIAM_HOI_THUA: 'loc-unknowns' }, () => {
    assert.equal(engine.batLocUnknownsEarlyHoi(), true);
    assert.equal(soTayGates.batTuTraLoiDong8(), false);
    assert.equal(compliance.batTachTruongKhaiHoi(), false);
  });
  const loc = locUnknownsEarlyHoi({
    r1: { ...MIG_DC_R1, verify: { ...MIG_DC_R1.verify, unknowns: ['Máy hàn MIG thuộc mã nào, có chuyên dùng riêng cho máy hàn thuộc 85.15 không?'] } },
    groundedText: MIG_DC_TEXT,
    loadSoTay: soTayGates.loadSoTay,
    vanBanNhom: VBN_8515,
  });
  assert.equal(loc.conLai.length, 0);
  assert.equal(loc.daBo[0].lyDo, 'DA_CO_MAY_DICH_2B');
  assert.equal(bangChungNguyenVan(loc.daBo[0].bangChung, MIG_DC_TEXT), true);

  const res = await chayLoop(MIG_DC_RAW, MIG_DC_R1, MIG_R2_HOI, { HS_CHE_DO_GIAM_HOI_THUA: 'loc-unknowns' });
  assert.equal(res.r2Calls, 1);
  assert.ok((res.out.engine?.gates || []).some((g) => g.locUnknownsEarlyHoi === true));
});

await checkAsync('B2. Chỉ bật 3b (HS_CHE_DO_GIAM_HOI_THUA=tu-tra-loi-dong8): cơ chế chung chạy trên hàn điểm / MIG một chiều / TIG một chiều / hàn sóng, khoá laDong:<8>', async () => {
  await voiCo({ HS_CHE_DO_GIAM_HOI_THUA: 'tu-tra-loi-dong8' }, () => {
    assert.equal(engine.batLocUnknownsEarlyHoi(), false);
    assert.equal(soTayGates.batTuTraLoiDong8(), true);
    assert.equal(compliance.batTachTruongKhaiHoi(), false);
    for (const txt of [
      'Bép hàn dùng cho máy hàn điểm',
      'Bép hàn dùng cho máy hàn MIG một chiều',
      'Đầu hàn dùng cho máy hàn TIG một chiều',
    ]) {
      const cd = soTayGates.chotDong8({ hs: '851590', productText: txt, groundedText: txt, vanBanNhom: VBN_8515 });
      assert.equal(cd.ketQua, 'LOAI_KHAC', `${txt} -> ${JSON.stringify(cd)}`);
      assert.equal(cd.hs, '85159090');
      assert.ok(Array.isArray(cd.cauTuTraLoi) && cd.cauTuTraLoi.length === 3, JSON.stringify(cd));
      for (const q of ['la_8515902', 'laDong:85159010', 'laDong:85159021']) {
        const m = cd.cauTuTraLoi.find((x) => x.khoa === q);
        assert.ok(m && m.traLoi === 'Không' && m.nguon && m.trich && bangChungNguyenVan(m.bangChung, txt), JSON.stringify(cd.cauTuTraLoi));
      }
    }
    // Plasma / MIG chưa rõ AC-DC: tự trả lời 8515902 + 85159021 "Không", giữ trung thực trên 85159010
    const migChuaDc = 'Bép hàn dùng cho máy hàn MIG';
    assert.equal(soTayGates.chotDong8({ hs: '851590', productText: migChuaDc, groundedText: migChuaDc, vanBanNhom: VBN_8515 }).ketQua, 'KHONG_THE_CHOT');
    assert.equal(soTayGates.chamDieuKienDongCoCanCu({ fact: 'dungCho', op: 'CONG_DUNG', value: 'máy hàn sóng' }, migChuaDc, '85159021', { vanBanNhom: VBN_8515 })?.tuTraLoi, 'Không');
    assert.equal(soTayGates.chamDieuKienDongCoCanCu({ fact: 'dungCho', op: 'CONG_DUNG', value: 'máy hàn hồ quang điện xoay chiều, kiểu biến thế' }, migChuaDc, '85159010', { vanBanNhom: VBN_8515 }), null);

    // Plasma: tương tự, không đoán 85159010
    const plasmaTxt = 'Bép cắt dùng cho máy cắt plasma';
    assert.equal(soTayGates.chamDieuKienDongCoCanCu({ fact: 'dungCho', op: 'CONG_DUNG', value: 'máy hàn sóng' }, plasmaTxt, '85159021', { vanBanNhom: VBN_8515 })?.tuTraLoi, 'Không');

    // Hàn sóng: khớp nguyên văn "Có" cho 85159021 và "Không" cho 85159010
    const waveTxt = 'Linh kiện dùng cho máy hàn sóng';
    assert.equal(soTayGates.chamDieuKienDongCoCanCu({ fact: 'dungCho', op: 'CONG_DUNG', value: 'máy hàn sóng' }, waveTxt, '85159021', { vanBanNhom: VBN_8515 })?.tuTraLoi, 'Có');
    assert.equal(soTayGates.chamDieuKienDongCoCanCu({ fact: 'dungCho', op: 'CONG_DUNG', value: 'máy hàn hồ quang điện xoay chiều, kiểu biến thế' }, waveTxt, '85159010', { vanBanNhom: VBN_8515 })?.tuTraLoi, 'Không');
  });
});

await checkAsync('B3. Chỉ bật 3c (HS_CHE_DO_GIAM_HOI_THUA=tach-truong-khai): đồng bộ nền bộ phận #3261, giữ ca ngược 84195091 và tách TRUONG_KHAI (giữ nguyên lib/classify-guards.js)', async () => {
  await voiCo({ HS_CHE_DO_GIAM_HOI_THUA: 'tach-truong-khai', HS_HOI_THEO_SO_TAY: 'on' }, async () => {
    assert.equal(engine.batLocUnknownsEarlyHoi(), false);
    assert.equal(soTayGates.batTuTraLoiDong8(), false);
    assert.equal(compliance.batTachTruongKhaiHoi(), true);
    const partSpec = compliance.getDeclarationFieldSpec('85159090', { rawCode: '85159090' });
    assert.ok(partSpec && partSpec.required.length > 0);
    assert.equal(partSpec.source, 'heading');
    assert.equal(partSpec.required.some((f) => ['power', 'voltage', 'machineFunction'].includes(f.key)), false);
    for (const k of ['application', 'material', 'dimensions', 'modelNumber']) {
      assert.ok(partSpec.required.some((f) => f.key === k), `thiếu trường bộ phận ${k}`);
    }
    const partMissing = declFields.missingStructured('851590', MIG_DC_RAW);
    assert.equal(partMissing.some((f) => ['power', 'voltage', 'machineFunction'].includes(f.key)), false);

    const machSpec = compliance.getDeclarationFieldSpec('85153100', { rawCode: '85153100' });
    assert.ok(machSpec.required.some((f) => f.key === 'power'));
    assert.ok(machSpec.required.some((f) => f.key === 'voltage'));
    assert.ok(machSpec.required.some((f) => f.key === 'machineFunction'));

    // Ca ngược #3261: 84195091 ("Bộ phận trao đổi nhiệt" = thiết bị hoàn chỉnh) vẫn giữ machineFunction kể cả khi bật chế độ 3c.
    const hxSpec = compliance.getDeclarationFieldSpec('84195091', { rawCode: '84195091' });
    assert.ok(hxSpec.required.some((f) => f.key === 'machineFunction'), JSON.stringify(hxSpec.required.map((f) => f.key)));

    const kqHt = await hoiTheoSoTay.apDung({
      status: 'NEED_FACTS',
      results: [{ hs: '392610', confidence: 80, source: 'engine-loop' }],
      nextAction: { type: 'ASK_USER', questions: [], howToAnswerVi: 'Bổ sung dữ kiện.' },
      missing: [],
      missingStructured: [{ key: 'polymerType', labelVi: 'Loại nhựa', questionVi: 'Loại nhựa là gì?', heading: '3926' }],
      dossier: { product: { nameVi: 'kẹp giấy nhựa' }, hypotheses: [{ chapter: '39', heading4: '3926', subheading6: '392610', confidence: 80 }], unknowns: [] },
      engine: { gates: [] },
    }, { rawAttrs: { tenHang: 'kẹp giấy nhựa' } });
    assert.ok((kqHt.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'polymerType'));
    assert.equal((kqHt.nextAction?.questions || []).some((q) => q.canCu === 'truong-khai-nhom'), false);
  });
});

await checkAsync('B4. Kết hợp #3224 (HS_CHE_DO_EARLY_EXIT_HOI=tach-ung-vien) cùng HS_CHE_DO_GIAM_HOI_THUA=on trên bép hàn MIG một chiều', async () => {
  const { out, r2Calls } = await chayLoop(MIG_DC_RAW, MIG_DC_R1, MIG_R2_HOI, {
    HS_CHE_DO_EARLY_EXIT_HOI: 'tach-ung-vien',
    HS_CHE_DO_GIAM_HOI_THUA: 'on',
  });
  assert.equal(r2Calls, 1);
  assert.equal(out.results[0].hs, '85159090');
  assert.equal(out.status, 'REVIEW');
  assert.equal((out.nextAction?.questions || []).length, 0);
});

// ── C. Cả 3 cờ BẬT — ca đích #3221 ──
await checkAsync('C1. Bép hàn MIG một chiều (cả 3 cờ bật): 85159090, REVIEW, 0 câu hỏi, khoá laDong:<8>, batBien đạt', async () => {
  const { out, r2Calls } = await chayLoop(MIG_DC_RAW, MIG_DC_R1, MIG_R2_HOI, ALL_ON);
  assert.equal(r2Calls, 1);
  assert.equal(out.results[0].hs, '85159090');
  assert.equal(out.status, 'REVIEW');
  assert.equal((out.nextAction?.questions || []).length, 0);
  const ct = out.soTay?.chotDong?.cauTuTraLoi || [];
  assert.ok(ct.length === 3, JSON.stringify(ct));
  assert.ok(ct.some((x) => x.khoa === 'laDong:85159010' && x.traLoi === 'Không'));
  assert.ok(ct.some((x) => x.khoa === 'laDong:85159021' && x.traLoi === 'Không'));
  assert.equal(kiemBatBienTrangThai(out).dat, true, JSON.stringify(kiemBatBienTrangThai(out)));
  assert.equal((hopDongCauHoi.ganHopDongCauHoi(out).nextAction?.questions || []).length, 0);
  const gon = mapClassifyPayloadGon(out);
  assert.equal(gon.status, 'REVIEW');
});

await checkAsync('C2. Bép hàn dùng cho máy hàn điểm (cả 3 cờ bật): cùng cơ chế chung ra 85159090 REVIEW q=0', async () => {
  const spotRaw = { tenHang: 'Bép hàn dùng cho máy hàn điểm, bằng đồng đỏ' };
  const spotR1 = {
    product: { nameVi: 'Bép hàn', purpose: 'dùng cho máy hàn điểm', material: 'đồng đỏ', evidence: { purpose: 'dùng cho máy hàn điểm' } },
    hypotheses: [{ chapter: '85', heading4: '8515', subheading6: '851590', confidence: 90 }],
    verify: { searchVi: ['bép hàn'], codes8: ['85159090'], unknowns: ['Chất liệu của hàng?'] },
  };
  const { out, r2Calls } = await chayLoop(spotRaw, spotR1, MIG_R2_HOI, ALL_ON);
  assert.equal(r2Calls, 1);
  assert.equal(out.results[0].hs, '85159090');
  assert.equal(out.status, 'REVIEW');
  assert.equal((out.nextAction?.questions || []).length, 0);
});

// ── D. Ca ngược & hồi quy toàn bộ góp ý gd-hs-code-api (#3223#issuecomment-7937288907) ──
await checkAsync('D1. P0-1 ca ngược: tính từ chung, hãng, hypernym trên 851590 giữ KHONG_THE_CHOT; 830140 & 850110 không tự phủ định', async () => {
  await voiCo({ HS_CHE_DO_GIAM_HOI_THUA: 'tu-tra-loi-dong8' }, () => {
    for (const txt of [
      'Linh kiện dùng cho máy hàn mạch điện tử',
      'Bép hàn dùng cho máy hàn công nghiệp',
      'Bép hàn dùng cho máy hàn một chiều',
      'Bép hàn dùng cho máy hàn công nghiệp một chiều',
      'Bép hàn dùng cho máy hàn tự động',
      'Linh kiện dùng cho máy hàn Panasonic',
      'Linh kiện dùng cho máy hàn điện tử',
      'Bép hàn chung chung',
    ]) {
      const cd = soTayGates.chotDong8({ hs: '851590', productText: txt, groundedText: txt, vanBanNhom: VBN_8515 });
      assert.notEqual(cd.ketQua, 'LOAI_KHAC', `không được đẩy "${txt}" về 85159090 Loại khác (${JSON.stringify(cd)})`);
    }
    const cd8301 = soTayGates.chotDong8({ hs: '830140', productText: 'ổ khoá', groundedText: 'ổ khoá' });
    assert.notEqual(cd8301.ketQua, 'LOAI_KHAC');
    const cd8501 = soTayGates.chotDong8({ hs: '850110', productText: 'động cơ điện dùng cho nồi cơm điện 1 chiều 12V', groundedText: 'động cơ điện dùng cho nồi cơm điện 1 chiều 12V' });
    assert.notEqual(cd8501.ketQua, 'LOAI_KHAC');
    // Chặn đảo cực PHAI_KHONG gọi trực tiếp
    assert.equal(soTayGates.chamDieuKienDongCoCanCu({ fact: 'dungCho', op: 'CONG_DUNG', value: 'máy hàn sóng', chieu: 'PHAI_KHONG' }, 'Bép hàn dùng cho máy hàn MIG một chiều', '85159021', { vanBanNhom: VBN_8515 }), null);
  });
});

await checkAsync('D2. P0-2: tắt 3 cờ mới trên ca 853650 + giả thuyết lạc 8504 + đã có dòng định mức trùng hệt origin/main', async () => {
  const st8536Dir = path.join(TEST_DATA_DIR, 'so-tay');
  const st8536Tmp = path.join(st8536Dir, '8536.json');
  fs.mkdirSync(st8536Dir, { recursive: true });
  const st8536 = JSON.parse(fs.readFileSync('data/so-tay/8536.json', 'utf8'));
  st8536.dong8 = (st8536.dong8 || []).map((d) => (String(d.hs || '').startsWith('853650') ? { ...d, dieuKienSo: [] } : d));
  st8536.dieuKienNut = (st8536.dieuKienNut || []).filter((n) => !String(n.id || '').startsWith('853650'));
  fs.writeFileSync(st8536Tmp, JSON.stringify(st8536), 'utf8');
  try {
    const raw = { tenHang: 'Công tắc hành trình 10A dùng cho máy công nghiệp' };
    const mkOut8536 = () => ({
      status: 'NEED_FACTS',
      results: [{ hs: '853650', confidence: 65, source: 'engine-loop' }],
      nextAction: {
        type: 'ASK_USER',
        questions: [{ attribute: null, questionVi: 'Loại tiếp điểm thường đóng hay thường mở?', whereToFind: 'x' }],
        howToAnswerVi: 'Bổ sung dữ kiện.',
      },
      missing: ['Loại tiếp điểm thường đóng hay thường mở?'],
      missingStructured: [{ key: 'currentRating', labelVi: 'Dòng định mức', questionVi: 'Dòng định mức (A)?', heading: '8536' }],
      dossier: {
        product: { nameVi: 'Công tắc hành trình' },
        hypotheses: [
          { chapter: '85', heading4: '8536', subheading6: '853650', confidence: 65 },
          { chapter: '85', heading4: '8504', subheading6: '850440', confidence: 10 },
        ],
        unknowns: [],
      },
      engine: { gates: [] },
    });
    await voiCo({ HS_HOI_THEO_SO_TAY: 'on' }, async () => {
      const kqOff = await hoiTheoSoTay.apDung(mkOut8536(), { rawAttrs: raw });
      assert.equal(kqOff.nextAction.canCuCauHoi, 'truong-khai-nhom', JSON.stringify({ cc: kqOff.nextAction.canCuCauHoi, st: kqOff.hoiTheoSoTay }));
      assert.equal(kqOff.hoiTheoSoTay.lyDo ?? null, null, JSON.stringify(kqOff.hoiTheoSoTay));
    });
    await voiCo({ HS_HOI_THEO_SO_TAY: 'on', HS_CHE_DO_GIAM_HOI_THUA: 'tach-truong-khai' }, async () => {
      const kqOn = await hoiTheoSoTay.apDung(mkOut8536(), { rawAttrs: raw });
      assert.equal(kqOn.nextAction.canCuCauHoi, 'llm', JSON.stringify({ cc: kqOn.nextAction.canCuCauHoi, st: kqOn.hoiTheoSoTay }));
      assert.equal(kqOn.hoiTheoSoTay.lyDo, 'loc-het-cau-so', JSON.stringify(kqOn.hoiTheoSoTay));
    });
  } finally {
    fs.rmSync(st8536Tmp, { force: true });
  }
});

await checkAsync('D3. P1-1: unknown nhiều vế, bộ phận con, và bằng chứng chuẩn hoá không nguyên văn phải bị GIỮ', async () => {
  const mustKeep = [
    ['Động cơ điện 24V, chưa rõ công suất', 'Điện áp và công suất định mức trên hay dưới 37,5W?', '8501'],
    ['Nồi cơm điện 700W dùng cho gia đình', 'Công suất và dung tích nồi (lít)?', '8516'],
    ['Van điện từ thân nhôm cổng ren 1/4 inch', 'Chất liệu của gioăng làm kín?', '8481'],
    ['Máy cũ đã qua sử dụng', 'Tình trạng đã qua sử dụng và năm sản xuất (dưới 10 năm?)', '8479'],
    ['Van điều khiển 5/2 bằng đồng', 'Dùng cho môi chất khí hay nước?', '8481'],
    ['Động cơ DC 24V 3.5W', 'Loại động cơ (chổi than hay không chổi than)?', '8501'],
    ['Bép hàn linh kiện dùng cho máy hàn', 'Có chuyên dùng cho máy hàn nhóm 8515 không?', '8515'],
    ['Động cơ điện 24V', 'Nguồn điện, công suất', '8501'],
    ['Thiết bị điện tử', 'Kích thước, trọng lượng', '8471'],
    ['Bép hàn bằng đồng', 'Chất liệu của gioăng, có dùng cho làm mát khí hay nước (nếu cần thiết cho phân loại chi tiết hơn)', '8515'],
    ['Động cơ điện 24V', 'Công suất, làm mát bằng khí hay nước?', '8501'],
    ['Bép hàn bằng đồng', 'Công suất, làm mát bằng khí hay nước?', '8501'],
    ['Động cơ điện 24V', 'Công suất / làm mát bằng khí hay nước?', '8501'],
    ['Bép hàn linh kiện dùng cho máy hàn Panasonic', 'Có chuyên dùng cho máy hàn nhóm 8515 không?', '8515'],
    ['Bép hàn linh kiện dùng cho máy hàn công nghiệp', 'Có chuyên dùng cho máy hàn nhóm 8515 không?', '8515'],
    ['Bép hàn linh kiện dùng cho máy hàn MIG một chiều', 'Có chuyên dùng cho máy hàn nhóm 8515 không, và chất liệu của gioăng?', '8515'],
    ['Thiết bị chưa rõ', 'Công suất, làm mát bằng khí hay nước?', '9999'],
    ['Bép hàn bằng đồng', 'Xác định công suất hàn (nếu cần thiết cho phân loại chi tiết hơn)', '8515'],
  ];
  for (const [g, u, h] of mustKeep) {
    const loadFn = u === 'Kích thước, trọng lượng'
      ? () => ({ dong8: [{ dieuKienSo: [{ fact: 'trong_luong', op: '<=', value: 10 }] }] })
      : soTayGates.loadSoTay;
    const r = locUnknownsEarlyHoi({
      r1: { hypotheses: [{ heading4: h, subheading6: `${h}90` }], verify: { unknowns: [u] } },
      groundedText: g,
      loadSoTay: loadFn,
      vanBanNhom: h === '8515' ? VBN_8515 : null,
    });
    assert.equal(r.conLai.length, 1, `P1-1 phải giữ "${u}" trên "${g}", nhận daBo=${JSON.stringify(r.daBo)}`);
  }
  // Câu hỏi đúng 1 vế về chất liệu chính → bỏ kèm bằng chứng nguyên văn có thật trong chuỗi gốc
  const rOk = locUnknownsEarlyHoi({
    r1: { hypotheses: [{ heading4: '8515', subheading6: '851590' }], verify: { unknowns: ['Chất liệu của hàng?'] } },
    groundedText: 'Bép hàn bằng đồng đỏ',
    loadSoTay: soTayGates.loadSoTay,
  });
  assert.equal(rOk.daBo.length, 1);
  assert.equal(bangChungNguyenVan(rOk.daBo[0].bangChung, 'Bép hàn bằng đồng đỏ'), true);
});

await checkAsync('D4. P1-2: hoiTheoSoTay.apDung không bao giờ đổi status/results; classifyLoop kiểm đủ 6 cổng trước khi nâng REVIEW', async () => {
  await voiCo({ HS_CHE_DO_GIAM_HOI_THUA: 'tach-truong-khai', HS_HOI_THEO_SO_TAY: 'on' }, async () => {
    const out3926 = {
      status: 'NEED_FACTS',
      results: [{ hs: '392610', confidence: 80, source: 'engine-loop' }],
      nextAction: { type: 'ASK_USER', questions: [], howToAnswerVi: 'Bổ sung dữ kiện.' },
      missing: [],
      missingStructured: [{ key: 'polymerType', labelVi: 'Loại nhựa', questionVi: 'Loại nhựa là gì?', heading: '3926' }],
      dossier: { product: { nameVi: 'kẹp giấy nhựa' }, hypotheses: [{ chapter: '39', heading4: '3926', subheading6: '392610', confidence: 80 }], unknowns: [] },
      engine: { gates: [] },
    };
    const kqHt = await hoiTheoSoTay.apDung(out3926, { rawAttrs: { tenHang: 'kẹp giấy nhựa' } });
    assert.equal(kqHt.status, 'NEED_FACTS', 'hoiTheoSoTay không được tự nâng status');
    assert.equal(kqHt.results[0].hs, '392610', 'hoiTheoSoTay không được tự đổi mã HS');
    assert.equal(kqHt.hoiTheoSoTay?.khongConCauPhanLoai, true);
    assert.ok((kqHt.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'polymerType'));
  });

  // Đường engine-loop: 392610 (1 dòng 8 số duy nhất) + 0 câu LLM → nâng 39261000 REVIEW
  const r3926 = await chayLoop(
    { tenHang: 'kẹp giấy văn phòng bằng nhựa' },
    { product: { nameVi: 'kẹp giấy nhựa', material: 'nhựa', evidence: {} }, hypotheses: [{ chapter: '39', heading4: '3926', subheading6: '392610', confidence: 80 }], verify: { searchVi: ['kẹp giấy nhựa'], codes8: ['39261000'], unknowns: [] } },
    { decision: 'HOI', hs: '392610', confidence: 70, reason: '1 dòng', basis: [], conditions: [], alternatives: [], questions: [] },
    ALL_ON,
  );
  assert.equal(r3926.out.status, 'REVIEW', JSON.stringify({ status: r3926.out.status, hs: r3926.out.results?.[0]?.hs }));
  assert.equal(r3926.out.results[0].hs, '39261000');

  // R2 trả HOI kèm câu hỏi mới → không ép DE_XUAT/REVIEW
  const r2WithNewQ = {
    ...MIG_R2_HOI,
    decision: 'HOI',
    questions: [{ fact: 'chieuDai', questionVi: 'Chiều dài đầu tiếp xúc (mm) và đường kính dây hàn?' }],
  };
  const r2Res = await chayLoop(MIG_DC_RAW, MIG_DC_R1, r2WithNewQ, {
    HS_CHE_DO_GIAM_HOI_THUA: 'loc-unknowns,tu-tra-loi-dong8',
  });
  assert.equal(r2Res.out.status, 'NEED_FACTS');
  assert.ok((r2Res.out.nextAction?.questions || []).length >= 1);

  // Ca chặn cổng an toàn trong nangReviewSauTachTruongKhai: 18063200 ("Không có nhân") + mô tả "có nhân" → checkPolarity chặn nâng REVIEW
  const polBlock = await chayLoop(
    { tenHang: 'Sô cô la thanh có nhân hạt dẻ' },
    { product: { nameVi: 'sô cô la thanh có nhân', evidence: {} }, hypotheses: [{ chapter: '18', heading4: '1806', subheading6: '180632', confidence: 80 }], verify: { searchVi: ['sô cô la thanh'], codes8: ['18063200'], unknowns: [] } },
    { decision: 'HOI', hs: '180632', confidence: 70, reason: '1 dòng', basis: [], conditions: [], alternatives: [], questions: [] },
    ALL_ON,
  );
  assert.equal(polBlock.out.status, 'NEED_FACTS', `checkPolarity phải chặn nâng REVIEW trên 18063200: ${JSON.stringify({ status: polBlock.out.status, hs: polBlock.out.results?.[0]?.hs, st: polBlock.out.hoiTheoSoTay })}`);
  assert.ok((polBlock.out.nextAction?.questions || []).length >= 1, 'giuHoi phải khôi phục câu dự phòng hợp lệ');
  assert.equal(polBlock.out.hoiTheoSoTay?.khongConCauPhanLoai, false, JSON.stringify(polBlock.out.hoiTheoSoTay));
  assert.equal(polBlock.out.hoiTheoSoTay?.soCau, polBlock.out.nextAction.questions.length, JSON.stringify(polBlock.out.hoiTheoSoTay));
});

await checkAsync('D4b. P1-1 tái hiện chan-chot-dong-hoi-r1: loc-unknowns TẮT + R1 còn unknown thật + R2 HOI rỗng phải giữ NEED_FACTS 851590', async () => {
  const unkText = 'Chiều dài đầu tiếp xúc có vượt chuẩn đặc biệt không?';
  const r1Unk = {
    ...MIG_DC_R1,
    verify: { ...MIG_DC_R1.verify, unknowns: [unkText] },
  };
  const res = await chayLoop(MIG_DC_RAW, r1Unk, MIG_R2_HOI, {
    HS_CHAN_CHOT_DONG_HOI_R1: 'on',
    HS_CHE_DO_GIAM_HOI_THUA: 'tu-tra-loi-dong8,tach-truong-khai',
    HS_CHE_DO_EARLY_EXIT_HOI: 'tat',
  });
  assert.equal(res.out.status, 'NEED_FACTS', JSON.stringify({ status: res.out.status, hs: res.out.results?.[0]?.hs, st: res.out.hoiTheoSoTay }));
  assert.equal(res.out.results[0].hs, '851590', JSON.stringify(res.out.results[0]));
  assert.ok((res.out.nextAction?.questions || []).length >= 1, JSON.stringify(res.out.nextAction));
  assert.ok(res.out.nextAction.questions.some((q) => String(q?.questionVi || '').includes(unkText)), JSON.stringify(res.out.nextAction.questions));
  assert.ok((res.out.missing || []).some((m) => String(m || '').includes(unkText)), JSON.stringify(res.out.missing));
  assert.notEqual(res.out.hoiTheoSoTay?.khongConCauPhanLoai, true, JSON.stringify(res.out.hoiTheoSoTay));
  assert.equal(kiemBatBienTrangThai(res.out).dat, true, JSON.stringify(kiemBatBienTrangThai(res.out)));
});

await checkAsync('D5. Ca ngược giữ an toàn: SMC #1384, MCF18 32041900, S45C 82089000, cánh quạt tháp giải nhiệt, nồi điện đa năng #3080', async () => {
  const smcRaw = { tenHang: 'giác hút chân không smc zp-905-08eu' };
  const smcR1 = {
    product: { nameVi: 'giác hút chân không SMC', purpose: 'hút chi tiết', material: 'cao su', evidence: {} },
    hypotheses: [{ chapter: '40', heading4: '4016', subheading6: '401699', confidence: 78 }],
    verify: { searchVi: ['giác hút SMC'], codes8: ['40169999'], unknowns: ['chất liệu đế hút (NBR/silicon/…)'] },
  };
  const smcLoc = locUnknownsEarlyHoi({ r1: smcR1, groundedText: smcRaw.tenHang, loadSoTay: soTayGates.loadSoTay });
  assert.equal(smcLoc.conLai.length, 1);
  const smcRes = await chayLoop(smcRaw, smcR1, { decision: 'HOI', hs: '401699', confidence: 55, reason: 'thiếu NBR/silicon', basis: [], conditions: [], alternatives: [], questions: [] }, { ...ALL_ON, HS_SO_TAY: 'off', HS_CHOT_SOM_CO_KIEM: 'off' });
  assert.equal(smcRes.out.status, 'NEED_FACTS');

  const mcfRaw = { tenHang: 'Chất màu hữu cơ dạng lỏng MCF18' };
  const mcfRes = await chayLoop(mcfRaw, {
    product: { nameVi: 'thuốc màu hữu cơ MCF18', evidence: {} },
    hypotheses: [{ chapter: '32', heading4: '3204', subheading6: '320419', confidence: 65 }],
    verify: { searchVi: ['thuốc màu hữu cơ'], codes8: ['32041900'], unknowns: ['Thành phần hóa học chính xác của chất màu hữu cơ'] },
  }, { decision: 'HOI', hs: '320419', confidence: 50, reason: 'thiếu thành phần', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(mcfRes.out.status, 'NEED_FACTS');

  const s45Raw = { tenHang: 'Thép hợp kim dạng cuộn, kích thước 2,5 x 19 mm, tiêu chuẩn JIS G405 S45C (Cr 0,94 phan tram, Mo 0,16 phan tram)' };
  const s45Res = await chayLoop(s45Raw, {
    product: { nameVi: 'thép hợp kim dạng cuộn S45C', material: 'thép hợp kim', evidence: {} },
    hypotheses: [{ chapter: '82', heading4: '8208', subheading6: '820890', confidence: 60 }],
    verify: { searchVi: ['thép S45C'], codes8: ['82089000'], unknowns: ['Công dụng: làm lưỡi dao cắt hay nguyên liệu thép?'] },
  }, { decision: 'HOI', hs: '820890', confidence: 50, reason: 'thiếu công dụng', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(s45Res.out.status, 'NEED_FACTS');

  const noiRes = await chayLoop({ tenHang: 'nồi điện đa năng dùng cho gia đình, 700W, 220V' }, {
    product: { nameVi: 'nồi điện đa năng', purpose: 'gia dụng', material: 'kim loại và nhựa', evidence: {} },
    hypotheses: [{ chapter: '85', heading4: '8516', subheading6: '851679', confidence: 85 }],
    verify: { searchVi: ['nồi điện đa năng'], codes8: ['85167990'], unknowns: ['Chức năng chính là nấu cơm, lẩu hay nướng?'] },
  }, { decision: 'HOI', hs: '851679', confidence: 55, reason: 'thiếu chức năng chính', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(noiRes.out.status, 'NEED_FACTS');

  const fanGenRes = await chayLoop({ tenHang: 'Cánh quạt tháp giải nhiệt bằng nhựa sợi thủy tinh' }, {
    product: { nameVi: 'Cánh quạt tháp giải nhiệt', purpose: 'tháp giải nhiệt', material: 'nhựa sợi thủy tinh', evidence: {} },
    hypotheses: [{ chapter: '84', heading4: '8414', subheading6: '841490', confidence: 75 }],
    verify: { searchVi: ['cánh quạt tháp giải nhiệt'], codes8: ['84149029', '84195010'], unknowns: ['Hàng nhập riêng rẽ hay đồng bộ cùng tháp làm mát?'] },
  }, { decision: 'HOI', hs: '841490', confidence: 55, reason: 'thiếu hình thức nhập', basis: [], conditions: [], alternatives: [], questions: [] }, ALL_ON);
  assert.equal(fanGenRes.out.status, 'NEED_FACTS');

  const bangCo = require('../data/luat/bang-co.json');
  // 113 cờ lúc gộp #3221, cộng 1 công tắc chế độ HS_THE_BAN_CHAT của ADR-0023 mục 8 (hai cơ chế gộp một cờ).
  assert.ok(bangCo.co.length <= 114, `tổng số cờ không được vượt 114 (không tăng ròng thêm), nhận ${bangCo.co.length}`);
  for (const ten of ALL_NEW_FLAGS) {
    const muc = (bangCo.co || []).find((c) => c.ten === ten);
    assert.equal(muc?.macDinhBat, false, `${ten} phải mặc định tắt`);
    assert.equal(muc?.doiQuyetDinhLLM, true, `${ten} phải khai doiQuyetDinhLLM: true`);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
