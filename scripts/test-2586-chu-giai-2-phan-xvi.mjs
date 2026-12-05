#!/usr/bin/env node
/**
 * scripts/test-2586-chu-giai-2-phan-xvi.mjs — Kiểm chứng #2586 (ADR-0004 & ADR-0005, L1):
 *   1. Cờ HS_CHU_GIAI_2_PHAN_XVI mặc định TẮT: 0 byte thay đổi trên prompt vòng 1, prompt/context vòng 2,
 *      lib/classify.js và lib/so-vet/* (đối chiếu sha256 trùng origin/main và golden master 688bf156).
 *   2. Không dùng từ khoá để máy đoán bộ phận thay LLM: chỉ đọc banChatBoPhan / form do LLM vòng 1 chọn.
 *   3. Khi BẬT cờ trên cả 6 mẫu bộ phận thực tế ở #2586 (8483, 8481, 8484, 8424, 8515, 8504):
 *      - vòng 2 nạp nguyên văn Chú giải 2 Phần XVI + bảng loại trừ Chú giải 1 Phần XVI từ data/luat/chu-giai-2-phan-xvi.json;
 *      - kiemVetChuGiai2PhanXVI() kiểm đủ thứ tự 1 -> 2a -> 2b -> 2c và trích nguyên văn;
 *      - kết nối nhẹ vào engine-loop ghi banGhiVet, tuyệt đối không tự ghi đè mã HS bằng luật máy.
 *   4. Ca ngược: từ chối khi bỏ qua bước 2a nhảy sang 2b/2c, bỏ 2b nhảy sang 2c, thiếu vết, hoặc bịa trich.
 */
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.CLASSIFY_BUDGET_MS = '285000';

const ENV_RESET = [
  'HS_CHU_GIAI_2_PHAN_XVI',
  'HS_GON_DAU_RA',
  'HS_MAX_VONG_SUA',
  'HS_SO_TAY',
  'HS_SO_TAY_DONG',
  'HS_EMBED_POOL',
  'HS_TIM_TRUOC',
  'HS_CHOT_SOM_CO_KIEM',
  'HS_HOI_THEO_SO_TAY',
  'HS_FACTS_KHACH',
  'LOOP_PROVIDER',
  'ZAI_WEB_FACTS',
  'LOOP_THINKING_OFF_TIMEOUT_MS',
];
for (const k of ENV_RESET) delete process.env[k];

const llmTier = require('../lib/llm-tier.js');
const ozMod = require('../lib/oz-precedent-search.js');
const savedOz = ozMod.searchOzByKeyword;
ozMod.searchOzByKeyword = async () => ({ items: [] });

let script = [];
let calls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  const { hanChotMs, ...optsClean } = opts;
  calls.push({ system, user, opts: JSON.stringify(optsClean), hanChotMs });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return {
    json: typeof next === 'function' ? next(user, system) : JSON.parse(JSON.stringify(next)),
    provider: 'stub',
    model: 'stub',
  };
};
console.error = () => {};
console.warn = () => {};

const GOC = require('../tests/fixtures/engine-loop-goc/engine-loop.688bf156.js');
const MOI = require('../lib/engine-loop.js');
const CG2 = require('../lib/chu-giai-2-phan-xvi-khach.js');
const { kiemCongAdr0004, kiemVetChuGiai2PhanXVI, MA_LOI_CHU_GIAI_2_PHAN_XVI } = require('../lib/cong-adr-0004.js');
const { taxData } = require('../lib/data.js');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

let pass = 0;
let fail = 0;
const check = (ten, dk, chiTiet = '') => {
  if (dk) {
    pass += 1;
    console.log(`PASS ${ten}`);
  } else {
    fail += 1;
    const msg = typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet);
    console.log(`FAIL ${ten}${msg ? ` — ${msg.slice(0, 400)}` : ''}`);
  }
};

function xoaTruongDoGio(v) {
  if (!v || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (const x of v) xoaTruongDoGio(x); return; }
  for (const k of Object.keys(v)) {
    if (k === 'ms' || /^ms[A-Z]/.test(k)) delete v[k];
    else xoaTruongDoGio(v[k]);
  }
}

