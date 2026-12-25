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
    [...BINH, ['bình hoa để bàn', 'bình hoa'], '691310', { 'gạt tàn': 2 }],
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
  } else {
    check('5. lib/doc-tra-loi-bo-sung.js tồn tại', false, 'chưa có module');
  }
} finally {
  llmTier.callLLMJson = gocCallLLMJson;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

console.log(`test-3080-giay-the-thao-hoi-lap: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
