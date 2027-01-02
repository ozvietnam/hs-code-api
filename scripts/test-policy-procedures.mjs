#!/usr/bin/env node
/**
 * scripts/test-policy-procedures.mjs — Hồi quy thủ tục chuyên ngành (#3233, G4).
 *
 * Khoá:
 *   1. Một nguồn duy nhất `data/policy-procedures.json` (17 thủ tục chuẩn qua loadDb()/listProcedures()).
 *   2. Không gắn nhầm `cam-nhap-khau` hoặc `giay-phep-nhap-khau` không căn cứ:
 *      - `09/2024/TT-BYT-DM5` (29031300, 29414000, 30042071, 30042079, 30042091) -> phải ra `duoc`, không `cam-nhap-khau`.
 *      - `01/2024/TT-BNNPTNT M15` (23091010..23099090, 29372900) -> không gắn `cam-nhap-khau`, `giay-phep-nhap-khau` hay `hoa-chat`.
 *      - `01/2024/TT-BNNPTNT M23` (26202100, 28049000, 29081100...) -> không gắn `cam-nhap-khau`, `giay-phep-nhap-khau` hay `duoc` từ M23.
 *   3. Toàn biểu 11.871 mã HS8:
 *      - Mã trả `cam-nhap-khau` ⇔ mã có dòng `BLOCKING` mang rule `CHEMICAL_BANNED`, `LISTING_CAM_NHAP_KHAU`, hoặc chữ cấm nhập khẩu rõ ràng (`cấm nhập khẩu` / `cấm NK` / `cấm XK, NK` / `cấm ĐTKD`).
 *        Số mã đổi theo gói sổ nên không ghim; so với chính bảng của gói: bảng cấm cả mã thì phải có, bảng chỉ cấm một phần thì không được chặn cả mã.
 *      - Mã `BLOCKING` rỗng thủ tục CHỈ là mã mà mọi dòng chặn đều thuần M15/M23 (câu gốc giữ nguyên trong `policyLines`); 16 mã đã biết còn thuần thì vẫn phải rỗng.
 *   4. 8 mã thuốc lá `24011010..24013090` chỉ giữ 1 thủ tục giấy phép (`giay-phep-nhap-khau`),
 *      không trùng `gp-nk`, trong khi mã hạn ngạch thuần (17019990, 2501*) vẫn giữ `gp-nk`.
 *   5. Chống ReDoS trong `mergeBlockingPolicyProcedures` (< 2.000 ms trên 40.000 từ lặp).
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chiCamMotPhan, dongGoi, dongTep } from './goi-so-tho.mjs';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { taxData } = require('../lib/data.js');
const { mapTaxRecord } = require('../lib/tax-mapper.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const {
  listProcedures,
  getProcedureByCode,
  getProceduresForHs,
  mergeBlockingPolicyProcedures,
} = require('../lib/policy-procedures.js');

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

const M15_M23_ONLY_16 = [
  '26202100', '26206000', '26209100', '28521090', '29038100', '29038200',
  '29081100', '29081900', '29104000', '29105000', '29189100', '29201100',
  '29241210', '29241220', '29252100', '29308000',
].sort();

const jsonDb = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'policy-procedures.json'), 'utf8'));
const listedCodes = listProcedures().map((p) => p.code);

check(
  '1 nguồn duy nhất data/policy-procedures.json: 17 thủ tục chuẩn khớp listProcedures() & getProcedureByCode()',
  Object.keys(jsonDb).length === 17
    && listedCodes.length === 17
    && ['giay-phep-nhap-khau', 'giay-phep-luu-hanh', 'cam-nhap-khau'].every(
      (c) => listedCodes.includes(c) && getProcedureByCode(c)?.code === c,
    )
    && !listedCodes.includes('may-moc-da-qua-su-dung')
    && getProcedureByCode('may-moc-da-qua-su-dung')?.code === 'may-moc-da-qua-su-dung',
  { jsonCount: Object.keys(jsonDb).length, listedCount: listedCodes.length },
);

const codesOf = (hs) => getProceduresForHs(hs).map((p) => p.code);
const lookupCodesOf = (hs) => (buildTaxLookup(hs, { origin: 'CN' }).policyProcedures || []).map((p) => p.code);

// ── 1. DM5 (09/2024/TT-BYT-DM5) -> duoc, KHÔNG cam-nhap-khau ───────────────────────────────────
for (const hs of ['29031300', '29414000', '30042071', '30042079', '30042091']) {
  const c1 = codesOf(hs);
  const c2 = lookupCodesOf(hs);
  check(
    `DM5 ${hs}: có duoc và KHÔNG gắn cam-nhap-khau`,
    c1.includes('duoc') && !c1.includes('cam-nhap-khau') && JSON.stringify(c1) === JSON.stringify(c2),
    { c1, c2 },
  );
}

// ── 2. M15 (01/2024/TT-BNNPTNT M15) -> KHÔNG gắn cam-nhap-khau, giay-phep-nhap-khau hay hoa-chat ─
const M15_FEED = ['23091010', '23091090', '23099011', '23099012', '23099013', '23099014', '23099019', '23099020', '23099090'];
for (const hs of M15_FEED) {
  const c1 = codesOf(hs);
  check(
    `M15 TACN ${hs}: KHÔNG gắn cam-nhap-khau, giay-phep-nhap-khau hay hoa-chat`,
    !c1.includes('cam-nhap-khau') && !c1.includes('giay-phep-nhap-khau') && !c1.includes('hoa-chat') && c1.includes('kiem-dich-dong-vat'),
    { c1 },
  );
}
check(
  '23091010 (#3207 + G4): chỉ ra kiem-dich-dong-vat + chat-luong, KHÔNG dính kiem-dich-thuc-vat / giay-phep-nhap-khau / cam-nhap-khau',
  !codesOf('23091010').includes('kiem-dich-thuc-vat')
    && codesOf('23091010').includes('kiem-dich-dong-vat')
    && codesOf('23091010').includes('chat-luong'),
  codesOf('23091010'),
);

const lk2937 = buildTaxLookup('29372900', { origin: 'CN' });
check(
  'M15 29372900: KHÔNG gắn cam-nhap-khau hay giay-phep-nhap-khau (chỉ thủ tục dược, vì hormon nằm trong danh mục thuốc độc 09/2024/TT-BYT), câu M15 vẫn nằm trong policyLines',
  codesOf('29372900').join() === 'duoc'
    && (lk2937.policyProcedures || []).map((p) => p.code).join() === 'duoc'
    && (lk2937.policyLines || []).some((l) => ['BLOCKING', 'NOTICE'].includes(l.level) && /01\/2024\/TT-BNNPTNT M15/i.test(l.text)),
  { c: codesOf('29372900'), lines: lk2937.policyLines?.map((l) => l.text) },
);
// Khóa đơn vị trực tiếp nhánh 43/2023/TT-BCT PL16 (thay 08/2023 PL4) và M15 BLOCKING fallback độc lập dữ liệu plhq
{
  const p43A = mergeBlockingPolicyProcedures(
    [{ ...getProcedureByCode('gp-nk'), matchedRaw: 'Hạn ngạch thuế quan nhập khẩu (12/2018/TT-BTC)' }],
    [
      { level: 'BLOCKING', rule: 'LISTING_GIAY_PHEP', soHieu: '43/2023/TT-BCT', text: 'Phải có giấy phép nhập khẩu — 43/2023/TT-BCT', reasonVi: 'Nguyên liệu thuốc lá (việc nhập khẩu thuốc lá theo hạn ngạch thuế quan...)' },
      { level: 'BLOCKING', rule: 'LISTING_GIAY_PHEP', soHieu: '48/2026/TT-BCT', text: 'Hạn ngạch thuế quan nhập khẩu WTO — 48/2026/TT-BCT' },
    ],
  ).map((p) => p.code);
  const p43B = mergeBlockingPolicyProcedures(
    [],
    [
      { level: 'BLOCKING', rule: 'LISTING_GIAY_PHEP', soHieu: '48/2026/TT-BCT', text: 'Hạn ngạch thuế quan nhập khẩu WTO — 48/2026/TT-BCT' },
      { level: 'BLOCKING', rule: 'LISTING_GIAY_PHEP', soHieu: '43/2023/TT-BCT', text: 'Phải có giấy phép nhập khẩu — 43/2023/TT-BCT', reasonVi: 'Nguyên liệu thuốc lá (hạn ngạch thuế quan)' },
    ],
  ).map((p) => p.code);
  const p48QuotaOnly = mergeBlockingPolicyProcedures(
    [],
    [{ level: 'BLOCKING', rule: 'LISTING_GIAY_PHEP', soHieu: '48/2026/TT-BCT', text: 'Hạn ngạch thuế quan nhập khẩu WTO — 48/2026/TT-BCT' }],
  ).map((p) => p.code);
  const pM15Raw = mergeBlockingPolicyProcedures(
    [],
    [{ level: 'BLOCKING', rule: 'CONTROL', text: 'Hóa chất, SP sinh học, vi sinh vật cấm SD trong TACN (01/2024/TT-BNNPTNT M15)' }],
  ).map((p) => p.code);
  check(
    '#3229 đơn vị 43/2023 PL16 + M15: 43/2023 mọi thứ tự chỉ giữ giay-phep-nhap-khau (không gp-nk), 48/2026 thuần hạn ngạch giữ gp-nk, M15 giữ 0 thủ tục',
    p43A.join() === 'giay-phep-nhap-khau' && p43B.join() === 'giay-phep-nhap-khau' && p48QuotaOnly.join() === 'gp-nk' && pM15Raw.length === 0,
    { p43A, p43B, p48QuotaOnly, pM15Raw },
  );
}

// ── 3. M23 (01/2024/TT-BNNPTNT M23) -> KHÔNG gắn cam-nhap-khau, giay-phep-nhap-khau hay duoc ────
const c2804 = codesOf('28049000');
check(
  'M23 28049000 (Selen): chỉ giữ chat-luong, KHÔNG gắn cam-nhap-khau, giay-phep-nhap-khau hay duoc',
  c2804.includes('chat-luong') && !c2804.includes('cam-nhap-khau') && !c2804.includes('giay-phep-nhap-khau') && !c2804.includes('duoc'),
  { c2804 },
);
for (const hs of ['26202100', '29081100']) {
  const lk = buildTaxLookup(hs, { origin: 'CN' });
  const c = codesOf(hs);
  check(
    `M23 ${hs}: KHÔNG gắn cam-nhap-khau, giay-phep-nhap-khau hay duoc và giữ nguyên câu M23 ở policyLines`,
    c.length === 0
      && (lk.policyProcedures || []).length === 0
      && (lk.policyLines || []).some((l) => l.level === 'BLOCKING' && /01\/2024\/TT-BNNPTNT M23/i.test(l.text)),
    { c, lines: lk.policyLines?.map((l) => l.text) },
  );
}

// ── 4. Ca thuận cấm nhập thật ──────────────────────────────────────────────────────────────────
for (const hs of ['93011000', '36010000', '29211900']) {
  const c = codesOf(hs);
  check(`ca thuận cấm nhập thật ${hs}: giữ cam-nhap-khau`, c.includes('cam-nhap-khau'), { c });
}

// ── 5. Khử trùng 8 mã thuốc lá (24011010..24013090) & giữ nguyên mã hạn ngạch thuần ─────────────
const TOBACCO_8 = ['24011010', '24011020', '24011040', '24011050', '24011090', '24012090', '24013010', '24013090'];
for (const hs of TOBACCO_8) {
  const c = codesOf(hs);
  check(
    `thuốc lá ${hs}: chỉ giữ 1 thủ tục giấy phép (giay-phep-nhap-khau), không trùng gp-nk`,
    c.includes('giay-phep-nhap-khau') && !c.includes('gp-nk'),
    { c },
  );
}
for (const hs of ['17019990', '25010010', '25010050', '25010099']) {
  const c = codesOf(hs);
  check(`mã hạn ngạch thuần ${hs}: vẫn giữ gp-nk`, c.includes('gp-nk'), { c });
}

// ── 6. Chống ReDoS tuyến tính trên mergeBlockingPolicyProcedures ───────────────────────────────
const t0ReDoS = Date.now();
const advAnimal = mergeBlockingPolicyProcedures([], [{ level: 'BLOCKING', rule: 'CONTROL', text: 'động vật '.repeat(40000) }]);
const advBan = mergeBlockingPolicyProcedures([], [{ level: 'BLOCKING', rule: 'CONTROL', text: 'cấm '.repeat(40000) }]);
const dtReDoS = Date.now() - t0ReDoS;
check(
  `Chống ReDoS mapBlockingLineToProcedureCode: 2x40.000 từ lặp chạy dưới 2.000 ms (${dtReDoS} ms)`,
  dtReDoS < 2000 && advAnimal.length === 1 && advBan.length === 1,
  { dtReDoS, advAnimal: advAnimal.map((p) => p.code), advBan: advBan.map((p) => p.code) },
);

// ── 7. Quét toàn biểu 11.871 mã HS8 ─────────────────────────────────────────────────────────────
const EXPLICIT_BAN_RE = /cấm\s*(?:nhập\s*khẩu|nk|xk,\s*nk|đtkd|đầu\s*tư\s*kinh\s*doanh)|173\/2018\/tt-bqp/i;
const allHs8 = Object.keys(taxData).sort();
let blockingTotal = 0;
const emptyHelperList = [];
const emptyLookupList = [];
let camTotal = 0;
let camTheoBang = 0;
const chanTheoDongBang = [];
const badCam = [];
const camSot = [];
const camKhongTheoBang = [];
const thuanCamSuDung = new Set();
const bothGpAndGiayPhep = [];

for (const hs8 of allHs8) {
  const mapped = mapTaxRecord(taxData[hs8]);
  const procs = getProceduresForHs(hs8, { mapped });
  const codes = procs.map((p) => p.code);
  const lk = buildTaxLookup(hs8, { origin: 'CN' });
  const lkCodes = (lk.policyProcedures || []).map((p) => p.code);

  if (codes.includes('gp-nk') && codes.includes('giay-phep-nhap-khau')) {
    bothGpAndGiayPhep.push(hs8);
  }

  const blockingLines = (mapped.policyLines || []).filter((l) => l.level === 'BLOCKING');
  const hasExplicitBan = blockingLines.some((l) => (
    l.rule === 'CHEMICAL_BANNED'
    || l.rule === 'LISTING_CAM_NHAP_KHAU'
    || EXPLICIT_BAN_RE.test(`${l.text || ''} ${l.soHieu || ''}`)
  ));
  if (codes.includes('cam-nhap-khau') || lkCodes.includes('cam-nhap-khau')) {
    camTotal += 1;
    if (!hasExplicitBan) {
      badCam.push({ hs8, blocking: blockingLines.map((b) => `${b.rule}:${b.text}`) });
    }
  }
  if (hasExplicitBan && !(codes.includes('cam-nhap-khau') && lkCodes.includes('cam-nhap-khau'))) camSot.push(hs8);
  const camCaMa = [...new Set(dongGoi(hs8, 'CAM_NHAP_KHAU').filter((r) => !chiCamMotPhan(r)).map((r) => r.soHieu))].sort();
  const chanTheoBang = [...new Set(blockingLines.filter((l) => l.rule === 'LISTING_CAM_NHAP_KHAU' && l.source === 'oz-wiki-plhq').map((l) => l.soHieu))].sort();
  // Bảng cấm một món cụ thể mà mã là dòng "Loại khác" thì dòng ấy chờ đối chiếu tên hàng, không chặn cả mã.
  const choDoiChieu = new Set((mapped.policyLines || []).filter((l) => l.rule === 'LISTING_CAM_NHAP_KHAU' && l.canDoiChieuTenHang).map((l) => l.soHieu));
  if (!chanTheoBang.every((x) => camCaMa.includes(x)) || !camCaMa.every((x) => chanTheoBang.includes(x) || choDoiChieu.has(x))) camKhongTheoBang.push([hs8, camCaMa, chanTheoBang]);
  if (camCaMa.length) camTheoBang += 1;
  if (chanTheoBang.length) chanTheoDongBang.push(hs8);
  if (blockingLines.length && blockingLines.every((l) => /01\/2024\/TT-BNNPTNT\s+M(?:15|23)\b/i.test(`${l.text} ${l.soHieu || ''}`))) thuanCamSuDung.add(hs8);

  if (lk.policyLevel === 'BLOCKING') {
    blockingTotal += 1;
    if (procs.length === 0) emptyHelperList.push(hs8);
    if (lkCodes.length === 0) emptyLookupList.push(hs8);
  }
}

check(
  `quét toàn biểu ${allHs8.length} mã: mọi mã cam-nhap-khau (${camTotal}) đều có căn cứ cấm nhập/cấm ĐTKD tường minh, 0 mã nhầm, 0 mã có câu cấm mà thiếu thẻ`,
  allHs8.length === 11871 && camTotal > 0 && badCam.length === 0 && camSot.length === 0,
  { camTotal, badCam, camSot },
);
// Vũ khí, khí tài quân sự, thuốc nổ, pháo: tệp còn ghi cấm cả mã thì phải còn chặn, dù lib nói dòng đã thôi áp dụng hay chờ đối chiếu tên hàng.
const camNeoSot = ['36010000', '36020000', '87100000', '89061000', '93011000', '93012000', '93019000', '93020000'].filter((hs) => dongTep(hs, 'CAM_NHAP_KHAU').some((r) => !chiCamMotPhan(r)) && !chanTheoDongBang.includes(hs));
check(
  `quét toàn biểu: ${camTheoBang} mã bảng của sổ cấm nhập (${chanTheoDongBang.length} mã chặn) thì có dòng của đúng văn bản: chặn, hoặc chờ đối chiếu tên hàng; bảng chỉ cấm một phần thì không chặn cả mã`,
  chanTheoDongBang.length > 0 && camKhongTheoBang.length === 0 && camNeoSot.length === 0,
  { chanTheoDongBang, camKhongTheoBang, camNeoSot },
);
check(
  `quét toàn biểu ${allHs8.length} mã: ${emptyLookupList.length} mã BLOCKING rỗng thủ tục đều thuần M15/M23 (0/${blockingTotal - emptyLookupList.length} mã BLOCKING khác bị rỗng); mã đã biết còn thuần thì vẫn rỗng`,
  blockingTotal > 0 // số mã chặn đổi theo mỗi lần đồng bộ sổ văn bản nên không ghim; từng luật có ca riêng ở test-danh-muc-doi-chieu
    && emptyLookupList.length > 0
    && [emptyHelperList, emptyLookupList].every((ds) => ds.every((hs) => thuanCamSuDung.has(hs)) && M15_M23_ONLY_16.every((hs) => ds.includes(hs) || !thuanCamSuDung.has(hs))),
  { blockingTotal, emptyHelperList, emptyLookupList },
);
check(
  'quét toàn biểu 11.871 mã: 0 mã trùng đồng thời gp-nk và giay-phep-nhap-khau',
  bothGpAndGiayPhep.length === 0,
  bothGpAndGiayPhep,
);

// #3233: hàng rủi ro trung bình (chỉ công bố hợp quy) từng bị đòi "đăng ký kiểm tra chất lượng", ghi tám bộ.
{
  const cl = (hs) => getProceduresForHs(hs).find((p) => p.code === 'chat-luong');
  const [tb, cao, chuaRo] = [cl('64041190'), cl('95030010'), cl('84145199')];
  check('rủi ro trung bình: hồ sơ chỉ công bố hợp quy, không cơ quan kiểm tra; đúng một bộ, một thông tư',
    tb.documents.some((d) => /công bố hợp quy/.test(d)) && !tb.documents.some((d) => /^Rủi ro cao/.test(d)) && !('agency' in tb) && !('estimatedDays' in tb)
      && tb.ministry === 'BCT' && tb.ministryLabel === 'Bộ Công Thương' && /danh mục rủi ro: 33\/2026\/TT-BCT\./.test(tb.legalBasis) && !/TT-BYT/.test(tb.legalBasis), tb);
  check('CA NGƯỢC rủi ro cao: đòi đăng ký kiểm tra (Điều 83), có cơ quan kiểm tra',
    cao.documents.some((d) => /đăng ký kiểm tra nhà nước về chất lượng \(Điều 83/.test(d)) && !cao.documents.some((d) => /^Rủi ro trung bình/.test(d)) && Boolean(cao.agency) && cao.ministry === 'BKHCN', cao);
  const kinh = cl('70071110');
  check('bảng xếp mức trung bình mà vẫn ghi kiểm tra (49/2026/TT-BXD, kính ô tô): giữ mức trung bình, giữ đăng ký kiểm tra và cơ quan',
    kinh.documents.some((d) => /^Rủi ro trung bình.*đăng ký kiểm tra nhà nước/.test(d)) && !kinh.documents.some((d) => /^Rủi ro cao/.test(d)) && Boolean(kinh.agency) && kinh.ministry === 'BXD' && /49\/2026\/TT-BXD/.test(kinh.legalBasis) && !kinh.exemptions.some((d) => /không kiểm tra khi nhập khẩu/.test(d)), kinh);
  const cu = cl('73084010');
  check('danh mục của mã chỉ ở văn bản đã hết hiệu lực một phần (1182/QĐ-BCT): căn cứ kèm thông tư đang hiệu lực cùng bộ', /1182\/QĐ-BCT/.test(cu.legalBasis) && /33\/2026\/TT-BCT/.test(cu.legalBasis), cu.legalBasis);
  check('mã còn phải đối chiếu tên hàng: giữ bản chung, ghi rõ hồ sơ của từng mức',
    chuaRo.documents.some((d) => /^Rủi ro cao/.test(d)) && chuaRo.documents.some((d) => /^Rủi ro trung bình/.test(d)), chuaRo);
}

// #3341: mọi mã trong biểu, dòng chính sách và thủ tục không nói ngược nhau về việc phải đăng ký kiểm tra chất lượng.
{
  const { taxData } = require('../lib/data.js');
  const { mapTaxRecord } = require('../lib/tax-mapper.js');
  const { hsListings } = require('../lib/plhq-registry.js');
  const LOAI = ['CONG_BO_HOP_QUY', 'KIEM_TRA_CHAT_LUONG'];
  let daDo = 0; const nguoc = [];
  for (const hs of Object.keys(taxData)) {
    if (!hsListings(hs).some((l) => LOAI.includes(l.loaiTacDong))) continue; // không có dòng danh mục thì không có gì để nói ngược
    const mapped = mapTaxRecord({ hs, ...taxData[hs] });
    const dong = (mapped.policyLines || []).filter((l) => LOAI.includes(l.loaiTacDong));
    const chac = dong.filter((l) => !l.canDoiChieuTenHang);
    if (!chac.length) continue;
    daDo += 1;
    for (const p of getProceduresForHs(hs, { mapped })) {
      if (p.code !== 'chat-luong' && p.code !== 'vat-lieu-xd') continue;
      const cua = p.code === 'chat-luong' ? dong : dong.filter((l) => /(?:41\/2026|10\/2024)\/TT-BXD/.test(l.soHieu));
      if (!cua.length) continue;
      const phai = cua.some((l) => l.loaiTacDong === 'KIEM_TRA_CHAT_LUONG');
      const doi = p.documents.some((d) => /đăng ký kiểm tra/i.test(d)) && Boolean(p.agency);
      const mienNguoc = cua.some((l) => l.loaiTacDong === 'KIEM_TRA_CHAT_LUONG' && /\(rủi ro trung bình\)/.test(l.text)) && p.exemptions.some((d) => /^Rủi ro trung bình: không kiểm tra/.test(d));
      if (phai !== doi || mienNguoc) nguoc.push(`${hs} ${p.code}`);
    }
  }
  // dist-2026-12-26.2 gỡ 465 dòng KTCL hết hiệu lực của 01/2024/TT-BNNPTNT (TT 27/2026/TT-BNNMT) → daDo ~3.523 (trước là >4.000).
  check('mọi mã: policyLines và policyProcedures không nói ngược nhau về đăng ký kiểm tra chất lượng', daDo > 3000 && nguoc.length === 0, { daDo, nguoc: nguoc.slice(0, 10) });
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
