// Vòng 1 khai "điều chưa rõ" (verify.unknowns) KHÔNG phải lý do bỏ vòng 2: vòng 2 mới là nơi AI đọc chú giải, dòng biểu thuế, sổ
// tay và tiền lệ. Từ 16/11 tới 22/12/2026 động cơ dừng ở vòng 1 để hỏi; đo 71 dòng thật thì tỉ lệ ra mã 8 số chỉ còn 36 phần trăm,
// bỏ nhánh đó lên 76 phần trăm (#3222). Tệp này giữ các điều đúng về mặt khách từng được kiểm trên nhánh đã gỡ.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of ['ZAI_WEB_FACTS', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'R1_MAX_TOKENS', 'GIR_MAX_TOKENS']) {
  delete process.env[k];
}
// OZV-1314: bài này không đo trần 85 s — ghim ngân sách cũ để timeoutMs không lệch kịch bản.
process.env.CLASSIFY_BUDGET_MS = '285000';

const llmTier = require('../lib/llm-tier');
let script = [];
let llmCalls = [];
llmTier.callLLMJson = async (system, user, opts = {}) => {
  llmCalls.push({ r1: String(system).startsWith('VÒNG 1'), step: opts.step, user: String(user).slice(0, 80) });
  const next = script.shift();
  if (next instanceof Error) throw next;
  return { json: typeof next === 'function' ? next(user, system) : JSON.parse(JSON.stringify(next)), provider: 'stub', model: 'stub' };
};
console.error = () => {};
console.warn = () => {};
const { classifyLoop, gates: gatesFn, chanChotDongHoiR1Bat } = require('../lib/engine-loop.js');

let pass = 0;
let fail = 0;
const check = (n, c, x = '') => {
  if (c) { pass += 1; console.log(`PASS ${n}`); }
  else { fail += 1; console.log(`FAIL ${n} ${String(x).slice(0, 500)}`); }
};

async function runCa(raw, r1, { env = {}, r2 } = {}) {
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  script = [r1, r2, r2, r2];
  llmCalls = [];
  let out;
  try { out = await classifyLoop(raw, { debug: true }); }
  finally { for (const k of Object.keys(env)) delete process.env[k]; }
  return { out, girCalls: llmCalls.filter((c) => !c.r1).length, gates: out.engine?.gates || [] };
}
const mo = (r) => JSON.stringify({ gir: r.girCalls, status: r.out.status, dec: r.out.dossier?.decision, top: r.out.results?.[0]?.hs, conf: r.out.results?.[0]?.confidence, q: (r.out.nextAction?.questions || []).map((q) => q.questionVi), gates: r.gates.filter((g) => g.round || g.note) });
const HOI = (hs, question, them = {}) => ({ decision: 'HOI', hs, confidence: 55, reason: 'thiếu dữ kiện', basis: [], conditions: [], alternatives: [], questions: [{ fact: question, question, whereToFind: 'catalogue' }], ...them });

// ── Có unknowns ⇒ vẫn gọi vòng 2; mã và câu hỏi lấy từ vòng 2 ──
const SMC = { tenHang: 'giác hút chân không smc zp-905-08eu' };
const R1_SMC = {
  product: {
    nameVi: 'giác hút chân không SMC', nameEn: 'SMC vacuum pad', purpose: 'hút chi tiết trong dây chuyền',
    mechanism: 'khí nén', material: 'cao su', evidence: {},
  },
  hypotheses: [{ chapter: '40', heading4: '4016', subheading6: '401699', why: 'phụ kiện cao su khác', confidence: 78 }],
  verify: {
    searchVi: ['giác hút SMC'], codes8: ['40169999', '40169390'],
    unknowns: ['chất liệu đế hút (NBR/silicon/…)', 'có phải linh kiện máy hoàn chỉnh không'],
  },
};
const smcHoi = await runCa(SMC, R1_SMC, { r2: HOI('401693', 'Đế hút bằng cao su lưu hoá hay silicon?') });
check('vòng 1 khai unknowns → vẫn gọi vòng 2, mã và câu hỏi của vòng 2 (401693), không phải giả thuyết vòng 1 (401699)',
  smcHoi.girCalls === 1 && smcHoi.out.engine?.rounds === 2 && (smcHoi.out.results?.[0]?.hs || '').startsWith('401693')
    && smcHoi.out.nextAction?.questions?.[0]?.questionVi === 'Đế hút bằng cao su lưu hoá hay silicon?', mo(smcHoi));
