#!/usr/bin/env node
/**
 * Kiểm tra sửa gốc lỗi cơ chế A1 + A2 sau hai cờ L1 mặc định TẮT:
 *   1. HS_NGAN_SACH_VONG_3 (lib/engine-loop.js + lib/chot-som-co-kiem.js):
 *      - Hạ RETRY_MIN_LEFT_MS 80.000 -> 25.000 ms khi bật (tương thích BUDGET_MS_MAC_DINH=85.000 ms) để vòng 3 cứu ca
 *        bị chặn / mã rỗng ở vòng 2 (luat2:3 Inulin 11082000, luat2:29 Huawei Band 10 91021200).
 *      - Lọc tien-le-oz khi danh từ đầu sản phẩm không giao với tên tờ khai hay nhóm đích (chặn 3924 kéo lệch 110820).
 *   2. HS_CHOT_DONG_LOC_PHU (lib/so-tay-gates.js chotDong8):
 *      - Không bóc điều kiện phụ (cachDieuKhien, phamViSuDung, hoatDongBangDien) vào missingFacts khi dòng/nút cha có
 *        tenLoai/dungCho với khongTatDinh và soChu !== 'THOA' đang CHUA_BIET (630790, 960390, 460199, 841490).
 *      - Trong HOAC đối lập dangCuon vs dangToChuNhat (48114190), khi dangCuon=true mà mô tả không nhắc dạng tờ/tấm
 *        hình chữ nhật thì đánh giá dangToChuNhat là TRAI để chốt đúng 48114190.
 */
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of [
  'HS_NGAN_SACH_VONG_3', 'HS_CHOT_DONG_LOC_PHU', 'HS_CHOT_SOM_CO_KIEM',
  'HS_CLASSIFY_FAST_FIRST', 'HS_SO_TAY', 'HS_TIM_TRUOC', 'HS_HO_SO', 'HS_FACTS_KHACH',
]) {
  delete process.env[k];
}

const llmTier = require('../lib/llm-tier.js');
const ozSearch = require('../lib/oz-precedent-search.js');
const micMod = require('../lib/mic-lookup.js');
const { classifyLoop } = require('../lib/engine-loop.js');
const cs = require('../lib/chot-som-co-kiem.js');
const sg = require('../lib/so-tay-gates.js');

let script = [];
let llmCalls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  llmCalls.push({ r1: String(system).startsWith('VÒNG 1'), step: opts.step, user: String(user) });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user, system) : JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};

let ozItems = [];
ozSearch.searchOzByKeyword = async () => ({ items: JSON.parse(JSON.stringify(ozItems)) });

let micPages = [];
micMod.micLookup = async () => ({ pages: JSON.parse(JSON.stringify(micPages)), cached: false });

console.error = () => {};
console.warn = () => {};

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra ? ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra).slice(0, 500)}` : ''}`);
  }
};

// ── 1. Hai cờ mới mặc định TẮT ──────────────────────────────────────────────────────────────────
check('HS_NGAN_SACH_VONG_3 mặc định TẮT', cs.nganSachVong3Bat() === false);
check('HS_CHOT_DONG_LOC_PHU mặc định TẮT', sg.chotDongLocPhuBat() === false);
for (const v of ['on', '1', 'true', 'yes', 'ON']) {
  process.env.HS_NGAN_SACH_VONG_3 = v;
  process.env.HS_CHOT_DONG_LOC_PHU = v;
  check(`cờ bật với "${v}"`, cs.nganSachVong3Bat() && sg.chotDongLocPhuBat());
}
for (const v of ['off', '0', 'false', '']) {
  process.env.HS_NGAN_SACH_VONG_3 = v;
  process.env.HS_CHOT_DONG_LOC_PHU = v;
  check(`cờ tắt với "${v}"`, !cs.nganSachVong3Bat() && !sg.chotDongLocPhuBat());
}
delete process.env.HS_NGAN_SACH_VONG_3;
delete process.env.HS_CHOT_DONG_LOC_PHU;

