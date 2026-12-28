#!/usr/bin/env node
// Test OZV-1718 (con của OZV-1707): 6 dòng "Không hoạt động bằng điện" của nhóm 8479
// (84791020, 84792020, 84794020, 84798120, 84798220, 84798970) gỡ power + voltage khỏi
// required ở tầng hs-declaration-overrides.json, thêm modelNumber + dimensions vào recommended.
// Ca ngược: các dòng "Hoạt động bằng điện" cùng phân nhóm (8479xx10, 84798969) và khuôn nhóm
// 4 số 8479 vẫn giữ required [machineFunction, power, voltage].
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { declarationFields, missingStructured } = require('../lib/declaration-fields.js');
const { getDeclarationFieldSpec } = require('../lib/compliance-data.js');

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`);
  }
}

const NON_ELECTRIC_8479 = [
  '84791020',
  '84792020',
  '84794020',
  '84798120',
  '84798220',
  '84798970',
];

const ELECTRIC_SIBLINGS_8479 = [
  '84791010',
  '84792010',
  '84794010',
  '84798110',
  '84798210',
  '84798969',
];

// 1. Ca mục tiêu trong thẻ: hộp găng tay thao tác cách ly cơ khí (84798970) không bị đòi power / voltage.
{
  const missing = missingStructured('84798970', {
    description: 'Hộp găng tay thao tác cách ly cơ khí bằng inox',
  });
  const keys = missing.map((f) => f.key);
  check(
    '84798970 hộp găng tay cơ khí: missingStructured không đòi power và voltage',
    !keys.includes('power') && !keys.includes('voltage'),
    JSON.stringify(keys)
  );
  check(
    '84798970 hộp găng tay cơ khí: chỉ còn đòi machineFunction khi chưa nêu chức năng',
    keys.length === 1 && keys[0] === 'machineFunction',
    JSON.stringify(keys)
  );
}

// 2. Cả 6 mã "Không hoạt động bằng điện" của nhóm 8479: gỡ power/voltage khỏi required, có modelNumber/dimensions ở recommended.
for (const hs of NON_ELECTRIC_8479) {
  const spec = getDeclarationFieldSpec(hs);
  const reqKeys = (spec?.required || []).map((f) => f.key);
  const recKeys = (spec?.recommended || []).map((f) => f.key);
  check(
    `${hs}: source='hs', heading='8479', required chỉ còn machineFunction (không có power, voltage)`,
    spec?.source === 'hs' &&
      spec?.heading === '8479' &&
      reqKeys.includes('machineFunction') &&
      !reqKeys.includes('power') &&
      !reqKeys.includes('voltage'),
    JSON.stringify({ source: spec?.source, reqKeys })
  );
  check(
    `${hs}: recommended có modelNumber và dimensions`,
    recKeys.includes('modelNumber') && recKeys.includes('dimensions'),
    JSON.stringify(recKeys)
  );

  const missingWhenFuncPresent = missingStructured(hs, {
    tenHang: 'Thiết bị cơ khí có chức năng gia công bề mặt',
  });
  check(
    `${hs}: khi đã có chức năng máy thì missingStructured rỗng (0 câu chặn)`,
    missingWhenFuncPresent.length === 0,
    JSON.stringify(missingWhenFuncPresent.map((f) => f.key))
  );

  const df = declarationFields(hs);
  const dfReq = (df?.fields || []).filter((f) => f.required).map((f) => f.key);
  check(
    `${hs}: declarationFields đồng nhất không đòi power/voltage bắt buộc`,
    df?.source === 'hs' && !dfReq.includes('power') && !dfReq.includes('voltage'),
    JSON.stringify(dfReq)
  );
}

// 3. Ca ngược: các dòng "Hoạt động bằng điện" cùng phân nhóm vẫn đòi đủ machineFunction, power, voltage.
for (const hs of ELECTRIC_SIBLINGS_8479) {
  const spec = getDeclarationFieldSpec(hs);
  const reqKeys = (spec?.required || []).map((f) => f.key);
  check(
    `ca ngược ${hs} (hoạt động bằng điện): vẫn đòi đủ machineFunction, power, voltage`,
    spec?.source === 'heading' &&
      ['machineFunction', 'power', 'voltage'].every((k) => reqKeys.includes(k)),
    JSON.stringify({ source: spec?.source, reqKeys })
  );
  const missing = missingStructured(hs, {
    description: 'Máy công nghiệp hoạt động bằng điện',
  });
  const mKeys = missing.map((f) => f.key);
  check(
    `ca ngược ${hs}: missingStructured vẫn đòi power và voltage khi thiếu thông số điện`,
    mKeys.includes('power') && mKeys.includes('voltage'),
    JSON.stringify(mKeys)
  );
}

// 4. Ca ngược: nhóm 4 số 8479 giữ nguyên tầng heading. 84799090 là dòng "Bộ phận" nên khai theo khuôn bộ phận (#3233).
{
  const df4 = declarationFields('8479');
  const req4 = (df4?.fields || []).filter((f) => f.required).map((f) => f.key);
  check(
    'ca ngược nhóm 4 số 8479: giữ nguyên required [machineFunction, power, voltage]',
    df4?.source === 'heading' &&
      ['machineFunction', 'power', 'voltage'].every((k) => req4.includes(k)),
    JSON.stringify({ source: df4?.source, req4 })
  );

  const spec9090 = getDeclarationFieldSpec('84799090');
  const req9090 = (spec9090?.required || []).map((f) => f.key);
  check(
    '84799090 (dòng "Bộ phận" của 8479): source=heading, khuôn bộ phận, không đòi công suất và điện áp',
    spec9090?.source === 'heading' && req9090.join() === 'application,material,dimensions,modelNumber',
    JSON.stringify({ source: spec9090?.source, req9090 })
  );
}

// 5. #141: đủ 12 nhóm 4 số bổ sung từ nhu cầu hàng thật (ngoài PRIORITY_CHAPTERS).
{
  const { TEMPLATES, resolveTemplateId } = require('../lib/declaration-field-templates.js');
  const { lexiconFor } = require('../lib/heading-lexicon.js');
  const { sheetFieldDefs } = require('../lib/declaration-sheet.js');
  const { signalsFromSheet } = require('../lib/demand-signals.js');
  const headingFields = require('../data/heading-declaration-fields.json');
  const chapterCatalog = require('../data/chapter-declaration-fields.json');
  const synZh = require('../data/attribute-synonyms-zh.json');

  const NHOM_141 = [
    ['3606', '36061000'],
    ['4205', '42050010'],
    ['5608', '56081100'],
    ['6506', '65061010'],
    ['6905', '69051000'],
    ['7610', '76101010'],
    ['8301', '83011000'],
    ['8708', '87081010'],
    ['9102', '91021100'],
    ['9209', '92093000'],
    ['9503', '95030010'],
    ['9602', '96020010'],
  ];
  const ELECTRIC_KEYS = ['voltage', 'power', 'powerSource'];
  const catalogFields = chapterCatalog.fields || {};
  const zhKeys = synZh.keys || {};

  check(
    '#141 heading-declaration-fields.json: chapterFallback=0 và mappedTemplates=headings (>= 351)',
    headingFields.stats?.chapterFallback === 0 &&
      headingFields.stats?.mappedTemplates === headingFields.stats?.headings &&
      headingFields.stats?.headings >= 351,
    JSON.stringify(headingFields.stats)
  );

  for (const [h, sample8] of NHOM_141) {
    const tplId = resolveTemplateId(h);
    const tpl = tplId ? TEMPLATES[tplId] : null;
    check(
      `#141 nhóm ${h}: resolveTemplateId trả template hợp lệ trong TEMPLATES`,
      Boolean(tplId && tpl && Array.isArray(tpl.required) && tpl.noteVi),
      JSON.stringify({ h, tplId })
    );

    const spec = getDeclarationFieldSpec(sample8);
    const reqKeys = (spec?.required || []).map((f) => f.key);
    const recKeys = (spec?.recommended || []).map((f) => f.key);
    const overlap = reqKeys.filter((k) => recKeys.includes(k));
    check(
      `#141 nhóm ${h} (${sample8}): source='heading', heading='${h}', required >= 2, required ∩ recommended = rỗng`,
      spec?.source === 'heading' &&
        spec?.heading === h &&
        reqKeys.length >= 2 &&
        overlap.length === 0 &&
        new Set(reqKeys).size === reqKeys.length &&
        new Set(recKeys).size === recKeys.length,
      JSON.stringify({ source: spec?.source, heading: spec?.heading, reqKeys, recKeys, overlap })
    );

    const allKeys = [...reqKeys, ...recKeys];
    const missingCatalog = allKeys.filter((k) => !catalogFields[k]);
    const missingZh = allKeys.filter((k) => !zhKeys[k]);
    check(
      `#141 nhóm ${h}: mọi khóa required và recommended có đủ trong chapter-declaration-fields và attribute-synonyms-zh`,
      missingCatalog.length === 0 && missingZh.length === 0,
      JSON.stringify({ missingCatalog, missingZh })
    );

    const reqElectric = reqKeys.filter((k) => ELECTRIC_KEYS.includes(k));
    check(
      `#141 nhóm ${h}: required không đòi voltage/power/powerSource`,
      reqElectric.length === 0,
      JSON.stringify(reqElectric)
    );

    const lex = lexiconFor(sample8);
    check(
      `#141 nhóm ${h} (${sample8}): lexiconFor trả source='heading'`,
      lex?.source === 'heading',
      JSON.stringify({ source: lex?.source })
    );

    const { heading: sheetHeading } = sheetFieldDefs(sample8);
    const sigs = signalsFromSheet({
      sheet: { hsCode: sample8, heading: sheetHeading, fields: [], missing: [], trademark: {} },
      mapped: { hsListings: [], policyLines: [] },
      specsZh: [],
    });
    check(
      `#141 nhóm ${h} (${sample8}): sheetFieldDefs có heading và signalsFromSheet không phát NO_HEADING_TEMPLATE`,
      sheetHeading?.code === h && !sigs.some((s) => s.t === 'NO_HEADING_TEMPLATE'),
      JSON.stringify({ sheetHeading, noTpl: sigs.filter((s) => s.t === 'NO_HEADING_TEMPLATE') })
    );
  }

  // Ca cơ khí cụ thể (#725 / OZV-1718): không bị đòi voltage/power/powerSource ở required.
  const CA_CO_KHI = [
    ['83011000', 'Khóa móc cơ bằng đồng thau'],
    ['91022100', 'Đồng hồ đeo tay cơ tự động vỏ thép không gỉ'],
    ['95030099', 'Đồ chơi xếp hình bằng nhựa ABS cho trẻ em'],
    ['87081010', 'Cản trước xe máy kéo bằng thép'],
  ];
  for (const [hs, moTa] of CA_CO_KHI) {
    const spec = getDeclarationFieldSpec(hs);
    const reqKeys = (spec?.required || []).map((f) => f.key);
    const recKeys = (spec?.recommended || []).map((f) => f.key);
    const overlap = reqKeys.filter((k) => recKeys.includes(k));
    const missingKeys = missingStructured(hs, { description: moTa }).map((f) => f.key);
    check(
      `#141 ca cơ khí ${hs}: required và missingStructured không đòi voltage/power/powerSource, không trùng required/recommended`,
      !ELECTRIC_KEYS.some((k) => reqKeys.includes(k)) &&
        !ELECTRIC_KEYS.some((k) => missingKeys.includes(k)) &&
        overlap.length === 0,
      JSON.stringify({ reqKeys, recKeys, missingKeys })
    );
  }

  // Ca ngược: nhóm ngoài PRIORITY_CHAPTERS và ngoài HEADING_MAP vẫn không có template nhóm.
  const { heading: noHead } = sheetFieldDefs('18010010');
  const sigNoHead = signalsFromSheet({
    sheet: { hsCode: '18010010', heading: noHead, fields: [], missing: [], trademark: {} },
    mapped: { hsListings: [], policyLines: [] },
    specsZh: [],
  });
  check(
    '#141 ca ngược 1801 (ngoài PRIORITY_CHAPTERS và HEADING_MAP): không có template và vẫn phát NO_HEADING_TEMPLATE',
    resolveTemplateId('1801') === null &&
      noHead === null &&
      sigNoHead.some((s) => s.t === 'NO_HEADING_TEMPLATE' && s.k === '1801'),
    JSON.stringify({ tpl: resolveTemplateId('1801'), noHead })
  );

  // 5b. Đo thật validateDeclaration trên 4 ca nghiệp vụ (khóa lỗi kiểm toán r2: 8708, 8301, 6506, 9602 + 9102/9209).
  const { validateDeclaration, normalizeDeclaration, TINH_TRANG_ALLOWED } = require('../lib/declaration-validator.js');

  // Ca 1: 87083021 má phanh đĩa có mã phụ tùng, không có dimensions -> passesCustomsAudit=true, không MISSING_DIMENSIONS, không partNumber trùng modelNumber.
  const spec8708 = getDeclarationFieldSpec('87083021');
  const req8708 = (spec8708?.required || []).map((f) => f.key);
  const rec8708 = (spec8708?.recommended || []).map((f) => f.key);
  const v8708 = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Má phanh đĩa xe ô tô con',
      thanhPhanCauTao: 'Thép hợp kim và vật liệu ma sát gốm',
      congDung: 'Lắp cho phanh đĩa xe ô tô con',
      model: 'D1210',
      xuatXu: 'CN',
      donViTinh: 'bộ',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '87083021'
  );
  check(
    '#141 validateDeclaration 87083021 (má phanh đĩa không dimensions): passesCustomsAudit=true, không MISSING_DIMENSIONS, không partNumber/brand',
    v8708.passesCustomsAudit === true &&
      !v8708.missingRequired.includes('chapterSpecific.dimensions') &&
      !v8708.diemTru.some((x) => x.ma === 'MISSING_DIMENSIONS' || x.ma === 'RECOMMENDED_PARTNUMBER') &&
      !req8708.includes('partNumber') &&
      !rec8708.includes('partNumber') &&
      !rec8708.includes('brand'),
    JSON.stringify({ pass: v8708.passesCustomsAudit, score: v8708.score, missReq: v8708.missingRequired, diemTru: v8708.diemTru })
  );

  // Ca 1b (phản chứng trừ điểm kép 8708): khi thiếu modelNumber chỉ trừ -8 ở MISSING_MODELNUMBER, không bị trừ kép RECOMMENDED_PARTNUMBER.
  const v8708NoModel = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Má phanh đĩa xe ô tô con',
      thanhPhanCauTao: 'Thép hợp kim và gốm',
      congDung: 'Lắp cho phanh đĩa xe ô tô con',
      xuatXu: 'CN',
      donViTinh: 'bộ',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '87083021'
  );
  check(
    '#141 validateDeclaration 87083021 thiếu modelNumber: chỉ trừ MISSING_MODELNUMBER (-8), không trừ kép RECOMMENDED_PARTNUMBER',
    v8708NoModel.diemTru.some((x) => x.ma === 'MISSING_MODELNUMBER' && x.diem === 8) &&
      !v8708NoModel.diemTru.some((x) => x.ma === 'RECOMMENDED_PARTNUMBER'),
    JSON.stringify(v8708NoModel.diemTru)
  );

  // Ca 2: 83011000 khóa móc cơ & 83017000 phôi chìa rời không có modelNumber -> passesCustomsAudit=true; 83014020 giữ override không giao recommended.
  for (const [hs, ten, mat, use] of [
    ['83011000', 'Khóa móc cơ đồng thau', 'Đồng thau và thép tôi', 'Dùng khóa cửa cổng gia đình'],
    ['83017000', 'Phôi chìa khóa rời đồng thau', 'Đồng thau', 'Dùng cắt chìa cho ổ khóa cửa'],
  ]) {
    const v83 = validateDeclaration(
      normalizeDeclaration({
        tenHang: ten,
        thanhPhanCauTao: mat,
        congDung: use,
        xuatXu: 'CN',
        donViTinh: 'cái',
        tinhTrang: TINH_TRANG_ALLOWED[0],
      }),
      hs
    );
    check(
      `#141 validateDeclaration ${hs} không modelNumber: passesCustomsAudit=true, missingRequired rỗng`,
      v83.passesCustomsAudit === true && v83.missingRequired.length === 0,
      JSON.stringify({ pass: v83.passesCustomsAudit, score: v83.score, missReq: v83.missingRequired })
    );
  }
  const spec83014020 = getDeclarationFieldSpec('83014020');
  const req83014020 = (spec83014020?.required || []).map((f) => f.key);
  const rec83014020 = (spec83014020?.recommended || []).map((f) => f.key);
  check(
    '#141 override 83014020 (khóa cửa thông minh): giữ modelNumber, dimensions, voltage ở required và không giao recommended',
    spec83014020?.source === 'hs' &&
      ['material', 'application', 'modelNumber', 'dimensions', 'voltage'].every((k) => req83014020.includes(k)) &&
      req83014020.filter((k) => rec83014020.includes(k)).length === 0,
    JSON.stringify({ source: spec83014020?.source, req83014020, rec83014020 })
  );

  // Ca 3: 65069100 mũ bơi silicon không có modelNumber -> passesCustomsAudit=true.
  const v6506 = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Mũ bơi cao su silicon',
      thanhPhanCauTao: 'Cao su silicon',
      congDung: 'Dùng đội đầu khi bơi lội',
      xuatXu: 'CN',
      donViTinh: 'cái',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '65069100'
  );
  check(
    '#141 validateDeclaration 65069100 (mũ bơi silicon không modelNumber): passesCustomsAudit=true, không MISSING_MODELNUMBER',
    v6506.passesCustomsAudit === true &&
      !v6506.missingRequired.includes('chapterSpecific.modelNumber') &&
      v6506.missingRequired.length === 0,
    JSON.stringify({ pass: v6506.passesCustomsAudit, score: v6506.score, missReq: v6506.missingRequired })
  );

  // Ca 4: 96020010 vỏ viên nang gelatin rỗng -> passesCustomsAudit=true, không bị MISSING_FORM.
  const v9602 = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Vỏ viên nang gelatin rỗng cỡ 0',
      thanhPhanCauTao: 'Gelatin dược phẩm',
      congDung: 'Dùng đóng vỏ viên nang dược phẩm',
      xuatXu: 'CN',
      donViTinh: 'kg',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '96020010'
  );
  check(
    '#141 validateDeclaration 96020010 (vỏ viên nang gelatin rỗng): passesCustomsAudit=true, không MISSING_FORM',
    v9602.passesCustomsAudit === true &&
      !v9602.missingRequired.includes('chapterSpecific.form') &&
      !v9602.diemTru.some((x) => x.ma === 'MISSING_FORM'),
    JSON.stringify({ pass: v9602.passesCustomsAudit, score: v9602.score, missReq: v9602.missingRequired, diemTru: v9602.diemTru })
  );

  // Ca 5: 9102 và 9209 bỏ brand thừa khỏi recommended; đồng hồ cơ 91022100 đạt passesCustomsAudit=true.
  const rec9102 = (getDeclarationFieldSpec('91022100')?.recommended || []).map((f) => f.key);
  const rec9209 = (getDeclarationFieldSpec('92093000')?.recommended || []).map((f) => f.key);
  const v9102 = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Đồng hồ đeo tay cơ tự động vỏ thép không gỉ',
      thanhPhanCauTao: 'Thép không gỉ 316L',
      model: 'SNK809',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '91022100'
  );
  check(
    '#141 9102 và 9209: bỏ brand thừa khỏi recommended; đồng hồ cơ 91022100 passesCustomsAudit=true',
    !rec9102.includes('brand') &&
      !rec9209.includes('brand') &&
      v9102.passesCustomsAudit === true &&
      v9102.missingRequired.length === 0,
    JSON.stringify({ rec9102, rec9209, pass: v9102.passesCustomsAudit, score: v9102.score })
  );
}

