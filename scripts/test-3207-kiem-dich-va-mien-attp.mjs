#!/usr/bin/env node
/**
 * Kiểm chứng sửa lỗi #3207 thuộc phạm vi hs-code-api:
 *   1. lib/policy-procedures.js + lib/tax-lookup.js: phân giải đúng loại kiểm dịch
 *      (kiểm dịch động vật vs thực vật, hoặc cả hai) thay vì mặc định 'kiểm dịch thực vật'
 *      cho mọi requiresQuarantine (vd Pepton 35040000, thịt 02031200, mỡ 15011000).
 *   2. data/policy-procedures.json: đủ 09 trường hợp miễn kiểm tra nhà nước về ATTP
 *      theo Điều 13 Nghị định 15/2018/NĐ-CP (bao gồm khoản 7 sản xuất nội bộ).
 *   3. Bảo toàn ca thực vật (08140000), ca kép động+thực vật (23099011), ca tảo biển M7+M9
 *      (12122190 không dính giả kiểm dịch động vật) và registry 01/2024/TT-BNNPTNT (HET_HIEU_LUC_MOT_PHAN).
 */
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getProcedures } = require('../lib/policy-procedures.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { lookup, evaluateStatusAt, coBangMa, hsListings } = require('../lib/plhq-registry.js');

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  }
}

// 1. Ca thật #3207: Pepton 35040000 phải trả kiem-dich-dong-vat + attp, KHÔNG trả kiem-dich-thuc-vat
const r3504 = buildTaxLookup('35040000', {});
const codes3504 = (r3504.policyProcedures || []).map((p) => p.code);
check(
  '35040000 (Pepton): policyProcedures gồm attp và kiem-dich-dong-vat, không còn kiem-dich-thuc-vat',
  codes3504.includes('attp') && codes3504.includes('kiem-dich-dong-vat') && !codes3504.includes('kiem-dich-thuc-vat'),
  codes3504,
);

const attp3504 = (r3504.policyProcedures || []).find((p) => p.code === 'attp');
check(
  '35040000 attp.exemptions đủ 9 trường hợp miễn Điều 13 NĐ 15/2018 và có khoản 7 sản xuất nội bộ',
  Array.isArray(attp3504?.exemptions)
    && attp3504.exemptions.length === 9
    && attp3504.exemptions.some((e) => /sản xuất nội bộ/i.test(e) && /không tiêu thụ/i.test(e) && /Điều 13 khoản 7/i.test(e))
    && attp3504.exemptions.some((e) => /quá cảnh/i.test(e) && /Điều 13 khoản 4/i.test(e))
    && attp3504.exemptions.some((e) => /khẩn cấp/i.test(e) && /Điều 13 khoản 9/i.test(e)),
  attp3504?.exemptions,
);

// 2. Các mã kiểm dịch động vật thuần khác không còn bị gắn nhầm kiem-dich-thuc-vat
for (const hs of ['02031200', '15011000', '35022000', '01061100', '23091010']) {
  const r = buildTaxLookup(hs, {});
  const codes = (r.policyProcedures || []).map((p) => p.code);
  check(
    `${hs}: policyProcedures là kiem-dich-dong-vat, không gắn nhầm kiem-dich-thuc-vat`,
    codes.includes('kiem-dich-dong-vat') && !codes.includes('kiem-dich-thuc-vat'),
    codes,
  );
}

// 3. Đối chứng thực vật thuần (08140000) và ca kép (23099011, 01064100)
const codes0814 = (buildTaxLookup('08140000', {}).policyProcedures || []).map((p) => p.code);
check(
  '08140000 (vỏ cam chanh): giữ kiem-dich-thuc-vat, không gắn kiem-dich-dong-vat',
  codes0814.includes('kiem-dich-thuc-vat') && !codes0814.includes('kiem-dich-dong-vat'),
  codes0814,
);

