// Test mức chính sách (lib/policy-levels.js) — CEO 05/10/2026: dòng cư dân biên giới không
// được bật cờ; thủ tục thật (hợp quy, kiểm dịch, giấy phép) phải bật.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import { dongGoi } from './goi-so-tho.mjs';

const require = createRequire(import.meta.url);
const { classifyPolicy, levelOfLine } = require('../lib/policy-levels');
const { mapTaxLookup, mapTaxRecord } = require('../lib/tax-mapper');
const { buildTaxLookup } = require('../lib/tax-lookup');
const { buildDeclarationOptions } = require('../lib/declaration-options');
const { getEnrichedForHs } = require('../lib/enriched-data');
const { theoMaHs } = require('../lib/substance-duties');
const tax = require('../data/tax.json');
const taxEnriched = require('../data/tax-enriched.json');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};
const lv = (t) => levelOfLine(t).level;

check('cư dân biên giới → INFO', lv('Hàng hóa được nhập khẩu dưới hình thức mua bán, trao đổi của cư dân biên giới (42/2019/TT-BCT & 34/2025/TT-BCT )') === 'INFO');
check('cắt giảm KTCN → INFO', lv('DM mặt hàng đã được cắt giảm kiểm tra chuyên ngành (765/QĐ-BCT ngày 29/03/2019)') === 'INFO');
check('không phải KTNN → INFO', lv('SPHH không phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)') === 'INFO');
check('phải/không phải KTNN → không coi là miễn', lv('SPHH phải/không phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)') !== 'INFO');
check('chỉ XK → INFO', lv('Cấm XK gỗ tròn, gỗ xẻ từ gỗ rừng tự nhiên trong nước (01/2024/TT-BNNPTNT M20)') === 'INFO');
check('XK + NK → không phải INFO', lv('Thuốc độc, NL độc làm thuốc XK, NK (09/2024/TT-BYT-DM1)') === 'BLOCKING');
check('hàng QSD → NOTICE', lv('Hàng tiêu dùng QSD cấp NK (08/2023/TT-BCT - PL1.I)') === 'NOTICE');
check('TNTX → NOTICE', lv('HH tạm ngừng KD TNTX CK (08/2023/TT-BCT - PL2)') === 'NOTICE');
check('cửa khẩu phụ → NOTICE', lv('DM HH mua bán, trao đổi qua cửa khẩu phụ, lối mở biên giới của thương nhân (42/2019/TT-BCT, 33/2025/TT-BCT)') === 'NOTICE');
check('chống bán phá giá → NOTICE', lv('Áp thuế CBPG Thép mạ (CN, KR) (2310/QĐ-BCT-2025)') === 'NOTICE');
check('hợp quy → BLOCKING', lv('SPHH lĩnh vực CNTT và VT bắt buộc phải chứng nhận hợp quy và công bố hợp quy (29/2025/TT-BKHCN-PL1)') === 'BLOCKING');
check('kiểm dịch → BLOCKING', lv('Kiểm dịch thực vật (01/2024/TT-BNNPTNT M9)') === 'BLOCKING');
check('nhóm 2 BKHCN → BLOCKING', lv('Hàng hóa nhóm 2 (2711/QĐ-BKHCN 2022)') === 'BLOCKING');
check('dòng lạ → NOTICE (sai an toàn)', lv('Dòng chính sách chưa có luật (00/0000/TT-XYZ)') === 'NOTICE');

const c = classifyPolicy('HH tạm ngừng KD TNTX CK (08/2023/TT-BCT - PL2); Hàng tiêu dùng QSD cấp NK (08/2023/TT-BCT - PL1.I)', {});
check('chỉ NOTICE → không bật cờ', c.policyLevel === 'NOTICE' && c.hasActionablePolicy === false);
check('cờ kiểm dịch do AI bóc (không căn cứ) KHÔNG tự nâng BLOCKING', classifyPolicy('', { requiresQuarantine: true }).hasActionablePolicy === false);
check('cờ từ bảng danh mục (listingDerived) nâng BLOCKING', classifyPolicy('', { requiresQuarantine: true, listingDerived: ['LISTING_KIEM_DICH_THUC_VAT'] }).hasActionablePolicy === true);
check('cs rỗng → NONE', classifyPolicy(null, null).policyLevel === 'NONE');

const sock = mapTaxLookup('85366932');
check('/api/tax 85366932: INFO, không bật cờ, giữ hasPolicyWarning cũ', sock.policyLevel === 'INFO' && sock.hasActionablePolicy === false && sock.hasPolicyWarning === true && sock.policyLines.every((l) => l.level === 'INFO'));

