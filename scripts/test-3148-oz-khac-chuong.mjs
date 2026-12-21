#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-3148-oz-khac-chuong.mjs — Kiểm định #3148 mục 2:
 * Chặn tờ khai Oz khác chương và khác bản chất (máy 8422 vs túi 3923; bếp từ 8516 vs nồi 7323)
 * khỏi review.reasons và declarationOptions; bảo toàn ca hợp lệ (bộ phận 8708 vs 7616, cùng ngành 8412 vs 8481, đèn 9405 vs 8539).
 * 0 gọi LLM, 0 mạng, 0 byte ASCII phần trăm.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayBoHoiQuy, docBoCa } from './do-hoi-quy-phan-hoi.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
for (const k of ['HS_TIM_TRUOC', 'HS_CHOT_SOM_CO_KIEM', 'HS_LOC_OZ_CHOT_SOM', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'HS_CHOT_SOM_TU_DIEN', 'HS_GHEP_CHUOI']) {
  delete process.env[k];
}

const sha256 = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

const cs = require('../lib/chot-som-co-kiem.js');
const { buildDeclarationOptions } = require('../lib/declaration-options.js');
const { tienLeUngHo } = require('../lib/do-thi/tien-le-ung-ho.js');
const llmTier = require('../lib/llm-tier.js');
const ozSearch = require('../lib/oz-precedent-search.js');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 320));
  }
}

// 1. Hàm thuần laTienLeOzTuongThich & tienLeOzDanDau: chặn máy 8422 trên túi 3923
{
  const bagCtx = {
    topHs: '39232199',
    product: { nameVi: 'Túi màng nhựa đa lớp Grainpak', mechanism: 'không áp dụng', form: 'hoàn chỉnh' },
    partTexts: ['Túi màng nhựa đa lớp dùng đóng gói bảo quản'],
  };
  const ozMay = [
    { hs: '84224000', name: 'Máy hút chân không đóng gói thực phẩm', oz: 5, cov: 84 },
  ];
  check(
    'laTienLeOzTuongThich chặn máy 84224000 trên túi nhựa 39232199',
    cs.laTienLeOzTuongThich(ozMay[0], bagCtx) === false,
  );
  check(
    'tienLeOzDanDau trả null cho 5 tờ khai máy 84224000 trên túi nhựa 39232199',
    cs.tienLeOzDanDau(ozMay, bagCtx) === null,
    cs.tienLeOzDanDau(ozMay, bagCtx),
  );

  // Tương thích vẫn giữ: cùng nhóm/cùng khu vực 84xx, túi giấy 4819, đèn 9405 <-> 8539, bộ phận 8708 <-> 7616
  const giuGiay = cs.laTienLeOzTuongThich({ hs: '48194000', name: 'Túi giấy đóng gói bảo quản', oz: 4, cov: 82 }, bagCtx);
  const giuDen = cs.laTienLeOzTuongThich(
    { hs: '85395210', name: 'Bóng đèn LED chiếu sáng 12W', oz: 4, cov: 80 },
    { topHs: '94051199', product: { nameVi: 'Đèn chùm LED gắn trần', mechanism: 'điện', form: 'hoàn chỉnh' } },
  );
  const giuBoPhan = cs.laTienLeOzTuongThich(
    { hs: '76169990', name: 'Tấm ốp gầm nhôm cho xe', oz: 4, cov: 80 },
    { topHs: '87082999', product: { nameVi: 'Tấm bảo vệ gầm xe', mechanism: 'không áp dụng', form: 'bộ phận' } },
  );
  const giuCungKhu84 = cs.laTienLeOzTuongThich(
    { hs: '84812090', name: 'Van điện từ khí nén', oz: 8, cov: 95 },
    { topHs: '84122100', product: { nameVi: 'Xi lanh khí nén', mechanism: 'khí nén', form: 'hoàn chỉnh' } },
  );
  check(
    'Ca ngược an toàn: giữ túi giấy 4819, đèn 9405/8539, bộ phận xe 8708/7616 và cùng khối máy 84xx',
    giuGiay && giuDen && giuBoPhan && giuCungKhu84,
    { giuGiay, giuDen, giuBoPhan, giuCungKhu84 },
  );
  const chanNoiBepTu = cs.laTienLeOzTuongThich(
    { hs: '73239310', name: 'Nồi inox 3 đáy dùng cho bếp từ', oz: 6, cov: 85 },
    { topHs: '85166090', product: { nameVi: 'Bếp từ đơn 2000W', mechanism: 'điện', form: 'hoàn chỉnh' } },
  );
  check('Chặn nồi inox 7323 "dùng cho bếp từ" kéo vào bếp từ 8516', chanNoiBepTu === false, chanNoiBepTu);

  // Cổng cờ L1 HS_LOC_OZ_CHOT_SOM cho tinHieuTraiNhom: mặc định TẮT giữ hành vi main, bật mới lọc
  delete process.env.HS_LOC_OZ_CHOT_SOM;
  check('HS_LOC_OZ_CHOT_SOM mặc định TẮT', cs.locOzChotSomBat() === false);
  const gBag = { headings: ['3923', '8422'], ozPrecedents: ozMay, mic: null, tradeHints: null };
  const sigOff = cs.tinHieuTraiNhom({
    hs: '39232199',
    gathered: gBag,
    r1: { product: bagCtx.product },
    raw: { tenHang: 'Túi màng nhựa đa lớp Grainpak' },
    productName: 'Túi màng nhựa đa lớp Grainpak',
  });
  check('tinHieuTraiNhom khi HS_LOC_OZ_CHOT_SOM TẮT: giữ nguyên tien-le-oz:8422 như origin/main',
    sigOff.some((s) => s.ma === 'tien-le-oz' && s.nhom === '8422'), sigOff);
  process.env.HS_LOC_OZ_CHOT_SOM = 'on';
  const sigOn = cs.tinHieuTraiNhom({
    hs: '39232199',
    gathered: gBag,
    r1: { product: bagCtx.product },
    raw: { tenHang: 'Túi màng nhựa đa lớp Grainpak' },
    productName: 'Túi màng nhựa đa lớp Grainpak',
  });
  const sigPartOn = cs.tinHieuTraiNhom({
    hs: '87082999',
    gathered: { headings: ['8708', '7616'], ozPrecedents: [{ hs: '76169990', name: 'Tấm ốp gầm nhôm cho xe', oz: 4, cov: 80 }], mic: null, tradeHints: null },
    r1: { product: { nameVi: 'Tấm bảo vệ gầm xe', mechanism: 'không áp dụng', form: 'bộ phận' } },
    raw: { tenHang: 'Tấm bảo vệ gầm xe' },
    productName: 'Tấm bảo vệ gầm xe',
  });
  delete process.env.HS_LOC_OZ_CHOT_SOM;
  check('tinHieuTraiNhom khi HS_LOC_OZ_CHOT_SOM=on: lọc bỏ máy 8422 trên túi 3923 và vẫn giữ bộ phận 7616 cho xe 8708',
    sigOn.length === 0 && sigPartOn.some((s) => s.ma === 'tien-le-oz' && s.nhom === '7616'), { sigOn, sigPartOn });
}

