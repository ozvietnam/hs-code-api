#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * #3145 + #3148 Muc 3 — Mo ta ECUS deterministic (lib/describe-ecus.js + lib/declaration-validator.js):
 *   1. Khong bia "xuat xu Trung Quoc" khi dau vao khong co xuat xu; giu nguyen khi co origin/xuatXu tuong minh.
 *   2. Giu hieu/NSX/dac tinh phan biet tu attrs + tenHangGoc; tru diem khi bi thieu hoac bi cat khoi mo ta ECUS.
 *   3. Nhan "moi 100" chu thuong va thongSo.tinhTrang, khong bao thieu tinhTrang.
 *   4. Chuong 87: bo qua engineCapacity/seatCount voi xe dien / AGV / khong cho ngoi; van doi voi xe xang cho nguoi.
 *
 * Khong mang, khong goi LLM that, khong dung ky tu phan tram tho.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildEcus, attrsToDeclaration } = require('../lib/describe-ecus.js');
const { validateDeclaration } = require('../lib/declaration-validator.js');

const PCT = String.fromCharCode(37);
const MOI_CHUAN = `Mới 100${PCT}`;
const MOI_THUONG = `mới 100${PCT}`;

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}: ${JSON.stringify(detail)}`);
  }
}

// 1. AGV CXS-35kg (#3145): khong co xuat xu -> KHONG chua "xuất xứ" / "Trung Quốc", giu hieu/NSX, khong doi dung tich/cho ngoi
{
  const agv = buildEcus('87091100', {
    tenHang: 'Xe tự hành AGV',
    tenHangGoc: `Xe tự hành AGV, dùng pin, dạng thùng, dùng trong nhà xưởng, không có cơ cấu nâng hàng, không có buồng lái và chỗ ngồi, tốc độ tối đa 2.4 km/h, model CXS-35kg, hiệu Chuangxinsheng, NSX 2024, ${MOI_THUONG}`,
    hieu: 'Chuangxinsheng',
    model: 'CXS-35kg',
    nsx: '2024',
    specs: 'dùng pin, tốc độ tối đa 2.4 km/h',
  });
  check('1a. AGV khong xuat xu: mo ta khong bia xuat xu / Trung Quoc',
    !/xuất xứ|trung quốc/i.test(agv.description), agv);
  check('1b. AGV giu nhan hieu Chuangxinsheng, model CXS-35kg va NSX 2024',
    agv.description.includes('nhãn hiệu Chuangxinsheng')
    && agv.description.includes('model CXS-35kg')
    && agv.description.includes('2024'), agv);
  check('1c. AGV thieu xuat xu duoc ghi nhan trong missing va khong cham 90 EXCELLENT',
    agv.missing.includes('xuatXu') && agv.score < 90 && agv.level !== 'EXCELLENT', agv);
  check('1d. AGV 87091100 dung pin khong buong lai -> khong doi engineCapacity hay seatCount, khong doi tinhTrang',
    !agv.missing.includes('chapterSpecific.engineCapacity')
    && !agv.missing.includes('chapterSpecific.seatCount')
    && !agv.missing.includes('tinhTrang'), agv);
}

// 2. Robot giao hang JUEDI3000 (#3145): khong xuat xu -> khong bia Trung Quoc, giu hieu Go Futher AI, khong doi dung tich/cho ngoi
{
  const juedi = buildEcus('87046029', {
    tenHang: 'Robot giao hàng tự hành',
    tenHangGoc: 'Robot giao hàng tự hành JUEDI3000, hiệu Go Futher AI, chạy điện',
    hieu: 'Go Futher AI',
    model: 'JUEDI3000',
    specs: 'chạy điện',
  });
  check('2a. JUEDI3000 khong bia xuat xu va giu hieu Go Futher AI',
    !/xuất xứ|trung quốc/i.test(juedi.description) && juedi.description.includes('nhãn hiệu Go Futher AI'), juedi);
  check('2b. JUEDI3000 87046029 chay dien tu hanh khong doi engineCapacity hay seatCount',
    !juedi.missing.includes('chapterSpecific.engineCapacity')
    && !juedi.missing.includes('chapterSpecific.seatCount')
    && juedi.missing.includes('xuatXu'), juedi);
}

// 3. Tui mang nhua da lop Grainpak (#3148 Muc 3): thongSo.tinhTrang = "moi 100 phan tram" chu thuong, khong bia xuat xu
{
  const grainpak = buildEcus('39232199', {
    tenHang: 'Túi màng nhựa đa lớp Grainpak',
    tenHangGoc: `Túi màng nhựa đa lớp Grainpak, 1300 x 750 mm, dày 0.08 mm, PE 70 / PA 20 / EVOH 10, dùng đóng gói bảo quản, ${MOI_THUONG}`,
    thongSo: { tinhTrang: MOI_THUONG },
    chatLieu: 'nhựa đa lớp PE/PA/EVOH',
  });
  check('3a. Grainpak khong xuat xu -> khong chua xuat xu Trung Quoc',
    !/xuất xứ|trung quốc/i.test(grainpak.description), grainpak);
  check('3b. Grainpak chu thuong thongSo.tinhTrang duoc chuan hoa thanh Moi 100 va KHONG bao thieu tinhTrang',
    grainpak.description.endsWith(MOI_CHUAN) && !grainpak.missing.includes('tinhTrang'), grainpak);

  const declLower = attrsToDeclaration({ tenHang: 'Túi màng nhựa đa lớp Grainpak', tinhTrang: MOI_THUONG });
  const valLower = validateDeclaration(declLower, '39232199', {});
  check('3c. validateDeclaration nhan dien tinhTrang "moi 100" khong bao WRONG_CONDITION hay CONDITION_DEFAULTED',
    declLower.tinhTrang === MOI_CHUAN
    && declLower.tinhTrangDefaulted === false
    && !valLower.missingRequired.includes('tinhTrang')
    && !valLower.warnings.some((w) => w.code === 'WRONG_CONDITION' || w.code === 'CONDITION_DEFAULTED'),
    { declLower, warnings: valLower.warnings });
}

// 4. Ca nguoc xuat xu tuong minh: co origin CN hoac KR thi van hien dung "xuat xu Trung Quoc" / "Han Quoc"
{
  const coCn = buildEcus('84137042', {
    tenHang: 'Máy bơm nước ly tâm trục ngang hoạt động bằng điện, đường kính cửa hút 100 mm',
    brand: 'Ebara',
    model: 'FSA-100',
    origin: 'CN',
    tinhTrang: 'Mới chưa qua sử dụng',
  });
  check('4a. Co origin=CN -> giu nguyen "xuất xứ Trung Quốc" va "Mới chưa qua sử dụng" (khong mat S6)',
    coCn.description.includes('xuất xứ Trung Quốc; Mới chưa qua sử dụng') && !coCn.missing.includes('xuatXu'), coCn);

  const coKr = buildEcus('85044090', {
    tenHang: 'Biến tần công nghiệp 3 pha 380V công suất 7.5kW',
    brand: 'LS',
    model: 'LSLV0075',
    origin: 'KR',
    tinhTrang: MOI_CHUAN,
  });
  check('4b. Co origin=KR -> hien "xuất xứ Hàn Quốc"',
    coKr.description.includes('xuất xứ Hàn Quốc') && !coKr.missing.includes('xuatXu'), coKr);
}

// 5. Tru diem khi thieu hieu/model/NSX hoac dac tinh phan biet ma da co trong dau vao
{
  const declMissingMeta = {
    tenHang: 'Xe tự hành AGV vận chuyển hàng trong nhà xưởng',
    xuatXu: { code: 'JP', nameVi: 'Nhật Bản' },
    tinhTrang: MOI_CHUAN,
    donViTinh: 'Cái',
    thongSoKyThuat: ['tốc độ 2.4 km/h'],
  };
  const valMissing = validateDeclaration(declMissingMeta, '87091100', {
    brand: 'Chuangxinsheng',
    model: 'CXS-35kg',
    nsx: '2024',
    distinguishingTraits: ['không có cơ cấu nâng hàng', 'dùng pin'],
  });
  const codes = valMissing.warnings.map((w) => w.code);
  check('5a. Tru du 4 ma MISSING_BRAND / MISSING_MODEL / MISSING_NSX / MISSING_DISTINGUISHING_TRAIT khi bo sot',
    codes.includes('MISSING_BRAND')
    && codes.includes('MISSING_MODEL')
    && codes.includes('MISSING_NSX')
    && codes.includes('MISSING_DISTINGUISHING_TRAIT')
    && valMissing.score <= 72,
    { score: valMissing.score, level: valMissing.level, codes });
}

// 6. Ca nguoc Chuong 87: o to dong co dot trong 870323 VAN doi engineCapacity va seatCount khi thieu
{
  const xeXang = buildEcus('87032350', {
    tenHang: 'Ô tô con chở người chạy xăng',
    brand: 'Toyota',
    model: 'Vios',
    origin: 'TH',
    tinhTrang: MOI_CHUAN,
  });
  check('6. Ca nguoc 87032350 chay xang cho nguoi van doi engineCapacity va seatCount',
    xeXang.missing.includes('chapterSpecific.engineCapacity')
    && xeXang.missing.includes('chapterSpecific.seatCount'), xeXang);
}

assert.equal(failed, 0, `Co ${failed} ca do`);
console.log(`test-3145-ecus-khong-bia-xuat-xu: ${passed} passed, ${failed} failed`);