for (const hsDual of ['23099011', '01064100']) {
  const codesDual = (buildTaxLookup(hsDual, {}).policyProcedures || []).map((p) => p.code);
  check(
    `${hsDual}: đủ cả kiem-dich-dong-vat lẫn kiem-dich-thuc-vat`,
    codesDual.includes('kiem-dich-dong-vat') && codesDual.includes('kiem-dich-thuc-vat'),
    codesDual,
  );
}

// 4. Ca ngược: 12122190 có M7 "Loài thủy sản XK có ĐK" và M9 KDTV → chỉ ra kiem-dich-thuc-vat
const codes1212 = (buildTaxLookup('12122190', {}).policyProcedures || []).map((p) => p.code);
check(
  '12122190 (tảo biển M7+M9): chỉ ra kiem-dich-thuc-vat, không khớp nhầm M7 thủy sản XK thành KDĐV',
  codes1212.includes('kiem-dich-thuc-vat') && !codes1212.includes('kiem-dich-dong-vat'),
  codes1212,
);

// 5. Đơn vị getProcedures: gọi độc lập với rawText, listingDerived, policyLines, và ca rỗng tương thích ngược
check(
  'getProcedures độc lập theo rawText M1 → kiem-dich-dong-vat',
  getProcedures({ requiresQuarantine: true, rawText: 'Động vật, sản phẩm động vật trên cạn phải kiểm dịch (01/2024/TT-BNNPTNT M1)' }).map((p) => p.code).join(',') === 'kiem-dich-dong-vat',
);
check(
  'getProcedures độc lập theo listingDerived → kiem-dich-dong-vat',
  getProcedures({ requiresQuarantine: true, listingDerived: ['LISTING_KIEM_DICH_DONG_VAT'] }).map((p) => p.code).join(',') === 'kiem-dich-dong-vat',
);
check(
  'getProcedures độc lập theo policyLines INFO bị hạ cấp không đè tín hiệu thực',
  getProcedures(
    { requiresQuarantine: true, listingDerived: ['LISTING_KIEM_DICH_DONG_VAT'] },
    { policyLines: [{ rule: 'LISTING_KIEM_DICH_THUC_VAT', level: 'INFO', text: 'Đã loại trừ kiểm dịch thực vật' }] },
  ).map((p) => p.code).join(',') === 'kiem-dich-dong-vat',
);
check(
  'getProcedures giả lập rỗng dấu hiệu giữ fallback kiem-dich-thuc-vat',
  getProcedures({ requiresQuarantine: true }).map((p) => p.code).join(',') === 'kiem-dich-thuc-vat',
);
check(
  'getProcedures requiresQuarantine=false không sinh thủ tục kiểm dịch',
  getProcedures({ requiresQuarantine: false }).length === 0,
);

check(
  'getProcedures không khớp nhầm mệnh đề phủ định ("Không thuộc diện kiểm dịch thực vật") trong summary',
  getProcedures({
    requiresQuarantine: true,
    listingDerived: ['LISTING_KIEM_DICH_DONG_VAT'],
    summary: 'Hàng phải kiểm dịch động vật. Không thuộc diện kiểm dịch thực vật.',
  }).map((p) => p.code).join(',') === 'kiem-dich-dong-vat',
);

// 6. Kiểm chống ReDoS quy tắc 6b: 40.000 từ lặp thiếu hậu tố phải chạy tuyến tính dưới 2.000 ms
const t0ReDoS = Date.now();
const advAnimal = 'động vật '.repeat(40000);
const advCircular = '01/2024/tt-bnnptnt '.repeat(40000);
const resAdvA = getProcedures({ requiresQuarantine: true, rawText: advAnimal });
const resAdvB = getProcedures({ requiresQuarantine: true, rawText: advCircular });
const dtReDoS = Date.now() - t0ReDoS;
check(
  `Chống ReDoS quy tắc 6b: 2x40.000 từ lặp xong dưới 2.000 ms (${dtReDoS} ms)`,
  dtReDoS < 2000 && resAdvA.length >= 1 && resAdvB.length >= 1,
  { dtReDoS, a: resAdvA.length, b: resAdvB.length },
);