// ── 2. Lọc tien-le-oz trong lib/chot-som-co-kiem.js ───────────────────────────────────────────────
{
  const INULIN_TEXT = 'Inulin dạng bột làm phụ gia thực phẩm, hàm lượng inulin trên 94 phần trăm, đóng bao 20kg';
  const OZ_3924 = [
    { q: 'phụ gia thực phẩm', hs: '39249090', name: 'Hộp đựng thực phẩm bằng nhựa', oz: 1, cov: 77 },
    { q: 'phụ gia thực phẩm', hs: '39249090', name: 'Khay đựng đồ nhựa', oz: 1, cov: 77 },
    { q: 'phụ gia thực phẩm', hs: '39249090', name: 'Hộp đựng', oz: 1, cov: 77 },
  ];
  const gathered3924 = { headings: ['1108'], ozPrecedents: OZ_3924, mic: null, tradeHints: null };

  const offSig = cs.tinHieuTraiNhom({ hs: '110820', gathered: gathered3924, raw: { tenHang: INULIN_TEXT }, productName: 'Inulin dạng bột', productText: INULIN_TEXT });
  check('tien-le-oz TẮT cờ: 3924 vẫn bắn tín hiệu trái nhóm như cũ', offSig.some((x) => x.ma === 'tien-le-oz' && x.nhom === '3924'), offSig);

  process.env.HS_NGAN_SACH_VONG_3 = 'on';
  const onSig = cs.tinHieuTraiNhom({ hs: '110820', gathered: gathered3924, raw: { tenHang: INULIN_TEXT }, productName: 'Inulin dạng bột', productText: INULIN_TEXT });
  check('tien-le-oz BẬT cờ: lọc bỏ 3924 nhựa gia dụng khỏi Inulin 110820', onSig.length === 0, onSig);

  // CA NGƯỢC: van điện từ 8412 vs tiền lệ Oz van 8481 vẫn phải giữ tín hiệu trái nhóm
  const TEN_VAN = 'Van điện từ khí nén 5/2 thân nhôm, cổng ren 1/4 inch, dùng điều khiển xi lanh khí nén';
  const OZ_VAN = [
    { q: 'van điện từ', hs: '84812090', name: 'Van điện từ khí nén', oz: 11, cov: 100 },
    { q: 'van điện từ', hs: '84812090', name: 'Van điện từ', oz: 6, cov: 100 },
  ];
  const vanSig = cs.tinHieuTraiNhom({ hs: '841221', gathered: { headings: ['8412', '8481'], ozPrecedents: OZ_VAN, mic: null, tradeHints: null }, raw: { tenHang: TEN_VAN }, productName: 'Van điện từ khí nén 5/2', productText: TEN_VAN });
  check('tien-le-oz BẬT cờ, CA NGƯỢC: van điện từ 8412 vs 8481 vẫn giữ tín hiệu', vanSig.some((x) => x.ma === 'tien-le-oz' && x.nhom === '8481'), vanSig);
  delete process.env.HS_NGAN_SACH_VONG_3;
}

// ── 3. Ngân sách vòng 3 qua classifyLoop (luat2:3 Inulin & luat2:29 Huawei Band 10) ───────────────
async function chayLoop(raw, steps, { env = {}, oz = [], mic = [], hanChotConMs = 78000 } = {}) {
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  script = [...steps];
  llmCalls = [];
  ozItems = oz;
  micPages = mic;
  let out;
  try {
    out = await classifyLoop(raw, { hanChotMs: Date.now() + hanChotConMs, mic: mic.length > 0 });
  } finally {
    for (const k of Object.keys(env)) delete process.env[k];
  }
  return { out, calls: llmCalls, gates: out.engine?.gates || [] };
}

