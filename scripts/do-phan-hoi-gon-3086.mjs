#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #3086: Kịch bản đo 30 lời gọi Trước / Sau cho hình dạng phản hồi gọn (`gon=1` / `compact=1`)
 * trên 5 điểm vào mô hình gọi nhiều: `search` (6), `tax` (6), `tree` (6), `classify` (6), `describe` (6).
 *
 * - 0 mạng, 0 LLM thật (mock tất định cho `llmTier.callLLMJson`, khôi phục sạch sau khi chạy).
 * - In 2 bảng Markdown (Đo trước + Trước vs Sau), tuyệt đối không dùng ký tự phần trăm ASCII.
 * - Hỗ trợ `--json` để xuất JSON phục vụ kiểm toán.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wantJson = process.argv.includes('--json');

// Lưu và cô lập biến môi trường để 0 mạng, 0 DB, 0 log đĩa, 0 crosscheck phụ.
const savedEnv = {
  HS_API_TOKEN: process.env.HS_API_TOKEN,
  HS_SERVICE_TOKENS: process.env.HS_SERVICE_TOKENS,
  HS_CLASSIFY_CROSSCHECK: process.env.HS_CLASSIFY_CROSSCHECK,
  HS_ACCESS_LOG: process.env.HS_ACCESS_LOG,
  HS_DATABASE_URL: process.env.HS_DATABASE_URL,
  ZAI_API_KEY: process.env.ZAI_API_KEY,
  MIC_OFF: process.env.MIC_OFF,
};
delete process.env.HS_API_TOKEN;
process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong-3086';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
process.env.MIC_OFF = '1';
delete process.env.HS_DATABASE_URL;
delete process.env.ZAI_API_KEY;

const searchHandler = require('../api/search.js');
const taxHandler = require('../api/tax.js');
const datasetHandler = require('../api/dataset.js');
const llmTier = require('../lib/llm-tier.js');
const { normalizeDocCode } = require('../lib/legal-docs.js');

const origCallLLMJson = llmTier.callLLMJson;
const origConsoleError = console.error;
const origConsoleWarn = console.warn;

// Cài móc mock LLM TRƯỚC khi require api/classify.js (lib/classify.js destructure callLLMJson lúc nạp).
let activeClassifyCase = null;
let activeDescribeCase = null;
llmTier.callLLMJson = async (system) => {
  const sys = String(system || '');
  if (activeDescribeCase) {
    return { model: 'stub-describe', provider: 'stub', json: { declaration: activeDescribeCase.mockDecl } };
  }
  const c = activeClassifyCase || CLASSIFY_CASES[0];
  if (sys.startsWith('VÒNG 1')) return { provider: 'stub', model: 'stub', json: JSON.parse(JSON.stringify(c.r1)) };
  if (sys.startsWith('VÒNG 2')) return { provider: 'stub', model: 'stub', json: JSON.parse(JSON.stringify(c.r2)) };
  if (sys.includes('mã HS 4 số')) return { provider: 'stub', model: 'stub', json: { headings: c.headings } };
  if (sys.includes('DỮ KIỆN HÀNG HÓA')) return { provider: 'stub', model: 'stub', json: { tenHangVi: c.body.tenHang, banChat: c.body.congDung } };
  return { provider: 'stub', model: 'stub', json: JSON.parse(JSON.stringify(c.gir)) };
};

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

function stripVolatile(val) {
  if (Array.isArray(val)) return val.map(stripVolatile);
  if (val && typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val)) {
      if (k === 'ms' || k === 'phases' || k === 'llmTungVong' || /Ms$/.test(k)) continue;
      out[k] = stripVolatile(val[k]);
    }
    return out;
  }
  return val;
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

function fmtNum(n) {
  return Number(n || 0).toLocaleString('en-US').replace(/,/g, '.');
}

function fmtTyLeGiam(truoc, sau) {
  if (!truoc || truoc <= 0) return '0,0 phan tram (x1,00)';
  const giam = ((truoc - sau) * 100) / truoc;
  const tiSo = sau / truoc;
  return `${giam.toFixed(1).replace('.', ',')} phan tram (x${tiSo.toFixed(2).replace('.', ',')})`;
}

function jsonLen(v) {
  if (v === undefined || v === null) return 0;
  return JSON.stringify(v).length;
}

