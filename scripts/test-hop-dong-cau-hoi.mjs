// Hợp đồng câu hỏi cho ERP / Cổng OZ (#2700 H-2/H-5/H-8, ozplugin#692 G-2/G-10) — tất định, không AI.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { factKeyCua, factKeyTheoChu, ganHopDongCauHoi, cauPhanBietUngVien, chuanUngVien, tacDongThueGiua } = require('../lib/hop-dong-cau-hoi.js');
const { thongSoKhach, nhanCua } = require('../lib/thong-so-khach.js');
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
check('cùng nhóm khác phân nhóm: có câu chọn phân nhóm 3926.20 / 3926.90 căn cứ biểu thuế', p6 && p6.canCu === 'bieu-thue' && JSON.stringify(p6.ungVienPhanBiet) === JSON.stringify(['392620', '392690']) && /Hàng may mặc/.test(p6.questionVi) && !/3926/.test(p6.questionVi) && /tieuDe\.392690/.test(p6.nguon), p6);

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
      { attribute: null, questionVi: 'Hàng thuộc loại nào…', loai: 'PHAN_NHOM_6', khoa: 'phan_nhom_8501', options: ['Động cơ có công suất không quá 37,5 W', 'Công suất không quá 750 W'], ungVienPhanBiet: ['850110', '850131'], canCu: 'so-tay', nguon: 'x', trich: 'y' },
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
check('classify: giữ nguyên thứ tự + mọi trường cũ', JSON.stringify(gq.map(boMoi).map((q) => { const o = { ...q }; delete o.tacDongThue; return o; })) === JSON.stringify(out.nextAction.questions.map(boMoi)));
check('classify: câu dòng 8 số "congSuat" và trường khai "power" CÙNG factKey congSuat', gq[2].factKey === 'congSuat' && gq[3].factKey === 'congSuat');
check('classify: câu LLM "điện áp" dò được factKey dienAp, nguồn llm', gq[5].factKey === 'dienAp' && gq[5].factKeyNguon === 'llm', gq[5]);
check('classify: câu phân biệt nhóm có ungVienPhanBiet [8414, 8501] + tacDongThue', JSON.stringify(gq[0].ungVienPhanBiet) === JSON.stringify(['8414', '8501']) && gq[0].tacDongThue);
check('classify: câu phân nhóm có ungVienPhanBiet [850110, 850131], factKey phanNhom6:8501', JSON.stringify(gq[1].ungVienPhanBiet) === JSON.stringify(['850110', '850131']) && gq[1].factKey === 'phanNhom6:8501');
check('classify: câu dòng 8 số có tacDongThue + dòng phân định', gq[2].tacDongThue && gq[2].ungVienPhanBiet?.length >= 2);
check('classify: batBuoc ≤ 3 và không rơi vào TRUONG_KHAI / câu LLM', gq.filter((q) => q.batBuoc).length <= 3 && gq.filter((q) => q.batBuoc).every((q) => ['PHAN_BIET_NHOM', 'PHAN_NHOM_6', 'DONG_8', 'CHON_DONG_8', 'CONG_SO_TAY'].includes(q.loai)));
check('classify: không có câu hỏi ⇒ trả nguyên đối tượng', ganHopDongCauHoi({ status: 'OK', results: [] }).status === 'OK');
check('classify: đầu vào lạ không ném lỗi', ganHopDongCauHoi(null) === null && ganHopDongCauHoi({ nextAction: { questions: 'x' } }).nextAction.questions === 'x');
check('tacDongThueGiua: 1 mã ⇒ null; 2 mã ⇒ chenh', tacDongThueGiua(['8501']) === null && typeof tacDongThueGiua(['850110', '850131'])?.chenh === 'number');

// ── #2957 Mục 1 + #2956 Mục 1 & 2: factKeyTheoChu mở rộng ─────────────────────────────────────────────────────
check('factKeyTheoChu: đường kính trong ⇒ duongKinhTrong', factKeyTheoChu('Đường kính trong của đầu nối là bao nhiêu mm?') === 'duongKinhTrong');
check('factKeyTheoChu: đường kính ngoài ⇒ duongKinhNgoai', factKeyTheoChu('Đường kính ngoài của ống là bao nhiêu?') === 'duongKinhNgoai');
check('factKeyTheoChu: kích thước / hình dạng / quy cách kích thước ⇒ kichThuoc',
  factKeyTheoChu('Kích thước và hình dạng cụ thể của miếng mút?') === 'kichThuoc'
  && factKeyTheoChu('Quy cách kích thước sản phẩm là bao nhiêu?') === 'kichThuoc');
check('factKeyTheoChu: công dụng cụ thể / mục đích sử dụng ⇒ dungCho',
  factKeyTheoChu('Công dụng cụ thể của sản phẩm là gì?') === 'dungCho'
  && factKeyTheoChu('Mục đích sử dụng của hàng?') === 'dungCho');
check('factKeyTheoChu: nhà sản xuất ⇒ nhaSanXuat; nhãn hiệu / thương hiệu ⇒ nhanHieu',
  factKeyTheoChu('Tên nhà sản xuất sản phẩm là gì?') === 'nhaSanXuat'
  && factKeyTheoChu('Nhãn hiệu / thương hiệu của sản phẩm?') === 'nhanHieu');
check('factKeyTheoChu: kiểu ren / tiêu chuẩn ren / bước ren ⇒ kieuRen',
  factKeyTheoChu('Tiêu chuẩn ren của đầu nối?') === 'kieuRen'
  && factKeyTheoChu('Kiểu ren và bước ren?') === 'kieuRen');
check('factKeyTheoChu: câu gộp hai dữ kiện (đường kính + ren, NSX + nhãn hiệu) ⇒ null (không gán nhầm khoá đơn)',
  factKeyTheoChu('Đường kính và tiêu chuẩn ren của đầu nối là gì?') === null
  && factKeyTheoChu('Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?') === null);

