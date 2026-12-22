#!/usr/bin/env node
/**
 * Kiểm chứng đóng phần dữ liệu và tra cứu không chạm L1 của Issue #2776 và #2792:
 *   1. lib/tax-lookup.js: khi HS_CHINH_SACH_IN_DUC_TIEN=on (cơ chế hạ có điều kiện 07/2023/TT-NHNN),
 *      xóa văn bản NHNN khỏi vanBanQuanLy ở 20 mã (giữ nguyên khi là hàng in, đúc tiền thật và
 *      khi cờ TẮT), chuẩn hóa chính tả "cơ sở", cập nhật warnings.summary và bỏ policyProcedures
 *      KTCL rỗng nghĩa vụ trên 72249000; không làm lệch các mã ngoài diện.
 *   2. data/conflicts.json: bổ sung cụm dễ nhầm 94052190, 94054290, 85131090 (mã sống 100 trong tax.json).
 *   3. data/trade-synonyms.json & searchCandidates: đèn bàn LED pin sạc, đèn để bàn hình thú LED 5V,
 *      đèn xách tay pin LED trả đủ ứng viên 94052190 / 85131090 / 94054290, kèm các ca ngược sạch.
 *   4. data/thuc-the/{39,85}.jsonl (timTriThuc): bổ sung thực thể TEN_THI_TRUONG_CAN_HOI cho
 *      tấm/thanh/que nhựa POM (Ch.39) và đèn xách tay/cầm tay pin LED (Ch.85).
 */
