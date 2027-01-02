#!/usr/bin/env node
/**
 * Hồi quy #3229 / #3437: Cờ `requiresLicense` ở cửa ra cho người đọc chỉ được bật khi
 * có căn cứ pháp lý về giấy phép / đăng ký lưu hành / cấm nhập / CITES / kiểm soát đặc biệt.
 *
 * Bẫy gốc trước bản vá: `lib/tax-mapper.js` chỉ kiểm căn cứ theo dòng nếu MỌI dòng BLOCKING
 * là theo tên / CAS; chỉ cần mã có dòng BLOCKING không phải giấy phép (KTCL, CBHQ, ATTP,
 * KDTV, KDDV, M23) là `coCanCu` bật trọn `FLAG_KEYS` và giữ nguyên cờ `requiresLicense` do AI
 * bóc nhầm từ 211/2025 đã hạ NOTICE, 34/2025 cư dân biên giới, CITES đã hạ NOTICE hoặc 09/2024
 * đã hạ NOTICE. Đồng thời bổ sung nghĩa vụ luật thật cho vắc xin thú y (30024200 — 79/2015/QH13
 * Điều 100 khoản 1) và pháo hoa (36041000 — 137/2020/NĐ-CP Điều 14 khoản 3).
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup');
const { mapTaxRecord } = require('../lib/tax-mapper');
const { classifyPolicy } = require('../lib/policy-levels');
const { hsListings } = require('../lib/plhq-registry');
const { taxData } = require('../lib/data');

let passed = 0;
let failed = 0;

function check(label, cond, detail = '') {
  if (cond) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`FAIL: ${label}${detail ? ` -> ${detail}` : ''}`);
  }
}

const doc = (hs, extra = {}) => buildTaxLookup(hs, { origin: 'CN', choNguoiDoc: true, ...extra });
const gon = (hs, extra = {}) => traThueChoNguoiDoc(hs, { origin: 'CN', gon: true, ...extra });

// 1. Ưu tiên Chương 85 (21 mã) + 84433240 (Máy fax): 211/2025 đã hạ NOTICE, 34/2025 là INFO,
// chỉ có KTCL/CBHQ BLOCKING → requiresLicense PHẢI false, vẫn giữ requiresInspection/KTCL.
const MA_84_85_KHONG_GIAY_PHEP = [
  '84433240',
  '85171100', '85171300', '85171400', '85171800',
  '85176242', '85176251', '85176253', '85176259', '85176261', '85176291', '85176292',
  '85235111', '85235121', '85235200',
  '85255000', '85256000',
  '85269110', '85269190', '85269200',
  '85423200', '85444941',
];

for (const hs of MA_84_85_KHONG_GIAY_PHEP) {
  const full = doc(hs);
  const slim = gon(hs);
  const procCodes = (full.policyProcedures || []).map((p) => p.code);
  check(
    `${hs} (ưu tiên Ch.84/85): requiresLicense=false trên bản đủ & bản gọn, vẫn giữ KTCL/CBHQ`,
    full.warnings?.requiresLicense === false
      && (!full.warnings?.licenseTypes || full.warnings.licenseTypes.length === 0)
      && (full.warnings?.flagsWithoutBasis || []).includes('requiresLicense')
      && slim.policyFlags?.requiresLicense === false
      && full.warnings?.requiresInspection === true
      && procCodes.includes('chat-luong'),
    JSON.stringify({ reqLic: full.warnings?.requiresLicense, licTypes: full.warnings?.licenseTypes, slim: slim.policyFlags?.requiresLicense, procs: procCodes }),
  );
}

  // 2. Nông sản, thủy sản, thực phẩm, hóa chất công nghiệp, mũ bảo hộ, phụ gia xi măng, M23, gỗ CITES tuỳ loài & gỗ nhiệt đới Loại khác:
  // chỉ có KDTV/KDDV/ATTP/CBHQ/KTCL/M23 BLOCKING; CITES tuỳ loài (da trâu bò 41019010, gỗ Balau Shorea spp. 44072979, gỗ nhiệt đới Loại khác 44072999, gỗ sồi 44079120)/09-2024/34-2025 đã là NOTICE/INFO.
const MA_KHAC_KHONG_GIAY_PHEP = [
  '07133290', '07133310', '08105000', '08134090',
  '02011000', '12071030', '15041020', '16041710', '41012000', '41019010',
  '44072979', '44072999', '44079120', '03027400',
  '25081000', '28151100', '28151200', '28170010', '29155000', '29224220', '31021000',
  '38085911', '38244000', '38249970', '65061030',
  '26202100', '28049000', '29189100', '29315400', '38089990',
];

for (const hs of MA_KHAC_KHONG_GIAY_PHEP) {
  const full = doc(hs);
  check(
    `${hs}: không bật oan requiresLicense khi chỉ có KTCL/CBHQ/ATTP/KDTV/KDDV/M23/khai báo`,
    full.warnings?.requiresLicense === false
      && (!full.warnings?.licenseTypes || full.warnings.licenseTypes.length === 0)
      && full.policyLevel === 'BLOCKING',
    JSON.stringify({ reqLic: full.warnings?.requiresLicense, level: full.policyLevel, lines: (full.policyLines || []).filter((l) => l.level === 'BLOCKING').map((l) => l.rule) }),
  );
}

// 3. Hạn ngạch thuế quan (1701*/2501*): nhất quán requiresLicense=false như 25010020/50/99 (ngoài hạn ngạch vẫn nhập được), thủ tục gp-nk vẫn giữ nguyên ở các mã hạn ngạch.
for (const [hs, expectGpNk] of [['17011200', false], ['17019990', true], ['25010010', true], ['25010050', true], ['25010091', true]]) {
  const full = doc(hs);
  const procCodes = (full.policyProcedures || []).map((p) => p.code);
  check(
    `${hs} hạn ngạch 12/2018 & 48/2026: requiresLicense=false nhất quán toàn nhóm${expectGpNk ? ', thủ tục vẫn giữ gp-nk' : ''}`,
    full.warnings?.requiresLicense === false
      && (!full.warnings?.licenseTypes || full.warnings.licenseTypes.length === 0)
      && (!expectGpNk || procCodes.includes('gp-nk')),
    JSON.stringify({ reqLic: full.warnings?.requiresLicense, procs: procCodes }),
  );
}

