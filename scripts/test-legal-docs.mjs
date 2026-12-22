#!/usr/bin/env node
import './test-isolate-data.mjs';
// Test index văn bản pháp luật (data/legal-docs.json) + lib/legal-docs.js
// + cấu trúc data quality report.
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const {
  getDocByCode, findDocsByCode, listDocs, enrichLegalCitations,
  aliasKeys, parseDocCode, extractDocCodesFromText, vanBanQuanLyFromText,
} = require('./lib/legal-docs.js');
const { khoa, trichSoHieu } = require('./lib/plhq-registry.js');

let passed = 0;
let failed = 0;

function assert(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log('PASS', name);
  } else {
    failed += 1;
    console.error('FAIL', name, detail);
  }
}

// ── legal-docs.json index ────────────────────────────────────────────────────

const idx = JSON.parse(readFileSync(join(root, 'data', 'legal-docs.json'), 'utf8'));
const docs = Object.values(idx.documents || {});

assert('index có ≥ 80 văn bản (từ enriched, không còn 32 stub)', docs.length >= 80, `total=${docs.length}`);
assert('mọi doc có code + type + issuer + url + status',
  docs.every((d) => d.code && d.type && d.issuer && d.url && d.status));
assert('mọi doc có citedInHsCount ≥ 1 + scopeHsChapters không rỗng',
  docs.every((d) => d.citedInHsCount >= 1 && Array.isArray(d.scopeHsChapters) && d.scopeHsChapters.length > 0));
assert('key document đã normalize (không còn Đ)',
  Object.keys(idx.documents).every((k) => !k.includes('Đ')));
assert('doc trích dẫn nhiều nhất ≥ 1000 mã (42/2019/TT-BCT)',
  docs.some((d) => d.citedInHsCount >= 1000));
assert('severityMax là enum hợp lệ',
  docs.every((d) => ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(d.severityMax)));

// ── lib/legal-docs.js trên index mới ────────────────────────────────────────

const lookup = getDocByCode('211/2025/NĐ-CP');
assert('getDocByCode normalize NĐ → ND', lookup && lookup.code === '211/2025/ND-CP',
  JSON.stringify(lookup));
assert('listDocs filter chapter 85 non-empty', listDocs({ chapter: '85' }).length > 0);
assert('listDocs filter issuer BYT non-empty', listDocs({ issuer: 'BYT' }).length > 0);

const cites = enrichLegalCitations('Theo 08/2023/TT-BCT hàng cần giấy phép NK');
assert('enrichLegalCitations resolve doc từ text',
  cites.length === 1 && cites[0].code === '08/2023/TT-BCT' && cites[0].type === 'Thông tư',
  JSON.stringify(cites));

assert('aliasKeys gồm dạng không năm',
  aliasKeys('2310/QD-BCT-2025').includes('2310/QD-BCT'));
assert('aliasKeys gồm dạng NNN/YYYY/TYPE',
  aliasKeys('2310/QD-BCT-2025').includes('2310/2025/QD-BCT'));
assert('getDocByCode tra được alias không năm (2310/QĐ-BCT)',
  Boolean(getDocByCode('2310/QĐ-BCT')),
  JSON.stringify(getDocByCode('2310/QĐ-BCT') && { code: getDocByCode('2310/QĐ-BCT').code, titleVi: getDocByCode('2310/QĐ-BCT').titleVi }));
assert('getDocByCode tra được 16/2024/TT-BYT',
  Boolean(getDocByCode('16/2024/TT-BYT')));
assert('getDocByCode tra được 3765/QĐ-BCT (alias không năm)',
  Boolean(getDocByCode('3765/QĐ-BCT')) && !String(getDocByCode('3765/QĐ-BCT').titleVi || '').includes('cần bổ sung'));
assert('getDocByCode tra được 37/2013/TT-BCT',
  Boolean(getDocByCode('37/2013/TT-BCT')) && /thuốc lá/i.test(getDocByCode('37/2013/TT-BCT').titleVi || ''));
assert('getDocByCode tra được 6266/QĐ-BCA',
  Boolean(getDocByCode('6266/QĐ-BCA')) && /mất an toàn/i.test(getDocByCode('6266/QĐ-BCA').titleVi || ''));
