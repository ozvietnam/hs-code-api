#!/usr/bin/env node
// Test OZV-1718 (con của OZV-1707): 6 dòng "Không hoạt động bằng điện" của nhóm 8479
// (84791020, 84792020, 84794020, 84798120, 84798220, 84798970) gỡ power + voltage khỏi
// required ở tầng hs-declaration-overrides.json, thêm modelNumber + dimensions vào recommended.
// Ca ngược: các dòng "Hoạt động bằng điện" cùng phân nhóm (8479xx10, 84798969) và khuôn nhóm
// 4 số 8479 / 84799090 (tương thích ch84-generic-fallback) vẫn giữ required [machineFunction, power, voltage].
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

// 4. Ca ngược: nhóm 4 số 8479 và mã 84799090 (dùng ở ch84-generic-fallback) giữ nguyên tầng heading.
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
    'ca ngược 84799090 (ch84-generic-fallback): giữ source=heading và required [machineFunction, power, voltage]',
    spec9090?.source === 'heading' &&
      ['machineFunction', 'power', 'voltage'].every((k) => req9090.includes(k)),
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
}

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
