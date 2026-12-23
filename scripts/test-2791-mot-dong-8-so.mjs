#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2791 mục 1 — công tắc mặc định TẮT HS_CHOT_6SO_MOT_DONG_8:
 *   - Chứng minh OFF khớp tuyệt đối origin/main (băm SHA-256 ổn định trên classifyLoop + hoiTheoSoTay.apDung).
 *   - Lọc câu hỏi hệ thống 8 số (laCauHoiHeThong8So) với rào chống lọc nhầm câu sổ tay / CHON_DONG_8 / thuộc tính vật lý + ReDoS O(N).
 *   - Tái hiện nguyên văn ca CUS #2791 (xi lanh khí nén tịnh tiến model SC32x100, 5 unknowns gồm "Dòng biểu thuế 8 số cụ thể theo AHTN 2022"):
 *     TRƯỚC (OFF: NEED_FACTS, duKien=true, còn câu hệ thống) → SAU (ON: REVIEW, 84123100, !duKien, missing=[], ecus đầy đủ, llmCalls=1).
 *   - Đủ các ca ngược/bẫy bắt buộc giữ NEED_FACTS (bộ truyền động khí nén thiếu tịnh tiến/quay, xi lanh thiếu khí nén/thủy lực,
 *     xi lanh kèm van điện từ tích hợp valve island, phân nhóm phần còn lại 841239, giả thuyết R1 cạnh tranh sát nút, alt R2 khác nhóm).
 *   - Quét toàn biểu 5.784 phân nhóm 6 số (3.644 phân nhóm 1 dòng 8 số): 0 phân nhóm "Loại khác" trong nhóm đa phân nhóm lọt qua kiemRanhGioiMotDong8.
 *
 * Không gọi mạng hay LLM thật; dữ liệu kiểm thử tổng hợp / chuẩn mở.
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of [
  'ZAI_WEB_FACTS', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_SO_TAY_DONG',
  'HS_CLASSIFY_FAST_FIRST', 'HS_HOI_THEO_SO_TAY', 'HS_6SO_DOI_ANH_EM', 'HS_CHOT_6SO_MOT_DONG_8',
  'HS_B1B_WEB', 'HS_CHAN_CHOT_DONG_HOI_R1', 'HS_TIM_TRUOC', 'HS_FACTS_KHACH',
  'R1_MAX_TOKENS', 'GIR_MAX_TOKENS',
]) {
  delete process.env[k];
}
process.env.CLASSIFY_BUDGET_MS = '285000';

const llmTier = require(join(ROOT, 'lib/llm-tier.js'));
let script = [];
let llmCalls = 0;
llmTier.callLLMJson = async () => {
  llmCalls += 1;
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};
console.error = () => {};
console.warn = () => {};

const { classifyLoop, chot6SoMotDong8Bat } = require(join(ROOT, 'lib/engine-loop.js'));
const hoi = require(join(ROOT, 'lib/hoi-theo-so-tay.js'));
const { laCauHoiHeThong8So, cauHoiTuDieuKien, kiemRanhGioiMotDong8 } = require(join(ROOT, 'lib/so-tay-cau-hoi.js'));
const kiemTruocChotMod = require(join(ROOT, 'lib/kiem-truoc-chot.js'));
const { xuong6 } = require(join(ROOT, 'lib/do-thi/duong-do-thi.js'));
const { taxData } = require(join(ROOT, 'lib/data.js'));
const hsTree = require(join(ROOT, 'lib/hs-tree.js'));

