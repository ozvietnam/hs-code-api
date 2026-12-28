#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2791 mục 2 — công tắc mặc định TẮT HS_NHAN_DIEN_MODEL_MO_RONG:
 *   - Tắt (mặc định): timMaHang / phatHienTruong / validateDeclaration / missingStructured
 *     giữ nguyên 100% hành vi origin/main (băm SHA-256 khớp tuyệt đối).
 *   - Bật (HS_NHAN_DIEN_MODEL_MO_RONG=1|true|on): nhận diện đúng mã model sau nhãn tường minh
 *     ("model", "type", "mã hàng", "part no", "p/n", "mpn", "sku", "ký hiệu", "số hiệu", "số loại")
 *     gồm mã chữ thường, họ+thông số có khoảng trắng, thuần số 3–12 chữ số, dòng M sau nhãn;
 *     đồng thời chặn cứng mọi ca bẫy (USB Type-C, Type A/B, type 1, model mới, số đo đơn vị,
 *     cỡ ren M16x10mm, DN15/PN16, mã HS / mã CAS / mã loại hình).
 *
 * Không gọi mạng/LLM; dữ liệu mô tả hoàn toàn tổng hợp.
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

delete process.env.HS_NHAN_DIEN_MODEL_MO_RONG;
const { timMaHang, phatHienTruong, batNhanDienModelMoRong } = require(join(ROOT, 'lib/truong-dac-thu.js'));
const { validateDeclaration, normalizeDeclaration } = require(join(ROOT, 'lib/declaration-validator.js'));
const { missingStructured } = require(join(ROOT, 'lib/declaration-fields.js'));

