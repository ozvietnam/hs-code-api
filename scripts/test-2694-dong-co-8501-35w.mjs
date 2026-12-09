#!/usr/bin/env node
// Kiểm chứng #2694 (tất định, không gọi LLM):
// (A) /api/search (lib/search-utils.js):
//     - Chặn khớp rời âm tiết "bộ" + "động" + "linh" ("động cơ" + "linh kiện" + "bộ cấp liệu")
//       vào dòng linh trưởng (01061100 / 02083000 / 02109100 / 23099014), giữ nguyên truy vấn thật có "linh trưởng".
//     - Khi đầu câu neo động cơ điện kèm điện áp/dòng điện/công suất, ưu tiên đúng phân nhóm 8501
//       theo ngưỡng 37,5 W (<= 37,5 W -> 850110*; > 37,5 W một chiều -> 850131*).
// (B) Ngưỡng ẩn > 37,5 W cho động cơ điện nhóm 8501 (data/so-tay/8501.json, lib/do-thi/tieu-chi-6.js, lib/so-tay-gates.js):
//     - Động cơ điện <= 37,5 W: xuong6('8501', ...) loại cứng 850131/850140/850151 và chốt 850110;
//       soTayGates cảnh báo SO_TAY_NGUONG về 850110 khi chọn nhầm 850131/850140/850151.
//     - Bảo toàn ca ngược: động cơ bước 1 chiều 51 W (3609/TB-TCHQ) -> 850131;
//       máy phát điện một chiều 15 W (không phải quang điện) -> 850131 (85013180), không đẩy sang 850110.

import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { searchCandidates } = require('../lib/search-utils.js');
const duongDoThi = require('../lib/do-thi/duong-do-thi.js');
const { soTayGates, loadSoTay } = require('../lib/so-tay-gates.js');
const hoiTheoSoTay = require('../lib/hoi-theo-so-tay.js');

const PRIMATE_CODES = new Set(['01061100', '02083000', '02109100', '23099014']);

let passed = 0;
let failed = 0;

