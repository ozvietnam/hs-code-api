// scripts/do-trung-api-tax.mjs — Bo do doi chieu 7 khoi /api/tax tren toan bo 11.871 ma HS (#3233).
// 0 LLM, 0 mang, 0 du lieu rieng tu. Do ca 3 mat phan hoi that:
//   1. Noi bo / khoa dich vu noi bo: traThueChoNguoiDoc(hs)
//   2. Khoa khach ban du:            boNoiBo(gonThue(traThueChoNguoiDoc(hs)))
//   3. Ban gon (?gon=1):             boNoiBo(gonThue(traThueChoNguoiDoc(hs, { gon: true })))
//
// Chay:
//   node scripts/do-trung-api-tax.mjs [--ngay=YYYY-MM-DD] [--so-sanh=YYYY-MM-DD] [--top=20] [--json]
//   node scripts/do-trung-api-tax.mjs --kiem
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PREV_CWD = process.cwd();
const daDoiCwd = !process.env.HS_DATA_DIR && resolve(PREV_CWD).toLowerCase() !== resolve(ROOT).toLowerCase();
if (daDoiCwd) process.chdir(ROOT);

const require = createRequire(import.meta.url);
const { traThueChoNguoiDoc } = require(join(ROOT, 'lib', 'tax-lookup.js'));
const { gonThue, boNoiBo } = require(join(ROOT, 'lib', 'dau-ra-khach.js'));
const { normalizeDocCode, vanBanQuanLyFromText } = require(join(ROOT, 'lib', 'legal-docs.js'));
const { trichSoHieu } = require(join(ROOT, 'lib', 'plhq-registry.js'));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KHOA_KHOP_THU_TUC = ['matchPatterns', 'matchedRaw', 'riskTiers', 'basisReviewedAt'];
const MA_KIEM_RIENG = ['118/2022', '129/2022', '26/2023', '174/2025', '37/2026'];
const MA_MAU_QT = ['84713020', '64051000', '39269099'];

const todayVN = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