// Bảng danh mục oz-wiki (hsListings) → mức + cờ (05/10/2026: 8536.69.99 có trong 36/2026 mà không bật cờ)
const { listingLines } = require('../lib/policy-levels');
const L = (o) => ({ soHieu: '36/2026/TT-BKHCN', active: true, match: { level: 'HS8', code: '85366999' }, loaiTacDong: 'CONG_BO_HOP_QUY', mucRuiRo: 'TRUNG_BINH', ...o });
const c1 = classifyPolicy('Hàng hóa … cư dân biên giới (42/2019/TT-BCT & 34/2025/TT-BCT )', {}, [L({})]);
check('danh mục khớp 8 số: công bố hợp quy → BLOCKING, bật cờ', c1.policyLevel === 'BLOCKING' && c1.hasActionablePolicy && c1.policyLines[0].text.includes('Phải công bố hợp quy (rủi ro trung bình) — 36/2026/TT-BKHCN'), JSON.stringify(c1.policyLines[0]));
check('danh mục khớp theo nhóm 4/6 số → chỉ Lưu ý', classifyPolicy('', {}, [L({ match: { level: 'HS4', code: '8536' } })]).policyLevel === 'NOTICE');
check('danh mục hết hiệu lực → bỏ', classifyPolicy('', {}, [L({ active: false })]).policyLines.length === 0);
check('cấm nhập chỉ hàng đã qua sử dụng → Lưu ý', classifyPolicy('', {}, [L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'Chỉ cấm hàng ĐÃ QUA SỬ DỤNG' })]).policyLevel === 'NOTICE');
{
  const qsdExact = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'Chỉ áp dụng đối với hàng tiêu dùng đã qua sử dụng', soHieu: '48/2026/TT-BCT', mucRuiRo: null })]);
  check(
    'nhãn CAM_NHAP_KHAU + QSD (khớp 8 số) nói rõ hàng đã qua sử dụng',
    qsdExact[0]?.text === 'Cấm nhập khẩu hàng đã qua sử dụng — 48/2026/TT-BCT',
    JSON.stringify(qsdExact[0]?.text),
  );
  const qsdPrefix = listingLines([L({
    loaiTacDong: 'CAM_NHAP_KHAU',
    dieuKien: 'Chỉ áp dụng đối với hàng tiêu dùng đã qua sử dụng',
    soHieu: '48/2026/TT-BCT',
    mucRuiRo: null,
    match: { level: 'HS4', code: '8516' },
  })]);
  check(
    'nhãn CAM_NHAP_KHAU + QSD (khớp nhóm) nói rõ hàng đã qua sử dụng',
    qsdPrefix[0]?.text === 'Có thể: cấm nhập khẩu hàng đã qua sử dụng — 48/2026/TT-BCT',
    JSON.stringify(qsdPrefix[0]?.text),
  );
  const camThuong = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: '', soHieu: '99/2099/TT-XYZ', mucRuiRo: null })]);
  check(
    'nhãn CAM_NHAP_KHAU không điều kiện QSD giữ nguyên',
    camThuong[0]?.text === 'Cấm nhập khẩu — 99/2099/TT-XYZ',
    JSON.stringify(camThuong[0]?.text),
  );
}
{
  // QT 25/11: bảng nguồn ghi CAM_NHAP_KHAU cho văn bản chỉ tạm ngừng tạm nhập tái xuất / cấm có điều kiện / hạn ngạch.
  const tn = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: null, soHieu: '18/2024/TT-BCT', mucRuiRo: null, ten: 'Quy định về danh mục phế liệu tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu' })]);
  check('tạm ngừng TNTX → Thông tin, không nói "Cấm nhập khẩu"', tn[0]?.level === 'INFO' && !/cấm nhập/i.test(tn[0]?.text), JSON.stringify(tn[0]));
  const tq = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'Chỉ áp dụng đối với hàng hóa đã qua sử dụng', soHieu: '18/2024/TT-BCT', mucRuiRo: null, ten: 'Quy định về danh mục phế liệu tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu' })]);
  check('tạm ngừng TNTX kèm điều kiện hàng cũ → vẫn không nói "Cấm nhập khẩu"', tq[0]?.level === 'INFO' && !/cấm nhập/i.test(tq[0]?.text), JSON.stringify(tq[0]));
  const tk = listingLines([L({ loaiTacDong: 'KHAC', dieuKien: 'Tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu phế liệu (không phải cấm nhập khẩu)', soHieu: '18/2024/TT-BCT', mucRuiRo: null })]);
  check('nguồn đã sửa sang KHAC → vẫn nhãn "Tạm ngừng…", mức Thông tin', tk[0]?.level === 'INFO' && /^Tạm ngừng kinh doanh tạm nhập/.test(tk[0]?.text), JSON.stringify(tk[0]));
  const tp = listingLines([L({ loaiTacDong: 'KHAC', dieuKien: 'Tạm ngừng kinh doanh tạm nhập, tái xuất', soHieu: '18/2024/TT-BCT', mucRuiRo: null, match: { level: 'HS4', code: '2520' } })]);
  check('khớp theo nhóm → giữ chữ "Có thể"', /^Có thể: tạm ngừng/.test(tp[0]?.text || ''), JSON.stringify(tp[0]));
  const kh = listingLines([L({ loaiTacDong: 'KHAC', dieuKien: null, soHieu: '292/2026/NĐ-CP', mucRuiRo: null })]);
  check('CA NGƯỢC: KHAC không phải tạm ngừng TNTX → vẫn "Danh mục liên quan"', /^Danh mục liên quan/.test(kh[0]?.text || ''), JSON.stringify(kh[0]));
  const kc = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'Chỉ áp dụng đối với kim cương thô xung đột', mucRuiRo: null })]);
  check('cấm chỉ cho một loại trong mã → Lưu ý kèm điều kiện', kc[0]?.level === 'NOTICE' && /có điều kiện \(Chỉ áp dụng/.test(kc[0]?.text), JSON.stringify(kc[0]));
  const hai = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'Chỉ áp dụng đối với loại A', mucRuiRo: null }), L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: '', mucRuiRo: null })]);
  check('cấm có điều kiện không nuốt lệnh cấm vô điều kiện cùng văn bản', hai.some((x) => x.level === 'BLOCKING') && hai.length === 2, JSON.stringify(hai));
  const hn = listingLines([L({ loaiTacDong: 'GIAY_PHEP', dieuKien: 'Hạn ngạch thuế quan nhập khẩu theo cam kết WTO', mucRuiRo: null })]);
  check('hạn ngạch thuế quan → Lưu ý, không phải "Phải có giấy phép"', hn[0]?.level === 'NOTICE' && hn[0]?.flag === null && /hạn ngạch/.test(hn[0]?.text), JSON.stringify(hn[0]));
  const qs = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'cấm xuất khẩu, cấm nhập khẩu; chỉ áp dụng loại chuyên dùng quân sự (Mục I.1, II.1 Phụ lục I NĐ 292/2026/NĐ-CP)', soHieu: '292/2026/NĐ-CP', mucRuiRo: null })]);
  check('cấm kèm điều kiện "chỉ áp dụng…" không ở mức chắc chắn, đọc điều kiện thành Có thể', qs[0]?.level === 'NOTICE' && qs[0]?.flag === null && qs[0]?.canDoiChieuTenHang === true && /^Có thể: cấm nhập khẩu \(chỉ khi hàng là loại chuyên dùng quân sự\)/.test(qs[0]?.text || ''), JSON.stringify(qs[0]));
  const qsChan = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: 'cấm xuất khẩu, cấm nhập khẩu; vũ khí quân sự, không kể nhóm 8710.00.00 và 9302.00.00', soHieu: '292/2026/NĐ-CP', mucRuiRo: null })]);
  check('CA NGƯỢC: cấm vũ khí quân sự không có "chỉ áp dụng…" vẫn BLOCKING', qsChan[0]?.level === 'BLOCKING' && /^Cấm nhập khẩu — 292\/2026/.test(qsChan[0]?.text || ''), JSON.stringify(qsChan[0]));
  for (const maCamCoDk of ['88024010', '93063020']) {
    const r = mapTaxLookup(maCamCoDk);
    const dong292 = r.policyLines.find((l) => l.soHieu === '292/2026/NĐ-CP' && l.rule === 'LISTING_CAM_NHAP_KHAU');
    check(`${maCamCoDk} (${r.hsCode}): dòng 292/2026 là NOTICE Có thể (chỉ khi hàng là…)`, dong292?.level === 'NOTICE' && /^Có thể: cấm nhập khẩu \(chỉ khi hàng là /.test(dong292?.text || ''), JSON.stringify(dong292));
  }
  const ca9301 = mapTaxLookup('93019000');
  check('93019000 giữ Cấm nhập khẩu BLOCKING ở 292/2026', ca9301.policyLines.some((l) => l.soHieu === '292/2026/NĐ-CP' && l.level === 'BLOCKING' && /^Cấm nhập khẩu/.test(l.text)), JSON.stringify(ca9301.policyLines));
  for (const maCaNgu of ['03034910', '03034990']) {
    const r = mapTaxLookup(maCaNgu);
    check(`${maCaNgu} (cá ngừ đông lạnh, AHTN cũ 03034900 → 030349): giữ cả kiểm dịch động vật lẫn ATTP ở mức BLOCKING`, r.policyLevel === 'BLOCKING' && r.warnings?.requiresQuarantine === true && r.warnings?.requiresInspection === true && r.policyLines.some((l) => l.rule === 'LISTING_KIEM_DICH_DONG_VAT' && l.level === 'BLOCKING') && r.policyLines.some((l) => l.rule === 'LISTING_KIEM_TRA_ATTP' && l.level === 'BLOCKING'), JSON.stringify([r.policyLevel, r.warnings, r.policyLines]));
  }
}
check('cắt giảm kiểm tra → Thông tin', classifyPolicy('', {}, [L({ loaiTacDong: 'CAT_GIAM_KIEM_TRA' })]).policyLevel === 'INFO');
check('trùng văn bản+thủ tục: bỏ dòng khớp nhóm khi đã khớp 8 số', listingLines([L({}), L({ match: { level: 'HS6', code: '853669' } })]).length === 1);
check('cờ: hợp quy → requiresInspection', listingLines([L({})])[0].flag === 'requiresInspection');
const s99Empty = mapTaxLookup('85366999');
check('/api/tax 85366999 (không tên hàng): NOTICE, chuyên viên phải xem, chưa requiresInspection (danh mục hẹp 36/2026)', s99Empty.policyLevel === 'NOTICE' && s99Empty.reviewByName === true && s99Empty.warnings?.requiresInspection === false, JSON.stringify([s99Empty.policyLevel, s99Empty.warnings?.requiresInspection]));
const s99 = mapTaxLookup('85366999', { productNameVi: 'Ổ cắm điện dùng trong gia đình 16A' });
check('/api/tax 85366999 (đúng tên hàng ổ cắm điện gia đình): BLOCKING + requiresInspection (36/2026)', s99.policyLevel === 'BLOCKING' && s99.hasActionablePolicy && s99.warnings?.requiresInspection === true, JSON.stringify([s99.policyLevel, s99.warnings?.requiresInspection]));

const g = mapTaxLookup('25041000');
check('cờ AI không căn cứ (than chì, tiêu chuẩn XK) bị gỡ, ghi flagsWithoutBasis', g.hasActionablePolicy === false && g.warnings?.requiresInspection === false && (g.warnings?.flagsWithoutBasis || []).includes('requiresInspection'), JSON.stringify([g.policyLevel, g.warnings?.flagsWithoutBasis]));
check('dòng cs lặp nguyên văn chỉ giữ một', classifyPolicy('Mỹ phẩm XK, NK (09/2024/TT-BYT-DM14); Mỹ phẩm XK, NK (09/2024/TT-BYT-DM14)*', {}).policyLines.length === 1);

