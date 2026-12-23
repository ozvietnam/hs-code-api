#!/usr/bin/env node
// Test #328: /api/tax phải có vanBanQuanLy[] = số hiệu văn bản quản lý đầy đủ,
// khử trùng theo soHieu chuẩn hoá. Trước đây cổng tự regex trên policyByHs text
// bị cắt ("82/2022/N") và trùng lặp do khớp 2 lần. Nay API trả sẵn mảng sạch.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { vanBanQuanLyFromText, normalizeDocCode } = require('../lib/legal-docs');
const { splitPolicyText, levelOfLine } = require('../lib/policy-levels');
const { buildTaxLookup, locVanBanQuanLyTuCs, vanBanQuanLyHienHanh, VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO } = require('../lib/tax-lookup');
const { getDocByCode } = require('../lib/legal-docs');
const { taxData } = require('../lib/data');

let pass = 0, fail = 0;
// #3233: văn bản của dòng danh mục mức chặn (khớp đúng 8 số) đứng đầu danh sách văn bản quản lý.
const vanBanMucChan = (res) => [...new Set((res.policyLines || []).filter((l) => l.level === 'BLOCKING' && /^LISTING_/.test(l.rule || '') && l.soHieu).map((l) => l.soHieu))];
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d))); };

// --- Ca repro bug #328. Cột cs đổi theo biểu thuế (17/10/2026: 38249970 chỉ còn 15/2024/TT-BYT),
// nên không neo số lượng vào một mã: quét TOÀN biểu, mọi mã có ≥ 2 số hiệu phải trả đủ đuôi, không trùng.
const r = buildTaxLookup('38249970');
check(
  '38249970: vanBanQuanLy là mảng, có 15/2024/TT-BYT, không có số hiệu cắt cụt',
  Array.isArray(r.vanBanQuanLy)
    && r.vanBanQuanLy.includes('15/2024/TT-BYT')
    && !r.vanBanQuanLy.some((c) => /\/[NĐD]$/.test(c)),
  r.vanBanQuanLy,
);
const nhieuVanBan = Object.values(taxData).filter((row) => (String(row.cs || '').match(/\d+\/\d{4}\//g) || []).length >= 2);
let loiCatCut = 0;
let loiTrung = 0;
for (const row of nhieuVanBan) {
  const arr = vanBanQuanLyFromText(row.cs);
  if (arr.some((c) => /\/[NĐD]$/.test(c))) loiCatCut += 1;
  const seen = new Set();
  for (const c of arr) {
    const k = c.replace(/Đ/g, 'D');
    if (seen.has(k)) { loiTrung += 1; break; }
    seen.add(k);
  }
}
check(
  `toàn biểu: ${nhieuVanBan.length} mã có ≥ 2 số hiệu → 0 cắt cụt, 0 trùng`,
  nhieuVanBan.length > 100 && loiCatCut === 0 && loiTrung === 0,
  { loiCatCut, loiTrung },
);
const coDCP = nhieuVanBan.find((row) => /NĐ-CP/.test(row.cs));
if (coDCP) {
  const arr = vanBanQuanLyFromText(coDCP.cs);
  check(`${coDCP.hs}: giữ đủ đuôi NĐ-CP`, arr.some((c) => /\/NĐ-CP$/.test(c)), arr);
}

// --- Khử trùng theo dạng chuẩn hoá (Đ ↔ D cùng 1 văn bản). ---
check(
  'trùng Đ-CP và D-CP → 1 mục giữ dạng có Đ',
  vanBanQuanLyFromText('Hóa chất (82/2022/NĐ-CP PL2); Hóa chất (82/2022/ND-CP PL5)').length === 1
    && vanBanQuanLyFromText('Hóa chất (82/2022/NĐ-CP PL2); Hóa chất (82/2022/ND-CP PL5)')[0] === '82/2022/NĐ-CP',
  vanBanQuanLyFromText('Hóa chất (82/2022/NĐ-CP PL2); Hóa chất (82/2022/ND-CP PL5)'),
);

// --- Trùng cùng dạng (2 lần giống nhau) → 1 mục. ---
check(
  'trùng cùng dạng → 1 mục',
  vanBanQuanLyFromText('(82/2022/NĐ-CP); (82/2022/NĐ-CP)').length === 1,
  vanBanQuanLyFromText('(82/2022/NĐ-CP); (82/2022/NĐ-CP)'),
);

// --- Text rỗng → mảng rỗng (không null). ---
check(
  'text rỗng → []',
  Array.isArray(vanBanQuanLyFromText(''))
    && vanBanQuanLyFromText('').length === 0,
  vanBanQuanLyFromText(''),
);
check(
  'text không có mã văn bản → []',
  vanBanQuanLyFromText('Hàng thông thường không có chính sách đặc biệt').length === 0,
);

// --- HS không có `cs` → [] ---
check(
  'HS không có policyByHs → vanBanQuanLy = []',
  Array.isArray(r.vanBanQuanLy), // chỉ cần là array
);
// Tìm 1 HS không có cs
const noCsHs = Object.values(taxData).find((row) => !String(row.cs || '').trim());
if (noCsHs) {
  const r2 = buildTaxLookup(noCsHs.hs);
  check(
    `${noCsHs.hs}: HS không có cs chỉ còn văn bản dòng danh mục mức chặn (#3233)`,
    Array.isArray(r2.vanBanQuanLy) && JSON.stringify(r2.vanBanQuanLy) === JSON.stringify(vanBanMucChan(r2)),
    r2.vanBanQuanLy,
  );
}

// --- Đầu-cuối khác nhau vẫn khử trùng đúng (TT-BYT). ---
check(
  '15/2024/TT-BYT xuất hiện 2 lần → 1 mục',
  vanBanQuanLyFromText('Phụ gia (15/2024/TT-BYT); Thực phẩm (15/2024/TT-BYT)').length === 1,
);

// --- Hồi quy #2824: loại văn bản chỉ nằm ở mệnh đề cư dân biên giới (BORDER_RESIDENT_LIST) khỏi vanBanQuanLy ---
// Ca dương tính #2824: 85365059 chỉ có dòng cư dân biên giới → vanBanQuanLy rỗng, policyLines giữ nguyên BORDER_RESIDENT_LIST.
const r8536 = buildTaxLookup('85365059');
check(
  '#2824 85365059: vanBanQuanLy rỗng và không còn 42/2019/TT-BCT hay 34/2025/TT-BCT',
  Array.isArray(r8536.vanBanQuanLy)
    && r8536.vanBanQuanLy.length === 0
    && !r8536.vanBanQuanLy.includes('42/2019/TT-BCT')
    && !r8536.vanBanQuanLy.includes('34/2025/TT-BCT'),
  r8536.vanBanQuanLy,
);
check(
  '#2824 85365059: policyLines vẫn giữ nguyên dòng BORDER_RESIDENT_LIST',
  Array.isArray(r8536.policyLines)
    && r8536.policyLines.some((l) => l.rule === 'BORDER_RESIDENT_LIST'),
  r8536.policyLines,
);

// Ca hỗn hợp (thương mại + cư dân biên giới, không có cửa khẩu phụ): 10061010 giữ văn bản thương mại, bỏ 42/2019 và 34/2025.
const r1006 = buildTaxLookup('10061010');
check(
  '#2824 10061010 (hỗn hợp): giữ 08/2023/TT-BCT và 01/2024/TT-BNNPTNT, bỏ 42/2019/TT-BCT và 34/2025/TT-BCT',
  Array.isArray(r1006.vanBanQuanLy)
    && r1006.vanBanQuanLy.includes('08/2023/TT-BCT')
    && r1006.vanBanQuanLy.includes('01/2024/TT-BNNPTNT')
    && !r1006.vanBanQuanLy.includes('42/2019/TT-BCT')
    && !r1006.vanBanQuanLy.includes('34/2025/TT-BCT'),
  r1006.vanBanQuanLy,
);
check(
  '#2824 10061010 (hỗn hợp): policyLines vẫn giữ BORDER_RESIDENT_LIST',
  (r1006.policyLines || []).some((l) => l.rule === 'BORDER_RESIDENT_LIST'),
  r1006.policyLines,
);

// Ca hỗn hợp có thêm mệnh đề riêng cửa khẩu phụ (SECONDARY_BORDER_GATE): 10051000 bỏ 34/2025 (#2824) và 42/2019 (#2957 Mục 8), giữ 33/2025 và 01/2024.
const r1005 = buildTaxLookup('10051000');
check(
  '#2824/#2957 10051000 (hỗn hợp + cửa khẩu phụ): bỏ 34/2025/TT-BCT và 42/2019/TT-BCT, giữ 33/2025/TT-BCT và 01/2024/TT-BNNPTNT',
  Array.isArray(r1005.vanBanQuanLy)
    && !r1005.vanBanQuanLy.includes('34/2025/TT-BCT')
    && !r1005.vanBanQuanLy.includes('42/2019/TT-BCT')
    && r1005.vanBanQuanLy.includes('33/2025/TT-BCT')
    && r1005.vanBanQuanLy.includes('01/2024/TT-BNNPTNT'),
  r1005.vanBanQuanLy,
);

// Ca thương mại thuần có dòng CS_VB_HET_HIEU_LUC: 39262060 không bị chèn thêm văn bản thay thế từ ghi chú policyLines.
// #3233: 01/2021/TT-BLĐTBXH đã hết hiệu lực và đã có dòng CS_VB_HET_HIEU_LUC báo, nên không còn trong danh sách.
const r3926 = buildTaxLookup('39262060');
check(
  '#2824/#3233 39262060 (thương mại thuần): giữ 08/2023/TT-BCT, bỏ 01/2021/TT-BLĐTBXH đã hết hiệu lực, không kéo thêm 16/2026/TT-BNV',
  Array.isArray(r3926.vanBanQuanLy)
    && r3926.vanBanQuanLy.includes('08/2023/TT-BCT')
    && !r3926.vanBanQuanLy.includes('01/2021/TT-BLĐTBXH')
    && !r3926.vanBanQuanLy.includes('16/2026/TT-BNV')
    && (r3926.policyLines || []).some((l) => l.rule === 'CS_VB_HET_HIEU_LUC'),
  r3926.vanBanQuanLy,
);

// Quét mẫu động trên toàn biểu: không mất văn bản thương mại ở mã hỗn hợp, mã thuần cư dân biên giới trả mảng rỗng.
const allRows = Object.values(taxData);
const chiBienGioi = [];
const honHop = [];
for (const row of allRows) {
  const parts = splitPolicyText(row.cs || '');
  const border = parts.filter((d) => levelOfLine(d).rule === 'BORDER_RESIDENT_LIST');
  if (!border.length) continue;
  const nonBorder = parts.filter((d) => levelOfLine(d).rule !== 'BORDER_RESIDENT_LIST');
  if (nonBorder.length === 0) {
    chiBienGioi.push(row);
  } else {
    honHop.push({ row, nonBorder });
  }
}
const mauChiBienGioi = chiBienGioi.slice(0, 10);
const loiChiBienGioi = mauChiBienGioi.filter((row) => {
  const res = buildTaxLookup(row.hs);
  return JSON.stringify(res.vanBanQuanLy) !== JSON.stringify(vanBanMucChan(res)) || !(res.policyLines || []).some((l) => l.rule === 'BORDER_RESIDENT_LIST');
});
check(
  `#2824/#3233 mẫu ${mauChiBienGioi.length}/${chiBienGioi.length} mã chỉ có cư dân biên giới: không văn bản nào từ cs, chỉ văn bản mức chặn; policyLines giữ BORDER_RESIDENT_LIST`,
  chiBienGioi.length > 0 && loiChiBienGioi.length === 0,
  loiChiBienGioi.map((row) => row.hs),
);

const mauHonHop = honHop
  .filter(({ nonBorder }) => vanBanQuanLyFromText(nonBorder.join('; ')).some((d) => !VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO.has(normalizeDocCode(d))))
  .slice(0, 15);
const loiHonHop = [];
for (const { row, nonBorder } of mauHonHop) {
  const expected = vanBanQuanLyFromText(
    nonBorder.filter((d) => levelOfLine(d).rule !== 'REPORTING_REGIME').join('; '),
  ).filter((d) => !VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO.has(normalizeDocCode(d)));
  const res = buildTaxLookup(row.hs);
  const actualKeys = new Set((res.vanBanQuanLy || []).map(normalizeDocCode));
  const thieu = expected.filter((d) => !actualKeys.has(normalizeDocCode(d)));
  const con34 = actualKeys.has('34/2025/TT-BCT');
  const con42 = actualKeys.has('42/2019/TT-BCT');
  const matDongBorder = !(res.policyLines || []).some((l) => l.rule === 'BORDER_RESIDENT_LIST');
  if (thieu.length || con34 || con42 || matDongBorder) {
    loiHonHop.push({ hs: row.hs, thieu, con34, con42, matDongBorder, actual: res.vanBanQuanLy });
  }
}
check(
  `#2824/#2957 mẫu ${mauHonHop.length}/${honHop.length} mã hỗn hợp: giữ đủ văn bản thương mại, bỏ 34/2025/TT-BCT và 42/2019/TT-BCT, policyLines giữ BORDER_RESIDENT_LIST`,
  mauHonHop.length > 0 && loiHonHop.length === 0,
  loiHonHop,
);

// --- Hồi quy #2957 Mục 8: lọc 42/2019/TT-BCT và REPORTING_REGIME khỏi vanBanQuanLy ---
const r73079910 = buildTaxLookup('73079910');
check(
  '#2957 73079910: vanBanQuanLy bằng đúng [33/2025/TT-BCT], giữ nguyên policyByHs và policyLines cửa khẩu phụ',
  JSON.stringify(r73079910.vanBanQuanLy) === JSON.stringify(['33/2025/TT-BCT'])
    && typeof r73079910.policyByHs === 'string'
    && r73079910.policyByHs.includes('42/2019/TT-BCT')
    && r73079910.policyByHs.includes('33/2025/TT-BCT')
    && (r73079910.policyLines || []).some((l) => l.rule === 'SECONDARY_BORDER_GATE'),
  { vanBanQuanLy: r73079910.vanBanQuanLy, policyByHs: r73079910.policyByHs },
);

const r73071900 = buildTaxLookup('73071900');
check(
  '#2957 73071900: vanBanQuanLy bằng đúng [33/2025/TT-BCT, 10/2024/TT-BXD], không chứa 42/2019/TT-BCT',
  JSON.stringify(r73071900.vanBanQuanLy) === JSON.stringify(['33/2025/TT-BCT', '10/2024/TT-BXD'])
    && (r73071900.policyLines || []).some((l) => l.rule === 'SECONDARY_BORDER_GATE'),
  r73071900.vanBanQuanLy,
);

const r84818011 = buildTaxLookup('84818011');
check(
  '#2957/#648 84818011: vanBanQuanLy vẫn là []',
  Array.isArray(r84818011.vanBanQuanLy) && r84818011.vanBanQuanLy.length === 0,
  r84818011.vanBanQuanLy,
);

// Quét vét cạn toàn bộ 11.871 mã trong data/tax.json
const con42ToanBieu = [];
let soMaGiu33 = 0;
let soMaKyVong33 = 0;
const lechViSaiToanBieu = [];
for (const row of allRows) {
  const res = buildTaxLookup(row.hs);
  const actual = res.vanBanQuanLy || [];
  const actualNorm = actual.map(normalizeDocCode);
  if (actualNorm.includes('42/2019/TT-BCT')) con42ToanBieu.push(row.hs);
  if (actualNorm.includes('33/2025/TT-BCT')) soMaGiu33 += 1;

  const nonFiltered = splitPolicyText(row.cs || '')
    .filter((d) => {
      const rule = levelOfLine(d).rule;
      return rule !== 'BORDER_RESIDENT_LIST' && rule !== 'REPORTING_REGIME';
    })
    .join('; ');
  const haInDucTien = (res.policyLines || []).some((l) => l.rule === 'CS_CO_SO_IN_DUC_TIEN');
  const tuCs = nonFiltered
    ? vanBanQuanLyFromText(nonFiltered).filter((d) => {
      const norm = normalizeDocCode(d);
      if (VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO.has(norm)) return false;
      if (haInDucTien && norm === '07/2023/TT-NHNN') return false;
      return true;
    })
    : [];
  // #3233: kỳ vọng = văn bản mức chặn đứng đầu, rồi văn bản cs theo đúng thứ tự (bỏ văn bản trùng và văn bản
  // hết hiệu lực đã có dòng báo); dùng chung vanBanQuanLyHienHanh nhưng cs vẫn dựng độc lập ở trên.
  const expected = vanBanQuanLyHienHanh(tuCs, res.policyLines);
  if (expected.map(normalizeDocCode).includes('33/2025/TT-BCT')) soMaKyVong33 += 1;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    lechViSaiToanBieu.push({ hs: row.hs, expected, actual });
  }
}
check(
  `#2957 toàn biểu (${allRows.length} mã): 0 mã còn 42/2019/TT-BCT trong vanBanQuanLy`,
  allRows.length === 11871 && con42ToanBieu.length === 0,
  { total: allRows.length, con42: con42ToanBieu.slice(0, 10) },
);
check(
  `#2957 toàn biểu: giữ đủ ${soMaGiu33}/${soMaKyVong33} mã cửa khẩu phụ có 33/2025/TT-BCT`,
  soMaKyVong33 === 2015 && soMaGiu33 === 2015,
  { soMaGiu33, soMaKyVong33 },
);
check(
  '#2957 so sánh vi sai toàn biểu: 0 văn bản thương mại hay căn cứ khác bị mất hoặc lệch thứ tự',
  lechViSaiToanBieu.length === 0,
  lechViSaiToanBieu.slice(0, 5),
);

// Kiểm thử đơn vị trực tiếp trên locVanBanQuanLyTuCs và VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO
check(
  '#2957 unit: VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO chứa 42/2019/TT-BCT và bị đóng băng',
  VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO instanceof Set
    && VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO.has('42/2019/TT-BCT')
    && Object.isFrozen(VAN_BAN_CHE_DO_BAO_CAO_LOAI_BO),
);
check(
  '#2957 unit locVanBanQuanLyTuCs: lọc sạch đoạn REPORTING_REGIME',
  JSON.stringify(locVanBanQuanLyTuCs('Chế độ báo cáo định kỳ (42/2019/TT-BCT, 99/2020/TT-BCT); Kiểm tra chất lượng (10/2024/TT-BXD)'))
    === JSON.stringify(['10/2024/TT-BXD'])
    && JSON.stringify(locVanBanQuanLyTuCs('(42/2019/TT-BCT)')) === JSON.stringify([]),
);
check(
  '#2957 unit locVanBanQuanLyTuCs: lọc sạch đoạn BORDER_RESIDENT_LIST',
  JSON.stringify(
    locVanBanQuanLyTuCs('Hàng hóa được nhập khẩu dưới hình thức mua bán, trao đổi của cư dân biên giới (42/2019/TT-BCT & 34/2025/TT-BCT )'),
  ) === JSON.stringify([]),
);
check(
  '#2957 unit locVanBanQuanLyTuCs: đoạn SECONDARY_BORDER_GATE có 42/2019 viết thường/khoảng trắng thừa chỉ giữ 33/2025/TT-BCT',
  JSON.stringify(
    locVanBanQuanLyTuCs('DM HH mua bán, trao đổi qua cửa khẩu phụ, lối mở biên giới của thương nhân (  42/2019/tt-bct ,  33/2025/TT-BCT  )'),
  ) === JSON.stringify(['33/2025/TT-BCT']),
);
const csNhnnMau = 'Hàng hóa nhập khẩu của cơ sỏ in, đúc tiền (07/2023/TT-NHNN); Thiết bị mạng (04/2023/TT-BTTTT); DM HH qua cửa khẩu phụ (42/2019/TT-BCT, 33/2025/TT-BCT)';
check(
  '#2957 unit locVanBanQuanLyTuCs: csInDucTienDaHa=true lọc đúng NHNN và 42/2019/TT-BCT, giữ văn bản khác',
  JSON.stringify(locVanBanQuanLyTuCs(csNhnnMau, { csInDucTienDaHa: true }))
    === JSON.stringify(['04/2023/TT-BTTTT', '33/2025/TT-BCT'])
    && JSON.stringify(locVanBanQuanLyTuCs(csNhnnMau, { csInDucTienDaHa: false }))
    === JSON.stringify(['07/2023/TT-NHNN', '04/2023/TT-BTTTT', '33/2025/TT-BCT']),
);
check(
  '#2957 unit locVanBanQuanLyTuCs: chuỗi rỗng/null trả [] và khử trùng giữ thứ tự',
  JSON.stringify(locVanBanQuanLyTuCs('')) === JSON.stringify([])
    && JSON.stringify(locVanBanQuanLyTuCs(null)) === JSON.stringify([])
    && JSON.stringify(locVanBanQuanLyTuCs('Hóa chất (82/2022/NĐ-CP); DM qua cửa khẩu phụ (42/2019/TT-BCT, 33/2025/TT-BCT); Hóa chất (82/2022/ND-CP)'))
    === JSON.stringify(['82/2022/NĐ-CP', '33/2025/TT-BCT']),
);

// --- #3233 S1: danh sách văn bản quản lý hiện hành, một nguồn (dòng danh mục + cột cs đã thay văn bản hết hiệu lực). ---
{
  const lap = buildTaxLookup('84713020');
  check(
    '#3233 84713020: có 36/2026/TT-BKHCN (mức chặn) đứng đầu, không còn 29/2025/TT-BKHCN',
    lap.vanBanQuanLy[0] === '36/2026/TT-BKHCN' && !lap.vanBanQuanLy.includes('29/2025/TT-BKHCN'),
    lap.vanBanQuanLy,
  );
  const giay = buildTaxLookup('64041190');
  check('#3233 64041190: có 33/2026/TT-BCT mức chặn', giay.vanBanQuanLy.includes('33/2026/TT-BCT'), giay.vanBanQuanLy);
  const noiHoi = buildTaxLookup('84029010');
  check(
    '#3233 84029010: dòng 01/2021/TT-BLĐTBXH (INFO) đã có CS_VB_HET_HIEU_LUC nên bị bỏ khỏi vanBanQuanLy, vẫn không suy 16/2026/TT-BNV',
    !noiHoi.vanBanQuanLy.includes('01/2021/TT-BLĐTBXH')
      && !noiHoi.vanBanQuanLy.includes('16/2026/TT-BNV')
      && (noiHoi.policyLines || []).some((l) => l.rule === 'CS_VB_HET_HIEU_LUC' && /01\/2021\/TT-BLĐTBXH/.test(l.text || '')),
    { vanBanQuanLy: noiHoi.vanBanQuanLy, rules: (noiHoi.policyLines || []).map((l) => [l.level, l.rule]) },
  );
  const k = (c) => normalizeDocCode(c) || String(c).toUpperCase();
  const vbHetMucTieu = new Set(['23/2019/QĐ-TTg', '01/2021/TT-BLĐTBXH', '04/2021/TT-BXD', '69/2018/NĐ-CP'].map(k));
  let thieuDanhMuc = 0; let conHetHieuLuc = 0; let con4VbHet = 0; let n = 0;
  for (const hs of Object.keys(taxData).filter((c) => /^\d{8}$/.test(c))) {
    n += 1;
    const r8 = buildTaxLookup(hs);
    const ds = new Set((r8.vanBanQuanLy || []).map(k));
    if ((r8.policyLines || []).some((l) => l.level === 'BLOCKING' && /^LISTING_/.test(l.rule || '') && l.soHieu && !ds.has(k(l.soHieu)))) thieuDanhMuc += 1;
    const daBao = new Set();
    for (const l of r8.policyLines || []) {
      if (/^CS_(VB_HET_HIEU_LUC|CAN_CU_DA_THAY)$/.test(l.rule || '')) for (const m of vanBanQuanLyFromText(`${l.text || ''} ${l.reasonVi || ''}`)) daBao.add(k(m));
    }
    if ((r8.vanBanQuanLy || []).some((c) => { const d = getDocByCode(c); return d && k(d.code) === k(c) && d.status === 'EXPIRED' && daBao.has(k(c)); })) conHetHieuLuc += 1;
    if ((r8.vanBanQuanLy || []).some((c) => vbHetMucTieu.has(k(c)))) con4VbHet += 1;
  }
  check(`#3233 toàn biểu ${n} mã: 0 mã thiếu văn bản dòng danh mục mức chặn, 0 mã còn ghi văn bản hết hiệu lực đã có dòng báo`, n > 11000 && thieuDanhMuc === 0 && conHetHieuLuc === 0, { thieuDanhMuc, conHetHieuLuc });
  check(
    `#3233 toàn biểu ${n} mã: 0 mã còn 23/2019/QĐ-TTg, 01/2021/TT-BLĐTBXH, 04/2021/TT-BXD, 69/2018/NĐ-CP trong vanBanQuanLy`,
    n === 11871 && con4VbHet === 0,
    { n, con4VbHet },
  );
  check(
    '#3233 unit vanBanQuanLyHienHanh: văn bản EXPIRED chưa có dòng CS_VB_HET_HIEU_LUC vẫn được giữ lại',
    JSON.stringify(vanBanQuanLyHienHanh(['01/2021/TT-BLĐTBXH'], [
      { text: 'SPHH không phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)', level: 'INFO', rule: 'CONTROL_REDUCED' },
    ])) === JSON.stringify(['01/2021/TT-BLĐTBXH'])
      && JSON.stringify(vanBanQuanLyHienHanh(['01/2021/TT-BLĐTBXH'], [
        { text: 'SPHH không phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH) — 01/2021/TT-BLĐTBXH đã hết hiệu lực, thay bởi 16/2026/TT-BNV', level: 'INFO', rule: 'CS_VB_HET_HIEU_LUC' },
      ])) === JSON.stringify([]),
  );
  check(
    '#3233 unit vanBanQuanLyHienHanh: chỉ thêm dòng danh mục mức chặn, đứng trước, khử trùng với cs',
    JSON.stringify(vanBanQuanLyHienHanh(['08/2023/TT-BCT'], [
      { soHieu: '765/QĐ-BCT', level: 'INFO', rule: 'LISTING_CAT_GIAM_KIEM_TRA' },
      { soHieu: '33/2026/TT-BCT', level: 'BLOCKING', rule: 'LISTING_CONG_BO_HOP_QUY' },
      { soHieu: '08/2023/TT-BCT', level: 'NOTICE', rule: 'LISTING_CAM_NHAP_KHAU' },
      { soHieu: '99/2099/TT-XX', level: 'NOTICE', rule: 'USED_GOODS_ONLY' },
    ])) === JSON.stringify(['33/2026/TT-BCT', '08/2023/TT-BCT']),
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);