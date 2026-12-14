#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Khoá 49 mã đã sửa cột cs ngày 05/12/2026 (Cụm D2b) sau khi đối chiếu trực tiếp PDF Nguồn A
 * của Bộ Công Thương (pvtm.gov.vn, moit.gov.vn):
 *   - 2927/QĐ-BCT (04/11/2026, hiệu lực 19/11/2026, AR01.AD17): sửa đổi 143/QĐ-BCT-2025 (Nhóm Boxing 4,47%) — 2 mã 7312
 *   - 2027/QĐ-BCT (14/07/2025, hiệu lực 23/07/2025, ER01.AD07): chấm dứt, không gia hạn CBPG BOPP — 2 mã 3920
 *   - 693/QĐ-BCT (21/03/2023, AC01.SG04, Mục 2): 0% từ 22/03/2026 trở đi (HET_HIEU_LUC) — 4 mã 7213/7217/7229
 *   - 3765/QĐ-BCT (26/12/2025, Mục 1 chú thích 1) + 3011/QĐ-BCT (12/11/2024): loại trừ & chấm dứt CBPG thép không gỉ cán nguội — 9 mã 7219/7220
 *   - 1310/QĐ-BCT (02/06/2026, hiệu lực 16/06/2026, AC02.AD13-AS01): bổ sung chống lẩn tránh PVTM đường mía (KH, ID, LA, MY, MM) — 6 mã 1701/1702
 *   - 1959/QĐ-BCT (04/07/2025, hiệu lực 06/07/2025, AD20) + 3176/QĐ-BCT (27/10/2025): bổ sung thuế CBPG chính thức HRC (CN, ≤1.880mm) & làm rõ điều tra 3176 (>1.880–2.300mm) — 26 mã HRC
 * Chỉ đổi cột cs; KHÔNG cột thuế suất nào đổi; không sửa lastCheckedAt của mục còn nợ phụ lục.
 */
import fs from 'fs';
import crypto from 'crypto';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { taxData } = require('../lib/data');
const { getDocByCode, listDocs } = require('../lib/legal-docs');
const { buildTaxLookup } = require('../lib/tax-lookup');
const { lookup: lookupVanBan, libraryConflicts } = require('../lib/plhq-registry');
const { loadIndex } = require('../lib/tariff-versions');

let pass = 0;
let fail = 0;
const check = (n, c, d) => {
  if (c) {
    pass += 1;
    console.log(`PASS ${n}`);
  } else {
    fail += 1;
    console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d));
  }
};

const RE_PVTM = /cbpg|chống bán phá giá|tự vệ|lẩn tránh/i;

const BOPP_2 = ['39202010', '39202091'];
const DAY_THEP_4 = ['72139190', '72171010', '72171029', '72299099'];
const INOX_9 = ['72193200', '72193300', '72193400', '72193500', '72199000', '72202010', '72202090', '72209010', '72209090'];
const CAP_THEP_2 = ['73121091', '73121099'];
const DUONG_6 = ['17011300', '17011400', '17019100', '17019910', '17019990', '17029091'];
const HRC_26 = [
  '72082500', '72082600', '72082719', '72082799', '72083600', '72083700', '72083800', '72083920',
  '72083940', '72083990', '72085200', '72085300', '72085490', '72089090', '72111415', '72111416',
  '72111419', '72111913', '72111919', '72119012', '72119019', '72253090', '72254090', '72259990',
  '72269110', '72269190',
];

// 1. Biện pháp đã chấm dứt / loại trừ (15 mã): không còn dòng PVTM trong cs và /api/tax
for (const [nhom, ds] of [
  ['BOPP 2027/QĐ-BCT', BOPP_2],
  ['thép cuộn/dây 693/QĐ-BCT', DAY_THEP_4],
  ['inox 3765/3011/QĐ-BCT', INOX_9],
]) {
  for (const ma of ds) {
    const cs = String(taxData[ma]?.cs || '');
    check(`${ma}: cs hết PVTM (${nhom})`, taxData[ma] && !RE_PVTM.test(cs), cs);
    const lk = buildTaxLookup(ma, { origin: 'CN' });
    const dong = (lk.policyLines || []).filter((l) => l.rule === 'TRADE_REMEDY_OR_QUOTA');
    check(`${ma}: /api/tax không còn TRADE_REMEDY_OR_QUOTA`, dong.length === 0, dong);
    check(
      `${ma}: warnings không còn nhắc CBPG/tự vệ/lẩn tránh`,
      !RE_PVTM.test(JSON.stringify([lk.warnings?.summary, lk.warnings?.rawText, lk.warnings?.legalDocs])),
      lk.warnings?.summary,
    );
  }
}

