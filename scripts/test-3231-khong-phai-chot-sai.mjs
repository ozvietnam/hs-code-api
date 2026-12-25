#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Khoá hồi quy #3231 (G2 P0):
 *  - Chặn câu phủ định dài (7..13 từ đệm) tự thoả nút cha để chốt sai dòng "Loại khác".
 *  - Giữ chặn chuyển ý đối lập (nhưng, mà, song, còn, chỉ, tuy, but).
 *  - Hỗ trợ khoá nút trung gian 7 số trong doc-tra-loi-bo-sung.js.
 *  - Kiểm ReDoS tuyến tính cho 40.000 token lặp.
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const st = require('../lib/so-tay-gates.js');
const DK = require('../lib/dieu-kien-so.js');
const DTL = require('../lib/doc-tra-loi-bo-sung.js');

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${name}: ${e?.message || e}`);
  }
}

process.env.HS_HOI_THEO_SO_TAY = 'on';
const H = require('../lib/hoi-theo-so-tay.js');
const { nhanLuaChon } = require('../lib/so-tay-cau-hoi.js');
const { boCauDaHoi } = require('../lib/tri-thuc/noi-ghep-chuoi.js');
/** Cuộc hỏi ở phân nhóm `pn6`: câu thật ra khách ở từng lượt, qua bộ câu hỏi rồi chốt cuối (như /api/classify), đã bỏ lời dẫn của câu hỏi lại. */
function cuocHoi(goc, dap, pn6) {
  const lich = [];
  return [null, ...dap].map((_, i) => {
    const tenHang = [goc, ...dap.slice(0, i).map((d) => `Bổ sung: ${d}`)].join(' | ');
    const kq = boCauDaHoi(H.apDung({ status: 'NEED_FACTS', results: [{ hs: pn6, duKien: true }], nextAction: { type: 'ASK_USER', questions: [] } }, { rawAttrs: { tenHang }, lichSuLuot: [...lich] }), lich.map((l, j) => ({ cau: l && l.questions, dap: dap[j] })));
    lich.push(DTL.tomTatPhanHoiLuot(kq));
    return (kq.nextAction.questions || []).map((q) => q.questionVi.replace('Em chưa rõ ý này: ', ''));
  });
}
const khongQuaHaiLan = (hoi) => hoi.flat().every((q) => hoi.flat().filter((x) => x === q).length <= 2);

const s8515 = st.loadSoTay('8515');
const dk8515902 = (s8515?.dieuKienNut || []).find((n) => String(n.id) === '8515902')?.dieuKienSo?.[0];
const dk85159021 = st.dong8HieuLuc(s8515, '851590').dongCungPn6.find((d) => d.hs === '85159021')?.dieuKienSo?.[0];
const dk85159010 = st.dong8HieuLuc(s8515, '851590').dongCungPn6.find((d) => d.hs === '85159010')?.dieuKienSo?.[0];

check('1. Ca P0 #3231: bep han MIG + 3 cau phu dinh khong chot sai 85159029', () => {
  const productText = 'Bép hàn bằng đồng đỏ dùng cho súng hàn MIG/MAG (bộ phận của máy hàn hồ quang kim loại trong môi trường khí bảo vệ) | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in. Không phải máy hàn hồ quang xoay chiều kiểu biến thế. Không phải máy hàn sóng.';
  const r = st.chotDong8({ hs: '851590', productText });
  assert.equal(r.ketQua, 'KHONG_THE_CHOT', JSON.stringify(r));
  assert.notEqual(r.hs, '85159029', JSON.stringify(r));
  const dg2 = DK.danhGiaTuChu(dk8515902, productText, '8515902');
  assert.notEqual(dg2.trangThai, 'THOA', JSON.stringify(dg2));
  assert.equal(DK.khopCumTrongChu(productText, 'tấm mạch in')?.trangThai, 'PHU_DINH');
});

check('2. Phu dinh dai (7-13 tu dem) khong tu thoa nut cha', () => {
  const cau7 = 'Bép hàn | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in.';
  const cau13 = 'Bép hàn | Bổ sung: Không phải là các bộ phận của máy móc thiết bị dùng hàn linh kiện trên tấm mạch in.';
  for (const t of [cau7, cau13]) {
    const r = st.chotDong8({ hs: '851590', productText: t });
    assert.equal(r.ketQua, 'KHONG_THE_CHOT', `${t} => ${JSON.stringify(r)}`);
    assert.equal(DK.khopCumTrongChu(t, 'tấm mạch in')?.trangThai, 'PHU_DINH', t);
  }
});

check('3a. Ca nguoc: bo phan may han linh kien tren tam mach in, khong phai may han song -> LOAI_KHAC 85159029', () => {
  const r = st.chotDong8({
    hs: '851590',
    productText: 'Bộ phận máy hàn linh kiện trên tấm mạch in, không phải máy hàn sóng.',
  });
  assert.equal(r.ketQua, 'LOAI_KHAC', JSON.stringify(r));
  assert.equal(r.hs, '85159029', JSON.stringify(r));
});

check('3b. Ca nguoc: bo phan may han song tren tam mach in -> 8515902 va 85159021 THOA', () => {
  const t = 'Bộ phận máy hàn sóng trên tấm mạch in.';
  assert.equal(DK.danhGiaTuChu(dk8515902, t, '8515902').trangThai, 'THOA');
  assert.equal(DK.danhGiaTuChu(dk85159021, t, '85159021').trangThai, 'THOA');
  const r = st.chotDong8({ hs: '851590', productText: t });
  assert.equal(r.ketQua, 'CHOT', JSON.stringify(r));
  assert.equal(r.hs, '85159021', JSON.stringify(r));
});

check('3c. Ca nguoc: bo phan may han ho quang dien xoay chieu, kieu bien the -> 85159010 THOA/CHOT', () => {
  const t = 'Bộ phận máy hàn hồ quang điện xoay chiều, kiểu biến thế.';
  assert.equal(DK.danhGiaTuChu(dk85159010, t, '85159010').trangThai, 'THOA');
  const r = st.chotDong8({ hs: '851590', productText: t });
  assert.equal(r.ketQua, 'CHOT', JSON.stringify(r));
  assert.equal(r.hs, '85159010', JSON.stringify(r));
});

check('3d. Menh de doi lap: "ma" chan lan truyen phu dinh -> LOAI_KHAC 85159029', () => {
  const t = 'Không phải máy hàn sóng mà là bộ phận máy hàn linh kiện trên tấm mạch in.';
  assert.equal(DK.khopCumTrongChu(t, 'tấm mạch in')?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu(t, 'máy hàn sóng')?.trangThai, 'PHU_DINH');
  const r = st.chotDong8({ hs: '851590', productText: t });
  assert.equal(r.ketQua, 'LOAI_KHAC', JSON.stringify(r));
  assert.equal(r.hs, '85159029', JSON.stringify(r));
});

check('4a. Bao toan bat bien: "may loc khong khi", "co hoac khong", "noi hap dien", "giay khong mui bao ve"', () => {
  assert.equal(DK.khopCumTrongChu('máy lọc không khí gia đình', 'khí', { laTenLoai: true })?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu('cá đông lạnh có hoặc không có đầu', 'đầu')?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu('bộ lặp trong điện thoại, trừ điện thoại hữu tuyến', 'điện thoại')?.trangThai, 'KHANG_DINH');
  const noi = st.chotDong8({ hs: '851660', productText: 'nồi hấp điện, không phải nồi cơm điện' });
  assert.equal(noi.ketQua, 'LOAI_KHAC');
  assert.equal(noi.hs, '85166090');
  const giay = st.chotDong8({ hs: '640419', productText: 'giày đế cao su mũ vải | Bổ sung: không có mũi bảo vệ' });
  assert.equal(giay.ketQua, 'LOAI_KHAC');
  assert.equal(giay.hs, '64041990');
});

check('4b. Khoa hoi quy 85198179 (doi xung OZV-1592) va ca cai thien 96011090', () => {
  const p8519 = 'Thiết bị khác - Thiết bị truyền thông sử dụng công nghệ từ tính, quang học hoặc bán dẫn, không dùng cho điện ảnh, không dùng cho phát thanh, Thiết bị tái tạo âm thanh, kiểu cassette, không phải Máy ghi âm cassette bỏ túi, không phải Máy ghi âm cassette, không phải Đầu đĩa compact, không phải Máy sao âm, không phải Máy ghi điều lọc, không phải Máy ghi băng từ có gắn với thiết bị tái tạo âm thanh, loại âm thanh số';
  assert.equal(DK.khopCumTrongChu(p8519, 'Thiết bị tái tạo âm thanh')?.trangThai, 'KHANG_DINH');
  const r8519 = st.chotDong8({ hs: '851981', productText: p8519 });
  assert.equal(r8519.ketQua, 'LOAI_KHAC', JSON.stringify(r8519));
  assert.equal(r8519.hs, '85198179', JSON.stringify(r8519));

  const p9601 = 'Ngà đã gia công và các vật phẩm bằng ngà, không phải hộp đựng xì gà thuốc lá hoặc đồ trang trí';
  const r9601 = st.chotDong8({ hs: '960110', productText: p9601 });
  assert.equal(r9601.ketQua, 'LOAI_KHAC', JSON.stringify(r9601));
  assert.equal(r9601.hs, '96011090', JSON.stringify(r9601));

  const p4408 = 'Tấm gỗ để làm lớp mặt (kể cả những tấm thu được bằng cách lạng gỗ ghép), để làm gỗ dán hoặc để làm gỗ ghép tương tự khác và gỗ khác, đã được xẻ dọc, lạng hoặc bóc tách, đã hoặc chưa bào, chà nhám, ghép hoặc nối đầu, có độ dày không quá 6 mm. - Loại khác, không dùng trong Làm lớp mặt, không dùng trong face veneer sheets';
  const r4408 = st.chotDong8({ hs: '440890', productText: p4408 });
  assert.equal(r4408.ketQua, 'LOAI_KHAC', JSON.stringify(r4408));
  assert.equal(r4408.hs, '44089090', JSON.stringify(r4408));

  // Phu dinh sat truc tiep van thang khang dinh cu (vd khach tu dinh chinh "noi com dien, khong phai noi com dien")
  assert.equal(DK.khopCumTrongChu('nồi cơm điện, không phải nồi cơm điện', 'nồi cơm điện')?.trangThai, 'PHU_DINH');
});

check('4c. Khoa P1 RE_PHU_TRUC_TIEP: khong tran tu ghep ("khong gi", "khong khi", "khong day")', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bép hàn | Bổ sung: Bộ phận bằng thép không gỉ của máy hàn sóng.',
    top6: '851590',
  });
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'NHAC', JSON.stringify([...res.traLoiDong.entries()])); // "không gỉ" không phải lời bác
  assert.equal(DTL.khopMenhDe('Bộ phận bằng thép không gỉ của máy hàn sóng', 'của máy hàn sóng'), 'KHANG_DINH');
  assert.equal(DTL.khopMenhDe('máy lọc không khí dùng cho máy hàn linh kiện trên tấm mạch in', 'tấm mạch in'), 'KHANG_DINH');
  assert.equal(DTL.khopMenhDe('bộ phận loại không dây dùng cho máy hàn sóng', 'máy hàn sóng'), 'KHANG_DINH');
  assert.equal(DTL.khopMenhDe('đã hoặc chưa gia công tấm mạch in', 'tấm mạch in'), 'KHANG_DINH');
});

check('4d. Tach phu dinh danh tinh (14 tu) va thuoc tinh (3 tu): khong co X dung cho/bang Y -> KHANG_DINH', () => {
  assert.equal(DK.khopCumTrongChu('Xe đẩy bằng thép không có bánh xe dùng cho nhà hàng', 'nhà hàng')?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu('Máy bơm không có động cơ dùng cho tàu thuỷ', 'tàu thuỷ')?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu('Hộp nhựa không có nắp dùng để đựng thực phẩm', 'thực phẩm')?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu('Ghế không có tay vịn khung bằng gỗ', 'gỗ')?.trangThai, 'KHANG_DINH');
  assert.equal(DK.khopCumTrongChu('Túi không có khoá kéo mặt ngoài bằng da thuộc', 'da thuộc')?.trangThai, 'KHANG_DINH');
});

check('5a. docTraLoiBoSung doc khoa 7 so la_8515902 tu cau tra loi dai va lan truyen xuong 85159021/85159029', () => {
  const tenHang = 'Bép hàn bằng đồng đỏ | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in.';
  const res = DTL.docTraLoiBoSung({ tenHang, top6: '851590' });
  assert.equal(res.traLoiDong.get('8515902')?.ketQua, 'KHONG', JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'KHONG', JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.traLoiDong.get('85159029')?.ketQua, 'KHONG', JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.khoaDaTraLoi.has('la_8515902'), true);
  assert.equal(res.khoaDaTraLoi.has('cong_dung_8515902'), true);
  assert.equal(res.khoaDaTraLoi.has('laDong:8515902'), true);
});

check('5b. docTraLoiBoSung doc khoa 7 so la_8515902 tu tra loi ngan "Khong" (lichSuLuot)', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bép hàn bằng đồng đỏ | Bổ sung: Không',
    top6: '851590',
    lichSuLuot: [{ status: 'NEED_FACTS', hs: '851590', questions: [{ khoa: 'la_8515902', options: ['Có', 'Không', 'Chưa rõ'] }] }],
  });
  assert.equal(res.traLoiDong.get('8515902')?.ketQua, 'KHONG');
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'KHONG');
  assert.equal(res.traLoiDong.get('85159029')?.ketQua, 'KHONG');
  assert.equal(res.khoaDaTraLoi.has('la_8515902'), true);
  assert.equal(res.khoaDaTraLoi.has('laDong:8515902'), true);
});

check('5c. Ca nguoc docTraLoiBoSung: dong 85159021 duoc nhac khong bi ghi de boi phu dinh 8515902 cung cau', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bộ phận máy hàn | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in. Của máy hàn sóng.',
    top6: '851590',
  });
  assert.equal(res.traLoiDong.get('8515902')?.ketQua, 'KHONG');
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'NHAC'); // so từng vế là không đủ để thành lời xác nhận
  assert.equal(res.traLoiDong.get('85159029')?.ketQua, 'KHONG');
});

check('5d. Ca nguoc docTraLoiBoSung: cau phu dinh KHONG bao gio danh dau CO cho nut 7 so', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bép hàn | Bổ sung: Không phải máy hàn sóng mà là bộ phận máy hàn linh kiện trên tấm mạch in.',
    top6: '851590',
  });
  assert.equal(res.traLoiDong.get('8515902')?.ketQua, 'NHAC'); // nhắc tên trong câu dài: không phải lời xác nhận, cũng không phải lời bác
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'KHONG');
  for (const k of ['la_8515902', 'la_85159021', 'chon_dong_851590']) assert.equal(res.khoaDaTraLoi.has(k), true, k);
  const hoi = cuocHoi('Bép hàn', ['Không phải máy hàn sóng mà là bộ phận máy hàn linh kiện trên tấm mạch in.'], '851590');
  assert.ok(hoi[0].some((q) => q.includes('trên tấm mạch in')) && hoi[0].some((q) => q.includes('máy hàn sóng')), JSON.stringify(hoi));
  assert.equal(hoi[1].some((q) => /tấm mạch in|máy hàn sóng/.test(q)), false, JSON.stringify(hoi)); // hai dòng khách vừa nói tới không bị hỏi lại
});

check('5e. dongConLaiCuaPn6 ton trong loai tru nut 7 so tu Map truc tiep', () => {
  const treeInfo = {
    phang: true,
    n8: 3,
    dong: [
      { hs: '85159021', tenVi: 'Của máy hàn sóng', loaiKhacTran: false },
      { hs: '85159029', tenVi: 'Loại khác', loaiKhacTran: true },
      { hs: '85159010', tenVi: 'Của máy hàn hồ quang điện xoay chiều, kiểu biến thế', loaiKhacTran: false },
    ],
  };
  const r = DTL.dongConLaiCuaPn6({
    pn6: '851590',
    productText: 'Bép hàn',
    traLoiDong: new Map([['8515902', { ketQua: 'KHONG', trich: 'Không' }]]),
    treeInfo,
  });
  assert.equal(r.conSong.some((d) => d.hs === '85159021'), false);
  assert.equal(r.conSong.some((d) => d.hs === '85159010'), true);
});

check('5f. P2: khach dinh chinh nut 7 so da bac: rut loi bac, xoa tuNutCha khoi traLoiDong va khoaDaTraLoi', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bép hàn | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in. | Bổ sung: Là bộ phận máy hàn linh kiện trên tấm mạch in.',
    top6: '851590',
  });
  assert.equal(res.traLoiDong.get('8515902')?.ketQua, 'NHAC', JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.khoaDaTraLoi.has('la_8515902'), true);
  const hoi = cuocHoi('Bép hàn', ['Không phải bộ phận máy hàn linh kiện trên tấm mạch in.', 'Là bộ phận máy hàn linh kiện trên tấm mạch in.'], '851590');
  assert.ok(khongQuaHaiLan(hoi) && hoi.flat().filter((q) => q.includes('trên tấm mạch in')).length === 1, JSON.stringify(hoi)); // câu khách đã nói tới thì không hỏi lần hai
  assert.equal(res.traLoiDong.has('85159021'), false, JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.traLoiDong.has('85159029'), false, JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.khoaDaTraLoi.has('la_85159021'), false);
  assert.equal(res.khoaDaTraLoi.has('la_85159029'), false);
  assert.equal(res.khoaDaTraLoi.has('laDong:85159021'), false);
  assert.equal(res.khoaDaTraLoi.has('laDong:85159029'), false);
  const res2 = DTL.docTraLoiBoSung({
    tenHang: 'Bép hàn | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in. Không phải máy hàn sóng. | Bổ sung: Là bộ phận máy hàn linh kiện trên tấm mạch in.',
    top6: '851590',
  });
  assert.equal(res2.traLoiDong.get('8515902')?.ketQua, 'NHAC', JSON.stringify([...res2.traLoiDong.entries()]));
  assert.equal(res2.traLoiDong.get('85159021')?.ketQua, 'KHONG', JSON.stringify([...res2.traLoiDong.entries()]));
  assert.equal(res2.traLoiDong.get('85159021')?.tuNutCha, undefined);
  assert.equal(res2.khoaDaTraLoi.has('la_85159021'), true);
  assert.equal(res2.traLoiDong.has('85159029'), false);
  assert.equal(res2.khoaDaTraLoi.has('la_85159029'), false);
});

// ── 7. "Khách xác nhận" chỉ khi khách đáp đúng một lựa chọn đã đưa ra (#3080) ──
const docVaChot = (tenHang, pn6, lichSuLuot = []) => {
  const d = DTL.docTraLoiBoSung({ tenHang, top6: pn6, lichSuLuot });
  return { ...d, hs: DTL.chotDong8TuTraLoi({ pn6, productText: tenHang, traLoiDong: d.traLoiDong })?.hs || null };
};
check('7a. Nhac lai ten hang trong chu tu do khong phai loi xac nhan (hang say kho o phan nhom hang tuoi)', () => {
  for (const [ten, them, pn6] of [['cà rốt', 'sấy khô', '070610'], ['củ cải', 'muối chua đóng hộp', '070610'], ['quả ớt', 'sấy khô', '070960'], ['chuối Cavendish', 'sấy khô', '080390'], ['đậu bắp', 'đông lạnh', '070999'], ['cá tra đuôi vàng', 'sấy khô', '030272']]) {
    const r = docVaChot(`${ten} | Bổ sung: ${ten} ${them}`, pn6);
    assert.equal([...r.traLoiDong.values()].some((v) => v.ketQua === 'CO'), false, `${ten} ${them}: ${JSON.stringify([...r.traLoiDong])}`);
    assert.equal(r.hs, null);
    assert.equal(r.khoaDaTraLoi.has(`chon_dong_${pn6}`), true); // khách đã trả lời câu chọn dòng, không hỏi lại câu đó
  }
});
check('7b. Ca nguoc: khach dap dung mot lua chon da dua ra thi chot dung dong do', () => {
  const { cauChonDong, dong8Cua } = H;
  let soCa = 0;
  for (const pn6 of ['070610', '080390', '080510', '030354', '030639', '071420', '540110', '740819', '740829', '760410', '620120']) {
    const options = cauChonDong(pn6)?.options || [];
    for (const d of dong8Cua(pn6).dong) {
      const nhan = nhanLuaChon(d.tenVi);
      if (/^loại khác/iu.test(nhan)) continue;
      if (options.length) assert.ok(options.includes(nhan), `${d.hs}: ${nhan}`);
      for (const tenHang of [`hàng | Bổ sung: ${nhan}`, `hàng | Hỏi: Hàng thuộc loại nào? Trả lời: ${nhan}`]) assert.equal(docVaChot(tenHang, pn6).hs, d.hs, tenHang);
      soCa += 1;
    }
  }
  assert.ok(soCa >= 17, `chỉ có ${soCa} dòng`);
});
check('7c. "Co" / "Khong" cua cau khac khong gan vao dong 8 so', () => {
  const HOI = 'Bình sứ trang trí | Hỏi: Hàng có bằng sứ không? Trả lời: ';
  assert.equal(docVaChot(`${HOI}Có`, '691310').traLoiDong.size, 0); // từng thành "khách xác nhận 69131010", hộp đựng thuốc lá và gạt tàn
  assert.equal(docVaChot(`${HOI}Không`, '691310').traLoiDong.size, 0);
  assert.equal(docVaChot('Bình sứ trang trí | Bổ sung: Có', '691310').hs, '69131010'); // mất nhớ: dựng lại được đúng một câu đã hỏi
  assert.equal(docVaChot('Tấm lót | Bổ sung: Tấm, đệm (mat) | Bổ sung: đúng rồi', '401691').hs, '40169110'); // mất nhớ, lượt trước đã ra mã nên không hỏi gì: không đổi mã
  assert.equal(docVaChot('rau củ | Bổ sung: Có', '070610').traLoiDong.size, 0); // mất nhớ, lượt đó gửi hai câu có / không: không đoán
  const la = [{ status: 'NEED_FACTS', hs: '691310', questions: [{ khoa: 'la_69131010', options: ['Có', 'Không', 'Chưa rõ'] }] }];
  assert.equal(docVaChot('Bình sứ trang trí | Bổ sung: Có', '691310', la).hs, '69131010'); // ca ngược: biết câu đã hỏi
  assert.equal(docVaChot('Bình sứ trang trí | Bổ sung: Không', '691310', la).traLoiDong.get('69131010')?.ketQua, 'KHONG');
});

check('7d. Luot sau thang luot truoc, va khong so tung ve', () => {
  const CR = '07061010'; const CC = '07061020';
  for (const [dap, kq] of [
    [['Củ cải', 'à nhầm, cà rốt'], { [CR]: 'NHAC' }], [['Củ cải', 'Cà rốt'], { [CR]: 'CO' }], [['Củ cải. À nhầm, cà rốt'], { [CR]: 'NHAC', [CC]: 'NHAC' }],
    [['Cà rốt. Không phải cà rốt tươi mà là sấy khô'], { [CR]: 'NHAC' }], [['không phải củ cải', 'củ cải mới đúng'], { [CC]: 'NHAC' }], [['đúng rồi, cà rốt ạ'], { [CR]: 'CO' }],
    [['07061010'], { [CR]: 'CO' }], [['không biết có phải 07061010 không'], { [CR]: 'NHAC' }], [['Cà rốt?'], { [CR]: 'NHAC' }], [['Không phải cà rốt à?'], { [CR]: 'NHAC' }],
    [['Cà rốt', 'à nhầm, 0706.10.20'], { [CC]: 'NHAC' }], [['Cà rốt', 'không phải 07061010'], { [CR]: 'KHONG' }], [['07061010', '07061020'], { [CC]: 'CO' }], [['Cà rốt hoặc củ cải'], { [CR]: 'NHAC', [CC]: 'NHAC' }],
  ]) assert.deepEqual(Object.fromEntries([...DTL.docTraLoiBoSung({ tenHang: ['rau', ...dap.map((d) => `Bổ sung: ${d}`)].join(' | '), top6: '070610' }).traLoiDong].map(([k, v]) => [k, v.ketQua])), kq, dap.join(' | '));
  const la = [{ status: 'NEED_FACTS', hs: '691310', questions: [{ khoa: 'la_69131010', options: ['Có', 'Không', 'Chưa rõ'] }] }];
  for (const d of ['Có. Nhưng không phải để đựng thuốc', 'Có, nhưng đã vỡ', 'Chưa, để em hỏi lại', 'Chưa', 'Không biết', 'Không, em không rõ', 'Không. Em chưa rõ']) assert.equal(docVaChot(`Bình sứ | Bổ sung: ${d}`, '691310', la).hs, null, d);
});
check('7e. Ca bieu (lay mau 1 tren 6 phan nhom): dinh chinh, "khong phai A ma la B", "dung roi, nhan" khong bao gio ra dong sai; khong cau nao ra qua hai lan', () => {
  const pn = [...new Set(Object.keys(require('../lib/data.js').taxData).map((k) => k.slice(0, 6)))].filter((p) => /^\d{6}$/.test(p) && H.dong8Cua(p).phang && H.dong8Cua(p).n8 >= 2).filter((_, i) => Number.isInteger(i / 6));
  let soCa = 0; let dungNhan = 0;
  for (const p of pn) {
    const co = H.dong8Cua(p).dong.map((d) => ({ hs: d.hs, ten: nhanLuaChon(d.tenVi) })).filter((d) => !/^loại khác(\s|,|$)/iu.test(d.ten));
    if (co.length < 2 || new Set(co.map((d) => d.ten.toLowerCase())).size < co.length) continue;
    const [a, b] = co;
    for (const [dap, dung] of [[[a.ten, `à nhầm, ${b.ten}`], b.hs], [[`${a.ten}. À nhầm, ${b.ten}`], b.hs], [[`không phải ${a.ten} mà là ${b.ten}`], b.hs], [[`đúng rồi, ${a.ten.toLowerCase()} nhé`], a.hs]]) {
      const { hs } = docVaChot(['hàng', ...dap.map((d) => `Bổ sung: ${d}`)].join(' | '), p);
      assert.ok(hs === null || hs === dung, `${p}: ${dap.join(' | ')} → ${hs}`);
      soCa += 1; if (hs) dungNhan += 1;
    }
    const hoi = cuocHoi('hàng', [`không phải ${a.ten} mà là ${b.ten}`, 'để em hỏi lại', 'như trên', 'chưa rõ lắm'], p);
    assert.ok(khongQuaHaiLan(hoi), `${p}: ${JSON.stringify(hoi)}`);
  }
  assert.ok(soCa >= 200 && dungNhan >= 50, `${soCa} ca, ${dungNhan} ca đọc ra`);
});

check('7f. Khach bac ma vua xac nhan thi may nghe; khach "dung roi" voi ma 6 so thi khong thanh xac nhan dong 8 so', () => {
  const HOI = { status: 'NEED_FACTS', hs: '691310', questions: [{ khoa: 'la_69131010', options: ['Có', 'Không'] }] };
  const DA_CHOT = { status: 'REVIEW', hs: '69131010', questions: [] }; const THOI_HOI = { status: 'REVIEW', hs: '691310', questions: [] };
  const doc = (dap, lichSuLuot) => { const tenHang = ['Bình sứ trang trí', ...dap.map((d) => `Bổ sung: ${d}`)].join(' | '); const { traLoiDong } = DTL.docTraLoiBoSung({ tenHang, top6: '691310', lichSuLuot }); return [traLoiDong.get('69131010')?.ketQua, DTL.chotDong8TuTraLoi({ pn6: '691310', productText: tenHang, traLoiDong })?.hs]; };
  assert.deepEqual(doc(['Có'], [HOI]), ['CO', '69131010']);
  for (const lich of [[HOI, DA_CHOT], [HOI, null], []]) assert.deepEqual(doc(['Có', 'không phải'], lich), ['KHONG', '69131090'], JSON.stringify(lich)); // cả khi máy đã quên cuộc hỏi
  assert.deepEqual(doc(['bình hoa để bàn', 'bình hoa', 'đúng rồi ạ'], [HOI, HOI, THOI_HOI]), [undefined, undefined]);
  assert.deepEqual(doc(['bình hoa để bàn', 'bình hoa', 'không phải'], [HOI, HOI, THOI_HOI]), ['KHONG', '69131090']); // lời bác muộn vẫn đọc
});
check('6. ReDoS: 40.000 token lap khong phinh theo do dai (tran 5 giay: phinh binh phuong la hang phut, may nang khong do oan)', () => {
  const t0 = Date.now();
  const s1 = 'không phải '.repeat(40000);
  const s2 = `không phải ${'từ '.repeat(40000)}tấm mạch in`;
  const s3 = `${'giày không gắn '.repeat(40000)}đinh`;
  DK.RE_PHU_DINH_VE.test(s1);
  DK.RE_PHU_DINH_VE.test(s2);
  DK.khopCumTrongChu(s2, 'tấm mạch in');
  DTL.khopMenhDe(s2.slice(-600), 'tấm mạch in');
  st.chotDong8({ hs: '640411', productText: s3 });
  const dt = Date.now() - t0;
  assert.ok(dt < 5000, `ReDoS check qua cham: ${dt}ms`);
});

console.log(`test-3231-khong-phai-chot-sai: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
