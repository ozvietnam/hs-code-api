#!/usr/bin/env node
// HS_HOI_THEO_SO_TAY — câu hỏi gửi khách phải có căn cứ từ sổ tay nhóm 4 số / sổ ranh giới PN6 đã DUYET / trường khai
// theo nhóm; câu LLM tự nghĩ không khớp sổ → ghiChuThem. Hậu xử lý TẤT ĐỊNH: không LLM, không đổi mã/độ tự tin/status.
// Ca gốc (qua Cổng 21/11): "Van điện từ khí nén 5/2 thân nhôm, cổng ren 1/4 inch (13 mm), dùng điều khiển xi lanh khí nén"
// → động cơ dừng 848180 và hỏi 6 câu LLM (điện áp cuộn dây, model, hãng…).
import './test-isolate-data.mjs';
import { TEST_DATA_DIR } from './test-isolate-data.mjs';
import { gieoNhap } from './fixtures/ho-so/nhap-dong-cung.mjs';
import fs from 'node:fs';
import path from 'node:path';
{
  fs.mkdirSync(path.join(TEST_DATA_DIR, 'so-tay'), { recursive: true });
  const st9026 = JSON.parse(fs.readFileSync('data/so-tay/9026.json', 'utf8'));
  st9026.dong8 = (st9026.dong8 || []).map((d) => (d.hs === '90262050' ? { ...d, dieuKienSo: [] } : d));
  fs.writeFileSync(path.join(TEST_DATA_DIR, 'so-tay/9026.json'), JSON.stringify(st9026));
  gieoNhap('848180', { pn6: '848180', trangThai: 'TRA_VE' });
  const st8536 = JSON.parse(fs.readFileSync('data/so-tay/8536.json', 'utf8'));
  st8536.dong8 = (st8536.dong8 || []).map((d) => (String(d.hs || '').startsWith('853650') ? { ...d, dieuKienSo: [] } : d));
  st8536.dieuKienNut = (st8536.dieuKienNut || []).filter((n) => !String(n.id || '').startsWith('853650'));
  fs.writeFileSync(path.join(TEST_DATA_DIR, 'so-tay/8536.json'), JSON.stringify(st8536));
}
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
for (const k of ['ZAI_WEB_FACTS', 'HS_GON_DAU_RA', 'HS_MAX_VONG_SUA', 'HS_SO_TAY', 'HS_SO_TAY_DONG', 'HS_CLASSIFY_FAST_FIRST', 'R1_MAX_TOKENS', 'GIR_MAX_TOKENS', 'HS_HOI_THEO_SO_TAY', 'HS_B1B_WEB']) {
  delete process.env[k];
}
process.env.CLASSIFY_BUDGET_MS = '285000';

const llmTier = require('../lib/llm-tier');
const { batTachTruongKhaiHoi } = require('../lib/compliance-data');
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
const H = require('../lib/hoi-theo-so-tay.js');
const { classifyLoop } = require('../lib/engine-loop.js');
const { missingStructured } = require('../lib/declaration-fields');
const { loadRanhGioiDuyet, loadSoTay } = require('../lib/so-tay-gates');
{
  const st8481 = loadSoTay('8481');
  st8481.dong8 = (st8481.dong8 || []).map((d) => (String(d.hs || '').startsWith('848180') ? { ...d, dieuKienSo: (d.dieuKienSo || []).filter((c) => ['duong_kinh', 'duongKinhTrong', 'chat_lieu', 'chatLieu'].includes(c.fact)) } : d));
  st8481.dieuKienNut = (st8481.dieuKienNut || []).filter((n) => !String(n.id || '').startsWith('848180'));
}
const { tuKhoa, khopDieuKien, tapTuMoTa } = require('../lib/do-thi/tu-khoa');