// 2. Cáp thép dự ứng lực (2 mã): giữ 143/QĐ-BCT-2025 và bổ sung 2927/QĐ-BCT
for (const ma of CAP_THEP_2) {
  const cs = String(taxData[ma]?.cs || '');
  check(`${ma}: cs dẫn đủ 143/QĐ-BCT-2025 + 2927/QĐ-BCT`, cs.includes('143/QĐ-BCT-2025') && cs.includes('2927/QĐ-BCT'), cs);
  const lk = buildTaxLookup(ma, { origin: 'CN' });
  const dong = (lk.policyLines || []).find((l) => l.rule === 'TRADE_REMEDY_OR_QUOTA');
  check(`${ma}: /api/tax giữ dòng CBPG NOTICE dẫn 2927/QĐ-BCT`, dong?.level === 'NOTICE' && dong.text.includes('2927/QĐ-BCT'), dong);
}

// 3. Đường mía (6 mã): giữ 1309/QĐ-BCT và bổ sung 1310/QĐ-BCT (KH, ID, LA, MY, MM)
for (const ma of DUONG_6) {
  const cs = String(taxData[ma]?.cs || '');
  check(`${ma}: cs dẫn đủ 1309/QĐ-BCT + 1310/QĐ-BCT`, cs.includes('(1309/QĐ-BCT)') && cs.includes('(1310/QĐ-BCT)'), cs);
  const lk = buildTaxLookup(ma, { origin: 'ID' });
  const lines = (lk.policyLines || []).filter((l) => l.rule === 'TRADE_REMEDY_OR_QUOTA');
  check(`${ma}: /api/tax có cả dòng 1309 + 1310 mức NOTICE`, lines.some((l) => l.text.includes('1309/QĐ-BCT')) && lines.some((l) => l.text.includes('1310/QĐ-BCT')), lines);
}

// 4. Thép cán nóng HRC (26 mã + 72085100): đủ 27 mã có 1959/QĐ-BCT-2025; 26 mã nêu rõ 3176/QĐ-BCT là điều tra >1.880–2.300mm
for (const ma of HRC_26) {
  const cs = String(taxData[ma]?.cs || '');
  check(`${ma}: cs có 1959/QĐ-BCT-2025 + Điều tra 3176/QĐ-BCT-2025`, cs.includes('(1959/QĐ-BCT-2025)') && /Điều tra chống lẩn tránh.*3176\/QĐ-BCT-2025/.test(cs), cs);
  const lk = buildTaxLookup(ma, { origin: 'CN' });
  const lines = (lk.policyLines || []).filter((l) => l.rule === 'TRADE_REMEDY_OR_QUOTA');
  check(`${ma}: /api/tax hiện dòng CBPG 1959/QĐ-BCT-2025`, lines.some((l) => l.level === 'NOTICE' && l.text.includes('1959/QĐ-BCT-2025')), lines);
}
check('72085100: vẫn giữ 1959/QĐ-BCT-2025', String(taxData['72085100']?.cs || '').includes('(1959/QĐ-BCT-2025)'), taxData['72085100']?.cs);

// 5. Quét toàn biểu thuế: không còn sót 2027/693; 3765 đúng 20 mã; 1959 đúng 27 mã
const con2027or693 = Object.values(taxData).filter((r) => /(2027|693)\/QĐ-BCT/.test(String(r.cs || ''))).map((r) => r.hs);
check('toàn biểu: 0 mã còn dẫn 2027/QĐ-BCT hoặc 693/QĐ-BCT', con2027or693.length === 0, con2027or693);
const ma3765 = Object.values(taxData).filter((r) => /3765\/QĐ-BCT/.test(String(r.cs || ''))).map((r) => r.hs);
check('toàn biểu: đúng 20 mã dẫn 3765/QĐ-BCT (không còn 9 mã inox 7219/7220)', ma3765.length === 20 && !ma3765.some((h) => /^72(19|20)/.test(h)), ma3765.length);
const ma1959 = Object.values(taxData).filter((r) => /1959\/QĐ-BCT/.test(String(r.cs || ''))).map((r) => r.hs);
check('toàn biểu: đủ 27 mã dẫn 1959/QĐ-BCT', ma1959.length === 27, ma1959.length);

// 6. Thư viện văn bản & sổ oz-wiki-plhq
check('sổ: 693 HET_HIEU_LUC; 143, 2027, 3765, 3011, 1310, 1959, 3176 CON_HIEU_LUC',
  lookupVanBan('693/QD-BCT')?.tinhTrang === 'HET_HIEU_LUC'
  && ['143/QD-BCT', '2027/QD-BCT', '3765/QD-BCT', '3011/QD-BCT', '1310/QD-BCT', '1959/QD-BCT', '3176/QD-BCT']
    .every((c) => lookupVanBan(c)?.tinhTrang === 'CON_HIEU_LUC'));