// Dòng mới từ biểu thuế 2026.04.05 (cột cs cập nhật 17/10/2026)
check('TNKS PL1 NĐ 181/2025 → INFO (thuế GTGT, không phải thủ tục)', levelOfLine('TNKS khai thác chưa chế biến thành SP khác (181/2025/NĐ-CP PL1)').rule === 'VAT_RESOURCE_LIST');
check('TNKS PL2 NĐ 181/2025 → INFO', levelOfLine('TNKS khai thác đã chế biến thành SP khác (181/2025/NĐ-CP PL2)').level === 'INFO');
check('khoáng sản làm VLXD 04/2021/TT-BXD → INFO (xuất khẩu)', levelOfLine('Khoáng sản làm VLXD (04/2021/TT-BXD)').rule === 'EXPORT_MINERAL_LIST');
check('DM khoáng sản XK 45/2023/TT-BCT (có chữ NK) → INFO, không BLOCKING', levelOfLine('DM chủng loại và tiêu chuẩn khoáng sản XK có nguồn gốc trong nước/NK (45/2023/TT-BCT-PL1/PL2)').level === 'INFO');
check('khai báo HC NK qua CTT 1CQG → BLOCKING', levelOfLine('Khai báo HC NK trước khi TQ qua CTT 1CQG (Đ6-NĐ26)').rule === 'CHEMICAL_DECLARATION');
check('HC cấm ĐTKD → BLOCKING', levelOfLine('HC cấm ĐTKD theo QĐ của Luật Đầu tư (Đ5.5 NĐ26)').rule === 'CHEMICAL_BANNED');

// Toàn biểu thuế: dòng nào cũng có mức; số dòng chưa phân loại phải nhỏ (rà luật khi tăng).
let total = 0;
let unclassified = 0;
for (const r of Object.values(tax)) {
  for (const l of classifyPolicy(r.cs, null).policyLines) {
    total += 1;
    if (l.rule === 'UNCLASSIFIED') unclassified += 1;
  }
}
check(`toàn biểu thuế: chưa phân loại ${unclassified}/${total} < 1%`, total > 10000 && unclassified / total < 0.01);

// #1143: dòng cs trích dẫn văn bản đã bị thay thế → hạ INFO kèm ghi chú (không cờ đỏ theo luật chết)
const csKinh = classifyPolicy('SPHH phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)', {});
const dlKinh = csKinh.policyLines.find((l) => l.rule === 'CS_VB_HET_HIEU_LUC');
check('#1143 kính 90049050: dòng 01/2021/TT-BLĐTBXH hạ INFO + ghi thay bởi 16/2026/TT-BNV',
  dlKinh && dlKinh.level === 'INFO' && /16\/2026\/TT-BNV/.test(dlKinh.text) && /hết hiệu lực/.test(dlKinh.text),
  JSON.stringify(csKinh.policyLines.map((l) => [l.level, l.text])));
check('#1143 kính: policyLevel không còn BLOCKING khi chỉ có dòng này', csKinh.policyLevel !== 'BLOCKING');

const csCntt = classifyPolicy('SPHH lĩnh vực CNTT và VT bắt buộc phải chứng nhận hợp quy và công bố hợp quy (29/2025/TT-BKHCN-PL1)', {});
const dlCntt = csCntt.policyLines.find((l) => l.rule === 'CS_VB_HET_HIEU_LUC');
check('#1143 90278990: 29/2025/TT-BKHCN (gộp vào 36/2026) hạ INFO + ghi thay thế',
  dlCntt && dlCntt.level === 'INFO' && /36\/2026\/TT-BKHCN/.test(dlCntt.text));

check('#1143: VB còn sống (15/2024/TT-BYT) KHÔNG bị hạ — vẫn CONTROL BLOCKING',
  classifyPolicy('Phải kiểm tra an toàn thực phẩm nhập khẩu (15/2024/TT-BYT)', {}).policyLines[0].level === 'BLOCKING');

