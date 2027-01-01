#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * #725 lỗi 46 — /api/classify chốt SAI mà nói như chắc chắn: "Chân pin bấm cos … đồng mạ thiếc, bấm vào đầu dây dẫn" →
 * 85369094 (MFN 25 %), CHOT, tin cậy 95, declarationOptions[0].ruiRo THAP; 85369012 (MFN 0 %) bị loại với lý do bịa "dành cho
 * đầu nối có dây dẫn kèm theo"; "41 nguồn độc lập đồng thuận 85369094" là đếm mọi TB của mã cho hàng khác.
 *
 * LLM GIẢ LẬP (callLLMJson trả JSON dựng sẵn — không mạng). Dữ liệu: mô tả hàng TỔNG HỢP; mã HS + TB-TCHQ công khai.
 * Khẳng định:
 *   A. ca chân pin → không CHOT 85369094 rủi ro THẤP; 85369012 xuất hiện trong results + declarationOptions kèm tên nguyên văn;
 *      lý do loại bịa mang nhãn AI_CHUA_KIEM; điều kiện bịa không ĐẠT; không nhãn GIR nào từ luật mới; canCuPhapLy không nhắc TB.
 *   B. ca đúng thuộc "Loại khác" không bị hạ oan (luật không bắn, CHOT giữ, ruiRo THAP).
 *   C. đếm nguồn theo độ giống tên hàng (countIndependentSources) + bộ ca báo oan của độ giống tên.
 *   D. MiniMax: bước bị cụt ở maxTokens (finish_reason=length) → ngắt suy nghĩ cho bước đó, lượt sau gọi tắt suy nghĩ NGAY.
 *   G. mã do máy chốt dòng 8 số (từ mô tả, từ câu khách đáp) vẫn qua kiemTruocChot đúng một lần trước khi trả lời; mọi nơi gọi truyền đủ topHs, hang, ungVien.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let passed = 0; let failed = 0;