assert('getDocByCode tra được 45/2023/TT-BCT và 45/2023/TT-BCT-PL2 đã verify, gỡ 45/2024/TT-BCT (#1987)',
  Boolean(getDocByCode('45/2023/TT-BCT')?.verified)
  && Boolean(getDocByCode('45/2023/TT-BCT-PL2')?.verified)
  && getDocByCode('45/2023/TT-BCT-PL2')?.issuedDate === '2023-12-29'
  && getDocByCode('45/2023/TT-BCT-PL2')?.effectiveDate === '2024-02-15'
  && !idx.documents['45/2024/TT-BCT']
  && !idx.documents['45/2024/TT-BCT-PL2']);

// ── Chặn khớp bí danh lệch năm (#3233 / I9) ───────────────────────────────────

assert('getDocByCode/findDocsByCode chặn lệch năm 33/2026/TT-BCT (không trả 33/2025/TT-BCT)',
  getDocByCode('33/2026/TT-BCT') === null
  && findDocsByCode('33/2026/TT-BCT').length === 0
  && getDocByCode('33/2025/TT-BCT')?.code === '33/2025/TT-BCT',
  JSON.stringify({ q2026: findDocsByCode('33/2026/TT-BCT').map((d) => d.code), q2025: getDocByCode('33/2025/TT-BCT')?.code }));

assert('getDocByCode truy vấn không năm (1182/QĐ-BCT) vẫn hoạt động',
  getDocByCode('1182/QĐ-BCT')?.code === '1182/QD-BCT',
  JSON.stringify(getDocByCode('1182/QĐ-BCT')?.code));

assert('cùng số khác năm (11/2024 vs 11/2018 TT-BTTTT) và khớp chính xác (10/2022/TT-BTTTT) được ưu tiên đúng',
  getDocByCode('11/2024/TT-BTTTT')?.code === '11/2024/TT-BTTTT'
  && findDocsByCode('11/2024/TT-BTTTT').length === 1
  && getDocByCode('11/2018/TT-BTTTT')?.code === '11/2018/TT-BTTTT'
  && findDocsByCode('11/2018/TT-BTTTT').length === 1
  && getDocByCode('10/2022/TT-BTTTT')?.code === '10/2022/TT-BTTTT'
  && getDocByCode('10.2022/TT-BTTT')?.code === '10.2022/TT-BTTT',
  JSON.stringify({
    d11_2024: findDocsByCode('11/2024/TT-BTTTT').map((d) => d.code),
    d11_2018: findDocsByCode('11/2018/TT-BTTTT').map((d) => d.code),
    d10_4t: findDocsByCode('10/2022/TT-BTTTT').map((d) => d.code),
    d10_3t: findDocsByCode('10.2022/TT-BTTT').map((d) => d.code),
  }));

// ── Đối chiếu chéo 113 văn bản data/legal-docs.json với sổ Nguồn A data/plhq-registry.json (#105, #1475) ──

const plhqRaw = JSON.parse(readFileSync(join(root, 'data', 'plhq-registry.json'), 'utf8'));

// Quét toàn bộ mã có năm trong legal-docs.json + plhq-registry.json + tax.json (cs)
{
  const datedCodes = new Set();
  const addDated = (c) => {
    if (c && parseDocCode(c).year) datedCodes.add(c);
  };
  for (const [k, d] of Object.entries(idx.documents || {})) {
    addDated(k);
    addDated(d?.code);
    for (const a of d?.aliases || []) addDated(a);
  }
  const walkPlhq = (node) => {
    if (!node) return;
    if (typeof node === 'string') {
      for (const c of extractDocCodesFromText(node)) addDated(c);
      return;
    }
    if (Array.isArray(node)) { for (const x of node) walkPlhq(x); return; }
    if (typeof node === 'object') { for (const v of Object.values(node)) walkPlhq(v); }
  };
  walkPlhq(plhqRaw);
  const taxData = JSON.parse(readFileSync(join(root, 'data', 'tax.json'), 'utf8'));
  for (const row of Object.values(taxData)) {
    if (row?.cs) {
      for (const c of vanBanQuanLyFromText(row.cs)) addDated(c);
    }
  }
  const lechNam = [];
  for (const code of datedCodes) {
    const qYear = parseDocCode(code).year;
    for (const hit of findDocsByCode(code)) {
      const hYear = hit.year ? String(hit.year) : parseDocCode(hit.code).year;
      if (hYear && hYear !== qYear) lechNam.push({ query: code, qYear, got: hit.code, gotYear: hYear });
    }
  }
  assert('quét toàn sổ (legal-docs + plhq-registry + tax.json cs): 0 ca findDocsByCode/getDocByCode lệch năm',
    datedCodes.size >= 800 && lechNam.length === 0,
    JSON.stringify({ totalDated: datedCodes.size, lechNam: lechNam.slice(0, 10) }));
}
const plhqNguonA = new Map();
const plhqTatCa = new Map();
for (const d of plhqRaw.documents || []) {
  if (d.soHieu) {
    plhqTatCa.set(khoa(d.soHieu), d);
    if (d.bacNguon === 'A') plhqNguonA.set(khoa(d.soHieu), d);
  }
}
for (const d of plhqRaw.documents || []) {
  for (const s of d.soHieuKhac || []) {
    if (!plhqTatCa.has(khoa(s))) plhqTatCa.set(khoa(s), d);
    if (d.bacNguon === 'A' && !plhqNguonA.has(khoa(s))) plhqNguonA.set(khoa(s), d);
  }
}
const TRANG_THAI_KHONG_ACTIVE = new Set(['HET_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN', 'TAM_NGUNG_HIEU_LUC']);

