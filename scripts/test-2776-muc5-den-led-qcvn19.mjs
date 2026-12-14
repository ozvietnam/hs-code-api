#!/usr/bin/env node
// Kiểm chứng #2776 Mục 5: cảnh báo công bố hợp quy QCVN 19:2025/BKHCN (Thông tư 36/2026/TT-BKHCN
// Phụ lục II mục 7.3) theo bản chất hàng nguồn sáng LED cho nhóm 8513 / 9405 chưa gắn bảng trực tiếp,
// hỗ trợ loaiTruCumTu trong policy-name-match và khử trùng văn bản đã có trong hsListings đang hiệu lực.
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { matchPolicyByName, loadRules, resetCache } = require('../lib/policy-name-match');
const { normalizeVi } = require('../lib/vi-tokens');
const { mapTaxLookup, mapTaxRecord } = require('../lib/tax-mapper');
const { buildTaxLookup } = require('../lib/tax-lookup');
const { taxData } = require('../lib/data');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400));
  }
}

resetCache();

// 1. Nạp luật và kiểm chuẩn hoá dấu gạch ngang
const rules = loadRules();
const ledRule = rules.find((r) => r.id === 'bkhcn-36-2026-den-led-qcvn19');
check(
  'loadRules nạp đủ luật bkhcn-36-2026-den-led-qcvn19 kèm phrases, excludePhrases và excludeHsPrefixes',
  Boolean(ledRule)
    && ledRule.soHieu === '36/2026/TT-BKHCN'
    && ledRule.coQuan === 'BKHCN'
    && ledRule.loaiTacDong === 'CONG_BO_HOP_QUY'
    && ledRule.chapters.has('85')
    && ledRule.chapters.has('94')
    && ledRule.phrases.length >= 20
    && ledRule.excludePhrases.length >= 26
    && ledRule.excludeHsPrefixes.length >= 21,
  ledRule && {
    soHieu: ledRule.soHieu,
    chapters: [...ledRule.chapters],
    phrases: ledRule.phrases.length,
    excludePhrases: ledRule.excludePhrases.length,
    excludeHsPrefixes: ledRule.excludeHsPrefixes.length,
  },
);
check(
  'normalizeVi tách dấu gạch ngang: "đi-ốt phát quang" thành "đi ốt phát quang" và "mô-đun điều khiển" thành "mô đun điều khiển"',
  normalizeVi('đi-ốt phát quang') === 'đi ốt phát quang'
    && normalizeVi('mô-đun điều khiển') === 'mô đun điều khiển',
  { diOt: normalizeVi('đi-ốt phát quang'), moDun: normalizeVi('mô-đun điều khiển') },
);

// 2. Ca dương tính trên 85131090 và 94054290 (buildTaxLookup + mapTaxLookup)
const rDesk = buildTaxLookup('85131090', {
  origin: 'CN',
  name: 'Đèn bàn LED di động sạc pin',
  purpose: 'chiếu sáng thông dụng',
});
const deskNameLine = (rDesk.policyLines || []).find((l) => l.source === 'name');
check(
  '85131090 + "Đèn bàn LED di động sạc pin": bật NOTICE, hasActionablePolicy=true, reviewByName=true',
  rDesk.policyLevel === 'NOTICE'
    && rDesk.hasActionablePolicy === true
    && rDesk.reviewByName === true,
  { level: rDesk.policyLevel, actionable: rDesk.hasActionablePolicy, reviewByName: rDesk.reviewByName },
);
check(
  '85131090 + "Đèn bàn LED di động sạc pin": policyByName và policyLines dẫn 36/2026/TT-BKHCN + QCVN 19:2025/BKHCN + CONG_BO_HOP_QUY + BKHCN',
  rDesk.policyByName?.length === 1
    && rDesk.policyByName[0].ruleId === 'bkhcn-36-2026-den-led-qcvn19'
    && rDesk.policyByName[0].soHieu === '36/2026/TT-BKHCN'
    && rDesk.policyByName[0].loaiTacDong === 'CONG_BO_HOP_QUY'
    && rDesk.policyByName[0].coQuan === 'BKHCN'
    && rDesk.policyByName[0].matchedIn === 'productNameVi'
    && /QCVN 19:2025\/BKHCN/.test(rDesk.policyByName[0].nguon || '')
    && Boolean(deskNameLine)
    && deskNameLine.level === 'NOTICE'
    && deskNameLine.rule === 'NAME_CONG_BO_HOP_QUY'
    && deskNameLine.reviewByName === true
    && /36\/2026\/TT-BKHCN/.test(deskNameLine.text || '')
    && /công bố hợp quy/i.test(deskNameLine.text || '')
    && /QCVN 19:2025\/BKHCN/.test(deskNameLine.reasonVi || '')
    && (rDesk.ministries || []).some((m) => m.code === 'BKHCN'),
  { policyByName: rDesk.policyByName, deskNameLine, ministries: (rDesk.ministries || []).map((m) => m.code) },
);