import './test-isolate-data.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const taxData = require(join(ROOT, 'data', 'tax.json'));
const conflicts = require(join(ROOT, 'data', 'conflicts.json'));
const { buildTaxLookup } = require(join(ROOT, 'lib', 'tax-lookup.js'));
const { lookupTradeTerms } = require(join(ROOT, 'lib', 'trade-synonyms.js'));
const { searchCandidates } = require(join(ROOT, 'lib', 'search-utils.js'));
const { timTriThuc } = require(join(ROOT, 'lib', 'tri-thuc', 'cua-vao-cong.js'));

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    const msg = detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 500)}`;
    console.log(`FAIL ${name}${msg}`);
  }
}

const EXPECTED_DOWNGRADE_16 = [
  '32151110', '32151190', '32151990',
  '39209921', '39209929', '39209931', '39209939', '39209990',
  '48026911', '48026919',
  '72069000', '72189900', '72249000',
  '84201090', '84543000', '84624900',
];
const EXPECTED_KEEP_BLOCKING_4 = ['49119990', '84431300', '84431600', '84431900'];
const savedFlag = process.env.HS_CHINH_SACH_IN_DUC_TIEN;

try {
  // ── 1. lib/tax-lookup.js: Cờ TẮT quay lui giữ nguyên hành vi cũ ────────────────────────────
  process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'off';
  const off3920 = buildTaxLookup('39209931', { name: 'Tấm nhựa polyacetal POM' });
  check(
    'TaxLookup (cờ TẮT) 39209931 giữ BLOCKING và vanBanQuanLy có 07/2023/TT-NHNN',
    off3920.policyLevel === 'BLOCKING' && (off3920.vanBanQuanLy || []).includes('07/2023/TT-NHNN'),
    { lvl: off3920.policyLevel, vb: off3920.vanBanQuanLy },
  );
  const off7224 = buildTaxLookup('72249000', { name: 'Thép hợp kim dạng thanh' });
  check(
    'TaxLookup (cờ TẮT) 72249000 giữ nguyên BLOCKING và vanBanQuanLy có 07/2023/TT-NHNN (bỏ policyProcedures khỏi /api/tax)',
    off7224.policyLevel === 'BLOCKING' && (off7224.vanBanQuanLy || []).includes('07/2023/TT-NHNN') && off7224.policyProcedures === undefined,
    { lvl: off7224.policyLevel, vb: off7224.vanBanQuanLy, proc: off7224.policyProcedures?.length },
  );

  const nonNhnnSample = ['94052190', '85131090', '39169029', '30049099', '85044090'];
  const offSnap = Object.fromEntries(nonNhnnSample.map((k) => [k, JSON.stringify(buildTaxLookup(k, { name: 'Hàng thương mại' }))]));

  // ── 2. lib/tax-lookup.js: Cờ BẬT sạch vanBanQuanLy, chính tả, summary và 72249000 ────────────
  process.env.HS_CHINH_SACH_IN_DUC_TIEN = 'on';
  for (const k of nonNhnnSample) {
    const onSnap = JSON.stringify(buildTaxLookup(k, { name: 'Hàng thương mại' }));
    check(`TaxLookup mã ngoài diện NHNN ${k}: OFF khớp ON từng byte`, onSnap === offSnap[k]);
  }

  for (const hs of EXPECTED_DOWNGRADE_16) {
    const r = buildTaxLookup(hs, { name: hs === '39209931' ? 'Tấm nhựa POM' : 'Hàng hóa thương mại thông thường' });
    const vbClean = !(r.vanBanQuanLy || []).includes('07/2023/TT-NHNN');
    const noTypo = !/cơ\s+sỏ/iu.test(r.policyByHs || '') && /cơ sở/u.test(r.policyByHs || '');
    const condSummary = /chỉ áp dụng|nếu là hàng hóa/iu.test(r.warnings?.summary || '');
    const noStaleProc = hs !== '72249000' || !r.policyProcedures || r.policyProcedures.length === 0;
    check(
      `TaxLookup (cờ BẬT) ${hs}: INFO, sạch NHNN trong vanBanQuanLy, sửa "cơ sở", summary có điều kiện, sạch procedure thừa`,
      r.policyLevel === 'INFO' && vbClean && noTypo && condSummary && noStaleProc,
      { lvl: r.policyLevel, vb: r.vanBanQuanLy, byHs: r.policyByHs, sum: r.warnings?.summary, proc: r.policyProcedures?.length },
    );
  }

  for (const hs of EXPECTED_KEEP_BLOCKING_4) {
    const r = buildTaxLookup(hs, { name: 'Thiết bị công nghiệp thương mại' });
    check(
      `TaxLookup (cờ BẬT) ${hs}: giữ BLOCKING (BTTTT), lọc 07/2023/TT-NHNN khỏi vanBanQuanLy và sửa "cơ sở"`,
      r.policyLevel === 'BLOCKING'
        && !(r.vanBanQuanLy || []).includes('07/2023/TT-NHNN')
        && (r.vanBanQuanLy || []).some((v) => /TT-BTTTT/i.test(v))
        && !/cơ\s+sỏ/iu.test(r.policyByHs || ''),
      { lvl: r.policyLevel, vb: r.vanBanQuanLy, byHs: r.policyByHs },
    );
  }

  const posPaper = buildTaxLookup('39209931', { name: 'Giấy in tiền polymer do cơ sở in tiền nhập khẩu theo chỉ định NHNN' });
  check(
    'TaxLookup ca ngược (cờ BẬT) giấy in tiền polymer: giữ BLOCKING và vanBanQuanLy có 07/2023/TT-NHNN',
    posPaper.policyLevel === 'BLOCKING' && (posPaper.vanBanQuanLy || []).includes('07/2023/TT-NHNN'),
    { lvl: posPaper.policyLevel, vb: posPaper.vanBanQuanLy },
  );

  // ── 3. data/conflicts.json: 94052190 vs 94054290 vs 85131090 ────────────────────────────────
  for (const hs of ['94052190', '94054290', '85131090']) {
    const entry = conflicts[hs];
    const valid = Boolean(
      entry
      && entry.hsCode === hs
      && entry.riskLevel === 'ORANGE'
      && Array.isArray(entry.confusedWith)
      && entry.confusedWith.length >= 4
      && entry.confusedWith.every((c) => Boolean(taxData[c]))
      && Array.isArray(entry.reasonsVi)
      && entry.reasonsVi.length >= entry.confusedWith.length,
    );
    check(`conflicts.json[${hs}] tồn tại, mã sống 100 và đủ lý do phân biệt`, valid, entry);
  }
  check(
    'conflicts.json[94052190] đối chiếu đủ 85131090 và 94054290',
    conflicts['94052190']?.confusedWith?.includes('85131090') && conflicts['94052190']?.confusedWith?.includes('94054290'),
  );
  check(
    'conflicts.json[85131090] đối chiếu đủ 94052190 và 94054290',
    conflicts['85131090']?.confusedWith?.includes('94052190') && conflicts['85131090']?.confusedWith?.includes('94054290'),
  );

  // ── 4. data/trade-synonyms.json & searchCandidates: #2776 Đèn bàn LED pin sạc & Đèn xách tay ─
  const sDesk = searchCandidates('đèn bàn LED pin sạc', { topCandidates: 6 }).map((c) => c.hsCode);
  check(
    'searchCandidates("đèn bàn LED pin sạc") trả top 3 đủ 94052190, 85131090, 94054290 và không lẫn pin 8507',
    sDesk[0] === '94052190' && sDesk.slice(0, 3).includes('85131090') && sDesk.slice(0, 3).includes('94054290') && !sDesk.some((h) => h.startsWith('8507')),
    sDesk,
  );
  const sAnimal = searchCandidates('đèn để bàn trang trí hình thú LED pin sạc 5V', { topCandidates: 6 }).map((c) => c.hsCode);
  check(
    'searchCandidates("đèn để bàn trang trí hình thú LED pin sạc 5V") không nhiễu 6308/8507 và trả đủ 94052190/85131090/94054290',
    sAnimal[0] === '94052190' && sAnimal.slice(0, 3).includes('85131090') && sAnimal.slice(0, 3).includes('94054290') && !sAnimal.includes('63080000') && !sAnimal.some((h) => h.startsWith('8507')),
    sAnimal,
  );
  const sPortable = searchCandidates('đèn xách tay pin LED', { topCandidates: 6 }).map((c) => c.hsCode);
  check(
    'searchCandidates("đèn xách tay pin LED") xếp 85131090 top 1, kèm 94052190/94054290 và chặn nhiễu 8471/3924',
    sPortable[0] === '85131090' && sPortable.slice(0, 3).includes('94052190') && !sPortable.some((h) => h.startsWith('8471') || h.startsWith('3924')),
    sPortable,
  );

  for (const neg of ['cục pin sạc dự phòng 10000mAh', 'máy tính xách tay Dell 14 inch', 'bóng đèn LED đuôi E27', 'bộ nguồn cho đèn LED 12V']) {
    const m = (lookupTradeTerms(neg).matches || []).map((x) => x.entryId);
    check(
      `Ca ngược từ điển "${neg}" không kích hoạt mục đèn bàn/đèn xách tay pin LED`,
      !m.includes('den-ban-led-pin-sac') && !m.includes('den-xach-tay-pin-led'),
      m,
    );
  }

  // ── 5. data/thuc-the/{39,85}.jsonl (Cửa A timTriThuc) ───────────────────────────────────────
  const pomSheetCases = [
    ['Tấm nhựa POM', 't39:0635'],
    ['Tấm nhựa polyacetal POM', 't39:0636'],
    ['Tấm nhựa polyoxymethylene', 't39:0637'],
  ];
  for (const [q, idPrefix] of pomSheetCases) {
    const r = await timTriThuc(q);
    const uv = r.hoiKhach?.ungVien || [];
    check(
      `Cửa A Ch.39 "${q}" trả thực thể ${idPrefix} và hoiKhach bậc 4 [3920, 3921, 3926, 3916]`,
      r.hoiKhach?.bac === 4
        && (r.thucThe?.[0]?.id || '').startsWith(`thi-truong:${idPrefix}#`)
        && ['bieu:3920', 'bieu:3921', 'bieu:3926', 'bieu:3916'].every((u) => uv.includes(u)),
      { top0: r.thucThe?.[0]?.id, hoiKhach: r.hoiKhach },
    );
  }

  const pomRodCases = [
    ['Thanh nhựa POM', 't39:0638'],
    ['Que nhựa POM', 't39:0639'],
    ['Thanh nhựa polyacetal POM', 't39:0640'],
  ];
  for (const [q, idPrefix] of pomRodCases) {
    const r = await timTriThuc(q);
    const uv = r.hoiKhach?.ungVien || [];
    check(
      `Cửa A Ch.39 "${q}" trả thực thể ${idPrefix} và hoiKhach bậc 4 [3916, 3920, 3926]`,
      r.hoiKhach?.bac === 4
        && (r.thucThe?.[0]?.id || '').startsWith(`thi-truong:${idPrefix}#`)
        && ['bieu:3916', 'bieu:3920', 'bieu:3926'].every((u) => uv.includes(u)),
      { top0: r.thucThe?.[0]?.id, hoiKhach: r.hoiKhach },
    );
  }

  const portableCases = [
    ['Đèn xách tay pin LED', 't85:2648'],
    ['Đèn cầm tay pin LED', 't85:2649'],
  ];
  for (const [q, idPrefix] of portableCases) {
    const r = await timTriThuc(q);
    check(
      `Cửa A Ch.85 "${q}" trả thực thể ${idPrefix} và hoiKhach bậc 4 [8513, 9405]`,
      r.hoiKhach?.bac === 4
        && (r.thucThe?.[0]?.id || '').startsWith(`thi-truong:${idPrefix}#`)
        && JSON.stringify(r.hoiKhach?.ungVien) === JSON.stringify(['bieu:8513', 'bieu:9405']),
      { top0: r.thucThe?.[0]?.id, hoiKhach: r.hoiKhach },
    );
  }
} finally {
  if (savedFlag === undefined) delete process.env.HS_CHINH_SACH_IN_DUC_TIEN;
  else process.env.HS_CHINH_SACH_IN_DUC_TIEN = savedFlag;
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