// ── R2 (4 lỗi chặn + 3 ghi nhận kiểm toán độc lập): chống lọc oan & bịt kín L1 ──────────────────────────────
check('R2 Chặn 1: mặt cắt ngang 3916 & kích thước/hình dạng đặc thù trả null ngay, không rơi xuống tv.theoNhan',
  factKeyTheoChu('Kích thước mặt cắt ngang lớn nhất của sợi nhựa có vượt quá 1 mm (nhóm 39.16) không?') === null
  && factKeyTheoChu('kích thước mặt cắt ngang trên 1 mm') === null
  && factKeyTheoChu('Kích thước bên trong hình chữ nhật là bao nhiêu?') === null
  && factKeyTheoChu('Kích thước cắt góc của tấm nhựa?') === null);
check('R2 Chặn 4a: "hình dạng" đứng riêng (co/tê/măng sông 7307) trả null, không khớp kichThuoc',
  factKeyTheoChu('Hình dạng đầu nối là co (khuỷu), tê (chạc 3), măng sông hay nối thẳng?') === null
  && factKeyTheoChu('hình dạng đầu nối') === null);
check('R2 Chặn 4b + 4c: câu gộp >= 2 nhóm dữ kiện độc lập và câu gộp tiếng Anh diameter+thread trả null',
  factKeyTheoChu('Công suất và công dụng cụ thể của động cơ là gì?') === null
  && factKeyTheoChu('Kích thước và chất liệu của sản phẩm?') === null
  && factKeyTheoChu('What is the inner diameter and thread standard?') === null
  && factKeyTheoChu('inner diameter and thread standard') === null);

{
  // R2 Chặn 2: câu DONG_8 trục định tính mở (dungCho/congDung/chatLieu) không bị lọc oan bởi attrs.congDung/chatLieu chung; chỉ lọc khi có trong attrs.facts[]
  const outDong8Mo = {
    results: [{ hs: '392690', duKien: true }],
    status: 'NEED_FACTS',
    nextAction: {
      type: 'ASK_USER',
      questions: [
        { attribute: null, loai: 'DONG_8', khoa: 'dungCho', phanNhom: ['392690'], questionVi: 'Hàng dùng cho máy móc công nghiệp hay đồ gia dụng?', canCu: 'so-tay', nguon: 'nhom3926.nhom', trich: 'Dùng cho máy' },
        { attribute: null, loai: 'DONG_8', khoa: 'chatLieu', phanNhom: ['392690'], questionVi: 'Nhựa này có kết hợp với sợi dệt hoặc kim loại không?', canCu: 'so-tay', nguon: 'nhom3926.nhom', trich: 'Chất liệu nhựa' },
        { attribute: 'application', loai: 'TRUONG_KHAI', khoa: 'application', questionVi: 'Công dụng cụ thể của sản phẩm là gì?', canCu: 'truong-khai-nhom', nguon: 'TT39', trich: 'Công dụng cụ thể' },
      ],
    },
  };
  const rGiuDong8 = ganHopDongCauHoi(outDong8Mo, { attrs: { tenHang: 'Linh kiện nhựa', chatLieu: 'nhựa', congDung: 'dùng trong nhà máy' } });
  check('R2 Chặn 2 (chiều giữ): attrs.congDung/chatLieu chung ⇒ GIỮ nguyên 2 câu DONG_8 (dungCho, chatLieu), vẫn lọc câu TRUONG_KHAI application',
    rGiuDong8.nextAction.questions.length === 2
    && rGiuDong8.nextAction.questions.every((q) => q.loai === 'DONG_8'),
    rGiuDong8.nextAction.questions.map((q) => ({ loai: q.loai, khoa: q.khoa })));
  const rLocBangFacts = ganHopDongCauHoi(outDong8Mo, {
    attrs: {
      tenHang: 'Linh kiện nhựa',
      chatLieu: 'nhựa',
      congDung: 'dùng trong nhà máy',
      facts: [{ key: 'dungCho', valueVi: 'dùng cho máy dệt công nghiệp' }],
    },
  });
  check('R2 Chặn 2 (chiều lọc đích danh): trả lời dungCho trong attrs.facts[] ⇒ lọc đúng câu DONG_8 dungCho, vẫn giữ câu DONG_8 chatLieu',
    rLocBangFacts.nextAction.questions.length === 1
    && rLocBangFacts.nextAction.questions[0].khoa === 'chatLieu',
    rLocBangFacts.nextAction.questions.map((q) => q.khoa));

  // R2 Chặn 4a/4b/4c + Ghi nhận phép hội vs phép tuyển + alias missingFacts
  const outR2Llm = {
    results: [{ hs: '730799', duKien: true }],
    status: 'NEED_FACTS',
    missingFacts: [
      { key: 'pipeDiameter', questionVi: 'Đường kính ống danh nghĩa?' },
      { key: 'phuongPhapCheTao', questionVi: 'Đúc hay không đúc?' },
    ],
    nextAction: {
      type: 'ASK_USER',
      questions: [
        { attribute: null, loai: 'DONG_8', khoa: 'duongKinhTrong', phanNhom: ['730799'], questionVi: 'Đường kính trong bao nhiêu mm?', canCu: 'so-tay', nguon: 'nhom7307.nhom', trich: 'Đường kính trong' },
        { attribute: null, fact: 'hình dạng đầu nối', questionVi: 'Hình dạng đầu nối là co (khuỷu), tê (chạc 3), măng sông hay nối thẳng?' },
        { attribute: null, fact: 'công suất và công dụng', questionVi: 'Công suất và công dụng cụ thể của động cơ là gì?' },
        { attribute: null, fact: 'inner diameter and thread standard', questionVi: 'What is the inner diameter and thread standard?' },
        { attribute: null, fact: 'nhà sản xuất và nhãn hiệu', questionVi: 'Nhà sản xuất và nhãn hiệu của sản phẩm là gì?' },
      ],
    },
  };
  const rR2Thieu = ganHopDongCauHoi(outR2Llm, {
    attrs: { tenHang: 'Đầu nối thép', duongKinhTrong: '13mm', kichThuoc: '50x30mm', congDung: 'nối ống', nhanHieu: 'AISAJAN' },
  });
  check('R2 Chặn 4 & phép hội: lọc duongKinhTrong (+ alias pipeDiameter trong missingFacts), giữ đủ 4 câu hình dạng / công suất+công dụng / EN diameter+thread / NSX VÀ nhãn hiệu khi thiếu 1 vế',
    rR2Thieu.nextAction.questions.length === 4
    && rR2Thieu.missingFacts.length === 1
    && rR2Thieu.missingFacts[0].key === 'phuongPhapCheTao',
    { qs: rR2Thieu.nextAction.questions.map((q) => q.questionVi), mf: rR2Thieu.missingFacts });
  const rR2Du = ganHopDongCauHoi(outR2Llm, {
    attrs: { tenHang: 'Đầu nối thép', duongKinhTrong: '13mm', ren: '1/4 inch', nhanHieu: 'AISAJAN', nhaSanXuat: 'ACME' },
  });
  check('R2 chiều đủ dữ kiện: khi có đủ ren + NSX + nhãn hiệu ⇒ lọc cả EN diameter+thread và câu hội "nhà sản xuất và nhãn hiệu", giữ 2 câu hình dạng + công suất&công dụng',
    rR2Du.nextAction.questions.length === 2
    && rR2Du.nextAction.questions.some((q) => /Hình dạng đầu nối/.test(q.questionVi))
    && rR2Du.nextAction.questions.some((q) => /Công suất và công dụng/.test(q.questionVi)),
    rR2Du.nextAction.questions.map((q) => q.questionVi));
}