const rSilicone = buildTaxLookup('85131090', {
  origin: 'CN',
  name: 'Đèn ngủ silicone hình nhân vật dùng pin sạc USB 5V, nguồn sáng LED',
});
check(
  '85131090 + đèn ngủ silicone pin sạc USB nguồn sáng LED: khớp "nguồn sáng led", bật NOTICE + reviewByName + QCVN 19:2025/BKHCN',
  rSilicone.policyLevel === 'NOTICE'
    && rSilicone.hasActionablePolicy === true
    && rSilicone.reviewByName === true
    && rSilicone.policyByName?.[0]?.ruleId === 'bkhcn-36-2026-den-led-qcvn19'
    && rSilicone.policyByName?.[0]?.cumTu === 'nguồn sáng led'
    && rSilicone.policyByName?.[0]?.matchedIn === 'productNameVi'
    && /QCVN 19:2025\/BKHCN/.test(rSilicone.policyByName?.[0]?.ghiChu || ''),
  { level: rSilicone.policyLevel, policyByName: rSilicone.policyByName },
);

const rPurpose = buildTaxLookup('85131090', {
  origin: 'CN',
  purpose: 'chiếu sáng LED di động',
});
check(
  '85131090 + purpose "chiếu sáng LED di động": khớp qua purposeVi, bật NOTICE + reviewByName',
  rPurpose.policyLevel === 'NOTICE'
    && rPurpose.hasActionablePolicy === true
    && rPurpose.reviewByName === true
    && rPurpose.policyByName?.[0]?.ruleId === 'bkhcn-36-2026-den-led-qcvn19'
    && rPurpose.policyByName?.[0]?.matchedIn === 'purposeVi'
    && rPurpose.policyByName?.[0]?.cumTu === 'chiếu sáng led',
  { level: rPurpose.policyLevel, policyByName: rPurpose.policyByName },
);

const rDiOt = buildTaxLookup('85131090', {
  origin: 'CN',
  name: 'Đèn xách tay dùng nguồn sáng đi-ốt phát quang (LED)',
});
check(
  '85131090 + "nguồn sáng đi-ốt phát quang (LED)": chuẩn hoá dấu gạch ngang và khớp QCVN 19:2025/BKHCN',
  rDiOt.policyLevel === 'NOTICE'
    && rDiOt.hasActionablePolicy === true
    && rDiOt.reviewByName === true
    && rDiOt.policyByName?.[0]?.ruleId === 'bkhcn-36-2026-den-led-qcvn19'
    && rDiOt.policyByName?.[0]?.cumTu === 'nguồn sáng đi ốt phát quang',
  rDiOt.policyByName,
);

const rMapDirect = mapTaxLookup('85131090', { productNameVi: 'Đèn học LED sạc USB' });
check(
  'mapTaxLookup trực tiếp 85131090 + "Đèn học LED sạc USB": bật NOTICE + reviewByName + cumTu="đèn học led"',
  rMapDirect.policyLevel === 'NOTICE'
    && rMapDirect.hasActionablePolicy === true
    && rMapDirect.reviewByName === true
    && rMapDirect.policyByName?.[0]?.cumTu === 'đèn học led',
  { level: rMapDirect.policyLevel, policyByName: rMapDirect.policyByName },
);