// #1830 Bước 6 (Điểm 1 & Điểm 2): xóa mâu thuẫn 367 mã hóa chất rỗng cột cs + khóa warnings.severity theo mức chính sách.
{
  const m2905 = mapTaxLookup('29051100');
  check(
    '#1830 29051100 (metanol): policyStatus=NOT_RECORDED, policyLevel=INFO, hasActionablePolicy=false',
    m2905.policyStatus === 'NOT_RECORDED' && m2905.policyLevel === 'INFO' && m2905.hasActionablePolicy === false,
    JSON.stringify([m2905.policyStatus, m2905.policyLevel, m2905.hasActionablePolicy]),
  );
  check(
    '#1830 29051100: policyBasisReview=OUTDATED_BASIS và legalBasisRegistry.counts.expired === 2',
    m2905.policyBasisReview?.status === 'OUTDATED_BASIS'
      && m2905.legalBasisRegistry?.counts?.total === 2
      && m2905.legalBasisRegistry?.counts?.expired === 2,
    JSON.stringify([m2905.policyBasisReview?.status, m2905.legalBasisRegistry?.counts]),
  );
  check(
    '#1830 29051100: warnings.severity=LOW (từ HIGH), orphanedFromTariffCs=true, legalCitations & legalDocs đủ 2 văn bản hết hiệu lực',
    m2905.warnings?.severity === 'LOW'
      && m2905.warnings?.rawSeverityBeforeGate === 'HIGH'
      && m2905.warnings?.orphanedFromTariffCs === true
      && m2905.warnings?.enrichmentStatus === 'AI_CHUA_KIEM_COT_CS_TRONG'
      && m2905.warnings?.legalCitations?.length === 2
      && m2905.warnings.legalCitations.every((c) => c.registryStatus === 'HET_HIEU_LUC' && c.expiredFrom === '2026-01-17' && (c.replacedBy || []).includes('26/2026/NĐ-CP'))
      && (m2905.warnings?.legalDocs || []).every((d) => d.registryStatus === 'HET_HIEU_LUC' && d.expiredFrom === '2026-01-17' && (d.replacedBy || []).includes('26/2026/NĐ-CP'))
      && !('rawText' in m2905.warnings),
    JSON.stringify({
      sev: m2905.warnings?.severity,
      rawSev: m2905.warnings?.rawSeverityBeforeGate,
      orph: m2905.warnings?.orphanedFromTariffCs,
      cites: m2905.warnings?.legalCitations?.length,
    }),
  );
  check(
    '#1830 29051100: warnings.summary đã thay bằng câu chuẩn dẫn 26/2026/NĐ-CP và bỏ rawSummaryBeforeGate',
    !('rawSummaryBeforeGate' in (m2905.warnings || {}))
      && /26\/2026\/NĐ-CP/.test(m2905.warnings?.summary || '')
      && /hết hiệu lực/.test(m2905.warnings?.summary || '')
      && /mã CAS/.test(m2905.warnings?.summary || ''),
    JSON.stringify(m2905.warnings?.summary),
  );
  check(
    '#1830 29051100: nghiaVuHoaChatTheoMa = CHUA_RO_THEO_MA_HS_CAN_TRA_THEO_CHAT_CAS kèm căn cứ 26/2026/NĐ-CP',
    m2905.nghiaVuHoaChatTheoMa?.trangThai === 'CHUA_RO_THEO_MA_HS_CAN_TRA_THEO_CHAT_CAS'
      && (m2905.nghiaVuHoaChatTheoMa?.canCuHienHanh || []).includes('26/2026/NĐ-CP')
      && (m2905.nghiaVuHoaChatTheoMa?.vanBanCuHetHieuLuc || []).includes('82/2022/NĐ-CP')
      && (m2905.nghiaVuHoaChatTheoMa?.vanBanCuHetHieuLuc || []).includes('113/2017/NĐ-CP')
      && m2905.nghiaVuHoaChatTheoMa?.hetHieuLucTu === '2026-01-17',
    JSON.stringify(m2905.nghiaVuHoaChatTheoMa),
  );

  const m3926 = mapTaxLookup('39269099');
  check(
    '#1830 39269099: NOTICE + hasActionablePolicy=false khóa warnings.severity=LOW (hết HIGH mâu thuẫn), không gắn hóa chất',
    m3926.policyLevel === 'NOTICE'
      && m3926.hasActionablePolicy === false
      && m3926.warnings?.severity === 'LOW'
      && m3926.warnings?.rawSeverityBeforeGate === 'HIGH'
      && m3926.nghiaVuHoaChatTheoMa === undefined,
    JSON.stringify({
      level: m3926.policyLevel,
      act: m3926.hasActionablePolicy,
      sev: m3926.warnings?.severity,
      rawSev: m3926.warnings?.rawSeverityBeforeGate,
      chem: m3926.nghiaVuHoaChatTheoMa,
    }),
  );

  const m3304 = mapTaxLookup('33049930');
  check(
    '#1830 33049930 (âm tính BLOCKING thật): giữ nguyên warnings.severity=MEDIUM, không rawSeverityBeforeGate, không gắn hóa chất',
    m3304.policyLevel === 'BLOCKING'
      && m3304.hasActionablePolicy === true
      && m3304.warnings?.severity === 'MEDIUM'
      && m3304.warnings?.rawSeverityBeforeGate === undefined
      && m3304.nghiaVuHoaChatTheoMa === undefined,
    JSON.stringify({
      level: m3304.policyLevel,
      act: m3304.hasActionablePolicy,
      sev: m3304.warnings?.severity,
      rawSev: m3304.warnings?.rawSeverityBeforeGate,
    }),
  );

  // Tiền chất trong data/substance-duties.json: mã rỗng cs có 28/2026/NĐ-CP, mã có cs (09/2024/TT-BYT), và nhánh thuần substance-duties
  for (const hs of ['28416100', '29152400']) {
    const rp = mapTaxLookup(hs);
    check(
      `#1830 tiền chất rỗng cs (${hs}): BLOCKING từ 28/2026/NĐ-CP giữ severity=MEDIUM, OUTDATED_BASIS, soChatThamChieu >= 1`,
      rp.policyStatus === 'NOT_RECORDED'
        && rp.policyLevel === 'BLOCKING'
        && rp.hasActionablePolicy === true
        && rp.policyBasisStatus === 'OUTDATED_BASIS'
        && rp.warnings?.orphanedFromTariffCs === true
        && rp.warnings?.severity === 'MEDIUM'
        && rp.nghiaVuHoaChatTheoMa?.trangThai === 'CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS'
        && rp.nghiaVuHoaChatTheoMa?.soChatThamChieu >= 1,
      JSON.stringify({ hs, sev: rp.warnings?.severity, chem: rp.nghiaVuHoaChatTheoMa?.trangThai }),
    );
  }
  for (const hs of ['29394100', '29394200', '29394900']) {
    const rp = mapTaxLookup(hs);
    check(
      `#1830 tiền chất có cs (${hs}): RECORDED + BLOCKING + CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS + soChatThamChieu >= 1`,
      rp.policyStatus === 'RECORDED'
        && rp.policyLevel === 'BLOCKING'
        && rp.hasActionablePolicy === true
        && rp.nghiaVuHoaChatTheoMa?.trangThai === 'CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS'
        && rp.nghiaVuHoaChatTheoMa?.soChatThamChieu >= 1,
      JSON.stringify({ hs, status: rp.policyStatus, chem: rp.nghiaVuHoaChatTheoMa?.trangThai }),
    );
  }
  const synPrecursor = mapTaxRecord({ hs: '28070000', vn: 'Axit sunfuric', cs: '' });
  check(
    '#1830 nhánh tiền chất tham chiếu không có cs/listing (28070000): CO_TIEN_CHAT_THAM_CHIEU_THEO_CHAT',
    synPrecursor.policyStatus === 'NOT_RECORDED'
      && synPrecursor.hasActionablePolicy === false
      && synPrecursor.nghiaVuHoaChatTheoMa?.trangThai === 'CO_TIEN_CHAT_THAM_CHIEU_THEO_CHAT'
      && synPrecursor.nghiaVuHoaChatTheoMa?.soChatThamChieu === 1
      && (synPrecursor.nghiaVuHoaChatTheoMa?.canCuHienHanh || []).includes('26/2026/NĐ-CP'),
    JSON.stringify(synPrecursor.nghiaVuHoaChatTheoMa),
  );

  // Quét toàn biểu 11.871 mã: 367 mã orphan, 0 mâu thuẫn severity khi hasActionablePolicy=false, 0 mã BLOCKING bị hạ severity
  let allCount = 0;
  let orphanCount = 0;
  let orphanBadBasis = 0;
  let orphanBadFlag = 0;
  let orphanBadChem = 0;
  let orphanNonBlockingBadSev = 0;
  let orphanBlockingBadSev = 0;
  let orphanNonBlockingCount = 0;
  let orphanBlockingCount = 0;
  const chanKhongGoc = [];
  let sevConflictCount = 0;
  let blockingDowngradedCount = 0;
  let statusMismatchCount = 0;
  let chemLeakCount = 0;
  let orphanInspectionTypesCount = 0;
  let orphanLicenseTypesCount = 0;
  let usedBeforeNewCount = 0;
  let tntxBeforeNormalOrUsedCount = 0;
  let tntxNoticeTopCount = 0;
  const USED_CHECK_RE = /(?<![\p{L}\p{N}])(?:đã\s+qua\s+sử\s+dụng|qua\s+sử\s+dụng|hàng\s+cũ|qsd|dqsd)(?![\p{L}\p{N}])/iu;
  const TNTX_CHECK_RE = /(?:tạm\s+ngừng|cấm)\s*(?:hoạt\s+động\s*)?(?:kd\s*|kinh\s+doanh\s*)?(?:tntx|tạm\s+nhập\s*[,–-]?\s*tái\s+xuất)/iu;
  const isTntxLine = (l) => l.rule === 'TEMP_IMPORT_REEXPORT'
    || TNTX_CHECK_RE.test(l.text || '')
    || TNTX_CHECK_RE.test(l.reasonVi || '');
  const isUsedOnlyLine = (l) => !isTntxLine(l) && (
    l.rule === 'USED_GOODS_ONLY'
    || (USED_CHECK_RE.test(l.text || '') && !/mới/iu.test(l.text || ''))
    || /Điều\s+kiện:[^.]*(?:qua\s+sử\s+dụng|hàng\s+cũ|qsd)/iu.test(l.reasonVi || '')
  );

  for (const r of Object.values(tax)) {
    allCount += 1;
    const mapped = mapTaxRecord(r);
    const hasCs = Boolean(String(r.cs || '').trim());
    const expectedStatus = hasCs ? 'RECORDED' : 'NOT_RECORDED';
    if (mapped.policyStatus !== expectedStatus) statusMismatchCount += 1;
    if (mapped.warnings?.requiresInspection === false && Array.isArray(mapped.warnings?.inspectionTypes) && mapped.warnings.inspectionTypes.length > 0) {
      orphanInspectionTypesCount += 1;
    }
    if (mapped.warnings?.requiresLicense === false && Array.isArray(mapped.warnings?.licenseTypes) && mapped.warnings.licenseTypes.length > 0) {
      orphanLicenseTypesCount += 1;
    }
    const topLine = (mapped.policyLines || []).find((l) => l.level === mapped.policyLevel);
    if (mapped.policyLevel === 'NOTICE' && topLine && isTntxLine(topLine)) tntxNoticeTopCount += 1;
    for (const lv of ['BLOCKING', 'NOTICE', 'INFO']) {
      const sub = (mapped.policyLines || []).filter((l) => l.level === lv);
      let maxBac = -1;
      for (const l of sub) {
        const bac = isTntxLine(l) ? 2 : (isUsedOnlyLine(l) ? 1 : 0);
        if (bac < maxBac) {
          if (maxBac === 2) tntxBeforeNormalOrUsedCount += 1;
          else usedBeforeNewCount += 1;
          break;
        }
        maxBac = bac;
      }
    }

    const enr = getEnrichedForHs(r.hs);
    const rawText = enr?.warnings?.rawText;
    if (!hasCs && rawText && String(rawText).trim()) {
      orphanCount += 1;
      if (mapped.policyBasisStatus !== 'OUTDATED_BASIS') orphanBadBasis += 1;
      if (mapped.warnings?.orphanedFromTariffCs !== true || mapped.warnings?.enrichmentStatus !== 'AI_CHUA_KIEM_COT_CS_TRONG') {
        orphanBadFlag += 1;
      }
      if (!mapped.nghiaVuHoaChatTheoMa) orphanBadChem += 1;
      if (mapped.policyLevel !== 'BLOCKING') {
        orphanNonBlockingCount += 1;
        if (mapped.warnings?.severity !== 'LOW') orphanNonBlockingBadSev += 1;
      } else {
        orphanBlockingCount += 1;
        if (!mapped.policyLines.some((l) => l.level === 'BLOCKING' && (l.source === 'name' || dongGoi(r.hs, l.loaiTacDong).some((g) => g.soHieu === l.soHieu)))) chanKhongGoc.push(r.hs);
        if (mapped.warnings?.severity === 'LOW' || mapped.warnings?.rawSeverityBeforeGate) orphanBlockingBadSev += 1;
      }
    }

    if (mapped.hasActionablePolicy === false && ['CRITICAL', 'HIGH', 'MEDIUM'].includes(mapped.warnings?.severity)) {
      sevConflictCount += 1;
    }
    if (mapped.policyLevel === 'BLOCKING' && mapped.warnings?.rawSeverityBeforeGate) {
      blockingDowngradedCount += 1;
    }
    const ch = r.hs.slice(0, 2);
    const expectedChemScope = ['28', '29', '38'].includes(ch)
      || theoMaHs(r.hs).length > 0
      || (!hasCs && /(?:113\/2017|82\/2022|26\/2026)\/N[ĐD]-CP/i.test(rawText || ''));
    if (Boolean(mapped.nghiaVuHoaChatTheoMa) !== expectedChemScope) chemLeakCount += 1;
  }

  check(
    `#1830 toàn biểu ${allCount} mã: đủ 367/367 mã orphan có OUTDATED_BASIS, orphanedFromTariffCs và nghiaVuHoaChatTheoMa`,
    allCount === 11871
      && orphanCount === 367
      && orphanBadBasis === 0
      && orphanBadFlag === 0
      && orphanBadChem === 0,
    JSON.stringify({ allCount, orphanCount, orphanBadBasis, orphanBadFlag, orphanBadChem }),
  );
  check(
    // Bao nhiêu mã bị chặn là do gói sổ (46, rồi 64 khi sổ có bảng 01/2022/TT-BTNMT, 119/2025/NĐ-CP) nên không ghim; mã nào chặn thì phải có dòng đúng 8 số của bảng, hoặc dòng khớp theo tên.
    `#1830 toàn biểu: ${orphanNonBlockingCount} mã orphan không BLOCKING có severity=LOW; ${orphanBlockingCount} mã orphan BLOCKING giữ nguyên severity, mã nào cũng có dòng gốc`,
    orphanNonBlockingCount + orphanBlockingCount === orphanCount
      && orphanNonBlockingCount > 0
      && orphanNonBlockingBadSev === 0
      && orphanBlockingCount > 0
      && orphanBlockingBadSev === 0
      && chanKhongGoc.length === 0,
    JSON.stringify({ orphanNonBlockingCount, orphanNonBlockingBadSev, orphanBlockingCount, orphanBlockingBadSev, chanKhongGoc }),
  );
  check(
    '#1830 toàn biểu 11.871 mã: 0 mã hasActionablePolicy=false có warnings.severity ở mức CRITICAL/HIGH/MEDIUM',
    sevConflictCount === 0,
    JSON.stringify({ sevConflictCount }),
  );
  check(
    '#1830 toàn biểu 11.871 mã: 0 mã BLOCKING bị hạ severity, 0 lệch policyStatus, 0 gắn oan nghiaVuHoaChatTheoMa',
    blockingDowngradedCount === 0 && statusMismatchCount === 0 && chemLeakCount === 0,
    JSON.stringify({ blockingDowngradedCount, statusMismatchCount, chemLeakCount }),
  );
  check(
    '#3146 toàn biểu 11.871 mã: 0 mã requiresInspection=false còn inspectionTypes, 0 mã requiresLicense=false còn licenseTypes, 0 mã hàng cũ đứng trước hàng mới cùng mức, 0 mã TNTX đứng trước dòng nhập khẩu thường/hàng cũ cùng mức',
    orphanInspectionTypesCount === 0
      && orphanLicenseTypesCount === 0
      && usedBeforeNewCount === 0
      && tntxBeforeNormalOrUsedCount === 0,
    JSON.stringify({ orphanInspectionTypesCount, orphanLicenseTypesCount, usedBeforeNewCount, tntxBeforeNormalOrUsedCount, tntxNoticeTopCount }),
  );
}

