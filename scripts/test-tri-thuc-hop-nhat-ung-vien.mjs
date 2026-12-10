#!/usr/bin/env node
/**
 * scripts/test-tri-thuc-hop-nhat-ung-vien.mjs
 * Kiem thu TDD cho hop nhat 7 kenh tat dinh va cau noi loai tru do thi (ADR-0016).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const TEP_HIEN_TAI = fileURLToPath(import.meta.url);
const GOC = path.resolve(path.dirname(TEP_HIEN_TAI), '..');
const require = createRequire(import.meta.url);

let passed = 0;
let failed = 0;

function check(ten, dk, chiTiet = '') {
  if (dk) {
    console.log(`PASS ${ten}`);
    passed += 1;
  } else {
    console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`);
    failed += 1;
  }
}

const tax = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'tax.json'), 'utf8'));
const { hopNhatUngVien4So, lamNongPheu7Kenh, KENH_TIM_UNG_VIEN } = require('../lib/tri-thuc/hop-nhat-ung-vien.js');

const coMa4TrongBieu = (ma4) => Object.keys(tax).some((hs) => hs.startsWith(ma4));

// 1. Kiem hop dong xuat va hang so kenh
const kenhBatBuoc = [
  'K_CAU_LUAT',
  'K_BIEU_THUE',
  'K_THUC_THE',
  'K_THUONG_MAI',
  'K_TIEN_LE',
  'K_DE_NHAM',
  'K_LIEN_TUONG',
  'K_LOAI_TRU_DO_THI',
];
check(
  'xuat du KENH_TIM_UNG_VIEN va ham hopNhatUngVien4So',
  typeof hopNhatUngVien4So === 'function'
    && KENH_TIM_UNG_VIEN
    && kenhBatBuoc.every((k) => KENH_TIM_UNG_VIEN[k] === k),
);

// 2. Ca ngat Buoc 0 khi tranBacChoPhep === 0
const ngatTran0 = await hopNhatUngVien4So({
  truyVan: 'phụ kiện hàng mẫu',
  ketQuaCongB0: { tranBacChoPhep: 0, choPhepTimUngVien: false },
});
check(
  'ngat Buoc 0 khi tranBacChoPhep === 0 (khong goi kenh nao)',
  ngatTran0.dungTaiBuoc0 === true
    && Array.isArray(ngatTran0.ungVien4So) && ngatTran0.ungVien4So.length === 0
    && Array.isArray(ngatTran0.kenhDaChay) && ngatTran0.kenhDaChay.length === 0
    && ngatTran0.thongKe?.tongNhom === 0,
  JSON.stringify(ngatTran0),
);

// 3. Ca ngat Buoc 0 khi choPhepTimUngVien === false
const ngatCamTim = await hopNhatUngVien4So({
  truyVan: 'máy bơm nước',
  ketQuaCongB0: { tranBacChoPhep: 4, choPhepTimUngVien: false },
});
check(
  'ngat Buoc 0 khi choPhepTimUngVien === false',
  ngatCamTim.dungTaiBuoc0 === true
    && ngatCamTim.ungVien4So.length === 0
    && ngatCamTim.kenhDaChay.length === 0
    && ngatCamTim.thongKe?.tongNhom === 0,
);

// 4. Ca truy van rong khong gay loi
const kqRong = await hopNhatUngVien4So({ truyVan: '   ' });
check(
  'truy van rong tra danh sach ung vien rong an toan',
  kqRong.dungTaiBuoc0 === false
    && Array.isArray(kqRong.ungVien4So) && kqRong.ungVien4So.length === 0
    && kqRong.thongKe?.tongNhom === 0,
);

// 5. Ca cho phep di tiep tu cong S1b (tranBacChoPhep = 4, co cauTruyVanCuaA)
const kqCong4 = await hopNhatUngVien4So({
  truyVan: 'động cơ điện một chiều 24V vỏ nhôm',
  ketQuaCongB0: {
    tranBacChoPhep: 8,
    choPhepTimUngVien: true,
    cauTruyVanCuaA: 'động cơ điện một chiều',
  },
});
check(
  'mo thong qua cong S1b khi choPhepTimUngVien=true va tim dung 8501',
  kqCong4.dungTaiBuoc0 === false
    && kqCong4.kenhDaChay.length >= 7
    && kqCong4.ungVien4So.some((u) => u.ma4 === '8501'),
);

// 6. Bo 20 ca doi chung thuc nghiem ADR-0016 du 5 nhom
const BO_20_CA = [
  { id: 1, q: 'hộp đựng bằng nhựa polypropylene PP nắp bật kín dùng đựng thực phẩm', kyVong: ['3926'] },
  { id: 2, q: 'bồn chứa bằng hợp kim nhôm dung tích 500 lít dùng trong nhà máy thực phẩm', kyVong: ['7611'] },
  { id: 3, q: 'bình đun nước siêu tốc bằng thép không gỉ công suất 1800W dùng trong gia đình', kyVong: ['8516'] },
  { id: 4, q: 'tấm nhựa POM đặc không xốp chưa gia cố kích thước 10x500x1000mm', kyVong: ['3920'] },
  { id: 5, q: 'thanh tròn đặc bằng nhựa POM polyoxymethylene đường kính 30mm', kyVong: ['3916'] },
  { id: 6, q: 'ống nhựa TPU dẻo dẫn khí nén có cốt gia cố vải dệt', kyVong: ['3917', '3926'] },
  { id: 7, q: 'xi lanh khí nén tác động kép thân hợp kim nhôm hành trình 100mm', kyVong: ['8412'] },
  { id: 8, q: 'mô đun ngõ vào số PLC dùng cho bộ điều khiển lập trình', kyVong: ['8538'] },
  { id: 9, q: 'đèn pha LED chiếu sáng nhà xưởng công suất 150W vỏ nhôm', kyVong: ['9405'] },
  { id: 10, q: 'ổ cứng thể rắn SSD giao tiếp NVMe dùng cho máy tính', kyVong: ['8471', '8523'] },
  { id: 11, q: 'cánh quạt bằng nhựa dùng riêng cho quạt thông gió công nghiệp', kyVong: ['8414'] },
  { id: 12, q: 'dây cáp điện bọc nhựa PVC cách điện áp suất làm việc 300V có đầu nối', kyVong: ['8544'] },
  { id: 13, q: 'động cơ điện một chiều 24V công suất 20W vỏ nhôm', kyVong: ['8501'] },
  { id: 14, q: 'động cơ điện xoay chiều một pha công suất 500W dùng cho máy bơm nước', kyVong: ['8501'] },
  { id: 15, q: 'keo dán công nghiệp gốc polyurethane đóng phuy 200 kg', kyVong: ['3506'] },
  { id: 16, q: 'van giảm áp khí nén model AR2000 cổng ren 1/4 inch', kyVong: ['8481'] },
  { id: 17, q: 'móng tay nhân tạo bằng nhựa acrylic gắn trang trí', kyVong: ['3926'] },
  { id: 18, q: 'bàn ủi hơi nước cầm tay công suất 1200W', kyVong: ['8516'] },
  { id: 19, q: 'máy bơm nước ly tâm trục ngang thân gang họng hút xả 50mm', kyVong: ['8413'] },
  { id: 20, q: 'bộ lọc khí nén công nghiệp cốc lọc polycarbonate cổng 1/2 inch', kyVong: ['8421'] },
];

let soCaPhu = 0;
let tongSoNhom = 0;
let kqCa17 = null;
let kqCa15 = null;
let kqCa8 = null;

for (const ca of BO_20_CA) {
  const hopLe = ca.kyVong.filter(coMa4TrongBieu);
  const kq = await hopNhatUngVien4So({ truyVan: ca.q });
  if (ca.id === 17) kqCa17 = kq;
  if (ca.id === 15) kqCa15 = kq;
  if (ca.id === 8) kqCa8 = kq;

  const dsMa = kq.ungVien4So.map((u) => u.ma4);
  const trung = hopLe.some((m) => dsMa.includes(m));
  if (trung) soCaPhu += 1;
  tongSoNhom += dsMa.length;

  const cauTrucHopLe = kq.ungVien4So.every(
    (u) => /^\d{4}$/.test(u.ma4)
      && typeof u.diemUuTien === 'number' && Number.isFinite(u.diemUuTien)
      && typeof u.hangTotNhat === 'number' && u.hangTotNhat >= 1
      && Array.isArray(u.kenhTimThay) && u.kenhTimThay.length >= 1
      && Array.isArray(u.laDichLoaiTruTu),
  );

  check(
    `ADR-0016 ca ${ca.id} (${hopLe.join('|')}): co mat trong ungVien4So (${dsMa.length} nhom)`,
    hopLe.length > 0 && kq.dungTaiBuoc0 === false && trung && dsMa.length <= 18 && cauTrucHopLe,
    `nhan=[${dsMa.join(',')}]`,
  );
}

const trungBinhNhom = tongSoNhom / BO_20_CA.length;
console.log(`\n--- Tong hop 20 ca ADR-0016: phu=${soCaPhu}/20, trung binh=${trungBinhNhom.toFixed(2)} nhom/ca ---`);

check(
  'do phu 20/20 nhom dung tren bo doi chung ADR-0016',
  soCaPhu === 20,
  `chi dat ${soCaPhu}/20`,
);

check(
  'trung binh so nhom moi ca <= 16',
  trungBinhNhom <= 16,
  `trung binh=${trungBinhNhom.toFixed(2)}`,
);

// 7. Kiem bat bien chong bo phieu da so mu: ca 15 (3506) chi do 1 kenh tim thay van duoc giu
const muc3506 = kqCa15?.ungVien4So?.find((u) => u.ma4 === '3506');
check(
  'chong bo phieu da so mu: nhom chi do 1 kenh tim thay (3506) van duoc giu trong tap Union',
  Boolean(muc3506) && muc3506.kenhTimThay.length >= 1,
  JSON.stringify(muc3506),
);

// 8. Kiem cau noi loai tru do thi cho ca 17 (LOAI_SANG 3304 -> 3926)
const muc3926Ca17 = kqCa17?.ungVien4So?.find((u) => u.ma4 === '3926');
check(
  'cau noi loai tru do thi ca 17: 3926 ghi nhan laDichLoaiTruTu 3304 va kenh K_LOAI_TRU_DO_THI',
  Boolean(muc3926Ca17)
    && muc3926Ca17.laDichLoaiTruTu.includes('3304')
    && muc3926Ca17.kenhTimThay.includes('K_LOAI_TRU_DO_THI'),
  JSON.stringify(muc3926Ca17),
);

// 9. Kiem cuu ca PLC 8538 du danh tu phu keo ve 8537, dong thoi giu ca hai ve K_DE_NHAM
const muc8538Ca8 = kqCa8?.ungVien4So?.find((u) => u.ma4 === '8538');
const muc8537Ca8 = kqCa8?.ungVien4So?.find((u) => u.ma4 === '8537');
const muc9032Ca8 = kqCa8?.ungVien4So?.find((u) => u.ma4 === '9032');
check(
  'cuu ca kho PLC 8538 du nhieu kenh keo ve 8537',
  Boolean(muc8538Ca8),
  JSON.stringify(kqCa8?.ungVien4So?.slice(0, 8)),
);
check(
  'K_DE_NHAM rut ca hai ve cap de nham (8537 va 9032) trong ca 8',
  Boolean(muc8537Ca8?.kenhTimThay?.includes('K_DE_NHAM'))
    && Boolean(muc9032Ca8?.kenhTimThay?.includes('K_DE_NHAM')),
  JSON.stringify({ muc8537Ca8, muc9032Ca8 }),
);

// 10. Kiem ton trong gioiHanNhom tuy chinh
const kqGioiHan5 = await hopNhatUngVien4So({
  truyVan: 'van giảm áp khí nén model AR2000 cổng ren 1/4 inch',
  gioiHanNhom: 5,
});
check(
  'ton trong tham so gioiHanNhom=5',
  kqGioiHan5.ungVien4So.length <= 5 && kqGioiHan5.ungVien4So.some((u) => u.ma4 === '8481'),
  `soLuong=${kqGioiHan5.ungVien4So.length}`,
);

// 11. Hoi quy Chuong 98: mac dinh chan ma 98xx, chi mo khi truy van nhac ro Chuong 98
const kqChan98 = await hopNhatUngVien4So({
  truyVan: 'linh kiện lắp ráp ô tô',
  timTriThucFn: async () => ({
    ketLuan: { ma: '98490000' },
    thucThe: [{ chot: { ma: '87089999' }, thuoc: [] }],
    cau: [],
  }),
});
check(
  'hoi quy Chuong 98 (choPhepChuong98=false): chan ma 98xx nhung giu 8708',
  kqChan98.ungVien4So.every((u) => !u.ma4.startsWith('98'))
    && kqChan98.ungVien4So.some((u) => u.ma4 === '8708'),
  JSON.stringify(kqChan98.ungVien4So.map((u) => u.ma4)),
);

const kqMo98 = await hopNhatUngVien4So({
  truyVan: 'chương 98 linh kiện lắp ráp ô tô',
  timTriThucFn: async () => ({
    ketLuan: { ma: '98490000' },
    thucThe: [{ chot: { ma: '87089999' }, thuoc: [] }],
    cau: [],
  }),
});
check(
  'hoi quy Chuong 98 (nhac ro Chuong 98): cho phep ma 9849 va cac ma 98xx hop le',
  kqMo98.ungVien4So.some((u) => u.ma4 === '9849')
    && kqMo98.ungVien4So.some((u) => u.ma4.startsWith('98')),
  JSON.stringify(kqMo98.ungVien4So.map((u) => u.ma4)),
);

// 12. Hoi quy cau noi loai tru do thi: gioi han toi da 2 maDichMoi va giu dung thu tu laDichLoaiTruTu
const kqCa2Mo = await hopNhatUngVien4So({
  truyVan: BO_20_CA[1].q,
  gioiHanNhom: 50,
});
const chiLoaiTruCa2 = kqCa2Mo.ungVien4So.filter(
  (u) => u.kenhTimThay.length === 1 && u.kenhTimThay[0] === KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI,
);
const muc3606Ca2 = kqCa2Mo.ungVien4So.find((u) => u.ma4 === '3606');
check(
  'hoi quy gioi han toi da 2 maDichMoi tren ca 2 (gioiHanNhom=50)',
  chiLoaiTruCa2.length <= 2
    && chiLoaiTruCa2.length === 2
    && JSON.stringify(chiLoaiTruCa2.map((u) => u.ma4)) === JSON.stringify(['3606', '4205']),
  JSON.stringify(chiLoaiTruCa2.map((u) => u.ma4)),
);
check(
  'hoi quy thu tu laDichLoaiTruTu cua 3606 (ca 2) va 3926 (ca 17) khong doi va khong trung',
  Boolean(muc3606Ca2)
    && JSON.stringify(muc3606Ca2.laDichLoaiTruTu) === JSON.stringify(['7604', '8208', '7309', '7611', '7308', '7311'])
    && JSON.stringify(muc3926Ca17?.laDichLoaiTruTu) === JSON.stringify(['3304', '4201', '3921']),
  JSON.stringify({ ca2_3606: muc3606Ca2?.laDichLoaiTruTu, ca17_3926: muc3926Ca17?.laDichLoaiTruTu }),
);

// 13. Hoi quy timTriThucFn tuy bien + ketQuaCuaASan (ca truyVan khac rong va truyVan rong)
const luotGoiKhacRong = [];
const kqCuaASanCoTruyVan = await hopNhatUngVien4So({
  truyVan: 'van bi đồng',
  ketQuaCuaASan: {
    ketLuan: { ma: '84818099' },
    thucThe: [{ chot: { ma: '74122090' }, thuoc: [{ nut: 'bieu:8481' }] }],
    cau: [],
  },
  timTriThucFn: async (q) => {
    luotGoiKhacRong.push(q);
    return { ketLuan: { ma: '39269099' }, thucThe: [], cau: [] };
  },
});
check(
  'hoi quy ketQuaCuaASan khi truyVan khac rong: tai dung ketQuaCuaASan, khong goi lai timTriThucFn',
  luotGoiKhacRong.length === 0
    && kqCuaASanCoTruyVan.ungVien4So.some((u) => u.ma4 === '8481' && u.kenhTimThay.includes(KENH_TIM_UNG_VIEN.K_THUC_THE))
    && kqCuaASanCoTruyVan.ungVien4So.some((u) => u.ma4 === '7412' && u.kenhTimThay.includes(KENH_TIM_UNG_VIEN.K_THUC_THE)),
  JSON.stringify({ luotGoiKhacRong, ma: kqCuaASanCoTruyVan.ungVien4So.slice(0, 6).map((u) => u.ma4) }),
);

const luotGoiTruyVanRong = [];
const kqCuaASanTruyVanRong = await hopNhatUngVien4So({
  truyVan: '',
  ketQuaCongB0: {
    tranBacChoPhep: 8,
    choPhepTimUngVien: true,
    cauTruyVanCuaA: 'van bi đồng',
  },
  ketQuaCuaASan: {
    ketLuan: { ma: '39269099' },
    thucThe: [],
    cau: [],
  },
  timTriThucFn: async (q) => {
    luotGoiTruyVanRong.push(q);
    return { ketLuan: { ma: '84818099' }, thucThe: [], cau: [] };
  },
});
check(
  'hoi quy ketQuaCuaASan khi truyVan rong: bo qua ketQuaCuaASan va goi timTriThucFn theo cauTruyVanCuaA',
  luotGoiTruyVanRong.length === 1
    && luotGoiTruyVanRong[0] === 'van bi đồng'
    && kqCuaASanTruyVanRong.ungVien4So.some((u) => u.ma4 === '8481' && u.kenhTimThay.includes(KENH_TIM_UNG_VIEN.K_THUC_THE))
    && !kqCuaASanTruyVanRong.ungVien4So.some((u) => u.ma4 === '3926' && u.kenhTimThay.includes(KENH_TIM_UNG_VIEN.K_THUC_THE)),
  JSON.stringify({ luotGoiTruyVanRong, ma: kqCuaASanTruyVanRong.ungVien4So.slice(0, 6).map((u) => u.ma4) }),
);

// 14. Kiem nguong toc do an toan CI cho 20 ca ADR-0016 am sau khi lam nong
const daLamNong = await lamNongPheu7Kenh();
const NGUONG_20_CA_AM_MS = process.env.CI ? 3500 : 1200;
const mocBatDauAm = performance.now();
for (const ca of BO_20_CA) {
  await hopNhatUngVien4So({ truyVan: ca.q });
}
const thoiGian20CaAmMs = performance.now() - mocBatDauAm;
console.log(`--- Toc do 20 ca ADR-0016 am: ${thoiGian20CaAmMs.toFixed(1)} ms (nguong <= ${NGUONG_20_CA_AM_MS} ms) ---`);
check(
  `toc do 20 ca ADR-0016 am <= ${NGUONG_20_CA_AM_MS} ms`,
  daLamNong === true && thoiGian20CaAmMs <= NGUONG_20_CA_AM_MS,
  `thuc te=${thoiGian20CaAmMs.toFixed(1)} ms`,
);

// 15. Kiem khong chua ky tu phan tram va khong dung thuoc tinh pathname tren URL
const kyTuCam = String.fromCharCode(37);
const duoiPathname = `.${'pathname'}`;
const noiDungCode = fs.readFileSync(path.join(GOC, 'lib/tri-thuc/hop-nhat-ung-vien.js'), 'utf8');
const noiDungTest = fs.readFileSync(TEP_HIEN_TAI, 'utf8');
check(
  'hai tep chi dinh khong chua ky tu phan tram va khong dung thuoc tinh pathname tren URL',
  !noiDungCode.includes(kyTuCam)
    && !noiDungTest.includes(kyTuCam)
    && !noiDungTest.includes(duoiPathname),
);

console.log(`\ntest-tri-thuc-hop-nhat-ung-vien: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
