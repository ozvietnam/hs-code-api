#!/usr/bin/env node
import './test-isolate-data.mjs';
/** Trường thuế đọc được bằng máy: ĐVT chuẩn hoá, hạn ngạch tách số. */
import { createRequire } from 'module';
import { normalizeUnit } from './normalize-units.mjs';
const require = createRequire(import.meta.url);
const { taxData } = require('../lib/data');
const { coBangMa } = require('../lib/plhq-registry');
const { mapTaxLookup, laThamSoGon, mapSearchPayloadGon, mapTaxPayloadGon, mapTreePayloadGon, mapClassifyPayloadGon, mapDescribePayloadGon } = require('../lib/tax-mapper');
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d))); };

const bad = Object.values(taxData).filter((r) => r.dvt !== normalizeUnit(r.dvt)).map((r) => `${r.hs}:${r.dvt}`);
check('ĐVT không còn khoảng trắng lệch (chạy scripts/normalize-units.mjs --apply)', bad.length === 0, bad.slice(0, 5));

const quotaRows = Object.values(taxData).filter((r) => /NHN/.test(r.mfn));
const parsed = quotaRows.filter((r) => mapTaxLookup(r.hs).tariffQuota);
check(`mọi dòng hạn ngạch (${quotaRows.length}) đều tách được số`, quotaRows.length > 0 && parsed.length === quotaRows.length, quotaRows.filter((r) => !mapTaxLookup(r.hs).tariffQuota).map((r) => r.mfn));
const q = mapTaxLookup('17011200').tariffQuota;
check('17011200: 25% trong / 80% ngoài hạn ngạch', q?.mfnInQuota === 25 && q?.mfnOutQuota === 80);
check('mã thường không có tariffQuota', !mapTaxLookup('84137011').tariffQuota);

// ── Issue #3086: Hợp đồng & ca ngược cho phản hồi gọn (`gon=1` / `compact=1`) ──
const savedEnv = {
  HS_API_TOKEN: process.env.HS_API_TOKEN,
  HS_SERVICE_TOKENS: process.env.HS_SERVICE_TOKENS,
  HS_CLASSIFY_CROSSCHECK: process.env.HS_CLASSIFY_CROSSCHECK,
  HS_ACCESS_LOG: process.env.HS_ACCESS_LOG,
  HS_DATABASE_URL: process.env.HS_DATABASE_URL,
  HS_GHEP_CHUOI: process.env.HS_GHEP_CHUOI,
  HS_CLASSIFY_CACHE: process.env.HS_CLASSIFY_CACHE,
  ZAI_API_KEY: process.env.ZAI_API_KEY,
  MIC_OFF: process.env.MIC_OFF,
};
delete process.env.HS_API_TOKEN;
process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong-3086';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
process.env.MIC_OFF = '1';
delete process.env.HS_DATABASE_URL;
delete process.env.HS_GHEP_CHUOI;
delete process.env.ZAI_API_KEY;

const llmTier = require('../lib/llm-tier.js');
const origCallLLMJson = llmTier.callLLMJson;
const origConsoleError = console.error;
const origConsoleWarn = console.warn;

let llmCalls = 0;
let mockMode = 'classify';
llmTier.callLLMJson = async (system) => {
  llmCalls += 1;
  const sys = String(system || '');
  if (mockMode === 'describe') {
    return {
      model: 'stub-desc',
      provider: 'stub',
      json: {
        declaration: {
          tenHang: 'Bộ chuyển mạch thyristor bù công suất phản kháng',
          xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
          donViTinh: 'chiếc',
          tinhTrang: 'Mới 100 phan tram',
          nhanHieu: 'Chint',
          model: 'JKL5C',
          thongSoKyThuat: ['400VAC', '160A'],
          thanhPhanCauTao: 'nhựa kỹ thuật, bán dẫn thyristor',
          congDung: 'đóng cắt tụ bù công suất phản kháng',
        },
      },
    };
  }
  if (sys.includes('mã HS 4 số')) return { provider: 'stub', model: 'stub', json: { headings: ['8536', '8504'] } };
  if (sys.includes('DỮ KIỆN HÀNG HÓA')) return { provider: 'stub', model: 'stub', json: { tenHangVi: 'Bộ chuyển mạch thyristor', banChat: 'đóng cắt tụ bù' } };
  return {
    provider: 'stub',
    model: 'stub',
    json: {
      results: [{ hs: '85365059', confidence: 88, reason: 'Công tắc điện tử xoay chiều dùng thyristor ghép quang, dòng 160A.' }],
      missing: [],
    },
  };
};

const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup.js');
const { boNoiBo, gonThue } = require('../lib/dau-ra-khach.js');
const khachNhan = (hs, opts) => JSON.stringify(boNoiBo(gonThue(traThueChoNguoiDoc(hs, opts)))); // thân /api/tax mà lượt không khoá nhận
const { normalizeDocCode } = require('../lib/legal-docs.js');
const cc = require('../lib/classify-cache.js');
const searchHandler = require('../api/search.js');
const taxHandler = require('../api/tax.js');
const datasetHandler = require('../api/dataset.js');
const classifyHandler = require('../api/classify.js');
const describeHandler = require('../api/describe.js');

function mkRes() {
  return {
    _s: 200,
    _j: null,
    _h: {},
    statusCode: 200,
    setHeader(k, v) { this._h[k] = v; },
    getHeader(k) { return this._h[k]; },
    removeHeader(k) { delete this._h[k]; },
    status(c) { this._s = c; this.statusCode = c; return this; },
    json(p) { this._j = p; return this; },
    end() { return this; },
  };
}

function stripVolatile(v) {
  if (Array.isArray(v)) return v.map(stripVolatile);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).sort()) {
      if (k === 'ms' || k === 'phases' || k === 'llmTungVong' || /Ms$/.test(k)) continue;
      o[k] = stripVolatile(v[k]);
    }
    return o;
  }
  return v;
}

function laMaChac(p) {
  const r = Array.isArray(p?.results) ? p.results[0] : null;
  return Boolean(
    p?.status === 'RESOLVED_BY_TABLE'
    && r
    && String(r.hs || '').length === 8
    && r.duKien !== true
    && p.review?.needed !== true
    && p.degraded !== true
    && p.crossCheck?.secondDegraded !== true
    && !p.engine?.error
    && !p.llmError,
  );
}

