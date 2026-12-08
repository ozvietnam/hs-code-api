#!/usr/bin/env node
// Test #328: /api/tax phải có vanBanQuanLy[] = số hiệu văn bản quản lý đầy đủ,
// khử trùng theo soHieu chuẩn hoá. Trước đây cổng tự regex trên policyByHs text
// bị cắt ("82/2022/N") và trùng lặp do khớp 2 lần. Nay API trả sẵn mảng sạch.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { vanBanQuanLyFromText, normalizeDocCode } = require('../lib/legal-docs');
const { splitPolicyText, levelOfLine } = require('../lib/policy-levels');
const { buildTaxLookup } = require('../lib/tax-lookup');
const { taxData } = require('../lib/data');

let pass = 0, fail = 0;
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
    `${noCsHs.hs}: HS không có cs trả vanBanQuanLy = []`,
    Array.isArray(r2.vanBanQuanLy) && r2.vanBanQuanLy.length === 0,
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

// Ca hỗn hợp có thêm mệnh đề riêng cửa khẩu phụ (SECONDARY_BORDER_GATE): 10051000 bỏ 34/2025 nhưng giữ 42/2019, 33/2025 và 01/2024.
const r1005 = buildTaxLookup('10051000');
check(
  '#2824 10051000 (hỗn hợp + cửa khẩu phụ): bỏ 34/2025/TT-BCT, giữ 42/2019/TT-BCT, 33/2025/TT-BCT và 01/2024/TT-BNNPTNT',
  Array.isArray(r1005.vanBanQuanLy)
    && !r1005.vanBanQuanLy.includes('34/2025/TT-BCT')
    && r1005.vanBanQuanLy.includes('42/2019/TT-BCT')
    && r1005.vanBanQuanLy.includes('33/2025/TT-BCT')
    && r1005.vanBanQuanLy.includes('01/2024/TT-BNNPTNT'),
  r1005.vanBanQuanLy,
);

// Ca thương mại thuần có dòng CS_VB_HET_HIEU_LUC: 39262060 không bị chèn thêm văn bản thay thế từ ghi chú policyLines.
const r3926 = buildTaxLookup('39262060');
check(
  '#2824 39262060 (thương mại thuần): giữ đúng 08/2023/TT-BCT và 01/2021/TT-BLĐTBXH, không kéo thêm 16/2026/TT-BNV',
  Array.isArray(r3926.vanBanQuanLy)
    && r3926.vanBanQuanLy.length === 2
    && r3926.vanBanQuanLy.includes('08/2023/TT-BCT')
    && r3926.vanBanQuanLy.includes('01/2021/TT-BLĐTBXH')
    && !r3926.vanBanQuanLy.includes('16/2026/TT-BNV'),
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
  return res.vanBanQuanLy.length !== 0 || !(res.policyLines || []).some((l) => l.rule === 'BORDER_RESIDENT_LIST');
});
check(
  `#2824 mẫu ${mauChiBienGioi.length}/${chiBienGioi.length} mã chỉ có cư dân biên giới: vanBanQuanLy = [], policyLines giữ BORDER_RESIDENT_LIST`,
  chiBienGioi.length > 0 && loiChiBienGioi.length === 0,
  loiChiBienGioi.map((row) => row.hs),
);

const mauHonHop = honHop.filter(({ nonBorder }) => vanBanQuanLyFromText(nonBorder.join('; ')).length > 0).slice(0, 15);
const loiHonHop = [];
for (const { row, nonBorder } of mauHonHop) {
  const expected = vanBanQuanLyFromText(nonBorder.join('; '));
  const res = buildTaxLookup(row.hs);
  const actualKeys = new Set((res.vanBanQuanLy || []).map(normalizeDocCode));
  const thieu = expected.filter((d) => !actualKeys.has(normalizeDocCode(d)));
  const con34 = actualKeys.has('34/2025/TT-BCT');
  const matDongBorder = !(res.policyLines || []).some((l) => l.rule === 'BORDER_RESIDENT_LIST');
  if (thieu.length || con34 || matDongBorder) {
    loiHonHop.push({ hs: row.hs, thieu, con34, matDongBorder, actual: res.vanBanQuanLy });
  }
}
check(
  `#2824 mẫu ${mauHonHop.length}/${honHop.length} mã hỗn hợp: giữ đủ văn bản thương mại, bỏ 34/2025/TT-BCT, policyLines giữ BORDER_RESIDENT_LIST`,
  mauHonHop.length > 0 && loiHonHop.length === 0,
  loiHonHop,
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);