// ── Ca #2957 Mục 1: lọc 3 câu lặp (duongKinhTrong, dungCho, câu gộp đường kính + ren), giữ câu đúc/không đúc ──
const out2957 = {
  results: [{ hs: '730719', duKien: true }],
  status: 'NEED_FACTS',
  missing: [
    'Đường kính trong của đầu nối là bao nhiêu mm?',
    'Công dụng cụ thể của sản phẩm là gì?',
    'Đường kính và tiêu chuẩn ren của đầu nối là gì?',
    'Phụ kiện nối ống được đúc hay gia công không đúc?',
  ],
  missingFacts: [
    { key: 'pipeDiameter', questionVi: 'Đường kính trong của đầu nối là bao nhiêu mm?' },
    { key: 'application', questionVi: 'Công dụng cụ thể của sản phẩm là gì?' },
    { fact: 'đường kính và tiêu chuẩn ren', questionVi: 'Đường kính và tiêu chuẩn ren của đầu nối là gì?' },
    { key: 'phuongPhapCheTao', questionVi: 'Phụ kiện nối ống được đúc hay gia công không đúc?' },
  ],
  dossier: {
    product: { nameVi: 'Đầu nối chia khí nén', dimensions: '', brand: '', manufacturer: '', model: '', nameZh: '' },
  },
  nextAction: {
    type: 'ASK_USER',
    questions: [
      { attribute: 'pipeDiameter', loai: 'TRUONG_KHAI', khoa: 'pipeDiameter', questionVi: 'Đường kính trong của đầu nối là bao nhiêu mm?', canCu: 'truong-khai-nhom', nguon: 'x', trich: 'y' },
      { attribute: 'application', loai: 'TRUONG_KHAI', khoa: 'application', questionVi: 'Công dụng cụ thể của sản phẩm là gì?', canCu: 'truong-khai-nhom', nguon: 'x', trich: 'y' },
      { attribute: null, fact: 'đường kính và tiêu chuẩn ren', questionVi: 'Đường kính và tiêu chuẩn ren của đầu nối là gì?' },
      { attribute: null, loai: 'DONG_8', khoa: 'phuongPhapCheTao', phanNhom: ['730719'], questionVi: 'Phụ kiện nối ống được đúc hay gia công không đúc?', canCu: 'so-tay', nguon: 'nhom7307.nhom', trich: 'Phụ kiện ống đúc' },
    ],
  },
};
const snap2957 = JSON.stringify(out2957);
const attrs2957 = { tenHang: 'Đầu nối chia khí nén', duongKinhTrong: '13mm', congDung: 'phân chia nguồn khí nén', ren: '1/4 inch' };
const truoc2957 = ganHopDongCauHoi(out2957);
const sau2957 = ganHopDongCauHoi(out2957, { attrs: attrs2957 });
check('#2957 đối chứng trước: chưa truyền attrs còn đủ 4 câu (3 câu lặp) và dossier.product.dimensions rỗng',
  truoc2957.nextAction.questions.length === 4 && truoc2957.dossier.product.dimensions === '');
check('#2957 mục 1 sau lọc: bỏ sạch 3 câu lặp, chỉ giữ 1 câu phân nhánh đúc/không đúc với uuTien=1, batBuoc=true',
  sau2957.nextAction.questions.length === 1
  && sau2957.nextAction.questions[0].khoa === 'phuongPhapCheTao'
  && sau2957.nextAction.questions[0].uuTien === 1
  && sau2957.nextAction.questions[0].batBuoc === true,
  sau2957.nextAction.questions);
check('#2957 mục 1: missing và missingFacts xoá sạch 3 câu bị lọc, điền dossier.product.dimensions=13mm',
  sau2957.missing.length === 1
  && sau2957.missing[0] === 'Phụ kiện nối ống được đúc hay gia công không đúc?'
  && sau2957.missingFacts.length === 1
  && sau2957.missingFacts[0].key === 'phuongPhapCheTao'
  && sau2957.dossier.product.dimensions === '13mm',
  { missing: sau2957.missing, missingFacts: sau2957.missingFacts, product: sau2957.dossier.product });