// 4. Vắc xin thú y (30024200 — 79/2015/QH13 Điều 100 khoản 1) & Pháo hoa (36041000 — 137/2020/NĐ-CP Điều 14 khoản 3):
// PHẢI giữ requiresLicense=true, có dòng BLOCKING dẫn đúng luật còn hiệu lực và thủ tục giay-phep-nhap-khau.
{
  const vx = doc('30024200');
  const vxLine = (vx.policyLines || []).find((l) => l.level === 'BLOCKING' && l.rule === 'NGHIA_VU_THEO_VAN_BAN' && /79\/2015\/QH13/.test(l.text));
  const vxProcs = (vx.policyProcedures || []).map((p) => p.code);
  check(
    '30024200 (vắc xin thú y): chặn theo 79/2015/QH13 Điều 100 khoản 1, bật requiresLicense=true và giay-phep-nhap-khau',
    vx.policyLevel === 'BLOCKING'
      && Boolean(vxLine)
      && vxLine.canDoiChieuTenHang === false
      && vx.warnings?.requiresLicense === true
      && vxProcs.includes('giay-phep-nhap-khau')
      && gon('30024200').policyFlags?.requiresLicense === true,
    JSON.stringify({ reqLic: vx.warnings?.requiresLicense, vxLine, vxProcs }),
  );
  const vxTruoc = classifyPolicy('', hsListings('30024200'), [], [], { hs: '30024200', choNguoiDoc: true, asOf: '2016-06-30' });
  check(
    '30024200 tại 2016-06-30 (trước hiệu lực 79/2015/QH13): chưa áp dòng 79/2015/QH13',
    !(vxTruoc.policyLines || []).some((l) => l.rule === 'NGHIA_VU_THEO_VAN_BAN' && /79\/2015\/QH13/.test(l.text)),
  );

  const ph = doc('36041000');
  const phLine = (ph.policyLines || []).find((l) => l.level === 'BLOCKING' && l.rule === 'NGHIA_VU_THEO_VAN_BAN' && /137\/2020\/NĐ-CP/.test(l.text));
  const phProcs = (ph.policyProcedures || []).map((p) => p.code);
  check(
    '36041000 (pháo hoa): chặn theo 137/2020/NĐ-CP Điều 14 khoản 3, bật requiresLicense=true và giay-phep-nhap-khau',
    ph.policyLevel === 'BLOCKING'
      && Boolean(phLine)
      && phLine.canDoiChieuTenHang === false
      && ph.warnings?.requiresLicense === true
      && phProcs.includes('giay-phep-nhap-khau'),
    JSON.stringify({ reqLic: ph.warnings?.requiresLicense, phLine, phProcs }),
  );
  check(
    'CA NGƯỢC 36049090 (pháo hiệu/loại khác): không gắn nhầm 137/2020/NĐ-CP pháo hoa',
    !(doc('36049090').policyLines || []).some((l) => /137\/2020\/NĐ-CP/.test(l.text || '')),
  );
}

