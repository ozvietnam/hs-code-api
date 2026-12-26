#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-3080-giay-the-thao-hoi-lap.mjs — Khoá hồi quy #3080 (PR 2/2):
 *   - Ca 1 (giày thể thao đế cao su mũ vải qua api/classify.js, cong-oz, cờ như .120):
 *     1) Lượt 1 -> 640411 NEED_FACTS: hỏi [laDong:64041120, targetGroup]
 *     2) Lượt 2 ("| Bổ sung: Giày dành cho nam, không phải giày đấu vật") dù R1 nameVi rơi chữ "nam"
 *        -> vẫn giữ 640411 NEED_FACTS, chỉ còn hỏi [laDong:64041110] (0 câu hỏi lặp!)
 *     3) Lượt 3 ("| Bổ sung: Không. Nam") dù R2 LLM trôi sang 640419 kèm điều kiện UNKNOWN
 *        -> giữ phân nhóm 640411 và chốt 64041190 (REVIEW, 0 câu hỏi, 0 missing)
 *     4) Lượt 4 ("| Bổ sung: Giày chạy bộ thông thường ngoài trời") -> giữ nguyên 64041190 REVIEW
 *   - Chạy lại Lượt 3 khi mất RAM cache (xoá _xoaBoNhoChoTest) -> vẫn tự tái lập và chốt 64041190
 *   - Ca 2 ("nồi cơm điện dùng cho gia đình, 700W, 220V") -> chốt 85166010 REVIEW ở Lượt 1;
 *     ca đối chứng "nồi điện đa năng dùng cho gia đình, 700W, 220V" -> hỏi laDong:85166010 nhưng KHÔNG hỏi lặp power/voltage
 *   - Ca ngược chống chặn oan: bổ sung mâu thuẫn thật ("Không phải giày thể thao, là giày bảo hộ có mũi bảo vệ bằng kim loại")
 *     -> không bị ghim cứng ở 640411, cho phép chuyển sang 64041910
 *   - Ca ngược chống đoán mò & phủ định trực tiếp: "không gắn đinh" = KHONG; ≥ 2 câu nhị phân mở + "Không" = không đoán
 *   - Cổng Luật 6b ReDoS: chuỗi "không ".repeat(40000) chạy < 500 ms
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;
function check(ten, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`PASS ${ten}`);
  } else {
    failed += 1;
    console.log(`FAIL ${ten}${detail === undefined ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
  }
}

const savedEnv = {};
const ENV_ON = {
  MIC_OFF: '1',
  HS_API_TOKEN: 'api-test-3080',
  HS_SERVICE_TOKENS: 'cong-oz:svc-secret-3080',
  HS_CLASSIFY_ENGINE: 'loop',
  HS_SO_TAY: 'full',
  HS_HOI_THEO_SO_TAY: 'on',
  HS_GHEP_CHUOI: 'on',
  HS_GON_DAU_RA: 'on',
  HS_CLASSIFY_CACHE: 'false',
  HS_HO_SO: 'off',
  HS_HOI_DAP_PHAN_VAI: 'off',
  HS_GIU_CONG_SUAT_VA_LOC_DC: '0',
};
for (const [k, v] of Object.entries(ENV_ON)) {
  savedEnv[k] = process.env[k];
  process.env[k] = v;
}

const llmTier = require(path.join(GOC, 'lib', 'llm-tier.js'));
const { batTachTruongKhaiHoi } = require(path.join(GOC, 'lib', 'compliance-data.js'));
let docTraLoiMod = null;
try { docTraLoiMod = require(path.join(GOC, 'lib', 'doc-tra-loi-bo-sung.js')); } catch { docTraLoiMod = null; }
const handler = require(path.join(GOC, 'api', 'classify.js'));

let kịchBanLlm = () => ({ provider: 'fake', model: 'fake', json: {} });
const gocCallLLMJson = llmTier.callLLMJson;
llmTier.callLLMJson = async (system, user, opts) => kịchBanLlm(system, user, opts);

async function goiClassify(tenHang, { extraBody = {}, token = 'svc-secret-3080' } = {}) {
  let code = 200;
  let body = null;
  const headers = {};
  const req = {
    method: 'POST',
    url: '/api/classify',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    query: {},
    body: { tenHang, ...extraBody },
  };
  const res = {
    statusCode: 200,
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
    getHeader(k) { return headers[String(k).toLowerCase()]; },
    removeHeader(k) { delete headers[String(k).toLowerCase()]; },
    status(c) { code = c; return res; },
    json(j) { body = j; return res; },
  };
  await handler(req, res);
  return { code, body };
}

try {
  // ── 1. Ca 1: 4 lượt "giày thể thao đế cao su mũ vải" (giả lập R1 rơi "nam" và R2 trôi sang 640419) ───────
  docTraLoiMod?._xoaBoNhoChoTest?.();
  kịchBanLlm = (_sys, user, opts) => {
    if (opts?.step === 'understand') {
      return {
        provider: 'fake',
        model: 'fake',
        json: {
          product: {
            nameVi: 'Giày thể thao đế cao su mũ bằng vật liệu dệt', // cố ý rơi chữ "nam" như R1 thực chiến
            nameEn: 'Sports footwear with rubber outer sole and textile upper',
            purpose: 'Đi lại, thể thao',
            material: 'Đế cao su, mũ vải dệt',
          },
          hypotheses: [{ heading4: '6404', subheading6: '640411', confidence: 90, reasons: ['giày thể thao đế cao su mũ vải'] }],
        },
      };
    }
    const laLuot3Troi = String(user || '').includes('Không. Nam') && !String(user || '').includes('chạy bộ');
    if (laLuot3Troi) {
      return {
        provider: 'fake',
        model: 'fake',
        json: {
          decision: 'HOI',
          hs: '640419',
          confidence: 68,
          reason: 'Cần xác nhận lại vì có chữ Không ở phần bổ sung.',
          conditions: [{ fact: 'giày, dép khác thuộc 6404.19', status: 'UNKNOWN' }],
          questions: [{ fact: 'loại giày', question: 'Đây là giày thể thao hay giày thường?' }],
          alternatives: [{ hs: '640411', whyNot: 'Có thể là giày thể thao' }],
        },
      };
    }
    return {
      provider: 'fake',
      model: 'fake',
      json: {
        decision: 'HOI',
        hs: '640411',
        confidence: 86,
        reason: 'Giày thể thao đế cao su mũ vải thuộc 6404.11.',
        questions: [{ fact: 'đặc điểm dòng 8 số', question: 'Giày dùng trong môn nào?' }],
        alternatives: [],
      },
    };
  };

  const t1Text = 'giày thể thao đế cao su mũ vải';
  const r1 = await goiClassify(t1Text);
  const qKeys1 = (r1.body?.nextAction?.questions || []).map((q) => q.factKey || q.khoa);
  const tachTruongKhai1a = batTachTruongKhaiHoi();
  const targetGroupDung1a = tachTruongKhai1a
    ? !qKeys1.includes('targetGroup') && (r1.body?.gon === true || (r1.body?.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'targetGroup'))
    : qKeys1.includes('targetGroup');
  check(
    tachTruongKhai1a
      ? '1a. Ca 1 Lượt 1 (tach-truong-khai ON) -> 640411 NEED_FACTS, hỏi [laDong:64041120] và tách targetGroup'
      : '1a. Ca 1 Lượt 1 -> 640411 NEED_FACTS, hỏi [laDong:64041120, targetGroup]',
    r1.code === 200
    && r1.body?.status === 'NEED_FACTS'
    && r1.body?.results?.[0]?.hs === '640411'
    && qKeys1.includes('laDong:64041120')
    && targetGroupDung1a,
    { status: r1.body?.status, hs: r1.body?.results?.[0]?.hs, qKeys1, tachTruongKhai1a, truongKhaiThieu: r1.body?.hoiTheoSoTay?.truongKhaiThieu },
  );

  const t2Text = `${t1Text} | Bổ sung: Giày dành cho nam, không phải giày đấu vật`;
  const r2 = await goiClassify(t2Text);
  const qKeys2 = (r2.body?.nextAction?.questions || []).map((q) => q.factKey || q.khoa);
  check('1b. Ca 1 Lượt 2 -> giữ 640411 NEED_FACTS, KHÔNG hỏi lặp laDong:64041120 hay targetGroup, chuyển hỏi [laDong:64041110]',
    r2.code === 200
    && r2.body?.status === 'NEED_FACTS'
    && r2.body?.results?.[0]?.hs === '640411'
    && !qKeys2.includes('laDong:64041120')
    && !qKeys2.includes('targetGroup')
    && qKeys2.includes('laDong:64041110')
    && qKeys2.length === 1,
    { status: r2.body?.status, hs: r2.body?.results?.[0]?.hs, qKeys2 });

  const t3Text = `${t2Text} | Bổ sung: Không. Nam`;
  const r3 = await goiClassify(t3Text);
  check('1c. Ca 1 Lượt 3 -> chặn trôi 640419, đọc "Không. Nam" chốt 64041190 REVIEW (0 câu hỏi, 0 missing)',
    r3.code === 200
    && r3.body?.status === 'REVIEW'
    && r3.body?.results?.[0]?.hs === '64041190'
    && (r3.body?.nextAction?.questions || []).length === 0
    && (r3.body?.missing || []).length === 0
    && !(r3.body?.missingStructured || []).some((f) => f.key === 'targetGroup'),
    { status: r3.body?.status, hs: r3.body?.results?.[0]?.hs, qs: r3.body?.nextAction?.questions, missing: r3.body?.missing });

  const t4Text = `${t3Text} | Bổ sung: Giày chạy bộ thông thường ngoài trời`;
  const r4 = await goiClassify(t4Text);
  check('1d. Ca 1 Lượt 4 -> tiếp tục chốt ổn định 64041190 REVIEW',
    r4.code === 200 && r4.body?.status === 'REVIEW' && r4.body?.results?.[0]?.hs === '64041190',
    { status: r4.body?.status, hs: r4.body?.results?.[0]?.hs });

  // ── 2. Chạy lại Lượt 3 khi mất RAM cache (không trạng thái giữa tiến trình) ────────────────────────────
  docTraLoiMod?._xoaBoNhoChoTest?.();
  kịchBanLlm = (_sys, _user, opts) => {
    if (opts?.step === 'understand') {
      return {
        provider: 'fake',
        model: 'fake',
        json: {
          product: { nameVi: 'Giày thể thao đế cao su mũ vải', nameEn: 'Sports footwear', purpose: 'Thể thao', material: 'Cao su, vải dệt' },
          hypotheses: [{ heading4: '6404', subheading6: '640411', confidence: 90, reasons: ['6404.11'] }],
        },
      };
    }
    return {
      provider: 'fake',
      model: 'fake',
      json: { decision: 'HOI', hs: '640411', confidence: 85, reason: 'Giày thể thao 6404.11.', questions: [], alternatives: [] },
    };
  };
  const rStateless = await goiClassify(t3Text);
  check('2. Chạy lại Lượt 3 sau khi xoá RAM cache -> vẫn tự tái lập và chốt 64041190',
    rStateless.code === 200 && rStateless.body?.status === 'REVIEW' && rStateless.body?.results?.[0]?.hs === '64041190',
    { status: rStateless.body?.status, hs: rStateless.body?.results?.[0]?.hs });

  // ── 3. Ca 2: "nồi cơm điện dùng cho gia đình, 700W, 220V" -> 85166010 ngay Lượt 1 + ca đối chứng ────────
  kịchBanLlm = (_sys, _user, opts) => {
    if (opts?.step === 'understand') {
      return {
        provider: 'fake',
        model: 'fake',
        json: {
          product: {
            nameVi: 'Nồi điện gia dụng', // cố ý lược thông số điện/công suất như R1 thực chiến
            nameEn: 'Domestic electric cooker',
            purpose: 'Nấu ăn gia đình',
            material: 'Kim loại, nhựa',
          },
          hypotheses: [{ heading4: '8516', subheading6: '851660', confidence: 92, reasons: ['thiết bị nhiệt điện gia dụng'] }],
        },
      };
    }
    return {
      provider: 'fake',
      model: 'fake',
      json: { decision: 'HOI', hs: '851660', confidence: 85, reason: 'Cần làm rõ loại nồi gia dụng 8516.60.', questions: [], alternatives: [] },
    };
  };
  const rNoiCom = await goiClassify('nồi cơm điện dùng cho gia đình, 700W, 220V', {
    extraBody: { traLoiDuKien: [{ factKey: 'phanBietNhom:8419|8516:e73c5a0d', luaChon: 'Không' }] },
  });
  check('3a. Ca 2 dương tính: "nồi cơm điện dùng cho gia đình, 700W, 220V" -> chốt ngay 85166010 REVIEW ở Lượt 1 (0 câu hỏi)',
    rNoiCom.code === 200
    && rNoiCom.body?.status === 'REVIEW'
    && rNoiCom.body?.results?.[0]?.hs === '85166010'
    && (rNoiCom.body?.nextAction?.questions || []).length === 0,
    { status: rNoiCom.body?.status, hs: rNoiCom.body?.results?.[0]?.hs, qs: rNoiCom.body?.nextAction?.questions });

  const rNoiDaNang = await goiClassify('nồi điện đa năng dùng cho gia đình, 700W, 220V', {
    extraBody: { traLoiDuKien: [{ factKey: 'phanBietNhom:8509|8516:4bb23375', luaChon: 'Không' }] },
  });
  const qDaNang = (rNoiDaNang.body?.nextAction?.questions || []).map((q) => q.factKey || q.khoa);
  check('3b. Ca 2 đối chứng: "nồi điện đa năng dùng cho gia đình, 700W, 220V" -> vẫn hỏi 8516.60.10, KHÔNG hỏi lặp power hay voltage',
    rNoiDaNang.code === 200
    && rNoiDaNang.body?.status === 'NEED_FACTS'
    && !qDaNang.includes('power')
    && !qDaNang.includes('voltage')
    && qDaNang.some((k) => k === 'laDong:85166010' || k === 'chon_dong_851660'),
    { status: rNoiDaNang.body?.status, qDaNang });

  // ── 4. Ca ngược: bổ sung mâu thuẫn thật cho phép đổi phân nhóm sang 64041910 ──────────────────────────────
  docTraLoiMod?._xoaBoNhoChoTest?.();
  let stepDoiPn = 0;
  kịchBanLlm = (_sys, user, opts) => {
    const laBaoHo = String(user || '').includes('mũi bảo vệ');
    if (opts?.step === 'understand') {
      return {
        provider: 'fake',
        model: 'fake',
        json: {
          product: {
            nameVi: laBaoHo ? 'Giày bảo hộ mũi thép đế cao su mũ vải' : 'Giày thể thao đế cao su mũ vải',
            nameEn: laBaoHo ? 'Safety footwear with protective metal toe-cap' : 'Sports footwear',
            purpose: laBaoHo ? 'Bảo hộ lao động' : 'Thể thao',
            material: 'Đế cao su, mũ vải',
          },
          hypotheses: [{ heading4: '6404', subheading6: laBaoHo ? '640419' : '640411', confidence: 90, reasons: ['mũ vải đế cao su'] }],
        },
      };
    }
    stepDoiPn += 1;
    if (!laBaoHo) {
      return { provider: 'fake', model: 'fake', json: { decision: 'HOI', hs: '640411', confidence: 86, reason: '6404.11', questions: [], alternatives: [] } };
    }
    return {
      provider: 'fake',
      model: 'fake',
      json: { decision: 'DE_XUAT', hs: '640419', confidence: 88, reason: 'Giày bảo hộ thuộc 6404.19.', questions: [], alternatives: [] },
    };
  };
  await goiClassify(t1Text); // lưu lượt 1 ở 640411
  const rDoiPn = await goiClassify(`${t1Text} | Bổ sung: Không phải giày thể thao, là giày bảo hộ có mũi bảo vệ bằng kim loại`);
  check('4. Ca ngược: bổ sung mâu thuẫn thật (không phải giày thể thao + mũi bảo vệ) -> cho phép chuyển 64041910',
    rDoiPn.code === 200 && rDoiPn.body?.status === 'REVIEW' && rDoiPn.body?.results?.[0]?.hs === '64041910' && stepDoiPn >= 2,
    { status: rDoiPn.body?.status, hs: rDoiPn.body?.results?.[0]?.hs });

  // ── 4b. Cuộc hỏi nhiều lượt qua /api/classify: hẹn rồi đáp, đáp một trong nhiều câu, mất bộ nhớ. `null`: máy mất bộ nhớ trước câu kế tiếp.
  // Phần tử cuối: { chữ trong câu: số lần câu đó ra khách }.
  const BINH = ['Bình sứ trang trí', '691310'];
  const KB = [
    ['rau củ', '070610', ['Củ cải', 'à nhầm, cà rốt', 'cà rốt ạ'], '07061010', {}],
    ['áo sơ mi nam dệt kim từ sợi nhân tạo', '610520', ['không phải từ sợi tổng hợp mà là từ sợi tái tạo', 'đúng rồi, từ sợi tái tạo ạ'], '61052020', {}],
    [...BINH, ['để em hỏi lại nhé', 'Không'], '69131090', { 'gạt tàn': 2 }],
    [...BINH, ['để em hỏi lại nhé', 'chờ em chút', 'Không'], '69131090', { 'gạt tàn': 2 }], // thôi hỏi rồi vẫn nhận lời đáp muộn
    [...BINH, ['Có', null, 'báo giá giúp em nhé'], '69131010', { 'gạt tàn': 1 }], // quên một lượt: mã đã trả không bị rút
    [...BINH, ['để em hỏi lại nhé', null, 'Không', 'cảm ơn em'], '69131090', { 'gạt tàn': 2 }], // quên hai lượt đầu
    [...BINH, [null, 'để em hỏi lại nhé', null, 'Không', null, 'báo giá giúp em nhé'], '69131090', { 'gạt tàn': 2 }], // quên mọi lượt
    [`${BINH[0]} | Bổ sung: màu xanh | Bổ sung: cao 30cm`, BINH[1], ['Không'], '69131090', { 'gạt tàn': 1 }], // lần gọi đầu có sẵn hai đoạn
    ['hộp nhựa', '392310', ['nhựa PP', 'chưa rõ nữa', 'như trên', 'như trên'], '392310', { 'băng từ': 2, 'bán dẫn': 2 }],
    ['hộp nhựa', '392310', ['nhựa PP', 'Hộp đựng phim, băng từ và đĩa quang'], '39231010', { 'băng từ': 2 }],
    ['Bép hàn', '851590', ['Không phải bộ phận máy hàn linh kiện trên tấm mạch in.', 'Là bộ phận máy hàn linh kiện trên tấm mạch in.', 'chưa rõ nữa', 'như trên'], '851590', { 'trên tấm mạch in': 1 }],
  ];
  for (const [ten, pn6, dap, cuoi, soLan] of KB) {
    docTraLoiMod?._xoaBoNhoChoTest?.();
    kịchBanLlm = (_sys, _user, opts) => ({ provider: 'fake', model: 'fake', json: opts?.step === 'understand'
      ? { product: { nameVi: ten, nameEn: 'goods', purpose: '', material: '' }, hypotheses: [{ heading4: pn6.slice(0, 4), subheading6: pn6, confidence: 90, reasons: ['x'] }] }
      : { decision: 'HOI', hs: pn6, confidence: 80, reason: 'Cần thêm dữ kiện.', questions: [{ fact: 'tình trạng hàng', question: 'Hàng đang ở tình trạng nào?' }], alternatives: [] } });
    let T = ten; let r = await goiClassify(T, { extraBody: { specs: 'mẫu' } }); const cau = (r.body?.nextAction?.questions || []).map((q) => q.questionVi); const soCauDau = cau.length;
    for (const d of dap) {
      if (d === null) { docTraLoiMod._xoaBoNhoChoTest(); continue; }
      T += ` | Bổ sung: ${d}`; r = await goiClassify(T, { extraBody: { specs: 'mẫu' } });
      cau.push(...(r.body?.nextAction?.questions || []).map((q) => q.questionVi));
    }
    const got = cau.map((q) => q.replace('Em chưa rõ ý này: ', ''));
    const dem = (chu) => Math.max(0, ...got.filter((q) => q.includes(chu)).map((q) => got.filter((x) => x === q).length));
    check(`4b. ${ten} / ${dap.map((d) => d || '(mất nhớ)').join(' / ')}: không câu nào quá hai lần, nhớ thì không chép y nguyên, kết thúc REVIEW ${cuoi}`, soCauDau > 0 && dem('') <= 2 && (dap.includes(null) || new Set(cau).size === cau.length)
      && Object.entries(soLan).every(([chu, n]) => dem(chu) === n) && r.body?.status === 'REVIEW' && r.body?.results?.[0]?.hs === cuoi && (cuoi.length === 8 || (r.body?.missing || []).some((x) => got.includes(x))), { cau, status: r.body?.status, hs: r.body?.results?.[0]?.hs, missing: r.body?.missing });
  }

  // ── 6. Điều khách đã chọn còn hiệu lực tới khi khách gọi tên lựa chọn khác. Mã ra trái: giữ mã, tin cậy ≤ 60, báo người kèm mã đối ứng; không trái thì im lặng.
  // Mỗi bước: [việc, mã AI trả (6 số: AI còn hỏi)]. Việc: { go: chữ }, { bam: [khoá câu, ô] }, { ten: tên hàng mới }, null: máy mất bộ nhớ trước lần gọi.
  {
    const LOP = ['Lốp cao su mới', '401110', '401140']; const HOI_LOP = 'phanNhom6:4011'; const DAP = 'Loại dùng cho xe đạp'; const MOTO = 'Loại dùng cho xe môtô';
    const CHUYEN = { go: 'hàng mới, đi tàu về Hải Phòng' }; const VISION = 'Vỏ xe Vision 90/90-14';
    const TU_BAY = require(path.join(GOC, 'lib', 'so-tay-cau-hoi.js')).cauChonCon('8418').options.find((o) => o.startsWith('Loại có kiểu dáng nội thất'));
    // Khoá và nhãn đúng như mã ERP dựng ra (nhánh develop, đọc ngày 26/12/2026): { bam: [khoá câu, ô], erp: dạng }. Câu trên 200 ký tự ERP cắt còn 199 rồi thêm "…".
    const motDong = (cau) => (cau.length > 200 ? `${cau.slice(0, 199)}…` : cau);
    const khongDau = (cau, n) => cau.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '_').slice(0, n);
    const ERP = { hoSo: (k, cau) => ({ key: `hoSo:${k}`.slice(0, 80), labelVi: motDong(cau) }), efact: (_k, cau) => ({ key: `hoSo:efact_${khongDau(cau, 40)}`, labelVi: motDong(cau) }),
      phieu: (_k, cau) => ({ key: `hoSo:efact_${khongDau(cau, 40)}`, labelVi: motDong(cau.endsWith('?') ? cau : `Cho Oz biết: ${cau}?`) }),
      khachTuKhai: (_k, cau) => ({ key: 'khachTuKhai1', labelVi: motDong(cau).slice(0, 160) }), gioKhachKhai: (_k, cau) => ({ key: `gioKhachKhai:${cau}`.slice(0, 80), labelVi: cau.slice(0, 80) }),
      gioKhongDau: (_k, cau) => ({ key: `gioKhachKhai:${khongDau(cau, 60)}`, labelVi: khongDau(cau, 60).replace(/_/g, ' ') }), nhanCut: (_k, cau) => ({ key: 'khachTuKhai1', labelVi: cau.slice(0, 40) }) };
    const DANG_ERP = Object.keys(ERP).filter((d) => d !== 'nhanCut'); const N = DANG_ERP.length;
    const gioThat = Date.now; let lech = 0; Date.now = () => gioThat() + lech; // bước { tre: phút }: thời gian trôi
    let cuoi = null; // trọn câu trả lời của lượt cuối
    const chay = async ([ten, hoi, khac], ...buoc) => {
      docTraLoiMod._xoaBoNhoChoTest(); let than = { tenHang: ten, facts: [], specs: 'mẫu' }; let r = null; const cauMay = {};
      for (const [viec, ma] of [[{}, hoi], ...buoc]) {
        if (viec === null) { docTraLoiMod._xoaBoNhoChoTest(); continue; }
        if (viec.tre) { lech += viec.tre * 60000; continue; }
        if (viec.go) than = { ...than, tenHang: `${than.tenHang} | Bổ sung: ${viec.go}` };
        if (viec.ten) than = { ...than, tenHang: viec.ten, facts: viec.boFacts ? [] : than.facts };
        if (viec.erp) { const f = ERP[viec.erp](viec.bam[0], cauMay[viec.bam[0]]); than = { ...than, facts: [...than.facts.filter((x) => x.key !== f.key), { ...f, valueVi: viec.bam[1] }] }; } else if (viec.bam) than = { ...than, facts: [...than.facts.filter((f) => (f.key || f.factKey) !== viec.bam[0]), { [viec.truong || 'key']: viec.bam[0], valueVi: viec.bam[1] }] };
        kịchBanLlm = (_s, _u, opts) => ({ provider: 'fake', model: 'fake', json: opts?.step === 'understand'
          ? { product: { nameVi: ten, nameEn: 'goods', purpose: '', material: '' }, hypotheses: [{ heading4: ma.slice(0, 4), subheading6: ma.slice(0, 6), confidence: 90, reasons: ['x'] }] }
          : { decision: ma.length === 6 ? 'HOI' : 'CHOT', hs: ma, confidence: 92, reason: ten, questions: ma.length === 6 ? [{ fact: 'loại', question: 'Hàng thuộc loại nào?' }] : [], alternatives: ma.length === 6 ? [{ hs: ma === khac ? hoi : khac, why: 'phân vân' }] : [] } });
        r = (await goiClassify(than.tenHang, { extraBody: { facts: than.facts, specs: than.specs } })).body;
        cuoi = r; for (const q of r.nextAction?.questions || []) cauMay[q.factKey] = q.questionVi;
      }
      const loi = (r.review?.reasons || []).filter((x) => x.startsWith('Cần người xem: mã')); const dau = r.results?.[0] || {};
      return `${dau.hs}${loi.length ? ` báo ${loi.join(' ')}${r.review.needed && dau.confidence <= 60 ? '' : ' (chưa hạ tin cậy)'}` : ''}`;
    };
    const trai = (ma, noi, doiUng) => `${ma} báo Cần người xem: mã ${ma} không theo điều khách đã chọn${doiUng ? `, theo đó là ${doiUng}` : ''}. Khách chọn: ${noi.startsWith('không phải') ? noi : `"${noi}"`}.`;
    const KHAC = 'Loại khác (không thuộc các loại trên)'; const RUOU = ['Rượu trái cây ngâm', '220890', '220870'];
    const CA = [
      ['gõ đúng nhãn, câu sau nói chuyện khác, AI ra mã khác', [[LOP, [{ go: DAP }, '401150'], [CHUYEN, '40111000']], [['Gạo tám thơm', '100630', '100610'], [{ bam: ['phanNhom6:1006', 'Thóc'], go: 'hàng đã đóng bao 50kg' }, '10063099']],
        [['Động cơ điện 1,5 kW', '850140', '850152'], [{ bam: ['phanNhom6:8501', 'Động cơ xoay chiều khác, đa pha'], go: 'động cơ xoay chiều khác nhé' }, '85014019']]],
      [trai('40111000', DAP, '40115000'), trai('10063099', 'Thóc', '10061010 hoặc 10061090'), trai('85014019', 'Động cơ xoay chiều khác, đa pha', '850151 hoặc 850152 hoặc 850153')]],
      ['gõ đúng nhãn rồi AI rời hẳn nhóm đang hỏi', [[LOP, [{ go: DAP }, '401150'], [{ go: 'giá cước bao nhiêu 1 kiện' }, '87149991']]], [trai('87149991', DAP, '40115000')]],
      ['AI theo đúng lựa chọn thì không kéo về phân nhóm đang hỏi trước đó', [[['Máy đùn tạo hạt nhựa', '847780', '847720'], [{ go: 'Máy đùn' }, '84772020']]], ['84772020']],
      ['bấm "Loại khác" rồi máy mất bộ nhớ; gõ "Loại khác" khi hai câu cùng có ô đó; nói về "loại khác" không phải là đổi ý', [[RUOU, [null], [{ bam: ['phanNhom6:2208', KHAC] }, '22087010']], [RUOU, [{ bam: ['phanNhom6:2208', 'Rượu mùi'], go: 'loại khác em gửi sau nhé' }, '22089099']], [['Gặm nướu cho trẻ em', '401410', '401490'], [{ go: KHAC }, '40141000']]], [trai('22087010', KHAC, '220890'), trai('22089099', 'Rượu mùi', '22087010 hoặc 22087090'), trai('40141000', KHAC, '401490')]],
      ['câu có / không về một dòng; facts[] ghi khoá ở `factKey`', [[LOP, [{ bam: ['laDong:40115000', 'Không'] }, '40115000']], [LOP, [{ bam: ['laDong:40115000', 'Có'], truong: 'factKey' }, '40111000']]], [trai('40115000', `không phải "${DAP}"`), trai('40111000', DAP, '40115000')]],
      ['gọi tên lựa chọn khác thì theo lần sau, kể trước khi chọn thì không', [[LOP, [{ go: DAP }, '401110'], [{ go: MOTO }, '40115000']], [LOP, [{ bam: [HOI_LOP, DAP] }, '401110'], [{ go: 'à nhầm hàng này là lốp dùng cho xe môtô' }, '40114000']], [LOP, [{ go: 'không phải dùng cho xe đạp, hàng dùng cho xe môtô' }, '401110'], [{ go: DAP }, '401110'], [{ go: 'không phải dùng cho xe môtô' }, '40114000']]],
        [trai('40115000', MOTO, '40114000'), '40114000', trai('40114000', DAP, '40115000')]],
      ['đổi món thật: ô cũ gửi lại nguyên thì thôi, bấm ô mới cho tên mới thì theo ô mới', [[LOP, [{ bam: [HOI_LOP, DAP] }, '401110'], [{ ten: VISION }, '401140'], [{}, '40114000']], [LOP, [{ ten: VISION, bam: [HOI_LOP, MOTO] }, '40111000']],
        [LOP, [{ bam: [HOI_LOP, DAP] }, '401110'], [{ ten: VISION, bam: [HOI_LOP, MOTO] }, '40111000']]], ['40114000', trai('40111000', MOTO, '40114000'), trai('40111000', MOTO, '40114000')]],
      ['sửa tên cho rõ, cùng lượt bấm ô hay ở lượt sau, vẫn là món cũ', [[LOP, [{ ten: `${LOP[0]} 26x1.95`, bam: [HOI_LOP, DAP] }, '40111000']], [LOP, [{ bam: [HOI_LOP, DAP] }, '401110'], [{ ten: `${LOP[0]} 26x1.95` }, '40111000']]], [trai('40111000', DAP, '40115000'), trai('40111000', DAP, '40115000')]],
      ['máy mất bộ nhớ, khách khác vừa được hỏi cùng câu; quay lại tên đã hỏi thì còn', [[LOP, [null], [{ ten: VISION }, '401140'], [{ ten: LOP[0], bam: [HOI_LOP, DAP] }, '40111000']], [LOP, [{ bam: [HOI_LOP, DAP] }, '401110'], [{ ten: VISION, boFacts: true }, '401140'], [{ bam: [HOI_LOP, DAP] }, '401140'], [{ ten: LOP[0] }, '40111000']]], [trai('40111000', DAP, '40115000'), trai('40111000', DAP, '40115000')]],
      ['quá hạn nhớ: ô khách khác bấm cho món khác hai ngày trước không làm mất lựa chọn', [[['Vỏ xe Michelin', '401110', '401140'], [{ bam: [HOI_LOP, DAP] }, '40115000'], [{ tre: 2840 }], [{ ten: LOP[0], boFacts: true }, '401110'], [{ tre: 40 }], [{ bam: [HOI_LOP, DAP] }, '40111000']]], [trai('40111000', DAP, '40115000')]],
      ['tờ khai nhiều dòng cùng loại, khách bấm sau hạn nhớ: dòng sau vẫn giữ lựa chọn', [[['Lốp Casumina 26 đen', '401110', '401140'], [{ ten: 'Lốp Kenda 24 đỏ' }, '401110'], [{ tre: 35 }], [{ ten: 'Lốp Casumina 26 đen', bam: [HOI_LOP, DAP] }, '40111000'], [{ ten: 'Lốp Kenda 24 đỏ', bam: [HOI_LOP, DAP] }, '40111000']]], [trai('40111000', DAP, '40115000')]],
      ['chèn chữ vào giữa tên, bớt chữ, viết số liền hay rời, tên chữ Trung: vẫn là món cũ', [['Lốp cao su mới 26 x 1.95', 'Lốp cao su Michelin mới 26x1.95'], ['Lốp cao su Michelin mới 26x1.95', 'Lốp Michelin 26x1.95'], ['自行车轮胎', '自行车橡胶轮胎']].map(([cu, moi]) => [[cu, '401110', '401140'], [{ bam: [HOI_LOP, DAP] }, '401110'], [{ ten: moi }, '40111000']]), Array(3).fill(trai('40111000', DAP, '40115000'))],
      ['tả đúng đặc tính của hàng, trùng tên một dòng dưới ô khác, không phải đổi ý', [[['Ghế văn phòng', '940171', '940139'], [{ go: 'Ghế quay có điều chỉnh độ cao' }, '940139'], [{ go: 'đã nhồi đệm, màu đen, 200 cái' }, '94017100']], [['Ghế văn phòng', '940171', '940139'], [{ go: 'Ghế quay có điều chỉnh độ cao' }, '940139'], [{ go: 'có khung bằng kim loại, xoay 360 độ' }, '94017100']]],
        [trai('94017100', 'Ghế quay có điều chỉnh độ cao', '94013100 hoặc 94013900'), trai('94017100', 'Ghế quay có điều chỉnh độ cao', '94013100 hoặc 94013900')]],
      ['như trên, Tủ mát', [[['Tủ mát trưng bày nước ngọt', '841821', '841850'], [{ go: TU_BAY }, '841850'], [{ go: 'dung tích không quá 230 lít' }, '84182110']]], [trai('84182110', TU_BAY, '841850')]],
      ['ERP gửi khoá dạng khác: vẫn nhận ra ô khách bấm, kể cả khi máy đã chuyển sang hỏi câu khác', [...DANG_ERP.map((erp) => [LOP, [{ bam: [HOI_LOP, DAP], erp }, '40111000']]), ...DANG_ERP.map((erp) => [LOP, [{ bam: [HOI_LOP, DAP], erp }, '871499'], [{}, '40111000']])], Array(2 * N).fill(trai('40111000', DAP, '40115000'))],
      ['ERP: mã theo đúng ô thì im; chữ khách tự gõ không phải một ô; nhãn chỉ còn 40 ký tự thì không đoán câu nào', [...DANG_ERP.map((erp) => [LOP, [{ bam: [HOI_LOP, DAP], erp }, '40115000']]), ...DANG_ERP.map((erp) => [LOP, [{ bam: [HOI_LOP, 'chắc là xe đạp'], erp }, '40111000']]), [LOP, [{ bam: [HOI_LOP, DAP], erp: 'nhanCut' }, '40111000']]], [...Array(N).fill('40115000'), ...Array(N + 1).fill('40111000')]],
      ['ERP, máy mất bộ nhớ: khoá `hoSo:` vẫn đọc được, chỉ có chữ câu hỏi thì không đoán', [[LOP, [null], [{ bam: [HOI_LOP, DAP], erp: 'hoSo' }, '40111000']], [LOP, [null], [{ bam: [HOI_LOP, DAP], erp: 'khachTuKhai' }, '40111000']]], [trai('40111000', DAP, '40115000'), '40111000']],
      ['ERP: khách đổi món mà ô cũ còn gửi kèm thì thôi', DANG_ERP.map((erp) => [LOP, [{ bam: [HOI_LOP, DAP], erp }, '401110'], [{ ten: VISION }, '401140'], [{}, '40114000']]), Array(N).fill('40114000')],
      ['AI trả mã không có trong biểu, máy lùi về mã 6 số: vẫn so với ô khách bấm; hợp ô thì im', [[LOP, [{ bam: [HOI_LOP, DAP] }, '40111099']], [LOP, [{ bam: [HOI_LOP, DAP] }, '40115099']]], [trai('401110', DAP, '40115000'), '401150']],
      ['nhắc tên ô khác để hỏi giá không phải đổi ý', [[LOP, [{ bam: [HOI_LOP, DAP] }, '401110'], [{ go: 'loại dùng cho xe môtô thì thuế bao nhiêu?' }, '40114000']]], [trai('40114000', DAP, '40115000')]],
    ];
    for (const [ten, cuoc, mong] of CA) {
      const ra = []; for (const c of cuoc) ra.push(await chay(...c)); // eslint-disable-line no-await-in-loop
      check(`6. ${ten}`, ra.join(' / ') === mong.join(' / '), ra);
    }
    // AI vẫn phân vân đúng như lượt trước: câu khách đã bấm ô không được hỏi lại, ở mọi dạng khoá; câu chưa đáp, ô để trống, hay ô còn sót của món khác thì vẫn hỏi.
    const hoiSau = async (...a) => { await chay(...a); return (cuoi.nextAction?.questions || []).map((q) => q.factKey); };
    const dapLop = (erp) => [{ bam: [HOI_LOP, DAP], ...(erp ? { erp } : {}) }, LOP[1]];
    const conHoi = []; for (const erp of ['', ...DANG_ERP]) { const cau = await hoiSau(LOP, dapLop(erp)); conHoi.push(cau.includes(HOI_LOP) || !cau.length || cuoi.missing.some((m) => /xe đạp/.test(m))); }
    check('6. khách đã bấm ô mà AI còn phân vân: câu ấy không hỏi lại và không còn trong `missing`, các câu khác vẫn hỏi; khoá gốc và mọi dạng ERP', !conHoi.some(Boolean), conHoi);
    check('6. CA NGƯỢC: chưa đáp, ô để trống, hay đổi món mà ô cũ còn gửi kèm thì vẫn hỏi câu ấy', (await hoiSau(LOP)).includes(HOI_LOP) && (await hoiSau(LOP, [{ bam: [HOI_LOP, ' '] }, LOP[1]])).includes(HOI_LOP) && (await hoiSau(LOP, dapLop(), [{ ten: VISION }, '401140'])).includes(HOI_LOP), cuoi.nextAction);
    // Đổi món mà ô cũ còn gửi kèm, ở mọi dạng ERP: câu của món mới vẫn hỏi, cả khi AI phân vân thêm một lượt. Hai món cùng được hỏi rồi cùng đáp một ô thì không món nào bị hỏi lại.
    const doiMon = []; for (const erp of ['', ...DANG_ERP]) for (const them of [[], [[{}, '401140']]]) doiMon.push((await hoiSau(LOP, dapLop(erp), [{ ten: VISION }, '401140'], ...them)).includes(HOI_LOP));
    check('6. CA NGƯỢC: đổi món mà ô cũ dạng ERP còn gửi kèm thì câu của món mới vẫn hỏi', doiMon.length === 2 * (N + 1) && doiMon.every(Boolean), doiMon);
    const haiMon = []; for (const erp of ['', ...DANG_ERP]) { await chay(LOP, [{ ten: VISION }, '401140'], [{ ten: LOP[0], bam: [HOI_LOP, DAP], ...(erp ? { erp } : {}) }, '401110'], [{ ten: VISION }, '401140']); haiMon.push((cuoi.nextAction?.questions || []).some((q) => q.factKey === HOI_LOP)); }
    check('6. hai món cùng được hỏi rồi cùng đáp một ô: không hỏi lại', !haiMon.some(Boolean), haiMon);
    // Đáp y như cũ cho tên mới: sửa lỗi gõ, đổi model thì vẫn là món cũ, không hỏi lại; món khác hẳn thì máy hỏi nhiều nhất hai lần rồi nhận, không hỏi mãi.
    const dapLai = async (ten2, erp) => { const dem = []; for (let l = 1; l <= 4; l += 1) dem.push((await hoiSau(LOP, dapLop(erp), ...Array.from({ length: l }, () => [{ ten: ten2, bam: [HOI_LOP, DAP], ...(erp ? { erp } : {}) }, '401110']))).includes(HOI_LOP)); return dem.map(Number).join(''); };
    const suaTen = []; const khacHan = []; for (const erp of ['', ...DANG_ERP]) { suaTen.push(await dapLai('Lốp cao xu mới', erp)); khacHan.push(await dapLai(VISION, erp)); }
    check('6. sửa lỗi gõ ở tên hàng rồi đáp y như cũ: không hỏi lại; món khác hẳn trùng câu trả lời: hỏi nhiều nhất hai lần', suaTen.every((x) => x === '0000') && khacHan.every((x) => /^1[01]00$/.test(x)), [suaTen, khacHan]);
    const doiDan = []; for (const erp of ['', ...DANG_ERP]) { const dem = []; for (let l = 1; l <= 4; l += 1) dem.push(Number((await hoiSau(LOP, dapLop(erp), ...Array.from({ length: l }, (_, i) => [{ ten: `${VISION} M${i + 1}`, bam: [HOI_LOP, DAP], ...(erp ? { erp } : {}) }, '401110']))).includes(HOI_LOP))); doiDan.push(dem.join('')); }
    check('6. đổi món rồi mỗi lượt sửa tên thêm một chút: vẫn hỏi nhiều nhất hai lần', doiDan.every((x) => /^1[01]00$/.test(x)), doiDan);
    // Câu chung chung mà món nào cũng hỏi (trường khai): hai món cùng đáp một chữ là chuyện thường, không coi là ô còn sót.
    const { taoKhoaLuot, ghiNhoLuotHoi, oKhachDap, _xoaBoNhoChoTest } = docTraLoiMod; const [mon1, mon2] = ['Tủ điện A1', 'Quạt B2'].map((tenHang) => taoKhoaLuot({ kenhGoi: 'erp-xnk', tenHang })); const dapAp = [{ key: 'khachTuKhai1', labelVi: 'Điện áp của hàng là gì?', valueVi: '220V' }];
    _xoaBoNhoChoTest(); ghiNhoLuotHoi(mon1, { status: 'NEED_FACTS', results: [], nextAction: { questions: [{ questionVi: 'Điện áp của hàng là gì?', factKey: 'dienAp' }] } }, dapAp); check('6. trường khai chung chữ ở hai món: ô của món nào vẫn là của món ấy', oKhachDap({ khoaLuot: mon2, facts: dapAp }).length === 1);
    // Hai tên chung đúng nửa số chữ là hai món; chung quá nửa là một món; tên không có chữ nào thì không biết món gì, giữ ô của khách
    const conO = (ten1, ten2) => { const [m1, m2] = [ten1, ten2].map((tenHang) => taoKhoaLuot({ kenhGoi: 'erp-xnk', tenHang })); const o = [{ key: 'phanNhom6:2009', valueVi: 'Nước ổi' }]; _xoaBoNhoChoTest(); ghiNhoLuotHoi(m1, { status: 'NEED_FACTS', results: [], nextAction: { questions: [{ questionVi: 'Hàng thuộc loại nào?', factKey: 'phanNhom6:2009' }] } }, o); return oKhachDap({ khoaLuot: m2, facts: o }).length; };
    const oCon = [['Nước ổi ép đông lạnh', 'Nước ép dưa hấu'], ['Nước ổi ép đông lạnh', 'Nước ổi ép 330ml'], ['Nước ổi ép', '***']].map(([x, y]) => conO(x, y)); check('6. ranh giới cùng một món: đúng nửa số chữ là khác, quá nửa là cùng', oCon.join() === '0,1,1', oCon);
    // Đơn nhiều món cùng loại: 512 món cùng tên khác model, mỗi món nhớ 12 câu, khách gửi 30 ô chỉ có chữ
    _xoaBoNhoChoTest(); const cauDai = (k) => ({ factKey: `phanNhom6:${4000 + k}`, questionVi: `Trong "Nhóm ${k}", hàng thuộc loại nào? ${'Loại dùng cho mục đích riêng; '.repeat(12)}` }); for (let m = 0; m < 512; m += 1) for (const dau of [0, 6]) ghiNhoLuotHoi(taoKhoaLuot({ kenhGoi: 'erp-xnk', tenHang: `Van bi inox M${m}` }), { status: 'NEED_FACTS', results: [], nextAction: { questions: Array.from({ length: 6 }, (_, k) => cauDai(m * 12 + dau + k)) } }, []);
    const lucDo = Date.now(); oKhachDap({ khoaLuot: taoKhoaLuot({ kenhGoi: 'erp-xnk', tenHang: 'Van bi inox M9999' }), facts: Array.from({ length: 30 }, (_, k) => ({ key: `khachTuKhai${k}`, labelVi: cauDai(9000 + k).questionVi.slice(0, 200), valueVi: 'x' })) }); check('6. đơn 512 món cùng loại, khách gửi 30 ô: đọc dưới 1 giây', Date.now() - lucDo < 1000, Date.now() - lucDo);
    await chay(LOP); const coKhoa = (await goiClassify(LOP[0], { extraBody: { specs: 'mẫu', traLoiGhepChuoi: [{ factKey: HOI_LOP, giaTri: DAP }] } })).body.nextAction.questions.map((q) => q.factKey);
    check('6. Cổng gửi câu trả lời có khoá qua `traLoiGhepChuoi`: cũng không hỏi lại câu ấy', coKhoa.length > 0 && !coKhoa.includes(HOI_LOP), coKhoa);
    const O_CHE = ['Ô che mưa nắng', '660191', '660199']; await chay(O_CHE); const [cauO, ...khac] = cuoi.nextAction.questions; await chay(O_CHE, [{ bam: [cauO.factKey, cauO.options[0]] }, '660191']);
    check('6. đáp hết câu mà AI còn phân vân: chờ người xem lại, giữ mã; không báo thiếu dữ kiện mà không có câu nào', !khac.length && cuoi.status === 'REVIEW' && cuoi.nextAction.type === 'USER_CONFIRM' && cuoi.review.needed && cuoi.results[0].hs.startsWith('660191') && !cuoi.missing.includes(cauO.questionVi), [cuoi.status, cuoi.nextAction, cuoi.missing]);
    Date.now = gioThat;
    const { cungChuCau } = docTraLoiMod; const DAI = `Hàng thuộc loại nào sau đây: ${'bộ phận dùng cho máy bơm nước, '.repeat(9)}hay loại khác?`;
    check('6. so chữ câu hỏi: nhãn bị cắt rồi thêm "…", bỏ dấu, kèm lời dẫn vẫn là câu ấy', [motDong(DAI), DAI.slice(0, 160), DAI.slice(0, 80), khongDau(DAI, 60).replace(/_/g, ' '), `Cần xác nhận: ${DAI}`, `Cho Oz biết: ${DAI}`].every((x) => cungChuCau(x, DAI)));
    check('6. CA NGƯỢC so chữ câu hỏi: nhãn ngắn, số khác, nhãn dài hơn câu, nhãn rỗng', [['Hàng thuộc loại nào', DAI], ['Đường kính trên 2,5 mm?', 'Đường kính trên 25 mm?'], [`${DAI} Thêm`, DAI], ['', ''], ['…', '']].every(([n, c]) => !cungChuCau(n, c)));
  }

  // ── 5. Đơn vị kiểm phủ định trực tiếp, không đoán mò khi >= 2 câu nhị phân mở, và ReDoS Luật 6b ──────────
  if (docTraLoiMod) {
    check('5a. khopMenhDe("không gắn đinh", "gắn đinh") === PHU_DINH',
      docTraLoiMod.khopMenhDe('không gắn đinh', 'gắn đinh') === 'PHU_DINH');
    check('5b. khopMenhDe("có hoặc không gắn đinh", "gắn đinh") === KHANG_DINH',
      docTraLoiMod.khopMenhDe('có hoặc không gắn đinh', 'gắn đinh') === 'KHANG_DINH');

    const dtl2CauMo = docTraLoiMod.docTraLoiBoSung({
      tenHang: 'giày thể thao | Bổ sung: Không',
      top6: '640411',
      lichSuLuot: [{
        hs: '640411',
        status: 'NEED_FACTS',
        questions: [
          { khoa: 'la_64041110', loai: 'DONG_8', options: ['Có', 'Không', 'Chưa rõ'] },
          { khoa: 'la_64041120', loai: 'DONG_8', options: ['Có', 'Không', 'Chưa rõ'] },
        ],
      }],
    });
    check('5c. An toàn chống đoán mò: >= 2 câu nhị phân mở + trả lời trần "Không" -> KHÔNG gán cho dòng nào',
      dtl2CauMo.traLoiDong.size === 0,
      [...dtl2CauMo.traLoiDong.entries()]);

    const payloadDai = `giày thể thao | Bổ sung: ${'không '.repeat(40000)}gắn đinh`;
    const tRedos0 = performance.now();
    const resRedos = docTraLoiMod.docTraLoiBoSung({ tenHang: payloadDai, top6: '640411', lichSuLuot: [] });
    const msRedos = performance.now() - tRedos0;
    check(`5d. Luật 6b ReDoS: chuỗi 40.000 từ lặp chạy ${msRedos.toFixed(1)} ms < 500 ms`,
      msRedos < 500 && resRedos && resRedos.boSungList.length === 1,
      { msRedos });
    const tChon = performance.now();
    for (const w of ['không ', 'loại khác ', '...', ' ạ']) {
      const dai = `${w.repeat(40000)}x`; const lich = [{ questions: [{ factKey: 'phanNhom6:4011', options: ['Loại dùng cho xe đạp', 'Loại khác (không thuộc các loại trên)'] }] }];
      const chon = docTraLoiMod.luaChonCuaKhach({ khoaLuot: `erp|standard|${dai}`, facts: [{ key: 'phanNhom6:4011', valueVi: dai }, { key: 'laDong:40115000', valueVi: 'Có' }], boSungList: docTraLoiMod.tachChuoiBoSung(`x | Bổ sung: ${dai}`).boSungList, lichSuLuot: lich });
      docTraLoiMod.traiLuaChon('40111000', chon); docTraLoiMod.traiLuaChon('40111000', [{ la: ['40115000'], noi: 'x', sau: [dai, `${'ô tô con '.repeat(40000)}x`] }]);
    }
    const oCu = [{ key: 'phanNhom6:4011', valueVi: 'Loại dùng cho xe đạp' }]; const khoa = (kenhGoi, tenHang) => docTraLoiMod.taoKhoaLuot({ kenhGoi, tenHang });
    docTraLoiMod._xoaBoNhoChoTest(); docTraLoiMod.ghiNhoLuotHoi(khoa('a', 'Lốp cao su'), { status: 'REVIEW' }, oCu);
    const conLai = ['a', 'b'].map((kenh) => docTraLoiMod.luaChonCuaKhach({ khoaLuot: khoa(kenh, 'Vỏ xe'), facts: oCu }).length);
    check('5f. ô cũ đi kèm tên khác: chỉ thôi dùng trong cùng kênh; bộ nhớ không giữ chữ khách bấm', conLai.join() === '0,1' && !JSON.stringify(docTraLoiMod.layNhoLuotHoi(khoa('a', 'Lốp cao su'))).includes('xe đạp'), conLai);
    // ERP chỉ gửi chữ câu hỏi: hai câu khác nhau cùng chữ thì không đoán; ô máy chưa hỏi cho tên này thì không lưu đệm; khoá `hoSo:` ở cửa ra cũng gỡ.
    const cauBong = (factKey) => ({ factKey, cau: 'Hàng thuộc loại nào? Từ bông; Từ xơ đay.' }); const oErp = [{ key: 'khachTuKhai2', labelVi: 'Hàng thuộc loại nào?  Từ bông; từ xơ đay.', valueVi: 'Từ bông' }];
    const soChon = (...khoaCau) => docTraLoiMod.luaChonCuaKhach({ facts: oErp, luotCungTen: { questions: khoaCau.map(cauBong) } }).length;
    const matNho = (daHoi) => docTraLoiMod.matNhoLuotHoi({ facts: oErp, luotCungTen: { daHoi, questions: [cauBong('chonDong8:570239')] } });
    check('5g. ERP gửi chữ câu hỏi: một câu khớp thì nhận, hai câu khác nhau cùng chữ thì để nguyên; ô không phải của tên này thì không lưu đệm',
      [soChon('chonDong8:570239'), soChon('chonDong8:570239', 'chonDong8:570249'), matNho(['chonDong8:570239']), matNho([])].join() === '1,0,false,true');
    docTraLoiMod.ghiNhoLuotHoi(khoa('a', 'Sợi se'), { status: 'NEED_FACTS', nextAction: { questions: [{ factKey: 'chonDong8:570239', questionVi: 'Hàng thuộc loại nào?' }, { factKey: 'congDung', questionVi: 'Câu AI viết có chữ khách?' }] } });
    check('5g. chữ câu hỏi giữ qua các lượt chỉ là câu chọn dòng của máy, không giữ câu AI viết', docTraLoiMod.layNhoLuotHoi(khoa('a', 'Sợi se')).cauDaHoi.map((q) => q.factKey).join() === 'chonDong8:570239');
    const conHoi = (key) => require(path.join(GOC, 'lib', 'hop-dong-cau-hoi.js')).ganHopDongCauHoi({ nextAction: { questions: ['congSuat', 'loaiSoiDet'].map((k) => ({ khoa: k, loai: 'DONG_8', questionVi: `Câu ${k}?` })) } }, { attrs: { facts: [{ key, valueVi: 'sợi tổng hợp' }] } }).nextAction.questions.map((q) => q.factKey).join();
    check('5h. ERP đã đáp kèm khoá `hoSo:` thì câu ấy không được hỏi lại, câu khác giữ nguyên', conHoi('hoSo:loaiSoiDet') === 'congSuat' && conHoi('khachTuKhai1') === 'congSuat,loaiSoiDet', [conHoi('hoSo:loaiSoiDet'), conHoi('khachTuKhai1')]);
    check('5e. Luật 6b ReDoS: đọc lựa chọn của khách, bốn kiểu 40.000 từ lặp dưới 2 giây', performance.now() - tChon < 2000, performance.now() - tChon);
  } else {
    check('5. lib/doc-tra-loi-bo-sung.js tồn tại', false, 'chưa có module');
  }

  // ── 7. Khách đã chọn két nước thì các câu có / không mà lựa chọn ấy đã trả lời không ra khách nữa; câu về loại xe vẫn hỏi ───────
  docTraLoiMod?._xoaBoNhoChoTest?.();
  const KET = 'Két nước làm mát ô tô tải';
  kịchBanLlm = (_s, _u, opts) => ({ provider: 'fake', model: 'fake', json: opts?.step === 'understand'
    ? { product: { nameVi: KET, evidence: {} }, hypotheses: [{ chapter: '87', heading4: '8708', subheading6: '870899', confidence: 90 }] }
    : { decision: 'CHOT', hs: '87089963', confidence: 92, reason: KET, basis: [{ stream: 'SAN_PHAM', claim: KET, evidence: KET }], conditions: [], alternatives: [], questions: [] } });
  const hoiKet = async (facts) => (await goiClassify(KET, { extraBody: { facts } })).body?.nextAction?.questions?.map((q) => q.factKey) || [];
  const ketTruoc = await hoiKet([]); const ketSau = await hoiKet([{ key: 'phanNhom6:87089', valueVi: 'Két nước làm mát và bộ phận của chúng' }]);
  check('7a. đã chọn két nước: thôi hỏi câu chọn, không hỏi các dòng 8708.99', ketTruoc.includes('phanNhom6:87089') && ketSau.length > 0 && !ketSau.some((k) => /^phanNhom6:|870899/.test(k)), { ketTruoc, ketSau });
  const KET_DUOI = ['87089115', '87089116', '87089117', '87089118', '87089119', '87089191', '87089193', '87089194', '87089195', '87089199'];
  const daRo = docTraLoiMod.cauDaRo(['la_870891', 'la_870899', 'laDong:87089116', 'dungCho'].map((factKey) => ({ factKey })), [{ la: KET_DUOI }]).map((q) => q.factKey);
  check('7b. ô đã chọn nằm trọn trong nút hoặc trọn ngoài nút là đã đáp; dòng nằm trong ô thì chưa', daRo.join() === 'la_870891,la_870899', daRo);
} finally {
  llmTier.callLLMJson = gocCallLLMJson;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

console.log(`test-3080-giay-the-thao-hoi-lap: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