// 2. buildDeclarationOptions: không đưa 84224000 (BLOCKING 08/2023/TT-BCT) vào phương án của túi 3923
{
  const opts = buildDeclarationOptions({
    top: { hs: '39232199', confidence: 90, reason: 'Túi bằng polyme etylen trội 70 phần trăm' },
    results: [{ hs: '39232199', confidence: 90 }],
    dossier: {
      product: { nameVi: 'Túi màng nhựa đa lớp Grainpak', material: 'PE 70 phần trăm / PA 20 / EVOH 10', mechanism: 'không áp dụng', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [],
    },
    gathered: {
      ozPrecedents: [
        { hs: '84224000', name: 'Máy hút chân không đóng gói', oz: 5, cov: 85 },
        { hs: '48194000', name: 'Túi giấy kraft đóng gói bảo quản', oz: 4, cov: 80 },
      ],
    },
    partTexts: ['Túi màng nhựa đa lớp Grainpak dùng đóng gói bảo quản'],
  });
  check(
    'declarationOptions: loại sạch 84224000 khỏi phương án của túi 3923 và không gán nhầm BLOCKING máy',
    opts.every((o) => !o.hs.startsWith('8422')) && opts.some((o) => o.hs === '48194000'),
    opts.map((o) => `${o.kind}:${o.hs}:${o.coChinhSach?.level}`),
  );
}

// 3. End-to-end classifyLoop (LLM giả + ozSearch giả): #3148 Mục 2 sạch cờ review 8422 và sạch declarationOptions 8422
{
  const origCall = llmTier.callLLMJson;
  const origOz = ozSearch.searchOzByKeyword;
  try {
    const r1Bag = {
      product: {
        nameVi: 'Túi màng nhựa đa lớp Grainpak dùng đóng gói bảo quản',
        nameEn: 'Multi-layer plastic packaging bag',
        purpose: 'đóng gói bảo quản',
        mechanism: 'không áp dụng',
        material: 'PE 70 phần trăm / PA 20 / EVOH 10',
        form: 'hoàn chỉnh',
        evidence: { material: 'PE 70 phần trăm / PA 20 / EVOH 10' },
      },
      hypotheses: [{ chapter: '39', heading4: '3923', subheading6: '392321', why: 'túi màng nhựa polyme etylen trội', confidence: 90 }],
      verify: { searchVi: ['túi màng nhựa đóng gói bảo quản'], notesChapters: ['39'], codes8: ['39232199'], unknowns: [] },
    };
    const r2Bag = {
      decision: 'CHOT',
      hs: '39232199',
      confidence: 91,
      reason: 'Túi màng nhựa đa lớp có PE 70 phần trăm là polyme từ etylen chiếm trọng lượng lớn nhất',
      gir: 'GIR 1, GIR 6',
      basis: [{ stream: 'SAN_PHAM', claim: 'PE 70 phần trăm', evidence: 'PE 70 phần trăm / PA 20 / EVOH 10' }],
      conditions: [],
      alternatives: [{ hs: '39232990', whyNot: 'chỉ dùng khi polyme khác chiếm đa số' }],
      questions: [],
    };
    const script = [r1Bag, r2Bag, r2Bag];
    llmTier.callLLMJson = async () => ({ json: script.shift(), provider: 'stub', model: 'stub' });
    ozSearch.searchOzByKeyword = async () => ({
      items: [{ hsCode: '84224000', tenHang: 'Máy hút chân không đóng gói bảo quản', ozCount: 5, matchCoverage: 85 }],
    });

    const { classifyLoop } = require('../lib/engine-loop.js');
    const out = await classifyLoop({
      tenHang: 'Túi màng nhựa đa lớp Grainpak, 1300 x 750 mm, dày 0.08 mm',
      chatLieu: 'PE 70 phần trăm / PA 20 / EVOH 10',
      congDung: 'dùng đóng gói bảo quản',
    }, {});
    const reasons = out.review?.reasons || [];
    const optHs = (out.dossier?.declarationOptions || []).map((o) => o.hs);
    check(
      'classifyLoop end-to-end: không bật cờ review 8422 và không lọt 84224000 vào declarationOptions',
      !reasons.some((r) => /8422/.test(r)) && !optHs.some((c) => c.startsWith('8422')),
      { reasons, optHs },
    );

    // Kiểm tienLeUngHo dùng chung tienLeOzDanDau không trả ozDanDau=8422 hay nồi 7323 cho bếp từ 8516
    const tl = await tienLeUngHo('Túi màng nhựa đóng gói bảo quản', '39232199');
    check('tienLeUngHo: ozDanDau không bị kéo sang máy 8422', tl.ozDanDau === null, tl.ozDanDau);

    ozSearch.searchOzByKeyword = async () => ({
      items: [{ hsCode: '73239310', tenHang: 'Nồi inox 3 đáy dùng cho bếp từ', ozCount: 6, matchCoverage: 85 }],
    });
    const tlBep = await tienLeUngHo('Bếp từ đơn 2000W', '85166090');
    check('tienLeUngHo: ozDanDau không kéo nồi 7323 dùng cho bếp từ vào bếp từ 8516', tlBep.ozDanDau === null, tlBep.ozDanDau);

    // 3b. Chứng minh L1 dưới BỘ CỜ MÁY THẬT (HS_CHOT_SOM_CO_KIEM=on, HS_TIM_TRUOC=on, HS_SO_TAY=full, HS_CLASSIFY_ENGINE=loop):
    // khi HS_LOC_OZ_CHOT_SOM TẮT (mặc định / 'off'), nhánh dừng sớm bị chặn y hệt main (không tự chốt sớm); bật 'on' mới lọc máy 8422.
    const savedProdEnv = {
      HS_CLASSIFY_ENGINE: process.env.HS_CLASSIFY_ENGINE,
      HS_SO_TAY: process.env.HS_SO_TAY,
      HS_CHOT_SOM_CO_KIEM: process.env.HS_CHOT_SOM_CO_KIEM,
      HS_TIM_TRUOC: process.env.HS_TIM_TRUOC,
      HS_TIM_TRUOC_NAP: process.env.HS_TIM_TRUOC_NAP,
      HS_LOC_OZ_CHOT_SOM: process.env.HS_LOC_OZ_CHOT_SOM,
    };
    const restoreProdEnv = () => {
      for (const [k, v] of Object.entries(savedProdEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    };
    const runEarlyExitProd = async (locFlag) => {
      process.env.HS_CLASSIFY_ENGINE = 'loop';
      process.env.HS_SO_TAY = 'full';
      process.env.HS_CHOT_SOM_CO_KIEM = 'on';
      process.env.HS_TIM_TRUOC = 'on';
      process.env.HS_TIM_TRUOC_NAP = '0';
      if (locFlag === undefined) delete process.env.HS_LOC_OZ_CHOT_SOM;
      else process.env.HS_LOC_OZ_CHOT_SOM = locFlag;
      ozSearch.searchOzByKeyword = async () => ({
        items: [{ hsCode: '84224000', tenHang: 'Máy hút chân không đóng gói thực phẩm', ozCount: 5, matchCoverage: 85 }],
      });
      const r1Early = {
        product: {
          nameVi: 'Túi màng nhựa đa lớp Grainpak dùng đóng gói bảo quản',
          nameEn: 'Multi-layer plastic packaging bag',
          purpose: 'đóng gói bảo quản',
          mechanism: 'không áp dụng',
          material: 'PE 70 phần trăm / PA 20 / EVOH 10',
          form: 'hoàn chỉnh',
          evidence: { material: 'PE 70 phần trăm / PA 20 / EVOH 10' },
        },
        hypotheses: [{ chapter: '39', heading4: '3923', subheading6: '392321', why: 'túi màng nhựa polyme etylen trội', confidence: 90 }],
        verify: { searchVi: ['túi màng nhựa đóng gói bảo quản'], notesChapters: ['39'], codes8: ['39232100'], unknowns: ['Kích thước miệng túi'] },
      };
      const q = [r1Early, r2Bag, r2Bag];
      llmTier.callLLMJson = async () => ({ json: JSON.parse(JSON.stringify(q.shift())), provider: 'stub', model: 'stub' });
      const res = await classifyLoop({
        tenHang: 'Túi màng nhựa đa lớp Grainpak, 1300 x 750 mm, dày 0.08 mm',
        chatLieu: 'PE 70 phần trăm / PA 20 / EVOH 10',
        congDung: 'dùng đóng gói bảo quản',
      }, {});
      const gatesNoTime = (res.engine?.gates || []).map((g) => {
        const c = { ...g };
        delete c.ms;
        return c;
      });
      return {
        status: res.status,
        hsCode: res.hsCode,
        rounds: res.engine?.rounds,
        results: res.results?.map((r) => ({ hs: r.hs, decision: r.decision, score: r.score })),
        reviewReasons: res.review?.reasons || [],
        optHs: (res.dossier?.declarationOptions || []).map((o) => o.hs),
        gates: gatesNoTime,
        decision: res.dossier?.decision,
      };
    };
    try {
      const prodDefault = await runEarlyExitProd(undefined);
      const prodExplicitOff = await runEarlyExitProd('off');
      const prodOn = await runEarlyExitProd('on');
      const chanDefault = prodDefault.gates.some((g) => g.earlyExitHoi === false && Array.isArray(g.nhomTrai) && g.nhomTrai.includes('8422'));
      const eeOn = prodOn.gates.some((g) => g.earlyExitHoi === true);
      check(
        'Dưới bộ cờ máy thật (HS_CHOT_SOM_CO_KIEM=on, HS_TIM_TRUOC=on): tắt HS_LOC_OZ_CHOT_SOM khớp nhau SHA-256 và giữ chặn 8422 trong tinHieuTraiNhom; bật mới cho earlyExitHoi',
        sha256(prodDefault) === sha256(prodExplicitOff)
          && chanDefault
          && prodDefault.rounds > prodOn.rounds
          && eeOn
          && !prodDefault.reviewReasons.some((r) => /8422/.test(r))
          && !prodDefault.optHs.some((c) => c.startsWith('8422')),
        {
          shaMatch: sha256(prodDefault) === sha256(prodExplicitOff),
          roundsOff: prodDefault.rounds,
          roundsOn: prodOn.rounds,
          gatesOff: prodDefault.gates,
          gatesOn: prodOn.gates,
        },
      );
    } finally {
      restoreProdEnv();
    }
  } finally {
    llmTier.callLLMJson = origCall;
    ozSearch.searchOzByKeyword = origOz;
  }
}

// 4. Tích hợp bộ hồi quy #3085 (fb-3148-02, 07, 08 đều DAT) + kiểm 0 byte 0x25
{
  const caList = docBoCa().filter((c) => ['fb-3148-02', 'fb-3148-07', 'fb-3148-08'].includes(c.id));
  const kq = await chayBoHoiQuy({ caList });
  check(
    'Bộ hồi quy #3085: cả 3 ca fb-3148-02, fb-3148-07, fb-3148-08 đều DAT (0 lỗi)',
    kq.tong === 3 && kq.dat === 3 && kq.chuaDat === 0 && kq.loiThucThi === 0,
    kq.chiTiet,
  );
  const bad25 = ['scripts/test-3148-oz-khac-chuong.mjs'].filter((rel) => fs.readFileSync(path.join(ROOT, rel)).includes(0x25));
  check('0 byte ASCII 0x25 trong scripts/test-3148-oz-khac-chuong.mjs', bad25.length === 0, bad25);
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