// 6. #2956 M1: missingStructured không đòi dimensions khi đã có attrs.kichThuoc / thongSo.kichThuoc / dimensions hợp lệ; vẫn đòi khi thiếu hoặc "chưa rõ".
{
  const msKichThuoc = missingStructured('39232910', { tenHang: 'Túi đa lớp', kichThuoc: '1300 x 750 mm' });
  const msThongSo = missingStructured('39232910', { tenHang: 'Túi đa lớp', thongSo: { dimensions: '', kichThuoc: '1300 x 750 mm' } });
  const msDims = missingStructured('39232910', { tenHang: 'Túi đa lớp', dimensions: '1300 x 750 mm' });
  const msThieu = missingStructured('39232910', { tenHang: 'Túi đa lớp' });
  const msChuaRo = missingStructured('39232910', { tenHang: 'Túi đa lớp', kichThuoc: 'chưa rõ', dimensions: '' });

  check(
    '#2956 M1 missingStructured: có attrs.kichThuoc / thongSo.kichThuoc / dimensions hợp lệ ⇒ không đòi dimensions',
    !msKichThuoc.some((m) => m.key === 'dimensions') &&
      !msThongSo.some((m) => m.key === 'dimensions') &&
      !msDims.some((m) => m.key === 'dimensions'),
    JSON.stringify({ msKichThuoc: msKichThuoc.map((m) => m.key), msThongSo: msThongSo.map((m) => m.key), msDims: msDims.map((m) => m.key) })
  );

  check(
    '#2956 M1 missingStructured ca ngược: thiếu kích thước hoặc "chưa rõ" ⇒ vẫn đòi dimensions bình thường',
    msThieu.some((m) => m.key === 'dimensions') && msChuaRo.some((m) => m.key === 'dimensions'),
    JSON.stringify({ msThieu: msThieu.map((m) => m.key), msChuaRo: msChuaRo.map((m) => m.key) })
  );
}

