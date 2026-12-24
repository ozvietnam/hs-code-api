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
  assert.equal(res.traLoiDong.has('85159021'), false, JSON.stringify([...res.traLoiDong.entries()])); // "không gỉ" không phải lời bác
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

check('5c. Ca nguoc docTraLoiBoSung: khang dinh 85159021 khong bi ghi de boi phu dinh 8515902 cung cau', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bộ phận máy hàn | Bổ sung: Không phải bộ phận máy hàn linh kiện trên tấm mạch in. Của máy hàn sóng.',
    top6: '851590',
  });
  assert.equal(res.traLoiDong.get('8515902')?.ketQua, 'KHONG');
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'CO');
  assert.equal(res.traLoiDong.get('85159029')?.ketQua, 'KHONG');
});

check('5d. Ca nguoc docTraLoiBoSung: cau phu dinh KHONG bao gio danh dau CO cho nut 7 so', () => {
  const res = DTL.docTraLoiBoSung({
    tenHang: 'Bép hàn | Bổ sung: Không phải máy hàn sóng mà là bộ phận máy hàn linh kiện trên tấm mạch in.',
    top6: '851590',
  });
  assert.equal(res.traLoiDong.has('8515902'), false); // nhắc tên trong câu dài: không phải lời xác nhận, cũng không phải lời bác
  assert.equal(res.traLoiDong.get('85159021')?.ketQua, 'KHONG');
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
  assert.equal(res.traLoiDong.has('8515902'), false, JSON.stringify([...res.traLoiDong.entries()]));
  assert.equal(res.khoaDaTraLoi.has('la_8515902'), true);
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
  assert.equal(res2.traLoiDong.has('8515902'), false, JSON.stringify([...res2.traLoiDong.entries()]));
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
    assert.equal(r.traLoiDong.size, 0, `${ten} ${them}: ${JSON.stringify([...r.traLoiDong])}`);
    assert.equal(r.hs, null);
    assert.equal(r.khoaDaTraLoi.has(`chon_dong_${pn6}`), true); // khách đã trả lời câu chọn dòng, không hỏi lại câu đó
  }
});
check('7b. Ca nguoc: khach dap dung mot lua chon da dua ra thi chot dung dong do', () => {
  const { cauChonDong, dong8Cua } = require('../lib/hoi-theo-so-tay.js');
  const { nhanLuaChon } = require('../lib/so-tay-cau-hoi.js');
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
  assert.equal(docVaChot('Bình sứ trang trí | Bổ sung: Có', '691310').traLoiDong.size, 0); // mất nhớ câu đã hỏi thì không đoán
  const la = [{ status: 'NEED_FACTS', hs: '691310', questions: [{ khoa: 'la_69131010', options: ['Có', 'Không', 'Chưa rõ'] }] }];
  assert.equal(docVaChot('Bình sứ trang trí | Bổ sung: Có', '691310', la).hs, '69131010'); // ca ngược: biết câu đã hỏi
  assert.equal(docVaChot('Bình sứ trang trí | Bổ sung: Không', '691310', la).traLoiDong.get('69131010')?.ketQua, 'KHONG');
});

check('6. ReDoS: 40.000 token lap chay < 500 ms', () => {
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
  assert.ok(dt < 500, `ReDoS check qua cham: ${dt}ms`);
});

console.log(`test-3231-khong-phai-chot-sai: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