const smcChot = await runCa(SMC, R1_SMC, { r2: { ...HOI('40169999', ''), decision: 'CHOT', confidence: 80, questions: [], basis: [{ stream: 'SAN_PHAM', claim: 'cao su', evidence: 'giác hút' }] } });
check('CA NGƯỢC: vòng 2 chốt được → ra mã 8 số, không hỏi lại điều vòng 1 khai chưa rõ',
  smcChot.girCalls === 1 && smcChot.out.status !== 'NEED_FACTS' && smcChot.out.results?.[0]?.hs === '40169999', mo(smcChot));

const ZONYE = { tenHang: 'bộ lọc khí zonye ar2000 -02' };
const R1_ZONYE = {
  product: {
    nameVi: 'bộ lọc khí AR2000-02',
    nameEn: 'Air Filter Regulator / Pneumatic Filter',
    purpose: 'lọc khí nén, tách nước và tạp chất trong hệ thống khí nén',
    mechanism: 'không áp dụng',
    material: 'hợp kim nhôm, nhựa',
    form: 'hoàn chỉnh',
    brand: 'Zonye',
    model: 'AR2000-02',
    evidence: {},
  },
  hypotheses: [
    { chapter: '84', heading4: '8481', subheading6: '848190', why: 'phụ tùng van', confidence: 90 },
    { chapter: '84', heading4: '8414', subheading6: '841480', why: 'máy', confidence: 10 },
  ],
  verify: {
    searchVi: ['bộ lọc khí nén AR2000'],
    codes8: ['84819000', '84812011'],
    unknowns: ['Chất liệu vỏ chính', 'Có tích hợp van điều áp (regulator) hay chỉ lọc khí đơn thuần'],
  },
};
const CHOT_ZONYE = {
  decision: 'CHOT', hs: '84812011', confidence: 88,
  reason: 'AR = van điều áp khí nén truyền động — 8481.20.11',
  basis: [{ stream: 'SAN_PHAM', claim: 'điều áp khí nén', evidence: 'zonye ar2000' }],
  conditions: [], alternatives: [], questions: [],
};
const zonye = await runCa(ZONYE, R1_ZONYE, { env: { HS_SO_TAY: 'full' }, r2: CHOT_ZONYE });
check('OZV-1320 Zonye: vòng 2 chốt 84812011, không dừng NEED_FACTS ở giả thuyết 848190', zonye.girCalls === 1 && zonye.out.status !== 'NEED_FACTS' && zonye.out.results?.[0]?.hs === '84812011', mo(zonye));

// ── Cổng chốt chặn: không trả mã 4 số; nhóm chưa kiểm thì chưa trả; shop made-in-china khác nhóm thì phải giải trình ──
const BO_MACH = { tenHang: 'bo mạch điện tử chưa lắp ráp đầy đủ linh kiện' };
// G1: mã 4 số bị chặn ở cả CHỐT lẫn HOI (gates() không có ngoại lệ mới).
const gCtx = { source: BO_MACH.tenHang, productText: BO_MACH.tenHang, gathered: { headings: ['8534'] }, machinery: false, round: 2 };
for (const decision of ['CHOT', 'HOI']) {
  const g4 = gatesFn({ decision, hs: '8534', basis: [] }, gCtx);
  check(`OZV-1384 ${decision} hs 4 số → G1 vẫn chặn MA_KHONG_TON_TAI`, g4.blocks.some((b) => b.gate === 'MA_KHONG_TON_TAI'), JSON.stringify(g4.blocks));
}
const QUAT = { tenHang: 'quạt điều hòa hơi nước' };
const R1_QUAT = {
  product: { nameVi: 'quạt điều hòa hơi nước', purpose: 'làm mát', mechanism: 'bay hơi', material: '', evidence: {} },
  hypotheses: [{ chapter: '84', heading4: '8415', subheading6: '841510', why: 'điều hòa', confidence: 60 }],
  verify: { searchVi: ['quạt điều hòa'], notesChapters: [], codes8: [], unknowns: ['có máy nén và gas lạnh không'] },
};
const quat = await runCa(QUAT, R1_QUAT, { r2: { decision: 'CHOT', hs: '84796000', confidence: 80, reason: 'máy làm mát bay hơi', basis: [{ stream: 'SAN_PHAM', claim: 'bay hơi', evidence: 'quạt hơi nước' }], conditions: [], alternatives: [], questions: [] } });
check('OZV-1380 quạt hơi nước: nhóm 8415 bị từ điển loại → không trả 8415, ra 84796000', quat.girCalls === 1 && quat.out.results?.[0]?.hs === '84796000', mo(quat));
{
  const gMicCtx = { source: BO_MACH.tenHang, productText: BO_MACH.tenHang, gathered: { headings: ['8534'], mic: { consensus: { heading4: '8537', shops: 2 } } }, machinery: true, round: 2 };
  for (const ans of [{ decision: 'CHOT', hs: '85340020' }, { decision: 'HOI', hs: '853400' }]) {
    const gB = gatesFn({ confidence: 80, reason: 'mạch in', basis: [], conditions: [], alternatives: [], questions: [], ...ans }, gMicCtx);
    check(`OZV-1389 ${ans.decision} ${ans.hs}: 2 shop ghi nhóm 8537 chưa giải trình → chặn NHA_SAN_XUAT_KHAC_NHOM`, gB.blocks.some((b) => b.gate === 'NHA_SAN_XUAT_KHAC_NHOM'), JSON.stringify(gB.blocks.map((b) => b.gate)));
  }
}