// #3233 S7: dòng nằm dưới nút "Bộ phận" của nhóm máy khai theo khuôn bộ phận, không đòi công suất, SIM, môi chất lạnh như cả cái máy.
{
  const { duongDanNguyenVan } = require('../lib/hs-breadcrumb.js');
  const { traChinh } = require('../lib/bieu-thue-2026.js');
  const khoa = (hs) => getDeclarationFieldSpec(hs).required.map((f) => f.key).join();
  for (const [hs, ten] of [['85159029', 'Bép hàn MIG bằng đồng'], ['85177929', 'Khung điện thoại bằng nhôm'], ['84159019', 'Khay hứng nước của máy điều hòa bằng nhựa'], ['94059190', 'Chao đèn bằng thủy tinh'], ['85389019', 'Vỏ tủ điện bằng thép'],
    ['84349000', 'Bộ phận máy vắt sữa, nút nằm ngay ở dòng lá'], ['84529011', 'Chân máy khâu'], ['84559000', 'Bộ phận khác của máy cán kim loại'], ['84799000', 'mã 6 số 847990 đệm đuôi 00']]) {
    check(`#3233 bộ phận ${hs} (${ten}): khuôn bộ phận`, khoa(hs) === 'application,material,dimensions,modelNumber', khoa(hs));
  }
  check('#3233 bo mạch đã lắp ráp (85177932, 85299055, 85049020, 85229020): không đòi vật liệu', ['85177932', '85299055', '85049020', '85229020', '85229030'].every((hs) => khoa(hs) === 'application,modelNumber'), khoa('85299055'));
  check('#3233 CA NGƯỢC: cả cái máy giữ khuôn cũ', khoa('85151100') === 'machineFunction,power,voltage' && /hasSim/.test(khoa('85171300')) && /coolingCapacity/.test(khoa('84151020')), khoa('85171300'));
  check('#3233 CA NGƯỢC: "Bộ phận trao đổi nhiệt" (84195091) là thiết bị, "bộ phận nhân tạo của cơ thể" (90213100) là hàng y tế', /machineFunction/.test(khoa('84195091')) && /bodyContact/.test(khoa('90213100')), khoa('84195091'));
  const CUA_CA_MAY = ['power', 'voltage', 'hasSim', 'refrigerant', 'flowRate', 'machineFunction', 'screenSize'];
  const sai = Object.keys(require('../data/tax.json')).filter((hs) => /^(?:84|85|90|9405)/.test(hs) && !['84314300'].includes(hs)
    && [...(duongDanNguyenVan(hs)?.en || []), traChinh(hs)?.moTaEn || ''].some((x) => /^[\s-]*(?:Other )?Parts\b/i.test(x)) && getDeclarationFieldSpec(hs).required.some((f) => CUA_CA_MAY.includes(f.key)));
  check('#3233 quét cả biểu: không dòng "Bộ phận" nào của máy, đèn còn đòi thông số của cả cái máy', sai.length === 0, sai.slice(0, 8).join());
}

