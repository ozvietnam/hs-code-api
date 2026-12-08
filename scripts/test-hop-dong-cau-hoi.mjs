// Hợp đồng câu hỏi cho ERP / Cổng OZ (#2700 H-2/H-5/H-8, ozplugin#692 G-2/G-10) — tất định, không AI.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { factKeyCua, ganHopDongCauHoi, cauPhanBietUngVien, chuanUngVien, tacDongThueGiua } = require('../lib/hop-dong-cau-hoi.js');
const { cauHoiSoTay } = require('../lib/so-tay-cau-hoi.js');
const { verifySoTay } = require('../lib/so-tay.js');
const soTayQ = require('../api/so-tay-questions.js');

let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 600)}`); } };
const goi = async (body, query = {}) => {
  const res = { _s: 0, _j: null, h: {}, setHeader(k, v) { this.h[k] = v; }, removeHeader() {}, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await soTayQ({ method: 'POST', headers: {}, query, body }, res);
  return res;
};
const MOI = ['factKey', 'factKeyNguon', 'ungVienPhanBiet', 'uuTien', 'batBuoc'];
const boMoi = (q) => { const o = { ...q }; for (const k of MOI) delete o[k]; return o; };

// ── H-2: sổ tay 3926 có ranh giới với 39.16 (monofilament > 1 mm, thanh, que, dạng hình) và 56.04 (chỉ cao su bọc dệt)
const st = require('../data/so-tay/3926.json');
check('sổ tay 3926 có loại trừ sang 39.16 kèm căn cứ nguyên văn nhom3916.nhom', st.loaiTru.some((x) => x.sangNhom === '3916' && x.canCuLoaiTru?.nguon === 'nhom3916.nhom' && /mặt cắt ngang bất kỳ trên 1mm/.test(x.canCuLoaiTru.trich)));
check('sổ tay 3926 có loại trừ sang 56.04 kèm căn cứ nguyên văn nhom5604.nhom', st.loaiTru.some((x) => x.sangNhom === '5604' && x.canCuLoaiTru?.nguon === 'nhom5604.nhom'));
const vf = verifySoTay(st, '3926');
check('máy kiểm sổ tay 3926: mọi mục đạt (trích có thật trong nguồn)', vf.tong === vf.dat && !vf.loai.length, vf.loai);

// ── H-5: factKey ổn định, cùng dữ kiện ⇒ cùng khoá ở mọi nguồn khoá
check('factKey: khoá tu-vung@2 giữ nguyên (congSuat)', factKeyCua('congSuat')?.factKey === 'congSuat');
check('factKey: trường khai "power" ⇒ congSuat (anh-xa-cu)', factKeyCua('power')?.factKey === 'congSuat');
check('factKey: khoá sổ tay cũ "chat_lieu" ⇒ chatLieu', factKeyCua('chat_lieu')?.factKey === 'chatLieu');
check('factKey: trường "material" ⇒ chatLieu (cùng dữ kiện với chat_lieu)', factKeyCua('material')?.factKey === 'chatLieu');
check('factKey: trường khai chưa có khoá tu-vung giữ tên trường, nguồn truong-khai', JSON.stringify(factKeyCua('rpm')) === JSON.stringify({ factKey: 'rpm', factKeyNguon: 'truong-khai' }));
check('factKey: khoá lạ ⇒ null', factKeyCua('khongCoKhoaNay') === null);

// ── G-2: /api/so-tay-questions nhận candidates (Cổng OZ) & ungVien (bí danh)
const T = 'Dây thun TPU – T4024 (12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử)';
check('chuanUngVien: bỏ mã lạ/không có trong biểu, hỗ trợ object {hs/hsCode}, giữ ≤ 5', JSON.stringify(chuanUngVien(['39269099', { hs: 'abc' }, { hsCode: '3916.90.92' }, '99999999', { code: '56041000' }])) === JSON.stringify(['39269099', '39169092', '56041000']));
const rCand = await goi({ hs: '39269099', productText: T, candidates: ['39269099', '39169092', '56041000'] });
const pbCand = (rCand._j.questions || []).filter((q) => q.loai === 'PHAN_BIET');
check('H-2 Cổng OZ (body.candidates): 200 + trả candidates và ungVien đồng bộ', rCand._s === 200 && JSON.stringify(rCand._j.candidates) === JSON.stringify(['39269099', '39169092', '56041000']) && JSON.stringify(rCand._j.ungVien) === JSON.stringify(rCand._j.candidates), rCand._j);
check('H-2 Cổng OZ (body.candidates): sinh câu PHAN_BIET cho 3916 và 5604, không trùng key/factKey', pbCand.some((q) => (q.ungVienPhanBiet || []).includes('39169092')) && pbCand.some((q) => (q.ungVienPhanBiet || []).includes('56041000')) && new Set(pbCand.map((q) => q.factKey)).size === pbCand.length && new Set((rCand._j.questions || []).map((q) => q.key)).size === (rCand._j.questions || []).length, pbCand.map((q) => ({ key: q.key, factKey: q.factKey })));
const rNguoc = await goi({ hs: '39169092', productText: T, candidates: ['39169092', '39269099'] });
const pbNguoc = (rNguoc._j.questions || []).filter((q) => q.loai === 'PHAN_BIET');
check('H-2 chiều ngược 39169092 đứng đầu candidates [39169092, 39269099]: vẫn sinh câu PHAN_BIET 39.16 ↔ 39.26 từ sổ tay 3926 với 0 trùng factKey', rNguoc._s === 200 && JSON.stringify(rNguoc._j.candidates) === JSON.stringify(['39169092', '39269099']) && pbNguoc.some((q) => (q.ungVienPhanBiet || []).includes('39169092') && (q.ungVienPhanBiet || []).includes('39269099') && /mặt cắt ngang/.test(q.questionVi)) && new Set(pbNguoc.map((q) => q.factKey)).size === pbNguoc.length, pbNguoc);
const rQuery = await goi({ hs: '39269099', productText: T }, { candidates: '39269099,39169092' });
check('H-2 query.candidates chuỗi phân tách dấu phẩy: trả candidates + câu PHAN_BIET', rQuery._s === 200 && JSON.stringify(rQuery._j.candidates) === JSON.stringify(['39269099', '39169092']) && (rQuery._j.questions || []).some((q) => q.loai === 'PHAN_BIET'), rQuery._j);
const rEmptyCand = await goi({ hs: '39269099', productText: T, candidates: [] });
check('H-2 candidates rỗng []: trả candidates:[] và ungVien:[] (không báo thiếu hỗ trợ)', rEmptyCand._s === 200 && Array.isArray(rEmptyCand._j.candidates) && rEmptyCand._j.candidates.length === 0 && Array.isArray(rEmptyCand._j.ungVien) && rEmptyCand._j.ungVien.length === 0, rEmptyCand._j);
const r1 = await goi({ hs: '39269099', productText: T, ungVien: ['39269099', '39169092', '56041000'] });
const pb = (r1._j.questions || []).filter((q) => q.loai === 'PHAN_BIET');
check('ca TPU (ungVien): 200 + trả lại ungVien và candidates đã chuẩn hoá', r1._s === 200 && JSON.stringify(r1._j.ungVien) === JSON.stringify(['39269099', '39169092', '56041000']) && JSON.stringify(r1._j.candidates) === JSON.stringify(r1._j.ungVien), r1._j);
check('ca TPU: có câu phân biệt 39.26 ↔ 39.16 hỏi mặt cắt ngang / dạng sợi monofilament', pb.some((q) => (q.ungVienPhanBiet || []).includes('39169092') && /mặt cắt ngang/.test(q.questionVi)), pb.map((q) => q.questionVi));
check('ca TPU: có câu phân biệt 39.26 ↔ 56.04 (chỉ cao su bọc dệt)', pb.some((q) => (q.ungVienPhanBiet || []).includes('56041000') && /chỉ cao su/i.test(q.questionVi)));
check('câu phân biệt có canCu + nguon + trich (L2)', pb.length > 0 && pb.every((q) => q.canCu === 'so-tay' && q.nguon && q.trich));
check('câu phân biệt có factKey cấu trúc ổn định', pb.every((q) => /^phanBietNhom:\d{4}\|\d{4}:[0-9a-f]{8}$/.test(q.factKey) && q.factKeyNguon === 'cau-truc'));
const r1b = await goi({ hs: '39269099', productText: T, ungVien: ['56041000', '39169092', '39269099'] });
check('factKey không đổi khi đổi thứ tự ứng viên / chạy lại', JSON.stringify(pb.map((q) => q.factKey).sort()) === JSON.stringify(r1b._j.questions.filter((q) => q.loai === 'PHAN_BIET').map((q) => q.factKey).sort()));
check('câu phân biệt có tacDongThue chênh MFN giữa các ứng viên', pb.every((q) => q.tacDongThue && typeof q.tacDongThue.chenh === 'number'));

// ── Ứng viên cùng nhóm, khác phân nhóm (ca "Dây thun ESD" bị hỏi 3926.20 hàng may mặc): câu chọn phân nhóm theo tên biểu thuế
const r2 = await goi({ hs: '39269099', productText: 'Dây thun ESD - PV12034', ungVien: ['39269099', '39262090'] });
const p6 = (r2._j.questions || []).find((q) => q.loai === 'PHAN_BIET' && q.factKey === 'phanNhom6:3926');
check('cùng nhóm khác phân nhóm: có câu chọn phân nhóm 3926.20 / 3926.90 căn cứ biểu thuế', p6 && p6.canCu === 'bieu-thue' && JSON.stringify(p6.ungVienPhanBiet) === JSON.stringify(['392690', '392620']) && /3926\.20/.test(p6.questionVi) && /tieuDe\.392690/.test(p6.nguon), p6);

// ── H-8: uuTien + batBuoc ≤ 3, câu phân biệt đứng đầu, trường khai TT39 không bắt buộc
const qs1 = r1._j.questions;
check('H-8: mọi câu có uuTien 1..n không trùng', JSON.stringify(qs1.map((q) => q.uuTien).sort((a, b) => a - b)) === JSON.stringify(qs1.map((_, i) => i + 1)));
check('H-8: tối đa 3 câu batBuoc', qs1.filter((q) => q.batBuoc).length <= 3 && qs1.filter((q) => q.batBuoc).length >= 1);
check('H-8: câu TT39 không bao giờ batBuoc', qs1.filter((q) => q.loai === 'TT39').every((q) => !q.batBuoc));
check('H-8: câu uuTien 1 là câu phân biệt ứng viên', qs1.find((q) => q.uuTien === 1)?.loai === 'PHAN_BIET');

// ── Ca ngược: KHÔNG gửi candidates/ungVien ⇒ danh sách câu (khoá, chữ, thứ tự, trường cũ) y như lõi cũ, chỉ thêm trường mới
for (const [hs, text] of [['39269099', T], ['85013170', 'Động cơ điện một chiều 24V, công suất 200W'], ['8481', 'Van bi inox 304 DN25 PN16'], ['73181590', '']]) {
  const cu = cauHoiSoTay({ code: hs, productText: text, facts: {} });
  const moi = await goi({ hs, productText: text });
  check(`không candidates/ungVien ⇒ câu y như cũ (${hs})`, JSON.stringify(cu.questions) === JSON.stringify(moi._j.questions.map(boMoi)) && moi._j.candidates === undefined && moi._j.ungVien === undefined, { cu: cu.questions.map((q) => q.key), moi: moi._j.questions.map((q) => q.key) });
}

// ── /api/classify: ganHopDongCauHoi
const out = {
  results: [{ hs: '850131', duKien: true }],
  status: 'NEED_FACTS',
  nextAction: {
    type: 'ASK_USER',
    questions: [
      { attribute: null, questionVi: 'Hàng có phải là ... không?', loai: 'PHAN_BIET_NHOM', khoa: 'loai_tru_8501_8414_0', canCu: 'so-tay', nguon: 'nhom8501.nhom', trich: 'abc', doiNhom: ['8414'] },
      { attribute: null, questionVi: 'Hàng thuộc phân nhóm nào…', loai: 'PHAN_NHOM_6', khoa: 'phan_nhom_8501', options: ['8501.10 – Động cơ có công suất không quá 37,5 W', '8501.31 – Công suất không quá 750 W'], canCu: 'so-tay', nguon: 'x', trich: 'y' },
      { attribute: null, questionVi: 'Công suất của hàng là bao nhiêu W?', loai: 'DONG_8', khoa: 'congSuat', phanNhom: ['850131'], canCu: 'so-tay', nguon: 'x', trich: 'y' },
      { attribute: null, questionVi: 'Công suất của hàng là gì?', loai: 'TRUONG_KHAI', khoa: 'power', canCu: 'truong-khai-nhom', nguon: 'x', trich: 'y' },
      { attribute: null, questionVi: 'Số vòng quay?', loai: 'TRUONG_KHAI', khoa: 'rpm', canCu: 'truong-khai-nhom', nguon: 'x', trich: 'y' },
      { attribute: null, fact: 'điện áp', questionVi: 'Xác nhận: điện áp?', whereToFind: 'tem' },
    ],
  },
};
const g = ganHopDongCauHoi(out);
const gq = g.nextAction.questions;
check('classify: không sửa đầu vào (bộ nhớ đệm giữ bản cũ)', out.nextAction.questions[0].factKey === undefined && g !== out);
check('classify: giữ nguyên thứ tự + mọi trường cũ', JSON.stringify(gq.map(boMoi).map((q) => { const o = { ...q }; delete o.tacDongThue; return o; })) === JSON.stringify(out.nextAction.questions));
check('classify: câu dòng 8 số "congSuat" và trường khai "power" CÙNG factKey congSuat', gq[2].factKey === 'congSuat' && gq[3].factKey === 'congSuat');
check('classify: câu LLM "điện áp" dò được factKey dienAp, nguồn llm', gq[5].factKey === 'dienAp' && gq[5].factKeyNguon === 'llm', gq[5]);
check('classify: câu phân biệt nhóm có ungVienPhanBiet [8414, 8501] + tacDongThue', JSON.stringify(gq[0].ungVienPhanBiet) === JSON.stringify(['8414', '8501']) && gq[0].tacDongThue);
check('classify: câu phân nhóm có ungVienPhanBiet [850110, 850131], factKey phanNhom6:8501', JSON.stringify(gq[1].ungVienPhanBiet) === JSON.stringify(['850110', '850131']) && gq[1].factKey === 'phanNhom6:8501');
check('classify: câu dòng 8 số có tacDongThue + dòng phân định', gq[2].tacDongThue && gq[2].ungVienPhanBiet?.length >= 2);
check('classify: batBuoc ≤ 3 và không rơi vào TRUONG_KHAI / câu LLM', gq.filter((q) => q.batBuoc).length <= 3 && gq.filter((q) => q.batBuoc).every((q) => ['PHAN_BIET_NHOM', 'PHAN_NHOM_6', 'DONG_8', 'CHON_DONG_8', 'CONG_SO_TAY'].includes(q.loai)));
check('classify: không có câu hỏi ⇒ trả nguyên đối tượng', ganHopDongCauHoi({ status: 'OK', results: [] }).status === 'OK');
check('classify: đầu vào lạ không ném lỗi', ganHopDongCauHoi(null) === null && ganHopDongCauHoi({ nextAction: { questions: 'x' } }).nextAction.questions === 'x');
check('tacDongThueGiua: 1 mã ⇒ null; 2 mã ⇒ chenh', tacDongThueGiua(['8501']) === null && typeof tacDongThueGiua(['850110', '850131'])?.chenh === 'number');

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