/** Ước lượng 4 nguồn phình chính trên phản hồi mặc định (ký tự). */
function phanTichNguonPhinh(endpoint, body) {
  if (!body || typeof body !== 'object') {
    return { duongDanLap: 0, khoiChungLap: 0, truongAiChuaKiem: 0, vanBanLap: 0 };
  }
  let duongDanLap = 0;
  let khoiChungLap = 0;
  let truongAiChuaKiem = 0;
  let vanBanLap = 0;

  if (endpoint === 'search') {
    const items = Array.isArray(body.results) ? body.results : [];
    const seenTt = new Set();
    const seenVat = new Set();
    for (const it of items) {
      if (it?.breadcrumb) {
        duongDanLap += jsonLen(it.breadcrumb.levels);
        if (typeof it.breadcrumb.trail === 'string' && it.breadcrumb.trail.length > 120) {
          duongDanLap += Math.max(0, it.breadcrumb.trail.length - 120);
        }
        truongAiChuaKiem += jsonLen(it.breadcrumb.scopeVi)
          + jsonLen(it.breadcrumb.excludesVi)
          + jsonLen(it.breadcrumb.nguonLoaiTruong)
          + jsonLen(it.breadcrumb.ghiChuNguonLoai);
      }
      if (it?.tradeTerm) {
        const id = it.tradeTerm.entryId || it.tradeTerm.titleVi;
        if (seenTt.has(id)) khoiChungLap += jsonLen(it.tradeTerm);
        else {
          seenTt.add(id);
          khoiChungLap += jsonLen(it.tradeTerm.matchedTerms);
        }
      }
      if (it?.vatReduction) {
        const k = JSON.stringify(it.vatReduction);
        if (seenVat.has(k)) khoiChungLap += k.length;
        else seenVat.add(k);
      }
    }
    vanBanLap += Math.max(0, jsonLen(body.confusionAlerts) - 1000) + Math.max(0, jsonLen(body.avoidedCodes) - 600);
  } else if (endpoint === 'tax') {
    duongDanLap += jsonLen(body.treePath)
      + jsonLen(body.siblingHsCodes)
      + jsonLen(body.siblingGroupCodes)
      + jsonLen(body.breadcrumb?.levels)
      + jsonLen(body.breadcrumb?.trail)
      + jsonLen(body.breadcrumb?.duongDanNguyenVan?.en);
    khoiChungLap += jsonLen(body.discriminatingFeatures)
      + jsonLen(body.canCuChiTiet)
      + jsonLen(body.taxAcftaChina)
      + jsonLen(body.policyProcedures);
    truongAiChuaKiem += jsonLen(body.breadcrumb?.scopeVi)
      + jsonLen(body.breadcrumb?.excludesVi)
      + jsonLen(body.breadcrumb?.nguonLoaiTruong)
      + jsonLen(body.breadcrumb?.ghiChuNguonLoai)
      + (body.warnings?.enrichmentSource === 'gemini' ? jsonLen(body.warnings) : 0);
    vanBanLap += jsonLen(body.legalBasisRegistry)
      + jsonLen(body.policyBasisReview)
      + Math.max(0, jsonLen(body.hsListings) - 600)
      + Math.max(0, jsonLen(body.policyLines) - 800);
  } else if (endpoint === 'tree') {
    const hasCon = Array.isArray(body.con) && body.con.length > 0;
    if (hasCon) duongDanLap += jsonLen(body.anhEm);
    khoiChungLap += jsonLen(body.nguon) + jsonLen(body.ghiChu);
    if (body.ghiChu && String(body.ghiChu).includes('AI_CHUA_KIEM')) {
      truongAiChuaKiem += jsonLen(body.ghiChu);
    }
    vanBanLap += jsonLen(body.phaiDoc);
  } else if (endpoint === 'classify') {
    duongDanLap += jsonLen(body.candidates) + jsonLen(body.rankingSignals);
    khoiChungLap += jsonLen(body.soTay)
      + jsonLen(body.missing)
      + jsonLen(body.missingStructured)
      + jsonLen(body.phases)
      + jsonLen(body.attrs)
      + jsonLen(body.queryUnderstanding);
    truongAiChuaKiem += jsonLen(body.explanatoryNote);
    vanBanLap += jsonLen(body.canCuPhapLy?.dieuKhoan);
  } else if (endpoint === 'describe') {
    duongDanLap += jsonLen(body.descriptionMeta?.fullText);
    khoiChungLap += jsonLen(body.compliance?.chapterFields)
      + jsonLen(body.compliance?.fieldSpec)
      + jsonLen(body.attributesUsed)
      + jsonLen(body.contextUsed);
    truongAiChuaKiem += 0;
    vanBanLap += jsonLen(body.trademarkRisk?.legalBasis)
      + jsonLen(body.trademarkRisk?.disclaimer)
      + jsonLen(body.compliance?.legalReferences);
  }

  return { duongDanLap, khoiChungLap, truongAiChuaKiem, vanBanLap };
}