{
  // Ca luat2:3 Inulin: giả lập vòng 2 trả hs rỗng (MA_KHONG_TON_TAI), vòng 3 cứu về 11082000 với 78s còn lại
  const INULIN = { tenHang: 'Inulin dạng bột làm phụ gia thực phẩm, hàm lượng inulin trên 94 phần trăm, đóng bao 20kg' };
  const R1_INULIN = {
    product: { nameVi: 'Inulin dạng bột', nameEn: 'Inulin powder', purpose: 'phụ gia thực phẩm', mechanism: 'chất xơ thực phẩm', material: 'inulin', form: 'bột', evidence: {} },
    hypotheses: [{ chapter: '11', heading4: '1108', subheading6: '110820', why: 'inulin trong nhóm 1108', confidence: 95 }],
    verify: { searchVi: ['inulin dạng bột', 'phụ gia thực phẩm'], codes8: ['11082000'], unknowns: ['nguồn gốc thực vật'] },
  };
  const R1_INULIN_KHONG_UNK = { ...R1_INULIN, verify: { ...R1_INULIN.verify, unknowns: [] } };
  const R2_RONG = { decision: 'CHOT', hs: '', confidence: 40, reason: 'thiếu mã', basis: [], conditions: [], alternatives: [], questions: [] };
  const R3_INULIN = {
    decision: 'CHOT', hs: '11082000', confidence: 92, reason: 'Inulin thuộc dòng 1108.20.00',
    basis: [{ stream: 'SAN_PHAM', claim: 'Inulin dạng bột', evidence: 'Inulin dạng bột làm phụ gia thực phẩm' }],
    conditions: [], alternatives: [], questions: [],
  };
  const OZ_3924_RAW = [
    { hsCode: '39249090', tenHang: 'Hộp đựng thực phẩm bằng nhựa', ozCount: 1, matchCoverage: 77 },
    { hsCode: '39249090', tenHang: 'Khay đựng đồ nhựa', ozCount: 1, matchCoverage: 77 },
    { hsCode: '39249090', tenHang: 'Hộp đựng', ozCount: 1, matchCoverage: 77 },
  ];

  // TRƯỚC (cờ tắt): với HS_CHOT_SOM_CO_KIEM=on + 78s còn lại (< 80s), 3924 chặn earlyExitHoi -> vòng 2 rỗng -> vòng 3 bị cắt cứng -> NEEDS_EXPERT
  const inuTat = await chayLoop(INULIN, [R1_INULIN, R2_RONG, R3_INULIN], {
    env: { HS_CHOT_SOM_CO_KIEM: 'on', HS_SO_TAY: 'full' },
    oz: OZ_3924_RAW,
    hanChotConMs: 78000,
  });
  check('luat2:3 Inulin TRƯỚC (cờ tắt): 3924 chặn R1 + vòng 3 bị cắt ở 78s -> NEEDS_EXPERT rỗng',
    inuTat.out.status === 'NEEDS_EXPERT' && !inuTat.out.results?.[0]?.hs && inuTat.gates.some((g) => /hết ngân sách thời gian/.test(g.note || '')),
    { status: inuTat.out.status, hs: inuTat.out.results?.[0]?.hs, rounds: inuTat.out.engine?.rounds, gates: inuTat.gates });

  // SAU (HS_NGAN_SACH_VONG_3=on): (a) khi không dùng earlyExitHoi (unknowns rỗng), vòng 2 rỗng tại 78s còn lại -> vòng 3 chạy ra 11082000!
  const inuVong3 = await chayLoop(INULIN, [R1_INULIN_KHONG_UNK, R2_RONG, R3_INULIN], {
    env: { HS_CHOT_SOM_CO_KIEM: 'on', HS_NGAN_SACH_VONG_3: 'on', HS_SO_TAY: 'full' },
    oz: OZ_3924_RAW,
    hanChotConMs: 78000,
  });
  check('luat2:3 Inulin SAU (HS_NGAN_SACH_VONG_3=on, vòng 2 rỗng còn 78s): vòng 3 chạy ra đúng 11082000',
    inuVong3.out.status === 'REVIEW' && inuVong3.out.results?.[0]?.hs === '11082000' && inuVong3.out.engine?.rounds === 3,
    { status: inuVong3.out.status, hs: inuVong3.out.results?.[0]?.hs, rounds: inuVong3.out.engine?.rounds });

  // SAU (HS_NGAN_SACH_VONG_3=on): (b) 3924 không còn chặn nhầm earlyExitHoi của 110820
  const inuEarly = await chayLoop(INULIN, [R1_INULIN, R2_RONG, R3_INULIN], {
    env: { HS_CHOT_SOM_CO_KIEM: 'on', HS_NGAN_SACH_VONG_3: 'on', HS_SO_TAY: 'full' },
    oz: OZ_3924_RAW,
    hanChotConMs: 78000,
  });
  check('luat2:3 Inulin SAU (HS_NGAN_SACH_VONG_3=on): 3924 không chặn nhầm earlyExitHoi của 110820',
    !inuEarly.gates.some((g) => (g.nhomTrai || []).includes('3924')) && String(inuEarly.out.results?.[0]?.hs || '').startsWith('110820'),
    { status: inuEarly.out.status, hs: inuEarly.out.results?.[0]?.hs, gates: inuEarly.gates });

  // CA NGƯỢC: còn dưới 25.000 ms (vd 20.000 ms) vẫn phải dừng vòng 3 để không quá giờ
  const inuItGio = await chayLoop(INULIN, [R1_INULIN_KHONG_UNK, R2_RONG, R3_INULIN], {
    env: { HS_NGAN_SACH_VONG_3: 'on', HS_SO_TAY: 'full' },
    hanChotConMs: 20000,
  });
  check('CA NGƯỢC ngân sách < 25s (20s còn lại): vẫn dừng vòng 3 an toàn',
    inuItGio.out.engine?.rounds === 2 && inuItGio.gates.some((g) => /hết ngân sách thời gian/.test(g.note || '')),
    { rounds: inuItGio.out.engine?.rounds, gates: inuItGio.gates });
}