check('#2957 không đột biến đối tượng out / cache đầu vào', JSON.stringify(out2957) === snap2957);

// ── Ca ngược #2957: thiếu ren (chỉ có duongKinhTrong) ⇒ KHÔNG lọc câu gộp đường kính + tiêu chuẩn ren ─────────
const sauThieuRen = ganHopDongCauHoi(out2957, { attrs: { tenHang: 'Đầu nối chia khí nén', duongKinhTrong: '13mm', congDung: 'phân chia nguồn khí nén' } });
check('#2957 ca ngược (thiếu ren): giữ lại câu gộp đường kính và tiêu chuẩn ren (còn 2 câu)',
  sauThieuRen.nextAction.questions.length === 2
  && sauThieuRen.nextAction.questions.some((q) => /đường kính và tiêu chuẩn ren/i.test(q.questionVi))
  && sauThieuRen.nextAction.questions.some((q) => q.khoa === 'phuongPhapCheTao'),
  sauThieuRen.nextAction.questions.map((q) => q.questionVi));

const sauThieuDk = ganHopDongCauHoi(out2957, { attrs: { tenHang: 'Đầu nối chia khí nén', ren: '1/4 inch', congDung: 'phân chia nguồn khí nén' } });
check('#2957 ca ngược (thiếu đường kính): giữ lại câu gộp đường kính và tiêu chuẩn ren + câu đường kính trong (còn 3 câu)',
  sauThieuDk.nextAction.questions.length === 3
  && sauThieuDk.nextAction.questions.some((q) => /đường kính và tiêu chuẩn ren/i.test(q.questionVi))
  && sauThieuDk.nextAction.questions.some((q) => q.khoa === 'pipeDiameter'),
  sauThieuDk.nextAction.questions.map((q) => q.questionVi));

// ── Bảo vệ câu phân loại cấu trúc: KHÔNG BAO GIỜ bị lọc dù attrs có đủ thuộc tính ────────────────────────────
const outCauTruc = {
  results: [{ hs: '850131', duKien: true }],
  status: 'NEED_FACTS',
  nextAction: {
    type: 'ASK_USER',
    questions: [
      { loai: 'PHAN_BIET_NHOM', khoa: 'loai_tru_8501_8414_0', doiNhom: ['8414'], nguon: 'nhom8501.nhom', trich: 'abc', questionVi: 'Hàng có phải quạt nhóm 84.14?' },
      { loai: 'PHAN_NHOM_6', khoa: 'phan_nhom_8501', options: ['Động cơ nhỏ', 'Công suất <= 750W'], ungVienPhanBiet: ['850110', '850131'], nguon: 'x', trich: 'y', questionVi: 'Thuộc phân nhóm nào?' },
      { loai: 'CHON_DONG_8', khoa: 'chon_dong_850131', options: ['A', 'B'], ungVienPhanBiet: ['85013110', '85013120'], phanNhom: ['850131'], nguon: 'x', trich: 'y', questionVi: 'Chọn dòng 8 số?' },
      { loai: 'CONG_SO_TAY', khoa: 'cong_850131', phanNhom: ['850131'], nguon: 'x', trich: 'y', questionVi: 'Xác nhận cổng sổ tay?' },
      { loai: 'DONG_8', khoa: 'la_85013170', phanNhom: ['850131'], nguon: 'x', trich: 'y', questionVi: 'Có thuộc dòng 8501.31.70?' },
    ],
  },
};
const sauCauTruc = ganHopDongCauHoi(outCauTruc, { attrs: { congSuat: '200W', dienAp: '24V', chatLieu: 'thép', congDung: 'truyền động' } });
check('không bao giờ lọc câu phân loại cấu trúc (PHAN_BIET_NHOM/PHAN_NHOM_6/CHON_DONG_8/CONG_SO_TAY/laDong)',
  sauCauTruc.nextAction.questions.length === 5,
  sauCauTruc.nextAction.questions.map((q) => q.factKey));

// ── Ca #2956 Mục 1 + 2: lọc kích thước & NSX/nhãn hiệu, điền bù dossier.product và nameZh ─────────────────────
const out2956 = {
  results: [{ hs: '96162000', duKien: true }],
  status: 'NEED_FACTS',
  missing: [
    'Kích thước và hình dạng cụ thể của miếng mút trang điểm là gì?',
    'Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?',
    'Chất liệu của miếng mút (nhựa xốp PU hay cao su tự nhiên)?',
  ],
  dossier: {
    product: { nameVi: 'Mút trang điểm', nameZh: 'Mút trang điểm', dimensions: '', brand: '', manufacturer: '', model: '' },
  },
  nextAction: {
    type: 'ASK_USER',
    questions: [
      { attribute: null, fact: 'kích thước và hình dạng', questionVi: 'Kích thước và hình dạng cụ thể của miếng mút trang điểm là gì?' },
      { attribute: null, fact: 'nhà sản xuất hoặc nhãn hiệu', questionVi: 'Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?' },
      { attribute: null, loai: 'DONG_8', khoa: 'loaiVatLieuMut', phanNhom: ['961620'], questionVi: 'Chất liệu của miếng mút (nhựa xốp PU hay cao su tự nhiên)?', canCu: 'so-tay', nguon: 'nhom9616.nhom', trich: 'Bông phấn' },
    ],
  },
};
const snap2956 = JSON.stringify(out2956);
const attrs2956 = { tenHang: 'Mút trang điểm', kichThuoc: '80x50x50mm', nhanHieu: 'AISAJAN', nhaSanXuat: 'Guangzhou Airu Yongju', model: 'MZ-01' };
const body2956 = { tenHang: 'Mút trang điểm', tenHangZh: '美妆蛋', attributes: { kichThuoc: '80x50x50mm', nhanHieu: 'AISAJAN', nhaSanXuat: 'Guangzhou Airu Yongju', model: 'MZ-01' } };
const truoc2956 = ganHopDongCauHoi(out2956);
const sau2956 = ganHopDongCauHoi(out2956, { attrs: attrs2956, body: body2956 });
check('#2956 đối chứng trước: còn đủ 3 câu hỏi, dossier.product thiếu thông tin và nameZh trùng tiếng Việt',
  truoc2956.nextAction.questions.length === 3
  && truoc2956.dossier.product.dimensions === ''
  && truoc2956.dossier.product.nameZh === 'Mút trang điểm');