function check(label, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${label}`);
  } else {
    failed += 1;
    const msg = typeof detail === 'string' ? detail : JSON.stringify(detail);
    console.log(`FAIL ${label}${msg ? ` — ${msg.slice(0, 600)}` : ''}`);
  }
}

const CA_DONG_CO_35W =
  'Động cơ kéo linh kiện của bộ cấp liệu, kt 5x5x2cm, động cơ 1 chiều DC 24V, công suất 3.5W, dùng để kéo linh kiện của bộ cấp liệu, vỏ thép, hàng mới';
const CA_DONG_CO_NGAN = 'Động cơ kéo linh kiện của bộ cấp liệu';
const CA_DONG_CO_VUA =
  'Động cơ kéo linh kiện của bộ cấp liệu, kt 5x5x2cm, động cơ 1 chiều DC 24V, công suất 3.5W';
const CA_TB_3609_51W =
  'Thiết bị truyền động xi lanh điện tích hợp động cơ bước 1 chiều 24VDC công suất 51W';
const CA_MAY_PHAT_15W =
  'Máy phát điện một chiều DC 24V công suất 15W (không phải quang điện)';
const CA_THIT_LINH_TRUONG = 'thịt của bộ động vật linh trưởng';
const CA_DONG_VAT_LINH_TRUONG = 'động vật sống thuộc bộ động vật linh trưởng';

// --- 1. Ca dương (#2694): Tìm kiếm /api/search ---
{
  const top50 = searchCandidates(CA_DONG_CO_35W, { topCandidates: 50 });
  const top3Hs = top50.slice(0, 3).map((r) => r.hsCode);
  const ch0102 = top50.filter(
    (r) => r.hsCode.startsWith('01') || r.hsCode.startsWith('02') || PRIMATE_CODES.has(r.hsCode)
  );

  check(
    'search 3.5W: top 1 thuộc 850110',
    Boolean(top3Hs[0] && top3Hs[0].startsWith('850110')),
    top3Hs
  );
  check(
    'search 3.5W: 85011049 và 85011022 nằm trong top 3',
    top3Hs.includes('85011049') && top3Hs.includes('85011022'),
    top3Hs
  );
  check(
    'search 3.5W: 0 mã Chương 01/02 hoặc linh trưởng trong top 50',
    ch0102.length === 0,
    ch0102.map((r) => r.hsCode)
  );

  for (const [ten, q] of [
    ['câu ngắn', CA_DONG_CO_NGAN],
    ['câu vừa', CA_DONG_CO_VUA],
  ]) {
    const kq = searchCandidates(q, { topCandidates: 30 });
    const nhieu = kq.filter((r) => PRIMATE_CODES.has(r.hsCode) || r.hsCode.startsWith('02'));
    check(`search (${ten}): 0 nhiễu linh trưởng / Chương 02`, nhieu.length === 0, nhieu.map((r) => r.hsCode));
  }
}

// --- 2. Ca dương (#2694): xuong6 & soTayGates & doiAnhEm6 khóa 850110 khi động cơ <= 37,5 W ---
{
  const x6 = duongDoThi.xuong6('8501', CA_DONG_CO_35W, loadSoTay);
  const loai35 = (x6.loai || []).map((x) => x.hs6 || x);
  check('xuong6 3.5W: chốt thẳng 850110', x6.trangThai === 'CHOT' && x6.chot === '850110', x6);
  for (const pnSai of ['850131', '850132', '850133', '850134', '850140', '850151', '850152', '850153']) {
    check(`xuong6 3.5W: loại cứng ${pnSai}`, loai35.includes(pnSai), loai35);
  }

  for (const hsSai of ['85013170', '85014019', '85015119']) {
    const g = soTayGates({ hs: hsSai, productText: CA_DONG_CO_35W });
    const ch = (g.challenges || []).find((c) => c.gate === 'SO_TAY_NGUONG' && c.target === '850110');
    check(
      `soTayGates 3.5W (${hsSai}): phát challenge SO_TAY_NGUONG -> 850110`,
      Boolean(ch && Array.isArray(ch.legal) && ch.legal.length >= 2),
      g.challenges
    );
  }

  const gDung = soTayGates({ hs: '85011049', productText: CA_DONG_CO_35W });
  const chSai = (gDung.challenges || []).filter((c) => c.gate === 'SO_TAY_NGUONG');
  check('soTayGates 3.5W (85011049): không cảnh báo nhầm khi đã đúng 850110', chSai.length === 0, chSai);

  const doi = hoiTheoSoTay.doiAnhEm6('8501', '85013170', CA_DONG_CO_35W);
  check(
    'doiAnhEm6 3.5W: tự bẻ 850131 -> 850110 khi chọn nhầm 85013170',
    Boolean(doi && doi.tu === '850131' && doi.sang === '850110' && doi.loaiCung.includes('850131')),
    doi
  );
}

// --- 3. Ca ngược 1 (3609/TB-TCHQ): Động cơ bước 1 chiều 51 W (> 37,5 W) -> 850131 (85013170) ---
{
  const x6 = duongDoThi.xuong6('8501', CA_TB_3609_51W, loadSoTay);
  const loai51 = (x6.loai || []).map((x) => x.hs6 || x);
  check(
    'ca ngược 51W (3609/TB-TCHQ): xuong6 loại 850110 và chốt 850131',
    x6.trangThai === 'CHOT' && x6.chot === '850131' && loai51.includes('850110'),
    x6
  );

  const g = soTayGates({ hs: '85013170', productText: CA_TB_3609_51W });
  const chNguong = (g.challenges || []).filter((c) => c.gate === 'SO_TAY_NGUONG');
  check('ca ngược 51W: soTayGates không cảnh báo nhầm 85013170', chNguong.length === 0, chNguong);

  const top3 = searchCandidates(CA_TB_3609_51W, { topCandidates: 10 })
    .slice(0, 3)
    .map((r) => r.hsCode);
  check('ca ngược 51W: searchCandidates xếp 85013170 trong top 3', top3.includes('85013170'), top3);
}

// --- 4. Ca ngược 2: Máy phát điện một chiều 15 W (<= 37,5 W, không quang điện) -> giữ 850131 (85013180) ---
{
  const x6 = duongDoThi.xuong6('8501', CA_MAY_PHAT_15W, loadSoTay);
  const loai15 = (x6.loai || []).map((x) => x.hs6 || x);
  check(
    'ca ngược máy phát DC 15W: xuong6 chốt 850131, không đẩy sang 850110',
    x6.trangThai === 'CHOT' &&
      x6.chot === '850131' &&
      !loai15.includes('850131') &&
      !(x6.ungVien || []).includes('850110'),
    x6
  );

  const g = soTayGates({ hs: '85013180', productText: CA_MAY_PHAT_15W });
  const chNguong = (g.challenges || []).filter((c) => c.gate === 'SO_TAY_NGUONG');
  check('ca ngược máy phát DC 15W: soTayGates bảo toàn 85013180 (0 challenge ngưỡng)', chNguong.length === 0, chNguong);
}

// --- 5. Ca ngược 3: Truy vấn thật về bộ động vật linh trưởng vẫn lên đúng Chương 02 / 01 ---
{
  const top5Thit = searchCandidates(CA_THIT_LINH_TRUONG, { topCandidates: 5 }).map((r) => r.hsCode);
  check(
    'ca ngược linh trưởng (thịt): vẫn trả 02083000 và 02109100 ở top đầu',
    top5Thit.slice(0, 2).includes('02083000') && top5Thit.slice(0, 2).includes('02109100'),
    top5Thit
  );

  const top5Song = searchCandidates(CA_DONG_VAT_LINH_TRUONG, { topCandidates: 5 }).map((r) => r.hsCode);
  check(
    'ca ngược linh trưởng (động vật sống): vẫn trả 01061100 trong top 5',
    top5Song.includes('01061100'),
    top5Song
  );
}

// --- 6. Ca ngược 4: Động cơ diesel / xi lanh khí nén không bị kéo nhầm vào 8501 ---
{
  const dieselTop3 = searchCandidates('động cơ máy xúc diesel 58 kW', { topCandidates: 5 })
    .slice(0, 3)
    .map((r) => r.hsCode);
  check(
    'ca ngược diesel 58 kW: giữ nhóm 8408 ở top 1, không kéo nhầm sang 8501',
    Boolean(dieselTop3[0] && dieselTop3[0].startsWith('8408')) && !dieselTop3[0].startsWith('8501'),
    dieselTop3
  );

  const khiNenTop3 = searchCandidates('xi lanh khí nén tác động kép đường kính 50mm', { topCandidates: 5 })
    .slice(0, 3)
    .map((r) => r.hsCode);
  check(
    'ca ngược xi lanh khí nén: không lọt 8501 vào top 3',
    khiNenTop3.every((hs) => !hs.startsWith('8501')),
    khiNenTop3
  );
}

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