// 5. CA NGƯỢC: các nhóm có giấy phép / đăng ký lưu hành / cấm nhập / ma túy / tiền chất / BQP / in ấn / thuốc lá / xăng dầu PHẢI giữ requiresLicense=true;
// nhóm CITES cả mã là loài/chi ghi đích danh trên dòng Biểu (Swietenia spp. 44072110/44072190, Gonystylus spp. 44072951/44072959, Prunus africana 12116000, Scleropages formosus 03011195)
// cũng PHẢI giữ requiresLicense=true, BLOCKING CITES không ghi "chưa kiểm loài", và có thủ tục `cites`;
// nhóm gia súc 94/2025 Điều 8 vẫn giữ dòng BLOCKING NGHIA_VU_NHAP_KHAU_GIONG_GIA_SUC (chỉ khi là đực giống → requiresLicense=false theo #3441).
for (const hs of [
  '84431100', '84433940', '84224000',
  '27090010', '33030000', '38086110',
  '29051100', '28121400', '28121900',
  '01061210', '36010000', '36031000', '24022090', '29394500',
  '44072110', '44072190', '44072951', '44072959', '12116000', '03011195',
]) {
  const full = doc(hs);
  check(
    `CA NGƯỢC ${hs}: vẫn giữ requiresLicense=true`,
    full.policyLevel === 'BLOCKING' && full.warnings?.requiresLicense === true,
    JSON.stringify({ level: full.policyLevel, reqLic: full.warnings?.requiresLicense }),
  );
}
for (const [hs, taxon] of [
  ['44072110', 'Swietenia spp.'],
  ['44072190', 'Swietenia spp.'],
  ['44072951', 'Gonystylus spp.'],
  ['44072959', 'Gonystylus spp.'],
  ['12116000', 'Prunus africana'],
  ['03011195', 'Scleropages formosus'],
]) {
  const full = doc(hs);
  const slim = gon(hs);
  const citesLines = (full.policyLines || []).filter((l) => /17\/2023\/TT-BNNPTNT/.test(l.soHieu || l.text || ''));
  const hasBlockingCites = citesLines.some((l) => l.level === 'BLOCKING' && l.text.includes(taxon) && !/chưa kiểm loài/iu.test(l.text));
  const hasCitesProc = (full.policyProcedures || []).some((p) => p.code === 'cites');
  const mach = buildTaxLookup(hs, { origin: 'CN' });
  const machListing = (mach.policyLines || []).find((l) => l.rule === 'LISTING_KHAC' && /17\/2023\/TT-BNNPTNT/.test(l.text || ''));
  check(
    `CITES cả mã ${hs} (${taxon}): BLOCKING CITES không ghi chưa kiểm loài, bật requiresLicense & thủ tục cites, đường máy giữ nguyên`,
    full.warnings?.requiresLicense === true
      && slim.policyFlags?.requiresLicense === true
      && hasBlockingCites
      && hasCitesProc
      && machListing?.level === 'NOTICE',
    JSON.stringify({ reqLic: full.warnings?.requiresLicense, slim: slim.policyFlags?.requiresLicense, citesLines: citesLines.map((x) => `${x.level}:${x.text}`), procs: (full.policyProcedures || []).map((p) => p.code), machLevel: machListing?.level }),
  );
}
check(
  'CA NGƯỢC 01022100: giữ dòng 94/2025/TT-BNNMT Điều 8 ở mức BLOCKING (chỉ khi là đực giống → requiresLicense=false)',
  doc('01022100').policyLevel === 'BLOCKING'
    && (doc('01022100').policyLines || []).some((l) => l.level === 'BLOCKING' && l.rule === 'NGHIA_VU_NHAP_KHAU_GIONG_GIA_SUC'),
);
// Ca theo tên hàng (#3084): không nói tên hợp chuẩn thì NOTICE (requiresLicense=false);
// nói đúng hàng giấy phép (giấy in tiền polymer 07/2023/TT-NHNN, thiết bị mật mã 211/2025/NĐ-CP) thì thăng BLOCKING & requiresLicense=true.
for (const [hs, name, expected] of [
  ['39209931', 'tấm nhựa POM chống tĩnh điện', false],
  ['39209931', 'giấy in tiền polymer', true],
  ['84718090', 'thiết bị đọc thẻ văn phòng', false],
  ['84718090', 'thiết bị mật mã bảo mật dữ liệu', true],
]) {
  const res = buildTaxLookup(hs, { origin: 'CN', choNguoiDoc: true, name });
  check(
    `theo tên hàng ${hs} "${name}": requiresLicense=${expected}`,
    res.warnings?.requiresLicense === expected && (expected ? res.policyLevel === 'BLOCKING' : true),
    JSON.stringify({ level: res.policyLevel, reqLic: res.warnings?.requiresLicense }),
  );
}