// ── Van khí nén 5/2 (OZV-1707): 8481.20, không phải 8481.80; sổ tay đã tra và không nghi thì ghi đúng như vậy ──
{
  const { doGiongTenHang } = require('../lib/giong-ten-hang.js');
  const { precedentsData } = require('../lib/data.js');
  const VAN_52 = { tenHang: 'Van điện từ khí nén 5/2 thân nhôm, cổng ren 1/4 inch, dùng điều khiển xi lanh khí nén' };
  const R1_VAN_52 = {
    product: {
      nameVi: 'van điện từ khí nén 5/2',
      nameEn: '5/2 pneumatic solenoid valve',
      purpose: 'điều khiển xi lanh khí nén',
      mechanism: 'điện từ - khí nén',
      material: 'nhôm',
      form: 'hoàn chỉnh',
      evidence: {},
    },
    hypotheses: [
      { chapter: '84', heading4: '8481', subheading6: '848180', why: 'van điện từ thuộc thiết bị khác', confidence: 90 },
      { chapter: '84', heading4: '8412', subheading6: '841239', why: 'bộ truyền động khí nén', confidence: 10 },
    ],
    verify: {
      searchVi: ['van điện từ khí nén 5/2'],
      notesChapters: ['84'],
      codes8: ['84818099'],
      unknowns: [
        'Nguồn điện và điện áp cuộn dây',
        'Áp suất vận hành và lưu lượng',
        'Số cuộn dây: đơn hay kép',
      ],
    },
  };
  const caVan = await runCa(VAN_52, R1_VAN_52, { env: { HS_SO_TAY: 'full' }, r2: HOI('848120', 'Van dùng cho truyền động khí nén hay dầu thuỷ lực?') });
  check('van khí nén 5/2: đứng đầu là phân nhóm 848120', (caVan.out.results?.[0]?.hs || '').startsWith('848120'), mo(caVan));
  check('van khí nén 5/2: soTay.outcome DA_TRA_KHONG_NGHI (không còn NONE mập mờ)', caVan.out.soTay?.outcome === 'DA_TRA_KHONG_NGHI', JSON.stringify(caVan.out.soTay));
  const tb852 = (precedentsData['84812090'] || []).find((e) => /^852\b/.test(String(e.tbTchqNumber || '')));
  const g852 = tb852 ? doGiongTenHang({ tenHang: VAN_52.tenHang, moTa: VAN_52.tenHang }, tb852.productName) : null;
  check('TB 852/TB-TCHQ (84812090): doGiongTenHang khớp giong=true với van điện từ khí nén 5/2',
    Boolean(g852 && g852.giong === true && g852.khopDanhTu === true && g852.diem >= 0.6), JSON.stringify(g852));
}