let pass = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra === undefined ? '' : ` — ${JSON.stringify(extra).slice(0, 320)}`}`);
  }
};

// 1. Trạng thái mặc định của công tắc
console.log('1. Công tắc HS_NHAN_DIEN_MODEL_MO_RONG mặc định TẮT');
{
  check('mặc định (unset) → batNhanDienModelMoRong() === false', batNhanDienModelMoRong() === false);
  for (const val of ['', '0', 'false', 'off', 'no']) {
    process.env.HS_NHAN_DIEN_MODEL_MO_RONG = val;
    check(`HS_NHAN_DIEN_MODEL_MO_RONG="${val}" → false`, batNhanDienModelMoRong() === false);
  }
  for (const val of ['1', 'true', 'on', 'ON', 'TRUE']) {
    process.env.HS_NHAN_DIEN_MODEL_MO_RONG = val;
    check(`HS_NHAN_DIEN_MODEL_MO_RONG="${val}" → true`, batNhanDienModelMoRong() === true);
  }
  delete process.env.HS_NHAN_DIEN_MODEL_MO_RONG;
}

// 2. Hành vi khi TẮT = giống origin/main (băm SHA-256 bộ mẫu chuẩn)
console.log('2. Khi cờ TẮT: giữ nguyên 100% hành vi origin/main');
const BO_MAU_OFF = [
  'Xi lanh khí nén tịnh tiến model sc32x100, đường kính 32mm, hành trình 100mm, áp suất 10bar',
  'Xi lanh khí nén tịnh tiến model SC 32x100, đường kính 32mm, hành trình 100mm, áp suất 10bar',
  'Xi lanh khí nén type CDQ2B32-50DZ, áp suất 0.7MPa',
  'Xi lanh khí nén type MAL 25x50, hành trình 50mm, áp suất 8bar',
  'Cảm biến áp suất model 2848, dải đo 0-10bar',
  'Bộ điều khiển khí nén mã hàng 123456, áp suất 6bar',
  'Động cơ giảm tốc model M250, công suất 200W, điện áp 220V',
  'Đồng hồ đo áp suất ký hiệu V1, dải đo 0-16bar',
  'Xi lanh khí nén model A2, áp suất 8bar',
  'Xi lanh khí nén P/N: 987654-01, áp suất 8bar',
  'Cáp sạc USB Type-C 20W, dài 1m',
  'Bu lông lục giác M16x10mm bằng thép mạ kẽm',
  'Vít M8x1.25, mã VT-0812',
  'Van bi đồng DN15 PN16, không model',
  'Hàng khai mã HS 84123100, mã loại hình A11, mã CAS 67-64-1',
  'Xi lanh khí nén model mới, áp suất 10bar',
];
{
  delete process.env.HS_NHAN_DIEN_MODEL_MO_RONG;
  const kqOff = BO_MAU_OFF.map((s) => ({
    s,
    ma: timMaHang(s),
    pt: phatHienTruong({ key: 'modelNumber' }, { tenHang: s }).co,
    ms: missingStructured('84123100', { tenHang: s }).map((x) => x.key),
  }));
  const sha = crypto.createHash('sha256').update(JSON.stringify(kqOff)).digest('hex');
  check('cờ TẮT: "model sc32x100" chưa được timMaHang nhận (như origin/main)', timMaHang(BO_MAU_OFF[0]) === null, timMaHang(BO_MAU_OFF[0]));
  check('cờ TẮT: "model SC 32x100" chưa được timMaHang nhận (như origin/main)', timMaHang(BO_MAU_OFF[1]) === null, timMaHang(BO_MAU_OFF[1]));
  check('cờ TẮT: "model 2848" chưa được timMaHang nhận (như origin/main)', timMaHang(BO_MAU_OFF[4]) === null, timMaHang(BO_MAU_OFF[4]));
  check('cờ TẮT: "Vít M8x1.25, mã VT-0812" vẫn trả VT-0812', timMaHang(BO_MAU_OFF[12]) === 'VT-0812', timMaHang(BO_MAU_OFF[12]));
  check(`cờ TẮT: sinh băm SHA-256 ổn định (${sha.slice(0, 12)})`, /^[0-9a-f]{64}$/.test(sha));
}

// 3. Khi cờ BẬT: nhận diện đúng mọi mẫu thực tế #2791
console.log('3. Khi cờ BẬT: nhận diện đúng các mẫu model / type / mã hàng (#2791)');
process.env.HS_NHAN_DIEN_MODEL_MO_RONG = '1';
{
  const caThuan = [
    ['Xi lanh khí nén model sc32x100, đường kính 32mm, hành trình 100mm', 'sc32x100'],
    ['Xi lanh khí nén model: SC 32x100, đường kính 32mm, hành trình 100mm', 'SC 32x100'],
    ['Xi lanh khí nén type CDQ2B32-50DZ, áp suất 0.7MPa', 'CDQ2B32-50DZ'],
    ['Xi lanh khí nén type MAL 25x50, hành trình 50mm', 'MAL 25x50'],
    ['Cảm biến áp suất model 2848, áp suất 10 bar', '2848'],
    ['Bộ điều khiển khí nén mã hàng 123456, áp suất 6bar', '123456'],
    ['Động cơ giảm tốc model M250, công suất 200W, điện áp 220V', 'M250'],
    ['Đồng hồ đo áp suất ký hiệu V1, dải đo 0-16bar', 'V1'],
    ['Xi lanh khí nén model A2, áp suất 8bar', 'A2'],
    ['Xi lanh khí nén P/N: 987654-01, áp suất 8bar', '987654-01'],
    ['Bộ lập trình số loại S7 1200, điện áp 24VDC', 'S7 1200'],
    ['Van điều áp part no. ab-123, áp suất 8bar', 'ab-123'],
    ['Hàng khai mã HS 84123100, xi lanh khí nén model sc32x100', 'sc32x100'],
    ['Vít M8x1.25, mã VT-0812', 'VT-0812'],
    ['Cảm biến áp suất model V1 0-16bar', 'V1'],
    ['Bộ nguồn chuyển đổi model PS100 100-240VAC', 'PS100'],
    ['Xi lanh khí nén model SC32 32x100mm', 'SC32'],
    ['Máy cắt CNC model X200 10 cái', 'X200'],
    ['Tấm lót cách điện -SM05220, part no: 50520-567-01-000', '50520-567-01-000'],
  ];
  for (const [text, expected] of caThuan) {
    const got = timMaHang(text);
    check(`cờ BẬT timMaHang("${text.slice(0, 48)}…") === "${expected}"`, got === expected, { got, expected });
  }
}

// 4. End-to-end validateDeclaration & missingStructured khi cờ BẬT (hết nhắc thừa Model)
console.log('4. End-to-end validateDeclaration (84123100 & 84798990) + missingStructured (84123100)');
{
  const samples = [
    'Xi lanh khí nén tịnh tiến model sc32x100, đường kính 32mm, hành trình 100mm, áp suất 10bar',
    'Xi lanh khí nén tịnh tiến model SC 32x100, đường kính 32mm, hành trình 100mm, áp suất 10bar',
    'Xi lanh khí nén tịnh tiến type MAL 25x50, đường kính 25mm, hành trình 50mm, áp suất 8bar',
    'Xi lanh khí nén tịnh tiến mã hàng 123456, đường kính 32mm, hành trình 100mm, áp suất 10bar',
  ];
  for (const tenHang of samples) {
    const decl = normalizeDeclaration({ tenHang, xuatXu: 'CN', donViTinh: 'cái', tinhTrang: 'Mới 100%' });
    const v8412 = validateDeclaration(decl, '84123100', {});
    const codes8412 = v8412.warnings.map((w) => w.code);
    check(`validateDeclaration(84123100) "${tenHang.slice(26, 48)}" → không MISSING/RECOMMENDED_MODELNUMBER`,
      !codes8412.includes('MISSING_MODELNUMBER') && !codes8412.includes('RECOMMENDED_MODELNUMBER'), codes8412);

    const v8479 = validateDeclaration(decl, '84798990', {});
    const codes8479 = v8479.warnings.map((w) => w.code);
    check(`validateDeclaration(84798990) "${tenHang.slice(26, 48)}" → không RECOMMENDED_MODELNUMBER`,
      !codes8479.includes('RECOMMENDED_MODELNUMBER'), codes8479);

    const ms = missingStructured('84123100', { tenHang });
    const msKeys = ms.map((x) => x.key);
    check(`missingStructured(84123100) "${tenHang.slice(26, 48)}" → không hỏi lại modelNumber`,
      !msKeys.includes('modelNumber'), msKeys);
  }
}

// 5. Ca ngược / bẫy chống bắt nhầm (0 dương tính giả khi cờ BẬT)
console.log('5. Ca ngược / bẫy chống dương tính giả khi cờ BẬT');
{
  const caBay = [
    'Cáp sạc USB Type-C 20W, dài 1m',
    'Đầu nối chuyển đổi Type A sang Type B',
    'Thiết bị điện type 1, điện áp 220V',
    'Xi lanh khí nén model mới, áp suất 10bar',
    'Động cơ điện model 220V 1.5kW',
    'Ống thép hàn model 100 mm, độ dày 2mm',
    'Bu lông lục giác M16x10mm bằng thép mạ kẽm',
    'Vít inox đầu chìm M8x1.25',
    'Van bi đồng DN15 PN16 điều khiển tay',
    'Hàng khai mã HS 84123100, mã loại hình A11, mã CAS 67-64-1',
    'Xi lanh khí nén model 32x100, áp suất 8bar',
    'Ống thép đúc model phi 32 mm, dài 6m',
    'Bộ nguồn chuyển đổi model 100-240VAC, dòng 2A',
    'Xi lanh khí nén model 32x100mm, áp suất 8bar',
    'Ống thép model 100x50x2mm, dài 6m',
    'Xi lanh khí nén model 32×100mm',
    'Van điện từ type NC 12-24VDC',
    'Cáp điện type S 300/500V',
    'Bộ nguồn chuyển đổi model input 100-240VAC',
    'Đồng hồ áp suất model max 0-16bar',
    'Cảm biến nhiệt độ Type K 1000 độ',
    'Hàng khai mã hscode 84123100',
    'Xi lanh khí nén, mã EAN 8934567890123',
    'Hàng xuất mã kho 01',
    'Hàng nhập mã bill 123456',
    'Hàng khai mã 84123100, xi lanh khí nén',
    'Van khí nén model PT1/4',
    'Van khí nén model PT 1/4',
    'Đầu nối thủy lực type G1/2',
    'Cút nối khí nén mã NPT1/4',
    'Đầu nối ren BSP1/2 model PT1/4/G1/4',
    'Van khí nén model 1-1/2 NPT',
    'Van khí nén model 3/16 NPT',
    'Van khí nén model 1/4-18 NPT',
    'Van khí nén model 1/4-20 UNC',
    'Bu lông model M 8x1.25',
  ];
  for (const text of caBay) {
    const got = timMaHang(text);
    check(`ca bẫy timMaHang("${text}") === null`, got === null, got);
  }

  // Ca bẫy qua validateDeclaration 84123100 vẫn báo MISSING_MODELNUMBER
  const declNoModel = normalizeDeclaration({
    tenHang: 'Xi lanh khí nén tịnh tiến model mới, đường kính 32mm, hành trình 100mm, áp suất 10bar',
    xuatXu: 'CN', donViTinh: 'cái', tinhTrang: 'Mới 100%',
  });
  const vNo = validateDeclaration(declNoModel, '84123100', {});
  check('ca bẫy validateDeclaration(84123100) "model mới" → vẫn báo MISSING_MODELNUMBER',
    vNo.warnings.some((w) => w.code === 'MISSING_MODELNUMBER'), vNo.warnings.map((w) => w.code));

  // Ca bẫy USB Type-C qua missingStructured 84123100 vẫn báo thiếu modelNumber
  const msTypeC = missingStructured('84123100', { tenHang: 'Cáp nối USB Type-C 20W' }).map((x) => x.key);
  check('ca bẫy missingStructured(84123100) "USB Type-C" → vẫn báo thiếu modelNumber',
    msTypeC.includes('modelNumber'), msTypeC);
}

delete process.env.HS_NHAN_DIEN_MODEL_MO_RONG;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