// #3146 Mục 3a & 3b: thứ tự policyLines hàng mới vs hàng đã qua sử dụng (87046029) & xóa inspectionTypes mồ côi + summary sai (87091100)
{
  const new8704 = buildTaxLookup('87046029', { origin: 'CN', name: 'Xe tự hành AGV dùng pin, mới 100 phần trăm' });
  const newNotice = (new8704.policyLines || []).filter((l) => l.level === 'NOTICE');
  const declNew8704 = buildDeclarationOptions({
    top: { hs: '87046029', confidence: 80, reason: 'Xe tự hành AGV chạy điện' },
    origin: 'CN',
    dossier: { product: { nameVi: 'Xe tự hành AGV dùng pin, mới 100 phần trăm' }, decision: 'CHOT' },
  });
  check(
    '#3146 Mục 3a (87046029 hàng mới): 49/2026/TT-BXD đứng trước 48/2026/TT-BCT và declarationOptions chọn 49/2026/TT-BXD',
    newNotice[0]?.soHieu === '49/2026/TT-BXD'
      && newNotice[1]?.soHieu === '48/2026/TT-BCT'
      && /49\/2026\/TT-BXD/.test(declNew8704[0]?.coChinhSach?.lineVi || ''),
    JSON.stringify({ top2: newNotice.slice(0, 2).map((x) => x.soHieu), lineVi: declNew8704[0]?.coChinhSach?.lineVi }),
  );

  const def8704 = buildTaxLookup('87046029', { origin: 'CN' });
  const defNotice = (def8704.policyLines || []).filter((l) => l.level === 'NOTICE');
  check(
    '#3146 Mục 3a (87046029 mặc định không nêu hàng cũ): 49/2026/TT-BXD đứng trước 48/2026/TT-BCT',
    defNotice[0]?.soHieu === '49/2026/TT-BXD' && defNotice[1]?.soHieu === '48/2026/TT-BCT',
    JSON.stringify(defNotice.slice(0, 2).map((x) => x.soHieu)),
  );

  const used8704 = buildTaxLookup('87046029', { origin: 'CN', name: 'xe tải điện đã qua sử dụng' });
  const usedNotice = (used8704.policyLines || []).filter((l) => l.level === 'NOTICE');
  const declUsed8704 = buildDeclarationOptions({
    top: { hs: '87046029', confidence: 80, reason: 'Xe tải điện đã qua sử dụng' },
    origin: 'CN',
    dossier: { product: { nameVi: 'xe tải điện đã qua sử dụng' }, decision: 'CHOT' },
  });
  check(
    '#3146 Mục 3a CA NGƯỢC (87046029 hàng đã qua sử dụng): 48/2026/TT-BCT giữ vị trí ưu tiên đầu và declarationOptions chọn 48/2026/TT-BCT',
    usedNotice[0]?.soHieu === '48/2026/TT-BCT'
      && /48\/2026\/TT-BCT/.test(declUsed8704[0]?.coChinhSach?.lineVi || ''),
    JSON.stringify({ top2: usedNotice.slice(0, 2).map((x) => x.soHieu), lineVi: declUsed8704[0]?.coChinhSach?.lineVi }),
  );

  const condUsedVi8704 = buildTaxLookup('87046029', { origin: 'CN', condition: 'đã qua sử dụng' });
  const condUsedEn8704 = buildTaxLookup('87046029', { origin: 'CN', condition: 'used' });
  const tinhTrangCu8704 = buildTaxLookup('87046029', { origin: 'CN', tinhTrang: 'đã qua sử dụng' });
  const condNewVi8704 = buildTaxLookup('87046029', { origin: 'CN', condition: 'mới' });
  const condNewEn8704 = buildTaxLookup('87046029', { origin: 'CN', condition: 'new' });
  const noticeTop = (res) => (res.policyLines || []).filter((l) => l.level === 'NOTICE')[0]?.soHieu;
  check(
    '#3146 Mục 3a (tham số condition / tinhTrang của /api/tax): condition=đã qua sử dụng / used / tinhTrang đưa 48/2026/TT-BCT lên đầu; condition=mới / new đưa 49/2026/TT-BXD lên đầu',
    noticeTop(condUsedVi8704) === '48/2026/TT-BCT'
      && noticeTop(condUsedEn8704) === '48/2026/TT-BCT'
      && noticeTop(tinhTrangCu8704) === '48/2026/TT-BCT'
      && noticeTop(condNewVi8704) === '49/2026/TT-BXD'
      && noticeTop(condNewEn8704) === '49/2026/TT-BXD',
    JSON.stringify({
      vi: noticeTop(condUsedVi8704),
      en: noticeTop(condUsedEn8704),
      tt: noticeTop(tinhTrangCu8704),
      newVi: noticeTop(condNewVi8704),
      newEn: noticeTop(condNewEn8704),
    }),
  );

  // Kiểm mẫu mã vừa có QSD vừa có TNTX (96170010, 85166090): TNTX luôn xếp sau cùng ở cả mặc định lẫn condition=đã qua sử dụng
  const t9617Def = buildTaxLookup('96170010', { origin: 'CN' });
  const t9617Notice = (t9617Def.policyLines || []).filter((l) => l.level === 'NOTICE');
  const t8516Def = buildTaxLookup('85166090', { origin: 'CN' });
  const t8516Notice = (t8516Def.policyLines || []).filter((l) => l.level === 'NOTICE');
  const t8516Used = buildTaxLookup('85166090', { origin: 'CN', condition: 'đã qua sử dụng' });
  const t8516UsedNotice = (t8516Used.policyLines || []).filter((l) => l.level === 'NOTICE');
  const t8516Dash = buildTaxLookup('85166090', { origin: 'CN', condition: 'da-qua-su-dung' });
  const t8516MayCu = buildTaxLookup('85166090', { origin: 'CN', condition: 'may_cu' });
  const t8704MayCu = buildTaxLookup('87046029', { origin: 'CN', condition: 'may_cu' });
  const t8704MayMoi = buildTaxLookup('87046029', { origin: 'CN', condition: 'may-moi' });
  const noticeTopRule = (res) => (res.policyLines || []).filter((l) => l.level === 'NOTICE')[0]?.rule;
  check(
    '#3146 Mục 3a (đồng bộ normalizeCondition): da-qua-su-dung và may_cu nhất quán với usedMachineryPolicy.condition=used; may-moi trả 49/2026/TT-BXD lên đầu',
    t8516Dash.usedMachineryPolicy?.condition === 'used'
      && noticeTopRule(t8516Dash) === 'LISTING_CAM_NHAP_KHAU'
      && t8516MayCu.usedMachineryPolicy?.condition === 'used'
      && noticeTopRule(t8516MayCu) === 'LISTING_CAM_NHAP_KHAU'
      && noticeTop(t8704MayCu) === '48/2026/TT-BCT'
      && noticeTop(t8704MayMoi) === '49/2026/TT-BXD',
    JSON.stringify({
      dashCond: t8516Dash.usedMachineryPolicy?.condition,
      dashTop: noticeTopRule(t8516Dash),
      mayCuCond: t8516MayCu.usedMachineryPolicy?.condition,
      mayCuTop: noticeTopRule(t8516MayCu),
      m8704Cu: noticeTop(t8704MayCu),
      m8704Moi: noticeTop(t8704MayMoi),
    }),
  );

  // Kiểm đối xứng comparator khi importPurpose=TNTX: bất kể thứ tự đầu vào, thủ tục chính (LISTING_KIEM_TRA_CHAT_LUONG) đứng trước TEMP_IMPORT_REEXPORT và dòng hàng cũ xếp sau cùng
  const { sapXepPolicyLinesTheoTinhTrang } = require('../lib/policy-levels');
  const mTntx = { level: 'NOTICE', rule: 'TEMP_IMPORT_REEXPORT', text: 'Tạm ngừng KD TNTX' };
  const mChinh = { level: 'NOTICE', rule: 'LISTING_KIEM_TRA_CHAT_LUONG', text: 'Kiểm tra chất lượng' };
  const mCu = { level: 'NOTICE', rule: 'USED_GOODS_ONLY', text: 'Cấm nhập hàng đã qua sử dụng' };
  const s1 = sapXepPolicyLinesTheoTinhTrang([mTntx, mChinh, mCu], '', { importPurpose: 'TNTX' });
  const s2 = sapXepPolicyLinesTheoTinhTrang([mCu, mChinh, mTntx], '', { importPurpose: 'TNTX' });
  const s3 = sapXepPolicyLinesTheoTinhTrang([mTntx, mCu, mChinh], '', { importPurpose: 'TNTX' });
  check(
    '#3146 Mục 3a (đối xứng comparator TNTX): mọi hoán vị đều cho thứ tự nhất quán LISTING_KIEM_TRA_CHAT_LUONG -> TEMP_IMPORT_REEXPORT -> USED_GOODS_ONLY',
    s1.map((x) => x.rule).join(',') === 'LISTING_KIEM_TRA_CHAT_LUONG,TEMP_IMPORT_REEXPORT,USED_GOODS_ONLY'
      && s2.map((x) => x.rule).join(',') === 'LISTING_KIEM_TRA_CHAT_LUONG,TEMP_IMPORT_REEXPORT,USED_GOODS_ONLY'
      && s3.map((x) => x.rule).join(',') === 'LISTING_KIEM_TRA_CHAT_LUONG,TEMP_IMPORT_REEXPORT,USED_GOODS_ONLY',
    JSON.stringify({ s1: s1.map((x) => x.rule), s2: s2.map((x) => x.rule), s3: s3.map((x) => x.rule) }),
  );

  check(
    '#3146 Mục 3a (TNTX xếp sau): 96170010 và 85166090 đẩy TEMP_IMPORT_REEXPORT xuống cuối mức NOTICE; 85166090 condition=đã qua sử dụng đưa hàng cũ lên đầu',
    t9617Notice[t9617Notice.length - 1]?.rule === 'TEMP_IMPORT_REEXPORT'
      && t9617Notice[0]?.rule !== 'TEMP_IMPORT_REEXPORT'
      && t8516Notice[t8516Notice.length - 1]?.rule === 'TEMP_IMPORT_REEXPORT'
      && t8516Notice[0]?.rule === 'LISTING_KIEM_TRA_CHAT_LUONG'
      && t8516UsedNotice[0]?.rule === 'LISTING_CAM_NHAP_KHAU'
      && t8516UsedNotice[t8516UsedNotice.length - 1]?.rule === 'TEMP_IMPORT_REEXPORT',
    JSON.stringify({
      n9617: t9617Notice.map((x) => x.rule),
      n8516: t8516Notice.map((x) => x.rule),
      n8516Used: t8516UsedNotice.map((x) => x.rule),
    }),
  );

  const t8709 = buildTaxLookup('87091100', { origin: 'CN' });
  const badSummaryCount = Object.values(taxEnriched).filter((v) => /khoảnh khấu|xuất khẩu lắp ráp/i.test(v?.warnings?.summary || '')).length;
  check(
    '#3146 Mục 3b (87091100): requiresInspection=false có inspectionTypes rỗng hoặc bị bỏ, summary đúng "sau thông quan" và 0 mục lỗi "khoảnh khấu" toàn kho',
    t8709.warnings?.requiresInspection === false
      && (t8709.warnings?.inspectionTypes == null || (Array.isArray(t8709.warnings.inspectionTypes) && t8709.warnings.inspectionTypes.length === 0))
      && (t8709.warnings?.flagsWithoutBasis || []).includes('requiresInspection')
      && /sau thông quan/i.test(t8709.warnings?.summary || '')
      && /12\/2022\/TT-BGTVT/.test(t8709.warnings?.summary || '')
      && !/khoảnh khấu|xuất khẩu lắp ráp/i.test(t8709.warnings?.summary || '')
      && badSummaryCount === 0,
    JSON.stringify({ insp: t8709.warnings?.inspectionTypes, summary: t8709.warnings?.summary, badSummaryCount }),
  );
}