// ── Tên hàng đã đủ để chốt dòng thì không hỏi nữa; linh kiện của món đó thì không được kéo theo (#3080, #2776) ──
{
  const r1 = (nameVi, hs6, unknowns) => ({
    product: { nameVi, purpose: 'gia dụng', mechanism: 'điện', material: 'kim loại và nhựa', form: 'hoàn chỉnh', evidence: {} },
    hypotheses: [{ chapter: hs6.slice(0, 2), heading4: hs6.slice(0, 4), subheading6: hs6, why: 'giả thuyết vòng 1', confidence: 90 }],
    verify: { searchVi: [nameVi], notesChapters: [], codes8: [], unknowns },
  });
  const NOI = { tenHang: 'nồi cơm điện dùng cho gia đình, 700W, 220V' };
  const noi = await runCa(NOI, r1('nồi cơm điện', '851680', ['Dùng cho thiết bị gia dụng?']), { env: { HS_SO_TAY: 'full' }, r2: HOI('851660', 'Loại nồi nào?') });
  check('#3080 nồi cơm điện: vòng 1 lệch 851680, vòng 2 về 851660 → chốt 85166010, không hỏi thêm', noi.out.results?.[0]?.hs === '85166010' && noi.out.status === 'REVIEW', mo(noi));
  for (const [ten, hs6] of [['mâm nhiệt dùng cho nồi cơm điện', '851690'], ['điện trở đốt nóng bằng điện dùng cho nồi cơm điện 700W', '851680'], ['nồi điện đa năng dùng cho gia đình, 700W, 220V', '851679']]) {
    const lk = await runCa({ tenHang: ten }, r1(ten, hs6, ['Hàng hoàn chỉnh hay linh kiện?']), { env: { HS_SO_TAY: 'full' }, r2: HOI(hs6, 'Hàng hoàn chỉnh hay linh kiện?') });
    check(`#3080 CA NGƯỢC "${ten}": giữ ${hs6} của vòng 2, không bị kéo sang nồi nấu cơm 85166010`, (lk.out.results?.[0]?.hs || '').startsWith(hs6), mo(lk));
  }
  const DEN = { tenHang: 'Đèn để bàn trang trí, vỏ silicone hình thú, nguồn sáng LED gắn liền, pin sạc tích hợp 5V, công suất 1W' };
  const den = await runCa(DEN, r1('đèn để bàn LED', '940542', ['Loại đèn']), { env: { HS_SO_TAY: 'full' }, r2: HOI('940521', 'Vỏ đèn bằng vật liệu gì?') });
  check('#2776 đèn để bàn LED: vòng 1 lệch 940542, vòng 2 về 940521 → kết quả ở 9405.21', (den.out.results?.[0]?.hs || '').startsWith('940521'), mo(den));
}