try {
  console.error = () => {};
  console.warn = () => {};

  // 1. laThamSoGon — giá trị bật, tắt và ưu tiên compact trước gon
  check(
    '#3086 laThamSoGon: nhận đúng 1/true/on và boolean true',
    laThamSoGon(true, undefined) === true
      && laThamSoGon('1', undefined) === true
      && laThamSoGon('true', undefined) === true
      && laThamSoGon('ON', undefined) === true
      && laThamSoGon(undefined, '1') === true
      && laThamSoGon(undefined, true) === true
      && laThamSoGon(undefined, 'ON') === true
      && laThamSoGon('', '1') === true
      && laThamSoGon('  ', 'true') === true
      && laThamSoGon(null, '1') === true,
  );
  check(
    '#3086 laThamSoGon: trả false cho rỗng/0/false/off/giá trị lạ và ưu tiên compact=0 thắng gon=1',
    laThamSoGon(undefined, undefined) === false
      && laThamSoGon(null, null) === false
      && laThamSoGon('0', undefined) === false
      && laThamSoGon('false', undefined) === false
      && laThamSoGon('off', undefined) === false
      && laThamSoGon(false, undefined) === false
      && laThamSoGon(undefined, '0') === false
      && laThamSoGon(undefined, 'false') === false
      && laThamSoGon(undefined, 'off') === false
      && laThamSoGon(undefined, 'yes') === false
      && laThamSoGon('0', '1') === false
      && laThamSoGon('false', '1') === false
      && laThamSoGon(false, true) === false
      && laThamSoGon('1', '0') === true
      && laThamSoGon(true, false) === true,
  );

  // 2. GET /api/search — mặc định == gon=0, gọn < 6000, nhấc vatReduction/tradeTerms, 0 AI_CHUA_KIEM, không mutate
  {
    const qThy = 'bộ chuyển mạch thyristor bù công suất phản kháng';
    const rDef = mkRes();
    const rOff = mkRes();
    const rCmp0Gon1 = mkRes();
    const rGon = mkRes();
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: qThy, limit: '6' }, headers: {} }, rDef);
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: qThy, limit: '6', gon: '0' }, headers: {} }, rOff);
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: qThy, limit: '6', compact: '0', gon: '1' }, headers: {} }, rCmp0Gon1);
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: qThy, limit: '6', gon: '1' }, headers: {} }, rGon);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    check('#3086 search: mặc định trùng từng byte với gon=0 và compact=0&gon=1', sDef === JSON.stringify(rOff._j) && sDef === JSON.stringify(rCmp0Gon1._j));
    check('#3086 search thyristor limit=6 gon=1: dưới 6.000 ký tự, gon=true, 0 AI_CHUA_KIEM', rGon._j.gon === true && sGon.length < 6000 && !sGon.includes('AI_CHUA_KIEM'), { len: sGon.length });
    check(
      '#3086 search gon=1: nhấc vatReduction & tradeTerms lên đầu phản hồi, từng item chỉ giữ tham chiếu tradeTermId và breadcrumb.trailVi không còn levels',
      Boolean(rGon._j.vatReduction)
        && rGon._j.results.every((it) => it.vatReduction === undefined)
        && Array.isArray(rGon._j.tradeTerms)
        && rGon._j.tradeTerms.length === 1
        && Boolean(rGon._j.results[0]?.tradeTerm?.tradeTermId)
        && rGon._j.results[0]?.tradeTerm?.sourceVi === undefined
        && rGon._j.results.every((it) => typeof it.breadcrumb?.trailVi === 'string' && it.breadcrumb?.levels === undefined && it.breadcrumb?.scopeVi === undefined),
    );
    check(
      '#3086 search gon=1: confusionAlerts <= 3 có essenceTestVi nguyên văn, avoidedCodes <= 5 + avoidedTotal, giữ clarifyingQuestionsVi và decisions',
      (rGon._j.confusionAlerts || []).length >= 1
        && (rGon._j.confusionAlerts || []).length <= 3
        && Boolean(rGon._j.confusionAlerts[0]?.essenceTestVi)
        && (rGon._j.avoidedCodes || []).length <= 5
        && rGon._j.avoidedTotal === rDef._j.avoidedTotal
        && JSON.stringify(rGon._j.clarifyingQuestionsVi) === JSON.stringify(rDef._j.clarifyingQuestionsVi)
        && Array.isArray(rGon._j.decisions)
        && rGon._j.decisions.length === rDef._j.decisions.length,
    );
    const snapDef = JSON.stringify(rDef._j);
    mapSearchPayloadGon(rDef._j);
    check('#3086 mapSearchPayloadGon: hàm thuần, không mutate đầu vào', JSON.stringify(rDef._j) === snapDef);

    const rLow = mkRes();
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: 'trạm sạc xe điện xyz999', limit: '6', gon: '1' }, headers: {} }, rLow);
    check('#3086 search lowConfidence gon=1: vẫn gắn gon=true', rLow._s === 200 && rLow._j?.gon === true);
  }

  // 3. GET /api/tax & buildTaxLookup — mặc định == gon=0, < 6000, khử trùng legalDocs 1 lần, giữ Ch.98 / hạn ngạch / MFN tạm / 6 số / không nhiễm bản đầy đủ
  {
    const rDef = mkRes();
    const rOff = mkRes();
    const rBodyGonIgnored = mkRes();
    const rGon = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '85365099', origin: 'CN' }, headers: {} }, rDef);
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '85365099', origin: 'CN', gon: '0' }, headers: {} }, rOff);
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '85365099', origin: 'CN' }, headers: {}, body: { gon: true } }, rBodyGonIgnored);
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '85365099', origin: 'CN', gon: '1' }, headers: {} }, rGon);
    const rDuong = mkRes(); taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '17011200', origin: 'CN', gon: '1' }, headers: {} }, rDuong);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    check('#3086 tax 85365099: mặc định trùng từng byte với gon=0 và bỏ qua body.gon (an toàn khóa đệm URL CDN)', sDef === JSON.stringify(rOff._j) && sDef === JSON.stringify(rBodyGonIgnored._j));
    check('#3086 tax 85365099 gon=1: dưới 6.000 ký tự, gon=true, 0 AI_CHUA_KIEM, bỏ warnings/legalBasisRegistry/policyProcedures', rGon._j.gon === true && sGon.length < 6000 && !sGon.includes('AI_CHUA_KIEM') && rGon._j.warnings === undefined && rGon._j.legalBasisRegistry === undefined && rGon._j.policyProcedures === undefined, { len: sGon.length });

    const docKeys = (rGon._j.legalDocs || []).map((d) => normalizeDocCode(d.code) || d.code.toUpperCase());
    check('#3086 tax 85365099 gon=1: legalDocs khử trùng đúng 1 lần theo số hiệu chuẩn hóa và giữ đủ trường thuế/chính sách Lễ tân', docKeys.length > 0 && new Set(docKeys).size === docKeys.length && rGon._j.taxNkPreferential === rDef._j.taxNkPreferential && rGon._j.acfta?.forOrigin?.eligible === rDef._j.acfta?.forOrigin?.eligible && rGon._j.fta?.totNhat?.rate === rDef._j.fta?.totNhat?.rate && Boolean(rGon._j.canCu?.mfn) && (rGon._j.policyLines || []).every((l, i) => l.text === rDef._j.policyLines[i].text));

    // Lễ tân (zalo-bot packs/hs/can-cu.js, ma-tham-khao.js, render.js) đọc 4 trường này ở bản đầy đủ: bản gọn phải giữ.
    const gj = rGon._j;
    const bang01DaDoiChieu = coBangMa('01/2024/TT-BNNPTNT', { daDoiChieu: true });
    const gonGiaLapChuaDoiChieu = mapTaxPayloadGon({
      found: true,
      hsCode: '17011200',
      hsListings: [{ soHieu: '01/2024/TT-BNNPTNT', loaiTacDong: 'KIEM_DICH_THUC_VAT', match: { level: 'HS8', code: '17011200' }, table: { verified: false } }],
      policyLines: [],
    });
    check('gon=1 giữ trường Lễ tân in cho khách: canCuChiTiet (ngày hiệu lực), siblingHsCodes, policyBasisStatus, tableVerified=false',
      JSON.stringify(gj.canCuChiTiet) === JSON.stringify(rDef._j.canCuChiTiet) && Boolean(gj.canCuChiTiet?.mfn?.hieuLuc)
      && JSON.stringify(gj.siblingHsCodes) === JSON.stringify(rDef._j.siblingHsCodes) && gj.siblingHsCodes.length > 0
      && ['84158111', '94059210'].map((hs) => mapTaxPayloadGon(traThueChoNguoiDoc(hs)).policyBasisStatus).join() === 'OUTDATED_BASIS,NEEDS_REVIEW'
      && (rDef._j.hsListings || []).filter((l) => l.table?.verified === false).length === (gj.hsListings || []).filter((l) => l.tableVerified === false).length
      && (bang01DaDoiChieu
        ? gonGiaLapChuaDoiChieu?.hsListings?.[0]?.tableVerified === false
        : (rDuong._j.hsListings || []).some((l) => l.tableVerified === false)),
      { canCuChiTiet: gj.canCuChiTiet, siblingHsCodes: gj.siblingHsCodes, policyBasisStatus: gj.policyBasisStatus, bang01DaDoiChieu });
    // CA NGƯỢC: mã không có anh em / không có rà căn cứ → bản gọn không bịa trường rỗng.
    const maKhongAnhEm = Object.values(taxData).map((r) => r.hs).find((hs) => {
      const d = buildTaxLookup(hs, { origin: 'CN' });
      return d?.found && !(d.siblingHsCodes || []).length && !d.policyBasisStatus && !(d.hsListings || []).some((l) => l.table?.verified === false);
    });
    const gKhong = maKhongAnhEm ? buildTaxLookup(maKhongAnhEm, { origin: 'CN', gon: true }) : null;
    check('CA NGƯỢC gon=1: mã không có anh em / rà căn cứ / bảng chưa đối chiếu thì không sinh siblingHsCodes, policyBasisStatus, tableVerified',
      Boolean(gKhong) && gKhong.siblingHsCodes === undefined && gKhong.policyBasisStatus === undefined && !(gKhong.hsListings || []).some((l) => 'tableVerified' in l),
      { maKhongAnhEm });

    // CA NGƯỢC: gọi GET /api/tax?hs=85365099&gon=1 không đụng bản đầy đủ buildTaxLookup('85365099')
    const fullAfter = buildTaxLookup('85365099', { origin: 'CN' });
    check('#3086 CA NGƯỢC tax: gọi gon=1 không làm biến đổi bản đầy đủ buildTaxLookup("85365099")', khachNhan('85365099', { origin: 'CN' }) === sDef && Boolean(fullAfter.warnings) && Boolean(fullAfter.legalBasisRegistry));

    // Hồi quy PR #3238: default buildTaxLookup giữ breadcrumb.levels, legalDocs khử trùng, không cắt dieuKien CBPG; gon=1 <= 6.000 ký tự trên 84713020 & 17011200
    for (const hsC of ['84713020', '17011200', '01012100', '68132010', '85365099']) {
      const dC = buildTaxLookup(hsC, { origin: 'CN' });
      check(
        `tax ${hsC} mặc định giữ breadcrumb.levels + legalDocs`,
        (!dC.breadcrumb || Array.isArray(dC.breadcrumb.levels)) && Array.isArray(dC.legalDocs),
        dC.breadcrumb ? Object.keys(dC.breadcrumb) : null,
      );
    }
    const r4411 = buildTaxLookup('44111300', { origin: 'CN' });
    check(
      'tax 44111300 giữ nguyên mức thuế CBPG Trung Quốc (2,59%–39,88%) và hạn 19/01/2031 trong hsListings.dieuKien',
      (r4411.hsListings || []).some((l) => l.soHieu === '121/QĐ-BCT' && /2,59%–39,88%/.test(l.dieuKien || '') && /19\/01\/2031/.test(l.dieuKien || '')),
      r4411.hsListings,
    );
    // Neo ngày: từ 01/02/2027 văn bản này có hiệu lực, không còn là "sắp".
    const dongHo = Date.now; Date.now = () => Date.parse('2026-12-24T05:00:00Z');
    const r8408 = buildTaxLookup('84081090', { origin: 'CN' });
    Date.now = dongHo;
    check(
      'tax 84081090 giữ văn bản sắp hiệu lực 88/2026/TT-BXD (2027-02-01) ở legalDocs & hsListings (active=false)',
      (r8408.legalDocs || []).some((d) => d.code === '88/2026/TT-BXD' && d.status === 'CHUA_CO_HIEU_LUC' && d.effectiveFrom === '2027-02-01')
        && (r8408.hsListings || []).some((l) => l.soHieu === '88/2026/TT-BXD' && l.active === false && Boolean(l.dieuKien)),
      r8408.legalDocs,
    );
    const r2823 = buildTaxLookup('28230000', { origin: 'CN' });
    const listings41 = (r2823.hsListings || []).filter((l) => l.soHieu === '41/2019/TT-BCT');
    const moTa2823 = listings41.flatMap((l) => [l.moTa, ...(l.moTaMau || [])]).filter(Boolean).join(' | ');
    check(
      'tax 28230000 giữ đủ 4 nhóm mô tả khoáng sản phân biệt (kèm moTaMau Rutil nhân tạo) gắn cùng điều kiện tương ứng',
      listings41.length === 4
        && ['Ilmenite', 'Xỉ titan loại 1', 'Xỉ titan loại 2', 'Tinh quặng rutil', 'Rutil nhân tạo'].every((k) => moTa2823.includes(k)),
      { count: listings41.length, moTa2823 },
    );
    const r2844 = buildTaxLookup('28444300', { origin: 'CN' });
    check(
      'tax 28444300 bỏ nameZh cụt (không trả "...及混合")',
      !('nameZh' in r2844),
      r2844.nameZh,
    );
    const r0407Def = buildTaxLookup('04072100', { origin: 'CN' });
    const r0407Gon = buildTaxLookup('04072100', { origin: 'CN', gon: true });
    const ac0407Def = (r0407Def.fta?.danhSach || []).find((f) => f.fta === 'acfta');
    const ac0407Gon = (r0407Gon.fta?.danhSach || []).find((f) => f.fta === 'acfta');
    check(
      'tax 04072100 giữ tenVi, canCu, higherThanMfn=true và noteVi ở cả fta.totNhat và fta.danhSach (mặc định + gon=1)',
      Boolean(r0407Def.fta?.totNhat?.tenVi)
        && Boolean(r0407Def.fta?.totNhat?.canCu?.vanBan)
        && r0407Def.fta?.totNhat?.higherThanMfn === true
        && typeof r0407Def.fta?.totNhat?.noteVi === 'string'
        && r0407Def.fta.totNhat.noteVi.includes('CAO HƠN MFN')
        && ac0407Def?.higherThanMfn === true
        && typeof ac0407Def?.noteVi === 'string'
        && ac0407Def.noteVi.includes('CAO HƠN MFN')
        && r0407Gon.fta?.totNhat?.higherThanMfn === true
        && typeof r0407Gon.fta?.totNhat?.noteVi === 'string'
        && ac0407Gon?.higherThanMfn === true
        && typeof ac0407Gon?.noteVi === 'string',
      { totDef: r0407Def.fta?.totNhat, totGon: r0407Gon.fta?.totNhat, acDef: ac0407Def, acGon: ac0407Gon },
    );
    const r0307Def = buildTaxLookup('03072940', { origin: 'CN' });
    const r0307Gon = buildTaxLookup('03072940', { origin: 'CN', gon: true });
    const rcep0307Def = (r0307Def.fta?.danhSach || []).find((f) => f.needsReview === true);
    const rcep0307Gon = (r0307Gon.fta?.danhSach || []).find((f) => f.needsReview === true);
    check(
      'tax 03072940 giữ needsReview=true và noteVi trong fta.danhSach (mặc định + gon=1)',
      Boolean(rcep0307Def) && typeof rcep0307Def.noteVi === 'string' && Boolean(rcep0307Gon) && typeof rcep0307Gon.noteVi === 'string',
      { rcep0307Def, rcep0307Gon },
    );
    const r8504Def = buildTaxLookup('85044011', { origin: 'CN' });
    const r8504Gon = buildTaxLookup('85044011', { origin: 'CN', gon: true });
    check(
      'tax 85044011 dòng FTA thường vẫn bỏ noteVi (tránh phình payload)',
      r8504Def.fta?.totNhat?.noteVi === undefined
        && Boolean(r8504Def.fta?.totNhat?.tenVi)
        && Boolean(r8504Def.fta?.totNhat?.canCu?.vanBan)
        && (r8504Def.fta?.danhSach || []).every((f) => !f.higherThanMfn && !f.needsReview ? f.noteVi === undefined : true)
        && r8504Gon.fta?.totNhat?.noteVi === undefined
        && (r8504Gon.fta?.danhSach || []).every((f) => !f.higherThanMfn && !f.needsReview ? f.noteVi === undefined : true),
      { totDef: r8504Def.fta?.totNhat, dsDef: r8504Def.fta?.danhSach },
    );
    for (const hsB of ['84713020', '17011200']) {
      const lenGon = JSON.stringify(buildTaxLookup(hsB, { origin: 'CN', gon: true })).length;
      check(
        `tax ${hsB} gon=1 <= 6.000 ký tự`,
        lenGon <= 6000,
        { lenGon },
      );
    }
    const snapTax = JSON.stringify(fullAfter);
    mapTaxPayloadGon(fullAfter);
    check('#3086 mapTaxPayloadGon: hàm thuần, không mutate đầu vào', JSON.stringify(fullAfter) === snapTax);

    // Ch.98 mappedHs, hạn ngạch 17011200 (kể cả khử trùng 12/2018/TT-BTC vs TT-BCT), MFN tạm thời 27073000, policyByName 90049010
    const gCh98 = buildTaxLookup('98041500', { origin: 'CN', gon: true });
    check('#3086 tax Ch.98 (98041500) gon=1: giữ nguyên mappedHs', gCh98.gon === true && gCh98.mappedHs?.hsCode === '03061500');

    const gQuota = buildTaxLookup('17011200', { origin: 'CN', gon: true });
    const qKeys = (gQuota.legalDocs || []).map((d) => normalizeDocCode(d.code) || d.code.toUpperCase());
    check('#3086 tax 17011200 gon=1: giữ tariffQuota (25/80), < 6.000 ký tự, 0 văn bản lặp trong legalDocs', gQuota.tariffQuota?.mfnInQuota === 25 && gQuota.tariffQuota?.mfnOutQuota === 80 && JSON.stringify(gQuota).length < 6000 && new Set(qKeys).size === qKeys.length, { len: JSON.stringify(gQuota).length, qKeys });

    const gMfnTmp = buildTaxLookup('27073000', { origin: 'CN', now: '2026-04-01', gon: true });
    check('#3086 tax 27073000 gon=1: giữ nguyên mfnTemporary khi đang hiệu lực', gMfnTmp.gon === true && gMfnTmp.mfnTemporary?.rate === '0' && gMfnTmp.mfnTemporary?.baseRate === '3');

    const gByName = buildTaxLookup('90049010', { origin: 'CN', name: 'kính thuốc gọng nhựa', gon: true });
    check('#3086 tax 90049010 gon=1: giữ policyByName tham chiếu docCode có trong legalDocs', Array.isArray(gByName.policyByName) && gByName.policyByName.length > 0 && gByName.legalDocs.some((d) => d.code === gByName.policyByName[0].docCode));

    // Mã 6 số 940521&gon=1: nhấc vatReduction chung lên đầu
    const gSub6 = buildTaxLookup('940521', { origin: 'CN', gon: true });
    check('#3086 tax mã 6 số (940521&gon=1): found=false, isSubheading=true, nhấc vatReduction lên đầu và giữ đủ thuế + policyLevel', gSub6.found === false && gSub6.gon === true && gSub6.isSubheading === true && Boolean(gSub6.vatReduction) && gSub6.relatedHsCodes.length >= 2 && gSub6.relatedHsCodes.every((x) => x.vatReduction === undefined && x.taxNkPreferential != null && typeof x.policyLevel === 'string'));

    // Mã không tồn tại 99999999&gon=1: trả nguyên found=false
    const r404Def = mkRes();
    const r404Gon = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '99999999' }, headers: {} }, r404Def);
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '99999999', gon: '1' }, headers: {} }, r404Gon);
    check('#3086 tax mã không tồn tại (99999999&gon=1): trả nguyên trạng 404 như mặc định', r404Gon._s === 404 && JSON.stringify(r404Gon._j) === JSON.stringify(r404Def._j));

    // L6 hồi quy tri-state null VAT & ACFTA + giữ noteVi loại trừ / tra dòng 10 số
    const gVatNull1 = buildTaxLookup('02013000', { origin: 'CN', gon: true });
    const gVatNull2 = buildTaxLookup('10011100', { origin: 'CN', gon: true });
    check(
      '#3086 L6 VAT tri-state (02013000, 10011100): giữ nguyên reduced=null & eligible=null (không ép thành false)',
      gVatNull1.vatReduction?.reduced === null
        && gVatNull1.vatReduction?.eligible === null
        && gVatNull2.vatReduction?.reduced === null
        && gVatNull2.vatReduction?.eligible === null,
      { v1: gVatNull1.vatReduction, v2: gVatNull2.vatReduction },
    );

    // Neo ngày: noteVi dẫn 174/2025/NĐ-CP, hết hiệu lực từ 01/01/2027.
    const gVatExcl = buildTaxLookup('22021020', { origin: 'CN', now: '2026-12-24', gon: true });
    check(
      '#3086 L6 VAT loại trừ (22021020): eligible=false giữ nguyên noteVi giải thích loại trừ phụ lục',
      gVatExcl.vatReduction?.eligible === false
        && gVatExcl.vatReduction?.reduced === false
        && typeof gVatExcl.vatReduction?.noteVi === 'string'
        && gVatExcl.vatReduction.noteVi.length > 0,
      gVatExcl.vatReduction,
    );

    const gAcftaNull1 = buildTaxLookup('16010010', { origin: 'CN', gon: true });
    const gAcftaNull2 = buildTaxLookup('48101410', { origin: 'CN', gon: true });
    check(
      '#3086 L6 ACFTA tri-state tax (16010010, 48101410): giữ nguyên forOrigin.eligible=null và noteVi tra dòng 10 số',
      gAcftaNull1.acfta?.forOrigin?.eligible === null
        && typeof gAcftaNull1.acfta?.forOrigin?.noteVi === 'string'
        && gAcftaNull1.acfta.forOrigin.noteVi.includes('10 số')
        && gAcftaNull2.acfta?.forOrigin?.eligible === null
        && typeof gAcftaNull2.acfta?.forOrigin?.noteVi === 'string'
        && gAcftaNull2.acfta.forOrigin.noteVi.includes('10 số'),
      { a1: gAcftaNull1.acfta?.forOrigin, a2: gAcftaNull2.acfta?.forOrigin },
    );

    const rSearchAcfta = mkRes();
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: '16010010', limit: '6', gon: '1' }, headers: {} }, rSearchAcfta);
    const hit1601 = (rSearchAcfta._j?.results || []).find((x) => x.hsCode === '16010010');
    check(
      '#3086 L6 ACFTA tri-state search (16010010): giữ nguyên taxAcftaChina.eligible=null và noteVi tra dòng 10 số',
      Boolean(hit1601)
        && hit1601.taxAcftaChina?.eligible === null
        && typeof hit1601.taxAcftaChina?.noteVi === 'string'
        && hit1601.taxAcftaChina.noteVi.includes('10 số'),
      hit1601?.taxAcftaChina,
    );
  }

  // 4. GET /api/tree — bậc kế tiếp (8536/7307 không đổ anhEm, lá 85044090 giữ anhEm <= 20)
  {
    const r8536 = mkRes();
    const rLeaf = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/tree', query: { resource: 'hs_tree', hs: '8536', gon: '1' }, headers: {} }, r8536);
    await datasetHandler({ method: 'GET', url: '/api/tree', query: { resource: 'hs_tree', hs: '85044090', gon: '1' }, headers: {} }, rLeaf);
    check('#3086 tree 8536 gon=1: chỉ mở bậc kế tiếp (soAnhEm thay cho mảng anhEm, < 3.500 ký tự, 0 AI_CHUA_KIEM)', r8536._j.compact === true && r8536._j.anhEm === undefined && r8536._j.soAnhEm > 0 && r8536._j.con.length > 0 && JSON.stringify(r8536._j).length < 3500 && !JSON.stringify(r8536._j).includes('AI_CHUA_KIEM'));
    check('#3086 tree lá 85044090 gon=1: giữ anhEm gọn (<= 20) và loaiKhac sạch AI_CHUA_KIEM', rLeaf._j.compact === true && Array.isArray(rLeaf._j.anhEm) && rLeaf._j.anhEm.length <= 20 && rLeaf._j.con.length === 0 && Boolean(rLeaf._j.loaiKhac) && !JSON.stringify(rLeaf._j).includes('AI_CHUA_KIEM'));
    const treeCtx = { node: { id: '8536', cap: 4, tenVi: 'Nhom 8536' }, ancestors: [], siblings: [{ id: '8535', cap: 4, tenVi: 'Nhom 8535' }], children: [{ id: '853650', cap: 6, tenVi: 'PN' }], labelOf: (x) => x.tenVi, taxData };
    const snapTree = JSON.stringify(treeCtx);
    mapTreePayloadGon(treeCtx);
    check('#3086 mapTreePayloadGon: hàm thuần, không mutate đầu vào', JSON.stringify(treeCtx) === snapTree);
  }

  // 5. POST /api/classify — mặc định == gon=0, cache isolation, HS_GHEP_CHUOI, hợp đồng laMaChac trên toàn bộ mẫu
  {
    mockMode = 'classify';
    const bodyBase = { tenHang: 'Bộ chuyển mạch thyristor bù công suất phản kháng 400VAC 160A', chatLieu: 'nhựa kỹ thuật', congDung: 'đóng cắt tụ bù' };
    const authHdr = { authorization: 'Bearer khoa-cong-3086' };

    const rDef = mkRes();
    const rOff = mkRes();
    await classifyHandler({ method: 'POST', url: '/api/classify', query: {}, headers: authHdr, body: bodyBase }, rDef);
    await classifyHandler({ method: 'POST', url: '/api/classify', query: { gon: '0' }, headers: authHdr, body: bodyBase }, rOff);
    check('#3086 classify: mặc định khớp từng byte với gon=0 (bỏ trường thời gian ms/phases)', rDef._s === 200 && JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)));

    // (a) Ca ngược cache: classify gon=1 KHÔNG làm nhiễm classify_cache; lượt sau không gon nhận bản đầy đủ từ cache (0 LLM thêm)
    const cacheStore = new Map();
    const mockDb = {
      async query(sql, params) {
        const s = String(sql);
        if (/SELECT phan_hoi FROM classify_cache/i.test(s)) {
          const hit = cacheStore.get(`${params[0]}|${params[1]}`);
          return { rows: hit ? [{ phan_hoi: JSON.parse(hit) }] : [] };
        }
        if (/INSERT INTO classify_cache/i.test(s)) {
          cacheStore.set(`${params[0]}|${params[1]}`, params[2]);
          return { rows: [] };
        }
        return { rows: [] };
      },
    };
    process.env.HS_CLASSIFY_CACHE = 'on';
    cc.ganDbChoTest(mockDb);
    try {
      llmCalls = 0;
      const rColdGon = mkRes();
      await classifyHandler({ method: 'POST', url: '/api/classify', query: {}, headers: authHdr, body: { ...bodyBase, gon: true } }, rColdGon);
      const callsAfterCold = llmCalls;
      const rHitFull = mkRes();
      await classifyHandler({ method: 'POST', url: '/api/classify', query: {}, headers: authHdr, body: bodyBase }, rHitFull);
      const rHitGon = mkRes();
      await classifyHandler({ method: 'POST', url: '/api/classify', query: { gon: '1' }, headers: authHdr, body: bodyBase }, rHitGon);
      const storedRaw = [...cacheStore.values()][0] || '';
      check(
        '#3086 CA NGƯỢC classify_cache: gon=1 không làm nhiễm cache — cache lưu bản đầy đủ, khoá dịch vụ giữ usage, lượt sau không gon nhận bản đầy đủ + cached=true (0 LLM thêm)',
        rColdGon._s === 200
          && rColdGon._j.gon === true
          && rColdGon._j.soTay === undefined
          && Array.isArray(rColdGon._j.usage)
          && !storedRaw.includes('"gon":true')
          && storedRaw.includes('"soTay"')
          && rHitFull._s === 200
          && rHitFull._j.cached === true
          && rHitFull._j.gon === undefined
          && Boolean(rHitFull._j.soTay)
          && Array.isArray(rHitFull._j.usage)
          && rHitGon._s === 200
          && rHitGon._j.cached === true
          && rHitGon._j.gon === true
          && rHitGon._j.soTay === undefined
          && Array.isArray(rHitGon._j.usage)
          && llmCalls === callsAfterCold,
        { callsAfterCold, llmCalls, cachedFull: rHitFull._j?.cached, gonFull: rHitFull._j?.gon },
      );
    } finally {
      cc.ganDbChoTest(null);
      delete process.env.HS_CLASSIFY_CACHE;
    }

    // (b) Ca ngược HS_GHEP_CHUOI: cong-oz gửi { tenHang, gon: true } vẫn đi đúng qua thuocKenhChuTuDo (0 LLM)
    process.env.HS_GHEP_CHUOI = 'on';
    try {
      const beforeGcCalls = llmCalls;
      const rGcGon = mkRes();
      await classifyHandler(
        { method: 'POST', url: '/api/classify', query: {}, headers: authHdr, body: { tenHang: 'Thép không hợp kim cán phẳng', gon: true } },
        rGcGon,
      );
      check(
        '#3086 CA NGƯỢC HS_GHEP_CHUOI: cong-oz gửi { tenHang, gon: true } vẫn qua thuocKenhChuTuDo, trả NEED_FACTS + gon=true + ghepChuoi gọn (0 LLM)',
        rGcGon._s === 200
          && rGcGon._j.gon === true
          && rGcGon._j.status === 'NEED_FACTS'
          && rGcGon._j.nextAction?.type === 'ASK_USER'
          && rGcGon._j.nextAction?.questions?.[0]?.factKeyNguon === 'ghep-chuoi'
          && rGcGon._j.ghepChuoi?.loiRa === 'DUNG_HOI'
          && rGcGon._j.ghepChuoi?.nhomDaXet === undefined
          && llmCalls === beforeGcCalls,
        { status: rGcGon._j?.status, ghepChuoi: rGcGon._j?.ghepChuoi, deltaLlm: llmCalls - beforeGcCalls },
      );
    } finally {
      delete process.env.HS_GHEP_CHUOI;
    }

    // (c) Hợp đồng laMaChac trên TẤT CẢ mẫu docs/hop-dong/mau/ket-qua-phan-loai.json
    const mauTep = JSON.parse(fs.readFileSync(path.join(rootDir, 'docs/hop-dong/mau/ket-qua-phan-loai.json'), 'utf8'));
    const mauList = (mauTep.mau || []).filter((m) => m.httpStatus !== 503);
    const allMatch = mauList.every((m) => {
      const full = m.phanHoi || {};
      const snap = JSON.stringify(full);
      const gon = mapClassifyPayloadGon(full);
      if (JSON.stringify(full) !== snap) return false;
      const okChac = laMaChac(full) === laMaChac(gon);
      const okStatus = full.status === gon.status && full.canCuPhapLy?.trangThai === gon.canCuPhapLy?.trangThai;
      const okNext = full.nextAction?.type === gon.nextAction?.type && (full.nextAction?.questions || []).length === (gon.nextAction?.questions || []).length;
      const okAi = !JSON.stringify(gon).includes('AI_CHUA_KIEM');
      return okChac && okStatus && okNext && okAi;
    });
    check(`#3086 classify hợp đồng laMaChac khớp trên tất cả ${mauList.length} mẫu docs/hop-dong/mau/ket-qua-phan-loai.json`, mauList.length >= 10 && allMatch);

    // Lễ tân đọc candidates.headings + candidates.precedentCodes[{hs, ozCount}] để nêu "mã tham khảo" khi chưa chốt.
    const giaCandidates = { status: 'REVIEW', results: [], candidates: { headings: ['6404', { code4: '6402', tenVi: 'x' }], precedentCodes: [{ hs: '64041990', ozCount: 12, tenHang: 'giày', moTaKhac: 'y' }, { tenHang: 'không mã' }] } };
    const gCand = mapClassifyPayloadGon(giaCandidates);
    check('gon classify giữ candidates cho Lễ tân: headings là chuỗi, precedentCodes chỉ còn { hs, ozCount }',
      JSON.stringify(gCand.candidates) === JSON.stringify({ headings: ['6404', '6402'], precedentCodes: [{ hs: '64041990', ozCount: 12 }] }), gCand.candidates);
    check('CA NGƯỢC gon classify: candidates rỗng thì không sinh khối candidates',
      mapClassifyPayloadGon({ status: 'NEED_FACTS', candidates: { headings: [], precedentCodes: [] } }).candidates === undefined
      && mapClassifyPayloadGon({ status: 'NEED_FACTS' }).candidates === undefined);

    // Lượt công khai classify gon=1 KHÔNG có usage; query ?compact= rỗng fallback sang body.compact=true
    const rClsPubGon = mkRes();
    await classifyHandler({ method: 'POST', url: '/api/classify', query: { gon: '1' }, headers: {}, body: bodyBase }, rClsPubGon);
    check(
      '#3086 classify công khai gon=1: không có usage (tách biệt với khoá dịch vụ cong-oz có usage)',
      rClsPubGon._s === 200 && rClsPubGon._j?.gon === true && rClsPubGon._j?.usage === undefined,
      { status: rClsPubGon._s, hasUsage: rClsPubGon._j?.usage !== undefined },
    );

    const rClsEmptyQuery = mkRes();
    await classifyHandler({ method: 'POST', url: '/api/classify', query: { compact: '' }, headers: {}, body: { ...bodyBase, compact: true } }, rClsEmptyQuery);
    check(
      '#3086 classify query ?compact= rỗng fallback sang body.compact=true',
      rClsEmptyQuery._s === 200 && rClsEmptyQuery._j?.gon === true,
      { status: rClsEmptyQuery._s, gon: rClsEmptyQuery._j?.gon },
    );

    // Lỗi 400 không bị nén bởi gon=1
    const rErr400 = mkRes();
    await classifyHandler({ method: 'POST', url: '/api/classify', query: { gon: '1' }, headers: authHdr, body: { tenHang: 'a' } }, rErr400);
    check('#3086 classify lỗi 400 không bị biến dạng khi gon=1', rErr400._s === 400 && Boolean(rErr400._j?.error) && rErr400._j?.gon === undefined);
  }

  // 6. POST /api/describe — mặc định == gon=0, hợp đồng usage (dịch vụ giữ, công khai không có), fallback ?compact=
  {
    mockMode = 'describe';
    const authHdr = { authorization: 'Bearer khoa-cong-3086' };
    const descBody = { hsCode: '85365059', productName: 'Bộ chuyển mạch thyristor bù công suất phản kháng', origin: 'CN', brand: 'Chint', model: 'JKL5C', technicalSpec: '400VAC; 160A', purpose: 'đóng cắt tụ bù' };
    const rDef = mkRes();
    const rOff = mkRes();
    const rGonQ = mkRes();
    const rGonB = mkRes();
    const rGonPub = mkRes();
    const rDescEmptyQuery = mkRes();
    await describeHandler({ method: 'POST', url: '/api/describe', query: {}, headers: authHdr, body: descBody }, rDef);
    await describeHandler({ method: 'POST', url: '/api/describe', query: { gon: '0' }, headers: authHdr, body: descBody }, rOff);
    await describeHandler({ method: 'POST', url: '/api/describe', query: { gon: '1' }, headers: authHdr, body: descBody }, rGonQ);
    await describeHandler({ method: 'POST', url: '/api/describe', query: {}, headers: authHdr, body: { ...descBody, gon: true } }, rGonB);
    await describeHandler({ method: 'POST', url: '/api/describe', query: { gon: '1' }, headers: {}, body: descBody }, rGonPub);
    await describeHandler({ method: 'POST', url: '/api/describe', query: { compact: '' }, headers: {}, body: { ...descBody, compact: true } }, rDescEmptyQuery);
    check('#3086 describe: mặc định khớp gon=0 (bỏ ms) và query gon=1 khớp body.gon=true', rDef._s === 200 && JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)) && JSON.stringify(stripVolatile(rGonQ._j)) === JSON.stringify(stripVolatile(rGonB._j)));
    check(
      '#3086 describe gon=1 (khoá dịch vụ cong-oz): giữ customsDescription/hsCode/declaration/compliance/trademarkRisk/policyByHs và giữ mảng usage hạch toán, bỏ fullText/chapterFields/legalBasis',
      rGonQ._j.gon === true
        && rGonQ._j.hsCode === '85365059'
        && rGonQ._j.customsDescription === rDef._j.customsDescription
        && Array.isArray(rGonQ._j.usage)
        && rGonQ._j.descriptionMeta?.fullText === undefined
        && rGonQ._j.compliance?.chapterFields === undefined
        && typeof rGonQ._j.compliance?.valid === 'boolean'
        && rGonQ._j.trademarkRisk?.matched === true
        && (rGonQ._j.trademarkRisk?.matches || []).length <= 3
        && rGonQ._j.trademarkRisk?.legalBasis === undefined
        && rGonQ._j.policyByHs === rDef._j.contextUsed?.policyByHs
        && JSON.stringify(rGonQ._j).length < JSON.stringify(rDef._j).length,
    );
    check(
      '#3086 describe công khai gon=1 không có usage và query ?compact= rỗng fallback sang body.compact=true',
      rGonPub._s === 200
        && rGonPub._j?.gon === true
        && rGonPub._j?.usage === undefined
        && rDescEmptyQuery._s === 200
        && rDescEmptyQuery._j?.gon === true
        && rDescEmptyQuery._j?.usage === undefined,
      { pubUsage: rGonPub._j?.usage, emptyGon: rDescEmptyQuery._j?.gon },
    );
    const snapDesc = JSON.stringify(rDef._j);
    mapDescribePayloadGon(rDef._j);
    check('#3086 mapDescribePayloadGon: hàm thuần, không mutate đầu vào', JSON.stringify(rDef._j) === snapDesc);
  }

  // ── Issue #3067 mục 5: QĐ 18/2019/QĐ-TTg & 02/2026/QĐ-TTg máy móc Chương 84/85 đã qua sử dụng ──
  {
    const {
      normalizeCondition,
      danhGiaMayMocQuaSuDung,
      listProcedures,
      getProcedureByCode,
      getProceduresForHs,
    } = require('../lib/policy-procedures.js');

    check(
      '#3067 mục 5 normalizeCondition: chuẩn hóa đủ biến thể used/new/null',
      normalizeCondition('used') === 'used'
        && normalizeCondition('da_qua_su_dung') === 'used'
        && normalizeCondition('qsd') === 'used'
        && normalizeCondition('cu') === 'used'
        && normalizeCondition('đã qua sử dụng') === 'used'
        && normalizeCondition('new') === 'new'
        && normalizeCondition('moi') === 'new'
        && normalizeCondition('mới') === 'new'
        && normalizeCondition('Mới 100 phan tram') === 'new'
        && normalizeCondition(undefined) === null
        && normalizeCondition('') === null,
    );

    const evUsed84 = danhGiaMayMocQuaSuDung('84742011', 'used');
    const evNew85 = danhGiaMayMocQuaSuDung('85044011', 'moi');
    const evOmit84 = danhGiaMayMocQuaSuDung('84742011');
    const evNon73 = danhGiaMayMocQuaSuDung('73079910', 'used');
    check(
      '#3067 mục 5 danhGiaMayMocQuaSuDung: Ch.84/85 phân biệt used/new/omitted và loại Ch.73',
      evUsed84.applicable === true
        && evUsed84.procedure?.code === 'may-moc-da-qua-su-dung'
        && evUsed84.legalBasis.includes('18/2019/QĐ-TTg')
        && evUsed84.legalBasis.includes('02/2026/QĐ-TTg')
        && evNew85.inScope === true && evNew85.applicable === false && evNew85.procedure === null
        && evOmit84.inScope === true && evOmit84.conditional === true && evOmit84.applicable === null
        && evNon73.inScope === false && evNon73.applicable === false,
      { evUsed84, evNew85, evOmit84, evNon73 },
    );

    const rProcCode = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', code: 'may-moc-da-qua-su-dung' }, headers: {} }, rProcCode);
    const rProcList = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures' }, headers: {} }, rProcList);
    const rProcUsed = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '84742011', condition: 'used' }, headers: {} }, rProcUsed);
    const rProcNew = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '84742011', tinhTrang: 'moi' }, headers: {} }, rProcNew);
    const rProcOmit = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '84742011' }, headers: {} }, rProcOmit);
    const rProcNon84 = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '10011100' }, headers: {} }, rProcNon84);

    const baseProcs = listProcedures();
    check(
      '#3067 mục 5 /api/policy-procedures: danh sách mặc định giữ đúng 17 mục trong data/policy-procedures.json, ?code tìm được may-moc-da-qua-su-dung',
      rProcList._s === 200
        && rProcList._j?.total === 17
        && JSON.stringify(rProcList._j) === JSON.stringify({ total: baseProcs.length, procedures: baseProcs })
        && rProcCode._s === 200
        && rProcCode._j?.code === 'may-moc-da-qua-su-dung'
        && rProcCode._j?.ministry === 'BKHCN'
        && getProcedureByCode('may-moc-da-qua-su-dung')?.code === 'may-moc-da-qua-su-dung',
      { listTotal: rProcList._j?.total, codeStatus: rProcCode._s },
    );
    check(
      '#3067 mục 5 /api/policy-procedures?hs=84742011: phân tách used vs new vs omitted, và giữ nguyên mã ngoài Ch.84/85',
      rProcUsed._s === 200 && rProcUsed._j?.applicable === true
        && (rProcUsed._j?.procedures || []).some((p) => p.code === 'may-moc-da-qua-su-dung')
        && (rProcUsed._j?.legalBasis || []).includes('18/2019/QĐ-TTg')
        && (rProcUsed._j?.legalBasis || []).includes('02/2026/QĐ-TTg')
        && rProcNew._s === 200 && rProcNew._j?.applicable === false
        && !(rProcNew._j?.procedures || []).some((p) => p.code === 'may-moc-da-qua-su-dung')
        && rProcOmit._s === 200 && rProcOmit._j?.conditional === true
        && (rProcOmit._j?.procedures || []).some((p) => p.code === 'may-moc-da-qua-su-dung' && p.conditional === true)
        && rProcNon84._s === 200 && rProcNon84._j?.usedMachineryPolicy === undefined && rProcNon84._j?.conditional === undefined,
      { used: rProcUsed._j?.applicable, pNew: rProcNew._j?.applicable, omit: rProcOmit._j?.conditional, non84: Object.keys(rProcNon84._j || {}) },
    );

    const rTaxOmit = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '84742019', origin: 'CN' }, headers: {} }, rTaxOmit);
    const rTaxOmitGon = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '84742019', origin: 'CN', gon: '1' }, headers: {} }, rTaxOmitGon);
    const rTaxUsed = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '84742019', origin: 'CN', condition: 'used' }, headers: {} }, rTaxUsed);
    const rTaxUsedGon = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '84742019', origin: 'CN', tinhTrang: 'da_qua_su_dung', gon: '1' }, headers: {} }, rTaxUsedGon);
    const rTaxNew = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: '84742019', origin: 'CN', condition: 'new' }, headers: {} }, rTaxNew);

    check(
      '#3067 mục 5 /api/tax bỏ trống condition: byte-identical mặc định (không chèn usedMachineryPolicy / may-moc-da-qua-su-dung)',
      rTaxOmit._s === 200
        && JSON.stringify(rTaxOmit._j) === khachNhan('84742019', { origin: 'CN' })
        && rTaxOmit._j?.usedMachineryPolicy === undefined
        && !(rTaxOmit._j?.policyProcedures || []).some((p) => p.code === 'may-moc-da-qua-su-dung')
        && rTaxOmitGon._j?.usedMachineryPolicy === undefined,
    );
    check(
      '#3067 mục 5 /api/tax?hs=84742019&condition=used: bật usedMachineryPolicy, may-moc-da-qua-su-dung, QĐ 18/2019 + 02/2026 và giữ được ở gon=1',
      rTaxUsed._s === 200
        && rTaxUsed._j?.usedMachineryPolicy?.applicable === true
        && (rTaxUsed._j?.policyProcedures || []).some((p) => p.code === 'may-moc-da-qua-su-dung')
        && (rTaxUsed._j?.vanBanQuanLy || []).includes('18/2019/QĐ-TTg')
        && (rTaxUsed._j?.vanBanQuanLy || []).includes('02/2026/QĐ-TTg')
        && (rTaxUsed._j?.policyLines || []).some((l) => l.rule === 'USED_MACHINERY_QD18' && /18\/2019\/QĐ-TTg/.test(l.text) && /02\/2026\/QĐ-TTg/.test(l.text))
        && rTaxUsed.getHeader('Cache-Control') === 'no-store'
        && rTaxUsedGon._s === 200
        && rTaxUsedGon._j?.gon === true
        && rTaxUsedGon._j?.usedMachineryPolicy?.applicable === true
        && (rTaxUsedGon._j?.legalDocs || []).some((d) => d.code === '18/2019/QĐ-TTg')
        && (rTaxUsedGon._j?.legalDocs || []).some((d) => d.code === '02/2026/QĐ-TTg'),
      { usedPolicy: rTaxUsed._j?.usedMachineryPolicy?.applicable, gonDocs: (rTaxUsedGon._j?.legalDocs || []).map((d) => d.code) },
    );
    check(
      '#3067 mục 5 ca ngược /api/tax?hs=84742019&condition=new: miễn QĐ 18/2019, không gắn thủ tục máy cũ',
      rTaxNew._s === 200
        && rTaxNew._j?.usedMachineryPolicy?.inScope === true
        && rTaxNew._j?.usedMachineryPolicy?.applicable === false
        && rTaxNew._j?.usedMachineryPolicy?.condition === 'new'
        && !(rTaxNew._j?.policyProcedures || []).some((p) => p.code === 'may-moc-da-qua-su-dung')
        && !(rTaxNew._j?.policyLines || []).some((l) => l.rule === 'USED_MACHINERY_QD18'),
      rTaxNew._j?.usedMachineryPolicy,
    );

    const { suyDienTinhTrangMayQuaSuDungTuTen } = require('../lib/policy-procedures.js');
    check(
      '#3067 mục 5 / fb-3067-05 suyDienTinhTrangMayQuaSuDungTuTen: bắt cụm đã qua sử dụng / second-hand và chặn bẫy phủ định',
      suyDienTinhTrangMayQuaSuDungTuTen('trạm nghiền đá di động trên rơ moóc đã qua sử dụng') === 'used'
        && suyDienTinhTrangMayQuaSuDungTuTen('may nghien da qua su dung') === 'used'
        && suyDienTinhTrangMayQuaSuDungTuTen('Hydraulic press second-hand') === 'used'
        && suyDienTinhTrangMayQuaSuDungTuTen('máy nghiền đá mới chưa qua sử dụng') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('máy nghiền không phải đã qua sử dụng') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('máy mới hoàn toàn thay máy đã qua sử dụng') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('máy mới 100\u0025 thay thế máy đã qua sử dụng') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('máy mới 100') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('may moi 100 thay may da qua su dung') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('máy nghiền hàng mới nguyên kiện') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('may nghien hang moi da qua su dung') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('củ sạc điện thoại 5V') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('dụng cụ cầm tay bằng thép') === null
        && suyDienTinhTrangMayQuaSuDungTuTen('đá qua xử lý nhiệt') === null,
    );

    const rFb3067 = buildTaxLookup('84742019', {
      origin: 'CN',
      name: 'trạm nghiền đá di động trên rơ moóc đã qua sử dụng',
    });
    const rCh73Used = buildTaxLookup('73079910', {
      origin: 'CN',
      name: 'ống thép đã qua sử dụng',
    });
    const rCh73Plain = buildTaxLookup('73079910', { origin: 'CN' });
    const rExplicitNewWins = buildTaxLookup('84742019', {
      origin: 'CN',
      condition: 'new',
      name: 'trạm nghiền đá đã qua sử dụng',
    });
    check(
      '#3067 mục 5 (fb-3067-05): buildTaxLookup tự bắt "đã qua sử dụng" trong name Chương 84, giữ nguyên Chương 73 và ưu tiên condition=new tường minh',
      rFb3067.usedMachineryPolicy?.applicable === true
        && (rFb3067.vanBanQuanLy || []).includes('18/2019/QĐ-TTg')
        && (rFb3067.vanBanQuanLy || []).includes('02/2026/QĐ-TTg')
        && (rFb3067.policyLines || []).some((l) => l.rule === 'USED_MACHINERY_QD18')
        && JSON.stringify(rCh73Used.policyLines || []) === JSON.stringify(rCh73Plain.policyLines || [])
        && rCh73Used.usedMachineryPolicy === undefined
        && rExplicitNewWins.usedMachineryPolicy?.condition === 'new'
        && rExplicitNewWins.usedMachineryPolicy?.applicable === false,
      { fbPolicyLevel: rFb3067.policyLevel, fbDocs: rFb3067.vanBanQuanLy, ch73: rCh73Used.usedMachineryPolicy },
    );

    const r8414ByName = buildTaxLookup('84145199', { name: 'quat cong nghiep da qua su dung' });
    const r8414ByCond = buildTaxLookup('84145199', { condition: 'used' });
    const r8501ByName = buildTaxLookup('85013170', { name: 'may nghien da qua su dung' });
    const r8501ByCond = buildTaxLookup('85013170', { condition: 'used' });
    const r8414RulesName = (r8414ByName.policyLines || []).map((l) => l.rule);
    const r8414RulesCond = (r8414ByCond.policyLines || []).map((l) => l.rule);
    const r8501RulesName = (r8501ByName.policyLines || []).map((l) => l.rule);
    const r8501RulesCond = (r8501ByCond.policyLines || []).map((l) => l.rule);
    check(
      '#3067 mục 5 (P1): 84145199 và 85013170 suy diễn từ name không dấu giữ đúng thứ tự policyLines như condition=used',
      JSON.stringify(r8414RulesName) === JSON.stringify(r8414RulesCond)
        && JSON.stringify(r8501RulesName) === JSON.stringify(r8501RulesCond)
        && r8414ByName.policyLevel === r8414ByCond.policyLevel
        && r8501ByName.policyLevel === r8501ByCond.policyLevel,
      { r8414RulesName, r8414RulesCond, r8501RulesName, r8501RulesCond },
    );

    const { taxData: allTaxFor8485 } = require('../lib/data.js');
    const codes8485 = Object.keys(allTaxFor8485).filter((k) => /^(84|85)/.test(k)).sort();
    const orderMismatch8485 = [];
    for (const hs of codes8485) {
      const byName = buildTaxLookup(hs, { name: 'da qua su dung' });
      const byCond = buildTaxLookup(hs, { condition: 'used' });
      const aRules = (byName.policyLines || []).map((l) => l.rule);
      const bRules = (byCond.policyLines || []).map((l) => l.rule);
      if (JSON.stringify(aRules) !== JSON.stringify(bRules)) {
        orderMismatch8485.push({ hs, aRules, bRules });
      }
    }
    check(
      `#3067 mục 5 (P1): quét ${codes8485.length} mã Ch.84/85 — 0 sai lệch thứ tự policyLines giữa name "da qua su dung" và condition=used`,
      codes8485.length === 2212 && orderMismatch8485.length === 0,
      { total: codes8485.length, mismatch: orderMismatch8485.length, sample: orderMismatch8485.slice(0, 3) },
    );

    const rCh84SubPlain = buildTaxLookup('847420', { origin: 'CN' });
    const rCh84SubUsed = buildTaxLookup('847420', { origin: 'CN', name: 'may nghien da qua su dung' });
    const rCh84SubCond = buildTaxLookup('847420', { origin: 'CN', condition: 'used' });
    const rCh01Plain = buildTaxLookup('01012100', { origin: 'CN' });
    const rCh01Used = buildTaxLookup('01012100', { origin: 'CN', name: 'da qua su dung' });
    check(
      '#3067 mục 5: phân nhóm 6 số Ch.84 đồng bộ dòng con khi suy diễn máy cũ, và mã ngoài Ch.84/85 giữ nguyên byte-exact',
      rCh84SubPlain.usedMachineryPolicy === undefined
        && rCh84SubUsed.usedMachineryPolicy?.applicable === true
        && JSON.stringify(rCh84SubUsed.relatedHsCodes?.map((r) => [r.hsCode, r.policyLevel])) === JSON.stringify(rCh84SubCond.relatedHsCodes?.map((r) => [r.hsCode, r.policyLevel]))
        && JSON.stringify(rCh01Used) === JSON.stringify(rCh01Plain),
      { subUsed: rCh84SubUsed.usedMachineryPolicy?.applicable },
    );

    // #3226: /api/policy-procedures hỗ trợ ?gon=1|compact=1 và bảo toàn byte-identical khi tắt
    const rProc8414Full = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '84145199' }, headers: {} }, rProc8414Full);
    const rProc8414Gon0 = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '84145199', compact: '0', gon: '1' }, headers: {} }, rProc8414Gon0);
    const rProc8414Gon1 = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '84145199', gon: '1' }, headers: {} }, rProc8414Gon1);
    const rProcCodeGon = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', code: 'may-moc-da-qua-su-dung', compact: '1' }, headers: {} }, rProcCodeGon);
    const rProcListGon = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', gon: '1' }, headers: {} }, rProcListGon);

    const rProcChatLuong = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', code: 'chat-luong', gon: '1' }, headers: {} }, rProcChatLuong);

    const len8414Full = JSON.stringify(rProc8414Full._j).length;
    const len8414Gon = JSON.stringify(rProc8414Gon1._j).length;
    const lenListGon = JSON.stringify(rProcListGon._j).length;
    const cl8414 = (rProc8414Gon1._j?.procedures || []).find((p) => p.code === 'chat-luong');
    check(
      `#3226 /api/policy-procedures?hs=84145199&gon=1: rút gọn (${len8414Full} -> ${len8414Gon} <= 5.200), giữ exemptions + legalBasis đầy đủ + notes và ?compact=0&gon=1 khớp từng byte mặc định`,
      rProc8414Full._s === 200
        && JSON.stringify(rProc8414Gon0._j) === JSON.stringify(rProc8414Full._j)
        && rProc8414Gon1._s === 200
        && rProc8414Gon1._j?.gon === true
        && rProc8414Gon1._j?.conditional === true
        && Array.isArray(rProc8414Gon1._j?.legalBasis)
        && rProc8414Gon1._j.legalBasis.length > 0
        && Array.isArray(cl8414?.exemptions) && cl8414.exemptions.length === 3
        && cl8414.exemptions.some((e) => e.includes('Rủi ro thấp'))
        && cl8414.exemptions.some((e) => e.includes('Rủi ro trung bình'))
        && /TT 125\/2026\/TT-BCA/.test(String(cl8414?.legalBasis || ''))
        && /132\/2008\/NĐ-CP/.test(String(cl8414?.legalBasis || ''))
        && /Điều 86 NĐ 37\/2026/.test(String(cl8414?.notes || ''))
        && len8414Gon <= 5200
        && typeof rProc8414Gon1._j?.chiTietDayDu === 'string'
        && rProc8414Gon1._j.chiTietDayDu.includes('hs=84145199')
        && rProcCodeGon._s === 200
        && rProcCodeGon._j?.gon === true
        && JSON.stringify(rProcCodeGon._j).length <= 3000
        && rProcChatLuong._s === 200
        && Array.isArray(rProcChatLuong._j?.exemptions) && rProcChatLuong._j.exemptions.length === 3
        && /Điều 86 NĐ 37\/2026/.test(String(rProcChatLuong._j?.notes || ''))
        && /132\/2008\/NĐ-CP/.test(String(rProcChatLuong._j?.legalBasis || ''))
        && rProcListGon._s === 200
        && rProcListGon._j?.gon === true
        && rProcListGon._j?.total === 17
        && lenListGon <= 4500,
      { len8414Full, len8414Gon, clLegalLen: cl8414?.legalBasis?.length, clExemptions: cl8414?.exemptions?.length, codeLen: JSON.stringify(rProcCodeGon._j).length, lenListGon },
    );

    // #3233 (G4): mọi mã HS8 mức BLOCKING phải có ít nhất 1 thủ tục chuyên ngành trên cả buildTaxLookup & /api/policy-procedures
    const gpChuyenNganh = getProcedureByCode('giay-phep-nhap-khau');
    const gpLuuHanh = getProcedureByCode('giay-phep-luu-hanh');
    const camNk = getProcedureByCode('cam-nhap-khau');
    const listCodes = listProcedures().map((p) => p.code);
    check(
      '#3233 (G4) 3 mẫu thủ tục bổ sung: nằm trong data/policy-procedures.json (17 mục), truy cập qua getProcedureByCode & listProcedures, đúng labelShort/severity và sạch ghi chú hạn ngạch',
      listProcedures().length === 17
        && listCodes.includes('giay-phep-nhap-khau')
        && listCodes.includes('giay-phep-luu-hanh')
        && listCodes.includes('cam-nhap-khau')
        && !listCodes.includes('may-moc-da-qua-su-dung')
        && gpChuyenNganh?.code === 'giay-phep-nhap-khau'
        && gpChuyenNganh?.labelShort === 'GP'
        && gpChuyenNganh?.severity === 'HIGH'
        && !/muối|trứng|đường|hạn ngạch|quota/i.test(JSON.stringify(gpChuyenNganh))
        && gpLuuHanh?.code === 'giay-phep-luu-hanh'
        && gpLuuHanh?.labelShort === 'GP'
        && gpLuuHanh?.ministry === 'BYT'
        && gpLuuHanh?.severity === 'HIGH'
        && camNk?.code === 'cam-nhap-khau'
        && camNk?.labelShort === 'Cấm NK'
        && camNk?.severity === 'CRITICAL',
      { listCount: listProcedures().length, gpChuyenNganh: gpChuyenNganh?.code, gpLuuHanh: gpLuuHanh?.code, camNk: camNk?.code },
    );

    const rProc6404 = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '64041190' }, headers: {} }, rProc6404);
    const rProc6404Gon = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/policy-procedures', query: { resource: 'policy_procedures', hs: '64041190', gon: '1' }, headers: {} }, rProc6404Gon);
    const lk6404 = buildTaxLookup('64041190', { origin: 'CN' });
    // Neo ngày: dòng giấy phép của mã gạo lấy từ 08/2023/TT-BCT, hết hiệu lực từ 01/01/2027.
    const dongHo1006 = Date.now; Date.now = () => Date.parse('2026-12-24T05:00:00Z');
    const lk1006 = buildTaxLookup('10063050', { origin: 'CN' });
    Date.now = dongHo1006;
    const lk2811 = buildTaxLookup('28111200', { origin: 'CN' });
    const lk9301 = buildTaxLookup('93011000', { origin: 'CN' });
    const codes1006 = (lk1006.policyProcedures || []).map((p) => p.code);
    const codes2811 = (lk2811.policyProcedures || []).map((p) => p.code);
    const codes9301 = (lk9301.policyProcedures || []).map((p) => p.code);

    check(
      '#3233 (G4) ca mẫu 64041190, 10063050, 28111200, 93011000 và /api/policy-procedures?hs=64041190(&gon=1)',
      lk6404.policyLevel === 'BLOCKING'
        && (lk6404.policyProcedures || []).some((p) => p.code === 'chat-luong' && /33\/2026\/TT-BCT/.test(String(p.matchedRaw || '')))
        && rProc6404._s === 200
        && (rProc6404._j?.procedures || []).some((p) => p.code === 'chat-luong' && /33\/2026\/TT-BCT/.test(String(p.matchedRaw || '')))
        && rProc6404Gon._s === 200
        && rProc6404Gon._j?.gon === true
        && (rProc6404Gon._j?.procedures || []).some((p) => p.code === 'chat-luong' && /33\/2026\/TT-BCT/.test(String(p.matchedRaw || '')))
        && codes1006.includes('attp')
        // Không đòi thẻ giấy phép nhập ở gạo: Phụ lục III 08/2023/TT-BCT là danh mục xuất khẩu; thẻ ấy thử ở 24011010 bên dưới.
        && codes1006.includes('kiem-dich-thuc-vat')
        && codes2811.includes('hoa-chat')
        && codes9301.includes('cam-nhap-khau'),
      {
        p6404: (lk6404.policyProcedures || []).map((p) => ({ code: p.code, matchedRaw: p.matchedRaw })),
        p6404Api: (rProc6404._j?.procedures || []).map((p) => p.code),
        p6404Gon: (rProc6404Gon._j?.procedures || []).map((p) => p.code),
        codes1006,
        codes2811,
        codes9301,
      },
    );

    const { taxData: allTaxRows } = require('../lib/data.js');
    const allHs8 = Object.keys(allTaxRows).sort();
    const M15_M23_ONLY_16 = [
      '26202100', '26206000', '26209100', '28521090', '29038100', '29038200',
      '29081100', '29081900', '29104000', '29105000', '29189100', '29201100',
      '29241210', '29241220', '29252100', '29308000',
    ].sort();
    let totalBlockingScan = 0;
    const emptyLookupList = [];
    const emptyHelperList = [];
    const thuanCamSuDung = new Set();
    let tobaccoDuocScan = 0;
    let ch49DupScan = 0;
    let leaf6Total = 0;
    let leaf6Mismatch = 0;
    for (const hs8 of allHs8) {
      const lk = buildTaxLookup(hs8, { origin: 'CN' });
      const procs = lk.policyProcedures || [];
      const codes = procs.map((p) => p.code);
      if (procs.some((p) => p.code === 'duoc' && /thuốc\s*l[áà](?![\p{L}\p{N}])/iu.test(String(p.matchedRaw || '')))) {
        tobaccoDuocScan += 1;
      }
      if (hs8.startsWith('49') && codes.includes('giay-phep-nhap-khau') && codes.includes('giai-tri')) {
        ch49DupScan += 1;
      }
      if (hs8.endsWith('00')) {
        const hs6 = hs8.slice(0, 6);
        const lk6 = buildTaxLookup(hs6, { origin: 'CN' });
        if (lk6.found) {
          leaf6Total += 1;
          const a = (lk6.policyProcedures || []).map((p) => p.code);
          const b = getProceduresForHs(hs6).map((p) => p.code);
          if (JSON.stringify(a) !== JSON.stringify(b)) leaf6Mismatch += 1;
        }
      }
      if (lk.policyLevel !== 'BLOCKING') continue;
      totalBlockingScan += 1;
      if (lk.policyLines.filter((l) => l.level === 'BLOCKING').every((l) => /01\/2024\/TT-BNNPTNT\s+M(?:15|23)\b/i.test(`${l.text} ${l.soHieu || ''}`))) thuanCamSuDung.add(hs8);
      if (!Array.isArray(lk.policyProcedures) || lk.policyProcedures.length === 0) {
        emptyLookupList.push(hs8);
      }
      if (getProceduresForHs(hs8).length === 0) {
        emptyHelperList.push(hs8);
      }
    }
    const lk2401 = buildTaxLookup('24011010', { origin: 'CN' });
    const lk8422 = buildTaxLookup('84224000', { origin: 'CN' });
    const lk4901 = buildTaxLookup('49019100', { origin: 'CN' });
    const lk8443 = buildTaxLookup('84431100', { origin: 'CN' });
    const codes2401 = (lk2401.policyProcedures || []).map((p) => p.code);
    const codes8422 = (lk8422.policyProcedures || []).map((p) => p.code);
    const codes4901 = (lk4901.policyProcedures || []).map((p) => p.code);
    const codes8443 = (lk8443.policyProcedures || []).map((p) => p.code);
    const l6_100119 = buildTaxLookup('100119', { origin: 'CN' });
    const l6_490300 = buildTaxLookup('490300', { origin: 'CN' });
    check(
      '#3233 (G4) thuốc lá không nhầm duoc (0/41), Ch.49 PL2 22/2018/TT-BTTTT không trùng giay-phep-nhap-khau (0), lá 6 số khớp buildTaxLookup (100119/490300 + toàn biểu)',
      tobaccoDuocScan === 0
        && codes2401.includes('giay-phep-nhap-khau') && !codes2401.includes('duoc')
        && codes8422.includes('giay-phep-nhap-khau') && !codes8422.includes('duoc')
        && ch49DupScan === 0
        && codes4901.includes('giai-tri') && !codes4901.includes('giay-phep-nhap-khau')
        && codes8443.includes('giay-phep-nhap-khau') && !codes8443.includes('giai-tri')
        && leaf6Total > 0 && leaf6Mismatch === 0
        && JSON.stringify((l6_100119.policyProcedures || []).map((p) => p.code)) === JSON.stringify(getProceduresForHs('100119').map((p) => p.code))
        && JSON.stringify((l6_490300.policyProcedures || []).map((p) => p.code)) === JSON.stringify(getProceduresForHs('490300').map((p) => p.code)),
      { tobaccoDuocScan, codes2401, codes8422, ch49DupScan, codes4901, codes8443, leaf6Total, leaf6Mismatch },
    );
    check(
      `#3233 (G4) quét toàn biểu ${allHs8.length} mã: ${emptyLookupList.length} mã rỗng thủ tục đều thuần M15/M23 (cấm sử dụng chất), 0 / ${totalBlockingScan - emptyLookupList.length} mã BLOCKING còn lại bị rỗng; mã đã biết còn thuần thì vẫn rỗng`,
      allHs8.length === 11871
        && totalBlockingScan > 0 // số mã chặn đổi theo mỗi lần đồng bộ sổ văn bản nên không ghim; từng luật có ca riêng ở test-danh-muc-doi-chieu
        && emptyLookupList.length > 0
        && [emptyLookupList, emptyHelperList].every((ds) => ds.every((hs) => thuanCamSuDung.has(hs)) && M15_M23_ONLY_16.every((hs) => ds.includes(hs) || !thuanCamSuDung.has(hs))),
      { totalHs: allHs8.length, totalBlockingScan, emptyLookupList, emptyHelperList },
    );
  }

  // ── 7. #3219: bản gọn giữ warningVi cặp nhầm, tách docCodesThayThe + partialRepeals, gắn chuaDoiChieu (L6) ──
  {
    const gSearchConf = mapSearchPayloadGon({
      keyword: 'pcb trong',
      total: 1,
      results: [{ hsCode: '85340010', nameVi: 'Mạch in', relatedHsCodes: [] }],
      confusionAlerts: [
        {
          id: 'BM-01',
          nameVi: 'PCB trống vs PCBA',
          correctHs: ['85340010'],
          declaredHs: ['85423100'],
          essenceTestVi: 'Mạch in CHƯA GẮN linh kiện (8534) hay mạch tích hợp (8542)',
          warningVi: 'Khai 8542 hoặc 8537 cho PCB trống → rủi ro ấn định mã 8534',
        },
        {
          id: 'BM-DUP',
          nameVi: 'Trung cảnh báo',
          essenceTestVi: 'Cùng nội dung phân biệt',
          warningVi: 'Cùng nội dung phân biệt',
        },
        {
          id: 'BM-NO-ESS',
          nameVi: 'Chỉ warningVi',
          warningVi: 'X'.repeat(210),
        },
      ],
    });
    const a0 = gSearchConf.confusionAlerts[0];
    const a1 = gSearchConf.confusionAlerts[1];
    const a2 = gSearchConf.confusionAlerts[2];
    check(
      '#3219 mapSearchPayloadGon: giữ warningVi khi có essenceTestVi, bỏ nếu trùng nguyên văn, giữ nguyên khi không có essenceTestVi',
      Boolean(a0?.essenceTestVi)
        && a0?.warningVi === 'Khai 8542 hoặc 8537 cho PCB trống → rủi ro ấn định mã 8534'
        && a1?.essenceTestVi === 'Cùng nội dung phân biệt'
        && a1?.warningVi === undefined
        && a2?.warningVi === 'X'.repeat(210),
      gSearchConf.confusionAlerts,
    );

    const g6404 = buildTaxLookup('64041990', { origin: 'CN', gon: true });
    const pl012021 = (g6404.policyLines || []).find((l) => l.rule === 'CS_VB_HET_HIEU_LUC');
    const doc012021 = (g6404.legalDocs || []).find((d) => d.code === '01/2021/TT-BLĐTBXH');
    check(
      '#3219 policyLines 64041990: tách docCodes=[01/2021/TT-BLĐTBXH] và docCodesThayThe=[16/2026/TT-BNV]; legalDocs bản hết toàn bộ vẫn giữ replacedBy',
      Boolean(pl012021)
        && Array.isArray(pl012021.docCodes)
        && pl012021.docCodes.includes('01/2021/TT-BLĐTBXH')
        && !pl012021.docCodes.includes('16/2026/TT-BNV')
        && JSON.stringify(pl012021.docCodesThayThe) === JSON.stringify(['16/2026/TT-BNV'])
        && JSON.stringify(doc012021?.replacedBy) === JSON.stringify(['16/2026/TT-BNV'])
        && doc012021?.partialRepeals === undefined,
      { pl012021, doc012021 },
    );

    const g8536 = buildTaxLookup('85365099', { origin: 'CN', gon: true });
    const plThay = (g8536.policyLines || []).find((l) => l.rule === 'CS_CAN_CU_DA_THAY');
    const plBorder = (g8536.policyLines || []).find((l) => l.rule === 'BORDER_RESIDENT_LIST');
    const doc1182 = (g8536.legalDocs || []).find((d) => d.code === '1182/QĐ-BCT');
    const doc33 = (g8536.legalDocs || []).find((d) => d.code === '33/2026/TT-BCT');
    check(
      '#3219 policyLines & legalDocs 85365099: tách docCodes=[1182/QĐ-BCT] khỏi docCodesThayThe=[33/2026/TT-BCT]; 1182/QĐ-BCT tách partialRepeals và không gắn sai replacedBy toàn bộ',
      Boolean(plThay)
        && (plThay.docCodes || []).includes('1182/QĐ-BCT')
        && !(plThay.docCodes || []).includes('33/2026/TT-BCT')
        && JSON.stringify(plThay.docCodesThayThe) === JSON.stringify(['33/2026/TT-BCT'])
        && plBorder?.docCodesThayThe === undefined
        && doc1182?.status === 'HET_HIEU_LUC_MOT_PHAN'
        && doc1182?.replacedBy === undefined
        && Array.isArray(doc1182?.partialRepeals)
        && doc1182.partialRepeals.some((p) => p.code === '28/2026/TT-BCT' && p.relation === 'bai_bo' && /Phụ lục 2/i.test(p.scopeVi || ''))
        && doc1182.partialRepeals.some((p) => p.code === '1725/QĐ-BCT' && p.relation === 'thay_the' && /Phụ lục II/i.test(p.scopeVi || ''))
        && doc33?.partialRepeals === undefined,
      { plThay, doc1182 },
    );

    const g8415 = buildTaxLookup('84151090', { origin: 'CN', gon: true });
    const pl31 = (g8415.policyLines || []).find((l) => (l.docCodes || []).includes('31/2026/QĐ-TTg'));
    const full1701 = buildTaxLookup('17011200', { origin: 'CN' });
    const coBang01ChuaDoiChieu = (full1701.hsListings || []).some((l) => l.soHieu === '01/2024/TT-BNNPTNT' && l.table?.verified === false);
    const pl01 = (buildTaxLookup('17011200', { origin: 'CN', gon: true }).policyLines || []).find((l) => (l.docCodes || []).includes('01/2024/TT-BNNPTNT'));
    const pl48 = (g8415.policyLines || []).find((l) => (l.docCodes || []).includes('48/2026/TT-BCT'));
    const plUsed = (g6404.policyLines || []).find((l) => l.rule === 'USED_GOODS_ONLY');
    const gChuaDoiChieuDonVi = mapTaxPayloadGon({
      found: true,
      hsCode: '17011200',
      hsListings: [{ soHieu: '01/2024/TT-BNNPTNT', loaiTacDong: 'KIEM_DICH_THUC_VAT', match: { level: 'HS8', code: '17011200' }, table: { verified: false } }],
      policyLines: [{ source: 'oz-wiki-plhq', soHieu: '01/2024/TT-BNNPTNT', rule: 'LISTING_KIEM_DICH_THUC_VAT', level: 'BLOCKING', text: 'Phải kiểm dịch thực vật — 01/2024/TT-BNNPTNT' }],
    });
    check(
      '#3219 policyLines (L6): gắn chuaDoiChieu=true khi table.verified=false, không gắn khi đã xác minh (31/2026/QĐ-TTg, 48/2026/TT-BCT, hoặc bảng đã đối chiếu) hay dòng cs thường',
      (coBang01ChuaDoiChieu ? pl01?.chuaDoiChieu === true : Boolean(pl01) && pl01.chuaDoiChieu === undefined)
        && gChuaDoiChieuDonVi.policyLines?.[0]?.chuaDoiChieu === true
        && pl31 && pl31.chuaDoiChieu === undefined && pl48?.chuaDoiChieu === undefined && plUsed?.chuaDoiChieu === undefined,
      { pl01, pl31, pl48, plUsed, coBang01ChuaDoiChieu, gChuaDoiChieuDonVi: gChuaDoiChieuDonVi.policyLines?.[0] },
    );

    // Kiểm tải ReDoS (~40.000 từ lặp trong text chính sách) < 2000ms
    const t0 = Date.now();
    const gReDoS = mapTaxPayloadGon({
      found: true,
      hsCode: '85365099',
      policyLines: [{ text: `${'01/2021/TT-BLĐTBXH đã hết hiệu lực, '.repeat(2000)} thay bởi ${'16/2026/TT-BNV '.repeat(2000)}`, level: 'INFO', rule: 'CS_VB_HET_HIEU_LUC' }],
    });
    const redosMs = Date.now() - t0;
    check(
      `#3219 ReDoS: mapTaxPayloadGon trên ~40.000 từ xong dưới 2.000 ms (đo ${redosMs}ms)`,
      redosMs < 2000 && gReDoS?.gon === true && (gReDoS.policyLines?.[0]?.docCodesThayThe || []).includes('16/2026/TT-BNV'),
      { redosMs, line: gReDoS?.policyLines?.[0] },
    );
  }
} finally {
  llmTier.callLLMJson = origCallLLMJson;
  console.error = origConsoleError;
  console.warn = origConsoleWarn;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
