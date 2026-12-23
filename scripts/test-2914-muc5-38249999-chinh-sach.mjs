#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2914 Mục 5 — 38249999 (và toàn biểu):
 *   1. Khử văn bản hết hiệu lực trong ghi chú làm giàu cũ (82/2022/NĐ-CP, 113/2017/NĐ-CP) khi cột cs hiện hành đã bỏ.
 *   2. Bổ sung biBaiBoBoi (41/2026/TT-BXD cho 10/2024/TT-BXD) trên policyLines, legalCitations và thêm policyByHsHienHanh.
 *   3. Khi HS_CHINH_SACH_MO_TA_HEP TẮT (mặc định): giữ nguyên policyLevel của 38249999 như origin/main.
 *   4. Khi HS_CHINH_SACH_MO_TA_HEP=on: trên mã residual "Loại khác", danh mục chỉ nêu 1..3 ví dụ hẹp (15/2024, 19/2024, 09/2024, 33/2026)
 *      hạ BLOCKING -> NOTICE kèm canDoiChieuTenHang=true cho hàng thường (bột ferrite từ tính), đồng thời giữ BLOCKING cho 4/4 ca đúng diện.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = process.env.HS_API_TOKEN || 'test-2914-token';

const { taxData } = require('../lib/data.js');
const { mapTaxRecord, mapTaxLookup } = require('../lib/tax-mapper.js');
const taxHandler = require('../api/tax.js');

let passed = 0;
let failed = 0;
function kiem(ten, dieuKien, chiTiet) {
  if (dieuKien) {
    passed += 1;
    console.log(`PASS ${ten}`);
  } else {
    failed += 1;
    console.log(`FAIL ${ten}`, chiTiet === undefined ? '' : JSON.stringify(chiTiet).slice(0, 400));
  }
}

async function goiApiTax(query) {
  let code = 200;
  let body = null;
  await taxHandler(
    { method: 'GET', url: '/api/tax', query, headers: { authorization: `Bearer ${process.env.HS_API_TOKEN}` } },
    {
      setHeader() {},
      getHeader() {},
      status(c) { code = c; return this; },
      json(p) { body = p; return this; },
      end(p) { if (p) body = p; return this; },
    },
  );
  return { code, body };
}

