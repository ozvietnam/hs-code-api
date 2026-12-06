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
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.CLASSIFY_BUDGET_MS = '285000';

const ENV_RESET = [
  'HS_CHU_GIAI_2_PHAN_XVI',
  'HS_CLASSIFY_FAST_FIRST',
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
{
  const tepKhongDung = [
    'lib/classify.js',
    'lib/so-vet/index.js',
    'lib/so-vet/khuon.js',
    'lib/so-vet/kiem.js',
  ];
  const camToken = ['HS_CHU_GIAI_2_PHAN_XVI', 'chu-giai-2-phan-xvi-khach', 'kiemVetChuGiai2PhanXVI', 'MA_LOI_CHU_GIAI_2_PHAN_XVI'];
  const coToken = [];
  for (const rel of tepKhongDung) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const tok of camToken) if (src.includes(tok)) coToken.push(`${rel}:${tok}`);
  }
  check('lib/classify.js và lib/so-vet/* không chứa mã/cờ CG2 Phần XVI', coToken.length === 0, coToken);

  let coOriginMain = false;
  let nhanhHienTai = '';
  try {
    execFileSync('git', ['rev-parse', '--verify', 'origin/main'], { cwd: ROOT, stdio: 'ignore' });
    coOriginMain = true;
    nhanhHienTai = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch { /* bỏ qua trên môi trường CI checkout nông không có origin/main */ }
  if (coOriginMain && nhanhHienTai === 'agy/mac-agy-2586-chu-giai-2-phan-xvi') {
    const diffTep = execFileSync(
      'git',
      ['diff', '--name-only', 'origin/main...HEAD', '--', 'lib/classify.js', 'lib/so-vet/'],
      { cwd: ROOT, encoding: 'utf8' },
    ).trim();
    check('lib/classify.js và lib/so-vet/* không có thay đổi so với origin/main', diffTep === '', diffTep);
  }
}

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

// ── 5. Nhánh bỏ vòng 2 (L6/L11.2) và trạng thái decision="HOI" vòng 2 ──
check('PHU_LUC_R2 hướng dẫn rõ decision="HOI" đặt vetChuGiai2PhanXVI=null và CHOT ghi đủ tuần tự',
  CG2.PHU_LUC_R2.includes('decision là "HOI"') && CG2.PHU_LUC_R2.includes('"vetChuGiai2PhanXVI": null') && CG2.PHU_LUC_R2.includes('decision là "CHOT"'));

// (a) earlyExitConflict: mặc định HS_GON_DAU_RA bật + HS_CHU_GIAI_2_PHAN_XVI=on, bảng CF-cooling-tower-fan-blade
{
  const kqConflict = await chayMoPhong(MOI, {
    tenHang: 'Cánh quạt tháp giải nhiệt nhập riêng rẽ, không kèm các chi tiết khác của tháp',
    specs: 'Phụ tùng thay thế cho quạt công nghiệp của tháp giải nhiệt',
  }, [
    {
      product: {
        nameVi: 'cánh quạt tháp giải nhiệt',
        nameEn: 'cooling tower fan blade',
        purpose: 'làm cánh quay tạo gió trong tháp giải nhiệt',
        mechanism: 'cơ khí',
        material: 'hợp kim nhôm',
        form: 'bộ phận',
        banChatBoPhan: 'BO_PHAN',
      },
      hypotheses: [
        { chapter: '84', heading4: '8414', subheading6: '841490', why: 'bộ phận của quạt 84.14', confidence: 85 },
        { chapter: '84', heading4: '8419', subheading6: '841950', why: 'bộ trao đổi nhiệt / tháp giải nhiệt', confidence: 40 },
      ],
      verify: { searchVi: ['cánh quạt tháp giải nhiệt'], notesChapters: ['84'], codes8: ['84149029'], micQuery: null, unknowns: ['đường kính cánh'] },
    },
  ], { HS_CHU_GIAI_2_PHAN_XVI: 'on' });

  check('(a) earlyExitConflict: bỏ vòng 2 chốt 84149029, banGhiVet CHUA_KIEM_VONG_2, review.needed=false, không cảnh báo CG2',
    !kqConflict.err
    && kqConflict.calls.length === 1
    && kqConflict.out?.results?.[0]?.hs === '84149029'
    && kqConflict.out?.banGhiVet?.trangThai === 'CHUA_KIEM_VONG_2'
    && kqConflict.out?.banGhiVet?.lyDo === 'earlyExitConflict'
    && kqConflict.out?.banGhiVet?.vetChuGiai2PhanXVI === null
    && kqConflict.out?.banGhiVet?.kiem === null
    && kqConflict.out?.review?.needed === false
    && !(kqConflict.out?.antiPatternWarnings || []).some((w) => w.id === 'chu-giai-2-phan-xvi-vet'),
    { err: kqConflict.err, calls: kqConflict.calls.length, hs: kqConflict.out?.results?.[0]?.hs, banGhiVet: kqConflict.out?.banGhiVet, review: kqConflict.out?.review });
}