const check = (name, ok, extra) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || extra === undefined ? '' : ` ${JSON.stringify(extra).slice(0, 1200)}`}`);
  if (ok) passed += 1; else failed += 1;
};

process.env.HS_CLASSIFY_ENGINE = 'loop';
process.env.MIC_OFF = '1';
process.env.HS_ACCESS_LOG = '0';
delete process.env.HS_HO_SO;
delete process.env.ZAI_WEB_FACTS;
delete process.env.LLM_STEP_UNDERSTAND; delete process.env.LLM_STEP_GIR;
console.error = () => {}; console.warn = () => {};
globalThis.fetch = async () => { throw new Error('test: không được gọi mạng'); };

const llmTier = require('../lib/llm-tier.js');
const realCallLLMJson = llmTier.callLLMJson;
let script = [];
let calls = [];
llmTier.callLLMJson = async (sys, user, opts) => {
  calls.push({ step: opts?.step, minimax: opts?.minimax || null });
  const next = script.shift();
  if (next instanceof Error) throw next;
  if (next === undefined) throw new Error('test: hết kịch bản LLM');
  return { json: typeof next === 'function' ? next() : next, provider: 'gia-lap', model: 'gia-lap' };
};
const { classify, tbTchqGate, ganTbTchqChoResults } = require('../lib/classify');
const { countIndependentSources } = require('../lib/precedent-search.js');
const { doGiongTenHang, chonTbTchqChoKetQua } = require('../lib/giong-ten-hang.js');
const K = require('../lib/kiem-truoc-chot.js');

const nz = (s) => String(s || '').replace(/\D/g, '');

// ═══ A. Ca prod #725-46 ═══════════════════════════════════════════════════════════════════════════════════════════════════
const TEN = 'Chân pin bấm cos kết nối đầu dây điện, đồng mạ thiếc, bấm vào đầu dây dẫn để đấu nối trong tủ điện';
const R1 = {
  product: { nameVi: 'Chân pin bấm cos (đầu cốt) bằng đồng mạ thiếc', nameEn: 'crimp terminal pin', purpose: 'bấm vào đầu dây dẫn để đấu nối trong tủ điện', mechanism: 'không áp dụng', material: 'đồng mạ thiếc', form: 'hoàn chỉnh', evidence: {} },
  hypotheses: [
    { chapter: '85', heading4: '8536', subheading6: '853690', why: 'đầu nối điện cho dây dẫn, điện áp thấp', confidence: 90 },
    { chapter: '85', heading4: '8518', subheading6: '851890', why: 'bộ phận', confidence: 76 },
  ],
  verify: { searchVi: ['chân pin bấm cos', 'đầu cốt'], notesChapters: ['85'], codes8: ['85369094', '85369012'], micQuery: null, unknowns: [] },
};
const R2_SAI = {
  decision: 'CHOT', hs: '85369094', confidence: 95, gir: 'GIR 1 và GIR 6',
  reason: 'Đầu nối không có dây dẫn kèm theo, không thuộc phiến đầu nối điện thoại → dòng Loại khác 8536.90.94.',
  basis: [{ stream: 'SAN_PHAM', claim: 'chất liệu', evidence: 'đồng mạ thiếc' }],
  conditions: [
    { fact: 'Hàng không phải đầu nối có cáp hoặc dây dẫn kèm theo', status: 'MET', evidence: 'bấm vào đầu dây dẫn' },
    { fact: 'Chất liệu đồng mạ thiếc', status: 'MET', evidence: 'đồng mạ thiếc' },
  ],
  alternatives: [{ hs: '85369012', whyNot: 'Dòng này dành cho đầu nối có dây dẫn kèm theo, hàng chỉ là chân pin rời.' }],
  questions: [],
};
const runA = async () => {
  calls = [];
  // Kịch bản dư (giải trình sổ tay nếu có) — vòng giải trình giữ nguyên đáp án.
  script = [R1, R2_SAI, { ...R2_SAI, explanations: [] }, { ...R2_SAI, explanations: [] }];
  return classify({ tenHang: TEN }, {});
};
{
  const r = await runA();
  const top = r.results?.[0];
  const opt0 = r.dossier?.declarationOptions?.[0];
  check('A1: vẫn trả mã AI chọn ở top (luật không tự đổi mã)', top?.hs === '85369094', r.results?.map((x) => x.hs));
  check('A2: decision không còn CHOT', r.dossier?.decision !== 'CHOT', r.dossier?.decision);
  check('A3: declarationOptions[0].ruiRo không THAP', opt0 && opt0.ruiRo !== 'THAP', opt0);
  check('A4: tin cậy ≤ 60 (không còn 95)', Number(top?.confidence) <= 60, top?.confidence);
  check('A5: review.needed + lý do nêu TB cùng loại hàng (6201/3055/3205)', r.review?.needed === true && /6201\/TB-TCHQ/.test(r.review.reasons.join(' ')) && /3055\/TB-TCHQ/.test(r.review.reasons.join(' ')) && /3205\/TB-TCHQ/.test(r.review.reasons.join(' ')), r.review);
  check('A6: review nêu luật "Loại khác" bị trừ (tiêu đề 8536901)', /NGHI|Loại khác/.test(r.review.reasons.join(' ')) && /8536901/.test(r.review.reasons.join(' ')), r.review);
  const r12 = r.results.find((x) => x.hs === '85369012');
  check('A7: 85369012 ở results ngay sau mã chốt', r.results?.[1]?.hs === '85369012', r.results?.map((x) => [x.hs, x.source]));
  check('A8: 85369012 kèm tên nguyên văn tiêu đề "Đầu nối và các bộ phận dùng để nối cho dây dẫn và cáp"', /Đầu nối và các bộ phận dùng để nối cho dây dẫn và cáp/.test(r12?.reason || ''), r12?.reason);
  check('A9: 85369012 có tbTchq 6201', (r12?.tbTchq || []).some((e) => /6201/.test(e.tbTchqNumber || '')), (r12?.tbTchq || []).map((e) => e.tbTchqNumber));
  const o12 = (r.dossier?.declarationOptions || []).find((o) => o.hs === '85369012');
  check('A10: declarationOptions có 85369012, nguồn máy đề nghị, có tên nguyên văn', !!o12 && /Máy đề nghị xem/.test(o12.canCuVi) && /dùng để nối cho dây dẫn và cáp/.test(o12.canCuVi), o12);
  check('A11: lý do loại bịa của AI mang nhãn AI_CHUA_KIEM', /AI_CHUA_KIEM/.test(r12?.reason || '') || (r.dossier?.alternatives || []).some((a) => a.hs === '85369012' && a.lyDoChuaKiem?.nguonLoai === 'AI_CHUA_KIEM'), { r12: r12?.reason, alts: r.dossier?.alternatives });
  const cBia = (top?.conditions || []).find((c) => /kèm theo/.test(c.fact));
  check('A12: điều kiện bịa "không phải đầu nối có … kèm theo" không còn MET, nhãn AI_CHUA_KIEM', cBia && cBia.status !== 'MET' && cBia.nguonLoai === 'AI_CHUA_KIEM', top?.conditions);
  check('A13: điều kiện thật (chất liệu) giữ MET', (top?.conditions || []).some((c) => /Chất liệu/.test(c.fact) && c.status === 'MET'), top?.conditions);
  const sig = (r.rankingSignals || []).find((s) => s.signal === 'signal:soNguonDongThuan');
  check('A14: không còn tín hiệu "N nguồn đồng thuận 85369094" (TB đếm theo mã)', !sig || !/85369094/.test(sig.effect) || sig.independent < 2, sig);
  check('A15: không nhãn GIR nào có nguồn kiem-truoc-chot / tiền lệ', !(r.girRulesApplied || []).some((g) => /kiem-truoc-chot|TIEN_LE_CUNG_LOAI|6201/.test(JSON.stringify(g))), r.girRulesApplied);
  check('A16: canCuPhapLy không trích TB / luật mới', !/6201|TIEN_LE_CUNG_LOAI|NGHI_LOAI_KHAC/.test(JSON.stringify(r.canCuPhapLy || {})), r.canCuPhapLy);
  check('A17: khối kiemTruocChot có 2 loại cảnh báo, basis HEURISTIC', (r.kiemTruocChot?.canhBao || []).some((c) => c.ma === 'TIEN_LE_CUNG_LOAI_KHAC_MA') && (r.kiemTruocChot?.canhBao || []).some((c) => c.ma === 'NGHI_LOAI_KHAC_THUOC_DONG_BI_TRU') && r.kiemTruocChot.canhBao.every((c) => c.basis === 'HEURISTIC'), r.kiemTruocChot);
  check('A18: không nâng tự tin bằng TIEN_LE/WCO khi luật bắn', !(top?.basis || []).some((b) => b.stream === 'TIEN_LE' || b.stream === 'WCO'), top?.basis);
}

// ═══ B. Ca đúng — không hạ oan ═════════════════════════════════════════════════════════════════════════════════════════════
// B1: hàng THẬT thuộc dòng "Loại khác" 85369094 (cổng kiểm tra pinblock — TB 3925 công khai kết luận 85369094).
{
  const TEN_B = 'Pinblock cổng kết nối giữa linh kiện được kiểm tra và thiết bị kiểm tra, điện áp 80mV';
  const R1B = { product: { nameVi: 'Pinblock cổng kết nối thiết bị kiểm tra', purpose: 'kết nối linh kiện với thiết bị kiểm tra', material: '', form: 'hoàn chỉnh', evidence: {} }, hypotheses: [{ chapter: '85', heading4: '8536', subheading6: '853690', why: 'thiết bị đấu nối điện áp thấp', confidence: 85 }], verify: { searchVi: ['pinblock'], codes8: ['85369094'], micQuery: null, unknowns: [] } };
  const R2B = { decision: 'CHOT', hs: '85369094', confidence: 88, gir: 'GIR 1 và GIR 6', reason: 'Thiết bị đấu nối khác, không phải đầu nối cho dây dẫn.', basis: [{ stream: 'SAN_PHAM', claim: 'cổng kết nối', evidence: 'cổng kết nối' }], conditions: [], alternatives: [], questions: [] };
  script = [R1B, R2B, { ...R2B, explanations: [] }, { ...R2B, explanations: [] }];
  const r = await classify({ tenHang: TEN_B }, {});
  check('B1: pinblock → luật không bắn (không kiemTruocChot)', !r.kiemTruocChot, r.kiemTruocChot);
  check('B1: pinblock → status REVIEW, trangThaiPhanLoai CAN_XAC_NHAN, decision DE_XUAT (lưu decisionLlmGoc=CHOT)', r.status === 'REVIEW' && r.trangThaiPhanLoai === 'CAN_XAC_NHAN' && r.dossier?.decision === 'DE_XUAT' && r.dossier?.decisionLlmGoc === 'CHOT', { status: r.status, tt: r.trangThaiPhanLoai, dec: r.dossier?.decision, goc: r.dossier?.decisionLlmGoc });
  check('B1: pinblock → mã giữ 85369094', r.results?.[0]?.hs === '85369094', r.results?.map((x) => x.hs));
}
// B2: hàng đúng dòng có tên — chốt 85369012 cho terminal; TB 3056/3206 (85369019, dòng anh em cùng tiêu đề, khác ngưỡng 16 A)
// KHÔNG được làm bắn luật tiền lệ.
{
  const r = K.kiemTruocChot({ topHs: '85369012', hang: { tenHang: TEN, moTa: TEN }, ungVien: ['85369019', '85369094'] });
  check('B2: chốt 85369012 (đúng) → không cảnh báo (dòng anh em 85369019 cùng tiêu đề không tính)', !r.coCo, r.canhBao.map((c) => c.noiDung));
}
// B3: hàng không có TB giống — kẹp giấy thép → không cảnh báo tiền lệ.
{
  const r = K.kiemTruocChot({ topHs: '83059010', hang: { tenHang: 'Kẹp giấy văn phòng', moTa: 'Kẹp giấy văn phòng bằng thép mạ niken, dài 28 mm' }, ungVien: ['83059090', '73269099'] });
  check('B3: kẹp giấy → không cảnh báo', !r.coCo, r.canhBao);
}
// B4: lý do loại ĐÚNG chữ biểu thuế không bị gắn nhãn chưa kiểm.
{
  check('B4: "dành cho dòng điện dưới 16 A" (đúng tên dòng) → không nhãn', K.kiemLyDoLoai({ hs: '85369012', reason: 'Dòng này dành cho đầu nối dòng điện dưới 16 A' }) === null);
  check('B4: điều kiện phủ định về vật liệu (không nói về dòng biểu thuế) → giữ MET', K.kiemDieuKien([{ fact: 'Hàng không phải bằng nhựa', status: 'MET', evidence: 'đồng' }], '85369094')[0].status === 'MET');
}

// ═══ C. Đếm nguồn theo độ giống tên hàng ═══════════════════════════════════════════════════════════════════════════════════
{
  const hang = { tenHang: TEN, moTa: TEN };
  const s94 = countIndependentSources('85369094', hang);
  const s12 = countIndependentSources('85369012', hang);
  check('C1: 85369094 — 0 nguồn tên hàng giống (trước đây "41 nguồn")', s94.independent === 0, s94);
  check('C2: 85369012 — ≥ 3 TB tên hàng giống (6201, 3055, 3205)', s12.independent >= 3 && s12.sample.every((x) => x.loaiNguon === 'TB-TCHQ'), s12);
  check('C3: thiếu mô tả hàng → không đếm theo mã nữa', countIndependentSources('85369094').independent === 0);
  // Báo oan của độ giống tên: TB khác loại cùng mã / cùng nhóm không được tính "giống".
  const oan = ['Pinblock; Cổng kết nối linh kiện được kiểm tra và thiết bị kiểm tra, điện áp 80mV/0.5A', 'Mạch in đã lắp ráp, cổng nối nguồn (bộ phận của máy chiếu di động thông minh) - POGO Board', 'Nắp chụp bảo vệ tụ điện bằng nhựa (plastic protective cap for capacitor)', 'Đầu nối tròn dạng phích cắm (circular plug connector, 62GB-16F12-10PN): đầu nối đực vỏ kim loại', 'Dây dẫn điện ALDUS035; Dây dẫn điện ALDUS035, dùng làm nguyên liệu đầu vào'];
  for (const t of oan) check(`C4: không giống — "${t.slice(0, 40)}…"`, !doGiongTenHang(hang, t).giong, doGiongTenHang(hang, t));
  for (const t of ['Terminal.; Terminal - Đầu nối dây điện (dưới 1000V, dưới 16A)', 'Terminal SSF-01T-P1.4AB — Đầu nối điện bằng đồng mạ thiếc, dùng để nối dây dẫn và cáp']) check(`C5: giống — "${t.slice(0, 40)}…"`, doGiongTenHang(hang, t).giong, doGiongTenHang(hang, t));
}

// ═══ D. MiniMax: cụt ở maxTokens → ngắt suy nghĩ theo bước ═══════════════════════════════════════════════════════════════
{
  const EL = require('../lib/engine-loop.js');
  EL._resetNgatSuyNghi();
  delete process.env.LOOP_NGAT_SUY_NGHI_MS;
  const off = (c) => c?.minimax?.extraBody?.thinking?.type === 'disabled';
  const CUT = () => new Error('No parseable JSON in response [minimax/MiniMax-M3, 33025 ký tự, finish_reason=length: "<think> …" … "…"]');
  const OK = { decision: 'CHOT', hs: '85369012' };
  const goi = (step) => EL.callWithFallback('sys', 'user', { step, maxTokens: 10000, timeoutMs: 60000 }, []);

  calls = []; script = [CUT(), OK];
  const r1 = await goi('gir');
  check('D1: lượt đầu cụt → gọi lại tắt suy nghĩ (2 lời gọi, lời 2 thinking disabled)', calls.length === 2 && !off(calls[0]) && off(calls[1]) && r1.fallback === true, calls);
  calls = []; script = [OK];
  const log2 = [];
  const r2 = await EL.callWithFallback('sys', 'user', { step: 'gir', maxTokens: 10000, timeoutMs: 60000 }, log2);
  check('D2: lượt sau cùng bước → tắt suy nghĩ NGAY (1 lời gọi), log thinking off-ngay', calls.length === 1 && off(calls[0]) && r2.thinkingOffNgay === true && log2.some((l) => l.thinking === 'off-ngay'), { calls, log2 });
  calls = []; script = [{ product: { nameVi: 'x' } }];
  await goi('understand');
  check('D3: bước khác không bị ảnh hưởng (understand vẫn suy nghĩ)', calls.length === 1 && !off(calls[0]), calls);
  check('D4: trạng thái ngắt hiện ở ngatSuyNghiTrangThai()', EL.ngatSuyNghiTrangThai().gir?.mo === true, EL.ngatSuyNghiTrangThai());

  EL._resetNgatSuyNghi();
  calls = []; script = [new Error('timeout sau 60000ms'), OK, OK];
  await goi('gir');
  calls = []; await goi('gir');
  check('D5: hết giờ (không phải cụt maxTokens) → KHÔNG mở ngắt suy nghĩ', calls.length === 1 && !off(calls[0]), calls);

  EL._resetNgatSuyNghi();
  process.env.LOOP_NGAT_SUY_NGHI_MS = '0';
  calls = []; script = [CUT(), OK, OK];
  await goi('gir'); calls = []; await goi('gir');
  check('D6: LOOP_NGAT_SUY_NGHI_MS=0 → tắt cơ chế (lượt sau vẫn thử suy nghĩ)', calls.length === 1 && !off(calls[0]), calls);

  EL._resetNgatSuyNghi();
  process.env.LOOP_NGAT_SUY_NGHI_MS = '20';
  calls = []; script = [CUT(), OK]; await goi('gir');
  await new Promise((res) => setTimeout(res, 40));
  calls = []; script = [OK]; await goi('gir');
  check('D7: hết cửa sổ → lượt dò suy nghĩ lại; dò thành công thì đóng ngắt', calls.length === 1 && !off(calls[0]) && !EL.ngatSuyNghiTrangThai().gir, { calls, st: EL.ngatSuyNghiTrangThai() });
  delete process.env.LOOP_NGAT_SUY_NGHI_MS;
  EL._resetNgatSuyNghi();

  // D8: finish_reason đi từ API MiniMax (fetch giả) → chat() → thông điệp lỗi callLLMJson.
  const fetchCu = globalThis.fetch;
  process.env.MINIMAX_API_KEY = 'test-key';
  globalThis.fetch = async (url) => {
    if (!String(url).includes('/chat/completions')) throw new Error('test: chỉ giả MiniMax');
    const body = JSON.stringify({ choices: [{ message: { content: '<think>suy nghĩ rất dài chưa xong…' }, finish_reason: 'length' }], usage: { prompt_tokens: 10, completion_tokens: 10000 } });
    return { ok: true, status: 200, text: async () => body };
  };
  let msg = '';
  try { await realCallLLMJson('sys', 'user', { step: 'gir', maxTokens: 100, timeoutMs: 5000 }); } catch (e) { msg = String(e.message); }
  check('D8: thông điệp lỗi parse mang finish_reason=length (trong 200 ký tự đầu của chuỗi chính)', /finish_reason=length/.test(msg) && /chuỗi chính: [^\n]{0,200}finish_reason=length|^[^\n]{0,200}finish_reason=length/.test(msg), msg.slice(0, 600));
  globalThis.fetch = fetchCu;
  delete process.env.MINIMAX_API_KEY;
}

// ═══ E. #2957 mục 2 — kiểm mâu thuẫn cứng giữa lý do AI gán cho mã thay thế và nhánh cây biểu thuế ═══════════════════════
{
  const fFlange = K.kiemLyDoLoai({ hs: '73072110', reason: 'Ứng viên cùng nhóm nếu hàng là gang sắt dẻo có ren' });
  check(
    'E1: 73072110 (thép không gỉ › Mặt bích) gán "gang sắt dẻo có ren" → saiNhanhCay + AI_CHUA_KIEM + nêu nhánh 73072/730721',
    fFlange?.saiNhanhCay === true
      && fFlange?.nguonLoai === 'AI_CHUA_KIEM'
      && /73072/.test(fFlange?.tenNguyenVan || '')
      && /thép không gỉ/i.test(fFlange?.tenNguyenVan || '')
      && /730721/.test(fFlange?.tenNguyenVan || '')
      && /Mặt bích/i.test(fFlange?.tenNguyenVan || ''),
    fFlange,
  );
  const fDucHopLe = K.kiemLyDoLoai({ hs: '73071900', reason: 'Ứng viên cùng nhóm nếu hàng là phụ kiện đúc bằng gang dẻo' });
  check('E2: 73071900 (phụ kiện dạng đúc, loại khác) + "phụ kiện đúc bằng gang dẻo" → null (hợp lệ)', fDucHopLe === null, fDucHopLe);

  const fGangKhongDeo = K.kiemLyDoLoai({ hs: '73071190', reason: 'Ứng viên cùng nhóm nếu hàng là phụ kiện đúc bằng gang dẻo' });
  check('E3: 73071190 (gang đúc không dẻo) gán "gang dẻo" → saiNhanhCay', fGangKhongDeo?.saiNhanhCay === true && fGangKhongDeo?.nguonLoai === 'AI_CHUA_KIEM', fGangKhongDeo);

  const fHanGiapMoi = K.kiemLyDoLoai({ hs: '73072310', reason: 'Ứng viên cùng nhóm nếu hàng có ren trong' });
  check('E4: 73072310 (hàn giáp mối) gán "có ren trong" → saiNhanhCay', fHanGiapMoi?.saiNhanhCay === true && fHanGiapMoi?.nguonLoai === 'AI_CHUA_KIEM', fHanGiapMoi);

  const fRen = K.kiemLyDoLoai({ hs: '73071900', reason: 'Ứng viên cùng nhóm nếu hàng là phụ kiện thép rèn' });
  const fKhuyuBich = K.kiemLyDoLoai({ hs: '73072210', reason: 'Ứng viên cùng nhóm nếu hàng là mặt bích' });
  const fDongThep = K.kiemLyDoLoai({ hs: '74121000', reason: 'Ứng viên cùng nhóm nếu hàng bằng thép' });
  const fNhomNhua = K.kiemLyDoLoai({ hs: '76090000', reason: 'Ứng viên cùng nhóm nếu hàng bằng nhựa' });
  check(
    'E5: các cặp vật liệu/dạng hàng bổ sung (đúc vs rèn, khuỷu vs bích, đồng vs thép, nhôm vs nhựa) → saiNhanhCay',
    fRen?.saiNhanhCay === true && fKhuyuBich?.saiNhanhCay === true && fDongThep?.saiNhanhCay === true && fNhomNhua?.saiNhanhCay === true,
    { fRen, fKhuyuBich, fDongThep, fNhomNhua },
  );

  const fAnToan1 = K.kiemLyDoLoai({ hs: '73072110', reason: 'loại vì dòng này là mặt bích bằng thép không gỉ còn hàng là chạc gang dẻo' });
  const fAnToan2 = K.kiemLyDoLoai({ hs: '73072110', reason: 'nếu hàng không phải gang' });
  const fAnToan3 = K.kiemLyDoLoai({ hs: '73072110', reason: 'Dòng này là mặt bích bằng thép không gỉ' });
  const fAnToan4 = K.kiemLyDoLoai({ hs: '73072110', reason: 'Hàng thuộc loại gang dẻo, không phải mặt bích thép không gỉ' });
  check(
    'E6: ca ngược an toàn (vế đối lập "còn", phủ định "không phải", mô tả đúng nhánh, mô tả về hàng) → null (0 bắt nhầm)',
    fAnToan1 === null && fAnToan2 === null && fAnToan3 === null && fAnToan4 === null,
    { fAnToan1, fAnToan2, fAnToan3, fAnToan4 },
  );

  const taggedReason = `Ứng viên cùng nhóm nếu hàng là gang sắt dẻo có ren [AI_CHUA_KIEM — ${fFlange?.ghiChu || ''} Tên nguyên văn: ${fFlange?.tenNguyenVan || ''}]`;
  const fLapLai = K.kiemLyDoLoai({ hs: '73072110', reason: taggedReason });
  check('E7: gọi lại kiemLyDoLoai sau khi engine-loop đã gắn nhãn [AI_CHUA_KIEM] vẫn giữ saiNhanhCay', fLapLai?.saiNhanhCay === true, fLapLai);

  // E8: 8 câu whyNot phủ định hợp lệ trên 73072110 → phải trả null (0 bắt nhầm); câu khẳng định có "thép không gỉ" vẫn xử lý đúng
  const cauPhuDinhHopLe = [
    'không áp dụng cho hàng gang dẻo',
    'dòng này không dành cho hàng gang dẻo',
    'Mã 73072110 không áp dụng cho phụ kiện gang dẻo có ren',
    'Phân nhóm này không dành cho chạc chữ T bằng gang',
    'không dùng dòng này cho hàng gang dẻo',
    'Không chọn dòng này cho chạc gang dẻo có ren',
    'Loại: không phải dành cho hàng bằng gang dẻo',
    'Không phải dòng này cho hàng gang dẻo',
  ];
  const biBatNhamPhuDinh = cauPhuDinhHopLe
    .map((txt) => ({ txt, r: K.kiemLyDoLoai({ hs: '73072110', reason: txt }) }))
    .filter((x) => x.r !== null);
  check(
    'E8: 8 câu whyNot phủ định trước neo trên 73072110 đều trả null (0 bắt nhầm)',
    biBatNhamPhuDinh.length === 0,
    biBatNhamPhuDinh,
  );
  const fKhangDinhCoInox1 = K.kiemLyDoLoai({ hs: '73072110', reason: 'Dòng thép không gỉ dành cho mặt bích gang dẻo' });
  const fKhangDinhCoInox2 = K.kiemLyDoLoai({ hs: '73072110', reason: 'Phân nhóm thép không gỉ nếu hàng là gang dẻo' });
  const fDungNhanhInox = K.kiemLyDoLoai({ hs: '73072110', reason: 'dùng cho mặt bích bằng thép không gỉ' });
  check(
    'E9: cụm kỹ thuật "thép không gỉ" trước neo không bị nhầm thành phủ định',
    fKhangDinhCoInox1?.saiNhanhCay === true && fKhangDinhCoInox2?.saiNhanhCay === true && fDungNhanhInox === null,
    { fKhangDinhCoInox1, fKhangDinhCoInox2, fDungNhanhInox },
  );

  // E10: các mã thật đa vật liệu và "đồng xu" trong data/tax.json không bị gán nhầm nhánh đơn vật liệu
  const caDaVatLieuVaXu = [
    ['95043050', 'Ứng viên cùng nhóm nếu hàng bằng nhựa plastic'],
    ['95043050', 'Ứng viên cùng nhóm nếu hàng bằng thép'],
    ['85192010', 'Ứng viên cùng nhóm nếu hàng bằng thép'],
    ['84812020', 'Ứng viên cùng nhóm nếu hàng bằng nhựa plastic'],
    ['94069020', 'Ứng viên cùng nhóm nếu hàng bằng nhựa plastic'],
    ['98413000', 'Ứng viên cùng nhóm nếu hàng bằng nhựa plastic'],
    ['84818097', 'Ứng viên cùng nhóm nếu hàng bằng thép cacbon'],
    ['84818097', 'Ứng viên cùng nhóm nếu hàng là gang dẻo'],
    ['83062910', 'Ứng viên cùng nhóm nếu hàng bằng thép'],
    ['73269030', 'Ứng viên cùng nhóm nếu hàng là gang đúc'],
  ];
  const biBatNhamTax = caDaVatLieuVaXu
    .map(([hs, reason]) => ({ hs, reason, r: K.kiemLyDoLoai({ hs, reason }) }))
    .filter((x) => x.r?.saiNhanhCay === true);
  check(
    'E10: mã thật "đồng xu" (95043050, 85192010) & nhánh đa vật liệu (84812020, 94069020, 98413000, 84818097, 83062910, 73269030) không bị bắt sai nhánh',
    biBatNhamTax.length === 0,
    biBatNhamTax,
  );

  // E11: chống ReDoS tuyến tính O(n) trên chuỗi khoảng trắng dài 40.000 ký tự
  const t0 = performance.now();
  const rSp1 = K.kiemLyDoLoai({ hs: '73072110', reason: `${' '.repeat(40000)}x` });
  const rSp2 = K.kiemLyDoLoai({ hs: '73072110', reason: `nếu ${' '.repeat(40000)}a` });
  const dtMs = performance.now() - t0;
  check(
    'E11: tuyến tính O(n) chống ReDoS trên 40.000 khoảng trắng (< 50 ms, trả null)',
    rSp1 === null && rSp2 === null && dtMs < 50,
    { dtMs: Number(dtMs.toFixed(2)), rSp1, rSp2 },
  );
}

// ═══ F. #2957 mục 3 — lọc và cắt ngắn mảng tiền lệ results[].tbTchq ở đầu ra ═══════════════════════════════════════════════
{
  const byteSize = (v) => Buffer.byteLength(JSON.stringify(v), 'utf8');

  // F1: tbTchqGate(hs) giữ nguyên toàn vẹn mảng gốc (không đổi chữ ký, không cắt hay biến đổi mảng)
  const g7326 = tbTchqGate('73269099');
  const g3824 = tbTchqGate('38249999');
  check(
    'F1: tbTchqGate giữ nguyên 100 phần trăm (73269099 đủ 21 mục, 38249999 đủ 480 mục — #3306 thêm 4, #3314 gói 3 thêm 16778/TB-CHQ)',
    g7326.hasPrecedent === true && g7326.entries.length === 21
      && g3824.hasPrecedent === true && g3824.entries.length === 480
      && byteSize(g3824.entries) > 600000,
    { n7326: g7326.entries?.length, n3824: g3824.entries?.length, b3824: byteSize(g3824.entries || []) },
  );

  // F2: 73269099 ở results[1] cho các mặt hàng không liên quan (chạc chia 3, gối đỡ bóng thép, bánh xe bi cầu) -> 0 mục, bỏ trường tbTchq, gắn tbTchqTotal=21
  const caLacDe7326 = [
    { tenHang: 'Chạc chia 3 khí nén sắt ren 1/4', moTa: 'Chạc chia 3 khí nén, chất liệu sắt, dùng phân chia nguồn khí nén trong công nghiệp, đã ren, đường kính trong 13mm' },
    { tenHang: 'gối đỡ bóng thép công nghiệp', moTa: 'gối đỡ bóng thép không gỉ dùng cho băng tải công nghiệp' },
    { tenHang: 'bánh xe bi cầu bằng thép', moTa: 'bánh xe bi cầu bằng thép mạ kẽm dùng cho xe đẩy hàng' },
  ];
  const kqLacDe = caLacDe7326.map((hang) => {
    const res = [{ hs: '73079910' }, { hs: '73269099' }];
    ganTbTchqChoResults(res, hang);
    return {
      ten: hang.tenHang,
      coTb: 'tbTchq' in res[1],
      total: res[1].tbTchqTotal,
    };
  });
  check(
    'F2: 73269099 ở results[1] cho hàng lạc đề -> 0 mục, bỏ hẳn trường tbTchq, gắn tbTchqTotal=21',
    kqLacDe.every((x) => x.coTb === false && x.total === 21),
    kqLacDe,
  );

  // F3: 5517/TB-TCHQ đứng hạng #1 trên results[0] khi đúng hàng tăng đơ JIS (73269099), cắt còn <= 5 mục + tbTchqTotal=21
  const res5517 = [{ hs: '73269099' }];
  ganTbTchqChoResults(res5517, {
    tenHang: 'Tăng đơ JIS, 1 tròn + 1 móc, mạ điện, bằng sắt, size 22mm',
    moTa: 'Tăng đơ JIS, 1 tròn + 1 móc, mạ điện, bằng sắt, size 22mm, dùng điều chỉnh độ căng cáp thanh giằng',
  });
  check(
    'F3: 5517/TB-TCHQ đứng hạng #1 trên results[0] cho tăng đơ JIS (73269099), <= 5 mục, tbTchqTotal=21',
    Array.isArray(res5517[0].tbTchq)
      && res5517[0].tbTchq.length === 5
      && res5517[0].tbTchq[0]?.tbTchqNumber === '5517/TB-TCHQ'
      && res5517[0].tbTchqTotal === 21,
    { len: res5517[0].tbTchq?.length, top1: res5517[0].tbTchq?.[0]?.tbTchqNumber, total: res5517[0].tbTchqTotal },
  );

  // F4: 38249999 trên results[0] giảm từ 480 mục / >600 KB xuống <= 5 mục / < 15 KB + tbTchqTotal=480 (cả khớp tên lẫn fallback)
  const res3824Khop = [{ hs: '38249999' }];
  ganTbTchqChoResults(res3824Khop, {
    tenHang: 'Chất điện phân pin lithium-ion',
    moTa: 'Lithium-ion Battery Electrolyte dùng sản xuất pin',
  });
  const res3824DuPhong = [{ hs: '38249999' }];
  ganTbTchqChoResults(res3824DuPhong, { tenHang: 'XYZ-9999', moTa: 'XYZ-9999' });
  const b3824Khop = byteSize(res3824Khop[0].tbTchq || []);
  const b3824DuPhong = byteSize(res3824DuPhong[0].tbTchq || []);
  check(
    'F4: 38249999 trên results[0] giảm từ 480 mục xuống <= 5 mục và < 15 KB, tbTchqTotal=480, 4614/TB-TCHQ hạng #1',
    res3824Khop[0].tbTchq?.length === 5
      && b3824Khop < 15000
      && res3824Khop[0].tbTchqTotal === 480
      && res3824Khop[0].tbTchq[0]?.tbTchqNumber === '4614/TB-TCHQ'
      && res3824DuPhong[0].tbTchq?.length === 5
      && b3824DuPhong < 15000
      && res3824DuPhong[0].tbTchqTotal === 480,
    { lenKhop: res3824Khop[0].tbTchq?.length, b3824Khop, top1: res3824Khop[0].tbTchq?.[0]?.tbTchqNumber, b3824DuPhong },
  );

  // F5: phân biệt results[0] (tối đa 5) vs results[1] (tối đa 3), khử trùng tbTchqNumber (#3151 S5), giữ tbTchqTotal=8 kho gốc khi cắt/khử trùng, hỗ trợ description và sắp ổn định khi bằng điểm
  const resChinhPhu = [{ hs: '85369012' }, { hs: '85369012' }];
  ganTbTchqChoResults(resChinhPhu, { tenHang: TEN, moTa: TEN });
  const g3801 = tbTchqGate('38012000');
  const resDu = [{ hs: '38012000' }];
  ganTbTchqChoResults(resDu, { tenHang: 'Graphit dạng bán keo', moTa: 'Graphit dạng bán keo dùng sản xuất lõi khuôn' });
  const g1208 = tbTchqGate('12081000');
  const resKhongTrung = [{ hs: '12081000' }];
  ganTbTchqChoResults(resKhongTrung, { tenHang: 'Bột đậu nành phụ gia thực phẩm', moTa: 'Bột đậu nành phụ gia thực phẩm' });
  const bangDiem = chonTbTchqChoKetQua(
    [
      { tbTchqNumber: 'A/TB', productName: 'Bơm nước công nghiệp trục ngang' },
      { tbTchqNumber: 'B/TB', productName: 'Bơm nước công nghiệp trục ngang' },
      { tbTchqNumber: 'C/TB', productName: 'Bơm nước công nghiệp trục ngang' },
    ],
    { tenHang: 'Bơm nước công nghiệp', moTa: 'Bơm nước công nghiệp trục ngang' },
    { isPrimary: true },
  );
  const khongTrungSo = (xs = []) => {
    const nums = xs.map((e) => String(e?.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase()).filter(Boolean);
    return new Set(nums).size === nums.length;
  };
  check(
    'F5: results[0] <= 5 (khử trùng còn 4 TB duy nhất), results[1] <= 3 (đều có 6201/TB-TCHQ); 38012000 giữ description; 12081000 giữ đủ không gắn tbTchqTotal; bằng điểm giữ thứ tự gốc',
    resChinhPhu[0].tbTchq?.length === 4 && resChinhPhu[0].tbTchqTotal === 8 && khongTrungSo(resChinhPhu[0].tbTchq)
      && resChinhPhu[1].tbTchq?.length === 3 && resChinhPhu[1].tbTchqTotal === 8 && khongTrungSo(resChinhPhu[1].tbTchq)
      && resChinhPhu[1].tbTchq.some((e) => /6201/.test(e.tbTchqNumber || ''))
      && resDu[0].tbTchq?.length === 2 && resDu[0].tbTchqTotal === g3801.entries.length && khongTrungSo(resDu[0].tbTchq)
      && resDu[0].tbTchq.some((e) => !e.productName && typeof e.description === 'string')
      && resKhongTrung[0].tbTchq?.length === g1208.entries.length
      && !('tbTchqTotal' in resKhongTrung[0])
      && bangDiem.entries.map((x) => x.tbTchqNumber).join(',') === 'A/TB,B/TB,C/TB',
    {
      r0: resChinhPhu[0].tbTchq?.length,
      r1: resChinhPhu[1].tbTchq?.length,
      n3801: g3801.entries.length,
      resDuLen: resDu[0].tbTchq?.length,
      n1208: g1208.entries.length,
      resKhongTrungLen: resKhongTrung[0].tbTchq?.length,
      hasTotal1208: 'tbTchqTotal' in resKhongTrung[0],
      bangDiem: bangDiem.entries.map((x) => x.tbTchqNumber),
    },
  );

  // F6: gọi lại ganTbTchqChoResults khi một mã từ results[0] bị hạ xuống results[1] -> xoá sạch tbTchq cũ lạc đề
  const rHaBac = [{ hs: '73269099' }];
  const hangGoiDo = { tenHang: 'gối đỡ bóng thép công nghiệp', moTa: 'gối đỡ bóng thép không gỉ dùng cho băng tải công nghiệp' };
  ganTbTchqChoResults(rHaBac, hangGoiDo);
  const coTruoc = Array.isArray(rHaBac[0].tbTchq) && rHaBac[0].tbTchq.length > 0;
  const rSau = [{ hs: '73079910' }, rHaBac[0]];
  ganTbTchqChoResults(rSau, hangGoiDo);
  check(
    'F6: mã bị hạ từ results[0] xuống results[1] -> xoá sạch tbTchq cũ lạc đề, giữ tbTchqTotal=21',
    coTruoc && !('tbTchq' in rSau[1]) && rSau[1].tbTchqTotal === 21,
    { coTruoc, hasTb: 'tbTchq' in rSau[1], total: rSau[1].tbTchqTotal },
  );

  // F7: quét toàn bộ 81 mã có >= 10 tiền lệ trong data/tax.json -> mọi mã đều <= 5 mục và < 15 KB sau chonTbTchqChoKetQua
  const { taxData } = require('../lib/data.js');
  const dsLon = Object.keys(taxData).filter((k) => {
    const g = tbTchqGate(k);
    return g.hasPrecedent && g.entries.length >= 10;
  });
  let maxSauMuc = 0;
  let maxSauByte = 0;
  for (const hs of dsLon) {
    const g = tbTchqGate(hs);
    const tenMau = g.entries[0]?.productName || g.entries[0]?.description || '';
    const chon = chonTbTchqChoKetQua(g.entries, { tenHang: tenMau, moTa: tenMau }, { isPrimary: true });
    if (chon.entries.length > maxSauMuc) maxSauMuc = chon.entries.length;
    const b = byteSize(chon.entries);
    if (b > maxSauByte) maxSauByte = b;
  }
  check(
    'F7: toàn bộ 81 mã >= 10 tiền lệ trong biểu thuế sau lọc chính đều <= 5 mục và < 15 KB',
    dsLon.length >= 80 && maxSauMuc <= 5 && maxSauByte < 15000,
    { soMa: dsLon.length, maxSauMuc, maxSauByte },
  );

  // F8: end-to-end qua classify (động cơ loop, LLM giả lập) cho ca #2957: results[0]=73079910, results[1]=73269099 -> bỏ tbTchq lạc đề, gắn tbTchqTotal=21
  const TEN_2957 = 'Chạc chia 3 khí nén, chất liệu sắt, dùng phân chia nguồn khí nén trong công nghiệp, đã ren, đường kính trong 13mm';
  const R1_2957 = {
    product: { nameVi: 'Chạc chia 3 khí nén bằng sắt có ren', nameEn: 'iron three-way pneumatic tee fitting', purpose: 'phân chia nguồn khí nén trong công nghiệp', mechanism: 'không áp dụng', material: 'sắt', form: 'hoàn chỉnh', evidence: {} },
    hypotheses: [
      { chapter: '73', heading4: '7307', subheading6: '730799', why: 'phụ kiện ghép nối ống bằng sắt/thép', confidence: 90 },
      { chapter: '73', heading4: '7326', subheading6: '732690', why: 'sản phẩm khác bằng sắt/thép', confidence: 40 },
    ],
    verify: { searchVi: ['chạc chia 3 khí nén', 'phụ kiện ống sắt'], notesChapters: ['73'], codes8: ['73079910', '73269099'], micQuery: null, unknowns: [] },
  };
  const R2_2957 = {
    decision: 'CHOT', hs: '73079910', confidence: 90, gir: 'GIR 1 và GIR 6',
    reason: 'Chạc chia 3 ống khí nén bằng sắt có ren, đường kính trong 13mm dưới 15cm thuộc 7307.99.10.',
    basis: [{ stream: 'SAN_PHAM', claim: 'chạc chia 3 khí nén chất liệu sắt đường kính trong 13mm', evidence: 'Chạc chia 3 khí nén, chất liệu sắt' }],
    conditions: [],
    alternatives: [{ hs: '73269099', whyNot: 'Nhóm 73.26 chỉ dành cho sản phẩm khác bằng sắt thép chưa được chi tiết ở nhóm 73.07.' }],
    questions: [],
  };
  calls = [];
  script = [R1_2957, R2_2957, { ...R2_2957, explanations: [] }];
  const r2957 = await classify({ tenHang: TEN_2957, chatLieu: 'sắt', congDung: 'phân chia nguồn khí nén trong công nghiệp' }, {});
  const alt7326 = (r2957.results || []).find((x, i) => i > 0 && x.hs === '73269099');
  check(
    'F8: classify loop ca #2957 -> results[1]=73269099 bỏ hẳn tbTchq lạc đề và gắn tbTchqTotal=21 (tbTchqGate vẫn đủ 21)',
    r2957.results?.[0]?.hs === '73079910'
      && Boolean(alt7326)
      && !('tbTchq' in alt7326)
      && alt7326.tbTchqTotal === 21
      && tbTchqGate('73269099').entries.length === 21,
    { results: (r2957.results || []).map((x) => ({ hs: x.hs, coTb: 'tbTchq' in x, len: x.tbTchq?.length, total: x.tbTchqTotal })) },
  );

  // F9: canCuPhapLy mục 6.1.d giữ nguyên tổng số tiền lệ trong kho qua tbTchqTotal (73269099 ở results[0] cắt còn 5, 6.1.d vẫn là 21)
  const TEN_TANGDO = 'Tăng đơ JIS, 1 tròn + 1 móc, mạ điện, bằng sắt, size 22mm, dùng điều chỉnh độ căng cáp';
  const R1_TANGDO = {
    product: { nameVi: 'Tăng đơ JIS bằng sắt mạ điện', nameEn: 'galvanized iron turnbuckle JIS', purpose: 'điều chỉnh độ căng cáp', mechanism: 'không áp dụng', material: 'sắt mạ điện', form: 'hoàn chỉnh', evidence: {} },
    hypotheses: [{ chapter: '73', heading4: '7326', subheading6: '732690', why: 'sản phẩm khác bằng sắt hoặc thép', confidence: 92 }],
    verify: { searchVi: ['tăng đơ sắt'], notesChapters: ['73'], codes8: ['73269099'], micQuery: null, unknowns: [] },
  };
  const R2_TANGDO = {
    decision: 'CHOT', hs: '73269099', confidence: 92, gir: 'GIR 1 và GIR 6',
    reason: 'Tăng đơ bằng sắt mạ điện dùng điều chỉnh độ căng cáp thuộc 7326.90.99.',
    basis: [{ stream: 'SAN_PHAM', claim: 'tăng đơ JIS bằng sắt mạ điện', evidence: 'Tăng đơ JIS, 1 tròn + 1 móc, mạ điện, bằng sắt' }],
    conditions: [],
    alternatives: [],
    questions: [],
  };
  calls = [];
  script = [R1_TANGDO, R2_TANGDO, { ...R2_TANGDO, explanations: [] }];
  const rTangDo = await classify({ tenHang: TEN_TANGDO, chatLieu: 'sắt mạ điện', congDung: 'điều chỉnh độ căng cáp' }, {});
  const topTangDo = rTangDo.results?.[0];
  const muc61d = (rTangDo.canCuPhapLy?.cacBuoc?.[1]?.taiLieu || []).find((t) => t.id === '6.1.d');
  check(
    'F9: canCuPhapLy mục 6.1.d giữ nguyên tổng số kho qua tbTchqTotal (73269099: tbTchq cắt còn 5, 5517/TB-TCHQ #1, 6.1.d soTienLe=21)',
    topTangDo?.hs === '73269099'
      && topTangDo?.tbTchq?.length === 5
      && topTangDo?.tbTchq?.[0]?.tbTchqNumber === '5517/TB-TCHQ'
      && topTangDo?.tbTchqTotal === 21
      && muc61d?.trangThai === 'CO_TIEN_LE_KHOP'
      && muc61d?.soTienLe === 21,
    { hs: topTangDo?.hs, len: topTangDo?.tbTchq?.length, top1: topTangDo?.tbTchq?.[0]?.tbTchqNumber, total: topTangDo?.tbTchqTotal, muc61d },
  );
}

// ═══ G. Mã do máy chốt dòng 8 số vẫn qua kiemTruocChot trước khi trả lời ════════════════════════════════════════════════
{
  // Hai nơi từng gọi kiemTruocChot({ hs, productText }): hàm không thấy `hang` nên lặng lẽ trả "không có gì". Đọc mọi lời gọi trong lib/ và api/.
  const fs = require('node:fs'); const path = require('node:path');
  const tep = ['lib', 'api'].flatMap((d) => fs.readdirSync(d, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f)));
  const goi = tep.flatMap((f) => {
    const chu = fs.readFileSync(f, 'utf8').replace(/^\s*(?:\/\/|\/?\*).*$/gm, '');
    return [...chu.matchAll(/(?<!function )\bkiemTruocChot\(/g)].map((m) => {
      const khoa = []; let sau = 0; let dau = m.index + m[0].length;
      for (let i = dau; i < chu.length; i += 1) {
        const c = chu[i];
        if ((c === ',' || c === '}') && sau === 1) { khoa.push(/^\s*(\w*)/.exec(chu.slice(dau, i))[1]); dau = i + 1; }
        if ('({['.includes(c)) { sau += 1; if (sau === 1) dau = i + 1; } else if (')}]'.includes(c)) sau -= 1;
        if (sau <= 0) break;
      }
      return { f, khoa: khoa.filter(Boolean).sort().join(',') };
    });
  });
  check('G1: mọi lời gọi kiemTruocChot truyền đúng topHs, hang, ungVien', goi.length > 0 && goi.every((x) => x.khoa === 'hang,topHs,ungVien'), goi);

  const soatGoc = K.kiemTruocChot; const mucSoat = [];
  K.kiemTruocChot = (x) => { mucSoat.push(x.topHs); return soatGoc(x); };
  const chay = async (goc, dap, ma6, hoi) => {
    mucSoat.length = 0;
    const r2 = { decision: hoi ? 'HOI' : 'CHOT', hs: ma6, confidence: 92, gir: 'GIR 1', reason: goc, basis: [{ stream: 'SAN_PHAM', claim: goc, evidence: goc }], conditions: [], alternatives: [], questions: hoi ? [{ question: 'Hàng thuộc loại nào?', fact: 'loai' }] : [] };
    script = [{ product: { nameVi: goc, material: '', form: 'hoàn chỉnh', evidence: {} }, hypotheses: [{ chapter: ma6.slice(0, 2), heading4: ma6.slice(0, 4), subheading6: ma6, why: goc, confidence: 90 }], verify: { searchVi: [goc], codes8: [], micQuery: null, unknowns: [] } }, r2, r2, r2];
    const r = await classify({ tenHang: `${goc} | Bổ sung: ${dap}` }, {});
    return { r, top: r.results?.[0], ma: (r.kiemTruocChot?.canhBao || []).map((c) => c.ma), soLan: mucSoat.filter((h) => h === r.results?.[0]?.hs).length };
  };
  const AMIN = 'C2H8N2 (Etylendiamine) — Ethylenediamine phosphate'; // TB-TCHQ công khai, 29212100
  const QUANG = 'Quặng sắt đã nung kết. Tinh quặng sắt đã qua quá trình nung kết. Thành phần khoáng vật chủ yếu là nhóm magnetit ≈ 72%, hematit'; // 5729/TB-TCHQ, 26011290
  for (const hoi of [true, false]) {
    const kieu = hoi ? 'AI còn hỏi' : 'AI dừng ở 6 số';
    const a = await chay(AMIN, 'Amin đa chức mạch hở và các dẫn xuất của chúng; muối của chúng', '292149', hoi);
    check(`G2 (${kieu}): máy chốt dòng từ mô tả ra "Loại khác" bị trừ → hạ DE_XUAT, tin ≤ 60, có cảnh báo và mã đề nghị`, a.top?.hs === '29214900' && a.top.dongChot?.den === '29214900' && a.r.dossier?.decision === 'DE_XUAT' && a.r.dossier.decisionLlmGoc !== 'CHOT' && a.top.confidence <= 60
      && a.r.review?.needed === true && a.ma.includes('NGHI_LOAI_KHAC_THUOC_DONG_BI_TRU') && a.r.results.some((x) => x.hs === '29214200' && x.source === 'kiem-truoc-chot:loai-khac'), { ...a, r: a.r.results });
    const b = await chay(QUANG, '26011190', '260111', hoi);
    check(`G3 (${kieu}): máy chốt dòng theo câu khách đáp mà TB cùng hàng ra mã khác → hạ DE_XUAT, tin ≤ 60, nêu số TB và mã của TB`, b.top?.hs === '26011190' && /theo trả lời bổ sung của khách/.test(b.top.reason) && b.r.dossier?.decision === 'DE_XUAT' && b.r.dossier.decisionLlmGoc !== 'CHOT' && b.top.confidence <= 60
      && /5729\/TB-TCHQ/.test((b.r.review?.reasons || []).join(' ')) && b.r.results.some((x) => x.hs === '26011290' && x.source === 'kiem-truoc-chot:tien-le'), { ...b, r: b.r.results });
    const c = await chay(QUANG, '26011290', '260112', hoi);
    check(`G4 (${kieu}): khách đáp đúng dòng của TB → không cảnh báo, không giữ lại`, c.top?.hs === '26011290' && !c.ma.length && !c.r.review?.needed && c.top.confidence > 60, { ...c, r: c.r.results });
    check(`G5 (${kieu}): mã chốt được soát đúng một lần`, a.soLan === 1 && b.soLan === 1 && c.soLan === 1, [a.soLan, b.soLan, c.soLan]);
  }
  K.kiemTruocChot = soatGoc;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