{
  // #3229: M15 TACN ("không phải cấm XNK chung cho ngành khác") hạ về NOTICE; M9 không nhận nhầm dòng KHAC; M23 vẫn giữ BLOCKING.
  const dkM15 = 'Cấm sử dụng trong thức ăn chăn nuôi (không phải cấm XNK chung cho ngành khác)';
  const pM15Dy = classifyPolicy('Hóa chất, SP sinh học, vi sinh vật cấm SD trong TACN (01/2024/TT-BNNPTNT M15)', null, [
    { soHieu: '01/2024/TT-BNNPTNT', active: true, loaiTacDong: 'KHAC', match: { level: 'HS8', code: '29215900' }, dieuKien: dkM15 },
    { soHieu: '01/2024/TT-BNNPTNT', active: true, loaiTacDong: 'KHAC', match: { level: 'HS8', code: '29215900' }, dieuKien: 'Danh mục thuốc thú y được phép nhập khẩu' },
  ], [], { hs: '29215900' });
  const pM15Tacn = classifyPolicy('Hóa chất, SP sinh học, vi sinh vật cấm SD trong TACN (01/2024/TT-BNNPTNT M15)', null, [
    { soHieu: '01/2024/TT-BNNPTNT', active: true, loaiTacDong: 'KHAC', match: { level: 'HS8', code: '32041110' }, dieuKien: dkM15 },
  ], [], { hs: '32041110', hangText: 'Phẩm màu dùng cho thức ăn chăn nuôi' });
  const pM9Khac = classifyPolicy('Kiểm dịch thực vật (01/2024/TT-BNNPTNT M9)', null, [
    { soHieu: '01/2024/TT-BNNPTNT', active: true, loaiTacDong: 'KHAC', match: { level: 'HS8', code: '11090000' }, dieuKien: null },
  ], [], { hs: '11090000' });
  const pM23 = classifyPolicy('Thuốc bảo vệ thực vật cấm SD tại VN (01/2024/TT-BNNPTNT M23)', null, [
    { soHieu: '01/2024/TT-BNNPTNT', active: true, loaiTacDong: 'KHAC', match: { level: 'HS8', code: '29081100' }, dieuKien: 'Thuốc bảo vệ thực vật cấm sử dụng tại Việt Nam' },
  ], [], { hs: '29081100' });
  check(
    '#3229 đơn vị M15 + M9 vs KHAC + M23: M15 hàng thường -> NOTICE; M15 khi ghi rõ TACN -> BLOCKING; M9 chỉ có KHAC -> NOTICE; M23 giữ BLOCKING',
    pM15Dy.policyLevel === 'NOTICE'
      && pM15Dy.policyLines.some((l) => l.rule === 'CS_THEO_MO_TA_HEP' && l.doiChieuTenHang === 'CHUA_KIEM' && /không phải cấm XNK chung/i.test(l.text))
      && pM15Tacn.policyLevel === 'BLOCKING'
      && pM9Khac.policyLevel === 'NOTICE'
      && pM9Khac.policyLines.some((l) => l.rule === 'CS_CHUA_DOI_CHIEU_DIEU_KIEN')
      && pM23.policyLevel === 'BLOCKING',
    JSON.stringify({ m15: pM15Dy.policyLevel, tacn: pM15Tacn.policyLevel, m9: pM9Khac.policyLevel, m23: pM23.policyLevel }),
  );
}

