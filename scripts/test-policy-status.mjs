#!/usr/bin/env node
import './test-isolate-data.mjs';
/** Ô chính sách trống ≠ "không có chính sách" — nhất là thuốc, vũ khí, thuốc nổ. */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { mapTaxLookup, mapTaxRecord } = require('../lib/tax-mapper');
const { taxData } = require('../lib/data');

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d))); };

check('có chính sách → RECORDED', mapTaxLookup('01012100').policyStatus === 'RECORDED');
for (const hs of ['30033100', '93033010']) {
  const r = mapTaxLookup(hs);
  check(`${hs} trống → NOT_RECORDED + cảnh báo`, r.policyStatus === 'NOT_RECORDED' && r.policyNoteSeverity === 'warning', r);
}
const empty36 = Object.values(taxData).find((r) => r.hs.startsWith('36') && !String(r.cs).trim());
if (empty36) check('chương 36 trống → cảnh báo', mapTaxLookup(empty36.hs).policyNoteSeverity === 'warning');
const all = Object.keys(taxData).filter((h) => !h.startsWith('98')).slice(0, 2000).map((h) => mapTaxLookup(h));
check('mọi mã đều có policyStatus', all.every((r) => ['RECORDED', 'NOT_RECORDED'].includes(r.policyStatus)));

// Hồi quy #2956 Mục 7: tỷ lệ chương lọc mức BLOCKING, xóa mâu thuẫn policyNoteVi và thống nhất policyCheckStatus
const VALID_CHECK_STATUS = new Set(['DA_CO_CHINH_SACH_BAT_BUOC', 'CO_LUU_Y_DIEU_KIEN', 'DA_RA_KHONG_PHAT_HIEN']);

const r9616 = mapTaxLookup('96162000');
check(
  '#2956 96162000 hết báo động giả chương 96 → info + DA_RA_KHONG_PHAT_HIEN',
  r9616.policyStatus === 'NOT_RECORDED'
    && r9616.policyCheckStatus === 'DA_RA_KHONG_PHAT_HIEN'
    && r9616.policyNoteSeverity === 'info'
    && !String(r9616.policyNoteVi || '').includes('60')
    && !String(r9616.policyNoteVi || '').includes('bắt buộc kiểm tra'),
  { policyStatus: r9616.policyStatus, policyCheckStatus: r9616.policyCheckStatus, policyNoteSeverity: r9616.policyNoteSeverity, policyNoteVi: r9616.policyNoteVi },
);

for (const hs of ['28416100', '12102000']) {
  const r = mapTaxLookup(hs);
  check(
    `#2956 ${hs} trống cột cs nhưng BLOCKING → warning + DA_CO_CHINH_SACH_BAT_BUOC, không ghi CHƯA ghi nhận`,
    r.policyStatus === 'NOT_RECORDED'
      && r.policyCheckStatus === 'DA_CO_CHINH_SACH_BAT_BUOC'
      && r.policyNoteSeverity === 'warning'
      && String(r.policyNoteVi || '').includes('policyLines')
      && !String(r.policyNoteVi || '').includes('CHƯA ghi nhận'),
    { policyStatus: r.policyStatus, policyCheckStatus: r.policyCheckStatus, policyNoteSeverity: r.policyNoteSeverity, policyNoteVi: r.policyNoteVi },
  );
}

const r8481 = mapTaxLookup('84818011');
const EXPECTED_8481_NOTE = 'Dữ liệu CHƯA ghi nhận chính sách quản lý cho mã này — không có nghĩa là không có. Kiểm tra văn bản quản lý chuyên ngành nếu hàng có tính chất đặc thù.';
check(
  '#2956 84818011 giữ nguyên policyNoteVi gốc + CO_LUU_Y_DIEU_KIEN',
  r8481.policyStatus === 'NOT_RECORDED'
    && r8481.policyCheckStatus === 'CO_LUU_Y_DIEU_KIEN'
    && r8481.policyNoteSeverity === 'info'
    && r8481.policyNoteVi === EXPECTED_8481_NOTE,
  { policyStatus: r8481.policyStatus, policyCheckStatus: r8481.policyCheckStatus, policyNoteSeverity: r8481.policyNoteSeverity, policyNoteVi: r8481.policyNoteVi },
);

const r0101 = mapTaxLookup('01012100');
check(
  '#2956 01012100 có cs bắt buộc → RECORDED + DA_CO_CHINH_SACH_BAT_BUOC',
  r0101.policyStatus === 'RECORDED' && r0101.policyCheckStatus === 'DA_CO_CHINH_SACH_BAT_BUOC',
  { policyStatus: r0101.policyStatus, policyCheckStatus: r0101.policyCheckStatus },
);