// 7. Khóa hồi quy hiệu lực 01/2024/TT-BNNPTNT trong hs-code-api phải là HET_HIEU_LUC_MOT_PHAN & active=true
const reg01 = lookup('01/2024/TT-BNNPTNT');
const st01 = evaluateStatusAt('01/2024/TT-BNNPTNT');
check(
  '01/2024/TT-BNNPTNT giữ nguyên HET_HIEU_LUC_MOT_PHAN và active=true',
  reg01?.tinhTrang === 'HET_HIEU_LUC_MOT_PHAN' && st01?.tinhTrang === 'HET_HIEU_LUC_MOT_PHAN' && st01?.active === true,
  { reg: reg01?.tinhTrang, st: st01 },
);

// 8. Kiểm dịch áp theo mã: bảng chưa đối chiếu bản gốc (verified: false) vắng dòng thì giữ BLOCKING kiểm lại; khi đã đối chiếu (dist-2026-12-26.2+) thì chính 4 mã có dòng KIEM_DICH_DONG_VAT trực tiếp.
const daDoiChieu01 = coBangMa('01/2024/TT-BNNPTNT', { daDoiChieu: true });
for (const hs of ['02041000', '02043000', '02061000', '35022000']) {
  const r = buildTaxLookup(hs, {});
  const dong = (r.policyLines || []).find((l) => /kiểm dịch/i.test(l.text));
  const khopNguon = daDoiChieu01
    ? hsListings(hs).some((l) => l.soHieu === '01/2024/TT-BNNPTNT' && l.active !== false && l.loaiTacDong === 'KIEM_DICH_DONG_VAT')
    : /chưa đối chiếu bản gốc/.test(dong?.reasonVi || '');
  check(`${hs}: phải kiểm dịch (dù bảng trích rơi dòng chưa đối chiếu hay có dòng kiểm dịch trực tiếp)`, r.policyLevel === 'BLOCKING' && r.hasActionablePolicy === true && r.warnings?.requiresQuarantine === true && khopNguon, [r.policyLevel, r.warnings?.requiresQuarantine, daDoiChieu01, dong?.reasonVi]);
}
// Ca ngược: phần thực vật của bảng trích đủ dòng, bản gốc Mục 9 không ghi 11.09 nên dòng kiểm dịch thực vật của gluten vẫn là lưu ý
const dong1109 = (buildTaxLookup('11090000', {}).policyLines || []).filter((l) => /kiểm dịch thực vật/i.test(l.text));
check('11090000 (gluten lúa mì): dòng kiểm dịch thực vật vẫn là lưu ý', dong1109.length > 0 && dong1109.every((l) => l.level === 'NOTICE'), dong1109.map((l) => l.level));
// Ca ngược: bảng đã đối chiếu bản gốc mà không có mã thì là không áp dụng
const { classifyPolicy } = require('../lib/policy-levels.js');
const daDoiChieu = classifyPolicy('Động vật, sản phẩm động vật phải kiểm dịch (09/2024/TT-BYT)', null, [], [], { hs: '02041000' });
check('bảng đã đối chiếu bản gốc không có mã → lưu ý, không chặn', daDoiChieu.policyLevel === 'NOTICE', daDoiChieu.policyLines.map((l) => [l.level, l.rule]));
// Ca ngược: nghĩa vụ theo công dụng (chất cấm dùng trong thức ăn chăn nuôi, Mục 15 chưa có trong bảng trích) không thành chặn cho phẩm nhuộm
const r3204 = buildTaxLookup('32041110', {});
check('32041110 (phẩm nhuộm): vẫn mức lưu ý, không chặn', r3204.policyLevel === 'NOTICE' && r3204.warnings?.requiresQuarantine !== true, r3204.policyLevel);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