// (b) earlyExitHoiTuR1
{
  const kqHoiR1 = await chayMoPhong(MOI, {
    tenHang: 'Cụm van điều tiết lắp cho máy công nghiệp',
    specs: 'chưa rõ loại truyền động',
  }, [
    {
      product: {
        nameVi: 'cụm van điều tiết',
        nameEn: 'control valve',
        purpose: 'đóng mở điều tiết dòng lưu chất trong máy',
        mechanism: 'cơ khí',
        material: 'thép',
        form: 'bộ phận',
        banChatBoPhan: 'BO_PHAN',
      },
      hypotheses: [
        { chapter: '84', heading4: '8481', subheading6: '848180', why: 'van thuộc nhóm 84.81', confidence: 55 },
      ],
      verify: { searchVi: ['van điều tiết'], notesChapters: ['84'], codes8: [], micQuery: null, unknowns: ['loại truyền động thủy lực hay khí nén hay tay gạt'] },
    },
  ], { HS_CHU_GIAI_2_PHAN_XVI: 'on' });

  check('(b) earlyExitHoiTuR1: banGhiVet CHUA_KIEM_VONG_2, lyDo=earlyExitHoiTuR1, review.needed=false, không cảnh báo CG2',
    !kqHoiR1.err
    && kqHoiR1.calls.length === 1
    && kqHoiR1.out?.status === 'NEED_FACTS'
    && kqHoiR1.out?.banGhiVet?.trangThai === 'CHUA_KIEM_VONG_2'
    && kqHoiR1.out?.banGhiVet?.lyDo === 'earlyExitHoiTuR1'
    && kqHoiR1.out?.banGhiVet?.vetChuGiai2PhanXVI === null
    && kqHoiR1.out?.banGhiVet?.kiem === null
    && kqHoiR1.out?.review?.needed === false
    && !(kqHoiR1.out?.antiPatternWarnings || []).some((w) => w.id === 'chu-giai-2-phan-xvi-vet'),
    { err: kqHoiR1.err, calls: kqHoiR1.calls.length, status: kqHoiR1.out?.status, banGhiVet: kqHoiR1.out?.banGhiVet, review: kqHoiR1.out?.review });
}

// (c) fastFirst / boQuaVong2
{
  ozMod.searchOzByKeyword = async () => ({
    items: [{ hsCode: '84834090', tenHang: 'Hộp giảm tốc dùng cho động cơ điện công nghiệp', ozCount: 5, matchCoverage: 90 }],
  });
  try {
    const kqFast = await chayMoPhong(MOI, HOP_GIAM_TOC, [R1_HOP_GIAM_TOC], {
      HS_CHU_GIAI_2_PHAN_XVI: 'on',
      HS_CLASSIFY_FAST_FIRST: 'on',
    });
    check('(c) fastFirst (boQuaVong2): bỏ vòng 2 chốt 84834090, banGhiVet CHUA_KIEM_VONG_2, lyDo=fastFirst, review.needed=false, không cảnh báo CG2',
      !kqFast.err
      && kqFast.calls.length === 1
      && kqFast.out?.results?.[0]?.hs === '84834090'
      && kqFast.out?.banGhiVet?.trangThai === 'CHUA_KIEM_VONG_2'
      && kqFast.out?.banGhiVet?.lyDo === 'fastFirst'
      && kqFast.out?.banGhiVet?.vetChuGiai2PhanXVI === null
      && kqFast.out?.banGhiVet?.kiem === null
      && kqFast.out?.review?.needed === false
      && !(kqFast.out?.antiPatternWarnings || []).some((w) => w.id === 'chu-giai-2-phan-xvi-vet'),
      { err: kqFast.err, calls: kqFast.calls.length, hs: kqFast.out?.results?.[0]?.hs, banGhiVet: kqFast.out?.banGhiVet, review: kqFast.out?.review });
  } finally {
    ozMod.searchOzByKeyword = async () => ({ items: [] });
  }
}