const prevHep = process.env.HS_CHINH_SACH_MO_TA_HEP;
try {
  // ── Phần 1: Khi tắt HS_CHINH_SACH_MO_TA_HEP=off -> sạch trích dẫn hết hiệu lực nhưng giữ policyLevel cũ ──
  process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
  const rOff = await goiApiTax({ hs: '38249999' });
  const dOff = rOff.body || {};

  kiem('Mục 5.1 (38249999): GET /api/tax trả 200, giữ tương thích policyLevel=BLOCKING khi cờ TẮT',
    rOff.code === 200 && dOff.found === true && dOff.policyLevel === 'BLOCKING',
    { code: rOff.code, policyLevel: dOff.policyLevel });

  kiem('Mục 5.1 (38249999): warnings.summary không còn in 82/2022/NĐ-CP hay 113/2017/NĐ-CP làm nghĩa vụ hiện hành (bỏ rawText/rawSummaryBeforeGate/rawTextBeforeGate)',
    !('rawText' in (dOff.warnings || {}))
    && !('rawSummaryBeforeGate' in (dOff.warnings || {}))
    && !('rawTextBeforeGate' in (dOff.warnings || {}))
    && !/hóa chất hạn chế sxkd,\s*phải khai báo hóa chất/i.test(dOff.warnings?.summary || '')
    && /26\/2026\/N[ĐD]-CP/i.test(dOff.warnings?.summary || '')
    && Array.isArray(dOff.warnings?.staleEnrichmentDocs)
    && dOff.warnings.staleEnrichmentDocs.some((x) => x.code === '82/2022/NĐ-CP')
    && dOff.warnings.staleEnrichmentDocs.some((x) => x.code === '113/2017/NĐ-CP'),
    dOff.warnings);

  kiem('Mục 5.1 (38249999): bỏ nhãn Hạn chế SXKD oan từ 82/2022/NĐ-CP khỏi licenseTypes',
    Array.isArray(dOff.warnings?.licenseTypes) && !dOff.warnings.licenseTypes.includes('Hạn chế SXKD'),
    dOff.warnings?.licenseTypes);

  const dong102024 = (dOff.policyLines || []).find((l) => l.rule === 'CS_VB_HET_HIEU_LUC');
  const cite102024 = (dOff.warnings?.legalCitations || []).find((c) => c.code === '10/2024/TT-BXD');
  kiem('Mục 5.2 (38249999): policyLines & legalCitations ghi rõ 10/2024/TT-BXD bị thay bởi 41/2026/TT-BXD',
    Boolean(dong102024 && /41\/2026\/TT-BXD/.test(dong102024.text))
    && Boolean(cite102024 && Array.isArray(cite102024.replacedBy) && cite102024.replacedBy.includes('41/2026/TT-BXD'))
    && /41\/2026\/TT-BXD/.test(dOff.policyByHsHienHanh || '')
    && dOff.policyByHs === taxData['38249999']?.cs,
    { dong102024, cite102024, policyByHsHienHanh: dOff.policyByHsHienHanh });

  // Quét toàn biểu 11.871 mã: 80 mã dẫn 10/2024/TT-BXD và toàn bộ mã hasPolicy còn stale enriched
  let tong10Bxd = 0;
  let thieu41Bxd = 0;
  let tongStaleHasPolicy = 0;
  let conStaleRaw = 0;
  for (const rec of Object.values(taxData)) {
    const cs = String(rec.cs || '');
    const need10 = /10\/2024\/TT-BXD/i.test(cs);
    const mapped = mapTaxRecord(rec);
    if (need10) {
      tong10Bxd += 1;
      const lineHet = (mapped.policyLines || []).find((l) => l.rule === 'CS_VB_HET_HIEU_LUC' && /10\/2024\/TT-BXD/.test(l.text));
      if (!lineHet || !/41\/2026\/TT-BXD/.test(lineHet.text)) thieu41Bxd += 1;
    }
    if (cs && Array.isArray(mapped.warnings?.staleEnrichmentDocs) && mapped.warnings.staleEnrichmentDocs.length > 0) {
      tongStaleHasPolicy += 1;
      const staleCodes = mapped.warnings.staleEnrichmentDocs.map((d) => d.code);
      if (staleCodes.some((c) => String(mapped.warnings.rawText || '').includes(c))) conStaleRaw += 1;
    }
  }
  kiem('Mục 5.2 (toàn biểu 80 mã 10/2024/TT-BXD): 100 phần trăm mã nêu đủ thay bởi 41/2026/TT-BXD',
    tong10Bxd === 80 && thieu41Bxd === 0,
    { tong10Bxd, thieu41Bxd });
  kiem('Mục 5.1 (toàn biểu hasPolicy còn ghi chú làm giàu cũ hết hiệu lực): 0 mã còn giữ mã hết hiệu lực trong warnings.rawText',
    tongStaleHasPolicy >= 300 && conStaleRaw === 0,
    { tongStaleHasPolicy, conStaleRaw });

  // Khẳng định bảo vệ 3 ca thực tế từ kiểm toán độc lập (44111200, 28020000, 27071000)
  const r4411 = mapTaxRecord(taxData['44111200']);
  kiem('Mục 5.1b (44111200 ván sợi gỗ): warnings.summary không gắn nhầm câu hóa chất/CAS và nêu đúng 121/QĐ-BCT',
    Boolean(r4411?.warnings?.staleEnrichmentDocs?.some((d) => d.code === '2491/QĐ-BCT-2025'))
    && !/hóa chất|mã CAS/i.test(r4411?.warnings?.summary || '')
    && /121\/QĐ-BCT/.test(r4411?.warnings?.summary || '')
    && /41\/2026\/TT-BXD/.test(r4411?.warnings?.summary || ''),
    r4411?.warnings?.summary);

  const r2802 = mapTaxRecord(taxData['28020000']);
  const count113In2802 = ((r2802?.warnings?.summary || '').match(/113\/2017\/NĐ-CP/g) || []).length;
  kiem('Mục 5.1b (28020000): khử trùng 113/2017/NĐ-CP (không lặp) và giữ nguyên nghĩa vụ còn hiệu lực 09/2024/TT-BYT-DM7',
    r2802?.warnings?.staleEnrichmentDocs?.length === 1
    && count113In2802 === 1
    && /09\/2024\/TT-BYT-DM7/.test(r2802?.warnings?.summary || ''),
    r2802?.warnings);

  const r2707 = mapTaxRecord(taxData['27071000']);
  kiem('Mục 5.1b (27071000): giữ nguyên nghĩa vụ còn hiệu lực 2711/QĐ-BKHCN 2022 trong warnings.summary',
    /2711\/QĐ-BKHCN\s*2022/.test(r2707?.warnings?.summary || '')
    && /26\/2026\/N[ĐD]-CP/.test(r2707?.warnings?.summary || ''),
    r2707?.warnings?.summary);

  // ── Phần 2: Khi bật HS_CHINH_SACH_MO_TA_HEP=on ────────────────────────────────────
  process.env.HS_CHINH_SACH_MO_TA_HEP = 'on';
  for (const maAnToan of ['84241090', '63079069', '90200090', '85176259', '25232990', '28070090']) {
    const kqAt = mapTaxLookup(maAnToan);
    kiem(`Mục 5.3 bảo vệ (${maAnToan}): vẫn giữ BLOCKING khi bật HS_CHINH_SACH_MO_TA_HEP`,
      kqAt.policyLevel === 'BLOCKING',
      { hs: maAnToan, policyLevel: kqAt.policyLevel });
  }
  const onKhongTen = mapTaxLookup('38249999');
  const onFerrite = mapTaxLookup('38249999', { productNameVi: 'bột ferrite từ tính có chất gắn kết cao su' });
  for (const [nhan, kq] of [['không truyền tên hàng', onKhongTen], ['bột ferrite từ tính', onFerrite]]) {
    const blockingCon = (kq.policyLines || []).filter((l) => l.level === 'BLOCKING');
    const cacDongHa = (kq.policyLines || []).filter((l) => l.canDoiChieuTenHang === true);
    kiem(`Mục 5.3 (HS_CHINH_SACH_MO_TA_HEP=on, ${nhan}): hạ 38249999 từ BLOCKING xuống NOTICE + canDoiChieuTenHang`,
      kq.policyLevel === 'NOTICE'
      && kq.hasActionablePolicy === false
      && blockingCon.length === 0
      && cacDongHa.length >= 4
      && cacDongHa.every((l) => l.level === 'NOTICE' && Boolean(l.dieuKienMoTa)),
      { policyLevel: kq.policyLevel, blockingCon, cacDongHaLen: cacDongHa.length });
  }

  // Ca ngược an toàn: đúng mặt hàng trong danh mục ví dụ PHẢI giữ BLOCKING
  const caDungDien = [
    ['ATTP 15/2024 (phụ gia thực phẩm INS 472a)', 'phụ gia thực phẩm INS 472a este glycerol', 'LISTING_KIEM_TRA_ATTP'],
    ['TBYT 19/2024 (bột lọc thận natri bicarbonate)', 'bột lọc thận natri bicarbonate thẩm phân máu', 'LISTING_DANG_KY_LUU_HANH'],
    ['Hợp quy 33/2026 (Poly Aluminium Chloride PAC)', 'hóa chất keo tụ nước Poly Aluminium Chloride (PAC)', 'LISTING_CONG_BO_HOP_QUY'],
    ['Dược 09/2024 (nguyên liệu làm thuốc Hydrotalcite)', 'nguyên liệu làm thuốc Hydrotalcite dùng trong ngành dược', 'CONTROL'],
  ];
  for (const [nhan, tenHang, ruleCanGiu] of caDungDien) {
    const kq = mapTaxLookup('38249999', { productNameVi: tenHang });
    const lineDung = (kq.policyLines || []).find((l) => l.rule === ruleCanGiu && l.level === 'BLOCKING');
    kiem(`Mục 5.3 an toàn (${nhan}): vẫn giữ BLOCKING cho đúng mặt hàng ví dụ`,
      kq.policyLevel === 'BLOCKING' && kq.hasActionablePolicy === true && Boolean(lineDung),
      { policyLevel: kq.policyLevel, ruleCanGiu, lines: (kq.policyLines || []).map((l) => [l.rule, l.level]) });
  }
} finally {
  if (prevHep === undefined) delete process.env.HS_CHINH_SACH_MO_TA_HEP;
  else process.env.HS_CHINH_SACH_MO_TA_HEP = prevHep;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