function timBanGhiSo(key, doc, regMap) {
  const raw = doc?.code || key;
  const direct = regMap.get(khoa(raw));
  if (direct) return { regDoc: direct, matchMode: 'DIRECT_KHOA' };
  const first = trichSoHieu(raw)[0];
  if (first) {
    const parent = regMap.get(first.khoa);
    if (parent) return { regDoc: parent, matchMode: 'PARENT_DOC' };
  }
  return { regDoc: null, matchMode: null };
}

function timActiveLechNguonA(documentsMap, regNguonAMap, regTatCaMap = plhqTatCa) {
  let soKhopTrucTiepA = 0;
  let soKhopTrucTiepTatCa = 0;
  let soKhopHauToMe = 0;
  let soKhopNguonADaDoiChieu = 0;
  let soChoPdfBacA = 0;
  const lech = [];
  const thieuDauDoiChieu = [];
  const lechDauDoiChieu = [];
  const thieuNgayHieuLuc = [];
  for (const [key, doc] of Object.entries(documentsMap || {})) {
    const directA = regNguonAMap.get(khoa(doc.code || key));
    if (directA) soKhopTrucTiepA += 1;

    const { regDoc, matchMode } = timBanGhiSo(key, doc, regTatCaMap);
    if (matchMode === 'DIRECT_KHOA') soKhopTrucTiepTatCa += 1;
    else if (matchMode === 'PARENT_DOC') soKhopHauToMe += 1;

    const daDoiChieu = Boolean(regDoc && regDoc.bacNguon === 'A' && (regDoc.hieuLucDaDoiChieu === true || regDoc.xacMinh?.hieuLucDaDoiChieu === true));
    if (daDoiChieu) soKhopNguonADaDoiChieu += 1;
    else if (regDoc) soChoPdfBacA += 1;

    if (regDoc && regDoc.bacNguon === 'A' && doc.status === 'ACTIVE' && TRANG_THAI_KHONG_ACTIVE.has(regDoc.tinhTrang)) {
      lech.push({ key, legalStatus: doc.status, regSoHieu: regDoc.soHieu, regTinhTrang: regDoc.tinhTrang });
    }
    const vc = doc.validityCheck;
    if (!vc || !vc.checkedAt || !['NGUON_A_VERIFIED', 'PENDING_PRIMARY_PDF'].includes(vc.basis)) {
      thieuDauDoiChieu.push(key);
    } else if (regDoc) {
      const kyVongBasis = daDoiChieu ? 'NGUON_A_VERIFIED' : 'PENDING_PRIMARY_PDF';
      if (
        vc.basis !== kyVongBasis
        || vc.registryStatus !== regDoc.tinhTrang
        || vc.registrySoHieu !== regDoc.soHieu
        || vc.matchMode !== matchMode
      ) {
        lechDauDoiChieu.push({ key, vc, kyVongBasis, regSoHieu: regDoc.soHieu, regTinhTrang: regDoc.tinhTrang, matchMode });
      }
    }
    if (!doc.issuedDate || !doc.effectiveDate) {
      thieuNgayHieuLuc.push(key);
    }
  }
  return {
    soKhopNguonA: soKhopTrucTiepA,
    soKhopTrucTiepA,
    soKhopTrucTiepTatCa,
    soKhopHauToMe,
    soKhopNguonADaDoiChieu,
    soChoPdfBacA,
    soDoiChieuDu: soKhopNguonADaDoiChieu + soChoPdfBacA,
    lech,
    thieuDauDoiChieu,
    lechDauDoiChieu,
    thieuNgayHieuLuc,
  };
}