function kiemHopDongGon(endpoint, fullBody, gonBody) {
  if (!gonBody || typeof gonBody !== 'object') return false;
  if (endpoint === 'search') {
    if (gonBody.gon !== true || gonBody.keyword !== fullBody.keyword || gonBody.total !== fullBody.total) return false;
    if (!Array.isArray(gonBody.results) || gonBody.results.length !== (fullBody.results || []).length) return false;
    return gonBody.results.every((it, idx) => {
      const orig = fullBody.results[idx];
      return it.hsCode === orig.hsCode
        && it.taxNkPreferential === orig.taxNkPreferential
        && it.taxAcfta === orig.taxAcfta
        && it.taxVat === orig.taxVat
        && it.hasPolicyWarning === orig.hasPolicyWarning
        && (!orig.breadcrumb || typeof it.breadcrumb?.trailVi === 'string');
    });
  }
  if (endpoint === 'tax') {
    if (gonBody.gon !== true || gonBody.found !== true) return false;
    if (gonBody.hsCode !== fullBody.hsCode || gonBody.taxNkPreferential !== fullBody.taxNkPreferential) return false;
    if (gonBody.taxVat !== fullBody.taxVat || gonBody.taxAcfta !== fullBody.taxAcfta) return false;
    if (gonBody.policyLevel !== fullBody.policyLevel || gonBody.hasPolicyWarning !== fullBody.hasPolicyWarning) return false;
    if (fullBody.tariffQuota && !gonBody.tariffQuota) return false;
    if (fullBody.acfta?.forOrigin && gonBody.acfta?.forOrigin?.eligible !== fullBody.acfta.forOrigin.eligible) return false;
    if (fullBody.fta?.totNhat && gonBody.fta?.totNhat?.rate !== fullBody.fta.totNhat.rate) return false;
    if (fullBody.canCu && !gonBody.canCu) return false;
    if ((fullBody.policyLines || []).length !== (gonBody.policyLines || []).length) return false;
    return Array.isArray(gonBody.legalDocs);
  }
  if (endpoint === 'tree') {
    if (gonBody.found !== true || gonBody.compact !== true || gonBody.hs !== fullBody.hs) return false;
    if (gonBody.phaiDoc !== undefined || gonBody.nguon !== undefined || gonBody.ghiChu !== undefined) return false;
    if (!gonBody.nut || !Array.isArray(gonBody.duongDan) || !Array.isArray(gonBody.con)) return false;
    if ((fullBody.con || []).length > 0 && gonBody.anhEm !== undefined) return false;
    return gonBody.con.length === (fullBody.con || []).length;
  }
  if (endpoint === 'classify') {
    if (gonBody.gon !== true || gonBody.status !== fullBody.status) return false;
    if (fullBody.llmError || !Array.isArray(fullBody.results) || fullBody.results.length === 0) return false;
    if (laMaChac(fullBody) !== laMaChac(gonBody)) return false;
    if (gonBody.canCuPhapLy?.trangThai !== fullBody.canCuPhapLy?.trangThai) return false;
    if (gonBody.nextAction?.type !== fullBody.nextAction?.type) return false;
    if (JSON.stringify(gonBody.results) !== JSON.stringify(fullBody.results)) return false;
    if ((fullBody.nextAction?.questions || []).length !== (gonBody.nextAction?.questions || []).length) return false;
    if (Array.isArray(fullBody.usage) && !Array.isArray(gonBody.usage)) return false;
    if (!Array.isArray(fullBody.usage) && gonBody.usage !== undefined) return false;
    return gonBody.soTay === undefined && gonBody.explanatoryNote === undefined;
  }
  if (endpoint === 'describe') {
    if (gonBody.gon !== true || fullBody.degraded === true || gonBody.customsDescription !== fullBody.customsDescription) return false;
    if (gonBody.hsCode !== (fullBody.hsCode || fullBody.contextUsed?.hsCode)) return false;
    if (!gonBody.declaration || !gonBody.compliance || !gonBody.descriptionMeta) return false;
    if (gonBody.compliance.level !== fullBody.compliance.level || gonBody.compliance.score !== fullBody.compliance.score) return false;
    if (gonBody.trademarkRisk?.matched !== fullBody.trademarkRisk?.matched) return false;
    if (Array.isArray(fullBody.usage) && !Array.isArray(gonBody.usage)) return false;
    if (!Array.isArray(fullBody.usage) && gonBody.usage !== undefined) return false;
    return gonBody.compliance.chapterFields === undefined;
  }
  return false;
}

function demTrungVanBan(taxGon) {
  const docs = Array.isArray(taxGon?.legalDocs) ? taxGon.legalDocs : [];
  const seen = new Set();
  let dupes = 0;
  for (const d of docs) {
    const k = normalizeDocCode(d?.code || '') || String(d?.code || '').trim().toUpperCase();
    if (!k) continue;
    if (seen.has(k)) dupes += 1;
    else seen.add(k);
  }
  return dupes;
}

// ── Danh sách 30 lời gọi (6 search + 6 tax + 6 tree + 6 classify + 6 describe) ──
const SEARCH_CASES = [
  { id: 'S1', nguon: '#2824', q: 'bộ chuyển mạch thyristor bù công suất phản kháng' },
  { id: 'S2', nguon: '#2957', q: 'phụ kiện nối ống bằng thép không đúc' },
  { id: 'S3', nguon: '#3020', q: 'bóng đèn led chiếu sáng trong nhà' },
  { id: 'S4', nguon: '#3020', q: 'máy khoan cầm tay dùng điện' },
  { id: 'S5', nguon: '#3072', q: 'tấm thép làm khuôn nhựa' },
  { id: 'S6', nguon: '#3020', q: 'bàn phím máy tính có dây' },
];

const TAX_CASES = [
  { id: 'T1', nguon: '#2824', hs: '85365099', origin: 'CN' },
  { id: 'T2', nguon: '#2776', hs: '94052190', origin: 'CN' },
  { id: 'T3', nguon: '#3020', hs: '85395290', origin: 'CN' },
  { id: 'T4', nguon: '#279', hs: '17011200', origin: 'CN' },
  { id: 'T5', nguon: '#2957', hs: '73079990', origin: 'CN' },
  { id: 'T6', nguon: '#2792', hs: '39209939', origin: 'CN' },
];

const TREE_CASES = [
  { id: 'R1', nguon: '#2824', hs: '8536' },
  { id: 'R2', nguon: '#2957', hs: '7307' },
  { id: 'R3', nguon: '#2792', hs: '853710' },
  { id: 'R4', nguon: '#2794', hs: '392099' },
  { id: 'R5', nguon: '#279', hs: '85044090' },
  { id: 'R6', nguon: '#2824', hs: '85365059' },
];