{
  // #3229 Mục 3: "cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu" ở 292/2026/NĐ-CP (KHAC) phải ra nhãn TNTX thay vì "Danh mục liên quan".
  const cam8 = listingLines([L({
    loaiTacDong: 'KHAC',
    dieuKien: 'cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu; không áp dụng chuyển khẩu hàng vận chuyển thẳng không qua cửa khẩu Việt Nam',
    soHieu: '292/2026/NĐ-CP',
    mucRuiRo: null,
  })]);
  check(
    '#3229 Mục 3 (HS8): KHAC "cấm kinh doanh tạm nhập..." -> INFO "Cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu"',
    cam8[0]?.level === 'INFO' && cam8[0]?.rule === 'LISTING_KHAC' && cam8[0]?.text === 'Cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu — 292/2026/NĐ-CP',
    JSON.stringify(cam8[0]),
  );
  const cam4 = listingLines([L({
    loaiTacDong: 'KHAC',
    dieuKien: 'cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu',
    soHieu: '292/2026/NĐ-CP',
    mucRuiRo: null,
    match: { level: 'HS4', code: '4707' },
  })]);
  check(
    '#3229 Mục 3 (HS4): giữ "Có thể: cấm kinh doanh tạm nhập..."',
    cam4[0]?.level === 'INFO' && cam4[0]?.text === 'Có thể: cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu — 292/2026/NĐ-CP',
    JSON.stringify(cam4[0]),
  );
  const khongCam = listingLines([L({
    loaiTacDong: 'KHAC',
    dieuKien: 'không cấm kinh doanh tạm nhập, tái xuất đối với hàng quá cảnh',
    soHieu: '292/2026/NĐ-CP',
    mucRuiRo: null,
  })]);
  check(
    '#3229 Mục 3 (ca ngược): "không cấm kinh doanh tạm nhập..." vẫn giữ "Danh mục liên quan"',
    khongCam[0]?.level === 'INFO' && khongCam[0]?.text === 'Danh mục liên quan — 292/2026/NĐ-CP',
    JSON.stringify(khongCam[0]),
  );
  for (const mauPhuDinh of ['không bị cấm kinh doanh tạm nhập, tái xuất', 'không thuộc diện cấm kinh doanh tạm nhập, tái xuất']) {
    const kd = listingLines([L({ loaiTacDong: 'KHAC', dieuKien: mauPhuDinh, soHieu: '292/2026/NĐ-CP', mucRuiRo: null })]);
    check(
      `#3430 trả-thợ (phủ định): "${mauPhuDinh}" giữ "Danh mục liên quan"`,
      kd[0]?.level === 'INFO' && kd[0]?.text === 'Danh mục liên quan — 292/2026/NĐ-CP',
      JSON.stringify(kd[0]),
    );
  }
  for (const mauCamCaHai of [
    'cấm nhập khẩu; cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu',
    'Cấm nhập khẩu, cấm kinh doanh tạm nhập tái xuất',
    'cấm nhập khẩu; tạm ngừng kinh doanh tạm nhập',
  ]) {
    const cc = listingLines([L({ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: mauCamCaHai, soHieu: '292/2026/NĐ-CP', mucRuiRo: null })]);
    check(
      `#3430 trả-thợ (CAM_NHAP_KHAU): "${mauCamCaHai}" giữ BLOCKING Cấm nhập khẩu`,
      cc[0]?.level === 'BLOCKING' && cc[0]?.rule === 'LISTING_CAM_NHAP_KHAU' && /^Cấm nhập khẩu/.test(cc[0]?.text || ''),
      JSON.stringify(cc[0]),
    );
  }
  const r8418 = mapTaxLookup('84181031');
  const dong8418 = (r8418.policyLines || []).find((l) => l.soHieu === '292/2026/NĐ-CP' && l.rule === 'LISTING_KHAC');
  check(
    '#3430 (8418): giữ mức INFO và nêu rõ phạm vi áp dụng C.F.C12 (R12)',
    dong8418?.level === 'INFO'
      && /^Có thể: cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu \(chỉ áp dụng đối với .*C\.F\.C12 \(R12\)\)/.test(dong8418?.text || ''),
    JSON.stringify(dong8418),
  );
  const pheLieu18 = [
    '47071000', '47072000', '47073000', '47079000', '70010000',
    '72041000', '72042100', '72042900', '72043000', '72044100', '72044900', '72045000',
    '74040000', '75030000', '76020000', '79020000', '80020000', '81110010',
  ];
  const tatCaCoTntx = pheLieu18.every((ma) => {
    const r = mapTaxLookup(ma);
    return (r.policyLines || []).some((l) => l.soHieu === '292/2026/NĐ-CP' && l.level === 'INFO' && /^(?:Cấm|Có thể: cấm) kinh doanh tạm nhập, tái xuất, chuyển khẩu/.test(l.text));
  });
  check(
    '#3229 Mục 3 (thực tế): 18/18 mã phế liệu trên biểu đều hiện câu cấm kinh doanh tạm nhập, tái xuất (292/2026/NĐ-CP)',
    tatCaCoTntx,
    JSON.stringify(mapTaxLookup('47071000').policyLines),
  );
}