assert('legal-docs.json giữ đủ total=113, 113 mục tài liệu và validitySummary khớp 113/113 (#3123 A2)',
  idx.total === 113
  && docs.length === 113
  && idx.version === '2026-12-16'
  && idx.validityCheckedAt === '2026-12-16'
  && idx.validitySummary?.total === 113
  && idx.validitySummary?.reconciled === 113
  && idx.validitySummary?.nguonAVerified === 108
  && idx.validitySummary?.pendingPrimaryPdf === 5,
  JSON.stringify({ total: idx.total, docs: docs.length, version: idx.version, validitySummary: idx.validitySummary }));

const kqDoiChieu = timActiveLechNguonA(idx.documents, plhqNguonA, plhqTatCa);
assert('đối chiếu chéo đủ 113/113 văn bản với plhq-registry.json (64 trực tiếp gồm 63 Nguồn A và 1 Nguồn B 9981/QD-BCA + 49 hậu tố/mẹ: 108 Nguồn A đã đối chiếu + 5 chờ PDF bậc A), 0 lệch ACTIVE, 0 lệch validityCheck',
  kqDoiChieu.soKhopTrucTiepA === 63
  && kqDoiChieu.soKhopTrucTiepTatCa === 64
  && kqDoiChieu.soKhopHauToMe === 49
  && kqDoiChieu.soKhopTrucTiepTatCa + kqDoiChieu.soKhopHauToMe === 113
  && kqDoiChieu.soKhopNguonADaDoiChieu === 108
  && kqDoiChieu.soChoPdfBacA === 5
  && kqDoiChieu.soDoiChieuDu === 113
  && kqDoiChieu.lech.length === 0
  && kqDoiChieu.thieuDauDoiChieu.length === 0
  && kqDoiChieu.lechDauDoiChieu.length === 0
  && kqDoiChieu.thieuNgayHieuLuc.length === 0,
  JSON.stringify(kqDoiChieu));

const giaLapLech = {
  ...idx.documents,
  '01/2024/TT-BNNPTNT': { ...idx.documents['01/2024/TT-BNNPTNT'], status: 'ACTIVE' },
  '69/2018/ND-CP': { ...idx.documents['69/2018/ND-CP'], status: 'ACTIVE' },
  '1182/2021/QD-BCT': { ...idx.documents['1182/2021/QD-BCT'], status: 'ACTIVE' },
  '01/2024/FT-BNNPTNT': { ...idx.documents['01/2024/FT-BNNPTNT'], status: 'ACTIVE' },
  '1182/QD-BCT-PL1-2021': { ...idx.documents['1182/QD-BCT-PL1-2021'], status: 'ACTIVE', validityCheck: null },
  '6266/QD-BCA': {
    ...idx.documents['6266/QD-BCA'],
    validityCheck: { ...idx.documents['6266/QD-BCA'].validityCheck, basis: 'NGUON_A_VERIFIED' },
  },
};
const kqGiaLap = timActiveLechNguonA(giaLapLech, plhqNguonA, plhqTatCa);
assert('CA NGƯỢC đối chiếu chéo (khóa hậu tố phụ lục, thiếu validityCheck và khai khống NGUON_A_VERIFIED trên 6266/QD-BCA): bắt đủ 5 lỗi ACTIVE, 1 lỗi thiếu dấu và 1 lỗi lệch basis',
  kqGiaLap.lech.length === 5
  && kqGiaLap.lech.some((x) => x.key === '01/2024/TT-BNNPTNT' && x.regTinhTrang === 'HET_HIEU_LUC_MOT_PHAN')
  && kqGiaLap.lech.some((x) => x.key === '69/2018/ND-CP' && x.regTinhTrang === 'HET_HIEU_LUC')
  && kqGiaLap.lech.some((x) => x.key === '1182/2021/QD-BCT' && x.regSoHieu === '1182/QĐ-BCT' && x.regTinhTrang === 'HET_HIEU_LUC_MOT_PHAN')
  && kqGiaLap.lech.some((x) => x.key === '01/2024/FT-BNNPTNT' && x.regSoHieu === '01/2024/TT-BNNPTNT' && x.regTinhTrang === 'HET_HIEU_LUC_MOT_PHAN')
  && kqGiaLap.lech.some((x) => x.key === '1182/QD-BCT-PL1-2021' && x.regSoHieu === '1182/QĐ-BCT' && x.regTinhTrang === 'HET_HIEU_LUC_MOT_PHAN')
  && kqGiaLap.thieuDauDoiChieu.includes('1182/QD-BCT-PL1-2021')
  && kqGiaLap.lechDauDoiChieu.some((x) => x.key === '6266/QD-BCA' && x.kyVongBasis === 'PENDING_PRIMARY_PDF'),
  JSON.stringify({ lech: kqGiaLap.lech, thieuDau: kqGiaLap.thieuDauDoiChieu, lechDau: kqGiaLap.lechDauDoiChieu }));