for (const [label, hs, name] of [
  ['đèn xách tay pin LED', '85131090', 'Đèn xách tay pin LED'],
  ['đèn xách tay dùng pin LED', '85131090', 'Đèn xách tay dùng pin LED chống nước'],
  ['đèn cầm tay pin LED', '85131090', 'Đèn cầm tay pin LED siêu sáng'],
]) {
  const rPinLed = buildTaxLookup(hs, { origin: 'CN', name });
  check(
    `${hs} + "${label}": phủ đủ ca có chữ pin chen giữa, bật NOTICE + reviewByName + 36/2026/TT-BKHCN`,
    rPinLed.policyLevel === 'NOTICE'
      && rPinLed.hasActionablePolicy === true
      && rPinLed.reviewByName === true
      && rPinLed.policyByName?.some((m) => m.ruleId === 'bkhcn-36-2026-den-led-qcvn19' && m.soHieu === '36/2026/TT-BKHCN')
      && (rPinLed.ministries || []).some((m) => m.code === 'BKHCN'),
    { level: rPinLed.policyLevel, reviewByName: rPinLed.reviewByName, policyByName: rPinLed.policyByName },
  );
}

const r94054290 = buildTaxLookup('94054290', { origin: 'CN', name: 'Đèn pha LED ngoài trời 100W' });
check(
  '94054290 (chưa gắn bảng 36/2026 trực tiếp) + "Đèn pha LED ngoài trời 100W": bật reviewByName và có BKHCN trong ministries',
  r94054290.reviewByName === true
    && r94054290.policyByName?.some((m) => m.ruleId === 'bkhcn-36-2026-den-led-qcvn19' && m.soHieu === '36/2026/TT-BKHCN')
    && (r94054290.ministries || []).some((m) => m.code === 'BKHCN'),
  { reviewByName: r94054290.reviewByName, policyByName: r94054290.policyByName, ministries: (r94054290.ministries || []).map((m) => m.code) },
);

// 3. Ca âm tính (không có tên LED hoặc ngoài chương)
const rNoName = buildTaxLookup('85131090', { origin: 'CN' });
check(
  '85131090 không truyền name/purpose: giữ nguyên NONE, hasActionablePolicy=false, reviewByName=false',
  rNoName.policyLevel === 'NONE'
    && rNoName.hasActionablePolicy === false
    && rNoName.reviewByName === false
    && !('policyByName' in rNoName),
  { level: rNoName.policyLevel, actionable: rNoName.hasActionablePolicy, reviewByName: rNoName.reviewByName },
);

const rIncandescent = buildTaxLookup('85131090', {
  origin: 'CN',
  name: 'Đèn pin bóng sợi đốt dùng pin khô',
});
check(
  '85131090 + "Đèn pin bóng sợi đốt dùng pin khô": không khớp LED, giữ NONE + reviewByName=false',
  rIncandescent.policyLevel === 'NONE'
    && rIncandescent.hasActionablePolicy === false
    && rIncandescent.reviewByName === false
    && !('policyByName' in rIncandescent),
  { level: rIncandescent.policyLevel, reviewByName: rIncandescent.reviewByName },
);

const rOtherChapter = matchPolicyByName({
  hs: '39269099',
  tariffNameVi: '- - Loại khác',
  productNameVi: 'Vỏ đèn LED bằng nhựa',
});
check(
  'chương ngoài 85/94 (39269099) dù có "đèn LED": không khớp bkhcn-36-2026-den-led-qcvn19',
  !rOtherChapter.some((m) => m.ruleId === 'bkhcn-36-2026-den-led-qcvn19'),
  rOtherChapter,
);

// 4. Ca loại trừ theo loaiTruCumTu
const rModCtrl = buildTaxLookup('85371019', {
  origin: 'CN',
  name: 'Module điều khiển tín hiệu chiếu sáng của đèn LED',
});
check(
  '85371019 + "Module điều khiển tín hiệu chiếu sáng của đèn LED": bị loại trừ, không gắn QCVN 19:2025/BKHCN',
  rModCtrl.reviewByName === false
    && !(rModCtrl.policyByName || []).some((m) => m.ruleId === 'bkhcn-36-2026-den-led-qcvn19'),
  { reviewByName: rModCtrl.reviewByName, policyByName: rModCtrl.policyByName },
);

