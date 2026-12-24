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

  // ── 4b. Qua api/classify thật: giữ phân nhóm lượt trước dù AI trả 6 hay 8 số; khách kể điều khác thì theo AI (#2957) ──
  const aiGia = (ten, ma, them = {}) => { kịchBanLlm = (_sys, _user, opts) => ({ provider: 'fake', model: 'fake', json: opts?.step === 'understand'
    ? { product: { nameVi: ten, nameEn: 'goods', purpose: '', material: '' }, hypotheses: [{ heading4: ma.slice(0, 4), subheading6: ma.slice(0, 6), confidence: 90, reasons: [ten] }] }
    : { decision: 'CHOT', hs: ma, confidence: 90, reason: `${ten} thuộc ${ma}`, basis: [{ stream: 'SAN_PHAM', claim: ten, evidence: ten }], conditions: [], questions: [], alternatives: [], ...them } }); };
  const HOI = { decision: 'HOI', confidence: 68, questions: [{ fact: 'loại', question: 'Hàng thuộc loại nào?' }] };
  const hoiThoai = async (goc, tra, luotDau, cuoi) => { // mọi lượt trước AI còn hỏi ở `luotDau`; lượt cuối AI trả `cuoi`
    docTraLoiMod?._xoaBoNhoChoTest?.(); let ten = goc; aiGia(goc, luotDau, HOI);
    for (const t of tra) { await goiClassify(ten); ten = `${ten} | Bổ sung: ${t}`; }
    aiGia(goc, ...cuoi); return (await goiClassify(ten)).body;
  };
  const CHAC = 'Chạc chia 3 khí nén, chất liệu sắt, đã ren, đường kính trong 13mm, ren 1/4 inch, áp suất 0.8MPa';
  for (const [ten, them] of [['hỏi, 6 số', HOI], ['hỏi, 8 số tạm', HOI], ['đề xuất 8 số', { decision: 'DE_XUAT' }], ['chốt 8 số', {}]]) {
    const sau = ten.includes('6 số');
    const g = await hoiThoai(t1Text, ['Giày dành cho nam, không phải giày đấu vật', 'Không'], '640411', [sau ? '640419' : '64041990', them]);
    check(`4b. #3080, khách đáp "Không" cho câu về dòng, AI trôi (${ten}) -> 64041190`, g?.results?.[0]?.hs === '64041190', { status: g?.status, hs: g?.results?.map((x) => x.hs) });
    const c = await hoiThoai(CHAC, ['thép carbon tiện không đúc'], '730719', [sau ? '730799' : '73079910', them]);
    check(`4b. #2957, khách kể "không đúc", AI sửa đúng (${ten}) -> 73079910`, c?.results?.[0]?.hs === '73079910', { status: c?.status, hs: c?.results?.map((x) => x.hs) });
  }

  // ── 4c. Lựa chọn gửi qua facts[] chỉ có hiệu lực cho đúng tên hàng đã được hỏi ──
  {
    const traFacts = async (goc, luot1, chon, ten, cuoi) => {
      docTraLoiMod?._xoaBoNhoChoTest?.(); aiGia(goc, ...luot1); const cau = ((await goiClassify(goc)).body?.nextAction?.questions || []).find((q) => /^(?:phanNhom6|chonDong8):/.test(q.factKey || ''));
      const facts = [{ key: cau?.factKey, valueVi: cau?.options?.find((o) => chon.test(o)) }]; aiGia(ten, ...cuoi); const kq = (await goiClassify(ten, { extraBody: { facts } })).body;
      return { hs: kq?.results?.[0]?.hs, tinCay: kq?.results?.[0]?.confidence, bao: kq?.review?.needed, lyDo: JSON.stringify(kq?.review?.reasons || []), facts };
    };
    const LOP = ['401110', { ...HOI, alternatives: [{ hs: '401140', whyNot: 'chưa rõ loại xe' }] }];
    const cung = await traFacts('Lốp cao su mới', LOP, /ô tô con/, 'Lốp cao su mới', ['40114000']);
    check('4c. cùng tên hàng, khách chọn "ô tô con", AI đọc nhầm -> 40111000', cung.hs === '40111000' && cung.bao === true && cung.tinCay <= 60, cung);
    const khac = await traFacts('Lốp cao su mới', LOP, /ô tô con/, 'Lốp xe máy Honda 90/90-17', ['40114000']);
    check('4c. tên hàng đã đổi, facts[] cũ còn đó -> giữ 40114000, báo người', khac.hs === '40114000' && khac.bao === true && /không nhớ đã hỏi/.test(khac.lyDo), khac);
    const conLai = await traFacts('Dây thun TPU', ['392620', HOI], /^Loại khác/, 'Dây thun TPU', ['39262010']);
    check('4c. bấm "Loại khác" qua facts[], AI vẫn ra dòng có tên -> 39262090', conLai.hs === '39262090' && conLai.bao === true, conLai);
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