const l143 = getDocByCode('143/QĐ-BCT-2025');
check('legal-docs: 143/QD-BCT-2025 AMENDED, ghi rõ sửa bởi 2927/QĐ-BCT', l143?.status === 'AMENDED' && /2927\/QĐ-BCT/.test(l143.note), l143?.status);
const l2927 = getDocByCode('2927/QĐ-BCT');
check('legal-docs: có 2927/QĐ-BCT ACTIVE, chương 73, verified, url pvtm.gov.vn',
  l2927?.status === 'ACTIVE' && l2927.verified === true && l2927.issuedDate === '2026-11-04' && l2927.effectiveDate === '2026-11-19' && /^https:\/\/pvtm\.gov\.vn\//.test(l2927.url), l2927);
const l1310 = getDocByCode('1310/QĐ-BCT');
check('legal-docs: có 1310/QĐ-BCT ACTIVE, chương 17, verified, 6 mã',
  l1310?.status === 'ACTIVE' && l1310.verified === true && l1310.citedInHsCount === 6 && l1310.effectiveDate === '2026-06-16', l1310);
check('thư viện riêng không lệch tình trạng với sổ cộng đồng', libraryConflicts(listDocs()).length === 0, libraryConflicts(listDocs()).map((x) => x.code));

// 7. Phiên bản biểu thuế v5-2026-12-05-pvtm: còn trong sổ phiên bản, khớp checksum; v4 -> v5 chỉ đổi cột cs của đúng 49 mã (+ 26140010 từ #1987)
// (Từ v6-2026-12-14-sua-co-so, v5 không còn là bản current — phép kiểm "current trùng tax.json" chuyển sang scripts/test-3084-chinh-sach-mo-ta-hep-va-het-hieu-luc.mjs.)
const idx = loadIndex();
const cur = idx.versions.find((v) => v.id === 'v5-2026-12-05-pvtm');
check('versions: còn v5-2026-12-05-pvtm, 11.871 dòng', cur?.id === 'v5-2026-12-05-pvtm' && cur?.rowCount === 11871, cur);
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const fV5 = `data/versions/${cur?.file}`;
const fV4 = 'data/versions/tax-2026-11-21-pvtm.json';
if (cur && fs.existsSync(fV5) && fs.existsSync(fV4)) {
  check('snapshot v5 khớp checksum', cur.checksum === `sha256:${sha(fV5)}`);
  const a = JSON.parse(fs.readFileSync(fV4, 'utf8'));
  const b = JSON.parse(fs.readFileSync(fV5, 'utf8'));
  const doiCs = [];
  const doiKhac = [];
  for (const hs of Object.keys(a)) {
    for (const f of new Set([...Object.keys(a[hs]), ...Object.keys(b[hs] || {})])) {
      if (a[hs][f] !== b[hs]?.[f]) (f === 'cs' ? doiCs : doiKhac).push(`${hs}.${f}`);
    }
  }
  const expected49 = [...BOPP_2, ...DAY_THEP_4, ...INOX_9, ...CAP_THEP_2, ...DUONG_6, ...HRC_26, '26140010'].sort();
  check('v4 → v5: đúng 49 mã D2b (+ 26140010 #1987) đổi cột cs',
    doiCs.length === 50 && JSON.stringify(doiCs.map((x) => x.slice(0, 8)).sort()) === JSON.stringify(expected49), doiCs.length);
  check('v4 → v5: KHÔNG trường thuế suất hay trường nào khác đổi', doiKhac.length === 0 && Object.keys(a).length === Object.keys(b).length, doiKhac.slice(0, 5));
} else {
  check('snapshot v4 + v5 tồn tại trong data/versions/', false, [fV4, fV5]);
}

// 8. data-freshness.json giữ ghi chú nợ phụ lục 31/2026/QĐ-TTg & 49/2026/TT-BXD và không lùi ngày đối chiếu
const fresh = JSON.parse(fs.readFileSync('data/data-freshness.json', 'utf8'));
check('data-freshness: tariff/legalDocs/ktcnLists >= mốc 11/2026 và giữ ghi chú 2927/QĐ-BCT + 31/2026/QĐ-TTg',
  (fresh.sources.tariff?.lastCheckedAt || '') >= '2026-11-12'
  && (fresh.sources.legalDocs?.lastCheckedAt || '') >= '2026-11-12'
  && (fresh.sources.ktcnLists?.lastCheckedAt || '') >= '2026-11-11'
  && /2927\/QĐ-BCT/.test(fresh.sources.tariff?.ghiChuSoat || '')
  && /31\/2026\/QĐ-TTg/.test(fresh.sources.tariff?.ghiChuSoat || ''), fresh.sources.tariff?.lastCheckedAt);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