{
  // Ca luat2:29 Huawei Band 10: vòng 2 trả 85176259 bị MIC chặn (2 shop 9113), 76s còn lại -> vòng 3 cứu về 91021200
  const BAND10 = { tenHang: 'Vòng đeo tay thông minh Huawei Band 10 màn hình cảm ứng AMOLED, xem giờ, kết nối điện thoại' };
  const R1_BAND = {
    product: { nameVi: 'Vòng đeo tay thông minh Huawei Band 10', nameEn: 'Huawei Band 10 smart band', purpose: 'xem giờ, kết nối điện thoại', mechanism: 'màn hình AMOLED', material: 'nhựa, silicon', form: 'hoàn chỉnh', model: 'Band 10', evidence: {} },
    hypotheses: [
      { chapter: '91', heading4: '9102', subheading6: '910212', why: 'đồng hồ đeo tay hiển thị quang điện tử', confidence: 75 },
      { chapter: '85', heading4: '8517', subheading6: '851762', why: 'thiết bị thu phát đeo tay', confidence: 70 },
    ],
    verify: { searchVi: ['vòng đeo tay thông minh'], codes8: ['91021200', '85176259'], micQuery: 'smart band', unknowns: [] },
  };
  const R2_BAND_SAI = {
    decision: 'CHOT', hs: '85176259', confidence: 80, reason: 'chọn 85176259',
    basis: [{ stream: 'SAN_PHAM', claim: 'kết nối điện thoại', evidence: 'kết nối điện thoại' }],
    conditions: [], alternatives: [{ hs: '91021200', whyNot: 'đồng hồ' }], questions: [],
  };
  const R3_BAND_DUNG = {
    decision: 'CHOT', hs: '91021200', confidence: 88, reason: 'Theo 18804/TB-CHQ: đồng hồ đeo tay có màn hình quang điện tử AMOLED 9102.12.00',
    basis: [{ stream: 'SAN_PHAM', claim: 'xem giờ màn hình AMOLED', evidence: 'màn hình cảm ứng AMOLED, xem giờ' }],
    conditions: [], alternatives: [{ hs: '85176259', whyNot: 'chức năng chính xem giờ' }], questions: [],
  };
  const MIC_BAND = [
    { shop: 'shop-1', url: 'https://example.com/1', name: 'Watch band', hsCode: '91139000' },
    { shop: 'shop-2', url: 'https://example.com/2', name: 'Watch strap', hsCode: '91139000' },
  ];

  const bandTat = await chayLoop(BAND10, [R1_BAND, R2_BAND_SAI, R3_BAND_DUNG], {
    env: { HS_SO_TAY: 'full' },
    mic: MIC_BAND,
    hanChotConMs: 76000,
  });
  check('luat2:29 Band 10 TRƯỚC (cờ tắt, 76s còn lại): vòng 3 bị cắt cứng -> NEEDS_EXPERT 85176259',
    bandTat.out.status === 'NEEDS_EXPERT' && bandTat.out.results?.[0]?.hs === '85176259' && bandTat.out.engine?.rounds === 2,
    { status: bandTat.out.status, hs: bandTat.out.results?.[0]?.hs, rounds: bandTat.out.engine?.rounds });

  const bandBat = await chayLoop(BAND10, [R1_BAND, R2_BAND_SAI, R3_BAND_DUNG], {
    env: { HS_NGAN_SACH_VONG_3: 'on', HS_SO_TAY: 'full' },
    mic: MIC_BAND,
    hanChotConMs: 76000,
  });
  check('luat2:29 Band 10 SAU (HS_NGAN_SACH_VONG_3=on, 76s còn lại): vòng 3 chạy ra đúng 91021200 (REVIEW)',
    bandBat.out.status === 'REVIEW' && bandBat.out.results?.[0]?.hs === '91021200' && bandBat.out.engine?.rounds === 3,
    { status: bandBat.out.status, hs: bandBat.out.results?.[0]?.hs, rounds: bandBat.out.engine?.rounds });
}