// 6. Quét toàn biểu 11.871 mã: MỌI mã requiresLicense=true ở cửa cho người đọc ĐỀU phải có ít nhất
// 1 dòng BLOCKING về giấy phép / lưu hành / cấm nhập / nghĩa vụ văn bản / CITES / dược / hóa chất Bảng 1-3;
// không mã nào requiresLicense=false mà còn sót licenseTypes.
const CONTROL_CO_GIAY_PHEP_RE = /09\/2024\/TT-BYT|16\/2024\/TT-BYT|173\/2018\/TT-BQP|41\/2019\/TT-BCT|11\/2024\/TT-BTTTT|22\/2018\/TT-BTTTT|10[/.]2022[/.]TT[/.]BTTT+|211\/2025\/NĐ-CP|07\/2023\/TT-NHNN|47\/2018\/TT-NHNN|37\/2013\/TT-BCT|08\/2023\/TT-BCT\s*-\s*PL[45]|13\/2023\/QĐ-TTg|\bcites\b|17\/2023\/TT-BNNPTNT|mẫu\s*vật\s*(?:thực|động)\s*vật\s*rừng\s*nguy\s*cấp|hóa chất bảng [123]\b/iu;
const LIC_LISTING_RULES = new Set([
  'LISTING_GIAY_PHEP', 'LISTING_DANG_KY_LUU_HANH', 'LISTING_HAN_NGACH',
  'LISTING_CAM_NHAP_KHAU', 'NGHIA_VU_THEO_VAN_BAN', 'CHEMICAL_LICENSE_ND24', 'CHEMICAL_BANNED',
]);

let licTrueCount = 0;
const badLicTrue = [];
const orphanTypes = [];

for (const r of Object.values(taxData)) {
  const m = mapTaxRecord(r, { choNguoiDoc: true });
  const w = m.warnings || {};
  if (w.requiresLicense === false && Array.isArray(w.licenseTypes) && w.licenseTypes.length > 0) {
    orphanTypes.push(r.hs);
  }
  if (w.requiresLicense === true) {
    licTrueCount += 1;
    const blocks = (m.policyLines || []).filter((l) => l.level === 'BLOCKING');
    const hasBasis = blocks.some((l) => (
      LIC_LISTING_RULES.has(l.rule)
      || /^CAS_/.test(l.rule || '')
      || (l.rule === 'LISTING_KHAC' && /\bcites\b/iu.test(l.text || ''))
      || (l.rule === 'CONTROL' && CONTROL_CO_GIAY_PHEP_RE.test(l.text || ''))
    ));
    if (!hasBasis) badLicTrue.push(r.hs);
  }
}

check(
  `Toàn biểu 11.871 mã: toàn bộ ${licTrueCount} mã requiresLicense=true đều có căn cứ giấy phép/lưu hành/cấm nhập/Bảng 1-3 và 0 mã rỗng licenseTypes`,
  licTrueCount > 500 && badLicTrue.length === 0 && orphanTypes.length === 0,
  JSON.stringify({ licTrueCount, badCount: badLicTrue.length, badSample: badLicTrue.slice(0, 10), orphanTypes }),
);

// 7. Mức trong máy (choNguoiDoc=false): L1 không đổi 30024200, 36041000 hay 85171300 (không tự chèn NGHIA_VU_THEO_VAN_BAN cho đường AI).
{
  const machine3002 = buildTaxLookup('30024200', { origin: 'CN' });
  const machine3604 = buildTaxLookup('36041000', { origin: 'CN' });
  const machine8517 = buildTaxLookup('85171300', { origin: 'CN' });
  check(
    'choNguoiDoc=false giữ nguyên hành vi đường máy (0 dòng 79/2015 hay 137/2020, giữ nguyên flags)',
    !(machine3002.policyLines || []).some((l) => l.rule === 'NGHIA_VU_THEO_VAN_BAN')
      && !(machine3604.policyLines || []).some((l) => l.rule === 'NGHIA_VU_THEO_VAN_BAN')
      && machine8517.warnings?.requiresLicense === true,
  );
}

console.log(`${passed} passed, ${failed} failed`);
assert.equal(failed, 0, `${failed} checks failed`);
console.log('=== ALL TESTS PASSED ===');