check('#2956 mục 1 + 2 sau lọc: bỏ sạch câu kích thước và NSX/nhãn hiệu, còn 1 câu cần hỏi',
  sau2956.nextAction.questions.length === 1
  && sau2956.nextAction.questions[0].khoa === 'loaiVatLieuMut'
  && sau2956.nextAction.questions[0].uuTien === 1
  && sau2956.nextAction.questions[0].batBuoc === true
  && sau2956.missing.length === 1,
  sau2956.nextAction.questions);
check('#2956 mục 2: điền bù dossier.product (dimensions, brand, manufacturer, model, nameZh chữ Hán)',
  sau2956.dossier.product.dimensions === '80x50x50mm'
  && sau2956.dossier.product.brand === 'AISAJAN'
  && sau2956.dossier.product.manufacturer === 'Guangzhou Airu Yongju'
  && sau2956.dossier.product.model === 'MZ-01'
  && sau2956.dossier.product.nameZh === '美妆蛋',
  sau2956.dossier.product);
check('#2956 không đột biến đối tượng out / cache đầu vào', JSON.stringify(out2956) === snap2956);

// ── Ca biên: tách biệt đường kính trong vs đường kính ngoài, facts[], không có questions vẫn điền dossier.product ──
{
  const outDkNgoai = {
    results: [{ hs: '730719', duKien: true }],
    status: 'NEED_FACTS',
    nextAction: {
      type: 'ASK_USER',
      questions: [
        { attribute: null, fact: 'đường kính ngoài', questionVi: 'Đường kính ngoài của ống là bao nhiêu mm?' },
        { attribute: null, fact: 'nhà sản xuất hoặc nhãn hiệu', questionVi: 'Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?' },
      ],
    },
  };
  const kqChiDkTrong = ganHopDongCauHoi(outDkNgoai, { attrs: { tenHang: 'Ống thép', duongKinhTrong: '13mm' } });
  check('ca biên: chỉ có duongKinhTrong ⇒ KHÔNG lọc câu hỏi duongKinhNgoai và KHÔNG lọc câu NSX/nhãn hiệu',
    kqChiDkTrong.nextAction.questions.length === 2
    && kqChiDkTrong.nextAction.questions[0].factKey === 'duongKinhNgoai',
    kqChiDkTrong.nextAction.questions);
  const kqChiNhanHieu = ganHopDongCauHoi(outDkNgoai, { attrs: { tenHang: 'Ống thép', nhanHieu: 'AISAJAN' } });
  check('ca biên: chỉ có nhanHieu ⇒ lọc câu gộp NSX/nhãn hiệu, giữ câu duongKinhNgoai',
    kqChiNhanHieu.nextAction.questions.length === 1 && kqChiNhanHieu.nextAction.questions[0].factKey === 'duongKinhNgoai',
    kqChiNhanHieu.nextAction.questions);
  const outReviewKhongCau = {
    results: [{ hs: '96162000', duKien: false }],
    status: 'REVIEW',
    dossier: { product: { nameVi: 'Mút trang điểm', nameZh: '', dimensions: '', brand: '', manufacturer: '', model: '' } },
    nextAction: { type: 'USER_CONFIRM' },
  };
  const snapReview = JSON.stringify(outReviewKhongCau);
  const kqReview = ganHopDongCauHoi(outReviewKhongCau, {
    attrs: { tenHang: 'Mút trang điểm', facts: [{ key: 'kichThuoc', valueVi: '80x50x50mm' }, { key: 'brand', valueVi: 'AISAJAN' }] },
    body: { tenHangZh: '美妆蛋' },
  });
  check('ca biên: REVIEW không có questions vẫn điền bù dossier.product từ facts[] và tenHangZh mà không đột biến đầu vào',
    kqReview.dossier.product.dimensions === '80x50x50mm'
    && kqReview.dossier.product.brand === 'AISAJAN'
    && kqReview.dossier.product.nameZh === '美妆蛋'
    && JSON.stringify(outReviewKhongCau) === snapReview,
    kqReview.dossier.product);
}

// ── Ca bất biến NEED_FACTS: mọi câu đều trùng attrs ⇒ KHÔNG trả questions:[], giữ câu kèm daTraLoi=true, batBuoc=false ──
const outHetCau = {
  results: [{ hs: '96162000', duKien: true }],
  status: 'NEED_FACTS',
  missing: [
    'Kích thước và hình dạng cụ thể của miếng mút trang điểm là gì?',
    'Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?',
  ],
  nextAction: {
    type: 'ASK_USER',
    questions: [
      { attribute: null, fact: 'kích thước và hình dạng', questionVi: 'Kích thước và hình dạng cụ thể của miếng mút trang điểm là gì?' },
      { attribute: null, fact: 'nhà sản xuất hoặc nhãn hiệu', questionVi: 'Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?' },
    ],
  },
};
const sauHetCau = ganHopDongCauHoi(outHetCau, { attrs: attrs2956, body: body2956 });
check('bất biến NEED_FACTS: mọi câu đều trùng attrs ⇒ giữ nguyên 2 câu với daTraLoi=true, batBuoc=false (không trả questions:[])',
  sauHetCau.status === 'NEED_FACTS'
  && sauHetCau.nextAction.questions.length === 2
  && sauHetCau.nextAction.questions.every((q) => q.daTraLoi === true && q.batBuoc === false && typeof q.uuTien === 'number')
  && sauHetCau.missing.length === 0,
  sauHetCau);