// 7. #3359: fieldPresent đọc khoá tiếng Việt / không dấu / snake_case / camelCase ở 3 tầng (attrs, thongSo, attributes)
//    + khuôn riêng electricFan cho quạt điện 8414.51, 8414.59 và chụp hút có quạt 8414.60 (không hỏi áp suất bar/PN như máy nén).
{
  const { TEMPLATES, resolveSubheadingTemplateId } = require('../lib/declaration-field-templates.js');
  const chapterCatalog = require('../data/chapter-declaration-fields.json');
  const synZh = require('../data/attribute-synonyms-zh.json');
  const tax = require('../data/tax.json');

  // 7a. 4 ca chính từ đề bài #3359:
  const ca1 = missingStructured('96170010', {
    tenHang: 'Bình giữ nhiệt inox',
    chatLieu: 'thép không gỉ 304',
    congDung: 'đựng nước uống, giữ nóng và giữ lạnh khi đi đường',
  }).map((f) => f.key);
  check(
    '#3359 Ca 1: 96170010 + congDung không có "dùng cho" ⇒ hết đòi application, chỉ còn [dimensions]',
    JSON.stringify(ca1) === JSON.stringify(['dimensions']),
    JSON.stringify(ca1)
  );

  const ca2 = missingStructured('96170010', {
    tenHang: 'Bình giữ nhiệt inox',
    chatLieu: 'thép không gỉ 304',
    congDung: 'dùng cho đựng nước uống',
  }).map((f) => f.key);
  check(
    '#3359 Ca 2: 96170010 + congDung "dùng cho đựng nước uống" ⇒ chỉ còn [dimensions]',
    JSON.stringify(ca2) === JSON.stringify(['dimensions']),
    JSON.stringify(ca2)
  );

  const ca3Top = missingStructured('84145110', { 'Công suất': '25W', 'Điện áp': '220V' }).map((f) => f.key);
  const ca3ThongSo = missingStructured('84145110', { thongSo: { 'Công suất': '25W', 'Điện áp': '220V' } }).map((f) => f.key);
  const ca3Attrs = missingStructured('84145110', { attributes: { 'Công suất (W)': '25W', 'Điện áp (V)': '220V' } }).map((f) => f.key);
  const ca3Arr = missingStructured('84145110', {
    attributes: [
      { key: 'cong_suat', value: '25W' },
      { key: 'dien-ap', valueVi: '220V' },
      { key: 'Công dụng', valueVi: 'quạt bàn' },
    ],
  }).map((f) => f.key);
  check(
    '#3359 Ca 3: 84145110 + {"Công suất":"25W","Điện áp":"220V"} ở attrs/thongSo/attributes ⇒ 0 trường thiếu [] (hết đòi power/voltage/flowRate/pressureRating)',
    ca3Top.length === 0 &&
      ca3ThongSo.length === 0 &&
      ca3Attrs.length === 0 &&
      ca3Arr.length === 0,
    JSON.stringify({ ca3Top, ca3ThongSo, ca3Attrs, ca3Arr })
  );

  const ca4 = missingStructured('84145110', {
    specs: 'Công suất: 25W; Điện áp: 220V',
    congDung: 'quạt điện để bàn',
  }).map((f) => f.key);
  check(
    '#3359 Ca 4: 84145110 + { specs: "Công suất: 25W; Điện áp: 220V", congDung: "quạt điện để bàn" } ⇒ missingStructured rỗng []',
    ca4.length === 0,
    JSON.stringify(ca4)
  );

  // 7b. Phủ rộng khoá tiếng Việt / không dấu / snake_case / camelCase qua 3 tầng cho nhiều nhóm hàng:
  const caMayNenVn = missingStructured('84148041', {
    thongSo: { cong_suat: '7.5 kW', 'Điện áp': '380V', 'Lưu lượng khí': '1.2 m3/min', 'Áp suất làm việc': '8 bar' },
  }).map((f) => f.key);
  check(
    '#3359 máy nén 84148041 đủ 4 thông số khoá tiếng Việt/snake_case trong thongSo ⇒ 0 trường thiếu',
    caMayNenVn.length === 0,
    JSON.stringify(caMayNenVn)
  );

  const caDongCoVn = missingStructured('85015110', {
    attributes: { congSuat: '1.5kW', dien_ap: '380V', 'Tốc độ quay': '1450 rpm', 'Số pha': '3 pha' },
  }).map((f) => f.key);
  check(
    '#3359 động cơ 85015110 đủ thông số khoá tiếng Việt/camelCase trong attributes ⇒ 0 trường thiếu',
    caDongCoVn.length === 0,
    JSON.stringify(caDongCoVn)
  );

  const caTuLanhVn = missingStructured('84151020', {
    thongSo: { 'Công suất lạnh': '12000 BTU', dienAp: '220V', 'Môi chất lạnh': 'R32' },
  }).map((f) => f.key);
  check(
    '#3359 điều hoà 84151020 đủ thông số khoá tiếng Việt trong thongSo ⇒ 0 trường thiếu',
    caTuLanhVn.length === 0,
    JSON.stringify(caTuLanhVn)
  );

  const caAptomatVn = missingStructured('85362011', {
    thongSo: { dien_ap: '400V', 'Dòng định mức': '63A', 'Số cực': '3P' },
  }).map((f) => f.key);
  check(
    '#3359 thiết bị đóng cắt 85362011 đủ thông số khoá tiếng Việt ⇒ 0 trường thiếu',
    caAptomatVn.length === 0,
    JSON.stringify(caAptomatVn)
  );

  const caBinhThuyTinhVn = missingStructured('70109010', {
    'Loại kính': 'thủy tinh borosilicate',
    thongSo: { 'Dung tích': '500ml' },
    attributes: { 'Mục đích sử dụng': 'đựng nước ép' },
  }).map((f) => f.key);
  check(
    '#3359 chai thủy tinh 70109010 trộn 3 tầng attrs/thongSo/attributes ⇒ 0 trường thiếu',
    caBinhThuyTinhVn.length === 0,
    JSON.stringify(caBinhThuyTinhVn)
  );

  // 7c. Ca ngược: giá trị rỗng / "-" / "n/a" / "không rõ" / "chưa rõ" / null / object vẫn tính là thiếu!
  const caRong9617 = missingStructured('96170010', {
    chatLieu: 'không rõ',
    congDung: 'chưa rõ',
    thongSo: { 'Kích thước': '-' },
    attributes: { 'Công dụng': 'n/a', 'Chất liệu': '' },
  }).map((f) => f.key);
  check(
    '#3359 CA NGƯỢC 96170010: giá trị rỗng / "-" / "n/a" / "không rõ" / "chưa rõ" ⇒ vẫn đòi đủ [material, application, dimensions]',
    ['material', 'application', 'dimensions'].every((k) => caRong9617.includes(k)),
    JSON.stringify(caRong9617)
  );

  const caRong8414 = missingStructured('84145110', {
    power: 'không rõ',
    congSuat: 'chưa rõ',
    'Điện áp': '-',
    congDung: 'N/A',
    thongSo: { 'Công suất': '?', 'Điện áp': 'none', 'Công dụng': null },
    attributes: { power: '', voltage: 'chưa biết', application: {} },
  }).map((f) => f.key);
  check(
    '#3359 CA NGƯỢC 84145110: mọi giá trị rỗng/không rõ ở cả 3 tầng ⇒ vẫn đòi đủ [power, voltage]',
    JSON.stringify(caRong8414) === JSON.stringify(['power', 'voltage']),
    JSON.stringify(caRong8414)
  );

  // 7d. Khuôn electricFan hợp lệ và phủ đúng toàn bộ 12 mã quạt 8414.51/8414.59 + 4 mã chụp hút 8414.60:
  const fanTpl = TEMPLATES.electricFan;
  const fanAllKeys = [...(fanTpl?.required || []), ...(fanTpl?.recommended || [])];
  check(
    '#3359 khuôn electricFan: tồn tại, required=[power,voltage], recommended=[application,flowRate,dimensions,modelNumber], không có pressureRating, đủ catalog+ZH',
    Boolean(fanTpl) &&
      JSON.stringify(fanTpl.required) === JSON.stringify(['power', 'voltage']) &&
      JSON.stringify(fanTpl.recommended) === JSON.stringify(['application', 'flowRate', 'dimensions', 'modelNumber']) &&
      !fanAllKeys.includes('pressureRating') &&
      fanAllKeys.every((k) => chapterCatalog.fields?.[k] && synZh.keys?.[k]),
    JSON.stringify(fanTpl)
  );

  const codes841451 = Object.keys(tax).filter((hs) => hs.startsWith('841451'));
  const codes841459 = Object.keys(tax).filter((hs) => hs.startsWith('841459'));
  const codes841460 = Object.keys(tax).filter((hs) => hs.startsWith('841460'));
  check(
    '#3359 biểu thuế nhóm 8414: 8414.51 + 8414.59 có đủ 12 mã quạt và 8414.60 có 4 mã chụp hút',
    codes841451.length + codes841459.length === 12 && codes841460.length === 4,
    JSON.stringify({ c51: codes841451.length, c59: codes841459.length, c60: codes841460.length })
  );

  for (const hs of [...codes841451, ...codes841459, ...codes841460, '841451', '841459', '841460']) {
    const spec = getDeclarationFieldSpec(hs.length === 6 ? `${hs}00` : hs);
    const req = (spec?.required || []).map((f) => f.key);
    const rec = (spec?.recommended || []).map((f) => f.key);
    const overlap = req.filter((k) => rec.includes(k));
    check(
      `#3359 quạt/chụp hút ${hs}: template='electricFan', không đòi pressureRating, không trùng required/recommended`,
      resolveSubheadingTemplateId(hs.slice(0, 6)) === 'electricFan' &&
        spec?.template === 'electricFan' &&
        ['power', 'voltage'].every((k) => req.includes(k)) &&
        !req.includes('pressureRating') &&
        !rec.includes('pressureRating') &&
        overlap.length === 0,
      JSON.stringify({ template: spec?.template, source: spec?.source, req, rec, overlap })
    );
  }

  // Ngoại lệ 8 số 84145949 trong data/hs-declaration-overrides.json vẫn giữ nguyên (addRequired: modelNumber, application, power, dimensions; không đòi pressureRating).
  const spec84145949 = getDeclarationFieldSpec('84145949');
  const req5949 = (spec84145949?.required || []).map((f) => f.key);
  const rec5949 = (spec84145949?.recommended || []).map((f) => f.key);
  check(
    '#3359 ngoại lệ 8 số 84145949: giữ override [power,voltage,modelNumber,application,dimensions], recommended=[flowRate], không pressureRating',
    spec84145949?.source === 'hs' &&
      spec84145949?.template === 'electricFan' &&
      ['power', 'voltage', 'modelNumber', 'application', 'dimensions'].every((k) => req5949.includes(k)) &&
      JSON.stringify(rec5949) === JSON.stringify(['flowRate']) &&
      !req5949.includes('pressureRating'),
    JSON.stringify({ source: spec84145949?.source, req5949, rec5949 })
  );

  // 7e. CA NGƯỢC nhóm 8414: máy bơm chân không/khí & máy nén (841410/20/30/40/80) và heading 4 số 8414 VẪN giữ compressor (đòi pressureRating); 841490 giữ machinePart!
  for (const hs of ['84141000', '84142010', '84143040', '84143090', '84144000', '84148041', '84148049', '84148050']) {
    const spec = getDeclarationFieldSpec(hs);
    const req = (spec?.required || []).map((f) => f.key);
    const ms = missingStructured(hs, { specs: 'Công suất: 7.5kW; Điện áp: 380V', congDung: 'nén khí công nghiệp' }).map((f) => f.key);
    check(
      `#3359 CA NGƯỢC máy nén/bơm ${hs}: giữ khuôn compressor và VẪN đòi pressureRating`,
      spec?.template === 'compressor' &&
        req.includes('pressureRating') &&
        ms.includes('pressureRating'),
      JSON.stringify({ template: spec?.template, req, ms })
    );
  }

  const df8414 = declarationFields('8414');
  const req8414 = (df8414?.fields || []).filter((f) => f.required).map((f) => f.key);
  check(
    '#3359 CA NGƯỢC heading 4 số 8414: giữ khuôn compressor (power, voltage, flowRate, pressureRating)',
    df8414?.template === 'compressor' &&
      ['power', 'voltage', 'flowRate', 'pressureRating'].every((k) => req8414.includes(k)),
    JSON.stringify({ template: df8414?.template, req8414 })
  );

  for (const hs of ['84149021', '84149029', '84149090']) {
    const spec = getDeclarationFieldSpec(hs);
    const req = (spec?.required || []).map((f) => f.key);
    check(
      `#3359 CA NGƯỢC bộ phận ${hs}: vẫn giữ khuôn machinePart`,
      spec?.template === 'machinePart' &&
        req.join() === 'application,material,dimensions,modelNumber',
      JSON.stringify({ template: spec?.template, req })
    );
  }

  // 7f. #3359 tra-tho điểm 1: giá trị mảng và đối tượng từ body.attributes (đệ quy depth <= 4) + ca âm rỗng.
  {
    const m9403 = missingStructured('94036090', { dimensions: { L: 120, W: 60, H: 75 } }).map((f) => f.key);
    const m9403Rong = missingStructured('94036090', { dimensions: {} }).map((f) => f.key);
    const m9403Null = missingStructured('94036090', { dimensions: { L: null, W: '', H: 'không rõ' } }).map((f) => f.key);
    check(
      '#3359 tra-tho 1a: 94036090 dimensions={L:120,W:60,H:75} → không đòi dimensions; {} và {L:null,...} → vẫn đòi',
      !m9403.includes('dimensions') && m9403Rong.includes('dimensions') && m9403Null.includes('dimensions'),
      JSON.stringify({ m9403, m9403Rong, m9403Null })
    );

    const m8528 = missingStructured('85287292', {
      screenSize: { value: 55, unit: 'inch' },
      resolution: ['3840x2160'],
    }).map((f) => f.key);
    const m8528Rong = missingStructured('85287292', {
      screenSize: { value: '', unit: 'inch' },
      resolution: [],
    }).map((f) => f.key);
    const m8528KhongRo = missingStructured('85287292', {
      screenSize: { valueVi: 'chưa rõ', value: '', unit: 'inch' },
      resolution: ['', null, 'không rõ'],
    }).map((f) => f.key);
    check(
      '#3359 tra-tho 1b: 85287292 screenSize={value:55,unit:"inch"} & resolution=["3840x2160"] → hết đòi; {value:"",unit:"inch"} & []/["",null,"không rõ"] → vẫn đòi',
      !m8528.includes('screenSize') &&
        !m8528.includes('resolution') &&
        m8528Rong.includes('screenSize') &&
        m8528Rong.includes('resolution') &&
        m8528KhongRo.includes('screenSize') &&
        m8528KhongRo.includes('resolution'),
      JSON.stringify({ m8528, m8528Rong, m8528KhongRo })
    );

    const m8413 = missingStructured('84137011', { flowRate: ['10 m3/h'] }).map((f) => f.key);
    const m8413Rong = missingStructured('84137011', { flowRate: ['', 'không rõ'] }).map((f) => f.key);
    check(
      '#3359 tra-tho 1c: 84137011 flowRate=["10 m3/h"] → không đòi flowRate; ["","không rõ"] → vẫn đòi',
      !m8413.includes('flowRate') && m8413Rong.includes('flowRate'),
      JSON.stringify({ m8413, m8413Rong })
    );

    const m7323 = missingStructured('73239310', { application: ['nấu ăn'] }).map((f) => f.key);
    const m7323Rong = missingStructured('73239310', { application: [] }).map((f) => f.key);
    check(
      '#3359 tra-tho 1d: 73239310 application=["nấu ăn"] → không đòi application; [] → vẫn đòi',
      !m7323.includes('application') && m7323Rong.includes('application'),
      JSON.stringify({ m7323, m7323Rong })
    );

    // Kiểm không rò tên hộp chứa (thongSo/attributes/chapterSpecific/facts) và kiểm depth > 4 an toàn.
    const mHopChua = missingStructured('84145110', {
      thongSo: { power: { value: '', unit: 'W' } },
      attributes: { voltage: [] },
      chapterSpecific: { application: {} },
      facts: [{ key: 'power', value: '' }],
    }).map((f) => f.key);
    check(
      '#3359 tra-tho 1e: hộp chứa có object/array rỗng ⇒ vẫn đòi đủ [power, voltage]',
      JSON.stringify(mHopChua) === JSON.stringify(['power', 'voltage']),
      JSON.stringify(mHopChua)
    );
  }

  // 7g. #3359 khuôn electricFan (required: [power, voltage]; recommended: [application, flowRate, dimensions, modelNumber]):
  //     mọi ca quạt đủ công suất + điện áp trả [] (không cần luật hardcode tên quạt); thiếu công suất/điện áp vẫn hỏi.
  {
    const caQuatDu = [
      ['84145110', { tenHang: 'Quạt điện để bàn 25W 220V' }],
      ['84145199', { tenHang: 'Quạt trần 60W 220V' }],
      ['84145930', { tenHang: 'Máy thổi khí con sò 750W 380V' }],
      ['84145920', { tenHang: 'Quạt gió phòng nổ hầm lò 1500W 380V' }],
      ['84145999', { tenHang: 'Quạt ly tâm 1.5kW 380V' }],
      ['84145999', { tenHang: 'Quạt hướng trục 250W 220V' }],
      ['84145110', { tenHang: 'Quạt kẹp bàn 15W 220V' }],
      ['84145110', { tenHang: 'Desk fan 25W 220V' }],
      ['84145110', { 'Công suất': '25W', 'Điện áp': '220V' }],
    ];
    for (const [hs, attrs] of caQuatDu) {
      const m = missingStructured(hs, attrs).map((f) => f.key);
      check(
        `#3359 quạt đủ công suất+điện áp (${hs} ${attrs.tenHang || 'khoá VN'}) ⇒ []`,
        m.length === 0,
        JSON.stringify(m)
      );
    }

    const mThieuCa2 = missingStructured('84145110', { tenHang: 'Quạt điện để bàn' }).map((f) => f.key);
    const mThieuDien = missingStructured('84145110', { tenHang: 'Quạt bàn 25W' }).map((f) => f.key);
    const mThieuCongSuat = missingStructured('84145110', { tenHang: 'Quạt bàn 220V' }).map((f) => f.key);
    check(
      '#3359 đối chứng quạt 84145110 thiếu công suất/điện áp ⇒ vẫn đòi power/voltage',
      JSON.stringify(mThieuCa2) === JSON.stringify(['power', 'voltage']) &&
        JSON.stringify(mThieuDien) === JSON.stringify(['voltage']) &&
        JSON.stringify(mThieuCongSuat) === JSON.stringify(['power']),
      JSON.stringify({ mThieuCa2, mThieuDien, mThieuCongSuat })
    );
  }

  // 7h. #3359 tra-tho điểm 3: "Khối lượng" / weight KHÔNG được nhận thành operatingWeight (trọng lượng vận hành máy xúc 84295200).
  {
    const mKhoiLuong = missingStructured('84295200', { 'Khối lượng': '500 kg' }).map((f) => f.key);
    const mWeight = missingStructured('84295200', { weight: '500 kg' }).map((f) => f.key);
    const mVanHanh = missingStructured('84295200', { 'Trọng lượng vận hành': '20 tấn' }).map((f) => f.key);
    check(
      '#3359 tra-tho 3: máy xúc 84295200 — "Khối lượng"/weight vẫn thiếu operatingWeight; "Trọng lượng vận hành" hết thiếu',
      mKhoiLuong.includes('operatingWeight') &&
        mWeight.includes('operatingWeight') &&
        !mVanHanh.includes('operatingWeight'),
      JSON.stringify({ mKhoiLuong, mWeight, mVanHanh })
    );
  }

  // 7i. #3359 QT review (engine-loop): khách chỉ gửi tên hàng, AI vòng 1 đoán product.purpose ⇒
  //     ecus vẫn dùng purpose như cũ NHƯNG missingStructured vẫn đòi application; khách gửi congDung / 'Công dụng' ⇒ hết đòi.
  {
    const prevMic = process.env.MIC_OFF;
    const prevHoldout = process.env.HS_EVAL_EXCLUDE_HOLDOUT;
    process.env.MIC_OFF = '1';
    process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
    const llmTier = require('../lib/llm-tier.js');
    const origCall = llmTier.callLLMJson;
    const origErr = console.error;
    const origWarn = console.warn;
    console.error = () => {};
    console.warn = () => {};
    try {
      const { classifyLoop } = require('../lib/engine-loop.js');
      const r1GiaUp = {
        product: {
          nameVi: 'Giá úp bát đĩa inox 304',
          nameEn: 'stainless steel dish drying rack',
          purpose: 'úp và ráo nước bát đĩa trong nhà bếp',
          mechanism: 'không áp dụng',
          material: 'thép không gỉ inox 304',
          evidence: { purpose: '', material: 'inox 304' },
        },
        hypotheses: [{ chapter: '73', heading4: '7323', subheading6: '732393', why: 'đồ dùng nhà bếp bằng thép không gỉ', confidence: 90 }],
        verify: { searchVi: ['giá úp bát đĩa inox'], notesChapters: ['73'], codes8: ['73239310'], micQuery: null, unknowns: [] },
      };
      const r2GiaUp = {
        decision: 'CHOT',
        hs: '73239310',
        confidence: 88,
        reason: 'đồ dùng nhà bếp bằng thép không gỉ 304',
        gir: 'GIR 1',
        basis: [{ stream: 'SAN_PHAM', claim: 'bằng inox 304', evidence: 'inox 304' }],
        conditions: [],
        alternatives: [],
        questions: [],
      };
      const chayLoop = async (attrs) => {
        const steps = [r1GiaUp, r2GiaUp];
        llmTier.callLLMJson = async () => ({ json: steps.shift() || r2GiaUp, provider: 'stub', model: 'stub' });
        return classifyLoop(attrs, {});
      };

      const tenHang = 'Giá úp bát đĩa inox 304 dạng kệ, model K-100, kích thước 40x30x20cm';
      const rA = await chayLoop({ tenHang });
      const missA = (rA.missingStructured || []).map((f) => f.key);
      check(
        '#3359 QT Ca A (engine-loop): khách chỉ gửi tenHang, AI điền product.purpose ⇒ ecus vẫn có purpose NHƯNG missingStructured vẫn đòi application',
        rA.results?.[0]?.hs === '73239310' &&
          Boolean(rA.ecus?.description) &&
          rA.ecus.description.includes('úp và ráo nước bát đĩa trong nhà bếp') &&
          missA.includes('application'),
        JSON.stringify({ hs: rA.results?.[0]?.hs, ecusDesc: rA.ecus?.description, missA })
      );

      const rB1 = await chayLoop({ tenHang, congDung: 'úp và ráo nước bát đĩa trong nhà bếp' });
      const missB1 = (rB1.missingStructured || []).map((f) => f.key);
      const rB2 = await chayLoop({ tenHang, 'Công dụng': 'úp và ráo nước bát đĩa trong nhà bếp' });
      const missB2 = (rB2.missingStructured || []).map((f) => f.key);
      check(
        '#3359 QT Ca B (engine-loop đối chứng): khách khai congDung hoặc "Công dụng" ⇒ missingStructured không còn application',
        rB1.results?.[0]?.hs === '73239310' &&
          rB2.results?.[0]?.hs === '73239310' &&
          !missB1.includes('application') &&
          !missB2.includes('application'),
        JSON.stringify({ missB1, missB2 })
      );
    } finally {
      llmTier.callLLMJson = origCall;
      console.error = origErr;
      console.warn = origWarn;
      if (prevMic === undefined) delete process.env.MIC_OFF;
      else process.env.MIC_OFF = prevMic;
      if (prevHoldout === undefined) delete process.env.HS_EVAL_EXCLUDE_HOLDOUT;
      else process.env.HS_EVAL_EXCLUDE_HOLDOUT = prevHoldout;
    }
  }
}

