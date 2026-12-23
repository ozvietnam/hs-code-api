#!/usr/bin/env node
// #2700 (H-1, H-6, H-9) + #2695 mục 2 — câu hỏi gửi khách của /api/classify phải bám sản phẩm.
// Ca thật qua ERP (đơn OZ-2026-0560): "Dây thun TPU – T4024 (12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm…)" 39269099
// bị hỏi "Loại nhựa… (PE, PP, PVC…)" dù đã ghi TPU, và "Hàng cụ thể là loại gì (ví dụ "khóa cửa", "đèn pha", "rơ le")?"
// — ví dụ lạc nhóm. Ca Cổng thật #2695: "động cơ điện 1 chiều 24V, 2.2W" bị hỏi "1 pha hay 3 pha?".
// Hậu xử lý TẤT ĐỊNH (lib/hoi-theo-so-tay.js sau HS_HOI_THEO_SO_TAY) + máy dò trường khai (data/attributes.json,
// data/chapter-declaration-fields.json): không LLM, không đổi mã / độ tự tin / status.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
console.error = () => {};
console.warn = () => {};
const H = require('../lib/hoi-theo-so-tay.js');
const { batTachTruongKhaiHoi } = require('../lib/compliance-data.js');
const { missingStructured } = require('../lib/declaration-fields');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`.slice(0, 900)); } };
const voi = (gt, fn) => { const cu = process.env.HS_HOI_THEO_SO_TAY; if (gt == null) delete process.env.HS_HOI_THEO_SO_TAY; else process.env.HS_HOI_THEO_SO_TAY = gt; try { return fn(); } finally { if (cu == null) delete process.env.HS_HOI_THEO_SO_TAY; else process.env.HS_HOI_THEO_SO_TAY = cu; } };
const ketQua = (hs, raw) => ({
  status: 'NEED_FACTS',
  nextAction: { type: 'ASK_USER', questions: [{ attribute: null, questionVi: 'Thông số kỹ thuật khác của hàng?' }] },
  results: [{ hs, hsLevel: hs.length, confidence: 55, duKien: true }],
  missing: ['Thông số kỹ thuật khác của hàng?'],
  missingStructured: missingStructured(hs, raw),
  dossier: { product: { nameVi: raw.tenHang }, unknowns: [], conditions: [], alternatives: [] },
  engine: { gates: [] },
});
const chay = (hs, raw) => voi('on', () => H.apDung(ketQua(hs, raw), { rawAttrs: raw }));
const cauCua = (kq) => (kq.nextAction?.questions || []).map((q) => q.questionVi);
const coCau = (kq, re) => cauCua(kq).some((q) => re.test(q));

const TPU = { tenHang: 'Dây thun TPU – T4024 (12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử)' };
const KHONG_VAT_LIEU = { tenHang: 'Dây thun buộc hàng, dùng để cột sản phẩm' };
const DC = { tenHang: 'động cơ điện 1 chiều 24V, 2.2W' };
const AC = { tenHang: 'Động cơ điện xoay chiều 220V, công suất 200W' };

// 1) Máy dò trường khai: TPU là loại nhựa; DC không có số pha; ca ngược giữ nguyên.
{
  const k = (hs, raw) => missingStructured(hs, raw).map((f) => f.key);
  check('trường khai: "TPU" ⇒ không thiếu polymerType', !k('39269099', TPU).includes('polymerType'), k('39269099', TPU));
  check('trường khai (ca ngược): không nêu vật liệu ⇒ vẫn thiếu polymerType', k('39269099', KHONG_VAT_LIEU).includes('polymerType'), k('39269099', KHONG_VAT_LIEU));
  check('trường khai: chữ "sản phẩm" bỏ dấu ("san pham") KHÔNG bị đọc thành nhựa SAN', k('39269099', { tenHang: 'Móc treo sản phẩm' }).includes('polymerType'));
  check('trường khai: động cơ 1 chiều ⇒ không hỏi số pha', !k('85013170', DC).includes('phaseCount'), k('85013170', DC));
  check('trường khai: "DC 24V" ⇒ không hỏi số pha', !k('85013170', { tenHang: 'Motor DC 24V 3.5W' }).includes('phaseCount'));
  check('trường khai (ca ngược): động cơ xoay chiều không nêu pha ⇒ vẫn hỏi số pha', k('85015119', AC).includes('phaseCount') || k('85014019', AC).includes('phaseCount'), [k('85015119', AC), k('85014019', AC)]);
  check('trường khai: "2.2W" ⇒ không hỏi công suất', !k('85013170', DC).includes('power'));
}

// 2) Ca TPU qua hậu xử lý câu hỏi (HS_HOI_THEO_SO_TAY=on như máy thật).
for (const hs of ['39269099', '392690']) {
  const kq = chay(hs, TPU);
  check(`[${hs}] TPU: không còn câu loại nhựa PE/PP/PVC`, !coCau(kq, /loại nhựa|PE, PP, PVC/i), cauCua(kq));
  check(`[${hs}] TPU: không còn ví dụ lạc nhóm "khóa cửa"/"đèn pha"/"rơ le"`, !coCau(kq, /khóa cửa|đèn pha|rơ le/i), cauCua(kq));
  check(`[${hs}] TPU: không còn "(ghi rõ loại máy, loại xe)" chung`, !coCau(kq, /ghi rõ loại máy, loại xe/i), cauCua(kq));
  const tenLoai = (kq.nextAction.questions || []).find((q) => q.khoa === 'tenLoai');
  check(`[${hs}] TPU: câu tên loại (nếu còn) chỉ ví dụ lấy từ điều kiện dòng của chính phân nhóm 3926.90`, !tenLoai || /vd "/.test(tenLoai.questionVi), tenLoai);
  check(`[${hs}] TPU: mọi câu vẫn có canCu + nguon (L2)`, (kq.nextAction.questions || []).every((q) => q.canCu && q.nguon), kq.nextAction.questions);
  check(`[${hs}] TPU: không đổi mã / độ tự tin / status`, kq.results[0].hs === hs && kq.results[0].confidence === 55 && kq.status === 'NEED_FACTS');
}
{
  const kq = chay('39269099', KHONG_VAT_LIEU);
  if (batTachTruongKhaiHoi()) {
    const coTruongKhai = (kq.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'polymerType');
    check('ca ngược (tach-truong-khai ON): mô tả KHÔNG nêu vật liệu ⇒ chuyển polymerType sang truongKhaiThieu', !coCau(kq, /loại nhựa/i) && coTruongKhai, { cau: cauCua(kq), truongKhaiThieu: kq.hoiTheoSoTay?.truongKhaiThieu });
  } else {
    check('ca ngược: mô tả KHÔNG nêu vật liệu ⇒ vẫn hỏi loại nhựa', coCau(kq, /loại nhựa/i), cauCua(kq));
  }
}

// 3) Động cơ DC 2,2 W (#2695 mục 2): không hỏi lại công suất, không hỏi số pha.
for (const hs of ['850131', '85013170']) {
  const kq = chay(hs, DC);
  check(`[${hs}] DC 2,2W: không hỏi số pha`, !coCau(kq, /pha/i), cauCua(kq));
  check(`[${hs}] DC 2,2W: không hỏi lại công suất`, !coCau(kq, /^Công suất/i), cauCua(kq));
}

// 4) H-6: facts[] có key đã có giá trị ⇒ không hỏi lại khoá đó; factsUsed trả các khoá đã dùng.
{
  const raw = { ...TPU, facts: [{ key: 'dungCho', labelVi: 'Dùng cho', valueVi: 'cột bó linh kiện điện tử trong nhà máy' }, { key: 'dimensions', labelVi: 'Kích thước', valueVi: 'đường kính 1,5 mm, chu vi 60 mm' }, { key: 'rong', valueVi: '' }] };
  const kq = voi('on', () => H.apDung(ketQua('39269099', raw), { rawAttrs: raw }));
  check('H-6: khoá dungCho đã trả lời ⇒ không hỏi "dùng cho"', !(kq.nextAction.questions || []).some((q) => q.khoa === 'dungCho'), kq.nextAction.questions);
  check('H-6: khoá dimensions đã trả lời ⇒ không hỏi kích thước', !(kq.nextAction.questions || []).some((q) => q.khoa === 'dimensions'), kq.nextAction.questions);
  check('H-6: factsUsed = các khoá có giá trị (bỏ khoá rỗng)', JSON.stringify(kq.factsUsed) === JSON.stringify(['dungCho', 'dimensions']), kq.factsUsed);
  const kq2 = chay('39269099', TPU);
  check('H-6: không có facts ⇒ không thêm trường factsUsed', !('factsUsed' in kq2));
}

// 5) Công tắc TẮT ⇒ trả y nguyên đối tượng cũ.
{
  const out = ketQua('39269099', TPU);
  const truoc = JSON.stringify(out);
  const kq = voi(null, () => H.apDung(out, { rawAttrs: TPU }));
  check('HS_HOI_THEO_SO_TAY tắt ⇒ trả đúng đối tượng cũ', kq === out && JSON.stringify(kq) === truoc);
}

// 6) cauTenLoaiTheoNhom: câu không có ví dụ chung giữ nguyên; có ví dụ chung mà nhóm không có giá trị ⇒ chỉ bỏ ví dụ.
{
  check('cauTenLoaiTheoNhom: câu không ví dụ giữ nguyên', H.cauTenLoaiTheoNhom('Hàng là gì?', 'tenLoai', []) === 'Hàng là gì?');
  check('cauTenLoaiTheoNhom: bỏ ví dụ chung khi nhóm không có giá trị', H.cauTenLoaiTheoNhom('Hàng cụ thể là loại gì (tên gọi thông dụng, ví dụ "khóa cửa", "đèn pha", "rơ le")?', 'tenLoai', []) === 'Hàng cụ thể là loại gì?');
  check('cauTenLoaiTheoNhom: ví dụ lấy nguyên văn giá trị TEN_LOAI của phân nhóm', H.cauTenLoaiTheoNhom('Hàng cụ thể là loại gì (ví dụ "khóa cửa")?', 'tenLoai', [{ c: { fact: 'tenLoai', op: 'TEN_LOAI', value: 'Phao' } }, { c: { fact: 'tenLoai', op: 'TEN_LOAI', value: ['Băng truyền', 'dây curoa'] } }]) === 'Hàng cụ thể là loại gì? (biểu thuế phân dòng theo dữ kiện này, vd "Phao", "Băng truyền")');
}

// ── soát #2704 mục 3: đường RƠI VỀ câu LLM cũng không hỏi lại dữ kiện khách đã trả lời (H-6) ──
{
  const k = H.khoaFactDaCo({ facts: [{ key: 'congSuat', labelVi: 'Công suất', valueVi: '2.2 W' }] });
  const q1 = 'Công suất định mức của động cơ là bao nhiêu W?';
  const q2 = 'Động cơ lắp vào máy hay thiết bị nào?';
  const out = { status: 'NEED_FACTS', nextAction: { type: 'ASK_USER', questions: [{ questionVi: q1 }, { questionVi: q2 }] }, missing: [q1, q2, 'Chưa chốt được: x'] };
  const r = H.locCauLlmDaTraLoi(out, k);
  check('H-6 câu LLM: bỏ câu hỏi lại công suất khách đã trả lời, giữ câu khác', r.boDi === 1 && r.out.nextAction.questions.length === 1 && r.out.nextAction.questions[0].questionVi === q2, r);
  check('H-6 câu LLM: missing[] bỏ đúng câu đó, giữ dòng "Chưa chốt được"', JSON.stringify(r.out.missing) === JSON.stringify([q2, 'Chưa chốt được: x']), r.out.missing);
  const r2 = H.locCauLlmDaTraLoi({ ...out, nextAction: { ...out.nextAction, questions: [{ questionVi: q1 }] } }, k);
  check('H-6 câu LLM: mọi câu đều trùng ⇒ không để rỗng, gắn daTraLoi: true', r2.out.nextAction.questions.length === 1 && r2.out.nextAction.questions[0].daTraLoi === true && r2.danhDauDaTraLoi === 1, r2);
  const r3 = H.locCauLlmDaTraLoi(out, H.khoaFactDaCo({}));
  check('H-6 câu LLM: không có facts ⇒ trả nguyên đối tượng (y như main)', r3.out === out && r3.boDi === 0);
  const r4 = H.locCauLlmDaTraLoi(out, H.khoaFactDaCo({ facts: [{ key: 'dienAp', valueVi: '24V' }] }));
  check('H-6 câu LLM ca ngược: khách trả lời điện áp ⇒ không bỏ câu công suất', r4.boDi === 0 && r4.out.nextAction.questions.length === 2, r4);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