const CLASSIFY_CASES = [
  {
    id: 'C1',
    nguon: '#2824',
    body: { tenHang: 'Bộ chuyển mạch thyristor bù công suất phản kháng 400VAC 160A', chatLieu: 'nhựa kỹ thuật, bán dẫn', congDung: 'đóng cắt tụ bù công suất phản kháng' },
    headings: ['8536', '8504'],
    r1: {
      product: { nameVi: 'Bộ chuyển mạch thyristor bù công suất phản kháng', purpose: 'đóng cắt tụ bù công suất phản kháng', mechanism: 'thyristor ghép quang', material: 'nhựa kỹ thuật, bán dẫn', evidence: {} },
      hypotheses: [{ chapter: '85', heading4: '8536', subheading6: '853650', why: 'công tắc điện tử xoay chiều dùng thyristor', confidence: 88 }],
      verify: { searchVi: ['bộ chuyển mạch thyristor'], codes8: ['85365059', '85365051', '85365099'], unknowns: [] },
    },
    r2: {
      decision: 'DE_XUAT', hs: '85365059', confidence: 88,
      reason: 'Công tắc điện tử xoay chiều điều khiển bằng thyristor có cách ly quang, dòng 160A từ 16A trở lên.',
      basis: [{ stream: 'SAN_PHAM', claim: '400VAC 160A thyristor', evidence: 'mô tả khách' }],
      conditions: [], alternatives: [{ hs: '85365099', why: 'nếu không có mạch vào/ra cách ly quang' }], questions: [],
    },
    gir: { results: [{ hs: '85365059', confidence: 88, reason: 'Công tắc điện tử xoay chiều điều khiển bằng thyristor có cách ly quang, dòng 160A từ 16A trở lên.' }], missing: [] },
  },
  {
    id: 'C2',
    nguon: '#3020',
    body: { tenHang: 'Bóng đèn LED tròn đui xoáy E27 9W chiếu sáng trong nhà', chatLieu: 'nhựa, nhôm, chip LED', congDung: 'chiếu sáng dân dụng' },
    headings: ['8539', '9405'],
    r1: {
      product: { nameVi: 'Bóng đèn LED tròn đui xoáy E27 9W', purpose: 'chiếu sáng dân dụng', mechanism: 'chip LED', material: 'nhựa, nhôm', evidence: {} },
      hypotheses: [{ chapter: '85', heading4: '8539', subheading6: '853952', why: 'bóng đèn LED có đầu đèn ren xoáy', confidence: 90 }],
      verify: { searchVi: ['bóng đèn led đui xoáy'], codes8: ['85395210', '85395290'], unknowns: [] },
    },
    r2: {
      decision: 'DE_XUAT', hs: '85395210', confidence: 90,
      reason: 'Bóng đèn đi-ốt phát quang (LED) có đầu đèn ren xoáy E27.',
      basis: [{ stream: 'SAN_PHAM', claim: 'đui xoáy E27', evidence: 'mô tả khách' }],
      conditions: [], alternatives: [{ hs: '85395290', why: 'nếu đầu đèn không phải ren xoáy' }], questions: [],
    },
    gir: { results: [{ hs: '85395210', confidence: 90, reason: 'Bóng đèn đi-ốt phát quang (LED) có đầu đèn ren xoáy E27.' }], missing: [] },
  },
  {
    id: 'C3',
    nguon: '#2776',
    body: { tenHang: 'Đèn bàn LED chiếu sáng làm việc trong nhà 12W', chatLieu: 'nhôm, nhựa ABS', congDung: 'chiếu sáng bàn học và làm việc' },
    headings: ['9405', '8539'],
    r1: {
      product: { nameVi: 'Đèn bàn LED 12W', purpose: 'chiếu sáng bàn làm việc', mechanism: 'nguồn sáng LED cố định', material: 'nhôm, nhựa ABS', evidence: {} },
      hypotheses: [{ chapter: '94', heading4: '9405', subheading6: '940521', why: 'đèn bàn chỉ dùng nguồn sáng LED', confidence: 84 }],
      verify: { searchVi: ['đèn bàn led'], codes8: ['94052190', '94052110'], unknowns: ['có phải đèn mổ chuyên dụng không'] },
    },
    r2: {
      decision: 'HOI', hs: '940521', confidence: 72,
      reason: 'Cần xác nhận đèn bàn dân dụng hay đèn phòng mổ để chọn dòng 8 số trong 9405.21.',
      basis: [], conditions: [], alternatives: [],
      questions: [{ fact: 'loaiDen', question: 'Đèn là đèn bàn dân dụng hay đèn chuyên dùng cho phòng mổ?', whereToFind: 'catalogue' }],
    },
    gir: { results: [{ hs: '94052190', confidence: 84, reason: 'Bộ đèn bàn thiết kế chỉ dùng nguồn sáng LED.' }], missing: [] },
  },
  {
    id: 'C4',
    nguon: '#2957',
    body: { tenHang: 'Cút nối ống bằng thép rèn không đúc dùng cho đường ống công nghiệp', chatLieu: 'thép cacbon rèn', congDung: 'nối chuyển hướng đường ống' },
    headings: ['7307', '7326'],
    r1: {
      product: { nameVi: 'Cút nối ống bằng thép rèn không đúc', purpose: 'nối chuyển hướng đường ống', mechanism: 'hàn rèn không đúc', material: 'thép cacbon', evidence: {} },
      hypotheses: [{ chapter: '73', heading4: '7307', subheading6: '730799', why: 'phụ kiện nối ống thép không đúc', confidence: 85 }],
      verify: { searchVi: ['phụ kiện nối ống thép không đúc'], codes8: ['73079990', '73079390'], unknowns: [] },
    },
    r2: {
      decision: 'DE_XUAT', hs: '73079990', confidence: 85,
      reason: 'Phụ kiện nối ống bằng sắt hoặc thép không đúc.',
      basis: [{ stream: 'SAN_PHAM', claim: 'thép rèn không đúc', evidence: 'mô tả khách' }],
      conditions: [], alternatives: [{ hs: '73079390', why: 'nếu là loại hàn đối đầu (butt welding)' }], questions: [],
    },
    gir: { results: [{ hs: '73079990', confidence: 85, reason: 'Phụ kiện nối ống bằng sắt hoặc thép không đúc.' }], missing: [] },
  },
  {
    id: 'C5',
    nguon: '#3020',
    body: { tenHang: 'Bàn phím máy tính có dây cổng USB 108 phím', chatLieu: 'nhựa ABS, mạch điện tử', congDung: 'thiết bị nhập liệu cho máy vi tính' },
    headings: ['8471', '8473'],
    r1: {
      product: { nameVi: 'Bàn phím máy tính có dây USB 108 phím', purpose: 'thiết bị nhập liệu máy tính', mechanism: 'cổng USB', material: 'nhựa ABS', evidence: {} },
      hypotheses: [{ chapter: '84', heading4: '8471', subheading6: '847160', why: 'thiết bị vào của máy xử lý dữ liệu tự động', confidence: 92 }],
      verify: { searchVi: ['bàn phím máy tính'], codes8: ['84716030'], unknowns: [] },
    },
    r2: {
      decision: 'DE_XUAT', hs: '84716030', confidence: 92,
      reason: 'Bàn phím là thiết bị vào của máy xử lý dữ liệu tự động nhóm 84.71.',
      basis: [{ stream: 'SAN_PHAM', claim: 'bàn phím USB 108 phím', evidence: 'mô tả khách' }],
      conditions: [], alternatives: [], questions: [],
    },
    gir: { results: [{ hs: '84716030', confidence: 92, reason: 'Bàn phím là thiết bị vào của máy xử lý dữ liệu tự động nhóm 84.71.' }], missing: [] },
  },
  {
    id: 'C6',
    nguon: '#3072',
    body: { tenHang: 'Thép không hợp kim cán nóng dạng cuộn rộng 1200mm dày 2mm chưa phủ mạ', chatLieu: 'thép không hợp kim', congDung: 'gia công kết cấu cơ khí' },
    headings: ['7208', '7209'],
    r1: {
      product: { nameVi: 'Thép không hợp kim cán nóng dạng cuộn', purpose: 'gia công kết cấu cơ khí', mechanism: 'cán nóng dạng cuộn', material: 'thép không hợp kim', evidence: {} },
      hypotheses: [{ chapter: '72', heading4: '7208', subheading6: '720839', why: 'thép cán phẳng cán nóng khổ >= 600mm dạng cuộn', confidence: 82 }],
      verify: { searchVi: ['thép cán nóng dạng cuộn'], codes8: ['72083990', '72083940'], unknowns: ['hàm lượng carbon và độ bền kéo (MPa)'] },
    },
    r2: {
      decision: 'HOI', hs: '720839', confidence: 70,
      reason: 'Cần xác nhận hàm lượng carbon và độ bền kéo để phân định dòng 8 số trong 7208.39.',
      basis: [], conditions: [], alternatives: [],
      questions: [{ fact: 'carbonContent', question: 'Hàm lượng carbon và độ bền kéo tối đa (MPa) của thép là bao nhiêu?', whereToFind: 'CO/CQ nhà máy' }],
    },
    gir: { results: [{ hs: '72083990', confidence: 82, reason: 'Thép không hợp kim cán phẳng, cán nóng, rộng từ 600mm trở lên, dạng cuộn.' }], missing: [] },
  },
];