// ── #2694: HS_CHAN_CHOT_DONG_HOI_R1 — vòng 2 còn đang hỏi thì bước chốt dòng tất định không được tự nâng thành CHỐT 85 điểm ──
{
  const crypto = require('crypto');
  const xoaTruongThoiGian = (val) => {
    if (Array.isArray(val)) return val.map(xoaTruongThoiGian);
    if (val && typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        if (['ms', 'r1Ms', 'gatherMs', 'llmMs', 'llmTungVong', 'b1bMs', 'timWebMs', 'embedMs', 'doThiMs', 'timTruocMs'].includes(k)) continue;
        out[k] = xoaTruongThoiGian(v);
      }
      return out;
    }
    return val;
  };
  const bamDauRa = (obj) => crypto.createHash('sha256').update(JSON.stringify(xoaTruongThoiGian(obj))).digest('hex');

  delete process.env.HS_CHAN_CHOT_DONG_HOI_R1;
  check('#2694 công tắc HS_CHAN_CHOT_DONG_HOI_R1 mặc định TẮT', chanChotDongHoiR1Bat() === false);
  for (const v of ['off', '0', 'false', 'no', '']) {
    process.env.HS_CHAN_CHOT_DONG_HOI_R1 = v;
    check(`#2694 HS_CHAN_CHOT_DONG_HOI_R1="${v}" → TẮT`, chanChotDongHoiR1Bat() === false);
  }
  for (const v of ['on', '1', 'true', 'yes', 'ON']) {
    process.env.HS_CHAN_CHOT_DONG_HOI_R1 = v;
    check(`#2694 HS_CHAN_CHOT_DONG_HOI_R1="${v}" → BẬT`, chanChotDongHoiR1Bat() === true);
  }
  delete process.env.HS_CHAN_CHOT_DONG_HOI_R1;

  // 1. Ca lỗi thực địa #2694: Động cơ DC 24V 3,5W — Vòng 1 đoán nhầm 850131 + khai 3 unknowns.
  const MOTOR_35W = {
    tenHang: 'Động cơ kéo linh kiện của bộ cấp liệu, kt 5x5x2cm, động cơ 1 chiều DC 24V, công suất 3.5W',
  };
  const R1_MOTOR_35W = {
    product: {
      nameVi: 'Động cơ kéo linh kiện của bộ cấp liệu',
      nameEn: 'DC feeder motor',
      purpose: 'kéo linh kiện của bộ cấp liệu',
      mechanism: 'điện một chiều DC 24V',
      material: 'kim loại',
      form: 'hoàn chỉnh',
      keySpecs: ['kích thước 5x5x2cm', 'DC 24V', 'công suất 3.5W'],
      evidence: {},
    },
    hypotheses: [
      { chapter: '85', heading4: '8501', subheading6: '850131', why: 'động cơ điện một chiều công suất không quá 750 W', confidence: 55 },
    ],
    verify: {
      searchVi: ['động cơ điện một chiều 24V 3.5W'],
      notesChapters: ['85'],
      codes8: ['85013170', '85011022', '85011049'],
      unknowns: [
        'Có hộp số giảm tốc tích hợp hay không',
        'Loại DC có chổi than hay không chổi than, hay động cơ bước (stepper motor)',
        'Công suất 3,5W là công suất đầu ra cơ học hay định mức điện',
      ],
    },
  };
  const R2_MOTOR_35W_850110 = {
    decision: 'HOI',
    hs: '850110',
    confidence: 55,
    reason: 'Động cơ điện công suất 3,5 W (không quá 37,5 W) thuộc phân nhóm 8501.10; cần xác định động cơ bước (8501.10.22) hay động cơ một chiều loại khác (8501.10.49).',
    gir: 'GIR 1, GIR 6',
    basis: [{ stream: 'CHU_GIAI', claim: '8501.10: Động cơ có công suất không quá 37,5 W', evidence: 'công suất 3.5W' }],
    conditions: [{ fact: 'Động cơ bước hay động cơ DC thường', status: 'UNKNOWN', evidence: '' }],
    alternatives: [
      { hs: '85011022', whyNot: 'Động cơ bước công suất không quá 5 W — chờ xác nhận kiểu động cơ' },
      { hs: '85011049', whyNot: 'Động cơ một chiều loại khác công suất không quá 37,5 W — chờ xác nhận kiểu động cơ' },
    ],
    questions: [{
      fact: 'Kiểu động cơ điện',
      question: 'Động cơ là động cơ bước (stepper motor — 8501.10.22) hay động cơ một chiều loại khác (8501.10.49)?',
      whereToFind: 'Tem nhãn động cơ / tài liệu kỹ thuật của bộ cấp liệu',
    }],
  };

  const motorOffUnset = await runCa(MOTOR_35W, R1_MOTOR_35W, { r2: R2_MOTOR_35W_850110 });
  const motorOffExplicit = await runCa(MOTOR_35W, R1_MOTOR_35W, { env: { HS_CHAN_CHOT_DONG_HOI_R1: 'off' }, r2: R2_MOTOR_35W_850110 });
  check('#2694 cờ TẮT (unset vs off): sha256 đầu ra trùng khớp từng byte', bamDauRa(motorOffUnset.out) === bamDauRa(motorOffExplicit.out), mo(motorOffUnset));
  const motorOn = await runCa(MOTOR_35W, R1_MOTOR_35W, { env: { HS_CHAN_CHOT_DONG_HOI_R1: 'on' }, r2: R2_MOTOR_35W_850110 });
  check('#2694 cờ BẬT (motor 3,5W): 850110 → NEED_FACTS, decision=HOI, confidence <= 60, KHÔNG ra 85013170 điểm 85',
    motorOn.out.status === 'NEED_FACTS' && motorOn.out.dossier?.decision === 'HOI' && motorOn.out.results?.[0]?.hs === '850110'
      && (motorOn.out.results?.[0]?.confidence ?? 100) <= 60
      && (motorOn.out.nextAction?.questions || []).some((q) => /8501\.10\.22|động cơ bước/i.test(q.questionVi || '')), mo(motorOn));

  // Dòng chốt được chỉ là dòng vét "85013170 Động cơ khác" (khớp tên loại chung) trong khi còn điều chưa rõ.
  const MOTOR_100W = { tenHang: 'Động cơ một chiều DC 24V, công suất 100W' };
  const R1_MOTOR_100W = {
    product: { nameVi: 'Động cơ một chiều DC 24V', purpose: '', mechanism: 'DC 24V', material: 'kim loại', form: 'hoàn chỉnh', evidence: {} },
    hypotheses: [{ chapter: '85', heading4: '8501', subheading6: '850131', why: 'động cơ DC trên 37,5W không quá 750W', confidence: 58 }],
    verify: {
      searchVi: ['động cơ một chiều 100W'],
      notesChapters: ['85'],
      codes8: ['85013130', '85013160', '85013170'],
      unknowns: ['Dùng cho máy điều hòa/tủ lạnh/máy giặt (84.15, 84.18, 84.50, 85.09, 85.16), dùng cho xe Chương 87 hay công dụng công nghiệp khác?'],
    },
  };
  const motor100On = await runCa(MOTOR_100W, R1_MOTOR_100W, { env: { HS_CHAN_CHOT_DONG_HOI_R1: 'on' }, r2: HOI('850131', 'Dùng cho máy điều hoà, xe Chương 87 hay công nghiệp?') });
  check('#2694 cờ BẬT (850131 + còn điều chưa rõ, chotDong8 rơi dòng vét 85013170): giữ decision=HOI, NEED_FACTS, confidence <= 60',
    motor100On.gates.some((g) => g.note === 'chan-chot-dong-hoi-r1' && g.chotDongUngVien === '85013170')
      && motor100On.out.status === 'NEED_FACTS' && motor100On.out.dossier?.decision === 'HOI' && motor100On.out.results?.[0]?.hs === '850131'
      && (motor100On.out.results?.[0]?.confidence ?? 100) <= 60 && (motor100On.out.nextAction?.questions || []).length >= 1, mo(motor100On));

  // Vòng 2 trả HOI kèm câu hỏi nhưng chotDong8 chỉ rơi vào LOAI_KHAC (72122090 Loại khác):
  //    cờ BẬT không tự đôn HOI → CHOT 85 điểm khi còn câu hỏi.
  const THEP_MA_KEM = {
    tenHang: 'Thép không hợp kim cán phẳng mạ kẽm bằng phương pháp điện phân, dạng cuộn, chiều rộng 500 mm, chiều dày 2,0 mm, hàm lượng carbon 0,04\u0025',
  };
  const R1_THEP_MA_KEM = {
    product: { nameVi: 'Thép không hợp kim cán phẳng mạ kẽm điện phân', purpose: '', mechanism: '', material: 'thép không hợp kim', evidence: {} },
    hypotheses: [{ chapter: '72', heading4: '7212', subheading6: '721220', why: 'mạ kẽm điện phân khổ <600mm', confidence: 55 }],
    verify: { searchVi: ['thép mạ kẽm điện phân'], notesChapters: ['72'], codes8: ['72122090'], unknowns: [] },
  };
  const R2_THEP_HOI = {
    decision: 'HOI',
    hs: '721220',
    confidence: 52,
    reason: 'Cần xác nhận thành phần nguyên tố hợp kim khác trên Mill Test (nhóm 72.12 hay thép hợp kim nhóm 72.26).',
    gir: null,
    basis: [],
    conditions: [],
    alternatives: [],
    questions: [{ fact: 'Thành phần hợp kim', question: 'Hàm lượng Cr, Mo, B trên chứng chỉ Mill Test có vượt ngưỡng thép hợp kim Chú giải 1(f) Chương 72 không?', whereToFind: 'Mill Test Certificate' }],
  };
  const thepHoiOn = await runCa(THEP_MA_KEM, R1_THEP_MA_KEM, { env: { HS_CHAN_CHOT_DONG_HOI_R1: 'on' }, r2: R2_THEP_HOI });
  check('#2694 cờ BẬT (R2 HOI + còn câu hỏi + chotDong8 chỉ rơi LOAI_KHAC 72122090): giữ NEED_FACTS, decision=HOI, confidence <= 60',
    thepHoiOn.girCalls === 1
      && thepHoiOn.gates.some((g) => g.note === 'chan-chot-dong-hoi-r1' && g.ketQua === 'LOAI_KHAC' && g.chotDongUngVien === '72122090')
      && thepHoiOn.out.status === 'NEED_FACTS'
      && thepHoiOn.out.dossier?.decision === 'HOI'
      && (thepHoiOn.out.results?.[0]?.confidence ?? 100) <= 60,
    JSON.stringify({ status: thepHoiOn.out.status, dec: thepHoiOn.out.dossier?.decision, top: thepHoiOn.out.results?.[0], gates: thepHoiOn.gates }));

  // Ca ngược dương tính (cùng mặt hàng, đổi duy nhất chiều dày 2,0 mm -> 0,8 mm <= 1,5 mm;
  //    unknowns rỗng, dừng HOI ở 6 số 721220 CHỈ vì thiếu ngưỡng dòng 8 số
  //    mà chotDong8 đọc được đúng ngưỡng số dương tính chieuDay <= 1,5 mm & carbon < 0,6 -> 72122020): vẫn chốt dòng bình thường!
  const THEP_MA_KEM_MONG = {
    tenHang: 'Thép không hợp kim cán phẳng mạ kẽm bằng phương pháp điện phân, dạng cuộn, chiều rộng 500 mm, chiều dày 0,8 mm, hàm lượng carbon 0,04\u0025',
  };
  const R1_THEP_MONG = {
    product: { nameVi: 'Thép không hợp kim cán phẳng mạ kẽm điện phân', purpose: '', mechanism: '', material: 'thép không hợp kim', evidence: {} },
    hypotheses: [{ chapter: '72', heading4: '7212', subheading6: '721220', why: 'mạ kẽm điện phân khổ <600mm', confidence: 82 }],
    verify: { searchVi: ['thép mạ kẽm điện phân'], notesChapters: ['72'], codes8: ['72122020', '72122090'], unknowns: [] },
  };
  const R2_THEP_HOI_NGUONG = {
    decision: 'HOI',
    hs: '721220',
    confidence: 60,
    reason: 'Thuộc 7212.20; cần đối chiếu ngưỡng chiều dày 1,5 mm và hàm lượng carbon 0,6 để chọn dòng 8 số.',
    gir: 'GIR 1, GIR 6',
    basis: [{ stream: 'SAN_PHAM', claim: 'thép mạ kẽm điện phân 0,8 mm', evidence: 'chiều dày 0,8 mm, hàm lượng carbon 0,04\u0025' }],
    conditions: [],
    alternatives: [],
    questions: [{ fact: 'Chiều dày', question: 'Chiều dày không quá 1,5 mm hay trên 1,5 mm?', whereToFind: 'Mill Test Certificate' }],
  };
  const thepPosOn = await runCa(THEP_MA_KEM_MONG, R1_THEP_MONG, { env: { HS_CHAN_CHOT_DONG_HOI_R1: 'on' }, r2: R2_THEP_HOI_NGUONG });
  check('#2694 ca ngược dương tính (đổi 2,0 mm -> 0,8 mm trên 721220, R2 HOI 6 số, unknowns rỗng, chotDong8 đọc ngưỡng số dương tính -> 72122020): REVIEW 72122020 (CAN_XAC_NHAN / DE_XUAT / decisionLlmGoc=CHOT) điểm >= 85',
    thepPosOn.girCalls === 1
      && thepPosOn.out.status === 'REVIEW'
      && thepPosOn.out.trangThaiPhanLoai === 'CAN_XAC_NHAN'
      && thepPosOn.out.dossier?.decision === 'DE_XUAT'
      && thepPosOn.out.dossier?.decisionLlmGoc === 'CHOT'
      && thepPosOn.out.results?.[0]?.hs === '72122020'
      && (thepPosOn.out.results?.[0]?.confidence ?? 0) >= 85,
    JSON.stringify({ status: thepPosOn.out.status, tt: thepPosOn.out.trangThaiPhanLoai, dec: thepPosOn.out.dossier?.decision, top: thepPosOn.out.results?.[0] }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