const rBike = buildTaxLookup('85121000', {
  origin: 'CN',
  name: 'Đèn xe đạp LED',
});
check(
  '85121000 + "Đèn xe đạp LED": bị loại trừ, giữ NONE + reviewByName=false',
  rBike.policyLevel === 'NONE'
    && rBike.hasActionablePolicy === false
    && rBike.reviewByName === false
    && !('policyByName' in rBike),
  { level: rBike.policyLevel, reviewByName: rBike.reviewByName },
);

const exclCases = [
  ['màn hình LED', { hs: '85285910', productNameVi: 'Màn hình LED quảng cáo dùng nguồn sáng LED' }],
  ['mô-đun điều khiển (gạch ngang)', { hs: '85371099', productNameVi: 'Mô-đun điều khiển đèn LED thông minh' }],
  ['driver LED / bộ nguồn LED', { hs: '85044090', productNameVi: 'Driver LED cấp nguồn cho đèn LED' }],
  ['đèn ô tô', { hs: '85122099', productNameVi: 'Đèn ô tô dùng bóng đèn LED' }],
  ['đèn xe máy', { hs: '85122091', productNameVi: 'Đèn xe máy pha LED' }],
  ['đèn báo hiệu', { hs: '94054940', productNameVi: 'Đèn báo hiệu đèn LED cho nồi cơm điện' }],
  ['đèn khử trùng tia cực tím', { hs: '85394900', productNameVi: 'Đèn khử trùng tia cực tím nguồn sáng LED' }],
  ['bảng chỉ báo', { hs: '85312000', productNameVi: 'Bảng chỉ báo hiển thị đèn LED' }],
  ['phòng mổ trên mã chung', { hs: '94054290', productNameVi: 'Đèn LED dùng cho phòng mổ' }],
  ['cho xe đạp trên mã chung', { hs: '85131090', productNameVi: 'Đèn pin LED gắn cho xe đạp' }],
  ['cho ô tô trên mã chung', { hs: '94054290', productNameVi: 'Đèn LED lắp cho ô tô' }],
  ['biển hiệu trên mã chung', { hs: '94054290', productNameVi: 'Biển hiệu đèn LED hộp đèn' }],
  ['cây Nô-en trên mã chung', { hs: '94054290', productNameVi: 'Dây đèn LED trang trí cây Nô-en' }],
  ['mô-đun đèn LED trên 94054290', { hs: '94054290', productNameVi: 'Mô-đun đèn LED gắn tường' }],
  ['module LED trên 94054290', { hs: '94054290', productNameVi: 'Module LED chiếu sáng ngoài trời' }],
  ['bộ nguồn cho đèn LED trên mã chung', { hs: '94054290', productNameVi: 'Bộ nguồn cho đèn LED 12V 5A' }],
  ['bộ chuyển đổi nguồn cho đèn LED', { hs: '85044030', productNameVi: 'Bộ chuyển đổi nguồn cho đèn LED' }],
  ['pin cho đèn LED trên mã chung', { hs: '85131090', productNameVi: 'Pin cho đèn LED chiếu sáng' }],
];
for (const [label, input] of exclCases) {
  const m = matchPolicyByName(input);
  check(
    `loaiTruCumTu chặn "${label}" không gắn nhầm bkhcn-36-2026-den-led-qcvn19`,
    !m.some((x) => x.ruleId === 'bkhcn-36-2026-den-led-qcvn19'),
    m,
  );
}