const DESCRIBE_CASES = [
  {
    id: 'D1',
    nguon: '#2824',
    body: { hsCode: '85365059', productName: 'Bộ chuyển mạch thyristor bù công suất phản kháng', origin: 'CN', brand: 'Chint', model: 'JKL5C', technicalSpec: '400VAC; 160A; 3 pha', purpose: 'đóng cắt tụ bù công suất phản kháng' },
    mockDecl: {
      tenHang: 'Bộ chuyển mạch thyristor bù công suất phản kháng',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100 phan tram',
      nhanHieu: 'Chint',
      model: 'JKL5C',
      thongSoKyThuat: ['400VAC', '160A', '3 pha'],
      thanhPhanCauTao: 'vỏ nhựa kỹ thuật, bo mạch điện tử thyristor',
      congDung: 'đóng cắt tụ bù công suất phản kháng trong tủ điện',
    },
  },
  {
    id: 'D2',
    nguon: '#2776',
    body: { hsCode: '94052190', productName: 'Đèn bàn LED chống cận 12W', origin: 'CN', brand: 'Xiaomi', model: 'MJTD01SYL', technicalSpec: '12W; 220VAC', purpose: 'chiếu sáng bàn làm việc' },
    mockDecl: {
      tenHang: 'Đèn bàn LED chống cận 12W',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100 phan tram',
      nhanHieu: 'Xiaomi',
      model: 'MJTD01SYL',
      thongSoKyThuat: ['12W', '220VAC'],
      thanhPhanCauTao: 'hợp kim nhôm, nhựa ABS, chip LED',
      congDung: 'chiếu sáng bàn làm việc trong nhà',
    },
  },
  {
    id: 'D3',
    nguon: '#3020',
    body: { hsCode: '85395210', productName: 'Bóng đèn LED tròn đui xoáy E27 9W', origin: 'CN', brand: 'OEM', model: 'A60-9W', technicalSpec: '9W; 220V; đui E27', purpose: 'chiếu sáng dân dụng' },
    mockDecl: {
      tenHang: 'Bóng đèn LED tròn đui xoáy E27 9W',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100 phan tram',
      nhanHieu: 'OEM',
      model: 'A60-9W',
      thongSoKyThuat: ['9W', '220V', 'đui E27'],
      thanhPhanCauTao: 'nhựa PC, đế nhôm, chip LED',
      congDung: 'chiếu sáng dân dụng trong nhà',
    },
  },
  {
    id: 'D4',
    nguon: '#2957',
    body: { hsCode: '73079990', productName: 'Cút nối ống thép hàn DN50', origin: 'CN', material: 'thép cacbon', technicalSpec: 'DN50; PN16; không đúc', purpose: 'nối ống dẫn công nghiệp' },
    mockDecl: {
      tenHang: 'Cút nối ống thép hàn DN50',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100 phan tram',
      thongSoKyThuat: ['DN50', 'PN16'],
      thanhPhanCauTao: 'thép cacbon rèn hàn không đúc',
      congDung: 'nối chuyển hướng đường ống công nghiệp',
    },
  },
  {
    id: 'D5',
    nguon: '#2792',
    body: { hsCode: '39209939', productName: 'Tấm nhựa POM dạng tấm dày 10mm', origin: 'CN', material: 'nhựa POM polyoxymethylene', technicalSpec: 'dày 10mm; khổ 1000x2000mm', purpose: 'gia công chi tiết cơ khí' },
    mockDecl: {
      tenHang: 'Tấm nhựa POM dạng tấm dày 10mm',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      donViTinh: 'tấm',
      tinhTrang: 'Mới 100 phan tram',
      thongSoKyThuat: ['dày 10mm', '1000x2000mm'],
      thanhPhanCauTao: 'nhựa polyoxymethylene (POM) không xốp, chưa gia cố',
      congDung: 'gia công chi tiết cơ khí chính xác',
    },
  },
  {
    id: 'D6',
    nguon: '#3020',
    body: { hsCode: '84716030', productName: 'Bàn phím máy tính có dây USB 108 phím', origin: 'CN', brand: 'Logitech', model: 'K120', technicalSpec: 'USB; 5VDC; 108 phím', purpose: 'nhập liệu máy tính' },
    mockDecl: {
      tenHang: 'Bàn phím máy tính có dây USB 108 phím',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      donViTinh: 'chiếc',
      tinhTrang: 'Mới 100 phan tram',
      nhanHieu: 'Logitech',
      model: 'K120',
      thongSoKyThuat: ['USB', '5VDC', '108 phím'],
      thanhPhanCauTao: 'vỏ nhựa ABS, bảng mạch điện tử',
      congDung: 'thiết bị nhập liệu cho máy vi tính',
    },
  },
];