// 8. #141 (2026-12-21): bổ sung template cho nhóm 8311 (que hàn/dây hàn có bọc hoặc có lõi chất trợ dung).
{
  const { TEMPLATES, resolveTemplateId } = require('../lib/declaration-field-templates.js');
  const { lexiconFor } = require('../lib/heading-lexicon.js');
  const { sheetFieldDefs } = require('../lib/declaration-sheet.js');
  const { signalsFromSheet } = require('../lib/demand-signals.js');
  const headingFields = require('../data/heading-declaration-fields.json');
  const chapterCatalog = require('../data/chapter-declaration-fields.json');
  const synZh = require('../data/attribute-synonyms-zh.json');
  const { validateDeclaration, normalizeDeclaration, TINH_TRANG_ALLOWED } = require('../lib/declaration-validator.js');

  const tplId8311 = resolveTemplateId('8311');
  const tpl8311 = tplId8311 ? TEMPLATES[tplId8311] : null;
  check(
    '#141 (2026-12-21) nhóm 8311: resolveTemplateId trả template hợp lệ trong TEMPLATES và HEADING >= 352',
    Boolean(tplId8311 && tpl8311 && Array.isArray(tpl8311.required) && tpl8311.noteVi) &&
      headingFields.stats?.chapterFallback === 0 &&
      headingFields.stats?.mappedTemplates === headingFields.stats?.headings &&
      headingFields.stats?.headings >= 352,
    JSON.stringify({ tplId8311, stats: headingFields.stats })
  );

  const spec8311 = getDeclarationFieldSpec('83111010');
  const req8311 = (spec8311?.required || []).map((f) => f.key);
  const rec8311 = (spec8311?.recommended || []).map((f) => f.key);
  const all8311Keys = [...req8311, ...rec8311];
  const missCat8311 = all8311Keys.filter((k) => !chapterCatalog.fields?.[k]);
  const missZh8311 = all8311Keys.filter((k) => !synZh.keys?.[k]);
  const ELECTRIC_KEYS = ['voltage', 'power', 'powerSource'];
  check(
    '#141 nhóm 8311 (83111010): source=heading, không đòi điện, không giao required/recommended, đủ khóa catalog + ZH',
    spec8311?.source === 'heading' &&
      spec8311?.heading === '8311' &&
      req8311.includes('material') &&
      req8311.includes('form') &&
      req8311.includes('application') &&
      req8311.filter((k) => rec8311.includes(k)).length === 0 &&
      !req8311.some((k) => ELECTRIC_KEYS.includes(k)) &&
      missCat8311.length === 0 &&
      missZh8311.length === 0,
    JSON.stringify({ source: spec8311?.source, req8311, rec8311, missCat8311, missZh8311 })
  );

  const lex8311 = lexiconFor('83112021');
  const { heading: sh8311 } = sheetFieldDefs('83111010');
  const sig8311 = signalsFromSheet({
    sheet: { hsCode: '83111010', heading: sh8311, fields: [], missing: [], trademark: {} },
    mapped: { hsListings: [], policyLines: [] },
    specsZh: [],
  });
  check(
    '#141 nhóm 8311: lexiconFor trả heading và signalsFromSheet không phát NO_HEADING_TEMPLATE',
    lex8311?.source === 'heading' && sh8311?.code === '8311' && !sig8311.some((s) => s.t === 'NO_HEADING_TEMPLATE'),
    JSON.stringify({ lexSource: lex8311?.source, sh8311, sig8311 })
  );

  // Kiểm tra thực tế validateDeclaration & missingStructured cho 8311:
  const v8311Que = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Que hàn điện cực thép cacbon đã phủ chất trợ dung dạng que',
      thanhPhanCauTao: 'Thép cacbon có vỏ bọc chất trợ dung',
      congDung: 'Dùng để hàn hồ quang điện',
      xuatXu: 'CN',
      donViTinh: 'kg',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '83111090'
  );
  const v8311Cuon = validateDeclaration(
    normalizeDeclaration({
      tenHang: 'Dây hàn thép hợp kim có lõi chất trợ dung dạng cuộn',
      thanhPhanCauTao: 'Thép hợp kim chứa 5% carbon và 22% crôm, lõi chất trợ dung',
      congDung: 'Dùng để hàn hồ quang điện',
      model: 'E308L',
      xuatXu: 'CN',
      donViTinh: 'kg',
      tinhTrang: TINH_TRANG_ALLOWED[0],
    }),
    '83112021'
  );
  check(
    '#141 validateDeclaration 83111090 (dạng que) & 83112021 (dạng cuộn): passesCustomsAudit=true, không bị MISSING_DIMENSIONS',
    v8311Que.passesCustomsAudit === true &&
      v8311Que.missingRequired.length === 0 &&
      !v8311Que.diemTru.some((x) => x.ma === 'MISSING_DIMENSIONS') &&
      v8311Cuon.passesCustomsAudit === true &&
      v8311Cuon.missingRequired.length === 0,
    JSON.stringify({
      que: { pass: v8311Que.passesCustomsAudit, miss: v8311Que.missingRequired, diemTru: v8311Que.diemTru },
      cuon: { pass: v8311Cuon.passesCustomsAudit, miss: v8311Cuon.missingRequired },
    })
  );

  const miss8311 = missingStructured('83111010', { tenHang: 'Vật tư hàn' }).map((f) => f.key);
  check(
    '#141 ca ngược 83111010 thiếu dữ kiện: missingStructured báo đủ material, form, application',
    ['material', 'form', 'application'].every((k) => miss8311.includes(k)),
    JSON.stringify(miss8311)
  );
}

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