// 4b. Ca loại trừ theo loaiTruMaHs (94053100, 94053900, 940550, 8504, 8506/8507, 8536, 8544, 9403, đèn phòng mổ, đèn xe cộ, bộ phận rời, biển hiệu)
const exclHsCases = [
  ['94053100 không truyền name', '94053100', {}],
  ['94053100 dây đèn LED cây Nô-en', '94053100', { name: 'Dây đèn LED trang trí cây Nô-en' }],
  ['94053900 dây đèn trang trí gắn LED', '94053900', { name: 'Bộ đèn trang trí cây Nô-en dùng đèn LED' }],
  ['94055090 đèn dầu không dùng điện kèm bóng LED giả cổ', '94055090', { name: 'Đèn trang trí không dùng điện kết hợp đèn LED' }],
  ['94051110 Đèn LED phòng mổ', '94051110', { name: 'Đèn LED phòng mổ' }],
  ['94052110 Đèn LED dùng cho phòng mổ', '94052110', { name: 'Đèn LED dùng cho phòng mổ' }],
  ['85044030 Bộ nguồn cho đèn LED', '85044030', { name: 'Bộ nguồn cho đèn LED 12V 5A' }],
  ['85044030 Bộ chuyển đổi nguồn cho đèn LED', '85044030', { name: 'Bộ chuyển đổi nguồn cho đèn LED' }],
  ['85065000 Pin sơ cấp lithium dùng cho đèn LED', '85065000', { name: 'Pin sơ cấp lithium dùng cho đèn LED' }],
  ['85076090 Pin sạc lithium cho đèn LED', '85076090', { name: 'Pin lithium dùng cho đèn LED' }],
  ['85121000 Đèn pha LED gắn xe đạp', '85121000', { name: 'Đèn pha LED gắn xe đạp' }],
  ['85122099 Đèn pha LED cho ô tô', '85122099', { name: 'Đèn pha LED cho ô tô' }],
  ['85366199 Đui đèn cho bóng đèn LED', '85366199', { name: 'Đui đèn cho bóng đèn LED' }],
  ['85366199 Đui đèn LED', '85366199', { name: 'Đui đèn LED E27' }],
  ['85399020 Đui bóng đèn LED dùng cho xe ô tô', '85399020', { name: 'Đui bóng đèn LED dùng cho xe ô tô' }],
  ['85444299 Dây cáp nguồn cho đèn LED', '85444299', { name: 'Dây cáp nguồn cho đèn LED' }],
  ['85139090 Vỏ nhựa đèn pin LED', '85139090', { name: 'Vỏ nhựa đèn pin LED' }],
  ['94036090 Tủ trưng bày bằng gỗ có gắn đèn LED', '94036090', { name: 'Tủ trưng bày bằng gỗ có gắn đèn LED' }],
  ['94054290 Mô-đun đèn LED gắn tường', '94054290', { name: 'Mô-đun đèn LED gắn tường' }],
  ['94056190 Biển hiệu quảng cáo đèn LED', '94056190', { name: 'Biển hiệu quảng cáo đèn LED' }],
];
for (const [label, hs, opts] of exclHsCases) {
  const r = buildTaxLookup(hs, { origin: 'CN', ...opts });
  const hasLedRule = (r.policyByName || []).some((m) => m.ruleId === 'bkhcn-36-2026-den-led-qcvn19');
  check(
    `loaiTruMaHs/loaiTruCumTu chặn "${label}": không gắn bkhcn-36-2026-den-led-qcvn19`,
    r.found === true && !hasLedRule && r.reviewByName === false,
    { hs, found: r.found, reviewByName: r.reviewByName, policyByName: r.policyByName },
  );
}

// 5. Khử trùng chỉ với listings HS8 đang hiệu lực cùng soHieu (94052190, 94051191, 94051199, 85395210, 85395290)
// và bảo toàn 90049010 cùng các mã chỉ có listing tiền tố HS4/HS6 (84261100, 38085220, 31024000)
const r94052190 = buildTaxLookup('94052190', { origin: 'CN', name: 'Đèn bàn LED' });
const lines36On9405 = (r94052190.policyLines || []).filter((l) => (l.source === 'oz-wiki-plhq' || l.source === 'name') && /36\/2026\/TT-BKHCN/.test(l.text || ''));
check(
  '94052190 + "Đèn bàn LED" (đã có 36/2026/TT-BKHCN HS8 trong listings): khử trùng sạch, reviewByName=false, chỉ đúng 1 dòng 36/2026 từ oz-wiki-plhq',
  r94052190.policyLevel === 'BLOCKING'
    && r94052190.hasActionablePolicy === true
    && r94052190.reviewByName === false
    && !('policyByName' in r94052190)
    && lines36On9405.length === 1
    && lines36On9405[0].source === 'oz-wiki-plhq',
  { reviewByName: r94052190.reviewByName, policyByName: r94052190.policyByName, lines36On9405 },
);