async function runBenchmark() {
  console.error = () => {};
  console.warn = () => {};

  const rows = [];

  // 1. 6 search
  for (const tc of SEARCH_CASES) {
    const rDef = mkRes();
    const rOff = mkRes();
    const rGon = mkRes();
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: tc.q, limit: '6' }, headers: {} }, rDef);
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: tc.q, limit: '6', gon: '0' }, headers: {} }, rOff);
    await searchHandler({ method: 'GET', url: '/api/search', query: { q: tc.q, limit: '6', gon: '1' }, headers: {} }, rGon);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    rows.push({
      id: tc.id,
      endpoint: 'search',
      nguon: tc.nguon,
      moTa: tc.q,
      statusDef: rDef._s,
      statusGon: rGon._s,
      truocKyTu: sDef.length,
      sauKyTu: sGon.length,
      giamKyTu: sDef.length - sGon.length,
      nguonPhinh: phanTichNguonPhinh('search', rDef._j),
      macDinhBangGon0: JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)),
      coAiChuaKiemSau: sGon.includes('AI_CHUA_KIEM'),
      vanBanLapSau: 0,
      hopDongOk: kiemHopDongGon('search', rDef._j, rGon._j),
    });
  }

  // 2. 6 tax
  for (const tc of TAX_CASES) {
    const rDef = mkRes();
    const rOff = mkRes();
    const rGon = mkRes();
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: tc.hs, origin: tc.origin }, headers: {} }, rDef);
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: tc.hs, origin: tc.origin, gon: '0' }, headers: {} }, rOff);
    taxHandler({ method: 'GET', url: '/api/tax', query: { hs: tc.hs, origin: tc.origin, gon: '1' }, headers: {} }, rGon);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    rows.push({
      id: tc.id,
      endpoint: 'tax',
      nguon: tc.nguon,
      moTa: `${tc.hs} (${tc.origin})`,
      statusDef: rDef._s,
      statusGon: rGon._s,
      truocKyTu: sDef.length,
      sauKyTu: sGon.length,
      giamKyTu: sDef.length - sGon.length,
      nguonPhinh: phanTichNguonPhinh('tax', rDef._j),
      macDinhBangGon0: JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)),
      coAiChuaKiemSau: sGon.includes('AI_CHUA_KIEM'),
      vanBanLapSau: demTrungVanBan(rGon._j),
      hopDongOk: kiemHopDongGon('tax', rDef._j, rGon._j),
    });
  }

  // 3. 6 tree
  for (const tc of TREE_CASES) {
    const rDef = mkRes();
    const rOff = mkRes();
    const rGon = mkRes();
    await datasetHandler({ method: 'GET', url: '/api/tree', query: { resource: 'hs_tree', hs: tc.hs }, headers: {} }, rDef);
    await datasetHandler({ method: 'GET', url: '/api/tree', query: { resource: 'hs_tree', hs: tc.hs, gon: '0' }, headers: {} }, rOff);
    await datasetHandler({ method: 'GET', url: '/api/tree', query: { resource: 'hs_tree', hs: tc.hs, gon: '1' }, headers: {} }, rGon);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    rows.push({
      id: tc.id,
      endpoint: 'tree',
      nguon: tc.nguon,
      moTa: tc.hs,
      statusDef: rDef._s,
      statusGon: rGon._s,
      truocKyTu: sDef.length,
      sauKyTu: sGon.length,
      giamKyTu: sDef.length - sGon.length,
      nguonPhinh: phanTichNguonPhinh('tree', rDef._j),
      macDinhBangGon0: JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)),
      coAiChuaKiemSau: sGon.includes('AI_CHUA_KIEM'),
      vanBanLapSau: 0,
      hopDongOk: kiemHopDongGon('tree', rDef._j, rGon._j),
    });
  }

  // 4. 6 classify
  activeDescribeCase = null;
  for (const tc of CLASSIFY_CASES) {
    activeClassifyCase = tc;
    const rDef = mkRes();
    const rOff = mkRes();
    const rGon = mkRes();
    const headers = { authorization: 'Bearer khoa-cong-3086' };
    await classifyHandler({ method: 'POST', url: '/api/classify', query: {}, headers, body: tc.body }, rDef);
    await classifyHandler({ method: 'POST', url: '/api/classify', query: { gon: '0' }, headers, body: tc.body }, rOff);
    await classifyHandler({ method: 'POST', url: '/api/classify', query: { gon: '1' }, headers, body: tc.body }, rGon);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    rows.push({
      id: tc.id,
      endpoint: 'classify',
      nguon: tc.nguon,
      moTa: tc.body.tenHang.slice(0, 42),
      statusDef: rDef._s,
      statusGon: rGon._s,
      truocKyTu: sDef.length,
      sauKyTu: sGon.length,
      giamKyTu: sDef.length - sGon.length,
      nguonPhinh: phanTichNguonPhinh('classify', rDef._j),
      macDinhBangGon0: JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)),
      coAiChuaKiemSau: sGon.includes('AI_CHUA_KIEM'),
      vanBanLapSau: 0,
      hopDongOk: kiemHopDongGon('classify', rDef._j, rGon._j),
    });
  }
  activeClassifyCase = null;

  // 5. 6 describe
  for (const tc of DESCRIBE_CASES) {
    activeDescribeCase = tc;
    const rDef = mkRes();
    const rOff = mkRes();
    const rGon = mkRes();
    const headers = { authorization: 'Bearer khoa-cong-3086' };
    await describeHandler({ method: 'POST', url: '/api/describe', query: {}, headers, body: tc.body }, rDef);
    await describeHandler({ method: 'POST', url: '/api/describe', query: { gon: '0' }, headers, body: tc.body }, rOff);
    await describeHandler({ method: 'POST', url: '/api/describe', query: { gon: '1' }, headers, body: tc.body }, rGon);
    const sDef = JSON.stringify(rDef._j);
    const sGon = JSON.stringify(rGon._j);
    rows.push({
      id: tc.id,
      endpoint: 'describe',
      nguon: tc.nguon,
      moTa: `${tc.body.hsCode} — ${tc.body.productName.slice(0, 28)}`,
      statusDef: rDef._s,
      statusGon: rGon._s,
      truocKyTu: sDef.length,
      sauKyTu: sGon.length,
      giamKyTu: sDef.length - sGon.length,
      nguonPhinh: phanTichNguonPhinh('describe', rDef._j),
      macDinhBangGon0: JSON.stringify(stripVolatile(rDef._j)) === JSON.stringify(stripVolatile(rOff._j)),
      coAiChuaKiemSau: sGon.includes('AI_CHUA_KIEM'),
      vanBanLapSau: 0,
      hopDongOk: kiemHopDongGon('describe', rDef._j, rGon._j),
    });
  }
  activeDescribeCase = null;

  return rows;
}

