#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Hồi quy #3080 (ca nồi cơm điện): cờ L1 `HS_PN6_ANH_EM_CHOT_DONG` (mặc định TẮT).
 * - Tắt cờ: giữ nguyên `main` (băm sha256 đầu ra `runLoop` + `hoiTheoSoTay` với LLM giả không đổi).
 * - Bật cờ: khi vòng 1 đoán lệch sang `8516.80` (điện trở đốt nóng), `kiemPhanNhomEarlyHoi` đổi sang `8516.60`,
 *   ghi vết `DOI_PHAN_NHOM`, và tầng chốt dòng chốt `8516.60.10` (`Nồi nấu cơm` qua `ten-khac-8516.json`).
 * - Ca ngược: "nồi điện đa năng", "điện trở đốt nóng dùng cho nồi cơm điện", trường hợp `>= 2` phân nhóm
 *   cùng khớp không tự chốt, và giữ nguyên khi đã chọn phần nhóm có tên khớp mô tả / bộ phận.
 * Thuần tất định, 0 LLM thật, không mạng.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
const llmTier = require('../lib/llm-tier.js');
const engine = require('../lib/engine-loop.js');
const hoiTheoSoTay = require('../lib/hoi-theo-so-tay.js');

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

const NOI_COM_DIEN = 'nồi cơm điện dùng cho gia đình, 700W, 220V';
const NOI_DA_NANG = 'nồi điện đa năng dùng cho gia đình, 700W, 220V';

function taoR1(hs6, nameVi, unknowns = ['Dùng cho thiết bị gia dụng?']) {
  const h4 = hs6.slice(0, 4);
  return {
    product: {
      nameVi,
      nameEn: 'electric appliance',
      purpose: 'gia dụng',
      mechanism: 'điện nhiệt',
      material: 'kim loại và nhựa',
      form: 'hoàn chỉnh',
      evidence: {},
    },
    hypotheses: [
      { chapter: h4.slice(0, 2), heading4: h4, subheading6: hs6, why: 'giả thuyết vòng 1', confidence: 90 },
    ],
    verify: {
      searchVi: [nameVi],
      notesChapters: [h4.slice(0, 2)],
      codes8: [`${hs6}90`],
      unknowns,
    },
  };
}