// (d) vòng 2 chạy thật trả decision === 'HOI' với vetChuGiai2PhanXVI: null
{
  const kqR2Hoi = await chayMoPhong(MOI, {
    tenHang: 'Chi tiết dẫn hướng truyền động cơ khí lắp trong máy công nghiệp',
    specs: 'bằng thép hợp kim, chưa rõ chỉ dùng riêng cho một máy cụ thể hay là trục truyền động thông dụng',
  }, [
    {
      product: {
        nameVi: 'chi tiết dẫn hướng truyền động cơ khí',
        nameEn: 'mechanical transmission guide part',
        purpose: 'lắp trong cụm truyền động máy công nghiệp',
        mechanism: 'cơ khí',
        material: 'thép hợp kim',
        form: 'bộ phận',
        banChatBoPhan: 'BO_PHAN',
      },
      hypotheses: [
        { chapter: '84', heading4: '8483', subheading6: '848390', why: 'bộ phận truyền động định danh tại 84.83', confidence: 60 },
        { chapter: '84', heading4: '8479', subheading6: '847990', why: 'bộ phận máy công dụng riêng thuộc 84.79', confidence: 55 },
      ],
      verify: { searchVi: ['chi tiết truyền động'], notesChapters: ['84'], codes8: ['84839099'], micQuery: null, unknowns: [] },
    },
    {
      decision: 'HOI',
      hs: '848390',
      confidence: 55,
      reason: 'Chưa rõ chi tiết là bánh răng/trục truyền (84.83 theo 2(a)) hay bộ phận chuyên dùng riêng cho máy nhóm 84.79 (theo 2(b)).',
      gir: 'GIR 1',
      basis: [{ stream: 'SAN_PHAM', claim: 'chi tiết truyền động cơ khí', evidence: 'Chi tiết dẫn hướng truyền động cơ khí lắp trong máy công nghiệp' }],
      conditions: [],
      alternatives: [{ hs: '84799040', whyNot: 'cần xác nhận công năng riêng biệt của máy chủ' }],
      questions: [{ fact: 'công năng chuyên dùng hay chi tiết truyền lực 84.83', question: 'Chi tiết này là bộ phận truyền lực độc lập (bánh răng, trục) hay chỉ dùng riêng cho một máy công nghiệp cụ thể?', whereToFind: 'bản vẽ kỹ thuật hoặc catalogue thiết bị' }],
      vetChuGiai2PhanXVI: null,
    },
  ], { HS_CHU_GIAI_2_PHAN_XVI: 'on' });

  check('(d) vòng 2 decision=HOI với vetChuGiai2PhanXVI=null: DUNG_HOI_THI_CHUA_CHOT_VET, lyDo=HOI, review.needed=false, không cảnh báo CG2',
    !kqR2Hoi.err
    && kqR2Hoi.calls.length === 2
    && kqR2Hoi.out?.status === 'NEED_FACTS'
    && kqR2Hoi.out?.banGhiVet?.trangThai === 'DUNG_HOI_THI_CHUA_CHOT_VET'
    && kqR2Hoi.out?.banGhiVet?.lyDo === 'HOI'
    && kqR2Hoi.out?.banGhiVet?.vetChuGiai2PhanXVI === null
    && kqR2Hoi.out?.banGhiVet?.kiem === null
    && kqR2Hoi.out?.review?.needed === false
    && !(kqR2Hoi.out?.antiPatternWarnings || []).some((w) => w.id === 'chu-giai-2-phan-xvi-vet'),
    { err: kqR2Hoi.err, calls: kqR2Hoi.calls.length, status: kqR2Hoi.out?.status, banGhiVet: kqR2Hoi.out?.banGhiVet, review: kqR2Hoi.out?.review, warnings: kqR2Hoi.out?.antiPatternWarnings });
}

ozMod.searchOzByKeyword = savedOz;
console.log(`\ntest-2586-chu-giai-2-phan-xvi: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
console.log('=== ALL TESTS PASSED ===');