// ── Ca lib/thong-so-khach.js: tenHangZh trong TRUONG_CHUAN + nhãn tiếng Việt chuẩn ───────────────────────────
const tsChuoi = thongSoKhach({
  thongSo: {
    tenHangZh: '美妆蛋',
    duongKinhTrong: '13mm',
    duongKinhNgoai: '20mm',
    nhanHieu: 'AISAJAN',
    nhaSanXuat: 'Guangzhou Airu Yongju',
    ren: '1/4 inch',
    kieuRen: 'G1/4',
    tieuChuanRen: 'ISO 228',
  },
});
check('thongSoKhach: bỏ tenHangZh khỏi chuỗi thông số và hiển thị đủ 7 nhãn tiếng Việt chuẩn',
  tsChuoi
  && !tsChuoi.includes('美妆蛋')
  && !tsChuoi.includes('tenHangZh')
  && tsChuoi.includes('Đường kính trong: 13mm')
  && tsChuoi.includes('Đường kính ngoài: 20mm')
  && tsChuoi.includes('Nhãn hiệu: AISAJAN')
  && tsChuoi.includes('Nhà sản xuất: Guangzhou Airu Yongju')
  && tsChuoi.includes('Ren: 1/4 inch')
  && tsChuoi.includes('Kiểu ren: G1/4')
  && tsChuoi.includes('Tiêu chuẩn ren: ISO 228')
  && nhanCua('duongKinhTrong') === 'Đường kính trong',
  tsChuoi);