const doc01 = idx.documents['01/2024/TT-BNNPTNT'];
assert('01/2024/TT-BNNPTNT và 3 khóa typo toàn văn bản mang status=AMENDED kèm note đối chiếu Nguồn A (TT 18/2024, TT 27/2026)',
  ['01/2024/TT-BNNPTNT', '01/2024/FT-BNNPTNT', '01/2024/TT-BBNPTNT', '01/I_2024/TT-BNNPTNT'].every((k) => {
    const d = idx.documents[k];
    return d?.status === 'AMENDED'
      && /oz-wiki-plhq/.test(d?.note || '')
      && /Nguồn A|NGUON_A/.test(d?.note || '')
      && /18\/2024\/TT-BNNPTNT/.test(d?.note || '')
      && /27\/2026\/TT-BNNMT/.test(d?.note || '')
      && /2026-07-01/.test(d?.note || '');
  }),
  JSON.stringify({ status: doc01?.status, note: doc01?.note }));

const doc1182 = idx.documents['1182/QD-BCT'];
assert('1182/QD-BCT, 1182/2021/QD-BCT, 1182/QD-BCT-PL1 và 1182/QD-BCT-PL1-2021 đều mang status=AMENDED đồng nhất 1182/QD-BCT-PL2-2021 kèm note Nguồn A',
  ['1182/QD-BCT', '1182/2021/QD-BCT', '1182/QD-BCT-PL1', '1182/QD-BCT-PL1-2021'].every((k) => {
    const d = idx.documents[k];
    return d?.status === 'AMENDED'
      && d?.status === idx.documents['1182/QD-BCT-PL2-2021']?.status
      && /oz-wiki-plhq/.test(d?.note || '')
      && /Nguồn A|NGUON_A/.test(d?.note || '')
      && /1725\/QĐ-BCT/.test(d?.note || '')
      && /28\/2026\/TT-BCT/.test(d?.note || '')
      && /2026-07-17/.test(d?.note || '');
  }),
  JSON.stringify({
    status: doc1182?.status,
    pl1: idx.documents['1182/QD-BCT-PL1']?.status,
    pl1_2021: idx.documents['1182/QD-BCT-PL1-2021']?.status,
  }));

assert('5 mục chờ PDF bậc A (6266, 9981 QĐ-BCA và 2284 QĐ-BKHCN) gắn trung thực basis=PENDING_PRIMARY_PDF kèm blockerCode (tuân thủ Q4)',
  ['6266/QD-BCA', '6266/QD-BCA 2023', '9981/QD-BCA', '9981/QD-BCA 2019', '2284/QD-BKHCN'].every((k) => {
    const vc = idx.documents[k]?.validityCheck;
    return vc?.basis === 'PENDING_PRIMARY_PDF' && Boolean(vc?.blockerCode);
  }),
  JSON.stringify(['6266/QD-BCA', '9981/QD-BCA', '2284/QD-BKHCN'].map((k) => [k, idx.documents[k]?.validityCheck])));

// ── data-quality-report.json ─────────────────────────────────────────────────

const reportPath = join(root, 'data', 'data-quality-report.json');
assert('data-quality-report.json tồn tại (npm run data:quality-report)', existsSync(reportPath));
if (existsSync(reportPath)) {
  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  assert('report có stats + findings', !!report.stats && !!report.findings);
  assert('stats.taxRows > 11000', report.stats.taxRows > 11000, `taxRows=${report.stats.taxRows}`);
  assert('enriched coverage 100%', report.stats.enrichedCoveragePct === 100,
    `coverage=${report.stats.enrichedCoveragePct}`);
  assert('không có category ERROR nào dính lỗi', report.stats.categoriesWithErrors === 0,
    `errors=${report.stats.categoriesWithErrors}`);
  const f = Object.values(report.findings);
  assert('mọi finding có severity + count + samples',
    f.every((x) => ['info', 'warn', 'error'].includes(x.severity) && typeof x.count === 'number' && Array.isArray(x.samples)));
}

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