async function chayLoopGia(tenHang, r1Obj, env = {}) {
  const savedEnv = {};
  for (const [k, v] of Object.entries(env)) {
    savedEnv[k] = process.env[k];
    if (v == null) delete process.env[k]; else process.env[k] = v;
  }
  const origCall = llmTier.callLLMJson;
  let r1Calls = 0;
  let r2Calls = 0;
  llmTier.callLLMJson = async (sys, user, opts) => {
    if (opts?.step === 'understand' || String(sys).includes('Giám định')) {
      r1Calls += 1;
      return { json: r1Obj, provider: 'fake-r1' };
    }
    r2Calls += 1;
    return {
      json: {
        decision: 'HOI',
        hs: r1Obj.hypotheses[0].subheading6,
        confidence: 65,
        reason: 'vòng 2 giả lập',
        basis: [],
        conditions: [],
        alternatives: [],
        questions: [{ fact: 'loại', question: 'Loại cụ thể?' }],
      },
      provider: 'fake-r2',
    };
  };
  try {
    const out = await engine.classifyLoop(
      { tenHang },
      { allowMic: false, kenhGoi: 'api' },
    );
    return { out, r1Calls, r2Calls };
  } finally {
    llmTier.callLLMJson = origCall;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

const sha256 = (obj) => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');

check('1. Mac dinh HS_PN6_ANH_EM_CHOT_DONG phai TAT', () => {
  delete process.env.HS_PN6_ANH_EM_CHOT_DONG;
  assert.equal(engine.batPn6AnhEmChotDong(), false);
});

await checkAsync('2. Ca noi com dien (851680 -> 851660 -> 85166010) va tat co giu nguyen main', async () => {
  const r1NoiCom = taoR1('851680', 'nồi cơm điện', ['Dùng cho máy đúc chữ hoặc máy sắp chữ; dùng cho lò công nghiệp?']);

  // 2a. Cờ TẮT: giữ nguyên earlyExitHoi ở 851680 (y hệt main), không tự đổi sang 851660 (bỏ trống === 'off').
  const offRun = await chayLoopGia(NOI_COM_DIEN, r1NoiCom, {
    HS_SO_TAY: 'full',
    HS_PN6_ANH_EM_CHOT_DONG: null,
    HS_CHAN_CHOT_DONG_HOI_R1: 'on',
    HS_HOI_THEO_SO_TAY: 'on',
  });
  const offExplicitRun = await chayLoopGia(NOI_COM_DIEN, r1NoiCom, {
    HS_SO_TAY: 'full',
    HS_PN6_ANH_EM_CHOT_DONG: 'off',
    HS_CHAN_CHOT_DONG_HOI_R1: 'on',
    HS_HOI_THEO_SO_TAY: 'on',
  });
  assert.equal(offRun.out.status, 'NEED_FACTS');
  assert.equal(offRun.out.results[0].hs, '851680');
  assert.equal(
    (offRun.out.engine?.gates || []).some((g) => g.kiemPhanNhomEarlyHoi === 'DOI_PHAN_NHOM'),
    false,
    JSON.stringify(offRun.out.engine?.gates),
  );
  assert.equal(sha256(offRun.out.results), sha256(offExplicitRun.out.results));
  assert.ok(offRun.r1Calls === 1 && offRun.r2Calls === 0);

  // 2b. Cờ BẬT + chanHoiR1=on: kiemPhanNhomEarlyHoi đổi 851680 -> 851660 và ghi vết DOI_PHAN_NHOM;
  // sau đó hoiTheoSoTay chốt đúng dòng 85166010 (Nồi nấu cơm).
  const onChanRun = await chayLoopGia(NOI_COM_DIEN, r1NoiCom, {
    HS_SO_TAY: 'full',
    HS_PN6_ANH_EM_CHOT_DONG: 'on',
    HS_CHAN_CHOT_DONG_HOI_R1: 'on',
    HS_HOI_THEO_SO_TAY: 'on',
  });
  assert.equal(onChanRun.r2Calls, 0);
  assert.equal(onChanRun.out.results[0].hs, '851660');
  const doiLog = (onChanRun.out.engine?.gates || []).find((g) => g.kiemPhanNhomEarlyHoi === 'DOI_PHAN_NHOM');
  assert.ok(doiLog, JSON.stringify(onChanRun.out.engine?.gates));
  assert.equal(doiLog.tu, '851680');
  assert.equal(doiLog.den, '851660');
  assert.equal(doiLog.nguon, 'so-tay-dong-8-anh-em');
  assert.equal(doiLog.chiTiet?.dongHs, '85166010');

  process.env.HS_HOI_THEO_SO_TAY = 'on';
  try {
    const finalOut = hoiTheoSoTay.apDung(onChanRun.out, { rawAttrs: { tenHang: NOI_COM_DIEN } });
    const qsChan = finalOut.nextAction?.questions || [];
    assert.equal(qsChan.some((q) => q.khoa === 'la_85166010'), false, JSON.stringify(qsChan));
    assert.equal(finalOut.hoiTheoSoTay?.lyDo, 'may-chot-duoc-dong');
  } finally {
    delete process.env.HS_HOI_THEO_SO_TAY;
  }

  // 2c. Cờ BẬT + không bật HS_CHAN_CHOT_DONG_HOI_R1: chính classifyLoop nâng 851660 -> 85166010 trong một lượt.
  const onDirectRun = await chayLoopGia(NOI_COM_DIEN, r1NoiCom, {
    HS_SO_TAY: 'full',
    HS_PN6_ANH_EM_CHOT_DONG: 'on',
    HS_CHAN_CHOT_DONG_HOI_R1: null,
  });
  assert.equal(onDirectRun.out.status, 'REVIEW');
  assert.equal(onDirectRun.out.results[0].hs, '85166010');
});

await checkAsync('3. Ca nguoc: noi dien da nang va dien tro dot nong dung cho noi com dien KHONG bi keo sang 851660', async () => {
  const prev = process.env.HS_PN6_ANH_EM_CHOT_DONG;
  process.env.HS_PN6_ANH_EM_CHOT_DONG = 'on';
  try {
    // 3a. "nồi điện đa năng" ở 851680 hoặc 851679 đều giữ nguyên, không bị kéo sang 851660.
    const kpnDaNang = engine.kiemPhanNhomEarlyHoi({
      ee: { hs: '851680' },
      r1: taoR1('851680', 'nồi điện đa năng'),
      raw: { tenHang: NOI_DA_NANG },
      gathered: { headings: ['8516'] },
      product: { nameVi: 'nồi điện đa năng', form: 'hoàn chỉnh' },
      productText: NOI_DA_NANG,
    });
    assert.equal(kpnDaNang.ok, true);
    assert.equal(kpnDaNang.hs6, '851680');

    // 3b. Hàng thực sự là điện trở đốt nóng / bộ phận dùng cho nồi cơm điện phải giữ nguyên 851680 (RE_TIEN_TO_CONG_DUNG).
    for (const linhKienText of [
      'điện trở đốt nóng bằng điện dùng cho nồi cơm điện 700W',
      'mâm nhiệt dùng cho nồi cơm điện',
      'thanh gia nhiệt dùng cho nồi cơm điện',
      'dây mayso dùng cho nồi cơm điện',
      'cảm biến nhiệt dùng cho nồi cơm điện',
      'vỏ nhựa dùng cho nồi cơm điện',
    ]) {
      const kpnLk = engine.kiemPhanNhomEarlyHoi({
        ee: { hs: '851680' },
        r1: taoR1('851680', linhKienText),
        raw: { tenHang: linhKienText },
        gathered: { headings: ['8516'] },
        product: { nameVi: linhKienText, form: 'hoàn chỉnh' },
        productText: linhKienText,
      });
      assert.equal(kpnLk.ok, true, linhKienText);
      assert.equal(kpnLk.hs6, '851680', linhKienText);
    }

    // 3c. Bộ phận (isPartsLine) ở 960891 ("Ngòi bút máy") không bị kéo sang 960830 ("Bút máy").
    const kpnNgoi = engine.kiemPhanNhomEarlyHoi({
      ee: { hs: '960891' },
      r1: taoR1('960891', 'ngòi bút máy'),
      raw: { tenHang: 'Ngòi bút máy bằng thép không gỉ' },
      gathered: { headings: ['9608'] },
      product: { nameVi: 'ngòi bút máy', form: 'hoàn chỉnh' },
      productText: 'Ngòi bút máy bằng thép không gỉ',
    });
    assert.equal(kpnNgoi.ok, true);
    assert.equal(kpnNgoi.hs6, '960891');

    // 3d. Nhánh cạnh tranh không cho phép kéo: mô tả khớp cả hai anh em 851660 (nồi cơm điện)
    // và 851610 (Bình thủy điện dùng cho gia đình) -> không tự chốt (TRANH_CAP).
    const haiAnhEmText = 'Bình thủy điện dùng cho gia đình và nồi cơm điện dùng cho gia đình';
    const r1Hai = taoR1('851680', 'thiết bị nhiệt');
    const kpnHai = engine.kiemPhanNhomEarlyHoi({
      ee: { hs: '851680' },
      r1: r1Hai,
      raw: { tenHang: haiAnhEmText },
      gathered: { headings: ['8516'] },
      product: { nameVi: 'thiết bị nhiệt', form: 'hoàn chỉnh' },
      productText: haiAnhEmText,
    });
    assert.equal(kpnHai.ok, false, JSON.stringify(kpnHai));
    assert.equal(kpnHai.lyDo, 'SO_TAY_PHAN_NHOM_6_TRANH_CHAP');
  } finally {
    if (prev == null) delete process.env.HS_PN6_ANH_EM_CHOT_DONG; else process.env.HS_PN6_ANH_EM_CHOT_DONG = prev;
  }
});

check('4. ReDoS: kiemPhanNhomEarlyHoi bat co khong treo tren 40.000 tu lap', () => {
  const prev = process.env.HS_PN6_ANH_EM_CHOT_DONG;
  process.env.HS_PN6_ANH_EM_CHOT_DONG = 'on';
  try {
    const text = 'thiet bi dien '.repeat(20000);
    const t0 = performance.now();
    const kpn = engine.kiemPhanNhomEarlyHoi({
      ee: { hs: '851680' },
      r1: taoR1('851680', 'thiết bị điện'),
      raw: { tenHang: text },
      gathered: { headings: ['8516'] },
      product: { nameVi: 'thiết bị điện', form: 'hoàn chỉnh' },
      productText: text,
    });
    const ms = performance.now() - t0;
    assert.equal(kpn.ok, true);
    assert.ok(ms < 2000, `Expected <2000ms, got ${ms.toFixed(1)}ms`);
  } finally {
    if (prev == null) delete process.env.HS_PN6_ANH_EM_CHOT_DONG; else process.env.HS_PN6_ANH_EM_CHOT_DONG = prev;
  }
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
