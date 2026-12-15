import './test-isolate-data.mjs';
// scripts/test-3114-khuon-mau-soi-truc.mjs — Cổng kiểm cho Issue #3114:
//   Việc 1: bỏ khuôn mẫu hành chính (--bo-khuon-mau, mặc định TẮT), nguồn dữ liệu sạch, không rò nửa THU, chuẩn 6b (< 2s / 40k từ)
//   Việc 2: Bước 0 không bác nhầm khi mô tả nêu nhiều giá trị hoặc ngữ cảnh quy trình/máy chủ (--khong-bac-da-gia-tri, mặc định TẮT)
//   Việc 3: câu tìm dài (--cau-tim-dai, mặc định TẮT)
//   Kiểm toàn bộ tệp liên quan không chứa ký tự phần trăm ASCII (0x25).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const B = require('../lib/tri-thuc/bo-khuon-mau');
const S = require('../lib/tri-thuc/soi-truc');
const C = require('../lib/tri-thuc/cac-truong-hop');
const H = require('../lib/tri-thuc/ho-so-chu');
const U = require('../lib/tri-thuc/hop-nhat-ung-vien');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { phanTichThamSo, phanTichCauTimDai } = await import('./do-hoi-thoai.mjs');

let passed = 0;
let failed = 0;
async function test(ten, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${ten}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${ten}: ${String((e && e.message) || e).slice(0, 400)}`);
  }
}

await test('1. Kiem nguon khuon-mau-hanh-chinh.json va dung-khuon-mau-hanh-chinh.mjs --kiem', () => {
  const out = execFileSync(process.execPath, [path.join(GOC, 'scripts', 'dung-khuon-mau-hanh-chinh.mjs'), '--kiem'], {
    cwd: GOC,
    encoding: 'utf8',
  });
  assert.match(out, /PASS kiem khuon-mau-hanh-chinh\.json/);
  const dl = B.docBangKhuonMau().duLieu;
  assert.ok(dl.danhSachCum.length >= 40);
  assert.ok(dl.danhSachCum.every((m) => m.cum && m.loaiNguon && m.cheDoXoa && m.nguon));
});

await test('2. Chi bo nhan va cau khuon mau, giu nguyen noi dung sau nhan va giu prose thuong', () => {
  const mau1 = 'Theo hồ sơ đề nghị xác định trước mã số, thông tin mặt hàng như sau: Thành phần, cấu tạo, công thức hóa học: Polydimethylsiloxane dạng tấm';
  assert.equal(B.xoaKhuonMauHanhChinh(mau1), 'Polydimethylsiloxane dạng tấm');

  const mau2 = 'Fish Pie Mix. - 2. Tóm tắt mô tả hàng hóa được xác định trước mã số: Theo hồ sơ đề nghị xác định trước mã số, thông tin mặt hàng như sau: - Thành phần, cấu tạo, công thức hóa học: Cá tra fillet cắt đông lạnh';
  assert.equal(B.xoaKhuonMauHanhChinh(mau2), 'Fish Pie Mix - Cá tra fillet cắt đông lạnh');

  const prose = 'Phụ gia dùng trong quy trình sản xuất giấy không tráng';
  assert.equal(B.xoaKhuonMauHanhChinh(prose), prose);

  const rongSauXoa = 'Thông số kỹ thuật:';
  assert.equal(B.xoaKhuonMauHanhChinh(rongSauXoa), 'Thông số kỹ thuật:');
});

await test('3. Quy tac 6b: xoaKhuonMauHanhChinh 40.000 tu lap duoi 2 giay', () => {
  for (const mau of ['theo hồ sơ đề nghị xác định trước mã số ', 'thành phần, cấu tạo, công thức hóa học: ', 'bộ lọc ']) {
    const t0 = Date.now();
    B.xoaKhuonMauHanhChinh(mau.repeat(40000));
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `"${mau.trim()}" mat ${ms} ms`);
  }
});

await test('4. Chong ro nua THU trong dungHoSoChu khi bat boKhuonMau', () => {
  const soDuc = '7297/TB-TCHQ';
  const soThu = '651/TB-TCHQ';
  assert.equal(nuaCuaSo(soDuc), 'DUC');
  assert.equal(nuaCuaSo(soThu), 'THU');
  const kho = {
    39211999: [
      { tbTchqNumber: soDuc, sourceType: 'TB-TCHQ', productName: 'Theo hồ sơ đề nghị xác định trước mã số, thông tin mặt hàng như sau: Thành phần, cấu tạo, công thức hóa học: Xxducpolymers' },
      { tbTchqNumber: soThu, sourceType: 'TB-TCHQ', productName: 'Yythupolymers thử nghiệm nửa thu' },
    ],
  };
  const hs = H.dungHoSoChu({ nguon: ['TB_NUA_DUC'], khoThongBao: kho, boKhuonMau: true });
  assert.equal(hs.thongKe.TB_NUA_DUC, 1);
  assert.equal(hs.chamNhom('xxducpolymers', 5)[0].ma4, '3921');
  assert.deepEqual(hs.chamNhom('yythupolymers', 5), []);
  assert.deepEqual(hs.chamNhom('Theo hồ sơ đề nghị xác định trước mã số', 5), []);
});

await test('5. Mac dinh TAT khong doi hanh vi so voi ban goc', async () => {
  const moTa = 'Fish Pie Mix. - 2. Tóm tắt mô tả hàng hóa được xác định trước mã số: Theo hồ sơ đề nghị xác định trước mã số, thông tin mặt hàng như sau: - Thành phần, cấu tạo, công thức hóa học: Cá tra fillet cắt đông lạnh';
  assert.deepEqual(C.cacCachDoc(moTa), C.cacCachDoc(moTa, {}));
  assert.deepEqual(C.cacCachDoc(moTa), C.cacCachDoc(moTa, { boKhuonMau: false, cauTimDai: false }));
  assert.notEqual(C.cacCachDoc(moTa, { boKhuonMau: true })[0].cauTim, C.cacCachDoc(moTa)[0].cauTim);

  const p0 = phanTichThamSo([]);
  assert.equal(Boolean(p0.boKhuonMau), false);
  assert.equal(Boolean(p0.khongBacDaGiaTri), false);
  assert.equal(Boolean(p0.cauTimDai), false);
  assert.equal(phanTichCauTimDai(null), false);

  const rMacDinh = await U.hopNhatUngVien4So({ truyVan: 'Theo hồ sơ đề nghị xác định trước mã số: Bơm nước ly tâm', boKenh: ['K_TIEN_LE'] });
  const rTatTuongMinh = await U.hopNhatUngVien4So({ truyVan: 'Theo hồ sơ đề nghị xác định trước mã số: Bơm nước ly tâm', boKenh: ['K_TIEN_LE'], boKhuonMau: false });
  assert.deepEqual(rMacDinh.ungVien4So.map((x) => x.ma4), rTatTuongMinh.ungVien4So.map((x) => x.ma4));
});

await test('6. Viec 2 hai chieu: da gia tri / quy trinh khong bac khi bat; mot gia tri san pham van bac nhu cu', () => {
  const uvVai = ['5208', '6005'].map((ma4) => ({ ma4, ten: String(chu(`bieu:${ma4}`)) }));
  const uvThep = ['7208', '7209'].map((ma4) => ({ ma4, ten: String(chu(`bieu:${ma4}`)) }));
  const uvXo = ['5515', '5516'].map((ma4) => ({ ma4, ten: String(chu(`bieu:${ma4}`)) }));

  // Da gia tri va ngu canh quy trinh / may chu -> khong bac khi bat khongBacDaGiaTri
  for (const moTa of [
    'Phụ gia dùng trong công đoạn dệt thoi',
    'Kim dệt của máy dệt kim công nghiệp',
    'Vải trừ vải dệt thoi loại khác',
    'Chế phẩm dùng trong quy trình sản xuất vải dệt thoi hoặc dệt kim',
  ]) {
    const rBat = S.soiTruc(uvVai, moTa, { khongBacDaGiaTri: true });
    assert.equal(rBat.biBac.length, 0, `Ky vong khong bac "${moTa}" nhung biBac=${JSON.stringify(rBat.biBac)}`);
  }

  // Pha xo tai tao visco + soi dan hoi (ca that 55151200:889/TB-TCHQ) -> khong bac 5515 khi bat
  const ca889 = 'Vải dệt thoi từ xơ Staple tái tạo, thành phần gồm 80 xơ ngắn visco và 3 sợi đàn hồi';
  assert.equal(S.soiTruc(uvXo, ca889, { khongBacDaGiaTri: false }).biBac.some((x) => x.ma4 === '5515'), true);
  assert.equal(S.soiTruc(uvXo, ca889, { khongBacDaGiaTri: true }).biBac.length, 0);

  // Mot gia tri ro rang cua chinh san pham -> VAN BAC nhu cu
  assert.deepEqual(
    S.soiTruc(uvVai, 'Vải dệt thoi 100 bông', { khongBacDaGiaTri: true }).biBac.map((x) => `${x.ma4}:${x.truc}`),
    ['6005:KIEU_DET'],
  );
  assert.deepEqual(
    S.soiTruc(uvVai, 'Vải dệt kim đan dọc', { khongBacDaGiaTri: true }).biBac.map((x) => `${x.ma4}:${x.truc}`),
    ['5208:KIEU_DET'],
  );
  assert.deepEqual(
    S.soiTruc(uvThep, 'Thép cuộn không hợp kim cán nóng', { khongBacDaGiaTri: true }).biBac.map((x) => `${x.ma4}:${x.truc}`),
    ['7209:CACH_CAN'],
  );

  // Quy tac 6b tren soiTruc voi khongBacDaGiaTri=true
  const t0 = Date.now();
  S.soiTruc(uvVai, 'dùng trong công đoạn dệt thoi '.repeat(40000), { khongBacDaGiaTri: true });
  assert.ok(Date.now() - t0 < 2000);
});

await test('7. Viec 3: cauTimDai mo rong hoac tach ve duoi sau ky tu 120', () => {
  const moTaDai = 'Hợp chất chức carboxyamit hữu cơ tổng hợp dùng trong công nghiệp hóa chất chuyên dụng đặc biệt cao cấp và ổn định nhiệt lâu dài; Nguyên liệu sản xuất sơn nước; Thành phần chính methacrylamide';
  assert.ok(moTaDai.length > 140);
  const macDinh = C.cacCachDoc(moTaDai);
  assert.ok(macDinh[0].cauTim.length <= 120);
  const moRong = C.cacCachDoc(moTaDai, { cauTimDai: 'mo-rong' });
  assert.ok(moRong[0].cauTim.length > 120 && moRong[0].cauTim.includes('methacrylamide'));
  const tachVeDuoi = C.cacCachDoc(moTaDai, { cauTimDai: 'tach-ve' });
  assert.ok(tachVeDuoi.some((d) => d.ten === 'VE_DUOI' && d.cauTim.includes('methacrylamide')));
});

await test('8. Khong co ky tu phan tram ASCII (0x25) trong cac tep moi va tep JSON #3114', () => {
  const danhSachTep = [
    path.join(GOC, 'data', 'tri-thuc', 'khuon-mau-hanh-chinh.json'),
    path.join(GOC, 'scripts', 'dung-khuon-mau-hanh-chinh.mjs'),
    path.join(GOC, 'lib', 'tri-thuc', 'bo-khuon-mau.js'),
    path.join(GOC, 'scripts', 'test-3114-khuon-mau-soi-truc.mjs'),
  ];
  for (const p of danhSachTep) {
    const buf = fs.readFileSync(p);
    assert.equal(buf.includes(0x25), false, `Tep chua byte 0x25: ${p}`);
  }
});

console.log(`test-3114-khuon-mau-soi-truc: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