let rows;
try {
  rows = await runBenchmark();
} finally {
  llmTier.callLLMJson = origCallLLMJson;
  console.error = origConsoleError;
  console.warn = origConsoleWarn;
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

const searchRows = rows.filter((r) => r.endpoint === 'search');
const taxRows = rows.filter((r) => r.endpoint === 'tax');
const tongTruoc = rows.reduce((s, r) => s + r.truocKyTu, 0);
const tongSau = rows.reduce((s, r) => s + r.sauKyTu, 0);
const tongGiam = tongTruoc - tongSau;
const soBangGon0 = rows.filter((r) => r.macDinhBangGon0).length;
const soSearchDat = searchRows.filter((r) => r.sauKyTu < 6000).length;
const soTaxDat = taxRows.filter((r) => r.sauKyTu < 6000).length;
const soAiChuaKiem = rows.filter((r) => r.coAiChuaKiemSau).length;
const tongVanBanLap = rows.reduce((s, r) => s + r.vanBanLapSau, 0);
const soHopDongDat = rows.filter((r) => r.hopDongOk).length;

const congDat = (
  rows.length === 30
  && soBangGon0 === 30
  && soSearchDat === 6
  && soTaxDat === 6
  && soAiChuaKiem === 0
  && tongVanBanLap === 0
  && soHopDongDat === 30
);

const summary = {
  tongLoiGoi: rows.length,
  tongTruocKyTu: tongTruoc,
  tongSauKyTu: tongSau,
  tongGiamKyTu: tongGiam,
  tyLeGiamTong: fmtTyLeGiam(tongTruoc, tongSau),
  macDinhBangGon0: `${soBangGon0}/${rows.length}`,
  searchDuoi6000: `${soSearchDat}/${searchRows.length}`,
  taxDuoi6000: `${soTaxDat}/${taxRows.length}`,
  aiChuaKiemSau: soAiChuaKiem,
  vanBanLapTrongTaxLegalDocs: tongVanBanLap,
  hopDongLeTanGiuNguyen: `${soHopDongDat}/${rows.length}`,
  datTatCaCong: congDat,
};

if (wantJson) {
  console.log(JSON.stringify({ summary, rows }, null, 2));
  process.exit(congDat ? 0 : 1);
}

console.log('### Bảng 1 — Đo trước (30 lời gọi mặc định & 4 nguồn phình chính)');
console.log('');
console.log('| Mã | Điểm vào | Thẻ | Đầu vào | Mặc định (ký tự) | duongDanLap | khoiChungLap | truongAiChuaKiem | vanBanLap |');
console.log('|---|---|---|---|---:|---:|---:|---:|---:|');
for (const r of rows) {
  console.log(`| ${r.id} | \`${r.endpoint}\` | ${r.nguon} | ${r.moTa} | ${fmtNum(r.truocKyTu)} | ${fmtNum(r.nguonPhinh.duongDanLap)} | ${fmtNum(r.nguonPhinh.khoiChungLap)} | ${fmtNum(r.nguonPhinh.truongAiChuaKiem)} | ${fmtNum(r.nguonPhinh.vanBanLap)} |`);
}
const sumP = (k) => rows.reduce((s, r) => s + r.nguonPhinh[k], 0);
console.log(`| **TỔNG** | **30 lời gọi** | — | — | **${fmtNum(tongTruoc)}** | **${fmtNum(sumP('duongDanLap'))}** | **${fmtNum(sumP('khoiChungLap'))}** | **${fmtNum(sumP('truongAiChuaKiem'))}** | **${fmtNum(sumP('vanBanLap'))}** |`);
console.log('');

console.log('### Bảng 2 — Trước vs Sau (`gon=1`) trên cùng 30 lời gọi');
console.log('');
console.log('| Mã | Điểm vào | Đầu vào | truocKyTu | sauKyTu | giamKyTu | Tỷ lệ giảm | Mặc định == gon=0 | AI_CHUA_KIEM sau | Hợp đồng |');
console.log('|---|---|---|---:|---:|---:|---|---:|---:|---|');
for (const r of rows) {
  console.log(`| ${r.id} | \`${r.endpoint}\` | ${r.moTa} | ${fmtNum(r.truocKyTu)} | ${fmtNum(r.sauKyTu)} | ${fmtNum(r.giamKyTu)} | ${fmtTyLeGiam(r.truocKyTu, r.sauKyTu)} | ${r.macDinhBangGon0 ? 'KHOP' : 'LECH'} | ${r.coAiChuaKiemSau ? 'CO' : '0'} | ${r.hopDongOk ? 'DAT' : 'THIEU'} |`);
}
console.log(`| **TỔNG** | **30 lời gọi** | — | **${fmtNum(tongTruoc)}** | **${fmtNum(tongSau)}** | **${fmtNum(tongGiam)}** | **${fmtTyLeGiam(tongTruoc, tongSau)}** | **${soBangGon0}/30** | **${soAiChuaKiem}** | **${soHopDongDat}/30** |`);
console.log('');

console.log('### Tổng kết cổng đo #3086');
console.log(`- Tổng 30 lời gọi: ${fmtNum(tongTruoc)} -> ${fmtNum(tongSau)} ký tự (giảm ${fmtNum(tongGiam)} ký tự, ${fmtTyLeGiam(tongTruoc, tongSau)})`);
console.log(`- Mặc định == gon=0 từng byte: ${soBangGon0}/30`);
console.log(`- search (limit=6) dưới 6.000 ký tự: ${soSearchDat}/6`);
console.log(`- tax (1 mã) dưới 6.000 ký tự: ${soTaxDat}/6`);
console.log(`- Chuỗi AI_CHUA_KIEM ở gon=1: ${soAiChuaKiem}`);
console.log(`- Văn bản trùng lặp trong tax.legalDocs: ${tongVanBanLap}`);
console.log(`- Giữ nguyên hợp đồng Lễ tân / phân loại: ${soHopDongDat}/30 (${((soHopDongDat * 100) / rows.length).toFixed(1).replace('.', ',')} phan tram)`);
console.log(`- Kết luận cổng đo: ${congDat ? 'DAT' : 'KHONG_DAT'}`);

process.exit(congDat ? 0 : 1);