let pass = 0;
let fail = 0;
const check = (n, c, x = '') => {
  if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700)}`); }
};
const voi = async (giaTri, fn) => {
  const cu = process.env.HS_HOI_THEO_SO_TAY;
  if (giaTri == null) delete process.env.HS_HOI_THEO_SO_TAY; else process.env.HS_HOI_THEO_SO_TAY = giaTri;
  try { return await fn(); } finally { if (cu == null) delete process.env.HS_HOI_THEO_SO_TAY; else process.env.HS_HOI_THEO_SO_TAY = cu; }
};

// ───────── Ca van 5/2: kết quả động cơ GIẢ LẬP đúng hình dạng phản hồi thật (dừng 848180) ─────────
const VAN = { tenHang: 'Van điện từ khí nén 5/2 thân nhôm, cổng ren 1/4 inch (13 mm), dùng điều khiển xi lanh khí nén' };
const CAU_LLM = [
  'Điện áp cuộn dây, dòng điện và công suất tiêu thụ',
  'Áp suất vận hành và lưu lượng khí nén',
  'Cấu hình điện điều khiển nội tuyến hay ngoại tuyến',
  'Có kèm đầu nối, điện giới, giằng',
  'Model, nhãn hiệu và hãng sản xuất',
  'Có phải van điện từ thông thường hay van điện từ có phản hồi vị trí',
];
const ketQuaGia = (hs = '848180', raw = VAN, them = {}, alt = []) => ({
  status: 'NEED_FACTS',
  nextAction: { type: 'ASK_USER', questions: CAU_LLM.map((q) => ({ attribute: null, questionVi: q, whereToFind: 'ảnh tem/nhãn, thông số kỹ thuật / hỏi người bán' })), howToAnswerVi: 'Bổ sung dữ kiện (ảnh tem/nhãn, thông số) rồi gọi lại /api/classify.' },
  results: [{ hs, hsLevel: hs.length, confidence: 60, reason: 'Hồ sơ thiếu dữ kiện quyết định mã', duKien: hs.length < 8 }],
  missing: [...CAU_LLM],
  missingStructured: missingStructured(hs, raw),
  soTay: { mode: 'full', challenges: [], outcome: 'NONE', giaiTrinh: [] },
  dossier: {
    product: { nameVi: 'van điện từ khí nén 5/2', purpose: 'điều khiển xi lanh khí nén', material: 'nhôm', keySpecs: [{ k: 'cổng ren', v: '1/4 inch (13 mm)' }] },
    hypotheses: [{ chapter: '84', heading4: hs.slice(0, 4), subheading6: hs.slice(0, 6), confidence: 82 }],
    unknowns: [...CAU_LLM], decision: 'HOI', conditions: CAU_LLM.map((u) => ({ fact: u, status: 'UNKNOWN', evidence: '' })), alternatives: alt.map((h) => ({ hs: h, whyNot: 'còn cân nhắc' })),
  },
  engine: { name: 'loop', provider: 'minimax', gates: [{ hs, round: 2, decision: 'HOI' }] },
  ...them,
});
// Ca sáng 21/11 nhưng vòng 2 CÒN GIỮ 848120 làm phương án (dossier.alternatives) ⇒ phân nhóm chưa chốt, được hỏi lại.
const ketQuaSong = (raw = VAN) => ketQuaGia('848180', raw, {}, ['848120']);

// 1) Công tắc TẮT (mặc định) → trả đúng đối tượng cũ, không thêm trường.
{
  const out = ketQuaGia();
  const truoc = JSON.stringify(out);
  const kq = await voi(null, () => H.apDung(out, { rawAttrs: VAN }));
  check('TẮT (mặc định): apDung trả ĐÚNG đối tượng cũ (===)', kq === out && JSON.stringify(kq) === truoc);
  check('TẮT: bat() === false; "off"/"0" cũng tắt', H.bat() === false && (await voi('off', () => H.bat())) === false && (await voi('0', () => H.bat())) === false);
  check('BẬT: chỉ "on"/"1"/"true"', (await voi('on', () => H.bat())) && (await voi('1', () => H.bat())) && (await voi('true', () => H.bat())));
}

// 2) Ca van 5/2 — BẬT (động cơ ra 848180, vòng 2 còn giữ 848120 làm phương án).
{
  const out = ketQuaSong();
  const truoc = JSON.stringify(out);
  const kq = await voi('on', () => H.apDung(out, { rawAttrs: VAN }));
  const qs = kq.nextAction.questions;
  const chu = qs.map((q) => q.questionVi).join(' ¦ ');
  check('van 5/2: không sửa đối tượng đầu vào (bản trong bộ nhớ đệm an toàn)', JSON.stringify(out) === truoc && kq !== out);
  check('van 5/2: canCuCauHoi = "so-tay"', kq.nextAction.canCuCauHoi === 'so-tay', kq.nextAction);
  check('van 5/2: tối đa 4 câu, ít nhất 2', qs.length <= 4 && qs.length >= 2, qs.length);
  check('van 5/2: câu ĐẦU là phân biệt phân nhóm 6 số, đủ các loại van, không nêu số mã', qs[0].loai === 'PHAN_NHOM_6' && qs[0].ungVienPhanBiet.includes('848120') && qs[0].ungVienPhanBiet.includes('848180') && !/\d{2}\.\d{2}/.test(qs[0].questionVi) && /truyền động dầu thủy lực hoặc khí nén/.test(qs[0].questionVi), qs[0]);
  check('van 5/2: câu phân nhóm ghi nhận mô tả khớp chữ "khí nén" của 8481.20', (qs[0].phanNhomKhopMoTa || []).some((p) => p.hs6 === '848120' && p.cum === 'khí nén'), qs[0].phanNhomKhopMoTa);
  const iPn = qs.findIndex((q) => q.loai === 'PHAN_NHOM_6');
  const iDong = qs.findIndex((q) => q.loai === 'DONG_8');
  check('van 5/2: câu phân nhóm 6 số đứng TRƯỚC câu dòng 8 số', iPn === 0 && iDong > iPn, { iPn, iDong });
  const dk = qs.find((q) => q.loai === 'DONG_8' && /[Đđ]ường kính/.test(q.questionVi));
  check('van 5/2: có câu điều kiện dòng theo sổ — đường kính trong (cửa nạp/cửa thoát)', Boolean(dk) && /^tax\.8481/.test(dk.nguon) && /đường kính/i.test(dk.trich), dk);
  check('van 5/2: sổ ranh giới 848120 đang DUYET (tiền đề của căn cứ ranh-gioi-pn6)', Boolean(loadRanhGioiDuyet('848120')));
  check('van 5/2: câu đường kính trong phủ CẢ phân nhóm ứng viên thứ hai 848120, kèm căn cứ sổ ranh giới PN6 đã DUYET', Boolean(dk) && dk.phanNhom.includes('848180') && dk.phanNhom.includes('848120') && (dk.canCuThem || []).some((c) => c.canCu === 'ranh-gioi-pn6' && c.phanNhom === '848120' && /8481/.test(c.nguon)), dk);
  // Chỉ có câu mô tả trần của khách (vòng 1 chưa tách công dụng/cơ chế) → máy chốt dòng của 848120 còn thiếu "cách điều khiển".
  const tran = ketQuaSong();
  tran.dossier.product = { nameVi: 'van điện từ khí nén 5/2' };
  const kqTran = await voi('on', () => H.apDung(tran, { rawAttrs: VAN }));
  const rg = kqTran.nextAction.questions.find((q) => q.canCu === 'ranh-gioi-pn6');
  check('van 5/2 (mô tả trần): có câu canCu "ranh-gioi-pn6" của 848120 — cách điều khiển, nguồn nút 8481201', Boolean(rg) && rg.loai === 'DONG_8' && rg.phanNhom.includes('848120') && /điều khiển/.test(rg.questionVi) && /8481201/.test(rg.nguon) && /Van cổng điều khiển bằng tay/.test(rg.trich), kqTran.nextAction.questions);
  check('van 5/2: KHÔNG còn câu "điện áp cuộn dây" / "model, nhãn hiệu" trong câu hỏi', !/điện áp cuộn dây|nhãn hiệu|hãng sản xuất|phản hồi vị trí|đầu nối/i.test(chu), chu);
  check('van 5/2: câu LLM không khớp sổ nằm ở ghiChuThem', kq.nextAction.ghiChuThem.includes(CAU_LLM[0]) && kq.nextAction.ghiChuThem.includes(CAU_LLM[4]) && kq.nextAction.ghiChuThem.length >= 3, kq.nextAction.ghiChuThem);
  check('van 5/2: mô tả đã nêu "thân nhôm" → không hỏi lại vật liệu', !/vật liệu|chất liệu/i.test(chu), chu);
  const ap = qs.find((q) => q.canCu === 'truong-khai-nhom');
  if (batTachTruongKhaiHoi()) {
    check('van 5/2 (HS_CHE_DO_GIAM_HOI_THUA=tach-truong-khai): tách trường khai áp suất sang hoiTheoSoTay.truongKhaiThieu', !ap && qs.every((q) => q.canCu !== 'truong-khai-nhom') && (kq.hoiTheoSoTay.truongKhaiThieu || []).some((t) => /[Áá]p suất/.test(t.questionVi)), { qs, tk: kq.hoiTheoSoTay.truongKhaiThieu });
  } else {
    check('van 5/2: trường khai theo nhóm (áp suất làm việc) đứng SAU câu của sổ, gộp câu "áp suất vận hành" của LLM', Boolean(ap) && /[Áá]p suất/.test(ap.questionVi) && ap.llmCungHoi === true && qs.indexOf(ap) > iDong && !kq.nextAction.ghiChuThem.includes(CAU_LLM[1]), ap);
  }
  check('van 5/2: mọi câu có canCu hợp lệ + nguon + trich', qs.every((q) => ['so-tay', 'ranh-gioi-pn6', 'truong-khai-nhom'].includes(q.canCu) && q.nguon && q.trich), qs);
  check('van 5/2: tương thích ngược — mỗi câu vẫn có {attribute, questionVi, whereToFind}', qs.every((q) => 'attribute' in q && q.attribute === null && typeof q.questionVi === 'string' && q.questionVi && typeof q.whereToFind === 'string'), qs);
  check('van 5/2: KHÔNG đổi status / mã / độ tự tin / soTay / dossier / engine', kq.status === out.status && JSON.stringify(kq.results) === JSON.stringify(out.results) && JSON.stringify(kq.soTay) === JSON.stringify(out.soTay) && JSON.stringify(kq.dossier) === JSON.stringify(out.dossier) && JSON.stringify(kq.engine) === JSON.stringify(out.engine) && kq.nextAction.type === 'ASK_USER' && kq.nextAction.howToAnswerVi === out.nextAction.howToAnswerVi);
  check('van 5/2: missing = bản chữ của đúng danh sách câu hỏi', JSON.stringify(kq.missing) === JSON.stringify(qs.map((q) => q.questionVi)), kq.missing);
  check('van 5/2: thống kê đo được (llm.tong=6, sangGhiChu≥3, theoCanCu)', kq.hoiTheoSoTay.nhom === '8481' && kq.hoiTheoSoTay.llm.tong === 6 && kq.hoiTheoSoTay.llm.sangGhiChu >= 3 && kq.hoiTheoSoTay.theoCanCu['so-tay'] >= 1, kq.hoiTheoSoTay);
  const lan2 = await voi('on', () => H.apDung(kq, { rawAttrs: VAN }));
  check('van 5/2: áp dụng lần hai là no-op (lượt chạy lại B1b đi qua hai lần)', lan2 === kq);
  const lai = await voi('on', () => H.apDung(ketQuaSong(), { rawAttrs: VAN }));
  check('van 5/2: tất định — chạy lại cho đúng kết quả cũ', JSON.stringify(lai) === JSON.stringify(kq));
}

// 3) Dữ kiện đã có trong hồ sơ → không hỏi lại.
{
  const raw = { tenHang: `${VAN.tenHang}, đường kính trong cửa nạp 13 mm` };
  const kq = await voi('on', () => H.apDung(ketQuaSong(raw), { rawAttrs: raw }));
  check('đã nêu "đường kính trong cửa nạp 13 mm" → không còn câu đường kính', kq.nextAction.canCuCauHoi === 'so-tay' && !kq.nextAction.questions.some((q) => /[Đđ]ường kính/.test(q.questionVi)), kq.nextAction.questions.map((q) => q.questionVi));
  // keySpecs của vòng 1 cũng là hồ sơ
  const out2 = ketQuaSong();
  out2.dossier.product.keySpecs = [{ k: 'đường kính trong cửa nạp', v: '13 mm' }];
  const kq2 = await voi('on', () => H.apDung(out2, { rawAttrs: VAN }));
  check('product.keySpecs đã có đường kính trong → không hỏi lại', !kq2.nextAction.questions.some((q) => /[Đđ]ường kính/.test(q.questionVi)), kq2.nextAction.questions.map((q) => q.questionVi));
}

// 4) Nhóm ứng viên thứ hai mà sổ tay có phân biệt/loại trừ trỏ tới → câu phân biệt NHÓM, CHỈ khi điều kiện khớp mô tả.
{
  // Mô tả không nhắc gì tới đo / kiểm tra / điều khiển (mô tả van khí nén "dùng điều khiển xi lanh" CÓ chạm vế "điều khiển
  // tự động" của dòng loại trừ 90.26/90.32 — ranh giới thật van điện từ / bộ điều chỉnh tự động — nên không dùng làm ca lạc đề).
  const rawBi = { tenHang: 'Van bi tay gạt inox 304, ren trong DN25' };
  const out = ketQuaGia('848180', rawBi, {}, ['848120']);
  out.dossier.product = { nameVi: 'van bi tay gạt inox' };
  out.dossier.hypotheses.push({ chapter: '90', heading4: '9026', subheading6: '902620', confidence: 30 });
  const kq = await voi('on', () => H.apDung(out, { rawAttrs: rawBi }));
  check('ứng viên thứ hai 9026, mô tả van bi tay gạt (không đo / kiểm tra / điều khiển) → câu phân biệt / loại trừ 84.81–90.26 bị lọc lạc đề', !kq.nextAction.questions.some((q) => q.loai === 'PHAN_BIET_NHOM') && kq.hoiTheoSoTay.boLoc.lacDe >= 1, { qs: kq.nextAction.questions.map((q) => q.loai), boLoc: kq.hoiTheoSoTay.boLoc });
  const rawDo = { tenHang: 'Thiết bị kết hợp van với đồng hồ đo áp suất, gắn trực tiếp trên thân van, dùng cho đường ống khí nén' };
  const out2 = ketQuaGia('848180', rawDo, {}, ['848120']);
  out2.dossier.hypotheses.push({ chapter: '90', heading4: '9026', subheading6: '902620', confidence: 30 });
  const kq2 = await voi('on', () => H.apDung(out2, { rawAttrs: rawDo }));
  const q0 = kq2.nextAction.questions[0];
  check('ca ngược: mô tả "thiết bị kết hợp van với đồng hồ đo… gắn trực tiếp" → câu đầu là phân biệt nhóm theo phanBiet[] của sổ tay 8481 (→ 90.26)', q0.loai === 'PHAN_BIET_NHOM' && q0.canCu === 'so-tay' && q0.doiNhom.includes('9026') && !/90\.26/.test(q0.questionVi) && q0.nguon && q0.trich, q0);
  check('ca ngược: một cặp nhóm một câu; phân nhóm 6 số đứng thứ hai; tổng ≤ 4', kq2.nextAction.questions.length <= 4 && kq2.nextAction.questions.filter((q) => q.loai === 'PHAN_BIET_NHOM').length === 1 && kq2.nextAction.questions.findIndex((q) => q.loai === 'PHAN_NHOM_6') === 1, kq2.nextAction.questions.map((q) => q.loai));
  const khong = await voi('on', () => H.apDung(ketQuaSong(), { rawAttrs: VAN }));
  check('không có nhóm ứng viên khác → KHÔNG hỏi phanBiet (không hỏi "đầu phun sprinkler" cho cái van)', !khong.nextAction.questions.some((q) => q.loai === 'PHAN_BIET_NHOM'));
}

// 4b) Ca thật 21/11 18:27 (HS_HOI_THEO_SO_TAY=on + HS_TIM_TRUOC=on, MiniMax): động cơ ra 848120 — đúng phân nhóm — nhưng khách
//     bị hỏi lại "phân nhóm nào của 84.81" (4/5 lượt) và "van trượt cho động cơ hơi nước" (2/5 lượt).
{
  const ra120 = (hyp, raw = VAN, alt = []) => { const o = ketQuaGia('848120', raw, {}, alt); o.dossier.hypotheses = hyp; return o; };
  const H120 = { chapter: '84', heading4: '8481', subheading6: '848120', confidence: 80 };
  const H180 = { chapter: '84', heading4: '8481', subheading6: '848180', confidence: 30 };
  const H8412 = { chapter: '84', heading4: '8412', subheading6: '841221', confidence: 15 };
  const coPn = (k) => k.nextAction.questions.some((q) => q.loai === 'PHAN_NHOM_6');
  const coVanTruot = (k) => k.nextAction.questions.some((q) => /Van trượt cho động cơ hơi nước/.test(q.questionVi));
  const coDuongKinh = (k) => k.nextAction.questions.some((q) => q.loai === 'DONG_8' && /[Đđ]ường kính trong/.test(q.questionVi));
  for (const [ten, hyp] of [['giả thuyết chỉ 8481/848120', [H120]], ['giả thuyết vòng 1 còn ghi 848180 + 8412 (dựng lại đúng lượt thật)', [H120, H180, H8412]]]) {
    const kq = await voi('on', () => H.apDung(ra120(hyp), { rawAttrs: VAN }));
    check(`ra 848120, ${ten}: KHÔNG hỏi phân nhóm 84.81, KHÔNG hỏi van trượt hơi nước, CÓ câu đường kính trong`, !coPn(kq) && !coVanTruot(kq) && coDuongKinh(kq) && kq.nextAction.canCuCauHoi === 'so-tay', kq.nextAction.questions.map((q) => q.questionVi));
    check(`ra 848120, ${ten}: giữ câu tách dòng "Van cổng điều khiển bằng tay…" của sổ ranh giới 848120`, kq.nextAction.questions.some((q) => q.loai === 'DONG_8' && /Van cổng điều khiển bằng tay/.test(q.questionVi)), kq.nextAction.questions.map((q) => q.questionVi));
  }
  const that = await voi('on', () => H.apDung(ra120([H120, H180, H8412]), { rawAttrs: VAN }));
  check('ra 848120 (lượt thật): đếm boLoc — 1 câu phân nhóm bỏ vì đã chốt 6 số, ≥ 1 câu lạc đề', that.hoiTheoSoTay.boLoc.daChot6So === 1 && that.hoiTheoSoTay.boLoc.lacDe >= 1, that.hoiTheoSoTay.boLoc);
  const song = await voi('on', () => H.apDung(ra120([H120], VAN, ['848180']), { rawAttrs: VAN }));
  check('ca ngược: vòng 2 còn giữ 848180 (alternatives) cùng 848120 → VẪN hỏi câu phân nhóm 84.81', coPn(song), song.nextAction.questions.map((q) => q.questionVi));
  const out2 = ra120([H120]); out2.results.push({ hs: '84818099', confidence: 20, source: 'engine-loop:alt' });
  const song2 = await voi('on', () => H.apDung(out2, { rawAttrs: VAN }));
  check('ca ngược: results còn mã 8481.80.99 → VẪN hỏi câu phân nhóm 84.81', coPn(song2), song2.nextAction.questions.map((q) => q.questionVi));
  const rawHoi = { tenHang: 'Van điều khiển hơi nước cho động cơ hơi nước, thân gang' };
  const hoi = await voi('on', () => H.apDung(ra120([H120, H8412], rawHoi), { rawAttrs: rawHoi }));
  check('ca ngược: mô tả có "hơi nước" → VẪN hỏi câu loại trừ "Van trượt cho động cơ hơi nước" (→ 84.12)', coVanTruot(hoi), hoi.nextAction.questions.map((q) => q.questionVi));
  check('khopPhanBiet: "van" trùng tên nhóm 84.81 không đủ; cụm "hơi nước" là phần phân biệt', H.khopPhanBiet('Van trượt cho động cơ hơi nước', VAN.tenHang, '8481', '8412') === null && H.khopPhanBiet('Van trượt cho động cơ hơi nước', rawHoi.tenHang, '8481', '8412')?.phanBiet === 'hoi nuoc');
  check('khopPhanBiet: điều kiện toàn chữ tiêu đề hai nhóm ("Các van điều chỉnh bằng nhiệt", 84.81 / 90.32) chỉ khớp khi mô tả có đủ cả', H.khopPhanBiet('Các van điều chỉnh bằng nhiệt', 'Van điện từ khí nén 5/2', '8481', '9032') === null && Boolean(H.khopPhanBiet('Các van điều chỉnh bằng nhiệt', 'Van điều chỉnh bằng nhiệt cho két nước', '8481', '9032')));
  check('khopPhanBiet: "điều tốc li tâm" không khớp van thuỷ lực "điều khiển bằng tay" (âm tiết lẻ "điều" không đủ)', H.khopPhanBiet('Máy điều tốc li tâm dùng cho động cơ hơi nước', 'Van đóng ngắt dầu thủy lực điều khiển bằng tay', '8481', '8412') === null);
  check('khopPhanBiet: luật khớp gốc của bảng cạnh (khopDieuKien) VẪN khớp câu van trượt với mô tả van khí nén — lý do phải thêm bước phân biệt', Boolean(khopDieuKien(tuKhoa('Van trượt cho động cơ hơi nước'), tapTuMoTa(VAN.tenHang))));
}

// 4c) Bộ lọc bỏ hết câu của sổ → KHÔNG rơi về câu LLM: còn trường khai theo nhóm thì hỏi trường khai.
{
  const raw = { tenHang: 'Công tắc hành trình dùng cho máy công nghiệp' };
  const o = ketQuaGia('853650', raw);
  o.dossier.hypotheses.push({ chapter: '85', heading4: '8504', subheading6: '850440', confidence: 10 });
  const kq = await voi('on', () => H.apDung(o, { rawAttrs: raw }));
  const o0 = ketQuaGia('853650', raw);
  const kq0 = await voi('on', () => H.apDung(o0, { rawAttrs: raw }));
  check('tiền đề: 853650 (lồng nhiều cấp) không ứng viên khác → nhãn "llm"', kq0.nextAction.canCuCauHoi === 'llm', kq0.hoiTheoSoTay);
  if (batTachTruongKhaiHoi()) {
    check('8536.50 + ứng viên 8504 lạc đề (HS_CHE_DO_GIAM_HOI_THUA=tach-truong-khai): tách trường khai currentRating sang truongKhaiThieu, nhãn "llm" khi giữ câu LLM', kq.nextAction.canCuCauHoi === 'llm' && kq.hoiTheoSoTay.lyDo === 'loc-het-cau-so' && kq.hoiTheoSoTay.boLoc.lacDe >= 1 && kq.hoiTheoSoTay.giuCauLlm === true && (kq.hoiTheoSoTay.truongKhaiThieu || []).some((t) => t.key === 'currentRating') && kq.nextAction.questions.every((q) => q.canCu !== 'truong-khai-nhom'), { cc: kq.nextAction.canCuCauHoi, st: kq.hoiTheoSoTay });
  } else {
    check('8536.50 + ứng viên 8504 lạc đề ("Máy biến áp"): câu bị lọc, còn trường khai → nhãn "truong-khai-nhom", không giữ câu LLM', kq.nextAction.canCuCauHoi === 'truong-khai-nhom' && kq.hoiTheoSoTay.lyDo === 'loc-het-cau-so' && kq.hoiTheoSoTay.boLoc.lacDe >= 1 && kq.nextAction.questions.length > 0 && kq.nextAction.questions.every((q) => q.canCu === 'truong-khai-nhom') && kq.nextAction.ghiChuThem.includes(CAU_LLM[0]), { cc: kq.nextAction.canCuCauHoi, st: kq.hoiTheoSoTay, qs: kq.nextAction.questions.map((q) => q.questionVi) });
  }
}

// 5) Động cơ mới dừng ở NHÓM 4 số → vẫn hỏi phân nhóm 6 số trước.
{
  const kq = await voi('on', () => H.apDung(ketQuaGia('8481'), { rawAttrs: VAN }));
  check('dừng ở 4 số: câu đầu là phân nhóm 6 số; có câu dòng của 848120 (phân nhóm khớp mô tả)', kq.nextAction.canCuCauHoi === 'so-tay' && kq.nextAction.questions[0].loai === 'PHAN_NHOM_6' && kq.nextAction.questions.some((q) => q.loai === 'DONG_8' && q.phanNhom.includes('848120')), kq.nextAction.questions.map((q) => [q.loai, q.phanNhom]));
}

// 6) Rơi về câu LLM (giữ nguyên hành vi cũ) + đánh dấu để đo.
{
  const out = ketQuaGia('999900');
  const kq = await voi('on', () => H.apDung(out, { rawAttrs: VAN }));
  check('nhóm chưa có sổ tay → câu hỏi GIỮ NGUYÊN, canCuCauHoi "llm", lý do ghi rõ', kq.nextAction.canCuCauHoi === 'llm' && JSON.stringify(kq.nextAction.questions) === JSON.stringify(out.nextAction.questions) && JSON.stringify(kq.missing) === JSON.stringify(out.missing) && kq.hoiTheoSoTay.lyDo === 'nhom-chua-co-so-tay' && !('ghiChuThem' in kq.nextAction), kq.hoiTheoSoTay);
  const out8 = ketQuaGia('84818099');
  out8.results[0].duKien = false;
  const kq8 = await voi('on', () => H.apDung(out8, { rawAttrs: VAN }));
  check('mã 8 số đã chốt mà vẫn hỏi → không dựng lại (canCuCauHoi "llm", lyDo ma-8-so)', kq8.nextAction.canCuCauHoi === 'llm' && kq8.hoiTheoSoTay.lyDo === 'ma-8-so' && JSON.stringify(kq8.nextAction.questions) === JSON.stringify(out8.nextAction.questions));
  const review = { status: 'REVIEW', nextAction: { type: 'USER_CONFIRM', optionsHs: ['84818099'] }, results: [{ hs: '84818099' }] };
  check('không phải lượt hỏi (REVIEW) → trả đúng đối tượng cũ', (await voi('on', () => H.apDung(review, { rawAttrs: VAN }))) === review);
  check('đầu vào rỗng → không ném lỗi', (await voi('on', () => H.apDung(null, {}))) === null);
}

// 6b) PR tiếp: nhãn "khong-can-hoi-dong", câu có/không cho dòng tên loại, đường lùi chọn dòng theo chữ biểu thuế.
{
  const gia = (hs, ten) => { const o = ketQuaGia(hs, { tenHang: ten }); o.dossier.product = {}; o.nextAction.questions = [{ attribute: null, questionVi: 'Điện áp cuộn dây?', whereToFind: 'x' }, { attribute: null, questionVi: 'Hãng sản xuất?', whereToFind: 'x' }]; o.missing = ['Điện áp cuộn dây?', 'Hãng sản xuất?']; return o; };
  const chay = (hs, ten) => voi('on', () => H.apDung(gia(hs, ten), { rawAttrs: { tenHang: ten } }));
  // (1) phân nhóm chỉ có MỘT dòng 8 số (3926.10.00), không có câu phân nhóm để hỏi → không phải "rơi về LLM"
  check('tiền đề: 392610 chỉ có 1 dòng 8 số; 830140 phẳng 3 dòng; 853650 lồng nhiều cấp', H.dong8Cua('392610').n8 === 1 && H.dong8Cua('830140').n8 === 3 && H.dong8Cua('830140').phang && !H.dong8Cua('853650').phang, [H.dong8Cua('392610'), H.dong8Cua('830140').n8, H.dong8Cua('853650').phang]);
  const mot = await chay('392610', 'kẹp giấy nhựa');
  if (batTachTruongKhaiHoi()) {
    check('1 dòng 8 số (HS_CHE_DO_GIAM_HOI_THUA=tach-truong-khai): canCuCauHoi "khong-can-hoi-dong" (lyDo mot-dong), giữ câu LLM và tách trường khai polymerType sang truongKhaiThieu', mot.nextAction.canCuCauHoi === 'khong-can-hoi-dong' && mot.hoiTheoSoTay.lyDo === 'mot-dong' && mot.hoiTheoSoTay.giuCauLlm === true && (mot.hoiTheoSoTay.truongKhaiThieu || []).some((t) => t.key === 'polymerType'), { na: mot.nextAction, st: mot.hoiTheoSoTay });
  } else {
    check('1 dòng 8 số: canCuCauHoi "khong-can-hoi-dong" (lyDo mot-dong), không còn câu LLM trong câu hỏi', mot.nextAction.canCuCauHoi === 'khong-can-hoi-dong' && mot.hoiTheoSoTay.lyDo === 'mot-dong' && mot.nextAction.questions.length >= 1 && mot.nextAction.questions.every((q) => q.canCu === 'truong-khai-nhom') && mot.nextAction.ghiChuThem.includes('Điện áp cuộn dây?'), { na: mot.nextAction, st: mot.hoiTheoSoTay });
  }
  const motRong = gia('392610', 'kẹp giấy nhựa'); motRong.missingStructured = [];
  const kqRong = await voi('on', () => H.apDung(motRong, { rawAttrs: { tenHang: 'kẹp giấy nhựa' } }));
  check('1 dòng 8 số + không thiếu trường khai nào: KHÔNG trả ASK_USER rỗng — giữ câu LLM, nhãn vẫn "khong-can-hoi-dong"', kqRong.nextAction.canCuCauHoi === 'khong-can-hoi-dong' && kqRong.hoiTheoSoTay.giuCauLlm === true && JSON.stringify(kqRong.nextAction.questions) === JSON.stringify(motRong.nextAction.questions), kqRong.nextAction);
  // (2) dữ kiện TÊN LOẠI chỉ ở MỘT dòng vẫn hỏi được: Có → dòng đó, Không → phần còn lại
  const khoa = await chay('830140', 'ổ khoá');
  const qKhoa = khoa.nextAction.questions.filter((q) => q.loai === 'DONG_8');
  check('8301.40 (sổ DUYET, tên loại mỗi dòng một kiểu): hỏi "Hàng có phải là …" cho Còng/xích tay và Khóa cửa', khoa.nextAction.canCuCauHoi === 'so-tay' && qKhoa.length === 2 && /Còng, xích tay/.test(qKhoa[0].questionVi) && qKhoa[0].khoa === 'la_83014010' && /Khóa cửa/.test(qKhoa[1].questionVi) && qKhoa.every((q) => q.canCu === 'ranh-gioi-pn6' && /^tax\.830140/.test(q.nguon) && q.options.includes('Chưa rõ') && /không\?$/.test(q.questionVi)), khoa.nextAction.questions);
  const cua = await chay('830140', 'Khóa cửa tay gạt bằng hợp kim kẽm');
  check('8301.40: mô tả đã ghi "Khóa cửa" → máy tự chốt dòng, không hỏi lại "có phải khóa cửa"', !cua.nextAction.questions.some((q) => /có phải là "Khóa cửa"/.test(q.questionVi)), { cc: cua.nextAction.canCuCauHoi, st: cua.hoiTheoSoTay, qs: cua.nextAction.questions.map((q) => q.questionVi) });
  // (3) đường lùi: sổ ranh giới chưa DUYET, phân nhóm phẳng ≤ 6 dòng → MỘT câu chọn dòng theo chữ biểu thuế
  // KHÔNG khoá vào một sổ cụ thể: trạng thái duyệt của sổ ranh giới là dữ liệu SỐNG (22/11: #1531 duyệt 902620 làm ca cũ đỏ
  // trên chính main). Tự chọn lúc chạy một phân nhóm phẳng 2–6 dòng, có đúng một dòng "Loại khác" trần, sổ chưa DUYET.
  // Kho không còn phân nhóm nào như vậy ⇒ BỎ QUA có lý do. Còn ứng viên mà không ứng viên nào ra đường lùi ⇒ ĐỎ (lõi hỏng).
  const laLoaiKhacTran = (t) => /^lo[aạ]i kh[aá]c\s*(\(SEN\))?$/i.test(String(t || '').trim());
  const ungVienLui = [...new Set(Object.keys(require('../lib/data').taxData).filter((c) => /^\d{8}$/.test(c)).map((c) => c.slice(0, 6)))].sort().filter((pn6) => {
    if (loadRanhGioiDuyet(pn6) !== null) return false;
    const d = H.dong8Cua(pn6);
    return d.phang && d.n8 >= 2 && d.n8 <= 6 && d.dong.filter((x) => laLoaiKhacTran(x.tenVi)).length === 1 && d.dong.every((x) => x.tenVi);
  });
  let ap = null; let pnLui = null;
  for (const pn6 of ungVienLui.slice(0, 40)) {
    const k = await chay(pn6, 'hàng thử nghiệm');
    if (k.nextAction.canCuCauHoi === 'bieu-thue' && k.nextAction.questions[0] && k.nextAction.questions[0].loai === 'CHON_DONG_8') { ap = k; pnLui = pn6; break; }
  }
  if (!ungVienLui.length) {
    console.log('SKIP đường lùi "bieu-thue": kho không còn phân nhóm phẳng 2–6 dòng nào có sổ ranh giới chưa DUYET — không có dữ liệu thật để thử (không phải lỗi)');
  } else {
    check(`đường lùi: trong ${Math.min(40, ungVienLui.length)} phân nhóm phẳng sổ chưa DUYET (tự chọn lúc chạy, kho có ${ungVienLui.length}) có ít nhất một ra câu chọn dòng canCu "bieu-thue"`, Boolean(ap), ungVienLui.slice(0, 5));
  }
  if (ap) {
    const qAp = ap.nextAction.questions[0];
    const dong = H.dong8Cua(pnLui).dong;
    check(`${pnLui} (sổ chưa DUYET, ${dong.length} dòng phẳng): một câu chọn dòng, canCu "bieu-thue", nguồn + trích đủ mọi dòng của biểu thuế`, qAp.canCu === 'bieu-thue' && ap.nextAction.questions.filter((q) => q.loai === 'CHON_DONG_8').length === 1 && qAp.nguon.split('|').sort().join('|') === dong.map((x) => `tax.${x.hs}`).sort().join('|') && dong.every((x) => qAp.trich.includes(`${x.hs} ${x.tenVi}`)), qAp);
    check(`${pnLui}: "Loại khác" đặt CUỐI, ghi "không thuộc các loại trên"; có lựa chọn "Chưa rõ"`, qAp.options.length === dong.length + 1 && qAp.options.at(-2) === 'Loại khác (không thuộc các loại trên)' && qAp.options.at(-1) === 'Chưa rõ' && ap.nextAction.questions.length <= 4, qAp.options);
  }
  const mach = await chay('853400', 'bo mạch');
  check('8534.00 (≥ 3 dòng tên loại, phẳng 4 dòng): một câu chọn dòng thay cho ba câu có/không', mach.nextAction.questions.filter((q) => q.loai === 'CHON_DONG_8').length === 1 && !mach.nextAction.questions.some((q) => q.loai === 'DONG_8') && /Loại khác \(không thuộc các loại trên\)$/.test(mach.nextAction.questions[0].options.at(-2)), mach.nextAction.questions.map((q) => [q.loai, q.options]));
  const ct = gia('853650', 'công tắc');
  const kqCt = await voi('on', () => H.apDung(ct, { rawAttrs: { tenHang: 'công tắc' } }));
  check('8536.50 (lồng nhiều cấp gạch, 12 dòng): KHÔNG liệt kê — giữ câu LLM, nhãn "llm"', kqCt.nextAction.canCuCauHoi === 'llm' && kqCt.hoiTheoSoTay.lyDo === 'long-nhieu-cap' && JSON.stringify(kqCt.nextAction.questions) === JSON.stringify(ct.nextAction.questions), kqCt.hoiTheoSoTay);
  check('mọi ca trên: tối đa 4 câu, status/mã không đổi', [mot, khoa, ap, mach, kqCt].filter(Boolean).every((k) => k.nextAction.questions.length <= 4 && k.status === 'NEED_FACTS' && k.results[0].confidence === 60));
}

// 7) Qua ĐỘNG CƠ thật (LLM giả): vòng 2 trả HOI — bật/tắt công tắc cho CÙNG mã, cùng status, cùng số lời LLM.
{
  const R1 = {
    product: { nameVi: 'van điện từ khí nén 5/2', nameEn: '5/2 pneumatic solenoid valve', purpose: 'điều khiển xi lanh khí nén', mechanism: 'điện từ', material: 'nhôm', form: 'hoàn chỉnh', evidence: {} },
    hypotheses: [{ chapter: '84', heading4: '8481', subheading6: '848120', why: 'van truyền động khí nén', confidence: 80 }, { chapter: '84', heading4: '8481', subheading6: '848180', why: 'van khác', confidence: 30 }, { chapter: '84', heading4: '8412', subheading6: '841221', why: 'xi lanh', confidence: 15 }],
    verify: { searchVi: ['van điện từ khí nén'], codes8: ['84812090'], unknowns: CAU_LLM },
  };
  const chay = async (co) => voi(co, async () => {
    script = [JSON.parse(JSON.stringify(R1)), { decision: 'HOI', hs: '848120', confidence: 55, reason: 'thiếu dữ kiện', basis: [], conditions: [], alternatives: [], questions: CAU_LLM.map((q) => ({ fact: q, question: q, whereToFind: 'catalogue' })) }];
    llmCalls = 0;
    process.env.HS_SO_TAY = 'full';
    try { return { out: await classifyLoop({ ...VAN }, {}), llm: llmCalls }; } finally { delete process.env.HS_SO_TAY; }
  });
  const tat = await chay(null);
  const bat = await chay('on');
  const gon = (o) => JSON.stringify({ s: o.status, r: (o.results || []).map((r) => [r.hs, r.confidence, r.hsLevel]), d: o.dossier?.decision, st: o.soTay?.outcome, ms: o.missingStructured, g: (o.engine?.gates || []).map((g) => [g.round, g.hs, g.decision]) });
  check('động cơ: lượt TẮT là NEED_FACTS/ASK_USER với câu của LLM, không có trường mới', tat.out.status === 'NEED_FACTS' && tat.out.nextAction?.type === 'ASK_USER' && !('canCuCauHoi' in tat.out.nextAction) && !('ghiChuThem' in tat.out.nextAction) && !('hoiTheoSoTay' in tat.out) && tat.out.nextAction.questions.some((q) => /Điện áp cuộn dây/.test(q.questionVi)), { s: tat.out.status, na: tat.out.nextAction });
  check('động cơ: BẬT không đổi status / mã / độ tự tin / quyết định / nhật ký cổng', gon(tat.out) === gon(bat.out), `${gon(tat.out)}\n${gon(bat.out)}`);
  check('động cơ: BẬT không thêm lượt LLM', tat.llm === bat.llm && bat.llm >= 1, { tat: tat.llm, bat: bat.llm });
  const qs = bat.out.nextAction?.questions || [];
  check('động cơ (dựng lại lượt thật 21/11 18:27, ra 848120): BẬT → câu theo sổ, không hỏi phân nhóm 84.81, không hỏi van trượt hơi nước, có đường kính trong, không còn "điện áp cuộn dây"', bat.out.results?.[0]?.hs === '848120' && bat.out.nextAction?.canCuCauHoi === 'so-tay' && !qs.some((q) => q.loai === 'PHAN_NHOM_6' || q.loai === 'PHAN_BIET_NHOM') && qs.some((q) => /[Đđ]ường kính trong/.test(q.questionVi)) && !qs.some((q) => /điện áp cuộn dây|Van trượt/i.test(q.questionVi)) && qs.length <= 4, { hs: bat.out.results?.[0]?.hs, cc: bat.out.nextAction?.canCuCauHoi, qs: qs.map((q) => q.questionVi), ly: bat.out.hoiTheoSoTay });
}

// 7b) Vòng 2 KHÔNG RA MÃ NÀO (ca BP-06, máy thật 25/12: 3 trên 6 lượt trả NEEDS_EXPERT, không mã, không câu hỏi). Không có mã thì phải có câu hỏi nếu AI đã
//     nêu điều còn thiếu (ADR-0004, B0); AI lỗi, hết giờ thì vẫn báo như cũ.
{
  const CANH = 'Cánh khuấy bằng thép không gỉ, chỉ dùng cho máy khuấy trộn công nghiệp thuộc nhóm 84.79';
  const r1 = (nhom, unknowns = []) => ({
    product: { nameVi: 'cánh khuấy bằng thép không gỉ', purpose: 'lắp vào máy khuấy trộn', mechanism: 'không áp dụng', material: 'thép không gỉ', form: 'bộ phận', evidence: {} },
    hypotheses: nhom.map((h, i) => ({ chapter: h.slice(0, 2), heading4: h, subheading6: '', why: 'x', confidence: 80 - 20 * i })),
    verify: { searchVi: ['cánh khuấy'], codes8: [], unknowns },
  });
  const r2 = (them = {}) => ({ decision: 'HOI', hs: '', confidence: 30, reason: 'thiếu dữ kiện', basis: [], conditions: [], alternatives: [], questions: [], ...them });
  const chay = (kich, them = {}, opts = {}) => voi('on', async () => {
    script = [...kich]; llmCalls = 0;
    process.env.HS_SO_TAY = 'full';
    try { return { ...(await classifyLoop({ tenHang: CANH, ...them }, { choKhach: true, mic: false, ...opts })), soGoi: llmCalls }; } finally { delete process.env.HS_SO_TAY; }
  });
  const cau = (o) => (o.nextAction.questions || []).map((q) => q.questionVi);
  const khuonHoi = (o) => o.status === 'NEED_FACTS' && o.nextAction.type === 'ASK_USER' && Boolean(o.nextAction.howToAnswerVi) && o.trangThaiPhanLoai === 'CAN_DU_KIEN' && o.results.length === 0 && o.dossier.decision === 'HOI';
  const khongMa = (o) => o.status === 'NEEDS_EXPERT' && o.results.length === 0 && !o.nextAction.questions;

  const hoi = r2({ questions: [
    { question: 'Cánh khuấy có gắn liền trục hay động cơ không?', fact: 'kết cấu', whereToFind: 'ảnh sản phẩm' },
    { question: 'Xác định dòng biểu thuế 8 số cụ thể của nhóm 84.79?', fact: 'dòng 8 số' },
    { fact: 'chỉ dùng cho máy khuấy trộn công nghiệp' },
  ] });
  const a = await chay([r1(['8479', '7326']), hoi, hoi]);
  check('không mã + AI có hỏi: NEED_FACTS đúng khuôn ASK_USER, gửi câu AI hỏi; bỏ câu về biểu thuế và điều khách đã nói', khuonHoi(a) && JSON.stringify(cau(a)) === JSON.stringify(['Cánh khuấy có gắn liền trục hay động cơ không?']) && a.nextAction.questions[0].whereToFind === 'ảnh sản phẩm' && a.missing[0] === cau(a)[0], { s: a.status, q: cau(a), m: a.missing });
  check('không mã + AI có hỏi: không thêm lượt gọi AI (vòng 1, vòng 2, một vòng sửa)', a.soGoi === 3, a.soGoi);
  // 9 trong 71 lượt ERP ra rỗng (05/12 tới 25/12, #3236): AI có nêu câu hỏi, không nêu mã, chỉ quên ghi `decision`.
  const quen = (x) => { const { decision: _, ...con } = r2(x); return con; };
  const canhBao = console.warn; const nhatKy = []; console.warn = (...x) => nhatKy.push(x.join(' '));
  process.env.HS_GON_DAU_RA = 'false'; // không kiểm khoá trong chuỗi gọi, như đường Gemini của máy thật: gói lệch tới thẳng vòng chốt mã
  const lech = []; for (const goi of ['CHỮ KHÁCH 0312345678', 42, true, { CONG_TY_ABC: 'CHỮ KHÁCH', hs: '1' }]) lech.push(await chay([r1(['8479', '7326']), goi, r2({ decision: 'CHOT', hs: '84799090', confidence: 90 })]));
  delete process.env.HS_GON_DAU_RA; console.warn = canhBao;
  check('AI trả một chuỗi, một số hay gói thiếu decision rồi mới đúng khuôn: hỏi lại và ra mã; không lộ chữ trong gói ra nhật ký hay phản hồi', lech.every((o) => o.results[0]?.hs === '84799090' && o.soGoi === 3) && nhatKy.filter((x) => x.includes('thiếu decision')).length === 4 && !/CHỮ KHÁCH|CONG_TY/.test(JSON.stringify([nhatKy, lech])), [lech.map((o) => [o.status, o.results[0]?.hs, o.soGoi]), nhatKy]);
  const q1 = await chay([r1(['8479', '7326']), ...Array(4).fill(quen({ questions: hoi.questions }))]);
  check('AI nêu câu hỏi, không nêu mã, quên ghi decision: vẫn là hỏi khách', khuonHoi(q1) && cau(q1).length === 1, { s: q1.status, q: cau(q1), d: q1.dossier?.decision });
  const q2 = await chay([r1(['8479', '7326'], ['Công suất']), ...Array(4).fill(quen())]);
  const q3 = await chay([r1(['8479', '7326']), ...Array(4).fill(quen({ hs: '84799090', questions: hoi.questions }))]);
  check('CA NGƯỢC: gói rỗng thì không thành câu hỏi; gói có mã mà thiếu decision thì không tự coi là hỏi khách', khongMa(q2) && q3.dossier?.decision !== 'HOI', [q2.status, q2.nextAction, q3.status, q3.dossier?.decision]);
  const maLa = { ...hoi, decision: 'CHOT', hs: '99999999', confidence: 90 };
  const b = await chay([r1(['8479', '7326']), maLa, maLa]);
  check('mã AI đưa không có trong biểu, bị cổng loại hết: vẫn hỏi câu AI đã hỏi', khuonHoi(b) && cau(b).length === 1, { s: b.status, q: cau(b) });
  const dk = r2({ conditions: [{ fact: 'Đường kính cánh khuấy', status: 'UNKNOWN', evidence: '' }, { fact: 'Hàng không phải máy hoàn chỉnh', status: 'UNKNOWN', evidence: '' }, { fact: 'Bằng thép không gỉ', status: 'MET', evidence: 'thép không gỉ' }] });
  const c = await chay([r1(['8479', '7326']), dk, dk]);
  check('AI chỉ ghi điều chưa rõ: hỏi đúng điều đó, không hỏi câu phủ định, không hỏi điều đã đạt', khuonHoi(c) && JSON.stringify(cau(c)) === JSON.stringify(['Cần xác nhận: Đường kính cánh khuấy']), cau(c));
  const e = await chay([r1(['8479', '7326'], ['Công suất động cơ của máy khuấy', 'Hàng thuộc nhóm 84.79 hay 73.26']), r2(), r2()]);
  check('vòng 2 không nêu gì: hỏi điều vòng 1 ghi là hồ sơ chưa nói, bỏ chuyện chọn nhóm', khuonHoi(e) && JSON.stringify(cau(e)) === JSON.stringify(['Cần xác nhận: Công suất động cơ của máy khuấy']), cau(e));
  const het = await chay([r1(['8479', '7326']), r2(), r2()]);
  check('không còn gì để hỏi: chuyển người xem và nói rõ khách cần gửi thêm gì', khongMa(het) && het.nextAction.type === 'HUMAN_REVIEW' && /Cần gửi thêm: .*chất liệu, công dụng/u.test(het.nextAction.reasonVi) && /Cần gửi thêm: /u.test(het.missing.join()), het.nextAction);
  const loi = await chay([r1(['8479', '7326'], ['Công suất']), new Error('429 quota exceeded'), new Error('429 quota exceeded')]);
  check('AI lỗi hoặc hết hạn mức ở vòng 2: vẫn báo thử lại, không thành câu hỏi', khongMa(loi) && loi.nextAction.type === 'RETRY' && loi.nextAction.reasonCode === 'ENGINE_TIMEOUT', loi.nextAction);
  const loiSau = await chay([r1(['8479', '7326'], ['Công suất']), maLa, ...Array(4).fill(new Error('timeout'))]);
  check('vòng sửa lỗi sau khi mã bị loại: giữ lời báo như cũ, không thành câu hỏi', khongMa(loiSau), loiSau.nextAction);
  // Có mã 6 số nhưng cổng chặn, AI không hỏi gì: lý do chặn không được gửi khách như một câu hỏi. Thử cả khi không có câu của sổ thay vào (cờ tắt).
  const biChan = r2({ hs: '84799099', decision: 'HOI' });
  const chan = await voi(null, async () => { script = [r1(['8479']), biChan, biChan]; return classifyLoop({ tenHang: CANH }, { choKhach: true, mic: false }); });
  check('mã bị chặn, AI không hỏi: có câu hỏi thật, lý do chặn chỉ nằm ở missing', chan.status === 'NEED_FACTS' && cau(chan).length > 0 && !cau(chan).some((x) => /Chưa chốt được/u.test(x)) && chan.missing.some((x) => /^Chưa chốt được/u.test(x)), { q: cau(chan), m: chan.missing });
  // AI bảo phải hỏi mà không nêu câu nào, mã 8 số có thật và không bị chặn: đã báo cần hỏi thì phải có câu để hỏi.
  const coMa = r2({ hs: '84799090', decision: 'HOI' });
  const rong = await voi(null, async () => { script = [r1(['8479']), coMa, coMa]; return classifyLoop({ tenHang: 'Cánh khuấy inox' }, { choKhach: true, mic: false }); });
  check('AI bảo hỏi mà không nêu câu nào, đã có mã: hỏi trường khai còn thiếu', rong.status === 'NEED_FACTS' && rong.results[0]?.hs === '84799090' && cau(rong).length > 0, { s: rong.status, hs: rong.results.map((r) => r.hs), q: cau(rong) });
  const r1KhongChatLieu = r1(['8479']); r1KhongChatLieu.product.material = '';
  const hoiLai = async (them) => cau(await chay([r1KhongChatLieu, coMa, coMa], { tenHang: 'Cánh khuấy', ...them })).filter((x) => /Vật liệu chính|Công dụng cụ thể/u.test(x)).length;
  check('câu dự phòng không hỏi lại vật liệu, công dụng khách đã nói; ca ngược: chưa nói thì hỏi', await hoiLai({ specs: 'inox 304, lắp vào máy khuấy trộn' }) === 0 && await hoiLai({}) === 2, [await hoiLai({ specs: 'inox 304, lắp vào máy khuấy trộn' }), await hoiLai({})]);
  const duTruong = (rong.missingStructured || []).map((f) => ({ key: f.key, valueVi: 'đã gửi' }));
  const khongCau = async (them, opts) => cau(await chay([r1(['8479']), coMa, coMa], { tenHang: 'Cánh khuấy inox', ...them }, opts)).length === 0;
  check('khách đã gửi đủ mọi trường khai, hay đã hỏi đủ lượt: không hỏi thêm câu chung chung; ca ngược: chưa gửi thì hỏi', duTruong.length > 0 && await khongCau({ facts: duTruong }) && await khongCau({}, { hetLuotHoi: true }) && !(await khongCau({})), duTruong);
  check('câu dự phòng không hỏi lại trường khách đã đáp trong facts', await hoiLai({ facts: [{ key: 'congDung', valueVi: 'khuấy sơn' }, { key: 'chatLieu', valueVi: 'thép' }] }) === 0);

  // Khách đáp mà AI vẫn không ra mã: chỉ bỏ đúng câu khách đã đáp (facts chép câu hỏi vào labelVi). Ô mô tả có chữ, hay đáp một câu khác, không phải là đã đáp câu này.
  const TRON = 'Máy khuấy trộn dùng để trộn vật liệu gì?'; const TRUC = 'Cánh khuấy có gắn liền trục không?';
  const hai = r2({ questions: [{ question: TRON }, { question: TRUC }] });
  const dap = (cauHoi, valueVi, key = '') => ({ key, labelVi: cauHoi, valueVi });
  const hoiKhi = async (them, opts) => cau(await chay([r1(['8479', '7326'], ['Công suất động cơ']), hai, hai], them, opts));
  check('khách đáp một câu: chỉ hỏi câu còn lại', JSON.stringify([await hoiKhi({ facts: [dap(`Em chưa rõ ý này: ${TRUC}`, 'có')] }), await hoiKhi({ facts: [dap(TRON, 'sơn', 'congDung')] })]) === JSON.stringify([[TRON], [TRUC]]));
  check('ô mô tả có chữ, trường khác khách gửi, câu bỏ trống: vẫn hỏi đủ hai câu', ([await hoiKhi({ congDung: 'lắp vào máy khuấy trộn', chatLieu: 'thép không gỉ' }), await hoiKhi({ facts: [dap('Công dụng', 'khuấy sơn', 'congDung'), dap(TRUC, ' ')] })].every((q) => q.length === 2)));
  const dapHet = await chay([r1(['8479', '7326'], ['Công suất động cơ']), hai, hai], { facts: [dap(TRON, 'sơn'), dap(TRUC, 'có'), dap('Cần xác nhận: Công suất động cơ', '5 kW')] });
  check('khách đáp hết điều AI nêu: chuyển người xem, giữ lời báo cũ, không hỏi lại', khongMa(dapHet) && !/Cần gửi thêm/u.test(JSON.stringify([dapHet.nextAction, dapHet.missing])), dapHet.nextAction);
  const DAI = `Cánh khuấy này lắp vào máy khuấy loại nào, ${'dung tích bồn, số vòng quay, kiểu cánh, '.repeat(4)}và dùng để trộn vật liệu gì?`;
  const hoiDai = r2({ questions: [{ question: DAI }] });
  check('ERP cắt câu hỏi ở 160 ký tự: vẫn nhận ra là câu đã đáp', DAI.length > 170 && khongMa(await chay([r1(['8479', '7326']), hoiDai, hoiDai], { facts: [{ key: 'khachTuKhai1', labelVi: DAI.slice(0, 160), valueVi: 'máy 200 lít, trộn sơn' }] })) && khuonHoi(await chay([r1(['8479', '7326']), hoiDai, hoiDai], { facts: [{ key: 'khachTuKhai1', labelVi: 'Cánh khuấy', valueVi: 'x' }] })));
  const hetLuot = await chay([r1(['8479', '7326']), hai, hai], {}, { hetLuotHoi: true });
  check('đã hỏi đủ lượt mà chưa ra mã: thôi hỏi, chuyển người xem', khongMa(hetLuot), hetLuot.nextAction);
  // Cửa ra: chưa có mã thì không bỏ câu của AI chỉ vì ô mô tả có chữ; có mã thì lọc như cũ.
  const { ganHopDongCauHoi } = require('../lib/hop-dong-cau-hoi.js');
  const quaCua = (results) => ganHopDongCauHoi({ status: 'NEED_FACTS', results, nextAction: { questions: [{ attribute: null, questionVi: TRON }, { attribute: null, questionVi: TRUC }] } }, { attrs: { congDung: 'lắp vào máy khuấy trộn' } }).nextAction.questions.map((q) => q.questionVi);
  check('cửa ra: chưa có mã giữ đủ hai câu; ca ngược, có mã thì bỏ câu về ô đã có', quaCua([]).length === 2 && JSON.stringify(quaCua([{ hs: '84799090' }])) === JSON.stringify([TRUC]), [quaCua([]), quaCua([{ hs: '84799090' }])]);
  // Đủ bốn hồ sơ khác nhau cho cùng một tên hàng thì thôi hỏi, dù khách thêm ô mới hay viết lại ô cũ; gửi lại y nguyên không tính.
  const { dauHoSo, hetLuotHoi, ghiNhoLuotHoi, layNhoLuotHoi, tomTatPhanHoiLuot } = require('../lib/doc-tra-loi-bo-sung.js');
  const dem = (ten, ...hoSo) => { for (const h of hoSo.slice(0, -1)) ghiNhoLuotHoi(ten, { status: 'NEED_FACTS', results: [], nextAction: { questions: [{ questionVi: TRON }] } }, [], dauHoSo(h)); return hetLuotHoi([], layNhoLuotHoi(ten), dauHoSo(hoSo.at(-1))); };
  const viet = (...ds) => ds.map((moTa) => ({ tenHang: 'cánh khuấy', customerDescription: moTa }));
  check('đếm lượt hỏi: hồ sơ thứ năm thì hết, kể cả khách chỉ viết lại một ô; bốn hồ sơ, hay gửi lại y nguyên thì chưa', dem('k1', ...viet('a', 'b', 'c', 'd', 'e')) && !dem('k2', ...viet('a', 'b', 'c', 'd')) && !dem('k3', ...viet('a', 'a', 'a', 'a', 'a', 'a')) && !dem('k4', ...viet('a', 'b', 'c', 'd', 'd')));
  const luot = (q, hs = '') => tomTatPhanHoiLuot({ status: 'NEED_FACTS', results: hs ? [{ hs }] : [], nextAction: { questions: [q] } });
  check('đếm lượt hỏi qua "| Bổ sung:": chỉ câu ngoài sổ; câu chọn dòng của sổ không tính', hetLuotHoi([luot({ questionVi: TRON }), luot({ questionVi: TRUC }), luot({ questionVi: TRUC }), luot({ questionVi: 'Điện áp?', khoa: 'voltage', loai: 'TRUONG_KHAI' }, '85015229')], null, '') && !hetLuotHoi(Array(4).fill(luot({ questionVi: 'Hàng thuộc loại nào?', khoa: 'phan_nhom_4011', loai: 'PHAN_NHOM_6' }, '4011')), null, ''));
  check('câu bị bỏ thì bỏ cả câu, câu giữ thì giữ nguyên chữ', JSON.stringify(cau(await chay([r1(['8479', '7326']), ...Array(2).fill(r2({ questions: [{ question: 'Mã hàng 847130 trên tem là gì?' }, { question: '84799090 đúng không?' }, { question: 'Mã hs là gì' }] }))]))) === JSON.stringify(['Mã hàng 847130 trên tem là gì?']));
  const noiRoi = r2({ conditions: [{ fact: 'Đường kính 300 mm', status: 'UNKNOWN', evidence: '' }] });
  check('điều khách nói trong facts cũng là lời khách', khongMa(await chay([r1(['8479', '7326']), noiRoi, noiRoi], { facts: [{ key: 'ghiChu', labelVi: 'Ghi chú', valueVi: 'đường kính 300 mm' }] })) && khuonHoi(await chay([r1(['8479', '7326']), noiRoi, noiRoi])));

  // JSON vòng 2 hỏng ở cả lượt gọi lẫn lượt lùi là AI lỗi.
  for (const hong of [{}, [], null]) check(`JSON vòng 2 hỏng (${JSON.stringify(hong)}): không thành câu hỏi khách`, khongMa(await chay([r1(['8479', '7326'], ['Công suất động cơ']), ...Array(6).fill(hong)])));

  // Chuyện xếp mã không gửi khách; số thật của hàng thì giữ.
  const { cauKhiChuaCoMa } = require('../lib/so-tay-cau-hoi.js');
  const lot = ['Hàng thuộc dòng 8 số nào?', 'Hàng thuộc phân nhóm 6 số nào?', 'Hàng thuộc Chương 73 hay Chương 84?', 'Máy chính thuộc 8474, 8479 hay 8438?', 'Máy chủ là 84.74 hay 84.79', 'Mã 847990 hay 847982', 'Theo Phần XVI thì là bộ phận gì?', 'Mã HS cũ là gì?', 'Cần xác định rõ'].filter((x) => cauKhiChuaCoMa(x, ''));
  check('câu nhắc chuyện xếp mã hoặc không còn nghĩa thì bỏ', !lot.length, lot);
  const that = ['Điện áp 220 hay 380 V?', 'Bu lông M8 hay M10?', 'Thép 304 hay 316?', 'Vòng bi 6205 hay 6206?', 'Đường kính 30.05 mm hay 40.10 mm?', 'Chương trình điều khiển có sẵn không?', 'Thành phần hợp kim', 'Độ dày cánh'].filter((x) => cauKhiChuaCoMa(x, '') !== x);
  check('ca ngược: số thật và chữ thường của hàng thì giữ nguyên câu', !that.length, that);
  const la = r2({ questions: [{ question: 'Đường kính cánh khuấy là bao nhiêu?', whereToFind: 'Chú giải 2(b) Phần XVI, nhóm 84.79' }, { question: { a: 1 }, thieu: 'công suất máy' }, 7] });
  const oLa = await chay([r1(['8479', '7326']), la, la]);
  check('ô chỉ dẫn nhắc chú giải thì bỏ ô, phần tử không phải chuỗi thì lấy trường chữ của nó', JSON.stringify(cau(oLa)) === JSON.stringify(['Đường kính cánh khuấy là bao nhiêu?', 'Cần xác nhận: công suất máy']) && oLa.nextAction.questions[0].whereToFind === undefined, oLa.nextAction.questions);
}

// 8) OZV-2037: ca khách thực địa «bộ tản nhiệt, model 65k-50l, chất liệu hợp kim» (dừng 870891, ứng viên 8708 / 8419 / 7604)
//    sinh đủ câu phân biệt nhóm 4 số có căn cứ chú giải (87.08 ↔ 84.19 và 76.04 ↔ 87.08) + câu dòng 8 số 870891, kèm ca ngược.
{
  const moTa = 'bộ tản nhiệt, model 65k-50l, chất liệu hợp kim';
  const out65k = {
    status: 'NEED_FACTS',
    results: [{ hs: '870891', confidence: 45, hsLevel: 6 }],
    nextAction: {
      type: 'ASK_USER',
      questions: [
        { attribute: null, questionVi: 'Hàng được lắp cho xe cơ giới, máy công nghiệp hay thiết bị sưởi/làm mát cụ thể' },
        { attribute: null, questionVi: 'Hàng là bộ phận/linh kiện của máy khác hay là hàng hoàn chỉnh?' },
      ],
    },
    dossier: {
      product: { nameVi: 'Bộ tản nhiệt', material: 'hợp kim', model: '65K-50L' },
      hypotheses: [
        { chapter: '87', heading4: '8708', subheading6: '870891', confidence: 45 },
        { chapter: '84', heading4: '8419', subheading6: '841950', confidence: 35 },
        { chapter: '76', heading4: '7604', subheading6: '760429', confidence: 15 },
      ],
    },
    missingStructured: [],
  };
  const kq65k = await voi('on', () => H.apDung(out65k, { rawAttrs: { tenHang: moTa } }));
  const qs65k = kq65k.nextAction?.questions || [];
  const pb65k = qs65k.filter((q) => q.loai === 'PHAN_BIET_NHOM');
  check('OZV-2037 (thuận): bộ tản nhiệt 65k-50l dừng 870891 → có 2 câu PHAN_BIET_NHOM (87.08↔84.19 và 76.04↔87.08) + 1 câu DONG_8 có đủ canCu/nguon/trich',
    kq65k.nextAction?.canCuCauHoi === 'so-tay'
    && pb65k.length === 2
    && pb65k.some((q) => q.canCu === 'so-tay' && q.nguon === 'phan87.phan' && q.khoa.includes('8419'))
    && pb65k.some((q) => q.canCu === 'so-tay' && q.nguon === 'phan76.phan' && q.khoa.includes('7604'))
    && qs65k.some((q) => q.loai === 'DONG_8' && q.canCu === 'ranh-gioi-pn6' && q.nguon === 'tieuDe.870891'),
    qs65k);

  const pbNguoc = H.cauPhanBietNhom('8708', ['8708', '8419', '7604'], 'má phanh đĩa trước dùng cho xe ô tô con');
  check('OZV-2037 (ngược): mô tả "má phanh đĩa trước" không chạm "bộ tản nhiệt" → không hỏi oan câu phân biệt bộ tản nhiệt',
    !pbNguoc.some((q) => /Bộ tản nhiệt/i.test(q.questionVi)),
    pbNguoc);
}

// 9) OZV-2072: headingHints 8419/8708/7604 cho «bộ tản nhiệt». Tên này có nhiều cách đọc; món thật 65K-50L là bộ phận máy ép mếch, nhóm 84.51
// (data/thuc-the/84.jsonl), nên không ghim một mã đứng đầu: chỉ đòi các cách đọc cùng có mặt và nhôm lá 76.06 không chiếm chỗ đầu.
{
  const { expandSearchQuery } = require('../lib/search-query-expand.js');
  const { searchCandidates } = require('../lib/search-utils.js');
  const moTaNhieu = 'bộ tản nhiệt, model 65k-50l, chất liệu hợp kim nhôm';
  const hints = expandSearchQuery(moTaNhieu).headingHints || [];
  check('OZV-2072: expandSearchQuery(bộ tản nhiệt… hợp kim nhôm).headingHints có 8419, 8708, 7604',
    hints.includes('8419') && hints.includes('8708') && hints.includes('7604'),
    hints);
  const top10 = searchCandidates(moTaNhieu, { topCandidates: 10 }).map((c) => c.hsCode);
  check('OZV-2072: searchCandidates top-10 có đủ 8708, 8451, 8419 và 76.06 không đứng đầu',
    ['8708', '8451', '8419'].every((n) => top10.some((hs) => hs.startsWith(n))) && !top10[0].startsWith('7606'),
    top10);
}

// 10) OZV-2090: cạnh loại trừ 2 chiều 90.26 ↔ 90.30 cho câu thực địa «đồng hồ đo áp, đo dòng, chống mất pha , 3pha -380v»
{
  const moTa = 'đồng hồ đo áp, đo dòng, chống mất pha , 3pha -380v';
  const pb9030 = H.cauPhanBietNhom('9030', ['9030', '9026'], moTa);
  check('OZV-2090 (thuận 9030 → 9026): 9030 đứng đầu với [9030, 9026] sinh câu PHAN_BIET_NHOM từ nhom9030.nhom sang 90.26',
    pb9030.length === 1
    && pb9030[0].loai === 'PHAN_BIET_NHOM'
    && pb9030[0].canCu === 'so-tay'
    && pb9030[0].nguon === 'nhom9030.nhom'
    && pb9030[0].key.includes('9026')
    && pb9030[0].key.includes('9030')
    && Boolean(pb9030[0].trich),
    pb9030);

  const pb9026 = H.cauPhanBietNhom('9026', ['9026', '9030'], moTa);
  check('OZV-2090 (thuận 9026 → 9030): 9026 đứng đầu với [9026, 9030] sinh câu PHAN_BIET_NHOM từ nhom9026.nhom sang 90.30',
    pb9026.length === 1
    && pb9026[0].loai === 'PHAN_BIET_NHOM'
    && pb9026[0].canCu === 'so-tay'
    && pb9026[0].nguon === 'nhom9026.nhom'
    && pb9026[0].key.includes('9030')
    && pb9026[0].key.includes('9026')
    && Boolean(pb9026[0].trich),
    pb9026);

  const doi1 = 'máy hiện sóng số 100MHz';
  const doi2 = 'cảm biến đo mức nước siêu âm';
  const kqDoi1 = [...H.cauPhanBietNhom('9030', ['9030', '9026'], doi1), ...H.cauPhanBietNhom('9026', ['9026', '9030'], doi1)];
  const kqDoi2 = [...H.cauPhanBietNhom('9026', ['9026', '9030'], doi2), ...H.cauPhanBietNhom('9030', ['9030', '9026'], doi2)];
  check('OZV-2090 (đối chứng): "máy hiện sóng số 100MHz" và "cảm biến đo mức nước siêu âm" không hỏi oan 90.26 ↔ 90.30',
    kqDoi1.length === 0 && kqDoi2.length === 0,
    { kqDoi1, kqDoi2 });
}

// 11) OZV-2108: cạnh loại trừ 2 chiều 84.77 ↔ 84.22 cho ca 10 tầng 4 số «Máy đúc thổi túi cột khí / None / Thổi khí nén vào túi tạo xốp cột khí»
{
  const moTa = 'Máy đúc thổi túi cột khí / None / Thổi khí nén vào túi tạo xốp cột khí';
  const pb8477 = H.cauPhanBietNhom('8477', ['8477', '8422'], moTa);
  check('OZV-2108 (thuận 8477 → 8422): 8477 đứng đầu với [8477, 8422] sinh câu PHAN_BIET_NHOM từ nhom8477.nhom sang 84.22',
    pb8477.length === 1
    && pb8477[0].loai === 'PHAN_BIET_NHOM'
    && pb8477[0].canCu === 'so-tay'
    && pb8477[0].nguon === 'nhom8477.nhom'
    && pb8477[0].key.includes('8422')
    && pb8477[0].key.includes('8477')
    && Boolean(pb8477[0].trich),
    pb8477);

  const pb8422 = H.cauPhanBietNhom('8422', ['8422', '8477'], moTa);
  check('OZV-2108 (thuận 8422 → 8477): 8422 đứng đầu với [8422, 8477] sinh câu PHAN_BIET_NHOM từ nhom8422.nhom sang 84.77',
    pb8422.length === 1
    && pb8422[0].loai === 'PHAN_BIET_NHOM'
    && pb8422[0].canCu === 'so-tay'
    && pb8422[0].nguon === 'nhom8422.nhom'
    && pb8422[0].key.includes('8477')
    && pb8422[0].key.includes('8422')
    && Boolean(pb8422[0].trich),
    pb8422);

  const doi1 = 'máy rửa bát đĩa dùng trong gia đình';
  const doi2 = 'máy làm sạch hoặc làm khô chai lọ thủy tinh';
  const kqDoi1 = [...H.cauPhanBietNhom('8477', ['8477', '8422'], doi1), ...H.cauPhanBietNhom('8422', ['8422', '8477'], doi1)];
  const kqDoi2 = [...H.cauPhanBietNhom('8422', ['8422', '8477'], doi2), ...H.cauPhanBietNhom('8477', ['8477', '8422'], doi2)];
  check('OZV-2108 (đối chứng): "máy rửa bát đĩa dùng trong gia đình" và "máy làm sạch hoặc làm khô chai lọ thủy tinh" không hỏi oan 84.77 ↔ 84.22',
    kqDoi1.length === 0 && kqDoi2.length === 0,
    { kqDoi1, kqDoi2 });
}


// 12) OZV-2115 — cạnh loại trừ 2 chiều 73.18 <-> 83.02 cho ca 130 tầng 4 số «Ốc thăng bằng / thép không gỉ / None»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const qOc = 'Ốc thăng bằng / thép không gỉ / None';
  // test-isolate tạo data/so-tay/ chỉ với 9026/8536 → dataReadPath('so-tay') trỏ tmp;
  // docSoTay() chỉ thấy các tệp trong tmp. Chép 7318/8302 vào isolate rồi dựng lại bảng cạnh.
  for (const nh of ['7318', '8302']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st7318 = loadSoTay('7318');
  const st8302 = loadSoTay('8302');
  const lt7318 = (st7318?.loaiTru || []).find((x) => x.sangNhom === '8302');
  const lt8302 = (st8302?.loaiTru || []).find((x) => x.sangNhom === '7318');
  check('OZV-2115 (căn cứ): sổ tay 7318 và 8302 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt7318 &&
        lt7318.canCuLoaiTru?.nguon === 'nhom8302.nhom' &&
        S.checkItem('loaiTru', lt7318, S.sourcesFor('7318'), '7318') === null
    ) &&
      Boolean(
        lt8302 &&
          lt8302.canCuLoaiTru?.nguon === 'nhom7318.nhom' &&
          S.checkItem('loaiTru', lt8302, S.sourcesFor('8302'), '8302') === null
      ),
    { lt7318, lt8302 });

  const c5Tu7318 = D.canhTu('7318', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '8302');
  const c5Tu8302 = D.canhTu('8302', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '7318');
  const mrTu7318 = D.moRongUngVien(['7318'], qOc);
  const mrTu8302 = D.moRongUngVien(['8302'], qOc);
  check('OZV-2115 (đồ thị 2 chiều): bảng cạnh C5 7318↔8302 và moRongUngVien kéo 2 chiều cho ca 130',
    c5Tu7318.length >= 1 &&
      c5Tu8302.length >= 1 &&
      mrTu7318.some((x) => x.nhom === '8302') &&
      mrTu8302.some((x) => x.nhom === '7318'),
    { c5Tu7318: c5Tu7318.length, c5Tu8302: c5Tu8302.length, mrTu7318, mrTu8302 });

  const pb7318 = H.cauPhanBietNhom('7318', ['7318', '8302'], qOc);
  check('OZV-2115 (thuận 7318 → 8302): 7318 đứng đầu với [7318, 8302] sinh câu PHAN_BIET_NHOM từ phan73.phan sang 83.02',
    pb7318.length === 1
    && pb7318[0].loai === 'PHAN_BIET_NHOM'
    && pb7318[0].canCu === 'so-tay'
    && pb7318[0].nguon === 'phan73.phan'
    && pb7318[0].key.includes('8302')
    && pb7318[0].key.includes('7318'),
    pb7318);

  const pb8302 = H.cauPhanBietNhom('8302', ['8302', '7318'], qOc);
  check('OZV-2115 (thuận 8302 → 7318): 8302 đứng đầu với [8302, 7318] sinh câu PHAN_BIET_NHOM từ ch83.chuong sang 73.18',
    pb8302.length === 1
    && pb8302[0].loai === 'PHAN_BIET_NHOM'
    && pb8302[0].canCu === 'so-tay'
    && pb8302[0].nguon === 'ch83.chuong'
    && pb8302[0].key.includes('7318')
    && pb8302[0].key.includes('8302'),
    pb8302);

  const dcBanLe7318 = H.cauPhanBietNhom('7318', ['7318', '8302'], 'Bản lề cửa gỗ bằng thép');
  const dcBanLe8302 = H.cauPhanBietNhom('8302', ['8302', '7318'], 'Bản lề cửa gỗ bằng thép');
  const dcBuLong7318 = H.cauPhanBietNhom('7318', ['7318', '8302'], 'Bu lông M8 bằng thép không gỉ dùng bắt mặt bích');
  const dcBuLong8302 = H.cauPhanBietNhom('8302', ['8302', '7318'], 'Bu lông M8 bằng thép không gỉ dùng bắt mặt bích');
  const dcThanhTreo7318 = H.cauPhanBietNhom('7318', ['7318', '8302'], 'Thanh treo rèm cửa bằng thép');
  const dcThanhTreo8302 = H.cauPhanBietNhom('8302', ['8302', '7318'], 'Thanh treo rèm cửa bằng thép');
  check('OZV-2115 (đối chứng): bản lề cửa, bu lông M8 và thanh treo rèm không hỏi oan 73.18 ↔ 83.02',
    dcBanLe7318.length === 0 &&
      dcBanLe8302.length === 0 &&
      dcBuLong7318.length === 0 &&
      dcBuLong8302.length === 0 &&
      dcThanhTreo7318.length === 0 &&
      dcThanhTreo8302.length === 0 &&
      !D.moRongUngVien(['7318'], 'Bản lề cửa gỗ bằng thép').some((x) => x.nhom === '8302') &&
      !D.moRongUngVien(['8302'], 'Bu lông M8 bằng thép không gỉ dùng bắt mặt bích').some((x) => x.nhom === '7318'),
    { dcBanLe7318, dcBanLe8302, dcBuLong7318, dcBuLong8302, dcThanhTreo7318, dcThanhTreo8302 });
}

// 13) OZV-2142 — cạnh loại trừ 2 chiều 61.03 <-> 61.11 cho ca 176 tầng 4 số «Bộ quần áo trẻ em / dệt kim cotton 90%, polyester 5% / None»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q176 = 'Bộ quần áo trẻ em / dệt kim cotton 90%, polyester 5% / None';
  for (const nh of ['6103', '6104', '6111']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st6103 = loadSoTay('6103');
  const st6111 = loadSoTay('6111');
  const lt6103 = (st6103?.loaiTru || []).find((x) => x.sangNhom === '6111');
  const lt6111 = (st6111?.loaiTru || []).find((x) => x.sangNhom === '6103');
  check('OZV-2142 (căn cứ): sổ tay 6103 và 6111 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt6103 &&
        lt6103.nguon === 'ch61.chuong' &&
        lt6103.canCuLoaiTru?.nguon === 'nhom6111.nhom' &&
        S.checkItem('loaiTru', lt6103, S.sourcesFor('6103'), '6103') === null
    ) &&
      Boolean(
        lt6111 &&
          lt6111.nguon === 'nhom6111.nhom' &&
          lt6111.canCuLoaiTru?.nguon === 'nhom6103.nhom' &&
          S.checkItem('loaiTru', lt6111, S.sourcesFor('6111'), '6111') === null
      ) &&
      lt6103.dieuKien !== lt6111.dieuKien,
    { lt6103, lt6111 });

  const c5Tu6103 = D.canhTu('6103', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6111');
  const c5Tu6111 = D.canhTu('6111', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6103');
  const mrTu6103 = D.moRongUngVien(['6103'], q176);
  const mrTu6111 = D.moRongUngVien(['6111'], q176);
  check('OZV-2142 (đồ thị 2 chiều): bảng cạnh C5 6103↔6111 và moRongUngVien kéo 2 chiều cho ca 176',
    c5Tu6103.length >= 1 &&
      c5Tu6111.length >= 1 &&
      mrTu6103.some((x) => x.nhom === '6111') &&
      mrTu6111.some((x) => x.nhom === '6103'),
    { c5Tu6103: c5Tu6103.length, c5Tu6111: c5Tu6111.length, mrTu6103, mrTu6111 });

  const ht2 = phanTichHoiTruoc4So({ moTa: q176, ungVien: ['6103', '6111'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q176, ungVien: ['6103', '6104', '6111'] });
  check('OZV-2142 (phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [6103, 6111] và [6103, 6104, 6111] trên ca 176',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 6103 (') && ht2.dapAnDieuKien.includes('→ nhóm 6111 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      ['6103', '6104', '6111'].every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien });

  const pb6103 = H.cauPhanBietNhom('6103', ['6103', '6111'], q176);
  check('OZV-2142 (thuận 6103 → 6111): 6103 đứng đầu với [6103, 6111] sinh câu PHAN_BIET_NHOM từ ch61.chuong sang 61.11',
    pb6103.length === 1 &&
      pb6103[0].loai === 'PHAN_BIET_NHOM' &&
      pb6103[0].canCu === 'so-tay' &&
      pb6103[0].nguon === 'ch61.chuong' &&
      pb6103[0].key.includes('6111') &&
      pb6103[0].key.includes('6103'),
    pb6103);

  const pb6111 = H.cauPhanBietNhom('6111', ['6111', '6103'], q176);
  check('OZV-2142 (thuận 6111 → 6103): 6111 đứng đầu với [6111, 6103] sinh câu PHAN_BIET_NHOM từ nhom6111.nhom sang 61.03',
    pb6111.length === 1 &&
      pb6111[0].loai === 'PHAN_BIET_NHOM' &&
      pb6111[0].canCu === 'so-tay' &&
      pb6111[0].nguon === 'nhom6111.nhom' &&
      pb6111[0].key.includes('6103') &&
      pb6111[0].key.includes('6111'),
    pb6111);

  const dcQuanDai6103 = H.cauPhanBietNhom('6103', ['6103', '6111'], 'Quần dài nam dệt kim từ bông');
  const dcQuanDai6111 = H.cauPhanBietNhom('6111', ['6111', '6103'], 'Quần dài nam dệt kim từ bông');
  const dcJacket6103 = H.cauPhanBietNhom('6103', ['6103', '6111'], 'Áo jacket nam dệt kim từ lông cừu');
  const dcJacket6111 = H.cauPhanBietNhom('6111', ['6111', '6103'], 'Áo jacket nam dệt kim từ lông cừu');
  const dcGangTay6103 = H.cauPhanBietNhom('6103', ['6103', '6111'], 'Găng tay trẻ sơ sinh dệt kim từ bông');
  const dcGangTay6111 = H.cauPhanBietNhom('6111', ['6111', '6103'], 'Găng tay trẻ sơ sinh dệt kim từ bông');
  check('OZV-2142 (đối chứng): quần dài nam, áo jacket nam và găng tay trẻ sơ sinh không hỏi oan 61.03 ↔ 61.11',
    dcQuanDai6103.length === 0 &&
      dcQuanDai6111.length === 0 &&
      dcJacket6103.length === 0 &&
      dcJacket6111.length === 0 &&
      dcGangTay6103.length === 0 &&
      dcGangTay6111.length === 0 &&
      !D.moRongUngVien(['6103'], 'Quần dài nam dệt kim từ bông').some((x) => x.nhom === '6111') &&
      !D.moRongUngVien(['6111'], 'Găng tay trẻ sơ sinh dệt kim từ bông').some((x) => x.nhom === '6103'),
    { dcQuanDai6103, dcQuanDai6111, dcJacket6103, dcJacket6111, dcGangTay6103, dcGangTay6111 });
}

// 14) OZV-2152 — cạnh loại trừ 2 chiều 63.07 <-> 58.02 cho ca 134 tầng 4 số «Khăn lau xe / Vải cotton / Lau xe»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q134 = 'Khăn lau xe / Vải cotton / Lau xe';
  for (const nh of ['6307', '5802']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st6307 = loadSoTay('6307');
  const st5802 = loadSoTay('5802');
  const lt6307 = (st6307?.loaiTru || []).find((x) => x.sangNhom === '5802');
  const lt5802 = (st5802?.loaiTru || []).find((x) => x.sangNhom === '6307');
  check('OZV-2152 (căn cứ): sổ tay 6307 và 5802 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt6307 &&
        lt6307.nguon === 'nhom6307.nhom' &&
        lt6307.canCuLoaiTru?.nguon === 'nhom5802.nhom' &&
        S.checkItem('loaiTru', lt6307, S.sourcesFor('6307'), '6307') === null
    ) &&
      Boolean(
        lt5802 &&
          lt5802.nguon === 'nhom5802.nhom' &&
          lt5802.canCuLoaiTru?.nguon === 'nhom6307.nhom' &&
          S.checkItem('loaiTru', lt5802, S.sourcesFor('5802'), '5802') === null
      ) &&
      lt6307.dieuKien !== lt5802.dieuKien,
    { lt6307, lt5802 });

  const c5Tu6307 = D.canhTu('6307', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5802');
  const c5Tu5802 = D.canhTu('5802', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6307');
  const mrTu6307 = D.moRongUngVien(['6307'], q134);
  const mrTu5802 = D.moRongUngVien(['5802'], q134);
  check('OZV-2152 (đồ thị 2 chiều): bảng cạnh C5 6307↔5802 và moRongUngVien kéo 2 chiều cho ca 134',
    c5Tu6307.length >= 1 &&
      c5Tu5802.length >= 1 &&
      mrTu6307.some((x) => x.nhom === '5802') &&
      mrTu5802.some((x) => x.nhom === '6307'),
    { c5Tu6307: c5Tu6307.length, c5Tu5802: c5Tu5802.length, mrTu6307, mrTu5802 });

  const ht2 = phanTichHoiTruoc4So({ moTa: q134, ungVien: ['6307', '5802'] });
  check('OZV-2152 (phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [6307, 5802] trên ca 134',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 6307 (') && ht2.dapAnDieuKien.includes('→ nhóm 5802 (')),
    { ht2: ht2.dapAnDieuKien });

  const pb6307 = H.cauPhanBietNhom('6307', ['6307', '5802'], q134);
  check('OZV-2152 (thuận 6307 → 5802): 6307 đứng đầu với [6307, 5802] sinh câu PHAN_BIET_NHOM từ nhom6307.nhom sang 58.02',
    pb6307.length === 1 &&
      pb6307[0].loai === 'PHAN_BIET_NHOM' &&
      pb6307[0].canCu === 'so-tay' &&
      pb6307[0].nguon === 'nhom6307.nhom' &&
      pb6307[0].key.includes('5802') &&
      pb6307[0].key.includes('6307'),
    pb6307);

  const pb5802 = H.cauPhanBietNhom('5802', ['5802', '6307'], q134);
  check('OZV-2152 (thuận 5802 → 6307): 5802 đứng đầu với [5802, 6307] sinh câu PHAN_BIET_NHOM từ nhom5802.nhom sang 63.07',
    pb5802.length === 1 &&
      pb5802[0].loai === 'PHAN_BIET_NHOM' &&
      pb5802[0].canCu === 'so-tay' &&
      pb5802[0].nguon === 'nhom5802.nhom' &&
      pb5802[0].key.includes('6307') &&
      pb5802[0].key.includes('5802'),
    pb5802);

  const dcAoCuu6307 = H.cauPhanBietNhom('6307', ['6307', '5802'], 'Áo cứu sinh và đai cứu sinh bằng vật liệu dệt');
  const dcAoCuu5802 = H.cauPhanBietNhom('5802', ['5802', '6307'], 'Áo cứu sinh và đai cứu sinh bằng vật liệu dệt');
  const dcCo6307 = H.cauPhanBietNhom('6307', ['6307', '5802'], 'Cờ đuôi nheo dùng trong ngành hàng hải');
  const dcCo5802 = H.cauPhanBietNhom('5802', ['5802', '6307'], 'Cờ đuôi nheo dùng trong ngành hàng hải');
  const dcTham6307 = H.cauPhanBietNhom('6307', ['6307', '5802'], 'Tấm thảm chần nổi vòng dùng để trải sàn');
  const dcTham5802 = H.cauPhanBietNhom('5802', ['5802', '6307'], 'Tấm thảm chần nổi vòng dùng để trải sàn');
  check('OZV-2152 (đối chứng): áo cứu sinh, cờ đuôi nheo và thảm chần không hỏi/kéo oan 63.07 ↔ 58.02',
    dcAoCuu6307.length === 0 &&
      dcAoCuu5802.length === 0 &&
      dcCo6307.length === 0 &&
      dcCo5802.length === 0 &&
      dcTham6307.length === 0 &&
      dcTham5802.length === 0 &&
      !D.moRongUngVien(['6307'], 'Áo cứu sinh và đai cứu sinh bằng vật liệu dệt').some((x) => x.nhom === '5802') &&
      !D.moRongUngVien(['5802'], 'Tấm thảm chần nổi vòng dùng để trải sàn').some((x) => x.nhom === '6307'),
    { dcAoCuu6307, dcAoCuu5802, dcCo6307, dcCo5802, dcTham6307, dcTham5802 });
}

// 15) OZV-2166 — cạnh loại trừ 2 chiều 59.09 <-> 59.11 cho ca 195 tầng 4 số «Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { soTayGates, nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q195 = 'Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió';
  for (const nh of ['5909', '5911', '5907', '6307']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st5909 = loadSoTay('5909');
  const st5911 = loadSoTay('5911');
  const v5909 = S.verifySoTay(st5909, '5909');
  const v5911 = S.verifySoTay(st5911, '5911');
  const lt5909 = (st5909?.loaiTru || []).find((x) => x.sangNhom === '5911');
  const lt5911 = (st5911?.loaiTru || []).find((x) => x.sangNhom === '5909');
  check('OZV-2166 (verifySoTay & canCuLoaiTru): sổ tay 5909 và 5911 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem và verifySoTay 100%',
    Boolean(
      lt5909 &&
        lt5909.nguon === 'ch59.chuong' &&
        lt5909.canCuLoaiTru?.nguon === 'nhom5911.nhom' &&
        S.checkItem('loaiTru', lt5909, S.sourcesFor('5909'), '5909') === null
    ) &&
      Boolean(
        lt5911 &&
          lt5911.nguon === 'nhom5911.nhom' &&
          lt5911.canCuLoaiTru?.nguon === 'nhom5909.nhom' &&
          S.checkItem('loaiTru', lt5911, S.sourcesFor('5911'), '5911') === null
      ) &&
      lt5909.dieuKien !== lt5911.dieuKien &&
      !/;/.test(lt5909.dieuKien) &&
      !/;/.test(lt5911.dieuKien) &&
      v5909.loai.length === 0 && v5909.dat === v5909.tong && st5909.kiemTra?.tong === v5909.tong && st5909.kiemTra?.dat === v5909.dat &&
      v5911.loai.length === 0 && v5911.dat === v5911.tong && st5911.kiemTra?.tong === v5911.tong && st5911.kiemTra?.dat === v5911.dat,
    { lt5909, lt5911, loai5909: v5909.loai, loai5911: v5911.loai });

  const c5Tu5909 = D.canhTu('5909', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5911');
  const c5Tu5911 = D.canhTu('5911', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5909');
  const c6Tu5909 = D.canhTu('5909', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5911');
  const c6Tu5911 = D.canhTu('5911', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5909');
  const giua = D.canhGiuaNhomConSong(['5909', '5911']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrTu5909 = D.moRongUngVien(['5909'], q195);
  const mrTu5911 = D.moRongUngVien(['5911'], q195);
  check('OZV-2166 (đồ thị 2 chiều & nhomLienQuanSoTay): bảng cạnh C5/C6 5909↔5911, canhGiuaNhomConSong, nhomLienQuanSoTay và moRongUngVien kéo 2 chiều cho ca 195',
    c5Tu5909.some((e) => e.nguon === 'ch59.chuong' && e.canCuLoaiTru?.nguon === 'nhom5911.nhom') &&
      c5Tu5911.some((e) => e.nguon === 'nhom5911.nhom' && e.canCuLoaiTru?.nguon === 'nhom5909.nhom') &&
      c6Tu5909.length >= 1 &&
      c6Tu5911.length >= 1 &&
      giua.length >= 2 &&
      nhomLienQuanSoTay('5909').includes('5911') &&
      nhomLienQuanSoTay('5911').includes('5909') &&
      mrTu5909.some((x) => x.nhom === '5911') &&
      mrTu5911.some((x) => x.nhom === '5909'),
    { c5Tu5909: c5Tu5909.length, c5Tu5911: c5Tu5911.length, giua: giua.length, mrTu5909, mrTu5911 });

  const ht2 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5909', '5911'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5909', '5911', '6307'] });
  check('OZV-2166 (phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [5909, 5911] và [5909, 5911, 6307] trên ca 195',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 5909 (') && ht2.dapAnDieuKien.includes('→ nhóm 5911 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      ['5909', '5911', '6307'].every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien });

  const pb5909 = H.cauPhanBietNhom('5909', ['5909', '5911'], q195);
  check('OZV-2166 (thuận 5909 → 5911): 5909 đứng đầu với [5909, 5911] sinh câu PHAN_BIET_NHOM từ ch59.chuong sang 59.11',
    pb5909.length === 1 &&
      pb5909[0].loai === 'PHAN_BIET_NHOM' &&
      pb5909[0].canCu === 'so-tay' &&
      pb5909[0].nguon === 'ch59.chuong' &&
      pb5909[0].key.includes('5911') &&
      pb5909[0].key.includes('5909'),
    pb5909);

  const pb5911 = H.cauPhanBietNhom('5911', ['5911', '5909'], q195);
  check('OZV-2166 (thuận 5911 → 5909): 5911 đứng đầu với [5911, 5909] sinh câu PHAN_BIET_NHOM từ nhom5911.nhom sang 59.09',
    pb5911.length === 1 &&
      pb5911[0].loai === 'PHAN_BIET_NHOM' &&
      pb5911[0].canCu === 'so-tay' &&
      pb5911[0].nguon === 'nhom5911.nhom' &&
      pb5911[0].key.includes('5909') &&
      pb5911[0].key.includes('5911'),
    pb5911);

  const g5909 = soTayGates({ hs: '59090090', productText: q195, productName: q195, pool: [{ h4: '5911', from: 'test' }] });
  const g5911 = soTayGates({ hs: '59119090', productText: q195, productName: q195, pool: [{ h4: '5909', from: 'test' }] });
  check('OZV-2166 (soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 59.09 ↔ 59.11 trên ca 195',
    (g5909.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5911') &&
      (g5911.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909'),
    { g5909: g5909.challenges, g5911: g5911.challenges });

  const dcVoi = 'Vòi cứu hỏa bện từ sợi tổng hợp dùng dẫn nước chữa cháy';
  const dcDem = 'Miếng đệm và miếng chèn bằng phớt dùng làm kín trục máy';
  const dcRay = 'Vải dùng để rây sàng bột trong công nghiệp';
  const pbVoi5909 = H.cauPhanBietNhom('5909', ['5909', '5911'], dcVoi);
  const pbVoi5911 = H.cauPhanBietNhom('5911', ['5911', '5909'], dcVoi);
  const pbDem5909 = H.cauPhanBietNhom('5909', ['5909', '5911'], dcDem);
  const pbDem5911 = H.cauPhanBietNhom('5911', ['5911', '5909'], dcDem);
  const pbRay5909 = H.cauPhanBietNhom('5909', ['5909', '5911'], dcRay);
  const pbRay5911 = H.cauPhanBietNhom('5911', ['5911', '5909'], dcRay);
  const gDc5909 = soTayGates({ hs: '59090010', productText: dcVoi, productName: dcVoi });
  const gDc5911 = soTayGates({ hs: '59119010', productText: dcDem, productName: dcDem });
  check('OZV-2166 (đối chứng): vòi cứu hỏa, miếng đệm phớt kỹ thuật và vải rây sàng không hỏi/kéo/bật cổng oan 59.09 ↔ 59.11',
    pbVoi5909.length === 0 &&
      pbVoi5911.length === 0 &&
      pbDem5909.length === 0 &&
      pbDem5911.length === 0 &&
      pbRay5909.length === 0 &&
      pbRay5911.length === 0 &&
      !(gDc5909.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5911') &&
      !(gDc5911.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909') &&
      !D.moRongUngVien(['5909'], dcVoi).some((x) => x.nhom === '5911') &&
      !D.moRongUngVien(['5911'], dcDem).some((x) => x.nhom === '5909') &&
      !D.moRongUngVien(['5911'], dcRay).some((x) => x.nhom === '5909'),
    { pbVoi5909, pbVoi5911, pbDem5909, pbDem5911, pbRay5909, pbRay5911, gDc5909: gDc5909.challenges, gDc5911: gDc5911.challenges });
}

// 16) OZV-2169 — cạnh loại trừ 2 chiều 59.11 <-> 63.07 cho ca 195 tầng 4 số «Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { soTayGates, nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q195 = 'Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió';
  for (const nh of ['5911', '6307', '5909', '5907']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st5911 = loadSoTay('5911');
  const st6307 = loadSoTay('6307');
  const v5911 = S.verifySoTay(st5911, '5911');
  const v6307 = S.verifySoTay(st6307, '6307');
  const lt5911 = (st5911?.loaiTru || []).find((x) => x.sangNhom === '6307');
  const lt6307 = (st6307?.loaiTru || []).find((x) => x.sangNhom === '5911');
  check('OZV-2169 (verifySoTay & canCuLoaiTru): sổ tay 5911 và 6307 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem và verifySoTay 100%',
    Boolean(
      lt5911 &&
        lt5911.nguon === 'ch59.chuong' &&
        lt5911.canCuLoaiTru?.nguon === 'nhom6307.nhom' &&
        S.checkItem('loaiTru', lt5911, S.sourcesFor('5911'), '5911') === null
    ) &&
      Boolean(
        lt6307 &&
          lt6307.nguon === 'ch63.chuong' &&
          lt6307.canCuLoaiTru?.nguon === 'nhom5911.nhom' &&
          S.checkItem('loaiTru', lt6307, S.sourcesFor('6307'), '6307') === null
      ) &&
      lt5911.dieuKien !== lt6307.dieuKien &&
      !/;/.test(lt5911.dieuKien) &&
      !/;/.test(lt6307.dieuKien) &&
      v5911.loai.length === 0 && v5911.dat === v5911.tong && st5911.kiemTra?.tong === v5911.tong && st5911.kiemTra?.dat === v5911.dat &&
      v6307.loai.length === 0 && v6307.dat === v6307.tong && st6307.kiemTra?.tong === v6307.tong && st6307.kiemTra?.dat === v6307.dat,
    { lt5911, lt6307, loai5911: v5911.loai, loai6307: v6307.loai });

  const c5Tu5911 = D.canhTu('5911', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6307');
  const c5Tu6307 = D.canhTu('6307', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5911');
  const c6Tu5911 = D.canhTu('5911', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '6307');
  const c6Tu6307 = D.canhTu('6307', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5911');
  const giua = D.canhGiuaNhomConSong(['5911', '6307']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrTu5911 = D.moRongUngVien(['5911'], q195);
  const mrTu6307 = D.moRongUngVien(['6307'], q195);
  check('OZV-2169 (đồ thị 2 chiều & nhomLienQuanSoTay): bảng cạnh C5/C6 5911↔6307, canhGiuaNhomConSong, nhomLienQuanSoTay và moRongUngVien kéo 2 chiều cho ca 195',
    c5Tu5911.some((e) => e.nguon === 'ch59.chuong' && e.canCuLoaiTru?.nguon === 'nhom6307.nhom') &&
      c5Tu6307.some((e) => e.nguon === 'ch63.chuong' && e.canCuLoaiTru?.nguon === 'nhom5911.nhom') &&
      c6Tu5911.length >= 1 &&
      c6Tu6307.length >= 1 &&
      giua.length >= 2 &&
      nhomLienQuanSoTay('5911').includes('6307') &&
      nhomLienQuanSoTay('6307').includes('5911') &&
      mrTu5911.some((x) => x.nhom === '6307') &&
      mrTu6307.some((x) => x.nhom === '5911'),
    { c5Tu5911: c5Tu5911.length, c5Tu6307: c5Tu6307.length, giua: giua.length, mrTu5911, mrTu6307 });

  const ht2 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5911', '6307'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5909', '5911', '6307'] });
  check('OZV-2169 (phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [5911, 6307] và [5909, 5911, 6307] trên ca 195',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 5911 (') && ht2.dapAnDieuKien.includes('→ nhóm 6307 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      ['5909', '5911', '6307'].every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien });

  const pb5911 = H.cauPhanBietNhom('5911', ['5911', '6307'], q195);
  check('OZV-2169 (thuận 5911 → 6307): 5911 đứng đầu với [5911, 6307] sinh câu PHAN_BIET_NHOM từ ch59.chuong sang 63.07',
    pb5911.length === 1 &&
      pb5911[0].loai === 'PHAN_BIET_NHOM' &&
      pb5911[0].canCu === 'so-tay' &&
      pb5911[0].nguon === 'ch59.chuong' &&
      pb5911[0].key.includes('6307') &&
      pb5911[0].key.includes('5911'),
    pb5911);

  const pb6307 = H.cauPhanBietNhom('6307', ['6307', '5911'], q195);
  check('OZV-2169 (thuận 6307 → 5911): 6307 đứng đầu với [6307, 5911] sinh câu PHAN_BIET_NHOM từ ch63.chuong sang 59.11',
    pb6307.length === 1 &&
      pb6307[0].loai === 'PHAN_BIET_NHOM' &&
      pb6307[0].canCu === 'so-tay' &&
      pb6307[0].nguon === 'ch63.chuong' &&
      pb6307[0].key.includes('5911') &&
      pb6307[0].key.includes('6307'),
    pb6307);

  const g5911 = soTayGates({ hs: '59119090', productText: q195, productName: q195, pool: [{ h4: '6307', from: 'test' }] });
  const g6307 = soTayGates({ hs: '63079090', productText: q195, productName: q195, pool: [{ h4: '5911', from: 'test' }] });
  check('OZV-2169 (soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 59.11 ↔ 63.07 trên ca 195',
    (g5911.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6307') &&
      (g6307.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5911'),
    { g5911: g5911.challenges, g6307: g6307.challenges });

  const dcAoCuu = 'Áo cứu sinh và đai cứu sinh bằng vật liệu dệt';
  const dcCo = 'Cờ đuôi nheo dùng trong ngành hàng hải';
  const dcDem = 'Miếng đệm và miếng chèn bằng phớt dùng làm kín trục máy';
  const dcRay = 'Vải dùng để rây sàng bột trong công nghiệp';
  const pbAo5911 = H.cauPhanBietNhom('5911', ['5911', '6307'], dcAoCuu);
  const pbAo6307 = H.cauPhanBietNhom('6307', ['6307', '5911'], dcAoCuu);
  const pbCo5911 = H.cauPhanBietNhom('5911', ['5911', '6307'], dcCo);
  const pbCo6307 = H.cauPhanBietNhom('6307', ['6307', '5911'], dcCo);
  const pbDem5911 = H.cauPhanBietNhom('5911', ['5911', '6307'], dcDem);
  const pbDem6307 = H.cauPhanBietNhom('6307', ['6307', '5911'], dcDem);
  const pbRay5911 = H.cauPhanBietNhom('5911', ['5911', '6307'], dcRay);
  const pbRay6307 = H.cauPhanBietNhom('6307', ['6307', '5911'], dcRay);
  const gDc5911 = soTayGates({ hs: '59119010', productText: dcDem, productName: dcDem });
  const gDc6307 = soTayGates({ hs: '63072000', productText: dcAoCuu, productName: dcAoCuu });
  check('OZV-2169 (đối chứng): áo cứu sinh, cờ đuôi nheo, miếng đệm phớt và vải rây sàng không hỏi/kéo/bật cổng oan 59.11 ↔ 63.07',
    pbAo5911.length === 0 &&
      pbAo6307.length === 0 &&
      pbCo5911.length === 0 &&
      pbCo6307.length === 0 &&
      pbDem5911.length === 0 &&
      pbDem6307.length === 0 &&
      pbRay5911.length === 0 &&
      pbRay6307.length === 0 &&
      !(gDc5911.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6307') &&
      !(gDc6307.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5911') &&
      !D.moRongUngVien(['6307'], dcAoCuu).some((x) => x.nhom === '5911') &&
      !D.moRongUngVien(['5911'], dcDem).some((x) => x.nhom === '6307') &&
      !D.moRongUngVien(['5911'], dcRay).some((x) => x.nhom === '6307'),
    { pbAo5911, pbAo6307, pbCo5911, pbCo6307, pbDem5911, pbDem6307, pbRay5911, pbRay6307, gDc5911: gDc5911.challenges, gDc6307: gDc6307.challenges });
}

// 17) OZV-2175 — cạnh loại trừ 2 chiều 59.09 <-> 63.07 cho ca 195 tầng 4 số «Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { soTayGates, nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q195 = 'Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió';
  for (const nh of ['5909', '6307', '5911', '5907']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st5909 = loadSoTay('5909');
  const st6307 = loadSoTay('6307');
  const v5909 = S.verifySoTay(st5909, '5909');
  const v6307 = S.verifySoTay(st6307, '6307');
  const lt5909 = (st5909?.loaiTru || []).find((x) => x.sangNhom === '6307');
  const lt6307 = (st6307?.loaiTru || []).find((x) => x.sangNhom === '5909');
  check('OZV-2175 (verifySoTay & canCuLoaiTru): sổ tay 5909 và 6307 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem và verifySoTay 100%',
    Boolean(
      lt5909 &&
        lt5909.nguon === 'nhom5909.nhom' &&
        lt5909.canCuLoaiTru?.nguon === 'nhom6307.nhom' &&
        S.checkItem('loaiTru', lt5909, S.sourcesFor('5909'), '5909') === null
    ) &&
      Boolean(
        lt6307 &&
          lt6307.nguon === 'ch63.chuong' &&
          lt6307.canCuLoaiTru?.nguon === 'nhom5909.nhom' &&
          S.checkItem('loaiTru', lt6307, S.sourcesFor('6307'), '6307') === null
      ) &&
      lt5909.dieuKien !== lt6307.dieuKien &&
      !/;/.test(lt5909.dieuKien) &&
      !/;/.test(lt6307.dieuKien) &&
      v5909.loai.length === 0 && v5909.dat === v5909.tong && st5909.kiemTra?.tong === v5909.tong && st5909.kiemTra?.dat === v5909.dat &&
      v6307.loai.length === 0 && v6307.dat === v6307.tong && st6307.kiemTra?.tong === v6307.tong && st6307.kiemTra?.dat === v6307.dat,
    { lt5909, lt6307, loai5909: v5909.loai, loai6307: v6307.loai });

  const c5Tu5909 = D.canhTu('5909', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6307');
  const c5Tu6307 = D.canhTu('6307', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5909');
  const c6Tu5909 = D.canhTu('5909', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '6307');
  const c6Tu6307 = D.canhTu('6307', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5909');
  const giua = D.canhGiuaNhomConSong(['5909', '6307']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrTu5909 = D.moRongUngVien(['5909'], q195);
  const mrTu6307 = D.moRongUngVien(['6307'], q195);
  check('OZV-2175 (đồ thị 2 chiều & nhomLienQuanSoTay): bảng cạnh C5/C6 5909↔6307, canhGiuaNhomConSong, nhomLienQuanSoTay và moRongUngVien kéo 2 chiều cho ca 195',
    c5Tu5909.some((e) => e.nguon === 'nhom5909.nhom' && e.canCuLoaiTru?.nguon === 'nhom6307.nhom') &&
      c5Tu6307.some((e) => e.nguon === 'ch63.chuong' && e.canCuLoaiTru?.nguon === 'nhom5909.nhom') &&
      c6Tu5909.length >= 1 &&
      c6Tu6307.length >= 1 &&
      giua.length >= 2 &&
      nhomLienQuanSoTay('5909').includes('6307') &&
      nhomLienQuanSoTay('6307').includes('5909') &&
      mrTu5909.some((x) => x.nhom === '6307') &&
      mrTu6307.some((x) => x.nhom === '5909'),
    { c5Tu5909: c5Tu5909.length, c5Tu6307: c5Tu6307.length, giua: giua.length, mrTu5909, mrTu6307 });

  const ht2 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5909', '6307'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5909', '5911', '6307'] });
  check('OZV-2175 (phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [5909, 6307] và [5909, 5911, 6307] trên ca 195',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 5909 (') && ht2.dapAnDieuKien.includes('→ nhóm 6307 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      ['5909', '5911', '6307'].every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien });

  const pb5909 = H.cauPhanBietNhom('5909', ['5909', '6307'], q195);
  check('OZV-2175 (thuận 5909 → 6307): 5909 đứng đầu với [5909, 6307] sinh câu PHAN_BIET_NHOM từ nhom5909.nhom sang 63.07',
    pb5909.length === 1 &&
      pb5909[0].loai === 'PHAN_BIET_NHOM' &&
      pb5909[0].canCu === 'so-tay' &&
      pb5909[0].nguon === 'nhom5909.nhom' &&
      pb5909[0].key.includes('6307') &&
      pb5909[0].key.includes('5909'),
    pb5909);

  const pb6307 = H.cauPhanBietNhom('6307', ['6307', '5909'], q195);
  check('OZV-2175 (thuận 6307 → 5909): 6307 đứng đầu với [6307, 5909] sinh câu PHAN_BIET_NHOM từ ch63.chuong sang 59.09',
    pb6307.length === 1 &&
      pb6307[0].loai === 'PHAN_BIET_NHOM' &&
      pb6307[0].canCu === 'so-tay' &&
      pb6307[0].nguon === 'ch63.chuong' &&
      pb6307[0].key.includes('5909') &&
      pb6307[0].key.includes('6307'),
    pb6307);

  const g5909 = soTayGates({ hs: '59090090', productText: q195, productName: q195, pool: [{ h4: '6307', from: 'test' }] });
  const g6307 = soTayGates({ hs: '63079090', productText: q195, productName: q195, pool: [{ h4: '5909', from: 'test' }] });
  check('OZV-2175 (soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 59.09 ↔ 63.07 trên ca 195',
    (g5909.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6307') &&
      (g6307.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909'),
    { g5909: g5909.challenges, g6307: g6307.challenges });

  const dcVoi = 'Vòi cứu hỏa bằng vật liệu dệt dày khít';
  const dcAoCuu = 'Áo cứu sinh và đai cứu sinh bằng vật liệu dệt';
  const dcCo = 'Cờ đuôi nheo dùng trong ngành hàng hải';
  const pbVoi5909 = H.cauPhanBietNhom('5909', ['5909', '6307'], dcVoi);
  const pbVoi6307 = H.cauPhanBietNhom('6307', ['6307', '5909'], dcVoi);
  const pbAo5909 = H.cauPhanBietNhom('5909', ['5909', '6307'], dcAoCuu);
  const pbAo6307 = H.cauPhanBietNhom('6307', ['6307', '5909'], dcAoCuu);
  const pbCo5909 = H.cauPhanBietNhom('5909', ['5909', '6307'], dcCo);
  const pbCo6307 = H.cauPhanBietNhom('6307', ['6307', '5909'], dcCo);
  const gDc5909 = soTayGates({ hs: '59090010', productText: dcVoi, productName: dcVoi });
  const gDc6307 = soTayGates({ hs: '63072000', productText: dcAoCuu, productName: dcAoCuu });
  check('OZV-2175 (đối chứng): vòi cứu hỏa, áo cứu sinh và cờ đuôi nheo không hỏi/kéo/bật cổng oan 59.09 ↔ 63.07',
    pbVoi5909.length === 0 &&
      pbVoi6307.length === 0 &&
      pbAo5909.length === 0 &&
      pbAo6307.length === 0 &&
      pbCo5909.length === 0 &&
      pbCo6307.length === 0 &&
      !(gDc5909.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6307') &&
      !(gDc6307.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909') &&
      !D.moRongUngVien(['5909'], dcVoi).some((x) => x.nhom === '6307') &&
      !D.moRongUngVien(['6307'], dcAoCuu).some((x) => x.nhom === '5909') &&
      !D.moRongUngVien(['6307'], dcCo).some((x) => x.nhom === '5909'),
    { pbVoi5909, pbVoi6307, pbAo5909, pbAo6307, pbCo5909, pbCo6307, gDc5909: gDc5909.challenges, gDc6307: gDc6307.challenges });
}

// 18) OZV-2179 — cạnh loại trừ 2 chiều 59.07 <-> 59.09 cho ca 195 tầng 4 số «Cổ bạt mềm khớp nối ống gió»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { soTayGates, nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q195 = 'Cổ bạt mềm / Vải canvas phủ silicon chống cháy / Khớp nối ống gió';
  const q195Pvc = 'Cổ bạt mềm dùng làm khớp nối ống gió chống rung, dạng ống vải dệt phủ nhựa PVC hai mặt';
  for (const nh of ['5907', '5909', '5911', '6307']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  D.datLai();

  const st5907 = loadSoTay('5907');
  const st5909 = loadSoTay('5909');
  const v5907 = S.verifySoTay(st5907, '5907');
  const v5909 = S.verifySoTay(st5909, '5909');
  const lt5907 = (st5907?.loaiTru || []).find((x) => x.sangNhom === '5909');
  const lt5909 = (st5909?.loaiTru || []).find((x) => x.sangNhom === '5907');
  check('OZV-2179 (verifySoTay & canCuLoaiTru): sổ tay 5907 và 5909 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem và verifySoTay 100%',
    Boolean(
      lt5907 &&
        lt5907.nguon === 'nhom5907.nhom' &&
        lt5907.canCuLoaiTru?.nguon === 'nhom5909.nhom' &&
        S.checkItem('loaiTru', lt5907, S.sourcesFor('5907'), '5907') === null
    ) &&
      Boolean(
        lt5909 &&
          lt5909.nguon === 'nhom5909.nhom' &&
          lt5909.canCuLoaiTru?.nguon === 'nhom5907.nhom' &&
          S.checkItem('loaiTru', lt5909, S.sourcesFor('5909'), '5909') === null
      ) &&
      lt5907.dieuKien !== lt5909.dieuKien &&
      !/;/.test(lt5907.dieuKien) &&
      !/;/.test(lt5909.dieuKien) &&
      v5907.loai.length === 0 && v5907.dat === v5907.tong && st5907.kiemTra?.tong === v5907.tong && st5907.kiemTra?.dat === v5907.dat &&
      v5909.loai.length === 0 && v5909.dat === v5909.tong && st5909.kiemTra?.tong === v5909.tong && st5909.kiemTra?.dat === v5909.dat,
    { lt5907, lt5909, loai5907: v5907.loai, loai5909: v5909.loai });

  const c5Tu5907 = D.canhTu('5907', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5909');
  const c5Tu5909 = D.canhTu('5909', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5907');
  const c6Tu5907 = D.canhTu('5907', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5909');
  const c6Tu5909 = D.canhTu('5909', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5907');
  const giua = D.canhGiuaNhomConSong(['5907', '5909']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrTu5907 = D.moRongUngVien(['5907'], q195);
  const mrTu5909 = D.moRongUngVien(['5909'], q195);
  const mrPvc5907 = D.moRongUngVien(['5907'], q195Pvc);
  const mrPvc5909 = D.moRongUngVien(['5909'], q195Pvc);
  check('OZV-2179 (đồ thị 2 chiều & nhomLienQuanSoTay): bảng cạnh C5/C6 5907↔5909, canhGiuaNhomConSong, nhomLienQuanSoTay và moRongUngVien kéo 2 chiều cho ca 195',
    c5Tu5907.some((e) => e.nguon === 'nhom5907.nhom' && e.canCuLoaiTru?.nguon === 'nhom5909.nhom') &&
      c5Tu5909.some((e) => e.nguon === 'nhom5909.nhom' && e.canCuLoaiTru?.nguon === 'nhom5907.nhom') &&
      c6Tu5907.length >= 1 &&
      c6Tu5909.length >= 1 &&
      giua.length >= 2 &&
      nhomLienQuanSoTay('5907').includes('5909') &&
      nhomLienQuanSoTay('5909').includes('5907') &&
      mrTu5907.some((x) => x.nhom === '5909') &&
      mrTu5909.some((x) => x.nhom === '5907') &&
      mrPvc5907.some((x) => x.nhom === '5909') &&
      mrPvc5909.some((x) => x.nhom === '5907'),
    { c5Tu5907: c5Tu5907.length, c5Tu5909: c5Tu5909.length, giua: giua.length, mrTu5907, mrTu5909, mrPvc5907, mrPvc5909 });

  const ht2 = phanTichHoiTruoc4So({ moTa: q195, ungVien: ['5907', '5909'] });
  const ht4 = phanTichHoiTruoc4So({ moTa: q195Pvc, ungVien: ['5907', '5909', '5911', '6307'] });
  check('OZV-2179 (phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [5907, 5909] và [5907, 5909, 5911, 6307] trên ca 195',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 5907 (') && ht2.dapAnDieuKien.includes('→ nhóm 5909 (')) &&
      ht4.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht4.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht4.nhanh || []).map((n) => n.dieuKien)).size === 4 &&
      ['5907', '5909', '5911', '6307'].every((h) => ht4.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht4: ht4.dapAnDieuKien });

  const pb5907 = H.cauPhanBietNhom('5907', ['5907', '5909'], q195);
  const pb5907Pvc = H.cauPhanBietNhom('5907', ['5907', '5909'], q195Pvc);
  check('OZV-2179 (thuận 5907 → 5909): 5907 đứng đầu với [5907, 5909] sinh câu PHAN_BIET_NHOM từ nhom5907.nhom sang 59.09',
    pb5907.length === 1 &&
      pb5907[0].loai === 'PHAN_BIET_NHOM' &&
      pb5907[0].canCu === 'so-tay' &&
      pb5907[0].nguon === 'nhom5907.nhom' &&
      pb5907[0].key.includes('5909') &&
      pb5907[0].key.includes('5907') &&
      pb5907Pvc.length === 1 &&
      pb5907Pvc[0].key.includes('5909'),
    { pb5907, pb5907Pvc });

  const pb5909 = H.cauPhanBietNhom('5909', ['5909', '5907'], q195);
  const pb5909Pvc = H.cauPhanBietNhom('5909', ['5909', '5907'], q195Pvc);
  check('OZV-2179 (thuận 5909 → 5907): 5909 đứng đầu với [5909, 5907] sinh câu PHAN_BIET_NHOM từ nhom5909.nhom sang 59.07',
    pb5909.length === 1 &&
      pb5909[0].loai === 'PHAN_BIET_NHOM' &&
      pb5909[0].canCu === 'so-tay' &&
      pb5909[0].nguon === 'nhom5909.nhom' &&
      pb5909[0].key.includes('5907') &&
      pb5909[0].key.includes('5909') &&
      pb5909Pvc.length === 1 &&
      pb5909Pvc[0].key.includes('5907'),
    { pb5909, pb5909Pvc });

  const g5907 = soTayGates({ hs: '59070090', productText: q195, productName: q195, pool: [{ h4: '5909', from: 'test' }] });
  const g5909 = soTayGates({ hs: '59090090', productText: q195, productName: q195, pool: [{ h4: '5907', from: 'test' }] });
  const g5907Pvc = soTayGates({ hs: '59070090', productText: q195Pvc, productName: q195Pvc, pool: [{ h4: '5909', from: 'test' }] });
  const g5909Pvc = soTayGates({ hs: '59090090', productText: q195Pvc, productName: q195Pvc, pool: [{ h4: '5907', from: 'test' }] });
  check('OZV-2179 (soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 59.07 ↔ 59.09 trên ca 195',
    (g5907.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909') &&
      (g5909.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5907') &&
      (g5907Pvc.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909') &&
      (g5909Pvc.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5907'),
    { g5907: g5907.challenges, g5909: g5909.challenges, g5907Pvc: g5907Pvc.challenges, g5909Pvc: g5909Pvc.challenges });

  const dcVaiDau = 'Vải dệt được ngâm tẩm, tráng hoặc phủ với dầu dùng đóng gói hàng hóa';
  const dcPhongCanh = 'Vải canvas được vẽ làm phông cảnh cho rạp hát và trường quay';
  const dcVoi = 'Vòi cứu hỏa bằng vật liệu dệt dày khít dùng dẫn nước chữa cháy';
  const pbDau5907 = H.cauPhanBietNhom('5907', ['5907', '5909'], dcVaiDau);
  const pbDau5909 = H.cauPhanBietNhom('5909', ['5909', '5907'], dcVaiDau);
  const pbPhong5907 = H.cauPhanBietNhom('5907', ['5907', '5909'], dcPhongCanh);
  const pbPhong5909 = H.cauPhanBietNhom('5909', ['5909', '5907'], dcPhongCanh);
  const pbVoi5907 = H.cauPhanBietNhom('5907', ['5907', '5909'], dcVoi);
  const pbVoi5909 = H.cauPhanBietNhom('5909', ['5909', '5907'], dcVoi);
  const gDc5907 = soTayGates({ hs: '59070010', productText: dcVaiDau, productName: dcVaiDau });
  const gDc5909 = soTayGates({ hs: '59090010', productText: dcVoi, productName: dcVoi });
  check('OZV-2179 (đối chứng): vải ngâm tẩm dầu, vải canvas vẽ phông cảnh sân khấu và vòi cứu hỏa không hỏi/kéo/bật cổng oan 59.07 ↔ 59.09',
    pbDau5907.length === 0 &&
      pbDau5909.length === 0 &&
      pbPhong5907.length === 0 &&
      pbPhong5909.length === 0 &&
      pbVoi5907.length === 0 &&
      pbVoi5909.length === 0 &&
      !(gDc5907.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5909') &&
      !(gDc5909.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5907') &&
      !D.moRongUngVien(['5907'], dcVaiDau).some((x) => x.nhom === '5909') &&
      !D.moRongUngVien(['5907'], dcPhongCanh).some((x) => x.nhom === '5909') &&
      !D.moRongUngVien(['5909'], dcVoi).some((x) => x.nhom === '5907'),
    { pbDau5907, pbDau5909, pbPhong5907, pbPhong5909, pbVoi5907, pbVoi5909, gDc5907: gDc5907.challenges, gDc5909: gDc5909.challenges });
}

// 19) OZV-2186 — cạnh loại trừ 2 chiều 60.04 <-> 60.06 cho ca 124 tầng 4 số «Vải gió dệt kim / Vải giả lông thú dệt kim»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q124Gio = 'Vải gió dệt kim / None / None';
  const q124Long = 'Vải giả lông thú dệt kim, khổ 1,5m, có tráng lớp nhựa PU mặt sau';
  for (const nh of ['5903', '6001', '6004', '6005', '6006']) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  delete require.cache[require.resolve('../lib/so-tay-gates.js')];
  const { soTayGates, nhomLienQuanSoTay, loadSoTay: loadSoTay19 } = require('../lib/so-tay-gates.js');
  D.datLai();

  const st6004 = loadSoTay19('6004');
  const st6006 = loadSoTay19('6006');
  const v6004 = S.verifySoTay(st6004, '6004');
  const v6006 = S.verifySoTay(st6006, '6006');
  check('OZV-2186 (1/9 verifySoTay): sổ tay 6004 và 6006 đạt 100% (0 mục bị loại)',
    v6004.loai.length === 0 &&
      v6006.loai.length === 0 &&
      v6004.dat === v6004.tong &&
      v6006.dat === v6006.tong &&
      st6004.kiemTra?.tong === v6004.tong &&
      st6004.kiemTra?.dat === v6004.dat &&
      st6004.kiemTra?.loai === 0 &&
      st6006.kiemTra?.tong === v6006.tong &&
      st6006.kiemTra?.dat === v6006.dat &&
      st6006.kiemTra?.loai === 0,
    { loai6004: v6004.loai, loai6006: v6006.loai, tong6004: v6004.tong, tong6006: v6006.tong });

  const lt6004 = (st6004?.loaiTru || []).find((x) => x.sangNhom === '6006');
  const lt6006 = (st6006?.loaiTru || []).find((x) => x.sangNhom === '6004');
  check('OZV-2186 (2/9 căn cứ): sổ tay 6004 và 6006 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt6004 &&
        lt6004.nguon === 'nhom6004.nhom' &&
        lt6004.canCuLoaiTru?.nguon === 'nhom6006.nhom' &&
        S.checkItem('loaiTru', lt6004, S.sourcesFor('6004'), '6004') === null
    ) &&
      Boolean(
        lt6006 &&
          lt6006.nguon === 'nhom6006.nhom' &&
          lt6006.canCuLoaiTru?.nguon === 'nhom6004.nhom' &&
          S.checkItem('loaiTru', lt6006, S.sourcesFor('6006'), '6006') === null
      ) &&
      lt6004.dieuKien !== lt6006.dieuKien &&
      !/;/.test(lt6004.dieuKien) &&
      !/;/.test(lt6006.dieuKien),
    { lt6004, lt6006 });

  const c5Tu6004 = D.canhTu('6004', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6006');
  const c5Tu6006 = D.canhTu('6006', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6004');
  const c6Tu6004 = D.canhTu('6004', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '6006');
  const c6Tu6006 = D.canhTu('6006', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '6004');
  const giua = D.canhGiuaNhomConSong(['6004', '6006']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrGioTu6004 = D.moRongUngVien(['6004'], q124Gio, { toiDa: 10 });
  const mrGioTu6006 = D.moRongUngVien(['6006'], q124Gio, { toiDa: 10 });
  const mrLongTu6004 = D.moRongUngVien(['6004'], q124Long, { toiDa: 10 });
  const mrLongTu6006 = D.moRongUngVien(['6006'], q124Long, { toiDa: 10 });
  check('OZV-2186 (3/9 đồ thị 2 chiều): bảng cạnh C5/C6 6004↔6006, canhGiuaNhomConSong và moRongUngVien kéo 2 chiều cho ca 124',
    c5Tu6004.some((e) => e.nguon === 'nhom6004.nhom' && e.canCuLoaiTru?.nguon === 'nhom6006.nhom') &&
      c5Tu6006.some((e) => e.nguon === 'nhom6006.nhom' && e.canCuLoaiTru?.nguon === 'nhom6004.nhom') &&
      c6Tu6004.length >= 1 &&
      c6Tu6006.length >= 1 &&
      giua.length >= 2 &&
      mrGioTu6004.some((x) => x.nhom === '6006') &&
      mrGioTu6006.some((x) => x.nhom === '6004') &&
      mrLongTu6004.some((x) => x.nhom === '6006') &&
      mrLongTu6006.some((x) => x.nhom === '6004'),
    { c5Tu6004: c5Tu6004.length, c5Tu6006: c5Tu6006.length, giua: giua.length, mrGioTu6004, mrGioTu6006, mrLongTu6004, mrLongTu6006 });

  check('OZV-2186 (4/9 nhomLienQuanSoTay): liên kết hai chiều 6004 ↔ 6006',
    nhomLienQuanSoTay('6004').includes('6006') && nhomLienQuanSoTay('6006').includes('6004'),
    { rel6004: nhomLienQuanSoTay('6004'), rel6006: nhomLienQuanSoTay('6006') });

  const pb6004Gio = H.cauPhanBietNhom('6004', ['6004', '6006'], q124Gio);
  const pb6004Long = H.cauPhanBietNhom('6004', ['6004', '6006'], q124Long);
  check('OZV-2186 (5/9 thuận 6004 → 6006): 6004 đứng đầu với [6004, 6006] sinh câu PHAN_BIET_NHOM từ nhom6004.nhom sang 60.06',
    pb6004Gio.length === 1 &&
      pb6004Gio[0].loai === 'PHAN_BIET_NHOM' &&
      pb6004Gio[0].canCu === 'so-tay' &&
      pb6004Gio[0].nguon === 'nhom6004.nhom' &&
      pb6004Gio[0].key.includes('6006') &&
      pb6004Gio[0].key.includes('6004') &&
      pb6004Long.length === 1 &&
      pb6004Long[0].key.includes('6006'),
    { pb6004Gio, pb6004Long });

  const pb6006Gio = H.cauPhanBietNhom('6006', ['6006', '6004'], q124Gio);
  const pb6006Long = H.cauPhanBietNhom('6006', ['6006', '6004'], q124Long);
  check('OZV-2186 (6/9 thuận 6006 → 6004): 6006 đứng đầu với [6006, 6004] sinh câu PHAN_BIET_NHOM từ nhom6006.nhom sang 60.04',
    pb6006Gio.length === 1 &&
      pb6006Gio[0].loai === 'PHAN_BIET_NHOM' &&
      pb6006Gio[0].canCu === 'so-tay' &&
      pb6006Gio[0].nguon === 'nhom6006.nhom' &&
      pb6006Gio[0].key.includes('6004') &&
      pb6006Gio[0].key.includes('6006') &&
      pb6006Long.length === 1 &&
      pb6006Long[0].key.includes('6004'),
    { pb6006Gio, pb6006Long });

  const g6004Gio = soTayGates({ hs: '60041010', productText: q124Gio, productName: q124Gio, pool: [{ h4: '6006', from: 'test' }] });
  const g6006Gio = soTayGates({ hs: '60063290', productText: q124Gio, productName: q124Gio, pool: [{ h4: '6004', from: 'test' }] });
  const g6004Long = soTayGates({ hs: '60041010', productText: q124Long, productName: q124Long, pool: [{ h4: '6006', from: 'test' }] });
  const g6006Long = soTayGates({ hs: '60063290', productText: q124Long, productName: q124Long, pool: [{ h4: '6004', from: 'test' }] });
  check('OZV-2186 (7/9 soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 60.04 ↔ 60.06 trên ca 124',
    (g6004Gio.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6006') &&
      (g6006Gio.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6004') &&
      (g6004Long.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6006') &&
      (g6006Long.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6004'),
    { g6004Gio: g6004Gio.challenges, g6006Gio: g6006Gio.challenges, g6004Long: g6004Long.challenges, g6006Long: g6006Long.challenges });

  const dcBang = 'Băng đã tẩm thuốc hoặc đóng gói để bán lẻ';
  const dcTheu = 'Vải thêu thuộc nhóm 58.10';
  const dcTham = 'Các loại thảm dệt kim và thảm trải sàn';
  const pbBang6004 = H.cauPhanBietNhom('6004', ['6004', '6006'], dcBang);
  const pbBang6006 = H.cauPhanBietNhom('6006', ['6006', '6004'], dcBang);
  const pbTheu6004 = H.cauPhanBietNhom('6004', ['6004', '6006'], dcTheu);
  const pbTheu6006 = H.cauPhanBietNhom('6006', ['6006', '6004'], dcTheu);
  const pbTham6004 = H.cauPhanBietNhom('6004', ['6004', '6006'], dcTham);
  const pbTham6006 = H.cauPhanBietNhom('6006', ['6006', '6004'], dcTham);
  const gDc6004 = soTayGates({ hs: '60041010', productText: dcBang, productName: dcBang });
  const gDc6006 = soTayGates({ hs: '60062200', productText: dcTheu, productName: dcTheu });
  check('OZV-2186 (8/9 đối chứng): băng tẩm thuốc, vải thêu và thảm dệt kim không hỏi/kéo/bật cổng oan 60.04 ↔ 60.06',
    pbBang6004.length === 0 &&
      pbBang6006.length === 0 &&
      pbTheu6004.length === 0 &&
      pbTheu6006.length === 0 &&
      pbTham6004.length === 0 &&
      pbTham6006.length === 0 &&
      !(gDc6004.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6006') &&
      !(gDc6006.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6004') &&
      !D.moRongUngVien(['6004'], dcBang).some((x) => x.nhom === '6006') &&
      !D.moRongUngVien(['6006'], dcTheu).some((x) => x.nhom === '6004') &&
      !D.moRongUngVien(['6006'], dcTham).some((x) => x.nhom === '6004'),
    { pbBang6004, pbBang6006, pbTheu6004, pbTheu6006, pbTham6004, pbTham6006, gDc6004: gDc6004.challenges, gDc6006: gDc6006.challenges });

  const ht2 = phanTichHoiTruoc4So({ moTa: q124Gio, ungVien: ['6004', '6006'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q124Long, ungVien: ['5903', '6004', '6006'] });
  const ht5 = phanTichHoiTruoc4So({ moTa: q124Gio, ungVien: ['5903', '6001', '6004', '6005', '6006'] });
  check('OZV-2186 (9/9 phanTichHoiTruoc4So): tách đủ nhánh điều kiện theo cạnh C5 cho [6004, 6006], [5903, 6004, 6006] và cụm 5 nhóm [5903, 6001, 6004, 6005, 6006] trên ca 124',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 6004 (') && ht2.dapAnDieuKien.includes('→ nhóm 6006 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht3.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      ['5903', '6004', '6006'].every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)) &&
      ht5.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht5.nhanh || []).every((n) => /^do-thi:C[57]:/.test(String(n.nguon || ''))) &&
      new Set((ht5.nhanh || []).map((n) => n.dieuKien)).size === 5 &&
      ['5903', '6001', '6004', '6005', '6006'].every((h) => ht5.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien, ht5: ht5.dapAnDieuKien });
}

// 20) OZV-2193 — cạnh loại trừ 2 chiều 60.01 <-> 60.04 cho ca 124 tầng 4 số «Vải gió dệt kim / Vải giả lông thú dệt kim» (khép kín 10/10 cặp cụm 5 nhóm)
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q124Gio = 'Vải gió dệt kim / None / None';
  const q124Long = 'Vải giả lông thú dệt kim, khổ 1,5m, có tráng lớp nhựa PU mặt sau';
  const cum5 = ['5903', '6001', '6004', '6005', '6006'];
  for (const nh of cum5) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  delete require.cache[require.resolve('../lib/so-tay-gates.js')];
  const { soTayGates, nhomLienQuanSoTay, loadSoTay: loadSoTay20 } = require('../lib/so-tay-gates.js');
  D.datLai();

  const st6001 = loadSoTay20('6001');
  const st6004 = loadSoTay20('6004');
  const v6001 = S.verifySoTay(st6001, '6001');
  const v6004 = S.verifySoTay(st6004, '6004');
  check('OZV-2193 (1/9 verifySoTay): sổ tay 6001 và 6004 đạt 100% (0 mục bị loại)',
    v6001.loai.length === 0 &&
      v6004.loai.length === 0 &&
      v6001.dat === v6001.tong &&
      v6004.dat === v6004.tong &&
      st6001.kiemTra?.tong === v6001.tong &&
      st6001.kiemTra?.dat === v6001.dat &&
      st6001.kiemTra?.loai === 0 &&
      st6004.kiemTra?.tong === v6004.tong &&
      st6004.kiemTra?.dat === v6004.dat &&
      st6004.kiemTra?.loai === 0,
    { loai6001: v6001.loai, loai6004: v6004.loai, tong6001: v6001.tong, tong6004: v6004.tong });

  const lt6001 = (st6001?.loaiTru || []).find((x) => x.sangNhom === '6004');
  const lt6004 = (st6004?.loaiTru || []).find((x) => x.sangNhom === '6001');
  check('OZV-2193 (2/9 căn cứ): sổ tay 6001 và 6004 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt6001 &&
        lt6001.nguon === 'nhom6001.nhom' &&
        lt6001.canCuLoaiTru?.nguon === 'nhom6004.nhom' &&
        S.checkItem('loaiTru', lt6001, S.sourcesFor('6001'), '6001') === null
    ) &&
      Boolean(
        lt6004 &&
          lt6004.nguon === 'nhom6004.nhom' &&
          lt6004.canCuLoaiTru?.nguon === 'nhom6001.nhom' &&
          S.checkItem('loaiTru', lt6004, S.sourcesFor('6004'), '6004') === null
      ) &&
      lt6001.dieuKien !== lt6004.dieuKien &&
      !/;/.test(lt6001.dieuKien) &&
      !/;/.test(lt6004.dieuKien),
    { lt6001, lt6004 });

  const c5Tu6001 = D.canhTu('6001', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6004');
  const c5Tu6004 = D.canhTu('6004', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '6001');
  const c6Tu6001 = D.canhTu('6001', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '6004');
  const c6Tu6004 = D.canhTu('6004', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '6001');
  const giua = D.canhGiuaNhomConSong(['6001', '6004']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrGioTu6001 = D.moRongUngVien(['6001'], q124Gio, { toiDa: 10 });
  const mrGioTu6004 = D.moRongUngVien(['6004'], q124Gio, { toiDa: 10 });
  const mrLongTu6001 = D.moRongUngVien(['6001'], q124Long, { toiDa: 10 });
  const mrLongTu6004 = D.moRongUngVien(['6004'], q124Long, { toiDa: 10 });
  let du10Cap = true;
  for (let i = 0; i < cum5.length; i += 1) {
    for (let j = i + 1; j < cum5.length; j += 1) {
      const a = cum5[i];
      const b = cum5[j];
      const ab = D.canhTu(a, 'C5', { toiDa: Infinity }).some((e) => e.toi === b);
      const ba = D.canhTu(b, 'C5', { toiDa: Infinity }).some((e) => e.toi === a);
      if (!ab || !ba) du10Cap = false;
    }
  }
  check('OZV-2193 (3/9 đồ thị 2 chiều & khép kín 10/10 cặp cụm 5 nhóm): bảng cạnh C5/C6 6001↔6004, canhGiuaNhomConSong và moRongUngVien kéo 2 chiều cho ca 124',
    c5Tu6001.some((e) => e.nguon === 'nhom6001.nhom' && e.canCuLoaiTru?.nguon === 'nhom6004.nhom') &&
      c5Tu6004.some((e) => e.nguon === 'nhom6004.nhom' && e.canCuLoaiTru?.nguon === 'nhom6001.nhom') &&
      c6Tu6001.length >= 1 &&
      c6Tu6004.length >= 1 &&
      giua.length >= 2 &&
      du10Cap &&
      mrGioTu6001.some((x) => x.nhom === '6004') &&
      mrGioTu6004.some((x) => x.nhom === '6001') &&
      mrLongTu6001.some((x) => x.nhom === '6004') &&
      mrLongTu6004.some((x) => x.nhom === '6001'),
    { c5Tu6001: c5Tu6001.length, c5Tu6004: c5Tu6004.length, giua: giua.length, du10Cap, mrGioTu6001, mrGioTu6004, mrLongTu6001, mrLongTu6004 });

  check('OZV-2193 (4/9 nhomLienQuanSoTay): liên kết hai chiều 6001 ↔ 6004 và toàn cụm 5 nhóm',
    nhomLienQuanSoTay('6001').includes('6004') &&
      nhomLienQuanSoTay('6004').includes('6001') &&
      cum5.every((a) => cum5.filter((b) => b !== a).every((b) => nhomLienQuanSoTay(a).includes(b))),
    { rel6001: nhomLienQuanSoTay('6001'), rel6004: nhomLienQuanSoTay('6004') });

  const pb6001Gio = H.cauPhanBietNhom('6001', ['6001', '6004'], q124Gio);
  const pb6001Long = H.cauPhanBietNhom('6001', ['6001', '6004'], q124Long);
  check('OZV-2193 (5/9 thuận 6001 → 6004): 6001 đứng đầu với [6001, 6004] sinh câu PHAN_BIET_NHOM từ nhom6001.nhom sang 60.04',
    pb6001Gio.length === 1 &&
      pb6001Gio[0].loai === 'PHAN_BIET_NHOM' &&
      pb6001Gio[0].canCu === 'so-tay' &&
      pb6001Gio[0].nguon === 'nhom6001.nhom' &&
      pb6001Gio[0].key.includes('6004') &&
      pb6001Gio[0].key.includes('6001') &&
      pb6001Long.length === 1 &&
      pb6001Long[0].key.includes('6004'),
    { pb6001Gio, pb6001Long });

  const pb6004Gio = H.cauPhanBietNhom('6004', ['6004', '6001'], q124Gio);
  const pb6004Long = H.cauPhanBietNhom('6004', ['6004', '6001'], q124Long);
  check('OZV-2193 (6/9 thuận 6004 → 6001): 6004 đứng đầu với [6004, 6001] sinh câu PHAN_BIET_NHOM từ nhom6004.nhom sang 60.01',
    pb6004Gio.length === 1 &&
      pb6004Gio[0].loai === 'PHAN_BIET_NHOM' &&
      pb6004Gio[0].canCu === 'so-tay' &&
      pb6004Gio[0].nguon === 'nhom6004.nhom' &&
      pb6004Gio[0].key.includes('6001') &&
      pb6004Gio[0].key.includes('6004') &&
      pb6004Long.length === 1 &&
      pb6004Long[0].key.includes('6001'),
    { pb6004Gio, pb6004Long });

  const g6001Gio = soTayGates({ hs: '60019290', productText: q124Gio, productName: q124Gio, pool: [{ h4: '6004', from: 'test' }] });
  const g6004Gio = soTayGates({ hs: '60041010', productText: q124Gio, productName: q124Gio, pool: [{ h4: '6001', from: 'test' }] });
  const g6001Long = soTayGates({ hs: '60011000', productText: q124Long, productName: q124Long, pool: [{ h4: '6004', from: 'test' }] });
  const g6004Long = soTayGates({ hs: '60041010', productText: q124Long, productName: q124Long, pool: [{ h4: '6001', from: 'test' }] });
  check('OZV-2193 (7/9 soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 60.01 ↔ 60.04 trên ca 124',
    (g6001Gio.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6004') &&
      (g6004Gio.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6001') &&
      (g6001Long.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6004') &&
      (g6004Long.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6001'),
    { g6001Gio: g6001Gio.challenges, g6004Gio: g6004Gio.challenges, g6001Long: g6001Long.challenges, g6004Long: g6004Long.challenges });

  const dcBang = 'Băng đã tẩm thuốc hoặc đóng gói để bán lẻ';
  const dcTheu = 'Vải thêu thuộc nhóm 58.10';
  const dcTham = 'Các loại thảm dệt kim và thảm trải sàn';
  const pbBang6001 = H.cauPhanBietNhom('6001', ['6001', '6004'], dcBang);
  const pbBang6004 = H.cauPhanBietNhom('6004', ['6004', '6001'], dcBang);
  const pbTheu6001 = H.cauPhanBietNhom('6001', ['6001', '6004'], dcTheu);
  const pbTheu6004 = H.cauPhanBietNhom('6004', ['6004', '6001'], dcTheu);
  const pbTham6001 = H.cauPhanBietNhom('6001', ['6001', '6004'], dcTham);
  const pbTham6004 = H.cauPhanBietNhom('6004', ['6004', '6001'], dcTham);
  const gDc6001 = soTayGates({ hs: '60012100', productText: dcBang, productName: dcBang });
  const gDc6004 = soTayGates({ hs: '60041010', productText: dcTheu, productName: dcTheu });
  check('OZV-2193 (8/9 đối chứng): băng tẩm thuốc, vải thêu và thảm dệt kim không hỏi/kéo/bật cổng oan 60.01 ↔ 60.04',
    pbBang6001.length === 0 &&
      pbBang6004.length === 0 &&
      pbTheu6001.length === 0 &&
      pbTheu6004.length === 0 &&
      pbTham6001.length === 0 &&
      pbTham6004.length === 0 &&
      !(gDc6001.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6004') &&
      !(gDc6004.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '6001') &&
      !D.moRongUngVien(['6001'], dcBang).some((x) => x.nhom === '6004') &&
      !D.moRongUngVien(['6001'], dcTham).some((x) => x.nhom === '6004') &&
      !D.moRongUngVien(['6004'], dcBang).some((x) => x.nhom === '6001') &&
      !D.moRongUngVien(['6004'], dcTham).some((x) => x.nhom === '6001'),
    { pbBang6001, pbBang6004, pbTheu6001, pbTheu6004, pbTham6001, pbTham6004, gDc6001: gDc6001.challenges, gDc6004: gDc6004.challenges });

  const ht2 = phanTichHoiTruoc4So({ moTa: q124Gio, ungVien: ['6001', '6004'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q124Long, ungVien: ['5903', '6001', '6004'] });
  const ht5 = phanTichHoiTruoc4So({ moTa: q124Gio, ungVien: cum5 });
  check('OZV-2193 (9/9 phanTichHoiTruoc4So): tách đủ nhánh điều kiện cho [6001, 6004], [5903, 6001, 6004] và toàn cụm 5 nhóm [5903, 6001, 6004, 6005, 6006] trên ca 124',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => /^do-thi:C[57]:/.test(String(n.nguon || ''))) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 6001 (') && ht2.dapAnDieuKien.includes('→ nhóm 6004 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht3.nhanh || []).every((n) => /^do-thi:C[57]:/.test(String(n.nguon || ''))) &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      ['5903', '6001', '6004'].every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)) &&
      ht5.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht5.nhanh || []).every((n) => /^do-thi:C[57]:/.test(String(n.nguon || ''))) &&
      new Set((ht5.nhanh || []).map((n) => n.dieuKien)).size === 5 &&
      cum5.every((h) => ht5.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien, ht5: ht5.dapAnDieuKien });
}

// 21) OZV-2196 — cạnh loại trừ 2 chiều 54.02 <-> 39.16 cho ca 196 tầng 4 số «Sợi filament tổng hợp / Polyamide (Nylon) / Dùng để gia công lõi dây câu» (khép kín cụm 3 nhóm [5402, 5404, 3916])
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q196 = 'Sợi filament tổng hợp / Polyamide (Nylon) / Dùng để gia công lõi dây câu';
  const cum3 = ['5402', '5404', '3916'];
  for (const nh of cum3) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  delete require.cache[require.resolve('../lib/so-tay-gates.js')];
  const { soTayGates, nhomLienQuanSoTay, loadSoTay: loadSoTay21 } = require('../lib/so-tay-gates.js');
  D.datLai();

  const st5402 = loadSoTay21('5402');
  const st3916 = loadSoTay21('3916');
  const v5402 = S.verifySoTay(st5402, '5402');
  const v3916 = S.verifySoTay(st3916, '3916');
  check('OZV-2196 (1/9 verifySoTay): sổ tay 5402 và 3916 đạt 100% (0 mục bị loại)',
    v5402.loai.length === 0 &&
      v3916.loai.length === 0 &&
      v5402.dat === v5402.tong &&
      v3916.dat === v3916.tong &&
      st5402.kiemTra?.tong === v5402.tong &&
      st5402.kiemTra?.dat === v5402.dat &&
      st5402.kiemTra?.loai === 0 &&
      st3916.kiemTra?.tong === v3916.tong &&
      st3916.kiemTra?.dat === v3916.dat &&
      st3916.kiemTra?.loai === 0,
    { loai5402: v5402.loai, loai3916: v3916.loai, tong5402: v5402.tong, tong3916: v3916.tong });

  const lt5402 = (st5402?.loaiTru || []).find((x) => x.sangNhom === '3916');
  const lt3916 = (st3916?.loaiTru || []).find((x) => x.sangNhom === '5402');
  check('OZV-2196 (2/9 căn cứ): sổ tay 5402 và 3916 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt5402 &&
        lt5402.nguon === 'nhom5402.nhom' &&
        lt5402.canCuLoaiTru?.nguon === 'nhom3916.nhom' &&
        S.checkItem('loaiTru', lt5402, S.sourcesFor('5402'), '5402') === null
    ) &&
      Boolean(
        lt3916 &&
          lt3916.nguon === 'ch39.chuong' &&
          lt3916.canCuLoaiTru?.nguon === 'nhom5402.nhom' &&
          S.checkItem('loaiTru', lt3916, S.sourcesFor('3916'), '3916') === null
      ) &&
      lt5402.dieuKien !== lt3916.dieuKien &&
      !/;/.test(lt5402.dieuKien) &&
      !/;/.test(lt3916.dieuKien),
    { lt5402, lt3916 });

  const c5Tu5402 = D.canhTu('5402', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '3916');
  const c5Tu3916 = D.canhTu('3916', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '5402');
  const c6Tu5402 = D.canhTu('5402', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '3916');
  const c6Tu3916 = D.canhTu('3916', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '5402');
  const giua = D.canhGiuaNhomConSong(['5402', '3916']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrTu5402 = D.moRongUngVien(['5402'], q196, { toiDa: 10 });
  const mrTu3916 = D.moRongUngVien(['3916'], q196, { toiDa: 10 });
  let du3Cap = true;
  for (let i = 0; i < cum3.length; i += 1) {
    for (let j = i + 1; j < cum3.length; j += 1) {
      const a = cum3[i];
      const b = cum3[j];
      const ab = D.canhTu(a, 'C5', { toiDa: Infinity }).some((e) => e.toi === b);
      const ba = D.canhTu(b, 'C5', { toiDa: Infinity }).some((e) => e.toi === a);
      if (!ab || !ba) du3Cap = false;
    }
  }
  check('OZV-2196 (3/9 đồ thị 2 chiều & khép kín 3/3 cặp cụm 3 nhóm): bảng cạnh C5/C6 5402↔3916, canhGiuaNhomConSong và moRongUngVien kéo 2 chiều cho ca 196',
    c5Tu5402.some((e) => e.nguon === 'nhom5402.nhom' && e.canCuLoaiTru?.nguon === 'nhom3916.nhom') &&
      c5Tu3916.some((e) => e.nguon === 'ch39.chuong' && e.canCuLoaiTru?.nguon === 'nhom5402.nhom') &&
      c6Tu5402.length >= 1 &&
      c6Tu3916.length >= 1 &&
      giua.length >= 2 &&
      du3Cap &&
      mrTu5402.some((x) => x.nhom === '3916') &&
      mrTu3916.some((x) => x.nhom === '5402'),
    { c5Tu5402: c5Tu5402.length, c5Tu3916: c5Tu3916.length, giua: giua.length, du3Cap, mrTu5402, mrTu3916 });

  check('OZV-2196 (4/9 nhomLienQuanSoTay): liên kết hai chiều 5402 ↔ 3916 và toàn cụm 3 nhóm',
    nhomLienQuanSoTay('5402').includes('3916') &&
      nhomLienQuanSoTay('3916').includes('5402') &&
      cum3.every((a) => cum3.filter((b) => b !== a).every((b) => nhomLienQuanSoTay(a).includes(b))),
    { rel5402: nhomLienQuanSoTay('5402'), rel3916: nhomLienQuanSoTay('3916') });

  const pb5402 = H.cauPhanBietNhom('5402', ['5402', '3916'], q196);
  check('OZV-2196 (5/9 thuận 5402 → 3916): 5402 đứng đầu với [5402, 3916] sinh câu PHAN_BIET_NHOM từ nhom5402.nhom sang 39.16',
    pb5402.length === 1 &&
      pb5402[0].loai === 'PHAN_BIET_NHOM' &&
      pb5402[0].canCu === 'so-tay' &&
      pb5402[0].nguon === 'nhom5402.nhom' &&
      pb5402[0].key.includes('3916') &&
      pb5402[0].key.includes('5402'),
    { pb5402 });

  const pb3916 = H.cauPhanBietNhom('3916', ['3916', '5402'], q196);
  check('OZV-2196 (6/9 thuận 3916 → 5402): 3916 đứng đầu với [3916, 5402] sinh câu PHAN_BIET_NHOM từ ch39.chuong sang 54.02',
    pb3916.length === 1 &&
      pb3916[0].loai === 'PHAN_BIET_NHOM' &&
      pb3916[0].canCu === 'so-tay' &&
      pb3916[0].nguon === 'ch39.chuong' &&
      pb3916[0].key.includes('5402') &&
      pb3916[0].key.includes('3916'),
    { pb3916 });

  const g5402 = soTayGates({ hs: '54024500', productText: q196, productName: q196, pool: [{ h4: '3916', from: 'test' }] });
  const g3916 = soTayGates({ hs: '39169022', productText: q196, productName: q196, pool: [{ h4: '5402', from: 'test' }] });
  check('OZV-2196 (7/9 soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 54.02 ↔ 39.16 trên ca 196',
    (g5402.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '3916') &&
      (g3916.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5402'),
    { g5402: g5402.challenges, g3916: g3916.challenges });

  const dcTo = 'Tô filament tổng hợp có chiều dài trên 2 mét';
  const dcVaiManh = 'Vải mành dùng làm lốp xe từ polyeste';
  const dcThanhNhua = 'Thanh nhựa PVC đặc dùng trong xây dựng';
  const pbTo5402 = H.cauPhanBietNhom('5402', ['5402', '3916'], dcTo);
  const pbTo3916 = H.cauPhanBietNhom('3916', ['3916', '5402'], dcTo);
  const pbManh5402 = H.cauPhanBietNhom('5402', ['5402', '3916'], dcVaiManh);
  const pbManh3916 = H.cauPhanBietNhom('3916', ['3916', '5402'], dcVaiManh);
  const pbThanh5402 = H.cauPhanBietNhom('5402', ['5402', '3916'], dcThanhNhua);
  const pbThanh3916 = H.cauPhanBietNhom('3916', ['3916', '5402'], dcThanhNhua);
  const gDc5402 = soTayGates({ hs: '54022000', productText: dcVaiManh, productName: dcVaiManh });
  const gDc3916 = soTayGates({ hs: '39162020', productText: dcThanhNhua, productName: dcThanhNhua });
  check('OZV-2196 (8/9 đối chứng): tô filament tổng hợp, vải mành lốp xe và thanh nhựa PVC không hỏi/kéo/bật cổng oan 54.02 ↔ 39.16',
    pbTo5402.length === 0 &&
      pbTo3916.length === 0 &&
      pbManh5402.length === 0 &&
      pbManh3916.length === 0 &&
      pbThanh5402.length === 0 &&
      pbThanh3916.length === 0 &&
      !(gDc5402.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '3916') &&
      !(gDc3916.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '5402') &&
      !D.moRongUngVien(['5402'], dcTo).some((x) => x.nhom === '3916') &&
      !D.moRongUngVien(['5402'], dcVaiManh).some((x) => x.nhom === '3916') &&
      !D.moRongUngVien(['3916'], dcThanhNhua).some((x) => x.nhom === '5402'),
    { pbTo5402, pbTo3916, pbManh5402, pbManh3916, pbThanh5402, pbThanh3916, gDc5402: gDc5402.challenges, gDc3916: gDc3916.challenges });

  const ht2 = phanTichHoiTruoc4So({ moTa: q196, ungVien: ['5402', '3916'] });
  const ht3 = phanTichHoiTruoc4So({ moTa: q196, ungVien: cum3 });
  check('OZV-2196 (9/9 phanTichHoiTruoc4So): tách đủ nhánh điều kiện cho [5402, 3916] và toàn cụm 3 nhóm [5402, 5404, 3916] trên ca 196',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 5402 (') && ht2.dapAnDieuKien.includes('→ nhóm 3916 (')) &&
      ht3.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht3.nhanh || []).every((n) => /^do-thi:C[57]:/.test(String(n.nguon || ''))) &&
      new Set((ht3.nhanh || []).map((n) => n.dieuKien)).size === 3 &&
      cum3.every((h) => ht3.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht3: ht3.dapAnDieuKien });
}

// 22) OZV-2203 — cạnh loại trừ 2 chiều 87.14 <-> 94.05 cho ca 148 tầng 4 số «Nắp ốp đèn soi biển số cho xe máy / nhựa ABS mạ crom»
{
  const S = require('../lib/so-tay.js');
  const D = require('../lib/do-thi/index.js');
  const { phanTichHoiTruoc4So, TRANG_THAI_4SO } = require('../lib/do-thi/hoi-truoc-4so.js');
  const q148 = 'Nắp ốp đèn soi biển số cho xe máy / nhựa ABS mạ crom';
  const q148Full = 'Nắp ốp đèn soi biển số cho xe máy / nhựa ABS mạ crom / ốp đèn soi biển số xe máy';
  const cum4 = ['8708', '3926', '8714', '9405'];
  for (const nh of cum4) {
    fs.copyFileSync(path.join('data/so-tay', `${nh}.json`), path.join(TEST_DATA_DIR, 'so-tay', `${nh}.json`));
  }
  delete require.cache[require.resolve('../lib/so-tay-gates.js')];
  const { soTayGates, nhomLienQuanSoTay, loadSoTay: loadSoTay22 } = require('../lib/so-tay-gates.js');
  D.datLai();

  const st8714 = loadSoTay22('8714');
  const st9405 = loadSoTay22('9405');
  const v8714 = S.verifySoTay(st8714, '8714');
  const v9405 = S.verifySoTay(st9405, '9405');
  check('OZV-2203 (1/9 verifySoTay): sổ tay 8714 và 9405 đạt 100% (0 mục bị loại)',
    v8714.loai.length === 0 &&
      v9405.loai.length === 0 &&
      v8714.dat === v8714.tong &&
      v9405.dat === v9405.tong &&
      st8714.kiemTra?.tong === v8714.tong &&
      st8714.kiemTra?.dat === v8714.dat &&
      st8714.kiemTra?.loai === 0 &&
      st9405.kiemTra?.tong === v9405.tong &&
      st9405.kiemTra?.dat === v9405.dat &&
      st9405.kiemTra?.loai === 0,
    { loai8714: v8714.loai, loai9405: v9405.loai, tong8714: v8714.tong, tong9405: v9405.tong });

  const lt8714 = (st8714?.loaiTru || []).find((x) => x.sangNhom === '9405');
  const lt9405 = (st9405?.loaiTru || []).find((x) => x.sangNhom === '8714');
  check('OZV-2203 (2/9 căn cứ): sổ tay 8714 và 9405 có loaiTru 2 chiều kèm canCuLoaiTru nguyên văn đạt checkItem',
    Boolean(
      lt8714 &&
        lt8714.nguon === 'phan87.phan' &&
        lt8714.canCuLoaiTru?.nguon === 'nhom9405.nhom' &&
        S.checkItem('loaiTru', lt8714, S.sourcesFor('8714'), '8714') === null
    ) &&
      Boolean(
        lt9405 &&
          lt9405.nguon === 'nhom9405.nhom' &&
          lt9405.canCuLoaiTru?.nguon === 'nhom8714.nhom' &&
          S.checkItem('loaiTru', lt9405, S.sourcesFor('9405'), '9405') === null
      ) &&
      lt8714.dieuKien !== lt9405.dieuKien &&
      !/;/.test(lt8714.dieuKien) &&
      !/;/.test(lt9405.dieuKien),
    { lt8714, lt9405 });

  const c5Tu8714 = D.canhTu('8714', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '9405');
  const c5Tu9405 = D.canhTu('9405', 'C5', { toiDa: Infinity }).filter((e) => e.toi === '8714');
  const c6Tu8714 = D.canhTu('8714', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '9405');
  const c6Tu9405 = D.canhTu('9405', 'C6', { toiDa: Infinity }).filter((e) => e.toi === '8714');
  const giua = D.canhGiuaNhomConSong(['8714', '9405']).filter((e) => e.loai === 'C5' || e.loai === 'C6');
  const mrTu8714 = D.moRongUngVien(['8714'], q148);
  const mrTu9405 = D.moRongUngVien(['9405'], q148);
  const mrFull8714 = D.moRongUngVien(['8714'], q148Full);
  const mrFull9405 = D.moRongUngVien(['9405'], q148Full);
  check('OZV-2203 (3/9 đồ thị 2 chiều): bảng cạnh C5/C6 8714↔9405, canhGiuaNhomConSong và moRongUngVien kéo 2 chiều cho ca 148',
    c5Tu8714.some((e) => e.nguon === 'phan87.phan' && e.canCuLoaiTru?.nguon === 'nhom9405.nhom') &&
      c5Tu9405.some((e) => e.nguon === 'nhom9405.nhom' && e.canCuLoaiTru?.nguon === 'nhom8714.nhom') &&
      c6Tu8714.length >= 1 &&
      c6Tu9405.length >= 1 &&
      giua.length >= 2 &&
      mrTu8714.some((x) => x.nhom === '9405') &&
      mrTu9405.some((x) => x.nhom === '8714') &&
      mrFull8714.some((x) => x.nhom === '9405') &&
      mrFull9405.some((x) => x.nhom === '8714'),
    { c5Tu8714: c5Tu8714.length, c5Tu9405: c5Tu9405.length, giua: giua.length, mrTu8714, mrTu9405 });

  check('OZV-2203 (4/9 nhomLienQuanSoTay): liên kết hai chiều 8714 ↔ 9405 và 8714 liên kết đủ cụm [8708, 3926, 9405]',
    nhomLienQuanSoTay('8714').includes('9405') &&
      nhomLienQuanSoTay('9405').includes('8714') &&
      ['8708', '3926', '9405'].every((h) => nhomLienQuanSoTay('8714').includes(h) && nhomLienQuanSoTay(h).includes('8714')),
    { rel8714: nhomLienQuanSoTay('8714'), rel9405: nhomLienQuanSoTay('9405') });

  const pb8714 = H.cauPhanBietNhom('8714', ['8714', '9405'], q148);
  const pb8714Full = H.cauPhanBietNhom('8714', ['8714', '9405'], q148Full);
  check('OZV-2203 (5/9 thuận 8714 → 9405): 8714 đứng đầu với [8714, 9405] sinh câu PHAN_BIET_NHOM từ phan87.phan sang 94.05',
    pb8714.length === 1 &&
      pb8714[0].loai === 'PHAN_BIET_NHOM' &&
      pb8714[0].canCu === 'so-tay' &&
      pb8714[0].nguon === 'phan87.phan' &&
      pb8714[0].key.includes('9405') &&
      pb8714[0].key.includes('8714') &&
      pb8714Full.length === 1 &&
      pb8714Full[0].key.includes('9405'),
    { pb8714, pb8714Full });

  const pb9405 = H.cauPhanBietNhom('9405', ['9405', '8714'], q148);
  const pb9405Full = H.cauPhanBietNhom('9405', ['9405', '8714'], q148Full);
  check('OZV-2203 (6/9 thuận 9405 → 8714): 9405 đứng đầu với [9405, 8714] sinh câu PHAN_BIET_NHOM từ nhom9405.nhom sang 87.14',
    pb9405.length === 1 &&
      pb9405[0].loai === 'PHAN_BIET_NHOM' &&
      pb9405[0].canCu === 'so-tay' &&
      pb9405[0].nguon === 'nhom9405.nhom' &&
      pb9405[0].key.includes('8714') &&
      pb9405[0].key.includes('9405') &&
      pb9405Full.length === 1 &&
      pb9405Full[0].key.includes('8714'),
    { pb9405, pb9405Full });

  const g8714 = soTayGates({ hs: '87141090', productText: q148, productName: q148, pool: [{ h4: '9405', from: 'test' }] });
  const g9405 = soTayGates({ hs: '94059290', productText: q148, productName: q148, pool: [{ h4: '8714', from: 'test' }] });
  check('OZV-2203 (7/9 soTayGates 2 chiều): bật cổng SO_TAY_LOAI_TRU cả 2 chiều 87.14 ↔ 94.05 trên ca 148',
    (g8714.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '9405') &&
      (g9405.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '8714'),
    { g8714: g8714.challenges, g9405: g9405.challenges });

  const dcYenXe = 'Yên xe máy bọc da tổng hợp dùng cho xe môtô';
  const dcPhanhXe = 'Phanh đĩa thủy lực dùng cho xe môtô hai bánh';
  const dcDenChum = 'Bộ đèn chùm pha lê treo trần chiếu sáng phòng khách';
  const pbYen8714 = H.cauPhanBietNhom('8714', ['8714', '9405'], dcYenXe);
  const pbYen9405 = H.cauPhanBietNhom('9405', ['9405', '8714'], dcYenXe);
  const pbPhanh8714 = H.cauPhanBietNhom('8714', ['8714', '9405'], dcPhanhXe);
  const pbPhanh9405 = H.cauPhanBietNhom('9405', ['9405', '8714'], dcPhanhXe);
  const pbChum8714 = H.cauPhanBietNhom('8714', ['8714', '9405'], dcDenChum);
  const pbChum9405 = H.cauPhanBietNhom('9405', ['9405', '8714'], dcDenChum);
  const gDc8714 = soTayGates({ hs: '87141010', productText: dcYenXe, productName: dcYenXe });
  const gDc9405 = soTayGates({ hs: '94051999', productText: dcDenChum, productName: dcDenChum });
  check('OZV-2203 (8/9 đối chứng): yên xe máy, phanh đĩa xe môtô và đèn chùm phòng khách không hỏi/kéo/bật cổng oan 87.14 ↔ 94.05',
    pbYen8714.length === 0 &&
      pbYen9405.length === 0 &&
      pbPhanh8714.length === 0 &&
      pbPhanh9405.length === 0 &&
      pbChum8714.length === 0 &&
      pbChum9405.length === 0 &&
      !(gDc8714.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '9405') &&
      !(gDc9405.challenges || []).some((x) => x.gate === 'SO_TAY_LOAI_TRU' && x.target === '8714') &&
      !D.moRongUngVien(['8714'], dcYenXe).some((x) => x.nhom === '9405') &&
      !D.moRongUngVien(['8714'], dcPhanhXe).some((x) => x.nhom === '9405') &&
      !D.moRongUngVien(['9405'], dcDenChum).some((x) => x.nhom === '8714'),
    { pbYen8714, pbYen9405, pbPhanh8714, pbPhanh9405, pbChum8714, pbChum9405, gDc8714: gDc8714.challenges, gDc9405: gDc9405.challenges });

  const ht2 = phanTichHoiTruoc4So({ moTa: q148, ungVien: ['8714', '9405'] });
  const ht4 = phanTichHoiTruoc4So({ moTa: q148, ungVien: cum4 });
  check('OZV-2203 (9/9 phanTichHoiTruoc4So): tách đủ nhánh điều kiện cho [8714, 9405] và toàn cụm 4 nhóm [8708, 3926, 8714, 9405] trên ca 148',
    ht2.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht2.nhanh || []).every((n) => String(n.nguon || '').startsWith('do-thi:C5:')) &&
      new Set((ht2.nhanh || []).map((n) => n.dieuKien)).size === 2 &&
      Boolean(ht2.dapAnDieuKien && ht2.dapAnDieuKien.includes('→ nhóm 8714 (') && ht2.dapAnDieuKien.includes('→ nhóm 9405 (')) &&
      ht4.trangThai === TRANG_THAI_4SO.CHUA_CHOT_NHOM_HOI_TRUOC &&
      (ht4.nhanh || []).every((n) => /^do-thi:C[57]:/.test(String(n.nguon || ''))) &&
      new Set((ht4.nhanh || []).map((n) => n.dieuKien)).size === 4 &&
      cum4.every((h) => ht4.dapAnDieuKien?.includes(`→ nhóm ${h} (`)),
    { ht2: ht2.dapAnDieuKien, ht4: ht4.dapAnDieuKien });
}

// ───────── OZV-2389: quạt giải nhiệt máy biến áp — không hỏi PHAN_BIET 8414↔8504 thừa ─────────
{
  const qQuat = 'quạt giải nhiệt máy biến áp, model gfdd470-150';
  const demQuat = {};
  const pbQuat = H.cauPhanBietNhom('8414', ['8414', '8504'], qQuat, demQuat);
  check('OZV-2389 (thuận): «quạt giải nhiệt máy biến áp» + ứng viên 8504 → KHÔNG hỏi PHAN_BIET_NHOM', pbQuat.length === 0 && (demQuat.lacDe || 0) >= 1, { pbQuat, demQuat });

  const outQuat = {
    status: 'NEED_FACTS',
    results: [{ hs: '841459', hsLevel: 6, confidence: 60, reason: 'thiếu dữ kiện dòng 8 số', duKien: true }],
    missing: ['Model?'],
    missingStructured: missingStructured('841459', { tenHang: qQuat }),
    dossier: {
      product: { nameVi: qQuat },
      hypotheses: [
        { heading4: '8414', subheading6: '841459', confidence: 80 },
        { heading4: '8504', subheading6: '850490', confidence: 20 },
      ],
      alternatives: [{ hs: '850490' }],
    },
    nextAction: { type: 'ASK_USER', questions: [{ questionVi: 'Model là gì?' }] },
  };
  const kqQuat = await voi('on', () => H.apDung(outQuat, { rawAttrs: { tenHang: qQuat } }));
  const qsQuat = kqQuat.nextAction?.questions || [];
  check(
    'OZV-2389 (thuận apDung 841459): chỉ hỏi tiêu chí phân nhánh 841459 (congSuat / chiHoacChuYeu / coLuoiBaoVe), không PHAN_BIET quạt↔8504',
    kqQuat.nextAction?.canCuCauHoi === 'so-tay'
      && !qsQuat.some((q) => q.loai === 'PHAN_BIET_NHOM')
      && qsQuat.some((q) => q.loai === 'DONG_8' && q.khoa === 'congSuat')
      && qsQuat.some((q) => q.loai === 'DONG_8' && q.khoa === 'chiHoacChuYeu')
      && qsQuat.some((q) => q.loai === 'DONG_8' && q.khoa === 'coLuoiBaoVe'),
    qsQuat.map((q) => ({ loai: q.loai, khoa: q.khoa, q: q.questionVi })),
  );

  const qTam = 'tấm tản nhiệt của máy biến áp phân phối';
  const pbTam = H.cauPhanBietNhom('8414', ['8414', '8504'], qTam);
  check('OZV-2389 (ngược): tấm tản nhiệt MBA vẫn hỏi PHAN_BIET_NHOM 8414↔8504 (loaiTru)', pbTam.length >= 1 && pbTam[0].loai === 'PHAN_BIET_NHOM', pbTam);
}

// ───────── #3067 (mục 1): phân biệt đặc tính cơ bản 84.74 ↔ 87.16 (tránh hỏi lạc đề "Rơ moóc trộn bê tông") ─────────
{
  const S = require('../lib/so-tay.js');
  const HD = require('../lib/hop-dong-cau-hoi.js');
  const C = require('../lib/tri-thuc/cua-cau-hoi.js');
  const chu8716 = require('../lib/chu-giai-goc.js').vanBanNhom('8716');
  const st8716 = JSON.parse(fs.readFileSync('data/so-tay/8716.json', 'utf8'));
  const pb8716 = (st8716.phanBiet || []).find((x) => x.neuCo === '8474' && x.neuKhong === '8716');
  const lt8716 = (st8716.loaiTru || []).find((x) => x.sangNhom === '8474');
  const v8716 = S.verifySoTay(st8716, '8716');

  const tachTrich = (t) => String(t || '').split('…').map((s) => s.trim()).filter(Boolean);
  check(
    '#3067 (căn cứ 8716): phanBiet 8474/8716 và loaiTru 8474 dùng cùng nguồn nhom8716.nhom + trích nguyên văn trong data/luat-goc/nhom.jsonl, đạt verifySoTay',
    Boolean(pb8716 && lt8716)
      && pb8716.nguon === 'nhom8716.nhom'
      && lt8716.nguon === 'nhom8716.nhom'
      && pb8716.trich === lt8716.trich
      && pb8716.nguonLoai === 'AI_DA_KIEM'
      && tachTrich(pb8716.trich).length >= 2
      && tachTrich(pb8716.trich).every((f) => chu8716.includes(f))
      && S.checkItem('phanBiet', pb8716, S.sourcesFor('8716'), '8716') === null
      && S.checkItem('loaiTru', lt8716, S.sourcesFor('8716'), '8716') === null
      && v8716.loai.length === 0
      && v8716.dat === v8716.tong
      && st8716.kiemTra?.tong === v8716.tong
      && st8716.kiemTra?.dat === v8716.dat,
    { pb8716, lt8716, loai: v8716.loai, dat: v8716.dat, tong: v8716.tong },
  );

  check(
    '#3067 (câu sạch): phanLoaiCau === DU_KIEN và laCauHaiVe === false',
    C.phanLoaiCau(pb8716.hoi) === 'DU_KIEN'
      && C.laCauHaiVe({ noiDung: pb8716.hoi, luaChon: [{ value: 'CO' }, { value: 'KHONG' }] }) === false,
    pb8716.hoi,
  );

  const q3067 = 'trạm nghiền đá di động lắp trên rơ moóc bánh lốp (phễu cấp liệu rung, máy nghiền búa/phản kích dẫn động puli, băng tải ra liệu), không tự hành';
  const qSang = 'trạm sàng di động lắp trên rơ moóc bánh lốp';
  const qBeTong = 'rơ moóc trộn bê tông kéo sau xe tải';
  const qContainer = 'sơ mi rơ moóc sàn phẳng chở container 40 feet';
  const qCoDinh = 'máy nghiền hàm đá công nghiệp lắp cố định trong mỏ đá';

  check(
    '#3067 (khopPhanBiet 2 chiều): khớp trạm nghiền đá di động, trạm sàng di động, rơ moóc trộn bê tông; KHÔNG khớp rơ moóc container thuần hay máy cố định',
    Boolean(H.khopPhanBiet(pb8716.hoi, q3067, '8474', '8716'))
      && Boolean(H.khopPhanBiet(pb8716.hoi, q3067, '8716', '8474'))
      && Boolean(H.khopPhanBiet(pb8716.hoi, qSang, '8474', '8716'))
      && Boolean(H.khopPhanBiet(pb8716.hoi, qSang, '8716', '8474'))
      && Boolean(H.khopPhanBiet(pb8716.hoi, qBeTong, '8474', '8716'))
      && Boolean(H.khopPhanBiet(pb8716.hoi, qBeTong, '8716', '8474'))
      && H.khopPhanBiet(pb8716.hoi, qContainer, '8474', '8716') === null
      && H.khopPhanBiet(pb8716.hoi, qContainer, '8716', '8474') === null
      && H.khopPhanBiet(pb8716.hoi, qCoDinh, '8474', '8716') === null,
    {
      k3067: H.khopPhanBiet(pb8716.hoi, q3067, '8474', '8716'),
      kSang: H.khopPhanBiet(pb8716.hoi, qSang, '8474', '8716'),
      kBeTong: H.khopPhanBiet(pb8716.hoi, qBeTong, '8474', '8716'),
      kContainer: H.khopPhanBiet(pb8716.hoi, qContainer, '8474', '8716'),
    },
  );

  // Đường 1: lib/hoi-theo-so-tay.js (HS_HOI_THEO_SO_TAY=on)
  const laCauBayBeTong = (s) => /Hàng có phải là "Rơ moóc trộn bê tông" không\?/i.test(String(s || ''));
  const taoOut3067 = (top, alt, moTa) => ({
    status: 'NEED_FACTS',
    results: [{ hs: top, hsLevel: top.length, confidence: 60, reason: 'thiếu dữ kiện', duKien: true }],
    missing: ['Thông số?'],
    missingStructured: [],
    dossier: {
      product: { nameVi: moTa },
      hypotheses: [
        { heading4: top.slice(0, 4), ...(top.length >= 6 ? { subheading6: top } : {}), confidence: 60 },
        { heading4: alt.slice(0, 4), ...(alt.length >= 6 ? { subheading6: alt } : {}), confidence: 40 },
      ],
      alternatives: [{ hs: alt }],
    },
    nextAction: { type: 'ASK_USER', questions: [{ attribute: null, questionVi: 'Thông số?', whereToFind: 'catalogue' }] },
  });
  const kq1 = await voi('on', () => H.apDung(taoOut3067('847420', '8716', q3067), { rawAttrs: { tenHang: q3067 } }));
  const kq1Dao = await voi('on', () => H.apDung(taoOut3067('8716', '847420', q3067), { rawAttrs: { tenHang: q3067 } }));
  const kq1BeTong = await voi('on', () => H.apDung(taoOut3067('847431', '8716', qBeTong), { rawAttrs: { tenHang: qBeTong } }));
  const pb1Cont = H.cauPhanBietNhom('8716', ['8716', '8474'], qContainer);
  check(
    '#3067 (Đường 1 hoi-theo-so-tay): ca trạm nghiền đá [847420, 8716] cả 2 chiều và ca rơ moóc trộn bê tông hỏi câu đặc tính cơ bản (nhom8716.nhom), không hỏi bẫy trộn bê tông; container thuần không bị hỏi oan',
    kq1.nextAction.questions[0]?.loai === 'PHAN_BIET_NHOM'
      && kq1.nextAction.questions[0]?.nguon === 'nhom8716.nhom'
      && /đặc tính cơ bản của máy/.test(kq1.nextAction.questions[0]?.questionVi || '')
      && (kq1.nextAction.questions[0]?.khoa || "").includes("8474")
      && (kq1.nextAction.questions[0]?.khoa || "").includes("8716")
      && !kq1.nextAction.questions.some((q) => laCauBayBeTong(q.questionVi))
      && kq1Dao.nextAction.questions[0]?.loai === 'PHAN_BIET_NHOM'
      && /đặc tính cơ bản của máy/.test(kq1Dao.nextAction.questions[0]?.questionVi || '')
      && kq1BeTong.nextAction.questions[0]?.loai === 'PHAN_BIET_NHOM'
      && /đặc tính cơ bản của máy/.test(kq1BeTong.nextAction.questions[0]?.questionVi || '')
      && !kq1BeTong.nextAction.questions.some((q) => laCauBayBeTong(q.questionVi))
      && pb1Cont.length === 0,
    { q1: kq1.nextAction.questions, q1Dao: kq1Dao.nextAction.questions, q1BeTong: kq1BeTong.nextAction.questions, pb1Cont },
  );

  // Đường 2: lib/hop-dong-cau-hoi.js (cauPhanBietUngVien)
  const hdThuan = HD.cauPhanBietUngVien({ ungVien: ['847420', '871640'], productText: q3067 });
  const hdNguoc = HD.cauPhanBietUngVien({ ungVien: ['871640', '847420'], productText: q3067 });
  check(
    '#3067 (Đường 2 hop-dong-cau-hoi): [847420, 871640] cả 2 chiều chỉ sinh đúng 1 câu phân biệt đặc tính cơ bản (khử trùng loaiTru), không sinh câu bẫy Rơ moóc trộn bê tông',
    hdThuan.questions.length === 1
      && hdNguoc.questions.length === 1
      && hdThuan.questions[0].nguon === 'nhom8716.nhom'
      && hdThuan.questions[0].khopMoTa === true
      && /đặc tính cơ bản của máy/.test(hdThuan.questions[0].questionVi)
      && !laCauBayBeTong(hdThuan.questions[0].questionVi)
      && hdThuan.questions[0].factKey === hdNguoc.questions[0].factKey,
    { hdThuan: hdThuan.questions, hdNguoc: hdNguoc.questions },
  );

  // Đường 3: lib/tri-thuc/cua-cau-hoi.js (hopNhatCauHoi + apDungTraLoi)
  const c3067 = C.hopNhatCauHoi({ ungVien: ['8474', '8716'], moTa: q3067 });
  const cCont = C.hopNhatCauHoi({ ungVien: ['8716', '8474'], moTa: qContainer });
  const cau3 = c3067.cauCoTheHoi[0];
  const tlCo = C.apDungTraLoi(['8474', '8716'], cau3, 'CO');
  const tlKhong = C.apDungTraLoi(['8474', '8716'], cau3, 'KHONG');
  const tlKhongRo = C.apDungTraLoi(['8474', '8716'], cau3, 'KHONG_RO');
  check(
    // Rút cờ hai chiều theo soát mẫu #3109: câu có tiền giả định "rơ moóc" là một chiều. Máy đứng riêng 84.74 không phải rơ moóc
    // trả lời "Không" không thể bị loại khỏi 84.74; chỉ "Có" mới loại 87.16.
    '#3067 (Đường 3 cua-cau-hoi): [8474, 8716] chỉ ra đúng 1 câu DU_KIEN sạch một chiều (không còn bẫy Rơ moóc trộn bê tông): apDungTraLoi CO → 8474, KHONG → giữ cả hai, KHONG_RO → giữ cả hai',
    c3067.cauCoTheHoi.length === 1
      && cCont.cauCoTheHoi.length === 1
      && cau3.nguon === 'SO_TAY'
      && cau3.loaiCau === 'DU_KIEN'
      && /đặc tính cơ bản của máy/.test(cau3.noiDung)
      && !c3067.cauCoTheHoi.some((q) => laCauBayBeTong(q.noiDung))
      && cau3.motChieu === true
      && cau3.canCuCau.length === 1
      && JSON.stringify(tlCo.conSong) === JSON.stringify(['8474'])
      && JSON.stringify(tlCo.biLoai.map((x) => x.ma)) === JSON.stringify(['8716'])
      && JSON.stringify(tlKhong.conSong) === JSON.stringify(['8474', '8716'])
      && tlKhong.biLoai.length === 0
      && JSON.stringify(tlKhongRo.conSong) === JSON.stringify(['8474', '8716']),
    { cauCoTheHoi: c3067.cauCoTheHoi, tlCo, tlKhong, tlKhongRo },
  );
}

// ───────── Câu "hàng thuộc loại nào": một khuôn, hỏi đúng một tầng, không nêu số mã (ca máy thật 23/12: "Túi xách nữ") ─────────
{
  const { cauChonCon, cauChonGiua, cauNhanMot, cauChonPhanNhom, maCuaLuaChon, NHAN_CON_LAI } = require('../lib/so-tay-cau-hoi.js');
  const { taxData } = require('../lib/data.js');
  const tree = require('../lib/hs-tree.js');
  const { docTraLoiBoSung, chotDong8TuTraLoi, cungChuCau, traLoiCoKhong } = require('../lib/doc-tra-loi-bo-sung.js');
  const TUI = { tenHang: 'Túi xách nữ' };
  const kq = await voi('on', () => H.apDung(ketQuaGia('420222', TUI, {}, ['420221']), { rawAttrs: TUI }));
  const q = kq.nextAction.questions.find((x) => x.loai === 'PHAN_NHOM_6');
  check('túi xách nữ: hỏi mặt ngoài làm bằng gì, không bắt chọn lại vali hay túi, không nêu số mã', q && JSON.stringify(q.options) === JSON.stringify(['Mặt ngoài bằng da thuộc hoặc da thuộc tổng hợp', 'Mặt ngoài bằng tấm plastic hoặc vật liệu dệt', NHAN_CON_LAI, 'Chưa rõ']) && /^Trong "Túi xách tay/.test(q.questionVi) && !/\d{4}/.test(q.questionVi) && JSON.stringify(q.ungVienPhanBiet) === JSON.stringify(['420221', '420222', '420229']), q);
  const TUI2 = { tenHang: 'Túi xách nữ | Bổ sung: Mặt ngoài bằng tấm plastic hoặc vật liệu dệt' };
  const kq2 = await voi('on', () => H.apDung(ketQuaGia('420222', TUI2, {}, ['420221']), { rawAttrs: TUI2 }));
  check('khách đã chọn một lựa chọn của câu phân nhóm: không hỏi lại câu đó', !kq2.nextAction.questions.some((x) => x.loai === 'PHAN_NHOM_6'), kq2.nextAction.questions);

  // Dấu trỏ chú thích của bản in không ra tới khách; ô đã gửi từ trước khi bỏ dấu vẫn đọc được.
  const lop = cauChonCon('4011').options[1]; check('4011: ô không còn dấu "(1)", ô cũ còn dấu vẫn đọc ra 4011.20', lop === 'Loại dùng cho ô tô khách (buses) hoặc ô tô chở hàng (lorries)' && ['Loại dùng cho ô tô khách (buses) (1) hoặc ô tô chở hàng (lorries)', lop].every((o) => maCuaLuaChon('4011', o).length > 0 && maCuaLuaChon('4011', o).every((h) => h.startsWith('401120'))), lop);
  const xe = cauChonCon('870321~r16449').options; check('870321: "Ô tô kiểu Sedan (SEN) (1)" và "(SEN)(1)" là một ô, cả hai ô cũ vẫn đọc được', xe.filter((o) => /Sedan/.test(o)).join() === 'Ô tô kiểu Sedan' && ['Ô tô kiểu Sedan (SEN)(1)', 'Ô tô kiểu Sedan (SEN) (1)'].every((o) => maCuaLuaChon('870321', o).length === 2), xe);
  const luc = Date.now(); for (const x of ['(1) ', '( ', ' ', '(SEN']) { maCuaLuaChon('4011', x.repeat(40000)); cungChuCau(x.repeat(40000), lop); } check('ô dài 40.000 từ lặp: đọc dưới 2 giây', Date.now() - luc < 2000, Date.now() - luc);
  // Khách gõ lại ô cũ còn dấu, hay ERP chỉ gửi chữ câu cũ: mọi đường so chữ đều nhận ra
  for (const [pn6, o, ma] of [['721123', 'Dạng đai và dải(SEN), chiều rộng không quá 400 mm', '72112320'], ['711890', 'Tiền bằng vàng, loại pháp định (*) hoặc không phải loại pháp định', '71189010'], ['210111', 'Cà phê hòa tan (1)', '2101111']]) check(`gõ ô cũ còn dấu "${o.slice(0, 30)}…": đọc là khách chọn ${ma}`, docTraLoiBoSung({ tenHang: `Hàng thử | Bổ sung: ${o}`, top6: pn6, lichSuLuot: [null] }).traLoiDong.get(ma)?.ketQua === 'CO');
  const cauNay = cauChonCon('4011').questionVi; const cauCu = cauNay.replace('(buses)', '(buses) (1)'); check('chữ câu cũ còn dấu và chữ câu nay là một câu, cả khi bị cắt; số thật trong ngoặc thì không bỏ', cauCu !== cauNay && [160, 200, 600].every((n) => cungChuCau(cauCu.slice(0, n), cauNay) && cungChuCau(cauNay.slice(0, n), cauCu)) && !cungChuCau('Loại nặng (100) kg', 'Loại nặng (200) kg'));
  const DANH_SO = ['(1) không (2) có', '(1) Không\n(2) Có', '(1) có (2) không']; const haiCau = (chu) => docTraLoiBoSung({ tenHang: `Giày | Bổ sung: ${chu}`, top6: '640319', lichSuLuot: [{ questions: [{ factKey: 'laDong:64031910', options: ['Có', 'Không'] }] }] }).traLoiDong;
  check('khách đánh số hai câu đáp thì không dính thành một câu "không có"; "Có.", "Không ạ" vẫn đọc được', DANH_SO.every((x) => traLoiCoKhong(x) === null && !haiCau(x).size) && haiCau('Không ạ.').get('64031910')?.ketQua === 'KHONG' && traLoiCoKhong('Có.') === 'Có' && traLoiCoKhong('Không ạ!') === 'Không', DANH_SO.map((x) => [traLoiCoKhong(x), haiCau(x).size]));
  check('một loại hàng duy nhất: câu có / không theo chữ biểu đã gọt; "Loại khác", "sản phẩm khác", tên phải cắt bớt thì không hỏi được như vậy', ['Các sản phẩm khác bằng sắt hoặc thép', 'Đồ nội thất khác và các bộ phận của chúng', `Máy ${'và thiết bị '.repeat(40)}`].every((x) => cauNhanMot(x) === null) && cauNhanMot('Bơ và các chất béo khác tách từ sữa') !== null && cauNhanMot('- - Van nối có núm (1):') === 'Hàng có phải là "Van nối có núm" không?' && cauNhanMot('- - Loại khác:') === null && cauNhanMot('- - - Loại khác, bằng đồng (SEN)') === null);
  // Tên nhóm gộp nhiều món: mỗi món một ô; vế nói tiếp ("các bộ phận của chúng", "phế liệu từ các loại trên") ở liền món trước nó, không đứng một mình; quá tám ô thì để nguyên tên
  const nhom4 = [...new Set(Object.keys(taxData).map((k) => k.slice(0, 4)))].filter((h) => tree.nodeOf(h)?.tenVi?.includes(';')); const oCua = (...ds) => cauChonGiua([...ds, 'x'].map((h) => ({ ten: tree.nodeOf(h)?.tenVi ?? 'Vật thử', la: [h] })), { tach: true }).con;
  const dut = nhom4.filter((h) => oCua(h).some((c) => /^(?:các )?(?:bộ phận|phế liệu|bột và phế liệu|dẫn xuất|phụ kiện|chìa)[^;]*(?:chúng|trên|đó)(?=$|,| trừ)|^trừ /iu.test(c.nhan)));
  check(`${nhom4.length} nhóm gộp: không ô nào là một vế nói tiếp đứng một mình`, nhom4.length > 350 && dut.length === 0, dut);
  check('4012 và 8716 tách đúng món; tách mà quá tám ô thì mỗi nhóm một ô', JSON.stringify(oCua('4012').map((c) => [c.nhan.slice(0, 11), c.la[0]])) === JSON.stringify([['Lốp bằng ca', '4012'], ['Lốp đặc hoặ', '4012'], ['Vật thử', 'x']]) && oCua('8716').map((c) => c.nhan).join('|') === 'Rơ-moóc và sơ mi rơ-moóc|Xe khác, không có cơ cấu đẩy cơ khí; các bộ phận của chúng|Vật thử' && oCua('4012').length === 3 && oCua('4012', '8201', '3807').length === 4, [oCua('8716'), oCua('4012', '8201', '3807').map((c) => c.nhan.slice(0, 30))]);

  // Khách chọn "Loại khác" ở câu chọn dòng: biết chắc câu đã hỏi thì chốt dòng Loại khác, không biết thì không đoán.
  const tl = (lichSuLuot) => docTraLoiBoSung({ tenHang: `bo mạch | Bổ sung: ${NHAN_CON_LAI}`, top6: '853400', lichSuLuot });
  const co = tl([{ questions: [{ khoa: 'chon_dong_853400', options: H.cauChonDong('853400').options }] }]);
  check('chọn "Loại khác" ở câu chọn dòng 853400: mọi dòng có tên là KHÔNG, chốt 85340090', chotDong8TuTraLoi({ pn6: '853400', productText: 'bo mạch', traLoiDong: co.traLoiDong })?.hs === '85340090' && co.khoaDaTraLoi.has('chon_dong_853400'), [...co.traLoiDong]);
  check('ca ngược: không biết câu nào đã hỏi thì "Loại khác" không chốt dòng', tl([]).traLoiDong.size === 0);

  // Danh sách bị cắt bớt (19.05 có 9 dòng): lựa chọn cuối gồm cả dòng có tên chưa nêu, nên không bao giờ chốt "Loại khác".
  const banh = cauChonCon('190590');
  check('190590 quá 8 lựa chọn: lựa chọn cuối là "chưa nêu ở trên", đủ mã của cả 9 dòng', banh.options.at(-2) === 'Loại khác, chưa nêu ở trên' && banh.ungVienPhanBiet.length === 9 && banh.ungVienPhanBiet.includes('19059080'), banh);
  const tlBanh = docTraLoiBoSung({ tenHang: `bánh | Bổ sung: ${NHAN_CON_LAI}`, top6: '190590', lichSuLuot: [{ questions: [{ khoa: 'chon_dong_190590', options: banh.options }] }] });
  check('câu 190590 không có lựa chọn "Loại khác" trần thì không loại dòng nào', tlBanh.traLoiDong.size === 0, [...tlBanh.traLoiDong]);

  // Câu phân nhóm hai tầng của cùng một nhóm: khoá khác nhau, trả lời tầng trên không xoá câu tầng dưới.
  const tang1 = H.cauPhanNhom6({ h4: '4202', top: '4202', ungVien6: [], text: '' }); const tang2 = H.cauPhanNhom6({ h4: '4202', top: '420291', ungVien6: ['420292'], text: '' });
  check('khoá câu phân nhóm theo nút đang hỏi: phan_nhom_4202 và phan_nhom_42029', tang1.key === 'phan_nhom_4202' && tang2.key === 'phan_nhom_42029', [tang1.key, tang2.key]);
  const HOP = { tenHang: `Hộp đựng kính | Bổ sung: ${NHAN_CON_LAI}` };
  const kqHop = await voi('on', () => H.apDung(ketQuaGia('420291', HOP, {}, ['420292']), { rawAttrs: HOP, lichSuLuot: [{ questions: [{ khoa: 'phan_nhom_4202', options: tang1.options }] }] }));
  check('đã chọn "Loại khác" ở tầng trên thì vẫn hỏi chất liệu mặt ngoài ở tầng dưới', kqHop.nextAction.questions.some((x) => x.khoa === 'phan_nhom_42029'), kqHop.nextAction.questions.map((x) => x.khoa));
  const den = cauChonPhanNhom('8539', { dau: '853951', khac: ['853952', '853921'] });
  check('mã đang phân vân nằm đều ở hai nhánh thì hỏi ở tầng trên, không bỏ sót mã nào', ['853951', '853952', '853921'].every((m) => den.ungVienPhanBiet.includes(m)), den);
  const nho = cauChonPhanNhom('8523', { khac: ['852359', '852380'], chi: ['852359', '852380'] });
  check('hai dòng "Loại khác" ở hai tầng khác nhau không bị gộp', nho && nho.options.length === 3 && new Set(nho.options).size === 3, nho);

  // Mọi nơi gửi câu dự phòng đều đủ khoá và mã, không ra khoá rỗng "chonDong8:".
  const { ganHopDongCauHoi } = require('../lib/hop-dong-cau-hoi.js'); const { cauGui } = require('../lib/so-tay-cau-hoi.js');
  const duPhong = ganHopDongCauHoi({ results: [{ hs: '19059000' }], nextAction: { questions: H.cauDuPhongSauLoc({ hs: '19059000' }).map(cauGui) } }).nextAction.questions[0];
  check('câu dự phòng qua hợp đồng câu hỏi: factKey chonDong8:190590, có mã và chênh thuế', duPhong.factKey === 'chonDong8:190590' && duPhong.ungVienPhanBiet.length === 9 && Boolean(duPhong.tacDongThue), duPhong);

  // Quét cả biểu: không lựa chọn trùng chữ, không quá 8 lựa chọn, không số mã nào ngoài số nằm trong chính chữ biểu thuế.
  const ma8 = Object.keys(taxData).filter((k) => k.length === 8);
  const pn6 = [...new Set(ma8.map((k) => k.slice(0, 6)))];
  const RE_SO = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6}(?:\d{2})?\b/g;
  let chuBieu = '';
  for (const n of tree.tree().nodes.values()) chuBieu += `${n.tenVi || ''} ${n.tenEn || ''}\n`;
  for (const p of pn6) for (const n of tree.tangCua(p).tang) chuBieu += `${n.tenVi}\n`; // tiêu đề không mã số cũng là chữ biểu
  const soTrongBieu = new Set(chuBieu.match(RE_SO));
  const loi = []; let dem = 0;
  const xem = (ten, c, phaiPhu) => {
    if (!c) return;
    dem += 1;
    const o = c.options.slice(0, -1);
    if (new Set(o.map((x) => x.toLowerCase())).size !== o.length) loi.push([ten, 'trùng']);
    if (o.length > 8 || o.some((x) => x.length > 251)) loi.push([ten, 'dài']);
    if ((c.questionVi.match(RE_SO) || []).some((x) => !soTrongBieu.has(x))) loi.push([ten, 'số mã']);
    if (!phaiPhu.every((m) => c.ungVienPhanBiet.some((u) => u.startsWith(m)))) loi.push([ten, 'thiếu mã đang phân vân']);
  };
  for (let i = 0; i + 1 < pn6.length; i += 1) {
    const [a, b] = [pn6[i], pn6[i + 1]];
    if (a.slice(0, 4) === b.slice(0, 4)) { xem(`${a}|${b}`, cauChonPhanNhom(a.slice(0, 4), { dau: a, khac: [b] }), [a, b]); xem(`nhom ${a.slice(0, 4)}`, cauChonPhanNhom(a.slice(0, 4)), pn6.filter((k) => k.startsWith(a.slice(0, 4)))); xem(`chi ${a}|${b}`, cauChonPhanNhom(a.slice(0, 4), { khac: [a, b], chi: [a, b] }), [a, b]); }
    xem(a, cauChonCon(a), ma8.filter((k) => k.startsWith(a)));
  }
  check(`quét cả biểu ${dem} câu: 0 lựa chọn trùng, 0 câu quá 8 lựa chọn, 0 số mã do máy chèn, đủ mã đang phân vân`, dem > 9000 && !loi.length, { dem, loi: loi.slice(0, 8) });
}

// ───────── Câu chọn nêu đủ tên trong biểu, kể cả tiêu đề không mã số ("Van đường ống nước" ở 8481.80); ô khách bấm đọc lại đúng các mã của ô đó ─────────
{
  const { cauChonCon, maCuaLuaChon, nhanLuaChon, NHAN_CON_LAI } = require('../lib/so-tay-cau-hoi.js');
  const { docTraLoiBoSung, luaChonCuaKhach, traiLuaChon } = require('../lib/doc-tra-loi-bo-sung.js');
  const tree = require('../lib/hs-tree.js');
  const NUOC = 'Van đường ống nước';
  const van = H.cauDuPhongSauLoc({ hs: '848180' })[0];
  check('8481.80 nêu "Van đường ống nước" gồm ba mã .61 .62 .63, không còn ô trơ "Bằng đồng hoặc hợp kim đồng"', van.options.includes(NUOC) && maCuaLuaChon('848180', NUOC, van.options).join() === '84818061,84818062,84818063' && !van.options.some((o) => /^Bằng/.test(o)), van.options);

  // Đối chiếu độc lập: kho luật (data/luat-goc/bieu.jsonl) dựng theo số gạch in trong biểu, không qua lib/hs-tree.js.
  const ten = new Map(); const con = new Map();
  for (const d of fs.readFileSync('data/luat-goc/bieu.jsonl', 'utf8').split('\n').filter(Boolean)) { const o = JSON.parse(d); ten.set(o.id, o.nguyenVan); if (o.cha) con.set(o.cha, [...(con.get(o.cha) || []), o.id]); }
  const la = (id) => (/^bieu:\d{8}$/.test(id) ? [id.slice(5)] : (con.get(id) || []).flatMap(la));
  const gon = (ds) => [...new Set(ds)].sort().join();
  const chu = (t) => nhanLuaChon(String(t).normalize('NFC').replace(/ ?\((?:\*|SEN|\d{1,2})\)/g, '')).toLowerCase().replace(/hoá/g, 'hóa').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); // bỏ dấu trỏ chú thích và cách bỏ dấu thanh
  let nut = 0; let cau = 0; let o = 0; let don = 0; const thieu = []; const docSai = []; const cungDay = [];
  for (const [id, ds] of con) {
    const so = /^bieu:(\d{4,6})$/.exec(id)?.[1];
    if (!so || so.startsWith('98') || ds.length < 2) continue;
    nut += 1;
    const theoTen = new Map();
    for (const c of ds) if (!/^loại khác$/.test(chu(ten.get(c)))) theoTen.set(chu(ten.get(c)), [...(theoTen.get(chu(ten.get(c))) || []), ...la(c)]);
    const q = cauChonCon(so); if (!q) continue;
    cau += 1;
    const doc = q.options.slice(0, -1).map((x) => [x, maCuaLuaChon(so, x, q.options)]); const tat = doc.flatMap(([, ma]) => ma); o += doc.length;
    if (doc.some(([, ma]) => !ma.length) || gon(tat) !== gon(la(id)) || tat.length !== la(id).length) docSai.push(so);
    if (q.options.some((x) => /cùng dãy/.test(x))) cungDay.push(so);
    const conLai = doc.find(([x]) => /chưa nêu/.test(x))?.[1] || []; // quá tám ô thì phần cuối dồn vào "Loại khác, chưa nêu ở trên"
    for (const [t, ma] of theoTen) { if (doc.some(([x, m]) => chu(x) === t && gon(m) === gon(ma))) continue; if (ma.every((h) => conLai.includes(h))) don += 1; else thieu.push([so, t.slice(0, 60)]); }
  }
  check(`${cau} câu ở ${nut} nút ngoài Chương 98: mọi tên trong kho luật là một ô mang đúng tập mã (${don} tên dồn vào ô cuối vì quá tám ô)`, cau > 3500 && nut === cau && thieu.length === 0, { nut, cau, thieu: thieu.length, vd: thieu.slice(0, 5) });
  check(`${o} ô: đọc lại thì mỗi mã nằm trong đúng một ô; không còn ô "cùng dãy với"`, docSai.length === 0 && cungDay.length === 0, { docSai: docSai.slice(0, 8), cungDay });

  // Tên 85235 lấy ở kho luật, chỉ cho câu hỏi: bước chọn phân nhóm 6 số và sổ tay cũng đọc `tenVi`, nên ở đó vẫn trống như trước.
  check('8523 nêu "Phương tiện lưu trữ thông tin bán dẫn" mà tenVi của nút 85235 không đổi', cauChonCon('8523').options.includes('Phương tiện lưu trữ thông tin bán dẫn') && tree.nodeOf('85235').tenVi === null, cauChonCon('8523').options);

  // Ô khách đã thấy là con của chính nút; câu có / không về một dòng thì khách không thấy dòng cha, nên tính cả dòng sâu hơn trùng tên.
  check('7315 "Xích khác": bấm ô thì chỉ là các mã của ô đó; không biết khách đã thấy gì thì gồm cả dòng trùng tên dưới 7315.12', maCuaLuaChon('7315', 'Xích khác', cauChonCon('7315').options).every((h) => h.startsWith('73158')) && maCuaLuaChon('7315', 'Xích khác').some((h) => h.startsWith('731512')), maCuaLuaChon('7315', 'Xích khác'));

  // Ô của câu gửi trước đây (tên dòng con, "cùng dãy với …") vẫn đọc được; chữ lạ thì không.
  check('ô cũ ở 8481.80 vẫn đọc ra đủ mã, chữ không phải ô nào thì rỗng', maCuaLuaChon('848180', 'Bằng đồng hoặc hợp kim đồng').join() === '84818011,84818013' && maCuaLuaChon('984943', 'Loại khác, cùng dãy với "Có thể tích ngoài không quá 300 cm3"').includes('98494329') && maCuaLuaChon('848180', 'Van tủ lạnh').length === 0);

  // Khách bấm "Van dùng cho săm" rồi nói lại "à nhầm, van đường ống nước": theo lời sau, không báo trái.
  const chon = (...loi) => luaChonCuaKhach({ facts: [{ key: 'chonDong8:848180', valueVi: 'Van dùng cho săm' }], boSungList: loi, lichSuLuot: [{ questions: [{ factKey: 'chonDong8:848180', options: van.options }] }] });
  check('đổi ý bằng tên tiêu đề không mã số: mã 8481.80.63 không bị báo trái', traiLuaChon('84818063', chon('à nhầm, van đường ống nước')) === null);
  check('ca ngược: không đổi ý thì mã 8481.80.63 trái ô "Van dùng cho săm"', /không theo điều khách đã chọn/.test(traiLuaChon('84818063', chon('hàng mới')) || ''));

  // "Loại khác" của 9849.18 là một tiêu đề, bên dưới còn dòng có tên .90: chọn nó thì chỉ loại ba dòng kia.
  const loXo = docTraLoiBoSung({ tenHang: `lò xo | Bổ sung: ${NHAN_CON_LAI}`, top6: '984918', lichSuLuot: [{ questions: [{ khoa: 'chon_dong_984918', options: cauChonCon('984918').options }] }] }).traLoiDong;
  check('9849.18 chọn "Loại khác": loại .10 .20 .30, giữ .90', ['98491810', '98491820', '98491830'].every((h) => loXo.get(h)?.ketQua === 'KHONG') && !loXo.has('98491890'), [...loXo.keys()]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