// ── 4. Lọc điều kiện phụ & đối lập cuộn↔tờ trong chotDong8 (HS_CHOT_DONG_LOC_PHU) ───────────────
{
  const runChotDong = (hs, productText, on = false) => {
    if (on) process.env.HS_CHOT_DONG_LOC_PHU = 'on';
    else delete process.env.HS_CHOT_DONG_LOC_PHU;
    try { return sg.chotDong8({ hs, productText }); }
    finally { delete process.env.HS_CHOT_DONG_LOC_PHU; }
  };

  // (a) luat2:23 630790
  const txt6307 = 'Bộ toan áo phẫu thuật khớp gối bằng vải không dệt polypropylene, dùng trong phòng mổ';
  const r6307Off = runChotDong('630790', txt6307, false);
  const r6307On = runChotDong('630790', txt6307, true);
  check('luat2:23 630790 TRƯỚC: rẽ xuống 63079061 hỏi lạc đề phamViSuDung',
    r6307Off.ketQua === 'THIEU_SO_LIEU' && (r6307Off.missingFacts || []).some((m) => m.fact === 'phamViSuDung'), r6307Off);
  check('luat2:23 630790 SAU: bỏ phamViSuDung -> KHONG_THE_CHOT ranh-gioi-so-chu-khong-tat-dinh',
    r6307On.ketQua === 'KHONG_THE_CHOT' && r6307On.lyDo === 'ranh-gioi-so-chu-khong-tat-dinh', r6307On);
  const r6307Nguoc = runChotDong('630790', 'Đai an toàn dùng trên công trường', true);
  check('630790 CA NGƯỢC: đúng "đai an toàn" (soChu=THOA) vẫn hỏi phamViSuDung',
    r6307Nguoc.ketQua === 'THIEU_SO_LIEU' && (r6307Nguoc.missingFacts || []).some((m) => m.fact === 'phamViSuDung'), r6307Nguoc);

  // (b) luat2:30 960390
  const txt9603 = 'Bó sợi monofilament polyester dài 52mm bó tròn đường kính 6cm, làm đầu cọ sơn';
  const r9603Off = runChotDong('960390', txt9603, false);
  const r9603On = runChotDong('960390', txt9603, true);
  check('luat2:30 960390 TRƯỚC: lọt câu lạc đề cachDieuKhien từ 96039020',
    r9603Off.ketQua === 'THIEU_SO_LIEU' && (r9603Off.missingFacts || []).some((m) => m.fact === 'cachDieuKhien'), r9603Off);
  check('luat2:30 960390 SAU: bỏ cachDieuKhien -> KHONG_THE_CHOT ranh-gioi-so-chu-khong-tat-dinh',
    r9603On.ketQua === 'KHONG_THE_CHOT' && r9603On.lyDo === 'ranh-gioi-so-chu-khong-tat-dinh', r9603On);
  const r9603Nguoc = runChotDong('960390', 'Dụng cụ cơ học để quét sàn', true);
  check('960390 CA NGƯỢC: đúng "dụng cụ cơ học quét sàn" vẫn hỏi cachDieuKhien',
    r9603Nguoc.ketQua === 'THIEU_SO_LIEU' && (r9603Nguoc.missingFacts || []).some((m) => m.fact === 'cachDieuKhien'), r9603Nguoc);

  // (c) luat2:41 460199
  const txt4601 = 'Dây tết bện 3 tao dây filament nylon đen, mỗi tao 274 sợi monofilament 0,2 mm';
  const r4601Off = runChotDong('460199', txt4601, false);
  const r4601On = runChotDong('460199', txt4601, true);
  check('luat2:41 460199 TRƯỚC: lọt tenLoai + cachDieuKhien từ 46019930',
    r4601Off.ketQua === 'THIEU_SO_LIEU' && (r4601Off.missingFacts || []).some((m) => m.fact === 'cachDieuKhien') && (r4601Off.missingFacts || []).some((m) => m.fact === 'tenLoai'), r4601Off);
  check('luat2:41 460199 SAU: loại bỏ tenLoai và cachDieuKhien từ 46019930',
    !(r4601On.missingFacts || []).some((m) => m.fact === 'cachDieuKhien' || m.fact === 'tenLoai'), r4601On);
  const r4601Nguoc = runChotDong('460199', 'Màn che bằng tre', true);
  check('460199 CA NGƯỢC: đúng "màn che" (soChu=THOA) vẫn hỏi cachDieuKhien',
    r4601Nguoc.ketQua === 'THIEU_SO_LIEU' && (r4601Nguoc.missingFacts || []).some((m) => m.fact === 'cachDieuKhien'), r4601Nguoc);

  // (d) tb-tchq:32 841490
  const txt8414 = 'Bộ cánh quạt tháp giải nhiệt không gồm motor, nhập riêng rẽ không kèm chi tiết khác của tháp';
  const r8414Off = runChotDong('841490', txt8414, false);
  const r8414On = runChotDong('841490', txt8414, true);
  check('tb-tchq:32 841490 TRƯỚC: rẽ xuống 8414904 hỏi lạc đề hoatDongBangDien',
    r8414Off.ketQua === 'THIEU_SO_LIEU' && (r8414Off.missingFacts || []).some((m) => m.fact === 'hoatDongBangDien'), r8414Off);
  check('tb-tchq:32 841490 SAU: bỏ hoatDongBangDien -> KHONG_THE_CHOT ranh-gioi-so-chu-khong-tat-dinh',
    r8414On.ketQua === 'KHONG_THE_CHOT' && r8414On.lyDo === 'ranh-gioi-so-chu-khong-tat-dinh', r8414On);
  const r8414Nguoc = runChotDong('841490', 'Bộ phận của hàng hóa thuộc phân nhóm 8414.10', true);
  check('841490 CA NGƯỢC: đúng 8414.10 vẫn hỏi hoatDongBangDien',
    r8414Nguoc.ketQua === 'THIEU_SO_LIEU' && (r8414Nguoc.missingFacts || []).some((m) => m.fact === 'hoatDongBangDien'), r8414Nguoc);

  // (e) tb-tchq:15 481141
  const txt4811 = 'Giấy tự dính HTMLS-W (100 cm x 3000 m) dùng làm nhãn, nhạy nhiệt, chưa in, dạng cuộn, rộng 100 cm';
  const r4811Off = runChotDong('481141', txt4811, false);
  const r4811On = runChotDong('481141', txt4811, true);
  check('tb-tchq:15 481141 TRƯỚC: kẹt THIEU_SO_LIEU (dangCuon/chieuRong/dangToChuNhat)',
    r4811Off.ketQua === 'THIEU_SO_LIEU' && (r4811Off.missingFacts || []).some((m) => m.fact === 'dangToChuNhat'), r4811Off);
  check('tb-tchq:15 481141 SAU: dangCuon=true phủ định dangToChuNhat -> LOAI_KHAC 48114190',
    r4811On.ketQua === 'LOAI_KHAC' && r4811On.hs === '48114190', r4811On);

  const r4811ThieuRong = runChotDong('481141', 'Giấy tự dính dạng cuộn', true);
  check('481141 CA NGƯỢC thiếu rộng: chỉ hỏi chieuRong, không hỏi ngược dangCuon hay dangToChuNhat',
    r4811ThieuRong.ketQua === 'THIEU_SO_LIEU' && (r4811ThieuRong.missingFacts || []).map((m) => m.fact).join(',') === 'chieuRong', r4811ThieuRong);

  const r4811HaiDang = runChotDong('481141', 'Giấy tự dính dạng cuộn rộng 100 cm hoặc dạng tờ', true);
  check('481141 CA NGƯỢC nhắc cả dạng tờ: không tự phủ định dangToChuNhat',
    r4811HaiDang.ketQua !== 'LOAI_KHAC' && r4811HaiDang.hs !== '48114190', r4811HaiDang);
}

console.log(`\n${fail ? `${fail} failed | ` : ''}${pass} passed`);
if (fail) process.exit(1);
console.log('=== ALL TESTS PASSED ===');