// ── Ca L1 trên api/classify.js: HS_THONG_SO_VAO_HO_SO OFF (y hệt origin/main) vs ON (#2956 mục 2) ────────────
{
  const envGoc = {
    HS_API_TOKEN: process.env.HS_API_TOKEN,
    HS_SERVICE_TOKENS: process.env.HS_SERVICE_TOKENS,
    HS_CLASSIFY_CROSSCHECK: process.env.HS_CLASSIFY_CROSSCHECK,
    HS_ACCESS_LOG: process.env.HS_ACCESS_LOG,
    HS_CLASSIFY_ENGINE: process.env.HS_CLASSIFY_ENGINE,
    HS_THONG_SO_VAO_HO_SO: process.env.HS_THONG_SO_VAO_HO_SO,
    HS_HO_SO: process.env.HS_HO_SO,
    HS_DATABASE_URL: process.env.HS_DATABASE_URL,
  };
  const llmTier = require('../lib/llm-tier');
  const cc = require('../lib/classify-cache.js');
  const callGoc = llmTier.callLLMJson;
  const errGoc = console.error;
  const warnGoc = console.warn;
  try {
    process.env.HS_API_TOKEN = 'test-2956-2957-token';
    process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong-2956';
    process.env.HS_CLASSIFY_CROSSCHECK = '0';
    process.env.HS_ACCESS_LOG = '0';
    delete process.env.HS_CLASSIFY_ENGINE;
    delete process.env.HS_HO_SO;
    delete process.env.HS_DATABASE_URL;
    console.error = () => {};
    console.warn = () => {};

    const promptsDaGoi = [];
    llmTier.callLLMJson = async (system, user) => {
      promptsDaGoi.push(String(user || ''));
      if (String(system).includes('DỮ KIỆN HÀNG HÓA')) {
        return { json: { tenHangVi: 'Mút trang điểm', banChat: 'bông phấn trang điểm' }, provider: 'stub', model: 'stub' };
      }
      if (String(system).includes('mã HS 4 số')) {
        return { json: { headings: ['9616'] }, provider: 'stub', model: 'stub' };
      }
      return {
        json: {
          results: [{ hs: '96162000', confidence: 82, reason: 'Bông phấn trang điểm bằng mút xốp.', gir: null }],
          missing: ['Kích thước và hình dạng cụ thể của miếng mút trang điểm là gì?', 'Nhà sản xuất hoặc nhãn hiệu của sản phẩm là gì?'],
        },
        provider: 'stub',
        model: 'stub',
      };
    };

    const classifyHandler = require('../api/classify.js');
    const goiClassify = async (body, token = 'test-2956-2957-token') => {
      const res = {
        _s: 0, _j: null, h: {},
        setHeader(k, v) { this.h[k] = v; },
        getHeader(k) { return this.h[k]; },
        status(c) { this._s = c; return this; },
        json(p) { this._j = p; return this; },
        end() { return this; },
      };
      await classifyHandler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: `Bearer ${token}` }, body }, res);
      return res;
    };

    const payload2956 = {
      tenHang: 'Mút trang điểm hình giọt nước',
      tenHangZh: '美妆蛋',
      attributes: {
        kichThuoc: '80x50x50mm',
        nhanHieu: 'AISAJAN',
        nhaSanXuat: 'Guangzhou Airu Yongju',
      },
      thongSo: {
        chatLieu: 'nhựa xốp PU không chứa latex',
        mauSac: 'hồng',
      },
    };

    // Kiểm tra khoá cache khi cờ TẮT phải khớp từng bit với origin/main (attrsHoSo không tự fallback sang khoá cache)
    const khoaGhiNhan = [];
    cc.ganDbChoTest({
      async query(sql, params) {
        if (/SELECT phan_hoi FROM classify_cache/.test(String(sql)) && params?.[0]) khoaGhiNhan.push(params[0]);
        return { rows: [] };
      },
    });
    delete process.env.HS_THONG_SO_VAO_HO_SO;
    promptsDaGoi.length = 0;
    const rOff = await goiClassify(payload2956, 'khoa-cong-2956');
    cc.ganDbChoTest(null);
    const promptsOff = [...promptsDaGoi];
    const attrsMainKyVong = {
      kichThuoc: '80x50x50mm',
      nhanHieu: 'AISAJAN',
      nhaSanXuat: 'Guangzhou Airu Yongju',
      tenHang: 'Mút trang điểm hình giọt nước',
      chatLieu: null,
      congDung: null,
      chucNang: null,
      nameZh: null,
      specs: null,
      facts: [],
      supplierHs: null,
    };
    const khoaMainKyVong = cc.khoaCache(attrsMainKyVong, attrsMainKyVong, { tier: 'standard', kenhGoi: 'cong-oz', noiBo: false });
    check('L1 api/classify OFF: khoaCache khớp sha256 100 phần trăm với origin/main khi có attributes tiếng Việt và tenHangZh',
      khoaGhiNhan.length === 1 && khoaGhiNhan[0] === khoaMainKyVong,
      { thucTe: khoaGhiNhan[0], kyVong: khoaMainKyVong });

    // R2 Chặn 3: khi HS_THONG_SO_VAO_HO_SO=off NHƯNG HS_HO_SO=on, khoaCache vẫn khớp 100 phần trăm origin/main (không rò attrsHoSo)
    process.env.HS_HO_SO = 'on';
    khoaGhiNhan.length = 0;
    cc.ganDbChoTest({
      async query(sql, params) {
        if (/SELECT phan_hoi FROM classify_cache/.test(String(sql)) && params?.[0]) khoaGhiNhan.push(params[0]);
        return { rows: [] };
      },
    });
    await goiClassify(payload2956, 'khoa-cong-2956');
    cc.ganDbChoTest(null);
    delete process.env.HS_HO_SO;
    check('R2 Chặn 3 (HS_THONG_SO_VAO_HO_SO=off & HS_HO_SO=on): khoaCache vẫn khớp sha256 100 phần trăm origin/main',
      khoaGhiNhan.length === 1 && khoaGhiNhan[0] === khoaMainKyVong,
      { thucTe: khoaGhiNhan[0], kyVong: khoaMainKyVong });

    // R2 Ghi nhận nhỏ: tenHangZhGui đọc được cả attributes.nameZh / thongSo.nameZh khi cờ OFF
    const rAttrNameZh = await goiClassify({ tenHang: 'Mút trang điểm', attributes: { nameZh: '美妆蛋' } });
    check('R2 ghi nhận nhỏ: khi cờ OFF, attributes.nameZh cũng được trả trên phản hồi attrs.nameZh',
      rAttrNameZh._s === 200 && rAttrNameZh._j?.attrs?.nameZh === '美妆蛋',
      rAttrNameZh._j?.attrs);
    check('L1 api/classify OFF: prompt LLM KHÔNG đổi (không nhận 美妆蛋 hay thông số từ body.thongSo), phản hồi attrs.nameZh đã có 美妆蛋 và không có thongSoKhach',
      rOff._s === 200
      && promptsOff.length > 0
      && !promptsOff.some((p) => p.includes('美妆蛋') || p.includes('nhựa xốp PU'))
      && rOff._j?.attrs?.nameZh === '美妆蛋'
      && !('thongSoKhach' in (rOff._j?.attrs || {}))
      && !('mauSac' in (rOff._j?.attrs || {}))
      && rOff._j?.attrs?.chatLieu === null,
      { status: rOff._s, attrs: rOff._j?.attrs, prompt0: promptsOff[0]?.slice(0, 160) });

    process.env.HS_THONG_SO_VAO_HO_SO = 'on';
    promptsDaGoi.length = 0;
    const rOn = await goiClassify(payload2956);
    const promptsOn = [...promptsDaGoi];
    check('L1 api/classify ON: gộp body.thongSo vào attrs, fallback nameZh=美妆蛋 và chatLieu, dựng thongSoKhach có nhãn tiếng Việt chuẩn',
      rOn._s === 200
      && rOn._j?.attrs?.nameZh === '美妆蛋'
      && rOn._j?.attrs?.kichThuoc === '80x50x50mm'
      && rOn._j?.attrs?.mauSac === 'hồng'
      && rOn._j?.attrs?.chatLieu === 'nhựa xốp PU không chứa latex'
      && /Kích thước: 80x50x50mm/.test(rOn._j?.attrs?.thongSoKhach || '')
      && /Nhãn hiệu: AISAJAN/.test(rOn._j?.attrs?.thongSoKhach || '')
      && /Nhà sản xuất: Guangzhou Airu Yongju/.test(rOn._j?.attrs?.thongSoKhach || '')
      && /Màu sắc: hồng/.test(rOn._j?.attrs?.thongSoKhach || '')
      && promptsOn.some((p) => p.includes('美妆蛋') || p.includes('Kích thước: 80x50x50mm')),
      { status: rOn._s, attrs: rOn._j?.attrs });
  } finally {
    cc.ganDbChoTest(null);
    llmTier.callLLMJson = callGoc;
    console.error = errGoc;
    console.warn = warnGoc;
    for (const [k, v] of Object.entries(envGoc)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

// ── Chịu tải ReDoS: 40.000 từ lặp chạy dưới 2 giây ────────────────────────────────────────────────────────────
{
  const chuDai1 = 'nhóm 3 '.repeat(40000);
  const chuDai2 = 'đường kính '.repeat(40000);
  const t0 = Date.now();
  const k1 = factKeyTheoChu(chuDai1);
  const k2 = factKeyTheoChu(chuDai2);
  ganHopDongCauHoi({
    status: 'NEED_FACTS',
    results: [{ hs: '730719', duKien: true }],
    nextAction: { type: 'ASK_USER', questions: [{ attribute: null, fact: chuDai1, questionVi: chuDai2 }] },
  }, { attrs: attrs2957, body: body2956 });
  const ms = Date.now() - t0;
  check('chịu tải ReDoS: 40.000 từ lặp chạy dưới 2 giây', ms < 2000 && k1 === null && k2 === null, `${ms} ms, k1=${k1}, k2=${k2}`);
}

// ── #2956 M1 (ca f33a7da8): tách kích thước gộp A x B [x C] mm/cm/m → lọc chieuRong/chieuDai/chieuCao & missingStructured.dimensions ──
{
  const outTui = {
    results: [{ hs: '39232910', duKien: true }],
    status: 'NEED_FACTS',
    missingStructured: [
      { key: 'polymerType', labelVi: 'Loại polyme' },
      { key: 'dimensions', labelVi: 'Kích thước' },
    ],
    dossier: { product: { nameVi: 'Túi đa lớp', dimensions: '' } },
    nextAction: {
      type: 'ASK_USER',
      questions: [
        { attribute: null, loai: 'DONG_8', khoa: 'chieuRong', phanNhom: ['392329'], questionVi: 'Chiều rộng túi có từ 315 mm trở lên không?', canCu: 'so-tay', nguon: 'nhom3923.nhom', trich: 'Chiều rộng từ 315 mm trở lên' },
        { attribute: null, loai: 'DONG_8', khoa: 'chieuDai', phanNhom: ['392329'], questionVi: 'Chiều dài túi có từ 410 mm trở lên không?', canCu: 'so-tay', nguon: 'nhom3923.nhom', trich: 'Chiều dài từ 410 mm trở lên' },
        { attribute: null, loai: 'DONG_8', khoa: 'napDemKin', phanNhom: ['392329'], questionVi: 'Túi có gắn nắp đệm kín không?', canCu: 'so-tay', nguon: 'nhom3923.nhom', trich: 'Gắn với nắp đệm kín' },
      ],
    },
  };
  const r2956 = ganHopDongCauHoi(outTui, { body: { tenHang: 'Túi đa lớp', thongSo: { kichThuoc: '1300 x 750 mm' } } });
  check('#2956 M1 dương tính 2 chiều: thongSo.kichThuoc="1300 x 750 mm" lọc sạch chieuRong & chieuDai + gỡ dimensions khỏi missingStructured, giữ napDemKin',
    r2956.nextAction.questions.length === 1
    && r2956.nextAction.questions[0].khoa === 'napDemKin'
    && !r2956.missingStructured.some((m) => m.key === 'dimensions')
    && r2956.dossier.product.dimensions === '1300 x 750 mm',
    { qs: r2956.nextAction.questions.map((q) => q.khoa), ms: r2956.missingStructured, dim: r2956.dossier.product.dimensions });

  const out3D = {
    results: [{ hs: '39232910', duKien: true }],
    status: 'NEED_FACTS',
    nextAction: {
      type: 'ASK_USER',
      questions: [
        { attribute: null, loai: 'DONG_8', khoa: 'chieuDai', phanNhom: ['392329'], questionVi: 'Chiều dài?', canCu: 'so-tay', nguon: 'x', trich: 'y' },
        { attribute: null, loai: 'DONG_8', khoa: 'chieuRong', phanNhom: ['392329'], questionVi: 'Chiều rộng?', canCu: 'so-tay', nguon: 'x', trich: 'y' },
        { attribute: null, loai: 'DONG_8', khoa: 'chieuCao', phanNhom: ['392329'], questionVi: 'Chiều cao?', canCu: 'so-tay', nguon: 'x', trich: 'y' },
        { attribute: null, loai: 'DONG_8', khoa: 'chieuDay', phanNhom: ['392329'], questionVi: 'Chiều dày?', canCu: 'so-tay', nguon: 'x', trich: 'y' },
        { attribute: null, loai: 'DONG_8', khoa: 'napDemKin', phanNhom: ['392329'], questionVi: 'Nắp đệm kín?', canCu: 'so-tay', nguon: 'x', trich: 'y' },
      ],
    },
  };
  const r3D = ganHopDongCauHoi(out3D, { attrs: { kichThuoc: '120 x 80 x 50 cm' } });
  check('#2956 M1 dương tính 3 chiều: "120 x 80 x 50 cm" lọc cả chieuDai/chieuRong/chieuCao/chieuDay, giữ napDemKin',
    r3D.nextAction.questions.length === 1 && r3D.nextAction.questions[0].khoa === 'napDemKin',
    r3D.nextAction.questions.map((q) => q.khoa));

  const rThieu = ganHopDongCauHoi(outTui, { attrs: { tenHang: 'Túi đa lớp', kichThuoc: 'chưa rõ' } });
  check('#2956 M1 ca ngược: thiếu kích thước hoặc "chưa rõ" vẫn hỏi đủ chieuRong/chieuDai và giữ missingStructured.dimensions',
    rThieu.nextAction.questions.length === 3 && rThieu.missingStructured.some((m) => m.key === 'dimensions'),
    { qs: rThieu.nextAction.questions.map((q) => q.khoa), ms: rThieu.missingStructured });

  const outRongQ = { ...outTui, nextAction: { type: 'ASK_USER', questions: [] } };
  const rRongQ = ganHopDongCauHoi(outRongQ, { body: { tenHang: 'Túi đa lớp', thongSo: { kichThuoc: '1300 x 750 mm' } } });
  check('#2956 M1 questions rỗng: vẫn gỡ dimensions khỏi missingStructured khi thongSo.kichThuoc hợp lệ',
    !rRongQ.missingStructured.some((m) => m.key === 'dimensions') && rRongQ.missingStructured.some((m) => m.key === 'polymerType'),
    rRongQ.missingStructured);
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
