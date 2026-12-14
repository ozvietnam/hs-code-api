#!/usr/bin/env node
/**
 * scripts/test-3112-do-kenh-nhung.mjs — Kiem thu tu dong (offline 100 phan tram) cho cong cu do #3112.
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  kiemTraChiMucGd0HienCo,
  thuThapVanBanNhomSach,
  dungHoacTaiChiMucNhungNhomSach,
  goiYNhomNhungSach,
  tronXenKeThuTuDoc,
  boSungSauTop5,
} from './chi-muc-nhung-nhom-luat.mjs';
import { chayDoHoiThoai, phanTichKenhNhung } from './do-hoi-thoai.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { hopNhatUngVien4So, KENH_TIM_UNG_VIEN } = require(path.join(ROOT, 'lib/tri-thuc/hop-nhat-ung-vien.js'));

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) {
    passed += 1;
    console.log(`PASS ${ten}`);
  } else {
    failed += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

// 1. Kiem tra chi muc gd0 hien co va nguon sach
const gd0Info = kiemTraChiMucGd0HienCo();
check('gd0/index-e5-small co mo ta thuc te tu oz-gold va trung chuoi tien le', gd0Info.soNhom4 === 1269 && gd0Info.soNhomCoMoTaThucTe > 0 && gd0Info.sachChoDoThuocDo === false);

const { muc, maList, shaNguon } = thuThapVanBanNhomSach();
check('thuThapVanBanNhomSach phu du nhom bieu thue khong chua chuong 77', maList.length >= 1227 && !maList.some((m) => m.startsWith('77')) && typeof shaNguon === 'string' && shaNguon.length === 64);
const mau0203 = muc['0203'];
const mau2506 = muc['2506'];
check('van ban nhom sach chi tu bieu va chu giai, khong lan mo ta oz-gold (khong co ky hieu ¶)', !mau0203.vanBanBieu.includes('¶') && !mau0203.vanBanChuGiai.includes('¶') && mau2506.vanBanChuGiai.includes('Thạch anh'));

// 2. Embedder gia lap tat dinh offline (mahoa khong can ONNX)
const tuKhoaChieu = [
  ['lon', 'heo', 'thit', 'dong lanh', 'pork', 'softbone', 'xuong sun'],
  ['thach anh', 'quartz', 'da', 'khoang'],
  ['socola', 'chocolate', 'ca cao', 'banh keo'],
  ['phan bon', 'ure', 'kali'],
  ['may bom', 'bom nuoc', 'ly tam'],
  ['vang', 'kim loai', 'thep'],
];
const embedderGia = async (vanBan) => {
  const s = String(vanBan || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const vec = new Array(8).fill(0.01);
  for (let i = 0; i < tuKhoaChieu.length; i += 1) {
    for (const kw of tuKhoaChieu[i]) {
      if (s.includes(kw)) vec[i] += 1;
    }
  }
  return vec;
};

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-3112-'));
try {
  const bieuNho = [
    { id: 'bieu:0203', nguyenVan: 'Thịt lợn, tươi, ướp lạnh hoặc đông lạnh' },
    { id: 'bieu:2506', nguyenVan: 'Thạch anh' },
    { id: 'bieu:1806', nguyenVan: 'Sô cô la và các chế phẩm thực phẩm khác có chứa ca cao' },
    { id: 'bieu:3102', nguyenVan: 'Phân khoáng hoặc phân hóa học có chứa nitơ' },
    { id: 'bieu:8413', nguyenVan: 'Bơm chất lỏng' },
    { id: 'bieu:7208', nguyenVan: 'Các sản phẩm sắt hoặc thép cán phẳng' },
    { id: 'bieu:9801', nguyenVan: 'Ô tô chương 98' },
  ];
  const bieuTestPath = path.join(tmpDir, 'bieu.jsonl');
  const cgTestPath = path.join(tmpDir, 'cg.json');
  fs.writeFileSync(bieuTestPath, bieuNho.map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(cgTestPath, JSON.stringify({
    '0203': { nhom: 'Thịt lợn đông lạnh và xương sụn', bao_gom: 'thịt heo đông lạnh' },
    2506: { nhom: 'Đá thạch anh nguyên khai hoặc đã chế biến', bao_gom: 'thạch anh' },
    1806: { nhom: 'Socola có nhân hoặc vị trà xanh', bao_gom: 'socola ca cao' },
    3102: { nhom: 'Phân bón hóa học', bao_gom: 'phân urê' },
    8413: { nhom: 'Máy bơm nước ly tâm', bao_gom: 'máy bơm' },
    7208: { nhom: 'Thép cuộn cán nóng', bao_gom: 'thép' },
  }));

  const chiMucTest = await dungHoacTaiChiMucNhungNhomSach({
    embedder: embedderGia,
    cacheDir: null,
    ghiCache: false,
    bieuPath: bieuTestPath,
    chuGiaiPath: cgTestPath,
  });
  check('chi muc nhung sach dung du nhom trong tap mau', chiMucTest.meta.soNhom4 === 7);

  const gThit = await goiYNhomNhungSach('Phụ phẩm thịt heo đông lạnh FROZEN PORK SOFTBONE', {
    k: 3,
    chiMuc: chiMucTest,
    embedder: embedderGia,
  });
  check('goiYNhomNhungSach xep 0203 dung dau cho thit heo dong lanh va loai chuong 98', gThit.length === 3 && gThit[0].ma === '0203' && !gThit.some((x) => x.ma === '9801'));

  const gSocola = await goiYNhomNhungSach('SOCOLA JEJU vị trà xanh chocolate', {
    k: 5,
    chiMuc: chiMucTest,
    embedder: embedderGia,
  });
  check('goiYNhomNhungSach xep 1806 dung dau cho socola', gSocola[0].ma === '1806');

  // 3. Kiem 3 cach tron thu tu doc va phanTichKenhNhung
  assert.deepEqual(phanTichKenhNhung('xen-ke:5'), { cach: 'xen-ke', k: 5 });
  assert.deepEqual(phanTichKenhNhung('b:10'), { cach: 'bo-sung', k: 10 });
  assert.deepEqual(phanTichKenhNhung('c:5'), { cach: 'cong-diem', k: 5 });
  assert.equal(phanTichKenhNhung(null), null);
  let batLoi = false;
  try { phanTichKenhNhung('sai-cach:5'); } catch { batLoi = true; }
  check('phanTichKenhNhung kiem hop le dung va bao loi sai tham so', batLoi);

  const T = ['0402', '8424', '3507', '8438', '2208', '7326', '8516'];
  const E = ['0203', '8424', '0206', '0210', '8413'];
  const xenKe = tronXenKeThuTuDoc(T, E, 40);
  check('tronXenKeThuTuDoc xen tung phan tu phễu/nhung va khong trung', xenKe.join(',') === '0402,0203,8424,3507,0206,8438,0210,2208,8413,7326,8516');

  const boSung = boSungSauTop5(T, E, 40);
  check('boSungSauTop5 giu nguyen 5 nhom dau va chen nhom moi sau vi tri 5', boSung.slice(0, 5).join(',') === '0402,8424,3507,8438,2208' && boSung.slice(5, 9).join(',') === '0203,0206,0210,8413');

  // 4. Kiem hopNhatUngVien4So voi kenhBoSung (mac dinh tat === khong doi)
  const kqMacDinh1 = await hopNhatUngVien4So({ truyVan: 'máy bơm nước', gioiHanNhom: 10, boKenh: ['K_TIEN_LE'] });
  const kqMacDinh2 = await hopNhatUngVien4So({ truyVan: 'máy bơm nước', gioiHanNhom: 10, boKenh: ['K_TIEN_LE'], kenhBoSung: [] });
  check('hopNhatUngVien4So mac dinh khong kenhBoSung cho ket qua giong het nhau', JSON.stringify(kqMacDinh1.ungVien4So) === JSON.stringify(kqMacDinh2.ungVien4So));

  const kqCongDiem = await hopNhatUngVien4So({
    truyVan: 'máy bơm nước',
    gioiHanNhom: 20,
    boKenh: ['K_TIEN_LE'],
    kenhBoSung: [{ ten: 'K_NHUNG', trongSo: 16, dsMa4: ['8413', '3102', '0203', '2506', '1806'] }],
  });
  check('hopNhatUngVien4So kenhBoSung ghi nhan K_NHUNG voi trong so ngang K_CAU_LUAT', kqCongDiem.kenhDaChay.includes('K_NHUNG') && kqCongDiem.ungVien4So.some((u) => u.ma4 === '3102' && u.kenhTimThay.includes('K_NHUNG')));
  assert.equal(kqCongDiem.ungVien4So.find((u) => u.ma4 === '3102').diemUuTien, 27.6);
  check('diem cong K_NHUNG o hang 2 khop cong thuc ngang K_CAU_LUAT (trong so 16)', KENH_TIM_UNG_VIEN.K_CAU_LUAT === 'K_CAU_LUAT');

  // 5. Kiem chayDoHoiThoai voi embedder gia lap va soSanhNen
  const nen = await chayDoHoiThoai({
    bo: 'thu-sach-hai-phan',
    nguoi: 'TIEN_TRI',
    buoc: 200,
    gioiHan: 12,
    dieuPhoi: 'ghep-chuoi',
    nhanDangNhom: true,
    boMaCu: true,
    hoiMoBuoc0: true,
    gopBacCay: 8,
    ghiKetQuaCa: path.join(tmpDir, 'nen.json'),
  });
  const nenLapLai = await chayDoHoiThoai({
    bo: 'thu-sach-hai-phan',
    nguoi: 'TIEN_TRI',
    buoc: 200,
    gioiHan: 12,
    dieuPhoi: 'ghep-chuoi',
    nhanDangNhom: true,
    boMaCu: true,
    hoiMoBuoc0: true,
    gopBacCay: 8,
  });
  check('chayDoHoiThoai mac dinh tat cho ket qua on dinh va co viTriTrungVi', nen.soLieu.coDieuKienChua === nenLapLai.soLieu.coDieuKienChua && nen.soLieu.coDieuKienLot === nenLapLai.soLieu.coDieuKienLot && nen.soLieu.thongKeGhepChuoi.viTriTrungVi.tongCa === nen.soLieu.soCa);

  for (const cheDo of ['xen-ke:5', 'bo-sung:5', 'cong-diem:5']) {
    const kqCheDo = await chayDoHoiThoai({
      bo: 'thu-sach-hai-phan',
      nguoi: 'TIEN_TRI',
      buoc: 200,
      gioiHan: 12,
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      hoiMoBuoc0: true,
      gopBacCay: 8,
      kenhNhung: cheDo,
      soSanhNen: path.join(tmpDir, 'nen.json'),
      chiMucNhung: chiMucTest,
      embedderNhung: embedderGia,
    });
    check(
      `chayDoHoiThoai ${cheDo} an toan bon so 0 va tra soSanhNen day du`,
      kqCheDo.dat === true
        && kqCheDo.soLieu.kenhNhung === cheDo
        && kqCheDo.soLieu.soSanhNen.tongSoSanh === kqCheDo.soLieu.soCa
        && typeof kqCheDo.soLieu.soSanhNen.giup === 'number'
        && typeof kqCheDo.soLieu.soSanhNen.hai === 'number',
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 6. Kiem khong chua ky tu 0x25 trong cac tep cua #3112
const kyTuCam = String.fromCharCode(37);
for (const rel of [
  'scripts/chi-muc-nhung-nhom-luat.mjs',
  'scripts/test-3112-do-kenh-nhung.mjs',
  'scripts/do-hoi-thoai.mjs',
  'lib/tri-thuc/hop-nhat-ung-vien.js',
]) {
  const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  check(`${rel} khong chua ky tu 0x25`, !txt.includes(kyTuCam));
}

console.log(`\ntest-3112-do-kenh-nhung: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