let pass = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra === undefined ? '' : ` — ${JSON.stringify(extra).slice(0, 420)}`}`);
  }
};

const voiEnv = async (patch, fn) => {
  const prev = {};
  for (const [k, v] of Object.entries(patch)) {
    prev[k] = process.env[k];
    if (v == null) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v == null) delete process.env[k];
      else process.env[k] = v;
    }
  }
};

const boThoiGian = (out) => {
  const s = JSON.parse(JSON.stringify(out));
  if (s?.engine) {
    delete s.engine.ms;
    if (s.engine.phases) {
      for (const k of Object.keys(s.engine.phases)) {
        if (Array.isArray(s.engine.phases[k])) s.engine.phases[k] = s.engine.phases[k].map(() => 0);
        else s.engine.phases[k] = 0;
      }
    }
  }
  return s;
};

const sha256Of = (obj) => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');

async function chayClassify(raw, r1, r2Fallback = null, envPatch = {}) {
  return voiEnv(envPatch, async () => {
    script = r2Fallback ? [r1, r2Fallback] : [r1];
    llmCalls = 0;
    const out = await classifyLoop(raw, { debug: true });
    return { out, calls: llmCalls };
  });
}

// ── 1. Trạng thái mặc định của công tắc HS_CHOT_6SO_MOT_DONG_8 ──
console.log('1. Trạng thái mặc định của công tắc HS_CHOT_6SO_MOT_DONG_8');
{
  check('mặc định (unset) → engine-loop và hoi-theo-so-tay đều TẮT',
    chot6SoMotDong8Bat() === false && hoi.batChotMotDong8() === false);
  for (const val of ['', '0', 'false', 'off', 'no']) {
    await voiEnv({ HS_CHOT_6SO_MOT_DONG_8: val }, async () => {
      check(`HS_CHOT_6SO_MOT_DONG_8="${val}" → TẮT`,
        chot6SoMotDong8Bat() === false && hoi.batChotMotDong8() === false);
    });
  }
  for (const val of ['on', '1', 'true', 'yes', 'ON']) {
    await voiEnv({ HS_CHOT_6SO_MOT_DONG_8: val }, async () => {
      check(`HS_CHOT_6SO_MOT_DONG_8="${val}" → BẬT`,
        chot6SoMotDong8Bat() === true && hoi.batChotMotDong8() === true);
    });
  }
}

// ── 2. Kiểm laCauHoiHeThong8So (dương tính, chặn lọc nhầm, ReDoS O(N)) ──
console.log('2. Kiểm laCauHoiHeThong8So (dương tính, âm tính bảo vệ, ReDoS)');
{
  const cauHeThong = [
    'Dòng biểu thuế 8 số cụ thể theo AHTN 2022',
    'Mã HS 8 số cụ thể trong biểu thuế Việt Nam',
    'Cần xác định dòng biểu thuế 8 số cụ thể theo AHTN 2022',
    'Chọn mã HS 8 số cụ thể theo biểu thuế nhập khẩu',
    'Tra dòng 8 số theo AHTN 2022',
    'Đối chiếu dòng biểu thuế 8 số hiện hành',
    'Phân mã 8 số trong biểu thuế Việt Nam',
    'Cần xác nhận: Dòng biểu thuế 8 số cụ thể theo AHTN 2022',
  ];
  for (const q of cauHeThong) {
    check(`laCauHoiHeThong8So("${q}") === true`, laCauHoiHeThong8So(q) === true);
  }

  const cauGiuLai = [
    'Đường kính (cm)? (để chốt dòng 8 số — sổ tay yêu cầu: <= 2.5 cm)',
    'Cần đường kính trong (cm) để chốt dòng 8 số — sổ tay yêu cầu <= 2.5 cm.',
    'Hàng thuộc dòng nào của phân nhóm 8481.20? 8481.20.11 – Van cổng điều khiển bằng tay; 8481.20.90 – Loại khác.',
    'Chất liệu vỏ xi lanh là gì để xác định mã HS 8 số?',
    'Áp suất làm việc của thiết bị là bao nhiêu MPa?',
    'Công suất động cơ (W) là bao nhiêu để chọn dòng 8 số?',
    'Hàng tạo chuyển động tịnh tiến hay quay?',
  ];
  for (const q of cauGiuLai) {
    check(`laCauHoiHeThong8So giữ lại ("${q.slice(0, 56)}") === false`, laCauHoiHeThong8So(q) === false);
  }

  const t0 = process.hrtime.bigint();
  const longBad = `${'cần xác nhận '.repeat(15000)}dòng biểu thuế`;
  const rLong = laCauHoiHeThong8So(longBad);
  const msLong = Number(process.hrtime.bigint() - t0) / 1e6;
  check(`ReDoS O(N) chuỗi 200.000 ký tự lặp < 200 ms (${msLong.toFixed(1)} ms)`, rLong === false && msLong < 200, { rLong, msLong });
}

// ── 2b. Điều kiện AI để ngỏ → câu hỏi khách, hoặc không hỏi. Ca lấy từ 100 lượt đo máy thật 23/12/2026 và từ lượt soát PR #3284. ──
console.log('2b. Kiểm cauHoiTuDieuKien');
{
  const GIU = Symbol('giữ nguyên câu');
  for (const [dk, khach, daHoi, mong] of [
    ['Có chứa đường', 'Đồ uống không chứa đường, đóng lon 330ml', [], GIU],
    ['Hàng đã qua sử dụng', 'Máy nén khí mới 100\u0025, không phải hàng đã qua sử dụng', [], GIU],
    ['Không dùng điện', 'Nồi áp suất bằng thép không gỉ, dùng điện 220V', [], GIU],
    ['Đèn pha ô tô', 'Phụ tùng pha ô tô', [], GIU],
    ['Thép cán nóng', 'Ống thép dùng dẫn nước nóng', [], GIU],
    ['nắp bằng nhựa, thân bằng thép', 'nắp bằng thép, thân bằng nhựa', [], GIU],
    ['Sản phẩm có chứa đường không?', '', ['Sản phẩm có chứa chất béo thực vật không?'], GIU],
    ['Đường kính ngoài của ống là bao nhiêu mm?', '', ['Đường kính trong của ống là bao nhiêu mm?'], GIU],
    ['Đường kính trong của ống là bao nhiêu mm?', '', ['Đường kính ngoài của ống là bao nhiêu mm?'], GIU],
    ['Hàng có chứa cồn không?', '', ['Hàng có chứa chất tạo màu không?'], GIU],
    ['Công suất động cơ không quá 37,5 W', '', ['Công suất của động cơ có vượt quá 750 W không?'], GIU],
    ['Công suất động cơ không quá 37,5 W', '', ['Công suất của động cơ là bao nhiêu?'], null],
    ['Hàm lượng đồng 65\u0025 trở lên', '', [], GIU],
    ['Lõi đồng 16 mm2', '', [], GIU],
    ['Dòng 10 A hay 16 A', '', [], GIU],
    ['Dòng 1000 A trở lên', '', [], GIU],
    ['Đóng 12 chiếc một hộp', '', [], GIU],
    ['Thép mạ 10 micron', '', [], GIU],
    ['Nhóm hàng 8501: công suất đầu ra trên 750W', '', [], 'công suất đầu ra trên 750W'],
    ['Lốp có phải loại dùng cho xe kéo, máy thuộc nhóm 84.29 hoặc 84.30?', '', [], 'Lốp có phải loại dùng cho xe kéo, máy ủi đất lưỡi thẳng, máy ủi đất lưỡi nghiêng, máy san đất, máy cạp đất, máy xúc, máy đào… hoặc các máy ủi xúc dọn, cào, san, cạp, đào, đầm, nén, bóc tách hoặc khoan khác dùng trong công…?'],
    ['Hàng thuộc nhóm 2601 có hàm lượng mangan dưới 20\u0025', '', [], 'Hàng có hàm lượng mangan dưới 20\u0025'],
    ['Thuộc phần còn lại của phân nhóm 3212 sau khi loại các dòng chuyên biệt.', '', [], null],
    ['Hàng thuộc loại cụ thể “Từ đậu tương” của phân nhóm 1208.10.', '', [], null],
    ['Hàng thuộc loại khác trong phân loại 4202.91.', '', [], null],
    ['Hàng thuộc loại khác của nhóm 8708.29.', '', [], null],
    ['Loại hàng khớp chính xác dòng kính hiển vi soi nổi trong nhóm 9011.', '', [], null],
    ['Hàng được trình bày hoàn chỉnh, không tháo rời theo GIR 2(a).', '', [], null],
    ['Hàng đã phủ lớp nhạy sáng và chưa phơi sáng.', 'Tấm bản in CTP bằng nhôm dạng phẳng, đã phủ lớp nhạy sáng, chưa phơi sáng, kích thước 1030 x 800 mm', [], null],
    ['Hàng chưa phủ lớp nhạy sáng.', 'Tấm bản in CTP phủ lớp nhạy sáng', [], GIU],
    ['Kích thước 1030 x 900 mm.', 'kích thước 1030 x 800 mm', [], GIU],
    ['Khối lượng máy không quá 20 kg.', 'Máy tăm nước có bình chứa và động cơ điện', [], GIU],
    ['Hàng được đóng gói để bán lẻ với khối lượng tịnh không quá 1kg.', '', ['Hàng được đóng gói riêng để bán lẻ hay đóng trong bao/thùng lớn? Khối lượng tịnh của từng đơn vị đóng gói là bao nhiêu?'], GIU],
    ['Hàng dùng cho xe thuộc nhóm 87.02 hoặc xe khác thuộc nhóm 87.04.', '', [], 'Hàng dùng cho xe có động cơ chở 10 người trở lên hoặc xe có động cơ dùng để chở hàng.'],
    ['Hàng thuộc nhóm 3102 vì là phân khoáng hoặc phân hoá học chứa nitơ.', '', [], null],
    ['Hàng thuộc nhóm 2601: hàm lượng mangan dưới 20\u0025 tính theo trọng lượng khô.', '', [], 'hàm lượng mangan dưới 20\u0025 tính theo trọng lượng khô.'],
    ['Hàng là urê ở trong dung dịch nước, thuộc dòng cụ thể 31021000.', '', [], 'Hàng là urê ở trong dung dịch nước.'],
    ['Hồ sơ có đủ tiêu chí phân biệt 460192 với 460199.', '', [], null],
    ['Hàng đã phủ lớp nhạy sáng', 'Tấm nhôm này không phải là loại đã phủ lớp nhạy sáng', [], GIU],
    ['Hàng đã phủ lớp nhạy sáng', 'Tấm nhôm đã phủ lớp nhạy sáng hay chưa', [], GIU],
    ['Cá không đông lạnh', 'Cá không xương đông lạnh', [], GIU],
    ['Quạt không chạy điện', 'Quạt không cánh chạy điện', [], GIU],
    ['Chất liệu khác với thép', 'Sản phẩm chất liệu thép', [], GIU],
    ['hai đầu có đường kính khác nhau', 'ống hai đầu có đường kính bằng nhau', [], GIU],
    ['nắp bằng nhựa, thân bằng thép', '', ['Nắp bằng thép, thân bằng nhựa phải không?'], GIU],
    ['Chiều dài 50 mm', '', ['Chiều rộng là bao nhiêu mm, chiều dài có vượt quá mức chuẩn?'], GIU],
    ['Khối lượng dưới 20 kg', '', ['Kích thước bao nhiêu mm và khối lượng tịnh?'], GIU],
    ['Dung tích 500 ml', '', ['Dung tích là bao nhiêu?'], null],
    ['Công suất động cơ không quá 37,5 W', '', ['Công suất của động cơ là bao nhiêu W?'], null],
    ['Thuộc phân nhóm 8543-70', '', [], null],
    // Vòng 4 (mac-agy): số nhóm viết kiểu khác, tên nhóm còn số, "8543-70" giữa câu, cụm "có", "dùng cho" trúng phụ tùng.
    ['Phân nhóm 8501.10: công suất động cơ không quá 37,5 W', '', [], 'công suất động cơ không quá 37,5 W'],
    ['Công suất đầu ra trên 750W (phân nhóm 8501.31)', '', [], 'Công suất đầu ra trên 750W'],
    ['Hàng là sản phẩm thuộc mã 3926.90.99, chất liệu silicon', '', [], 'Hàng là sản phẩm, chất liệu silicon'],
    ['Dùng cho máy thuộc nhóm 84.66', '', [], 'Dùng cho bộ phận và phụ kiện chỉ dùng hoặc chủ yếu dùng với các máy'],
    ['Dùng cho máy thuộc nhóm 87.06', '', [], 'Dùng cho khung gầm đã lắp động cơ, dùng cho xe có động cơ'],
    ['Dùng cho máy thuộc nhóm 09.05', '', [], 'Dùng cho vani'],
    ['Thuộc phân nhóm 8543-70 dùng cho công nghiệp', '', [], 'dùng cho công nghiệp'],
    ['Hàng thuộc phân nhóm 8543-70 có màn hình cảm ứng', '', [], 'Hàng có màn hình cảm ứng'],
    ['Hàng có động cơ', 'Phụ tùng động cơ', [], GIU],
    ['Hàng có động cơ', 'Phụ tùng xe có động cơ', [], GIU],
    ['Có màn hình', 'Miếng dán bảo vệ màn hình', [], GIU],
    ['Hàng thấm nước', 'Áo mưa chống thấm nước', [], GIU],
    ['Dùng cho ô tô', 'Loại dùng cho xe máy hoặc dùng cho ô tô', [], GIU],
    ['Dùng cho ô tô', 'Tấm lót sàn dùng cho ô tô', [], null],
    ['Hàng dùng để kẹp giữ giấy tờ văn phòng', 'Kẹp giấy; kẹp giữ giấy tờ văn phòng', [], null],
    ['Dùng để cắt kim loại', 'Dầu làm mát khi cắt kim loại', [], GIU],
    ['Dùng cho máy thuộc nhóm 84.29 - 84.30', '', [], 'Dùng cho máy ủi đất lưỡi thẳng, máy ủi đất lưỡi nghiêng, máy san đất, máy cạp đất, máy xúc, máy đào… hoặc các máy ủi xúc dọn, cào, san, cạp, đào, đầm, nén, bóc tách hoặc khoan khác dùng trong công…'],
    ['Dùng cho xe thuộc nhóm 87.02 hoặc 87.03 hay 87.04', '', [], 'Dùng cho xe có động cơ chở 10 người trở lên hoặc ô tô và các loại xe khác có động cơ được thiết kế chủ yếu để chở người hoặc xe có động cơ dùng để chở hàng'],
    ['Là phụ tùng của máy thuộc nhóm 84.29', '', [], 'Là phụ tùng của máy ủi đất lưỡi thẳng, máy ủi đất lưỡi nghiêng, máy san đất, máy cạp đất, máy xúc, máy đào…'],
    ['Động cơ điện (nhóm 8501) công suất 1kW', '', [], 'Động cơ điện công suất 1kW'],
    ['Hàng thuộc mã 3102 vì là phân khoáng chứa nitơ', '', [], null],
    ['Máy in dòng 2020 tự động', '', [], GIU],
    ['Hàng thuộc nhóm 2601 có hàm lượng mangan dưới 20 phần trăm', '', [], 'Hàng có hàm lượng mangan dưới 20 phần trăm'],
    ['Hàng không chứa cồn.', '', ['Nhãn có xác nhận sản phẩm không chứa cồn, không có ga không?'], null],
    ['Hàng không có ga.', '', ['Nhãn có xác nhận sản phẩm không chứa cồn, không có ga không?'], null],
    ['Kích thước 1030 x 800 mm', 'tấm nhôm, kích thước 1030 x 800 mm', [], null],
    ['Đóng 1200 chiếc một thùng', '', [], GIU],
    ['Mã lực 1500', '', [], GIU],
    ['', 'Vỏ điện thoại', [], null],
  ]) {
    const kq = cauHoiTuDieuKien(dk, khach, daHoi);
    check(`cauHoiTuDieuKien: "${dk.slice(0, 60)}" → ${mong === null ? 'không hỏi' : mong === GIU ? 'vẫn hỏi' : 'hỏi, bỏ số nhóm'}`, kq === (mong === GIU ? dk : mong), kq);
  }
  // Chương 98 là mục ưu đãi riêng của Việt Nam, không phải nhóm hàng, nên cây không có tên.
  const bon = [...new Set(Object.keys(require('../data/tax.json')).map((h) => h.slice(0, 4)))].filter((h) => /^\d{4}$/.test(h) && !h.startsWith('98'));
  const lo = bon.filter((h) => /\d{2}\.\d{2}|\d{4}|máy đó(?!\p{L})|chú giải/iu.test(cauHoiTuDieuKien(`Dùng cho máy thuộc nhóm ${h.slice(0, 2)}.${h.slice(2)}`, '', []) || 'máy đó'));
  check(`cauHoiTuDieuKien: ${bon.length} nhóm đều thay được bằng tên hàng, không lộ số`, bon.length > 1200 && lo.length === 0, JSON.stringify(lo.slice(0, 9)));
  for (const w of ['thuộc nhóm 84.29 hoặc ', 'nhóm 8429, ', 'phủ lớp ', 'không phủ lớp, ', '(nhóm 8501 ', 'máy thuộc nhóm 84.29 ', ' ']) {
    const t0 = Date.now(); cauHoiTuDieuKien(w.repeat(40000), w.repeat(40000), [w.repeat(40000)]);
    check(`cauHoiTuDieuKien: chuỗi lặp 40.000 lần "${w}" dưới 2 giây`, Date.now() - t0 < 2000);
  }
}

// ── 3. Tái hiện nguyên văn ca CUS #2791 + Chứng minh OFF == origin/main bằng SHA-256 ──
console.log('3. Tái hiện nguyên văn ca CUS #2791: TRƯỚC (OFF) vs SAU (ON) + SHA-256');
const RAW_2791 = {
  tenHang: 'Xi lanh khí nén tịnh tiến model SC32x100, đường kính 32mm, hành trình 100mm, áp suất 0.1-1.0MPa',
};
const UNKNOWNS_2791 = [
  'Dòng biểu thuế 8 số cụ thể theo AHTN 2022',
  'Hãng sản xuất và xuất xứ hàng hóa',
  'Chất liệu thân vỏ xi lanh',
  'Kiểu tác động đơn hay tác động kép',
  'Phụ kiện gá lắp đi kèm nếu có',
];
const R1_2791 = {
  product: {
    nameVi: 'Xi lanh khí nén tịnh tiến',
    purpose: 'tạo chuyển động tịnh tiến bằng khí nén',
    mechanism: 'khí nén tịnh tiến',
    material: '',
    form: null,
    evidence: {},
  },
  hypotheses: [
    { chapter: '84', heading4: '8412', subheading6: '841231', why: 'Xi lanh khí nén chuyển động tịnh tiến thuộc phân nhóm 8412.31', confidence: 88 },
  ],
  verify: {
    searchVi: ['xi lanh khí nén tịnh tiến'],
    notesChapters: [],
    codes8: ['84123100'],
    unknowns: UNKNOWNS_2791,
  },
};

{
  const off1 = await chayClassify(RAW_2791, R1_2791);
  const off2 = await chayClassify(RAW_2791, R1_2791);
  const sha1 = sha256Of(boThoiGian(off1.out));
  const sha2 = sha256Of(boThoiGian(off2.out));
  check(`OFF (mặc định) classifyLoop SHA-256 tất định (${sha1.slice(0, 12)})`, sha1 === sha2 && /^[0-9a-f]{64}$/.test(sha1));
  check('TRƯỚC (OFF): NEED_FACTS, mã 84123100 duKien=true, ecus=null, còn câu hệ thống 8 số, llmCalls=1',
    off1.out.status === 'NEED_FACTS'
    && off1.out.results?.[0]?.hs === '84123100'
    && off1.out.results?.[0]?.duKien === true
    && off1.out.ecus === null
    && off1.calls === 1
    && (off1.out.nextAction?.questions || []).some((q) => laCauHoiHeThong8So(q.questionVi)),
    { status: off1.out.status, r0: off1.out.results?.[0], q0: off1.out.nextAction?.questions?.[0], calls: off1.calls });

  const on1 = await chayClassify(RAW_2791, R1_2791, null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('SAU (ON): nâng sang REVIEW + USER_CONFIRM, mã 84123100, bỏ duKien, missing=[], llmCalls=1',
    on1.out.status === 'REVIEW'
    && on1.out.nextAction?.type === 'USER_CONFIRM'
    && on1.out.nextAction?.optionsHs?.[0] === '84123100'
    && on1.out.results?.[0]?.hs === '84123100'
    && !on1.out.results?.[0]?.duKien
    && Array.isArray(on1.out.missing) && on1.out.missing.length === 0
    && on1.calls === 1,
    { status: on1.out.status, na: on1.out.nextAction, r0: on1.out.results?.[0], missing: on1.out.missing, calls: on1.calls });
  check('SAU (ON): lý do sạch nêu rõ Quy tắc 6 / dòng duy nhất, không còn "còn phụ thuộc câu trả lời"',
    /8412\.31/.test(on1.out.results?.[0]?.reason || '')
    && /84123100/.test(on1.out.results?.[0]?.reason || '')
    && !/còn phụ thuộc câu trả lời|Hồ sơ thiếu dữ kiện/i.test(on1.out.results?.[0]?.reason || ''),
    on1.out.results?.[0]?.reason);
  check('SAU (ON): ecus đầy đủ cho 84123100 và log ghi chot-6so-mot-dong-8',
    Boolean(on1.out.ecus && on1.out.ecus.description)
    && (on1.out.engine?.log || []).some((l) => l.note === 'chot-6so-mot-dong-8' && l.tu === '841231' && l.den === '84123100'),
    { ecus: on1.out.ecus, log: (on1.out.engine?.log || []).filter((l) => l.note) });

  // Bật kèm HS_HOI_THEO_SO_TAY=on trên classifyLoop vẫn ra REVIEW sạch đủ hợp đồng (ecus, DE_XUAT, review.needed=true).
  const onBoth = await chayClassify(RAW_2791, R1_2791, null, { HS_CHOT_6SO_MOT_DONG_8: 'on', HS_HOI_THEO_SO_TAY: 'on' });
  check('SAU (ON + HS_HOI_THEO_SO_TAY=on): vẫn ra REVIEW 84123100, ecus đầy đủ, dossier.decision=DE_XUAT, missing=[], !duKien',
    onBoth.out.status === 'REVIEW'
    && onBoth.out.results?.[0]?.hs === '84123100'
    && !onBoth.out.results?.[0]?.duKien
    && onBoth.out.missing.length === 0
    && Boolean(onBoth.out.ecus && onBoth.out.ecus.description)
    && onBoth.out.dossier?.decision === 'DE_XUAT'
    && onBoth.out.review?.needed === true,
    { status: onBoth.out.status, ecus: Boolean(onBoth.out.ecus?.description), decision: onBoth.out.dossier?.decision, review: onBoth.out.review });

  // Kiểm tra hoiTheoSoTay.apDung trực tiếp (L3): OFF giữ nguyên SHA-256; ON tôn trọng status NEED_FACTS từ engine-loop
  // (không tự nâng sang REVIEW vượt rào 6 cổng), chỉ lọc sạch câu hệ thống 8 số và không bao giờ trả questions rỗng.
  const fakeNeedFacts = {
    status: 'NEED_FACTS',
    nextAction: {
      type: 'ASK_USER',
      questions: UNKNOWNS_2791.map((u) => ({ attribute: null, questionVi: u, whereToFind: 'catalogue' })),
      howToAnswerVi: 'Bổ sung dữ kiện rồi gọi lại.',
    },
    results: [{ hs: '84123100', hsLevel: 8, confidence: 60, duKien: true, reason: 'Dòng 8 số duy nhất của phân nhóm 841231, còn phụ thuộc câu trả lời — Hồ sơ thiếu dữ kiện quyết định mã' }],
    missing: [...UNKNOWNS_2791],
    missingStructured: [],
    soTay: { mode: 'full', challenges: [], outcome: 'DA_TRA_KHONG_NGHI', giaiTrinh: [] },
    review: { needed: false, reasons: [] },
    dossier: {
      product: R1_2791.product,
      hypotheses: R1_2791.hypotheses,
      unknowns: [...UNKNOWNS_2791],
      decision: 'HOI',
      conditions: [],
      alternatives: [],
    },
  };
  const hOff1 = await voiEnv({ HS_HOI_THEO_SO_TAY: 'on', HS_CHOT_6SO_MOT_DONG_8: null }, () => hoi.apDung(fakeNeedFacts, { rawAttrs: RAW_2791 }));
  const hOff2 = await voiEnv({ HS_HOI_THEO_SO_TAY: 'on', HS_CHOT_6SO_MOT_DONG_8: 'off' }, () => hoi.apDung(fakeNeedFacts, { rawAttrs: RAW_2791 }));
  check('hoiTheoSoTay.apDung OFF: SHA-256 ổn định, giữ NEED_FACTS + giuCauLlm=true như origin/main',
    sha256Of(hOff1) === sha256Of(hOff2) && hOff1.status === 'NEED_FACTS' && hOff1.hoiTheoSoTay?.giuCauLlm === true,
    { status: hOff1.status, ht: hOff1.hoiTheoSoTay });

  const hOn = await voiEnv({ HS_HOI_THEO_SO_TAY: 'on', HS_CHOT_6SO_MOT_DONG_8: 'on' }, () => hoi.apDung(fakeNeedFacts, { rawAttrs: RAW_2791 }));
  check('hoiTheoSoTay.apDung ON (L3): tôn trọng NEED_FACTS, không tự nâng REVIEW, lọc sạch câu hệ thống 8 số và questions khác rỗng',
    hOn.status === 'NEED_FACTS'
    && hOn.nextAction?.type === 'ASK_USER'
    && hOn.nextAction?.canCuCauHoi === 'khong-can-hoi-dong'
    && Array.isArray(hOn.nextAction?.questions) && hOn.nextAction.questions.length >= 1
    && hOn.nextAction.questions.every((q) => !laCauHoiHeThong8So(q.questionVi))
    && (hOn.missing || []).every((m) => !laCauHoiHeThong8So(m)),
    { status: hOn.status, na: hOn.nextAction, missing: hOn.missing });

  // Ca tiếng Anh song ngữ chuẩn: Air cylinder SC32x100
  const rawEn = { tenHang: 'Air cylinder SC32x100, bore 32mm, stroke 100mm, 0.1-1.0MPa' };
  const r1En = {
    ...R1_2791,
    product: { ...R1_2791.product, nameVi: 'Air cylinder', purpose: 'pneumatic linear motion' },
  };
  const onEn = await chayClassify(rawEn, r1En, null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('ca song ngữ Anh ("Air cylinder SC32x100"): ON nâng REVIEW 84123100 sạch',
    onEn.out.status === 'REVIEW' && onEn.out.results?.[0]?.hs === '84123100' && !onEn.out.results?.[0]?.duKien && onEn.calls === 1,
    { status: onEn.out.status, r0: onEn.out.results?.[0] });
}

// ── 4. Các ca ngược / bẫy BẮT BUỘC giữ NEED_FACTS khi HS_CHOT_6SO_MOT_DONG_8=on ──
console.log('4. Các ca ngược / bẫy bắt buộc giữ NEED_FACTS (không chốt ẩu)');
{
  const mkR1 = (nameVi, hs6, hyps, unknowns = ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022', 'Thông số kỹ thuật bổ sung']) => ({
    product: { nameVi, purpose: '', mechanism: '', material: '', form: null, evidence: {} },
    hypotheses: hyps || [{ chapter: hs6.slice(0, 2), heading4: hs6.slice(0, 4), subheading6: hs6, why: 'giả thuyết vòng 1', confidence: 82 }],
    verify: { searchVi: [nameVi], notesChapters: [], codes8: [`${hs6}00`], unknowns },
  });

  // Bẫy 1: "Bộ truyền động khí nén model ACT-50" (thiếu tịnh tiến/quay)
  const bay1Raw = { tenHang: 'Bộ truyền động khí nén model ACT-50' };
  const bay1 = await chayClassify(bay1Raw, mkR1(bay1Raw.tenHang, '841231'), null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 1 ("Bộ truyền động khí nén model ACT-50"): giữ NEED_FACTS + duKien=true, hỏi PHAN_NHOM_6 8412.31/8412.39, 0 câu hệ thống',
    bay1.out.status === 'NEED_FACTS'
    && bay1.out.results?.[0]?.duKien === true
    && bay1.out.nextAction?.questions?.[0]?.loai === 'PHAN_NHOM_6'
    && bay1.out.nextAction?.questions?.[0]?.nguon === 'tieuDe.841231|tieuDe.841239'
    && bay1.out.nextAction?.questions.every((q) => !laCauHoiHeThong8So(q.questionVi)),
    { status: bay1.out.status, q0: bay1.out.nextAction?.questions?.[0] });

  // Bẫy 2: "Xi lanh công nghiệp tác động kép hành trình 100mm" (thiếu khí nén/thủy lực)
  const bay2Raw = { tenHang: 'Xi lanh công nghiệp tác động kép hành trình 100mm' };
  const bay2 = await chayClassify(bay2Raw, mkR1(bay2Raw.tenHang, '841231'), null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 2 ("Xi lanh công nghiệp tác động kép hành trình 100mm"): giữ NEED_FACTS, hỏi 8412.21 thủy lực vs 8412.31 khí nén',
    bay2.out.status === 'NEED_FACTS'
    && bay2.out.results?.[0]?.duKien === true
    && bay2.out.nextAction?.questions?.[0]?.loai === 'PHAN_NHOM_6'
    && /thủy lực; .*khí nén/.test(bay2.out.nextAction?.questions?.[0]?.questionVi || '')
    && ['841221', '841231'].every((m) => bay2.out.nextAction.questions[0].ungVienPhanBiet?.includes(m))
    && bay2.out.nextAction?.questions.every((q) => !laCauHoiHeThong8So(q.questionVi)),
    { status: bay2.out.status, q0: bay2.out.nextAction?.questions?.[0] });

  // Bẫy 3: "Xi lanh khí nén kèm van điện từ tích hợp (valve island)" (ranh giới 8412 vs 8481/8479/8501)
  const bay3Raw = { tenHang: 'Xi lanh khí nén kèm van điện từ tích hợp (valve island)' };
  const bay3 = await chayClassify(bay3Raw, mkR1(bay3Raw.tenHang, '841231'), null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 3 ("Xi lanh khí nén kèm van điện từ tích hợp (valve island)"): giữ NEED_FACTS, hỏi PHAN_BIET_NHOM có MT-049 + 8481/8479',
    bay3.out.status === 'NEED_FACTS'
    && bay3.out.results?.[0]?.duKien === true
    && bay3.out.nextAction?.questions?.[0]?.loai === 'PHAN_BIET_NHOM'
    && String(bay3.out.nextAction?.questions?.[0]?.nguon || '').includes('MT-049')
    && (bay3.out.nextAction?.questions?.[0]?.doiNhom || []).includes('8481')
    && bay3.out.nextAction?.questions.every((q) => !laCauHoiHeThong8So(q.questionVi)),
    { status: bay3.out.status, q0: bay3.out.nextAction?.questions?.[0] });

  // Bẫy 4: Phân nhóm phần còn lại 1 dòng 841239 ("Loại khác")
  const bay4Raw = { tenHang: 'Động cơ khí nén kiểu quay cánh gạt 0.5MPa' };
  const bay4 = await chayClassify(bay4Raw, mkR1(bay4Raw.tenHang, '841239', null, ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022', 'Kiểu cơ cấu chuyển động quay của mô tơ khí nén']), null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 4 (phân nhóm phần còn lại 841239): giữ NEED_FACTS, không chốt 84123900, lọc sạch câu hệ thống 8 số',
    bay4.out.status === 'NEED_FACTS'
    && bay4.out.results?.[0]?.duKien === true
    && (bay4.out.nextAction?.questions || []).length >= 1
    && (bay4.out.nextAction?.questions || []).every((q) => !laCauHoiHeThong8So(q.questionVi))
    && (bay4.out.missing || []).every((m) => !laCauHoiHeThong8So(m)),
    { status: bay4.out.status, r0: bay4.out.results?.[0], qs: bay4.out.nextAction?.questions });

  // Bẫy 5: Giả thuyết R1 cạnh tranh sát nút (8412: 60 vs 8481: 55)
  const bay5R1 = mkR1(RAW_2791.tenHang, '841231', [
    { chapter: '84', heading4: '8412', subheading6: '841231', why: 'xi lanh khí nén', confidence: 60 },
    { chapter: '84', heading4: '8481', subheading6: '848120', why: 'cơ cấu truyền động khí nén', confidence: 55 },
  ], ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022', 'Cấu tạo có kèm cụm van điều khiển dòng khí hay không']);
  const bay5 = await chayClassify(RAW_2791, bay5R1, null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 5 (giả thuyết R1 cạnh tranh sát nút 8412 60 vs 8481 55): giữ NEED_FACTS, lọc câu hệ thống 8 số',
    bay5.out.status === 'NEED_FACTS'
    && bay5.out.results?.[0]?.duKien === true
    && (bay5.out.nextAction?.questions || []).every((q) => !laCauHoiHeThong8So(q.questionVi))
    && (bay5.out.missing || []).every((m) => !laCauHoiHeThong8So(m)),
    { status: bay5.out.status, r0: bay5.out.results?.[0], qs: bay5.out.nextAction?.questions });

  // Bẫy 5b (L3): bật đồng thời HS_CHOT_6SO_MOT_DONG_8=on + HS_HOI_THEO_SO_TAY=on trên Bẫy 5 KHÔNG được để hoiTheoSoTay tự nâng REVIEW.
  const bay5Both = await chayClassify(RAW_2791, bay5R1, null, { HS_CHOT_6SO_MOT_DONG_8: 'on', HS_HOI_THEO_SO_TAY: 'on' });
  check('Bẫy 5b (ON + HS_HOI_THEO_SO_TAY=on): giữ NEED_FACTS, ecus=null, dossier.decision=HOI, questions khác rỗng, 0 câu hệ thống',
    bay5Both.out.status === 'NEED_FACTS'
    && bay5Both.out.ecus === null
    && bay5Both.out.dossier?.decision === 'HOI'
    && bay5Both.out.results?.[0]?.duKien === true
    && (bay5Both.out.nextAction?.questions || []).length >= 1
    && (bay5Both.out.nextAction?.questions || []).every((q) => !laCauHoiHeThong8So(q.questionVi)),
    { status: bay5Both.out.status, ecus: bay5Both.out.ecus, decision: bay5Both.out.dossier?.decision, qs: bay5Both.out.nextAction?.questions });

  // Bẫy 5c (Cổng 2 fail-closed): giả thuyết cạnh tranh thiếu confidence (undefined) phải giữ NEED_FACTS.
  const bay5NoConfR1 = mkR1(RAW_2791.tenHang, '841231', [
    { chapter: '84', heading4: '8412', subheading6: '841231', why: 'xi lanh khí nén', confidence: 88 },
    { chapter: '84', heading4: '8481', subheading6: '848120', why: 'cân nhắc cụm van chưa chấm điểm' },
  ], ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022', 'Cấu tạo có kèm van điều khiển hay không']);
  const bay5NoConf = await chayClassify(RAW_2791, bay5NoConfR1, null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 5c (Cổng 2 fail-closed: giả thuyết thứ 2 thiếu confidence): giữ NEED_FACTS',
    bay5NoConf.out.status === 'NEED_FACTS'
    && bay5NoConf.out.results?.[0]?.duKien === true
    && (bay5NoConf.out.nextAction?.questions || []).length >= 1,
    { status: bay5NoConf.out.status, r0: bay5NoConf.out.results?.[0] });

  // Bẫy 6: R2 có alternative khác phân nhóm/nhóm (84812090) → cổng 1 chặn nâng
  const r1NoUnknowns = {
    ...R1_2791,
    verify: { searchVi: ['xi lanh khí nén tịnh tiến'], notesChapters: [], codes8: ['84123100'], unknowns: [] },
  };
  const r2WithAlt = {
    decision: 'HOI',
    hs: '841231',
    confidence: 65,
    reason: 'Còn phân vân với cụm van 8481',
    gir: null,
    basis: [],
    conditions: [
      { fact: 'Dòng biểu thuế 8 số cụ thể theo AHTN 2022', status: 'UNKNOWN', evidence: '' },
      { fact: 'Có tích hợp van điều khiển hay không', status: 'UNKNOWN', evidence: '' },
    ],
    alternatives: [{ hs: '84812090', whyNot: 'chưa rõ có tích hợp van' }],
    questions: [
      { fact: 'Dòng biểu thuế 8 số cụ thể theo AHTN 2022', question: 'Dòng biểu thuế 8 số cụ thể theo AHTN 2022', whereToFind: 'biểu thuế' },
      { fact: 'tích hợp van', question: 'Thiết bị có tích hợp van điều khiển không?', whereToFind: 'catalogue' },
    ],
  };
  const bay6 = await chayClassify(RAW_2791, r1NoUnknowns, r2WithAlt, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 6 (R2 có alt 84812090): giữ NEED_FACTS, lọc sạch câu hệ thống 8 số khỏi questions & missing',
    bay6.out.status === 'NEED_FACTS'
    && (bay6.out.nextAction?.questions || []).every((q) => !laCauHoiHeThong8So(q.questionVi))
    && (bay6.out.missing || []).every((m) => !laCauHoiHeThong8So(m)),
    { status: bay6.out.status, qs: bay6.out.nextAction?.questions, missing: bay6.out.missing });

  // Bẫy 6b (Cổng 1): R2 có alternative 4 số (8481) khác nhóm 8412 → cổng 1 phải chặn nâng.
  const r2WithAlt4 = {
    ...r2WithAlt,
    alternatives: [{ hs: '8481', whyNot: 'cân nhắc nhóm van 8481' }],
  };
  const bay6b = await chayClassify(RAW_2791, r1NoUnknowns, r2WithAlt4, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 6b (Cổng 1: R2 có alternative 4 số 8481): giữ NEED_FACTS, không chốt nhầm 84123100',
    bay6b.out.status === 'NEED_FACTS'
    && bay6b.out.results?.[0]?.duKien === true
    && (bay6b.out.nextAction?.questions || []).length >= 1
    && (bay6b.out.nextAction?.questions || []).every((q) => !laCauHoiHeThong8So(q.questionVi)),
    { status: bay6b.out.status, r0: bay6b.out.results?.[0], qs: bay6b.out.nextAction?.questions });

  // Bẫy 6c (Cổng 5): kiemTruocChot nhận đủ tập ứng viên 8 số (kể cả codes8/poolCodes) và chặn khi coCo=true.
  {
    const origKtc = kiemTruocChotMod.kiemTruocChot;
    const seenUngVien = [];
    const r1WithExtraPool = {
      ...R1_2791,
      verify: { searchVi: ['xi lanh khí nén tịnh tiến'], notesChapters: [], codes8: ['84123100', '84812090'], unknowns: UNKNOWNS_2791 },
    };
    try {
      kiemTruocChotMod.kiemTruocChot = (arg) => {
        seenUngVien.push(arg?.ungVien || []);
        return { coCo: true, co: [{ ma: 'tienLeNguoc', lyDo: 'giả lập TB-TCHQ trái chiều trên tập ứng viên' }] };
      };
      const bay6c = await chayClassify(RAW_2791, r1WithExtraPool, null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
      const uv = seenUngVien[0] || [];
      check('Bẫy 6c (Cổng 5): kiemTruocChot nhận đủ ứng viên 8 số gồm 84123100 + 84812090 và coCo=true chặn giữ NEED_FACTS',
        bay6c.out.status === 'NEED_FACTS'
        && bay6c.out.results?.[0]?.duKien === true
        && uv.includes('84123100') && uv.includes('84812090') && uv.length >= 2,
        { status: bay6c.out.status, uv });
    } finally {
      kiemTruocChotMod.kiemTruocChot = origKtc;
    }
  }

  // Bẫy 7: hoiTheoSoTay.apDung ON trên ca bẫy ACT-50, valve island và nhóm không sổ tay (999900)
  const mkOutHoi = (hs, qs) => ({
    status: 'NEED_FACTS',
    nextAction: { type: 'ASK_USER', questions: qs.map((q) => ({ attribute: null, questionVi: q, whereToFind: 'catalogue' })), howToAnswerVi: 'Bổ sung.' },
    results: [{ hs, hsLevel: hs.length, confidence: 60, duKien: true, reason: 'Hồ sơ thiếu dữ kiện quyết định mã' }],
    missing: [...qs],
    missingStructured: [],
    soTay: { mode: 'full', challenges: [], outcome: 'NONE', giaiTrinh: [] },
    dossier: { product: {}, hypotheses: [{ chapter: hs.slice(0, 2), heading4: hs.slice(0, 4), subheading6: hs.slice(0, 6), confidence: 70 }], unknowns: [...qs], decision: 'HOI', conditions: [], alternatives: [] },
  });
  const hAct = await voiEnv({ HS_HOI_THEO_SO_TAY: 'on', HS_CHOT_6SO_MOT_DONG_8: 'on' }, () => hoi.apDung(
    mkOutHoi('84123100', ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022', 'Model nhà sản xuất']),
    { rawAttrs: bay1Raw },
  ));
  check('Bẫy 7a (hoiTheoSoTay.apDung ON, ACT-50): giữ NEED_FACTS, đẩy cauHoi PHAN_NHOM_6 vào questions, lọc câu hệ thống khỏi ghiChuThem',
    hAct.status === 'NEED_FACTS'
    && hAct.nextAction?.questions?.[0]?.loai === 'PHAN_NHOM_6'
    && hAct.nextAction?.canCuCauHoi === 'bieu-thue'
    && (hAct.nextAction?.ghiChuThem || []).every((g) => !laCauHoiHeThong8So(g)),
    { status: hAct.status, na: hAct.nextAction });

  const hNoSt = await voiEnv({ HS_HOI_THEO_SO_TAY: 'on', HS_CHOT_6SO_MOT_DONG_8: 'on' }, () => hoi.apDung(
    mkOutHoi('999900', ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022', 'Thành phần cấu tạo sản phẩm là gì?']),
    { rawAttrs: { tenHang: 'Sản phẩm thử nghiệm' } },
  ));
  check('Bẫy 7b (hoiTheoSoTay.apDung ON, đường lùi llm): vẫn lọc sạch laCauHoiHeThong8So khỏi questions & missing',
    hNoSt.status === 'NEED_FACTS'
    && hNoSt.nextAction?.canCuCauHoi === 'llm'
    && hNoSt.nextAction?.questions.length === 1
    && hNoSt.nextAction?.questions.every((q) => !laCauHoiHeThong8So(q.questionVi))
    && hNoSt.missing.every((m) => !laCauHoiHeThong8So(m)),
    { qs: hNoSt.nextAction?.questions, missing: hNoSt.missing });

  // Bẫy 7c (Cấm ASK_USER rỗng — hoiTheoSoTay): đầu vào chỉ có duy nhất câu hệ thống 8 số trên nhóm lạ 999900.
  const hOnlySys = await voiEnv({ HS_HOI_THEO_SO_TAY: 'on', HS_CHOT_6SO_MOT_DONG_8: 'on' }, () => hoi.apDung(
    mkOutHoi('999900', ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022']),
    { rawAttrs: { tenHang: 'Sản phẩm thử nghiệm' } },
  ));
  check('Bẫy 7c (Cấm ASK_USER rỗng — hoiTheoSoTay 999900 chỉ có câu hệ thống): questions.length >= 1 có căn cứ, 0 câu hệ thống',
    hOnlySys.status === 'NEED_FACTS'
    && hOnlySys.nextAction?.type === 'ASK_USER'
    && Array.isArray(hOnlySys.nextAction?.questions) && hOnlySys.nextAction.questions.length >= 1
    && hOnlySys.nextAction.questions.every((q) => !laCauHoiHeThong8So(q.questionVi) && Boolean(q.canCu) && Boolean(q.nguon))
    && hOnlySys.missing.length >= 1
    && hOnlySys.missing.every((m) => !laCauHoiHeThong8So(m)),
    { qs: hOnlySys.nextAction?.questions, missing: hOnlySys.missing });

  // Bẫy 7d (Cấm ASK_USER rỗng — engine-loop): nhóm 1 phân nhóm 6 số nhiều dòng 8 số lồng cấp (110100 -> 11010011/19/20) chỉ có câu hệ thống 8 số.
  const raw1101 = { tenHang: 'Bột mì công nghiệp đóng bao' };
  const r1101 = mkR1(raw1101.tenHang, '110100', [
    { chapter: '11', heading4: '1101', subheading6: '110100', why: 'Bột mì thuộc phân nhóm 1101.00', confidence: 86 },
  ], ['Dòng biểu thuế 8 số cụ thể theo AHTN 2022']);
  const bay7d = await chayClassify(raw1101, r1101, null, { HS_CHOT_6SO_MOT_DONG_8: 'on' });
  check('Bẫy 7d (Cấm ASK_USER rỗng — engine-loop 110100 nhiều dòng lồng cấp): sinh câu CHON_DONG_8 bột mì / bột meslin, phủ 11010011/19/20, 0 câu hệ thống',
    bay7d.out.status === 'NEED_FACTS'
    && bay7d.out.nextAction?.type === 'ASK_USER'
    && (bay7d.out.nextAction?.questions || []).length >= 1
    && bay7d.out.nextAction.questions[0]?.loai === 'CHON_DONG_8'
    && JSON.stringify(bay7d.out.nextAction.questions[0].options) === JSON.stringify(['Bột mì', 'Bột meslin', 'Chưa rõ'])
    && ['11010011', '11010019', '11010020'].every((m) => bay7d.out.nextAction.questions[0].ungVienPhanBiet?.includes(m))
    && bay7d.out.nextAction.questions.every((q) => !laCauHoiHeThong8So(q.questionVi)),
    { status: bay7d.out.status, qs: bay7d.out.nextAction?.questions });

  // Bẫy 8 (Văn phong trung tính toàn biểu): nhóm gỗ 44111200 không dính chữ khí nén ("tạo chuyển động", "tịnh tiến", "quay", "môi chất").
  const rgMdf = kiemRanhGioiMotDong8({ hs: '44111200', productText: 'Ván gỗ công nghiệp nội thất', xuong6 });
  const textMdf = `${rgMdf?.cauHoi?.questionVi || ''} ${rgMdf?.cauHoi?.whereToFind || ''}`;
  check('Bẫy 8 (Văn phong trung tính toàn biểu trên 44111200 MDF): không dính chữ khí nén',
    rgMdf.duDuKien === false
    && Boolean(rgMdf.cauHoi?.questionVi)
    && !/tạo chuyển động|tịnh tiến|quay|môi chất|nguyên lý truyền động/i.test(textMdf),
    { lyDo: rgMdf.lyDo, q: rgMdf.cauHoi?.questionVi, wf: rgMdf.cauHoi?.whereToFind });
}

// ── 5. Quét toàn biểu 5.784 phân nhóm 6 số (3.644 phân nhóm 1 dòng 8 số) ──
console.log('5. Quét toàn biểu 5.784 phân nhóm 6 số: 0 phân nhóm "Loại khác" lọt qua kiemRanhGioiMotDong8');
{
  const by6 = new Map();
  const by4 = new Map();
  for (const k of Object.keys(taxData)) {
    if (!/^\d{8}$/.test(k)) continue;
    const p = k.slice(0, 6);
    const h4 = k.slice(0, 4);
    if (!by6.has(p)) by6.set(p, []);
    by6.get(p).push(k);
    if (!by4.has(h4)) by4.set(h4, new Set());
    by4.get(h4).add(p);
  }
  let oneLineCount = 0;
  let residualChecked = 0;
  const residualLeaked = [];
  for (const [pn6, ds8] of by6) {
    if (ds8.length !== 1) continue;
    oneLineCount += 1;
    const h4 = pn6.slice(0, 4);
    if ((by4.get(h4)?.size || 0) < 2) continue;
    const d8 = ds8[0];
    const nD8 = hsTree.nodeOf(d8);
    const chaId = hsTree.chaTang(pn6);
    const nCha5 = chaId && /^\d{5}$/.test(String(chaId)) ? hsTree.nodeOf(chaId) : null;
    const tenD8 = String(nD8?.tenVi || '').trim();
    const tenCha5 = nCha5 && nCha5.cap === 'NHOM_MOT_GACH' ? String(nCha5.tenVi || '').trim() : '';
    const isResidual = Boolean(
      nD8?.loaiKhac === true
      || /^lo[aạ]i kh[aá]c\b/iu.test(tenD8)
      || /^(?:thiết bị|máy|các loại)\s+khác\s*$/iu.test(tenD8)
      || (tenCha5 && /^lo[aạ]i kh[aá]c\b/iu.test(tenCha5)),
    );
    if (!isResidual) continue;
    residualChecked += 1;
    // Thử truyền đúng văn bản tên dòng + tên cha để kiểm tra không có ca "Loại khác" nào lọt.
    const probeText = [tenCha5, tenD8, 'xi lanh khí nén tịnh tiến'].filter(Boolean).join(' ');
    const r = kiemRanhGioiMotDong8({ hs: pn6, productText: probeText, xuong6 });
    if (r.duDuKien !== false || r.lyDo !== 'PHAN_NHOM_PHAN_CON_LAI') {
      residualLeaked.push({ pn6, d8, r });
    }
  }
  check(`toàn biểu có đúng 5.784 phân nhóm 6 số (${by6.size}) và 3.644 phân nhóm 1 dòng 8 số (${oneLineCount})`,
    by6.size === 5784 && oneLineCount === 3644, { totalPn6: by6.size, oneLineCount });
  check(`0/${residualChecked} phân nhóm "Loại khác" trong nhóm đa phân nhóm lọt qua kiemRanhGioiMotDong8`,
    residualChecked > 500 && residualLeaked.length === 0, residualLeaked.slice(0, 5));
}

console.log(`\ntest-2791-mot-dong-8-so: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
