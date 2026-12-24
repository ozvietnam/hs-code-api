#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * #3144 + #3151 S5 — Một bảng quy đổi trạng thái + rủi ro duy nhất, khóa GIR LLM_ASSERTED low,
 * đưa cặp mã dễ nhầm (kể cả verified=false theo ADR-0017) ra confusionWarning + antiPatternWarnings,
 * bắt ứng viên có TB-TCHQ bị loại bằng câu khẳng định chung, giữ confidence=null, khử trùng TB-TCHQ.
 *
 * Dữ liệu tổng hợp + stub LLM, không mạng, 0 byte 0x25.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
console.error = () => {};
console.warn = () => {};

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}: ${JSON.stringify(detail)}`);
  }
}

const {
  quyDoiTrangThaiPhanLoai,
  kiemBatBienTrangThai,
  laGirChiLlmThap,
  dongGoiTrangThai,
} = require('../lib/bang-trang-thai-phan-loai.js');
const { mapClassifyPayloadGon } = require('../lib/tax-mapper.js');
const llmTier = require('../lib/llm-tier.js');

// ── 1. Unit tests bảng quy đổi duy nhất ──────────────────────────────────────────────────────────────
{
  const rev = quyDoiTrangThaiPhanLoai({
    status: 'REVIEW',
    rawDecision: 'CHOT',
    top: { hs: '87091100', confidence: 92, conditions: [] },
    girRulesApplied: [{ rule: '1', basis: 'LLM_ASSERTED', confidence: 'low' }],
  });
  check('1a. REVIEW không bao giờ trả decision CHOT hay ruiRo THAP (lưu decisionLlmGoc=CHOT)',
    rev.trangThaiPhanLoai === 'CAN_XAC_NHAN'
    && rev.decision === 'DE_XUAT'
    && rev.decisionLlmGoc === 'CHOT'
    && rev.ruiRoChon === 'VUA', rev);

  const tableWithUnknown = quyDoiTrangThaiPhanLoai({
    status: 'RESOLVED_BY_TABLE',
    rawDecision: 'CHOT',
    top: { hs: '73089099', confidence: 95, conditions: [{ fact: 'dùng trong kết cấu', status: 'UNKNOWN' }] },
    girRulesApplied: [{ rule: '1', basis: 'RULE_TABLE', confidence: 'high' }],
  });
  check('1b. #3151 S5: RESOLVED_BY_TABLE nhưng còn condition UNKNOWN -> ruiRoChon VUA (không THAP)',
    tableWithUnknown.trangThaiPhanLoai === 'DA_CHOT'
    && tableWithUnknown.decision === 'CHOT'
    && tableWithUnknown.ruiRoChon === 'VUA', tableWithUnknown);

  const tableClean = quyDoiTrangThaiPhanLoai({
    status: 'RESOLVED_BY_TABLE',
    rawDecision: 'CHOT',
    top: { hs: '85366992', confidence: 90, conditions: [{ fact: 'công suất 10A', status: 'MET' }] },
    girRulesApplied: [{ rule: '1', basis: 'RULE_TABLE', confidence: 'high' }],
    antiPatternWarnings: [],
  });
  check('1c. Ca dương tính: RESOLVED_BY_TABLE đủ MET + RULE_TABLE + 0 cảnh báo -> DA_CHOT + THAP',
    tableClean.trangThaiPhanLoai === 'DA_CHOT'
    && tableClean.decision === 'CHOT'
    && tableClean.ruiRoChon === 'THAP', tableClean);

  // 1g (#3233 S6): hai ca cùng REVIEW / CAN_XAC_NHAN phải phân biệt được: giày đủ dữ kiện, bép hàn còn điều chưa rõ.
  const giay = quyDoiTrangThaiPhanLoai({ status: 'REVIEW', top: { hs: '64041190', confidence: 90 }, missing: [] });
  const bep = quyDoiTrangThaiPhanLoai({ status: 'REVIEW', top: { hs: '85159029', confidence: 70 }, missing: ['Cần xác nhận: dùng cho máy hàn MIG hay TIG'] });
  const goi = (qd, st) => dongGoiTrangThai({ status: st, nextAction: { type: 'USER_CONFIRM', optionsHs: ['x'] } }, qd);
  check('1g. REVIEW đủ dữ kiện → nextAction.duDuKien true; còn thiếu → false; trạng thái cũ giữ nguyên',
    goi(giay, 'REVIEW').nextAction.duDuKien === true && goi(bep, 'REVIEW').nextAction.duDuKien === false
    && giay.trangThaiPhanLoai === 'CAN_XAC_NHAN' && bep.trangThaiPhanLoai === 'CAN_XAC_NHAN'
    && goi(giay, 'REVIEW').nextAction.optionsHs.length === 1, { giay, bep });
  const quy = (them) => quyDoiTrangThaiPhanLoai({ status: 'REVIEW', top: { hs: '64041190', confidence: 90 }, missing: [], ...them }).duDuKien;
  check('1g2. "Đủ" phải chặt: missing rỗng nhưng còn cờ xem lại hoặc điều kiện chưa MET → false; mọi điều kiện MET → true',
    quy({ review: { needed: true, reasons: ['Sổ tay chú giải: chưa giải trình được'] } }) === false
    && quy({ review: { needed: true, reasons: ['cần thuộc tính phân biệt để chốt dòng'] } }) === false
    && quy({ top: { hs: '82019000', conditions: [{ fact: 'Hàng không phải kéo cắt cành', status: 'UNKNOWN' }] } }) === false
    && quy({ top: { hs: '64041190', conditions: [{ fact: 'mũ bằng vải dệt', status: 'MET' }] } }) === true);
  check('1g3. Chuyên viên xem, lượt thiếu AI, động cơ hỏng: không gắn duDuKien',
    [{ nextAction: { type: 'HUMAN_REVIEW' } }, { degraded: true }, { engineError: true }].every((t) => quy(t) === undefined));
  check('1g4. Bảng đã chốt mà chuyển chuyên viên: cũng không gắn duDuKien',
    !('duDuKien' in quyDoiTrangThaiPhanLoai({ status: 'RESOLVED_BY_TABLE', top: { hs: '64041190', confidence: 90 }, nextAction: { type: 'HUMAN_REVIEW' } })));
  {
    // Cờ xem lại bật SAU khi trạng thái đã đóng gói (cửa đối chiếu ra mã khác, mã nhà cung cấp khác nhóm, tự soát): phải kéo ô "đủ" xuống theo.
    const { mergeSecondOpinion } = require('../lib/classify.js');
    const goc = (hs) => ({ status: 'REVIEW', results: [{ hs, hsLevel: 8, confidence: 90, reason: 'x', source: 'classify' }], missing: [], review: { needed: false, reasons: [] }, nextAction: { type: 'USER_CONFIRM', optionsHs: [hs], duDuKien: true } });
    const hai = (hs) => ({ suggestions: [{ hs, hsCode: hs, confidence: 75, reason: 'y' }] });
    for (const [a, b, ten] of [['22021030', '21069090', 'khác nhóm'], ['22021090', '22021030', 'cùng nhóm']]) {
      const g = goc(a);
      const r = mergeSecondOpinion(g, hai(b), 'nước ngọt');
      check(`1g5. Cửa đối chiếu ra mã ${ten}: đã xem lại thì không báo đủ`, r.review?.needed === true && r.nextAction.duDuKien === false && g.nextAction.duDuKien === true, { review: r.review, nextAction: r.nextAction });
    }
    const { batCoXemLai } = require('../lib/bang-trang-thai-phan-loai.js');
    const r = batCoXemLai({ ...goc('22021030'), review: { needed: false, reasons: ['lý do trước'] } }, ['lý do sau']);
    check('1g6. Bật cờ xem lại giữ lý do cũ, không bịa ô "đủ" khi chưa có', r.review.reasons.join('|') === 'lý do trước|lý do sau' && r.nextAction.duDuKien === false && !('duDuKien' in batCoXemLai({ nextAction: { type: 'ASK_USER' } }, ['x']).nextAction), r);
    const { locCauHoi } = require('../lib/facts-khach.js');
    const loc = (review) => locCauHoi({ ...goc('22021030'), review, missing: [{ key: 'coGa', questionVi: 'Có ga không?' }], nextAction: { type: 'USER_CONFIRM', duDuKien: false } }, { facts: [{ key: 'coGa', labelVi: 'Có ga', valueVi: 'có' }] });
    check('1g7. Khách đã trả lời hết câu còn thiếu: tính lại thành đủ; còn cờ xem lại thì vẫn chưa đủ',
      loc({ needed: false, reasons: [] }).missing.length === 0 && loc({ needed: false, reasons: [] }).nextAction.duDuKien === true && loc({ needed: true, reasons: ['x'] }).nextAction.duDuKien === false, loc({ needed: false, reasons: [] }));
  }
  {
    // #3233: khách đã trả lời "không" cho điều kiện loại trừ (UNMET kèm câu trích) là ĐÃ BIẾT, khác với chưa biết (L6).
    const top = (status) => ({ hs: '64041190', confidence: 90, conditions: [{ fact: 'mũ bằng vải dệt', status: 'MET' }, { fact: 'có gắn đinh ở đế', status }] });
    const biet = quyDoiTrangThaiPhanLoai({ status: 'REVIEW', top: top('UNMET'), missing: [] });
    const chua = quyDoiTrangThaiPhanLoai({ status: 'REVIEW', top: top('UNKNOWN'), missing: [] });
    check('1g8. Đã trả lời "không" → đủ dữ kiện, không báo còn điều kiện chưa rõ; chưa trả lời → chưa đủ',
      biet.duDuKien === true && !/Còn điều kiện/.test(biet.lyDoKhongThapVi) && chua.duDuKien === false && /Còn điều kiện/.test(chua.lyDoKhongThapVi), { biet, chua });
    const bang = quyDoiTrangThaiPhanLoai({ status: 'RESOLVED_BY_TABLE', top: top('UNMET'), girRulesApplied: [{ rule: '1', basis: 'RULE_TABLE' }] });
    check('1g9. Rủi ro THẤP vẫn đòi mọi điều kiện MET', bang.ruiRoChon === 'VUA' && /không thoả/.test(bang.lyDoKhongThapVi), bang);
  }
  check('1h. Ca đang HỎI, chuyên gia, không ra mã: không gắn duDuKien',
    ['NEED_FACTS', 'NEEDS_EXPERT', 'NO_CANDIDATES'].every((s) => !('duDuKien' in goi(quyDoiTrangThaiPhanLoai({ status: s }), s).nextAction)));
  const gonRa = mapClassifyPayloadGon({ ...goi(giay, 'REVIEW'), results: [], missing: ['Cần xác nhận: x'] });
  check('1i. Bản gọn mang đủ trangThaiPhanLoai và nextAction.duDuKien',
    gonRa.trangThaiPhanLoai === 'CAN_XAC_NHAN' && gonRa.nextAction.duDuKien === true && gonRa.missing.length === 1, gonRa);

  const nf = quyDoiTrangThaiPhanLoai({ status: 'NEED_FACTS', rawDecision: 'CHOT' });
  const ne = quyDoiTrangThaiPhanLoai({ status: 'NEEDS_EXPERT', nextAction: { type: 'HUMAN_REVIEW' }, top: { hs: '85042199' } });
  const nc = quyDoiTrangThaiPhanLoai({ status: 'NO_CANDIDATES' });
  check('1d. Bảng quy đổi phủ đủ NEED_FACTS, NEEDS_EXPERT, NO_CANDIDATES và khóa bất biến',
    nf.trangThaiPhanLoai === 'CAN_DU_KIEN' && nf.decision === 'HOI'
    && ne.trangThaiPhanLoai === 'CAN_CHUYEN_GIA' && ne.reviewNeeded === true
    && nc.trangThaiPhanLoai === 'KHONG_RA_MA' && nc.decision === '',
    { nf, ne, nc });

  check('1e. kiemBatBienTrangThai phát hiện mâu thuẫn CHOT + CAN_XAC_NHAN hoặc THAP trên LLM_ASSERTED',
    kiemBatBienTrangThai({
      status: 'REVIEW',
      trangThaiPhanLoai: 'CAN_XAC_NHAN',
      girRulesApplied: [{ rule: '1', basis: 'LLM_ASSERTED', confidence: 'low' }],
      dossier: { decision: 'CHOT', declarationOptions: [{ ruiRo: 'THAP' }] },
    }).dat === false
    && laGirChiLlmThap([{ rule: '1', basis: 'LLM_ASSERTED', confidence: 'low' }]) === true
    && laGirChiLlmThap([{ rule: '1', basis: 'DETERMINISTIC', confidence: 'high' }]) === false,
    true);
}

// ── 2. Ca AGV (#3144 mục 1-4) + khử trùng TB-TCHQ (#3151 S5) qua classifyLoop ──────────────────────
{
  let turn = 0;
  const R1_AGV = {
    product: { nameVi: 'Xe tự hành AGV', nameEn: 'Automated guided vehicle AGV', purpose: 'vận chuyển hàng trong nhà xưởng', mechanism: 'chạy pin, điều khiển tự động', material: 'thép', form: 'hoàn chỉnh' },
    hypotheses: [{ chapter: '87', heading4: '8709', subheading6: '870911', why: 'xe công xưởng chạy điện', confidence: 90 }],
    verify: { searchVi: ['xe tự hành AGV'], codes8: ['87091100', '84287000'], micQuery: null, unknowns: [] },
  };
  const R2_AGV = {
    decision: 'CHOT',
    hs: '87091100',
    confidence: 92,
    reason: 'Xe tự hành vận chuyển hàng trong nhà xưởng thuộc nhóm 8709.',
    gir: 'GIR 1; GIR 3(a); GIR 6',
    basis: [{ stream: 'SAN_PHAM', claim: 'chạy điện', evidence: 'dùng pin' }],
    conditions: [],
    alternatives: [{ hs: '84287000', whyNot: 'xe tự hành vận chuyển hàng trong phạm vi hẹp được mô tả trực tiếp trong phạm vi nhóm 8709' }],
    questions: [],
  };
  llmTier.callLLMJson = async () => {
    turn += 1;
    return { json: turn === 1 ? R1_AGV : R2_AGV, provider: 'stub', model: 'stub' };
  };

  const { classifyLoop } = require('../lib/engine-loop.js');
  const out = await classifyLoop({
    tenHang: 'Xe tự hành AGV, dùng pin, dạng thùng, dùng trong nhà xưởng, không có cơ cấu nâng hàng, không có buồng lái và chỗ ngồi, tốc độ tối đa 2.4 km/h',
    hieu: 'Chuangxinsheng',
    model: 'CXS-35kg',
  }, { mic: false, crossCheck: false, timeoutMs: 10000 });

  const opt0 = out.dossier?.declarationOptions?.[0];
  const alt8428 = (out.results || []).find((x) => x.hs === '84287000');

  check('2a. AGV đồng bộ CAN_XAC_NHAN + DE_XUAT (không còn CHOT đi cùng CAN_XAC_NHAN/REVIEW)',
    out.status === 'REVIEW'
    && out.trangThaiPhanLoai === 'CAN_XAC_NHAN'
    && out.nextAction?.type === 'USER_CONFIRM'
    && out.dossier?.decision === 'DE_XUAT'
    && out.dossier?.decisionLlmGoc === 'CHOT'
    && kiemBatBienTrangThai(out).dat === true,
    { status: out.status, tt: out.trangThaiPhanLoai, dec: out.dossier?.decision });

  check('2b. AGV GIR LLM_ASSERTED low -> không ruiRo THAP và canCuVi không tự nhận GIR 3(a)',
    opt0 && opt0.ruiRo !== 'THAP'
    && !/GIR 3\(a\)/.test(opt0.canCuVi || ''),
    { ruiRo: opt0?.ruiRo, ruiRoVi: opt0?.ruiRoVi, canCuVi: opt0?.canCuVi });

  check('2c. AGV (MT-013 verified:false) không im lặng (ADR-0017): hiện trong confusionWarning + antiPatternWarnings, KHÔNG bật review',
    out.review?.needed === false
    && out.confusionWarning?.advisoryOnly === true
    && out.confusionWarning?.verified === false
    && /MT-013/.test(out.confusionWarning?.noteVi || '')
    && (out.confusionWarning?.pairsAdvisory || []).some((p) => p.id === 'MT-013')
    && (out.antiPatternWarnings || []).some((w) => w.id === 'confusion-pair-MT-013' && /chưa duyệt/i.test(w.description)),
    { review: out.review, confusionWarning: out.confusionWarning, anti: out.antiPatternWarnings });

  check('2d. Ứng viên 84287000 giữ confidence=null (không thành 0), tbTchq hiển thị khử trùng <= 1 mục (tbTchqTotal=2) và bị gắn cờ thiếu đối chiếu',
    alt8428
    && alt8428.confidence === null
    && (alt8428.tbTchq || []).length <= 1
    && alt8428.tbTchqTotal === 2
    && alt8428.chuaDoiChieuTienLe === true
    && /Chưa đối chiếu tiền lệ TB-TCHQ/.test(alt8428.reason || '')
    && (out.antiPatternWarnings || []).some((w) => w.id === 'alt-precedent-uncontrasted-84287000'),
    alt8428);

  // Ca ngược: ứng viên có TB-TCHQ được phân biệt ĐÍCH DANH bằng số thông báo và dữ kiện hàng -> không gắn cờ thiếu đối chiếu
  turn = 0;
  const R2_CONTRASTED = {
    ...R2_AGV,
    alternatives: [{ hs: '84287000', whyNot: '1538/TB-TCHQ nâng pallet có càng nâng, khác hàng này là xe dạng thùng không cơ cấu nâng.' }],
  };
  llmTier.callLLMJson = async () => {
    turn += 1;
    return { json: turn === 1 ? R1_AGV : R2_CONTRASTED, provider: 'stub', model: 'stub' };
  };
  const outContrasted = await classifyLoop({
    tenHang: 'Xe tự hành AGV, dùng pin, dạng thùng, dùng trong nhà xưởng, không có cơ cấu nâng hàng',
  }, { mic: false, crossCheck: false, timeoutMs: 10000 });
  const altOk = (outContrasted.results || []).find((x) => x.hs === '84287000');
  check('2e. Ca ngược: loại 84287000 đã dẫn đích danh 1538/TB-TCHQ + dữ kiện hàng -> không gắn chuaDoiChieuTienLe',
    altOk && altOk.chuaDoiChieuTienLe !== true && !(outContrasted.antiPatternWarnings || []).some((w) => w.id === 'alt-precedent-uncontrasted-84287000'),
    altOk);
}

// ── 3. Đường classify primary + validateClassifyResults giữ confidence null & khử trùng TB-TCHQ ──────
{
  const { validateClassifyResults, ganTbTchqChoResults } = require('../lib/classify.js');
  const validated = validateClassifyResults([
    { hs: '87091100', confidence: 92, reason: 'chọn' },
    { hs: '84287000', confidence: null, reason: 'loại' },
  ], ['8709', '8428']);
  check('3a. validateClassifyResults giữ confidence=null cho ứng viên thay thế (không ép về 0)',
    validated.results[0].confidence === 92 && validated.results[1].confidence === null,
    validated.results);

  const rsTb = [{ hs: '84287000', confidence: null, reason: 'kiểm' }];
  ganTbTchqChoResults(rsTb, { tenHang: 'robot AGV chở hàng', moTa: 'robot AGV chở hàng' });
  const seenNums = new Set();
  let dupCount = 0;
  for (const e of rsTb[0].tbTchq || []) {
    const k = String(e?.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase();
    if (k && seenNums.has(k)) dupCount += 1;
    if (k) seenNums.add(k);
  }
  check('3b. #3151 S5: ganTbTchqChoResults khử trùng theo tbTchqNumber (0 bản trùng)',
    dupCount === 0, { total: rsTb[0].tbTchqTotal, entries: rsTb[0].tbTchq });
}

assert.equal(failed, 0, `Có ${failed} ca đỏ`);
console.log(`test-3144-bang-trang-thai-phan-loai: ${passed} passed, ${failed} failed`);