for (const hs of ['73079910', '96170010']) {
  const r = mapTaxLookup(hs);
  check(
    `#2956 ${hs} có cs nhưng hasActionablePolicy=false → RECORDED + CO_LUU_Y_DIEU_KIEN`,
    r.policyStatus === 'RECORDED'
      && r.hasActionablePolicy === false
      && r.policyCheckStatus === 'CO_LUU_Y_DIEU_KIEN',
    { policyStatus: r.policyStatus, policyCheckStatus: r.policyCheckStatus, policyLevel: r.policyLevel, hasActionablePolicy: r.hasActionablePolicy },
  );
}

for (const hs of ['90131020', '85151911']) {
  const r = mapTaxLookup(hs);
  check(
    `#2956 ${hs} trống cs nhưng reviewByName NOTICE → warning + CO_LUU_Y_DIEU_KIEN, không trỏ hsListings rỗng`,
    r.policyStatus === 'NOT_RECORDED'
      && r.reviewByName === true
      && r.policyLevel === 'NOTICE'
      && r.policyCheckStatus === 'CO_LUU_Y_DIEU_KIEN'
      && r.policyNoteSeverity === 'warning'
      && !r.hsListings
      && !String(r.policyNoteVi || '').includes('CHƯA ghi nhận')
      && !String(r.policyNoteVi || '').includes('hsListings'),
    { policyStatus: r.policyStatus, policyCheckStatus: r.policyCheckStatus, policyLevel: r.policyLevel, policyNoteSeverity: r.policyNoteSeverity, policyNoteVi: r.policyNoteVi },
  );
}

let totalAll = 0;
let badCheckStatus = 0;
let blockingStatusMismatch = 0;
let nonBlockingPromoted = 0;
let actionableNoteConflict = 0;
let phantomListingsRef = 0;
let statusInvariantMismatch = 0;
const lechXem = []; // chữ của dòng nêu điều kiện của món hàng hoặc ghi chưa đối chiếu ⇔ dòng bật cho chuyên viên xem
for (const rec of Object.values(taxData)) {
  totalAll += 1;
  const m = mapTaxRecord(rec);
  const expectedStatus = String(rec.cs || '').trim() ? 'RECORDED' : 'NOT_RECORDED';
  if (m.policyStatus !== expectedStatus) statusInvariantMismatch += 1;
  if (!VALID_CHECK_STATUS.has(m.policyCheckStatus)) badCheckStatus += 1;
  if (m.policyLevel === 'BLOCKING' && m.policyCheckStatus !== 'DA_CO_CHINH_SACH_BAT_BUOC') blockingStatusMismatch += 1;
  if (m.policyLevel !== 'BLOCKING' && m.policyCheckStatus === 'DA_CO_CHINH_SACH_BAT_BUOC') nonBlockingPromoted += 1;
  if (m.hasActionablePolicy === true && String(m.policyNoteVi || '').includes('CHƯA ghi nhận')) {
    actionableNoteConflict += 1;
  }
  for (const l of m.policyLines) {
    const neuDieuKien = /chỉ khi hàng|nếu hàng là/.test(l.text) && (!/bảng kê/.test(l.text) || /ví dụ: \S/.test(l.text));
    const phaiXem = (l.source === 'name' && l.level !== 'BLOCKING') || (m.policyLevel !== 'BLOCKING' && l.level === 'NOTICE' && (neuDieuKien || /chưa đối chiếu điều kiện áp dụng/.test(l.text)));
    if (Boolean(l.reviewByName) !== phaiXem) lechXem.push(`${rec.hs}: ${l.text}`);
  }
  const hasListings = Array.isArray(m.hsListings) && m.hsListings.length > 0;
  if (!hasListings && String(m.policyNoteVi || '').includes('hsListings')) {
    phantomListingsRef += 1;
  }
}
check(
  `#2956 toàn biểu ${totalAll} mã: 0 mã hasActionablePolicy ghi CHƯA ghi nhận và 0 mã không có hsListings trỏ hsListings`,
  totalAll === 11871 && actionableNoteConflict === 0 && phantomListingsRef === 0,
  { totalAll, actionableNoteConflict, phantomListingsRef },
);
check(
  `#2956 toàn biểu ${totalAll} mã: DA_CO_CHINH_SACH_BAT_BUOC khớp đúng policyLevel=BLOCKING, mọi mã có policyCheckStatus chuẩn và giữ bất biến policyStatus`,
  totalAll === 11871 && badCheckStatus === 0 && blockingStatusMismatch === 0 && nonBlockingPromoted === 0 && statusInvariantMismatch === 0,
  { totalAll, badCheckStatus, blockingStatusMismatch, nonBlockingPromoted, statusInvariantMismatch },
);
check('toàn biểu: mã chưa bị chặn thì dòng nêu thẳng điều kiện của món hàng, hoặc ghi "chưa đối chiếu điều kiện áp dụng" ⇔ dòng bật cho chuyên viên xem', lechXem.length === 0, lechXem.slice(0, 5));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