for (const [hs, name] of [
  ['85395210', 'Bóng đèn LED tích hợp 9W'],
  ['85395290', 'Đèn tuýp LED 18W'],
  ['94051191', 'Đèn rọi LED âm trần'],
  ['94051199', 'Đèn LED cố định gắn trần'],
]) {
  const r = buildTaxLookup(hs, { origin: 'CN', name });
  const lines36 = (r.policyLines || []).filter((l) => (l.source === 'oz-wiki-plhq' || l.source === 'name') && /36\/2026\/TT-BKHCN/.test(l.text || ''));
  check(
    `${hs} + "${name}" (đã có 36/2026/TT-BKHCN HS8 trong listings): khử trùng, không sinh dòng đôi`,
    r.policyLevel === 'BLOCKING'
      && r.reviewByName === false
      && !('policyByName' in r)
      && lines36.length === 1
      && lines36[0].source === 'oz-wiki-plhq',
    { reviewByName: r.reviewByName, lines36 },
  );
}

const r9004 = buildTaxLookup('90049010', { origin: 'CN' });
check(
  '90049010 (listings 19/2024/TT-BYT khác soHieu 05/2022/TT-BYT): giữ nguyên reviewByName=true và policyByName 05/2022/TT-BYT',
  r9004.reviewByName === true
    && r9004.policyByName?.length === 1
    && r9004.policyByName[0].soHieu === '05/2022/TT-BYT',
  { reviewByName: r9004.reviewByName, policyByName: r9004.policyByName },
);

for (const [hs, expectedDoc] of [
  ['84261100', '16/2026/TT-BNV'],
  ['84261920', '16/2026/TT-BNV'],
  ['84262000', '16/2026/TT-BNV'],
  ['84263000', '16/2026/TT-BNV'],
  ['38085220', '27/2026/TT-BNNMT'],
  ['31024000', '27/2026/TT-BNNMT'],
]) {
  const r = mapTaxLookup(hs);
  check(
    `khóa hồi quy ${hs} (listing chỉ khớp tiền tố HS4 ${expectedDoc}): giữ reviewByName=true và hasActionablePolicy=true`,
    r.reviewByName === true
      && r.hasActionablePolicy === true
      && (r.policyByName || []).some((m) => m.soHieu === expectedDoc),
    { hs, level: r.policyLevel, actionable: r.hasActionablePolicy, reviewByName: r.reviewByName, policyByName: r.policyByName },
  );
}

// 6. Quét toàn bộ mã Ch.85 và Ch.94 trong taxData (không truyền name/purpose): 0 / 1.023 báo động giả
let ch85Count = 0;
let ch94Count = 0;
const ch85LedHits = [];
const ch94LedHits = [];
for (const row of Object.values(taxData)) {
  const ch = row.hs.slice(0, 2);
  if (ch !== '85' && ch !== '94') continue;
  if (ch === '85') ch85Count += 1;
  else ch94Count += 1;
  const mapped = mapTaxRecord(row);
  const hit = (mapped.policyByName || []).find((m) => m.ruleId === 'bkhcn-36-2026-den-led-qcvn19');
  if (hit) {
    if (ch === '85') ch85LedHits.push({ hs: row.hs, vn: row.vn, cumTu: hit.cumTu });
    else ch94LedHits.push({ hs: row.hs, vn: row.vn, cumTu: hit.cumTu, level: mapped.policyLevel });
  }
}
check(
  `quét toàn bộ Ch.85 (${ch85Count} mã) + Ch.94 (${ch94Count} mã) không truyền name: 0 trên ${ch85Count + ch94Count} mã bị báo động giả bởi luật LED (gồm cả 94053100)`,
  ch85Count === 896
    && ch94Count === 127
    && ch85LedHits.length === 0
    && ch94LedHits.length === 0,
  { ch85Count, ch94Count, ch85LedHits, ch94LedHits },
);

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