async function chayMoPhong(mod, attrs, steps, env = {}) {
  const saved = Object.fromEntries(ENV_RESET.map((k) => [k, process.env[k]]));
  for (const k of ENV_RESET) delete process.env[k];
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  script = steps.map((x) => (typeof x === 'function' || x instanceof Error ? x : JSON.parse(JSON.stringify(x))));
  calls = [];
  let out = null;
  let err = null;
  try {
    out = await mod.classifyLoop(JSON.parse(JSON.stringify(attrs)), { kenhGoi: 'erp' });
  } catch (e) {
    err = String(e?.stack || e);
  } finally {
    for (const k of ENV_RESET) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
  const chuan = out ? JSON.parse(JSON.stringify(out)) : null;
  if (chuan) {
    delete chuan.engine?.phases;
    xoaTruongDoGio(chuan);
  }
  return { calls: calls.map(({ system, user, opts }) => ({ system, user, opts })), out, chuan, err };
}

// ── 1. Kiểm công tắc HS_CHU_GIAI_2_PHAN_XVI ──
delete process.env.HS_CHU_GIAI_2_PHAN_XVI;
check('cờ HS_CHU_GIAI_2_PHAN_XVI mặc định TẮT', CG2.bat() === false);
process.env.HS_CHU_GIAI_2_PHAN_XVI = 'off';
check('cờ off => tắt', CG2.bat() === false);
process.env.HS_CHU_GIAI_2_PHAN_XVI = 'shadow';
check('cờ giá trị lạ => tắt', CG2.bat() === false);
process.env.HS_CHU_GIAI_2_PHAN_XVI = 'on';
check('cờ on => bật', CG2.bat() === true);
delete process.env.HS_CHU_GIAI_2_PHAN_XVI;

// ── 2. Cờ TẮT == origin/main từng byte (sha256) ──
check('sha256 SYS_R1 khớp origin/main', sha(MOI.SYS_R1) === '2ceb6b55f3cced0ece9bca9cb3d004d91654865a94cfc4bd0df130bd63807f8d');
check('sha256 SYS_R2 khớp origin/main', sha(MOI.SYS_R2) === '6d1267b2028d80fa264b4c3bb34fafabfc3dadd80d69fe40714d965077cd5677');
check('sha256 SYS_R1_GON khớp origin/main', sha(MOI.SYS_R1_GON) === 'ce90a4f3f900c0b217a25eaaa535e070e367bb9c75f03106bd7d77be9a6c06e4');
check('sha256 SYS_R2_GON khớp origin/main', sha(MOI.SYS_R2_GON) === 'b9e0628d7b2cc64d0fdd9e5bf619dd5783e8366c04e73fc395ceaa9389247927');
check('sha256 lib/classify.js khớp origin/main (0 byte thay đổi)',
  sha(fs.readFileSync(path.join(ROOT, 'lib/classify.js'), 'utf8')) === 'a2719f5d2cc3576df6fed063beb7879e25a15bc17eb4368497a77b457c138c64');
check('sha256 lib/so-vet/{index,khuon,kiem}.js khớp origin/main (0 byte thay đổi)',
  sha(fs.readFileSync(path.join(ROOT, 'lib/so-vet/index.js'), 'utf8')) === '57cc21d7fb9345ffea0791a73c9fcdc4269a2cef140cf4fd3f9c505f3f2b2cc5'
  && sha(fs.readFileSync(path.join(ROOT, 'lib/so-vet/khuon.js'), 'utf8')) === '64ce7bd6549e7a74ad4851b28cbe60996f3dbfa4bd359a1ae18de808a85fc4b1'
  && sha(fs.readFileSync(path.join(ROOT, 'lib/so-vet/kiem.js'), 'utf8')) === '2f635ecbd4c78a7e163440dc2056e39677e05ac1a72f69f268a870e85f13fac3');

const HOP_GIAM_TOC = {
  tenHang: 'Hộp giảm tốc dùng cho động cơ điện công nghiệp, tỷ số truyền 1:20',
  specs: 'Dùng lắp nối trục động cơ điện; vật liệu vỏ gang',
};
const R1_HOP_GIAM_TOC = {
  product: {
    nameVi: 'hộp giảm tốc động cơ',
    nameEn: 'gearbox for electric motor',
    purpose: 'giảm tốc độ truyền động từ động cơ điện',
    mechanism: 'cơ-tay',
    material: 'gang',
    form: 'bộ phận',
    banChatBoPhan: 'BO_PHAN',
    evidence: { purpose: 'tỷ số truyền 1:20' },
  },
  hypotheses: [
    { chapter: '84', heading4: '8483', subheading6: '848340', why: 'hộp số, bộ giảm tốc thuộc 84.83', confidence: 85 },
    { chapter: '85', heading4: '8501', subheading6: '850152', why: 'động cơ điện', confidence: 40 },
  ],
  verify: { searchVi: ['hộp giảm tốc'], notesChapters: ['84'], codes8: ['84834090'], micQuery: null, unknowns: [] },
};
const R2_HOP_GIAM_TOC_CO = {
  decision: 'CHOT',
  hs: '84834090',
  confidence: 88,
  reason: 'Hộp giảm tốc định danh riêng tại nhóm 84.83 theo Chú giải 2(a) Phần XVI.',
  gir: 'GIR 1',
  basis: [{ stream: 'SAN_PHAM', claim: 'hộp giảm tốc động cơ điện', evidence: 'Hộp giảm tốc dùng cho động cơ điện công nghiệp' }],
  conditions: [],
  alternatives: [{ hs: '85030090', whyNot: '85.03 là bộ phận 2(b) của động cơ 85.01, nhưng hộp giảm tốc đã định danh riêng ở 84.83 theo 2(a)' }],
  questions: [],
};

{
  const tatOff = { HS_GON_DAU_RA: 'off', HS_MAX_VONG_SUA: 'off', LOOP_THINKING_OFF_TIMEOUT_MS: '30000' };
  const gGoc = await chayMoPhong(GOC, HOP_GIAM_TOC, [R1_HOP_GIAM_TOC, R2_HOP_GIAM_TOC_CO], tatOff);
  const gMoiMacDinh = await chayMoPhong(MOI, HOP_GIAM_TOC, [R1_HOP_GIAM_TOC, R2_HOP_GIAM_TOC_CO], tatOff);
  const gMoiOff = await chayMoPhong(MOI, HOP_GIAM_TOC, [R1_HOP_GIAM_TOC, R2_HOP_GIAM_TOC_CO], { ...tatOff, HS_CHU_GIAI_2_PHAN_XVI: 'off' });

  const bGoc = sha(JSON.stringify({ calls: gGoc.calls, out: gGoc.chuan }));
  const bMoiMacDinh = sha(JSON.stringify({ calls: gMoiMacDinh.calls, out: gMoiMacDinh.chuan }));
  const bMoiOff = sha(JSON.stringify({ calls: gMoiOff.calls, out: gMoiOff.chuan }));
  check('cờ TẮT (so với golden master 688bf156): sha256 prompt vòng 1, vòng 2 và đầu ra trùng tuyệt đối',
    bGoc === bMoiMacDinh && bMoiMacDinh === bMoiOff && !gMoiMacDinh.err,
    { bGoc, bMoiMacDinh, bMoiOff, err: gMoiMacDinh.err });

  const dMacDinh = await chayMoPhong(MOI, HOP_GIAM_TOC, [R1_HOP_GIAM_TOC, R2_HOP_GIAM_TOC_CO], {});
  const dOff = await chayMoPhong(MOI, HOP_GIAM_TOC, [R1_HOP_GIAM_TOC, R2_HOP_GIAM_TOC_CO], { HS_CHU_GIAI_2_PHAN_XVI: 'off' });
  check('cờ TẮT (cấu hình mặc định hiện hành): unset == off theo sha256 và không có banChatBoPhan / vetChuGiai2PhanXVI / banGhiVet',
    sha(JSON.stringify({ calls: dMacDinh.calls, out: dMacDinh.chuan })) === sha(JSON.stringify({ calls: dOff.calls, out: dOff.chuan }))
    && !dMacDinh.calls[0].system.includes('banChatBoPhan')
    && !dMacDinh.calls[1].user.includes('CHÚ GIẢI 2 PHẦN XVI — QUY TẮC BẮT BUỘC')
    && !dMacDinh.calls[1].system.includes('vetChuGiai2PhanXVI')
    && dMacDinh.out.banGhiVet === undefined);
}

// ── 3. Không dùng từ khoá đoán bộ phận thay LLM ──
{
  const r1MayHoanChinh = {
    ...R1_HOP_GIAM_TOC,
    product: { ...R1_HOP_GIAM_TOC.product, form: 'hoàn chỉnh', banChatBoPhan: 'MAY_HOAN_CHINH' },
  };
  const kqMay = await chayMoPhong(MOI, { tenHang: 'Động cơ điện liền hộp giảm tốc dùng cho băng tải' }, [r1MayHoanChinh, R2_HOP_GIAM_TOC_CO], { HS_CHU_GIAI_2_PHAN_XVI: 'on' });
  check('KHÔNG đoán từ khoá: tên có "dùng cho" nhưng vòng 1 chọn MAY_HOAN_CHINH => không bơm khối CG2 và không đòi vetChuGiai2PhanXVI',
    kqMay.calls[0].system.includes('banChatBoPhan')
    && !kqMay.calls[1].user.includes('CHÚ GIẢI 2 PHẦN XVI — QUY TẮC BẮT BUỘC')
    && !kqMay.calls[1].system.includes('vetChuGiai2PhanXVI')
    && kqMay.out.banGhiVet === undefined);
  check('đọc từ form="bộ phận" khi không có banChatBoPhan vẫn nhận biết bộ phận',
    CG2.laBoPhanTuVong1({ product: { form: 'bộ phận' } }) === true
    && CG2.laBoPhanTuVong1({ product: { banChatBoPhan: 'KHAC', form: 'bộ phận' } }) === false);
}

// ── 4. Đủ 6 mẫu bộ phận thực tế nêu ở #2586 khi BẬT cờ ──
const TRICH_KHONG_LOAI_CG1 = 'Theo Chú giải 1 của Phần này, Chú giải 1 Chương 84 và Chú giải 1 Chương 85, các bộ phận của máy';
const TRICH_2A_LUAT = 'Các bộ phận đã được định danh tại nhóm nào đó của Chương 84 hoặc 85';
const TRICH_2B_LUAT = 'Các bộ phận khác, nếu phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng cho các loại máy cụ thể';
const TRICH_2C_LUAT = 'Tất cả các bộ phận khác được phân loại trong nhóm thích hợp như 84.09, 84.31';

const SAU_MAU_2586 = [
  {
    ten: '1) hộp giảm tốc động cơ (8501 -> 8483, 2a)',
    attrs: HOP_GIAM_TOC,
    r1: R1_HOP_GIAM_TOC,
    r2: {
      ...R2_HOP_GIAM_TOC_CO,
      vetChuGiai2PhanXVI: {
        buoc1LoaiTru: { daXet: true, apDung: false, diem: null, nhomDich: null, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
        buoc2a: { daXet: true, apDung: true, nhomDich: '8483', nguon: '8483.ten_nhom', trich: 'hộp số và các cơ cấu điều tốc khác, kể cả bộ biến đổi mô men xoắn' },
      },
    },
    hsKyVong: '84834090',
    buocKyVong: 'buoc2a',
  },
  {
    ten: '2) van xả máy giặt (8450 -> 8481, 2a)',
    attrs: { tenHang: 'Van xả nước dùng cho máy giặt công nghiệp', specs: 'Chất liệu: đồng/nhựa; dùng cho máy giặt' },
    r1: {
      product: { nameVi: 'van xả máy giặt', nameEn: 'drain valve for washing machine', purpose: 'xả nước máy giặt', mechanism: 'điện', material: 'đồng', form: 'bộ phận', banChatBoPhan: 'BO_PHAN', evidence: {} },
      hypotheses: [{ chapter: '84', heading4: '8481', subheading6: '848180', why: 'van định danh riêng 84.81', confidence: 86 }, { chapter: '84', heading4: '8450', subheading6: '845090', why: 'máy giặt', confidence: 40 }],
      verify: { searchVi: ['van xả máy giặt'], notesChapters: ['84'], codes8: ['84818099'], micQuery: null, unknowns: [] },
    },
    r2: {
      decision: 'CHOT',
      hs: '84818099',
      confidence: 88,
      reason: 'Van xả được định danh riêng tại nhóm 84.81 theo Chú giải 2(a) Phần XVI.',
      gir: 'GIR 1',
      basis: [{ stream: 'SAN_PHAM', claim: 'van xả nước máy giặt', evidence: 'Van xả nước dùng cho máy giặt công nghiệp' }],
      conditions: [],
      alternatives: [{ hs: '84509090', whyNot: 'không vào bộ phận máy giặt vì đã định danh riêng ở 84.81' }],
      questions: [],
      vetChuGiai2PhanXVI: {
        buoc1LoaiTru: { daXet: true, apDung: false, diem: null, nhomDich: null, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
        buoc2a: { daXet: true, apDung: true, nhomDich: '8481', nguon: '8481.nhom', trich: 'Vòi, van, v.v.., được xếp vào nhóm này ngay cả khi được chuyên môn hoá để dùng trong những máy hoặc thiết bị riêng biệt' },
      },
    },
    hsKyVong: '84818099',
    buocKyVong: 'buoc2a',
  },
  {
    ten: '3) phụ tùng van bơm màng (8413 -> 8484, 2a)',
    attrs: { tenHang: 'Bộ gioăng đệm làm kín bằng tấm kim loại kết hợp vật liệu khác dùng cho van bơm màng', specs: 'Dùng cho bơm màng công nghiệp' },
    r1: {
      product: { nameVi: 'bộ gioăng đệm làm kín van bơm màng', nameEn: 'gasket kit for diaphragm pump valve', purpose: 'làm kín van bơm màng', mechanism: 'không áp dụng', material: 'kim loại và vật liệu khác', form: 'bộ phận', banChatBoPhan: 'BO_PHAN', evidence: {} },
      hypotheses: [{ chapter: '84', heading4: '8484', subheading6: '848490', why: 'bộ đệm gioăng 84.84', confidence: 84 }, { chapter: '84', heading4: '8413', subheading6: '841391', why: 'bộ phận bơm', confidence: 45 }],
      verify: { searchVi: ['bộ gioăng van bơm màng'], notesChapters: ['84'], codes8: ['84849000'], micQuery: null, unknowns: [] },
    },
    r2: {
      decision: 'CHOT',
      hs: '84849000',
      confidence: 86,
      reason: 'Bộ gioăng đệm định danh riêng tại nhóm 84.84 theo Chú giải 2(a) Phần XVI.',
      gir: 'GIR 1',
      basis: [{ stream: 'SAN_PHAM', claim: 'bộ gioăng đệm làm kín', evidence: 'Bộ gioăng đệm làm kín bằng tấm kim loại kết hợp vật liệu khác' }],
      conditions: [],
      alternatives: [{ hs: '84139190', whyNot: 'đã định danh riêng tại 84.84 theo 2(a)' }],
      questions: [],
      vetChuGiai2PhanXVI: {
        buoc1LoaiTru: { daXet: true, apDung: false, diem: null, nhomDich: null, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
        buoc2a: { daXet: true, apDung: true, nhomDich: '8484', nguon: '8484.ten_nhom', trich: 'bộ hoặc một số chủng loại đệm và gioăng tương tự, thành phần khác nhau, được đóng trong các túi' },
      },
    },
    hsKyVong: '84849000',
    buocKyVong: 'buoc2a',
  },
  {
    ten: '4) đầu phun máy phủ keo (8477 -> 8424, 2a)',
    attrs: { tenHang: 'Đầu phun keo cơ khí gắn cho máy phủ keo công nghiệp', specs: 'Cụm vòi phun áp lực chất lỏng dùng cho máy phủ keo' },
    r1: {
      product: { nameVi: 'đầu phun máy phủ keo', nameEn: 'spray nozzle head for glue coating machine', purpose: 'phun áp lực keo lỏng', mechanism: 'cơ-tay', material: 'thép không gỉ', form: 'bộ phận', banChatBoPhan: 'BO_PHAN', evidence: {} },
      hypotheses: [{ chapter: '84', heading4: '8424', subheading6: '842489', why: 'thiết bị phun bắn chất lỏng 84.24', confidence: 82 }, { chapter: '84', heading4: '8477', subheading6: '847790', why: 'máy gia công plastic/cao su', confidence: 40 }],
      verify: { searchVi: ['đầu phun máy phủ keo'], notesChapters: ['84'], codes8: ['84248990'], micQuery: null, unknowns: [] },
    },
    r2: {
      decision: 'CHOT',
      hs: '84248990',
      confidence: 85,
      reason: 'Đầu phun cơ khí thuộc nhóm định danh riêng 84.24 theo Chú giải 2(a) Phần XVI.',
      gir: 'GIR 1',
      basis: [{ stream: 'SAN_PHAM', claim: 'đầu phun keo cơ khí', evidence: 'Đầu phun keo cơ khí gắn cho máy phủ keo công nghiệp' }],
      conditions: [],
      alternatives: [{ hs: '84779039', whyNot: 'định danh riêng tại nhóm 84.24 theo 2(a)' }],
      questions: [],
      vetChuGiai2PhanXVI: {
        buoc1LoaiTru: { daXet: true, apDung: false, diem: null, nhomDich: null, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
        buoc2a: { daXet: true, apDung: true, nhomDich: '8424', nguon: '8424.ten_nhom', trich: 'Thiết bị cơ khí (được điều khiển bằng tay hoặc không) để phun bắn, phun rải hoặc phun áp lực các chất lỏng hoặc chất bột' },
      },
    },
    hsKyVong: '84248990',
    buocKyVong: 'buoc2a',
  },
  {
    ten: '5) tay cáp robot hàn (8428/8544 -> 8515, 2b)',
    attrs: { tenHang: 'Cụm tay cáp chuyên dùng cho robot hàn điện công nghiệp', specs: 'Chỉ dùng cho máy hàn robot nhóm 85.15' },
    r1: {
      product: { nameVi: 'tay cáp robot hàn', nameEn: 'welding robot cable dress pack arm', purpose: 'cụm tay dẫn cáp chuyên dùng cho robot hàn điện', mechanism: 'điện', material: 'hợp kim và vỏ bọc chuyên dụng', form: 'bộ phận', banChatBoPhan: 'BO_PHAN', evidence: {} },
      hypotheses: [{ chapter: '85', heading4: '8515', subheading6: '851590', why: 'bộ phận máy hàn 85.15', confidence: 84 }, { chapter: '84', heading4: '8428', subheading6: '842890', why: 'robot nâng hạ', confidence: 35 }],
      verify: { searchVi: ['tay cáp robot hàn'], notesChapters: ['85'], codes8: ['85159090'], micQuery: null, unknowns: [] },
    },
    r2: {
      decision: 'CHOT',
      hs: '85159090',
      confidence: 87,
      reason: 'Cụm tay cáp không định danh riêng ở 2(a), chỉ dùng cho máy hàn thuộc 85.15 nên xếp 8515.90 theo Chú giải 2(b) Phần XVI.',
      gir: 'GIR 1',
      basis: [{ stream: 'SAN_PHAM', claim: 'chuyên dùng cho robot hàn điện', evidence: 'Cụm tay cáp chuyên dùng cho robot hàn điện công nghiệp' }],
      conditions: [],
      alternatives: [{ hs: '85444299', whyNot: 'không phải dây cáp điện rời đơn thuần mà là cụm bộ phận chuyên dùng cho robot hàn 85.15' }],
      questions: [],
      vetChuGiai2PhanXVI: {
        buoc1LoaiTru: { daXet: true, apDung: false, diem: null, nhomDich: null, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
        buoc2a: { daXet: true, apDung: false, nhomDich: null, nguon: '84.phan', trich: TRICH_2A_LUAT },
        buoc2b: { daXet: true, apDung: true, nhomDich: '8515', nguon: '84.phan', trich: TRICH_2B_LUAT },
      },
    },
    hsKyVong: '85159090',
    buocKyVong: 'buoc2b',
  },
  {
    ten: '6) phụ kiện truyền thông biến tần (8538 -> 8504, 2b)',
    attrs: { tenHang: 'Card mở rộng truyền thông chuyên dùng lắp cho biến tần công nghiệp', specs: 'Chỉ dùng cho biến tần nhóm 85.04' },
    r1: {
      product: { nameVi: 'phụ kiện truyền thông biến tần', nameEn: 'communication option card for inverter', purpose: 'truyền thông điều khiển cho biến tần', mechanism: 'điện', material: 'mạch điện tử', form: 'bộ phận', banChatBoPhan: 'BO_PHAN', evidence: {} },
      hypotheses: [{ chapter: '85', heading4: '8504', subheading6: '850490', why: 'bộ phận của biến tần thuộc 85.04', confidence: 84 }, { chapter: '85', heading4: '8538', subheading6: '853890', why: 'bộ phận tủ đóng cắt', confidence: 40 }],
      verify: { searchVi: ['phụ kiện truyền thông biến tần'], notesChapters: ['85'], codes8: ['85049090'], micQuery: null, unknowns: [] },
    },
    r2: {
      decision: 'CHOT',
      hs: '85049090',
      confidence: 86,
      reason: 'Không định danh riêng ở 2(a), phù hợp chỉ dùng cho biến tần (máy biến đổi điện tĩnh 85.04) nên vào phân nhóm bộ phận của 85.04 theo 2(b).',
      gir: 'GIR 1',
      basis: [{ stream: 'SAN_PHAM', claim: 'chuyên dùng cho biến tần', evidence: 'Card mở rộng truyền thông chuyên dùng lắp cho biến tần công nghiệp' }],
      conditions: [],
      alternatives: [{ hs: '85389090', whyNot: '85.38 dùng cho thiết bị 85.35-85.37, không phải biến tần 85.04' }],
      questions: [],
      vetChuGiai2PhanXVI: {
        buoc1LoaiTru: { daXet: true, apDung: false, diem: null, nhomDich: null, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
        buoc2a: { daXet: true, apDung: false, nhomDich: null, nguon: '84.phan', trich: TRICH_2A_LUAT },
        buoc2b: { daXet: true, apDung: true, nhomDich: '8504', nguon: '84.phan', trich: TRICH_2B_LUAT },
      },
    },
    hsKyVong: '85049090',
    buocKyVong: 'buoc2b',
  },
];

for (const mau of SAU_MAU_2586) {
  const kq = await chayMoPhong(MOI, mau.attrs, [mau.r1, mau.r2], { HS_CHU_GIAI_2_PHAN_XVI: 'on' });
  const r2User = kq.calls[1]?.user || '';
  const r2Sys = kq.calls[1]?.system || '';
  const coNguyenVan = r2User.includes('CHÚ GIẢI 2 PHẦN XVI — QUY TẮC BẮT BUỘC')
    && r2User.includes('(a) Các bộ phận đã được định danh')
    && r2User.includes('(b) Các bộ phận khác, nếu phù hợp')
    && r2User.includes('(c) Tất cả các bộ phận khác')
    && r2User.includes('Bảng loại trừ Chú giải 1 Phần XVI');
  const vetDat = kq.out?.banGhiVet?.laBoPhanPhanXVI === true
    && kq.out?.banGhiVet?.kiem?.dat === true
    && kq.out?.banGhiVet?.kiem?.buocApDung === mau.buocKyVong
    && (kq.out?.banGhiVet?.kiem?.loi || []).length === 0;
  const giuMa = kq.out?.results?.[0]?.hs === mau.hsKyVong;
  check(`mẫu #2586 ${mau.ten}: vòng 2 đủ nguyên văn CG2+CG1, vết đạt (${mau.buocKyVong}), không ghi đè mã (${mau.hsKyVong})`,
    !kq.err && coNguyenVan && r2Sys.includes('vetChuGiai2PhanXVI') && vetDat && giuMa,
    { err: kq.err, coNguyenVan, vet: kq.out?.banGhiVet, hs: kq.out?.results?.[0]?.hs });
}

// ── 5. Kiểm trực tiếp kiemVetChuGiai2PhanXVI & kiemCongAdr0004 (ca thuận + ca ngược) ──
const nguonChung = CG2.taoNguonVanBan({ headings: ['8483', '8481', '8484', '8424', '8515', '8504', '8487', '8548'], taxData });

// Ca bỏ qua bước 2(a) khi nhảy sang 2(b) -> TỪ CHỐI BO_QUA_BUOC_2A
{
  const vetBo2aSang2b = {
    buoc1LoaiTru: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
    buoc2b: { daXet: true, apDung: true, nhomDich: '8515', nguon: '84.phan', trich: TRICH_2B_LUAT },
  };
  const k1 = kiemVetChuGiai2PhanXVI(vetBo2aSang2b, nguonChung);
  check('từ chối ca bỏ qua bước 2a khi nhảy sang 2b (BO_QUA_BUOC_2A)',
    !k1.dat && k1.loi.some((l) => l.ma === 'BO_QUA_BUOC_2A'), k1.loi);

  const vetBo2aDaXetFalse = {
    buoc1LoaiTru: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
    buoc2a: { daXet: false, apDung: false },
    buoc2b: { daXet: true, apDung: true, nhomDich: '8515', nguon: '84.phan', trich: TRICH_2B_LUAT },
  };
  const k1b = kiemVetChuGiai2PhanXVI(vetBo2aDaXetFalse, nguonChung);
  check('từ chối ca đặt buoc2a.daXet=false khi nhảy sang 2b (BO_QUA_BUOC_2A)',
    !k1b.dat && k1b.loi.some((l) => l.ma === 'BO_QUA_BUOC_2A'), k1b.loi);

  // Qua engine-loop: ghi nhận lỗi vào banGhiVet + cảnh báo + review, KHÔNG tự đổi mã HS của LLM
  const r2SaiVet = {
    ...SAU_MAU_2586[4].r2,
    vetChuGiai2PhanXVI: vetBo2aSang2b,
  };
  const kqSai = await chayMoPhong(MOI, SAU_MAU_2586[4].attrs, [SAU_MAU_2586[4].r1, r2SaiVet], { HS_CHU_GIAI_2_PHAN_XVI: 'on' });
  check('engine-loop khi vết bỏ 2a: banGhiVet.kiem.dat=false, bật review + cảnh báo, KHÔNG tự ghi đè hs',
    kqSai.out?.banGhiVet?.kiem?.dat === false
    && kqSai.out?.banGhiVet?.kiem?.loi?.some((l) => l.ma === 'BO_QUA_BUOC_2A')
    && kqSai.out?.antiPatternWarnings?.some((w) => w.id === 'chu-giai-2-phan-xvi-vet')
    && kqSai.out?.review?.needed === true
    && kqSai.out?.results?.[0]?.hs === '85159090',
    { banGhiVet: kqSai.out?.banGhiVet, review: kqSai.out?.review, hs: kqSai.out?.results?.[0]?.hs });
}

// Ca bỏ qua bước 2(a) hoặc 2(b) khi nhảy sang 2(c)
{
  const vetBo2aSang2c = {
    buoc1LoaiTru: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
    buoc2c: { daXet: true, apDung: true, nhomDich: '8487', nguon: '84.phan', trich: TRICH_2C_LUAT },
  };
  const k2a = kiemVetChuGiai2PhanXVI(vetBo2aSang2c, nguonChung);
  check('từ chối ca bỏ qua bước 2a khi nhảy sang 2c',
    !k2a.dat && k2a.loi.some((l) => l.ma === 'BO_QUA_BUOC_2A'), k2a.loi);

  const vetBo2bSang2c = {
    buoc1LoaiTru: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
    buoc2a: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_2A_LUAT },
    buoc2c: { daXet: true, apDung: true, nhomDich: '8487', nguon: '84.phan', trich: TRICH_2C_LUAT },
  };
  const k2b = kiemVetChuGiai2PhanXVI(vetBo2bSang2c, nguonChung);
  check('từ chối ca bỏ qua bước 2b khi nhảy sang 2c (SAI_THU_TU_CHU_GIAI_2_PHAN_XVI)',
    !k2b.dat && k2b.loi.some((l) => l.ma === 'SAI_THU_TU_CHU_GIAI_2_PHAN_XVI' && l.buoc === 'buoc2b'), k2b.loi);
}

// Ca bịa trich không có nguyên văn (kể cả tự đặt tên nguồn lạ) -> TỪ CHỐI TRICH_KHONG_NGUYEN_VAN
{
  const vetBiaTrich = {
    buoc1LoaiTru: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
    buoc2a: { daXet: true, apDung: true, nhomDich: '8483', nguon: 'nguon_tu_che', trich: 'Bộ phận nào tiện thì cứ xếp đại vào nhóm máy chủ không cần xét' },
  };
  const kb = kiemVetChuGiai2PhanXVI(vetBiaTrich, nguonChung);
  check('từ chối ca bịa trich không có nguyên văn trong nguồn luật (TRICH_KHONG_NGUYEN_VAN)',
    !kb.dat && kb.loi.some((l) => l.ma === 'TRICH_KHONG_NGUYEN_VAN' && l.buoc === 'buoc2a'), kb.loi);
}

// Ca ngược hợp lệ đi đủ 1 -> 2a -> 2b -> 2c và ca dừng ở bước 1 (1g)
{
  const vet2cChuan = {
    buoc1LoaiTru: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_KHONG_LOAI_CG1 },
    buoc2a: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_2A_LUAT },
    buoc2b: { daXet: true, apDung: false, nguon: '84.phan', trich: TRICH_2B_LUAT },
    buoc2c: { daXet: true, apDung: true, nhomDich: '8487', nguon: '84.phan', trich: TRICH_2C_LUAT },
  };
  const k2c = kiemVetChuGiai2PhanXVI(vet2cChuan, nguonChung);
  check('ca đi đủ 1 -> 2a -> 2b -> 2c (2c=true) với trích nguyên văn => ĐẠT',
    k2c.dat && k2c.buocApDung === 'buoc2c', k2c.loi);

  const vetLoaiBuoc1 = {
    buoc1LoaiTru: {
      daXet: true,
      apDung: true,
      diem: '1(g)',
      nhomDich: '7318',
      nguon: '84.phan',
      trich: 'Các bộ phận có công dụng chung, như đã xác định trong Chú giải 2 Phần XV, bằng kim loại cơ bản',
    },
  };
  const kl1 = kiemVetChuGiai2PhanXVI(vetLoaiBuoc1, nguonChung);
  check('ca dừng hợp lệ ở bước 1 (loại trừ 1(g)) => ĐẠT buoc1LoaiTru',
    kl1.dat && kl1.buocApDung === 'buoc1LoaiTru', kl1.loi);
}

// Tích hợp trong kiemCongAdr0004() khi truyền laBoPhanPhanXVI / vetChuGiai2PhanXVI
{
  const banGhiThieuVet = {
    ketLuan: 'CHOT',
    maHs: '84834090',
    qt1SoNhom: 1,
    quyTacApDung: ['QT1', 'QT6'],
    laBoPhanPhanXVI: true,
    tang: {
      tang4: { ma: '8483', canCu: [{ nguon: '8483.ten_nhom', trich: 'hộp số và các cơ cấu điều tốc khác' }] },
      tang6: { ma: '848340', canCu: [{ nguon: 'tax.8483', trich: '848340' }] },
      tang8: { ma: '84834090', canCu: [{ nguon: 'tax.8483', trich: '84834090' }] },
    },
  };
  const adrThieu = kiemCongAdr0004(banGhiThieuVet, { nguonVanBan: nguonChung });
  check('kiemCongAdr0004 từ chối khi laBoPhanPhanXVI=true nhưng thiếu vetChuGiai2PhanXVI',
    !adrThieu.dat && adrThieu.loi.some((l) => l.ma === 'THIEU_VET_CHU_GIAI_2_PHAN_XVI'), adrThieu.loi);

  const adrDu = kiemCongAdr0004({
    ...banGhiThieuVet,
    vetChuGiai2PhanXVI: SAU_MAU_2586[0].r2.vetChuGiai2PhanXVI,
  }, { nguonVanBan: nguonChung });
  check('kiemCongAdr0004 ĐẠT khi đủ 3 tầng + đủ vết Chú giải 2 Phần XVI',
    adrDu.dat && adrDu.loi.length === 0, adrDu.loi);
  check('MA_LOI_CHU_GIAI_2_PHAN_XVI xuất đủ mã lỗi chuẩn',
    Object.keys(MA_LOI_CHU_GIAI_2_PHAN_XVI).length === 4);
}

ozMod.searchOzByKeyword = savedOz;
console.log(`\ntest-2586-chu-giai-2-phan-xvi: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
console.log('=== ALL TESTS PASSED ===');