function parseArgValue(name, fallback = null) {
  const prefix = `--${name}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  if (eq !== undefined) return eq.slice(prefix.length);
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < process.argv.length && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function assertValidDate(d, flagName) {
  if (typeof d !== 'string' || !DATE_RE.test(d)) {
    throw new Error(`Gia tri ${flagName} khong hop le (can YYYY-MM-DD): ${d}`);
  }
  const [y, m, day] = d.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, day));
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() + 1 !== m || utc.getUTCDate() !== day) {
    throw new Error(`Ngay lich khong ton tai cho ${flagName}: ${d}`);
  }
  return d;
}

function parseTopArg(raw) {
  if (raw === null || raw === undefined) return 20;
  if (raw === '' || !/^\d+$/.test(String(raw))) {
    throw new Error(`Gia tri --top khong hop le (can so nguyen >= 0): ${raw}`);
  }
  return Number(raw);
}

function withFakeVnDate(isoDate, fn) {
  const targetMs = new Date(`${isoDate}T00:00:01+07:00`).getTime();
  const OrigDate = Date;
  const realNow = Date.now;
  globalThis.Date = class extends OrigDate {
    constructor(...args) {
      super(...(args.length ? args : [targetMs]));
    }
    static now() {
      return targetMs;
    }
  };
  const savedCwd = process.cwd();
  const needChdir = !process.env.HS_DATA_DIR && resolve(savedCwd).toLowerCase() !== resolve(ROOT).toLowerCase();
  if (needChdir) process.chdir(ROOT);
  try {
    return fn(targetMs);
  } finally {
    if (needChdir) process.chdir(savedCwd);
    globalThis.Date = OrigDate;
    Date.now = realNow;
  }
}

function chuanMa(raw) {
  if (!raw) return '';
  const s = String(raw).trim().replace(/^(?:NĐ|ND|TT|QĐ|QD|NQ|CV|LUẬT|LUAT)\s+/iu, '');
  if (!s) return '';
  return (normalizeDocCode(s) || s).toUpperCase().replace(/\s+/g, ' ');
}

function addFromText(set, text) {
  if (!text) return;
  const s = String(text);
  for (const m of vanBanQuanLyFromText(s)) {
    const k = chuanMa(m);
    if (k) set.add(k);
  }
  for (const t of trichSoHieu(s)) {
    const k = chuanMa(t.raw || t.khoa);
    if (k) set.add(k);
  }
}

function addCode(set, raw) {
  const k = chuanMa(raw);
  if (k) set.add(k);
}

function byteLen(val) {
  return val === undefined ? 0 : Buffer.byteLength(JSON.stringify(val), 'utf8');
}

function makeStats() {
  return { count: 0, totalBytes: 0, maxBytes: 0, maxHs: null, values: [] };
}

function recordStat(st, bytes, hs) {
  if (bytes <= 0) return;
  st.count += 1;
  st.totalBytes += bytes;
  st.values.push(bytes);
  if (bytes > st.maxBytes) {
    st.maxBytes = bytes;
    st.maxHs = hs;
  }
}

function finishStat(st) {
  const sorted = [...st.values].sort((a, b) => a - b);
  const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
  const avg = st.count ? Math.round(st.totalBytes / st.count) : 0;
  return { count: st.count, totalBytes: st.totalBytes, avgBytes: avg, p95Bytes: p95, maxBytes: st.maxBytes, maxHs: st.maxHs };
}

function incDoc(map, code, hs) {
  if (!map.has(code)) map.set(code, { code, count: 0, sampleHs: [] });
  const row = map.get(code);
  row.count += 1;
  if (row.sampleHs.length < 5) row.sampleHs.push(hs);
}

function topDocs(map, top) {
  const arr = [...map.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  return top > 0 ? arr.slice(0, top) : arr;
}

function thuThapMaTheoKhoi(p) {
  const registry = new Set();
  for (const c of p.legalBasisRegistry?.citations || []) addCode(registry, c?.soHieu || c?.cited);

  const listings = new Set();
  for (const l of p.hsListings || []) addCode(listings, l?.soHieu);

  const policyLines = new Set();
  for (const l of p.policyLines || []) {
    if (!l || typeof l !== 'object') continue;
    addCode(policyLines, l.soHieu);
    for (const b of l.canCuDaThay?.boi || []) addCode(policyLines, b);
    for (const c of l.canCu || []) addCode(policyLines, c);
    addFromText(policyLines, l.text);
  }

  const policyBasisReview = new Set();
  for (const item of p.policyBasisReview?.items || []) {
    if (!item) continue;
    addFromText(policyBasisReview, item.labelVi);
    addFromText(policyBasisReview, item.noteVi);
    for (const r of item.replacedBy || []) addCode(policyBasisReview, r?.code);
  }

  const warnCitations = new Set();
  const warnCitationsRepl = new Set();
  for (const c of p.warnings?.legalCitations || []) {
    addCode(warnCitations, c?.code);
    for (const r of c?.replacedBy || []) addCode(warnCitationsRepl, r);
  }

  const warnLegalDocs = new Set();
  const warnLegalDocsRepl = new Set();
  for (const d of p.warnings?.legalDocs || []) {
    addCode(warnLegalDocs, d?.code);
    for (const r of d?.replacedBy || []) addCode(warnLegalDocsRepl, r);
  }

  const procedures = new Set();
  for (const pr of p.policyProcedures || []) addFromText(procedures, pr?.legalBasis);

  const canCuThue = new Set();
  if (p.canCu && typeof p.canCu === 'object') {
    for (const k of ['tt', 'mfn', 'vat', 'acfta', 'bvmt']) addFromText(canCuThue, p.canCu[k]?.vanBan);
  }
  if (p.canCuChiTiet && typeof p.canCuChiTiet === 'object') {
    for (const v of Object.values(p.canCuChiTiet)) addFromText(canCuThue, v?.vanBan);
  }
  for (const f of p.fta?.danhSach || []) {
    addFromText(canCuThue, typeof f?.canCu === 'string' ? f.canCu : f?.canCu?.vanBan);
  }
  if (p.fta?.totNhat?.canCu) {
    const cc = p.fta.totNhat.canCu;
    addFromText(canCuThue, typeof cc === 'string' ? cc : cc?.vanBan);
  }
  if (p.vatReduction?.basis) addFromText(canCuThue, p.vatReduction.basis);
  if (p.bvmtDetail?.legalBasis) {
    for (const ma of p.bvmtDetail.legalBasis) {
      addCode(canCuThue, ma);
      addFromText(canCuThue, ma);
    }
  }

  const khac = new Set();
  for (const ma of p.vanBanQuanLy || []) addCode(khac, ma);
  for (const ma of p.nghiaVuHoaChat?.canCuHienHanh || []) addCode(khac, ma);
  for (const s of p.warnings?.staleEnrichmentDocs || []) {
    addCode(khac, s?.code);
    for (const r of s?.replacedBy || []) addCode(khac, r);
  }
  for (const m of p.policyByName || []) addCode(khac, m?.soHieu);

  const rootLegalDocs = new Set();
  for (const d of p.legalDocs || []) addCode(rootLegalDocs, d?.code);

  const allOtherThanRoot = new Set([
    ...registry, ...listings, ...policyLines, ...policyBasisReview,
    ...warnCitations, ...warnCitationsRepl, ...warnLegalDocs, ...warnLegalDocsRepl,
    ...procedures, ...canCuThue, ...khac,
  ]);
  const fiveCoreBlocks = new Set([...registry, ...listings, ...policyLines, ...policyBasisReview, ...warnCitations]);
  const allExceptWarnLegalDocs = new Set([
    ...registry, ...listings, ...policyLines, ...policyBasisReview,
    ...warnCitations, ...warnCitationsRepl, ...warnLegalDocsRepl,
    ...procedures, ...canCuThue, ...khac, ...rootLegalDocs,
  ]);

  return {
    rootLegalDocs, registry, listings, policyLines, policyBasisReview,
    warnCitations, warnLegalDocs, procedures, canCuThue, khac,
    allOtherThanRoot, fiveCoreBlocks, allExceptWarnLegalDocs,
  };
}

function soSanhMotMa(p, ma) {
  const b = thuThapMaTheoKhoi(p);
  return {
    hs: ma,
    bytesTotal: byteLen(p),
    bytesLegalDocs: byteLen(p.legalDocs),
    bytesLegalBasisRegistry: byteLen(p.legalBasisRegistry),
    bytesHsListings: byteLen(p.hsListings),
    bytesPolicyLines: byteLen(p.policyLines),
    bytesPolicyProcedures: byteLen(p.policyProcedures),
    bytesPolicyBasisReview: byteLen(p.policyBasisReview),
    bytesWarningsLegalDocs: byteLen(p.warnings?.legalDocs),
    bytesWarningsLegalCitations: byteLen(p.warnings?.legalCitations),
    soLegalDocs: (p.legalDocs || []).length,
    soLegalBasisRegistry: (p.legalBasisRegistry?.citations || []).length,
    soHsListings: (p.hsListings || []).length,
    soWarnLegalDocs: (p.warnings?.legalDocs || []).length,
    soWarnLegalCitations: (p.warnings?.legalCitations || []).length,
    chiORootLegalDocs: [...b.rootLegalDocs].filter((c) => !b.allOtherThanRoot.has(c)),
    chiO5KhoiNgoai: [...b.rootLegalDocs].filter((c) => !b.fiveCoreBlocks.has(c)),
    chiOWarnLegalDocs: [...b.warnLegalDocs].filter((c) => !b.warnCitations.has(c)),
    coKhoaKhopThuTuc: KHOA_KHOP_THU_TUC.filter((k) => (p.policyProcedures || []).some((x) => x && k in x)),
  };
}

export function doTrungApiTax(asOf, { hsList = null, top = 20 } = {}) {
  assertValidDate(asOf, '--ngay');
  const tax = JSON.parse(readFileSync(join(ROOT, 'data', 'tax.json'), 'utf8'));
  const codes = hsList || Object.keys(tax);

  const bytes = {
    fullTotal: makeStats(),
    fullLegalDocs: makeStats(),
    fullWarnLegalDocs: makeStats(),
    fullWarnLegalCitations: makeStats(),
    fullKhoaKhopThuTucSaved: makeStats(),
    khachTotal: makeStats(),
    khachLegalDocs: makeStats(),
    khachWarnLegalDocs: makeStats(),
    khachWarnLegalCitations: makeStats(),
    gonTotal: makeStats(),
    gonLegalDocs: makeStats(),
  };

  let fullCoRootLegalDocs = 0;
  let khachCoRootLegalDocs = 0;
  let gonCoRootLegalDocs = 0;
  let khachCoKhoaKhopThuTuc = 0;
  let gonCoKhoaKhopThuTuc = 0;
  let gonCoWarnLegalDocs = 0;
  let fullCoWarnLegalDocs = 0;
  let fullCoWarnLegalCitations = 0;
  let fullCoProcedures = 0;
  let fullProceduresDocOnlyInKhop = 0;
  let khachMatTrangThaiSoVoiFull = 0;

  const fullKhoaCounts = Object.fromEntries(KHOA_KHOP_THU_TUC.map((k) => [k, 0]));
  const khachKhoaCounts = Object.fromEntries(KHOA_KHOP_THU_TUC.map((k) => [k, 0]));
  const enrichmentSourceCounts = {};
  const khachEnrichmentSourceCounts = {};

  const onlyInRootAllOther = new Map();
  const onlyInRootVsCore = new Map();
  const keptInKhachLegalDocs = new Map();
  const onlyInWarnLegalDocsVsWarnCite = new Map();
  const onlyInWarnLegalDocsVsAll = new Map();
  const onlyInWarnCiteVsWarnLegalDocs = new Map();

  const maRiengFull = Object.fromEntries(MA_KIEM_RIENG.map((m) => [m, {
    coTrongRootLegalDocs: 0,
    coTrongKhoiKhacNgoaiRoot: 0,
    chiORootLegalDocs: 0,
    coTrongKhachLegalDocs: 0,
    coTrong5KhoiChinh: 0,
    chiORootSoVoi5KhoiChinh: 0,
  }]));

  const mauQt = { full: [], khach: [], gon: [] };
  const matTrangThaiMau = [];

  withFakeVnDate(asOf, (targetMs) => {
    for (const hs of codes) {
      const full = traThueChoNguoiDoc(hs, { now: targetMs });
      if (!full?.found) continue;
      const khach = boNoiBo(gonThue(full));
      const gon = boNoiBo(gonThue(traThueChoNguoiDoc(hs, { now: targetMs, gon: true })));

      recordStat(bytes.fullTotal, byteLen(full), hs);
      recordStat(bytes.fullLegalDocs, byteLen(full.legalDocs), hs);
      recordStat(bytes.fullWarnLegalDocs, byteLen(full.warnings?.legalDocs), hs);
      recordStat(bytes.fullWarnLegalCitations, byteLen(full.warnings?.legalCitations), hs);
      recordStat(bytes.khachTotal, byteLen(khach), hs);
      recordStat(bytes.khachLegalDocs, byteLen(khach.legalDocs), hs);
      recordStat(bytes.khachWarnLegalDocs, byteLen(khach.warnings?.legalDocs), hs);
      recordStat(bytes.khachWarnLegalCitations, byteLen(khach.warnings?.legalCitations), hs);
      recordStat(bytes.gonTotal, byteLen(gon), hs);
      recordStat(bytes.gonLegalDocs, byteLen(gon.legalDocs), hs);

      if (Array.isArray(full.legalDocs) && full.legalDocs.length > 0) fullCoRootLegalDocs += 1;
      if (Array.isArray(khach.legalDocs) && khach.legalDocs.length > 0) khachCoRootLegalDocs += 1;
      if (Array.isArray(gon.legalDocs) && gon.legalDocs.length > 0) gonCoRootLegalDocs += 1;
      if (Array.isArray(full.warnings?.legalDocs) && full.warnings.legalDocs.length > 0) fullCoWarnLegalDocs += 1;
      if (Array.isArray(full.warnings?.legalCitations) && full.warnings.legalCitations.length > 0) fullCoWarnLegalCitations += 1;
      if (Array.isArray(gon.warnings?.legalDocs) && gon.warnings.legalDocs.length > 0) gonCoWarnLegalDocs += 1;

      const bf = thuThapMaTheoKhoi(full);
      const bk = thuThapMaTheoKhoi(khach);
      const srcFull = full.warnings?.enrichmentSource ?? '(none)';
      enrichmentSourceCounts[srcFull] = (enrichmentSourceCounts[srcFull] || 0) + 1;
      const srcKhach = khach.warnings?.enrichmentSource ?? '(none)';
      khachEnrichmentSourceCounts[srcKhach] = (khachEnrichmentSourceCounts[srcKhach] || 0) + 1;

      if (Array.isArray(full.policyProcedures) && full.policyProcedures.length > 0) {
        fullCoProcedures += 1;
        const stripped = full.policyProcedures.map((x) => {
          const copy = { ...x };
          for (const k of KHOA_KHOP_THU_TUC) delete copy[k];
          return copy;
        });
        const saved = byteLen(full.policyProcedures) - byteLen(stripped);
        if (saved > 0) recordStat(bytes.fullKhoaKhopThuTucSaved, saved, hs);

        const docKhop = new Set();
        for (const pr of full.policyProcedures) {
          for (const k of KHOA_KHOP_THU_TUC) {
            if (pr && k in pr) fullKhoaCounts[k] += 1;
          }
          if (pr?.matchedRaw) addFromText(docKhop, pr.matchedRaw);
          if (Array.isArray(pr?.matchPatterns)) {
            for (const pat of pr.matchPatterns) addFromText(docKhop, pat);
          }
        }
        const moiNoiKhac = new Set([...bf.rootLegalDocs, ...bf.allOtherThanRoot]);
        for (const d of docKhop) {
          if (!moiNoiKhac.has(d)) fullProceduresDocOnlyInKhop += 1;
        }
      }

      if (Array.isArray(khach.policyProcedures)) {
        let foundAny = false;
        for (const k of KHOA_KHOP_THU_TUC) {
          if (khach.policyProcedures.some((x) => x && k in x)) {
            khachKhoaCounts[k] += 1;
            foundAny = true;
          }
        }
        if (foundAny) khachCoKhoaKhopThuTuc += 1;
      }
      if (Array.isArray(gon.policyProcedures) && gon.policyProcedures.some((x) => KHOA_KHOP_THU_TUC.some((k) => x && k in x))) {
        gonCoKhoaKhopThuTuc += 1;
      }

      for (const code of bf.rootLegalDocs) {
        if (!bf.allOtherThanRoot.has(code)) incDoc(onlyInRootAllOther, code, hs);
        if (!bf.fiveCoreBlocks.has(code)) incDoc(onlyInRootVsCore, code, hs);
      }
      for (const code of bk.rootLegalDocs) {
        incDoc(keptInKhachLegalDocs, code, hs);
      }
      for (const code of bf.warnLegalDocs) {
        if (!bf.warnCitations.has(code)) incDoc(onlyInWarnLegalDocsVsWarnCite, code, hs);
        if (!bf.allExceptWarnLegalDocs.has(code)) incDoc(onlyInWarnLegalDocsVsAll, code, hs);
      }
      for (const code of bf.warnCitations) {
        if (!bf.warnLegalDocs.has(code)) incDoc(onlyInWarnCiteVsWarnLegalDocs, code, hs);
      }

      // Kiem bat bien gonThue: moi van ban co status trong full.legalDocs khi bi loai khoi khach.legalDocs
      // deu phai co cung cap (soHieu, status) trong 3 khoi daNoi cua gonThue.
      const khachDocsSet = new Set((khach.legalDocs || []).map((d) => `${d.code} ${d.status}`));
      const daNoi = new Set((khach.legalBasisRegistry?.citations || []).map((c) => `${c.soHieu} ${c.tinhTrang}`));
      for (const c of khach.warnings?.legalCitations || []) {
        if (c.registryStatus !== 'HET_HIEU_LUC_MOT_PHAN') daNoi.add(`${c.code} ${c.registryStatus}`);
      }
      for (const r of (khach.policyBasisReview?.items || []).flatMap((i) => i.replacedBy || [])) {
        if (r.tinhTrang === 'CON_HIEU_LUC') daNoi.add(`${r.code} ${r.tinhTrang}`);
      }
      for (const d of full.legalDocs || []) {
        if (!d?.status) continue;
        const pair = `${d.code} ${d.status}`;
        if (!khachDocsSet.has(pair) && !daNoi.has(pair)) {
          khachMatTrangThaiSoVoiFull += 1;
          if (matTrangThaiMau.length < 5) matTrangThaiMau.push({ hs, code: d.code, status: d.status });
        }
      }

      // Kiem 5 nghi dinh / thong tu QT yeu cau rieng
      for (const prefix of MA_KIEM_RIENG) {
        const hit = (set) => [...set].some((c) => c.startsWith(`${prefix}/`));
        const inRoot = hit(bf.rootLegalDocs);
        const inOther = hit(bf.allOtherThanRoot);
        const inCore = hit(bf.fiveCoreBlocks);
        const inKhachRoot = hit(bk.rootLegalDocs);
        if (inRoot) maRiengFull[prefix].coTrongRootLegalDocs += 1;
        if (inOther) maRiengFull[prefix].coTrongKhoiKhacNgoaiRoot += 1;
        if (inRoot && !inOther) maRiengFull[prefix].chiORootLegalDocs += 1;
        if (inKhachRoot) maRiengFull[prefix].coTrongKhachLegalDocs += 1;
        if (inCore) maRiengFull[prefix].coTrong5KhoiChinh += 1;
        if (inRoot && !inCore) maRiengFull[prefix].chiORootSoVoi5KhoiChinh += 1;
      }

      if (MA_MAU_QT.includes(hs)) {
        mauQt.full.push(soSanhMotMa(full, hs));
        mauQt.khach.push(soSanhMotMa(khach, hs));
        mauQt.gon.push(soSanhMotMa(gon, hs));
      }
    }
  });

  return {
    asOf,
    totalHsCodes: codes.length,
    sizes: {
      fullTotal: finishStat(bytes.fullTotal),
      fullLegalDocs: finishStat(bytes.fullLegalDocs),
      fullWarnLegalDocs: finishStat(bytes.fullWarnLegalDocs),
      fullWarnLegalCitations: finishStat(bytes.fullWarnLegalCitations),
      fullKhoaKhopThuTucSaved: finishStat(bytes.fullKhoaKhopThuTucSaved),
      khachTotal: finishStat(bytes.khachTotal),
      khachLegalDocs: finishStat(bytes.khachLegalDocs),
      khachWarnLegalDocs: finishStat(bytes.khachWarnLegalDocs),
      khachWarnLegalCitations: finishStat(bytes.khachWarnLegalCitations),
      gonTotal: finishStat(bytes.gonTotal),
      gonLegalDocs: finishStat(bytes.gonLegalDocs),
    },
    counts: {
      fullCoRootLegalDocs,
      khachCoRootLegalDocs,
      gonCoRootLegalDocs,
      fullCoProcedures,
      fullKhoaCounts,
      khachKhoaCounts,
      khachCoKhoaKhopThuTuc,
      gonCoKhoaKhopThuTuc,
      fullProceduresDocOnlyInKhop,
      fullCoWarnLegalDocs,
      fullCoWarnLegalCitations,
      gonCoWarnLegalDocs,
      khachMatTrangThaiSoVoiFull,
      matTrangThaiMau,
      enrichmentSourceCounts,
      khachEnrichmentSourceCounts,
    },
    uniqueDocs: {
      onlyInRootAllOtherTotal: onlyInRootAllOther.size,
      onlyInRootAllOther: topDocs(onlyInRootAllOther, top),
      onlyInRootVsCoreTotal: onlyInRootVsCore.size,
      onlyInRootVsCore: topDocs(onlyInRootVsCore, top),
      keptInKhachLegalDocsTotal: keptInKhachLegalDocs.size,
      keptInKhachLegalDocs: topDocs(keptInKhachLegalDocs, top),
      onlyInWarnLegalDocsVsWarnCiteTotal: onlyInWarnLegalDocsVsWarnCite.size,
      onlyInWarnLegalDocsVsWarnCite: topDocs(onlyInWarnLegalDocsVsWarnCite, top),
      onlyInWarnLegalDocsVsAllTotal: onlyInWarnLegalDocsVsAll.size,
      onlyInWarnLegalDocsVsAll: topDocs(onlyInWarnLegalDocsVsAll, top),
      onlyInWarnCiteVsWarnLegalDocsTotal: onlyInWarnCiteVsWarnLegalDocs.size,
      onlyInWarnCiteVsWarnLegalDocs: topDocs(onlyInWarnCiteVsWarnLegalDocs, top),
    },
    maKiemRieng: maRiengFull,
    mauQt,
  };
}

function fmtSize(s) {
  return `co=${s.count} | tong=${s.totalBytes} B | TB=${s.avgBytes} B | p95=${s.p95Bytes} B | max=${s.maxBytes} B (${s.maxHs || '-'})`;
}

function dinhDangBaoCao(rep, top) {
  const t = rep.totalHsCodes;
  const lines = [];
  lines.push(`DOI CHIEU 7 KHOI /api/tax (#3233) — ngay VN: ${rep.asOf} — tong: ${t} ma HS`);
  lines.push('');
  lines.push('1) Kich thuoc JSON UTF-8 (byte) tren 3 mat phan hoi:');
  lines.push(`   - Noi bo / khoa dich vu du:  ${fmtSize(rep.sizes.fullTotal)}`);
  lines.push(`     + legalDocs goc:          ${fmtSize(rep.sizes.fullLegalDocs)}`);
  lines.push(`     + warnings.legalDocs:     ${fmtSize(rep.sizes.fullWarnLegalDocs)}`);
  lines.push(`     + warnings.legalCitations:${fmtSize(rep.sizes.fullWarnLegalCitations)}`);
  lines.push(`     + 4 truong khop thu tuc:  ${fmtSize(rep.sizes.fullKhoaKhopThuTucSaved)}`);
  lines.push(`   - Khoa khach ban du:        ${fmtSize(rep.sizes.khachTotal)}`);
  lines.push(`     + legalDocs goc:          ${fmtSize(rep.sizes.khachLegalDocs)}`);
  lines.push(`     + warnings.legalDocs:     ${fmtSize(rep.sizes.khachWarnLegalDocs)}`);
  lines.push(`     + warnings.legalCitations:${fmtSize(rep.sizes.khachWarnLegalCitations)}`);
  lines.push(`   - Ban gon (?gon=1):         ${fmtSize(rep.sizes.gonTotal)}`);
  lines.push(`     + legalDocs goc:          ${fmtSize(rep.sizes.gonLegalDocs)}`);
  lines.push('');
  lines.push('2) Dem ma HS & bat bien:');
  lines.push(`   - Ma co legalDocs goc: noi bo=${rep.counts.fullCoRootLegalDocs}/${t} | khach=${rep.counts.khachCoRootLegalDocs}/${t} | gon=${rep.counts.gonCoRootLegalDocs}/${t}`);
  lines.push(`   - Ma co 4 truong khop thu tuc (policyProcedures): noi bo=${rep.counts.fullCoProcedures}/${t} co thu tuc (${JSON.stringify(rep.counts.fullKhoaCounts)}) | khach=${rep.counts.khachCoKhoaKhopThuTuc}/${t} | gon=${rep.counts.gonCoKhoaKhopThuTuc}/${t}`);
  lines.push(`   - So cap (hs, soHieu) chi nam trong matchedRaw/matchPatterns: ${rep.counts.fullProceduresDocOnlyInKhop}`);
  lines.push(`   - Ma co warnings.legalDocs: noi bo=${rep.counts.fullCoWarnLegalDocs}/${t} | gon=${rep.counts.gonCoWarnLegalDocs}/${t}`);
  lines.push(`   - Ma co warnings.legalCitations: noi bo=${rep.counts.fullCoWarnLegalCitations}/${t}`);
  lines.push(`   - Phan bo warnings.enrichmentSource: noi bo=${JSON.stringify(rep.counts.enrichmentSourceCounts)} | khach=${JSON.stringify(rep.counts.khachEnrichmentSourceCounts)}`);
  lines.push(`   - Bat bien gonThue (van ban mat cap soHieu+status): ${rep.counts.khachMatTrangThaiSoVoiFull}`);
  lines.push('');
  lines.push('3) Kiem rieng 5 van ban QT neu (118/2022, 129/2022, 26/2023, 174/2025, 37/2026):');
  for (const [k, v] of Object.entries(rep.maKiemRieng)) {
    lines.push(`   - ${k}: root=${v.coTrongRootLegalDocs} | khoiKhac=${v.coTrongKhoiKhacNgoaiRoot} | chiORoot=${v.chiORootLegalDocs} | conOGiuaKhachRoot=${v.coTrongKhachLegalDocs} | 5KhoiChinh=${v.coTrong5KhoiChinh} | chiORootSoVoi5KhoiChinh=${v.chiORootSoVoi5KhoiChinh}`);
  }
  lines.push('');
  lines.push(`4) Van ban CHI co trong legalDocs goc so voi MOI khoi khac (${rep.uniqueDocs.onlyInRootAllOtherTotal} VB):`);
  for (const r of rep.uniqueDocs.onlyInRootAllOther) lines.push(`   - ${r.code}: ${r.count} ma (vd: ${r.sampleHs.join(', ')})`);
  lines.push(`   Van ban CHI co trong legalDocs goc so voi 5 khoi chinh [registry, hsListings, policyLines, policyBasisReview, warnCitations] (${rep.uniqueDocs.onlyInRootVsCoreTotal} VB):`);
  for (const r of rep.uniqueDocs.onlyInRootVsCore) lines.push(`   - ${r.code}: ${r.count} ma (vd: ${r.sampleHs.join(', ')})`);
  lines.push(`   Van ban CON LAI trong legalDocs cua ban khach (${rep.uniqueDocs.keptInKhachLegalDocsTotal} VB, top ${top}):`);
  for (const r of rep.uniqueDocs.keptInKhachLegalDocs) lines.push(`   - ${r.code}: ${r.count} ma (vd: ${r.sampleHs.join(', ')})`);
  lines.push('');
  lines.push(`5) Doi chieu warnings.legalDocs vs warnings.legalCitations:`);
  lines.push(`   - Chi o warnings.legalDocs (khong o warnings.legalCitations): ${rep.uniqueDocs.onlyInWarnLegalDocsVsWarnCiteTotal} VB`);
  for (const r of rep.uniqueDocs.onlyInWarnLegalDocsVsWarnCite) lines.push(`     * ${r.code}: ${r.count} ma (vd: ${r.sampleHs.join(', ')})`);
  lines.push(`   - Chi o warnings.legalDocs (khong o BAT KY khoi nao khac): ${rep.uniqueDocs.onlyInWarnLegalDocsVsAllTotal} VB`);
  for (const r of rep.uniqueDocs.onlyInWarnLegalDocsVsAll) lines.push(`     * ${r.code}: ${r.count} ma (vd: ${r.sampleHs.join(', ')})`);
  lines.push(`   - Chi o warnings.legalCitations (khong o warnings.legalDocs): ${rep.uniqueDocs.onlyInWarnCiteVsWarnLegalDocsTotal} VB`);
  for (const r of rep.uniqueDocs.onlyInWarnCiteVsWarnLegalDocs) lines.push(`     * ${r.code}: ${r.count} ma (vd: ${r.sampleHs.join(', ')})`);
  lines.push('');
  lines.push('6) 3 ma mau QT da kiem (84713020, 64051000, 39269099):');
  for (const mode of ['full', 'khach', 'gon']) {
    lines.push(`   [${mode}]`);
    for (const m of rep.mauQt[mode]) {
      lines.push(`     ${m.hs}: tong=${m.bytesTotal}B | legalDocs=${m.soLegalDocs} (${m.bytesLegalDocs}B) | reg=${m.soLegalBasisRegistry} (${m.bytesLegalBasisRegistry}B) | listings=${m.soHsListings} (${m.bytesHsListings}B) | warnDocs=${m.soWarnLegalDocs} (${m.bytesWarningsLegalDocs}B) | warnCite=${m.soWarnLegalCitations} (${m.bytesWarningsLegalCitations}B) | khoaKhop=[${m.coKhoaKhopThuTuc.join(',')}] | chiORoot=[${m.chiORootLegalDocs.join(',')}]`);
    }
  }
  return lines.join('\n');
}

function chayTuKiem() {
  let pass = 0;
  let fail = 0;
  const check = (ten, cond, detail) => {
    if (cond) {
      pass += 1;
      console.log(`PASS ${ten}`);
    } else {
      fail += 1;
      console.error(`FAIL ${ten}`, detail === undefined ? '' : JSON.stringify(detail));
    }
  };

  let badDate = false;
  try { assertValidDate('2026-02-30', '--ngay'); } catch { badDate = true; }
  check('tu choi ngay lich khong ton tai', badDate);

  let badTop = 0;
  for (const v of ['', '-1', 'abc']) {
    try { parseTopArg(v); } catch { badTop += 1; }
  }
  check('tu choi --top sai va nhan 0/20', badTop === 3 && parseTopArg('0') === 0 && parseTopArg('20') === 20);

  const OrigDate = Date;
  const origNow = Date.now;
  let threw = false;
  try { withFakeVnDate('2027-01-01', () => { throw new Error('BOOM'); }); } catch { threw = true; }
  check('withFakeVnDate khoi phuc Date khi nem loi', threw && globalThis.Date === OrigDate && Date.now === origNow);

  const rep2701 = doTrungApiTax('2026-12-31', { hsList: ['27011100'], top: 20 });
  check('27011100 khong bao nham 579/2018/UBTVQH14 chi o root legalDocs', rep2701.uniqueDocs.onlyInRootAllOtherTotal === 0, rep2701.uniqueDocs.onlyInRootAllOther);

  const rep = doTrungApiTax('2026-12-31', { hsList: MA_MAU_QT, top: 20 });
  check('doc du 3 ma mau QT', rep.totalHsCodes === 3 && rep.mauQt.full.length === 3 && rep.mauQt.khach.length === 3 && rep.mauQt.gon.length === 3);
  check('khach da bo het 4 truong khop thu tuc', rep.counts.khachCoKhoaKhopThuTuc === 0, rep.counts.khachCoKhoaKhopThuTuc);
  check('gon da bo het 4 truong khop thu tuc va warnings.legalDocs', rep.counts.gonCoKhoaKhopThuTuc === 0 && rep.counts.gonCoWarnLegalDocs === 0);
  check('gonThue khong lam mat cap soHieu+status tren 3 ma mau', rep.counts.khachMatTrangThaiSoVoiFull === 0, rep.counts.matTrangThaiMau);
  check('ma 84713020 o ban full co legalDocs va reg', rep.mauQt.full[0].soLegalDocs >= 10 && rep.mauQt.full[0].soLegalBasisRegistry >= 1, rep.mauQt.full[0]);
  check('ma 84713020 ban khach nho hon ban full', rep.mauQt.khach[0].bytesTotal < rep.mauQt.full[0].bytesTotal, { full: rep.mauQt.full[0].bytesTotal, khach: rep.mauQt.khach[0].bytesTotal });

  console.log(`\nKET QUA: ${pass} PASS, ${fail} FAIL`);
  process.exitCode = fail > 0 ? 1 : 0;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  if (process.argv.includes('--kiem')) {
    chayTuKiem();
  } else {
    const ngay = assertValidDate(parseArgValue('ngay', todayVN()), '--ngay');
    const soSanhRaw = parseArgValue('so-sanh', null);
    const soSanh = soSanhRaw !== null ? assertValidDate(soSanhRaw, '--so-sanh') : null;
    const top = parseTopArg(parseArgValue('top', null));
    const jsonMode = process.argv.includes('--json');

    const rep = doTrungApiTax(ngay, { top });
    const repSau = soSanh ? doTrungApiTax(soSanh, { top }) : null;
    if (jsonMode) {
      console.log(JSON.stringify(repSau ? { truoc: rep, sau: repSau } : rep, null, 2));
    } else {
      console.log(dinhDangBaoCao(rep, top));
      if (repSau) {
        console.log('\n' + '='.repeat(60) + '\n');
        console.log(dinhDangBaoCao(repSau, top));
      }
    }
  }
}