{
  // #3229: dòng CAM_NHAP_KHAU có "Chỉ cấm…" / "Chỉ áp dụng…" sau dấu hai chấm (vd NĐ 119/2025/NĐ-CP Phụ lục VI)
  // phải hạ về NOTICE "Cấm nhập khẩu có điều kiện (Chỉ cấm…)", không chặn oan hàng thường (R32, R134a, bình bột ABC).
  const hdr119 = 'Danh mục số 01 Phụ lục VI NĐ 06/2022/NĐ-CP (bổ sung bởi NĐ 119/2025/NĐ-CP)';
  const caGiam = [
    ['84151020', 'máy điều hoà 9000BTU gas R32', `${hdr119}: Chỉ cấm khi sản phẩm sử dụng hoặc có chứa chất HCFC-22`],
    ['84152010', 'điều hoà ô tô R134a', `${hdr119}: Chỉ cấm khi sản phẩm sử dụng hoặc có chứa chất HCFC-22`],
    ['84241090', 'bình chữa cháy bột ABC', `${hdr119}: Chỉ cấm khi bình dập lửa sử dụng hoặc có chứa chất HFC-23`],
    ['29034100', 'Triflo metan', `${hdr119}: Chỉ cấm sản xuất, nhập khẩu và tiêu thụ khi sử dụng trong phòng cháy chữa cháy; các mục đích khác quản lý theo hạn ngạch Phụ lục III.3 TT 01/2022/TT-BTNMT`],
    ['29037100', 'Clo diflo metan', `${hdr119}: Chỉ cấm sản xuất, nhập khẩu và tiêu thụ khi sử dụng trong sản xuất xốp XPS (extruded polystyrene); các mục đích khác quản lý theo hạn ngạch Phụ lục III.2 TT 01/2022/TT-BTNMT`],
  ];
  for (const [ma, hangText, dieuKien] of caGiam) {
    const kq = classifyPolicy('', {}, [L({
      soHieu: '119/2025/NĐ-CP',
      loaiTacDong: 'CAM_NHAP_KHAU',
      dieuKien,
      mucRuiRo: null,
      match: { level: 'HS8', code: ma },
    })], [], { hs: ma, hangText, choNguoiDoc: true });
    const kqMay = classifyPolicy('', {}, [L({
      soHieu: '119/2025/NĐ-CP',
      loaiTacDong: 'CAM_NHAP_KHAU',
      dieuKien,
      mucRuiRo: null,
      match: { level: 'HS8', code: ma },
    })], [], { hs: ma, hangText, choNguoiDoc: false });
    check(
      `#3229 sau dấu hai chấm (${ma} / ${hangText}): 119/2025 là NOTICE, chuyên viên kiểm (máy giữ nguyên)`,
      kq.policyLevel === 'NOTICE'
        && kq.reviewByName === true
        && kq.hasActionablePolicy === true
        && kq.policyLines[0]?.level === 'NOTICE'
        && kq.policyLines[0]?.reviewByName === true
        && /^Cấm nhập khẩu có điều kiện \(Chỉ cấm /.test(kq.policyLines[0]?.text || '')
        && kqMay.reviewByName === false
        && kqMay.hasActionablePolicy === false
        && !kqMay.policyLines[0]?.reviewByName,
      JSON.stringify({ doc: kq.policyLines[0], may: { reviewByName: kqMay.reviewByName, hasActionablePolicy: kqMay.hasActionablePolicy } }),
    );
  }
  const qsdChiCam = classifyPolicy('', {}, [L({
    soHieu: '48/2026/TT-BCT',
    loaiTacDong: 'CAM_NHAP_KHAU',
    dieuKien: 'Chỉ áp dụng đối với hàng tiêu dùng đã qua sử dụng',
    mucRuiRo: null,
    match: { level: 'HS8', code: '84159019' },
  })], [], { hs: '84159019', choNguoiDoc: true });
  check(
    '#3229 CA NGƯỢC: cấm nhập khẩu hàng đã qua sử dụng không tự bật reviewByName',
    qsdChiCam.policyLevel === 'NOTICE' && qsdChiCam.reviewByName === false && qsdChiCam.hasActionablePolicy === false && !qsdChiCam.policyLines[0]?.reviewByName,
    JSON.stringify(qsdChiCam.policyLines[0]),
  );
  const lsHs4 = listingLines([L({
    soHieu: '119/2025/NĐ-CP',
    loaiTacDong: 'CAM_NHAP_KHAU',
    dieuKien: `${hdr119}: Chỉ cấm khi sản phẩm sử dụng hoặc có chứa chất HCFC-22`,
    mucRuiRo: null,
    match: { level: 'HS4', code: '8415' },
  })]);
  check(
    '#3229 sau dấu hai chấm (HS4): giữ Có thể và giữ điều kiện Chỉ cấm khi…',
    lsHs4[0]?.level === 'NOTICE' && /^Có thể: cấm nhập khẩu có điều kiện \(Chỉ cấm khi /.test(lsHs4[0]?.text || ''),
    JSON.stringify(lsHs4[0]),
  );
  for (const maChan of ['29037300', '38273200']) {
    const kqChan = classifyPolicy('', {}, [L({
      soHieu: '119/2025/NĐ-CP',
      loaiTacDong: 'CAM_NHAP_KHAU',
      dieuKien: `${hdr119}: Cấm sản xuất, nhập khẩu và tiêu thụ`,
      mucRuiRo: null,
      match: { level: 'HS8', code: maChan },
    })], [], { hs: maChan, choNguoiDoc: true });
    check(
      `#3229 CA NGƯỢC sau dấu hai chấm (${maChan}): vẫn BLOCKING Cấm nhập khẩu`,
      kqChan.policyLevel === 'BLOCKING' && kqChan.policyLines[0]?.text === 'Cấm nhập khẩu — 119/2025/NĐ-CP',
      JSON.stringify(kqChan.policyLines[0]),
    );
  }
  const khongChi = listingLines([L({
    soHieu: '119/2025/NĐ-CP',
    loaiTacDong: 'CAM_NHAP_KHAU',
    dieuKien: `${hdr119}: không chỉ áp dụng đối với HCFC-141b`,
    mucRuiRo: null,
  })]);
  check(
    '#3229 CA NGƯỢC: ": không chỉ áp dụng..." không bị coi là "Chỉ áp dụng..." -> giữ BLOCKING',
    khongChi[0]?.level === 'BLOCKING' && /^Cấm nhập khẩu/.test(khongChi[0]?.text || ''),
    JSON.stringify(khongChi[0]),
  );

  // Bảo vệ ReDoS O(N^2) (Luật 9) cho tachDieuKienChiCam / BO_NGOAC_DAN_CHIEU_RE với 40.000 khoảng trắng / token lặp.
  const redosInputs = [
    `cấm; chỉ áp dụng hàng${' '.repeat(40000)}x`,
    `Danh mục: chỉ cấm (Mục 1)${' '.repeat(40000)}x`,
    `${' '.repeat(40000)}(Mục 1) x`,
    `${'; chỉ '.repeat(40000)}x`,
  ];
  const tRedos0 = Date.now();
  for (const mauRedos of redosInputs) {
    classifyPolicy('', {}, [L({
      soHieu: '119/2025/NĐ-CP',
      loaiTacDong: 'CAM_NHAP_KHAU',
      dieuKien: mauRedos,
      mucRuiRo: null,
      match: { level: 'HS8', code: '84151020' },
    })], [], { hs: '84151020', hangText: 'máy điều hoà', choNguoiDoc: true });
  }
  const redosMs = Date.now() - tRedos0;
  check(`#3229 ReDoS (4 chuỗi 40.000 khoảng trắng/token): hoàn tất trong ${redosMs} ms (< 200 ms)`, redosMs < 200, `${redosMs}ms`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
